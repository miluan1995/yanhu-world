// veg-grade-1 (IMPOSSIBLE #35) · foliage grade, default on (?vgr=0 off). Own code, MIT like the repo.
// Why: in all 8 salt-lake gate stills the vegetation is a dark olive canopy (target veg pixels CIE L* 17–20, a* −9…−12,
// b* +5…+7) while ours reads L* 43–50, a* ≈ −10, b* ≈ +11 — the region error is lightness, not the b* ceiling detail-3 hit at
// eye level. The tone map / AtmoGrade are shared with roads, water and sky (already near their bands), so the fix is on the
// foliage albedo itself, before lighting: linear diffuse × gain(dist) after a hue-preserving chroma push with a little red
// pulled out (greener, less yellow, as the darker stills read). gain: ?vgrn (near, default 1 = eye-level crowns unchanged;
// their L* already matches the 盐湖大道 photo) → ?vgrk (far) over view distance ?vgrd0 → ?vgrd1 m. Weighted by LK4
// (camera in the salt-lake band × sun 3°→20°) so city shots and dusk keep main's look.
// veg-grade-1b (loop 2): ground cover (grass belts/verge, 观景台 beds, dyke-road lawn/median/verge) gets a base albedo gain toward a
// mowed-turf canopy (R_VIS ≈ .04–.08, research/nature-refs/VEG.md: GMD 12:3923 2019; ours Y .10–.15 → ≈ .06, ?vgrg=0 off) and a
// clump-scale colour field (jittered 3×3 Voronoi cells ?vgrcs m, value ±?vgrc, ~12 % straw cells for summer heat stress 【推断】;
// not per-blade noise). Ground then skips the distance darkening (it is already at the turf value); the canopy groups (crowns,
// hedges, cards, bank shrubs) keep it. Optional camera-height ramp ?vgrh0/?vgrh1 (m above the brine; distance darkening only from a raised camera).
// defaults-on-1 (2026-12-07): det-grass-1 R0+R1b default ON (implies gr3). Kill switch &gr4b=0 (or ?gr4=0 / ?gr2=0) = old default;
// ?gr4=1&gr4b=0 = R0 only, as before.
export const gr4On = (Q) => Q.get('gr4') === '1' || (Q.get('gr2') !== '0' && Q.get('gr4') !== '0' && Q.get('gr4b') !== '0');
export function vgrParams(Q) {
  const n = (k, d) => (Q.get(k) !== null && Q.get(k) !== '' ? +Q.get(k) : d);
  const on = Q.get('vgr') !== '0';   // veg-grade-1: default on after gate 12/12 (?vgr=0 = off = pre-veg-grade look)
  const P = { k: n('vgrk', 0.3), kn: n('vgrn', 1.0), d0: n('vgrd0', 40), d1: n('vgrd1', 220), s: n('vgrs', 1.3), r: n('vgrr', 0.88),
    g: n('vgrg', 1), c: n('vgrc', 0.15), cs: n('vgrcs', 1.2), h0: n('vgrh0', 4), h1: n('vgrh1', 25),
    soft: Q.get('gr2') !== '0' && Q.get('gr2soft') !== '0' };   // grass-1: soft clump field (the hard Voronoi cells read as polygons at eye level)
  // grass-2 (?gr3=1): eye-level ground-cover look — work/ref-grass-2/GRASS2.md §1 F1–F4/F6 (see G3 below)
  // det-grass-1 (?gr4=1, implies gr3): R0 belt brightness — SB2 belt L* 22.7 vs D1/13 photo 38 (work/det-grass-1/REPORT.md). Ground under the
  // blade ring no longer darkened (gr3near .7 → 1; SV1 probe +2.5 L*) and belt-kind turf (ground + blades) × ?gr4lb; blade root ×.55 → ?gr4root.
  P.g4 = gr4On(Q); P.g4p = { lb: n('gr4lb', 1.8), root: n('gr4root', 0.8) };
  P.g3 = Q.get('gr3') === '1' || P.g4;
  P.g3p = { spec: n('gr3spec', 0.25), bsky: n('gr3bsky', 0.45), bsun: n('gr3bsun', 0.10), h0: n('gr3h0', 16), h1: n('gr3h1', 28),
    dryw: n('gr3dryw', 9), dryb: n('gr3dryb', 0.36), bump: n('gr3bump', 1), near: n('gr3near', P.g4 ? 1.0 : 0.7), chr: n('gr3chr', 1), mac: n('gr3mac', 0.09), k: {} };
  // ?gr3k=belt:.70:.02,lawn:.68:.03 — per-kind chroma target override (linear r/g : b/g) for lookdev probes
  for (const e of (Q.get('gr3k') || '').split(',').filter(Boolean)) { const [kk, r, bb] = e.split(':'); if (kk && r !== undefined && bb !== undefined) P.g3p.k[kk] = [+r, +bb]; }
  const x = (Q.get('vgrx') || '').split(',').filter(Boolean);   // material groups left ungraded
  const g = P.g3p;
  return { on, P, x, U: { uVg3: { value: new Float32Array([g.spec, g.bsky, g.bsun, g.h0]) }, uVg3b: { value: new Float32Array([g.h1, g.dryw, g.dryb, g.bump]) },
    uVg3c: { value: new Float32Array([g.near, g.mac, 0, 0]) }, uVgr: { value: new Float32Array([P.k, P.kn, P.d0, P.d1]) }, uVgr2: { value: new Float32Array([P.s, P.r, P.h0, P.h1]) },
    uVgr3: { value: new Float32Array([P.c, P.cs, 0, 0]) } } };
}
// ---------- grass-2 (?gr3=1) · eye-level ground cover (work/ref-grass-2/GRASS2.md) ----------
// Methods only, no code copied: Pesce "Making a greener grass" (three frequencies), grass-lab (MIT; mottle 0.22/0.9 m, grain
// streaks, canopy inter-reflection, ≥ footprint fades), Inigo Quilez domain warping, Frostbite 2007 (overlay detail into masks),
// GoT GDC21 (dry *tufts* picked by probability, not a colour fill), csarko 2026 (cut grazing F90 on ground cover).
// Weighted by camera height above the brine (full ≤ ?gr3h0 16 m → off at ?gr3h1 28 m): the eye-level photos read yellow-green
// (D1/13 b* +37) while the drone stills veg-grade was tuned on read dark olive — drone views keep veg-grade's look.
// per kind: albedo chroma target (linear r/g, b/g; GRASS2 F4), dry fraction (F1: lawn .12 / verge .35), dry-tip fraction + blend
// Chroma targets sit OUTSIDE GRASS2's AAA palettes (lawn r/g .5–.65, b/g .18–.25) on purpose: the lit D1/13 verge is r/g .84 b/g .08 in
// display linear, and sky light + AgX still add blue on top, so the albedo keeps the graded blue (≈ 0) and only moves red up
// (SwiftShader preview SS1 with the palette values: lit b/g .67–.70, a grey khaki) 【choice, measured】. 观景台 beds stay closer to the city 地被 (G-02 b/g .39).
export const G3K = { belt: [0.80, 0.06, 0.20, 0.25, 0.18], bed: [0.62, 0.15, 0.12, 0.25, 0.18], lawn: [0.76, 0.07, 0.12, 0.25, 0.18],
  median: [0.82, 0.06, 0.25, 0.35, 0.25], verge: [0.88, 0.05, 0.35, 0.50, 0.35] };
