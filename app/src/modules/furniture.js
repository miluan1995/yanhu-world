// modules/furniture.js — M3 street-furniture module kit (module-m3, sprint track D, user 12-05 13:21 「道路 绿化 围栏 建筑 先模块化打磨好」).
// Own code, MIT like the repo. One API for walls, railings / fences, lamp posts, bollards and sign / signal poles:
//   - every item is a small set of [geometry, material key] parts per LOD level (hi / lo), local frame: y up, the item's
//     "front" (road side of a lamp arm, the face of a sign) along −x, the run direction of a bay along +z;
//   - FurnKit collects instance transforms (anywhere, or sampled along a polyline with polyFrame / along()), buckets them in
//     square chunks and builds one THREE.LOD per chunk with one InstancedMesh per part and level (renderer-driven LOD,
//     frustum culling per chunk);
//   - walls are swept profiles (wallProfile) for the caller's ribbon() so a wall follows the same centre line as the road.
// Dimensions and colours are 【估】 from local reference photos (measured numbers only; no photo pixels in the repo):
//   lantern lamp — 豆包 D2_road/05 (summer eye level, pole/arm/lantern proportions + sRGB), D2_road/06–08 and 盐湖大道/06
//   (winter, same mast), 2026-08 drone still of the causeway (both belts, upper arm over the carriageway, pole ≈ 9–10 m);
//   cobra lamp — detail-1 (generic CN 11 m single-arm road light, kept as kit item #1);
//   wall — the causeway's west white retaining wall + 0.9 m parapet (r6, unchanged profile);
//   railing / fence / bollard / sign — generic CN municipal items, placed only where photos / OSM show them.
import * as THREE from 'three';
import { addLampPool } from './lightpool.js';   // look-1
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { KIT2, KIT_DIMS } from './kitv.js';   // kit-2: ?kitv=2 canonical piece dims (off: unused)
import { PROPD, propWear, smoothAz } from './propwear.js';   // det-prop-1: ?propd=1 wear shader + smooth-shaded round parts (off: unused)

const ni = (g) => (g.index ? g.toNonIndexed() : g);
const merge = (gs) => { const g = mergeGeometries(gs.map(ni)); g.computeVertexNormals(); return g; };
const mergeN = (gs) => mergeGeometries(gs.map(ni));   // det-prop-1: keep each part's own normals (smooth round parts, flat boxes)
// vertex colour (sRGB hex → linear working space) so a multi-colour item stays one draw per material
const tint = (g, hex) => { g = ni(g); const c = new THREE.Color(hex), n = g.attributes.position.count, a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { a[i * 3] = c.r; a[i * 3 + 1] = c.g; a[i * 3 + 2] = c.b; } g.setAttribute('color', new THREE.BufferAttribute(a, 3)); return g; };
const box = (w, h, d, x = 0, y = 0, z = 0) => { const g = new THREE.BoxGeometry(w, h, d); g.translate(x, y, z); return g; };
const cyl = (r0, r1, h, n, x = 0, y = 0, z = 0) => { const g = new THREE.CylinderGeometry(r0, r1, h, n); g.translate(x, y, z); return g; };

// ---------- parameters (sRGB hex; 【估】) ----------
export const FURN = {
  // 宫灯 mast: square pole, block finial, long upper arm to the road with a drum lantern, shorter lower arm to the walk with a
  // second lantern, 回纹 brackets under both arms. D2_road/05 at 0.25 m pole width: upper arm 0.92 m below the top, 0.65 / 1.8 m
  // either side; lower arm 2.25 m below the top, 1.26 / 0.6 m; lanterns 0.58 × 0.96 m and 0.46 × 0.8 m. Pole sRGB (shaded side)
  // ≈ 75/72/72 → albedo 4a4644; lantern fabric ≈ 186/172/163 → c9bcb0; frosted dome ≈ 132/136/135.
  // r2: the lookdev crop board (2026-08 drone still re-solved, upper cross-arm ≈ 3.1 m after the height parallax) says the D2_road/05
  // scale guess (0.25 m pole) was ≈ 20 % small → every proportion × 1.2 (pole 0.3 m), height kept at 10 m.
  lantern: { h: 10.0, w: 0.3, top: 0.42, hi: [1.1, 0.78, 2.16], lo: [2.7, 1.51, 0.72], lh: [0.7, 1.15], ll: [0.55, 0.96], plinth: [0.7, 0.5] },
  col: { metal: 0x4a4644, fabric: 0xc9bcb0, dome: 0x8a8e90, stone: 0xa8a39a, cobraPole: 0xb9bcbf, cobraHead: 0x8e9296,
    rail: 0x2f3236, signal: 0x9a9da0, sign: 0x1f4f9a, white: 0xe6e4de },
  lod: { lamp: [140, 2600], small: [60, 400], fence: [90, 900] },   // hi → lo distance, lo → hidden distance (m)
};

