#!/usr/bin/env node
// tools/city/tag_city_buildings.mjs — 全城建筑真实地图语义打标流水线（第一步）
// 融合：
//   1) 高德地图 GCJ-02 核实锚点（tools/city/yuncheng_realmap_anchors.json）
//   2) OpenStreetMap Overpass 实时盐湖区 POI/用地/建筑（%USERPROFILE%/city-src/osm_cache/yuncheng_realmap_poi.json）
//   3) 全城总规街区/地块/地标（data/plan/plan.geojson + rules.json + app/public/data/city_atlas.json）
//   4) 建筑源数据与实测高程（buildings.json, bldg_floors.json, facades.json, photo_facades.json, tower_heights.json, buildings_city.json）
// 输出：
//   - tools/city/n0_building_semantics_v1.json（严格通过 validate-building-semantics.mjs 校验的 N0 全量语义标签）
//   - tools/city/city_building_tags_summary.json（全城 N0 + P1-P10 分片区/业态/立面/屋顶汇总与抽检报告）
//   - %USERPROFILE%/city-src/city_outer_semantics_v1.json（外围 4.7 万栋建筑紧凑标签索引，供第二步/第三步消费）
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..', '..');
const USERPROFILE = process.env.USERPROFILE || process.env.HOME || '';
const CITY_SRC = path.join(USERPROFILE, 'city-src');

const readJson = (p) => JSON.parse(fs.readFileSync(p, 'utf8'));
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const isNum = (v) => typeof v === 'number' && Number.isFinite(v);

function parseArgs(argv) {
  const out = {};
  for (let i = 2; i < argv.length; i++) {
    const a = argv[i];
    if (!a.startsWith('--')) continue;
    const k = a.slice(2), nx = argv[i + 1];
    if (nx && !nx.startsWith('--')) { out[k] = nx; i++; } else out[k] = true;
  }
  return out;
}

function pointInRing(px, pz, ring) {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, zi] = ring[i], [xj, zj] = ring[j];
    if (((zi > pz) !== (zj > pz)) && (px < ((xj - xi) * (pz - zi)) / (zj - zi || 1e-12) + xi)) inside = !inside;
  }
  return inside;
}

function polyAreaAbs(pts) {
  let s = 0;
  for (let i = 0; i < pts.length; i++) {
    const [x1, z1] = pts[i], [x2, z2] = pts[(i + 1) % pts.length];
    s += x1 * z2 - x2 * z1;
  }
  return Math.abs(s) * 0.5;
}

function centroid(pts) {
  let sx = 0, sz = 0;
  for (const [x, z] of pts) { sx += x; sz += z; }
  const n = pts.length || 1;
  return [sx / n, sz / n];
}

function segDistSq(px, pz, ax, az, bx, bz) {
  const dx = bx - ax, dz = bz - az, l2 = dx * dx + dz * dz || 1e-12;
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (pz - az) * dz) / l2));
  const qx = ax + t * dx, qz = az + t * dz;
  return { d2: (px - qx) ** 2 + (pz - qz) ** 2, dx: qx - px, dz: qz - pz };
}

function cleanRing(raw) {
  if (!Array.isArray(raw) || raw.length < 3) return null;
  const pts = raw.map(p => [Number(p[0]), Number(p[1])]).filter(([x, z]) => isNum(x) && isNum(z));
  if (pts.length > 3) {
    const a = pts[0], b = pts[pts.length - 1];
    if (a[0] === b[0] && a[1] === b[1]) pts.pop();
  }
  return pts.length >= 3 ? pts : null;
}

function seedFrom(id, idx) {
  let h = (idx + 1) * 2654435761 >>> 0;
  for (let i = 0; i < id.length; i++) h = Math.imul(h ^ id.charCodeAt(i), 16777619) >>> 0;
  return h & 0x7fffffff;
}

function makePolyIndex(items, cellSize = 400) {
  const grid = new Map();
  for (const it of items) {
    const gx0 = Math.floor(it.bb[0] / cellSize), gx1 = Math.floor(it.bb[2] / cellSize);
    const gz0 = Math.floor(it.bb[1] / cellSize), gz1 = Math.floor(it.bb[3] / cellSize);
    for (let gx = gx0; gx <= gx1; gx++) {
      for (let gz = gz0; gz <= gz1; gz++) {
        const k = gx + ',' + gz;
        let arr = grid.get(k);
        if (!arr) { arr = []; grid.set(k, arr); }
        arr.push(it);
      }
    }
  }
  return {
    lookup(x, z) {
      const k = Math.floor(x / cellSize) + ',' + Math.floor(z / cellSize);
      const arr = grid.get(k);
      if (!arr) return null;
      for (const it of arr) {
        if (x < it.bb[0] || x > it.bb[2] || z < it.bb[1] || z > it.bb[3]) continue;
        for (const r of it.rings) if (pointInRing(x, z, r)) return it;
      }
      return null;
    },
  };
}

