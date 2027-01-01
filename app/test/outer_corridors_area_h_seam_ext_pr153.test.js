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
  AREA_H_SEAM_EXT_SPECS,
  ALL_OUTER_CORRIDOR_SPECS,
  isOuterCorridorOwned,
  extractOuterCorridorRuns,
} from '../src/modules/outer_corridors.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '../..');
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

test('PR #153: AREA_H_SEAM_EXT_SPECS (3) extends ALL_OUTER_CORRIDOR_SPECS to 53 unique corridors', () => {
  assert.equal(AREA_H_SEAM_EXT_SPECS.length, 3);
  assert.ok(
    ALL_OUTER_CORRIDOR_SPECS.length
      >= AREA_A_CORRIDOR_SPECS.length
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
      + AREA_G_FINAL_SPECS.length
      + AREA_H_SEAM_EXT_SPECS.length,
  );
  assert.ok(ALL_OUTER_CORRIDOR_SPECS.length >= 53);

  const ids = ALL_OUTER_CORRIDOR_SPECS.map((s) => s.id);
  assert.equal(new Set(ids).size, ids.length, 'corridor IDs must be unique');

  const byId = new Map(ALL_OUTER_CORRIDOR_SPECS.map((s) => [s.id, s]));
  const h1 = byId.get('H01_hongqi_west_ext');
  assert.ok(h1.bounds.x1 <= -1260, 'H01 must stay disjoint from S06 minX=-1260');
  assert.equal(h1.medianKind, 'double_yellow');
  assert.equal(h1.sideBeltWidth, 0);
  assert.equal(h1.lampStyle, 'silver_y');

  const h2 = byId.get('H02_hedong_west_ext');
  assert.ok(h2.bounds.x1 <= -1646, 'H02 must stay strictly west of Qifengqiao viaduct ramp x=-1646.3');
  assert.equal(h2.medianKind, 'gold_fence');
  assert.equal(h2.lampStyle, 'white_y_lantern');
  assert.equal(h2.gantries?.[0]?.id, 'hedong_west_ext_gantry');

  const h3 = byId.get('H03_binhu_east_ext');
  assert.ok(h3.bounds.x0 >= 2920, 'H03 must stay disjoint from S08 maxX=2920');
  assert.ok(h3.bounds.z1 <= -680, 'H03 must stay well north of Salt Lake Render Gate shoreline');
  assert.equal(h3.warmLamp, true);
  assert.equal(h3.lampStyle, 'charcoal_single_warm');
});

test('PR #153: all 53 corridors extract valid runs outside N0 and H01-H03 stay clear of S06/S07/S08', () => {
  const atlas = JSON.parse(read('app/public/data/city_atlas.json'));
  const world = JSON.parse(read('app/public/data/world.json'));
  const ex = world.extent;
  const ex0 = ex.x0 - 16, ex1 = ex.x1 + 16, ez0 = ex.z0 - 16, ez1 = ex.z1 + 16;

  for (const spec of ALL_OUTER_CORRIDOR_SPECS) {
    const runs = extractOuterCorridorRuns(atlas.roads, spec, ex);
    assert.ok(runs.length >= 1, `expected >= 1 run for ${spec.id}`);
    const totalSamples = runs.reduce((s, r) => s + r.samples.length, 0);
    if (AREA_H_SEAM_EXT_SPECS.includes(spec)) {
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

  assert.equal(isOuterCorridorOwned('红旗西街', -1385.0, 250.0), true);
  assert.equal(isOuterCorridorOwned('河东西街', -1710.0, -454.2), true);
  assert.equal(isOuterCorridorOwned('滨湖大道', 3595.5, -1191.4), true);
  assert.equal(isOuterCorridorOwned('红旗西街', -600, -70), false);
  assert.equal(isOuterCorridorOwned('河东西街', -450, -760), false);
  assert.equal(isOuterCorridorOwned('河东西街', -1214, -575), false);
  assert.equal(isOuterCorridorOwned('滨湖大道', 1500, 600), false);
  assert.equal(isOuterCorridorOwned('未核验测试路', -9999, -9999), false);
});

test('PR #153: sampleOuterY caps __yhSurfaceGroundAt delta at 14 m to reject floating ghost ribbons', () => {
  const ocSrc = read('app/src/modules/outer_corridors.js');
  assert.match(ocSrc, /Number\.isFinite\(sy\) && sy > cy && sy - cy <= 14 \? sy : cy;/);
});
