// modules/urban_lot_infill.js — 3D infill for bare urban block interiors in N0 (?lotinfill=0 off).
// Pure MIT runtime module: 0 new binary files, 0 dynamic lights, merged static materials + single instanced tree group.
// Generates surface parking courts (A), pocket courtyard gardens (B), and walled compound courtyards (C)
// strictly inside urban gaps between buildings and clear of roads, landmark plazas, and V10 estates.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { createClusteredTreeGroup } from './vegetation.js';
import { pointInPoly2D } from '../core/v10_hull.js';

export const DEFAULT_EXCLUDE_ZONES = [
  { id: 'zhonglou', x: 0, z: 0, r: 105 },
  { id: 'gulou', x: 320, z: -68, r: 62 },
  { id: 'nanfeng', x: 568, z: -1432, r: 155 },
  { id: 'station', x: -545, z: -1260, r: 125 },
  { id: 'peoplespark', x: -669, z: -302, r: 85 },
  { id: 'temple', x: 782, z: 848, r: 130 },
];

export const HERO_CORNER_PLAZAS = [
  {
    id: 'jiefang_hongqi_corner',
    label: '解放路红旗街街角口袋广场',
    x: 146.5,
    z: -352.5,
    yaw: -0.395,
    w: 30,
    d: 26,
  },
  {
    id: 'jiefang_hedong_corner',
    label: '解放路河东街街角口袋广场',
    x: 18.0,
    z: -882.0,
    yaw: -0.395,
    w: 36,
    d: 26,
  },
  {
    id: 'renmin_hedong_corner',
    label: '人民南路河东东街街角口袋广场',
    x: 762.9,
    z: -1248.1,
    yaw: -0.395,
    w: 26,
    d: 20,
  },
  {
    id: 'renmin_hongqi_corner',
    label: '人民南路红旗东街街角口袋广场',
    x: 962.8,
    z: -780.1,
    yaw: -0.395,
    w: 26,
    d: 20,
  },
  {
    id: 'renmin_yudu_corner',
    label: '人民南路禹都东街街角口袋广场',
    x: 572.8,
    z: -1721.2,
    yaw: -0.395,
    w: 26,
    d: 20,
  },
];

export const HERO_POCKET_PARKS = [
  {
    id: 'jiefang_hedong_park',
    label: '河东街心绿地公园',
    kind: 'park',
    x: 26.0,
    z: -854.0,
    yaw: -0.395,
    w: 30,
    d: 22,
  },
];

export const NANFENG_POCKET_PARKS = [
  { id: 'nanfeng_west_park', label: '南风广场西侧街区绿地', kind: 'park', x: 514, z: -1762, yaw: -0.395, w: 48, d: 34 },
  { id: 'nanfeng_east_park', label: '人民路东侧街心绿地', kind: 'park', x: 714, z: -1724, yaw: -0.395, w: 38, d: 28 },
  { id: 'yudu_northeast_park', label: '禹都东街东北街心公园', kind: 'park', x: 848, z: -1830, yaw: -0.395, w: 40, d: 30 },
  { id: 'yudu_northwest_park', label: '禹都街西北社区公园', kind: 'park', x: 420, z: -2018, yaw: -0.395, w: 46, d: 32 },
  { id: 'yudu_east_mid_park', label: '禹都东街中段林荫绿地', kind: 'park', x: 712, z: -2016, yaw: -0.395, w: 36, d: 26 },
];

export const LANDMARK_GREEN_PARKS = [
  { id: 'gulou_west_garden', label: '鼓楼西侧街心林荫园', kind: 'park', x: 244, z: -42, yaw: -0.395, w: 30, d: 22 },
  { id: 'gulou_east_garden', label: '鼓楼东侧街心林荫园', kind: 'park', x: 371, z: -36, yaw: -0.395, w: 30, d: 22 },
  { id: 'station_south_east_park', label: '运城站东侧绿化接驳园', kind: 'park', x: -517, z: -1190, yaw: 0.25, w: 36, d: 24 },
  { id: 'station_west_park', label: '运城站西侧林荫园', kind: 'park', x: -594, z: -1308, yaw: 0.25, w: 32, d: 24 },
  { id: 'temple_west_grove', label: '池神庙西侧卧云岗松柏园', kind: 'park', x: 710, z: 840, yaw: 0, w: 44, d: 32 },
  { id: 'temple_east_grove', label: '池神庙东侧卧云岗松柏园', kind: 'park', x: 884, z: 880, yaw: 0, w: 44, d: 32 },
  { id: 'peoplespark_north_lawn', label: '人民公园北园草坪林带', kind: 'park', x: -740, z: -396, yaw: 0, w: 56, d: 36 },
  { id: 'peoplespark_east_lawn', label: '人民公园东园草坪林带', kind: 'park', x: -615, z: -390, yaw: 0, w: 48, d: 40 },
  { id: 'peoplespark_south_lawn', label: '人民公园南园草坪林带', kind: 'park', x: -666, z: -202, yaw: 0, w: 56, d: 36 },
];

export const HERITAGE_FORECOURTS = [
  { id: 'temple_north_plaza', label: '池神庙卧云岗青石前广场', kind: 'plaza', x: 746, z: 746, yaw: 0, w: 44, d: 34 },
];

export const COMMUNITY_GREENBELT_PARKS = [
  { id: 'ne_community_park', label: '城东北社区林荫公园', kind: 'park', x: 1572, z: -2320, yaw: -0.395, w: 58, d: 40, fixedY: 4.63, ringR: [27, 46], ringTrees: 18 },
  { id: 'nw_seam_park_east', label: '城西北街心花园东园', kind: 'park', x: -976, z: -1736, yaw: 0, w: 40, d: 28, fixedY: -0.15, ringR: [20, 29], ringTrees: 12 },
  { id: 'nw_seam_park_north', label: '城西北街心花园北园', kind: 'park', x: -1024, z: -1856, yaw: 0, w: 40, d: 28, fixedY: -1.49, ringR: [20, 29], ringTrees: 12 },
  { id: 'far_east_community_park', label: '城东新区中心绿地公园', kind: 'park', x: 2284, z: -1508, yaw: -0.395, w: 46, d: 32 },
  { id: 'far_east_border_park', label: '城东外环社区林荫园', kind: 'park', x: 2490, z: -1624, yaw: -0.395, w: 40, d: 28, fixedY: 15.87, ringR: [22, 30], ringTrees: 12 },
  { id: 'east_midrise_park', label: '城东住宅区街心绿地', kind: 'park', x: 1200, z: -458, yaw: -0.395, w: 40, d: 28 },
];

