import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { OUTER_FLAT_CULVERT_ICS, isOuterFlatCulvertViaduct } from '../src/modules/viaducts.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, '../..');
const read = (rel) => fs.readFileSync(path.join(REPO_ROOT, rel), 'utf8');

test('PR #180: isOuterFlatCulvertViaduct drops exactly 27 WB06/WB14/WB15 spans and 8 abutments without touching real interchanges', () => {
  const data = JSON.parse(read('app/public/data/viaducts.json'));
  assert.deepEqual([...OUTER_FLAT_CULVERT_ICS].sort(), ['WB06', 'WB14', 'WB15']);

  const droppedSpans = data.spans.filter((sp) => isOuterFlatCulvertViaduct(sp));
  const keptSpans = data.spans.filter((sp) => !isOuterFlatCulvertViaduct(sp));
  const droppedAbuts = (data.abutments || []).filter((a) => isOuterFlatCulvertViaduct(a));

  assert.equal(droppedSpans.length, 27, 'must drop 13 WB06 + 5 WB14 + 9 WB15 spans');
  assert.equal(droppedAbuts.length, 8, 'must drop 4 WB06 + 2 WB14 + 2 WB15 abutments');

  const keptIcs = new Set(keptSpans.map((sp) => sp.ic).filter(Boolean));
  for (const reqIc of ['IC04', 'IC05', 'IC06', 'IC07', 'IC08', 'IC11', 'IC12', 'IC13', 'IC16', 'IC18', 'RV01', 'FB1', 'FB2', 'FB3', 'WB10', 'WB12']) {
    assert.ok(keptIcs.has(reqIc), `real interchange/bridge ${reqIc} must remain intact`);
  }
  for (const badIc of ['WB06', 'WB14', 'WB15']) {
    assert.equal(keptIcs.has(badIc), false, `outer flat culvert ${badIc} must not remain`);
  }

  const vdSrc = read('app/src/modules/viaducts.js');
  assert.match(vdSrc, /spans\.splice\(0,\s*spans\.length,\s*\.\.\.spans\.filter\(\(sp\) => !isOuterFlatCulvertViaduct\(sp\)\)\);/);
  assert.match(vdSrc, /piers\.splice\(0,\s*piers\.length,\s*\.\.\.piers\.filter\(\(p\) => !isOuterFlatCulvertViaduct\(p\)\)\);/);
  assert.match(vdSrc, /abutments\.splice\(0,\s*abutments\.length,\s*\.\.\.abutments\.filter\(\(a\) => !isOuterFlatCulvertViaduct\(a\)\)\);/);
});
