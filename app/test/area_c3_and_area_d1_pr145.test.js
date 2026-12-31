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
  ALL_OUTER_CORRIDOR_SPECS,
  isOuterCorridorOwned,
  extractOuterCorridorRuns,
} from '../src/modules/outer_corridors.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '../..');
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

test('PR #145: AREA_C_BATCH3_SPECS (4) and AREA_D_BATCH1_SPECS (4) extend ALL_OUTER_CORRIDOR_SPECS to 24', () => {
  assert.equal(AREA_C_BATCH3_SPECS.length, 4);
  assert.equal(AREA_D_BATCH1_SPECS.length, 4);
  assert.ok(
    ALL_OUTER_CORRIDOR_SPECS.length >= AREA_A_CORRIDOR_SPECS.length
      + AREA_B_BATCH1_SPECS.length
      + AREA_B_BATCH2_SPECS.length
      + AREA_C_BATCH1_SPECS.length
      + AREA_C_BATCH2_SPECS.length
      + AREA_C_BATCH3_SPECS.length
      + AREA_D_BATCH1_SPECS.length,
  );
  assert.ok(ALL_OUTER_CORRIDOR_SPECS.length >= 24);

  const byId = new Map(ALL_OUTER_CORRIDOR_SPECS.map((s) => [s.id, s]));
  assert.equal(byId.get('C07_yudu_east_ext')?.treePalette, 'plane_whitewash_cedar');
  assert.equal(byId.get('C08_taozhugong_st')?.hvPylons, true);
  assert.equal(byId.get('C09_yingbin_st')?.lampStyle, 'charcoal_single_warm');
  assert.equal(byId.get('C10_weifeng_st')?.lampStyle, 'charcoal_single_lantern');
  assert.equal(byId.get('D01_shenghui_rd')?.gantries?.length, 1);
  assert.equal(byId.get('D02_shenghui_south_rd')?.yellowBollards, true);
  assert.equal(byId.get('D03_huancheng_north_rd')?.medianKind, 'white_fence');
  assert.equal(byId.get('D03_huancheng_north_rd')?.lampStyle, 'white_y_lantern');
  assert.equal(byId.get('D04_gongnong_west_st')?.treePalette, 'broadleaf_pit');
});

test('PR #145: isOuterCorridorOwned claims all 8 new Area C/D corridors and spares N0 & unverified roads', () => {
  assert.equal(isOuterCorridorOwned('禹都东街', 2220, -3420), true);
  assert.equal(isOuterCorridorOwned('陶朱公街', 5740, -8636), true);
  assert.equal(isOuterCorridorOwned('迎宾街', -1327, -8571), true);
  assert.equal(isOuterCorridorOwned('魏风街', 3346, -2823), true);
  assert.equal(isOuterCorridorOwned('圣惠路', -2890, -3205), true);
  assert.equal(isOuterCorridorOwned('圣惠南路', -1402, 961), true);
  assert.equal(isOuterCorridorOwned('环城北路', -4629, -7969), true);
  assert.equal(isOuterCorridorOwned('工农西街', -1599, -1965), true);
  assert.equal(isOuterCorridorOwned('未核验测试路', -9999, -9999), false);
  assert.equal(isOuterCorridorOwned('未核验测试路2', 9999, -9999), false);
  assert.equal(isOuterCorridorOwned('未核验测试路3', 9999, 9999), false);
  assert.equal(isOuterCorridorOwned('河东东街', 1200, -1350), false);
});

test('PR #145: extractOuterCorridorRuns extracts >= 50 samples for all 8 new corridors outside N0', () => {
  const atlas = JSON.parse(read('app/public/data/city_atlas.json'));
  const world = JSON.parse(read('app/public/data/world.json'));
  for (const spec of [...AREA_C_BATCH3_SPECS, ...AREA_D_BATCH1_SPECS]) {
    const runs = extractOuterCorridorRuns(atlas.roads, spec, world.extent);
    assert.ok(runs.length > 0, `expected runs for ${spec.id}`);
    const totalSamples = runs.reduce((s, r) => s + r.samples.length, 0);
    assert.ok(totalSamples >= 50, `expected >= 50 samples for ${spec.id}, got ${totalSamples}`);
  }
});

test('PR #145: outer_corridors.js defines lanternRed, white_fence, charcoal_single_lantern & white_y_lantern', () => {
  const ocSrc = read('app/src/modules/outer_corridors.js');
  assert.match(ocSrc, /lanternRed:/);
  assert.match(ocSrc, /mk === 'white_fence'/);
  assert.match(ocSrc, /charcoal_single_lantern/);
  assert.match(ocSrc, /white_y_lantern/);
});
