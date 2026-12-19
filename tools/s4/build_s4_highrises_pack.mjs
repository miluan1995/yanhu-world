#!/usr/bin/env node
// Deterministic sanitized outer-district high-rise placement pack for S4 12-district skyline.
// Enforces 9 spatial constraints (outer P1-P10 only; skips N0 where buildings.json owns footprints):
//   1) N0 core box & saltlake band (z > 1450) exclusion
//   2) SPOTS forecourt plaza clearances (matching app/src/core/spot_registry.js)
//   3) Existing hero/landmark clearances (wave1..7, lm10a, landmarks_master, landmarks)
//   4) S3 campus pack clearances
//   5) Forbidden land-use polygons (WATER, SALT, AIR, PARK, GRN; keeps VIL where real compounds sit)
//   6) city_atlas.json keepouts bounding-box clearances
//   7) Viaduct span (true [x,z] segment-to-OBB) & pier clearances
//   8) Exact 4-edge OBB segment-to-segment vehicular road clearances (>= 4.5 m)
//   9) Inter-tower 2D OBB clearances (>= 10.0 m)
// Strips all lat/lon/PII/URLs/names from app/public/data/s4_highrises_pack.json.
import fs from 'node:fs';
import path from 'node:path';

const REPO = path.resolve(import.meta.dirname, '..', '..');
const PUB = path.join(REPO, 'app', 'public');
const readJson = (rel) => JSON.parse(fs.readFileSync(path.join(PUB, rel), 'utf-8'));

const SRC_10F = process.env.HIGHRISE_10F ||
  'C:/Users/admin/.gemini/antigravity/brain/bcf4a727-fe30-467c-9d8e-16ebc9622560/scratch/audit_drive/g_task10_qa/10F/highrise_floors_120_v2.json';
const AUDIT_OUT = process.env.S4_AUDIT_OUT ||
  'C:/Users/admin/.gemini/antigravity/brain/bcf4a727-fe30-467c-9d8e-16ebc9622560/scratch/s4_placement_audit.json';

const ARCH_MAP = {
  '玻璃幕墙': { arch: 'curtain_tower', w: 26.0, d: 20.0, h: 54.0 },
  '真石漆': { arch: 'stonepaint_slab', w: 28.0, d: 16.0, h: 60.0 },
  '瓷砖': { arch: 'tile_midrise', w: 24.0, d: 15.0, h: 36.0 },
  '红砖': { arch: 'civic_brick', w: 26.0, d: 16.0, h: 27.0 },
};

const N0_BOX = { x0: -819.63, x1: 2461.73, z0: -2297.62, z1: 1694.4 };
const SPOT_CLEARS = [
  { id: 'zhonglou', cx: 0.0, cz: 0.0, r: 380.0 },
  { id: 'nanfeng', cx: 643.6, cz: -1437.9, r: 140.0 },
  { id: 'museum_plaza', cx: 3228.0, cz: -2649.0, r: 78.0 },
  { id: 'wanda_plaza', cx: 2955.0, cz: -3134.0, r: 105.0 },
  { id: 'northstation_plaza', cx: -1219.0, cz: -9369.0, r: 95.0 },
  { id: 'airport_plaza', cx: 4148.0, cz: -11333.0, r: 98.0 },
  { id: 'hospital_w4_02', cx: 3474.0, cz: -2248.0, r: 46.0 },
  { id: 'busterminal_plaza', cx: -1021.0, cz: -3176.0, r: 62.0 },
  { id: 'college_campus', cx: -6167.9, cz: -12155.7, r: 88.0 },
];

const SOFT_ROADS = new Set(['gujie', 'footway', 'path', 'steps', 'pedestrian', 'cycleway', 'track', 'bridleway']);
const HARD_FORBIDDEN_LU = new Set(['WATER', 'SALT', 'AIR']);
const GREEN_FORBIDDEN_LU = new Set(['PARK', 'GRN']);
const FORBIDDEN_LU = new Set([...HARD_FORBIDDEN_LU, ...GREEN_FORBIDDEN_LU]);

const hr = JSON.parse(fs.readFileSync(SRC_10F, 'utf-8'));
const roads = readJson('data/roads.json');
const atlas = readJson('data/city_atlas.json');
const viaducts = readJson('data/viaducts.json');
const campus = readJson('data/s3_campus_pack.json').items || [];

