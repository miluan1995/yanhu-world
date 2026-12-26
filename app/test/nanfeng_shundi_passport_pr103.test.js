import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { PASSPORT_STAMPS, findNearbyStamp } from '../src/modules/passport.js';

const ROOT = path.resolve(import.meta.dirname, '..', '..');
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

test('PR #103: shundi_sidehall.glb and shundi_corridor.glb exist, valid glTF, PBR mats, <= 360 KB', () => {
  for (const file of ['app/public/models/landmarks/shundi_sidehall.glb', 'app/public/models/landmarks/shundi_corridor.glb']) {
    const p = path.join(ROOT, file);
    assert.ok(fs.existsSync(p), `Missing ${file}`);
    const buf = fs.readFileSync(p);
    assert.equal(buf.subarray(0, 4).toString('ascii'), 'glTF', `${file} invalid glTF magic`);
    assert.ok(buf.length <= 368640, `${file} exceeds budget: ${buf.length}`);
    const jlen = buf.readUInt32LE(12);
    const gltf = JSON.parse(buf.subarray(20, 20 + jlen).toString('utf8'));
    const matNames = new Set((gltf.materials || []).map((m) => m.name));
    for (const mn of ['sd_bluestone', 'sd_brick', 'sd_vermilion', 'sd_glaze_yellow', 'sd_glaze_green', 'sd_dougong', 'sd_lattice', 'sd_lantern']) {
      assert.ok(matNames.has(mn), `${file} missing material ${mn}`);
    }
    assert.ok((gltf.images || []).length >= 6, `${file} should embed PBR textures`);
  }
});

test('PR #103: passport pure logic, Nanfeng Hgrid grading, Shundi full courtyard, and CREDITS', () => {
  assert.equal(PASSPORT_STAMPS.length, 12);
  const nf = PASSPORT_STAMPS.find((s) => s.id === 'nanfeng');
  assert.equal(nf.x, 568.3);
  assert.equal(nf.z, -1432.5);
  assert.equal(findNearbyStamp(0, 0, new Set())?.id, 'zhonglou');
  assert.equal(findNearbyStamp(0, 0, new Set(['zhonglou'])), null);
  assert.equal(findNearbyStamp(568.3, -1432.5, new Set())?.id, 'nanfeng');

  const main = read('app/src/main.js');
  assert.match(main, /const ncx = 568\.3, ncz = -1432\.5, targetY = 0\.35/);
  assert.match(main, /initPassport\(/);
  assert.match(main, /get\('passport'\)\s*!==\s*'0'/);

  const dist = read('app/src/district.js');
  assert.match(dist, /shundi_sidehall\.glb/);
  assert.match(dist, /shundi_corridor\.glb/);
  assert.match(dist, /courtyardFull/);

  const credits = read('CREDITS.md');
  assert.match(credits, /shundi_sidehall\.glb/);
  assert.match(credits, /shundi_corridor\.glb/);
});
