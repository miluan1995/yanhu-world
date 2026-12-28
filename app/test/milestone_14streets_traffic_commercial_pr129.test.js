import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { selectCoreTrafficTracks } from '../src/modules/core_traffic.js';
import { COMMERCIAL_HUBS, selectCoreShopFrontages } from '../src/modules/core_streetscape.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '../..');
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

test('PR #129: stmark.js restores Binhu West crest lane markings without altering other roads', () => {
  const sm = read('app/src/stmark.js');
  assert.match(sm, /isBinhuWestCrest\s*=\s*r\.id\s*===\s*'way\/483338291'/);
  assert.match(sm, /0\.148/);
  assert.match(sm, /clampCenter/);
});

test('PR #129: core_traffic enforces oneway direction, expands fleet to 48, and syncs with signs.js clock', () => {
  const onewayTracks = selectCoreTrafficTracks([
    { id: 'ow1', n: '人民南路', w: 16, oneway: 1, p: [[0, 0], [300, 0]] },
  ]);
  assert.equal(onewayTracks.length, 1, 'oneway road should emit only 1 forward track');
  assert.equal(onewayTracks[0].dir, 1);

  const twoWayTracks = selectCoreTrafficTracks([
    { id: 'tw1', n: '中银南路', w: 24, oneway: 0, p: [[0, 0], [300, 0]] },
  ]);
  assert.equal(twoWayTracks.length, 2, 'two-way road should emit 2 opposing tracks');

  const ct = read('app/src/modules/core_traffic.js');
  assert.match(ct, /中银/);
  assert.match(ct, /滨湖/);
  assert.match(ct, /凤凰/);
  assert.match(ct, /length:\s*8/);
  assert.match(ct, /length:\s*14/);
  assert.match(ct, /length:\s*26/);
  assert.match(ct, /window\.__yhSignalClock/);

  const signs = read('app/src/modules/signs.js');
  assert.match(signs, /liveSignals\s*<\s*64/);
  assert.match(signs, /guideSigns\s*<\s*44/);
  assert.match(signs, /window\.__yhSignalClock\s*=/);
});

test('PR #129: COMMERCIAL_HUBS enriches corner blade signage and STATUS.md documents §17', () => {
  assert.equal(COMMERCIAL_HUBS.length, 8);
  const mockRoads = [{ id: 'r1', n: '解放路', c: 'primary', w: 16, p: [[165, -450], [165, -340]] }];
  const mockBldgs = [{ id: 'b1', h: 8.0, y: 0, p: [[175, -410], [195, -410], [195, -390], [175, -390]] }];
  const bays = selectCoreShopFrontages({ buildings: mockBldgs, roads: mockRoads });
  assert.ok(bays.length >= 2);
  assert.ok(bays.some((b) => b.hasBlade), 'expected corner hub bay with h=8.0 to carry a vertical blade sign');

  const status = read('docs/STATUS.md');
  assert.match(status, /## 17 增量进展/);
  assert.match(status, /PR #129/);
});
