// city-7 (v0.20) · 解州 patch: 解州关帝庙 (main axis, procedural, 【估】 where the sources give no number) + 解州镇 on a
// 3.2 × 3.2 km Copernicus GLO-30 patch (25 m) with the 3D-GloBFP footprints of the town, OSM roads / water.
// Data: data/xiezhou/{meta.json, terrain.bin, buildings.json} (pipeline/xiezhou/prep_xz.py). The patch is exactly the
// salt-lake far-backdrop chunk saltlake.js keeps apart (window.__slFarXZ); it is loaded when the camera comes within
// ?xzr= m (default 7 km) of the patch centre and then hides that chunk. ?xz=0 off.
//
// 关帝庙 sources (public, read 2026-12-04; reference stays local, nothing copied):
//   bays / roof types: 雉门 3×2 bays 单檐歇山; 午门 7×5 bays 庑殿 (official guandimiao.com.cn; other guides say 5×3);
//   御书楼 2 storeys 3 eaves 歇山, front 抱厦 1 bay, rear 抱厦 3 bays; 崇宁殿 7×6 bays 重檐歇山, total height 20.32 m
//   (official site); 春秋楼 7×6 bays, 2 storeys 3 eaves 歇山, 23.41 m (city-8: custodian site show-142; guides say 33 m);
//   午门 kept 7×5 = the custodian's count (twice, 七架梁); the provincial archive series (sx.xuexi.cn, 张兵 2022) says 5×3 bays — read as
//   the 5×3 hall inside its 周围廊 (stone-railed gallery), i.e. the same 7×5 column grid / roof envelope modelled here; 刀楼/印楼 3×3 bays
//   2 storeys 3 eaves 十字歇山; 端门 brick gate, centre opening higher; front court ~70 m wide (E–W); orientation and the
//   precinct from the OSM wall (way 520809995). Everything else — bay widths, depths, the axis spacing, gate/tower heights,
//   colours (green glaze + yellow ridges, vermilion columns/walls, grey brick) — is 【估】.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { fetchJSON, fetchArrayBuffer } from './data-loader.js';
import { loadGLBCached } from './core/json_cache.js';
import { obb } from './roofs.js';
import { softNormals } from './ring.js';   // city-8: same DSM-noise normal softening as the ring patches
import { SPOTS } from './core/spot_registry.js';
import { addLampPool } from './modules/lightpool.js';
import { mergeGroupByMaterial } from './core/mesh_batch.js';
import { createClusteredTreeGroup } from './modules/vegetation.js';
import { createSuburbRoadMaterial, attachSuburbBuildingShader } from './core/suburb_materials.js';
import { buildSuburbRoadGeometry } from './core/suburb_roads.js';
import { evaluateSuburbBuilding } from './core/bldg_sanitise.js';
import { buildSuburbStreetscape } from './modules/suburb_streetscape.js';
import { buildSuburbTraffic } from './modules/suburb_traffic.js';

const Q = new URLSearchParams(location.search);
const COLD_OPT = Q.get('coldopt') !== '0';
const XZ_DETAIL = Q.get('xzdetail') !== '0';
const MAP_FIX = Q.get('mapfix') !== '0';
const XZ_GLB = Q.get('xzglb') !== '0' && MAP_FIX;
const xiezhouInitByScene = new WeakMap();
const lin = (h) => new THREE.Color(h);
// colours (sRGB numbers, all 【估】)
// city-12 (v0.24): glaze + timber red re-read from the 豆包 H-group photos of 御书楼 / 春秋楼 (local reference only): weathered
// olive-grey 琉璃 (春秋楼 lit eave #7a7a60, toned to albedo) instead of the v0.20 saturated green, column red #ad5058 lit → #9a3a36
const C = { glaze: lin('#6b7457'), ridge: lin('#b58a32'), red: lin('#9a3a36'), redWall: lin('#93463a'), brick: lin('#8a8580'),
  stone: lin('#b9b3a7'), pave: lin('#a8a296'), cap: lin('#55595a'), dark: lin('#2e2a28'), wood: lin('#6e3a26'), cypress: lin('#3c4a34'),
  glazeB: lin('#46664a'), bronze: lin('#5b6254') };

function kindOfColor(col) {
  if (col === C.pave) return 1;
  if (col === C.glaze || col === C.glazeB) return 2;
  if (col === C.ridge) return 3;
  if (col === C.brick) return 4;
  if (col === C.red || col === C.redWall || col === C.wood) return 5;
  if (col === C.stone) return 6;
  if (col === C.bronze) return 7;
  return 0;
}

class Acc {   // vertex-colour triangles, non-indexed → computeVertexNormals gives face normals
  constructor() { this.p = []; this.c = []; this.k = []; }
  tri(a, b, c, col, kind = null) {
    const kk = kind === null ? kindOfColor(col) : kind;
    for (const q of [a, b, c]) { this.p.push(q[0], q[1], q[2]); this.c.push(col.r, col.g, col.b); this.k.push(kk); }
  }
  quad(a, b, c, d, col, kind = null) { this.tri(a, b, c, col, kind); this.tri(a, c, d, col, kind); }
  geo({ fixUpNormals = false } = {}) {
    if (fixUpNormals) {
      const p = this.p, c = this.c, k = this.k;
      for (let i = 0; i + 8 < p.length; i += 9) {
        const ux = p[i + 3] - p[i], uy = p[i + 4] - p[i + 1], uz = p[i + 5] - p[i + 2];
        const vx = p[i + 6] - p[i], vy = p[i + 7] - p[i + 1], vz = p[i + 8] - p[i + 2];
        const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
        const len = Math.hypot(nx, ny, nz);
        if (len > 1e-6 && Math.abs(ny) / len > 0.35 && ny < 0) {
          for (let j = 0; j < 3; j++) {
            const tp = p[i + 3 + j]; p[i + 3 + j] = p[i + 6 + j]; p[i + 6 + j] = tp;
            const tc = c[i + 3 + j]; c[i + 3 + j] = c[i + 6 + j]; c[i + 6 + j] = tc;
          }
          const ki = i / 3;
          const tk = k[ki + 1]; k[ki + 1] = k[ki + 2]; k[ki + 2] = tk;
        }
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3));
    g.setAttribute('aXzKind', new THREE.Float32BufferAttribute(this.k, 1));
    g.computeVertexNormals();
    g.computeBoundingSphere();
    return g;
  }   // 7g: real (per-triangle) normals — the GTAO normal pass read the normal-less flat geometry as fully occluded (black walls < 500 m); DoubleSide flips back faces
}

const GUANDI_CEDARS = [
  [-218, -16.5], [-218, 16.5], [-182, -16.5], [-182, 16.5],
  [-142, -16.5], [-142, 16.5], [-108, -16.5], [-108, 16.5],
  [-62, -16.5], [-62, 16.5], [-42, -20.5], [-42, 20.5],
  [-24, -16.5], [-24, 16.5],
];
const GUANDI_SCHOLARS = [
  [-196, -29.0], [-196, 29.0], [-154, -29.0], [-154, 29.0],
  [-120, -29.0], [-120, 29.0], [-74, -29.0], [-74, 29.0],
  [-48, -29.0], [-48, 29.0], [-12, -29.0], [-12, 29.0],
];
const GUANDI_GINKGOS = [
  [-132, -36.0], [-132, 36.0], [-88, -36.0], [-88, 36.0],
  [-56, -36.0], [-56, 36.0], [-16, -36.0], [-16, 36.0],
];
const GUANDI_SHRUBS = [
  [-53, -10.2], [-53, 10.2], [-47, -10.2], [-47, 10.2],
  [-114, -17.2], [-114, 17.2], [-102, -17.2], [-102, 17.2],
  [-15, -10.5], [-15, 10.5], [-12, -10.5], [-12, 10.5],
];

function makeGuandiArchMaterial(Y, cx, cz, u) {
  const mat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.72,
    metalness: 0.05,
    side: THREE.DoubleSide,
  });
  mat.shadowSide = THREE.DoubleSide;
  mat.userData.hookKey = 'xz-guandi-arch-v2';
  const ux = u[0], uz = u[1];
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uXzBaseY = { value: Y };
    sh.uniforms.uXzOrg = { value: new THREE.Vector2(cx, cz) };
    sh.uniforms.uXzAxis = { value: new THREE.Vector2(ux, uz) };
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float aXzKind; varying vec3 vXzW; varying vec3 vXzN; varying float vXzKind; varying vec2 vXzAx; uniform vec2 uXzOrg; uniform vec2 uXzAxis;')
      .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvec4 xzWp = modelMatrix * vec4(transformed, 1.0); vXzW = xzWp.xyz; vXzN = normalize(mat3(modelMatrix) * objectNormal); vXzKind = aXzKind; vec2 xzRel = xzWp.xz - uXzOrg; vXzAx = vec2(dot(xzRel, uXzAxis), dot(xzRel, vec2(-uXzAxis.y, uXzAxis.x)));');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
