// modules/street_corridors.js — Street-by-street real-photo fidelity module (0 new binary assets, 0 dynamic lights).
// Uses exact roads.json polyline pairing so medians, guardrails, lamps & bus bays sit dead-center on actual carriageways.
//   S01 (PR #121 / #122): 人民南路全段 — 香槟金中央护栏 / 立体绿篱中央隔离带 / 深炭灰上扬 Y 字双臂 LED 灯 / 4 处砖红公交港湾 / 法桐林荫道 / 南风广场绿篱阻车桩
//   S02 (PR #122):       解放路全段 — 鼓楼南金护栏 / 红旗—河东东侧补种大树 / 河东以北与解放北路立体绿篱 / 银白金顶上扬 Y 字双臂路灯 / 全段高大行道树
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { createClusteredTreeGroup } from './vegetation.js';
import { pointInPoly2D } from '../core/v10_hull.js';

export const RENMIN_CORRIDOR_SPEC = {
  id: 'S01_renmin_south_rd',
  name: '人民南路',
  southWayId: 'way/1179993477',
  dualWayA: 'way/206318417',
  dualWaysB: ['way/483894509', 'way/483894483'],
  southFenceSegs: [[1281.7, -125.5, 1014.4, -740.1]],
  medianGreenSegs: [
    [990, -792, 834, -1164],
    [801, -1240, 725, -1434],
    [694, -1506, 628, -1680],
    [600, -1754, 442, -2162],
  ],
  junctionCuts: [
    { x: 1014, z: -740, r: 30 },   // 红旗东街口
    { x: 817, z: -1201, r: 28 },   // 河东东街口
    { x: 710, z: -1469, r: 24 },   // 南风广场横道
    { x: 615, z: -1716, r: 28 },   // 禹都东街口
  ],
  busBays: [
    { wayId: 'way/1179993477', targetX: 1126, targetZ: -480, lat: 12.6, side: 1 },
    { wayId: 'way/483894509', targetX: 922, targetZ: -965, lat: 3.1, side: 1 },
    { wayId: 'way/483894509', targetX: 762, targetZ: -1355, lat: 3.1, side: 1 },
    { wayId: 'way/483894483', targetX: 525, targetZ: -1940, lat: 5.5, side: -1 },
  ],
  nanfengHedgeSegs: [
    [790, -1268, 730, -1418],
    [692, -1512, 650, -1622],
  ],
  treeSpine: [
    { ax: 1272, az: -155, bx: 1022, bz: -710, off: 19.5 },
    { ax: 992, az: -788, bx: 834, bz: -1162, off: 20.5 },
    { ax: 800, az: -1242, bx: 632, bz: -1675, off: 20.5 },
    { ax: 598, az: -1755, bx: 440, bz: -2160, off: 20.5 },
  ],
};

export const JIEFANG_CORRIDOR_SPEC = {
  id: 'S02_jiefang_rd',
  name: '解放路',
  southWayA: 'way/483337316',
  southWayB: 'way/483337320',
  midTreeWaysA: ['way/483337320'],
  midTreeWaysB: ['way/804016834'],
  northWaysA: ['way/376240223', 'way/483335647', 'way/376240220'],
  northWaysB: ['way/804016835', 'way/848210995', 'way/848210994'],
  junctionCuts: [
    { x: 320, z: -68, r: 58 },     // 鼓楼环岛广场
    { x: 165, z: -395, r: 32 },    // 红旗街口
    { x: -42, z: -912, r: 30 },    // 河东街口
    { x: -87, z: -1026, r: 24 },   // 辅街口
    { x: -238, z: -1392, r: 28 },  // 禹都西街/八一路口
    { x: -335, z: -1633, r: 28 },  // 北段路口
  ],
};

