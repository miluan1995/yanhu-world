import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  SIGNAL_CYCLE,
  clusterSignalIntersections,
  evalSignalState,
  buildBusRoute,
  sampleRouteAt,
  stepBusVehicle,
  stepTaxiVehicle,
} from '../src/modules/transit_sim.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

test('signal clusters assign orthogonal phases with mutual-exclusion across all 133 N0 signals', () => {
  const pack = JSON.parse(fs.readFileSync(path.join(ROOT, 'public/data/master_plan_pack.json'), 'utf8'));
  const sigs = [];
  for (const [ckey, cell] of Object.entries(pack.cells || {})) {
    const arr = cell.s || [];
    for (let i = 0; i + 2 < arr.length; i += 3) {
      const x = arr[i] * 0.1;
      const z = arr[i + 1] * 0.1;
      const yaw = arr[i + 2] * 0.01;
      sigs.push({ key: `${ckey}-${i}`, x, z, yaw });
    }
  }
  assert.equal(sigs.length, 133);

  const meta = clusterSignalIntersections(sigs, 48);
  assert.equal(meta.size, 133);

  const byJunction = new Map();
  for (const [k, m] of meta) {
    if (!byJunction.has(m.junctionId)) byJunction.set(m.junctionId, []);
    byJunction.get(m.junctionId).push(m);
  }

  for (const members of byJunction.values()) {
    const off = members[0].junctionOffset;
    for (let elapsed = 0; elapsed < SIGNAL_CYCLE * 2; elapsed += 0.5) {
      const ax0 = evalSignalState(elapsed, off, 0);
      const ax1 = evalSignalState(elapsed, off, 1);
      const ax0Go = ax0.vehColor === 'green' || ax0.vehColor === 'yellow';
      const ax1Go = ax1.vehColor === 'green' || ax1.vehColor === 'yellow';
      assert.equal(ax0Go && ax1Go, false, `Conflict at elapsed=${elapsed} off=${off}`);
      assert.equal(ax0.pedColor === 'green' && ax1.vehColor === 'green', false);
    }
  }
});

test('all N0 enterable buses build continuous road routes >= 120m with real stops', () => {
  const pack = JSON.parse(fs.readFileSync(path.join(ROOT, 'public/data/master_plan_pack.json'), 'utf8'));
  const roads = JSON.parse(fs.readFileSync(path.join(ROOT, 'public/data/roads.json'), 'utf8'));
  const rn = pack.road_names || [];
  const busStops = [];
  const buses = [];
  for (const cell of Object.values(pack.cells || {})) {
    for (let i = 0; i + 2 < (cell.bs?.length || 0); i += 3) {
      busStops.push({ x: cell.bs[i] * 0.1, z: cell.bs[i + 1] * 0.1, yaw: cell.bs[i + 2] * 0.01 });
    }
    for (let i = 0; i + 4 < (cell.vb?.length || 0); i += 5) {
      if (cell.vb[i + 3] !== 1) continue;
      const x = cell.vb[i] * 0.1;
      const z = cell.vb[i + 1] * 0.1;
      if (Math.abs(x) < 1800 && Math.abs(z) < 1800) {
        buses.push({ x, z, yaw: cell.vb[i + 2] * 0.01, road: rn[cell.vb[i + 4]] || '' });
      }
    }
  }
  assert.ok(buses.length >= 10);
  for (const b of buses) {
    const route = buildBusRoute(roads, busStops, b.x, b.z, b.yaw, b.road);
    assert.ok(route.totalLen >= 120, `Route too short for ${b.road}: ${route.totalLen}`);
    assert.ok(route.stops.length >= 2, `Missing stops for ${b.road}`);
    const p = sampleRouteAt(route, route.startS, 1);
    assert.ok(Math.hypot(p.x - b.x, p.z - b.z) < 40, `Start pose drifted too far for ${b.road}`);
  }
});

test('bus state machine cruises, stops at red signals, resumes on green, and dwells at stops', () => {
  const route = buildBusRoute(
    [{ id: 'r1', c: 'primary', w: 16, n: '红旗西街', p: [[0, 0], [0, -400]] }],
    [{ x: 2, z: -220, name: '中心站' }],
    1.8,
    -10,
    0,
    '红旗西街'
  );
  const bus = { route, x: 1.8, z: -10, rotY: 0, s: route.startS, dir: 1, speed: 0, state: 'boarding', dwell: 0.2 };

  // Finish initial boarding dwell -> cruising
  for (let i = 0; i < 40; i++) stepBusVehicle(bus, 0.1, { signals: [] });
  assert.equal(bus.state, 'cruising');
  assert.ok(bus.speed > 4);
  const sCruising = bus.s;
  assert.ok(sCruising > route.startS + 3);

  // Red signal 18m ahead -> slows and waits
  const sigPose = sampleRouteAt(route, bus.s + 16, 1);
  const redSig = [{ x: sigPose.x, z: sigPose.z, yaw: bus.rotY, vehColor: 'red' }];
  for (let i = 0; i < 40; i++) stepBusVehicle(bus, 0.1, { signals: redSig });
  assert.equal(bus.state, 'waiting_signal');
  assert.equal(bus.speed, 0);

  // Signal turns green -> resumes and later stops at s=220 boarding station
  const greenSig = [{ x: sigPose.x, z: sigPose.z, yaw: bus.rotY, vehColor: 'green' }];
  let sawBoarding = false;
  for (let i = 0; i < 350; i++) {
    stepBusVehicle(bus, 0.1, { signals: greenSig });
    if (bus.state === 'boarding' && bus.doorsOpen) {
      sawBoarding = true;
      break;
    }
  }
  assert.equal(sawBoarding, true);
});

test('taxi controller accelerates forward, turns right on +side, collides cleanly, and reverses', () => {
  const taxi = { x: 0, z: 0, rotY: 0, speed: 0, steer: 0 };
  for (let i = 0; i < 30; i++) stepTaxiVehicle(taxi, 0.05, { fwd: 1, side: 0, run: false });
  assert.ok(taxi.speed > 5);
  assert.ok(taxi.z < -2, 'rotY=0 forward should travel along -Z');

  const yawBefore = taxi.rotY;
  for (let i = 0; i < 20; i++) stepTaxiVehicle(taxi, 0.05, { fwd: 1, side: 1, run: false });
  assert.ok(taxi.rotY < yawBefore - 0.15, 'KeyD (+side) turns right (negative delta rotY)');
  assert.ok(taxi.x > 0.5, 'Turning right from North moves toward +X (East)');

  // Wall collision pushOut limits X <= 4.0 and dampens speed
  stepTaxiVehicle(
    taxi,
    0.05,
    { fwd: 1, side: 0 },
    { pushOut: (x, z) => ({ x: Math.min(x, 4.0), z }) }
  );
  assert.ok(taxi.x <= 4.0);

  // Braking & reversing
  for (let i = 0; i < 50; i++) stepTaxiVehicle(taxi, 0.05, { fwd: -1, side: 0 });
  assert.ok(taxi.speed < 0 && taxi.speed >= -4.5);
});
