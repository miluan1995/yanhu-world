import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { isOutsideN0Bounds } from '../src/modules/bgrade_interact.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const APP_ROOT = path.resolve(__dirname, '..');

test('PR #162: isOutsideN0Bounds excludes N0 core ±16m and catches outer corridors', () => {
  assert.equal(isOutsideN0Bounds(0, 0), false, 'Zhonglou center must remain inside N0');
  assert.equal(isOutsideN0Bounds(-836, -2314), false, 'SW corner with 16m pad must remain inside N0');
  assert.equal(isOutsideN0Bounds(2479, 1713), false, 'NE corner with 16m pad must remain inside N0');
  assert.equal(isOutsideN0Bounds(2645.4, -5327.8), true, 'Airport Ave bus bay must be outside N0');
  assert.equal(isOutsideN0Bounds(3200.0, -2225.0), true, 'Hedong East St must be outside N0');
  assert.equal(isOutsideN0Bounds(-2412.3, -1854.6), true, 'Shenghui Rd must be outside N0');
});

test('PR #162: bgrade_interact.js resnaps outer props on city streaming load updates', () => {
  const src = fs.readFileSync(path.join(APP_ROOT, 'src/modules/bgrade_interact.js'), 'utf8');
  assert.match(src, /function resnapOuterPropsToGround\(/, 'must define resnapOuterPropsToGround');
  assert.match(src, /lastCityLoads/, 'must track lastCityLoads');
  assert.match(src, /window\.__cityStats\?\.loads/, 'must poll window.__cityStats?.loads');
  assert.match(src, /isOutsideN0Bounds\(rec\.x,\s*rec\.z\)/, 'must strictly gate resnap to outside N0');
  assert.match(src, /window\.__syncBGrade\s*=/, 'must expose window.__syncBGrade hook');
});

test('PR #162: outer_corridors.js samples local offset elevation for red bike lanes and junctions', () => {
  const src = fs.readFileSync(path.join(APP_ROOT, 'src/modules/outer_corridors.js'), 'utf8');
  assert.match(src, /sampleOuterY\(bx,\s*bz\)/, 'red bike lane strip must sample local offset (bx, bz)');
  assert.match(src, /sampleOuterY\(px,\s*pz\)/, 'red bike lane bollards/posts must sample local offset (px, pz)');
  assert.match(src, /sampleOuterY\(cx,\s*cz\)/, 'special junction crossing strips must sample local offset (cx, cz)');
  assert.match(src, /sampleOuterY\(pxB,\s*pzB\)/, 'special junction bollards must sample local offset (pxB, pzB)');
});
