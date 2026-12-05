// cloud-1 · one live wind for the whole scene (own code, MIT like the repo).
// · WIND.uWind (vec4: wind-toward unit x/z, speed m/s at 10 m, sim time s) is the ONE uniform the moving parts share:
//   cumulus drift/evolution (vcloud.js), cloud-deck drift and the projected cloud shadows (saltlake.js + the global chunk
//   below), tree / crown / hedge-card / tuft sway (modules/vegetation.js windSway).
// · Source: Open-Meteo current wind_speed_10m / wind_direction_10m (weather.js → setLiveWind, m/s, direction it blows FROM,
//   bearing clockwise from north); fallback calm 3 m/s from the NW (运城 winter prevailing 【估】). ?wspd= / ?wdir= override.
// · World axes: +x east, −z north (main.js sunDir). Wind toward (−sin θ, cos θ) for a FROM bearing θ.
// · Determinism (review shots / gate): with a fixed review camera (?cam= / ?shot= / ?lookdev=) the clock is frozen at ?ct=
//   (default 0 s) and the live wind is ignored → every shot is a pure function of the URL; clouds sit exactly where main put
//   them at ct=0. Motion checks render the same shot at &ct=0,10,20.
// · ?cudrift=0 clouds/deck stay put, ?cushadow=0 no cloud shadows (?cudeck=.5 adds the deck footprint, default 0), ?treesway=0 vegetation keeps the pre-cloud-1 flutter.
import * as THREE from 'three';
const Q = new URLSearchParams(typeof location !== 'undefined' ? location.search : '');
export const FROZEN = !!(Q.get('cam') || Q.get('shot') || Q.get('lookdev'));
const CT = +(Q.get('ct') || 0);
export const CUDRIFT = Q.get('cudrift') !== '0';
export const CUSHADOW = Q.get('cushadow') !== '0';
export const TREESWAY = Q.get('treesway') !== '0';
export const CLOUD_K = +(Q.get('cuk') || 1.75);   // cloud-height wind / 10 m wind 【估 ×1.5–2 for ~1.5–2 km over a dry basin】
const FIX_SPD = Q.get('wspd') !== null ? +Q.get('wspd') : null, FIX_DIR = Q.get('wdir') !== null ? +Q.get('wdir') : null;
const CALM = { spd: 3, dir: 315 };
const st = { spd: FIX_SPD ?? CALM.spd, dir: FIX_DIR ?? CALM.dir, live: null };
export const WIND = { uWind: { value: new THREE.Vector4(0, 0, st.spd, CT) }, drift: new THREE.Vector2(0, 0), info: st };
const setVec = () => { const a = st.dir * Math.PI / 180; WIND.uWind.value.x = -Math.sin(a); WIND.uWind.value.y = Math.cos(a); WIND.uWind.value.z = st.spd; };
setVec();
// weather.js: live reading (m/s, FROM bearing °). Ignored for fixed review cameras and when ?wspd/?wdir pin it.
export function setLiveWind(spd, dir) {
  if (FROZEN || !(spd >= 0) || !(dir >= 0)) return; st.live = { spd, dir };
  if (FIX_SPD === null) st.spd = spd; if (FIX_DIR === null) st.dir = dir;
  setVec();
}
// sim clock + cloud drift (metres at cloud height). Live: integrated per frame (a new live reading bends the path, no jump).
// Frozen: closed form drift = v · K · ct.
let last = null;
const tick = (now) => {
  const u = WIND.uWind.value;
  if (FROZEN) { u.w = CT; if (CUDRIFT) WIND.drift.set(u.x * u.z * CLOUD_K * CT, u.y * u.z * CLOUD_K * CT); }
  else { const t = now / 1000 + CT, dt = last === null ? 0 : Math.min(t - last, 0.25); last = t; u.w = t;
    if (CUDRIFT) { const P = 72000, w = (v) => ((v % P) + P) % P;   // = CU_P: clouds, deck (8 × 9 km) and shadow map all repeat by it
      WIND.drift.set(w(WIND.drift.x + u.x * u.z * CLOUD_K * dt), w(WIND.drift.y + u.y * u.z * CLOUD_K * dt)); } }
  requestAnimationFrame(tick); };
if (typeof requestAnimationFrame !== 'undefined') requestAnimationFrame(tick);
export const simTime = () => WIND.uWind.value.w;
if (typeof window !== 'undefined') window.__yhWind = WIND;

// ---------- projected cloud shadows (one shared chunk on every registered lit material) ----------
// The cumulus field and the deck drift together, so their top-down coverage is ONE static map (CU_P = 72 km tile = 8 deck
// tiles of 9 km, wrapped like the clouds) read at (fragment + sun ray to the cloud layer − drift). Only the direct (sun)
// term is darkened → soft 10–20 % patches on ground, brine, terrain, buildings, trees; the planar mirror camera renders the
// same materials, so the shadows show in the reflection too. Materials that never get the uniforms read uCuSh.x = 0 → off.
export const CU_P = 72000;
export const CUSH = { map: { value: null }, sh: { value: new THREE.Vector4(0, 2000, 0, 0) },   // x strength (0 = off), y layer height (local m)
  geo: { value: new THREE.Vector4(0, 0, 1800, 2400) }, sun: { value: new THREE.Vector3(0, 1, 0) } };   // geo: drift xy, field centre zw
const C = THREE.ShaderChunk;
// declarations ride on fog_pars_fragment (fragment-only, in every built-in material; CSM swaps lights_pars_begin for its own copy)
if (CUSHADOW && !C.fog_pars_fragment.includes('yhCloudSh')) {
  C.fog_pars_fragment = `#ifdef YH_CUSH
uniform sampler2D uCuMap; uniform vec4 uCuSh; uniform vec4 uCuGeo; uniform vec3 uCuSun;
float yhCloudSh( vec3 wp ) {
  if ( uCuSh.x <= 0.0 ) return 1.0;
  vec2 q = wp.xz + uCuSun.xz * ( ( uCuSh.y - wp.y ) / max( uCuSun.y, 0.12 ) ) - uCuGeo.xy;
  return 1.0 - uCuSh.x * texture2D( uCuMap, ( q - uCuGeo.zw ) / ${CU_P.toFixed(1)} + 0.5 ).r;
}
#endif
` + C.fog_pars_fragment;
  C.lights_fragment_end = C.lights_fragment_end + `
#if NUM_DIR_LIGHTS > 0 && defined( YH_CUSH )
  { float yhCs = yhCloudSh( cameraPosition + transpose( mat3( viewMatrix ) ) * ( - vViewPosition ) );
    reflectedLight.directDiffuse *= yhCs; reflectedLight.directSpecular *= yhCs; }
#endif
`;
}
// lighting.js register(): hand the shared uniform objects to a compiled shader
// (only these programs get the YH_CUSH define → unregistered materials never declare the sampler: no unset sampler2D
// sharing texture unit 0 with a samplerCube)
export function cloudShadowUniforms(sh) { if (!CUSHADOW || !sh.fragmentShader.includes('#include <lights_fragment_end>')) return;
  Object.assign(sh.uniforms, { uCuMap: CUSH.map, uCuSh: CUSH.sh, uCuGeo: CUSH.geo, uCuSun: CUSH.sun }); sh.fragmentShader = '#define YH_CUSH 1\n' + sh.fragmentShader; }
