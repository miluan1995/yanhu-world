// modules/parkveg.js — 8C 12 槽位写实公园/行道树/湿地植物群落模块（Three.js r187+）
// 默认玩家开启，门禁镜头 (?cam= / ?lookdev= / ?shot=) 自动隔离关闭，?pveg=0|1 可显式覆盖。
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { fetchJSONCached, loadGLBCached } from '../core/json_cache.js';

export const PARK_VEG_SLOTS = [
  { slot: 've.guohuai', file: 've_guohuai.glb', name: '国槐' },
  { slot: 've.baila', file: 've_baila.glb', name: '白蜡' },
  { slot: 've.fatong', file: 've_fatong.glb', name: '法桐' },
  { slot: 've.nvzhen_tree', file: 've_nvzhen_tree.glb', name: '大叶女贞' },
  { slot: 've.chuiliu', file: 've_chuiliu.glb', name: '垂柳' },
  { slot: 've.yinxing', file: 've_yinxing.glb', name: '银杏' },
  { slot: 've.xuesong', file: 've_xuesong.glb', name: '雪松' },
  { slot: 've.hongye_shinan', file: 've_hongye_shinan.glb', name: '红叶石楠' },
  { slot: 've.jinsen_nvzhen', file: 've_jinsen_nvzhen.glb', name: '金森女贞' },
  { slot: 've.maidong', file: 've_maidong.glb', name: '麦冬' },
  { slot: 've.luwei', file: 've_luwei.glb', name: '盐湖芦苇' },
  { slot: 've.jianpeng', file: 've_jianpeng.glb', name: '盐湖碱蓬' },
];

export const SLOT_GRADE = {
  've.guohuai': { tint: [1.05, 1.02, 0.95], trans: [0.95, 1.10, 0.50], fill: 0.78, herb: false },
  've.baila': { tint: [1.05, 1.02, 0.95], trans: [0.95, 1.12, 0.50], fill: 0.78, herb: false },
  've.fatong': { tint: [1.05, 1.02, 0.95], trans: [0.95, 1.10, 0.50], fill: 0.78, herb: false },
  've.yinxing': { tint: [1.08, 1.04, 0.92], trans: [1.05, 1.12, 0.45], fill: 0.80, herb: false },
  've.nvzhen_tree': { tint: [2.95, 2.45, 1.25], trans: [0.85, 1.05, 0.55], fill: 0.76, herb: false },
  've.xuesong': { tint: [1.05, 1.02, 0.96], trans: [0.80, 1.02, 0.60], fill: 0.75, herb: false },
  've.hongye_shinan': { tint: [2.35, 1.75, 1.15], trans: [1.15, 0.72, 0.42], fill: 0.76, herb: true },
  've.jinsen_nvzhen': { tint: [2.30, 2.00, 0.95], trans: [1.10, 1.08, 0.45], fill: 0.80, herb: true },
  've.maidong': { tint: [2.50, 2.15, 1.05], trans: [0.90, 1.08, 0.50], fill: 0.78, herb: true },
  've.chuiliu': { tint: [1.05, 1.02, 0.95], trans: [0.95, 1.12, 0.45], fill: 0.84, herb: false },
  've.luwei': { tint: [1.02, 1.00, 0.92], trans: [1.02, 1.08, 0.52], fill: 0.82, herb: true },
  've.jianpeng': { tint: [1.08, 1.00, 0.90], trans: [1.08, 0.85, 0.50], fill: 0.78, herb: true },
};

/**
 * 椭球径向法线混合（统一偏向上半球，防止下半树冠/垂柳/芦苇基部法线朝下变黑）
 * + 3 通道树冠属性编码 (R=风摆强度, G=叶抖相位权重, B=树冠内部AO)。
 * 刻意写入自定义属性 aCrownAttr，不占用 color 属性，避免与 MeshStandardMaterial 顶点色冲突。
 */
export function encodeCrownAttributes(geo, crownCenterY, crownRadius, blendNormal = 0.84, { isHerb = false } = {}) {
  const pos = geo.attributes.position;
  if (!pos) return geo;
  if (!geo.attributes.normal) geo.computeVertexNormals();
  const nrm = geo.attributes.normal;
  const count = pos.count;
  const attr = new Float32Array(count * 3);
  const v = new THREE.Vector3();
  const n = new THREE.Vector3();
  const rn = new THREE.Vector3();
  const safeH = Math.max(0.5, crownCenterY + crownRadius);
  const safeR = Math.max(0.2, crownRadius);

  let minY = Infinity;
  let maxY = -Infinity;
  for (let i = 0; i < count; i++) {
    const py = pos.getY(i);
    if (py < minY) minY = py;
    if (py > maxY) maxY = py;
  }
  const spanY = Math.max(0.25, maxY - minY);

  for (let i = 0; i < count; i++) {
    v.fromBufferAttribute(pos, i);
    const hFrac = THREE.MathUtils.clamp((v.y - minY) / spanY, 0, 1);
    const horizDist = Math.hypot(v.x, v.z);
    if (isHerb) {
      rn.set(v.x * 0.65, safeR * 0.85 + Math.max(0, v.y - minY) * 0.35, v.z * 0.65);
    } else {
      rn.set(v.x, (v.y - crownCenterY) * 0.60 + safeR * 0.58, v.z);
    }
    const dist = rn.length();
    if (dist > 1e-4) rn.divideScalar(dist);
    else rn.set(0, 1, 0);
    if (!isHerb && rn.y < 0.12) {
      rn.y = 0.12;
      rn.normalize();
    }

    if (nrm) {
      n.fromBufferAttribute(nrm, i).lerp(rn, blendNormal).normalize();
      if (!isHerb && n.y < 0.08) {
        n.y = 0.08;
        n.normalize();
      }
      nrm.setXYZ(i, n.x, n.y, n.z);
    }
    const radialDist = Math.hypot(v.x, (v.y - crownCenterY) * 0.8, v.z);
    const bend = THREE.MathUtils.clamp(v.y / safeH, 0, 1);
    const flutter = THREE.MathUtils.clamp(Math.max(horizDist, radialDist) / safeR, 0, 1);
    const ao = THREE.MathUtils.clamp(0.56 + 0.44 * (flutter * 0.65 + hFrac * 0.35), 0.56, 1.0);
    attr[i * 3] = bend;
    attr[i * 3 + 1] = flutter;
    attr[i * 3 + 2] = ao;
  }
  geo.setAttribute('aCrownAttr', new THREE.BufferAttribute(attr, 3));
  if (nrm) nrm.needsUpdate = true;
  return geo;
}

/**
 * 创建带 2D 全局风场、线性空间树冠 AO、双面不翻转法线、天顶 IBL 补光与线性 HDR 背光透射的叶面 PBR 材质。
 * 所有着色调节均在线性空间、ToneMapping 之前完成，避免 sRGB 后乘压黑。
 */
