#!/usr/bin/env node
// tools/city/export_runtime_plan.mjs — 第三步前置：将第一步 N0 建筑语义与第二步 7 项 0 冲突总规划
// 导出为浏览器端 500 m 按格流式加载的紧凑整数数组数据包（app/public/data/master_plan_pack.json & n0_bldg_tags.json）
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { clampN0PairWidths } from './road_pair_clamp.mjs';

const FOOTWAY_CLASSES = new Set(['footway', 'path', 'steps']);

function pointToSegDistSq(px, pz, ax, az, bx, bz) {
  const dx = bx - ax;
  const dz = bz - az;
  const lenSq = dx * dx + dz * dz;
  if (lenSq <= 1e-9) return (px - ax) * (px - ax) + (pz - az) * (pz - az);
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (pz - az) * dz) / lenSq));
  const qx = ax + dx * t;
  const qz = az + dz * t;
  return (px - qx) * (px - qx) + (pz - qz) * (pz - qz);
}

function pointInPoly(px, pz, poly) {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const xi = poly[i][0], zi = poly[i][1];
    const xj = poly[j][0], zj = poly[j][1];
    if (((zi > pz) !== (zj > pz)) && (px < ((xj - xi) * (pz - zi)) / (zj - zi) + xi)) {
      inside = !inside;
    }
  }
  return inside;
}

/** 计算压占 N0 车行道（非纯人行道）的建筑索引列表，跳过钟楼核心区与 zl13 地标。 */
function computeRoadHideIndices(n0Bldgs, n0Roads) {
  const clamped = clampN0PairWidths(n0Roads);
  const roads = [];
  for (const r of clamped) {
    if (!r || FOOTWAY_CLASSES.has(r.c) || !Array.isArray(r.p) || r.p.length < 2) continue;
    const w = r.pw != null ? Math.min(r.pw, r.w ?? r.pw) : (r.w || 6);
    const hw = Math.max(1.8, w * 0.5);
    const thresh = hw - 0.35;
    if (thresh <= 0) continue;
    const segs = [];
    const samples = [];
    let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
    for (let i = 0; i < r.p.length; i++) {
      const [px, pz] = r.p[i];
      if (px < minX) minX = px;
      if (px > maxX) maxX = px;
      if (pz < minZ) minZ = pz;
      if (pz > maxZ) maxZ = pz;
      if (i + 1 < r.p.length) {
        const [qx, qz] = r.p[i + 1];
        segs.push([px, pz, qx, qz]);
        const segLen = Math.hypot(qx - px, qz - pz);
        const steps = Math.max(1, Math.ceil(segLen / 4));
        for (let s = 0; s < steps; s++) {
          const t = s / steps;
          samples.push([px + (qx - px) * t, pz + (qz - pz) * t]);
        }
      } else {
        samples.push([px, pz]);
      }
    }
    roads.push({
      threshSq: thresh * thresh,
      minX: minX - thresh,
      maxX: maxX + thresh,
      minZ: minZ - thresh,
      maxZ: maxZ + thresh,
      segs,
      samples,
    });
  }

  const hideIdx = [];
  for (let bi = 0; bi < n0Bldgs.length; bi++) {
    const b = n0Bldgs[bi];
    if (!b || !Array.isArray(b.p) || b.p.length < 3) continue;
    if (b.f === 'zl13') continue;
    let sx = 0, sz = 0;
    let bMinX = Infinity, bMaxX = -Infinity, bMinZ = Infinity, bMaxZ = -Infinity;
    const pts = [];
    for (let i = 0; i < b.p.length; i++) {
      const [vx, vz] = b.p[i];
      const [nx, nz] = b.p[(i + 1) % b.p.length];
      sx += vx;
      sz += vz;
      if (vx < bMinX) bMinX = vx;
      if (vx > bMaxX) bMaxX = vx;
      if (vz < bMinZ) bMinZ = vz;
      if (vz > bMaxZ) bMaxZ = vz;
      pts.push([vx, vz], [(vx + nx) * 0.5, (vz + nz) * 0.5]);
    }
    const cx = sx / b.p.length;
    const cz = sz / b.p.length;
    if (Math.hypot(cx, cz) < 65) continue;
    pts.push([cx, cz]);

    let hits = false;
    for (let ri = 0; ri < roads.length && !hits; ri++) {
      const rd = roads[ri];
      if (bMaxX < rd.minX || bMinX > rd.maxX || bMaxZ < rd.minZ || bMinZ > rd.maxZ) continue;
      for (let pi = 0; pi < pts.length && !hits; pi++) {
        const [px, pz] = pts[pi];
        for (let si = 0; si < rd.segs.length; si++) {
          const [ax, az, bx, bz] = rd.segs[si];
          if (pointToSegDistSq(px, pz, ax, az, bx, bz) < rd.threshSq) {
            hits = true;
            break;
          }
        }
      }
      if (!hits) {
        for (let si = 0; si < rd.samples.length; si++) {
          const [rx, rz] = rd.samples[si];
          if (rx < bMinX || rx > bMaxX || rz < bMinZ || rz > bMaxZ) continue;
          if (pointInPoly(rx, rz, b.p)) {
            hits = true;
            break;
          }
        }
      }
    }
    if (hits) hideIdx.push(bi);
  }
  return hideIdx;
}

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..', '..');
const USERPROFILE = process.env.USERPROFILE || process.env.HOME || '';
const CITY_SRC = path.join(USERPROFILE, 'city-src');

