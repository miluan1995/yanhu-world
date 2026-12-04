// Street kit for the street-pipeline blocks (?streets=1, streets-2). CC0 1.0 sources only (CREDITS.md "streets-2"):
//   surfaces — CGBookcase two-lane-road-cracks-01 (one lane band, mirrored across), paving-stone-09 (透水砖 pavement),
//   granite-03-small on a kerb swept along the roads.js kerb line with the half-battered profile of The Base Mesh
//   kerb_half_battered (scaled to a CN 300 × 150 mm kerb), ambientCG TactilePaving005 (盲道 行进 strip) / 003 (提示 dots);
//   props — The Base Mesh pedestrian_guardrail / concrete_bollard / cast_iron_tree_grate_01 (no UVs after simplification:
//   world-projected galvanized-steel-01 / stucco-wall-01 tiles), 3dmodelscc0 AC_Unit_Outdoor (scale 0.75, own UVs).
// Assets: public/tex/streets/kit_c.webp + kit_n.webp (1024² colour / normal atlas), kit_props.glb (tools/streets/kit_assets.py).
// Everything is ONE material (atlas, per-vertex tile rect) and ONE merged mesh: surfaces for every kit road (roads.js ribbons
// overlaid a few mm higher, same resample / lifts), props only around the segments whose LOD0 is resident. No shadow casting
// (keeps the spawn draw budget: +2 draws = main + depth prepass). Placement rules are 【估】 (see each line).
// Facade detail (streetDetail): CC0 white-tiles-03 / long-tiles-02 / stucco-wall-01 / corrugated-metal-panel-01 luminance +
// normal on the street-block walls only (fac_c / fac_n atlas, aDet from the block glb uv3.x; glass cells left alone).
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const px = (x, y, w, h) => [x / 1024, 1 - (y + h) / 1024, w / 1024, h / 1024];   // image px (top-left) → uv rect (flipY)
const R = { road: px(0, 0, 1024, 256), paving: px(0, 256, 512, 512), granite: px(512, 256, 256, 256), tact5: px(768, 256, 256, 256),
  tact3: px(512, 512, 256, 256), steel: px(768, 512, 256, 256), ac: px(0, 768, 256, 256), conc: px(256, 768, 256, 256) };
// per tile: metres per texture repeat (u, v), roughness, normal strength 【估】 (CGBookcase sizes not published per map)
const T = { road: [15, 3.2, 0.92, 0.8], paving: [1.5, 1.5, 0.86, 1.0], granite: [0.6, 0.6, 0.7, 0.6], tact5: [1.5, 1.5, 0.8, 1.0],
  tact3: [1.5, 1.5, 0.8, 1.0], steel: [1, 1, 0.55, 0.3], conc: [1, 1, 0.9, 0.5], ac: [1, 1, 0.6, 0.8] };

async function tex(url, st, srgb) {
  const r = await fetch(url); const b = await r.blob(); st.bytes += b.size; st.kitBytes = (st.kitBytes || 0) + b.size;
  const bm = await createImageBitmap(b, { imageOrientation: 'flipY' });
  const t = new THREE.Texture(bm); t.flipY = false; t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; t.anisotropy = 4;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true; return t;
}

