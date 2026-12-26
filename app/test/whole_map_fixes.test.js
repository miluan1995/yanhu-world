import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(import.meta.dirname, '..', '..');
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

test('district.js and citylandmarks.js eliminate unaccelerated college freeze with O(1) height sampler and bn/ throttling', () => {
  const dist = read('app/src/district.js');
  assert.match(dist, /window\.__districtHeightAt\s*=/);
  assert.match(dist, /if\s*\(!resp\.ok\)\s*return;/);
  assert.match(dist, /n\s*<\s*3\s*\|\|\s*n\s*>\s*500/);
  assert.match(dist, /maxPerTick\s*=\s*Q\.get\('mapfix'\)\s*===\s*'0'\s*\?\s*Infinity\s*:\s*1/);

  const lm = read('app/src/modules/citylandmarks.js');
  assert.match(lm, /window\.__districtHeightAt/);
  assert.match(lm, /_gCache\.size\s*>\s*4096/);
  assert.doesNotMatch(lm, /o\.name\s*===\s*'dist-ground'\s*\|\|\s*o\.userData\?\.cityGround/);
  assert.match(lm, /if\s*\(x\s*<\s*e\.x0\s*\|\|\s*x\s*>\s*e\.x1\s*\|\|\s*z\s*<\s*e\.z0\s*\|\|\s*z\s*>\s*e\.z1\)\s*continue;/);
  const dhBlock = lm.slice(lm.indexOf('window.__lmDistrictH ='));
  assert.ok(dhBlock.indexOf('__slFarHeightAt') > 0 && dhBlock.indexOf('__slFarHeightAt') < dhBlock.indexOf('sampleGroundMeshY'),
    'window.__lmDistrictH must check __slFarHeightAt before sampleGroundMeshY');
});

test('v10estates.js defers clearGenericBoxes to mountCommunity, skips oversized ghost boxes, and expands aerial range', () => {
  const v10 = read('app/src/modules/v10estates.js');
  assert.match(v10, /const MAP_FIX =/);
  assert.match(v10, /skipGhostBoxes = new Set\(\['v10c45_courtyard_box', 'v10c46_courtyard_box', 'v10c47_courtyard_box'\]\)/);
  assert.match(v10, /if\s*\(!MAP_FIX\s*&&\s*clearZones\.length\)/);
  assert.match(v10, /STREAM_IN_DIST\s*=\s*MAP_FIX\s*\?\s*2300/);
  assert.match(v10, /CULL_DIST\s*=\s*MAP_FIX\s*\?\s*2400/);
});

test('ground4.js, roofs.js, s5modular.js, and city.js apply whole-map visual upgrades under ?mapfix=0 opt-out', () => {
  const g4 = read('app/src/modules/ground4.js');
  assert.match(g4, /MAIN_MF1/);
  assert.match(g4, /g4Dapple/);
  assert.match(g4, /'-mf1'/);

  const rf = read('app/src/roofs.js');
  assert.match(rf, /mapfix.*2800.*1300/);

  const s5 = read('app/src/modules/s5modular.js');
  assert.match(s5, /s5-night-win-v3/);
  assert.match(s5, /s5Roof/);
  assert.match(s5, /s5Steel/);

  const city = read('app/src/city.js');
  assert.match(city, /const MAP_FIX = Q\.get\('mapfix'\)\s*!==\s*'0'/);
  assert.match(city, /MAP_FIX\s*\?\s*3\.6\s*:\s*1\.8/);
});

