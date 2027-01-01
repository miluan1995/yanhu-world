import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { ALL_OUTER_CORRIDOR_SPECS } from '../src/modules/outer_corridors.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '../..');
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

test('PR #159: hedong_east_gateway_gantry shifted 16m west into lamp bay clear of center pole', () => {
  const e2 = ALL_OUTER_CORRIDOR_SPECS.find((s) => s.id === 'E02_hedong_east_ext');
  const g = (e2?.gantries || []).find((x) => x.id === 'hedong_east_gateway_gantry');
  assert.ok(g, 'hedong_east_gateway_gantry present');
  assert.equal(g.x, 2593.6);
  assert.equal(g.z, -1898.3);
});

test('PR #159: outer_corridors tightens visibility culling to 1050m', () => {
  const ocSrc = read('app/src/modules/outer_corridors.js');
  assert.match(ocSrc, /e\.grp\.visible = Math\.hypot\(e\.cx - cx, e\.cz - cz\) <= 1050;/);
});

test('PR #159: outerfurniture applies radial corner skip, 1050m culling, 1450m/12 cache, and night-update gating', () => {
  const ofSrc = read('app/src/modules/outerfurniture.js');
  assert.match(ofSrc, /const EVICT_DIST = 1450;/);
  assert.match(ofSrc, /const MAX_CACHED = 12;/);
  assert.match(ofSrc, /if \(dist2 > 5\) continue;/);
  assert.match(ofSrc, /e\.grp\.visible = Math\.hypot\(e\.cx - cx, e\.cz - cz\) <= 1050;/);
  assert.match(ofSrc, /if \(e\.grp\.visible\) e\.lampKit\.night\(sunDir\);/);
  assert.match(ofSrc, /stats\.visibleCells = visibleCells;/);
});
