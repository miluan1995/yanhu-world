#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();
const PUB_DATA = path.join(ROOT, 'app/public/data');
const BLDGS_PATH = path.join(PUB_DATA, 'buildings.json');
const ROADS_PATH = path.join(PUB_DATA, 'roads.json');
const OUT_PACK_PATH = path.join(PUB_DATA, 'highrise_skyline_10f.json');

const SRC_10F = process.env.HIGHRISE_10F || 'C:/Users/admin/.gemini/antigravity/brain/bcf4a727-fe30-467c-9d8e-16ebc9622560/scratch/audit_drive/g_task10_qa/10F/highrise_floors_120_v2.json';

function parsePodiumHeight(raw, cat, totalH) {
  const s = String(raw || '');
  const m = s.match(/(\d+(?:\.\d+)?)\s*m/i);
  if (m) return Math.max(4.5, Math.min(totalH * 0.45, +m[1]));
  if (cat === 'malls') return Math.min(totalH * 0.42, 18.0);
  if (cat === 'hospitals' || cat === 'offices') return Math.min(totalH * 0.32, 14.0);
  return 0;
}

function dimsByCategory(cat, h) {
  if (cat === 'malls') return [48, 34];
  if (cat === 'hospitals') return [46, 26];
  if (cat === 'offices' || cat === 'civic') return [34, 24];
  if (h >= 85) return [36, 18];
  return [34, 17];
}

function hexOr(raw, fallback) {
  return /^#[0-9a-fA-F]{6}$/.test(String(raw || '').trim()) ? String(raw).trim() : fallback;
}

const bdata = JSON.parse(fs.readFileSync(BLDGS_PATH, 'utf8'));
const roads = JSON.parse(fs.readFileSync(ROADS_PATH, 'utf8'));
const hr = JSON.parse(fs.readFileSync(SRC_10F, 'utf8'));

// Precompute building centroids
const centroids = bdata.b.map((b) => {
  let cx = 0, cz = 0;
  for (const [px, pz] of b.p) { cx += px; cz += pz; }
  return [cx / b.p.length, cz / b.p.length];
});

// Gather all existing Wave 1-8 hero and master landmark coordinates so outer towers never collide with them
const heroPts = [];
for (const f of fs.readdirSync(PUB_DATA)) {
  if (/^wave\d+_(?:hero|landmark).*\.json$/.test(f)) {
    try {
      const wj = JSON.parse(fs.readFileSync(path.join(PUB_DATA, f), 'utf8'));
      for (const p of wj.placements || []) {
        if (Number.isFinite(p.x) && Number.isFinite(p.z)) heroPts.push([p.x, p.z]);
      }
    } catch {}
  }
}
try {
  const lm = JSON.parse(fs.readFileSync(path.join(PUB_DATA, 'landmarks_master_placements.json'), 'utf8'));
  for (const p of lm.landmarks || lm.placements || []) {
    if (Number.isFinite(p.x) && Number.isFinite(p.z)) heroPts.push([p.x, p.z]);
  }
} catch {}

let calibratedN0 = 0;
const towers = [];
const skippedOuter = {};
const skip = (why) => { skippedOuter[why] = (skippedOuter[why] || 0) + 1; };

for (const h of hr.buildings || []) {
  const x = Number(h.world_x);
  const z = Number(h.world_z);
  const targetH = Math.max(18, Math.min(108, Number(h.game_render_height_m || 54)));
  const floors = Math.max(5, Math.min(36, Math.round(Number(h.game_render_floors || 18))));
  if (!Number.isFinite(x) || !Number.isFinite(z)) continue;

  // Find nearest N0 building
  let bestD = 1e9, bestIdx = -1;
  for (let i = 0; i < bdata.b.length; i++) {
    const d = Math.hypot(centroids[i][0] - x, centroids[i][1] - z);
    if (d < bestD) { bestD = d; bestIdx = i; }
  }

  const distZL = Math.hypot(x, z);
  if (bestIdx >= 0 && bestD < 35 && distZL > 350) {
    const b = bdata.b[bestIdx];
    if (targetH > b.h + 4) {
      b.h = +targetH.toFixed(1);
      calibratedN0++;
    }
    continue;
  }

  // Outer district highrise skyline (P1-P10 outside N0 footprint coverage)
  if (z > 1550) { skip('saltlake_zone'); continue; }
  if (distZL < 900) { skip('n0_core'); continue; }
  if (bestD < 45) { skip('n0_bldg_close'); continue; }
  if (heroPts.some(([wx, wz]) => Math.hypot(wx - x, wz - z) < 75)) { skip('hero_or_landmark_close'); continue; }

  // Ensure centroid stays >= 22 m from roads
  let roadTooClose = false;
  for (const rd of roads) {
    const half = (rd.pw || rd.w || 6) / 2;
    for (let i = 0; i + 1 < rd.p.length; i++) {
      const [ax, az] = rd.p[i];
      const [bx, bz] = rd.p[i + 1];
      const ex = bx - ax, ez = bz - az, l2 = ex * ex + ez * ez || 1;
      const t = Math.max(0, Math.min(1, ((x - ax) * ex + (z - az) * ez) / l2));
      if (Math.hypot(x - ax - ex * t, z - az - ez * t) - half < 18) {
        roadTooClose = true;
        break;
      }
    }
    if (roadTooClose) break;
  }
  if (roadTooClose) { skip('road_close'); continue; }

  const [w, d] = dimsByCategory(h.category, targetH);
  const podiumH = parsePodiumHeight(h.podium_height_m, h.category, targetH);
  towers.push({
    id: String(h.id),
    zone: String(h.zone_id || ''),
    name: String(h.name || ''),
    cat: String(h.category || 'residential'),
    x: +x.toFixed(1),
    z: +z.toFixed(1),
    w,
    d,
    h: +targetH.toFixed(1),
    floors,
    podium_h: +podiumH.toFixed(1),
    primary_hex: hexOr(h.facade_primary_hex, '#CFCAC0'),
    secondary_hex: hexOr(h.facade_secondary_hex, '#5B6773'),
    verified_exact: String(h.audit_tier || '') === 'exact_total_confirmed',
  });
}

fs.writeFileSync(BLDGS_PATH, JSON.stringify(bdata), 'utf8');
const outPack = {
  version: 'highrise_skyline_10f_v1',
  note: 'Sanitized 10F Yuncheng 12-zone highrise skyline heights & outer landmarks. World metres only; zero lon/lat, zero source_url, zero PII.',
  calibrated_n0_count: calibratedN0,
  outer_count: towers.length,
  towers,
};
fs.writeFileSync(OUT_PACK_PATH, JSON.stringify(outPack, null, 2) + '\n', 'utf8');
console.log(`10F skyline calibration complete: calibratedN0=${calibratedN0}, outerTowers=${towers.length}, skipped=${JSON.stringify(skippedOuter)}`);
