import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { addLampPool, updateLampPoolY } from '../src/modules/lightpool.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '../..');
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

test('PR #139: addLampPool returns mutable handle and updateLampPoolY updates elevation cleanly', () => {
  const h = addLampPool(1234.5, 10.0, -5678.5, 0, { reach: 0, h: 5.5, k: 1.4, warm: true });
  assert.ok(h && Array.isArray(h.pIdxs) && Array.isArray(h.lIdxs));
  assert.ok(h.pIdxs.length >= 1 && h.lIdxs.length >= 1);
  assert.doesNotThrow(() => updateLampPoolY(h, 14.25));
  assert.doesNotThrow(() => updateLampPoolY(null, 14.25));
});

test('PR #139: forecourt_pads syncs all 4 pad lamp pools on terrain update and lights Bus Terminal center', () => {
  const src = read('app/src/core/forecourt_pads.js');
  assert.match(src, /updateLampPoolY/);
  for (const arr of ['collegePools', 'hospitalPools', 'peoplesparkPools', 'busterminalPools']) {
    assert.match(src, new RegExp(`for \\(const hp of ${arr}\\) updateLampPoolY\\(hp,`));
  }
  assert.match(src, /\[\[0,\s*26\],\s*\[0,\s*34\]\]/);
  assert.match(src, /hospital_trees',\s*seed:\s*419,\s*noAO:\s*true/);
});

test('PR #139: wave1_hero_buildings darkens untextured MAT_SIGN_DYNAMIC fascia slab and syncs hero lamp pool heights', () => {
  const src = read('app/src/modules/wave1_hero_buildings.js');
  assert.match(src, /m\.name === 'MAT_SIGN_DYNAMIC'/);
  assert.match(src, /0x283648/);
  assert.match(src, /signEntries\.push\(\{ mat: m, maxI: 0\.04 \}\)/);
  assert.match(src, /updateLampPoolY/);
  assert.match(src, /poolHandles\s*=\s*\[\]/);
  assert.match(src, /updateLampPoolY\(ph,\s*ny\)/);
});

test('PR #139: core_traffic batches GLB prototypes by material and caps recycled nearby count', () => {
  const src = read('app/src/modules/core_traffic.js');
  assert.match(src, /mergeGroupByMaterial\(inner/);
  assert.match(src, /nearCount < 18/);
  assert.match(src, /camD <= 220/);
  assert.match(src, /tailMesh/);
});

test('PR #139: district.js culls Shundi Mausoleum root beyond 2200m', () => {
  const src = read('app/src/district.js');
  assert.match(src, /shundiRoot\.name = 'dist-sdl-root'/);
  assert.match(src, /mountShundiHeroHalls\(shundiRoot,/);
  assert.match(src, /shundiRoot\.visible = Math\.hypot\(camera\.position\.x - x, camera\.position\.z - zc\) < 2200/);
});

test('PR #139: landmarks, citylandmarks, saltlake, and shots.mjs apply night & gate fixes', () => {
  const lm = read('app/src/landmarks.js');
  assert.match(lm, /const makeGulouShopTex = \(\) =>/);
  assert.match(lm, /emissiveMap: shopTex \|\| undefined/);
  assert.match(lm, /shopWinMat\.emissiveIntensity = 0\.36 \* n \* k/);
  assert.match(lm, /\[\[0,\s*15\.0\],\s*\[0,\s*23\.0\]\]/);
  assert.match(lm, /\[-36\.0,\s*-27\.0,\s*-18\.0,\s*19\.0,\s*28\.0\]/);
  assert.match(lm, /addLampPool\(sp\.x,\s*L\.y \+ 0\.22,\s*sp\.z/);

  const clm = read('app/src/modules/citylandmarks.js');
  assert.match(clm, /\[\[-10\.5,\s*39\.0\],\s*\[10\.5,\s*39\.0\]\]/);

  const sl = read('app/src/saltlake.js');
  assert.match(sl, /for \(const sSide of \[6\.8,\s*13\.2\]\)/);

  const lp = read('app/src/modules/lightpool.js');
  assert.match(lp, /min\( 0\.35, dC \* 0\.15 \)/);

  const shots = read('tools/shots/shots.mjs');
  assert.match(shots, /window\.__yhPending \?\? 0/);
});
