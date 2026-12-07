// 网上盐湖 · night windows by layered parallax "interior mapping" (realism pass 2).
//
// Hand-ported to WebGL GLSL (MeshStandardMaterial.onBeforeCompile) from
// wolffe/three.js-skills skills/materials/interior-mapping/scripts/windowMaterial.tsl.js (TSL / WebGPU only):
//   MIT License — Copyright (c) 2026 Ciprian Popescu. Permission is hereby granted, free of charge, to any person
//   obtaining a copy of this software ... The above copyright notice and this permission notice shall be included in
//   all copies or substantial portions of the Software. (full text: /workspace/tools/threejs-skills/wolffe_three.js-skills/LICENSE)
// What was kept: tangent frame from screen derivatives, per-window hash seed, dressing plane (roller blinds /
// curtains / bare) a few cm behind the glass, two blurry room planes (back wall at 2.2 m, furniture masses at
// 0.38×), lit share (60 %) with warm 2700 K-ish lamps and 15 % cool, lamp glow blob, fabric transmission.
// What changed: emissive-only (the facade canvas still draws frame + glass by day); window = one cell of the
// facade UV grid (bay × floor) masked by the emissiveMap (white = glass); seed from the wall plane (our chunks are
// merged at the origin, so the model-origin seed of the original would repeat); venetian slats dropped; far LOD:
// when a cell is under ~3 px the parallax is replaced by its expected average (no shimmer on distant blocks).
import * as THREE from 'three';

// wp-1 (?wp=1, default off): per-pane night lights at every distance. Off = the shader text below is byte-identical to before
// (all wp code sits under #ifdef YH_WP, the define is only added with the flag).
export const WP = typeof location !== 'undefined' && new URLSearchParams(location.search).get('wp') === '1';
// shared by the LOD1 city walls (city.js): night gate = the wall emissive ramp, lit share from the hour curve (main.js)
export const WP_U = { uWpNight: { value: 0 }, uWpLit: { value: 0.6 }, uWpLevel: { value: 2.2 } };

const GLSL = /* glsl */`
uniform vec2 uWinGrid; uniform float uWinLit; uniform float uWinLevel;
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
#ifdef YH_WP
  // wp-1: lit share × wall occupancy (use proxy, mean 1) × unit (2×1 cells = one flat, lit rooms cluster, mean 1)
  vec3 wid = vec3(plane * 1.7, ang * 2.9, 5.0);
  float share = clamp(uWinLit * mix(0.35, 1.65, wH(wid, 31.0)) * mix(0.55, 1.45, wH(vec3(floor(cell.x * 0.5), cell.y, plane + ang * 7.0), 32.0)), 0.0, 1.0);
  float lit = step(wH(id, 21.0), share);
  float lk = wH(id, 22.0);   // warm 2700 K 60 % / neutral 4000 K 25 % / cool 15 %
  vec3 lamp = lk < 0.6 ? vec3(1.0, 0.69, 0.40) : (lk < 0.85 ? vec3(1.0, 0.86, 0.68) : vec3(0.62, 0.77, 1.0));
  float bright = mix(0.55, 1.0, wH(id, 23.0));
  vec3 lampL = lamp * uWinLevel * bright * lit;
  vec3 lampM = vec3(1.0, 0.69, 0.40) * 0.6 + vec3(1.0, 0.86, 0.68) * 0.25 + vec3(0.62, 0.77, 1.0) * 0.15;
  // far hierarchy: parallax (cell > 3 px) → flat lit pane (1–3 px) → 4×4 block lit fraction (cell < 1 px) → average (block < 1 px)
  float cpx = min(sizeM.x, sizeM.y) / max(px, 1e-6);
  vec3 pane = lampL * 0.78 * 0.42 / 0.775;
  vec2 bc = floor(cell * 0.25);
  vec3 bid = vec3(bc.x * 7.0 + plane * 1.3, bc.y * 7.0 + ang * 3.1, bc.x + bc.y * 3.0 + plane * 0.7);
  float bfr = clamp(share * mix(0.3, 1.7, wH(bid, 33.0)), 0.0, 1.0);
  vec3 avg0 = lampM * uWinLevel * 0.78 * uWinLit * 0.42;
  vec3 blk = lampM * uWinLevel * 0.78 * bfr * 0.42;
  vec3 avg = mix(avg0, blk, smoothstep(0.15, 0.3, cpx));
  avg = mix(avg, pane, smoothstep(0.8, 1.4, cpx));
  float far = 1.0 - smoothstep(2.5, 3.5, cpx);
  if (far > 0.999) return avg;
#else
  float lit = step(wH(id, 21.0), uWinLit);
  vec3 lamp = mix(vec3(1.0, 0.69, 0.40), vec3(0.62, 0.77, 1.0), step(0.85, wH(id, 22.0)));
  float bright = mix(0.55, 1.0, wH(id, 23.0));
  vec3 lampL = lamp * uWinLevel * bright * lit;
  // far LOD: a cell smaller than ~3 px → its average (lit share × mean room × mean dressing transmission)
  float far = smoothstep(0.18, 0.4, px / min(sizeM.x, sizeM.y));
  vec3 avg = mix(vec3(1.0, 0.69, 0.40), vec3(0.62, 0.77, 1.0), 0.15) * uWinLevel * 0.78 * uWinLit * 0.42;
  if (far > 0.999) return avg;
#endif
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
  // room: blurry back wall (2.2 m) + furniture masses (0.84 m)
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
  vec3 room = hint * lampL * (exp(dot(dl, dl) / -0.18) * 2.2 * lit + 1.0);
  vec3 scattered = dressCol * 0.35 * lampL * 0.45;
  vec3 through = mix(room, scattered, clamp(dressA, 0.0, 1.0));
  through *= 1.0 - smoothstep(0.02, 0.55, pow(1.0 - cosV, 5.0));     // grazing: the glass mirrors, the room fades
  return mix(through, avg, far);
}
`;

