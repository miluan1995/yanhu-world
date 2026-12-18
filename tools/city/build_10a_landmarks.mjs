#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();
const PUB_DATA = path.join(ROOT, 'app/public/data');

const roadsN0 = JSON.parse(fs.readFileSync(path.join(PUB_DATA, 'roads.json'), 'utf8'));
const atlas = JSON.parse(fs.readFileSync(path.join(PUB_DATA, 'city_atlas.json'), 'utf8'));
const blds = JSON.parse(fs.readFileSync(path.join(PUB_DATA, 'buildings.json'), 'utf8')).b;
const slMeta = JSON.parse(fs.readFileSync(path.join(PUB_DATA, 'saltlake/meta.json'), 'utf8'));
const slBlds = JSON.parse(fs.readFileSync(path.join(PUB_DATA, 'saltlake/buildings.json'), 'utf8')).b || [];
const slBuf = fs.readFileSync(path.join(PUB_DATA, 'saltlake', slMeta.terrain.file));
const slTerr = new Float32Array(slBuf.buffer, slBuf.byteOffset, Math.floor(slBuf.byteLength / 4));

const allRoads = [];
for (const r of roadsN0) {
  if (Array.isArray(r?.p) && r.p.length >= 2) {
    allRoads.push({ name: r.name || r.id || 'N0', half: (r.pw || r.w || 8) * 0.5, p: r.p });
  }
}
for (const r of atlas.roads || []) {
  if (Array.isArray(r?.p) && r.p.length >= 2) {
    allRoads.push({ name: r.n || 'outer', half: (r.w || 12) * 0.5, p: r.p });
  }
}

const existingPts = [];
for (const fn of [
  'landmarks_master_placements.json',
  'wave1_hero_placements.json',
  'wave2_hero_placements.json',
  'wave3_hero_placements.json',
  'wave4_hero_placements.json',
  'wave5_hero_placements.json',
  'wave7_landmark_placements.json',
]) {
  try {
    const d = JSON.parse(fs.readFileSync(path.join(PUB_DATA, fn), 'utf8'));
    for (const p of d.placements || d.landmarks || []) {
      if (Number.isFinite(p?.x) && Number.isFinite(p?.z)) existingPts.push([p.x, p.z, p.name || p.arch || fn]);
    }
  } catch {}
}

function sampleSaltlakeY(x, z) {
  const t = slMeta.terrain;
  const ix = Math.floor((x - t.x0) / t.step);
  const iz = Math.floor((z - t.z0) / t.step);
  if (ix < 0 || ix >= t.nx || iz < 0 || iz >= t.nz) return null;
  return slTerr[iz * t.nx + ix];
}

function normalizeAngle(a) {
  return Math.atan2(Math.sin(a), Math.cos(a));
}

function nearestRoad(x, z) {
  let bestD = 1e9;
  let bestYaw = 0;
  let bestName = '';
  for (const rd of allRoads) {
    const pts = rd.p;
    for (let i = 0; i + 1 < pts.length; i++) {
      const [ax, az] = pts[i];
      const [bx, bz] = pts[i + 1];
      if (Math.max(ax, bx) + rd.half + 300 < x || Math.min(ax, bx) - rd.half - 300 > x) continue;
      if (Math.max(az, bz) + rd.half + 300 < z || Math.min(az, bz) - rd.half - 300 > z) continue;
      const ex = bx - ax;
      const ez = bz - az;
      const l2 = ex * ex + ez * ez || 1e-9;
      const t = Math.max(0, Math.min(1, ((x - ax) * ex + (z - az) * ez) / l2));
      const px = ax + ex * t;
      const pz = az + ez * t;
      const d = Math.hypot(x - px, z - pz) - rd.half;
      if (d < bestD) {
        bestD = d;
        bestYaw = Math.atan2(px - x, pz - z);
        bestName = rd.name;
      }
    }
  }
  return { dist: bestD, yaw: bestYaw, name: bestName };
}

function footprintSamples(x, z, rot, w, d) {
  const hw = w * 0.5;
  const hd = d * 0.5;
  const c = Math.cos(rot);
  const s = Math.sin(rot);
  return [
    [0, 0],
    [-hw, -hd],
    [hw, -hd],
    [hw, hd],
    [-hw, hd],
    [0, -hd],
    [0, hd],
    [-hw, 0],
    [hw, 0],
  ].map(([lx, lz]) => [x + lx * c + lz * s, z - lx * s + lz * c]);
}

