import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { findRecycleSlot, selectCoreTrafficTracks } from '../src/modules/core_traffic.js';
import { selectStreetLifeSlots } from '../src/modules/street_life.js';
import { DOWNTOWN_HUB_NPC_ANCHORS } from '../src/modules/mobility_npc.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '../..');
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

test('PR #130: findRecycleSlot spawns within camera ring, avoids junctions, and respects minClear', () => {
  const tracks = selectCoreTrafficTracks([
    { id: 't1', n: '红旗东街', w: 18, oneway: 0, p: [[-200, 0], [400, 0]] },
  ]);
  const slot = findRecycleSlot(tracks, [], 0, 0, {
    minDist: 75,
    maxDist: 160,
    minClear: 18,
    junctions: [{ cx: 80, cz: 0 }],
    seed: 0,
  });
  assert.ok(slot, 'should find a valid recycle slot');
  const d = Math.hypot(slot.x, slot.z);
  assert.ok(d >= 75 && d <= 160, `slot distance ${d} out of [75, 160]`);
  assert.ok(Math.hypot(slot.x - 80, slot.z) >= 22, 'slot should stay clear of junction');

  // If the only track is densely occupied, returns null instead of overlapping
  const blockers = [];
  for (let x = -200; x <= 400; x += 15) {
    blockers.push({ trackIdx: 0, x, z: 4.14 });
    blockers.push({ trackIdx: 1, x, z: -4.14 });
  }
  const blocked = findRecycleSlot(tracks, blockers, 0, 0, { minDist: 75, maxDist: 160, minClear: 18, seed: 0 });
  assert.equal(blocked, null, 'should refuse overlapping placement');
});

test('PR #130: selectStreetLifeSlots prioritizes core roads and adds benches & floral planters', () => {
  const roads = [
    { id: 'r_minor', n: '无名支路', c: 'tertiary', w: 12, p: [[400, 400], [800, 400]] },
    { id: 'r_core', n: '人民南路', c: 'primary', w: 16, p: [[600, -1000], [600, -600]] },
  ];
  const res = selectStreetLifeSlots({ roads, maxCars: 20, maxBikeRacks: 10, maxBins: 10, maxBenches: 10, maxPlanters: 10 });
  assert.ok(res.benches.length >= 3, `expected >= 3 benches, got ${res.benches.length}`);
  assert.ok(res.planters.length >= 3, `expected >= 3 planters, got ${res.planters.length}`);
  assert.ok(res.benches[0].z < 0, 'core arterial road should be prioritized before minor road');

  const slSrc = read('app/src/modules/street_life.js');
  assert.match(slSrc, /streetlife-benches/);
  assert.match(slSrc, /streetlife-planters/);
  assert.match(slSrc, /noAO\s*=\s*true/);
});

test('PR #130: DOWNTOWN_HUB_NPC_ANCHORS adds 10 lazy hub pedestrians across 5 downtown nodes', () => {
  assert.equal(DOWNTOWN_HUB_NPC_ANCHORS.length, 10);
  const hubs = new Set(DOWNTOWN_HUB_NPC_ANCHORS.map((a) => a.hub));
  assert.equal(hubs.size, 5);
  assert.ok(DOWNTOWN_HUB_NPC_ANCHORS.every((a) => a.isOuter === true), 'all hub anchors must stay lazy (isOuter: true)');

  const mnSrc = read('app/src/modules/mobility_npc.js');
  assert.match(mnSrc, /deferExtraNpcs/);
  assert.match(mnSrc, /slice\(0,\s*(36|42)\)/);
});
