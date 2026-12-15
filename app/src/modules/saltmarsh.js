// veg-saltmarsh · 运城盐湖盐生植物: 碱蓬 (Suaeda glauca / 盐地碱蓬 S. salsa, green + red) and 芦苇 (Phragmites australis, with plumes).
// Own code, MIT like the repo. Procedural only: 0 B texture files, no photo pixels; the one texture is a runtime atlas (canvas-drawn
// plumes + plants baked from the near geometry at load). The ?pveg=1 pv2 glbs (AI leaf cards) are NOT used.
// LAB ONLY (app/saltmarshlab.html); nothing in the scenes imports this file. Default off by construction.
//
// Real numbers (work/veg-saltmarsh/RESEARCH.md): S. salsa 20–80 cm, branching above, leaves linear semiterete 1–2.5 cm × 1–2 mm,
// green or purple-red; intertidal/high-salt ecotype 20–30 cm, few branches, red-violet; S. glauca to 1 m, grey-green, leaves
// 1.5–5 cm × 1.5 mm (FOC). 运城: after 霜降 green → yellow → pink → red → blood-red; 2003 survey: 1–2 dominants per m², 20–30 %
// cover on the saltiest crust, reeds 60–100 cm (May) with 60–80 % cover where soil salt is lowest. Reed (FOC): culm ≥ 2 m, Ø ~6 mm,
// blades drooping ≤ 50 × 1–3 cm with filiform tips, panicle 20–50 × ~10 cm; saline reed short and sparse (YRD 35 cm / 21 culms m⁻²
// vs fresh 91 cm / 310 m⁻²); 运城 winter reeds 金黄. Heights and colours of the presets are 【估】 from those.
//
// Methods (no code copied; work/veg-saltmarsh/RESEARCH_bigstudio.md): Ghost of Tsushima GDC 2021 (blades built in the vertex shader
// from vertex/instance data, clump-level colour and height, 3-of-4 thinning with distance, far field = ground colour of the patch,
// pampas plume = authored asset placed by the same mask), Horizon Zero Dawn GDC 2018 (grass/plant LOD budgets, shrink + kill
// animation with distance, abs/flipped double-sided normals, view-elevation card switching), Far Cry 5 GDC 2018 (last LOD = cheap
// quads coloured like the ground; clump bases blended to the ground), Book of the Dead (single-pivot bend for grass/small plants,
// small vegetation stops casting shadows ~15 m), SpeedTree GPU notes (shrubs → no wind early; few models × hue variation), UE
// foliage (per-instance distance fade instead of cluster pops), Outerra 2012 (halve count / double width per LOD).
//
// Draws (one material each, all instanced, CPU-partitioned when the camera moved > 1 m):
//   1  碱蓬 near   (≤ SM.jp.near ± band): procedural plant per instance — stem + ≤6 ascending branches + 82 terete leaves (camera-
//                  facing ribbons, ≥ 0.8 px wide), 208 tris; colour from zone (inland bushy ↔ brine sparse) × season.
//   2  芦苇 near   (≤ SM.lw.near ± band = 6 ± 1.8 m, fade on the clump-centre distance like the clump card): one culm per instance — culm ribbon + 8 two-ranked drooping blades (flat, twisted,
//                  filiform tips), 76 tris; wind sway ∝ t² (repo wind.js); casts shadows (the only caster).
//   3  cards       one draw for everything else: 碱蓬 plant cards (mid/far), 芦苇 clump cards (mid/far), plumes on near culms. A card
//                  = 2 crossed vertical quads + 1 horizontal (top view) quad, picked by view elevation; atlas tiles baked from the
//                  near geometry, alpha-tested with coverage-preserving mips (HZD). Distance thinning keeps (30/d)^1.2 of the
//                  instances and widens survivors by 1/√keep. Near ↔ card = screen-door dither on the same hash (no pop).
//   Beyond the cards the patch colour is carried by the ground (paintGroundTint, GoT/FC5) — 0 draws.
import * as THREE from 'three';
import { WIND } from '../wind.js';
import { coverageTexture } from './grass.js';

const Q = typeof location !== 'undefined' ? new URLSearchParams(location.search) : new URLSearchParams('');
const num = (k, d) => (Q.get(k) !== null && Q.get(k) !== '' ? +Q.get(k) : d);
export const SM = {
  jp: { near: num('smjn', 4.5), band: 1.0, cardMax: num('smjc', 420) },
  lw: { near: num('smln', 6), band: num('smlb', 1.8), cardMax: num('smlc', 600) },
  keep0: num('smk0', 12), keepL0: num('smk1', 400), keepExp: 1.3,                  // distance thinning: keep (keep0/d)^exp beyond keep0
  season: ({ summer: 0, autumn: 1, winter: 2 })[Q.get('season') || 'autumn'] ?? 1,   // default autumn (red 盐地碱蓬 + 芦花; user 2026-12-14)
  wind: Q.get('smwind') !== '0', shadow: Q.get('smshadow') !== '0',
};
const SEASON_NAME = ['summer', 'autumn', 'winter'];
const glf = (v) => { const t = String(+v); return /[.e]/.test(t) ? t : t + '.0'; };

// ---------------------------------------------------------------- placement helpers
let SEED = 1; const rnd = () => ((SEED = (SEED * 16807) % 2147483647) / 2147483647);
export const hash2 = (a, b) => { const x = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return x - Math.floor(x); };
/** Voronoi clump field (GoT): nearest of 9 jittered cell points → { h: cell hash 0..1, d: distance / cell (0 centre … ~0.7 edge), id }. */
export function voronoi(x, z, cell, seed = 0) {
  const cx = Math.floor(x / cell), cz = Math.floor(z / cell); let d = 9, h = 0, id = 0;
  for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) { const a = cx + i, b = cz + j, ox = hash2(a + seed, b), oz = hash2(b + 17.3 + seed, a + 5.1);
    const e = Math.hypot(a + ox - x / cell, b + oz - z / cell); if (e < d) { d = e; h = hash2(a + 3.7 + seed, b + 9.1); id = a * 7919 + b; } }
  return { h, d, id };
}
/**
 * 碱蓬 plants: jittered grid over [x0,x1]×[z0,z1]; accept(x, z) → null | { zone 0 inland/bushy … 1 brine/sparse, spacing m, y } decides.
 * Returns [[x, y, z, seed01, scale, zone], …].
 */
export function scatterJianpeng(x0, x1, z0, z1, accept, seed = 5, step = 0.2) {
  SEED = seed * 7919 + 3; const out = [];
  for (let x = x0; x < x1; x += step) for (let z = z0; z < z1; z += step) {
    const px = x + (rnd() - 0.5) * step, pz = z + (rnd() - 0.5) * step, a = accept(px, pz); if (!a) { rnd(); continue; }
    const k = (step / a.spacing) ** 2; if (rnd() > k) continue;   // thin to the requested spacing
    out.push([px, a.y, pz, rnd(), (a.scale ?? 1) * (0.75 + 0.5 * rnd()), a.zone]); }
  return out;
}
/**
 * 芦苇 clumps (rhizome tufts): centres on a jittered grid of `cell` m; accept(x, z) → null | { vigour 0..1, y, density culms m⁻² }.
 * Each clump: { x, y, z, r, H (tallest culm), culms: [[x, y, z, seed, H, lean], …] }.
 */
export function scatterLuwei(x0, x1, z0, z1, accept, seed = 9, cell = 0.9, Hrange = [1.0, 2.2]) {
  SEED = seed * 104729 + 11; const out = [];
  for (let x = x0; x < x1; x += cell) for (let z = z0; z < z1; z += cell) {
    const cx = x + (rnd() - 0.5) * cell * 0.8, cz = z + (rnd() - 0.5) * cell * 0.8, a = accept(cx, cz); if (!a) { rnd(); continue; }
    const n = Math.max(1, Math.round(a.density * cell * cell * (0.7 + 0.6 * rnd()))), r = cell * (0.38 + 0.12 * rnd());
    const Hc = Hrange[0] + (Hrange[1] - Hrange[0]) * a.vigour * (0.85 + 0.3 * rnd()), culms = []; let Hm = 0;
    const lean = rnd() * 6.2832;   // clump lean direction (GoT clump facing)
    for (let k = 0; k < n; k++) { const ang = rnd() * 6.2832, rr = r * Math.sqrt(rnd()), H = Hc * (0.7 + 0.35 * rnd()) * (1 - 0.25 * rr / r);
      culms.push([cx + Math.cos(ang) * rr, a.y, cz + Math.sin(ang) * rr, rnd(), H, lean + (rnd() - 0.5) * 1.2]); Hm = Math.max(Hm, H); }
    out.push({ x: cx, y: a.y, z: cz, r, H: Hm, culms, seed: rnd() }); }
  return out;
}

