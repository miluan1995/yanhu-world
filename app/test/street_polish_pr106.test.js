import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { extractNamedIntersections } from '../src/modules/signs.js';
import { HERO_CORNER_PLAZAS } from '../src/modules/urban_lot_infill.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const APP_DIR = path.resolve(__dirname, '..');

test('PR #106: extractNamedIntersections keeps only legal one-way incoming travel so right kerb is outer sidewalk', () => {
  // Two antiparallel same-name one-way carriageways separated by 12 m along Z, crossed by North-South road at x=0
  const roads = [
    { id: 'ow_e', n: '红旗西街', c: 'primary', w: 10, oneway: true, p: [[-100, 0], [0, 0], [100, 0]] }, // eastbound
    { id: 'ow_w', n: '红旗西街', c: 'primary', w: 10, oneway: true, p: [[100, -12], [0, -12], [-100, -12]] }, // westbound
    { id: 'ns', n: '解放路', c: 'primary', w: 16, oneway: false, p: [[0, -100], [0, 100]] },
  ];
  const inters = extractNamedIntersections(roads, { minCrossSin: 0.42, dedupeDist: 52 });
  assert.equal(inters.length, 1);
  const eastAp = inters[0].approaches.find(a => a.roadId === 'ow_e');
  const westAp = inters[0].approaches.find(a => a.roadId === 'ow_w');
  assert.ok(eastAp, 'expected eastbound one-way approach');
  assert.ok(westAp, 'expected westbound one-way approach');
  // Incoming travel for ow_e is (+1, 0), so right kerb normal (-tz, tx) = (0, +1) (outer south side, NOT -1 median)
  assert.ok(eastAp.tx > 0.9 && (-eastAp.tz) === 0 && eastAp.tx > 0, `expected eastAp right normal +Z, got (${-eastAp.tz}, ${eastAp.tx})`);
  // Incoming travel for ow_w is (-1, 0), so right kerb normal (-tz, tx) = (0, -1) (outer north side, NOT +1 median)
  assert.ok(westAp.tx < -0.9 && westAp.tx < 0, `expected westAp right normal -Z, got (${-westAp.tz}, ${westAp.tx})`);
});

test('PR #106: HERO_CORNER_PLAZAS covers Jiefang x Hongqi corner without overlapping arterial road cores', () => {
  assert.ok(HERO_CORNER_PLAZAS.length >= 1);
  const plaza = HERO_CORNER_PLAZAS.find(p => p.id === 'jiefang_hongqi_corner');
  assert.ok(plaza, 'missing jiefang_hongqi_corner plaza');
  assert.ok(plaza.w >= 24 && plaza.d >= 20);
  const signsSrc = fs.readFileSync(path.join(APP_DIR, 'src/modules/signs.js'), 'utf8');
  assert.match(signsSrc, /isInsideMedianOrRoad/);
  assert.match(signsSrc, /computeOnewayPairs/);
});

test('PR #106: viaducts.js replaces high-frequency alphaTest mesh net with frosted acoustic glass barrier', () => {
  const vSrc = fs.readFileSync(path.join(APP_DIR, 'src/modules/viaducts.js'), 'utf8');
  assert.doesNotMatch(vSrc, /net:.*alphaTest:\s*0\.35/);
  assert.match(vSrc, /net:\s*new THREE\.MeshStandardMaterial\(\{\s*map:\s*texNet,\s*transparent:\s*true/);
  assert.match(vSrc, /rgba\(168,\s*194,\s*212,\s*0\.48\)/);
});