// ---------- polyline frame ----------
// cl [[x,z]], cy per point (or a number). at(s) → [x, y, z, tx, tz] (tangent along +s); right normal r = (−tz, tx) = ribbon()'s o > 0 side.
export function polyFrame(cl, cy) {
  const acc = [0]; for (let i = 1; i < cl.length; i++) acc.push(acc[i - 1] + Math.hypot(cl[i][0] - cl[i - 1][0], cl[i][1] - cl[i - 1][1]));
  const Y = (i) => (typeof cy === 'number' ? cy : cy[i]);
  const at = (s) => { let i = 1; while (i < cl.length - 1 && acc[i] < s) i++;
    const L = acc[i] - acc[i - 1] || 1, t = Math.min(Math.max((s - acc[i - 1]) / L, 0), 1), a = cl[i - 1], b = cl[i];
    return [a[0] + (b[0] - a[0]) * t, Y(i - 1) + (Y(i) - Y(i - 1)) * t, a[1] + (b[1] - a[1]) * t, (b[0] - a[0]) / L, (b[1] - a[1]) / L]; };
  return { acc, len: acc[acc.length - 1], at };
}
// stations every `sp` metres from s0 to s1 (or an explicit list), skipping [a, b] gaps
export function along(F, { sp, s0 = 0, s1 = F.len, list = null, skip = [] }) {
  const out = list ? [...list] : []; if (!list) for (let s = s0; s <= s1 + 1e-6; s += sp) out.push(s);
  return out.filter(s => !skip.some(([a, b]) => s >= a && s <= b));
}

