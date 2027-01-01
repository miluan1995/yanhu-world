import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { FINAL_FLAT_CULVERT_ICS, isFinalFlatCulvertViaduct } from '../src/modules/viaducts.js';
import { ALL_OUTER_CORRIDOR_SPECS } from '../src/modules/outer_corridors.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, '../..');
const read = (rel) => fs.readFileSync(path.join(REPO_ROOT, rel), 'utf8');

test('PR #181: isFinalFlatCulvertViaduct drops 16 culvert spans and 8 abutments while keeping MO04 expressway overpass intact', () => {
  const data = JSON.parse(read('app/public/data/viaducts.json'));
  assert.deepEqual([...FINAL_FLAT_CULVERT_ICS].sort(), ['WB04', 'WB05', 'WB12']);

  const droppedSpans = data.spans.filter((sp) => isFinalFlatCulvertViaduct(sp));
  const keptSpans = data.spans.filter((sp) => !isFinalFlatCulvertViaduct(sp));
  const droppedAbuts = (data.abutments || []).filter((a) => isFinalFlatCulvertViaduct(a));

  assert.equal(droppedSpans.length, 16, 'must drop 4 WB04 + 5 WB05 + 3 WB12 + 4 MO04 low culvert spans');
  assert.equal(droppedAbuts.length, 8, 'must drop 2 WB04 + 2 WB05 + 2 WB12 + 2 w1182389641 abutments');

  // MO04 real 4.4-6.0 m expressway overpass spans & abutments MUST remain intact
  const keptIds = new Set(keptSpans.map((sp) => sp.id));
  for (const keepId of ['w227362969', 'w227362974', 'w227362977', 'w227362978', 'w1087373504', 'w1087373506']) {
    assert.ok(keptIds.has(keepId), `MO04 real expressway span ${keepId} must remain intact`);
  }
  const mo04KeptAbuts = (data.abutments || []).filter((a) => a.ic === 'MO04' && !isFinalFlatCulvertViaduct(a));
  assert.equal(mo04KeptAbuts.length, 4, 'MO04 must keep its 4 expressway overpass abutments');

  // MO04 low 2.6 m culvert w1182389641 MUST be dropped
  assert.equal(keptIds.has('w1182389641'), false, 'MO04 low culvert w1182389641 must be removed');
  assert.equal((data.abutments || []).filter((a) => a.way === 'w1182389641' && isFinalFlatCulvertViaduct(a)).length, 2);

  // All major real interchanges stay intact
  const keptIcs = new Set(keptSpans.map((sp) => sp.ic).filter(Boolean));
  for (const reqIc of ['IC04', 'IC05', 'IC06', 'IC07', 'IC08', 'IC11', 'IC12', 'IC13', 'IC16', 'IC18', 'RV01', 'FB1', 'FB2', 'FB3', 'WB10', 'MO04']) {
    assert.ok(keptIcs.has(reqIc), `real interchange/bridge ${reqIc} must remain intact`);
  }

  const vdSrc = read('app/src/modules/viaducts.js');
  assert.match(vdSrc, /spans\.splice\(0,\s*spans\.length,\s*\.\.\.spans\.filter\(\(sp\) => !isFinalFlatCulvertViaduct\(sp\)\)\);/);
  assert.match(vdSrc, /piers\.splice\(0,\s*piers\.length,\s*\.\.\.piers\.filter\(\(p\) => !isFinalFlatCulvertViaduct\(p\)\)\);/);
  assert.match(vdSrc, /abutments\.splice\(0,\s*abutments\.length,\s*\.\.\.abutments\.filter\(\(a\) => !isFinalFlatCulvertViaduct\(a\)\)\);/);
});

test('PR #181: C05_anyi_west_rd adds WB06 west-end junctionCut [695, -8970, 56]', () => {
  const anyi = ALL_OUTER_CORRIDOR_SPECS.find((s) => s.id === 'C05_anyi_west_rd');
  assert.ok(anyi, 'C05_anyi_west_rd must exist');
  assert.ok(
    anyi.junctionCuts.some(([x, z, r]) => x === 695 && z === -8970 && r === 56),
    'expected [695, -8970, 56] in C05_anyi_west_rd.junctionCuts',
  );
});
