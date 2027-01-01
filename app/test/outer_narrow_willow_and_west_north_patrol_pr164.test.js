import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  ALL_OUTER_CORRIDOR_SPECS,
  createOuterRoadTreeClearFn,
} from '../src/modules/outer_corridors.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '../..');
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

test('PR #164: createOuterRoadTreeClearFn clears overhanging willows on narrow <=11m outer corridors', () => {
  const atlas = JSON.parse(read('app/public/data/city_atlas.json'));
  const world = JSON.parse(read('app/public/data/world.json'));
  const clearFn = createOuterRoadTreeClearFn(atlas.roads, world.extent);

  assert.equal(clearFn(-2065.1, -3579.8), true, 'H05 老运临路 overhanging willow');
  assert.equal(clearFn(5494.4, -4943.2), true, 'F05 安邑路 overhanging willow');
  assert.equal(clearFn(3111.2, -1778.9), true, 'H06 步青路 overhanging willow');
  assert.equal(clearFn(6655.0, -9905.8), true, 'G05 花园西街 overhanging willow');
  assert.equal(clearFn(-1633.3, 353.5), true, 'H01 红旗西街 overhanging willow');

  assert.equal(clearFn(0, 0), false, 'N0 core untouched');
  assert.equal(clearFn(1946.4, 2565.3), false, 'Salt Lake untouched');
  assert.equal(clearFn(3100, -2843), false, 'off-road parcel untouched');
});

test('PR #164: 6 patrol corridors add 6 reflective streetNameSigns (>=32) and 2 busShelters (>=17)', () => {
  assert.equal(ALL_OUTER_CORRIDOR_SPECS.length, 64);
  const allSigns = ALL_OUTER_CORRIDOR_SPECS.flatMap((s) => s.streetNameSigns || []);
  const allShelters = ALL_OUTER_CORRIDOR_SPECS.flatMap((s) => s.busShelters || []);
  const allGantries = ALL_OUTER_CORRIDOR_SPECS.flatMap((s) => s.gantries || []);

  assert.ok(allSigns.length >= 32, `expected >= 32 streetNameSigns, got ${allSigns.length}`);
  assert.ok(allShelters.length >= 17, `expected >= 17 busShelters, got ${allShelters.length}`);
  assert.ok(allGantries.length >= 13, `expected >= 13 gantries, got ${allGantries.length}`);

  const signIds = new Set(allSigns.map((x) => x.id));
  for (const id of ['renmin_n_sign', 'tiaoshan_st_sign', 'shenghui_s_sign', 'kangjie_n_sign', 'hedong_w_sign', 'laoyunlin_rd_sign']) {
    assert.ok(signIds.has(id), `missing streetNameSign ${id}`);
  }
  const shelterIds = new Set(allShelters.map((x) => x.id));
  for (const id of ['tiaoshan_west_bus', 'shenghui_s_bus']) {
    assert.ok(shelterIds.has(id), `missing busShelter ${id}`);
  }
});

test('PR #164: outer_corridors source applies systemic narrow-road willow clearance', () => {
  const src = read('app/src/modules/outer_corridors.js');
  assert.match(src, /a\.outerOffset <= 5\.5 \? 1\.4 : 0\.3/);
});
