import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  BINHU_CORRIDOR_SPEC,
  HUAIDONG_CORRIDOR_SPEC,
  CORRIDOR_LAMP_OWNED_WAYS,
  pairCenterline,
} from '../src/modules/street_corridors.js';
import { CORE_BOUNDS, selectCoreShopFrontages } from '../src/modules/core_streetscape.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const APP_DIR = path.resolve(__dirname, '..');

test('PR #125: Binhu Ave & Huaidong Rd specs resolve valid road geometry and 13 owned lamp ways', () => {
  assert.equal(CORRIDOR_LAMP_OWNED_WAYS.size, 13);
  assert.ok(CORRIDOR_LAMP_OWNED_WAYS.has(BINHU_CORRIDOR_SPEC.eastWayId));
  assert.ok(CORRIDOR_LAMP_OWNED_WAYS.has(BINHU_CORRIDOR_SPEC.westWayId));
  assert.ok(CORRIDOR_LAMP_OWNED_WAYS.has(HUAIDONG_CORRIDOR_SPEC.wayA));
  assert.ok(CORRIDOR_LAMP_OWNED_WAYS.has(HUAIDONG_CORRIDOR_SPEC.wayB));

  const rsRaw = JSON.parse(fs.readFileSync(path.join(APP_DIR, 'public/data/roads.json'), 'utf8'));
  const rs = Array.isArray(rsRaw) ? rsRaw : rsRaw.r || [];
  const byId = new Map(rs.map((r) => [r.id, r]));

  const bhE = byId.get(BINHU_CORRIDOR_SPEC.eastWayId);
  const bhW = byId.get(BINHU_CORRIDOR_SPEC.westWayId);
  assert.ok(bhE?.p?.length >= 20, 'Binhu east way should exist with full polyline');
  assert.ok(bhW?.p?.length >= 20, 'Binhu west way should exist with full polyline');

  const hdgA = byId.get(HUAIDONG_CORRIDOR_SPEC.wayA).p;
  const hdgB = byId.get(HUAIDONG_CORRIDOR_SPEC.wayB).p;
  const hdgRuns = pairCenterline(hdgA, [hdgB], { step: 4, minZ: -2730, maxZ: -770, maxPairDist: 28 });
  assert.ok(hdgRuns.length >= 1 && hdgRuns.reduce((a, r) => a + r.length, 0) >= 200, 'Huaidong Rd paired centerline should cover full corridor');
});

test('PR #125: Binhu/Huaidong meshes, lamp dedup in signs/kitv, CORE_BOUNDS expansion, and underground power segments', () => {
  const sc = fs.readFileSync(path.join(APP_DIR, 'src/modules/street_corridors.js'), 'utf8');
  for (const name of [
    'binhu_rainbow_red',
    'binhu_rainbow_yellow',
    'binhu_rainbow_blue',
    'binhu_palace_masts',
    'binhu_palace_lanterns',
    'binhu_lake_rails',
    'binhu_deck_timber',
    'binhu_avenue_trees',
    'huaidong_avenue_trees',
  ]) {
    assert.match(sc, new RegExp(name), `missing mesh/group name: ${name}`);
  }
  assert.match(sc, /Math\.min\(13\.2,\s*Math\.max\(9\.8,\s*st\.gap \* 0\.5 \+ 4\.4\)\)/, 'Yudu red lane should adapt to paired road gap');

  const signs = fs.readFileSync(path.join(APP_DIR, 'src/modules/signs.js'), 'utf8');
  assert.match(signs, /CORRIDOR_LAMP_OWNED/);
  assert.match(signs, /skipCorridorLamp/);

  const kitv = fs.readFileSync(path.join(APP_DIR, 'src/modules/kitv.js'), 'utf8');
  assert.match(kitv, /CORRIDOR_LAMP_OWNED/);
  assert.match(kitv, /dedupCorridor/);

  assert.ok(CORE_BOUNDS.x1 >= 2500, `CORE_BOUNDS.x1 too narrow: ${CORE_BOUNDS.x1}`);
  const mockRoads = [{ id: 'hd1', n: '槐东路', c: 'secondary', w: 16, p: [[2100, -1400], [2020, -1620]] }];
  const mockBldgs = [{ id: 'hb1', h: 12, y: 0, p: [[2030, -1520], [2050, -1520], [2050, -1500], [2030, -1500]] }];
  const bays = selectCoreShopFrontages({ buildings: mockBldgs, roads: mockRoads, maxBays: 40 });
  assert.ok(bays.length >= 1, 'expected Huaidong Rd mock shopfront bays');

  const asm = fs.readFileSync(path.join(APP_DIR, 'src/modules/cityassembler.js'), 'utf8');
  assert.match(asm, /\[2476, -783, 1555, -2718\]/);
  assert.match(asm, /\[2900, -715, 1127, 897\]/);
  assert.match(asm, /\[995, 978, -680, 2340\]/);
});
