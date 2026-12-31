import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  AREA_A_CORRIDOR_SPECS,
  AREA_B_BATCH1_SPECS,
  ALL_OUTER_CORRIDOR_SPECS,
  isOuterCorridorOwned,
  extractOuterCorridorRuns,
  createOuterRoadTreeClearFn,
} from '../src/modules/outer_corridors.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '../..');
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

test('PR #142: AREA_B_BATCH1_SPECS encodes verified Zhongyin N, Renmin N & Tiaoshan specs', () => {
  assert.equal(AREA_B_BATCH1_SPECS.length, 3);
  assert.ok(ALL_OUTER_CORRIDOR_SPECS.length >= AREA_A_CORRIDOR_SPECS.length + AREA_B_BATCH1_SPECS.length);
  const byId = new Map(AREA_B_BATCH1_SPECS.map((s) => [s.id, s]));
  assert.equal(byId.get('B01_zhongyin_north_rd')?.medianKind, 'double_yellow');
  assert.equal(byId.get('B01_zhongyin_north_rd')?.bikeLane, 'west_red');
  assert.equal(byId.get('B02_renmin_north_rd')?.oneSlabBollards, true);
  assert.equal(byId.get('B02_renmin_north_rd')?.treePalette, 'plane_whitewash');
  assert.equal(byId.get('B02_renmin_north_rd')?.pedOverpass?.id, 'renmin_n_overpass');
  assert.equal(byId.get('B03_tiaoshan_st')?.treePalette, 'cypress_plum_broadleaf');
  assert.equal(byId.get('B03_tiaoshan_st')?.lampStyle, 'silver_y');
});

test('PR #142: isOuterCorridorOwned covers all 8 corridors and isolates N0 & unrelated roads', () => {
  assert.equal(isOuterCorridorOwned('中银北路', 85, -4785), true);
  assert.equal(isOuterCorridorOwned('人民北路', -483, -4548), true);
  assert.equal(isOuterCorridorOwned('条山街', -122, -4256), true);
  assert.equal(isOuterCorridorOwned('未核验测试路', -9999, -9999), false, 'unverified streets must not be claimed yet');
  assert.equal(isOuterCorridorOwned('河东东街', 1200, -1350), false, 'N0 core stays untouched');
});

test('PR #142: extractOuterCorridorRuns extracts all 3 Area B streets outside N0', () => {
  const atlas = JSON.parse(read('app/public/data/city_atlas.json'));
  const world = JSON.parse(read('app/public/data/world.json'));
  for (const spec of AREA_B_BATCH1_SPECS) {
    const runs = extractOuterCorridorRuns(atlas.roads, spec, world.extent);
    assert.ok(runs.length > 0, `expected runs for ${spec.id}`);
    const totalSamples = runs.reduce((s, r) => s + r.samples.length, 0);
    assert.ok(totalSamples >= 30, `expected >= 30 samples for ${spec.id}, got ${totalSamples}`);
  }
});

test('PR #142: createOuterRoadTreeClearFn clears in-lane outer trees while sparing N0, Salt Lake & lots', () => {
  const atlas = JSON.parse(read('app/public/data/city_atlas.json'));
  const world = JSON.parse(read('app/public/data/world.json'));
  const clearFn = createOuterRoadTreeClearFn(atlas.roads, world.extent);
  // Directly inside 禹西路 & 学苑路 outer carriageways -> MUST clear
  assert.equal(clearFn(2989.3, -2843.1), true, 'must clear in-lane tree on Yuxi Rd');
  assert.equal(clearFn(2551.2, -2254.9), true, 'must clear in-lane tree on Xueyuan Rd');
  // Inside N0, Salt Lake, or far inside a building parcel -> MUST NOT clear
  assert.equal(clearFn(0, 0), false, 'must never touch N0 core');
  assert.equal(clearFn(1946.4, 2565.3), false, 'must never touch Salt Lake');
  assert.equal(clearFn(3100, -2843), false, 'must spare trees off-road inside parcels');

  const citySrc = read('app/src/city.js');
  assert.match(citySrc, /window\.__yhOuterRoadTreeClear/);
  const asmSrc = read('app/src/modules/cityassembler.js');
  assert.match(asmSrc, /window\.__yhOuterRoadTreeClear/);
  const mainSrc = read('app/src/main.js');
  assert.match(mainSrc, /window\.__yhOuterRoadTreeClear = _ocMod\.createOuterRoadTreeClearFn/);
  const infillSrc = read('app/src/modules/urban_lot_infill.js');
  assert.match(infillSrc, /window\.__yhOuterRoadTreeClear/);
  const ocSrc = read('app/src/modules/outer_corridors.js');
  assert.match(ocSrc, /missedHeights/);
  assert.match(ocSrc, /builtLoads/);
  assert.match(ocSrc, /poolYaw/);
  assert.match(ocSrc, /samplePoolY\(rec\.x,\s*rec\.z,\s*rec\.ax,\s*rec\.az/);
});

test('PR #142: relocated ne_campus_north_lawn clears Yuxi Rd by >= 40 m', async () => {
  const { CAMPUS_COURTYARD_PARKS } = await import('../src/modules/urban_lot_infill.js');
  const atlas = JSON.parse(read('app/public/data/city_atlas.json'));
  const world = JSON.parse(read('app/public/data/world.json'));
  const clearFn = createOuterRoadTreeClearFn(atlas.roads, world.extent);
  const lawn = CAMPUS_COURTYARD_PARKS.find((p) => p.id === 'ne_campus_north_lawn');
  assert.ok(lawn, 'ne_campus_north_lawn must exist');
  assert.equal(clearFn(lawn.x, lawn.z), false, 'campus lawn center must be outside arterial lane');
  let minYuxi = Infinity;
  for (const r of atlas.roads) {
    if ((r.n || '').trim() !== '禹西路' || !Array.isArray(r.p)) continue;
    for (let i = 1; i < r.p.length; i++) {
      const [ax, az] = r.p[i - 1], [bx, bz] = r.p[i];
      const dx = bx - ax, dz = bz - az, l2 = dx * dx + dz * dz || 1;
      const t = Math.max(0, Math.min(1, ((lawn.x - ax) * dx + (lawn.z - az) * dz) / l2));
      minYuxi = Math.min(minYuxi, Math.hypot(lawn.x - (ax + t * dx), lawn.z - (az + t * dz)));
    }
  }
  assert.ok(minYuxi >= 40, `expected ne_campus_north_lawn >= 40 m from 禹西路, got ${minYuxi.toFixed(1)} m`);
});