varying vec3 vXzW; varying vec3 vXzN; varying float vXzKind; varying vec2 vXzAx; uniform float uXzBaseY;
float xzHash(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float xzNoise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(xzHash(i), xzHash(i + vec2(1.0, 0.0)), f.x), mix(xzHash(i + vec2(0.0, 1.0)), xzHash(i + vec2(1.0, 1.0)), f.x), f.y); }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
{
  float kind = floor(vXzKind + 0.5);
  float hy = vXzW.y - uXzBaseY;
  float nL = xzNoise(vXzW.xz * 0.22);
  if (kind > 0.5 && kind < 1.5) {
    // Bluestone courtyard slab running-bond joints (0.90 x 0.45 m)
    float row = floor(vXzAx.x / 0.45);
    vec2 uv = vec2((vXzAx.y + mod(row, 2.0) * 0.45) / 0.90, vXzAx.x / 0.45);
    vec2 f = fract(uv), fw = max(fwidth(uv), vec2(0.002));
    float fade = 1.0 - smoothstep(0.18, 0.55, max(fw.x, fw.y));
    float edge = min(min(f.x, 1.0 - f.x), min(f.y, 1.0 - f.y));
    float joint = (1.0 - smoothstep(0.02, 0.075, edge)) * fade;
    float tileVar = (xzHash(floor(uv)) - 0.5) * 0.14;
    float dust = (nL - 0.5) * 0.10;
    diffuseColor.rgb *= (1.0 + tileVar + dust) * (1.0 - 0.26 * joint);
  } else if (kind > 1.5 && kind < 2.5) {
    // Glazed olive-green roof tile ribs (0.26 m pitch) + overlapping courses (0.20 m vertical step)
    vec2 t = normalize(vec2(-vXzN.z, vXzN.x) + 1e-5);
    float wAlong = dot(vXzW.xz, t);
    float ribPh = wAlong / 0.26;
    float rib = 0.5 + 0.5 * sin(ribPh * 6.2831853);
    float ribFade = 1.0 - smoothstep(0.28, 0.95, fwidth(ribPh));
    float lap = fract(hy / 0.20);
    float lapLine = (1.0 - smoothstep(0.0, 0.16, lap)) * (1.0 - smoothstep(0.25, 0.8, fwidth(hy / 0.20)));
    diffuseColor.rgb *= mix(1.0, mix(0.76, 1.18, rib) * (1.0 - 0.16 * lapLine), ribFade);
    diffuseColor.rgb *= (0.94 + 0.12 * nL);
  } else if (kind > 2.5 && kind < 3.5) {
    // Golden ridge blocks
    float seg = fract((vXzAx.x + vXzAx.y) / 0.45);
    float jt = (1.0 - smoothstep(0.02, 0.08, min(seg, 1.0 - seg))) * (1.0 - smoothstep(0.2, 0.7, fwidth((vXzAx.x + vXzAx.y) / 0.45)));
    diffuseColor.rgb *= (1.06 - 0.24 * jt) * (0.95 + 0.10 * nL);
  } else if (kind > 3.5 && kind < 4.5) {
    // Shanxi grey brick masonry (0.26 x 0.075 m)
    float row = floor(hy / 0.075);
    vec2 t = normalize(vec2(-vXzN.z, vXzN.x) + 1e-5);
    vec2 buv = vec2((dot(vXzW.xz, t) + mod(row, 2.0) * 0.13) / 0.26, hy / 0.075);
    vec2 bf = fract(buv), bfw = max(fwidth(buv), vec2(0.002));
    float bFade = 1.0 - smoothstep(0.25, 0.75, max(bfw.x, bfw.y));
    float bEdge = min(min(bf.x, 1.0 - bf.x), min(bf.y, 1.0 - bf.y));
    float mortar = (1.0 - smoothstep(0.03, 0.10, bEdge)) * bFade;
    float damp = mix(0.76, 1.0, smoothstep(0.0, 1.4, hy));
    diffuseColor.rgb *= damp * (1.0 + (xzHash(floor(buv)) - 0.5) * 0.14) * (1.0 - 0.22 * mortar);
  } else if (kind > 4.5 && kind < 5.5) {
    // Vermilion lacquer walls/timber + subtle frieze accent near eaves
    float damp = mix(0.82, 1.0, smoothstep(0.0, 1.0, hy));
    float grain = 0.96 + 0.08 * xzNoise(vec2(vXzAx.x + vXzAx.y, hy * 0.35) * 1.4);
    float friezeBand = step(0.18, fract(hy * 0.165)) * (1.0 - step(0.28, fract(hy * 0.165))) * step(3.6, hy) * step(abs(vXzN.y), 0.35);
    diffuseColor.rgb *= damp * grain;
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.22, 0.42, 0.38), friezeBand * 0.32);
    float aoTop = mix(1.0, 0.80, smoothstep(4.8, 6.2, hy) * step(abs(vXzN.y), 0.35) * step(hy, 6.5));
    diffuseColor.rgb *= aoTop;
  } else if (kind > 5.5 && kind < 6.5) {
    // Granite podiums, imperial path, balustrades & tree-pit curbs
    float row = floor(hy / 0.35);
    vec2 t = normalize(vec2(-vXzN.z, vXzN.x) + 1e-5);
    vec2 suv = vec2((dot(vXzW.xz, t) + mod(row, 2.0) * 0.40) / 0.80, hy / 0.35);
    vec2 sf = fract(suv), sfw = max(fwidth(suv), vec2(0.002));
    float sFade = 1.0 - smoothstep(0.20, 0.65, max(sfw.x, sfw.y));
    float sEdge = min(min(sf.x, 1.0 - sf.x), min(sf.y, 1.0 - sf.y));
    float sJoint = (1.0 - smoothstep(0.02, 0.08, sEdge)) * sFade;
    diffuseColor.rgb *= (0.94 + 0.12 * nL) * (1.0 - 0.18 * sJoint);
  } else if (kind > 6.5 && kind < 7.5) {
    // Patinated bronze censer
    diffuseColor.rgb *= 0.88 + 0.24 * xzNoise(vXzW.xz * 2.5 + hy * 1.7);
  }
}`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
{
  float kind = floor(vXzKind + 0.5);
  if (kind > 1.5 && kind < 2.5) roughnessFactor *= 0.45;
  else if (kind > 2.5 && kind < 3.5) roughnessFactor = 0.38;
  else if (kind > 6.5 && kind < 7.5) roughnessFactor = 0.38;
}`)
      .replace('#include <metalnessmap_fragment>', `#include <metalnessmap_fragment>
{
  float kind = floor(vXzKind + 0.5);
  if (kind > 6.5 && kind < 7.5) metalnessFactor = 0.38;
}`);
  };
  mat.customProgramCacheKey = () => 'xz-guandi-arch-v2';
  return mat;
}

function balustradeRing(acc, P, L, W, baseY, postH = 1.05, skipSouthGap = 0) {
  const hw = W / 2, hl = L / 2;
  const addSpan = (ax, az, bx, bz) => {
    const len = Math.hypot(bx - ax, bz - az);
    const n = Math.max(1, Math.round(len / 2.6));
    const dx = (bx - ax) / n, dz = (bz - az) / n;
    for (let i = 0; i <= n; i++) {
      const px = ax + dx * i, pz = az + dz * i;
      box(acc, (a, b, y) => P(px + a, pz + b, y), 0.28, 0.28, baseY, baseY + postH, C.stone);
      box(acc, (a, b, y) => P(px + a, pz + b, y), 0.34, 0.34, baseY + postH, baseY + postH + 0.14, C.stone);
    }
    const mx = (ax + bx) * 0.5, mz = (az + bz) * 0.5;
    const isX = Math.abs(bx - ax) >= Math.abs(bz - az);
    const rL = isX ? Math.abs(bx - ax) : 0.16;
    const rW = isX ? 0.16 : Math.abs(bz - az);
    box(acc, (a, b, y) => P(mx + a, mz + b, y), rL, rW, baseY + 0.16, baseY + 0.58, C.stone);
    box(acc, (a, b, y) => P(mx + a, mz + b, y), rL, rW, baseY + 0.78, baseY + 0.92, C.stone);
  };
  addSpan(-hl, -hw, hl, -hw);
  addSpan(-hl, hw, hl, hw);
  if (skipSouthGap > 0) {
    addSpan(-hl, -hw, -hl, -skipSouthGap);
    addSpan(-hl, skipSouthGap, -hl, hw);
  } else {
    addSpan(-hl, -hw, -hl, hw);
  }
}

function bronzeCenser(acc, P, Y) {
  // Tiered octagonal stone pedestal
  box(acc, P, 3.2, 3.2, Y + 0.08, Y + 0.42, C.stone);
  box(acc, P, 2.5, 2.5, Y + 0.42, Y + 0.74, C.stone);
  // Tripod bronze legs + cauldron body + handles + double-eave lid
  for (const [lx, lz] of [[-0.65, -0.52], [0.65, -0.52], [0, 0.68]]) {
    box(acc, (a, b, y) => P(lx + a, lz + b, y), 0.28, 0.28, Y + 0.74, Y + 1.48, C.bronze);
  }
  box(acc, P, 1.75, 1.75, Y + 1.40, Y + 2.38, C.bronze);
  box(acc, P, 1.98, 1.98, Y + 2.28, Y + 2.48, C.bronze);
  for (const s of [-1, 1]) {
    box(acc, (a, b, y) => P(a, s * 1.05 + b, y), 0.26, 0.36, Y + 1.85, Y + 2.68, C.bronze);
  }
  // Proportionally stepped bronze double-eave lid (avoids hall-scale 1.9 m ridge chiwen blocks from roof())
  const lidTier = (w0, w1, y0, y1, col) => {
    const h0 = w0 * 0.5, h1 = w1 * 0.5;
    const b0 = [[-h0, -h0], [h0, -h0], [h0, h0], [-h0, h0]];
    const b1 = [[-h1, -h1], [h1, -h1], [h1, h1], [-h1, h1]];
    for (let k = 0; k < 4; k++) {
      const k1 = (k + 1) % 4;
      acc.quad(P(b0[k][0], b0[k][1], y0), P(b0[k1][0], b0[k1][1], y0), P(b1[k1][0], b1[k1][1], y1), P(b1[k][0], b1[k][1], y1), col);
    }
    acc.quad(P(-h1, -h1, y1), P(h1, -h1, y1), P(h1, h1, y1), P(-h1, h1, y1), col);
  };
  lidTier(2.38, 1.56, Y + 2.48, Y + 2.94, C.bronze);
  box(acc, P, 1.48, 1.48, Y + 2.92, Y + 3.06, C.ridge);
  lidTier(1.76, 0.58, Y + 3.06, Y + 3.52, C.bronze);
  box(acc, P, 0.34, 0.34, Y + 3.50, Y + 3.92, C.ridge);
}

function addImperialPathAndCourtyardProps(acc, at, F, Fx, Y, includePits = true) {
  // Raised carved stone Imperial Path (御道) along main axis, broken cleanly at hall podiums
  for (const [d0, d1] of [[-230, -214], [-196, -177], [-153, -143], [-115, -110], [-74, -55], [-45, -15]]) {
    const mid = (d0 + d1) * 0.5, len = d1 - d0;
    box(acc, F(mid), len, 5.6, Y + 0.08, Y + 0.24, C.stone);
    for (const s of [-1, 1]) box(acc, F(mid, s * 2.98), len, 0.36, Y + 0.08, Y + 0.28, C.stone);
  }
  // White-stone balustrades around 崇宁殿 moon terrace (d=-107, L=18, W=30) & 春秋楼 front terrace
  balustradeRing(acc, F(-107), 18, 30, Y + 1.56, 1.02, 4.2);
  balustradeRing(acc, F(-10), 12, 34, Y + 1.76, 1.02, 4.5);
  // Two bronze tripod incense censers (青铜宝鼎香炉) on main axis
  bronzeCenser(acc, Fx(-58), Y);
  bronzeCenser(acc, Fx(-22), Y);
  // Stone tree-pit curbs around all real 3D courtyard trees
  if (includePits) {
    for (const [d, b] of [...GUANDI_CEDARS, ...GUANDI_SCHOLARS, ...GUANDI_GINKGOS]) {
      box(acc, Fx(d, b), 2.8, 2.8, Y + 0.06, Y + 0.36, C.stone);
      box(acc, Fx(d, b), 2.2, 2.2, Y + 0.30, Y + 0.39, C.dark);
    }
  }
}

function dougongCourse(acc, P, L, W, eaveY) {
  const hl = L / 2, hw = W / 2;
  // Dark-teal painted architrave frieze band beneath eaves
  for (const s of [-1, 1]) {
    box(acc, (a, b, y) => P(a, s * (hw + 0.08) + b, y), L + 0.24, 0.22, eaveY - 0.88, eaveY - 0.42, C.glazeB);
    box(acc, (a, b, y) => P(s * (hl + 0.08) + a, b, y), 0.22, W + 0.24, eaveY - 0.88, eaveY - 0.42, C.glazeB);
  }
  // Evenly spaced protruding wooden dougong brackets with golden caps
  const nL = Math.max(2, Math.round(L / 2.4));
  for (let i = 0; i <= nL; i++) {
    const a = -hl + 0.5 + (i / nL) * Math.max(0.2, L - 1.0);
    for (const s of [-1, 1]) {
      const bz = s * (hw + 0.28);
      box(acc, (aa, bb, y) => P(a + aa, bz + bb, y), 0.42, 0.56, eaveY - 0.52, eaveY - 0.06, C.wood);
      box(acc, (aa, bb, y) => P(a + aa, bz + bb, y), 0.48, 0.62, eaveY - 0.14, eaveY - 0.02, C.ridge);
    }
  }
  const nW = Math.max(2, Math.round(W / 2.4));
  for (let i = 1; i < nW; i++) {
    const b = -hw + 0.5 + (i / nW) * Math.max(0.2, W - 1.0);
    for (const s of [-1, 1]) {
      const ax = s * (hl + 0.28);
      box(acc, (aa, bb, y) => P(ax + aa, b + bb, y), 0.56, 0.42, eaveY - 0.52, eaveY - 0.06, C.wood);
      box(acc, (aa, bb, y) => P(ax + aa, b + bb, y), 0.62, 0.48, eaveY - 0.14, eaveY - 0.02, C.ridge);
    }
  }
}

