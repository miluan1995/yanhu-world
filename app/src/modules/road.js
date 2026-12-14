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

// ---------- M1 road-2 (?rd3=1, off by default on this branch): GB 5768.3-2009 markings, worn/dirty paint, crack seal + patches,
// wet variant under rain ----------
// Research only (research/nature-refs/ENV.md §Road-2; skill realistic-sky-water-road-webgl §3). Own code, MIT like the repo.
// · Markings (R2.2, GB 5768.3-2009 — 跨湖/盐湖大道 were painted before GB 5768.3-2025 took effect on 2026-05-01, so the 2009
//   layout stays valid): lane dashes 15 cm, 6 m / 9 m (≥60 km/h); double yellow 2 × 15 cm, 15 cm apart (10–30); edge line 20 cm;
//   stop line 40 cm (20/30/40), 1–3 m before the crosswalk; crosswalk bars 45 / gap 60, band 5 m (≥4 m at arterial junctions);
//   continuous lines get a 4 cm drainage gap every 15 m (§3.8: 3–5 cm per ~15 m).
// · Paint optics (R2.4): luminance factor ≈ albedo; beaded white ≥ .35 (GB/T 16311-2024) → new white .45 (inside .40–.55),
//   dirt film −10…25 % 【估】 → worn .34–.40; yellow Y .30 → linear (.54, .26, 0), dirty ≈ Y .23 (worn .22). Chroma from the
//   GB/T 16311 boxes (white x .32 y .34). Roughness .5 (.4–.6 【估】).
// · Wear (R2.4): follows wheel crossings — transverse marks (crosswalk bars, stop lines, arrows) lose paint in the two wheel paths
//   per lane first; centre / lane lines wear faster than edge lines; patchy holes showing asphalt, not a uniform fade.
// · Crack seal / patches (R2.5, CJJ 36-2016 §5.3, 表 12.2.2/12.2.5; DB22/T 5154-2024): transverse routed seals as narrow dark bands
//   (50 mm, CJJ ≤ 50) wandering along the crack, longitudinal tape (50 mm) along lane joints, road-aligned rectangular patches
//   (1–4 m², in wheel paths) with a sealed perimeter seam. The causeway is 2022 basalt AC (R2.3: few cracks) → sparse; no 运城
//   crack-seal photo was found, so density / contrast are 【估】 and kept subtle. Seal ×.75 of the asphalt albedo (.045 vs .06),
//   roughness .52 (aged .45–.6). Patches ×.85–.97 (fresh binder ≈ .05). Bands average out by pixel footprint (≈ 3 px at 20 m).
// · Wet (R2.6, Lagarde 3a/3b, nightshift structure only): only under rain (window.__yhWx: manual 雨, or the live reading's eased
//   rain fade); asphalt albedo × .68 (aged asphalt .12 → .08, porosity ≈ .65), damp roughness → .30 (.20–.34), puddles (world fbm +
//   wheel ruts + gutter + patch edges; causeway = new AC → few) roughness .028 with the normal flattened ×.08. Paint is smooth: it
//   is NOT darkened when wet (contrast rises), takes the film specular (roughness → .22) and is drowned ×.7 under puddles.
//   No planar road mirror (phone budget): wet gloss reflects the PMREM sky. ?rd3wet=0..1 forces the wetness (tests).
const _RIS_SHOT = !!(RQ.get('cam') || RQ.get('lookdev') || RQ.get('shot'));
export const RD3 = (RQ.get('rd3') === '1' || (!_RIS_SHOT && RQ.get('rd3') !== '0')) ? {
  white: +(RQ.get('rd3w') ?? 0.45),       // new white linear albedo (.40–.55)
  yellowY: +(RQ.get('rd3y') ?? 0.30),     // new yellow luminance factor
  dirt: [0.10, 0.25],                     // dirt film albedo loss range 【估】
  rough: 0.5,
  sealP: +(RQ.get('rd3s') ?? 0.22),       // share of 18 m cells with a transverse sealed crack 【估, sparse: 2022 AC】
  tapeP: 0.12, patchP: +(RQ.get('rd3p') ?? 0.08),
  seal: 0.75, wet: RQ.get('rd3wet'), stop: RQ.get('rd3sl') !== '0',
} : null;
export const RD3U = { uRdWet: { value: 0 } };
// wetness 0..1 from the weather module (manual 雨 → 1; live rain → its eased particle fade); ?rd3wet= overrides
export function rd3Wetness() {
  if (!RD3) return 0;
  if (RD3.wet !== null) return Math.min(1, Math.max(0, +RD3.wet || 0));
  const w = typeof window !== 'undefined' ? window.__yhWx : null; if (!w) return 0;
  if (w.live2 && w.live2() && w.cur) return w.cur.rk === 1 ? w.cur.rp : 0;
  return w.k === 'rain' ? 1 : 0;
}
export const rd3HeadGLSL = 'uniform float uRdWet;\nfloat vRdWet = 0.0, vRdPud = 0.0, vRdSeal = 0.0;';
// surface block (after the asphalt terms, before the markings): patches, seals, wet albedo. Needs o, s, wo, ws, P, wp, rdH/rdN/rdBox.
export function rd3SurfaceGLSL(cH) {
  const f = (v) => (+v).toFixed(4), R = RD3;
  return `
            // road-2 rd3: rectangular patches (40 m cells × 4 m lanes), sealed perimeter seam
            float pat = 0.0, seam = 0.0;
            { float ln = floor((o + ${f(cH)}) / 4.0), cs = floor(s / 40.0); vec2 k = vec2(cs, ln);
              if (rdH(k + 17.3) < ${f(R.patchP)} && ln >= 0.0 && ln < ${f(cH / 2)}) {
                float pc = cs * 40.0 + 6.0 + 28.0 * rdH(k + 3.7), pl = 0.6 + 1.0 * rdH(k + 8.1);
                float po = ln * 4.0 - ${f(cH)} + 2.0 + (rdH(k + 5.9) < 0.5 ? -0.85 : 0.85), pw = 0.45 + 0.35 * rdH(k + 2.3);
                pat = rdBox(s, pc, pl, ws) * rdBox(o, po, pw, wo);
                seam = clamp(rdBox(s, pc, pl + 0.025, ws) * rdBox(o, po, pw + 0.025, wo) - rdBox(s, pc, pl - 0.025, ws) * rdBox(o, po, pw - 0.025, wo), 0.0, 1.0);
                diffuseColor.rgb *= 1.0 - pat * (0.03 + 0.12 * rdH(k + 9.4)); } }
            // transverse routed seals (18 m cells) wandering along the crack, 50 mm band; longitudinal tape on lane joints
            { float cs = floor(s / 18.0); vec2 k = vec2(cs, 7.1);
              if (rdH(k) < ${f(R.sealP)}) {
                float sc = cs * 18.0 + 2.0 + 14.0 * rdH(k + 1.3) + 0.35 * (rdN(vec2(o * 0.5, cs)) - 0.5) + 0.012 * (rdN(vec2(o * 9.0, cs + 4.0)) - 0.5);
                float oa = -${f(cH)} + 4.0 * floor(${f(cH / 2)} * rdH(k + 2.9)), ob = min(oa + 4.0 + 4.0 * floor(3.0 * rdH(k + 6.6)), ${f(cH)});
                vRdSeal = rdBox(s, sc, 0.025, ws) * rdBox(o, 0.5 * (oa + ob), 0.5 * (ob - oa), wo); }
              float ct = floor(s / 30.0); vec2 kt = vec2(ct, 3.3);
              if (rdH(kt) < ${f(R.tapeP)}) {
                float ji = floor(4.0 * rdH(kt + 1.1)), jo = ji < 1.5 ? ji * 4.0 - 8.0 : ji * 4.0 - 4.0; jo += jo > 0.0 ? 0.25 : -0.25;   // ±4 / ±8 joints, 25 cm off the paint
                float tc = ct * 30.0 + 8.0 + 14.0 * rdH(kt + 4.4), tl = 1.5 + 6.0 * rdH(kt + 7.7);
                vRdSeal = max(vRdSeal, rdBox(o, jo + 0.06 * (rdN(vec2(s * 0.4, ct)) - 0.5), 0.025, wo) * rdBox(s, tc, tl, ws)); }
              vRdSeal = max(vRdSeal, seam);
              diffuseColor.rgb *= 1.0 - ${f(1 - R.seal)} * vRdSeal; }
            // wet: puddle mask (world fbm + wheel ruts + gutter + patch edges), asphalt darkening (paint is painted after → not darkened)
            vRdWet = uRdWet;
            { float pm = rdN(P * vec2(0.11, 0.055)) * 0.5 + rdN(P * vec2(0.27, 0.14) + 9.0) * 0.3 + rdN(P * 0.9 + 2.0) * 0.2;
              pm += 0.18 * wp + 0.22 * smoothstep(${f(cH - 1.2)}, ${f(cH - 0.4)}, abs(o)) + 0.15 * seam;
              vRdPud = smoothstep(0.66, 0.80, pm) * smoothstep(0.5, 1.0, vRdWet);
              diffuseColor.rgb *= mix(1.0, 0.68, vRdWet); }`;
}
// marking block (replaces detail-1's): GB 5768 classes, per-class wear, dirt, worn albedo, wet drowning. Writes vRdPaint.
export function rd3MarksGLSL({ cH, TL, ZB, MK }) {
  const f = (v) => (+v).toFixed(4), R = RD3, W = R.white, Y = R.yellowY;
  const wht = `vec3(${f(1.03 * W)}, ${f(W)}, ${f(0.886 * W)})`, yel = `vec3(${f(0.54 / 0.30 * Y)}, ${f(0.26 / 0.30 * Y)}, 0.0)`;
  const eh = `rdBox(o, -${f((cH - 0.6 + 0.4) / 2)}, ${f((cH - 0.6 - 0.4) / 2)}, wo)`, whh = `rdBox(o, ${f((cH - 0.6 + 0.4) / 2)}, ${f((cH - 0.6 - 0.4) / 2)}, wo)`;
  const zs = ZB.map(([sw, ow, se, oe]) => [sw, ow, (se - sw) / (oe - ow)]);
  return `
            // road-2 rd3 markings (GB 5768.3-2009): edge E, lane dashes L, transverse T (stop lines, crosswalks, arrows), yellow Y
            float dgap = 1.0 - rdDash(s, 0.04, 15.0, ws);   // 4 cm drainage gap every 15 m on continuous lines
            float wE = max(rdBox(o, ${f(cH - 0.4)}, 0.10, wo), rdBox(o, -${f(cH - 0.4)}, 0.10, wo)) * dgap;
            float dsh = rdDash(s, 6.0, 15.0, ws), wL = 0.0, wT = 0.0;
            for (int k = 0; k < 4; k++) { float c = k == 0 ? -8.0 : k == 1 ? -4.0 : k == 2 ? 4.0 : 8.0; wL = max(wL, rdBox(o, c, 0.075, wo) * dsh); }
            float yel = max(rdBox(o, -0.15, 0.075, wo), rdBox(o, 0.15, 0.075, wo)) * dgap;
            // northbound stop line (st ${TL[0]}, traced) 40 cm; traced transverse lines keep their 45 cm
            wT = max(wT, rdBox(s, ${f(TL[0])}, 0.20, ws) * ${eh});
            ${TL.slice(1).map(t => `wT = max(wT, rdBox(s, ${f(t)}, 0.225, ws) * ${eh});`).join('\n            ')}
            ${R.stop ? `// southbound stop line 【估】: 40 cm, 2 m before the N crosswalk band (GB 1–3 m), parallel to it, W half
            { float sc = ${f(zs[0][0])} + (o - ${f(zs[0][1])}) * ${f(zs[0][2])} - 2.5 - 2.2; wT = max(wT, rdBox(s, sc, 0.20, ws) * ${whh}); }` : ''}
            float cw_ = rdBox(o, 0.0, ${f(cH - 0.6)}, wo);
            ${zs.map(([sw, ow, k]) => `{ float sc = ${f(sw)} + (o - ${f(ow)}) * ${f(k)}; float bar = rdDash(o + 50.0, 0.45, 1.05, wo);
              float band = rdBox(s, sc, 2.5, ws); wT = max(wT * (1.0 - band), band * bar * cw_); wE *= 1.0 - band; wL *= 1.0 - band; yel *= 1.0 - band; }`).join('\n            ')}
            ${MK.length ? `{ float wht = 0.0, wm = max(wo, ws);
            ${marksPlaceGLSL(MK)} wT = max(wT, wht); }` : ''}
            // wear: blotchy coverage loss per class; fades to the class's mean coverage once the blotches are sub-pixel
            float wn = rdN(P * 2.7) * 0.55 + rdN(P * 9.0 + 5.3) * 0.3 + rdN(P * 31.0) * 0.15;
            float wearF = 1.0 - smoothstep(0.04, 0.25, max(wo, ws));
            float kE = mix(0.90, smoothstep(0.10, 0.40, wn), wearF);
            float kL = mix(0.80, smoothstep(0.20, 0.50, wn), wearF);
            float kT = mix(mix(0.85, 0.30, wp), smoothstep(0.14 + 0.36 * wp, 0.46 + 0.34 * wp, wn), wearF);
            float kY = mix(0.70, smoothstep(0.28, 0.60, wn), wearF);
            kE = mix(1.0, kE, uDetW); kL = mix(1.0, kL, uDetW); kT = mix(1.0, kT, uDetW); kY = mix(1.0, kY, uDetW);
            float cW = max(max(wE * kE, wL * kL), wT * kT), cY = yel * kY;
            float dirt = ${f(R.dirt[0])} + ${f(R.dirt[1] - R.dirt[0])} * (rdN(P * 0.9 + 11.0) * 0.6 + rdN(P * 4.0 + 1.7) * 0.4);
            float drown = (1.0 - dirt) * mix(1.0, 0.7, vRdPud);   // paint keeps its albedo when wet, drowned under puddles
            diffuseColor.rgb = mix(diffuseColor.rgb, ${wht} * drown, cW);
            diffuseColor.rgb = mix(diffuseColor.rgb, ${yel} * drown, cY);
            vRdPaint = max(cW, cY);`;
}
// roughness (after the asphalt roughness terms; replaces detail-1's paint mix) and normal flatten under puddles
export function rd3RoughGLSL() {
  return `roughnessFactor = mix(roughnessFactor, 0.52, vRdSeal);   // road-2: aged seal bands
roughnessFactor = mix(roughnessFactor, 0.30, vRdWet);   // damp asphalt
roughnessFactor = mix(roughnessFactor, mix(${RD3.rough.toFixed(2)}, 0.22, vRdWet), vRdPaint);   // paint (+ water film when wet)
roughnessFactor = mix(roughnessFactor, 0.028, vRdPud);   // standing water`;
}
export const rd3NormalGLSL = 'normal = normalize(mix(normal, nonPerturbedNormal, 0.92 * vRdPud));   // road-2: puddles flatten the normal ×.08';
