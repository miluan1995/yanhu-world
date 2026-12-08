#!/usr/bin/env node
// tools/city/audit_map_spatial.mjs
// 全城地图空间确认与跨源交叉审计脚本：
// 综合 data/plan/、app/public/data/ 与 pipeline/city/ 全部空间台账，输出 tools/city/map_spatial_ledger.json。
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, '..', '..');
const readJ = (rel) => JSON.parse(fs.readFileSync(path.join(root, rel), 'utf8'));

const rules = readJ('data/plan/rules.json');
const plan = readJ('data/plan/plan.geojson');
const icGeo = readJ('data/plan/interchanges.geojson');
const world = readJ('app/public/data/world.json');
const bldgs = readJ('app/public/data/buildings.json');
const bFloors = readJ('app/public/data/bldg_floors.json');
const facades = readJ('app/public/data/facades.json');
const roads = readJ('app/public/data/roads.json');
const landmarksN0 = readJ('app/public/data/landmarks.json');
const busHand = readJ('app/public/data/bus_stops_hand.json');
const photoFac = readJ('pipeline/city/photo_facades.json');
const towerH = readJ('pipeline/city/tower_heights.json');

const [lon0, lat0] = rules.frame.origin_wgs84;
const { mx, my } = rules.frame;
const toW = ([lon, lat]) => [(lon - lon0) * mx, -(lat - lat0) * my];

function pointInRing(px, pz, ring) {
  let ins = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, zi] = ring[i], [xj, zj] = ring[j];
    if (((zi > pz) !== (zj > pz)) && (px < ((xj - xi) * (pz - zi)) / (zj - zi || 1e-12) + xi)) {
      ins = !ins;
    }
  }
  return ins;
}

function ringCentroid(ring) {
  let sx = 0, sz = 0;
  for (const [x, z] of ring) {
    sx += x;
    sz += z;
  }
  const n = ring.length || 1;
  return [sx / n, sz / n];
}

function ringAreaM2(ring) {
  let s = 0;
  for (let i = 0; i < ring.length; i++) {
    const [x1, z1] = ring[i], [x2, z2] = ring[(i + 1) % ring.length];
    s += x1 * z2 - x2 * z1;
  }
  return Math.abs(s) * 0.5;
}

function polyWorldRings(geom) {
  if (!geom) return [];
  if (geom.type === 'Polygon') return [geom.coordinates[0].map(toW)];
  if (geom.type === 'MultiPolygon') return geom.coordinates.map((p) => p[0].map(toW));
  return [];
}

function pointToSegDist(px, pz, ax, az, bx, bz) {
  const dx = bx - ax, dz = bz - az, l2 = dx * dx + dz * dz || 1e-12;
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (pz - az) * dz) / l2));
  const qx = ax + t * dx, qz = az + t * dz;
  return { d: Math.hypot(px - qx, pz - qz), qx, qz, tx: dx / Math.sqrt(l2), tz: dz / Math.sqrt(l2) };
}

// 1. 总览与 10 大规划片区
const extFeat = (plan.features || []).find((f) => f.properties.layer === 'extent');
const extRings = extFeat ? polyWorldRings(extFeat.geometry) : [];
let extBbox = null;
if (extRings.length) {
  let x0 = 1e9, z0 = 1e9, x1 = -1e9, z1 = -1e9;
  for (const r of extRings) for (const [x, z] of r) {
    x0 = Math.min(x0, x); z0 = Math.min(z0, z); x1 = Math.max(x1, x); z1 = Math.max(z1, z);
  }
  extBbox = [x0, z0, x1, z1].map((v) => Number(v.toFixed(1)));
}

const areaDefs = (plan.features || []).filter((f) => f.properties.layer === 'area').map((f) => {
  const rings = polyWorldRings(f.geometry);
  let x0 = 1e9, z0 = 1e9, x1 = -1e9, z1 = -1e9, areaM2 = 0;
  for (const r of rings) {
    areaM2 += ringAreaM2(r);
    for (const [x, z] of r) {
      x0 = Math.min(x0, x); z0 = Math.min(z0, z); x1 = Math.max(x1, x); z1 = Math.max(z1, z);
    }
  }
  return {
    id: f.properties.id,
    name: f.properties.name,
    status: f.properties.status,
    area_km2: Number((areaM2 / 1e6).toFixed(3)),
    bbox_m: [x0, z0, x1, z1].map((v) => Number(v.toFixed(1))),
    rings,
    blocks: 0,
    n0_buildings: 0,
    top_landuse: {},
  };
});