const _plaqueTexCache = new Map();
function makeGuandiPlaqueTex(text, { bg = '#152b47', border = '#d8ae4e', fg = '#f8df8c' } = {}) {
  const key = `${text}|${bg}|${border}|${fg}`;
  if (_plaqueTexCache.has(key)) return _plaqueTexCache.get(key);
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 192;
  const ctx = c.getContext('2d');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, c.width, c.height);
  ctx.strokeStyle = border;
  ctx.lineWidth = 10;
  ctx.strokeRect(10, 10, c.width - 20, c.height - 20);
  ctx.lineWidth = 3;
  ctx.strokeRect(22, 22, c.width - 44, c.height - 44);
  ctx.fillStyle = fg;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const px = text.length <= 2 ? 104 : text.length === 3 ? 90 : 78;
  ctx.font = `bold ${px}px "KaiTi", "STKaiti", "SimSun", "Microsoft YaHei", serif`;
  ctx.fillText(text, c.width * 0.5, c.height * 0.54, c.width - 68);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  _plaqueTexCache.set(key, tex);
  return tex;
}

const GUANDI_PLAQUES = [
  { text: '气肃千秋', d: -50 - 0.58, b: 0, hOff: 8.45, w: 3.8, h: 1.25 },
  { text: '山海钟灵', d: -148 - 0.58, b: 0, hOff: 6.45, w: 3.4, h: 1.1 },
  { text: '春秋楼', d: 0 - 10.3 - 0.28, b: 0, hOff: 14.3, w: 4.6, h: 1.55 },
  { text: '大义参天', d: 0 - 11.5 - 0.28, b: 0, hOff: 7.4, w: 3.8, h: 1.25 },
  { text: '崇宁殿', d: -88 - 10.8 - 0.28, b: 0, hOff: 12.0, w: 4.4, h: 1.45 },
  { text: '神勇', d: -88 - 10.8 - 0.28, b: 0, hOff: 6.8, w: 3.2, h: 1.1 },
  { text: '御书楼', d: -130 - 6.3 - 0.28, b: 0, hOff: 9.8, w: 3.6, h: 1.2 },
  { text: '刀楼', d: -32 - 3.8 - 0.28, b: -26, hOff: 9.4, w: 2.6, h: 0.95 },
  { text: '印楼', d: -32 - 3.8 - 0.28, b: 26, hOff: 9.4, w: 2.6, h: 0.95 },
];

function mountGuandiPlaques(root, at, u, Y) {
  if (!XZ_DETAIL || typeof document === 'undefined') return [];
  const grp = new THREE.Group();
  grp.name = 'xz-guandi-plaques';
  const frameMat = new THREE.MeshStandardMaterial({ color: 0x3b2416, roughness: 0.65, metalness: 0.1 });
  const yaw = Math.atan2(-u[0], -u[1]);
  const plaqueMats = [];
  const REPLACED_PLAQUES = new Set(['崇宁殿', '神勇', '春秋楼', '大义参天']);
  for (const pl of GUANDI_PLAQUES) {
    if (XZ_GLB && REPLACED_PLAQUES.has(pl.text)) continue;
    const [wx, wz] = at(pl.d, pl.b);
    const holder = new THREE.Group();
    holder.position.set(wx, Y + pl.hOff, wz);
    holder.rotation.y = yaw;
    const frm = new THREE.Mesh(new THREE.BoxGeometry(pl.w + 0.24, pl.h + 0.24, 0.16), frameMat);
    frm.castShadow = true;
    frm.receiveShadow = true;
    const tex = makeGuandiPlaqueTex(pl.text);
    const faceMat = new THREE.MeshStandardMaterial({
      map: tex,
      emissiveMap: tex,
      emissive: new THREE.Color(0xffe6aa),
      emissiveIntensity: 0,
      roughness: 0.42,
      metalness: 0.18,
    });
    plaqueMats.push(faceMat);
    const face = new THREE.Mesh(new THREE.PlaneGeometry(pl.w, pl.h), faceMat);
    face.position.z = 0.09;
    holder.add(frm, face);
    grp.add(holder);
  }
  mergeGroupByMaterial(grp, { THREE });
  root.add(grp);
  return plaqueMats;
}

