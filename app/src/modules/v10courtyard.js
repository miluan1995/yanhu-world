// V10 community courtyard renderer (?v10yard=0 off, runs alongside v10estates.js).
// Pure MIT runtime module (no legacy JSM addons, no legacy Clock, zero repo asset bloat):
//  - Reuses veg2.js cityPool7() merged far+near pools for ALL 7 Yuncheng tree species incl. 5=chuiliu (willow by water)
//  - Reuses veg2.js ballGroup() for clipped shrubs & cityHedge() + hedge3.js for 3D leaf-sprig hedges
//  - Reuses models/s3/s3_park_pavilion_set.glb + tex/campus_atlas_{c,n,mr}.webp for courtyard pavilions
//  - Reuses lightpool.js addLampPool() so courtyard warm ground pools share the single city draw call
//  - Renders feathered turf lawn islands (renderOrder 0), darker granite plaza + mirror pool + slate walkways
//    (polygonOffset -1 so lightpool.js -2 always wins depth at night)
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { cityPool7, ballGroup, cityHedge } from './veg2.js';
import { addLampPool } from './lightpool.js';
import { mergeGroupByMaterial } from '../core/mesh_batch.js';
import { loadGLBCached, fetchJSONCached } from '../core/json_cache.js';

const CAR_ROAD_CLASSES = new Set([
  'motorway', 'trunk', 'primary', 'secondary', 'tertiary',
  'motorway_link', 'trunk_link', 'primary_link', 'secondary_link', 'tertiary_link',
  'unclassified', 'residential', 'living_street',
]);

/**
 * Pure spatial-hash road clearance index over motor carriageways from city_atlas.json + roads.json.
 * Internal community footways/paths are intentionally excluded so courtyard interiors stay intact.
 */
export function buildRoadClearanceIndex(atlasData, roadsData, viaductData = null) {
  const segs = [];
  const pushList = (raw) => {
    const list = Array.isArray(raw) ? raw : (Array.isArray(raw?.roads) ? raw.roads : []);
    for (const r of list) {
      if (!r || !CAR_ROAD_CLASSES.has(r.c) || !Array.isArray(r.p) || r.p.length < 2) continue;
      const hw = (Number(r.w) || 10) * 0.5;
      for (let i = 1; i < r.p.length; i++) {
        const a = r.p[i - 1], b = r.p[i];
        if (!Array.isArray(a) || !Array.isArray(b)) continue;
        const ax = Number(a[0]), az = Number(a[1]);
        const bx = Number(b[0]), bz = Number(b[1]);
        if (!Number.isFinite(ax) || !Number.isFinite(az) || !Number.isFinite(bx) || !Number.isFinite(bz)) continue;
        segs.push([ax, az, bx, bz, hw]);
      }
    }
  };
  pushList(atlasData);
  pushList(roadsData);

  const CS = 40;
  const maxPad = 3.0;
  const grid = new Map();
  for (let idx = 0; idx < segs.length; idx++) {
    const [ax, az, bx, bz, hw] = segs[idx];
    const m = hw + maxPad;
    const gx0 = Math.floor((Math.min(ax, bx) - m) / CS);
    const gx1 = Math.floor((Math.max(ax, bx) + m) / CS);
    const gz0 = Math.floor((Math.min(az, bz) - m) / CS);
    const gz1 = Math.floor((Math.max(az, bz) + m) / CS);
    for (let gx = gx0; gx <= gx1; gx++) {
      for (let gz = gz0; gz <= gz1; gz++) {
        const k = gx + ',' + gz;
        let bucket = grid.get(k);
        if (!bucket) { bucket = []; grid.set(k, bucket); }
        bucket.push(idx);
      }
    }
  }

  const viaductSegs = [];
  const viaductGrid = new Map();
  const vdList = Array.isArray(viaductData) ? viaductData : (Array.isArray(viaductData?.spans) ? viaductData.spans : []);
  for (const s of vdList) {
    if (!s || (Number(s.zmax) || 0) < 3.5 || !Array.isArray(s.pts) || s.pts.length < 2) continue;
    const hw = (Number(s.w) || 10) * 0.5;
    for (let i = 1; i < s.pts.length; i++) {
      const a = s.pts[i - 1], b = s.pts[i];
      if (!Array.isArray(a) || !Array.isArray(b)) continue;
      if (Math.max(Number(a[2]) || 0, Number(b[2]) || 0) < 1.0) continue;
      const ax = Number(a[0]), az = Number(a[1]);
      const bx = Number(b[0]), bz = Number(b[1]);
      if (!Number.isFinite(ax) || !Number.isFinite(az) || !Number.isFinite(bx) || !Number.isFinite(bz)) continue;
      const id = viaductSegs.length;
      viaductSegs.push([ax, az, bx, bz, hw]);
      const m = hw + 4.5;
      const gx0 = Math.floor((Math.min(ax, bx) - m) / CS);
      const gx1 = Math.floor((Math.max(ax, bx) + m) / CS);
      const gz0 = Math.floor((Math.min(az, bz) - m) / CS);
      const gz1 = Math.floor((Math.max(az, bz) + m) / CS);
      for (let gx = gx0; gx <= gx1; gx++) {
        for (let gz = gz0; gz <= gz1; gz++) {
          const k = gx + ',' + gz;
          let bucket = viaductGrid.get(k);
          if (!bucket) { bucket = []; viaductGrid.set(k, bucket); }
          bucket.push(id);
        }
      }
    }
  }

  return {
    segCount: segs.length,
    viaductSegCount: viaductSegs.length,
    isOnRoad(wx, wz, pad = 0.8) {
      if (!Number.isFinite(wx) || !Number.isFinite(wz)) return false;
      const bucket = grid.get(Math.floor(wx / CS) + ',' + Math.floor(wz / CS));
      if (!bucket) return false;
      for (let i = 0; i < bucket.length; i++) {
        const [ax, az, bx, bz, hw] = segs[bucket[i]];
        const dx = bx - ax, dz = bz - az;
        const l2 = dx * dx + dz * dz || 1;
        const t = Math.max(0, Math.min(1, ((wx - ax) * dx + (wz - az) * dz) / l2));
        const d = Math.hypot(wx - (ax + t * dx), wz - (az + t * dz));
        if (d < hw + pad) return true;
      }
      return false;
    },
    isNearViaduct(wx, wz, pad = 3.4) {
      if (!viaductSegs.length || !Number.isFinite(wx) || !Number.isFinite(wz)) return false;
      const bucket = viaductGrid.get(Math.floor(wx / CS) + ',' + Math.floor(wz / CS));
      if (!bucket) return false;
      for (let i = 0; i < bucket.length; i++) {
        const [ax, az, bx, bz, hw] = viaductSegs[bucket[i]];
        const dx = bx - ax, dz = bz - az;
        const l2 = dx * dx + dz * dz || 1;
        const t = Math.max(0, Math.min(1, ((wx - ax) * dx + (wz - az) * dz) / l2));
        const d = Math.hypot(wx - (ax + t * dx), wz - (az + t * dz));
        if (d < hw + pad) return true;
      }
      return false;
    },
  };
}

const V10_OPT = (() => {
  try {
    return typeof location !== 'undefined' ? new URLSearchParams(location.search).get('v10opt') !== '0' : true;
  } catch {
    return true;
  }
})();