// ---------------------------------------------------------------- shared GLSL
const GLSL_COMMON = /* glsl */`
uniform vec3 uSmCam; uniform vec4 uSmPix; uniform float uSmSeason; uniform float uSmBake; uniform vec4 uWind; uniform float uSmWindOn;
float smH( float x ) { return fract( sin( x * 127.1 + 311.7 ) * 43758.5453 ); }
float smDither( vec2 fc, float k ) { return fract( 52.9829189 * fract( dot( fc + k * 17.0, vec2( 0.06711056, 0.00583715 ) ) ) ); }
// metres per pixel at distance d (perspective) or constant (bake, ortho)
float smWpx( float d ) { return d * uSmPix.x + uSmPix.y; }
// camera-facing ribbon side vector for an axis tangent T at point P
vec3 smSide( vec3 P, vec3 T ) { vec3 V = normalize( cameraPosition - P ); vec3 s = cross( T, V ); float l = length( s ); return l > 1e-5 ? s / l : vec3( 1.0, 0.0, 0.0 ); }
// 碱蓬 colour: zone z (0 inland bushy … 1 brine sparse), per-leaf hash h, height frac t → linear albedo. Season: 0 summer, 1 autumn, 2 winter.
float smRed( float z, float h ) {
  if ( uSmSeason < 0.5 ) return 0.08 * z * h;                                   // summer: green, a blush only on the brine edge
  if ( uSmSeason < 1.5 ) return clamp( z * 1.25 - 0.18 + ( h - 0.5 ) * 0.35, 0.0, 1.0 );   // autumn: brine plants red, inland green-yellow
  return 1.0;                                                                   // winter: dead, dark red-brown (see smJpCol)
}
vec3 smJpCol( float r, float t, float h, float leaf ) {
  vec3 g0 = vec3( 0.110, 0.165, 0.065 ), g1 = vec3( 0.200, 0.270, 0.110 );      // glaucous green #5B7A3A … #8FA562 (linear)
  vec3 y1 = vec3( 0.330, 0.300, 0.080 );                                         // yellowing (由绿变黄)
  vec3 p1 = vec3( 0.420, 0.120, 0.090 );                                         // pink-orange (渐粉)
  vec3 r0 = vec3( 0.180, 0.022, 0.030 ), r1 = vec3( 0.420, 0.040, 0.050 );      // crimson #7A2A2E … #B0303A (血红)
  vec3 g = mix( g0, g1, t ), rr = mix( r0, r1, t * 0.8 + h * 0.2 );
  vec3 c = r < 0.35 ? mix( g, y1, r / 0.35 * 0.6 ) : ( r < 0.6 ? mix( mix( g, y1, 0.6 ), p1, ( r - 0.35 ) / 0.25 ) : mix( p1, rr, clamp( ( r - 0.6 ) / 0.3, 0.0, 1.0 ) ) );
  if ( uSmSeason > 1.5 ) c = mix( vec3( 0.110, 0.040, 0.030 ), vec3( 0.200, 0.110, 0.070 ), t * 0.6 + h * 0.4 );   // winter: dead stems
  if ( leaf < 0.5 ) c = mix( c, uSmSeason > 1.5 ? vec3( 0.10, 0.06, 0.04 ) : ( r > 0.6 ? vec3( 0.13, 0.035, 0.035 ) : vec3( 0.15, 0.15, 0.07 ) ), 0.75 );   // stems yellow-brown / red-brown
  return c * ( 0.85 + 0.3 * h );
}
// 芦苇 culm centre-line (shared by the near culm and the plume card): base B, height H, lean angle la, seed s, t 0..1
vec3 smCulm( vec3 B, float H, float la, float s, float t ) {
  vec2 L = vec2( cos( la ), sin( la ) ) * ( 0.06 + 0.10 * smH( s * 3.1 ) ) * H;
  vec3 p = B + vec3( L.x * t * t, H * t, L.y * t * t );
  if ( uSmWindOn > 0.5 && uSmBake < 0.5 ) { float v = min( uWind.z, 10.0 ), ph = uWind.w * 1.7 + s * 6.2832 + dot( B.xz, vec2( 0.13, 0.11 ) );
    float sw = ( 0.018 + 0.010 * sin( uWind.w * 0.37 + B.x * 0.05 ) ) * v * ( 0.6 + 0.4 * sin( ph ) );   // gust + per-culm phase (single pivot, BotD)
    p.xz += uWind.xy * sw * t * t * H * 0.35; p.y -= 0.5 * sw * sw * t * t * H * 0.04; }
  return p;
}
vec3 smLwLeafCol( float t, float h, float k ) {   // k: leaf index frac (0 lowest)
  vec3 c;
  if ( uSmSeason < 0.5 ) c = mix( vec3( 0.060, 0.110, 0.035 ), vec3( 0.110, 0.170, 0.055 ), t );
  else if ( uSmSeason < 1.5 ) { vec3 g = mix( vec3( 0.075, 0.115, 0.040 ), vec3( 0.150, 0.170, 0.060 ), t ); vec3 y = vec3( 0.380, 0.310, 0.110 );
    c = mix( g, y, clamp( ( 1.0 - k ) * 0.75 + h * 0.5 - 0.35 + t * 0.25, 0.0, 1.0 ) ); }   // lower leaves yellow first
  else c = mix( vec3( 0.330, 0.240, 0.090 ), vec3( 0.520, 0.400, 0.160 ), t * 0.5 + h * 0.5 );   // winter 金黄 / straw
  return c * ( 0.88 + 0.24 * h );
}
vec3 smCulmCol( float t, float h ) {
  if ( uSmSeason < 0.5 ) return mix( vec3( 0.10, 0.14, 0.05 ), vec3( 0.20, 0.22, 0.09 ), t );
  if ( uSmSeason < 1.5 ) return mix( vec3( 0.26, 0.24, 0.10 ), vec3( 0.36, 0.33, 0.15 ), t ) * ( 0.9 + 0.2 * h );
  return mix( vec3( 0.40, 0.29, 0.11 ), vec3( 0.55, 0.42, 0.17 ), t ) * ( 0.9 + 0.2 * h );
}
`;

