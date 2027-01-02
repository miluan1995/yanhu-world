// 网上盐湖 · physically based daylight + post (realism pass 1, 2026-12-02).
// - Sun colour + sun/sky ratio by elevation: SKY_TABLE ported from EL4CTEO blender-time-of-day scene_mood.py
//   (MIT; measured on Blender 5.2 multiple-scattering sky: horizontal sky irradiance + direct-normal sun, RGB).
// - Sky = three Sky (Preetham + clouds) scaled so its upper-hemisphere radiance matches the table; the same sky
//   (plus a ground bounce disc) is PMREM-filtered into scene.environment, so reflections and ambient agree with
//   what you see.
// - Exposure meters the horizontal illuminance with partial adaptation (dusk stays darker than noon).
// - Fog: Koschmieder extinction k = 3.912 / visibility, applied as exp(-k·d) (not three's exp²), coloured by
//   the sky's own horizon radiance.
// - Desktop: CSM (3 cascades around the camera), GTAO, subtle bloom, AgX via OutputPass. Mobile: AgX + env +
//   fog + no shadows/post (old tier kept).
import * as THREE from 'three';
import { Sky } from 'three/addons/objects/Sky.js';
import { CSM } from 'three/addons/csm/CSM.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { GTAOPass } from 'three/addons/postprocessing/GTAOPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { SunLight } from 'three/addons/lights/SunLight.js';
import { cloudShadowUniforms, CUSHADOW } from './wind.js';   // cloud-1: shared cloud-shadow chunk + uniforms
import { SKY2, S2, S2K, Sky2, S2_FOG_PARS, s2Uniforms } from './skylut.js';   // sky-1: Hillaire LUT sky + aerial perspective (?sky2=1)
import { LAMPN } from './modules/lightpool.js';   // look-3: street-lamp light on instanced props at night
import { wetSurfaceHook } from './modules/wetness.js';

// pass 2 · AO darkens indirect light only (scottstts / 0xDarkMatter render-pipeline.md §6, MIT — method).
// Quick form: GTAO runs as a texture only; this pass applies it luminance-weighted (lit pixels — mostly direct
// sun — are barely touched, dim pixels — mostly sky/indirect — get the full AO), fades it out 250→500 m and
// skips the sky. Replaces GTAOPass's own blend that multiplied the whole frame (sunlit walls went grey).
const AOComposite = {
  uniforms: { tDiffuse: { value: null }, tAO: { value: null }, tDepth: { value: null }, cameraNear: { value: 0.3 }, cameraFar: { value: 6000 },
    exposure: { value: 1 }, strength: { value: 0.9 }, showAO: { value: 0 } },
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }',
  fragmentShader: `#include <packing>
    uniform sampler2D tDiffuse, tAO, tDepth; uniform float cameraNear, cameraFar, exposure, strength, showAO; varying vec2 vUv;
    void main() {
      vec4 c = texture2D(tDiffuse, vUv);
      float d = texture2D(tDepth, vUv).x;
      if (d >= 0.99999) { gl_FragColor = c; return; }                       // sky
      float z = -perspectiveDepthToViewZ(d, cameraNear, cameraFar);
      float ao = texture2D(tAO, vUv).r;
      float L = dot(c.rgb, vec3(0.2126, 0.7152, 0.0722)) * exposure;          // ≈ display brightness before AgX
      float w = 0.95 * (1.0 - 0.8 * smoothstep(0.16, 0.85, L));               // bright (sunlit) pixels keep their light
      w *= 1.0 - smoothstep(250.0, 500.0, z);
      gl_FragColor = vec4(c.rgb * mix(1.0, ao, w * strength), c.a);
      if (showAO > 0.5) gl_FragColor = vec4(vec3(mix(1.0, ao, w * strength)) / max(exposure, 1e-3) * 0.7, 1.0);   // ?view=ao: applied AO factor
    }` };

// r2 (salt-lake strip, 2026-12-02) · display-space colour grade after AgX/sRGB (OutputPass). Own code. AgX alone leaves
// the frame low-contrast and desaturated vs the 屿境 target stills (causeway p50 100 vs 123, sat 0.20 vs 0.37, 8×8
// local contrast 1.4 vs 5.4). Order: 1.5 px unsharp (local contrast) → S-curve about a pivot → shadow crush + cool
// toe → greens pushed toward olive → saturation → tiny dither grain. Every term has a URL knob; ?grade=0 off.
const GradeShader = {
  // defaults = r2 pick (variant E2 + vibrance); r3: crush 0.02 → 0 and a 0.035 toe lift (?glift=)
  uniforms: { tDiffuse: { value: null }, res: { value: new THREE.Vector2(1024, 576) }, sharp: { value: 0.9 }, con: { value: 1.25 },
    pivot: { value: 0.42 }, shoulder: { value: 1.0 }, crush: { value: 0.0 }, lift: { value: 0.035 }, cool: { value: 0.02 }, olive: { value: 0.35 }, sat: { value: 1.4 }, vib: { value: 0.5 }, grain: { value: 0.012 } },
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }',
  fragmentShader: `uniform sampler2D tDiffuse; uniform vec2 res; uniform float sharp, con, pivot, shoulder, crush, lift, cool, olive, sat, vib, grain; varying vec2 vUv;
    float h12(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
    void main() {
      vec2 px = 1.5 / res;
      vec3 c = texture2D(tDiffuse, vUv).rgb;
      vec3 bl = 0.25 * (texture2D(tDiffuse, vUv + vec2(px.x, 0.)).rgb + texture2D(tDiffuse, vUv - vec2(px.x, 0.)).rgb
                      + texture2D(tDiffuse, vUv + vec2(0., px.y)).rgb + texture2D(tDiffuse, vUv - vec2(0., px.y)).rgb);
      c = max(c + sharp * (c - bl), 0.0);
      float L = dot(c, vec3(0.2126, 0.7152, 0.0722));
      // S-curve: linear gain about the pivot, rolled off smoothly into 0 and 1
      float Lc = pivot + (L - pivot) * con;
      Lc = mix(Lc, smoothstep(0.0, 1.0, clamp(Lc, 0.0, 1.0)), 0.25);
      // r4 highlight shoulder: above 'shoulder' roll off with tanh so cloud tops / bright mirror stop near p99 ≈ 0.87–0.92
      // (targets 220–239) instead of clipping; 1.0 = off (city)
      if (shoulder < 0.999 && Lc > shoulder) Lc = shoulder + (1.0 - shoulder) * tanh((Lc - shoulder) / (1.0 - shoulder));
      Lc = clamp(Lc, 0.0, 1.0);
      c *= Lc / max(L, 1e-4);
      float sh = 1.0 - smoothstep(0.0, 0.32, Lc);                      // shadow weight
      c = max(c - crush * sh, 0.0) + cool * sh * vec3(-0.6, 0.1, 0.8) * Lc;
      // r3 toe lift: r2 crushed p1 to 4–6 vs the targets' 13–33; raise the floor with a faint teal-green tint (reference shadows #112019/#152527, offline reference not in repo)
      c = lift * vec3(0.85, 1.0, 0.98) + c * (1.0 - lift);
      // greens → olive: where G dominates, lift R a little and pull B (yellower, less teal) 【估】 after 屿境 ponds
      float gm = clamp((c.g - max(c.r, c.b)) * 6.0, 0.0, 1.0);
      c += olive * gm * vec3(0.06, -0.005, -0.05) * (0.3 + Lc);
      float L2 = dot(c, vec3(0.2126, 0.7152, 0.0722));
      // saturation + vibrance: vib > 0 boosts muted pixels more than already-saturated ones (keeps a navy zenith from going inky)
      float sv = (max(c.r, max(c.g, c.b)) - min(c.r, min(c.g, c.b))) / max(max(c.r, max(c.g, c.b)), 1e-4);
      c = mix(vec3(L2), c, max(sat + vib * (0.45 - sv), 0.0));
      c += grain * (h12(gl_FragCoord.xy) - 0.5);
      gl_FragColor = vec4(clamp(c, 0.0, 1.0), 1.0);
    }` };
const VIEW = new URLSearchParams(location.search).get('view') || '';          // pass 2 debug views: albedo | clay | nopost
const SKYP1 = new URLSearchParams(location.search).get('sky') === 'p1';
const QS = new URLSearchParams(location.search), SL = QS.get('sl') !== '0';
const COLD_OPT = QS.get('coldopt') !== '0';
// r4 picks (runs sA/sB/sC/V1/V2/xE/xN/xV, see work notes): haze .8, horizon band .7, view gain 3.5 on the anti-solar side,
// exposure 1.1, grade saturation 1.25 (platform sat .35 → target .18)
// r7: hero day = the causeway target (user rule; platform/junction stills are a hazier day — live haze now comes from the AOD,
// weather.js). Milky veil .8 → .2 and horizon band .7 → .1: runs c0/c2 showed turbidity/haze only move brightness, the band
// over direction.y < .32 (all the sky the review cameras see) held the sky tiles at sat .17 vs .32–.60 (d1: .25 → .32 frame)
const SL_SKY = { cy: 0.6, hz: 0.2, hzn: 0.1, hzng: 1.0, zl: 1, view: 3.5, shoulder: 0.75, expo: 1.1, sat: 1.25 };
// r2 exposure: noon frames measured ~20 % darker than the targets (p50 100 vs 123). EXPO scales the metered
// exposure (0.72 before r2); ?expo= to override. Salt-lake strip gets its own default (bright summer haze-free day).
const EXPO = +(QS.get('expo') || (SL ? SL_SKY.expo : 0.96));   // a1-one-view: main's player value
const GRADE = QS.get('grade') ? QS.get('grade') !== '0' : SL;   // r2: on for the salt-lake strip; city opt-in (?grade=1) until it is validated there
// r4 salt-lake sky defaults (pale hazy summer blue, white-grey horizon); ?skyhz= ?skyhzn= ?skyhzng= override
const SUNMODE = new URLSearchParams(location.search).get('sun') || 'csm';      // pass 2 A/B: csm | sunlight (r187 SunLight)