function makeIncensePuffTex() {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 64;
  const ctx = c.getContext('2d');
  const grad = ctx.createRadialGradient(32, 32, 2, 32, 32, 30);
  grad.addColorStop(0, 'rgba(235, 224, 206, 0.72)');
  grad.addColorStop(0.45, 'rgba(218, 206, 190, 0.34)');
  grad.addColorStop(1, 'rgba(205, 196, 184, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 64, 64);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function mountGuandiNightLighting(root, at, u, Y, plaqueMats = [], camera = null) {
  if (!XZ_DETAIL) return null;
  const grp = new THREE.Group();
  grp.name = 'xz-guandi-night';
  const lanternWoodMat = new THREE.MeshStandardMaterial({ color: 0x2a1812, roughness: 0.62 });
  const lanternGoldMat = new THREE.MeshStandardMaterial({ color: 0xc89a3c, roughness: 0.38, metalness: 0.55 });
  const lanternSilkMat = new THREE.MeshStandardMaterial({
    color: 0xa61c14,
    emissive: new THREE.Color(0xdc1e0c),
    emissiveIntensity: 0,
    roughness: 0.45,
  });
  const stonePostMat = new THREE.MeshStandardMaterial({ color: 0xb9b3a7, roughness: 0.88 });
  const postRedMat = new THREE.MeshStandardMaterial({ color: 0x8f2c24, roughness: 0.68 });

  const bodyGeo = new THREE.CylinderGeometry(0.32, 0.28, 0.66, 8);
  const capGeo = new THREE.CylinderGeometry(0.24, 0.34, 0.14, 8);
  const baseGeo = new THREE.CylinderGeometry(0.29, 0.20, 0.12, 8);
  const finialGeo = new THREE.CylinderGeometry(0.05, 0.08, 0.16, 6);
  const tasselGeo = new THREE.CylinderGeometry(0.05, 0.03, 0.36, 6);

  const makeLanternMesh = (scale = 1.0) => {
    const lg = new THREE.Group();
    const body = new THREE.Mesh(bodyGeo, lanternSilkMat);
    const cap = new THREE.Mesh(capGeo, lanternWoodMat);
    cap.position.y = 0.39;
    const base = new THREE.Mesh(baseGeo, lanternGoldMat);
    base.position.y = -0.38;
    const finial = new THREE.Mesh(finialGeo, lanternGoldMat);
    finial.position.y = 0.52;
    const tassel = new THREE.Mesh(tasselGeo, postRedMat);
    tassel.position.y = -0.60;
    lg.add(body, cap, base, finial, tassel);
    if (scale !== 1.0) lg.scale.setScalar(scale);
    return lg;
  };

  const addHangingLantern = (d, b, y, scale = 1.0) => {
    const [wx, wz] = at(d, b);
    const lg = makeLanternMesh(scale);
    lg.position.set(wx, y, wz);
    grp.add(lg);
  };

  // 气肃千秋坊 & 山海钟灵坊
  for (const s of [-1, 1]) {
    addHangingLantern(-50, s * 4.4, Y + 6.9, 1.12);
    addHangingLantern(-50, s * 7.2, Y + 5.8, 0.96);
    addHangingLantern(-148, s * 4.0, Y + 5.1, 0.98);
    // 崇宁殿 south eaves
    addHangingLantern(-99.4, s * 4.5, Y + 6.0, 1.10);
    addHangingLantern(-99.4, s * 11.5, Y + 6.0, 1.05);
    // 刀楼 / 印楼 south eaves
    addHangingLantern(-37.2, -26 + s * 2.8, Y + 5.5, 0.95);
    addHangingLantern(-37.2, 26 + s * 2.8, Y + 5.5, 0.95);
    // 春秋楼 south eaves & upper gallery
    addHangingLantern(-12.0, s * 4.5, Y + 6.3, 1.15);
    addHangingLantern(-12.0, s * 11.5, Y + 6.3, 1.05);
    addHangingLantern(-10.6, s * 5.0, Y + 13.4, 1.0);
  }

  // 6 Imperial Path palace lantern standards (宫灯柱)
  const plinthGeo = new THREE.BoxGeometry(0.68, 0.62, 0.68);
  const poleGeo = new THREE.BoxGeometry(0.20, 3.5, 0.20);
  const armGeo = new THREE.BoxGeometry(0.14, 0.14, 0.72);
  const yaw = Math.atan2(-u[0], -u[1]);
  for (const d of [-62, -40, -20]) {
    for (const s of [-1, 1]) {
      const b = s * 6.2;
      const [wx, wz] = at(d, b);
      const sg = new THREE.Group();
      sg.position.set(wx, Y + 0.12, wz);
      sg.rotation.y = yaw;
      const plinth = new THREE.Mesh(plinthGeo, stonePostMat);
      plinth.position.y = 0.31;
      plinth.castShadow = true; plinth.receiveShadow = true;
      const pole = new THREE.Mesh(poleGeo, postRedMat);
      pole.position.y = 0.62 + 1.75;
      pole.castShadow = true;
      const cap = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.16, 0.32), lanternGoldMat);
      cap.position.y = 4.18;
      const arm = new THREE.Mesh(armGeo, lanternWoodMat);
      arm.rotation.y = s < 0 ? Math.PI * 0.5 : -Math.PI * 0.5;
      arm.position.set(-s * 0.34, 3.92, 0);
      const lHead = makeLanternMesh(0.95);
      lHead.position.set(-s * 0.56, 3.42, 0);
      sg.add(plinth, pole, cap, arm, lHead);
      grp.add(sg);
      addLampPool(wx, Y + 0.12, wz, 0, { reach: 0, h: 4.8, k: 1.6, warm: true });
    }
  }

  // Warm 3000K ground light pools under key gates/terraces
  for (const [d, b] of [
    [-50, -3.8], [-50, 3.8],
    [-103, -5.5], [-103, 5.5],
    [-39, -26], [-39, 26],
    [-14, -5.5], [-14, 5.5],
  ]) {
    const [wx, wz] = at(d, b);
    addLampPool(wx, Y + 0.12, wz, 0, { reach: 0, h: 5.8, k: 1.65, warm: true });
  }

  // Batch all lanterns and lamp-standard parts by shared material (collapses ~178 meshes to 5 draws)
  mergeGroupByMaterial(grp, { THREE });

  // 2 warm architectural PointLights illuminating 气肃千秋坊 & 春秋楼 at night (skipped under COLD_OPT to avoid full-scene shader recompile)
  const [px1, pz1] = at(-54, 0);
  const [px2, pz2] = at(-15, 0);
  const lPaifang = COLD_OPT ? null : new THREE.PointLight(0xffae52, 0, 46, 1.65);
  const lChunqiu = COLD_OPT ? null : new THREE.PointLight(0xffae52, 0, 62, 1.6);
  if (lPaifang && lChunqiu) {
    lPaifang.position.set(px1, Y + 7.5, pz1);
    lChunqiu.position.set(px2, Y + 11.5, pz2);
    grp.add(lPaifang, lChunqiu);
  } else {
    addLampPool(px1, Y + 0.12, pz1, 0, { reach: 0, h: 7.5, k: 1.65, warm: true });
    addLampPool(px2, Y + 0.12, pz2, 0, { reach: 0, h: 9.5, k: 1.75, warm: true });
  }

  // Bronze censers (d=-58, d=-22) warm ember glow, firelight pool, and gentle rising incense wisps
  const censerFx = new THREE.Group();
  censerFx.name = 'xz-guandi-censer-fx';
  const emberMat = new THREE.MeshStandardMaterial({
    color: 0x4a1204,
    emissive: new THREE.Color(0xff420a),
    emissiveIntensity: 0,
    roughness: 0.9,
    metalness: 0.0,
  });
  const emberGeo = new THREE.BoxGeometry(2.04, 0.14, 2.04);
  const censerLights = [];
  const censerCenters = [];
  const censerYaw = Math.atan2(-u[0], -u[1]);
  for (const cd of [-58, -22]) {
    const [cx, cz] = at(cd, 0);
    censerCenters.push([cx, cz]);
    const ember = new THREE.Mesh(emberGeo, emberMat);
    ember.position.set(cx, Y + 2.46, cz);
    ember.rotation.y = censerYaw;
    ember.userData.noAO = true;
    censerFx.add(ember);
    addLampPool(cx, Y + 0.12, cz, 0, { reach: 0, h: 3.4, k: 1.45, warm: true });
    if (!COLD_OPT) {
      const cl = new THREE.PointLight(0xff7824, 0, 14, 1.9);
      cl.position.set(cx, Y + 2.55, cz);
      censerFx.add(cl);
      censerLights.push(cl);
    }
  }

  const PUFF_COUNT = 24;
  const puffTex = makeIncensePuffTex();
  const puffMat = new THREE.MeshBasicMaterial({
    map: puffTex || undefined,
    color: 0xe6ddd0,
    transparent: true,
    opacity: 0.08,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const puffGeo = new THREE.PlaneGeometry(0.68, 0.68);
  const incenseMesh = new THREE.InstancedMesh(puffGeo, puffMat, PUFF_COUNT);
  incenseMesh.name = 'xz-guandi-incense';
  incenseMesh.userData.noAO = true;
  incenseMesh.frustumCulled = false;
  censerFx.add(incenseMesh);
  root.add(censerFx);

  const pMat4 = new THREE.Matrix4();
  const pPos = new THREE.Vector3();
  const pScl = new THREE.Vector3();
  const pQuat = new THREE.Quaternion();
  const midX = (censerCenters[0][0] + censerCenters[1][0]) * 0.5;
  const midZ = (censerCenters[0][1] + censerCenters[1][1]) * 0.5;
  const updateIncense = (tSec) => {
    for (let i = 0; i < PUFF_COUNT; i++) {
      const [cx, cz] = censerCenters[i % 2];
      const phase = ((tSec * 0.14) + i * (1 / 12)) % 1;
      const swayX = Math.sin(tSec * 0.65 + i * 1.9) * (0.08 + phase * 0.36) + phase * 0.22;
      const swayZ = Math.cos(tSec * 0.5 + i * 1.3) * (0.08 + phase * 0.28);
      const yy = Y + 3.45 + phase * 2.8;
      const sc = (0.35 + phase * 0.85) * Math.sin(Math.min(1, phase * 1.05) * Math.PI);
      pPos.set(cx + swayX, yy, cz + swayZ);
      if (camera?.quaternion) pQuat.copy(camera.quaternion);
      else pQuat.identity();
      pScl.setScalar(Math.max(0.05, sc));
      pMat4.compose(pPos, pQuat, pScl);
      incenseMesh.setMatrixAt(i, pMat4);
    }
    incenseMesh.instanceMatrix.needsUpdate = true;
  };
  updateIncense(0);

  let lastN = -1;
  const syncNight = (forceVal) => {
    const raw = forceVal !== undefined ? forceVal : (typeof window !== 'undefined' ? window.__yhNight : 0);
    const n = Math.max(0, Math.min(1, Number.isFinite(raw) ? raw : 0));
    if (Math.abs(n - lastN) <= 0.004) return;
    lastN = n;
    lanternSilkMat.emissiveIntensity = n * 1.45;
    for (const pm of plaqueMats) pm.emissiveIntensity = n * 0.72;
    const hnm = root.userData.heroNightMats;
    if (hnm) for (const e of hnm) e.mat.emissiveIntensity = n * e.maxI;
    if (lPaifang) lPaifang.intensity = n * 68;
    if (lChunqiu) lChunqiu.intensity = n * 90;
    emberMat.emissiveIntensity = n * 1.35;
    for (const cl of censerLights) cl.intensity = n * 12;
    puffMat.opacity = 0.08 + n * 0.07;
  };
  syncNight();
  root.userData.syncNight = syncNight;
  if (typeof setInterval !== 'undefined') {
    setInterval(() => syncNight(), 250);
    setInterval(() => {
      if (camera?.position && Math.hypot(camera.position.x - midX, camera.position.z - midZ) > 420) return;
      updateIncense((typeof performance !== 'undefined' ? performance.now() : Date.now()) * 0.001);
    }, 66);
  }
  root.add(grp);
  return grp;
}

async function populateGuandiGrove(root, at, Y, renderer, camera, scene) {
  if (!renderer || !camera) return;
  try {
    const { cityPool7, ballGroup } = await import('./modules/veg2.js');
    const grove = new THREE.Group();
    grove.name = 'xz-guandi-grove';
    root.add(grove);
    const makePts = (coords, seedBase) => coords.map(([d, b], i) => {
      const [x, z] = at(d, b);
      const s = 0.88 + (((i * 37 + seedBase) % 100) / 100) * 0.26;
      return [x, Y + 0.34, z, ((i * 2.39996 + seedBase) % (Math.PI * 2)), s];
    });
    const speciesJobs = [
      [6, GUANDI_CEDARS, 13.0, 11],   // ve.xuesong ancient cedars
      [0, GUANDI_SCHOLARS, 11.5, 29], // ve.guohuai ancient scholar trees
      [4, GUANDI_GINKGOS, 11.0, 47],  // ve.yinxing ancient ginkgos
    ];
    for (const [idx, coords, targetH, seed] of speciesJobs) {
      const poolObj = cityPool7(idx, { renderer, camera, scene, targetH });
      if (poolObj?.pool) {
        const ref = poolObj.pool.cell(`xz-guandi-${idx}`, makePts(coords, seed), poolObj.scaleMul);
        if (ref) grove.add(ref);
      }
    }
    const shrubPts = GUANDI_SHRUBS.map(([d, b], i) => {
      const [x, z] = at(d, b);
      return [x, Y + 0.14, z, (i * 1.7) % (Math.PI * 2), 0.92 + (i % 3) * 0.12];
    });
    const shrubs = await ballGroup('daye_huangyang', shrubPts, camera, { mul: 1.0 });
    if (shrubs) grove.add(shrubs);
    window.__yhRegister?.(grove);
  } catch (err) {
    console.warn('xiezhou: grove populate skipped', err);
  }
}

// local frame of one building: centre (x, z), axis u (unit, "length" direction), v = perpendicular; P(a, b, y) → world
function frame(x, z, u) { const vx = -u[1], vz = u[0]; return (a, b, y) => [x + u[0] * a + vx * b, y, z + u[1] * a + vz * b]; }
function box(acc, P, L, W, y0, y1, col, top = col) {   // axis-aligned in the local frame, L along a, W along b
  const c = [[-L / 2, -W / 2], [L / 2, -W / 2], [L / 2, W / 2], [-L / 2, W / 2]];
  for (let k = 0; k < 4; k++) { const [a0, b0] = c[k], [a1, b1] = c[(k + 1) % 4]; acc.quad(P(a0, b0, y0), P(a1, b1, y0), P(a1, b1, y1), P(a0, b0, y1), col); }
  acc.quad(P(-L / 2, -W / 2, y1), P(L / 2, -W / 2, y1), P(L / 2, W / 2, y1), P(-L / 2, W / 2, y1), top);
}
// 歇山 (g < 1: gable line at fraction g up the slope) or 庑殿 (g = 1) roof over an L × W eave rectangle at y = e, ridge at H
function roof(acc, P, L, W, e, H, g, col, ridgeCol) {
  const hw = W / 2, a = g >= 1 ? Math.max(0.5, L / 2 - hw) : L / 2 - hw * g * 0.9, yg = e + (H - e) * g, wg = hw * (1 - g);
  for (const s of [-1, 1]) {   // long slopes (planar pentagon/trapezoid)
    acc.quad(P(-L / 2, s * hw, e), P(L / 2, s * hw, e), P(a, s * wg, yg), P(-a, s * wg, yg), col);
    if (g < 1) acc.quad(P(-a, s * wg, yg), P(a, s * wg, yg), P(a, 0, H), P(-a, 0, H), col);
  }
  for (const s of [-1, 1]) {   // ends: hip skirt + vertical gable (歇山) or hip triangle (庑殿)
    if (g >= 1) acc.tri(P(s * L / 2, -hw, e), P(s * L / 2, hw, e), P(s * a, 0, H), col);
    else { acc.quad(P(s * L / 2, -hw, e), P(s * L / 2, hw, e), P(s * a, wg, yg), P(s * a, -wg, yg), col); acc.tri(P(s * a, -wg, yg), P(s * a, wg, yg), P(s * a, 0, H), ridgeCol); }
  }
  box(acc, P, 2 * a + 0.6, 0.7, H - 0.2, H + 0.9, ridgeCol);   // 正脊
  for (const s of [-1, 1]) box(acc, (aa, bb, y) => P(s * (a + 0.1) + aa, bb, y), 1.0, 1.0, H - 0.2, H + 1.9, ridgeCol);   // 鸱吻 (blocks)
}
// pent eave (腰檐 / lower eave of 重檐) around an L × W body at height y, out d m, drop dh
function pent(acc, P, L, W, y, d, dh, col) {
  const c = [[-L / 2, -W / 2], [L / 2, -W / 2], [L / 2, W / 2], [-L / 2, W / 2]], o = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
  for (let k = 0; k < 4; k++) { const k1 = (k + 1) % 4;
    acc.quad(P(c[k][0], c[k][1], y), P(c[k1][0], c[k1][1], y), P(c[k1][0] + o[k1][0] * d, c[k1][1] + o[k1][1] * d, y - dh), P(c[k][0] + o[k][0] * d, c[k][1] + o[k][1] * d, y - dh), col); }
}
// hall: podium (pH) + body (L × W, wall height bH) + optional lower eave (重檐) + roof; storeys > 1 → 楼 with 腰檐 per storey
function hall(acc, P, o) {
  const { L, W, pH = 1.2, H, g = 0.45, storeys = 1, eaves = 1, body = C.red, base = 0 } = o, ov = o.ov ?? 1.6;
  box(acc, P, L + 3, W + 3, base - 2, base + pH, C.stone);
  const y0 = base + pH, roofH = Math.min(W * 0.42, (H - pH) * 0.38), e = base + H - roofH;   // top roof takes ~38 % of the height 【估】
  const lower = eaves - storeys;   // extra eaves beyond one per storey = 重檐 skirts on the top storey
  let yb = y0;
  for (let s = 0; s < storeys; s++) {
    const top = s === storeys - 1 ? e : y0 + (e - y0) * (s + 1) / storeys, shrink = s * 1.2;
    box(acc, P, L - shrink * 2, W - shrink * 2, yb, top, body, C.dark);
    if (s < storeys - 1) { pent(acc, P, L - shrink * 2, W - shrink * 2, top - 0.4, ov + 0.6, 1.6, C.glaze); box(acc, P, L - shrink * 2 + 0.4, W - shrink * 2 + 0.4, top - 0.6, top, C.wood); }   // 腰檐 + 平座
    yb = top;
  }
  if (lower > 0) pent(acc, P, L - (storeys - 1) * 2.4, W - (storeys - 1) * 2.4, e - (e - y0) / storeys * 0.45, ov + 0.8, 1.8, C.glaze);
  const Ls = L - (storeys - 1) * 2.4, Ws = W - (storeys - 1) * 2.4;
  if (XZ_DETAIL) {
    dougongCourse(acc, P, Ls, Ws, e);
    for (let s = 0; s < storeys - 1; s++) {
      const top = y0 + (e - y0) * (s + 1) / storeys, shrink = s * 1.2;
      dougongCourse(acc, P, L - shrink * 2, W - shrink * 2, top - 0.4);
    }
  }
  roof(acc, P, Ls + 2 * ov, Ws + 2 * ov, e, base + H - 1.0, g, C.glaze, C.ridge);
  if (o.cross) { const P2 = (a, b, y) => P(b, a, y); roof(acc, P2, Ws + 2 * ov, Ls + 2 * ov, e + 0.2, base + H - 1.0, g, C.glaze, C.ridge); }
}
function paifang(acc, P, w, h, base) {   // 牌坊: 4 posts + 3 lintels + small roofs 【估】
  for (const a of [-w / 2, -w / 6, w / 6, w / 2]) box(acc, (aa, bb, y) => P(a + aa, bb, y), 0.8, 0.8, base, base + h, C.red);
  box(acc, P, w + 1, 1.0, base + h - 2.2, base + h - 1.2, C.wood);
  roof(acc, P, w / 3 + 2, 2.6, base + h - 0.4, base + h + 1.2, 1, C.glaze, C.ridge);
  for (const s of [-1, 1]) roof(acc, (aa, bb, y) => P(s * w / 3 + aa, bb, y), w / 3, 2.2, base + h - 1.4, base + h - 0.2, 1, C.glaze, C.ridge);
}
function cypress(acc, x, y, z, h, r) {   // cone crown on a short trunk 【估】
  const n = 6, top = [x, y + h, z];
  for (let k = 0; k < n; k++) { const a0 = k / n * Math.PI * 2, a1 = (k + 1) / n * Math.PI * 2;
    acc.tri([x + Math.cos(a0) * r, y + h * 0.25, z + Math.sin(a0) * r], top, [x + Math.cos(a1) * r, y + h * 0.25, z + Math.sin(a1) * r], C.cypress); }
}

export function init(scene, context) {
  if (Q.get('xz') === '0') return null;
  const existing = xiezhouInitByScene.get(scene);
  if (existing) return existing;
  const task = initOnce(scene, context);
  xiezhouInitByScene.set(scene, task);
  task.catch(() => xiezhouInitByScene.delete(scene));
  return task;
}

function courtSurfaceY(d, b, Y) {
  const ab = Math.abs(b);
  let h = Y + 0.12;
  if (Math.abs(d + 88) <= 12.5 && ab <= 17.5) h = Math.max(h, Y + 2.0);
  else if (Math.abs(d + 107) <= 9.2 && ab <= 15.2) h = Math.max(h, Y + 1.6);
  else if (Math.abs(d) <= 13.2 && ab <= 17.2) h = Math.max(h, Y + 1.8);
  else if (Math.abs(d + 165) <= 11.2 && ab <= 16.4) h = Math.max(h, Y + 1.4);
  else if (Math.abs(d + 130) <= 9.2 && ab <= 10.2) h = Math.max(h, Y + 1.2);
  else if (Math.abs(d + 140.5) <= 4.7 && ab <= 4.2) h = Math.max(h, Y + 1.2);
  else if (Math.abs(d + 119.5) <= 4.7 && ab <= 8.2) h = Math.max(h, Y + 1.2);
  else if (Math.abs(d + 205) <= 5.9 && ab <= 8.6) h = Math.max(h, Y + 1.2);
  else if (Math.abs(d + 32) <= 6.7 && Math.abs(ab - 26) <= 6.7) h = Math.max(h, Y + 1.2);
  return h;
}

function mountGuandiHeroHalls(root, at, u, Y) {
  if (!XZ_GLB) return;
  const heroNightMats = [];
  root.userData.heroNightMats = heroNightMats;
  if (typeof window !== 'undefined') window.__xzHeroHalls = { chongning: false, chunqiu: false };
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  const yaw = Math.atan2(-u[0], -u[1]);
  const specs = [
    { key: 'chongning', file: 'models/landmarks/guandi_chongning.glb', d: -88, name: 'xz-chongning-glb' },
    { key: 'chunqiu', file: 'models/landmarks/guandi_chunqiu.glb', d: 0, name: 'xz-chunqiu-glb' },
  ];
  for (const sp of specs) {
    if (typeof window !== 'undefined') window.__yhPending = (window.__yhPending || 0) + 1;
    loadGLBCached(loader, import.meta.env.BASE_URL + sp.file, { cache: true, retries: 2 })
      .then((g) => {
        const grp = g.scene;
        grp.name = sp.name;
        const [wx, wz] = at(sp.d, 0);
        grp.position.set(wx, Y, wz);
        grp.rotation.y = yaw;
        const seen = new Set();
        grp.traverse((o) => {
          if (!o.isMesh || !o.material) return;
          o.castShadow = true;
          o.receiveShadow = true;
          const m = o.material;
          if (m.map) m.map.anisotropy = 8;
          if (seen.has(m)) return;
          seen.add(m);
          const n = m.name || '';
          if (/gd_lattice/i.test(n)) {
            if (m.map) m.emissiveMap = m.map;
            m.emissive = new THREE.Color(0xffbe68);
            m.emissiveIntensity = 0;
            heroNightMats.push({ mat: m, maxI: 0.90 });
          } else if (/gd_plaque_/i.test(n)) {
            if (m.map) m.emissiveMap = m.map;
            m.emissive = new THREE.Color(0xffe6aa);
            m.emissiveIntensity = 0;
            heroNightMats.push({ mat: m, maxI: 1.25 });
          } else if (/gd_vermilion/i.test(n)) {
            if (m.map) m.emissiveMap = m.map;
            m.emissive = new THREE.Color(0xd95838);
            m.emissiveIntensity = 0;
            heroNightMats.push({ mat: m, maxI: 0.24 });
          } else if (/gd_dougong|gd_glaze_gold/i.test(n)) {
            if (m.map) m.emissiveMap = m.map;
            m.emissive = new THREE.Color(0xffbe68);
            m.emissiveIntensity = 0;
            heroNightMats.push({ mat: m, maxI: 0.22 });
          } else if (/gd_bluestone|gd_dragon_stone/i.test(n)) {
            m.emissive = new THREE.Color(0xd8dce8);
            m.emissiveIntensity = 0;
            heroNightMats.push({ mat: m, maxI: 0.14 });
          }
        });
        root.add(grp);
        window.__yhRegister?.(grp);
        if (typeof window !== 'undefined' && window.__xzHeroHalls) window.__xzHeroHalls[sp.key] = true;
        if (root.userData.syncNight) {
          const cur = typeof window !== 'undefined' ? (window.__yhNight || 0) : 0;
          for (const e of heroNightMats) e.mat.emissiveIntensity = cur * e.maxI;
        }
      })
      .catch((e) => console.warn('guandi hall GLB load failed:', sp.file, e?.message || e))
      .finally(() => {
        if (typeof window !== 'undefined') window.__yhPending = Math.max(0, (window.__yhPending || 1) - 1);
      });
  }
}

function buildFallbackTemple(scene, renderer = null, camera = null) {
  const cx = -13522.34, cz = 11464.51;
  const Y = (typeof window !== 'undefined' && window.__slFarHeightAt?.(cx, cz)) ?? -17.64;
  const u = [0, -1];
  const T = frame(cx, cz - 140, u);
  const at = (d, b = 0) => { const p = T(d, b, 0); return [p[0], p[2]]; };
  const F = (d, b = 0) => { const [x, z] = at(d, b); return frame(x, z, u); };
  const Fx = (d, b = 0) => { const [x, z] = at(d, b); return frame(x, z, [-u[1], u[0]]); };
  const root = new THREE.Group(); root.name = 'xiezhou';
  const acc = new Acc();
  box(acc, F(-120), 420, 420, Y - 1.5, Y - 0.04, C.stone);
  const len = 265, w = 104, mid = -107.5, P = F(mid);
  for (const s of [-1, 1]) {
    box(acc, (a, b, y) => P(a, s * w / 2 + b, y), len, 1.6, Y - 1, Y + 6, C.redWall, C.cap);
    roof(acc, (a, b, y) => P(a, s * (w / 2 - 3.2) + b, y), len - 8, 6.0, Y + 3.6, Y + 5.2, 1, C.glazeB, C.ridge);
  }
  for (const [e, gap] of [[-1, 13], [1, 6]]) for (const s of [-1, 1]) box(acc, (a, b, y) => P(e * len / 2 + a, s * (gap + (w / 2 - gap) / 2) + b, y), 1.6, w / 2 - gap + 0.8, Y - 1, Y + 6, C.redWall, C.cap);
  box(acc, F(-116.5), 283, 102.4, Y - 0.6, Y + 0.12, C.pave);
  box(acc, Fx(-252), 26, 1.6, Y - 1, Y + 6.2, C.glazeB, C.ridge); roof(acc, Fx(-252), 27.5, 2.6, Y + 6.2, Y + 7.4, 1, C.glaze, C.ridge);
  hall(acc, Fx(-205), { L: 13.8, W: 8.4, H: 10, base: Y, g: 0.45 });
  hall(acc, Fx(-165), { L: 29.4, W: 19, H: 12, base: Y, g: 1, pH: 1.4 });
  paifang(acc, Fx(-148), 14, 8, Y);
  hall(acc, Fx(-130), { L: 17, W: 15, H: 17.04, base: Y, storeys: 2, eaves: 3, g: 0.45 });
  if (!XZ_GLB) box(acc, F(-88 - 19), 18, 30, Y - 1, Y + 1.6, C.stone);
  if (!XZ_GLB) hall(acc, Fx(-88), { L: 31.5, W: 21.6, H: 20.32, base: Y, eaves: 2, g: 0.45, pH: 2.0, ov: 2.0 });
  paifang(acc, Fx(-50), 16, 10, Y);
  for (const s of [-1, 1]) hall(acc, Fx(-32, s * 26), { L: 10, W: 10, H: 17, base: Y, storeys: 2, eaves: 3, g: 0.45, cross: true });
  if (!XZ_GLB) hall(acc, Fx(0), { L: 31, W: 23, H: 23.41, base: Y, storeys: 2, eaves: 3, g: 0.45, pH: 1.8, ov: 2.0 });
  if (XZ_DETAIL) addImperialPathAndCourtyardProps(acc, at, F, Fx, Y, !!(renderer && camera));
  if (!XZ_DETAIL || !renderer || !camera) {
    for (let d = -228; d <= 10; d += 14) for (const s of [-1, 1]) { if (Math.abs(d + 88) < 20 || Math.abs(d + 165) < 14) continue; const [x, z] = at(d, s * (40 + ((d * 7) % 5))); cypress(acc, x, Y, z, 13 + ((d * 13) % 5), 2.6); }
  }
  const archMat = XZ_DETAIL ? makeGuandiArchMaterial(Y, cx, cz - 140, u) : new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.75, side: THREE.DoubleSide });
  const m = new THREE.Mesh(acc.geo({ fixUpNormals: XZ_DETAIL }), archMat);
  m.castShadow = m.receiveShadow = XZ_DETAIL; m.name = 'xz-guandimiao-fallback'; root.add(m);
  if (XZ_DETAIL) {
    const plaqueMats = mountGuandiPlaques(root, at, u, Y);
    mountGuandiNightLighting(root, at, u, Y, plaqueMats, camera);
  }
  mountGuandiHeroHalls(root, at, u, Y);
  scene.add(root); window.__yhRegister?.(root);
  if (XZ_DETAIL && renderer && camera) populateGuandiGrove(root, at, Y, renderer, camera, scene);
  if (typeof window !== 'undefined' && window.__slFarXZ) window.__slFarXZ.layers.set(7);
  const sp = at(SPOTS.guandi.courtAxisD, 0);
  window.__xzHeightAt = (x, z) => (Math.abs(x - cx) < 210 && Math.abs(z - (cz - 20)) < 210 ? courtSurfaceY((cz - 140) - z, x - cx, Y) : null);
  window.__xz = { y0: Y, axis: u, fallback: true, spawn: { x: sp[0], z: sp[1], yaw: Math.atan2(-u[0], -u[1]) } };
  window.__yhTerrain?.notifyRegionReady?.('xiezhou');
  console.log('xiezhou: procedural fallback temple built at y', Y.toFixed(1));
}

