#!/usr/bin/env node
// tools/city/audit_city_master.mjs — 全城总规划 7 项几何冲突独立审计脚本
// 独立复算全城机动车道、立交与大路口展宽、56,055 栋建筑轮廓、临路主入口净空、地标与盐湖机场保护区、
// 以及灯-树、电杆-灯/树最小净距；任一指标非 0 立即返回非零退出码。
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

function makeHash(cellSize) {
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
    hasNear(x, z, minR) {
      const cr = Math.ceil(minR / cellSize);
      const gx0 = Math.floor(x / cellSize), gz0 = Math.floor(z / cellSize);
      const r2 = minR * minR;
      for (let gx = gx0 - cr; gx <= gx0 + cr; gx++) for (let gz = gz0 - cr; gz <= gz0 + cr; gz++) {
        const arr = map.get(gx + ',' + gz);
        if (!arr) continue;
        for (const it of arr) {
          if ((it.x - x) ** 2 + (it.z - z) ** 2 < r2) return true;
        }
      }
      return false;
    },
  };
}

function main() {
  const rules = readJson(path.join(ROOT, 'data', 'plan', 'rules.json'));
  const plan = readJson(path.join(ROOT, 'data', 'plan', 'plan.geojson'));
  const icGeo = readJson(path.join(ROOT, 'data', 'plan', 'interchanges.geojson'));
  const specs = readJson(path.join(ROOT, 'tools', 'city', 'city_master_plan_specs.json'));
  const atlas = readJson(path.join(ROOT, 'app', 'public', 'data', 'city_atlas.json'));
  const roadsN0 = clampN0PairWidths(readJson(path.join(ROOT, 'app', 'public', 'data', 'roads.json')));
  const bldgsN0 = readJson(path.join(ROOT, 'app', 'public', 'data', 'buildings.json')).b || [];
  const n0Sem = readJson(path.join(ROOT, 'tools', 'city', 'n0_building_semantics_v1.json')).items || [];

  const outerBldgsPath = path.join(CITY_SRC, 'buildings_city.json');
  const outerSemPath = path.join(CITY_SRC, 'city_outer_semantics_v1.json');
  const masterPath = path.join(CITY_SRC, 'city_master_plan_full.json');

  if (!fs.existsSync(masterPath)) throw new Error(`missing master plan: ${masterPath}`);
  const master = readJson(masterPath);
  const outerBldgs = fs.existsSync(outerBldgsPath) ? readJson(outerBldgsPath) : [];
  const outerSem = fs.existsSync(outerSemPath) ? (readJson(outerSemPath).items || []) : [];

  const [lon0, lat0] = rules.frame.origin_wgs84;
  const { mx, my } = rules.frame;
  const toW = ([lon, lat]) => [(lon - lon0) * mx, -(lat - lat0) * my];

  // 1) 重建区划与地标保护区
  const areaHash = makeHash(800), parcelHash = makeHash(400), zoneHash = makeHash(400);
  const landmarks24 = [], signalsPlan = [];
  const compilePoly = (geom, props) => {
    const rings = [];
    if (geom?.type === 'Polygon') rings.push(geom.coordinates[0].map(toW));
    else if (geom?.type === 'MultiPolygon') for (const p of geom.coordinates) rings.push(p[0].map(toW));
    if (!rings.length) return null;
    let x0 = 1e9, z0 = 1e9, x1 = -1e9, z1 = -1e9;
    for (const r of rings) for (const [x, z] of r) { if (x < x0) x0 = x; if (z < z0) z0 = z; if (x > x1) x1 = x; if (z > z1) z1 = z; }
    return { ...props, rings, bb: [x0, z0, x1, z1] };
  };
  for (const f of plan.features || []) {
    const p = f.properties || {};
    if (p.layer === 'area') { const it = compilePoly(f.geometry, { id: p.id }); if (it) areaHash.addBox(it.bb, it); }
    else if (p.layer === 'parcel') { const it = compilePoly(f.geometry, { lu: p.lu }); if (it) parcelHash.addBox(it.bb, it); }
    else if (p.layer === 'zone' || p.layer === 'block') { const it = compilePoly(f.geometry, { lu: p.lu }); if (it) zoneHash.addBox(it.bb, it); }
    else if (p.layer === 'node') signalsPlan.push(toW(f.geometry.coordinates));
    else if (p.layer === 'landmark') {
      const g = f.geometry;
      const c = g.type === 'Point' ? g.coordinates : (g.type === 'Polygon' ? g.coordinates[0][0] : g.coordinates[0][0][0]);
      const [wx, wz] = toW(c);
      landmarks24.push([wx, wz, 28]);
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

  // 2) 重建道路、立交与建筑禁区（按真实道路半宽，不设 11.5 m 人为上限）
  const FOOT_CLASSES = new Set(['footway', 'path', 'steps', 'cycleway', 'track']);
  const roadHash = makeHash(64);
  const icPolyHash = makeHash(200);
  const rampHash = makeHash(80);
  const juncHash = makeHash(80);
  const topoDeg = new Map();
  let maxRoadHw = 16;

  const regRoad = (r) => {
    if (!Array.isArray(r.p) || r.p.length < 2) return;
    const w = Number(r.w || 10);
    const hw = FOOT_CLASSES.has(r.c) ? Math.max(1.2, w * 0.5) : Math.max(2.5, w * 0.5);
    if (hw > maxRoadHw) maxRoadHw = hw;
    const bPad = Math.max(14, hw + 2);
    const isLink = /_link$/.test(r.c || '');
    const rad = isLink ? 28 : Math.max(14, Math.min(40, w * 1.5));
    for (let i = 0; i + 1 < r.p.length; i++) {
      const [ax, az] = r.p[i], [bx, bz] = r.p[i + 1];
      roadHash.addBox([Math.min(ax, bx) - bPad, Math.min(az, bz) - bPad, Math.max(ax, bx) + bPad, Math.max(az, bz) + bPad], [ax, az, bx, bz, hw]);
      if (isLink) rampHash.addBox([Math.min(ax, bx) - 20, Math.min(az, bz) - 20, Math.max(ax, bx) + 20, Math.max(az, bz) + 20], [ax, az, bx, bz]);
    }
    if (isLink) {
      for (const pt of [r.p[0], r.p[r.p.length - 1]]) {
        juncHash.addBox([pt[0] - 28, pt[1] - 28, pt[0] + 28, pt[1] + 28], { x: pt[0], z: pt[1], r: 28 });
      }
    }
    for (const pt of r.p) {
      const k = Math.round(pt[0] / 4) + ',' + Math.round(pt[1] / 4);
      const cur = topoDeg.get(k) || { c: 0, x: pt[0], z: pt[1], maxR: rad };
      cur.c++; if (rad > cur.maxR) cur.maxR = rad;
      topoDeg.set(k, cur);
    }
  };
  for (const r of atlas.roads || []) regRoad(r);
  for (const r of roadsN0 || []) regRoad(r);
  for (const f of icGeo.features || []) {
    const ly = f.properties?.layer;
    if (['ramp', 'deck', 'approach'].includes(ly) && f.geometry?.type === 'LineString') {
      const pts = f.geometry.coordinates.map(toW);
      const hw = ly === 'deck' ? 8.5 : 5.5;
      for (let i = 0; i + 1 < pts.length; i++) {
        const [ax, az] = pts[i], [bx, bz] = pts[i + 1];
        roadHash.addBox([Math.min(ax, bx) - 14, Math.min(az, bz) - 14, Math.max(ax, bx) + 14, Math.max(az, bz) + 14], [ax, az, bx, bz, hw]);
        if (ly === 'ramp') rampHash.addBox([Math.min(ax, bx) - 20, Math.min(az, bz) - 20, Math.max(ax, bx) + 20, Math.max(az, bz) + 20], [ax, az, bx, bz]);
      }
    } else if (f.geometry?.type === 'Polygon' && (ly === 'ic' || ly === 'keepout')) {
      const r = f.geometry.coordinates[0].map(toW);
      let x0 = 1e9, z0 = 1e9, x1 = -1e9, z1 = -1e9;
      for (const [x, z] of r) { if (x < x0) x0 = x; if (z < z0) z0 = z; if (x > x1) x1 = x; if (z > z1) z1 = z; }
      const pad = ly === 'ic' ? specs.junction_flare_radii_m.interchange_poly_pad : 3.0;
      icPolyHash.addBox([x0 - pad, z0 - pad, x1 + pad, z1 + pad], { ring: r, bb: [x0 - pad, z0 - pad, x1 + pad, z1 + pad], pad });
    }
  }
  for (const e of topoDeg.values()) if (e.c >= 3) {
    const r = Math.max(16, e.maxR);
    juncHash.addBox([e.x - r, e.z - r, e.x + r, e.z + r], { x: e.x, z: e.z, r });
  }
  for (const [sx, sz] of signalsPlan) juncHash.addBox([sx - 26, sz - 26, sx + 26, sz + 26], { x: sx, z: sz, r: 26 });

  const bldgHash = makeHash(64), entHash = makeHash(64);
  const regB = (rawPts, entEdge, entKind) => {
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
  bldgsN0.forEach((b, idx) => regB(b.p, n0Sem[idx]?.entrances?.[0]?.edge ?? -1, n0Sem[idx]?.entrances?.[0]?.kind ?? 'residential'));
  outerBldgs.forEach((b, idx) => regB(b.p, outerSem[idx]?.edge ?? -1, (outerSem[idx]?.use === 'retail' || outerSem[idx]?.use === 'civic') ? 'retail' : 'residential'));

  const CORE_PROTECT = [[3240.8, -2653.8, 64], [2976.6, -3139.5, 95], [-546.5, -1291.0, 62], [643.6, -1437.9, 40], [-1222.9, -9386.6, 110], [4145.9, -11347.4, 170], [0, 0, 35], ...landmarks24];
  const BAD_ZONES = new Set(['WATER', 'SALT', 'AIR']);

  // 3) 收集全部规划物件点，同时索引灯/杆/树以审计相互净距
  const lampHash = makeHash(64), poleHash = makeHash(64), treeHash = makeHash(64);
  const allLamps = [], allPoles = [], allTrees = [];
  const checkPoints = [];

  for (const cell of Object.values(master.cells || {})) {
    for (const [cat, arr] of Object.entries(cell)) {
      for (const o of arr) {
        if (cat === 'gantries') {
          checkPoints.push({ cat, x: o.ax, z: o.az });
          checkPoints.push({ cat, x: o.bx, z: o.bz });
          checkPoints.push({ cat: 'gantry_span', x: o.x, z: o.z });
        } else if (o.x !== undefined) {
          checkPoints.push({ cat, x: o.x, z: o.z });
          if (cat === 'lamps') { allLamps.push(o); lampHash.addPoint(o.x, o.z, o); }
          if (cat === 'utility_poles') { allPoles.push(o); poleHash.addPoint(o.x, o.z, o); }
          if (cat === 'trees') { allTrees.push(o); treeHash.addPoint(o.x, o.z, o); }
        } else {
          checkPoints.push({ cat, x: o.ax, z: o.az });
          checkPoints.push({ cat, x: o.bx, z: o.bz });
          checkPoints.push({ cat, x: (o.ax + o.bx) * 0.5, z: (o.az + o.bz) * 0.5 });
        }
      }
    }
  }

  const violations = {
    on_carriageway_violations: 0,
    off_carriageway_vehicle_violations: 0,
    in_interchange_flare_violations: 0,
    inside_building_violations: 0,
    blocking_entrance_violations: 0,
    in_landmark_or_protected_violations: 0,
    lamp_tree_collision_violations: 0,
    pole_lamp_or_tree_collision_violations: 0,
  };
  const samples = [];

  for (const pt of checkPoints) {
    const { cat, x, z } = pt;
    if (cat === 'bus_bays' || cat === 'taxi_stands') {
      let onRoad = false;
      for (const s of roadHash.queryBox(x, z, Math.max(15, maxRoadHw + 1))) {
        if (segDistSq(x, z, s[0], s[1], s[2], s[3]) < s[4] * s[4]) { onRoad = true; break; }
      }
      if (!onRoad) {
        violations.off_carriageway_vehicle_violations++;
        if (samples.length < 10) samples.push({ type: 'off_road_veh', cat, x, z });
      }
    } else if (cat !== 'gantry_span') {
      for (const s of roadHash.queryBox(x, z, Math.max(15, maxRoadHw + 1))) {
        const lim = s[4] + 0.25;
        if (segDistSq(x, z, s[0], s[1], s[2], s[3]) < lim * lim) {
          violations.on_carriageway_violations++;
          if (samples.length < 10) samples.push({ type: 'carriageway', cat, x, z });
          break;
        }
      }
    }
    if (cat !== 'signals') {
      let hitIc = false;
      for (const poly of icPolyHash.queryBox(x, z)) {
        if (x < poly.bb[0] || x > poly.bb[2] || z < poly.bb[1] || z > poly.bb[3]) continue;
        if (pointInRing(x, z, poly.ring)) { hitIc = true; break; }
        const p2 = poly.pad * poly.pad;
        for (let i = 0; i < poly.ring.length; i++) {
          const a = poly.ring[i], b = poly.ring[(i + 1) % poly.ring.length];
          if (segDistSq(x, z, a[0], a[1], b[0], b[1]) < p2) { hitIc = true; break; }
        }
        if (hitIc) break;
      }
      if (!hitIc) {
        const r2 = specs.junction_flare_radii_m.ramp_corridor_pad ** 2;
        for (const s of rampHash.queryBox(x, z, 20)) if (segDistSq(x, z, s[0], s[1], s[2], s[3]) < r2) { hitIc = true; break; }
      }
      if (!hitIc) {
        for (const j of juncHash.queryBox(x, z)) if ((x - j.x) ** 2 + (z - j.z) ** 2 < j.r * j.r) { hitIc = true; break; }
      }
      if (hitIc) {
        violations.in_interchange_flare_violations++;
        if (samples.length < 10) samples.push({ type: 'ic_flare', cat, x, z });
      }
    }

    let hitB = false;
    for (const b of bldgHash.queryBox(x, z, 1.2)) {
      if (x < b.bb[0] - 1.2 || x > b.bb[2] + 1.2 || z < b.bb[1] - 1.2 || z > b.bb[3] + 1.2) continue;
      if (pointInRing(x, z, b.pts)) { hitB = true; break; }
      for (let i = 0; i < b.pts.length; i++) {
        const p1 = b.pts[i], p2 = b.pts[(i + 1) % b.pts.length];
        if (segDistSq(x, z, p1[0], p1[1], p2[0], p2[1]) < 1.44) { hitB = true; break; }
      }
      if (hitB) break;
    }
    if (hitB) {
      violations.inside_building_violations++;
      if (samples.length < 10) samples.push({ type: 'building', cat, x, z });
    }

    for (const e of entHash.queryBox(x, z, 0)) {
      if ((x - e.x) ** 2 + (z - e.z) ** 2 < (e.r - 0.05) ** 2) {
        violations.blocking_entrance_violations++;
        if (samples.length < 10) samples.push({ type: 'entrance', cat, x, z });
        break;
      }
    }

    let hitProt = areaAt(x, z) === 'L0' || BAD_ZONES.has(zoneAt(x, z));
    if (!hitProt) {
      for (const [cx, cz, r] of CORE_PROTECT) if ((x - cx) ** 2 + (z - cz) ** 2 < r * r) { hitProt = true; break; }
    }
    if (hitProt) {
      violations.in_landmark_or_protected_violations++;
      if (samples.length < 10) samples.push({ type: 'protected', cat, x, z });
    }
  }

  for (const t of allTrees) {
    if (lampHash.hasNear(t.x, t.z, 2.0)) violations.lamp_tree_collision_violations++;
    if (poleHash.hasNear(t.x, t.z, 2.0)) violations.pole_lamp_or_tree_collision_violations++;
  }
  for (const p of allPoles) {
    if (lampHash.hasNear(p.x, p.z, 2.0)) violations.pole_lamp_or_tree_collision_violations++;
  }

  console.log('=== 全城总规划 7 项几何冲突审计 ===');
  console.log(`校验点位总数: ${checkPoints.length} | 路灯: ${allLamps.length} | 电线杆: ${allPoles.length} | 行道树: ${allTrees.length}`);
  console.log(JSON.stringify(violations, null, 2));
  const totalBad = Object.values(violations).reduce((a, b) => a + b, 0);
  if (totalBad > 0) {
    console.error('AUDIT FAILED, sample violations:', samples);
    process.exit(1);
  }
  console.log('AUDIT PASSED: ALL 7 SPATIAL CONFLICT CHECKS == 0');
}

main();
