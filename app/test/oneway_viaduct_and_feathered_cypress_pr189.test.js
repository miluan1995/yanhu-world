import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createConiferTreeGroup } from '../src/modules/vegetation.js';

const ROOT = path.resolve(import.meta.dirname, '..', '..');
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

test('PR #189: createConiferTreeGroup honors skipRoadClear and custom mesh names', () => {
  const prevClear = globalThis.__yhOuterRoadTreeClear;
  globalThis.__yhOuterRoadTreeClear = () => true;
  try {
    const pts = [
      [-1020, 0.24, 98, 0.36, 0.50],
      [2020, 0.24, -1720, 0.35, 0.49],
    ];
    const blocked = createConiferTreeGroup(pts, { name: 'test_blocked' });
    assert.equal(blocked, null, 'default skipRoadClear=false must obey __yhOuterRoadTreeClear');

    const kept = createConiferTreeGroup(pts, {
      name: 'corridor_cypress',
      trunkName: 'corridor_cypress_trunks',
      foliageName: 'corridor_cypress_foliage',
      skipRoadClear: true,
    });
    assert.ok(kept, 'skipRoadClear=true must keep median cypresses even outside N0');
    const names = [];
    kept.traverse((o) => { if (o.name) names.push(o.name); });
    assert.ok(names.includes('corridor_cypress_trunks'), 'must apply trunkName');
    assert.ok(names.includes('corridor_cypress_foliage'), 'must apply foliageName');
  } finally {
    globalThis.__yhOuterRoadTreeClear = prevClear;
  }
});

test('PR #189: viaducts.js splits one-way forward arrows from opposing two-way asphalt texture', () => {
  const src = read('app/src/modules/viaducts.js');
  assert.match(src, /const makeAsphaltTex = \(oneway = false\) =>/);
  assert.match(src, /drawArrow\(68, 74, oneway \? 1 : -1\);/);
  assert.match(src, /asphaltOneway: Object\.assign\(new THREE\.MeshStandardMaterial\(\{ map: texAsphaltOneway/);
  assert.match(src, /const accAspOne = makeAcc\(\);/);
  assert.match(src, /if \(sp\.oneway\) extrudeRibbon\(accAspOne, pts, ys, right, -\(half - 0\.35\)/);
  assert.match(src, /if \(sp\.oneway\) extrudeRibbon\(accAspOne, pts, ys, right, -\(half - 0\.38\)/);
  assert.match(src, /emit\(accAspOne, mats\.asphaltOneway, 'viaduct-asphalt-oneway', false\);/);
});

test('PR #189: street_corridors.js upgrades median cypresses to feathered conifers and grounds Huaidong fence', () => {
  const src = read('app/src/modules/street_corridors.js');
  assert.match(src, /import \{ createClusteredTreeGroup, createConiferTreeGroup \} from '\.\/vegetation\.js';/);
  assert.doesNotMatch(src, /function addConicalCypress\(/);
  assert.match(src, /createConiferTreeGroup\(cypressPts,[\s\S]{0,260}skipRoadClear:\s*true/);
  assert.match(src, /trunkName: 'corridor_cypress_trunks'/);
  assert.match(src, /foliageName: 'corridor_cypress_foliage'/);
  assert.match(src, /avgGap >= 8\.2[\s\S]{0,260}\} else \{\s*addGoldAlongRun\(seg, 2\.8, 0\.08, true\);/);
});
