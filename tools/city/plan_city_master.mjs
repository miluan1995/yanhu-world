#!/usr/bin/env node
// tools/city/plan_city_master.mjs — 全城道路、绿化、路灯、电线杆与街具统一规划流水线（第二步）
// 基于第一步全城 56,055 栋建筑语义标签 + data/plan/* + app/public/data/kit.json，
// 在统一世界坐标系下严格按 5 重空间禁区与全局 5 轮分 Pass 优先级（P1 路口/站亭 → P2 路灯 → P3 电杆 → P4 树/绿篱 → P5 护栏/柱/桶/围墙）
// 排布全城物件，对线段类物件强制校验起/终/中三点，并输出 500 m 切片清单与总规划报告。
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { clampN0PairWidths } from './road_pair_clamp.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..', '..');
const USERPROFILE = process.env.USERPROFILE || process.env.HOME || '';
const CITY_SRC = path.join(USERPROFILE, 'city-src');

const readJson = (p) => JSON.parse(fs.readFileSync(p, 'utf8'));
const isNum = (v) => typeof v === 'number' && Number.isFinite(v);

function segDistSq(px, pz, ax, az, bx, bz) {
  const dx = bx - ax, dz = bz - az, l2 = dx * dx + dz * dz || 1e-12;
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (pz - az) * dz) / l2));
  const qx = ax + t * dx, qz = az + t * dz;
  return (px - qx) ** 2 + (pz - qz) ** 2;
}

function pointInRing(px, pz, ring) {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, zi] = ring[i], [xj, zj] = ring[j];
    if (((zi > pz) !== (zj > pz)) && (px < ((xj - xi) * (pz - zi)) / (zj - zi || 1e-12) + xi)) inside = !inside;
  }
  return inside;
}

function cleanRing(raw) {
  if (!Array.isArray(raw) || raw.length < 3) return null;
  const pts = raw.map(p => [Number(p[0]), Number(p[1])]).filter(([x, z]) => isNum(x) && isNum(z));
  if (pts.length > 3 && pts[0][0] === pts[pts.length - 1][0] && pts[0][1] === pts[pts.length - 1][1]) pts.pop();
  return pts.length >= 3 ? pts : null;
}

function makeSpatialHash(cellSize) {
  const map = new Map();
  return {
    addBox(bb, item) {
      const gx0 = Math.floor(bb[0] / cellSize), gx1 = Math.floor(bb[2] / cellSize);
      const gz0 = Math.floor(bb[1] / cellSize), gz1 = Math.floor(bb[3] / cellSize);
      for (let gx = gx0; gx <= gx1; gx++) for (let gz = gz0; gz <= gz1; gz++) {
        const k = gx + ',' + gz;
        let arr = map.get(k);
        if (!arr) { arr = []; map.set(k, arr); }
        arr.push(item);
      }
    },
    addPoint(x, z, item) {
      const k = Math.floor(x / cellSize) + ',' + Math.floor(z / cellSize);
      let arr = map.get(k);
      if (!arr) { arr = []; map.set(k, arr); }
      arr.push(item);
    },
    queryBox(x, z, pad = 0) {
      const gx0 = Math.floor((x - pad) / cellSize), gx1 = Math.floor((x + pad) / cellSize);
      const gz0 = Math.floor((z - pad) / cellSize), gz1 = Math.floor((z + pad) / cellSize);
      const out = [];
      for (let gx = gx0; gx <= gx1; gx++) for (let gz = gz0; gz <= gz1; gz++) {
        const arr = map.get(gx + ',' + gz);
        if (arr) for (const it of arr) out.push(it);
      }
      return out;
    },
    hasNearPoint(x, z, minR) {
      const cr = Math.ceil(minR / cellSize);
      const gx0 = Math.floor(x / cellSize), gz0 = Math.floor(z / cellSize);
      const r2 = minR * minR;
      for (let gx = gx0 - cr; gx <= gx0 + cr; gx++) for (let gz = gz0 - cr; gz <= gz0 + cr; gz++) {
        const arr = map.get(gx + ',' + gz);
        if (!arr) continue;
        for (const it of arr) {
          const dx = it.x - x, dz = it.z - z;
          if (dx * dx + dz * dz < r2) return true;
        }
      }
      return false;
    },
  };
}

function resamplePolyline(pts, step = 2) {
  const out = [pts[0]];
  for (let i = 1; i < pts.length; i++) {
    const [ax, az] = pts[i - 1], [bx, bz] = pts[i];
    const L = Math.hypot(bx - ax, bz - az);
    const n = Math.max(1, Math.floor(L / step));
    for (let k = 1; k <= n; k++) out.push([ax + (bx - ax) * k / n, az + (bz - az) * k / n]);
  }
  return out;
}

function polyFrame2D(pts) {
  const cum = [0];
  for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
  const len = cum[cum.length - 1];
  return {
    len,
    at(s) {
      s = Math.max(0, Math.min(len, s));
      let lo = 0, hi = cum.length - 2;
      while (lo < hi) {
        const mid = (lo + hi + 1) >> 1;
        if (cum[mid] <= s) lo = mid; else hi = mid - 1;
      }
      const l = (cum[lo + 1] - cum[lo]) || 1;
      const t = (s - cum[lo]) / l;
      const ax = pts[lo][0], az = pts[lo][1], bx = pts[lo + 1][0], bz = pts[lo + 1][1];
      return [ax + (bx - ax) * t, az + (bz - az) * t, (bx - ax) / l, (bz - az) / l];
    },
  };
}

