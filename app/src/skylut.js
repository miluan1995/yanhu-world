// sky-1 (?sky2=1) · physically based sky + aerial perspective for the salt-lake strip — one atmosphere for the dome, the
// haze on every fogged mesh (terrain, 中条山 backdrop, water, the cloud deck / cumulus) and the planar mirror.
//
// Hand port (HLSL compute → WebGL2 fragment passes) of S. Hillaire, "A Scalable and Production Ready Sky and Atmosphere
// Rendering Technique", EGSR 2020, after sebh/UnrealEngineSkyAtmosphere RenderSkyCommon.hlsl + RenderSkyRayMarching.hlsl:
// transmittance LUT 256×64 (40 steps), multiple-scattering LUT 32×32 (64 directions × 20 steps, Ψms = L2 / (1 − f_ms)),
// sky-view LUT 192×108 with the non-linear latitude mapping, aerial-perspective volume, analytic per-step integral
// Sint = (S − S·T)/σt, sub-texel uv remap, LUTs built for unit illuminance (sun illuminance applied at runtime).
//   Original code: MIT License, Copyright (c) 2020 Epic Games, Inc.
//   Permission is hereby granted, free of charge, to any person obtaining a copy of this software and associated documentation
//   files (the "Software"), to deal in the Software without restriction, including without limitation the rights to use, copy,
//   modify, merge, publish, distribute, sublicense, and/or sell copies of the Software, and to permit persons to whom the
//   Software is furnished to do so, subject to the following conditions: The above copyright notice and this permission notice
//   shall be included in all copies or substantial portions of the Software. THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY
//   OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR
//   PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
//   LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR
//   THE USE OR OTHER DEALINGS IN THE SOFTWARE.
// Dome cloud noise: three.js examples/jsm/objects/Sky.js (MIT, three.js authors) gradient noise / fbm / coverage carve, kept so the
// dome's thin cloud pattern is the same as main's; its lighting and haze composite are replaced by this model.
//
// Changes vs sebh (own code, MIT like the repo): units km with the planet surface at the salt-lake level; Mie from the live
// aerosol depth (window.__yhWx: β_ext,ground = AOD / H_M, H_M 1.2 km, Ångström slope α, single-scatter albedo ω); the AP volume is
// parametrised by WORLD direction (the sky-view mapping at 32×32) × 32 squared-distributed slices over 16 km, for two eye heights
// (the camera and the lake surface = the planar mirror's second leg), so neither camera yaw nor the mirror camera rebuilds it;
// beyond the volume the in-scatter is completed toward the sky-view value in proportion to the remaining transmittance (clouds at
// 20–40 km); RGB transmittance is stored (not Hillaire's grey 1 − mean T). Every LUT is packed into ONE atlas (1024×300) so a
// material needs a single extra sampler: rows 0–127 AP (bands S-camera, T-camera, S-lake, T-lake; slice i at x 32i…32i+31),
// rows 128–235 sky-view (x 0–191), rows 236–299 transmittance (x 0–255).
import * as THREE from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';

const QS = new URLSearchParams(typeof location !== 'undefined' ? location.search : '');
const num = (k, d) => (QS.get(k) !== null && QS.get(k) !== '' ? +QS.get(k) : d);
export const SKY2 = QS.get('sl') === '1' && QS.get('atmo') !== '0' && QS.get('sky2') === '1';
export const S2K = {   // knobs (all ?s2*): physics + the one camera/calibration term + legacy-veil switches (A/B)
  g: num('s2g', 0.8), ssa: num('s2ssa', 0.9), alpha: num('s2alpha', 1.0), HM: num('s2hm', 1.2), alb: num('s2alb', 0.2),
  kV: num('s2kv', 1.4),                     // sky radiance gain over the physical value (camera / scene-light calibration; fit on the stills' clear-sky pixels)
  cam: (QS.get('s2cam') || '0.55,1,1').split(',').map(Number),   // camera response on skylight (the drone stills' polariser/WB: red stripped from blue sky)
  kA: num('s2ka', 1),                       // aerial-perspective in-scatter × (1 = same model as the dome)
  aod0: QS.get('s2aod') !== null ? +QS.get('s2aod') : null,   // force AOD (else window.__yhWx AOD, else 3.912·H_M / visibility)
  aodRef: num('s2aodref', 3.912 * 1.2 / 30000 * 1000),        // AOD whose sun transmittance calibrates the TOA sun to lighting.js' table sun (hero day, 30 km)
  ag: num('s2ag', 0.5),                     // 0 = AtmoGrade saturation as main, 1 = its sat/blue-grey desaturation removed (legacy veil)
  mir: num('s2mir', 0),                     // 0 = mirror desaturation (mirsat) as main, 1 = removed
  mist: num('s2mist', 0),                   // 1 = keep the ground-mist sheets (legacy veil)
  cloudH: num('s2ch', 1.8),                 // dome cloud plane height (km) for its haze veil
  amt: QS.get('s2amt') !== null ? +QS.get('s2amt') : null,
  cl: num('s2cl', 0.22),                   // sky-1c (H3): dome-cloud sunlight factor (≈ ρc/π; .22 = sky-1)
  aodV: num('s2aodv', 0),                  // sky-1e: 1 = AOD capped by the Koschmieder value of the legacy visibility (3.912·H_M/V), so ?wx=haze (aod .7, vis 14 km) gets one consistent haze
  camR: num('s2camr', 0),                   // ref-sky-2: 1 = camera response only on the Rayleigh single-scatter share (neutral haze)
  // sky-1h (IMPOSSIBLE #47): 1 = (a) the LUT aerial perspective fades in over 0.5→1.5 km (nearer = the legacy Koschmieder/height fog,
  // numpy port: AP in-scatter at 0.1–0.3 km is only 1–9 % of lit-ground radiance, so the legacy fog already covers it) and (b) the
  // dome is not drawn in the planar-mirror pass (the brine reflects main's Sky.js as before). sky-1e S0/S5: the +35–40 level 'near
  // ground' lift was mostly the mirrored dome (open brine), not AP scale (S3 ?s2ka=.5 left the causeway water unchanged).
  apFix: num('s2apfix', 0),
  // sky-farap-1: >0 = the LUT aerial-perspective colour is capped (per pixel, by scaling) at farCap × the luminance of the legacy
  // fog result it replaces, so the far land / 中条山 backdrop keeps main's Sky.js-era far haze level and contrast while taking the
  // LUT hue. sky-1h F1 (?s2apfix=1): rows .20–.45 H of causeway_noon (mountains 10–20 km) were +30…+50 levels over S0 → causeway
  // FLIP +.0159. 0 = off (AP as sky-1h); 1 = never brighter than the legacy fog.
  farCap: num('s2farcap', 0),
};
const ATW = 1024, ATH = 300;
// shared uniforms (materials + dome); values set by Sky2.update()
export const S2 = { on: SKY2, k: S2K, amt: { value: 0 }, atl: { value: null }, sun: { value: new THREE.Vector3(0, 1, 0) }, E: { value: new THREE.Vector3() },
  Ec: { value: new THREE.Vector3() }, cam: { value: new THREE.Vector3(1, 1, 1) }, mistK: { value: 1 }, wl: { value: -44.25 }, kA: { value: S2K.kA }, sunMax: { value: 1e9 }, fix: { value: S2K.apFix }, cap: { value: S2K.farCap } };
