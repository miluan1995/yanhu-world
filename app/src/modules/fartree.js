// det-fartree-1 · ve.lowpoly_far v2 (?ftree2=1, default off). Own code, MIT like the repo; no outside textures (0 B files).
//
// The city's street trees were one 40-tri "lollipop" (5-sided trunk + 20-face icosahedron) at every distance. Here:
//   · near (≤ ~60 m of the camera): the existing 国槐 street tree (kitv.js GUOHUAI: vegetation.js treeTrunk + leafCrownLobed,
//     same generator and species as the kit / 盐湖大道 trees — no new species), in one global pool of 2 instanced draws;
//   · far: an impostor baked at runtime from that same near tree — two crossed vertical cards (front / side view) + one
//     horizontal card (top view), 6 tris, atlas 1024×256 RGBA8 (3 tiles, 1 MB GPU, colour dilated before mips);
//     card normals point away from the crown centre, so the cards light like a round crown, not like flat boards;
//   · 54–66 m: screen-door dither cross-fade (same hash on both sides), so the switch has no pop.
// Sizes: the near tree is scaled by FT_SCALE so its crown matches the old lollipop's footprint (≈ 4.6 m × 5.9 m before instance scale).
import * as THREE from 'three';
import { vflag, CITY_CROWN, cityTint, CITY_FAR } from './vegflags.js';
import { M2, treeTrunk, leafCrownLobed, barkDetail } from './vegetation.js';
import { GUOHUAI, leafCard } from './kitv.js';
import { appendShaderKey } from '../core/shader_key.js';

const COLD_OPT = (() => { try { return typeof location !== 'undefined' ? new URLSearchParams(location.search).get('coldopt') !== '0' : true; } catch { return true; } })();

export const FT2 = vflag('ftree2');   // veg-integrate: default on with ?veg2 (?ftree2=0 off)
export const FT_NEAR = (() => { try { return +(new URLSearchParams(location.search).get('ftnear') || 60); } catch { return 60; } })();
export const FT_SCALE = [1.4, 1.1, 1.4];   // xz, y: crown ≈ 4.2 m wide × 6 m top, near the lollipop's 4.6 m × 5.9 m (keeps the city's green mass)
const BAND = 6;   // ± m of the dither band around FT_NEAR

// same screen-door hash on both sides of the cross-fade
const DITHER = (keep, near = FT_NEAR) => { const band = Math.min(BAND, near * 0.15); return `{ float ftH = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
  float ftF = smoothstep(${(near - band).toFixed(1)}, ${(near + band).toFixed(1)}, vFtD);
  if (${keep === 'far' ? 'ftH > ftF' : 'ftH <= ftF'}) discard; }`; };
