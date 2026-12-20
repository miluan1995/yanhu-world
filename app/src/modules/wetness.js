// modules/wetness.js — Physically-based wet roads, sidewalks, plazas & raindrop ripples (MIT, self-authored)
// Inspired by EnglandRPG's real-time rain/wet-surface studies, adapted to Three.js forward rendering:
//  - Zero external textures, zero runtime cost when dry (single uniform early-out uWet > 0.001).
//  - Porosity albedo darkening, GGX roughness drop, world-space depression puddle mask (integer hash,
//    no ±12 km sin shimmer), view-space flat puddle normals + concentric expanding raindrop ripples,
//    and grazing Fresnel indirect specular reflection lift for sky / night lamp pools.
//  - Controls: ?wet=0 disables; ?wet=<0..1> pins explicit wetness; ?wetrip=0 disables ripples during override.

const Q = typeof location !== 'undefined' ? new URLSearchParams(location.search) : new URLSearchParams();
const _rawWet = Q.get('wet');
export const WET_ENABLED = _rawWet !== '0';
const _parsedOverride = (_rawWet !== null && _rawWet !== '' && Number.isFinite(+_rawWet))
  ? Math.max(0, Math.min(1, +_rawWet))
  : null;
const WET_RIP_OFF = Q.get('wetrip') === '0';

let wetOverride = _parsedOverride;
let _snappedOnce = false;

export const WET_U = {
  uWet: { value: 0 },
  uWetTime: { value: 0 },
  uWetRain: { value: 0 },
};

function clamp01(v) {
  return v < 0 ? 0 : (v > 1 ? 1 : v);
}

/**
 * Pure helper mapping weather state to target surface wetness (0..1).
 */
export function computeTargetWetness({ rain = 0, storm = false, fog = false, snow = false } = {}) {
  if (storm) return 1.0;
  if (rain > 0.05) return Math.max(0.45, Math.min(0.95, rain * 1.05));
  if (fog) return 0.28;
  if (snow) return 0.0;
  return 0.0;
}

export function setWetnessOverride(v) {
  if (v === null || v === undefined) {
    wetOverride = null;
  } else if (Number.isFinite(+v)) {
    wetOverride = clamp01(+v);
  }
  _snappedOnce = false;
  return wetOverride;
}

export function getWetnessOverride() {
  return wetOverride;
}

/**
 * Advances shared wetness uniforms once per frame.
 */
export function updateWetness(dt, { rain = 0, storm = false, fog = false, snow = false, frozen = false } = {}) {
  if (!WET_ENABLED) {
    WET_U.uWet.value = 0;
    WET_U.uWetRain.value = 0;
    publishWet();
    return WET_U.uWet.value;
  }
  const hasOverride = wetOverride !== null;
  const targetWet = hasOverride ? wetOverride : computeTargetWetness({ rain, storm, fog, snow });
  const stepDt = Math.min(Math.max(dt || 0.016, 0.001), 0.05);

  if (frozen || hasOverride || !_snappedOnce) {
    WET_U.uWet.value = targetWet;
    _snappedOnce = true;
  } else {
    const cur = WET_U.uWet.value;
    const tau = targetWet > cur ? 12.0 : 35.0;
    const a = 1 - Math.exp(-stepDt / tau);
    const next = cur + (targetWet - cur) * a;
    WET_U.uWet.value = Math.abs(targetWet - next) < 0.001 ? targetWet : next;
  }

  let targetRain = storm ? 1.0 : clamp01(rain || 0);
  if (targetRain < 0.01 && hasOverride && wetOverride >= 0.7 && !WET_RIP_OFF) {
    targetRain = 0.65;
  }
  WET_U.uWetRain.value = targetRain;

  if (frozen && targetRain > 0.01) {
    WET_U.uWetTime.value = 1.7;
  } else if (!frozen && targetRain > 0.01) {
    WET_U.uWetTime.value += stepDt;
  }

  publishWet();
  return WET_U.uWet.value;
}

function publishWet() {
  if (typeof window === 'undefined') return;
  window.__yhWet = {
    enabled: WET_ENABLED,
    wet: +WET_U.uWet.value.toFixed(3),
    rain: +WET_U.uWetRain.value.toFixed(3),
    override: wetOverride,
    setOverride: setWetnessOverride,
  };
}

export function wetModeOf(kind) {
  if (kind === 'paving') return 1;
  if (kind === 'ground') return 2;
  return 0; // asphalt
}

