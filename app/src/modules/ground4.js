// city-ground-g4 (M2 R0): plan-driven ground materials on the city ground. Needs tiles built with CITY_G4=1
// (manifest.g4, one t_r_c_g4.png per tile — both tile sets now are); on by default, ?g4=0 keeps the legacy raster.
// The weight map is RGB (r paving_grey, g ve.turf, b bare_soil) in the ground mesh's own UV space (image row 0 = tile z min,
// sampled with 1 - uv.y because build_city.py writes the ground uv v-up);
// whatever the plan does not claim keeps the legacy raster, weight 1 − r − g − b, so roads / water / 城中村 / 农田 are untouched.
//   paving_grey — Poly Haven large_grey_tiles (CC0, public/tex), 2 m repeat; tinted to the pipeline's WorldCover 50 built-up
//                 constant (150,146,138), i.e. tint = that target / the texture's measured linear mean — the paved blocks keep
//                 the colour the city ground already has there
//   ve.turf     — albedo only (grass.js owns the blades): two tones + noise; mean = the north-world belt lawn albedo that the
//                 veggrade.js chain produces (grass_col.jpg × 0x92c58e → vgrs/vgrr → GROUND.grass → G3K.belt chroma → gr4lb 1.8,
//                 + its 20 % straw mix) = #5a601c, the one lawn in the repo calibrated against photos
//   bare_soil   — two tones + noise; mean = the pipeline's WorldCover 60 bare-ground constant (170,160,140)
// Colours come from palettes already in the repo (pipeline/build_city.py, veggrade.js) — no reference-photo pixels.
// Noise is an integer-hashed value noise: a sin() hash on ±12 km world coordinates shimmers at mobile precision.
import * as THREE from 'three';

const MAP_FIX = (() => {
  try {
    return typeof location !== 'undefined' ? new URLSearchParams(location.search).get('mapfix') !== '0' : true;
  } catch {
    return true;
  }
})();

let pavTex = null;
const pavReady = () => pavTex || (pavTex = new Promise((res, rej) => {
  const t = new THREE.TextureLoader().load(import.meta.env.BASE_URL + 'tex/large_grey_tiles_Diffuse.webp', () => {
    t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; res(t); }, undefined, rej);
}));

export const g4On = (Q, man) => {
  if (!man?.g4 || Q.get('g4') === '0') return false;
  if (Q.get('g4') === '1') return true;
  return true;   // a1-one-view: main's player default (?g4=0 off)
};

/** Weight map of one tile. Not flipped: build_city.py writes the ground uv v-up, so the shader samples with 1 - v. */
export async function g4Tile(base, file, st) {
  const r = await fetch(base + file); const b = await r.blob(); if (st) st.bytes += b.size;
  const bm = await createImageBitmap(b, { colorSpaceConversion: 'none' });
  const t = new THREE.Texture(bm); t.flipY = false; t.colorSpace = THREE.NoColorSpace;
  t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter;
  t.generateMipmaps = true; t.needsUpdate = true;
  await pavReady();
  return t;
}

const PARS = `
varying vec3 vG4W; varying vec2 vG4Uv;
uniform sampler2D g4Map; uniform sampler2D g4Pav;
uniform vec3 g4PavTint; uniform vec3 g4TurfA; uniform vec3 g4TurfB; uniform vec3 g4SoilA; uniform vec3 g4SoilB; uniform float g4Warp;
uint g4h(ivec2 i) { uint h = (uint(i.x) * 1597334673u) ^ (uint(i.y) * 3812015801u); h ^= h >> 16; h *= 0x7feb352du; h ^= h >> 15; h *= 0x846ca68bu; h ^= h >> 16; return h; }
float g4r(ivec2 i) { return float(g4h(i) >> 8) / 16777216.0; }
float g4n(vec2 p) { vec2 i = floor(p), f = p - i; f = f * f * (3.0 - 2.0 * f); ivec2 c = ivec2(i);
  return mix(mix(g4r(c), g4r(c + ivec2(1, 0)), f.x), mix(g4r(c + ivec2(0, 1)), g4r(c + ivec2(1, 1)), f.x), f.y); }
`;

