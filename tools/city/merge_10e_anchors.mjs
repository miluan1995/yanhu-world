#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();
const S3_PACK_PATH = path.join(ROOT, 'app/public/data/s3_campus_pack.json');
const ROADS_PATH = path.join(ROOT, 'app/public/data/roads.json');
const BLDGS_PATH = path.join(ROOT, 'app/public/data/buildings.json');

const COMP_SRC = process.env.COMP_10E || 'C:/Users/admin/.gemini/antigravity/brain/bcf4a727-fe30-467c-9d8e-16ebc9622560/scratch/audit_drive/g_task10_qa/10E/compounds_60_anchors.json';
const PARK_SRC = process.env.PARK_10E || 'C:/Users/admin/.gemini/antigravity/brain/bcf4a727-fe30-467c-9d8e-16ebc9622560/scratch/audit_drive/g_task10_qa/10E/parks_25_anchors.json';

function pip(x, z, p) {
  let inside = false;
  for (let i = 0, j = p.length - 1; i < p.length; j = i++) {
    const [xi, zi] = p[i];
    const [xj, zj] = p[j];
    if ((zi > z) !== (zj > z) && x < ((xj - xi) * (z - zi)) / ((zj - zi) || 1e-12) + xi) inside = !inside;
  }
  return inside;
}

function segDist(x, z, ax, az, bx, bz) {
  const ex = bx - ax;
  const ez = bz - az;
  const l2 = ex * ex + ez * ez || 1e-9;
  const t = Math.max(0, Math.min(1, ((x - ax) * ex + (z - az) * ez) / l2));
  return Math.hypot(x - ax - ex * t, z - az - ez * t);
}

const pack = JSON.parse(fs.readFileSync(S3_PACK_PATH, 'utf8'));
const roads = JSON.parse(fs.readFileSync(ROADS_PATH, 'utf8'));
const blds = JSON.parse(fs.readFileSync(BLDGS_PATH, 'utf8')).b;

const comps = JSON.parse(fs.readFileSync(COMP_SRC, 'utf8')).compounds || [];
const parks = JSON.parse(fs.readFileSync(PARK_SRC, 'utf8')).parks || [];

const KEEPOUTS = [
  [643.6, -1437.9, 125.0],
  [0.0, 0.0, 95.0],
  [790.0, 822.0, 180.0],
];

function bldgEdgeDist(px, pz) {
  let md = 999;
  for (const b of blds) {
    const bp = b.p;
    if (Math.abs(bp[0][0] - px) > 90 || Math.abs(bp[0][1] - pz) > 90) continue;
    if (pip(px, pz, bp)) return -1;
    for (let i = 0; i < bp.length; i++) {
      const a = bp[i];
      const c = bp[(i + 1) % bp.length];
      const d = segDist(px, pz, a[0], a[1], c[0], c[1]);
      if (d < md) md = d;
    }
  }
  return md;
}

function hasDualSideClearance(x, z, yaw) {
  const nx = Math.sin(yaw);
  const nz = Math.cos(yaw);
  const tx = Math.cos(yaw);
  const tz = -Math.sin(yaw);
  for (const sg of [1, -1]) {
    for (const dep of [4.5, 8.5]) {
      for (const lat of [-2.5, 0, 2.5]) {
        const px = x + sg * nx * dep + tx * lat;
        const pz = z + sg * nz * dep + tz * lat;
        if (bldgEdgeDist(px, pz) < 2.5) return false;
      }
    }
  }
  return true;
}

function passesGeometry(kind, x, z, yaw) {
  if (!Number.isFinite(x) || !Number.isFinite(z) || !Number.isFinite(yaw)) return 'bad_coord';
  if (z > 1550) return 'saltlake_zone';
  const [hw, hd] = pack.half[kind] || [2.5, 1.5];
  const r = Math.hypot(hw, hd);
  for (const [kx, kz, kr] of KEEPOUTS) {
    if (Math.hypot(x - kx, z - kz) < kr + r - 0.1) return 'keepout';
  }
  const c = Math.cos(yaw);
  const s = Math.sin(yaw);
  const pts = [[-hw, -hd], [hw, -hd], [hw, hd], [-hw, hd], [0, 0]]
    .map(([lx, lz]) => [x + lx * c + lz * s, z - lx * s + lz * c]);

  const minBldgClear =
    kind === 'estate_gate' || kind === 'estate_wall_4m'
      ? 6.0
      : kind === 'park_pavilion_set'
        ? 8.0
        : 3.0;

  for (const [px, pz] of pts) {
    for (const rd of roads) {
      const half = (rd.pw || rd.w || 6) / 2;
      for (let i = 0; i + 1 < rd.p.length; i++) {
        const [ax, az] = rd.p[i];
        const [bx, bz] = rd.p[i + 1];
        if (Math.max(ax, bx) + half + 5 < px || Math.min(ax, bx) - half - 5 > px) continue;
        if (Math.max(az, bz) + half + 5 < pz || Math.min(az, bz) - half - 5 > pz) continue;
        if (segDist(px, pz, ax, az, bx, bz) - half < 2.05) return 'road_encroach';
      }
    }
    if (bldgEdgeDist(px, pz) < minBldgClear) return 'building_too_close';
  }

  if (kind === 'estate_gate' && !hasDualSideClearance(x, z, yaw)) {
    return 'no_courtyard_clearance';
  }
  return null;
}

