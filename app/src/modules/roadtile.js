// det-road-1b (?rd5=1, default off): causeway asphalt without a tile lattice.
// Research: work/det-road-1/RESEARCH.md §0–§4 (round 2). Own code, MIT like the repo, except where marked.
// R1 one packed RGBA8 256² tile on a 1 m repeat (3.9 mm/texel): r = albedo multiplier (encoded, exact mean 1 → brightness
//    neutral by construction, no GPU readback), g = height, b = roughness, a = cavity. It holds ONLY ≤ 0.25 m grain
//    (sand + ~10–14 mm chips + sparse sockets); every lower-frequency term lives in world space (R3), so nothing tone-like
//    repeats with the tile. Generated on the CPU at load (periodic hash / Worley on the 1 m torus), mipmapped by WebGL.
//    Bake method after StarKnightt/night-street (MIT) surfaces.ts asphalt (sand matrix + faceted chips + sockets), rewritten.
// R2 tile break: desktop = hex-tiling after Mikkelsen, "Practical Real-Time Hex-Tiling", JCGT 11(3) 2022, code
//    github.com/mmikk/hextile-demo hextiling.h (MIT, © 2022 mmikk; credit in CREDITS.md) — ported HLSL → GLSL ES 3.0:
//    TriangleGrid, MakeCenST, LoadRot2x2, hash, luminance-weighted blend (g_fallOffContrast .6, g_exp 7), textureGrad with
//    the rotated derivatives. Phone = 2-tap stochastic blend after Inigo Quilez "Texture repetition" technique 3 (method only,
//    own re-implementation: low-frequency world index → two hashed offsets, contrast-aware smoothstep blend).
//    The Heitz–Neyret variance-preserving operator is NOT used (paper not read; formula unverified).
// R3 world tone: 3 rotated value-noise octaves ≈ 1.7 / 6.3 / 23 m, ± RD2.macro total, mean-preserving; replaces the photo
//    colour (RD2.detail → 0 under rd5) and the photo normal map (slope comes from the tile height instead).
// R4 repair patches (Santiago GDC 2024 placement rule: 40 ± 10 m, never < 25 m from the next, not lined up across lanes):
//    one patch per 40 m cell per lane, centre jittered ± 5 m → spacing 30–50 m; per-lane phase; ragged 4.5 cm edge; tint ± 3 %.
import * as THREE from 'three';

const Q = new URLSearchParams(typeof location !== 'undefined' ? location.search : '');
const _IS_SHOT = !!(Q.get('cam') || Q.get('lookdev') || Q.get('shot'));
const _WANT_RD5 = _IS_SHOT ? Q.get('rd5') === '1' : Q.get('rd5') !== '0';
export const RD5 = _WANT_RD5 ? {
  size: 256, tile: 1.0,                                   // texels, metres per repeat
  tier: Q.get('rd5t') || ((typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches) ? 'iq' : 'hex'),
  range: 0.5,                                             // albedo multiplier encoding: m = 1 + (2r − 1)·range
  height: +(Q.get('rd5h') ?? 0.004),                      // metres for g = 1 (chip relief ≈ 1–3 mm)
  bump: +(Q.get('rd5b') ?? 1.0),
  patch: +(Q.get('rd5p') ?? 0.03),                        // ± patch tint
} : null;

// periodic integer hash on the torus (n cells per tile)
function h2(x, y, s) { let h = (x * 374761393 + y * 668265263 + s * 2246822519) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); h ^= h >>> 16; return (h >>> 0) / 4294967296; }
function vnoise(u, v, n, s) {   // periodic value noise, u,v in [0,1) tile units, n lattice cells per tile
  const x = u * n, y = v * n, i = Math.floor(x), j = Math.floor(y); let fx = x - i, fy = y - j;
  fx = fx * fx * (3 - 2 * fx); fy = fy * fy * (3 - 2 * fy);
  const w = (a) => ((a % n) + n) % n;
  const a = h2(w(i), w(j), s), b = h2(w(i + 1), w(j), s), c = h2(w(i), w(j + 1), s), d = h2(w(i + 1), w(j + 1), s);
  return (a + (b - a) * fx) + ((c + (d - c) * fx) - (a + (b - a) * fx)) * fy;
}