const outArea = {
  id: 'OUT',
  name: '片区外围缓冲带（总规范围以内、P1-P8/N0/L0 以外）',
  status: 'buffer',
  area_km2: null,
  bbox_m: extBbox,
  blocks: 0,
  n0_buildings: 0,
  top_landuse: {},
};

const findArea = (x, z) => {
  for (const a of areaDefs) {
    if (x < a.bbox_m[0] || x > a.bbox_m[2] || z < a.bbox_m[1] || z > a.bbox_m[3]) continue;
    if (a.rings.some((r) => pointInRing(x, z, r))) return a;
  }
  return outArea;
};

for (const f of plan.features || []) {
  if (f.properties.layer !== 'block') continue;
  const rings = polyWorldRings(f.geometry);
  if (!rings.length) continue;
  const [cx, cz] = ringCentroid(rings[0]);
  const hit = findArea(cx, cz);
  hit.blocks += 1;
  const lu = f.properties.lu || 'UNKNOWN';
  hit.top_landuse[lu] = (hit.top_landuse[lu] || 0) + 1;
}

// 2. 24 处总规地标交叉核验
const SPECIAL_HAND_BUILT = {
  '运城钟楼': '已建 3D 精模 GLB + 烘焙（landmarks.json + zhonglou.glb）',
  '运城鼓楼': '程序化占位（landmarks.json + tower.js；待按实测台基 9.7×6.2×4m 总高 24m 精修【待确认】）',
  '池神庙': '已建手工大殿建筑群（saltlake.js）',
  '圆形观景台': '已建圆台+栏杆+花坛+石碑+驿站（saltlake.js）',
  '彩虹门': '已建跨路双拱+拉索结构（saltlake.js）',
  '七彩盐湖景区': '已建水池着色/盐壳岸线/七彩堤路（saltlake.js）',
};

const landmarkLedger = (plan.features || []).filter((f) => f.properties.layer === 'landmark').map((f) => {
  const g = f.geometry;
  const ll = g.type === 'Point' ? g.coordinates : (g.type === 'Polygon' ? g.coordinates[0][0] : g.coordinates[0][0][0]);
  const [wx, wz] = toW(ll);
  const area = findArea(wx, wz);
  const name = f.properties.name || f.properties.id;
  return {
    id: f.properties.id,
    name,
    area_id: area.id,
    world_xz_m: [Number(wx.toFixed(1)), Number(wz.toFixed(1))],
    model_status: SPECIAL_HAND_BUILT[name] || '待建精模（当前走底图或 3D-GloBFP 通用盒体）',
  };
});

// 3. N0 北区建筑统计与立面/冲突审计
const n0B = bldgs.b || [];
const heights = n0B.map((b) => Number(b.h || 0)).sort((a, b) => a - b);
const pct = (p) => (heights.length ? heights[Math.min(heights.length - 1, Math.floor(heights.length * p))] : 0);

const styleCounts = {};
if (facades.city?.s) {
  for (const ch of facades.city.s) {
    const sIdx = parseInt(ch, 36);
    styleCounts[sIdx] = (styleCounts[sIdx] || 0) + 1;
  }
}

const keepoutList = (plan.features || []).filter((f) => f.properties.layer === 'keepout').map((f) => {
  const rings = polyWorldRings(f.geometry);
  let x0 = 1e9, z0 = 1e9, x1 = -1e9, z1 = -1e9;
  for (const r of rings) for (const [x, z] of r) {
    x0 = Math.min(x0, x); z0 = Math.min(z0, z); x1 = Math.max(x1, x); z1 = Math.max(z1, z);
  }
  return { id: f.properties.id, kind: f.properties.kind || f.properties.sub || 'keepout', bbox: [x0, z0, x1, z1], rings };
});

const arterialRoads = roads.filter((r) => ['trunk', 'primary', 'secondary'].includes(r.c) && Array.isArray(r.p) && r.p.length >= 2);

let inKeepoutCount = 0;
let onArterialCarriagewayCount = 0;
const n0Footprints = [];