function makePointIndex(items, cellSize = 200) {
  const grid = new Map();
  for (const it of items) {
    const k = Math.floor(it.x / cellSize) + ',' + Math.floor(it.z / cellSize);
    let arr = grid.get(k);
    if (!arr) { arr = []; grid.set(k, arr); }
    arr.push(it);
  }
  return {
    query(x, z, maxR) {
      const cr = Math.ceil(maxR / cellSize);
      const gx0 = Math.floor(x / cellSize), gz0 = Math.floor(z / cellSize);
      const hits = [];
      for (let gx = gx0 - cr; gx <= gx0 + cr; gx++) {
        for (let gz = gz0 - cr; gz <= gz0 + cr; gz++) {
          const arr = grid.get(gx + ',' + gz);
          if (!arr) continue;
          for (const it of arr) {
            const d = Math.hypot(it.x - x, it.z - z);
            if (d <= maxR) hits.push({ item: it, d });
          }
        }
      }
      hits.sort((a, b) => a.d - b.d);
      return hits;
    },
  };
}

function inferFromPoiTags(t, fallbackName = '') {
  const name = (t.name || fallbackName || '').trim();
  const a = t.amenity || '', s = t.shop || '', o = t.office || '', b = t.building || '', lu = t.landuse || '', inf = t.industrial || '';
  if (a === 'hospital' || a === 'clinic' || a === 'doctors' || /医院|卫生院|诊所|眼科|急救|中医院|妇幼/.test(name)) {
    return { primary_use: 'clinic_or_hospital', ground: ['medical'], upper: ['medical'], facade: 'hospital', tag: 'realmap_hospital' };
  }
  if (a === 'college' || a === 'university' || a === 'school' || a === 'kindergarten' || b === 'school' || b === 'college' || o === 'school' || /学院|中学|小学|学校|幼儿园|初中|高中|教学楼|实验楼|图书馆|学生食堂|大讲堂/.test(name)) {
    return { primary_use: 'school', ground: ['education'], upper: ['education'], facade: 'school', tag: 'realmap_school' };
  }
  if (b === 'train_station' || a === 'bus_station' || /站|航站楼|客运|法院|检察院|政府|市场监管|生态|国土|住建|车管|政务|市委|区委/.test(name) || o === 'government' || b === 'civic') {
    return { primary_use: 'civic', ground: ['civic'], upper: ['civic'], facade: 'civic', tag: 'realmap_civic' };
  }
  if (s || a === 'marketplace' || a === 'mall' || a === 'cinema' || a === 'bank' || a === 'restaurant' || a === 'fast_food' || a === 'cafe' || a === 'pharmacy' || b === 'retail' || lu === 'retail' || /万达|广场|百货|超市|商城|新象城|美特好|沃尔玛|市场|商贸|盬街|肯德基/.test(name)) {
    return { primary_use: 'retail', ground: ['retail'], upper: ['office'], facade: /广场|万达|新象|商贸|商城/.test(name) ? 'mall' : 'comm', tag: 'realmap_retail' };
  }
  if (b === 'commercial' || o || lu === 'commercial' || /大厦|日报|供电|银座|中心|科技楼/.test(name)) {
    return { primary_use: 'office', ground: ['retail', 'office'], upper: ['office'], facade: 'comm', tag: 'realmap_office' };
  }
  if (lu === 'industrial' || b === 'industrial' || b === 'warehouse' || inf || /物流|厂|园区|仓储|制造/.test(name)) {
    return { primary_use: 'industrial', ground: ['storage'], upper: ['storage'], facade: 'industrial', tag: 'realmap_industrial' };
  }
  if (lu === 'residential' || b === 'apartments' || b === 'residential' || b === 'dormitory' || /小区|花园|苑|嘉苑|名邸|华庭|华府|家属|宿舍|港湾|绿洲|水墨|公馆/.test(name)) {
    return { primary_use: 'residential', ground: ['residential_lobby'], upper: ['residential'], facade: null, tag: 'realmap_residential' };
  }
  return null;
}

function facadeInfoByStyle(idx) {
  const MAP = [
    { name: 'generic', floor: 3.0 },
    { name: 'tile90', floor: 2.9 },
    { name: 'greyren', floor: 3.0 },
    { name: 'pink', floor: 2.9 },
    { name: 'highrise', floor: 2.9 },
    { name: 'oldshop', floor: 3.4 },
    { name: 'lane', floor: 3.0 },
    { name: 'comm', floor: 4.0 },
    { name: 'industrial', floor: 6.0 },
    { name: 'school', floor: 3.6 },
    { name: 'hospital', floor: 3.9 },
    { name: 'mall', floor: 5.0 },
    { name: 'civic', floor: 3.6 },
  ];
  return MAP[idx] || MAP[0];
}

