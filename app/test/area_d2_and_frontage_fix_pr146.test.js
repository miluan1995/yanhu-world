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
  AREA_C_BATCH3_SPECS,
  AREA_D_BATCH1_SPECS,
  AREA_D_BATCH2_SPECS,
  ALL_OUTER_CORRIDOR_SPECS,
  isOuterCorridorOwned,
  extractOuterCorridorRuns,
} from '../src/modules/outer_corridors.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '../..');
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

test('PR #146: AREA_D_BATCH2_SPECS (4) extends ALL_OUTER_CORRIDOR_SPECS to 28', () => {
  assert.equal(AREA_D_BATCH2_SPECS.length, 4);
  assert.ok(
    ALL_OUTER_CORRIDOR_SPECS.length >= AREA_A_CORRIDOR_SPECS.length
      + AREA_B_BATCH1_SPECS.length
      + AREA_B_BATCH2_SPECS.length
      + AREA_C_BATCH1_SPECS.length
      + AREA_C_BATCH2_SPECS.length
      + AREA_C_BATCH3_SPECS.length
      + AREA_D_BATCH1_SPECS.length
      + AREA_D_BATCH2_SPECS.length,
  );
  assert.ok(ALL_OUTER_CORRIDOR_SPECS.length >= 28);

  const byId = new Map(ALL_OUTER_CORRIDOR_SPECS.map((s) => [s.id, s]));
  assert.equal(byId.get('D05_subei_line')?.medianKind, 'green_fence');
  assert.equal(byId.get('D05_subei_line')?.gantries?.length, 1);
  assert.equal(byId.get('D06_yunlin_line')?.streetNameSigns?.length, 1);
  assert.equal(byId.get('D07_houan_hwy')?.sideGuardrail, 'silver_wbeam');
  assert.equal(byId.get('D07_houan_hwy')?.urbanLampsZ, -9200);
  assert.equal(byId.get('D08_fudan_ave')?.lampStyle, 'silver_green_accent_single');
  assert.equal(byId.get('D08_fudan_ave')?.fudanBollards, true);
});

test('PR #146: isOuterCorridorOwned claims all 4 outer ring roads and spares N0 & unverified roads', () => {
  assert.equal(isOuterCorridorOwned('苏北线', -4339.2, -6274.3), true);
  assert.equal(isOuterCorridorOwned('运临线', -2342.5, -200.1), true);
  assert.equal(isOuterCorridorOwned('侯安公路', 5217.4, -8561.6), true);
  assert.equal(isOuterCorridorOwned('复旦大街', -4247.8, -12078.0), true);
  assert.equal(isOuterCorridorOwned('未核验测试路', -9999, -9999), false);
  assert.equal(isOuterCorridorOwned('未核验测试路2', 9999, -9999), false);
  assert.equal(isOuterCorridorOwned('未核验测试路3', 9999, 9999), false);
  assert.equal(isOuterCorridorOwned('河东东街', 1200, -1350), false);
});

test('PR #146: extractOuterCorridorRuns extracts >= 50 samples for all 4 new corridors outside N0', () => {
  const atlas = JSON.parse(read('app/public/data/city_atlas.json'));
  const world = JSON.parse(read('app/public/data/world.json'));
  for (const spec of AREA_D_BATCH2_SPECS) {
    const runs = extractOuterCorridorRuns(atlas.roads, spec, world.extent);
    assert.ok(runs.length > 0, `expected runs for ${spec.id}`);
    const totalSamples = runs.reduce((s, r) => s + r.samples.length, 0);
    assert.ok(totalSamples >= 50, `expected >= 50 samples for ${spec.id}, got ${totalSamples}`);
  }
});

test('PR #146: outer_corridors.js ignores named frontage *辅路 and implements outer ring builders', () => {
  const ocSrc = read('app/src/modules/outer_corridors.js');
  assert.match(ocSrc, /\/辅路\$\/\.test\(s\[5\]\)/);
  assert.match(ocSrc, /mk === 'green_fence'/);
  assert.match(ocSrc, /silver_wbeam/);
  assert.match(ocSrc, /silver_green_accent_single/);
  assert.match(ocSrc, /urbanLampsZ/);
});
