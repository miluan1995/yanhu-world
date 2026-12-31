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
  AREA_G_FINAL_SPECS,
  ALL_OUTER_CORRIDOR_SPECS,
  isOuterCorridorOwned,
  extractOuterCorridorRuns,
} from '../src/modules/outer_corridors.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '../..');
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

test('PR #152: AREA_G_FINAL_SPECS (3) reaches the 50 unique outer corridor milestone', () => {
  assert.equal(AREA_G_FINAL_SPECS.length, 3);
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
      + AREA_G_BATCH2_SPECS.length
      + AREA_G_FINAL_SPECS.length,
  );
  assert.ok(ALL_OUTER_CORRIDOR_SPECS.length >= 50);

  const ids = ALL_OUTER_CORRIDOR_SPECS.map((s) => s.id);
  assert.equal(new Set(ids).size, ALL_OUTER_CORRIDOR_SPECS.length, 'corridor IDs must be unique');

  const byId = new Map(ALL_OUTER_CORRIDOR_SPECS.map((s) => [s.id, s]));
  const g9 = byId.get('G09_kudong_rd');
  assert.equal(g9?.roadName, '库东路');
  assert.equal(g9?.sideGuardrail, 'charcoal_low_rail');
  assert.equal(g9?.yellowBollards, true);
  assert.equal(g9?.lampStyle, 'charcoal_single_led');

  const g10 = byId.get('G10_guanghua_rd');
  assert.equal(g10?.roadName, '光华路');
  assert.equal(g10?.sideBeltWidth, 0);
  assert.equal(g10?.lampStyle, 'silver_single_led');

  const g11 = byId.get('G11_mianbei_st');
  assert.equal(g11?.roadName, '棉北街');
  assert.equal(g11?.medianKind, 'double_yellow');
  assert.equal(g11?.warmLamp, true);
  assert.equal(g11?.treePalette, 'none');
  assert.equal(g11?.gantries?.[0]?.id, 'mianbei_huanghe_nightmarket_arch');
  assert.equal(g11?.gantries?.[0]?.style, 'nightmarket_red');
});

test('PR #152: all 50 corridors extract valid runs outside N0 and G09-G11 extract >= 20 samples', () => {
  const atlas = JSON.parse(read('app/public/data/city_atlas.json'));
  const world = JSON.parse(read('app/public/data/world.json'));
  const ex = world.extent;
  const ex0 = ex.x0 - 16, ex1 = ex.x1 + 16, ez0 = ex.z0 - 16, ez1 = ex.z1 + 16;

  for (const spec of ALL_OUTER_CORRIDOR_SPECS) {
    const runs = extractOuterCorridorRuns(atlas.roads, spec, ex);
    assert.ok(runs.length >= 1, `expected >= 1 run for ${spec.id}`);
    const totalSamples = runs.reduce((s, r) => s + r.samples.length, 0);
    if (AREA_G_FINAL_SPECS.includes(spec)) {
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

  assert.equal(isOuterCorridorOwned('库东路', 2431.7, -6368.6), true);
  assert.equal(isOuterCorridorOwned('光华路', 6325.6, -4536.8), true);
  assert.equal(isOuterCorridorOwned('棉北街', -256.0, -3755.3), true);
  assert.equal(isOuterCorridorOwned('河东东街', 1200, -1350), false);
  assert.equal(isOuterCorridorOwned('未核验测试路', -9999, -9999), false);
});

test('PR #152: outer_corridors supports treePalette none and nightmarket_red archway reusing mats.shelterRed', () => {
  const ocSrc = read('app/src/modules/outer_corridors.js');
  assert.match(ocSrc, /spec\.treePalette !== 'none' && i % treeStride === 1/);
  assert.match(ocSrc, /const isRedArch = gt\.style === 'nightmarket_red';/);
  assert.match(ocSrc, /isRedArch \? mats\.shelterRed : mats\.silverPole/);
});