// elevation°, sky horizontal irradiance RGB, sun direct-normal irradiance RGB
const SKY_TABLE = [
  [-12, [0.00052, 0.00434, 0.02001], [0, 0, 0]], [-9, [0.00134, 0.01087, 0.05], [0, 0, 0]],
  [-6, [0.0056, 0.02903, 0.12731], [0, 0, 0]], [-4, [0.04899, 0.08454, 0.27704], [0, 0, 0]],
  [-2, [0.37054, 0.38863, 0.76517], [0, 0, 0]], [0, [1.22718, 1.29752, 1.90794], [4.0847, 0.5232, 0.0]],
  [1, [1.72506, 1.96472, 2.74431], [17.8917, 3.9918, 0.0]], [2, [2.18728, 2.69088, 3.72502], [33.7886, 10.5753, 0.0666]],
  [4, [2.97495, 4.12061, 5.93637], [61.1676, 27.8893, 4.5117]], [6, [3.61373, 5.3837, 8.18156], [81.6948, 45.2236, 12.9207]],
  [10, [4.57352, 7.33074, 11.97798], [108.1851, 72.2033, 32.4792]], [15, [5.4053, 8.96377, 15.17675], [126.7271, 93.6768, 53.019]],
  [20, [6.01476, 10.11608, 17.36756], [137.6212, 107.1634, 68.0404]], [30, [6.90652, 11.77815, 20.50427], [149.517, 122.6031, 87.2194]],
  [45, [7.84406, 13.52765, 23.82461], [157.6205, 133.5704, 102.1744]], [60, [8.48658, 14.73384, 26.12468], [161.3662, 138.7539, 109.6074]],
  [90, [9.00377, 15.70996, 27.99332], [163.7695, 142.0494, 114.3969]],
];
const lum = (c) => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
export function skyAt(elDeg) {
  const T = SKY_TABLE;
  if (elDeg <= T[0][0]) return { sky: T[0][1], sun: T[0][2] };
  for (let i = 1; i < T.length; i++) if (elDeg <= T[i][0]) {
    const [e0, s0, d0] = T[i - 1], [e1, s1, d1] = T[i], t = (elDeg - e0) / (e1 - e0);
    return { sky: s0.map((v, k) => v + (s1[k] - v) * t), sun: d0.map((v, k) => v + (d1[k] - v) * t) };
  }
  return { sky: T.at(-1)[1], sun: T.at(-1)[2] };
}
const SUN45 = lum(SKY_TABLE[14][2]);
const SUN_I = 3.2;            // three.js sun intensity at 45° elevation (scene units; only ratios matter)
const K = SUN_I / SUN45;      // table → scene units
const GROUND_ALBEDO = 0.22;   // grey paving / asphalt mix around the plaza 【估】

// Koschmieder fog as exp(-k d): patch the FOG_EXP2 branch once (applies to every built-in material).
THREE.ShaderChunk.fog_fragment = THREE.ShaderChunk.fog_fragment.replace(
  'float fogFactor = 1.0 - exp( - fogDensity * fogDensity * vFogDepth * vFogDepth );',
  'float fogFactor = 1.0 - exp( - fogDensity * max( vFogDepth, 0.0 ) );');
// r6 (?sl=1): height-dependent haze. The boundary-layer aerosol thins with height (scale height HS 【估 1.2 km, summer】), so
// the optical depth of a ray is k0·d·(e^-a − e^-b)/(b − a) with a, b the camera / fragment heights above the lake in HS
// units (k0 = 3.912 / visibility at lake level). The 中条山 crest and the cumulus sit in clearer air than the plain; looking
// down from a drone the path stays in the dense layer. Replaces the per-mesh fog fudges as the shared model (?hfog=0 off,
// ?hfog=<metres> scale height).
const HFOG = SL ? +(QS.get('hfog') ?? 1200) : 0;
if (HFOG > 0) {
  const HREF = -44.25;   // lake level, local metres (data/saltlake/meta.json water_level)
  THREE.ShaderChunk.fog_pars_vertex = THREE.ShaderChunk.fog_pars_vertex.replace('varying float vFogDepth;', 'varying float vFogDepth; varying float vFogY;');
  THREE.ShaderChunk.fog_vertex = THREE.ShaderChunk.fog_vertex.replace('vFogDepth = - mvPosition.z;',
    'vFogDepth = - mvPosition.z; vFogY = cameraPosition.y + ( transpose( mat3( viewMatrix ) ) * mvPosition.xyz ).y;');
  THREE.ShaderChunk.fog_pars_fragment = THREE.ShaderChunk.fog_pars_fragment.replace('varying float vFogDepth;',
    `varying float vFogDepth; varying float vFogY;
  #define YH_HFOG 1
  float yhFogF( float h0, float h1 ) { float a = max( h0 - (${HREF.toFixed(2)}), 0.0 ) / ${HFOG.toFixed(1)}, b = max( h1 - (${HREF.toFixed(2)}), 0.0 ) / ${HFOG.toFixed(1)};
    float d = b - a; return abs( d ) < 1e-3 ? exp( - a ) : ( exp( - a ) - exp( - b ) ) / d; }`);
  THREE.ShaderChunk.fog_fragment = THREE.ShaderChunk.fog_fragment.replace('float fogFactor = 1.0 - exp( - fogDensity * max( vFogDepth, 0.0 ) );',
    'float fogFactor = 1.0 - exp( - fogDensity * max( vFogDepth, 0.0 ) * yhFogF( cameraPosition.y, vFogY ) );');
}

// atmo-grade-1 (?sl=1, ?atmo=0 off = v0.24 look) · one atmosphere source. The metered sky horizon radiance (_calibrate) is
// the single colour every haze consumer reads through the shared uniforms in ATMO: the scene fog (Koschmieder + height
// haze above), the 中条山/skyline backdrop veil (saltlake.js far material, ATMO.farTint), the ground-mist sheets over the
// brine (saltlake.js) and the cloud deck (scene fog). Added on the fog path: a forward-scatter lobe toward the sun
// (Henyey-Greenstein-like pow(cosθ, g), sun colour × ?ascat=) so the haze in the sun's direction is warmer and brighter.
// Display grade after it: AtmoGradeShader (split-tone, hue-selective saturation, levels) — own code.
export const ATMO_ON = SL && QS.get('atmo') !== '0';
// look-3: haze takes the photo's far-range hue (luminance .24); look-4 (RESEARCH.md A1, runevision 2025: mid-distance air is deep
// blue, not the pale horizon colour): 60 % → 100 % — the horizon's grey in the in-scatter was the far range's red floor
const FARHUE = new THREE.Color(0.0094, 0.288, 0.443), VHUE = 1;
const NIGHT_FILL = 0.3, NIGHT_MOON = 0.34;   // night-fill: hemisphere / moon floor × lampK (were 1.9 / 0.85, constructor comment)
const NIGHT_FILL_DEEP = 0.24, NIGHT_MOON_DEEP = 0.20;   // PR #187: deep-night only (el < 0° via nightK) lift for dark gaps; 0.0 at dusk/noon
const NEV = 3;   // look-4: night exposure compensation, stops at sun −10° (exposure() below)
export const ATMO = { on: ATMO_ON, horizon: { value: new THREE.Color(0.6, 0.65, 0.7) }, farTint: { value: new THREE.Color(0.24, 0.27, 0.28) },
  sunDir: { value: new THREE.Vector3(0, 1, 0) }, sunScat: { value: new THREE.Color(0, 0, 0) }, scatG: { value: +(QS.get('ascatg') ?? 6) },
  scat: +(QS.get('ascat') ?? 0.35), farMix: +(QS.get('afarmix') ?? 1), mist: +(QS.get('amist') ?? 0.14) };