const readJson = (p) => JSON.parse(fs.readFileSync(p, 'utf8'));
const q10 = (v) => Math.round(v * 10);
const q100 = (v) => Math.round(v * 100);

const SPECIES = ['ve.guohuai', 've.fatong', 've.baila', 've.nvzhen_tree'];
const USE_MAP = {
  residential: 0,
  mixed_use_residential: 1,
  retail: 2,
  office: 3,
  school: 4,
  clinic_or_hospital: 5,
  civic: 6,
  industrial: 7,
  warehouse_or_public: 0,
  unknown: 0,
};
const CLUTTER_MAP = { none: 0, low: 1, mid: 2, high: 3 };

function main() {
  const masterPath = path.join(CITY_SRC, 'city_master_plan_full.json');
  const n0SemPath = path.join(ROOT, 'tools', 'city', 'n0_building_semantics_v1.json');
  const n0BldgsPath = path.join(ROOT, 'app', 'public', 'data', 'buildings.json');

  const master = readJson(masterPath);
  const n0Sem = readJson(n0SemPath).items || [];
  const n0Bldgs = readJson(n0BldgsPath).b || [];

  const packCells = {};
  const counts = { cells: 0, s: 0, bs: 0, g: 0, lg: 0, vb: 0, vt: 0, p: 0, b: 0, f: 0, h: 0, t: 0, thinnedTrees: 0 };
  const roadNames = [];
  const roadNameMap = new Map();
  const roadNameIdx = (raw) => {
    const name = raw ? String(raw).trim() : '';
    if (!roadNameMap.has(name)) {
      roadNameMap.set(name, roadNames.length);
      roadNames.push(name);
    }
    return roadNameMap.get(name);
  };
  roadNameIdx('');

  const buildPack = (treeKeepStep = 1) => {
    for (const k of Object.keys(packCells)) delete packCells[k];
    for (const k of Object.keys(counts)) counts[k] = 0;

    for (const [ck, c] of Object.entries(master.cells || {})) {
      const out = {};
      if (c.signals?.length) {
        out.s = [];
        for (const o of c.signals) out.s.push(q10(o.x), q10(o.z), q100(o.yaw || 0));
        counts.s += c.signals.length;
      }
      if (c.bus_stops?.length) {
        out.bs = [];
        for (const o of c.bus_stops) out.bs.push(q10(o.x), q10(o.z), q100(o.yaw || 0));
        counts.bs += c.bus_stops.length;
      }
      if (c.gantries?.length) {
        out.g = [];
        for (const o of c.gantries) {
          out.g.push(q10(o.x), q10(o.z), q100(o.yaw || 0), q10(o.span || 16), roadNameIdx(o.road), roadNameIdx(o.cross));
        }
        counts.g += c.gantries.length;
      }
      if (c.lamps?.length) {
        const lg = [];
        for (const o of c.lamps) {
          if (o.kind === 'fu.lamp_garden') lg.push(q10(o.x), q10(o.z), q100(o.yaw || 0));
        }
        if (lg.length) {
          out.lg = lg;
          counts.lg += lg.length / 3;
        }
      }
      if (c.bus_bays?.length) {
        out.vb = [];
        for (const o of c.bus_bays) out.vb.push(q10(o.x), q10(o.z), q100(o.yaw || 0), o.enterable ? 1 : 0, roadNameIdx(o.road));
        counts.vb += c.bus_bays.length;
      }
      if (c.taxi_stands?.length) {
        out.vt = [];
        for (const o of c.taxi_stands) out.vt.push(q10(o.x), q10(o.z), q100(o.yaw || 0), o.enterable ? 1 : 0, roadNameIdx(o.road));
        counts.vt += c.taxi_stands.length;
      }
      if (c.utility_poles?.length) {
        out.p = [];
        for (const o of c.utility_poles) out.p.push(q10(o.x), q10(o.z), q100(o.yaw || 0), o.run || 0);
        counts.p += c.utility_poles.length;
      }
      if (c.bins?.length) {
        out.b = [];
        for (const o of c.bins) out.b.push(q10(o.x), q10(o.z), q100(o.yaw || 0));
        counts.b += c.bins.length;
      }
      if (c.fences_xiaoqu?.length) {
        out.f = [];
        for (const o of c.fences_xiaoqu) out.f.push(q10(o.ax), q10(o.az), q10(o.bx), q10(o.bz));
        counts.f += c.fences_xiaoqu.length;
      }
      if (c.hedges?.length) {
        out.h = [];
        for (const o of c.hedges) out.h.push(q10(o.ax), q10(o.az), q10(o.bx), q10(o.bz));
        counts.h += c.hedges.length;
      }
      if (c.trees?.length) {
        out.t = [];
        // 仅当整体包超标时对远郊/密植段按确定性步长抽稀，城区核心（[-3500..4500, -5500..2000]）与主要干道优先保留
        for (let i = 0; i < c.trees.length; i++) {
          const o = c.trees[i];
          const inCore = o.x >= -3500 && o.x <= 4500 && o.z >= -5500 && o.z <= 2000;
          if (!inCore && treeKeepStep > 1 && (i % treeKeepStep !== 0)) {
            counts.thinnedTrees++;
            continue;
          }
          const sp = Math.max(0, SPECIES.indexOf(o.species));
          out.t.push(q10(o.x), q10(o.z), sp);
        }
        if (!out.t.length) delete out.t;
        else counts.t += out.t.length / 3;
      }
      if (Object.keys(out).length) {
        packCells[ck] = out;
        counts.cells++;
      }
    }
    return JSON.stringify({ v: 2, cell: 500, species: SPECIES, road_names: roadNames, cells: packCells });
  };

  let packJson = buildPack(1);
  if (Buffer.byteLength(packJson, 'utf8') > 4.2 * 1024 * 1024) {
    packJson = buildPack(2);
  }
  if (Buffer.byteLength(packJson, 'utf8') > 4.2 * 1024 * 1024) {
    packJson = buildPack(3);
  }

  const packOut = path.join(ROOT, 'app', 'public', 'data', 'master_plan_pack.json');
  fs.writeFileSync(packOut, packJson, 'utf8');

  // 2) 导出 N0 建筑语义精简装配表（过滤压占车行道建筑，仅钟楼 265 m 以外且非 landmark_lock 建筑）
  const n0RoadsPath = path.join(ROOT, 'app', 'public', 'data', 'roads.json');
  const n0Roads = readJson(n0RoadsPath);
  const roadHideIdx = computeRoadHideIndices(n0Bldgs, n0Roads);
  const roadHideSet = new Set(roadHideIdx);
  if (roadHideIdx.length > 500) {
    throw new Error(`road_hide_idx count (${roadHideIdx.length}) exceeds safety limit 500`);
  }

  const tagItems = [];
  for (let i = 0; i < n0Sem.length; i++) {
    const it = n0Sem[i];
    if (roadHideSet.has(it.source_index)) continue;
    const b = n0Bldgs[it.source_index];
    if (!b || !Array.isArray(b.p) || b.p.length < 3) continue;
    if (it.overrides?.landmark_lock) continue;
    let sx = 0, sz = 0;
    for (const [px, pz] of b.p) { sx += px; sz += pz; }
    const cx = sx / b.p.length, cz = sz / b.p.length;
    if (Math.hypot(cx, cz) <= 265) continue;
    const edge = it.entrances?.[0]?.edge ?? 0;
    const useCode = USE_MAP[it.primary_use] ?? 0;
    const clutterCode = CLUTTER_MAP[it.overrides?.clutter || 'low'] ?? 1;
    const roofCode = it.roof_type === 'pitched' ? 1 : 0;
    tagItems.push(it.source_index, edge, it.floors, useCode, clutterCode, roofCode);
  }
  const tagsOut = path.join(ROOT, 'app', 'public', 'data', 'n0_bldg_tags.json');
  const tagsJson = JSON.stringify({
    v: 1,
    stride: 6,
    cols: ['source_index', 'entrance_edge', 'floors', 'useCode', 'clutterCode', 'roofCode'],
    road_hide_idx: roadHideIdx,
    items: tagItems,
  });
  fs.writeFileSync(tagsOut, tagsJson, 'utf8');

  console.log('=== 运行时紧凑数据包导出完成 ===');
  console.log(`master_plan_pack.json: ${(Buffer.byteLength(packJson, 'utf8') / 1048576).toFixed(2)} MB`, counts);
  console.log(`n0_bldg_tags.json: ${(Buffer.byteLength(tagsJson, 'utf8') / 1024).toFixed(1)} KB, count=${tagItems.length / 6}, road_hide_idx=${roadHideIdx.length}`);
}

main();
