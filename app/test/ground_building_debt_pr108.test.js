import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { evaluateSuburbBuilding } from '../src/core/bldg_sanitise.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const APP_DIR = path.resolve(__dirname, '..');

test('PR #108: evaluateSuburbBuilding hides sharp triangle shards and thin slivers while keeping normal buildings', () => {
  // Sharp triangular orphan building (< 240 m^2)
  const tri = [[0, 0], [18, 0], [4, 15]];
  assert.equal(evaluateSuburbBuilding(tri, 12).action, 'hide');

  // Razor-thin sliver
  const sliver = [[0, 0], [2.4, 0], [2.4, 18], [0, 18]];
  assert.equal(evaluateSuburbBuilding(sliver, 10).action, 'hide');

  // Narrow strip overly tall -> cap
  const narrow = [[0, 0], [3.6, 0], [3.6, 15], [0, 15]];
  const capRes = evaluateSuburbBuilding(narrow, 16);
  assert.equal(capRes.action, 'cap');
  assert.ok(capRes.h < 16 && capRes.h >= 6);

  // Normal village / urban rectangular building -> keep
  const normal = [[0, 0], [24, 0], [24, 14], [0, 14]];
  assert.equal(evaluateSuburbBuilding(normal, 18).action, 'keep');
});

test('PR #108: ground4.js neutralizes sandy bare soil while keeping existing shader invariants', () => {
  const g4 = fs.readFileSync(path.join(APP_DIR, 'src/modules/ground4.js'), 'utf8');
  assert.match(g4, /MAIN_MF1/);
  assert.match(g4, /g4Dapple/);
  assert.match(g4, /uPatch = g4n/);
  assert.match(g4, /uSlate/);
  assert.match(g4, /uMoss/);
  assert.match(g4, /warmSoil/);
  assert.match(g4, /soilLawn/);
});

test('PR #108: district/ring/xiezhou wire evaluateSuburbBuilding and preserve NaN-safe ground rules', () => {
  for (const rel of ['src/district.js', 'src/ring.js', 'src/xiezhou.js']) {
    const src = fs.readFileSync(path.join(APP_DIR, rel), 'utf8');
    assert.match(src, /evaluateSuburbBuilding/, `${rel} must use evaluateSuburbBuilding`);
  }
  const dist = fs.readFileSync(path.join(APP_DIR, 'src/district.js'), 'utf8');
  assert.doesNotMatch(dist, /normalize\(cross\(dFdx/);
  assert.match(dist, /fieldCol/);

  const aging = fs.readFileSync(path.join(APP_DIR, 'src/aging.js'), 'utf8');
  assert.match(aging, /plinth/);
  assert.match(aging, /baseAO/);
  assert.match(aging, /coping/);

  const city = fs.readFileSync(path.join(APP_DIR, 'src/city.js'), 'utf8');
  assert.match(city, /atSpawn/);
  assert.match(city, /city-vcw-c8-bay-floor/);
  assert.match(city, /city-band-c7/);
});