// ---- geometry accumulator: position, normal, uv (tile units, unwrapped), color, aRect, aKit (mode, nrm, rough, 0), aTan ----
class Acc {
  constructor() { this.p = []; this.n = []; this.uv = []; this.c = []; this.r = []; this.k = []; this.t = []; this.i = []; }
  v(P, N, uv, tile, mode, col = [1, 1, 1], tan = [1, 0, 0]) {
    this.p.push(...P); this.n.push(...N); this.uv.push(...uv); this.c.push(...col); this.r.push(...R[tile]);
    this.k.push(mode, T[tile][3], T[tile][2], 0); this.t.push(...tan); return this.p.length / 3 - 1;
  }
  geo() {
    const g = new THREE.BufferGeometry(), F = (a, k) => new THREE.Float32BufferAttribute(a, k);
    g.setAttribute('position', F(this.p, 3)); g.setAttribute('normal', F(this.n, 3)); g.setAttribute('uv', F(this.uv, 2)); g.setAttribute('color', F(this.c, 3));
    g.setAttribute('aRect', F(this.r, 4)); g.setAttribute('aKit', F(this.k, 4)); g.setAttribute('aTan', F(this.t, 3));
    g.setIndex(new THREE.BufferAttribute(Uint32Array.from(this.i), 1)); return g;
  }
}
function resample(p, step) {   // = roads.js resample
  const out = [p[0]];
  for (let i = 1; i < p.length; i++) { const [ax, az] = p[i - 1], [bx, bz] = p[i], L = Math.hypot(bx - ax, bz - az), n = Math.max(1, Math.ceil(L / step));
    for (let k = 1; k <= n; k++) out.push([ax + (bx - ax) * k / n, az + (bz - az) * k / n]); }
  return out;
}
function frames(pts) {   // per point: tangent (x, z), lateral normal (= roads.js: (-tz, tx)), arc length
  const F = []; let s = 0;
  for (let i = 0; i < pts.length; i++) {
    const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)]; let tx = b[0] - a[0], tz = b[1] - a[1]; const L = Math.hypot(tx, tz) || 1; tx /= L; tz /= L;
    if (i) s += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]); F.push({ tx, tz, nx: -tz, nz: tx, s });
  }
  return F;
}
// horizontal ribbon between lateral offsets o0..o1 at lift (above heightAt); u = along / U, v = (o - o0) / V
// streets-4: ext (optional, per point, m) widens the outer edge — o1 on the + side (ext > 0), o0 on the − side (ext < 0)
function ribbon(A, pts, F, o0, o1, lift, H, tile, mode, s0 = 0, s1 = Infinity, ext = null) {
  const [U, V] = T[tile]; let prev = -1;
  for (let i = 0; i < pts.length; i++) {
    const f = F[i]; if (f.s < s0 - 2 || f.s > s1 + 2) { prev = -1; continue; }
    const base = [], e = ext ? ext[i] : 0;
    for (const o of [o0 + Math.min(e, 0), o1 + Math.max(e, 0)]) { const x = pts[i][0] + f.nx * o, z = pts[i][1] + f.nz * o;
      base.push(A.v([x, H(x, z) + lift, z], [0, 1, 0], [f.s / U, (o - o0) / V], tile, mode, [1, 1, 1], [f.tx, 0, f.tz])); }
    if (prev >= 0) A.i.push(prev, prev + 1, base[0], prev + 1, base[1], base[0]);
    prev = base[0];
  }
}
// kerb swept along the kerb line: half-battered profile (The Base Mesh kerb_half_battered, 125 × 190 mm → CN 150 × 300 mm 【估】)
const KERB = [[-0.012, -0.02], [-0.012, 0.105], [0.035, 0.152], [0.30, 0.152]];   // (outward from the carriageway edge, up)
function kerbSweep(A, pts, F, side, hw, lift, H) {
  for (let k = 0; k < KERB.length - 1; k++) {
    const [a0, b0] = KERB[k], [a1, b1] = KERB[k + 1]; let prev = -1;
    const dn = [b1 - b0, -(a1 - a0)]; const dl = Math.hypot(...dn); const nUp = -dn[1] / dl, nOut = dn[0] / dl;   // profile normal (toward the road / up)
    for (let i = 0; i < pts.length; i++) {
      const f = F[i], ids = [];
      for (const [a, b] of [[a0, b0], [a1, b1]]) { const o = side * (hw + a), x = pts[i][0] + f.nx * o, z = pts[i][1] + f.nz * o;
        const N = [-f.nx * side * nOut, nUp, -f.nz * side * nOut];
        ids.push(A.v([x, H(x, z) + lift + b + 0.002, z], N, [f.s / T.granite[0], (a + b) / T.granite[1]], 'granite', 0, [0.92, 0.92, 0.9], [f.tx, 0, f.tz])); }
      if (prev >= 0) { if (side > 0) A.i.push(prev, prev + 1, ids[0], prev + 1, ids[1], ids[0]); else A.i.push(prev, ids[0], prev + 1, prev + 1, ids[0], ids[1]); }
      prev = ids[0];
    }
  }
}
// prop instance: copy a template geometry (non-indexed or indexed) with rotation about y, scale, tile + mode + tint
function prop(A, tpl, x, y, z, rotY, sc, tile, mode, col) {
  const P = tpl.attributes.position, N = tpl.attributes.normal, UV = tpl.attributes.uv, c = Math.cos(rotY), s = Math.sin(rotY), b = A.p.length / 3;
  for (let i = 0; i < P.count; i++) {
    const px_ = P.getX(i) * sc, py = P.getY(i) * sc, pz = P.getZ(i) * sc, nx = N.getX(i), ny = N.getY(i), nz = N.getZ(i);
    A.v([x + px_ * c + pz * s, y + py, z - px_ * s + pz * c], [nx * c + nz * s, ny, -nx * s + nz * c], UV ? [UV.getX(i), UV.getY(i)] : [0, 0], tile, mode, col, [c, 0, -s]);
  }
  const I = tpl.index; for (let i = 0; i < I.count; i++) A.i.push(b + I.getX(i));
}
const H2 = (i, k) => { const x = Math.sin(i * 12.9898 + k * 78.233) * 43758.5453; return x - Math.floor(x); };