if (typeof window !== 'undefined') window.__yhAtmo = ATMO;
if (ATMO_ON) {
  THREE.ShaderChunk.fog_pars_vertex = THREE.ShaderChunk.fog_pars_vertex.replace('varying float vFogDepth;', 'varying float vFogDepth; varying vec3 vAtmoDir;');
  THREE.ShaderChunk.fog_vertex = THREE.ShaderChunk.fog_vertex.replace('vFogDepth = - mvPosition.z;',
    'vFogDepth = - mvPosition.z; vAtmoDir = transpose( mat3( viewMatrix ) ) * mvPosition.xyz;');
  THREE.ShaderChunk.fog_pars_fragment = THREE.ShaderChunk.fog_pars_fragment.replace('varying float vFogDepth;',
    'varying float vFogDepth; varying vec3 vAtmoDir; uniform vec3 uAtmoSunDir; uniform vec3 uAtmoScat; uniform float uAtmoG;');
  // materials that never get the uniforms (not registered) read zeros → no lobe; max(g, 1) avoids pow(0, 0)
  THREE.ShaderChunk.fog_fragment = THREE.ShaderChunk.fog_fragment.replace('gl_FragColor.rgb = mix( gl_FragColor.rgb, fogColor, fogFactor );',
    'vec3 yhFc = fogColor + uAtmoScat * pow( max( dot( normalize( vAtmoDir ), uAtmoSunDir ), 0.0 ), max( uAtmoG, 1.0 ) );\n\tgl_FragColor.rgb = mix( gl_FragColor.rgb, yhFc, fogFactor );');
}
// sky-1 (?sky2=1, skylut.js): the fog path of every material gains the aerial perspective of the LUT atmosphere — colour·T + S from
// the AP volume (≤ 16 km) completed toward the sky-view in-scatter beyond — mixed in by uS2Amt (salt-lake zone × daylight, like
// AtmoGrade/ex2; city and dusk keep the legacy chain). It replaces, under that weight, Koschmieder + height haze + the forward lobe
// above (and, in saltlake.js, the backdrop veil, the deck's clear-air fog and the ground mist). Materials without s2Uniforms() keep the legacy fog (no sampler declared, sky-1e).
if (SKY2 && ATMO_ON) {
  THREE.ShaderChunk.fog_pars_fragment = THREE.ShaderChunk.fog_pars_fragment + S2_FOG_PARS;
  THREE.ShaderChunk.fog_fragment = THREE.ShaderChunk.fog_fragment.replace('#ifdef USE_FOG', '#ifdef USE_FOG\n\tvec3 yhS2Pre = gl_FragColor.rgb;')
    .replace('gl_FragColor.rgb = mix( gl_FragColor.rgb, yhFc, fogFactor );',
      'gl_FragColor.rgb = mix( gl_FragColor.rgb, yhFc, fogFactor );\n#ifdef YH_SKY2\n\tif ( uS2Amt > 0.0 ) gl_FragColor.rgb = mix( gl_FragColor.rgb, yhS2Cap( gl_FragColor.rgb, yhS2( yhS2Pre, vAtmoDir ) ), uS2Amt * yhS2W( vAtmoDir ) );\n#endif\n');   // sky-1e: only with s2Uniforms (YH_S2U)
}
// Display-space grade after GradeShader (inputs/outputs sRGB 0–1). Tuned offline against the 屿境 stills on ?agrade=0
// renders of the solved cameras (work notes; the stills stay local). ?agrade=0 = identity; every term has an ag* knob.
// hsv(): the common branchless rgb→hsv formulation (Sam Hocevar's public snippet, WTFPL); everything else own code.
const AtmoGradeShader = {
  uniforms: { tDiffuse: { value: null }, blk: { value: 0.0 }, wht: { value: 1.0 }, gam: { value: 1.0 }, stS: { value: 0.0 }, stH: { value: 0.0 },
    sat: { value: 1.0 }, satG: { value: 1.0 }, satB: { value: 1.0 }, hueG: { value: 0.0 }, amt: { value: 1.0 },
    tDepth: { value: null }, hasD: { value: 0 }, cNear: { value: 0.3 }, cFar: { value: 6000 }, pInv: { value: new THREE.Matrix4() }, cWorld: { value: new THREE.Matrix4() },
    farAmt: { value: 0 }, fD0: { value: 2500 }, fD1: { value: 5000 }, fWL: { value: -44.25 },
    tMir: { value: null }, mTex: { value: new THREE.Matrix4() }, mfAmt: { value: 0 }, g3ag: { value: 0 }, g3h: { value: new THREE.Vector2(16, 28) } },
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }',
  fragmentShader: `uniform sampler2D tDiffuse; uniform float blk, wht, gam, stS, stH, sat, satG, satB, hueG, amt; varying vec2 vUv;
    uniform sampler2D tDepth; uniform float hasD, cNear, cFar, farAmt, fD0, fD1, fWL; uniform mat4 pInv, cWorld; uniform sampler2D tMir; uniform mat4 mTex; uniform float mfAmt; uniform float g3ag; uniform vec2 g3h;
    vec3 hsv(vec3 c){ vec4 K = vec4(0., -1./3., 2./3., -1.); vec4 p = mix(vec4(c.bg, K.wz), vec4(c.gb, K.xy), step(c.b, c.g));
      vec4 q = mix(vec4(p.xyw, c.r), vec4(c.r, p.yzx), step(p.x, c.r)); float d = q.x - min(q.w, q.y);
      return vec3(abs(q.z + (q.w - q.y) / (6. * d + 1e-10)), d / (q.x + 1e-10), q.x); }
    float bump(float h, float c, float w){ float d = abs(fract(h - c + 0.5) - 0.5); return 1.0 - smoothstep(0.0, w, d); }
    void main() {
      vec3 c0 = texture2D(tDiffuse, vUv).rgb, c = c0;
      c = clamp((c - blk) / max(wht - blk, 1e-3), 0.0, 1.0);                       // levels
      float L = dot(c, vec3(0.2126, 0.7152, 0.0722));
      c *= pow(max(L, 1e-4), gam) / max(L, 1e-4);                                  // mid-tone gamma on luminance
      L = clamp(dot(c, vec3(0.2126, 0.7152, 0.0722)), 0.0, 1.0);
      float ws = (1.0 - L) * (1.0 - L), wh = L * L;                                // split-tone: cool blue-grey shadows, warm highlights
      c += stS * ws * vec3(-0.55, 0.05, 0.5) + stH * wh * vec3(0.5, 0.12, -0.62);
      vec3 h = hsv(max(c, 0.0));
      float wG = bump(h.x, 0.21, 0.09) * smoothstep(0.04, 0.15, h.y);              // yellow-green → olive ponds / turf
      float wB = bump(h.x, 0.54, 0.08) * smoothstep(0.03, 0.12, h.y);              // cyan–blue-grey → mirror water / sky
      c += hueG * wG * vec3(0.05, 0.0, -0.035);                                    // push greens toward olive
      float L2 = dot(c, vec3(0.2126, 0.7152, 0.0722));
      c = mix(vec3(L2), c, sat * (1.0 + (satG - 1.0) * wG + (satB - 1.0) * wB));
      // look-4: far land (中条山 + the plain beyond the lake, 2.5 → 5 km, ≥ 5–15 m above the brine; GTAO prepass depth, sky = 1)
      // look-3: sky test d < 1 − 2e-7 (was 1 − 1e-5: with near 0.1 m every pixel past ~10 km read as sky, so the far half of the
      // range was graded grey while its nearer spurs kept their colour — the hard-edged colour blocks on 中条山, causeway_noon)
      // keeps its own colour: the noon fit (sat .7, blue-grey .4) turned the dark teal-green range of the stills pale grey (?agfar=)
      float wF = 0.0, wN = 0.0;
      if (hasD > 0.5 && (farAmt > 0.0 || g3ag > 0.0)) { float d = texture2D(tDepth, vUv).x;
        if (d < 0.9999998) { vec4 vp = pInv * vec4(vUv * 2.0 - 1.0, d * 2.0 - 1.0, 1.0); vp /= vp.w;
          vec3 wp = (cWorld * vec4(vp.xyz, 1.0)).xyz;
          // grass-2 (?gr3=1, ?gr3ag): near vegetation seen from eye level keeps its own colour — the noon fit (yellow-green sat ×.385,
          // hue push to olive, blue split-tone in the shadows) was fitted to the drone stills; it made the eye-level verge colour of
          // D1/13 unreachable for any albedo (work/grass-2/tools/agsim.py). Camera ≤ g3h.x m above the brine (→ 0 at g3h.y), ≤ 40 m (→ 0 at 90 m), yellow-green hues only.
          if (g3ag > 0.0) { vec3 hh = hsv(max(c0, 0.0));
            wN = g3ag * (1.0 - smoothstep(g3h.x, g3h.y, cWorld[3].y - fWL)) * (1.0 - smoothstep(40.0, 90.0, length(vp.xyz))) * bump(hh.x, 0.25, 0.13) * smoothstep(0.06, 0.18, hh.y); }
          if (farAmt > 0.0) wF = smoothstep(fD0, fD1, length(vp.xyz)) * smoothstep(fWL + 5.0, fWL + 15.0, wp.y);
          // look-5 (#37): brine (−1.5…+.15 m about the lake level) that mirrors far land — read from the planar mirror RT's alpha mark (saltlake.js, ?mfag=)
          if (farAmt > 0.0 && mfAmt > 0.0 && wp.y < fWL + 0.15 && wp.y > fWL - 1.5) { vec4 mp = mTex * vec4(wp, 1.0); vec2 muv = mp.xy / mp.w;
            if (muv.x > 0.0 && muv.x < 1.0 && muv.y > 0.0 && muv.y < 1.0) wF = max(wF, mfAmt * clamp(1.0 - texture2D(tMir, muv).a, 0.0, 1.0)); } } }
      gl_FragColor = vec4(mix(c0, clamp(c, 0.0, 1.0), amt * (1.0 - farAmt * wF) * (1.0 - wN)), 1.0);   // amt: zone × daylight (update())
    }` };
// exposure-1 (default on, ?ex2=0 off; IMPOSSIBLE #36/#41) · display-referred tone curve, last pass. The metered EV already puts the drone stills' sky on
// the photo (sky photo/render .98–.99, causeway/platform) — the gap is the mid-tones: land/road/struct read 1.4–1.8× too dark in the
// downward views. One curve on linear luma, hue preserving: Y' = g·Y / (1 + (g−1)·(Y/Yw)^p) — gain g in the shadows/mids, 1 at Yw,
// a soft shoulder above (sky, clouds, bright brine held). Channels that clip slide toward their luma (no hue skew). Same zone × daylight
// weight as AtmoGrade (salt-lake band, sun 3° → 20°): applied city-wide it moved temple/street/citywide .04–.24 FLIP (offline sim,
// work/exposure-1). Pick g 1.2 / Yw .48 / p 2.5 (most robust of 36 on the 8 gate stills). Knobs ?ex2g ?ex2w ?ex2p ?ex2amt. Own code.
const EX2 = SL && QS.get('ex2') !== '0';   // default on since exposure-1 (GPU gate vs main 196755c); ?ex2=0 = old
const Ex2Shader = {
  uniforms: { tDiffuse: { value: null }, g: { value: 1.2 }, Yw: { value: 0.48 }, p: { value: 2.5 }, amt: { value: 1.0 } },
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }',
  fragmentShader: `uniform sampler2D tDiffuse; uniform float g, Yw, p, amt; varying vec2 vUv;
    vec3 dec(vec3 c){ return mix(c / 12.92, pow((c + 0.055) / 1.055, vec3(2.4)), step(vec3(0.04045), c)); }
    vec3 enc(vec3 c){ return mix(c * 12.92, 1.055 * pow(max(c, 0.0), vec3(1.0 / 2.4)) - 0.055, step(vec3(0.0031308), c)); }
    void main() {
      vec3 c = clamp(texture2D(tDiffuse, vUv).rgb, 0.0, 1.0);
      if (amt <= 0.0) { gl_FragColor = vec4(c, 1.0); return; }
      vec3 l = dec(c); float Y = max(dot(l, vec3(0.2126, 0.7152, 0.0722)), 1e-5);
      float f = g * Y / (1.0 + (g - 1.0) * pow(Y / Yw, p));
      vec3 o = l * (1.0 + amt * (f / Y - 1.0));
      float Lo = dot(o, vec3(0.2126, 0.7152, 0.0722)), m = max(o.r, max(o.g, o.b));
      if (m > 1.0) o = Lo + (o - Lo) * clamp((1.0 - Lo) / max(m - Lo, 1e-5), 0.0, 1.0);
      gl_FragColor = vec4(enc(clamp(o, 0.0, 1.0)), 1.0);
    }` };