export const SEAM_POCKET_PARKS = [
  { id: 'ne_foreground_pocket_park', label: '城东北街角口袋绿地', kind: 'park', x: 1518, z: -2296, yaw: -0.395, w: 38, d: 26 },
];

export const CAMPUS_COURTYARD_PARKS = [
  { id: 'ne_campus_front_quad', label: '东北校区中心草坪广场', kind: 'park', x: 2934, z: -2696, yaw: -0.395, w: 50, d: 34, fixedY: 7.13, ringR: [25, 38], ringTrees: 16 },
  { id: 'ne_campus_north_lawn', label: '东北校区北园林荫绿地', kind: 'park', x: 2905, z: -2810, yaw: -0.395, w: 56, d: 38, fixedY: 6.78, ringR: [27, 46], ringTrees: 18 },
];

const LOT_BOUNDS = { x0: -810, x1: 2450, z0: -2280, z1: 1680 };
const GRID_STEP = 22;
const CELL_SIZE = 32;
const CLEAR_PAD = 4.5;

function detHash(a, b) {
  let h = (Math.imul(a | 0, 374761393) + Math.imul(b | 0, 668265263)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177) | 0;
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

function pointToSegDist2(px, pz, ax, az, bx, bz) {
  const dx = bx - ax, dz = bz - az;
  const L2 = dx * dx + dz * dz;
  if (L2 < 1e-6) return (px - ax) * (px - ax) + (pz - az) * (pz - az);
  let t = ((px - ax) * dx + (pz - az) * dz) / L2;
  if (t < 0) t = 0; else if (t > 1) t = 1;
  const ex = ax + t * dx - px, ez = az + t * dz - pz;
  return ex * ex + ez * ez;
}

function minDistToPolyEdge(px, pz, poly) {
  let best2 = Infinity;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const d2 = pointToSegDist2(px, pz, poly[j][0], poly[j][1], poly[i][0], poly[i][1]);
    if (d2 < best2) best2 = d2;
  }
  return Math.sqrt(best2);
}

function buildSpatialIndex(buildings, roads) {
  const bGrid = new Map();
  const rGrid = new Map();
  const push = (map, gx, gz, val) => {
    const k = gx + ',' + gz;
    let arr = map.get(k);
    if (!arr) { arr = []; map.set(k, arr); }
    arr.push(val);
  };

  for (const b of buildings || []) {
    const p = b.p;
    if (!p || p.length < 3) continue;
    let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
    for (let i = 0; i < p.length; i++) {
      const x = p[i][0], z = p[i][1];
      if (x < minX) minX = x; if (x > maxX) maxX = x;
      if (z < minZ) minZ = z; if (z > maxZ) maxZ = z;
    }
    const rec = { p, minX: minX - CLEAR_PAD, maxX: maxX + CLEAR_PAD, minZ: minZ - CLEAR_PAD, maxZ: maxZ + CLEAR_PAD };
    const gx0 = Math.floor(rec.minX / CELL_SIZE), gx1 = Math.floor(rec.maxX / CELL_SIZE);
    const gz0 = Math.floor(rec.minZ / CELL_SIZE), gz1 = Math.floor(rec.maxZ / CELL_SIZE);
    for (let gx = gx0; gx <= gx1; gx++) for (let gz = gz0; gz <= gz1; gz++) push(bGrid, gx, gz, rec);
  }

  for (const r of roads || []) {
    const p = r.p;
    if (!p || p.length < 2) continue;
    const hw = (r.pw ?? r.w ?? 8) * 0.5 + (r.sw ?? 4) + CLEAR_PAD;
    for (let i = 1; i < p.length; i++) {
      const [ax, az] = p[i - 1], [bx, bz] = p[i];
      const seg = { ax, az, bx, bz, hw, hw2: hw * hw, yaw: Math.atan2(-(bz - az), bx - ax) };
      const gx0 = Math.floor((Math.min(ax, bx) - hw) / CELL_SIZE), gx1 = Math.floor((Math.max(ax, bx) + hw) / CELL_SIZE);
      const gz0 = Math.floor((Math.min(az, bz) - hw) / CELL_SIZE), gz1 = Math.floor((Math.max(az, bz) + hw) / CELL_SIZE);
      for (let gx = gx0; gx <= gx1; gx++) for (let gz = gz0; gz <= gz1; gz++) push(rGrid, gx, gz, seg);
    }
  }
  return { bGrid, rGrid };
}

function hitRoad(rGrid, x, z) {
  const arr = rGrid.get(Math.floor(x / CELL_SIZE) + ',' + Math.floor(z / CELL_SIZE));
  if (!arr) return false;
  for (let i = 0; i < arr.length; i++) {
    const s = arr[i];
    if (pointToSegDist2(x, z, s.ax, s.az, s.bx, s.bz) < s.hw2) return true;
  }
  return false;
}

function hitBuilding(bGrid, x, z) {
  const arr = bGrid.get(Math.floor(x / CELL_SIZE) + ',' + Math.floor(z / CELL_SIZE));
  if (!arr) return false;
  for (let i = 0; i < arr.length; i++) {
    const b = arr[i];
    if (x < b.minX || x > b.maxX || z < b.minZ || z > b.maxZ) continue;
    if (pointInPoly2D(x, z, b.p)) return true;
    if (minDistToPolyEdge(x, z, b.p) < CLEAR_PAD) return true;
  }
  return false;
}

