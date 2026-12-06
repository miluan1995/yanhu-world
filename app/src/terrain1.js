// terrain-1 (?tr1=1) · 中条山 / far terrain lit by the live sun instead of a baked light.
// Research: work/ref-terrain-1/TERRAIN.md §2 P1 + P2 (must ship together), skill realistic-terrain-webgl §1.1–1.2.
//  P1  per-pixel WORLD-space normal maps built at load time from the DEM grids already shipped (face.bin GLO-30 30 m →
//      20 m texels; far.bin 100 m → 60 m texels). Gradients by central difference over ±1 cell (half-baseline 30 m /
//      100 m, ≥ 30 m so GLO-30's integer-metre steps do not draw as stripes — OpenSkyFlight L5.9), Catmull-Rom
//      resampled to the texel grid, RGBA8 + mips. Applied as world normal × viewMatrix (not normalMatrix: directed-desert).
//      The baked fixed-light hillshade is taken back out of the face bake / far vertex colours (level kept, variation removed).
//  P2  heightfield cast shadows by jump flooding along the sun (directed-desert dune-horizon JFA, MIT) with the receiver of
//      OpenSkyFlight TerrainShadow.js (MIT): shadow height + blocker distance, edge spread over the sun's disc
//      (tan 0.00465 × distance, ≥ a cell), optional earth curvature R' = 6371 km × 7/6 (?tr1curv=1, off). Two levels: 30 m (1024², the
//      GLO-30 face grid + far grid around it) and 100 m (1024², the whole far grid). The 30 m level reads the 100 m result
//      beyond its own edge (OpenSkyFlight: a finer map reads the coarser one past its edges). Rebuilt only when the tallest
//      ridge's (1000 m) shadow edge would move > 15 m (half a cell). Multiplies direct light only, once, after
//      lights_fragment_end (never inside a per-cascade path). Far terrain stays out of the CSM (directed-desert).
// Licences: OpenSkyFlight (c) 2026 jeanjerome, MIT; directed-desert (c) 2026 IDNN Productions, MIT — see CREDITS.md.
// Both were TSL/WebGPU; this is a WebGL2 GLSL re-implementation of the same formulas (fragment ping-pong instead of compute).
import * as THREE from 'three';

const Q = new URLSearchParams(location.search);
// terrain-2 (?tr2=1, implies tr1): sky-view factor into the ambient term + de-lit Sentinel-2 colour modulation of the face
// bake (pipeline/build_terrain2.py; TERRAIN.md §2 P3 + P5)
export const TR2 = Q.get('tr2') === '1';
export const TR1 = Q.get('tr1') === '1' || TR2;
export const SUN_TAN = 0.00465, R_EFF = 6371e3 * 7 / 6;
// earth curvature in the shadow march: off by default — terrain geometry is still flat this round (curvature drop = terrain-3 /
// P4), and a curved shadow over flat ground would misplace the edges; ?tr1curv=1 turns the R' term on for that round's A/B
const KCURV = (Q.get('tr1curv') === '1' ? 1 / (2 * R_EFF) : 0).toExponential(6);

