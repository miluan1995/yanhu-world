// core/spot_registry.js — Declarative Single Source of Truth for all 16 Yuncheng teleport spots,
// forecourt pads, and generic white-box clearance zones.
import { pointInPoly2D } from './v10_hull.js';

export const SPOTS = {
  zhonglou: {
    name: '运城钟楼广场',
    desc: '老城中轴原点 · 步行可达鼓楼与盬街',
    spawn: true,
    needSl: false,
  },
  gulou: {
    name: '运城鼓楼',
    desc: '老城东街古建地标 · 二层重檐歇山与夜间亮化',
    wx: 320.0, wz: -38.0, yaw: 0.0,
    needSl: false,
  },
  platform: {
    name: '盐湖大道 · 圆形观景台',
    desc: '七彩盐池与天空之镜黄金观景点',
    wx: 1946.42, wz: 2565.34, yaw: 2.122,
    needSl: true,
  },
  rainbow: {
    name: '盐湖彩虹门 · 七彩路',
    desc: '跨度 52.5 m 彩虹拱门与 50 m 跨湖堤路',
    wx: 2024.6, wz: 2514.7, yaw: -1.18,
    needSl: true,
  },
  temple: {
    name: '池神庙（三大殿）',
    desc: '盐湖北岸全国重点文物保护单位',
    wx: 782.2, wz: 866.0, yaw: 0.0,
    needSl: true,
  },
  hongqi: {
    name: '红旗街商业核心',
    desc: '1:1 实景配色商业街区与行道树带',
    wx: 545.0, wz: -556.0, yaw: -1.18,
    needSl: false,
  },
  guandi: {
    name: '解州关帝庙',
    desc: '武庙之祖 · 御书楼与春秋楼中轴线',
    wx: -13522.34, wz: 11388.51, yaw: 0,
    needSl: true,
    courtAxisD: -64,
  },
  shundi: {
    name: '舜帝陵景区',
    desc: '中华德孝文化祖庭 · 千米神道苍柏与皇城古建轴线',
    wx: -6791.3, wz: -12058.0, yaw: 0.0,
    needSl: true,
  },
  museum: {
    name: '运城博物馆',
    desc: '可步入序厅 · 西周青铜圆鼎与《大河之东》',
    wx: 3188.1, wz: -2635.1, yaw: -1.23,
    needSl: true,
    heroTarget: { x: 3240.8, z: -2653.8, maxDist: 65 },
    padSpec: {
      id: 'museum_forecourt_pad',
      cx: 3223.8, cz: -2647.8, rot: -1.23,
      halfX: 62, halfZ: 68,
      lift: 0.35, walkLift: 0.03,
      samples: [
        [3240.8, -2653.8],
        [3188.1, -2635.1],
        [3223.8, -2647.8],
        [3208.0, -2690.0],
        [3256.0, -2610.0],
      ],
    },
    clearZones: [
      { id: 'museum_plaza', cx: 3228.0, cz: -2649.0, r: 122, kind: 'city', wholeBuilding: true },
    ],
  },
  wanda: {
    name: '运城万达广场',
    desc: '可步入三层挑空中庭 · 扶梯与商铺',
    wx: 2910.9, wz: -3122.0, yaw: -1.31,
    needSl: true,
    heroTarget: { x: 2976.6, z: -3139.5, maxDist: 75 },
    padSpec: {
      id: 'wanda_forecourt_pad',
      cx: 2955.3, cz: -3133.8, rot: -1.31,
      halfX: 90, halfZ: 84,
      lift: 0.35, walkLift: 0.03,
      samples: [
        [2976.6, -3139.5],
        [2910.9, -3122.0],
        [2955.3, -3133.8],
        [2945.0, -3195.0],
        [2988.0, -3080.0],
      ],
    },
    clearZones: [
      { id: 'wanda_plaza', cx: 2955.0, cz: -3134.0, r: 118, kind: 'city', wholeBuilding: true },
    ],
  },
  station: {
    name: '运城站（关公广场）',
    desc: '1987 经典站房 · 深古铜关公雕塑与候车室',
    wx: -534.1, wz: -1242.6, yaw: 0.25,
    needSl: false,
    heroTarget: { x: -546.5, z: -1291.0, maxDist: 60 },
  },
  nanfeng: {
    name: '南风广场主雕塑',
    desc: '城市中心地标 · 凤凰主题大广场',
    wx: 568.3, wz: -1384.5, yaw: 0.0,
    needSl: false,
    heroTarget: { x: 568.3, z: -1432.5, maxDist: 55 },
  },
  northstation: {
    name: '运城北站（大西高铁）',
    desc: '晋派重檐斗拱站房 · 12306 候车大厅',
    wx: -1210.7, wz: -9332.0, yaw: 0.22,
    needSl: true,
    heroTarget: { x: -1222.9, z: -9386.6, maxDist: 65 },
    padSpec: {
      id: 'northstation_forecourt_pad',
      cx: -1219.0, cz: -9369.0, rot: 0.22,
      halfX: 88, halfZ: 72,
      lift: 0.45, walkLift: 0.03,
      samples: [
        [-1222.9, -9386.6],
        [-1210.7, -9332.0],
        [-1219.0, -9369.0],
        [-1285.0, -9375.0],
        [-1155.0, -9360.0],
      ],
    },
    clearZones: [
      { id: 'northstation_plaza', cx: -1219.0, cz: -9369.0, r: 112, kind: 'dist' },
      { id: 'northstation_plaza_city', cx: -1219.0, cz: -9369.0, r: 112, kind: 'city', wholeBuilding: true },
    ],
  },
  airport: {
    name: '运城盐湖国际机场',
    desc: '展翅钛银航站楼 · 可步入出发大厅',
    wx: 4152.9, wz: -11297.9, yaw: 0.14,
    needSl: true,
    heroTarget: { x: 4145.9, z: -11347.4, maxDist: 60 },
    padSpec: {
      id: 'airport_forecourt_pad',
      cx: 4148.0, cz: -11333.0, rot: 0.14,
      halfX: 90, halfZ: 68,
      lift: 0.45, walkLift: 0.03,
      samples: [
        [4145.9, -11347.4],
        [4152.9, -11297.9],
        [4148.0, -11333.0],
        [4080.0, -11340.0],
        [4215.0, -11325.0],
      ],
    },
    clearZones: [
      { id: 'airport_plaza', cx: 4148.0, cz: -11333.0, r: 98, kind: 'dist' },
    ],
  },
  hospital: {
    name: '运城市中心医院',
    desc: '河东急救医疗中心 · 救护车与防撞通道',
    wx: 3483.6, wz: -2221.7, yaw: 0.35,
    needSl: true,
    heroTarget: { x: 3474.0, z: -2248.0, maxDist: 35 },
    padSpec: {
      id: 'hospital_forecourt_pad',
      cx: 3478.0, cz: -2236.0, rot: 0.35,
      halfX: 42, halfZ: 38,
      lift: 0.25, walkLift: 0.03,
      samples: [
        [3474.0, -2248.0],
        [3483.6, -2221.7],
        [3478.0, -2236.0],
        [3455.0, -2244.0],
        [3502.0, -2228.0],
      ],
    },
    clearZones: [
      { id: 'hospital_w4_02', cx: 3474.0, cz: -2248.0, r: 46, kind: 'city' },
    ],
  },
  peoplespark: {
    name: '运城人民公园',
    desc: '老城绿肺休闲广场 · 长椅与松林小径',
    wx: -668.9, wz: -292.0, yaw: 0.0,
    needSl: false,
    heroTarget: { x: -668.9, z: -309.0, maxDist: 30 },
    padSpec: {
      id: 'peoplespark_plaza_pad',
      cx: -668.9, cz: -302.0, rot: 0,
      halfX: 46, halfZ: 42,
      lift: 0.12, walkLift: 0.03,
      samples: [
        [-668.9, -309.0],
        [-668.9, -292.0],
        [-695.0, -302.0],
        [-642.0, -302.0],
      ],
    },
  },
  busterminal: {
    name: '运城中心汽车站',
    desc: '城际客运枢纽 · 候车大楼与公交停靠区',
    wx: -1019.2, wz: -3157.7, yaw: 0.12,
    needSl: true,
    heroTarget: { x: -1024.0, z: -3196.0, maxDist: 50 },
    padSpec: {
      id: 'busterminal_plaza_pad',
      cx: -1021.0, cz: -3176.0, rot: 0.12,
      halfX: 54, halfZ: 46,
      lift: 0.30, walkLift: 0.03,
      samples: [
        [-1019.2, -3157.7],
        [-1024.0, -3196.0],
        [-1021.0, -3176.0],
        [-1060.0, -3176.0],
        [-982.0, -3176.0],
      ],
    },
    clearZones: [
      { id: 'busterminal_plaza', cx: -1021.0, cz: -3176.0, r: 62, kind: 'city' },
    ],
  },
  college: {
    name: '运城学院',
    desc: '西北大学城主校区 · 教学楼与图书馆组团',
    wx: -6167.9, wz: -12111.0, yaw: 0.0,
    needSl: true,
    heroTarget: { x: -6167.9, z: -12155.7, maxDist: 55 },
    padSpec: {
      id: 'college_campus_pad',
      cx: -6167.9, cz: -12138.0, rot: 0,
      halfX: 140, halfZ: 120,
      lift: 0.35, walkLift: 0.03,
      samples: [
        [-6167.9, -12111.0],
        [-6167.9, -12155.7],
        [-6228.0, -12150.0],
        [-6112.0, -12150.0],
        [-6167.9, -12138.0],
      ],
    },
    clearZones: [
      { id: 'college_campus', cx: -6167.9, cz: -12155.7, r: 88, kind: 'dist' },
    ],
  },
};

