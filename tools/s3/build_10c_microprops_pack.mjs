#!/usr/bin/env node
// Deterministic urban-planning placement generator for S3 10C 8-piece street micro-props.
// Enforces 7 real-world city rules using n0_g4.png surface mask, roads.json (gujie vs vehicular),
// master_plan_pack.json (cell.bs bus stops), s3_campus_pack.json (walls/gates/pavilions),
// buildings.json, and exact 2D OBB SAT separation checks.
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

const REPO = path.resolve(import.meta.dirname, '..', '..');
const PUB = path.join(REPO, 'app', 'public');
const readJson = (rel) => JSON.parse(fs.readFileSync(path.join(PUB, rel), 'utf-8'));

// Half-footprints (hw, hd) matching Blender 10C geometry bounds (front = +Z, long axis = X)
const HALF = {
  ebike_corral: [1.65, 0.65],
  parcel_locker: [1.40, 0.45],
  notice_board: [1.28, 0.25],
  fire_hydrant: [0.30, 0.30],
  box_substation: [1.48, 0.96],
  stone_table_set: [0.95, 0.95],
  umbrella_stall: [1.35, 1.35],
  etransit_restroom: [1.75, 0.92],
};

const KEEPOUTS = [
  [643.6, -1437.9, 125.0],
  [0.0, 0.0, 95.0],
  [790.0, 822.0, 180.0],
];

const SOFT_ROADS = new Set(['gujie', 'footway', 'path', 'steps', 'pedestrian', 'cycleway', 'track', 'bridleway']);
const N0_BOUNDS = { x0: -780, x1: 2400, z0: -2200, z1: 1520 };

// ── Pure-Node PNG decoder for n0_g4.png (RGB 8-bit, filter types 0-4) ────────
function paethPredictor(a, b, c) {
  const p = a + b - c;
  const pa = Math.abs(p - a);
  const pb = Math.abs(p - b);
  const pc = Math.abs(p - c);
  if (pa <= pb && pa <= pc) return a;
  if (pb <= pc) return b;
  return c;
}

function decodePngRgb(filePath) {
  const buf = fs.readFileSync(filePath);
  const sig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  if (!buf.subarray(0, 8).equals(sig)) throw new Error(`Not a PNG: ${filePath}`);
  let off = 8;
  let width = 0, height = 0, bitDepth = 0, colorType = 0;
  const idat = [];
  while (off < buf.length) {
    const len = buf.readUInt32BE(off);
    const type = buf.toString('ascii', off + 4, off + 8);
    const data = buf.subarray(off + 8, off + 8 + len);
    if (type === 'IHDR') {
      width = data.readUInt32BE(0);
      height = data.readUInt32BE(4);
      bitDepth = data[8];
      colorType = data[9];
    } else if (type === 'IDAT') {
      idat.push(data);
    } else if (type === 'IEND') {
      break;
    }
    off += 12 + len;
  }
  if (bitDepth !== 8 || (colorType !== 2 && colorType !== 6)) {
    throw new Error(`Unsupported PNG format: depth=${bitDepth}, colorType=${colorType}`);
  }
  const bpp = colorType === 6 ? 4 : 3;
  const stride = width * bpp;
  const raw = zlib.inflateSync(Buffer.concat(idat));
  const out = new Uint8Array(width * height * 3);
  const prevRow = new Uint8Array(stride);
  const curRow = new Uint8Array(stride);
  for (let y = 0; y < height; y++) {
    const rowStart = y * (stride + 1);
    const filter = raw[rowStart];
    for (let i = 0; i < stride; i++) {
      const x = raw[rowStart + 1 + i];
      const a = i >= bpp ? curRow[i - bpp] : 0;
      const b = prevRow[i];
      const c = i >= bpp ? prevRow[i - bpp] : 0;
      let v = x;
      if (filter === 1) v = (x + a) & 255;
      else if (filter === 2) v = (x + b) & 255;
      else if (filter === 3) v = (x + ((a + b) >> 1)) & 255;
      else if (filter === 4) v = (x + paethPredictor(a, b, c)) & 255;
      curRow[i] = v;
    }
    const dst = y * width * 3;
    for (let x = 0; x < width; x++) {
      out[dst + x * 3] = curRow[x * bpp];
      out[dst + x * 3 + 1] = curRow[x * bpp + 1];
      out[dst + x * 3 + 2] = curRow[x * bpp + 2];
    }
    prevRow.set(curRow);
  }
  return { width, height, data: out };
}

// ── Load data ────────────────────────────────────────────────────────────────
const world = readJson('data/world.json');
const G = world.ground;
const g4 = decodePngRgb(path.join(PUB, 'data/n0_g4.png'));
const campus = readJson('data/s3_campus_pack.json');
const roads = readJson('data/roads.json');
const blds = readJson('data/buildings.json').b;
const masterPlan = readJson('data/master_plan_pack.json');

function sampleG4(x, z) {
  if (x < G.x0 || x > G.x1 || z < G.z0 || z > G.z1) return null;
  const cx = Math.max(0, Math.min(g4.width - 1, Math.floor(((x - G.x0) / (G.x1 - G.x0)) * g4.width)));
  const cy = Math.max(0, Math.min(g4.height - 1, Math.floor(((z - G.z0) / (G.z1 - G.z0)) * g4.height)));
  const idx = (cy * g4.width + cx) * 3;
  return { r: g4.data[idx], g: g4.data[idx + 1], b: g4.data[idx + 2] };
}

