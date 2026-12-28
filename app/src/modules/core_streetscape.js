// modules/core_streetscape.js — 3D commercial streetscape for the downtown walking core
// (Zhonglou - Gujie - Gulou - Jiefang Rd - Hongqi St). ?cstreet=0 off.
// Pure MIT runtime module: 0 new binary files, 0 dynamic lights, <= 5 merged static draw calls.
// Reuses yanhu_shop_signs_200.json into a single 2048x1024 CanvasTexture atlas for authentic Yuncheng shopfronts.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { fetchJSONCached } from '../core/json_cache.js';

export const CORE_BOUNDS = { x0: -1020, x1: 2540, z0: -2740, z1: 220 };
export const CORE_EXCLUDE = [
  { id: 'zhonglou', x: 0, z: 0, r: 52 },
  { id: 'gulou', x: 320, z: -68, r: 36 },
];
export const COMMERCIAL_HUBS = [
  { id: 'zhonglou_gujie', x: 0, z: 0, r: 120 },
  { id: 'gulou', x: 320, z: -68, r: 110 },
  { id: 'jiefang_hongqi', x: 165, z: -398, r: 95 },
  { id: 'jiefang_hedong', x: -45, z: -905, r: 95 },
  { id: 'nanfeng_renmin', x: 817, z: -1201, r: 110 },
  { id: 'renmin_hongqi', x: 1011, z: -748, r: 95 },
  { id: 'zhongyin_hongqi', x: 1598, z: -985, r: 95 },
  { id: 'yudu_renmin', x: 615, z: -1705, r: 95 },
];
const CORE_ROAD_RE = /解放|红旗|盬街|鼓楼|河东|人民|禹都|中银|槐东|凤凰|潞村|工农/;
const CORE_ROAD_CLS = new Set(['primary', 'secondary', 'gujie', 'tertiary']);
const CORRIDOR_KEYS = ['gujie_antique', 'jiefang_commercial', 'hongqi_oldtown', 'community_ground'];
const AWNING_PALETTE = [0x2d333b, 0x7c2b26, 0x2a4f3f, 0x3b4859, 0x6e472b];

function hashInt(n) {
  let h = (n | 0) * 374761393;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0);
}

function classifyCoreCorridor(x, z, roadName = '') {
  if (/盬街/.test(roadName) || (Math.hypot(x, z) < 120 && z > -20) || Math.hypot(x - 320, z + 68) < 110) return 'gujie_antique';
  if (/红旗/.test(roadName) || Math.abs(z + 405) < 85) return 'hongqi_oldtown';
  if (/解放|河东|人民|禹都|中银|槐东|凤凰|潞村|工农/.test(roadName) || Math.abs(x - 95) < 120) return 'jiefang_commercial';
  return 'community_ground';
}

function signedArea2(poly) {
  let a = 0;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) a += poly[j][0] * poly[i][1] - poly[i][0] * poly[j][1];
  return a;
}