export function pointInPad(pad, x, z) {
  const dx = x - pad.cx;
  const dz = z - pad.cz;
  if (!pad.rot) return Math.abs(dx) <= pad.halfX && Math.abs(dz) <= pad.halfZ;
  const c = Math.cos(pad.rot), s = Math.sin(pad.rot);
  const lx = dx * c - dz * s;
  const lz = dx * s + dz * c;
  return Math.abs(lx) <= pad.halfX && Math.abs(lz) <= pad.halfZ;
}

const EXTRA_CLEAR_ZONES = [
  // Two roofless wall shards in base city_p t_5_5_l0 east of Yuxi (c20), >24m from nearest intact building
  { id: 'yuxi_east_shard_1', kind: 'city', cx: 3056.0, cz: -2314.0, hx: 22.0, hz: 15.0, rot: 0, wholeBuilding: true },
  { id: 'yuxi_east_shard_2', kind: 'city', cx: 3096.6, cz: -2339.1, hx: 6.0, hz: 6.5, rot: 0, wholeBuilding: true },
];

export function registerClearZones(zones = []) {
  if (!Array.isArray(zones) || !zones.length) return 0;
  const seen = new Set(EXTRA_CLEAR_ZONES.map((z) => z.id));
  let added = 0;
  for (const z of zones) {
    if (!z || !z.id || seen.has(z.id)) continue;
    const hasObb = Number.isFinite(z.hx) && z.hx > 0 && Number.isFinite(z.hz) && z.hz > 0;
    const hasCircle = Number.isFinite(z.r) && z.r > 0;
    const hasPoly = Array.isArray(z.poly) && z.poly.length >= 3;
    if (!Number.isFinite(z.cx) || !Number.isFinite(z.cz) || (!hasObb && !hasCircle && !hasPoly)) continue;
    seen.add(z.id);
    const entry = { id: z.id, kind: z.kind || 'city', cx: z.cx, cz: z.cz, r: hasCircle ? z.r : 0 };
    if (hasObb) {
      entry.hx = z.hx;
      entry.hz = z.hz;
      entry.rot = Number.isFinite(z.rot) ? z.rot : 0;
    }
    if (hasPoly) entry.poly = z.poly;
    if (z.wholeBuilding) entry.wholeBuilding = true;
    EXTRA_CLEAR_ZONES.push(entry);
    added++;
  }
  return added;
}

