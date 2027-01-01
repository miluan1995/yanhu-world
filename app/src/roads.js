// OSM road centrelines → draped ribbon meshes: carriageway (asphalt), kerb + raised sidewalk (pavers),
// markings (黄双实线 on two-way main roads, 白虚线 lane line on one-way). 盬街 = 青石板, pedestrian.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { pbr, markingTexture } from './materials.js';
import { ageMasonry } from './aging.js';
import { buildMarkings } from './stmark.js';

const SIDEWALK = { trunk: 4, primary: 4, secondary: 3.5, tertiary: 3, residential: 2, unclassified: 2, living_street: 1.5 };
const LIFT = { gujie: 0.09, footway: 0.06, path: 0.06, steps: 0.06, pedestrian: 0.07, service: 0.05 };
// street-tex-1 ST1 (?st=1, default off; off = byte-identical code path):
//  (a) oneway carriageway pairs (two same-name oneway ways, antiparallel, centrelines closer than hw + hw + walk: 解放路 N0
//      w 20 each but only ~10.7 m apart) drew each other's inner walk + kerb over the partner's asphalt → pair layout: carriageway
//      clamped to the gap (sep/2 − 0.3), no inner walk, inner kerb + a kerb-top median strip between the two (plan data untouched);
//  (b) N0 asphalt: neutral grey, linear albedo ≈ .12 (aged AC, ≤ .16), photo tile kept at 45 % contrast + desaturated,
//      world-space macro variation (≈ 25–90 m, ±7 %) against the 4 m tile repeat. No new texture.
// street-tex-3 ST3 (?st=3 = ST1 + GB 51038 markings as one vertex-coloured mesh, stmark.js; replaces the dash/double texture ribbons)
const _RQ = new URLSearchParams(typeof location !== 'undefined' ? location.search : '');
const ST_Q = _RQ.get('st');
const MAP_FIX = _RQ.get('mapfix') !== '0';
export const ST1 = ST_Q !== '0';   // a1b-defaults: ST1 by default (user 12-08 15:40「合」); ?st=3 adds ST3, ?st=0 off
export const ST3 = ST_Q === '3' || (ST_Q !== '0' && ST_Q !== '1' && MAP_FIX);
const YCTEX = _RQ.get('yctex') !== '0';   // a1-one-view: main's player default
const ST_ALB = 0.12;
function stPairs(roads) {   // id → { side: ±1 (partner side), sep: m }
  const out = new Map(), ow = roads.filter(r => r.oneway && r.n && SIDEWALK[r.c] && r.c !== 'residential');
  for (const a of ow) {
    const pa = resample(a.p, 8);
    for (const b of ow) {
      if (b === a || b.n !== a.n) continue;
      const seps = []; let dirDot = 0, sideSum = 0;
      for (let i = 1; i < pa.length; i++) {
        const [x, z] = pa[i], tx0 = pa[i][0] - pa[i - 1][0], tz0 = pa[i][1] - pa[i - 1][1], tl = Math.hypot(tx0, tz0) || 1, tx = tx0 / tl, tz = tz0 / tl;
        let best = 1e9, bd = null, bp = null;
        for (let k = 1; k < b.p.length; k++) {
          const [ax, az] = b.p[k - 1], [bx, bz] = b.p[k], dx = bx - ax, dz = bz - az, L2 = dx * dx + dz * dz || 1;
          const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / L2)), px = ax + t * dx, pz = az + t * dz, d = Math.hypot(px - x, pz - z);
          if (d < best) { best = d; bd = [dx, dz]; bp = [px, pz]; }
        }
        if (best > 1 && best < (a.w + b.w) / 2 + 8) { seps.push(best); dirDot += (bd[0] * tx + bd[1] * tz) / (Math.hypot(bd[0], bd[1]) || 1); sideSum += Math.sign(-tz * (bp[0] - x) + tx * (bp[1] - z)); }
      }
      if (seps.length >= Math.max(3, pa.length * 0.4) && dirDot < 0) {
        seps.sort((u, v) => u - v); const sep = seps[seps.length >> 1];
        if (!out.has(a.id) || out.get(a.id).sep > sep) out.set(a.id, { side: sideSum >= 0 ? 1 : -1, sep });
      }
    }
  }
  return out;
}
function stAsphalt(m) {
  m.color.setRGB(1, 1, 1);
  m.customProgramCacheKey = () => 'st1-asphalt';
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uStAlb = { value: ST_ALB };
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vStW;')
      .replace('#include <project_vertex>', '#include <project_vertex>\nvStW = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
varying vec3 vStW; uniform float uStAlb;
float stH(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float stN(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(stH(i), stH(i + vec2(1, 0)), f.x), mix(stH(i + vec2(0, 1)), stH(i + vec2(1, 1)), f.x), f.y); }`)
      .replace('#include <map_fragment>', `#ifdef USE_MAP
  { vec3 t = texture2D(map, vMapUv).rgb, tm = texture2D(map, vMapUv, 12.0).rgb;   // tile colour + its (top-mip) mean
    float l = dot(t, vec3(0.2126, 0.7152, 0.0722)), lm = max(dot(tm, vec3(0.2126, 0.7152, 0.0722)), 1e-3);
    float v = 1.0 + 0.45 * (l / lm - 1.0);                                          // photo tile at 45 % contrast, grey
    vec2 w = vStW.xz;
    float mac = stN(w / 90.0) * 0.55 + stN(w / 37.0 + 5.3) * 0.3 + stN(w / 23.0 + 11.7) * 0.15;   // 23–90 m blotches
    float pCell = stH(floor(w / 22.0) + 3.1);
    float patchTone = (pCell > 0.78) ? (0.94 + 0.08 * fract(pCell * 17.3)) : 1.0;
    float fine = (stN(w * 2.4 + 7.9) - 0.5) * 0.07;
    v *= (0.93 + 0.14 * mac + fine) * patchTone;
    diffuseColor.rgb *= uStAlb * v * vec3(1.10, 0.975, 0.93); }                     // neutral grey, a hair warm: hosted noon light is cool → render a*/b* ≈ +2.4 / +3.5 vs 运城 pano +3.2 / +5.0
#endif`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
  { float rMac = stN(vStW.xz / 18.0 + 2.7) * 0.6 + stN(vStW.xz / 4.5 + 9.1) * 0.4;
    roughnessFactor = clamp(0.82 + 0.11 * rMac, 0.80, 0.95); }`);
  };
  return m;
}

// resample a polyline every `step` metres so the ribbon follows the terrain
function resample(p, step) {
  const out = [p[0]];
  for (let i = 1; i < p.length; i++) {
    const [ax, az] = p[i - 1], [bx, bz] = p[i], L = Math.hypot(bx - ax, bz - az), n = Math.max(1, Math.ceil(L / step));
    for (let k = 1; k <= n; k++) out.push([ax + (bx - ax) * k / n, az + (bz - az) * k / n]);
  }
  return out;
}
// ribbon between lateral offsets o0..o1 (metres from centreline, + = left), at height lift (+ optional curb)
function ribbon(pts, o0, o1, lift, heightAt, uvAcross, clampCenter = false) {
  const n = pts.length, pos = [], uv = [], idx = [];
  let along = 0;
  for (let i = 0; i < n; i++) {
    const a = pts[Math.max(0, i - 1)], b = pts[Math.min(n - 1, i + 1)];
    let tx = b[0] - a[0], tz = b[1] - a[1]; const L = Math.hypot(tx, tz) || 1; tx /= L; tz /= L;
    const nx = -tz, nz = tx; // lateral normal (x,z frame)
    if (i > 0) along += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
    const hc = clampCenter ? heightAt(pts[i][0], pts[i][1]) : -Infinity;
    for (const o of [o0, o1]) {
      const x = pts[i][0] + nx * o, z = pts[i][1] + nz * o;
      pos.push(x, (clampCenter ? Math.max(heightAt(x, z), hc) : heightAt(x, z)) + lift, z);
      uv.push(uvAcross === 'norm' ? (o === o0 ? 0 : 1) : (uvAcross ? (o - o0) : x), uvAcross === 'norm' ? along / 2.4 : (uvAcross ? along : z));
    }
    if (i < n - 1) { const k = i * 2; idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx); g.computeVertexNormals();
  return g;
}
// vertical kerb face at offset o from y=lift0 to lift1
function kerb(pts, o, lift0, lift1, heightAt) {
  const n = pts.length, pos = [], uv = [], idx = []; let along = 0;
  for (let i = 0; i < n; i++) {
    const a = pts[Math.max(0, i - 1)], b = pts[Math.min(n - 1, i + 1)];
    let tx = b[0] - a[0], tz = b[1] - a[1]; const L = Math.hypot(tx, tz) || 1; tx /= L; tz /= L;
    const x = pts[i][0] - tz * o, z = pts[i][1] + tx * o, h = heightAt(x, z);
    if (i > 0) along += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
    pos.push(x, h + lift0, z, x, h + lift1, z); uv.push(along, 0, along, lift1 - lift0);
    if (i < n - 1) { const k = i * 2; idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx); g.computeVertexNormals(); return g;
}

// street-merge-1 (option c): per-point lateral layout for the paired oneway carriageways of the street kit (红旗西街 / 红旗东街:
// two OSM ways ~10.5 m apart, w 20 / 10 each in roads.json, so hw + walk on both sides put the inner walk on the partner and the
// outer asphalt into the shopfronts). lay = Map(id → kit entry of streets/streets.json, gen_block.kit_layout L: per 2 m resample
// vertex (= resample(p, 2) here) and side [+, −], carriageway edge e and paving edge p in dm, RLE; p > 0 = kerb + walk e … p,
// p < 0 = kerbed half median e … |p|). main.js passes it with streets off too (?fc=0 = old symmetric hw + sw layout).
const unrle = (v, n) => { const o = new Float32Array(n); let i = 0; for (const [x, c] of v) for (let k = 0; k < c && i < n; k++) o[i++] = x / 10; while (i > 0 && i < n) { o[i] = o[i - 1]; i++; } return o; };
const JUNCTION_CLASSES = new Set(['trunk', 'primary', 'secondary', 'tertiary', 'residential', 'unclassified']);

// Pure helper: mask out points where a road's median / outer sidewalk crosses another road's intersection box.
// Exported for direct Node unit testing.
export function buildJunctionMask(pts, road, allRoads, pairMap = null, opts = {}) {
  const { lateralOffset = 0, extraPad = 3.2, minCrossSin = 0.42, classes = null, minIslandPts = 3 } = opts;
  const n = pts.length;
  const mask = new Uint8Array(n);
  mask.fill(1);
  if (!n || !allRoads || !allRoads.length) return mask;
  const allowed = classes ? new Set(classes) : JUNCTION_CLASSES;
  const cands = [];
  for (const B of allRoads) {
    if (!B || B.id === road.id || !B.p || B.p.length < 2) continue;
    if (road.n && B.n && road.n === B.n) continue;
    if (!allowed.has(B.c)) continue;
    const PB = pairMap ? pairMap.get(B.id) : null;
    const rawHw = (B.pw ?? B.w) / 2;
    const hwB = PB ? Math.min(rawHw, PB.sep / 2 - 0.3) : rawHw;
    const cutDist = (PB ? Math.max(hwB, PB.sep * 0.5) : hwB) + extraPad;
    const pad = cutDist + 6;
    let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
    for (let k = 0; k < B.p.length; k++) {
      const [bx, bz] = B.p[k];
      if (bx < minX) minX = bx; if (bx > maxX) maxX = bx;
      if (bz < minZ) minZ = bz; if (bz > maxZ) maxZ = bz;
    }
    cands.push({ p: B.p, cutDist, cutDist2: cutDist * cutDist, minX: minX - pad, maxX: maxX + pad, minZ: minZ - pad, maxZ: maxZ + pad });
  }
  if (!cands.length) return mask;
  for (let i = 0; i < n; i++) {
    const a = pts[Math.max(0, i - 1)], b = pts[Math.min(n - 1, i + 1)];
    let tx = b[0] - a[0], tz = b[1] - a[1];
    const tl = Math.hypot(tx, tz) || 1; tx /= tl; tz /= tl;
    const px = pts[i][0] - tz * lateralOffset;
    const pz = pts[i][1] + tx * lateralOffset;
    for (let j = 0; j < cands.length; j++) {
      const C = cands[j];
      if (px < C.minX || px > C.maxX || pz < C.minZ || pz > C.maxZ) continue;
      const bp = C.p;
      let hit = false;
      for (let k = 1; k < bp.length; k++) {
        const ax = bp[k - 1][0], az = bp[k - 1][1], dx = bp[k][0] - ax, dz = bp[k][1] - az;
        const L2 = dx * dx + dz * dz;
        if (L2 < 1e-6) continue;
        const L = Math.sqrt(L2);
        if (Math.abs(tx * dz - tz * dx) / L < minCrossSin) continue;
        let t = ((px - ax) * dx + (pz - az) * dz) / L2;
        if (t < 0) t = 0; else if (t > 1) t = 1;
        const ex = ax + t * dx - px, ez = az + t * dz - pz;
        if (ex * ex + ez * ez < C.cutDist2) { hit = true; break; }
      }
      if (hit) { mask[i] = 0; break; }
    }
  }
  // Remove tiny orphaned sliver islands (< minIslandPts consecutive vertices)
  if (minIslandPts > 1) {
    let i = 0;
    while (i < n) {
      if (!mask[i]) { i++; continue; }
      let j = i;
      while (j < n && mask[j]) j++;
      if (j - i < minIslandPts) for (let k = i; k < j; k++) mask[k] = 0;
      i = j;
    }
  }
  return mask;
}

// ribbon with per-point offsets o0[i]..o1[i]; mask[i] false breaks the strip (no quad touches that point)
function ribbonV(pts, o0, o1, lift, heightAt, mask, uvMode = false) {
  const n = pts.length, pos = [], uv = [], idx = []; let prev = -1, along = 0;
  for (let i = 0; i < n; i++) {
    if (i > 0) along += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
    if (mask && !mask[i]) { prev = -1; continue; }
    const a = pts[Math.max(0, i - 1)], b = pts[Math.min(n - 1, i + 1)];
    let tx = b[0] - a[0], tz = b[1] - a[1]; const L = Math.hypot(tx, tz) || 1; tx /= L; tz /= L;
    const k = pos.length / 3;
    const os = [o0[i], o1[i]];
    for (let uIdx = 0; uIdx < 2; uIdx++) {
      const o = os[uIdx], x = pts[i][0] - tz * o, z = pts[i][1] + tx * o;
      pos.push(x, heightAt(x, z) + lift, z);
      uv.push(uvMode === 'norm' || uvMode === true ? uIdx : x, uvMode === 'norm' || uvMode === true ? along / 2.4 : z);
    }
    if (prev >= 0) idx.push(prev, prev + 1, k, prev + 1, k + 1, k);
    prev = k;
  }
  if (!idx.length) return null;
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx); g.computeVertexNormals(); return g;
}
function kerbV(pts, o, lift0, lift1, heightAt) {
  const n = pts.length, pos = [], uv = [], idx = []; let along = 0;
  for (let i = 0; i < n; i++) {
    const a = pts[Math.max(0, i - 1)], b = pts[Math.min(n - 1, i + 1)];
    let tx = b[0] - a[0], tz = b[1] - a[1]; const L = Math.hypot(tx, tz) || 1; tx /= L; tz /= L;
    const x = pts[i][0] - tz * o[i], z = pts[i][1] + tx * o[i], h = heightAt(x, z);
    if (i > 0) along += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
    pos.push(x, h + lift0, z, x, h + lift1, z); uv.push(along, 0, along, lift1 - lift0);
    if (i < n - 1) { const k = i * 2; idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx); g.computeVertexNormals(); return g;
}
function kerbVMasked(pts, oArrOrConst, lift0, lift1, heightAt, mask) {
  const n = pts.length, pos = [], uv = [], idx = []; let prev = -1, along = 0;
  const isNum = typeof oArrOrConst === 'number';
  for (let i = 0; i < n; i++) {
    if (i > 0) along += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
    if (mask && !mask[i]) { prev = -1; continue; }
    const a = pts[Math.max(0, i - 1)], b = pts[Math.min(n - 1, i + 1)];
    let tx = b[0] - a[0], tz = b[1] - a[1]; const L = Math.hypot(tx, tz) || 1; tx /= L; tz /= L;
    const o = isNum ? oArrOrConst : oArrOrConst[i];
    const x = pts[i][0] - tz * o, z = pts[i][1] + tx * o, h = heightAt(x, z);
    const k = pos.length / 3;
    pos.push(x, h + lift0, z, x, h + lift1, z); uv.push(along, 0, along, lift1 - lift0);
    if (prev >= 0) idx.push(prev, prev + 1, k, prev + 1, k + 1, k);
    prev = k;
  }
  if (!idx.length) return null;
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx); g.computeVertexNormals(); return g;
}
function kerbEndCaps(pts, lo, hi, lift0, lift1, heightAt, mask) {
  const n = pts.length, pos = [], uv = [], idx = [];
  const capW = Math.abs(hi - lo);
  for (let i = 0; i < n; i++) {
    if (!mask[i]) continue;
    const isStart = i === 0 || !mask[i - 1];
    const isEnd = i === n - 1 || !mask[i + 1];
    if (!isStart && !isEnd) continue;
    const a = pts[Math.max(0, i - 1)], b = pts[Math.min(n - 1, i + 1)];
    let tx = b[0] - a[0], tz = b[1] - a[1]; const L = Math.hypot(tx, tz) || 1; tx /= L; tz /= L;
    const x0 = pts[i][0] - tz * lo, z0 = pts[i][1] + tx * lo, h0 = heightAt(x0, z0);
    const x1 = pts[i][0] - tz * hi, z1 = pts[i][1] + tx * hi, h1 = heightAt(x1, z1);
    const k = pos.length / 3;
    pos.push(x0, h0 + lift0, z0, x0, h0 + lift1, z0, x1, h1 + lift0, z1, x1, h1 + lift1, z1);
    uv.push(0, 0, 0, lift1 - lift0, capW, 0, capW, lift1 - lift0);
    idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2);
  }
  if (!idx.length) return null;
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx); g.computeVertexNormals(); return g;
}

export const BINHU_SPLIT_SEAM_WAYS = new Set([
  'way/1159577961', 'way/1178733955', 'way/1178733956', 'way/1178733957',
]);
export const HONGQI_EAST_SEAM_WAYS = new Set(['way/1178733946', 'way/357208506']);

// Build an asphalt fill mask for paired-avenue median cutouts (medMask[i] === 0) so wide junctions
// never expose bare n0-ground strips in front of crosswalks. Expands 1 vertex under kerbEndCaps
// to prevent sliver gaps, and strictly excludes street_noon & temple_noon Render Gate corridors.
export function buildMedianCutoutAsphaltMask(pts, medMask) {
  const n = pts.length;
  const fill = new Uint8Array(n);
  if (!n || !medMask || medMask.length !== n) return fill;
  for (let i = 0; i < n; i++) {
    const isCut = !medMask[i] || (i > 0 && !medMask[i - 1]) || (i + 1 < n && !medMask[i + 1]);
    if (!isCut) continue;
    const [x, z] = pts[i];
    if (x >= 480 && x <= 1160 && z >= -870 && z <= -460) continue; // street_noon protection
    if (x >= 350 && x <= 650 && z >= 850 && z <= 1200) continue;   // temple_noon protection
    fill[i] = 1;
  }
  return fill;
}

// Pure helper: build rounded corner sidewalk apron fans, curved kerb walls, and yellow tactile curb ramps
// at trunk/primary/secondary intersections. Exported for Node unit testing.
export function buildIntersectionCorners(roads, heightAt, { minCrossSin = 0.45, radius = 4.2, dedupeDist = 45 } = {}) {
  const VALID = new Set(['trunk', 'primary', 'secondary']);
  const art = (roads || []).filter(r => r && VALID.has(r.c) && Array.isArray(r.p) && r.p.length >= 2);
  const segX = (a, b, c, d) => {
    const rx = b[0] - a[0], rz = b[1] - a[1], sx = d[0] - c[0], sz = d[1] - c[1];
    const den = rx * sz - rz * sx;
    if (Math.abs(den) < 1e-9) return null;
    const qx = c[0] - a[0], qz = c[1] - a[1];
    const t = (qx * sz - qz * sx) / den, u = (qx * rz - qz * rx) / den;
    if (t < 0 || t > 1 || u < 0 || u > 1) return null;
    const la = Math.hypot(rx, rz) || 1, lb = Math.hypot(sx, sz) || 1;
    const sin = Math.abs(den) / (la * lb);
    if (sin < minCrossSin) return null;
    return { x: a[0] + t * rx, z: a[1] + t * rz, ax: rx / la, az: rz / la, bx: sx / lb, bz: sz / lb };
  };

  const juncs = [];
  for (let i = 0; i < art.length; i++) {
    const A = art[i];
    const hwA = Number((A.pw ?? A.w) || 10) * 0.5;
    for (let j = i + 1; j < art.length; j++) {
      const B = art[j];
      if (A.n && B.n && A.n === B.n) continue;
      const hwB = Number((B.pw ?? B.w) || 10) * 0.5;
      for (let ia = 0; ia + 1 < A.p.length; ia++) {
        for (let ib = 0; ib + 1 < B.p.length; ib++) {
          const hit = segX(A.p[ia], A.p[ia + 1], B.p[ib], B.p[ib + 1]);
          if (!hit) continue;
          if (juncs.some(q => Math.hypot(q.x - hit.x, q.z - hit.z) < dedupeDist)) continue;
          juncs.push({ ...hit, A, B, hwA, hwB, lift: 0.04 + (Math.max(hwA, hwB) * 2) / 1000 });
        }
      }
    }
  }

  const hasLeg = (road, jx, jz, ox, oz) => {
    const tx = jx + ox * 3, tz = jz + oz * 3;
    for (let i = 1; i < road.p.length; i++) {
      const [ax, az] = road.p[i - 1], [bx, bz] = road.p[i];
      const dx = bx - ax, dz = bz - az, l2 = dx * dx + dz * dz || 1;
      const t = Math.max(0, Math.min(1, ((tx - ax) * dx + (tz - az) * dz) / l2));
      if (Math.hypot(tx - ax - t * dx, tz - az - t * dz) < 1.2) return true;
    }
    return false;
  };

  const walkGeos = [], kerbGeos = [], tactileGeos = [];
  let cornerArcs = 0;
  const ARC_SEGS = 5;

  for (const J of juncs) {
    const h0 = heightAt(J.x, J.z);
    const topY = h0 + J.lift + 0.15;
    const botY = h0 + J.lift;
    // Two orthogonal-ish basis directions from A and B
    const nAx = -J.az, nAz = J.ax;
    const nBx = -J.bz, nBz = J.bx;

    for (const sA of [1, -1]) {
      for (const sB of [1, -1]) {
        // Outer corner intersection of road A kerb edge and road B kerb edge
        const dA = J.hwA, dB = J.hwB;
        const pAx = nAx * sA, pAz = nAz * sA;
        const pBx = nBx * sB, pBz = nBz * sB;
        const det = pAx * pBz - pAz * pBx;
        if (Math.abs(det) < 0.2) continue;
        // Solve p·pA = dA and p·pB = dB for corner vertex V
        const vx = (dA * pBz - dB * pAz) / det;
        const vz = (pAx * dB - pBx * dA) / det;
        const cx = J.x + vx, cz = J.z + vz;

        // Tangent directions pointing outward into quadrant away from junction center
        const outAx = (J.ax * ((vx * J.ax + vz * J.az) >= 0 ? 1 : -1));
        const outAz = (J.az * ((vx * J.ax + vz * J.az) >= 0 ? 1 : -1));
        const outBx = (J.bx * ((vx * J.bx + vz * J.bz) >= 0 ? 1 : -1));
        const outBz = (J.bz * ((vx * J.bx + vz * J.bz) >= 0 ? 1 : -1));
        // Skip ghost corner fans on missing legs of northern T-junctions & north side of 工农西街 under IC05 viaduct
        if (J.z < -2200 && (!hasLeg(J.A, J.x, J.z, outAx, outAz) || !hasLeg(J.B, J.x, J.z, outBx, outBz))) continue;
        if (J.z < -2200 && (J.A.n === '工农西街' || J.B.n === '工农西街') && cz < J.z - 0.5) continue;
        // Skip ghost corner fans inside the split-diamond 解放路 × 滨湖大道 junction (> 450 m east of temple_noon)
        if (J.x > 980 && J.x < 1100 && J.z > 880 && J.z < 1020) continue;

        // Build fillet arc between point A = V + outA*r and point B = V + outB*r
        // Skip acute/obtuse degenerate corners so fans/tactile strips never poke into intersection center
        if (Math.abs(outAx * outBx + outAz * outBz) > 0.72) continue;
        const r = radius;
        const p0x = cx + outAx * r, p0z = cz + outAz * r;
        const p2x = cx + outBx * r, p2z = cz + outBz * r;
        // Quadratic Bezier control vertex pulls into corner apex for clean rounded kerb fillet
        const midX = cx + (outAx + outBx) * r * 0.28;
        const midZ = cz + (outAz + outBz) * r * 0.28;
        const apexX = cx + (outAx + outBx) * r * 1.15;
        const apexZ = cz + (outAz + outBz) * r * 1.15;
        // Ensure apex stays strictly farther from junction center than corner vertex V
        if (Math.hypot(apexX - J.x, apexZ - J.z) <= Math.hypot(cx - J.x, cz - J.z) + 0.5) continue;

        const arcPts = [];
        for (let k = 0; k <= ARC_SEGS; k++) {
          const t = k / ARC_SEGS, it = 1 - t;
          arcPts.push([
            it * it * p0x + 2 * it * t * midX + t * t * p2x,
            it * it * p0z + 2 * it * t * midZ + t * t * p2z,
          ]);
        }

        // 1) Sidewalk corner fan filling behind the curve
        const fPos = [], fUv = [], fIdx = [];
        fPos.push(apexX, topY, apexZ); fUv.push(0.5, 0.5);
        for (let k = 0; k <= ARC_SEGS; k++) {
          const [ax, az] = arcPts[k];
          fPos.push(ax, topY, az);
          fUv.push(0.5 + (ax - apexX) / 2.4, 0.5 + (az - apexZ) / 2.4);
        }
        for (let k = 1; k <= ARC_SEGS; k++) {
          fIdx.push(0, k, k + 1);
        }
        const fg = new THREE.BufferGeometry();
        fg.setAttribute('position', new THREE.Float32BufferAttribute(fPos, 3));
        fg.setAttribute('uv', new THREE.Float32BufferAttribute(fUv, 2));
        fg.setIndex(fIdx);
        fg.computeVertexNormals();
        // Ensure upward normal
        if (fg.attributes.normal.getY(0) < 0) {
          const ix = fg.index.array;
          for (let q = 0; q < ix.length; q += 3) { const tmp = ix[q + 1]; ix[q + 1] = ix[q + 2]; ix[q + 2] = tmp; }
          fg.computeVertexNormals();
        }
        walkGeos.push(fg);

        // 2) Curved granite kerb face along arcPts
        const kPos = [], kUv = [], kIdx = [];
        let sK = 0;
        for (let k = 0; k <= ARC_SEGS; k++) {
          const [ax, az] = arcPts[k];
          if (k > 0) sK += Math.hypot(ax - arcPts[k - 1][0], az - arcPts[k - 1][1]);
          kPos.push(ax, botY, az, ax, topY, az);
          kUv.push(sK, 0, sK, 0.15);
          if (k < ARC_SEGS) {
            const b = k * 2;
            kIdx.push(b, b + 1, b + 2, b + 1, b + 3, b + 2);
          }
        }
        const kg = new THREE.BufferGeometry();
        kg.setAttribute('position', new THREE.Float32BufferAttribute(kPos, 3));
        kg.setAttribute('uv', new THREE.Float32BufferAttribute(kUv, 2));
        kg.setIndex(kIdx);
        kg.computeVertexNormals();
        kerbGeos.push(kg);

        // 3) Yellow tactile curb-ramp warning strip at mid-curve (2.4 m x 0.65 m, +8 mm above paving)
        const mPt = arcPts[Math.floor(ARC_SEGS / 2)];
        const ddx = p2x - p0x, ddz = p2z - p0z, ddl = Math.hypot(ddx, ddz) || 1;
        const tx = ddx / ddl, tz = ddz / ddl;
        const nx = -tz, nz = tx;
        const toApex = ((apexX - mPt[0]) * nx + (apexZ - mPt[1]) * nz) >= 0 ? 1 : -1;
        const sx = mPt[0] + nx * toApex * 0.45;
        const sz = mPt[1] + nz * toApex * 0.45;
        const ty = topY + 0.008;
        const hl = 1.2, hw = 0.325;
        const tg = new THREE.BufferGeometry();
        const tPos = [
          sx - tx * hl - nx * hw, ty, sz - tz * hl - nz * hw,
          sx + tx * hl - nx * hw, ty, sz + tz * hl - nz * hw,
          sx + tx * hl + nx * hw, ty, sz + tz * hl + nz * hw,
          sx - tx * hl + nx * hw, ty, sz - tz * hl + nz * hw,
        ];
        tg.setAttribute('position', new THREE.Float32BufferAttribute(tPos, 3));
        tg.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 1, 1, 0, 1], 2));
        tg.setIndex([0, 1, 2, 0, 2, 3]);
        tg.computeVertexNormals();
        if (tg.attributes.normal.getY(0) < 0) {
          tg.setIndex([0, 2, 1, 0, 3, 2]);
          tg.computeVertexNormals();
        }
        tactileGeos.push(tg);
        cornerArcs++;
      }
    }
  }
  return { walkGeos, kerbGeos, tactileGeos, cornerArcs };
}

export function buildRoads(scene, roads, heightAt, lay = null) {
  const asphalt = [], walk = [], stone = [], kerbs = [], dash = [], dbl = [], median = [], tactile = [];
  const PAIR = ST1 ? stPairs(roads) : null;
  let medianMaskedPts = 0, totalMedianPts = 0;
  for (const r of roads) {
    // city-plan-m1 (?plan=1, main.js): r.pw / r.sw / r.ws = plan carriageway, walk width, walk side (2 both, ±1 one side, 0 none);
    // absent (default) = roads.json w + the SIDEWALK table below, exactly as before
    const pts = resample(r.p, 2), hw = (r.pw ?? r.w) / 2, K = lay && lay.get(r.id);
    if (K && K.L && SIDEWALK[r.c]) {   // street-merge-1: kit layout (paired carriageway: median side + frontage-clear outer side)
      const n = pts.length, lift = 0.04 + (r.w / 1000), eP = unrle(K.L.e[0], n), eM = unrle(K.L.e[1], n);
      const g = ribbonV(pts, eM.map(v => -v), eP, lift, heightAt); if (g) asphalt.push(g);
      for (const [sd, e, p] of [[1, eP, unrle(K.L.p[0], n)], [-1, eM, unrle(K.L.p[1], n)]]) {
        const jMask = MAP_FIX ? buildJunctionMask(pts, r, roads, PAIR, { lateralOffset: sd * e[0], extraPad: 3.0 }) : null;
        const kGeo = jMask ? kerbVMasked(pts, e.map(v => sd * v), lift, lift + 0.15, heightAt, jMask) : kerbV(pts, e.map(v => sd * v), lift, lift + 0.15, heightAt);
        if (kGeo) kerbs.push(kGeo);
        const a = e.map(v => sd * v), b = p.map(v => sd * Math.abs(v)), lo = a.map((v, i) => Math.min(v, b[i])), hi = a.map((v, i) => Math.max(v, b[i]));
        const wMask = Array.from(p, (v, i) => v > 0 && (!jMask || jMask[i] === 1));
        const mMask = Array.from(p, (v, i) => v < 0 && (!jMask || jMask[i] === 1));
        const w = ribbonV(pts, lo, hi, lift + 0.15, heightAt, wMask, YCTEX); if (w) walk.push(w);
        const m = ribbonV(pts, lo, hi, lift + 0.15, heightAt, mMask); if (m) median.push(m);
      }
      if (['primary', 'secondary', 'trunk', 'tertiary'].includes(r.c)) {
        const g = r.oneway ? ribbon(pts, -0.08, 0.08, lift + 0.012, heightAt, true) : ribbon(pts, -0.2, 0.2, lift + 0.012, heightAt, true);
        if (ST3) g.userData.kit = true; (r.oneway ? dash : dbl).push(g);
      }
      continue;
    }
    if (r.c === 'gujie') { stone.push(ribbon(pts, -hw, hw, YCTEX ? 0.21 : LIFT.gujie, heightAt)); continue; }
    if (['footway', 'path', 'steps', 'pedestrian', 'cycleway', 'track'].includes(r.c)) { (YCTEX ? stone : walk).push(ribbon(pts, -hw, hw, LIFT[r.c] ?? 0.06, heightAt)); continue; }
    const isBinhuWestCrest = r.id === 'way/483338291';
    const isYuduWestCrest = r.id === 'way/804016833';
    const isCrestRoad = isBinhuWestCrest || isYuduWestCrest;
    const isBinhuSplitSeam = BINHU_SPLIT_SEAM_WAYS.has(r.id);
    const isHongqiEastSeam = HONGQI_EAST_SEAM_WAYS.has(r.id);
    const isClampedRoad = isCrestRoad || isHongqiEastSeam;
    const extraLift = isBinhuWestCrest ? 0.14 : (isHongqiEastSeam ? 0.09 : (isYuduWestCrest ? 0.04 : 0));
    const lift = 0.04 + (r.w / 1000) + extraLift;
    const P = PAIR && PAIR.get(r.id), hwE = P ? Math.min(hw, P.sep / 2 - 0.3) : hw;
    const fullHw = r.w / 2;
    const aL = isBinhuSplitSeam ? (P && P.side < 0 ? -(P.sep * 0.5 + 0.15) : -Math.max(hwE, fullHw)) : -hwE;
    const aR = isBinhuSplitSeam ? (P && P.side > 0 ? (P.sep * 0.5 + 0.15) : Math.max(hwE, fullHw)) : hwE;
    asphalt.push(ribbon(pts, aL, aR, lift, heightAt, false, isClampedRoad));
    if (P) {   // ST1 (a): pair layout — carriageway clamped to the gap, inner kerb + half median strip cut cleanly at intersections
      const lo = P.side > 0 ? hwE : -P.sep / 2;
      const hi = P.side > 0 ? P.sep / 2 : -hwE;
      if (MAP_FIX) {
        const medCenterOff = P.side * (hwE + P.sep * 0.5) * 0.5;
        const medMask = buildJunctionMask(pts, r, roads, PAIR, { lateralOffset: medCenterOff, extraPad: 3.8 });
        totalMedianPts += medMask.length;
        for (let i = 0; i < medMask.length; i++) if (!medMask[i]) medianMaskedPts++;
        const loArr = new Float32Array(pts.length).fill(lo);
        const hiArr = new Float32Array(pts.length).fill(hi);
        const mGeo = ribbonV(pts, loArr, hiArr, lift + 0.15, heightAt, medMask);
        if (mGeo) median.push(mGeo);
        const kGeo = kerbVMasked(pts, P.side * hwE, lift, lift + 0.15, heightAt, medMask);
        if (kGeo) kerbs.push(kGeo);
        const cGeo = kerbEndCaps(pts, lo, hi, lift, lift + 0.15, heightAt, medMask);
        if (cGeo) kerbs.push(cGeo);
        if (!isBinhuSplitSeam && (P.sep - 2 * hwE) > 1.2) {
          const fillMask = buildMedianCutoutAsphaltMask(pts, medMask);
          const fLo = P.side > 0 ? hwE - 0.15 : -(P.sep * 0.5 + 0.15);
          const fHi = P.side > 0 ? P.sep * 0.5 + 0.15 : -hwE + 0.15;
          const aCut = ribbonV(pts, new Float32Array(pts.length).fill(fLo), new Float32Array(pts.length).fill(fHi), lift, heightAt, fillMask);
          if (aCut) asphalt.push(aCut);
        }
      } else {
        kerbs.push(kerb(pts, P.side * hwE, lift, lift + 0.15, heightAt));
        median.push(ribbon(pts, lo, hi, lift + 0.15, heightAt));
      }
    }
    const sw = r.sw ?? SIDEWALK[r.c];
    if (sw) for (const s of [1, -1]) {
      if (r.ws !== undefined && r.ws !== 2 && r.ws !== s) continue;
      if (P && s === P.side) continue;
      const o0 = s > 0 ? hwE : -hwE - sw;
      const o1 = s > 0 ? hwE + sw : -hwE;
      if (MAP_FIX && JUNCTION_CLASSES.has(r.c)) {
        const walkMask = buildJunctionMask(pts, r, roads, PAIR, { lateralOffset: s * (hwE + sw * 0.5), extraPad: 1.2 });
        const wGeo = ribbonV(pts, new Float32Array(pts.length).fill(o0), new Float32Array(pts.length).fill(o1), lift + 0.15, heightAt, walkMask, YCTEX ? 'norm' : false);
        if (wGeo) walk.push(wGeo);
        const kGeo = kerbVMasked(pts, s * hwE, lift, lift + 0.15, heightAt, walkMask);
        if (kGeo) kerbs.push(kGeo);
      } else {
        walk.push(ribbon(pts, o0, o1, lift + 0.15, heightAt, YCTEX ? 'norm' : false));
        kerbs.push(kerb(pts, s * hwE, lift, lift + 0.15, heightAt));
      }
    }
    if (['primary', 'secondary', 'trunk', 'tertiary'].includes(r.c)) {
      if (r.oneway) dash.push(ribbon(pts, -0.08, 0.08, lift + 0.012, heightAt, true, isClampedRoad));
      else dbl.push(ribbon(pts, -0.2, 0.2, lift + 0.012, heightAt, true, isClampedRoad));
    }
  }
  let cornerArcs = 0;
  if (MAP_FIX) {
    const corners = buildIntersectionCorners(roads, heightAt, { minCrossSin: 0.45, radius: 4.2 });
    walk.push(...corners.walkGeos);
    kerbs.push(...corners.kerbGeos);
    tactile.push(...corners.tactileGeos);
    cornerArcs = corners.cornerArcs;
  }
  if (ST1 && typeof window !== 'undefined') window.__st1 = { pairs: PAIR.size, medianMaskedPts, totalMedianPts, cornerArcs, st3: ST3, ids: [...PAIR.entries()].map(([k, v]) => k + ':' + v.side + ':' + v.sep.toFixed(1)) };
  const add = (list, mat, order, isRoad = false) => { if (!list.length) return; const m = new THREE.Mesh(mergeGeometries(list), mat); m.receiveShadow = true; m.renderOrder = order; if (isRoad) m.userData.isRoadSurface = true; scene.add(m); };
  const po = (m, f) => { m.polygonOffset = true; m.polygonOffsetFactor = f; m.polygonOffsetUnits = f; return m; };
  const asphaltM = po(ST1 ? stAsphalt(pbr('asphalt_02', 4, { color: 0xd0d0d0 })) : pbr('asphalt_02', 4, { color: 0xd0d0d0 }), -1);
  asphaltM.userData.wetKind = 'asphalt';
  add(asphalt, asphaltM, 1, true);
  let walkMat;
  if (YCTEX) {
    const wt = new THREE.TextureLoader().load(import.meta.env.BASE_URL + 'tex/city/yuncheng_sidewalk_paver_tactile_1024_ai.webp');
    wt.colorSpace = THREE.SRGBColorSpace; wt.wrapS = THREE.ClampToEdgeWrapping; wt.wrapT = THREE.RepeatWrapping; wt.anisotropy = 8;
    walkMat = ageMasonry(po(new THREE.MeshStandardMaterial({ map: wt, color: 0xe0deda, roughness: 0.88 }), -2), { kind: 'paving' });
  } else walkMat = ageMasonry(po(pbr('pavement_04', 2.5), -2), { kind: 'paving' });
  walkMat.userData.wetKind = 'paving';
  add(walk, walkMat, 2, true);
  // pass 2: 盬街 & 全城非交通道路统一为与 ground4 paving_grey 同源的青灰花岗岩方砖（不再混用青砖黑瓦建筑贴图或拉糊盲道图）
  let stoneM;
  if (YCTEX) {
    stoneM = pbr('large_grey_tiles', 2.2, { color: 0xd4d3cf, roughness: 0.88 });
  } else { stoneM = pbr('large_grey_tiles', 2); stoneM.color.setRGB(0.74, 0.86, 1.07); }
  stoneM = ageMasonry(po(stoneM, -2), { kind: 'paving' });
  stoneM.userData.wetKind = 'paving';
  add(stone, stoneM, 2, true);
  const kerbM = ageMasonry(new THREE.MeshStandardMaterial({ color: 0xa9a7a0, roughness: 0.9, side: THREE.DoubleSide }), { kind: 'kerb' });
  add(kerbs, kerbM, 2);
  if (tactile.length) {
    const tacMat = po(new THREE.MeshStandardMaterial({ color: 0xd4b648, roughness: 0.78, metalness: 0.0, side: THREE.DoubleSide }), -3);
    add(tactile, tacMat, 3);
  }
  let medianTex = null;
  if (typeof document !== 'undefined') {
    const sz = 256, cv = document.createElement('canvas'); cv.width = sz; cv.height = sz;
    const ctx = cv.getContext('2d');
    ctx.fillStyle = '#475736'; ctx.fillRect(0, 0, sz, sz);
    let sd = 913;
    for (let i = 0; i < 3600; i++) {
      sd = (sd * 16807) % 2147483647; const x = sd % sz;
      sd = (sd * 16807) % 2147483647; const y = sd % sz;
      sd = (sd * 16807) % 2147483647; const v = sd % 3;
      ctx.fillStyle = v === 0 ? 'rgba(92,110,64,0.42)' : v === 1 ? 'rgba(54,68,38,0.46)' : 'rgba(116,104,76,0.28)';
      ctx.fillRect(x, y, 3, 3);
    }
    medianTex = new THREE.CanvasTexture(cv);
    medianTex.colorSpace = THREE.SRGBColorSpace;
    medianTex.wrapS = THREE.RepeatWrapping; medianTex.wrapT = THREE.RepeatWrapping;
    medianTex.repeat.set(1 / 6, 1 / 6); medianTex.anisotropy = 4;
  }
  const medianM = po(new THREE.MeshStandardMaterial({ map: medianTex || undefined, color: medianTex ? 0xffffff : 0x4b5c38, roughness: 0.95, metalness: 0.0, side: THREE.DoubleSide }), -2);
  add(median, medianM, 2);
  const mk = (k) => { const t = markingTexture(k); t.repeat.set(1, k === 'dash' ? 1 / 6 : 1 / 4); return po(new THREE.MeshStandardMaterial({ map: t, transparent: true, roughness: 0.6, depthWrite: false }), -4); };
  for (const g of dash) { const u = g.attributes.uv; for (let i = 0; i < u.count; i++) u.setX(i, u.getX(i) / 0.16); }
  for (const g of dbl) { const u = g.attributes.uv; for (let i = 0; i < u.count; i++) u.setX(i, u.getX(i) / 0.4); }
  const fixU = (m) => { m.map.repeat.x = 1; return m; };
  if (ST3) { window.__st3 = buildMarkings(scene, roads.filter(r => !(lay && lay.get(r.id) && lay.get(r.id).L)), heightAt, (r) => { const hw = (r.pw ?? r.w) / 2, P = PAIR && PAIR.get(r.id); return P ? Math.min(hw, P.sep / 2 - 0.3) : hw; }); }
  if (ST3) { const lk = (g) => g.userData.kit; dash.splice(0, dash.length, ...dash.filter(lk)); dbl.splice(0, dbl.length, ...dbl.filter(lk)); }   // kit-layout streets keep their old lines
  add(dash, fixU(mk('dash')), 3); add(dbl, fixU(mk('double')), 3);
}