if (typeof window !== 'undefined') window.__yhS2 = S2;

// ---------------------------------------------------------------------------------------------------- GLSL (shared)
const GCOMMON = /* glsl */`
const float S2RB = 6360.0, S2RT = 6460.0, S2TH = 1132.2544, S2PI = 3.14159265;
float s2RS(float r, float mu, float R) { float d = r * r * (mu * mu - 1.0) + R * R; if (d < 0.0) return -1.0; float s = sqrt(d);
  float t0 = -r * mu - s, t1 = -r * mu + s; return t0 > 0.0 ? t0 : (t1 > 0.0 ? t1 : -1.0); }
vec2 s2TrUV(float r, float mu) { float rho = sqrt(max(r * r - S2RB * S2RB, 0.0)); float disc = r * r * (mu * mu - 1.0) + S2RT * S2RT;
  float d = max(0.0, -r * mu + sqrt(max(disc, 0.0))); float dmin = S2RT - r, dmax = rho + S2TH;
  vec2 uv = vec2((d - dmin) / max(dmax - dmin, 1e-6), rho / S2TH); return (uv + 0.5 / vec2(256.0, 64.0)) * (vec2(256.0, 64.0) / vec2(257.0, 65.0)); }
// world direction (y up) → sky-view style uv (sub-texel remapped) for eye radius r and sun direction
vec2 s2DirUV(float r, vec3 d, vec3 sun, vec2 res) {
  float Vh = sqrt(max(r * r - S2RB * S2RB, 0.0)); float beta = acos(clamp(Vh / r, -1.0, 1.0)); float zh = S2PI - beta;
  float vz = acos(clamp(d.y, -1.0, 1.0)); float v;
  if (s2RS(r, d.y, S2RB) < 0.0) { float c = clamp(vz / zh, 0.0, 1.0); c = 1.0 - sqrt(1.0 - c); v = c * 0.5; }
  else { float c = clamp((vz - zh) / max(beta, 1e-5), 0.0, 1.0); v = sqrt(c) * 0.5 + 0.5; }
  float ld = length(d.xz), ls = length(sun.xz);
  float lvc = (ld > 1e-5 && ls > 1e-5) ? dot(d.xz / ld, sun.xz / ls) : 1.0;
  float u = sqrt(clamp(-lvc * 0.5 + 0.5, 0.0, 1.0));
  return (vec2(u, v) + 0.5 / res) * (res / (res + 1.0)); }
`;
// atlas lookups for materials / dome
const GATLAS = /* glsl */`
uniform float uS2Amt, uS2Wl, uS2KA, uS2Fix, uS2Cap; uniform sampler2D uS2Atl; uniform vec3 uS2Sun, uS2E;
${GCOMMON}
vec4 s2At(vec2 px) { return texture2D(uS2Atl, px / vec2(${ATW}.0, ${ATH}.0)); }
vec3 s2Tr(float r, float mu) { return s2At(s2TrUV(r, mu) * vec2(256.0, 64.0) + vec2(0.0, 236.0)).rgb; }
vec3 s2Sky(float r, vec3 d) { return s2At(s2DirUV(r, d, uS2Sun, vec2(192.0, 108.0)) * vec2(192.0, 108.0) + vec2(0.0, 128.0)).rgb; }
// transmittance from eye radius r along d over dk km (ratio of transmittance-LUT values; reversed ray when it meets the ground)
vec3 s2TrSeg(float r, vec3 d, float dk) { float mu = d.y; float rp = clamp(sqrt(r * r + dk * dk + 2.0 * r * dk * mu), S2RB + 1e-4, S2RT - 1e-4);
  float mup = clamp((r * mu + dk) / rp, -1.0, 1.0);
  if (s2RS(r, mu, S2RB) >= 0.0) return clamp(s2Tr(rp, -mup) / max(s2Tr(r, -mu), vec3(1e-6)), 0.0, 1.0);
  return clamp(s2Tr(r, mu) / max(s2Tr(rp, mup), vec3(1e-6)), 0.0, 1.0); }
// transmittance to the end of the ray (top of atmosphere, or the ground)
vec3 s2TrInf(float r, vec3 d) { float tg = s2RS(r, d.y, S2RB); return tg >= 0.0 ? s2TrSeg(r, d, tg) : s2Tr(r, d.y); }
float s2Eye(out bool mir) { mir = cameraPosition.y < uS2Wl; return S2RB + (mir ? 0.002 : max((cameraPosition.y - uS2Wl) * 0.001, 0.002)); }
// aerial perspective: scene colour → colour·T + S (S in scene units); off = world offset camera → fragment (metres)
vec3 yhS2(vec3 col, vec3 off) {
  float dm = length(off); vec3 d = off / max(dm, 1e-3); float dk = dm * 0.001;
  bool mir; float r = s2Eye(mir);
  vec2 a = s2DirUV(r, d, uS2Sun, vec2(32.0)) * 32.0;
  float bS = mir ? 64.0 : 0.0, bT = bS + 32.0;
  float f = sqrt(dk / 16.0) * 32.0 - 0.5;
  vec3 S, T;
  if (f < 0.0) { float w = clamp((f + 0.5) * 2.0, 0.0, 1.0); S = w * s2At(vec2(a.x, bS + a.y)).rgb; T = mix(vec3(1.0), s2At(vec2(a.x, bT + a.y)).rgb, w); }
  else { float i0 = min(floor(f), 31.0), i1 = min(i0 + 1.0, 31.0), t = clamp(f - i0, 0.0, 1.0);
    S = mix(s2At(vec2(i0 * 32.0 + a.x, bS + a.y)).rgb, s2At(vec2(i1 * 32.0 + a.x, bS + a.y)).rgb, t);
    T = mix(s2At(vec2(i0 * 32.0 + a.x, bT + a.y)).rgb, s2At(vec2(i1 * 32.0 + a.x, bT + a.y)).rgb, t);
    if (f > 31.0) {   // beyond the volume: finish the in-scatter toward the sky-view value as the transmittance falls
      vec3 Td = min(s2TrSeg(r, d, dk), T), Ti = s2TrInf(r, d), Ssk = s2Sky(r, d);
      vec3 k = clamp((T - Td) / max(T - Ti, vec3(1e-4)), 0.0, 1.0);
      S += max(Ssk - S, vec3(0.0)) * k; T = Td; } }
  return col * T + S * uS2E * uS2KA; }
// sky-1h: weight of the AP over the legacy fog by distance (?s2apfix=1: 0 below 0.5 km → 1 beyond 1.5 km; else 1)
float yhS2W(vec3 off) { return uS2Fix > 0.5 ? smoothstep(500.0, 1500.0, length(off)) : 1.0; }
// sky-farap-1: ?s2farcap=c → AP colour scaled down to ≤ c × the legacy fog result's luminance (hue kept); off when c ≤ 0
// sky-farcap-clamp: P2 (farcap only) showed a clipped bloom core at the platform horizon while P1/S5 were clean → guard the
// cap path: non-finite / >65000 (fp16 overflow) inputs fall back (ap → legacy colour, leg → 0), both clamped to [0, 64] scene
// units, ratio denominator ≥ 1e-4 and the scale clamped to [0, 1] (a negative/≈0 legacy luminance could flip/blow the ratio).
bool yhS2Bad(vec3 v) { return any(notEqual(v, v)) || any(greaterThan(abs(v), vec3(65000.0))); }
vec3 yhS2Cap(vec3 leg, vec3 ap) { if (uS2Cap <= 0.0) return ap; const vec3 S2LY = vec3(0.2126, 0.7152, 0.0722);
  leg = yhS2Bad(leg) ? vec3(0.0) : clamp(leg, 0.0, 64.0); ap = yhS2Bad(ap) ? leg : clamp(ap, 0.0, 64.0);
  float la = max(dot(ap, S2LY), 1e-4), lc = max(uS2Cap * dot(leg, S2LY), 0.0); return ap * clamp(lc / la, 0.0, 1.0); }
`;
export const S2_GLSL = GATLAS;   // for ShaderMaterials (vclouds.js layer): same lookups, uniforms via s2Uniforms
// sky-1e: only programs whose material got s2Uniforms() declare the atlas sampler (YH_S2U). A sampler2D with no uniform binding
// stays on texture unit 0, which often holds a PCF shadow map (DepthTexture + compareFunction = shadow sampler) → ANGLE
// GL_INVALID_OPERATION "Mismatch between texture format and sampler type" and the draw is DROPPED (sky-1d: 131+ per shot from
// unregistered fogged Line/Points/Sprite/Basic materials, also in city shots where uS2Amt = 0 — the sampler is statically used).
export const S2_FOG_PARS = '\n#if defined( USE_FOG ) && defined( YH_S2U )\n#define YH_SKY2 1\n' + GATLAS + '\n#endif\n';
// inject into a compiled shader's uniforms (lighting.js register / saltlake custom fog materials)
export function s2Uniforms(sh) {
  if (!SKY2) return;
  Object.assign(sh.uniforms, { uS2Amt: S2.amt, uS2Atl: S2.atl, uS2Sun: S2.sun, uS2E: S2.Ec, uS2Wl: S2.wl, uS2KA: S2.kA, uS2Fix: S2.fix, uS2Cap: S2.cap });
  if (!sh.fragmentShader.includes('#define YH_S2U')) sh.fragmentShader = '#define YH_S2U 1\n' + sh.fragmentShader;   // sky-1e: enables the sampler (S2_FOG_PARS)
}
// snippet for materials that replace three's fog_fragment with their own code (saltlake far backdrop / cloud deck)
export const S2_PRE = '\n#ifdef YH_SKY2\n vec3 yhS2Pre = gl_FragColor.rgb;\n#endif\n';
export const S2_POST = '\n#ifdef YH_SKY2\n if ( uS2Amt > 0.0 ) gl_FragColor.rgb = mix( gl_FragColor.rgb, yhS2Cap( gl_FragColor.rgb, yhS2( yhS2Pre, vAtmoDir ) ), uS2Amt * yhS2W( vAtmoDir ) );\n#endif\n';