export function getAllClearZones() {
  const zones = [];
  for (const sp of Object.values(SPOTS)) {
    if (Array.isArray(sp.clearZones)) zones.push(...sp.clearZones);
  }
  if (EXTRA_CLEAR_ZONES.length) zones.push(...EXTRA_CLEAR_ZONES);
  return zones;
}

function collapseTriangle(idx, posAttr, isUnsignedPos, t, i0, i1, i2) {
  if (idx) {
    idx.setX(t + 1, i0);
    idx.setX(t + 2, i0);
    return 'idx';
  }
  if (isUnsignedPos && typeof posAttr.setXYZ === 'function') {
    const x0 = posAttr.getX(i0), y0 = posAttr.getY(i0), z0 = posAttr.getZ(i0);
    posAttr.setXYZ(i1, x0, y0, z0);
    posAttr.setXYZ(i2, x0, y0, z0);
    return 'pos';
  }
  posAttr.setY(i0, -250);
  posAttr.setY(i1, -250);
  posAttr.setY(i2, -250);
  return 'pos';
}

function prepareZoneBounds(z) {
  const rot = z.rot || 0;
  z._cos = Math.cos(rot);
  z._sin = Math.sin(rot);
  if (z.poly && z.poly.length >= 3) {
    let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
    for (let i = 0; i < z.poly.length; i++) {
      const px = z.poly[i][0], pz = z.poly[i][1];
      if (px < minX) minX = px;
      if (px > maxX) maxX = px;
      if (pz < minZ) minZ = pz;
      if (pz > maxZ) maxZ = pz;
    }
    if (z.r > 0) {
      if (z.cx - z.r > minX) minX = z.cx - z.r;
      if (z.cx + z.r < maxX) maxX = z.cx + z.r;
      if (z.cz - z.r > minZ) minZ = z.cz - z.r;
      if (z.cz + z.r < maxZ) maxZ = z.cz + z.r;
    }
    z._minX = minX; z._maxX = maxX; z._minZ = minZ; z._maxZ = maxZ;
  } else if (z.hx > 0 && z.hz > 0) {
    const ex = Math.abs(z._cos) * z.hx + Math.abs(z._sin) * z.hz;
    const ez = Math.abs(z._sin) * z.hx + Math.abs(z._cos) * z.hz;
    z._minX = z.cx - ex; z._maxX = z.cx + ex; z._minZ = z.cz - ez; z._maxZ = z.cz + ez;
  } else {
    z._minX = z.cx - z.r; z._maxX = z.cx + z.r; z._minZ = z.cz - z.r; z._maxZ = z.cz + z.r;
  }
}

