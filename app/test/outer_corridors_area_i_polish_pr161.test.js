import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  ALL_OUTER_CORRIDOR_SPECS,
  AREA_I_COMMUNITY_SPECS,
} from '../src/modules/outer_corridors.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '../..');
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

test('PR #161: I05 商业街 and I06 商业西街 use pool_only with warmLamp to dedupe poles', () => {
  const byId = new Map(ALL_OUTER_CORRIDOR_SPECS.map((s) => [s.id, s]));
  for (const id of ['I05_shangye_st', 'I06_shangye_west_st']) {
    const sp = byId.get(id);
    assert.equal(sp?.lampStyle, 'pool_only', `${id} must use lampStyle: 'pool_only'`);
    assert.equal(sp?.warmLamp, true, `${id} must keep warmLamp: true`);
  }
});

test('PR #161: all 6 Area I streets declare streetNameSigns (total >= 26 across 64 unique corridors)', () => {
  assert.equal(ALL_OUTER_CORRIDOR_SPECS.length, 64);
  const ids = ALL_OUTER_CORRIDOR_SPECS.map((s) => s.id);
  assert.equal(new Set(ids).size, 64);

  for (const sp of AREA_I_COMMUNITY_SPECS) {
    assert.ok((sp.streetNameSigns || []).length >= 1, `${sp.id} must declare at least 1 streetNameSign`);
  }
  const totalSigns = ALL_OUTER_CORRIDOR_SPECS.reduce((acc, s) => acc + (s.streetNameSigns?.length || 0), 0);
  assert.ok(totalSigns >= 26, `expected >= 26 streetNameSigns, got ${totalSigns}`);
});

test('PR #161: outer_corridors guards mast/arm geometry for pool_only while preserving addLampPool', () => {
  const ocSrc = read('app/src/modules/outer_corridors.js');
  assert.match(ocSrc, /if \(lampStyle !== 'pool_only'\) \{/);
  assert.match(ocSrc, /addLampPool\(gxP,\s*poolY,\s*gzP,\s*effYaw,/);
});