function main() {
  const args = parseArgs(process.argv);
  const rules = readJson(path.join(ROOT, 'data', 'plan', 'rules.json'));
  const plan = readJson(path.join(ROOT, 'data', 'plan', 'plan.geojson'));
  const atlas = readJson(path.join(ROOT, 'app', 'public', 'data', 'city_atlas.json'));
  const buildingsData = readJson(path.join(ROOT, 'app', 'public', 'data', 'buildings.json'));
  const floorsData = readJson(path.join(ROOT, 'app', 'public', 'data', 'bldg_floors.json'));
  const facadesData = readJson(path.join(ROOT, 'app', 'public', 'data', 'facades.json'));
  const roadsN0 = readJson(path.join(ROOT, 'app', 'public', 'data', 'roads.json'));
  const photoFacades = readJson(path.join(ROOT, 'pipeline', 'city', 'photo_facades.json'));
  const towerHeights = readJson(path.join(ROOT, 'pipeline', 'city', 'tower_heights.json'));
  const anchorsData = readJson(path.join(ROOT, 'tools', 'city', 'yuncheng_realmap_anchors.json'));

  const osmPoiPath = path.join(CITY_SRC, 'osm_cache', 'yuncheng_realmap_poi.json');
  const outerBldgsPath = path.join(CITY_SRC, 'buildings_city.json');
  const osmCityPath = path.join(CITY_SRC, 'osm_city.json');

  const osmPoi = fs.existsSync(osmPoiPath) ? readJson(osmPoiPath) : { elements: [] };
  const osmCity = fs.existsSync(osmCityPath) ? readJson(osmCityPath) : { buildings: [], landuse: [] };
  const outerBldgs = fs.existsSync(outerBldgsPath) ? readJson(outerBldgsPath) : [];

  const [lon0, lat0] = rules.frame.origin_wgs84;
  const { mx, my } = rules.frame;
  const toW = ([lon, lat]) => [(lon - lon0) * mx, -(lat - lat0) * my];

  function polyToItem(geom, props) {
    if (!geom) return null;
    const rings = [];
    if (geom.type === 'Polygon') {
      const r = geom.coordinates[0].map(toW);
      if (r.length >= 3) rings.push(r);
    } else if (geom.type === 'MultiPolygon') {
      for (const poly of geom.coordinates) {
        const r = poly[0].map(toW);
        if (r.length >= 3) rings.push(r);
      }
    }
    if (!rings.length) return null;
    let x0 = 1e9, z0 = 1e9, x1 = -1e9, z1 = -1e9;
    for (const r of rings) for (const [x, z] of r) {
      if (x < x0) x0 = x; if (z < z0) z0 = z; if (x > x1) x1 = x; if (z > z1) z1 = z;
    }
    return { ...props, rings, bb: [x0, z0, x1, z1] };
  }

  // 1) 编译片区、地块、分区空间索引
  const areaItems = [], parcelItems = [], zoneItems = [], landmarkPts = [];
  for (const f of plan.features || []) {
    const p = f.properties || {};
    if (p.layer === 'area') {
      const it = polyToItem(f.geometry, { id: p.id, name: p.name });
      if (it) areaItems.push(it);
    } else if (p.layer === 'parcel') {
      const it = polyToItem(f.geometry, { lu: p.lu, name: p.name || '', src: p.src || '' });
      if (it) parcelItems.push(it);
    } else if (p.layer === 'zone' || p.layer === 'block') {
      const it = polyToItem(f.geometry, { lu: p.lu || 'OPEN', id: p.id });
      if (it) zoneItems.push(it);
    } else if (p.layer === 'landmark') {
      const g = f.geometry;
      const c = g.type === 'Point' ? g.coordinates : (g.type === 'Polygon' ? g.coordinates[0][0] : g.coordinates[0][0][0]);
      const [wx, wz] = toW(c);
      landmarkPts.push({ x: wx, z: wz, id: p.id, name: p.name || p.id, kind: p.kind || '' });
    }
  }
  const areaIdx = makePolyIndex(areaItems, 800);
  const parcelIdx = makePolyIndex(parcelItems, 400);
  const zoneIdx = makePolyIndex(zoneItems, 400);

  // 2) 编译 osm_city landuse 多边形与实拍小区归属表
  const osmLanduseItems = [];
  for (const l of osmCity.landuse || []) {
    const t = l.t || {};
    if (!Array.isArray(l.p) || l.p.length < 3) continue;
    const r = l.p.map(toW);
    let x0 = 1e9, z0 = 1e9, x1 = -1e9, z1 = -1e9;
    for (const [x, z] of r) { if (x < x0) x0 = x; if (z < z0) z0 = z; if (x > x1) x1 = x; if (z > z1) z1 = z; }
    osmLanduseItems.push({ rings: [r], bb: [x0, z0, x1, z1], tags: t, name: t.name || t.operator || '' });
  }
  const osmLuIdx = makePolyIndex(osmLanduseItems, 400);

  const estateByOuterId = new Map();
  for (const est of photoFacades.estates || []) {
    for (const row of est.ids || []) estateByOuterId.set(Number(row[0]), est.name);
  }
  const towerByOuterId = towerHeights.items || {};

  // 3) 高德锚点 + Overpass 实时 POI 索引
  const poiPts = [];
  for (const a of anchorsData.gaode_anchors || []) {
    if (!Number.isFinite(a.x) || !Number.isFinite(a.z)) continue;   // stab-1: 高德坐标已删除，名称-only 锚点不参与空间匹配
    poiPts.push({
      x: a.x, z: a.z, name: a.name, source: 'amap_gcj02', radius_m: a.radius_m || 90,
      inferred: { primary_use: a.primary_use, ground: a.ground_floor_use, upper: a.upper_floor_use, facade: a.primary_use === 'clinic_or_hospital' ? 'hospital' : (a.primary_use === 'school' ? 'school' : 'mall') },
    });
  }
  for (const e of osmPoi.elements || []) {
    const t = e.tags || {};
    const inf = inferFromPoiTags(t);
    if (!inf) continue;
    const lat = e.lat ?? e.center?.lat, lon = e.lon ?? e.center?.lon;
    if (!isNum(lat) || !isNum(lon)) continue;
    const [wx, wz] = toW([lon, lat]);
    const isPoly = e.type === 'way' || e.type === 'relation';
    poiPts.push({
      x: wx, z: wz, name: t.name || t.amenity || t.shop || t.office || t.building || t.landuse || '',
      source: 'osm_overpass',
      radius_m: isPoly ? (inf.primary_use === 'school' || inf.primary_use === 'clinic_or_hospital' ? 115 : 65) : 45,
      levels: Number.parseInt(t['building:levels'] || '0', 10) || 0,
      inferred: inf,
    });
  }
  const poiIdx = makePointIndex(poiPts, 200);
  const lmIdx = makePointIndex(landmarkPts, 300);

  // 核心 6 大精模地标中心与净空半径
  const CORE_LANDMARKS = [
    { name: '运城博物馆', x: 3240.8, z: -2653.8, r: 60 },
    { name: '运城万达广场', x: 2976.6, z: -3139.5, r: 90 },
    { name: '运城站', x: -546.5, z: -1291.0, r: 58 },
    { name: '南风广场主雕塑', x: 643.6, z: -1437.9, r: 35 },
    { name: '运城北站', x: -1222.9, z: -9386.6, r: 105 },
    { name: '运城盐湖国际机场', x: 4145.9, z: -11347.4, r: 160 },
    { name: '运城钟楼', x: 0, z: 0, r: 32 },
  ];

  // 4) 全路网线段网格（用来判定每栋建筑的真实临路入口边和是否临商业街/主干道）
  const roadGrid = new Map();
  const RCELL = 100;
  const pushRoadSeg = (ax, az, bx, bz, c, n) => {
    const rec = [ax, az, bx, bz, c || 'unclassified', n || ''];
    const gx0 = Math.floor(Math.min(ax, bx) / RCELL), gx1 = Math.floor(Math.max(ax, bx) / RCELL);
    const gz0 = Math.floor(Math.min(az, bz) / RCELL), gz1 = Math.floor(Math.max(az, bz) / RCELL);
    for (let gx = gx0; gx <= gx1; gx++) for (let gz = gz0; gz <= gz1; gz++) {
      const k = gx + ',' + gz;
      let arr = roadGrid.get(k);
      if (!arr) { arr = []; roadGrid.set(k, arr); }
      arr.push(rec);
    }
  };
  for (const r of atlas.roads || []) {
    if (!Array.isArray(r.p) || r.p.length < 2) continue;
    for (let i = 0; i + 1 < r.p.length; i++) pushRoadSeg(r.p[i][0], r.p[i][1], r.p[i + 1][0], r.p[i + 1][1], r.c, r.n);
  }
  for (const r of roadsN0 || []) {
    if (!Array.isArray(r.p) || r.p.length < 2) continue;
    for (let i = 0; i + 1 < r.p.length; i++) pushRoadSeg(r.p[i][0], r.p[i][1], r.p[i + 1][0], r.p[i + 1][1], r.c, r.n);
  }

  function findStreetEntrance(pts) {
    let bestEdge = 0, bestDist = 1e9, bestRoadClass = null, bestRoadName = '';
    const gx0 = Math.floor(pts[0][0] / RCELL), gz0 = Math.floor(pts[0][1] / RCELL);
    const segs = [];
    for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) {
      const arr = roadGrid.get((gx0 + dx) + ',' + (gz0 + dz));
      if (arr) segs.push(...arr);
    }
    if (segs.length) {
      for (let i = 0; i < pts.length; i++) {
        const a = pts[i], b = pts[(i + 1) % pts.length];
        const mxp = (a[0] + b[0]) * 0.5, mzp = (a[1] + b[1]) * 0.5;
        for (const s of segs) {
          const { d2 } = segDistSq(mxp, mzp, s[0], s[1], s[2], s[3]);
          if (d2 < bestDist) {
            bestDist = d2;
            bestEdge = i;
            bestRoadClass = s[4];
            bestRoadName = s[5];
          }
        }
      }
      return { edge: bestEdge, distM: Math.sqrt(bestDist), roadClass: bestRoadClass, roadName: bestRoadName, byRoad: true };
    }
    let longEdge = 0, longLen = -1;
    for (let i = 0; i < pts.length; i++) {
      const a = pts[i], b = pts[(i + 1) % pts.length];
      const l = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (l > longLen) { longLen = l; longEdge = i; }
    }
    return { edge: longEdge, distM: 999, roadClass: null, roadName: '', byRoad: false };
  }

  function classifyBuilding({ id, idx, pts, heightM, baseY, floorInfo, facStyleIdx, isShopFlag, facRoofChar, facLevels, osmTagHint, sourceObj }) {
    const [cx, cz] = centroid(pts);
    const areaM2 = polyAreaAbs(pts);
    const areaHit = areaIdx.lookup(cx, cz);
    const areaId = areaHit ? areaHit.id : 'OUT';
    const parcelHit = parcelIdx.lookup(cx, cz);
    const zoneHit = zoneIdx.lookup(cx, cz);
    const lu = parcelHit?.lu || zoneHit?.lu || 'RES';
    const osmLuHit = osmLuIdx.lookup(cx, cz);
    const street = findStreetEntrance(pts);

    // 真实地图 POI 命中（高德或 Overpass）
    const poiHits = poiIdx.query(cx, cz, 200);
    let matchedPoi = null;
    for (const h of poiHits) {
      if (h.d <= (h.item.radius_m || 75)) { matchedPoi = h; break; }
    }
    const lmHits = lmIdx.query(cx, cz, 120);
    const coreLm = CORE_LANDMARKS.find(c => Math.hypot(c.x - cx, c.z - cz) <= c.r);

    // 楼层数与层高
    let storeyH = 3.0;
    let floors = 1;
    let floorProv = 'derived';
    let floorConf = 0.55;
    if (Array.isArray(floorInfo) && floorInfo.length >= 2) {
      floors = clamp(Math.round(floorInfo[0]), 1, 80);
      storeyH = clamp(Number(floorInfo[1]), 2.5, 6.0);
      floorProv = 'derived';
      floorConf = 0.72;
    } else if (isNum(facLevels) && facLevels >= 1) {
      floors = clamp(Math.round(facLevels), 1, 80);
      storeyH = clamp(heightM / floors, 2.5, 6.0);
      floorProv = 'public_data';
      floorConf = 0.80;
    } else if (isNum(sourceObj?.lv) && sourceObj.lv >= 1) {
      floors = clamp(Math.round(sourceObj.lv), 1, 80);
      storeyH = clamp(heightM / floors, 2.5, 6.0);
      floorProv = sourceObj.hs === 'osm:levels' ? 'public_data' : 'derived';
      floorConf = sourceObj.hs === 'osm:levels' ? 0.85 : 0.65;
    } else {
      const fInfo = facadeInfoByStyle(facStyleIdx);
      storeyH = clamp(fInfo.floor > 0 ? fInfo.floor : 3.0, 2.5, 6.0);
      floors = clamp(Math.max(1, Math.round(heightM / storeyH)), 1, 80);
    }

    // 业态推导（严格优先级：精模地标 -> 高德/Overpass实测POI -> osm_city原生tag -> 街区用地+临街形态规则）
    let primaryUse = 'unknown';
    let groundUse = ['unknown'];
    let upperUse = ['unknown'];
    let useProv = 'rule_generated';
    let useConf = 0.45;
    let facadeSys = facadeInfoByStyle(facStyleIdx).name;
    let funcLevel = 'F1';
    let matchedName = '';
    let matchSrc = '';

    if (coreLm) {
      primaryUse = coreLm.name.includes('万达') ? 'retail' : 'civic';
      groundUse = primaryUse === 'retail' ? ['retail'] : ['civic'];
      upperUse = primaryUse === 'retail' ? ['retail'] : ['civic'];
      facadeSys = primaryUse === 'retail' ? 'mall' : 'civic';
      useProv = 'measured';
      useConf = 0.96;
      funcLevel = 'F3';
      matchedName = coreLm.name;
      matchSrc = 'core_landmark';
    } else if (matchedPoi) {
      const inf = matchedPoi.item.inferred;
      primaryUse = inf.primary_use;
      groundUse = inf.ground.slice();
      upperUse = inf.upper.slice();
      if (inf.facade && facStyleIdx === 0) facadeSys = inf.facade;
      useProv = 'public_data';
      useConf = matchedPoi.item.source === 'amap_gcj02' ? 0.88 : 0.84;
      funcLevel = matchedPoi.item.source === 'amap_gcj02' ? 'F3' : 'F2';
      matchedName = matchedPoi.item.name;
      matchSrc = matchedPoi.item.source;
    } else if (osmTagHint) {
      const inf = inferFromPoiTags({ amenity: osmTagHint.fn, building: osmTagHint.fn, name: osmTagHint.name });
      if (inf) {
        primaryUse = inf.primary_use;
        groundUse = inf.ground.slice();
        upperUse = inf.upper.slice();
        if (inf.facade && facStyleIdx === 0) facadeSys = inf.facade;
        useProv = 'public_data';
        useConf = 0.82;
        funcLevel = 'F2';
        matchedName = osmTagHint.name || osmTagHint.fn;
        matchSrc = 'osm_src';
      }
    }

    if (primaryUse === 'unknown') {
      const onArterial = street.distM <= 34 && ['trunk', 'primary', 'secondary', 'tertiary'].includes(street.roadClass);
      const hasShop = isShopFlag || onArterial;
      if (lu === 'CIV') {
        primaryUse = 'civic'; groundUse = ['civic']; upperUse = floors > 1 ? ['civic'] : []; facadeSys = facStyleIdx === 0 ? 'civic' : facadeSys; useConf = 0.72; funcLevel = 'F2';
      } else if (lu === 'COM') {
        if (floors <= 5 && areaM2 >= 500) {
          primaryUse = 'retail'; groundUse = ['retail']; upperUse = floors > 1 ? ['office'] : []; facadeSys = facStyleIdx === 0 ? 'mall' : facadeSys;
        } else {
          primaryUse = 'office'; groundUse = ['retail', 'office']; upperUse = ['office']; facadeSys = facStyleIdx === 0 ? 'comm' : facadeSys;
        }
        useConf = 0.72; funcLevel = 'F2';
      } else if (lu === 'IND') {
        primaryUse = 'industrial'; groundUse = ['storage']; upperUse = floors > 1 ? ['storage'] : []; facadeSys = 'industrial'; useConf = 0.75; funcLevel = 'F2';
      } else if (lu === 'OLD') {
        if (floors === 1 && areaM2 < 240 && !hasShop) {
          primaryUse = 'residential'; groundUse = ['residential_lobby']; upperUse = []; facadeSys = facStyleIdx === 0 ? 'lane' : facadeSys;
        } else if (hasShop && floors <= 7) {
          primaryUse = 'mixed_use_residential'; groundUse = ['retail']; upperUse = ['residential']; facadeSys = facStyleIdx === 0 ? 'oldshop' : facadeSys;
        } else {
          primaryUse = 'residential'; groundUse = ['residential_lobby']; upperUse = floors > 1 ? ['residential'] : []; facadeSys = facStyleIdx === 0 ? (floors >= 8 ? 'highrise' : 'tile90') : facadeSys;
        }
        useConf = 0.68; funcLevel = 'F2';
      } else if (lu === 'VIL' || lu === 'FARM') {
        if (floors <= 3 && hasShop && street.distM <= 25) {
          primaryUse = 'mixed_use_residential'; groundUse = ['retail']; upperUse = floors > 1 ? ['residential'] : []; facadeSys = 'oldshop';
        } else {
          primaryUse = 'residential'; groundUse = ['residential_lobby']; upperUse = floors > 1 ? ['residential'] : []; facadeSys = floors <= 2 ? 'lane' : 'tile90';
        }
        useConf = 0.65;
      } else {
        // RES / OPEN 等一般城区
        if (floors <= 12 && hasShop && (lu === 'RES' || lu === 'OPEN') && street.distM <= 26) {
          primaryUse = 'mixed_use_residential'; groundUse = ['retail']; upperUse = floors > 1 ? ['residential'] : [];
          facadeSys = facStyleIdx === 0 ? (floors >= 9 ? 'highrise' : 'tile90') : facadeSys;
        } else if (floors >= 2 && areaM2 >= 80) {
          primaryUse = 'residential'; groundUse = ['residential_lobby']; upperUse = ['residential'];
          facadeSys = facStyleIdx === 0 ? (floors >= 9 ? 'highrise' : (floors >= 5 ? 'greyren' : 'tile90')) : facadeSys;
        } else {
          primaryUse = 'warehouse_or_public'; groundUse = ['service']; upperUse = [];
        }
        useConf = osmLuHit ? 0.72 : 0.58;
        if (osmLuHit?.name) { matchedName = osmLuHit.name; matchSrc = 'osm_landuse'; funcLevel = 'F2'; }
      }
      useProv = parcelHit ? 'public_data' : 'rule_generated';
    }

    // 屋顶类型与建成年份风格推断
    let roofType = 'flat';
    let roofKit = 'parapet_utility';
    if (facRoofChar === 'g' || facRoofChar === 'x' || sourceObj?.roof === 'pitched') {
      roofType = 'pitched'; roofKit = 'gable_grey_tile';
    } else if (primaryUse === 'industrial') {
      roofType = 'pitched'; roofKit = 'steel_shed';
    } else if ((lu === 'OLD' || lu === 'VIL') && floors <= 2 && areaM2 < 420 && primaryUse !== 'retail') {
      roofType = 'pitched'; roofKit = 'gable_grey_tile';
    } else if (floors >= 10 || primaryUse === 'office' || primaryUse === 'civic') {
      roofType = 'flat'; roofKit = floors >= 10 ? 'lift_room_flat' : 'parapet_utility';
    }

    let period = '2000s_tile_walkup';
    if (coreLm) period = 'landmark_custom';
    else if (facadeSys === 'lane' || (roofType === 'pitched' && lu === 'OLD')) period = 'pre1990_historic_brick';
    else if (facadeSys === 'oldshop' || facadeSys === 'tile90' || facadeSys === 'pink') period = '1990s_2000s_walkup';
    else if (facadeSys === 'highrise' || floors >= 10) period = '2010s_2020s_highrise';
    else if (['comm', 'mall', 'civic', 'hospital', 'school'].includes(facadeSys)) period = 'modern_civic_comm';
    else if (primaryUse === 'industrial') period = 'industrial_shed';

    // 组装模块包规格（供第三步按标装配）
    let frontage = ['bm.bay_slab', 'bm.roof_kit'];
    let clutterTier = 'low';
    if (coreLm) {
      frontage = ['landmark_glb'];
      clutterTier = 'none';
    } else if (primaryUse === 'industrial') {
      frontage = ['bm.bay_low_brick', 'bm.roof_kit'];
      clutterTier = 'none';
    } else if (primaryUse === 'mixed_use_residential' || lu === 'OLD') {
      frontage = [floors >= 9 ? 'bm.bay_slab' : 'bm.bay_low_brick', 'bm.shop_bay', 'bm.ac_unit', 'bm.burglar_bar', 'bm.clutter', 'bm.roof_kit'];
      clutterTier = 'high';
    } else if (primaryUse === 'residential') {
      frontage = [floors >= 9 ? 'bm.bay_slab' : 'bm.bay_tile_white', 'bm.bay_balcony', 'bm.ac_unit', 'bm.roof_kit'];
      if (floors <= 8) frontage.push('bm.burglar_bar');
      clutterTier = floors <= 8 ? 'mid' : 'low';
    } else if (['retail', 'office', 'civic', 'school', 'clinic_or_hospital'].includes(primaryUse)) {
      frontage = ['bm.shop_bay', 'bm.floor_band', 'bm.roof_kit'];
      clutterTier = 'low';
    }

    const entranceKind = primaryUse === 'retail' ? 'retail'
      : primaryUse === 'clinic_or_hospital' ? 'emergency'
      : primaryUse === 'mixed_use_residential' ? 'retail'
      : ['civic', 'school', 'office'].includes(primaryUse) ? 'main'
      : 'residential';

    return {
      cx, cz, areaId, lu, street,
      item: {
        id,
        schema_version: 1,
        source_index: idx,
        height_m: Number(heightM.toFixed(3)),
        base_y_m: Number(baseY.toFixed(3)),
        floors,
        floor_height_m: Number(storeyH.toFixed(3)),
        primary_use: primaryUse,
        ground_floor_use: groundUse,
        upper_floor_use: upperUse,
        functional_level: funcLevel,
        entrances: [
          {
            kind: entranceKind,
            edge: street.edge,
            offset_ratio: 0.5,
            width_m: primaryUse === 'retail' || primaryUse === 'civic' ? 3.2 : 2.0,
            provenance: street.byRoad ? 'derived' : 'rule_generated',
            confidence: street.byRoad ? clamp(1 - street.distM / 120, 0.35, 0.9) : 0.25,
          },
        ],
        facade_system: facadeSys,
        roof_type: roofType,
        construction_period: period,
        provenance: {
          footprint: 'public_data',
          height: floorProv === 'public_data' ? 'public_data' : 'derived',
          use: useProv,
          entrance: street.byRoad ? 'derived' : 'rule_generated',
          floors: floorProv,
        },
        confidence: {
          footprint: 0.85,
          height: 0.72,
          use: Number(useConf.toFixed(2)),
          entrance: street.byRoad ? 0.78 : 0.25,
          floors: Number(floorConf.toFixed(2)),
        },
        seed: seedFrom(id, idx),
        overrides: {
          area: areaId,
          lu,
          roof_kit: roofKit,
          clutter: clutterTier,
          frontage,
          ...(matchedName ? { poi: matchedName, src: matchSrc } : {}),
          ...(coreLm ? { landmark_lock: true } : {}),
          ...(lmHits.length && !coreLm ? { near_lm: lmHits[0].item.name } : {}),
          ...(street.roadName ? { road: street.roadName } : {}),
        },
      },
    };
  }

  // 5) 打标 N0 8,894 栋建筑（完整校验 Schema）
  const n0B = buildingsData.b || [];
  const fcCity = facadesData.city || {};
  const fcS = fcCity.s || '';
  const fcShop = fcCity.shop || '';
  const fcRf = fcCity.rf || '';
  const fcLv = fcCity.lv || {};
  const flMap = floorsData.b || {};

  const usedIds = new Set();
  for (const b of n0B) {
    if (typeof b.id === 'string' && /^B[0-9A-Za-z_-]+$/.test(b.id.trim())) usedIds.add(b.id.trim());
  }

  const n0Items = [];
  const summary = {
    schema: 'yanhu-city-building-tags-summary/1',
    generated_at_cst: '2026-12-10 CST',
    sources: {
      n0_buildings: n0B.length,
      outer_city_src_buildings: Array.isArray(outerBldgs) ? outerBldgs.length : 0,
      gaode_gcj02_anchors: (anchorsData.gaode_anchors || []).length,
      overpass_live_elements: (osmPoi.elements || []).length,
    },
    n0_stats: { total: 0, by_use: {}, by_facade: {}, by_roof: {}, by_clutter: {}, by_provenance_use: {}, poi_matched: 0, road_oriented_entrances: 0 },
    citywide_all_stats: { total: 0, by_area: {}, by_use: {}, by_facade: {}, by_roof: {}, poi_matched: 0 },
    spot_checks: [],
  };

  const bump = (obj, k) => { obj[k] = (obj[k] || 0) + 1; };

  n0B.forEach((b, idx) => {
    let id = typeof b.id === 'string' ? b.id.trim() : '';
    if (!/^B[0-9A-Za-z_-]+$/.test(id)) {
      id = `B_N0_${String(idx).padStart(5, '0')}`;
      while (usedIds.has(id)) id += '_x';
    }
    usedIds.add(id);

    const pts = cleanRing(b.p);
    if (!pts) throw new Error(`Invalid footprint at N0 index ${idx}`);
    const sChar = fcS[idx] || '0';
    const facStyleIdx = Number.parseInt(sChar, 36) || 0;
    const isShopFlag = fcShop[idx] === '1';
    const facRoofChar = fcRf[idx] || '0';
    const facLevels = fcLv[idx] ?? fcLv[String(idx)];
    const floorInfo = flMap[id];

    const res = classifyBuilding({
      id,
      idx,
      pts,
      heightM: Number(b.h || 6),
      baseY: Number(b.y || 0),
      floorInfo,
      facStyleIdx,
      isShopFlag,
      facRoofChar,
      facLevels,
      osmTagHint: null,
      sourceObj: null,
    });
    const it = res.item;
    n0Items.push(it);
    summary.n0_stats.total++;
    bump(summary.n0_stats.by_use, it.primary_use);
    bump(summary.n0_stats.by_facade, it.facade_system);
    bump(summary.n0_stats.by_roof, it.roof_type);
    bump(summary.n0_stats.by_clutter, it.overrides.clutter);
    bump(summary.n0_stats.by_provenance_use, it.provenance.use);
    if (it.overrides.poi) summary.n0_stats.poi_matched++;
    if (res.street.byRoad) summary.n0_stats.road_oriented_entrances++;

    if (summary.spot_checks.length < 18 && (it.overrides.poi || it.overrides.landmark_lock) && idx % 17 === 0) {
      summary.spot_checks.push({
        scope: 'N0', id: it.id, xz: [Math.round(res.cx), Math.round(res.cz)],
        area: res.areaId, lu: res.lu, use: it.primary_use, ground: it.ground_floor_use,
        floors: it.floors, facade: it.facade_system, roof: it.roof_type,
        poi: it.overrides.poi || null, src: it.overrides.src || null, road: it.overrides.road || null,
      });
    }
  });

  const n0OutPath = args.out || path.join(ROOT, 'tools', 'city', 'n0_building_semantics_v1.json');
  fs.writeFileSync(n0OutPath, JSON.stringify({
    schema: 'building_semantic_v1',
    generated_at: '2026-12-10T09:40:00Z',
    source: { buildings: 'app/public/data/buildings.json', facades: 'app/public/data/facades.json' },
    items: n0Items,
  }), 'utf8');

  // 6) 打标全城 47,161 栋外围/全景源建筑（buildings_city.json），大文件写本地缓存供第二步与第三步消费
  const outerCompact = [];
  if (Array.isArray(outerBldgs) && outerBldgs.length) {
    for (let idx = 0; idx < outerBldgs.length; idx++) {
      const ob = outerBldgs[idx];
      const pts = cleanRing(ob.p);
      if (!pts) continue;
      const oid = `BC${ob.i ?? idx}`;
      const tow = towerByOuterId[String(ob.i ?? idx)];
      const estateName = estateByOuterId.get(Number(ob.i ?? idx)) || '';
      const hM = Number(tow?.h || ob.h || 6);
      const lv = tow?.lv ?? ob.lv ?? null;
      const hint = (ob.fn || ob.name || estateName) ? { fn: ob.fn || '', name: ob.name || estateName } : null;

      const res = classifyBuilding({
        id: oid,
        idx,
        pts,
        heightM: hM,
        baseY: 0,
        floorInfo: null,
        facStyleIdx: 0,
        isShopFlag: false,
        facRoofChar: ob.roof === 'pitched' ? 'g' : '0',
        facLevels: lv,
        osmTagHint: hint,
        sourceObj: ob,
      });
      const it = res.item;
      // 如果不在 N0 核心区重叠统计里，也做一份全城总账汇总
      summary.citywide_all_stats.total++;
      if (!summary.citywide_all_stats.by_area[res.areaId]) {
        summary.citywide_all_stats.by_area[res.areaId] = { total: 0, residential: 0, mixed_use_residential: 0, retail: 0, office: 0, school: 0, clinic_or_hospital: 0, industrial: 0, civic: 0, warehouse_or_public: 0, poi_matched: 0 };
      }
      const ba = summary.citywide_all_stats.by_area[res.areaId];
      ba.total++;
      ba[it.primary_use] = (ba[it.primary_use] || 0) + 1;
      if (it.overrides.poi) ba.poi_matched++;

      bump(summary.citywide_all_stats.by_use, it.primary_use);
      bump(summary.citywide_all_stats.by_facade, it.facade_system);
      bump(summary.citywide_all_stats.by_roof, it.roof_type);
      if (it.overrides.poi) summary.citywide_all_stats.poi_matched++;

      if (summary.spot_checks.length < 36 && it.overrides.poi && ['P1', 'P2', 'P3', 'P4', 'P5', 'P6', 'P7', 'P8'].includes(res.areaId) && !summary.spot_checks.some(s => s.poi === it.overrides.poi)) {
        summary.spot_checks.push({
          scope: 'CITY', id: it.id, xz: [Math.round(res.cx), Math.round(res.cz)],
          area: res.areaId, lu: res.lu, use: it.primary_use, ground: it.ground_floor_use,
          floors: it.floors, facade: it.facade_system, roof: it.roof_type,
          poi: it.overrides.poi, src: it.overrides.src || null, road: it.overrides.road || null,
        });
      }

      outerCompact.push({
        i: ob.i ?? idx,
        cx: Number(res.cx.toFixed(1)),
        cz: Number(res.cz.toFixed(1)),
        area: res.areaId,
        lu: res.lu,
        use: it.primary_use,
        floors: it.floors,
        facade: it.facade_system,
        roof: it.roof_type,
        kit_roof: it.overrides.roof_kit,
        clutter: it.overrides.clutter,
        frontage: it.overrides.frontage,
        edge: it.entrances[0].edge,
        poi: it.overrides.poi || '',
        lock: !!it.overrides.landmark_lock,
      });
    }

    if (fs.existsSync(CITY_SRC)) {
      fs.writeFileSync(path.join(CITY_SRC, 'city_outer_semantics_v1.json'), JSON.stringify({
        schema: 'yanhu-city-outer-semantics/1',
        generated_at_cst: '2026-12-10 CST',
        count: outerCompact.length,
        items: outerCompact,
      }), 'utf8');
    }
  }

  const sumPath = path.join(ROOT, 'tools', 'city', 'city_building_tags_summary.json');
  fs.writeFileSync(sumPath, JSON.stringify(summary, null, 2), 'utf8');

  console.log('=== 全城建筑打标完成 ===');
  console.log(`N0 校验集: ${summary.n0_stats.total} 栋 -> ${n0OutPath} (${(fs.statSync(n0OutPath).size / 1048576).toFixed(2)} MB)`);
  console.log('N0 业态分布:', summary.n0_stats.by_use);
  console.log(`全城源库 (${outerCompact.length} 栋): POI命中=${summary.citywide_all_stats.poi_matched}`);
  console.log('全城片区分布:', Object.fromEntries(Object.entries(summary.citywide_all_stats.by_area).map(([k, v]) => [k, v.total])));
}

main();