export function kitMaterial(maps) {
  const m = new THREE.MeshStandardMaterial({ map: maps.c, normalMap: maps.n, vertexColors: true, roughness: 0.9 });
  m.polygonOffset = true; m.polygonOffsetFactor = -3; m.polygonOffsetUnits = -3;   // over the roads.js ribbons (-1 / -2), under the markings (-4)
  m.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aRect; attribute vec4 aKit; attribute vec3 aTan;\nvarying vec4 vRect; varying vec4 vKit; varying vec3 vTan; varying vec3 vKW; varying vec3 vKN; varying vec2 vKU;')
      .replace('#include <project_vertex>', '#include <project_vertex>\nvRect = aRect; vKit = aKit; vTan = aTan; vKU = uv; vKW = (modelMatrix * vec4(transformed, 1.0)).xyz; vKN = normalize(mat3(modelMatrix) * objectNormal);');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
varying vec4 vRect; varying vec4 vKit; varying vec3 vTan; varying vec3 vKW; varying vec3 vKN; varying vec2 vKU;
vec2 gKA; vec2 gKdx; vec2 gKdy;`)
      .replace('#include <map_fragment>', `{
        vec2 t = vKU; vec3 Nw = normalize(vKN);
        if (vKit.x > 1.5 && vKit.x < 2.5) t = abs(Nw.y) > 0.7 ? vKW.xz : (abs(Nw.x) > abs(Nw.z) ? vKW.zy : vKW.xy);   // world-projected props
        vec2 f;
        if (vKit.x > 2.5) f = clamp(t, 0.0, 1.0);   // own UVs (AC unit)
        else { f = fract(t); if (vKit.x > 0.5 && vKit.x < 1.5 && mod(floor(t.y), 2.0) > 0.5) f.y = 1.0 - f.y; }   // 1: mirrored across (road band)
        vec2 pad = vec2(1.5 / 1024.0) / vRect.zw; f = clamp(f, pad, 1.0 - pad);
        gKA = vRect.xy + f * vRect.zw; gKdx = dFdx(t) * vRect.zw; gKdy = dFdy(t) * vRect.zw;
        diffuseColor *= textureGrad(map, gKA, gKdx, gKdy);
      }`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = vKit.z;')
      .replace('#include <normal_fragment_maps>', `{
        vec3 Nw = normalize(vKN);
        if (vKit.y > 0.01 && vKit.x < 1.5) {
          vec3 Tw = normalize(vTan - Nw * dot(vTan, Nw)); vec3 Bw = cross(Tw, Nw);
          vec3 tn = textureGrad(normalMap, gKA, gKdx, gKdy).xyz * 2.0 - 1.0;
          vec3 nw = normalize(Tw * tn.x * vKit.y + Bw * tn.y * vKit.y + Nw * tn.z);
          normal = normalize((viewMatrix * vec4(nw, 0.0)).xyz);
        }
      }`);
  };
  m.customProgramCacheKey = () => 'streetkit-2'; return m;
}

// facade detail on the street-block wall material (streets.js passes its own wall material, never the city's)
export function streetDetail(mat, maps, { glass = true } = {}) {
  const prev = mat.onBeforeCompile;
  mat.onBeforeCompile = (sh, r) => {
    if (prev) prev(sh, r);
    sh.uniforms.uFacC = { value: maps.c }; sh.uniforms.uFacN = { value: maps.n }; sh.uniforms.uFacK = { value: new THREE.Vector2(0.55, 0.45) };
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float aDet; varying float vDet; varying vec3 vSdW; varying vec3 vSdN;')
      .replace('#include <project_vertex>', '#include <project_vertex>\nvDet = aDet; vSdW = (modelMatrix * vec4(transformed, 1.0)).xyz; vSdN = normalize(mat3(modelMatrix) * objectNormal);');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D uFacC; uniform sampler2D uFacN; uniform vec2 uFacK; varying float vDet; varying vec3 vSdW; varying vec3 vSdN;')
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
      if (vDet > 0.5) {
        vec3 Nw = normalize(vSdN);
        if (abs(Nw.y) < 0.5) {
          vec3 Tw = normalize(vec3(-Nw.z, 0.0, Nw.x));
          float sc = vDet < 1.5 ? 1.2 : (vDet < 2.5 ? 0.72 : (vDet < 3.5 ? 2.0 : 1.5));   // m per repeat 【估】: white tiles / long tiles / render / 彩钢
          vec2 cell = vDet < 1.5 ? vec2(0.0, 0.5) : (vDet < 2.5 ? vec2(0.5) : (vDet < 3.5 ? vec2(0.0) : vec2(0.5, 0.0)));
          vec2 t = vec2(dot(vSdW, Tw), vSdW.y) / sc; vec2 f = clamp(fract(t), 0.004, 0.996); vec2 a = cell + f * 0.5;
          vec2 gx = dFdx(t) * 0.5, gy = dFdy(t) * 0.5;
          float k = ${glass ? '1.0 - gFacGlass' : '1.0'};
          float L = textureGrad(uFacC, a, gx, gy).r / 0.706;
          diffuseColor.rgb *= mix(1.0, L, uFacK.x * k);
          vec3 tn = textureGrad(uFacN, a, gx, gy).xyz * 2.0 - 1.0;
          normal = normalize(normal + (viewMatrix * vec4((Tw * tn.x + vec3(0.0, 1.0, 0.0) * tn.y) * uFacK.y * k, 0.0)).xyz);
        }
      }`);
  };
  const key = mat.customProgramCacheKey ? mat.customProgramCacheKey.bind(mat) : () => '';
  mat.customProgramCacheKey = () => key() + '|streetdet-2';
}

