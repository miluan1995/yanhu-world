import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  ALL_OUTER_CORRIDOR_SPECS,
  AREA_I_COMMUNITY_SPECS,
  createOuterRoadTreeClearFn,
  isNearOuterGantry,
} from '../src/modules/outer_corridors.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '../..');
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

test('PR #163: isNearOuterGantry clears lamp poles within 22m of outer gantries', () => {
  const byId = new Map(ALL_OUTER_CORRIDOR_SPECS.map((s) => [s.id, s]));
  const e2 = byId.get('E02_hedong_east_ext');
  const h4 = byId.get('H04_gongnong_st');

  assert.equal(isNearOuterGantry(e2, 2574.9, -1891.4, 22), true, 'Hedong foreground lamp pole (d=20m)');
  assert.equal(isNearOuterGantry(e2, 2604.9, -1902.4, 22), true, 'Hedong rear lamp pole (d=12m)');
  assert.equal(isNearOuterGantry(h4, -909.3, -2211.7, 28), true, 'Gongnong gantry lamp pole (d=6.1m)');
  assert.equal(isNearOuterGantry(h4, -939.1, -2201.3, 28), true, 'Gongnong foreground approach pole (d=25.5m)');
  assert.equal(isNearOuterGantry(e2, 2553.6, -1898.3, 28), false, '40m west of Hedong gantry stays lit');
  assert.equal(isNearOuterGantry({ id: 'no_gantry' }, 0, 0, 22), false, 'spec without gantries returns false');
});

test('PR #163: Area I narrow 9m streets dedupe broadleaf canopies and shift Harvard sparse trees outward', () => {
  const byId = new Map(AREA_I_COMMUNITY_SPECS.map((s) => [s.id, s]));
  assert.equal(byId.get('I05_shangye_st')?.treePalette, 'none');
  assert.equal(byId.get('I06_shangye_west_st')?.treePalette, 'none');
  assert.ok((byId.get('I04_harvard_ave')?.treeExtraOffset || 0) >= 1.0, 'I04 treeExtraOffset must be >= 1.0');
});

test('PR #163: createOuterRoadTreeClearFn clears Harvard Ave overhanging willow while sparing N0/Salt Lake/parcels', () => {
  const atlas = JSON.parse(read('app/public/data/city_atlas.json'));
  const world = JSON.parse(read('app/public/data/world.json'));
  const clearFn = createOuterRoadTreeClearFn(atlas.roads, world.extent);

  assert.equal(clearFn(4050.9, -9473.6), true, 'Harvard Ave green-belt weeping willow trunk (5.33m off center)');
  assert.equal(clearFn(4359.6, -10528.7), true, 'Shangye St overhanging sidewalk tree (5.43m off center)');
  assert.equal(clearFn(0, 0), false, 'N0 core untouched');
  assert.equal(clearFn(1946.4, 2565.3), false, 'Salt Lake untouched');
  assert.equal(clearFn(3100, -2843), false, 'off-road parcel untouched');
});

test('PR #163: outer_corridors source enforces gantry pool_only, red bike-lane offset, and treeExtraOffset', () => {
  const src = read('app/src/modules/outer_corridors.js');
  assert.match(src, /isNearOuterGantry\(spec,\s*mx,\s*mz,\s*28\)\s*\?\s*'pool_only'/);
  assert.match(src, /a\.outerOffset - 1\.10/);
  assert.match(src, /a\.outerOffset - 2\.20/);
  assert.match(src, /spec\.treeExtraOffset \|\| 0/);
});