const SHRUB_KINDS = ['hongye_shinan', 'daye_huangyang', 'jinye_nvzhen'];
const TREE_TARGET_H = { 0: 9.2, 1: 10.4, 2: 8.6, 3: 6.8, 4: 9.0, 5: 8.4, 6: 9.5 };
const YARD_OFF = typeof location !== 'undefined' && new URLSearchParams(location.search).get('v10yard') === '0';

function detYaw(seed) {
  const s = Math.sin(seed * 127.1 + 311.7) * 43758.5453;
  return (s - Math.floor(s)) * Math.PI * 2;
}

function makePaverTexture() {
  if (typeof document === 'undefined') return null;
  const sz = 256;
  const cv = document.createElement('canvas');
  cv.width = sz;
  cv.height = sz;
  const ctx = cv.getContext('2d');
  // Grounded Yuncheng warm-grey granite mortar
  ctx.fillStyle = '#6E6B64';
  ctx.fillRect(0, 0, sz, sz);
  const rows = 8;
  const cols = 4;
  const rh = sz / rows;
  const cw = sz / cols;
  for (let r = 0; r < rows; r++) {
    const off = (r % 2) * (cw * 0.5);
    for (let c = -1; c <= cols; c++) {
      const h = Math.sin((r * 31 + c * 17) * 12.9898) * 43758.5453;
      const v = Math.floor(((h - Math.floor(h)) - 0.5) * 24);
      const R = Math.min(255, Math.max(0, 143 + v));
      const G = Math.min(255, Math.max(0, 139 + v));
      const B = Math.min(255, Math.max(0, 130 + v));
      ctx.fillStyle = `rgb(${R},${G},${B})`;
      ctx.fillRect(c * cw + off + 1.5, r * rh + 1.5, cw - 3, rh - 3);
    }
  }
  const tex = new THREE.CanvasTexture(cv);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

function makeWalkwayTexture() {
  if (typeof document === 'undefined') return null;
  const sz = 256;
  const cv = document.createElement('canvas');
  cv.width = sz;
  cv.height = sz;
  const ctx = cv.getContext('2d');
  // Crisp slate-asphalt walkway center
  ctx.fillStyle = '#565A60';
  ctx.fillRect(0, 0, sz, sz);
  for (let i = 0; i < 1800; i++) {
    const x = (Math.sin(i * 19.1) * 0.5 + 0.5) * sz;
    const y = (Math.sin(i * 73.7) * 0.5 + 0.5) * sz;
    const v = 74 + (i % 28);
    ctx.fillStyle = `rgba(${v},${v + 2},${v + 4},0.38)`;
    ctx.fillRect(x, y, 2, 2);
  }
  // Subtle paving cross-joints
  ctx.strokeStyle = 'rgba(42,44,48,0.50)';
  ctx.lineWidth = 2;
  for (let y = 0; y < sz; y += 64) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(sz, y);
    ctx.stroke();
  }
  // Grounded warm-grey stone edge curbs
  ctx.fillStyle = '#8A867D';
  ctx.fillRect(0, 0, 16, sz);
  ctx.fillRect(sz - 16, 0, 16, sz);
  const tex = new THREE.CanvasTexture(cv);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

function hash2(ix, iy, seed) {
  let n = Math.imul(ix, 374761393) + Math.imul(iy, 668265263) + Math.imul(seed, 1442695041);
  n = (n ^ (n >>> 13)) >>> 0;
  n = Math.imul(n, 1274126177) >>> 0;
  return ((n ^ (n >>> 16)) >>> 0) / 4294967295;
}

function vnoise2(u, v, freq, seed) {
  const x = u * freq;
  const y = v * freq;
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;
  const sx = fx * fx * (3 - 2 * fx);
  const sy = fy * fy * (3 - 2 * fy);
  const a = hash2(ix, iy, seed);
  const b = hash2(ix + 1, iy, seed);
  const c = hash2(ix, iy + 1, seed);
  const d = hash2(ix + 1, iy + 1, seed);
  const ab = a + (b - a) * sx;
  const cd = c + (d - c) * sx;
  return ab + (cd - ab) * sy;
}

function makeLawnTexture() {
  if (typeof document === 'undefined') return null;
  const sz = 256;
  const cv = document.createElement('canvas');
  cv.width = sz;
  cv.height = sz;
  const ctx = cv.getContext('2d');
  // Smooth 3-octave value-noise Yuncheng olive turf (zero periodic stripes / zero oblique moiré)
  const img = ctx.createImageData(sz, sz);
  const d = img.data;
  for (let y = 0; y < sz; y++) {
    const v = y / (sz - 1);
    const ny = v * 2 - 1;
    for (let x = 0; x < sz; x++) {
      const u = x / (sz - 1);
      const nx = u * 2 - 1;
      const edge = Math.max(Math.abs(nx), Math.abs(ny));
      const ell = Math.hypot(nx * 0.94, ny * 0.94);
      const t = Math.max(0, Math.min(1, (1.0 - Math.max(edge, ell * 0.96)) / 0.34));
      const alpha = t * t * (3 - 2 * t);
      const n = (vnoise2(u, v, 8, 11) * 0.55 + vnoise2(u, v, 20, 29) * 0.30 + vnoise2(u, v, 48, 53) * 0.15) - 0.5;
      const R = Math.min(255, Math.max(0, Math.round(68 + n * 16)));
      const G = Math.min(255, Math.max(0, Math.round(86 + n * 18)));
      const B = Math.min(255, Math.max(0, Math.round(40 + n * 10)));
      const idx = (y * sz + x) * 4;
      d[idx] = R;
      d[idx + 1] = G;
      d[idx + 2] = B;
      d[idx + 3] = Math.round(alpha * 205);
    }
  }
  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(cv);
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

function makeNoticePosterTexture() {
  if (typeof document === 'undefined') return null;
  const w = 512;
  const h = 256;
  const cv = document.createElement('canvas');
  cv.width = w;
  cv.height = h;
  const ctx = cv.getContext('2d');
  // Warm ivory bulletin board backing
  ctx.fillStyle = '#F2EDE2';
  ctx.fillRect(0, 0, w, h);
  // Subtle framed inner margin
  ctx.strokeStyle = '#C9C1B2';
  ctx.lineWidth = 4;
  ctx.strokeRect(8, 8, w - 16, h - 16);
  // Deep slate-blue header bar + terracotta accent stripe
  ctx.fillStyle = '#234263';
  ctx.fillRect(14, 14, w - 28, 40);
  ctx.fillStyle = '#C44B3A';
  ctx.fillRect(14, 54, w - 28, 5);
  // Crisp abstract header title blocks
  ctx.fillStyle = '#F7F3EA';
  ctx.fillRect(28, 28, 128, 12);
  ctx.fillStyle = '#8FB0D0';
  ctx.fillRect(170, 31, 64, 7);
  ctx.fillStyle = '#E5C67E';
  ctx.fillRect(w - 92, 28, 64, 12);
  // Left sheet: community announcement card
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(24, 72, 150, 156);
  ctx.strokeStyle = '#D5CFC3';
  ctx.lineWidth = 2;
  ctx.strokeRect(24, 72, 150, 156);
  ctx.fillStyle = '#C44B3A';
  ctx.fillRect(36, 86, 62, 10);
  ctx.fillStyle = '#4A5564';
  for (let i = 0; i < 6; i++) {
    const rw = i === 5 ? 84 : (116 - (i % 2) * 14);
    ctx.fillRect(36, 108 + i * 16, rw, 6);
  }
  ctx.fillStyle = '#D4B26A';
  ctx.beginPath();
  ctx.arc(146, 206, 11, 0, Math.PI * 2);
  ctx.fill();
  // Middle sheet: stylized Yuncheng landscape / park graphic notice
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(186, 72, 140, 156);
  ctx.strokeRect(186, 72, 140, 156);
  ctx.fillStyle = '#7AA7C7';
  ctx.fillRect(196, 82, 120, 74);
  ctx.fillStyle = '#F3DFA2';
  ctx.beginPath();
  ctx.arc(286, 106, 13, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#4D7366';
  ctx.beginPath();
  ctx.moveTo(196, 156);
  ctx.lineTo(234, 118);
  ctx.lineTo(266, 142);
  ctx.lineTo(294, 122);
  ctx.lineTo(316, 156);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#567B42';
  ctx.fillRect(196, 146, 120, 10);
  ctx.fillStyle = '#234263';
  ctx.fillRect(198, 168, 86, 8);
  ctx.fillStyle = '#6D7682';
  for (let i = 0; i < 3; i++) {
    ctx.fillRect(198, 186 + i * 12, 114 - (i === 2 ? 32 : 0), 5);
  }
  // Right sheet: neighborhood map / schedule strips
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(338, 72, 150, 156);
  ctx.strokeRect(338, 72, 150, 156);
  ctx.fillStyle = '#2E6B5E';
  ctx.fillRect(350, 86, 76, 10);
  const rows = [
    ['#234263', 102],
    ['#C44B3A', 84],
    ['#2E6B5E', 114],
    ['#D09234', 92],
  ];
  rows.forEach(([col, bw], idx) => {
    const ry = 110 + idx * 27;
    ctx.fillStyle = col;
    ctx.fillRect(350, ry, 10, 16);
    ctx.fillStyle = '#555E6A';
    ctx.fillRect(366, ry + 1, bw, 5);
    ctx.fillStyle = '#9AA2AC';
    ctx.fillRect(366, ry + 10, bw - 22, 4);
  });
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

function buildPlazaGeometry(comm, plaza, sampleGround, yLift = 0.24, skirtDrop = 0.70) {
  const { cx, cz, hx, hz } = plaza;
  const cell = 3.0;
  const nx = Math.max(2, Math.ceil((hx * 2) / cell));
  const nz = Math.max(2, Math.ceil((hz * 2) / cell));
  const pos = [];
  const uvs = [];
  const idx = [];

  for (let iz = 0; iz <= nz; iz++) {
    const fz = iz / nz;
    const lz = -hz + fz * (hz * 2);
    for (let ix = 0; ix <= nx; ix++) {
      const fx = ix / nx;
      const lx = -hx + fx * (hx * 2);
      const wx = comm.cx + cx + lx;
      const wz = comm.cz + cz + lz;
      const gy = Math.max(
        sampleGround(wx, wz),
        sampleGround(wx + 1.5, wz),
        sampleGround(wx - 1.5, wz),
        sampleGround(wx, wz + 1.5),
        sampleGround(wx, wz - 1.5)
      );
      pos.push(cx + lx, gy + yLift, cz + lz);
      uvs.push((lx + hx) / 6.0, (lz + hz) / 6.0);
    }
  }
  const stride = nx + 1;
  for (let iz = 0; iz < nz; iz++) {
    for (let ix = 0; ix < nx; ix++) {
      const a = iz * stride + ix;
      const b = a + 1;
      const c = a + stride;
      const d = c + 1;
      idx.push(a, c, b, b, c, d);
    }
  }

  const addSkirtEdge = (vIds) => {
    for (let i = 0; i < vIds.length - 1; i++) {
      const a = vIds[i];
      const b = vIds[i + 1];
      const ax = pos[a * 3], ay = pos[a * 3 + 1], az = pos[a * 3 + 2];
      const bx = pos[b * 3], by = pos[b * 3 + 1], bz = pos[b * 3 + 2];
      const base = pos.length / 3;
      pos.push(ax, ay, az, bx, by, bz, ax, ay - skirtDrop, az, bx, by - skirtDrop, bz);
      uvs.push(0, 0, 1, 0, 0, 1, 1, 1);
      idx.push(base, base + 2, base + 1, base + 1, base + 2, base + 3);
    }
  };
  const topRow = [];
  const botRow = [];
  const leftCol = [];
  const rightCol = [];
  for (let ix = 0; ix <= nx; ix++) topRow.push(ix);
  for (let ix = nx; ix >= 0; ix--) botRow.push(nz * stride + ix);
  for (let iz = nz; iz >= 0; iz--) leftCol.push(iz * stride);
  for (let iz = 0; iz <= nz; iz++) rightCol.push(iz * stride + nx);
  addSkirtEdge(topRow);
  addSkirtEdge(rightCol);
  addSkirtEdge(botRow);
  addSkirtEdge(leftCol);

  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

export function buildLawnsGeometry(comm, lawns, sampleGround, yLift = 0.035, isOnRoad = null) {
  const pos = [];
  const uvs = [];
  const idx = [];
  for (const [cx, cz, hx, hz] of lawns || []) {
    const nx = Math.max(2, Math.ceil((hx * 2) / 6.0));
    const nz = Math.max(2, Math.ceil((hz * 2) / 6.0));
    const base = pos.length / 3;
    for (let iz = 0; iz <= nz; iz++) {
      const fz = iz / nz;
      const lz = -hz + fz * (hz * 2);
      for (let ix = 0; ix <= nx; ix++) {
        const fx = ix / nx;
        const lx = -hx + fx * (hx * 2);
        const gy = sampleGround(comm.cx + cx + lx, comm.cz + cz + lz);
        pos.push(cx + lx, gy + yLift, cz + lz);
        uvs.push(fx, fz);
      }
    }
    const stride = nx + 1;
    for (let iz = 0; iz < nz; iz++) {
      const cellCz = comm.cz + cz - hz + ((iz + 0.5) / nz) * (hz * 2);
      for (let ix = 0; ix < nx; ix++) {
        if (isOnRoad) {
          const cellCx = comm.cx + cx - hx + ((ix + 0.5) / nx) * (hx * 2);
          if (isOnRoad(cellCx, cellCz, 0.8)) continue;
        }
        const a = base + iz * stride + ix;
        const b = a + 1;
        const c = a + stride;
        const d = c + 1;
        idx.push(a, c, b, b, c, d);
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

function buildWaterAndCoping(comm, water, sampleGround) {
  const [wx0, wz0, whx, whz] = water;
  const cxW = comm.cx + wx0;
  const czW = comm.cz + wz0;
  let topG = sampleGround(cxW, czW);
  const gnx = Math.max(2, Math.ceil(((whx + 1.5) * 2) / 3.0));
  const gnz = Math.max(2, Math.ceil(((whz + 1.5) * 2) / 3.0));
  for (let iz = 0; iz <= gnz; iz++) {
    const wz = czW - (whz + 1.5) + (iz / gnz) * ((whz + 1.5) * 2);
    for (let ix = 0; ix <= gnx; ix++) {
      const wx = cxW - (whx + 1.5) + (ix / gnx) * ((whx + 1.5) * 2);
      const gy = sampleGround(wx, wz);
      if (Number.isFinite(gy) && gy > topG) topG = gy;
    }
  }
  const waterY = topG + 0.30;
  const wg = new THREE.PlaneGeometry(whx * 2, whz * 2);
  wg.rotateX(-Math.PI / 2);
  wg.translate(wx0, waterY, wz0);

  const cw = 0.72;
  const ch = 0.88;
  const cy = waterY + 0.14 - ch * 0.5;
  const bars = [
    [wx0, cy, wz0 - whz - cw * 0.5, whx * 2 + cw * 2, ch, cw],
    [wx0, cy, wz0 + whz + cw * 0.5, whx * 2 + cw * 2, ch, cw],
    [wx0 - whx - cw * 0.5, cy, wz0, cw, ch, whz * 2],
    [wx0 + whx + cw * 0.5, cy, wz0, cw, ch, whz * 2],
  ];
  const cPos = [];
  const cNrm = [];
  const cIdx = [];
  for (const [bx, by, bz, sx, sy, sz] of bars) {
    const bg = new THREE.BoxGeometry(sx, sy, sz);
    bg.translate(bx, by, bz);
    const bp = bg.attributes.position.array;
    const bn = bg.attributes.normal.array;
    const bi = bg.index.array;
    const off = cPos.length / 3;
    for (let i = 0; i < bp.length; i++) cPos.push(bp[i]);
    for (let i = 0; i < bn.length; i++) cNrm.push(bn[i]);
    for (let i = 0; i < bi.length; i++) cIdx.push(bi[i] + off);
    bg.dispose();
  }
  const cg = new THREE.BufferGeometry();
  cg.setAttribute('position', new THREE.Float32BufferAttribute(cPos, 3));
  cg.setAttribute('normal', new THREE.Float32BufferAttribute(cNrm, 3));
  cg.setIndex(cIdx);
  return { wg, cg };
}

export function buildWalkwaysGeometry(comm, paths, sampleGround, yLift = 0.068, curbDrop = 0.35, isOnRoad = null) {
  const pos = [];
  const uvs = [];
  const idx = [];
  const stepMax = 4.0;

  for (const p of paths || []) {
    const pts = p.pts;
    if (!pts || pts.length < 2) continue;
    const hw = (p.w || 3.4) * 0.5;
    let dist = 0;

    const dense = [];
    for (let i = 0; i < pts.length - 1; i++) {
      const [ax, az] = pts[i];
      const [bx, bz] = pts[i + 1];
      const segL = Math.hypot(bx - ax, bz - az);
      if (segL < 0.1) continue;
      const nSub = Math.max(1, Math.ceil(segL / stepMax));
      for (let s = 0; s < nSub; s++) {
        const t = s / nSub;
        dense.push([ax + (bx - ax) * t, az + (bz - az) * t]);
      }
    }
    dense.push(pts[pts.length - 1]);
    if (dense.length < 2) continue;

    const baseV = pos.length / 3;
    for (let i = 0; i < dense.length; i++) {
      const [cx, cz] = dense[i];
      const prev = dense[Math.max(0, i - 1)];
      const next = dense[Math.min(dense.length - 1, i + 1)];
      let tx = next[0] - prev[0];
      let tz = next[1] - prev[1];
      const tl = Math.hypot(tx, tz) || 1;
      tx /= tl;
      tz /= tl;
      const nx = -tz;
      const nz = tx;
      if (i > 0) dist += Math.hypot(cx - dense[i - 1][0], cz - dense[i - 1][1]);

      const lx = cx + nx * hw, lz = cz + nz * hw;
      const rx = cx - nx * hw, rz = cz - nz * hw;
      const ly = sampleGround(comm.cx + lx, comm.cz + lz) + yLift;
      const ry = sampleGround(comm.cx + rx, comm.cz + rz) + yLift;
      const cy = Math.max(ly, ry);
      const vCoord = dist / 5.0;

      pos.push(
        lx, cy - curbDrop, lz,
        lx, cy, lz,
        rx, cy, rz,
        rx, cy - curbDrop, rz
      );
      uvs.push(0.0, vCoord, 0.0, vCoord, 1.0, vCoord, 1.0, vCoord);
    }

    for (let i = 0; i < dense.length - 1; i++) {
      const a = baseV + i * 4;
      const b = a + 4;
      if (isOnRoad) {
        const lx0 = pos[(a + 1) * 3], lz0 = pos[(a + 1) * 3 + 2];
        const rx0 = pos[(a + 2) * 3], rz0 = pos[(a + 2) * 3 + 2];
        const lx1 = pos[(b + 1) * 3], lz1 = pos[(b + 1) * 3 + 2];
        const rx1 = pos[(b + 2) * 3], rz1 = pos[(b + 2) * 3 + 2];
        const mx = comm.cx + (lx0 + rx0 + lx1 + rx1) * 0.25;
        const mz = comm.cz + (lz0 + rz0 + lz1 + rz1) * 0.25;
        const mlx = comm.cx + (lx0 + lx1) * 0.5;
        const mlz = comm.cz + (lz0 + lz1) * 0.5;
        const mrx = comm.cx + (rx0 + rx1) * 0.5;
        const mrz = comm.cz + (rz0 + rz1) * 0.5;
        if (
          isOnRoad(mx, mz, 1.0)
          || isOnRoad(mlx, mlz, 0.5)
          || isOnRoad(mrx, mrz, 0.5)
          || isOnRoad(comm.cx + lx0, comm.cz + lz0, 0.5)
          || isOnRoad(comm.cx + rx0, comm.cz + rz0, 0.5)
          || isOnRoad(comm.cx + lx1, comm.cz + lz1, 0.5)
          || isOnRoad(comm.cx + rx1, comm.cz + rz1, 0.5)
        ) continue;
      }
      idx.push(a + 1, a + 2, b + 1, b + 1, a + 2, b + 2);
      idx.push(a + 0, a + 1, b + 0, b + 0, a + 1, b + 1);
      idx.push(a + 2, a + 3, b + 2, b + 2, a + 3, b + 3);
    }
  }

  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

export function initV10Courtyards({ scene, parent, camera = null, renderer = null, base = './' }) {
  const enabled = !YARD_OFF;
  const assetBase = base.replace(/\/data\/?$/, '/').replace(/\/?$/, '/');
  const dataBase = assetBase + 'data/';
  const texBase = assetBase + 'tex/';
  const root = new THREE.Group();
  root.name = 'V10CourtyardsGroup';
  parent.add(root);

  const byId = new Map();
  const mounted = new Map();
  const registeredLampComms = new Set();
  let packLoaded = false;
  let disposed = false;
  let lastNight = 0;

  // Shared procedural materials (0 B repo files)
  const plazaTex = makePaverTexture();
  const walkTex = makeWalkwayTexture();
  const lawnTex = makeLawnTexture();
  const plazaMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: plazaTex || undefined,
    roughness: 0.90,
    metalness: 0.02,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
    side: THREE.DoubleSide,
  });
  plazaMat.userData.wetKind = 'paving';
  const walkMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: walkTex || undefined,
    roughness: 0.88,
    metalness: 0.02,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
    side: THREE.DoubleSide,
  });
  walkMat.userData.wetKind = 'paving';
  const lawnMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: lawnTex || undefined,
    roughness: 0.96,
    metalness: 0.0,
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: 0,
    polygonOffsetUnits: 0,
    side: THREE.DoubleSide,
  });
  const copingMat = new THREE.MeshStandardMaterial({
    color: 0x9c968b,
    roughness: 0.76,
    metalness: 0.04,
  });
  const waterMat = new THREE.MeshStandardMaterial({
    color: 0x1a3848,
    roughness: 0.12,
    metalness: 0.25,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
    side: THREE.FrontSide,
  });
  const noticePosterTex = makeNoticePosterTexture();
  const noticePosterMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: noticePosterTex || undefined,
    roughness: 0.68,
    metalness: 0.0,
    side: THREE.FrontSide,
  });
  const noticePosterGeo = new THREE.PlaneGeometry(2.00, 1.04);
  noticePosterGeo.userData.shared = true;
  const hedgeCoreGeo = new THREE.BoxGeometry(1, 0.86, 0.78);
  hedgeCoreGeo.translate(0, 0.43, 0);
  hedgeCoreGeo.userData.shared = true;
  const hedgeCoreMat = new THREE.MeshStandardMaterial({
    color: 0x4c6b2c,
    roughness: 0.92,
    metalness: 0.0,
  });
  const bollardBodyGeo = new THREE.CylinderGeometry(0.11, 0.13, 1.05, 8);
  bollardBodyGeo.translate(0, 0.525, 0);
  bollardBodyGeo.userData.shared = true;
  const bollardHeadGeo = new THREE.CylinderGeometry(0.10, 0.10, 0.24, 8);
  bollardHeadGeo.translate(0, 1.08, 0);
  bollardHeadGeo.userData.shared = true;
  const bollardBodyMat = new THREE.MeshStandardMaterial({
    color: 0x2c3036,
    roughness: 0.45,
    metalness: 0.65,
  });
  const bollardHeadMat = new THREE.MeshStandardMaterial({
    color: 0xffe4b8,
    roughness: 0.25,
    metalness: 0.0,
    emissive: new THREE.Color(0xffb85c),
    emissiveIntensity: 0.0,
  });

  // Lazily activated existing 3D hedge strip controller (veg2.js -> hedge3.js leaf-sprig cards ≤ 55m)
  let hedgeCtrl = null;
  let hedgeCtrlP = null;
  function ensureHedgeCtrl() {
    if (!camera || disposed) return Promise.resolve(null);
    if (hedgeCtrl) return Promise.resolve(hedgeCtrl);
    if (hedgeCtrlP) return hedgeCtrlP;
    hedgeCtrlP = cityHedge(root, camera, { W: 55, maxSegs: 96 })
      .then((c) => { hedgeCtrl = c; return c; })
      .catch((e) => { console.warn('[v10courtyard] cityHedge', e); return null; });
    return hedgeCtrlP;
  }

  // Lazily loaded existing S3 courtyard structures (campus_atlas PBR, vertexColors: true, DoubleSide)
  const campusLoader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  let pavMat = null;
  const campusProtoCache = new Map();
  const campusProtoPending = new Map();
  function ensureCampusMat() {
    if (pavMat) return pavMat;
    const tl = new THREE.TextureLoader();
    const prep = (t, srgb) => {
      t.flipY = false;
      t.wrapS = THREE.ClampToEdgeWrapping;
      t.wrapT = THREE.ClampToEdgeWrapping;
      t.anisotropy = 4;
      if (srgb) t.colorSpace = THREE.SRGBColorSpace;
      t.needsUpdate = true;
      return t;
    };
    pavMat = new THREE.MeshStandardMaterial({ roughness: 1.0, metalness: 1.0, vertexColors: true, side: THREE.DoubleSide });
    pavMat.map = prep(tl.load(texBase + 'campus_atlas_c.webp'), true);
    pavMat.normalMap = prep(tl.load(texBase + 'campus_atlas_n.webp'), false);
    pavMat.normalScale = new THREE.Vector2(0.85, 0.85);
    const mr = prep(tl.load(texBase + 'campus_atlas_mr.webp'), false);
    pavMat.roughnessMap = mr;
    pavMat.metalnessMap = mr;
    return pavMat;
  }
  function loadCampusProto(rel) {
    if (!enabled || disposed) return Promise.resolve(null);
    if (campusProtoCache.has(rel)) return Promise.resolve(campusProtoCache.get(rel));
    if (campusProtoPending.has(rel)) return campusProtoPending.get(rel);
    const p = new Promise((resolve) => {
      try {
        const mat = ensureCampusMat();
        loadGLBCached(campusLoader, assetBase + rel).then(
          (gltf) => {
            gltf.scene.updateMatrixWorld(true);
            gltf.scene.traverse((o) => {
              if (!o.isMesh) return;
              const prev = o.material;
              o.material = mat;
              o.castShadow = true;
              o.receiveShadow = true;
              if (prev && prev !== mat && typeof prev.dispose === 'function') prev.dispose();
            });
            const box = new THREE.Box3().setFromObject(gltf.scene);
            const minY = Number.isFinite(box.min.y) ? box.min.y : 0;
            if (rel.includes('fu_mp_notice_board')) {
              const pFront = new THREE.Mesh(noticePosterGeo, noticePosterMat);
              pFront.position.set(0, 1.44, 0.108);
              pFront.castShadow = false;
              pFront.receiveShadow = true;
              const pBack = new THREE.Mesh(noticePosterGeo, noticePosterMat);
              pBack.position.set(0, 1.44, -0.108);
              pBack.rotation.y = Math.PI;
              pBack.castShadow = false;
              pBack.receiveShadow = true;
              gltf.scene.add(pFront, pBack);
            }
            const entry = { scene: gltf.scene, minY };
            if (V10_OPT) mergeGroupByMaterial(gltf.scene, { THREE });
            campusProtoCache.set(rel, entry);
            campusProtoPending.delete(rel);
            resolve(entry);
          }
        ).catch((err) => { console.warn('[v10courtyard] campus glb', rel, err); campusProtoPending.delete(rel); resolve(null); });
      } catch (e) {
        console.warn('[v10courtyard] campus init', rel, e);
        campusProtoPending.delete(rel);
        resolve(null);
      }
    });
    campusProtoPending.set(rel, p);
    return p;
  }
  const ensurePavilionProto = () => loadCampusProto('models/s3/s3_park_pavilion_set.glb');

  // Lazily loaded existing S3-10C micro-props (s3_microprops PBR, vertexColors: false, FrontSide)
  let mpMat = null;
  const mpProtoCache = new Map();
  const mpProtoPending = new Map();
  function ensureMpMat() {
    if (mpMat) return mpMat;
    const tl = new THREE.TextureLoader();
    const prep = (t, srgb) => {
      t.flipY = false;
      t.wrapS = THREE.ClampToEdgeWrapping;
      t.wrapT = THREE.ClampToEdgeWrapping;
      t.anisotropy = 4;
      if (srgb) t.colorSpace = THREE.SRGBColorSpace;
      t.needsUpdate = true;
      return t;
    };
    mpMat = new THREE.MeshStandardMaterial({ roughness: 1.0, metalness: 1.0, vertexColors: false, side: THREE.FrontSide });
    mpMat.map = prep(tl.load(texBase + 's3_microprops_c.webp'), true);
    mpMat.normalMap = prep(tl.load(texBase + 's3_microprops_n.webp'), false);
    mpMat.normalScale = new THREE.Vector2(0.85, 0.85);
    const mr = prep(tl.load(texBase + 's3_microprops_mr.webp'), false);
    mpMat.roughnessMap = mr;
    mpMat.metalnessMap = mr;
    return mpMat;
  }
  function loadMpProto(rel) {
    if (!enabled || disposed) return Promise.resolve(null);
    if (mpProtoCache.has(rel)) return Promise.resolve(mpProtoCache.get(rel));
    if (mpProtoPending.has(rel)) return mpProtoPending.get(rel);
    const p = new Promise((resolve) => {
      try {
        const mat = ensureMpMat();
        campusLoader.load(
          assetBase + rel,
          (gltf) => {
            gltf.scene.updateMatrixWorld(true);
            gltf.scene.traverse((o) => {
              if (!o.isMesh) return;
              const prev = o.material;
              o.material = mat;
              o.castShadow = true;
              o.receiveShadow = true;
              if (prev && prev !== mat && typeof prev.dispose === 'function') prev.dispose();
            });
            const box = new THREE.Box3().setFromObject(gltf.scene);
            const minY = Number.isFinite(box.min.y) ? box.min.y : 0;
            if (rel.includes('fu_mp_notice_board')) {
              const pFront = new THREE.Mesh(noticePosterGeo, noticePosterMat);
              pFront.position.set(0, 1.44, 0.108);
              pFront.castShadow = false;
              pFront.receiveShadow = true;
              const pBack = new THREE.Mesh(noticePosterGeo, noticePosterMat);
              pBack.position.set(0, 1.44, -0.108);
              pBack.rotation.y = Math.PI;
              pBack.castShadow = false;
              pBack.receiveShadow = true;
              gltf.scene.add(pFront, pBack);
            }
            const entry = { scene: gltf.scene, minY };
            if (V10_OPT) mergeGroupByMaterial(gltf.scene, { THREE });
            mpProtoCache.set(rel, entry);
            mpProtoPending.delete(rel);
            resolve(entry);
          },
          undefined,
          (err) => { console.warn('[v10courtyard] mp glb', rel, err); mpProtoPending.delete(rel); resolve(null); }
        );
      } catch (e) {
        console.warn('[v10courtyard] mp init', rel, e);
        mpProtoPending.delete(rel);
        resolve(null);
      }
    });
    mpProtoPending.set(rel, p);
    return p;
  }

  function publishStats() {
    let trees = 0, shrubs = 0, lamps = 0, paths = 0, hedges = 0, lawns = 0, pavilions = 0, props = 0;
    for (const r of mounted.values()) {
      trees += r.data.trees?.length || 0;
      shrubs += r.data.shrubs?.length || 0;
      lamps += r.data.lamps?.length || 0;
      paths += r.data.paths?.length || 0;
      hedges += r.data.hedges?.length || 0;
      lawns += r.data.lawns?.length || 0;
      props += r.data.props?.length || 0;
      if (r.data.pavilion) pavilions++;
    }
    if (typeof window !== 'undefined') {
      window.__v10YardStats = {
        enabled,
        loaded: packLoaded,
        active: mounted.size,
        trees,
        shrubs,
        lamps,
        paths,
        hedges,
        lawns,
        pavilions,
        props,
      };
    }
  }

  let isOnRoad = () => false;
  let isNearViaduct = () => false;
  const packPromise = enabled
    ? Promise.all([
        fetch(dataBase + 'v10_courtyards_pack.json').then((r) => (r.ok ? r.json() : null)),
        fetchJSONCached(dataBase + 'city_atlas.json').catch(() => null),
        fetchJSONCached(dataBase + 'roads.json').catch(() => null),
        fetchJSONCached(dataBase + 'viaducts.json').catch(() => null),
      ])
        .then(([j, atlasData, roadsData, viaductData]) => {
          if (disposed) return;
          if (atlasData || roadsData || viaductData) {
            const idx = buildRoadClearanceIndex(atlasData, roadsData, viaductData);
            if (idx.segCount > 0) isOnRoad = idx.isOnRoad;
            if (idx.viaductSegCount > 0) isNearViaduct = idx.isNearViaduct;
          }
          if (!j || !Array.isArray(j.communities)) return;
          for (const c of j.communities) byId.set(c.id, c);
          packLoaded = true;
          publishStats();
        })
        .catch((e) => console.warn('[v10courtyard] pack fetch', e))
    : Promise.resolve();

  async function populateTrees(rec, sampleGround) {
    for (const ref of rec.treeRefs) ref.userData?.veg2Release?.();
    rec.treeRefs = [];
    if (!camera || !renderer || !rec.data.trees?.length) return;
    const bySp = new Map();
    for (let i = 0; i < rec.data.trees.length; i++) {
      const [dx, dz, sp, sc] = rec.data.trees[i];
      if (!bySp.has(sp)) bySp.set(sp, []);
      const wx = rec.comm.cx + dx;
      const wz = rec.comm.cz + dz;
      if (isOnRoad(wx, wz, 0.8) || isNearViaduct(wx, wz, 3.4)) continue;
      const gy = sampleGround(wx, wz);
      bySp.get(sp).push([wx, gy, wz, detYaw(i + 17 + dx * 0.13 + dz * 0.07), sc]);
    }
    for (const [spIdx, pts] of bySp.entries()) {
      if (disposed || !mounted.has(rec.comm.id)) return;
      const tH = TREE_TARGET_H[spIdx] || 9.0;
      try {
        const entry = cityPool7(spIdx, { renderer, camera, scene, targetH: tH });
        if (entry) {
          const ref = entry.pool.cell(`v10y_${rec.comm.id}_${spIdx}`, pts, entry.scaleMul);
          rec.treeRefs.push(ref);
        }
      } catch (e) {
        console.warn('[v10courtyard] tree pool', spIdx, e);
      }
      // Yield between species so runtime impostor baking never starves the main thread
      await new Promise((r) => setTimeout(r, 0));
    }
  }

  async function populateShrubs(rec, sampleGround) {
    for (const sg of rec.shrubGroups) {
      sg.userData?.veg2Release?.();
      rec.group.remove(sg);
    }
    rec.shrubGroups = [];
    if (!camera || !rec.data.shrubs?.length) return;
    const byKind = new Map();
    for (let i = 0; i < rec.data.shrubs.length; i++) {
      const [dx, dz, kd, sc] = rec.data.shrubs[i];
      if (!byKind.has(kd)) byKind.set(kd, []);
      const wx = rec.comm.cx + dx;
      const wz = rec.comm.cz + dz;
      if (isOnRoad(wx, wz, 0.8)) continue;
      const gy = sampleGround(wx, wz);
      byKind.get(kd).push([wx, gy, wz, detYaw(i * 3.1 + dx * 0.2), sc]);
    }
    for (const [kd, pts] of byKind.entries()) {
      const kind = SHRUB_KINDS[kd] || 'daye_huangyang';
      try {
        const sg = await ballGroup(kind, pts, camera, { mul: 0.92, maxNear: 28 });
        if (disposed || !mounted.has(rec.comm.id)) {
          sg.userData?.veg2Release?.();
          continue;
        }
        sg.position.set(-rec.comm.cx, 0, -rec.comm.cz);
        rec.group.add(sg);
        rec.shrubGroups.push(sg);
      } catch (e) {
        console.warn('[v10courtyard] shrub group', kind, e);
      }
    }
  }

  async function populateHedges(rec, sampleGround) {
    const segs = rec.data.hedges || [];
    if (!segs.length) return;
    const ctrl = await ensureHedgeCtrl();
    if (!ctrl || disposed || !mounted.has(rec.comm.id)) return;
    const rows = [];
    for (const [ax, az, bx, bz] of segs) {
      const wax = rec.comm.cx + ax, waz = rec.comm.cz + az;
      const wbx = rec.comm.cx + bx, wbz = rec.comm.cz + bz;
      if (isOnRoad((wax + wbx) * 0.5, (waz + wbz) * 0.5, 0.8) || isOnRoad(wax, waz, 0.8) || isOnRoad(wbx, wbz, 0.8)) continue;
      rows.push([wax, sampleGround(wax, waz), waz, wbx, sampleGround(wbx, wbz), wbz]);
    }
    if (rows.length) ctrl.add(rec.comm.id, rows);
  }

  async function populatePavilion(rec, sampleGround) {
    if (rec.pavObj) {
      rec.group.remove(rec.pavObj);
      rec.pavObj = null;
    }
    if (!rec.data.pavilion) return;
    const proto = await ensurePavilionProto();
    if (!proto || disposed || !mounted.has(rec.comm.id)) return;
    const [dx, dz, yaw] = rec.data.pavilion;
    const gy = sampleGround(rec.comm.cx + dx, rec.comm.cz + dz);
    const inst = proto.scene.clone(true);
    inst.name = `v10_pavilion_${rec.comm.id}`;
    inst.position.set(dx, gy + 0.24 - proto.minY, dz);
    inst.rotation.y = yaw || 0;
    rec.group.add(inst);
    rec.pavObj = inst;
  }

  async function populateProps(rec, sampleGround) {
    if (rec.propsGrp) {
      rec.group.remove(rec.propsGrp);
      rec.propsGrp = null;
    }
    const items = rec.data.props || [];
    if (!items.length) return;
    const pGroup = new THREE.Group();
    pGroup.name = `V10YardProps_${rec.comm.id}`;
    const plaza = rec.data.plaza;
    const jobs = items.map(async ([kind, dx, dz, yaw]) => {
      let proto = null;
      if (kind === 0) proto = await loadMpProto('models/s3_microprops/fu_mp_stone_table_set.glb');
      else if (kind === 1) proto = await loadMpProto('models/s3_microprops/fu_mp_notice_board.glb');
      else if (kind === 2) proto = await loadCampusProto('models/s3/s3_ebike_shed.glb');
      if (!proto || disposed || !mounted.has(rec.comm.id)) return;
      if (isOnRoad(rec.comm.cx + dx, rec.comm.cz + dz, 0.8)) return;
      const inPlaza = plaza && Math.abs(dx - plaza.cx) <= plaza.hx && Math.abs(dz - plaza.cz) <= plaza.hz;
      const lift = inPlaza ? 0.24 : 0.02;
      const gy = sampleGround(rec.comm.cx + dx, rec.comm.cz + dz);
      const inst = proto.scene.clone(true);
      inst.position.set(dx, gy + lift - proto.minY, dz);
      inst.rotation.y = yaw || 0;
      pGroup.add(inst);
    });
    await Promise.all(jobs);
    if (disposed || !mounted.has(rec.comm.id)) return;
    if (V10_OPT && pGroup.children.length > 1) mergeGroupByMaterial(pGroup, { THREE });
    rec.group.add(pGroup);
    rec.propsGrp = pGroup;
  }

  function rebuildStaticMeshes(rec, sampleGround) {
    if (rec.staticGrp) {
      rec.staticGrp.traverse((o) => {
        if (o.isMesh && o.geometry && !o.geometry.userData?.shared) o.geometry.dispose();
      });
      rec.group.remove(rec.staticGrp);
    }
    const sg = new THREE.Group();
    sg.name = `V10YardStatic_${rec.comm.id}`;
    rec.staticGrp = sg;
    rec.group.add(sg);

    // 0) Feathered courtyard green-belt lawn pads (below walkways & light pools)
    if (rec.data.lawns?.length) {
      const lg = buildLawnsGeometry(rec.comm, rec.data.lawns, sampleGround, 0.035, isOnRoad);
      if (lg.attributes.position.count > 0) {
        const lm = new THREE.Mesh(lg, lawnMat);
        lm.receiveShadow = true;
        lm.castShadow = false;
        lm.renderOrder = 0;
        lm.name = `v10_lawns_${rec.comm.id}`;
        sg.add(lm);
      } else {
        lg.dispose();
      }
    }

    // 1) Central granite plaza + optional mirror pool + coping
    if (rec.data.plaza) {
      const pg = buildPlazaGeometry(rec.comm, rec.data.plaza, sampleGround);
      const pm = new THREE.Mesh(pg, plazaMat);
      pm.receiveShadow = true;
      pm.castShadow = false;
      pm.name = `v10_plaza_${rec.comm.id}`;
      sg.add(pm);

      if (rec.data.plaza.water) {
        const { wg, cg } = buildWaterAndCoping(rec.comm, rec.data.plaza.water, sampleGround);
        const wm = new THREE.Mesh(wg, waterMat);
        wm.receiveShadow = true;
        wm.name = `v10_water_${rec.comm.id}`;
        const cm = new THREE.Mesh(cg, copingMat);
        cm.receiveShadow = true;
        cm.castShadow = true;
        cm.name = `v10_coping_${rec.comm.id}`;
        sg.add(wm, cm);
      }
    }

    // 2) Slate-asphalt walkways ribbon with stone curbs
    if (rec.data.paths?.length) {
      const wg = buildWalkwaysGeometry(rec.comm, rec.data.paths, sampleGround, 0.068, 0.35, isOnRoad);
      if (wg.attributes.position.count > 0) {
        const wm = new THREE.Mesh(wg, walkMat);
        wm.receiveShadow = true;
        wm.castShadow = false;
        wm.name = `v10_walkways_${rec.comm.id}`;
        sg.add(wm);
      } else {
        wg.dispose();
      }
    }

    // 3) Clipped hedge core boxes (visible at mid/aerial range; leaf sprigs layer on ≤ 55m)
    const hedges = (rec.data.hedges || []).filter(([ax, az, bx, bz]) => {
      const wax = rec.comm.cx + ax, waz = rec.comm.cz + az;
      const wbx = rec.comm.cx + bx, wbz = rec.comm.cz + bz;
      return !isOnRoad((wax + wbx) * 0.5, (waz + wbz) * 0.5, 0.8)
        && !isOnRoad(wax, waz, 0.8)
        && !isOnRoad(wbx, wbz, 0.8);
    });
    if (hedges.length) {
      const imH = new THREE.InstancedMesh(hedgeCoreGeo, hedgeCoreMat, hedges.length);
      imH.castShadow = true;
      imH.receiveShadow = true;
      const mat4 = new THREE.Matrix4();
      const q = new THREE.Quaternion();
      const up = new THREE.Vector3(0, 1, 0);
      const p = new THREE.Vector3();
      const s = new THREE.Vector3();
      for (let i = 0; i < hedges.length; i++) {
        const [ax, az, bx, bz] = hedges[i];
        const mx = (ax + bx) * 0.5;
        const mz = (az + bz) * 0.5;
        const len = Math.max(1.0, Math.hypot(bx - ax, bz - az));
        const yaw = Math.atan2(-(bz - az), bx - ax);
        const gy = sampleGround(rec.comm.cx + mx, rec.comm.cz + mz);
        q.setFromAxisAngle(up, yaw);
        mat4.compose(p.set(mx, gy, mz), q, s.set(len, 1, 1));
        imH.setMatrixAt(i, mat4);
      }
      imH.instanceMatrix.needsUpdate = true;
      imH.name = `v10_hedge_cores_${rec.comm.id}`;
      sg.add(imH);
    }

    // 4) Bollard night lamps (instanced body + warm emissive head) + warmer/wider lightpool.js registration (once)
    const lamps = (rec.data.lamps || []).filter(([dx, dz]) => !isOnRoad(rec.comm.cx + dx, rec.comm.cz + dz, 0.8));
    if (lamps.length) {
      const imBody = new THREE.InstancedMesh(bollardBodyGeo, bollardBodyMat, lamps.length);
      const imHead = new THREE.InstancedMesh(bollardHeadGeo, bollardHeadMat, lamps.length);
      imBody.castShadow = true;
      imBody.receiveShadow = true;
      imHead.castShadow = false;
      imHead.receiveShadow = false;
      const mat4 = new THREE.Matrix4();
      const registerNow = !registeredLampComms.has(rec.comm.id);
      for (let i = 0; i < lamps.length; i++) {
        const [dx, dz, yaw] = lamps[i];
        const wx = rec.comm.cx + dx;
        const wz = rec.comm.cz + dz;
        const gy = sampleGround(wx, wz);
        mat4.makeTranslation(dx, gy, dz);
        imBody.setMatrixAt(i, mat4);
        imHead.setMatrixAt(i, mat4);
        if (registerNow) {
          addLampPool(wx, gy, wz, yaw || 0, { reach: 0, h: 5.4, k: 1.65, warm: true });
        }
      }
      if (registerNow) registeredLampComms.add(rec.comm.id);
      imBody.instanceMatrix.needsUpdate = true;
      imHead.instanceMatrix.needsUpdate = true;
      imBody.name = `v10_bollards_${rec.comm.id}`;
      imHead.name = `v10_bollard_heads_${rec.comm.id}`;
      sg.add(imBody, imHead);
    }
  }

  function groundSig(comm, data, fn) {
    let s = fn(comm.cx, comm.cz);
    if (data.plaza) s += fn(comm.cx + data.plaza.cx, comm.cz + data.plaza.cz);
    const ts = data.trees || [];
    if (ts.length) {
      const t0 = ts[0], t1 = ts[Math.floor(ts.length / 2)], t2 = ts[ts.length - 1];
      s += fn(comm.cx + t0[0], comm.cz + t0[1]) + fn(comm.cx + t1[0], comm.cz + t1[1]) + fn(comm.cx + t2[0], comm.cz + t2[1]);
    }
    return s;
  }

  function makeFastGround(sampleGround) {
    const cache = new Map();
    return (wx, wz) => {
      const qx = Math.round(wx * 0.25) * 4;
      const qz = Math.round(wz * 0.25) * 4;
      const k = `${qx},${qz}`;
      if (cache.has(k)) return cache.get(k);
      const y = sampleGround(qx, qz);
      cache.set(k, y);
      return y;
    };
  }

  async function mount(comm, sampleGround) {
    if (!enabled || disposed || mounted.has(comm.id)) return;
    await packPromise;
    if (disposed || mounted.has(comm.id)) return;
    const data = byId.get(comm.id);
    if (!data) return;

    const grp = new THREE.Group();
    grp.name = `V10Yard_${comm.id}`;
    grp.position.set(comm.cx, 0, comm.cz);
    root.add(grp);

    const fg = makeFastGround(sampleGround);
    const rec = { comm, data, group: grp, staticGrp: null, pavObj: null, propsGrp: null, treeRefs: [], shrubGroups: [], lastSig: groundSig(comm, data, fg), lastSyncMs: Date.now() };
    mounted.set(comm.id, rec);

    rebuildStaticMeshes(rec, fg);
    await Promise.all([
      populateTrees(rec, fg),
      populateShrubs(rec, fg),
      populateHedges(rec, fg),
      populatePavilion(rec, fg),
      populateProps(rec, fg),
    ]);
    publishStats();
  }

  function unmount(commId) {
    const rec = mounted.get(commId);
    if (!rec) return;
    for (const ref of rec.treeRefs) ref.userData?.veg2Release?.();
    rec.treeRefs = [];
    for (const sg of rec.shrubGroups) {
      sg.userData?.veg2Release?.();
      rec.group.remove(sg);
    }
    rec.shrubGroups = [];
    if (hedgeCtrl) hedgeCtrl.remove(commId);
    if (rec.pavObj) {
      rec.group.remove(rec.pavObj);
      rec.pavObj = null;
    }
    if (rec.propsGrp) {
      rec.group.remove(rec.propsGrp);
      rec.propsGrp = null;
    }
    if (rec.staticGrp) {
      rec.staticGrp.traverse((o) => {
        if (o.isMesh && o.geometry && !o.geometry.userData?.shared) o.geometry.dispose();
      });
    }
    root.remove(rec.group);
    mounted.delete(commId);
    publishStats();
  }

  function syncHeights(sampleGround) {
    if (!enabled || disposed) return;
    const now = Date.now();
    let fg = null;
    for (const rec of mounted.values()) {
      if (now - (rec.lastSyncMs || 0) < 1500) continue;
      if (!fg) fg = makeFastGround(sampleGround);
      const sig = groundSig(rec.comm, rec.data, fg);
      if (Math.abs(sig - rec.lastSig) <= 0.6) continue;
      rec.lastSig = sig;
      rec.lastSyncMs = now;
      rebuildStaticMeshes(rec, fg);
      populateTrees(rec, fg);
      populateShrubs(rec, fg);
      populateHedges(rec, fg);
      populatePavilion(rec, fg);
      populateProps(rec, fg);
    }
  }

  function update(night = 0) {
    if (!enabled || disposed) return;
    const n = Math.max(0, Math.min(1, Number.isFinite(night) ? night : 0));
    if (Math.abs(n - lastNight) > 0.005) {
      lastNight = n;
      bollardHeadMat.emissiveIntensity = n > 0.01 ? Math.pow(n, 0.65) * 3.6 : 0.0;
    }
  }

  function dispose() {
    if (disposed) return;
    disposed = true;
    for (const id of [...mounted.keys()]) unmount(id);
    parent.remove(root);
    plazaTex?.dispose?.();
    walkTex?.dispose?.();
    lawnTex?.dispose?.();
    plazaMat.dispose();
    walkMat.dispose();
    lawnMat.dispose();
    copingMat.dispose();
    waterMat.dispose();
    noticePosterTex?.dispose?.();
    noticePosterMat.dispose();
    noticePosterGeo.dispose();
    hedgeCoreGeo.dispose();
    hedgeCoreMat.dispose();
    bollardBodyGeo.dispose();
    bollardHeadGeo.dispose();
    bollardBodyMat.dispose();
    bollardHeadMat.dispose();
    if (pavMat) {
      pavMat.map?.dispose?.();
      pavMat.normalMap?.dispose?.();
      pavMat.roughnessMap?.dispose?.();
      pavMat.dispose?.();
    }
    if (mpMat) {
      mpMat.map?.dispose?.();
      mpMat.normalMap?.dispose?.();
      mpMat.roughnessMap?.dispose?.();
      mpMat.dispose?.();
    }
  }

  publishStats();
  return { ready: packPromise, mount, unmount, syncHeights, update, dispose, enabled };
}