// near-material plumbing: onBeforeCompile for MeshStandardMaterial and its customDepthMaterial (shadow pass); `body` defines
// void smCompute( out vec3 P, out vec3 N, out vec3 C, out float F ) where F = near-keep fade 0..1 (1 = fully near).
function nearMaterials(name, U, header, body, { trans = 0.0, cast = false, up = 0.3 } = {}) {
  const vtxHead = GLSL_COMMON + header + '\nvarying vec3 vSmCol; varying float vSmF;\n' + body + '\n';
  const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.72, metalness: 0, side: THREE.DoubleSide });
  m.name = name; m.userData.hooks = ['saltmarsh']; const transU = { value: trans }, upU = { value: up };
  m.onBeforeCompile = (sh) => { Object.assign(sh.uniforms, U, { uSmTrans: transU, uSmUp: upU });
    sh.vertexShader = vtxHead + sh.vertexShader
      .replace('#include <beginnormal_vertex>', 'vec3 smP, smN, smC; float smF; smCompute( smP, smN, smC, smF ); vSmCol = smC; vSmF = smF; vec3 objectNormal = smN;')
      .replace('#include <begin_vertex>', 'vec3 transformed = smP;');
    sh.fragmentShader = 'uniform float uSmBake; uniform float uSmTrans; uniform float uSmUp; varying vec3 vSmCol; varying float vSmF;\nfloat smDitherF( vec2 fc ) { return fract( 52.9829189 * fract( dot( fc, vec2( 0.06711056, 0.00583715 ) ) ) ); }\n' + sh.fragmentShader
      .replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\nif ( uSmBake < 0.5 && smDitherF( gl_FragCoord.xy ) > vSmF ) discard;')
      .replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb = vSmCol;').replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nnormal = normalize( vNormal ); normal *= sign( dot( normal, vViewPosition ) + 1e-4 ); { vec3 upV = normalize( ( viewMatrix * vec4( 0.0, 1.0, 0.0, 0.0 ) ).xyz ); normal = normalize( normal + upV * uSmUp ); }')
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
        #if NUM_DIR_LIGHTS > 0
        { float bl = pow( saturate( - dot( geometryViewDir, directionalLights[ 0 ].direction ) ), 3.0 ); reflectedLight.directDiffuse += vSmCol * directionalLights[ 0 ].color * uSmTrans * bl; }
        #endif`)
      .replace('#include <dithering_fragment>', '#include <dithering_fragment>\nif ( uSmBake > 0.5 ) gl_FragColor = vec4( vSmCol, 1.0 );' + (Q.get('smdbg') === '1' ? '\ngl_FragColor = vec4( normal * 0.5 + 0.5, 1.0 );' : Q.get('smdbg') === '2' ? '\ngl_FragColor = vec4( vSmCol * 3.0, 1.0 );' : Q.get('smdbg') === '5' ? '\ngl_FragColor = vec4( normalize( vNormal ) * 0.5 + 0.5, 1.0 );' : Q.get('smdbg') === '4' ? '\ngl_FragColor = vec4( gl_FrontFacing ? vec3( 1.0, 0.0, 0.0 ) : vec3( 0.0, 0.0, 1.0 ), 1.0 );' : ''));
  };
  m.customProgramCacheKey = () => 'saltmarsh-' + name;
  let d = null;
  if (cast) { d = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, side: THREE.DoubleSide }); d.name = name + '-depth';
    d.onBeforeCompile = (sh) => { Object.assign(sh.uniforms, U);
      sh.vertexShader = vtxHead + sh.vertexShader.replace('#include <begin_vertex>', 'vec3 smP, smN, smC; float smF; smCompute( smP, smN, smC, smF ); vSmCol = smC; vSmF = smF; vec3 transformed = smP;');
      sh.fragmentShader = 'varying vec3 vSmCol; varying float vSmF;\n' + sh.fragmentShader.replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\nif ( vSmF < 0.5 ) discard;'); };
    d.customProgramCacheKey = () => 'saltmarsh-d-' + name; }
  return { m, d };
}

// ---------------------------------------------------------------- 碱蓬 near geometry (template)
// vertex: position = (t along element, side −1/1, 0); aE = (type 0 stem / 1 branch / 2 leaf, element index, parent index, u on parent)
const JP_NB = 7, JP_STEM_SEGS = 3, JP_BR_SEGS = 2;
function jpTemplate() {
  const P = [], E = [], I = []; let v = 0;
  const strip = (segs, type, idx, par, u) => { const o = v;
    for (let k = 0; k <= segs; k++) { const t = k / segs; P.push(t, -1, 0, t, 1, 0); E.push(type, idx, par, u, type, idx, par, u); v += 2; }
    for (let k = 0; k < segs; k++) { const a = o + k * 2; I.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } };
  strip(JP_STEM_SEGS, 0, 0, 0, 0);
  for (let b = 1; b <= JP_NB; b++) strip(JP_BR_SEGS, 1, b, 0, 0);
  let li = 0; SEED = 4242;
  for (let k = 0; k < 11; k++) strip(1, 2, li++, 0, 0.18 + 0.8 * Math.sqrt((k + rnd() * 0.8) / 11));        // stem leaves, denser toward the top
  for (let b = 1; b <= JP_NB; b++) for (let k = 0; k < 9; k++) strip(1, 2, li++, b, 0.04 + 0.96 * Math.pow((k + rnd() * 0.7) / 9, 0.85));   // branch leaves, crowded toward the tip (spikes)
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(new Float32Array(P.length), 3)); g.setAttribute('aE', new THREE.Float32BufferAttribute(E, 4)); g.setIndex(I);
  g.instanceCount = 0; g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e7); return { g, tris: I.length / 3, leaves: li };
}
const JP_BODY = /* glsl */`
attribute vec4 aE; attribute vec3 aP; attribute vec3 aS;   // aS = (seed, scale, zone)
uniform vec4 uSmJp;   // (near radius, band, -, -)
vec3 jpStem( float H, vec2 lean, float u ) { return vec3( lean.x * u * u, H * u, lean.y * u * u ); }
void jpBranchCP( float b, float H, vec2 lean, float sd, float form, out vec3 P0, out vec3 P1, out vec3 P2 ) {
  float hb = smH( sd * 91.0 + b * 7.3 ), u0 = mix( mix( 0.22, 0.10, form ), mix( 0.82, 0.60, form ), ( b - 1.0 ) / 6.0 ) + ( hb - 0.5 ) * 0.08;   // branching mostly above
  P0 = jpStem( H, lean, u0 );
  float az = b * 2.39996 + sd * 6.2832 + ( smH( sd * 13.0 + b ) - 0.5 ) * 0.7;
  vec3 o = vec3( cos( az ), 0.0, sin( az ) );
  float L = H * ( 1.05 - u0 ) * mix( 1.0, 0.78, form ) * ( 0.8 + 0.4 * hb );
  float el = mix( 0.55, 0.62, form ) + ( hb - 0.5 ) * 0.25;   // ascending: outward fraction
  P1 = P0 + o * L * el * 0.9 + vec3( 0.0, L * 0.25, 0.0 );
  P2 = P0 + o * L * el * 1.25 + vec3( 0.0, L * ( 0.95 - el * 0.5 ), 0.0 );
}
vec3 bez( vec3 a, vec3 b, vec3 c, float t ) { return mix( mix( a, b, t ), mix( b, c, t ), t ); }
vec3 bezd( vec3 a, vec3 b, vec3 c, float t ) { return 2.0 * mix( b - a, c - b, t ); }
void smCompute( out vec3 P, out vec3 N, out vec3 C, out float F ) {
  float t = position.x, sd = position.y, type = aE.x, idx = aE.y, par = aE.z, u = aE.w;
  float seed = aS.x * 97.0, form = aS.z, d = length( aP - uSmCam );
  F = 1.0 - smoothstep( uSmJp.x - uSmJp.y, uSmJp.x + uSmJp.y, d );
  if ( uSmBake > 0.5 ) F = 1.0;
  float H = mix( mix( 0.48, 0.42, uSmSeason > 1.5 ? 1.0 : 0.0 ), 0.24, form ) * aS.y;
  vec2 lean = ( vec2( smH( seed + 1.3 ), smH( seed + 2.9 ) ) - 0.5 ) * 0.16 * H;
  float nb = floor( mix( 7.0, 4.6, form ) + smH( seed + 5.5 ) * 1.4 );   // active branches
  vec3 A, T; float w, len = 1.0, tt = t, alive = 1.0, leaf = 0.0;
  float wpx = smWpx( d );
  if ( type < 0.5 ) { A = jpStem( H, lean, t ); T = normalize( vec3( 2.0 * lean.x * t, H, 2.0 * lean.y * t ) ); w = max( mix( 0.0034, 0.0020, t ) * aS.y, 0.45 * wpx ); }
  else if ( type < 1.5 ) { vec3 a, b, c; jpBranchCP( idx, H, lean, seed, form, a, b, c ); A = bez( a, b, c, t ); T = normalize( bezd( a, b, c, t ) );
    w = max( mix( 0.0022, 0.0014, t ) * aS.y, 0.4 * wpx ); alive = step( idx, nb ); }
  else {   // leaf: terete, slightly upcurved, shorter toward the tips (FOC "upper leaves shorter")
    vec3 Pp, Tp;
    if ( par < 0.5 ) { Pp = jpStem( H, lean, u ); Tp = normalize( vec3( 2.0 * lean.x * u, H, 2.0 * lean.y * u ) ); alive = 1.0; }
    else { vec3 a, b, c; jpBranchCP( par, H, lean, seed, form, a, b, c ); Pp = bez( a, b, c, u ); Tp = normalize( bezd( a, b, c, u ) ); alive = step( par, nb ); }
    float hl = smH( seed * 0.37 + idx * 1.618 ), hl2 = smH( seed * 0.71 + idx * 2.414 );
    float az = idx * 2.39996 + hl * 1.3, upc = mix( 0.05, 0.45, hl2 ) * ( 0.6 + 0.4 * u );
    vec3 side = normalize( cross( Tp, vec3( cos( az ), 0.0, sin( az ) ) ) + vec3( 1e-4 ) );
    vec3 dir = normalize( mix( normalize( cross( side, Tp ) ), Tp, upc ) );   // out from the parent, swept upward
    len = mix( mix( 0.030, 0.055, hl ), mix( 0.020, 0.032, hl ), form ) * aS.y * ( 1.0 - 0.40 * u * u );
    A = Pp + dir * len * t + vec3( 0.0, len * 0.18 * t * t, 0.0 ); T = normalize( dir + vec3( 0.0, 0.36 * t, 0.0 ) );
    float spike = form * smoothstep( 0.55, 1.0, u ); len *= 1.0 - 0.35 * spike;
    w = max( mix( 0.0042, 0.0055, form ) * ( 1.0 + 0.6 * spike ) * aS.y, 1.1 * wpx ) * mix( 1.0, 0.8, t ); leaf = 1.0;   // drawn 4–5 mm (real 1–2 mm + glomerules) 【估, reads as fleshy】
    alive *= step( hl2 * 0.999, mix( 1.0, 0.85, form ) );   // brine form: slightly fewer leaves
    if ( uSmSeason > 1.5 ) alive *= step( 0.55, hl );           // winter: most leaves shed
    tt = clamp( ( A.y ) / max( H, 1e-3 ), 0.0, 1.0 ); }
  // HZD: shrink with distance inside the band so the near plant doesn't hold its full size into the card zone
  w *= alive * ( F > 0.0 ? 1.0 : 0.0 );
  vec3 S = smSide( aP + A, T );
  P = aP + A + S * sd * w * 0.5;
  vec3 nf = normalize( cross( S, T ) ); nf *= sign( dot( nf, cameraPosition - P ) + 1e-4 );
  N = normalize( nf * 0.75 + S * sd * 0.65 + vec3( 0.0, 0.35, 0.0 ) );   // rounded (terete) + a little up (HZD-style adjusted normals)
  float hz = smH( seed * 0.53 + idx * 3.7 + type );
  float r = smRed( form, smH( seed * 0.19 ) * 0.6 + hz * 0.4 );
  float ao = mix( 0.42, 1.0, smoothstep( 0.0, 0.75, tt ) );
  C = smJpCol( r, tt, hz, leaf ) * ao;
}`;

