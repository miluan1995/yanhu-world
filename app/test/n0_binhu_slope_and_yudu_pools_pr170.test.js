import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { computeSlopedBoxParams } from '../src/modules/street_corridors.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '../..');
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

test('PR #170: computeSlopedBoxParams pitches +Z endpoint to match continuous terrain slope', () => {
  const flat = computeSlopedBoxParams(0, 10, 0, 0, 10, 10, 1.02);
  assert.ok(flat);
  assert.equal(flat.rotX, 0);
  assert.equal(flat.mx, 0);
  assert.equal(flat.my, 10);
  assert.equal(flat.mz, 5);
  assert.ok(Math.abs(flat.slopeLen - 10.2) < 1e-6);

  const up = computeSlopedBoxParams(0, 10, 0, 0, 10.25, 10, 1.02);
  assert.ok(up);
  assert.ok(up.rotX < 0, 'uphill along +Z must produce negative rotX in YXZ');
  assert.ok(Math.abs(up.rotX - (-Math.atan2(0.25, 10))) < 1e-6);
  assert.ok(up.slopeLen > 10.2);

  const steep = computeSlopedBoxParams(0, 0, 0, 0, 10, 10, 1.0);
  assert.equal(steep.rotX, -0.32, 'steep slope must clamp at -0.32 rad');

  assert.equal(computeSlopedBoxParams(5, 1, 5, 5, 3, 5), null, 'zero horizontal span returns null');
});

test('PR #170: street_corridors uses addSlopedBox for Binhu rainbow/rails and Yudu red bike lane + night pools', () => {
  const src = read('app/src/modules/street_corridors.js');
  assert.match(src, /addSlopedBox\(busRedG,\s*2\.1,\s*0\.04,/);
  assert.match(src, /addSlopedBox\(bucket,\s*0\.22,\s*0\.045,/);
  assert.match(src, /addSlopedBox\(bhLakeRailG,\s*0\.08,\s*0\.07,/);
  assert.match(src, /addSlopedBox\(busRedG,\s*1\.65,\s*0\.035,/);
  assert.match(src, /ydBikePools\+\+;/);
  assert.match(src, /\bydBikePools,\s*\n/);
});