async function initOnce(scene, { camera, base, renderer }) {
  const B = base + 'xiezhou/';
  const metaPromise = fetchJSON(B + 'meta.json').catch(() => null);
  let meta = null;
  let metaLoaded = false;
  let hasMeta = false;
  let cx = -13522.34;
  let cz = 11464.51;
  const ensureMeta = async () => {
    if (metaLoaded) return;
    meta = await metaPromise;
    hasMeta = !!(meta?.extent && meta?.terrain?.file && Number.isInteger(meta.terrain.n) && Number.isFinite(meta.terrain.step));
    if (hasMeta) {
      cx = (meta.extent.x0 + meta.extent.x1) / 2;
      cz = (meta.extent.z0 + meta.extent.z1) / 2;
    }
    metaLoaded = true;
  };
  const R = +(Q.get('xzr') || 7000);
  let done = false, attempts = 0, retryAt = 0, inFlight = null, forceRequested = false;
  const tick = (force = false) => {
    if (done) return Promise.resolve();
    if (force) forceRequested = true;
    if (inFlight) return inFlight;
    if (!force && !forceRequested && Date.now() < retryAt) return Promise.resolve();
    inFlight = (async () => {
      await ensureMeta();
      if (done) return;
      const shouldForce = force || forceRequested;
      const p = camera.position;
      if (!shouldForce && Math.hypot(Math.max(Math.abs(p.x - cx) - 1600, 0), Math.max(Math.abs(p.z - cz) - 1600, 0)) > R) return;
      window.__cityBusy = (window.__cityBusy || 0) + 1;
      try {
        if (hasMeta) await build(scene, meta, B, renderer, camera);
        else buildFallbackTemple(scene, renderer, camera);
        done = true;
      } catch (e) {
        if (e?.retryable === true && attempts < 5) {
          attempts++;
          retryAt = Date.now() + Math.min(30000, 1000 * (2 ** (attempts - 1)));
          console.warn('xiezhou: retry scheduled', attempts, e);
        } else {
          buildFallbackTemple(scene, renderer, camera);
          done = true;
          console.warn('xiezhou: using fallback temple', e);
        }
      } finally {
        window.__cityBusy = Math.max(0, (window.__cityBusy || 1) - 1);
      }
    })().finally(() => { inFlight = null; });
    return inFlight;
  };
  if (typeof window !== 'undefined') window.__xzEnsure = (force = false) => tick(force);
  const iv = setInterval(() => { if (done) clearInterval(iv); else tick(); }, 300);
  await ensureMeta();
  return { meta };
}