// ---------------------------------------------------------------- 芦苇 near geometry (one culm per instance)
const LW_NL = 8, LW_CULM_SEGS = 6, LW_LEAF_SEGS = 4;
function lwTemplate() {
  const P = [], E = [], I = []; let v = 0;
  const strip = (segs, type, idx) => { const o = v;
    for (let k = 0; k <= segs; k++) { const t = k / segs; P.push(t, -1, 0, t, 1, 0); E.push(type, idx, type, idx); v += 2; }
    for (let k = 0; k < segs; k++) { const a = o + k * 2; I.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } };
  strip(LW_CULM_SEGS, 0, 0); for (let k = 0; k < LW_NL; k++) strip(LW_LEAF_SEGS, 1, k);
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(new Float32Array(P.length), 3)); g.setAttribute('aE', new THREE.Float32BufferAttribute(E, 2)); g.setIndex(I);
  g.instanceCount = 0; g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e7); return { g, tris: I.length / 3 };
}
const LW_BODY = /* glsl */`
attribute vec2 aE; attribute vec3 aP; attribute vec3 aS; attribute vec3 aC;   // aS = (seed, H, lean angle); aC = clump centre
uniform vec4 uSmLw;   // (near radius, band, -, -)
void smCompute( out vec3 P, out vec3 N, out vec3 C, out float F ) {
  float t = position.x, sd = position.y, type = aE.x, k = aE.y, s = aS.x * 97.0, H = aS.y, la = aS.z, d = length( aP - uSmCam );
  // near↔card fade on the CLUMP-centre distance (same as the clump card) so each clump crossfades as one unit — no density step
  F = 1.0 - smoothstep( uSmLw.x - uSmLw.y, uSmLw.x + uSmLw.y, length( aC - uSmCam ) ); if ( uSmBake > 0.5 ) F = 1.0;
  float wpx = smWpx( d ), alive = F > 0.0 ? 1.0 : 0.0;
  if ( type < 0.5 ) {   // culm: camera-facing ribbon, Ø ~6 mm tapering
    vec3 A = smCulm( aP, H, la, s, t ), A2 = smCulm( aP, H, la, s, min( t + 0.02, 1.0 ) ), T = normalize( A2 - A + vec3( 0.0, 1e-4, 0.0 ) );
    float w = max( mix( 0.0065, 0.0030, t ) * clamp( H / 1.6, 0.7, 1.3 ), 0.75 * wpx ) * alive;
    vec3 S = smSide( A, T ); P = A + S * sd * w * 0.5;
    vec3 nf = normalize( cross( S, T ) ); nf *= sign( dot( nf, cameraPosition - P ) + 1e-4 ); N = normalize( nf * 0.8 + S * sd * 0.6 );
    C = smCulmCol( t, smH( s ) ) * mix( 0.55, 1.0, smoothstep( 0.0, 0.5, t ) ); return; }
  // blade: two-ranked, departs the node at α0 and droops under constant curvature (closed form, as maidong), filiform tip
  float hk = smH( s * 0.31 + k * 1.618 ), hk2 = smH( s * 0.77 + k * 2.71 ), kf = k / ${glf(LW_NL - 1)};
  float tn = 0.10 + 0.70 * kf + ( hk - 0.5 ) * 0.05;   // node height on the culm
  vec3 B = smCulm( aP, H, la, s, tn );
  float az = s * 6.2832 + k * 3.14159 + k * 0.17 + ( hk2 - 0.5 ) * 0.7;   // alternate (two-ranked) + slow spiral
  vec2 dir = vec2( cos( az ), sin( az ) );
  float L = clamp( 0.30 * H, 0.22, 0.48 ) * ( 0.62 + 0.38 * sin( 3.14159 * ( kf * 0.85 + 0.12 ) ) ) * ( 0.85 + 0.3 * hk );
  float a0 = mix( 0.35, 0.65, hk2 ), ka = mix( 2.2, 1.3, kf ) + 0.6 * hk;   // angle from vertical: α0 → α0 + κ (droop more low down)
  if ( uSmSeason > 1.5 ) { ka += 0.8; L *= 0.85; alive *= step( 0.38, hk ); }   // winter: curled, some shed
  // wind flutter of the free end
  float fl = ( uSmWindOn > 0.5 && uSmBake < 0.5 ) ? 0.10 * min( uWind.z, 10.0 ) * 0.1 * sin( uWind.w * 3.1 + s + k * 1.7 ) : 0.0;
  float ph = a0 + ( ka + fl ) * t, kk = max( ka + fl, 1e-3 );
  float x = ( cos( a0 ) - cos( ph ) ) / kk, y = ( sin( ph ) - sin( a0 ) ) / kk;   // ∫ sin φ, ∫ cos φ  (φ from vertical)
  vec3 A = B + vec3( dir.x * x * L, y * L, dir.y * x * L );
  vec3 tg = normalize( vec3( dir.x * sin( ph ), cos( ph ), dir.y * sin( ph ) ) );
  vec3 side0 = vec3( -dir.y, 0.0, dir.x ); float tw = ( hk - 0.5 ) * 1.4 * t + 0.25 * sin( k + s );
  vec3 side = normalize( side0 * cos( tw ) + cross( tg, side0 ) * sin( tw ) );
  float Wm = mix( 0.012, 0.022, hk2 ) * clamp( H / 1.6, 0.75, 1.25 ) * ( uSmSeason > 1.5 ? 0.6 : 1.0 );
  float w = max( Wm * smoothstep( 0.0, 0.10, t + 0.02 ) * ( 1.0 - pow( t, 1.7 ) ), 0.6 * wpx * ( 1.0 - t * 0.5 ) ) * alive;
  P = A + side * sd * w * 0.5;
  vec3 n = normalize( cross( tg, side ) ); n *= sign( dot( n, cameraPosition - P ) + 1e-4 );
  N = normalize( n * 0.55 + vec3( 0.0, 0.85, 0.0 ) );   // thin translucent blade: mostly sky-facing shading (HZD-style adjusted normals)
  float ao = mix( 0.55, 1.0, smoothstep( 0.0, 0.6, tn + t * 0.2 ) );
  C = smLwLeafCol( t, hk, kf ) * ao;
}`;