// ---------- item geometry (hi / lo) ----------
function lanternGeo(r, h) {   // drum lantern hanging from y = 0 down: rod, cap, fabric drum, frosted dome
  const rod = cyl(0.015, 0.015, 0.18, 4, 0, -0.09, 0), cap = cyl(r * 0.35, r * 1.04, 0.07, 8, 0, -0.215, 0);
  const drum = cyl(r, r, h * 0.62, 10, 0, -0.25 - h * 0.31, 0);
  const dome = new THREE.SphereGeometry(r * 0.98, 10, 4, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2); dome.scale(1, h * 0.36 / (r * 0.98), 1); dome.translate(0, -0.25 - h * 0.62, 0);
  return { frame: merge([rod, cap]), fabric: drum, dome };
}
function lanternLamp(P = FURN.lantern) {
  const { h, w, top } = P, yH = h - P.hi[0], yL = h - P.lo[0];
  const pole = box(w, h, w, 0, h / 2, 0), fin = box(w * 1.5, top * 0.4, w * 1.5, 0, h + top * 0.2, 0), fin2 = box(w * 1.0, top * 0.6, w * 1.0, 0, h + top * 0.7, 0);
  const band = box(w * 1.12, 0.06, w * 1.12, 0, 2.6, 0);   // the dark ring at ≈ 1/4 height in D2_road/05
  const armH = box(P.hi[1] + P.hi[2], 0.1, 0.12, (P.hi[1] - P.hi[2]) / 2, yH, 0);   // −x = road side (long)
  const capH = box(P.hi[1] + P.hi[2] + 0.06, 0.04, 0.2, (P.hi[1] - P.hi[2]) / 2, yH + 0.07, 0);   // thin top board
  const armL = box(P.lo[1] + P.lo[2], 0.1, 0.12, (P.lo[1] - P.lo[2]) / 2, yL, 0);   // +x = walk side (long)
  // 回纹 brackets: an L of flat bar under each arm, both sides of the pole
  const brk = []; for (const [y, sgn] of [[yH, 1], [yH, -1], [yL, 1], [yL, -1]]) {
    brk.push(box(0.4, 0.035, 0.05, sgn * (w / 2 + 0.2), y - 0.17, 0), box(0.035, 0.17, 0.05, sgn * (w / 2 + 0.4), y - 0.085, 0)); }
  const plinth = box(P.plinth[0], P.plinth[1], P.plinth[0], 0, P.plinth[1] / 2 - 0.05, 0);
  const LH = lanternGeo(P.lh[0] / 2, P.lh[1]), LL = lanternGeo(P.ll[0] / 2, P.ll[1]);
  const xH = -P.hi[2] + 0.18, xL = P.lo[1] - 0.12;
  const tr = (g, x, y) => { const c = g.clone(); c.translate(x, y, 0); return c; };
  const C = FURN.col, metal = merge([pole, fin, fin2, band, armH, capH, armL, ...brk, tr(LH.frame, xH, yH - 0.05), tr(LL.frame, xL, yL - 0.05)]);
  // two draws per chunk: mast (metal + stone plinth, vertex colours) and lanterns (fabric drum + frosted dome, emissive at night)
  const hi = [[merge([tint(metal, C.metal), tint(plinth, C.stone)]), 'mastVC'],
    [merge([tint(tr(LH.fabric, xH, yH - 0.05), C.fabric), tint(tr(LL.fabric, xL, yL - 0.05), C.fabric), tint(tr(LH.dome, xH, yH - 0.05), C.dome), tint(tr(LL.dome, xL, yL - 0.05), C.dome)]), 'lanternVC']];
  const lo = [[tint(merge([box(w, h, w, 0, h / 2, 0), box(P.hi[1] + P.hi[2], 0.12, 0.12, (P.hi[1] - P.hi[2]) / 2, yH, 0), box(P.lo[1] + P.lo[2], 0.12, 0.12, (P.lo[1] - P.lo[2]) / 2, yL, 0)]), C.metal), 'mastVC'],
    [tint(merge([box(P.lh[0], P.lh[1], P.lh[0], xH, yH - 0.25 - P.lh[1] / 2, 0), box(P.ll[0], P.ll[1], P.ll[0], xL, yL - 0.25 - P.ll[1] / 2, 0)]), C.fabric), 'lanternVC']];
  return { hi, lo, lod: FURN.lod.lamp };
}
// kit item #1 = detail-1's lamp (octagonal tapered pole on a flange + plinth + hatch, swept arm, cobra head), moved verbatim
// kit-2: optional { h (pole top, m; default 10.7 = detail-1), arm (arm reach factor, 1 = 2.45 m head), double (mirrored second
// arm + head = fu.lamp_double for medians) }. Default call (no opts) builds exactly the detail-1 geometry (literal values kept).
function cobraLamp({ h = 10.7, arm = 1, double = false } = {}) {
  const Y = (v) => (h === 10.7 ? v : v - 10.7 + h), X = (v) => (arm === 1 ? v : v * arm);
  if (PROPD) return cobraLampPD({ h, arm, double, Y, X });
  const pole = new THREE.LatheGeometry([[0, 0], [0.30, 0], [0.30, 0.03], [0.17, 0.05], [0.155, 0.35], [0.14, 0.4], [0.075, Y(10.65)], [0, Y(10.7)]].map(([r, y]) => new THREE.Vector2(r, y)), 8);
  const plinth = cyl(0.42, 0.45, 0.12, 12, 0, -0.04, 0), doorG = box(0.02, 0.4, 0.12, 0.155, 1.0, 0);
  const poleG = PROPD ? mergeN([smoothAz(pole), smoothAz(plinth), doorG]) : merge([pole, plinth, doorG]);   // det-prop-1: round, not 8 flat facets
  const cur = new THREE.CubicBezierCurve3(new THREE.Vector3(0, Y(10.1), 0), new THREE.Vector3(0, Y(10.75), 0), new THREE.Vector3(X(-0.7), Y(10.95), 0), new THREE.Vector3(X(-2.15), Y(11.0), 0));
  const armG = new THREE.TubeGeometry(cur, 16, 0.045, 6, false);
  const shell = new THREE.SphereGeometry(1, 14, 6, 0, Math.PI * 2, 0, Math.PI / 2); shell.scale(0.42, 0.13, 0.19);
  const lens = new THREE.CircleGeometry(1, 14); lens.rotateX(Math.PI / 2); lens.scale(0.38, 1, 0.16); lens.translate(0, 0.005, 0);
  const headG = mergeGeometries([shell, lens].map(ni)); headG.rotateZ(0.05); headG.translate(X(-2.45), Y(10.96), 0);
  const lo = [[merge([cyl(0.08, 0.14, Y(10.7), 4, 0, Y(10.7) / 2, 0), box(X(2.4), 0.08, 0.08, X(-1.2), Y(10.9), 0)]), 'cobraPole'], [box(0.8, 0.14, 0.35, X(-2.4), Y(10.9), 0), 'cobraHead']];
  const mg = PROPD ? mergeN : merge;   // det-prop-1: the swept arm keeps its tube normals
  if (!double) return { hi: [[mg([poleG, armG]), 'cobraPole'], [headG, 'cobraHead']], lo, lod: FURN.lod.lamp };
  const mir = (g) => { const c = g.clone(); c.rotateY(Math.PI); return c; };
  return { hi: [[mg([poleG, armG, mir(armG)]), 'cobraPole'], [merge([headG, mir(headG)]), 'cobraHead']],
    lo: [[merge([cyl(0.08, 0.14, Y(10.7), 4, 0, Y(10.7) / 2, 0), box(X(4.8), 0.08, 0.08, 0, Y(10.9), 0)]), 'cobraPole'], [merge([lo[1][0], mir(lo[1][0])]), 'cobraHead']], lod: FURN.lod.lamp };
}
// det-prop-1 R2 (?propd=1): proportions to CJJ 45-2015 + six CN maker tables (RESEARCH.md §2): conical Q235 pole Ø 190 mm at
// the base → Ø 80 mm at the top for 10–12 m (was Ø 300 → 150, 1.6–2× thick), 350 × 350 × 18 mm base plate on 4 M24 anchor bolts
// with hex nuts, 0.6 m base sleeve, same arm / head / concrete plinth; arm reach unchanged (2.45 m ≤ H/4).
function cobraLampPD({ h, arm, double, Y, X }) {
  const top = Y(10.7), pole = new THREE.LatheGeometry([[0, 0.018], [0.112, 0.018], [0.112, 0.08], [0.099, 0.09], [0.095, 0.62], [0.04, top - 0.05], [0.0, top]].map(([r, y]) => new THREE.Vector2(r, y)), 12);
  const plate = box(0.35, 0.018, 0.35, 0, 0.009, 0), plinth = cyl(0.3, 0.32, 0.12, 24, 0, -0.052, 0), doorG = box(0.02, 0.4, 0.12, 0.097, 1.0, 0);   // R3: plinth top +8 mm above the paving (was coplanar → z-fight), 24 seg (was 12-gon); concrete grey via propwear (y < 9 mm)
  const nuts = []; for (const [x, z] of [[0.135, 0.135], [-0.135, 0.135], [0.135, -0.135], [-0.135, -0.135]]) nuts.push(smoothAz(cyl(0.012, 0.012, 0.07, 6, x, 0.035, z), x, z), cyl(0.024, 0.024, 0.024, 6, x, 0.03, z));   // stud (round) + hex nut (flat)
  const poleG = mergeN([smoothAz(pole), smoothAz(plinth), merge([plate, doorG, ...nuts.filter((_, i) => i % 2)]), ...nuts.filter((_, i) => i % 2 === 0)]);
  const cur = new THREE.CubicBezierCurve3(new THREE.Vector3(0, Y(10.1), 0), new THREE.Vector3(0, Y(10.75), 0), new THREE.Vector3(X(-0.7), Y(10.95), 0), new THREE.Vector3(X(-2.15), Y(11.0), 0));
  const armG = new THREE.TubeGeometry(cur, 16, 0.04, 8, false);
  const shell = new THREE.SphereGeometry(1, 14, 6, 0, Math.PI * 2, 0, Math.PI / 2); shell.scale(0.42, 0.13, 0.19);
  const lens = new THREE.CircleGeometry(1, 14); lens.rotateX(Math.PI / 2); lens.scale(0.38, 1, 0.16); lens.translate(0, 0.005, 0);
  const headG = mergeN([shell, lens]); headG.rotateZ(0.05); headG.translate(X(-2.45), Y(10.96), 0);
  const loPole = cyl(0.04, 0.095, top, 4, 0, top / 2, 0);
  const lo = [[merge([loPole, box(X(2.4), 0.07, 0.07, X(-1.2), Y(10.9), 0)]), 'cobraPole'], [box(0.8, 0.14, 0.35, X(-2.4), Y(10.9), 0), 'cobraHead']];
  if (!double) return { hi: [[mergeN([poleG, armG]), 'cobraPole'], [headG, 'cobraHead']], lo, lod: FURN.lod.lamp };
  const mir = (g) => { const c = g.clone(); c.rotateY(Math.PI); return c; };
  return { hi: [[mergeN([poleG, armG, mir(armG)]), 'cobraPole'], [mergeN([headG, mir(headG)]), 'cobraHead']],
    lo: [[merge([loPole, box(X(4.8), 0.07, 0.07, 0, Y(10.9), 0)]), 'cobraPole'], [merge([lo[1][0], mir(lo[1][0])]), 'cobraHead']], lod: FURN.lod.lamp };
}
// railing bay (length 1 along +z, scaled per instance): one post at z = 0, top + bottom rail, vertical bars every `bar` m
function railBay({ h = 1.1, post = 0.08, rail = 0.05, bar = 0.12, len = 2.0, bars = true } = {}) {
  const parts = [box(post, h, post, 0, h / 2, 0), box(rail * 0.8, rail, len, 0, h - rail / 2, len / 2), box(rail * 0.8, rail, len, 0, 0.12, len / 2)];
  if (bars) for (let z = bar; z < len - 1e-3; z += bar) parts.push(box(0.02, h - 0.17, 0.02, 0, 0.12 + (h - 0.17) / 2, z));
  const g = merge(parts); g.scale(1, 1, 1 / len);   // unit length; instance scale.z = bay length
  return { hi: [[g, 'rail']], lo: [[(() => { const q = merge([box(post, h, post, 0, h / 2, 0), box(0.03, h - 0.1, len, 0, h / 2, len / 2)]); q.scale(1, 1, 1 / len); return q; })(), 'rail']], lod: FURN.lod.fence };
}
// 小区 fence bay: brick / stone plinth wall + iron railing between square piers (generic CN residential, 【估】 0.5 + 1.3 m)
function fenceBay({ len = 3.0, wall = 0.5, h = 1.8 } = {}) {
  const R = railBay({ h: h - wall - 0.05, len, bar: 0.13 }).hi[0][0].clone(); R.scale(1, 1, len); R.translate(0, wall + 0.05, 0);
  const pier = box(0.4, h + 0.08, 0.4, 0, (h + 0.08) / 2, 0), plinth = box(0.24, wall, len, 0, wall / 2, len / 2), cap = box(0.3, 0.05, len, 0, wall + 0.025, len / 2);
  const st = merge([pier, plinth, cap]); st.scale(1, 1, 1 / len); R.scale(1, 1, 1 / len);
  const lo = merge([box(0.4, h, 0.4, 0, h / 2, 0), box(0.24, h * 0.9, len, 0, h * 0.45, len / 2)]); lo.scale(1, 1, 1 / len);
  return { hi: [[st, 'stone'], [R, 'rail']], lo: [[lo, 'stone']], lod: FURN.lod.fence };
}
function bollard({ r = 0.1, h = 0.9 } = {}) {   // det-prop-1 (?propd=1): white ring → 0.1 m V 类 reflective band in the upper middle (DB11/T 1116 §5.5.1)
  return { hi: [[(PROPD ? mergeN : merge)([cyl(r, r * 1.1, h, 10, 0, h / 2, 0), new THREE.SphereGeometry(r, 10, 4, 0, Math.PI * 2, 0, Math.PI / 2).translate(0, h, 0)]), 'stone'],   // det-prop-1: keep the smooth cylinder / dome normals
    [PROPD ? cyl(r * 1.02, r * 1.02, 0.1, 10, 0, h - 0.22, 0) : cyl(r * 1.02, r * 1.02, 0.06, 10, 0, h - 0.12, 0), 'white']], lo: [[cyl(r, r, h, 4, 0, h / 2, 0), 'stone']], lod: FURN.lod.small };
}
function signPole({ h = 3.2, w = 1.2, sh = 0.8 } = {}) {   // single pole, rectangular plate facing −x
  return { hi: [[cyl(0.04, 0.04, h, 8, 0, h / 2, 0), 'signal'], [box(0.03, sh, w, -0.06, h - sh / 2, 0), 'sign']], lo: [[box(0.06, h, 0.06, 0, h / 2, 0), 'signal'], [box(0.03, sh, w, -0.06, h - sh / 2, 0), 'sign']], lod: FURN.lod.small };
}
// signal pole: 6.5 m pole, cantilever arm along −x over the lanes, three 3-lens heads on the arm + one on the pole 【估】
function signalPole({ h = 6.5, arm = 7.0 } = {}) {
  const head = (x, y) => box(0.3, 1.0, 0.34, x, y, 0);
  return { hi: [[merge([cyl(0.1, 0.14, h, 10, 0, h / 2, 0), box(arm, 0.12, 0.12, -arm / 2, h - 0.3, 0)]), 'signal'],
    [merge([head(-arm * 0.45, h - 0.95), head(-arm * 0.7, h - 0.95), head(-arm * 0.92, h - 0.95), head(0.2, 3.0)]), 'rail']],
    lo: [[merge([box(0.2, h, 0.2, 0, h / 2, 0), box(arm, 0.12, 0.12, -arm / 2, h - 0.3, 0)]), 'signal']], lod: FURN.lod.lamp };
}
// 10kV 水泥电线杆（fu.utility_pole）：10 m 锥形杆 + 双层槽钢横担 + 3 枚棕色瓷绝缘子（横担沿 x，与 +z 架空线垂直）
function utilityPole({ h = 10.0 } = {}) {
  const pole = tint(cyl(0.095, 0.145, h, 8, 0, h / 2, 0), 0x8f9294);
  const armTop = tint(box(1.8, 0.08, 0.08, 0, h - 0.8, 0), 0x62676b);
  const armBot = tint(box(1.4, 0.07, 0.07, 0, h - 1.55, 0), 0x62676b);
  const braceL = tint(box(0.04, 0.62, 0.04, -0.32, h - 1.05, 0), 0x62676b); braceL.rotateZ(-0.55);
  const braceR = tint(box(0.04, 0.62, 0.04, 0.32, h - 1.05, 0), 0x62676b); braceR.rotateZ(0.55);
  const ins = [-0.72, 0, 0.72].map(x => tint(cyl(0.045, 0.055, 0.14, 6, x, h - 0.69, 0), 0x6e3b28));
  const lo = [[tint(box(0.24, h, 0.24, 0, h / 2, 0), 0x8f9294)], [tint(box(1.75, 0.09, 0.09, 0, h - 0.8, 0), 0x62676b)]];
  return { hi: [[merge([pole, armTop, armBot, ...ins]), 'mastVC']], lo: [[merge([lo[0][0], lo[1][0]]), 'mastVC']], lod: FURN.lod.lamp };
}
// 分类垃圾桶（fu.bin）：双筒绿/灰分类收集箱 + 遮雨帽，front 朝 −x
function binPair() {
  const bodyL = tint(box(0.36, 0.82, 0.38, 0, 0.44, -0.22), 0x2f6f44);
  const bodyR = tint(box(0.36, 0.82, 0.38, 0, 0.44, 0.22), 0x5c6266);
  const base = tint(box(0.42, 0.06, 0.90, 0, 0.03, 0), 0x3b3e42);
  const hood = tint(box(0.46, 0.10, 0.92, -0.01, 0.92, 0), 0x3d4145);
  const postL = tint(box(0.04, 0.92, 0.04, 0.17, 0.46, -0.42), 0x3b3e42);
  const postR = tint(box(0.04, 0.92, 0.04, 0.17, 0.46, 0.42), 0x3b3e42);
  const hi = [[merge([bodyL, bodyR, base, hood, postL, postR]), 'mastVC']];
  const lo = [[tint(box(0.42, 0.95, 0.88, 0, 0.475, 0), 0x45584a), 'mastVC']];
  return { hi, lo, lod: FURN.lod.small };
}
// 现代运城公交候车亭（fu.bus_stop）：沿 +z 展开 6 m，开口朝 −x 路面；配灯箱与长椅
function busShelter({ len = 6.0 } = {}) {
  const dark = 0x353b42, benchCol = 0x8d7964, glassCol = 0x9ab3c2;
  const roof = tint(box(1.9, 0.12, len, 0, 2.65, 0), dark);
  const fascia = tint(box(0.14, 0.24, len + 0.06, -0.88, 2.68, 0), 0x1d4f8c);
  const posts = [-len * 0.44, 0, len * 0.44].map(z => tint(box(0.12, 2.65, 0.12, 0.65, 1.325, z), dark));
  const back = tint(box(0.04, 1.9, len * 0.52, 0.68, 1.35, -0.9), glassCol);
  const bench = tint(box(0.44, 0.08, 2.6, 0.22, 0.46, -0.9), benchCol);
  const bLegs = [-0.8, 0.8].map(z => tint(box(0.36, 0.44, 0.08, 0.22, 0.22, -0.9 + z), dark));
  const boxBody = tint(box(0.24, 1.85, 1.25, 0.1, 1.25, len * 0.34), dark);
  const lightbox = box(0.26, 1.45, 1.05, 0.09, 1.28, len * 0.34);
  const hi = [[merge([roof, fascia, ...posts, back, bench, ...bLegs, boxBody]), 'mastVC'], [lightbox, 'shelterLight']];
  const lo = [[tint(merge([box(1.8, 0.16, len, 0, 2.62, 0), box(0.16, 2.6, len * 0.9, 0.65, 1.3, 0)]), dark), 'mastVC']];
  return { hi, lo, lod: FURN.lod.small };
}
// 3D 立体空调外机（bm.ac_unit R3）：0.82×0.56×0.28 m + 底部 L 型托架，风扇朝 +z 外法线
function acUnit3D() {
  const body = tint(box(0.82, 0.56, 0.28, 0, 0.30, 0.18), 0xdbd8cf);
  const fanGeo = cyl(0.19, 0.19, 0.03, 10);
  fanGeo.rotateX(Math.PI * 0.5);
  fanGeo.translate(-0.14, 0.31, 0.325);
  const fan = tint(fanGeo, 0x2a2e33);
  const grille = tint(box(0.26, 0.36, 0.02, 0.22, 0.31, 0.325), 0x9ea2a6);
  const brkL = tint(box(0.04, 0.04, 0.32, -0.28, 0.02, 0.16), 0x5d6166);
  const brkR = tint(box(0.04, 0.04, 0.32, 0.28, 0.02, 0.16), 0x5d6166);
  const hi = [[merge([body, fan, grille, brkL, brkR]), 'mastVC']];
  const lo = [[tint(box(0.82, 0.56, 0.28, 0, 0.30, 0.18), 0xdbd8cf), 'mastVC']];
  return { hi, lo, lod: FURN.lod.small };
}
// 外挑防盗窗笼（bm.burglar_bar R2）：1.48×1.36×0.15 m（110 mm 净距竖栏），朝向 +z 外法线
function burglarCage({ w = 1.48, h = 1.36, d = 0.15 } = {}) {
  const parts = [
    box(w, 0.03, d, 0, h, d * 0.5),
    box(w, 0.03, d, 0, 0, d * 0.5),
    box(0.025, h, 0.025, -w * 0.5, h * 0.5, d),
    box(0.025, h, 0.025, w * 0.5, h * 0.5, d),
  ];
  for (let x = -w * 0.5 + 0.125; x < w * 0.5 - 0.05; x += 0.125) {
    parts.push(box(0.016, h, 0.016, x, h * 0.5, d));
  }
  const hi = [[merge(parts), 'rail']];
  const lo = [[merge([box(w, 0.04, d, 0, h, d * 0.5), box(w, 0.04, d, 0, 0, d * 0.5), box(0.03, h, 0.03, -w * 0.5, h * 0.5, d), box(0.03, h, 0.03, w * 0.5, h * 0.5, d)]), 'rail']];
  return { hi, lo, lod: FURN.lod.small };
}
// 铸铁树池盖板（xs.tree_pit）：1.2×0.03×1.2 m 四边拼框
function treeGrate({ s = 1.2 } = {}) {
  const w = 0.32, parts = [
    box(s, 0.03, w, 0, 0.015, (s - w) * 0.5),
    box(s, 0.03, w, 0, 0.015, -(s - w) * 0.5),
    box(w, 0.03, s - w * 2, (s - w) * 0.5, 0.015, 0),
    box(w, 0.03, s - w * 2, -(s - w) * 0.5, 0.015, 0),
  ];
  const hi = [[merge(parts), 'rail']];
  const lo = [[box(s, 0.02, s, 0, 0.01, 0), 'rail']];
  return { hi, lo, lod: FURN.lod.small };
}
// look-2 · wall lamp (墙灯) over a lane / courtyard door: a small glowing box on a back plate at `y` m (3 m 【估】, the 单元门 lamp
// height; CJJ 45-2015 5.2.14's 3.5 m minimum is for poles), lit face toward −x. One part on the existing cobra-head material, so
// it glows on the same night curve as the street lamps (FurnKit.night) and adds no material.
function wallLamp({ y = 3.0 } = {}) {
  const g = merge([box(0.03, 0.30, 0.20, -0.015, y, 0), box(0.16, 0.12, 0.24, -0.11, y - 0.02, 0)]);
  return { hi: [[g, 'cobraHead']], lo: [[box(0.17, 0.14, 0.24, -0.09, y - 0.02, 0), 'cobraHead']], lod: [60, 500] };
}
export const ITEMS = { lantern: lanternLamp, cobra: cobraLamp, rail: railBay, fence: fenceBay, bollard, sign: signPole, signal: signalPole, utilityPole, wallLamp, binPair, busShelter, acUnit3D, burglarCage, treeGrate };

