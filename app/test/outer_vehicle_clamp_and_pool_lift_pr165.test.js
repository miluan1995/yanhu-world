import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  clampVehicleToCarriageway,
  resolveClampRoads,
} from '../src/modules/bgrade_interact.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '../..');
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

test('PR #165: resolveClampRoads isolates N0 core roads from outer city_atlas roads', () => {
  const core = [{ id: 'core-1' }];
  const outer = [{ id: 'outer-1' }];
  assert.equal(resolveClampRoads(0, 0, core, outer), core, 'N0 core must stay on coreRoads');
  assert.equal(resolveClampRoads(-1731.9, -434.8, core, outer), outer, 'Hedong West outer must use outerRoads');
  assert.equal(resolveClampRoads(3118.7, -874.9, core, outer), outer, 'Binhu outer must use outerRoads');
  assert.equal(resolveClampRoads(3118.7, -874.9, core, null), core, 'falls back cleanly if outerRoads unavailable');
});

test('PR #165: clampVehicleToCarriageway pulls 4 audited outer kerb-straddling vehicles onto asphalt', () => {
  const atlas = JSON.parse(read('app/public/data/city_atlas.json'));
  const roads = atlas.roads;

  const taxi = clampVehicleToCarriageway(-1731.9, -434.8, 0.95, roads);
  assert.equal(taxi.clamped, true, 'Hedong West taxi must clamp inside carriageway');

  const binhu = clampVehicleToCarriageway(3118.7, -874.9, 1.5, roads);
  assert.equal(binhu.clamped, true, 'Binhu Ave bus must clamp off grass onto asphalt');
  assert.ok(Math.hypot(binhu.x - 3118.7, binhu.z + 874.9) >= 2.5, 'Binhu Ave bus must move >= 2.5m inward');

  const hongqi = clampVehicleToCarriageway(-1400.8, 278.1, 1.5, roads);
  assert.equal(hongqi.clamped, true, 'Hongqi West bus must clamp inside carriageway');

  const yuxi = clampVehicleToCarriageway(3347.1, -2064.9, 1.5, roads);
  assert.equal(yuxi.clamped, true, 'Yuxi Rd bus must clamp inside carriageway');
});

test('PR #165: bgrade_interact loads city_atlas.json and routes outer clamping & orientation through resolveClampRoads', () => {
  const bg = read('app/src/modules/bgrade_interact.js');
  assert.match(bg, /city_atlas\.json/);
  assert.match(bg, /outerAtlasRoads/);
  assert.match(bg, /const clampRoads = resolveClampRoads\(x, z, roads, outerAtlasRoads\);/);
  assert.match(bg, /clampVehicleToCarriageway\(x, z, halfVehW, resolveClampRoads\(x, z, roads, outerAtlasRoads\)\)/);
  assert.match(bg, /orientTowardNearestRoad\(x, z, cell\.bs\[i \+ 2\] \* 0\.01, resolveClampRoads\(x, z, roads, outerAtlasRoads\)\)/);
  assert.match(bg, /orientTowardNearestRoad\(x, z, cell\.b\[i \+ 2\] \* 0\.01, resolveClampRoads\(x, z, roads, outerAtlasRoads\)\)/);
});