// ---------------------------------------------------------------- cards (碱蓬 plant / 芦苇 clump / plume)
// base geometry: q0, q1 vertical crossed (u −.5….5, v 0…1), q2 horizontal; position = (u, v, quad)
function cardTemplate() {
  const P = [], I = [];
  const quad = (q) => { const o = P.length / 3; P.push(-0.5, 0, q, 0.5, 0, q, 0.5, 1, q, -0.5, 1, q); I.push(o, o + 1, o + 2, o, o + 2, o + 3); };
  quad(0); quad(1); quad(2);
  const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(new Float32Array(P.length), 3)); g.setIndex(I);
  g.instanceCount = 0; g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e7); return { g, tris: I.length / 3 };
}
const CARD_VS = /* glsl */`
attribute vec3 aP; attribute vec4 aA; attribute vec4 aB;
// kind 0/1 (碱蓬 plant / 芦苇 clump): aA = (seed, scale, tint, -), aB = (tile side, tile top, kind, -)
// kind 2 (plume on a near culm):      aA = (seed, H, lean angle, -),  aB = (tile, clump x, 2, clump z)
uniform vec4 uSmCardF[ 16 ];   // per tile: (frame size m, top-quad height frac, plume h, plume w)
uniform vec4 uSmJp; uniform vec4 uSmLw; uniform vec3 uSmKeep;   // (碱蓬 keep0, exp, 芦苇 keep0)
varying vec2 vSmUv; varying float vSmFade; varying float vSmView; varying float vSmKind; varying float vSmTint;
vec2 smTileUv( float tile, vec2 uv ) { float c = mod( tile, 4.0 ), r = floor( tile / 4.0 ); vec2 q = uv * ( 248.0 / 256.0 ) + 4.0 / 256.0; return vec2( ( c + q.x ) / 4.0, ( 3.0 - r + q.y ) / 4.0 ); }
void smCard( out vec3 P, out vec3 N ) {
  float u = position.x, v = position.y, q = position.z, kind = aB.z, seed = aA.x * 97.0;
  vSmKind = kind; vSmTint = 1.0;
  vec3 C = aP; float d = length( aP - uSmCam );
  if ( kind > 1.5 ) {   // plume: hangs from the culm tip, nodding toward the lean / wind
    float H = aA.y, la = aA.z; vec3 tip = smCulm( aP, H, la, seed, 1.0 ), pre = smCulm( aP, H, la, seed, 0.92 );
    vec4 f = uSmCardF[ int( aB.x ) ]; float ph = f.z * ( 0.8 + 0.4 * smH( seed * 1.7 ) ) * clamp( H / 1.6, 0.75, 1.2 ), pw = f.w * ( 0.8 + 0.4 * smH( seed * 2.3 ) );
    vec3 ax = normalize( tip - pre ); ax = normalize( ax + vec3( cos( la ), 0.0, sin( la ) ) * 0.55 );   // nodding panicle
    float yaw = seed * 6.2832 + ( q > 0.5 ? 1.5708 : 0.0 );
    vec3 sideH = vec3( cos( yaw ), 0.0, sin( yaw ) ); sideH = normalize( sideH - ax * dot( sideH, ax ) );
    if ( q > 1.5 ) { P = tip; N = vec3( 0.0, 1.0, 0.0 ); vSmUv = vec2( 0.0 ); vSmFade = 0.0; vSmView = 0.0; return; }   // no top quad for plumes
    P = tip - ax * ph * 0.10 + ax * ( v * ph ) + sideH * u * pw;   // base of the panicle just below the tip
    N = normalize( vec3( u * sideH.x, 0.6, u * sideH.z ) + ax * 0.3 );
    vSmUv = smTileUv( aB.x, vec2( u + 0.5, v ) );
    vSmFade = 1.0 - smoothstep( uSmLw.x - uSmLw.y, uSmLw.x + uSmLw.y, length( vec3( aB.y, aP.y, aB.w ) - uSmCam ) );   // plume follows its near culm (clump-centre distance)
    vSmView = 1.0; return; }
  // plant / clump card
  float tile = q > 1.5 ? aB.y : aB.x; vec4 f = uSmCardF[ int( aB.x ) ];
  float R = kind > 0.5 ? uSmLw.x : uSmJp.x, Bd = kind > 0.5 ? uSmLw.y : uSmJp.y;
  float k0 = kind > 0.5 ? uSmKeep.z : uSmKeep.x; float keep = d < k0 ? 1.0 : pow( k0 / d, uSmKeep.y );
  float ih = smH( seed * 0.917 + 0.31 );
  float kf = smoothstep( ih - 0.04, ih + 0.04, keep );                    // GoT/Outerra thinning, smooth per-instance
  float grow = inversesqrt( max( keep, 0.12 ) );                         // survivors widen to keep the coverage
  float sz = f.x * aA.y * mix( 1.0, grow, 0.85 );
  vSmFade = smoothstep( R - Bd, R + Bd, d ) * kf;                        // card keeps where the near geometry fades
  float yaw = seed * 6.2832 + ( q > 0.5 && q < 1.5 ? 1.5708 : 0.0 );
  vec3 ax = vec3( cos( yaw ), 0.0, sin( yaw ) );
  vec3 V = normalize( cameraPosition - C ); float e = abs( V.y );
  if ( q < 1.5 ) { P = C + ax * u * sz + vec3( 0.0, v * sz, 0.0 );
    vSmView = 1.0 - smoothstep( 0.80, 0.96, e );
    vec3 off = ax * u; N = normalize( off * 0.9 + vec3( 0.0, 0.45 + 0.55 * v, 0.0 ) ); }
  else { vec3 bx = vec3( -ax.z, 0.0, ax.x ); P = C + ax * u * sz + bx * ( v - 0.5 ) * sz + vec3( 0.0, f.y * sz, 0.0 );
    vSmView = smoothstep( 0.30, 0.70, e ); N = vec3( 0.0, 1.0, 0.0 ); }
  // HZD: far cards sink a little (no floating fringes on the crust)
  P.y -= 0.04 * sz * smoothstep( 60.0, 200.0, d );
  vSmUv = smTileUv( tile, q < 1.5 ? vec2( u + 0.5, v ) : vec2( u + 0.5, v ) );
  vSmTint = 0.88 + 0.24 * aA.z;
}`;
function cardMaterial(U, tex, bake = false) {
  const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.8, metalness: 0, side: THREE.DoubleSide, map: tex, alphaTest: 0.5 });
  m.name = bake ? 'saltmarsh-card-bake' : 'saltmarsh-card'; m.userData.hooks = ['saltmarsh'];
  m.onBeforeCompile = (sh) => { Object.assign(sh.uniforms, U);
    sh.vertexShader = GLSL_COMMON + CARD_VS + '\n' + sh.vertexShader
      .replace('#include <uv_vertex>', '#include <uv_vertex>\n')
      .replace('#include <beginnormal_vertex>', 'vec3 smP, smN; smCard( smP, smN ); vec3 objectNormal = smN;')
      .replace('#include <begin_vertex>', 'vec3 transformed = smP;');
    sh.vertexShader = sh.vertexShader.replace('#include <uv_vertex>', '').replace(/vMapUv = [^;]*;/, '');
    sh.vertexShader = sh.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\n#ifdef USE_MAP\nvMapUv = vSmUv;\n#endif');
    sh.fragmentShader = 'uniform float uSmBake; uniform float uSmTrans; varying float vSmFade; varying float vSmView; varying float vSmKind; varying float vSmTint;\nfloat smDitherF( vec2 fc ) { return fract( 52.9829189 * fract( dot( fc, vec2( 0.06711056, 0.00583715 ) ) ) ); }\nfloat smDitherG( vec2 fc ) { return fract( 52.9829189 * fract( dot( fc + 31.0, vec2( 0.00583715, 0.06711056 ) ) ) ); }\n' + sh.fragmentShader
      .replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\nif ( uSmBake < 0.5 && ( smDitherF( gl_FragCoord.xy ) < 1.0 - vSmFade || smDitherG( gl_FragCoord.xy ) >= vSmView ) ) discard;')
      .replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb *= vSmTint;').replace('#include <normal_fragment_begin>', THREE.ShaderChunk.normal_fragment_begin.replace('normal *= faceDirection;', '').replace('normal = normal * faceDirection;', ''))
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
        #if NUM_DIR_LIGHTS > 0
        { float bl = pow( saturate( - dot( geometryViewDir, directionalLights[ 0 ].direction ) ), 3.0 ); reflectedLight.directDiffuse += diffuseColor.rgb * directionalLights[ 0 ].color * uSmTrans * ( vSmKind > 1.5 ? 2.2 : 1.0 ) * bl; }
        #endif`)
      .replace('#include <dithering_fragment>', '#include <dithering_fragment>\nif ( uSmBake > 0.5 ) gl_FragColor = vec4( diffuseColor.rgb, 1.0 );');
  };
  m.customProgramCacheKey = () => 'saltmarsh-card' + (bake ? 'b' : '');
  return m;
}

