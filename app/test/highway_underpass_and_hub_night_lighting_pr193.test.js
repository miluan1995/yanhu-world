import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { shouldEmitCutNightPool } from '../src/modules/outer_corridors.js';

const ROOT = path.resolve(import.meta.dirname, '..', '..');
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

test('PR #193: shouldEmitCutNightPool lights highway underpasses & landmark frontage cuts without touching N0, junctions, or same-road bridges', () => {
  // Highway compact keepout or viaduct on underpass-enabled corridor -> 'underpass'
  assert.equal(shouldEmitCutNightPool({ inCompactKeepout: true, underpassLampPools: true }), 'underpass');
  assert.equal(shouldEmitCutNightPool({ inViaduct: true, underpassLampPools: true }), 'underpass');

  // Same-road elevated bridges (B05, E07) have underpassLampPools=false -> null
  assert.equal(shouldEmitCutNightPool({ inViaduct: true, underpassLampPools: false }), null);
  assert.equal(shouldEmitCutNightPool({ inCompactKeepout: true, underpassLampPools: false }), null);

  // Landmark frontage road cut (e.g. E04_yuxi_rd beside Wanda pad) -> 'frontage'
  assert.equal(shouldEmitCutNightPool({ inLandmarkPad: true }), 'frontage');
  assert.equal(shouldEmitCutNightPool({ inLandmarkPad: true, inViaduct: true, underpassLampPools: true }), null);

  // Never emit inside N0, junctionCuts, or hard non-keepout exclusion zones
  assert.equal(shouldEmitCutNightPool({ inN0: true, inViaduct: true, underpassLampPools: true }), null);
  assert.equal(shouldEmitCutNightPool({ inJunction: true, inCompactKeepout: true, underpassLampPools: true }), null);
  assert.equal(shouldEmitCutNightPool({ inLandmarkPad: true, hasHardKeepout: true }), null);
});

test('PR #193: outer_corridors wires shouldEmitCutNightPool at i % 3 === 0 while keeping PR #150/#183 locks intact', () => {
  const ocSrc = read('app/src/modules/outer_corridors.js');
  assert.match(ocSrc, /export function shouldEmitCutNightPool\(/);
  assert.match(ocSrc, /if \(inCompactKeepout\(x, z, 2\.0\)\) return true;/);
  assert.match(ocSrc, /const poolK = wide \? 1\.0 : 0\.92;/);
  assert.match(ocSrc, /const cutPoolKind = shouldEmitCutNightPool\(/);
  assert.match(ocSrc, /const allowCutPool = cutPoolKind === 'underpass'/);
  assert.match(ocSrc, /const ySampler = isUnder \? sampleUnderpassPoolY : samplePoolY;/);
});

test('PR #193: forecourt_pads exports 4 COLLEGE_ACCENT_POOL_SPECS and lifts all 16 college pools above walkMesh', () => {
  const fpSrc = read('app/src/core/forecourt_pads.js');
  const m = fpSrc.match(/export const COLLEGE_ACCENT_POOL_SPECS = (\[[\s\S]*?\]);/);
  assert.ok(m, 'COLLEGE_ACCENT_POOL_SPECS not found');
  const specs = new Function(`return (${m[1]});`)();
  assert.equal(specs.length, 4);
  for (const s of specs) {
    assert.ok(s.h >= 8.0, `expected college accent pool h >= 8.0, got ${s.h}`);
    assert.ok(s.k >= 1.2 && s.k <= 1.6, `expected balanced k for college accent pool, got ${s.k}`);
  }
  assert.match(fpSrc, /addLampPool\(wx, collegePadY \+ 0\.06, wz, 0, \{ reach: 0, h: 8\.8, k: 1\.45, warm: true \}\)/);
  assert.match(fpSrc, /updateLampPoolY\(hp, collegePadY \+ 0\.06\);/);
});