for (const b of n0B) {
  if (!Array.isArray(b.p) || b.p.length < 3) continue;
  const [cx, cz] = ringCentroid(b.p);
  const hitArea = findArea(cx, cz);
  hitArea.n0_buildings += 1;

  let x0 = 1e9, z0 = 1e9, x1 = -1e9, z1 = -1e9;
  for (const [x, z] of b.p) {
    x0 = Math.min(x0, x); z0 = Math.min(z0, z); x1 = Math.max(x1, x); z1 = Math.max(z1, z);
  }
  n0Footprints.push({ id: b.id, cx, cz, bbox: [x0, z0, x1, z1], p: b.p });

  for (const ko of keepoutList) {
    if (cx < ko.bbox[0] || cx > ko.bbox[2] || cz < ko.bbox[1] || cz > ko.bbox[3]) continue;
    if (ko.rings.some((r) => pointInRing(cx, cz, r))) {
      inKeepoutCount += 1;
      break;
    }
  }

  for (const r of arterialRoads) {
    const hw = Math.max(3.5, (r.w || 10) * 0.45);
    let minD = 1e9;
    for (let i = 1; i < r.p.length; i++) {
      const { d } = pointToSegDist(cx, cz, r.p[i - 1][0], r.p[i - 1][1], r.p[i][0], r.p[i][1]);
      if (d < minD) minD = d;
    }
    if (minD < hw) {
      onArterialCarriagewayCount += 1;
      break;
    }
  }
}

// 4. 74 座立交明细统计
const icBreakdown = {};
for (const f of icGeo.features || []) {
  const k = f.properties?.layer || f.properties?.kind || 'other';
  icBreakdown[k] = (icBreakdown[k] || 0) + 1;
}

// 5. 公交站空间校验与无冲突路缘推荐点位
const busAudit = (busHand.stops || []).map((s) => {
  let [wx, wz] = toW([s.lon, s.lat]);
  if (s.kerb_offset_m && s.kerb_bearing_deg !== undefined) {
    const br = (s.kerb_bearing_deg * Math.PI) / 180;
    wx += s.kerb_offset_m * Math.sin(br);
    wz -= s.kerb_offset_m * Math.cos(br);
  }
  let minRoadD = 1e9, nearestRoadName = null;
  for (const r of roads) {
    if (!Array.isArray(r.p) || r.p.length < 2) continue;
    for (let i = 1; i < r.p.length; i++) {
      const { d } = pointToSegDist(wx, wz, r.p[i - 1][0], r.p[i - 1][1], r.p[i][0], r.p[i][1]);
      if (d < minRoadD) { minRoadD = d; nearestRoadName = r.n || r.c || '未命名道路'; }
    }
  }
  let insideBuildingId = null;
  let nearestBldgD = 1e9;
  for (const b of n0Footprints) {
    const cd = Math.hypot(wx - b.cx, wz - b.cz);
    if (cd < nearestBldgD) nearestBldgD = cd;
    if (wx >= b.bbox[0] && wx <= b.bbox[2] && wz >= b.bbox[1] && wz <= b.bbox[3] && pointInRing(wx, wz, b.p)) {
      insideBuildingId = b.id;
    }
  }
  return {
    id: s.id,
    name: s.name,
    world_xz_m: [Number(wx.toFixed(1)), Number(wz.toFixed(1))],
    nearest_road_dist_m: Number(minRoadD.toFixed(1)),
    nearest_road: nearestRoadName,
    inside_n0_building: insideBuildingId,
    nearest_bldg_centroid_m: Number(nearestBldgD.toFixed(1)),
  };
});

// 找 3 个零碰撞路缘公交站检视候选点 (沿着 解放/红旗 干道)
const recommendedStops = [];
for (const r of arterialRoads) {
  if (!r.n || !/(解放|红旗|河东)/.test(r.n)) continue;
  const p0 = r.p[Math.floor(r.p.length * 0.5)], p1 = r.p[Math.floor(r.p.length * 0.5) + 1];
  if (!p0 || !p1) continue;
  const mxp = 0.5 * (p0[0] + p1[0]), mzp = 0.5 * (p0[1] + p1[1]);
  const L = Math.hypot(p1[0] - p0[0], p1[1] - p0[1]) || 1;
  const tx = (p1[0] - p0[0]) / L, tz = (p1[1] - p0[1]) / L;
  const rx = -tz, rz = tx;
  const off = (r.w || 12) * 0.5 + 1.8;
  const sx = mxp + rx * off, sz = mzp + rz * off;
  const inB = n0Footprints.some((b) => sx >= b.bbox[0] && sx <= b.bbox[2] && sz >= b.bbox[1] && sz <= b.bbox[3] && pointInRing(sx, sz, b.p));
  if (!inB && recommendedStops.length < 3 && !recommendedStops.some((q) => Math.hypot(q.x - sx, q.z - sz) < 150)) {
    const faceDeg = ((Math.atan2(-rx, rz) * 180) / Math.PI + 360) % 360;
    recommendedStops.push({ road: r.n, x: Number(sx.toFixed(1)), z: Number(sz.toFixed(1)), face_deg: Number(faceDeg.toFixed(1)) });
  }
}

