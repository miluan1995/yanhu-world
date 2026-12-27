import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  RENMIN_CORRIDOR_SPEC,
  HEDONG_CORRIDOR_SPEC,
  HONGQI_CORRIDOR_SPEC,
  pairCenterline,
  smoothRun,
} from '../src/modules/street_corridors.js';
import { CORE_BOUNDS } from '../src/modules/core_streetscape.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const APP_DIR = path.resolve(__dirname, '..');

test('PR #123: Hedong East St & Hongqi East St produce smooth paired centerlines and RM01 busBay side fixed', () => {
  assert.equal(RENMIN_CORRIDOR_SPEC.busBays[0].side, -1);

  const rsRaw = JSON.parse(fs.readFileSync(path.join(APP_DIR, 'public/data/roads.json'), 'utf8'));
  const rs = Array.isArray(rsRaw) ? rsRaw : rsRaw.r || [];
  const byId = new Map(rs.map((r) => [r.id, r]));

  const hdA = byId.get(HEDONG_CORRIDOR_SPEC.wayA).p;
  const hdB = byId.get(HEDONG_CORRIDOR_SPEC.wayB).p;
  const hdRuns = pairCenterline(hdA, [hdB], { step: 4, minZ: -1750, maxZ: -890, maxPairDist: 28 });
  assert.ok(hdRuns.length >= 1 && hdRuns[0].length >= 200, 'Hedong East St paired centerline should cover full corridor');
  const smoothed = smoothRun(hdRuns[0], 2);
  assert.equal(smoothed.length, hdRuns[0].length);

  const hqA = byId.get(HONGQI_CORRIDOR_SPEC.dualWayA).p;
  const hqB = byId.get(HONGQI_CORRIDOR_SPEC.dualWayB).p;
  const hqRuns = pairCenterline(hqA, [hqB], { step: 4, minZ: -1300, maxZ: -380, maxPairDist: 28 });
  assert.ok(hqRuns.length >= 1 && hqRuns[0].length >= 150, 'Hongqi East St paired centerline should cover dual corridor');
});

test('PR #123: Hedong red lanterns, Hongqi Gaojiayuan overpass & green-white rails, wider bounds, underground poles', () => {
  const sc = fs.readFileSync(path.join(APP_DIR, 'src/modules/street_corridors.js'), 'utf8');
  assert.match(sc, /hedong_red_lanterns/);
  assert.match(sc, /hedong_plane_trees/);
  assert.match(sc, /hongqi_overpass_arch/);
  assert.match(sc, /hongqi_green_rails/);
  assert.match(sc, /hongqi_avenue_trees/);

  assert.ok(CORE_BOUNDS.x1 >= 2100, `CORE_BOUNDS.x1 too narrow: ${CORE_BOUNDS.x1}`);

  const asm = fs.readFileSync(path.join(APP_DIR, 'src/modules/cityassembler.js'), 'utf8');
  assert.match(asm, /\[-33, -905, 1360, -1440\]/);
  assert.match(asm, /\[162, -395, 1600, -985\]/);
});
