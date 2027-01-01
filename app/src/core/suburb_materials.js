// core/suburb_materials.js — Shared procedural anti-aliased PBR materials for outer districts,
// village rings, Xiezhou town, forecourt pads, and suburban roads (0 B extra network textures).
// Syncs warm window emissives globally with window.__yhNight.
import * as THREE from 'three';

export const uSuburbNight = {
  value: typeof window !== 'undefined' && Number.isFinite(window.__yhNight)
    ? Math.max(0, Math.min(1, window.__yhNight))
    : 0,
};

let nightTimerStarted = false;
function ensureNightSync() {
  if (nightTimerStarted || typeof window === 'undefined' || typeof setInterval === 'undefined') return;
  nightTimerStarted = true;
  const sync = () => {
    const raw = window.__yhNight;
    const n = Number.isFinite(raw) ? Math.max(0, Math.min(1, raw)) : 0;
    if (Math.abs(n - uSuburbNight.value) > 0.004) uSuburbNight.value = n;
  };
  sync();
  setInterval(sync, 250);
}

const NOISE_GLSL = /* glsl */ `
float smHash(vec2 p) {
  p = fract(p * vec2(0.1031, 0.1030));
  p += dot(p, p.yx + 33.33);
  return fract((p.x + p.y) * p.x);
}
float smNoise(vec2 x) {
  vec2 i = floor(x), f = fract(x);
  f = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(smHash(i), smHash(i + vec2(1.0, 0.0)), f.x),
    mix(smHash(i + vec2(0.0, 1.0)), smHash(i + vec2(1.0, 1.0)), f.x),
    f.y
  );
}
`;

export function createUnifiedPadMaterial(kind = 'granite', {
  color = 0xc2bcb2,
  roughness = 0.9,
  polygonOffset = false,
  polygonOffsetFactor = 0,
  polygonOffsetUnits = 0,
  wetKind = null,
} = {}) {
  const mat = new THREE.MeshStandardMaterial({
    color,
    roughness,
    metalness: 0.0,
    polygonOffset,
    polygonOffsetFactor,
    polygonOffsetUnits,
  });
  if (wetKind) mat.userData.wetKind = wetKind;
  const cacheKey = `unified-pad-${kind}${wetKind ? '-' + wetKind : ''}-v1`;
  mat.userData.wetKind = 'asphalt';
  mat.userData.hookKey = cacheKey;
  mat.customProgramCacheKey = () => cacheKey;
  mat.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vUpW;')
      .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvUpW = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    const body = kind === 'lawn'
      ? `{
  vec2 p = vUpW.xz;
  float n1 = smNoise(p * 0.08);
  float n2 = smNoise(p * 0.35 + 17.3);
  float n3 = smNoise(p * 2.4 + 41.9);
  float fFine = 1.0 - smoothstep(0.12, 0.55, max(fwidth(p.x), fwidth(p.y)));
  vec3 tint = mix(vec3(0.86, 0.92, 0.78), vec3(1.12, 1.06, 0.88), n1 * 0.6 + n2 * 0.4);
  diffuseColor.rgb *= tint * (0.90 + 0.18 * n2 + (n3 - 0.5) * 0.18 * fFine);
}`
      : kind === 'asphalt'
      ? `{
  vec2 p = vUpW.xz;
  float nC = smNoise(p * 0.28);
  float nM = smNoise(p * 1.65 + 7.1);
  float nF = smNoise(p * 9.5 + 23.4);
  float fM = 1.0 - smoothstep(0.15, 0.75, max(fwidth(p.x), fwidth(p.y)));
  float fF = 1.0 - smoothstep(0.03, 0.18, max(fwidth(p.x), fwidth(p.y)));
  float wear = sin(p.x * 0.32) * 0.5 + 0.5;
  diffuseColor.rgb *= (0.86 + 0.22 * nC) * (0.93 + 0.14 * (nM - 0.5) * fM) * (0.95 + 0.10 * (nF - 0.5) * fF) * (0.96 + 0.06 * wear);
}`
      : `{
  vec2 p = vUpW.xz;
  vec2 tile = p / 0.6;
  vec2 tf = fract(tile);
  float fw = max(fwidth(tile.x), fwidth(tile.y));
  float fade = 1.0 - smoothstep(0.18, 0.68, fw);
  float edge = min(min(tf.x, 1.0 - tf.x), min(tf.y, 1.0 - tf.y));
  float joint = (1.0 - smoothstep(0.015, 0.055, edge)) * fade;
  float cellVar = (smHash(floor(tile)) - 0.5) * 0.12 * fade;
  float grime = (smNoise(p * 0.14) - 0.5) * 0.14;
  float speck = (smNoise(p * 5.2 + 13.7) - 0.5) * 0.06 * fade;
  diffuseColor.rgb *= (1.0 + cellVar + grime + speck) * (1.0 - 0.24 * joint);
}`;
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vUpW;\n${NOISE_GLSL}`)
      .replace('#include <color_fragment>', `#include <color_fragment>\n${body}`);
  };
  return mat;
}

