import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(import.meta.dirname, '..', '..');
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

test('PR #99: rebuilt nanfeng_sculpture.glb and gujie_paifang.glb exist, valid glTF, PBR mats, <= 560 KB', () => {
  const specs = [
    {
      file: 'app/public/models/landmarks/nanfeng_sculpture.glb',
      maxBytes: 573440,
      mats: ['nf_granite_plaza', 'nf_red_granite', 'nf_bluestone', 'nf_bronze_gold', 'nf_pool_water', 'nf_uplight', 'nf_plaque_nanfeng'],
      minImages: 6,
    },
    {
      file: 'app/public/models/landmarks/gujie_paifang.glb',
      maxBytes: 573440,
      mats: ['gj_bluestone', 'gj_brick', 'gj_vermilion', 'gj_tile_grey', 'gj_glaze_trim', 'gj_dougong', 'gj_lantern', 'gj_plaque_gujie'],
      minImages: 6,
    },
  ];
  for (const s of specs) {
    const p = path.join(ROOT, s.file);
    assert.ok(fs.existsSync(p), `Missing ${s.file}`);
    const buf = fs.readFileSync(p);
    assert.equal(buf.subarray(0, 4).toString('ascii'), 'glTF', `${s.file} invalid glTF magic`);
    assert.ok(buf.length <= s.maxBytes, `${s.file} exceeds budget: ${buf.length}`);
    const jlen = buf.readUInt32LE(12);
    const gltf = JSON.parse(buf.subarray(20, 20 + jlen).toString('utf8'));
    const matNames = new Set((gltf.materials || []).map((m) => m.name));
    for (const mn of s.mats) {
      assert.ok(matNames.has(mn), `${s.file} missing material ${mn}`);
    }
    assert.ok((gltf.images || []).length >= s.minImages, `${s.file} should embed >= ${s.minImages} PBR textures`);
  }
});

test('PR #99: suburb building shader v2, gujie paifang mount, ?gjglb=0 fallback, widened chishen clearZone', () => {
  const sm = read('app/src/core/suburb_materials.js');
  assert.match(sm, /mullion/);
  assert.match(sm, /sill/);
  assert.match(sm, /lintel/);
  assert.match(sm, /bTint/);

  const pl = JSON.parse(read('app/public/data/wave7_landmark_placements.json'));
  for (const id of ['W7_02_GUJIE_SOUTH', 'W7_02_GUJIE_NORTH']) {
    const rec = pl.placements.find((x) => x.slot_id === id);
    assert.ok(rec, `${id} placement missing`);
    assert.equal(rec.file, 'landmarks/gujie_paifang.glb');
  }

  const w1 = read('app/src/modules/wave1_hero_buildings.js');
  assert.match(w1, /sp\.get\('gjglb'\)\s*!==\s*'0'/);
  assert.match(w1, /wave7\/W7_02_sp_gujie_kit_hero\.glb/);
  assert.match(w1, /__gujiePaifangLoaded/);
  assert.match(w1, /chishen_city_W7_01_CHISHENMIAO.*hx:\s*44,\s*hz:\s*22/);

  const credits = read('CREDITS.md');
  assert.match(credits, /nanfeng_sculpture\.glb/);
  assert.match(credits, /gujie_paifang\.glb/);
});