function main() {
  const rules = readJson(path.join(ROOT, 'data', 'plan', 'rules.json'));
  const plan = readJson(path.join(ROOT, 'data', 'plan', 'plan.geojson'));
  const icGeo = readJson(path.join(ROOT, 'data', 'plan', 'interchanges.geojson'));
  const kit = readJson(path.join(ROOT, 'app', 'public', 'data', 'kit.json'));
  const atlas = readJson(path.join(ROOT, 'app', 'public', 'data', 'city_atlas.json'));
  const roadsN0 = clampN0PairWidths(readJson(path.join(ROOT, 'app', 'public', 'data', 'roads.json')));
  const bldgsN0 = readJson(path.join(ROOT, 'app', 'public', 'data', 'buildings.json')).b || [];
  const n0Sem = readJson(path.join(ROOT, 'tools', 'city', 'n0_building_semantics_v1.json')).items || [];

  const outerBldgsPath = path.join(CITY_SRC, 'buildings_city.json');
  const outerSemPath = path.join(CITY_SRC, 'city_outer_semantics_v1.json');
  const osmPoiPath = path.join(CITY_SRC, 'osm_cache', 'yuncheng_realmap_poi.json');
  const outerBldgs = fs.existsSync(outerBldgsPath) ? readJson(outerBldgsPath) : [];
  const outerSem = fs.existsSync(outerSemPath) ? (readJson(outerSemPath).items || []) : [];
  const osmPoi = fs.existsSync(osmPoiPath) ? readJson(osmPoiPath) : { elements: [] };

  const [lon0, lat0] = rules.frame.origin_wgs84;
  const { mx, my } = rules.frame;
  const toW = ([lon, lat]) => [(lon - lon0) * mx, -(lat - lat0) * my];

  const SPECS = {
    schema: 'yanhu-city-master-plan-specs/1',
    generated_at_cst: '2026-12-10 CST',
    cell_m: 500,
    carriageway_margin_m: 0.35,
    building_buffer_m: 1.25,
    tree_building_buffer_m: 2.0,
    landmark_buffer_m: 10.0,
    junction_flare_radii_m: {
      interchange_poly_pad: 12.0,
      ramp_end_radius: 30.0,
      ramp_corridor_pad: 18.0,
      arterial_signal_radius: 26.0,
      arterial_width_mult: 1.5,
      collector_radius: 22.0,
      local_radius: 14.0,
    },
    clearances_m: {
      lamp_tree_min: 2.5,
      pole_lamp_min: 2.5,
      pole_tree_min: 2.5,
      tree_tree_min: 4.8,
      lamp_lamp_min: 10.0,
      busstop_junction_min: 35.0,
      busstop_busstop_min: 160.0,
      entrance_public_clear: 4.2,
      entrance_res_clear: 3.0,
    },
    utility_pole_spec: {
      id: 'fu.utility_pole',
      zh: '10kV水泥电线杆与横担悬垂线',
      h_m: 10.0,
      spacing_m: 32.0,
      setback_from_kerb_m: 1.15,
      underground_archetypes: ['EXP', 'ART4', 'ART2'],
      overhead_zones: ['OLD', 'VIL', 'FARM', 'IND'],
      overhead_archetypes: ['LOC', 'COL1', 'ART1'],
      tris: { hi: 180, lo: 24 },
      source: 'GB 50061-2010 / 城市电力规划规范 GB/T 50293 (主干入地、老城/支路/村道沿人行道外缘单侧架空)',
    },
    area_tree_species: {
      N0_OLD: 've.fatong',
      ART: 've.guohuai',
      COL: 've.baila',
      LOC: 've.nvzhen_tree',
      P5_P6_RES: 've.baila',
      DEFAULT: 've.guohuai',
    },
  };

  // 1) 区划空间索引
  const areaHash = makeSpatialHash(800), parcelHash = makeSpatialHash(400), zoneHash = makeSpatialHash(400);
  const landmarks24 = [], signalsPlan = [], blockBoundarySegs = [];
  const compilePoly = (geom, props) => {
    const rings = [];
    if (geom?.type === 'Polygon') { const r = geom.coordinates[0].map(toW); if (r.length >= 3) rings.push(r); }
    else if (geom?.type === 'MultiPolygon') {
      for (const poly of geom.coordinates) { const r = poly[0].map(toW); if (r.length >= 3) rings.push(r); }
    }
    if (!rings.length) return null;
    let x0 = 1e9, z0 = 1e9, x1 = -1e9, z1 = -1e9;
    for (const r of rings) for (const [x, z] of r) { if (x < x0) x0 = x; if (z < z0) z0 = z; if (x > x1) x1 = x; if (z > z1) z1 = z; }
    return { ...props, rings, bb: [x0, z0, x1, z1] };
  };
  for (const f of plan.features || []) {
    const p = f.properties || {};
    if (p.layer === 'area') { const it = compilePoly(f.geometry, { id: p.id }); if (it) areaHash.addBox(it.bb, it); }
    else if (p.layer === 'parcel') { const it = compilePoly(f.geometry, { lu: p.lu }); if (it) parcelHash.addBox(it.bb, it); }
    else if (p.layer === 'zone' || p.layer === 'block') {
      const it = compilePoly(f.geometry, { lu: p.lu || 'OPEN', layer: p.layer });
      if (it) {
        zoneHash.addBox(it.bb, it);
        if (p.layer === 'block' && (p.lu === 'RES' || p.lu === 'CIV')) {
          for (const r of it.rings) blockBoundarySegs.push({ lu: p.lu, ring: r });
        }
      }
    } else if (p.layer === 'node') signalsPlan.push(toW(f.geometry.coordinates));
    else if (p.layer === 'landmark') {
      const g = f.geometry;
      const c = g.type === 'Point' ? g.coordinates : (g.type === 'Polygon' ? g.coordinates[0][0] : g.coordinates[0][0][0]);
      const [wx, wz] = toW(c);
      landmarks24.push({ x: wx, z: wz, r: 28, name: p.name || p.id });
    }
  }
  const areaAt = (x, z) => {
    for (const it of areaHash.queryBox(x, z)) {
      if (x >= it.bb[0] && x <= it.bb[2] && z >= it.bb[1] && z <= it.bb[3] && it.rings.some(r => pointInRing(x, z, r))) return it.id;
    }
    return 'OUT';
  };
  const zoneAt = (x, z) => {
    for (const it of parcelHash.queryBox(x, z)) {
      if (x >= it.bb[0] && x <= it.bb[2] && z >= it.bb[1] && z <= it.bb[3] && it.rings.some(r => pointInRing(x, z, r))) return it.lu;
    }
    for (const it of zoneHash.queryBox(x, z)) {
      if (x >= it.bb[0] && x <= it.bb[2] && z >= it.bb[1] && z <= it.bb[3] && it.rings.some(r => pointInRing(x, z, r))) return it.lu;
    }
    return 'RES';
  };

  // 2) 全量路网车道掩膜 + 立交展宽禁区（优先以真实渲染的 roads.json 为准，按真实半宽不设 11.5 m 上限，杜绝人民南路/中银南路宽路物件落进车道）
  const SKIP_ROAD_CLASSES = new Set(['footway', 'path', 'steps', 'cycleway', 'track', 'service']);
  const FOOT_CLASSES = new Set(['footway', 'path', 'steps', 'cycleway', 'track']);
  const roadSegHash = makeSpatialHash(64);
  const n0SegHash = makeSpatialHash(64);
  const rampHash = makeSpatialHash(80);
  const juncHash = makeSpatialHash(80);
  const icPolyHash = makeSpatialHash(200);
  const topoDeg = new Map();
  const allRoads = [];
  const junctions = [];
  let maxRoadHw = 16;

  const registerRoadGeometry = (r, idxForPlacement, isN0 = false) => {
    if (!Array.isArray(r.p) || r.p.length < 2) return 0;
    const w = Number(r.w || 10);
    const hw = FOOT_CLASSES.has(r.c) ? Math.max(1.2, w * 0.5) : Math.max(2.5, w * 0.5);
    if (hw > maxRoadHw) maxRoadHw = hw;
    const boxPad = Math.max(16, hw + 2);
    const isLink = /_link$/.test(r.c || '');
    const rad = isLink ? 28 : Math.max(14, Math.min(40, w * 1.5));
    for (let i = 0; i + 1 < r.p.length; i++) {
      const [ax, az] = r.p[i], [bx, bz] = r.p[i + 1];
      const bb = [Math.min(ax, bx) - boxPad, Math.min(az, bz) - boxPad, Math.max(ax, bx) + boxPad, Math.max(az, bz) + boxPad];
      const rec = [ax, az, bx, bz, hw, idxForPlacement];
      roadSegHash.addBox(bb, rec);
      if (isN0) n0SegHash.addBox(bb, rec);
      if (isLink) {
        rampHash.addBox([Math.min(ax, bx) - 20, Math.min(az, bz) - 20, Math.max(ax, bx) + 20, Math.max(az, bz) + 20], [ax, az, bx, bz]);
      }
    }
    if (isLink) {
      for (const pt of [r.p[0], r.p[r.p.length - 1]]) {
        const it = { x: pt[0], z: pt[1], r: 28, signal: false };
        junctions.push(it);
        juncHash.addBox([pt[0] - 28, pt[1] - 28, pt[0] + 28, pt[1] + 28], it);
      }
    }
    for (const pt of r.p) {
      const k = Math.round(pt[0] / 4) + ',' + Math.round(pt[1] / 4);
      let cur = topoDeg.get(k);
      if (!cur) { cur = { c: 0, x: pt[0], z: pt[1], maxR: rad }; topoDeg.set(k, cur); }
      cur.c++;
      if (rad > cur.maxR) cur.maxR = rad;
    }
    return hw;
  };

  let n0Added = 0;
  for (const r of roadsN0 || []) {
    if (!Array.isArray(r.p) || r.p.length < 2) continue;
    const idx = allRoads.length;
    const hw = registerRoadGeometry(r, idx, true);
    allRoads.push({ ...r, hw, idx, isN0: true });
    n0Added++;
  }
  const nearN0Road = (x, z, extraPad = 4) => {
    for (const s of n0SegHash.queryBox(x, z, Math.max(15, maxRoadHw) + extraPad)) {
      const lim = s[4] + extraPad;
      if (segDistSq(x, z, s[0], s[1], s[2], s[3]) < lim * lim) return true;
    }
    return false;
  };
  for (const r of atlas.roads || []) {
    if (!Array.isArray(r.p) || r.p.length < 2) continue;
    const mid = r.p[Math.floor(r.p.length * 0.5)];
    const p0 = r.p[0], p1 = r.p[r.p.length - 1];
    const allNearN0 = nearN0Road(p0[0], p0[1], 6) && nearN0Road(mid[0], mid[1], 6) && nearN0Road(p1[0], p1[1], 6);
    if (allNearN0) {
      registerRoadGeometry(r, -2, false);
    } else {
      const idx = allRoads.length;
      const hw = registerRoadGeometry(r, idx, false);
      allRoads.push({ ...r, hw, idx, fromAtlas: true });
    }
  }
  for (const f of icGeo.features || []) {
    const ly = f.properties?.layer;
    if (f.geometry?.type === 'Polygon' && (ly === 'ic' || ly === 'keepout')) {
      const r = f.geometry.coordinates[0].map(toW);
      let x0 = 1e9, z0 = 1e9, x1 = -1e9, z1 = -1e9;
      for (const [x, z] of r) { if (x < x0) x0 = x; if (z < z0) z0 = z; if (x > x1) x1 = x; if (z > z1) z1 = z; }
      const pad = ly === 'ic' ? SPECS.junction_flare_radii_m.interchange_poly_pad : 3.0;
      icPolyHash.addBox([x0 - pad, z0 - pad, x1 + pad, z1 + pad], { ring: r, bb: [x0 - pad, z0 - pad, x1 + pad, z1 + pad], pad });
    } else if (f.geometry?.type === 'LineString' && ['ramp', 'deck', 'approach'].includes(ly)) {
      const pts = f.geometry.coordinates.map(toW);
      const hw = ly === 'deck' ? 8.5 : 5.5;
      for (let i = 0; i + 1 < pts.length; i++) {
        const [ax, az] = pts[i], [bx, bz] = pts[i + 1];
        roadSegHash.addBox([Math.min(ax, bx) - 14, Math.min(az, bz) - 14, Math.max(ax, bx) + 14, Math.max(az, bz) + 14], [ax, az, bx, bz, hw, -1]);
        if (ly === 'ramp') {
          rampHash.addBox([Math.min(ax, bx) - 20, Math.min(az, bz) - 20, Math.max(ax, bx) + 20, Math.max(az, bz) + 20], [ax, az, bx, bz]);
        }
      }
    }
  }
  for (const e of topoDeg.values()) {
    if (e.c >= 3) {
      const r = Math.max(16, e.maxR);
      const it = { x: e.x, z: e.z, r, signal: e.maxR >= 22 };
      junctions.push(it);
      juncHash.addBox([e.x - r, e.z - r, e.x + r, e.z + r], it);
    }
  }
  for (const [sx, sz] of signalsPlan) {
    const it = { x: sx, z: sz, r: 26, signal: true };
    junctions.push(it);
    juncHash.addBox([sx - 26, sz - 26, sx + 26, sz + 26], it);
  }

  // 查询局部并排同轴路段的最宽有效半宽，确保宽路路缘偏移不退回小宽度
  const localEffHw = (x, z, baseHw) => {
    let eff = baseHw;
    for (const s of roadSegHash.queryBox(x, z, 6)) {
      if (s[4] > eff && segDistSq(x, z, s[0], s[1], s[2], s[3]) < 16) eff = s[4];
    }
    return eff;
  };

  const hitsCarriageway = (x, z, extraPad = 0.35) => {
    for (const s of roadSegHash.queryBox(x, z, Math.max(15, maxRoadHw) + extraPad + 1)) {
      const lim = s[4] + extraPad;
      if (segDistSq(x, z, s[0], s[1], s[2], s[3]) < lim * lim) return true;
    }
    return false;
  };
  const hitsInterchangeOrJunction = (x, z, extraR = 0) => {
    for (const poly of icPolyHash.queryBox(x, z, extraR)) {
      if (x < poly.bb[0] - extraR || x > poly.bb[2] + extraR || z < poly.bb[1] - extraR || z > poly.bb[3] + extraR) continue;
      if (pointInRing(x, z, poly.ring)) return true;
      const p2 = (poly.pad + extraR) ** 2;
      for (let i = 0; i < poly.ring.length; i++) {
        const a = poly.ring[i], b = poly.ring[(i + 1) % poly.ring.length];
        if (segDistSq(x, z, a[0], a[1], b[0], b[1]) < p2) return true;
      }
    }
    const rLim2 = (SPECS.junction_flare_radii_m.ramp_corridor_pad + extraR) ** 2;
    for (const s of rampHash.queryBox(x, z, 20 + extraR)) {
      if (segDistSq(x, z, s[0], s[1], s[2], s[3]) < rLim2) return true;
    }
    for (const j of juncHash.queryBox(x, z, extraR)) {
      const rr = j.r + extraR;
      if ((x - j.x) ** 2 + (z - j.z) ** 2 < rr * rr) return true;
    }
    return false;
  };

  // (C) 全城 56,055 栋建筑轮廓 + (D) 临路主入口净空
  const bldgHash = makeSpatialHash(64), entHash = makeSpatialHash(64);
  const regBuilding = (rawPts, entEdge, entKind) => {
    const pts = cleanRing(rawPts);
    if (!pts) return;
    let x0 = 1e9, z0 = 1e9, x1 = -1e9, z1 = -1e9;
    for (const [x, z] of pts) { if (x < x0) x0 = x; if (z < z0) z0 = z; if (x > x1) x1 = x; if (z > z1) z1 = z; }
    bldgHash.addBox([x0 - 3, z0 - 3, x1 + 3, z1 + 3], { pts, bb: [x0, z0, x1, z1] });
    if (entEdge >= 0 && entEdge < pts.length) {
      const a = pts[entEdge], b = pts[(entEdge + 1) % pts.length];
      const mxp = (a[0] + b[0]) * 0.5, mzp = (a[1] + b[1]) * 0.5;
      const ex = b[0] - a[0], ez = b[1] - a[1], L = Math.hypot(ex, ez) || 1;
      const clearR = (entKind === 'retail' || entKind === 'main' || entKind === 'emergency') ? 4.2 : 3.0;
      const nx = ez / L, nz = -ex / L;
      for (const [px, pz] of [[mxp, mzp], [mxp + nx * 2.2, mzp + nz * 2.2], [mxp - nx * 2.2, mzp - nz * 2.2]]) {
        entHash.addBox([px - clearR, pz - clearR, px + clearR, pz + clearR], { x: px, z: pz, r: clearR });
      }
    }
  };
  bldgsN0.forEach((b, idx) => regBuilding(b.p, n0Sem[idx]?.entrances?.[0]?.edge ?? -1, n0Sem[idx]?.entrances?.[0]?.kind ?? 'residential'));
  outerBldgs.forEach((b, idx) => regBuilding(b.p, outerSem[idx]?.edge ?? -1, (outerSem[idx]?.use === 'retail' || outerSem[idx]?.use === 'civic') ? 'retail' : 'residential'));

  const hitsBuilding = (x, z, buf = 1.25) => {
    const b2 = buf * buf;
    for (const b of bldgHash.queryBox(x, z, buf)) {
      if (x < b.bb[0] - buf || x > b.bb[2] + buf || z < b.bb[1] - buf || z > b.bb[3] + buf) continue;
      if (pointInRing(x, z, b.pts)) return true;
      for (let i = 0; i < b.pts.length; i++) {
        const p1 = b.pts[i], p2 = b.pts[(i + 1) % b.pts.length];
        if (segDistSq(x, z, p1[0], p1[1], p2[0], p2[1]) < b2) return true;
      }
    }
    return false;
  };
  const blocksEntrance = (x, z) => {
    for (const e of entHash.queryBox(x, z, 0)) {
      if ((x - e.x) ** 2 + (z - e.z) ** 2 < e.r * e.r) return true;
    }
    return false;
  };

  // (E) 地标、盐湖、机场、水体保护区
  const CORE_PROTECT = [
    [3240.8, -2653.8, 64], [2976.6, -3139.5, 95], [-546.5, -1291.0, 62],
    [643.6, -1437.9, 40], [-1222.9, -9386.6, 110], [4145.9, -11347.4, 170],
    [0, 0, 35], ...landmarks24.map(l => [l.x, l.z, l.r]),
  ];
  const BAD_ZONES = new Set(['WATER', 'SALT', 'AIR']);
  const hitProtRaw = (x, z) => {
    if (areaAt(x, z) === 'L0' || BAD_ZONES.has(zoneAt(x, z))) return true;
    for (const [cx, cz, r] of CORE_PROTECT) {
      if ((x - cx) ** 2 + (z - cz) ** 2 < (r + 0.25) * (r + 0.25)) return true;
    }
    return false;
  };
  const hitsProtectedZone = (x, z) => (
    hitProtRaw(x, z) || hitProtRaw(x + 0.25, z) || hitProtRaw(x - 0.25, z) || hitProtRaw(x, z + 0.25) || hitProtRaw(x, z - 0.25)
  );

  const powerHash = makeSpatialHash(250);
  for (const e of osmPoi.elements || []) {
    if (!e.tags?.power) continue;
    const lat = e.lat ?? e.center?.lat, lon = e.lon ?? e.center?.lon;
    if (!isNum(lat) || !isNum(lon)) continue;
    const [wx, wz] = toW([lon, lat]);
    powerHash.addPoint(wx, wz, { x: wx, z: wz });
  }

  const isPointLegal = (x, z, { isSignal = false, treeBuf = false } = {}) => {
    if (hitsCarriageway(x, z, SPECS.carriageway_margin_m + 0.05)) return false;
    if (!isSignal && hitsInterchangeOrJunction(x, z, 0.25)) return false;
    if (hitsBuilding(x, z, (treeBuf ? SPECS.tree_building_buffer_m : SPECS.building_buffer_m) + 0.05)) return false;
    if (blocksEntrance(x, z)) return false;
    if (hitsProtectedZone(x, z)) return false;
    return true;
  };

  // 预计算道路原型与沿线桩号坐标系
  const pickArchetype = (r) => {
    const c = r.c || 'unclassified';
    if (/motorway/.test(c)) return 'EXP';
    if (c === 'pedestrian' || c === 'living_street') return 'PED';
    if (c === 'trunk') return Number(r.w || 10) >= 14 ? 'ART4' : 'ART2';
    if (c === 'primary') return Number(r.w || 10) >= 12 ? 'ART2' : 'ART1';
    if (c === 'secondary') return Number(r.w || 10) >= 12 ? 'COL2' : 'COL1';
    return 'LOC';
  };

  const preparedRoads = [];
  const byArchetypeStats = {};
  for (const r of allRoads) {
    if (/_link$/.test(r.c || '') || SKIP_ROAD_CLASSES.has(r.c)) continue;
    const archKey = pickArchetype(r);
    const pts = resamplePolyline(r.p, 2);
    if (pts.length < 2) continue;
    const F = polyFrame2D(pts);
    if (!byArchetypeStats[archKey]) byArchetypeStats[archKey] = { count: 0, km: 0 };
    byArchetypeStats[archKey].count++;
    byArchetypeStats[archKey].km += F.len / 1000;
    if (F.len < 24) continue;
    const arch = kit.archetypes[archKey] || kit.archetypes.LOC;
    const midPt = F.at(F.len * 0.5);
    const midLu = zoneAt(midPt[0], midPt[1]);
    const nearPower = powerHash.hasNearPoint(midPt[0], midPt[1], 180);
    preparedRoads.push({ r, archKey, arch, F, midLu, nearPower });
  }

  // 全局空间哈希表
  const signalHash = makeSpatialHash(64);
  const busHash = makeSpatialHash(120);
  const gantryHash = makeSpatialHash(260);
  const gantryColHash = makeSpatialHash(64);
  const lampHash = makeSpatialHash(64);
  const poleHash = makeSpatialHash(64);
  const treeHash = makeSpatialHash(64);
  const hedgeHash = makeSpatialHash(64);
  const railHash = makeSpatialHash(64);
  const bollardHash = makeSpatialHash(64);
  const vehBayHash = makeSpatialHash(120);

  const namedRoadHash = makeSpatialHash(320);
  for (const { r, F } of preparedRoads) {
    const rn = r.n && String(r.n).trim();
    if (!rn) continue;
    for (let s = 20; s <= F.len - 20; s += 120) {
      const [rx, rz] = F.at(s);
      namedRoadHash.addPoint(rx, rz, { x: rx, z: rz, name: rn });
    }
  }
  const findCrossStreet = (x, z, selfName) => {
    let best = null, bestD2 = 1e9;
    for (const c of namedRoadHash.queryBox(x, z, 480)) {
      if (!c.name || c.name === selfName) continue;
      const d2 = (c.x - x) ** 2 + (c.z - z) ** 2;
      if (d2 < bestD2) { bestD2 = d2; best = c.name; }
    }
    return best || '前方交叉口';
  };

  const items = {
    signals: [], bus_stops: [], gantries: [], lamps: [], utility_poles: [],
    trees: [], hedges: [], rails_ped: [], bollards: [], bins: [], fences_xiaoqu: [],
    bus_bays: [], taxi_stands: [],
  };
  const busStopMeta = [];
  const byAreaCounts = {};
  const bumpArea = (x, z, cat) => {
    const a = areaAt(x, z);
    if (!byAreaCounts[a]) byAreaCounts[a] = {};
    byAreaCounts[a][cat] = (byAreaCounts[a][cat] || 0) + 1;
  };

  // =========================================================================
  // Pass 1：全局排布信号灯与公交站亭
  // =========================================================================
  for (const j of junctions) {
    if (!j.signal) continue;
    let bestSeg = null, bestD2 = 1e9;
    for (const s of roadSegHash.queryBox(j.x, j.z, 24)) {
      const d2 = segDistSq(j.x, j.z, s[0], s[1], s[2], s[3]);
      if (d2 < bestD2) { bestD2 = d2; bestSeg = s; }
    }
    if (!bestSeg) continue;
    const dx = bestSeg[2] - bestSeg[0], dz = bestSeg[3] - bestSeg[1], L = Math.hypot(dx, dz) || 1;
    const tx = dx / L, tz = dz / L, rx = -tz, rz = tx;
    const off = bestSeg[4] + 1.0;
    const sx = j.x + tx * 8.0 + rx * off, sz = j.z + tz * 8.0 + rz * off;
    if (!isPointLegal(sx, sz, { isSignal: true }) || signalHash.hasNearPoint(sx, sz, 14)) continue;
    const obj = { x: Number(sx.toFixed(2)), z: Number(sz.toFixed(2)), yaw: Number(Math.atan2(-rz, rx).toFixed(3)), kind: 'fu.signal_cantilever' };
    items.signals.push(obj);
    signalHash.addPoint(sx, sz, obj);
    bumpArea(sx, sz, 'signals');
  }

  const stationOwnedByN0 = (r, x, z) => !!r.fromAtlas && nearN0Road(x, z, 6);

  for (const { r, archKey, F } of preparedRoads) {
    if (!['ART4', 'ART2', 'ART1', 'COL2'].includes(archKey) || F.len < 120) continue;
    for (let s = 180; s <= F.len - 180; s += 450) {
      for (const sd of [1, -1]) {
        const [x, z, tx, tz] = F.at(s);
        if (stationOwnedByN0(r, x, z)) continue;
        const effHw = localEffHw(x, z, r.hw);
        const rx = -tz * sd, rz = tx * sd;
        const stopOff = archKey === 'COL2' ? effHw + 1.95 : effHw + 2.10;
        const bx = x + rx * stopOff, bz = z + rz * stopOff;
        if (hitsInterchangeOrJunction(bx, bz, 12) || !isPointLegal(bx, bz)) continue;
        if (busHash.hasNearPoint(bx, bz, SPECS.clearances_m.busstop_busstop_min)) continue;
        const obj = { x: Number(bx.toFixed(2)), z: Number(bz.toFixed(2)), yaw: Number(Math.atan2(rx, rz).toFixed(3)), kind: 'fu.bus_stop', road: r.n || '' };
        items.bus_stops.push(obj);
        busHash.addPoint(bx, bz, obj);
        busStopMeta.push({ x: bx, z: bz, roadX: x, roadZ: z, tx, tz, rx, rz, sd, effHw, road: r.n || '' });
        bumpArea(bx, bz, 'bus_stops');
        break;
      }
    }
  }

  // =========================================================================
  // Pass 1b：全局排布主干道跨路指示门架（仅限 ART4/ART2/ART1，双柱脚严格避让车道/立交/建筑/保护区）
  // =========================================================================
  for (const { r, archKey, F } of preparedRoads) {
    if (!['ART4', 'ART2', 'ART1'].includes(archKey) || F.len < 240) continue;
    for (let s = 120; s <= F.len - 120; s += 260) {
      const [x, z, tx, tz] = F.at(s);
      if (stationOwnedByN0(r, x, z)) continue;
      if (hitsInterchangeOrJunction(x, z, 32) || hitsProtectedZone(x, z)) continue;
      if (gantryHash.hasNearPoint(x, z, 260) || signalHash.hasNearPoint(x, z, 24) || busHash.hasNearPoint(x, z, 24)) continue;
      const effHw = localEffHw(x, z, r.hw);
      const rx = -tz, rz = tx;
      const off = effHw + 1.25;
      const ax = x + rx * off, az = z + rz * off;
      const bx = x - rx * off, bz = z - rz * off;
      if (!isPointLegal(ax, az) || !isPointLegal(bx, bz)) continue;
      if (signalHash.hasNearPoint(ax, az, 12) || signalHash.hasNearPoint(bx, bz, 12)) continue;
      if (busHash.hasNearPoint(ax, az, 12) || busHash.hasNearPoint(bx, bz, 12)) continue;
      const roadName = (r.n && String(r.n).trim()) || '市区主干道';
      const crossName = findCrossStreet(x, z, roadName);
      const obj = {
        x: Number(x.toFixed(2)),
        z: Number(z.toFixed(2)),
        ax: Number(ax.toFixed(2)),
        az: Number(az.toFixed(2)),
        bx: Number(bx.toFixed(2)),
        bz: Number(bz.toFixed(2)),
        yaw: Number(Math.atan2(tx, tz).toFixed(3)),
        span: Number((2 * off).toFixed(2)),
        road: roadName,
        cross: crossName,
      };
      items.gantries.push(obj);
      gantryHash.addPoint(x, z, obj);
      gantryColHash.addPoint(ax, az, obj);
      gantryColHash.addPoint(bx, bz, obj);
      bumpArea(x, z, 'gantries');
    }
  }

  // =========================================================================
  // Pass 2：全局排布路灯
  // =========================================================================
  for (const { r, archKey, arch, F } of preparedRoads) {
    const lampSp = arch.lamp_s || 28;
    const lampKind = archKey === 'EXP' ? 'fu.lamp_double' : (archKey === 'PED' ? 'fu.lamp_garden' : 'fu.lamp_cobra');
    const lampH = arch.lamp_h || 10;
    const sides = archKey === 'LOC' ? [1] : [1, -1];
    for (const sd of sides) {
      const phase = (arch.lamp_layout === '双侧交错' && sd < 0) ? lampSp * 0.5 : 0;
      for (let s = 18 + phase; s <= F.len - 18; s += lampSp) {
        const [x, z, tx, tz] = F.at(s);
        if (stationOwnedByN0(r, x, z)) continue;
        const effHw = localEffHw(x, z, r.hw);
        const rx = -tz * sd, rz = tx * sd;
        const lx = x + rx * (effHw + 0.55), lz = z + rz * (effHw + 0.55);
        if (!isPointLegal(lx, lz)) continue;
        if (lampHash.hasNearPoint(lx, lz, SPECS.clearances_m.lamp_lamp_min)) continue;
        if (signalHash.hasNearPoint(lx, lz, 6) || busHash.hasNearPoint(lx, lz, 8) || gantryColHash.hasNearPoint(lx, lz, 4.0)) continue;
        const obj = { x: Number(lx.toFixed(2)), z: Number(lz.toFixed(2)), yaw: Number(Math.atan2(-rz, rx).toFixed(3)), kind: lampKind, h: lampH };
        items.lamps.push(obj);
        lampHash.addPoint(lx, lz, obj);
        bumpArea(lx, lz, 'lamps');
      }
    }
  }

  // =========================================================================
  // Pass 3：全局排布电线杆（主干入地，老城/支路/村道单侧架空，避开路灯 >= 2.5 m）
  // =========================================================================
  let poleRunSeq = 0;
  for (const { r, archKey, F, midLu, nearPower } of preparedRoads) {
    if (!SPECS.utility_pole_spec.overhead_archetypes.includes(archKey)) continue;
    if (!(SPECS.utility_pole_spec.overhead_zones.includes(midLu) || archKey === 'LOC' || nearPower)) continue;
    const runId = ++poleRunSeq;
    let runIdx = 0;
    const sd = -1;
    for (let s = 22; s <= F.len - 22; s += SPECS.utility_pole_spec.spacing_m) {
      const [x, z, tx, tz] = F.at(s);
      if (stationOwnedByN0(r, x, z)) continue;
      const effHw = localEffHw(x, z, r.hw);
      const rx = -tz * sd, rz = tx * sd;
      const px = x + rx * (effHw + SPECS.utility_pole_spec.setback_from_kerb_m), pz = z + rz * (effHw + SPECS.utility_pole_spec.setback_from_kerb_m);
      if (!isPointLegal(px, pz)) continue;
      if (lampHash.hasNearPoint(px, pz, SPECS.clearances_m.pole_lamp_min)) continue;
      if (signalHash.hasNearPoint(px, pz, 4) || busHash.hasNearPoint(px, pz, 6) || gantryColHash.hasNearPoint(px, pz, 4.0)) continue;
      if (poleHash.hasNearPoint(px, pz, 14)) continue;
      const obj = { x: Number(px.toFixed(2)), z: Number(pz.toFixed(2)), yaw: Number(Math.atan2(tx, tz).toFixed(3)), run: runId, seq: runIdx++ };
      items.utility_poles.push(obj);
      poleHash.addPoint(px, pz, obj);
      bumpArea(px, pz, 'utility_poles');
    }
  }

  // =========================================================================
  // Pass 4：全局排布行道树/树池（与全城全部路灯/电杆保持 >= 2.5 m 净距）与绿篱（三点全检）
  // =========================================================================
  for (const { r, archKey, arch, F } of preparedRoads) {
    const sides = archKey === 'LOC' ? [1] : [1, -1];
    const treeSp = arch.tree_s || 0;
    if (treeSp > 0) {
      for (const sd of sides) {
        for (let s = 18 + treeSp * 0.5; s <= F.len - 18; s += treeSp) {
          const [x, z, tx, tz] = F.at(s);
          if (stationOwnedByN0(r, x, z)) continue;
          const effHw = localEffHw(x, z, r.hw);
          const rx = -tz * sd, rz = tx * sd;
          const vx = x + rx * (effHw + 0.90), vz = z + rz * (effHw + 0.90);
          if (hitsCarriageway(vx, vz, 0.85)) continue;
          if (!isPointLegal(vx, vz, { treeBuf: true })) continue;
          if (lampHash.hasNearPoint(vx, vz, SPECS.clearances_m.lamp_tree_min)) continue;
          if (poleHash.hasNearPoint(vx, vz, SPECS.clearances_m.pole_tree_min)) continue;
          if (signalHash.hasNearPoint(vx, vz, 5) || busHash.hasNearPoint(vx, vz, 14) || gantryColHash.hasNearPoint(vx, vz, 4.0)) continue;
          if (treeHash.hasNearPoint(vx, vz, SPECS.clearances_m.tree_tree_min)) continue;

          const ar = areaAt(vx, vz);
          const lu = zoneAt(vx, vz);
          let species = 've.guohuai';
          if (ar === 'N0' && lu === 'OLD') species = 've.fatong';
          else if (archKey.startsWith('COL')) species = 've.baila';
          else if (archKey === 'LOC') species = 've.nvzhen_tree';

          const obj = { x: Number(vx.toFixed(2)), z: Number(vz.toFixed(2)), species, pit: 'xs.tree_pit' };
          items.trees.push(obj);
          treeHash.addPoint(vx, vz, obj);
          bumpArea(vx, vz, 'trees');
        }
      }
    }

    if (arch.hedge && archKey === 'EXP' && F.len >= 40) {
      for (const sd of [1, -1]) {
        for (let s = 26; s + 6 <= F.len - 26; s += 16) {
          const [x0_, z0_, tx0, tz0] = F.at(s), [x1_, z1_, tx1, tz1] = F.at(s + 4);
          if (stationOwnedByN0(r, x0_, z0_)) continue;
          const effHw = localEffHw(x0_, z0_, r.hw);
          const hOff = effHw + 0.60;
          const ax = x0_ + (-tz0 * sd) * hOff, az = z0_ + (tx0 * sd) * hOff;
          const bx = x1_ + (-tz1 * sd) * hOff, bz = z1_ + (tx1 * sd) * hOff;
          const mxp = (ax + bx) * 0.5, mzp = (az + bz) * 0.5;
          if (!isPointLegal(ax, az) || !isPointLegal(bx, bz) || !isPointLegal(mxp, mzp)) continue;
          if (busHash.hasNearPoint(mxp, mzp, 7)) continue;
          items.hedges.push({ ax: Number(ax.toFixed(2)), az: Number(az.toFixed(2)), bx: Number(bx.toFixed(2)), bz: Number(bz.toFixed(2)), kind: 've.hedge' });
          hedgeHash.addPoint(mxp, mzp, { x: mxp, z: mzp });
          bumpArea(mxp, mzp, 'hedges');
        }
      }
    }
  }

  // =========================================================================
  // Pass 5：全局排布人行道护栏、防撞柱、垃圾桶与小区/公建围墙（三点全检）
  // =========================================================================
  for (const { r, archKey, F } of preparedRoads) {
    if (!['ART4', 'ART2', 'ART1', 'COL2'].includes(archKey)) continue;
    for (const sd of [1, -1]) {
      for (let s = 20; s + 2 <= F.len - 20; s += 2) {
        const rel = (s - 20) % 32;
        if (rel < 20) {
          const [x0_, z0_, tx0, tz0] = F.at(s), [x1_, z1_, tx1, tz1] = F.at(s + 2);
          if (stationOwnedByN0(r, x0_, z0_)) continue;
          const effHw = localEffHw(x0_, z0_, r.hw);
          const railOff = effHw + 0.42;
          const ax = x0_ + (-tz0 * sd) * railOff, az = z0_ + (tx0 * sd) * railOff;
          const bx = x1_ + (-tz1 * sd) * railOff, bz = z1_ + (tx1 * sd) * railOff;
          const mxp = (ax + bx) * 0.5, mzp = (az + bz) * 0.5;
          if (Math.hypot(bx - ax, bz - az) > 3.2) continue;
          if (!isPointLegal(ax, az) || !isPointLegal(bx, bz) || !isPointLegal(mxp, mzp)) continue;
          if (busHash.hasNearPoint(mxp, mzp, 12)) continue;
          items.rails_ped.push({ ax: Number(ax.toFixed(2)), az: Number(az.toFixed(2)), bx: Number(bx.toFixed(2)), bz: Number(bz.toFixed(2)) });
          railHash.addPoint(mxp, mzp, { x: mxp, z: mzp });
          bumpArea(mxp, mzp, 'rails_ped');
        } else if (rel === 20 || rel === 30) {
          const [x0_, z0_, tx0, tz0] = F.at(s);
          if (stationOwnedByN0(r, x0_, z0_)) continue;
          const effHw = localEffHw(x0_, z0_, r.hw);
          const bolOff = effHw + 0.60;
          const bx = x0_ + (-tz0 * sd) * bolOff, bz = z0_ + (tx0 * sd) * bolOff;
          if (!isPointLegal(bx, bz)) continue;
          items.bollards.push({ x: Number(bx.toFixed(2)), z: Number(bz.toFixed(2)) });
          bollardHash.addPoint(bx, bz, { x: bx, z: bz });
          bumpArea(bx, bz, 'bollards');
        }
      }
      for (let s = 35; s <= F.len - 35; s += 120) {
        const [x0_, z0_, tx0, tz0] = F.at(s);
        if (stationOwnedByN0(r, x0_, z0_)) continue;
        const effHw = localEffHw(x0_, z0_, r.hw);
        const gx = x0_ + (-tz0 * sd) * (effHw + 1.25), gz = z0_ + (tx0 * sd) * (effHw + 1.25);
        if (!isPointLegal(gx, gz)) continue;
        if (lampHash.hasNearPoint(gx, gz, 1.8) || treeHash.hasNearPoint(gx, gz, 1.8) || poleHash.hasNearPoint(gx, gz, 1.8)) continue;
        items.bins.push({ x: Number(gx.toFixed(2)), z: Number(gz.toFixed(2)), yaw: Number(Math.atan2(tx0, tz0).toFixed(3)) });
        bumpArea(gx, gz, 'bins');
      }
    }
  }

  for (const blk of blockBoundarySegs) {
    const ring = blk.ring;
    for (let i = 0; i < ring.length; i++) {
      const a = ring[i], b = ring[(i + 1) % ring.length];
      const L = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (L < 9) continue;
      const bays = Math.floor(L / 3);
      for (let k = 0; k < bays; k++) {
        const t0 = k / bays, t1 = (k + 1) / bays;
        const ax = a[0] + (b[0] - a[0]) * t0, az = a[1] + (b[1] - a[1]) * t0;
        const bx = a[0] + (b[0] - a[0]) * t1, bz = a[1] + (b[1] - a[1]) * t1;
        const mxp = (ax + bx) * 0.5, mzp = (az + bz) * 0.5;
        let minRoadD2 = 1e9;
        for (const s of roadSegHash.queryBox(mxp, mzp, Math.max(18, maxRoadHw + 6))) {
          const d2 = segDistSq(mxp, mzp, s[0], s[1], s[2], s[3]);
          if (d2 < minRoadD2) minRoadD2 = d2;
        }
        const md = Math.sqrt(minRoadD2);
        if (md < 4.5 || md > 20) continue;
        if (!isPointLegal(ax, az) || !isPointLegal(bx, bz) || !isPointLegal(mxp, mzp)) continue;
        items.fences_xiaoqu.push({ ax: Number(ax.toFixed(2)), az: Number(az.toFixed(2)), bx: Number(bx.toFixed(2)), bz: Number(bz.toFixed(2)), lu: blk.lu });
        bumpArea(mxp, mzp, 'fences_xiaoqu');
      }
    }
  }

  // =========================================================================
  // Pass 5b：基于真实公交站点与路缘泊位解算全城公交停靠区与出租车临停区（位于外侧机动车道贴边，严禁压占人行道/树池/站亭）
  // =========================================================================
  const HUB_CENTERS = [
    [0, 0], [305, -60], [643.6, -1437.9], [-546.5, -1291.0],
    [2976.6, -3139.5], [3240.8, -2653.8], [-1222.9, -9386.6], [4145.9, -11347.4],
  ];
  const hubScore = (x, z) => {
    let best = 1e9;
    for (const [hx, hz] of HUB_CENTERS) {
      const d = Math.hypot(x - hx, z - hz);
      if (d < best) best = d;
    }
    return best;
  };
  const pointNonCarriageClear = (px, pz) => {
    if (hitsInterchangeOrJunction(px, pz, 20)) return false;
    if (hitsBuilding(px, pz, 1.5)) return false;
    if (blocksEntrance(px, pz)) return false;
    if (hitsProtectedZone(px, pz)) return false;
    return true;
  };
  const bayClear = (vx, vz, tx, tz, halfLen, latOff, checkBusDist) => {
    const fpx = vx + tx * halfLen, fpz = vz + tz * halfLen;
    const rpx = vx - tx * halfLen, rpz = vz - tz * halfLen;
    if (!hitsCarriageway(vx, vz, -0.05)) return false;
    if (!pointNonCarriageClear(vx, vz) || !pointNonCarriageClear(fpx, fpz) || !pointNonCarriageClear(rpx, rpz)) return false;
    if (signalHash.hasNearPoint(vx, vz, 12) || gantryColHash.hasNearPoint(vx, vz, 6.0)) return false;
    if (lampHash.hasNearPoint(vx, vz, 1.5) || treeHash.hasNearPoint(vx, vz, 2.2) || poleHash.hasNearPoint(vx, vz, 1.8)) return false;
    if (checkBusDist > 0 && busHash.hasNearPoint(vx, vz, checkBusDist)) return false;
    if (vehBayHash.hasNearPoint(vx, vz, latOff)) return false;
    return true;
  };

  for (const bs of busStopMeta) {
    if (bs.effHw < 4.5) continue;
    let placed = null;
    for (const dS of [0, 4.0, -4.0]) {
      const vx = bs.roadX + bs.tx * dS + bs.rx * (bs.effHw - 1.65);
      const vz = bs.roadZ + bs.tz * dS + bs.rz * (bs.effHw - 1.65);
      if (!bayClear(vx, vz, bs.tx, bs.tz, 4.8, 35, 0)) continue;
      placed = {
        x: Number(vx.toFixed(2)),
        z: Number(vz.toFixed(2)),
        yaw: Number(Math.atan2(-bs.tx * bs.sd, -bs.tz * bs.sd).toFixed(3)),
        road: bs.road || '市区公交站',
        enterable: 0,
      };
      break;
    }
    if (placed) {
      items.bus_bays.push(placed);
      vehBayHash.addPoint(placed.x, placed.z, placed);
      bumpArea(placed.x, placed.z, 'bus_bays');
    }
  }
  const busEnterRank = items.bus_bays.map((b, idx) => ({ idx, s: hubScore(b.x, b.z) })).sort((a, b) => a.s - b.s);
  for (const r of busEnterRank.slice(0, 24)) items.bus_bays[r.idx].enterable = 1;

  for (const { r, archKey, F } of preparedRoads) {
    if (!['ART4', 'ART2', 'ART1', 'COL2', 'COL1'].includes(archKey) || F.len < 120) continue;
    for (let s = 88; s <= F.len - 88; s += 220) {
      let picked = null;
      for (const sd of [1, -1]) {
        const [x, z, tx, tz] = F.at(s);
        if (stationOwnedByN0(r, x, z)) continue;
        const effHw = localEffHw(x, z, r.hw);
        if (effHw < 4.0) continue;
        const rx = -tz * sd, rz = tx * sd;
        const vx = x + rx * (effHw - 1.15), vz = z + rz * (effHw - 1.15);
        if (!bayClear(vx, vz, tx, tz, 2.3, 180, 20)) continue;
        picked = {
          x: Number(vx.toFixed(2)),
          z: Number(vz.toFixed(2)),
          yaw: Number(Math.atan2(-tx * sd, -tz * sd).toFixed(3)),
          road: r.n || '市区道路',
          enterable: 0,
        };
        break;
      }
      if (picked) {
        items.taxi_stands.push(picked);
        vehBayHash.addPoint(picked.x, picked.z, picked);
        bumpArea(picked.x, picked.z, 'taxi_stands');
      }
    }
  }
  const taxiEnterRank = items.taxi_stands.map((t, idx) => ({ idx, s: hubScore(t.x, t.z) })).sort((a, b) => a.s - b.s);
  for (const r of taxiEnterRank.slice(0, 30)) items.taxi_stands[r.idx].enterable = 1;

  // 按 500 m 切片写入本地缓存清单
  const cells = {};
  const putCell = (cat, obj, x, z) => {
    const ck = Math.floor(x / 500) + ',' + Math.floor(z / 500);
    if (!cells[ck]) cells[ck] = {};
    if (!cells[ck][cat]) cells[ck][cat] = [];
    cells[ck][cat].push(obj);
  };
  for (const [cat, arr] of Object.entries(items)) {
    for (const o of arr) {
      const px = o.x !== undefined ? o.x : (o.ax + o.bx) * 0.5;
      const pz = o.z !== undefined ? o.z : (o.az + o.bz) * 0.5;
      putCell(cat, o, px, pz);
    }
  }

  fs.mkdirSync(CITY_SRC, { recursive: true });
  const fullOutPath = path.join(CITY_SRC, 'city_master_plan_full.json');
  fs.writeFileSync(fullOutPath, JSON.stringify({
    schema: 'yanhu-city-master-plan-full/1',
    generated_at_cst: '2026-12-10 CST',
    cell_m: 500,
    totals: Object.fromEntries(Object.entries(items).map(([k, v]) => [k, v.length])),
    cells,
  }), 'utf8');

  fs.writeFileSync(path.join(ROOT, 'tools', 'city', 'city_master_plan_specs.json'), JSON.stringify(SPECS, null, 2), 'utf8');

  const report = {
    schema: 'yanhu-city-master-plan-report/1',
    generated_at_cst: '2026-12-10 CST',
    network: {
      atlas_roads: (atlas.roads || []).length,
      n0_supplemental_roads: n0Added,
      total_planned_roads: allRoads.length,
      total_planned_km: Number(Object.values(byArchetypeStats).reduce((a, b) => a + b.km, 0).toFixed(2)),
      by_archetype: Object.fromEntries(Object.entries(byArchetypeStats).map(([k, v]) => [k, { count: v.count, km: Number(v.km.toFixed(2)) }])),
    },
    grid_cells_500m: Object.keys(cells).length,
    totals: Object.fromEntries(Object.entries(items).map(([k, v]) => [k, v.length])),
    by_area: byAreaCounts,
  };
  fs.writeFileSync(path.join(ROOT, 'tools', 'city', 'city_master_plan_report.json'), JSON.stringify(report, null, 2), 'utf8');

  console.log('=== 全城空间总规划生成完成 ===');
  console.log('规划总里程:', report.network.total_planned_km, 'km | 500m 网格数:', report.grid_cells_500m);
  console.log('各类物件总数:', report.totals);
}

main();
