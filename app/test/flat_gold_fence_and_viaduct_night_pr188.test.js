import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { computeLampPoolBasis } from '../src/modules/lightpool.js';

const ROOT = path.resolve(import.meta.dirname, '..', '..');
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

test('PR #188: computeLampPoolBasis returns exact orthonormal basis for flat and sloped viaducts', () => {
  const flat = computeLampPoolBasis(0.7, 0);
  assert.equal(flat.ay, 0);
  assert.equal(flat.nx, 0);
  assert.equal(flat.ny, 1);
  assert.equal(flat.nz, 0);
  assert.ok(Math.abs(Math.hypot(flat.ax, flat.az) - 1) < 1e-6);

  for (const yaw of [0, 0.457, 1.24, -2.1]) {
    for (const sl of [0.04, -0.04]) {
      const b = computeLampPoolBasis(yaw, sl);
      const aLen = Math.hypot(b.ax, b.ay, b.az);
      const nLen = Math.hypot(b.nx, b.ny, b.nz);
      const dot = b.ax * b.nx + b.ay * b.ny + b.az * b.nz;
      assert.ok(Math.abs(aLen - 1) < 1e-6, `|A| must be 1, got ${aLen}`);
      assert.ok(Math.abs(nLen - 1) < 1e-6, `|N| must be 1, got ${nLen}`);
      assert.ok(Math.abs(dot) < 1e-6, `A·N must be 0, got ${dot}`);
      assert.ok(Math.abs(b.ay / Math.hypot(b.ax, b.az) - sl) < 1e-6, 'along slope must match input slope');
      assert.ok(b.ny > 0.99, 'normal must remain upward-facing');
      // across = N × A must stay purely horizontal
      const cy = b.nz * b.ax - b.nx * b.az;
      const cx = b.ny * b.az - b.nz * b.ay;
      const cz = b.nx * b.ay - b.ny * b.ax;
      assert.ok(Math.abs(cy) < 1e-6, `across vector y must be 0, got ${cy}`);
      assert.ok(Math.abs(Math.hypot(cx, cy, cz) - 1) < 1e-6, 'across vector must be unit length');
    }
  }

  const clamped = computeLampPoolBasis(0.3, 0.9);
  assert.ok(Math.abs(clamped.ay / Math.hypot(clamped.ax, clamped.az) - 0.25) < 1e-6, 'extreme slope clamped to 0.25');
});

test('PR #188: lightpool.js enables DoubleSide and uses computeLampPoolBasis for tilted viaduct pools', () => {
  const src = read('app/src/modules/lightpool.js');
  assert.match(src, /depthTest: true, side: THREE\.DoubleSide,/);
  assert.match(src, /computeLampPoolBasis\(yaw, wall \? 0 : slope\)/);
  assert.match(src, /px \+ s \* dx \* tw, y \+ 0\.03, pz \+ s \* dz \* tw, ax, ay, az, nx, ny, nz/);
});

test('PR #188: viaducts.js fixes asphalt UV wrap, lifts albedo, tightens lamps, and passes slope to addLampPool', () => {
  const src = read('app/src/modules/viaducts.js');
  assert.match(src, /g\.fillStyle = '#44484e';/);
  assert.match(src, /function extrudeRibbon\([\s\S]{0,140}uOffset = 0\)/);
  assert.match(src, /extrudeRibbon\(accAsp, pts, ys, right, -\(half - 0\.35\), half - 0\.35, 0\.03, 0\.03, 1 \/ Math\.max\(sp\.w - 0\.7, 1\), 0\.09, false, 0\.5\);/);
  assert.match(src, /extrudeRibbon\(accAsp, pts, ys, right, -\(half - 0\.38\), half - 0\.38, 0\.03, 0\.03, 1 \/ Math\.max\(sp\.w - 0\.76, 1\), 0\.09, false, 0\.5\);/);
  assert.match(src, /const lampSlopes = \[\];/);
  assert.match(src, /if \(zr >= 2\.2\)/);
  assert.match(src, /nextLamp \+= 26;/);
  assert.match(src, /lampPts\.push\(\[px \+ rx \* sideX, py, pz \+ rz \* sideX, yaw \+ Math\.PI, poolH, poolReach\]\);/);
  assert.match(src, /k: 1\.60, slope: lampSlopes\[i\] \|\| 0/);
  assert.match(src, /updateLampPoolY\(prevPools\[i\],\s*lampPts\[i\]\[1\]\s*-\s*0\.86\)/);
});

test('PR #188: street_corridors.js grounds all 7 flat single-way gold fences while preserving raised paired medians', () => {
  const src = read('app/src/modules/street_corridors.js');
  assert.match(src, /if \(rmSouthWay\?\.p\?\.length >= 2\) \{[\s\S]{0,220}addGoldAlongRun\(seg, 2\.8, 0\.07\);/);
  assert.match(src, /\/\/ Continuous champagne-gold central guardrail with yellow square bases \(matches step_14\)\s*addGoldAlongRun\(seg, 2\.8, 0\.06, true\);/);
  assert.match(src, /if \(midPt\.z < -970\) \{\s*addGoldAlongRun\(seg, 2\.8, 0\.07, true\);/);
  assert.match(src, /\/\/ Center champagne-gold guardrail with yellow bases\s*addGoldAlongRun\(seg, 2\.8, 0\.06, true\);/);
  assert.match(src, /if \(fhWay\?\.p\?\.length >= 2\) \{[\s\S]{0,260}addGoldAlongRun\(seg, 2\.8, 0\.06, true\);/);
  assert.match(src, /ydwSpec\.junctionCuts[\s\S]{0,180}addGoldAlongRun\(seg, 2\.8, 0\.06, true\);/);
  assert.match(src, /if \(spec\.goldMedian\) addGoldAlongRun\(seg, 2\.8, 0\.06, true\);/);
  // Paired one-way raised median on Jiefang south keeps 0.24
  assert.match(src, /pairCenterline\(jfSA\.p, \[jfSB\.p\][\s\S]{0,220}addGoldAlongRun\(seg, 2\.8, 0\.24\);/);
});