function nearestBuildingDist(bGrid, x, z) {
  const cx = Math.floor(x / CELL_SIZE), cz = Math.floor(z / CELL_SIZE);
  let best = Infinity;
  const seen = new Set();
  for (let dx = -2; dx <= 2; dx++) for (let dz = -2; dz <= 2; dz++) {
    const arr = bGrid.get((cx + dx) + ',' + (cz + dz));
    if (!arr) continue;
    for (let i = 0; i < arr.length; i++) {
      const b = arr[i];
      if (seen.has(b)) continue;
      seen.add(b);
      if (pointInPoly2D(x, z, b.p)) return 0;
      const d = minDistToPolyEdge(x, z, b.p);
      if (d < best) best = d;
    }
  }
  return best;
}

function nearestRoadYaw(rGrid, x, z) {
  const cx = Math.floor(x / CELL_SIZE), cz = Math.floor(z / CELL_SIZE);
  let best2 = 75 * 75, yaw = 0;
  for (let dx = -2; dx <= 2; dx++) for (let dz = -2; dz <= 2; dz++) {
    const arr = rGrid.get((cx + dx) + ',' + (cz + dz));
    if (!arr) continue;
    for (let i = 0; i < arr.length; i++) {
      const s = arr[i];
      const d2 = pointToSegDist2(x, z, s.ax, s.az, s.bx, s.bz);
      if (d2 < best2) { best2 = d2; yaw = s.yaw; }
    }
  }
  return yaw;
}

function prepHulls(v10Hulls) {
  const out = [];
  for (const h of v10Hulls || []) {
    const poly = Array.isArray(h) ? h : h?.hull || h?.poly || h?.polygon;
    if (!poly || poly.length < 3) continue;
    let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
    for (const [x, z] of poly) {
      if (x < minX) minX = x; if (x > maxX) maxX = x;
      if (z < minZ) minZ = z; if (z > maxZ) maxZ = z;
    }
    out.push({ poly, minX: minX - 4, maxX: maxX + 4, minZ: minZ - 4, maxZ: maxZ + 4 });
  }
  return out;
}

function hitHull(hulls, x, z) {
  for (let i = 0; i < hulls.length; i++) {
    const h = hulls[i];
    if (x < h.minX || x > h.maxX || z < h.minZ || z > h.maxZ) continue;
    if (pointInPoly2D(x, z, h.poly)) return true;
  }
  return false;
}

function hitExclude(zones, x, z) {
  for (let i = 0; i < zones.length; i++) {
    const e = zones[i];
    const dx = x - e.x, dz = z - e.z;
    if (dx * dx + dz * dz < e.r * e.r) return true;
  }
  return false;
}

/** Pure selector exported for Node unit tests. */
export function selectUrbanLots({
  buildings = [],
  roads = [],
  heightAt = () => 0,
  excludeZones = DEFAULT_EXCLUDE_ZONES,
  v10Hulls = [],
  bounds = LOT_BOUNDS,
  maxLots = 340,
  minBldgDist = 5.5,
  maxBldgDist = 72,
  gridStep = GRID_STEP,
} = {}) {
  const { bGrid, rGrid } = buildSpatialIndex(buildings, roads);
  const hulls = prepHulls(v10Hulls);
  const candidates = [];
  const halfW = 7.5, halfD = 6.0;

  let gi = 0;
  for (let gx = bounds.x0; gx <= bounds.x1; gx += gridStep, gi++) {
    let gj = 0;
    for (let gz = bounds.z0; gz <= bounds.z1; gz += gridStep, gj++) {
      const h1 = detHash(gi * 13 + 7, gj * 29 + 3);
      const h2 = detHash(gi * 31 + 11, gj * 17 + 5);
      const h3 = detHash(gi * 43 + 19, gj * 23 + 13);
      const cx = gx + (h1 - 0.5) * 10;
      const cz = gz + (h2 - 0.5) * 10;

      if (hitExclude(excludeZones, cx, cz)) continue;
      if (HERO_CORNER_PLAZAS.some(hp => Math.hypot(cx - hp.x, cz - hp.z) < Math.max(hp.w, hp.d) * 0.65)) continue;
      if (HERO_POCKET_PARKS.some(hp => Math.hypot(cx - hp.x, cz - hp.z) < Math.max(hp.w, hp.d) * 0.65)) continue;
      if (NANFENG_POCKET_PARKS.some(hp => Math.hypot(cx - hp.x, cz - hp.z) < Math.max(hp.w, hp.d) * 0.65)) continue;
      if (LANDMARK_GREEN_PARKS.some(hp => Math.hypot(cx - hp.x, cz - hp.z) < Math.max(hp.w, hp.d) * 0.65)) continue;
      if (HERITAGE_FORECOURTS.some(hp => Math.hypot(cx - hp.x, cz - hp.z) < Math.max(hp.w, hp.d) * 0.65)) continue;
      if (COMMUNITY_GREENBELT_PARKS.some(hp => Math.hypot(cx - hp.x, cz - hp.z) < Math.max(hp.w, hp.d) * 0.65)) continue;
      if (SEAM_POCKET_PARKS.some(hp => Math.hypot(cx - hp.x, cz - hp.z) < Math.max(hp.w, hp.d) * 0.65)) continue;
      if (CAMPUS_COURTYARD_PARKS.some(hp => Math.hypot(cx - hp.x, cz - hp.z) < Math.max(hp.w, hp.d) * 0.65)) continue;
      if (hitHull(hulls, cx, cz)) continue;

      const bDist = nearestBuildingDist(bGrid, cx, cz);
      if (bDist < minBldgDist || bDist > maxBldgDist) continue;

      const yaw = nearestRoadYaw(rGrid, cx, cz);
      const cos = Math.cos(yaw), sin = Math.sin(yaw);
      const samplePts = [
        [cx, cz],
        [cx - halfW * cos - halfD * sin, cz + halfW * sin - halfD * cos],
        [cx + halfW * cos - halfD * sin, cz - halfW * sin - halfD * cos],
        [cx + halfW * cos + halfD * sin, cz - halfW * sin + halfD * cos],
        [cx - halfW * cos + halfD * sin, cz + halfW * sin + halfD * cos],
      ];

      let blocked = false;
      let yMin = Infinity, yMax = -Infinity;
      for (let k = 0; k < 5; k++) {
        const [px, pz] = samplePts[k];
        if (hitExclude(excludeZones, px, pz) || hitHull(hulls, px, pz) || hitRoad(rGrid, px, pz) || hitBuilding(bGrid, px, pz)) {
          blocked = true; break;
        }
        const y = heightAt(px, pz);
        if (!Number.isFinite(y)) { blocked = true; break; }
        if (y < yMin) yMin = y;
        if (y > yMax) yMax = y;
      }
      if (blocked || (yMax - yMin) > 0.85) continue;

      // Prioritize lots closer to the central urban spine & core intersections
      const prio = Math.min(
        Math.hypot(cx - 0, cz - 0),
        Math.hypot(cx - 320, cz + 68),
        Math.hypot(cx - 162, cz + 391),
        Math.hypot(cx + 47, cz + 909),
        Math.hypot(cx - 545, cz + 556),
        Math.hypot(cx - 650, cz + 1425),
        Math.hypot(cx - 570, cz + 1800),
        Math.hypot(cx - 720, cz + 1960)
      );
      const type = h3 < 0.40 ? 'A' : h3 < 0.75 ? 'B' : 'C';
      candidates.push({ x: cx, z: cz, y: yMax + 0.05, yMin, yaw, type, prio, seed: Math.floor(h3 * 1e6) });
    }
  }

  candidates.sort((a, b) => a.prio - b.prio);
  // 320 m geographic round-robin bucketing so infill lots cover all 4 city quadrants evenly
  const buckets = new Map();
  for (const cand of candidates) {
    const bk = Math.floor(cand.x / 320) + ',' + Math.floor(cand.z / 320);
    let arr = buckets.get(bk);
    if (!arr) { arr = []; buckets.set(bk, arr); }
    arr.push(cand);
  }
  const bucketLists = [...buckets.values()];
  const picked = [];
  let round = 0;
  while (picked.length < maxLots) {
    let added = false;
    for (let i = 0; i < bucketLists.length && picked.length < maxLots; i++) {
      const list = bucketLists[i];
      if (round < list.length) {
        picked.push(list[round]);
        added = true;
      }
    }
    if (!added) break;
    round++;
  }
  return picked;
}

