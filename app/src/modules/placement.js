// modules/placement.js — 全城资产与地图空间匹配引擎（纯 JS 计算，受 test/placement.test.js 单测锁定）
// 统一裁决所有道路/人行道/公园/地标周边 3D 资产的落位许可，杜绝：
//   1) 无墙体依托的悬空空调/泛光灯（no_wall_anchor）
//   2) 落入路口/信号灯（junction）与立交桥下禁建区（keepout）
//   3) 穿入既有建筑盒（building）或核心地标净空框（landmark_clear）
//   4) 钟楼 185 m / clutter 265 m 内同功能叠罗汉（core_zone / clutter_zone）
//   5) 公交站台/车辆/树木/街具相互重叠（overlap）
//   6) 与所在功能用地/细颗粒地块冲突（zone_mismatch，细颗粒 parcels 优先于粗 zones）

const JCELL = 32;
const BCELL = 50;
const OCELL = 16;

function bucketPush(map, cell, x, z, item) {
  const k = Math.floor(x / cell) + ',' + Math.floor(z / cell);
  let arr = map.get(k);
  if (!arr) { arr = []; map.set(k, arr); }
  arr.push(item);
}

function queryCells(map, cell, x, z, radius, fn) {
  const x0 = Math.floor((x - radius) / cell), x1 = Math.floor((x + radius) / cell);
  const z0 = Math.floor((z - radius) / cell), z1 = Math.floor((z + radius) / cell);
  for (let gx = x0; gx <= x1; gx++) {
    for (let gz = z0; gz <= z1; gz++) {
      const arr = map.get(gx + ',' + gz);
      if (!arr) continue;
      for (let i = 0; i < arr.length; i++) {
        const res = fn(arr[i]);
        if (res) return res;
      }
    }
  }
  return null;
}

function ringBBox(pts) {
  let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
  for (let i = 0; i < pts.length; i++) {
    const [x, z] = pts[i];
    if (x < x0) x0 = x;
    if (x > x1) x1 = x;
    if (z < z0) z0 = z;
    if (z > z1) z1 = z;
  }
  return [x0, z0, x1, z1];
}

function pointInPoly(x, z, ring) {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const xi = ring[i][0], zi = ring[i][1];
    const xj = ring[j][0], zj = ring[j][1];
    const minX = Math.min(xi, xj), maxX = Math.max(xi, xj);
    const minZ = Math.min(zi, zj), maxZ = Math.max(zi, zj);
    if (x >= minX - 1e-6 && x <= maxX + 1e-6 && z >= minZ - 1e-6 && z <= maxZ + 1e-6) {
      if (Math.abs((x - xi) * (zj - zi) - (z - zi) * (xj - xi)) <= 1e-5) return true;
    }
    if ((zi > z) !== (zj > z) && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) {
      inside = !inside;
    }
  }
  return inside;
}

function compilePolys(rawList, keyProp) {
  const out = [];
  if (!Array.isArray(rawList)) return out;
  for (const item of rawList) {
    if (!Array.isArray(item?.p) || item.p.length < 3) continue;
    const val = item[keyProp];
    if (!val) continue;
    const bb = Array.isArray(item.bb) && item.bb.length === 4 ? item.bb : ringBBox(item.p);
    out.push({ val, bb, p: item.p });
  }
  return out;
}

function lookupPoly(list, x, z) {
  for (let i = 0; i < list.length; i++) {
    const rec = list[i];
    const bb = rec.bb;
    if (x < bb[0] - 1e-6 || x > bb[2] + 1e-6 || z < bb[1] - 1e-6 || z > bb[3] + 1e-6) continue;
    if (pointInPoly(x, z, rec.p)) return rec.val;
  }
  return null;
}

// Extract geometric crossings of different named arterial roads (trunk/primary/secondary) that
// pass straight through each other without splitting into >= 3 ways (missed by deg >= 3 heuristic),
// while strictly sparing street_noon & temple_noon Render Gate corridors.
export function extractArterialCrossings(roads = []) {
  const out = [];
  if (!Array.isArray(roads) || !roads.length) return out;
  const art = roads.filter(
    (r) => r && (r.c === 'trunk' || r.c === 'primary' || r.c === 'secondary') && Array.isArray(r.p) && r.p.length >= 2,
  );
  for (let i = 0; i < art.length; i++) {
    const A = art[i];
    for (let j = i + 1; j < art.length; j++) {
      const B = art[j];
      if (A.n && B.n && A.n === B.n) continue;
      for (let ia = 0; ia + 1 < A.p.length; ia++) {
        const [ax, az] = A.p[ia], [bx, bz] = A.p[ia + 1];
        const rx = bx - ax, rz = bz - az;
        const la = Math.hypot(rx, rz);
        if (la < 1e-4) continue;
        for (let ib = 0; ib + 1 < B.p.length; ib++) {
          const [cx, cz] = B.p[ib], [dx, dz] = B.p[ib + 1];
          const sx = dx - cx, sz = dz - cz;
          const den = rx * sz - rz * sx;
          if (Math.abs(den) < 1e-9) continue;
          const qx = cx - ax, qz = cz - az;
          const t = (qx * sz - qz * sx) / den;
          const u = (qx * rz - qz * rx) / den;
          if (t < 0 || t > 1 || u < 0 || u > 1) continue;
          const lb = Math.hypot(sx, sz) || 1;
          if (Math.abs(den) / (la * lb) < 0.45) continue;
          const jx = ax + t * rx, jz = az + t * rz;
          if (jx >= 480 && jx <= 1160 && jz >= -870 && jz <= -460) continue; // street_noon protection
          if (jx >= 350 && jx <= 650 && jz >= 850 && jz <= 1200) continue;   // temple_noon protection
          if (!out.some((q) => Math.hypot(q[0] - jx, q[1] - jz) < 6)) out.push([jx, jz]);
        }
      }
    }
  }
  return out;
}

