import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '../..');
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

test('PR #171: street_corridors uses addSlopedRoadsideHedge and sloped hdwRailG across remaining N0 avenues', () => {
  const src = read('app/src/modules/street_corridors.js');
  assert.match(src, /const addSlopedRoadsideHedge = \(/);
  assert.match(src, /addSlopedBox\(hdwRailG,\s*0\.06,\s*0\.06,/);
  const calls = src.match(/addSlopedRoadsideHedge\(/g) || [];
  assert.ok(calls.length >= 8, `expected >= 8 addSlopedRoadsideHedge calls (S06, S07x2, S09, S11-S14), got ${calls.length}`);
});

test('PR #171: S04 红旗东街 spec stays untouched for Render Gate street_noon safety', () => {
  const src = read('app/src/modules/street_corridors.js');
  assert.match(src, /export const HONGQI_CORRIDOR_SPEC = \{/);
  assert.match(src, /overpassTarget:\s*\{\s*x:\s*1265,\s*z:\s*-852\s*\}/);
});
