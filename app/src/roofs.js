// r13 (v0.14): per-style roof forms for the city blocks — grey-tile gables (硬山 / 悬山) on one-storey lane houses and
// low old-street shophouses, parapets on flat roofs, and the rooftop kit of 运城 walk-ups: stair housings (楼梯间),
// water tanks, solar water heaters (太阳能热水器, tilted tube panel + horizontal tank, facing south), the odd rooftop
// greenhouse (屋顶大棚), lift machine rooms on 板楼 high-rises. Shop buildings get an entrance canopy over the
// road-facing ground floor.
// Own procedural geometry only. Every part is pushed into the building's ROOF geometry (one merged mesh per 800 m chunk
// with roofMat), so the kit adds no draw calls. Per-vertex attributes: color (sRGB numbers below, 【估】 unless the REPORT
// names a source), aRoof = (kind, u m, v m): kind 0 plain, 1 grey tile courses (u across the slope, v down it),
// 2 solar tubes (u across the panel). Rules are deterministic per building (hash of index) — 【估】 per building.
// Data interface (also for city tiles, see REPORT r13): facades.json city/strip blocks may carry
//   rf: string, one char per building: '0' auto by style, 'f' flat+parapet, 'g' gable 硬山, 'x' gable 悬山, 'n' none
//   lv: {index: levels} OSM building:levels (wins over height / style), se: {index: [edge, ...]} shop edges (road side)
// ?roof=0 → v0.13 flat roofs; ?roofkit=<m> radius of the rooftop kit around 钟楼 (default 1300 m; parapets/gables everywhere).
import * as THREE from 'three';
import { appendShaderKey } from './core/shader_key.js';

const Q = new URLSearchParams(location.search);
export const ROOF_ON = Q.get('roof') !== '0';
const KIT_R = +(Q.get('roofkit') || (Q.get('mapfix') !== '0' ? 2800 : 1300));

const C = {   // sRGB colours (numbers only)
  tile: new THREE.Color('#5d6163'), ridge: new THREE.Color('#44484a'), cap: new THREE.Color('#b9b6ae'),
  felt: new THREE.Color('#6f6c68'), steel: new THREE.Color('#c9cccd'), tankW: new THREE.Color('#e4e2dc'),
  tube: new THREE.Color('#2a3540'), frame: new THREE.Color('#a7abad'), green: new THREE.Color('#dfe7e3'),
  canopy: new THREE.Color('#d7d8d6'), canopyRed: new THREE.Color('#9e3a32'), lmr: new THREE.Color('#d6d2ca'),
};
const H = (i, k) => { const x = Math.sin(i * 12.9898 + k * 78.233) * 43758.5453; return x - Math.floor(x); };