const HERO_FILES = [
  'data/wave1_hero_placements.json',
  'data/wave2_hero_placements.json',
  'data/wave3_hero_placements.json',
  'data/wave4_hero_placements.json',
  'data/wave5_hero_placements.json',
  'data/wave7_landmark_placements.json',
  'data/lm10a_landmarks_placements.json',
  'data/landmarks_master_placements.json',
  'data/landmarks.json',
];

const heroes = [];
for (const rel of HERO_FILES) {
  const data = readJson(rel);
  const arr = Array.isArray(data) ? data : (data.placements || data.items || data.landmarks || []);
  for (const it of arr) {
    const x = it.x ?? it.world_x ?? (it.pos ? it.pos[0] : undefined);
    const z = it.z ?? it.world_z ?? (it.pos ? (it.pos.length >= 3 ? it.pos[2] : it.pos[1]) : undefined);
    if (Number.isFinite(x) && Number.isFinite(z)) {
      heroes.push({ src: path.basename(rel), x, z });
    }
  }
}

// ── Spatial helpers ──────────────────────────────────────────────────────────
function ptSegDist(px, pz, x1, z1, x2, z2) {
  const ex = x2 - x1;
  const ez = z2 - z1;
  const l2 = ex * ex + ez * ez || 1e-9;
  const t = Math.max(0, Math.min(1, ((px - x1) * ex + (pz - z1) * ez) / l2));
  const qx = x1 + ex * t;
  const qz = z1 + ez * t;
  return { d: Math.hypot(px - qx, pz - qz), qx, qz };
}

function cross2(ox, oz, ax, az, bx, bz) {
  return (ax - ox) * (bz - oz) - (az - oz) * (bx - ox);
}

function segDistToSeg(ax, az, bx, bz, cx, cz, dx, dz) {
  const d1 = cross2(cx, cz, dx, dz, ax, az);
  const d2 = cross2(cx, cz, dx, dz, bx, bz);
  const d3 = cross2(ax, az, bx, bz, cx, cz);
  const d4 = cross2(ax, az, bx, bz, dx, dz);
  if (((d1 > 0 && d2 < 0) || (d1 < 0 && d2 > 0)) && ((d3 > 0 && d4 < 0) || (d3 < 0 && d4 > 0))) {
    return 0;
  }
  return Math.min(
    ptSegDist(ax, az, cx, cz, dx, dz).d,
    ptSegDist(bx, bz, cx, cz, dx, dz).d,
    ptSegDist(cx, cz, ax, az, bx, bz).d,
    ptSegDist(dx, dz, ax, az, bx, bz).d,
  );
}

function ptInPoly(x, z, poly) {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, zi] = poly[i];
    const [xj, zj] = poly[j];
    if (((zi > z) !== (zj > z)) && (x < ((xj - xi) * (z - zi)) / ((zj - zi) || 1e-9) + xi)) {
      inside = !inside;
    }
  }
  return inside;
}

function polyMinEdgeDist(x, z, poly) {
  let best = Infinity;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const d = ptSegDist(x, z, poly[j][0], poly[j][1], poly[i][0], poly[i][1]).d;
    if (d < best) best = d;
  }
  return best;
}

function rectDist(x, z, bb) {
  const dx = Math.max(bb[0] - x, 0, x - bb[2]);
  const dz = Math.max(bb[1] - z, 0, z - bb[3]);
  return Math.hypot(dx, dz);
}

function frontVec(yaw) { return [Math.sin(yaw), Math.cos(yaw)]; }
function rightVec(yaw) { return [Math.cos(yaw), -Math.sin(yaw)]; }
function obbCorners(x, z, yaw, hw, hd) {
  const c = Math.cos(yaw);
  const s = Math.sin(yaw);
  return [[-hw, -hd], [hw, -hd], [hw, hd], [-hw, hd]].map(([lx, lz]) => [
    x + lx * c + lz * s,
    z - lx * s + lz * c,
  ]);
}

