import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { dial, outlinedSpeed } from '../src/third_party/strada/instruments.js';
import { TouchDeck, steeringAt } from '../src/third_party/strada/touch.js';
import { buildDriveWorkletSource, createDriveBank } from '../src/third_party/strada/drive-dsp.js';
import { createVehicleState, stepVehiclePhysics, CAM_VIEWS } from '../src/modules/strada_drive.js';

const ROOT = path.resolve(import.meta.dirname, '..', '..');

test('Strada MIT license and third_party hygiene pass strictly', () => {
  const dir = path.join(ROOT, 'app', 'src', 'third_party', 'strada');
  const lic = fs.readFileSync(path.join(dir, 'LICENSE'), 'utf-8');
  assert.match(lic, /MIT License/);
  const files = ['LICENSE', 'sonic-power.js', 'sonic-road.js', 'instruments.js', 'touch.js', 'drive-dsp.js'];
  for (const f of files) {
    const p = path.join(dir, f);
    assert.ok(fs.existsSync(p), `Missing strada file: ${f}`);
    const txt = fs.readFileSync(p, 'utf-8');
    assert.equal(txt.includes('examples/jsm'), false, `examples/jsm forbidden in ${f}`);
    assert.equal(/THREE\.Clock|new\s+Clock\s*\(/.test(txt), false, `THREE.Clock forbidden in ${f}`);
    assert.equal(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/.test(txt), false, `Email forbidden in ${f}`);
  }
});

test('Strada instruments and DSP worklet generator produce valid SVG and self-contained synth code', () => {
  const svg = dial(7000);
  assert.match(svg, /id="rpmPath"/);
  assert.match(svg, /id="needle"/);
  const spd = outlinedSpeed(88);
  assert.match(spd, /<path d="/);
  const bank = createDriveBank(48000);
  assert.equal(bank.sine.length, 4096);
  assert.equal(bank.cars.length, 3);
  const src = buildDriveWorkletSource();
  assert.match(src, /registerProcessor\('yanhu-drive-processor'/);
  assert.equal(src.includes('import '), false);
  assert.equal(steeringAt(0, 1), 0);
  assert.ok(steeringAt(0.7, 1) > 0.5);
  assert.equal(typeof TouchDeck, 'function');
  assert.deepEqual(CAM_VIEWS, ['chase', 'wide', 'hood', 'cabin']);
});

test('120 Hz open-world vehicle physics solver: accel, gear shift, turn roll, wet grip, handbrake, and e-bike lean', () => {
  const car = createVehicleState('car');
  for (let i = 0; i < 180; i++) {
    stepVehiclePhysics(car, { fwd: 1, side: 0, run: true, hand: false }, 1 / 60, { kind: 'car', wetness: 0 });
  }
  assert.ok(car.vel > 18, `car should accelerate cleanly (${car.vel})`);
  assert.ok(car.gear >= 3, `car should upshift automatically (${car.gear})`);
  assert.ok(car.rpm > 2000 && car.rpm < 7200);
  assert.ok(car.pitch < 0, `accelerating car squats rear / lifts nose (${car.pitch})`);

  // Left turn (side = -1): car leans out (+roll), increases heading (+yawRate)
  for (let i = 0; i < 30; i++) {
    stepVehiclePhysics(car, { fwd: 1, side: -1, run: true, hand: false }, 1 / 60, { kind: 'car', wetness: 0 });
  }
  assert.ok(car.yawRate > 0.1, `left turn increases heading (${car.yawRate})`);
  assert.ok(car.roll > 0.01, `car leans outward during left turn (${car.roll})`);

  // Wet surface + handbrake builds lateral slip cleanly without NaN
  const slipRes = stepVehiclePhysics(car, { fwd: 0.4, side: -1, run: false, hand: true }, 1 / 60, { kind: 'car', wetness: 0.9 });
  assert.ok(Number.isFinite(slipRes.kmh));
  assert.ok(car.slip > 0.2);

  // E-bike leans INTO turn (-roll on left turn)
  const bike = createVehicleState('ebike');
  for (let i = 0; i < 60; i++) {
    stepVehiclePhysics(bike, { fwd: 1, side: -1, run: false, hand: false }, 1 / 60, { kind: 'ebike', maxSpeed: 7.4 });
  }
  assert.ok(bike.vel > 4 && bike.vel <= 7.8);
  assert.ok(bike.roll < -0.02, `e-bike should lean into left turn (${bike.roll})`);
});

test('main.js integrates strada_drive cleanly with ?strada=0 fallback and default-on compliance', () => {
  const mainSrc = fs.readFileSync(path.join(ROOT, 'app', 'src', 'main.js'), 'utf-8');
  assert.match(mainSrc, /const _WANT_STRADA = _Q0\.get\('strada'\) !== '0';/);
  assert.match(mainSrc, /initStradaDrive/);
  assert.match(mainSrc, /body\.shot #stradaHud/);
});