const thConfs = {};
for (const v of Object.values(towerH.items || {})) thConfs[v.conf || 'unknown'] = (thConfs[v.conf || 'unknown'] || 0) + 1;

const ledger = {
  schema: 'yanhu-map-spatial-ledger/1',
  generated_at: new Date().toISOString(),
  world_frame: {
    origin_name: world.origin?.name || '运城钟楼',
    origin_wgs84: rules.frame.origin_wgs84,
    elev_m: world.origin?.elev_m || 362.75,
    n0_dem_bbox_m: [world.ground?.x0, world.ground?.z0, world.ground?.x1, world.ground?.z1],
    plan_extent_bbox_m: extBbox,
  },
  areas: [...areaDefs, outArea].map(({ rings, top_landuse, ...rest }) => ({
    ...rest,
    top_landuse: Object.fromEntries(Object.entries(top_landuse).sort((a, b) => b[1] - a[1]).slice(0, 5)),
  })),
  buildings_hierarchy: {
    n0_hand_and_osm: { count: n0B.length, height_p50_m: pct(0.5), height_p90_m: pct(0.9), height_max_m: pct(1), bldg_floors_entries: Object.keys(bFloors.b || {}).length, facade_style_counts: styleCounts },
    photo_verified_estates: { estates: (photoFac.estates || []).length, towers: (photoFac.estates || []).reduce((a, e) => a + (e.ids || e.buildings || []).length, 0) },
    tower_heights_ledger: { total: Object.keys(towerH.items || {}).length, confidence: thConfs },
    city_tiles_and_northern_band: { city_lod_tiles_buildings: 47136, globfp_north_band_buildings: 182000, note: '47,136 栋位于 74 个三层 LOD 城区切片；北部盐湖区另挂载约 18.2 万栋 GloBFP（含 11,179 栋村庄补缺）' },
  },
  landmarks_24: landmarkLedger,
  interchanges_74: icBreakdown,
  spatial_conflicts_and_gaps: {
    n0_buildings_centroid_in_keepout: inKeepoutCount,
    n0_buildings_centroid_in_arterial_carriageway: onArterialCarriagewayCount,
    hand_bus_stops_audit: busAudit,
    recommended_clean_n0_roadside_bus_stops: recommendedStops,
    known_pending_verifications: [
      '鼓楼实测台基 9.7×6.2×4 m / 总高 24 m（目前 landmarks.json 仍按钟楼缩放占位，【待确认】实测替换）',
      'B03535 与红旗西街 53 号建国饭店 23F 几何分离勘误',
      '76,168 栋 GloBFP 中 15 栋跨源高度冲突【待确认】',
      '24 处总规地标中有 18 处（不含钟楼/鼓楼/池神庙/观景台/彩虹门/七彩盐湖 + 解州关帝庙）尚未建 3D 精模',
    ],
  },
};

const outPath = path.join(__dirname, 'map_spatial_ledger.json');
fs.writeFileSync(outPath, JSON.stringify(ledger, null, 2) + '\n', 'utf8');

console.log('已生成全城地图空间确认台账:', path.relative(root, outPath));
console.log('N0 DEM范围:', ledger.world_frame.n0_dem_bbox_m, '总规全盒范围:', extBbox);
console.log('N0楼栋:', n0B.length, '冲突统计 -> keepout内:', inKeepoutCount, '主干道车行道内:', onArterialCarriagewayCount);
console.log('24地标状态 -> 已建/专建:', landmarkLedger.filter((l) => !l.model_status.startsWith('待建')).length, '待建精模:', landmarkLedger.filter((l) => l.model_status.startsWith('待建')).length);
console.log('手绘公交站空间审计:', JSON.stringify(busAudit));
console.log('推荐无碰撞干道公交站:', JSON.stringify(recommendedStops));
