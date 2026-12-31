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
  AREA_E_FINAL_SPECS,
  AREA_F_BATCH1_SPECS,
  AREA_F_BATCH2_SPECS,
  AREA_G_BATCH1_SPECS,
  AREA_G_BATCH2_SPECS,
  ALL_OUTER_CORRIDOR_SPECS,
  isOuterCorridorOwned,
  extractOuterCorridorRuns,
} from '../src/modules/outer_corridors.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '../..');
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

test('PR #151: AREA_G_BATCH2_SPECS (4) extends ALL_OUTER_CORRIDOR_SPECS to 47 unique corridors', () => {
  assert.equal(AREA_G_BATCH2_SPECS.length, 4);
  assert.ok(
    ALL_OUTER_CORRIDOR_SPECS.length >=
    AREA_A_CORRIDOR_SPECS.length
      + AREA_B_BATCH1_SPECS.length
      + AREA_B_BATCH2_SPECS.length
      + AREA_C_BATCH1_SPECS.length
      + AREA_C_BATCH2_SPECS.length
      + AREA_C_BATCH3_SPECS.length
      + AREA_D_BATCH1_SPECS.length
      + AREA_D_BATCH2_SPECS.length
      + AREA_E_FINAL_SPECS.length
      + AREA_F_BATCH1_SPECS.length
      + AREA_F_BATCH2_SPECS.length
      + AREA_G_BATCH1_SPECS.length
      + AREA_G_BATCH2_SPECS.length,
  );
  assert.ok(ALL_OUTER_CORRIDOR_SPECS.length >= 47);

  const ids = ALL_OUTER_CORRIDOR_SPECS.map((s) => s.id);
  assert.equal(new Set(ids).size, ALL_OUTER_CORRIDOR_SPECS.length, 'corridor IDs must be unique');

  const byId = new Map(ALL_OUTER_CORRIDOR_SPECS.map((s) => [s.id, s]));
  const g5 = byId.get('G05_huayuan_west_st');
  assert.equal(g5?.roadName, '花园西街');
  assert.equal(g5?.sideBeltWidth, 0);
  assert.equal(g5?.treePalette, 'plane_whitewash_sparse');

  const g6 = byId.get('G06_weisi_rd');
  assert.equal(g6?.roadName, '纬四路');
  assert.equal(g6?.medianKind, 'double_yellow');
  assert.equal(g6?.forceCenterYellow, true);
  assert.equal(g6?.sideBeltWidth, 0);

  const g7 = byId.get('G07_yongle_st');
  assert.equal(g7?.roadName, '永乐街');
  assert.equal(g7?.medianKind, 'double_yellow');
  assert.equal(g7?.sideBeltWidth, 2.2);
  assert.equal(g7?.yellowBollards, true);
  assert.equal(g7?.lampStyle, 'silver_y');

  const g8 = byId.get('G08_leida_st');
  assert.equal(g8?.roadName, '雷达街');
  assert.equal(g8?.sideBeltWidth, 0);
  assert.equal(g8?.lampStyle, 'silver_y');
  assert.equal(g8?.treePalette, 'broadleaf_cypress');
});

test('PR #151: all 47 corridors extract valid runs outside N0 and G05-G08 extract >= 20 samples', () => {
  const atlas = JSON.parse(read('app/public/data/city_atlas.json'));
  const world = JSON.parse(read('app/public/data/world.json'));
  const ex = world.extent;
  const ex0 = ex.x0 - 16, ex1 = ex.x1 + 16, ez0 = ex.z0 - 16, ez1 = ex.z1 + 16;

  for (const spec of ALL_OUTER_CORRIDOR_SPECS) {
    const runs = extractOuterCorridorRuns(atlas.roads, spec, ex);
    assert.ok(runs.length >= 1, `expected >= 1 run for ${spec.id}`);
    const totalSamples = runs.reduce((s, r) => s + r.samples.length, 0);
    if (AREA_G_BATCH2_SPECS.includes(spec)) {
      assert.ok(totalSamples >= 20, `expected >= 20 samples for ${spec.id}, got ${totalSamples}`);
    } else {
      assert.ok(totalSamples >= 2, `expected >= 2 samples for ${spec.id}, got ${totalSamples}`);
    }
    for (const r of runs) {
      for (const s of r.samples) {
        const insideN0 = s.x >= ex0 && s.x <= ex1 && s.z >= ez0 && s.z <= ez1;
        assert.equal(insideN0, false, `${spec.id} sample (${s.x}, ${s.z}) leaked inside N0`);
      }
    }
  }

  assert.equal(isOuterCorridorOwned('花园西街', 6047.7, -9525.0), true);
  assert.equal(isOuterCorridorOwned('纬四路', 3256.7, -7970.2), true);
  assert.equal(isOuterCorridorOwned('永乐街', 962.1, -4223.6), true);
  assert.equal(isOuterCorridorOwned('雷达街', 3789.2, -10008.1), true);
  assert.equal(isOuterCorridorOwned('河东东街', 1200, -1350), false);
  assert.equal(isOuterCorridorOwned('未核验测试路', -9999, -9999), false);
});