// ---------- tiny mesh builder ----------
export class RoofAcc {
  constructor() { this.v = []; this.n = []; this.u = []; this.c = []; this.r = []; }
  tri(a, b, c, col, kind = 3, ua = [0, 0], ub = [0, 0], uc = [0, 0], nrm = null) {
    let n = nrm;
    if (!n) { const e1 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], e2 = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
      n = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]]; const L = Math.hypot(...n) || 1; n = n.map(q => q / L); }
    const vert = Math.abs(n[1]) < 0.5;
    for (const [p, uv] of [[a, ua], [b, ub], [c, uc]]) { this.v.push(p[0], p[1], p[2]); this.n.push(n[0], n[1], n[2]); if (vert) this.u.push(p[0] * -n[2] + p[2] * n[0], p[1]); else this.u.push(p[0], -p[2]); this.c.push(col.r, col.g, col.b); this.r.push(kind, uv[0], uv[1]); }
  }
  // quad a b c d (counter-clockwise seen from the front)
  quad(a, b, c, d, col, kind = 3, uv = null) { const U = uv || [[0, 0], [0, 0], [0, 0], [0, 0]]; this.tri(a, b, c, col, kind, U[0], U[1], U[2]); this.tri(a, c, d, col, kind, U[0], U[2], U[3]); }
  // oriented box: centre (x, y0 bottom, z), size w (along dir), d (across), h, dir = [ux, uz]
  box(x, y0, z, w, d, h, dir, col, top = null) {
    const [ux, uz] = dir, vx = -uz, vz = ux, P = (a, b, y) => [x + ux * a + vx * b, y, z + uz * a + vz * b];
    const W = w / 2, D = d / 2, y1 = y0 + h;
    const c = [P(-W, -D, 0), P(W, -D, 0), P(W, D, 0), P(-W, D, 0)].map(p => p.slice());
    for (let k = 0; k < 4; k++) { const a = c[k], b = c[(k + 1) % 4]; this.quad([b[0], y0, b[2]], [a[0], y0, a[2]], [a[0], y1, a[2]], [b[0], y1, b[2]], col); }
    this.quad([c[3][0], y1, c[3][2]], [c[2][0], y1, c[2][2]], [c[1][0], y1, c[1][2]], [c[0][0], y1, c[0][2]], top || col);
  }
  // cylinder: axis horizontal along dir when horiz, else vertical; seg sides, no caps on horizontal (caps cheap: 2 fans)
  cyl(x, y, z, r, len, dir, col, horiz, seg = 6) {
    const [ux, uz] = dir, vx = -uz, vz = ux;
    const ring = (t) => { const out = []; for (let k = 0; k < seg; k++) { const a = k / seg * Math.PI * 2, ca = Math.cos(a) * r, sa = Math.sin(a) * r;
      out.push(horiz ? [x + ux * t + vx * ca, y + sa, z + uz * t + vz * ca] : [x + ca, y + t, z + sa]); } return out; };
    const A = ring(horiz ? -len / 2 : 0), B = ring(horiz ? len / 2 : len);
    for (let k = 0; k < seg; k++) { const k1 = (k + 1) % seg; if (horiz) this.quad(A[k1], A[k], B[k], B[k1], col); else this.quad(A[k], A[k1], B[k1], B[k], col); }
    const cB = horiz ? [x + ux * len / 2, y, z + uz * len / 2] : [x, y + len, z]; for (let k = 0; k < seg; k++) this.tri(cB, B[k], B[(k + 1) % seg], col);
    if (horiz) { const cA = [x - ux * len / 2, y, z - uz * len / 2]; for (let k = 0; k < seg; k++) this.tri(cA, A[(k + 1) % seg], A[k], col); }
  }
}

