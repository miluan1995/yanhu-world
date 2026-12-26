// 网上盐湖 · procedural weathering (旧感), realism pass 2 (user 2026-12-02 20:30). Own code, shaders only, no photo
// pixels. Every effect only scales the albedo (diffuseColor) and a little roughness, so lighting stays physical.
//   ageFacade   city blocks + 钟楼小区 13F: per-building colour shift, patchy/faded render, ground-splash grime,
//               roof-edge run-off streaks, drip streaks under window sills and AC units.
//   ageMasonry  GLB brick / stone / paving / render: grime from the baked AO (corners, under eaves), ground
//               stains, run-off streaks below the parapet, edge wear on the 城台 corners, dust in paving joints.
// Strengths are uniforms in AGE (tuned against the cmp/ photos with measure.py; ?age=0 turns everything off).
import * as THREE from 'three';
import { BAGE, BAGE3 } from './bldgkit.js';   // det-bldg-1 R3 (?bldg2=1&bage=1): kit pixels get the kit-aligned M5 weathering instead of steps 3 + 5
import { appendShaderKey } from './core/shader_key.js';

const Q = typeof location !== 'undefined' ? new URLSearchParams(location.search) : new URLSearchParams('');
const COLD_OPT = Q.get('coldopt') !== '0';
export const AGE = { k: Q.get('age') === '0' ? 0 : +(Q.get('age') || 1) };

const NOISE = /* glsl */`
float agH(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float agN(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(agH(i), agH(i + vec2(1, 0)), f.x), mix(agH(i + vec2(0, 1)), agH(i + vec2(1, 1)), f.x), f.y); }
float agF(vec2 p) { return agN(p) * 0.5 + agN(p * 2.03 + 7.1) * 0.3 + agN(p * 4.1 + 3.7) * 0.2; }
// vertical streaks: thin columns (x) that fade at random lengths (y)
float agStreak(vec2 p, float density) { float col = floor(p.x), h = agH(vec2(col, 7.3));
  float on = step(1.0 - density, h); float w = smoothstep(0.5, 0.15, abs(fract(p.x) - 0.5));
  return on * w * (0.55 + 0.45 * agN(vec2(col * 3.1, p.y * 0.7))); }
`;

function chain(mat, tag, fn) {
  mat.userData.hooks = [...(mat.userData.hooks || []), tag];
  const prev = mat.onBeforeCompile;
  mat.onBeforeCompile = (sh, r) => { prev.call(mat, sh, r); sh.uniforms.uAge = { value: AGE.k }; fn(sh); };
}
const worldVarying = (sh) => {
  if (!sh.vertexShader.includes('varying vec3 vAgW;')) {
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vAgW;')
      .replace('#include <project_vertex>', '#include <project_vertex>\nvAgW = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vAgW;');
  }
};

