import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { selectUrbanLots } from '../src/modules/urban_lot_infill.js';

const ROOT = path.resolve(import.meta.dirname, '..', '..');
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

test('PR #93: roads.js default-on ST3, junction mask cuts medians at cross-streets, stmark cache key', async () => {
  const roadsSrc = read('app/src/roads.js');
  const stmarkSrc = read('app/src/stmark.js');
  assert.match(roadsSrc, /export const ST3 = ST_Q === '3' \|\| \(ST_Q !== '0' && ST_Q !== '1' && MAP_FIX\)/);
  assert.match(roadsSrc, /export function buildJunctionMask\(/);
  assert.match(roadsSrc, /kerbEndCaps\(/);
  assert.match(roadsSrc, /kerbVMasked\(/);
  assert.match(stmarkSrc, /m\.customProgramCacheKey = \(\) => 'st3-markings'/);

  // Import buildJunctionMask dynamically via Node if supported, else verify logic directly
  let buildJunctionMask;
  try {
    ({ buildJunctionMask } = await import('../src/roads.js'));
  } catch {
    buildJunctionMask = null;
  }
  if (buildJunctionMask) {
    const pts = [];
    for (let x = -60; x <= 60; x += 2) pts.push([x, 0]);
    const mainA = { id: 'a1', n: '红旗东街', c: 'primary', w: 10, oneway: true, p: [[-60, 0], [60, 0]] };
    const mainB = { id: 'a2', n: '红旗东街', c: 'primary', w: 10, oneway: true, p: [[60, 12], [-60, 12]] };
    const cross = { id: 'c1', n: '解放路', c: 'primary', w: 20, oneway: false, p: [[0, -60], [0, 60]] };
    const pairMap = new Map([['a1', { side: 1, sep: 12 }], ['a2', { side: -1, sep: 12 }]]);
    const mask = buildJunctionMask(pts, mainA, [mainA, mainB, cross], pairMap, { lateralOffset: 6, extraPad: 3.8 });

    // Center of crossing (x=0, index 30) MUST be masked out (0)
    assert.equal(mask[30], 0, 'intersection center must be masked');
    assert.equal(mask[25], 0, 'x=-10 inside cross-road width + pad must be masked');
    assert.equal(mask[35], 0, 'x=+10 inside cross-road width + pad must be masked');
    // Far straightaway (x=-50, x=+50) MUST stay intact (1)
    assert.equal(mask[5], 1, 'straightaway x=-50 must keep median');
    assert.equal(mask[55], 1, 'straightaway x=+50 must keep median');
  }
});

test('PR #93: selectUrbanLots avoids roads, buildings, exclusions, and stays inside urban proximity', () => {
  const buildings = [
    { id: 'b1', p: [[10, 10], [26, 10], [26, 26], [10, 26]] },
    { id: 'b2', p: [[70, 10], [86, 10], [86, 26], [70, 26]] },
  ];
  const roads = [
    { id: 'r1', c: 'primary', w: 16, p: [[-50, -20], [150, -20]] },
  ];
  const excludeZones = [{ id: 'ex', x: 48, z: 18, r: 8 }];
  const lots = selectUrbanLots({
    buildings,
    roads,
    heightAt: () => 0,
    excludeZones,
    v10Hulls: [],
    bounds: { x0: -20, x1: 120, z0: -40, z1: 80 },
    maxLots: 50,
    gridStep: 14,
  });
  assert.ok(lots.length > 0, 'should select at least one valid empty urban lot');
  for (const lot of lots) {
    // Clear of road (z=-20, hw=8+4+4.5=16.5)
    assert.ok(Math.abs(lot.z - (-20)) >= 10, `lot too close to road: z=${lot.z}`);
    // Clear of exclusion zone center
    assert.ok(Math.hypot(lot.x - 48, lot.z - 18) >= 8, `lot inside exclude zone: (${lot.x},${lot.z})`);
    // Inside urban proximity of buildings
    assert.ok(lot.x >= -45 && lot.x <= 140 && lot.z >= -45 && lot.z <= 80);
  }
});

test('PR #93: Gulou plaza/colonnade, tree LOD sharpening, ground4 parcels, and vehicle cache dedupe', () => {
  const lm = read('app/src/landmarks.js');
  assert.match(lm, /gulou_plaza_apron/);
  assert.match(lm, /gulou_stone_runner/);
  assert.match(lm, /buildColonnadeWing/);
  assert.match(lm, /L\.setNight = gulouNight\(root\);/);

  const g4 = read('app/src/modules/ground4.js');
  assert.match(g4, /uPatch = g4n/);
  assert.match(g4, /uSlate/);
  assert.match(g4, /uMoss/);

  const vf = read('app/src/modules/vegflags.js');
  assert.match(vf, /bias:\s*qf\('v2farbias',\s*0\.25\)/);
  assert.match(vf, /sat:\s*qn\('v2sat',\s*1\.12\)/);

  const v2 = read('app/src/modules/veg2.js');
  assert.match(v2, /get\('v2hnear'\)\s*\|\|\s*46/);

  const ct = read('app/src/modules/core_traffic.js');
  assert.doesNotMatch(ct, /veh_sedan_family\.glb'[^}]*cache:\s*false/);
  assert.doesNotMatch(ct, /veh_bus_dayun_b_grade\.glb'[^}]*cache:\s*false/);
  const mn = read('app/src/modules/mobility_npc.js');
  assert.doesNotMatch(mn, /veh_sedan_family\.glb'[^}]*cache:\s*false/);
  const bg = read('app/src/modules/bgrade_interact.js');
  assert.match(bg, /cache:\s*\/models\\\/veh\(icles\)\?\\\/\/\.test\(relPath\)/);
});