/** Pure frontage selector exported for Node unit tests. */
export function selectCoreShopFrontages({
  buildings = [],
  roads = [],
  hiddenIds = null,
  excludeZones = CORE_EXCLUDE,
  bounds = CORE_BOUNDS,
  maxBays = 2400,
} = {}) {
  const segs = [];
  for (const r of roads || []) {
    if (!r?.p || r.p.length < 2) continue;
    const isNamed = CORE_ROAD_RE.test(r.n || '');
    if (!isNamed && !CORE_ROAD_CLS.has(r.c)) continue;
    const hw = (r.pw ?? r.w ?? 10) * 0.5;
    for (let i = 1; i < r.p.length; i++) {
      const [ax, az] = r.p[i - 1], [bx, bz] = r.p[i];
      if (Math.max(ax, bx) < bounds.x0 - 40 || Math.min(ax, bx) > bounds.x1 + 40) continue;
      if (Math.max(az, bz) < bounds.z0 - 40 || Math.min(az, bz) > bounds.z1 + 40) continue;
      segs.push({ ax, az, bx, bz, hw, name: r.n || '' });
    }
  }
  if (!segs.length) return [];

  const bays = [];
  for (let bi = 0; bi < (buildings || []).length; bi++) {
    const b = buildings[bi];
    if (!b?.p || b.p.length < 3 || b.f === 'zl13' || (b.h || 0) < 4.5) continue;
    if (hiddenIds && ((b.id && hiddenIds.has(b.id)) || hiddenIds.has(bi))) continue;

    let cx = 0, cz = 0;
    for (const [x, z] of b.p) { cx += x; cz += z; }
    cx /= b.p.length; cz /= b.p.length;
    if (cx < bounds.x0 || cx > bounds.x1 || cz < bounds.z0 || cz > bounds.z1) continue;
    if (excludeZones.some(z => Math.hypot(cx - z.x, cz - z.z) < z.r)) continue;

    // Match main.js outward normal convention: CCW in (x, -z) means CW in (x, z)
    const p = b.p;
    const ccwXZ = signedArea2(p) < 0; // wait: in (x, z), CW has positive signedArea2? Use outward dot from centroid!
    void ccwXZ;
    for (let k = 0; k < p.length; k++) {
      const a = p[k], q = p[(k + 1) % p.length];
      const dx = q[0] - a[0], dz = q[1] - a[1];
      const len = Math.hypot(dx, dz);
      if (len < 4.6) continue;
      const mx = (a[0] + q[0]) * 0.5, mz = (a[1] + q[1]) * 0.5;
      // Candidate outward normal guaranteed to point away from building centroid
      let nx = dz / len, nz = -dx / len;
      if ((mx - cx) * nx + (mz - cz) * nz < 0) { nx = -nx; nz = -nz; }

      let best = null, bestD = 24.0;
      for (let s = 0; s < segs.length; s++) {
        const sg = segs[s];
        const sx = sg.bx - sg.ax, sz = sg.bz - sg.az, L2 = sx * sx + sz * sz;
        if (L2 < 1e-4) continue;
        let t = ((mx - sg.ax) * sx + (mz - sg.az) * sz) / L2;
        if (t < 0) t = 0; else if (t > 1) t = 1;
        const px = sg.ax + t * sx, pz = sg.az + t * sz;
        const d = Math.hypot(px - mx, pz - mz);
        if (d >= bestD || d < sg.hw + 1.2) continue;
        const dotOut = ((px - mx) * nx + (pz - mz) * nz) / (d || 1);
        if (dotOut > 0.35) { bestD = d; best = sg; }
      }
      if (!best) continue;

      const nBays = Math.max(1, Math.min(5, Math.floor((len - 0.6) / 5.0)));
      const bayW = Math.min(5.4, Math.max(4.2, (len - 0.6) / nBays));
      const tx = dx / len, tz = dz / len;
      const yaw = Math.atan2(nx, nz); // local +Z points along outward normal (nx, nz)
      const corridor = classifyCoreCorridor(mx, mz, best.name);
      const prio = Math.min(
        Math.hypot(mx, mz),
        Math.hypot(mx - 320, mz + 68),
        Math.hypot(mx - 165, mz + 398),
        Math.hypot(mx + 47, mz + 909),
        Math.hypot(mx - 1008, mz + 755),
        Math.hypot(mx - 808, mz + 1223),
        Math.hypot(mx - 715, mz + 1468),
        Math.hypot(mx - 615, mz + 1716),
        Math.hypot(mx + 238, mz + 1392),
        Math.hypot(mx + 340, mz + 1635),
        Math.hypot(mx - 1360, mz + 1440),
        Math.hypot(mx - 1598, mz + 985),
        Math.hypot(mx - 420, mz + 500),
        Math.hypot(mx - 260, mz + 1350),
        Math.hypot(mx - 860, mz + 1950),
        Math.hypot(mx - 1510, mz + 1200),
        Math.hypot(mx - 1260, mz + 1820),
        Math.hypot(mx + 120, mz + 280),
        Math.hypot(mx + 420, mz + 155),
        Math.hypot(mx + 180, mz + 850),
        Math.hypot(mx + 480, mz + 755),
        Math.hypot(mx - 2200, mz + 1244),
        Math.hypot(mx - 2006, mz + 1684),
        Math.hypot(mx - 1855, mz + 2038),
        Math.hypot(mx - 1696, mz + 2407),
        Math.hypot(mx + 200, mz + 580),
        Math.hypot(mx + 360, mz + 1080),
        Math.hypot(mx - 180, mz + 1535),
        Math.hypot(mx + 190, mz + 900)
      );
      for (let j = 0; j < nBays; j++) {
        const sOff = -((nBays - 1) * 0.5) * bayW + j * bayW;
        const bx = mx + tx * sOff;
        const bz = mz + tz * sOff;
        const h = hashInt(bi * 31 + k * 13 + j * 7);
        const nearHub = COMMERCIAL_HUBS.some((hb) => Math.hypot(bx - hb.x, bz - hb.z) <= hb.r);
        bays.push({
          x: bx, z: bz, y0: b.y ?? 0, bldgH: b.h,
          nx, nz, tx, tz, yaw,
          bayW, corridor, prio,
          signIdx: h % 16,
          awningColor: AWNING_PALETTE[h % AWNING_PALETTE.length],
          hasBlade: (b.h >= 7.5 && nearHub && ((bi + j) % 2 === 0))
            || ((b.h >= 8.5) && ((corridor === 'jiefang_commercial' || corridor === 'hongqi_oldtown') && ((bi + j) % 3 === 0))),
        });
      }
    }
  }
  bays.sort((a, b) => a.prio - b.prio);
  return bays.slice(0, maxBays);
}