// ---------- wall profiles for ribbon() ----------
// Parapet wall on the right (o > 0) edge at offset o: outer face from `base` (relative height) up to top + h, inner face, cap.
// = the r6 causeway west wall when called with { o: c1, base: drop − cy0, top: BH + 0.1, t: 0.25, h: 0.9 }.
export function wallProfile({ o, base, top, t = 0.25, h = 0.9 }) {
  return [[o, base, o, top + h], [o - t, top + h, o - t, top], [o - t, top + h, o, top + h]];
}

// ---------- materials ----------
export function furnMaterials() {
  const C = FURN.col, S = (c, r, m = 0, x = {}) => new THREE.MeshStandardMaterial({ color: c, roughness: r, metalness: m, ...x });
  return { metal: S(C.metal, 0.55, 0.35), fabric: S(C.fabric, 0.85, 0, { emissive: 0xffd7a0, emissiveIntensity: 0 }), dome: S(C.dome, 0.3, 0, { emissive: 0xfff0d8, emissiveIntensity: 0 }),
    stone: S(C.stone, 0.85), cobraPole: S(C.cobraPole, 0.45, 0.6), cobraHead: S(C.cobraHead, 0.4, 0.5, { emissive: 0xffe2b0, emissiveIntensity: 0 }),
    mastVC: S(0xffffff, 0.6, 0.3, { vertexColors: true }), lanternVC: S(0xffffff, 0.75, 0, { vertexColors: true, emissive: 0xffd7a0, emissiveIntensity: 0 }),
    rail: S(C.rail, 0.5, 0.5), signal: S(C.signal, 0.45, 0.55), sign: S(C.sign, 0.6, 0.1), white: S(C.white, 0.7),
    shelterLight: S(0xdbe6f0, 0.35, 0, { emissive: 0xffe4b8, emissiveIntensity: 0 }) };
}

