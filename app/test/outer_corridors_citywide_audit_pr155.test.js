import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  ALL_OUTER_CORRIDOR_SPECS,
  computeEffectiveGreenGap,
  extractOuterCorridorRuns,
} from '../src/modules/outer_corridors.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '../..');
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

test('PR #155: computeEffectiveGreenGap expands asymmetric paired green_belt widths while preserving wide/narrow bounds', () => {
  // E02 河东东街 near (5775.7, -4477.8): sep≈11.2, hwB=5.9 => outerOffset≈11.5, raw=0
  assert.equal(computeEffectiveGreenGap(11.2, 11.5), 5.2);
  // Wide boulevard keeps its larger raw gap
  assert.equal(computeEffectiveGreenGap(20.4, 14.45), 14.4);
  // Narrow/unpaired stays at raw
  assert.equal(computeEffectiveGreenGap(9.3, 12.1), 0);
  assert.equal(computeEffectiveGreenGap(0, 4.75), 0);
});

test('PR #155: extractOuterCorridorRuns emits asymmetric gapDx/gapDz offsets for unequal paired ways on E02', () => {
  const atlas = JSON.parse(read('app/public/data/city_atlas.json'));
  const world = JSON.parse(read('app/public/data/world.json'));
  const e02 = ALL_OUTER_CORRIDOR_SPECS.find((s) => s.id === 'E02_hedong_east_ext');
  assert.ok(e02, 'E02_hedong_east_ext spec present');
  const runs = extractOuterCorridorRuns(atlas.roads, e02, world.extent);
  const shifted = runs
    .flatMap((r) => r.samples)
    .filter((s) => s.paired && Math.hypot(s.x - 5775.7, s.z - (-4477.8)) < 120 && (Math.abs(s.gapDx || 0) > 0.2 || Math.abs(s.gapDz || 0) > 0.2));
  assert.ok(shifted.length > 0, 'E02 near (5775.7, -4477.8) should emit non-zero gapDx/gapDz for unequal paired ways');
});

test('PR #155: all 53 corridors remain unique and 4 viaduct-overlapped corridors declare viaductCuts capsules', () => {
  const ids = ALL_OUTER_CORRIDOR_SPECS.map((s) => s.id);
  assert.ok(ids.length >= 53);
  assert.equal(new Set(ids).size, ids.length);

  const byId = new Map(ALL_OUTER_CORRIDOR_SPECS.map((s) => [s.id, s]));
  for (const id of ['E01_xueyuan_rd', 'E02_hedong_east_ext', 'C06_liuhe_east_rd', 'D02_shenghui_south_rd']) {
    const cuts = byId.get(id)?.viaductCuts || [];
    assert.ok(cuts.length >= 1, `${id} must declare viaductCuts`);
    for (const c of cuts) {
      assert.equal(c.length, 5, `${id} viaductCuts entry must be [ax, az, bx, bz, r]`);
      assert.ok(c[4] >= 16, `${id} viaductCuts radius should clear deck width`);
    }
  }
});

test('PR #155: outer_corridors wires viaductCuts, curb/planter asphaltPatch cover, and effective greenGap shift', () => {
  const ocSrc = read('app/src/modules/outer_corridors.js');
  assert.match(ocSrc, /for \(const \[ax, az, bx, bz, r\] of spec\.viaductCuts \|\| \[\]\)/);
  assert.match(ocSrc, /segDist2\(x, z, ax, az, bx, bz\) < r \* r/);
  assert.match(ocSrc, /const isCurbOrPlanter = mk === 'curb_median' \|\| mk === 'planter_median';/);
  assert.match(ocSrc, /const greenGap = computeEffectiveGreenGap\(a\.sep, a\.outerOffset\);/);
  assert.match(ocSrc, /const gx = mx \+ \(a\.gapDx \|\| 0\);/);
});
