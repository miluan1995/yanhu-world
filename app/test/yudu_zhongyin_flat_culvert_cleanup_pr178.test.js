import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { FLAT_CANAL_CULVERT_ICS, isFlatCanalCulvertViaduct } from '../src/modules/viaducts.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, '../..');
const read = (rel) => fs.readFileSync(path.join(REPO_ROOT, rel), 'utf8');

test('PR #178: isFlatCanalCulvertViaduct drops exactly 19 WB07-WB09 spans and 8 abutments without touching real interchanges', () => {
  const data = JSON.parse(read('app/public/data/viaducts.json'));
  assert.deepEqual([...FLAT_CANAL_CULVERT_ICS].sort(), ['WB07', 'WB08', 'WB09']);

  const droppedSpans = data.spans.filter((sp) => isFlatCanalCulvertViaduct(sp));
  const keptSpans = data.spans.filter((sp) => !isFlatCanalCulvertViaduct(sp));
  const droppedAbuts = (data.abutments || []).filter((a) => isFlatCanalCulvertViaduct(a));

  assert.equal(droppedSpans.length, 19, 'must drop 4 WB07-WB09 decks + 15 colliding approaches');
  assert.equal(droppedAbuts.length, 8, 'must drop 8 WB07-WB09 abutments');

  const droppedIds = new Set(droppedSpans.map((sp) => sp.id));
  for (const id of ['w483894489', 'w483894468', 'w376406467', 'w1178243960', 'w848210998', 'w848211000']) {
    assert.ok(droppedIds.has(id), `expected colliding span ${id} to be filtered`);
  }

  const keptIcs = new Set(keptSpans.map((sp) => sp.ic).filter(Boolean));
  for (const reqIc of ['IC04', 'IC05', 'IC06', 'IC07', 'IC08', 'IC11', 'IC12', 'IC13', 'IC16', 'IC18', 'RV01', 'FB1', 'FB2', 'FB3', 'WB10']) {
    assert.ok(keptIcs.has(reqIc), `real interchange/bridge ${reqIc} must remain intact`);
  }
  for (const badIc of ['WB07', 'WB08', 'WB09']) {
    assert.equal(keptIcs.has(badIc), false, `flat culvert ${badIc} must not remain`);
  }

  const vdSrc = read('app/src/modules/viaducts.js');
  assert.match(vdSrc, /const spans = data\.spans\.filter\(\(sp\) => !isFlatCanalCulvertViaduct\(sp\)\);/);
  assert.match(vdSrc, /const piers = \(data\.piers \|\| \[\]\)\.filter\(\(p\) => !isFlatCanalCulvertViaduct\(p\)\);/);
  assert.match(vdSrc, /const abutments = \(data\.abutments \|\| \[\]\)\.filter\(\(a\) => !isFlatCanalCulvertViaduct\(a\)\);/);
});
