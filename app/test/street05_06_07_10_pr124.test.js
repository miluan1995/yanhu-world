import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  YUDU_CORRIDOR_SPEC,
  ZHONGYIN_CORRIDOR_SPEC,
  HONGQI_WEST_CORRIDOR_SPEC,
  HEDONG_WEST_CORRIDOR_SPEC,
  pairCenterline,
  sideBeltRuns,
} from '../src/modules/street_corridors.js';
import { CORE_BOUNDS, selectCoreShopFrontages } from '../src/modules/core_streetscape.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const APP_DIR = path.resolve(__dirname, '..');

test('PR #124: Yudu, Zhongyin, Hongqi West, Hedong West produce valid paired and side-belt runs', () => {
  const rsRaw = JSON.parse(fs.readFileSync(path.join(APP_DIR, 'public/data/roads.json'), 'utf8'));
  const rs = Array.isArray(rsRaw) ? rsRaw : rsRaw.r || [];
  const byId = new Map(rs.map((r) => [r.id, r]));

  const ydA = byId.get(YUDU_CORRIDOR_SPEC.wayA).p;
  const ydB = byId.get(YUDU_CORRIDOR_SPEC.wayB).p;
  const ydRuns = pairCenterline(ydA, [ydB], { step: 4, minZ: YUDU_CORRIDOR_SPEC.minZ, maxZ: YUDU_CORRIDOR_SPEC.maxZ, maxPairDist: 28 });
  assert.ok(ydRuns.length >= 1 && ydRuns[0].length >= 150, 'Yudu East St paired centerline should cover corridor');

  const zyMain = byId.get(ZHONGYIN_CORRIDOR_SPEC.mainWayId).p;
  const zyEast = byId.get(ZHONGYIN_CORRIDOR_SPEC.sideEastId).p;
  const zyWest = byId.get(ZHONGYIN_CORRIDOR_SPEC.sideWestId).p;
  const eastBelts = sideBeltRuns(zyMain, zyEast, { step: 4, mainHalfW: 8.2, sideHalfW: 2.4, minGap: 1.1, maxDist: 26 });
  const westBelts = sideBeltRuns(zyMain, zyWest, { step: 4, mainHalfW: 8.2, sideHalfW: 2.4, minGap: 1.1, maxDist: 26 });
  assert.ok(eastBelts.reduce((a, r) => a + r.length, 0) >= 200, 'Zhongyin east side belt should span corridor');
  assert.ok(westBelts.reduce((a, r) => a + r.length, 0) >= 150, 'Zhongyin west side belt should span corridor');

  const hqwA = byId.get(HONGQI_WEST_CORRIDOR_SPEC.wayA).p;
  const hqwB = byId.get(HONGQI_WEST_CORRIDOR_SPEC.wayB).p;
  const hqwRuns = pairCenterline(hqwA, [hqwB], { step: 4, minZ: -450, maxZ: 360, maxPairDist: 28 });
  assert.ok(hqwRuns.length >= 1 && hqwRuns[0].length >= 150, 'Hongqi West St paired centerline should cover corridor');

  const hdwA = byId.get(HEDONG_WEST_CORRIDOR_SPEC.wayA).p;
  const hdwB = byId.get(HEDONG_WEST_CORRIDOR_SPEC.wayB).p;
  const hdwRuns = pairCenterline(hdwA, [hdwB], { step: 4, minZ: -950, maxZ: -640, maxPairDist: 28 });
  assert.ok(hdwRuns.length >= 1 && hdwRuns[0].length >= 100, 'Hedong West St paired centerline should cover corridor');
});

test('PR #124: new corridor meshes, CORE_BOUNDS expansion, frontage matching, and underground power segments', () => {
  const sc = fs.readFileSync(path.join(APP_DIR, 'src/modules/street_corridors.js'), 'utf8');
  for (const name of [
    'corridor_cypress_trunks',
    'corridor_cypress_foliage',
    'yudu_rose_blossoms',
    'hongqi_west_white_poles',
    'hongqi_west_green_wings',
    'hedong_west_blue_rails',
    'hedong_west_gantry_steel',
    'hedong_west_gantry_blue',
    'hedong_west_gantry_white',
    'yudu_plane_trees',
    'zhongyin_avenue_trees',
    'hongqi_west_trees',
    'hedong_west_trees',
  ]) {
    assert.match(sc, new RegExp(name), `missing mesh/group name: ${name}`);
  }

  assert.ok(CORE_BOUNDS.x0 <= -900, `CORE_BOUNDS.x0 too narrow: ${CORE_BOUNDS.x0}`);
  assert.ok(CORE_BOUNDS.z0 <= -2700, `CORE_BOUNDS.z0 too narrow: ${CORE_BOUNDS.z0}`);

  const mockRoads = [
    { id: 'y1', n: '禹都东街', c: 'trunk', w: 12, p: [[200, -1300], [320, -1420]] },
    { id: 'z1', n: '中银南路', c: 'secondary', w: 30, p: [[1500, -1200], [1420, -1400]] },
  ];
  const mockBldgs = [
    { id: 'b1', h: 12, y: 0, p: [[240, -1310], [260, -1310], [260, -1290], [240, -1290]] },
    { id: 'b2', h: 12, y: 0, p: [[1480, -1300], [1500, -1300], [1500, -1280], [1480, -1280]] },
  ];
  const bays = selectCoreShopFrontages({ buildings: mockBldgs, roads: mockRoads, maxBays: 40 });
  assert.ok(bays.length >= 2, `expected Yudu/Zhongyin mock shopfront bays, got ${bays.length}`);

  const asm = fs.readFileSync(path.join(APP_DIR, 'src/modules/cityassembler.js'), 'utf8');
  assert.match(asm, /\[-82, -1029, 1565, -2695\]/);
  assert.match(asm, /\[1721, -674, 1100, -2220\]/);
  assert.match(asm, /\[-90, -290, -1210, 185\]/);
  assert.match(asm, /\[-40, -905, -860, -660\]/);
});