export function createPlacement({
  roads = [],
  colGrid = null,
  atlas = null,
  landmarks = [],
  coreCenter = [0, 0],
  coreRadius = 185,
  clutterRadius = 265,
} = {}) {
  const junctions = [];
  const jGrid = new Map();
  const addJunction = (x, z) => {
    if (!Number.isFinite(x) || !Number.isFinite(z)) return;
    const pt = [x, z];
    junctions.push(pt);
    bucketPush(jGrid, JCELL, x, z, pt);
  };

  // 1) 从 N0 路网拓扑度 >= 3 提取交叉口，并合入 atlas.nodes（145 个规划信号灯路口）
  const deg = new Map();
  if (Array.isArray(roads)) {
    for (const r of roads) {
      if (!r?.p || r.p.length < 2) continue;
      for (const [x, z] of r.p) {
        const k = Math.round(x / 3) + ',' + Math.round(z / 3);
        deg.set(k, (deg.get(k) || 0) + 1);
      }
    }
    for (const [k, cnt] of deg) {
      if (cnt >= 3) {
        const [ix, iz] = k.split(',').map(Number);
        addJunction(ix * 3, iz * 3);
      }
    }
    for (const [jx, jz] of extractArterialCrossings(roads)) addJunction(jx, jz);
  }
  if (Array.isArray(atlas?.nodes)) {
    for (const pt of atlas.nodes) addJunction(pt[0], pt[1]);
  }

  // 2) 全城分区、细颗粒地块与粗用地多边形索引
  const parcelPolys = compilePolys(atlas?.parcels, 'lu');
  const zonePolys = compilePolys(atlas?.zones, 'lu');
  const areaPolys = compilePolys(atlas?.areas, 'id');

  const zoneAt = (x, z) => {
    if (!Number.isFinite(x) || !Number.isFinite(z)) return null;
    return lookupPoly(parcelPolys, x, z) ?? lookupPoly(zonePolys, x, z);
  };

  const areaAt = (x, z) => {
    if (!Number.isFinite(x) || !Number.isFinite(z)) return null;
    return lookupPoly(areaPolys, x, z);
  };

  // 3) 禁建区：atlas.keepouts（71 处桥下空间）+ 地标保护区 + 出生点视线轴
  const boxes = []; // { x0, x1, z0, z1, tag }
  const reserveBox = (x0, x1, z0, z1, tag = 'keepout') => {
    boxes.push({ x0: Math.min(x0, x1), x1: Math.max(x0, x1), z0: Math.min(z0, z1), z1: Math.max(z0, z1), tag });
  };
  if (Array.isArray(atlas?.keepouts)) {
    for (const k of atlas.keepouts) {
      if (Array.isArray(k?.bb) && k.bb.length === 4) reserveBox(k.bb[0], k.bb[2], k.bb[1], k.bb[3], 'keepout');
    }
  }
  if (Array.isArray(landmarks)) {
    for (const lm of landmarks) {
      if (!Number.isFinite(lm?.x) || !Number.isFinite(lm?.z)) continue;
      const half = (lm.base || 22) * 0.5 + 8;
      reserveBox(lm.x - half, lm.x + half, lm.z - half, lm.z + half, 'landmark');
    }
  }
  // 默认保护钟楼广场出生视线轴 [-18..18, -58..-26]，避免小蓝车/街具挡正前方视线
  reserveBox(-18, 18, -58, -26, 'spawn_axis');

  // 4) 统一空间互斥哈希网
  const occGrid = new Map();
  const occList = [];
  const counts = { accepted: 0, reserved: 0, rejected: 0, byReason: {}, byTag: {} };

  const nearJunction = (x, z, r = 20) => {
    const r2 = r * r;
    return !!queryCells(jGrid, JCELL, x, z, r + JCELL, ([jx, jz]) => {
      const dx = x - jx, dz = z - jz;
      return (dx * dx + dz * dz) < r2;
    });
  };

  const inKeepout = (x, z, pad = 1.5) => {
    for (let i = 0; i < boxes.length; i++) {
      const b = boxes[i];
      if (x >= b.x0 - pad && x <= b.x1 + pad && z >= b.z0 - pad && z <= b.z1 + pad) return b.tag;
    }
    return null;
  };

  const inBuilding = (x, z, pad = 0.8) => {
    if (!colGrid) return false;
    return !!queryCells(colGrid, BCELL, x, z, BCELL + pad, (rec) => (
      x >= rec.minx - pad && x <= rec.maxx + pad && z >= rec.minz - pad && z <= rec.maxz + pad
    ));
  };

  const minPairDist = (tagA, rA, tagB, rB) => {
    let minD = rA + rB;
    if (tagA === 'civic_bldg' || tagB === 'civic_bldg') minD = Math.max(minD, rA + rB + 1.5);
    else if (tagA === 'busstop' && tagB === 'busstop') minD = Math.max(minD, 55);
    else if (tagA === 'busstop' || tagB === 'busstop') minD = Math.max(minD, 6.0);
    else if (tagA === 'vehicle' && tagB === 'vehicle') minD = Math.max(minD, 7.5);
    else if (tagA === 'tree' && tagB === 'tree') minD = Math.max(minD, 5.5);
    return minD;
  };

  const hasOverlap = (x, z, r, tag) => {
    const maxR = Math.max(r + 6, tag === 'busstop' ? 56 : 10);
    return queryCells(occGrid, OCELL, x, z, maxR, (it) => {
      if (tag === 'wall_mount' && it.tag !== 'wall_mount') return false;
      const d = minPairDist(tag, r, it.tag, it.r);
      const dx = x - it.x, dz = z - it.z;
      return (dx * dx + dz * dz) < d * d ? it : null;
    });
  };

  const reject = (reason) => {
    counts.rejected++;
    counts.byReason[reason] = (counts.byReason[reason] || 0) + 1;
    return { ok: false, reason };
  };

  const reserve = (x, z, r = 2.0, tag = 'landmark', owner = '') => {
    if (!Number.isFinite(x) || !Number.isFinite(z)) return false;
    const item = { x, z, r, tag, owner };
    occList.push(item);
    bucketPush(occGrid, OCELL, x, z, item);
    counts.reserved++;
    return true;
  };

  const claim = ({
    x,
    z,
    r = 1.5,
    tag = 'prop',
    owner = '',
    allowCore = false,
    allowClutterZone = true,
    allowBuilding = false,
    allowKeepout = false,
    junctionClear = 20,
    wallAnchor = null,
    allowedZones = null,
    deniedZones = null,
    strictZone = false,
  } = {}) => {
    if (!Number.isFinite(x) || !Number.isFinite(z)) return reject('invalid_coord');

    if (tag === 'wall_mount') {
      const okAnchor = wallAnchor && Number.isFinite(wallAnchor.x) && Number.isFinite(wallAnchor.z)
        && Number.isFinite(wallAnchor.nx) && Number.isFinite(wallAnchor.nz)
        && Math.hypot(wallAnchor.nx, wallAnchor.nz) > 0.1;
      if (!okAnchor) return reject('no_wall_anchor');
    }

    if (allowedZones || deniedZones) {
      const lu = zoneAt(x, z);
      if (lu) {
        if (deniedZones?.includes(lu)) return reject('zone_mismatch');
        if (allowedZones && !allowedZones.includes(lu)) return reject('zone_mismatch');
      } else if (strictZone && allowedZones) {
        return reject('zone_mismatch');
      }
    }

    const distCore = Math.hypot(x - coreCenter[0], z - coreCenter[1]);
    if (!allowCore && distCore < coreRadius) return reject('core_zone');
    if (!allowClutterZone && distCore < clutterRadius) return reject('clutter_zone');

    if (!allowKeepout) {
      const kt = inKeepout(x, z, tag === 'busstop' ? 3.0 : 1.5);
      if (kt) return reject(kt);
    }

    if (junctionClear > 0 && tag !== 'wall_mount' && nearJunction(x, z, junctionClear)) {
      return reject('junction');
    }

    if (!allowBuilding && tag !== 'wall_mount' && inBuilding(x, z, Math.min(1.5, r * 0.6))) {
      return reject('building');
    }

    if (hasOverlap(x, z, r, tag)) return reject('overlap');

    const item = { x, z, r, tag, owner };
    occList.push(item);
    bucketPush(occGrid, OCELL, x, z, item);
    counts.accepted++;
    counts.byTag[tag] = (counts.byTag[tag] || 0) + 1;
    return { ok: true };
  };

  const stats = () => ({
    junctions: junctions.length,
    keepouts: boxes.length,
    zones: zonePolys.length,
    parcels: parcelPolys.length,
    areas: areaPolys.length,
    totalPlaced: occList.length,
    ...counts,
  });

  return { reserve, reserveBox, claim, nearJunction, inKeepout, inBuilding, zoneAt, areaAt, stats };
}