function obbOverlap(ax, az, ayaw, ahw, ahd, bx, bz, byaw, bhw, bhd, gap = 0) {
  const ahwP = ahw + gap * 0.5;
  const ahdP = ahd + gap * 0.5;
  const bhwP = bhw + gap * 0.5;
  const bhdP = bhd + gap * 0.5;
  const dx = bx - ax;
  const dz = bz - az;
  const aR = rightVec(ayaw), aF = frontVec(ayaw);
  const bR = rightVec(byaw), bF = frontVec(byaw);
  for (const [ux, uz] of [aR, aF, bR, bF]) {
    const dist = Math.abs(dx * ux + dz * uz);
    const ra = ahwP * Math.abs(aR[0] * ux + aR[1] * uz) + ahdP * Math.abs(aF[0] * ux + aF[1] * uz);
    const rb = bhwP * Math.abs(bR[0] * ux + bR[1] * uz) + bhdP * Math.abs(bF[0] * ux + bF[1] * uz);
    if (dist > ra + rb) return false;
  }
  return true;
}

function inN0(x, z) {
  return x >= N0_BOX.x0 && x <= N0_BOX.x1 && z >= N0_BOX.z0 && z <= N0_BOX.z1;
}

function hash01(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return ((h >>> 0) % 10000) / 10000;
}

// ── Spatial index for vehicular roads (160 m cells) ──────────────────────────
const R_CELL = 160;
const roadGrid = new Map();
const roadSegs = [];
function addRoadList(list) {
  for (const rd of list || []) {
    if (!rd?.p || rd.p.length < 2 || SOFT_ROADS.has(rd.c)) continue;
    const half = (rd.pw ?? rd.w ?? 8) * 0.5;
    for (let i = 0; i + 1 < rd.p.length; i++) {
      const [ax, az] = rd.p[i];
      const [bx, bz] = rd.p[i + 1];
      if (Math.hypot(bx - ax, bz - az) < 1) continue;
      const idx = roadSegs.length;
      roadSegs.push([ax, az, bx, bz, half]);
      const x0 = Math.floor((Math.min(ax, bx) - half - 40) / R_CELL);
      const x1 = Math.floor((Math.max(ax, bx) + half + 40) / R_CELL);
      const z0 = Math.floor((Math.min(az, bz) - half - 40) / R_CELL);
      const z1 = Math.floor((Math.max(az, bz) + half + 40) / R_CELL);
      for (let gx = x0; gx <= x1; gx++) {
        for (let gz = z0; gz <= z1; gz++) {
          const k = `${gx},${gz}`;
          let arr = roadGrid.get(k);
          if (!arr) { arr = []; roadGrid.set(k, arr); }
          arr.push(idx);
        }
      }
    }
  }
}
addRoadList(roads);
addRoadList(atlas.roads);

function nearestRoad(x, z, cells = 2) {
  const gx = Math.floor(x / R_CELL);
  const gz = Math.floor(z / R_CELL);
  const seen = new Set();
  let best = null;
  for (let dx = -cells; dx <= cells; dx++) {
    for (let dz = -cells; dz <= cells; dz++) {
      const arr = roadGrid.get(`${gx + dx},${gz + dz}`);
      if (!arr) continue;
      for (const si of arr) {
        if (seen.has(si)) continue;
        seen.add(si);
        const s = roadSegs[si];
        const cl = ptSegDist(x, z, s[0], s[1], s[2], s[3]);
        const margin = cl.d - s[4];
        if (!best || margin < best.margin) {
          best = { margin, qx: cl.qx, qz: cl.qz, ax: s[0], az: s[1], bx: s[2], bz: s[3], half: s[4] };
        }
      }
    }
  }
  return best;
}

function minRoadEdgeMargin(corners, x, z, cells = 2) {
  const gx = Math.floor(x / R_CELL);
  const gz = Math.floor(z / R_CELL);
  const seen = new Set();
  let minMargin = Infinity;
  for (let dx = -cells; dx <= cells; dx++) {
    for (let dz = -cells; dz <= cells; dz++) {
      const arr = roadGrid.get(`${gx + dx},${gz + dz}`);
      if (!arr) continue;
      for (const si of arr) {
        if (seen.has(si)) continue;
        seen.add(si);
        const s = roadSegs[si];
        let d = Infinity;
        for (let e = 0; e < 4; e++) {
          const p1 = corners[e];
          const p2 = corners[(e + 1) % 4];
          const ed = segDistToSeg(p1[0], p1[1], p2[0], p2[1], s[0], s[1], s[2], s[3]);
          if (ed < d) d = ed;
        }
        const m = d - s[4];
        if (m < minMargin) minMargin = m;
      }
    }
  }
  return minMargin;
}