// atmo-grade-1 fit (8 salt-lake review shots, FLIP + a guard keeping p1/p50/p99/sat near the stills; mean .5159 → .4935
// offline): mids up (gam .85), slight black/white levels, cool shadows (stS .12) — and cool, not warm, highlights (stH −.1:
// the stills' cloud/sky highlights are blue-grey), overall sat .7 with greens .55 and blue-grey .4 of that, greens nudged
// off yellow (hueG −.3). blk ≤ .02 keeps the platform/eye darks (p1 8 vs still 14; .04 crushed them to 1).
const AG_FAR = 1;   // look-4: far-land grade exemption (?agfar=, 0 = c956db9; on since look-4 C)
const AG_DEF = { blk: 0.02, wht: 0.97, gam: 0.85, stS: 0.12, stH: -0.1, sat: 0.7, satG: 0.55, satB: 0.4, hueG: -0.3 };

// debug views (pass 2, skill validation step): albedo = base colour only, unlit, no post; clay = textures off,
// 0.5 grey, normal lighting + post. Applied per mesh as materials get registered (GLBs register on load).
const _vo = new WeakMap();
function viewOverride(o, m) {
  const arr = Array.isArray(o.material);
  const swap = (mm) => {
    if (_vo.has(mm)) return _vo.get(mm);
    const n = VIEW === 'albedo'
      ? new THREE.MeshBasicMaterial({ fog: false, map: mm.map || null, color: mm.color, vertexColors: mm.vertexColors, side: mm.side, alphaTest: mm.alphaTest, transparent: mm.transparent })
      : new THREE.MeshStandardMaterial({ color: 0x808080, roughness: 0.9, side: mm.side });   // 0x808080 sRGB ≈ 0.22 linear albedo
    if (VIEW === 'albedo') n.toneMapped = false;
    _vo.set(mm, n); return n;
  };
  o.material = arr ? o.material.map(swap) : swap(m);
}

