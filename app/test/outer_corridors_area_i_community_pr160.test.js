import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  ALL_OUTER_CORRIDOR_SPECS,
  AREA_I_COMMUNITY_SPECS,
  createOuterRoadTreeClearFn,
  extractOuterCorridorRuns,
  isOuterCorridorOwned,
} from '../src/modules/outer_corridors.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '../..');
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

test('PR #160: AREA_I_COMMUNITY_SPECS (6) extends ALL_OUTER_CORRIDOR_SPECS to 64 unique corridors', () => {
  assert.equal(AREA_I_COMMUNITY_SPECS.length, 6);
  assert.equal(ALL_OUTER_CORRIDOR_SPECS.length, 64);
  const ids = ALL_OUTER_CORRIDOR_SPECS.map((s) => s.id);
  assert.equal(new Set(ids).size, 64, 'corridor IDs must be unique');

  const byId = new Map(ALL_OUTER_CORRIDOR_SPECS.map((s) => [s.id, s]));
  const i1 = byId.get('I01_huochang_west_rd');
  assert.ok(i1?.viaductCuts?.length >= 1, 'I01_huochang_west_rd must declare viaductCuts');
  assert.deepEqual(i1.viaductCuts[0], [-1572, -488, -1340, -545, 22]);
});

test('PR #160: isOuterCorridorOwned claims all 6 final community streets while sparing N0', () => {
  assert.equal(isOuterCorridorOwned('货场西路', -1570.1, -518.2), true);
  assert.equal(isOuterCorridorOwned('形意路', 4030.0, -3560.0), true);
  assert.equal(isOuterCorridorOwned('晨光路', 4018.3, -2957.0), true);
  assert.equal(isOuterCorridorOwned('哈佛大道', 3995.1, -9443.3), true);
  assert.equal(isOuterCorridorOwned('商业街', 4355.0, -10520.0), true);
  assert.equal(isOuterCorridorOwned('商业西街', 4230.0, -10470.0), true);
  assert.equal(isOuterCorridorOwned('解放北路', 0, 0), false, 'N0 core untouched');
});

test('PR #160: extractOuterCorridorRuns extracts valid samples outside N0 for all 6 new streets', () => {
  const atlas = JSON.parse(read('app/public/data/city_atlas.json'));
  const world = JSON.parse(read('app/public/data/world.json'));
  const byId = new Map(ALL_OUTER_CORRIDOR_SPECS.map((s) => [s.id, s]));

  const minSamples = {
    I01_huochang_west_rd: 20,
    I02_xingyi_rd: 30,
    I03_chenguang_rd: 25,
    I04_harvard_ave: 25,
    I05_shangye_st: 25,
    I06_shangye_west_st: 25,
  };
  for (const [id, minN] of Object.entries(minSamples)) {
    const runs = extractOuterCorridorRuns(atlas.roads, byId.get(id), world.extent);
    const total = runs.reduce((acc, r) => acc + r.samples.length, 0);
    assert.ok(total >= minN, `${id} expected >= ${minN} samples, got ${total}`);
  }
});

test('PR #160: createOuterRoadTreeClearFn clears mid-lane trees on all 6 new streets while sparing N0 and Salt Lake', () => {
  const atlas = JSON.parse(read('app/public/data/city_atlas.json'));
  const world = JSON.parse(read('app/public/data/world.json'));
  const clearFn = createOuterRoadTreeClearFn(atlas.roads, world.extent);

  assert.equal(clearFn(-1555.7, -524.2), true, '货场西路');
  assert.equal(clearFn(4042.4, -3551.0), true, '形意路');
  assert.equal(clearFn(4022.0, -2950.8), true, '晨光路');
  assert.equal(clearFn(4015.0, -9452.1), true, '哈佛大道');
  assert.equal(clearFn(4355.2, -10525.2), true, '商业街');
  assert.equal(clearFn(4229.7, -10474.2), true, '商业西街');

  assert.equal(clearFn(0, 0), false, 'N0 core untouched');
  assert.equal(clearFn(1946.4, 2565.3), false, 'Salt Lake untouched');
});