// ---------------------------------------------------------------- P1 normal maps
// H: Float32Array nz×nx heights (row i = z0 + i·step); out texture covers x0…x0+(nx−1)·step × z0…z0+(nz−1)·step
export function normalMap(H, nx, nz, step, x0, z0, texel) {
  const gx = new Float32Array(nx * nz), gz = new Float32Array(nx * nz);
  const h = (i, j) => H[Math.min(Math.max(i, 0), nz - 1) * nx + Math.min(Math.max(j, 0), nx - 1)];
  for (let i = 0; i < nz; i++) for (let j = 0; j < nx; j++) {
    const jl = Math.max(j - 1, 0), jr = Math.min(j + 1, nx - 1), il = Math.max(i - 1, 0), ir = Math.min(i + 1, nz - 1), k = i * nx + j;
    gx[k] = (h(i, jr) - h(i, jl)) / ((jr - jl) * step); gz[k] = (h(ir, j) - h(il, j)) / ((ir - il) * step); }
  const ex = (nx - 1) * step, ez = (nz - 1) * step, W = Math.max(2, Math.round(ex / texel)), Hh = Math.max(2, Math.round(ez / texel));
  const tx = ex / W, tz = ez / Hh, data = new Uint8Array(W * Hh * 4);
  const cr = (t) => { const t2 = t * t, t3 = t2 * t; return [(-t3 + 2 * t2 - t) / 2, (3 * t3 - 5 * t2 + 2) / 2, (-3 * t3 + 4 * t2 + t) / 2, (t3 - t2) / 2]; };
  const wj = [], jj = []; for (let c = 0; c < W; c++) { const f = ((c + 0.5) * tx) / step, j = Math.floor(f); wj.push(cr(f - j)); jj.push(j); }
  for (let r = 0; r < Hh; r++) { const f = ((r + 0.5) * tz) / step, i = Math.floor(f), wi = cr(f - i);
    const rows = [-1, 0, 1, 2].map(d => Math.min(Math.max(i + d, 0), nz - 1) * nx);
    for (let c = 0; c < W; c++) { const j = jj[c], w = wj[c]; let ax = 0, az = 0;
      for (let a = 0; a < 4; a++) { const ro = rows[a], wa = wi[a];
        for (let b = 0; b < 4; b++) { const k = ro + Math.min(Math.max(j - 1 + b, 0), nx - 1), ww = wa * w[b]; ax += gx[k] * ww; az += gz[k] * ww; } }
      const L = Math.hypot(ax, 1, az), o = (r * W + c) * 4;
      data[o] = Math.round((-ax / L * 0.5 + 0.5) * 255); data[o + 1] = Math.round((-az / L * 0.5 + 0.5) * 255); data[o + 2] = 255; data[o + 3] = 255; } }
  const t = new THREE.DataTexture(data, W, Hh, THREE.RGBAFormat, THREE.UnsignedByteType);
  t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.anisotropy = 8;
  t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; t.colorSpace = THREE.NoColorSpace; t.needsUpdate = true;
  return { tex: t, rect: new THREE.Vector4(x0, z0, 1 / ex, 1 / ez), W, H: Hh };
}

// the face bake's two-sided hillshade (pipeline/build_saltlake_face.py: L1/L2 = (∓0.55, 0.62, 0.2), C *= 1 + 1.4·w·(1.6·hs − 1),
// w = clip((e−120)/200), then the S2 lowland blend wS = clip((190−e)/80) on top) recomputed from face.bin node gradients
// (bilinear; prototype work/terrain-1/tools/deshade_proto.py: same residual as the 12.5 m replica, corr .34 → .15)
export function hillshadeFactor(GH, gnx, gnz, gs, WL) {
  const L1 = [-0.55, 0.62, 0.2], L2 = [0.55, 0.62, 0.2]; for (const L of [L1, L2]) { const n = Math.hypot(...L); L[0] /= n; L[1] /= n; L[2] /= n; }
  const gxa = new Float32Array(gnx * gnz), gza = new Float32Array(gnx * gnz);
  for (let i = 0; i < gnz; i++) for (let j = 0; j < gnx; j++) { const jl = Math.max(j - 1, 0), jr = Math.min(j + 1, gnx - 1), il = Math.max(i - 1, 0), ir = Math.min(i + 1, gnz - 1), k = i * gnx + j;
    gxa[k] = (GH[i * gnx + jr] - GH[i * gnx + jl]) / ((jr - jl) * gs); gza[k] = (GH[ir * gnx + j] - GH[il * gnx + j]) / ((ir - il) * gs); }
  const fac = (fi, fj) => { fi = Math.min(Math.max(fi, 0), gnz - 1.001); fj = Math.min(Math.max(fj, 0), gnx - 1.001); const i = fi | 0, j = fj | 0, a = fj - j, b = fi - i, k = i * gnx + j;
    const bl = (A) => (A[k] * (1 - a) + A[k + 1] * a) * (1 - b) + (A[k + gnx] * (1 - a) + A[k + gnx + 1] * a) * b;
    const x = bl(gxa), z = bl(gza), e = bl(GH) - WL, L = Math.hypot(x, 1, z), n0 = -x / L, n1 = 1 / L, n2 = -z / L;
    const hs = 0.5 * Math.max(0, n0 * L1[0] + n1 * L1[1] + n2 * L1[2]) + 0.5 * Math.max(0, n0 * L2[0] + n1 * L2[1] + n2 * L2[2]);
    const w = Math.min(Math.max((e - 120) / 200, 0), 1), wS = Math.min(Math.max((190 - e) / 80, 0), 1);
    return { f: (1 - wS) * Math.max(1 + 1.4 * w * (hs * 1.6 - 1), 0.25) + wS, w }; };
  return fac;
}

