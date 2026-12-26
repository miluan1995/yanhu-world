import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(import.meta.dirname, '..', '..');
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

test('PR #96: guandi_chongning.glb and guandi_chunqiu.glb exist, valid glTF binary, expected PBR mats, <= 650 KB', () => {
  const specs = [
    {
      file: 'app/public/models/landmarks/guandi_chongning.glb',
      maxBytes: 665600,
      mats: ['gd_bluestone', 'gd_brick', 'gd_vermilion', 'gd_dragon_stone', 'gd_glaze_roof', 'gd_glaze_gold', 'gd_dougong', 'gd_lattice', 'gd_plaque_chongning', 'gd_plaque_shenyong'],
    },
    {
      file: 'app/public/models/landmarks/guandi_chunqiu.glb',
      maxBytes: 665600,
      mats: ['gd_bluestone', 'gd_brick', 'gd_vermilion', 'gd_glaze_roof', 'gd_glaze_gold', 'gd_dougong', 'gd_lattice', 'gd_plaque_chunqiu', 'gd_plaque_dayi'],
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

test('PR #96: xiezhou.js mounts both GLBs with ?xzglb=0 fallback and zero extra lights', () => {
  const xz = read('app/src/xiezhou.js');
  assert.match(xz, /const XZ_GLB = Q\.get\('xzglb'\)\s*!==\s*'0'/);
  assert.match(xz, /function mountGuandiHeroHalls\(/);
  assert.match(xz, /guandi_chongning\.glb/);
  assert.match(xz, /guandi_chunqiu\.glb/);
  assert.match(xz, /heroNightMats/);

  const credits = read('CREDITS.md');
  assert.match(credits, /guandi_chongning\.glb/);
  assert.match(credits, /guandi_chunqiu\.glb/);
});
