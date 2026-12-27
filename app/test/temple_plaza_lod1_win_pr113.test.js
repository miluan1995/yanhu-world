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
} from '../src/modules/urban_lot_infill.js';
import { pointInPoly2D } from '../src/core/v10_hull.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const APP_DIR = path.resolve(__dirname, '..');

function pointToSegDist(px, pz, ax, az, bx, bz) {
  const dx = bx - ax, dz = bz - az;
  const L2 = dx * dx + dz * dz;
  if (L2 < 1e-6) return Math.hypot(px - ax, pz - az);
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (pz - az) * dz) / L2));
  return Math.hypot(ax + t * dx - px, az + t * dz - pz);
}

test('PR #113: HERITAGE_FORECOURTS (1) clear of buildings and road cores while keeping prior array counts', () => {
  assert.equal(HERO_CORNER_PLAZAS.length, 5);
  assert.equal(HERO_POCKET_PARKS.length, 1);
  assert.equal(NANFENG_POCKET_PARKS.length, 5);
  assert.equal(LANDMARK_GREEN_PARKS.length, 9);
  assert.equal(HERITAGE_FORECOURTS.length, 1);

  const bs = JSON.parse(fs.readFileSync(path.join(APP_DIR, 'public/data/buildings.json'), 'utf8')).b;
  const rds = JSON.parse(fs.readFileSync(path.join(APP_DIR, 'public/data/roads.json'), 'utf8'))
    .filter(r => r.c !== 'footway' && r.c !== 'path' && r.p?.length >= 2);

  for (const hp of HERITAGE_FORECOURTS) {
    const pts = [[hp.x, hp.z]];
    for (const lx of [-hp.w * 0.5, hp.w * 0.5]) {
      for (const lz of [-hp.d * 0.5, hp.d * 0.5]) {
        pts.push([hp.x + lx, hp.z + lz]);
      }
    }
    for (const [px, pz] of pts) {
      for (const b of bs) {
        if (!b.p || b.p.length < 3) continue;
        assert.ok(!pointInPoly2D(px, pz, b.p), `plaza ${hp.id} corner (${px}, ${pz}) hit building ${b.id}`);
      }
      for (const r of rds) {
        const hw = (r.pw ?? r.w ?? 8) * 0.5 + (r.sw ?? 3);
        for (let i = 1; i < r.p.length; i++) {
          const d = pointToSegDist(px, pz, r.p[i - 1][0], r.p[i - 1][1], r.p[i][0], r.p[i][1]);
          assert.ok(d >= hw, `plaza ${hp.id} overlapped road ${r.n || r.id} (${d.toFixed(1)} < ${hw.toFixed(1)})`);
        }
      }
    }
  }
});

test('PR #113: roofs.js adds sky-reflective vertical windows for streets lod1 while keeping streetd=340', () => {
  const roofs = fs.readFileSync(path.join(APP_DIR, 'src/roofs.js'), 'utf8');
  assert.match(roofs, /vRoofN/);
  assert.match(roofs, /abs\(vRoofN\.y\) < 0\.45 && vRoofW\.y > 4\.0/);
  assert.match(roofs, /glassCol/);

  const st = fs.readFileSync(path.join(APP_DIR, 'src/streets.js'), 'utf8');
  assert.match(st, /streetd'\)\s*\|\|\s*340/);
});