// ---------------------------------------------------------------- runtime atlas
// 4×4 tiles of 256 px: 0–1 碱蓬 inland A (side, top), 2–3 inland B, 4–5 brine A, 6–7 brine B, 8–9 芦苇 clump A, 10–11 clump B,
// 12–13 plume A/B (canvas-drawn), 14–15 碱蓬 middle zone (side, top).
const T = { jpIn: [[0, 1], [2, 3]], jpBr: [[4, 5], [6, 7]], jpMid: [[14, 15]], lw: [[8, 9], [10, 11]], plume: [12, 13] };
function plumeCanvas(g, x0, y0, S, seed, season) {   // 芦花: soft ovoid, nodding panicle — curved axis, ~30 ascending branches, dense silky spikelet hairs
  let sd = seed; const r = () => ((sd = (sd * 16807) % 2147483647) / 2147483647);
  g.save(); g.beginPath(); g.rect(x0 + 3, y0 + 3, S - 6, S - 6); g.clip(); g.lineCap = 'round';
  const pal = season === 0 ? [[112, 88, 86], [146, 120, 116], [184, 164, 156]] : season === 1 ? [[150, 128, 118], [200, 186, 164], [236, 228, 212]] : [[182, 172, 156], [216, 208, 192], [242, 238, 230]];
  const nod = (r() < 0.5 ? -1 : 1) * S * (0.10 + 0.08 * r());
  const axis = (t) => [x0 + S * 0.5 + nod * t * t, y0 + S * (0.97 - 0.92 * t)];   // t 0 base … 1 tip (card v 0 → 1)
  g.strokeStyle = 'rgb(118,102,80)'; g.lineWidth = 2; g.beginPath(); for (let i = 0; i <= 20; i++) { const [x, y] = axis(i / 20); i ? g.lineTo(x, y) : g.moveTo(x, y); } g.stroke();
  const hair = (x, y, ang, len, w) => { const c = pal[Math.floor(r() * 3)]; g.strokeStyle = `rgb(${c[0]},${c[1]},${c[2]})`; g.lineWidth = w;
    g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(ang) * len, y + Math.sin(ang) * len); g.stroke(); };
  const NB = 30;
  for (let i = 0; i < NB; i++) { const t = 0.08 + 0.9 * (i + r() * 0.6) / NB, [ax, ay] = axis(t), [bx, by] = axis(Math.min(1, t + 0.02));
    const up = Math.atan2(by - ay, bx - ax), side = i % 2 ? 1 : -1, env = Math.sin(Math.PI * (0.15 + 0.85 * t)) ** 0.8;   // ovoid outline, widest a little above the middle
    const L = S * (0.10 + 0.24 * env) * (0.75 + 0.5 * r()), ang = up + side * (0.25 + 0.35 * r());
    g.strokeStyle = 'rgb(128,110,86)'; g.lineWidth = 1; g.beginPath(); g.moveTo(ax, ay); const ex = ax + Math.cos(ang) * L, ey = ay + Math.sin(ang) * L; g.lineTo(ex, ey); g.stroke();
    const n = 10 + Math.floor(L / 3);
    for (let k = 0; k < n; k++) { const f = 0.15 + 0.85 * r(), hx = ax + (ex - ax) * f, hy = ay + (ey - ay) * f;   // spikelets with silky hairs, pointing up-out and drooping at the ends
      hair(hx, hy, ang + (r() - 0.5) * 1.1 + 0.25 * side * f, S * (0.022 + 0.03 * r()), 1 + r() * 0.8); } }
  for (let k = 0; k < 420; k++) { const t = 0.12 + 0.88 * r(), [ax, ay] = axis(t), env = Math.sin(Math.PI * (0.15 + 0.85 * t)) ** 0.8, o = (r() - 0.5) * 2 * S * (0.05 + 0.2 * env);   // silky mass
    hair(ax + o, ay + (r() - 0.5) * S * 0.04, -Math.PI / 2 + (r() - 0.5) * 1.6 + o / S, S * (0.02 + 0.03 * r()), 0.9 + r() * 0.7); }
  g.restore();
}

