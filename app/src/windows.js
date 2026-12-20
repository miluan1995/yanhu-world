// 网上盐湖 · night windows by layered parallax "interior mapping" (realism pass 2 + 10D photographic interior atlases).
//
// Hand-ported to WebGL GLSL (MeshStandardMaterial.onBeforeCompile) from
// wolffe/three.js-skills skills/materials/interior-mapping/scripts/windowMaterial.tsl.js (TSL / WebGPU only):
//   MIT License — Copyright (c) 2026 Ciprian Popescu.
// Upgraded in Phase 2 to sample paired 4x4 Yuncheng 10D interior night atlases (residential & commercial/Gujie)
// when available, keeping the procedural room interior as an automatic instant fallback (?iwin10d=0 off).
import * as THREE from 'three';

export function isWin10dEnabled(search = typeof location !== 'undefined' ? location.search : '') {
  return new URLSearchParams(search).get('iwin10d') !== '0';
}

export function window10dConfig() {
  return {
    atlases: {
      residential: 'tex/windows/res_interior_night.webp',
      commercial: 'tex/windows/comm_interior_night.webp',
    },
    atlasesDay: {
      residential: 'tex/windows/res_interior_day.webp',
      commercial: 'tex/windows/comm_interior_day.webp',
    },
    grid: [4, 4],
    parallaxDepth: 0.44,
    maxEmissiveGuardrail: 1.35,
  };
}

let _sharedAtlas = null;
function ensure10dAtlases() {
  if (_sharedAtlas) return _sharedAtlas;
  const dummy = new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1);
  dummy.needsUpdate = true;
  const uRes = { value: dummy };
  const uComm = { value: dummy };
  const uReady = { value: 0.0 };
  _sharedAtlas = { uWinResAtlas: uRes, uWinCommAtlas: uComm, uWinAtlasReady: uReady };

  if (isWin10dEnabled() && typeof document !== 'undefined') {
    const base = (typeof import.meta !== 'undefined' && import.meta.env?.BASE_URL) ? import.meta.env.BASE_URL : './';
    const cleanBase = base.endsWith('/') ? base : base + '/';
    const loader = new THREE.TextureLoader();
    let loadedCount = 0;
    const loadOne = (rel, targetUniform) => {
      loader.load(
        cleanBase + rel,
        (tex) => {
          tex.colorSpace = THREE.SRGBColorSpace;
          tex.anisotropy = 4;
          tex.minFilter = THREE.LinearMipmapLinearFilter;
          tex.magFilter = THREE.LinearFilter;
          tex.wrapS = THREE.ClampToEdgeWrapping;
          tex.wrapT = THREE.ClampToEdgeWrapping;
          tex.needsUpdate = true;
          targetUniform.value = tex;
          loadedCount++;
          if (loadedCount >= 2 && isWin10dEnabled()) uReady.value = 1.0;
        },
        undefined,
        () => {}
      );
    };
    const cfg = window10dConfig();
    loadOne(cfg.atlases.residential, uRes);
    loadOne(cfg.atlases.commercial, uComm);
  }
  return _sharedAtlas;
}

