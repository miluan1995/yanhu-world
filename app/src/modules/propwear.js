// det-prop-1 R1 (LOOP L24): street-furniture wear shader behind ?propd=1 (default OFF: nothing here runs, furniture.js unchanged).
// Own code, MIT like the repo. Method (work/det-prop-1/RESEARCH.md §1.2): Witcher 3 B&W "realtime smart materials" (J. Maj —
// paint / rust / dirt layers from position masks, no textures, no hand UVs) + Uncharted 4 notes (ND, SIGGRAPH 2016) on
// grime collecting at ground contact. All masks are procedural, in the item's own frame (instanced: local y = height above
// its foot), so one material serves every instance and adds no texture, no draw and no triangle:
//   - base band: dirt + rust in the lowest ≈ 0.35 m (splash zone), broken by value noise, darker / rougher, less metallic;
//   - roughness variation: ±0.09 low-frequency world noise (no two instances shine the same);
//   - worn edges: where the smooth-shaded normal departs from the facet normal (= the convex corners of a smoothed prism)
//     the paint is lightened toward bare metal, gated by noise;
//   - weld seams: up to 3 heights per material (item frame, m) get a 12 mm bead — darker, rougher, normal tilted ±.
// Colours 【估】 (generic CN municipal street furniture after a few years: road dust 0x6f665a, rust 0x6b4a2e).
import * as THREE from 'three';

const _QP = (() => { try { return new URLSearchParams(location.search); } catch { return new URLSearchParams(); } })();
export const PROPD = _QP.get('propd') !== '0';   // a1b-defaults: on (user 12-07 22:48 / 12-08 04:52); ?propd=0 off
const PW_CACHE_OPT = _QP.get('coldopt') !== '0';

// per material key: dirt amount, band height (m), rust amount, edge wear, weld heights (item frame, m)
const CFG = {
  cobraPole: { d: 1.0, h: 0.4, r: 0.55, e: 0.5, w: [0.018, 0.08, 0.0], conc: 0.0085 },   // R2 pole: plate top (18 mm plate) + base-sleeve top; R3: band full to 0.25 m, fades out by 0.4 m; item y < conc = concrete plinth
  cobraHead: { d: 0.25, h: 0.0, r: 0.0, e: 0.3, w: [], lens: 1 },   // R2: only the downward lens glows (Frostbite §4.8: emissive = the visible part of the source)
  signal: { d: 0.9, h: 0.35, r: 0.4, e: 0.5, w: [0.04, 0.0, 0.0] },
  signPole: { d: 0.9, h: 0.35, r: 0.45, e: 0.4, w: [] },
  rail: { d: 0.9, h: 0.25, r: 0.5, e: 0.6, w: [] },
  steelVC: { d: 0.8, h: 0.3, r: 0.35, e: 0.4, w: [] },
  paintVC: { d: 1.0, h: 0.3, r: 0.4, e: 0.6, w: [] },
  stone: { d: 1.0, h: 0.3, r: 0.0, e: 0.25, w: [] },
  white: { d: 0.6, h: 0.3, r: 0.0, e: 0.2, w: [] },
  metal: { d: 0.9, h: 0.4, r: 0.3, e: 0.4, w: [] },
  mastVC: { d: 0.9, h: 0.4, r: 0.3, e: 0.4, w: [] },
};

const VERT_PARS = /* glsl */`
varying vec3 vPwL; varying vec3 vPwW; varying vec3 vPwV; varying float vPwNy;`;
const VERT_MAIN = /* glsl */`
vPwL = position; vPwNy = normal.y;
{ vec4 pw = vec4( position, 1.0 );
#ifdef USE_INSTANCING
  pw = instanceMatrix * pw;
#endif
  pw = modelMatrix * pw; vPwW = pw.xyz; vPwV = ( viewMatrix * pw ).xyz; }`;
