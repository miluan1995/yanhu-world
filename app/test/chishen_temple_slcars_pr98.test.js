import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(import.meta.dirname, '..', '..');
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

test('PR #98: chishen_sandadian.glb exists, valid glTF binary, expected PBR mats, <= 768 KB', () => {
  const file = 'app/public/models/landmarks/chishen_sandadian.glb';
  const p = path.join(ROOT, file);
  assert.ok(fs.existsSync(p), `Missing ${file}`);
  const buf = fs.readFileSync(p);
  assert.equal(buf.subarray(0, 4).toString('ascii'), 'glTF', 'invalid glTF magic');
  assert.ok(buf.length <= 768000, `${file} exceeds budget: ${buf.length}`);
  const jlen = buf.readUInt32LE(12);
  const gltf = JSON.parse(buf.subarray(20, 20 + jlen).toString('utf8'));
  const matNames = new Set((gltf.materials || []).map((m) => m.name));
  for (const mn of [
    'cs_bluestone', 'cs_brick', 'cs_vermilion', 'cs_tile_grey', 'cs_glaze_trim',
    'cs_glaze_gold', 'cs_dougong', 'cs_lattice', 'cs_lantern',
    'cs_plaque_chishen', 'cs_plaque_lingqing', 'cs_plaque_taiyang', 'cs_plaque_fengshen',
  ]) {
    assert.ok(matNames.has(mn), `${file} missing material ${mn}`);
  }
  assert.ok((gltf.images || []).length >= 8, `${file} should embed PBR textures`);
});

test('PR #98: Chishenmiao placement/mount with ?csglb=0 fallback and saltlake sl-cars uniform lane speed', () => {
  const pl = JSON.parse(read('app/public/data/wave7_landmark_placements.json'));
  const cs = pl.placements.find((x) => x.slot_id === 'W7_01_CHISHENMIAO');
  assert.ok(cs, 'W7_01_CHISHENMIAO placement missing');
  assert.equal(cs.file, 'landmarks/chishen_sandadian.glb');

  const w1 = read('app/src/modules/wave1_hero_buildings.js');
  assert.match(w1, /sp\.get\('csglb'\)\s*!==\s*'0'/);
  assert.match(w1, /wave7\/W7_01_sp_chishenmiao_hero\.glb/);
  assert.match(w1, /__chishenHeroLoaded/);
  assert.match(w1, /chishen_city_W7_01_CHISHENMIAO/);

  const sl = read('app/src/saltlake.js');
  assert.match(sl, /laneSpd/);
  assert.match(sl, /minGap\s*=\s*nearJ\s*\?\s*55\s*:\s*42/);
  assert.match(sl, /instanceColor\.needsUpdate\s*=\s*true/);

  const credits = read('CREDITS.md');
  assert.match(credits, /chishen_sandadian\.glb/);
});
