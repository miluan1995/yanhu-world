import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { gujieLayout, lineLength } from '../src/modules/gujie.js';
import { statueSpots, GROUPS } from '../src/modules/gujie_statues.js';

const roads = JSON.parse(fs.readFileSync(new URL('../public/data/roads.json', import.meta.url)));
const layout = gujieLayout(roads);
const spots = statueSpots(layout, roads);

const distToLine = (x, z) => Math.min(...layout.line.slice(1).map((b, i) => {
  const a = layout.line[i], dx = b[0] - a[0], dz = b[1] - a[1];
  const t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz)));
  return Math.hypot(x - a[0] - t * dx, z - a[1] - t * dz);
}));

test('盬街雕塑: 忠义春秋 and all eight groups get a place', () => {
  assert.deepEqual(spots.map((s) => s.name), ['忠义春秋', ...GROUPS]);
  assert.ok(spots[0].s > lineLength(layout.line) - 80, '关公像 stands near the south entrance');
});

test('盬街雕塑: on the centre line, off the plaza, spaced out, walkable on both sides', () => {
  for (const s of spots) {
    assert.ok(distToLine(s.x, s.z) < 0.1, s.name);
    assert.ok(Math.hypot(s.x, s.z) > 50, s.name + ' clear of the 钟楼 plaza');
    assert.ok(7.2 - (s.w + 0.3) / 2 > 5, s.name + ' leaves 5 m to each shopfront');
  }
  for (const a of spots) for (const b of spots) if (a !== b) assert.ok(Math.abs(a.s - b.s) > 24, `${a.name} / ${b.name}`);
});

test('盬街雕塑: no street, no statues', () => {
  assert.deepEqual(statueSpots({ line: [] }, []), []);
});
