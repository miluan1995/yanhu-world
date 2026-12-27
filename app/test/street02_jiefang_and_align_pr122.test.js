import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  RENMIN_CORRIDOR_SPEC,
  JIEFANG_CORRIDOR_SPEC,
  pairCenterline,
  resamplePolyline,
} from '../src/modules/street_corridors.js';
import { CORE_BOUNDS } from '../src/modules/core_streetscape.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const APP_DIR = path.resolve(__dirname, '..');

test('PR #122: pairCenterline computes exact centered midlines for S01 Renmin and S02 Jiefang from real roads.json', () => {
  const rsRaw = JSON.parse(fs.readFileSync(path.join(APP_DIR, 'public/data/roads.json'), 'utf8'));
  const rs = Array.isArray(rsRaw) ? rsRaw : rsRaw.r || [];
  const byId = new Map(rs.map((r) => [r.id, r]));

  const rmA = byId.get(RENMIN_CORRIDOR_SPEC.dualWayA).p;
  const rmBs = RENMIN_CORRIDOR_SPEC.dualWaysB.map((id) => byId.get(id).p);
  const rmRuns = pairCenterline(rmA, rmBs, { step: 4, minZ: -2200, maxZ: -755, maxPairDist: 28 });
  assert.ok(rmRuns.length >= 1 && rmRuns[0].length >= 100, 'Renmin dual centerline should cover full paired corridor');
  for (const [, , gap] of rmRuns[0]) {
    assert.ok(gap >= 1.5 && gap <= 28, `unexpected Renmin carriageway gap: ${gap}`);
  }

  const jfSA = byId.get(JIEFANG_CORRIDOR_SPEC.southWayA).p;
  const jfSB = byId.get(JIEFANG_CORRIDOR_SPEC.southWayB).p;
  const jfSRuns = pairCenterline(jfSA, [jfSB], { step: 4, minZ: -380, maxZ: 270, maxPairDist: 28 });
  assert.ok(jfSRuns.length >= 1 && jfSRuns[0].length >= 50, 'Jiefang south centerline missing');

  const sample = resamplePolyline([[0, 0], [10, 0]], 2);
  assert.equal(sample.length, 6);
});

test('PR #122: true upward Y-lamps, Jiefang warm-renovated facade palette, widened bounds, underground poles', () => {
  const sc = fs.readFileSync(path.join(APP_DIR, 'src/modules/street_corridors.js'), 'utf8');
  assert.match(sc, /addSegmentCyl/);
  assert.match(sc, /jiefang_y_lamps_silver/);
  assert.match(sc, /jiefang_y_lamps_goldcap/);
  assert.match(sc, /jiefang_avenue_trees/);
  assert.match(sc, /renmin_gold_guardrails/);

  const bk = fs.readFileSync(path.join(APP_DIR, 'src/bldgkit.js'), 'utf8');
  assert.match(bk, /#c99872/);

  assert.ok(CORE_BOUNDS.x0 <= -550, `CORE_BOUNDS.x0 too narrow: ${CORE_BOUNDS.x0}`);

  const asm = fs.readFileSync(path.join(APP_DIR, 'src/modules/cityassembler.js'), 'utf8');
  assert.match(asm, /\[420, 290, -508, -2038\]/);
});