// ── Spatial index for viaduct spans (true [x, z] from [x, z, y]) ─────────────
const viaductSegs = [];
for (const sp of viaducts.spans || []) {
  const pts = sp.pts || [];
  const half = (sp.w || 12) * 0.5;
  for (let i = 0; i + 1 < pts.length; i++) {
    const ax = pts[i][0];
    const az = pts[i][1];
    const bx = pts[i + 1][0];
    const bz = pts[i + 1][1];
    if (!Number.isFinite(ax) || !Number.isFinite(az) || !Number.isFinite(bx) || !Number.isFinite(bz)) continue;
    viaductSegs.push([ax, az, bx, bz, half]);
  }
}
const viaductPiers = (viaducts.piers || []).filter((p) => Number.isFinite(p.x) && Number.isFinite(p.z));

function minViaductMargin(corners, x, z, r) {
  let minMargin = Infinity;
  for (const s of viaductSegs) {
    if (Math.abs(x - s[0]) > 400 && Math.abs(x - s[2]) > 400) continue;
    if (Math.abs(z - s[1]) > 400 && Math.abs(z - s[3]) > 400) continue;
    let d = Infinity;
    for (let e = 0; e < 4; e++) {
      const p1 = corners[e];
      const p2 = corners[(e + 1) % 4];
      const ed = segDistToSeg(p1[0], p1[1], p2[0], p2[1], s[0], s[1], s[2], s[3]);
      if (ed < d) d = ed;
    }
    const m = d - s[4];
    if (m < minMargin) minMargin = m;
  }
  let minPier = Infinity;
  for (const p of viaductPiers) {
    const d = Math.hypot(x - p.x, z - p.z) - r;
    if (d < minPier) minPier = d;
  }
  return { spanMargin: minMargin, pierMargin: minPier };
}

// ── Land-use zones & atlas keepouts ──────────────────────────────────────────
const allZones = (atlas.zones || []).filter((z) => Array.isArray(z.p) && z.p.length >= 3);
const forbiddenZones = allZones.filter((z) => FORBIDDEN_LU.has(z.lu));
const keepouts = (atlas.keepouts || []).filter((k) => Array.isArray(k.bb) && k.bb.length === 4);

function landUseAt(x, z) {
  const hits = [];
  for (const zn of allZones) {
    if (ptInPoly(x, z, zn.p)) hits.push(zn.lu);
  }
  return hits.length ? hits.join('+') : 'NONE';
}

function checkForbiddenLU(x, z, corners, r) {
  for (const zn of forbiddenZones) {
    if (ptInPoly(x, z, zn.p)) return zn.lu;
    for (const [cx, cz] of corners) {
      if (ptInPoly(cx, cz, zn.p)) return zn.lu;
    }
    const req = HARD_FORBIDDEN_LU.has(zn.lu) ? r + 10.0 : r + 4.0;
    if (polyMinEdgeDist(x, z, zn.p) < req) return zn.lu;
  }
  return null;
}

// ── Validation ───────────────────────────────────────────────────────────────
const placed = [];
const skipped = {
  n0: 0,
  saltlake: 0,
  spot_plaza: 0,
  hero_dup: 0,
  campus: 0,
  forbidden_lu: 0,
  keepout: 0,
  viaduct: 0,
  road: 0,
  overlap: 0,
};
const skippedLog = [];

function recordSkip(reason, zone, arch, x, z, detail) {
  skipped[reason] = (skipped[reason] || 0) + 1;
  skippedLog.push({
    reason,
    zone: String(zone || 'OUT'),
    arch,
    x: +x.toFixed(1),
    z: +z.toFixed(1),
    detail,
  });
}

function minHeroDist(x, z) {
  let best = Infinity;
  for (const h of heroes) {
    const d = Math.hypot(x - h.x, z - h.z);
    if (d < best) best = d;
  }
  return best;
}

