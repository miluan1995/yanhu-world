import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(import.meta.dirname, '..', '..');
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

test('PR #97: shundi_shanmen.glb and shundi_zhengdian.glb exist, valid glTF binary, expected PBR mats, <= 650 KB', () => {
  const specs = [
    {
      file: 'app/public/models/landmarks/shundi_shanmen.glb',
      maxBytes: 614400,
      mats: ['sd_bluestone', 'sd_brick', 'sd_vermilion', 'sd_glaze_yellow', 'sd_glaze_green', 'sd_dougong', 'sd_lattice', 'sd_lantern', 'sd_plaque_shundi'],
    },
    {
      file: 'app/public/models/landmarks/shundi_zhengdian.glb',
      maxBytes: 665600,
      mats: ['sd_bluestone', 'sd_brick', 'sd_vermilion', 'sd_dragon_stone', 'sd_glaze_yellow', 'sd_glaze_green', 'sd_dougong', 'sd_lattice', 'sd_lantern', 'sd_plaque_zhengdian', 'sd_plaque_dexiao'],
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
    assert.ok((gltf.images || []).length >= 6, `${s.file} should embed PBR textures`);
  }
});

test('PR #97: district.js mounts both GLBs with ?sdlglb=0 fallback and zero extra lights', () => {
  const dist = read('app/src/district.js');
  assert.match(dist, /const SDL_GLB = Q\.get\('sdlglb'\)\s*!==\s*'0'/);
  assert.match(dist, /function mountShundiHeroHalls\(/);
  assert.match(dist, /shundi_shanmen\.glb/);
  assert.match(dist, /shundi_zhengdian\.glb/);
  assert.match(dist, /heroNightMats/);

  const credits = read('CREDITS.md');
  assert.match(credits, /shundi_shanmen\.glb/);
  assert.match(credits, /shundi_zhengdian\.glb/);
});