function buildSignAtlas(signsJson) {
  const cols = 8, rows = 8, tw = 256, th = 128;
  const cv = document.createElement('canvas');
  cv.width = cols * tw; cv.height = rows * th;
  const g = cv.getContext('2d');

  const pools = {};
  for (const k of CORRIDOR_KEYS) pools[k] = [];
  for (const s of signsJson?.signs || []) {
    if (pools[s.street_type]) pools[s.street_type].push(s);
  }
  const fallback = [
    { main_text: '运城老字号', sub_text: '晋南风味 · 百年传承', bg_hex: '#7c2420', text_hex: '#f5d98e' },
    { main_text: '河东茶庄', sub_text: '名茶雅座 · 品茗休闲', bg_hex: '#2b241d', text_hex: '#e0c078' },
    { main_text: '关乡百货', sub_text: '精品服饰 · 生活馆', bg_hex: '#1f456e', text_hex: '#ffffff' },
    { main_text: '盐湖特产', sub_text: '红枣核桃 · 伴手礼', bg_hex: '#2b5944', text_hex: '#f3e5ab' },
  ];

  CORRIDOR_KEYS.forEach((ck, ci) => {
    const pool = pools[ck].length ? pools[ck] : fallback;
    for (let i = 0; i < 16; i++) {
      const slot = ci * 16 + i;
      const cx = (slot % cols) * tw;
      const cy = Math.floor(slot / cols) * th;
      const s = pool[i % pool.length];
      g.fillStyle = s.bg_hex || '#2e241d';
      g.fillRect(cx, cy, tw, th);
      g.strokeStyle = s.text_hex || '#e8c77b';
      g.lineWidth = 4;
      g.strokeRect(cx + 6, cy + 6, tw - 12, th - 12);
      g.fillStyle = s.text_hex || '#fff8e7';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      const title = String(s.main_text || '运城商铺').slice(0, 8);
      const fs = title.length <= 5 ? 38 : title.length <= 7 ? 32 : 26;
      g.font = `700 ${fs}px "Microsoft YaHei","PingFang SC",sans-serif`;
      g.fillText(title, cx + tw * 0.5, cy + th * 0.40, tw - 28);
      if (s.sub_text) {
        g.globalAlpha = 0.85;
        g.font = '500 18px "Microsoft YaHei","PingFang SC",sans-serif';
        g.fillText(String(s.sub_text).slice(0, 14), cx + tw * 0.5, cy + th * 0.74, tw - 28);
        g.globalAlpha = 1;
      }
    }
  });

  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  tex.needsUpdate = true;
  return { tex, cols, rows };
}

function makeTransform(bay, lx, ly, lz, rotX = 0, rotY = 0) {
  const m = new THREE.Matrix4();
  const c = Math.cos(bay.yaw), s = Math.sin(bay.yaw);
  const wx = bay.x + lx * c + lz * s;
  const wz = bay.z - lx * s + lz * c;
  const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(rotX, bay.yaw + rotY, 0, 'YXZ'));
  m.compose(new THREE.Vector3(wx, bay.groundY + ly, wz), q, new THREE.Vector3(1, 1, 1));
  return m;
}

function addColoredBox(bucket, w, h, d, hex, mat4) {
  const g = new THREE.BoxGeometry(w, h, d);
  g.applyMatrix4(mat4);
  const col = new THREE.Color(hex);
  const n = g.attributes.position.count;
  const cols = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { cols[i * 3] = col.r; cols[i * 3 + 1] = col.g; cols[i * 3 + 2] = col.b; }
  g.setAttribute('color', new THREE.BufferAttribute(cols, 3));
  bucket.push(g);
}

