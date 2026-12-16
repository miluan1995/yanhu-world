import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(import.meta.dirname, '..', '..');
const PUB = path.join(ROOT, 'app', 'public');

test('10A Batch-2 GLB assets: all 12 files exist, valid glTF binary header, <= 420 KB', () => {
  const names = [
    'lm_yudu_park_gate',
    'lm_central_hospital',
    'lm_yuncheng_school',
    'lm_commercial_mall',
    'lm_gujie_archway_kit',
    'lm_saltlake_east_gate',
  ];
  for (const base of names) {
    for (const lod of ['lod0', 'lod1']) {
      const p = path.join(PUB, 'models', 'lm10a', `${base}_${lod}.glb`);
      assert.ok(fs.existsSync(p), `Missing 10A GLB: ${p}`);
      const buf = fs.readFileSync(p);
      assert.ok(buf.length > 100_000 && buf.length <= 420 * 1024, `Unexpected size for ${base}_${lod}: ${buf.length}`);
      assert.equal(buf.subarray(0, 4).toString('ascii'), 'glTF', `Bad glTF header: ${p}`);
    }
  }
});

test('10A placements JSON: sanitized, covers all 6 landmarks, respects keepouts and road setbacks', () => {
  const p = path.join(PUB, 'data', 'lm10a_landmarks_placements.json');
  const txt = fs.readFileSync(p, 'utf8');
  assert.equal(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/.test(txt), false);
  assert.equal(/"(poi_id|aoi_id|lon|lat|amap_key|api_key|source_poi_id|gcj_|wgs_)"/i.test(txt), false);

  const data = JSON.parse(txt);
  assert.ok(Array.isArray(data.placements) && data.placements.length >= 6);
  const ids = new Set(data.placements.map((x) => x.id));
  for (const req of [
    'lm_yudu_park_gate',
    'lm_central_hospital',
    'lm_yuncheng_school',
    'lm_commercial_mall',
    'lm_gujie_archway_kit',
    'lm_saltlake_east_gate',
  ]) {
    assert.ok(ids.has(req), `Missing placement for ${req}`);
  }

  for (const pl of data.placements) {
    assert.ok(Math.hypot(pl.x, pl.z) >= 300, `Inside Zhonglou keepout: ${pl.name}`);
    assert.ok(Math.hypot(pl.x - 643.6, pl.z + 1437.9) >= 130, `Inside South Wind keepout: ${pl.name}`);
    assert.ok(pl.road_edge_m >= 6.0, `Road encroachment (${pl.road_edge_m}m): ${pl.name}`);
  }
});

test('wave1_hero_buildings.js supports _lod0 -> _lod1 pairing and LM10A_ landmark culling', () => {
  const src = fs.readFileSync(path.join(ROOT, 'app', 'src', 'modules', 'wave1_hero_buildings.js'), 'utf8');
  assert.match(src, /LM10A_/);
  assert.match(src, /replace\(\/_\(hero\|lod0\)\\\.glb\$\//);
  const mainSrc = fs.readFileSync(path.join(ROOT, 'app', 'src', 'main.js'), 'utf8');
  assert.match(mainSrc, /lm10a_landmarks_placements\.json/);
});