function addBox(bucket, w, h, d, lx, ly, lz, lot) {
  const g = new THREE.BoxGeometry(w, h, d);
  const m = new THREE.Matrix4().compose(
    new THREE.Vector3(
      lot.x + lx * Math.cos(lot.yaw) + lz * Math.sin(lot.yaw),
      lot.y + ly,
      lot.z - lx * Math.sin(lot.yaw) + lz * Math.cos(lot.yaw)
    ),
    new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), lot.yaw),
    new THREE.Vector3(1, 1, 1)
  );
  g.applyMatrix4(m);
  bucket.push(g);
}

function worldPt(lot, lx, lz) {
  const c = Math.cos(lot.yaw), s = Math.sin(lot.yaw);
  return [lot.x + lx * c + lz * s, lot.y, lot.z - lx * s + lz * c];
}

export function initUrbanLotInfill(scene, { buildings, roads, heightAt, groundAt, v10Hulls = [], lighting } = {}) {
  if (typeof location !== 'undefined' && new URLSearchParams(location.search).get('lotinfill') === '0') {
    return null;
  }
  const sampleH = typeof groundAt === 'function' ? groundAt : (heightAt || (() => 0));
  const lots = selectUrbanLots({ buildings, roads, heightAt: sampleH, v10Hulls, maxLots: 520 });
  if (!lots.length) return null;

  const asphaltG = [], stoneG = [], wallG = [], paintG = [], turfG = [], woodG = [], walkG = [];
  const carBodyG = [], carTrimG = [];
  const CAR_PAL = [0xebedf0, 0x9aa2ab, 0x25282c, 0x264166, 0x872824, 0xb8ad9a];
  const treePts = [];
  const byType = { A: 0, B: 0, C: 0 };
  let parkedCars = 0;

  const addCar = (lx, lz, lot, colHex) => {
    const pushColBox = (bucket, w, h, d, ox, oy, oz, hex) => {
      const g = new THREE.BoxGeometry(w, h, d);
      const m = new THREE.Matrix4().compose(
        new THREE.Vector3(
          lot.x + (lx + ox) * Math.cos(lot.yaw) + (lz + oz) * Math.sin(lot.yaw),
          lot.y + oy,
          lot.z - (lx + ox) * Math.sin(lot.yaw) + (lz + oz) * Math.cos(lot.yaw)
        ),
        new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), lot.yaw),
        new THREE.Vector3(1, 1, 1)
      );
      g.applyMatrix4(m);
      const col = new THREE.Color(hex);
      const n = g.attributes.position.count;
      const arr = new Float32Array(n * 3);
      for (let i = 0; i < n; i++) { arr[i * 3] = col.r; arr[i * 3 + 1] = col.g; arr[i * 3 + 2] = col.b; }
      g.setAttribute('color', new THREE.BufferAttribute(arr, 3));
      bucket.push(g);
    };
    pushColBox(carBodyG, 1.76, 0.56, 4.15, 0, 0.56, 0, colHex);
    pushColBox(carBodyG, 1.52, 0.44, 2.05, 0, 1.04, -0.25, colHex);
    pushColBox(carTrimG, 1.55, 0.34, 1.92, 0, 1.02, -0.25, 0x262f38);
    for (const wx of [-0.82, 0.82]) for (const wz of [-1.25, 1.25]) {
      pushColBox(carTrimG, 0.24, 0.52, 0.52, wx, 0.28, wz, 0x1b1d20);
    }
    parkedCars++;
  };

  for (const lot of lots) {
    byType[lot.type]++;
    if (lot.type === 'A') {
      // Surface parking lot: asphalt slab with buried skirt, perimeter granite curb, 5 white bay lines, wheel stops, back wall, 2 shade trees
      addBox(asphaltG, 15.0, 0.72, 11.0, 0, -0.32, 0, lot);
      addBox(stoneG, 15.4, 0.44, 0.25, 0, -0.06, -5.6, lot);
      addBox(stoneG, 0.25, 0.44, 11.2, -7.6, -0.06, 0, lot);
      addBox(stoneG, 0.25, 0.44, 11.2, 7.6, -0.06, 0, lot);
      for (let bx = -5.0; bx <= 5.0; bx += 2.5) {
        addBox(paintG, 0.12, 0.02, 5.0, bx, 0.06, -2.5, lot);
      }
      for (let bx = -3.75; bx <= 3.75; bx += 2.5) {
        addBox(stoneG, 1.5, 0.12, 0.16, bx, 0.10, -4.5, lot);
      }
      // Deterministically park 2–3 compact sedans inside the bays
      const carSlots = [-3.75, -1.25, 1.25, 3.75];
      for (let ci = 0; ci < carSlots.length; ci++) {
        if (((lot.seed + ci * 13) % 5) < 3) {
          addCar(carSlots[ci], -2.35, lot, CAR_PAL[(lot.seed + ci * 7) % CAR_PAL.length]);
        }
      }
      addBox(wallG, 15.2, 2.25, 0.28, 0, 0.625, -5.5, lot);
      addBox(stoneG, 15.4, 0.14, 0.42, 0, 1.82, -5.5, lot);
      for (const px of [-7.5, -2.5, 2.5, 7.5]) addBox(wallG, 0.45, 2.42, 0.45, px, 0.71, -5.5, lot);
      const [t1x, t1y, t1z] = worldPt(lot, -6.2, 3.8);
      const [t2x, t2y, t2z] = worldPt(lot, 6.2, 3.8);
      treePts.push([t1x, t1y, t1z, 0.92], [t2x, t2y, t2z, 0.86]);
    } else if (lot.type === 'B') {
      // Pocket courtyard garden: granite slab with buried skirt, raised planter, olive turf bed, boxwood hedges, 2 benches, 2-3 trees
      addBox(stoneG, 14.0, 0.72, 12.0, 0, -0.32, 0, lot);
      addBox(stoneG, 8.8, 0.36, 0.32, 0, 0.20, -3.25, lot);
      addBox(stoneG, 8.8, 0.36, 0.32, 0, 0.20, 3.25, lot);
      addBox(stoneG, 0.32, 0.36, 6.2, -4.25, 0.20, 0, lot);
      addBox(stoneG, 0.32, 0.36, 6.2, 4.25, 0.20, 0, lot);
      addBox(turfG, 8.2, 0.32, 6.2, 0, 0.18, 0, lot);
      // Low clipped boxwood hedge perimeter inside planter
      addBox(turfG, 7.4, 0.62, 0.65, 0, 0.60, -2.55, lot);
      addBox(turfG, 0.65, 0.62, 5.2, -3.5, 0.60, 0, lot);
      addBox(turfG, 0.65, 0.62, 5.2, 3.5, 0.60, 0, lot);
      // 2 cedar/granite benches
      for (const bx of [-2.2, 2.2]) {
        addBox(woodG, 1.8, 0.08, 0.52, bx, 0.48, 4.3, lot);
        addBox(stoneG, 0.16, 0.44, 0.48, bx - 0.65, 0.22, 4.3, lot);
        addBox(stoneG, 0.16, 0.44, 0.48, bx + 0.65, 0.22, 4.3, lot);
      }
      const [t1x, t1y, t1z] = worldPt(lot, -1.8, -0.5);
      const [t2x, t2y, t2z] = worldPt(lot, 2.1, 0.4);
      treePts.push([t1x, t1y + 0.30, t1z, 1.05], [t2x, t2y + 0.30, t2z, 0.92]);
      if (lot.seed % 3 === 0) {
        const [t3x, t3y, t3z] = worldPt(lot, 0.2, -1.5);
        treePts.push([t3x, t3y + 0.30, t3z, 0.78]);
      }
    } else {
      // Walled compound courtyard: granite slab with buried skirt, U-shaped brick wall with pilasters & coping, planting border, 1-2 trees
      addBox(stoneG, 15.0, 0.72, 13.0, 0, -0.32, 0, lot);
      addBox(wallG, 15.0, 2.35, 0.28, 0, 0.675, -6.35, lot);
      addBox(wallG, 0.28, 2.35, 11.2, -7.35, 0.675, -0.75, lot);
      addBox(wallG, 0.28, 2.35, 11.2, 7.35, 0.675, -0.75, lot);
      addBox(stoneG, 15.2, 0.14, 0.42, 0, 1.92, -6.35, lot);
      addBox(stoneG, 0.42, 0.14, 11.4, -7.35, 1.92, -0.75, lot);
      addBox(stoneG, 0.42, 0.14, 11.4, 7.35, 1.92, -0.75, lot);
      for (const px of [-7.35, -3.6, 0, 3.6, 7.35]) addBox(wallG, 0.48, 2.02, 0.48, px, 1.01, -6.35, lot);
      for (const pz of [-2.0, 4.6]) {
        addBox(wallG, 0.48, 2.02, 0.48, -7.35, 1.01, pz, lot);
        addBox(wallG, 0.48, 2.02, 0.48, 7.35, 1.01, pz, lot);
      }
      addBox(turfG, 12.6, 0.22, 1.6, 0, 0.14, -5.2, lot);
      const [t1x, t1y, t1z] = worldPt(lot, -4.4, -4.6);
      treePts.push([t1x, t1y + 0.14, t1z, 0.96]);
      if (lot.seed % 2 === 0) {
        const [t2x, t2y, t2z] = worldPt(lot, 4.6, -4.5);
        treePts.push([t2x, t2y + 0.14, t2z, 0.88]);
      }
    }
  }

  const root = new THREE.Group();
  root.name = 'urban_lot_infill';

  const addMerged = (list, mat, cast, order, name) => {
    if (!list.length) return;
    const merged = mergeGeometries(list, false);
    list.forEach(g => g.dispose());
    const mesh = new THREE.Mesh(merged, mat);
    mesh.name = name;
    mesh.castShadow = cast;
    mesh.receiveShadow = true;
    mesh.renderOrder = order;
    root.add(mesh);
  };

  const po = (m, f) => { m.polygonOffset = true; m.polygonOffsetFactor = f; m.polygonOffsetUnits = f; return m; };
  const asphaltMat = po(new THREE.MeshStandardMaterial({ color: 0x3b3e42, roughness: 0.92, metalness: 0 }), -1);
  asphaltMat.userData.wetKind = 'asphalt';
  const stoneMat = po(new THREE.MeshStandardMaterial({ color: 0xb0aba1, roughness: 0.88, metalness: 0 }), -1);
  stoneMat.userData.wetKind = 'paving';
  const wallMat = new THREE.MeshStandardMaterial({ color: 0x9b958b, roughness: 0.92, metalness: 0 });
  const paintMat = po(new THREE.MeshStandardMaterial({ color: 0xd8d8d4, roughness: 0.65, metalness: 0 }), -2);
  const turfMat = po(new THREE.MeshStandardMaterial({ color: 0x4f643a, roughness: 0.96, metalness: 0 }), -2);
  const walkMat = po(new THREE.MeshStandardMaterial({ color: 0xc2bdb2, roughness: 0.86, metalness: 0 }), -3);
  walkMat.userData.wetKind = 'paving';
  const woodMat = new THREE.MeshStandardMaterial({ color: 0x7b5638, roughness: 0.85, metalness: 0 });

  // Build curated hero corner pocket plazas (replaces bare dusty intersection corners)
  const glowG = [];
  let heroPlazas = 0;
  for (const hp of [...HERO_CORNER_PLAZAS, ...HERO_POCKET_PARKS, ...NANFENG_POCKET_PARKS, ...LANDMARK_GREEN_PARKS, ...HERITAGE_FORECOURTS, ...COMMUNITY_GREENBELT_PARKS, ...SEAM_POCKET_PARKS, ...CAMPUS_COURTYARD_PARKS]) {
    // Sample min/max ground elevation across plaza corners so terrain never clips or leaves gaps under the retaining plinth
    let minH, maxH, py, slabH;
    if (Number.isFinite(hp.fixedY)) {
      minH = hp.fixedY - 0.18;
      maxH = hp.fixedY;
      py = hp.fixedY + 0.14;
      slabH = 1.35;
    } else {
      const cY = Math.cos(hp.yaw), sY = Math.sin(hp.yaw);
      const h0 = sampleH(hp.x, hp.z);
      minH = h0; maxH = h0;
      for (const lx of [-hp.w * 0.5, 0, hp.w * 0.5]) {
        for (const lz of [-hp.d * 0.5, 0, hp.d * 0.5]) {
          const hy = sampleH(hp.x + lx * cY + lz * sY, hp.z - lx * sY + lz * cY);
          if (Number.isFinite(hy)) {
            if (hy < minH) minH = hy;
            if (hy > maxH) maxH = hy;
          }
        }
      }
      py = maxH + 0.14;
      slabH = Math.max(0.98, (maxH - minH) + 0.72);
    }
    const pl = { x: hp.x, z: hp.z, y: py, yaw: hp.yaw };
    // Adaptive granite retaining slab (extends below lowest corner against terrain slope)
    addBox(stoneG, hp.w, slabH, hp.d, 0, 0.06 - slabH * 0.5, 0, pl);
    if (hp.kind === 'park') {
      // Lush urban pocket park: full turf bed, cross-axis granite walkways, clipped perimeter hedges, adaptive shade trees
      addBox(turfG, hp.w - 1.8, 0.24, hp.d - 1.8, 0, 0.16, 0, pl);
      addBox(walkG, hp.w - 1.2, 0.26, 3.2, 0, 0.18, 0, pl);
      addBox(walkG, 3.2, 0.26, hp.d - 1.2, 0, 0.18, 0, pl);
      addBox(turfG, hp.w - 3.0, 0.56, 0.72, 0, 0.52, -hp.d * 0.5 + 1.5, pl);
      addBox(turfG, hp.w - 3.0, 0.56, 0.72, 0, 0.52, hp.d * 0.5 - 1.5, pl);
      addBox(turfG, 0.72, 0.56, hp.d - 3.0, -hp.w * 0.5 + 1.5, 0.52, 0, pl);
      addBox(turfG, 0.72, 0.56, hp.d - 3.0, hp.w * 0.5 - 1.5, 0.52, 0, pl);
      const rx = hp.w * 0.34, rz = hp.d * 0.30;
      const ix = hp.w * 0.16, iz = hp.d * 0.16;
      const parkTrees = [
        [-rx, -rz, 1.24], [rx, -rz, 1.18], [-rx, rz, 1.14], [rx, rz, 1.30],
        [-ix, -iz, 1.06], [ix, -iz, 1.10], [-ix, iz, 1.08], [ix, iz, 1.16],
      ];
      if (hp.w >= 42) {
        parkTrees.push([-rx * 0.96, 0, 1.22], [rx * 0.96, 0, 1.18]);
      }
      for (const [tx, tz, sc] of parkTrees) {
        const [wx, wy, wz] = worldPt(pl, tx, tz);
        treePts.push([wx, wy + 0.28, wz, sc]);
      }
    } else {
      // Darker accent perimeter paving band (slightly raised 15 mm for crisp border)
      addBox(asphaltG, hp.w - 2.2, 0.04, 0.55, 0, 0.075, -hp.d * 0.5 + 1.4, pl);
      addBox(asphaltG, hp.w - 2.2, 0.04, 0.55, 0, 0.075, hp.d * 0.5 - 1.4, pl);
      addBox(asphaltG, 0.55, 0.04, hp.d - 2.2, -hp.w * 0.5 + 1.4, 0.075, 0, pl);
      addBox(asphaltG, 0.55, 0.04, hp.d - 2.2, hp.w * 0.5 - 1.4, 0.075, 0, pl);
      // Central raised granite planter with seating ledge, lush turf, clipped hedges & 3 shade trees
      addBox(stoneG, 10.6, 0.48, 8.6, 0, 0.24, 0, pl);
      addBox(turfG, 9.6, 0.44, 7.6, 0, 0.24, 0, pl);
      addBox(turfG, 8.4, 0.62, 0.72, 0, 0.64, -2.9, pl);
      addBox(turfG, 8.4, 0.62, 0.72, 0, 0.64, 2.9, pl);
      addBox(turfG, 0.72, 0.62, 5.1, -3.85, 0.64, 0, pl);
      addBox(turfG, 0.72, 0.62, 5.1, 3.85, 0.64, 0, pl);
      for (const [tx, tz, sc] of [[-2.4, -0.4, 1.15], [2.4, 0.5, 1.05], [0.0, -1.2, 0.92]]) {
        const [wx, wy, wz] = worldPt(pl, tx, tz);
        treePts.push([wx, wy + 0.42, wz, sc]);
      }
    }
    // Four wood-and-granite benches facing the planter
    const byOff = hp.kind === 'park' ? 0.14 : 0;
    for (const [bx, bz] of [[-6.8, -1.8], [6.8, 1.8], [-2.5, 6.2], [2.5, -6.2]]) {
      addBox(woodG, 2.2, 0.08, 0.55, bx, 0.50 + byOff, bz, pl);
      addBox(stoneG, 0.18, 0.46, 0.50, bx - 0.8, 0.23 + byOff, bz, pl);
      addBox(stoneG, 0.18, 0.46, 0.50, bx + 0.8, 0.23 + byOff, bz, pl);
    }
    // Four stone lawn lamp bollards at plaza corners (emissive caps, 0 dynamic lights)
    for (const lx of [-hp.w * 0.5 + 2.2, hp.w * 0.5 - 2.2]) {
      for (const lz of [-hp.d * 0.5 + 2.2, hp.d * 0.5 - 2.2]) {
        addBox(stoneG, 0.36, 0.85, 0.36, lx, 0.46 + byOff, lz, pl);
        addBox(glowG, 0.28, 0.24, 0.28, lx, 1.00 + byOff, lz, pl);
        addBox(stoneG, 0.40, 0.08, 0.40, lx, 1.16 + byOff, lz, pl);
      }
    }
    heroPlazas++;
  }

  // Perimeter landmark groves + whole-city courtyard trees & hedges (BEFORE addMerged → 0 extra draw calls)
  {
    const { bGrid, rGrid } = buildSpatialIndex(buildings, roads);
    const clearOuterRoad = typeof window !== 'undefined' && typeof window.__yhOuterRoadTreeClear === 'function' ? window.__yhOuterRoadTreeClear : null;
    let ls = 9187;
    const lrnd = () => ((ls = (ls * 16807) % 2147483647) / 2147483647);
    const plantRing = (cx, cz, rMin, rMax, count, scMin, scMax, skipFn = null) => {
      for (let i = 0; i < count; i++) {
        const ang = (i / count) * Math.PI * 2 + (lrnd() - 0.5) * 0.16;
        const rad = rMin + lrnd() * (rMax - rMin);
        const wx = cx + Math.cos(ang) * rad;
        const wz = cz + Math.sin(ang) * rad;
        if (skipFn && skipFn(wx, wz)) continue;
        if (hitBuilding(bGrid, wx, wz) || hitRoad(rGrid, wx, wz) || (clearOuterRoad && clearOuterRoad(wx, wz))) continue;
        const gy = sampleH(wx, wz);
        if (!Number.isFinite(gy)) continue;
        treePts.push([wx, gy - 0.08, wz, scMin + lrnd() * (scMax - scMin)]);
      }
    };
    // 池神庙卧云岗环庙松柏林（含近庙内圈补密）
    plantRing(782.2, 826.4, 32, 62, 36, 1.25, 1.65, (wx, wz) => (Math.abs(wx - 782.2) < 25 && Math.abs(wz - 826.4) < 20) || (Math.abs(wx - 782.2) < 15 && wz > 826));
    plantRing(782.2, 826.4, 44, 118, 72, 1.30, 1.75, (wx, wz) => Math.abs(wx - 782.2) < 16 && wz > 830);
    // 人民公园外环大林荫带
    plantRing(-669.0, -302.0, 52, 132, 76, 1.25, 1.70);
    // 南风广场外环林荫双环
    plantRing(568.3, -1432.5, 74, 108, 68, 1.20, 1.60, (wx, wz) => Math.abs(wx - 568.3) < 14 || Math.abs(wz + 1432.5) < 14);
    // 运城站站前外围绿化树
    plantRing(-545.0, -1260.0, 54, 112, 36, 1.15, 1.45, (wx, wz) => Math.abs(wx + 545.0) < 28 && wz > -1265);
    // 鼓楼东街外围行道树补密
    plantRing(320.0, -68.0, 44, 96, 26, 1.10, 1.40);
    // 社区绿地与校区草坪外环林荫补密（PR #116 / #118）
    for (const hp of [...COMMUNITY_GREENBELT_PARKS, ...CAMPUS_COURTYARD_PARKS]) {
      if (!hp.ringR || !hp.ringTrees) continue;
      for (let i = 0; i < hp.ringTrees; i++) {
        const ang = (i / hp.ringTrees) * Math.PI * 2 + (lrnd() - 0.5) * 0.22;
        const rad = hp.ringR[0] + lrnd() * (hp.ringR[1] - hp.ringR[0]);
        const wx = hp.x + Math.cos(ang) * rad;
        const wz = hp.z + Math.sin(ang) * rad;
        if (hitBuilding(bGrid, wx, wz) || hitRoad(rGrid, wx, wz) || (clearOuterRoad && clearOuterRoad(wx, wz))) continue;
        const gy = Number.isFinite(hp.fixedY) ? hp.fixedY : sampleH(wx, wz);
        if (!Number.isFinite(gy)) continue;
        treePts.push([wx, gy - 0.08, wz, 1.12 + lrnd() * 0.40]);
      }
    }

    // Whole-city residential courtyard auto-planting across ALL 4 quadrants via coprime stride 2657
    const COURTYARD_BOUNDS = { x0: -960, x1: 2580, z0: -2350, z1: 1720 };
    const hulls = prepHulls(v10Hulls);
    const treeCell = new Set();
    const cellOf = (x, z) => Math.floor(x / 13) + ',' + Math.floor(z / 13);
    for (const [tx, , tz] of treePts) treeCell.add(cellOf(tx, tz));
    let courtyardAdded = 0;
    const maxCourtyardTrees = 2400;
    const extraCourtyardCap = 1200;
    const totalCap = maxCourtyardTrees + extraCourtyardCap;
    const totalB = (buildings || []).length;
    const gcd = (a, b) => (b === 0 ? a : gcd(b, a % b));
    const stride = totalB > 1 && gcd(totalB, 2657) === 1 ? 2657 : 1;
    const safeH = (wx, wz) => {
      const y = sampleH(wx, wz);
      if (Number.isFinite(y)) return y;
      return typeof window !== 'undefined' && typeof window.__city?.heightAt === 'function' ? window.__city.heightAt(wx, wz) : NaN;
    };
    const isNearCurated = (wx, wz) =>
      HERO_CORNER_PLAZAS.some(hp => Math.hypot(wx - hp.x, wz - hp.z) < Math.max(hp.w, hp.d) * 0.65) ||
      HERO_POCKET_PARKS.some(hp => Math.hypot(wx - hp.x, wz - hp.z) < Math.max(hp.w, hp.d) * 0.65) ||
      NANFENG_POCKET_PARKS.some(hp => Math.hypot(wx - hp.x, wz - hp.z) < Math.max(hp.w, hp.d) * 0.65) ||
      LANDMARK_GREEN_PARKS.some(hp => Math.hypot(wx - hp.x, wz - hp.z) < Math.max(hp.w, hp.d) * 0.65) ||
      HERITAGE_FORECOURTS.some(hp => Math.hypot(wx - hp.x, wz - hp.z) < Math.max(hp.w, hp.d) * 0.65) ||
      COMMUNITY_GREENBELT_PARKS.some(hp => Math.hypot(wx - hp.x, wz - hp.z) < Math.max(hp.w, hp.d) * 0.65) ||
      SEAM_POCKET_PARKS.some(hp => Math.hypot(wx - hp.x, wz - hp.z) < Math.max(hp.w, hp.d) * 0.65) ||
      CAMPUS_COURTYARD_PARKS.some(hp => Math.hypot(wx - hp.x, wz - hp.z) < Math.max(hp.w, hp.d) * 0.65);

    for (let step = 0; step < totalB && courtyardAdded < totalCap; step++) {
      const bi = (step * stride) % totalB;
      const b = buildings[bi];
      const poly = b?.p;
      if (!poly || poly.length < 3) continue;
      let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity, sx = 0, sz = 0;
      for (let i = 0; i < poly.length; i++) {
        const px = poly[i][0], pz = poly[i][1];
        sx += px; sz += pz;
        if (px < minX) minX = px; if (px > maxX) maxX = px;
        if (pz < minZ) minZ = pz; if (pz > maxZ) maxZ = pz;
      }
      const cx = sx / poly.length, cz = sz / poly.length;
      if (cx < COURTYARD_BOUNDS.x0 || cx > COURTYARD_BOUNDS.x1 || cz < COURTYARD_BOUNDS.z0 || cz > COURTYARD_BOUNDS.z1) continue;
      const rad = Math.min(26, Math.max(8, Math.hypot(maxX - minX, maxZ - minZ) * 0.5));
      const hVal = detHash(bi * 17 + 5, bi * 31 + 13);
      const count = hVal > 0.55 ? 2 : 1;
      for (let ti = 0; ti < count && courtyardAdded < totalCap; ti++) {
        const hAng = detHash(bi * 41 + ti * 7, 19);
        const hDist = detHash(bi * 29 + ti * 11, 53);
        const ang = hAng * Math.PI * 2;
        const dist = rad + 4.5 + hDist * 4.0;
        const wx = cx + Math.cos(ang) * dist;
        const wz = cz + Math.sin(ang) * dist;
        const ck = cellOf(wx, wz);
        if (treeCell.has(ck)) continue;
        if (hitExclude(DEFAULT_EXCLUDE_ZONES, wx, wz) || hitHull(hulls, wx, wz) || isNearCurated(wx, wz)) continue;
        if (hitBuilding(bGrid, wx, wz) || hitRoad(rGrid, wx, wz) || (clearOuterRoad && clearOuterRoad(wx, wz))) continue;
        const gy = safeH(wx, wz);
        if (!Number.isFinite(gy)) continue;
        treeCell.add(ck);
        treePts.push([wx, gy - 0.08, wz, 0.96 + hVal * 0.48]);
        // Every 3rd courtyard tree gets a low clipped hedge planter strip (0 extra draw calls)
        if (courtyardAdded % 3 === 0) {
          const hyaw = nearestRoadYaw(rGrid, wx, wz);
          const hl = { x: wx, y: gy, z: wz, yaw: hyaw };
          addBox(stoneG, 5.2, 0.36, 1.4, 0, 0.04, 0, hl);
          addBox(turfG, 4.8, 0.72, 1.1, 0, 0.46, 0, hl);
        }
        courtyardAdded++;
      }
    }
  }

  addMerged(asphaltG, asphaltMat, false, 1, 'urban_lots_asphalt');
  addMerged(stoneG, stoneMat, true, 1, 'urban_lots_stone');
  addMerged(wallG, wallMat, true, 1, 'urban_lots_walls');
  addMerged(paintG, paintMat, false, 2, 'urban_lots_paint');
  addMerged(turfG, turfMat, false, 2, 'urban_lots_turf');
  addMerged(walkG, walkMat, false, 3, 'urban_lots_walk');
  addMerged(woodG, woodMat, true, 1, 'urban_lots_wood');
  if (glowG.length) {
    addMerged(glowG, new THREE.MeshStandardMaterial({ color: 0xffefd2, emissive: 0xffc878, emissiveIntensity: 0.45, roughness: 0.3 }), false, 2, 'urban_lots_bollard_glow');
  }
  if (carBodyG.length) {
    addMerged(carBodyG, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.34, metalness: 0.42 }), true, 2, 'urban_lots_cars_body');
    addMerged(carTrimG, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55, metalness: 0.18 }), false, 2, 'urban_lots_cars_trim');
  }

  if (treePts.length) {
    const tGrp = createClusteredTreeGroup(treePts, { name: 'urban_lot_trees', seed: 733, noAO: true, receiveShadow: true });
    if (tGrp) root.add(tGrp);
  }

  scene.add(root);
  lighting?.register?.(root);
  const stats = { count: lots.length, byType, trees: treePts.length, parkedCars, heroPlazas };
  if (typeof window !== 'undefined') window.__urbanLotInfill = stats;
  return stats;
}