function validSpot(x, z, rot, hw, hd) {
  if (inN0(x, z)) return { err: 'n0', detail: 'inside N0 core' };
  if (z > 1450) return { err: 'saltlake', detail: 'z > 1450' };
  const r = Math.hypot(hw, hd);
  const corners = obbCorners(x, z, rot, hw, hd);

  for (const sp of SPOT_CLEARS) {
    const d = Math.hypot(x - sp.cx, z - sp.cz);
    if (d < sp.r + r + 6.0) return { err: 'spot_plaza', detail: `${sp.id} (${d.toFixed(1)}m)` };
  }

  for (const h of heroes) {
    const d = Math.hypot(x - h.x, z - h.z);
    if (d < 32.0 + Math.min(r, 18.0)) return { err: 'hero_dup', detail: `${h.src} (${d.toFixed(1)}m)` };
  }

  for (const cp of campus) {
    const d = Math.hypot(x - cp.x, z - cp.z);
    if (d < 22.0 + Math.min(r, 12.0)) return { err: 'campus', detail: `campus (${d.toFixed(1)}m)` };
  }

  const fLu = checkForbiddenLU(x, z, corners, r);
  if (fLu) return { err: 'forbidden_lu', detail: fLu };

  for (let i = 0; i < keepouts.length; i++) {
    const kd = rectDist(x, z, keepouts[i].bb);
    if (kd < r + 6.0) return { err: 'keepout', detail: `ko#${i} (${kd.toFixed(1)}m)` };
  }

  const via = minViaductMargin(corners, x, z, r);
  if (via.spanMargin < 10.0) return { err: 'viaduct', detail: `span (${via.spanMargin.toFixed(1)}m)` };
  if (via.pierMargin < 10.0) return { err: 'viaduct', detail: `pier (${via.pierMargin.toFixed(1)}m)` };

  const roadMargin = minRoadEdgeMargin(corners, x, z, 2);
  if (roadMargin < 4.5) return { err: 'road', detail: `margin (${roadMargin.toFixed(1)}m)` };

  for (const it of placed) {
    if (Math.hypot(x - it.x, z - it.z) > 105) continue;
    if (obbOverlap(x, z, rot, hw, hd, it.x, it.z, it.rot, it._hw, it._hd, 10.0)) {
      return { err: 'overlap', detail: it.id };
    }
  }

  return {
    err: null,
    roadMargin,
    viaductMargin: Math.min(via.spanMargin, via.pierMargin),
    heroDist: minHeroDist(x, z),
  };
}

