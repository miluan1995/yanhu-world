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
import { kitPlan, kitTreePits, archOf } from './modules/kitv.js';
import { resolveCrossSection, medianGreenVariant, XSEC_SPEC } from './modules/xsec_kit.js';   // kit-2: ?kitv=2 tree pits at the archetype tree stations (off: kitTreePits() = false)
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
// horizontal ribbon between lateral offsets o0..o1 at lift (above heightAt); u = along / U, v = (o - o0) / V
// streets-4: o0 / o1 may be per-point arrays; vref (v = (o − vref) / V) keeps the texture anchored to the centreline;
// mask (per point) breaks the strip where it is false
function ribbon(A, pts, F, o0, o1, lift, H, tile, mode, s0 = 0, s1 = Infinity, vref = null, mask = null, keep = null, col = [1, 1, 1]) {
  const [U, V] = T[tile]; let prev = -1;
  for (let i = 0; i < pts.length; i++) {
    if (keep && !keep[i]) continue;   // streets-4: 4 m steps where the layout is constant (keep = layoutKeep)
    const f = F[i]; if (f.s < s0 - 2 || f.s > s1 + 2 || (mask && !mask[i])) { prev = -1; continue; }
    const a0 = typeof o0 === 'number' ? o0 : o0[i], a1 = typeof o1 === 'number' ? o1 : o1[i], vr = typeof vref === 'number' ? vref : a0;
    if (a1 - a0 < 0.02) { prev = -1; continue; }
    const base = [];
    for (const o of [a0, a1]) { const x = pts[i][0] + f.nx * o, z = pts[i][1] + f.nz * o;
      base.push(A.v([x, H(x, z) + lift, z], [0, 1, 0], [f.s / U, (o - vr) / V], tile, mode, col, [f.tx, 0, f.tz])); }
    if (prev >= 0) A.i.push(prev, prev + 1, base[0], prev + 1, base[1], base[0]);
    prev = base[0];
  }
}
// kerb swept along the kerb line: half-battered profile (The Base Mesh kerb_half_battered, 125 × 190 mm → CN 150 × 300 mm 【估】)
const KERB = [[-0.012, -0.02], [-0.012, 0.105], [0.035, 0.152], [0.30, 0.152]];   // (outward from the carriageway edge, up)
function kerbSweep(A, pts, F, side, hw, lift, H, mask = null, keep = null) {   // streets-4: hw may be a per-point array (edge magnitude)
  for (let k = 0; k < KERB.length - 1; k++) {
    const [a0, b0] = KERB[k], [a1, b1] = KERB[k + 1]; let prev = -1;
    const dn = [b1 - b0, -(a1 - a0)]; const dl = Math.hypot(...dn); const nUp = -dn[1] / dl, nOut = dn[0] / dl;   // profile normal (toward the road / up)
    for (let i = 0; i < pts.length; i++) {
      if (keep && !keep[i]) continue;
      if (mask && !mask[i]) { prev = -1; continue; }
      const f = F[i], ids = [], e = typeof hw === 'number' ? hw : hw[i];
      for (const [a, b] of [[a0, b0], [a1, b1]]) { const o = side * (e + a), x = pts[i][0] + f.nx * o, z = pts[i][1] + f.nz * o;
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

// streets-4 layout (gen_block.kit_layout): per resampled point and side, carriageway edge e (m) and paving outer edge p
// (p > 0: kerb + walk e+0.3…e+sw + forecourt to the frontage; p < 0: half median e…|p| toward the partner carriageway).
// Without r.L (old manifests) or with ?fc=0 the streets-2 symmetric layout (hw, walk both sides) is used.
const LAY = new URLSearchParams(location.search).get('fc') !== '0';
const unrle = (v, n) => { const o = new Float32Array(n); let i = 0; for (const [x, c] of v) for (let k = 0; k < c && i < n; k++) o[i++] = x / 10; while (i < n && i > 0) { o[i] = o[i - 1]; i++; } return o; };
export function layout(r, n) {
  const hw = r.w / 2, sw = r.sw;
  if (!LAY || !r.L) { const e = new Float32Array(n).fill(hw), p = new Float32Array(n).fill(hw + sw); return { e: [e, e], p: [p, p] }; }
  return { e: [unrle(r.L.e[0], n), unrle(r.L.e[1], n)], p: [unrle(r.L.p[0], n), unrle(r.L.p[1], n)] };
}
// keep every 2nd point (4 m) plus the ends and any point where an edge / paving value changes next to it (kerb steps stay sharp)
function layoutKeep(Ly, n) {
  const k = new Uint8Array(n), A = [...Ly.e, ...Ly.p];
  for (let i = 0; i < n; i++) k[i] = i % 2 === 0 || i === n - 1 || A.some(a => (i > 0 && a[i] !== a[i - 1]) || (i < n - 1 && a[i] !== a[i + 1])) ? 1 : 0;
  return k;
}
// surfaces for every kit road (built once) — returns a geometry
// Low-poly trimmed Yuncheng hedge band (红叶石楠/金森女贞) extruded into Acc (0 extra draw calls)
function hedgeBand(A, pts, F, o0, o1, baseLift, H, mask, keep) {
  const hh = XSEC_SPEC.median_green.hedgeH;
  const colTop = XSEC_SPEC.median_green.photiniaCol;
  const colSide = XSEC_SPEC.median_green.hedgeCol;
  ribbon(A, pts, F, o0, o1, baseLift + hh, H, 'conc', 0, 0, Infinity, 0, mask, keep, colTop);
  // Left & right vertical shrub skirt faces
  for (const edge of [o0, o1]) {
    let prev = -1;
    const nSign = edge === o0 ? -1 : 1;
    for (let i = 0; i < pts.length; i++) {
      if (keep && !keep[i]) continue;
      if (mask && !mask[i]) { prev = -1; continue; }
      const f = F[i], o = typeof edge === 'number' ? edge : edge[i];
      const x = pts[i][0] + f.nx * o, z = pts[i][1] + f.nz * o, y = H(x, z) + baseLift;
      const N = [f.nx * nSign, 0.2, f.nz * nSign];
      const v0 = A.v([x, y, z], N, [f.s, 0], 'conc', 0, colSide, [f.tx, 0, f.tz]);
      const v1 = A.v([x, y + hh, z], N, [f.s, hh], 'conc', 0, colTop, [f.tx, 0, f.tz]);
      if (prev >= 0) A.i.push(prev, prev + 1, v0, prev + 1, v1, v0);
      prev = v0;
    }
  }
}

export function buildSurfaces(K, H) {
  const A = new Acc();
  const _xsecQ = typeof location === 'undefined' ? null : new URLSearchParams(location.search);
  const _xsecShot = !!(_xsecQ && (_xsecQ.get('cam') || _xsecQ.get('lookdev') || _xsecQ.get('shot')));
  const XSEC_ON = !_xsecQ ? true : (_xsecShot ? _xsecQ.get('xsec') === '1' : _xsecQ.get('xsec') !== '0');
  for (const r of K) {
    const pts = resample(r.p, 2), F = frames(pts), hw = r.w / 2, lift = 0.04 + r.w / 1000, sw = r.sw, top = lift + 0.15, n = pts.length, Ly = layout(r, n);
    const eP = Ly.e[0], eM = Ly.e[1], negM = eM.map(v => -v), kp = layoutKeep(Ly, n);
    const xs = XSEC_ON ? resolveCrossSection(r, archOf(r)) : { isPed: false, useGreenMedian: false, hasSideSep: false, hasBike: false, sepW: 0, bikeW: 0 };

    // xs.paving_ped: full-width pedestrian street paving (granite_slab | brick_herringbone)
    if (xs.isPed) {
      const pTile = xs.pedVariant === 'brick_herringbone' ? 'paving' : 'granite';
      const pCol = xs.pedVariant === 'brick_herringbone' ? XSEC_SPEC.paving_ped.brickCol : XSEC_SPEC.paving_ped.graniteCol;
      ribbon(A, pts, F, negM, eP, lift + 0.008, H, pTile, 0, 0, Infinity, -hw, null, kp, pCol);
    } else {
      ribbon(A, pts, F, negM, eP, lift + 0.004, H, 'road', 1, 0, Infinity, -hw, null, kp);
    }

    for (const sd of [1, -1]) {
      const e = Ly.e[sd > 0 ? 0 : 1], p = Ly.p[sd > 0 ? 0 : 1], walk = Array.from(p, v => v > 0), med = Array.from(p, v => v < 0);
      if (!xs.isPed) kerbSweep(A, pts, F, sd, e, lift, H, null, kp);   // kerb on both edges (walk side and median side)
      const lo = (a, b) => a.map((v, i) => Math.min(v, b[i])), hi = (a, b) => a.map((v, i) => Math.max(v, b[i]));
      const in0 = e.map(v => sd * (v + 0.3)), out0 = Array.from(p, v => sd * Math.abs(v));

      // xs.side_sep + xs.bike: motor/bike green separator + dedicated bike lane on wide arterials
      let walkIn = in0;
      if (xs.hasSideSep && xs.hasBike) {
        const sepOut = e.map(v => sd * (v + 0.3 + xs.sepW));
        const bikeOut = e.map(v => sd * (v + 0.3 + xs.sepW + 0.3 + xs.bikeW));
        const sepMask = walk.map((w, i) => w && (Math.abs(p[i]) - e[i] > xs.sepW + xs.bikeW + 1.5));
        ribbon(A, pts, F, lo(in0, sepOut), hi(in0, sepOut), top + 0.006, H, 'conc', 0, 0, Infinity, 0, sepMask, kp, XSEC_SPEC.median_green.turfCol);
        const hIn = e.map(v => sd * (v + 0.3 + Math.max(0.25, (xs.sepW - XSEC_SPEC.median_green.hedgeW) * 0.5)));
        const hOut = e.map(v => sd * (v + 0.3 + Math.min(xs.sepW - 0.25, (xs.sepW + XSEC_SPEC.median_green.hedgeW) * 0.5)));
        hedgeBand(A, pts, F, lo(hIn, hOut), hi(hIn, hOut), top + 0.008, H, sepMask, kp);
        kerbSweep(A, pts, F, sd, e.map(v => v + 0.3 + xs.sepW), lift, H, sepMask, kp);
        const bikeIn = e.map(v => sd * (v + 0.3 + xs.sepW + 0.3));
        ribbon(A, pts, F, lo(bikeIn, bikeOut), hi(bikeIn, bikeOut), lift + 0.005, H, 'road', 1, 0, Infinity, 0, sepMask, kp, XSEC_SPEC.bike.tint);
        // White bike-lane edge stripe (0.12 m)
        const stripeOut = e.map(v => sd * (v + 0.3 + xs.sepW + 0.42));
        ribbon(A, pts, F, lo(bikeIn, stripeOut), hi(bikeIn, stripeOut), lift + 0.008, H, 'conc', 0, 0, Infinity, 0, sepMask, kp, [0.95, 0.96, 0.96]);
        kerbSweep(A, pts, F, sd, e.map(v => v + 0.3 + xs.sepW + 0.3 + xs.bikeW), lift, H, sepMask, kp);
        walkIn = e.map((v, i) => sepMask[i] ? sd * (v + 0.3 + xs.sepW + 0.3 + xs.bikeW + 0.3) : in0[i]);
      } else if (xs.hasBike) {
        const bikeOut = e.map(v => sd * (v + 0.3 + xs.bikeW));
        const bikeMask = walk.map((w, i) => w && (Math.abs(p[i]) - e[i] > xs.bikeW + 1.5));
        ribbon(A, pts, F, lo(in0, bikeOut), hi(in0, bikeOut), lift + 0.005, H, 'road', 1, 0, Infinity, 0, bikeMask, kp, XSEC_SPEC.bike.tint);
        walkIn = e.map((v, i) => bikeMask[i] ? bikeOut[i] : in0[i]);
      }

      ribbon(A, pts, F, lo(walkIn, out0), hi(walkIn, out0), top + 0.006, H, 'paving', 0, 0, Infinity, 0, walk, kp);

      // xs.median_green (CJJ 75 §4.2): green turf + Yuncheng 红叶石楠/金森女贞 hedge on medians >= 0.6 m
      if (xs.useGreenMedian) {
        const greenMed = med.map((m, i) => m && medianGreenVariant(2 * (Math.abs(p[i]) - e[i] - 0.3)) !== 'none');
        const concMed = med.map((m, i) => m && !greenMed[i]);
        ribbon(A, pts, F, lo(in0, out0), hi(in0, out0), top + 0.006, H, 'conc', 0, 0, Infinity, 0, concMed, kp);
        ribbon(A, pts, F, lo(in0, out0), hi(in0, out0), top + 0.006, H, 'conc', 0, 0, Infinity, 0, greenMed, kp, XSEC_SPEC.median_green.turfCol);
        const hmIn = e.map((v, i) => sd * Math.min(Math.abs(p[i]) - 0.1, v + 0.3 + 0.25));
        const hmOut = out0.map((v, i) => sd * Math.max(e[i] + 0.3 + 0.35, Math.abs(v) - 0.08));
        hedgeBand(A, pts, F, lo(hmIn, hmOut), hi(hmIn, hmOut), top + 0.008, H, greenMed, kp);
      } else {
        ribbon(A, pts, F, lo(in0, out0), hi(in0, out0), top + 0.006, H, 'conc', 0, 0, Infinity, 0, med, kp);   // median top 【估】
      }

      const oc = e.map(v => sd * (v + 0.3 + (sw - 0.3) * 0.62)), L = F[F.length - 1].s;   // 盲道 行进 strip, 0.6 m, ~60 % across the walk 【估】
      const c0 = oc.map(v => v - 0.3), c1 = oc.map(v => v + 0.3);
      ribbon(A, pts, F, c0, c1, top + 0.009, H, 'tact5', 0, 1.2, L - 1.2, null, walk, kp);
      for (let s = 0; s < L; s += 80) ribbon(A, pts, F, c0, c1, top + 0.01, H, 'tact3', 0, s, s + 1.2, null, walk);   // 提示 at the ends / every 80 m (crossings 【估】)
      ribbon(A, pts, F, c0, c1, top + 0.01, H, 'tact3', 0, L - 1.2, L, null, walk);
    }
  }
  return A.geo();
}

// props around one segment (bbox + 10 m), within a triangle budget so the segment (block LOD0 + its props + ~7 k of the shared
// surfaces) stays ≤ 40 k tris: AC units first (gen_block.py placements), then bollards / guardrail panels / tree grates
// interleaved, nearest the segment centre first. Rules 【估】: 人行道护栏 2 m panels in 24 m runs every 60 m at the kerb, 3 石墩 in each gap,
// 树池 grates (1.2 m, cast iron) every 10 m 0.95 m inside the kerb (no tree added: city clutter owns trees).
export const geom = { resample, frames, layout };   // kit-2: modules/kitv.js kitStreetLife places lamps / trees on the same stations
export function buildProps(K, seg, tpl, H, budget = 40000 - (seg.tris_lod0 || 8000) - 7000) {
  const [x0, z0, x1, z1] = seg.bbox, M = 10, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, inB = (x, z) => x > x0 - M && x < x1 + M && z > z0 - M && z < z1 + M;
  const C = [];   // [priority, d2, fn args]
  for (const r of K) {
    const pts = resample(r.p, 2), F = frames(pts), lift = 0.04 + r.w / 1000, top = lift + 0.15 + 0.008, L = F[F.length - 1].s, Ly = layout(r, pts.length);
    const at = (s, sd) => { let i = 1; while (i < F.length - 1 && F[i].s < s) i++; const a = F[i - 1], b = F[i], t = (s - a.s) / ((b.s - a.s) || 1), k = sd > 0 ? 0 : 1;
      return { x: pts[i - 1][0] + (pts[i][0] - pts[i - 1][0]) * t, z: pts[i - 1][1] + (pts[i][1] - pts[i - 1][1]) * t, f: b, hw: Ly.e[k][i], walk: Ly.p[k][i] > 0 }; };
    const push = (pr, x, z, args) => { if (inB(x, z)) C.push([pr, (x - cx) ** 2 + (z - cz) ** 2, args]); };
    const pits = kitTreePits() ? kitPlan(r, pts, F, Ly) : null;   // kit-2 (?kitv=2): 树池 at the archetype's tree stations
    for (const sd of [1, -1]) {
      for (let s = 4; s < L - 4; s += 2) {
        const ph = (s + (sd > 0 ? 0 : 30)) % 60, q = at(s, sd), hw = q.hw; if (!q.walk) continue;   // streets-4: walk sides only
        const o = sd * (hw + 0.42), x = q.x + q.f.nx * o, z = q.z + q.f.nz * o;
        if (ph < 24) push(2, x, z, ['guardrail', x, z, top, Math.atan2(-q.f.tz, q.f.tx), 1, 'steel', [0.95, 0.96, 0.97]]);
        else if (ph === 26 || ph === 28 || ph === 30) { const ob = sd * (hw + 0.55), bx = q.x + q.f.nx * ob, bz = q.z + q.f.nz * ob;
          push(1, bx, bz, ['bollard', bx, bz, top, 0, 1, 'conc', [0.86, 0.85, 0.82]]); }
      }
      if (pits) { for (const [x, z, , s, tsd] of pits.trees) if (tsd === sd) { const q = at(s, sd); push(3, x, z, ['grate', x, z, top + 0.004, Math.atan2(-q.f.tz, q.f.tx), 1.2, 'steel', [0.26, 0.25, 0.24]]); } continue; }   // kit-2: one pit per tree
      for (let s = 5; s < L - 2; s += 10) {
        const q = at(s, sd); if (!q.walk) continue; const o = sd * (q.hw + 0.3 + 0.95), x = q.x + q.f.nx * o, z = q.z + q.f.nz * o;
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