function checkCandidate(x, z, rot, spec) {
  if (Math.hypot(x, z) < 300) return { ok: false, why: 'zhonglou_keepout' };
  if (Math.hypot(x - 643.6, z + 1437.9) < 130) return { ok: false, why: 'nanfeng_keepout' };
  for (const [ex, ez, nm] of existingPts) {
    if (Math.hypot(x - ex, z - ez) < (spec.minLandmarkDist ?? 42)) {
      return { ok: false, why: `near_landmark:${nm}` };
    }
  }
  const pts = footprintSamples(x, z, rot, spec.bbox[0], spec.bbox[2]);
  let minRoadEdge = 1e9;
  let minSlY = 999;
  let maxSlY = -999;
  for (const [px, pz] of pts) {
    const nr = nearestRoad(px, pz);
    if (nr.dist < minRoadEdge) minRoadEdge = nr.dist;
    if (spec.saltlakeDry) {
      const y = sampleSaltlakeY(px, pz);
      if (y === null) return { ok: false, why: 'outside_saltlake_dem' };
      minSlY = Math.min(minSlY, y);
      maxSlY = Math.max(maxSlY, y);
    }
  }
  if (minRoadEdge < (spec.minRoadClear ?? 6.0)) {
    return { ok: false, why: `road_encroach:${minRoadEdge.toFixed(1)}m` };
  }
  if (spec.saltlakeDry && (minSlY < slMeta.water_level + 0.7 || maxSlY - minSlY > 2.4)) {
    return { ok: false, why: `saltlake_water_or_slope:${minSlY.toFixed(2)}..${maxSlY.toFixed(2)}` };
  }
  if (spec.saltlakeDry) {
    const minSlBldClear = spec.minSlBldClear ?? 22.0;
    for (const [px, pz] of pts) {
      for (const b of slBlds) {
        for (const [bx, bz] of b.p || []) {
          if (Math.hypot(px - bx, pz - bz) < minSlBldClear) {
            return { ok: false, why: 'saltlake_building_overlap' };
          }
        }
      }
    }
  }
  return { ok: true, minRoadEdge, minSlY, maxSlY };
}

const SPECS = [
  {
    arch: 'LM10A_01',
    id: 'lm_yudu_park_gate',
    file: 'lm10a/lm_yudu_park_gate_lod0.glb',
    name: '禹都公园主大门',
    zone: 'P5',
    bbox: [29.6, 9.72, 8.0],
    tx: 4870.0,
    tz: -4170.0,
    searchR: 48,
    minLandmarkDist: 65,
  },
  {
    arch: 'LM10A_02',
    id: 'lm_central_hospital',
    file: 'lm10a/lm_central_hospital_lod0.glb',
    name: '运城市中心医院东院主楼',
    zone: 'P5',
    bbox: [38.0, 48.9, 22.4],
    tx: 3568.0,
    tz: -2142.0,
    searchR: 48,
    minLandmarkDist: 70,
    frontNegZ: true,
    keepCircleClear: true,
  },
  {
    arch: 'LM10A_03',
    id: 'lm_yuncheng_school',
    file: 'lm10a/lm_yuncheng_school_lod0.glb',
    name: '运城中学主教学楼',
    zone: 'P5',
    bbox: [42.0, 27.02, 20.6],
    tx: 2791.0,
    tz: -2858.0,
    searchR: 48,
    frontNegZ: true,
    clearPad: 2,
  },
  {
    arch: 'LM10A_03',
    id: 'lm_yuncheng_school',
    file: 'lm10a/lm_yuncheng_school_lod0.glb',
    name: '康杰中学主教学楼',
    zone: 'P8',
    bbox: [42.0, 27.02, 20.6],
    tx: 4010.0,
    tz: -9575.0,
    searchR: 48,
    frontNegZ: true,
    clearPad: 2,
  },
  {
    arch: 'LM10A_04',
    id: 'lm_commercial_mall',
    file: 'lm10a/lm_commercial_mall_lod0.glb',
    name: '吾悦广场商业综合体',
    zone: 'P7',
    bbox: [44.0, 25.78, 26.3],
    tx: -1413.0,
    tz: -6371.0,
    searchR: 48,
    frontNegZ: true,
  },
  {
    arch: 'LM10A_04',
    id: 'lm_commercial_mall',
    file: 'lm10a/lm_commercial_mall_lod0.glb',
    name: '星河新天地购物广场',
    zone: 'P4',
    bbox: [44.0, 25.78, 26.3],
    tx: 100.0,
    tz: -3250.0,
    searchR: 48,
    frontNegZ: true,
  },
  {
    arch: 'LM10A_05',
    id: 'lm_gujie_archway_kit',
    file: 'lm10a/lm_gujie_archway_kit_lod0.glb',
    name: '盬街南广场仿古牌坊门楼',
    zone: 'N0',
    bbox: [20.7, 11.22, 6.2],
    tx: 148.0,
    tz: 520.0,
    fixedRot: 0.0,
    searchR: 24,
    minLandmarkDist: 42,
  },
  {
    arch: 'LM10A_06',
    id: 'lm_saltlake_east_gate',
    file: 'lm10a/lm_saltlake_east_gate_lod0.glb',
    name: '七彩盐湖东侧入口牌楼',
    zone: 'L0',
    bbox: [32.0, 9.37, 12.25],
    tx: 2478.0,
    tz: 2222.0,
    searchR: 48,
    saltlakeDry: true,
    minLandmarkDist: 100,
    minSlBldClear: 22.0,
    frontNegZ: true,
  },
];