const FRAG_PARS = /* glsl */`
varying vec3 vPwL; varying vec3 vPwW; varying vec3 vPwV; varying float vPwNy;
uniform vec4 uPw; uniform vec3 uPwWeld; uniform float uPwLens; uniform float uPwConc;   // uPw = (dirt, band h, rust, edge); uPwConc = concrete plinth below this item y (0 = none)
float pwH( vec3 p ) { p = fract( p * 0.3183099 + 0.1 ); p *= 17.0; return fract( p.x * p.y * p.z * ( p.x + p.y + p.z ) ); }
float pwN( vec3 x ) { vec3 i = floor( x ), f = fract( x ); f = f * f * ( 3.0 - 2.0 * f );
  return mix( mix( mix( pwH( i ), pwH( i + vec3( 1, 0, 0 ) ), f.x ), mix( pwH( i + vec3( 0, 1, 0 ) ), pwH( i + vec3( 1, 1, 0 ) ), f.x ), f.y ),
    mix( mix( pwH( i + vec3( 0, 0, 1 ) ), pwH( i + vec3( 1, 0, 1 ) ), f.x ), mix( pwH( i + vec3( 0, 1, 1 ) ), pwH( i + vec3( 1, 1, 1 ) ), f.x ), f.y ), f.z ); }
float pwWeld( float y ) { float b = 0.0; for ( int k = 0; k < 3; k++ ) { float w = uPwWeld[ k ]; if ( w > 0.0 ) b = max( b, 1.0 - smoothstep( 0.0, 0.012, abs( y - w ) ) ); } return b; }
float pwBand, pwRust, pwEdge, pwNz, pwBead, pwConc;`;
// after <color_fragment>: masks + albedo layers
const FRAG_COLOR = /* glsl */`
{ float n1 = pwN( vPwW * 6.0 ), n2 = pwN( vPwW * 23.0 + 7.1 ); pwNz = pwN( vPwW * 0.9 + 3.3 );
  float jag = ( n1 - 0.5 ) * 0.16 + ( n2 - 0.5 ) * 0.05;
  // R3: full-strength splash band up to 0.62·h (0.25 m for h 0.4), soft top edge to h (was a linear-ish fade from 0 → read as nothing at 2 m)
  pwBand = uPw.y > 0.0 ? ( 1.0 - smoothstep( uPw.y * 0.62, uPw.y, vPwL.y + jag ) ) * uPw.x : 0.0;
  pwConc = uPwConc > 0.0 ? 1.0 - step( uPwConc, vPwL.y ) : 0.0;
  pwRust = uPw.z * smoothstep( 0.55, 0.8, n1 * 0.7 + n2 * 0.3 ) * ( 1.0 - smoothstep( 0.0, uPw.y * 1.6 + 0.01, vPwL.y ) );
  // worn edges: smooth normal vs facet normal (both view space)
  vec3 fN = normalize( cross( dFdx( vPwV ), dFdy( vPwV ) ) );
  pwEdge = uPw.w * smoothstep( 0.02, 0.12, 1.0 - abs( dot( fN, normalize( vNormal ) ) ) ) * smoothstep( 0.35, 0.65, n2 );
  pwBead = pwWeld( vPwL.y );
  vec3 dirtC = vec3( 0.158, 0.133, 0.103 ), rustC = vec3( 0.147, 0.068, 0.027 );   // sRGB 6f665a / 6b4a2e → linear
  diffuseColor.rgb = mix( diffuseColor.rgb, diffuseColor.rgb * 1.25 + 0.04, pwEdge );
  diffuseColor.rgb = mix( diffuseColor.rgb, dirtC * ( 0.75 + 0.5 * n2 ), clamp( pwBand * ( 0.6 + 0.4 * n1 ), 0.0, 0.9 ) );
  diffuseColor.rgb = mix( diffuseColor.rgb, rustC * ( 0.8 + 0.4 * n1 ), clamp( pwRust, 0.0, 0.9 ) );
  diffuseColor.rgb *= 1.0 - 0.45 * pwBead;
  // a faint overall grime (darker in the upper half of a crevice-free pole, sky-facing surfaces stay cleaner)
  diffuseColor.rgb *= 0.94 + 0.06 * n1;
  // R3: concrete plinth, sRGB ≈ 0.35–0.45 grey (linear 0.10–0.17), no metal / rust / edge wear
  if ( pwConc > 0.5 ) { diffuseColor.rgb = vec3( 0.133 ) * ( 0.8 + 0.4 * n2 ) * ( 0.9 + 0.2 * n1 ); pwRust = 0.0; pwEdge = 0.0; pwBead = 0.0; } }`;
