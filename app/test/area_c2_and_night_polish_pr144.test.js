import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  AREA_A_CORRIDOR_SPECS,
  AREA_B_BATCH1_SPECS,
  AREA_B_BATCH2_SPECS,
  AREA_C_BATCH1_SPECS,
  AREA_C_BATCH2_SPECS,
  ALL_OUTER_CORRIDOR_SPECS,
  isOuterCorridorOwned,
  extractOuterCorridorRuns,
} from '../src/modules/outer_corridors.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '../..');
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

test('PR #144: AREA_C_BATCH2_SPECS (3) extends ALL_OUTER_CORRIDOR_SPECS to 16', () => {
  assert.equal(AREA_C_BATCH2_SPECS.length, 3);
  assert.equal(
    ALL_OUTER_CORRIDOR_SPECS.length,
    AREA_A_CORRIDOR_SPECS.length
      + AREA_B_BATCH1_SPECS.length
      + AREA_B_BATCH2_SPECS.length
      + AREA_C_BATCH1_SPECS.length
      + AREA_C_BATCH2_SPECS.length,
  );
  assert.equal(ALL_OUTER_CORRIDOR_SPECS.length, 16);

  const byId = new Map(ALL_OUTER_CORRIDOR_SPECS.map((s) => [s.id, s]));
  assert.equal(byId.get('C04_xueyuan_north_rd')?.lampStyle, 'silver_single_led');
  assert.equal(byId.get('C04_xueyuan_north_rd')?.medianKind, 'split_xueyuan_n_gold_north_green');
  assert.equal(byId.get('C05_anyi_west_rd')?.sideGuardrail, 'gold_side_fence');
  assert.equal(byId.get('C05_anyi_west_rd')?.gantries?.length, 1);
  assert.equal(byId.get('C06_liuhe_east_rd')?.medianKind, 'liuhe_median');
  assert.equal(byId.get('C06_liuhe_east_rd')?.hvPylons, true);
});

test('PR #144: isOuterCorridorOwned claims all 3 Area C batch 2 corridors and spares N0 & unverified roads', () => {
  assert.equal(isOuterCorridorOwned('学苑北路', 859.6, -6000.3), true);
  assert.equal(isOuterCorridorOwned('安邑西路', 2844.8, -6915.0), true);
  assert.equal(isOuterCorridorOwned('柳河东路', 4883.3, -9764.4), true);
  assert.equal(isOuterCorridorOwned('圣惠路', -2600, -3000), false);
  assert.equal(isOuterCorridorOwned('环城北路', -5000, -7800), false);
  assert.equal(isOuterCorridorOwned('河东东街', 1200, -1350), false);
});

test('PR #144: extractOuterCorridorRuns extracts >= 50 samples for all 3 new corridors outside N0', () => {
  const atlas = JSON.parse(read('app/public/data/city_atlas.json'));
  const world = JSON.parse(read('app/public/data/world.json'));
  for (const spec of AREA_C_BATCH2_SPECS) {
    const runs = extractOuterCorridorRuns(atlas.roads, spec, world.extent);
    assert.ok(runs.length > 0, `expected runs for ${spec.id}`);
    const totalSamples = runs.reduce((s, r) => s + r.samples.length, 0);
    assert.ok(totalSamples >= 50, `expected >= 50 samples for ${spec.id}, got ${totalSamples}`);
  }
});

test('PR #144: outer_corridors.js uses 4-direction samplePoolY and wide-expressway cReach', () => {
  const ocSrc = read('app/src/modules/outer_corridors.js');
  assert.match(ocSrc, /const nx = -az,\s*nz = ax;/);
  assert.match(ocSrc, /Math\.min\(top,\s*y0\s*\+\s*0\.24\)/);
  assert.match(ocSrc, /const wideCenter = a\.sep >= 15;/);
  assert.match(ocSrc, /const cReach = wideCenter/);
});
