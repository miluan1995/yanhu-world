import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { HERO_CORNER_PLAZAS, HERO_POCKET_PARKS, NANFENG_POCKET_PARKS } from '../src/modules/urban_lot_infill.js';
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

test('PR #110: NANFENG_POCKET_PARKS (5) clear of building footprints and road cores', () => {
  assert.equal(HERO_CORNER_PLAZAS.length, 5);
  assert.equal(HERO_POCKET_PARKS.length, 1);
  assert.equal(NANFENG_POCKET_PARKS.length, 5);

  const bs = JSON.parse(fs.readFileSync(path.join(APP_DIR, 'public/data/buildings.json'), 'utf8')).b;
  const rds = JSON.parse(fs.readFileSync(path.join(APP_DIR, 'public/data/roads.json'), 'utf8'));

  for (const hp of NANFENG_POCKET_PARKS) {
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
        const rp = r.p;
        if (!rp || rp.length < 2) continue;
        const hw = (r.pw ?? r.w ?? 8) * 0.5 + (r.sw ?? 4);
        for (let i = 1; i < rp.length; i++) {
          const d = pointToSegDist(px, pz, rp[i - 1][0], rp[i - 1][1], rp[i][0], rp[i][1]);
          assert.ok(d >= hw, `park ${hp.id} corner (${px.toFixed(1)}, ${pz.toFixed(1)}) overlapped road ${r.n || r.id} (${d.toFixed(1)} < ${hw.toFixed(1)})`);
        }
      }
    }
  }
});

test('PR #110: Shundi sidehall reuse (guangongci/keshousi) and dense cypress groves wired', () => {
  const dist = fs.readFileSync(path.join(APP_DIR, 'src/district.js'), 'utf8');
  assert.match(dist, /guangongci/);
  assert.match(dist, /keshousi/);
  assert.match(dist, /__shundiGardenTrees/);
  assert.doesNotMatch(dist, /normalize\(cross\(dFdx/);
});

test('PR #110: aerial FPS guards wired cleanly across lighting, veg2, v10estates, and core_traffic', () => {
  const lighting = fs.readFileSync(path.join(APP_DIR, 'src/lighting.js'), 'utf8');
  assert.match(lighting, /aerialNoAo/);

  const veg2 = fs.readFileSync(path.join(APP_DIR, 'src/modules/veg2.js'), 'utf8');
  assert.match(veg2, /it\.visible\s*=\s*ic\.visible\s*=\s*k\s*>\s*0/);

  const v10 = fs.readFileSync(path.join(APP_DIR, 'src/modules/v10estates.js'), 'utf8');
  assert.match(v10, /lastAerial/);

  const traffic = fs.readFileSync(path.join(APP_DIR, 'src/modules/core_traffic.js'), 'utf8');
  assert.match(traffic, /ref\.y\s*>\s*105/);

  const merge = fs.readFileSync(path.join(APP_DIR, 'src/merge.js'), 'utf8');
  assert.match(merge, /city-m3-\(cobra\|bollard\|rail-rail\)/);
});
