// street-tex-3 ST3 (?st=3, default off; includes ?st=1): GB 51038-2015 road markings as geometry, one merged mesh, no texture.
//  lane line (白虚线): design speed < 60 km/h → 10 cm wide, 2 m line / 4 m gap; ≥ 60 km/h → 15 cm, 6 m / 9 m.
//  design speed by roads.json class 【估】: trunk 60, primary 50, secondary 40, tertiary 30 (CJJ 37 主干 40–60 / 次干 30–50 / 支路 20–40).
//  中心线 黄双实线 2 × 15 cm, 20 cm gap (two-way). 导向车道线 (lane line solid) over the 30 m before the stop line.
//  人行横道 (斑马线): bars 45 cm wide / 60 cm gap, 4 m along the road (≥ 3 m), across the carriageway.
//  停止线: 40 cm wide, 2 m behind the crosswalk (GB 1–3 m), approach half only. 直行导向箭头: 4.5 m, 3 m behind the stop line.
//  paint: linear albedo 0.40 × dirt 0.85–1.0 → 0.34–0.40; wear = world-space value noise eating alpha (no texture, one draw).
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { LAMPN } from './modules/lightpool.js';

const MK = ['primary', 'secondary', 'trunk', 'tertiary'];
export const ST3_SPEED = { trunk: 60, primary: 50, secondary: 40, tertiary: 30 };   // km/h 【估】
const WHITE = [0.40, 0.40, 0.395], YELLOW = [0.42, 0.29, 0.035];

function cum(p) { const c = [0]; for (let i = 1; i < p.length; i++) c.push(c[i - 1] + Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1])); return c; }
function at(p, c, s) {   // point + unit tangent at arclength s
  let i = 1; while (i < p.length - 1 && c[i] < s) i++;
  const [ax, az] = p[i - 1], [bx, bz] = p[i], L = c[i] - c[i - 1] || 1, t = Math.max(0, Math.min(1, (s - c[i - 1]) / L));
  return [ax + (bx - ax) * t, az + (bz - az) * t, (bx - ax) / L, (bz - az) / L];
}
function segX(a, b, c, d) {   // proper segment intersection → [ta, tb] or null
  const rx = b[0] - a[0], rz = b[1] - a[1], sx = d[0] - c[0], sz = d[1] - c[1], den = rx * sz - rz * sx;
  if (Math.abs(den) < 1e-9) return null;
  const qx = c[0] - a[0], qz = c[1] - a[1], t = (qx * sz - qz * sx) / den, u = (qx * rz - qz * rx) / den;
  return t >= 0 && t <= 1 && u >= 0 && u <= 1 ? [t, u] : null;
}
function proj(p, c, x, z) {   // nearest arclength + distance + tangent on polyline
  let best = [1e9, 0, 0, 0];
  for (let i = 1; i < p.length; i++) {
    const [ax, az] = p[i - 1], [bx, bz] = p[i], dx = bx - ax, dz = bz - az, L2 = dx * dx + dz * dz || 1;
    const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / L2)), d = Math.hypot(ax + t * dx - x, az + t * dz - z);
    if (d < best[0]) { const L = Math.sqrt(L2); best = [d, c[i - 1] + t * L, dx / L, dz / L]; }
  }
  return best;
}

