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
  ALL_OUTER_CORRIDOR_SPECS,
  isOuterCorridorOwned,
  extractOuterCorridorRuns,
} from '../src/modules/outer_corridors.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '../..');
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

test('PR #147: AREA_E_FINAL_SPECS (3) completes all 31 outer corridors', () => {
  assert.equal(AREA_E_FINAL_SPECS.length, 3);
  assert.equal(
    ALL_OUTER_CORRIDOR_SPECS.length,
    AREA_A_CORRIDOR_SPECS.length
      + AREA_B_BATCH1_SPECS.length
      + AREA_B_BATCH2_SPECS.length
      + AREA_C_BATCH1_SPECS.length
      + AREA_C_BATCH2_SPECS.length
      + AREA_C_BATCH3_SPECS.length
      + AREA_D_BATCH1_SPECS.length
      + AREA_D_BATCH2_SPECS.length
      + AREA_E_FINAL_SPECS.length,
  );
  assert.equal(ALL_OUTER_CORRIDOR_SPECS.length, 31);

  const byId = new Map(ALL_OUTER_CORRIDOR_SPECS.map((s) => [s.id, s]));
  assert.equal(byId.get('E06_yuntong_line')?.yuntongPosts, true);
  assert.equal(byId.get('E06_yuntong_line')?.urbanLampsMaxZ, 3050);
  assert.equal(byId.get('E07_houfeng_line')?.urbanLampsZ, -11400);
  assert.equal(byId.get('E08_kangjie_north_rd')?.dualToneHedge, true);
  assert.equal(byId.get('E08_kangjie_north_rd')?.warmLamp, true);
});

test('PR #147: isOuterCorridorOwned claims E06-E08 and spares N0 & synthetic unverified roads', () => {
  assert.equal(isOuterCorridorOwned('运潼线', -2352.1, 2820.6), true);
  assert.equal(isOuterCorridorOwned('侯风线', 5449.3, -9753.8), true);
  assert.equal(isOuterCorridorOwned('康杰北路', 4421.6, -9303.1), true);
  assert.equal(isOuterCorridorOwned('河东东街', 1200, -1350), false);
  assert.equal(isOuterCorridorOwned('未核验测试路', -9999, -9999), false);
});

test('PR #147: extractOuterCorridorRuns extracts >= 50 samples for E06-E08 outside N0', () => {
  const atlas = JSON.parse(read('app/public/data/city_atlas.json'));
  const world = JSON.parse(read('app/public/data/world.json'));
  for (const spec of AREA_E_FINAL_SPECS) {
    const runs = extractOuterCorridorRuns(atlas.roads, spec, world.extent);
    assert.ok(runs.length > 0, `expected runs for ${spec.id}`);
    const totalSamples = runs.reduce((s, r) => s + r.samples.length, 0);
    assert.ok(totalSamples >= 50, `expected >= 50 samples for ${spec.id}, got ${totalSamples}`);
  }
});

test('PR #147: outer_corridors uses __yhSurfaceGroundAt & viaducts syncs deck lamp pool Y on rebuild', () => {
  const ocSrc = read('app/src/modules/outer_corridors.js');
  assert.match(ocSrc, /window\.__yhSurfaceGroundAt\?\.\(x,\s*z\)/);
  assert.match(ocSrc, /urbanLampsMaxZ/);
  assert.match(ocSrc, /dualToneHedge/);
  assert.match(ocSrc, /yuntongPosts/);

  const vdSrc = read('app/src/modules/viaducts.js');
  assert.match(vdSrc, /import \{ addLampPool, updateLampPoolY \} from '\.\/lightpool\.js';/);
  assert.match(vdSrc, /const pooledCells = new Map\(\);/);
  assert.match(vdSrc, /updateLampPoolY\(prevPools\[i\],\s*lampPts\[i\]\[1\]\s*-\s*0\.86\)/);
});
