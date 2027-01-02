// modules/viaducts.js — 全盐湖区 3D 立体高架桥、跨线立交、高铁高架、人行天桥与双层路面物理
// 数据来源：data/plan/interchanges.geojson → tools/city/build_viaducts.py → public/data/viaducts.json
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { addLampPool, updateLampPoolY } from './lightpool.js';

const CELL = 1600;
const LOAD_R = 2600;
const UNLOAD_R = 3600;
const HASH_CELL = 200;
const SHADOW_R = 1200;

export const BRIDGE_LABELS = {
  IC04: '学苑桥',
  IC05: '工农桥',
  IC06: '建北桥',
  IC07: '栖凤桥',
  IC08: '圣惠桥',
  IC11: '柳河东路跨线桥',
  IC12: '涑水桥',
  IC13: '飞雁桥',
  IC16: '机场出发高架',
  FB1: '天逸桥',
  FB2: '航天桥',
  FB3: '韩信桥',
};

const ANTI_THROW_ICS = new Set(['IC04', 'IC05', 'IC06', 'IC07', 'IC08', 'IC11']);

export const FLAT_CANAL_CULVERT_ICS = new Set(['WB07', 'WB08', 'WB09']);

// Skip artificially elevated 2.6 m flat canal culvert bridges (WB07 槐东路 / WB08 / WB09 中银南路)
// and their colliding approach ramps along 禹都东街 (Yaoxian Canal), where ground-level roads already
// span the flat intersections cleanly without concrete F-barrier walls blocking traffic.
export function isFlatCanalCulvertViaduct(item) {
  if (!item) return false;
  if (item.ic && FLAT_CANAL_CULVERT_ICS.has(item.ic)) return true;
  if (item.kind === 'approach' && Array.isArray(item.bb) && item.bb.length === 4) {
    const [x0, z0, x1, z1] = item.bb;
    const zmax = Number.isFinite(item.zmax)
      ? item.zmax
      : (Array.isArray(item.pts) ? Math.max(...item.pts.map((p) => p[2] || 0)) : 99);
    if (zmax <= 2.65 && x0 >= 1050 && x1 <= 1610 && z0 >= -2785 && z1 <= -2160) return true;
  }
  return false;
}

export const OUTER_FLAT_CULVERT_ICS = new Set(['WB06', 'WB14', 'WB15']);

const OUTER_FLAT_CULVERT_ZONES = [
  [605, -9030, 760, -8920],   // WB06 安邑西路
  [4795, -5795, 4945, -5705], // WB14 禹都东街 × 苏北线
  [3595, -5225, 3695, -5115], // WB15 禹都东街东段
];

// Skip outer artificially elevated 2.6 m flat canal culverts with T-bone crossing concrete walls
// (WB06 安邑西路, WB14 禹都东街×苏北线, WB15 禹都东街) where ground-level roads already cross cleanly.
export function isOuterFlatCulvertViaduct(item) {
  if (!item) return false;
  if (item.ic && OUTER_FLAT_CULVERT_ICS.has(item.ic)) return true;
  if ((item.kind === 'approach' || item.kind === 'foot') && Array.isArray(item.bb) && item.bb.length === 4) {
    const [x0, z0, x1, z1] = item.bb;
    const zmax = Number.isFinite(item.zmax)
      ? item.zmax
      : (Array.isArray(item.pts) ? Math.max(...item.pts.map((p) => p[2] || 0)) : 99);
    if (zmax <= 2.65) {
      for (const [zx0, zz0, zx1, zz1] of OUTER_FLAT_CULVERT_ZONES) {
        if (x0 >= zx0 && x1 <= zx1 && z0 >= zz0 && z1 <= zz1) return true;
      }
    }
  }
  return false;
}

export const FINAL_FLAT_CULVERT_ICS = new Set(['WB04', 'WB05', 'WB12']);

const FINAL_FLAT_CULVERT_ZONES = [
  [1425, -11755, 1545, -11690], // WB04 北渠路口
  [1650, -11225, 1750, -11120], // WB05 北渠路口
  [1510, -10660, 1570, -10535], // MO04 旁 2.6m 平渠盖板桥（保留绕城高速 6m 主跨）
  [7660, -9890, 7815, -9805],   // WB12 陶朱公街
];

// Skip final remaining 2.6 m flat canal culverts (WB04, WB05, WB12 陶朱公街, and MO04's low 2.6 m
// canal culvert w1182389641 while strictly preserving MO04's real 4.4-6.0 m 运城绕城高速 overpass).
export function isFinalFlatCulvertViaduct(item) {
  if (!item) return false;
  if (item.ic && FINAL_FLAT_CULVERT_ICS.has(item.ic)) return true;
  if (item.id === 'w1182389641' || item.way === 'w1182389641') return true;
  if (item.kind === 'approach' && Array.isArray(item.bb) && item.bb.length === 4) {
    const [x0, z0, x1, z1] = item.bb;
    const zmax = Number.isFinite(item.zmax)
      ? item.zmax
      : (Array.isArray(item.pts) ? Math.max(...item.pts.map((p) => p[2] || 0)) : 99);
    if (zmax <= 2.65) {
      for (const [zx0, zz0, zx1, zz1] of FINAL_FLAT_CULVERT_ZONES) {
        if (x0 >= zx0 && x1 <= zx1 && z0 >= zz0 && z1 <= zz1) return true;
      }
    }
  }
  return false;
}

export function computeClearanceSignLayout(my, isFoot) {
  if (isFoot) {
    return { plaqueY: my - 0.35, plaqueW: 3.4, plaqueH: 0.70 };
  }
  return {
    plaqueY: my + 0.38,
    plaqueW: 4.8,
    plaqueH: 1.05,
    clearanceY: my + 0.36,
    clearanceW: 2.6,
    clearanceH: 1.12,
    bracketY: my + 0.40,
    bracketH: 1.26,
  };
}

export function sampleViaductSurface(spans, x, z, refY, groundY) {
  if (!spans || !spans.length || !Number.isFinite(refY)) return null;
  let best = null;
  for (let s = 0; s < spans.length; s++) {
    const sp = spans[s];
    if (sp.kind === 'rail') continue;
    const halfW = sp.w * 0.5 + 0.5;
    const bb = sp.bb;
    if (bb && (x < bb[0] - halfW || x > bb[2] + halfW || z < bb[1] - halfW || z > bb[3] + halfW)) continue;
    const pts = sp.pts;
    const ys = sp._ys;
    for (let i = 0; i < pts.length - 1; i++) {
      const ax = pts[i][0], az = pts[i][1];
      const bx = pts[i + 1][0], bz = pts[i + 1][1];
      const minX = (ax < bx ? ax : bx) - halfW, maxX = (ax > bx ? ax : bx) + halfW;
      const minZ = (az < bz ? az : bz) - halfW, maxZ = (az > bz ? az : bz) + halfW;
      if (x < minX || x > maxX || z < minZ || z > maxZ) continue;
      const ex = bx - ax, ez = bz - az;
      const l2 = ex * ex + ez * ez;
      const t = l2 < 1e-6 ? 0 : Math.max(0, Math.min(1, ((x - ax) * ex + (z - az) * ez) / l2));
      const d = Math.hypot(x - (ax + ex * t), z - (az + ez * t));
      if (d <= halfW) {
        const y0 = ys ? ys[i] : (groundY + pts[i][2]);
        const y1 = ys ? ys[i + 1] : (groundY + pts[i + 1][2]);
        const y = y0 + (y1 - y0) * t;
        if (y >= groundY + 0.05 && y <= refY + 2.2) {
          if (best === null || y > best) best = y;
        }
      }
    }
  }
  return best;
}