// mat: MeshStandardMaterial with emissiveMap = glass mask (white = glass); grid = window cells per UV unit.
export function interiorWindows(mat, grid = [1, 1], { lit = 0.6, level = 2.2 } = {}) {
  mat.userData.hooks = [...(mat.userData.hooks || []), 'iwin'];
  const u = mat.userData.win = { uWinGrid: { value: new THREE.Vector2(...grid) }, uWinLit: { value: lit }, uWinLevel: { value: level } };
  const prev = mat.onBeforeCompile;
  mat.onBeforeCompile = (sh, r) => {
    prev.call(mat, sh, r);
    Object.assign(sh.uniforms, u);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <emissivemap_pars_fragment>', '#include <emissivemap_pars_fragment>\n' + (WP ? '#define YH_WP\n' : '') + GLSL)
      .replace('#include <emissivemap_fragment>', `#ifdef USE_EMISSIVEMAP
        { float glass = texture2D(emissiveMap, vEmissiveMapUv).r;
          vec3 iw = interiorWindow(vEmissiveMapUv * uWinGrid, -vViewPosition);   // outside any branch: uses dFdx/dFdy
          totalEmissiveRadiance *= glass * iw; }
        #endif`);
  };
  return mat;
}

// wp-1: LOD1 city walls (city.js vcwMat / bandMat, vertex colour, no emissive map) get per-pane night lights on the same world
// 3.4 × 3 m grid their day window pattern uses; seed from the wall plane like interiorWindow. Far: 4×4 block lit fraction,
// then the plain average once a block is under ~1 px (no shimmer). Shader-only: same meshes, 0 new draws.
const CITY_GLSL = /* glsl */`
uniform float uWpNight; uniform float uWpLit; uniform float uWpLevel; varying vec3 vWpP;
float wpH(vec3 p, float s) { vec3 q = fract(p * 0.1031 + s * 0.2137); q += dot(q, q.zyx + 31.32); return fract((q.x + q.y) * q.z); }
`;
export function wpCityWindows(mat, tag) {
  const prev = mat.onBeforeCompile, prevKey = mat.customProgramCacheKey.bind(mat);
  mat.onBeforeCompile = (sh, r) => {
    prev.call(mat, sh, r);
    Object.assign(sh.uniforms, WP_U);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWpP;')
      .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvWpP = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\n' + CITY_GLSL)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
      if (uWpNight > 0.001) {
        vec3 nW = normalize(cross(dFdx(vWpP), dFdy(vWpP)));
        vec2 t = normalize(vec2(-nW.z, nW.x) + 1e-5); vec2 g = vec2(dot(vWpP.xz, t) / 3.4, vWpP.y / 3.0);
        vec2 cell = floor(g), f = g - cell, w = fwidth(g); float cpx = 1.0 / max(max(w.x, w.y), 1e-5);
        float wall = step(abs(nW.y), 0.5);
        float plane = floor(dot(nW.xz, vWpP.xz) * 0.5 + 0.25), ang = floor(atan(nW.z, nW.x) * 6.0 + 0.5);
        vec3 id = vec3(cell.x * 7.0 + plane * 1.3, cell.y * 7.0 + ang * 3.1, cell.x + cell.y * 3.0 + plane * 0.7);
        float share = clamp(uWpLit * mix(0.35, 1.65, wpH(vec3(plane * 1.7, ang * 2.9, 5.0), 31.0))
          * mix(0.55, 1.45, wpH(vec3(floor(cell.x * 0.5), cell.y, plane + ang * 7.0), 32.0)), 0.0, 1.0);
        float lit = step(wpH(id, 21.0), share), lk = wpH(id, 22.0);
        vec3 lamp = lk < 0.6 ? vec3(1.0, 0.69, 0.40) : (lk < 0.85 ? vec3(1.0, 0.86, 0.68) : vec3(0.62, 0.77, 1.0));
        vec3 lampM = vec3(1.0, 0.69, 0.40) * 0.6 + vec3(1.0, 0.86, 0.68) * 0.25 + vec3(0.62, 0.77, 1.0) * 0.15;
        float glass = step(0.22, f.x) * step(f.x, 0.78) * step(0.30, f.y) * step(f.y, 0.80);
        vec3 pane = lamp * mix(0.55, 1.0, wpH(id, 23.0)) / 0.775 * lit * glass;
        vec2 bc = floor(cell * 0.25);
        vec3 bid = vec3(bc.x * 7.0 + plane * 1.3, bc.y * 7.0 + ang * 3.1, bc.x + bc.y * 3.0 + plane * 0.7);
        vec3 blk = lampM * 0.28 * clamp(share * mix(0.3, 1.7, wpH(bid, 33.0)), 0.0, 1.0);   // 0.28 = glass share of the cell
        vec3 em = mix(lampM * 0.28 * uWpLit, blk, smoothstep(0.15, 0.3, cpx));
        em = mix(em, pane, smoothstep(0.8, 1.4, cpx));
        totalEmissiveRadiance += em * uWpLevel * 0.78 * 0.42 * uWpNight * wall;
      }`);
  };
  mat.customProgramCacheKey = () => prevKey() + '|wp1-' + tag;
  return mat;
}