export function createParkFoliageMaterial({
  map,
  normalMap = null,
  sunDir = new THREE.Vector3(0.4, 0.8, 0.3),
  windStrength = 0.14,
  translucencyScale = 0.28,
  translucencyColor = [0.95, 1.10, 0.50],
  albedoTint = [1, 1, 1],
  zenithFill = 0.80,
  aoFloor = 0.50,
} = {}) {
  const uniforms = {
    uTime: { value: 0 },
    uWindDir: { value: new THREE.Vector2(0.85, 0.52) },
    uWindStrength: { value: windStrength },
    uSunDir: { value: sunDir.clone().normalize() },
    uTranslucencyColor: { value: Array.isArray(translucencyColor) ? new THREE.Color(translucencyColor[0], translucencyColor[1], translucencyColor[2]) : translucencyColor.clone() },
    uTranslucencyScale: { value: translucencyScale },
    uAlbedoTint: { value: Array.isArray(albedoTint) ? new THREE.Vector3(albedoTint[0], albedoTint[1], albedoTint[2]) : albedoTint.clone() },
    uZenithFill: { value: zenithFill },
    uAoFloor: { value: aoFloor },
  };

  const mat = new THREE.MeshStandardMaterial({
    map: map || null,
    ...(normalMap ? { normalMap, normalScale: new THREE.Vector2(0.85, 0.85) } : {}),
    alphaTest: 0.44,
    alphaToCoverage: true,
    side: THREE.DoubleSide,
    roughness: 0.85,
    metalness: 0.0,
    vertexColors: false,
  });

  const progKey = normalMap ? 'parkveg-foliage-v3-nm' : 'parkveg-foliage-v3';
  mat.userData.foliageUniforms = uniforms;
  mat.userData.shared = true;
  mat.userData.hookKey = progKey;
  mat.customProgramCacheKey = () => progKey;
  const prevCompile = mat.onBeforeCompile;
  mat.onBeforeCompile = (shader, renderer) => {
    if (prevCompile) prevCompile.call(mat, shader, renderer);
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>
        attribute vec3 aCrownAttr;
        varying float vCanopyAO;
        uniform float uTime;
        uniform vec2 uWindDir;
        uniform float uWindStrength;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vCanopyAO = clamp(aCrownAttr.b, 0.30, 1.0);
        vec4 wp0 = modelMatrix * vec4(transformed, 1.0);
        #ifdef USE_INSTANCING
          wp0 = modelMatrix * instanceMatrix * vec4(transformed, 1.0);
        #endif
        float phase = dot(wp0.xz, uWindDir) * 0.22 + uTime * 1.45;
        float sway = sin(phase) * aCrownAttr.r * uWindStrength;
        float flut = sin(phase * 3.1 + dot(transformed.xyz, vec3(7.3))) * aCrownAttr.g * (uWindStrength * 0.22);
        transformed.x += (sway + flut) * uWindDir.x;
        transformed.z += (sway + flut) * uWindDir.y;`);

    const nrmBegin = THREE.ShaderChunk.normal_fragment_begin.replace(
      'normal *= faceDirection;',
      '/* parkveg: keep bent crown normal on both faces */',
    );
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
        varying float vCanopyAO;
        uniform vec3 uAlbedoTint;
        uniform vec3 uTranslucencyColor;
        uniform float uTranslucencyScale;
        uniform float uZenithFill;
        uniform float uAoFloor;`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        diffuseColor.rgb *= uAlbedoTint * mix(uAoFloor, 1.0, vCanopyAO);`)
      .replace('#include <normal_fragment_begin>', nrmBegin)
      .replace('#include <lights_fragment_maps>', `#include <lights_fragment_maps>
        #if defined( USE_ENVMAP ) && defined( STANDARD )
          iblIrradiance += uZenithFill * getIBLIrradiance( normalize( ( viewMatrix * vec4( 0.0, 1.0, 0.0, 0.0 ) ).xyz ) );
        #endif`)
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
        #if NUM_DIR_LIGHTS > 0
        {
          vec3 Vv = normalize( vViewPosition );
          float bk = pow( max( dot( Vv, -directionalLights[ 0 ].direction ), 0.0 ), 3.0 ) * 0.7
                   + 0.3 * max( dot( -normal, directionalLights[ 0 ].direction ), 0.0 );
          reflectedLight.directDiffuse += uTranslucencyScale * bk * directionalLights[ 0 ].color * diffuseColor.rgb * uTranslucencyColor;
        }
        #endif
        reflectedLight.directSpecular *= 0.15;
        reflectedLight.indirectSpecular *= 0.15;`);
  };
  return mat;
}

function buildGltfCoverageTexture(cv, test = 0.44) {
  const W = cv.width, H = cv.height;
  const src = cv.getContext('2d').getImageData(0, 0, W, H).data;
  // glTF UVs in ve_luwei/ve_chuiliu/ve_jianpeng map canvas row 0 -> top (v=0) directly, so NO row flip
  let lv = new Float32Array(W * H * 4);
  for (let i = 0; i < W * H; i++) {
    const o = i * 4, a = src[o + 3] / 255;
    lv[o] = (src[o] / 255) * a;
    lv[o + 1] = (src[o + 1] / 255) * a;
    lv[o + 2] = (src[o + 2] / 255) * a;
    lv[o + 3] = a;
  }
  const cover = (d, k) => {
    let c = 0;
    for (let i = 3; i < d.length; i += 4) if (Math.min(1, d[i] * k) > test) c++;
    return c / (d.length / 4);
  };
  const c0 = cover(lv, 1);
  const mips = [];
  let w = W, h = H;
  const pack = (d, w2, h2, k) => {
    const u = new Uint8Array(w2 * h2 * 4);
    for (let i = 0; i < w2 * h2; i++) {
      const a = d[i * 4 + 3];
      const a2 = Math.min(1, a * k);
      for (let c = 0; c < 3; c++) {
        u[i * 4 + c] = a > 1e-4 ? Math.round(Math.min(1, d[i * 4 + c] / a) * 255) : 0;
      }
      u[i * 4 + 3] = Math.round(a2 * 255);
    }
    return { data: u, width: w2, height: h2 };
  };
  mips.push(pack(lv, w, h, 1));
  while (w > 1 || h > 1) {
    const w2 = Math.max(1, w >> 1), h2 = Math.max(1, h >> 1);
    const nx = new Float32Array(w2 * h2 * 4);
    for (let y = 0; y < h2; y++) {
      for (let x = 0; x < w2; x++) {
        for (let c = 0; c < 4; c++) {
          let s = 0, n = 0;
          for (let dy = 0; dy < 2; dy++) {
            for (let dx = 0; dx < 2; dx++) {
              const xx = Math.min(w - 1, x * 2 + dx);
              const yy = Math.min(h - 1, y * 2 + dy);
              s += lv[(yy * w + xx) * 4 + c];
              n++;
            }
          }
          nx[(y * w2 + x) * 4 + c] = s / n;
        }
      }
    }
    lv = nx; w = w2; h = h2;
    let lo = 0.25, hi = 8;
    for (let it = 0; it < 18; it++) {
      const m = (lo + hi) * 0.5;
      if (cover(lv, m) < c0) lo = m; else hi = m;
    }
    const k = Math.abs(cover(lv, lo) - c0) < Math.abs(cover(lv, hi) - c0) ? lo : hi;
    mips.push(pack(lv, w, h, w * h <= 4 ? 1 : k));
  }
  const t = new THREE.DataTexture(mips[0].data, W, H, THREE.RGBAFormat, THREE.UnsignedByteType);
  t.mipmaps = mips;
  t.generateMipmaps = false;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.magFilter = THREE.LinearFilter;
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  t.flipY = false;
  t.needsUpdate = true;
  return t;
}

function makeNormalCanvasTex(cn) {
  const t = new THREE.CanvasTexture(cn);
  t.colorSpace = THREE.NoColorSpace;
  t.flipY = false;
  t.anisotropy = 4;
  t.needsUpdate = true;
  return t;
}

function strokeNormQuad(gn, x0, y0, cx, cy, x1, y1, width, tx, ty) {
  const nl = Math.hypot(tx, ty, 1);
  const r = Math.round(((tx / nl) * 0.5 + 0.5) * 255);
  const g = Math.round(((-ty / nl) * 0.5 + 0.5) * 255);
  const b = Math.round(((1 / nl) * 0.5 + 0.5) * 255);
  gn.strokeStyle = `rgb(${r},${g},${b})`;
  gn.lineWidth = width;
  gn.beginPath();
  gn.moveTo(x0, y0);
  gn.quadraticCurveTo(cx, cy, x1, y1);
  gn.stroke();
}

function createBotanicalMaps(slot) {
  if (typeof document === 'undefined') return null;
  if (slot === 've.luwei') {
    const S = 512;
    const cv = document.createElement('canvas'); cv.width = cv.height = S;
    const g = cv.getContext('2d'); g.clearRect(0, 0, S, S);
    const cn = document.createElement('canvas'); cn.width = cn.height = S;
    const gn = cn.getContext('2d'); gn.fillStyle = 'rgb(128,128,255)'; gn.fillRect(0, 0, S, S);
    const rnd = mulberry(4109);
    const culms = [];
    for (let i = 0; i < 30; i++) {
      const bx = S * (0.08 + 0.84 * (i + 0.25 + rnd() * 0.5) / 30);
      const topY = S * (0.06 + rnd() * 0.30);
      const lean = (rnd() - 0.5) * S * 0.16;
      const midX = bx + lean * 0.35 + (rnd() - 0.5) * 14;
      const midY = S - (S - topY) * 0.52;
      const topX = bx + lean;
      culms.push({ bx, by: S - 1, mx: midX, my: midY, tx: topX, ty: topY, plume: topY < S * 0.28 && rnd() < 0.85 });
    }
    const qPt = (c, t) => {
      const mt = 1 - t;
      return [mt * mt * c.bx + 2 * mt * t * c.mx + t * t * c.tx, mt * mt * c.by + 2 * mt * t * c.my + t * t * c.ty];
    };
    g.lineCap = 'round'; gn.lineCap = 'round';
    // Curved culms
    for (const c of culms) {
      const grd = g.createLinearGradient(0, S, 0, c.ty);
      grd.addColorStop(0, 'rgb(52,72,28)');
      grd.addColorStop(0.45, 'rgb(86,114,40)');
      grd.addColorStop(1, 'rgb(122,146,54)');
      g.strokeStyle = grd;
      g.lineWidth = 3.6 + rnd() * 2.4;
      g.beginPath(); g.moveTo(c.bx, c.by); g.quadraticCurveTo(c.mx, c.my, c.tx, c.ty); g.stroke();
      strokeNormQuad(gn, c.bx, c.by, c.mx, c.my, c.tx, c.ty, 5.0, (rnd() - 0.5) * 0.6, (rnd() - 0.5) * 0.4);
    }
    // Long arching tapered lanceolate reed blades (plump multi-pixel ribbons for clean mip retention)
    for (let b = 0; b < 112; b++) {
      const c = culms[b % culms.length];
      const t0 = 0.12 + rnd() * 0.68;
      const [sx, sy] = qPt(c, t0);
      const dir = (b % 2 ? 1 : -1) * (0.7 + rnd() * 0.6);
      const len = S * (0.15 + rnd() * 0.19);
      const ex = sx + dir * len;
      const ey = sy - len * (0.14 + rnd() * 0.28) + len * 0.34;
      const cx = sx + dir * len * 0.52;
      const cy = sy - len * (0.34 + rnd() * 0.20);
      const mx = 0.25 * sx + 0.5 * cx + 0.25 * ex;
      const my = 0.25 * sy + 0.5 * cy + 0.25 * ey;
      const bw = 6.5 + rnd() * 3.8;
      const dx = ex - sx, dy = ey - sy, dl = Math.hypot(dx, dy) || 1;
      const px = (-dy / dl) * bw * 0.5, py = (dx / dl) * bw * 0.5;
      const gr = g.createLinearGradient(sx, sy, ex, ey);
      const tone = 0.88 + rnd() * 0.24;
      gr.addColorStop(0, `rgb(${Math.round(64 * tone)},${Math.round(92 * tone)},${Math.round(32 * tone)})`);
      gr.addColorStop(0.55, `rgb(${Math.round(104 * tone)},${Math.round(134 * tone)},${Math.round(46 * tone)})`);
      gr.addColorStop(1, `rgb(${Math.round(138 * tone)},${Math.round(162 * tone)},${Math.round(58 * tone)})`);
      g.fillStyle = gr;
      g.beginPath();
      g.moveTo(sx, sy);
      g.quadraticCurveTo(cx + px, cy + py, ex, ey);
      g.quadraticCurveTo(cx - px, cy - py, sx, sy);
      g.fill();
      strokeNormQuad(gn, sx, sy, mx, my, ex, ey, bw * 1.1, (rnd() - 0.5) * 1.1, (rnd() - 0.5) * 0.9);
    }
    // Feathery wheat-tan reed panicle plumes (芦花穗 — natural warm wheat-gold, not bleached white)
    for (const c of culms) {
      if (!c.plume) continue;
      const ph = S * (0.08 + rnd() * 0.055);
      const leanP = (rnd() - 0.45) * 18;
      g.strokeStyle = 'rgb(138,120,82)';
      g.lineWidth = 2.8;
      g.beginPath(); g.moveTo(c.tx, c.ty); g.quadraticCurveTo(c.tx + leanP * 0.4, c.ty - ph * 0.5, c.tx + leanP, c.ty - ph); g.stroke();
      for (let k = 0; k < 26; k++) {
        const u = k / 26;
        const ax = c.tx + leanP * u * 0.7;
        const ay = c.ty - ph * u;
        const spread = (rnd() - 0.5) * (24 * (1 - u * 0.55) + 8);
        const reach = (14 + rnd() * 20) * (1 - u * 0.35);
        const tx = ax + spread + leanP * 0.35;
        const ty = ay - reach * (0.55 + rnd() * 0.35);
        const lum = Math.round(166 + u * 26 + rnd() * 16);
        g.strokeStyle = `rgb(${Math.min(220, lum + 14)},${Math.min(205, lum - 4)},${Math.min(165, Math.round(lum * 0.68))})`;
        g.lineWidth = 2.4 + rnd() * 1.8;
        g.beginPath();
        g.moveTo(ax, ay);
        g.quadraticCurveTo(ax + spread * 0.45, ay - reach * 0.75, tx, ty);
        g.stroke();
        strokeNormQuad(gn, ax, ay, ax + spread * 0.45, ay - reach * 0.75, tx, ty, 3.0, (rnd() - 0.5) * 0.8, -0.35);
      }
    }
    return { map: buildGltfCoverageTexture(cv, 0.40), normalMap: makeNormalCanvasTex(cn) };
  }

  if (slot === 've.chuiliu') {
    const S = 512;
    const cv = document.createElement('canvas'); cv.width = cv.height = S;
    const g = cv.getContext('2d'); g.clearRect(0, 0, S, S);
    const cn = document.createElement('canvas'); cn.width = cn.height = S;
    const gn = cn.getContext('2d'); gn.fillStyle = 'rgb(128,128,255)'; gn.fillRect(0, 0, S, S);
    const rnd = mulberry(7317);
    const drawWillowLeaf = (x, y, ang, len, wid, col0, col1, tx, ty) => {
      g.save(); g.translate(x, y); g.rotate(ang);
      const gr = g.createLinearGradient(0, 0, len, 0);
      gr.addColorStop(0, col0); gr.addColorStop(1, col1);
      g.fillStyle = gr;
      g.beginPath();
      g.moveTo(0, 0);
      g.quadraticCurveTo(len * 0.42, -wid * 0.65, len, 0);
      g.quadraticCurveTo(len * 0.42, wid * 0.65, 0, 0);
      g.fill();
      g.restore();

      for (const [sd, d] of [[-1, 0.35], [1, -0.35]]) {
        const nx = tx + Math.cos(ang + 1.5708) * d;
        const ny = ty + Math.sin(ang + 1.5708) * d;
        const nl = Math.hypot(nx, ny, 1);
        gn.save(); gn.translate(x, y); gn.rotate(ang);
        gn.fillStyle = `rgb(${Math.round((nx / nl * 0.5 + 0.5) * 255)},${Math.round((-ny / nl * 0.5 + 0.5) * 255)},${Math.round((1 / nl * 0.5 + 0.5) * 255)})`;
        gn.beginPath(); gn.ellipse(len * 0.48, sd * wid * 0.25, len * 0.5, wid * 0.28, 0, 0, Math.PI * 2); gn.fill();
        gn.restore();
      }
    };
    // Lush cascading willow tendrils across 3 depth tiers + bold multi-pixel willow leaves (cov ~0.46)
    for (let dPass = 0; dPass < 3; dPass++) {
      const count = dPass === 0 ? 12 : 14;
      for (let t = 0; t < count; t++) {
        const bx = S * (0.05 + 0.90 * (t + 0.15 + rnd() * 0.7) / count);
        const by = S * (0.0 + rnd() * 0.10);
        const edgeFade = Math.abs(bx / S - 0.5) * 2;
        const drop = S * (0.58 + 0.38 * (1 - 0.30 * edgeFade) * (0.55 + 0.45 * rnd()));
        const sway = (rnd() - 0.5) * 32;
        const ex = bx + sway;
        const ey = Math.min(S - 4, by + drop);
        const mx = bx + sway * 0.42 + (rnd() - 0.5) * 18;
        const my = by + drop * 0.5;
        g.strokeStyle = dPass === 0 ? 'rgb(62,86,32)' : dPass === 1 ? 'rgb(88,118,42)' : 'rgb(112,144,50)';
        g.lineWidth = dPass === 0 ? 2.4 : 2.8;
        g.beginPath(); g.moveTo(bx, by); g.quadraticCurveTo(mx, my, ex, ey); g.stroke();
        const nLeaves = 26 + Math.floor(rnd() * 12);
        for (let k = 0; k < nLeaves; k++) {
          const u = 0.02 + 0.96 * k / Math.max(1, nLeaves - 1);
          const mt = 1 - u;
          const lx = mt * mt * bx + 2 * mt * u * mx + u * u * ex;
          const ly = mt * mt * by + 2 * mt * u * my + u * u * ey;
          const sd = k % 2 ? 1 : -1;
          const ang = Math.PI * 0.5 + sd * (0.35 + rnd() * 0.50);
          const len = (26 + rnd() * 18) * (0.88 + 0.22 * Math.sin(u * Math.PI));
          const wid = 10.5 + rnd() * 5.0;
          const bright = dPass === 0 ? 0.68 : dPass === 1 ? (0.88 + u * 0.12 + rnd() * 0.14) : (1.0 + u * 0.14 + rnd() * 0.16);
          const c0 = `rgb(${Math.round(82 * bright)},${Math.round(112 * bright)},${Math.round(36 * bright)})`;
          const c1 = `rgb(${Math.min(220, Math.round(138 * bright))},${Math.min(230, Math.round(166 * bright))},${Math.min(140, Math.round(54 * bright))})`;
          drawWillowLeaf(lx, ly, ang, len, wid, c0, c1, (rnd() - 0.5) * 1.1, (rnd() - 0.5) * 1.1);
        }
      }
    }
    return { map: buildGltfCoverageTexture(cv, 0.42), normalMap: makeNormalCanvasTex(cn) };
  }

  if (slot === 've.jianpeng') {
    const S = 256;
    const cv = document.createElement('canvas'); cv.width = cv.height = S;
    const g = cv.getContext('2d'); g.clearRect(0, 0, S, S);
    const cn = document.createElement('canvas'); cn.width = cn.height = S;
    const gn = cn.getContext('2d'); gn.fillStyle = 'rgb(128,128,255)'; gn.fillRect(0, 0, S, S);
    const rnd = mulberry(5519);
    g.lineCap = 'round'; gn.lineCap = 'round';
    for (let i = 0; i < 28; i++) {
      const cxBias = (i / 27) - 0.5;
      const x0 = S * (0.28 + 0.44 * (i / 27)) + (rnd() - 0.5) * 10;
      const h = S * (0.34 + 0.34 * rnd()) * (1 - 0.85 * cxBias * cxBias);
      const lean = cxBias * S * 0.42 + (rnd() - 0.5) * 26;
      const x1 = x0 + lean, y1 = S - h;
      const cpx = x0 + lean * 0.32, cpy = S - h * 0.6;
      g.strokeStyle = 'rgb(104,122,56)';
      g.lineWidth = 2.6 + rnd() * 1.0;
      g.beginPath(); g.moveTo(x0, S - 1); g.quadraticCurveTo(cpx, cpy, x1, y1); g.stroke();
      for (let k = 0; k < 12; k++) {
        const u = 0.16 + 0.84 * (k / 11);
        const mt = 1 - u;
        const px = mt * mt * x0 + 2 * mt * u * cpx + u * u * x1;
        const py = mt * mt * (S - 1) + 2 * mt * u * cpy + u * u * y1;
        const ang = -Math.PI * 0.5 + (k % 2 ? 1 : -1) * (0.45 + rnd() * 0.55) + cxBias * 0.6;
        const ll = 8 + rnd() * 9;
        const tipRed = Math.max(0, Math.min(1, (u - 0.35) * 1.55));
        const r = Math.round(92 + tipRed * 98 + rnd() * 14);
        const gr = Math.round(122 - tipRed * 44 + rnd() * 14);
        const b = Math.round(52 + tipRed * 12 + rnd() * 8);
        g.strokeStyle = `rgb(${Math.min(255, r)},${Math.min(255, gr)},${Math.min(255, b)})`;
        g.lineWidth = 3.2 + rnd() * 1.6;
        g.beginPath(); g.moveTo(px, py); g.lineTo(px + Math.cos(ang) * ll, py + Math.sin(ang) * ll); g.stroke();
        strokeNormQuad(gn, px, py, px + Math.cos(ang) * ll * 0.5, py + Math.sin(ang) * ll * 0.5, px + Math.cos(ang) * ll, py + Math.sin(ang) * ll, 4.0, (rnd() - 0.5) * 1.0, (rnd() - 0.5) * 1.0);
      }
    }
    return { map: buildGltfCoverageTexture(cv, 0.44), normalMap: makeNormalCanvasTex(cn) };
  }
  return null;
}

function normalizeCleanGeo(srcGeo, worldMat) {
  const nonIdx = srcGeo.index ? srcGeo.toNonIndexed() : srcGeo;
  const g = new THREE.BufferGeometry();
  for (const k of ['position', 'normal', 'uv']) {
    const at = nonIdx.attributes[k];
    if (!at) continue;
    const isz = at.itemSize;
    const arr = new Float32Array(at.count * isz);
    for (let i = 0; i < at.count; i++) {
      arr[i * isz] = at.getX(i);
      if (isz > 1) arr[i * isz + 1] = at.getY(i);
      if (isz > 2) arr[i * isz + 2] = at.getZ(i);
    }
    g.setAttribute(k, new THREE.BufferAttribute(arr, isz));
  }
  if (nonIdx !== srcGeo) nonIdx.dispose();
  if (worldMat) g.applyMatrix4(worldMat);
  if (!g.attributes.normal) g.computeVertexNormals();
  if (!g.attributes.uv) {
    const cnt = g.attributes.position.count;
    g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(cnt * 2), 2));
  }
  return g;
}

export async function loadParkVegPrototypes(base = './', { skip = null } = {}) {   // veg-integrate: skip = slots our procedural kit replaces (placeholder entry, glb not fetched)
  const cleanBase = base.endsWith('/') ? base : base + '/';
  const texLoader = new THREE.TextureLoader();
  const gltfLoader = new GLTFLoader();
  gltfLoader.setMeshoptDecoder(MeshoptDecoder);

  const [barkC, barkN] = await Promise.all([
    texLoader.loadAsync(cleanBase + 'tex/veg/bark_pbr_c.webp'),
    texLoader.loadAsync(cleanBase + 'tex/veg/bark_pbr_n.webp'),
  ]);
  barkC.colorSpace = THREE.SRGBColorSpace;
  barkC.wrapS = barkC.wrapT = THREE.RepeatWrapping;
  barkC.anisotropy = 4;
  barkN.colorSpace = THREE.NoColorSpace;
  barkN.wrapS = barkN.wrapT = THREE.RepeatWrapping;
  barkN.anisotropy = 4;

  const barkMat = new THREE.MeshStandardMaterial({
    map: barkC,
    normalMap: barkN,
    normalScale: new THREE.Vector2(0.75, 0.75),
    color: 0xcfc8bc,
    roughness: 0.88,
    metalness: 0.0,
    side: THREE.DoubleSide,
  });
  barkMat.userData.shared = true;

  const bySlot = new Map();
  const foliageMats = [];

  await Promise.all(PARK_VEG_SLOTS.map(async (spec) => {
    if (skip && skip.has(spec.slot)) { bySlot.set(spec.slot, { slot: spec.slot, name: spec.name, procedural: true, trunkGeo: null, trunkMat: null, crownGeo: null, leafMat: null }); return; }
    try {
      const gltf = await loadGLBCached(gltfLoader, cleanBase + 'models/veg/' + spec.file, { cache: false, retries: 2 });
      gltf.scene.updateMatrixWorld(true);
      const trunkParts = [];
      const foliageParts = [];
      let foliageMap = null;
      let foliageNormalMap = null;

      gltf.scene.traverse((o) => {
        if (!o.isMesh || !o.geometry?.attributes?.position) return;
        const m = Array.isArray(o.material) ? o.material[0] : o.material;
        const mName = m?.name || '';
        const cleaned = normalizeCleanGeo(o.geometry, o.matrixWorld);
        if (mName.startsWith('Bark')) {
          trunkParts.push(cleaned);
        } else {
          if (!foliageMap && m?.map) {
            foliageMap = m.map;
            foliageMap.colorSpace = THREE.SRGBColorSpace;
            foliageMap.anisotropy = 4;
            foliageMap.needsUpdate = true;
          }
          if (!foliageNormalMap && m?.normalMap) {
            foliageNormalMap = m.normalMap;
            foliageNormalMap.colorSpace = THREE.NoColorSpace;
            foliageNormalMap.anisotropy = 4;
            foliageNormalMap.needsUpdate = true;
          }
          foliageParts.push(cleaned);
        }
      });

      let trunkGeo = null;
      if (trunkParts.length) {
        trunkGeo = trunkParts.length === 1 ? trunkParts[0] : mergeGeometries(trunkParts);
        if (trunkParts.length > 1) trunkParts.forEach((g) => g.dispose());
        trunkGeo.computeBoundingBox();
        trunkGeo.computeBoundingSphere();
        trunkGeo.userData.shared = true;
      }

      let crownGeo = null;
      let leafMat = null;
      if (foliageParts.length) {
        const grade = SLOT_GRADE[spec.slot] || { tint: [1, 1, 1], trans: [0.95, 1.1, 0.5], fill: 0.9, herb: false };
        crownGeo = foliageParts.length === 1 ? foliageParts[0] : mergeGeometries(foliageParts);
        if (foliageParts.length > 1) foliageParts.forEach((g) => g.dispose());
        crownGeo.computeBoundingBox();
        const box = crownGeo.boundingBox;
        const center = new THREE.Vector3();
        const size = new THREE.Vector3();
        box.getCenter(center);
        box.getSize(size);
        const radius = Math.max(0.4, Math.max(size.x, size.y, size.z) * 0.55);
        encodeCrownAttributes(crownGeo, center.y, radius, 0.84, { isHerb: grade.herb });
        crownGeo.computeBoundingSphere();
        crownGeo.userData.shared = true;
        leafMat = createParkFoliageMaterial({
          map: foliageMap,
          normalMap: foliageNormalMap || null,
          albedoTint: grade.tint,
          translucencyColor: grade.trans,
          zenithFill: grade.fill,
          windStrength: grade.herb ? 0.08 : 0.14,
        });
        foliageMats.push(leafMat);
      }

      bySlot.set(spec.slot, {
        slot: spec.slot,
        name: spec.name,
        trunkGeo,
        trunkMat: trunkGeo ? barkMat : null,
        crownGeo,
        leafMat,
      });
    } catch (err) {
      console.warn('parkveg load failed:', spec.file, err?.message || err);
    }
  }));

  return {
    bySlot,
    foliageMats,
    barkMat,
    update(time, sunDir) {
      for (const m of foliageMats) {
        const u = m.userData?.foliageUniforms;
        if (!u) continue;
        u.uTime.value = time;
        if (sunDir) u.uSunDir.value.copy(sunDir).normalize();
      }
    },
  };
}

function buildRoadClearanceCheck(roads) {
  if (!Array.isArray(roads) || !roads.length) return () => false;
  const CELL = 80;
  const grid = new Map();
  const segs = [];
  for (const r of roads) {
    if (!r.p || r.p.length < 2) continue;
    const half = ((r.pw ?? r.w) || 8) * 0.5 + 1.8;
    const h2 = half * half;
    for (let i = 0; i + 1 < r.p.length; i++) {
      const [ax, az] = r.p[i], [bx, bz] = r.p[i + 1];
      const dx = bx - ax, dz = bz - az, l2 = dx * dx + dz * dz;
      if (l2 < 0.25) continue;
      const si = segs.length;
      segs.push([ax, az, dx, dz, l2, h2]);
      const minX = Math.floor((Math.min(ax, bx) - half) / CELL);
      const maxX = Math.floor((Math.max(ax, bx) + half) / CELL);
      const minZ = Math.floor((Math.min(az, bz) - half) / CELL);
      const maxZ = Math.floor((Math.max(az, bz) + half) / CELL);
      for (let gx = minX; gx <= maxX; gx++) {
        for (let gz = minZ; gz <= maxZ; gz++) {
          const k = gx + ',' + gz;
          let arr = grid.get(k);
          if (!arr) { arr = []; grid.set(k, arr); }
          arr.push(si);
        }
      }
    }
  }
  return (x, z) => {
    const arr = grid.get(Math.floor(x / CELL) + ',' + Math.floor(z / CELL));
    if (!arr) return false;
    for (let i = 0; i < arr.length; i++) {
      const s = segs[arr[i]];
      const t = Math.max(0, Math.min(1, ((x - s[0]) * s[2] + (z - s[1]) * s[3]) / s[4]));
      const px = s[0] + s[2] * t - x, pz = s[1] + s[3] * t - z;
      if (px * px + pz * pz < s[5]) return true;
    }
    return false;
  };
}

function mulberry(seed = 104729) {
  let s = seed >>> 0 || 1;
  return () => ((s = (s * 16807) % 2147483647) / 2147483647);
}

function minDistToPolyline(x, z, pts) {
  if (!Array.isArray(pts) || pts.length < 2) return Infinity;
  let bestSq = Infinity;
  for (let i = 0; i + 1 < pts.length; i++) {
    const [ax, az] = pts[i], [bx, bz] = pts[i + 1];
    const dx = bx - ax, dz = bz - az, l2 = dx * dx + dz * dz;
    if (l2 < 1e-6) continue;
    const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / l2));
    const rx = ax + dx * t - x, rz = az + dz * t - z;
    const d2 = rx * rx + rz * rz;
    if (d2 < bestSq) bestSq = d2;
  }
  return Math.sqrt(bestSq);
}

/**
 * Strict spatial exclusion check for Salt Lake wetland vegetation:
 * rejects points inside the r=58m circular viewing platform (+pad),
 * within the 50m causeway embankment deck (cwDeckHalf >= 25.8m),
 * or on the east rainbow dykeroad approach (dykeRoadPad >= 35m).
 */
export function isValidSaltlakeWetlandPoint(
  x,
  z,
  platform,
  causewayCl,
  dykeroadPts = null,
  { cwDeckHalf = 25.8, platPad = 8, dykeRoadPad = 35 } = {},
) {
  if (platform?.edge?.length >= 2) {
    const px = platform.edge[0], pz = platform.edge[1];
    const minR = (Number(platform.r) || 58) + platPad;
    if (Math.hypot(x - px, z - pz) < minR) return false;
  }
  if (minDistToPolyline(x, z, causewayCl) < cwDeckHalf) return false;
  if (dykeroadPts && minDistToPolyline(x, z, dykeroadPts) < dykeRoadPad) return false;
  return true;
}

export async function initParkBiome(scene, {
  prototypes,
  groundAt,
  heightAt,
  lighting,
  pvegAnchors = null,
  slEnabled = false,
  roads = null,
  base = './data/',
  slotBuilders = null,   // veg-integrate (?veg2): Map slot → async (root, pts) builder; returns false to fall back to the pv2 glb
} = {}) {
  if (!scene || !prototypes?.bySlot) return null;
  const root = new THREE.Group();
  root.name = 'parkveg-biome';
  scene.add(root);

  const sampleY = (x, z) => {
    if (typeof groundAt === 'function') {
      const gy = groundAt(x, z);
      if (Number.isFinite(gy)) return gy;
    }
    if (typeof heightAt === 'function') {
      const hy = heightAt(x, z);
      if (Number.isFinite(hy)) return hy;
    }
    return 0;
  };
  const onRoad = buildRoadClearanceCheck(roads);
  const rnd = mulberry(20261212);
  const buckets = new Map();
  const push = (slot, x, y, z, yaw, scale) => {
    if (!prototypes.bySlot.has(slot)) return;
    let arr = buckets.get(slot);
    if (!arr) { arr = []; buckets.set(slot, arr); }
    arr.push([x, y, z, yaw, scale]);
  };

  // 1) 钟楼广场既有行道树点位与陶盆升级
  if (pvegAnchors?.trees?.length) {
    pvegAnchors.trees.forEach((t, idx) => {
      const slot = idx % 3 === 0 ? 've.guohuai' : 've.fatong';
      const sc = (t.s || 1) * (slot === 've.fatong' ? 0.80 : 0.88);
      push(slot, t.x, sampleY(t.x, t.z), t.z, t.ry ?? rnd() * 6.283, sc);
    });
  }
  if (pvegAnchors?.planters?.length) {
    pvegAnchors.planters.forEach((p, idx) => {
      const slot = idx % 2 === 0 ? 've.hongye_shinan' : 've.jinsen_nvzhen';
      const gy = sampleY(p.x, p.z);
      push(slot, p.x, gy + 0.56, p.z, p.ry ?? rnd() * 6.283, (p.s || 1) * 0.98);
    });
  }

  // 2) 钟楼东南开阔绿地公园组团 (before_C2 相机 (8,32) 朝南偏东可视且零压路)
  const scatterCluster = (cx, cz, rx, rz, slotCounts, { checkRoad = true, minScale = 0.85, maxScale = 1.12 } = {}) => {
    for (const [slot, count] of slotCounts) {
      for (let i = 0; i < count; i++) {
        const a = rnd() * Math.PI * 2;
        const rad = Math.sqrt(rnd());
        const x = cx + Math.cos(a) * rx * rad;
        const z = cz + Math.sin(a) * rz * rad;
        if (checkRoad && onRoad(x, z)) continue;
        const gy = sampleY(x, z);
        const sc = minScale + rnd() * (maxScale - minScale);
        push(slot, x, gy, z, rnd() * 6.283, sc);
      }
    }
  };

  scatterCluster(56, 76, 13, 22, [
    ['ve.yinxing', 5],
    ['ve.xuesong', 3],
    ['ve.guohuai', 3],
    ['ve.nvzhen_tree', 3],
  ], { minScale: 0.78, maxScale: 1.02 });
  scatterCluster(55, 76, 13, 24, [
    ['ve.hongye_shinan', 12],
    ['ve.jinsen_nvzhen', 12],
    ['ve.maidong', 22],
  ], { minScale: 0.78, maxScale: 1.10 });

  // 3) 人民南路西侧南风/禹都公园大片开阔绿地 (Site E 相机左侧清晰可见)
  scatterCluster(625, -1555, 42, 72, [
    ['ve.xuesong', 11],
    ['ve.yinxing', 11],
    ['ve.guohuai', 9],
    ['ve.baila', 7],
    ['ve.chuiliu', 5],
    ['ve.nvzhen_tree', 7],
  ], { minScale: 0.84, maxScale: 1.14 });
  scatterCluster(630, -1550, 44, 76, [
    ['ve.hongye_shinan', 26],
    ['ve.jinsen_nvzhen', 26],
    ['ve.maidong', 40],
  ], { minScale: 0.82, maxScale: 1.15 });

  // 3b) 南风广场西侧公建周边与语香苑步道补绿 (?plazagreen=0 回退；复用 7/7 既有树池，0 额外 draw call)
  const wantPlazaGreen = !(typeof location !== 'undefined' && new URLSearchParams(location.search).get('plazagreen') === '0');
  if (wantPlazaGreen) {
    const inNanfengExcl = (x, z) => (
      (x >= 522 && x <= 635 && z >= -1496 && z <= -1428) ||   // B05534 暖石公建
      (x >= 534 && x <= 572 && z >= -1427 && z <= -1397) ||   // B05532 西配楼
      (x >= 590 && x <= 616 && z >= -1422 && z <= -1394) ||   // B05540 前配楼
      Math.hypot(x - 643.6, z + 1437.9) < 35.0                 // 南风雕塑广场圆盘与放射步道
    );
    const inYuxiangExcl = (x, z) => (
      Math.abs(x - 1859.0) < 28.5 && Math.abs(z + 3341.0) < 20.5 // v10c03 Bldg_029
    );
    const scatterSafe = (cx, cz, rx, rz, slotCounts, exclFn, opts = {}) => {
      const { minScale = 0.82, maxScale = 1.12 } = opts;
      for (const [slot, count] of slotCounts) {
        let placed = 0;
        for (let tries = 0; tries < count * 5 && placed < count; tries++) {
          const a = rnd() * Math.PI * 2;
          const rad = Math.sqrt(rnd());
          const x = cx + Math.cos(a) * rx * rad;
          const z = cz + Math.sin(a) * rz * rad;
          if (onRoad(x, z) || exclFn(x, z)) continue;
          const gy = sampleY(x, z);
          push(slot, x, gy, z, rnd() * 6.283, minScale + rnd() * (maxScale - minScale));
          placed++;
        }
      }
    };
    // 南风西配楼南侧草坪前景带
    scatterSafe(565, -1372, 42, 14, [
      ['ve.yinxing', 4], ['ve.baila', 4], ['ve.nvzhen_tree', 4], ['ve.guohuai', 3],
      ['ve.hongye_shinan', 12], ['ve.jinsen_nvzhen', 12], ['ve.maidong', 18],
    ], inNanfengExcl, { minScale: 0.78, maxScale: 1.04 });
    // 南风主公建西翼林带
    scatterSafe(508, -1440, 12, 42, [
      ['ve.baila', 4], ['ve.xuesong', 3], ['ve.nvzhen_tree', 4],
      ['ve.hongye_shinan', 10], ['ve.jinsen_nvzhen', 10],
    ], inNanfengExcl, { minScale: 0.84, maxScale: 1.10 });
    // 南风雕塑东侧衬景
    scatterSafe(700, -1425, 16, 26, [
      ['ve.yinxing', 3], ['ve.nvzhen_tree', 3],
      ['ve.hongye_shinan', 8], ['ve.jinsen_nvzhen', 8],
    ], inNanfengExcl, { minScale: 0.80, maxScale: 1.06 });
    // 语香苑 (v10c03) 东南步道补绿
    scatterSafe(1902, -3378, 14, 22, [
      ['ve.baila', 4], ['ve.nvzhen_tree', 4], ['ve.yinxing', 3],
      ['ve.hongye_shinan', 10], ['ve.jinsen_nvzhen', 10],
    ], inYuxiangExcl, { minScale: 0.82, maxScale: 1.08 });
    // 黄金水岸 (v10c00) 前景草坪走廊补绿
    const inHuangjinExcl = (x, z) => (
      (Math.abs(x - 2288.8) < 38.5 && Math.abs(z + 6064.5) < 31.0) || // Bldg_130
      (Math.abs(x - 2269.0) < 37.5 && Math.abs(z + 6101.8) < 29.5) || // Bldg_131
      (Math.abs(x - 2333.0) < 39.0 && Math.abs(z + 6148.0) < 29.5) || // Bldg_132
      (Math.abs(x - 2228.9) < 11.5 && Math.abs(z + 6151.4) < 11.0)    // Bldg_133
    );
    scatterSafe(2234, -6126, 20, 18, [
      ['ve.baila', 4], ['ve.yinxing', 4], ['ve.nvzhen_tree', 4], ['ve.guohuai', 3],
      ['ve.hongye_shinan', 12], ['ve.jinsen_nvzhen', 12],
    ], inHuangjinExcl, { minScale: 0.80, maxScale: 1.08 });
    // 五洲观澜 (v10c02) 中庭广场边缘补绿
    const inWuzhouExcl = (x, z) => (
      (Math.abs(x + 2275.1) < 19.0 && Math.abs(z + 5799.2) < 16.0) || // Bldg_031
      (Math.abs(x + 2283.3) < 19.5 && Math.abs(z + 5821.8) < 20.0) || // Bldg_034
      (Math.abs(x + 2216.2) < 22.0 && Math.abs(z + 5755.4) < 19.0) || // Bldg_045
      (Math.abs(x + 2174.7) < 10.0 && Math.abs(z + 5837.2) < 14.0)    // Bldg_047
    );
    scatterSafe(-2236, -5814, 18, 16, [
      ['ve.yinxing', 4], ['ve.baila', 4], ['ve.nvzhen_tree', 4],
      ['ve.hongye_shinan', 10], ['ve.jinsen_nvzhen', 10],
    ], inWuzhouExcl, { minScale: 0.80, maxScale: 1.06 });
    // 运城站（关公广场）对称花坛灌木与广场外侧树荫（复用既有共享树池，0 额外 draw call）
    const stnX = -546.5, stnZ = -1291.0, stnC = Math.cos(0.25), stnS = Math.sin(0.25);
    const stnW = (lx, lz) => [stnX + lx * stnC + lz * stnS, stnZ - lx * stnS + lz * stnC];
    const stnBaseY = sampleY(stnX, stnZ);
    for (const side of [-1, 1]) {
      const basePlanterY = stnBaseY + 1.08;
      [[-1.45, 0], [0, 0.25], [1.45, 0]].forEach(([ox, oz], k) => {
        const [wx, wz] = stnW(side * 11.5 + ox, 31.5 + oz);
        const slot = k % 2 === 0 ? 've.hongye_shinan' : 've.jinsen_nvzhen';
        push(slot, wx, basePlanterY, wz, rnd() * 6.283, 1.15 + (k === 1 ? 0.22 : 0.05));
        const [mx, mz] = stnW(side * 11.5 + ox, 31.5 - 0.55);
        push('ve.maidong', mx, basePlanterY - 0.02, mz, rnd() * 6.283, 1.05);
      });
      for (const [lx, slot, sc] of [[21.0, 've.guohuai', 0.94], [26.0, 've.yinxing', 1.02]]) {
        const [wx, wz] = stnW(side * lx, 39.5);
        if (!onRoad(wx, wz)) push(slot, wx, sampleY(wx, wz), wz, rnd() * 6.283, sc);
      }
    }
  }

  // 4) 盐湖生态生境：清空西侧天空之镜深水漂浮水草，只沿东侧 1:1.5 块石/植被护坡水岸线与远岸未淹没泥堤精准种植
  if (slEnabled) {
    const cleanDataBase = base.endsWith('/') ? base : base + '/';
    const [feats, cwData, bankData, dykesData] = await Promise.all([
      fetchJSONCached(cleanDataBase + 'saltlake/features.json', { allowNull: true }),
      fetchJSONCached(cleanDataBase + 'saltlake/causeway.json', { allowNull: true }),
      fetchJSONCached(cleanDataBase + 'saltlake/bank.json', { allowNull: true }),
      fetchJSONCached(cleanDataBase + 'saltlake/dykes.json', { allowNull: true }),
    ]);
    const platform = feats?.platform || { edge: [1983.98, 2542.27], r: 58.0, y: -41.0 };
    const cwCl = cwData?.cl || null;
    const cwY = cwData?.y || null;
    const dykeroadPts = feats?.dykeroad?.p || null;
    const wl = Number(cwData?.wl) || -44.25;
    const exclOpts = { cwDeckHalf: 25.8, platPad: 8, dykeRoadPad: 35 };

    // 生境 A：盐湖大道东侧护坡水岸线（紧抱护坡坡脚入水带成丛摇曳，垂柳立于东侧湖畔草坡外沿展现完整树干，绝不侵入路面或西侧镜面）
    if (Array.isArray(cwCl) && cwCl.length > 60) {
      const ndviArr = bankData?.ndvi || [];
      const willowExclOpts = { cwDeckHalf: 23.5, platPad: 10, dykeRoadPad: 35 };
      for (let i = 30; i < cwCl.length - 25; i++) {
        const ndvi = ndviArr[i] ?? 0.4;
        if (ndvi < 0.25) continue;
        const a = cwCl[i - 1], b = cwCl[i + 1];
        const L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
        // 东侧外法线（与 saltlake.js 中负 o 侧一致）
        const tx = (b[0] - a[0]) / L;
        const tz = (b[1] - a[1]) / L;
        const ex = tz;
        const ez = -tx;
        const baseY = Number(cwY?.[i] ?? cwData?.deck ?? -41.05);
        const hgt = Math.max(0.5, baseY + 0.35 - wl);
        const dToe = 25.0 + 1.5 * hgt;
        const slopeY = (d) => baseY + 0.35 - (d - 25.0) / 1.5;

        if ((buckets.get('ve.luwei')?.length || 0) < 168 && i % 3 === 0 && rnd() < 0.85) {
          const clumpN = 2 + Math.floor(rnd() * 3);
          for (let c = 0; c < clumpN && (buckets.get('ve.luwei')?.length || 0) < 168; c++) {
            const d = dToe + 0.05 + rnd() * 1.15;
            const along = (rnd() - 0.5) * 1.8;
            const x = cwCl[i][0] + ex * d + tx * along;
            const z = cwCl[i][1] + ez * d + tz * along;
            if (!onRoad(x, z) && isValidSaltlakeWetlandPoint(x, z, platform, cwCl, dykeroadPts, exclOpts)) {
              push('ve.luwei', x, wl - 0.34, z, rnd() * 6.283, 0.74 + rnd() * 0.52);
            }
          }
        }
        if ((buckets.get('ve.jianpeng')?.length || 0) < 96 && i % 3 === 1 && rnd() < 0.88) {
          const d = dToe - 1.85 + rnd() * 1.35;
          const x = cwCl[i][0] + ex * d, z = cwCl[i][1] + ez * d;
          if (!onRoad(x, z) && isValidSaltlakeWetlandPoint(x, z, platform, cwCl, dykeroadPts, exclOpts)) {
            push('ve.jianpeng', x, slopeY(d) - 0.04, z, rnd() * 6.283, 0.78 + rnd() * 0.42);
          }
        }
        if (ndvi >= 0.38 && (buckets.get('ve.maidong')?.length || 0) < 52 && i % 4 === 2 && rnd() < 0.82) {
          const d = 26.0 + rnd() * 1.8;
          const x = cwCl[i][0] + ex * d, z = cwCl[i][1] + ez * d;
          if (!onRoad(x, z) && isValidSaltlakeWetlandPoint(x, z, platform, cwCl, dykeroadPts, exclOpts)) {
            push('ve.maidong', x, slopeY(d) - 0.06, z, rnd() * 6.283, 0.84 + rnd() * 0.34);
          }
        }
        if (ndvi >= 0.35 && (buckets.get('ve.chuiliu')?.length || 0) < 12 && i % 14 === 0) {
          const d = 24.4 + rnd() * 0.5;
          const x = cwCl[i][0] + ex * d, z = cwCl[i][1] + ez * d;
          if (!onRoad(x, z) && isValidSaltlakeWetlandPoint(x, z, platform, cwCl, dykeroadPts, willowExclOpts)) {
            push('ve.chuiliu', x, baseY + 0.30, z, rnd() * 6.283, 0.62 + rnd() * 0.14);
          }
        }
      }
    }

    // 生境 B：远离堤路 >= 620 m 的未淹没盐田泥堤边缘碱蓬
    if (Array.isArray(dykesData?.d) && cwCl) {
      const dykeTop = (Number(dykesData.top) || -43.45) - 0.04;
      let dykeSuaeda = 0;
      for (const dItem of dykesData.d) {
        if (dykeSuaeda >= 30) break;
        const pts = dItem?.p || [];
        if (pts.length < 3) continue;
        if (!pts.every(([px, pz]) => minDistToPolyline(px, pz, cwCl) >= 620)) continue;
        const step = Math.max(1, Math.floor(pts.length / 4));
        for (let k = 0; k < pts.length && dykeSuaeda < 30; k += step) {
          const [x, z] = pts[k];
          if (!onRoad(x, z) && isValidSaltlakeWetlandPoint(x, z, platform, cwCl, dykeroadPts, exclOpts)) {
            push('ve.jianpeng', x, dykeTop, z, rnd() * 6.283, 0.80 + rnd() * 0.40);
            dykeSuaeda++;
          }
        }
      }
    }
  }

  const M = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const Yax = new THREE.Vector3(0, 1, 0);
  const pos = new THREE.Vector3();
  const scl = new THREE.Vector3();
  const col = new THREE.Color();
  const bySlotCounts = {};
  let totalInstances = 0;

  for (const [slotName, pts] of buckets.entries()) {
    const asset = prototypes.bySlot.get(slotName);
    if (!asset || !pts.length) continue;
    if (slotBuilders?.has(slotName)) {
      let ok = true;
      try { ok = (await slotBuilders.get(slotName)(root, pts)) !== false; } catch (e) { console.warn('veg2 slot failed:', slotName, e); ok = false; }
      if (ok) { bySlotCounts[slotName] = pts.length; totalInstances += pts.length; continue; }
      if (!asset.crownGeo) continue;
    }
    if (asset.trunkGeo && asset.trunkMat) {
      const imT = new THREE.InstancedMesh(asset.trunkGeo, asset.trunkMat, pts.length);
      imT.name = `pveg-${slotName}-trunk`;
      imT.castShadow = true;
      imT.receiveShadow = true;
      pts.forEach(([x, y, z, yaw, sc], idx) => {
        q.setFromAxisAngle(Yax, yaw);
        M.compose(pos.set(x, y, z), q, scl.set(sc, sc, sc));
        imT.setMatrixAt(idx, M);
      });
      imT.instanceMatrix.needsUpdate = true;
      imT.computeBoundingSphere();
      root.add(imT);
    }
    if (asset.crownGeo && asset.leafMat) {
      const imC = new THREE.InstancedMesh(asset.crownGeo, asset.leafMat, pts.length);
      imC.name = `pveg-${slotName}-crown`;
      imC.castShadow = true;
      imC.receiveShadow = true;
      imC.userData.noAO = true;
      pts.forEach(([x, y, z, yaw, sc], idx) => {
        q.setFromAxisAngle(Yax, yaw);
        M.compose(pos.set(x, y, z), q, scl.set(sc, sc, sc));
        imC.setMatrixAt(idx, M);
        imC.setColorAt(idx, col.setRGB(0.92 + rnd() * 0.18, 0.93 + rnd() * 0.16, 0.88 + rnd() * 0.18));
      });
      imC.instanceMatrix.needsUpdate = true;
      if (imC.instanceColor) imC.instanceColor.needsUpdate = true;
      imC.computeBoundingSphere();
      root.add(imC);
    }
    bySlotCounts[slotName] = pts.length;
    totalInstances += pts.length;
  }

  lighting?.register?.(root);
  const stats = {
    loadedSlots: prototypes.bySlot.size,
    bySlotCounts,
    totalInstances,
  };
  if (typeof window !== 'undefined') window.__parkVegStats = stats;
  return { root, stats };
}