const LUMW = [0.2126, 0.7152, 0.0722], Y = (c) => c[0] * LUMW[0] + c[1] * LUMW[1] + c[2] * LUMW[2];
const TEXM = [0.316, 0.233, 0.104];   // linear mean of grass_col.jpg (= grass.js GRASS_TEX_MEAN)
// dryness quantile: field D' (normalised in G3LIB, ≈ N(.5, .25)) → threshold t for a dry fraction f (numpy port, work/grass-2/tools/drystats.py)
export const dryT = (f) => 0.5 + Math.log((1 - f) / f) / 1.702 / 4 * 1.03;
export function g3Kind(mat) { const g = mat.userData.veg; return mat.userData.g3k || (g === 'grass' ? 'belt' : g === 'bed' ? 'bed' : 'lawn'); }
// per material: target chroma T and graded mean chroma cm (both Y = 1; luminance kept, per-pixel chroma deviations kept at 60 %) + dry threshold
export function g3Mat(mat, V) {
  const kd = g3Kind(mat), ov = V.P.g3p.k && V.P.g3p.k[kd], k = ov ? [ov[0], ov[1], ...G3K[kd].slice(2)] : G3K[kd], c0 = mat.color, mm = mat.map ? TEXM : [1, 1, 1], c = [c0.r * mm[0], c0.g * mm[1], c0.b * mm[2]];
  const y = Y(c); const gc = c.map((v) => Math.max(0, y + (v - y) * V.P.s)); gc[0] *= V.P.r; const yg = Y(gc) || 1e-4;
  const tg = [k[0], 1, k[1]], yt = Y(tg), cm = gc.map((v) => v / yg), ch = V.P.g3p.chr, T = [0, 1, 2].map((i) => cm[i] + (tg[i] / yt - cm[i]) * ch);
  return { T, cm, t: dryT(k[2]), tip: k[3], tipb: k[4], kind: g3Kind(mat), lb: V.P.g4 && kd === 'belt' ? V.P.g4p.lb : 1 };
}
export const G3LIB = `
uint g3u( ivec2 i ) { uint h = ( uint( i.x ) * 1597334673u ) ^ ( uint( i.y ) * 3812015801u ); h ^= h >> 16; h *= 0x7feb352du; h ^= h >> 15; h *= 0x846ca68bu; h ^= h >> 16; return h; }
float g3h( ivec2 i ) { return float( g3u( i ) ) * 2.3283064e-10; }
vec3 g3vn( vec2 p ) { vec2 fi = floor( p ), f = p - fi; vec2 u = f * f * ( 3.0 - 2.0 * f ), du = 6.0 * f * ( 1.0 - f ); ivec2 i = ivec2( fi ) + 65536;
  float a = g3h( i ), b = g3h( i + ivec2( 1, 0 ) ), c = g3h( i + ivec2( 0, 1 ) ), d = g3h( i + ivec2( 1, 1 ) ), k = a - b - c + d;
  return vec3( a + ( b - a ) * u.x + ( c - a ) * u.y + k * u.x * u.y, du * vec2( b - a + k * u.y, c - a + k * u.x ) ); }
float g3fbm( vec2 p ) { return 0.72 * g3vn( mat2( 0.932327, 0.361615, -0.361615, 0.932327 ) * p ).x + 0.28 * g3vn( mat2( -0.360955, -0.932582, 0.932582, -0.360955 ) * p / 0.41 ).x; }
float g3dry( vec2 x, float w ) { vec2 p = x / w; vec2 q = vec2( g3fbm( p ), g3fbm( p + vec2( 5.2, 1.3 ) ) );
  return clamp( 0.5 + ( g3fbm( p + 1.8 * ( q - 0.5 ) ) - 0.4982 ) / 0.5908, 0.0, 1.0 ); }
float g3grain( vec2 p ) { vec2 a = mat2( 0.825336, 0.564642, -0.564642, 0.825336 ) * p, b = mat2( -0.504846, 0.863209, -0.863209, -0.504846 ) * p;
  return mix( g3vn( a / vec2( 0.42, 0.032 ) ).x, g3vn( b / vec2( 0.42, 0.032 ) ).x, smoothstep( 0.3, 0.7, g3vn( p / 3.5 ).x ) ); }
// value multiplier: tuft mottle 0.22 + 0.9 m (sward deep .5 → top .85 of the mean, mean-normalised), grain streaks 3.2 cm × 42 cm (×.70–1.26),
// macro 18 m + 6 m (± mac); px = world footprint of a pixel (0 in the vertex shader) fades the procedural detail (no mips)
float g3vary( vec2 p, float px, float mac ) { float tf = clamp( 1.0 - px / 0.22, 0.0, 1.0 ), gf = clamp( 1.0 - px / 0.028, 0.0, 1.0 );
  float mot = mix( 0.5, mix( g3vn( p / 0.22 ).x, g3vn( p / 0.9 ).x, 0.55 ), tf );
  float v = ( 0.5 + 0.35 * clamp( 0.35 + 0.8 * mot, 0.0, 1.0 ) ) / 0.7625;
  if ( gf > 0.0 ) v *= mix( 1.0, mix( 0.70, 1.26, g3grain( p ) ), gf );
  return v * ( 1.0 + 2.0 * mac * ( 0.6 * g3vn( p / 18.0 ).x + 0.4 * g3vn( p / 6.0 ).x - 0.5 ) ); }
const vec3 G3STRAW = vec3( 1.2768, 0.9822, 0.3634 );   // straw lamina, Y = 1: linear r/g 1.30, b/g .37 (GRASS2 F1 #9b8752 / grass-lab)
const vec3 G3TIP = vec3( 0.9757, 1.0841, 0.2385 );     // blade tip, Y = 1: r/g .90, b/g .22 (timothy tip / cozy reed tip, GRASS2 F4)
`;
// fragment only (after lights_pars_begin)
export const G3BOUNCE = `
// canopy inter-reflection (grass-lab): light bounced between blades comes back sward-coloured; leaf R+T ≈ .3 【估】
vec3 g3bounce( vec3 alb, vec3 irr, float bsky, float bsun, vec3 upV ) { vec3 sw = alb / max( dot( alb, vec3( 0.2126, 0.7152, 0.0722 ) ), 1e-4 ) * 0.3;
  vec3 sI = vec3( 0.0 );
  #if NUM_DIR_LIGHTS > 0
  sI = directionalLights[ 0 ].color * max( dot( directionalLights[ 0 ].direction, upV ), 0.0 );
  #endif
  return sw * ( sI * bsun + irr * bsky ); }
`;
// base gain per ground group (linear albedo Y now: grass belt tex×0x92c58e .115, beds 0x4f6a2a .121, dyke lawn .150 / median .114 / verge .099 → ≈ .06)
const GROUND = { grass: 0.52, bed: 0.5, dyke: 0.45 };
export function vegGrade(mat, V, LK, WL = 0) {
  const grp = mat.userData.veg, ground = grp in GROUND, gain = ground && V.P.g ? GROUND[grp] : 1, clump = ground ? V.P.c : 0;
  const g3 = ground && clump > 0 && V.P.g3, G = g3 ? g3Mat(mat, V) : null;
  const prev = mat.onBeforeCompile, pk = mat.customProgramCacheKey.bind(mat);
  mat.onBeforeCompile = (sh, r) => { prev && prev.call(mat, sh, r);
    sh.uniforms.uVgrA = { value: V.U.uVgr.value }; sh.uniforms.uVgrB = { value: V.U.uVgr2.value }; sh.uniforms.uVgrC = { value: V.U.uVgr3.value }; sh.uniforms.uVgrW = LK;
    sh.uniforms.uVgrG = { value: new Float32Array([gain, clump, WL, ground && V.P.g ? 1 : 0]) };   // w 1: ground at its turf albedo → no extra far darkening
    if (g3) { sh.uniforms.uVg3 = V.U.uVg3; sh.uniforms.uVg3b = V.U.uVg3b; sh.uniforms.uVg3c = V.U.uVg3c; sh.uniforms.uVg3M = { value: new Float32Array([...G.T, G.t]) }; sh.uniforms.uVg3N = { value: new Float32Array([...G.cm, V.P.g4 ? G.lb : 0]) }; }
    if (clump > 0) sh.vertexShader = 'varying vec3 vVgW;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvVgW = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    sh.fragmentShader = 'uniform vec4 uVgrA; uniform vec4 uVgrB; uniform vec4 uVgrC; uniform vec4 uVgrG; uniform float uVgrW;\n' +
      (g3 ? 'uniform vec4 uVg3; uniform vec4 uVg3b; uniform vec4 uVg3c; uniform vec4 uVg3M; uniform vec4 uVg3N;\n' + G3LIB : '') + (clump > 0 ? `varying vec3 vVgW;
      vec2 vgH2(vec2 p) { p = vec2(dot(p, vec2(127.1, 311.7)), dot(p, vec2(269.5, 183.3))); return fract(sin(p) * 43758.5453); }
      float vgClump(vec2 x) { vec2 c = floor(x), f = fract(x); float d = 9.0, h = 0.0;
        for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) { vec2 g = vec2(i, j), o = vgH2(c + g); float e = length(g + o - f); if (e < d) { d = e; h = fract(o.x * 7.31 + o.y * 3.17); } }
        return h; }
      // grass-1 (?gr2=1): smooth Voronoi (exp-weighted cell values, contrast-restored) → same clumps, no polygon edges at eye level
      float vgClumpS(vec2 x) { vec2 c = floor(x), f = fract(x); float ws = 0.0, hs = 0.0;
        for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) { vec2 g = vec2(i, j), o = vgH2(c + g); vec2 r = g + o - f; float w = exp(-6.0 * dot(r, r)); hs += w * fract(o.x * 7.31 + o.y * 3.17); ws += w; }
        return clamp(0.5 + (hs / ws - 0.5) * 1.8, 0.0, 1.0); }
      ` : '') + sh.fragmentShader.replace('#include <lights_physical_fragment>', `{
      vec3 vc = diffuseColor.rgb; float vy = dot(vc, vec3(0.2126, 0.7152, 0.0722));
      vec3 vg = max(vec3(vy) + (vc - vy) * uVgrB.x, 0.0); vg.r *= uVgrB.y;
      vg *= uVgrG.x; vec3 vgB = vg;
      ${clump > 0 ? `{ float ch = ${V.P.soft ? 'vgClumpS' : 'vgClump'}(vVgW.xz / uVgrC.y); float vy2 = dot(vg, vec3(0.2126, 0.7152, 0.0722));
        vg *= 1.0 + uVgrG.y * (ch * 2.0 - 1.0);
        vg = mix(vg, vy2 * vec3(1.35, 1.15, 0.55), 0.5 * ${V.P.soft ? 'smoothstep(0.8, 0.94, ch)' : 'step(0.88, ch)'}); }` : ''}
      ${g3 ? `if (vg3w > 0.001) {   // grass-2: chroma target (F4) × three frequencies (F2) × ground under the blade ring darker (F3) + soft warped-fBm dry patches (F1)
        vec2 p3 = vVgW.xz; float yb = dot(vgB, vec3(0.2126, 0.7152, 0.0722));
        vec3 v3 = max(yb * (uVg3M.rgb + 0.6 * (vgB / max(yb, 1e-5) - uVg3N.rgb)), 0.0) * g3vary(p3, vg3px, uVg3c.y);
        v3 *= mix(uVg3c.x, 1.0, smoothstep(1.5, 12.0, length(vViewPosition)));${V.P.g4 ? `
        v3 *= uVg3N.w;   // det-grass-1 R0: belt turf lift (1 for other kinds)` : ''}
        float s3 = smoothstep(uVg3M.w - 0.5 * uVg3b.z, uVg3M.w + 0.5 * uVg3b.z, g3dry(p3, uVg3b.y));
        float gf3 = clamp(1.0 - vg3px / 0.028, 0.0, 1.0), wd = min(0.6, 0.6 * s3 * mix(1.0, 0.4 + 1.2 * (gf3 > 0.0 ? g3grain(p3) : 0.5), gf3));   // straw multiplied into blade-scale grain, ≤ .6 (Frostbite overlay idea)
        v3 = mix(v3, dot(v3, vec3(0.2126, 0.7152, 0.0722)) * 1.15 * G3STRAW, wd);
        vg = mix(vg, v3, vg3w); }` : ''}
      float vfar = smoothstep(uVgrA.z, uVgrA.w, length(vViewPosition));
      if (uVgrB.w > 0.0) vfar *= smoothstep(uVgrB.z, uVgrB.w, abs(cameraPosition.y - uVgrG.z));
      vg *= mix(uVgrA.y, uVgrA.x, vfar * (1.0 - uVgrG.w));
      diffuseColor.rgb = mix(vc, vg, clamp(uVgrW, 0.0, 1.0)); }
      #include <lights_physical_fragment>${g3 ? `
      { float ks = mix(1.0, uVg3.x, vg3w); material.specularColor *= ks; material.specularColorBlended *= ks; material.specularF90 *= ks; }   // grass-2 F4: a canopy is not a microfacet floor — cut F0 and the grazing F90 sky sheen` : ''}`);
    if (g3) {
      sh.fragmentShader = sh.fragmentShader.replace('#include <lights_physical_pars_fragment>', '#include <lights_physical_pars_fragment>\n' + G3BOUNCE)
        .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
      float vg3w = clamp(uVgrW, 0.0, 1.0) * (1.0 - smoothstep(uVg3.w, uVg3b.x, abs(cameraPosition.y - uVgrG.z)));
      float vg3px = max(length(dFdx(vVgW)), length(dFdy(vVgW)));
      if (vg3w > 0.001 && uVg3b.w > 0.0) {   // grass-2 F6: sun-shaded tussocks — 0.9 m (8 cm) + 3 m (15 cm) interpolated noise heights → normal tilt
        vec3 b9 = g3vn(vVgW.xz / 0.9), b3 = g3vn(vVgW.xz / 3.0);
        vec2 tg = (0.08 * b9.yz / 0.9 * clamp(1.0 - vg3px / 0.22, 0.0, 1.0) + 0.15 * b3.yz / 3.0) * uVg3b.w * vg3w;
        normal = normalize(normal - mat3(viewMatrix) * vec3(tg.x, 0.0, tg.y)); }`)
        .replace('#include <lights_fragment_end>', `if (vg3w > 0.001) { vec3 upV = normalize((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz);
        irradiance += g3bounce(material.diffuseColor, irradiance + iblIrradiance, uVg3.y, uVg3.z, upV) * vg3w; }   // grass-2 F4: green canopy inter-reflection
      #include <lights_fragment_end>`);
      if (!sh.fragmentShader.includes('g3bounce(material') || !sh.fragmentShader.includes('float vg3w')) console.warn('gr3: anchor missing', mat.name || mat.type);
    }
    if (!sh.fragmentShader.includes('uVgrB.y;')) console.warn('vgr: anchor missing', mat.name || mat.type);
  };
  mat.customProgramCacheKey = () => pk() + ':vgr' + grp + (V.P.soft ? 's' : '') + (g3 ? 'g3' + G.kind : '') + (g3 && V.P.g4 ? 'g4' : ''); mat.needsUpdate = true; return mat;
}