// ── Main placement pass ──────────────────────────────────────────────────────
for (const raw of hr.buildings || []) {
  const x0 = Number(raw.world_x);
  const z0 = Number(raw.world_z);
  if (!Number.isFinite(x0) || !Number.isFinite(z0)) continue;
  const spec = ARCH_MAP[raw.material_class] || ARCH_MAP['玻璃幕墙'];
  const zone = String(raw.zone_id || 'OUT');

  // Pre-filter raw 10F coordinates BEFORE nudging (never teleport duplicates or lakes!)
  if (inN0(x0, z0)) { recordSkip('n0', zone, spec.arch, x0, z0, 'raw inside N0_BOX'); continue; }
  if (z0 > 1450) { recordSkip('saltlake', zone, spec.arch, x0, z0, 'raw z > 1450'); continue; }

  const rawSpotHit = SPOT_CLEARS.find((sp) => Math.hypot(x0 - sp.cx, z0 - sp.cz) < sp.r + 10.0);
  if (rawSpotHit) {
    recordSkip('spot_plaza', zone, spec.arch, x0, z0, `raw inside ${rawSpotHit.id}`);
    continue;
  }

  const rawHeroDist = minHeroDist(x0, z0);
  if (rawHeroDist < 45.0) {
    recordSkip('hero_dup', zone, spec.arch, x0, z0, `raw ${rawHeroDist.toFixed(1)}m from hero`);
    continue;
  }

  const rawForbidden = forbiddenZones.find((zn) => ptInPoly(x0, z0, zn.p));
  if (rawForbidden) {
    recordSkip('forbidden_lu', zone, spec.arch, x0, z0, `raw inside ${rawForbidden.lu}`);
    continue;
  }

  const rawKeepoutIdx = keepouts.findIndex((ko) =>
    x0 >= ko.bb[0] && x0 <= ko.bb[2] && z0 >= ko.bb[1] && z0 <= ko.bb[3]
  );
  if (rawKeepoutIdx >= 0) {
    recordSkip('keepout', zone, spec.arch, x0, z0, `raw inside ko#${rawKeepoutIdx}`);
    continue;
  }

  const h1 = hash01(`${raw.id || '0'}_sx`);
  const h2 = hash01(`${raw.id || '0'}_sz`);
  const targetH = Math.max(24, Math.min(108, Number(raw.game_render_height_m || spec.h)));
  const sy = +(Math.max(0.65, Math.min(1.65, targetH / spec.h))).toFixed(3);
  const sx = +(0.86 + h1 * 0.28).toFixed(3);
  const sz = +(0.86 + h2 * 0.26).toFixed(3);
  const hw = spec.w * sx * 0.5;
  const hd = spec.d * sz * 0.5;

  const nr = nearestRoad(x0, z0, 2);
  let rot = 0;
  let nx = 0, nz = 1;
  if (nr) {
    const dirYaw = Math.atan2(nr.bx - nr.ax, nr.bz - nr.az);
    // Align long facade (X) parallel to road, front (+Z) facing toward nearest road
    const vx = nr.qx - x0;
    const vz = nr.qz - z0;
    const fA = dirYaw + Math.PI * 0.5;
    const fB = dirYaw - Math.PI * 0.5;
    const dotA = Math.sin(fA) * vx + Math.cos(fA) * vz;
    rot = +(dotA >= 0 ? fA : fB).toFixed(3);
    const d = Math.hypot(vx, vz) || 1;
    nx = -vx / d; // away from road
    nz = -vz / d;
  }

  let chosen = null;
  let lastFail = null;
  const nudges = [0, 6, 12, 18, -6, -12, -18];
  for (const off of nudges) {
    const cx = x0 + nx * off;
    const cz = z0 + nz * off;
    const res = validSpot(cx, cz, rot, hw, hd);
    if (!res.err) {
      chosen = { x: cx, z: cz, nudge: Math.abs(off), metrics: res };
      break;
    }
    lastFail = res;
    if (off === 0 && nr) {
      const len = Math.hypot(nr.bx - nr.ax, nr.bz - nr.az) || 1;
      const tx = (nr.bx - nr.ax) / len;
      const tz = (nr.bz - nr.az) / len;
      for (const td of [12, -12, 22, -22]) {
        const txp = x0 + tx * td;
        const tzp = z0 + tz * td;
        const tres = validSpot(txp, tzp, rot, hw, hd);
        if (!tres.err) {
          chosen = { x: txp, z: tzp, nudge: Math.abs(td), metrics: tres };
          break;
        }
      }
      if (chosen) break;
    }
  }

  if (!chosen) {
    recordSkip(lastFail?.err || 'road', zone, spec.arch, x0, z0, lastFail?.detail || 'no valid spot');
    continue;
  }

  const id = `s4hr-${String(placed.length).padStart(3, '0')}`;
  placed.push({
    id,
    zone,
    arch: spec.arch,
    x: +chosen.x.toFixed(1),
    z: +chosen.z.toFixed(1),
    rot,
    sx,
    sy,
    sz,
    clear_hx: +(hw + 2.5).toFixed(1),
    clear_hz: +(hd + 2.5).toFixed(1),
    _hw: hw,
    _hd: hd,
    _audit: {
      id,
      zone,
      arch: spec.arch,
      x: +chosen.x.toFixed(1),
      z: +chosen.z.toFixed(1),
      rot_deg: +(((rot * 180) / Math.PI + 360) % 360).toFixed(1),
      w_m: +(spec.w * sx).toFixed(1),
      d_m: +(spec.d * sz).toFixed(1),
      h_m: +(spec.h * sy).toFixed(1),
      nudge_m: +chosen.nudge.toFixed(1),
      min_road_margin_m: Number.isFinite(chosen.metrics.roadMargin) ? +chosen.metrics.roadMargin.toFixed(1) : 999.0,
      min_viaduct_margin_m: Number.isFinite(chosen.metrics.viaductMargin) ? +chosen.metrics.viaductMargin.toFixed(1) : 999.0,
      min_hero_dist_m: Number.isFinite(chosen.metrics.heroDist) ? +chosen.metrics.heroDist.toFixed(1) : 999.0,
      lu: landUseAt(chosen.x, chosen.z),
    },
  });
}

const cleanItems = [];