export function resamplePolyline(pts, step = 2) {
  if (!Array.isArray(pts) || pts.length < 2) return [];
  const out = [[pts[0][0], pts[0][1]]];
  for (let k = 0; k + 1 < pts.length; k++) {
    const [ax, az] = pts[k], [bx, bz] = pts[k + 1];
    const L = Math.hypot(bx - ax, bz - az);
    if (L < 0.01) continue;
    const n = Math.max(1, Math.floor(L / step));
    for (let i = 1; i <= n; i++) {
      out.push([ax + ((bx - ax) * i) / n, az + ((bz - az) * i) / n]);
    }
  }
  return out;
}

function nearestOnWays(px, pz, ways) {
  let bestD = Infinity, qx = px, qz = pz;
  for (let w = 0; w < ways.length; w++) {
    const p = ways[w];
    if (!Array.isArray(p) || p.length < 2) continue;
    for (let k = 0; k + 1 < p.length; k++) {
      const [ax, az] = p[k], [bx, bz] = p[k + 1];
      const ex = bx - ax, ez = bz - az;
      const l2 = ex * ex + ez * ez || 1;
      const t = Math.max(0, Math.min(1, ((px - ax) * ex + (pz - az) * ez) / l2));
      const cx = ax + ex * t, cz = az + ez * t;
      const d = Math.hypot(px - cx, pz - cz);
      if (d < bestD) { bestD = d; qx = cx; qz = cz; }
    }
  }
  return [bestD, qx, qz];
}

/** Pairs sampled points along polyline A with closest points on ways B to produce exact centerline midpoints. */
export function pairCenterline(ptsA, waysB, { step = 2, minZ = -1e9, maxZ = 1e9, maxPairDist = 28 } = {}) {
  const res = resamplePolyline(ptsA, step);
  const runs = [];
  let cur = [];
  for (let i = 0; i < res.length; i++) {
    const [ax, az] = res[i];
    if (az < minZ || az > maxZ) {
      if (cur.length >= 2) runs.push(cur);
      cur = [];
      continue;
    }
    const [d, bx, bz] = nearestOnWays(ax, az, waysB);
    if (d <= maxPairDist && d >= 1.5) {
      cur.push([(ax + bx) * 0.5, (az + bz) * 0.5, d]);
    } else {
      if (cur.length >= 2) runs.push(cur);
      cur = [];
    }
  }
  if (cur.length >= 2) runs.push(cur);
  return runs;
}

function addOrientedBox(bucket, w, h, d, wx, wy, wz, yaw, rotX = 0) {
  const g = new THREE.BoxGeometry(w, h, d);
  const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(rotX, yaw, 0, 'YXZ'));
  const m = new THREE.Matrix4().compose(new THREE.Vector3(wx, wy, wz), q, new THREE.Vector3(1, 1, 1));
  g.applyMatrix4(m);
  bucket.push(g);
}

function addSegmentCyl(bucket, ax, ay, az, bx, by, bz, rt, rb, segs = 6) {
  const dir = new THREE.Vector3(bx - ax, by - ay, bz - az);
  const len = dir.length();
  if (len < 0.01) return;
  const g = new THREE.CylinderGeometry(rt, rb, len, segs);
  const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
  const mid = new THREE.Vector3((ax + bx) * 0.5, (ay + by) * 0.5, (az + bz) * 0.5);
  const m = new THREE.Matrix4().compose(mid, q, new THREE.Vector3(1, 1, 1));
  g.applyMatrix4(m);
  bucket.push(g);
}

function hitJunction(x, z, cuts, pad = 0) {
  for (let i = 0; i < cuts.length; i++) {
    const c = cuts[i];
    if (Math.hypot(x - c.x, z - c.z) < c.r + pad) return true;
  }
  return false;
}