// junctions per road: list of { s, hwO (other carriageway half width), sin } clustered within 25 m → spans [s0, s1, hwO]
function junctions(R) {
  const J = R.map(() => []);
  for (let a = 0; a < R.length; a++) for (let b = a + 1; b < R.length; b++) {
    const A = R[a], B = R[b];
    const push = (sa, sb, ta, tb) => {
      const sin = Math.abs(ta[0] * tb[1] - ta[1] * tb[0]); if (sin < 0.5) return;   // < 30°: continuation / merge, not a crossing
      J[a].push({ s: sa, hwO: B.hw, sin }); J[b].push({ s: sb, hwO: A.hw, sin });
    };
    for (let i = 1; i < A.p.length; i++) for (let k = 1; k < B.p.length; k++) {
      const r = segX(A.p[i - 1], A.p[i], B.p[k - 1], B.p[k]); if (!r) continue;
      const la = A.c[i] - A.c[i - 1], lb = B.c[k] - B.c[k - 1];
      push(A.c[i - 1] + r[0] * la, B.c[k - 1] + r[1] * lb, [(A.p[i][0] - A.p[i - 1][0]) / la, (A.p[i][1] - A.p[i - 1][1]) / la], [(B.p[k][0] - B.p[k - 1][0]) / lb, (B.p[k][1] - B.p[k - 1][1]) / lb]);
    }
    for (const [X, Y, xa] of [[A, B, true], [B, A, false]]) for (const e of [0, X.p.length - 1]) {   // T: endpoint of X on Y
      const [x, z] = X.p[e], [d, sy, ty0, ty1] = proj(Y.p, Y.c, x, z); if (d > 3 || sy < 1 || sy > Y.L - 1) continue;
      const q = X.p[e === 0 ? 1 : e - 1], l = Math.hypot(q[0] - x, q[1] - z) || 1, tx = [(q[0] - x) / l, (q[1] - z) / l], sx = e === 0 ? 0 : X.L;
      if (xa) push(sx, sy, tx, [ty0, ty1]); else push(sy, sx, [ty0, ty1], tx);
    }
  }
  return J.map(list => {
    list.sort((u, v) => u.s - v.s); const out = [];
    for (const j of list) { const h = j.hwO / j.sin; const o = out[out.length - 1]; if (o && j.s - o[1] < 25) { o[1] = j.s; o[2] = Math.max(o[2], h); o[3] = Math.min(o[3], h); } else out.push([j.s, j.s, h, h]); }
    return out.map(([s0, s1, h]) => [s0, s1, Math.min(h, 16)]);
  });
}

const HONGQI_EAST_SEAM_WAYS = new Set(['way/1178733946', 'way/357208506']);