// ── Geometry helpers (Three.js rotation.y: +Z = (sin, cos), +X = (cos, -sin)) ─
function frontVec(yaw) {
  return [Math.sin(yaw), Math.cos(yaw)];
}

function rightVec(yaw) {
  return [Math.cos(yaw), -Math.sin(yaw)];
}

function obbCorners(x, z, yaw, hw, hd) {
  const c = Math.cos(yaw);
  const s = Math.sin(yaw);
  return [
    [-hw, -hd], [hw, -hd], [hw, hd], [-hw, hd],
  ].map(([lx, lz]) => [x + lx * c + lz * s, z - lx * s + lz * c]);
}

function obbSamplePts(x, z, yaw, hw, hd) {
  return [...obbCorners(x, z, yaw, hw, hd), [x, z]];
}

function obbOverlap(ax, az, ayaw, ahw, ahd, bx, bz, byaw, bhw, bhd, gap = 0) {
  const ahwP = ahw + gap * 0.5;
  const ahdP = ahd + gap * 0.5;
  const bhwP = bhw + gap * 0.5;
  const bhdP = bhd + gap * 0.5;
  const dx = bx - ax;
  const dz = bz - az;
  const aR = rightVec(ayaw), aF = frontVec(ayaw);
  const bR = rightVec(byaw), bF = frontVec(byaw);
  const axes = [aR, aF, bR, bF];
  for (const [ux, uz] of axes) {
    const dist = Math.abs(dx * ux + dz * uz);
    const ra = ahwP * Math.abs(aR[0] * ux + aR[1] * uz) + ahdP * Math.abs(aF[0] * ux + aF[1] * uz);
    const rb = bhwP * Math.abs(bR[0] * ux + bR[1] * uz) + bhdP * Math.abs(bF[0] * ux + bF[1] * uz);
    if (dist > ra + rb) return false;
  }
  return true;
}

function segClosest(x, z, ax, az, bx, bz) {
  const ex = bx - ax;
  const ez = bz - az;
  const l2 = ex * ex + ez * ez || 1e-9;
  const t = Math.max(0, Math.min(1, ((x - ax) * ex + (z - az) * ez) / l2));
  const qx = ax + ex * t;
  const qz = az + ez * t;
  return { d: Math.hypot(x - qx, z - qz), qx, qz, t };
}

function pip(x, z, p) {
  let inside = false;
  for (let i = 0, j = p.length - 1; i < p.length; j = i++) {
    const [xi, zi] = p[i];
    const [xj, zj] = p[j];
    if ((zi > z) !== (zj > z) && x < ((xj - xi) * (z - zi)) / (zj - zi || 1e-12) + xi) inside = !inside;
  }
  return inside;
}

function normAngle(a) {
  let r = a % (Math.PI * 2);
  if (r > Math.PI) r -= Math.PI * 2;
  if (r < -Math.PI) r += Math.PI * 2;
  return r;
}

// ── Spatial indices: vehicular roads, gujie, buildings, campus, bus stops ────
const R_CELL = 80;
const vehRoadGrid = new Map();
const vehRoadSegs = [];
const allRoadGrid = new Map();
const allRoadSegs = [];
const gujieSegs = [];

for (const rd of roads) {
  const w = rd.pw ?? rd.w ?? 6;
  const half = w / 2;
  const isSoft = SOFT_ROADS.has(rd.c);
  if (rd.c === 'gujie') {
    for (let i = 0; i + 1 < rd.p.length; i++) {
      const [ax, az] = rd.p[i];
      const [bx, bz] = rd.p[i + 1];
      const len = Math.hypot(bx - ax, bz - az);
      if (len >= 1) gujieSegs.push({ ax, az, bx, bz, half, len, dx: (bx - ax) / len, dz: (bz - az) / len, n: rd.n || '盬街' });
    }
  }
  for (let i = 0; i + 1 < rd.p.length; i++) {
    const [ax, az] = rd.p[i];
    const [bx, bz] = rd.p[i + 1];
    const seg = [ax, az, bx, bz, half, rd.c || '', rd.n || ''];
    const x0 = Math.floor((Math.min(ax, bx) - half - 14) / R_CELL);
    const x1 = Math.floor((Math.max(ax, bx) + half + 14) / R_CELL);
    const z0 = Math.floor((Math.min(az, bz) - half - 14) / R_CELL);
    const z1 = Math.floor((Math.max(az, bz) + half + 14) / R_CELL);
    if (w >= 6 && !isSoft) {
      const idx = allRoadSegs.length;
      allRoadSegs.push(seg);
      for (let gx = x0; gx <= x1; gx++) {
        for (let gz = z0; gz <= z1; gz++) {
          const k = gx + ',' + gz;
          let arr = allRoadGrid.get(k);
          if (!arr) { arr = []; allRoadGrid.set(k, arr); }
          arr.push(idx);
        }
      }
    }
    if (!isSoft) {
      const idx = vehRoadSegs.length;
      vehRoadSegs.push(seg);
      for (let gx = x0; gx <= x1; gx++) {
        for (let gz = z0; gz <= z1; gz++) {
          const k = gx + ',' + gz;
          let arr = vehRoadGrid.get(k);
          if (!arr) { arr = []; vehRoadGrid.set(k, arr); }
          arr.push(idx);
        }
      }
    }
  }
}