// LUT passes
const GPASS = /* glsl */`
precision highp float;
uniform vec3 uRayS, uMieS, uMieE, uOzA; uniform float uHR, uHM, uG, uAlb;
${GCOMMON}
void s2Med(float h, out vec3 sr, out vec3 sm, out vec3 ext) { float dR = exp(-h / uHR), dM = exp(-h / uHM), dO = max(0.0, 1.0 - abs(h - 25.0) / 15.0);
  sr = uRayS * dR; sm = uMieS * dM; ext = sr + uMieE * dM + uOzA * dO; }
vec3 gLR;   // ref-sky-2: Rayleigh single-scatter part of the last integ() (camera response / polariser share)
#ifndef S2_NO_TR
uniform sampler2D uTr;
vec3 trL(float r, float mu) { return texture2D(uTr, s2TrUV(r, mu)).rgb; }
#endif
#ifndef S2_NO_MS
uniform sampler2D uMs;
vec3 msL(float r, float cs) { vec2 uv = clamp(vec2(cs * 0.5 + 0.5, (r - S2RB) / (S2RT - S2RB)), 0.0, 1.0); return texture2D(uMs, (uv + 0.5 / 32.0) * (32.0 / 33.0)).rgb; }
#endif
float hgP(float c, float g) { float g2 = g * g; return (1.0 - g2) / (4.0 * S2PI * pow(max(1.0 + g2 - 2.0 * g * c, 1e-4), 1.5)); }
#ifndef S2_NO_TR
// integrate along V from P0 (planet-centred, z up) — sebh IntegrateScatteredLuminance; mode bits: 1 variable steps, 2 ground, 4 uniform phase, 8 use MS
void integ(vec3 P0, vec3 V, vec3 Sd, float tMaxMax, int N, int mode, out vec3 L, out vec3 T, out vec3 F) {
  float r0 = length(P0), mu = dot(P0, V) / r0;
  float tB = s2RS(r0, mu, S2RB), tT = s2RS(r0, mu, S2RT);
  float tMax = tB < 0.0 ? (tT < 0.0 ? 0.0 : tT) : (tT > 0.0 ? min(tT, tB) : tB);
  bool hitG = tB > 0.0 && tMax == tB; tMax = min(tMax, tMaxMax); hitG = hitG && tMax == tB;
  float c = dot(V, Sd);
  bool uni = (mode / 4) % 2 == 1, var = mode % 2 == 1, useMS = (mode / 8) % 2 == 1, gnd = (mode / 2) % 2 == 1;
  float phM = uni ? 1.0 / (4.0 * S2PI) : hgP(c, uG), phR = uni ? 1.0 / (4.0 * S2PI) : 3.0 / (16.0 * S2PI) * (1.0 + c * c);
  L = vec3(0.0); T = vec3(1.0); F = vec3(0.0); gLR = vec3(0.0);
  float fN = float(N);
  for (int i = 0; i < 128; i++) { if (i >= N) break;
    float a = float(i) / fN, b = float(i + 1) / fN; if (var) { a *= a; b *= b; }
    float t0 = a * tMax, t1 = b * tMax, t = t0 + (t1 - t0) * 0.3, dt = t1 - t0;
    vec3 P = P0 + t * V; float ph = length(P); vec3 up = P / ph;
    vec3 sr, sm, ext; s2Med(ph - S2RB, sr, sm, ext);
    vec3 sT = exp(-ext * dt);
    float szc = dot(Sd, up);
    vec3 Ts = trL(ph, szc);
    float sh = s2RS(ph, szc, S2RB) >= 0.0 ? 0.0 : 1.0;
    vec3 sc = sr + sm, e = max(ext, vec3(1e-9));
    vec3 Sv = sh * Ts * (sm * phM + sr * phR);
    vec3 SvR = sh * Ts * sr * phR; gLR += T * (SvR - SvR * sT) / e;
#ifndef S2_NO_MS
    if (useMS) Sv += msL(ph, szc) * sc;
#endif
    L += T * (Sv - Sv * sT) / e; F += T * (sc - sc * sT) / e; T *= sT; }
  if (gnd && hitG) { vec3 Pg = P0 + tB * V; float pn = length(Pg); vec3 ug = Pg / pn; float ndl = clamp(dot(ug, Sd), 0.0, 1.0);
    L += trL(pn, ndl) * T * ndl * uAlb / S2PI; } }
#endif
// sky-view style inverse mapping: uv (sub-texel) → view zenith angle / light-view cosine for eye radius r
vec3 s2UVDir(vec2 uv0, float r, vec2 res) { vec2 uv = (uv0 - 0.5 / res) * (res / (res - 1.0));
  float Vh = sqrt(max(r * r - S2RB * S2RB, 0.0)); float beta = acos(clamp(Vh / r, -1.0, 1.0)); float zh = S2PI - beta; float vza;
  if (uv.y < 0.5) { float c = 1.0 - 2.0 * uv.y; c = 1.0 - c * c; vza = zh * c; } else { float c = uv.y * 2.0 - 1.0; vza = zh + beta * c * c; }
  float cx = uv.x * uv.x, lvc = -(cx * 2.0 - 1.0);
  float sz = sin(vza); return vec3(sz * lvc, sz * sqrt(max(1.0 - lvc * lvc, 0.0)), cos(vza)); }
`;
const FS_T = '#define S2_NO_TR\n#define S2_NO_MS\n' + GPASS + /* glsl */`
void main() { vec2 uv = (gl_FragCoord.xy / vec2(256.0, 64.0) - 0.5 / vec2(256.0, 64.0)) * (vec2(256.0, 64.0) / vec2(255.0, 63.0));
  float rho = S2TH * uv.y, r = sqrt(rho * rho + S2RB * S2RB), dmin = S2RT - r, dmax = rho + S2TH, d = dmin + uv.x * (dmax - dmin);
  float mu = d <= 0.0 ? 1.0 : clamp((S2TH * S2TH - rho * rho - d * d) / (2.0 * r * d), -1.0, 1.0);
  float tT = max(s2RS(r, mu, S2RT), 0.0); vec3 od = vec3(0.0);
  for (int i = 0; i < 40; i++) { float t = tT * (float(i) + 0.5) / 40.0; float h = sqrt(r * r + t * t + 2.0 * r * t * mu) - S2RB;
    vec3 sr, sm, ext; s2Med(h, sr, sm, ext); od += ext * (tT / 40.0); }
  gl_FragColor = vec4(exp(-od), 1.0); }`;