async function build(scene, meta, B, renderer, camera = null) {
  const [Hb, bj] = await Promise.all([fetchArrayBuffer(B + meta.terrain.file), fetchJSON(B + 'buildings.json')]);
  const n = meta.terrain.n, st = meta.terrain.step, E = meta.extent;
  if (Hb.byteLength !== n * n * Float32Array.BYTES_PER_ELEMENT || !Array.isArray(bj?.b)) throw new Error('Invalid Xiezhou terrain/building payload');
  const H = new Float32Array(Hb);
  const root = new THREE.Group(); root.name = 'xiezhou';
  // ---- temple frame: OBB of the OSM wall, u = long axis pointing north (−z) ----
  const wall = meta.temple.wall, o = obb(wall);
  let u = o.u; if (u[1] > 0) u = [-u[0], -u[1]];
  const aN = o.hu;   // north end of the precinct along u
  const C0 = (d) => aN - 130 + d;   // 春秋楼 at 130 m inside the north wall 【估】; d = offset along the axis (+ north)
  const T = frame(o.cx, o.cz, u);   // a along the axis (north +), b across
  // flatten the 正庙 court (d −245 … +25, |b| ≤ 50) to its mean terrain level 【估: the precinct is level】
  const hAt = (x, z) => { const j = Math.min(Math.max((x - E.x0) / st, 0), n - 1.001), i = Math.min(Math.max((z - E.z0) / st, 0), n - 1.001), j0 = j | 0, i0 = i | 0, a = j - j0, b = i - i0;
    return (H[i0 * n + j0] * (1 - a) + H[i0 * n + j0 + 1] * a) * (1 - b) + (H[(i0 + 1) * n + j0] * (1 - a) + H[(i0 + 1) * n + j0 + 1] * a) * b; };
  const local = (x, z) => { const dx = x - o.cx, dz = z - o.cz; return [dx * u[0] + dz * u[1], -dx * u[1] + dz * u[0]]; };
  const inCourt = (x, z, m = 0) => { const [a, b] = local(x, z), d = a - C0(0); return d > -260 - m && d < 30 + m && Math.abs(b) < 52 + m; };
  // city-8: court level = 20th percentile of the DSM inside (the mean took the old halls' roofs and the cypresses → the levelled
  // court stood proud of its surroundings and its 30 m ramps lit up as pale halos)
  const hv = []; for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) if (inCourt(E.x0 + j * st, E.z0 + i * st)) hv.push(H[i * n + j]); hv.sort((a, b) => a - b);
  const y0 = hv.length ? hv[Math.floor(hv.length * 0.2)] : hAt(o.cx, o.cz);
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { const x = E.x0 + j * st, z = E.z0 + i * st;
    // city-8d: level one more 25 m cell round the court before the 30 m ramp — the ramp started at the slab edge, so the 25 m ground
    // triangles cut through the paved forecourt (d −258 … −240) and left a spiky pale outline in front of 影壁/端门
    if (inCourt(x, z, 55)) { const [a, b] = local(x, z), d = a - C0(0), m = Math.max(0, Math.max(-285 - d, d - 55, Math.abs(b) - 77)) / 30; H[i * n + j] = y0 * (1 - m) + H[i * n + j] * m; } }
  // ---- terrain (vertex colour: loess farmland / town ground, 【估】 tones; slope darkens) ----
  // ground base = local far-backdrop colours (under MAP_FIX, matched per 100 m cell + feathered outer 280 m border into sl-far)
  const fCells = new Map();
  if (MAP_FIX) {
    const srcMeshes = window.__slFarMeshes?.length ? window.__slFarMeshes : (window.__slFarXZ ? [window.__slFarXZ] : []);
    const M = 450;
    for (const fm of srcMeshes) {
      const FP = fm?.geometry?.attributes?.position, FC = fm?.geometry?.attributes?.color;
      if (!FP || !FC) continue;
      for (let i = 0; i < FP.count; i++) {
        const fx = FP.getX(i), fz = FP.getZ(i);
        if (fx < E.x0 - M || fx > E.x1 + M || fz < E.z0 - M || fz > E.z1 + M) continue;
        fCells.set(Math.round(fx / 100) + ',' + Math.round(fz / 100), [FC.getX(i), FC.getY(i), FC.getZ(i)]);
      }
    }
  }
  let fA = lin('#7d8a5e'); { const fc = window.__slFarXZ?.geometry?.attributes?.color; if (fc) { let r = 0, g = 0, b = 0; for (let i = 0; i < fc.count; i++) { r += fc.getX(i); g += fc.getY(i); b += fc.getZ(i); } fA = new THREE.Color(r / fc.count, g / fc.count, b / fc.count); } }
  const sampleFarCol = (x, z, out) => {
    if (fCells.size) {
      const cx = Math.round(x / 100), cz = Math.round(z / 100);
      for (let r = 0; r <= 4; r++) {
        let best = null, bd = 1e9;
        for (let a = -r; a <= r; a++) for (let b = -r; b <= r; b++) {
          if (Math.max(Math.abs(a), Math.abs(b)) !== r) continue;
          const c = fCells.get((cx + a) + ',' + (cz + b));
          if (c) { const dd = a * a + b * b; if (dd < bd) { bd = dd; best = c; } }
        }
        if (best) { out.setRGB(best[0], best[1], best[2]); return out; }
      }
    }
    return out.copy(fA);
  };
  const fB = fA.clone().lerp(lin('#a39a78'), 0.35);
  { const P = [], Cc = [], I = [], col = new THREE.Color(), fLoc = new THREE.Color(), town = fA.clone().lerp(lin('#9e978a'), 0.6);
    const ssf = (t) => { t = Math.min(Math.max(t, 0), 1); return t * t * (3 - 2 * t); };
    const near = new Uint8Array(n * n); for (const b of bj.b) { const q = b.p[0], j = Math.round((q[0] - E.x0) / st), i = Math.round((q[1] - E.z0) / st); for (let di = -1; di <= 1; di++) for (let dj = -1; dj <= 1; dj++) { const ii = i + di, jj = j + dj; if (ii >= 0 && jj >= 0 && ii < n && jj < n) near[ii * n + jj] = 1; } }
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { const x = E.x0 + j * st, z = E.z0 + i * st, h = H[i * n + j]; P.push(x, h, z);
      const hx = (H[i * n + Math.min(j + 1, n - 1)] - H[i * n + Math.max(j - 1, 0)]) / (2 * st), hz = (H[Math.min(i + 1, n - 1) * n + j] - H[Math.max(i - 1, 0) * n + j]) / (2 * st);
      const nz = Math.sin(x * 0.013 + z * 0.021) * 0.5 + 0.5;
      if (MAP_FIX) {
        sampleFarCol(x, z, fLoc);
        col.copy(fLoc);
        const edgeDist = Math.min(x - E.x0, E.x1 - x, z - E.z0, E.z1 - z);
        const intW = ssf(edgeDist / 280);
        const qx = Math.floor(x / 180), qz = Math.floor(z / 180);
        const quilt = (Math.sin(qx * 1.7 + qz * 2.3) * 0.5 + 0.5) * 0.09 - 0.045;
        const fine = (Math.sin(x * 0.045) * Math.cos(z * 0.041) * 0.5) * 0.06;
        const SG = window.__slGround;
        if (SG) { const ww = SG.w(x, z, h); if (ww > 0) { const sc = SG.at(x, z); col.r += (sc[0] * (0.96 + 0.08 * nz) - col.r) * ww; col.g += (sc[1] * (0.96 + 0.08 * nz) - col.g) * ww; col.b += (sc[2] * (0.96 + 0.08 * nz) - col.b) * ww; } }
        col.multiplyScalar(1 + (quilt + fine) * intW);
        if (near[i * n + j]) col.lerp(town, 0.1 * intW);
        if (inCourt(x, z, -st)) col.lerp(C.pave, 0.42 * intW);
        col.multiplyScalar(1 - Math.min(0.10, Math.hypot(hx, hz) * 0.25));
      } else {
        col.copy(fA).lerp(fB, nz * 0.5); { const SG = window.__slGround; if (SG) { const ww = SG.w(x, z, h); if (ww > 0) { const sc = SG.at(x, z); col.r += (sc[0] * (0.96 + 0.08 * nz) - col.r) * ww; col.g += (sc[1] * (0.96 + 0.08 * nz) - col.g) * ww; col.b += (sc[2] * (0.96 + 0.08 * nz) - col.b) * ww; } } }   /* city-10: S2 ground */ if (near[i * n + j]) col.lerp(town, 0.1); if (inCourt(x, z, -st)) col.copy(fA).lerp(C.pave, 0.5);
        col.multiplyScalar(1 - Math.min(0.10, Math.hypot(hx, hz) * 0.25));
      }
      Cc.push(col.r, col.g, col.b); }
    for (let i = 0; i < n - 1; i++) for (let j = 0; j < n - 1; j++) { const a = i * n + j, b = a + 1, c = a + n, d = c + 1; I.push(a, c, b, b, c, d); }
    // 40 m skirts on the four edges (the neighbouring far chunks are a coarser 100–400 m grid) 【same as saltlake.js far chunks】
    const edge = (list) => { for (let k = 0; k < list.length - 1; k++) { const a = list[k], b = list[k + 1], va = P.length / 3; P.push(P[a * 3], P[a * 3 + 1] - 40, P[a * 3 + 2], P[b * 3], P[b * 3 + 1] - 40, P[b * 3 + 2]);
      Cc.push(Cc[a * 3], Cc[a * 3 + 1], Cc[a * 3 + 2], Cc[b * 3], Cc[b * 3 + 1], Cc[b * 3 + 2]); I.push(a, va, b, b, va, va + 1); } };
    const R0 = [...Array(n).keys()]; edge(R0); edge(R0.map(j => (n - 1) * n + j)); edge(R0.map(i => i * n)); edge(R0.map(i => i * n + n - 1));
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(Cc, 3)); g.setIndex(I); g.computeVertexNormals(); softNormals(g); g.computeBoundingSphere();
    const gMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.97, side: THREE.DoubleSide });
    if (MAP_FIX && window.__slFarOBC) {
      const obc = window.__slFarOBC;
      gMat.onBeforeCompile = (sh, r) => {
        obc(sh, r);
        sh.uniforms.uRidge = { value: [new THREE.Vector4(), new THREE.Vector4()] };
        sh.uniforms.uHoleF = { value: Array.from({ length: 16 }, () => new THREE.Vector4()) };
      };
      gMat.userData.hooks = ['slxz'];
      gMat.customProgramCacheKey = () => 'xz-ground-far-mf1';
    }
    const m = new THREE.Mesh(g, gMat); m.receiveShadow = false; m.name = 'xz-ground'; root.add(m); }
  // ---- roads / rail (ribbons with markings + embankment skirts over the ground) ----
  { const roadGeo = MAP_FIX
      ? buildSuburbRoadGeometry(meta.roads, { heightAt: hAt, lift: 0.28, skirtDepth: 1.4 })
      : (() => {
          const acc = new Acc(), road = lin('#59595a'), rail = lin('#4a4540');
          for (const r of meta.roads) { const w = r.w / 2, col = r.c === 'rail' ? rail : road;
            for (let k = 0; k < r.p.length - 1; k++) { const [ax, az] = r.p[k], [bx, bz] = r.p[k + 1], L = Math.hypot(bx - ax, bz - az); if (L < 0.5) continue;
              const nx = -(bz - az) / L * w, nz = (bx - ax) / L * w, ya = hAt(ax, az) + 0.3, yb = hAt(bx, bz) + 0.3;
              acc.quad([ax + nx, ya, az + nz], [bx + nx, yb, bz + nz], [bx - nx, yb, bz - nz], [ax - nx, ya, az - nz], col); } }
          return acc.geo();
        })();
    const m = new THREE.Mesh(roadGeo, MAP_FIX ? createSuburbRoadMaterial({ polygonOffsetFactor: -2, polygonOffsetUnits: -2, cacheKey: 'suburb-road-xz-v2' }) : new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2 })); m.name = 'xz-roads'; root.add(m); }
  // ---- 解州镇 buildings (3D-GloBFP): extruded footprints, walls with the city LOD1 window grid ----
  { const acc = new Acc(), pal = ['#cfc8bb', '#d9d3c7', '#bdb6aa', '#c7bfb0', '#d4cdbd'].map(lin), roofC = lin('#8f8a84'), tileC = lin('#5d6163');
    bj.b.forEach((b, k) => { const p = b.p;
      let effH = b.h;
      if (MAP_FIX) {
        const san = evaluateSuburbBuilding(p, b.h);
        const sSt = window.__suburbSanitiseStats || (window.__suburbSanitiseStats = { hidden: 0, capped: 0 });
        if (san.action === 'hide') { sSt.hidden++; return; }
        if (san.action === 'cap') { sSt.capped++; effH = san.h; }
      }
      const y0b = b.y - 2, y1 = b.y + effH, col = pal[k % pal.length];
      let A2 = 0; for (let i = 0; i < p.length; i++) { const a = p[i], c = p[(i + 1) % p.length]; A2 += a[0] * c[1] - c[0] * a[1]; }
      for (let i = 0; i < p.length; i++) { const a = p[i], c = p[(i + 1) % p.length]; if (A2 > 0) acc.quad([a[0], y0b, a[1]], [a[0], y1, a[1]], [c[0], y1, c[1]], [c[0], y0b, c[1]], col); else acc.quad([a[0], y0b, a[1]], [c[0], y0b, c[1]], [c[0], y1, c[1]], [a[0], y1, a[1]], col); }
      const ct = p.map(q => new THREE.Vector2(q[0], -q[1])); const tr = THREE.ShapeUtils.triangulateShape(ct, []);
      const rc = b.h < 4.5 ? tileC : roofC; for (const [i0, i1, i2] of tr) acc.tri([p[i0][0], y1, p[i0][1]], [p[i1][0], y1, p[i1][1]], [p[i2][0], y1, p[i2][1]], rc); });
    const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, side: THREE.DoubleSide });
    attachSuburbBuildingShader(mat, { hookKey: 'xz-bld-c7', bayW: 3.4, floorH: 3.0, roofScale: 16.0 });
    mat.userData.hookKey = 'xz-bld-c7';
    const m = new THREE.Mesh(acc.geo(), mat); m.castShadow = m.receiveShadow = false; m.name = 'xz-town'; root.add(m); }   // no CSM: double-sided flat geometry self-shadowed to black (guandi2, 7e)
  // ---- 关帝庙 main axis ----
  const acc = new Acc(), at = (d, b = 0) => { const p = T(C0(d), b, 0); return [p[0], p[2]]; };
  const F = (d, b = 0) => { const [x, z] = at(d, b); return frame(x, z, u); };   // building frame: a = along the axis
  const Fx = (d, b = 0) => { const [x, z] = at(d, b); return frame(x, z, [-u[1], u[0]]); };   // a = across (facade width)
  const Y = y0;
  // 正庙 enclosure: 宫墙 6 m 【估】 with grey coping; 回廊 suggested by a low colonnade roof along the sides
  { const len = 265, w = 104, mid = -107.5, P = F(mid);   // d −240 … +25
    for (const s of [-1, 1]) { box(acc, (a, b, y) => P(a, s * w / 2 + b, y), len, 1.6, Y - 1, Y + 6, C.redWall, C.cap);
      roof(acc, (a, b, y) => P(a, s * (w / 2 - 3.2) + b, y), len - 8, 6.0, Y + 3.6, Y + 5.2, 1, C.glazeB, C.ridge); }
    for (const [e, gap] of [[-1, 13], [1, 6]]) for (const s of [-1, 1]) box(acc, (a, b, y) => P(e * len / 2 + a, s * (gap + (w / 2 - gap) / 2) + b, y), 1.6, w / 2 - gap + 0.8, Y - 1, Y + 6, C.redWall, C.cap);
  }
  // city-8: paving of the levelled court as one crisp slab (d −258 … +25, wall to wall) instead of vertex colour on the 25 m ground
  box(acc, F(-116.5), 283, 102.4, Y - 0.6, Y + 0.12, C.pave);
  // 琉璃影壁 (d −252): 26 × 1.6 × 7 m 【估】
  box(acc, Fx(-252), 26, 1.6, Y - 1, Y + 6.2, C.glazeB, C.ridge); roof(acc, Fx(-252), 27.5, 2.6, Y + 6.2, Y + 7.4, 1, C.glaze, C.ridge);
  // 端门 (d −238): brick gate, centre bay higher, 3 dark openings 【估 24 × 8 m, 10 m】
  { const P = Fx(-238); box(acc, P, 10, 8, Y - 1, Y + 8, C.brick); for (const s of [-1, 1]) box(acc, (a, b, y) => P(s * 8.5 + a, b, y), 7, 7, Y - 1, Y + 6.5, C.brick);
    for (const [a, h] of [[0, 4.6], [-8.5, 3.6], [8.5, 3.6]]) box(acc, (aa, b, y) => P(a + aa, b, y), 3.2, 8.2, Y, Y + h, C.dark);
    roof(acc, P, 12, 10, Y + 8, Y + 11, 0.45, C.glaze, C.ridge); for (const s of [-1, 1]) roof(acc, (a, b, y) => P(s * 8.5 + a, b, y), 8, 9, Y + 6.5, Y + 8.6, 1, C.glaze, C.ridge); }
  // 钟楼 / 鼓楼 (d −222, ±38): brick base 6 m + timber upper, 重檐歇山 【估 9 × 9 m, 16 m】
  for (const s of [-1, 1]) { const P = Fx(-222, s * 38); box(acc, P, 10, 10, Y - 1, Y + 6, C.brick); hall(acc, P, { L: 7, W: 7, pH: 0.2, H: 10, base: Y + 6, eaves: 2, g: 0.45, ov: 1.2 }); }
  // 雉门 (d −205): 3 × 2 bays, 单檐歇山 【估 bays 4.6 / 4.2 m, 10 m】 + 文经门 / 武纬门
  hall(acc, Fx(-205), { L: 13.8, W: 8.4, H: 10, base: Y, g: 0.45 });
  for (const s of [-1, 1]) hall(acc, Fx(-205, s * 18), { L: 7, W: 6, H: 7.5, base: Y, g: 0.45, pH: 0.8 });
  // 午门 (d −165): 7 × 5 bays, 庑殿 【估 bays 4.2 / 3.8 m, 12 m】
  hall(acc, Fx(-165), { L: 29.4, W: 19, H: 12, base: Y, g: 1, pH: 1.4 });
  paifang(acc, Fx(-148), 14, 8, Y);   // 山海钟灵坊 【估】
  // 御书楼 (d −130): 2 storeys, 3 eaves 歇山, front 抱厦 1 bay 庑殿, rear 抱厦 3 bays; city-12: height 17.04 m (official figure via the
  // 豆包 H-group list, was 【估 19 m】) 【估 17 × 15 m plan】
  hall(acc, Fx(-130), { L: 17, W: 15, H: 17.04, base: Y, storeys: 2, eaves: 3, g: 0.45 });
  hall(acc, F(-130 - 10.5), { L: 6, W: 5, H: 8, base: Y, g: 1, pH: 1.2 });
  hall(acc, F(-130 + 10.5), { L: 6, W: 13, H: 7.5, base: Y, g: 0.3, pH: 1.2 });
  // 钟亭 / 碑亭 (d −112, ±28): small 重檐 pavilions 【估 6 × 6 m, 9 m】
  for (const s of [-1, 1]) hall(acc, Fx(-112, s * 28), { L: 6, W: 6, H: 9, base: Y, eaves: 2, g: 1, pH: 0.8, ov: 1.0 });
  // 崇宁殿 (d −88): 7 × 6 bays, 重檐歇山, 20.32 m (official) on a stone platform + 月台 【估 bays 4.5 / 3.6 m】
  if (!XZ_GLB) box(acc, F(-88 - 19), 18, 30, Y - 1, Y + 1.6, C.stone);   // 月台
  if (!XZ_GLB) hall(acc, Fx(-88), { L: 31.5, W: 21.6, H: 20.32, base: Y, eaves: 2, g: 0.45, pH: 2.0, ov: 2.0 });
  paifang(acc, Fx(-50), 16, 10, Y);   // 气肃千秋坊 (the tallest wooden 牌坊 on the axis) 【估】
  // 刀楼 / 印楼 (d −32, ±26): 3 × 3 bays, 2 storeys, 3 eaves, 十字歇山 【估 10 × 10 m, 17 m】
  for (const s of [-1, 1]) hall(acc, Fx(-32, s * 26), { L: 10, W: 10, H: 17, base: Y, storeys: 2, eaves: 3, g: 0.45, cross: true });
  // 春秋楼 (d 0): 7 × 6 bays, 2 storeys, 3 eaves 歇山, total height 23.41 m — city-8: the custodian's own figure (运城市解州关帝庙文物保护所,
  // guandimiao.com.cn/ybgm/show-142.html, same page as 崇宁殿 20.32 m); the round '33 m' of travel guides / '约30米' (Xinhua) dropped 【估 bays 4.4 / 3.8 m incl. the 回廊】
  if (!XZ_GLB) hall(acc, Fx(0), { L: 31, W: 23, H: 23.41, base: Y, storeys: 2, eaves: 3, g: 0.45, pH: 1.8, ov: 2.0 });
  if (XZ_DETAIL) addImperialPathAndCourtyardProps(acc, at, F, Fx, Y, !!(renderer && camera));
  // 松柏 along the courts 【估 positions】
  if (!XZ_DETAIL || !renderer || !camera) {
    for (let d = -228; d <= 10; d += 14) for (const s of [-1, 1]) { if (Math.abs(d + 88) < 20 || Math.abs(d + 165) < 14) continue; const [x, z] = at(d, s * (40 + ((d * 7) % 5))); cypress(acc, x, Y, z, 13 + ((d * 13) % 5), 2.6); }
  }
  { const g = acc.geo({ fixUpNormals: XZ_DETAIL });
    const m = new THREE.Mesh(g, XZ_DETAIL ? makeGuandiArchMaterial(Y, o.cx, o.cz, u) : new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.75, side: THREE.DoubleSide }));
    m.castShadow = m.receiveShadow = XZ_DETAIL; m.name = 'xz-guandimiao'; root.add(m); }
  if (XZ_DETAIL) {
    const plaqueMats = mountGuandiPlaques(root, at, u, Y);
    mountGuandiNightLighting(root, at, u, Y, plaqueMats, camera);
  }
  mountGuandiHeroHalls(root, at, u, Y);
  scene.add(root); window.__yhRegister?.(root);
  if (XZ_DETAIL && renderer && camera) await populateGuandiGrove(root, at, Y, renderer, camera, scene);
  if (MAP_FIX) {
    addXiezhouCorridorTrees(root, meta, hAt, inCourt, at, Y);
    const [sx0, sz0] = at(-300, 0);
    let xzPortal = null, bdP = 1e9;
    for (const r of meta.roads || []) {
      if (r.c === 'rail' || !Array.isArray(r.p) || r.p.length < 2) continue;
      for (let k = 0; k + 1 < r.p.length; k++) {
        const [ax, az] = r.p[k], [bx, bz] = r.p[k + 1];
        if (Math.hypot(bx - ax, bz - az) < 20) continue;
        const mx = (ax + bx) * 0.5, mz = (az + bz) * 0.5;
        if (inCourt(mx, mz, 36)) continue;
        const d = Math.hypot(mx - sx0, mz - sz0);
        if (d < bdP && d < 650) {
          bdP = d;
          xzPortal = { label: '解州镇 · 关帝庙', style: 'heritage', x: mx, z: mz, yaw: Math.atan2(bx - ax, bz - az), span: Math.max(12, (r.w || 10) + 4.2) };
        }
      }
    }
    const xzSS = buildSuburbStreetscape({
      roads: meta.roads || [],
      heightAt: (wx, wz) => hAt(wx, wz) + 0.3,
      excludeFn: (wx, wz) => inCourt(wx, wz, 34),
      name: 'xz-streetscape',
      maxLamps: 72,
      maxWalls: 56,
      maxSigns: 40,
      portals: xzPortal ? [xzPortal] : [],
      lampPools: true,
      seed: 8522,
    });
    if (xzSS) root.add(xzSS);
    addXiezhouTraffic(root, meta, hAt, inCourt, camera, o.cx, o.cz);
  }
  if (window.__slFarXZ) window.__slFarXZ.layers.set(7);   // hide the 100 m far chunk this patch replaces
  const sp = at(SPOTS.guandi.courtAxisD, 0);
  window.__xzHeightAt = (x, z) => {
    if (x < E.x0 || x > E.x1 || z < E.z0 || z > E.z1) return null;
    if (inCourt(x, z, 0)) { const [a, b] = local(x, z); return courtSurfaceY(a - C0(0), b, Y); }
    return hAt(x, z);
  };
  window.__xz = { y0: Y, axis: u, C0: C0(0), obb: o, spawn: { x: sp[0], z: sp[1], yaw: Math.atan2(-u[0], -u[1]) } };
  window.__yhTerrain?.notifyRegionReady?.('xiezhou');
  console.log('xiezhou: buildings', bj.b.length, 'temple court y', Y.toFixed(1));
}