export class Lighting {
  constructor(renderer, scene, camera, { mobile = false, quality = 'high' } = {}) {
    Object.assign(this, { renderer, scene, camera, mobile, quality });
    renderer.toneMapping = QS.get('tm') === 'aces' ? THREE.ACESFilmicToneMapping : THREE.AgXToneMapping;   // atmo-grade-1: ?tm=aces exposure/contrast check
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.shadowMap.enabled = !mobile;
    renderer.shadowMap.type = THREE.PCFShadowMap;

    // sky (scaled Preetham + clouds)
    const sky = this.sky = new Sky(); sky.scale.setScalar(20000); scene.add(sky);
    const u = this.su = sky.material.uniforms;
    // pass 2: paler zenith + fewer/thinner clouds (pass-1 zenith read navy, south frame had a brown cloud blob; the photos
    // show a milky, almost white winter haze). ?sky=p1 restores the pass-1 values for A/B.
    const SKYP = SKYP1 ? { T: 7, R: 1.2, cc: 0.25, cd: 0.45 } : { T: 10, R: 0.8, cc: 0.12, cd: 0.22 };
    if (QS.get('skyt')) SKYP.T = +QS.get('skyt'); if (QS.get('skyr')) SKYP.R = +QS.get('skyr');   // r7 test knobs (Preetham turbidity / rayleigh)
    this.skyP = SKYP;
    u.turbidity.value = SKYP.T; u.rayleigh.value = SKYP.R; u.mieCoefficient.value = 0.005; u.mieDirectionalG.value = 0.8;
    if (u.cloudCoverage) { u.cloudCoverage.value = SKYP.cc; u.cloudDensity.value = SKYP.cd; }
    u.skyScale = { value: 1 }; u.skyMax = { value: 1e9 };   // skyMax: clamp the sun disc so bloom/env don't veil the frame (pass-1 fix)
    // pass 2 (round 2): the turbidity/rayleigh change alone left the zenith navy (s3 north_noon). Winter haze over 运城
    // reads milky grey-blue in every reference frame, so lift the upper sky toward a pale grey of its own blue level
    // (energy-ish preserving: target = max(b, luminance) × cool grey). skyHaze 0 = off (?sky=p1). 【估】 strength.
    u.skyHaze = { value: SKYP1 ? 0 : +(QS.get('skyhz') ?? (SL ? SL_SKY.hz : 0.5)) };   // r2: 0.3 on ?sl=1; r4: pale hazy summer blue (SL_SKY)
    // r4 (?sl=1): the summer reference sky is a pale hazy blue with a bright white-grey band over the horizon (offline
    // reference, not in repo); Preetham + haze still read deep navy at the zenith and blue at the horizon. skyHzn lifts
    // the low sky toward a white-grey of the zenith's own brightness × skyHznG (0 = r3 look). The fog colour is metered
    // from this band, so the distant shore/city veil follows. City keeps 0.
    u.skyHzn = { value: SKYP1 ? 0 : +(QS.get('skyhzn') ?? (SL ? SL_SKY.hzn : 0.1)) };   // a1-one-view: main's player value
    u.skyHznG = { value: +(QS.get('skyhzng') ?? SL_SKY.hzng) };
    // r4: zenith lift (upper sky × skyZL relative to the horizon: the hazy reference sky is nearly flat in brightness, the
    // Preetham zenith ~3× darker) and a view-only gain skyView on the visible sky + its mirror image; the env/IBL capture
    // runs with skyView = 1 so ambient light stays calibrated to the irradiance table (?skyzl= ?skyview=)
    u.skyZL = { value: +(QS.get('skyzl') ?? (SL ? SL_SKY.zl : 1)) };
    u.skyView = { value: +(QS.get('skyview') ?? (SL ? SL_SKY.view : 2.6)) };   // a1-one-view: main's player value
    this._baseSkyView = u.skyView.value; this._baseSkyHzn = u.skyHzn.value;
    // night readability floor (4d0c4d7 / d7eab46, 12-14 "night readability": before look-1 there were no lamp pools and streets read
    // black). night-fill (work/night-fill/RESEARCH.md): at 1.9 / 0.85 this floor lit the ground to ≈ 0.08 display luminance, against
    // a lamp-pool peak of ≈ 0.14 that blends by MAX — every pool vanished into one flat blue-grey sheet (f1eye_night, street_night).
    // Studio practice (FC5 SIGGRAPH 2018: brighter blue moon + a minimum ambient; Level Design Book: directional, not flat, ambient)
    // keeps a floor *below* the local lights, so the floor stays but is shaped: the ground (sky colour, up-facing) gets ≈ 1/6 of what
    // it got, so between lamps it falls to ≈ 1/10 of a pool peak; the hemisphere's ground colour is lifted so walls (half sky, half
    // ground) lose less than the ground; and the moon sits low (25°, was 48°) so walls facing it keep a blue edge while the ground
    // gets sin 25°. Colab sweep (fill 0 / 0.35 / 0.2 / 0.12 ×): 0 left the open plaza pitch black, 0.35 still hid the pools.
    this.nightFill = new THREE.HemisphereLight(0x88a8dc, 0x6a7c9a, 0);
    scene.add(this.nightFill);
    this.nightMoon = new THREE.DirectionalLight(0x9ab8e8, 0);
    this.nightMoon.position.set(-57, 42, 71); scene.add(this.nightMoon);
    // r8 (?skycy=, 0 = r7): the causeway hero still's open sky is a deep cyan (sRGB 37/182/211, hue 190°) where Preetham +
    // haze gives a lavender-blue (122/169/206, hue 206°): the target camera's polariser / white balance strips red from the
    // blue sky. View-only like skyView (the env/IBL capture runs with 0, so ambient light is not tinted); its mirror image
    // in the brine follows. Above the horizon band only 【估 strength】. r8: b3 (obody .5) preferred 1, final f1 (obody .3,
    // denser deck) preferred .6 (causeway FLIP .545 → .541) → .6
    u.skyCy = { value: +(QS.get('skycy') ?? (SL ? SL_SKY.cy : 0)) };
    this._baseSkyCy = u.skyCy.value;
    u.skyNight = { value: 0 };
    sky.material.fragmentShader = sky.material.fragmentShader
      .replace('void main() {', 'uniform float skyCy;\nuniform float skyNight;\nuniform float skyScale;\nuniform float skyMax;\nuniform float skyHaze;\nuniform float skyHzn;\nuniform float skyHznG;\nuniform float skyZL;\nuniform float skyView;\nvoid main() {')
      .replace('gl_FragColor = vec4( texColor, 1.0 );', `{ float hz = skyHaze * smoothstep( 0.05, 0.75, direction.y );
        float lv = max( texColor.b, dot( texColor, vec3( 0.2126, 0.7152, 0.0722 ) ) );
        texColor = mix( texColor, vec3( lv ) * vec3( 0.86, 0.93, 1.0 ), hz );
        float hb = skyHzn * ( 1.0 - smoothstep( -0.02, 0.32, direction.y ) );
        texColor = mix( texColor, vec3( max( lv, dot( texColor, vec3( 0.2126, 0.7152, 0.0722 ) ) ) * skyHznG ) * vec3( 0.95, 0.97, 1.0 ), hb );
        // skyView weighted to the anti-solar half: the hazy reference sky away from the sun is nearly as bright as toward it
        float aw = 0.5 - 0.5 * dot( direction, normalize( vSunDirection ) );
        texColor *= mix( 1.0, skyZL, smoothstep( 0.02, 0.6, direction.y ) ) * mix( 1.0, skyView, aw );
        float cy = skyCy * smoothstep( 0.03, 0.35, direction.y );
        texColor *= vec3( 1.0 - 0.75 * cy, 1.0 + 0.06 * cy, 1.0 ); }
      vec3 finalSky = min( texColor * skyScale, vec3( skyMax ) );
      if ( skyNight > 0.0001 ) {
        float ny = clamp( direction.y, 0.0, 1.0 );
        vec3 nZenith = vec3( 0.004, 0.008, 0.024 );
        vec3 nHorizon = vec3( 0.018, 0.026, 0.056 );
        vec3 nCityGlow = vec3( 0.022, 0.016, 0.010 ) * exp( -ny * 10.0 );
        vec3 nightDome = mix( nHorizon, nZenith, smoothstep( 0.0, 0.55, ny ) ) + nCityGlow;
        finalSky = max( finalSky, nightDome * skyNight );
      }
      gl_FragColor = vec4( finalSky, 1.0 );`);
    sky.material.needsUpdate = true;

    // env capture scene: a second Sky sharing uniforms + a ground disc for the bounce
    this.envScene = new THREE.Scene();
    const sky2 = new THREE.Mesh(sky.geometry, sky.material); sky2.scale.setScalar(1000); this.envScene.add(sky2);
    this.groundMat = new THREE.MeshBasicMaterial({ color: 0x404040, side: THREE.DoubleSide, toneMapped: false });
    const gd = new THREE.Mesh(new THREE.CircleGeometry(900, 32), this.groundMat); gd.rotation.x = -Math.PI / 2; gd.position.y = -2; this.envScene.add(gd);
    this.cubeRT = new THREE.WebGLCubeRenderTarget(32, { type: THREE.HalfFloatType });
    this.cubeCam = new THREE.CubeCamera(0.5, 5000, this.cubeRT);
    this.pmrem = new THREE.PMREMGenerator(renderer);
    this.envRT = null; this.lastKey = '';
    if (SKY2 && ATMO_ON) this.sky2 = new Sky2(renderer, scene, sky);   // sky-1: LUT atmosphere + dome over the Sky.js box (env capture keeps Sky.js)
    this._buf = new Uint16Array(32 * 32 * 4);

    // sun: CSM on desktop, a single light on mobile
    // r7 perf (?sl=1): 2 cascades over the same 420 m (?csmc=): the third cascade re-drew ~55 strip casters per frame
    // (platform shadow pass 164 of 451 draws); the strip's shadows that matter (trees, lamps, people, cars) sit < 400 m
    if (!mobile && SUNMODE === 'sunlight') {
      // r187 SunLight: built-in 2-cascade CSM on WebGL, no target; shadow.camera.far = max shadow distance
      const sl = this.sunLight = new SunLight(0xffffff, 1); sl.castShadow = true;
      sl.shadow.mapSize.set(quality === 'low' ? 1024 : 2048, quality === 'low' ? 1024 : 2048);
      sl.shadow.camera.far = 420; sl.shadow.bias = 0; sl.shadow.normalBias = 0.05; scene.add(sl);
    } else if (!mobile) {
      this.csm = new CSM({ maxFar: 420, cascades: +(QS.get('csmc') ?? (SL ? 2 : 3)), mode: 'practical', parent: scene, shadowMapSize: quality === 'low' ? 1024 : 2048,
        lightDirection: new THREE.Vector3(-1, -1, -1).normalize(), camera, lightMargin: 120, lightFar: 900, shadowBias: 0 });   // pass 2: depth bias 0 (−0.00015 × 900 m ≈ 13.5 cm detach); normalBias per cascade texel below
      this.csm.fade = true;
      this._nb();
    } else {
      this.sun = new THREE.DirectionalLight(0xffffff, 1); scene.add(this.sun, this.sun.target);
    }
    scene.fog = new THREE.FogExp2(0xb9c6d2, 3.912 / 15000);
    this.registered = new WeakSet();

    // post (desktop) — wrapped in try/catch so weak/headless WebGL environments degrade cleanly to direct rendering
    if (!mobile && quality !== 'off' && VIEW !== 'nopost' && VIEW !== 'albedo') try {
      const size = renderer.getDrawingBufferSize(new THREE.Vector2());
      const gtaoFix = QS.get('gtaofix') !== '0';
      const msaaSamples = quality === 'low' ? 0 : Math.max(0, Math.min(4, +(QS.get('msaa') ?? (gtaoFix ? 2 : 4))));
      const rt = new THREE.WebGLRenderTarget(size.x, size.y, { type: THREE.HalfFloatType, samples: msaaSamples });
      const comp = this.composer = new EffectComposer(renderer, rt);
      comp.addPass(new RenderPass(scene, camera));
      if (quality !== 'low') {
        const ao = this.gtao = new GTAOPass(scene, camera, size.x, size.y);
        const aoScale = gtaoFix ? Math.max(0.25, Math.min(1, +(QS.get('aoscale') ?? 0.5))) : 1;
        if (aoScale < 0.999) {
          const origSetSize = ao.setSize.bind(ao);
          ao.setSize = (w, h) => origSetSize(Math.max(1, Math.round(w * aoScale)), Math.max(1, Math.round(h * aoScale)));
          ao.setSize(size.x, size.y);
        }
        const halfAo = aoScale < 0.75;
        ao.updateGtaoMaterial({ radius: 1.2, distanceExponent: 1.5, thickness: 1.5, scale: 1.0, samples: halfAo ? 8 : 12 });
        ao.updatePdMaterial({ lumaPhi: 10, depthPhi: 2, normalPhi: 3, radius: halfAo ? 4 : 6, rings: 2, samples: halfAo ? 6 : 8 });
        if (gtaoFix) {
          const origRenderOverride = ao._renderOverride.bind(ao);
          ao._renderOverride = function (rnd, overrideMat, renderTarget, clearColor, clearAlpha) {
            const prevSmAuto = rnd.shadowMap.autoUpdate;
            const prevMwAuto = this.scene.matrixWorldAutoUpdate;
            rnd.shadowMap.autoUpdate = false;
            this.scene.matrixWorldAutoUpdate = false;
            if (typeof window !== 'undefined') window.__yhGtaoPrepass = true;
            try {
              origRenderOverride(rnd, overrideMat, renderTarget, clearColor, clearAlpha);
            } finally {
              if (typeof window !== 'undefined') window.__yhGtaoPrepass = false;
              this.scene.matrixWorldAutoUpdate = prevMwAuto;
              rnd.shadowMap.autoUpdate = prevSmAuto;
            }
          };
        }
        // atmo-grade-1: meshes flagged userData.noAO (the ground-mist sheets: position-only, transparent) stay out of the AO
        // normal/depth prepass — run x_* showed the sheets' missing normals turned AO to ≈0 over all near water (×0.15)
        { const pv = ao._overrideVisibility.bind(ao), useNoAoCache = QS.get('noaocache') !== '0';
          let noAoList = [], noAoTick = 0, noAoChildren = -1;
          const isAncVis = (o) => { let p = o.parent; while (p) { if (!p.visible) return false; p = p.parent; } return true; };
          ao._overrideVisibility = function () {
            const cache = this._visibilityCache;
            if (!useNoAoCache) {
              pv();
              this.scene.traverse(o => { if (o.visible && o.userData.noAO) { o.visible = false; cache.push(o); } });
              return;
            }
            if (!gtaoFix) pv();
            if (this.scene.children.length !== noAoChildren || (noAoTick++ % 30) === 0) {
              noAoList = [];
              this.scene.traverse(o => {
                const hideInAo = gtaoFix
                  ? (o.isPoints || o.isLine || o.isLine2 || o.userData.noAO)
                  : o.userData.noAO;
                if (hideInAo) noAoList.push(o);
              });
              noAoChildren = this.scene.children.length;
              noAoTick = 0;
            }
            for (let i = 0; i < noAoList.length; i++) {
              const o = noAoList[i];
              if (o.parent && o.visible && isAncVis(o)) { o.visible = false; cache.push(o); }
            } }; }

        ao.output = gtaoFix ? GTAOPass.OUTPUT.Off : GTAOPass.OUTPUT.Diffuse;   // pass 2: GTAO only produces the AO texture; AOComposite applies it
        if (gtaoFix) ao.needsSwap = false;
        comp.addPass(ao);
        const ac = this.aoComp = new ShaderPass(AOComposite);
        ac.uniforms.tAO.value = ao.gtaoMap; ac.uniforms.tDepth.value = ao.depthTexture; ac.uniforms.showAO.value = VIEW === 'ao' ? 1 : 0;
        comp.addPass(ac);
      }
      // atmo-grade-1: with ?atmo bloom stays a faint glow on true highlights only (strength .06, threshold 3.0/exposure below)
      this.bloom = new UnrealBloomPass(new THREE.Vector2(size.x, size.y), ATMO_ON ? +(QS.get('abloom') ?? 0.06) : 0.12, 0.5, 4.0);   // pass 2: size arg is reset by addPass anyway (was a no-op size/2)
      if (this.bloom.materialHighPassFilter?.fragmentShader) {
        this.bloom.materialHighPassFilter.fragmentShader = this.bloom.materialHighPassFilter.fragmentShader.replace(
          'vec4 texel = texture2D( tDiffuse, vUv );',
          'vec4 texel = texture2D( tDiffuse, vUv ); texel.rgb = vec3((texel.r >= 0.0 && texel.r < 1e6) ? min(texel.r, 64.0) : 0.0, (texel.g >= 0.0 && texel.g < 1e6) ? min(texel.g, 64.0) : 0.0, (texel.b >= 0.0 && texel.b < 1e6) ? min(texel.b, 64.0) : 0.0);'
        );
        this.bloom.materialHighPassFilter.needsUpdate = true;
      }
      comp.addPass(this.bloom);
      comp.addPass(new OutputPass());
      if (GRADE) {
        const g = this.grade = new ShaderPass(GradeShader); g.uniforms.res.value.copy(size);
        // salt-lake defaults are the r2 picks; city (?grade=1) gets a gentler, unvalidated version 【估】
        const D = SL ? { shoulder: SL_SKY.shoulder, sat: SL_SKY.sat } : { sharp: 0.3, con: 1.08, crush: 0.015, lift: 0.0, cool: 0.01, olive: 0.0, sat: 1.12, grain: 0.008 };
        for (const k of ['sharp', 'con', 'pivot', 'shoulder', 'crush', 'lift', 'cool', 'olive', 'sat', 'vib', 'grain']) {
          const q = QS.get('g' + k); if (q !== null) g.uniforms[k].value = +q; else if (D[k] !== undefined) g.uniforms[k].value = D[k];
        }
        this.gradeBase = { sat: g.uniforms.sat.value, vib: g.uniforms.vib.value, olive: g.uniforms.olive.value, con: g.uniforms.con.value };
        comp.addPass(g);
      }
      if (ATMO_ON && QS.get('agrade') !== '0') {
        const a = this.agrade = new ShaderPass(AtmoGradeShader);
        for (const k in AG_DEF) { const q = QS.get('ag' + k); a.uniforms[k].value = q !== null ? +q : AG_DEF[k]; }
        this.agBase = { sat: a.uniforms.sat.value, satB: a.uniforms.satB.value };   // sky-1: ?s2ag lifts these toward 1 under the sky2 weight
        // look-4: far-land weight from the GTAO prepass depth (camera matrices by reference, near/far + depth refreshed per frame)
        a.uniforms.farAmt.value = +(QS.get('agfar') ?? AG_FAR); a.uniforms.pInv.value = camera.projectionMatrixInverse; a.uniforms.cWorld.value = camera.matrixWorld;
        if (QS.get('gr3') === '1' && QS.get('gr2') !== '0') { a.uniforms.g3ag.value = +(QS.get('gr3ag') ?? 1); a.uniforms.g3h.value.set(+(QS.get('gr3h0') ?? 16), +(QS.get('gr3h1') ?? 28)); }   // grass-2: eye-level near-vegetation exemption
        { const rr = a.render.bind(a); a.render = (...args) => { const u = a.uniforms, g = this.gtao;
          u.hasD.value = g && g.enabled && g.depthTexture ? 1 : 0; u.tDepth.value = g ? g.depthTexture : null; u.cNear.value = camera.near; u.cFar.value = camera.far;
          { const M = window.__sl?.mirror, mf = +(window.__slMfag ?? 0); u.mfAmt.value = M && mf > 0 ? mf : 0; if (M) { u.tMir.value = M.rt.texture; u.mTex.value = M.texM; } }   // look-5
          rr(...args); }; }
        comp.addPass(a);
      }
      if (EX2) {   // exposure-1: last in the chain (display-referred, after AtmoGrade)
        const e = this.ex2 = new ShaderPass(Ex2Shader);
        for (const k of ['g', 'p']) { const q = QS.get('ex2' + k); if (q !== null) e.uniforms[k].value = +q; }
        { const q = QS.get('ex2w'); if (q !== null) e.uniforms.Yw.value = +q; }
        comp.addPass(e);
      }
    } catch (postErr) {
      console.warn('Lighting post-processing degraded to direct render:', postErr);
      this.composer = null; this.gtao = null; this.aoComp = null; this.bloom = null; this.grade = null; this.agrade = null; this.ex2 = null;
    }
  }

