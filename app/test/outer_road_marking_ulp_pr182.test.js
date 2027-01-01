import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(import.meta.dirname, '..', '..');
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

test('city.js snaps interpolated integer road metadata and uses anti-aliased rdDash', () => {
  const src = read('app/src/city.js');
  assert.match(src, /float rdDash\(float s, float onLen, float per\)/);
  assert.match(src, /rdCode = floor\(vRdA\.y \+ 0\.5\)/);
  assert.match(src, /lanes = mod\(rdCode, 16\.0\)/);
  assert.match(src, /ow = step\(15\.5, rdCode\)/);
  assert.match(src, /rk = floor\(vRdB\.x \+ 0\.5\)/);
  assert.match(src, /float per = ow > 0\.5 \? max\(lanes, 1\.0\) : max\(floor\(lanes \* 0\.5 \+ 0\.01\), 1\.0\);/);
  assert.match(src, /float dash = max\(rdDash\(s, 6\.0, 15\.0\), isGuide\);/);
  assert.match(src, /if \(rk < 7\.5 && w > 6\.05\)/);
  assert.match(src, /if \(ow < 0\.5 && lanes >= 1\.5\)/);
  assert.match(src, /rdDash\(s, 2\.0, 6\.0\)/);
  assert.match(src, /if \(float\(k\) >= per - 0\.5\) break;/);
  assert.match(src, /if \(rk < 7\.5 && w >= 6\.95 && fZ > 0\.01\)/);

  // Preserve locked metadata hooks
  assert.match(src, /road\.userData\.cityKind\s*=\s*'city_road'/);
  assert.match(src, /road\.userData\.wetKind\s*=\s*'asphalt'/);
  assert.match(src, /road\.userData\.hookKey\s*=\s*'city-road-st'/);
});

test('barycentric ULP perturbations around integer road metadata leave lanes/ow/per/rk invariant', () => {
  const epsList = [-1e-5, -1e-6, -1e-7, 0, 1e-7, 1e-6, 1e-5];
  const codes = [1, 2, 3, 4, 6, 8, 17, 18, 19, 20];
  const ranks = [4, 5, 6, 7];

  for (const code of codes) {
    const expOw = code >= 15.5 ? 1 : 0;
    const expLanes = code % 16;
    const expPer = expOw > 0.5 ? Math.max(expLanes, 1) : Math.max(Math.floor(expLanes * 0.5 + 0.01), 1);
    for (const eps of epsList) {
      const rdCode = Math.floor(code + eps + 0.5);
      const lanes = rdCode % 16;
      const ow = rdCode >= 15.5 ? 1 : 0;
      const per = ow > 0.5 ? Math.max(lanes, 1) : Math.max(Math.floor(lanes * 0.5 + 0.01), 1);
      assert.equal(ow, expOw, `ow drift for code=${code}, eps=${eps}`);
      assert.equal(lanes, expLanes, `lanes drift for code=${code}, eps=${eps}`);
      assert.equal(per, expPer, `per drift for code=${code}, eps=${eps}`);
      if (code === 3) assert.equal(per, 1, '3-lane two-way road must keep per=1');
    }
  }

  for (const rk of ranks) {
    for (const eps of epsList) {
      assert.equal(Math.floor(rk + eps + 0.5), rk, `rk drift for rk=${rk}, eps=${eps}`);
    }
  }
});

test('suburb_materials.js guards integer road-width checks against ULP drift', () => {
  const src = read('app/src/core/suburb_materials.js');
  assert.match(src, /if \(rw >= 5\.95 && vd < 340\.0\)/);
  assert.match(src, /float laneRef = rw >= 10\.95/);
  assert.match(src, /if \(rw >= 10\.95\)/);
  assert.match(src, /float lOff = rw >= 15\.95 \? 3\.5 : 3\.25;/);
  assert.match(src, /if \(rw >= 19\.95 && hw - 7\.0 > 1\.2\)/);
  assert.doesNotMatch(src, /rw >= 6\.0/);
  assert.doesNotMatch(src, /rw >= 11\.0/);
  assert.doesNotMatch(src, /rw >= 16\.0/);
  assert.doesNotMatch(src, /rw >= 20\.0/);
});

test('outer_corridors.js masks city_road white centerline under forceCenterYellow double yellow lines', () => {
  const src = read('app/src/modules/outer_corridors.js');
  assert.match(
    src,
    /if \(spec\.forceCenterYellow\) \{\s*addBox\(gAsphaltPatch, 0\.24, 0\.022, segLen \+ 0\.12, mx, y \+ 0\.032, mz, yaw, slopePitch\);\s*\}/
  );
});
