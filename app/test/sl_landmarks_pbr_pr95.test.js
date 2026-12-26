import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(import.meta.dirname, '..', '..');
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

test('PR #95: sl_yizhan.glb and sl_rainbow_arch.glb exist, valid glTF binary, expected PBR materials, <= 600 KB', () => {
  const specs = [
    {
      file: 'app/public/models/landmarks/sl_yizhan.glb',
      maxBytes: 614400,
      mats: ['sl_yz_granite', 'sl_yz_white_steel', 'sl_yz_metal_roof', 'sl_yz_wood_deck', 'sl_yz_glass', 'sl_yz_sign_main', 'sl_yz_eave_led'],
    },
    {
      file: 'app/public/models/landmarks/sl_rainbow_arch.glb',
      maxBytes: 614400,
      mats: ['sl_arch_steel', 'sl_arch_rainbow_led', 'sl_arch_red_stone', 'sl_arch_granite', 'sl_arch_crown_sign'],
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
    assert.ok((gltf.images || []).length >= 3, `${s.file} should embed PBR textures`);
  }
});

test('PR #95: saltlake.js mounts GLBs with ?slglb=0 fallback, main.js defers storefronts, cityassembler skips core fl=1 AC', () => {
  const sl = read('app/src/saltlake.js');
  assert.match(sl, /sl_yizhan\.glb/);
  assert.match(sl, /sl_rainbow_arch\.glb/);
  assert.match(sl, /Q\.get\('slglb'\)\s*!==\s*'0'/);
  assert.match(sl, /__slLandmarksGLB/);

  const main = read('app/src/main.js');
  assert.match(main, /const _deferSf = _COLD_OPT && !_initSpotKey/);

  const asm = read('app/src/modules/cityassembler.js');
  assert.match(asm, /const flStart = \(isShopBldg \|\| inCoreShop\) \? 2 : 1;/);

  const credits = read('CREDITS.md');
  assert.match(credits, /sl_yizhan\.glb/);
  assert.match(credits, /sl_rainbow_arch\.glb/);
});