// city facade materials. Geometry carries attribute aAge = (metres per v, v at the roof line, building seed);
// uv = (bays, v) with v·aAge.x = metres above ground. grid = window cells per uv unit (city 1×1, 钟楼小区 2×13).
export function ageFacade(mat, grid = [1, 1], { zl = false } = {}) {
  chain(mat, 'ageF' + (zl ? 'z' : 'c'), (sh) => {
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 aAge; varying vec3 vAge;')
      .replace('#include <uv_vertex>', '#include <uv_vertex>\nvAge = aAge;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vAge; uniform float uAge;\n' + NOISE)
      .replace('#include <map_fragment>', `#include <map_fragment>
      {
        vec2 uv = vMapUv; float seed = vAge.z;
        float hM = uv.y * vAge.x, topM = (vAge.y - uv.y) * vAge.x;          // metres above ground / below roof line
        vec2 m = vec2(uv.x * ${(zl ? 6.8 : 3.4).toFixed(1)}, hM);          // metres along wall, height
        float k = uAge;
        // 1 per-building colour/albedo shift (render repainted at different times)
        float hb = agH(vec2(seed, 1.7)), hc = agH(vec2(seed, 9.1));
        vec3 col = diffuseColor.rgb * mix(0.86, 1.07, hb) * mix(vec3(1.05, 1.0, 0.92), vec3(0.95, 0.99, 1.04), hc);
        // 2 patchy / faded render: blotches at ~1.5 m and ~6 m, washing toward a dusty grey-beige
        float p = agF(m / 1.6 + seed * 13.0) * 0.6 + agF(m / 6.0 + seed * 3.0) * 0.4;
        vec3 dusty = vec3(dot(col, vec3(0.33))) * vec3(1.04, 1.0, 0.93);
        col = mix(col, dusty * mix(0.9, 1.06, p), ${zl ? '0.55' : '0.35'} * smoothstep(0.35, 0.75, p) * k);
        col *= mix(1.0, mix(0.9, 1.05, p), k);
        // 3 ground splash / dust + granite plinth base (0..0.95 m) + contact AO so buildings sit firmly grounded
        float g = 1.0 - smoothstep(0.0, 1.0 + 0.8 * agN(m * vec2(1.3, 0.0) + seed), hM);
${BAGE ? `        #ifdef KIT_AG
        g *= 1.0 - gKitAg;   // R3: the kit draws its own base splash + saturated band (same integral)
        #endif
` : ''}        col *= mix(vec3(1.0), vec3(0.72, 0.68, 0.62), g * 0.8 * k);
        float plinth = 1.0 - smoothstep(0.78, 0.96, hM);
        float plinthGrain = 0.92 + 0.14 * agN(m * 3.8 + seed * 11.0);
        col = mix(col, vec3(0.32, 0.31, 0.29) * plinthGrain, plinth * 0.58 * k * step(0.01, hM));
        float baseAO = mix(0.62, 1.0, smoothstep(0.0, 1.15, hM));
        col *= mix(1.0, baseAO, k);
        // 4 run-off from the roof line / parapet + crisp coping darkening (0..0.55 m)
        float coping = (1.0 - smoothstep(0.0, 0.55, topM)) * step(0.0, topM);
        col *= 1.0 - 0.14 * coping * k;
        float rs = agStreak(vec2(m.x * 2.2 + seed * 31.0, m.y), 0.45) * (1.0 - smoothstep(0.0, 4.0 + 3.0 * agH(vec2(floor(m.x * 2.2), seed)), topM)) * step(0.0, topM);
        col *= 1.0 - 0.32 * rs * k;
        // 5 drips under window sills (and AC units, right of the window on ~45 % of 钟楼小区 bays)
        vec2 cg = uv * vec2(${grid[0].toFixed(1)}, ${grid[1].toFixed(1)}), cell = floor(cg), f = fract(cg);
        float hw = agH(cell + seed * 5.0);
        float below = 0.22 - f.y;                                           // floors below the sill line
        float inWin = smoothstep(0.2, 0.26, f.x) * smoothstep(0.8, 0.74, f.x);
        float dr = agStreak(vec2(f.x * 9.0 + hw * 50.0, f.y * 3.0), 0.5) * inWin * smoothstep(0.0, 0.02, below) * (1.0 - smoothstep(0.04, 0.2 + 0.25 * hw, below));
        ${zl ? "float ac = step(0.55, agH(cell + vec2(0.0, 1.0) + 3.3)) * smoothstep(0.76, 0.79, f.x) * smoothstep(0.92, 0.89, f.x) * smoothstep(0.5, 0.95, f.y) * agN(vec2(f.x * 60.0, f.y * 4.0)); dr = max(dr, ac * 0.8);  // drip from the AC unit of the floor above" : ''}
${BAGE ? `        #ifdef KIT_AG
        dr *= 1.0 - gKitAg;  // R3: grid [1,1] sill line 0.22 ≠ kit sill (0.27–0.31 / low 0.27) → kit draws sill-end streaks itself
        #endif
` : ''}        col *= 1.0 - 0.28 * dr * k * step(1.2, hM);
${BAGE3 ? `        #ifdef KIT_AG
        {   // det-bldg-1 R5 (&bage=3): old non-kit facades (atlas styles on the kit material, e.g. the white-tile school with the
            // terracotta band in streetk) — grime film, soft base band, run-off; R5c adds proportionate tile ageing from the atlas
            // geometry of each style (facades.js STYLES): grime in the tile joints, dirt / rust streaks under the window sills
            // (frame / grille anchors), a dirtier band. No white blobs. Joints + streaks box-filtered / → mean under ~1 px.
            // R5d: sill run-off 55 % of 24 cm columns, 1–3 m, −40 % (rust .70); band ×.76 (was .84) — the school read as clean in R5c.
          float ga = (1.0 - gKitAg) * step(0.35, agH(vec2(seed, 5.3)));
          float aA = ga * k * mix(0.6, 1.0, agH(vec2(seed, 6.7)));
          col *= 1.0 - 0.10 * ga * k;
          col *= mix(vec3(1.0), vec3(0.74, 0.71, 0.66), (1.0 - smoothstep(0.55, 1.35 + 0.2 * agN(vec2(m.x * 0.8, seed)), hM)) * 0.35 * ga * k);   // R5c .70 → .35, softer top (aging step 3 already dirties the base)
          col *= 1.0 - 0.22 * rs * ga * k;
          // per style: window frame x0, x1, sill (px of the 256 px tile, y from the floor top), tile joint period x; joint period y
          const vec4 AGW[13] = vec4[13](vec4(54., 202., 196., 0.), vec4(51., 195., 193., 8.), vec4(35., 221., 205., 32.), vec4(54., 190., 194., 12.),
            vec4(39., 217., 206., 0.), vec4(60., 196., 196., 0.), vec4(87., 169., 167., 0.), vec4(10., 246., 186., 0.), vec4(14., 242., 84., 0.),
            vec4(21., 235., 187., 16.), vec4(0., 256., 176., 24.), vec4(6., 250., 188., 0.), vec4(72., 184., 200., 64.));
          const float AGTH[13] = float[13](1., 8., 16., 6., 1., 1., 1., 1., 1., 8., 12., 1., 32.);
          int si = int(clamp(floor(vFac.x + 0.5), 0.0, 12.0));
          vec4 W = AGW[si]; float th = AGTH[si];
          bool shopRow = vFac.y > 0.5 && uv.y < 1.0 && si != 6 && si < 8;
          vec2 dU = fwidth(uv) + 1e-5, fq = fract(uv), cq = floor(uv);
          float wl = 1.0 - gFacGlass, lw = dot(col, vec3(0.2126, 0.7152, 0.0722));
          if (aA > 0.0 && !shopRow) {
            // a tile joints: soot / dust in the joints of pale tile (not the band, not the frames' shadow side), ±5 % per-tile tone
            if (W.w > 0.5) {
              float px = uv.x * 256.0 / W.w, py = -uv.y * 256.0 / th, pwx = dU.x * 256.0 / W.w, pwy = dU.y * 256.0 / th;
              float jx = kFP(px, -0.06, 0.06, pwx), jy = kFP(py, -0.07, 0.07, pwy), jt = jx + jy - jx * jy;
              float pale = smoothstep(0.30, 0.55, min(col.r, min(col.g, col.b)));
              float tf = 1.0 - smoothstep(0.35, 0.8, max(pwx, pwy));                         // per-tile tone → mean under ~1 px
              col *= (1.0 - 0.32 * jt * pale * wl * aA) * (1.0 + 0.10 * (agH(floor(vec2(px, py)) + seed) - 0.5) * tf * pale * wl * aA);
            }
            // b dirty band: terracotta / coloured spandrel desaturated + darker (dust sticks to it), dirt heavier along its top edge
            float red = smoothstep(0.10, 0.25, col.r - max(col.g, col.b));
            col = mix(col, mix(vec3(lw), col, 0.72) * 0.76, red * wl * aA);   // R5d band ~10 % darker (.84 → .76)
            // c run-off under each sill: this floor's sill and the floor above's; dirt (70 %) or rust (30 %, grille / AC bracket anchors)
            float bw = 3.4, xm = fq.x * bw, pxm = dU.x * bw, fh = max(vAge.x, 2.5);
            float ci = floor(xm / 0.24), xc = (ci + 0.5) * 0.24 + 0.08 * (agH(vec2(ci + cq.x * 13.0, seed + 2.0)) - 0.5);
            float inW = step(W.x / 256.0 * bw, xc) * step(xc, W.y / 256.0 * bw);
            for (int e = 0; e < 2; e++) {
              float cy = cq.y + float(e), hs = agH(vec2(ci + cq.x * 13.0, cy * 7.0 + seed));
              float dy = (1.0 - W.z / 256.0 + float(e) - fq.y) * fh;
              float sw = mix(0.025, 0.07, fract(hs * 7.31)), L = mix(1.0, 3.0, fract(hs * 3.17)) * mix(0.7, 1.0, aA);   // R5d 0.5–2.4 → 1–3 m
              float wd = sw * (1.0 + 0.8 * clamp(dy / L, 0.0, 1.0));
              float st = step(0.45, hs) * inW * (1.0 - smoothstep(0.35 * wd, wd, abs(xm - xc))) * smoothstep(0.0, 0.03, dy) * (1.0 - smoothstep(0.3 * L, L, dy))
                * (0.6 + 0.4 * agN(vec2(xm * 25.0, dy * 2.0)));
              st = mix(st, 0.05 * step(0.0, dy) * (1.0 - smoothstep(0.3, 3.0, dy)) * inW, smoothstep(0.6, 1.6, pxm / sw));   // R5d mean: 55 % columns, 1–3 m
              col *= fract(hs * 11.7) < 0.3 ? mix(vec3(1.0), vec3(0.86, 0.70, 0.52), st * 0.70 * wl * aA)
                                            : vec3(1.0 - 0.40 * st * wl * aA);   // R5d −30 → −40 %, rust .55 → .70
            }
          }
        }
        #endif
` : ''}        diffuseColor.rgb = col;
      }`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = min(1.0, roughnessFactor + 0.05 * uAge);');
  });
  if (COLD_OPT) appendShaderKey(mat, `ageF:${zl ? 'z' : 'c'}:${grid[0]}x${grid[1]}`, THREE.Material);
  return mat;
}

// GLB masonry/paving. o: { kind: 'brick'|'stone'|'paving'|'render'|'kerb', groundY, tower: {x,z,rot,half,batter,H} }
export function ageMasonry(mat, o = {}) {
  const kind = o.kind || 'stone', T = o.tower;
  const groundY = o.groundY ?? 0;
  if (COLD_OPT) {
    const kindCode = (kind === 'paving' || kind === 'kerb') ? 2.0 : (kind === 'brick' ? 1.0 : 0.0);
    chain(mat, 'ageM', (sh) => {
      worldVarying(sh);
      sh.uniforms.uTw = { value: T ? new THREE.Vector4(T.x, T.z, T.rot, T.half) : new THREE.Vector4() };
      sh.uniforms.uAgGroundY = { value: groundY };
      sh.uniforms.uAgeKind = { value: kindCode };
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uAge; uniform vec4 uTw; uniform float uAgGroundY; uniform float uAgeKind;\n' + NOISE)
        .replace('#include <map_fragment>', `#include <map_fragment>
      {
        float k = uAge; vec3 col = diffuseColor.rgb;
        float h = vAgW.y - uAgGroundY;
        vec2 hp = vAgW.xz;
        float isPave = step(1.5, uAgeKind);
        float isBrick = step(0.5, uAgeKind) * (1.0 - isPave);
        #ifdef USE_AOMAP
          float aoG = texture2D(aoMap, vAoMapUv).r;
          col *= mix(vec3(1.0), vec3(0.62, 0.6, 0.56), (1.0 - smoothstep(0.35, 0.95, aoG)) * mix(0.6, 0.35, isPave) * k);
        #endif
        if (isPave > 0.5) {
          #ifdef USE_MAP
            vec3 avgC = texture2D(map, vMapUv, 7.0).rgb;
            float lj = dot(diffuseColor.rgb, vec3(0.333)) / max(dot(avgC, vec3(0.333)), 1e-3);
            col = mix(col, avgC * vec3(1.02, 0.99, 0.94) * 0.92, (1.0 - smoothstep(0.55, 0.9, lj)) * 0.6 * k);
          #endif
          float bl = agF(hp / 3.0) * 0.6 + agF(hp / 11.0) * 0.4;
          col *= mix(1.0, mix(0.84, 1.04, bl), k);
          col = mix(col, vec3(dot(col, vec3(0.33))), 0.25 * k);
        } else {
          float g = 1.0 - smoothstep(0.0, mix(0.9, 1.6, isBrick) + 0.9 * agF(hp * 0.9 + vec2(h * 0.2)), h);
          col *= mix(vec3(1.0), vec3(0.7, 0.66, 0.6), g * mix(0.5, 0.75, isBrick) * k);
          if (isBrick > 0.5) {
            vec2 d = hp - uTw.xy; float c = cos(uTw.z), s = sin(uTw.z);
            vec2 lp = vec2(d.x * c - d.y * s, d.x * s + d.y * c);
            float half_ = uTw.w - 0.35 * h / 8.8;
            float along = abs(abs(lp.x) - half_) < abs(abs(lp.y) - half_) ? lp.y : lp.x;
            float topD = 8.8 - h;
            float rs = agStreak(vec2(along * 1.6, h), 0.5) * step(0.0, topD) * (1.0 - smoothstep(0.0, 2.5 + 3.5 * agH(vec2(floor(along * 1.6), 2.0)), topD));
            col *= 1.0 - 0.3 * rs * k;
            float corner = max(abs(abs(lp.x) - half_), abs(abs(lp.y) - half_));
            float wear = (1.0 - smoothstep(0.08, 0.35, corner)) * smoothstep(0.45, 0.7, agN(vec2(h * 3.0, corner * 9.0) + 4.0));
            col = mix(col, col * vec3(1.22, 1.2, 1.16), wear * 0.8 * k);
            col *= 1.0 - 0.14 * smoothstep(0.55, 0.8, agF(vec2(along / 3.5, h / 2.5) + 11.0)) * (1.0 - smoothstep(3.0, 8.0, h)) * k;
          }
        }
        diffuseColor.rgb = col;
      }`);
    });
    appendShaderKey(mat, 'ageM:u1', THREE.Material);
    return mat;
  }
  chain(mat, 'ageM' + kind, (sh) => {
    worldVarying(sh);
    sh.uniforms.uTw = { value: T ? new THREE.Vector4(T.x, T.z, T.rot, T.half) : new THREE.Vector4() };
    sh.uniforms.uAgGroundY = { value: groundY };
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uAge; uniform vec4 uTw; uniform float uAgGroundY;\n' + NOISE)
      .replace('#include <map_fragment>', `#include <map_fragment>
      {
        float k = uAge; vec3 col = diffuseColor.rgb;
        float h = vAgW.y - uAgGroundY;
        vec2 hp = vAgW.xz;
        #ifdef USE_AOMAP
          // grime collects where the baked AO says the surface is sheltered: corners, under eaves, behind rails
          float aoG = texture2D(aoMap, vAoMapUv).r;
          col *= mix(vec3(1.0), vec3(0.62, 0.6, 0.56), (1.0 - smoothstep(0.35, 0.95, aoG)) * ${kind === 'paving' ? '0.35' : '0.6'} * k);
        #endif
        ${kind === 'paving' || kind === 'kerb' ? `
          // dust in the joints: texels darker than the local average fill with pale dust; dirt blotches
          #ifdef USE_MAP
            vec3 avgC = texture2D(map, vMapUv, 7.0).rgb;
            float lj = dot(diffuseColor.rgb, vec3(0.333)) / max(dot(avgC, vec3(0.333)), 1e-3);
            col = mix(col, avgC * vec3(1.02, 0.99, 0.94) * 0.92, (1.0 - smoothstep(0.55, 0.9, lj)) * 0.6 * k);
          #endif
          float bl = agF(hp / 3.0) * 0.6 + agF(hp / 11.0) * 0.4;
          col *= mix(1.0, mix(0.84, 1.04, bl), k);
          col = mix(col, vec3(dot(col, vec3(0.33))), 0.25 * k);   // grey the brown out a little (pass-1 gap: paving too brown)
        ` : `
          // rising damp / splash stains near the ground, noisy top edge
          float g = 1.0 - smoothstep(0.0, ${kind === 'brick' ? '1.6' : '0.9'} + 0.9 * agF(hp * 0.9 + vec2(h * 0.2)), h);
          col *= mix(vec3(1.0), vec3(0.7, 0.66, 0.6), g * ${kind === 'brick' ? '0.75' : '0.5'} * k);
        `}
        ${kind === 'brick' ? `
          // 城台: run-off streaks under the parapet (top at 8.8 m + 1.6 m), edge wear on the four vertical corners
          vec2 d = hp - uTw.xy; float c = cos(uTw.z), s = sin(uTw.z);
          vec2 lp = vec2(d.x * c - d.y * s, d.x * s + d.y * c);              // tower-local (x, z)
          float half_ = uTw.w - 0.35 * h / 8.8;
          float along = abs(abs(lp.x) - half_) < abs(abs(lp.y) - half_) ? lp.y : lp.x;   // coordinate along this face
          float topD = 8.8 - h;
          float rs = agStreak(vec2(along * 1.6, h), 0.5) * step(0.0, topD) * (1.0 - smoothstep(0.0, 2.5 + 3.5 * agH(vec2(floor(along * 1.6), 2.0)), topD));
          col *= 1.0 - 0.3 * rs * k;
          float corner = max(abs(abs(lp.x) - half_), abs(abs(lp.y) - half_));
          float wear = (1.0 - smoothstep(0.08, 0.35, corner)) * smoothstep(0.45, 0.7, agN(vec2(h * 3.0, corner * 9.0) + 4.0));
          col = mix(col, col * vec3(1.22, 1.2, 1.16), wear * 0.8 * k);
          // big stain patches on the lower 城台 (soot / water), very low frequency
          col *= 1.0 - 0.14 * smoothstep(0.55, 0.8, agF(vec2(along / 3.5, h / 2.5) + 11.0)) * (1.0 - smoothstep(3.0, 8.0, h)) * k;
        ` : ''}
        diffuseColor.rgb = col;
      }`);
  });
  if (COLD_OPT) appendShaderKey(mat, 'ageM:' + kind, THREE.Material);
  return mat;
}