  // make a material CSM-aware and add optional shader hooks, keeping existing onBeforeCompile hooks
  // look-3: every lit material also gets the street-lamp prop term (lightpool.js): a mesh near lamps carries lamp light aLampL
  // (E · colour, summed over the lamps within reach; per instance, or per vertex on small static meshes) and direction aLampD,
  // added to the direct diffuse at night as albedo × E × (0.25 + 0.75 N·L) — bollards, rails, bins and trees next to a lamp stop
  // reading as black silhouettes. One branch on a uniform by day; meshes without the attributes read 0 (WebGL's constant attribute).
  register(root) {
    const lampHook = (sh) => { sh.uniforms.uLampN = LAMPN;
      sh.vertexShader = 'attribute vec4 aLampL; attribute vec3 aLampD; varying vec3 vLampL; varying vec3 vLampD;\n' + sh.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\n vLampL = aLampL.rgb; vLampD = aLampD;');
      sh.fragmentShader = 'uniform float uLampN; varying vec3 vLampL; varying vec3 vLampD;\n' + sh.fragmentShader.replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\nif ( uLampN > 0.0 ) { vec3 lv = ( viewMatrix * vec4( vLampD, 0.0 ) ).xyz; float ll = length( lv ), nl = ll > 1e-5 ? max( dot( normal, lv / ll ), 0.0 ) : 0.0; reflectedLight.directDiffuse += material.diffuseColor * vLampL * uLampN * ( 0.25 + 0.75 * nl ); }'); };
    root.traverse((o) => {
      if (!o.isMesh && !o.isInstancedMesh) return;
      for (const m of Array.isArray(o.material) ? o.material : [o.material]) {
        // sky-1: fogged MeshBasic materials (box cumulus, cumulus sprites, …) only need the sky2 uniforms (no CSM); own cache key
        if (SKY2 && m && m.isMeshBasicMaterial && m.fog && !this.registered.has(m)) { this.registered.add(m);
          const ob = m.onBeforeCompile, hasOb = ob !== THREE.Material.prototype.onBeforeCompile, pk = m.customProgramCacheKey();
          m.onBeforeCompile = (sh, r) => { if (hasOb) ob.call(m, sh, r); Object.assign(sh.uniforms, { uAtmoSunDir: ATMO.sunDir, uAtmoScat: { value: new THREE.Color(0, 0, 0) }, uAtmoG: ATMO.scatG }); s2Uniforms(sh); };
          m.customProgramCacheKey = () => 'yhs2b:' + pk; m.needsUpdate = true; continue; }
        if (!m || !(m.isMeshStandardMaterial || m.isMeshLambertMaterial || m.isMeshPhongMaterial)) continue;
        if (VIEW === 'albedo' || VIEW === 'clay') { viewOverride(o, m); continue; }   // per mesh (materials are shared)
        if (this.registered.has(m)) continue;
        this.registered.add(m);
        const orig = m.onBeforeCompile, hasOrig = orig !== THREE.Material.prototype.onBeforeCompile;
        const wetKind = m.userData?.wetKind || null;
        const hasCustomKey = typeof m.customProgramCacheKey === 'function' && m.customProgramCacheKey !== THREE.Material.prototype.customProgramCacheKey;
        const origPk = (COLD_OPT && hasCustomKey) ? String(m.customProgramCacheKey() || '') : '';
        const origKey = m.userData.hookKey || origPk;
        const tag = (m.userData.hooks || []).join('+') + (hasOrig ? (origKey ? '+hk:' + origKey : '+own' + m.uuid.slice(0, 4)) : '') + (wetKind ? '+wet:' + wetKind : '');   // city-5: hookKey/customProgramCacheKey = shared program for matching hooks
        if (this.csm) {
          this.csm.setupMaterial(m);
          const csmHook = m.onBeforeCompile;
          m.onBeforeCompile = (sh, r) => { csmHook(sh, r); if (ATMO_ON) Object.assign(sh.uniforms, { uAtmoSunDir: ATMO.sunDir, uAtmoScat: ATMO.sunScat, uAtmoG: ATMO.scatG }); cloudShadowUniforms(sh); s2Uniforms(sh); if (hasOrig) orig.call(m, sh, r); if (wetKind) wetSurfaceHook(sh, wetKind); lampHook(sh); };
        } else if (CUSHADOW) m.onBeforeCompile = (sh, r) => { cloudShadowUniforms(sh); s2Uniforms(sh); if (hasOrig) orig.call(m, sh, r); if (wetKind) wetSurfaceHook(sh, wetKind); lampHook(sh); };   // cloud-1: projected cloud shadows (wind.js)
        else m.onBeforeCompile = (sh, r) => { if (hasOrig) orig.call(m, sh, r); if (wetKind) wetSurfaceHook(sh, wetKind); lampHook(sh); };
        m.customProgramCacheKey = () => 'yh:' + (this.csm ? 'csm:' : '') + tag;
        m.needsUpdate = true;
      }
    });
  }

  // normalBias ≈ 1.5 shadow texels of each cascade (world metres), recomputed when frustums change
  _nb() {
    if (!this.csm) return;
    const ms = this.csm.shadowMapSize;
    this.csm.lights.forEach((l, i) => { const f = this.csm.frustums[i]; let w = 20;
      if (f && f.vertices) { const v = f.vertices.far; w = Math.max(v[0].distanceTo(v[2]), 1); }
      l.shadow.normalBias = Math.min(Math.max(1.5 * w / ms, 0.02), 0.5); });
  }

  resize(w, h) {
    if (this.composer) { this.composer.setSize(w, h); this.gtao && this.gtao.setSize(w, h); this.grade && this.grade.uniforms.res.value.copy(this.renderer.getDrawingBufferSize(new THREE.Vector2())); }
    this.csm && (this.csm.updateFrustums(), this._nb());
  }

  // sunDir: unit vector to the sun (world); alt in rad; wx = weather.state; vis: metres; focus: player pos
  update(sunDir, alt, wx, vis, focus) {
    const el = THREE.MathUtils.radToDeg(alt), oc = wx.overcast || 0;
    this.sunEl = el;   // look-1: saltlake.js fades its daylight-only mirror desaturation with this
    const t = skyAt(el);
    const sunLum = lum(t.sun) * K * (1 - 0.85 * oc);
    const skyE = lum(t.sky) * K * (1 + 0.6 * oc);        // overcast: more diffuse, less direct
    const sunCol = lum(t.sun) > 0 ? new THREE.Color(t.sun[0], t.sun[1], t.sun[2]).multiplyScalar(1 / Math.max(t.sun[0], t.sun[1], t.sun[2])) : new THREE.Color(1, 0.6, 0.3);
    this.sunI = sunLum; this.sunCol = sunCol;
    this.su.sunPosition.value.copy(sunDir);
    // city-7: the sky sphere (r 20 km) stays at the origin for every camera within 8 km (review shots unchanged); a camera
    // farther out (解州 ~18 km away) carries it along, else the upper frame looked past the sphere (black band)
    { const c = this.camera.position; if (Math.hypot(c.x, c.z) > 8000) this.sky.position.set(c.x, 0, c.z); else if (this.sky.position.x || this.sky.position.z) this.sky.position.set(0, 0, 0); }
    const P = this.skyP;
    // r7: real-time haze. Hero day (manual 晴 / review shots / no data) = the causeway target's clear summer day, tuned at
    // Preetham T 10 + skyHaze; a live aerosol optical depth (weather.js, CAMS via Open-Meteo) scales both around the hero
    // day's AOD 【估 0.25】: T ∝ √(AOD/0.25) (4–22), milky veil +0.35 per +0.5 AOD (cap 1). Mapping 【估】 (Preetham T vs AOD
    // is not one-to-one; hazy-day reference stills read T ≈ 14–18).
    let T = P.T, hzv = this.hz0 ?? (this.hz0 = this.su.skyHaze.value);
    if (wx.aod != null && isFinite(wx.aod)) { const a = Math.max(wx.aod, 0.02); T = THREE.MathUtils.clamp(P.T * Math.sqrt(a / 0.25), 4, 22);
      hzv = THREE.MathUtils.clamp(this.hz0 + 0.7 * (a - 0.25), 0, 1); }
    const nightK = THREE.MathUtils.smoothstep(-el, 0, 8);
    const ocHaze = THREE.MathUtils.smoothstep(oc, 0.42, 0.92);
    const clearSkyK = 1 - THREE.MathUtils.smoothstep(oc, 0.35, 0.85);
    this.su.skyHaze.value = THREE.MathUtils.clamp(hzv + ocHaze * 0.72, 0, 0.98) * (1 - nightK);
    this.su.skyHzn.value = THREE.MathUtils.lerp(this._baseSkyHzn, 0.82, ocHaze) * (1 - nightK);
    this.su.skyCy.value = this._baseSkyCy * clearSkyK;
    this.su.skyView.value = THREE.MathUtils.lerp(this._baseSkyView, 1.0, nightK);
    this.su.rayleigh.value = P.R + oc * 2; this.su.turbidity.value = T + oc * 8;
    if (this.su.cloudCoverage) this.su.cloudCoverage.value = (P.cc + oc * 0.7) * (1 - nightK);

    // sky calibration + env (only when the sun moved or weather changed)
    const key = el.toFixed(1) + '|' + oc.toFixed(2) + '|' + T.toFixed(1);
    if (key !== this.lastKey) { this.lastKey = key; this._calibrate(skyE, sunLum, sunDir, alt); }

    // lights
    const ck = this.camera.fov + ':' + this.camera.aspect;
    if (this.csm && ck !== this._ck) { this._ck = ck; this.csm.updateFrustums(); this._nb(); }
    const dir = sunDir.clone().negate();
    if (this.sunLight) {
      this.sunLight.position.copy(sunDir); this.sunLight.intensity = sunLum; this.sunLight.color.copy(sunCol); this.sunLight.castShadow = sunLum > 0.01;
    } else if (this.csm) {
      this.csm.lightDirection.copy(dir);
      for (const l of this.csm.lights) { l.intensity = sunLum; l.color.copy(sunCol); l.castShadow = sunLum > 0.01; }
      this.csm.update();
    } else {
      this.sun.position.copy(focus).addScaledVector(sunDir, 400); this.sun.target.position.copy(focus);
      this.sun.intensity = sunLum; this.sun.color.copy(sunCol);
    }
    // exposure: meter horizontal illuminance with partial adaptation
    const E = sunLum * Math.max(Math.sin(alt), 0) + skyE + 1e-4;
    const E0 = SUN_I * Math.sin(Math.PI / 3) + lum(skyAt(60).sky) * K;   // noon-ish reference
    const Eeff = Math.pow(E, 0.55) * Math.pow(E0, 0.45);   // pass-1: 0.75 → 0.55, dusk exposure 19.8 → 7.9 (darker, like the photos)
    // look-4 (work/look-4/RESEARCH.md B1–B2: FC5 / AC Unity / WD2 exposure-compensation curve, Narkowicz 2016 / Krawczyk 2005 key
    // value): a dark scene must come out darker. The partial adaptation still lifts a −12° night sky ×40 (the cap) — sky,
    // clouds and every sky-lit surface came out as a flat grey sheet (f1eye_night). Below the sun's −2° the metered exposure is
    // compensated down by NEV stops at −10°; lamps / windows / pools are display-referred (lampK = 1.2 / exposure) and keep their
    // brightness, so each pool now stands out of a dark ground.
    // merge-look4: main's player-only night ceiling (maxExp, 40 → 9.5) stays as a ceiling applied after the compensation, so the
    // two never stack (at −8° the compensated value ≈ 5 is already under 9.5); shots and players get the same deep-night exposure.
    const nevK = Math.pow(2, -NEV * THREE.MathUtils.smoothstep(-el, 2, 10));
    const maxExp = (!QS.get('shot') && el < -1) ? THREE.MathUtils.lerp(40, 9.5, THREE.MathUtils.smoothstep(-el, 1, 8)) : 40;
    const wantExp = Math.min(Math.min(EXPO * Math.PI / Eeff, 40) * nevK, maxExp);   // pass-1: 0.62 → 0.72; non-shot night capped to prevent blow-out
    // While async sky/env PBO calibration is in flight (e.g. day->night click), hold previous exposure so daytime envRT is never multiplied by night exposure
    if (this._calBusy && this._calExp !== undefined && wantExp > this._calExp * 1.35) {
      this.exposure = this._calExp;
    } else {
      this.exposure = wantExp;
      if (!this._calBusy) this._calExp = wantExp;
    }
    this.renderer.toneMappingExposure = this.exposure;
    this.su.skyNight.value = nightK / Math.max(this.exposure, 1.0);
    this.lampK = 1.2 / this.exposure;   // artificial lights/emissives are display-referred: tuned at exposure ≈1.2 【估】
    if (this.nightFill) this.nightFill.intensity = (THREE.MathUtils.smoothstep(4 - el, 0, 8) * NIGHT_FILL + nightK * NIGHT_FILL_DEEP) * this.lampK;
    if (this.nightMoon) this.nightMoon.intensity = (THREE.MathUtils.smoothstep(2 - el, 0, 8) * NIGHT_MOON + nightK * NIGHT_MOON_DEEP) * this.lampK;
    // fog
    const k = 3.912 / Math.max(vis, 50);
    this.scene.fog.density = k;
    this.scene.fog.color.copy(this.horizon || new THREE.Color(0.6, 0.65, 0.7));
    if (this.bloom) this.bloom.threshold = (ATMO_ON ? +(QS.get('abloomt') ?? 3.0) : 2.2) / this.exposure;
    if (ATMO_ON) {   // atmo-grade-1: every haze consumer reads these (one source = the metered horizon)
      const hz = this.scene.fog.color; ATMO.horizon.value.copy(hz); ATMO.sunDir.value.copy(sunDir);
      ATMO.sunScat.value.copy(sunCol).multiplyScalar(ATMO.scat * lum([hz.r, hz.g, hz.b]) * THREE.MathUtils.smoothstep(el, -2, 6));
      // look-1: afarmix 0.35 → 1 — the veil is the horizon's own colour (Frostbite/UE: fog coloured by the sky at the horizon, RESEARCH.md A3/A7)
      // backdrop veil: the r3 teal (#5f8f93, ≈.24 luminance in the far shader's units) pulled toward the horizon's own hue
      const hl = Math.max(lum([hz.r, hz.g, hz.b]), 1e-5), tl = 0.24;
      const clearK = (1 - THREE.MathUtils.smoothstep(oc, 0.35, 0.78)) * THREE.MathUtils.smoothstep(vis, 500, 3000);
      const effFarMix = THREE.MathUtils.lerp(1.0, ATMO.farMix, clearK);
      ATMO.farTint.value.setRGB(0.1144, 0.2747, 0.2918).lerp(new THREE.Color(hz.r / hl * tl, hz.g / hl * tl, hz.b / hl * tl), effFarMix);
      // look-3 (user 12-16 「山的颜色不对」→ 深蓝绿): the veil over 中条山 takes 60 % of the photo's own far-range hue (v04_003 upper band
      // 13/98/120 sRGB, at the same luminance) — with the horizon's pale hue alone the haze put a red floor of ~60–70 sRGB under the
      // range (work/look-3/fit2.json: even a zero-red albedo rendered 60+), the photo's range sits at 13
      ATMO.farTint.value.lerp(FARHUE, VHUE * clearK);
    }
    // grade strength follows daylight: low sun is already warm and saturated, the full day push turned dusk mustard (r2)
    if (this.grade) { const w = THREE.MathUtils.smoothstep(el, 3, 20), g = this.grade.uniforms, B = this.gradeBase;
      g.sat.value = 1 + (B.sat - 1) * (0.25 + 0.75 * w); g.vib.value = B.vib * w; g.olive.value = B.olive * w;
      g.con.value = THREE.MathUtils.lerp(B.con, 1.0, nightK);
      g.lift.value = THREE.MathUtils.lerp(0.035, 0.004, nightK); }
    // atmo-grade-2: the AtmoGrade fit is a noon salt-lake look (8 屿境 pairs). In the city it drained the sky/facades (citywide
    // sat .25 → .16) and at dusk it washed out the warm light (sat .23 → .14), so its strength follows the camera into the
    // salt-lake band (z 1300 → 2000 m, the 池神庙 north shore → the brine) and daylight (sun 3° → 20°). ?agamt= forces it.
    if (this.agrade) { const q = QS.get('agamt');
      this.agrade.uniforms.amt.value = q !== null ? +q : THREE.MathUtils.smoothstep(this.camera.position.z, 1300, 2000) * THREE.MathUtils.smoothstep(el, 3, 20);
      const agOn = this.agrade.uniforms.amt.value > 0;
      if (QS.get('gtaofix') !== '0') this.agrade.enabled = agOn;
      if (typeof window !== 'undefined') window.__yhAgradeOn = agOn; }
    if (this.sky2) {   // sky-1: zone × daylight weight (same as AtmoGrade) unless ?s2amt
      const w = S2K.amt !== null ? S2K.amt : THREE.MathUtils.smoothstep(this.camera.position.z, 1300, 2000) * THREE.MathUtils.smoothstep(el, 3, 20);
      this.sky2.update(this.camera, wx, vis, sunDir, el, lum(t.sun) * K, w, this.su.skyMax.value);
      if (this.agrade && this.agBase) { const u = this.agrade.uniforms, k = w * S2K.ag; u.sat.value = this.agBase.sat + (1 - this.agBase.sat) * k; u.satB.value = this.agBase.satB + (1 - this.agBase.satB) * k; } }
    if (this.ex2) { const q = QS.get('ex2amt');   // exposure-1: same zone × daylight weight as AtmoGrade (independent of ?agrade/?agamt)
      this.ex2.uniforms.amt.value = q !== null ? +q : THREE.MathUtils.smoothstep(this.camera.position.z, 1300, 2000) * THREE.MathUtils.smoothstep(el, 3, 20);
      this.ex2.enabled = this.ex2.uniforms.amt.value > 0; }   // city / dusk: pass skipped (the amt 0 branch is an identity anyway)
    if (this.bloom && QS.get('gtaofix') !== '0' && QS.get('abloom') === null) {
      this.bloom.enabled = nightK > 0.05 || (typeof window !== 'undefined' && !!window.__yhAgradeOn);
    }
    if (this.gtao && QS.get('gtaofix') !== '0' && VIEW !== 'ao') {
      const aerialNoAo = this.camera.position.y > 105 && !(typeof window !== 'undefined' && window.__yhAgradeOn);
      this.gtao.enabled = !aerialNoAo;
      if (this.aoComp) this.aoComp.enabled = !aerialNoAo;
    }
    if (this.aoComp) { const u = this.aoComp.uniforms; u.exposure.value = this.exposure; u.cameraNear.value = this.camera.near; u.cameraFar.value = this.camera.far; u.tAO.value = this.gtao.gtaoMap; u.tDepth.value = this.gtao.depthTexture; }
    return { exposure: this.exposure, sunI: sunLum, skyE };
  }

  // r2 hang fix (2026-12-02): the sky metering read the 32² cube back with synchronous readPixels. In SwiftShader with
  // the heavy ?sl=1 scene (planar mirror + 3 CSM cascades + GTAO queued behind it) each blocking read waits for the
  // whole GPU backlog: a 晴/雨 click (weather → new calibration key) froze the page 90–160 s and timed shots out.
  // Now only the very first calibration (before anything heavy is queued) reads synchronously; later ones read into
  // PBOs (readRenderTargetPixelsAsync, fence-polled) and swap the env in when the data lands, a few frames later.
  _calibrate(skyE, sunLum, sunDir, alt) {
    if (this._calBusy) { this._calNext = [skyE, sunLum, sunDir.clone(), alt]; return; }
    const r = this.renderer, u = this.su;
    const keep = [u.skyScale.value, u.skyMax.value, this.groundMat.color.clone()];
    u.skyScale.value = 1; u.skyMax.value = 1e9; this.groundMat.color.setRGB(0, 0, 0); const sv = u.skyView.value; u.skyView.value = 1; const scy = u.skyCy.value; u.skyCy.value = 0;
    const disc = u.showSunDisc ? u.showSunDisc.value : null; if (u.showSunDisc) u.showSunDisc.value = false;
    this.cubeCam.position.set(0, 0, 0);
    this.cubeCam.update(r, this.envScene); u.skyView.value = sv; u.skyCy.value = scy;
    const faces = [0, 1, 2, 4, 5];
    if (!this.envRT || !r.readRenderTargetPixelsAsync || QS.get('calsync') === '1') {
      const bufs = faces.map(() => new Uint16Array(32 * 32 * 4));
      try { faces.forEach((f, k) => r.readRenderTargetPixels(this.cubeRT, 0, 0, 32, 32, bufs[k], f)); this._calFinish(bufs, skyE, sunLum, alt, disc); }
      catch (e) { this._calFinish(null, skyE, sunLum, alt, disc); }
      return;
    }
    // async: put the live sky back while the PBO reads are in flight
    u.skyScale.value = keep[0]; u.skyMax.value = keep[1]; this.groundMat.color.copy(keep[2]); if (u.showSunDisc) u.showSunDisc.value = disc;
    this._calBusy = true; window.__yhCalBusy = 1;   // city-7i: tools/shots waits for this before the screenshot
    const bufs = faces.map(() => new Uint16Array(32 * 32 * 4));
    Promise.all(faces.map((f, k) => r.readRenderTargetPixelsAsync(this.cubeRT, 0, 0, 32, 32, bufs[k], f)))
      .then(() => this._calFinish(bufs, skyE, sunLum, alt, disc), () => this._calFinish(null, skyE, sunLum, alt, disc))
      .finally(() => { this._calBusy = false; const n = this._calNext; this._calNext = null; if (n) this._calibrate(...n); else window.__yhCalBusy = 0; });
  }

  _calFinish(bufs, skyE, sunLum, alt, disc) {
    const r = this.renderer, u = this.su, faces = [0, 1, 2, 4, 5];
    // +Y face (index 2) and the four side faces (lower half black: ground disc is black while metering)
    let top = 0, side = 0, ns = 0, hz = [0, 0, 0], hn = 0;
    const half = THREE.DataUtils.fromHalfFloat;
    if (bufs) faces.forEach((f, k) => { const buf = bufs[k];
      for (let y = 0; y < 32; y++) for (let x = 0; x < 32; x++) {
        const i = (y * 32 + x) * 4, R = half(buf[i]), G = half(buf[i + 1]), B = half(buf[i + 2]);
        const L = 0.2126 * R + 0.7152 * G + 0.0722 * B;
        if (f === 2) top += L / 1024;
        else { side += L; ns++; if (y >= 12 && y <= 19 && L > 1e-6) { hz[0] += R; hz[1] += G; hz[2] += B; hn++; } }
      } });
    else { top = 1; side = 1; ns = 2; }
    const up = 0.5 * top + 0.5 * (2 * side / Math.max(ns, 1));
    hn = Math.max(hn, 1);
    const raw = Math.max(up, 1e-7);
    const target = skyE / Math.PI;                 // mean radiance that gives horizontal irradiance skyE
    const s = target / raw;
    u.skyScale.value = s;
    u.skyMax.value = (alt < -0.02) ? target * 3.5 : target * 12;   // sun disc ≈12× mean sky; night capped to avoid white dome
    this.horizon = new THREE.Color(hz[0] / hn * s, hz[1] / hn * s, hz[2] / hn * s);
    if (alt < -0.02) {
      const nCap = THREE.MathUtils.lerp(0.06, 0.008, THREE.MathUtils.smoothstep(-THREE.MathUtils.radToDeg(alt), 1, 8));
      this.horizon.setRGB(Math.min(this.horizon.r, nCap * 0.7), Math.min(this.horizon.g, nCap * 0.85), Math.min(this.horizon.b, nCap));
    }
    const g = GROUND_ALBEDO * (sunLum * Math.max(Math.sin(alt), 0) / Math.PI + target);
    this.groundMat.color.setRGB(g * 0.95, g * 0.92, g * 0.86);
    if (u.showSunDisc) u.showSunDisc.value = false;
    const sv = u.skyView.value, scy = u.skyCy.value; u.skyView.value = 1; u.skyCy.value = 0;
    this.cubeCam.update(r, this.envScene); u.skyView.value = sv; u.skyCy.value = scy;
    if (u.showSunDisc) u.showSunDisc.value = disc;
    const prev = this.envRT;
    this.envRT = this.pmrem.fromCubemap(this.cubeRT.texture);
    this.scene.environment = this.envRT.texture;
    this.scene.environmentIntensity = 1.35;   // pass-1: hazy-sky diffuse boost for Yuncheng (shade sides read too dark) 【估】
    prev && prev.dispose();
  }

  render() {
    if (this.composer) this.composer.render(); else this.renderer.render(this.scene, this.camera);
  }
}
