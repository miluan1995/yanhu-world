import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { ALL_OUTER_CORRIDOR_SPECS } from '../src/modules/outer_corridors.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '../..');
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

test('PR #167: I05 商业街 and I06 商业西街 enable sidePlanters while preserving clean lamps & canopy dedupe', () => {
  const byId = new Map(ALL_OUTER_CORRIDOR_SPECS.map((s) => [s.id, s]));
  for (const id of ['I05_shangye_st', 'I06_shangye_west_st']) {
    const sp = byId.get(id);
    assert.equal(sp?.sidePlanters, true, `${id} must declare sidePlanters: true`);
    assert.equal(sp?.lampStyle, 'pool_only', `${id} must keep lampStyle: 'pool_only'`);
    assert.equal(sp?.treePalette, 'none', `${id} must keep treePalette: 'none'`);
    assert.equal(sp?.sideTreeClear, 1.4, `${id} must keep sideTreeClear: 1.4`);
  }
});

test('PR #167: outer_corridors renders grounded low sidePlanters and trims unpaired double_yellow overlap', () => {
  const src = read('app/src/modules/outer_corridors.js');
  assert.match(src, /else if \(spec\.sidePlanters && i % 2 === 0\)/);
  assert.match(src, /sampleOuterY\(px,\s*pz\)/);
  assert.match(src, /hitsBuilding\(px,\s*pz,\s*pyPl,\s*0\.75\)/);
  assert.match(src, /inCrossRoad\(px,\s*pz,\s*spec\.roadName,\s*2\.4/);
  assert.match(src, /segLen \+ 0\.08,\s*mx \+ nx \* dOff,\s*y \+ 0\.045/);
});