const FS_MS = '#define S2_NO_MS\n' + GPASS + /* glsl */`
void main() { vec2 uv = (gl_FragCoord.xy / 32.0 - 0.5 / 32.0) * (32.0 / 31.0);
  float cs = uv.x * 2.0 - 1.0, r = S2RB + clamp(uv.y + 0.01 / 100.0, 0.0, 1.0) * (S2RT - S2RB - 0.01);
  vec3 Sd = vec3(0.0, sqrt(max(1.0 - cs * cs, 0.0)), cs), P0 = vec3(0.0, 0.0, r), Ls = vec3(0.0), Fs = vec3(0.0), L, T, F;
  for (int i = 0; i < 8; i++) for (int j = 0; j < 8; j++) {
    float th = 2.0 * S2PI * (float(i) + 0.5) / 8.0, ph = acos(1.0 - 2.0 * (float(j) + 0.5) / 8.0);
    vec3 V = vec3(cos(th) * sin(ph), sin(th) * sin(ph), cos(ph));
    integ(P0, V, Sd, 1e9, 20, 2 + 4, L, T, F); Ls += L; Fs += F; }
  Ls /= 64.0; Fs /= 64.0; gl_FragColor = vec4(Ls / max(vec3(1.0) - Fs, vec3(1e-3)), 1.0); }`;
