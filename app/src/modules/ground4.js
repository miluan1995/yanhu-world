// city-ground-g4 (M2 R0): plan-driven ground materials on the city ground. Needs tiles built with CITY_PLAN=1 CITY_G4=1
// (manifest.g4, one t_r_c_g4.png per tile) and ?plan=1&g4=1 — without either the ground keeps today's raster.
// The weight map is RGB (r paving_grey, g ve.turf, b bare_soil) in the ground mesh's own UV space, sampled with the mesh uv;
// whatever the plan does not claim keeps the legacy raster, weight 1 − r − g − b, so roads / water / 城中村 / 农田 are untouched.
//   paving_grey — Poly Haven large_grey_tiles (CC0, public/tex), 2 m repeat, cooled like roads.js stone
//   ve.turf     — albedo only (grass.js owns the blades): two greens + noise 【估】
//   bare_soil   — loess soil, two tones + noise 【估】
// Noise is an integer-hashed value noise: a sin() hash on ±12 km world coordinates shimmers at mobile precision.
import * as THREE from 'three';

let pavTex = null;
const pavReady = () => pavTex || (pavTex = new Promise((res, rej) => {
  const t = new THREE.TextureLoader().load(import.meta.env.BASE_URL + 'tex/large_grey_tiles_Diffuse.jpg', () => {
    t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; res(t); }, undefined, rej);
}));

export const g4On = (Q, man) => Q.get('g4') === '1' && !!man.g4;

/** Weight map of one tile. Not flipped: the ground uv is glTF-style (v = 0 is the top image row = z min of the tile). */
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
uniform vec3 g4PavTint; uniform vec3 g4TurfA; uniform vec3 g4TurfB; uniform vec3 g4SoilA; uniform vec3 g4SoilB;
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
{ vec3 gw = texture2D(g4Map, vG4Uv).rgb;
  float gl = clamp(1.0 - gw.r - gw.g - gw.b, 0.0, 1.0);
  vec2 P = vG4W.xz; float fw = max(fwidth(P.x), fwidth(P.y));
  vec3 pav = mix(texture2D(g4Pav, P / 2.0).rgb, textureLod(g4Pav, vec2(0.5), 10.0).rgb, smoothstep(0.04, 0.30, fw));
  if (gl < 0.999) {
    float nB = g4n(P / 3.1), nC = g4n(P / 0.31);
    float fB = clamp(1.0 - fw * 1.2, 0.0, 1.0), fC = clamp(1.0 - fw * 4.0, 0.0, 1.0);   // footprint fade: no shimmer far away
    vec3 cP = pav * g4PavTint * (1.0 + 0.14 * (g4n(P / 23.0) - 0.5) + 0.06 * (nB - 0.5) * fB);
    vec3 cT = mix(g4TurfA, g4TurfB, g4n(P / 37.0)) * (1.0 + 0.10 * (g4n(P / 90.0) - 0.5) + 0.18 * (nB - 0.5) * fB + 0.24 * (nC - 0.5) * fC);
    vec3 cS = mix(g4SoilA, g4SoilB, g4n(P / 29.0)) * (1.0 + 0.12 * (g4n(P / 90.0) - 0.5) + 0.20 * (nB - 0.5) * fB + 0.26 * (nC - 0.5) * fC);
    diffuseColor.rgb = diffuseColor.rgb * gl + cP * gw.r + cT * gw.g + cS * gw.b;
  } }
`;

/** Replaces the ground material's hook. `detail` (the cseam plaster hook) stays on the legacy part. */
export function g4Hook(m, map, detail) {
  const U = { g4Map: { value: map }, g4Pav: { value: null }, g4PavTint: { value: new THREE.Color(0.97, 1.0, 1.05) },
    g4TurfA: { value: new THREE.Color(0x5c743c) }, g4TurfB: { value: new THREE.Color(0x4e6634) },
    g4SoilA: { value: new THREE.Color(0x9a8568) }, g4SoilB: { value: new THREE.Color(0x86715a) } };
  pavReady().then(t => { U.g4Pav.value = t; });
  m.userData.g4 = U;
  m.onBeforeCompile = (sh) => {
    if (detail) detail(sh);
    Object.assign(sh.uniforms, U);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vG4W; varying vec2 vG4Uv;')
      .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvG4W = (modelMatrix * vec4(transformed, 1.0)).xyz; vG4Uv = uv;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\n' + PARS)
      .replace('#include <color_fragment>', '#include <color_fragment>\n' + MAIN);
  };
  m.userData.hookKey = 'city-ground-g4-3'; m.customProgramCacheKey = () => 'city-ground-g4-3';
}
