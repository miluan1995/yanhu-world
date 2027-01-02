import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  buildRoadClearanceIndex,
  buildWalkwaysGeometry,
  buildLawnsGeometry,
} from '../src/modules/v10courtyard.js';

const ROOT = path.resolve(import.meta.dirname, '..', '..');
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');
const readJSON = (rel) => JSON.parse(read(rel));

test('PR #185: buildRoadClearanceIndex detects arterial intrusions and spares interior courtyards', () => {
  const atlas = readJSON('app/public/data/city_atlas.json');
  const roads = readJSON('app/public/data/roads.json');
  const estates = readJSON('app/public/data/v10_estates_pack.json');
  const yards = readJSON('app/public/data/v10_courtyards_pack.json');

  const idx = buildRoadClearanceIndex(atlas, roads);
  assert.ok(idx.segCount > 5000, `expected >5000 motor carriageway segments, got ${idx.segCount}`);

  // Verified live-raycast intrusion coordinates on 中银北路, 条山街, 学苑路
  assert.equal(idx.isOnRoad(47.7, -4867.5, 1.0), true, '中银北路 × v10c30 must be marked on road');
  assert.equal(idx.isOnRoad(-544.9, -4098.6, 1.0), true, '条山街 × v10c13 must be marked on road');
  assert.equal(idx.isOnRoad(1966.9, -3566.5, 1.0), true, '学苑路 × v10c03 must be marked on road');

  // Interior courtyard plaza of v10c30 stays untouched
  const c30e = estates.communities.find((c) => c.id === 'v10c30');
  const c30y = yards.communities.find((c) => c.id === 'v10c30');
  assert.ok(c30e && c30y?.plaza);
  const px = c30e.cx + c30y.plaza.cx;
  const pz = c30e.cz + c30y.plaza.cz;
  assert.equal(idx.isOnRoad(px, pz, 0.8), false, 'v10c30 interior plaza must stay clear of road mask');
});

test('PR #185: buildWalkwaysGeometry clips road-intruding segments across v10c30, v10c13, v10c18, v10c03', () => {
  const atlas = readJSON('app/public/data/city_atlas.json');
  const roads = readJSON('app/public/data/roads.json');
  const estates = readJSON('app/public/data/v10_estates_pack.json');
  const yards = readJSON('app/public/data/v10_courtyards_pack.json');
  const { isOnRoad } = buildRoadClearanceIndex(atlas, roads);
  const flatGround = () => 10;

  for (const id of ['v10c30', 'v10c13', 'v10c18', 'v10c03']) {
    const comm = estates.communities.find((c) => c.id === id);
    const yard = yards.communities.find((c) => c.id === id);
    assert.ok(comm && yard);

    const gRaw = buildWalkwaysGeometry(comm, yard.paths, flatGround, 0.068, 0.35, null);
    const gClip = buildWalkwaysGeometry(comm, yard.paths, flatGround, 0.068, 0.35, isOnRoad);
    assert.ok(gClip.index.count < gRaw.index.count, `${id}: expected clipped walkways < raw (${gClip.index.count} vs ${gRaw.index.count})`);
    assert.ok(gClip.index.count > 0, `${id}: interior walkways must remain intact`);

    const pos = gClip.attributes.position;
    const ind = gClip.index.array;
    for (let t = 0; t < ind.length; t += 3) {
      const a = ind[t], b = ind[t + 1], c = ind[t + 2];
      // Skip vertical kerb faces; test top deck triangles
      const uy = Math.abs(pos.getY(a) - pos.getY(b)) + Math.abs(pos.getY(b) - pos.getY(c));
      if (uy > 0.05) continue;
      const wx = comm.cx + (pos.getX(a) + pos.getX(b) + pos.getX(c)) / 3;
      const wz = comm.cz + (pos.getZ(a) + pos.getZ(b) + pos.getZ(c)) / 3;
      assert.equal(isOnRoad(wx, wz, 0.5), false, `${id}: clipped walkway triangle centroid (${wx.toFixed(1)}, ${wz.toFixed(1)}) still inside road`);
    }
    gRaw.dispose();
    gClip.dispose();
  }

  // Verify lawns helper supports isOnRoad clipping
  assert.equal(typeof buildLawnsGeometry, 'function');
  const cySrc = read('app/src/modules/v10courtyard.js');
  assert.match(cySrc, /if \(isOnRoad\(wx, wz, 0\.8\)\) continue;/);
  assert.match(cySrc, /const hedges = \(rec\.data\.hedges \|\| \[\]\)\.filter/);
  assert.match(cySrc, /const lamps = \(rec\.data\.lamps \|\| \[\]\)\.filter/);
});
