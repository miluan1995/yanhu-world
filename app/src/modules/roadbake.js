import * as THREE from 'three';
// det-road-1 (?rd4=1, off by default): GPU-baked procedural asphalt tile + world wear structure for the 盐湖大道 causeway.
// Research: work/det-road-1/RESEARCH.md §1b/§3 (R1 G1+G2, R2 G4+G5). Bake method after StarKnightt/night-street
// src/world/surfaces.ts + bake.ts (MIT, © StarKnightt — credited in CREDITS.md): one GLSL surf() per tile texel → albedo +
// height, then a second pass → slope (normal) + roughness; 2 m tile. Rewritten for our three r187 / WebGL2 path; numbers:
// sand matrix fbm 46/m + 128/m (low amplitude), coarse crushed-stone chips (Worley cells 16 mm, radius 6–15 mm, flat facet
// with a ~1 mm hard rim, darker contact-shadow bed), mid chips 7.7 mm, ~10 % plucked sockets, 4–7 % air voids, exposure
// 0.3–1.0 by a low-frequency field (binder worn off). Palette = basalt AC (跨湖大道 2022 resurfacing, ENV.md §3): binder
// .020 → aged .044, chips dark basalt / grey / rare pale. Roughness binder .95 → .84 with sand, exposed stone .38, mid chips
// .55, sockets .99. The tile's mean albedo is measured after the bake and rescaled to the road's RD2 albedo (.06) so the
// default far-field tone is unchanged (brightness-neutral). Own code otherwise, MIT like the repo.
const Q = new URLSearchParams(location.search);
const MOBILE = typeof navigator !== 'undefined' && /Mobi|Android|iPhone|iPad/i.test(navigator.userAgent);
export const RD4 = Q.get('rd4') === '1' ? {
  size: +(Q.get('rd4sz') ?? (MOBILE ? 1024 : 2048)),   // phone 1024² (≈2 mm/texel), desktop 2048² (≈1 mm/texel)
  tile: 2.0,                                           // metres per tile
  hScale: 0.012,                                       // height range 12 mm in the 8-bit alpha
  brk: +(Q.get('rd4brk') ?? 0.26), brkS: 0.413,        // tile break: second sample ×0.413, mixed ≤ .26 by a slow mask
  bump: +(Q.get('rd4b') ?? 0.6),                       // baked slope → normal strength
  r2: Q.get('rd4r2') !== '0',                          // R2 world layers (wear / roughness structure, neutral seals, ragged patches)
} : null;