const FRAG_ROUGH = /* glsl */`
roughnessFactor = clamp( roughnessFactor + ( pwNz - 0.5 ) * 0.18 + pwBand * 0.22 + pwRust * 0.3 + pwBead * 0.2 - pwEdge * 0.1, 0.06, 1.0 );
roughnessFactor = mix( roughnessFactor, 0.9, pwConc );`;
const FRAG_METAL = /* glsl */`
metalnessFactor *= clamp( 1.0 - pwBand * 0.7 - pwRust * 0.9, 0.0, 1.0 ); metalnessFactor = mix( metalnessFactor, max( metalnessFactor, 0.85 ), pwEdge * 0.6 ); metalnessFactor *= 1.0 - pwConc;`;
const FRAG_EMIS = /* glsl */`
if ( uPwLens > 0.5 ) totalEmissiveRadiance *= smoothstep( -0.5, -0.9, vPwNy );`;
const FRAG_NORMAL = /* glsl */`
if ( pwBead > 0.0 ) { vec3 up = normalize( ( viewMatrix * vec4( 0.0, 1.0, 0.0, 0.0 ) ).xyz );
  float s = clamp( ( vPwL.y - uPwWeld.x ) / 0.012, -1.0, 1.0 );
  for ( int k = 1; k < 3; k++ ) if ( uPwWeld[ k ] > 0.0 && abs( vPwL.y - uPwWeld[ k ] ) < 0.012 ) s = ( vPwL.y - uPwWeld[ k ] ) / 0.012;
  normal = normalize( normal + up * s * 0.6 * pwBead ); }`;

// patch one material (idempotent). key selects the CFG row; unknown keys get a mild default.
export function propWear(mat, key) {
  if (!mat || mat.userData.propWear) return mat; const c = CFG[key] || { d: 0.6, h: 0.3, r: 0.2, e: 0.3, w: [] };
  mat.userData.propWear = key; const w = [0, 1, 2].map(i => c.w[i] || 0);
  const prev = mat.onBeforeCompile;
  mat.onBeforeCompile = (sh, r) => { if (prev) prev.call(mat, sh, r);
    sh.uniforms.uPw = { value: new THREE.Vector4(c.d, c.h, c.r, c.e) }; sh.uniforms.uPwWeld = { value: new THREE.Vector3(...w) }; sh.uniforms.uPwLens = { value: c.lens ? 1 : 0 }; sh.uniforms.uPwConc = { value: c.conc || 0 };
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>' + VERT_PARS).replace('#include <project_vertex>', '#include <project_vertex>' + VERT_MAIN);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>' + FRAG_PARS)
      .replace('#include <color_fragment>', '#include <color_fragment>' + FRAG_COLOR)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>' + FRAG_ROUGH)
      .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>' + FRAG_METAL)
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>' + FRAG_NORMAL)
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>' + FRAG_EMIS); };
  const pk = mat.customProgramCacheKey?.bind(mat); mat.customProgramCacheKey = () => (pk ? pk() : '') + (PW_CACHE_OPT ? '|pw:v1' : ('|pw:' + key));
  mat.needsUpdate = true; return mat;
}

// smooth shading around the axis, sharp along the profile: n = radial · |n_xz| + y · n_y (flat normals computed first).
// For lathe / cylinder parts centred on the item's y axis (cx, cz = axis offset).
export function smoothAz(g, cx = 0, cz = 0) {
  g = g.index ? g.toNonIndexed() : g; g.computeVertexNormals(); const P = g.attributes.position, N = g.attributes.normal;
  for (let i = 0; i < P.count; i++) { const dx = P.getX(i) - cx, dz = P.getZ(i) - cz, r = Math.hypot(dx, dz), ny = N.getY(i), nxz = Math.hypot(N.getX(i), N.getZ(i));
    if (r < 1e-4 || nxz < 0.05) continue; N.setXYZ(i, dx / r * nxz, ny, dz / r * nxz); }
  N.needsUpdate = true; return g;
}