// after <color_fragment>: the legacy part (raster × the cseam plaster detail) is already in diffuseColor
// fwidth / texture2D stay outside the branch: implicit derivatives are undefined in non-uniform control flow.
// The paving texture still carries ±13 grey at its 2 m repeat once the mips have averaged the joints out, which
// reads as a 2 m screen-door grid from the air, so it fades to its own mean (mip 10 is a single texel) with distance.
const MAIN = `
{ vec2 P = vG4W.xz, wuv = vec2(vG4Uv.x, 1.0 - vG4Uv.y);
  vec3 gw = texture2D(g4Map, wuv).rgb;
  // the soil patches are a 10 m classification softened by 2 px, so their outlines are smooth blobs that read as puddles on
  // the paving; look the soil channel up again up to ±2 m away along a 6 m noise so the edge breaks up like earth
  gw.b = texture2D(g4Map, wuv + (vec2(g4n(P / 6.1), g4n(P / 6.1 + 41.0)) - 0.5) * g4Warp).b;
  // the weight map is 1.56 m/px, so a bilinear lookup spreads every edge over a whole texel; re-sharpen against the
  // screen-space derivative and the transition stays ~2 px wide at any altitude instead of a 1.5 m gradient on the ground
  vec3 ge = clamp(fwidth(gw), 0.02, 0.5);
  gw = smoothstep(0.5 - ge, 0.5 + ge, gw);
  // the soil lookup is warped, so it can claim ground the unwarped paving / turf already hold; give the soil the overlap
  // and shrink the other two, or the three add up to more than 1 there and leave a pale rim around every patch
  float g4room = max(1.0 - gw.b, 0.0), g4rg = gw.r + gw.g;
  if (g4rg > g4room) { float k = g4room / g4rg; gw.r *= k; gw.g *= k; }
  float gl = clamp(1.0 - gw.r - gw.g - gw.b, 0.0, 1.0);
  float fw = max(fwidth(P.x), fwidth(P.y));
  // 2 m of tile = 16 px at 0.12 m/px: above that the tile-to-tile tone is a screen-door grid, so only the mean is left
  vec3 pav = mix(texture2D(g4Pav, P / 2.0).rgb, textureLod(g4Pav, vec2(0.5), 10.0).rgb, smoothstep(0.03, 0.12, fw));
  if (gl < 0.999) {
    float nB = g4n(P / 3.1), nC = g4n(P / 0.31);
    float fB = clamp(1.0 - fw * 1.2, 0.0, 1.0), fC = clamp(1.0 - fw * 4.0, 0.0, 1.0);   // footprint fade: no shimmer far away
    vec3 cP = pav * g4PavTint * (1.0 + 0.14 * (g4n(P / 23.0) - 0.5) + 0.06 * (nB - 0.5) * fB);
    vec3 cT = mix(g4TurfA, g4TurfB, g4n(P / 37.0)) * (1.0 + 0.10 * (g4n(P / 90.0) - 0.5) + 0.18 * (nB - 0.5) * fB + 0.24 * (nC - 0.5) * fC);
    vec3 cS = mix(g4SoilA, g4SoilB, g4n(P / 29.0)) * (1.0 + 0.12 * (g4n(P / 90.0) - 0.5) + 0.20 * (nB - 0.5) * fB + 0.26 * (nC - 0.5) * fC);
    diffuseColor.rgb = diffuseColor.rgb * gl + cP * gw.r + cT * gw.g + cS * gw.b;
  } }
`;