export async function loadKit(base, st) {
  const T0 = base + 'tex/streets/';
  const [c, n, fc, fn, buf] = await Promise.all([tex(T0 + 'kit_c.webp', st, true), tex(T0 + 'kit_n.webp', st, false), tex(T0 + 'fac_c.webp', st, false), tex(T0 + 'fac_n.webp', st, false),
    fetch(T0 + 'kit_props.glb').then(r => r.arrayBuffer())]);
  st.bytes += buf.byteLength; st.kitBytes += buf.byteLength;
  const gl = await new Promise((res, rej) => new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parse(buf, T0, res, rej));
  const tpl = {}; gl.scene.traverse(o => { if (o.isMesh) tpl[o.name] = o.geometry; });
  return { kit: { c, n }, fac: { c: fc, n: fn }, tpl };
}

// streets-4 forecourt (gen_block.forecourt): r.fc = [plus, minus] runs [[i0, [dm…]]] on the 2 m resample → signed metres per point.
// Paves the setback between the walk and the building frontage (≤ 12 m 【估】) so shopfronts stand on paving (?fc=0 off).
const FCX = new URLSearchParams(location.search).get('fc') !== '0';
function fcExt(r, n, sd) {
  const e = new Float32Array(n); for (const [i0, v] of (r.fc || [])[sd > 0 ? 0 : 1] || []) for (let k = 0; k < v.length && i0 + k < n; k++) e[i0 + k] = sd * v[k] / 10;
  return e;
}
// surfaces for every kit road (built once) — returns a geometry
export function buildSurfaces(K, H) {
  const A = new Acc();
  for (const r of K) {
    const pts = resample(r.p, 2), F = frames(pts), hw = r.w / 2, lift = 0.04 + r.w / 1000, sw = r.sw, top = lift + 0.15;
    ribbon(A, pts, F, -hw, hw, lift + 0.004, H, 'road', 1);
    for (const sd of [1, -1]) {
      kerbSweep(A, pts, F, sd, hw, lift, H);
      const o0 = sd > 0 ? hw + 0.3 : -hw - sw, o1 = sd > 0 ? hw + sw : -hw - 0.3;
      ribbon(A, pts, F, o0, o1, top + 0.006, H, 'paving', 0, 0, Infinity, FCX ? fcExt(r, pts.length, sd) : null);   // + forecourt to the frontage
      const oc = sd * (hw + 0.3 + (sw - 0.3) * 0.62), L = F[F.length - 1].s;   // 盲道 行进 strip, 0.6 m, ~60 % across the walk 【估】
      ribbon(A, pts, F, oc - 0.3, oc + 0.3, top + 0.009, H, 'tact5', 0, 1.2, L - 1.2);
      for (let s = 0; s < L; s += 80) ribbon(A, pts, F, oc - 0.3, oc + 0.3, top + 0.01, H, 'tact3', 0, s, s + 1.2);   // 提示 at the ends / every 80 m (crossings 【估】)
      ribbon(A, pts, F, oc - 0.3, oc + 0.3, top + 0.01, H, 'tact3', 0, L - 1.2, L);
    }
  }
  return A.geo();
}

