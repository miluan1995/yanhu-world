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

test('PR #112: LANDMARK_GREEN_PARKS (9) clear of buildings and major road cores', () => {
  assert.equal(HERO_CORNER_PLAZAS.length, 5);
  assert.equal(HERO_POCKET_PARKS.length, 1);
  assert.equal(NANFENG_POCKET_PARKS.length, 5);
  assert.equal(LANDMARK_GREEN_PARKS.length, 9);

  const bs = JSON.parse(fs.readFileSync(path.join(APP_DIR, 'public/data/buildings.json'), 'utf8')).b;
  const rds = JSON.parse(fs.readFileSync(path.join(APP_DIR, 'public/data/roads.json'), 'utf8'))
    .filter(r => r.c !== 'footway' && r.c !== 'path' && r.p?.length >= 2);

  for (const hp of LANDMARK_GREEN_PARKS) {
    assert.equal(hp.kind, 'park');
    const c = Math.cos(hp.yaw), s = Math.sin(hp.yaw);
    const pts = [[hp.x, hp.z]];
    for (const lx of [-hp.w * 0.5, hp.w * 0.5]) {
      for (const lz of [-hp.d * 0.5, hp.d * 0.5]) {
        pts.push([hp.x + lx * c + lz * s, hp.z - lx * s + lz * c]);
      }
    }
    for (const [px, pz] of pts) {
      for (const b of bs) {
        if (!b.p || b.p.length < 3) continue;
        assert.ok(!pointInPoly2D(px, pz, b.p), `park ${hp.id} corner (${px.toFixed(1)}, ${pz.toFixed(1)}) hit building ${b.id}`);
      }
      for (const r of rds) {
        const hw = (r.pw ?? r.w ?? 8) * 0.5 + (r.sw ?? 3);
        for (let i = 1; i < r.p.length; i++) {
          const d = pointToSegDist(px, pz, r.p[i - 1][0], r.p[i - 1][1], r.p[i][0], r.p[i][1]);
          assert.ok(d >= hw, `park ${hp.id} corner (${px.toFixed(1)}, ${pz.toFixed(1)}) overlapped road ${r.n || r.id} (${d.toFixed(1)} < ${hw.toFixed(1)})`);
        }
      }
    }
  }
});

test('PR #112: ground4 perf trim, streets D=340, and softened night wall halos are wired', () => {
  const g4 = fs.readFileSync(path.join(APP_DIR, 'src/modules/ground4.js'), 'utf8');
  assert.match(g4, /blkVar/);
  assert.match(g4, /flatUrban/);
  assert.match(g4, /g4Dapple/);
  assert.match(g4, /uPatch = g4n/);

  const st = fs.readFileSync(path.join(APP_DIR, 'src/streets.js'), 'utf8');
  assert.match(st, /streetd'\)\s*\|\|\s*340/);

  const lp = fs.readFileSync(path.join(APP_DIR, 'src/modules/lightpool.js'), 'utf8');
  assert.match(lp, /vIsWall/);
  assert.match(lp, /0\.42/);
});