function ptToPolyDist(px, pz, poly) {
  let best = Infinity;
  for (let i = 0; i < poly.length; i++) {
    const [ax, az] = poly[(i + poly.length - 1) % poly.length];
    const [bx, bz] = poly[i];
    const dx = bx - ax, dz = bz - az;
    const l2 = dx * dx + dz * dz;
    const t = l2 < 1e-6 ? 0 : Math.max(0, Math.min(1, ((px - ax) * dx + (pz - az) * dz) / l2));
    const d = Math.hypot(ax + t * dx - px, az + t * dz - pz);
    if (d < best) best = d;
  }
  return best;
}

function splitRunByCuts(pts, cuts, pad = 0) {
  const segs = [];
  let cur = [];
  for (let i = 0; i < pts.length; i++) {
    const pt = pts[i];
    if (hitJunction(pt[0], pt[1], cuts, pad)) {
      if (cur.length >= 2) segs.push(cur);
      cur = [];
    } else {
      cur.push(pt);
    }
  }
  if (cur.length >= 2) segs.push(cur);
  return segs;
}

function runLength(pts) {
  let acc = 0;
  for (let i = 1; i < pts.length; i++) acc += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
  return acc;
}

function sampleRunAt(pts, sDist) {
  let acc = 0;
  for (let i = 1; i < pts.length; i++) {
    const ax = pts[i - 1][0], az = pts[i - 1][1], bx = pts[i][0], bz = pts[i][1];
    const L = Math.hypot(bx - ax, bz - az);
    if (L < 1e-4) continue;
    if (acc + L >= sDist || i === pts.length - 1) {
      const t = Math.max(0, Math.min(1, (sDist - acc) / L));
      const ux = (bx - ax) / L, uz = (bz - az) / L;
      const g0 = pts[i - 1][2] ?? 12, g1 = pts[i][2] ?? g0;
      return { x: ax + (bx - ax) * t, z: az + (bz - az) * t, ux, uz, gap: g0 + (g1 - g0) * t, yaw: Math.atan2(ux, uz) };
    }
    acc += L;
  }
  const p0 = pts[0], p1 = pts[1] || pts[0];
  const L = Math.hypot(p1[0] - p0[0], p1[1] - p0[1]) || 1;
  const ux = (p1[0] - p0[0]) / L, uz = (p1[1] - p0[1]) / L;
  return { x: p0[0], z: p0[1], ux, uz, gap: p0[2] ?? 12, yaw: Math.atan2(ux, uz) };
}

function addYDoubleLamp(poleBucket, glowBucket, capBucket, px, py, pz, ux, uz, yaw) {
  const rx = -uz, rz = ux;
  // Tapered main shaft + base collar
  addSegmentCyl(poleBucket, px, py, pz, px, py + 6.75, pz, 0.095, 0.145, 8);
  addSegmentCyl(poleBucket, px, py, pz, px, py + 0.42, pz, 0.19, 0.22, 8);
  // True upward-sweeping Y-shaped twin arms from shaft y=6.65 up to luminaire heads at (±1.58, 8.05)
  for (const s of [-1, 1]) {
    const k1x = px + rx * s * 0.92, k1z = pz + rz * s * 0.92;
    const hdx = px + rx * s * 1.58, hdz = pz + rz * s * 1.58;
    addSegmentCyl(poleBucket, px, py + 6.55, pz, k1x, py + 7.98, k1z, 0.065, 0.08, 6);
    addSegmentCyl(poleBucket, k1x, py + 7.98, k1z, hdx, py + 8.05, hdz, 0.055, 0.065, 6);
    addOrientedBox(poleBucket, 0.68, 0.09, 0.28, hdx, py + 8.06, hdz, yaw);
    addOrientedBox(glowBucket, 0.58, 0.04, 0.22, hdx, py + 8.00, hdz, yaw);
    if (capBucket) {
      addOrientedBox(capBucket, 0.72, 0.07, 0.30, hdx, py + 8.13, hdz, yaw);
    }
  }
}

