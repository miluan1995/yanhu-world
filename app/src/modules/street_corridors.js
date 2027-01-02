// modules/street_corridors.js — Street-by-street real-photo fidelity module (0 new binary assets, 0 dynamic lights).
// Uses exact roads.json polyline pairing so medians, guardrails, lamps & bus bays sit dead-center on actual carriageways.
//   S01 (PR #121 / #122): 人民南路全段 — 香槟金中央护栏 / 立体绿篱中央隔离带 / 深炭灰上扬 Y 字双臂 LED 灯 / 4 处砖红公交港湾 / 法桐林荫道 / 南风广场绿篱阻车桩
//   S02 (PR #122):       解放路全段 — 鼓楼南金护栏 / 红旗—河东东侧补种大树 / 河东以北与解放北路立体绿篱 / 银白金顶上扬 Y 字双臂路灯 / 全段高大行道树
//   S03 (PR #123):       河东东街全段 — 核心段香槟金护栏+红灯笼灯杆+花岗岩矮绿篱+砖红非机动带+石球阻车桩 / 东段立体绿篱+银白 Y 字灯+法桐拱形林荫
//   S04 (PR #123):       红旗东街全段 — 香槟金护栏(黄底座)+绿框白护栏与方正绿篱+高家垣风红拱蓝梁过街天桥+高大法桐/国槐林荫
//   S05 (PR #124):       禹都东街全段 — 加宽花岗岩立体绿篱+月季花带+圆锥桧柏+深炭灰 Y 字双臂灯+砖红非机动带+成熟法桐林荫
//   S06 (PR #124):       红旗西街全段 — 中央花岗岩绿篱+圆锥桧柏+白杆绿翼双臂灯+两侧绿篱+浓密阔叶/垂柳行道树
//   S07 (PR #124):       河东西街全段 — 浅灰缘石中央绿篱+圆锥桧柏+窄幅侧分带+银白 T 形双臂灯+蓝灰人行护栏+跨街蓝色指路龙门架
//   S08 (PR #125):       滨湖大道全段 — 香槟金中央护栏+临湖彩虹慢行绿道+深色观湖护栏+仿古宫灯双臂灯杆+木栈观景台+湖城双侧林荫
//   S09 (PR #125):       槐东路全段 — 宽段立体绿篱桧柏/窄段香槟金护栏+银白 Y 字双臂灯+两侧绿篱与成熟行道树
//   S10 (PR #124):       中银南路全段 — 红旗以北香槟金护栏/以南保留双黄线+主辅双向立体绿篱隔离带+银白 Y 字双臂灯+外侧行道树
//   S11–S14 (PR #128):   凤凰路/潞村街/禹都西街/工农西街 + 全走廊夜间地面光池 addLampPool 与昼夜自发光联动
//   PR #131:             3 条主干道延伸段 + 8 条无名次干/支路（主城 N0 主次路网 100%） + 老城盬街/八一市场/北阜巷/阜巷灯笼市集与暖灯
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { createClusteredTreeGroup } from './vegetation.js';
import { pointInPoly2D } from '../core/v10_hull.js';
import { addLampPool } from './lightpool.js';

export const N0_CORRIDOR_BOUNDS = { x0: -819.63, x1: 2462.53, z0: -2297.62, z1: 1696.31 };

export function resolveCorridorSampleY(x, z, { heightAt, groundAt, n0Bounds = N0_CORRIDOR_BOUNDS } = {}) {
  const h = typeof heightAt === 'function' ? heightAt(x, z) : NaN;
  const inN0 = x >= n0Bounds.x0 && x <= n0Bounds.x1 && z >= n0Bounds.z0 && z <= n0Bounds.z1;
  if (inN0 || z > n0Bounds.z1) {
    const g = typeof groundAt === 'function' ? groundAt(x, z) : NaN;
    if (Number.isFinite(g)) return g;
    return Number.isFinite(h) ? h : 0;
  }
  // Outside N0 north/east/west (z <= n0Bounds.z1), roads.js drapes roads.json ribbons on heightAt(x, z);
  // avoid boot-time groundAt(x, z) falling through to saltlake_far's -50.25 m pit rim / coarse overshoot.
  if (Number.isFinite(h)) return h;
  const g = typeof groundAt === 'function' ? groundAt(x, z) : NaN;
  return Number.isFinite(g) ? g : 0;
}

export const N0_CORE_STREET_SIGNS = [
  { id: 'n0_renmin_s_sign',   title: '人民南路', sub: 'RENMIN SOUTH RD',   x: 758.9,  z: -1349.5, yaw: -2.747 },
  { id: 'n0_jiefang_sign',    title: '解放路',   sub: 'JIEFANG RD',        x: -132.3, z: -1187.2, yaw: -2.752 },
  { id: 'n0_hedong_e_sign',   title: '河东东街', sub: 'HEDONG EAST ST',    x: 1076.9, z: -1318.2, yaw: 1.931 },
  { id: 'n0_hongqi_e_sign',   title: '红旗东街', sub: 'HONGQI EAST ST',    x: 1824.1, z: -1070.4, yaw: 1.975 },
  { id: 'n0_yudu_e_sign',     title: '禹都东街', sub: 'YUDU EAST ST',      x: 983.6,  z: -2061.9, yaw: 2.373 },
  { id: 'n0_hongqi_w_sign',   title: '红旗西街', sub: 'HONGQI WEST ST',    x: -422.9, z: -166.9,  yaw: -1.169 },
  { id: 'n0_hedong_w_sign',   title: '河东西街', sub: 'HEDONG WEST ST',    x: -453.4, z: -745.0,  yaw: 1.794 },
  { id: 'n0_binhu_sign',      title: '滨湖大道', sub: 'BINHU AVE',         x: 1605.5, z: 459.7,   yaw: -0.864 },
  { id: 'n0_huaidong_sign',   title: '槐东路',   sub: 'HUAIDONG RD',       x: 2084.8, z: -1467.8, yaw: 0.407 },
  { id: 'n0_zhongyin_s_sign', title: '中银南路', sub: 'ZHONGYIN SOUTH RD', x: 1493.6, z: -1194.4, yaw: 0.383 },
  { id: 'n0_fenghuang_sign',  title: '凤凰路',   sub: 'FENGHUANG RD',      x: -270.9, z: -764.3,  yaw: 0.658 },
  { id: 'n0_lucun_sign',      title: '潞村街',   sub: 'LUCUN ST',          x: 96.9,   z: -1523.0, yaw: -1.317 },
  { id: 'n0_yudu_w_sign',     title: '禹都西街', sub: 'YUDU WEST ST',      x: -198.2, z: -907.9,  yaw: -0.749 },
  { id: 'n0_gongnong_w_sign', title: '工农西街', sub: 'GONGNONG WEST ST',  x: -613.7, z: -2296.1, yaw: 1.896 },
];

export const OLD_TOWN_WAYFINDING_SIGNS = [
  { id: 'old_gujie_sign',       title: '盬街',     sub: 'GUJIE ANCIENT ST', x: 68.7,   z: 162.4,   yaw: 0.374 },
  { id: 'old_bayi_sign',        title: '八一市场', sub: 'BAYI MARKET',      x: -265.2, z: -1008.7, yaw: 1.529 },
  { id: 'old_beifu_sign',       title: '北阜巷',   sub: 'BEIFU ALLEY',      x: 335.1,  z: -777.2,  yaw: 0.403 },
  { id: 'old_fu_sign',          title: '阜巷',     sub: 'FU ALLEY',         x: 511.4,  z: -352.5,  yaw: 0.375 },
  { id: 'south_yanhu_ave_sign', title: '盐湖大道', sub: 'YANHU AVE',        x: 1278.7, z: 1340.9,  yaw: 0.550 },
];

