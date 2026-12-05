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
export function vgrParams(Q) {
  const n = (k, d) => (Q.get(k) !== null && Q.get(k) !== '' ? +Q.get(k) : d);
  const on = Q.get('vgr') !== '0';   // veg-grade-1: default on after gate 12/12 (?vgr=0 = off = pre-veg-grade look)
  const P = { k: n('vgrk', 0.3), kn: n('vgrn', 1.0), d0: n('vgrd0', 40), d1: n('vgrd1', 220), s: n('vgrs', 1.3), r: n('vgrr', 0.88),
    g: n('vgrg', 1), c: n('vgrc', 0.15), cs: n('vgrcs', 1.2), h0: n('vgrh0', 4), h1: n('vgrh1', 25),
    soft: Q.get('gr2') === '1' && Q.get('gr2soft') !== '0' };   // grass-1: soft clump field (the hard Voronoi cells read as polygons at eye level)
  const x = (Q.get('vgrx') || '').split(',').filter(Boolean);   // material groups left ungraded
  return { on, P, x, U: { uVgr: { value: new Float32Array([P.k, P.kn, P.d0, P.d1]) }, uVgr2: { value: new Float32Array([P.s, P.r, P.h0, P.h1]) },
    uVgr3: { value: new Float32Array([P.c, P.cs, 0, 0]) } } };
}
// base gain per ground group (linear albedo Y now: grass belt tex×0x92c58e .115, beds 0x4f6a2a .121, dyke lawn .150 / median .114 / verge .099 → ≈ .06)
const GROUND = { grass: 0.52, bed: 0.5, dyke: 0.45 };
export function vegGrade(mat, V, LK, WL = 0) {
  const grp = mat.userData.veg, ground = grp in GROUND, gain = ground && V.P.g ? GROUND[grp] : 1, clump = ground ? V.P.c : 0;
  const prev = mat.onBeforeCompile, pk = mat.customProgramCacheKey.bind(mat);
  mat.onBeforeCompile = (sh, r) => { prev && prev.call(mat, sh, r);
    sh.uniforms.uVgrA = { value: V.U.uVgr.value }; sh.uniforms.uVgrB = { value: V.U.uVgr2.value }; sh.uniforms.uVgrC = { value: V.U.uVgr3.value }; sh.uniforms.uVgrW = LK;
    sh.uniforms.uVgrG = { value: new Float32Array([gain, clump, WL, ground && V.P.g ? 1 : 0]) };   // w 1: ground at its turf albedo → no extra far darkening
    if (clump > 0) sh.vertexShader = 'varying vec3 vVgW;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvVgW = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    sh.fragmentShader = 'uniform vec4 uVgrA; uniform vec4 uVgrB; uniform vec4 uVgrC; uniform vec4 uVgrG; uniform float uVgrW;\n' + (clump > 0 ? `varying vec3 vVgW;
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
      vg *= uVgrG.x;
      ${clump > 0 ? `{ float ch = ${V.P.soft ? 'vgClumpS' : 'vgClump'}(vVgW.xz / uVgrC.y); float vy2 = dot(vg, vec3(0.2126, 0.7152, 0.0722));
        vg *= 1.0 + uVgrG.y * (ch * 2.0 - 1.0);
        vg = mix(vg, vy2 * vec3(1.35, 1.15, 0.55), 0.5 * ${V.P.soft ? 'smoothstep(0.8, 0.94, ch)' : 'step(0.88, ch)'}); }` : ''}
      float vfar = smoothstep(uVgrA.z, uVgrA.w, length(vViewPosition));
      if (uVgrB.w > 0.0) vfar *= smoothstep(uVgrB.z, uVgrB.w, abs(cameraPosition.y - uVgrG.z));
      vg *= mix(uVgrA.y, uVgrA.x, vfar * (1.0 - uVgrG.w));
      diffuseColor.rgb = mix(vc, vg, clamp(uVgrW, 0.0, 1.0)); }
      #include <lights_physical_fragment>`);
    if (!sh.fragmentShader.includes('uVgrB.y;')) console.warn('vgr: anchor missing', mat.name || mat.type);
  };
  mat.customProgramCacheKey = () => pk() + ':vgr' + grp + (V.P.soft ? 's' : ''); mat.needsUpdate = true; return mat;
}