const WET_PARS = `
uniform float uWet;
uniform float uWetTime;
uniform float uWetRain;
uniform float uWetMode;
varying vec3 vWetW;
varying vec3 vWetN;

uint yhWetH( ivec2 p ) {
  uint h = ( uint( p.x ) * 1597334673u ) ^ ( uint( p.y ) * 3812015801u );
  h ^= h >> 16;
  h *= 0x7feb352du;
  h ^= h >> 15;
  h *= 0x846ca68bu;
  h ^= h >> 16;
  return h;
}
float yhWetR( ivec2 p ) { return float( yhWetH( p ) >> 8 ) / 16777216.0; }
float yhWetN( vec2 p ) {
  vec2 i = floor( p );
  vec2 f = p - i;
  f = f * f * ( 3.0 - 2.0 * f );
  ivec2 c = ivec2( i );
  return mix(
    mix( yhWetR( c ), yhWetR( c + ivec2( 1, 0 ) ), f.x ),
    mix( yhWetR( c + ivec2( 0, 1 ) ), yhWetR( c + ivec2( 1, 1 ) ), f.x ),
    f.y
  );
}
vec2 yhWetRingCell( vec2 wp, float pitch, float t, float salt ) {
  vec2 g = wp / pitch;
  vec2 cell = floor( g );
  ivec2 ic = ivec2( cell );
  float seed = yhWetR( ic + ivec2( int( salt ), int( salt * 3.0 ) ) );
  float ox = 0.22 + 0.56 * yhWetR( ic + ivec2( 17 + int( salt ), 9 ) );
  float oz = 0.22 + 0.56 * yhWetR( ic + ivec2( 5, 29 + int( salt ) ) );
  vec2 d = fract( g ) - vec2( ox, oz );
  float dist = length( d );
  float phase = fract( t * 0.85 + seed );
  float radius = phase * 0.44;
  float band = dist - radius;
  float env = ( 1.0 - phase ) * smoothstep( 0.0, 0.06, phase ) * exp( -band * band * 260.0 );
  float slope = -sin( band * 72.0 ) * env;
  return dist > 1e-4 ? ( d / dist ) * slope : vec2( 0.0 );
}
vec2 yhWetRipple( vec2 wp, float t ) {
  return yhWetRingCell( wp, 0.78, t, 3.0 ) + 0.8 * yhWetRingCell( wp + vec2( 0.37, 0.59 ), 1.31, t * 0.92, 11.0 );
}
`;

const WET_ROUGH_FRAG = `
float yhWetPud = 0.0;
float yhWetLoc = 0.0;
if ( uWet > 0.001 ) {
  float yhUpM = smoothstep( 0.78, 0.95, vWetN.y );
  yhWetLoc = uWet * yhUpM;
  vec2 yhWp = vWetW.xz;
  float yhMacro = yhWetN( yhWp * 0.085 ) * 0.62 + yhWetN( yhWp * 0.27 + vec2( 13.7, 7.1 ) ) * 0.38;
  float yhThr = mix( 0.90, uWetMode > 1.5 ? 0.56 : 0.42, yhWetLoc );
  yhWetPud = smoothstep( yhThr, yhThr + 0.14, yhMacro ) * smoothstep( 0.18, 0.52, yhWetLoc );
  float yhDarkK = uWetMode < 0.5 ? 0.46 : ( uWetMode < 1.5 ? 0.56 : 0.64 );
  diffuseColor.rgb *= mix( 1.0, yhDarkK, clamp( yhWetLoc * 0.85 + yhWetPud * 0.28, 0.0, 1.0 ) );
  float yhDampR = uWetMode < 0.5 ? 0.24 : ( uWetMode < 1.5 ? 0.30 : 0.44 );
  float yhPudR = uWetMode < 0.5 ? 0.035 : ( uWetMode < 1.5 ? 0.055 : 0.09 );
  float yhTargetR = mix( mix( roughnessFactor, yhDampR, yhWetLoc ), yhPudR, yhWetPud );
  roughnessFactor = min( roughnessFactor, yhTargetR );
}
`;

const WET_NORMAL_FRAG = `
if ( yhWetPud > 0.02 ) {
  vec3 yhUpV = normalize( ( viewMatrix * vec4( 0.0, 1.0, 0.0, 0.0 ) ).xyz );
  normal = normalize( mix( normal, yhUpV, yhWetPud * 0.85 ) );
  if ( uWetRain > 0.02 ) {
    float yhRf = ( 1.0 - smoothstep( 18.0, 48.0, length( vViewPosition ) ) ) * uWetRain * yhWetPud;
    if ( yhRf > 0.005 ) {
      vec2 yhRip = yhWetRipple( vWetW.xz, uWetTime );
      vec3 yhRipV = ( viewMatrix * vec4( yhRip.x, 0.0, yhRip.y, 0.0 ) ).xyz;
      normal = normalize( normal + yhRipV * ( yhRf * 0.26 ) );
    }
  }
}
`;

const WET_LIGHTS_END = `
if ( yhWetPud > 0.05 ) {
  float yhNdv = clamp( dot( normal, normalize( vViewPosition ) ), 0.0, 1.0 );
  float yhFr = pow( 1.0 - yhNdv, 4.0 );
  reflectedLight.indirectSpecular *= 1.0 + yhWetPud * ( 0.45 + 0.85 * yhFr );
}
`;

/**
 * Patches a MeshStandard/Physical shader program inside Lighting.register() onBeforeCompile.
 */
export function wetSurfaceHook(sh, kind = 'asphalt') {
  sh.uniforms.uWet = WET_U.uWet;
  sh.uniforms.uWetTime = WET_U.uWetTime;
  sh.uniforms.uWetRain = WET_U.uWetRain;
  sh.uniforms.uWetMode = { value: wetModeOf(kind) };

  sh.vertexShader = sh.vertexShader
    .replace('#include <common>', '#include <common>\nvarying vec3 vWetW;\nvarying vec3 vWetN;')
    .replace(
      '#include <project_vertex>',
      '#include <project_vertex>\nvWetW = ( modelMatrix * vec4( transformed, 1.0 ) ).xyz;\nvWetN = normalize( mat3( modelMatrix ) * objectNormal );'
    );

  sh.fragmentShader = sh.fragmentShader
    .replace('#include <common>', '#include <common>\n' + WET_PARS)
    .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n' + WET_ROUGH_FRAG)
    .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n' + WET_NORMAL_FRAG)
    .replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\n' + WET_LIGHTS_END);
}