function nearestVehRoad(x, z, searchCells = 1) {
  const gx = Math.floor(x / R_CELL);
  const gz = Math.floor(z / R_CELL);
  let bestMargin = Infinity;
  let bestInfo = null;
  for (let dx = -searchCells; dx <= searchCells; dx++) {
    for (let dz = -searchCells; dz <= searchCells; dz++) {
      const arr = vehRoadGrid.get((gx + dx) + ',' + (gz + dz));
      if (!arr) continue;
      for (const si of arr) {
        const s = vehRoadSegs[si];
        const cl = segClosest(x, z, s[0], s[1], s[2], s[3]);
        const margin = cl.d - s[4];
        if (margin < bestMargin) {
          bestMargin = margin;
          bestInfo = { margin, dist: cl.d, qx: cl.qx, qz: cl.qz, half: s[4], ax: s[0], az: s[1], bx: s[2], bz: s[3], c: s[5], n: s[6] };
        }
      }
    }
  }
  return bestInfo;
}

// Exact copy of orientTowardNearestRoad from app/src/modules/bgrade_interact.js
function orientTowardNearestRoad(x, z, rawYaw) {
  let yaw = rawYaw + Math.PI;
  const cx = Math.floor(x / R_CELL);
  const cz = Math.floor(z / R_CELL);
  let bestD2 = 28 * 28;
  let vx = 0, vz = 0;
  for (let dx = -1; dx <= 1; dx++) {
    for (let dz = -1; dz <= 1; dz++) {
      const arr = allRoadGrid.get((cx + dx) + ',' + (cz + dz));
      if (!arr) continue;
      for (const si of arr) {
        const s = allRoadSegs[si];
        const cl = segClosest(x, z, s[0], s[1], s[2], s[3]);
        const rx = cl.qx - x;
        const rz = cl.qz - z;
        const d2 = rx * rx + rz * rz;
        if (d2 > 0.01 && d2 < bestD2) {
          bestD2 = d2;
          vx = rx;
          vz = rz;
        }
      }
    }
  }
  if (vx !== 0 || vz !== 0) {
    const dot = Math.sin(yaw) * vx + Math.cos(yaw) * vz;
    if (dot < 0) yaw += Math.PI;
  }
  return normAngle(yaw);
}

const B_CELL = 120;
const bldGrid = new Map();
const bldList = [];
for (const b of blds) {
  const p = b.p;
  if (!p || p.length < 3) continue;
  let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
  for (const [bx, bz] of p) {
    if (bx < minX) minX = bx;
    if (bx > maxX) maxX = bx;
    if (bz < minZ) minZ = bz;
    if (bz > maxZ) maxZ = bz;
  }
  const idx = bldList.length;
  bldList.push({ p, minX, maxX, minZ, maxZ });
  const x0 = Math.floor((minX - 6) / B_CELL);
  const x1 = Math.floor((maxX + 6) / B_CELL);
  const z0 = Math.floor((minZ - 6) / B_CELL);
  const z1 = Math.floor((maxZ + 6) / B_CELL);
  for (let gx = x0; gx <= x1; gx++) {
    for (let gz = z0; gz <= z1; gz++) {
      const k = gx + ',' + gz;
      let arr = bldGrid.get(k);
      if (!arr) { arr = []; bldGrid.set(k, arr); }
      arr.push(idx);
    }
  }
}

function hitsBuilding(px, pz) {
  const bx = Math.floor(px / B_CELL);
  const bz = Math.floor(pz / B_CELL);
  for (let dx = -1; dx <= 1; dx++) {
    for (let dz = -1; dz <= 1; dz++) {
      const arr = bldGrid.get((bx + dx) + ',' + (bz + dz));
      if (!arr) continue;
      for (const bi of arr) {
        const b = bldList[bi];
        if (px < b.minX - 0.3 || px > b.maxX + 0.3 || pz < b.minZ - 0.3 || pz > b.maxZ + 0.3) continue;
        if (pip(px, pz, b.p)) return true;
      }
    }
  }
  return false;
}

function inN0(x, z) {
  return x >= N0_BOUNDS.x0 && x <= N0_BOUNDS.x1 && z >= N0_BOUNDS.z0 && z <= N0_BOUNDS.z1;
}

// Decode real N0 bus stops from master_plan_pack.json
const busStops = [];
for (const cell of Object.values(masterPlan.cells || {})) {
  const arr = cell.bs || [];
  for (let i = 0; i + 2 < arr.length; i += 3) {
    const x = +(arr[i] * 0.1).toFixed(2);
    const z = +(arr[i + 1] * 0.1).toFixed(2);
    const rawYaw = arr[i + 2] * 0.01;
    if (!inN0(x, z)) continue;
    const yaw = orientTowardNearestRoad(x, z, rawYaw);
    const nr = nearestVehRoad(x, z);
    const g4c = sampleG4(x, z);
    busStops.push({ x, z, rawYaw, yaw, nr, g4c });
  }
}

const gates = campus.items.filter((it) => it.kind === 'estate_gate' || it.kind === 'school_gate_court');
const walls = campus.items.filter((it) => it.kind === 'estate_wall_4m' && inN0(it.x, it.z));
const pavilions = campus.items.filter((it) => it.kind === 'park_pavilion_set' && inN0(it.x, it.z));

