import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { CORE_COMMERCIAL_TOWERS, applyCoreCommercialUpgrade } from '../src/core/bldg_sanitise.js';
import { selectCoreShopFrontages } from '../src/modules/core_streetscape.js';

const ROOT = path.resolve(import.meta.dirname, '..', '..');
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

test('PR #94: applyCoreCommercialUpgrade upgrades core landmark towers and streetfront shops cleanly', () => {
  const baseFac = { s: 4, shop: 0, color: '#999999', bay: 3.4, floor: 3.0 };
  const t1 = applyCoreCommercialUpgrade(baseFac, { bid: 'B03535', cx: 211.9, cz: -389.2, height: 83.2, nearCoreRoad: true, enabled: true });
  assert.equal(t1.s, CORE_COMMERCIAL_TOWERS.B03535.s);
  assert.equal(t1.shop, 1);

  const promoted = applyCoreCommercialUpgrade(baseFac, { bid: 'B99999', cx: 180, cz: -320, height: 12, nearCoreRoad: true, enabled: true });
  assert.equal(promoted.shop, 1, 'streetfront downtown building must gain active ground-floor shop');

  const outside = applyCoreCommercialUpgrade(baseFac, { bid: 'B99999', cx: 1200, cz: 800, height: 12, nearCoreRoad: true, enabled: true });
  assert.equal(outside.shop, 0, 'non-core building must stay untouched');

  const off = applyCoreCommercialUpgrade(baseFac, { bid: 'B03535', cx: 211.9, cz: -389.2, height: 83.2, nearCoreRoad: true, enabled: false });
  assert.equal(off, baseFac, 'disabled flag rolls back cleanly');
});

test('PR #94: selectCoreShopFrontages picks outward street edges and skips plazas/hidden buildings', () => {
  const roads = [
    { id: 'r1', n: '解放路', c: 'primary', w: 12, p: [[100, -500], [100, -100]] },
  ];
  const buildings = [
    { id: 'B_KEEP', h: 14, y: 0, p: [[112, -300], [130, -300], [130, -280], [112, -280]] },
    { id: 'B_HIDE', h: 14, y: 0, p: [[112, -260], [130, -260], [130, -240], [112, -240]] },
    { id: 'B_PLAZA', h: 12, y: 0, p: [[10, -10], [24, -10], [24, 10], [10, 10]] },
  ];
  const bays = selectCoreShopFrontages({
    buildings,
    roads,
    hiddenIds: new Set(['B_HIDE']),
    maxBays: 50,
  });
  assert.ok(bays.length >= 2, `expected >= 2 frontage bays, got ${bays.length}`);
  for (const bay of bays) {
    assert.ok(bay.nx < -0.5, `only road-facing west edge should be picked, got nx=${bay.nx}`);
    assert.ok(bay.bayW >= 4.2 && bay.bayW <= 5.4);
    assert.equal(bay.corridor, 'jiefang_commercial');
  }
});

test('PR #94: Zhonglou drum shader, guardrail junction setbacks, and main.js streetscape wiring', () => {
  const lm = read('app/src/landmarks.js');
  assert.match(lm, /zl-drum-fac-v1/);
  assert.match(lm, /uDrumNight/);
  assert.match(lm, /pz_grey_render/);

  const signs = read('app/src/modules/signs.js');
  assert.match(signs, /gap:\s*28/);
  assert.match(signs, /nearJunction\(mx,\s*mz,\s*26\)/);

  const main = read('app/src/main.js');
  assert.match(main, /applyCoreCommercialUpgrade/);
  assert.match(main, /initCoreStreetscape/);
});
