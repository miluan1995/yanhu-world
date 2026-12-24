import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  partitionHeroPlacements,
  HERO_NIGHT_SLOTS,
  attachHeroNightWindowShader,
} from '../src/modules/wave1_hero_buildings.js';
import { expect as streetpitsExpect, sharedPack } from '../src/modules/streetpits.js';
import { fetchJSONCached, clearJSONCache } from '../src/core/json_cache.js';

const ROOT = path.resolve(import.meta.dirname, '..', '..');

test('partitionHeroPlacements restricts eager core hero loading to focus radius when coldOpt is true', () => {
  const placements = [
    { arch: 'W1_01', file: 'a.glb', x: 100, z: -200 },
    { arch: 'W1_02', file: 'b.glb', x: 1450, z: -300 },
    { arch: 'W2_03', file: 'c.glb', x: -600, z: 400 },
    { arch: 'W3_01', file: 'd.glb', x: 3200, z: -2500 },
    { arch: 'W8_01', file: 'k.glb', x: 50, z: 50 },
  ];

  const opt = partitionHeroPlacements(placements, { focus: { x: 0, z: 0 }, coreRadius: 1100, coldOpt: true });
  assert.equal(opt.kitList.length, 1);
  assert.equal(opt.coreHeroList.length, 2);
  assert.equal(opt.outerHeroList.length, 2);
  assert.deepEqual(opt.coreHeroList.map((p) => p.arch), ['W1_01', 'W2_03']);

  const legacy = partitionHeroPlacements(placements, { focus: { x: 0, z: 0 }, coreRadius: 1100, coldOpt: false });
  assert.equal(legacy.coreHeroList.length, 4);
  assert.equal(legacy.outerHeroList.length, 0);
});

test('streetpits.expect reuses prefetched pack without invoking global fetch for master_plan_pack.json', async () => {
  const origFetch = globalThis.fetch;
  const fetchedUrls = [];
  globalThis.fetch = async (u) => { fetchedUrls.push(String(u)); return { ok: true, json: async () => ({}) }; };
  try {
    const fakePack = { cells: { '0,0': { t: [10, 20, 0] } } };
    streetpitsExpect('http://127.0.0.1/data/master_plan_pack.json', fakePack);
    const got = await sharedPack();
    assert.deepEqual(got, fakePack);
    assert.equal(fetchedUrls.some((u) => u.includes('master_plan_pack.json')), false, `should not refetch master_plan_pack.json, got: ${fetchedUrls}`);
  } finally {
    globalThis.fetch = origFetch;
  }
});

test('HERO_NIGHT_SLOTS covers all 5 remaining Yuncheng teleport landmarks and shader gates on dark glass', () => {
  const spots = new Set(Object.values(HERO_NIGHT_SLOTS).map((s) => s.spot));
  for (const required of ['hospital', 'busterminal', 'peoplespark', 'college', 'temple']) {
    assert.ok(spots.has(required), `missing night slot for ${required}`);
  }
  assert.ok(HERO_NIGHT_SLOTS.W4_EDU_01);
  assert.ok(HERO_NIGHT_SLOTS.W4_EDU_02);
  assert.ok(HERO_NIGHT_SLOTS.W4_EDU_03);

  const mat = { userData: {}, needsUpdate: false };
  const attached = attachHeroNightWindowShader(mat, { value: 0.24 });
  assert.equal(attached, true);
  assert.equal(mat.userData.hookKey, 'hero-night-win-v1');
  assert.equal(mat.customProgramCacheKey(), 'hero-night-win-v1');
  assert.equal(attachHeroNightWindowShader(mat, { value: 0.24 }), false);

  const shader = {
    uniforms: {},
    vertexShader: '#include <common>\n#include <worldpos_vertex>',
    fragmentShader: '#include <common>\n#include <emissivemap_fragment>',
  };
  mat.onBeforeCompile(shader);
  assert.match(shader.fragmentShader, /hnLuma/);
  assert.match(shader.fragmentShader, /hnDarkGlass/);
  assert.match(shader.fragmentShader, /hnRough/);
});

test('S5 night mask v2 and cold-start/hero-night flags stay pure opt-outs with zero shot-detector negation', () => {
  const mainSrc = fs.readFileSync(path.join(ROOT, 'app/src/main.js'), 'utf8');
  assert.match(mainSrc, /_COLD_OPT\s*=\s*_Q0\.get\('coldopt'\)\s*!==\s*'0'/);
  assert.match(mainSrc, /_HERO_BLDGS\.update\(pos\.x,\s*pos\.z,\s*window\.__yhNight\s*\|\|\s*0\)/);
  assert.match(mainSrc, /prefetchedPack:\s*_v10PackN0/);
  assert.match(mainSrc, /streetpits\.js'\)\)\.expect\(BASE \+ 'master_plan_pack\.json',\s*_masterPlanPack\)/);

  const s5Src = fs.readFileSync(path.join(ROOT, 'app/src/modules/s5modular.js'), 'utf8');
  assert.match(s5Src, /s5-night-win-v2/);
  assert.match(s5Src, /s5Luma/);
});

test('fetchJSONCached deduplicates normalized relative URLs into one HTTP fetch', async () => {
  clearJSONCache();
  const origFetch = globalThis.fetch;
  let calls = 0;
  globalThis.fetch = async (u) => {
    calls++;
    return { ok: true, json: async () => ({ url: String(u), n: calls }) };
  };
  try {
    const [a, b, c] = await Promise.all([
      fetchJSONCached('http://127.0.0.1/data/facades.json', { coldOpt: true }),
      fetchJSONCached('http://127.0.0.1/data/saltlake/../facades.json', { coldOpt: true }),
      fetchJSONCached('http://127.0.0.1/data/facades.json?v=1', { coldOpt: true }),
    ]);
    assert.equal(calls, 1);
    assert.deepEqual(a, b);
    assert.deepEqual(b, c);
  } finally {
    globalThis.fetch = origFetch;
    clearJSONCache();
  }
});

test('lighting.js reuses customProgramCacheKey and propwear.js shares |pw:v1 shader cache key', () => {
  const lightSrc = fs.readFileSync(path.join(ROOT, 'app/src/lighting.js'), 'utf8');
  assert.match(lightSrc, /const COLD_OPT = QS\.get\('coldopt'\) !== '0'/);
  assert.match(lightSrc, /m\.customProgramCacheKey !== THREE\.Material\.prototype\.customProgramCacheKey/);

  const pwSrc = fs.readFileSync(path.join(ROOT, 'app/src/modules/propwear.js'), 'utf8');
  assert.match(pwSrc, /PW_CACHE_OPT\s*\?\s*'\|pw:v1'/);

  const heroSrc = fs.readFileSync(path.join(ROOT, 'app/src/modules/wave1_hero_buildings.js'), 'utf8');
  assert.match(heroSrc, /step\(0\.56,\s*hnH\)/);
  assert.match(heroSrc, /\*\s*0\.42\)/);
});