/** Bake the atlas: plants/clumps rendered from the near geometry in ortho views (unlit albedo), plumes drawn on canvas. */
function bakeAtlas(renderer, ctx) {
  const S = 256, cv = document.createElement('canvas'); cv.width = cv.height = S * 4; const g = cv.getContext('2d'); g.clearRect(0, 0, cv.width, cv.height);
  const season = SM.season;
  plumeCanvas(g, (12 % 4) * S, Math.floor(12 / 4) * S, S, 71, season); plumeCanvas(g, (13 % 4) * S, Math.floor(13 / 4) * S, S, 913, season);
  const plumeTex = new THREE.CanvasTexture(cv); plumeTex.colorSpace = THREE.SRGBColorSpace; plumeTex.flipY = false; plumeTex.needsUpdate = true;
  // plume canvas → flipped orientation: CanvasTexture with flipY=false means canvas row 0 = v 0; our tile uv puts row 0 at the TOP (v = 1),
  // so for the bake we use a flipped copy
  const fc = document.createElement('canvas'); fc.width = fc.height = S * 4; const fg = fc.getContext('2d'); fg.translate(0, fc.height); fg.scale(1, -1); fg.drawImage(cv, 0, 0);
  const plumeTexF = new THREE.CanvasTexture(fc); plumeTexF.colorSpace = THREE.SRGBColorSpace; plumeTexF.flipY = false; plumeTexF.generateMipmaps = false; plumeTexF.minFilter = THREE.LinearFilter; plumeTexF.needsUpdate = true;
  const scene = new THREE.Scene(); const bakeU = ctx.bakeU;
  const jpM = new THREE.Mesh(ctx.jpG.clone(), ctx.jpMatB), lwM = new THREE.Mesh(ctx.lwG.clone(), ctx.lwMatB), pcM = new THREE.Mesh(ctx.cardG.clone(), cardMaterial(bakeU, plumeTexF, true));
  for (const m of [jpM, lwM, pcM]) { m.frustumCulled = false; scene.add(m); }
  const rt = new THREE.WebGLRenderTarget(S, S, { type: THREE.UnsignedByteType, depthBuffer: true });
  const prev = { rt: renderer.getRenderTarget(), tm: renderer.toneMapping, cc: renderer.getClearColor(new THREE.Color()), ca: renderer.getClearAlpha(), sm: renderer.shadowMap.enabled };
  renderer.toneMapping = THREE.NoToneMapping; renderer.setClearColor(0x000000, 0); renderer.shadowMap.enabled = false;
  const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.01, 200), px = new Uint8Array(S * S * 4), F = new Array(16).fill(null).map(() => new THREE.Vector4(1, 0.6, 0.3, 0.12));
  const lin2s = (x) => { x = x / 255; return Math.round(255 * Math.min(1, x <= 0.0031308 ? x * 12.92 : 1.055 * Math.pow(x, 1 / 2.4) - 0.055)); };
  const shoot = (tile, frame, top, hTop) => {
    const h = frame / 2; cam.left = -h; cam.right = h; cam.top = h; cam.bottom = -h; cam.updateProjectionMatrix();
    if (top) { cam.position.set(0, 60, 0); cam.up.set(0, 0, -1); cam.lookAt(0, 0, 0); } else { cam.position.set(0, h, 60); cam.up.set(0, 1, 0); cam.lookAt(0, h, 0); }
    cam.updateMatrixWorld(); bakeU.uSmPix.value.set(0, frame / S * 1.0, 0, 0);
    renderer.setRenderTarget(rt); renderer.clear(); renderer.render(scene, cam); renderer.readRenderTargetPixels(rt, 0, 0, S, S, px);
    const img = g.createImageData(S, S);
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { const i = ((S - 1 - y) * S + x) * 4, o = (y * S + x) * 4;
      img.data[o] = lin2s(px[i]); img.data[o + 1] = lin2s(px[i + 1]); img.data[o + 2] = lin2s(px[i + 2]); img.data[o + 3] = px[i + 3] > 8 ? 255 : 0; }
    // dilate colour into the empty texels (mips must not pull black in)
    const D = img.data; for (let it = 0; it < 6; it++) { const cp = new Uint8ClampedArray(D);
      for (let y = 1; y < S - 1; y++) for (let x = 1; x < S - 1; x++) { const o = (y * S + x) * 4; if (cp[o + 3]) continue; let r = 0, gg = 0, b = 0, n = 0;
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const q = ((y + dy) * S + x + dx) * 4; if (cp[q + 3] || cp[q] + cp[q + 1] + cp[q + 2] > 0) { r += cp[q]; gg += cp[q + 1]; b += cp[q + 2]; n++; } }
        if (n) { D[o] = r / n; D[o + 1] = gg / n; D[o + 2] = b / n; } } }
    g.putImageData(img, (tile % 4) * S, Math.floor(tile / 4) * S);
    F[tile].set(frame, hTop, 0, 0);
  };
  const setJp = (zone, seed, sc) => { const a = jpM.geometry; a.setAttribute('aP', new THREE.InstancedBufferAttribute(new Float32Array([0, 0, 0]), 3)); a.setAttribute('aS', new THREE.InstancedBufferAttribute(new Float32Array([seed, sc, zone]), 3)); a.instanceCount = 1; };
  const none = (m) => { m.geometry.instanceCount = 0; };
  // 碱蓬 tiles (scale 1): frame = plant height ×~2.2 wide dome
  none(lwM); none(pcM); jpM.visible = true;
  const jpH = (zone) => (zone < 0.5 ? (season > 1.5 ? 0.42 : 0.48) : 0.24) * 1.0 + 0.05;
  for (const [zone, tiles, seeds] of [[0.05, T.jpIn, [0.13, 0.57]], [0.95, T.jpBr, [0.31, 0.77]], [0.5, T.jpMid, [0.44]]]) tiles.forEach(([ts, tt], i) => {
    setJp(zone, seeds[i], 1); const fr = jpH(zone) * (zone < 0.5 ? 1.5 : 1.45);
    shoot(ts, fr, false, 0.6); shoot(tt, fr, true, 0.6); F[ts].y = 0.62 * jpH(zone) / fr; F[tt].copy(F[ts]); });
  F[12].set(1, 0, 0.30, 0.12); F[13].set(1, 0, 0.26, 0.10); bakeU.uSmCardF.value[12].copy(F[12]); bakeU.uSmCardF.value[13].copy(F[13]);
  // 芦苇 clump tiles: 32 culms in r 0.40 m (= the scatterLuwei mean, 31.4 culms / clump in the lab; 20 made the cards read thinner
  // than the near culms — a density step at the near/card boundary), heights 0.68–1.0 of 1.6 m, shorter toward the clump edge as
  // scatterLuwei does (card scale = clump H / 1.6)
  none(jpM);
  T.lw.forEach(([ts, tt], i) => { SEED = 777 + i * 31; const cul = [], plu = []; const lean = rnd() * 6.28;
    for (let k = 0; k < 32; k++) { const a = rnd() * 6.2832, rr = 0.40 * Math.sqrt(rnd()), H = 1.6 * (0.68 + 0.32 * rnd()) * (1 - 0.25 * rr / 0.40), s = rnd(), la = lean + (rnd() - 0.5) * 1.2;
      cul.push(Math.cos(a) * rr, 0, Math.sin(a) * rr, s, H, la); plu.push([Math.cos(a) * rr, 0, Math.sin(a) * rr, s, H, la, 12 + (k % 2)]); }
    const ga = lwM.geometry, n = cul.length / 6, aP = new Float32Array(n * 3), aS = new Float32Array(n * 3);
    for (let k = 0; k < n; k++) { aP.set(cul.slice(k * 6, k * 6 + 3), k * 3); aS.set(cul.slice(k * 6 + 3, k * 6 + 6), k * 3); }
    ga.setAttribute('aP', new THREE.InstancedBufferAttribute(aP, 3)); ga.setAttribute('aS', new THREE.InstancedBufferAttribute(aS, 3)); ga.setAttribute('aC', new THREE.InstancedBufferAttribute(new Float32Array(n * 3), 3)); ga.instanceCount = n;
    const gc = pcM.geometry, cP = new Float32Array(n * 3), cA = new Float32Array(n * 4), cB = new Float32Array(n * 4);
    plu.forEach((p, k) => { cP.set(p.slice(0, 3), k * 3); cA.set([p[3], p[4], p[5], 0], k * 4); cB.set([p[6], 0, 2, 0], k * 4); });
    gc.setAttribute('aP', new THREE.InstancedBufferAttribute(cP, 3)); gc.setAttribute('aA', new THREE.InstancedBufferAttribute(cA, 4)); gc.setAttribute('aB', new THREE.InstancedBufferAttribute(cB, 4)); gc.instanceCount = SM.season === 0 ? n : n;
    shoot(ts, 2.05, false, 0.7); shoot(tt, 2.05, true, 0.7); F[ts].y = 0.70; F[tt].copy(F[ts]); });
  renderer.setRenderTarget(prev.rt); renderer.toneMapping = prev.tm; renderer.setClearColor(prev.cc, prev.ca); renderer.shadowMap.enabled = prev.sm;
  rt.dispose(); jpM.geometry.dispose(); lwM.geometry.dispose(); pcM.geometry.dispose(); pcM.material.dispose(); plumeTex.dispose(); plumeTexF.dispose();
  const tex = coverageTexture(cv, 0.5);   // HZD coverage-preserving mips (flips rows: DataTexture row 0 = canvas bottom — smTileUv accounts)
  return { tex, F, canvas: cv, bytes: cv.width * cv.height * 4 * 4 / 3 };
}

// ---------------------------------------------------------------- ground tint (far LOD carrier, GoT / FC5)
/** Paint the patch colours into a ground canvas: toPx(x, z) → [px, py]; mPerPx = metres per pixel. */
export function paintGroundTint(g, toPx, mPerPx, jp, lw, season = SM.season) {
  const red = season === 1 ? [118, 30, 34] : season === 2 ? [70, 38, 30] : [92, 110, 62], grn = season === 2 ? [96, 70, 48] : [104, 120, 70];
  const reed = season === 2 ? [150, 120, 64] : season === 1 ? [112, 108, 60] : [60, 88, 40];
  g.save();
  for (const p of jp) { const [x, y] = toPx(p[0], p[2]), z = p[5], c = season === 1 ? [grn[0] + (red[0] - grn[0]) * z, grn[1] + (red[1] - grn[1]) * z, grn[2] + (red[2] - grn[2]) * z] : (z > 0.5 ? red : grn);
    g.fillStyle = `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},0.30)`; const r = Math.max(1, 0.22 * p[4] / mPerPx); g.beginPath(); g.arc(x, y, r, 0, 6.2832); g.fill(); }
  for (const c of lw) { const [x, y] = toPx(c.x, c.z), r = Math.max(1.2, c.r * 1.3 / mPerPx); g.fillStyle = `rgba(${reed[0]},${reed[1]},${reed[2]},0.55)`; g.beginPath(); g.arc(x, y, r, 0, 6.2832); g.fill(); }
  g.restore();
}

// ---------------------------------------------------------------- the asset
/**
 * jp: [[x, y, z, seed01, scale, zone], …] (scatterJianpeng); lw: clumps (scatterLuwei).
 * Returns { group, update(), stats, atlas, U }. Call update() every frame (cheap unless the camera moved > 1 m).
 */
