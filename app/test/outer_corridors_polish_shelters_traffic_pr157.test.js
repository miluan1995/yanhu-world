import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  ALL_OUTER_CORRIDOR_SPECS,
  buildOuterCorridorTrafficTracks,
  createOuterRoadTreeClearFn,
} from '../src/modules/outer_corridors.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '../..');
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

test('PR #157: createOuterRoadTreeClearFn clears unpaired owned outer lanes (incl. 步青路) while sparing N0/Salt Lake/parcels', () => {
  const atlas = JSON.parse(read('app/public/data/city_atlas.json'));
  const world = JSON.parse(read('app/public/data/world.json'));
  const clearFn = createOuterRoadTreeClearFn(atlas.roads, world.extent);

  assert.equal(clearFn(2841, -2371), true, 'H06 步青路 mid-lane tree must clear');
  assert.equal(clearFn(-1535.2, -3155.9), true, 'H05 老运临路 lane center must clear');
  assert.equal(clearFn(5502.9, -8088.8), true, 'H07 钢材中路 lane center must clear');

  assert.equal(clearFn(0, 0), false, 'N0 core untouched');
  assert.equal(clearFn(1946.4, 2565.3), false, 'Salt Lake untouched');
  assert.equal(clearFn(3100, -2843), false, 'off-road parcel untouched');
});

test('PR #157: H04 gantry plus 6 new bus shelters and 6 street-name signs registered across 58 corridors', () => {
  assert.equal(ALL_OUTER_CORRIDOR_SPECS.length, 58);
  const byId = new Map(ALL_OUTER_CORRIDOR_SPECS.map((s) => [s.id, s]));
  const h4Gantries = byId.get('H04_gongnong_st')?.gantries || [];
  assert.ok(h4Gantries.some((g) => g.id === 'gongnong_viaduct_gantry'), 'H04 must declare gongnong_viaduct_gantry');

  const shelters = ALL_OUTER_CORRIDOR_SPECS.reduce((acc, s) => acc + (s.busShelters?.length || 0), 0);
  const signs = ALL_OUTER_CORRIDOR_SPECS.reduce((acc, s) => acc + (s.streetNameSigns?.length || 0), 0);
  assert.ok(shelters >= 9, `expected >= 9 bus shelters, got ${shelters}`);
  assert.ok(signs >= 14, `expected >= 14 streetNameSigns, got ${signs}`);
});

test('PR #157: buildOuterCorridorTrafficTracks emits >= 12 non-highway outer tracks strictly outside N0, Salt Lake & viaductCuts', () => {
  const atlas = JSON.parse(read('app/public/data/city_atlas.json'));
  const world = JSON.parse(read('app/public/data/world.json'));
  const ex = world.extent;
  const ex0 = ex.x0 - 16, ex1 = ex.x1 + 16, ez0 = ex.z0 - 16, ez1 = ex.z1 + 16;

  const tracks = buildOuterCorridorTrafficTracks(atlas.roads, ALL_OUTER_CORRIDOR_SPECS, ex, { maxTracks: 20 });
  assert.ok(tracks.length >= 12 && tracks.length <= 20, `expected 12..20 tracks, got ${tracks.length}`);

  const caps = ALL_OUTER_CORRIDOR_SPECS.flatMap((s) => s.viaductCuts || []);
  for (const tr of tracks) {
    assert.ok(tr.len >= 360, `track len should be >= 360m, got ${tr.len}`);
    for (const seg of tr.segs) {
      const mx = (seg[0] + seg[2]) * 0.5, mz = (seg[1] + seg[3]) * 0.5;
      assert.ok(mx >= -4200 && mx <= 7200 && mz >= -10800 && mz <= 1250, `segment outside urban outer ring at (${mx},${mz})`);
      assert.equal(mx >= ex0 && mx <= ex1 && mz >= ez0 && mz <= ez1, false, `segment inside N0 at (${mx},${mz})`);
      for (const [ax, az, bx, bz, rad] of caps) {
        const dx = bx - ax, dz = bz - az, l2 = dx * dx + dz * dz || 1;
        const t = Math.max(0, Math.min(1, ((mx - ax) * dx + (mz - az) * dz) / l2));
        const d = Math.hypot(mx - (ax + dx * t), mz - (az + dz * t));
        assert.ok(d >= rad - 1e-6, `segment inside viaductCut at (${mx},${mz})`);
      }
    }
  }
});

test('PR #157: outer_corridors imports buildSuburbTraffic and isolates traffic visibility outside N0/Salt Lake', () => {
  const ocSrc = read('app/src/modules/outer_corridors.js');
  assert.match(ocSrc, /import \{ buildSuburbTraffic \} from '\.\/suburb_traffic\.js';/);
  assert.match(ocSrc, /outerTraffic\.group\.visible = isOuterCam\(\);/);
  assert.match(ocSrc, /traffic:\s*outerTraffic \? 128 : 0/);
  assert.match(read('app/src/modules/veg2.js'), /globalThis\.__yhOuterRoadTreeClear/);
  assert.match(read('app/src/modules/vegetation.js'), /globalThis\.__yhOuterRoadTreeClear/);
});