// ---------- footprint helpers (plain x/z, any winding) ----------
function area2(p) { let s = 0; for (let i = 0; i < p.length; i++) { const a = p[i], b = p[(i + 1) % p.length]; s += a[0] * b[1] - b[0] * a[1]; } return s; }
function pip(x, z, p) { let ins = false; for (let i = 0, j = p.length - 1; i < p.length; j = i++) { const [ax, az] = p[i], [bx, bz] = p[j]; if ((az > z) !== (bz > z) && x < (bx - ax) * (z - az) / (bz - az) + ax) ins = !ins; } return ins; }
export function obb(p) {   // minimum-area rectangle over the edge directions → {cx, cz, u:[ux,uz], hu, hv, fill}
  let best = null; const A = Math.abs(area2(p)) / 2;
  for (let i = 0; i < p.length; i++) {
    const a = p[i], b = p[(i + 1) % p.length], L = Math.hypot(b[0] - a[0], b[1] - a[1]); if (L < 0.5) continue;
    const ux = (b[0] - a[0]) / L, uz = (b[1] - a[1]) / L; let u0 = 1e9, u1 = -1e9, v0 = 1e9, v1 = -1e9;
    for (const q of p) { const s = q[0] * ux + q[1] * uz, t = -q[0] * uz + q[1] * ux; u0 = Math.min(u0, s); u1 = Math.max(u1, s); v0 = Math.min(v0, t); v1 = Math.max(v1, t); }
    const ar = (u1 - u0) * (v1 - v0); if (!best || ar < best.ar) { const sc = (u0 + u1) / 2, tc = (v0 + v1) / 2;
      best = { ar, cx: sc * ux - tc * uz, cz: sc * uz + tc * ux, u: [ux, uz], hu: (u1 - u0) / 2, hv: (v1 - v0) / 2 }; }
  }
  if (!best) return null;
  if (best.hu < best.hv) { const [ux, uz] = best.u; best.u = [-uz, ux]; [best.hu, best.hv] = [best.hv, best.hu]; }   // u = long axis
  best.fill = A / (best.ar || 1); return best;
}
function inset(p, t) {   // offset polygon inward by t (miter, clamped); p any winding
  const s = Math.sign(area2(p)) || 1, n = p.length, out = [];
  for (let i = 0; i < n; i++) {
    const a = p[(i + n - 1) % n], b = p[i], c = p[(i + 1) % n];
    const e1 = [b[0] - a[0], b[1] - a[1]], e2 = [c[0] - b[0], c[1] - b[1]], l1 = Math.hypot(...e1) || 1, l2 = Math.hypot(...e2) || 1;
    const n1 = [-e1[1] / l1 * s, e1[0] / l1 * s], n2 = [-e2[1] / l2 * s, e2[0] / l2 * s];   // inward normals
    let m = [n1[0] + n2[0], n1[1] + n2[1]]; const ml = Math.hypot(...m) || 1; m = [m[0] / ml, m[1] / ml];
    const cosh = Math.max(0.35, m[0] * n1[0] + m[1] * n1[1]); out.push([b[0] + m[0] * t / cosh, b[1] + m[1] * t / cosh]);
  }
  return out;
}

// roof kind for a building: 'g' 硬山 gable, 'x' 悬山 gable, 'f' flat + parapet, 'n' plain slab (v0.13)
export function roofKind(fac, b, i, o, rf) {
  if (rf && rf !== '0') return rf;
  if (b.f === 'zl13' || b.f === 'default') return 'n';
  const s = fac ? fac.s : 0;
  if (s === 8) return o && o.fill >= 0.85 && o.hv >= 6 && o.hu >= 12 && b.h <= 18 && H(i, 5) < 0.5 ? 's' : 'k';   // city-7: north-world industrial / shed (= build_city.py roof_kind)
  if (s >= 9) return 'f';                                                                                          // city-7: school / hospital / mall / civic → flat + parapet
  if (!o || o.fill < 0.82 || o.hv > 9 || o.hu > 40) return b.h < 4 ? 'n' : 'f';
  if (s === 6) return H(i, 3) < 0.55 ? 'g' : 'x';                                      // 青砖平房: grey-tile gable 【估】
  if (s === 5 && b.h < 8.2 && o.hv < 7.5) return H(i, 3) < 0.6 ? 'g' : (H(i, 4) < 0.5 ? 'x' : 'f');   // old-street 1–2F shophouse: mostly tile 【估】
  return b.h < 4 ? 'n' : 'f';
}

