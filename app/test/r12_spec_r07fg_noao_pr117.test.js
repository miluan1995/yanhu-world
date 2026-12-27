import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  HERO_CORNER_PLAZAS,
  HERO_POCKET_PARKS,
  NANFENG_POCKET_PARKS,
  LANDMARK_GREEN_PARKS,
  HERITAGE_FORECOURTS,
  COMMUNITY_GREENBELT_PARKS,
  SEAM_POCKET_PARKS,
} from '../src/modules/urban_lot_infill.js';
import { pointInPoly2D } from '../src/core/v10_hull.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const APP_DIR = path.resolve(__dirname, '..');

function pointToSegDist(px, pz, ax, az, bx, bz) {
  const dx = bx - ax, dz = bz - az;
  const l2 = dx * dx + dz * dz;
  const t = l2 < 1e-6 ? 0 : Math.max(0, Math.min(1, ((px - ax) * dx + (pz - az) * dz) / l2));
  return Math.hypot(ax + t * dx - px, az + t * dz - pz);
}

test('PR #117: city.js gDetail matches sl-face roughness/specular and ground4 uses warm olive plain tone', () => {
  const city = fs.readFileSync(path.join(APP_DIR, 'src/city.js'), 'utf8');
  assert.match(city, /roughnessFactor = mix\(roughnessFactor, 1\.0/);
  assert.match(city, /reflectedLight\.directSpecular \*= sk/);
  assert.match(city, /reflectedLight\.indirectSpecular \*= sk/);

  const g4 = fs.readFileSync(path.join(APP_DIR, 'src/modules/ground4.js'), 'utf8');
  assert.match(g4, /vec3\(0\.094, 0\.096, 0\.078\)/);
});

test('PR #117: clustered tree groups skip GTAO prepass (noAO: true) to eliminate dark card borders', () => {
  const infill = fs.readFileSync(path.join(APP_DIR, 'src/modules/urban_lot_infill.js'), 'utf8');
  assert.match(infill, /name: 'urban_lot_trees', seed: 733, noAO: true/);

  const lm = fs.readFileSync(path.join(APP_DIR, 'src/landmarks.js'), 'utf8');
  assert.match(lm, /name: 'gulou_trees', seed: 912, noAO: true/);
});

test('PR #117: SEAM_POCKET_PARKS (1) preserves prior arrays and clears N0 buildings & roads', () => {
  assert.equal(HERO_CORNER_PLAZAS.length, 5);
  assert.equal(HERO_POCKET_PARKS.length, 1);
  assert.equal(NANFENG_POCKET_PARKS.length, 5);
  assert.equal(LANDMARK_GREEN_PARKS.length, 9);
  assert.equal(HERITAGE_FORECOURTS.length, 1);
  assert.equal(COMMUNITY_GREENBELT_PARKS.length, 6);
  assert.equal(SEAM_POCKET_PARKS.length, 1);

  const bs = JSON.parse(fs.readFileSync(path.join(APP_DIR, 'public/data/buildings.json'), 'utf8')).b;
  const rsRaw = JSON.parse(fs.readFileSync(path.join(APP_DIR, 'public/data/roads.json'), 'utf8'));
  const rs = Array.isArray(rsRaw) ? rsRaw : rsRaw.r || [];

  for (const hp of SEAM_POCKET_PARKS) {
    const cy = Math.cos(hp.yaw), sy = Math.sin(hp.yaw);
    const pts = [];
    for (const lx of [-hp.w * 0.5, 0, hp.w * 0.5]) {
      for (const lz of [-hp.d * 0.5, 0, hp.d * 0.5]) {
        pts.push([hp.x + lx * cy + lz * sy, hp.z - lx * sy + lz * cy]);
      }
    }
    for (const b of bs) {
      const p = b?.p;
      if (!p || p.length < 3) continue;
      let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
      for (const [x, z] of p) {
        if (x < minX) minX = x; if (x > maxX) maxX = x;
        if (z < minZ) minZ = z; if (z > maxZ) maxZ = z;
      }
      if (maxX < hp.x - 80 || minX > hp.x + 80 || maxZ < hp.z - 80 || minZ > hp.z + 80) continue;
      for (const [px, pz] of pts) {
        assert.equal(pointInPoly2D(px, pz, p), false, `${hp.id} overlaps building near (${px.toFixed(1)}, ${pz.toFixed(1)})`);
        for (let i = 0; i < p.length; i++) {
          const [ax, az] = p[(i + p.length - 1) % p.length], [bx, bz] = p[i];
          const d = pointToSegDist(px, pz, ax, az, bx, bz);
          assert.ok(d >= 4.0, `${hp.id} too close to building edge: ${d.toFixed(2)}m`);
        }
      }
    }
    for (const r of rs) {
      const p = r?.p;
      if (!p || p.length < 2) continue;
      const hw = (r.pw ?? r.w ?? 8) * 0.5 + (r.sw ?? 4);
      for (let i = 1; i < p.length; i++) {
        const [ax, az] = p[i - 1], [bx, bz] = p[i];
        if (Math.max(ax, bx) < hp.x - 80 || Math.min(ax, bx) > hp.x + 80 || Math.max(az, bz) < hp.z - 80 || Math.min(az, bz) > hp.z + 80) continue;
        for (const [px, pz] of pts) {
          const d = pointToSegDist(px, pz, ax, az, bx, bz) - hw;
          assert.ok(d >= 0, `${hp.id} encroaches road (${d.toFixed(2)}m)`);
        }
      }
    }
  }
});
