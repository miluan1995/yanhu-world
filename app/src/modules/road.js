import * as THREE from 'three';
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

// ---------- M1 road-1 (default on, ?rd2=0 off): asphalt albedo / contrast / aggregate (nature-audit-1 round 4) ----------
// Evidence (research/nature-refs/ENV.md §3): aged asphalt solar albedo ≈ 0.12 mean, ≤ 0.16 (LBNL); 跨湖大道 resurfaced Aug 2022
// with 50 mm modified basalt AC (dark aggregate) → linear albedo 0.08–0.12 【估】. The photo texture (Poly Haven asphalt_02,
// CC0) × 0x8a8a88 gave ≈ 0.028 linear (fresh-AC dark) with its cracks and ±26 % tone baked into the colour. rd2: albedo is
// procedural (flat base × low-contrast macro / aggregate terms), the photo's colour and roughness maps are dropped (cracks
// live in both), its normal map is kept at reduced strength; a 4 cm aggregate micro-normal fades by pixel footprint and the
// faded slope variance is added to roughness (no sub-pixel shimmer). Roughness dry 0.9, polished wheel paths −0.14 【估】.
const RQ = new URLSearchParams(location.search);
// retry (IMPOSSIBLE #41, on the ex2 main d8dd8d5): albedo .09 → .06 — offline sim (ex2 P1 curve exact, road delta GPU GB1−GA1 scaled
// L ∝ a^.82) passes all 7 drone stills up to a ≈ .07 (.09: causeway +.0035 / platform +.0025 over +.002); .06 keeps ≥ .001 margin.
export const RD2 = RQ.get('rd2') !== '0' ? {
  albedo: +(RQ.get('rd2a') ?? 0.06),     // linear, never > 0.16 (loops 1–2 .09)
  macro: +(RQ.get('rd2m') ?? 0.04),      // ± macro patching / binder tone (was ± 0.07)
  agg: +(RQ.get('rd2g') ?? 0.10),        // ± aggregate grain tone, faded by footprint (was ± 0.084; loop 1 had .05 → eye-level Lsd 4.4 vs photo 12.5)
  detail: +(RQ.get('rd2d') ?? 0.4),      // loop 2: share of the photo colour map's deviation kept (1 = photo ±26 % with cracks, 0 = flat; loop 1 = 0)
  bump: +(RQ.get('rd2b') ?? 0.18),       // aggregate micro-normal slope amplitude
  nrm: +(RQ.get('rd2n') ?? 0.4),         // photo normal-map strength (was 1)
  rough: +(RQ.get('rd2r') ?? 0.9), polish: 0.14,
} : null;
// apply the material-level part (maps / base colour / roughness / normal strength); returns the RD2 table or null
// detail: keep the photo colour map for the asphalt that has the rd2 shader block (rd2DetailGLSL pulls its deviation back to
// RD2.detail around the flat albedo; the photo map's linear mean is 0.110, so colour = albedo / 0.110 keeps the mean on target)
export function rd2Material(mat, { tint = [1, 1, 0.985], detail = false } = {}) {
  if (!RD2) return null;
  const a = Math.min(RD2.albedo, 0.16), k = detail && mat.map && RD2.detail > 0 ? 1 / 0.110 : 1;
  if (k === 1) mat.map = null;
  mat.roughnessMap = null; mat.roughness = RD2.rough;
  mat.color.setRGB(a * k * tint[0], a * k * tint[1], a * k * tint[2], THREE.LinearSRGBColorSpace);
  mat.userData.rd2Flat = [a * tint[0], a * tint[1], a * tint[2]]; mat.userData.rd2Detail = k !== 1;
  mat.normalScale.set(RD2.nrm, RD2.nrm); mat.needsUpdate = true;
  return RD2;
}
// GLSL helpers (needs rdH / rdN hash + value noise in scope): aggregate grain + micro-normal + roughness variance.
// P = world xz (m), fp = pixel footprint (m). Call rd2AggGLSL() inside map_fragment after diffuseColor is set.
export function rd2AggGLSL(P = 'P', fp = 'max(wo, ws)') {
  const f = (v) => (+v).toFixed(4);
  return `
            float rdFa = 1.0 - smoothstep(0.02, 0.08, ${fp});           // 4 cm grain resolved?
            diffuseColor.rgb *= 1.0 + ${f(RD2.agg)} * (2.0 * rdH(floor(${P} * 25.0)) - 1.0) * rdFa;
            { vec2 q = ${P} * 25.0; float e = 0.5; float n0 = rdN(q), nx = rdN(q + vec2(e, 0.0)), nz = rdN(q + vec2(0.0, e));
              vRdAgg = vec3(nx - n0, 0.0, nz - n0) / e * ${f(RD2.bump)} * rdFa; vRdVar = (1.0 - rdFa) * ${f(RD2.bump * RD2.bump * 0.5)}; }`;
}
// loop 2: photo colour deviation scaled to RD2.detail around the flat albedo (call first, right after map_fragment)
export function rd2DetailGLSL(mat) {
  if (!RD2 || !mat.userData.rd2Detail) return '';
  const [r, g, b] = mat.userData.rd2Flat.map((v) => v.toFixed(4));
  return `\n            diffuseColor.rgb = mix(vec3(${r}, ${g}, ${b}), diffuseColor.rgb, ${RD2.detail.toFixed(3)});   // road-1 loop 2: photo detail at reduced contrast`;
}
// declarations (fragment header) and the normal / roughness patches
export const rd2HeadGLSL = 'vec3 vRdAgg = vec3(0.0); float vRdVar = 0.0;';
export const rd2NormalGLSL = 'normal = normalize(normal - mat3(viewMatrix) * vRdAgg);';