// Build the roof parts of one building into acc. p = footprint [[x,z]], y1 = roof level, fac = facadeFor() or null,
// wallCol = THREE.Color of the walls, shopEdges = edge indices (into p) facing a road (or null), gH = ground-floor height.
export function buildRoof(acc, b, i, p, y1, fac, wallCol, kind, o, opts = {}) {
  const s = fac ? fac.s : 0;
  if (kind === 'g' || kind === 'x') return gable(acc, o, y1, wallCol, kind === 'x', i);
  if (kind === 'n') return;
  if (kind === 'k') return steelRoof(acc, p, y1, o, i);        // city-7 (north world): = build_city.py steel_roof / sawtooth
  if (kind === 's' && o) return sawtooth(acc, o, y1, wallCol, i);
  // parapet (女儿墙): 0.9 m walk-ups, 1.2 m high-rises 【估】, 0.24 m thick
  const ph = s === 4 || b.h > 24 ? 1.2 : 0.9, th = 0.24, q = inset(p, th), sgn = Math.sign(area2(p)) || 1, n = p.length;
  const wc = wallCol.clone().multiplyScalar(0.93), y2 = y1 + ph;
  for (let k = 0; k < n; k++) {
    const a = p[k], c = p[(k + 1) % n], ai = q[k], ci = q[(k + 1) % n];
    // outer face (outward = right of a→c when sgn>0 in x/z)
    const out = sgn > 0 ? [[a, c]] : [[c, a]]; for (const [P0, P1] of out) acc.quad([P1[0], y1, P1[1]], [P0[0], y1, P0[1]], [P0[0], y2, P0[1]], [P1[0], y2, P1[1]], wc);
    const inn = sgn > 0 ? [ci, ai] : [ai, ci]; acc.quad([inn[1][0], y1, inn[1][1]], [inn[0][0], y1, inn[0][1]], [inn[0][0], y2, inn[0][1]], [inn[1][0], y2, inn[1][1]], wc);
    if (sgn > 0) acc.quad([c[0], y2, c[1]], [a[0], y2, a[1]], [ai[0], y2, ai[1]], [ci[0], y2, ci[1]], C.cap); else acc.quad([a[0], y2, a[1]], [c[0], y2, c[1]], [ci[0], y2, ci[1]], [ai[0], y2, ai[1]], C.cap);
  }
  if (!o || opts.kit === false || b.h < 6) return;
  // ---- rooftop kit (within KIT_R of 钟楼) ----
  const cx = o.cx, cz = o.cz; if (Math.hypot(cx, cz) > KIT_R) return;
  const [ux, uz] = o.u, vx = -uz, vz = ux, inside = (a, bb, r = 0.6) => { const x = cx + ux * a + vx * bb, z = cz + uz * a + vz * bb;
    return pip(x + r, z + r, q) && pip(x - r, z - r, q) && pip(x + r, z - r, q) && pip(x - r, z + r, q); };
  const P = (a, bb) => [cx + ux * a + vx * bb, cz + uz * a + vz * bb];
  if (s === 4 || b.h > 24) {   // 板楼: lift machine room + stair housing per core 【估】 (4×6×3.6 m)
    const cores = Math.max(1, Math.round(o.hu * 2 / 30));
    for (let k = 0; k < cores; k++) { const a = -o.hu + (k + 0.5) * o.hu * 2 / cores; if (!inside(a, 0, 2.5)) continue; const [x, z] = P(a, 0);
      acc.box(x, y1, z, 4.2, Math.min(6, o.hv * 1.4), 3.6, o.u, wallCol.clone().multiplyScalar(0.97), C.felt);
      if (H(i, 9 + k) < 0.5) acc.box(x, y1 + 3.6, z, 2.0, 1.4, 1.1, o.u, C.steel); }
    return;
  }
  // walk-ups (tile90 / greyren / pink / oldshop multi-storey / generic): one stair housing per 单元 (~13 m) 【估】
  const units = Math.max(1, Math.round(o.hu * 2 / 13)), uw = o.hu * 2 / units, side = H(i, 5) < 0.5 ? -1 : 1;
  const sv = side * Math.max(0, o.hv - 3.0);   // housing against the north/south eave line of the slab
  const occ = [];
  if (o.hv > 3.2 && s !== 5) for (let k = 0; k < units; k++) {
    const a = -o.hu + (k + 0.5) * uw; if (!inside(a, sv * 0.4, 1.6)) continue; const [x, z] = P(a, sv * 0.4);
    acc.box(x, y1, z, 2.8, 4.6, 2.8, o.u, wallCol, C.felt); occ.push([a, sv * 0.4, 1.9, 2.8]);
    if (H(i, 20 + k) < 0.45) { if (H(i, 30 + k) < 0.5) acc.box(x, y1 + 2.8, z, 1.8, 1.1, 1.1, o.u, C.steel); else acc.cyl(x, y1 + 2.8, z, 0.6, 1.3, o.u, C.tankW, false, 7); }
  }
  // solar water heaters: rows facing south (+z), each 1.9 m wide, tank on top 【估 counts】
  const nSol = Math.floor(H(i, 6) * (units * 4 + 2)); let placed = 0;
  for (let t = 0; t < nSol * 3 && placed < nSol; t++) {
    const a = (H(i, 40 + t) * 2 - 1) * (o.hu - 1.4), bb = -side * (H(i, 70 + t) * (o.hv - 1.4));
    if (!inside(a, bb, 1.3)) continue; if (occ.some(([oa, ob, ra, rb]) => Math.abs(a - oa) < ra + 1.1 && Math.abs(bb - ob) < rb + 1.2)) continue;
    occ.push([a, bb, 1.0, 1.0]); solar(acc, ...P(a, bb), y1); placed++;
  }
  // rooftop greenhouse (屋顶大棚) on a few walk-ups 【估 6%】
  if (H(i, 7) < 0.06 && o.hv > 4 && o.hu > 6) { const a = (H(i, 8) - 0.5) * (o.hu - 4), bb = -side * Math.max(0, o.hv - 3.2) * 0.6;
    if (inside(a, bb, 2.2) && !occ.some(([oa, ob, ra]) => Math.abs(a - oa) < ra + 3)) { const [x, z] = P(a, bb); greenhouse(acc, x, y1, z, 5.5, 3.2, o.u); } }
}