// ---------------------------------------------------------------- P2 heightfield shadows (JFA)
const VS = `in vec3 position; void main() { gl_Position = vec4( position.xy, 0.0, 1.0 ); }`;
const PRE = `precision highp float; precision highp sampler2D; out vec4 oc;\n`;
// init: (height m, blocker distance km) — the texel's own ground, distance 0
const FS_INIT = PRE + `uniform sampler2D uH; void main() { oc = vec4( texelFetch( uH, ivec2( gl_FragCoord.xy ), 0 ).r, 0.0, 0.0, 1.0 ); }`;
// one jump: candidate from the texel s cells toward the sun (bilinear), lowered by the light ray's rise over s cells and by
// the curved ground's drop between its blocker distance D and D + s·cell; beyond the level's edge the coarser level's final
// map is read at that world point (its value already holds everything upwind of it)
const FS_STEP = PRE + `uniform sampler2D uSrc, uCoarse; uniform vec4 uL, uC; uniform vec3 uSun; uniform float uS, uHasC, uN;
void main() {
  vec4 cur = texelFetch( uSrc, ivec2( gl_FragCoord.xy ), 0 );
  vec2 p = gl_FragCoord.xy + uSun.xy * uS; float dist = uS * uL.w; vec2 bd; bool ok = true;
  if ( p.x > 0.5 && p.y > 0.5 && p.x < uN - 0.5 && p.y < uN - 0.5 ) bd = texture( uSrc, p / uN ).xy;
  else if ( uHasC > 0.5 ) { vec2 w = uL.xy + p * uL.w; vec2 q = ( w - uC.xy ) * uC.z; ok = all( greaterThan( q, vec2( 0.0 ) ) ) && all( lessThan( q, vec2( 1.0 ) ) ); bd = texture( uCoarse, q ).xy; }
  else ok = false;
  if ( ok ) { float D = bd.y * 1000.0, cand = bd.x - uSun.z * dist - ( ( D + dist ) * ( D + dist ) - D * D ) * ${KCURV};
    if ( cand > cur.x ) cur.xy = vec2( cand, ( D + dist ) / 1000.0 ); }
  oc = cur;
}`;

class Level {
  constructor(N, x0, z0, cell, H) {   // texel (i, j) centre = (x0 + j·cell, z0 + i·cell)
    Object.assign(this, { N, x0, z0, cell });
    this.hTex = new THREE.DataTexture(H, N, N, THREE.RedFormat, THREE.FloatType); this.hTex.needsUpdate = true;
    const o = { type: THREE.HalfFloatType, format: THREE.RGBAFormat, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false, generateMipmaps: false };
    this.rt = [new THREE.WebGLRenderTarget(N, N, o), new THREE.WebGLRenderTarget(N, N, o)];
    this.final = 0;
    // pixel-space corner (gl_FragCoord (0,0) = texel corner → world x0 − cell/2) and the receiver rect
    this.L = new THREE.Vector4(x0 - cell / 2, z0 - cell / 2, 1 / (N * cell), cell);
  }
}