// ── Supplemental fill for sparse outer fringe zones P1 & P3 (from amap_estates.json) ──
const estates = readJson('data/amap_estates.json').items || [];
const FRINGE_CAPS = { P1: 8, P3: 8 };
const MIN_FRINGE_SPACING = 140.0;
const zoneCounts = {};
for (const it of placed) zoneCounts[it.zone] = (zoneCounts[it.zone] || 0) + 1;

const fringeCands = estates
  .filter((e) => (e.zone === 'P1' || e.zone === 'P3') && Number.isFinite(e.x) && Number.isFinite(e.z))
  .sort((a, b) => String(a.id || '').localeCompare(String(b.id || '')));

let fringeAdded = 0;
for (const est of fringeCands) {
  const zId = est.zone;
  if ((zoneCounts[zId] || 0) >= FRINGE_CAPS[zId]) continue;
  const x0 = Number(est.x);
  const z0 = Number(est.z);
  const key = String(est.id || `${Math.round(x0)}_${Math.round(z0)}`);

  // Pre-filter against N0, saltlake, SPOTS, heroes, forbidden LU, keepouts
  if (inN0(x0, z0) || z0 > 1450) continue;
  if (SPOT_CLEARS.some((sp) => Math.hypot(x0 - sp.cx, z0 - sp.cz) < sp.r + 10.0)) continue;
  if (minHeroDist(x0, z0) < 45.0) continue;
  if (forbiddenZones.some((zn) => ptInPoly(x0, z0, zn.p))) continue;
  if (keepouts.some((ko) => x0 >= ko.bb[0] && x0 <= ko.bb[2] && z0 >= ko.bb[1] && z0 <= ko.bb[3])) continue;
  if (placed.some((p) => Math.hypot(x0 - p.x, z0 - p.z) < MIN_FRINGE_SPACING)) continue;

  const ha = hash01(`${key}_arch`);
  const hh = hash01(`${key}_h`);
  let archKey, targetH;
  if (ha < 0.58) {
    archKey = '真石漆';
    targetH = 45.0 + hh * 21.0; // 45-66 m
  } else if (ha < 0.85) {
    archKey = '瓷砖';
    targetH = 32.0 + hh * 12.0; // 32-44 m
  } else {
    archKey = '玻璃幕墙';
    targetH = 42.0 + hh * 16.0; // 42-58 m
  }
  const spec = ARCH_MAP[archKey];
  const sx = +(0.88 + hash01(`${key}_sx`) * 0.24).toFixed(3);
  const sz = +(0.88 + hash01(`${key}_sz`) * 0.22).toFixed(3);
  const sy = +(Math.max(0.65, Math.min(1.65, targetH / spec.h))).toFixed(3);
  const hw = spec.w * sx * 0.5;
  const hd = spec.d * sz * 0.5;

  const nr = nearestRoad(x0, z0, 2);
  let rot = 0;
  let nx = 0, nz = 1;
  if (nr) {
    const dirYaw = Math.atan2(nr.bx - nr.ax, nr.bz - nr.az);
    const vx = nr.qx - x0;
    const vz = nr.qz - z0;
    const fA = dirYaw + Math.PI * 0.5;
    const fB = dirYaw - Math.PI * 0.5;
    const dotA = Math.sin(fA) * vx + Math.cos(fA) * vz;
    rot = +(dotA >= 0 ? fA : fB).toFixed(3);
    const d = Math.hypot(vx, vz) || 1;
    nx = -vx / d;
    nz = -vz / d;
  }

  let chosen = null;
  for (const off of [0, 6, 12, 18, -6, -12, -18, 26, -26]) {
    const cx = x0 + nx * off;
    const cz = z0 + nz * off;
    if (placed.some((p) => Math.hypot(cx - p.x, cz - p.z) < MIN_FRINGE_SPACING)) continue;
    const res = validSpot(cx, cz, rot, hw, hd);
    if (!res.err) {
      chosen = { x: cx, z: cz, nudge: Math.abs(off), metrics: res };
      break;
    }
    if (off === 0 && nr) {
      const len = Math.hypot(nr.bx - nr.ax, nr.bz - nr.az) || 1;
      const tx = (nr.bx - nr.ax) / len;
      const tz = (nr.bz - nr.az) / len;
      for (const td of [12, -12, 22, -22]) {
        const txp = x0 + tx * td;
        const tzp = z0 + tz * td;
        if (placed.some((p) => Math.hypot(txp - p.x, tzp - p.z) < MIN_FRINGE_SPACING)) continue;
        const tres = validSpot(txp, tzp, rot, hw, hd);
        if (!tres.err) {
          chosen = { x: txp, z: tzp, nudge: Math.abs(td), metrics: tres };
          break;
        }
      }
      if (chosen) break;
    }
  }
  if (!chosen) continue;

  const id = `s4hr-${String(placed.length).padStart(3, '0')}`;
  placed.push({
    id,
    zone: zId,
    arch: spec.arch,
    x: +chosen.x.toFixed(1),
    z: +chosen.z.toFixed(1),
    rot,
    sx,
    sy,
    sz,
    clear_hx: +(hw + 2.5).toFixed(1),
    clear_hz: +(hd + 2.5).toFixed(1),
    _hw: hw,
    _hd: hd,
    _audit: {
      id,
      zone: zId,
      arch: spec.arch,
      x: +chosen.x.toFixed(1),
      z: +chosen.z.toFixed(1),
      rot_deg: +(((rot * 180) / Math.PI + 360) % 360).toFixed(1),
      w_m: +(spec.w * sx).toFixed(1),
      d_m: +(spec.d * sz).toFixed(1),
      h_m: +(spec.h * sy).toFixed(1),
      nudge_m: +chosen.nudge.toFixed(1),
      min_road_margin_m: Number.isFinite(chosen.metrics.roadMargin) ? +chosen.metrics.roadMargin.toFixed(1) : 999.0,
      min_viaduct_margin_m: Number.isFinite(chosen.metrics.viaductMargin) ? +chosen.metrics.viaductMargin.toFixed(1) : 999.0,
      min_hero_dist_m: Number.isFinite(chosen.metrics.heroDist) ? +chosen.metrics.heroDist.toFixed(1) : 999.0,
      lu: landUseAt(chosen.x, chosen.z),
      source: 'fringe_p1p3',
    },
  });
  zoneCounts[zId] = (zoneCounts[zId] || 0) + 1;
  fringeAdded++;
}

