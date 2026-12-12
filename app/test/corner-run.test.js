import test from 'node:test';
import assert from 'node:assert/strict';
import { computeCornerRun } from '../src/modules/corner_run.js';

test('bm.corner_run: rectangle snaps each wall to whole integer bays with u0=0 at corners', () => {
  // 10.0m x 6.5m rectangle with 3.4m bay -> 3 bays and 2 bays
  const rect = [{ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 10, y: 6.5 }, { x: 0, y: 6.5 }];
  const res = computeCornerRun(rect, 3.4);
  assert.equal(res.length, 4);
  assert.equal(res[0].bays, 3);
  assert.equal(res[0].u0, 0);
  assert.equal(res[0].u1, 3);
  assert.equal(res[1].bays, 2);
  assert.equal(res[1].u0, 0);
  assert.equal(res[1].u1, 2);
  assert.ok(res.every(e => e.isCornerStart && e.isCornerEnd));
});

test('bm.corner_run: merges collinear OSM sub-edges into one continuous whole-bay run', () => {
  // Bottom wall split into 3 collinear segments: 2.0m + 5.0m + 3.0m = 10.0m (3 bays total)
  const poly = [
    { x: 0, y: 0 }, { x: 2, y: 0 }, { x: 7, y: 0 }, { x: 10, y: 0 },
    { x: 10, y: 6.8 }, { x: 0, y: 6.8 },
  ];
  const res = computeCornerRun(poly, 3.4);
  assert.equal(res[0].bays, 3);
  assert.equal(res[1].bays, 3);
  assert.equal(res[2].bays, 3);
  assert.equal(res[0].u0, 0);
  assert.ok(Math.abs(res[0].u1 - 0.6) < 1e-6);
  assert.ok(Math.abs(res[1].u0 - 0.6) < 1e-6);
  assert.ok(Math.abs(res[1].u1 - 2.1) < 1e-6);
  assert.equal(res[2].u1, 3);
  assert.equal(res[0].isCornerStart, true);
  assert.equal(res[1].isCornerStart, false);
  assert.equal(res[2].isCornerEnd, true);
});