function addXiezhouCorridorTrees(root, meta, hAt, inCourt, at, courtY) {
  const pts = [];
  const nearRoad = (wx, wz, pad) => {
    for (const r of meta.roads || []) {
      const hw = (r.w || 6) * 0.5 + pad;
      for (let k = 0; k + 1 < r.p.length; k++) {
        const [ax, az] = r.p[k], [bx, bz] = r.p[k + 1];
        const dx = bx - ax, dz = bz - az, l2 = dx * dx + dz * dz;
        if (l2 < 1) continue;
        const t = Math.max(0, Math.min(1, ((wx - ax) * dx + (wz - az) * dz) / l2));
        if (Math.hypot(wx - (ax + dx * t), wz - (az + dz * t)) < hw) return true;
      }
    }
    return false;
  };
  let seed = 4177;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  // Temple perimeter greenbelt (outside palace walls)
  for (let d = -265; d <= 38; d += 18) {
    for (const s of [-1, 1]) {
      const [wx, wz] = at(d + (rnd() - 0.5) * 6, s * (62 + rnd() * 20));
      if (!inCourt(wx, wz, 4) && !nearRoad(wx, wz, 3.5)) pts.push([wx, hAt(wx, wz), wz, 0.95 + rnd() * 0.55]);
    }
  }
  for (let b = -56; b <= 56; b += 18) {
    const [wx, wz] = at(46 + rnd() * 14, b + (rnd() - 0.5) * 5);
    if (!inCourt(wx, wz, 4) && !nearRoad(wx, wz, 3.5)) pts.push([wx, hAt(wx, wz), wz, 0.95 + rnd() * 0.45]);
  }
  // Roadside tree rows along major roads & G521 corridor
  for (const r of meta.roads || []) {
    if (r.c === 'rail' || pts.length >= 320) continue;
    const off = (r.w || 8) * 0.5 + 6.5;
    let carry = 14;
    for (let k = 0; k + 1 < r.p.length && pts.length < 320; k++) {
      const [ax, az] = r.p[k], [bx, bz] = r.p[k + 1];
      const L = Math.hypot(bx - ax, bz - az);
      if (L < 4) continue;
      const nx = -(bz - az) / L, nz = (bx - ax) / L;
      for (let d = carry; d < L && pts.length < 320; d += 26 + rnd() * 10) {
        const s = rnd() < 0.5 ? -1 : 1;
        const wx = ax + ((bx - ax) * d) / L + nx * s * off;
        const wz = az + ((bz - az) * d) / L + nz * s * off;
        if (inCourt(wx, wz, 6)) continue;
        if (nearRoad(wx, wz, 3.2)) continue;
        pts.push([wx, Math.max(hAt(wx, wz), courtY - 40), wz, 0.85 + rnd() * 0.65]);
      }
      carry = Math.max(8, 26 - (L % 26));
    }
  }
  if (!pts.length) return;
  const grp = createClusteredTreeGroup(
    pts.map(([x, y, z, sc]) => [x, y - 0.15, z, sc * 1.35]),
    { name: 'xz-corridor-trees', seed: 4177, noAO: true, receiveShadow: true }
  );
  if (!grp) return;
  root.add(grp);
  window.__yhRegister?.(grp);
}