function zoneHitsCentroid(z, cx, cz) {
  if (z._minX === undefined) prepareZoneBounds(z);
  if (cx < z._minX || cx > z._maxX || cz < z._minZ || cz > z._maxZ) return false;
  const dx = cx - z.cx;
  const dz = cz - z.cz;
  if (z.poly && z.poly.length >= 3) {
    if (z.r > 0 && dx * dx + dz * dz > z.r * z.r) return false;
    return pointInPoly2D(cx, cz, z.poly);
  }
  if (z.hx > 0 && z.hz > 0) {
    const c = z._cos;
    const s = z._sin;
    const lx = dx * c - dz * s;
    const lz = dx * s + dz * c;
    return Math.abs(lx) < z.hx && Math.abs(lz) < z.hz;
  }
  return Math.hypot(dx, dz) < z.r;
}

const _CLEAR_CELL = 64;
const _CLEAR_INV = 1 / _CLEAR_CELL;
function _clearCellKey(gx, gz) {
  return ((gx + 32768) << 16) | ((gz + 32768) & 0xffff);
}

// Shared idempotent white-box suppression across district & city tiles
export function clearGenericBoxes(scene, zones = getAllClearZones(), Matrix4Ctor = null) {
  if (!scene || !zones.length) return 0;
  const fastClear = (() => {
    try {
      return typeof location === 'undefined' || new URLSearchParams(location.search).get('fastclear') !== '0';
    } catch {
      return true;
    }
  })();
  for (let i = 0; i < zones.length; i++) prepareZoneBounds(zones[i]);
  const M4 = Matrix4Ctor ? new Matrix4Ctor() : null;
  let clearedTris = 0;
  const parentGroups = new Map();
  scene.traverse((o) => {
    if (!o.isMesh || o.isInstancedMesh || !o.geometry?.attributes?.position) return;
    if (o.userData?.cityGround || o.userData?.cityKind || o.material?.userData?.cityKind) return;
    const nm = o.name || '';
    const isDistBld = nm === 'dist-bn' || nm === 'dist-bld';
    const isCityBld = nm === 'city-l0' || nm === 'city-l1' || nm === 'city-l2' || nm === 'city-band' || !!o.userData?.cityWalls;
    if (!isDistBld && !isCityBld) return;
    const key = o.parent || o;
    if (!parentGroups.has(key)) parentGroups.set(key, []);
    parentGroups.get(key).push({ o, isDistBld, isCityBld });
  });

  for (const entries of parentGroups.values()) {
    const meshStates = [];
    const groupExpandedBoxes = [];

    for (const { o, isDistBld, isCityBld } of entries) {
      const matchingZones = zones.filter((z) => (z.kind === 'dist' && isDistBld) || (z.kind === 'city' && isCityBld));
      if (!matchingZones.length) continue;

      o.userData.__spotCleared = o.userData.__spotCleared || new Set();
      const todo = matchingZones.filter((z) => !o.userData.__spotCleared.has(z.id));
      if (!todo.length) continue;
      for (const z of todo) o.userData.__spotCleared.add(z.id);

      const g = o.geometry;
      const posAttr = g.attributes.position;
      const idx = g.index;
      const rawPosArr = posAttr.data?.array || posAttr.array;
      const isUnsignedPos = !(rawPosArr instanceof Float32Array || rawPosArr instanceof Float64Array);
      o.updateMatrixWorld(true);
      const e = M4 ? M4.copy(o.matrixWorld).elements : o.matrixWorld.elements;

      let activeTodo = todo;
      let uMinX = -Infinity, uMaxX = Infinity, uMinZ = -Infinity, uMaxZ = Infinity;
      let cellGrid = null;
      let largeZones = null;
      if (fastClear) {
        if (!g.boundingBox && typeof g.computeBoundingBox === 'function') g.computeBoundingBox();
        const bb = g.boundingBox;
        let mMinX = Infinity, mMaxX = -Infinity, mMinZ = Infinity, mMaxZ = -Infinity;
        if (bb && Number.isFinite(bb.min.x) && Number.isFinite(bb.max.x)) {
          const xs = [bb.min.x, bb.max.x];
          const ys = [bb.min.y, bb.max.y];
          const zs = [bb.min.z, bb.max.z];
          for (let xi = 0; xi < 2; xi++) {
            for (let yi = 0; yi < 2; yi++) {
              for (let zi = 0; zi < 2; zi++) {
                const wx = e[0] * xs[xi] + e[4] * ys[yi] + e[8] * zs[zi] + e[12];
                const wz = e[2] * xs[xi] + e[6] * ys[yi] + e[10] * zs[zi] + e[14];
                if (wx < mMinX) mMinX = wx;
                if (wx > mMaxX) mMaxX = wx;
                if (wz < mMinZ) mMinZ = wz;
                if (wz > mMaxZ) mMaxZ = wz;
              }
            }
          }
          mMinX -= 1.0; mMaxX += 1.0; mMinZ -= 1.0; mMaxZ += 1.0;
          activeTodo = [];
          for (let k = 0; k < todo.length; k++) {
            const z = todo[k];
            if (z._maxX >= mMinX && z._minX <= mMaxX && z._maxZ >= mMinZ && z._minZ <= mMaxZ) {
              activeTodo.push(z);
            }
          }
          if (!activeTodo.length) continue;
        }
        uMinX = Infinity; uMaxX = -Infinity; uMinZ = Infinity; uMaxZ = -Infinity;
        cellGrid = new Map();
        largeZones = [];
        for (let k = 0; k < activeTodo.length; k++) {
          const z = activeTodo[k];
          if (z._minX < uMinX) uMinX = z._minX;
          if (z._maxX > uMaxX) uMaxX = z._maxX;
          if (z._minZ < uMinZ) uMinZ = z._minZ;
          if (z._maxZ > uMaxZ) uMaxZ = z._maxZ;
          const gx0 = Math.floor(z._minX * _CLEAR_INV);
          const gx1 = Math.floor(z._maxX * _CLEAR_INV);
          const gz0 = Math.floor(z._minZ * _CLEAR_INV);
          const gz1 = Math.floor(z._maxZ * _CLEAR_INV);
          if ((gx1 - gx0 + 1) * (gz1 - gz0 + 1) > 256) {
            largeZones.push(z);
          } else {
            for (let gx = gx0; gx <= gx1; gx++) {
              for (let gz = gz0; gz <= gz1; gz++) {
                const ck = _clearCellKey(gx, gz);
                let bucket = cellGrid.get(ck);
                if (!bucket) { bucket = []; cellGrid.set(ck, bucket); }
                bucket.push(z);
              }
            }
          }
        }
      }

      const rawArr = posAttr.array;
      const fastPos = fastClear
        && !posAttr.isInterleavedBufferAttribute
        && posAttr.itemSize === 3
        && (rawArr instanceof Float32Array || rawArr instanceof Float64Array)
        && e[4] === 0 && e[8] === 0 && e[2] === 0 && e[6] === 0;
      const e0 = e[0], e10 = e[10], e12 = e[12], e14 = e[14];
      const inv3 = 1 / 3;
      const toW = fastPos
        ? (vi) => {
            const o3 = vi * 3;
            return [rawArr[o3] * e0 + e12, rawArr[o3 + 2] * e10 + e14];
          }
        : (vi) => {
            const x = posAttr.getX(vi), y = posAttr.getY(vi), z = posAttr.getZ(vi);
            return [e[0] * x + e[4] * y + e[8] * z + e[12], e[2] * x + e[6] * y + e[10] * z + e[14]];
          };
      const toW3 = (vi) => {
        const x = posAttr.getX(vi), y = posAttr.getY(vi), z = posAttr.getZ(vi);
        return [
          e[0] * x + e[4] * y + e[8] * z + e[12],
          e[1] * x + e[5] * y + e[9] * z + e[13],
          e[2] * x + e[6] * y + e[10] * z + e[14],
        ];
      };
      const isL2Mesh = (o.name || '') === 'city-l2';
      const allowWhole = !isL2Mesh;
      const st = { o, g, posAttr, idx, isUnsignedPos, toW, posChanged: false, idxChanged: false };
      meshStates.push(st);

      const markChanged = (kind) => {
        if (kind === 'idx') st.idxChanged = true;
        else st.posChanged = true;
      };

      const cnt = idx ? idx.count : posAttr.count;
      const wholeHitTris = [];
      for (let t = 0; t + 2 < cnt; t += 3) {
        const i0 = idx ? idx.getX(t) : t;
        const i1 = idx ? idx.getX(t + 1) : t + 1;
        const i2 = idx ? idx.getX(t + 2) : t + 2;
        if (i0 === i1 || i1 === i2 || i0 === i2) continue;
        let cx, cz;
        if (fastPos) {
          const o0 = i0 * 3, o1 = i1 * 3, o2 = i2 * 3;
          cx = ((rawArr[o0] + rawArr[o1] + rawArr[o2]) * inv3) * e0 + e12;
          cz = ((rawArr[o0 + 2] + rawArr[o1 + 2] + rawArr[o2 + 2]) * inv3) * e10 + e14;
        } else {
          const p0 = toW(i0), p1 = toW(i1), p2 = toW(i2);
          cx = (p0[0] + p1[0] + p2[0]) / 3;
          cz = (p0[1] + p1[1] + p2[1]) / 3;
        }
        if (fastClear && (cx < uMinX || cx > uMaxX || cz < uMinZ || cz > uMaxZ)) continue;
        let hitWhole = false;
        let hitPerTri = false;
        if (fastClear) {
          const bucket = cellGrid.get(_clearCellKey(Math.floor(cx * _CLEAR_INV), Math.floor(cz * _CLEAR_INV)));
          if (bucket) {
            for (let k = 0; k < bucket.length; k++) {
              const z = bucket[k];
              if (!zoneHitsCentroid(z, cx, cz)) continue;
              if (z.wholeBuilding && allowWhole) hitWhole = true;
              else { hitPerTri = true; break; }
            }
          }
          if (!hitPerTri && largeZones.length) {
            for (let k = 0; k < largeZones.length; k++) {
              const z = largeZones[k];
              if (!zoneHitsCentroid(z, cx, cz)) continue;
              if (z.wholeBuilding && allowWhole) hitWhole = true;
              else { hitPerTri = true; break; }
            }
          }
        } else {
          for (let k = 0; k < activeTodo.length; k++) {
            const z = activeTodo[k];
            if (!zoneHitsCentroid(z, cx, cz)) continue;
            if (z.wholeBuilding && allowWhole) {
              hitWhole = true;
            } else {
              hitPerTri = true;
              break;
            }
          }
        }
        if (!hitPerTri && !hitWhole) continue;
        // city-l2 merges both 50 m LOD2 terrain triangles and building boxes into one mesh;
        // never collapse large flat horizontal terrain triangles (prevents sky holes under S4/outer clear zones).
        if (isL2Mesh) {
          const w0 = toW3(i0), w1 = toW3(i1), w2 = toW3(i2);
          const ux = w1[0] - w0[0], uy = w1[1] - w0[1], uz = w1[2] - w0[2];
          const vx = w2[0] - w0[0], vy = w2[1] - w0[1], vz = w2[2] - w0[2];
          const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
          const nLen = Math.hypot(nx, ny, nz);
          if (nLen > 1e-6) {
            const absNy = Math.abs(ny) / nLen;
            const maxEdgeXZ = Math.max(
              Math.hypot(ux, uz),
              Math.hypot(w2[0] - w1[0], w2[2] - w1[2]),
              Math.hypot(vx, vz)
            );
            if (absNy > 0.7 && maxEdgeXZ > 36.0) continue;
          }
        }
        if (hitPerTri) {
          markChanged(collapseTriangle(idx, posAttr, isUnsignedPos, t, i0, i1, i2));
          clearedTris++;
        } else if (hitWhole) {
          wholeHitTris.push({ t, cx, cz });
        }
      }

      if (wholeHitTris.length > 0) {
        let hMinX = Infinity, hMaxX = -Infinity, hMinZ = Infinity, hMaxZ = -Infinity;
        for (const h of wholeHitTris) {
          if (h.cx < hMinX) hMinX = h.cx;
          if (h.cx > hMaxX) hMaxX = h.cx;
          if (h.cz < hMinZ) hMinZ = h.cz;
          if (h.cz > hMaxZ) hMaxZ = h.cz;
        }
        const winMinX = hMinX - 100, winMaxX = hMaxX + 100;
        const winMinZ = hMinZ - 100, winMaxZ = hMaxZ + 100;
        const hitTSet = new Set(wholeHitTris.map((h) => h.t));
        const nearTris = [];
        for (let t = 0; t + 2 < cnt; t += 3) {
          const i0 = idx ? idx.getX(t) : t;
          const i1 = idx ? idx.getX(t + 1) : t + 1;
          const i2 = idx ? idx.getX(t + 2) : t + 2;
          if (i0 === i1 || i1 === i2 || i0 === i2) continue;
          const p0 = toW(i0), p1 = toW(i1), p2 = toW(i2);
          const cx = (p0[0] + p1[0] + p2[0]) / 3;
          const cz = (p0[1] + p1[1] + p2[1]) / 3;
          if (cx >= winMinX && cx <= winMaxX && cz >= winMinZ && cz <= winMaxZ) {
            nearTris.push({ t, i0, i1, i2, p0, p1, p2, hit: hitTSet.has(t) });
          }
        }
        const par = new Int32Array(nearTris.length);
        for (let i = 0; i < par.length; i++) par[i] = i;
        const find = (a) => {
          while (par[a] !== a) {
            par[a] = par[par[a]];
            a = par[a];
          }
          return a;
        };
        const union = (a, b) => {
          const ra = find(a), rb = find(b);
          if (ra !== rb) par[ra] = rb;
        };
        const keyMap = new Map();
        for (let i = 0; i < nearTris.length; i++) {
          const tr = nearTris[i];
          for (const p of [tr.p0, tr.p1, tr.p2]) {
            const k = `${Math.round(p[0] * 2)},${Math.round(p[1] * 2)}`;
            if (keyMap.has(k)) union(i, keyMap.get(k));
            else keyMap.set(k, i);
          }
        }
        const hitRoots = new Set();
        for (let i = 0; i < nearTris.length; i++) {
          if (nearTris[i].hit) hitRoots.add(find(i));
        }
        const compBoxes = new Map();
        for (let i = 0; i < nearTris.length; i++) {
          const r = find(i);
          if (!hitRoots.has(r)) continue;
          let box = compBoxes.get(r);
          if (!box) {
            box = { minX: Infinity, maxX: -Infinity, minZ: Infinity, maxZ: -Infinity, list: [] };
            compBoxes.set(r, box);
          }
          const tr = nearTris[i];
          box.list.push(tr);
          for (const p of [tr.p0, tr.p1, tr.p2]) {
            if (p[0] < box.minX) box.minX = p[0];
            if (p[0] > box.maxX) box.maxX = p[0];
            if (p[1] < box.minZ) box.minZ = p[1];
            if (p[1] > box.maxZ) box.maxZ = p[1];
          }
        }
        for (const box of compBoxes.values()) {
          if (box.maxX - box.minX <= 160 && box.maxZ - box.minZ <= 160 && box.list.length <= 2000) {
            for (const tr of box.list) {
              markChanged(collapseTriangle(idx, posAttr, isUnsignedPos, tr.t, tr.i0, tr.i1, tr.i2));
              clearedTris++;
            }
            groupExpandedBoxes.push([box.minX - 0.5, box.maxX + 0.5, box.minZ - 0.5, box.maxZ + 0.5]);
          } else {
            for (const tr of box.list) {
              if (!tr.hit) continue;
              markChanged(collapseTriangle(idx, posAttr, isUnsignedPos, tr.t, tr.i0, tr.i1, tr.i2));
              clearedTris++;
            }
          }
        }
      }
    }

    if (groupExpandedBoxes.length > 0) {
      for (const st of meshStates) {
        const { g, posAttr, idx, isUnsignedPos, toW } = st;
        const cnt = idx ? idx.count : posAttr.count;
        for (let t = 0; t + 2 < cnt; t += 3) {
          const i0 = idx ? idx.getX(t) : t;
          const i1 = idx ? idx.getX(t + 1) : t + 1;
          const i2 = idx ? idx.getX(t + 2) : t + 2;
          if (i0 === i1 || i1 === i2 || i0 === i2) continue;
          const p0 = toW(i0), p1 = toW(i1), p2 = toW(i2);
          const cx = (p0[0] + p1[0] + p2[0]) / 3;
          const cz = (p0[1] + p1[1] + p2[1]) / 3;
          for (let b = 0; b < groupExpandedBoxes.length; b++) {
            const box = groupExpandedBoxes[b];
            if (cx >= box[0] && cx <= box[1] && cz >= box[2] && cz <= box[3]) {
              const kind = collapseTriangle(idx, posAttr, isUnsignedPos, t, i0, i1, i2);
              if (kind === 'idx') st.idxChanged = true;
              else st.posChanged = true;
              clearedTris++;
              break;
            }
          }
        }
      }
    }

    for (const st of meshStates) {
      if (st.idxChanged && st.idx) st.idx.needsUpdate = true;
      if (st.posChanged) {
        st.posAttr.needsUpdate = true;
        st.g.computeBoundingSphere();
      }
    }
  }
  return clearedTris;
}