const MAIN_MF1 = `
{ vec2 P = vG4W.xz, wuv = vec2(vG4Uv.x, 1.0 - vG4Uv.y);
  vec2 g4Jit = (vec2(g4n(P / 12.5), g4n(P / 12.5 + 37.3)) - 0.5) * (g4Warp * 2.4);
  vec3 gw = texture2D(g4Map, wuv + g4Jit).rgb;
  gw.b = texture2D(g4Map, wuv + g4Jit * 0.45).b;
  float nB = g4n(P / 3.1);
  float nM1 = g4n(P / 28.0 + 3.1), nM2 = g4n(P / 85.0 + 11.7);
  float nC = fract(nB * 1.73 + nM1 * 0.61);
  float nM3 = nM2 * 0.7 + nM1 * 0.3;
  float edgeJit = (nB - 0.5) * 0.16 + (nM1 - 0.5) * 0.08;
  gw.g = clamp(gw.g + edgeJit, 0.0, 1.0);
  vec3 ge = clamp(fwidth(gw) + 0.025, 0.025, 0.16);
  gw = smoothstep(0.5 - ge, 0.5 + ge, gw);
  float g4room = max(1.0 - gw.b, 0.0), g4rg = gw.r + gw.g;
  if (g4rg > g4room) { float k = g4room / g4rg; gw.r *= k; gw.g *= k; }
  float g4Curb = 4.0 * gw.g * (1.0 - gw.g);
  float gl = clamp(1.0 - gw.r - gw.g - gw.b, 0.0, 1.0);
  float fw = max(fwidth(P.x), fwidth(P.y));
  vec3 pav = mix(texture2D(g4Pav, P / 2.0).rgb, textureLod(g4Pav, vec2(0.5), 10.0).rgb, smoothstep(0.06, 0.24, fw));
  float fB = clamp(1.0 - fw * 1.2, 0.0, 1.0), fC = clamp(1.0 - fw * 4.0, 0.0, 1.0);
  float fMidTile = 1.0 - smoothstep(0.14, 0.52, fw);
  vec2 midCell = P / 6.0;
  vec2 midF = abs(fract(midCell) - 0.5);
  float midJoint = smoothstep(0.46, 0.50, max(midF.x, midF.y)) * fMidTile;
  float midVar = (g4r(ivec2(floor(midCell))) - 0.5) * 0.09 * fMidTile;
  float blkVar = (g4r(ivec2(floor(P / 18.0))) - 0.5) * 0.09;
  float g4Dapple = mix(0.76, 1.18, nM1 * 0.55 + nM2 * 0.30 + nM3 * 0.15);
  vec3 cP = pav * g4PavTint * (0.94 + 0.18 * (nM2 - 0.5) + 0.12 * (nM1 - 0.5) + 0.08 * (nB - 0.5) * fB + blkVar);
  cP = cP * (1.0 + midVar) * (1.0 - midJoint * 0.16);
  vec3 cT = mix(g4TurfA, g4TurfB, nM1 * 0.5 + nM2 * 0.5) * g4Dapple * (1.0 + 0.16 * (nB - 0.5) * fB + 0.18 * (nC - 0.5) * fC);
  // Soft organic urban parcel variation (replaces uniform flat beige without sharp artificial grid cuts)
  float uPatch = g4n(P / 26.0 + 7.3) * 0.6 + nM2 * 0.4;
  float uSlate = smoothstep(0.62, 0.78, uPatch);
  float uMoss = smoothstep(0.64, 0.80, nM1 * 0.65 + nB * 0.35);
  cP = mix(cP, cP * vec3(0.74, 0.76, 0.79), uSlate * 0.68);
  cP = mix(cP, cT * 0.88, uMoss * (1.0 - uSlate * 0.7) * 0.08);
  // Replace stark bare yellow soil inside urban areas with permeable grey pavers + natural turf patches
  float soilLawn = smoothstep(0.42, 0.68, nM1 * 0.6 + nB * 0.4);
  vec3 cS = mix(cP * vec3(0.86, 0.88, 0.86), cT * 0.94, soilLawn) * (0.94 + 0.14 * nM2 + 0.10 * (nB - 0.5) * fB + 0.10 * (nC - 0.5) * fC);
  float uEdgeX = 1.0 - smoothstep(1750.0, 2250.0, abs(P.x - 820.0));
  float uEdgeZ = 1.0 - smoothstep(1950.0, 2450.0, abs(P.y + 300.0));
  float inUrbanCore = uEdgeX * uEdgeZ;
  vec3 baseCol = diffuseColor.rgb;
  if (gl > 0.001) {
    float lum0 = dot(baseCol, vec3(0.299, 0.587, 0.114));
    float isWater = smoothstep(0.025, 0.075, baseCol.b - max(baseCol.r, baseCol.g));
    float isDarkRoad = 1.0 - smoothstep(0.095, 0.165, lum0);
    float isGrassBg = smoothstep(0.018, 0.065, baseCol.g - max(baseCol.r, baseCol.b));
    float flatUrban = (1.0 - isWater) * (1.0 - isDarkRoad) * (1.0 - isGrassBg);
    float sharpGrass = smoothstep(0.42, 0.58, isGrassBg + (nB - 0.5) * 0.18);
    float bgCurb = 4.0 * sharpGrass * (1.0 - sharpGrass);
    vec3 crispUrban = mix(cP, cT, sharpGrass) * (1.0 - 0.14 * bgCurb);
    baseCol = mix(baseCol, cP, flatUrban * inUrbanCore * 0.72);
    baseCol = mix(baseCol, crispUrban, isGrassBg * inUrbanCore * 0.78);
    // Neutralize bright sandy-yellow demolition/vacant lots in the fallback satellite raster
    float warmSoil = smoothstep(0.025, 0.11, diffuseColor.r - diffuseColor.b)
      * smoothstep(0.22, 0.44, diffuseColor.r)
      * smoothstep(0.18, 0.36, diffuseColor.g);
    vec3 urbanFill = mix(
      pav * g4PavTint * (0.86 + 0.14 * nM2 + blkVar) * (1.0 + midVar) * (1.0 - midJoint * 0.16),
      mix(g4TurfA, g4TurfB, nM1 * 0.6 + nM2 * 0.4) * g4Dapple,
      smoothstep(0.46, 0.72, uPatch * 0.65 + nM1 * 0.35)
    );
    baseCol = mix(baseCol, urbanFill, warmSoil * inUrbanCore * 0.82 * (1.0 - isWater) * (1.0 - isDarkRoad));
    // Harmonize outer rural city tiles with sl-far / sl-face olive-field palette (eliminates R12 harsh seam)
    float swPlain = smoothstep(-3200.0, -4500.0, P.x) * smoothstep(1100.0, 2400.0, P.y);
    vec3 ruralCol = mix(vec3(0.18, 0.19, 0.15), vec3(0.24, 0.23, 0.18), nM1 * 0.6 + nM2 * 0.4) * (0.94 + 0.12 * nB);
    vec3 slPlainCol = mix(vec3(0.100, 0.110, 0.092), vec3(0.126, 0.132, 0.108), nM1 * 0.55 + nM2 * 0.45) * (0.95 + 0.10 * nB);
    ruralCol = mix(ruralCol, slPlainCol, swPlain);
    float ruralW = mix(0.72, 0.96, swPlain);
    baseCol = mix(baseCol, ruralCol, (1.0 - inUrbanCore) * (1.0 - isWater) * (1.0 - isDarkRoad) * ruralW);
  }
  diffuseColor.rgb = (baseCol * gl + cP * gw.r + cT * gw.g + cS * gw.b) * (1.0 - 0.16 * g4Curb * inUrbanCore);
  {
    float swPlain2 = smoothstep(-3200.0, -4500.0, P.x) * smoothstep(1100.0, 2400.0, P.y);
    if (swPlain2 > 0.001 && gl < 0.999) {
      float lum1 = dot(diffuseColor.rgb, vec3(0.299, 0.587, 0.114));
      float isRoad1 = 1.0 - smoothstep(0.085, 0.155, lum1);
      float isWat1 = smoothstep(0.025, 0.075, diffuseColor.b - max(diffuseColor.r, diffuseColor.g));
      vec3 slPlain2 = mix(vec3(0.100, 0.110, 0.092), vec3(0.126, 0.132, 0.108), nM1 * 0.55 + nM2 * 0.45) * (0.95 + 0.10 * nB);
      diffuseColor.rgb = mix(diffuseColor.rgb, slPlain2, swPlain2 * (1.0 - isRoad1) * (1.0 - isWat1) * (1.0 - gl) * 0.92);
    }
  }
}
`;

