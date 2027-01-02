import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { DEFAULT_TIMEOUT_MS } from '../src/data-loader.js';
import {
  ALL_OUTER_CORRIDOR_SPECS,
  computeJunctionLampPoolPositions,
  isFlatAtGradeJunction,
  buildOuterCorridorTrafficTracks,
} from '../src/modules/outer_corridors.js';

const ROOT = path.resolve(import.meta.dirname, '..', '..');
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

test('PR #191: data-loader exports >= 45s default timeout for cold WebGL boot resilience', () => {
  assert.ok(DEFAULT_TIMEOUT_MS >= 45000, `expected DEFAULT_TIMEOUT_MS >= 45000, got ${DEFAULT_TIMEOUT_MS}`);
});

test('PR #191: computeJunctionLampPoolPositions emits 1 center double + 4 inward corner pools for cr >= 36', () => {
  assert.deepEqual(computeJunctionLampPoolPositions(0, 0, 35), []);

  const cx = 3204;
  const cz = -6429;
  const cr = 44;
  const pools = computeJunctionLampPoolPositions(cx, cz, cr);
  assert.equal(pools.length, 5);
  assert.equal(pools[0].x, cx);
  assert.equal(pools[0].z, cz);
  assert.equal(pools[0].double, true);
  assert.ok(pools[0].k <= 1.1 && pools[0].h >= 13);

  for (let i = 1; i < pools.length; i++) {
    const p = pools[i];
    assert.equal(p.double, false);
    assert.ok(p.k <= 1.1 && p.h >= 13);
    const dist = Math.hypot(p.x - cx, p.z - cz);
    assert.ok(dist > 15 && dist < cr, `corner pool dist=${dist.toFixed(2)} must lie inside cr=${cr}`);
    // Verify yaw directs pool arm inward toward (cx, cz): arm dir = (-cos(yaw), sin(yaw))
    const dx = -Math.cos(p.yaw);
    const dz = Math.sin(p.yaw);
    const toCenterDot = dx * (cx - p.x) + dz * (cz - p.z);
    assert.ok(toCenterDot > 0, `corner pool #${i} must point inward toward junction center`);
  }
});

test('PR #191: B05_sushui_east_st and C01_airport_ave declare 5-tuple viaductCuts and accurate underpassLampPools flags', () => {
  const byId = new Map(ALL_OUTER_CORRIDOR_SPECS.map((s) => [s.id, s]));

  const b05 = byId.get('B05_sushui_east_st');
  assert.ok(b05?.viaductCuts?.length >= 1);
  assert.deepEqual(b05.viaductCuts[0], [1632, -6170, 2007, -6513, 20]);
  assert.ok(!b05.underpassLampPools, 'B05 is the elevated overpass itself, must not set underpassLampPools');

  const c01 = byId.get('C01_airport_ave');
  assert.ok(c01?.viaductCuts?.length >= 2);
  assert.deepEqual(c01.viaductCuts[0], [4525, -8018, 4563, -7985, 22]);
  assert.deepEqual(c01.viaductCuts[1], [5140, -9143, 5227, -8963, 22]);
  assert.equal(c01.underpassLampPools, true);

  for (const id of ['C06_liuhe_east_rd', 'D02_shenghui_south_rd', 'E01_xueyuan_rd', 'E02_hedong_east_ext', 'H04_gongnong_st', 'I01_huochang_west_rd']) {
    const sp = byId.get(id);
    assert.equal(sp?.underpassLampPools, true, `${id} must enable underpassLampPools`);
  }
});

test('PR #191: outer_corridors wires junction pools, underpass ground-Y sampling, and wide single-way side lamps', () => {
  const ocSrc = read('app/src/modules/outer_corridors.js');
  assert.match(ocSrc, /export function computeJunctionLampPoolPositions\(cx, cz, cr\)/);
  assert.match(ocSrc, /export function isFlatAtGradeJunction\(/);
  assert.match(ocSrc, /if \(!isFlatAtGradeJunction\(jCy, jSy, cornerYs\)\) continue;/);
  assert.match(ocSrc, /const emittedJunctionPools = \[\];/);
  assert.match(ocSrc, /const sampleUnderpassPoolY = \(px, pz, ax, az, fallbackY\) =>/);
  assert.match(ocSrc, /const inViaductCut = \(spec, x, z\) =>/);
  assert.match(ocSrc, /const wide = \(a\.paired && a\.sep >= 12\) \|\| a\.outerOffset >= 12\.0;/);
  assert.match(ocSrc, /rec\.underpass\s*\?\s*sampleUnderpassPoolY/);

  const atlas = JSON.parse(read('app/public/data/city_atlas.json'));
  const tracks = buildOuterCorridorTrafficTracks(atlas.roads, ALL_OUTER_CORRIDOR_SPECS, null, { maxTracks: 20 });
  assert.ok(tracks.length >= 12, `expected >= 12 outer traffic tracks, got ${tracks.length}`);
});

test('PR #191: isFlatAtGradeJunction keeps flat intersections and rejects elevated/sloped ramps', () => {
  assert.equal(isFlatAtGradeJunction(10.19, null, [10.1, 10.2, 10.15, 10.25]), true);
  assert.equal(isFlatAtGradeJunction(2.9, 8.95, [8.9, 8.8, 3.0, 3.1]), false);
  assert.equal(isFlatAtGradeJunction(0, 0, [0, 0, 1.5, 1.5]), false);
  assert.equal(isFlatAtGradeJunction(NaN, 0, [0, 0, 0, 0]), false);
});