export function makeRd5Tile() {
  const t0 = performance.now(), N = RD5.size, NC = 64;   // 64 chip cells per metre = 15.6 mm cells
  const m = new Float32Array(N * N), hgt = new Float32Array(N * N), rg = new Float32Array(N * N), cav = new Float32Array(N * N);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const u = (x + 0.5) / N, v = (y + 0.5) / N, k = y * N + x;
    // sand matrix: two periodic octaves (≈ 2 cm and 8 mm), low amplitude
    const sand = (vnoise(u, v, 48, 1) - 0.5) * 0.6 + (vnoise(u, v, 128, 2) - 0.5) * 0.4;
    // chips: periodic Worley, nearest feature point
    const cx = u * NC, cy = v * NC, ci = Math.floor(cx), cj = Math.floor(cy);
    let d1 = 9, id = 0, rr = 0;
    for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
      const gi = ci + di, gj = cj + dj, wi = ((gi % NC) + NC) % NC, wj = ((gj % NC) + NC) % NC;
      const px = gi + 0.15 + 0.7 * h2(wi, wj, 11), py = gj + 0.15 + 0.7 * h2(wi, wj, 12);
      const r = 0.30 + 0.15 * h2(wi, wj, 13);                         // radius in cells: 4.7–7 mm → chips ≈ 9–14 mm
      const d = Math.hypot(cx - px, cy - py) / r;
      if (d < d1) { d1 = d; id = h2(wi, wj, 14); rr = h2(wi, wj, 15); }
    }
    const chip = d1 < 1 ? 1 : 0, rim = Math.min(1, Math.max(0, (1 - d1) / 0.18));   // flat facet, ~1 mm hard rim
    const socket = id < 0.04;                                                         // plucked chip (4 % of cells, was ~10 %)
    // tone: basalt chips mostly a touch darker than binder, ~15 % pale chips; binder + sand; contact-shadow ring
    let a = 1 + 0.06 * sand;
    let h = 0.30 + 0.08 * sand, r = 0.93 - 0.04 * sand, c = 1;
    if (socket && d1 < 1) { a *= 0.72; h = 0.05; r = 0.98; c = 0.6; }
    else if (chip) { const pale = rr > 0.85; a *= pale ? 1.22 : 0.88 + 0.12 * rr; h = 0.45 + 0.35 * rim * (0.6 + 0.4 * id); r = 0.55 + 0.15 * id; c = 1; }
    else if (d1 < 1.25) { a *= 0.93; h -= 0.06; c = 0.85; }                            // bed shadow ring
    m[k] = a; hgt[k] = Math.min(1, Math.max(0, h)); rg[k] = r; cav[k] = c;
  }
  let mean = 0, rmean = 0; for (let k = 0; k < N * N; k++) { mean += m[k]; rmean += rg[k]; } mean /= N * N; rmean /= N * N;
  const data = new Uint8Array(N * N * 4);
  for (let k = 0; k < N * N; k++) {
    const e = 0.5 + (m[k] / mean - 1) / (2 * RD5.range);
    data[k * 4] = Math.round(255 * Math.min(1, Math.max(0, e)));
    data[k * 4 + 1] = Math.round(255 * hgt[k]); data[k * 4 + 2] = Math.round(255 * rg[k]); data[k * 4 + 3] = Math.round(255 * cav[k]);
  }
  // exact decoded mean after 8-bit quantisation → k so the tile's mean multiplier is 1.000
  let q = 0; for (let k = 0; k < N * N; k++) q += 1 + (2 * data[k * 4] / 255 - 1) * RD5.range; q /= N * N;
  const tex = new THREE.DataTexture(data, N, N, THREE.RGBAFormat, THREE.UnsignedByteType);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.magFilter = THREE.LinearFilter; tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps = true; tex.anisotropy = 8; tex.colorSpace = THREE.NoColorSpace; tex.needsUpdate = true;
  let bytes = 0; for (let s = N; s >= 1; s >>= 1) bytes += s * s * 4;
  const info = { bytes, ms: +(performance.now() - t0).toFixed(1), k: +(1 / q).toFixed(5), rough: +rmean.toFixed(4), tier: RD5.tier, size: N, tile: RD5.tile };
  window.__rd5 = info;
  console.log(`[rd5] asphalt tile ${N}² /${RD5.tile} m, ${bytes} B, ${info.ms} ms, k ${info.k}, rough mean ${info.rough}, tier ${RD5.tier}`);
  return { tex, info };
}