const GLSL = /* glsl */`
uniform vec2 uWinGrid; uniform float uWinLit; uniform float uWinLevel;
uniform sampler2D uWinResAtlas; uniform sampler2D uWinCommAtlas; uniform float uWinAtlasReady;
float wH(vec3 p, float s) { vec3 q = fract(p * 0.1031 + s * 0.2137); q += dot(q, q.zyx + 31.32); return fract((q.x + q.y) * q.z); }
float wN(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  float a = wH(vec3(i, 0.0), 0.0), b = wH(vec3(i + vec2(1, 0), 0.0), 0.0), c = wH(vec3(i + vec2(0, 1), 0.0), 0.0), d = wH(vec3(i + vec2(1, 1), 0.0), 0.0);
  return mix(mix(a, b, f.x), mix(c, d, f.x), f.y); }
float wBox(vec2 p, vec2 hs, float s) { vec2 d = smoothstep(hs + s, hs - s, abs(p)); return d.x * d.y; }
vec3 interiorWindow(vec2 guv, vec3 P) {
  vec3 dp1 = dFdx(P), dp2 = dFdy(P);
  vec2 du1 = dFdx(guv), du2 = dFdy(guv);
  float det = du1.x * du2.y - du1.y * du2.x; float inv = 1.0 / (abs(det) < 1e-12 ? 1e-12 : det);
  vec3 T = (dp1 * du2.y - dp2 * du1.y) * inv, B = (dp2 * du1.x - dp1 * du2.x) * inv;
  vec2 sizeM = max(vec2(length(T), length(B)), 1e-6);
  vec3 Tn = normalize(T), Bn = normalize(B);
  vec3 N = normalize(cross(dp1, dp2)); if (dot(N, P) > 0.0) N = -N;
  vec3 R = normalize(P); float cosV = max(dot(-R, N), 0.0);
  vec2 slope = vec2(dot(R, Tn), dot(R, Bn)) / max(cosV, 0.14);
  vec2 cell = floor(guv), cuv = guv - cell, pm = (cuv - 0.5) * sizeM;
  float px = max(length(dp1), length(dp2));
  // seed: wall plane (world normal + plane offset) + cell — exact per wall, stable per window
  vec3 Nw = normalize((vec4(N, 0.0) * viewMatrix).xyz);
  vec3 Pw = (inverse(viewMatrix) * vec4(P, 1.0)).xyz;
  float plane = floor(dot(Nw, Pw) * 0.5 + 0.25), ang = floor(atan(Nw.z, Nw.x) * 6.0 + 0.5);
  vec3 id = vec3(cell.x * 7.0 + plane * 1.3, cell.y * 7.0 + ang * 3.1, cell.x + cell.y * 3.0 + plane * 0.7);
  float h1 = wH(id, 1.0), h2 = wH(id, 2.0), h4 = wH(id, 4.0), h5 = wH(id, 5.0);
  float lit = step(wH(id, 21.0), uWinLit);
  vec3 lamp = mix(vec3(1.0, 0.69, 0.40), vec3(0.62, 0.77, 1.0), step(0.85, wH(id, 22.0)));
  float bright = mix(0.55, 1.0, wH(id, 23.0));
  vec3 lampL = lamp * uWinLevel * bright * lit;
  // far LOD: a cell smaller than ~3 px → its average (lit share × mean room × mean dressing transmission)
  float far = smoothstep(0.18, 0.4, px / min(sizeM.x, sizeM.y));
  vec3 avg = mix(vec3(1.0, 0.69, 0.40), vec3(0.62, 0.77, 1.0), 0.15) * uWinLevel * 0.78 * uWinLit * 0.42;
  if (far > 0.999) return avg;
  // dressing plane, 8 cm behind the glass: roller (30 %), curtains (40 %), bare (30 %)
  vec2 pd = pm + slope * 0.08, qd = pd / sizeM + 0.5;
  float fromTop = sizeM.y * 0.5 - pd.y;
  vec3 dressCol = mix(vec3(0.95, 0.93, 0.88), vec3(0.73, 0.67, 0.58), h4);
  float isRol = step(h1, 0.3), isCur = step(0.3, h1) * step(h1, 0.7);
  float dropM = mix(0.35, 1.0, smoothstep(0.0, 0.65, h2)) * sizeM.y;
  float covered = 1.0 - smoothstep(dropM - px, dropM + px, fromTop);
  float open = mix(0.12, 0.85, h2), xc = abs(qd.x - 0.5) * 2.0;
  float edgeM = (xc - open + sin(pd.y * 9.0 + h5 * 6.283) * 0.012) * sizeM.x * 0.5;
  float fold = sin((pd.x / 0.08 + wN(vec2(pd.x * 3.0, h5 * 20.0)) * 2.0) * 6.283) * 0.5 + 0.5;
  float dressA = isRol * covered * 0.96 + isCur * smoothstep(-px, px, edgeM);
  dressCol *= mix(1.0, mix(0.6, 1.0, fold), isCur);

  vec3 room = vec3(0.0);
  if (uWinAtlasReady > 0.5) {
    // 10D 4x4 photographic Chinese interior atlases (residential upper floors, commercial/Gujie ground & civic)
    vec2 puv = clamp(cuv + (slope * 0.44) / max(sizeM, vec2(0.45)), 0.03, 0.97);
    float atlasCol = floor(wH(id, 31.0) * 4.0);
    float isComm = step(Pw.y, 6.2) * step(0.45, wH(id, 33.0)) + step(0.84, wH(id, 34.0));
    float commBand = step(0.48, wH(id, 35.0));
    float atlasRow = isComm > 0.5 ? (commBand * 2.0 + floor(wH(id, 32.0) * 2.0)) : floor(wH(id, 32.0) * 4.0);
    vec2 auv = vec2(atlasCol + puv.x, (3.0 - min(atlasRow, 3.0)) + puv.y) * 0.25;
    vec3 resTex = texture2D(uWinResAtlas, auv).rgb;
    vec3 commTex = texture2D(uWinCommAtlas, auv).rgb;
    vec3 atlasColRgb = mix(resTex, commTex, clamp(isComm, 0.0, 1.0));
    vec3 gradeTint = mix(vec3(1.04, 0.96, 0.84), vec3(0.92, 0.96, 1.04), step(0.85, wH(id, 22.0)));
    float lumGain = min(uWinLevel, 1.35) * bright * lit * 0.72;
    room = atlasColRgb * gradeTint * lumGain;
  } else {
    // fallback: procedural back wall (2.2 m) + furniture masses (0.84 m)
    vec2 pb = pm + slope * 2.2, pmid = pm + slope * 0.84;
    vec2 off = vec2(wH(id, 11.0), wH(id, 12.0)) * 37.0;
    float tone = wN(pb * 0.75 + off) * 0.34 + 0.42 + wN(pb * 1.9 + off.yx) * 0.16;
    tone *= mix(0.62, 1.0, smoothstep(-1.3, 0.3, pb.y));
    vec2 rc = (vec2(wH(id, 13.0), wH(id, 14.0)) - 0.5) * vec2(1.8, 0.5), rs = mix(vec2(0.22, 0.38), vec2(0.5, 0.75), wH(id, 15.0));
    tone += wBox(pb - rc, rs, 0.22) * mix(-0.32, 0.7, step(0.45, wH(id, 16.0)));
    vec3 hint = vec3(0.56, 0.53, 0.49) * max(tone, 0.02) * mix(0.5, 1.2, wH(id, 18.0)) * mix(vec3(1.06, 1.0, 0.92), vec3(0.92, 0.98, 1.08), wH(id, 19.0));
    float ridge = (wN(vec2(pmid.x * 1.1 + off.x, off.y)) - 0.5) * 0.55 - 0.25 + (wN(vec2(pmid.x * 2.7 + off.y, 3.0)) - 0.5) * 0.25;
    hint *= mix(1.0, 0.32, smoothstep(ridge + 0.22, ridge - 0.22, pmid.y + (0.5 - wH(id, 17.0)) * 0.6));
    vec2 dl = pmid - ((vec2(wH(id, 24.0), wH(id, 25.0)) - 0.5) * vec2(1.4, 0.7) + vec2(0.0, 0.1));
    room = hint * lampL * (exp(dot(dl, dl) / -0.18) * 2.2 * lit + 1.0);
  }

  vec3 scattered = dressCol * 0.35 * lampL * 0.38;
  vec3 through = mix(room, scattered, clamp(dressA * 0.75, 0.0, 1.0));
  through *= 1.0 - smoothstep(0.02, 0.55, pow(1.0 - cosV, 5.0));     // grazing: the glass mirrors, the room fades
  return mix(through, avg, far);
}
`;

