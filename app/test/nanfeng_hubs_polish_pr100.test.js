import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  NANFENG_CIVIC_OVERRIDES,
  NANFENG_PLAZA_PHANTOM_IDS,
  CHISHEN_N0_HIDE_IDS,
  isLandmarkClearHidden,
} from '../src/core/bldg_sanitise.js';
import { SPOTS } from '../src/core/spot_registry.js';

const ROOT = path.resolve(import.meta.dirname, '..', '..');
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

test('PR #100: Nanfeng phantom boxes & Chishenmiao grazing N0 buildings are hidden via data contract', () => {
  for (const id of ['B05532', 'B05533', 'B05534', 'B05540']) {
    assert.ok(NANFENG_PLAZA_PHANTOM_IDS.has(id));
    assert.equal(isLandmarkClearHidden(id, true), true);
    assert.equal(isLandmarkClearHidden(id, false), false);
  }
  for (const id of ['B07593', 'B07594', 'B07595', 'B07596', 'B07638']) {
    assert.ok(CHISHEN_N0_HIDE_IDS.has(id));
    assert.equal(isLandmarkClearHidden(id, true), true);
  }
  assert.ok(NANFENG_CIVIC_OVERRIDES.B05549, 'Real north civic hall B05549 must have civic limestone override');
  assert.equal(isLandmarkClearHidden('B05549', true), false);
});

test('PR #100: Nanfeng Plaza relocated to true OSM center and 3 transport hubs polished', () => {
  assert.equal(SPOTS.nanfeng.heroTarget.x, 568.3);
  assert.equal(SPOTS.nanfeng.heroTarget.z, -1432.5);
  assert.equal(SPOTS.nanfeng.wx, 568.3);
  assert.equal(SPOTS.nanfeng.wz, -1384.5);

  const lm = read('app/src/modules/citylandmarks.js');
  assert.match(lm, /x:\s*568\.3,\s*\r?\n\s*z:\s*-1432\.5/);
  assert.match(lm, /CylinderGeometry\(62\.0,\s*62\.6/);
  assert.match(lm, /__signLifted\s*=\s*true/);
  assert.match(lm, /StationSignTex/);
  assert.match(lm, /PlazaGranite/);
  assert.match(lm, /NorthStnBollardGlass/);
  assert.match(lm, /StationBollardGlass/);

  const main = read('app/src/main.js');
  assert.match(main, /isLandmarkClearHidden\(/);
});