function addAtlasQuad(bucket, w, h, slot, cols, rows, mat4, rotateUV = false) {
  const g = new THREE.PlaneGeometry(w, h);
  const col = slot % cols;
  const row = Math.floor(slot / cols);
  // FlipY = true in CanvasTexture: row 0 sits at v = 1 - 1/rows .. 1
  const u0 = (col + 0.015) / cols, u1 = (col + 0.985) / cols;
  const v1 = 1 - (row + 0.025) / rows, v0 = 1 - (row + 0.975) / rows;
  const uv = g.attributes.uv;
  if (rotateUV) {
    uv.setXY(0, u0, v0); uv.setXY(1, u0, v1);
    uv.setXY(2, u1, v0); uv.setXY(3, u1, v1);
  } else {
    uv.setXY(0, u0, v1); uv.setXY(1, u1, v1);
    uv.setXY(2, u0, v0); uv.setXY(3, u1, v0);
  }
  uv.needsUpdate = true;
  g.applyMatrix4(mat4);
  bucket.push(g);
}

function buildShopInteriorTexture() {
  const cv = document.createElement('canvas');
  cv.width = 256; cv.height = 256;
  const g = cv.getContext('2d');
  // Deep warm retail interior gradient (ceiling glow -> dark mid shelves -> shadowed floor)
  const bg = g.createLinearGradient(0, 0, 0, 256);
  bg.addColorStop(0.0, '#ffe8b8');
  bg.addColorStop(0.16, '#d9b27a');
  bg.addColorStop(0.45, '#6e5237');
  bg.addColorStop(0.75, '#3b2e22');
  bg.addColorStop(1.0, '#1f1914');
  g.fillStyle = bg;
  g.fillRect(0, 0, 256, 256);
  // Ceiling recessed light strips
  g.fillStyle = 'rgba(255, 248, 224, 0.85)';
  g.fillRect(28, 12, 68, 10);
  g.fillRect(160, 12, 68, 10);
  // Display shelves & merchandise silhouettes
  g.fillStyle = 'rgba(24, 18, 14, 0.55)';
  for (const sy of [88, 134, 180]) g.fillRect(18, sy, 220, 8);
  for (let x = 24; x < 228; x += 26) {
    const h = 22 + ((x * 17) % 18);
    g.fillStyle = ((x / 26) % 2 === 0) ? 'rgba(42, 30, 22, 0.72)' : 'rgba(130, 92, 56, 0.48)';
    g.fillRect(x, 88 - h, 16, h);
    g.fillRect(x + 4, 134 - h * 0.8, 14, h * 0.8);
  }
  // Soft counter at bottom
  g.fillStyle = 'rgba(30, 24, 20, 0.80)';
  g.fillRect(0, 206, 256, 50);
  // Subtle diagonal exterior glass reflection sheen
  g.fillStyle = 'rgba(195, 220, 240, 0.10)';
  g.beginPath(); g.moveTo(0, 256); g.lineTo(80, 0); g.lineTo(132, 0); g.lineTo(52, 256); g.closePath(); g.fill();
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

export async function initCoreStreetscape(scene, {
  buildings,
  roads,
  hiddenIds = null,
  heightAt = () => 0,
  groundAt = null,
  base = './data/',
  lighting = null,
} = {}) {
  if (typeof location !== 'undefined' && new URLSearchParams(location.search).get('cstreet') === '0') {
    return null;
  }
  const bays = selectCoreShopFrontages({ buildings, roads, hiddenIds });
  if (!bays.length) return null;

  const signsJson = await fetchJSONCached(base + 'yanhu_shop_signs_200.json', { allowNull: true });
  const { tex, cols, rows } = buildSignAtlas(signsJson);

  const sampleY = (x, z, fallback) => {
    const g = typeof groundAt === 'function' ? groundAt(x, z) : heightAt(x, z);
    return Number.isFinite(g) ? g : fallback;
  };

  const signG = [], frameG = [], awningG = [], glassG = [], bladeG = [];
  let bladeCount = 0;

  for (const bay of bays) {
    bay.groundY = sampleY(bay.x, bay.z, bay.y0);
    const ci = CORRIDOR_KEYS.indexOf(bay.corridor);
    const slot = (ci >= 0 ? ci : 0) * 16 + bay.signIdx;
    const sw = bay.bayW * 0.86;

    // 1. Backlit shop signboard quad + dark backing frame (facing outward along +Z)
    addAtlasQuad(signG, sw, 0.96, slot, cols, rows, makeTransform(bay, 0, 3.62, 0.34));
    addColoredBox(frameG, sw + 0.14, 1.08, 0.18, 0x26292e, makeTransform(bay, 0, 3.62, 0.24));

    // 2. 3D projecting sloped rain awning casting real shadows
    addColoredBox(awningG, bay.bayW * 0.92, 0.08, 1.08, bay.awningColor, makeTransform(bay, 0, 2.94, 0.56, 0.20, 0));

    // 3. Glazed shopfront window panel + dark mullions
    addColoredBox(glassG, bay.bayW * 0.80, 2.68, 0.08, 0x1a2026, makeTransform(bay, 0, 1.44, 0.08));
    addColoredBox(frameG, 0.10, 2.78, 0.14, 0x2c3036, makeTransform(bay, -bay.bayW * 0.40, 1.44, 0.12));
    addColoredBox(frameG, 0.10, 2.78, 0.14, 0x2c3036, makeTransform(bay, bay.bayW * 0.40, 1.44, 0.12));
    addColoredBox(frameG, 0.08, 2.78, 0.14, 0x2c3036, makeTransform(bay, 0, 1.44, 0.12));
    addColoredBox(frameG, bay.bayW * 0.84, 0.12, 0.16, 0x2c3036, makeTransform(bay, 0, 2.84, 0.12));

    // 4. Vertical projecting commercial blade sign (every ~3rd bay on Jiefang & Hongqi)
    if (bay.hasBlade) {
      bladeCount++;
      addColoredBox(frameG, 0.12, 0.10, 0.48, 0x22252a, makeTransform(bay, bay.bayW * 0.43, 6.2, 0.28));
      addColoredBox(frameG, 0.12, 0.10, 0.48, 0x22252a, makeTransform(bay, bay.bayW * 0.43, 4.9, 0.28));
      addColoredBox(frameG, 0.16, 2.05, 0.72, 0x282b30, makeTransform(bay, bay.bayW * 0.43, 5.55, 0.82));
      addAtlasQuad(bladeG, 0.68, 1.92, slot, cols, rows, makeTransform(bay, bay.bayW * 0.515, 5.55, 0.82, 0, Math.PI / 2), true);
      addAtlasQuad(bladeG, 0.68, 1.92, slot, cols, rows, makeTransform(bay, bay.bayW * 0.345, 5.55, 0.82, 0, -Math.PI / 2), true);
    }
  }

  const root = new THREE.Group();
  root.name = 'core_streetscape';

  const interiorTex = buildShopInteriorTexture();
  const signMat = new THREE.MeshStandardMaterial({
    map: tex,
    emissive: new THREE.Color(0xffffff),
    emissiveMap: tex,
    emissiveIntensity: 0.08,
    roughness: 0.42,
    metalness: 0.05,
  });
  const glassMat = new THREE.MeshStandardMaterial({
    color: 0xc2b8a8,
    map: interiorTex,
    emissive: new THREE.Color(0xffdba0),
    emissiveMap: interiorTex,
    emissiveIntensity: 0.0,
    roughness: 0.20,
    metalness: 0.30,
  });
  const frameMat = new THREE.MeshStandardMaterial({ color: 0xffffff, vertexColors: true, roughness: 0.68, metalness: 0.35 });
  const awningMat = new THREE.MeshStandardMaterial({ color: 0xffffff, vertexColors: true, roughness: 0.82, metalness: 0.08 });

  const addM = (list, mat, cast, name) => {
    if (!list.length) return;
    const g = mergeGeometries(list, false);
    list.forEach(x => x.dispose());
    const m = new THREE.Mesh(g, mat);
    m.name = name;
    m.castShadow = cast;
    m.receiveShadow = true;
    root.add(m);
  };

  addM(signG, signMat, false, 'core_shop_signs');
  addM(frameG, frameMat, true, 'core_shop_frames');
  addM(awningG, awningMat, true, 'core_shop_awnings');
  addM(glassG, glassMat, false, 'core_shop_glass');
  addM(bladeG, signMat, false, 'core_shop_blades');

  scene.add(root);
  lighting?.register?.(root);

  const stats = { bays: bays.length, blades: bladeCount };
  if (typeof window !== 'undefined') window.__coreStreetscape = stats;

  return {
    stats,
    update(night = 0) {
      const n = Math.max(0, Math.min(1, night));
      signMat.emissiveIntensity = 0.08 + n * 1.25;
      glassMat.emissiveIntensity = n * 0.92;
    },
  };
}