// props around one segment (bbox + 10 m), within a triangle budget so the segment (block LOD0 + its props + ~7 k of the shared
// surfaces) stays ≤ 40 k tris: AC units first (gen_block.py placements), then bollards / guardrail panels / tree grates
// interleaved, nearest the segment centre first. Rules 【估】: 人行道护栏 2 m panels in 24 m runs every 60 m at the kerb, 3 石墩 in each gap,
// 树池 grates (1.2 m, cast iron) every 10 m 0.95 m inside the kerb (no tree added: city clutter owns trees).
export function buildProps(K, seg, tpl, H, budget = 40000 - (seg.tris_lod0 || 8000) - 7000) {
  const [x0, z0, x1, z1] = seg.bbox, M = 10, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, inB = (x, z) => x > x0 - M && x < x1 + M && z > z0 - M && z < z1 + M;
  const C = [];   // [priority, d2, fn args]
  for (const r of K) {
    const pts = resample(r.p, 2), F = frames(pts), hw = r.w / 2, lift = 0.04 + r.w / 1000, top = lift + 0.15 + 0.008, L = F[F.length - 1].s;
    const at = (s) => { let i = 1; while (i < F.length - 1 && F[i].s < s) i++; const a = F[i - 1], b = F[i], t = (s - a.s) / ((b.s - a.s) || 1);
      return { x: pts[i - 1][0] + (pts[i][0] - pts[i - 1][0]) * t, z: pts[i - 1][1] + (pts[i][1] - pts[i - 1][1]) * t, f: b }; };
    const push = (pr, x, z, args) => { if (inB(x, z)) C.push([pr, (x - cx) ** 2 + (z - cz) ** 2, args]); };
    for (const sd of [1, -1]) {
      for (let s = 4; s < L - 4; s += 2) {
        const ph = (s + (sd > 0 ? 0 : 30)) % 60, q = at(s), o = sd * (hw + 0.42), x = q.x + q.f.nx * o, z = q.z + q.f.nz * o;
        if (ph < 24) push(2, x, z, ['guardrail', x, z, top, Math.atan2(-q.f.tz, q.f.tx), 1, 'steel', [0.95, 0.96, 0.97]]);
        else if (ph === 26 || ph === 28 || ph === 30) { const ob = sd * (hw + 0.55), bx = q.x + q.f.nx * ob, bz = q.z + q.f.nz * ob;
          push(1, bx, bz, ['bollard', bx, bz, top, 0, 1, 'conc', [0.86, 0.85, 0.82]]); }
      }
      for (let s = 5; s < L - 2; s += 10) {
        const q = at(s), o = sd * (hw + 0.3 + 0.95), x = q.x + q.f.nx * o, z = q.z + q.f.nz * o;
        push(3, x, z, ['grate', x, z, top + 0.004, Math.atan2(-q.f.tz, q.f.tx), 1.2, 'steel', [0.26, 0.25, 0.24]]);
      }
    }
  }
  C.sort((a, b) => a[1] - b[1]);   // nearest the segment centre first (all kinds interleaved)
  const A = new Acc(), cnt = { guardrail: 0, bollard: 0, grate: 0, ac: 0, skipped: 0 }, tri = (k) => tpl[k].index.count / 3; let used = 0;
  for (const [x, y, z, yaw] of seg.ac || []) {   // gen_block.py placements (road-facing walls); fan face (-x) outward, scale 0.75
    if (used + tri('ac') > budget) { cnt.skipped++; continue; }
    const nx = Math.sin(yaw), nz = Math.cos(yaw); prop(A, tpl.ac, x, y, z, Math.atan2(nz, -nx), 0.75, 'ac', 3, [1, 1, 1]); used += tri('ac'); cnt.ac++;
  }
  for (const [, , [k, x, z, top, rot, sc, tile, col]] of C) {
    if (used + tri(k) > budget) { cnt.skipped++; continue; }
    prop(A, tpl[k], x, H(x, z) + top, z, rot, sc, tile, 2, col); used += tri(k); cnt[k]++;
  }
  const g = A.geo(); g.userData = { ...cnt, tris: used, budget }; return g;
}