/** Replaces the ground material's hook. `detail` (the cseam plaster hook) stays on the legacy part. */
export function g4Hook(m, map, detail, tileSpan = 1600, cacheKey = 'city-ground-g4-7') {
  const U = { g4Map: { value: map }, g4Pav: { value: null }, g4Warp: { value: 4.0 / tileSpan },
    g4PavTint: { value: MAP_FIX ? new THREE.Color(1.12, 1.15, 1.22) : new THREE.Color(1.271, 1.312, 1.408) },
    g4TurfA: { value: new THREE.Color(MAP_FIX ? 0x4d6238 : 0x61661e) }, g4TurfB: { value: new THREE.Color(MAP_FIX ? 0x5f7345 : 0x525a19) },
    g4SoilA: { value: new THREE.Color(MAP_FIX ? 0xaba28d : 0xb5ac95) }, g4SoilB: { value: new THREE.Color(MAP_FIX ? 0x938977 : 0x9e9382) } };
  pavReady().then(t => { U.g4Pav.value = t; });
  m.userData.g4 = U;
  m.onBeforeCompile = (sh) => {
    if (detail) detail(sh);
    Object.assign(sh.uniforms, U);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vG4W; varying vec2 vG4Uv;')
      .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvG4W = (modelMatrix * vec4(transformed, 1.0)).xyz; vG4Uv = uv;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\n' + PARS)
      .replace('#include <color_fragment>', '#include <color_fragment>\n' + (MAP_FIX ? MAIN_MF1 : MAIN));
  };
  const finalKey = MAP_FIX ? (cacheKey + '-mf1') : cacheKey;
  m.userData.hookKey = finalKey; m.customProgramCacheKey = () => finalKey;
}