// city-7: corrugated steel (彩钢瓦) slab just above the plain roof, aRoof kind 4: u = metres along the OBB long axis
const STEEL = new THREE.Color('#6f8aa3'), GLASSN = new THREE.Color('#3d4a55');   // = build_city.py RC steel / glassN 【估】
// city-12 (v0.24): 彩钢 colours from the 豆包 H-group photos (物流港 / 盐湖工业园: blue, grey-blue, red; weights 【估】) =
// build_city.py steel_col() / pipeline/city/photo_facades.json steel; ?steelpal=0 → the v0.23 grey-blue everywhere
const STEELPAL = [[new THREE.Color('#4a8fc0'), 0.55], [STEEL, 0.30], [new THREE.Color('#9e4f5a'), 0.15]];
const STEELPAL_ON = !/[?&]steelpal=0/.test(typeof location !== 'undefined' ? location.search : '');
function steelCol(i) {
  if (!STEELPAL_ON || i == null) return STEEL;
  const u = H(i, 7); let acc = 0;
  for (const [c, w] of STEELPAL) { acc += w; if (u < acc) return c; }
  return STEELPAL[STEELPAL.length - 1][0];
}
function steelRoof(acc, p, y, o, i) {
  const [ux, uz] = o ? o.u : [1, 0], y2 = y + 0.05;
  const ct = p.map(([x, z]) => new THREE.Vector2(x, -z)); const tris = THREE.ShapeUtils.triangulateShape(ct, []);
  const V = (k) => [p[k][0], y2, p[k][1]], U = (k) => [p[k][0] * ux + p[k][1] * uz, 0];
  const col = steelCol(i); for (const [a, b, c] of tris) acc.tri(V(a), V(b), V(c), col, 4, U(a), U(b), U(c), [0, 1, 0]);
}
// north-light sawtooth over the OBB: steel slopes (kind 4) + vertical glazing facing north (−z) + end triangles in wall colour
function sawtooth(acc, o, y1, wallCol, i) {
  const col = steelCol(i);
  const [ux, uz] = o.u, vx = -uz, vz = ux, hu = o.hu, hv = o.hv, sgn = vz < 0 ? 1 : -1;
  const P = (a, b, y) => [o.cx + ux * a + vx * b * sgn, y, o.cz + uz * a + vz * b * sgn];
  const n = Math.max(2, Math.round(2 * hv / 8)), S = 2 * hv / n, Hh = Math.min(2.2, S * 0.3), sl = Math.hypot(S, Hh);
  for (let k = 0; k < n; k++) {
    const b0 = -hv + k * S, b1 = b0 + S;
    acc.quad(P(-hu, b0, y1), P(hu, b0, y1), P(hu, b1, y1 + Hh), P(-hu, b1, y1 + Hh), col, 4, [[0, 0], [2 * hu, 0], [2 * hu, sl], [0, sl]]);
    acc.quad(P(hu, b1, y1), P(-hu, b1, y1), P(-hu, b1, y1 + Hh), P(hu, b1, y1 + Hh), GLASSN);
    for (const sa of [-1, 1]) acc.tri(P(sa * hu, b0, y1), P(sa * hu, b1, y1), P(sa * hu, b1, y1 + Hh), wallCol);
  }
}