const placed = [];
const kindCounts = Object.fromEntries(Object.keys(HALF).map((k) => [k, 0]));

function distToNearest(arr, x, z) {
  let d = Infinity;
  for (const a of arr) {
    const cur = Math.hypot(x - a.x, z - a.z);
    if (cur < d) d = cur;
  }
  return d;
}

function canPlaceBase(kind, x, z, yaw, opts = {}) {
  if (!inN0(x, z)) return false;
  const [hw, hd] = HALF[kind];
  const r = Math.hypot(hw, hd);
  for (const [kx, kz, kr] of KEEPOUTS) {
    if (Math.hypot(x - kx, z - kz) < kr + r + 0.5) return false;
  }
  const pts = obbSamplePts(x, z, yaw, hw, hd);
  const minRoadMargin = opts.minRoadMargin ?? 1.80;
  const maxBareSoil = opts.maxBareSoil ?? 32;
  const requirePaved = opts.requirePaved ?? false;
  const requireHardPaved = opts.requireHardPaved ?? false;
  const disallowGrass = opts.disallowGrass ?? false;

  for (const [px, pz] of pts) {
    if (!inN0(px, pz)) return false;
    const rgb = sampleG4(px, pz);
    if (!rgb || rgb.b > maxBareSoil) return false;
    if (disallowGrass && rgb.g > 32) return false;
    if (requirePaved && rgb.r < 140) return false;
    if (requireHardPaved && (rgb.r < 220 || rgb.g !== 0 || rgb.b !== 0)) return false;
    const nr = nearestVehRoad(px, pz);
    if (nr && nr.margin < minRoadMargin) return false;
    if (hitsBuilding(px, pz)) return false;
  }
  // Check bus stop physical shelter footprint clearance (unless explicitly anchoring beside one outside shelter OBB)
  for (const bs of busStops) {
    const minSep = opts.busStopSep ?? 6.0;
    if (Math.hypot(x - bs.x, z - bs.z) < minSep) return false;
  }
  // Check campus items via exact 2D OBB SAT
  for (const cp of campus.items) {
    if (Math.hypot(x - cp.x, z - cp.z) > 12) continue;
    const [chw, chd] = campus.half[cp.kind] || [3, 2];
    const gap = cp.kind === 'estate_wall_4m' ? 0.08 : (opts.campusGap ?? 0.45);
    if (obbOverlap(x, z, yaw, hw, hd, cp.x, cp.z, cp.yaw, chw, chd, gap)) return false;
  }
  // Check sibling microprops via exact 2D OBB SAT
  for (const it of placed) {
    if (Math.hypot(x - it.x, z - it.z) > 10) continue;
    const [ihw, ihd] = HALF[it.kind];
    if (obbOverlap(x, z, yaw, hw, hd, it.x, it.z, it.yaw, ihw, ihd, opts.siblingGap ?? 0.45)) return false;
  }
  return true;
}

function addItem(kind, x, z, yaw, meta = {}) {
  const it = {
    id: `mp-${String(placed.length).padStart(3, '0')}`,
    kind,
    x: +x.toFixed(2),
    z: +z.toFixed(2),
    yaw: +normAngle(yaw).toFixed(3),
    ...meta,
  };
  placed.push(it);
  kindCounts[kind]++;
  return it;
}

function roadFacingWallNormal(wall) {
  // Choose wall.yaw or wall.yaw + PI so +Z points toward nearest vehicular road
  const nr = nearestVehRoad(wall.x, wall.z);
  const f1 = frontVec(wall.yaw);
  if (!nr) return wall.yaw;
  const vx = nr.qx - wall.x;
  const vz = nr.qz - wall.z;
  const dot = f1[0] * vx + f1[1] * vz;
  return dot >= 0 ? wall.yaw : normAngle(wall.yaw + Math.PI);
}

// ── RULE 1: umbrella_stall — ONLY along 盬街 (c==='gujie') edges, facing inward ─
const GUJIE_TARGET = 20;
const gujieLongSegs = gujieSegs.filter((s) => s.len >= 120).sort((a, b) => b.len - a.len);
for (const seg of gujieLongSegs) {
  // Right normal of direction (dx, dz) is (dz, -dx)
  const rnx = seg.dz;
  const rnz = -seg.dx;
  let stepIdx = 0;
  for (let d = 16; d < seg.len - 16 && kindCounts.umbrella_stall < GUJIE_TARGET; d += 26) {
    const cx = seg.ax + seg.dx * d;
    const cz = seg.az + seg.dz * d;
    const sides = stepIdx % 2 === 0 ? [1, -1] : [-1, 1];
    for (const side of sides) {
      if (kindCounts.umbrella_stall >= GUJIE_TARGET) break;
      const px = cx + rnx * side * 5.0;
      const pz = cz + rnz * side * 5.0;
      // Face strictly inward toward Gujie centerline: (-rnx*side, -rnz*side)
      const faceYaw = Math.atan2(-rnx * side, -rnz * side);
      const minSpacingOk = placed.filter((p) => p.kind === 'umbrella_stall').every((p) => Math.hypot(p.x - px, p.z - pz) >= 14);
      if (!minSpacingOk) continue;
      if (canPlaceBase('umbrella_stall', px, pz, faceYaw, { minRoadMargin: 2.8, maxBareSoil: 32, campusGap: 0.6 })) {
        addItem('umbrella_stall', px, pz, faceYaw);
      }
    }
    stepIdx++;
  }
}