export function createSuburbRoadMaterial({
  roughness = 0.9,
  polygonOffsetFactor = -2,
  polygonOffsetUnits = -4,
  cacheKey = 'suburb-road-v2',
} = {}) {
  const mat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness,
    metalness: 0.0,
    side: THREE.DoubleSide,
    polygonOffset: true,
    polygonOffsetFactor,
    polygonOffsetUnits,
  });
  mat.userData.wetKind = 'asphalt';
  mat.userData.hookKey = cacheKey;
  mat.customProgramCacheKey = () => cacheKey;
  mat.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec2 aRoadMeta;\nvarying vec3 vSrW;\nvarying vec2 vSrUv;\nvarying vec2 vSrMeta;')
      .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvSrW = (modelMatrix * vec4(transformed, 1.0)).xyz;\nvSrUv = uv;\nvSrMeta = aRoadMeta;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vSrW;\nvarying vec2 vSrUv;\nvarying vec2 vSrMeta;\n${NOISE_GLSL}\nfloat srLine(float d, float hw, float fw){ return 1.0 - smoothstep(hw - fw * 0.5, hw + fw * 0.5, d); }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
{
  vec2 p = vSrW.xz;
  float fw = max(fwidth(p.x), fwidth(p.y));
  float fFine = 1.0 - smoothstep(0.08, 0.45, fw);
  float nMac = smNoise(p * 0.07);
  float nMed = smNoise(p * 0.42 + 19.7);
  float nAgg = smNoise(p * 2.8 + 5.3);
  float patchVar = (smHash(floor(p / 14.0)) - 0.5) * 0.07;
  float vd = length(vViewPosition);
  float rw = vSrMeta.x;
  float rKind = vSrMeta.y;
  diffuseColor.rgb *= (0.88 + 0.18 * nMac + patchVar) * (0.94 + 0.12 * nMed) * (1.0 + (nAgg - 0.5) * 0.16 * fFine);
  if (rw > 0.01) {
    float u = vSrUv.x;
    float s = vSrUv.y;
    if (rKind >= 2.5) {
      // Embankment shoulder gravel skirt (no road markings)
      float grav = smNoise(p * 1.9 + 3.1) * 0.6 + smNoise(p * 6.5) * 0.4;
      diffuseColor.rgb *= 0.80 + 0.34 * grav;
    } else if (rKind >= 1.5) {
      // Railway ballast + concrete/wood sleepers (0.65 m pitch) + twin steel rails
      float ballast = smNoise(p * 4.5) * 0.6 + smNoise(p * 12.0 + 7.7) * 0.4;
      diffuseColor.rgb = mix(vec3(0.18, 0.16, 0.14), vec3(0.30, 0.27, 0.24), ballast);
      float xM = (u - 0.5) * rw;
      float fMark = 1.0 - smoothstep(180.0, 320.0, vd);
      float fwX = max(fwidth(xM), 0.01);
      float slp = (1.0 - smoothstep(0.10, 0.14, abs(fract(s / 0.65) - 0.5) * 0.65)) * (1.0 - smoothstep(1.15, 1.25, abs(xM)));
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.24, 0.21, 0.18), slp * 0.72 * fMark);
      float rail = max(srLine(abs(xM - 0.75), 0.055, fwX), srLine(abs(xM + 0.75), 0.055, fwX));
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.56, 0.58, 0.60), rail * fMark);
    } else if (rKind < 1.5) {
      // Asphalt road: shoulders + wheel ruts + GB 5768 markings by width
      float xM = (u - 0.5) * rw;
      float absX = abs(xM);
      float hw = rw * 0.5;
      float fwX = max(fwidth(xM), 0.015);
      float fMark = 1.0 - smoothstep(200.0, 320.0, vd);
      if (rw >= 5.95 && vd < 340.0) {
        // Subtle hardened gravel shoulder outside edge line
        float shMask = smoothstep(hw - 0.45 - fwX, hw - 0.45 + fwX, absX);
        diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(1.16, 1.13, 1.08), shMask * 0.55 * fMark);
        // Subtle darker wheel-path wear in lane halves
        float laneRef = rw >= 10.95 ? mod(absX, 3.5) - 1.75 : absX - rw * 0.25;
        float rut = exp(-pow((abs(laneRef) - 0.85) / 0.34, 2.0));
        diffuseColor.rgb *= 1.0 - 0.10 * rut * fMark;
        float wear = 0.78 + 0.22 * smNoise(p * 1.15 + 2.9);
        float wLine = 0.0, yLine = 0.0;
        // White solid edge lines
        wLine = max(wLine, srLine(abs(absX - (hw - 0.42)), 0.075, fwX));
        if (rw >= 10.95) {
          // Arterial: double solid yellow centreline + white lane dashes (6 m / 9 m)
          yLine = max(yLine, max(srLine(abs(xM - 0.16), 0.075, fwX), srLine(abs(xM + 0.16), 0.075, fwX)));
          float dash = step(fract(s / 15.0), 0.40);
          float lOff = rw >= 15.95 ? 3.5 : 3.25;
          if (hw - lOff > 1.2) {
            wLine = max(wLine, srLine(abs(absX - lOff), 0.075, fwX) * dash);
          }
          if (rw >= 19.95 && hw - 7.0 > 1.2) {
            wLine = max(wLine, srLine(abs(absX - 7.0), 0.075, fwX) * dash);
          }
        } else {
          // Secondary / county road: dashed yellow centreline (4 m / 6 m)
          float yDash = step(fract(s / 10.0), 0.40);
          yLine = max(yLine, srLine(absX, 0.075, fwX) * yDash);
        }
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.46, 0.46, 0.44), wLine * fMark * wear);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.48, 0.34, 0.06), yLine * fMark * wear);
      }
    }
  }
}`);
  };
  return mat;
}

export function attachSuburbBuildingShader(mat, {
  hookKey = 'suburb-bld-v2',
  bayW = 3.4,
  floorH = 3.0,
  roofScale = 18.0,
  nightIntensity = 0.85,
} = {}) {
  ensureNightSync();
  mat.userData.hookKey = hookKey;
  mat.customProgramCacheKey = () => hookKey;
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uSuburbNight = uSuburbNight;
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vSbP;\nvarying vec3 vSbN;')
      .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvSbP = (modelMatrix * vec4(transformed, 1.0)).xyz;\nvSbN = mat3(modelMatrix) * objectNormal;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>\nuniform float uSuburbNight;\nvarying vec3 vSbP;\nvarying vec3 vSbN;\n${NOISE_GLSL}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
{
  vec3 nRaw = vSbN;
  float nLen = length(nRaw);
  vec3 nW = nLen > 1e-6 ? (nRaw / nLen) : vec3(0.0, 1.0, 0.0);
  float isWall = step(abs(nW.y), 0.55);
  vec2 tRaw = vec2(-nW.z, nW.x);
  float tLen = length(tRaw);
  vec2 t = tLen > 1e-5 ? (tRaw / tLen) : vec2(1.0, 0.0);
  float uCoord = dot(vSbP.xz, t);
  vec2 g = vec2(uCoord / ${bayW.toFixed(2)}, vSbP.y / ${floorH.toFixed(2)});
  vec2 f = fract(g), fw = fwidth(g);
  float fade = clamp(1.55 - max(fw.x, fw.y) * 2.4, 0.0, 1.0) * isWall;
  float bHash = smHash(floor(vSbP.xz / 18.0));
  vec3 bTint = mix(
    mix(vec3(1.05, 1.00, 0.92), vec3(0.95, 0.97, 1.00), smoothstep(0.0, 0.5, bHash)),
    mix(vec3(1.04, 0.94, 0.86), vec3(0.92, 0.90, 0.88), smoothstep(0.5, 1.0, bHash)),
    step(0.5, bHash)
  );
  float winX = step(0.20, f.x) * step(f.x, 0.80);
  float winY = step(0.30, f.y) * step(f.y, 0.80);
  float win = winX * winY;
  float frame = (step(0.18, f.x) * step(f.x, 0.82) * step(0.28, f.y) * step(f.y, 0.82)) - win;
  float mullion = win * step(abs(f.x - 0.5), 0.025);
  float sill = step(0.17, f.x) * step(f.x, 0.83) * step(0.24, f.y) * step(f.y, 0.30);
  float lintel = step(0.18, f.x) * step(f.x, 0.82) * step(0.80, f.y) * step(f.y, 0.86);
  float pilaster = 1.0 - smoothstep(0.0, 0.048, min(f.x, 1.0 - f.x));
  float plaster = (smNoise(vec2(uCoord * 0.55, vSbP.y * 0.65)) - 0.5) * 0.14;
  float fineGrain = (smNoise(vec2(uCoord * 2.2, vSbP.y * 2.6)) - 0.5) * 0.06;
  float slab = (1.0 - smoothstep(0.0, 0.065, min(f.y, 1.0 - f.y))) * 0.16;
  float plinth = 1.0 - (1.0 - smoothstep(0.0, 3.2, max(vSbP.y, 0.0))) * 0.14;
  vec3 wallBase = diffuseColor.rgb * bTint * (1.0 + plaster + fineGrain * fade) * (1.0 - slab * fade) * mix(1.0, plinth, fade) * (1.0 + 0.06 * pilaster * fade);
  vec3 glassCol = mix(vec3(0.20, 0.27, 0.34), vec3(0.38, 0.48, 0.58), smoothstep(0.30, 0.80, f.y)) * (0.85 + 0.22 * smHash(floor(g) + bHash * 7.3));
  vec3 winDetail = mix(wallBase, glassCol, win);
  winDetail = mix(winDetail, wallBase * 0.48, frame);
  winDetail = mix(winDetail, wallBase * 0.72, mullion);
  winDetail = mix(winDetail, wallBase * 1.18, sill);
  winDetail = mix(winDetail, wallBase * 0.78, lintel);
  vec3 wallCol = mix(wallBase, winDetail, fade);
  float roofHash = smHash(floor(vSbP.xz / ${roofScale.toFixed(1)}));
  float roofAgg = (smNoise(vSbP.xz * 0.65) - 0.5) * 0.12 + (smNoise(vSbP.xz * 2.4) - 0.5) * 0.06;
  float roofRim = smoothstep(0.84, 0.96, max(abs(fract(vSbP.x / ${roofScale.toFixed(1)}) - 0.5), abs(fract(vSbP.z / ${roofScale.toFixed(1)}) - 0.5)) * 2.0) * 0.10;
  vec3 roofCol = diffuseColor.rgb * mix(vec3(0.95, 0.96, 0.98), vec3(1.05, 1.02, 0.96), roofHash) * (0.86 + 0.22 * roofHash + roofAgg - roofRim);
  diffuseColor.rgb = mix(roofCol, wallCol, isWall);
}`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
{
  vec3 nRawE = vSbN;
  float nLenE = length(nRawE);
  vec3 nWE = nLenE > 1e-6 ? (nRawE / nLenE) : vec3(0.0, 1.0, 0.0);
  float isWallE = step(abs(nWE.y), 0.55);
  vec2 tRawE = vec2(-nWE.z, nWE.x);
  float tLenE = length(tRawE);
  vec2 tE = tLenE > 1e-5 ? (tRawE / tLenE) : vec2(1.0, 0.0);
  vec2 gE = vec2(dot(vSbP.xz, tE) / ${bayW.toFixed(2)}, vSbP.y / ${floorH.toFixed(2)});
  vec2 fE = fract(gE), fwE = fwidth(gE);
  if (uSuburbNight > 0.005) {
    float fadeE = clamp(1.3 - max(fwE.x, fwE.y) * 2.2, 0.0, 1.0) * isWallE;
    float winE = step(0.22, fE.x) * step(fE.x, 0.78) * step(0.32, fE.y) * step(fE.y, 0.78);
    float mulE = 1.0 - step(abs(fE.x - 0.5), 0.03);
    float curtain = 0.70 + 0.30 * smoothstep(0.32, 0.72, fE.y);
    float hE = smHash(floor(gE) + floor(vSbP.xz * 0.02));
    float litE = step(0.72, hE);
    vec3 wCol = mix(vec3(1.0, 0.62, 0.24), vec3(1.0, 0.84, 0.54), fract(hE * 13.7));
    totalEmissiveRadiance += wCol * (winE * mulE * curtain * litE * fadeE * uSuburbNight * ${nightIntensity.toFixed(2)});
  }
}`);
  };
  return mat;
}
