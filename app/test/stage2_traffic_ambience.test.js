import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  selectCoreTrafficTracks,
  extractSignalJunctions,
  sampleTrackAt,
  computeSignalBrakeFactor,
  stepTrafficAgent,
} from '../src/modules/core_traffic.js';
import { computeAmbienceMix } from '../src/modules/ambience.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

test('selectCoreTrafficTracks builds bidirectional right-hand lanes on wide core arterials', () => {
  const tracks = selectCoreTrafficTracks([
    { id: 1, n: '红旗东街', w: 18, p: [[0, 0], [300, 0]] },
    { id: 2, n: '窄巷', w: 6, p: [[0, 0], [300, 0]] },
    { id: 3, n: '短段', w: 16, p: [[0, 0], [60, 0]] },
  ]);
  assert.equal(tracks.length, 2);
  const fwd = sampleTrackAt(tracks[0], 10);
  const rev = sampleTrackAt(tracks[1], 10);
  assert.ok(fwd.dirX > 0.99 && rev.dirX < -0.99);
  assert.ok(Math.abs(fwd.z - rev.z) > 4, 'opposite lanes must be separated laterally');
});

test('extractSignalJunctions and computeSignalBrakeFactor respect orthogonal red/green cycles', () => {
  const junctions = extractSignalJunctions({
    cells: {
      '0_0': { s: [1000, 0, 0, 1060, 20, 157] },
    },
  });
  assert.equal(junctions.length, 1);
  const j = junctions[0];
  // Check that at elapsed=0 vs elapsed=24, axis 0 flips between go and stop
  const f0 = computeSignalBrakeFactor({ x: j.cx - 10, z: j.cz, dirX: 1, dirZ: 0, elapsed: (48 - j.junctionOffset) % 48, junctions });
  const f1 = computeSignalBrakeFactor({ x: j.cx - 10, z: j.cz, dirX: 1, dirZ: 0, elapsed: (48 - j.junctionOffset + 24) % 48, junctions });
  assert.equal(f0, 1, 'axis 0 green at localT=0');
  assert.equal(f1, 0, 'axis 0 red at localT=24');

  // Vehicle facing perpendicular (axis 1) at localT=0 should be red (offset by half cycle)
  const fPerp = computeSignalBrakeFactor({ x: j.cx, z: j.cz - 10, dirX: 0, dirZ: 1, elapsed: (48 - j.junctionOffset) % 48, junctions });
  assert.equal(fPerp, 0, 'perpendicular axis stopped during axis 0 green');
});

test('stepTrafficAgent brakes smoothly on red signal, leading vehicle, and player yield', () => {
  const track = { len: 200 };
  const a = { s: 10, speed: 9, maxSpeed: 10, minGap: 9.5, braking: false };
  stepTrafficAgent(a, 0.05, { track, signalFactor: 0 });
  assert.ok(a.speed < 9 && a.braking === true, 'must brake on red signal');

  const b = { s: 10, speed: 8, maxSpeed: 10, minGap: 9.5, braking: false };
  stepTrafficAgent(b, 0.05, { track, aheadGap: 5 });
  assert.ok(b.speed < 8 && b.braking === true, 'must brake when following too closely');

  const c = { s: 10, speed: 6, maxSpeed: 10, minGap: 9.5, braking: false };
  stepTrafficAgent(c, 0.05, { track, playerDist: 4 });
  assert.ok(c.speed < 6 && c.braking === true, 'must yield when player stands directly ahead');

  const d = { s: 10, speed: 2, maxSpeed: 10, minGap: 9.5, braking: false };
  stepTrafficAgent(d, 0.05, { track, signalFactor: 1 });
  assert.ok(d.speed > 2 && d.braking === false, 'must accelerate cleanly on green');
});

test('computeAmbienceMix responds accurately to Salt Lake, city, night, and storm states', () => {
  const dayCity = computeAmbienceMix({ x: 0, z: 0, y: 0, rain: 0, storm: false, night: 0 });
  assert.ok(dayCity.city > 0.35 && dayCity.lake === 0 && dayCity.birds > 0.2 && dayCity.rain === 0);

  const nightCity = computeAmbienceMix({ x: 0, z: 0, y: 0, rain: 0, storm: false, night: 1 });
  assert.ok(nightCity.city < dayCity.city && nightCity.birds === 0);

  const saltLake = computeAmbienceMix({ x: 1946, z: 2565, y: -40, rain: 0, storm: false, night: 0 });
  assert.ok(saltLake.lake > 0.9 && saltLake.city === 0 && saltLake.wind > 0.3);

  const storm = computeAmbienceMix({ x: 0, z: 0, y: 0, rain: 0.8, storm: true, night: 0 });
  assert.ok(storm.rain >= 0.95 && storm.thunder > 0.4 && storm.birds === 0);
});

test('PR #92 softens wall-lamp washes, deduplicates hero GLB fetches, and wires audio & core traffic', () => {
  const lp = read('app/src/modules/lightpool.js');
  assert.match(lp, /1\.2 \* h,\s*1\.3 \* h,\s*r \* 0\.34/);

  const hero = read('app/src/modules/wave1_hero_buildings.js');
  assert.match(hero, /protoInflight/);
  assert.match(hero, /proto1Inflight/);

  assert.match(read('app/index.html'), /id="audiobtn"/);
  const main = read('app/src/main.js');
  assert.match(main, /_initCoreTraffic/);
  assert.match(main, /_initAmbience/);
  assert.match(main, /triggerBell/);
});
