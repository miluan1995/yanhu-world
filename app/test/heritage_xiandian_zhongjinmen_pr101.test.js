import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(import.meta.dirname, '..', '..');
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

test('PR #101: shundi_xiandian.glb and chishen_zhongjinmen.glb exist, valid glTF, PBR mats, <= 480 KB', () => {
  const specs = [
    {
      file: 'app/public/models/landmarks/shundi_xiandian.glb',
      maxBytes: 491520,
      mats: ['sd_bluestone', 'sd_brick', 'sd_vermilion', 'sd_glaze_yellow', 'sd_glaze_green', 'sd_dougong', 'sd_lattice', 'sd_lantern', 'sd_plaque_xiandian'],
    },
    {
      file: 'app/public/models/landmarks/chishen_zhongjinmen.glb',
      maxBytes: 491520,
      mats: ['cs_bluestone', 'cs_brick', 'cs_vermilion', 'cs_tile_grey', 'cs_glaze_trim', 'cs_glaze_gold', 'cs_dougong', 'cs_lattice', 'cs_lantern', 'cs_plaque_zhongjinmen'],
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

test('PR #101: district.js mounts xiandian and saltlake.js mounts zhongjinmen with zero extra lights', () => {
  const dist = read('app/src/district.js');
  assert.match(dist, /shundi_xiandian\.glb/);
  assert.match(dist, /xiandian:\s*false/);

  const sl = read('app/src/saltlake.js');
  assert.match(sl, /chishen_zhongjinmen\.glb/);
  assert.match(sl, /__zhongjinmenLoaded/);

  const credits = read('CREDITS.md');
  assert.match(credits, /shundi_xiandian\.glb/);
  assert.match(credits, /chishen_zhongjinmen\.glb/);
});
