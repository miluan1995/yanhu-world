import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { selectCoreTrafficTracks } from '../src/modules/core_traffic.js';
import { CORRIDOR_LAMP_OWNED_WAYS, OUTER_HANDOFF_SPECS, pairCenterline } from '../src/modules/street_corridors.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '../..');
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

test('PR #132: core_traffic excludes gujie and pedestrian streets even when wide', () => {
  const tracks = selectCoreTrafficTracks([
    { id: 'gj', n: '盬街', c: 'gujie', w: 14, oneway: 0, p: [[0, 0], [400, 0]] },
    { id: 'ped', n: '八一市场', c: 'pedestrian', w: 12, oneway: 0, p: [[0, 20], [400, 20]] },
    { id: 'art', n: '解放路', c: 'primary', w: 16, oneway: 0, p: [[0, 40], [400, 40]] },
  ]);
  assert.equal(tracks.length, 2, 'only arterial primary road should emit vehicle tracks');
  assert.ok(tracks.every((t) => t.name === '解放路'));
});

test('PR #132: outer handoff link, 3 gateway gantries, 36 owned lamp ways, and underground poles', () => {
  assert.equal(CORRIDOR_LAMP_OWNED_WAYS.size, 36);
  const rsRaw = JSON.parse(fs.readFileSync(path.join(ROOT, 'app/public/data/roads.json'), 'utf8'));
  const rs = Array.isArray(rsRaw) ? rsRaw : rsRaw.r || [];
  const byId = new Map(rs.map((r) => [r.id, r]));

  const sl = OUTER_HANDOFF_SPECS.saltlakeLink;
  const runs = pairCenterline(byId.get(sl.wayA).p, [byId.get(sl.wayB).p], { step: 4, minZ: sl.minZ, maxZ: sl.maxZ, maxPairDist: 28 });
  assert.ok(runs.length >= 1 && runs[0].length >= 100, 'saltlake handoff paired centerline should cover link');
  assert.equal(OUTER_HANDOFF_SPECS.gatewayTargets.length, 3);

  const asm = read('app/src/modules/cityassembler.js');
  assert.match(asm, /\[-99, -281, 168, 432\]/);
  assert.match(asm, /\[1214, 1241, 1670, 1990\]/);

  for (const rel of ['app/src/modules/signs.js', 'app/src/modules/kitv.js']) {
    const src = read(rel);
    assert.match(src, /way\/484225997/);
    assert.match(src, /way\/484226008/);
  }
});