const f4 = (v) => (+v).toFixed(4);
// fragment-header functions (needs rdH / rdN / rdBox in scope)
export function rd5HeadGLSL(cH) {
  const hex = RD5.tier !== 'iq';
  return `
          uniform sampler2D tRd5;
          float vRd5R = 0.0;
          ${hex ? `// hex-tiling after Mikkelsen 2022 (hextile-demo hextiling.h, MIT © 2022 mmikk), ported to GLSL ES 3.0
          vec2 rd5Hash(vec2 p) { vec2 r = vec2(dot(vec2(127.1, 311.7), p), dot(vec2(269.5, 183.3), p)); return fract(sin(r) * 43758.5453); }
          void rd5Tri(out vec3 w, out vec2 v1, out vec2 v2, out vec2 v3, vec2 st) {
            st *= 3.46410162;                                                   // 2·sqrt(3)
            vec2 sk = vec2(st.x - 0.57735027 * st.y, 1.15470054 * st.y);        // skew to the simplex triangle grid
            vec2 b = floor(sk); vec3 t = vec3(fract(sk), 0.0); t.z = 1.0 - t.x - t.y;
            float s = step(0.0, -t.z), s2 = 2.0 * s - 1.0;
            w = vec3(-t.z * s2, s - t.y * s2, s - t.x * s2);
            v1 = b + vec2(s, s); v2 = b + vec2(s, 1.0 - s); v3 = b + vec2(1.0 - s, s);
          }
          vec2 rd5Cen(vec2 v) { return vec2(v.x + 0.5 * v.y, 0.8660254 * v.y) / 3.46410162; }
          mat2 rd5Rot(vec2 v) {   // angle = |x·y| + |x+y| + π, remapped to ±π (ids wrapped mod 289 for fp32 far from the origin)
            v = mod(v, 289.0); float a = abs(v.x * v.y) + abs(v.x + v.y) + 3.14159265;
            a = mod(a, 6.2831853); if (a > 3.14159265) a -= 6.2831853;
            float c = cos(a), s = sin(a); return mat2(c, -s, s, c);              // = HLSL mul(v, float2x2(c,-s,s,c))
          }
          vec4 rd5Sample(vec2 st) {
            vec2 dx = dFdx(st), dy = dFdy(st); vec3 w; vec2 v1, v2, v3; rd5Tri(w, v1, v2, v3, st);
            mat2 r1 = rd5Rot(v1), r2 = rd5Rot(v2), r3 = rd5Rot(v3);
            vec2 c1 = rd5Cen(v1), c2 = rd5Cen(v2), c3 = rd5Cen(v3);
            vec4 t1 = textureGrad(tRd5, r1 * (st - c1) + c1 + rd5Hash(mod(v1, 289.0)), r1 * dx, r1 * dy);
            vec4 t2 = textureGrad(tRd5, r2 * (st - c2) + c2 + rd5Hash(mod(v2, 289.0)), r2 * dx, r2 * dy);
            vec4 t3 = textureGrad(tRd5, r3 * (st - c3) + c3 + rd5Hash(mod(v3, 289.0)), r3 * dx, r3 * dy);
            vec3 Dw = mix(vec3(1.0), vec3(t1.r, t2.r, t3.r), 0.6);              // luminance weight (r = albedo channel)
            vec3 W = Dw * pow(max(w, vec3(0.0)), vec3(7.0)); W /= (W.x + W.y + W.z);
            return W.x * t1 + W.y * t2 + W.z * t3;
          }` : `// 2-tap stochastic blend (method after I. Quilez, "Texture repetition" technique 3; own code)
          vec4 rd5Sample(vec2 st) {
            vec2 dx = dFdx(st), dy = dFdy(st);
            float l = rdN(st * 0.29 + 17.3) * 8.0, i = floor(l), f = fract(l);
            vec2 oa = fract(vec2(0.7548777, 0.5698403) * i * 13.0 + 0.31), ob = fract(vec2(0.7548777, 0.5698403) * (i + 1.0) * 13.0 + 0.31);
            vec4 a = textureGrad(tRd5, st + oa, dx, dy), b = textureGrad(tRd5, st + ob, dx, dy);
            return mix(a, b, smoothstep(0.2, 0.8, f - 0.1 * dot(a - b, vec4(1.0))));
          }`}
          // world tone, 3 rotated octaves ≈ 1.7 / 6.3 / 23 m, in [−.5, .5], mean ≈ 0
          float rd5Tone(vec2 P) {
            vec2 a = vec2(0.8 * P.x - 0.6 * P.y, 0.6 * P.x + 0.8 * P.y), b = vec2(0.28 * P.x + 0.96 * P.y, -0.96 * P.x + 0.28 * P.y);
            return (rdN(P / 1.7 + 4.1) - 0.5) * 0.25 + (rdN(a / 6.3 + 11.3) - 0.5) * 0.35 + (rdN(b / 23.0 + 5.7) - 0.5) * 0.4;
          }
          // repair patches: one per 40 m cell per lane (4 m lanes across ±${f4(cH)}), centre ±5 m, per-lane phase; returns ±coverage
          float rd5Patch(float s, float o, float ws, float wo) {
            float li = floor((o + ${f4(cH)}) / 4.0), lc = -${f4(cH)} + li * 4.0 + 2.0;
            float sc = s + rdH(vec2(li, 7.0)) * 40.0, ci = floor(sc / 40.0);
            float c = ci * 40.0 + 20.0 + (rdH(vec2(ci, li + 3.0)) - 0.5) * 10.0;
            float len = 1.5 + 2.5 * rdH(vec2(ci + 0.5, li)), wid = 1.0 + 1.5 * rdH(vec2(li + 0.3, ci + 0.7));
            float oc = lc + (rdH(vec2(ci, li + 9.0)) - 0.5) * (4.0 - wid) * 0.8;
            float e = (rdN(vec2(s, o) * 22.0) - 0.5) * 0.09;                    // ragged edge ≈ ±4.5 cm
            float cov = rdBox(sc, c, 0.5 * len + e, max(ws, 1e-3)) * rdBox(o, oc, 0.5 * wid + e, max(wo, 1e-3));
            return cov * (rdH(vec2(ci + 2.3, li)) < 0.5 ? -1.0 : 1.0) * step(abs(o), ${f4(cH - 0.6)});
          }`;
}
// map_fragment block: replaces road-1's macro term + 4 cm speckle (rd2AggGLSL) under rd5. Uses P, s, o, ws, wo from the caller.
export function rd5SurfaceGLSL(info, rough) {
  return `
            { vec4 t = rd5Sample(P / ${f4(RD5.tile)});
              diffuseColor.rgb *= ${f4(info.k)} * (1.0 + (2.0 * t.r - 1.0) * ${f4(RD5.range)});   // grain, mean 1
              diffuseColor.rgb *= 1.0 + ${f4(2 * 0.04)} * rd5Tone(P);                               // world tone ±4 %
              diffuseColor.rgb *= 1.0 + ${f4(RD5.patch)} * rd5Patch(s, o, ws, wo);                   // repair patches ±3 %
              vRd5R = (t.b - ${f4(info.rough)}) + 0.04 * (1.0 - t.a);
              // slope from the blended height: screen derivatives → world xz gradient (2×2 Jacobian)
              vec3 dpx = dFdx(vRdW), dpy = dFdy(vRdW); float hx = dFdx(t.g), hy = dFdy(t.g);
              float det = dpx.x * dpy.z - dpx.z * dpy.x;
              vec2 g = abs(det) > 1e-10 ? vec2(hx * dpy.z - hy * dpx.z, hy * dpx.x - hx * dpy.x) / det : vec2(0.0);
              float fine = 1.0 - smoothstep(0.004, 0.016, max(wo, ws));                        // 3.9 mm texel resolved?
              vRdAgg = vec3(g.x, 0.0, g.y) * ${f4(RD5.height * RD5.bump)} * fine;
              vRdVar = (1.0 - fine) * ${f4(0.03 * RD5.bump * RD5.bump)}; }   // faded slope variance → roughness 【估】
`;
}
export const rd5RoughGLSL = 'roughnessFactor = clamp(roughnessFactor + vRd5R, 0.3, 1.0);   // rd5: tile roughness deviation\n';
