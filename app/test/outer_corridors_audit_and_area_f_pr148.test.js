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
  ALL_OUTER_CORRIDOR_SPECS,
  computeCenterLampPoolParams,
  isOuterCorridorOwned,
  extractOuterCorridorRuns,
} from '../src/modules/outer_corridors.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '../..');
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

test('PR #148: ALL_OUTER_CORRIDOR_SPECS holds 35 unique corridors including AREA_F_BATCH1_SPECS (4)', () => {
  assert.equal(AREA_F_BATCH1_SPECS.length, 4);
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
      + AREA_F_BATCH1_SPECS.length,
  );
  assert.ok(ALL_OUTER_CORRIDOR_SPECS.length >= 35);

  const ids = ALL_OUTER_CORRIDOR_SPECS.map((s) => s.id);
  assert.equal(new Set(ids).size, ALL_OUTER_CORRIDOR_SPECS.length, 'corridor IDs must be unique');

  const byId = new Map(ALL_OUTER_CORRIDOR_SPECS.map((s) => [s.id, s]));
  const f1 = byId.get('F01_gongnong_east_st');
  assert.equal(f1?.roadName, '工农东街');
  assert.equal(f1?.medianKind, 'double_yellow');
  assert.equal(f1?.lampStyle, 'charcoal_single_led');
  assert.equal(f1?.hvPylons, true);

  const f2 = byId.get('F02_hanxin_rd');
  assert.equal(f2?.roadName, '韩信路');
  assert.equal(f2?.sideGuardrail, 'charcoal_low_rail');
  assert.equal(f2?.lampStyle, 'silver_y');
  assert.equal(f2?.pedOverpass?.id, 'hanxin_yujing_overpass');
  assert.equal(f2?.pedOverpass?.style, 'hanxin_glass');

  const f3 = byId.get('F03_zhouxi_rd');
  assert.equal(f3?.roadName, '周西路');
  assert.equal(f3?.treePalette, 'plane_whitewash');
  assert.equal(f3?.sideBeltWidth, 2.8);

  const f4 = byId.get('F04_dayu_st');
  assert.equal(f4?.roadName, '大禹街');
  assert.equal(f4?.forceCenterYellow, true);
  assert.equal(f4?.dualToneHedge, true);
  assert.equal(f4?.lampStyle, 'charcoal_y_flat');
  assert.equal(f4?.gantries?.[0]?.id, 'dayu_east_signal_gantry');
});

test('PR #148: every one of the 35 corridors extracts valid runs strictly outside N0', () => {
  const atlas = JSON.parse(read('app/public/data/city_atlas.json'));
  const world = JSON.parse(read('app/public/data/world.json'));
  const ex = world.extent;
  const ex0 = ex.x0 - 16, ex1 = ex.x1 + 16, ez0 = ex.z0 - 16, ez1 = ex.z1 + 16;

  for (const spec of ALL_OUTER_CORRIDOR_SPECS) {
    const runs = extractOuterCorridorRuns(atlas.roads, spec, ex);
    assert.ok(runs.length >= 1, `expected >= 1 run for ${spec.id}`);
    const totalSamples = runs.reduce((s, r) => s + r.samples.length, 0);
    assert.ok(totalSamples >= 2, `expected >= 2 samples for ${spec.id}, got ${totalSamples}`);
    for (const r of runs) {
      for (const s of r.samples) {
        const insideN0 = s.x >= ex0 && s.x <= ex1 && s.z >= ez0 && s.z <= ez1;
        assert.equal(insideN0, false, `${spec.id} sample (${s.x}, ${s.z}) leaked inside N0`);
      }
    }
  }

  // Verify extended East New Town bounds reach newly covered stretches
  const byId = new Map(ALL_OUTER_CORRIDOR_SPECS.map((s) => [s.id, s]));
  const e2MaxX = Math.max(...extractOuterCorridorRuns(atlas.roads, byId.get('E02_hedong_east_ext'), ex).flatMap((r) => r.samples.map((s) => s.x)));
  const e3MaxX = Math.max(...extractOuterCorridorRuns(atlas.roads, byId.get('E03_hongqi_east_ext'), ex).flatMap((r) => r.samples.map((s) => s.x)));
  const e5MaxX = Math.max(...extractOuterCorridorRuns(atlas.roads, byId.get('E05_puan_st'), ex).flatMap((r) => r.samples.map((s) => s.x)));
  assert.ok(e2MaxX > 5500, `expected E02 maxX > 5500, got ${e2MaxX}`);
  assert.ok(e3MaxX > 5800, `expected E03 maxX > 5800, got ${e3MaxX}`);
  assert.ok(e5MaxX > 5000, `expected E05 maxX > 5000, got ${e5MaxX}`);

  assert.equal(isOuterCorridorOwned('工农东街', -102.2, -2501.3), true);
  assert.equal(isOuterCorridorOwned('韩信路', 4592.0, -3281.1), true);
  assert.equal(isOuterCorridorOwned('周西路', 3739.1, -2779.5), true);
  assert.equal(isOuterCorridorOwned('大禹街', 2049.9, -8535.2), true);
  assert.equal(isOuterCorridorOwned('未核验测试路', -9999, -9999), false);
});

test('PR #148: computeCenterLampPoolParams places pool peaks dead-center on wide carriageways', () => {
  const narrow = computeCenterLampPoolParams(12.0);
  assert.equal(narrow.cReach, 0.6);
  assert.equal(narrow.cPoolH, 11.2);

  const kangjie = computeCenterLampPoolParams(20.4);
  const kangjiePeak = kangjie.cReach + 0.35 * kangjie.cPoolH;
  assert.ok(Math.abs(kangjiePeak - 10.2) < 0.05, `expected peak ~10.2 m for sep=20.4, got ${kangjiePeak}`);

  const airport = computeCenterLampPoolParams(25.5);
  const airportPeak = airport.cReach + 0.35 * airport.cPoolH;
  assert.ok(airport.cReach > 6.0, `expected airport cReach > 6.0 (uncapped from old 6.0), got ${airport.cReach}`);
  assert.ok(Math.abs(airportPeak - 12.75) < 0.05, `expected peak ~12.75 m for sep=25.5, got ${airportPeak}`);
});

test('PR #148: outer_corridors resnaps poolHandles on load changes and carries pools across rebuilds', () => {
  const ocSrc = read('app/src/modules/outer_corridors.js');
  assert.match(ocSrc, /export function computeCenterLampPoolParams\(sep\)/);
  assert.match(ocSrc, /const buildCell = \(gx, gz, carryPools = null\) =>/);
  assert.match(ocSrc, /const poolHandles = Array\.isArray\(carryPools\) \? carryPools\.slice\(\) : \[\];/);
  assert.match(ocSrc, /const loadsChanged = curLoads !== cur\.builtLoads;/);
  assert.match(ocSrc, /if \(loadsChanged \|\| elevSnapped \|\| tileFilled\)/);
  assert.match(ocSrc, /updateLampPoolY\(rec\.ph, py\);/);
  assert.match(ocSrc, /buildCell\(gx, gz, carryPools\);/);
  assert.match(ocSrc, /return Math\.min\(top, y0 \+ 0\.30\) \+ 0\.08;/);
});
