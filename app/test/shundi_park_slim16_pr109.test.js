import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { HERO_CORNER_PLAZAS, HERO_POCKET_PARKS } from '../src/modules/urban_lot_infill.js';
import { pointInPoly2D } from '../src/core/v10_hull.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const APP_DIR = path.resolve(__dirname, '..');

test('PR #109: HERO_CORNER_PLAZAS (5) + HERO_POCKET_PARKS (1) clear of building footprints', () => {
  assert.equal(HERO_CORNER_PLAZAS.length, 5);
  assert.equal(HERO_POCKET_PARKS.length, 1);
  const park = HERO_POCKET_PARKS.find(p => p.id === 'jiefang_hedong_park');
  assert.ok(park, 'missing jiefang_hedong_park');
  assert.equal(park.kind, 'park');

  const bs = JSON.parse(fs.readFileSync(path.join(APP_DIR, 'public/data/buildings.json'), 'utf8')).b;
  for (const hp of [...HERO_CORNER_PLAZAS, ...HERO_POCKET_PARKS]) {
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
        assert.ok(!pointInPoly2D(px, pz, b.p), `plaza ${hp.id} corner (${px.toFixed(1)}, ${pz.toFixed(1)}) hit building ${b.id}`);
      }
    }
  }
});

test('PR #109: veg2 & v10estates defer non-core spawn loads while preserving exports', () => {
  const veg2 = fs.readFileSync(path.join(APP_DIR, 'src/modules/veg2.js'), 'utf8');
  assert.match(veg2, /CORE_PTT_KEYS/);
  assert.match(veg2, /DEFERRED_PTT_KEYS/);
  assert.match(veg2, /export function preloadPttSpecies/);
  assert.match(veg2, /export const PTT_SPECIES/);

  const v10 = fs.readFileSync(path.join(APP_DIR, 'src/modules/v10estates.js'), 'utf8');
  assert.match(v10, /_deferV10AtSpawn/);
  assert.match(v10, /v10Unlocked/);
});

test('PR #109: Shundi garden groves and ground4 mid-range stone joints are wired', () => {
  const dist = fs.readFileSync(path.join(APP_DIR, 'src/district.js'), 'utf8');
  assert.match(dist, /__shundiGardenTrees/);
  assert.doesNotMatch(dist, /normalize\(cross\(dFdx/);

  const g4 = fs.readFileSync(path.join(APP_DIR, 'src/modules/ground4.js'), 'utf8');
  assert.match(g4, /midJoint/);
  assert.match(g4, /midVar/);
  assert.match(g4, /warmSoil/);
  assert.match(g4, /uPatch = g4n/);
  assert.match(g4, /uSlate/);
  assert.match(g4, /uMoss/);
});