// sky-view (atlas rows 128–235) and AP volume (rows 0–127) in one pass: the fragment position picks the region
const FS_ATL = GPASS + /* glsl */`
uniform float uHC, uSunZ;
void main() { vec2 p = gl_FragCoord.xy; vec3 Sd = vec3(sqrt(max(1.0 - uSunZ * uSunZ, 0.0)), 0.0, uSunZ), L, T, F;
  if (p.y >= 236.0) { gl_FragColor = vec4(texture2D(uTr, vec2(p.x, p.y - 236.0) / vec2(256.0, 64.0)).rgb, 1.0); return; }   // copy transmittance
  if (p.y >= 128.0) { if (p.x > 192.0) { gl_FragColor = vec4(0.0); return; }
    float r = S2RB + uHC; vec3 V = s2UVDir(vec2(p.x, p.y - 128.0) / vec2(192.0, 108.0), r, vec2(192.0, 108.0));
    integ(vec3(0.0, 0.0, r), V, Sd, 1e9, 30, 1 + 8, L, T, F);
    const vec3 S2LY = vec3(0.2126, 0.7152, 0.0722); gl_FragColor = vec4(L, clamp(dot(gLR, S2LY) / max(dot(L, S2LY), 1e-9), 0.0, 1.0)); return; }
  float sl = floor(p.x / 32.0), band = floor(p.y / 32.0);
  float r = S2RB + (band < 2.0 ? uHC : 0.002);
  vec3 V = s2UVDir(vec2(p.x - sl * 32.0, p.y - band * 32.0) / 32.0, r, vec2(32.0));
  float D = 16.0 * pow((sl + 0.5) / 32.0, 2.0);
  integ(vec3(0.0, 0.0, r), V, Sd, D, int(max(2.0, (sl + 1.0) * 2.0)), 8, L, T, F);
  gl_FragColor = vec4(mod(band, 2.0) < 0.5 ? L : T, 1.0); }`;

