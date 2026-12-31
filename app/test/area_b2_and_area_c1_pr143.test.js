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
  ALL_OUTER_CORRIDOR_SPECS,
  isOuterCorridorOwned,
  extractOuterCorridorRuns,
} from '../src/modules/outer_corridors.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '../..');
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

test('PR #143: AREA_B_BATCH2_SPECS (2) and AREA_C_BATCH1_SPECS (3) extend ALL_OUTER_CORRIDOR_SPECS to 13', () => {
  assert.equal(AREA_B_BATCH2_SPECS.length, 2);
  assert.equal(AREA_C_BATCH1_SPECS.length, 3);
  assert.ok(
    ALL_OUTER_CORRIDOR_SPECS.length >= AREA_A_CORRIDOR_SPECS.length + AREA_B_BATCH1_SPECS.length + 2 + 3,
  );
  assert.ok(ALL_OUTER_CORRIDOR_SPECS.length >= 13);

  const byId = new Map(ALL_OUTER_CORRIDOR_SPECS.map((s) => [s.id, s]));
  assert.equal(byId.get('B04_jiefang_north_rd')?.pedOverpass?.style, 'desheng_wing');
  assert.equal(byId.get('B04_jiefang_north_rd')?.orangeBollards, true);
  assert.equal(byId.get('B05_sushui_east_st')?.sideGuardrail, 'burgundy_ornate');
  assert.equal(byId.get('B05_sushui_east_st')?.warmLamp, true);
  assert.equal(byId.get('B05_sushui_east_st')?.islandTotems?.length, 2);
  assert.equal(byId.get('C01_airport_ave')?.gantries?.length, 2);
  assert.equal(byId.get('C02_shundi_st')?.medianKind, 'shundi_planter_median');
  assert.equal(byId.get('C03_anyi_east_rd')?.lampStyle, 'white_single_led');
  assert.equal(byId.get('C03_anyi_east_rd')?.hvPylons, true);
});

test('PR #143: isOuterCorridorOwned claims all 5 new Area B/C corridors and spares N0 & unverified roads', () => {
  assert.equal(isOuterCorridorOwned('解放北路', -1068, -3474), true);
  assert.equal(isOuterCorridorOwned('涑水东街', -570, -4998), true);
  assert.equal(isOuterCorridorOwned('机场大道', 3437, -6696), true);
  assert.equal(isOuterCorridorOwned('舜帝街', 3413, -10520), true);
  assert.equal(isOuterCorridorOwned('安邑东路', 3896, -7633), true);
  assert.equal(isOuterCorridorOwned('未核验测试路', -9999, -9999), false);
  assert.equal(isOuterCorridorOwned('未核验测试路2', 9999, -9999), false);
  assert.equal(isOuterCorridorOwned('河东东街', 1200, -1350), false);
});

test('PR #143: extractOuterCorridorRuns extracts >= 50 samples for all 5 new corridors outside N0', () => {
  const atlas = JSON.parse(read('app/public/data/city_atlas.json'));
  const world = JSON.parse(read('app/public/data/world.json'));
  for (const spec of [...AREA_B_BATCH2_SPECS, ...AREA_C_BATCH1_SPECS]) {
    const runs = extractOuterCorridorRuns(atlas.roads, spec, world.extent);
    assert.ok(runs.length > 0, `expected runs for ${spec.id}`);
    const totalSamples = runs.reduce((s, r) => s + r.samples.length, 0);
    assert.ok(totalSamples >= 50, `expected >= 50 samples for ${spec.id}, got ${totalSamples}`);
  }
});

test('PR #143: outer_corridors.js registers northstation/airport pads and caps sloped pool lift', () => {
  const ocSrc = read('app/src/modules/outer_corridors.js');
  assert.match(ocSrc, /SPOTS\.northstation\?\.padSpec/);
  assert.match(ocSrc, /SPOTS\.airport\?\.padSpec/);
  assert.match(ocSrc, /Math\.min\(top,\s*y0\s*\+\s*0\.(24|30)\)/);
  assert.match(ocSrc, /samplePoolY\(rec\.x,\s*rec\.z,\s*rec\.ax,\s*rec\.az/);
});