test('ring.js and xiezhou.js avoid zero-normal skirt windings and lighting.js guards bloom against NaN/Inf', () => {
  const ring = read('app/src/ring.js');
  const xz = read('app/src/xiezhou.js');
  const lighting = read('app/src/lighting.js');
  const main = read('app/src/main.js');

  assert.doesNotMatch(ring, /a,\s*b,\s*va,\s*b,\s*va\s*\+\s*1,\s*va/);
  assert.doesNotMatch(xz, /a,\s*b,\s*va,\s*b,\s*va\s*\+\s*1,\s*va/);
  assert.match(ring, /else\s+N\.setXYZ\(i,\s*0,\s*1,\s*0\)/);
  assert.match(lighting, /materialHighPassFilter\.fragmentShader/);
  assert.match(lighting, /min\(texel\.r,\s*64\.0\)\s*:\s*0\.0/);
  assert.match(main, /if\s*\(_WANT_SL\s*&&\s*!_deferSl\)\s*_scheduleDeferred\(\(\)\s*=>\s*import\('\.\/district\.js'\)/);
  const slBlock = main.slice(main.indexOf('const ensureSaltlake'), main.indexOf('if (typeof window !== \'undefined\') window.__yhEnsureSaltlake'));
  assert.match(slBlock, /import\('\.\/district\.js'\)/);
});

test('tail views 10/11/12 polish adds xiezhou far seam blend, college campus trees/berm, district NaN-safe windows, and saltlake island weathering', () => {
  const xz = read('app/src/xiezhou.js');
  assert.match(xz, /xz-ground-far-mf1/);
  assert.match(xz, /window\.__slFarOBC/);
  assert.match(xz, /xz-corridor-trees/);

  const dist = read('app/src/district.js');
  const sm = read('app/src/core/suburb_materials.js');
  assert.match(dist, /dist-bld-mf1/);
  assert.match(sm, /nLen\s*>\s*1e-6\s*\?\s*\(nRaw\s*\/\s*nLen\)/);
  assert.doesNotMatch(dist, /normalize\(cross\(dFdx/);
  assert.doesNotMatch(sm, /normalize\(cross\(dFdx/);
  assert.match(dist, /e\.m\.material\s*!==\s*distBldMat/);
  assert.match(dist, /-6167\.9,\s*-12155\.7,\s*135/);

  const pads = read('app/src/core/forecourt_pads.js');
  assert.match(pads, /college_campus_trees/);
  assert.match(pads, /college-lawn-mf1/);
  assert.match(pads, /college_campus_berm/);

  const sl = read('app/src/saltlake.js');
  assert.match(sl, /sl-island-mf1/);
  assert.match(sl, /sl-island-veg/);
  assert.match(sl, /sl-dyke-top-mf1/);
});

test('PR #78 polish clears college bld.json overlaps, disables far GTAO, and throttles/caps V10 aerial load', () => {
  const dist = read('app/src/district.js');
  const loadBBlock = dist.slice(dist.indexOf('async function loadB()'), dist.indexOf('function airport(ws)'));
  assert.match(loadBBlock, /inClearZone\(/);
  assert.equal((dist.match(/userData\.noAO\s*=\s*true/g) || []).length >= 3, true);

  const v10 = read('app/src/modules/v10estates.js');
  assert.match(v10, /const MAX_ACTIVE =/);
  assert.match(v10, /lod1\.userData\.noAO\s*=\s*true/);
  assert.match(v10, /citySyncDelay/);
  assert.match(v10, /l2Cache\.size\s*>\s*2048/);
});

test('PR #79 calibrates saltlake linear colors, lazy-loads V10 lod0, parallelizes city g4, and enriches outer suburbs', () => {
  const sl = read('app/src/saltlake.js');
  assert.match(sl, /vec3 dampMud = vec3\(0\.085,\s*0\.078,\s*0\.058\)/);
  assert.match(sl, /roughnessFactor = mix\(roughnessFactor,\s*0\.50,\s*isWetSilt \* 0\.65\)/);
  assert.match(sl, /vec3 dampMud = vec3\(0\.095,\s*0\.088,\s*0\.068\)/);
  assert.match(sl, /function inPoly\(/);
  assert.doesNotMatch(sl, /const inPoly\s*=/);
  assert.match(sl, /Hs\[k\]\s*=\s*capY/);
  assert.match(sl, /it\.name\s*=\s*'sl-island'/);

  const v10 = read('app/src/modules/v10estates.js');
  assert.match(v10, /const LOD0_LAZY_DIST = 420/);
  assert.match(v10, /function upgradeCommunityLod0/);
  assert.match(v10, /lazyLod0Count/);

  const city = read('app/src/city.js');
  assert.match(city, /const MAXQ = MAP_FIX \? 4 : 2/);
  assert.match(city, /const g4p =/);
  assert.match(city, /const b0Cap =/);

  const ring = read('app/src/ring.js');
  assert.doesNotMatch(ring, /normalize\(cross\(dFdx/);
  assert.match(ring, /hookKey\s*=\s*'ring-bld-c8'/);
  assert.match(ring, /ring-ground-far-mf1/);
  assert.match(ring, /ring-trees/);

  const xz = read('app/src/xiezhou.js');
  assert.doesNotMatch(xz, /normalize\(cross\(dFdx/);
  assert.match(xz, /hookKey\s*=\s*'xz-bld-c7'/);

  const dist = read('app/src/district.js');
  assert.match(dist, /dist-road-trees/);
  assert.match(dist, /dist-traffic/);
});

test('PR #80 converts all app/public/tex/city textures to WebP with zero remaining PNG references', () => {
  const texDir = path.join(ROOT, 'app/public/tex/city');
  const pngs = fs.readdirSync(texDir).filter((f) => f.toLowerCase().endsWith('.png'));
  assert.deepEqual(pngs, [], `unexpected PNGs left in tex/city: ${pngs.join(', ')}`);

  const srcFiles = [
    'app/src/facades.js',
    'app/src/roads.js',
    'app/src/weather.js',
    'app/src/modules/busstop.js',
    'app/src/modules/yctex.js',
  ];
  for (const rel of srcFiles) {
    assert.doesNotMatch(read(rel), /tex\/city\/[^'"`]*\.png|_1024_(?:ai|v1)\.png/, `${rel} still references a PNG in tex/city`);
  }

  assert.match(read('app/src/modules/vegetation.js'), /export function createClusteredTreeGroup/);
  for (const rel of [
    'app/src/core/forecourt_pads.js',
    'app/src/xiezhou.js',
    'app/src/ring.js',
    'app/src/district.js',
  ]) {
    assert.match(read(rel), /createClusteredTreeGroup/, `${rel} should use createClusteredTreeGroup`);
    assert.doesNotMatch(read(rel), /DodecahedronGeometry/, `${rel} still uses faceted DodecahedronGeometry for trees`);
  }
  assert.match(read('app/src/saltlake.js'), /createClusteredTreeGroup/);
});

test('PR #81 retries transient GLB 503s, fixes Rainbow Arch tie plates, adds shore ecology, and slims cold start', async () => {
  const { fetchArrayBufferCached, clearJSONCache } = await import('../src/core/json_cache.js');
  clearJSONCache();
  const origFetch = globalThis.fetch;
  try {
    let calls = 0;
    globalThis.fetch = async () => {
      calls++;
      if (calls === 1) return { ok: false, status: 503, arrayBuffer: async () => new ArrayBuffer(0) };
      return { ok: true, status: 200, arrayBuffer: async () => new Uint8Array([1, 2, 3, 4]).buffer };
    };
    const buf = await fetchArrayBufferCached('http://local/test_retry.glb', { cache: false, retries: 2 });
    assert.equal(buf.byteLength, 4);
    assert.equal(calls, 2);

    let calls404 = 0;
    globalThis.fetch = async () => {
      calls404++;
      return { ok: false, status: 404, arrayBuffer: async () => new ArrayBuffer(0) };
    };
    await assert.rejects(() => fetchArrayBufferCached('http://local/test_404.glb', { cache: false, retries: 2 }), /HTTP 404/);
    assert.equal(calls404, 1);
  } finally {
    globalThis.fetch = origFetch;
    clearJSONCache();
  }

  for (const rel of [
    'app/src/modules/s5modular.js',
    'app/src/modules/v10estates.js',
    'app/src/modules/citylandmarks.js',
    'app/src/modules/wave1_hero_buildings.js',
  ]) {
    assert.match(read(rel), /loadGLBCached/, `${rel} should route GLB fetches through loadGLBCached`);
  }

  const sl = read('app/src/saltlake.js');
  assert.match(sl, /BoxGeometry\(4\.0,\s*0\.24,\s*0\.26\)/);
  assert.match(sl, /CylinderGeometry\(0\.18,\s*0\.22,\s*hh,\s*10\)/);
  assert.match(sl, /sl-shore-boulders/);
  assert.match(sl, /sl-shore-reeds/);
  assert.match(sl, /sl-island-rail/);

  const hero = read('app/src/modules/wave1_hero_buildings.js');
  assert.match(hero, /coreRadius:\s*coldOpt\s*\?\s*180\s*:\s*1100/);
  assert.match(hero, /streamRadius:\s*coldOpt\s*\?\s*260\s*:\s*2400/);

  const groundSz = fs.statSync(path.join(ROOT, 'app/public/data/ground.jpg')).size;
  assert.ok(groundSz < 700_000, `ground.jpg should be < 700 KB, got ${groundSz}`);
});

test('PR #83 lazy-loads S5 lod0 GLBs, trims Rainbow Arch beams, and adds Guandi bronze censer night glow & incense', () => {
  const s5 = read('app/src/modules/s5modular.js');
  assert.match(s5, /const S5_LAZY_LOD0 =/);
  assert.match(s5, /ensurePoolLod0/);
  assert.match(s5, /lazyLod0Skipped/);

  const sl = read('app/src/saltlake.js');
  assert.match(sl, /BoxGeometry\(4\.0,\s*0\.24,\s*0\.26\)/);

  const xz = read('app/src/xiezhou.js');
  assert.match(xz, /xz-guandi-censer-fx/);
  assert.match(xz, /xz-guandi-incense/);
  assert.match(xz, /mountGuandiNightLighting\(root,\s*at,\s*u,\s*Y,\s*plaqueMats,\s*camera\)/);
});

test('PR #84 wires 503 retry to 8 more GLB loaders, trims cold-start, and unifies suburb/pad/hedge materials', () => {
  for (const rel of [
    'app/src/modules/mobility_npc.js',
    'app/src/modules/bgrade_interact.js',
    'app/src/modules/glbkit.js',
    'app/src/modules/parkveg.js',
    'app/src/modules/s4highrises.js',
    'app/src/modules/veg2.js',
    'app/src/modules/wildlife.js',
    'app/src/landmarks.js',
  ]) {
    assert.match(read(rel), /loadGLBCached/, `${rel} should route GLB fetches through loadGLBCached`);
  }

  const sm = read('app/src/core/suburb_materials.js');
  assert.doesNotMatch(sm, /normalize\(cross\(dFdx/);
  assert.match(sm, /uSuburbNight/);
  assert.match(sm, /export function createUnifiedPadMaterial/);
  assert.match(sm, /export function createSuburbRoadMaterial/);
  assert.match(sm, /export function attachSuburbBuildingShader/);

  const pads = read('app/src/core/forecourt_pads.js');
  assert.match(pads, /createUnifiedPadMaterial/);
  assert.match(pads, /peoplespark_trees/);
  assert.match(pads, /hospital_trees/);

  const yctex = read('app/src/modules/yctex.js');
  assert.match(yctex, /ensureVfxTex/);
  assert.match(yctex, /let vfxLoaded = false/);

  const s5 = read('app/src/modules/s5modular.js');
  assert.match(s5, /const needLod0Now = !S5_LAZY_LOD0;/);

  const lm = read('app/src/landmarks.js');
  assert.match(lm, /__yhEnsureGulou/);

  const ca = read('app/src/modules/cityassembler.js');
  assert.match(ca, /ca-hedge-core-v1/);
});

test('PR #85 adds suburban streetscape kit, wires district/xiezhou/ring portals & signs, and thickens People Park hedges', () => {
  const ss = read('app/src/modules/suburb_streetscape.js');
  assert.match(ss, /export function buildSuburbStreetscape/);
  assert.match(ss, /suburb-lamps-pole/);
  assert.match(ss, /suburb-walls/);
  assert.match(ss, /suburb-signs/);
  assert.match(ss, /suburb-portals/);

  assert.match(read('app/src/district.js'), /dist-streetscape/);
  assert.match(read('app/src/xiezhou.js'), /xz-streetscape/);
  assert.match(read('app/src/ring.js'), /ring-streetscape/);
  assert.match(read('app/src/core/forecourt_pads.js'), /peoplespark_hedges/);
  assert.match(read('app/src/modules/wave1_hero_buildings.js'), /needLod1:\s*!coldOpt/);
});

test('PR #86 converts public/tex JPGs to WebP, replaces blank hero lobby/sign bars with Chinese signboards, and adds salt crystals & Xiezhou traffic', () => {
  const texDir = path.join(ROOT, 'app/public/tex');
  const jpgs = fs.readdirSync(texDir).filter((f) => /\.jpe?g$/i.test(f));
  assert.deepEqual(jpgs, [], `unexpected JPGs left in app/public/tex: ${jpgs.join(', ')}`);

  for (const rel of ['app/src/materials.js', 'app/src/city.js', 'app/src/main.js', 'app/src/modules/ground4.js']) {
    assert.doesNotMatch(
      read(rel),
      /(?:asphalt_02|large_grey_tiles|pavement_04|plastered_wall_02|roof_tiles|wood_table_001)_(?:Diffuse|nor_gl|arm)\.jpg/,
      `${rel} still references a legacy JPG in app/public/tex/`
    );
  }

  const hero = read('app/src/modules/wave1_hero_buildings.js');
  assert.match(hero, /function makeHeroSignTex/);
  assert.match(hero, /运城市中心医院/);
  assert.match(hero, /运城中心汽车站/);
  assert.match(hero, /运城学院 · 主教学楼/);
  assert.match(hero, /运城学院 · 图书馆/);
  assert.match(hero, /运城学院 · 实验楼/);

  assert.match(read('app/src/saltlake.js'), /sl-salt-crystals/);
  assert.match(read('app/src/xiezhou.js'), /xz-traffic/);
  assert.match(read('app/src/modules/yctex.js'), /ensureManholeTex/);
  assert.match(read('app/src/modules/mobility_npc.js'), /deferExtraNpcs/);
});

test('PR #87 pushes cold-start <20 MB, upgrades remaining landmarks & Shundi Avenue, and adds multi-class night-lit traffic', () => {
  const tr = read('app/src/modules/suburb_traffic.js');
  assert.match(tr, /export function buildSuburbTraffic/);
  assert.match(tr, /lamps\.visible\s*=\s*isNight\(\)/);
  assert.match(read('app/src/district.js'), /dist-traffic/);
  assert.match(read('app/src/district.js'), /buildSuburbTraffic/);
  assert.match(read('app/src/district.js'), /dist-sdl-trees/);
  assert.match(read('app/src/xiezhou.js'), /buildSuburbTraffic/);
  assert.match(read('app/src/xiezhou.js'), /xz-traffic/);
  assert.match(read('app/src/ring.js'), /buildSuburbTraffic/);
  assert.match(read('app/src/ring.js'), /ring-traffic/);

  const lm = read('app/src/modules/citylandmarks.js');
  assert.match(lm, /createUnifiedPadMaterial/);
  assert.match(lm, /lm_pad_trees_/);
  assert.match(lm, /nanfeng_plaza_trees/);
  assert.match(lm, /wanda_plaza_furn/);
  assert.match(lm, /wetKind\s*=\s*'paving'/);

  const hero = read('app/src/modules/wave1_hero_buildings.js');
  assert.match(hero, /池神庙/);
  assert.match(hero, /const deferKit =/);
  assert.match(read('app/src/modules/yctex.js'), /ensureGroundDecals/);
  assert.match(read('app/src/main.js'), /_ensureViaducts/);
});

test('PR #88 fixes weather sky/fog, wetness coverage, 16-spot teleport menu, platform NPCs/benches/signs, and minimap badges', () => {
  const html = read('app/index.html');
  assert.match(html, /get\('lm6'\)==='0'/);
  assert.match(html, /overflow-y:auto/);

  const lighting = read('app/src/lighting.js');
  assert.match(lighting, /ocHaze/);
  assert.match(lighting, /clearK/);

  assert.match(read('app/src/landmarks.js'), /wetKind\s*=/);
  assert.match(read('app/src/core/forecourt_pads.js'), /wetKind\s*=/);
  assert.match(read('app/src/core/suburb_materials.js'), /mat\.userData\.wetKind\s*=\s*'asphalt'/);
  assert.match(read('app/src/modules/citylandmarks.js'), /plaza\|apron\|pave\|step\|ground\|floor\|terrace/);

  const sl = read('app/src/saltlake.js');
  assert.match(sl, /pave\.userData\.wetKind\s*=\s*'paving'/);
  assert.match(sl, /运城盐湖驿站/);
  assert.match(sl, /sl-plat-benches/);
  assert.match(sl, /sl-scenic-signs/);
  assert.match(sl, /steleSideMat/);
  assert.match(sl, /wantLegacyPlat/);

  const npc = read('app/src/modules/mobility_npc.js');
  assert.match(npc, /slSnapped/);
  assert.match(npc, /__slHeightAt/);

  assert.match(read('app/src/district.js'), /sldist-mf1/);

  const mm = read('app/src/map/minimap.js');
  assert.match(mm, /#ffe599/);
  assert.match(mm, /打卡点/);
});

test('PR #89 fixes avatar leg clipping & bottom-bar overlap, upgrades Gulou/Shundi/Yizhan/northern trees, and adds Pro Photo Mode & tour', () => {
  const main = read('app/src/main.js');
  assert.match(main, /const hasNpc = !!avatar\.getObjectByName\('player-npc-10b'\)/);
  assert.match(main, /legL\.visible = legR\.visible = !hasNpc && m !== 'car'/);
  assert.match(main, /window\.__yhNextTourStop/);

  const html = read('app/index.html');
  assert.match(html, /max-width:1440px/);
  assert.match(html, /data-tp="gulou"/);
  assert.match(html, /data-tp="shundi"/);
  assert.match(html, /id="tourbtn"/);
  assert.match(html, /id="photobar"/);
  assert.match(html, /id="photogrid"/);
  assert.match(html, /id="photosave"/);

  const spots = read('app/src/core/spot_registry.js');
  assert.match(spots, /gulou:\s*\{/);
  assert.match(spots, /shundi:\s*\{/);

  const sl = read('app/src/saltlake.js');
  assert.match(sl, /sl-yizhan-sign/);
  assert.match(sl, /sl-stele-plinth/);

  const dist = read('app/src/district.js');
  assert.match(dist, /dist-sdl-detail/);
  assert.match(dist, /舜帝陵/);
  assert.match(dist, /德孝千秋/);
  assert.match(dist, /dist-sdl-censer/);
  assert.match(dist, /dist-bn-trees/);
  assert.match(dist, /__yhEnsureShundi/);

  const lm = read('app/src/landmarks.js');
  assert.match(lm, /gulou_streetscape/);
  assert.match(lm, /gulou_trees/);
});

test('PR #90 accelerates cold-start via zero-light night wash, compileAsync, appendShaderKey windSway, and progressive hydration', () => {
  const props = read('app/src/props.js');
  assert.match(props, /const COLD_OPT =/);
  assert.match(props, /addLampPool\(/);

  const lm = read('app/src/landmarks.js');
  assert.match(lm, /Zero-light night wash matching gulouNight/);
  assert.match(lm, /<=\s*240/);

  const main = read('app/src/main.js');
  assert.match(main, /lighting\.update\(sunDir,\s*_s0\.alt/);
  assert.match(main, /window\.__yhCalBusy/);
  assert.match(main, /const _progressiveBoot = _COLD_OPT && !_Q0\.get\('spot'\)/);
  assert.match(main, /window\.__yhHydrated/);
  assert.match(main, /if \(_COLD_OPT\) player\.add\(avatar, ebike, car\)/);

  const veg = read('app/src/modules/vegetation.js');
  assert.match(veg, /appendShaderKey\(mat, 'sw:' \+ kind/);
});

test('PR #91 unifies ageMasonry shader, fixes roof/clutter cacheKeys, removes offscreen compileAsync stall, and tightens night wall pools', () => {
  assert.match(read('app/src/aging.js'), /ageM:u1/);
  assert.match(read('app/src/roofs.js'), /appendShaderKey\(mat, 'roof-r13'/);
  assert.match(read('app/src/clutter.js'), /clutter-ac-v1/);
  assert.match(read('app/src/props.js'), /h:\s*4\.0,\s*k:\s*0\.95/);
  assert.match(read('app/src/landmarks.js'), /h:\s*3\.0,\s*k:\s*0\.85/);
});