export function makeSaltmarsh({ jp = [], lw = [], camera, renderer }) {
  const U = { uSmCam: { value: new THREE.Vector3() }, uSmPix: { value: new THREE.Vector4(0.001, 0, 0, 0) }, uSmSeason: { value: SM.season }, uSmBake: { value: 0 },
    uWind: WIND.uWind, uSmWindOn: { value: SM.wind ? 1 : 0 }, uSmJp: { value: new THREE.Vector4(SM.jp.near, SM.jp.band, 0, 0) },
    uSmLw: { value: new THREE.Vector4(SM.lw.near, SM.lw.band, 0, 0) }, uSmKeep: { value: new THREE.Vector3(SM.keep0, SM.keepExp, SM.keepL0) },
    uSmCardF: { value: new Array(16).fill(0).map(() => new THREE.Vector4()) }, uSmTrans: { value: 0.35 } };
  const bakeU = { ...U, uSmBake: { value: 1 }, uSmPix: { value: new THREE.Vector4(0, 0.004, 0, 0) }, uSmWindOn: { value: 0 }, uSmCam: { value: new THREE.Vector3(0, 0, 0) } };
  const JT = jpTemplate(), LT = lwTemplate(), CT = cardTemplate();
  const jpN = nearMaterials('saltmarsh-jp', U, '', JP_BODY, { trans: 0.25, up: 0.35 }), lwN = nearMaterials('saltmarsh-lw', U, '', LW_BODY, { trans: 0.45, cast: SM.shadow, up: 0.9 });
  const jpB = nearMaterials('saltmarsh-jp-b', bakeU, '', JP_BODY), lwB = nearMaterials('saltmarsh-lw-b', bakeU, '', LW_BODY);
  const t0 = performance.now();
  const atlas = bakeAtlas(renderer, { bakeU, jpG: JT.g, lwG: LT.g, cardG: CT.g, jpMatB: jpB.m, lwMatB: lwB.m });
  atlas.F.forEach((v, i) => U.uSmCardF.value[i].copy(v)); const bakeMs = performance.now() - t0;
  const cardM = cardMaterial(U, atlas.tex);
  // instance buffers
  const mk = (g, defs, n) => { const out = {}; for (const [k, s] of defs) { const a = new THREE.InstancedBufferAttribute(new Float32Array(Math.max(1, n) * s), s); a.setUsage(THREE.DynamicDrawUsage); g.setAttribute(k, a); out[k] = a; } return out; };
  const nCulms = lw.reduce((s, c) => s + c.culms.length, 0);
  const JB = mk(JT.g, [['aP', 3], ['aS', 3]], jp.length), LB = mk(LT.g, [['aP', 3], ['aS', 3], ['aC', 3]], nCulms);
  const cardCap = jp.length + lw.length + nCulms, CB = mk(CT.g, [['aP', 3], ['aA', 4], ['aB', 4]], cardCap);
  const mJ = new THREE.Mesh(JT.g, jpN.m), mL = new THREE.Mesh(LT.g, lwN.m), mC = new THREE.Mesh(CT.g, cardM);
  if (lwN.d) mL.customDepthMaterial = lwN.d;
  const group = new THREE.Group(); group.name = 've-saltmarsh';
  for (const m of [mJ, mL, mC]) { m.frustumCulled = false; m.matrixAutoUpdate = false; m.receiveShadow = true; m.castShadow = false; m.userData.noAO = true; group.add(m); }
  mL.castShadow = SM.shadow;
  mJ.name = 've.jianpeng-near'; mL.name = 've.luwei-near'; mC.name = 'saltmarsh-cards';
  const pix = () => { const h = (renderer.getDrawingBufferSize ? renderer.getDrawingBufferSize(new THREE.Vector2()).y : 720) || 720; U.uSmPix.value.set(2 * Math.tan(THREE.MathUtils.degToRad((camera.fov || 50) / 2)) / h, 0, 0, 0); };
  const stats = { jp: jp.length, lwClumps: lw.length, lwCulms: nCulms, jpNear: 0, lwNear: 0, jpCards: 0, lwCards: 0, plumes: 0, tris: 0,
    trisPer: { jp: JT.tris, lw: LT.tris, card: CT.tris }, jpLeaves: JT.leaves, bakeMs: Math.round(bakeMs), atlasBytesGPU: Math.round(atlas.bytes), textureFileBytes: 0, season: SEASON_NAME[SM.season] };
  const last = new THREE.Vector3(1e9, 0, 0);
  const keepAt = (d, k0 = SM.keep0) => (d < k0 ? 1 : Math.pow(k0 / d, SM.keepExp));
  const update = (force = false) => {
    const c = camera.position; U.uSmCam.value.copy(c); pix();
    if (!force && c.distanceToSquared(last) < 1) return; last.copy(c);
    const jR0 = (SM.jp.near + SM.jp.band) ** 2, jR1 = Math.max(0, SM.jp.near - SM.jp.band) ** 2, lR0 = (SM.lw.near + SM.lw.band) ** 2, lR1 = Math.max(0, SM.lw.near - SM.lw.band) ** 2;
    const jC = SM.jp.cardMax ** 2, lC = SM.lw.cardMax ** 2;
    let nj = 0, nl = 0, nc = 0, cj = 0, cl = 0, np = 0;
    const card = (x, y, z, a0, a1, a2, b0, b1, b2) => { CB.aP.array[nc * 3] = x; CB.aP.array[nc * 3 + 1] = y; CB.aP.array[nc * 3 + 2] = z;
      CB.aA.array.set([a0, a1, a2, 0], nc * 4); CB.aB.array.set([b0, b1, b2, 0], nc * 4); nc++; };
    for (let i = 0; i < jp.length; i++) { const p = jp[i], d2 = (p[0] - c.x) ** 2 + (p[1] - c.y) ** 2 + (p[2] - c.z) ** 2;
      if (d2 < jR0) { JB.aP.array.set([p[0], p[1], p[2]], nj * 3); JB.aS.array.set([p[3], p[4], p[5]], nj * 3); nj++; }
      if (d2 > jR1 && d2 < jC) { const d = Math.sqrt(d2), ih = fract(Math.sin((p[3] * 97 * 0.917 + 0.31) * 127.1 + 311.7) * 43758.5453);
        if (ih > keepAt(d) + 0.05) continue;
        const z = p[5], set = z < 0.3 ? T.jpIn : z > 0.7 ? T.jpBr : T.jpMid, tl = set[Math.floor(p[3] * 7919) % set.length];
        card(p[0], p[1], p[2], p[3], p[4], fract(p[3] * 13.7), tl[0], tl[1], 0); cj++; } }
    for (let i = 0; i < lw.length; i++) { const cl_ = lw[i], d2 = (cl_.x - c.x) ** 2 + (cl_.y - c.y) ** 2 + (cl_.z - c.z) ** 2;
      if (d2 < lR0) for (const u of cl_.culms) { LB.aP.array.set([u[0], u[1], u[2]], nl * 3); LB.aS.array.set([u[3], u[4], u[5]], nl * 3); LB.aC.array.set([cl_.x, cl_.y, cl_.z], nl * 3); nl++;
        card(u[0], u[1], u[2], u[3], u[4], u[5], T.plume[Math.floor(u[3] * 1000) % 2], cl_.x, 2); CB.aB.array[(nc - 1) * 4 + 3] = cl_.z; np++; }
      if (d2 > lR1 && d2 < lC) { const d = Math.sqrt(d2), ih = fract(Math.sin((cl_.seed * 97 * 0.917 + 0.31) * 127.1 + 311.7) * 43758.5453);
        if (ih > keepAt(d, SM.keepL0) + 0.05) continue;
        const tl = T.lw[Math.floor(cl_.seed * 7919) % 2]; card(cl_.x, cl_.y, cl_.z, cl_.seed, cl_.H / 1.6, fract(cl_.seed * 7.3), tl[0], tl[1], 1); cl++; } }
    for (const a of [JB.aP, JB.aS, LB.aP, LB.aS, LB.aC, CB.aP, CB.aA, CB.aB]) a.needsUpdate = true;
    JT.g.instanceCount = nj; LT.g.instanceCount = nl; CT.g.instanceCount = nc; mJ.visible = nj > 0; mL.visible = nl > 0; mC.visible = nc > 0;
    Object.assign(stats, { jpNear: nj, lwNear: nl, jpCards: cj, lwCards: cl, plumes: np, tris: nj * JT.tris + nl * LT.tris + nc * CT.tris });
    if (typeof window !== 'undefined') window.__saltmarsh = { ...stats };
  };
  update(true);
  return { group, update, stats, atlas, U, meshes: { jp: mJ, lw: mL, cards: mC } };
}
const fract = (x) => x - Math.floor(x);