function addXiezhouTraffic(root, meta, hAt, inCourt, camera, cx, cz) {
  const tracks = [];
  for (const r of meta.roads || []) {
    if (r.c === 'rail' || !Array.isArray(r.p) || r.p.length < 2) continue;
    const segs = [];
    let len = 0;
    for (let k = 0; k + 1 < r.p.length; k++) {
      const [ax, az] = r.p[k], [bx, bz] = r.p[k + 1];
      const L = Math.hypot(bx - ax, bz - az);
      if (L < 2) continue;
      if (inCourt((ax + bx) * 0.5, (az + bz) * 0.5, 38)) continue;
      segs.push([ax, az, bx, bz, L, len]);
      len += L;
    }
    if (len > 260 && segs.length && tracks.length < 18) {
      tracks.push({ segs, len, w: r.w || 10 });
    }
  }
  if (!tracks.length) return;
  const xt = buildSuburbTraffic({ tracks, count: 48, heightAt: hAt, lift: 0.34, name: 'xz-traffic', seed: 8722 });
  if (!xt) return;
  root.add(xt.group);
  window.__yhRegister?.(xt.group);
  if (typeof setInterval !== 'undefined') {
    setInterval(() => {
      if (camera?.position && Math.hypot(camera.position.x - cx, camera.position.z - cz) < 4500) xt.update(0.05);
    }, 50);
  }
}