export class TerrainShadow {
  // fine: { H, N, x0, z0, cell }, coarse: same (Float32 N×N heights, −1e4 = no ground)
  constructor(renderer, coarse, fine) {
    this.r = renderer; this.ok = true;
    const gl = renderer.getContext();
    if (!renderer.capabilities.isWebGL2 || !(gl.getExtension('EXT_color_buffer_float') || gl.getExtension('EXT_color_buffer_half_float'))) { this.ok = false; console.warn('terrain-1: no half-float render targets → no terrain shadows'); }
    this.lv = [new Level(coarse.N, coarse.x0, coarse.z0, coarse.cell, coarse.H), new Level(fine.N, fine.x0, fine.z0, fine.cell, fine.H)];
    this.cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    const tri = new THREE.BufferGeometry(); tri.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
    const mk = (fs, u) => new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: VS, fragmentShader: fs, uniforms: u, depthTest: false, depthWrite: false });
    this.mInit = mk(FS_INIT, { uH: { value: null } });
    this.uStep = { uSrc: { value: null }, uCoarse: { value: null }, uL: { value: new THREE.Vector4() }, uC: { value: new THREE.Vector4() }, uSun: { value: new THREE.Vector3() }, uS: { value: 1 }, uHasC: { value: 0 }, uN: { value: 1024 } };
    this.mStep = mk(FS_STEP, this.uStep);
    this.quad = new THREE.Mesh(tri, this.mInit); this.quad.frustumCulled = false; this.scene = new THREE.Scene(); this.scene.add(this.quad);
    // receiver uniforms (shared by every far-terrain material)
    const [c, f] = this.lv;
    this.U = { uTs0: { value: f.rt[0].texture }, uTs1: { value: c.rt[0].texture }, uTsR0: { value: f.L.clone() }, uTsR1: { value: c.L.clone() },
      uTsSun: { value: new THREE.Vector4(0, 1, 1, 0) }, uTsK: { value: new THREE.Vector4(+(Q.get('tr1sp') ?? 1), +(Q.get('tr1b') ?? 0.25), 1.5, +(Q.get('tr1sm') ?? 0.25)) } };
    this.last = null; this.builds = 0; this.ms = 0;
  }
  _pass(mat, target) { this.quad.material = mat; this.r.setRenderTarget(target); this.r.render(this.scene, this.cam); }
  // sun: unit vector toward the sun (world)
  update(sun) {
    if (!this.ok) return;
    const sy = Math.max(sun.y, Math.sin(THREE.MathUtils.degToRad(+(Q.get('tr1minel') ?? 1)))), ox = sun.x / sy, oz = sun.z / sy;
    if (this.last && Math.hypot(ox - this.last[0], oz - this.last[1]) * 1000 <= 15) return;   // tallest ridge ≈1000 m: shadow edge moves ≤ 15 m (half a cell)
    this.last = [ox, oz];
    const t0 = performance.now(), r = this.r, prevRT = r.getRenderTarget(), prevXR = r.xr.enabled, prevAuto = r.autoClear;
    r.xr.enabled = false; r.autoClear = false;
    const hl = Math.max(Math.hypot(sun.x, sun.z), 1e-4), dx = sun.x / hl, dz = sun.z / hl, rise = sy / hl;
    for (let li = 0; li < 2; li++) { const L = this.lv[li], c = this.lv[0];
      this.mInit.uniforms.uH.value = L.hTex; this._pass(this.mInit, L.rt[0]);
      let src = 0; const n = Math.round(Math.log2(L.N));
      Object.assign(this.uStep.uL.value, L.L); this.uStep.uSun.value.set(dx, dz, rise); this.uStep.uN.value = L.N;
      this.uStep.uHasC.value = li === 1 ? 1 : 0; this.uStep.uC.value.copy(c.L);
      // never bind a texture of the level being drawn (loop 1 bound the coarse level's own target as uCoarse → 'feedback loop' → every 2nd pass dropped)
      this.uStep.uCoarse.value = li === 1 ? c.rt[c.final].texture : this.lv[1].hTex;
      for (let k = 0; k < n; k++) { this.uStep.uSrc.value = L.rt[src].texture; this.uStep.uS.value = 1 << k; this._pass(this.mStep, L.rt[1 - src]); src = 1 - src; }
      L.final = src; }
    r.setRenderTarget(prevRT); r.xr.enabled = prevXR; r.autoClear = prevAuto;
    this.U.uTs1.value = this.lv[0].rt[this.lv[0].final].texture; this.U.uTs0.value = this.lv[1].rt[this.lv[1].final].texture;
    this.U.uTsSun.value.set(dx, dz, rise, 1);
    this.builds++; this.ms = performance.now() - t0;
    window.__tr1 = Object.assign(window.__tr1 || {}, { shadowBuilds: this.builds, shadowMs: +this.ms.toFixed(2), sun: [+(dx.toFixed(3)), +(dz.toFixed(3)), +(rise.toFixed(3))] });
  }
}