const existing = pack.items.filter((it) => !String(it.id).startsWith('s3-10e-'));
const added = [];
const rejected = {};
const reject = (why) => { rejected[why] = (rejected[why] || 0) + 1; };

const hasDuplicateNearby = (kind, x, z, name) => {
  const minD = kind === 'estate_wall_4m' ? 3.2 : 28;
  const all = [...existing, ...added];
  for (const ex of all) {
    if (ex.kind === kind && Math.hypot(ex.x - x, ex.z - z) < minD) return true;
    if (name && ex.name === name && ex.kind === kind && Math.hypot(ex.x - x, ex.z - z) < 100) return true;
  }
  return false;
};

let seq = 0;
const tryAdd = (kind, name, x, z, yaw, sub) => {
  if (hasDuplicateNearby(kind, x, z, name)) {
    reject('dup_nearby');
    return false;
  }
  const err = passesGeometry(kind, x, z, yaw);
  if (err) {
    reject(err);
    return false;
  }
  added.push({
    id: `s3-10e-${String(seq++).padStart(3, '0')}`,
    kind,
    name: String(name || '运城社区').replace(/\s+/g, ' ').trim(),
    x: +Number(x).toFixed(2),
    z: +Number(z).toFixed(2),
    yaw: +Number(yaw).toFixed(4),
    sub: String(sub || ''),
  });
  return true;
};

for (const c of comps) {
  const g = c.main_entry_anchor;
  if (g && Number.isFinite(g.x) && Number.isFinite(g.z)) {
    const kind = String(g.module || 's3_estate_gate').replace(/^s3_/, '');
    const okGate = tryAdd(kind, c.name, g.x, g.z, g.yaw_rad ?? 0, c.zone_12 || '小区');
    if (okGate) {
      for (const ia of c.interior_anchors || []) {
        if (!ia || !Number.isFinite(ia.x) || !Number.isFinite(ia.z)) continue;
        const ikind = String(ia.module || '').replace(/^s3_/, '');
        if (!pack.half[ikind]) continue;
        tryAdd(ikind, ikind === 'park_pavilion_set' ? c.name : '', ia.x, ia.z, ia.yaw_rad ?? 0, c.zone_12 || '院内');
      }
      for (const w of c.wall_segments || []) {
        if (!w || !Array.isArray(w.start_xz) || !Array.isArray(w.end_xz)) continue;
        const wkind = String(w.module || 's3_estate_wall_4m').replace(/^s3_/, '');
        const bays = Math.max(1, Math.min(6, Math.round(w.count_4m_bays || 1)));
        for (let b = 0; b < bays; b++) {
          const t = (b + 0.5) / bays;
          const wx = w.start_xz[0] + (w.end_xz[0] - w.start_xz[0]) * t;
          const wz = w.start_xz[1] + (w.end_xz[1] - w.start_xz[1]) * t;
          tryAdd(wkind, '', wx, wz, w.yaw_rad ?? 0, c.zone_12 || '围墙');
        }
      }
    }
  }
}

for (const p of parks) {
  const g = p.main_entry_anchor;
  if (g && Number.isFinite(g.x) && Number.isFinite(g.z)) {
    const kind = String(g.module || 's3_park_pavilion_set').replace(/^s3_/, '');
    const okPark = tryAdd(kind, p.name, g.x, g.z, g.yaw_rad ?? 0, p.zone_12 || '公园');
    if (okPark) {
      for (const ia of p.interior_anchors || []) {
        if (!ia || !Number.isFinite(ia.x) || !Number.isFinite(ia.z)) continue;
        const ikind = String(ia.module || 's3_park_pavilion_set').replace(/^s3_/, '');
        if (!pack.half[ikind]) continue;
        tryAdd(ikind, p.name, ia.x, ia.z, ia.yaw_rad ?? 0, p.zone_12 || '公园');
      }
    }
  }
}

pack.v = 2;
pack.note = 'S3-M1 + sanitized 10E campus/estate/park anchors. Names + world metres only; zero POI ids, zero lon/lat, zero road/building collisions.';
pack.items = [...existing, ...added];

// Recompute bounds across all items
let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
for (const it of pack.items) {
  if (it.x < x0) x0 = it.x;
  if (it.x > x1) x1 = it.x;
  if (it.z < z0) z0 = it.z;
  if (it.z > z1) z1 = it.z;
}
pack.bounds = [+x0.toFixed(1), +x1.toFixed(1), +z0.toFixed(1), +z1.toFixed(1)];

fs.writeFileSync(S3_PACK_PATH, JSON.stringify(pack, null, 2) + '\n', 'utf8');
console.log(`Merged 10E -> total=${pack.items.length} (existing=${existing.length}, added=${added.length})`, 'rejected:', JSON.stringify(rejected));