export function buildMarkings(scene, roads, heightAt, hwOf) {
  const R = [];
  for (const r of roads) if (MK.includes(r.c) && r.p && r.p.length > 1) { const c = cum(r.p); R.push({ r, p: r.p, c, L: c[c.length - 1], hw: hwOf(r) }); }
  const JS = junctions(R), pos = [], col = [], idx = [];
  // plaza stubs: a short marking way (L < its width) with no crossing of its own whose ends both join other marking ways —
  // OSM's junction flare (e.g. 中银南路 44 m × 26 m piece between the 16 m and 30 m ways at 禹都东街). No markings on it;
  // its carriageway counts as junction surface for everyone else.
  const near = (P, Q) => Math.hypot(P[0] - Q[0], P[1] - Q[1]) < 1;
  const joins = (q, e) => R.some((o, k) => k !== q && (near(o.p[0], e) || near(o.p[o.p.length - 1], e)));
  const stub = R.map((X, q) => X.L < 2 * X.hw && !JS[q].length && joins(q, X.p[0]) && joins(q, X.p[X.p.length - 1]));
  R.forEach((X, q) => { X.stub = stub[q]; });
  const cont = (X, Y) => {   // Y continues X end-to-end at < 30° (same road split into ways)
    for (const e of [0, X.p.length - 1]) for (const f of [0, Y.p.length - 1]) if (near(X.p[e], Y.p[f])) {
      const a = X.p[e === 0 ? 1 : e - 1], b = Y.p[f === 0 ? 1 : f - 1], ux = X.p[e][0] - a[0], uz = X.p[e][1] - a[1], vx = b[0] - Y.p[f][0], vz = b[1] - Y.p[f][1];
      if (Math.abs(ux * vz - uz * vx) / ((Math.hypot(ux, uz) * Math.hypot(vx, vz)) || 1) < 0.5) return true; }
    return false;
  };
  const inside = (Y, x, z, pad, tx = 0, tz = 0) => {   // point on Y's carriageway (segment rectangles, no end caps); with a tangent (tx, tz):
    for (let i = 1; i < Y.p.length; i++) {             // only Y segments crossing it at ≥ 30° count (a parallel partner carriageway is not a crossing)
      const [ax, az] = Y.p[i - 1], [bx, bz] = Y.p[i], dx = bx - ax, dz = bz - az, L2 = dx * dx + dz * dz || 1, t = ((x - ax) * dx + (z - az) * dz) / L2;
      if (t < 0 || t > 1) continue; if ((tx || tz) && Math.abs(tx * dz - tz * dx) / Math.sqrt(L2) < 0.5) continue; if (Math.hypot(ax + t * dx - x, az + t * dz - z) < Y.hw + pad) return true;
    }
    return false;
  };
  let lift = 0, clampCenter = false;
  const vtx = (x, z, k, refY = -Infinity) => { const h = heightAt(x, z); pos.push(x, (clampCenter && Number.isFinite(refY) ? Math.max(h, refY) : h) + lift, z); col.push(...k); };
  const quad = (P, k, refY = -Infinity) => { const b = pos.length / 3; for (const [x, z] of P) vtx(x, z, k, refY); idx.push(b, b + 1, b + 2, b, b + 2, b + 3); };
  // longitudinal line between arclengths s0..s1 at lateral offset o (+ = right of p order), width w; vertices every ≤ 2 m
  const line = (R1, s0, s1, o, w, k) => {
    if (s1 - s0 < 0.05) return; const n = Math.max(1, Math.ceil((s1 - s0) / 2)), b = pos.length / 3;
    for (let i = 0; i <= n; i++) { const [x, z, tx, tz] = at(R1.p, R1.c, s0 + (s1 - s0) * i / n); const refY = clampCenter ? heightAt(x, z) : -Infinity; for (const oo of [o - w / 2, o + w / 2]) vtx(x - tz * oo, z + tx * oo, k, refY); }
    for (let i = 0; i < n; i++) { const q = b + i * 2; idx.push(q, q + 1, q + 2, q + 1, q + 3, q + 2); }
  };
  // rectangle in the local frame at arclength s: along a0..a1 (+ = p order), lateral l0..l1
  const rect = (R1, s, a0, a1, l0, l1, k) => { const [x, z, tx, tz] = at(R1.p, R1.c, s); const refY = clampCenter ? heightAt(x, z) : -Infinity; const P = (a, l) => [x + tx * a - tz * l, z + tz * a + tx * l]; quad([P(a0, l0), P(a1, l0), P(a1, l1), P(a0, l1)], k, refY); };
  const stat = { roads: R.length, junctions: 0, zebra: 0, stop: 0, arrow: 0, turnArrow: 0, diamond: 0, edgeLine: 0 };
  for (let q = 0; q < R.length; q++) {
    const R1 = R[q], r = R1.r, hw = R1.hw, fast = (ST3_SPEED[r.c] ?? 40) >= 60, lw = fast ? 0.15 : 0.10, dl = fast ? 6 : 2, dg = fast ? 9 : 4;
    const isBinhuWestCrest = r.id === 'way/483338291';
    const isYuduWestCrest = r.id === 'way/804016833';
    clampCenter = isBinhuWestCrest || isYuduWestCrest;
    const isHongqiEastSeam = HONGQI_EAST_SEAM_WAYS.has(r.id);
    if (isHongqiEastSeam) clampCenter = true;
    const extraLift = isBinhuWestCrest ? 0.148 : (isHongqiEastSeam ? 0.094 : (isYuduWestCrest ? 0.042 : 0));
    lift = 0.04 + r.w / 1000 + 0.014 + extraLift;
    if (stub[q]) { stat.stubs = (stat.stubs || 0) + 1; continue; }
    const OCC = R.filter((Y, k) => k !== q && !(cont(R1, Y) && !stub[k]));   // surfaces a crossing band may not lie on (continuations of the same road excluded, flare stubs kept)
    const occ = (s, l0, l1) => { const [x, z, tx, tz] = at(R1.p, R1.c, s); for (let l = l0; l <= l1 + 1e-6; l += Math.max(0.5, (l1 - l0) / 8)) { const px = x - tz * l, pz = z + tx * l; if (OCC.some(Y => inside(Y, px, pz, 0.3, Y.stub ? 0 : tx, Y.stub ? 0 : tz))) return true; } return false; };
    // per-end layout: inner (intersection box + crosswalk + stop line) and solid guide zone
    const spans = JS[q]; stat.junctions += spans.length;
    const cut = [], solid = [];   // [a, b] arclength intervals
    for (const [sA, sB, hO] of spans) for (const dir of [-1, 1]) {   // dir = side of the junction the approach lies on
      const sj = dir > 0 ? sB : sA, room = dir > 0 ? R1.L - sj : sj;
      // crosswalk must start clear of every other carriageway (wide flare / skew): march out from hO + 1 m in 0.5 m steps, ≤ 40 m
      let d0 = hO + 1.0; while (d0 < 40 && d0 < room && [0, 2, 4].some(a => occ(sj + dir * (d0 + a), -hw + 0.3, hw - 0.3))) d0 += 0.5;
      if (dir > 0) cut.push([sA, sB]);
      if (room < d0 + 8) { cut.push(dir > 0 ? [sj, R1.L] : [0, sj]); continue; }
      const sp = (d) => sj + dir * d, ins = (a, b) => [Math.min(sp(a), sp(b)), Math.max(sp(a), sp(b))];
      cut.push(ins(0, d0 + 4 + 2.4));
      // zebra: bars 0.45 wide (lateral) every 1.05 m, 4 m along, across the carriageway
      const sc = sp(d0 + 2); for (let l = -hw + 0.3; l + 0.45 <= hw - 0.3 + 1e-6; l += 1.05) rect(R1, sc, -2, 2, l, l + 0.45, WHITE); stat.zebra++;
      // approach lanes: traffic heading toward the junction. along +p order when dir < 0 (junction ahead at larger s)…
      const toJ = -dir;   // travel direction in p-order sign
      if (r.oneway && toJ < 0) continue;   // one-way leaving the junction: no stop line / arrows on this end
      const [l0, l1] = r.oneway ? [-hw, hw] : (toJ > 0 ? [0.3, hw] : [-hw, -0.3]);   // right-hand traffic: lateral + = right of p order
      const ss = sp(d0 + 4 + 2 + 0.2); rect(R1, ss, -0.2, 0.2, l0, l1, WHITE); stat.stop++;
      solid.push([...ins(d0 + 6.4, d0 + 6.4 + 30), r.oneway ? 0 : Math.sign(toJ)]);   // 导向实线 only on the approach half (lateral sign = toJ on two-way)
      if (room < d0 + 6.4 + 3 + 4.5 + 2) continue;
      const n = Math.max(1, Math.round((l1 - l0) / 3.5)), lane = (l1 - l0) / n, sa = sp(d0 + 6.4 + 3);   // arrow tip, 3 m behind the stop line
      for (let i = 0; i < n; i++) {   // GB 5768.3 4.5 m导向箭头：多车道外侧增加直左/直右复合箭头
        const lc = l0 + lane * (i + 0.5), [x, z, tx0, tz0] = at(R1.p, R1.c, sa), tx = tx0 * toJ, tz = tz0 * toJ;   // tip points toward the junction
        const refY = clampCenter ? heightAt(x, z) : -Infinity;
        const P = (a, l) => [x + tx * a - tz * l * toJ, z + tz * a + tx * l * toJ];
        const L0 = lc - 0.085, L1 = lc + 0.085;
        quad([P(-4.5, L0), P(-1.5, L0), P(-1.5, L1), P(-4.5, L1)], WHITE, refY);
        const b = pos.length / 3; for (const [a, l] of [[-1.5, lc - 0.28], [0, lc], [-1.5, lc + 0.28]]) { const [px, pz] = P(a, l); vtx(px, pz, WHITE, refY); } idx.push(b, b + 1, b + 2);
        // Compound left/right turn branch (lateral dir: -1 = left of travel, +1 = right of travel)
        const leftTurn = n >= 2 && (toJ > 0 ? i === 0 : i === n - 1);
        const rightTurn = n >= 2 && (toJ > 0 ? i === n - 1 : i === 0);
        if (leftTurn || rightTurn) {
          const td = leftTurn ? -1 : 1;
          const bL0 = lc + td * 0.08, bL1 = lc + td * 0.85;
          quad([P(-3.1, bL0), P(-2.78, bL0), P(-2.78, bL1), P(-3.1, bL1)], WHITE, refY);
          const tb = pos.length / 3;
          for (const [a, l] of [[-3.38, bL1], [-2.50, bL1], [-2.94, lc + td * 1.48]]) {
            const [px, pz] = P(a, l); vtx(px, pz, WHITE, refY);
          }
          idx.push(tb, tb + 1, tb + 2);
          stat.turnArrow++;
        }
        stat.arrow++;
      }
      // Crosswalk-ahead warning diamond (GB 5768 图 16): 3.0 m × 1.5 m hollow white diamond 22 m behind stop line
      if (room >= d0 + 6.4 + 26) {
        const sdia = sp(d0 + 6.4 + 22);
        const [dx, dz, dtx0, dtz0] = at(R1.p, R1.c, sdia), dtx = dtx0 * toJ, dtz = dtz0 * toJ;
        const dRefY = clampCenter ? heightAt(dx, dz) : -Infinity;
        const PD = (a, l) => [dx + dtx * a - dtz * l * toJ, dz + dtz * a + dtx * l * toJ];
        for (let i = 0; i < n; i++) {
          const lc = l0 + lane * (i + 0.5);
          const edges = [
            [PD(1.5, lc), PD(0, lc - 0.75), PD(0, lc - 0.54), PD(1.12, lc)],
            [PD(1.5, lc), PD(1.12, lc), PD(0, lc + 0.54), PD(0, lc + 0.75)],
            [PD(-1.5, lc), PD(0, lc + 0.75), PD(0, lc + 0.54), PD(-1.12, lc)],
            [PD(-1.5, lc), PD(-1.12, lc), PD(0, lc - 0.54), PD(0, lc - 0.75)],
          ];
          for (const qPts of edges) quad(qPts, WHITE, dRefY);
          stat.diamond++;
        }
      }
    }
    // longitudinal: free intervals = [0, L] minus cuts; dashed outside solid zones
    for (let k = 0; k < R.length; k++) if (stub[k]) {   // no lane lines across a flare stub's surface
      let a = -1; for (let s = 0; s <= R1.L + 0.5; s += 0.5) { const [x, z] = at(R1.p, R1.c, Math.min(s, R1.L)), o = inside(R[k], x, z, 0.5) && s <= R1.L;
        if (o && a < 0) a = s; if (!o && a >= 0) { cut.push([Math.max(0, a - 0.5), s]); a = -1; } } }
    const free = []; { cut.sort((u, v) => u[0] - v[0]); let s = 0; for (const [a, b] of cut) { if (a > s) free.push([s, Math.min(a, R1.L)]); s = Math.max(s, b); } if (s < R1.L) free.push([s, R1.L]); }
    let side = 0; const inSolid = (s) => solid.some(([a, b, sd]) => s >= a && s <= b && (sd === 0 || sd === side));
    const dashed = (a, b, o) => { side = Math.sign(o); for (let s = a; s < b; ) {
      if (inSolid(s)) { let e = s; while (e < b && inSolid(e)) e += 0.5; line(R1, s, Math.min(e, b), o, lw, WHITE); s = e; continue; }
      const e = Math.min(s + dl, b); let k = s; while (k < e && !inSolid(k)) k += 0.5; line(R1, s, Math.min(k, e), o, lw, WHITE); s = Math.min(k, e) + (k < e ? 0 : dg);
    } };
    const lanesOf = (w) => Math.max(1, Math.round(w / 3.5));
    for (const [a, b] of free) {
      if (hw >= 5.0 && b - a > 4) {
        line(R1, a, b, -(hw - 0.35), 0.12, WHITE);
        line(R1, a, b, hw - 0.35, 0.12, WHITE);
        stat.edgeLine += 2;
      }
      if (r.oneway) { const n = lanesOf(2 * hw); for (let i = 1; i < n; i++) dashed(a, b, -hw + 2 * hw * i / n); }
      else {
        line(R1, a, b, -0.175, 0.15, YELLOW); line(R1, a, b, 0.175, 0.15, YELLOW);
        const n = lanesOf(hw); for (let i = 1; i < n; i++) for (const sd of [1, -1]) dashed(a, b, sd * hw * i / n);
      }
    }
  }
  if (!idx.length) return stat;
  for (let t = 0; t < idx.length; t += 3) {   // every triangle up-facing (CCW from above): DoubleSide shading flips back faces' normals → rects/shafts drawn the other way round came out dark grey
    const [i0, i1, i2] = [idx[t] * 3, idx[t + 1] * 3, idx[t + 2] * 3], ax = pos[i1] - pos[i0], az = pos[i1 + 2] - pos[i0 + 2], bx = pos[i2] - pos[i0], bz = pos[i2 + 2] - pos[i0 + 2];
    if (az * bx - ax * bz < 0) { const k = idx[t + 1]; idx[t + 1] = idx[t + 2]; idx[t + 2] = k; }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx); g.computeVertexNormals();
  for (let i = 0, nn = g.attributes.normal; i < nn.count; i++) if (nn.getY(i) < 0) nn.setXYZ(i, -nn.getX(i), -nn.getY(i), -nn.getZ(i));   // arrow heads wound either way
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, transparent: true, depthWrite: false, roughness: 0.55, side: THREE.DoubleSide });
  m.polygonOffset = true; m.polygonOffsetFactor = -4; m.polygonOffsetUnits = -4;
  m.onBeforeCompile = (s) => {
    s.uniforms.uMkLampN = LAMPN;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vMkW;').replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvMkW = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
uniform float uMkLampN;
varying vec3 vMkW;
float mkH(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float mkN(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mkH(i), mkH(i + vec2(1, 0)), f.x), mix(mkH(i + vec2(0, 1)), mkH(i + vec2(1, 1)), f.x), f.y); }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
{ vec2 w = vMkW.xz;
  float dirt = mkN(w / 3.1) * 0.6 + mkN(w / 0.7) * 0.4;                 // 0..1
  diffuseColor.rgb *= 0.85 + 0.15 * dirt;                              // linear .40 → .34–.40
  float wear = mkN(w / 0.23) * 0.45 + mkN(w / 1.3) * 0.55;               // grain + patches
  diffuseColor.a *= 1.0 - 0.75 * smoothstep(0.58, 0.82, wear); }`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
      if (uMkLampN > 0.0) totalEmissiveRadiance += diffuseColor.rgb * (0.45 * uMkLampN);`);
  };
  m.customProgramCacheKey = () => 'st3-markings';
  const mesh = new THREE.Mesh(mergeGeometries([g]), m); mesh.receiveShadow = true; mesh.renderOrder = 3; mesh.name = 'st3-markings'; scene.add(mesh);
  stat.tris = idx.length / 3; return stat;
}
