import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { evaluateBuildingSliver } from '../src/core/bldg_sanitise.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const APP_DIR = path.resolve(__dirname, '..');

test('PR #114: evaluateBuildingSliver hides narrow toothpicks and caps skinny towers while keeping normal buildings', () => {
  const rect = (w, l) => [[0, 0], [w, 0], [w, l], [0, l]];
  // Tiny area=14, h=21 toothpick (B06366-shaped)
  assert.equal(evaluateBuildingSliver(rect(3.5, 4.0), 21.0).action, 'hide');
  // Skinny tall tower minW=5.0, area=40, h=18
  const cap = evaluateBuildingSliver(rect(5.0, 8.0), 18.0);
  assert.equal(cap.action, 'cap');
  assert.ok(cap.h >= 7.2 && cap.h <= 9.6, `unexpected capped h=${cap.h}`);
  // Normal building untouched
  assert.equal(evaluateBuildingSliver(rect(12, 24), 18.0).action, 'keep');
  // Low guardhouse untouched
  assert.equal(evaluateBuildingSliver(rect(2.2, 3.0), 3.6).action, 'keep');
});

test('PR #114: ground4 masks urban core & tones down moss, bldgkit/aging soften dark streaks, infill covers full city', () => {
  const g4 = fs.readFileSync(path.join(APP_DIR, 'src/modules/ground4.js'), 'utf8');
  assert.match(g4, /inUrbanCore/);
  assert.match(g4, /\* 0\.08\)/);
  assert.match(g4, /uMoss/);

  const bk = fs.readFileSync(path.join(APP_DIR, 'src/bldgkit.js'), 'utf8');
  assert.match(bk, /I = 0\.22 \* age/);
  assert.match(bk, /Ls = mix\(1\.0, 0\.35, tl\)/);
  assert.match(bk, /max\(wall, vec3\(0\.24, 0\.23, 0\.21\)\)/);

  const ag = fs.readFileSync(path.join(APP_DIR, 'src/aging.js'), 'utf8');
  assert.match(ag, /1\.0 - 0\.14 \* rs \* k/);
  assert.match(ag, /1\.0 - 0\.12 \* dr \* k/);

  const infill = fs.readFileSync(path.join(APP_DIR, 'src/modules/urban_lot_infill.js'), 'utf8');
  assert.match(infill, /x1: 2450, z0: -2280, z1: 1680/);
  assert.match(infill, /maxCourtyardTrees = 2400/);
  assert.match(infill, /round-robin bucketing/);
});
