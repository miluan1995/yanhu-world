import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { selectCoreTrafficTracks } from '../src/modules/core_traffic.js';

const ROOT = path.resolve(import.meta.dirname, '..', '..');
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');
const readJSON = (rel) => JSON.parse(read(rel));

test('PR #190: isVillageOnSaltlakeApproach removes sl-villages #847 beside Salt Lake Ave south while sparing z > 1650', () => {
  const slSrc = read('app/src/saltlake.js');
  const start = slSrc.indexOf('export function isVillageOnSaltlakeApproach(');
  const end = slSrc.indexOf('\n}', start) + 2;
  assert.ok(start >= 0 && end > start);
  const fn = new Function(slSrc.slice(start, end).replace('export function isVillageOnSaltlakeApproach', 'return function isVillageOnSaltlakeApproach'))();

  // Exact offending tan box #847 (1453.0, 1560.8, 10x6.5x11)
  assert.equal(fn(1453.0, 1560.8, 10.0, 11.0), true);
  // Strictly preserve z > 1650 and temple_noon
  assert.equal(fn(1600.0, 1850.0, 12, 12), false);
  assert.equal(fn(1946.4, 2565.3, 12, 12), false);
  assert.equal(fn(782.2, 866.0, 12, 12), false);
});

test('PR #190: every core_traffic track keeps 2.55 m buses strictly inside clamped paired-oneway kerbs', () => {
  const roads = readJSON('app/public/data/roads.json');
  const tracks = selectCoreTrafficTracks(roads, { maxTracks: 36 });
  assert.ok(tracks.length >= 20, `expected >=20 tracks, got ${tracks.length}`);

  for (const t of tracks) {
    assert.ok(Number.isFinite(t.effHw) && Number.isFinite(t.laneOff));
    const busOuter = t.laneOff + 1.28;
    assert.ok(
      busOuter <= t.effHw + 1e-6,
      `track ${t.id} (${t.name}) overflows kerb: laneOff=${t.laneOff.toFixed(2)} + 1.28 = ${busOuter.toFixed(2)} > effHw=${t.effHw.toFixed(2)}`,
    );
    if (t.id.includes(':1') && t.w >= 12) {
      assert.ok(t.laneOff >= 0.6, `oneway/forward track ${t.id} too close to centerline`);
    }
  }

  // Spot-check previously overflowing Huaidong & Jiefang paired carriageways
  for (const rid of ['way/483897907', 'way/848211001', 'way/483337320', 'way/804016834']) {
    const tr = tracks.find((t) => t.id.startsWith(rid + ':'));
    assert.ok(tr, `expected track for ${rid}`);
    assert.ok(tr.laneOff + 1.28 <= tr.effHw + 1e-6, `${rid} bus must stay inside kerb`);
  }
});

test('PR #190: core_traffic routes sampleY via resolveCorridorSampleY and suburb_traffic caps narrow laneOff', () => {
  const ct = read('app/src/modules/core_traffic.js');
  assert.match(ct, /import \{ computeOnewayPairs \} from '\.\/road_pairs\.js';/);
  assert.match(ct, /import \{ resolveCorridorSampleY \} from '\.\/street_corridors\.js';/);
  assert.match(ct, /const sampleY = \(x, z\) => resolveCorridorSampleY\(x, z, \{ heightAt, groundAt \}\);/);

  const st = read('app/src/modules/suburb_traffic.js');
  assert.match(st, /Math\.min\(3\.4, car\.tr\.w \* 0\.22, Math\.max\(1\.2, car\.tr\.w \* 0\.5 - 1\.45\)\)/);
});
