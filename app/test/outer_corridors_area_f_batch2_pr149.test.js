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
  ALL_OUTER_CORRIDOR_SPECS,
  isOuterCorridorOwned,
  extractOuterCorridorRuns,
} from '../src/modules/outer_corridors.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '../..');
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

test('PR #149: AREA_F_BATCH2_SPECS (4) extends ALL_OUTER_CORRIDOR_SPECS to 39 unique corridors', () => {
  assert.equal(AREA_F_BATCH2_SPECS.length, 4);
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
      + AREA_F_BATCH2_SPECS.length,
  );
  assert.ok(ALL_OUTER_CORRIDOR_SPECS.length >= 39);

  const ids = ALL_OUTER_CORRIDOR_SPECS.map((s) => s.id);
  assert.equal(new Set(ids).size, ALL_OUTER_CORRIDOR_SPECS.length, 'corridor IDs must be unique');

  const byId = new Map(ALL_OUTER_CORRIDOR_SPECS.map((s) => [s.id, s]));
  const f5 = byId.get('F05_anyi_rd');
  assert.equal(f5?.roadName, '安邑路');
  assert.equal(f5?.sideBeltWidth, 0);
  assert.equal(f5?.treePalette, 'broadleaf_cypress');

  const f6 = byId.get('F06_simawengong_rd');
  assert.equal(f6?.roadName, '司马温公路');
  assert.equal(f6?.treePalette, 'plane_whitewash_redband');
  assert.equal(f6?.streetNameSigns?.[0]?.id, 'simawengong_sign');

  const f7 = byId.get('F07_yingtai_rd');
  assert.equal(f7?.roadName, '迎太路');
  assert.equal(f7?.medianKind, 'auto_green_or_none_yingtai');
  assert.equal(f7?.warmLamp, true);
  assert.equal(f7?.lampStyle, 'silver_y');

  const f8 = byId.get('F08_peixiang_rd');
  assert.equal(f8?.roadName, '裵相路');
  assert.equal(f8?.displayName, '裴相路');
  assert.equal(f8?.treePalette, 'cedar_broadleaf');
  assert.equal(f8?.streetNameSigns?.[0]?.id, 'peixiang_sign');
});

test('PR #149: all 39 corridors extract valid runs outside N0 and F05-F08 extract >= 20 samples', () => {
  const atlas = JSON.parse(read('app/public/data/city_atlas.json'));
  const world = JSON.parse(read('app/public/data/world.json'));
  const ex = world.extent;
  const ex0 = ex.x0 - 16, ex1 = ex.x1 + 16, ez0 = ex.z0 - 16, ez1 = ex.z1 + 16;

  for (const spec of ALL_OUTER_CORRIDOR_SPECS) {
    const runs = extractOuterCorridorRuns(atlas.roads, spec, ex);
    assert.ok(runs.length >= 1, `expected >= 1 run for ${spec.id}`);
    const totalSamples = runs.reduce((s, r) => s + r.samples.length, 0);
    if (AREA_F_BATCH2_SPECS.includes(spec)) {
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

  assert.equal(isOuterCorridorOwned('安邑路', 5700.6, -4780.6), true);
  assert.equal(isOuterCorridorOwned('司马温公路', 6804.1, -8882.5), true);
  assert.equal(isOuterCorridorOwned('迎太路', 2480.5, -4340.5), true);
  assert.equal(isOuterCorridorOwned('裵相路', 6279.1, -8579.4), true);
  assert.equal(isOuterCorridorOwned('河东东街', 1200, -1350), false);
  assert.equal(isOuterCorridorOwned('未核验测试路', -9999, -9999), false);
});

test('PR #149: outer_corridors handles auto_green_or_none_yingtai and plane_whitewash_redband with reused mats.redDeck', () => {
  const ocSrc = read('app/src/modules/outer_corridors.js');
  assert.match(ocSrc, /spec\.medianKind === 'auto_green_or_none_yingtai'/);
  assert.match(ocSrc, /spec\.treePalette === 'plane_whitewash_redband'/);
  assert.match(ocSrc, /addMerged\(gRedBand,\s*mats\.redDeck\);/);
  assert.match(ocSrc, /const sideW = Number\.isFinite\(spec\.sideBeltWidth\) \? spec\.sideBeltWidth : 2\.4;/);
});