const placements = [];
const hideIdxSet = new Set();

const bCentroids = blds.map((b, i) => {
  let sx = 0;
  let sz = 0;
  for (const [px, pz] of b.p) {
    sx += px;
    sz += pz;
  }
  return { i, cx: sx / b.p.length, cz: sz / b.p.length };
});

for (let idx = 0; idx < SPECS.length; idx++) {
  const sp = SPECS[idx];
  const step = 12;
  let best = null;
  for (let r = 0; r <= sp.searchR; r += step) {
    for (let dx = -r; dx <= r; dx += step) {
      for (let dz = -r; dz <= r; dz += step) {
        if (Math.max(Math.abs(dx), Math.abs(dz)) !== r) continue;
        const cx = sp.tx + dx;
        const cz = sp.tz + dz;
        const nr = nearestRoad(cx, cz);
        const baseYaw = normalizeAngle(sp.fixedRot !== undefined ? sp.fixedRot : nr.yaw);
        const rot = sp.frontNegZ ? normalizeAngle(baseYaw + Math.PI) : baseYaw;
        const res = checkCandidate(cx, cz, rot, sp);
        if (!res.ok) continue;
        const shiftD = Math.hypot(dx, dz);
        const score = shiftD - Math.min(res.minRoadEdge, 35) * 0.15;
        if (!best || score < best.score) {
          best = { x: cx, z: cz, rot, baseYaw, nr, res, score };
        }
      }
    }
    if (best) break;
  }
  if (!best) throw new Error(`No clean placement found for ${sp.name}`);

  // Hide N0 generic boxes whose centroid sits inside landmark footprint + 4 m margin
  const hw = sp.bbox[0] * 0.5 + 4;
  const hd = sp.bbox[2] * 0.5 + 4;
  const c = Math.cos(best.rot);
  const s = Math.sin(best.rot);
  for (const bc of bCentroids) {
    const dx = bc.cx - best.x;
    const dz = bc.cz - best.z;
    if (Math.abs(dx) > 60 || Math.abs(dz) > 60) continue;
    const lx = dx * c - dz * s;
    const lz = dx * s + dz * c;
    if (Math.abs(lx) <= hw && Math.abs(lz) <= hd) {
      hideIdxSet.add(bc.i);
    }
  }

  const slotId = `${sp.arch}_${String(idx + 1).padStart(2, '0')}`;
  const clearR = sp.zone === 'N0' ? 0 : Math.ceil(Math.hypot(sp.bbox[0], sp.bbox[2]) * 0.5 + 12);
  const useObb = sp.zone !== 'N0' && !sp.keepCircleClear;
  const clearHx = useObb ? +(sp.bbox[0] * 0.5 + (sp.clearPad ?? 4)).toFixed(1) : undefined;
  const clearHz = useObb ? +(sp.bbox[2] * 0.5 + (sp.clearPad ?? 4)).toFixed(1) : undefined;
  placements.push({
    arch: sp.arch,
    id: sp.id,
    slot_id: slotId,
    file: sp.file,
    name: sp.name,
    zone: sp.zone,
    x: +best.x.toFixed(1),
    y: 0.0,
    z: +best.z.toFixed(1),
    rot: +best.rot.toFixed(4),
    front_yaw: +best.baseYaw.toFixed(4),
    clear_r: clearR,
    ...(useObb ? { clear_hx: clearHx, clear_hz: clearHz } : {}),
    sx: 1.0,
    sy: 1.0,
    sz: 1.0,
    bbox_xyz_m: sp.bbox,
    road_edge_m: +best.res.minRoadEdge.toFixed(1),
    road_ref: best.nr.name,
  });
  existingPts.push([best.x, best.z, sp.name]);
  console.log(
    `  ${slotId} ${sp.name} (${sp.zone}) -> (${best.x.toFixed(1)}, ${best.z.toFixed(1)}) rot=${best.rot.toFixed(3)} frontYaw=${best.baseYaw.toFixed(3)} clearR=${clearR}m roadEdge=${best.res.minRoadEdge.toFixed(1)}m (${best.nr.name})` +
      (sp.saltlakeDry ? ` slY=[${best.res.minSlY.toFixed(2)}, ${best.res.maxSlY.toFixed(2)}]` : ''),
  );
}

const out = {
  version: 'lm10a_landmarks_v1',
  note: 'Sanitized G10A Batch-2 verified Yuncheng landmarks (world metres only, zero lon/lat, zero POI/AOI IDs, road/water/footprint cleared).',
  hide_idx: [...hideIdxSet].sort((a, b) => a - b),
  placements,
};
const outPath = path.join(PUB_DATA, 'lm10a_landmarks_placements.json');
fs.writeFileSync(outPath, JSON.stringify(out, null, 2) + '\n', 'utf8');
console.log(`Wrote ${outPath}: ${placements.length} placements, hide_idx=${out.hide_idx.length}`);