function mkCanvasTex(w, h, drawFn, repeatX = 1, repeatY = 1) {
  const cv = document.createElement('canvas');
  cv.width = w; cv.height = h;
  const g = cv.getContext('2d');
  drawFn(g, w, h);
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(repeatX, repeatY);
  t.anisotropy = 4;
  return t;
}

function makeMaterials() {
  const makeAsphaltTex = (oneway = false) => mkCanvasTex(256, 256, (g, w, h) => {
    g.fillStyle = '#44484e';
    g.fillRect(0, 0, w, h);
    let seed = 137;
    for (let i = 0; i < 4200; i++) {
      seed = (seed * 16807) % 2147483647;
      const x = seed % w;
      seed = (seed * 16807) % 2147483647;
      const y = seed % h;
      const v = 56 + (seed % 28);
      g.fillStyle = `rgb(${v},${v + 1},${v + 3})`;
      g.fillRect(x, y, 2, 2);
    }
    g.fillStyle = '#d8dce0';
    g.fillRect(8, 0, 5, h);
    g.fillRect(w - 13, 0, 5, h);
    g.fillStyle = 'rgba(232, 234, 236, 0.72)';
    for (let y = 8; y < h; y += 64) g.fillRect(w * 0.5 - 2, y, 4, 28);
    // Crisp slightly weathered white directional lane arrows in left and right lanes (0 extra draw calls)
    g.fillStyle = 'rgba(235, 238, 240, 0.76)';
    const drawArrow = (cx, cy, dir) => {
      g.fillRect(cx - 3, cy - 12, 6, 30);
      g.beginPath();
      if (dir > 0) {
        g.moveTo(cx, cy - 30);
        g.lineTo(cx - 11, cy - 10);
        g.lineTo(cx + 11, cy - 10);
      } else {
        g.moveTo(cx, cy + 36);
        g.lineTo(cx - 11, cy + 16);
        g.lineTo(cx + 11, cy + 16);
      }
      g.closePath();
      g.fill();
    };
    drawArrow(68, 74, oneway ? 1 : -1);
    drawArrow(188, 182, 1);
  });
  const texAsphalt = makeAsphaltTex(false);
  const texAsphaltOneway = makeAsphaltTex(true);

  const texConcrete = mkCanvasTex(256, 256, (g, w, h) => {
    g.fillStyle = '#adb1b6';
    g.fillRect(0, 0, w, h);
    let seed = 521;
    for (let i = 0; i < 3200; i++) {
      seed = (seed * 16807) % 2147483647;
      const x = seed % w;
      seed = (seed * 16807) % 2147483647;
      const y = seed % h;
      const v = 154 + (seed % 32);
      g.fillStyle = `rgb(${v},${v + 2},${v + 4})`;
      g.fillRect(x, y, 2, 2);
    }
    g.fillStyle = 'rgba(70, 75, 82, 0.14)';
    g.fillRect(0, 0, w, 3);
    g.fillRect(0, h / 2, w, 2);
    g.fillRect(0, 0, 2, h);
    g.fillRect(w / 2, 0, 2, h);
  });

  const texBarrier = mkCanvasTex(128, 128, (g, w, h) => {
    g.fillStyle = '#c9ccd0';
    g.fillRect(0, 0, w, h);
    g.fillStyle = 'rgba(65, 70, 76, 0.12)';
    g.fillRect(0, h - 10, w, 10);
    g.fillStyle = '#d9b44a';
    for (let y = 12; y < h; y += 44) g.fillRect(w * 0.44, y, 6, 12);
  });

  const texRail = mkCanvasTex(256, 256, (g, w, h) => {
    g.fillStyle = '#6c7075';
    g.fillRect(0, 0, w, h);
    let seed = 919;
    for (let i = 0; i < 3600; i++) {
      seed = (seed * 16807) % 2147483647;
      const x = seed % w;
      seed = (seed * 16807) % 2147483647;
      const y = seed % h;
      const v = 86 + (seed % 46);
      g.fillStyle = `rgb(${v},${v},${v - 2})`;
      g.fillRect(x, y, 2, 2);
    }
    g.fillStyle = '#9aa0a6';
    for (let y = 4; y < h; y += 22) g.fillRect(14, y, w - 28, 9);
  });

  const texFoot = mkCanvasTex(128, 128, (g, w, h) => {
    g.fillStyle = '#b4b8be';
    g.fillRect(0, 0, w, h);
    g.strokeStyle = 'rgba(70, 74, 80, 0.25)';
    g.lineWidth = 2;
    for (let k = 0; k <= w; k += 32) {
      g.beginPath(); g.moveTo(k, 0); g.lineTo(k, h); g.stroke();
      g.beginPath(); g.moveTo(0, k); g.lineTo(w, k); g.stroke();
    }
  });

  // Modern frosted acoustic glass barrier (eliminates high-frequency diagonal moiré)
  const texNet = mkCanvasTex(256, 256, (g, w, h) => {
    g.clearRect(0, 0, w, h);
    g.fillStyle = 'rgba(168, 194, 212, 0.48)';
    g.fillRect(0, 0, w, h);
    // Subtle vertical frosted shading gradient
    const grad = g.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0.0, 'rgba(210, 226, 238, 0.28)');
    grad.addColorStop(0.5, 'rgba(148, 178, 200, 0.14)');
    grad.addColorStop(1.0, 'rgba(116, 138, 156, 0.26)');
    g.fillStyle = grad;
    g.fillRect(0, 0, w, h);
    // Thick extruded aluminum top/bottom capping rails & mid stiffener
    g.fillStyle = '#8e98a2';
    g.fillRect(0, 0, w, 18);
    g.fillRect(0, h - 18, w, 18);
    g.fillStyle = 'rgba(116, 128, 138, 0.72)';
    g.fillRect(0, Math.floor(h * 0.52), w, 10);
    // Soft vertical mullions every 128 px
    g.fillStyle = 'rgba(104, 114, 124, 0.65)';
    g.fillRect(0, 0, 6, h);
    g.fillRect(124, 0, 8, h);
    g.fillRect(w - 6, 0, 6, h);
  });

  const plaqueCache = new Map();
  const getBridgePlaqueMat = (label, isFoot) => {
    const key = (isFoot ? 'F:' : 'R:') + label;
    if (plaqueCache.has(key)) return plaqueCache.get(key);
    const cv = document.createElement('canvas');
    cv.width = 512; cv.height = 128;
    const g = cv.getContext('2d');
    g.fillStyle = isFoot ? '#1a5f7a' : '#0f4c9a';
    g.fillRect(0, 0, 512, 128);
    g.strokeStyle = '#f2f5f8';
    g.lineWidth = 6;
    g.strokeRect(8, 8, 496, 112);
    g.fillStyle = '#ffffff';
    g.font = 'bold 54px "Microsoft YaHei", "SimHei", sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(label, 256, 66);
    const tex = new THREE.CanvasTexture(cv);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    const mat = new THREE.MeshStandardMaterial({ map: tex, emissiveMap: tex, emissive: 0xd8ecff, emissiveIntensity: 0.06, roughness: 0.55, metalness: 0.08 });
    plaqueCache.set(key, mat);
    return mat;
  };

  const cvClr = document.createElement('canvas');
  cvClr.width = 256; cvClr.height = 128;
  {
    const g = cvClr.getContext('2d');
    g.fillStyle = '#e5b822';
    g.fillRect(0, 0, 256, 128);
    g.fillStyle = '#1f2226';
    for (let x = -128; x < 384; x += 28) {
      g.beginPath(); g.moveTo(x, 0); g.lineTo(x + 14, 0); g.lineTo(x - 10, 24); g.lineTo(x - 24, 24); g.closePath(); g.fill();
      g.beginPath(); g.moveTo(x, 104); g.lineTo(x + 14, 104); g.lineTo(x - 10, 128); g.lineTo(x - 24, 128); g.closePath(); g.fill();
    }
    g.fillStyle = '#ffffff';
    g.fillRect(18, 28, 220, 72);
    g.strokeStyle = '#c8232c';
    g.lineWidth = 5;
    g.strokeRect(20, 30, 216, 68);
    g.fillStyle = '#141619';
    g.font = 'bold 34px "Microsoft YaHei", "SimHei", sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText('限高 4.5m', 128, 65);
  }
  const texClr = new THREE.CanvasTexture(cvClr);
  texClr.colorSpace = THREE.SRGBColorSpace;
  texClr.anisotropy = 4;

  return {
    asphalt: Object.assign(new THREE.MeshStandardMaterial({ map: texAsphalt, roughness: 0.90, metalness: 0.04 }), { userData: { wetKind: 'asphalt' } }),
    asphaltOneway: Object.assign(new THREE.MeshStandardMaterial({ map: texAsphaltOneway, roughness: 0.90, metalness: 0.04 }), { userData: { wetKind: 'asphalt' } }),
    concrete: new THREE.MeshStandardMaterial({ map: texConcrete, roughness: 0.88, metalness: 0.05 }),
    barrier: new THREE.MeshStandardMaterial({ map: texBarrier, roughness: 0.84, metalness: 0.05 }),
    railBed: new THREE.MeshStandardMaterial({ map: texRail, roughness: 0.92, metalness: 0.06 }),
    steel: new THREE.MeshStandardMaterial({ color: 0x565d66, roughness: 0.42, metalness: 0.72 }),
    footDeck: new THREE.MeshStandardMaterial({ map: texFoot, roughness: 0.82, metalness: 0.06 }),
    footGlass: new THREE.MeshStandardMaterial({ color: 0x7c9cb6, transparent: true, opacity: 0.42, side: THREE.DoubleSide, roughness: 0.25, metalness: 0.15 }),
    net: new THREE.MeshStandardMaterial({ map: texNet, transparent: true, opacity: 0.86, depthWrite: false, side: THREE.DoubleSide, roughness: 0.32, metalness: 0.22 }),
    clearance: new THREE.MeshStandardMaterial({ map: texClr, emissiveMap: texClr, emissive: 0xffe6a6, emissiveIntensity: 0.08, roughness: 0.50, metalness: 0.08 }),
    getBridgePlaqueMat,
    plaqueMats: plaqueCache,
    lampPole: new THREE.MeshStandardMaterial({ color: 0x454b54, roughness: 0.55, metalness: 0.6 }),
    lampBulb: new THREE.MeshStandardMaterial({ color: 0xfff3d6, emissive: 0xffd792, emissiveIntensity: 0.35, roughness: 0.35 }),
  };
}

