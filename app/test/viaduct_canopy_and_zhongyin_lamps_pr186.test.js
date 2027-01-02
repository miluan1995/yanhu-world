import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createOuterRoadTreeClearFn } from '../src/modules/outer_corridors.js';
import { buildRoadClearanceIndex } from '../src/modules/v10courtyard.js';

const ROOT = path.resolve(import.meta.dirname, '..', '..');
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');
const readJSON = (rel) => JSON.parse(read(rel));

test('PR #186: createOuterRoadTreeClearFn clears elevated viaduct canopy trees while sparing N0 and Salt Lake', () => {
  const atlas = readJSON('app/public/data/city_atlas.json');
  const vd = readJSON('app/public/data/viaducts.json');
  const world = readJSON('app/public/data/world.json');

  const clearFn = createOuterRoadTreeClearFn(atlas.roads, world.extent, undefined, vd.spans);
  // Exact IC04 学苑路高架 intruding city_treepts from t_5_4_l0.glb
  assert.equal(clearFn(1973.8, -3568.6), true, 'IC04 intruding tree (1973.8, -3568.6) must be cleared');
  assert.equal(clearFn(1966.8, -3582.9), true, 'IC04 intruding tree (1966.8, -3582.9) must be cleared');
  assert.equal(clearFn(1959.8, -3597.3), true, 'IC04 intruding tree (1959.8, -3597.3) must be cleared');

  // N0 core and Salt Lake stay untouched
  assert.equal(clearFn(500, -500), false, 'N0 core must remain spared');
  assert.equal(clearFn(1000, 2800), false, 'Salt Lake must remain spared');
});

test('PR #186: buildRoadClearanceIndex detects elevated viaduct trees in v10c10 and spares interior courtyards', () => {
  const atlas = readJSON('app/public/data/city_atlas.json');
  const roads = readJSON('app/public/data/roads.json');
  const vd = readJSON('app/public/data/viaducts.json');
  const estates = readJSON('app/public/data/v10_estates_pack.json');
  const yards = readJSON('app/public/data/v10_courtyards_pack.json');

  const idx = buildRoadClearanceIndex(atlas, roads, vd);
  assert.ok(idx.viaductSegCount > 1000, `expected >1000 elevated viaduct segments, got ${idx.viaductSegCount}`);
  assert.equal(idx.isNearViaduct(1967.8, -3546.1, 3.4), true, 'v10c10 tree near IC04 deck must be cleared');
  assert.equal(idx.isNearViaduct(1942.9, -3623.7, 3.4), true, 'v10c10 tree near IC04 deck must be cleared');

  const c30e = estates.communities.find((c) => c.id === 'v10c30');
  const c30y = yards.communities.find((c) => c.id === 'v10c30');
  assert.equal(idx.isNearViaduct(c30e.cx + c30y.plaza.cx, c30e.cz + c30y.plaza.cz, 3.4), false);
});

test('PR #186: main.js passes viaduct spans and street_corridors aligns zhongyinNorthExt lamps to hedge curb', () => {
  const mainSrc = read('app/src/main.js');
  assert.match(mainSrc, /fetchJSONCached\(BASE \+ 'viaducts\.json'/);
  assert.match(mainSrc, /window\.__yhOuterRoadTreeClear = _ocMod\.createOuterRoadTreeClearFn\(_CITY_ATLAS\.roads, n0Bounds, undefined, _vdData\?\.spans \|\| null\);/);

  const scSrc = read('app/src/modules/street_corridors.js');
  assert.match(scSrc, /const lx = st\.x \+ rx \* s \* 10\.25, lz = st\.z \+ rz \* s \* 10\.25;/);
  assert.match(scSrc, /curbW:\s*1\.15,\s*curbH:\s*1\.15,\s*hedgeW:\s*0\.92,\s*hedgeH:\s*0\.56,\s*topW:\s*0\.86,\s*topH:\s*0\.06,\s*curbOffY:\s*-0\.385/);
});
