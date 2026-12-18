#!/usr/bin/env node
// Deterministic zero-collision placement generator for S3 10C 8-piece street micro-props.
// Reads s3_campus_pack.json, roads.json, buildings.json and emits app/public/data/s3_microprops_pack.json.
import fs from 'node:fs';
import path from 'node:path';

const REPO = path.resolve(import.meta.dirname, '..', '..');
const PUB = path.join(REPO, 'app', 'public');
const readJson = (rel) => JSON.parse(fs.readFileSync(path.join(PUB, rel), 'utf-8'));

const campus = readJson('data/s3_campus_pack.json');
const roads = readJson('data/roads.json');
const blds = readJson('data/buildings.json').b;

// Half-footprints (hw, hd) matching Blender 10C geometry bounds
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

function segDist(x, z, ax, az, bx, bz) {
  const ex = bx - ax;
  const ez = bz - az;
  const l2 = ex * ex + ez * ez || 1e-9;
  const t = Math.max(0, Math.min(1, ((x - ax) * ex + (z - az) * ez) / l2));
  return Math.hypot(x - ax - ex * t, z - az - ez * t);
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

// Spatial grid for roads (80m cells) & buildings (120m cells)
const R_CELL = 80;
const roadGrid = new Map();
const roadSegs = [];
for (const rd of roads) {
  const half = (rd.pw || rd.w || 6) / 2;
  for (let i = 0; i + 1 < rd.p.length; i++) {
    const [ax, az] = rd.p[i];
    const [bx, bz] = rd.p[i + 1];
    const idx = roadSegs.length;
    roadSegs.push([ax, az, bx, bz, half, rd.n || '']);
    const x0 = Math.floor((Math.min(ax, bx) - half - 12) / R_CELL);
    const x1 = Math.floor((Math.max(ax, bx) + half + 12) / R_CELL);
    const z0 = Math.floor((Math.min(az, bz) - half - 12) / R_CELL);
    const z1 = Math.floor((Math.max(az, bz) + half + 12) / R_CELL);
    for (let gx = x0; gx <= x1; gx++) {
      for (let gz = z0; gz <= z1; gz++) {
        const k = gx + ',' + gz;
        let arr = roadGrid.get(k);
        if (!arr) { arr = []; roadGrid.set(k, arr); }
        arr.push(idx);
      }
    }
  }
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

const placed = [];

function cornersOf(kind, x, z, yaw, pad = 0) {
  const [hw, hd] = HALF[kind];
  const w = hw + pad;
  const d = hd + pad;
  const c = Math.cos(yaw);
  const s = Math.sin(yaw);
  return [
    [-w, -d], [w, -d], [w, d], [-w, d], [0, 0],
  ].map(([lx, lz]) => [x + lx * c + lz * s, z - lx * s + lz * c]);
}

function nearestRoadInfo(x, z) {
  const gx = Math.floor(x / R_CELL);
  const gz = Math.floor(z / R_CELL);
  let bestMargin = Infinity;
  let bestSeg = null;
  for (let dx = -1; dx <= 1; dx++) {
    for (let dz = -1; dz <= 1; dz++) {
      const arr = roadGrid.get((gx + dx) + ',' + (gz + dz));
      if (!arr) continue;
      for (const si of arr) {
        const s = roadSegs[si];
        const m = segDist(x, z, s[0], s[1], s[2], s[3]) - s[4];
        if (m < bestMargin) { bestMargin = m; bestSeg = s; }
      }
    }
  }
  return { bestMargin, bestSeg };
}

function canPlace(kind, x, z, yaw) {
  if (z > 1530) return false;
  const [hw, hd] = HALF[kind];
  const r = Math.hypot(hw, hd);
  for (const [kx, kz, kr] of KEEPOUTS) {
    if (Math.hypot(x - kx, z - kz) < kr + r + 1.0) return false;
  }
  const pts = cornersOf(kind, x, z, yaw, 0.25);
  for (const [px, pz] of pts) {
    const { bestMargin } = nearestRoadInfo(px, pz);
    if (bestMargin < 2.05) return false;
    const bx = Math.floor(px / B_CELL);
    const bz = Math.floor(pz / B_CELL);
    for (let dx = -1; dx <= 1; dx++) {
      for (let dz = -1; dz <= 1; dz++) {
        const arr = bldGrid.get((bx + dx) + ',' + (bz + dz));
        if (!arr) continue;
        for (const bi of arr) {
          const b = bldList[bi];
          if (px < b.minX - 0.5 || px > b.maxX + 0.5 || pz < b.minZ - 0.5 || pz > b.maxZ + 0.5) continue;
          if (pip(px, pz, b.p)) return false;
        }
      }
    }
  }
  // Keep clear of parent S3 campus items
  for (const cp of campus.items) {
    const ch = campus.half[cp.kind] || [3, 2];
    const minSep = Math.hypot(ch[0], ch[1]) + r + 0.6;
    if (Math.hypot(x - cp.x, z - cp.z) < minSep) return false;
  }
  // Keep clear of sibling microprops
  for (const it of placed) {
    const ih = HALF[it.kind];
    const minSep = Math.hypot(ih[0], ih[1]) + r + 0.4;
    if (Math.hypot(x - it.x, z - it.z) < minSep) return false;
  }
  return true;
}

function tryAdd(kind, cx, cz, yawBase, extraOffsets = []) {
  const candidates = [
    [0, 0],
    ...extraOffsets,
    [Math.cos(yawBase) * 2.2, -Math.sin(yawBase) * 2.2],
    [-Math.cos(yawBase) * 2.2, Math.sin(yawBase) * 2.2],
    [Math.sin(yawBase) * 2.2, Math.cos(yawBase) * 2.2],
    [-Math.sin(yawBase) * 2.2, -Math.cos(yawBase) * 2.2],
    [Math.cos(yawBase) * 4.5, -Math.sin(yawBase) * 4.5],
    [-Math.cos(yawBase) * 4.5, Math.sin(yawBase) * 4.5],
  ];
  for (const [ox, oz] of candidates) {
    const x = +(cx + ox).toFixed(2);
    const z = +(cz + oz).toFixed(2);
    const yaw = +yawBase.toFixed(3);
    if (canPlace(kind, x, z, yaw)) {
      const id = `mp-${String(placed.length).padStart(3, '0')}`;
      placed.push({ id, kind, x, z, yaw });
      return placed[placed.length - 1];
    }
  }
  return null;
}

const kindCounts = Object.fromEntries(Object.keys(HALF).map((k) => [k, 0]));
const MAX_PER_KIND = 28;
function addCapped(kind, cx, cz, yawBase, extra = []) {
  if ((kindCounts[kind] || 0) >= MAX_PER_KIND) return null;
  const r = tryAdd(kind, cx, cz, yawBase, extra);
  if (r) kindCounts[kind]++;
  return r;
}

// 1. Place estate-gate & school-gate & park life clusters (balanced across all 8 kinds)
for (const cp of campus.items) {
  const c = Math.cos(cp.yaw);
  const s = Math.sin(cp.yaw);
  const tx = c, tz = -s;
  const bx = -s, bz = -c;
  if (cp.kind === 'estate_gate') {
    addCapped('parcel_locker', cp.x + tx * 8.2 + bx * 1.4, cp.z + tz * 8.2 + bz * 1.4, cp.yaw);
    addCapped('ebike_corral', cp.x - tx * 8.4 + bx * 1.4, cp.z - tz * 8.4 + bz * 1.4, cp.yaw);
    addCapped('notice_board', cp.x + tx * 11.8 + bx * 1.6, cp.z + tz * 11.8 + bz * 1.6, cp.yaw);
    addCapped('fire_hydrant', cp.x - tx * 11.4 + bx * 1.2, cp.z - tz * 11.4 + bz * 1.2, cp.yaw);
    addCapped('box_substation', cp.x + tx * 15.0 + bx * 2.2, cp.z + tz * 15.0 + bz * 2.2, cp.yaw);
  } else if (cp.kind === 'school_gate_court') {
    addCapped('ebike_corral', cp.x + tx * 8.6 + bx * 1.2, cp.z + tz * 8.6 + bz * 1.2, cp.yaw);
    addCapped('notice_board', cp.x - tx * 8.4 + bx * 1.2, cp.z - tz * 8.4 + bz * 1.2, cp.yaw);
    addCapped('fire_hydrant', cp.x + tx * 12.0 + bx * 1.0, cp.z + tz * 12.0 + bz * 1.0, cp.yaw);
  } else if (cp.kind === 'park_pavilion_set') {
    addCapped('stone_table_set', cp.x + tx * 6.2 + bx * 1.6, cp.z + tz * 6.2 + bz * 1.6, cp.yaw);
    addCapped('stone_table_set', cp.x - tx * 6.2 + bx * 1.6, cp.z - tz * 6.2 + bz * 1.6, cp.yaw + 0.5);
    addCapped('umbrella_stall', cp.x + tx * 10.2 + bx * 2.2, cp.z + tz * 10.2 + bz * 2.2, cp.yaw);
    addCapped('notice_board', cp.x + bx * 5.6, cp.z + bz * 5.6, cp.yaw);
    addCapped('etransit_restroom', cp.x - tx * 10.4, cp.z - tz * 10.4, cp.yaw);
  }
}

// 2. Place street corridor micro-props (box_substation, umbrella_stall, etransit_restroom, parcel_locker, ebike_corral, fire_hydrant)
const STREET_KINDS = ['box_substation', 'umbrella_stall', 'etransit_restroom', 'parcel_locker', 'ebike_corral', 'fire_hydrant'];
let skIdx = 0;
for (let si = 0; si < roadSegs.length && placed.length < 224; si += 5) {
  const [ax, az, bx, bz, half] = roadSegs[si];
  const len = Math.hypot(bx - ax, bz - az);
  if (len < 16 || half < 3.0) continue;
  const mx = (ax + bx) * 0.5;
  const mz = (az + bz) * 0.5;
  if (mx < -1450 || mx > 3100 || mz < -3400 || mz > 1200) continue;
  const dirYaw = Math.atan2(bx - ax, bz - az);
  const nx = Math.cos(dirYaw);
  const nz = -Math.sin(dirYaw);
  // Pick whichever side/kind has fewer placements so all 8 kinds stay evenly stocked
  const sortedKinds = [...STREET_KINDS].sort((a, b) => kindCounts[a] - kindCounts[b]);
  for (const kind of sortedKinds.slice(0, 2)) {
    if (kindCounts[kind] >= MAX_PER_KIND) continue;
    let added = false;
    for (const side of (skIdx % 2 === 0 ? [1, -1] : [-1, 1])) {
      for (const distOut of [half + 3.6, half + 5.2, half + 7.0]) {
        const faceYaw = side > 0 ? dirYaw - Math.PI * 0.5 : dirYaw + Math.PI * 0.5;
        if (addCapped(kind, mx + nx * side * distOut, mz + nz * side * distOut, faceYaw)) {
          added = true;
          break;
        }
      }
      if (added) break;
    }
    if (added) break;
  }
  skIdx++;
}

// Cap at clean 200 items max while keeping all 8 kinds
const finalItems = placed.slice(0, 210);
const byKind = {};
for (const it of finalItems) byKind[it.kind] = (byKind[it.kind] || 0) + 1;

const out = {
  v: 1,
  note: 'S3-10C procedural MIT street micro-props placement pack. World metres only; zero road/building overlap.',
  half: HALF,
  items: finalItems,
};

const outPath = path.join(PUB, 'data', 's3_microprops_pack.json');
fs.writeFileSync(outPath, JSON.stringify(out));
console.log(`WROTE ${outPath} (${(fs.statSync(outPath).size / 1024).toFixed(1)} KB, ${finalItems.length} items)`);
console.log('COUNTS:', byKind);

// Pick 3 rich clusters specifically featuring distinct groups: Estate, Park, Street Commercial
const findCluster = (targetKinds, preferKind, label) => {
  let best = null;
  let bestScore = -1;
  for (const a of finalItems) {
    if (preferKind && a.kind !== preferKind) continue;
    const nearby = finalItems.filter((b) => Math.hypot(b.x - a.x, b.z - a.z) < 28);
    const hitCount = targetKinds.filter((k) => nearby.some((b) => b.kind === k)).length;
    const totalClose = nearby.length;
    const score = hitCount * 100 + totalClose;
    if (score > bestScore) {
      bestScore = score;
      best = { anchor: a, hitKinds: targetKinds.filter((k) => nearby.some((b) => b.kind === k)), nearby: nearby.slice(0, 6) };
    }
  }
  console.log(`CLUSTER_${label}:`, JSON.stringify(best));
};
findCluster(['parcel_locker', 'ebike_corral', 'notice_board', 'fire_hydrant'], 'parcel_locker', 'ESTATE');
findCluster(['stone_table_set', 'notice_board', 'umbrella_stall'], 'stone_table_set', 'PARK');
findCluster(['umbrella_stall', 'box_substation', 'etransit_restroom'], 'umbrella_stall', 'STREET');