// ── RULE 2: etransit_restroom — ONLY beside real N0 cell.bs bus stops ────────
const BUS_TARGET = 18;
// Prioritize fully paved (r >= 140) bus stops near N0 core first
const sortedBusStops = [...busStops].sort((a, b) => {
  const pa = a.g4c && a.g4c.r >= 140 && a.g4c.b <= 32 ? 0 : 1;
  const pb = b.g4c && b.g4c.r >= 140 && b.g4c.b <= 32 ? 0 : 1;
  if (pa !== pb) return pa - pb;
  return Math.hypot(a.x, a.z + 300) - Math.hypot(b.x, b.z + 300);
});
const pairedBusStops = [];
for (const bs of sortedBusStops) {
  if (kindCounts.etransit_restroom >= BUS_TARGET) break;
  const [rx, rz] = rightVec(bs.yaw);
  const [fx, fz] = frontVec(bs.yaw);
  let placedHere = false;
  for (const side of [1, -1]) {
    for (const tang of [4.6, 5.4, 6.2, 7.0]) {
      for (const back of [0.0, 0.7, 1.4, 2.0, 3.2, 4.5, 5.4, 6.0, 6.5]) {
        const px = bs.x + rx * side * tang - fx * back;
        const pz = bs.z + rz * side * tang - fz * back;
        const distBs = Math.hypot(px - bs.x, pz - bs.z);
        if (distBs < 4.5 || distBs > 9.0) continue;
        const nr = nearestVehRoad(px, pz);
        if (!nr) continue;
        const dot = fx * (nr.qx - px) + fz * (nr.qz - pz);
        const lenV = Math.hypot(nr.qx - px, nr.qz - pz) || 1;
        if (dot / lenV < 0.65) continue;
        if (canPlaceBase('etransit_restroom', px, pz, bs.yaw, {
          minRoadMargin: 1.80,
          maxBareSoil: 32,
          disallowGrass: true,
          busStopSep: 4.5,
        })) {
          const item = addItem('etransit_restroom', px, pz, bs.yaw);
          pairedBusStops.push({ bs, etransit: item });
          placedHere = true;
          break;
        }
      }
      if (placedHere) break;
    }
    if (placedHere) break;
  }
}

// ── RULE 3: parcel_locker & notice_board — flush against real estate_wall_4m ─
const LOCKER_TARGET = 26;
const NOTICE_TARGET = 26;
const wallsByParent = new Map();
for (const w of walls) {
  const k = w.parent || '__none__';
  if (!wallsByParent.has(k)) wallsByParent.set(k, []);
  wallsByParent.get(k).push(w);
}

// Prefer paved estate gates near N0 core with 2 flanking walls (locker on one wall, notice on the other)
const wallCandidates = [];
const gateList = [...campus.items]
  .filter((it) => it.kind === 'estate_gate' && inN0(it.x, it.z))
  .sort((a, b) => Math.hypot(a.x - 100, a.z + 400) - Math.hypot(b.x - 100, b.z + 400));

const usedWalls = new Set();
const estateShowcaseHits = [];

for (const g of gateList) {
  const ws = wallsByParent.get(g.id) || [];
  if (ws.length >= 2) {
    const w0 = ws[0];
    const w1 = ws[1];
    const pair = [
      { wall: w0, kind: 'parcel_locker', offset: 0.86 },
      { wall: w1, kind: 'notice_board', offset: 0.66 },
    ];
    let hitKinds = [];
    for (const { wall, kind, offset } of pair) {
      if (usedWalls.has(wall.id)) continue;
      if (kind === 'parcel_locker' && kindCounts.parcel_locker >= LOCKER_TARGET) continue;
      if (kind === 'notice_board' && kindCounts.notice_board >= NOTICE_TARGET) continue;
      const yaw = roadFacingWallNormal(wall);
      const [fx, fz] = frontVec(yaw);
      const px = wall.x + fx * offset;
      const pz = wall.z + fz * offset;
      if (canPlaceBase(kind, px, pz, yaw, { minRoadMargin: 1.80, maxBareSoil: 32, requirePaved: true })) {
        const it = addItem(kind, px, pz, yaw);
        usedWalls.add(wall.id);
        hitKinds.push(it);
      }
    }
    if (hitKinds.length === 2) {
      estateShowcaseHits.push({ gate: g, walls: [w0, w1], items: hitKinds });
    }
  }
}

// Fill remaining locker / notice_board quotas on other paved N0 estate_wall_4m segments
const remWalls = walls
  .filter((w) => !usedWalls.has(w.id))
  .sort((a, b) => Math.hypot(a.x - 100, a.z + 400) - Math.hypot(b.x - 100, b.z + 400));