function makeN0StreetSignTex(title, sub) {
  if (typeof document === 'undefined') return null;
  const cv = document.createElement('canvas');
  cv.width = 384;
  cv.height = 128;
  const ctx = cv.getContext('2d');
  ctx.fillStyle = '#154b8a';
  ctx.fillRect(0, 0, 384, 128);
  ctx.strokeStyle = '#e8eff7';
  ctx.lineWidth = 6;
  ctx.strokeRect(6, 6, 372, 116);
  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = 'bold 48px "Microsoft YaHei", sans-serif';
  ctx.fillText(title, 192, 52);
  ctx.font = 'bold 24px "Microsoft YaHei", sans-serif';
  ctx.fillStyle = '#dce8f6';
  ctx.fillText(sub, 192, 96);
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

export const N0_GANTRY_PANEL_SPECS = {
  S07_hedong_west: {
    forwardDir: [1, 0],
    fwd: {
      left: { arrow: '↑', title: '解放路 · 人民南路', sub: 'JIEFANG RD · RENMIN S. RD' },
      right: { arrow: '↗', title: '凤凰路 · 南风广场', sub: 'FENGHUANG RD · NANFENG PLAZA' },
    },
    rev: {
      left: { arrow: '↑', title: '圣惠南路 · 客运西站', sub: 'SHENGHUI S. RD · WEST STATION' },
      right: { arrow: '↖', title: '禹都西街 · 盐湖西', sub: 'YUDU WEST ST · WEST YANHU' },
    },
  },
  gw_saltlake: {
    forwardDir: [0, 1],
    fwd: {
      left: { arrow: '↑', title: '盐湖大道 · 中国死海', sub: 'YANHU AVE · SALT LAKE' },
      right: { arrow: '→', title: '滨湖大道 · 池神庙', sub: 'BINHU AVE · CHISHEN TEMPLE' },
    },
    rev: {
      left: { arrow: '↑', title: '解放南路 · 鼓楼', sub: 'JIEFANG S. RD · GULOU' },
      right: { arrow: '↗', title: '红旗东街 · 人民南路', sub: 'HONGQI E. ST · RENMIN S. RD' },
    },
  },
  gw_hongqi_e: {
    forwardDir: [1, 0],
    fwd: {
      left: { arrow: '↑', title: '机场大道 · 运城机场', sub: 'AIRPORT AVE · YUNCHENG AIRPORT' },
      right: { arrow: '→', title: '学苑南路 · 东城区', sub: 'XUEYUAN S. RD · EAST DISTRICT' },
    },
    rev: {
      left: { arrow: '↑', title: '红旗东街 · 市中心', sub: 'HONGQI E. ST · DOWNTOWN' },
      right: { arrow: '↗', title: '槐东路 · 河东东街', sub: 'HUAIDONG RD · HEDONG E. ST' },
    },
  },
  gw_zhongyin_n: {
    forwardDir: [0, -1],
    fwd: {
      left: { arrow: '↑', title: '中银大道 · 运城北站', sub: 'ZHONGYIN AVE · NORTH STATION' },
      right: { arrow: '→', title: '禹都大道 · 工农东街', sub: 'YUDU AVE · GONGNONG E. ST' },
    },
    rev: {
      left: { arrow: '↑', title: '中银南路 · 南风广场', sub: 'ZHONGYIN S. RD · NANFENG PLAZA' },
      right: { arrow: '↗', title: '禹都东街 · 河东东街', sub: 'YUDU E. ST · HEDONG E. ST' },
    },
  },
};

export function resolveGantryFacePanels(spec, ux, uz) {
  if (!spec) return null;
  const dot = ux * spec.forwardDir[0] + uz * spec.forwardDir[1];
  const plusU = dot >= 0 ? spec.fwd : spec.rev;
  const minusU = dot >= 0 ? spec.rev : spec.fwd;
  return {
    '-1': { '-1': plusU.left, '1': plusU.right },
    '1': { '-1': minusU.right, '1': minusU.left },
  };
}

export function makeN0GantryPanelTex(panel) {
  if (typeof document === 'undefined' || !panel) return null;
  const cv = document.createElement('canvas');
  cv.width = 512;
  cv.height = 256;
  const ctx = cv.getContext('2d');
  ctx.fillStyle = '#124f96';
  ctx.fillRect(0, 0, 512, 256);
  ctx.strokeStyle = '#f2f6fb';
  ctx.lineWidth = 5;
  if (ctx.roundRect) {
    ctx.beginPath();
    ctx.roundRect(10, 10, 492, 236, 12);
    ctx.stroke();
    ctx.lineWidth = 2;
    ctx.strokeStyle = 'rgba(242,246,251,0.45)';
    ctx.beginPath();
    ctx.roundRect(18, 18, 476, 220, 8);
    ctx.stroke();
  } else {
    ctx.strokeRect(10, 10, 492, 236);
  }
  ctx.strokeStyle = 'rgba(242,246,251,0.5)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(116, 44);
  ctx.lineTo(116, 212);
  ctx.stroke();
  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = 'bold 74px "Microsoft YaHei", "SimHei", sans-serif';
  ctx.fillText(panel.arrow || '↑', 68, 124);
  ctx.font = 'bold 42px "Microsoft YaHei", "SimHei", sans-serif';
  ctx.fillText(panel.title || '', 306, 104, 366);
  ctx.fillStyle = '#d7e6f7';
  ctx.font = 'bold 19px "Microsoft YaHei", "SimHei", sans-serif';
  ctx.fillText(panel.sub || '', 306, 172, 366);
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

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
    { wayId: 'way/1179993477', targetX: 1126, targetZ: -480, lat: 12.6, side: -1 },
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

export const HEDONG_CORRIDOR_SPEC = {
  id: 'S03_hedong_east_st',
  name: '河东东街',
  wayA: 'way/483894486',
  wayB: 'way/483897908',
  junctionCuts: [
    { x: -33, z: -905, r: 30 },    // 解放路口
    { x: 817, z: -1201, r: 34 },   // 人民南路/南风广场口
    { x: 1360, z: -1440, r: 32 },  // 中银南路口
    { x: 2022, z: -1690, r: 30 },  // 槐东路口
  ],
  redLaneZones: [
    { x: 745, z: -1202 },
    { x: 882, z: -1255 },
    { x: 1298, z: -1412 },
  ],
};

export const HONGQI_CORRIDOR_SPEC = {
  id: 'S04_hongqi_east_st',
  name: '红旗东街',
  westWayId: 'way/376237286',
  dualWayA: 'way/376240224',
  dualWayB: 'way/357208501',
  junctionCuts: [
    { x: 162, z: -395, r: 30 },    // 解放路口
    { x: 445, z: -510, r: 22 },    // 辅街口
    { x: 1011, z: -748, r: 32 },   // 人民南路口
    { x: 1598, z: -985, r: 32 },   // 中银南路口
    { x: 2193, z: -1241, r: 30 },  // 槐东路口
  ],
  overpassTarget: { x: 1265, z: -852 },
};

export const YUDU_CORRIDOR_SPEC = {
  id: 'S05_yudu_east_st',
  name: '禹都东街',
  wayA: 'way/376406467',
  wayB: 'way/1178243960',
  minZ: -2750,
  maxZ: -1010,
  junctionCuts: [
    { x: -82, z: -1029, r: 30 },    // 解放路/禹都西街口
    { x: 615, z: -1705, r: 36 },    // 人民南路口
    { x: 1106, z: -2205, r: 36 },   // 中银南路口
    { x: 1563, z: -2690, r: 34 },   // 槐东路口
  ],
};

export const ZHONGYIN_CORRIDOR_SPEC = {
  id: 'S10_zhongyin_south_rd',
  name: '中银南路',
  mainWayId: 'way/483894468',
  sideEastId: 'way/483894511',
  sideWestId: 'way/483894523',
  junctionCuts: [
    { x: 1721, z: -674, r: 28 },    // 南端路口
    { x: 1598, z: -980, r: 34 },    // 红旗东街口
    { x: 1404, z: -1461, r: 34 },   // 河东东街口
    { x: 1106, z: -2198, r: 36 },   // 禹都东街口
  ],
};

export const HONGQI_WEST_CORRIDOR_SPEC = {
  id: 'S06_hongqi_west_st',
  name: '红旗西街',
  wayA: 'way/141301317',
  wayB: 'way/376240222',
  minX: -1260,
  maxX: 165,
  junctionCuts: [
    { x: 160, z: -396, r: 32 },     // 解放路口
    { x: -101, z: -285, r: 28 },    // 凤凰路口
    { x: -608, z: -72, r: 30 },     // 西城墙路口
    { x: -1209, z: 184, r: 32 },    // 圣惠南路口
  ],
};

export const HEDONG_WEST_CORRIDOR_SPEC = {
  id: 'S07_hedong_west_st',
  name: '河东西街',
  wayA: 'way/295324741',
  wayB: 'way/1180001725',
  junctionCuts: [
    { x: -42, z: -905, r: 30 },     // 解放路口
    { x: -260, z: -816, r: 34 },    // 凤凰路/禹都西街口
    { x: -635, z: -722, r: 24 },    // 支路口
    { x: -856, z: -661, r: 28 },    // 西端节点
  ],
  gantryTarget: { x: -455, z: -762 },
};

export const CORRIDOR_LAMP_OWNED_WAYS = new Set([
  'way/376406467', 'way/1178243960', // S05 禹都东街
  'way/141301317', 'way/376240222',  // S06 红旗西街
  'way/295324741', 'way/1180001725', // S07 河东西街
  'way/392016319', 'way/483338291',  // S08 滨湖大道
  'way/483897907', 'way/848211001',  // S09 槐东路
  'way/483894468', 'way/483894511', 'way/483894523', // S10 中银南路
  'way/296015828',                   // S11 凤凰路
  'way/483894466', 'way/483894517',  // S12 潞村街
  'way/804016833', 'way/804016832',  // S13 禹都西街
  'way/1037888507',                  // S14 工农西街
  'way/141301345', 'way/484226005',  // EXT 解放路南延
  'way/357208506', 'way/1178733946', // EXT 红旗东街东延
  'way/215305019',                   // EXT 中银南路北延
  'way/296015846', 'way/296015824', 'way/296015825', 'way/296015826',
  'way/376237682', 'way/483337318', 'way/1037863390',
  'way/1183483329', 'way/1183483330', 'way/473467137', // 无名次干/支路
  'way/484225997', 'way/484226008', // HANDOFF 解放南延—盐湖大道过渡段
]);

export function isNearN0Gantry(x, z, gantries = [], radius = 20) {
  if (!Array.isArray(gantries) || !gantries.length) return false;
  const r2 = radius * radius;
  for (let i = 0; i < gantries.length; i++) {
    const g = gantries[i];
    if (!g) continue;
    const dx = x - g.x, dz = z - g.z;
    if (dx * dx + dz * dz < r2) return true;
  }
  return false;
}

export const OUTER_HANDOFF_SPECS = {
  saltlakeLink: {
    id: 'HANDOFF_jiefang_saltlake',
    wayA: 'way/484225997',
    wayB: 'way/484226008',
    minZ: 1245,
    maxZ: 1960,
    junctionCuts: [{ x: 1214, z: 1241, r: 32 }],
  },
  gatewayTargets: [
    { id: 'gw_saltlake', wayId: 'way/484226008', targetX: 1320, targetZ: 1410 },
    { id: 'gw_hongqi_e', wayId: 'way/357208506', pairWayId: 'way/1178733946', targetX: 2430, targetZ: -1366 },
    { id: 'gw_zhongyin_n', wayId: 'way/215305019', targetX: 830, targetZ: -2880 },
  ],
};

export const ARTERIAL_EXT_SPECS = {
  jiefangSouth: {
    id: 'EXT_jiefang_south',
    wayA: 'way/141301345',
    wayB: 'way/484226005',
    junctionCuts: [{ x: 419, z: 288, r: 30 }, { x: 1214, z: 1241, r: 32 }],
  },
  hongqiEastExt: {
    id: 'EXT_hongqi_east',
    wayA: 'way/357208506',
    wayB: 'way/1178733946',
    junctionCuts: [{ x: 2195, z: -1240, r: 34 }, { x: 2775, z: -1555, r: 30 }],
  },
  zhongyinNorthExt: {
    id: 'EXT_zhongyin_north',
    wayId: 'way/215305019',
    junctionCuts: [{ x: 1087, z: -2249, r: 34 }, { x: 781, z: -3000, r: 28 }],
  },
};

export const CONNECTOR_BRANCH_SPECS = {
  westSecondary: { id: 'BR_west_secondary', wayId: 'way/296015846', w: 16, goldMedian: true, junctionCuts: [{ x: -1207, z: 190, r: 30 }, { x: -273, z: -782, r: 32 }] },
  singleBranches: [
    { id: 'BR_sw_ns', wayId: 'way/296015824', w: 12, junctionCuts: [{ x: -617, z: -72, r: 28 }, { x: 30, z: 1191, r: 28 }] },
    { id: 'BR_south_mid', wayId: 'way/296015825', w: 12, junctionCuts: [{ x: -299, z: 663, r: 24 }, { x: 424, z: 286, r: 28 }] },
    { id: 'BR_east_ns_s', wayId: 'way/296015826', w: 12, junctionCuts: [{ x: 962, z: 30, r: 24 }, { x: 677, z: -612, r: 24 }] },
    { id: 'BR_east_ns_n', wayId: 'way/376237682', w: 12, junctionCuts: [{ x: 677, z: -612, r: 24 }, { x: 448, z: -1096, r: 26 }] },
    { id: 'BR_south_ew', wayId: 'way/483337318', w: 12, junctionCuts: [{ x: 424, z: 286, r: 28 }, { x: 1282, z: -126, r: 30 }] },
    { id: 'BR_west_loop', wayId: 'way/1037863390', w: 12, junctionCuts: [{ x: -768, z: -690, r: 26 }] },
  ],
  swDualBranch: { id: 'BR_sw_dual', wayA: 'way/1183483329', wayB: 'way/1183483330', junctionCuts: [{ x: -626, z: 1669, r: 26 }, { x: -1350, z: 2214, r: 26 }] },
};

export const OLD_TOWN_PED_SPECS = {
  gujie: {
    id: 'OLD_gujie_promenade',
    wayId: 'way/296015829',
    // Strictly exclude Zhonglou core (95 m) and both Gujie archways so props.js, Render Gate street_noon & paifang stay clear
    excludeZones: [{ x: 0, z: 0, r: 95 }, { x: -99, z: -281, r: 26 }, { x: 151.9, z: 392.0, r: 18 }, { x: 152.0, z: 468.0, r: 18 }, { x: 168, z: 432, r: 24 }],
  },
  bayiMarket: {
    id: 'OLD_bayi_market',
    wayIds: ['way/473467136', 'way/1179993419', 'way/1179993420'],
    excludeZones: [{ x: -153, z: -1014, r: 16 }, { x: -390, z: -1019, r: 16 }],
  },
  alleys: [
    { id: 'OLD_beifu_alley', wayId: 'way/376237282', excludeZones: [{ x: 230, z: -1014, r: 18 }, { x: 442, z: -515, r: 16 }] },
    { id: 'OLD_fu_alley', wayId: 'way/376237287', excludeZones: [{ x: 442, z: -515, r: 16 }, { x: 586, z: -152, r: 18 }] },
  ],
};

export const FENGHUANG_CORRIDOR_SPEC = {
  id: 'S11_fenghuang_rd',
  name: '凤凰路',
  wayId: 'way/296015828',
  junctionCuts: [
    { x: -244, z: -1389, r: 28 },
    { x: -286, z: -809, r: 34 },
    { x: -101, z: -285, r: 30 },
  ],
};

export const LUCUN_CORRIDOR_SPEC = {
  id: 'S12_lucun_st',
  name: '潞村街',
  wayIds: ['way/483894466', 'way/483894517'],
  junctionCuts: [
    { x: 608, z: -1706, r: 32 },
    { x: -244, z: -1389, r: 28 },
  ],
};

export const YUDU_WEST_CORRIDOR_SPEC = {
  id: 'S13_yudu_west_st',
  name: '禹都西街',
  wayIds: ['way/804016833', 'way/804016832'],
  junctionCuts: [
    { x: -93, z: -1023, r: 28 },
    { x: -286, z: -809, r: 32 },
  ],
};

export const GONGNONG_WEST_CORRIDOR_SPEC = {
  id: 'S14_gongnong_west_st',
  name: '工农西街',
  wayId: 'way/1037888507',
  junctionCuts: [
    { x: -991, z: -2177, r: 26 },
    { x: -615, z: -2303, r: 26 },
  ],
};

export const BINHU_CORRIDOR_SPEC = {
  id: 'S08_binhu_ave',
  name: '滨湖大道',
  eastWayId: 'way/392016319',
  westWayId: 'way/483338291',
  minX: -680,
  maxX: 2920,
  junctionCuts: [
    { x: 2436, z: -283, r: 30 },  // 槐东路南延接点
    { x: 1127, z: 897, r: 36 },   // 盐湖观景/中段分叉东端
    { x: 995, z: 978, r: 36 },    // 盐湖观景/中段分叉西端
    { x: 151, z: 1722, r: 28 },   // 解放南延/西段路口
  ],
  viewingDecks: [
    { wayId: 'way/392016319', targetX: 2040, targetZ: 95 },   // 006号灯杆风东段观景平台
    { wayId: 'way/392016319', targetX: 1410, targetZ: 656 },  // 中段临湖木栈观景台
  ],
};

export const HUAIDONG_CORRIDOR_SPEC = {
  id: 'S09_huaidong_rd',
  name: '槐东路',
  wayA: 'way/483897907',
  wayB: 'way/848211001',
  junctionCuts: [
    { x: 2476, z: -783, r: 28 },   // 南端路口
    { x: 2198, z: -1244, r: 34 },  // 红旗东街口
    { x: 2006, z: -1684, r: 34 },  // 河东东街口
    { x: 1568, z: -2698, r: 36 },  // 禹都东街口
  ],
};

/** 3-point weighted smoothing keeping run endpoints anchored (eliminates paired-polyline kink steps). */
export function smoothRun(pts, iters = 2) {
  if (!Array.isArray(pts) || pts.length < 3) return pts || [];
  let cur = pts.map((p) => p.slice());
  for (let it = 0; it < iters; it++) {
    const nxt = cur.map((p) => p.slice());
    for (let i = 1; i < cur.length - 1; i++) {
      nxt[i][0] = cur[i - 1][0] * 0.25 + cur[i][0] * 0.5 + cur[i + 1][0] * 0.25;
      nxt[i][1] = cur[i - 1][1] * 0.25 + cur[i][1] * 0.5 + cur[i + 1][1] * 0.25;
      if (cur[i].length > 2) nxt[i][2] = cur[i - 1][2] * 0.25 + cur[i][2] * 0.5 + cur[i + 1][2] * 0.25;
    }
    cur = nxt;
  }
  return cur;
}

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

/** Computes separation-belt centerlines between a main arterial road and a parallel side road. */
export function sideBeltRuns(mainPts, sidePts, { step = 2, mainHalfW = 8.2, sideHalfW = 2.4, minGap = 1.1, maxDist = 26 } = {}) {
  if (!Array.isArray(mainPts) || mainPts.length < 2 || !Array.isArray(sidePts) || sidePts.length < 2) return [];
  const res = resamplePolyline(mainPts, step);
  const runs = [];
  let cur = [];
  for (let i = 0; i < res.length; i++) {
    const [mx, mz] = res[i];
    const [d, sx, sz] = nearestOnWays(mx, mz, [sidePts]);
    const gap = d - mainHalfW - sideHalfW;
    if (d <= maxDist && gap >= minGap && d > 0.01) {
      const off = mainHalfW + gap * 0.5;
      cur.push([mx + ((sx - mx) / d) * off, mz + ((sz - mz) / d) * off, gap]);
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

export function computeSlopedBoxParams(ax, ay, az, bx, by, bz, lenScale = 1.02) {
  const dx = bx - ax, dy = by - ay, dz = bz - az;
  const horizLen = Math.hypot(dx, dz);
  if (horizLen < 1e-4) return null;
  const yaw = Math.atan2(dx, dz);
  const rawRotX = dy === 0 ? 0 : -Math.atan2(dy, horizLen);
  const rotX = Math.max(-0.32, Math.min(0.32, rawRotX));
  const slopeLen = Math.hypot(horizLen, dy) * lenScale;
  return { mx: (ax + bx) * 0.5, my: (ay + by) * 0.5, mz: (az + bz) * 0.5, yaw, rotX, slopeLen };
}

function addSlopedBox(bucket, w, h, ax, ay, az, bx, by, bz, lenScale = 1.02) {
  const p = computeSlopedBoxParams(ax, ay, az, bx, by, bz, lenScale);
  if (!p) return;
  addOrientedBox(bucket, w, h, p.slopeLen, p.mx, p.my, p.mz, p.yaw, p.rotX);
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
  addLampPool(px, py, pz, Math.atan2(rz, -rx), { reach: 1.55, h: 8.4, k: 1.05, double: true, warm: false });
}

function addSingleUrbanLamp(poleBucket, glowBucket, px, py, pz, rx, rz, yaw, inwardSign) {
  addSegmentCyl(poleBucket, px, py, pz, px, py + 7.4, pz, 0.085, 0.13, 8);
  addSegmentCyl(poleBucket, px, py, pz, px, py + 0.38, pz, 0.17, 0.20, 8);
  const k1x = px + rx * inwardSign * 0.90, k1z = pz + rz * inwardSign * 0.90;
  const hdx = px + rx * inwardSign * 1.55, hdz = pz + rz * inwardSign * 1.55;
  addSegmentCyl(poleBucket, px, py + 7.15, pz, k1x, py + 8.05, k1z, 0.058, 0.072, 6);
  addSegmentCyl(poleBucket, k1x, py + 8.05, k1z, hdx, py + 8.15, hdz, 0.05, 0.06, 6);
  addOrientedBox(poleBucket, 0.64, 0.085, 0.26, hdx, py + 8.16, hdz, yaw);
  addOrientedBox(glowBucket, 0.54, 0.04, 0.20, hdx, py + 8.10, hdz, yaw);
  addLampPool(px, py, pz, Math.atan2(rz * inwardSign, -rx * inwardSign), { reach: 1.55, h: 8.2, k: 1.0, double: false, warm: false });
}

function addRedLanternPole(poleBucket, lanternBucket, px, py, pz, ux, uz, yaw) {
  const rx = -uz, rz = ux;
  addSegmentCyl(poleBucket, px, py, pz, px, py + 7.2, pz, 0.085, 0.135, 8);
  addSegmentCyl(poleBucket, px, py, pz, px, py + 0.35, pz, 0.18, 0.21, 8);
  for (const s of [-1, 1]) {
    const lx = px + rx * s * 0.72, lz = pz + rz * s * 0.72;
    addSegmentCyl(poleBucket, px, py + 5.85, pz, lx, py + 5.85, lz, 0.035, 0.04, 6);
    // Chinese festive red lantern hanging on arterial pole (matches Hedong East St photos)
    const lg = new THREE.SphereGeometry(0.28, 8, 6);
    lg.scale(1.0, 1.32, 1.0);
    lg.translate(lx, py + 5.38, lz);
    lanternBucket.push(lg);
    addOrientedBox(poleBucket, 0.16, 0.06, 0.16, lx, py + 5.74, lz, yaw);
    addOrientedBox(poleBucket, 0.12, 0.05, 0.12, lx, py + 5.01, lz, yaw);
  }
  addLampPool(px, py, pz, Math.atan2(rz, -rx), { reach: 0.8, h: 6.4, k: 0.85, double: true, warm: true });
}

function addPedOverpass(beamBucket, archBucket, glassBucket, cx, cy, cz, ux, uz, yaw) {
  const rx = -uz, rz = ux;
  const span = 27.0, deckY = cy + 5.85;
  // Blue-grey box-girder main deck + vertical side piers clear of carriageway
  addOrientedBox(beamBucket, span, 0.72, 3.6, cx, deckY, cz, yaw);
  addOrientedBox(beamBucket, span + 0.6, 0.18, 4.0, cx, deckY + 0.38, cz, yaw);
  for (const s of [-1, 1]) {
    const px = cx + rx * s * 12.6, pz = cz + rz * s * 12.6;
    addOrientedBox(beamBucket, 1.1, 5.9, 2.4, px, cy + 2.95, pz, yaw);
    // Side glass/parapet deck rails along bridge
    addOrientedBox(glassBucket, span, 1.15, 0.12, cx + ux * s * 1.65, deckY + 0.96, cz + uz * s * 1.65, yaw);
    // Side stairs descending outward parallel to street
    const stStartX = px + rx * s * 1.25, stStartZ = pz + rz * s * 1.25;
    for (let k = 0; k < 6; k++) {
      const f = k / 5;
      const sx = stStartX + ux * (k * 1.65);
      const sz = stStartZ + uz * (k * 1.65);
      const sy = deckY * (1 - f) + cy * f;
      addOrientedBox(beamBucket, 2.1, 0.32, 1.75, sx, sy, sz, yaw);
    }
    // Red steel twin arch ribs spanning across the street (Gaojiayuan bridge style)
    const archSegs = 12;
    for (let k = 0; k < archSegs; k++) {
      const t0 = k / archSegs, t1 = (k + 1) / archSegs;
      const l0 = (t0 - 0.5) * span, l1 = (t1 - 0.5) * span;
      const h0 = deckY + 0.3 + Math.sin(t0 * Math.PI) * 3.85;
      const h1 = deckY + 0.3 + Math.sin(t1 * Math.PI) * 3.85;
      const ox = ux * s * 1.68, oz = uz * s * 1.68;
      addSegmentCyl(archBucket, cx + rx * l0 + ox, h0, cz + rz * l0 + oz, cx + rx * l1 + ox, h1, cz + rz * l1 + oz, 0.18, 0.18, 8);
      if (k > 0 && k < archSegs && k % 2 === 0) {
        addSegmentCyl(archBucket, cx + rx * l0 + ox, deckY + 0.35, cz + rz * l0 + oz, cx + rx * l0 + ox, h0, cz + rz * l0 + oz, 0.055, 0.055, 6);
      }
    }
  }
}

function addConicalCypress(trunkBucket, foliageBucket, px, py, pz, h = 3.2, r = 0.65) {
  addSegmentCyl(trunkBucket, px, py, pz, px, py + 0.78, pz, 0.075, 0.105, 6);
  // 5 layered organic splayed tiers with rotated 6-gon silhouettes so close-ups read as cypress, not smooth cones
  const tiers = [
    { rt: 0.28, rb: r * 1.06, ch: h * 0.28, cy: py + 0.96 + h * 0.06, rot: 0.0, ox: 0.02, oz: -0.02 },
    { rt: 0.24, rb: r * 0.90, ch: h * 0.27, cy: py + 0.96 + h * 0.21, rot: 0.52, ox: -0.03, oz: 0.02 },
    { rt: 0.19, rb: r * 0.74, ch: h * 0.26, cy: py + 0.96 + h * 0.36, rot: 0.18, ox: 0.02, oz: 0.03 },
    { rt: 0.13, rb: r * 0.56, ch: h * 0.25, cy: py + 0.96 + h * 0.51, rot: 0.78, ox: -0.02, oz: -0.02 },
    { rt: 0.05, rb: r * 0.36, ch: h * 0.26, cy: py + 0.96 + h * 0.66, rot: 0.35, ox: 0.0, oz: 0.0 },
  ];
  for (const t of tiers) {
    const cg = new THREE.CylinderGeometry(t.rt, t.rb, t.ch, 6);
    cg.rotateY(t.rot);
    cg.translate(px + t.ox, t.cy, pz + t.oz);
    foliageBucket.push(cg);
  }
}

function addGreenWingYLamp(whitePoleBucket, greenWingBucket, glowBucket, px, py, pz, ux, uz, yaw) {
  const rx = -uz, rz = ux;
  addSegmentCyl(whitePoleBucket, px, py, pz, px, py + 7.1, pz, 0.09, 0.14, 8);
  addSegmentCyl(whitePoleBucket, px, py, pz, px, py + 0.40, pz, 0.18, 0.21, 8);
  for (const s of [-1, 1]) {
    const wx = px + rx * s * 0.95, wz = pz + rz * s * 0.95;
    const hdx = px + rx * s * 1.58, hdz = pz + rz * s * 1.58;
    // Emerald-green V-wing decorative bracket (Hongqi West St signature)
    addSegmentCyl(greenWingBucket, px, py + 6.40, pz, wx, py + 7.65, wz, 0.075, 0.095, 6);
    addSegmentCyl(greenWingBucket, px, py + 6.72, pz, wx * 0.6 + px * 0.4, py + 7.42, wz * 0.6 + pz * 0.4, 0.055, 0.065, 6);
    // White twin luminaire arms & heads
    addSegmentCyl(whitePoleBucket, wx, py + 7.65, wz, hdx, py + 7.95, hdz, 0.052, 0.062, 6);
    addOrientedBox(whitePoleBucket, 0.66, 0.09, 0.28, hdx, py + 7.96, hdz, yaw);
    addOrientedBox(glowBucket, 0.56, 0.04, 0.22, hdx, py + 7.90, hdz, yaw);
  }
  addLampPool(px, py, pz, Math.atan2(rz, -rx), { reach: 1.55, h: 8.4, k: 1.05, double: true, warm: false });
}

function addTSilverLamp(poleBucket, glowBucket, px, py, pz, ux, uz, yaw) {
  const rx = -uz, rz = ux;
  addSegmentCyl(poleBucket, px, py, pz, px, py + 7.4, pz, 0.085, 0.135, 8);
  addSegmentCyl(poleBucket, px, py, pz, px, py + 0.36, pz, 0.17, 0.20, 8);
  for (const s of [-1, 1]) {
    const hdx = px + rx * s * 1.45, hdz = pz + rz * s * 1.45;
    addSegmentCyl(poleBucket, px, py + 7.36, pz, hdx, py + 7.45, hdz, 0.055, 0.068, 6);
    addOrientedBox(poleBucket, 0.62, 0.08, 0.26, hdx, py + 7.47, hdz, yaw);
    addOrientedBox(glowBucket, 0.52, 0.04, 0.20, hdx, py + 7.42, hdz, yaw);
  }
  addLampPool(px, py, pz, Math.atan2(rz, -rx), { reach: 1.45, h: 8.0, k: 1.0, double: true, warm: false });
}

function addOverheadGantry(steelBucket, boardBucket, stripeBucket, cx, cy, cz, ux, uz, yaw, panelSpec = null, panelSink = null) {
  const rx = -uz, rz = ux;
  const halfSpan = 12.5;
  for (const s of [-1, 1]) {
    const px = cx + rx * s * halfSpan, pz = cz + rz * s * halfSpan;
    addSegmentCyl(steelBucket, px, cy, pz, px, cy + 7.6, pz, 0.24, 0.28, 8);
    addOrientedBox(steelBucket, 0.72, 0.42, 0.72, px, cy + 0.21, pz, yaw);
  }
  // Horizontal double-chord truss beam spanning street
  addOrientedBox(steelBucket, halfSpan * 2 + 0.6, 0.30, 0.30, cx, cy + 6.95, cz, yaw);
  addOrientedBox(steelBucket, halfSpan * 2 + 0.6, 0.26, 0.26, cx, cy + 6.25, cz, yaw);
  for (let k = -4; k <= 4; k++) {
    addOrientedBox(steelBucket, 0.16, 0.72, 0.22, cx + rx * (k * 2.8), cy + 6.60, cz + rz * (k * 2.8), yaw);
  }
  const resolvedPanels = panelSpec && panelSink ? resolveGantryFacePanels(panelSpec, ux, uz) : null;
  // Two highway-blue guide signboards mounted on BOTH outer faces of the truss (clear of chord beams at ±0.15 m)
  for (const s of [-1, 1]) {
    const bx = cx + rx * s * 4.4, bz = cz + rz * s * 4.4;
    for (const face of [-1, 1]) {
      const px = bx + ux * face * 0.26, pz = bz + uz * face * 0.26;
      addOrientedBox(boardBucket, 5.8, 2.5, 0.08, px, cy + 6.75, pz, yaw);
      const fx = bx + ux * face * 0.315, fz = bz + uz * face * 0.315;
      addOrientedBox(stripeBucket, 5.5, 0.08, 0.04, fx, cy + 7.88, fz, yaw);
      addOrientedBox(stripeBucket, 5.5, 0.08, 0.04, fx, cy + 5.62, fz, yaw);
      addOrientedBox(stripeBucket, 0.08, 2.34, 0.04, fx - rx * 2.71, cy + 6.75, fz - rz * 2.71, yaw);
      addOrientedBox(stripeBucket, 0.08, 2.34, 0.04, fx + rx * 2.71, cy + 6.75, fz + rz * 2.71, yaw);
      if (resolvedPanels) {
        const pData = resolvedPanels[String(face)]?.[String(s)];
        if (pData) {
          panelSink.push({
            x: bx + ux * face * 0.310,
            y: cy + 6.75,
            z: bz + uz * face * 0.310,
            ry: face < 0 ? Math.atan2(-ux, -uz) : Math.atan2(ux, uz),
            panel: pData,
          });
        }
      }
    }
  }
}

function addPalaceLanternMast(mastBucket, lanternBucket, px, py, pz, rx, rz, yaw, inwardSign) {
  // Antique bronze/charcoal square mast + stone plinth (006号灯杆 style)
  addOrientedBox(mastBucket, 0.48, 0.45, 0.48, px, py + 0.225, pz, yaw);
  addOrientedBox(mastBucket, 0.22, 8.4, 0.22, px, py + 4.2, pz, yaw);
  addOrientedBox(mastBucket, 0.34, 0.14, 0.34, px, py + 8.42, pz, yaw);
  // Upper arm toward carriageway + hanging palace drum lantern
  const uLen = 1.75;
  const uax = px + rx * inwardSign * (uLen * 0.5), uaz = pz + rz * inwardSign * (uLen * 0.5);
  addOrientedBox(mastBucket, uLen, 0.10, 0.10, uax, py + 7.65, uaz, yaw);
  addSegmentCyl(mastBucket, px, py + 7.10, pz, px + rx * inwardSign * 0.72, py + 7.62, pz + rz * inwardSign * 0.72, 0.035, 0.04, 6);
  const ulx = px + rx * inwardSign * (uLen - 0.15), ulz = pz + rz * inwardSign * (uLen - 0.15);
  addOrientedBox(mastBucket, 0.56, 0.08, 0.56, ulx, py + 7.50, ulz, yaw);
  addOrientedBox(lanternBucket, 0.42, 0.66, 0.42, ulx, py + 7.12, ulz, yaw);
  addOrientedBox(mastBucket, 0.48, 0.07, 0.48, ulx, py + 6.76, ulz, yaw);
  addOrientedBox(mastBucket, 0.10, 0.16, 0.10, ulx, py + 6.66, ulz, yaw);
  // Lower arm outward over greenway/walkway + smaller hanging palace lantern
  const lLen = 1.15;
  const lax = px - rx * inwardSign * (lLen * 0.5), laz = pz - rz * inwardSign * (lLen * 0.5);
  addOrientedBox(mastBucket, lLen, 0.08, 0.08, lax, py + 5.75, laz, yaw);
  const llx = px - rx * inwardSign * (lLen - 0.12), llz = pz - rz * inwardSign * (lLen - 0.12);
  addOrientedBox(mastBucket, 0.44, 0.07, 0.44, llx, py + 5.62, llz, yaw);
  addOrientedBox(lanternBucket, 0.34, 0.52, 0.34, llx, py + 5.32, llz, yaw);
  addOrientedBox(mastBucket, 0.38, 0.06, 0.38, llx, py + 5.03, llz, yaw);
  addLampPool(px, py, pz, Math.atan2(rz * inwardSign, -rx * inwardSign), { reach: 1.65, h: 7.8, k: 1.15, double: true, warm: true });
}

function addLakesideViewingDeck(deckBucket, railBucket, cx, cy, cz, ux, uz, rx, rz, yaw, lakeSide) {
  const deckLen = 16.0, deckW = 4.4;
  const dx = cx + rx * lakeSide * (deckW * 0.5), dz = cz + rz * lakeSide * (deckW * 0.5);
  // Timber deck slab + dark stone support piers
  addOrientedBox(deckBucket, deckW, 0.24, deckLen, dx, cy + 0.14, dz, yaw);
  for (const sOff of [-6.4, -2.1, 2.1, 6.4]) {
    for (const wOff of [0.8, 3.6]) {
      const px = cx + ux * sOff + rx * lakeSide * wOff;
      const pz = cz + uz * sOff + rz * lakeSide * wOff;
      addOrientedBox(railBucket, 0.36, 1.42, 0.36, px, cy - 0.49, pz, yaw);
    }
  }
  // Lakeward viewing railing (1.08 m tall) + end return rails
  const ex = cx + rx * lakeSide * (deckW - 0.08), ez = cz + rz * lakeSide * (deckW - 0.08);
  addOrientedBox(railBucket, 0.10, 0.08, deckLen, ex, cy + 1.30, ez, yaw);
  addOrientedBox(railBucket, 0.08, 0.06, deckLen, ex, cy + 0.74, ez, yaw);
  for (let k = -4; k <= 4; k++) {
    addOrientedBox(railBucket, 0.09, 1.08, 0.09, ex + ux * (k * 1.95), cy + 0.78, ez + uz * (k * 1.95), yaw);
  }
  for (const endS of [-1, 1]) {
    const rxE = cx + ux * endS * (deckLen * 0.5 - 0.05) + rx * lakeSide * (deckW * 0.5);
    const rzE = cz + uz * endS * (deckLen * 0.5 - 0.05) + rz * lakeSide * (deckW * 0.5);
    addOrientedBox(railBucket, deckW, 0.08, 0.10, rxE, cy + 1.30, rzE, yaw);
    addOrientedBox(railBucket, deckW, 0.06, 0.08, rxE, cy + 0.74, rzE, yaw);
  }
  // Two lakeside timber benches
  for (const bOff of [-4.2, 4.2]) {
    const bx = cx + ux * bOff + rx * lakeSide * 3.1, bz = cz + uz * bOff + rz * lakeSide * 3.1;
    addOrientedBox(deckBucket, 0.52, 0.46, 2.2, bx, cy + 0.48, bz, yaw);
    addOrientedBox(railBucket, 0.08, 0.42, 2.2, bx + rx * lakeSide * 0.24, cy + 0.78, bz + rz * lakeSide * 0.24, yaw);
  }
}

function addOverheadLanternString(postBucket, wireBucket, lanternBucket, cx, cy, cz, rx, rz, yaw, halfSpan, h = 5.4, count = 5) {
  for (const s of [-1, 1]) {
    const px = cx + rx * s * halfSpan, pz = cz + rz * s * halfSpan;
    addSegmentCyl(postBucket, px, cy, pz, px, cy + h, pz, 0.075, 0.105, 6);
    addOrientedBox(postBucket, 0.26, 0.14, 0.26, px, cy + 0.07, pz, yaw);
  }
  const nSeg = Math.max(2, count + 1);
  for (let i = 0; i < nSeg; i++) {
    const t0 = i / nSeg, t1 = (i + 1) / nSeg;
    const o0 = (t0 - 0.5) * halfSpan * 2, o1 = (t1 - 0.5) * halfSpan * 2;
    const y0 = cy + h - 0.15 - Math.sin(t0 * Math.PI) * 0.28;
    const y1 = cy + h - 0.15 - Math.sin(t1 * Math.PI) * 0.28;
    addSegmentCyl(wireBucket, cx + rx * o0, y0, cz + rz * o0, cx + rx * o1, y1, cz + rz * o1, 0.018, 0.018, 4);
  }
  for (let k = 1; k <= count; k++) {
    const t = k / (count + 1);
    const o = (t - 0.5) * halfSpan * 2;
    const ly = cy + h - 0.15 - Math.sin(t * Math.PI) * 0.28 - 0.26;
    const lx = cx + rx * o, lz = cz + rz * o;
    const lg = new THREE.SphereGeometry(0.22, 8, 6);
    lg.scale(1.0, 1.28, 1.0);
    lg.translate(lx, ly, lz);
    lanternBucket.push(lg);
    addOrientedBox(postBucket, 0.13, 0.05, 0.13, lx, ly + 0.27, lz, yaw);
    addOrientedBox(postBucket, 0.10, 0.05, 0.10, lx, ly - 0.27, lz, yaw);
  }
  addLampPool(cx, cy, cz, Math.atan2(rz, -rx), { reach: 0, h: h + 0.6, k: 0.95, double: false, warm: true });
}

function addMarketStall(woodBucket, canopyBucket, counterBucket, px, py, pz, yaw, w = 2.6, d = 1.6) {
  const c = Math.cos(yaw), s = Math.sin(yaw);
  const wx = (lx, lz) => px + lx * c + lz * s;
  const wz = (lx, lz) => pz - lx * s + lz * c;
  for (const lx of [-w * 0.44, w * 0.44]) {
    for (const lz of [-d * 0.42, d * 0.42]) {
      addOrientedBox(woodBucket, 0.09, 2.35, 0.09, wx(lx, lz), py + 1.175, wz(lx, lz), yaw);
    }
  }
  addOrientedBox(counterBucket, w * 0.92, 0.85, 0.72, wx(0, d * 0.12), py + 0.425, wz(0, d * 0.12), yaw);
  addOrientedBox(canopyBucket, w + 0.25, 0.12, d + 0.25, px, py + 2.38, pz, yaw, 0.18);
}

function addAlleyWallLampPost(postBucket, glowBucket, px, py, pz, rx, rz, yaw, inwardSign) {
  addSegmentCyl(postBucket, px, py, pz, px, py + 4.8, pz, 0.065, 0.09, 6);
  addOrientedBox(postBucket, 0.24, 0.14, 0.24, px, py + 0.07, pz, yaw);
  const lx = px + rx * inwardSign * 0.85, lz = pz + rz * inwardSign * 0.85;
  addSegmentCyl(postBucket, px, py + 4.55, pz, lx, py + 4.72, lz, 0.032, 0.04, 5);
  addOrientedBox(postBucket, 0.30, 0.06, 0.30, lx, py + 4.66, lz, yaw);
  addOrientedBox(glowBucket, 0.26, 0.34, 0.26, lx, py + 4.46, lz, yaw);
  addOrientedBox(postBucket, 0.28, 0.05, 0.28, lx, py + 4.27, lz, yaw);
  addLampPool(px, py, pz, Math.atan2(rz * inwardSign, -rx * inwardSign), { reach: 0.85, h: 5.0, k: 0.85, double: false, warm: true });
}

export function initStreetCorridors(scene, { buildings = [], roads = [], heightAt, groundAt, lighting } = {}) {
  if (typeof location !== 'undefined') {
    const qp = new URLSearchParams(location.search);
    if (qp.get('scorridor') === '0' || qp.get('mapfix') === '0') return null;
  }
  const sampleY = (x, z) => resolveCorridorSampleY(x, z, { heightAt, groundAt });
  const roadById = new Map();
  for (const r of roads || []) if (r?.id) roadById.set(r.id, r);

  // Precompute N0 gantry anchors (centering dual-carriageway gateways like gw_hongqi_e) for 20 m lamp-pole clearance
  const n0GantryAnchors = [];
  if (HEDONG_WEST_CORRIDOR_SPEC.gantryTarget) {
    n0GantryAnchors.push({ x: HEDONG_WEST_CORRIDOR_SPEC.gantryTarget.x, z: HEDONG_WEST_CORRIDOR_SPEC.gantryTarget.z });
  }
  for (const gw of OUTER_HANDOFF_SPECS.gatewayTargets) {
    const w = roadById.get(gw.wayId);
    if (!w?.p?.length || w.p.length < 2) continue;
    const res = resamplePolyline(w.p, 2);
    let bi = -1, bd = 45;
    for (let i = 0; i < res.length; i++) {
      const d = Math.hypot(res[i][0] - gw.targetX, res[i][1] - gw.targetZ);
      if (d < bd) { bd = d; bi = i; }
    }
    if (bi > 0) {
      let gx = res[bi][0], gz = res[bi][1];
      if (gw.pairWayId) {
        const pw = roadById.get(gw.pairWayId);
        if (pw?.p?.length >= 2) {
          const [pd, qx, qz] = nearestOnWays(gx, gz, [pw.p]);
          if (pd < 24) { gx = (gx + qx) * 0.5; gz = (gz + qz) * 0.5; }
        }
      }
      n0GantryAnchors.push({ x: gx, z: gz });
    }
  }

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
    if (x1 < -1600 || x0 > 3100 || z1 < -3100 || z0 > 2400) continue;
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

  const goldG = [], curbG = [], hedgeG = [], hedgeTopG = [], bollardG = [], yelBaseG = [];
  const rmPoleG = [], rmGlowG = [], jfPoleG = [], jfGlowG = [], jfCapG = [];
  const hdLanternPoleG = [], hdLanternG = [], stoneBallG = [];
  const hqRailWhiteG = [], hqRailGreenG = [], ovBeamG = [], ovArchG = [], ovGlassG = [];
  const busRedG = [], busWhiteG = [], busYelG = [];
  const cypressTrunkG = [], cypressFoliageG = [], ydRoseG = [];
  const hqwWhitePoleG = [], hqwGreenWingG = [], hdwRailG = [];
  const hdwGantrySteelG = [], hdwGantryBlueG = [], hdwGantryWhiteG = [];
  const gantryPanels = [];
  const bhRainbowRedG = [], bhRainbowYelG = [], bhRainbowBlueG = [];
  const bhLakeRailG = [], bhDeckTimberG = [], bhMastG = [], bhLanternG = [];
  const rmTreePts = [], jfTreePts = [], hdTreePts = [], hqTreePts = [];
  const ydTreePts = [], zyTreePts = [], hqwTreePts = [], hdwTreePts = [];
  const bhTreePts = [], hdgTreePts = [];
  const fhTreePts = [], lcTreePts = [], ydwTreePts = [], gnwTreePts = [];
  const extBranchTreePts = [];
  const stallWoodG = [], stallCounterG = [], stallRedG = [], stallIndigoG = [], stallOchreG = [], otWireG = [];
  let rmYLamps = 0, jfYLamps = 0, hdLanterns = 0, hqOverpasses = 0;
  let ydLamps = 0, ydBikePools = 0, zyLamps = 0, hqwLamps = 0, hdwLamps = 0, hdwGantries = 0, cypressCount = 0;
  let bhLanternMasts = 0, bhDecks = 0, hdgLamps = 0, secLamps = 0;
  let extBranchLamps = 0, oldTownLanternStrings = 0, oldTownStalls = 0, alleyLamps = 0;
  let handoffLamps = 0, handoffGantries = 0;

  const addGoldAlongRun = (pts, spacing = 2.8, lift = 0.24, yellowBase = false) => {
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
      if (yellowBase && i % 2 === 0) {
        addOrientedBox(yelBaseG, 0.28, 0.16, 0.40, st.x - st.ux * sp * 0.48, cy + 0.08, st.z - st.uz * sp * 0.48, st.yaw);
      }
      for (const frac of [-0.24, 0, 0.24]) {
        addOrientedBox(goldG, 0.035, 0.62, 0.035, st.x + st.ux * sp * frac, cy + 0.61, st.z + st.uz * sp * frac, st.yaw);
      }
    }
  };

  const addMedianAlongRun = (pts, {
    poleG = null, glowG = null, capG = null, lampStep = 34, lampStart = 24, lift = 0.24,
    medWMin = 0.95, medWMax = 1.60, gapOffset = 10.2, cypressStep = 0, roseAccent = false, lampFn = null,
    fixedMedW = null, addLeadGold = true,
  } = {}) => {
    const smooth = smoothRun(pts, 2);
    const L = runLength(smooth);
    if (L < 12) return 0;
    const leadGap = addLeadGold && L > 48 ? 10 : 0;
    const hedgeL = Math.max(0, L - leadGap * 2);
    if (hedgeL > 4) {
      const segStep = 10.0;
      const nSeg = Math.max(1, Math.round(hedgeL / segStep));
      const sl = hedgeL / nSeg;
      for (let i = 0; i < nSeg; i++) {
        const st = sampleRunAt(smooth, leadGap + (i + 0.5) * sl);
        const rx = -st.uz, rz = st.ux;
        const cy = sampleY(st.x, st.z) + lift;
        const medW = fixedMedW ?? Math.min(medWMax, Math.max(medWMin, (st.gap - gapOffset) * 0.55));
        const kerbOff = medW * 0.5 + 0.16;
        addOrientedBox(curbG, 0.20, 0.34, sl * 1.03, st.x + rx * kerbOff, cy + 0.06, st.z + rz * kerbOff, st.yaw);
        addOrientedBox(curbG, 0.20, 0.34, sl * 1.03, st.x - rx * kerbOff, cy + 0.06, st.z - rz * kerbOff, st.yaw);
        addOrientedBox(hedgeG, medW, 0.68, sl * 1.01, st.x, cy + 0.42, st.z, st.yaw);
        addOrientedBox(hedgeTopG, Math.max(0.6, medW - 0.06), 0.08, sl * 0.99, st.x, cy + 0.78, st.z, st.yaw);
        if (roseAccent) {
          // Small clustered rose florets along hedge top (avoids flat rectangular pink slabs)
          for (let f = 0; f < 4; f++) {
            const zf = (f - 1.5) * (sl * 0.22);
            const xf = ((i * 7 + f * 3) % 3 - 1) * (medW * 0.24);
            const rg = new THREE.DodecahedronGeometry(0.14 + ((i + f) % 2) * 0.03, 0);
            rg.translate(st.x + st.ux * zf + rx * xf, cy + 0.84, st.z + st.uz * zf + rz * xf);
            ydRoseG.push(rg);
          }
        }
      }
    }
    if (leadGap >= 6) {
      addGoldAlongRun([sampleRunAt(smooth, 0), sampleRunAt(smooth, leadGap - 0.8)].map((s) => [s.x, s.z, s.gap]), 2.8, lift);
      addGoldAlongRun([sampleRunAt(smooth, L - leadGap + 0.8), sampleRunAt(smooth, L)].map((s) => [s.x, s.z, s.gap]), 2.8, lift);
    }
    let lamps = 0;
    const lampDs = [];
    if (lampFn || (poleG && glowG)) {
      for (let d = lampStart; d < L - 16; d += lampStep) {
        const st = sampleRunAt(smooth, d);
        const py = sampleY(st.x, st.z) + lift;
        if (lampFn) lampFn(st.x, py, st.z, st.ux, st.uz, st.yaw);
        else addYDoubleLamp(poleG, glowG, capG, st.x, py, st.z, st.ux, st.uz, st.yaw);
        lampDs.push(d);
        lamps++;
      }
    }
    if (cypressStep > 0) {
      for (let d = leadGap + 8; d < L - leadGap - 6; d += cypressStep) {
        if (lampDs.some((ld) => Math.abs(ld - d) < 4.5)) continue;
        const st = sampleRunAt(smooth, d);
        addConicalCypress(cypressTrunkG, cypressFoliageG, st.x, sampleY(st.x, st.z) + lift, st.z, 3.1 + (d % 5) * 0.12, 0.62);
        cypressCount++;
      }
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

  // ==================== S03: 河东东街全段（对照真实街景图） ====================
  const hdSpec = HEDONG_CORRIDOR_SPEC;
  const hdA = roadById.get(hdSpec.wayA), hdB = roadById.get(hdSpec.wayB);
  if (hdA?.p?.length >= 2 && hdB?.p?.length >= 2) {
    const runs = pairCenterline(hdA.p, [hdB.p], { step: 2, minZ: -1750, maxZ: -890, maxPairDist: 28 });
    for (const run of runs) {
      for (const segRaw of splitRunByCuts(run, hdSpec.junctionCuts, 0)) {
        const seg = smoothRun(segRaw, 2);
        const L = runLength(seg);
        if (L < 14) continue;
        const midPt = sampleRunAt(seg, L * 0.5);
        if (midPt.x < 1360) {
          // Core Hedong East St: champagne-gold median guardrail + roadside red-lantern poles + granite low hedges
          addGoldAlongRun(seg, 2.8, 0.24, true);
          for (let d = 20; d < L - 16; d += 36) {
            const st = sampleRunAt(seg, d);
            const rx = -st.uz, rz = st.ux;
            for (const s of [-1, 1]) {
              const px = st.x + rx * s * 13.8, pz = st.z + rz * s * 13.8;
              if (hitJunction(px, pz, hdSpec.junctionCuts, 4) || hitsBldg(px, pz)) continue;
              addRedLanternPole(hdLanternPoleG, hdLanternG, px, sampleY(px, pz) + 0.24, pz, st.ux, st.uz, st.yaw);
              hdLanterns++;
            }
          }
          // Stone sphere bollards near Nanfeng Plaza stretch (x 730..890)
          if (midPt.x > 640 && midPt.x < 1020) {
            for (let d = 6; d < L - 6; d += 5.5) {
              const st = sampleRunAt(seg, d);
              const rx = -st.uz, rz = st.ux;
              for (const s of [-1, 1]) {
                const bx = st.x + rx * s * 13.4, bz = st.z + rz * s * 13.4;
                if (hitJunction(bx, bz, hdSpec.junctionCuts, 6) || hitsBldg(bx, bz)) continue;
                const sg = new THREE.SphereGeometry(0.24, 8, 6);
                sg.translate(bx, sampleY(bx, bz) + 0.44, bz);
                stoneBallG.push(sg);
              }
            }
          }
        } else {
          // East Hedong St (east of Zhongyin South Rd): lush median hedge + silver Y-shaped twin-arm lamps
          jfYLamps += addMedianAlongRun(seg, { poleG: jfPoleG, glowG: jfGlowG, capG: null, lampStep: 36, lampStart: 22, lift: 0.24 });
        }
        // Roadside granite hedges flanking the plane-tree strips on both sides
        const hStep = 14.0, nH = Math.max(1, Math.floor(L / hStep));
        for (let i = 0; i < nH; i++) {
          const st = sampleRunAt(seg, (i + 0.5) * (L / nH));
          const rx = -st.uz, rz = st.ux;
          const sl = (L / nH) * 0.88;
          for (const s of [-1, 1]) {
            const hx = st.x + rx * s * 15.2, hz = st.z + rz * s * 15.2;
            if (hitJunction(hx, hz, hdSpec.junctionCuts, 8) || hitsBldg(hx, hz)) continue;
            const hy = sampleY(hx, hz) + 0.18;
            addOrientedBox(curbG, 1.35, 0.30, sl, hx, hy + 0.06, hz, st.yaw);
            addOrientedBox(hedgeG, 1.08, 0.56, sl * 0.94, hx, hy + 0.38, hz, st.yaw);
            addOrientedBox(hedgeTopG, 1.02, 0.07, sl * 0.92, hx, hy + 0.68, hz, st.yaw);
          }
        }
        addTreesAlongRun(seg, hdTreePts, hdSpec.junctionCuts, { step: 17, sideOff: 15.6, scMin: 1.50, scMax: 1.86 });
      }
    }
    // Brick-red non-motorized lane strips near core intersections (matches step_34 / step_79)
    for (const rzPt of hdSpec.redLaneZones) {
      const res = resamplePolyline(hdA.p, 2);
      let bi = 0, bd = Infinity;
      for (let i = 0; i < res.length; i++) {
        const d = Math.hypot(res[i][0] - rzPt.x, res[i][1] - rzPt.z);
        if (d < bd) { bd = d; bi = i; }
      }
      const p0 = res[Math.max(0, bi - 1)], p1 = res[Math.min(res.length - 1, bi + 1)];
      const L = Math.hypot(p1[0] - p0[0], p1[1] - p0[1]) || 1;
      const ux = (p1[0] - p0[0]) / L, uz = (p1[1] - p0[1]) / L, rx = -uz, rz = ux, yaw = Math.atan2(ux, uz);
      for (const s of [-1, 1]) {
        const bx = res[bi][0] + rx * s * 10.6, bz = res[bi][1] + rz * s * 10.6;
        addOrientedBox(busRedG, 2.2, 0.05, 22.0, bx, sampleY(bx, bz) + 0.27, bz, yaw);
      }
    }
  }

  // ==================== S04: 红旗东街全段（对照真实街景图） ====================
  const hqSpec = HONGQI_CORRIDOR_SPEC;
  const hqRuns = [];
  const hqWest = roadById.get(hqSpec.westWayId);
  if (hqWest?.p?.length >= 2) hqRuns.push(resamplePolyline(hqWest.p, 2));
  const hqDA = roadById.get(hqSpec.dualWayA), hqDB = roadById.get(hqSpec.dualWayB);
  if (hqDA?.p?.length >= 2 && hqDB?.p?.length >= 2) {
    hqRuns.push(...pairCenterline(hqDA.p, [hqDB.p], { step: 2, minZ: -1300, maxZ: -380, maxPairDist: 28 }));
  }
  let overpassDone = false;
  for (const run of hqRuns) {
    for (const segRaw of splitRunByCuts(run, hqSpec.junctionCuts, 0)) {
      const seg = smoothRun(segRaw, 2);
      const L = runLength(seg);
      if (L < 14) continue;
      // Continuous champagne-gold central guardrail with yellow square bases (matches step_14)
      addGoldAlongRun(seg, 2.8, 0.24, true);
      // Continuous roadside clipped hedges + green-frame white U-arch low rails (matches step_35)
      const hStep = 12.0, nH = Math.max(1, Math.floor(L / hStep));
      for (let i = 0; i < nH; i++) {
        const st = sampleRunAt(seg, (i + 0.5) * (L / nH));
        const rx = -st.uz, rz = st.ux;
        const sl = (L / nH) * 0.90;
        for (const s of [-1, 1]) {
          const hx = st.x + rx * s * 14.8, hz = st.z + rz * s * 14.8;
          if (hitJunction(hx, hz, hqSpec.junctionCuts, 8) || hitsBldg(hx, hz)) continue;
          const hy = sampleY(hx, hz) + 0.18;
          addOrientedBox(curbG, 1.45, 0.30, sl, hx, hy + 0.06, hz, st.yaw);
          addOrientedBox(hedgeG, 1.20, 0.62, sl * 0.94, hx, hy + 0.41, hz, st.yaw);
          addOrientedBox(hedgeTopG, 1.14, 0.07, sl * 0.92, hx, hy + 0.74, hz, st.yaw);
          // Green frame + white U-arch fence facing carriageway
          const fx = hx - rx * s * 0.80, fz = hz - rz * s * 0.80;
          addOrientedBox(hqRailGreenG, 0.05, 0.05, sl, fx, hy + 0.62, fz, st.yaw);
          addOrientedBox(hqRailGreenG, 0.05, 0.05, sl, fx, hy + 0.22, fz, st.yaw);
          for (const fr of [-0.36, -0.12, 0.12, 0.36]) {
            addOrientedBox(hqRailWhiteG, 0.04, 0.44, 0.04, fx + st.ux * sl * fr, hy + 0.42, fz + st.uz * sl * fr, st.yaw);
          }
        }
      }
      addTreesAlongRun(seg, hqTreePts, hqSpec.junctionCuts, { step: 17, sideOff: 15.2, scMin: 1.50, scMax: 1.88 });
      // Signature Gaojiayuan-style red-arch blue-beam pedestrian overpass east of Renmin South Rd
      if (!overpassDone && hqSpec.overpassTarget) {
        const res = seg;
        let bi = -1, bd = 32;
        for (let i = 0; i < res.length; i++) {
          const d = Math.hypot(res[i][0] - hqSpec.overpassTarget.x, res[i][1] - hqSpec.overpassTarget.z);
          if (d < bd) { bd = d; bi = i; }
        }
        if (bi > 0) {
          const st = sampleRunAt(res, bi * 2);
          addPedOverpass(ovBeamG, ovArchG, ovGlassG, res[bi][0], sampleY(res[bi][0], res[bi][1]), res[bi][1], st.ux, st.uz, st.yaw);
          overpassDone = true;
          hqOverpasses++;
        }
      }
    }
  }

  // ==================== S05: 禹都东街全段（对照真实街景图） ====================
  const ydSpec = YUDU_CORRIDOR_SPEC;
  const ydA = roadById.get(ydSpec.wayA), ydB = roadById.get(ydSpec.wayB);
  if (ydA?.p?.length >= 2 && ydB?.p?.length >= 2) {
    const runs = pairCenterline(ydA.p, [ydB.p], { step: 2, minZ: ydSpec.minZ, maxZ: ydSpec.maxZ, maxPairDist: 28 });
    for (const run of runs) {
      for (const segRaw of splitRunByCuts(run, ydSpec.junctionCuts, 0)) {
        const seg = smoothRun(segRaw, 2);
        const L = runLength(seg);
        if (L < 14) continue;
        ydLamps += addMedianAlongRun(seg, {
          poleG: rmPoleG, glowG: rmGlowG, lampStep: 36, lampStart: 24, lift: 0.24,
          medWMin: 1.5, medWMax: 2.3, gapOffset: 7.4, cypressStep: 22, roseAccent: true,
        });
        // Brick-red non-motorized lane strips + roadside granite low hedges + grey bollards
        const hStep = 14.0, nH = Math.max(1, Math.floor(L / hStep));
        const stepL = L / nH;
        for (let i = 0; i < nH; i++) {
          const st0 = sampleRunAt(seg, i * stepL);
          const st = sampleRunAt(seg, (i + 0.5) * stepL);
          const st1 = sampleRunAt(seg, (i + 1) * stepL);
          const rx0 = -st0.uz, rz0 = st0.ux;
          const rx = -st.uz, rz = st.ux;
          const rx1 = -st1.uz, rz1 = st1.ux;
          const sl = stepL * 0.90;
          for (const s of [-1, 1]) {
            const laneOff = Math.min(13.2, Math.max(9.8, st.gap * 0.5 + 4.4));
            const laneOff0 = Math.min(13.2, Math.max(9.8, st0.gap * 0.5 + 4.4));
            const laneOff1 = Math.min(13.2, Math.max(9.8, st1.gap * 0.5 + 4.4));
            const lx = st.x + rx * s * laneOff, lz = st.z + rz * s * laneOff;
            if (!hitJunction(lx, lz, ydSpec.junctionCuts, 8) && !hitsBldg(lx, lz)) {
              const lx0 = st0.x + rx0 * s * laneOff0, lz0 = st0.z + rz0 * s * laneOff0;
              const lx1 = st1.x + rx1 * s * laneOff1, lz1 = st1.z + rz1 * s * laneOff1;
              addSlopedBox(busRedG, 1.65, 0.035, lx0, sampleY(lx0, lz0) + 0.255, lz0, lx1, sampleY(lx1, lz1) + 0.255, lz1, 1.02);
              if (i % 3 === 1) {
                addLampPool(lx, sampleY(lx, lz) + 0.28, lz, Math.atan2(rz * s, -rx * s), { reach: 0.4, h: 7.4, k: 0.95, double: false, warm: true });
                ydBikePools++;
              }
            }
            const hx = st.x + rx * s * 14.8, hz = st.z + rz * s * 14.8;
            if (hitJunction(hx, hz, ydSpec.junctionCuts, 8) || hitsBldg(hx, hz)) continue;
            const hy = sampleY(hx, hz) + 0.18;
            addOrientedBox(curbG, 1.32, 0.30, sl, hx, hy + 0.06, hz, st.yaw);
            addOrientedBox(hedgeG, 1.06, 0.58, sl * 0.94, hx, hy + 0.39, hz, st.yaw);
            addOrientedBox(hedgeTopG, 1.00, 0.07, sl * 0.92, hx, hy + 0.70, hz, st.yaw);
          }
        }
        for (let d = 8; d < L - 8; d += 7.5) {
          const st = sampleRunAt(seg, d);
          const rx = -st.uz, rz = st.ux;
          for (const s of [-1, 1]) {
            const px = st.x + rx * s * 13.8, pz = st.z + rz * s * 13.8;
            if (hitJunction(px, pz, ydSpec.junctionCuts, 6) || hitsBldg(px, pz)) continue;
            addSegmentCyl(bollardG, px, sampleY(px, pz) + 0.24, pz, px, sampleY(px, pz) + 1.04, pz, 0.06, 0.065, 8);
          }
        }
        addTreesAlongRun(seg, ydTreePts, ydSpec.junctionCuts, { step: 17, sideOff: 15.8, scMin: 1.50, scMax: 1.86 });
      }
    }
  }

  // ==================== S10: 中银南路全段（红旗以北香槟金护栏+主辅双绿篱 / 以南保留双黄线） ====================
  const zySpec = ZHONGYIN_CORRIDOR_SPEC;
  const zyMain = roadById.get(zySpec.mainWayId);
  const zyEast = roadById.get(zySpec.sideEastId);
  const zyWest = roadById.get(zySpec.sideWestId);
  if (zyMain?.p?.length >= 2) {
    const mainPts = resamplePolyline(zyMain.p, 2);
    for (const segRaw of splitRunByCuts(mainPts, zySpec.junctionCuts, 0)) {
      const seg = smoothRun(segRaw, 2);
      const L = runLength(seg);
      if (L < 14) continue;
      const midPt = sampleRunAt(seg, L * 0.5);
      if (midPt.z < -970) {
        addGoldAlongRun(seg, 2.8, 0.24, true);
        addTreesAlongRun(seg, zyTreePts, zySpec.junctionCuts, { step: 17, sideOff: 22.0, scMin: 1.48, scMax: 1.84 });
      } else {
        addTreesAlongRun(seg, zyTreePts, zySpec.junctionCuts, { step: 17, sideOff: 15.5, scMin: 1.46, scMax: 1.80 });
      }
    }
    for (const sideWay of [zyEast, zyWest]) {
      if (!sideWay?.p?.length) continue;
      const beltRuns = sideBeltRuns(zyMain.p, sideWay.p, { step: 2, mainHalfW: 8.2, sideHalfW: 2.4, minGap: 1.1, maxDist: 26 });
      for (const run of beltRuns) {
        for (const segRaw of splitRunByCuts(run, zySpec.junctionCuts, 0)) {
          const seg = smoothRun(segRaw, 2);
          if (runLength(seg) < 14) continue;
          zyLamps += addMedianAlongRun(seg, {
            poleG: jfPoleG, glowG: jfGlowG, lampStep: 36, lampStart: 22, lift: 0.24,
            medWMin: 0.95, medWMax: 2.1, cypressStep: 22, addLeadGold: false,
            fixedMedW: Math.min(2.1, Math.max(0.95, (sampleRunAt(seg, runLength(seg) * 0.5).gap || 1.6) * 0.72)),
          });
        }
      }
    }
  }

  const addSlopedRoadsideHedge = (seg, i, nH, L, sideOff, s, { curbW, curbH, hedgeW, hedgeH, topW, topH, curbOffY = 0.06, hedgeOffY = 0.38, topOffY = 0.68 }, cuts, lenScale = 0.90) => {
    const stepL = L / nH;
    const st0 = sampleRunAt(seg, i * stepL);
    const st = sampleRunAt(seg, (i + 0.5) * stepL);
    const st1 = sampleRunAt(seg, (i + 1) * stepL);
    const rx = -st.uz, rz = st.ux;
    const hx = st.x + rx * s * sideOff, hz = st.z + rz * s * sideOff;
    if (hitJunction(hx, hz, cuts, 8) || hitsBldg(hx, hz)) return;
    const rx0 = -st0.uz, rz0 = st0.ux, rx1 = -st1.uz, rz1 = st1.ux;
    const hx0 = st0.x + rx0 * s * sideOff, hz0 = st0.z + rz0 * s * sideOff;
    const hx1 = st1.x + rx1 * s * sideOff, hz1 = st1.z + rz1 * s * sideOff;
    const hy0 = sampleY(hx0, hz0) + 0.18, hy1 = sampleY(hx1, hz1) + 0.18;
    addSlopedBox(curbG, curbW, curbH, hx0, hy0 + curbOffY, hz0, hx1, hy1 + curbOffY, hz1, lenScale);
    addSlopedBox(hedgeG, hedgeW, hedgeH, hx0, hy0 + hedgeOffY, hz0, hx1, hy1 + hedgeOffY, hz1, lenScale * 0.94);
    addSlopedBox(hedgeTopG, topW, topH, hx0, hy0 + topOffY, hz0, hx1, hy1 + topOffY, hz1, lenScale * 0.92);
  };

  // ==================== S06: 红旗西街全段（中央绿篱+圆锥桧柏+白杆绿翼双臂灯） ====================
  const hqwSpec = HONGQI_WEST_CORRIDOR_SPEC;
  const hqwA = roadById.get(hqwSpec.wayA), hqwB = roadById.get(hqwSpec.wayB);
  if (hqwA?.p?.length >= 2 && hqwB?.p?.length >= 2) {
    const rawRuns = pairCenterline(hqwA.p, [hqwB.p], { step: 2, minZ: -450, maxZ: 360, maxPairDist: 28 });
    for (const rawRun of rawRuns) {
      const clipped = [];
      let cur = [];
      for (const pt of rawRun) {
        if (pt[0] >= hqwSpec.minX && pt[0] <= hqwSpec.maxX) cur.push(pt);
        else { if (cur.length >= 2) clipped.push(cur); cur = []; }
      }
      if (cur.length >= 2) clipped.push(cur);
      for (const run of clipped) {
        for (const segRaw of splitRunByCuts(run, hqwSpec.junctionCuts, 0)) {
          const seg = smoothRun(segRaw, 4);
          const L = runLength(seg);
          if (L < 14) continue;
          hqwLamps += addMedianAlongRun(seg, {
            lampStep: 32, lampStart: 20, lift: 0.24,
            fixedMedW: 1.28, cypressStep: 16,
            lampFn: (px, py, pz, ux, uz, yaw) => addGreenWingYLamp(hqwWhitePoleG, hqwGreenWingG, jfGlowG, px, py, pz, ux, uz, yaw),
          });
          const hStep = 14.0, nH = Math.max(1, Math.floor(L / hStep));
          for (let i = 0; i < nH; i++) {
            for (const s of [-1, 1]) {
              addSlopedRoadsideHedge(seg, i, nH, L, 15.2, s, {
                curbW: 1.35, curbH: 0.30, hedgeW: 1.10, hedgeH: 0.62, topW: 1.04, topH: 0.07, hedgeOffY: 0.41, topOffY: 0.74,
              }, hqwSpec.junctionCuts, 0.94);
            }
          }
          addTreesAlongRun(seg, hqwTreePts, hqwSpec.junctionCuts, { step: 16, sideOff: 16.2, scMin: 1.50, scMax: 1.86 });
        }
      }
    }
  }

  // ==================== S07: 河东西街全段（中央绿篱+银白 T 形灯+蓝灰护栏+指路龙门架） ====================
  const hdwSpec = HEDONG_WEST_CORRIDOR_SPEC;
  const hdwA = roadById.get(hdwSpec.wayA), hdwB = roadById.get(hdwSpec.wayB);
  let gantryDone = false;
  if (hdwA?.p?.length >= 2 && hdwB?.p?.length >= 2) {
    const runs = pairCenterline(hdwA.p, [hdwB.p], { step: 2, minZ: -950, maxZ: -640, maxPairDist: 28 });
    for (const run of runs) {
      for (const segRaw of splitRunByCuts(run, hdwSpec.junctionCuts, 0)) {
        const seg = smoothRun(segRaw, 2);
        const L = runLength(seg);
        if (L < 14) continue;
        addMedianAlongRun(seg, {
          lift: 0.24, medWMin: 1.25, medWMax: 1.65, gapOffset: 9.2, cypressStep: 18, addLeadGold: false,
        });
        // Narrow curbed side-separation strips (±12.4m) + blue-grey pedestrian rails (±14.6m) + roadside hedges (±15.8m)
        const hStep = 12.0, nH = Math.max(1, Math.floor(L / hStep));
        const stepL = L / nH;
        for (let i = 0; i < nH; i++) {
          const st0 = sampleRunAt(seg, i * stepL);
          const st = sampleRunAt(seg, (i + 0.5) * stepL);
          const st1 = sampleRunAt(seg, (i + 1) * stepL);
          const rx0 = -st0.uz, rz0 = st0.ux, rx = -st.uz, rz = st.ux, rx1 = -st1.uz, rz1 = st1.ux;
          const sl = stepL * 0.90;
          for (const s of [-1, 1]) {
            addSlopedRoadsideHedge(seg, i, nH, L, 12.4, s, {
              curbW: 0.92, curbH: 0.28, hedgeW: 0.78, hedgeH: 0.44, topW: 0.72, topH: 0.06, hedgeOffY: 0.34, topOffY: 0.58,
            }, hdwSpec.junctionCuts, 0.96);
            const rlx = st.x + rx * s * 14.6, rlz = st.z + rz * s * 14.6;
            if (!hitJunction(rlx, rlz, hdwSpec.junctionCuts, 8) && !hitsBldg(rlx, rlz)) {
              const rlx0 = st0.x + rx0 * s * 14.6, rlz0 = st0.z + rz0 * s * 14.6;
              const rlx1 = st1.x + rx1 * s * 14.6, rlz1 = st1.z + rz1 * s * 14.6;
              const ry0 = sampleY(rlx0, rlz0) + 0.22;
              const ry1 = sampleY(rlx1, rlz1) + 0.22;
              addSlopedBox(hdwRailG, 0.06, 0.06, rlx0, ry0 + 0.92, rlz0, rlx1, ry1 + 0.92, rlz1, 0.96);
              addSlopedBox(hdwRailG, 0.06, 0.06, rlx0, ry0 + 0.34, rlz0, rlx1, ry1 + 0.34, rlz1, 0.96);
              for (const fr of [-0.36, -0.12, 0.12, 0.36]) {
                const ry = ry0 + (ry1 - ry0) * (0.5 + fr);
                addOrientedBox(hdwRailG, 0.045, 0.62, 0.045, rlx + st.ux * sl * fr, ry + 0.63, rlz + st.uz * sl * fr, st.yaw);
              }
            }
            addSlopedRoadsideHedge(seg, i, nH, L, 15.8, s, {
              curbW: 1.25, curbH: 0.28, hedgeW: 1.00, hedgeH: 0.56, topW: 0.94, topH: 0.06, hedgeOffY: 0.38, topOffY: 0.68,
            }, hdwSpec.junctionCuts, 0.94);
          }
        }
        // Slender silver-white T-shaped symmetric twin-arm lamps on side-separation strips
        for (let d = 18; d < L - 14; d += 34) {
          const st = sampleRunAt(seg, d);
          const rx = -st.uz, rz = st.ux;
          for (const s of [-1, 1]) {
            const lx = st.x + rx * s * 12.4, lz = st.z + rz * s * 12.4;
            if (hitJunction(lx, lz, hdwSpec.junctionCuts, 6) || hitsBldg(lx, lz) || isNearN0Gantry(lx, lz, n0GantryAnchors, 20)) continue;
            addTSilverLamp(jfPoleG, jfGlowG, lx, sampleY(lx, lz) + 0.24, lz, st.ux, st.uz, st.yaw);
            hdwLamps++;
          }
        }
        addTreesAlongRun(seg, hdwTreePts, hdwSpec.junctionCuts, { step: 17, sideOff: 16.0, scMin: 1.42, scMax: 1.76 });
        if (!gantryDone && hdwSpec.gantryTarget) {
          let bi = -1, bd = 36;
          for (let i = 0; i < seg.length; i++) {
            const d = Math.hypot(seg[i][0] - hdwSpec.gantryTarget.x, seg[i][1] - hdwSpec.gantryTarget.z);
            if (d < bd) { bd = d; bi = i; }
          }
          if (bi > 0) {
            const st = sampleRunAt(seg, bi * 2);
            addOverheadGantry(hdwGantrySteelG, hdwGantryBlueG, hdwGantryWhiteG, seg[bi][0], sampleY(seg[bi][0], seg[bi][1]), seg[bi][1], st.ux, st.uz, st.yaw, N0_GANTRY_PANEL_SPECS.S07_hedong_west, gantryPanels);
            gantryDone = true;
            hdwGantries++;
          }
        }
      }
    }
  }

  // ==================== S08: 滨湖大道全段（彩虹绿道+临湖护栏+仿古宫灯+观景台） ====================
  const bhSpec = BINHU_CORRIDOR_SPEC;
  const lakeSide = -1; // Ways run SW (u ≈ [-0.78, +0.63]), so -rx/-rz faces SE toward Salt Lake
  const builtDecks = new Set();
  for (const wId of [bhSpec.eastWayId, bhSpec.westWayId]) {
    const w = roadById.get(wId);
    if (!w?.p?.length || w.p.length < 2) continue;
    const rawRes = resamplePolyline(w.p, 2);
    const clipped = [];
    let cur = [];
    for (const pt of rawRes) {
      if (pt[0] >= bhSpec.minX && pt[0] <= bhSpec.maxX) cur.push(pt);
      else { if (cur.length >= 2) clipped.push(cur); cur = []; }
    }
    if (cur.length >= 2) clipped.push(cur);
    for (const run of clipped) {
      for (const segRaw of splitRunByCuts(run, bhSpec.junctionCuts, 0)) {
        const seg = smoothRun(segRaw, 2);
        const L = runLength(seg);
        if (L < 16) continue;
        // Center champagne-gold guardrail with yellow bases
        addGoldAlongRun(seg, 2.8, 0.26, true);
        // Lakeward brick-red slow lane + 3-stripe rainbow greenway + dark lakeside viewing rail
        const gStep = 10.0, nG = Math.max(1, Math.floor(L / gStep));
        const sl = L / nG;
        for (let i = 0; i < nG; i++) {
          const st0 = sampleRunAt(seg, i * sl);
          const st = sampleRunAt(seg, (i + 0.5) * sl);
          const st1 = sampleRunAt(seg, (i + 1) * sl);
          const rx0 = -st0.uz, rz0 = st0.ux;
          const rx = -st.uz, rz = st.ux;
          const rx1 = -st1.uz, rz1 = st1.ux;
          // Brick-red cycleway / slow lane (continuous sloped ribbon)
          const bx0 = st0.x + rx0 * lakeSide * 10.6, bz0 = st0.z + rz0 * lakeSide * 10.6;
          const bx1 = st1.x + rx1 * lakeSide * 10.6, bz1 = st1.z + rz1 * lakeSide * 10.6;
          addSlopedBox(busRedG, 2.1, 0.04, bx0, sampleY(bx0, bz0) + 0.25, bz0, bx1, sampleY(bx1, bz1) + 0.25, bz1, 1.02);
          // Rainbow 3-stripe greenway ribbons (red / yellow / sky-blue, continuous sloped)
          for (const [off, bucket] of [[9.25, bhRainbowRedG], [9.48, bhRainbowYelG], [9.71, bhRainbowBlueG]]) {
            const gx0 = st0.x + rx0 * lakeSide * off, gz0 = st0.z + rz0 * lakeSide * off;
            const gx1 = st1.x + rx1 * lakeSide * off, gz1 = st1.z + rz1 * lakeSide * off;
            addSlopedBox(bucket, 0.22, 0.045, gx0, sampleY(gx0, gz0) + 0.262, gz0, gx1, sampleY(gx1, gz1) + 0.262, gz1, 1.02);
          }
          // Dark bronze lakeside viewing railing with stone kerb base (continuous sloped)
          const rlx0 = st0.x + rx0 * lakeSide * 12.1, rlz0 = st0.z + rz0 * lakeSide * 12.1;
          const rlx1 = st1.x + rx1 * lakeSide * 12.1, rlz1 = st1.z + rz1 * lakeSide * 12.1;
          const ry0 = sampleY(rlx0, rlz0) + 0.22;
          const ry1 = sampleY(rlx1, rlz1) + 0.22;
          addSlopedBox(curbG, 0.34, 0.26, rlx0, ry0 + 0.04, rlz0, rlx1, ry1 + 0.04, rlz1, 1.02);
          addSlopedBox(bhLakeRailG, 0.08, 0.07, rlx0, ry0 + 1.04, rlz0, rlx1, ry1 + 1.04, rlz1, 1.02);
          addSlopedBox(bhLakeRailG, 0.06, 0.05, rlx0, ry0 + 0.56, rlz0, rlx1, ry1 + 0.56, rlz1, 1.02);
          // Cityward raised granite-kerb evergreen hedge
          const hx = st.x - rx * lakeSide * 11.6, hz = st.z - rz * lakeSide * 11.6;
          if (!hitJunction(hx, hz, bhSpec.junctionCuts, 8) && !hitsBldg(hx, hz)) {
            const hy = sampleY(hx, hz) + 0.18;
            addOrientedBox(curbG, 1.35, 0.30, sl * 0.94, hx, hy + 0.06, hz, st.yaw);
            addOrientedBox(hedgeG, 1.08, 0.60, sl * 0.90, hx, hy + 0.40, hz, st.yaw);
            addOrientedBox(hedgeTopG, 1.02, 0.07, sl * 0.88, hx, hy + 0.72, hz, st.yaw);
          }
        }
        // Lakeside railing posts every 2.4 m
        for (let d = 1.2; d < L - 1.0; d += 2.4) {
          const st = sampleRunAt(seg, d);
          const rx = -st.uz, rz = st.ux;
          const px = st.x + rx * lakeSide * 12.1, pz = st.z + rz * lakeSide * 12.1;
          addOrientedBox(bhLakeRailG, 0.09, 0.96, 0.09, px, sampleY(px, pz) + 0.78, pz, st.yaw);
        }
        // Antique dual-arm palace-lantern masts on both sides every 36 m
        for (let d = 18; d < L - 16; d += 36) {
          const st = sampleRunAt(seg, d);
          const rx = -st.uz, rz = st.ux;
          for (const s of [-1, 1]) {
            const lx = st.x + rx * s * 8.8, lz = st.z + rz * s * 8.8;
            if (hitJunction(lx, lz, bhSpec.junctionCuts, 6) || hitsBldg(lx, lz)) continue;
            addPalaceLanternMast(bhMastG, bhLanternG, lx, sampleY(lx, lz) + 0.24, lz, rx, rz, st.yaw, -s);
            bhLanternMasts++;
          }
        }
        // Lush cityward avenue trees + sparse lakeward framing trees (preserve open lake vista)
        addTreesAlongRun(seg, bhTreePts, bhSpec.junctionCuts, { step: 16, sideOff: 13.0, sides: [1], scMin: 1.48, scMax: 1.85 });
        addTreesAlongRun(seg, bhTreePts, bhSpec.junctionCuts, { step: 42, sideOff: 14.2, sides: [-1], scMin: 1.15, scMax: 1.45 });
        // Timber lakeside viewing decks at designated scenic stations
        for (let di = 0; di < bhSpec.viewingDecks.length; di++) {
          const dk = bhSpec.viewingDecks[di];
          if (dk.wayId !== wId || builtDecks.has(di)) continue;
          let bi = -1, bd = 48;
          for (let i = 0; i < seg.length; i++) {
            const d = Math.hypot(seg[i][0] - dk.targetX, seg[i][1] - dk.targetZ);
            if (d < bd) { bd = d; bi = i; }
          }
          if (bi > 0) {
            const st = sampleRunAt(seg, bi * 2);
            const rx = -st.uz, rz = st.ux;
            const dcx = seg[bi][0] + rx * lakeSide * 12.2, dcz = seg[bi][1] + rz * lakeSide * 12.2;
            addLakesideViewingDeck(bhDeckTimberG, bhLakeRailG, dcx, sampleY(dcx, dcz), dcz, st.ux, st.uz, rx, rz, st.yaw, lakeSide);
            builtDecks.add(di);
            bhDecks++;
          }
        }
      }
    }
  }

  // ==================== S09: 槐东路全段（宽段绿篱桧柏 / 窄段香槟金护栏+银白 Y 灯+双侧绿荫） ====================
  const hdgSpec = HUAIDONG_CORRIDOR_SPEC;
  const hdgA = roadById.get(hdgSpec.wayA), hdgB = roadById.get(hdgSpec.wayB);
  if (hdgA?.p?.length >= 2 && hdgB?.p?.length >= 2) {
    const runs = pairCenterline(hdgA.p, [hdgB.p], { step: 2, minZ: -2730, maxZ: -770, maxPairDist: 28 });
    for (const run of runs) {
      for (const segRaw of splitRunByCuts(run, hdgSpec.junctionCuts, 0)) {
        const seg = smoothRun(segRaw, 2);
        const L = runLength(seg);
        if (L < 14) continue;
        let gSum = 0;
        for (let i = 0; i < seg.length; i++) gSum += seg[i][2] ?? 7;
        const avgGap = gSum / seg.length;
        if (avgGap >= 8.2) {
          hdgLamps += addMedianAlongRun(seg, {
            poleG: jfPoleG, glowG: jfGlowG, lampStep: 36, lampStart: 22, lift: 0.24,
            medWMin: 1.15, medWMax: 2.05, gapOffset: 5.8, cypressStep: 20,
          });
        } else {
          addGoldAlongRun(seg, 2.8, 0.24, true);
          for (let d = 22; d < L - 16; d += 36) {
            const st = sampleRunAt(seg, d);
            addYDoubleLamp(jfPoleG, jfGlowG, null, st.x, sampleY(st.x, st.z) + 0.24, st.z, st.ux, st.uz, st.yaw);
            hdgLamps++;
          }
        }
        // Both sides: continuous granite curbed low hedges + mature broadleaf avenue trees (fills bare HDG03 west side)
        const hedgeOff = Math.max(13.2, avgGap * 0.5 + 8.6);
        const treeOff = Math.max(14.2, avgGap * 0.5 + 9.6);
        const hStep = 14.0, nH = Math.max(1, Math.floor(L / hStep));
        for (let i = 0; i < nH; i++) {
          for (const s of [-1, 1]) {
            addSlopedRoadsideHedge(seg, i, nH, L, hedgeOff, s, {
              curbW: 1.32, curbH: 0.30, hedgeW: 1.06, hedgeH: 0.58, topW: 1.00, topH: 0.07, hedgeOffY: 0.39, topOffY: 0.70,
            }, hdgSpec.junctionCuts, 0.94);
          }
        }
        addTreesAlongRun(seg, hdgTreePts, hdgSpec.junctionCuts, { step: 17, sideOff: treeOff, scMin: 1.48, scMax: 1.85 });
      }
    }
  }

  // ==================== S11: 凤凰路（香槟金护栏 + 双侧单臂 LED 灯 + 绿篱行道树） ====================
  const fhSpec = FENGHUANG_CORRIDOR_SPEC;
  const fhWay = roadById.get(fhSpec.wayId);
  if (fhWay?.p?.length >= 2) {
    const res = resamplePolyline(fhWay.p, 2);
    for (const segRaw of splitRunByCuts(res, fhSpec.junctionCuts, 0)) {
      const seg = smoothRun(segRaw, 2);
      const L = runLength(seg);
      if (L < 14) continue;
      addGoldAlongRun(seg, 2.8, 0.24, true);
      for (let d = 18; d < L - 14; d += 34) {
        const st = sampleRunAt(seg, d);
        const rx = -st.uz, rz = st.ux;
        for (const s of [-1, 1]) {
          const lx = st.x + rx * s * 9.2, lz = st.z + rz * s * 9.2;
          if (hitJunction(lx, lz, fhSpec.junctionCuts, 6) || hitsBldg(lx, lz)) continue;
          addSingleUrbanLamp(jfPoleG, jfGlowG, lx, sampleY(lx, lz) + 0.24, lz, rx, rz, st.yaw, -s);
          secLamps++;
        }
      }
      const hStep = 14.0, nH = Math.max(1, Math.floor(L / hStep));
      for (let i = 0; i < nH; i++) {
        for (const s of [-1, 1]) {
          addSlopedRoadsideHedge(seg, i, nH, L, 10.6, s, {
            curbW: 1.15, curbH: 0.28, hedgeW: 0.92, hedgeH: 0.56, topW: 0.86, topH: 0.06,
          }, fhSpec.junctionCuts, 0.94);
        }
      }
      addTreesAlongRun(seg, fhTreePts, fhSpec.junctionCuts, { step: 17, sideOff: 11.4, scMin: 1.44, scMax: 1.78 });
    }
  }

  // ==================== S12: 潞村街（12 m 商业支路：双侧单臂 LED 灯 + 绿篱 + 行道树） ====================
  const lcSpec = LUCUN_CORRIDOR_SPEC;
  for (const wId of lcSpec.wayIds) {
    const w = roadById.get(wId);
    if (!w?.p?.length || w.p.length < 2) continue;
    const res = resamplePolyline(w.p, 2);
    for (const segRaw of splitRunByCuts(res, lcSpec.junctionCuts, 0)) {
      const seg = smoothRun(segRaw, 2);
      const L = runLength(seg);
      if (L < 14) continue;
      for (let d = 16; d < L - 14; d += 32) {
        const st = sampleRunAt(seg, d);
        const rx = -st.uz, rz = st.ux;
        for (const s of [-1, 1]) {
          const lx = st.x + rx * s * 7.2, lz = st.z + rz * s * 7.2;
          if (hitJunction(lx, lz, lcSpec.junctionCuts, 6) || hitsBldg(lx, lz)) continue;
          addSingleUrbanLamp(jfPoleG, jfGlowG, lx, sampleY(lx, lz) + 0.24, lz, rx, rz, st.yaw, -s);
          secLamps++;
        }
      }
      const hStep = 14.0, nH = Math.max(1, Math.floor(L / hStep));
      for (let i = 0; i < nH; i++) {
        for (const s of [-1, 1]) {
          addSlopedRoadsideHedge(seg, i, nH, L, 8.4, s, {
            curbW: 1.05, curbH: 0.26, hedgeW: 0.82, hedgeH: 0.52, topW: 0.78, topH: 0.06, hedgeOffY: 0.36, topOffY: 0.64,
          }, lcSpec.junctionCuts, 0.94);
        }
      }
      addTreesAlongRun(seg, lcTreePts, lcSpec.junctionCuts, { step: 17, sideOff: 9.2, scMin: 1.40, scMax: 1.74 });
    }
  }

  // ==================== S13: 禹都西街（香槟金护栏 + 深炭灰单臂灯 + 绿篱行道树） ====================
  const ydwSpec = YUDU_WEST_CORRIDOR_SPEC;
  for (const wId of ydwSpec.wayIds) {
    const w = roadById.get(wId);
    if (!w?.p?.length || w.p.length < 2) continue;
    const res = resamplePolyline(w.p, 2);
    for (const segRaw of splitRunByCuts(res, ydwSpec.junctionCuts, 0)) {
      const seg = smoothRun(segRaw, 2);
      const L = runLength(seg);
      if (L < 14) continue;
      addGoldAlongRun(seg, 2.8, 0.24, true);
      for (let d = 16; d < L - 14; d += 32) {
        const st = sampleRunAt(seg, d);
        const rx = -st.uz, rz = st.ux;
        for (const s of [-1, 1]) {
          const lx = st.x + rx * s * 9.2, lz = st.z + rz * s * 9.2;
          if (hitJunction(lx, lz, ydwSpec.junctionCuts, 6) || hitsBldg(lx, lz)) continue;
          addSingleUrbanLamp(rmPoleG, rmGlowG, lx, sampleY(lx, lz) + 0.24, lz, rx, rz, st.yaw, -s);
          secLamps++;
        }
      }
      const hStep = 14.0, nH = Math.max(1, Math.floor(L / hStep));
      for (let i = 0; i < nH; i++) {
        for (const s of [-1, 1]) {
          addSlopedRoadsideHedge(seg, i, nH, L, 10.6, s, {
            curbW: 1.15, curbH: 0.28, hedgeW: 0.92, hedgeH: 0.56, topW: 0.86, topH: 0.06,
          }, ydwSpec.junctionCuts, 0.94);
        }
      }
      addTreesAlongRun(seg, ydwTreePts, ydwSpec.junctionCuts, { step: 16, sideOff: 11.4, scMin: 1.42, scMax: 1.76 });
    }
  }

  // ==================== S14: 工农西街（北侧紧贴高架声屏障，仅在南侧开阔草坪 side=+1 布置） ====================
  const gnwSpec = GONGNONG_WEST_CORRIDOR_SPEC;
  const gnwWay = roadById.get(gnwSpec.wayId);
  if (gnwWay?.p?.length >= 2) {
    const res = resamplePolyline(gnwWay.p, 2);
    for (const segRaw of splitRunByCuts(res, gnwSpec.junctionCuts, 0)) {
      const seg = smoothRun(segRaw, 2);
      const L = runLength(seg);
      if (L < 14) continue;
      for (let d = 16; d < L - 14; d += 34) {
        const st = sampleRunAt(seg, d);
        const rx = -st.uz, rz = st.ux;
        const lx = st.x + rx * 7.6, lz = st.z + rz * 7.6;
        if (hitJunction(lx, lz, gnwSpec.junctionCuts, 6) || hitsBldg(lx, lz)) continue;
        addSingleUrbanLamp(jfPoleG, jfGlowG, lx, sampleY(lx, lz) + 0.24, lz, rx, rz, st.yaw, -1);
        secLamps++;
      }
      const hStep = 14.0, nH = Math.max(1, Math.floor(L / hStep));
      for (let i = 0; i < nH; i++) {
        addSlopedRoadsideHedge(seg, i, nH, L, 8.8, 1, {
          curbW: 1.25, curbH: 0.30, hedgeW: 1.00, hedgeH: 0.60, topW: 0.94, topH: 0.07, hedgeOffY: 0.40, topOffY: 0.72,
        }, gnwSpec.junctionCuts, 0.96);
      }
      addTreesAlongRun(seg, gnwTreePts, gnwSpec.junctionCuts, { step: 16, sideOff: 9.8, sides: [1], scMin: 1.48, scMax: 1.84 });
    }
  }

  // ==================== PR #131 A: 3 条主干道外围延伸段（解放南延 / 红旗东延 / 中银北延） ====================
  const jfS = ARTERIAL_EXT_SPECS.jiefangSouth;
  const jfSA2 = roadById.get(jfS.wayA), jfSB2 = roadById.get(jfS.wayB);
  if (jfSA2?.p?.length >= 2 && jfSB2?.p?.length >= 2) {
    for (const run of pairCenterline(jfSA2.p, [jfSB2.p], { step: 2, minZ: 270, maxZ: 1260, maxPairDist: 32 })) {
      for (const segRaw of splitRunByCuts(run, jfS.junctionCuts, 0)) {
        const seg = smoothRun(segRaw, 2);
        if (runLength(seg) < 16) continue;
        extBranchLamps += addMedianAlongRun(seg, {
          poleG: jfPoleG, glowG: jfGlowG, capG: jfCapG, lampStep: 36, lampStart: 22, lift: 0.24, cypressStep: 22,
        });
        addTreesAlongRun(seg, extBranchTreePts, jfS.junctionCuts, { step: 17, sideOff: 18.5, scMin: 1.45, scMax: 1.82 });
      }
    }
  }

  const hqE = ARTERIAL_EXT_SPECS.hongqiEastExt;
  const hqEA = roadById.get(hqE.wayA), hqEB = roadById.get(hqE.wayB);
  if (hqEA?.p?.length >= 2 && hqEB?.p?.length >= 2) {
    for (const run of pairCenterline(hqEA.p, [hqEB.p], { step: 2, minZ: -1620, maxZ: -1220, maxPairDist: 28 })) {
      for (const segRaw of splitRunByCuts(run, hqE.junctionCuts, 0)) {
        const seg = smoothRun(segRaw, 2);
        const L = runLength(seg);
        if (L < 16) continue;
        addGoldAlongRun(seg, 2.8, 0.24, true);
        for (let d = 20; d < L - 16; d += 36) {
          const st = sampleRunAt(seg, d);
          if (isNearN0Gantry(st.x, st.z, n0GantryAnchors, 20)) continue;
          addYDoubleLamp(jfPoleG, jfGlowG, null, st.x, sampleY(st.x, st.z) + 0.24, st.z, st.ux, st.uz, st.yaw);
          extBranchLamps++;
        }
        const hStep = 14.0, nH = Math.max(1, Math.floor(L / hStep));
        for (let i = 0; i < nH; i++) {
          const stepL = L / nH;
          const st0 = sampleRunAt(seg, i * stepL);
          const st = sampleRunAt(seg, (i + 0.5) * stepL);
          const st1 = sampleRunAt(seg, (i + 1) * stepL);
          const rx0 = -st0.uz, rz0 = st0.ux;
          const rx = -st.uz, rz = st.ux;
          const rx1 = -st1.uz, rz1 = st1.ux;
          const sl = stepL * 0.90;
          for (const s of [-1, 1]) {
            addSlopedRoadsideHedge(seg, i, nH, L, 14.6, s, {
              curbW: 1.35, curbH: 0.40, hedgeW: 1.10, hedgeH: 0.60, topW: 1.04, topH: 0.07, curbOffY: 0.0, hedgeOffY: 0.40, topOffY: 0.72,
            }, hqE.junctionCuts, 0.96);
            const fx = st.x + rx * s * 13.82, fz = st.z + rz * s * 13.82;
            if (hitJunction(fx, fz, hqE.junctionCuts, 8) || hitsBldg(fx, fz)) continue;
            const fx0 = st0.x + rx0 * s * 13.82, fz0 = st0.z + rz0 * s * 13.82;
            const fx1 = st1.x + rx1 * s * 13.82, fz1 = st1.z + rz1 * s * 13.82;
            const fy0 = sampleY(fx0, fz0) + 0.18, fy1 = sampleY(fx1, fz1) + 0.18;
            addSlopedBox(hqRailGreenG, 0.05, 0.05, fx0, fy0 + 0.62, fz0, fx1, fy1 + 0.62, fz1, 0.96);
            addSlopedBox(hqRailGreenG, 0.05, 0.05, fx0, fy0 + 0.22, fz0, fx1, fy1 + 0.22, fz1, 0.96);
            for (const fr of [-0.36, -0.12, 0.12, 0.36]) {
              const fy = fy0 + (fy1 - fy0) * (0.5 + fr);
              addOrientedBox(hqRailWhiteG, 0.04, 0.44, 0.04, fx + st.ux * sl * fr, fy + 0.42, fz + st.uz * sl * fr, st.yaw);
            }
          }
        }
        addTreesAlongRun(seg, extBranchTreePts, hqE.junctionCuts, { step: 17, sideOff: 15.2, scMin: 1.48, scMax: 1.84 });
      }
    }
  }

  const zyN = ARTERIAL_EXT_SPECS.zhongyinNorthExt;
  const zyNW = roadById.get(zyN.wayId);
  if (zyNW?.p?.length >= 2) {
    for (const segRaw of splitRunByCuts(resamplePolyline(zyNW.p, 2), zyN.junctionCuts, 0)) {
      const seg = smoothRun(segRaw, 2);
      const L = runLength(seg);
      if (L < 16) continue;
      addGoldAlongRun(seg, 2.8, 0.06, true);
      for (let d = 18; d < L - 14; d += 34) {
        const st = sampleRunAt(seg, d);
        const rx = -st.uz, rz = st.ux;
        for (const s of [-1, 1]) {
          const lx = st.x + rx * s * 10.25, lz = st.z + rz * s * 10.25;
          if (hitJunction(lx, lz, zyN.junctionCuts, 6) || hitsBldg(lx, lz) || isNearN0Gantry(lx, lz, n0GantryAnchors, 20)) continue;
          addSingleUrbanLamp(jfPoleG, jfGlowG, lx, sampleY(lx, lz) + 0.21, lz, rx, rz, st.yaw, -s);
          extBranchLamps++;
        }
      }
      const hStep = 14.0, nH = Math.max(1, Math.floor(L / hStep));
      for (let i = 0; i < nH; i++) {
        for (const s of [-1, 1]) {
          addSlopedRoadsideHedge(seg, i, nH, L, 10.6, s, {
            curbW: 1.15, curbH: 1.15, hedgeW: 0.92, hedgeH: 0.56, topW: 0.86, topH: 0.06, curbOffY: -0.385, hedgeOffY: 0.38, topOffY: 0.68,
          }, zyN.junctionCuts, 0.96);
        }
      }
      addTreesAlongRun(seg, extBranchTreePts, zyN.junctionCuts, { step: 17, sideOff: 11.6, scMin: 1.44, scMax: 1.80 });
    }
  }

  // ==================== PR #131 B: 主城内 8 条无名次干/支路（主次路网 100% 收口） ====================
  const buildSingleConnector = (spec) => {
    const w = roadById.get(spec.wayId);
    if (!w?.p?.length || w.p.length < 2) return;
    const isWide = spec.w >= 15;
    const lampOff = isWide ? 9.2 : 7.4;
    const hedgeOff = isWide ? 10.6 : 8.6;
    const treeOff = isWide ? 11.4 : 9.4;
    for (const segRaw of splitRunByCuts(resamplePolyline(w.p, 2), spec.junctionCuts, 0)) {
      const seg = smoothRun(segRaw, 2);
      const L = runLength(seg);
      if (L < 16) continue;
      if (spec.goldMedian) addGoldAlongRun(seg, 2.8, 0.24, true);
      for (let d = 18; d < L - 14; d += 36) {
        const st = sampleRunAt(seg, d);
        const rx = -st.uz, rz = st.ux;
        for (const s of [-1, 1]) {
          const lx = st.x + rx * s * lampOff, lz = st.z + rz * s * lampOff;
          if (hitJunction(lx, lz, spec.junctionCuts, 6) || hitsBldg(lx, lz)) continue;
          addSingleUrbanLamp(jfPoleG, jfGlowG, lx, sampleY(lx, lz) + 0.24, lz, rx, rz, st.yaw, -s);
          extBranchLamps++;
        }
      }
      const hStep = 14.0, nH = Math.max(1, Math.floor(L / hStep));
      for (let i = 0; i < nH; i++) {
        for (const s of [-1, 1]) {
          addSlopedRoadsideHedge(seg, i, nH, L, hedgeOff, s, {
            curbW: 1.05, curbH: 0.34, hedgeW: 0.82, hedgeH: 0.52, topW: 0.78, topH: 0.06, curbOffY: 0.02, hedgeOffY: 0.36, topOffY: 0.64,
          }, spec.junctionCuts, 0.96);
        }
      }
      addTreesAlongRun(seg, extBranchTreePts, spec.junctionCuts, { step: 18, sideOff: treeOff, scMin: 1.40, scMax: 1.76 });
    }
  };
  buildSingleConnector(CONNECTOR_BRANCH_SPECS.westSecondary);
  for (const brSpec of CONNECTOR_BRANCH_SPECS.singleBranches) buildSingleConnector(brSpec);

  const swDual = CONNECTOR_BRANCH_SPECS.swDualBranch;
  const swDA = roadById.get(swDual.wayA), swDB = roadById.get(swDual.wayB);
  if (swDA?.p?.length >= 2 && swDB?.p?.length >= 2) {
    for (const run of pairCenterline(swDA.p, [swDB.p], { step: 2, minZ: 1650, maxZ: 2230, maxPairDist: 28 })) {
      for (const segRaw of splitRunByCuts(run, swDual.junctionCuts, 0)) {
        const seg = smoothRun(segRaw, 2);
        const L = runLength(seg);
        if (L < 16) continue;
        addGoldAlongRun(seg, 2.8, 0.24, true);
        for (let d = 20; d < L - 16; d += 38) {
          const st = sampleRunAt(seg, d);
          addYDoubleLamp(jfPoleG, jfGlowG, null, st.x, sampleY(st.x, st.z) + 0.24, st.z, st.ux, st.uz, st.yaw);
          extBranchLamps++;
        }
        addTreesAlongRun(seg, extBranchTreePts, swDual.junctionCuts, { step: 18, sideOff: 14.5, scMin: 1.42, scMax: 1.78 });
      }
    }
  }

  // ==================== PR #131 C: 老城盬街 / 八一市场 / 北阜巷 / 阜巷 烟火气精修 ====================
  const canopyBuckets = [stallRedG, stallIndigoG, stallOchreG];
  const gjSpec = OLD_TOWN_PED_SPECS.gujie;
  const gjWay = roadById.get(gjSpec.wayId);
  if (gjWay?.p?.length >= 2) {
    for (const segRaw of splitRunByCuts(resamplePolyline(gjWay.p, 2), gjSpec.excludeZones, 0)) {
      const seg = smoothRun(segRaw, 2);
      const L = runLength(seg);
      if (L < 18) continue;
      const gjStage = globalThis.__yhGujieStage || null;
      for (let d = 14; d < L - 10; d += 26) {
        const st = sampleRunAt(seg, d);
        if (gjStage && Math.hypot(st.x - gjStage.x, st.z - gjStage.z) < 12) continue;
        const rx = -st.uz, rz = st.ux;
        // halfSpan 5.85 m stays strictly inside gujie.js's 6.3 m eave drip line (no clipping with shop eaves/balconies)
        addOverheadLanternString(hdLanternPoleG, otWireG, hdLanternG, st.x, sampleY(st.x, st.z) + 0.21, st.z, rx, rz, st.yaw, 5.85, 5.1, 5);
        oldTownLanternStrings++;
      }
      let gjStallSide = 0;
      for (let d = 14; d < L - 14; d += 28) {
        const st = sampleRunAt(seg, d);
        const rx = -st.uz, rz = st.ux;
        const s = (gjStallSide++ % 2 === 0) ? 1 : -1;
        const sx = st.x + rx * s * 5.0, sz = st.z + rz * s * 5.0;
        if (hitJunction(sx, sz, gjSpec.excludeZones, 4) || hitsBldg(sx, sz)) continue;
        if (gjStage && Math.hypot(sx - gjStage.x, sz - gjStage.z) < 11) continue;
        const sy = sampleY(sx, sz) + 0.21;
        const faceYaw = st.yaw + (s > 0 ? -Math.PI * 0.5 : Math.PI * 0.5);
        addMarketStall(stallWoodG, canopyBuckets[(oldTownStalls) % 3], stallCounterG, sx, sy, sz, faceYaw, 2.2, 1.2);
        oldTownStalls++;
      }
    }
  }

  const bySpec = OLD_TOWN_PED_SPECS.bayiMarket;
  for (const wId of bySpec.wayIds) {
    const w = roadById.get(wId);
    if (!w?.p?.length || w.p.length < 2) continue;
    for (const segRaw of splitRunByCuts(resamplePolyline(w.p, 2), bySpec.excludeZones, 0)) {
      const seg = smoothRun(segRaw, 2);
      const L = runLength(seg);
      if (L < 14) continue;
      for (let d = 10; d < L - 8; d += 20) {
        const st = sampleRunAt(seg, d);
        const rx = -st.uz, rz = st.ux;
        addOverheadLanternString(hdLanternPoleG, otWireG, hdLanternG, st.x, sampleY(st.x, st.z) + 0.16, st.z, rx, rz, st.yaw, 4.8, 4.8, 4);
        oldTownLanternStrings++;
      }
      for (let d = 8; d < L - 8; d += 12) {
        const st = sampleRunAt(seg, d);
        const rx = -st.uz, rz = st.ux;
        for (const s of [-1, 1]) {
          const sx = st.x + rx * s * 3.8, sz = st.z + rz * s * 3.8;
          if (hitJunction(sx, sz, bySpec.excludeZones, 2) || hitsBldg(sx, sz)) continue;
          const sy = sampleY(sx, sz) + 0.16;
          const faceYaw = st.yaw + (s > 0 ? -Math.PI * 0.5 : Math.PI * 0.5);
          addMarketStall(stallWoodG, canopyBuckets[(oldTownStalls) % 3], stallCounterG, sx, sy, sz, faceYaw, 2.4, 1.5);
          oldTownStalls++;
        }
      }
    }
  }

  for (const alSpec of OLD_TOWN_PED_SPECS.alleys) {
    const w = roadById.get(alSpec.wayId);
    if (!w?.p?.length || w.p.length < 2) continue;
    for (const segRaw of splitRunByCuts(resamplePolyline(w.p, 2), alSpec.excludeZones, 0)) {
      const seg = smoothRun(segRaw, 2);
      const L = runLength(seg);
      if (L < 16) continue;
      let alt = 0;
      for (let d = 14; d < L - 12; d += 28) {
        const st = sampleRunAt(seg, d);
        const rx = -st.uz, rz = st.ux;
        const s = (alt++ % 2 === 0) ? 1 : -1;
        const px = st.x + rx * s * 3.9, pz = st.z + rz * s * 3.9;
        if (!hitJunction(px, pz, alSpec.excludeZones, 2) && !hitsBldg(px, pz)) {
          addAlleyWallLampPost(hdLanternPoleG, bhLanternG, px, sampleY(px, pz) + 0.18, pz, rx, rz, st.yaw, -s);
          alleyLamps++;
        }
        const hx = st.x - rx * s * 4.1, hz = st.z - rz * s * 4.1;
        if (!hitJunction(hx, hz, alSpec.excludeZones, 2) && !hitsBldg(hx, hz)) {
          const hy = sampleY(hx, hz) + 0.16;
          addOrientedBox(curbG, 0.72, 0.42, 1.35, hx, hy + 0.21, hz, st.yaw);
          addOrientedBox(hedgeG, 0.56, 0.34, 1.18, hx, hy + 0.52, hz, st.yaw);
        }
      }
    }
  }

  // ==================== PR #132: 解放南延—盐湖大道过渡段 & 3 处出城过渡门架 ====================
  const slSpec = OUTER_HANDOFF_SPECS.saltlakeLink;
  const slA = roadById.get(slSpec.wayA), slB = roadById.get(slSpec.wayB);
  if (slA?.p?.length >= 2 && slB?.p?.length >= 2) {
    for (const run of pairCenterline(slA.p, [slB.p], { step: 2, minZ: slSpec.minZ, maxZ: slSpec.maxZ, maxPairDist: 28 })) {
      for (const segRaw of splitRunByCuts(run, slSpec.junctionCuts, 0)) {
        const seg = smoothRun(segRaw, 2);
        const L = runLength(seg);
        if (L < 16) continue;
        addGoldAlongRun(seg, 2.8, 0.24, true);
        for (let d = 20; d < L - 16; d += 38) {
          const st = sampleRunAt(seg, d);
          const rx = -st.uz, rz = st.ux;
          for (const s of [-1, 1]) {
            const lx = st.x + rx * s * 11.5, lz = st.z + rz * s * 11.5;
            if (hitJunction(lx, lz, slSpec.junctionCuts, 6) || hitsBldg(lx, lz) || isNearN0Gantry(lx, lz, n0GantryAnchors, 20)) continue;
            addPalaceLanternMast(bhMastG, bhLanternG, lx, sampleY(lx, lz) + 0.24, lz, rx, rz, st.yaw, -s);
            handoffLamps++;
          }
        }
        addTreesAlongRun(seg, extBranchTreePts, slSpec.junctionCuts, { step: 18, sideOff: 13.8, scMin: 1.44, scMax: 1.80 });
      }
    }
  }

  for (const gw of OUTER_HANDOFF_SPECS.gatewayTargets) {
    const w = roadById.get(gw.wayId);
    if (!w?.p?.length || w.p.length < 2) continue;
    const res = resamplePolyline(w.p, 2);
    let bi = -1, bd = 45;
    for (let i = 0; i < res.length; i++) {
      const d = Math.hypot(res[i][0] - gw.targetX, res[i][1] - gw.targetZ);
      if (d < bd) { bd = d; bi = i; }
    }
    if (bi > 0) {
      const p0 = res[Math.max(0, bi - 1)], p1 = res[Math.min(res.length - 1, bi + 1)];
      const L = Math.hypot(p1[0] - p0[0], p1[1] - p0[1]) || 1;
      const ux = (p1[0] - p0[0]) / L, uz = (p1[1] - p0[1]) / L;
      const yaw = Math.atan2(ux, uz);
      let gx = res[bi][0], gz = res[bi][1];
      if (gw.pairWayId) {
        const pw = roadById.get(gw.pairWayId);
        if (pw?.p?.length >= 2) {
          const [pd, qx, qz] = nearestOnWays(gx, gz, [pw.p]);
          if (pd < 24) { gx = (gx + qx) * 0.5; gz = (gz + qz) * 0.5; }
        }
      }
      addOverheadGantry(hdwGantrySteelG, hdwGantryBlueG, hdwGantryWhiteG, gx, sampleY(gx, gz), gz, ux, uz, yaw, N0_GANTRY_PANEL_SPECS[gw.id], gantryPanels);
      handoffGantries++;
    }
  }

  const root = new THREE.Group();
  root.name = 'street_corridors_s01_s14';
  const po = (m, f) => { m.polygonOffset = true; m.polygonOffsetFactor = f; m.polygonOffsetUnits = f; return m; };
  const addM = (list, mat, cast, order, name) => {
    if (!list.length) return;
    const g = mergeGeometries(list, false);
    list.forEach((x) => x.dispose());
    const m = new THREE.Mesh(g, mat);
    m.name = name; m.castShadow = cast; m.receiveShadow = true; m.renderOrder = order;
    root.add(m);
  };

  const rmGlowMat = new THREE.MeshStandardMaterial({ color: 0xfff3d8, emissive: 0xffd590, emissiveIntensity: 0.55, roughness: 0.3 });
  const jfGlowMat = new THREE.MeshStandardMaterial({ color: 0xfff6e2, emissive: 0xffe09a, emissiveIntensity: 0.55, roughness: 0.3 });
  const hdLanternMat = new THREE.MeshStandardMaterial({ color: 0xc22a24, emissive: 0xb8241e, emissiveIntensity: 0.45, roughness: 0.55 });
  const ovArchMat = new THREE.MeshStandardMaterial({ color: 0xc22f2c, emissive: 0xd9382c, emissiveIntensity: 0.0, roughness: 0.42, metalness: 0.48 });
  const bhLanternMat = new THREE.MeshStandardMaterial({ color: 0xffdf9a, emissive: 0xffc86b, emissiveIntensity: 0.65, roughness: 0.40 });

  addM(goldG, new THREE.MeshStandardMaterial({ color: 0xc9a66b, roughness: 0.42, metalness: 0.68 }), false, 2, 'renmin_gold_guardrails');
  addM(yelBaseG, new THREE.MeshStandardMaterial({ color: 0xdca828, roughness: 0.65, metalness: 0.1 }), false, 2, 'corridor_yellow_bases');
  addM(curbG, new THREE.MeshStandardMaterial({ color: 0xb4afa4, roughness: 0.88, metalness: 0.0 }), false, 1, 'renmin_median_kerbs');
  addM(hedgeG, new THREE.MeshStandardMaterial({ color: 0x455b32, roughness: 0.96, metalness: 0.0 }), false, 2, 'renmin_median_hedges');
  addM(hedgeTopG, new THREE.MeshStandardMaterial({ color: 0x576f3d, roughness: 0.94, metalness: 0.0 }), false, 2, 'renmin_median_hedges_top');
  addM(rmPoleG, new THREE.MeshStandardMaterial({ color: 0x464b52, roughness: 0.46, metalness: 0.62 }), false, 2, 'renmin_y_lamps');
  addM(rmGlowG, rmGlowMat, false, 2, 'renmin_y_lamps_glow');
  addM(jfPoleG, new THREE.MeshStandardMaterial({ color: 0xd8dce0, roughness: 0.38, metalness: 0.55 }), false, 2, 'jiefang_y_lamps_silver');
  addM(jfGlowG, jfGlowMat, false, 2, 'jiefang_y_lamps_glow');
  addM(jfCapG, new THREE.MeshStandardMaterial({ color: 0xd4a23a, roughness: 0.42, metalness: 0.65 }), false, 2, 'jiefang_y_lamps_goldcap');
  addM(hdLanternPoleG, new THREE.MeshStandardMaterial({ color: 0x3b4046, roughness: 0.48, metalness: 0.60 }), false, 2, 'hedong_lantern_poles');
  addM(hdLanternG, hdLanternMat, false, 2, 'hedong_red_lanterns');
  addM(stoneBallG, new THREE.MeshStandardMaterial({ color: 0xa9a69f, roughness: 0.86, metalness: 0.0 }), false, 2, 'hedong_stone_balls');
  addM(hqRailGreenG, new THREE.MeshStandardMaterial({ color: 0x265c3a, roughness: 0.52, metalness: 0.35 }), false, 2, 'hongqi_green_rails');
  addM(hqRailWhiteG, new THREE.MeshStandardMaterial({ color: 0xe8eae6, roughness: 0.50, metalness: 0.25 }), false, 2, 'hongqi_white_arches');
  addM(ovBeamG, new THREE.MeshStandardMaterial({ color: 0x3c648e, roughness: 0.48, metalness: 0.42 }), false, 3, 'hongqi_overpass_beam');
  addM(ovArchG, ovArchMat, false, 3, 'hongqi_overpass_arch');
  addM(ovGlassG, new THREE.MeshStandardMaterial({ color: 0x9cb8cc, roughness: 0.25, metalness: 0.15, transparent: true, opacity: 0.58 }), false, 4, 'hongqi_overpass_glass');
  addM(bollardG, new THREE.MeshStandardMaterial({ color: 0xaab0b6, roughness: 0.34, metalness: 0.78 }), false, 2, 'renmin_bollards');
  addM(busRedG, po(new THREE.MeshStandardMaterial({ color: 0x8c2d30, roughness: 0.86, metalness: 0.0 }), -3), false, 3, 'renmin_bus_bay_red');
  addM(busWhiteG, po(new THREE.MeshStandardMaterial({ color: 0xe6e6e2, roughness: 0.65, metalness: 0.0 }), -4), false, 4, 'renmin_bus_bay_white');
  addM(busYelG, po(new THREE.MeshStandardMaterial({ color: 0xdca428, roughness: 0.68, metalness: 0.0 }), -4), false, 4, 'renmin_bus_bay_yellow');
  addM(cypressTrunkG, new THREE.MeshStandardMaterial({ color: 0x5c4632, roughness: 0.94, metalness: 0.0 }), false, 2, 'corridor_cypress_trunks');
  addM(cypressFoliageG, new THREE.MeshStandardMaterial({ color: 0x284725, roughness: 0.92, metalness: 0.0 }), false, 2, 'corridor_cypress_foliage');
  addM(ydRoseG, new THREE.MeshStandardMaterial({ color: 0xc24c70, roughness: 0.88, metalness: 0.0 }), false, 2, 'yudu_rose_blossoms');
  addM(hqwWhitePoleG, new THREE.MeshStandardMaterial({ color: 0xe6e8ea, roughness: 0.42, metalness: 0.45 }), false, 2, 'hongqi_west_white_poles');
  addM(hqwGreenWingG, new THREE.MeshStandardMaterial({ color: 0x2a8f58, roughness: 0.48, metalness: 0.35 }), false, 2, 'hongqi_west_green_wings');
  addM(hdwRailG, new THREE.MeshStandardMaterial({ color: 0x4e6478, roughness: 0.48, metalness: 0.50 }), false, 2, 'hedong_west_blue_rails');
  addM(hdwGantrySteelG, new THREE.MeshStandardMaterial({ color: 0x8f969e, roughness: 0.46, metalness: 0.65 }), false, 3, 'hedong_west_gantry_steel');
  addM(hdwGantryBlueG, new THREE.MeshStandardMaterial({ color: 0x16529a, roughness: 0.44, metalness: 0.15 }), false, 3, 'hedong_west_gantry_blue');
  addM(hdwGantryWhiteG, new THREE.MeshStandardMaterial({ color: 0xf2f4f6, roughness: 0.55, metalness: 0.05 }), false, 4, 'hedong_west_gantry_white');
  addM(bhRainbowRedG, po(new THREE.MeshStandardMaterial({ color: 0xd9383a, roughness: 0.72, metalness: 0.0 }), -4), false, 4, 'binhu_rainbow_red');
  addM(bhRainbowYelG, po(new THREE.MeshStandardMaterial({ color: 0xe8b923, roughness: 0.72, metalness: 0.0 }), -4), false, 4, 'binhu_rainbow_yellow');
  addM(bhRainbowBlueG, po(new THREE.MeshStandardMaterial({ color: 0x228be6, roughness: 0.72, metalness: 0.0 }), -4), false, 4, 'binhu_rainbow_blue');
  addM(bhLakeRailG, new THREE.MeshStandardMaterial({ color: 0x383430, roughness: 0.52, metalness: 0.55 }), false, 2, 'binhu_lake_rails');
  addM(bhDeckTimberG, new THREE.MeshStandardMaterial({ color: 0x8b6543, roughness: 0.86, metalness: 0.0 }), false, 2, 'binhu_deck_timber');
  addM(bhMastG, new THREE.MeshStandardMaterial({ color: 0x34312e, roughness: 0.50, metalness: 0.58 }), false, 2, 'binhu_palace_masts');
  addM(bhLanternG, bhLanternMat, false, 2, 'binhu_palace_lanterns');
  addM(stallWoodG, new THREE.MeshStandardMaterial({ color: 0x6b472c, roughness: 0.86, metalness: 0.0 }), false, 2, 'oldtown_stall_wood');
  addM(stallCounterG, new THREE.MeshStandardMaterial({ color: 0x8f6644, roughness: 0.84, metalness: 0.0 }), false, 2, 'oldtown_stall_counters');
  addM(stallRedG, new THREE.MeshStandardMaterial({ color: 0xa6312a, roughness: 0.86, metalness: 0.0 }), false, 2, 'oldtown_stall_canopy_red');
  addM(stallIndigoG, new THREE.MeshStandardMaterial({ color: 0x264b75, roughness: 0.86, metalness: 0.0 }), false, 2, 'oldtown_stall_canopy_indigo');
  addM(stallOchreG, new THREE.MeshStandardMaterial({ color: 0xb9822c, roughness: 0.86, metalness: 0.0 }), false, 2, 'oldtown_stall_canopy_ochre');
  addM(otWireG, new THREE.MeshStandardMaterial({ color: 0x282a2e, roughness: 0.72, metalness: 0.35 }), false, 2, 'oldtown_lantern_wires');

  if (rmTreePts.length) {
    const tGrp = createClusteredTreeGroup(rmTreePts, { name: 'renmin_plane_trees', seed: 1217, tones: [0x4c6838, 0x5c7742, 0x435d33, 0x67804a], noAO: true, receiveShadow: true });
    if (tGrp) root.add(tGrp);
  }
  if (jfTreePts.length) {
    const tGrp2 = createClusteredTreeGroup(jfTreePts, { name: 'jiefang_avenue_trees', seed: 1223, tones: [0x4a6636, 0x5a7540, 0x405a30, 0x647d48], noAO: true, receiveShadow: true });
    if (tGrp2) root.add(tGrp2);
  }
  if (hdTreePts.length) {
    const tGrp3 = createClusteredTreeGroup(hdTreePts, { name: 'hedong_plane_trees', seed: 1231, tones: [0x4e6a3a, 0x5e7844, 0x445e34, 0x69824c], noAO: true, receiveShadow: true });
    if (tGrp3) root.add(tGrp3);
  }
  if (hqTreePts.length) {
    const tGrp4 = createClusteredTreeGroup(hqTreePts, { name: 'hongqi_avenue_trees', seed: 1237, tones: [0x4b6938, 0x5b7642, 0x425b32, 0x667f4a], noAO: true, receiveShadow: true });
    if (tGrp4) root.add(tGrp4);
  }
  if (ydTreePts.length) {
    const tGrp5 = createClusteredTreeGroup(ydTreePts, { name: 'yudu_plane_trees', seed: 1249, tones: [0x4c6a38, 0x5d7843, 0x435e33, 0x68814b], noAO: true, receiveShadow: true });
    if (tGrp5) root.add(tGrp5);
  }
  if (zyTreePts.length) {
    const tGrp6 = createClusteredTreeGroup(zyTreePts, { name: 'zhongyin_avenue_trees', seed: 1259, tones: [0x496635, 0x5a7440, 0x415b31, 0x657f49], noAO: true, receiveShadow: true });
    if (tGrp6) root.add(tGrp6);
  }
  if (hqwTreePts.length) {
    const tGrp7 = createClusteredTreeGroup(hqwTreePts, { name: 'hongqi_west_trees', seed: 1277, tones: [0x4d6b39, 0x5e7945, 0x425d32, 0x6a834c], noAO: true, receiveShadow: true });
    if (tGrp7) root.add(tGrp7);
  }
  if (hdwTreePts.length) {
    const tGrp8 = createClusteredTreeGroup(hdwTreePts, { name: 'hedong_west_trees', seed: 1283, tones: [0x486435, 0x587240, 0x3f5930, 0x627b47], noAO: true, receiveShadow: true });
    if (tGrp8) root.add(tGrp8);
  }
  if (bhTreePts.length) {
    const tGrp9 = createClusteredTreeGroup(bhTreePts, { name: 'binhu_avenue_trees', seed: 1291, tones: [0x4a6938, 0x5b7a42, 0x425e32, 0x67834b], noAO: true, receiveShadow: true });
    if (tGrp9) root.add(tGrp9);
  }
  if (hdgTreePts.length) {
    const tGrp10 = createClusteredTreeGroup(hdgTreePts, { name: 'huaidong_avenue_trees', seed: 1297, tones: [0x496535, 0x5a7541, 0x405930, 0x647d48], noAO: true, receiveShadow: true });
    if (tGrp10) root.add(tGrp10);
  }
  if (fhTreePts.length) {
    const tGrp11 = createClusteredTreeGroup(fhTreePts, { name: 'fenghuang_avenue_trees', seed: 1301, tones: [0x4b6836, 0x5c7742, 0x425c31, 0x66804a], noAO: true, receiveShadow: true });
    if (tGrp11) root.add(tGrp11);
  }
  if (lcTreePts.length) {
    const tGrp12 = createClusteredTreeGroup(lcTreePts, { name: 'lucun_avenue_trees', seed: 1307, tones: [0x4a6635, 0x5b7641, 0x405a30, 0x647e48], noAO: true, receiveShadow: true });
    if (tGrp12) root.add(tGrp12);
  }
  if (ydwTreePts.length) {
    const tGrp13 = createClusteredTreeGroup(ydwTreePts, { name: 'yudu_west_trees', seed: 1319, tones: [0x4c6a38, 0x5d7843, 0x435e33, 0x68814b], noAO: true, receiveShadow: true });
    if (tGrp13) root.add(tGrp13);
  }
  if (gnwTreePts.length) {
    const tGrp14 = createClusteredTreeGroup(gnwTreePts, { name: 'gongnong_west_trees', seed: 1327, tones: [0x486435, 0x587240, 0x3f5930, 0x627b47], noAO: true, receiveShadow: true });
    if (tGrp14) root.add(tGrp14);
  }
  if (extBranchTreePts.length) {
    const tGrp15 = createClusteredTreeGroup(extBranchTreePts, { name: 'ext_connector_trees', seed: 1361, tones: [0x4a6837, 0x5b7742, 0x415b31, 0x66804b], noAO: true, receiveShadow: true });
    if (tGrp15) root.add(tGrp15);
  }

  const n0SignFrameMat = new THREE.MeshStandardMaterial({ color: 0x4b3324, roughness: 0.55, metalness: 0.3 });
  const n0SignPoleGeo = new THREE.CylinderGeometry(0.06, 0.08, 3.0, 8);
  const n0SignBoardGeo = new THREE.BoxGeometry(1.5, 0.5, 0.10);
  const n0SignMats = [];
  const addStreetSign = (sn) => {
    const sy = heightAt(sn.x, sn.z);
    if (!Number.isFinite(sy)) return;
    const sg = new THREE.Group();
    sg.name = sn.id;
    sg.position.set(sn.x, sy, sn.z);
    sg.rotation.y = sn.yaw;
    const pole = new THREE.Mesh(n0SignPoleGeo, n0SignFrameMat);
    pole.position.y = 1.5;
    sg.add(pole);
    const tex = makeN0StreetSignTex(sn.title, sn.sub);
    if (tex) {
      const sm = new THREE.MeshStandardMaterial({ map: tex, emissiveMap: tex, emissive: 0xdceeff, emissiveIntensity: 0.06, roughness: 0.35 });
      n0SignMats.push(sm);
      const board = new THREE.Mesh(n0SignBoardGeo, [n0SignFrameMat, n0SignFrameMat, n0SignFrameMat, n0SignFrameMat, sm, sm]);
      board.position.set(0.65, 2.8, 0);
      sg.add(board);
    }
    root.add(sg);
  };
  for (const sn of N0_CORE_STREET_SIGNS) addStreetSign(sn);
  for (const sn of OLD_TOWN_WAYFINDING_SIGNS) addStreetSign(sn);

  const n0GantryPanelGeo = new THREE.PlaneGeometry(5.52, 2.34);
  const n0GantryPanelMatCache = new Map();
  const n0GantryPanelMats = [];
  for (const gp of gantryPanels) {
    const key = `${gp.panel.arrow}|${gp.panel.title}|${gp.panel.sub}`;
    let gm = n0GantryPanelMatCache.get(key);
    if (!gm) {
      const tex = makeN0GantryPanelTex(gp.panel);
      if (!tex) continue;
      gm = new THREE.MeshStandardMaterial({
        map: tex,
        emissiveMap: tex,
        emissive: 0xdceeff,
        emissiveIntensity: 0.06,
        roughness: 0.36,
        metalness: 0.06,
      });
      n0GantryPanelMatCache.set(key, gm);
      n0GantryPanelMats.push(gm);
    }
    const pm = new THREE.Mesh(n0GantryPanelGeo, gm);
    pm.name = 'n0_gantry_panel';
    pm.position.set(gp.x, gp.y, gp.z);
    pm.rotation.set(0, gp.ry, 0);
    pm.castShadow = false;
    pm.receiveShadow = false;
    root.add(pm);
  }

  scene.add(root);
  lighting?.register?.(root);

  const updateNight = () => {
    const sd = lighting?.su?.sunPosition?.value;
    let n = typeof window !== 'undefined' ? (window.__yhNight || 0) : 0;
    if (sd) {
      const el = Math.asin(Math.max(-1, Math.min(1, sd.y / (Math.hypot(sd.x, sd.y, sd.z) || 1))));
      n = THREE.MathUtils.smoothstep(-el, -0.035, 0.07);
    }
    rmGlowMat.emissiveIntensity = 0.15 + 3.05 * n;
    jfGlowMat.emissiveIntensity = 0.15 + 3.05 * n;
    bhLanternMat.emissiveIntensity = 0.35 + 2.35 * n;
    hdLanternMat.emissiveIntensity = 0.30 + 1.95 * n;
    ovArchMat.emissiveIntensity = 0.55 * n;
    for (const sm of n0SignMats) sm.emissiveIntensity = 0.06 + 0.74 * n;
    for (const gm of n0GantryPanelMats) gm.emissiveIntensity = 0.06 + 0.44 * n;
  };
  updateNight();
  if (typeof requestAnimationFrame === 'function') {
    const tickNight = () => { updateNight(); requestAnimationFrame(tickNight); };
    requestAnimationFrame(tickNight);
  }

  const lampPools = rmYLamps + jfYLamps + hdLanterns + ydLamps + ydBikePools + zyLamps + hqwLamps + hdwLamps + bhLanternMasts + hdgLamps + secLamps + extBranchLamps + oldTownLanternStrings + alleyLamps + handoffLamps;
  const stats = {
    id: 'S01_S14_plus_oldtown',
    yLamps: rmYLamps + jfYLamps + ydLamps + zyLamps + hqwLamps + hdwLamps + hdgLamps,
    rmYLamps,
    jfYLamps,
    hdLanterns,
    hqOverpasses,
    ydLamps,
    ydBikePools,
    zyLamps,
    hqwLamps,
    hdwLamps,
    hdwGantries,
    cypressCount,
    bhLanternMasts,
    bhDecks,
    hdgLamps,
    secLamps,
    extBranchLamps,
    oldTownLanternStrings,
    oldTownStalls,
    alleyLamps,
    handoffLamps,
    handoffGantries,
    gantryPanels: gantryPanels.length,
    streetSigns: N0_CORE_STREET_SIGNS.length + OLD_TOWN_WAYFINDING_SIGNS.length,
    lampPools,
    busBays: rmSpec.busBays.length,
    planeTrees: rmTreePts.length,
    jiefangTrees: jfTreePts.length,
    hedongTrees: hdTreePts.length,
    hongqiTrees: hqTreePts.length,
    yuduTrees: ydTreePts.length,
    zhongyinTrees: zyTreePts.length,
    hongqiWestTrees: hqwTreePts.length,
    hedongWestTrees: hdwTreePts.length,
    binhuTrees: bhTreePts.length,
    huaidongTrees: hdgTreePts.length,
    fenghuangTrees: fhTreePts.length,
    lucunTrees: lcTreePts.length,
    yuduWestTrees: ydwTreePts.length,
    gongnongWestTrees: gnwTreePts.length,
    extBranchTrees: extBranchTreePts.length,
  };
  if (typeof window !== 'undefined') window.__streetCorridors = stats;
  return stats;
}