// dome: sky-view LUT × sun illuminance (camera response on skylight), sun disc, main's thin dome clouds lit by the model and veiled
// by the air in front of them (the haze in-scatter composited OVER the clouds — IMPOSSIBLE #42's missing term)
const DOME_VS = /* glsl */`varying vec3 vWorldPosition; void main() { vec4 wp = modelMatrix * vec4(position, 1.0); vWorldPosition = wp.xyz;
  gl_Position = projectionMatrix * viewMatrix * wp; gl_Position.z = gl_Position.w; }`;
const DOME_FS = /* glsl */`varying vec3 vWorldPosition;
${GATLAS}
uniform vec3 uS2Ew, uS2Cam; uniform float uSunMax, uS2CamR, uS2Cl; uniform float cloudScale, cloudSpeed, cloudCoverage, cloudDensity, cloudElevation, time, uCH, uDomeCl;
vec2 gradient(vec2 i) { vec3 p = fract(i.xyx * vec3(0.1031, 0.1030, 0.0973)); p += dot(p, p.yzx + 33.33); return fract((p.xx + p.yz) * p.zy) * 2.0 - 1.0; }
float noise(vec2 p) { vec2 i = floor(p), f = fract(p); vec2 u = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
  float a = dot(gradient(i), f), b = dot(gradient(i + vec2(1.0, 0.0)), f - vec2(1.0, 0.0)), c = dot(gradient(i + vec2(0.0, 1.0)), f - vec2(0.0, 1.0)), d = dot(gradient(i + vec2(1.0, 1.0)), f - vec2(1.0, 1.0));
  return mix(mix(a, b, u.x), mix(c, d, u.x), u.y) * 1.6; }
float fbm(vec2 p, float drift) { float r = 0.0, a = 1.0; for (int i = 0; i < 4; i++) { r += a * noise(p); a *= 0.5; p = p * 2.0 + drift; } return r; }
void main() {
  vec3 d = normalize(vWorldPosition - cameraPosition); bool mir; float r = s2Eye(mir);
  float cosT = dot(d, uS2Sun);
  // ref-sky-2: camera response (polariser/WB fit) on the polarisable Rayleigh single-scatter share only (uS2CamR 1), so the
  // Mie/multiple-scatter haze stays neutral; uS2CamR 0 = sky-1 behaviour (cam on all skylight). DoP of Rayleigh ∝ sin²θ/(1+cos²θ).
  vec4 svA = s2At(s2DirUV(r, d, uS2Sun, vec2(192.0, 108.0)) * vec2(192.0, 108.0) + vec2(0.0, 128.0));
  float pol = svA.a * (1.0 - cosT * cosT) / (1.0 + cosT * cosT);
  vec3 camK = mix(uS2Cam, mix(vec3(1.0), uS2Cam, clamp(pol * 1.6, 0.0, 1.0)), uS2CamR);   // 1.6 ≈ 1/mean(pol) over the fit sky 【估, refit】
  vec3 sky = svA.rgb * uS2E * camK;
  // sun disc 0.53°, limb-darkened, clamped like main's skyMax (bloom must not veil the frame)
  float ca = 0.99998930; if (cosT > ca) { float x = clamp(acos(clamp(cosT, -1.0, 1.0)) / 0.0046251, 0.0, 1.0);
    sky += min(uS2Ew * s2TrInf(r, d) / 6.8e-5 * (1.0 - 0.6 * (1.0 - sqrt(1.0 - x * x))), vec3(uSunMax)); }
  if (d.y > 0.0 && cloudCoverage > 0.0 && uDomeCl > 0.0) {   // three.js Sky.js cloud field (MIT), same uniforms as main
    float elevation = mix(1.0, 0.1, cloudElevation); vec2 cuv = d.xz / (d.y * elevation) * cloudScale + time * cloudSpeed;
    float evolve = time * cloudSpeed * 300.0; float cn = clamp(fbm(cuv * 1000.0, evolve) * 0.7 + 0.5, 0.0, 1.0);
    float region = noise(cuv * 300.0) * 0.37 + 0.5; float cov = clamp(cloudCoverage + (region - 0.5) * 0.6, 0.0, 1.0);
    float th = 1.0 - cov; float cm = smoothstep(th, th + 0.3, cn); float hf = smoothstep(0.0, 0.03 + 0.06 * cloudElevation, d.y); cm *= hf;
    float depth = max(0.0, cn - th), beer = exp(-depth * 4.0), powder = 1.0 - beer * beer;
    float shade = mix(0.45, 1.0, clamp(beer * powder * 2.6, 0.0, 1.0));
    float silver = clamp(0.51 / pow(1.49 - cosT * 1.4, 1.5), 0.0, 3.0), edge = cm * (1.0 - cm) * 4.0;
    float rc = S2RB + uCH; vec3 Tsc = s2Tr(rc, uS2Sun.y);
    vec3 Lc = uS2Ew * Tsc * uS2Cl * (shade + silver * edge * 0.6) + s2Sky(rc, vec3(0.0, 1.0, 0.0)) * uS2E;
    float alpha = (1.0 - exp(-depth * cloudDensity * 12.0)) * hf * uDomeCl;
    float dk = (uCH - (r - S2RB)) / max(d.y, 0.02); vec3 Tc = s2TrSeg(r, d, dk), Ti = s2TrInf(r, d);
    vec3 w = clamp((vec3(1.0) - Tc) / max(vec3(1.0) - Ti, vec3(1e-4)), 0.0, 1.0);
    sky = mix(sky, Lc * Tc + w * s2Sky(r, d) * uS2E, alpha); }
  gl_FragColor = vec4(sky, (mir && uS2Fix > 0.5) ? 0.0 : uS2Amt);   // sky-1h: ?s2apfix=1 → mirror pass keeps main's Sky.js
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

// ---------------------------------------------------------------------------------------------------- JS side
const LAM = [0.680, 0.550, 0.440];
function atmoParams(aod) {
  const K = S2K, tau = LAM.map((l) => aod * Math.pow(l / 0.55, -K.alpha)), me = tau.map((t) => t / K.HM);
  return { uRayS: new THREE.Vector3(5.802e-3, 13.558e-3, 33.1e-3), uMieE: new THREE.Vector3(...me), uMieS: new THREE.Vector3(...me.map((x) => x * K.ssa)),
    uOzA: new THREE.Vector3(0.650e-3, 1.881e-3, 0.085e-3), uHR: 8.0, uHM: K.HM, uG: K.g, uAlb: K.alb };
}
// CPU sun transmittance (lake level, given elevation) for the TOA calibration
function sunT(aod, elDeg) {
  const p = atmoParams(aod), mu = Math.sin(THREE.MathUtils.degToRad(Math.max(elDeg, 0.5))), RB = 6360, RT = 6460, r = RB + 0.002;
  const tT = -r * mu + Math.sqrt(r * r * (mu * mu - 1) + RT * RT), od = [0, 0, 0];
  for (let i = 0; i < 64; i++) { const t = tT * (i + 0.5) / 64, h = Math.sqrt(r * r + t * t + 2 * r * t * mu) - RB;
    const dR = Math.exp(-h / 8), dM = Math.exp(-h / p.uHM), dO = Math.max(0, 1 - Math.abs(h - 25) / 15);
    ['x', 'y', 'z'].forEach((c, k) => { od[k] += (p.uRayS[c] * dR + p.uMieE[c] * dM + p.uOzA[c] * dO) * tT / 64; }); }
  return od.map((o) => Math.exp(-o));
}
export class Sky2 {
  constructor(renderer, scene, skyMesh) {
    this.r = renderer; this.key0 = ''; this.key1 = ''; this.ms = 0;
    const rt = (w, h) => { const t = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: false });
      t.texture.wrapS = t.texture.wrapT = THREE.ClampToEdgeWrapping; return t; };
    this.tr = rt(256, 64); this.msRT = rt(32, 32); this.atl = rt(ATW, ATH); S2.atl.value = this.atl.texture;
    const U = this.U = { uRayS: { value: new THREE.Vector3() }, uMieS: { value: new THREE.Vector3() }, uMieE: { value: new THREE.Vector3() }, uOzA: { value: new THREE.Vector3() },
      uHR: { value: 8 }, uHM: { value: 1.2 }, uG: { value: 0.8 }, uAlb: { value: 0.2 }, uTr: { value: this.tr.texture }, uMs: { value: this.msRT.texture }, uHC: { value: 0.05 }, uSunZ: { value: 1 } };
    const { uTr, uMs, ...U0 } = U;   // ref-sky-2: T pass gets no sampler, MS pass only uTr, atlas pass both (WebGL feedback-loop rule)
    const mk = (fs, uu) => new FullScreenQuad(new THREE.ShaderMaterial({ uniforms: uu, vertexShader: 'void main(){ gl_Position = vec4(position.xy, 0.0, 1.0); }', fragmentShader: fs, depthTest: false, depthWrite: false }));
    this.qT = mk(FS_T, U0); this.qM = mk(FS_MS, { ...U0, uTr }); this.qA = mk(FS_ATL, U);
    // dome over main's Sky.js box (same geometry/position); alpha = zone × daylight weight → at 0 hidden, main's sky untouched
    const su = skyMesh.material.uniforms;
    this.domeU = { uS2Amt: S2.amt, uS2Atl: S2.atl, uS2Sun: S2.sun, uS2E: S2.Ec, uS2Ew: S2.E, uS2Wl: S2.wl, uS2KA: S2.kA, uS2Fix: S2.fix, uS2Cap: S2.cap, uSunMax: S2.sunMax, uS2Cam: S2.cam, uS2CamR: { value: S2K.camR }, uS2Cl: { value: S2K.cl },
      cloudScale: su.cloudScale, cloudSpeed: su.cloudSpeed, cloudCoverage: su.cloudCoverage, cloudDensity: su.cloudDensity, cloudElevation: su.cloudElevation, time: su.time,
      uCH: { value: S2K.cloudH }, uDomeCl: { value: 1 } };
    const dm = new THREE.ShaderMaterial({ uniforms: this.domeU, vertexShader: DOME_VS, fragmentShader: DOME_FS, side: THREE.BackSide, depthWrite: false, transparent: true });
    const dome = this.dome = new THREE.Mesh(skyMesh.geometry, dm); dome.scale.copy(skyMesh.scale); dome.name = 'sky2-dome';
    dome.renderOrder = -100; dome.frustumCulled = false; dome.userData.noAO = true; dome.visible = false; scene.add(dome);
    this.sky = skyMesh;
  }
  _pass(q, target, vp) {
    const r = this.r, prev = r.getRenderTarget(), pAuto = r.autoClear; r.autoClear = false;
    target.viewport.set(...vp); target.scissor.set(...vp); target.scissorTest = true;
    r.setRenderTarget(target); q.render(r); target.scissorTest = false; target.viewport.set(0, 0, target.width, target.height);
    r.setRenderTarget(prev); r.autoClear = pAuto;
  }
  // wx = weather.state; vis = fog visibility (m); sunDir world; el deg; sunLum0 / sunCol = lighting.js table sun (scene units, no overcast)
  update(camera, wx, vis, sunDir, el, sunLum0, amt, skyMax) {
    S2.amt.value = amt; S2.mistK.value = 1 - amt * (1 - S2K.mist); this.dome.visible = amt > 0; this.dome.position.copy(this.sky.position);
    if (amt <= 0) return;
    const K = S2K, aodVis = 3.912 * K.HM / Math.max(vis, 500) * 1000, aodWx = wx && wx.aod != null && isFinite(wx.aod) ? wx.aod : aodVis;
    const aod = K.aod0 ?? (K.aodV > 0 ? Math.min(aodWx, aodVis) : aodWx);
    this.aod = aod;
    const k0 = aod.toFixed(4);
    if (k0 !== this.key0) {   // atmosphere changed → transmittance + multiple scattering
      this.key0 = k0; const p = atmoParams(aod); for (const n in p) { if (this.U[n].value.isVector3) this.U[n].value.copy(p[n]); else this.U[n].value = p[n]; }
      this._pass(this.qT, this.tr, [0, 0, 256, 64]); this._pass(this.qM, this.msRT, [0, 0, 32, 32]); this.key1 = '';
      if (!this.msChecked) { this.msChecked = true; const b = new Uint16Array(4); this.r.readRenderTargetPixels(this.msRT, 31, 0, 1, 1, b);
        const v = THREE.DataUtils.fromHalfFloat(b[1]); if (!(v > 0)) console.warn('s2diag MS LUT EMPTY (draw dropped?) g=' + v); else if (QS.get('s2diag') === '1') console.log('s2diag MSCHK ok g=' + v.toPrecision(4)); } }
    const hc = Math.max((camera.position.y - S2.wl.value) * 0.001, 0.002);
    const k1 = sunDir.x.toFixed(4) + sunDir.y.toFixed(4) + sunDir.z.toFixed(4) + '|' + (hc * 1000 / 2).toFixed(0);   // sun or eye height (2 m steps); never yaw
    if (k1 !== this.key1) { this.key1 = k1; this.U.uHC.value = hc; this.U.uSunZ.value = sunDir.y; this._pass(this.qA, this.atl, [0, 0, ATW, ATH]); this.builds = (this.builds || 0) + 1;  if (QS.get('s2diag') === '1' && this.builds <= 4) this._diag(aod, hc); }
    S2.sun.value.copy(sunDir);
    const Tr = sunT(K.aodRef, el), lumT = 0.2126 * Tr[0] + 0.7152 * Tr[1] + 0.0722 * Tr[2], Et = sunLum0 / Math.max(lumT, 1e-3);
    S2.E.value.setScalar(Et);                                                     // TOA sun (white) — direct sun / clouds
    if (K.camR > 0) { S2.Ec.value.setScalar(Et * K.kV); S2.cam.value.set(...K.cam); }   // ref-sky-2: cam applied in the dome on the Rayleigh share
    else { S2.Ec.value.set(Et * K.kV * K.cam[0], Et * K.kV * K.cam[1], Et * K.kV * K.cam[2]); S2.cam.value.set(1, 1, 1); }   // sky-1: gain × camera response on all skylight
    S2.sunMax.value = skyMax; this.Et = Et;
  }
}
// sky-1 loop 2 diagnostic (?s2diag=1): atlas texels (sky-view / AP / transmittance copy) + the scale terms → console (shots logs)
Sky2.prototype._diag = function (aod, hc) {
  try { const r = this.r, b = new Uint16Array(4), f = THREE.DataUtils.fromHalfFloat, px = (x, y) => { r.readRenderTargetPixels(this.atl, x, y, 1, 1, b); return [f(b[0]), f(b[1]), f(b[2])].map((v) => +v.toPrecision(4)); };
    const sv = {}; for (const v of [5, 20, 40, 52]) for (const u of [0, 96, 191]) sv[u + ',' + v] = px(u, 128 + v);
    const ms = []; for (const [x, y] of [[16, 0], [31, 0], [16, 16]]) { const bb = new Uint16Array(4); r.readRenderTargetPixels(this.msRT, x, y, 1, 1, bb); ms.push([f(bb[0]), f(bb[1]), f(bb[2])].map((v) => +v.toPrecision(4))); }
    console.log('s2diag A ' + JSON.stringify({ b: this.builds, aod: +aod.toFixed(4), hc: +hc.toFixed(4), sunZ: +this.U.uSunZ.value.toFixed(4), mieS: this.U.uMieS.value.toArray().map((v) => +v.toPrecision(3)), g: this.U.uG.value, amt: S2.amt.value, E: S2.E.value.x.toPrecision(4), Ec: S2.Ec.value.toArray().map((v) => +v.toPrecision(4)), expo: +r.toneMappingExposure.toFixed(4) }));
    console.log('s2diag SV ' + JSON.stringify(sv));
    console.log('s2diag MS ' + JSON.stringify(ms) + ' TR ' + JSON.stringify([px(0, 236), px(128, 236), px(255, 236), px(128, 268)]) + ' AP ' + JSON.stringify([px(16 * 32 + 16, 16), px(31 * 32 + 16, 16), px(31 * 32 + 16, 48)]));
  } catch (e) { console.log('s2diag ERR ' + e.message); } };
export const _GLSL = { GATLAS, GPASS, FS_T, FS_MS, FS_ATL, DOME_FS };   // offline GLSL check (work harness)