for (const wall of remWalls) {
  if (kindCounts.parcel_locker >= LOCKER_TARGET && kindCounts.notice_board >= NOTICE_TARGET) break;
  const kind = kindCounts.parcel_locker <= kindCounts.notice_board ? 'parcel_locker' : 'notice_board';
  const target = kind === 'parcel_locker' ? LOCKER_TARGET : NOTICE_TARGET;
  if (kindCounts[kind] >= target) continue;
  const offset = kind === 'parcel_locker' ? 0.86 : 0.66;
  const yaw = roadFacingWallNormal(wall);
  const [fx, fz] = frontVec(yaw);
  const px = wall.x + fx * offset;
  const pz = wall.z + fz * offset;
  if (canPlaceBase(kind, px, pz, yaw, { minRoadMargin: 1.80, maxBareSoil: 32, requirePaved: true })) {
    addItem(kind, px, pz, yaw);
    usedWalls.add(wall.id);
  }
}

// ── RULE 4: box_substation — strictly >= 15 m from ALL estate/school gates ───
const SUB_TARGET = 18;
// Pass A: tucked against distant/side estate_wall_4m segments (>= 15 m from any gate)
for (const wall of remWalls) {
  if (kindCounts.box_substation >= SUB_TARGET) break;
  if (usedWalls.has(wall.id)) continue;
  const yaw = roadFacingWallNormal(wall);
  const [fx, fz] = frontVec(yaw);
  const px = wall.x + fx * 1.42;
  const pz = wall.z + fz * 1.42;
  if (distToNearest(gates, px, pz) < 15.0) continue;
  if (distToNearest(busStops, px, pz) < 10.0) continue;
  if (canPlaceBase('box_substation', px, pz, yaw, { minRoadMargin: 2.2, maxBareSoil: 32, requirePaved: true, busStopSep: 10.0 })) {
    addItem('box_substation', px, pz, yaw);
    usedWalls.add(wall.id);
  }
}
// Pass B: paved arterial sidewalk setback corners (>= 15 m from any gate, >= 10 m from any bus stop)
for (let si = 0; si < vehRoadSegs.length && kindCounts.box_substation < SUB_TARGET; si += 7) {
  const [ax, az, bx, bz, half, cls] = vehRoadSegs[si];
  if (half < 5.0 || cls === 'motorway' || cls === 'trunk_link') continue;
  const len = Math.hypot(bx - ax, bz - az);
  if (len < 30) continue;
  const mx = (ax + bx) * 0.5;
  const mz = (az + bz) * 0.5;
  if (!inN0(mx, mz)) continue;
  const dirYaw = Math.atan2(bx - ax, bz - az);
  const rnx = Math.cos(dirYaw);
  const rnz = -Math.sin(dirYaw);
  for (const side of [1, -1]) {
    const px = mx + rnx * side * (half + 4.2);
    const pz = mz + rnz * side * (half + 4.2);
    const faceYaw = Math.atan2(-rnx * side, -rnz * side);
    if (distToNearest(gates, px, pz) < 15.0) continue;
    if (distToNearest(busStops, px, pz) < 10.0) continue;
    if (placed.filter((p) => p.kind === 'box_substation').some((p) => Math.hypot(p.x - px, p.z - pz) < 80)) continue;
    if (canPlaceBase('box_substation', px, pz, faceYaw, { minRoadMargin: 2.2, maxBareSoil: 32, requirePaved: true, busStopSep: 10.0 })) {
      addItem('box_substation', px, pz, faceYaw);
      break;
    }
  }
}

// ── RULE 5: ebike_corral — parallel to road, clear of gates/bus/hydrants ─────
const CORRAL_TARGET = 24;
function tryPlaceRoadParallelCorral(cx, cz, preferSide = null, opts = {}) {
  const nr = nearestVehRoad(cx, cz);
  if (!nr) return null;
  const segLen = Math.hypot(nr.bx - nr.ax, nr.bz - nr.az) || 1;
  const tdx = (nr.bx - nr.ax) / segLen;
  const tdz = (nr.bz - nr.az) / segLen;
  // Project center onto road axis, then offset perpendicular
  const vx = cx - nr.qx;
  const vz = cz - nr.qz;
  const curDist = Math.hypot(vx, vz) || 1;
  const nx = vx / curDist;
  const nz = vz / curDist;
  const faceYaw = Math.atan2(-nx, -nz);
  for (const tang of (opts.tangOffsets ?? [0, 8, -8, 12, -12, 16, -16])) {
    for (const setback of [2.45, 2.15, 2.75, 1.95]) {
      const px = nr.qx + tdx * tang + nx * (nr.half + setback);
      const pz = nr.qz + tdz * tang + nz * (nr.half + setback);
      // Verify closest corner margin in [1.15, 2.60]
      const corners = obbCorners(px, pz, faceYaw, HALF.ebike_corral[0], HALF.ebike_corral[1]);
      let minM = Infinity;
      for (const [qx, qz] of corners) {
        const cnr = nearestVehRoad(qx, qz);
        if (cnr && cnr.margin < minM) minM = cnr.margin;
      }
      if (minM < 1.15 || minM > 2.60) continue;
      if (distToNearest(gates, px, pz) < 6.0) continue;
      if (distToNearest(busStops, px, pz) < 8.0) continue;
      if (placed.filter((p) => p.kind === 'fire_hydrant').some((p) => Math.hypot(p.x - px, p.z - pz) < 4.5)) continue;
      if (placed.filter((p) => p.kind === 'ebike_corral').some((p) => Math.hypot(p.x - px, p.z - pz) < 18)) continue;
      if (canPlaceBase('ebike_corral', px, pz, faceYaw, {
        minRoadMargin: 1.15,
        maxBareSoil: 32,
        disallowGrass: true,
        requirePaved: opts.requirePaved ?? true,
        busStopSep: 8.0,
      })) {
        return addItem('ebike_corral', px, pz, faceYaw);
      }
    }
  }
  return null;
}