export function initStreetCorridors(scene, { buildings = [], roads = [], heightAt, groundAt, lighting } = {}) {
  if (typeof location !== 'undefined') {
    const qp = new URLSearchParams(location.search);
    if (qp.get('scorridor') === '0' || qp.get('mapfix') === '0') return null;
  }
  const sampleY = (x, z) => {
    const g = typeof groundAt === 'function' ? groundAt(x, z) : NaN;
    if (Number.isFinite(g)) return g;
    const h = typeof heightAt === 'function' ? heightAt(x, z) : NaN;
    return Number.isFinite(h) ? h : 0;
  };
  const roadById = new Map();
  for (const r of roads || []) if (r?.id) roadById.set(r.id, r);

  // Spatial filter for buildings near S01 (人民南路) + S02 (解放路)
  const localBldgs = [];
  for (const b of buildings || []) {
    const p = b?.p;
    if (!p || p.length < 3) continue;
    let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
    for (const [qx, qz] of p) {
      if (qx < x0) x0 = qx; if (qx > x1) x1 = qx;
      if (qz < z0) z0 = qz; if (qz > z1) z1 = qz;
    }
    if (x1 < -580 || x0 > 1340 || z1 < -2260 || z0 > 340) continue;
    localBldgs.push({ p, x0: x0 - 4, x1: x1 + 4, z0: z0 - 4, z1: z1 + 4 });
  }
  const hitsBldg = (x, z) => {
    for (let i = 0; i < localBldgs.length; i++) {
      const b = localBldgs[i];
      if (x < b.x0 || x > b.x1 || z < b.z0 || z > b.z1) continue;
      if (pointInPoly2D(x, z, b.p) || ptToPolyDist(x, z, b.p) < 3.4) return true;
    }
    return false;
  };

  const goldG = [], curbG = [], hedgeG = [], hedgeTopG = [], bollardG = [];
  const rmPoleG = [], rmGlowG = [], jfPoleG = [], jfGlowG = [], jfCapG = [];
  const busRedG = [], busWhiteG = [], busYelG = [];
  const rmTreePts = [], jfTreePts = [];
  let rmYLamps = 0, jfYLamps = 0;

  const addGoldAlongRun = (pts, spacing = 2.8, lift = 0.24) => {
    const L = runLength(pts);
    if (L < 3) return;
    const n = Math.max(1, Math.floor(L / spacing));
    const sp = L / n;
    for (let i = 0; i < n; i++) {
      const st = sampleRunAt(pts, (i + 0.5) * sp);
      const cy = sampleY(st.x, st.z) + lift;
      addOrientedBox(goldG, 0.08, 0.07, sp * 0.96, st.x, cy + 0.92, st.z, st.yaw);
      addOrientedBox(goldG, 0.09, 0.06, sp * 0.96, st.x, cy + 0.30, st.z, st.yaw);
      addOrientedBox(goldG, 0.11, 0.94, 0.11, st.x - st.ux * sp * 0.48, cy + 0.47, st.z - st.uz * sp * 0.48, st.yaw);
      for (const frac of [-0.24, 0, 0.24]) {
        addOrientedBox(goldG, 0.035, 0.62, 0.035, st.x + st.ux * sp * frac, cy + 0.61, st.z + st.uz * sp * frac, st.yaw);
      }
    }
  };

  const addMedianAlongRun = (pts, { poleG, glowG, capG = null, lampStep = 34, lampStart = 24, lift = 0.24 } = {}) => {
    const L = runLength(pts);
    if (L < 12) return 0;
    const segStep = 10.0;
    const nSeg = Math.max(1, Math.round(L / segStep));
    const sl = L / nSeg;
    for (let i = 0; i < nSeg; i++) {
      const st = sampleRunAt(pts, (i + 0.5) * sl);
      const rx = -st.uz, rz = st.ux;
      const cy = sampleY(st.x, st.z) + lift;
      const medW = Math.min(1.60, Math.max(0.95, (st.gap - 10.2) * 0.55));
      const kerbOff = medW * 0.5 + 0.16;
      addOrientedBox(curbG, 0.20, 0.34, sl * 1.02, st.x + rx * kerbOff, cy + 0.06, st.z + rz * kerbOff, st.yaw);
      addOrientedBox(curbG, 0.20, 0.34, sl * 1.02, st.x - rx * kerbOff, cy + 0.06, st.z - rz * kerbOff, st.yaw);
      addOrientedBox(hedgeG, medW, 0.68, sl * 0.98, st.x, cy + 0.42, st.z, st.yaw);
      addOrientedBox(hedgeTopG, Math.max(0.6, medW - 0.06), 0.08, sl * 0.96, st.x, cy + 0.78, st.z, st.yaw);
    }
    const gLen = Math.min(22, L * 0.14);
    if (gLen > 4) {
      addGoldAlongRun([sampleRunAt(pts, 0), sampleRunAt(pts, gLen)].map((s) => [s.x, s.z, s.gap]), 2.8, lift);
      addGoldAlongRun([sampleRunAt(pts, L - gLen), sampleRunAt(pts, L)].map((s) => [s.x, s.z, s.gap]), 2.8, lift);
    }
    let lamps = 0;
    for (let d = lampStart; d < L - 16; d += lampStep) {
      const st = sampleRunAt(pts, d);
      const py = sampleY(st.x, st.z) + lift;
      addYDoubleLamp(poleG, glowG, capG, st.x, py, st.z, st.ux, st.uz, st.yaw);
      lamps++;
    }
    return lamps;
  };

  let sd = 12207;
  const rnd = () => ((sd = (sd * 16807) % 2147483647) / 2147483647);
  const addTreesAlongRun = (pts, targetArr, cuts, { step = 18, sideOff = 18.5, sides = [-1, 1], scMin = 1.48, scMax = 1.84 } = {}) => {
    const L = runLength(pts);
    for (let d = 6; d <= L - 6; d += step) {
      const st = sampleRunAt(pts, d);
      const rx = -st.uz, rz = st.ux;
      for (const s of sides) {
        const wx = st.x + rx * s * (sideOff + (rnd() - 0.5) * 1.1);
        const wz = st.z + rz * s * (sideOff + (rnd() - 0.5) * 1.1);
        if (hitJunction(wx, wz, cuts, 6) || hitsBldg(wx, wz)) continue;
        targetArr.push([wx, sampleY(wx, wz) - 0.08, wz, scMin + rnd() * (scMax - scMin)]);
      }
    }
  };

  // ==================== S01: 人民南路（严格对齐 roads.json 折线） ====================
  const rmSpec = RENMIN_CORRIDOR_SPEC;
  const rmSouthWay = roadById.get(rmSpec.southWayId);
  if (rmSouthWay?.p?.length >= 2) {
    const southPts = resamplePolyline(rmSouthWay.p, 2);
    for (const seg of splitRunByCuts(southPts, rmSpec.junctionCuts, 0)) {
      addGoldAlongRun(seg, 2.8, 0.24);
      const L = runLength(seg);
      for (let d = 6; d < L - 6; d += 6.5) {
        const st = sampleRunAt(seg, d);
        const rx = -st.uz, rz = st.ux;
        for (const s of [-1, 1]) {
          const px = st.x + rx * s * 15.6, pz = st.z + rz * s * 15.6;
          if (hitJunction(px, pz, rmSpec.junctionCuts, 4) || hitsBldg(px, pz)) continue;
          addSegmentCyl(bollardG, px, sampleY(px, pz) + 0.24, pz, px, sampleY(px, pz) + 1.10, pz, 0.065, 0.07, 8);
        }
      }
      addTreesAlongRun(seg, rmTreePts, rmSpec.junctionCuts, { step: 18, sideOff: 19.5 });
    }
  }

  const rmA = roadById.get(rmSpec.dualWayA);
  const rmBs = rmSpec.dualWaysB.map((id) => roadById.get(id)?.p).filter((p) => p?.length >= 2);
  if (rmA?.p?.length >= 2 && rmBs.length) {
    const runs = pairCenterline(rmA.p, rmBs, { step: 2, minZ: -2200, maxZ: -755, maxPairDist: 28 });
    for (const run of runs) {
      for (const seg of splitRunByCuts(run, rmSpec.junctionCuts, 0)) {
        rmYLamps += addMedianAlongRun(seg, { poleG: rmPoleG, glowG: rmGlowG, lampStep: 34, lampStart: 26, lift: 0.24 });
        addTreesAlongRun(seg, rmTreePts, rmSpec.junctionCuts, { step: 18, sideOff: 21.0 });
      }
    }
  }

  // S01 砖红公交港湾（严格贴合所在折线真实切向与车道外缘）
  for (const bay of rmSpec.busBays) {
    const w = roadById.get(bay.wayId);
    if (!w?.p?.length) continue;
    const res = resamplePolyline(w.p, 2);
    let bi = 0, bd = Infinity;
    for (let i = 0; i < res.length; i++) {
      const d = Math.hypot(res[i][0] - bay.targetX, res[i][1] - bay.targetZ);
      if (d < bd) { bd = d; bi = i; }
    }
    const pPrev = res[Math.max(0, bi - 1)], pNext = res[Math.min(res.length - 1, bi + 1)];
    const L = Math.hypot(pNext[0] - pPrev[0], pNext[1] - pPrev[1]) || 1;
    const ux = (pNext[0] - pPrev[0]) / L, uz = (pNext[1] - pPrev[1]) / L;
    const rx = -uz, rz = ux;
    const yaw = Math.atan2(ux, uz);
    const bx = res[bi][0] + rx * bay.side * bay.lat, bz = res[bi][1] + rz * bay.side * bay.lat;
    const by = sampleY(bx, bz) + 0.28;
    addOrientedBox(busRedG, 3.0, 0.05, 26.0, bx, by, bz, yaw);
    addOrientedBox(busWhiteG, 0.16, 0.06, 26.4, bx - rx * bay.side * 1.5, by + 0.006, bz - rz * bay.side * 1.5, yaw);
    addOrientedBox(busWhiteG, 0.16, 0.06, 26.4, bx + rx * bay.side * 1.5, by + 0.006, bz + rz * bay.side * 1.5, yaw);
    for (let k = -2; k <= 2; k++) {
      const zOff = k * 4.4;
      addOrientedBox(busYelG, 0.20, 0.065, 4.6, bx + ux * zOff, by + 0.01, bz + uz * zOff, yaw + (k % 2 === 0 ? 0.42 : -0.42));
    }
  }

  // S01 南风广场西侧花池绿篱与阻车桩
  for (const [ax, az, bx, bz] of rmSpec.nanfengHedgeSegs) {
    const L = Math.hypot(bx - ax, bz - az);
    const ux = (bx - ax) / L, uz = (bz - az) / L;
    const rx = -uz, rz = ux;
    const yaw = Math.atan2(ux, uz);
    const nSeg = Math.max(1, Math.round(L / 10));
    const sl = L / nSeg;
    for (let i = 0; i < nSeg; i++) {
      const d = (i + 0.5) * sl;
      const cx = ax + ux * d - rx * 17.5, cz = az + uz * d - rz * 17.5;
      if (hitsBldg(cx, cz)) continue;
      const cy = sampleY(cx, cz) + 0.18;
      addOrientedBox(curbG, 2.2, 0.40, sl, cx, cy + 0.08, cz, yaw);
      addOrientedBox(hedgeG, 1.7, 0.82, sl * 0.94, cx, cy + 0.52, cz, yaw);
      addOrientedBox(hedgeTopG, 1.62, 0.08, sl * 0.92, cx, cy + 0.95, cz, yaw);
    }
    for (let d = 2; d < L - 2; d += 4.5) {
      const px = ax + ux * d - rx * 15.2, pz = az + uz * d - rz * 15.2;
      if (hitsBldg(px, pz)) continue;
      addSegmentCyl(bollardG, px, sampleY(px, pz) + 0.24, pz, px, sampleY(px, pz) + 1.12, pz, 0.065, 0.07, 8);
    }
  }

  // ==================== S02: 解放路全段（对照真实街景图） ====================
  const jfSpec = JIEFANG_CORRIDOR_SPEC;
  const jfSA = roadById.get(jfSpec.southWayA), jfSB = roadById.get(jfSpec.southWayB);
  if (jfSA?.p?.length >= 2 && jfSB?.p?.length >= 2) {
    const runs = pairCenterline(jfSA.p, [jfSB.p], { step: 2, minZ: -380, maxZ: 270, maxPairDist: 28 });
    for (const run of runs) {
      for (const seg of splitRunByCuts(run, jfSpec.junctionCuts, 0)) {
        addGoldAlongRun(seg, 2.8, 0.24);
        const L = runLength(seg);
        for (let d = 26; d < L - 16; d += 38) {
          const st = sampleRunAt(seg, d);
          addYDoubleLamp(jfPoleG, jfGlowG, jfCapG, st.x, sampleY(st.x, st.z) + 0.24, st.z, st.ux, st.uz, st.yaw);
          jfYLamps++;
        }
        addTreesAlongRun(seg, jfTreePts, jfSpec.junctionCuts, { step: 17, sideOff: 17.5, scMin: 1.42, scMax: 1.76 });
      }
    }
  }
  // S02 中段（红旗—河东）：保留既有 jf-m3 香槟金护栏，仅补齐双侧外缘高大行道树（重点消除东侧裸露）
  for (const id of jfSpec.midTreeWaysB) {
    const w = roadById.get(id);
    if (!w?.p?.length) continue;
    const res = resamplePolyline(w.p, 2);
    for (const seg of splitRunByCuts(res, jfSpec.junctionCuts, 0)) {
      addTreesAlongRun(seg, jfTreePts, jfSpec.junctionCuts, { step: 17, sideOff: 13.8, sides: [1], scMin: 1.40, scMax: 1.72 });
    }
  }
  // S02 中北段与解放北路：花岗岩立缘石 + 修剪立体绿篱 + 银白金顶上扬 Y 字双臂路灯 + 双侧高大行道树
  const jfNBs = jfSpec.northWaysB.map((id) => roadById.get(id)?.p).filter((p) => p?.length >= 2);
  for (const idA of jfSpec.northWaysA) {
    const wA = roadById.get(idA);
    if (!wA?.p?.length || !jfNBs.length) continue;
    const runs = pairCenterline(wA.p, jfNBs, { step: 2, minZ: -2060, maxZ: -930, maxPairDist: 28 });
    for (const run of runs) {
      for (const seg of splitRunByCuts(run, jfSpec.junctionCuts, 0)) {
        jfYLamps += addMedianAlongRun(seg, { poleG: jfPoleG, glowG: jfGlowG, capG: jfCapG, lampStep: 36, lampStart: 22, lift: 0.24 });
        addTreesAlongRun(seg, jfTreePts, jfSpec.junctionCuts, { step: 17, sideOff: 18.8, scMin: 1.45, scMax: 1.80 });
      }
    }
  }

  const root = new THREE.Group();
  root.name = 'street_corridors_s01_s02';
  const po = (m, f) => { m.polygonOffset = true; m.polygonOffsetFactor = f; m.polygonOffsetUnits = f; return m; };
  const addM = (list, mat, cast, order, name) => {
    if (!list.length) return;
    const g = mergeGeometries(list, false);
    list.forEach((x) => x.dispose());
    const m = new THREE.Mesh(g, mat);
    m.name = name; m.castShadow = cast; m.receiveShadow = true; m.renderOrder = order;
    root.add(m);
  };

  addM(goldG, new THREE.MeshStandardMaterial({ color: 0xc9a66b, roughness: 0.42, metalness: 0.68 }), false, 2, 'renmin_gold_guardrails');
  addM(curbG, new THREE.MeshStandardMaterial({ color: 0xb4afa4, roughness: 0.88, metalness: 0.0 }), false, 1, 'renmin_median_kerbs');
  addM(hedgeG, new THREE.MeshStandardMaterial({ color: 0x455b32, roughness: 0.96, metalness: 0.0 }), false, 2, 'renmin_median_hedges');
  addM(hedgeTopG, new THREE.MeshStandardMaterial({ color: 0x576f3d, roughness: 0.94, metalness: 0.0 }), false, 2, 'renmin_median_hedges_top');
  addM(rmPoleG, new THREE.MeshStandardMaterial({ color: 0x464b52, roughness: 0.46, metalness: 0.62 }), false, 2, 'renmin_y_lamps');
  addM(rmGlowG, new THREE.MeshStandardMaterial({ color: 0xfff3d8, emissive: 0xffd590, emissiveIntensity: 0.55, roughness: 0.3 }), false, 2, 'renmin_y_lamps_glow');
  addM(jfPoleG, new THREE.MeshStandardMaterial({ color: 0xd8dce0, roughness: 0.38, metalness: 0.55 }), false, 2, 'jiefang_y_lamps_silver');
  addM(jfGlowG, new THREE.MeshStandardMaterial({ color: 0xfff6e2, emissive: 0xffe09a, emissiveIntensity: 0.55, roughness: 0.3 }), false, 2, 'jiefang_y_lamps_glow');
  addM(jfCapG, new THREE.MeshStandardMaterial({ color: 0xd4a23a, roughness: 0.42, metalness: 0.65 }), false, 2, 'jiefang_y_lamps_goldcap');
  addM(bollardG, new THREE.MeshStandardMaterial({ color: 0xaab0b6, roughness: 0.34, metalness: 0.78 }), false, 2, 'renmin_bollards');
  addM(busRedG, po(new THREE.MeshStandardMaterial({ color: 0x8c2d30, roughness: 0.86, metalness: 0.0 }), -3), false, 3, 'renmin_bus_bay_red');
  addM(busWhiteG, po(new THREE.MeshStandardMaterial({ color: 0xe6e6e2, roughness: 0.65, metalness: 0.0 }), -4), false, 4, 'renmin_bus_bay_white');
  addM(busYelG, po(new THREE.MeshStandardMaterial({ color: 0xdca428, roughness: 0.68, metalness: 0.0 }), -4), false, 4, 'renmin_bus_bay_yellow');

  if (rmTreePts.length) {
    const tGrp = createClusteredTreeGroup(rmTreePts, {
      name: 'renmin_plane_trees',
      seed: 1217,
      tones: [0x4c6838, 0x5c7742, 0x435d33, 0x67804a],
      noAO: true,
      receiveShadow: true,
    });
    if (tGrp) root.add(tGrp);
  }
  if (jfTreePts.length) {
    const tGrp2 = createClusteredTreeGroup(jfTreePts, {
      name: 'jiefang_avenue_trees',
      seed: 1223,
      tones: [0x4a6636, 0x5a7540, 0x405a30, 0x647d48],
      noAO: true,
      receiveShadow: true,
    });
    if (tGrp2) root.add(tGrp2);
  }

  scene.add(root);
  lighting?.register?.(root);
  const stats = {
    id: 'S01_S02_corridors',
    yLamps: rmYLamps + jfYLamps,
    rmYLamps,
    jfYLamps,
    busBays: rmSpec.busBays.length,
    planeTrees: rmTreePts.length,
    jiefangTrees: jfTreePts.length,
  };
  if (typeof window !== 'undefined') window.__streetCorridors = stats;
  return stats;
}
