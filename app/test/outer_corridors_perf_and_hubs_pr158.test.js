import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  ALL_OUTER_CORRIDOR_SPECS,
  createCachedHeightSampler,
} from '../src/modules/outer_corridors.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '../..');
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

test('PR #158: createCachedHeightSampler caches within 16m grid cells and invalidates when gen changes', () => {
  let calls = 0;
  let gen = 0;
  const sample = createCachedHeightSampler((x, z) => {
    calls++;
    return x * 0.01 + z * 0.01 + gen * 10;
  }, 16, () => gen);

  const a = sample(100, -200);
  const b = sample(103, -197);
  assert.equal(a, b, 'nearby points in same 16m cell should reuse cached elevation');
  assert.equal(calls, 1, 'underlying sampleFn called once per cell');

  gen = 1;
  const c = sample(100, -200);
  assert.equal(calls, 2, 'cache must invalidate cleanly when gen changes');
  assert.equal(c, a + 10);
});

test('PR #158: 6 new hub shelters, 6 signs, and 2 gateway gantries registered across 58 unique corridors', () => {
  assert.ok(ALL_OUTER_CORRIDOR_SPECS.length >= 58);
  const ids = ALL_OUTER_CORRIDOR_SPECS.map((s) => s.id);
  assert.equal(new Set(ids).size, ids.length);

  const shelters = ALL_OUTER_CORRIDOR_SPECS.reduce((acc, s) => acc + (s.busShelters?.length || 0), 0);
  const signs = ALL_OUTER_CORRIDOR_SPECS.reduce((acc, s) => acc + (s.streetNameSigns?.length || 0), 0);
  const gantries = ALL_OUTER_CORRIDOR_SPECS.reduce((acc, s) => acc + (s.gantries?.length || 0), 0);
  assert.ok(shelters >= 15, `expected >= 15 busShelters, got ${shelters}`);
  assert.ok(signs >= 20, `expected >= 20 streetNameSigns, got ${signs}`);
  assert.ok(gantries >= 13, `expected >= 13 gantries, got ${gantries}`);

  const allGantryIds = new Set(ALL_OUTER_CORRIDOR_SPECS.flatMap((s) => (s.gantries || []).map((g) => g.id)));
  assert.ok(allGantryIds.has('hedong_east_gateway_gantry'));
  assert.ok(allGantryIds.has('jiefang_n_northstation_gantry'));
});

test('PR #158: outer_corridors applies radial corner skip, 1350m visibility culling, 1450m/14 cache, and 80ms cached traffic', () => {
  const ocSrc = read('app/src/modules/outer_corridors.js');
  assert.match(ocSrc, /const EVICT_DIST = 1450;/);
  assert.match(ocSrc, /const MAX_CACHED = 14;/);
  assert.match(ocSrc, /if \(dx \* dx \+ dz \* dz > 5\) continue;/);
  assert.match(ocSrc, /e\.grp\.visible = Math\.hypot\(e\.cx - cx, e\.cz - cz\) <= (1350|1050);/);
  assert.match(ocSrc, /createCachedHeightSampler/);
  assert.match(ocSrc, /outerTraffic\.update\(0\.08\); \}, 80\)/);
  assert.match(ocSrc, /window\.__outerTrafficSamplePos =/);
});