for (const it of placed) {
  const { _hw, _hd, _audit, ...rest } = it;
  cleanItems.push(rest);
}
const auditItems = placed.map((it) => it._audit);
console.log(`FRINGE P1/P3 ADDED: ${fringeAdded} (P1=${zoneCounts.P1 || 0}, P3=${zoneCounts.P3 || 0})`);

const byZone = {};
const byArch = {};
for (const it of cleanItems) {
  byZone[it.zone] = (byZone[it.zone] || 0) + 1;
  byArch[it.arch] = (byArch[it.arch] || 0) + 1;
}

const out = {
  v: 2,
  note: 'S4 12-district outer high-rise skyline pack (P1-P10 only; N0 handled by buildings.json). World metres only; zero lat/lon/PII/names. Strictly verified against roads, viaducts, keepouts, WATER/SALT/AIR/PARK/GRN, SPOTS plazas, hero buildings, and inter-tower OBBs.',
  base: {
    curtain_tower: [26.0, 20.0, 54.0],
    stonepaint_slab: [28.0, 16.0, 60.0],
    tile_midrise: [24.0, 15.0, 36.0],
    civic_brick: [26.0, 16.0, 27.0],
  },
  items: cleanItems,
};

const outPath = path.join(PUB, 'data', 's4_highrises_pack.json');
fs.writeFileSync(outPath, JSON.stringify(out));

fs.mkdirSync(path.dirname(AUDIT_OUT), { recursive: true });
fs.writeFileSync(
  AUDIT_OUT,
  JSON.stringify(
    {
      total_10f: (hr.buildings || []).length,
      placed_count: auditItems.length,
      by_zone: byZone,
      by_arch: byArch,
      skipped_summary: skipped,
      placed: auditItems,
      skipped: skippedLog,
    },
    null,
    2,
  ),
);

console.log(`WROTE ${outPath} (${(fs.statSync(outPath).size / 1024).toFixed(1)} KB, ${cleanItems.length} items)`);
console.log(`WROTE ${AUDIT_OUT}`);
console.log('BY_ZONE:', byZone);
console.log('BY_ARCH:', byArch);
console.log('SKIPPED:', skipped);