const VS = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
const COMMON = `
precision highp float;
varying vec2 vUv;
uniform float uTile;
float h21(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
vec2 h22(vec2 p) { vec3 q = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973)); q += dot(q, q.yzx + 33.33); return fract((q.xx + q.yz) * q.zy); }
// periodic value noise: x in cells, period n cells
float pn(vec2 x, float n) { vec2 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
  float a = h21(mod(i, n)), b = h21(mod(i + vec2(1, 0), n)), c = h21(mod(i + vec2(0, 1), n)), d = h21(mod(i + vec2(1, 1), n));
  return mix(mix(a, b, f.x), mix(c, d, f.x), f.y); }
// periodic Worley over cells of size cs (m) on a tile of uTile m: returns F1 dist (m), cell id, point offset
vec4 wor(vec2 p, float cs, out vec2 cid) { float n = floor(uTile / cs + 0.5); vec2 x = p / (uTile / n), i = floor(x), f = fract(x);
  float d1 = 9.0, d2 = 9.0; vec2 best = vec2(0.0), bo = vec2(0.0);
  for (int j = -1; j <= 1; j++) for (int k = -1; k <= 1; k++) { vec2 g = vec2(float(k), float(j)), c = mod(i + g, n);
    vec2 o = g + 0.15 + 0.7 * h22(c * 1.37 + cs * 91.0) - f; float d = length(o);
    if (d < d1) { d2 = d1; d1 = d; best = c; bo = o; } else if (d < d2) d2 = d; }
  cid = best; float s = uTile / n; return vec4(d1 * s, d2 * s, bo * s); }
`;
// pass 1: rgb = linear albedo (written into an sRGB target), a = height / hScale
const FS1 = COMMON + `
uniform float uH;
void main() {
  vec2 p = vUv * uTile;
  // binder + sand matrix (dominant read = sand, not stones)
  float sand = pn(p * 46.0, 46.0 * uTile) * 0.6 + pn(p * 128.0, 128.0 * uTile) * 0.4;
  float age = pn(p * 3.0, 3.0 * uTile) * 0.6 + pn(p * 9.0, 9.0 * uTile) * 0.4;      // binder ageing / dust
  vec3 col = mix(vec3(0.020, 0.018, 0.016), vec3(0.044, 0.041, 0.038), 0.45 + 0.45 * age) * (0.85 + 0.3 * sand);
  float h = 0.30 + 0.10 * sand, rough = mix(0.95, 0.84, sand), ao = 1.0;
  float expo = 0.3 + 0.7 * smoothstep(0.25, 0.75, pn(p * 2.0, 2.0 * uTile) * 0.7 + pn(p * 6.0, 6.0 * uTile) * 0.3);   // binder worn off
  // coarse chips: 16 mm cells, radius 6–15 mm, flat facet + ~1 mm rim, contact-shadow bed ring
  vec2 cid; vec4 w = wor(p, 0.016, cid);
  float r = 0.006 + 0.009 * h21(cid + 7.1), d = w.x, k = h21(cid + 3.3);
  float bed = 1.0 - smoothstep(r, r + 0.0022, d);
  col *= 1.0 - 0.35 * bed; ao *= 1.0 - 0.3 * bed;
  if (k < 0.10) {   // plucked socket: sharp concave, darkest
    float s = 1.0 - smoothstep(r * 0.8 - 0.0006, r * 0.8 + 0.0006, d);
    col *= 1.0 - 0.75 * s; h -= 0.22 * s * (1.0 - d / r); rough = mix(rough, 0.99, s);
  } else {
    float st = (1.0 - smoothstep(r - 0.0006, r + 0.0004, d)) * smoothstep(0.0, 0.25, expo * (0.6 + 0.6 * h21(cid + 5.5)));
    float pal = h21(cid + 1.9);
    vec3 sc = pal < 0.62 ? vec3(0.034, 0.034, 0.033) : pal < 0.92 ? vec3(0.070, 0.068, 0.064) : vec3(0.101, 0.097, 0.090);
    sc *= 0.85 + 0.3 * h21(cid + 4.4);
    vec2 tilt = (h22(cid + 8.8) - 0.5) * 0.25;   // facet plane per stone
    float rim = smoothstep(r, r - 0.001, d);     // ~1 mm hard rim
    float sh = 0.55 + 0.25 * h21(cid + 2.2) + dot(w.zw, tilt) * 20.0;
    col = mix(col, sc * (0.9 + 0.1 * sand), st * expo);
    h = mix(h, sh, st * rim);
    rough = mix(rough, 0.38, st * expo);
  }
  // mid chips 7.7 mm (less exposed)
  vec2 cid2; vec4 w2 = wor(p + 0.37, 0.0077, cid2);
  float r2 = 0.0022 + 0.0016 * h21(cid2 + 6.2);
  if (h21(cid2 + 0.7) < 0.55) { float st2 = (1.0 - smoothstep(r2 - 0.0005, r2 + 0.0003, w2.x)) * expo * 0.8;
    col = mix(col, vec3(0.055, 0.053, 0.05) * (0.8 + 0.4 * h21(cid2 + 3.1)), st2); h = mix(h, h + 0.12, st2); rough = mix(rough, 0.55, st2); }
  // air voids 4–7 %: black pinpricks at 2.5 mm
  { float n = floor(uTile / 0.0025); vec2 x = p / (uTile / n), c = mod(floor(x), n), f = fract(x) - 0.5;
    if (h21(c + 9.3) < 0.055) { float v = 1.0 - smoothstep(0.18, 0.34, length(f)); col *= 1.0 - 0.8 * v; h -= 0.12 * v; rough = mix(rough, 0.99, v); } }
  col *= ao;
  gl_FragColor = vec4(col, clamp(h, 0.0, 1.0));
}
`;
// pass 1b: the same surf() drawn again into a scratch target, writing roughness + AO (keeps one field for colour/height/rough)
const FS1R = FS1.replace('gl_FragColor = vec4(col, clamp(h, 0.0, 1.0));', 'gl_FragColor = vec4(rough, ao, 0.0, 1.0);');
// pass 2: slope from the height (central differences, wrap) → rg packed (slope/8 + .5), b = roughness, a = 1
const FS2 = `
precision highp float; varying vec2 vUv; uniform sampler2D tA, tR; uniform float uTx, uH;
void main() {
  float hx = texture2D(tA, vUv + vec2(uTx, 0.0)).a - texture2D(tA, vUv - vec2(uTx, 0.0)).a;
  float hz = texture2D(tA, vUv + vec2(0.0, uTx)).a - texture2D(tA, vUv - vec2(0.0, uTx)).a;
  vec2 sl = vec2(hx, hz) * uH / (2.0 * uTx);   // uH = hScale / tile → metres per metre
  gl_FragColor = vec4(clamp(sl / 8.0 + 0.5, 0.0, 1.0), texture2D(tR, vUv).r, 1.0);
}`;