// receiver: lit fraction of the direct light at world point wp. Reads the level at 1.5 cells toward the sun (excludes the
// texel's own ground, like OpenSkyFlight's first march step at 1.5 texels); edge centred on the shadow height (OpenSkyFlight),
// spread = max(sun disc × blocker distance, uTsK.w × cell), receiver raised by uTsK.y × cell. Loop 1 used a one-sided edge with
// spread ≥ 1 cell: vs a brute-force 30 km march on face.bin (tools/jfa_var.py) it lit 18 % of the truly shadowed ground at
// 3°/10° sun; centred with .25 cell spread/bias agrees on 98.5 / 99.5 / 99.7 % of texels at 3° / 10° / 20° with 5 % of
// flat lit ground below .9 at 3° (none at ≥ 10°).
export const TS_PARS = `uniform sampler2D uTs0, uTs1; uniform vec4 uTsR0, uTsR1, uTsSun, uTsK;
float yhTsLvl( sampler2D t, vec4 R, vec3 wp, out float wIn ) {
  float c = R.w, d0 = uTsK.z * c; vec2 q = wp.xz + uTsSun.xy * d0, uv = ( q - R.xy ) * R.z;
  vec2 e = min( uv, 1.0 - uv ); wIn = clamp( min( e.x, e.y ) * 25.0, 0.0, 1.0 );
  if ( wIn <= 0.0 ) return 1.0;
  vec2 bd = texture( t, uv ).xy; float D = bd.y * 1000.0;
  float sh = bd.x - uTsSun.z * d0 - ( ( D + d0 ) * ( D + d0 ) - D * D ) * ${KCURV};
  float spread = max( ( D + d0 ) * ${SUN_TAN} * uTsK.x, c * uTsK.w );
  return smoothstep( sh - spread, sh + spread, wp.y + uTsK.y * c );
}
float yhTsLit( vec3 wp ) {
  if ( uTsSun.w <= 0.0 ) return 1.0;
  float w0, w1; float l1 = yhTsLvl( uTs1, uTsR1, wp, w1 ); float l0 = yhTsLvl( uTs0, uTsR0, wp, w0 );
  return mix( mix( 1.0, l1, w1 ), l0, w0 );
}
`;
export const TS_APPLY = `{ vec3 yhTw = cameraPosition + transpose( mat3( viewMatrix ) ) * ( - vViewPosition ); float yhTl = yhTsLit( yhTw );
  reflectedLight.directDiffuse *= yhTl; reflectedLight.directSpecular *= yhTl; }`;
// normal map (world space, RG = x/z, y rebuilt), replaces the interpolated vertex normal. USE_INSTANCING is defined for the
// vertex stage only, so the guard below does not exclude instanced meshes: materials of non-terrain meshes that share the far
// shader (villages, turbines, district, ridge) set uTnK = 0 themselves (loop 1 lit the village walls like the ground → glare)
export const TN_PARS = `uniform sampler2D uTnMap; uniform vec4 uTnR; uniform float uTnK;\n`;
export const TN_APPLY = `#ifndef USE_INSTANCING
if ( uTnK > 0.0 ) { vec3 yhNw = cameraPosition + transpose( mat3( viewMatrix ) ) * ( - vViewPosition ); vec2 yhTu = ( yhNw.xz - uTnR.xy ) * uTnR.zw;
  if ( all( greaterThan( yhTu, vec2( 0.0 ) ) ) && all( lessThan( yhTu, vec2( 1.0 ) ) ) ) {
    vec2 e = texture2D( uTnMap, yhTu ).rg * 2.0 - 1.0; vec3 nW = vec3( e.x, sqrt( max( 1.0 - dot( e, e ), 0.0 ) ), e.y );
    normal = normalize( mix( normal, normalize( ( viewMatrix * vec4( nW, 0.0 ) ).xyz ), uTnK ) ); } }
#endif
`;

// terrain-2 P3: terrain sky occlusion (face_svf.png 30 m / far_svf.png 100 m, offline: 16 azimuth horizons, tilted-surface SVF
// over the plane-only SVF) multiplies the indirect (sky / IBL) light only — the sun is the JFA shadow's job (GoT: sky light ×
// precomputed sky visibility; Patry: Rayleigh × AO, Mie × shadow). uSvK.x = strength (?tr2svf=, 1), .y = gamma (1).
export const SV_PARS = `uniform sampler2D uSvF, uSvC; uniform vec4 uSvRF, uSvRC; uniform vec2 uSvK;
float yhSvf( vec3 wp ) {
  vec2 u = ( wp.xz - uSvRF.xy ) * uSvRF.zw; float s;
  if ( all( greaterThan( u, vec2( 0.0 ) ) ) && all( lessThan( u, vec2( 1.0 ) ) ) ) s = texture2D( uSvF, u ).r;
  else { vec2 v = ( wp.xz - uSvRC.xy ) * uSvRC.zw; s = ( all( greaterThan( v, vec2( 0.0 ) ) ) && all( lessThan( v, vec2( 1.0 ) ) ) ) ? texture2D( uSvC, v ).r : 1.0; }
  return mix( 1.0, pow( s, uSvK.y ), uSvK.x );
}
`;
export const SV_APPLY = `{ vec3 yhSw = cameraPosition + transpose( mat3( viewMatrix ) ) * ( - vViewPosition ); float yhSo = yhSvf( yhSw );
  reflectedLight.indirectDiffuse *= yhSo; reflectedLight.indirectSpecular *= yhSo; }`;