// veg-integrate: optional per-material switch distance `near` (m; default FT_NEAR) — big mature trees switch at ~38 m (?v2near=)
// o (city trees, vegflags CITY_FAR): { d3 } switch on 3-D distance; far side also { fill: { at, grow, bias, ramp, c: crown centre } }
function ditherMat(mat, keep, key, near = FT_NEAR, o = null) {
  const prev = mat.onBeforeCompile, gate = mat.userData.ftGate = { value: 1 };   // uFtGate 0 → no dither (other meshes sharing this material, ungate())
  const d3 = !!(o && o.d3), F = keep === 'far' && o && o.fill ? o.fill : null, f1 = (x) => (+x).toFixed(3);
  const band = Math.min(BAND, near * 0.15);
  if (COLD_OPT) {
    mat.onBeforeCompile = (sh, r) => {
      prev && prev.call(mat, sh, r);
      sh.uniforms.uFtGate = gate;
      sh.uniforms.uFtRange = { value: new THREE.Vector2(near - band, near + band) };
      if (F) {
        sh.uniforms.uFtFillA = { value: new THREE.Vector4(near, near + F.ramp, F.grow, F.bias) };
        sh.uniforms.uFtFillB = { value: new THREE.Vector4(F.c.x, F.c.y, F.c.z, F.y0) };
        sh.uniforms.uFtFillAt = { value: F.at };
      }
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', '#include <common>\nvarying float vFtD;' + (F ? '\nvarying float vFtY;\nuniform vec4 uFtFillA;\nuniform vec4 uFtFillB;' : ''))
        .replace('#include <begin_vertex>', `#include <begin_vertex>
      { vec3 ip = vec3(0.0);
        #ifdef USE_INSTANCING
        ip = instanceMatrix[3].xyz;
        #endif
        ${d3 ? 'vFtD = distance((modelMatrix * vec4(ip, 1.0)).xyz, cameraPosition);' : 'vFtD = distance((modelMatrix * vec4(ip, 1.0)).xz, cameraPosition.xz);'}
        ${F ? 'vFtY = position.y; { vec3 ftC = uFtFillB.xyz; transformed = ftC + (transformed - ftC) * mix(1.0, uFtFillA.z, smoothstep(uFtFillA.x, uFtFillA.y, vFtD)); }' : ''} }`);
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying float vFtD;\nuniform float uFtGate;\nuniform vec2 uFtRange;' + (F ? '\nvarying float vFtY;\nuniform vec4 uFtFillA;\nuniform vec4 uFtFillB;\nuniform float uFtFillAt;' : ''))
        .replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>\nif (uFtGate > 0.5) {\n{ float ftH = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))); float ftF = smoothstep(uFtRange.x, uFtRange.y, vFtD); if (${keep === 'far' ? 'ftH > ftF' : 'ftH <= ftF'}) discard; }\n}`);
      if (F) sh.fragmentShader = sh.fragmentShader
        .replace('#include <map_fragment>', THREE.ShaderChunk.map_fragment.replace('texture2D( map, vMapUv )', 'texture2D( map, vMapUv, uFtFillA.w * smoothstep(uFtFillA.x, uFtFillA.y, vFtD) * step(uFtFillB.w, vFtY) )'))
        .replace('#include <alphatest_fragment>', `{ float ftR = smoothstep(uFtFillA.x, uFtFillA.y, vFtD), ftK = ftR * step(uFtFillB.w, vFtY);
          vec3 ftN = normalize(cross(dFdx(vViewPosition), dFdy(vViewPosition)));
          if (abs(dot(ftN, normalize(vViewPosition))) < 0.22 * ftR) discard;
          #ifdef USE_ALPHATEST
          if ( diffuseColor.a < mix( alphaTest, uFtFillAt, ftK ) ) discard;
          #endif
        }`);
      if (keep === 'far') sh.fragmentShader = sh.fragmentShader.replace('#include <normal_fragment_begin>', THREE.ShaderChunk.normal_fragment_begin.replace('normal *= faceDirection;', '').replace('normal = normal * faceDirection;', ''));
    };
    appendShaderKey(mat, 'ft2:' + keep + (d3 ? ':d3' : '') + (F ? ':fill' : ''), THREE.Material);
    return mat;
  }
  const R0 = F ? f1(near) : '', R1 = F ? f1(near + F.ramp) : '';
  mat.onBeforeCompile = (sh, r) => { prev && prev.call(mat, sh, r); sh.uniforms.uFtGate = gate;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying float vFtD;' + (F ? '\nvarying float vFtY;' : '')).replace('#include <begin_vertex>', `#include <begin_vertex>
      { vec3 ip = vec3(0.0);
        #ifdef USE_INSTANCING
        ip = instanceMatrix[3].xyz;
        #endif
        ${d3 ? 'vFtD = distance((modelMatrix * vec4(ip, 1.0)).xyz, cameraPosition);' : 'vFtD = distance((modelMatrix * vec4(ip, 1.0)).xz, cameraPosition.xz);'}
        ${F ? `vFtY = position.y; { vec3 ftC = vec3(${f1(F.c.x)}, ${f1(F.c.y)}, ${f1(F.c.z)}); transformed = ftC + (transformed - ftC) * mix(1.0, ${f1(F.grow)}, smoothstep(${R0}, ${R1}, vFtD)); }` : ''} }`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vFtD;\nuniform float uFtGate;' + (F ? '\nvarying float vFtY;' : '')).replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\nif (uFtGate > 0.5) {\n' + DITHER(keep, near) + '\n}');
    if (F) sh.fragmentShader = sh.fragmentShader
      .replace('#include <map_fragment>', THREE.ShaderChunk.map_fragment.replace('texture2D( map, vMapUv )', `texture2D( map, vMapUv, ${f1(F.bias)} * smoothstep(${R0}, ${R1}, vFtD) * step(${f1(F.y0)}, vFtY) )`))
      .replace('#include <alphatest_fragment>', `{ float ftR = smoothstep(${R0}, ${R1}, vFtD), ftK = ftR * step(${f1(F.y0)}, vFtY);   // fill only the crown band (trunk keeps 0.5 → stays thin)
        vec3 ftN = normalize(cross(dFdx(vViewPosition), dFdy(vViewPosition)));   // card plane (screen derivatives): edge-on cards → spokes / streaks, drop them
        if (abs(dot(ftN, normalize(vViewPosition))) < 0.22 * ftR) discard;
        #ifdef USE_ALPHATEST
        if ( diffuseColor.a < mix( alphaTest, ${f1(F.at)}, ftK ) ) discard;
        #endif
      }`);
    if (keep === 'far') sh.fragmentShader = sh.fragmentShader.replace('#include <normal_fragment_begin>', THREE.ShaderChunk.normal_fragment_begin.replace('normal *= faceDirection;', '').replace('normal = normal * faceDirection;', '')); };
  const ok = o ? (d3 ? 'd3' : '') + (F ? [F.at, F.grow, F.bias, F.ramp, F.y0.toFixed(2)].join('_') : '') : '';
  const pk = mat.customProgramCacheKey; mat.customProgramCacheKey = () => (pk ? pk.call(mat) : '') + 'ft2' + key + near + ok; return mat;
}
// veg-integrate: city tree options from CITY_FAR (null → previous behaviour); far side needs the impostor's crown centre
export const cityOpt = (side, I = null) => !CITY_FAR ? null : side === 'far' ? { d3: CITY_FAR.d3, fill: { ...CITY_FAR, c: I.c, y0: I.cy0 } } : { d3: CITY_FAR.d3 };
// pool radius test matching the switch metric (3-D under CITY_FAR.d3, else xz)
export const cityD2 = (dx, dy, dz) => dx * dx + dz * dz + (CITY_FAR && CITY_FAR.d3 ? dy * dy : 0);

// ── near tree (the existing 国槐 street tree) ──────────────────────────────────────────────────────────────────────────
let NEAR = null;
export function nearTree() {
  if (NEAR) return NEAR;
  const T = { ...M2.trunk, ...GUOHUAI.trunk }, C = GUOHUAI.crown, TK = treeTrunk(T);
  const crown = leafCrownLobed(TK.tips, Math.round(C.cards * CITY_CROWN.dense), C.cy, C.rx, C.ry, C.seed, M2.crown.tint, M2.crown.bright, C.spread, C.size);   // veg-integrate: denser city crown
  const trunk = TK.geo.clone(); for (const g of [trunk, crown]) g.scale(...FT_SCALE);
  fullerCrown(crown, CITY_CROWN.scale);   // veg-integrate: city crowns ×1.15 about the crown centre (aerial green mass vs the backup's ball crowns)
  const crownMat = new THREE.MeshStandardMaterial({ map: leafCard(128, 41), alphaTest: 0.5, side: THREE.DoubleSide, roughness: 0.85, vertexColors: true });
  const trunkMat = new THREE.MeshStandardMaterial({ color: M2.bark.color, roughness: 0.9 }); barkDetail(trunkMat, M2.bark);
  crown.computeBoundingBox(); trunk.computeBoundingBox();
  const box = crown.boundingBox.clone().union(trunk.boundingBox);
  const cc = crown.boundingBox.getCenter(new THREE.Vector3());
  return (NEAR = { trunk, crown, trunkMat, crownMat, box, crownCentre: cc, colour: cityTint(GUOHUAI.colour) });   // veg-integrate: greener city tint
}

// veg-integrate: scale a crown geometry about its bounding-box centre (xz) and centre height (y); returns the geometry
export function fullerCrown(g, k) { if (!k || k === 1) return g; g.computeBoundingBox(); const c = g.boundingBox.getCenter(new THREE.Vector3());
  g.translate(-c.x, -c.y, -c.z); g.scale(k, k, k); g.translate(c.x, c.y, c.z); g.computeBoundingBox(); g.computeBoundingSphere(); return g; }

// ── impostor bake: 3 orthographic views of the near tree into a 1024×256 atlas ─────────────────────────────────────────
let IMP = null;
export function impostor(renderer = null) { if (IMP) return IMP; const N = nearTree(); const [h, s, l] = N.colour;
  return (IMP = bakeImpostor({ trunk: N.trunk, crown: N.crown, crownMap: N.crownMat.map, barkColor: M2.bark.color, tint: new THREE.Color().setHSL(h, s, l), box: N.box, crownCentre: N.crownCentre, coverageMips: CITY_CROWN.dense > 1 ? 0.5 : undefined, diag: !!(CITY_FAR && CITY_FAR.diag) }, renderer)); }   // veg-integrate: coverage mips keep far crowns full
// generic: any near tree (trunk + alpha-tested card crown with vertex colours) → { geo, mat, tex, bytes, F }
export function bakeImpostor(N, renderer = null) {
  // no renderer handed in (city.js): bake in a throw-away WebGL context, read the pixels back, drop the context
  const own = !renderer; if (own) { const cv = document.createElement('canvas'); cv.width = 1024; cv.height = 256; renderer = new THREE.WebGLRenderer({ canvas: cv, alpha: true, antialias: false }); }
  const S = 256, W = S * 4, box = N.box, size = box.getSize(new THREE.Vector3());
  const F = Math.max(size.y, size.x, size.z) * 1.04, cx = (box.min.x + box.max.x) / 2, cz = (box.min.z + box.max.z) / 2;
  const scene = new THREE.Scene(); scene.add(new THREE.AmbientLight(0xffffff, Math.PI));   // unlit albedo (Lambert ÷ π undone)
  const cm = N.crownBakeMat || new THREE.MeshStandardMaterial({ map: N.crownMap, alphaTest: 0.5, side: THREE.DoubleSide, vertexColors: !!N.crown.attributes.color });   // optional caller bake material (veg-fatong: mip alpha boost)
  const tree = new THREE.Group(); tree.add(new THREE.Mesh(N.trunk, N.barkBakeMat || new THREE.MeshStandardMaterial({ color: N.barkColor, roughness: 1 })));   // optional caller bark bake material (veg-trees6: marks bark texels with alpha 0.8)
  const crownMesh = new THREE.Mesh(N.crown, cm); tree.add(crownMesh);
  if (N.tint) cm.color.copy(N.tint);   // white tint → the impostor's instance colour carries the hue (saltlake); city bakes the GUOHUAI tint in
  scene.add(tree);
  const rt = new THREE.WebGLRenderTarget(W, S, { type: THREE.UnsignedByteType, depthBuffer: true });
  const cam = new THREE.OrthographicCamera(-F / 2, F / 2, F / 2, -F / 2, 0.01, 100);
  const prev = { rt: renderer.getRenderTarget(), tm: renderer.toneMapping, cc: renderer.getClearColor(new THREE.Color()), ca: renderer.getClearAlpha(), as: renderer.autoClear };
  renderer.toneMapping = THREE.NoToneMapping; renderer.setRenderTarget(rt); renderer.setClearColor(0x000000, 0); renderer.autoClear = false; renderer.clear();
  const yMid = box.min.y + F / 2;
  const views = [[new THREE.Vector3(cx, yMid, 50), new THREE.Vector3(cx, yMid, 0)],          // tile 0: front (looking −Z)
                 [new THREE.Vector3(50, yMid, cz), new THREE.Vector3(0, yMid, cz)],          // tile 1: side (looking −X)
                 [new THREE.Vector3(cx, 50, cz), new THREE.Vector3(cx, 0, cz)]];             // tile 2: top (looking down)
  views.forEach(([p, t], k) => { cam.position.copy(p); cam.up.set(k === 2 ? 0 : 0, k === 2 ? 0 : 1, k === 2 ? -1 : 0); cam.lookAt(t); cam.updateMatrixWorld();
    rt.viewport.set(k * S, 0, S, S); rt.scissor.set(k * S, 0, S, S); rt.scissorTest = true; renderer.setRenderTarget(rt); renderer.render(scene, cam); });
  const px = new Uint8Array(W * S * 4); renderer.readRenderTargetPixels(rt, 0, 0, W, S, px);
  renderer.setRenderTarget(prev.rt); renderer.toneMapping = prev.tm; renderer.setClearColor(prev.cc, prev.ca); renderer.autoClear = prev.as;
  rt.dispose(); cm.dispose(); if (N.barkBakeMat) N.barkBakeMat.dispose(); if (own) renderer.dispose();
  // dilate colour into the transparent texels (8 passes) so mips do not pull in black fringes
  const A = (i) => px[i * 4 + 3];
  for (let it = 0; it < 8; it++) { const src = px.slice();
    for (let y = 0; y < S; y++) for (let x = 0; x < W; x++) { const i = y * W + x; if (src[i * 4 + 3] > 0 || px[i * 4 + 2] > 0 || px[i * 4 + 1] > 0) continue;
      let r = 0, g = 0, b = 0, n = 0;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const xx = x + dx, yy = y + dy; if (xx < 0 || yy < 0 || xx >= W || yy >= S) continue; const j = yy * W + xx;
        if (src[j * 4] + src[j * 4 + 1] + src[j * 4 + 2] > 0) { r += src[j * 4]; g += src[j * 4 + 1]; b += src[j * 4 + 2]; n++; } }
      if (n) { px[i * 4] = r / n; px[i * 4 + 1] = g / n; px[i * 4 + 2] = b / n; } } }
  void A;
  const tex = new THREE.DataTexture(px, W, S, THREE.RGBAFormat); tex.colorSpace = THREE.LinearSRGBColorSpace; tex.flipY = false;   // RT rows are bottom-up = GL uv
  tex.generateMipmaps = true; tex.minFilter = THREE.LinearMipmapLinearFilter; tex.magFilter = THREE.LinearFilter; tex.anisotropy = 4; tex.needsUpdate = true;
  if (N.coverageMips) { tex.mipmaps = coverageMips(px, W, S, S, N.coverageMips, !!N.diag); tex.generateMipmaps = false; }   // city diag: alpha-weighted colour (no dark rims)   // opt-in (veg-trees6 垂柳): thin strands keep their coverage far away
  // cards: front (XY plane, tile 0), side (ZY plane, tile 1), top (XZ plane at the crown centre, tile 2); u/v into the atlas
  const y0 = box.min.y, y1 = y0 + F, c = N.crownCentre, P = [], NN = [], UV = [], I = [];
  const quad = (pts, u0) => { const b = P.length / 3;
    pts.forEach(([x, y, z, u, v]) => { P.push(x, y, z); const n = new THREE.Vector3(x - c.x, (y - c.y) * 0.8 + 0.35, z - c.z).normalize(); NN.push(n.x, n.y, n.z); UV.push((u0 + u) / 4, v); });
    I.push(b, b + 1, b + 2, b, b + 2, b + 3); };
  quad([[cx - F / 2, y0, 0, 0, 0], [cx + F / 2, y0, 0, 1, 0], [cx + F / 2, y1, 0, 1, 1], [cx - F / 2, y1, 0, 0, 1]], 0);
  quad([[0, y0, cz + F / 2, 0, 0], [0, y0, cz - F / 2, 1, 0], [0, y1, cz - F / 2, 1, 1], [0, y1, cz + F / 2, 0, 1]], 1);
  if (N.diag) { const h = F / 2 / Math.SQRT2; N.crown.computeBoundingBox(); const yc = Math.max(y0, N.crown.boundingBox.min.y), vc = (yc - y0) / F;
    // veg-integrate city (CITY_FAR.diag): two diagonal cards over the crown band only (front / side tiles; trunk stays on the 2 main cards → no double trunk) → 10 tris
    quad([[cx - h, yc, cz - h, 0, vc], [cx + h, yc, cz + h, 1, vc], [cx + h, y1, cz + h, 1, 1], [cx - h, y1, cz - h, 0, 1]], 0);
    quad([[cx - h, yc, cz + h, 0, vc], [cx + h, yc, cz - h, 1, vc], [cx + h, y1, cz - h, 1, 1], [cx - h, y1, cz + h, 0, 1]], 1); }
  const yt = c.y; quad([[cx - F / 2, yt, cz - F / 2, 0, 1], [cx + F / 2, yt, cz - F / 2, 1, 1], [cx + F / 2, yt, cz + F / 2, 1, 0], [cx - F / 2, yt, cz + F / 2, 0, 0]], 2);
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); geo.setAttribute('normal', new THREE.Float32BufferAttribute(NN, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(UV, 2)); geo.setIndex(I);
  if (N.diag) { const r = Math.SQRT1_2, F5 = [[0, 0, 1], [1, 0, 0], [r, 0, -r], [r, 0, r], [0, 1, 0]], a = [];   // card plane normals (fatongFar / trees6Far aFace, 5-card order)
    for (const f of F5) for (let j = 0; j < 4; j++) a.push(...f); geo.setAttribute('aFace', new THREE.Float32BufferAttribute(a, 3)); }
  const mat = new THREE.MeshStandardMaterial({ map: tex, alphaTest: 0.5, side: THREE.DoubleSide, roughness: 0.88 });
  N.crown.computeBoundingBox();
  return { geo, mat, tex, bytes: W * S * 4 * 4 / 3, F, c: c.clone(), cy0: N.crown.boundingBox.min.y };
}

// coverage-preserving mip chain (Castaño 2010 idea): box-filter each level from the previous one, then per tile scale its alpha so the
// share of texels passing the alpha test (≥ ref) equals that of level 0 — thin, sparse detail (willow strands) no longer melts away
// in the mips, so the far card keeps its outline and its see-through gaps instead of shrinking to the dense core.
export function coverageMips(px, W, H, tile, ref = 0.5, aw = false) {   // aw: colour averaged by alpha (transparent black texels do not darken the rims)
  const levels = [{ data: px, width: W, height: H }], R = ref * 255, nT = Math.max(1, Math.round(W / tile));
  const cov = (d, w, h, x0, tw, s) => { let n = 0; for (let y = 0; y < h; y++) for (let x = x0; x < x0 + tw; x++) if (d[(y * w + x) * 4 + 3] * s >= R) n++; return n / (tw * h); };
  const ref0 = []; for (let t = 0; t < nT; t++) ref0.push(cov(px, W, H, t * tile, tile, 1));
  let src = px, w = W, h = H, tl = tile;
  while (w > 1 || h > 1) {
    const w2 = Math.max(1, w >> 1), h2 = Math.max(1, h >> 1), raw = new Uint8Array(w2 * h2 * 4);
    for (let y = 0; y < h2; y++) for (let x = 0; x < w2; x++) { const o4 = (y * w2 + x) * 4, J = [];
      for (const [dx, dy] of [[0, 0], [1, 0], [0, 1], [1, 1]]) J.push((Math.min(h - 1, y * 2 + dy) * w + Math.min(w - 1, x * 2 + dx)) * 4);
      let aS = 0; for (const j of J) aS += src[j + 3]; raw[o4 + 3] = aS / 4;
      for (let c = 0; c < 3; c++) { let v = 0, vw = 0; for (const j of J) { v += src[j + c]; vw += src[j + c] * src[j + 3]; } raw[o4 + c] = aw && aS > 0 ? vw / aS : v / 4; } }
    const out = raw.slice(); tl = tl >> 1;
    if (tl >= 2) for (let t = 0; t < nT; t++) { const x0 = t * tl, target = ref0[t]; if (target <= 0) continue; let lo = 0.5, hi = 6;
      for (let it = 0; it < 14; it++) { const m = (lo + hi) / 2; if (cov(raw, w2, h2, x0, tl, m) < target) lo = m; else hi = m; }
      const sc = (lo + hi) / 2; for (let y = 0; y < h2; y++) for (let x = x0; x < x0 + tl; x++) { const i = (y * w2 + x) * 4 + 3; out[i] = Math.min(255, raw[i] * sc); } }
    levels.push({ data: out, width: w2, height: h2 }); src = raw; w = w2; h = h2;
  }
  return levels;
}

// materials with the cross-fade (impostor keeps the far side, the near pool the near side)
export function farMaterial(renderer = null) { const I = impostor(renderer), m = I.mat.clone(); m.map = I.tex; return ditherMat(m, 'far', 'f', FT_NEAR, cityOpt('far', I)); }   // city.js / treelab: city far fill
export function ditherNear(mat, key, near = FT_NEAR, o = null) { return ditherMat(mat, 'near', key, near, o); }
export function ditherFar(mat, key, near = FT_NEAR, o = null) { return ditherMat(mat, 'far', key, near, o); }
export function nearMaterials() { const N = nearTree(); const o = cityOpt('near'); return { trunk: ditherMat(N.trunkMat.clone(), 'near', 'nt', FT_NEAR, o), crown: ditherMat(N.crownMat.clone(), 'near', 'nc', FT_NEAR, o) }; }

// global near pool: 2 instanced draws; set(list) takes [[matrixArray16, r, g, b], …] (city instance matrices)
export function nearPool(max = 600) {
  const N = nearTree(), m = nearMaterials();
  const imT = new THREE.InstancedMesh(N.trunk, m.trunk, max), imC = new THREE.InstancedMesh(N.crown, m.crown, max);
  imC.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(max * 3), 3);
  for (const im of [imT, imC]) { im.count = 0; im.frustumCulled = false; im.castShadow = true; im.receiveShadow = true; im.name = 'city-trees-near'; }
  imC.userData.noAO = true;   // GTAO prepass draws one MeshNormalMaterial override that ignores leaf alpha → full card quads darken the sky (tree2.js R3b)
  const g = new THREE.Group(); g.name = 'ft2-near'; g.add(imT, imC);
  const [h, s, l] = N.colour, col = new THREE.Color();
  g.userData.set = (list) => { const n = Math.min(list.length, max);
    for (let i = 0; i < n; i++) { const [m16, v] = list[i]; imT.instanceMatrix.array.set(m16, i * 16); imC.instanceMatrix.array.set(m16, i * 16);
      col.setHSL(h + (v - 0.5) * 0.03, s, l * (0.9 + 0.2 * v)); imC.instanceColor.setXYZ(i, col.r, col.g, col.b); }
    imT.count = imC.count = n; imT.instanceMatrix.needsUpdate = imC.instanceMatrix.needsUpdate = imC.instanceColor.needsUpdate = true; };
  g.userData.tris = ((N.trunk.index ? N.trunk.index.count : N.trunk.attributes.position.count) + (N.crown.index ? N.crown.index.count : N.crown.attributes.position.count)) / 3;
  return g;
}
export function farColour(c, v) { const [h, s, l] = nearTree().colour; return c.setRGB(1, 1, 1).multiplyScalar(0.9 + 0.2 * v).offsetHSL((v - 0.5) * 0.03, 0, 0); }

// generic near pool on existing instanced trunk/crown meshes (saltlake ?slimp=1): the meshes keep their materials (dither added),
// their instance buffers become a pool refilled with the trees within FT_NEAR + 8 m whenever the camera moved ≥ 2 m.
export function attachPool(meshes, allM, allC, camera, near = FT_NEAR) {
  const n = allM.length / 16, R = near + Math.min(8, near * 0.2); let last = null;
  for (const m of meshes) { m.count = 0; m.frustumCulled = false; }
  const tick = () => { const p = camera.position;
    if (!last || Math.hypot(p.x - last.x, p.z - last.z) >= 2) { last = p.clone(); let k = 0;
      for (let i = 0; i < n; i++) { const dx = allM[i * 16 + 12] - p.x, dz = allM[i * 16 + 14] - p.z; if (dx * dx + dz * dz > R * R) continue;
        for (const m of meshes) { m.instanceMatrix.array.set(allM.subarray(i * 16, i * 16 + 16), k * 16); if (m.instanceColor && allC) m.instanceColor.array.set(allC.subarray(i * 3, i * 3 + 3), k * 3); }
        k++; }
      for (const m of meshes) { m.count = k; m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true; }
      if (typeof window !== 'undefined') window.__ftPool = { near: k, total: n }; }
    requestAnimationFrame(tick); };
  tick();
}

// a mesh that shares a dithered material but is not pooled (saltlake 观景台 trees) draws it undithered
export function ungate(mesh) { const m = mesh.material, g = m && m.userData.ftGate; if (!g) return;
  mesh.onBeforeRender = () => { g.value = 0; m.uniformsNeedUpdate = true; }; mesh.onAfterRender = () => { g.value = 1; m.uniformsNeedUpdate = true; }; }
