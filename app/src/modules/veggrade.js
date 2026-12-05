// veg-grade-1 (IMPOSSIBLE #35) · foliage grade, opt-in ?vgr=1. Own code, MIT like the repo.
// Why: in all 8 salt-lake gate stills the vegetation is a dark olive canopy (target veg pixels CIE L* 17–20, a* −9…−12,
// b* +5…+7) while ours reads L* 43–50, a* ≈ −10, b* ≈ +11 — the region error is lightness, not the b* ceiling detail-3 hit at
// eye level. The tone map / AtmoGrade are shared with roads, water and sky (already near their bands), so the fix is on the
// foliage albedo itself, before lighting: linear diffuse × gain(dist) after a hue-preserving chroma push with a little red
// pulled out (greener, less yellow, as the darker stills read). gain: ?vgrn (near, default 1 = eye-level crowns unchanged;
// their L* already matches the 盐湖大道 photo) → ?vgrk (far) over view distance ?vgrd0 → ?vgrd1 m. Weighted by LK4
// (camera in the salt-lake band × sun 3°→20°) so city shots and dusk keep main's look.
export function vgrParams(Q) {
  const n = (k, d) => (Q.get(k) !== null && Q.get(k) !== '' ? +Q.get(k) : d);
  const on = Q.get('vgr') === '1';
  const P = { k: n('vgrk', 0.3), kn: n('vgrn', 1.0), d0: n('vgrd0', 40), d1: n('vgrd1', 220), s: n('vgrs', 1.3), r: n('vgrr', 0.88) };
  const x = (Q.get('vgrx') || '').split(',').filter(Boolean);   // material groups left ungraded
  return { on, P, x, U: { uVgr: { value: new Float32Array([P.k, P.kn, P.d0, P.d1]) }, uVgr2: { value: new Float32Array([P.s, P.r, 0, 0]) } } };
}
export function vegGrade(mat, V, LK) {
  const prev = mat.onBeforeCompile, pk = mat.customProgramCacheKey.bind(mat);
  mat.onBeforeCompile = (sh, r) => { prev && prev.call(mat, sh, r);
    sh.uniforms.uVgrA = { value: V.U.uVgr.value }; sh.uniforms.uVgrB = { value: V.U.uVgr2.value }; sh.uniforms.uVgrW = LK;
    sh.fragmentShader = 'uniform vec4 uVgrA; uniform vec4 uVgrB; uniform float uVgrW;\n' + sh.fragmentShader.replace('#include <lights_physical_fragment>', `{
      vec3 vc = diffuseColor.rgb; float vy = dot(vc, vec3(0.2126, 0.7152, 0.0722));
      vec3 vg = max(vec3(vy) + (vc - vy) * uVgrB.x, 0.0); vg.r *= uVgrB.y;
      vg *= mix(uVgrA.y, uVgrA.x, smoothstep(uVgrA.z, uVgrA.w, length(vViewPosition)));
      diffuseColor.rgb = mix(vc, vg, clamp(uVgrW, 0.0, 1.0)); }
      #include <lights_physical_fragment>`);
    if (!sh.fragmentShader.includes('uVgrB.y;')) console.warn('vgr: anchor missing', mat.name || mat.type);
  };
  mat.customProgramCacheKey = () => pk() + ':vgr'; mat.needsUpdate = true; return mat;
}