function solar(acc, x, z, y1) {   // 太阳能热水器: frame + tube panel tilted ~45° facing south, tank on the high (north) edge
  const W = 1.9, L = 1.7, tilt = 0.75, dir = [1, 0];
  const yb = y1 + 0.25, yt = yb + L * Math.sin(tilt), zf = z + L * Math.cos(tilt) / 2, zb = z - L * Math.cos(tilt) / 2;   // low edge south (+z)
  const A = [x - W / 2, yb, zf], B = [x + W / 2, yb, zf], Cc = [x + W / 2, yt, zb], D = [x - W / 2, yt, zb];
  acc.quad(A, B, Cc, D, C.tube, 2, [[0, 0], [W, 0], [W, L], [0, L]]); acc.quad(B, A, D, Cc, C.frame);
  acc.cyl(x, yt + 0.22, zb - 0.05, 0.24, W + 0.1, dir, C.steel, true, 6);
  acc.box(x - W / 2 + 0.05, y1, zb, 0.08, 0.08, yt - y1, dir, C.frame); acc.box(x + W / 2 - 0.05, y1, zb, 0.08, 0.08, yt - y1, dir, C.frame);
}
function greenhouse(acc, x, y1, z, w, d, dir) {   // low film-covered shed with a shallow gable
  acc.box(x, y1, z, w, d, 1.9, dir, C.green);
  const [ux, uz] = dir, vx = -uz, vz = ux, P = (a, b, y) => [x + ux * a + vx * b, y, z + uz * a + vz * b], W = w / 2, D = d / 2, y2 = y1 + 1.9, y3 = y2 + 0.7;
  acc.quad(P(W, -D, y2), P(-W, -D, y2), P(-W, 0, y3), P(W, 0, y3), C.green); acc.quad(P(-W, D, y2), P(W, D, y2), P(W, 0, y3), P(-W, 0, y3), C.green);
}

// grey-tile gable over the oriented box (ridge along the long axis). 硬山: gable walls flush, eaves overhang 0.35 m;
// 悬山: purlins run 0.45 m past the gable walls. Pitch ~27° 【估】 (晋南 single-storey houses: low pitch, 筒瓦/板瓦).
function gable(acc, o, y1, wallCol, xuan, i) {
  const [ux, uz] = o.u, vx = -uz, vz = ux, P = (a, b, y) => [o.cx + ux * a + vx * b, y, o.cz + uz * a + vz * b];
  const hu = o.hu, hv = o.hv, ov = 0.35, ex = xuan ? 0.45 : 0.05, pitch = 0.47 + H(i, 11) * 0.08;
  const rh = Math.min(2.6, hv * pitch), drop = ov * pitch, ye = y1 - drop, yr = y1 + rh, U = hu + ex, sl = Math.hypot(hv + ov, rh + drop);
  // slopes: aRoof kind 1, u = along the ridge (m), v = down the slope (m)
  acc.quad(P(-U, -hv - ov, ye), P(U, -hv - ov, ye), P(U, 0, yr), P(-U, 0, yr), C.tile, 1, [[0, sl], [2 * U, sl], [2 * U, 0], [0, 0]]);
  acc.quad(P(U, hv + ov, ye), P(-U, hv + ov, ye), P(-U, 0, yr), P(U, 0, yr), C.tile, 1, [[2 * U, sl], [0, sl], [0, 0], [2 * U, 0]]);
  // soffit-ish underside thickness at the eaves (dark line) — one thin quad each side
  acc.quad(P(U, -hv - ov, ye - 0.12), P(-U, -hv - ov, ye - 0.12), P(-U, -hv - ov, ye), P(U, -hv - ov, ye), C.ridge);
  acc.quad(P(-U, hv + ov, ye - 0.12), P(U, hv + ov, ye - 0.12), P(U, hv + ov, ye), P(-U, hv + ov, ye), C.ridge);
  // gable walls (wall colour; 硬山 shows the brick gable up to the tiles)
  for (const sa of [-1, 1]) { const a = sa * hu, A = P(a, -hv, y1), B = P(a, hv, y1), T = P(a, 0, yr - 0.05);
    if (sa > 0) acc.tri(A, T, B, wallCol); else acc.tri(B, T, A, wallCol); }
  // ridge (正脊) 0.28 × 0.3 m, slightly raised ends
  acc.box(o.cx, yr - 0.08, o.cz, 2 * U + 0.1, 0.28, 0.32, o.u, C.ridge);
}

