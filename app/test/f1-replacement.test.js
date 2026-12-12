import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const source = await readFile(new URL('../src/main.js', import.meta.url), 'utf8');

test('B03533 GLB replacement is opt-in and restricted to the sample ID', () => {
  assert.match(source, /get\('f1glb'\) === '1'/);
  assert.match(source, /BID === 'B03533'/);
  assert.match(source, /models\/f1\/B03533_sample_v5\.glb/);
  assert.match(source, /root\.rotation\.x = Math\.PI \/ 2/);
});

test('failed GLB loading falls back to the original merged geometry', () => {
  assert.match(source, /F1 GLB replacement unavailable; using original B03533 chunk geometry/);
  assert.match(source, /if \(!STH\.has\(b0\.id\) && !\(F1_REPLACEMENT && BID === 'B03533'\)\)/);
});

test('source collision and door metadata remain outside the render-only replacement branch', () => {
  const loop = source.indexOf('for (const b0 of LDB.length');
  const chunkGate = source.indexOf("if (!STH.has(b0.id) && !(F1_REPLACEMENT && BID === 'B03533'))");
  const door = source.indexOf('BLDG_DOOR.set(BID');
  const collision = source.indexOf('const rec = { p, top: y1, minx, maxx, minz, maxz }');
  assert.ok(loop >= 0 && chunkGate > loop);
  assert.ok(door > chunkGate);
  assert.ok(collision > chunkGate);
});

test('GLB meshes carry the stable building ID for raycast identity lookup', () => {
  assert.match(source, /o\.userData\.bldgId = 'B03533'/);
  assert.match(source, /if \(!B\) return mesh\?\.userData\?\.bldgId \|\| null/);
});