// mat: MeshStandardMaterial with emissiveMap = glass mask (white = glass); grid = window cells per UV unit.
export function interiorWindows(mat, grid = [1, 1], { lit = 0.6, level = 2.2 } = {}) {
  mat.userData.hooks = [...(mat.userData.hooks || []), 'iwin', isWin10dEnabled() ? '10d' : 'proc'];
  const atlasUniforms = ensure10dAtlases();
  const u = mat.userData.win = {
    uWinGrid: { value: new THREE.Vector2(...grid) },
    uWinLit: { value: lit },
    uWinLevel: { value: level },
    ...atlasUniforms,
  };
  const prev = mat.onBeforeCompile;
  mat.onBeforeCompile = (sh, r) => {
    prev.call(mat, sh, r);
    Object.assign(sh.uniforms, u);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <emissivemap_pars_fragment>', '#include <emissivemap_pars_fragment>\n' + GLSL)
      .replace('#include <emissivemap_fragment>', `#ifdef USE_EMISSIVEMAP
        { float glass = texture2D(emissiveMap, vEmissiveMapUv).r;
          vec3 iw = interiorWindow(vEmissiveMapUv * uWinGrid, -vViewPosition);   // outside any branch: uses dFdx/dFdy
          totalEmissiveRadiance *= glass * iw; }
        #endif`);
  };
  return mat;
}
