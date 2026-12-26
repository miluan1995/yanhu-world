import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { HERO_CORNER_PLAZAS } from '../src/modules/urban_lot_infill.js';
import { CORE_BOUNDS, selectCoreShopFrontages } from '../src/modules/core_streetscape.js';
import { pointInPoly2D } from '../src/core/v10_hull.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const APP_DIR = path.resolve(__dirname, '..');

test('PR #107: HERO_CORNER_PLAZAS has 5 core corner pocket plazas clear of building footprints', () => {
  assert.equal(HERO_CORNER_PLAZAS.length, 5);
  const ids = new Set(HERO_CORNER_PLAZAS.map(p => p.id));
  for (const id of [
    'jiefang_hongqi_corner',
    'jiefang_hedong_corner',
    'renmin_hedong_corner',
    'renmin_hongqi_corner',
    'renmin_yudu_corner',
  ]) {
    assert.ok(ids.has(id), `missing plaza ${id}`);
  }
  const bs = JSON.parse(fs.readFileSync(path.join(APP_DIR, 'public/data/buildings.json'), 'utf8')).b;
  for (const hp of HERO_CORNER_PLAZAS) {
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

test('PR #107: CORE_BOUNDS covers Hedong St & Renmin South Rd with >= 360 shopfront bays', () => {
  assert.ok(CORE_BOUNDS.x1 >= 1200 && CORE_BOUNDS.z0 <= -1400);
  const roads = JSON.parse(fs.readFileSync(path.join(APP_DIR, 'public/data/roads.json'), 'utf8'));
  const buildings = JSON.parse(fs.readFileSync(path.join(APP_DIR, 'public/data/buildings.json'), 'utf8')).b;
  const bays = selectCoreShopFrontages({ buildings, roads });
  assert.ok(bays.length >= 360, `expected >= 360 shop bays across expanded core, got ${bays.length}`);
  const hasEast = bays.some(b => b.x > 650 && b.z < -600);
  assert.ok(hasEast, 'expected shopfront bays along Renmin South / Hedong East corridor');
});

test('PR #107: city.js preserves shader cache keys while adding sky-reflective glass and roof variation', () => {
  const src = fs.readFileSync(path.join(APP_DIR, 'src/city.js'), 'utf8');
  assert.match(src, /city-vcw-c8-bay-floor/);
  assert.match(src, /bandMat\.userData\.hookKey\s*=\s*'city-band-c7'/);
  assert.match(src, /glassCol\s*=\s*mix\(vec3\(0\.26,\s*0\.34,\s*0\.44\)/);
  assert.match(src, /mullion/);
  assert.match(src, /roofCol/);
});