function makeAcc() {
  return { pos: [], nrm: [], uv: [], arc: 0 };
}

function pushTri(acc, ax, ay, az, bx, by, bz, cx, cy, cz, ua = 0, va = 0, ub = 1, vb = 0, uc = 1, vc = 1) {
  const abx = bx - ax, aby = by - ay, abz = bz - az;
  const acx = cx - ax, acy = cy - ay, acz = cz - az;
  let nx = aby * acz - abz * acy;
  let ny = abz * acx - abx * acz;
  let nz = abx * acy - aby * acx;
  const nl = Math.hypot(nx, ny, nz) || 1;
  nx /= nl; ny /= nl; nz /= nl;
  acc.pos.push(ax, ay, az, bx, by, bz, cx, cy, cz);
  acc.nrm.push(nx, ny, nz, nx, ny, nz, nx, ny, nz);
  acc.uv.push(ua, va, ub, vb, uc, vc);
}

function pushQuad(acc, a, b, c, d, u0 = 0, v0 = 0, u1 = 1, v1 = 1) {
  pushTri(acc, a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2], u0, v0, u1, v0, u1, v1);
  pushTri(acc, a[0], a[1], a[2], c[0], c[1], c[2], d[0], d[1], d[2], u0, v0, u1, v1, u0, v1);
}

