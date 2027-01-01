import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  computePairedMedianGap,
  createOuterRoadTreeClearFn,
} from '../src/modules/outer_corridors.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '../..');
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

test('PR #154: computePairedMedianGap measures inner gap accurately across wide and narrow boulevards', () => {
  assert.equal(computePairedMedianGap(20.4, 14.45), 11.9);
  assert.equal(computePairedMedianGap(12.1, 10.3), 3.6);
  assert.equal(computePairedMedianGap(9.3, 12.1), 0);
  assert.equal(computePairedMedianGap(0, 4.75), 0);
});

test('PR #154: createOuterRoadTreeClearFn clears paired dual-carriageway medians while sparing N0, Salt Lake & parcels', () => {
  const atlas = JSON.parse(read('app/public/data/city_atlas.json'));
  const world = JSON.parse(read('app/public/data/world.json'));
  const clearFn = createOuterRoadTreeClearFn(atlas.roads, world.extent);

  // Paired boulevard median centers must now clear stray base-tile trees
  assert.equal(clearFn(4421.6, -9303.1), true, '康杰北路 median center');
  assert.equal(clearFn(2480.5, -4340.5), true, '迎太路 median center');
  assert.equal(clearFn(-1710.0, -454.2), true, '河东西街西延 median center');
  assert.equal(clearFn(3739.1, -2779.5), true, '周西路 median center');
  assert.equal(clearFn(4617.6, -3233.8), true, '韩信路 median center');

  // N0 core, Salt Lake, and off-road parcels must stay untouched
  assert.equal(clearFn(0, 0), false, 'N0 core');
  assert.equal(clearFn(1946.4, 2565.3), false, 'Salt Lake');
  assert.equal(clearFn(3100, -2843), false, 'off-road parcel');
});

test('PR #154: outer_corridors adds asphaltPatch cover, wide green_belt turf bed, and refined overpass stairs', () => {
  const ocSrc = read('app/src/modules/outer_corridors.js');
  assert.match(ocSrc, /asphaltPatch:\s*new THREE\.MeshStandardMaterial\(\{\s*color:\s*0x4a4b4e/);
  assert.match(ocSrc, /mats\.asphaltPatch\.userData\.wetKind = 'asphalt';/);
  assert.match(ocSrc, /if \((innerGap|greenGap) > 2\.6\)/);
  assert.match(ocSrc, /new THREE\.BoxGeometry\(2\.2,\s*0\.32,\s*11\.8\)/);
  assert.match(ocSrc, /const landing = new THREE\.Mesh\(new THREE\.BoxGeometry\(2\.6,\s*0\.44,\s*3\.6\)/);
  assert.match(ocSrc, /const midPier = new THREE\.Mesh\(new THREE\.CylinderGeometry\(0\.24,\s*0\.28,\s*2\.8,\s*8\)/);
  assert.match(ocSrc, /new THREE\.BoxGeometry\(0\.10,\s*0\.96,\s*11\.8\)/);
});

test('PR #154: main.js pins fixed summer preset year to 2026 to avoid New Year Render Gate shadow drift', () => {
  const mainSrc = read('app/src/main.js');
  assert.match(mainSrc, /d\.setUTCFullYear\(2026,\s*SL_DATE\[0\] - 1,\s*SL_DATE\[1\]\)/);
});
