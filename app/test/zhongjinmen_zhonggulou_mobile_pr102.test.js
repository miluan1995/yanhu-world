import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { CHISHEN_N0_HIDE_IDS } from '../src/core/bldg_sanitise.js';

const ROOT = path.resolve(import.meta.dirname, '..', '..');
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

test('PR #102: shundi_zhonggulou.glb exists, valid glTF, PBR mats, <= 380 KB', () => {
  const file = 'app/public/models/landmarks/shundi_zhonggulou.glb';
  const p = path.join(ROOT, file);
  assert.ok(fs.existsSync(p), `Missing ${file}`);
  const buf = fs.readFileSync(p);
  assert.equal(buf.subarray(0, 4).toString('ascii'), 'glTF', 'invalid glTF magic');
  assert.ok(buf.length <= 389120, `${file} exceeds budget: ${buf.length}`);
  const jlen = buf.readUInt32LE(12);
  const gltf = JSON.parse(buf.subarray(20, 20 + jlen).toString('utf8'));
  const matNames = new Set((gltf.materials || []).map((m) => m.name));
  for (const mn of ['sd_bluestone', 'sd_brick', 'sd_vermilion', 'sd_glaze_yellow', 'sd_glaze_green', 'sd_dougong', 'sd_lattice', 'sd_lantern']) {
    assert.ok(matNames.has(mn), `${file} missing material ${mn}`);
  }
  assert.ok((gltf.images || []).length >= 6, `${file} should embed PBR textures`);
});

test('PR #102: B03897 cleared, zhonggulou mounted, nanfeng skirt deepened, mobile pinch+blur added', () => {
  assert.ok(CHISHEN_N0_HIDE_IDS.has('B03897'), 'B03897 must be cleared for Zhongjinmen');

  const dist = read('app/src/district.js');
  assert.match(dist, /shundi_zhonggulou\.glb/);
  assert.match(dist, /zhonggulou:\s*false/);
  assert.match(dist, /wireShundiMat/);

  const lm = read('app/src/modules/citylandmarks.js');
  assert.match(lm, /skirtBottom = -1\.35/);

  const ctl = read('app/src/controls.js');
  assert.match(ctl, /pinchDist/);
  assert.match(ctl, /lostpointercapture/);
  assert.match(ctl, /addEventListener\('blur'/);

  const html = read('app/index.html');
  assert.match(html, /@media \(max-width:520px\)/);

  const credits = read('CREDITS.md');
  assert.match(credits, /shundi_zhonggulou\.glb/);
});