// First seed ebike_corral neatly beside our best estate gate wall clusters (7-18 m down the curb)
for (const esc of estateShowcaseHits) {
  if (kindCounts.ebike_corral >= CORRAL_TARGET) break;
  const g = esc.gate;
  const [rx, rz] = rightVec(g.yaw);
  for (const dir of [1, -1]) {
    const it = tryPlaceRoadParallelCorral(g.x + rx * dir * 13.5, g.z + rz * dir * 13.5, dir, {
      tangOffsets: [0, 3 * dir, 6 * dir, -2 * dir],
      requirePaved: true,
    });
    if (it) {
      esc.corral = it;
      break;
    }
  }
}

// Then scatter across paved N0 estate/school/arterial corridors
for (const g of gateList) {
  if (kindCounts.ebike_corral >= CORRAL_TARGET) break;
  const [rx, rz] = rightVec(g.yaw);
  tryPlaceRoadParallelCorral(g.x + rx * 14, g.z + rz * 14, 1, { tangOffsets: [0, 4, -4], requirePaved: true });
}
for (let si = 0; si < vehRoadSegs.length && kindCounts.ebike_corral < CORRAL_TARGET; si += 6) {
  const [ax, az, bx, bz, half, cls] = vehRoadSegs[si];
  if (half < 3.5 || cls === 'motorway') continue;
  const len = Math.hypot(bx - ax, bz - az);
  if (len < 24) continue;
  const mx = (ax + bx) * 0.5;
  const mz = (az + bz) * 0.5;
  if (!inN0(mx, mz)) continue;
  const dirYaw = Math.atan2(bx - ax, bz - az);
  const rnx = Math.cos(dirYaw);
  const rnz = -Math.sin(dirYaw);
  tryPlaceRoadParallelCorral(mx + rnx * (half + 2.5), mz + rnz * (half + 2.5), 1, { tangOffsets: [0], requirePaved: true });
}

// ── RULE 6: fire_hydrant — curb utility strip (0.85–1.25 m from road edge) ───
const HYDRANT_TARGET = 26;
function tryPlaceCurbHydrant(cx, cz) {
  const nr = nearestVehRoad(cx, cz);
  if (!nr) return null;
  const vx = cx - nr.qx;
  const vz = cz - nr.qz;
  const d = Math.hypot(vx, vz) || 1;
  const nx = vx / d;
  const nz = vz / d;
  const faceYaw = Math.atan2(-nx, -nz);
  for (const offset of [1.02, 0.92, 1.15]) {
    const px = nr.qx + nx * (nr.half + offset);
    const pz = nr.qz + nz * (nr.half + offset);
    const cnr = nearestVehRoad(px, pz);
    if (!cnr || cnr.margin < 0.85 || cnr.margin > 1.25) continue;
    const corners = obbCorners(px, pz, faceYaw, HALF.fire_hydrant[0], HALF.fire_hydrant[1]);
    let minM = Infinity;
    for (const [qx, qz] of corners) {
      const m = nearestVehRoad(qx, qz)?.margin ?? Infinity;
      if (m < minM) minM = m;
    }
    if (minM < 0.50) continue;
    if (distToNearest(gates, px, pz) < 6.0) continue;
    if (distToNearest(busStops, px, pz) < 6.0) continue;
    if (placed.filter((p) => p.kind === 'ebike_corral').some((p) => Math.hypot(p.x - px, p.z - pz) < 4.5)) continue;
    if (placed.filter((p) => p.kind === 'etransit_restroom').some((p) => Math.hypot(p.x - px, p.z - pz) < 4.5)) continue;
    if (placed.filter((p) => p.kind === 'fire_hydrant').some((p) => Math.hypot(p.x - px, p.z - pz) < 22)) continue;
    if (canPlaceBase('fire_hydrant', px, pz, faceYaw, {
      minRoadMargin: 0.50,
      maxBareSoil: 32,
      disallowGrass: true,
      busStopSep: 6.0,
    })) {
      return addItem('fire_hydrant', px, pz, faceYaw);
    }
  }
  return null;
}

// Seed hydrants organically down the curb near our showcase estate clusters & bus stops
for (const esc of estateShowcaseHits) {
  if (!esc.corral) continue;
  const g = esc.gate;
  const [rx, rz] = rightVec(g.yaw);
  for (const dist of [19, -11, 23, -15]) {
    const h = tryPlaceCurbHydrant(g.x + rx * dist, g.z + rz * dist);
    if (h) { esc.hydrant = h; break; }
  }
}
for (const pbs of pairedBusStops.slice(0, 6)) {
  if (kindCounts.fire_hydrant >= HYDRANT_TARGET) break;
  const [rx, rz] = rightVec(pbs.bs.yaw);
  for (const dist of [-9.5, 13.5, -12.5, 16.0]) {
    const h = tryPlaceCurbHydrant(pbs.bs.x + rx * dist, pbs.bs.z + rz * dist);
    if (h) { pbs.hydrant = h; break; }
  }
}
for (let si = 0; si < vehRoadSegs.length && kindCounts.fire_hydrant < HYDRANT_TARGET; si += 5) {
  const [ax, az, bx, bz, half, cls] = vehRoadSegs[si];
  if (half < 3.5 || cls === 'motorway') continue;
  const len = Math.hypot(bx - ax, bz - az);
  if (len < 24) continue;
  const mx = (ax + bx) * 0.5;
  const mz = (az + bz) * 0.5;
  if (!inN0(mx, mz)) continue;
  const dirYaw = Math.atan2(bx - ax, bz - az);
  const rnx = Math.cos(dirYaw);
  const rnz = -Math.sin(dirYaw);
  tryPlaceCurbHydrant(mx + rnx * (half + 1.05), mz + rnz * (half + 1.05));
}

