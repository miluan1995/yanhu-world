// M1 road module (module kit, user 12-05 13:21): road-edge pieces shared by every street — kerb stone detail and its joint
// pattern, run along the kerb's own station coordinate (ribbon() writes uv.y = metres along the centre line), so joints stay
// square to the kerb on any curve instead of following world x+z. Own code, MIT like the repo.
// Lookdev: ?lookdev=road (fixed close-up camera, review shot lookdev_road_noon).
// Kerb defaults = 盐湖大道 granite kerb 【估 1 m stones】; road markings live in saltlake.js's analytic marking shader (detail-1)
// and move here when the city streets adopt them.
export const M1 = {
  kerb: { color: 0xc9c6bf, roughness: 0.8, joint: 1.0, jointDark: 0.35 },
};
// GLSL: joint mask (0..1) for a kerb at along-coordinate `a` (metres) with filter width `fw`; length L metres.
export function kerbJointGLSL(a = 'vWdA', L = M1.kerb.joint) {
  return `abs( fract( ${a} / ${L.toFixed(3)} ) - 0.5 )`;
}

// ---------- M1 r1 (module-m3b): pictogram markings per GB 5768.3-2009 ----------
// Lane arrows = 图 46 线 37 (urban, design speed 40–60 km/h, 4.5 m system): straight arrow 4.50 m long, head 1.80 m long ×
// 0.69 m wide (0.23 shaft + 0.23 each side), shaft 0.23 m; straight-or-left adds a 45° branch from the shaft with its own head
// (branch reaches ≈1.8 m sideways 【估 from the drawing】). Crosswalk-ahead diamond = 图 16 线 14: 3.0 m long × 1.5 m wide outline,
// line 0.20 m (first group 30–50 m before the crossing, second 10–20 m further — here placed where the photo shows them).
// Coordinates: station s (m along the road centre line, increasing southward on 盐湖大道), offset o (m, east < 0).
// An arrow points along −s (northbound, east half) when dir = −1; its tip sits at station `s`.
// Kinds: 'S' straight, 'SL' straight or left. Each entry has a stable id (phase-2 addressability, like the furniture kit).
export const M1MARKS = {
  arrow: { len: 4.5, head: 1.8, headW: 0.69, shaft: 0.23, branchX: 1.8 },
  diamond: { len: 3.0, wid: 1.5, line: 0.2 },
};
// GLSL helpers; call once inside the road material's fragment header. Every function returns paint coverage 0..1, box-filtered
// by w (the pixel footprint in metres) so they stay crisp at eye level and average out far away.
export function marksGLSL() {
  const A = M1MARKS.arrow, D = M1MARKS.diamond, f = (v) => (+v).toFixed(4);
  return `
  float m1cov(float d, float w) { return clamp(0.5 - d / max(w, 1e-4), 0.0, 1.0); }   // d = signed distance (m), < 0 inside
  // straight arrow: a = metres back from the tip (0 … len), x = metres across (left of travel = +x)
  float m1ArrowS(float a, float x, float w) {
    float hd = max(abs(x) - ${f(A.headW / 2)} * a / ${f(A.head)}, max(-a, a - ${f(A.head)})) * 0.92;
    float sh = max(abs(x) - ${f(A.shaft / 2)}, max(${f(A.head)} - a, a - ${f(A.len)}));
    return m1cov(min(hd, sh), w);
  }
  // straight-or-left: the straight arrow + a 45° branch leaving the shaft at a ≈ 3.0 m, ending in a head pointing left (+x)
  float m1ArrowSL(float a, float x, float w) {
    float c = m1ArrowS(a, x, w);
    vec2 p = vec2(x, a), q0 = vec2(0.0, 3.0), q1 = vec2(${f(A.branchX - 0.55)}, 3.0 - ${f(A.branchX - 0.55)});
    vec2 pq = p - q0, d = q1 - q0; float t = clamp(dot(pq, d) / dot(d, d), 0.0, 1.0);
    float br = length(pq - d * t) - ${f(A.shaft / 2)};
    // head: triangle pointing +x, tip at x = branchX, base 0.55 m back, ±0.45 m along a
    vec2 h = p - vec2(${f(A.branchX)}, q1.y); float hd = max(abs(h.y) - 0.45 * (-h.x) / 0.55, max(h.x, -h.x - 0.55)) * 0.77;
    return max(c, m1cov(min(br, hd), w));
  }
  // crosswalk-ahead diamond outline centred at (0,0): a along, x across
  float m1Diamond(float a, float x, float w) {
    float m = abs(a) / ${f(D.len / 2)} + abs(x) / ${f(D.wid / 2)};
    float e = (1.0 - m) * ${f((D.len / 2) * (D.wid / 2) / Math.hypot(D.len / 2, D.wid / 2))};   // ≈ perpendicular distance to the edge, > 0 inside
    return m1cov(abs(e - ${f(D.line / 2)}) - ${f(D.line / 2)}, w);
  }`;
}
// GLSL statement block adding the placed marks to coverage variable `wht`, from station `s`, offset `o`, footprint `w`.
export function marksPlaceGLSL(list, s = 's', o = 'o', w = 'wm') {
  const f = (v) => (+v).toFixed(3);
  return list.map((m) => m.kind === 'D'
    ? `wht = max(wht, m1Diamond(${s} - (${f(m.s)}), ${o} - (${f(m.o)}), ${w}));   // ${m.id}`
    : `wht = max(wht, m1Arrow${m.kind}((${s} - (${f(m.s)})) * (${f(-m.dir)}), (${o} - (${f(m.o)})) * (${f(-m.dir)}), ${w}));   // ${m.id}`).join('\n            ') + '\n';   // trailing newline: the // id comments must not swallow a following brace
}
