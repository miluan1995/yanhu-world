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
  ALL_OUTER_CORRIDOR_SPECS,
  filterCompactKeepouts,
  isOuterCorridorOwned,
  extractOuterCorridorRuns,
} from '../src/modules/outer_corridors.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '../..');
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

test('PR #150: AREA_G_BATCH1_SPECS (4) extends ALL_OUTER_CORRIDOR_SPECS to 43 unique corridors', () => {
  assert.equal(AREA_G_BATCH1_SPECS.length, 4);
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
      + AREA_G_BATCH1_SPECS.length,
  );
  assert.ok(ALL_OUTER_CORRIDOR_SPECS.length >= 43);

  const ids = ALL_OUTER_CORRIDOR_SPECS.map((s) => s.id);
  assert.equal(new Set(ids).size, ALL_OUTER_CORRIDOR_SPECS.length, 'corridor IDs must be unique');

  const byId = new Map(ALL_OUTER_CORRIDOR_SPECS.map((s) => [s.id, s]));
  const g1 = byId.get('G01_juntun_st');
  assert.equal(g1?.roadName, '军屯街');
  assert.equal(g1?.dualToneHedge, true);
  assert.equal(g1?.lampStyle, 'white_single_led');
  assert.equal(g1?.hvPylons, true);

  const g2 = byId.get('G02_baiyuan_east_st');
  assert.equal(g2?.roadName, '柏园东街');
  assert.equal(g2?.treePalette, 'broadleaf_cypress');
  assert.equal(g2?.hvPylons, true);

  const g3 = byId.get('G03_kangjie_south_rd');
  assert.equal(g3?.roadName, '康杰南路');
  assert.equal(g3?.sideGuardrail, 'charcoal_low_rail');
  assert.equal(g3?.sideBeltWidth, 2.2);

  const g4 = byId.get('G04_huochang_rd');
  assert.equal(g4?.roadName, '货场路');
  assert.equal(g4?.sideBeltWidth, 2.8);
  assert.equal(g4?.treePalette, 'broadleaf_plum');
});

test('PR #150: all 43 corridors extract valid runs outside N0 and G01-G04 extract >= 20 samples', () => {
  const atlas = JSON.parse(read('app/public/data/city_atlas.json'));
  const world = JSON.parse(read('app/public/data/world.json'));
  const ex = world.extent;
  const ex0 = ex.x0 - 16, ex1 = ex.x1 + 16, ez0 = ex.z0 - 16, ez1 = ex.z1 + 16;

  for (const spec of ALL_OUTER_CORRIDOR_SPECS) {
    const runs = extractOuterCorridorRuns(atlas.roads, spec, ex);
    assert.ok(runs.length >= 1, `expected >= 1 run for ${spec.id}`);
    const totalSamples = runs.reduce((s, r) => s + r.samples.length, 0);
    if (AREA_G_BATCH1_SPECS.includes(spec)) {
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

  assert.equal(isOuterCorridorOwned('军屯街', 2988.5, -8187.5), true);
  assert.equal(isOuterCorridorOwned('柏园东街', 6160.0, -8110.0), true);
  assert.equal(isOuterCorridorOwned('康杰南路', 5640.0, -7502.1), true);
  assert.equal(isOuterCorridorOwned('货场路', -1585.0, -1380.0), true);
  assert.equal(isOuterCorridorOwned('河东东街', 1200, -1350), false);
  assert.equal(isOuterCorridorOwned('未核验测试路', -9999, -9999), false);
});

test('PR #150: outer_corridors gates G02_baiyuan_east_st hvPylons and filters oversized keepout AABBs', () => {
  const ocSrc = read('app/src/modules/outer_corridors.js');
  assert.match(ocSrc, /\(spec\.id !== 'G02_baiyuan_east_st' \|\| mx > 6100\)/);
  assert.match(ocSrc, /new Set\(\['motorway',\s*'motorway_link',/);
  assert.match(ocSrc, /const kpTag = placement\?\.inKeepout\?\.\(x,\s*z,\s*2\.0\);/);
  assert.match(ocSrc, /if \(kpTag && kpTag !== 'keepout'\) return true;/);
  assert.match(ocSrc, /if \(inCompactKeepout\(x,\s*z,\s*2\.0\)\) return true;/);

  const atlas = JSON.parse(read('app/public/data/city_atlas.json'));
  const compact = filterCompactKeepouts(atlas.keepouts, 180);
  assert.ok(compact.length > 50 && compact.length < atlas.keepouts.length, `expected 50 < compact (${compact.length}) < ${atlas.keepouts.length}`);
  for (const b of compact) {
    assert.ok(Math.max(b.x1 - b.x0, b.z1 - b.z0) <= 180, 'compact keepout must be <= 180 m');
  }
  const hitKangjieS = compact.some((b) => 5640.0 >= b.x0 - 2 && 5640.0 <= b.x1 + 2 && -7502.1 >= b.z0 - 2 && -7502.1 <= b.z1 + 2);
  assert.equal(hitKangjieS, false, '康杰南路 (5640, -7502.1) must not be blocked by oversized diagonal highway keepout AABB');
});