// ── RULE 7: stone_table_set — STRICTLY inside crisp paved park_pavilion_set ──
const TABLE_TARGET = 24;
const pavShowcase = [];
const sortedPavilions = [...pavilions].sort((a, b) => Math.hypot(a.x - 400, a.z + 600) - Math.hypot(b.x - 400, b.z + 600));
for (const pav of sortedPavilions) {
  if (kindCounts.stone_table_set >= TABLE_TARGET) break;
  const [rx, rz] = rightVec(pav.yaw);
  const [fx, fz] = frontVec(pav.yaw);
  const hits = [];
  // Two symmetric candidates inside [4.6, 5.8] m from pavilion center, keeping clear of pavilion front stairs
  const localCands = [
    [5.35, -0.8],
    [-5.35, -0.8],
    [5.35, 1.1],
    [-5.35, 1.1],
    [0.0, -5.2],
    [0.0, 5.2],
  ];
  for (const [lx, lz] of localCands) {
    if (hits.length >= 2 || kindCounts.stone_table_set >= TABLE_TARGET) break;
    const px = pav.x + rx * lx + fx * lz;
    const pz = pav.z + rz * lx + fz * lz;
    const dist = Math.hypot(px - pav.x, pz - pav.z);
    if (dist < 4.6 || dist > 5.8) continue;
    // Extra 4 outer halo probes at +-1.2 m MUST all be crisp solid paving (R>=220, G=0, B=0)
    const haloOk = [[-1.2, 0], [1.2, 0], [0, -1.2], [0, 1.2]].every(([hx, hz]) => {
      const rgb = sampleG4(px + hx, pz + hz);
      return rgb && rgb.r >= 220 && rgb.g === 0 && rgb.b === 0;
    });
    if (!haloOk) continue;
    if (canPlaceBase('stone_table_set', px, pz, pav.yaw, {
      minRoadMargin: 2.2,
      maxBareSoil: 0,
      disallowGrass: true,
      requireHardPaved: true,
      campusGap: 0.90,
      siblingGap: 1.5,
    })) {
      hits.push(addItem('stone_table_set', px, pz, pav.yaw));
    }
  }
  if (hits.length >= 2) {
    pavShowcase.push({ pav, tables: hits });
  }
}

const out = {
  v: 2,
  note: 'S3-10C reworked procedural MIT street micro-props placement pack. Enforces 7 real urban planning rules + n0_g4.png zero bare-soil guarantee. World metres only; zero PII.',
  half: HALF,
  items: placed,
};

const outPath = path.join(PUB, 'data', 's3_microprops_pack.json');
fs.writeFileSync(outPath, JSON.stringify(out));
console.log(`WROTE ${outPath} (${(fs.statSync(outPath).size / 1024).toFixed(1)} KB, ${placed.length} items)`);
console.log('COUNTS:', kindCounts);

// ── Emit showcase cluster diagnostics for the 4 urban-scene verification pairs ─
const gujiePlaced = placed.filter((p) => p.kind === 'umbrella_stall');
console.log('SHOWCASE_01_GUJIE:', JSON.stringify(gujiePlaced.slice(0, 6)));
console.log('SHOWCASE_02_BUS:', JSON.stringify(pairedBusStops.slice(0, 5).map((p) => ({
  bs: { x: p.bs.x, z: p.bs.z, yaw: +p.bs.yaw.toFixed(3), g4: p.bs.g4c },
  etransit: p.etransit,
  hydrant: p.hydrant || null,
}))));
const bestEstates = estateShowcaseHits
  .sort((a, b) => ((b.corral ? 2 : 0) + (b.hydrant ? 1 : 0)) - ((a.corral ? 2 : 0) + (a.hydrant ? 1 : 0)))
  .slice(0, 4);
console.log('SHOWCASE_03_ESTATE:', JSON.stringify(bestEstates.map((e) => ({
  gate: { id: e.gate.id, name: e.gate.name, x: e.gate.x, z: e.gate.z, yaw: e.gate.yaw },
  walls: e.walls.map((w) => ({ id: w.id, x: w.x, z: w.z, yaw: w.yaw })),
  items: e.items,
  corral: e.corral || null,
  hydrant: e.hydrant || null,
  nearestSubstationDist: +Math.min(...placed.filter((p) => p.kind === 'box_substation').map((p) => Math.hypot(p.x - e.gate.x, p.z - e.gate.z))).toFixed(1),
}))));
console.log('SHOWCASE_04_PARK:', JSON.stringify(pavShowcase.slice(0, 4).map((p) => ({
  pav: { id: p.pav.id, name: p.pav.name, x: p.pav.x, z: p.pav.z, yaw: p.pav.yaw },
  tables: p.tables,
}))));