// entrance canopy / awning over a road-facing ground-floor edge: thin slab 1.1 m deep at gH - 0.7 m 【估】
export function canopy(acc, a, c, y, sgn, i, k) {
  const L = Math.hypot(c[0] - a[0], c[1] - a[1]); if (L < 3) return;
  const ux = (c[0] - a[0]) / L, uz = (c[1] - a[1]) / L, nx = uz * sgn, nz = -ux * sgn;   // outward normal
  const d = 1.1, t = 0.14, m = 0.3, col = H(i, 50 + k) < 0.25 ? C.canopyRed : C.canopy;
  const A = [a[0] + ux * m, a[1] + uz * m], B = [c[0] - ux * m, c[1] - uz * m];
  const P = (q, o, yy) => [q[0] + nx * o, yy, q[1] + nz * o];
  acc.quad(P(A, 0, y + t), P(B, 0, y + t), P(B, d, y + t), P(A, d, y + t), col);           // top
  acc.quad(P(A, d, y), P(B, d, y), P(B, d, y + t), P(A, d, y + t), col);                   // front lip
  acc.quad(P(B, 0, y), P(A, 0, y), P(A, d, y), P(B, d, y), col.clone().multiplyScalar(0.7)); // underside
}

// roofMat patch: grey-tile courses (kind 1), solar tubes (kind 2), plain kit colour (kind 3: vertex colour × a little of
// the plaster map, without the slab tint); kind 0 = the v0.13 flat slab (plaster map × tint, unchanged).
// Also sets DoubleSide (the kit is built without a winding convention; three flips the normal on back faces).
export function patchRoofMat(mat) {
  const prev = mat.onBeforeCompile;
  mat.onBeforeCompile = (sh, r) => {
    if (prev) prev.call(mat, sh, r);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 aRoof; varying vec3 vRoof; varying vec3 vRoofW; varying vec3 vRoofN;')
      .replace('#include <uv_vertex>', '#include <uv_vertex>\nvRoof = aRoof;')
      .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvRoofW = (modelMatrix * vec4(transformed, 1.0)).xyz; vRoofN = normalize(mat3(modelMatrix) * objectNormal);');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vRoof; varying vec3 vRoofW; varying vec3 vRoofN;')
      .replace('#include <map_fragment>', `#include <map_fragment>
      vec2 rwT = normalize(vec2(-vRoofN.z, vRoofN.x) + 1e-5);
      vec2 rwG = vec2(dot(vRoofW.xz, rwT) / 3.4, vRoofW.y / 3.0);
      vec2 rwFw = fwidth(rwG);
      if (vRoof.x > 0.5) {
        vec2 q = vRoof.yz; float w = fwidth(q.x) + 1e-4;
        if (vRoof.x < 1.5) {   // 筒瓦 / 板瓦 rows: 0.22 m pitch across the slope, course lines every 0.3 m down it
          float f = fract(q.x / 0.22), ridge = smoothstep(0.0, 0.25, f) * smoothstep(1.0, 0.65, f);
          float fade = clamp(1.0 - w / 0.15, 0.0, 1.0);
          float course = 1.0 - 0.18 * (1.0 - smoothstep(0.0, 0.06, fract(q.y / 0.3))) * fade;
          diffuseColor.rgb = vec3(mix(0.86, mix(0.62, 1.12, ridge), fade) * course);
        } else if (vRoof.x > 3.5) {   // city-6: corrugated steel (彩钢瓦) — trapezoid ribs every 0.25 m across u 【估】
          float f = fract(q.x / 0.25), rib = smoothstep(0.0, 0.08, f) * smoothstep(0.42, 0.34, f);
          float fade = clamp(1.0 - w / 0.12, 0.0, 1.0);
          diffuseColor.rgb = mix(vec3(1.0), vec3(mix(0.88, 1.12, rib)), fade) * mix(1.0, clamp(dot(diffuseColor.rgb, vec3(0.3333)) / 0.48, 0.6, 1.4), 0.3);
        } else if (vRoof.x > 2.5) {
          float lum = dot(diffuseColor.rgb, vec3(0.3333)) / 0.48;
          vec3 rc = vec3(mix(1.0, clamp(lum, 0.6, 1.4), 0.3));
          if (abs(vRoofN.y) < 0.45 && vRoofW.y > 4.0) {
            vec2 rf = fract(rwG);
            float rwFade = clamp(1.6 - max(rwFw.x, rwFw.y) * 2.5, 0.0, 1.0);
            float win = step(0.22, rf.x) * step(rf.x, 0.78) * step(0.30, rf.y) * step(rf.y, 0.80);
            float band = step(0.94, rf.y);
            float bh = fract(sin(dot(floor(vRoofW.xz / 18.0), vec2(12.9898, 78.233))) * 43758.5453);
            vec3 wallTint = mix(vec3(0.92, 0.91, 0.89), vec3(1.07, 1.03, 0.97), bh);
            vec3 glassCol = mix(vec3(0.26, 0.34, 0.44), vec3(0.48, 0.62, 0.76), smoothstep(0.30, 0.80, rf.y));
            rc = mix(rc * wallTint, glassCol, win * rwFade * 0.82);
            rc *= 1.0 - band * rwFade * 0.20;
          }
          diffuseColor.rgb = rc;
        } else {               // evacuated tubes: dark glass cylinders 0.06 m, light frame gaps
          float f = fract(q.x / 0.075), g = smoothstep(0.0, 0.18, f) * smoothstep(1.0, 0.82, f);
          float fade = clamp(1.0 - w / 0.05, 0.0, 1.0);
          diffuseColor.rgb = vec3(mix(1.15, mix(1.9, 1.0, g), fade));
        }
      } else {
        vec2 rq = vRoofW.xz / 4.5;
        vec2 rf = abs(fract(rq) - 0.5);
        float rw = max(fwidth(rq.x), fwidth(rq.y)) + 1e-4;
        float rfade = 1.0 - smoothstep(0.08, 0.35, rw);
        float rSeam = smoothstep(0.46, 0.50, max(rf.x, rf.y)) * rfade;
        float rGravel = (fract(sin(dot(floor(vRoofW.xz * 1.8), vec2(12.9898, 78.233))) * 43758.5453) - 0.5) * 0.10 * rfade;
        float rTone = (fract(sin(dot(floor(vRoofW.xz / 9.0), vec2(41.7, 289.3))) * 43758.5453) - 0.5) * 0.12;
        diffuseColor.rgb *= (1.0 + rTone + rGravel) * (1.0 - 0.16 * rSeam);
      }`);
  };
  appendShaderKey(mat, 'roof-r13', THREE.Material);
  mat.side = THREE.DoubleSide; mat.needsUpdate = true; return mat;
}
