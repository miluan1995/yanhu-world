import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  ALL_OUTER_CORRIDOR_SPECS,
  AREA_H_FINAL_SPECS,
  extractOuterCorridorRuns,
  isOuterCorridorOwned,
} from '../src/modules/outer_corridors.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '../..');
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

test('PR #156: AREA_H_FINAL_SPECS (5) extends ALL_OUTER_CORRIDOR_SPECS to 58 unique corridors', () => {
  assert.equal(AREA_H_FINAL_SPECS.length, 5);
  assert.ok(ALL_OUTER_CORRIDOR_SPECS.length >= 58);
  const ids = ALL_OUTER_CORRIDOR_SPECS.map((s) => s.id);
  assert.equal(new Set(ids).size, ids.length, 'corridor IDs must be unique');

  const byId = new Map(ALL_OUTER_CORRIDOR_SPECS.map((s) => [s.id, s]));
  const h4 = byId.get('H04_gongnong_st');
  assert.ok(h4?.viaductCuts?.length >= 1, 'H04_gongnong_st must declare viaductCuts');
  assert.deepEqual(h4.viaductCuts[0], [-355, -2409, -875, -2224, 18]);

  const e5 = byId.get('E05_puan_st');
  assert.ok(e5.bounds.x0 <= 1600 && e5.bounds.z1 >= -2510, 'E05_puan_st must extend west to 槐东路');
});

test('PR #156: isOuterCorridorOwned claims all 5 final outer streets and extended 辅安街 west while sparing N0', () => {
  assert.equal(isOuterCorridorOwned('工农街', -930.0, -2208.0), true);
  assert.equal(isOuterCorridorOwned('老运临路', -1535.2, -3155.9), true);
  assert.equal(isOuterCorridorOwned('步青路', 2840.0, -2370.0), true);
  assert.equal(isOuterCorridorOwned('钢材中路', 5502.9, -8088.8), true);
  assert.equal(isOuterCorridorOwned('兴源街', -1100.0, -2890.0), true);
  assert.equal(isOuterCorridorOwned('辅安街', 1940.0, -2710.0), true);
  assert.equal(isOuterCorridorOwned('解放北路', 0, 0), false, 'N0 core untouched');
});

test('PR #156: extractOuterCorridorRuns extracts valid samples outside N0 for all 5 new streets & E05 west', () => {
  const atlas = JSON.parse(read('app/public/data/city_atlas.json'));
  const world = JSON.parse(read('app/public/data/world.json'));
  const byId = new Map(ALL_OUTER_CORRIDOR_SPECS.map((s) => [s.id, s]));

  const minSamples = {
    H04_gongnong_st: 15,
    H05_laoyunlin_rd: 80,
    H06_buqing_rd: 60,
    H07_gangcai_mid_rd: 30,
    H08_xingyuan_st: 20,
  };
  for (const [id, minN] of Object.entries(minSamples)) {
    const runs = extractOuterCorridorRuns(atlas.roads, byId.get(id), world.extent);
    const total = runs.reduce((acc, r) => acc + r.samples.length, 0);
    assert.ok(total >= minN, `${id} expected >= ${minN} samples, got ${total}`);
  }

  const e5Runs = extractOuterCorridorRuns(atlas.roads, byId.get('E05_puan_st'), world.extent);
  const e5MinX = Math.min(...e5Runs.flatMap((r) => r.samples.map((s) => s.x)));
  assert.ok(e5MinX < 1700, `E05_puan_st west should reach x < 1700, got ${e5MinX.toFixed(1)}`);
});

test('PR #156: outer_corridors raises wide green_belt turf bed to eliminate residual seam white square', () => {
  const ocSrc = read('app/src/modules/outer_corridors.js');
  assert.match(ocSrc, /addBox\(gCurb,\s*curbW,\s*0\.18,\s*hSeg \+ 0\.35,\s*gx,\s*y \+ 0\.09,\s*gz/);
  assert.match(ocSrc, /addBox\(gHedge,\s*Math\.max\(1\.2,\s*curbW - 0\.36\),\s*0\.18,\s*hSeg \+ 0\.32,\s*gx,\s*y \+ 0\.19,\s*gz/);
});
