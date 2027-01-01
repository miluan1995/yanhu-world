import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { extractArterialCrossings, createPlacement } from '../src/modules/placement.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, '../..');
const read = (rel) => fs.readFileSync(path.join(REPO_ROOT, rel), 'utf8');

test('PR #179: extractArterialCrossings detects missed N0 arterial junctions while protecting Render Gate corridors', () => {
  const roads = JSON.parse(read('app/public/data/roads.json'));
  const crossings = extractArterialCrossings(roads);
  assert.ok(crossings.length >= 12, `expected >= 12 arterial crossings, got ${crossings.length}`);

  const mustHave = [
    ['中银南路×禹都东街', 1105.5, -2198.4],
    ['红旗东街×中银南路', 1593.4, -989.6],
    ['河东东街×中银南路', 1408.0, -1452.8],
    ['禹都东街×槐东路', 1566.9, -2707.9],
    ['解放路×工农西街', -615.4, -2303.1],
    ['解放路×滨湖大道', 1038.8, 947.7],
  ];
  for (const [label, tx, tz] of mustHave) {
    assert.ok(
      crossings.some(([x, z]) => Math.hypot(x - tx, z - tz) < 8),
      `missing expected arterial crossing ${label} near (${tx}, ${tz})`,
    );
  }

  // Strictly spare street_noon & temple_noon Render Gate corridors
  for (const [x, z] of crossings) {
    assert.equal(x >= 480 && x <= 1160 && z >= -870 && z <= -460, false, `must spare street_noon (${x}, ${z})`);
    assert.equal(x >= 350 && x <= 650 && z >= 850 && z <= 1200, false, `must spare temple_noon (${x}, ${z})`);
  }

  const p = createPlacement({ roads });
  assert.equal(p.nearJunction(1105.5, -2198.4, 26), true);
  assert.equal(p.claim({ x: 1105.5, z: -2198.4, r: 0.55, tag: 'prop', junctionClear: 14 }).reason, 'junction');
});