// ---------- kit: instances → chunked LOD ----------
export class FurnKit {
  constructor({ chunk = 500, name = 'm3', mats = furnMaterials(), shadows = true } = {}) {
    Object.assign(this, { chunk, name, mats, shadows }); this.inst = new Map(); this.geo = new Map(); this.index = new Map(); this.stats = { items: 0, draws: 0, tris: 0 };
  }
  item(key, opts) { const id = opts ? key + JSON.stringify(opts) : key;
    if (!this.geo.has(id)) this.geo.set(id, ITEMS[key](opts ?? (KIT2 && key === 'rail' ? (PROPD ? { ...KIT_DIMS.rail_ped, bar: Math.min(KIT_DIMS.rail_ped.bar, 0.13) } : KIT_DIMS.rail_ped) : undefined))); return id; }   // det-prop-1: bars ≤ 0.13 m → clear gap ≤ 110 mm (SJG 166 / DB11/T 500)   // kit-2: ?kitv=2 → fu.rail_ped kit dims
  // place one instance: position, yaw about +y (radians; local −x → world direction (−cos yaw, 0, sin yaw)), optional scale.z (bay length)
  // Returns the instance's stable id (phase 2, user 12-05 14:57: every object addressable for later behaviour): `uid` if given,
  // else `<kit name>:<item key>:<n>` with n = placement order of that item (deterministic: placement follows the data order).
  // kit.index maps id → { item, x, y, z, yaw }; each InstancedMesh carries userData.ids[instanceId] → id (raycast → object).
  add(id, x, y, z, yaw = 0, sz = 1, uid) { if (!this.inst.has(id)) this.inst.set(id, []); const L = this.inst.get(id);
    uid = uid ?? `${this.name}:${id.replace(/\W.*/, '')}:${L.length}`; L.push([x, y, z, yaw, sz, uid]); this.index.set(uid, { item: id, x, y, z, yaw }); return uid; }
  // bays along a polyline: from station s0 to s1, right offset o, height dy above the line; each bay a post + rails to the next post
  run(id, F, { o, dy = 0, s0 = 0, s1 = F.len, sp = 2.0, skip = [] }) {
    const st = along(F, { sp, s0, s1, skip }); for (let i = 0; i + 1 < st.length; i++) {
      const [x, y, z, tx, tz] = F.at(st[i]), [x1, , z1] = F.at(st[i + 1]), rx = -tz, rz = tx;
      const ax = x + rx * o, az = z + rz * o, bx = x1 + rx * o, bz = z1 + rz * o, L = Math.hypot(bx - ax, bz - az);
      this.add(id, ax, y + dy, az, Math.atan2(bx - ax, bz - az), L); }
  }
  build(root) {
    const M = new THREE.Matrix4(), q = new THREE.Quaternion(), Yax = new THREE.Vector3(0, 1, 0), p = new THREE.Vector3(), s = new THREE.Vector3();
    for (const [id, list] of this.inst) {
      const G = this.geo.get(id), cells = new Map();
      for (const t of list) { const k = Math.floor(t[0] / this.chunk) + ',' + Math.floor(t[2] / this.chunk); if (!cells.has(k)) cells.set(k, []); cells.get(k).push(t); }
      for (const ts of cells.values()) {
        const cx = ts.reduce((a, t) => a + t[0], 0) / ts.length, cy = ts.reduce((a, t) => a + t[1], 0) / ts.length, cz = ts.reduce((a, t) => a + t[2], 0) / ts.length;
        const lod = new THREE.LOD(); lod.position.set(cx, cy, cz); lod.name = `${this.name}-${id.replace(/\W.*/, '')}`;
        const level = (parts) => { const g = new THREE.Group();
          for (const [geo, mk] of parts) { if (PROPD) propWear(this.mats[mk], mk);   // det-prop-1: wear layers (shader only)
            const im = new THREE.InstancedMesh(geo, this.mats[mk], ts.length);
            ts.forEach(([x, y, z, yaw, sz], i) => { q.setFromAxisAngle(Yax, yaw); M.compose(p.set(x - cx, y - cy, z - cz), q, s.set(1, 1, sz)); im.setMatrixAt(i, M); });
            im.userData.ids = ts.map(t => t[5]); im.computeBoundingSphere(); im.castShadow = this.shadows; im.receiveShadow = true;
            if (/^(acUnit3D|burglarCage|cobra|rail|fence|bollard|sign|signal|utilityPole|wallLamp|treeGrate|binPair)/.test(id)) im.userData.noAO = true;
            g.add(im);
            this.stats.draws++; this.stats.tris += (geo.index ? geo.index.count : geo.attributes.position.count) / 3 * ts.length; }
          return g; };
        // LOD distances are measured from the chunk centre: widen by the chunk's own radius so no instance switches early
        const rad = Math.max(...ts.map(t => Math.hypot(t[0] - cx, t[2] - cz)));
        lod.addLevel(level(G.hi), 0); lod.addLevel(level(G.lo), G.lod[0] + rad); lod.addLevel(new THREE.Object3D(), G.lod[1] + rad);
        root.add(lod); this.stats.items += ts.length;
      }
      // look-1: every lamp this kit places lights the ground at night (lightpool.js: one instanced draw for all pools, hidden by day)
      const key = id.replace(/\W.*/, '');
      // look-2: wall lamps too. look-3: pools centred under the head (the falloff spills behind the pole by itself); street cobras
      // LED white, garden cobras (≤ 5 m), 宫灯 lanterns and wall lamps warm; a wall lamp also washes its wall
      if (key === 'cobra' || key === 'lantern' || key === 'wallLamp') { let o = {}; try { o = JSON.parse(id.slice(key.length) || '{}'); } catch { o = {}; }
        const P = key === 'cobra' ? { reach: 2.45 * (o.arm ?? 1), h: o.h ?? 10.7, double: !!o.double, warm: (o.h ?? 10.7) <= 5 }
          : key === 'wallLamp' ? { reach: 1.0, h: o.y ?? 3.0, k: 0.8, warm: true, wall: true } : { reach: 1.2, h: 9.0, warm: true };
        for (const t of list) addLampPool(t[0], t[1], t[2], t[3], P); }
    }
    return this.stats;
  }
  // lanterns / heads glow after sunset (sun elevation +2° → −4°); call each frame with the sun direction (any length)
  night(sunDir) { if (!sunDir) return; const el = Math.asin(Math.max(-1, Math.min(1, sunDir.y / (Math.hypot(sunDir.x, sunDir.y, sunDir.z) || 1))));
    const n = THREE.MathUtils.smoothstep(-el, -0.035, 0.07); this.mats.lanternVC.emissiveIntensity = 1.8 * n; this.mats.cobraHead.emissiveIntensity = (PROPD ? 3.0 : 2.0) * n;
    if (this.mats.shelterLight) this.mats.shelterLight.emissiveIntensity = 0.85 * n;
    if (PROPD) { const w = this.mats.white; if (w) { w.emissive.set(0xfff6e8); w.emissiveIntensity = 0.3 * n; w.roughness = 0.3; } } }   // det-prop-1: lens-only glow (smaller area → 3.0); bollard band retro-reflection stand-in
}