// Bake once (GPU). Returns { tA (albedo sRGB + height), tB (slope rg + roughness b), k (albedo scale to target), ms, mb }.
export function bakeAsphalt(renderer, target = 0.06) {
  if (!RD4) return null;
  const t0 = performance.now(), N = RD4.size;
  const mk = (cs) => { const rt = new THREE.WebGLRenderTarget(N, N, { type: THREE.UnsignedByteType, colorSpace: cs, depthBuffer: false,
    generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping });
    rt.texture.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy()); return rt; };
  const A = mk(THREE.SRGBColorSpace), R = new THREE.WebGLRenderTarget(N, N, { depthBuffer: false, generateMipmaps: false,
    minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter }), B = mk(THREE.NoColorSpace);
  const un = { uTile: { value: RD4.tile }, uH: { value: RD4.hScale } };
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), null), sc = new THREE.Scene(), cam = new THREE.Camera(); sc.add(quad); quad.frustumCulled = false;
  const mat = (fs, u) => new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: fs, uniforms: u, depthTest: false, depthWrite: false });
  const prev = renderer.getRenderTarget(), pa = renderer.autoClear;
  const draw = (m, rt) => { quad.material = m; renderer.setRenderTarget(rt); renderer.render(sc, cam); };
  draw(mat(FS1, un), A); draw(mat(FS1R, un), R);
  const m2 = mat(FS2, { tA: { value: A.texture }, tR: { value: R.texture }, uTx: { value: 1 / N }, uH: { value: RD4.hScale / RD4.tile } });
  draw(m2, B);
  // measure the tile's mean linear albedo (centre 512² window, every 4th texel) → scale to the road's target albedo
  const W = Math.min(512, N), buf = new Uint8Array(W * W * 4); renderer.readRenderTargetPixels(A, 0, 0, W, W, buf);
  const lin = (c) => { c /= 255; return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4); };
  let s = 0, n = 0; for (let i = 0; i < W * W; i += 4) { s += 0.2126 * lin(buf[i * 4]) + 0.7152 * lin(buf[i * 4 + 1]) + 0.0722 * lin(buf[i * 4 + 2]); n++; }
  const mean = s / Math.max(1, n);
  renderer.setRenderTarget(prev); renderer.autoClear = pa;
  R.dispose(); quad.geometry.dispose();
  const ms = performance.now() - t0, mb = 2 * N * N * 4 * 4 / 3 / 1048576;
  const out = { tA: A.texture, tB: B.texture, k: mean > 1e-4 ? target / mean : 1, mean, ms, mb, size: N };
  console.log(`[rd4] asphalt bake ${N}² in ${ms.toFixed(1)} ms, mean albedo ${mean.toFixed(4)} → ×${out.k.toFixed(3)}, ${mb.toFixed(1)} MB (2 maps + mips)`);
  if (typeof window !== 'undefined') window.__rd4 = { size: N, ms: +ms.toFixed(1), mean: +mean.toFixed(4), k: +out.k.toFixed(3), mb: +mb.toFixed(1) };
  return out;
}
export const RD4U = { tRd4A: { value: null }, tRd4B: { value: null }, uRd4K: { value: 1 } };
export const rd4HeadGLSL = 'uniform sampler2D tRd4A, tRd4B; uniform float uRd4K;\nfloat vRd4R = 0.9;';
// albedo block (replaces road-1's photo-detail line): world-planar 2 m tile + ×0.413 resample mixed by a slow mask (no period)
export function rd4AlbedoGLSL(P = 'P') {
  const f = (v) => (+v).toFixed(4), T = RD4.tile;
  return `
            // det-road-1 rd4: baked asphalt tile (2 m) + tile break
            vec2 rdU = ${P} / ${f(T)}, rdU2 = ${P} * ${f(RD4.brkS / T)} + vec2(0.37, 0.71);
            float rdBm = ${f(RD4.brk)} * smoothstep(0.3, 0.7, rdN(${P} / 9.0 + 4.2));
            vec4 rdA = mix(texture2D(tRd4A, rdU), texture2D(tRd4A, rdU2), rdBm), rdB = mix(texture2D(tRd4B, rdU), texture2D(tRd4B, rdU2), rdBm);
            diffuseColor.rgb = rdA.rgb * uRd4K * vec3(1.0, 1.0, 0.985);
            vRd4R = rdB.b;`;
}
// slope → world micro-normal (vRdAgg, applied by road-1's normal patch), fade nothing: mips average the slope correctly;
// the slope variance lost to the mips goes to roughness (vRdVar) so far asphalt does not turn glossy
export function rd4AggGLSL(fp = 'max(wo, ws)') {
  const f = (v) => (+v).toFixed(4);
  return `
            { vec2 sl = (rdB.rg - 0.5) * 8.0 * ${f(RD4.bump)}; vRdAgg = vec3(sl.x, 0.0, sl.y);
              vRdVar = 0.06 * smoothstep(0.001, 0.01, ${fp}); }`;
}
// R2 world layers (after the asphalt block, before markings). Needs o, s, wo, ws, P, lc, wp, rdH/rdN/rdBox, cH.
// · wheel tracks with wander (fbm, ±0.3 m over ~50 m), darker + smoother; aggregate exposure suppressed in tracks and gutter,
//   earned on the crown → binder-tone where suppressed, stone tone where earned (both rescaled by the same k: neutral mean)
// · roughness noise stretched 14:1 along the street (cheap anisotropy)
// · crack seals brightness-neutral (albedo ±3 %), shiny (.5) with a raised bead normal; patches same aggregate, ±3 % tint,
//   ragged edge (fbm 4.5 cm), 10–20 mm settlement step as an edge normal, sealed seam roughness .5
export function rd4WorldGLSL(cH) {
  const f = (v) => (+v).toFixed(4);
  return `
            float rdTr = 0.0;
            { float wan = (rdN(vec2(s / 50.0, 1.3)) - 0.5) * 0.6 + (rdN(vec2(s / 17.0, 5.1)) - 0.5) * 0.2;
              float lcw = lc - wan; rdTr = rdBox(abs(lcw), 0.80, 0.21, max(wo, 0.05)) * step(abs(o), ${f(cH - 0.6)});
              float gut = smoothstep(${f(cH - 0.9)}, ${f(cH - 0.3)}, abs(o));
              float crown = 1.0 - smoothstep(0.0, 1.5, abs(lcw));   // lane centre between the tracks
              float ex = clamp(0.5 + 0.35 * crown - 0.45 * rdTr - 0.4 * gut, 0.0, 1.0);
              // exposure: pull the baked texel toward its sand/binder tone where suppressed (contrast only, mean kept by 2·ex−1 symmetry)
              diffuseColor.rgb = mix(vec3(${f(0.06)}), diffuseColor.rgb, clamp(0.75 + 0.8 * (ex - 0.5), 0.3, 1.15));
              diffuseColor.rgb *= 1.0 - 0.04 * rdTr;
              vRd4R = mix(vRd4R, vRd4R - 0.12, rdTr);
              vRd4R += 0.05 * (rdN(vec2(o * 7.0, s * 0.5)) - 0.5);   // 14:1 streak (≈ 14 cm across × 2 m along)
            }
            // ragged patches (same baked aggregate: only ±3 % tint and an edge step), 40 m cells × 4 m lanes
            float rdPe = 0.0; vec2 rdPg = vec2(0.0);
            { float ln = floor((o + ${f(cH)}) / 4.0), cs = floor(s / 40.0); vec2 k = vec2(cs, ln);
              if (rdH(k + 17.3) < 0.08 && ln >= 0.0 && ln < ${f(cH / 2)}) {
                float pc = cs * 40.0 + 6.0 + 28.0 * rdH(k + 3.7), pl = 0.6 + 1.0 * rdH(k + 8.1);
                float po = ln * 4.0 - ${f(cH)} + 2.0 + (rdH(k + 5.9) < 0.5 ? -0.85 : 0.85), pw = 0.45 + 0.35 * rdH(k + 2.3);
                vec2 q = vec2((s - pc) / pl, (o - po) / pw);
                float rag = (rdN(P / 0.045) - 0.5) * 0.10 + (rdN(P / 0.012 + 3.0) - 0.5) * 0.03;   // 45 mm + 12 mm ragged edge (m)
                float sd = max((abs(s - pc) - pl), (abs(o - po) - pw)) + rag;   // < 0 inside (m)
                float fp = max(max(wo, ws), 0.003);
                float inP = clamp(0.5 - sd / fp, 0.0, 1.0);
                diffuseColor.rgb *= 1.0 + inP * (0.06 * rdH(k + 9.4) - 0.03);
                rdPe = clamp(1.0 - abs(sd) / 0.02, 0.0, 1.0);   // 20 mm seam / step zone
                vRd4R = mix(vRd4R, 0.5, rdPe * 0.8);
                // step: the patch sits 10–20 mm low → the edge slopes inward; gradient of sd ≈ outward normal of the box
                vec2 gs = abs(s - pc) - pl > abs(o - po) - pw ? vec2(sign(s - pc), 0.0) : vec2(0.0, sign(o - po));
                rdPg = gs * (0.010 + 0.010 * rdH(k + 1.1)) / 0.02 * rdPe; } }
            // crack seals: brightness-neutral bead (albedo ±3 %), shiny, raised 1.5–2.5 mm → normal on its flanks
            float rdSe = 0.0, rdSo = 0.0;
            { float cs = floor(s / 18.0); vec2 k = vec2(cs, 7.1);
              if (rdH(k) < 0.22) {
                float sc = cs * 18.0 + 2.0 + 14.0 * rdH(k + 1.3) + 0.35 * (rdN(vec2(o * 0.5, cs)) - 0.5) + 0.012 * (rdN(vec2(o * 9.0, cs + 4.0)) - 0.5);
                float oa = -${f(cH)} + 4.0 * floor(${f(cH / 2)} * rdH(k + 2.9)), ob = min(oa + 4.0 + 4.0 * floor(3.0 * rdH(k + 6.6)), ${f(cH)});
                float inO = rdBox(o, 0.5 * (oa + ob), 0.5 * (ob - oa), wo);
                rdSe = rdBox(s, sc, 0.025, ws) * inO; rdSo = clamp((s - sc) / 0.025, -1.0, 1.0) * inO * step(abs(s - sc), 0.025); } }
            diffuseColor.rgb *= 1.0 + 0.03 * rdSe * (rdN(P * 40.0) - 0.5) * 2.0;
            vRd4R = mix(vRd4R, 0.5, rdSe);
            // world normal terms for the road normal patch (vRdAgg is world slope: normal −= slope)
            { mat2 J = mat2(dFdx(P), dFdy(P)); float dj = determinant(J);
              if (abs(dj) > 1e-12) { mat2 iT = inverse(transpose(J));
                vec2 gS = iT * vec2(dFdx(s), dFdy(s)), gO = iT * vec2(dFdx(o), dFdy(o));
                gS /= max(length(gS), 1e-6); gO /= max(length(gO), 1e-6);
                vec2 sl = vec2(-rdSo * 0.08 * (1.0 - smoothstep(0.004, 0.02, ws)), 0.0) + rdPg * (1.0 - smoothstep(0.004, 0.03, max(wo, ws)));
                vec2 wsl = sl.x * gS + sl.y * gO; vRdAgg += vec3(wsl.x, 0.0, wsl.y); } }`;
}