function accToGeo(acc) {
  if (!acc.pos.length) return null;
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(acc.pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(acc.nrm, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(acc.uv, 2));
  return g;
}

function pushBox(acc, cx, cy, cz, yaw, sx, sy, sz) {
  const c = Math.cos(yaw), s = Math.sin(yaw);
  const hx = sx * 0.5, hy = sy * 0.5, hz = sz * 0.5;
  const pt = (lx, ly, lz) => [cx + lx * c + lz * s, cy + ly, cz - lx * s + lz * c];
  const p000 = pt(-hx, -hy, -hz), p100 = pt(hx, -hy, -hz), p110 = pt(hx, hy, -hz), p010 = pt(-hx, hy, -hz);
  const p001 = pt(-hx, -hy, hz), p101 = pt(hx, -hy, hz), p111 = pt(hx, hy, hz), p011 = pt(-hx, hy, hz);
  pushQuad(acc, p001, p101, p111, p011);
  pushQuad(acc, p100, p000, p010, p110);
  pushQuad(acc, p101, p100, p110, p111);
  pushQuad(acc, p000, p001, p011, p010);
  pushQuad(acc, p011, p111, p110, p010);
  pushQuad(acc, p000, p100, p101, p001);
}

function pushOctColumn(acc, cx, y0, y1, cz, r, sides = 8) {
  for (let i = 0; i < sides; i++) {
    const a0 = (i / sides) * Math.PI * 2;
    const a1 = ((i + 1) / sides) * Math.PI * 2;
    const x0 = cx + Math.cos(a0) * r, z0 = cz + Math.sin(a0) * r;
    const x1 = cx + Math.cos(a1) * r, z1 = cz + Math.sin(a1) * r;
    pushQuad(acc, [x0, y0, z0], [x1, y0, z1], [x1, y1, z1], [x0, y1, z0], i / sides, 0, (i + 1) / sides, (y1 - y0) * 0.25);
  }
}

function computeRightVectors(pts) {
  const n = pts.length;
  const right = new Array(n);
  for (let i = 0; i < n; i++) {
    let tx = 0, tz = 0;
    if (i > 0) {
      const dx = pts[i][0] - pts[i - 1][0], dz = pts[i][1] - pts[i - 1][1];
      const l = Math.hypot(dx, dz) || 1;
      tx += dx / l; tz += dz / l;
    }
    if (i < n - 1) {
      const dx = pts[i + 1][0] - pts[i][0], dz = pts[i + 1][1] - pts[i][1];
      const l = Math.hypot(dx, dz) || 1;
      tx += dx / l; tz += dz / l;
    }
    const tl = Math.hypot(tx, tz) || 1;
    tx /= tl; tz /= tl;
    // Right-hand cross with +Y up: (tz, -tx) points to right side of +tangent
    right[i] = [-tz, tx];
  }
  return right;
}

// Extrude a closed or open cross-section profile along polyline pts/ys.
// profile: array of [uOffsetFromCenter, dyOffset] ordered so successive pairs (p[k] -> p[k+1]) face outward in CCW.
function extrudeRibbon(acc, pts, ys, right, x0, x1, dy0, dy1, uScale = 0.12, vScale = 0.08, flip = false, uOffset = 0) {
  let s = 0;
  for (let i = 0; i < pts.length - 1; i++) {
    const ax = pts[i][0], az = pts[i][1], ay = ys[i];
    const bx = pts[i + 1][0], bz = pts[i + 1][1], by = ys[i + 1];
    const segL = Math.hypot(bx - ax, bz - az);
    const rx0 = right[i][0], rz0 = right[i][1];
    const rx1 = right[i + 1][0], rz1 = right[i + 1][1];
    const pA0 = [ax + rx0 * x0, ay + dy0, az + rz0 * x0];
    const pA1 = [ax + rx0 * x1, ay + dy1, az + rz0 * x1];
    const pB0 = [bx + rx1 * x0, by + dy0, bz + rz1 * x0];
    const pB1 = [bx + rx1 * x1, by + dy1, bz + rz1 * x1];
    const v0 = s * vScale, v1 = (s + segL) * vScale;
    const u0 = x0 * uScale + uOffset, u1 = x1 * uScale + uOffset;
    if (flip) pushQuad(acc, pA1, pA0, pB0, pB1, u1, v0, u0, v1);
    else pushQuad(acc, pA0, pA1, pB1, pB0, u0, v0, u1, v1);
    s += segL;
  }
}

function extrudeFBarrier(acc, pts, ys, right, cx, sign = 1, hTop = 1.05) {
  const xIn0 = cx - sign * 0.24;
  const xInKnee = cx - sign * 0.15;
  const xInTop = cx - sign * 0.08;
  const xOut = cx + sign * 0.18;
  const prof = sign > 0
    ? [
        [xIn0, 0], [xInKnee, 0.28], [xInTop, hTop], [xOut, hTop], [xOut, 0],
      ]
    : [
        [xOut, 0], [xOut, hTop], [xInTop, hTop], [xInKnee, 0.28], [xIn0, 0],
      ];
  let s = 0;
  for (let i = 0; i < pts.length - 1; i++) {
    const ax = pts[i][0], az = pts[i][1], ay = ys[i];
    const bx = pts[i + 1][0], bz = pts[i + 1][1], by = ys[i + 1];
    const segL = Math.hypot(bx - ax, bz - az);
    const rx0 = right[i][0], rz0 = right[i][1];
    const rx1 = right[i + 1][0], rz1 = right[i + 1][1];
    const v0 = s * 0.25, v1 = (s + segL) * 0.25;
    for (let k = 0; k < prof.length - 1; k++) {
      const [ox0, oy0] = prof[k], [ox1, oy1] = prof[k + 1];
      const a0 = [ax + rx0 * ox0, ay + oy0, az + rz0 * ox0];
      const a1 = [ax + rx0 * ox1, ay + oy1, az + rz0 * ox1];
      const b0 = [bx + rx1 * ox0, by + oy0, bz + rz1 * ox0];
      const b1 = [bx + rx1 * ox1, by + oy1, bz + rz1 * ox1];
      pushQuad(acc, a0, a1, b1, b0, 0.1 * k, v0, 0.1 * (k + 1), v1);
    }
    s += segL;
  }
}

function buildBoxGirder(acc, pts, ys, right, halfW, depth) {
  const webH = Math.min(halfW - 0.55, halfW * 0.84);
  const botH = halfW * 0.58;
  // Left wing bottom, left sloped web, soffit, right sloped web, right wing bottom, outer fascia
  extrudeRibbon(acc, pts, ys, right, -halfW, -webH, -0.24, -0.38, 0.1, 0.1, true);
  extrudeRibbon(acc, pts, ys, right, -webH, -botH, -0.38, -depth, 0.1, 0.1, true);
  extrudeRibbon(acc, pts, ys, right, -botH, botH, -depth, -depth, 0.1, 0.1, true);
  extrudeRibbon(acc, pts, ys, right, botH, webH, -depth, -0.38, 0.1, 0.1, true);
  extrudeRibbon(acc, pts, ys, right, webH, halfW, -0.38, -0.24, 0.1, 0.1, true);
  extrudeRibbon(acc, pts, ys, right, -halfW, -halfW, -0.24, 0.02, 0.1, 0.1, false);
  extrudeRibbon(acc, pts, ys, right, halfW, halfW, 0.02, -0.24, 0.1, 0.1, false);
  // Under-top shoulder (concrete base under asphalt)
  extrudeRibbon(acc, pts, ys, right, -halfW, halfW, 0.0, 0.0, 0.08, 0.08, false);
  // Closed trapezoidal concrete end diaphragms at start and end of span
  for (const [idx, isFront] of [[0, false], [pts.length - 1, true]]) {
    const px = pts[idx][0], py = ys[idx], pz = pts[idx][1];
    const rx = right[idx][0], rz = right[idx][1];
    const TL = [px - rx * halfW, py + 0.02, pz - rz * halfW];
    const TR = [px + rx * halfW, py + 0.02, pz + rz * halfW];
    const EL = [px - rx * halfW, py - 0.24, pz - rz * halfW];
    const ER = [px + rx * halfW, py - 0.24, pz + rz * halfW];
    const WL = [px - rx * webH, py - 0.38, pz - rz * webH];
    const WR = [px + rx * webH, py - 0.38, pz + rz * webH];
    const BL = [px - rx * botH, py - depth, pz - rz * botH];
    const BR = [px + rx * botH, py - depth, pz + rz * botH];
    if (isFront) {
      pushQuad(acc, TL, TR, WR, WL);
      pushQuad(acc, WL, WR, BR, BL);
      pushTri(acc, TL[0], TL[1], TL[2], WL[0], WL[1], WL[2], EL[0], EL[1], EL[2]);
      pushTri(acc, TR[0], TR[1], TR[2], ER[0], ER[1], ER[2], WR[0], WR[1], WR[2]);
    } else {
      pushQuad(acc, TR, TL, WL, WR);
      pushQuad(acc, WR, WL, BL, BR);
      pushTri(acc, TL[0], TL[1], TL[2], EL[0], EL[1], EL[2], WL[0], WL[1], WL[2]);
      pushTri(acc, TR[0], TR[1], TR[2], WR[0], WR[1], WR[2], ER[0], ER[1], ER[2]);
    }
  }
}

export async function init(scene, { base = './data/', lighting = null, camera = null, terrainOracle = null } = {}) {
  const cleanBase = base.endsWith('/') ? base : base + '/';
  let data = null;
  try {
    const resp = await fetch(cleanBase + 'viaducts.json');
    if (resp.ok) data = await resp.json();
  } catch (e) {
    console.warn('viaducts.json fetch failed:', e);
  }
  if (!data?.spans?.length) return null;

  const oracle = terrainOracle || (typeof window !== 'undefined' ? window.__yhTerrain : null);
  const mats = makeMaterials();
  const root = new THREE.Group();
  root.name = 'ViaductsRoot';
  scene.add(root);

  const sampleTerrainY = (x, z) => {
    const gy = oracle?.sampleBase ? oracle.sampleBase(x, z) : 0;
    return Number.isFinite(gy) ? gy : 0;
  };

  const spans = data.spans.filter((sp) => !isFlatCanalCulvertViaduct(sp));
  const piers = (data.piers || []).filter((p) => !isFlatCanalCulvertViaduct(p));
  const abutments = (data.abutments || []).filter((a) => !isFlatCanalCulvertViaduct(a));
  spans.splice(0, spans.length, ...spans.filter((sp) => !isOuterFlatCulvertViaduct(sp)));
  piers.splice(0, piers.length, ...piers.filter((p) => !isOuterFlatCulvertViaduct(p)));
  abutments.splice(0, abutments.length, ...abutments.filter((a) => !isOuterFlatCulvertViaduct(a)));
  spans.splice(0, spans.length, ...spans.filter((sp) => !isFinalFlatCulvertViaduct(sp)));
  piers.splice(0, piers.length, ...piers.filter((p) => !isFinalFlatCulvertViaduct(p)));
  abutments.splice(0, abutments.length, ...abutments.filter((a) => !isFinalFlatCulvertViaduct(a)));

  // Build spatial hash of spans for fast O(1) sampleDeck height physics
  const spanHash = new Map();
  for (const sp of spans) {
    const bb = sp.bb;
    const pad = sp.w * 0.5 + 1.0;
    const gx0 = Math.floor((bb[0] - pad) / HASH_CELL);
    const gx1 = Math.floor((bb[2] + pad) / HASH_CELL);
    const gz0 = Math.floor((bb[1] - pad) / HASH_CELL);
    const gz1 = Math.floor((bb[3] + pad) / HASH_CELL);
    for (let gx = gx0; gx <= gx1; gx++) {
      for (let gz = gz0; gz <= gz1; gz++) {
        const k = gx + ',' + gz;
        let list = spanHash.get(k);
        if (!list) { list = []; spanHash.set(k, list); }
        list.push(sp);
      }
    }
  }

  const refreshSpanYs = (sp) => {
    const ys = new Array(sp.pts.length);
    for (let i = 0; i < sp.pts.length; i++) {
      const [px, pz, pzrel] = sp.pts[i];
      ys[i] = sampleTerrainY(px, pz) + pzrel;
    }
    sp._ys = ys;
    return ys;
  };

  oracle?.registerDeck?.('viaducts', (x, z, refY, groundY) => {
    const k = Math.floor(x / HASH_CELL) + ',' + Math.floor(z / HASH_CELL);
    const cand = spanHash.get(k);
    if (!cand) return null;
    for (const sp of cand) {
      if (!sp._ys) refreshSpanYs(sp);
    }
    return sampleViaductSurface(cand, x, z, refY, groundY);
  });

  // Bucket spans, piers, abutments into 1600 m streaming cells
  const cellDefs = new Map();
  const getCellDef = (cx, cz) => {
    const k = cx + ',' + cz;
    let c = cellDefs.get(k);
    if (!c) {
      c = {
        key: k,
        cx,
        cz,
        wx: (cx + 0.5) * CELL,
        wz: (cz + 0.5) * CELL,
        spans: [],
        piers: [],
        abutments: [],
        grp: null,
        sig: null,
      };
      cellDefs.set(k, c);
    }
    return c;
  };

  for (const sp of spans) {
    const mx = (sp.bb[0] + sp.bb[2]) * 0.5;
    const mz = (sp.bb[1] + sp.bb[3]) * 0.5;
    getCellDef(Math.floor(mx / CELL), Math.floor(mz / CELL)).spans.push(sp);
  }
  for (const p of piers) getCellDef(Math.floor(p.x / CELL), Math.floor(p.z / CELL)).piers.push(p);
  for (const a of abutments) getCellDef(Math.floor(a.x / CELL), Math.floor(a.z / CELL)).abutments.push(a);

  const computeCellSig = (cell) => {
    let s = 0;
    const step = Math.max(1, Math.floor(cell.spans.length / 6));
    for (let i = 0; i < cell.spans.length; i += step) {
      const p0 = cell.spans[i].pts[0];
      s += sampleTerrainY(p0[0], p0[1]);
    }
    if (!cell.spans.length && cell.piers.length) {
      s += sampleTerrainY(cell.piers[0].x, cell.piers[0].z);
    }
    return s;
  };

  const pooledCells = new Map();
  const underPooledCells = new Map();

  const disposeCell = (cell) => {
    if (!cell.grp) return;
    cell.grp.traverse((o) => {
      if (o.isMesh && o.geometry) o.geometry.dispose();
    });
    root.remove(cell.grp);
    cell.grp = null;
    cell.concMesh = null;
    cell.sig = null;
  };

  const buildCell = (cell) => {
    disposeCell(cell);
    const grp = new THREE.Group();
    grp.name = `viaduct-cell-${cell.key}`;
    const accAsp = makeAcc();
    const accAspOne = makeAcc();
    const accConc = makeAcc();
    const accBar = makeAcc();
    const accRail = makeAcc();
    const accSteel = makeAcc();
    const accFoot = makeAcc();
    const accFootGlass = makeAcc();
    const accNet = makeAcc();
    const accClr = makeAcc();
    const lampPts = [];
    const lampSlopes = [];
    const underLampPts = [];
    const bestPerIc = new Map();

    for (const sp of cell.spans) {
      const pts = sp.pts;
      const ys = refreshSpanYs(sp);
      const right = computeRightVectors(pts);
      const half = sp.w * 0.5;
      if (sp.ic && BRIDGE_LABELS[sp.ic] && (sp.kind === 'deck' || sp.kind === 'foot')) {
        const prev = bestPerIc.get(sp.ic);
        if (!prev || sp.zmax > prev.zmax) bestPerIc.set(sp.ic, sp);
      }

      if (sp.kind === 'rail') {
        buildBoxGirder(accConc, pts, ys, right, half, 1.75);
        extrudeRibbon(accRail, pts, ys, right, -(half - 0.42), half - 0.42, 0.04, 0.04, 0.18, 0.14, false);
        extrudeFBarrier(accConc, pts, ys, right, -(half - 0.2), -1, 1.25);
        extrudeFBarrier(accConc, pts, ys, right, half - 0.2, 1, 1.25);
        const railOffsets = sp.w >= 9.0 ? [-3.22, -1.78, 1.78, 3.22] : [-0.72, 0.72];
        for (const ro of railOffsets) {
          extrudeRibbon(accSteel, pts, ys, right, ro - 0.09, ro + 0.09, 0.18, 0.18, 1.0, 0.5, false);
        }
      } else if (sp.kind === 'foot') {
        buildBoxGirder(accConc, pts, ys, right, half, 0.72);
        extrudeRibbon(accFoot, pts, ys, right, -(half - 0.12), half - 0.12, 0.03, 0.03, 0.5, 0.5, false);
        for (const sg of [-1, 1]) {
          const rx = sg * (half - 0.14);
          extrudeRibbon(accSteel, pts, ys, right, rx - 0.04, rx + 0.04, 1.06, 1.06, 1.0, 0.5, false);
          extrudeRibbon(accSteel, pts, ys, right, rx - 0.03, rx + 0.03, 0.54, 0.54, 1.0, 0.5, false);
          extrudeRibbon(accFootGlass, pts, ys, right, rx, rx, 0.14, 0.96, 0.4, 0.4, false);
          let accD = 0;
          for (let i = 0; i < pts.length - 1; i++) {
            const dx = pts[i + 1][0] - pts[i][0], dz = pts[i + 1][1] - pts[i][1];
            const segL = Math.hypot(dx, dz);
            const steps = Math.max(1, Math.floor(segL / 3.2));
            for (let k = 0; k < steps; k++) {
              const t = k / steps;
              const px = pts[i][0] + dx * t + right[i][0] * rx;
              const pz = pts[i][1] + dz * t + right[i][1] * rx;
              const py = ys[i] + (ys[i + 1] - ys[i]) * t;
              pushBox(accSteel, px, py + 0.54, pz, Math.atan2(dx, dz), 0.07, 1.08, 0.07);
            }
            accD += segL;
          }
        }
      } else if (sp.kind === 'approach') {
        // Solid concrete approach retaining embankment down to local terrain - 1.5 m
        let s = 0;
        for (let i = 0; i < pts.length - 1; i++) {
          const ax = pts[i][0], az = pts[i][1], ay = ys[i];
          const bx = pts[i + 1][0], bz = pts[i + 1][1], by = ys[i + 1];
          const botA = Math.min(ay - pts[i][2], ay) - 1.5;
          const botB = Math.min(by - pts[i + 1][2], by) - 1.5;
          const rx0 = right[i][0], rz0 = right[i][1];
          const rx1 = right[i + 1][0], rz1 = right[i + 1][1];
          const segL = Math.hypot(bx - ax, bz - az);
          const v0 = s * 0.12, v1 = (s + segL) * 0.12;
          pushQuad(accConc, [ax - rx0 * half, botA, az - rz0 * half], [ax - rx0 * half, ay, az - rz0 * half], [bx - rx1 * half, by, bz - rz1 * half], [bx - rx1 * half, botB, bz - rz1 * half], 0, v0, 1, v1);
          pushQuad(accConc, [ax + rx0 * half, ay, az + rz0 * half], [ax + rx0 * half, botA, az + rz0 * half], [bx + rx1 * half, botB, bz + rz1 * half], [bx + rx1 * half, by, bz + rz1 * half], 0, v0, 1, v1);
          pushQuad(accConc, [ax - rx0 * half, ay, az - rz0 * half], [ax + rx0 * half, ay, az + rz0 * half], [bx + rx1 * half, by, bz + rz1 * half], [bx - rx1 * half, by, bz - rz1 * half], 0, v0, 1, v1);
          s += segL;
        }
        if (sp.oneway) extrudeRibbon(accAspOne, pts, ys, right, -(half - 0.35), half - 0.35, 0.03, 0.03, 1 / Math.max(sp.w - 0.7, 1), 0.09, false, 0.5);
        else extrudeRibbon(accAsp, pts, ys, right, -(half - 0.35), half - 0.35, 0.03, 0.03, 1 / Math.max(sp.w - 0.7, 1), 0.09, false, 0.5);
        extrudeRibbon(accConc, pts, ys, right, -half - 0.08, -half + 0.02, 0.03, 0.03, 0.2, 0.2, false);
        extrudeRibbon(accConc, pts, ys, right, half - 0.02, half + 0.08, 0.03, 0.03, 0.2, 0.2, false);
        // Continuous F-barriers only along elevated approach segments (zrel >= 0.7 m)
        for (let i = 0; i < pts.length - 1; i++) {
          if ((pts[i][2] + pts[i + 1][2]) * 0.5 >= 0.7) {
            const subP = [pts[i], pts[i + 1]], subY = [ys[i], ys[i + 1]], subR = [right[i], right[i + 1]];
            extrudeFBarrier(accBar, subP, subY, subR, -(half - 0.18), -1, 0.95);
            extrudeFBarrier(accBar, subP, subY, subR, half - 0.18, 1, 0.95);
          }
        }
      } else {
        // Road deck or ramp box girder + asphalt top + F-barriers + anti-throw nets + deck lamps
        const depth = sp.w <= 9.0 ? 1.15 : 1.50;
        buildBoxGirder(accConc, pts, ys, right, half, depth);
        if (sp.oneway) extrudeRibbon(accAspOne, pts, ys, right, -(half - 0.38), half - 0.38, 0.03, 0.03, 1 / Math.max(sp.w - 0.76, 1), 0.09, false, 0.5);
        else extrudeRibbon(accAsp, pts, ys, right, -(half - 0.38), half - 0.38, 0.03, 0.03, 1 / Math.max(sp.w - 0.76, 1), 0.09, false, 0.5);
        extrudeFBarrier(accBar, pts, ys, right, -(half - 0.18), -1, 1.05);
        extrudeFBarrier(accBar, pts, ys, right, half - 0.18, 1, 1.05);
        if (!sp.oneway && sp.w >= 18.0) {
          extrudeFBarrier(accBar, pts, ys, right, 0.0, 1, 0.95);
          extrudeFBarrier(accBar, pts, ys, right, 0.0, -1, 0.95);
        }
        // Anti-throw steel wire mesh above F-barriers on major overpasses or spans >= 5.2 m high
        const forceNet = ANTI_THROW_ICS.has(sp.ic);
        for (let i = 0; i < pts.length - 1; i++) {
          if (!forceNet && (pts[i][2] + pts[i + 1][2]) * 0.5 < 5.2) continue;
          const subP = [pts[i], pts[i + 1]], subY = [ys[i], ys[i + 1]], subR = [right[i], right[i + 1]];
          for (const sg of [-1, 1]) {
            const nx = sg * (half - 0.14);
            extrudeRibbon(accNet, subP, subY, subR, nx, nx, 1.05, 2.55, 0.25, 0.5, false);
            extrudeRibbon(accSteel, subP, subY, subR, nx - 0.03, nx + 0.03, 2.56, 2.56, 1.0, 0.5, false);
          }
          const dx = pts[i + 1][0] - pts[i][0], dz = pts[i + 1][1] - pts[i][1];
          const segL = Math.hypot(dx, dz), yaw = Math.atan2(dx, dz);
          const steps = Math.max(1, Math.floor(segL / 4.0));
          for (let k = 0; k < steps; k++) {
            const t = k / steps;
            const px = pts[i][0] + dx * t, pz = pts[i][1] + dz * t, py = ys[i] + (ys[i + 1] - ys[i]) * t;
            const rx = right[i][0] + (right[i + 1][0] - right[i][0]) * t;
            const rz = right[i][1] + (right[i + 1][1] - right[i][1]) * t;
            for (const sg of [-1, 1]) {
              const ox = sg * (half - 0.14);
              pushBox(accSteel, px + rx * ox, py + 1.80, pz + rz * ox, yaw, 0.06, 1.52, 0.06);
            }
          }
        }
        // Deck streetlamps every ~26 m where zrel >= 2.2 m
        let nextLamp = 18;
        let runS = 0;
        for (let i = 0; i < pts.length - 1; i++) {
          const dx = pts[i + 1][0] - pts[i][0], dz = pts[i + 1][1] - pts[i][1];
          const segL = Math.hypot(dx, dz);
          const segSlope = Math.max(-0.15, Math.min(0.15, (ys[i + 1] - ys[i]) / (segL || 1)));
          while (runS + segL >= nextLamp) {
            const t = (nextLamp - runS) / (segL || 1);
            const zr = pts[i][2] + (pts[i + 1][2] - pts[i][2]) * t;
            if (zr >= 2.2) {
              const px = pts[i][0] + dx * t, pz = pts[i][1] + dz * t;
              const py = ys[i] + (ys[i + 1] - ys[i]) * t + 0.9;
              const yaw = Math.atan2(dx, dz);
              const rx = right[i][0] + (right[i + 1][0] - right[i][0]) * t;
              const rz = right[i][1] + (right[i + 1][1] - right[i][1]) * t;
              const sideX = half - 0.22;
              let poolH;
              let poolReach;
              if (sp.w < 15.0) {
                poolH = Math.min(4.8, Math.max(2.4, (sp.w - 1.2) / 1.4));
                poolReach = Math.max(0.8, sideX - 0.1 * poolH);
              } else {
                poolH = Math.min(5.4, Math.max(3.2, (half - 0.7) / 1.4));
                poolReach = Math.max(1.5, Math.min(sideX - 0.5, 0.5 * half) - 0.1 * poolH);
              }
              lampPts.push([px + rx * sideX, py, pz + rz * sideX, yaw + Math.PI, poolH, poolReach]);
              lampSlopes.push(-segSlope);
              if (sp.w >= 15.0) {
                lampPts.push([px - rx * sideX, py, pz - rz * sideX, yaw, poolH, poolReach]);
                lampSlopes.push(segSlope);
              }
            }
            nextLamp += 26;
          }
          runS += segL;
        }
        // Under-viaduct soffit LED strips & zero-light ground illumination pools where clearance >= 4.2 m
        if (sp.kind === 'deck' && sp.w >= 9.0) {
          let nextUnder = 26;
          let underS = 0;
          for (let i = 0; i < pts.length - 1; i++) {
            const dx = pts[i + 1][0] - pts[i][0], dz = pts[i + 1][1] - pts[i][1];
            const segL = Math.hypot(dx, dz);
            while (underS + segL >= nextUnder) {
              const t = (nextUnder - underS) / (segL || 1);
              const zr = pts[i][2] + (pts[i + 1][2] - pts[i][2]) * t;
              if (zr >= 4.2) {
                const px = pts[i][0] + dx * t, pz = pts[i][1] + dz * t;
                const ty = sampleTerrainY(px, pz);
                const deckY = ys[i] + (ys[i + 1] - ys[i]) * t;
                const soffitY = deckY - depth;
                const yaw = Math.atan2(dx, dz);
                const poolH = Math.max(4.8, Math.min(7.2, zr));
                underLampPts.push([px, ty + 0.08, pz, yaw, poolH, soffitY]);
                pushBox(accSteel, px, soffitY - 0.05, pz, yaw, 0.44, 0.09, 1.55);
              }
              nextUnder += 32;
            }
            underS += segL;
          }
        }
      }
    }

    // Build grounded concrete piers in cell
    for (const pr of cell.piers) {
      const ty = sampleTerrainY(pr.x, pr.z);
      const deckDepth = pr.kind === 'rail' ? 1.75 : pr.kind === 'foot' ? 0.72 : (pr.w <= 9.0 ? 1.15 : 1.50);
      const soffitY = ty + pr.zrel - deckDepth;
      const botY = ty - 1.5;
      if (soffitY - botY < 0.4) continue;
      if (pr.kind === 'foot') {
        const capH = 0.45;
        pushBox(accConc, pr.x, soffitY - capH * 0.4, pr.z, pr.yaw, pr.w * 0.85, capH, 0.7);
        const colH = Math.max(0.4, soffitY - capH * 0.8 - botY);
        const c = Math.cos(pr.yaw), s = Math.sin(pr.yaw);
        for (const sg of [-1, 1]) {
          const lx = sg * Math.max(0.8, pr.w * 0.28);
          pushOctColumn(accConc, pr.x + lx * c, botY, botY + colH, pr.z - lx * s, 0.25, 8);
        }
      } else if (pr.w >= 12.5) {
        const capH = 0.95;
        pushBox(accConc, pr.x, soffitY - capH * 0.4, pr.z, pr.yaw, pr.w * 0.78, capH, 1.55);
        const colTop = soffitY - capH * 0.85;
        const c = Math.cos(pr.yaw), s = Math.sin(pr.yaw);
        for (const sg of [-1, 1]) {
          const lx = sg * pr.w * 0.24;
          const cx = pr.x + lx * c, cz = pr.z - lx * s;
          pushOctColumn(accConc, cx, botY, colTop, cz, 0.62, 8);
          pushBox(accConc, cx, ty + 0.15, cz, pr.yaw, 1.6, 0.55, 1.6);
        }
      } else {
        const capH = 0.85;
        pushBox(accConc, pr.x, soffitY - capH * 0.4, pr.z, pr.yaw, pr.w * 0.72, capH, 1.45);
        const colTop = soffitY - capH * 0.85;
        pushBox(accConc, pr.x, (botY + colTop) * 0.5, pr.z, pr.yaw, 1.25, Math.max(0.4, colTop - botY), 1.25);
        pushBox(accConc, pr.x, ty + 0.15, pr.z, pr.yaw, 1.85, 0.55, 1.85);
      }
    }

    // Build concrete abutments in cell
    for (const ab of cell.abutments) {
      const ty = sampleTerrainY(ab.x, ab.z);
      const botY = ty - 1.5;
      const topY = ty + ab.zrel - 0.12;
      const h = Math.max(0.6, topY - botY);
      pushBox(accConc, ab.x, botY + h * 0.5, ab.z, ab.yaw, ab.w + 0.6, h, 2.4);
    }

    const emit = (acc, mat, name, castShadow = false) => {
      const g = accToGeo(acc);
      if (!g) return null;
      g.computeBoundingSphere();
      const m = new THREE.Mesh(g, mat);
      m.name = name;
      m.castShadow = castShadow;
      m.receiveShadow = true;
      grp.add(m);
      return m;
    };
    cell.concMesh = emit(accConc, mats.concrete, 'viaduct-concrete', false);
    emit(accAsp, mats.asphalt, 'viaduct-asphalt', false);
    emit(accAspOne, mats.asphaltOneway, 'viaduct-asphalt-oneway', false);
    emit(accBar, mats.barrier, 'viaduct-barrier', false);
    emit(accRail, mats.railBed, 'viaduct-railbed', false);
    emit(accFoot, mats.footDeck, 'viaduct-footdeck', false);
    emit(accFootGlass, mats.footGlass, 'viaduct-footglass', false);
    emit(accNet, mats.net, 'viaduct-antithrow-net', false);

    // Mount GB 5768 bridge nameplates & merge 4.5m clearance warning signs + steel brackets per cell
    for (const [ic, sp] of bestPerIc) {
      const label = BRIDGE_LABELS[ic];
      const isFoot = sp.kind === 'foot';
      const pts = sp.pts, ys = sp._ys || pts.map(p => p[2]);
      const mid = Math.floor((pts.length - 1) / 2);
      const ax = pts[mid][0], az = pts[mid][1], ay = ys[mid];
      const bx = pts[mid + 1][0], bz = pts[mid + 1][1], by = ys[mid + 1];
      const dx = bx - ax, dz = bz - az, segL = Math.hypot(dx, dz) || 1;
      const tx = dx / segL, tz = dz / segL;
      const rx = -tz, rz = tx;
      const yaw = Math.atan2(dx, dz);
      const mx = (ax + bx) * 0.5, my = (ay + by) * 0.5, mz = (az + bz) * 0.5;
      const half = sp.w * 0.5;
      const layout = computeClearanceSignLayout(my, isFoot);
      const pw = layout.plaqueW, ph = layout.plaqueH, py = layout.plaqueY;
      const pMat = mats.getBridgePlaqueMat(label, isFoot);
      const pGeo = new THREE.PlaneGeometry(pw, ph);
      for (const sg of [-1, 1]) {
        const pxBack = mx + rx * sg * (half + 0.045);
        const pzBack = mz + rz * sg * (half + 0.045);
        pushBox(accSteel, pxBack, py, pzBack, yaw, 0.04, ph + 0.04, pw + 0.04);
        if (!isFoot) {
          for (const bs of [-0.38, 0.38]) {
            pushBox(
              accSteel,
              mx + tx * (bs * pw) + rx * sg * (half + 0.02),
              layout.bracketY,
              mz + tz * (bs * pw) + rz * sg * (half + 0.02),
              yaw,
              0.12,
              layout.bracketH,
              0.10,
            );
          }
        }
        const m = new THREE.Mesh(pGeo, pMat);
        m.name = `viaduct-plaque-${ic}`;
        m.position.set(mx + rx * sg * (half + 0.08), py, mz + rz * sg * (half + 0.08));
        m.rotation.set(0, sg > 0 ? (yaw - Math.PI * 0.5) : (yaw + Math.PI * 0.5), 0);
        m.castShadow = false;
        grp.add(m);
        if (!isFoot && sp.zmax >= 4.5) {
          const cw = layout.clearanceW, ch = layout.clearanceH, cy = layout.clearanceY;
          const clrBaseX = mx + tx * 4.2;
          const clrBaseZ = mz + tz * 4.2;
          pushBox(
            accSteel,
            clrBaseX + rx * sg * (half + 0.045),
            cy,
            clrBaseZ + rz * sg * (half + 0.045),
            yaw,
            0.04,
            ch + 0.04,
            cw + 0.04,
          );
          for (const bs of [-0.38, 0.38]) {
            pushBox(
              accSteel,
              clrBaseX + tx * (bs * cw) + rx * sg * (half + 0.02),
              layout.bracketY,
              clrBaseZ + tz * (bs * cw) + rz * sg * (half + 0.02),
              yaw,
              0.12,
              layout.bracketH,
              0.10,
            );
          }
          const cx = clrBaseX + rx * sg * (half + 0.10);
          const cz = clrBaseZ + rz * sg * (half + 0.10);
          const u0 = sg * tx * (cw * 0.5), u1 = sg * tz * (cw * 0.5);
          const hh = ch * 0.5;
          const a = [cx - u0, cy - hh, cz - u1];
          const b = [cx + u0, cy - hh, cz + u1];
          const c = [cx + u0, cy + hh, cz + u1];
          const d = [cx - u0, cy + hh, cz - u1];
          pushQuad(accClr, a, b, c, d, 0, 0, 1, 1);
        }
      }
    }
    emit(accSteel, mats.steel, 'viaduct-steel', false);
    emit(accClr, mats.clearance, 'viaduct-clearance', false);

    if (lampPts.length) {
      const poleGeo = mergeGeometries([
        new THREE.CylinderGeometry(0.08, 0.11, 7.6, 6).translate(0, 3.8, 0),
        new THREE.BoxGeometry(1.7, 0.10, 0.10).translate(-0.85, 7.55, 0),
      ]);
      const headGeo = new THREE.BoxGeometry(0.68, 0.14, 0.28).translate(-1.55, 7.46, 0);
      const imPole = new THREE.InstancedMesh(poleGeo, mats.lampPole, lampPts.length);
      const imHead = new THREE.InstancedMesh(headGeo, mats.lampBulb, lampPts.length);
      imPole.castShadow = imHead.castShadow = false;
      imPole.name = 'viaduct-lamp-poles';
      imHead.name = 'viaduct-lamp-heads';
      const dummy = new THREE.Object3D();
      for (let i = 0; i < lampPts.length; i++) {
        const [lx, ly, lz, lyaw] = lampPts[i];
        dummy.position.set(lx, ly, lz);
        dummy.rotation.set(0, lyaw, 0);
        dummy.updateMatrix();
        imPole.setMatrixAt(i, dummy.matrix);
        imHead.setMatrixAt(i, dummy.matrix);
      }
      imPole.instanceMatrix.needsUpdate = true;
      imHead.instanceMatrix.needsUpdate = true;
      grp.add(imPole, imHead);
      const prevPools = pooledCells.get(cell.key);
      if (!prevPools) {
        const handles = [];
        for (let i = 0; i < lampPts.length; i++) {
          const [lx, ly, lz, lyaw, poolH, poolReach] = lampPts[i];
          handles.push(addLampPool(lx, ly - 0.86, lz, lyaw, { reach: poolReach ?? 1.55, h: poolH || 4.5, k: 1.60, slope: lampSlopes[i] || 0 }));
        }
        pooledCells.set(cell.key, handles);
      } else {
        for (let i = 0; i < Math.min(lampPts.length, prevPools.length); i++) {
          if (prevPools[i]) updateLampPoolY(prevPools[i], lampPts[i][1] - 0.86);
        }
      }
    }

    if (underLampPts.length) {
      const underGeo = new THREE.BoxGeometry(0.34, 0.05, 1.38);
      const imUnder = new THREE.InstancedMesh(underGeo, mats.lampBulb, underLampPts.length);
      imUnder.castShadow = false;
      imUnder.name = 'viaduct-underpass-lights';
      const dummy = new THREE.Object3D();
      for (let i = 0; i < underLampPts.length; i++) {
        const [ux, , uz, uyaw, , soffitY] = underLampPts[i];
        dummy.position.set(ux, soffitY - 0.095, uz);
        dummy.rotation.set(0, uyaw, 0);
        dummy.updateMatrix();
        imUnder.setMatrixAt(i, dummy.matrix);
      }
      imUnder.instanceMatrix.needsUpdate = true;
      grp.add(imUnder);
      const prevUnder = underPooledCells.get(cell.key);
      if (!prevUnder) {
        const handles = [];
        for (let i = 0; i < underLampPts.length; i++) {
          const [ux, groundY, uz, uyaw, poolH] = underLampPts[i];
          handles.push(addLampPool(ux, groundY, uz, uyaw, { reach: 0.0, h: poolH, k: 1.15, warm: false }));
        }
        underPooledCells.set(cell.key, handles);
      } else {
        for (let i = 0; i < Math.min(underLampPts.length, prevUnder.length); i++) {
          if (prevUnder[i]) updateLampPoolY(prevUnder[i], underLampPts[i][1]);
        }
      }
    }

    root.add(grp);
    lighting?.register?.(grp);
    cell.grp = grp;
    cell.sig = computeCellSig(cell);
  };

  let activeCells = 0;
  let lastSigCheckAt = -1e9;
  const _lastCamPos = new THREE.Vector3(1e9, 0, 1e9);
  const _camPos = new THREE.Vector3();
  const syncStats = () => {
    window.__viaductStats = {
      spans: spans.length,
      piers: piers.length,
      abutments: abutments.length,
      totalCells: cellDefs.size,
      activeCells,
    };
  };

  const update = (cam, night = null) => {
    const nVal = Number.isFinite(night) ? night : (typeof window !== 'undefined' ? (window.__yhNight || 0) : 0);
    mats.lampBulb.emissiveIntensity = 0.25 + nVal * 2.2;
    mats.clearance.emissiveIntensity = 0.08 + nVal * 0.45;
    for (const pm of mats.plaqueMats.values()) pm.emissiveIntensity = 0.06 + nVal * 0.34;
    const p = cam ? cam.getWorldPosition(_camPos) : _camPos.set(0, 0, 0);
    const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
    const checkSig = Math.hypot(p.x - _lastCamPos.x, p.z - _lastCamPos.z) > 15 || (now - lastSigCheckAt) > 500;
    if (checkSig) {
      _lastCamPos.copy(p);
      lastSigCheckAt = now;
    }
    let act = 0;
    for (const cell of cellDefs.values()) {
      const d = Math.hypot(p.x - cell.wx, p.z - cell.wz);
      if (d <= LOAD_R) {
        if (!cell.grp) {
          buildCell(cell);
        } else if (checkSig) {
          const curSig = computeCellSig(cell);
          if (cell.sig === null || Math.abs(curSig - cell.sig) > 0.25) buildCell(cell);
        }
        if (cell.concMesh) cell.concMesh.castShadow = d <= SHADOW_R;
        act++;
      } else if (d > UNLOAD_R && cell.grp) {
        disposeCell(cell);
      } else if (cell.grp) {
        if (cell.concMesh) cell.concMesh.castShadow = d <= SHADOW_R;
        act++;
      }
    }
    activeCells = act;
    if (checkSig) syncStats();
  };

  const syncAll = () => {
    for (const sp of spans) refreshSpanYs(sp);
    lastSigCheckAt = -1e9;
    update(camera);
  };

  oracle?.registerSync?.('viaducts', () => syncAll());
  window.__syncViaducts = syncAll;
  update(camera);

  return { root, update, sync: syncAll };
}

export async function initViaducts(scene, opts = {}) {
  const q = typeof location !== 'undefined' ? new URLSearchParams(location.search) : null;
  if (q && q.get('viaduct') === '0') return null;
  return init(scene, opts);
}
