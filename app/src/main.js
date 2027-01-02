// 网上盐湖 · 白模原型 v0.1
// Real terrain + OSM roads (baked ground) + extruded Overture/GloBFP footprints, third-person walk.
import { computeCornerRun } from './modules/corner_run.js';
import './wxpreset.js';   // r9: ?wx= weather preset fills query defaults first (must stay the first import)
import * as THREE from 'three';
import { Lighting } from './lighting.js';
import { buildProps } from './props.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { PROPD } from './modules/propwear.js';
import { sunPosition, beijingNow } from './sun.js';
import { FROZEN } from './wind.js';
import { Weather } from './weather.js';
import { Controls } from './controls.js';
import { buildLandmarks } from './landmarks.js';
import { buildRoads } from './roads.js';
import { pbr, setAniso, facadeTexture, facadeEmissive, zl13Facade } from './materials.js';
import { interiorWindows } from './windows.js';
import { createProbeBaker } from './gi.js';
import { ageFacade, ageMasonry } from './aging.js';
import { applyFacadeAtlas, facadeFor } from './facades.js';
import { KIT, KIT_MODE, KIT_SLICE, KIT_STREETS, KIT_SPAL, kitProps, lookdevBuildings, LOOKDEV as KIT_LOOKDEV } from './bldgkit.js';   // module-m4 generic-building kit (?bkit=off|slice|all) + lookdev row (?shot=lookdev_bldg)
import { ROOF_ON, RoofAcc, roofKind, buildRoof, canopy, obb, patchRoofMat } from './roofs.js';
import { buildClutter } from './clutter.js';
import { buildDecals } from './decals.js';
import { mergeStatic, diag, distanceRules, gtaoDistance, shadowProxies } from './merge.js';
import { manifest as streetsManifest, hiddenIds as streetsHidden, init as streetsInit } from './streets.js';   // street pipeline blocks (?streets=1)
import { createTerrainOracle } from './core/terrain_oracle.js';
import { buildSurfaceTriIndex } from './core/surface_index.js';
import { SLIVER_FIX_ON, CIVIC_FIX_ON, evaluateBuildingSliver, applyCivicOverride, applyCoreCommercialUpgrade, isLandmarkClearHidden } from './core/bldg_sanitise.js';
import { initPassport } from './modules/passport.js';
import { SPOTS } from './core/spot_registry.js';
import { initForecourtPads } from './core/forecourt_pads.js';
import { VEG2 } from './modules/vegflags.js';   // veg-integrate: ?veg2 master switch (default on; ?veg2=0 = backup pv2 behaviour)
import { pickS5Candidate, buildS5ForbiddenZones, initS5Modular } from './modules/s5modular.js';
import { fetchJSONCached } from './core/json_cache.js';
import { fetchArrayBuffer } from './data-loader.js';
import { computeCommunityInnerHull } from './core/v10_hull.js';
import { SALTLAKE_LAZY_Z, SALTLAKE_LAZY_Y, shouldDeferSaltlake, shouldLoadSaltlakeForPos } from './core/coldstart_policy.js';

const BASE = import.meta.env.BASE_URL + 'data/';
const isMobile = matchMedia('(pointer:coarse)').matches || /Mobi|Android|iPhone/i.test(navigator.userAgent);
const lbar = document.getElementById('lbar'), lmsg = document.getElementById('lmsg');
const prog = (p, m) => { if (lbar) lbar.style.width = (p * 100) + '%'; if (lmsg) lmsg.textContent = m; };
const _Q0 = new URLSearchParams(location.search);
const _WANT_SL = _Q0.get('sl') !== '0';
const _WANT_ASM = _WANT_SL && _Q0.get('asm') !== '0';
const _WANT_BGRADE = _WANT_SL && _Q0.get('bgrade') !== '0';
const _WANT_WILDLIFE = _WANT_SL && _Q0.get('wildlife') !== '0';
const _WANT_CRUN = _Q0.get('crun') !== '0';   // a1-one-view: main's player default
const _WANT_STRADA = _Q0.get('strada') !== '0';
const _WANT_S5MOD = _Q0.get('s5mod') !== '0';
const _COLD_OPT = _Q0.get('coldopt') !== '0';
const _SL_LAZY = _COLD_OPT && _Q0.get('sllazy') !== '0';
const _progressiveBoot = _COLD_OPT && !_Q0.get('spot');
if (typeof window !== 'undefined') window.__yhHydrated = !_progressiveBoot;
const _WANT_STUDIO = _Q0.get('studio') === '1' || _Q0.get('shot') === 'studio';

// ---------- renderer / quality tier (3-tier graceful fallback) ----------
prog(0.02, '初始化 WebGL 渲染引擎');
let renderer = null;
let degradedWebGL = false;
try {
  renderer = new THREE.WebGLRenderer({ antialias: !isMobile, powerPreference: 'high-performance' });
} catch (e1) {
  console.warn('WebGL high-perf init failed, falling back to basic context:', e1);
  degradedWebGL = true;
  try {
    renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'default', failIfMajorPerformanceCaveat: false });
  } catch (e2) {
    prog(1, '当前浏览器/显卡不支持 WebGL，无法启动 3D 场景（请开启硬件加速或更换浏览器）');
    if (lbar) lbar.style.background = '#e5534b';
    throw e2;
  }
}
renderer.setPixelRatio(Math.min(devicePixelRatio, (isMobile || degradedWebGL) ? 1.5 : 2));
renderer.setSize(innerWidth, innerHeight);
document.body.appendChild(renderer.domElement);
setAniso(Math.min(8, renderer.capabilities.getMaxAnisotropy()));

const scene = new THREE.Scene();
window.__yhScene = scene;
const camera = new THREE.PerspectiveCamera(60, innerWidth / innerHeight, 0.3, 6000);
// quality tier: ?q=high|low|off (desktop default high; mobile/degraded always the light tier)
const Q = _Q0.get('q') || (degradedWebGL ? 'off' : 'high');
let lighting;
try {
  lighting = new Lighting(renderer, scene, camera, { mobile: isMobile || degradedWebGL, quality: Q });
} catch (lightErr) {
  console.warn('Lighting init degraded to fallback tier:', lightErr);
  lighting = new Lighting(renderer, scene, camera, { mobile: true, quality: 'off' });
}
window.__yhRegister = (root) => lighting.register(root);
if (PROPD) window.__yhLighting = lighting;   // det-prop-1 R2: kitv.js 夜间路灯亮灭联动（普通玩家默认开，门禁镜头默认关）
// look-1: street-lamp light pools on the ground at night (one instanced draw, hidden by day; ?lpool=0 off) — lamps register from FurnKit.build
import('./modules/lightpool.js').then(m => m.initLightPool(scene, lighting)).catch(e => console.warn('lightpool', e));
// material-id mask pass (?matid=1): every pixel of a frame is attributed to the surface it belongs
// to, so a shot's palette error can be split per surface instead of judged as one number
// (tools/cine/qa/palette_attrib.py). Opt-in + dynamic import: the default bundle, the default
// render path and the gate shots stay exactly as they were.
if (new URLSearchParams(location.search).get('matid') === '1') {
  const _matid = await import('./matid.js'); _matid.installMatId(renderer, scene, camera);
}
// r5: per-frame draw-call accounting (renderer.info over the whole frame: shadow maps + mirror + main + post), exposed
// as window.__yhDraw for the CI shots (tools/shots) — exclusive counts per render() call, labelled by camera
renderer.info.autoReset = false;
{ const _render = renderer.render.bind(renderer), I = renderer.info.render; let stack = [];
  window.__yhPass = [];
  renderer.render = (s, c) => { const c0 = I.calls, t0 = I.triangles; stack.push(0);
    _render(s, c);
    const inner = stack.pop(), dc = I.calls - c0 - inner; if (stack.length) stack[stack.length - 1] += I.calls - c0;
    window.__yhPass.push([c === camera ? 'main' : c.isOrthographicCamera ? 'post' : (c.name || c.type), dc]);
    if (c === camera && stack.length === 0 && !window.__yhMatIdPass && window.__yhHist === undefined && window.__frames > 5) {   // one-off: what the main pass draws
      const L = renderer.renderLists.get(s, 0), h = {};
      for (const it of [...L.opaque, ...L.transmissive, ...L.transparent]) { let o = it.object, k = null; while (o && !k) { k = o.name || null; o = o.parent; }
        k = k || ((it.object.isInstancedMesh ? 'I:' : '') + it.material.type.replace('Material', '') + ':' + it.geometry.type.replace('Geometry', ''));
        h[k] = (h[k] || 0) + 1; }
      window.__yhHist = h; } };
  const sm = renderer.shadowMap, _smr = sm.render.bind(sm);
  sm.render = (...a) => { const c0 = I.calls; _smr(...a); const dc = I.calls - c0; if (stack.length) stack[stack.length - 1] += dc; if (dc) window.__yhPass.push(['shadow', dc]); }; }


addEventListener('resize', () => { camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); renderer.setSize(innerWidth, innerHeight); lighting.resize(innerWidth, innerHeight); });

// ---------- load data ----------
const fetchJSON = (f) => fetchJSONCached(BASE + f, { coldOpt: _COLD_OPT });
const _scheduleDeferred = (fn, delayMs = 1500) => {
  if (!_COLD_OPT) { fn(); return; }
  const run = () => setTimeout(fn, delayMs);
  if (typeof requestAnimationFrame === 'function') requestAnimationFrame(() => requestAnimationFrame(run));
  else run();
};
prog(0.05, '读取世界元数据');
const world = await fetchJSON('world.json');
const n0Bounds = Object.freeze({ ...world.extent });
const T = world.terrain;
const _wantWave = (k) => _Q0.get(k) !== '0';
const _spEarly = new URLSearchParams(location.search);
if (_COLD_OPT) {
  const _prefetchList = [
    'buildings.json',
    'landmarks.json',
    'roads.json',
  ];
  if (_spEarly.get('fac') !== '0') _prefetchList.push('facades.json');
  if (_spEarly.get('roadhide') !== '0') _prefetchList.push('n0_bldg_tags.json');
  if (_spEarly.get('bfl') !== '0') _prefetchList.push('bldg_floors.json');
  if (_spEarly.get('plan') !== '0') _prefetchList.push('plan_n0.json');
  if (_spEarly.get('v10') !== '0' && _WANT_SL) _prefetchList.push('v10_estates_pack.json');
  if (_WANT_SL && _spEarly.get('m3all') !== '0') _prefetchList.push('master_plan_pack.json');
  if (_spEarly.get('map') !== '0' || _spEarly.get('busst') !== '0' || _spEarly.get('yctex') !== '0' || _spEarly.get('glbkit') !== '0') _prefetchList.push('city_atlas.json');
  const _waveMap = [
    ['w1hero', 'wave1_hero_placements.json'],
    ['w2hero', 'wave2_hero_placements.json'],
    ['w3hero', 'wave3_hero_placements.json'],
    ['w4hero', 'wave4_hero_placements.json'],
    ['w5hero', 'wave5_hero_placements.json'],
    ['w6hero', 'wave6_street_kit_placements.json'],
    ['w7hero', 'wave7_landmark_placements.json'],
    ['w8hero', 'wave8_urban_kit_placements.json'],
    ['lm10a', 'lm10a_landmarks_placements.json'],
  ];
  for (const [k, f] of _waveMap) if (_wantWave(k)) _prefetchList.push(f);
  for (const f of _prefetchList) fetchJSON(f).catch(() => null);
}
prog(0.15, '地形 (Terrain Tiles / SRTM)');
const _terrainBufP = fetchArrayBuffer(BASE + T.file).then(buf => {
  if (buf.byteLength !== T.nx * T.nz * Float32Array.BYTES_PER_ELEMENT) throw new Error('Invalid terrain byte length: ' + T.file);
  return buf;
});
const _groundTexP = new THREE.TextureLoader().loadAsync(BASE + world.ground.file);
const _n0G4P = (_spEarly.get('g4n0') === '1' || _spEarly.get('g4') !== '0')
  ? import('./modules/ground4.js').then(async (mod) => ({ mod, tex: await mod.g4Tile(BASE, 'n0_g4.png').catch(() => null) })).catch(() => null)
  : Promise.resolve(null);
const Hgrid = new Float32Array(await _terrainBufP);
if (_spEarly.get('mapfix') !== '0') {
  // Grade Nanfeng Plaza 124 m circular basin to flat 0.35 m so western 1.75 m DSM bump never clips plaza paving
  const ncx = 568.3, ncz = -1432.5, targetY = 0.35;
  for (let i = 0; i < T.nz; i++) {
    const z = T.z0 + i * T.step;
    if (Math.abs(z - ncz) > 96) continue;
    for (let j = 0; j < T.nx; j++) {
      const x = T.x0 + j * T.step;
      const d = Math.hypot(x - ncx, z - ncz);
      if (d >= 96) continue;
      const k = i * T.nx + j;
      if (d <= 68) {
        Hgrid[k] = targetY;
      } else {
        const t = (d - 68) / 28;
        const s = t * t * (3 - 2 * t);
        Hgrid[k] = targetY * (1 - s) + Hgrid[k] * s;
      }
    }
  }
}
// exact height of the rendered terrain triangles (cells split along b–c, same as the mesh index)
const heightAt = (x, z) => {
  const fj = (x - T.x0) / T.step, fi = (z - T.z0) / T.step;
  const j0 = Math.min(Math.max(Math.floor(fj), 0), T.nx - 2), i0 = Math.min(Math.max(Math.floor(fi), 0), T.nz - 2);
  const tx = Math.min(Math.max(fj - j0, 0), 1), tz = Math.min(Math.max(fi - i0, 0), 1);
  const a = Hgrid[i0 * T.nx + j0], b = Hgrid[i0 * T.nx + j0 + 1], c = Hgrid[(i0 + 1) * T.nx + j0], d = Hgrid[(i0 + 1) * T.nx + j0 + 1];
  return tx + tz <= 1 ? a + (b - a) * tx + (c - a) * tz : d + (c - d) * (1 - tx) + (b - d) * (1 - tz);
};
const terrainOracle = createTerrainOracle({ isShot: false });
window.__yhTerrain = terrainOracle;
terrainOracle.registerSource('n0', { priority: 10, heightAt });
terrainOracle.registerSource('xiezhou', { priority: 60, excludeBounds: n0Bounds, heightAt: (x, z) => (window.__xzHeightAt ? window.__xzHeightAt(x, z) : null) });
terrainOracle.registerSource('district', { priority: 40, excludeBounds: n0Bounds, heightAt: (x, z) => (window.__lmDistrictH ? window.__lmDistrictH(x, z) : null) });
terrainOracle.registerSource('saltlake_far', {
  priority: 20,
  excludeBounds: n0Bounds,
  heightAt: (x, z) => {
    if (!window.__slFarHeightAt) return null;
    const h = window.__slFarHeightAt(x, z);
    return Number.isFinite(h) && h > -43.5 ? h : null;
  },
});
terrainOracle.registerSource('saltlake_deck', { priority: 120, heightAt: (x, z) => (window.__slHeightAt ? window.__slHeightAt(x, z) : null) });

// terrain mesh
{
  const G = world.ground, nx = T.nx, nz = T.nz;
  const pos = new Float32Array(nx * nz * 3), uv = new Float32Array(nx * nz * 2);
  for (let i = 0; i < nz; i++) for (let j = 0; j < nx; j++) {
    const k = i * nx + j, x = T.x0 + j * T.step, z = T.z0 + i * T.step;
    pos[k * 3] = x; pos[k * 3 + 1] = Hgrid[k]; pos[k * 3 + 2] = z;
    uv[k * 2] = (x - G.x0) / (G.x1 - G.x0); uv[k * 2 + 1] = 1 - (z - G.z0) / (G.z1 - G.z0);
  }
  const idx = new Uint32Array((nx - 1) * (nz - 1) * 6); let n = 0;
  for (let i = 0; i < nz - 1; i++) for (let j = 0; j < nx - 1; j++) {
    const a = i * nx + j, b = a + 1, c = a + nx, d = c + 1;
    idx[n++] = a; idx[n++] = c; idx[n++] = b; idx[n++] = b; idx[n++] = c; idx[n++] = d;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  g.setIndex(new THREE.BufferAttribute(idx, 1)); g.computeVertexNormals();
  prog(0.3, '地表（ESA WorldCover + OSM 路网）');
  const tex = await _groundTexP;
  tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = renderer.capabilities.getMaxAnisotropy();
  // macro colour (baked land cover) × tiled detail (CC0 concrete/paving, 1 tile = 3 m) to kill the blur up close
  const detail = new THREE.TextureLoader().load(import.meta.env.BASE_URL + 'tex/plastered_wall_02_Diffuse.webp');
  detail.wrapS = detail.wrapT = THREE.RepeatWrapping; detail.colorSpace = THREE.SRGBColorSpace; detail.anisotropy = 8;
  const gmat = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.95 });
  const SEAMB = new URLSearchParams(location.search).get('cseam') !== '0' && _WANT_SL;
  const span = [G.x1 - G.x0, G.z1 - G.z0];
  const baseGroundHook = (sh) => {
    sh.uniforms.detailMap = { value: detail }; sh.uniforms.detailScale = { value: new THREE.Vector2(span[0] / 3, span[1] / 3) };
    sh.fragmentShader = sh.fragmentShader.replace('#include <map_pars_fragment>', '#include <map_pars_fragment>\nuniform sampler2D detailMap; uniform vec2 detailScale;')
      .replace('#include <map_fragment>', SEAMB ? `{ vec2 eM = min(vMapUv, 1.0 - vMapUv) * detailScale * 3.0; float eD = min(eM.x, eM.y);   // city-5 seam: metres to the rect edge
          diffuseColor *= texture2D(map, vMapUv, 1.7 * (1.0 - smoothstep(10.0, 160.0, eD))); }   // → the city LOD0 ground's 3.1 m / px at the edge (mip bias log2 3.2)
        { vec3 d = texture2D(detailMap, vMapUv * detailScale).rgb; diffuseColor.rgb *= mix(vec3(1.0), d / 0.62, 0.75); }`
        : '#include <map_fragment>\n{ vec3 d = texture2D(detailMap, vMapUv * detailScale).rgb; diffuseColor.rgb *= mix(vec3(1.0), d / 0.62, 0.75); }');
  };
  gmat.onBeforeCompile = baseGroundHook;
  const _n0G4Res = await _n0G4P;
  if (_n0G4Res?.tex) { _n0G4Res.mod.g4Hook(gmat, _n0G4Res.tex, baseGroundHook, Math.max(span[0], span[1]), 'n0-ground-g4-7'); window.__n0G4 = true; }
  const m = new THREE.Mesh(g, gmat);
  m.name = 'n0-ground';
  m.receiveShadow = true; scene.add(m);
}

// ---------- buildings ----------
prog(0.45, '楼体（Overture + 3D-GloBFP 高度）');
const bdata = await fetchJSON('buildings.json');
// r5 perf: 400 → 800 m building chunks (91 → ~30 chunks × 3 materials); seen from the 盐湖 platform the whole city is in view
// and each chunk was drawn in the main pass, the GTAO prepass and the mirror (?bchunk= to compare)
const CHUNK = +(new URLSearchParams(location.search).get('bchunk') || 800);
const chunks = new Map();
const colGrid = new Map(); const CG = 50; // collision grid
const tint = [0xf2eee6, 0xe6ded0, 0xf4f1ec, 0xdcd6cc, 0xe9e2d6, 0xd7d9da];
const clutterWalls = []; let bIdx = 0;
// r12: per-building facade style / shopfront / wall colour (data/facades.json, tools/facades/gen_facades.py; ?fac=0 → v0.12)
const FAC = new URLSearchParams(location.search).get('fac') !== '0' ? await fetchJSON('facades.json').catch(() => null) : null;
let bI = -1;
// r13: roofs (roofs.js) + taller shop ground floors + OSM levels; fields rf / lv / se / hide of facades.json (?roof=0 → v0.13)
const FB = FAC && FAC.city && FAC.city.n === bdata.b.length ? FAC.city : null, R13 = ROOF_ON && FB && FB.rf;
const _spMain = new URLSearchParams(location.search);
const HIDE = new Set(R13 && _WANT_SL ? (FB.hide || []) : []);
const _n0BldgTags = _spMain.get('roadhide') !== '0' ? await fetchJSON('n0_bldg_tags.json').catch(() => null) : null;
const ROAD_HIDE = new Set(_n0BldgTags && Array.isArray(_n0BldgTags.road_hide_idx) ? _n0BldgTags.road_hide_idx : []);
const _n0TagUseByIdx = new Map();
if (_n0BldgTags && Array.isArray(_n0BldgTags.items) && _n0BldgTags.stride >= 4) {
  const st = _n0BldgTags.stride;
  for (let i = 0; i + 3 < _n0BldgTags.items.length; i += st) {
    _n0TagUseByIdx.set(_n0BldgTags.items[i], _n0BldgTags.items[i + 3]);
  }
}
const _s5Forbidden = buildS5ForbiddenZones(SPOTS);
const _s5Placements = [];
const [_w1HeroData, _w2HeroData, _w3HeroData, _w4HeroData, _w5HeroData, _w6KitData, _w7LmData, _w8KitData, _lm10aData] = await Promise.all([
  _wantWave('w1hero') ? fetchJSON('wave1_hero_placements.json').catch(() => null) : null,
  _wantWave('w2hero') ? fetchJSON('wave2_hero_placements.json').catch(() => null) : null,
  _wantWave('w3hero') ? fetchJSON('wave3_hero_placements.json').catch(() => null) : null,
  _wantWave('w4hero') ? fetchJSON('wave4_hero_placements.json').catch(() => null) : null,
  _wantWave('w5hero') ? fetchJSON('wave5_hero_placements.json').catch(() => null) : null,
  _wantWave('w6hero') ? fetchJSON('wave6_street_kit_placements.json').catch(() => null) : null,
  _wantWave('w7hero') ? fetchJSON('wave7_landmark_placements.json').catch(() => null) : null,
  _wantWave('w8hero') ? fetchJSON('wave8_urban_kit_placements.json').catch(() => null) : null,
  _wantWave('lm10a') ? fetchJSON('lm10a_landmarks_placements.json').catch(() => null) : null,
]);
const W1_HIDE = new Set([
  ...(_w1HeroData?.hide_idx || []), ...(_w2HeroData?.hide_idx || []), ...(_w3HeroData?.hide_idx || []),
  ...(_w4HeroData?.hide_idx || []), ...(_w5HeroData?.hide_idx || []), ...(_w7LmData?.hide_idx || []),
  ...(_lm10aData?.hide_idx || []),
]);
const _v10PackN0 = (_spMain.get('v10') !== '0' && _WANT_SL)
  ? await fetchJSON('v10_estates_pack.json').catch(() => null)
  : null;
const _v10N0Boxes = [];
const _v10N0Hulls = [];
const _convexHull2D = (pts) => {
  const s = [...pts].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const cross = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const lo = [], hi = [];
  for (const p of s) { while (lo.length >= 2 && cross(lo[lo.length - 2], lo[lo.length - 1], p) <= 0) lo.pop(); lo.push(p); }
  for (let i = s.length - 1; i >= 0; i--) { const p = s[i]; while (hi.length >= 2 && cross(hi[hi.length - 2], hi[hi.length - 1], p) <= 0) hi.pop(); hi.push(p); }
  lo.pop(); hi.pop();
  return lo.concat(hi);
};
const _ptInConvex = (x, z, hull) => {
  if (hull.length < 3) return false;
  for (let i = 0; i < hull.length; i++) {
    const a = hull[i], b = hull[(i + 1) % hull.length];
    if ((b[0] - a[0]) * (z - a[1]) - (b[1] - a[1]) * (x - a[0]) < 0) return false;
  }
  return true;
};
if (_v10PackN0 && Array.isArray(_v10PackN0.communities)) {
  for (const comm of _v10PackN0.communities) {
    if (comm.cx < n0Bounds.x0 - 600 || comm.cx > n0Bounds.x1 + 600 || comm.cz < n0Bounds.z0 - 600 || comm.cz > n0Bounds.z1 + 600) continue;
    const centers = [];
    for (const b of comm.buildings || []) {
      const bx = comm.cx + b.dx, bz = comm.cz + b.dz;
      const hx = (b.hx || 8) + 2.5, hz = (b.hz || 8) + 2.5;
      _v10N0Boxes.push([bx - hx, bx + hx, bz - hz, bz + hz]);
      centers.push([bx, bz]);
    }
    if (centers.length >= 4) _v10N0Hulls.push(_convexHull2D(centers));
  }
}
const _hitV10N0 = (p) => {
  if ((!_v10N0Boxes.length && !_v10N0Hulls.length) || !p || p.length < 3) return false;
  let cx = 0, cz = 0;
  for (const [x, z] of p) { cx += x; cz += z; }
  cx /= p.length; cz /= p.length;
  for (let i = 0; i < _v10N0Boxes.length; i++) {
    const box = _v10N0Boxes[i];
    if (cx >= box[0] && cx <= box[1] && cz >= box[2] && cz <= box[3]) return true;
  }
  for (let i = 0; i < _v10N0Hulls.length; i++) {
    if (_ptInConvex(cx, cz, _v10N0Hulls[i])) return true;
  }
  return false;
};
// street pipeline (?streets=1, streets.js): footprints rebuilt as Blender street blocks stay out of the chunks (collision kept)
const STM = await streetsManifest(BASE), STH = streetsHidden(STM);
const HIDDEN_BLDG_IDS = new Set(STH);
if (typeof window !== 'undefined') window.__hiddenBldgIds = HIDDEN_BLDG_IDS;
// ground-floor (底商) height per style 【估】 from the F-group photos: 4.2 m walk-up shops, 4.5 m renovated / 板楼 底商, 4.0 m
// old-street shophouse, 5.0 m commercial; upper floors keep the style floor height
const GH = { 0: 4.2, 1: 4.2, 2: 4.5, 3: 4.2, 4: 4.5, 5: 4.0, 7: 5.0 };
// module-m4: ?shot=lookdev_bldg adds a fixed row of kit buildings (one per archetype) at a free spot (bldgkit.js LOOKDEV), after
// the real buildings so their indices / seeds are unchanged; KIT walls feed the near-camera 3D AC units (kitProps)
const SHOTQ = new URLSearchParams(location.search).get('shot');
// module-m4 (user 15:01): floors + storey height per building from ONE editable table keyed by footprint id (data/bldg_floors.json,
// written from the current values by tools/bldg/gen_floors.py, then hand-edited; [floors, storey] or [floors, storey, ground]);
// a changed number rebuilds that building's height + facade grid on reload. ?bfl=0 ignores the table.
const BFL = new URLSearchParams(location.search).get('bfl') !== '0' ? (await fetchJSON('bldg_floors.json').catch(() => null))?.b : null;
const LDB = SHOTQ === 'lookdev_bldg' && FAC ? lookdevBuildings(heightAt) : [];
const kitWalls = [];
// module-m4 slice mode (?bkit=slice): only buildings whose footprint centroid is within KIT_SLICE.dist m of the slice street's OSM
// centrelines (红旗街) get the kit; aFac.y + 2 marks them for the shader
let inSlice = () => true;
if (KIT_MODE === 'slice') { const segs = [];
  // module-m4e: each segment carries its street's palette index (KIT_STREETS order + 1; 0 = a ?bslice street without its own palette)
  for (const r of await fetchJSON('roads.json')) if (KIT_SLICE.roads.test(r.n || '')) { const si = KIT_STREETS.findIndex(k => (r.n || '').includes(k)) + 1;
    for (let k = 0; k + 1 < r.p.length; k++) segs.push([...r.p[k], ...r.p[k + 1], si]); }
  // returns 0 = outside the slice, else 1 + palette index of the nearest slice street
  inSlice = (p) => { let cx = 0, cz = 0; for (const [x, z] of p) { cx += x; cz += z; } cx /= p.length; cz /= p.length; let best = KIT_SLICE.dist, bi = -1;
    for (const [ax, az, bx, bz, si] of segs) { const ex = bx - ax, ez = bz - az, t = Math.max(0, Math.min(1, ((cx - ax) * ex + (cz - az) * ez) / (ex * ex + ez * ez || 1)));
      const d = Math.hypot(cx - ax - ex * t, cz - az - ez * t); if (d < best) { best = d; bi = si; } } return bi + 1; }; }
// phase-2 hooks (user 14:57: buildings become enterable/interactive later): every merged chunk keeps an id → vertex-range map
// (mesh.userData.bldg = {ids, start}; window.__bldgAt(mesh, faceIndex) → footprint id) and BLDG_DOOR keeps an entrance anchor per
// building where the facade data has one (facades.json se = road-facing shop edges: midpoint at ground, outward normal)
const BLDG_DOOR = new Map(); window.__bldgDoor = BLDG_DOOR; let kitSliceN = 0;
const _roadsRaw = await fetchJSON('roads.json');
const _coreRoadSegs = [];
for (const r of _roadsRaw) {
  if (!r?.p || r.p.length < 2) continue;
  if (!/解放|红旗|盬街|鼓楼/.test(r.n || '') && !['primary', 'secondary', 'gujie'].includes(r.c)) continue;
  for (let i = 1; i < r.p.length; i++) {
    const [ax, az] = r.p[i - 1], [bx, bz] = r.p[i];
    if (Math.max(ax, bx) < -220 || Math.min(ax, bx) > 660 || Math.max(az, bz) < -640 || Math.min(az, bz) > 180) continue;
    _coreRoadSegs.push([ax, az, bx, bz]);
  }
}
const _isNearCoreRoad = (cx, cz, maxD = 32) => {
  const m2 = maxD * maxD;
  for (let i = 0; i < _coreRoadSegs.length; i++) {
    const [ax, az, bx, bz] = _coreRoadSegs[i];
    const dx = bx - ax, dz = bz - az, L2 = dx * dx + dz * dz || 1;
    let t = ((cx - ax) * dx + (cz - az) * dz) / L2;
    if (t < 0) t = 0; else if (t > 1) t = 1;
    const ex = ax + t * dx - cx, ez = az + t * dz - cz;
    if (ex * ex + ez * ez <= m2) return true;
  }
  return false;
};
const _sliverStats = { enabled: SLIVER_FIX_ON, civicEnabled: CIVIC_FIX_ON, hidden: 0, capped: 0, civicOverridden: 0 };
if (typeof window !== 'undefined') window.__yhSliverStats = _sliverStats;
// 盬街街面 (modules/gujie.js, ?gujie=0 off): generated Jinnan shopfronts & stage replace overlapping footprints and props
const _GJ = _spMain.get('gujie') !== '0' ? await import('./modules/gujie.js') : null;
const _gujie = _GJ ? _GJ.gujieLayout(_roadsRaw, [
  ...(_lm10aData?.placements || []).map((p) => ({ x: p.x, z: p.z, r: 12 })),
  ...(_w7LmData?.placements || []).map((p) => ({ x: p.x, z: p.z, r: 8 })),
]) : null;
if (_gujie?.lots.length) {
  window.__yhStreetClear = _GJ.gujieKeepout(_gujie);   // read by veg2 tree pools and cityassembler poles
  window.__yhGujieStage = _gujie.stage || null;
}
const _gujieRects = _gujie ? [..._gujie.lots, _gujie.stage].filter(Boolean).map((l) => _GJ.lotRect(l, -0.4)) : [];
for (const b0 of LDB.length ? [...bdata.b, ...LDB] : bdata.b) {
  bI++; if (HIDE.has(bI)) continue;
  if (_gujieRects.some((r) => _GJ.polysOverlap(b0.p, r))) { HIDDEN_BLDG_IDS.add(b0.id || ('N' + String(bI).padStart(5, '0'))); bIdx++; continue; }
  if (ROAD_HIDE.has(bI)) { bIdx++; continue; }
  const _v10Skip = _hitV10N0(b0.p);
  if (W1_HIDE.has(bI) || _v10Skip) {
    if (_v10Skip) HIDDEN_BLDG_IDS.add(b0.id || ('N' + String(bI).padStart(5, '0')));
    const p = b0.p;
    if (p && p.length >= 3) {
      let minx = 1e9, maxx = -1e9, minz = 1e9, maxz = -1e9;
      for (const [x, z] of p) { minx = Math.min(minx, x); maxx = Math.max(maxx, x); minz = Math.min(minz, z); maxz = Math.max(maxz, z); }
      const rec = { p, top: b0.y + b0.h, minx, maxx, minz, maxz };
      for (let gx = Math.floor(minx / CG); gx <= Math.floor(maxx / CG); gx++)
        for (let gz = Math.floor(minz / CG); gz <= Math.floor(maxz / CG); gz++) {
          const k = gx + ',' + gz; (colGrid.get(k) || colGrid.set(k, []).get(k)).push(rec);
        }
    }
    bIdx++; continue;
  }
  const BID = b0.id || ('N' + String(bI).padStart(5, '0'));   // stable building id (22 hand-placed boxes have no footprint id → index id)
  if (isLandmarkClearHidden(BID, CIVIC_FIX_ON && _spMain.get('mapfix') !== '0')) {
    HIDDEN_BLDG_IDS.add(BID);
    bIdx++; continue;
  }
  let fac = b0.fac || (FAC && b0.f !== 'zl13' ? facadeFor(FAC, 'city', bI, bdata.b.length) : null);
  let rfOv = FB.rf[bI];
  let civicOverridden = false;
  if (CIVIC_FIX_ON && b0.f !== 'zl13') {
    const ov = applyCivicOverride(BID, fac, rfOv, true);
    if (ov.fac !== fac) { fac = ov.fac; rfOv = ov.rf; _sliverStats.civicOverridden++; civicOverridden = true; }
    else if (fac && b0.p?.length >= 3 && _spMain.get('mapfix') !== '0') {
      let bcx = 0, bcz = 0;
      for (const [qx, qz] of b0.p) { bcx += qx; bcz += qz; }
      bcx /= b0.p.length; bcz /= b0.p.length;
      const up = applyCoreCommercialUpgrade(fac, { bid: BID, cx: bcx, cz: bcz, height: b0.h, nearCoreRoad: _isNearCoreRoad(bcx, bcz, 32), enabled: true });
      if (up !== fac) { fac = up; if (up.rf) rfOv = up.rf; }
    }
  }
  const fBay = fac ? fac.bay : 3.4; let fFl = fac ? (fac.floor || Math.max(2.5, b0.h)) : 3;
  const shopB = R13 && fac && fac.shop && fac.s !== 6; let gH = shopB ? (GH[fac.s] || 4.2) : fFl;
  let b = b0; const lv = R13 && FB.lv && FB.lv[bI];
  if (lv && fac && fac.floor) b = { ...b0, h: (shopB ? gH + (lv - 1) * fFl : lv * fFl) };   // OSM building:levels wins over GloBFP height
  const fe = BFL && BFL[BID];   // module-m4 (user 15:01): editable floors / storey table wins (bldg_floors.json)
  if (fe) { fFl = fe[1]; if (fe[2] && shopB) { gH = fe[2]; b = { ...b, h: gH + (fe[0] - 1) * fFl }; } else b = { ...b, h: fe[0] * fFl }; }
  if (SLIVER_FIX_ON && b0.f !== 'zl13' && !b0.fac) {
    const sl = evaluateBuildingSliver(b0.p, b.h);
    if (sl.action === 'hide') { HIDDEN_BLDG_IDS.add(BID); _sliverStats.hidden++; bIdx++; continue; }
    if (sl.action === 'cap') { b = { ...b, h: sl.h }; _sliverStats.capped++; }
  }
  if (_WANT_S5MOD && _WANT_SL && b0.f !== 'zl13' && !b0.fac && !civicOverridden && !STH.has(b0.id)) {
    const s5 = pickS5Candidate(b, {
      bid: BID,
      fac,
      tagUse: _n0TagUseByIdx.get(bI) ?? 0,
      height: b.h,
      obbFn: obb,
      forbiddenZones: _s5Forbidden,
    });
    if (s5) {
      _s5Placements.push(s5);
      HIDDEN_BLDG_IDS.add(BID);
      const pS5 = b.p;
      if (pS5 && pS5.length >= 3) {
        let minx = 1e9, maxx = -1e9, minz = 1e9, maxz = -1e9;
        for (const [x, z] of pS5) { minx = Math.min(minx, x); maxx = Math.max(maxx, x); minz = Math.min(minz, z); maxz = Math.max(maxz, z); }
        const rec = { p: pS5, top: b.y + b.h, minx, maxx, minz, maxz };
        for (let gx = Math.floor(minx / CG); gx <= Math.floor(maxx / CG); gx++)
          for (let gz = Math.floor(minz / CG); gz <= Math.floor(maxz / CG); gz++) {
            const k = gx + ',' + gz; (colGrid.get(k) || colGrid.set(k, []).get(k)).push(rec);
          }
      }
      bIdx++;
      continue;
    }
  }
  const p = b.p; if (p.length < 3) continue;
  // ensure CCW in x/-z plane for ShapeUtils
  const contour = p.map(([x, z]) => new THREE.Vector2(x, -z));
  if (THREE.ShapeUtils.isClockWise(contour)) contour.reverse();
  const tris = THREE.ShapeUtils.triangulateShape(contour, []);
  const y0 = b.y - 2, y1 = b.y + b.h, n = contour.length;
  const rv = [], rn = [], ru = [], wv = [], wn = [], wu = [];
  for (const t of tris) for (const k of t) { rv.push(contour[k].x, y1, -contour[k].y); rn.push(0, 1, 0); ru.push(contour[k].x, contour[k].y); }
  let per = 0; const kw0 = kitWalls.length; let sliceK = 0;
  const kitOn = KIT && fac && fac.s <= 6 && b.f !== 'zl13' && (KIT_MODE === 'all' || !!b0.fac || (sliceK = inSlice(p))); if (kitOn && KIT_MODE === 'slice') kitSliceN++;
  const cornerRuns = _WANT_CRUN ? computeCornerRun(contour, fBay) : null;
  for (let k = 0; k < n; k++) {
    const A = contour[k], B = contour[(k + 1) % n];
    const ax = A.x, az = -A.y, bx = B.x, bz = -B.y, len = Math.hypot(bx - ax, bz - az);
    let nxv = -(bz - az), nzv = (bx - ax); const L = len || 1; nxv /= L; nzv /= L;
    wv.push(ax, y0, az, bx, y0, bz, bx, y1, bz, ax, y0, az, bx, y1, bz, ax, y1, az);
    for (let q = 0; q < 6; q++) wn.push(nxv, 0, nzv);
    // bm.corner_run (A6): collinear wall runs share continuous whole-bay [u0, u1] so corners never slice windows
    const cr = cornerRuns ? cornerRuns[k] : null;
    const bays = cr ? cr.bays : Math.max(1, Math.round(len / fBay));
    const ru0 = cr ? cr.u0 : 0, ru1 = cr ? cr.u1 : bays;
    if (b.f === 'zl13') { const u1 = Math.max(1, Math.round(bays / 2)), v0 = -2 / b.h; wu.push(0, v0, u1, v0, u1, 1, 0, v0, u1, 1, 0, 1); } // whole-height 钟楼小区 facade, 2 bays per tile
    else if (shopB && b.h > gH + 0.5) {   // r13: ground floor gH tall (v 0..1 = shop row), upper floors fFl each from there
      const v0 = -2 / gH, yg = b.y + gH, v2 = 1 + (b.h - gH) / fFl; wu.push(ru0, v0, ru1, v0, ru1, 1, ru0, v0, ru1, 1, ru0, 1);
      wv.push(ax, yg, az, bx, yg, bz, bx, y1, bz, ax, yg, az, bx, y1, bz, ax, y1, az); for (let q = 0; q < 6; q++) wn.push(nxv, 0, nzv);
      wu.push(ru0, 1, ru1, 1, ru1, v2, ru0, 1, ru1, v2, ru0, v2);
      for (const q of [2, 4, 5]) wv[wv.length - 18 - 18 + q * 3 + 1] = yg;   // lower quad's top vertices → ground-floor line
    }
    else { const v0 = -2 / fFl, v1 = b.h / fFl; wu.push(ru0, v0, ru1, v0, ru1, v1, ru0, v0, ru1, v1, ru0, v1); }
    per += len;
    if (!STH.has(b0.id)) {
      if (kitOn) kitWalls.push({ id: BID, ax, az, bx, bz, nx: nxv, nz: nzv, y0: b.y, h: b.h, bays, fl: fFl, gH: shopB && b.h > gH + 0.5 ? gH : 0,
        nF: Math.max(b.h / fFl - (fac.shop ? Math.max(4.3 - Math.max(fFl, 2.5), 0) / Math.max(fFl, 2.5) : 0), 1), seed: 0, st: fac.s, shop: fac.shop });
      clutterWalls.push({ id: BID, ax, az, bx, bz, nx: nxv, nz: nzv, g: b.y, h: b.h, zl: b.f === 'zl13', shop: !!shopB });
    }
  }
  const mk = (v, nn, uu) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nn, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uu, 2)); return g; };
  const c = new THREE.Color(b.f === 'zl13' ? 0xffffff : tint[(b.id ? b.id.charCodeAt(b.id.length - 1) : 0) % tint.length]);
  // r13 roof kit + canopies → extra roof vertices with their own colours (aRoof kind ≠ 0)
  let kit = null;
  if (R13) {
    kit = new RoofAcc(); const o = obb(p), kind = roofKind(fac, b, bI, o, rfOv);
    buildRoof(kit, b, bI, p, y1, fac, fac ? new THREE.Color(fac.color) : c, kind, o);
    const se = shopB && FB.se && FB.se[bI];
    if (se) { let A2 = 0; for (let k = 0; k < p.length; k++) { const a = p[k], q = p[(k + 1) % p.length]; A2 += a[0] * q[1] - q[0] * a[1]; }
      for (const k of se) canopy(kit, p[k], p[(k + 1) % p.length], b.y + gH * 0.77, Math.sign(A2) || 1, bI, k); }
    rv.push(...kit.v); rn.push(...kit.n); ru.push(...kit.u);
  }
  const gR = mk(rv, rn, ru), gW = mk(wv, wn, wu);
  // aAge (pass 2 weathering): metres per facade v, v at the roof line, per-building seed
  const age = b.f === 'zl13' ? [b.h, 1, ++bIdx % 997] : [fFl, b.h / fFl, ++bIdx % 997];
  for (let q = kw0; q < kitWalls.length; q++) kitWalls[q].seed = age[2];
  if (FAC && b.f !== 'zl13') { const n = gW.attributes.position.count, af = new Float32Array(n * 2), fs = fac ? fac.s : 0, sh = fac ? fac.shop : 0;
    const shK = sh + (kitOn && KIT_MODE === 'slice' ? 2 * (KIT_SPAL ? Math.max(sliceK, 1) : 1) : 0);   // m4e: aFac.y = shop + 2·(1 + street palette idx)
    for (let q = 0; q < n; q++) { af[q * 2] = fs; af[q * 2 + 1] = shK; } gW.setAttribute('aFac', new THREE.BufferAttribute(af, 2)); }
  const cW = fac ? new THREE.Color(fac.color) : c;
  for (const g of [gR, gW]) { const cc = g === gW ? cW : c, cnt = g.attributes.position.count, cols = new Float32Array(cnt * 3), ag = new Float32Array(cnt * 3); for (let q = 0; q < cols.length; q += 3) { cols[q] = cc.r; cols[q + 1] = cc.g; cols[q + 2] = cc.b; ag[q] = age[0]; ag[q + 1] = age[1]; ag[q + 2] = age[2]; } g.setAttribute('color', new THREE.BufferAttribute(cols, 3)); g.setAttribute('aAge', new THREE.BufferAttribute(ag, 3)); }
  if (R13) { const cnt = gR.attributes.position.count, k0 = cnt - kit.v.length / 3, ar = new Float32Array(cnt * 3), cols = gR.attributes.color.array;
    ar.set(kit.r, k0 * 3); cols.set(kit.c, k0 * 3); gR.setAttribute('aRoof', new THREE.BufferAttribute(ar, 3)); }
  const cx = p[0][0], cz = p[0][1], key = Math.floor(cx / CHUNK) + ',' + Math.floor(cz / CHUNK);
  if (!STH.has(b0.id)) { const ch = chunks.get(key) || chunks.set(key, { r: [], w: [], z: [], ri: [], wi: [], zi: [] }).get(key), wk = b.f === 'zl13' ? 'z' : 'w';
    ch.r.push(gR); ch.ri.push(BID); ch[wk].push(gW); ch[wk + 'i'].push(BID); } else { gR.dispose(); gW.dispose(); }
  { const se = FB && FB.se && FB.se[bI];   // entrance anchor (phase 2)
    if (se && se.length) { const k = se[0], a = p[k], q = p[(k + 1) % p.length]; let A2 = 0; for (let j = 0; j < p.length; j++) { const u = p[j], v = p[(j + 1) % p.length]; A2 += u[0] * v[1] - v[0] * u[1]; }
      const L = Math.hypot(q[0] - a[0], q[1] - a[1]) || 1, sg = Math.sign(A2) || 1;
      BLDG_DOOR.set(BID, { x: (a[0] + q[0]) / 2, y: b.y, z: (a[1] + q[1]) / 2, nx: (q[1] - a[1]) / L * sg, nz: -(q[0] - a[0]) / L * sg, edge: k }); } }
  // collision record
  let minx = 1e9, maxx = -1e9, minz = 1e9, maxz = -1e9;
  for (const [x, z] of p) { minx = Math.min(minx, x); maxx = Math.max(maxx, x); minz = Math.min(minz, z); maxz = Math.max(maxz, z); }
  const rec = { p, top: y1, minx, maxx, minz, maxz };
  for (let gx = Math.floor(minx / CG); gx <= Math.floor(maxx / CG); gx++)
    for (let gz = Math.floor(minz / CG); gz <= Math.floor(maxz / CG); gz++) {
      const k = gx + ',' + gz; (colGrid.get(k) || colGrid.set(k, []).get(k)).push(rec);
    }
}
const facade = facadeTexture(), facadeE = facadeEmissive();
const wallMat = new THREE.MeshStandardMaterial({ map: facade, vertexColors: true, roughness: 0.85, emissiveMap: facadeE, emissive: 0xffffff, emissiveIntensity: 0 });
interiorWindows(wallMat, [1, 1]);   // pass 2: interior-mapped night windows (wolffe, MIT)
const roofMat = pbr('plastered_wall_02', 6, { vertexColors: true, color: 0xb8b4ac });
if (R13) patchRoofMat(roofMat);   // r13: tile courses / solar tubes / kit colours from aRoof
const zlF = zl13Facade();
const zlMat = new THREE.MeshStandardMaterial({ map: zlF.map, vertexColors: true, roughness: 0.88, emissiveMap: zlF.emissive, emissive: 0xffffff, emissiveIntensity: 0 });
interiorWindows(zlMat, [2, 13]);
ageFacade(wallMat, [1, 1]); ageFacade(zlMat, [2, 13], { zl: true });   // pass 2 weathering (?age=0 off)
if (FAC) applyFacadeAtlas(wallMat);   // r12: atlas of 8 styles × (upper | shop) per building (after the window/aging hooks)
// streets-2: the street blocks (?streets=1) get their own copy of the wall chain so streets.js can add the CC0 facade detail
const stWallMat = STM ? new THREE.MeshStandardMaterial({ map: facade, vertexColors: true, roughness: 0.85, emissiveMap: facadeE, emissive: 0xffffff, emissiveIntensity: 0 }) : null;
if (stWallMat) { interiorWindows(stWallMat, [1, 1]); ageFacade(stWallMat, [1, 1]); if (FAC) applyFacadeAtlas(stWallMat); }
if (KIT && kitWalls.length) kitProps(scene, kitWalls, camera);   // module-m4: instanced AC units on slab walls near the camera
const cityChunks = [];   // r6: kept for the far-city LOD (?farcity=)
window.__kitSliceN = kitSliceN;
for (const { r, w, z, ri, wi, zi } of chunks.values()) {
  for (const [list, mat, ids] of [[w, wallMat, wi], [r, roofMat, ri], [z, zlMat, zi]]) {
    if (!list.length) continue;
    const start = new Int32Array(list.length); let acc = 0; list.forEach((g, k) => { start[k] = acc; acc += g.attributes.position.count; });
    const m = new THREE.Mesh(mergeGeometries(list), mat); m.userData.bldg = { ids, start };   // id → vertex range (non-indexed: vertex = 3·face)
    m.castShadow = m.receiveShadow = true; m.geometry.computeBoundingSphere(); scene.add(m); list.forEach(g => g.dispose()); cityChunks.push(m);
  }
}
// phase-2 pick: footprint id of the building a raycast hit on a merged chunk (binary search in the id → range map)
window.__bldgAt = (mesh, faceIndex) => { const B = mesh?.userData?.bldg; if (!B) return null; const v = faceIndex * 3; let lo = 0, hi = B.start.length - 1;
  while (lo < hi) { const mid = (lo + hi + 1) >> 1; if (B.start[mid] <= v) lo = mid; else hi = mid - 1; } return B.ids[lo]; };
prog(0.75, '地标（钟楼 / 鼓楼 占位）');
const landmarks = await fetchJSON('landmarks.json');
const lmCollide = await buildLandmarks(scene, landmarks, renderer, camera, heightAt);
for (const rec of lmCollide) {
  for (let gx = Math.floor(rec.minx / CG); gx <= Math.floor(rec.maxx / CG); gx++)
    for (let gz = Math.floor(rec.minz / CG); gz <= Math.floor(rec.maxz / CG); gz++) {
      const k = gx + ',' + gz; (colGrid.get(k) || colGrid.set(k, []).get(k)).push(rec);
    }
}
prog(0.85, '路面（OSM 路网）');
const roads = _roadsRaw;
// city-plan-m1: ?plan=1 → the N0 ribbons take carriageway / walk width / walk side from the plan (plan_n0.json, compiled from
// data/plan/ by tools/city/plan_freeze.py); r.w itself is kept (lift, furniture). Default off: no fetch, roads.json as before.
if (new URLSearchParams(location.search).get('plan') !== '0') {   // a1b-defaults: plan on by default (user 12-08 11:28「合」); ?plan=0 off
  const pn = await fetchJSONCached(BASE + 'plan_n0.json', { coldOpt: _COLD_OPT, allowNull: true });
  if (pn) for (const r of roads) { const q = pn.roads[r.id]; if (q) { r.pw = q.w; r.sw = q.sw; r.ws = q.ws; } }
  window.__planN0 = pn ? Object.keys(pn.roads).length : -1;
}
// streets-4: the street kit (?streets=1, kit on) replaces the roads.js ribbons of its carriageways (kerb / median / walk layout
// from tools/streets kit_layout); streets.js draws them back with roads.js if the kit fails to load
const KITSKIP = STM && STM.blocks?.length && new URLSearchParams(location.search).get('kit') !== '0' && new URLSearchParams(location.search).get('fc') !== '0' ? new Set((STM.kit || []).filter(k => k.L).map(k => k.id)) : null;
// street-merge-1 (option c): the base ribbons of the kit's paired oneway carriageways (红旗西街 / 红旗东街) follow the kit layout
// (kit[].L of streets/streets.json, deployed with the site) even with streets off: median side kerbed, no inner walk on the partner,
// outer kerb pulled in to clear the shopfronts. ?fc=0 = the old symmetric hw + sw layout (A/B baseline); no manifest → old layout.
let KITLAY = null;
if (new URLSearchParams(location.search).get('fc') !== '0') {
  const km = STM || await fetchJSONCached(BASE + 'streets/streets.json', { coldOpt: _COLD_OPT, allowNull: true });
  const ks = (km?.kit || []).filter(k => k.L && k.pair);
  if (ks.length) KITLAY = new Map(ks.map(k => [k.id, k]));
}
window.__kitLay = KITLAY ? KITLAY.size : 0;
buildRoads(scene, KITSKIP ? roads.filter(r => !KITSKIP.has(r.id)) : roads, heightAt, KITLAY);
// a1-one-view: no shot-mode feature defaults. ?cam/?shot/?lookdev only fix the camera (+ wind.js FROZEN clock, hidden UI); every
// feature below has ONE default, the player's.
const _QPLAY = new URLSearchParams(location.search);
const _WANT_MAP = _QPLAY.get('map') !== '0';   // minimap: player default on (review cameras load it too and only hide its DOM)
const _WANT_BUS = _QPLAY.get('busst') === '1' || (_QPLAY.get('busst') !== '0' && !_WANT_BGRADE);
// modkit-withdraw-1 (2026-12-13, user-approved): Wave-3 civic buildings (?wave3=1, modules/civicbuildings.js) withdrawn; the flag is now ignored
const _WANT_YCTEX = _QPLAY.get('yctex') !== '0';
const _WANT_GLBKIT = _QPLAY.get('glbkit') !== '0';
const _WANT_M3ALL = _QPLAY.get('m3all') !== '0';
const _WANT_PVEG = _QPLAY.get('pveg') !== '0';
const _WANT_S3 = _QPLAY.get('s3') !== '0';
const _WANT_S4HR = _QPLAY.get('s4hr') !== '0' && _WANT_SL;
const _WANT_V10 = _QPLAY.get('v10') !== '0' && _WANT_SL;
let _parkVegMod = null, _parkVegProto = null, _pvegTime = 0, _veg2 = null;
// veg-integrate (?veg2, default on): our procedural kit replaces every pv2 slot but 国槐 (glb kept as the near tree + our impostor) → those glbs are not fetched
const _V2SKIP = VEG2 ? new Set([...(new URLSearchParams(location.search).get('v2pvgh') === '1' ? [] : ['ve.guohuai']), 've.baila', 've.fatong', 've.nvzhen_tree', 've.chuiliu', 've.yinxing', 've.xuesong', 've.hongye_shinan', 've.jinsen_nvzhen', 've.maidong', 've.luwei', 've.jianpeng']) : null;
const _veg2Promise = VEG2 ? import('./modules/veg2.js').catch(e => { console.warn('veg2 load failed:', e); return null; }) : null;
const _parkVegPromise = _WANT_PVEG
  ? import('./modules/parkveg.js').then(m => { _parkVegMod = m; return m.loadParkVegPrototypes(import.meta.env.BASE_URL, { skip: _V2SKIP }); }).catch(e => { console.warn('parkveg load failed:', e); return null; })
  : Promise.resolve(null);
const _CITY_ATLAS = (_WANT_MAP || _WANT_BUS || _WANT_YCTEX || _WANT_GLBKIT) ? await fetchJSONCached(BASE + 'city_atlas.json', { coldOpt: _COLD_OPT, allowNull: true }) : null;
if (_CITY_ATLAS?.roads?.length && _QPLAY.get('mapfix') !== '0') {
  try {
    const [_ocMod, _vdData] = await Promise.all([
      import('./modules/outer_corridors.js'),
      fetchJSONCached(BASE + 'viaducts.json', { coldOpt: _COLD_OPT, allowNull: true }).catch(() => null),
    ]);
    if (typeof window !== 'undefined' && _ocMod.createOuterRoadTreeClearFn) {
      window.__yhOuterRoadTreeClear = _ocMod.createOuterRoadTreeClearFn(_CITY_ATLAS.roads, n0Bounds, undefined, _vdData?.spans || null);
    }
  } catch (e) { console.warn('outer_tree_clear', e); }
}
let _gujieStreet = null, _gujieSweep = null;
if (_gujie?.lots.length) {
  const [_pois, _pool] = await Promise.all([fetchJSON('amap_storefronts.json').catch(() => null), fetchJSON('yanhu_shop_signs_200.json').catch(() => null)]);
  const generic = (_pool?.signs || []).filter((s) => s.street_type === 'gujie_antique').map((s) => s.main_text);
  const names = _gujie.lots.map((_, i) => generic[(i * 7) % (generic.length || 1)] || '盬街');
  const taken = new Set();
  for (const it of _pois?.items || []) {
    let best = -1, bd = 30;
    _gujie.lots.forEach((l, i) => { const d = Math.hypot(it.x - l.x, it.z - l.z); if (d < bd && !taken.has(i)) { bd = d; best = i; } });
    if (best >= 0 && it.name && !/[（(]/.test(it.name) && it.name.length <= 8) { names[best] = it.name; taken.add(best); }
  }
  names.push('河东古戏台');
  _gujieStreet = _GJ.buildGujie(scene, { layout: _gujie, names, heightAt, base: import.meta.env.BASE_URL });
  const _arches = _spMain.get('gjglb') === '0' ? [] : (_w7LmData?.placements || []).filter((p) => (p.slot_id || '').startsWith('W7_02_GUJIE_'));
  for (const rec of [..._gujieStreet.colliders, ..._arches.flatMap((p) => _GJ.paifangColliders(p, heightAt(p.x, p.z)))])
    for (let gx = Math.floor(rec.minx / CG); gx <= Math.floor(rec.maxx / CG); gx++)
      for (let gz = Math.floor(rec.minz / CG); gz <= Math.floor(rec.maxz / CG); gz++) {
        const k = gx + ',' + gz; (colGrid.get(k) || colGrid.set(k, []).get(k)).push(rec);
      }
  _gujieSweep = _GJ.makeFrontageSweep(scene, _gujie, _gujieStreet.group);
}
const _inGujie = (x, z, grow = 1.5) => !!_gujie && [..._gujie.lots, _gujie.stage].filter(Boolean).some((l) => _GJ.polysOverlap(_GJ.lotRect(l, grow), [[x - 0.5, z - 0.5], [x + 0.5, z - 0.5], [x + 0.5, z + 0.5], [x - 0.5, z + 0.5]]));
const placement = (_WANT_BUS || _WANT_YCTEX || _WANT_GLBKIT || _WANT_M3ALL)
  ? (await import('./modules/placement.js')).createPlacement({ roads, colGrid, atlas: _CITY_ATLAS, landmarks })
  : null;
if (placement) window.__yhPlacement = placement;
const _WANT_SIGNS = _QPLAY.get('signs') !== '0';
let _BUSSTOP = null, _STOREFRONTS = null, _HERO_BLDGS = null, _busStopIdx = null, _masterPlanPack = null;
let _forecourtPads = null, _pendingHeroLoad = null;
let coreTraffic = null, ambience = null, lotInfillDone = false, coreStreetscape = null, coreStreetStarted = false, streetLifeStarted = false;
const _initCoreStreetscape = () => {
  if (coreStreetStarted || _QPLAY.get('cstreet') === '0') return;
  coreStreetStarted = true;
  import('./modules/core_streetscape.js').then((m) => m.initCoreStreetscape(scene, {
    buildings: bdata.b, roads, hiddenIds: new Set([...HIDDEN_BLDG_IDS, ...HIDE, ...ROAD_HIDE, ...W1_HIDE]), heightAt, groundAt: groundAtW, base: BASE, lighting,
  })).then((cs) => { if (cs) coreStreetscape = cs; }).catch((e) => console.warn('core_streetscape', e));
  if (!streetLifeStarted && _QPLAY.get('streetlife') !== '0') {
    streetLifeStarted = true;
    import('./modules/street_life.js').then((m) => m.initStreetLife(scene, {
      roads, heightAt, groundAt: groundAtW, placement, lighting,
    })).catch((e) => console.warn('street_life', e));
  }
};
const _initUrbanLotInfill = () => {
  if (lotInfillDone || _QPLAY.get('lotinfill') === '0') return;
  lotInfillDone = true;
  const v10Hulls = [];
  const srcEst = _v10PackN0?.communities || _v10PackN0?.estates || [];
  if (Array.isArray(srcEst)) {
    for (const e of srcEst) {
      const ch = computeCommunityInnerHull(e, -10.0);
      if (ch?.poly?.length >= 3) v10Hulls.push(ch.poly);
    }
  }
  import('./modules/urban_lot_infill.js').then((m) => m.initUrbanLotInfill(scene, {
    buildings: bdata.b, roads, heightAt, groundAt: groundAtW, v10Hulls, lighting,
  })).catch((e) => console.warn('urban_lot_infill', e));
  if (_QPLAY.get('scorridor') !== '0' && _QPLAY.get('mapfix') !== '0') {
    import('./modules/street_corridors.js').then((m) => m.initStreetCorridors(scene, {
      buildings: bdata.b, roads, heightAt, groundAt: groundAtW, lighting,
    })).catch((e) => console.warn('street_corridors', e));
  }
};
const _initCoreTraffic = () => {
  if (coreTraffic || _QPLAY.get('ctraffic') === '0') return;
  import('./modules/core_traffic.js').then((m) => m.initCoreTraffic(scene, {
    roads, masterPlanPack: _masterPlanPack, heightAt, groundAt: groundAtW, lighting, camera, baseUrl: import.meta.env.BASE_URL,
  })).then((ct) => { if (ct) coreTraffic = ct; }).catch((e) => console.warn('core_traffic', e));
};
const _initAmbience = () => {
  if (ambience || _QPLAY.get('audio') === '0') return;
  import('./modules/ambience.js').then((m) => {
    ambience = m.initAmbience({ buttonEl: document.getElementById('audiobtn') });
  }).catch((e) => console.warn('ambience', e));
};
const _initSpotKey = _QPLAY.get('spot');
const _initSpotObj = _initSpotKey ? SPOTS[_initSpotKey] : null;
const _heroInitialFocus = (_initSpotObj && Number.isFinite(_initSpotObj.wx) && Number.isFinite(_initSpotObj.wz))
  ? { x: _initSpotObj.wx, z: _initSpotObj.wz }
  : null;
const _allHeroPlacements = [
  ...(_w1HeroData?.placements || []), ...(_w2HeroData?.placements || []), ...(_w3HeroData?.placements || []),
  ...(_w4HeroData?.placements || []), ...(_w5HeroData?.placements || []), ...(_w6KitData?.placements || []),
  ...(_w7LmData?.placements || []), ...(_w8KitData?.placements || []),
  ...(_lm10aData?.placements || []),
].filter((p) => /^(W7|LM)/.test(p.arch || '') || !_inGujie(p.x, p.z, 3));   // gujie.js owns that frontage
const _initCityAndLandmarks = async () => {
  const q = new URLSearchParams(location.search);
  const wantCity = (q.get('city') ?? (_WANT_SL ? '1' : '0')) === '1';
  const wantLm6 = _QPLAY.get('lm6') !== '0';
  const tasks = [];
  tasks.push((_WANT_SL && !_deferSl) ? ensureSaltlake() : Promise.resolve());
  tasks.push(wantCity ? import('./city.js').then(m => m.init(scene, { camera, base: BASE, mats: { wallMat, roofMat }, renderer })).then(res => { CITY = res; if (CITY) terrainOracle.registerSource('city', { priority: 50, excludeBounds: n0Bounds, heightAt: (x, z) => CITY.heightAt(x, z) }); }) : Promise.resolve());
  tasks.push(wantLm6 ? import('./modules/citylandmarks.js').then(m => m.init(scene, { camera, lighting, heightAt, base: BASE, colGrid, roads })) : Promise.resolve());
  await Promise.all(tasks);
};
const _loadMasterPlanPack = async () => {
  if (!_WANT_M3ALL || _masterPlanPack) return _masterPlanPack;
  try {
    const mp = await fetchJSON('master_plan_pack.json');
    _masterPlanPack = mp;
    if (mp?.cells) {
      const cells = new Map();
      for (const c of Object.values(mp.cells)) {
        const arr = c?.bs;
        if (!arr) continue;
        for (let i = 0; i + 2 < arr.length; i += 3) {
          const x = arr[i] * 0.1, z = arr[i + 1] * 0.1;
          const k = Math.floor(x / 64) + ',' + Math.floor(z / 64);
          let b = cells.get(k);
          if (!b) { b = []; cells.set(k, b); }
          b.push(x, z);
        }
      }
      _busStopIdx = {
        near(x, z, r) {
          const cr = Math.ceil(r / 64), gx = Math.floor(x / 64), gz = Math.floor(z / 64), r2 = r * r;
          for (let dx = -cr; dx <= cr; dx++) for (let dz = -cr; dz <= cr; dz++) {
            const b = cells.get(`${gx + dx},${gz + dz}`);
            if (!b) continue;
            for (let i = 0; i < b.length; i += 2) if ((b[i] - x) ** 2 + (b[i + 1] - z) ** 2 < r2) return true;
          }
          return false;
        },
      };
    }
  } catch {}
  return _masterPlanPack;
};
const _initSlice1 = async () => {
  await _initCityAndLandmarks();
  _forecourtPads = initForecourtPads(scene, { heightAt, lighting });
  if (new URLSearchParams(location.search).get('clutter') !== '0') buildClutter(scene, clutterWalls, landmarks.find(l => l.kind === 'zhonglou'), 260, isMobile, HIDDEN_BLDG_IDS);
  buildDecals(scene, landmarks.find(l => l.kind === 'zhonglou'), heightAt, { base: import.meta.env.BASE_URL, mobile: isMobile });
  lighting.register(scene);
  if (_WANT_SIGNS) {
    const _deferSf = _COLD_OPT && !_initSpotKey && Math.hypot(camera.position.x, camera.position.z) < 280;
    const _mountSf = async () => {
      if (_STOREFRONTS) return;
      _STOREFRONTS = await (await import('./modules/storefronts.js')).init(scene, { base: BASE, heightAt, camera, lighting, skip: (it) => _inGujie(it.x, it.z) });
    };
    if (!_deferSf) await _mountSf();
    else {
      const _sfIv = setInterval(() => {
        if (_STOREFRONTS) { clearInterval(_sfIv); return; }
        if (Math.hypot(camera.position.x, camera.position.z) >= 280) {
          clearInterval(_sfIv);
          _mountSf().catch(e => console.warn('storefronts lazy', e));
        }
      }, 600);
    }
  }
  if (_WANT_BUS) _BUSSTOP = await (await import('./modules/busstop.js')).init(scene, { heightAt, lighting, roads, base: BASE, placement });
};
const _initSlice2 = async () => {
  await _loadMasterPlanPack();
  if (new URLSearchParams(location.search).get('m3jf') !== '0') (await import('./modules/signs.js')).cityFurniture(scene, roads, heightAt, lighting);
  if (_WANT_M3ALL) (await import('./modules/signs.js')).cityStreetFurniture(scene, roads, heightAt, lighting, placement, KITLAY, _busStopIdx, (await import('./modules/kitv.js')).kitMedianLampOwners(STM, _QPLAY.get('kit') !== '0'));
  if (_WANT_M3ALL && _WANT_ASM) (await import('./modules/streetpits.js')).expect(BASE + 'master_plan_pack.json', _masterPlanPack);
  _veg2 = _veg2Promise ? await _veg2Promise : null;
  if (_veg2?.preloadPttSpecies) await _veg2.preloadPttSpecies(import.meta.env.BASE_URL).catch(e => console.warn('veg2 ptt preload failed:', e));
  if (_WANT_YCTEX) await (await import('./modules/yctex.js')).init(scene, { roads, heightAt, placement, camera, skipWetlandVeg: _WANT_PVEG,
    wetlandVeg: _veg2 ? (reeds, suaeda) => { reeds.forEach(([x, y, z, , s], i) => _veg2.queueReed(x, y, z, s, 9001 + i)); suaeda.forEach(([x, y, z, , s], i) => _veg2.queueSuaeda(x, y, z, s, 9501 + i)); } : null });
  if (_WANT_GLBKIT) await (await import('./modules/glbkit.js')).init(scene, { roads, heightAt, lighting, placement, busStops: _busStopIdx });
  if (_allHeroPlacements.length) {
    _HERO_BLDGS = (await import('./modules/wave1_hero_buildings.js')).mountWave1HeroBuildings(scene, { base: import.meta.env.BASE_URL, heightAt: (x, z) => { try { return groundAtW(x, z); } catch { return heightAt(x, z); } }, placements: _allHeroPlacements, initialFocus: _heroInitialFocus, coldOpt: _COLD_OPT });
    if (_pendingHeroLoad && _HERO_BLDGS?.ensureLoaded) {
      const _ph = _pendingHeroLoad; _pendingHeroLoad = null;
      _HERO_BLDGS.ensureLoaded(_ph.x, _ph.z).then(() => terrainOracle.notifyRegionReady('hero:' + _ph.id));
    }
  }
};
const _initSlice3 = async () => {
  if (!_veg2 && _veg2Promise) _veg2 = await _veg2Promise;
  _parkVegProto = await _parkVegPromise;
  if (_parkVegProto && _parkVegMod) {
    await _parkVegMod.initParkBiome(scene, { prototypes: _parkVegProto, groundAt: groundAtW, heightAt, lighting, pvegAnchors: props.pvegAnchors, slEnabled: _WANT_SL && !_deferSl, roads, base: BASE,
      slotBuilders: _veg2 ? _veg2.parkSlotBuilders({ camera, renderer, prototypes: _parkVegProto }) : null });
  }
  if (_veg2 && !_deferSl) { _slWetlandFlushed = true; await _veg2.flushSaltmarsh(scene, camera, renderer).catch(e => console.warn('veg2 saltmarsh failed:', e)); }
  if (_WANT_M3ALL && _WANT_ASM) (await import('./modules/cityassembler.js')).init(scene, { bdata, heightAt, groundAt: groundAtW, camera, lighting, base: BASE, worldExtent: n0Bounds, bgradeOn: _WANT_BGRADE, skipBGradeOverlap: _WANT_BGRADE, hiddenBldgs: new Set([...HIDDEN_BLDG_IDS, ...HIDE, ...ROAD_HIDE, ...W1_HIDE]), parkVeg: _parkVegProto, veg2: _veg2, renderer });
  if (_WANT_V10) import('./modules/v10estates.js').then(m => { v10estates = m.initV10Estates({ scene, camera, renderer, pos, heightAt, groundAt: groundAtW, lighting, base: BASE, prefetchedPack: _v10PackN0, coldOpt: _COLD_OPT }); }).catch(e => console.warn('v10estates', e));
  if (_WANT_S5MOD && _WANT_SL && _s5Placements.length) {
    initS5Modular({ scene, camera, lighting, base: import.meta.env.BASE_URL, placements: _s5Placements, groundAt: baseGroundAtW }).catch(e => console.warn('s5modular', e));
  }
};
const _initSlice4 = async () => {
  if (_WANT_M3ALL && _CITY_ATLAS?.roads?.length && _WANT_SL) {
    (await import('./modules/outerfurniture.js')).init(scene, { atlas: _CITY_ATLAS, camera, lighting, placement, worldExtent: n0Bounds, busStops: _busStopIdx });
    if (_QPLAY.get('ocorridor') !== '0' && _QPLAY.get('mapfix') !== '0') {
      import('./modules/outer_corridors.js').then((m) => m.initOuterCorridors(scene, { atlas: _CITY_ATLAS, camera, lighting, placement, worldExtent: n0Bounds })).catch((e) => console.warn('outer_corridors', e));
    }
  }
  if (_WANT_M3ALL) (await import('./modules/walllamps.js')).wallLamps(scene, { colGrid, CG, heightAt, roads, lighting, mobile: isMobile });
  if (_WANT_BGRADE) import('./modules/bgrade_interact.js').then(m => { bgrade = m.initBGradeInteract({ scene, pos, player, camera, heightAt, groundAt: groundAtW, roads, pushOut: (p, r, y) => { pushOut(p, r, y); if (CITY && !(p.x > n0Bounds.x0 && p.x < n0Bounds.x1 && p.z > n0Bounds.z0 && p.z < n0Bounds.z1)) CITY.pushOut(p, r, y); }, getBounds: () => (window.__lmExtendBounds ? window.__lmExtendBounds() : null) || (CITY ? CITY.extent : world.extent), canInteract: () => !(veh && veh.riding), base: BASE, s3Transit: _WANT_S3 }); }).catch(e => console.warn('bgrade_interact', e));
  _initCoreTraffic();
  _initUrbanLotInfill();
  _initCoreStreetscape();
  if (typeof window !== 'undefined') window.__yhHydrated = true;
};
if (!_progressiveBoot) {
  if (new URLSearchParams(location.search).get('m3jf') !== '0') (await import('./modules/signs.js')).cityFurniture(scene, roads, heightAt, lighting);   // module-m3c: 解放路 furniture slice (median railing, lamps, 河东街 signals; evidence in signs.js), ?m3jf=0 off
  _BUSSTOP = _WANT_BUS ? await (await import('./modules/busstop.js')).init(scene, { heightAt, lighting, roads, base: BASE, placement }) : null;   // M4 busstop: 运城现代公交候车亭（先于 glbkit 占位）
  _forecourtPads = initForecourtPads(scene, { heightAt, lighting });
  _STOREFRONTS = _WANT_SIGNS ? await (await import('./modules/storefronts.js')).init(scene, { base: BASE, heightAt, camera, lighting, skip: (it) => _inGujie(it.x, it.z) }) : null;
  _HERO_BLDGS = _allHeroPlacements.length ? (await import('./modules/wave1_hero_buildings.js')).mountWave1HeroBuildings(scene, { base: import.meta.env.BASE_URL, heightAt: (x, z) => { try { return groundAtW(x, z); } catch { return heightAt(x, z); } }, placements: _allHeroPlacements, initialFocus: _heroInitialFocus, coldOpt: _COLD_OPT }) : null;
  await _loadMasterPlanPack();
  if (_WANT_M3ALL) (await import('./modules/signs.js')).cityStreetFurniture(scene, roads, heightAt, lighting, placement, KITLAY, _busStopIdx, (await import('./modules/kitv.js')).kitMedianLampOwners(STM, _QPLAY.get('kit') !== '0'));   // 全城 N0 主次干道/支路国标路灯、110mm 人行护栏与阻车桩（?m3all=0 off）
  if (_WANT_M3ALL) (await import('./modules/walllamps.js')).wallLamps(scene, { colGrid, CG, heightAt, roads, lighting, mobile: isMobile });   // look-2: 墙灯 on lane / courtyard walls + their ground pools
  _veg2 = _veg2Promise ? await _veg2Promise : null;
  if (_veg2?.preloadPttSpecies) await _veg2.preloadPttSpecies(import.meta.env.BASE_URL).catch(e => console.warn('veg2 ptt preload failed:', e));
  if (_WANT_YCTEX) await (await import('./modules/yctex.js')).init(scene, { roads, heightAt, placement, camera, skipWetlandVeg: _WANT_PVEG,
    wetlandVeg: _veg2 ? (reeds, suaeda) => { reeds.forEach(([x, y, z, , s], i) => _veg2.queueReed(x, y, z, s, 9001 + i)); suaeda.forEach(([x, y, z, , s], i) => _veg2.queueSuaeda(x, y, z, s, 9501 + i)); } : null });   // veg-integrate: AI reed / 碱蓬 cards → saltmarsh.js   // M3/M4 yctex: 运城正交贴花、原生透明植被与墙面细节
  if (_WANT_GLBKIT) await (await import('./modules/glbkit.js')).init(scene, { roads, heightAt, lighting, placement, busStops: _busStopIdx });   // M4 glbkit: CC0 真实低模车流与市政街具
}
if (placement) window.__yhPlacementStats = placement.stats();
prog(0.92, '行道树 / 路灯 / 车辆');
const props = buildProps(scene, landmarks.find(l => l.kind === 'zhonglou'), isMobile, { pveg: _WANT_PVEG });
if (!_progressiveBoot && _WANT_M3ALL && _WANT_ASM) (await import('./modules/streetpits.js')).expect(BASE + 'master_plan_pack.json', _masterPlanPack);   // veg-integrate: city tiles wait for cityassembler's pit list (one street tree per spot; ?v2pits=1 off)
let CITY = null;   // city-4: the city tiles' ground height + building collision (walk / ride / drive beyond the north world)
const _initZParam = _QPLAY.get('z');
const _deferSl = _WANT_SL && shouldDeferSaltlake({
  initSpotKey: _initSpotKey,
  initSpotObj: _initSpotObj,
  initZ: _initZParam !== null ? +_initZParam : null,
  coldOpt: _COLD_OPT,
  slLazy: _SL_LAZY,
});
let _slPromise = null;
let _slWetlandFlushed = false;
if (typeof window !== 'undefined') window.__yhSlLoaded = false;
const ensureSaltlake = () => {
  if (!_WANT_SL) return Promise.resolve(null);
  if (_slPromise) return _slPromise;
  window.__yhPending = (window.__yhPending || 0) + 1;
  _slPromise = (async () => {
    try {
      const mod = await import('./saltlake.js');
      const slRoot = await mod.init(scene, {
        world,
        renderer,
        camera,
        lighting,
        base: BASE,
        heightAt,
        hideChishenMiao: !!(_w7LmData?.placements?.some(p => p.arch === 'W7_01')),
      });
      if (typeof window !== 'undefined') window.__yhSlLoaded = true;
      terrainOracle.notifyRegionReady('saltlake:lazy');
      if (_deferSl) {
        if (!_slWetlandFlushed && _veg2) {
          _slWetlandFlushed = true;
          _veg2.flushSaltmarsh(scene, camera, renderer).catch(e => console.warn('veg2 saltmarsh failed:', e));
        }
        import('./ring.js').then(m => m.init(scene, { camera, base: BASE })).catch(e => console.warn('ring', e));
        import('./ridge.js').then(m => m.init(scene, { base: BASE })).catch(e => console.warn('ridge', e));
        import('./xiezhou.js').then(m => m.init(scene, { camera, base: BASE, renderer })).catch(e => console.warn('xiezhou', e));
        _districtPromise = _districtPromise || import('./district.js').then(m => m.init(scene, { camera, base: BASE })).catch(e => { console.warn('district', e); return null; });
      }
      return slRoot;
    } catch (e) {
      console.warn('saltlake lazy init failed', e);
      return null;
    } finally {
      window.__yhPending = Math.max(0, (window.__yhPending || 1) - 1);
    }
  })();
  return _slPromise;
};
if (typeof window !== 'undefined') window.__yhEnsureSaltlake = ensureSaltlake;
let _districtPromise = null;
const ensureDistrict = () => _districtPromise || (_districtPromise = import('./district.js').then((m) => m.init(scene, { camera, base: BASE })).catch((e) => { console.warn('district', e); return null; }));
if (!_progressiveBoot) {
  await _initCityAndLandmarks();
}
const baseGroundAtW = (x, z) => terrainOracle.sampleBase(x, z);
const groundAtW = (x, z, refY = null) => terrainOracle.sample(x, z, refY);
window.__yhBaseGroundAt = baseGroundAtW;
window.__yhGroundAt = groundAtW;
window.__groundAtW = groundAtW;
let _VIADUCTS = null;
if (_QPLAY.get('viaduct') !== '0') {
  let _viaductStarted = false;
  const _ensureViaducts = () => {
    if (_viaductStarted) return null;
    _viaductStarted = true;
    return import('./modules/viaducts.js')
      .then(m => m.initViaducts(scene, { base: BASE, lighting, camera, terrainOracle }))
      .then(v => { _VIADUCTS = v; return v; })
      .catch(e => { console.warn('viaducts', e); return null; });
  };
  const _deferViaducts = _COLD_OPT && !_initSpotKey && !_QPLAY.get('cam') && !_QPLAY.get('shot') && !_QPLAY.get('lmcam')
    && Math.hypot(camera.position.x, camera.position.z) < 350 && camera.position.y < 45;
  if (_deferViaducts) {
    const _vIv = setInterval(() => {
      if (_viaductStarted) { clearInterval(_vIv); return; }
      if (Math.hypot(camera.position.x, camera.position.z) >= 350 || camera.position.y >= 45) {
        clearInterval(_vIv);
        _ensureViaducts();
      }
    }, 600);
  } else {
    _VIADUCTS = await _ensureViaducts();
  }
}
if (STM) streetsInit(scene, { camera, base: BASE, mats: { wallMat: stWallMat, roofMat }, M: STM, heightAt, glass: !!FAC, roadsFallback: KITSKIP ? () => buildRoads(scene, roads.filter(r => KITSKIP.has(r.id)), heightAt, KITLAY) : null });   // streams after the first frame
// city-7: 解州 patch (关帝庙 + 解州镇, xiezhou.js) with the salt-lake world; loads when the camera comes within ~7 km; ?xz=0 off
if (_WANT_SL && !_deferSl) {
  const _startXz = () => import('./xiezhou.js').then(m => m.init(scene, { camera, base: BASE, renderer })).catch(e => console.warn('xiezhou', e));
  if (_initSpotKey === 'guandi') await _startXz();
  else _scheduleDeferred(_startXz, 1500);
}
// city-8: village ring ≤ 8 km + G521 corridor to 解州 (ring.js, per-patch load radius); ?ring=0 off
if (_WANT_SL && !_deferSl) _scheduleDeferred(() => import('./ring.js').then(m => m.init(scene, { camera, base: BASE })).catch(e => console.warn('ring', e)), 1800);
// city-10: 中条山 west face on a 30 m GLO-30 grid (ridge.js, after the first frames); ?ridge=0 off
if (_WANT_SL && !_deferSl) _scheduleDeferred(() => import('./ridge.js').then(m => m.init(scene, { base: BASE })).catch(e => console.warn('ridge', e)), 1800);
// city-10: 盐湖区 north of the far grid (district.js: GLO-30 band terrain + OSM roads; 舜帝陵 / 机场 / footprints near only); ?district=0 off
if (_WANT_SL && !_deferSl) _scheduleDeferred(() => import('./district.js').then(m => m.init(scene, { camera, base: BASE })).catch(e => console.warn('district', e)), 1800);
// det-veh-1 I1 (?veh=1): parked 小蓝 you get on / off (src/veh/, loaded below only when on); off = every hook below is a no-op
let bgrade = null, s3campus = null, s4highrises = null, v10estates = null;
if (!_progressiveBoot) {
  if (_WANT_M3ALL && _CITY_ATLAS?.roads?.length && _WANT_SL) {
    (await import('./modules/outerfurniture.js')).init(scene, { atlas: _CITY_ATLAS, camera, lighting, placement, worldExtent: n0Bounds, busStops: _busStopIdx });   // P1–P10 外围主次干道流式路灯/护栏/阻车桩
    if (_QPLAY.get('ocorridor') !== '0' && _QPLAY.get('mapfix') !== '0') {
      import('./modules/outer_corridors.js').then((m) => m.initOuterCorridors(scene, { atlas: _CITY_ATLAS, camera, lighting, placement, worldExtent: n0Bounds })).catch((e) => console.warn('outer_corridors', e));
    }
  }
  _parkVegProto = await _parkVegPromise;
  if (_parkVegProto && _parkVegMod) {
    await _parkVegMod.initParkBiome(scene, { prototypes: _parkVegProto, groundAt: groundAtW, heightAt, lighting, pvegAnchors: props.pvegAnchors, slEnabled: _WANT_SL && !_deferSl, roads, base: BASE,
      slotBuilders: _veg2 ? _veg2.parkSlotBuilders({ camera, renderer, prototypes: _parkVegProto }) : null });
  }
  if (_veg2 && !_deferSl) { _slWetlandFlushed = true; await _veg2.flushSaltmarsh(scene, camera, renderer).catch(e => console.warn('veg2 saltmarsh failed:', e)); }
  if (_WANT_M3ALL && _WANT_ASM) (await import('./modules/cityassembler.js')).init(scene, { bdata, heightAt, groundAt: groundAtW, camera, lighting, base: BASE, worldExtent: n0Bounds, bgradeOn: _WANT_BGRADE, skipBGradeOverlap: _WANT_BGRADE, hiddenBldgs: new Set([...HIDDEN_BLDG_IDS, ...HIDE, ...ROAD_HIDE, ...W1_HIDE]), parkVeg: _parkVegProto, veg2: _veg2, renderer });   // 全城按语义标签与总规划流式装配（开启 bgrade 时自动跳过站亭/信号灯/垃圾桶防重影）
  if (_WANT_BGRADE) import('./modules/bgrade_interact.js').then(m => { bgrade = m.initBGradeInteract({ scene, pos, player, camera, heightAt, groundAt: groundAtW, roads, pushOut: (p, r, y) => { pushOut(p, r, y); if (CITY && !(p.x > n0Bounds.x0 && p.x < n0Bounds.x1 && p.z > n0Bounds.z0 && p.z < n0Bounds.z1)) CITY.pushOut(p, r, y); }, getBounds: () => (window.__lmExtendBounds ? window.__lmExtendBounds() : null) || (CITY ? CITY.extent : world.extent), canInteract: () => !(veh && veh.riding), base: BASE, s3Transit: _WANT_S3 }); }).catch(e => console.warn('bgrade_interact', e));
  if (_WANT_V10) import('./modules/v10estates.js').then(m => { v10estates = m.initV10Estates({ scene, camera, renderer, pos, heightAt, groundAt: groundAtW, lighting, base: BASE, prefetchedPack: _v10PackN0, coldOpt: _COLD_OPT }); }).catch(e => console.warn('v10estates', e));
  if (_WANT_S5MOD && _WANT_SL && _s5Placements.length) {
    initS5Modular({ scene, camera, lighting, base: import.meta.env.BASE_URL, placements: _s5Placements, groundAt: baseGroundAtW }).catch(e => console.warn('s5modular', e));
  }
}
if (_WANT_S3) _scheduleDeferred(() => import('./modules/s3campus.js').then(m => { s3campus = m.initS3Campus({ scene, pos, heightAt, groundAt: groundAtW, lighting, base: BASE }); }).catch(e => console.warn('s3campus', e)), 1500);
if (_WANT_S4HR) _scheduleDeferred(() => import('./modules/s4highrises.js').then(m => { s4highrises = m.initS4Highrises({ scene, pos, heightAt, groundAt: groundAtW, lighting, base: BASE }); }).catch(e => console.warn('s4highrises', e)), 1500);
let wildlife = null;
if (_WANT_WILDLIFE) _scheduleDeferred(() => import('./modules/wildlife.js').then(m => { wildlife = m.initWildlife({ scene, groundAt: baseGroundAtW, surfaceAt: groundAtW, base: BASE, mobile: isMobile }); }).catch(e => console.warn('wildlife', e)), 1600);
if (!_progressiveBoot) {
  if (new URLSearchParams(location.search).get('clutter') !== '0') buildClutter(scene, clutterWalls, landmarks.find(l => l.kind === 'zhonglou'), 260, isMobile, HIDDEN_BLDG_IDS);
  buildDecals(scene, landmarks.find(l => l.kind === 'zhonglou'), heightAt, { base: import.meta.env.BASE_URL, mobile: isMobile });   // pass 2: CC0 decals (?decals=0 off)
}
lighting.register(scene);


// ---------- collision helpers ----------
function pushOut(pos, r, feetY) {
  const k = Math.floor(pos.x / CG) + ',' + Math.floor(pos.z / CG);
  const list = colGrid.get(k); if (!list) return;
  for (const rec of list) {
    if (pos.x < rec.minx - r || pos.x > rec.maxx + r || pos.z < rec.minz - r || pos.z > rec.maxz + r) continue;
    if (feetY > rec.top - 0.3) continue;
    const p = rec.p, n = p.length;
    let inside = false, best = 1e9, bx = 0, bz = 0;
    for (let i = 0, j = n - 1; i < n; j = i++) {
      const [xi, zi] = p[i], [xj, zj] = p[j];
      if ((zi > pos.z) !== (zj > pos.z) && pos.x < (xj - xi) * (pos.z - zi) / (zj - zi) + xi) inside = !inside;
      const ex = xj - xi, ez = zj - zi, L2 = ex * ex + ez * ez || 1;
      let t = ((pos.x - xi) * ex + (pos.z - zi) * ez) / L2; t = Math.max(0, Math.min(1, t));
      const qx = xi + ex * t, qz = zi + ez * t, d = Math.hypot(pos.x - qx, pos.z - qz);
      if (d < best) { best = d; bx = qx; bz = qz; }
    }
    if (inside) { const dx = bx - pos.x, dz = bz - pos.z, d = Math.hypot(dx, dz) || 1; pos.x = bx + dx / d * r; pos.z = bz + dz / d * r; }
    else if (best < r) { const dx = pos.x - bx, dz = pos.z - bz, d = best || 1; pos.x = bx + dx / d * r; pos.z = bz + dz / d * r; }
  }
}
function pointInBuilding(x, y, z) {
  const k = Math.floor(x / CG) + ',' + Math.floor(z / CG);
  const list = colGrid.get(k); if (!list) return false;
  for (const rec of list) {
    if (x < rec.minx || x > rec.maxx || z < rec.minz || z > rec.maxz || y > rec.top - 0.1) continue;
    const p = rec.p, n = p.length; let inside = false;
    for (let i = 0, j = n - 1; i < n; j = i++) {
      const [xi, zi] = p[i], [xj, zj] = p[j];
      if ((zi > z) !== (zj > z) && x < (xj - xi) * (z - zi) / (zj - zi) + xi) inside = !inside;
    }
    if (inside) return true;
  }
  return false;
}
function roofAt(x, z) {
  const k = Math.floor(x / CG) + ',' + Math.floor(z / CG);
  const list = colGrid.get(k); if (!list) return null;
  let topY = null;
  for (const rec of list) {
    if (x < rec.minx || x > rec.maxx || z < rec.minz || z > rec.maxz) continue;
    const p = rec.p, n = p.length; let inside = false;
    for (let i = 0, j = n - 1; i < n; j = i++) {
      const [xi, zi] = p[i], [xj, zj] = p[j];
      if ((zi > z) !== (zj > z) && x < (xj - xi) * (z - zi) / (zj - zi) + xi) inside = !inside;
    }
    if (inside && (topY === null || rec.top > topY)) topY = rec.top;
  }
  return topY;
}
function cameraCollide(tgt, cp) {
  const STEPS = 12;
  for (let i = 1; i <= STEPS; i++) {
    const t = i / STEPS;
    const x = tgt.x + (cp.x - tgt.x) * t, y = tgt.y + (cp.y - tgt.y) * t, z = tgt.z + (cp.z - tgt.z) * t;
    if (pointInBuilding(x, y, z)) {
      const safe = Math.max(0.18, (i - 1) / STEPS);
      cp.set(tgt.x + (cp.x - tgt.x) * safe, tgt.y + (cp.y - tgt.y) * safe, tgt.z + (cp.z - tgt.z) * safe);
      return;
    }
  }
}
function nearestRoad(x, z) {
  let best = 40, name = '';
  for (const r of roads) {
    if (!r.n) continue; const p = r.p;
    for (let i = 1; i < p.length; i++) {
      const [ax, az] = p[i - 1], [bx, bz] = p[i], ex = bx - ax, ez = bz - az, L2 = ex * ex + ez * ez || 1;
      let t = ((x - ax) * ex + (z - az) * ez) / L2; t = Math.max(0, Math.min(1, t));
      const d = Math.hypot(x - ax - ex * t, z - az - ez * t) - r.w / 2;
      if (d < best) { best = d; name = r.n; }
    }
  }
  return name;
}

// ---------- player ----------
const player = new THREE.Group(); scene.add(player);
const skin = new THREE.MeshStandardMaterial({ color: 0xd9b89a, roughness: 0.7 });
const cloth = new THREE.MeshStandardMaterial({ color: 0x33475b, roughness: 0.8 });
const pants = new THREE.MeshStandardMaterial({ color: 0x23262b, roughness: 0.9 });
const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.22, 0.6, 4, 10), cloth); body.position.y = 1.2;
const head = new THREE.Mesh(new THREE.SphereGeometry(0.13, 16, 12), skin); head.position.y = 1.68;
const legL = new THREE.Mesh(new THREE.CapsuleGeometry(0.08, 0.6, 3, 8), pants); legL.position.set(-0.1, 0.45, 0);
const legR = legL.clone(); legR.position.x = 0.1;
const avatar = new THREE.Group(); avatar.add(body, head, legL, legR);
const headLampMat = new THREE.MeshStandardMaterial({ color: 0xfff8e7, emissive: 0xfff0c8, emissiveIntensity: 0, roughness: 0.2 });
const tailLampMat = new THREE.MeshStandardMaterial({ color: 0x991111, emissive: 0xff2211, emissiveIntensity: 0, roughness: 0.3 });
const ebike = new THREE.Group();
{ const m = new THREE.MeshStandardMaterial({ color: 0x9e1e24, roughness: 0.5, metalness: 0.3 }), k = new THREE.MeshStandardMaterial({ color: 0x111111 });
  const w1 = new THREE.Mesh(new THREE.TorusGeometry(0.26, 0.05, 8, 20), k); w1.rotation.y = Math.PI / 2; w1.position.set(0, 0.3, 0.6);
  const w2 = w1.clone(); w2.position.z = -0.6; const fr = new THREE.Mesh(new THREE.BoxGeometry(0.25, 0.35, 1.2), m); fr.position.y = 0.55;
  const hl = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.1, 0.06), headLampMat); hl.position.set(0, 0.78, 0.63);
  const tl = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.08, 0.05), tailLampMat); tl.position.set(0, 0.68, -0.62);
  ebike.add(w1, w2, fr, hl, tl); }
const car = new THREE.Group();
{ const m = new THREE.MeshStandardMaterial({ color: 0xe9ecef, roughness: 0.3, metalness: 0.6 }), g = new THREE.MeshStandardMaterial({ color: 0x1a2430, roughness: 0.1 });
  const lo = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.7, 4.5), m); lo.position.y = 0.65;
  const hi = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.55, 2.4), g); hi.position.set(0, 1.25, -0.2);
  for (const sx of [-0.62, 0.62]) {
    const hl = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.14, 0.06), headLampMat); hl.position.set(sx, 0.72, 2.26); car.add(hl);
    const tl = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.12, 0.06), tailLampMat); tl.position.set(sx, 0.74, -2.26); car.add(tl);
  }
  car.add(lo, hi); }
const playerBeam = new THREE.PointLight(0xfff1d4, 0, 28, 1.5); playerBeam.position.set(0, 1.0, 3.6);
if (_COLD_OPT) player.add(avatar, ebike, car);
else player.add(avatar, ebike, car, playerBeam);
player.traverse(o => { if (o.isMesh) o.castShadow = true; });

const MODES = { walk: { v: 1.6, run: 4.5, r: 0.35, label: '步行' }, ebike: { v: 7, run: 11, r: 0.6, label: '电动车' }, car: { v: 12, run: 22, r: 1.3, label: '汽车' } };
let mode = 'walk';
function setMode(m) { mode = m; avatar.visible = m !== 'car' && !(m === 'ebike' && ebike.getObjectByName('player-ebike-rider-10b')); ebike.visible = m === 'ebike'; car.visible = m === 'car';
  const hasNpc = !!avatar.getObjectByName('player-npc-10b');
  avatar.position.y = m === 'ebike' ? 0.08 : 0; legL.visible = legR.visible = !hasNpc && m !== 'car';
  legL.rotation.x = legR.rotation.x = m === 'ebike' ? -0.35 : 0;
  document.querySelectorAll('[data-m]').forEach(b => b.classList.toggle('on', b.dataset.m === m));
  document.getElementById('mode').textContent = MODES[m].label; }
setMode('walk');

let timeMode = 'auto';
const pos = new THREE.Vector3(world.spawn.x, 0, world.spawn.z); pos.y = heightAt(pos.x, pos.z);
let vy = 0, heading = Math.PI, onGround = true;
const ctl = new Controls(renderer.domElement);
window.__yhCtl = ctl;
ctl.yaw = world.spawn.yaw ?? 0; ctl.pitch = 0.2; heading = ctl.yaw + Math.PI;
const VEH = _QPLAY.get('veh') !== '0'; let veh = null;   // a1-one-view: same default under review cameras
let urlSpawnPos = null;
{ const q = new URLSearchParams(location.search); if (q.get('d')) ctl.dist = +q.get('d'); if (q.get('p')) ctl.pitch = +q.get('p'); if (q.get('y')) ctl.yaw = +q.get('y'); if (q.get('t')) timeMode = q.get('t'); if (q.get('x')) { pos.x = +q.get('x'); pos.z = +q.get('z'); pos.y = groundAtW(pos.x, pos.z); urlSpawnPos = { x: pos.x, z: pos.z }; window.__snapCam = true; } }
// photo / review camera: ?cam=lx,ly,lz,tx,ty,tz,vfov in 钟楼-local metres (x ⟂ 盬街, z = south along 盬街, y up)
// module kit lookdev (user 12-05 13:21): ?sl=1&lookdev=veg|road|furn (or &shot=lookdev_<name>) = fixed camera of review shot
// lookdev_<name>_noon in tools/shots/shots.json. veg / road (detail-2): close-up on the 盐湖大道 east belt (M2 vegetation / M1 road).
// furn (module-m3): the 2026-08 drone still of the causeway re-solved on the section lines (h ≈ 45 m over the west wall, pitch −13.8°,
// VFOV 45.9°, rms 1.6 px), placed at st 1350 looking north: white wall, both belts, 宫灯 masts (M3 street furniture).
const LOOKDEV = { veg: '1080.2,-39.2,3064.9,1074.3,-37.9,3065.7,62', road: '1069.3,-39.5,3048.2,1067.6,-40.8,3054.5,55', furn: '1103.4,3.5,3356.3,1098.0,-20.4,3259.4,45.9',
  furnkit: '1098.0,-39.2,3310.3,1088.3,-38.6,3279.7,55',
  marks: '1085.0,-34.0,3138.9,1079.1,-41.0,3117.7,55' };   // marks (module-m3b M1 r1): 7 m over the northbound lanes at st 1134 looking north over the diamonds (st 1120) and arrows (st 1099)   // furnkit: eye level on the west walk (st 1304) looking along the opt-in M3 kit board (signs, guardrails, railings)
let shotCam = (() => { const sp = new URLSearchParams(location.search), q = sp.get('cam') || LOOKDEV[sp.get('lookdev') || (sp.get('shot') || '').replace(/^lookdev_/, '')];
  const lmCamName = sp.get('lmcam');
  if (lmCamName && window.__cityLandmarks?.getLmCam) { const c = window.__cityLandmarks.getLmCam(lmCamName); if (c) { document.body.classList.add('shot'); return c; } }
  if (SHOTQ === 'lookdev_bldg' && LDB.length) { const bc = sp.get('bcam'), c = (bc && KIT_LOOKDEV.near[bc]) || KIT_LOOKDEV.cam, g = heightAt(c[0], c[2]);   // module-m4 M4 lookdev camera (world metres); det-bldg-1 R0: &bcam=2|15|80 = 2 / 15 / 80 m from the LD1 slab facade
    document.body.classList.add('shot'); return { p: new THREE.Vector3(c[0], g + c[1], c[2]), t: new THREE.Vector3(c[3], g + c[4], c[5]), fov: c[6] }; }
  if (!q) return null;
  const v = q.split(',').map(Number), L = landmarks.find(l => l.kind === 'zhonglou'), c = Math.cos(L.rot), s = Math.sin(L.rot);
  const w = (x, y, z) => new THREE.Vector3(L.x + x * c + z * s, L.y + y, L.z - x * s + z * c);
  document.body.classList.add('shot'); return { p: w(v[0], v[1], v[2]), t: w(v[3], v[4], v[5]), fov: v[6] || 60 }; })();
if (shotCam) { const st = document.createElement('style'); st.textContent = 'body.shot #hud,body.shot #topbar,body.shot #panel,body.shot #tpmenu,body.shot #passdrawer,body.shot #toast,body.shot #photoexit,body.shot #help,body.shot #credit,body.shot #joy,body.shot #jump,body.shot #yhMini,body.shot #yhMap,body.shot #stradaHud,body.shot #stradaTouch{display:none!important}'; document.head.appendChild(st); }
window.__frames = 0;
// pass 2: probe-grid sky occlusion, baked once after the GLBs are in (?gi=0 off; ?gi=plaza → that grid only)
// r8: off by default on the salt-lake strip (?sl=1): the probe grids cover only 钟楼广场 / 盬街 in the city, yet the bake
// (3345 probes) reset the far LOD and ran behind the strip view — run g1: 803 draws/frame (main 450) while baking, 4 probes
// done after 209 s in SwiftShader. ?gi=1 still forces it.
const GI = new URLSearchParams(location.search).get('gi') ?? (isMobile || _WANT_SL ? '0' : '1');
window.__yhReady = false; let giDone = GI === '0', giBaker = null;   // r5: the bake no longer blocks; __yhReady = bake finished (or gi=0)
ctl.onKey = (k) => {
  if (k === 'e' || k === 'E') {
    if (bgrade?.isMounted?.()) { bgrade.toggleBoard(); return; }
    if (veh?.riding) { veh.key(k); return; }
    if (bgrade?.hasTarget?.()) { bgrade.toggleBoard(); return; }
  }
  if (bgrade?.isMounted?.() && (k === '1' || k === '2' || k === '3')) {
    bgrade.toggleBoard();
  }
  if ((k === 'c' || k === 'C') && stradaDrive && (stradaDrive.isActiveDriving() || bgrade?.isMounted?.())) {
    stradaDrive.cycleCamView();
    return;
  }
  if (VEH) { if (veh) { if (k === '1' || k === '2' || k === '3') veh.modeKey(k === '1' ? 'walk' : k === '2' ? 'ebike' : 'car'); else veh.key(k); } return; }
  if (k === '1') setMode('walk'); if (k === '2') setMode('ebike'); if (k === '3') setMode('car');
};
// map-1 (default on, ?map=0 off): heading-up minimap + full-screen map (src/map/, imported only when on; off = MAPUI stays null)
let MAPUI = null;
if (_WANT_MAP) import('./map/minimap.js').then(m => m.initMap({ base: BASE, atlas: _CITY_ATLAS, landmarks, isMobile,
  getPos: () => (shotCam ? shotCam.t : pos),   // shot cameras: centre on the look-at point (aerial cams sit 300+ m back)
  getBearing: () => (shotCam ? Math.atan2(shotCam.t.x - shotCam.p.x, shotCam.p.z - shotCam.t.z) : Math.PI - heading) }))
  .then(u => { MAPUI = u; u.onToggle = (on) => { if (on) ctl.keys.clear(); }; }).catch(e => console.warn('map init failed', e));

// ---------- weather / time ----------
const weather = new Weather(scene, isMobile, { groundAt: baseGroundAtW, roofAt });

// ux-launch: collapsible control drawer, 6-landmark teleport, and 1-click photo mode (P / Esc)
const SPOT_PLACES = [];
{
  const panelEl = document.getElementById('panel'), tpMenu = document.getElementById('tpmenu');
  const ctrlBtn = document.getElementById('ctrlbtn'), tpBtn = document.getElementById('tpbtn'), tourBtn = document.getElementById('tourbtn');
  const photoBtn = document.getElementById('photobtn'), photoExit = document.getElementById('photoexit');
  const photoGridBtn = document.getElementById('photogridbtn'), photoSaveBtn = document.getElementById('photosave');
  const toastEl = document.getElementById('toast');
  const PHOTO_FILTERS = {
    none: '',
    warm: 'sepia(0.18) saturate(1.18) contrast(1.06) brightness(1.02)',
    cool: 'saturate(0.92) contrast(1.08) hue-rotate(-8deg) brightness(1.03)',
    bw: 'grayscale(1) contrast(1.16)',
  };
  let activePhotoFilter = 'none';
  let toastTimer = null;
  const showToast = (title, desc) => {
    if (!toastEl) return;
    toastEl.innerHTML = '<b>' + title + '</b><br>' + desc;
    toastEl.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toastEl.classList.remove('show'), 3800);
  };
  const applyPhotoFilter = (fk) => {
    activePhotoFilter = Object.prototype.hasOwnProperty.call(PHOTO_FILTERS, fk) ? fk : 'none';
    if (renderer?.domElement) renderer.domElement.style.filter = PHOTO_FILTERS[activePhotoFilter];
    document.querySelectorAll('#photobar [data-pf]').forEach((b) => b.classList.toggle('on', b.dataset.pf === activePhotoFilter));
  };
  const togglePhoto = (force) => {
    const on = typeof force === 'boolean' ? force : !document.body.classList.contains('photo');
    document.body.classList.toggle('photo', on);
    if (on) {
      panelEl?.classList.remove('open'); tpMenu?.classList.remove('open');
      ctrlBtn?.classList.remove('on'); tpBtn?.classList.remove('on');
      applyPhotoFilter(activePhotoFilter);
    } else {
      document.body.classList.remove('photogrid');
      photoGridBtn?.classList.remove('on');
      if (renderer?.domElement) renderer.domElement.style.filter = '';
    }
    if (MAPUI?.el) MAPUI.el.style.display = on ? 'none' : '';
  };
  document.querySelectorAll('#photobar [data-pf]').forEach((b) => b.addEventListener('click', () => applyPhotoFilter(b.dataset.pf)));
  photoGridBtn?.addEventListener('click', () => {
    const on = document.body.classList.toggle('photogrid');
    photoGridBtn.classList.toggle('on', on);
  });
  photoSaveBtn?.addEventListener('click', () => {
    window.__yhCanvasData = null;
    window.__yhGrabCanvas = true;
    let tries = 0;
    const poll = () => {
      const dataUrl = window.__yhCanvasData;
      if (!dataUrl) {
        if (++tries < 40) setTimeout(poll, 80);
        return;
      }
      const img = new Image();
      img.onload = () => {
        const cv = document.createElement('canvas');
        cv.width = img.width; cv.height = img.height;
        const ctx = cv.getContext('2d');
        if (PHOTO_FILTERS[activePhotoFilter]) ctx.filter = PHOTO_FILTERS[activePhotoFilter];
        ctx.drawImage(img, 0, 0);
        const placeName = (document.getElementById('place')?.textContent || 'yanhu').replace(/[^\u4e00-\u9fa5a-zA-Z0-9_-]/g, '');
        const a = document.createElement('a');
        a.href = cv.toDataURL('image/png');
        a.download = `yanhu-world-${placeName}-${Date.now()}.png`;
        a.click();
        showToast('已保存照片', placeName);
      };
      img.src = dataUrl;
    };
    setTimeout(poll, 60);
  });
  const passBtn = document.getElementById('passbtn'), passDrawer = document.getElementById('passdrawer');
  let _passport = null;
  if (_QPLAY.get('passport') !== '0' && passBtn && passDrawer) {
    _passport = initPassport({
      buttonEl: passBtn,
      drawerEl: passDrawer,
      onTeleport: (spotId) => goSpot(spotId),
      showToast,
    });
    window.__yhPassportCheck = () => _passport?.checkPosition(pos.x, pos.z);
    passBtn.addEventListener('click', () => {
      const wasOpen = passDrawer.classList.contains('open');
      panelEl?.classList.remove('open'); ctrlBtn?.classList.remove('on');
      tpMenu?.classList.remove('open'); tpBtn?.classList.remove('on');
      if (wasOpen) _passport.close(); else _passport.open();
    });
    setTimeout(() => _passport?.checkPosition(pos.x, pos.z), 400);
  }
  ctrlBtn?.addEventListener('click', () => {
    const open = panelEl.classList.toggle('open'); ctrlBtn.classList.toggle('on', open);
    if (open) { tpMenu?.classList.remove('open'); tpBtn?.classList.remove('on'); _passport?.close(); }
  });
  tpBtn?.addEventListener('click', () => {
    const open = tpMenu.classList.toggle('open'); tpBtn.classList.toggle('on', open);
    if (open) { panelEl?.classList.remove('open'); ctrlBtn?.classList.remove('on'); _passport?.close(); }
  });
  photoBtn?.addEventListener('click', () => togglePhoto(true));
  photoExit?.addEventListener('click', () => togglePhoto(false));
  addEventListener('keydown', (e) => {
    if (e.target && /INPUT|TEXTAREA/.test(e.target.tagName)) return;
    if (e.key === 'p' || e.key === 'P') togglePhoto();
    else if (e.key === 'Escape' && document.body.classList.contains('photo')) togglePhoto(false);
  });
  const zlRef = landmarks.find(l => l.kind === 'zhonglou');
  const toWorld = (lx, lz) => {
    if (!zlRef) return [lx, lz];
    const c = Math.cos(zlRef.rot || 0), s = Math.sin(zlRef.rot || 0);
    return [zlRef.x + lx * c + lz * s, zlRef.z - lx * s + lz * c];
  };
  for (const sp of Object.values(SPOTS)) {
    if (sp.spawn) SPOT_PLACES.push({ name: sp.name, x: world.spawn.x, z: world.spawn.z });
    else if (sp.wx !== undefined) SPOT_PLACES.push({ name: sp.name, x: sp.wx, z: sp.wz });
    else if (sp.lx !== undefined) { const [wx, wz] = toWorld(sp.lx, sp.lz); SPOT_PLACES.push({ name: sp.name, x: wx, z: wz }); }
  }
  terrainOracle.registerSync('legacy_layers', () => {
    window.__syncGlbKitHeights?.();
    window.__syncOuterFurniture?.();
    window.__syncOuterCorridors?.();
    window.__syncCityAsm?.();
    window.__syncBGradeHeights?.();
  });
  let activeSpot = null;
  const resnapActivePlayer = () => {
    if (!activeSpot) {
      if (urlSpawnPos && Math.hypot(pos.x - urlSpawnPos.x, pos.z - urlSpawnPos.z) < 1.5) {
        const ny = terrainOracle.sampleGround(pos.x, pos.z) + 0.1;
        if (Math.abs(ny - pos.y) > 0.08 && Math.abs(ny - pos.y) < 200) {
          pos.y = ny;
          player.position.copy(pos);
          window.__snapCam = true;
        }
      }
      return;
    }
    const { id, wx, wz } = activeSpot;
    if (id === 'guandi' && window.__xz?.spawn && !activeSpot.snapped && Math.hypot(pos.x - wx, pos.z - wz) <= 12) {
      const gs = window.__xz.spawn;
      activeSpot.wx = gs.x; activeSpot.wz = gs.z; activeSpot.snapped = true;
      ctl.yaw = gs.yaw; heading = ctl.yaw + Math.PI;
      pos.set(gs.x, groundAtW(gs.x, gs.z) + 0.1, gs.z);
      player.position.copy(pos); window.__snapCam = true;
      return;
    }
    if (Math.hypot(pos.x - activeSpot.wx, pos.z - activeSpot.wz) < 1.5) {
      const ny = groundAtW(pos.x, pos.z) + 0.1;
      if (Math.abs(ny - pos.y) > 0.08 && Math.abs(ny - pos.y) < 200) {
        pos.y = ny;
        player.position.copy(pos);
        window.__snapCam = true;
      }
    }
  };
  terrainOracle.registerSync('active_player', resnapActivePlayer);
  const goSpot = (id) => {
    urlSpawnPos = null;
    const sp = SPOTS[id]; if (!sp) return;
    const hasSl = _WANT_SL;
    if (sp.needSl && !hasSl) {
      const u = new URL(location.href); u.searchParams.set('sl', '1'); u.searchParams.set('spot', id);
      showToast(sp.name, '正在加载盐湖与全城扩展区块，即将直达…');
      const ld = document.getElementById('loading');
      if (ld) {
        ld.style.display = 'flex';
        ld.style.opacity = '1';
        prog(0.18, '正在切换至 ' + sp.name + ' …');
      }
      setTimeout(() => { location.href = u.toString(); }, 180);
      return;
    }
    let wx, wz;
    if (sp.spawn) { wx = world.spawn.x; wz = world.spawn.z; ctl.yaw = world.spawn.yaw ?? 0; }
    else if (sp.wx !== undefined) { wx = sp.wx; wz = sp.wz; ctl.yaw = sp.yaw ?? 0; }
    else { [wx, wz] = toWorld(sp.lx, sp.lz); ctl.yaw = sp.yaw ?? 0; }
    if (id === 'guandi' && window.__xz?.spawn) {
      wx = window.__xz.spawn.x; wz = window.__xz.spawn.z; ctl.yaw = window.__xz.spawn.yaw;
    }
    activeSpot = { id, wx, wz, snapped: Boolean(id === 'guandi' && window.__xz?.spawn) };
    window.__cityLandmarks?.tick?.(id);
    pos.set(wx, groundAtW(wx, wz) + 0.1, wz); heading = ctl.yaw + Math.PI;
    player.position.copy(pos); window.__snapCam = true;
    if (_HERO_BLDGS?.ensureLoaded) {
      _HERO_BLDGS.ensureLoaded(wx, wz).then(() => terrainOracle.notifyRegionReady('hero:' + id));
    } else {
      _pendingHeroLoad = { x: wx, z: wz, id };
    }
    if (id === 'gulou') window.__yhEnsureGulou?.();
    if (id === 'shundi') window.__yhEnsureShundi?.();
    if (/^(zhonglou|gulou|guandi|temple|shundi)$/.test(id)) ambience?.triggerBell?.();
    if (id === 'guandi') {
      camera.position.set(wx, pos.y + 3, wz + 5);
      const xzP = window.__xzEnsure?.(true);
      if (xzP && typeof xzP.then === 'function') {
        xzP.then(() => terrainOracle.notifyRegionReady('xiezhou:ensure'));
      }
    }
    if (sp.needSl || id === 'temple' || wz >= SALTLAKE_LAZY_Z || wz < -6500) {
      ensureSaltlake().then(() => {
        if (id === 'shundi' || id === 'northstation' || id === 'airport' || id === 'college' || wz < -6500) {
          return ensureDistrict().then(() => {
            terrainOracle.notifyRegionReady('district:' + id);
            _forecourtPads?.syncHeights?.();
            if (id === 'shundi') window.__yhEnsureShundi?.();
          });
        }
      }).then(() => {
        if (id === 'shundi') window.__yhEnsureShundi?.();
        _forecourtPads?.syncHeights?.();
        if (activeSpot && activeSpot.id === id) {
          const ny = groundAtW(activeSpot.wx, activeSpot.wz) + 0.1;
          pos.y = ny;
          player.position.copy(pos);
          window.__snapCam = true;
        }
      });
    }
    terrainOracle.notifyRegionReady('spot:' + id);
    const pe = document.getElementById('place'); if (pe) pe.textContent = sp.name;
    tpMenu?.classList.remove('open'); tpBtn?.classList.remove('on');
    showToast(sp.name, sp.desc);
    setTimeout(() => {
      window.__syncGlbKitHeights?.();
      window.__syncOuterFurniture?.();
      window.__syncOuterCorridors?.();
      window.__syncCityAsm?.();
      _forecourtPads?.syncHeights?.();
      window.__cityLandmarks?.tick?.(id);
      terrainOracle.notifyRegionReady('spot_settle:' + id);
    }, 1200);
  };
  window.__yhGoto = (x, z, yaw = 0, pitch = 0.20, dist = 16) => {
    if (typeof x === 'string') return goSpot(x);
    if (z >= SALTLAKE_LAZY_Z) ensureSaltlake();
    activeSpot = null;
    pos.set(x, groundAtW(x, z) + 0.1, z);
    ctl.yaw = yaw;
    ctl.pitch = pitch;
    ctl.dist = dist;
    heading = yaw + Math.PI;
    player.position.copy(pos);
    window.__snapCam = true;
  };
  window.__yhSetShotCam = (px, py, pz, tx, ty, tz, fov = 55) => {
    if (pz >= SALTLAKE_LAZY_Z || py >= SALTLAKE_LAZY_Y) ensureSaltlake();
    shotCam = { p: new THREE.Vector3(px, py, pz), t: new THREE.Vector3(tx, ty, tz), fov };
    document.body.classList.add('shot');
  };
  tpMenu?.addEventListener('click', (e) => { const b = e.target.closest('button[data-tp]'); if (b) goSpot(b.dataset.tp); });
  const initSpot = new URLSearchParams(location.search).get('spot');
  if (initSpot && SPOTS[initSpot] && !shotCam) setTimeout(() => goSpot(initSpot), 300);
  window.__yhGoSpot = goSpot;
  const TOUR_ROUTE = ['zhonglou', 'gulou', 'hongqi', 'nanfeng', 'platform', 'rainbow', 'guandi', 'shundi'];
  let tourIdx = -1;
  const nextTourStop = () => {
    tourIdx = (tourIdx + 1) % TOUR_ROUTE.length;
    const id = TOUR_ROUTE[tourIdx];
    const sp = SPOTS[id];
    goSpot(id);
    if (sp) showToast(`精选导览 ${tourIdx + 1}/${TOUR_ROUTE.length} · ${sp.name}`, sp.desc);
    return id;
  };
  tourBtn?.addEventListener('click', nextTourStop);
  window.__yhNextTourStop = nextTourStop;
}
document.getElementById('panel').addEventListener('click', (e) => {
  const b = e.target.closest('button'); if (!b) return;
  if (b.dataset.m) { if (veh) veh.modeKey(b.dataset.m); else if (!VEH) setMode(b.dataset.m); }
  if (b.dataset.w) { weather.setMode(b.dataset.w); document.querySelectorAll('[data-w]').forEach(x => x.classList.toggle('on', x === b)); const wxEl = document.getElementById('wx'); if (wxEl) wxEl.textContent = weather.label(); }
  if (b.dataset.t) { timeMode = b.dataset.t; document.querySelectorAll('[data-t]').forEach(x => x.classList.toggle('on', x === b)); }
});
const initWxQ = new URLSearchParams(location.search).get('wx');
if (initWxQ && ['clear', 'rain', 'storm', 'snow', 'fog'].includes(initWxQ)) {
  weather.setMode(initWxQ);
  document.querySelectorAll('[data-w]').forEach(x => x.classList.toggle('on', x.dataset.w === initWxQ));
} else {
  weather.setMode('auto');
}
if (timeMode !== 'auto') {
  document.querySelectorAll('[data-t]').forEach(x => x.classList.toggle('on', x.dataset.t === timeMode));
}

// r5: the salt-lake strip's hero look is the summer 屿境 stills, but the fixed noon/dusk/night modes kept today's date —
// a December sun (≈31° at noon, N faces of 中条山 in shadow) under a summer scene. With ?sl=1 the fixed modes now use a
// mid-summer date (?date=MM-DD, ?date=now keeps today); dusk follows the summer sunset (19:40 北京, sun ≈3° up).
const SLQ = new URLSearchParams(location.search), SL_DATE = _WANT_SL && (SLQ.get('season') || 'summer') === 'summer' && SLQ.get('date') !== 'now'
  ? (SLQ.get('date') || '07-15').split('-').map(Number) : null;
let simEpoch = null;
function simDate() {
  // review cameras freeze the sim clock like the wind (wind.js FROZEN): a live sun creeps ~7e-5 rad per wall-clock second and CSM's texel snapping then shifts the shadow grid a whole texel between two frames of the same shot
  const d = beijingNow(FROZEN ? (simEpoch ??= Date.now()) : undefined);
  if (FROZEN) d.setUTCMilliseconds(0);
  if (SL_DATE && timeMode !== 'auto') { d.setUTCFullYear(2026, SL_DATE[0] - 1, SL_DATE[1]); if (timeMode === 'dusk') { d.setUTCHours(19, 40, 0); return d; } }
  if (timeMode === 'noon') d.setUTCHours(12, 30, 0); // 12:30 北京
  if (timeMode === 'dusk') d.setUTCHours(17, 20, 0); // 17:20 北京
  if (timeMode === 'night') d.setUTCHours(21, 30, 0); // 21:30 北京
  return d;
}

// r5 perf · contribution culling: a static mesh whose bounding sphere spans < ?cull= px (default 1.5) on screen is skipped
// for that camera. The platform view (盐湖 观景台, looking N at the city 3 km away) drew the whole city — clutter, decals,
// props, landmark parts — in the main pass, the GTAO prepass and again in the planar mirror (1275 draws/frame). The mirror
// (half-res, rippled) culls at 2× the threshold. Only meshes < 60 m radius that never move are candidates (the player,
// moving cars and big merged terrain/building chunks are left alone). ?cull=0 off.
{
  const CULLPX = +(new URLSearchParams(location.search).get('cull') ?? 1.5), list = [];
  if (CULLPX > 0) {
    scene.updateMatrixWorld(true);
    const skip = new Set(); player.traverse(o => skip.add(o));
    for (const nm of ['WildlifeRoot', 'AllWeatherJS precipitation', 'AllWeatherJS lightning']) { const r = scene.getObjectByName(nm); if (r) r.traverse(o => skip.add(o)); }
    scene.traverse(o => { if (!o.isMesh || skip.has(o) || o.frustumCulled === false || o.isSkinnedMesh) return;
      let v = o; while (v) { if (!v.visible) return; v = v.parent; }
      let sp; if (o.isInstancedMesh) { if (!o.boundingSphere) o.computeBoundingSphere(); sp = o.boundingSphere.clone(); }
      else { if (!o.geometry.boundingSphere) o.geometry.computeBoundingSphere(); sp = o.geometry.boundingSphere.clone(); }
      sp.applyMatrix4(o.matrixWorld); if (!(sp.radius < 60)) return; list.push([o, sp]); });
  }
  const cp = new THREE.Vector3(), sz = new THREE.Vector2();
  window.__yhCull = {
    n: list.length, hidden: 0,
    apply(cam, k = 1) { if (!list.length) return; cam.updateMatrixWorld(); cp.setFromMatrixPosition(cam.matrixWorld); renderer.getDrawingBufferSize(sz);
      const a = CULLPX * k * THREE.MathUtils.degToRad(cam.fov) / sz.y; let h = 0;
      for (const [o, sp] of list) { const d = cp.distanceTo(sp.center), vis = d <= sp.radius || sp.radius / d >= a; o.visible = vis; if (!vis) h++; }
      this.hidden = h; },
    reset() { for (const [o] of list) o.visible = true; },
  };
  console.log('cull: candidates', list.length);
  window.__yhCull.exclude = (set) => { for (let i = list.length - 1; i >= 0; i--) if (set.has(list[i][0])) { list[i][0].visible = true; list.splice(i, 1); } window.__yhCull.n = list.length; };
}

// r6 perf · far-city LOD (salt-lake strip only): seen from the strip (2–4 km south) the city — building chunks, 钟楼/plaza GLB
// parts (each its own material), roads, clutter, props — was ~200 objects in the main pass, again in the GTAO prepass and in
// the planar mirror. Every static opaque mesh outside the strip is copied (world space) into 800 m tiles with ONE vertex-colour
// material (colour = material colour × its texture's mean, measured once on a 8×8 canvas; compressed textures → ×0.75 【估】).
// A tile's proxy replaces its parts while the camera is > FARD m outside the tile. ?farcity=0 off, ?farcity=<m>.
const FARD = +(new URLSearchParams(location.search).get('farcity') ?? 1200);
let farLOD = null, nMerged = false, distRules = null, shProx = null;
window.__yhDiag = () => diag(scene, camera);
function buildFarLOD() {
  const slRoot = scene.getObjectByName('saltlake'), skip = new Set(); player.traverse(o => skip.add(o)); if (slRoot) slRoot.traverse(o => skip.add(o));
  const cityRoot = scene.getObjectByName('city'); if (cityRoot) cityRoot.traverse(o => skip.add(o));   // city-1 tiles carry their own LODs
  const shp = scene.getObjectByName('shproxy'); if (shp) shp.traverse(o => skip.add(o));   // city-5: depth-only shadow proxies (were copied in as white speckles)
  for (const name of ['Wave1_AAA_Hero_Buildings', 'bus-stops', 'amap_storefronts', 'gujie_street', 'S4HighrisesRoot', 'V10EstatesRoot', 'ViaductsRoot', 'MobilityNpcRoot', 'veh-parked-v2', 'WildlifeRoot', 'AllWeatherJS precipitation', 'AllWeatherJS lightning']) { const r = scene.getObjectByName(name); if (r) r.traverse(o => skip.add(o)); }
  window.__yhCull?.reset(); scene.updateMatrixWorld(true);
  const texMean = new Map(), cv = document.createElement('canvas'); cv.width = cv.height = 8; const g2 = cv.getContext('2d', { willReadFrequently: true });
  const meanOf = (t) => { if (!t) return null; if (texMean.has(t)) return texMean.get(t); let c = null;
    try { const im = t.image; if (im && (im.width || im.videoWidth) && !t.isCompressedTexture) { g2.clearRect(0, 0, 8, 8); g2.drawImage(im, 0, 0, 8, 8); const d = g2.getImageData(0, 0, 8, 8).data; let r = 0, g = 0, b = 0;
      for (let i = 0; i < 256; i += 4) { r += d[i]; g += d[i + 1]; b += d[i + 2]; } c = new THREE.Color().setRGB(r / 64 / 255, g / 64 / 255, b / 64 / 255, THREE.SRGBColorSpace); } } catch (e) { c = null; }
    texMean.set(t, c); return c; };
  const tiles = new Map(), T = 800, sp = new THREE.Sphere(), col = new THREE.Color(), skipR = {};
  const no = (k) => { skipR[k] = (skipR[k] || 0) + 1; };
  // r7: instanced meshes (21 city IMs: street trees, lamps, clutter, props) are flattened instance by instance into the tiles
  // too (instanceMatrix × geometry, instanceColor × material colour), capped at 400 k triangles per IM; an IM is hidden only
  // while every tile holding its instances shows its proxy (ims[], below).
  const ims = [], M4 = new THREE.Matrix4(), ic = new THREE.Color(), v3 = new THREE.Vector3();
  scene.traverse(o => { if (!o.isMesh || skip.has(o)) return; if (o.isSkinnedMesh) return no('skin'); if (o.frustumCulled === false && !o.isInstancedMesh) return no('nocull');
    let v = o; while (v) { if (!v.visible) return no('hidden'); if (v.isLOD) return no('lod'); v = v.parent; }
    const m = Array.isArray(o.material) ? null : o.material; if (!m || m.transparent || m.isShaderMaterial || !o.geometry.attributes.position) return no('mat');
    if (m.alphaTest > 0 || m.alphaMap || m.polygonOffset) return no('alpha');   // r7: cut-outs / decals would turn into opaque quads
    if (!o.geometry.boundingSphere) o.geometry.computeBoundingSphere(); sp.copy(o.geometry.boundingSphere).applyMatrix4(o.matrixWorld); if (sp.radius > 1200 || o.geometry.attributes.position.count > 3000000) return no('big');
    col.copy(m.color || col.set(1, 1, 1)); const tm = meanOf(m.map); if (tm) col.multiply(tm); else if (m.map) col.multiplyScalar(0.75);
    if (o.isInstancedMesh) {
      const per = (o.geometry.index ? o.geometry.index.count : o.geometry.attributes.position.count) / 3;
      if (per * o.count > 400000) return no('inst-big');
      const base = (o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone()), bg = new THREE.BufferGeometry();
      for (const k of ['position', 'normal']) { const at = base.attributes[k]; if (!at) continue; const n = at.count, arr = new Float32Array(n * 3);
        for (let i = 0; i < n; i++) { arr[i * 3] = at.getX(i); arr[i * 3 + 1] = at.getY(i); arr[i * 3 + 2] = at.getZ(i); } bg.setAttribute(k, new THREE.BufferAttribute(arr, 3)); }
      base.dispose(); if (!bg.attributes.normal) bg.computeVertexNormals();
      const entry = { o, groups: new Set(), keys: new Set() }; ims.push(entry);
      for (let i = 0; i < o.count; i++) { o.getMatrixAt(i, M4); M4.premultiply(o.matrixWorld); const g = bg.clone(); g.applyMatrix4(M4);
        const c = col.clone(); if (o.instanceColor) { o.getColorAt(i, ic); c.multiply(ic); }
        const n = g.attributes.position.count, vc = new Float32Array(n * 3); for (let j = 0; j < n; j++) { vc[j * 3] = c.r; vc[j * 3 + 1] = c.g; vc[j * 3 + 2] = c.b; }
        g.setAttribute('color', new THREE.BufferAttribute(vc, 3)); v3.setFromMatrixPosition(M4);
        const key = Math.floor(v3.x / T) + ',' + Math.floor(v3.z / T); const t = tiles.get(key) || tiles.set(key, { parts: [], geos: [], ims: new Set() }).get(key);
        (t.ims || (t.ims = new Set())).add(entry); t.geos.push(g); entry.keys.add(key); }
      bg.dispose(); return; }
    const g0 = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone(), g = new THREE.BufferGeometry();
    for (const k of ['position', 'normal', 'color']) { const at = g0.attributes[k]; if (!at) continue;   // meshopt GLBs: quantized / interleaved → float32
      const n = at.count, isz = k === 'color' ? 3 : at.itemSize, arr = new Float32Array(n * isz);
      for (let i = 0; i < n; i++) { arr[i * isz] = at.getX(i); if (isz > 1) arr[i * isz + 1] = at.getY(i); if (isz > 2) arr[i * isz + 2] = at.getZ(i); }
      g.setAttribute(k, new THREE.BufferAttribute(arr, isz)); }
    g0.dispose();
    g.applyMatrix4(o.matrixWorld); if (!g.attributes.normal) g.computeVertexNormals();
    const n = g.attributes.position.count, vc = new Float32Array(n * 3), oc = g.attributes.color && m.vertexColors ? g.attributes.color : null;
    for (let i = 0; i < n; i++) { vc[i * 3] = col.r * (oc ? oc.getX(i) : 1); vc[i * 3 + 1] = col.g * (oc ? oc.getY(i) : 1); vc[i * 3 + 2] = col.b * (oc ? oc.getZ(i) : 1); }
    g.setAttribute('color', new THREE.BufferAttribute(vc, 3));
    const key = Math.floor(sp.center.x / T) + ',' + Math.floor(sp.center.z / T); const t = tiles.get(key) || tiles.set(key, { parts: [], geos: [], ims: new Set() }).get(key); t.parts.push(o); t.geos.push(g); });
  // r7: tiles with < 3 parts used to be dropped (their meshes stayed in every pass) → fold them into 2.4 km tiles
  for (const [key, t] of [...tiles]) { if (t.parts.length + t.ims.size >= 3) continue; const [i, j] = key.split(',').map(Number), k2 = 'R' + Math.floor(i / 3) + ',' + Math.floor(j / 3);
    const r = tiles.get(k2) || tiles.set(k2, { parts: [], geos: [], ims: new Set() }).get(k2); r.parts.push(...t.parts); r.geos.push(...t.geos); t.ims.forEach(e => { r.ims.add(e); e.keys.delete(key); e.keys.add(k2); }); tiles.delete(key); }
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85 }), holder = new THREE.Group(); holder.name = 'farlod'; scene.add(holder);
  const groups = [];
  for (const t of tiles.values()) { if (t.parts.length + t.ims.size < 2) { t.geos.forEach(g => g.dispose()); t.ims.forEach(e => e.dead = true); continue; }
    let mg = null; try { mg = mergeGeometries(t.geos); } catch (e) { mg = null; } t.geos.forEach(g => g.dispose()); if (!mg) { t.ims.forEach(e => e.dead = true); continue; }
    mg.computeBoundingSphere(); const pm = new THREE.Mesh(mg, mat); pm.name = 'farlod'; pm.castShadow = false; pm.receiveShadow = true; pm.visible = false; holder.add(pm);
    const grp = { parts: t.parts, proxy: [pm], sph: mg.boundingSphere.clone(), on: false }; groups.push(grp); t.ims.forEach(e => e.groups.add(grp)); }
  const imsLive = ims.filter(e => !e.dead && e.groups.size);
  window.__yhRegister?.(holder);
  window.__yhCull?.exclude?.(new Set([...groups.flatMap(g => g.parts), ...imsLive.map(e => e.o)]));
  console.log('farlod tiles', groups.length, 'parts', groups.reduce((a, g) => a + g.parts.length, 0), 'ims', imsLive.length, 'skipped', JSON.stringify(skipR));
  return {
    update(cam) { const p = cam.getWorldPosition(new THREE.Vector3()); let ch = false;
      for (const g of groups) { const on = p.distanceTo(g.sph.center) - g.sph.radius > FARD; if (on === g.on) continue; g.on = on; ch = true;
        for (const o of g.parts) o.visible = !on; for (const o of g.proxy) o.visible = on; }
      if (ch) for (const e of imsLive) { let all = true; for (const g of e.groups) if (!g.on) { all = false; break; } e.o.visible = !all; } },
  };
}

// city-5 · walk / drive path test (?walktest=walk|car, run by tools/shots/shots.mjs once the city tiles for the shot camera
// are resident): the player physics below (same speed, radius, gravity, ground and wall push-out as the frame loop) is stepped
// at a fixed 50 ms for `dist` m along the shot camera's heading on the city tiles; every 10 m the collision ground is checked
// against the rendered surface (downward ray onto the city meshes). Then the player is left at the end with the chase camera.
const _surfRay = new THREE.Raycaster();
_surfRay.layers.enable(5);
_surfRay.layers.enable(6);
const _surfOrigin = new THREE.Vector3();
const _surfDown = new THREE.Vector3(0, -1, 0);
const _surfBox = new THREE.Box3();
const _surfIdxCache = new WeakMap();
const _surfIdxOn = new URLSearchParams(location.search).get('surfidx') !== '0';
let _surfMeshes = [];
let _surfMeshesAt = 0;
let _surfChildCount = -1;
const _surfCache = new Map();
const surfaceGroundAtW = (x, z) => {
  const now = performance.now();
  const key = Math.round(x * 2) + ',' + Math.round(z * 2);
  const hit = _surfCache.get(key);
  if (hit && now - hit.t < 1000) return hit.y;
  if (scene.children.length !== _surfChildCount || now - _surfMeshesAt > 5000) {
    _surfMeshesAt = now;
    _surfChildCount = scene.children.length;
    const list = [];
    scene.traverse(o => {
      if (!o.isMesh || o.isInstancedMesh || !o.visible) return;
      const nm = o.name || '';
      const ck = o.userData?.cityKind || o.material?.userData?.cityKind || '';
      if (nm === 'dist-roads' || o.userData?.isRoadSurface || ck === 'road' || ck === 'walk' || nm === 'city_road' || nm === 'city_walk') {
        const g = o.geometry;
        if (g && !g.boundingBox) g.computeBoundingBox();
        if (g?.boundingBox) { _surfBox.copy(g.boundingBox).applyMatrix4(o.matrixWorld); } else { _surfBox.setFromObject(o); }
        let idxObj = null;
        if (_surfIdxOn) {
          const cached = _surfIdxCache.get(g);
          if (cached && cached.mesh === o) idxObj = cached;
          else {
            idxObj = buildSurfaceTriIndex(o, 16);
            if (idxObj) _surfIdxCache.set(g, idxObj);
          }
        }
        list.push({ m: o, idx: idxObj, x0: _surfBox.min.x, x1: _surfBox.max.x, z0: _surfBox.min.z, z1: _surfBox.max.z });
      }
    });
    _surfMeshes = list;
  }
  let best = null;
  if (_surfMeshes.length) {
    if (_surfIdxOn) {
      for (let i = 0; i < _surfMeshes.length; i++) {
        const e = _surfMeshes[i];
        if (!e.m.visible || !e.m.parent || !e.idx) continue;
        const py = e.idx.sample(x, z, -80, 180);
        if (py !== null && (best === null || py > best)) best = py;
      }
    } else {
      _surfOrigin.set(x, 240, z);
      _surfRay.set(_surfOrigin, _surfDown);
      _surfRay.far = 420;
      for (let i = 0; i < _surfMeshes.length; i++) {
        const e = _surfMeshes[i];
        if (!e.m.visible || !e.m.parent) continue;
        if (x < e.x0 || x > e.x1 || z < e.z0 || z > e.z1) continue;
        const res = _surfRay.intersectObject(e.m, false);
        if (res.length) {
          const py = res[0].point.y;
          if (Number.isFinite(py) && py >= -80 && py <= 180) best = best === null ? py : Math.max(best, py);
        }
      }
    }
  }
  if (_surfCache.size > 2048) _surfCache.clear();
  _surfCache.set(key, { y: best, t: now });
  return best;
};
terrainOracle.registerSurfaceSampler(surfaceGroundAtW);
window.__yhSurfaceGroundAt = surfaceGroundAtW;
terrainOracle.notifyRegionReady('init');
window.__walkTest = (kind = 'walk', dist = 200) => {
  if (!shotCam) return { err: 'no shot camera' }; if (!MODES[kind]) kind = 'walk';
  const Mo = MODES[kind], dx = shotCam.t.x - shotCam.p.x, dz = shotCam.t.z - shotCam.p.z, L = Math.hypot(dx, dz) || 1, ux = dx / L, uz = dz / L;
  const P = new THREE.Vector3(shotCam.p.x, 0, shotCam.p.z), E = world.extent; P.y = groundAtW(P.x, P.z);
  let v = 0, steps = 0, push = 0, pushMax = 0, nullG = 0, air = 0, maxFloat = 0, minBelow = 0, along = 0; const dt = 0.05, sp = Mo.v, maxSteps = Math.ceil(dist / (sp * dt) * 1.6);
  const ray = new THREE.Raycaster(); ray.layers.enable(5); const cityRoot = CITY && CITY.root, samples = []; let nextS = 0; const dn = new THREE.Vector3(0, -1, 0);
  const t0 = performance.now();
  while (along < dist && steps < maxSteps) { steps++;
    P.x += ux * sp * dt; P.z += uz * sp * dt;
    const inN = P.x > E.x0 && P.x < E.x1 && P.z > E.z0 && P.z < E.z1, gC = CITY && !inN ? CITY.heightAt(P.x, P.z) : null; if (CITY && !inN && gC == null) nullG++;
    const g = gC ?? heightAt(P.x, P.z);
    v -= 9.8 * dt; P.y += v * dt; if (P.y <= g) { P.y = g; v = 0; } else air++;
    maxFloat = Math.max(maxFloat, P.y - g); minBelow = Math.min(minBelow, P.y - g);
    const bx = P.x, bz = P.z; pushOut(P, Mo.r, P.y); if (CITY && !inN) CITY.pushOut(P, Mo.r, P.y);
    const pd = Math.hypot(P.x - bx, P.z - bz); if (pd > 0.01) push++; pushMax = Math.max(pushMax, pd);
    along = (P.x - shotCam.p.x) * ux + (P.z - shotCam.p.z) * uz;
    if (along >= nextS && cityRoot) { nextS += 10; ray.set(new THREE.Vector3(P.x, P.y + 60, P.z), dn); ray.far = 200;
      const hits = ray.intersectObject(cityRoot, true).filter(h => h.object.visible && h.object.isMesh && !h.object.isInstancedMesh && h.object.name !== 'city-l2');
      const h = hits[0]; samples.push({ s: Math.round(along), x: +P.x.toFixed(1), z: +P.z.toFixed(1), feet: +P.y.toFixed(2), surf: h ? +h.point.y.toFixed(2) : null, kind: h ? (h.object.material?.userData?.cityKind || h.object.material?.name || h.object.name) : null, dh: h ? +(P.y - h.point.y).toFixed(2) : null }); } }
  const lat = Math.abs(-(P.x - shotCam.p.x) * uz + (P.z - shotCam.p.z) * ux), dhs = samples.filter(q => q.dh != null).map(q => Math.abs(q.dh));
  const res = { kind, dist, steps, along: +along.toFixed(1), lateral: +lat.toFixed(2), stuck: along < dist * 0.95, pushSteps: push, pushMax: +pushMax.toFixed(2), nullGround: nullG, airSteps: air,
    maxFloat: +maxFloat.toFixed(3), minBelow: +minBelow.toFixed(3), surfHits: dhs.length, surfDhMax: dhs.length ? +Math.max(...dhs).toFixed(2) : null, surfDhMean: dhs.length ? +(dhs.reduce((a, b) => a + b, 0) / dhs.length).toFixed(2) : null, ms: Math.round(performance.now() - t0), samples };
  // wall probe: from the end of the path walk 80 m to each side (⟂ the road); a building should stop the player (push-outs)
  res.side = [1, -1].map(sg => { const Q = P.clone(), vx = -uz * sg, vz = ux * sg; let pu = 0, tr = 0;
    for (let k = 0; k < Math.ceil(80 / (sp * dt)); k++) { Q.x += vx * sp * dt; Q.z += vz * sp * dt; const g = groundAtW(Q.x, Q.z); if (Q.y < g) Q.y = g; else Q.y = Math.max(g, Q.y - 9.8 * dt * dt);
      const bx = Q.x, bz = Q.z; pushOut(Q, Mo.r, Q.y); if (CITY) CITY.pushOut(Q, Mo.r, Q.y); if (Math.hypot(Q.x - bx, Q.z - bz) > 0.01) pu++; }
    tr = (Q.x - P.x) * vx + (Q.z - P.z) * vz; return { travelled: +tr.toFixed(1), pushSteps: pu, blocked: tr < 79 }; });
  // leave the player at the end of the path, chase camera behind it looking along the path
  setMode(kind); pos.copy(P); vy = 0; ctl.yaw = Math.atan2(-ux, -uz); heading = ctl.yaw + Math.PI; ctl.pitch = 0.25;
  shotCam = null; player.visible = true; window.__snapCam = true; window.__walkRes = res; console.log('walktest', JSON.stringify(res).slice(0, 280)); return res; };

// det-veh-1 I1: the vehicle module (dynamic import → its own chunk, never fetched with veh off). &vehmount=1 = start on bike 0, &vehshot=prompt = stand beside it
let mobilityNpc = null;
const _initInteractiveAgents = () => {
  if (VEH) import('./veh/interact.js').then(m => { veh = m.initVeh({ scene, pos, camera, player, avatar, riderBike: ebike, ground: groundAtW, setMode, getMode: () => mode, getHeading: () => heading, setHeading: (h) => { heading = h; }, ctl, isMobile });
    if (mobilityNpc?.hasBikeModel) veh.useRealisticKit?.(mobilityNpc);
    const q = new URLSearchParams(location.search); if (q.get('vehmount') === '1') veh.mountNow(0); else if (q.get('vehshot') === 'prompt') veh.standBy(0); }).catch(e => console.warn('veh init failed', e));
  if (_QPLAY.get('npc10b') !== '0') {
    import('./modules/mobility_npc.js').then(m => m.initMobilityNpc({
      scene, avatar, ebike, car, groundAt: groundAtW, lighting, camera, baseUrl: import.meta.env.BASE_URL,
    })).then(u => {
      mobilityNpc = u;
      if (veh && u?.hasBikeModel) veh.useRealisticKit?.(u);
      setMode(mode);
    }).catch(e => console.warn('mobility_npc init failed', e));
  }
};
if (!_progressiveBoot) { _initInteractiveAgents(); _initAmbience(); _initCoreTraffic(); _initUrbanLotInfill(); _initCoreStreetscape(); }
let stradaDrive = null;
let studio = null;
if (_WANT_STUDIO) {
  import('./modules/studio.js').then((m) => {
    studio = m.initStudio({
      scene,
      lighting,
      weather,
      base: import.meta.env.BASE_URL,
      isShot: _Q0.get('shot') === 'studio',
      setTimeMode: (t) => {
        timeMode = t;
        document.querySelectorAll('[data-t]').forEach(x => x.classList.toggle('on', x.dataset.t === t));
      },
    });
    shotCam = { p: studio.cam.p.clone(), t: studio.cam.t.clone(), fov: studio.cam.fov };
    if (_Q0.get('shot') === 'studio') document.body.classList.add('shot');
  }).catch((e) => console.warn('studio init failed', e));
}
const _initStrada = () => {
  if (_WANT_STRADA) {
    import('./modules/strada_drive.js').then((m) => {
      stradaDrive = m.initStradaDrive({
        pos,
        player,
        avatar,
        car,
        ebike,
        groundAt: groundAtW,
        baseGroundAt: baseGroundAtW,
        pushOut,
        CITY,
        world,
        camera,
        ctl,
        isMobile,
        getMode: () => mode,
        setMode: (m) => (veh ? veh.modeKey(m) : setMode(m)),
        getHeading: () => heading,
        setHeading: (h) => { heading = h; },
        getTiltCarrier: () => (veh?.customRider?.visible ? veh.customRider : null),
      });
    }).catch((e) => console.warn('strada_drive init failed', e));
  }
};
if (!_progressiveBoot) _initStrada();

// ---------- loop ----------
const timer = new THREE.Timer(); timer.connect(document);   // r183+: Timer replaces Clock (pass 2)
const sunDir = new THREE.Vector3();
let fpsAcc = 0, fpsN = 0, placeT = 0, clockT = 0;
if (_COLD_OPT) {
  prog(0.96, '校准环境光照');
  try {
    // Prime scene.environment BEFORE Frame 1 so USE_ENVMAP matches Frame 1 without offscreen compileAsync bloat.
    const _d0 = simDate();
    const _s0 = sunPosition(_d0, world.origin.lat, world.origin.lon);
    sunDir.set(Math.cos(_s0.alt) * Math.sin(_s0.az), Math.sin(_s0.alt), -Math.cos(_s0.alt) * Math.cos(_s0.az));
    const _wx0 = weather.state;
    lighting.update(sunDir, _s0.alt, _wx0, _wx0.vis || 15000, pos);
    for (let _ci = 0; _ci < 60 && window.__yhCalBusy; _ci++) await new Promise(r => setTimeout(r, 15));
  } catch (e) { console.warn('env prime skipped', e); }
}
document.getElementById('loading').style.opacity = 0;
setTimeout(() => document.getElementById('loading')?.remove(), 400);
prog(1, '');
if (_progressiveBoot) {
  const _runHydrate = () => {
    setTimeout(() => { _initInteractiveAgents(); _initStrada(); _initAmbience(); }, 60);
    setTimeout(() => { _initSlice1().catch(e => console.warn('hydrate s1', e)); }, 120);
    setTimeout(() => { _initSlice2().catch(e => console.warn('hydrate s2', e)); }, 320);
    setTimeout(() => { _initSlice3().catch(e => console.warn('hydrate s3', e)); }, 600);
    setTimeout(() => { _initSlice4().catch(e => console.warn('hydrate s4', e)); }, 1000);
  };
  if (typeof requestAnimationFrame === 'function') requestAnimationFrame(() => requestAnimationFrame(_runHydrate));
  else _runHydrate();
}

renderer.setAnimationLoop(() => {
  timer.update(); const dt = Math.min(timer.getDelta(), 0.05);
  if (veh) veh.pre(dt);   // det-veh-1: mount / dismount transition (input ignored while busy)
  const M = MODES[mode];
  // movement
  const mapOpen = !!(MAPUI && MAPUI.open);
  const { fwd, side, run, jump } = mapOpen ? { fwd: 0, side: 0, run: false, jump: false } : ctl.input();   // map-1: full map open = game input paused
  let speed = (run ? M.run : M.v) * (mode === 'walk' ? 1 : 1); if (veh && veh.riding) speed = Math.min(speed, veh.vMax);   // det-veh-1: 小蓝 25 km/h cap
  const bgradeMounted = !!(bgrade && bgrade.mounted);
  let driveFrameSpeed = null;
  if (stradaDrive && stradaDrive.isActiveDriving() && !(veh && veh.busy) && !bgradeMounted) {
    driveFrameSpeed = stradaDrive.step({ dt, input: { fwd, side, run, jump }, mapOpen, veh, bgrade, n0Bounds });
  } else {
    if ((fwd || side) && !(veh && veh.busy) && !bgradeMounted) {
      const ang = ctl.yaw + Math.atan2(-side, fwd);
      const want = ang + Math.PI;
      heading += Math.atan2(Math.sin(want - heading), Math.cos(want - heading)) * Math.min(1, dt * (mode === 'walk' ? 10 : 4));
      const mag = Math.min(1, Math.hypot(fwd, side));
      pos.x -= Math.sin(ang) * speed * mag * dt; pos.z -= Math.cos(ang) * speed * mag * dt;
      if (mode === 'walk') { const t = timer.getElapsed() * (run ? 11 : 7); legL.rotation.x = Math.sin(t) * 0.6 * mag; legR.rotation.x = -Math.sin(t) * 0.6 * mag; }
      else if (mode === 'ebike') { legL.rotation.x = legR.rotation.x = -0.35; }
    } else if (mode === 'walk') { legL.rotation.x *= 0.8; legR.rotation.x *= 0.8; }
    const E = world.extent, inN = (x, z) => x > n0Bounds.x0 && x < n0Bounds.x1 && z > n0Bounds.z0 && z < n0Bounds.z1;
    if (!bgradeMounted) {
      const ground = groundAtW(pos.x, pos.z, pos.y);
      if (jump && onGround && mode === 'walk') { vy = 4.5; onGround = false; }
      vy -= 9.8 * dt; pos.y += vy * dt;
      if (pos.y <= ground) { pos.y = ground; vy = 0; onGround = true; }
      pushOut(pos, M.r, pos.y); if (CITY && !inN(pos.x, pos.z)) CITY.pushOut(pos, M.r, pos.y);
      const EX = (window.__lmExtendBounds ? window.__lmExtendBounds() : null) || (CITY ? CITY.extent : E); pos.x = Math.min(Math.max(pos.x, EX.x0 + 5), EX.x1 - 5); pos.z = Math.min(Math.max(pos.z, EX.z0 + 5), EX.z1 - 5);
    }
  }
  if (bgrade) {
    bgrade.update(dt, mapOpen ? { fwd: 0, side: 0, run: false } : { fwd, side, run });
    if (bgrade.mounted) {
      heading = bgrade.mountedYaw();
      if (Math.abs(bgrade.mountedSpeed()) > 0.5 && !(stradaDrive && stradaDrive.getState?.().camView)) {
        ctl.yaw = bgrade.lerpAngle(ctl.yaw, heading, Math.min(1, dt * 2.5));
      }
    }
  }
  if (stradaDrive && (bgradeMounted || !stradaDrive.isActiveDriving())) {
    stradaDrive.step({ dt, input: { fwd, side, run, jump }, mapOpen, veh, bgrade, n0Bounds });
  }
  if (s3campus) s3campus.update(dt);
  if (s4highrises) s4highrises.update(dt, window.__yhNight || 0);
  if (v10estates) v10estates.update(dt, window.__yhNight || 0);
  if (_VIADUCTS) _VIADUCTS.update(camera, window.__yhNight || 0);
  if (coreTraffic) coreTraffic.update(dt, { pos, night: window.__yhNight || 0 });
  if (coreStreetscape) coreStreetscape.update(window.__yhNight || 0);
  if (ambience) ambience.update(dt, { x: pos.x, z: pos.z, y: pos.y, rain: weather.state?.rain || 0, storm: !!weather.state?.storm, night: window.__yhNight || 0, speed: driveFrameSpeed !== null ? Math.abs(driveFrameSpeed) : 0 });
  if (mobilityNpc) mobilityNpc.update(dt, { speed: driveFrameSpeed !== null ? driveFrameSpeed : (((fwd || side) && !(veh && veh.busy) && !bgradeMounted) ? speed : 0), run, mode, pos });
  player.position.copy(pos); player.rotation.y = heading;
  if (veh) veh.post(dt);

  // camera
  const stradaCamUsed = !shotCam && stradaDrive && stradaDrive.applyCamera(dt, cameraCollide);
  if (!stradaCamUsed) {
    const dist = ctl.dist * ((veh && veh.camMul()) || (bgrade && bgrade.camDistMul && bgrade.camDistMul()) || (mode === 'car' ? 2.2 : mode === 'ebike' ? 1.4 : 1));
    const tgt = new THREE.Vector3(pos.x, pos.y + (mode === 'car' ? 1.8 : 1.5), pos.z);
    const cp = new THREE.Vector3(Math.sin(ctl.yaw) * Math.cos(ctl.pitch), Math.sin(ctl.pitch), Math.cos(ctl.yaw) * Math.cos(ctl.pitch)).multiplyScalar(dist).add(tgt);
    cp.y = Math.max(cp.y, groundAtW(cp.x, cp.z) + 0.5);
    if (!shotCam) cameraCollide(tgt, cp);
    camera.position.lerp(cp, 1 - Math.pow(0.0001, dt)); if (window.__snapCam) { camera.position.copy(cp); window.__snapCam = false; } camera.lookAt(tgt);
  }
  if (shotCam) { camera.position.copy(shotCam.p); camera.fov = shotCam.fov; camera.updateProjectionMatrix(); camera.lookAt(shotCam.t); player.visible = false; }
  if (_deferSl && !_slPromise && shouldLoadSaltlakeForPos(camera.position, pos)) ensureSaltlake();

  // sun & sky
  const d = simDate();
  const s = sunPosition(d, world.origin.lat, world.origin.lon); // alt, az (rad)
  sunDir.set(Math.cos(s.alt) * Math.sin(s.az), Math.sin(s.alt), -Math.cos(s.alt) * Math.cos(s.az));
  const day = THREE.MathUtils.smoothstep(s.alt, -0.12, 0.12);
  const wx = weather.state;
  lighting.update(sunDir, s.alt, wx, wx.vis || 15000, pos);
  const lk = lighting.lampK || 1;
  window.__yhNight = (1 - day) * lk; wallMat.emissiveIntensity = (1 - day) * 0.9 * lk; zlMat.emissiveIntensity = (1 - day) * 0.9 * lk; if (stWallMat) stWallMat.emissiveIntensity = wallMat.emissiveIntensity;
  const vehNight = (!shotCam && mode !== 'walk') ? (1 - day) : 0;
  headLampMat.emissiveIntensity = vehNight * 5.0 * lk; tailLampMat.emissiveIntensity = vehNight * 3.5 * lk;
  playerBeam.intensity = vehNight * (mode === 'car' ? 95 : 55) * lk;
  props.update(day, lk, camera, dt);
  if (_parkVegProto) { _pvegTime += dt; _parkVegProto.update(_pvegTime, sunDir); }
  const lights = THREE.MathUtils.smoothstep(-s.alt, -0.05, 0.08); // on from ~3° above the horizon
  for (const l of landmarks) l.setNight && l.setNight(lights, lk);
  weather.update(dt, camera, pos);
  if (studio) studio.update(dt, window.__yhNight || 0);
  if (wildlife) wildlife.update(dt, camera, { night: window.__yhNight || 0 });

  // r5: progressive GI bake (gi.js createProbeBaker) — a few probes per frame after the first frames, page stays interactive
  if (!giDone && window.__yhCull) window.__yhCull.reset();             // the GI cube renders see the full scene
  if (!giDone && (window.__yhPending || 0) <= 0 && window.__frames > 2) {
    if (!giBaker) try { giBaker = createProbeBaker(renderer, scene, landmarks.find(l => l.kind === 'zhonglou'), lighting,
      { camera, only: GI === '1' ? null : GI.split(','), budgetMs: +(new URLSearchParams(location.search).get('gibudget') || 6), startAfterFrames: +(new URLSearchParams(location.search).get('giwait') ?? 30) }); window.__gi = giBaker; }
      catch (e) { console.warn('gi bake failed', e); giDone = true; }
    if (giBaker) { const st = giBaker.step(); window.__giState = { done: st.done, total: st.total, frames: st.frames, ms: Math.round(st.ms), shown: st.shown, phase: st.phase, compiled: !!st.compiled, at: Math.round(performance.now() / 100) / 10 };
      if (st.finished) giDone = true; }
  }
  if (giDone && !window.__yhReady) window.__yhReady = true;            // offline renders (tools/cine) wait for the finished bake
  if (!window.__yhInteractiveAt && window.__frames > 2) window.__yhInteractiveAt = performance.now() / 1000;
  // city-4: merge the north world's small static meshes per material / 160 m cell once everything is in (merge.js), before
  // the far-city LOD copies them; ?nmerge=0 off
  if (!nMerged && _WANT_SL && (window.__yhPending || 0) <= 0 && window.__frames > 1) { nMerged = true;
    const NM = +(new URLSearchParams(location.search).get('nmerge') ?? 160);
    const dynRoots = [scene.getObjectByName('Wave1_AAA_Hero_Buildings'), scene.getObjectByName('bus-stops'), scene.getObjectByName('amap_storefronts'), scene.getObjectByName('gujie_street'), scene.getObjectByName('BGradeInteractRoot'), scene.getObjectByName('S3CampusRoot'), scene.getObjectByName('S4HighrisesRoot'), scene.getObjectByName('V10EstatesRoot'), scene.getObjectByName('S5ModularRoot'), scene.getObjectByName('city-assembler-m4'), scene.getObjectByName('ViaductsRoot'), scene.getObjectByName('MobilityNpcRoot'), scene.getObjectByName('veh-parked-v2'), scene.getObjectByName('WildlifeRoot'), scene.getObjectByName('AllWeatherJS precipitation'), scene.getObjectByName('AllWeatherJS lightning')];
    if (NM > 0) { const r = mergeStatic(scene, { skipRoots: [scene.getObjectByName('saltlake'), scene.getObjectByName('city'), scene.getObjectByName('farlod'), player, ...dynRoots], cell: NM });
      window.__yhCull?.exclude?.(r.removed); }
    // city-5: depth-only shadow proxies per 200 m cell for the static casters (merge.js shadowProxies), before the distance
    // rules collect the small casters that are still casting; ?shp=0 off
    const SHP = +(new URLSearchParams(location.search).get('shp') ?? 200);
    if (SHP > 0) shProx = shadowProxies(scene, camera, { skipRoots: [scene.getObjectByName('city'), scene.getObjectByName('farlod'), player, ...dynRoots], cell: SHP });
    distRules = distanceRules(scene, camera); gtaoDistance(lighting.gtao, camera); }
  if (distRules) distRules.update();
  if (shProx) shProx.update();
  if (!farLOD && FARD > 0 && _WANT_SL && (window.__yhPending || 0) <= 0 && window.__frames > 1) farLOD = buildFarLOD();
  if (farLOD && giDone) farLOD.update(camera);                       // (the GI bake's cube renders keep the full-detail parts)
  window.__yhCull && window.__yhCull.apply(camera);
  if (_gujieSweep) { _gujieSweep(); _gujieStreet.update(window.__yhNight || 0, camera.position); }
  renderer.info.reset(); window.__yhPass = [];
  lighting.render(); window.__frames++;
  if (!window.__yhFirstFrameAt) window.__yhFirstFrameAt = performance.now() / 1000;
  // offline capture: hand the just-drawn frame to the tool as a PNG (the compositor screenshot
  // times out on the heavy views). Opt-in flag, one property check per frame.
  if (window.__yhGrabCanvas) { window.__yhCanvasData = renderer.domElement.toDataURL('image/png'); window.__yhGrabCanvas = false; }
  { const agg = {}; for (const [k, n] of window.__yhPass) agg[k] = (agg[k] || 0) + n;
    window.__yhDraw = { calls: renderer.info.render.calls, tris: renderer.info.render.triangles, passes: agg, culled: window.__yhCull?.hidden, cullN: window.__yhCull?.n, programs: renderer.info.programs?.length, geometries: renderer.info.memory.geometries }; }

  // HUD
  fpsAcc += dt; fpsN++;
  if (fpsAcc > 0.5) { document.getElementById('fps').textContent = Math.round(fpsN / fpsAcc) + ' fps'; fpsAcc = 0; fpsN = 0; }
  placeT -= dt; if (placeT < 0) { placeT = 0.7; document.getElementById('place').textContent = nearPlace(pos) || nearestRoad(pos.x, pos.z) || '运城 · 盐湖区'; window.__yhPassportCheck?.(); }
  clockT -= dt; if (clockT < 0) { clockT = 1; const h = d.getUTCHours(), mi = d.getUTCMinutes();
    document.getElementById('clock').textContent = '北京 ' + String(h).padStart(2, '0') + ':' + String(mi).padStart(2, '0');
    document.getElementById('wx').textContent = weather.label(); }
  if (MAPUI) MAPUI.frame();   // map-1 (?map=1): minimap / full map redraw (cached tiles + arrow)
  if (_STOREFRONTS) _STOREFRONTS.update(pos.x, pos.z);
  if (_BUSSTOP) _BUSSTOP.update(pos.x, pos.z, window.__yhNight || 0);
  if (_HERO_BLDGS) _HERO_BLDGS.update(pos.x, pos.z, window.__yhNight || 0);
  if (_forecourtPads?.update) _forecourtPads.update(window.__yhNight || 0);
});

function nearPlace(p) {
  for (const l of landmarks) if (Math.hypot(p.x - l.x, p.z - l.z) < 40) return l.name;
  for (const s of SPOT_PLACES) if (Math.hypot(p.x - s.x, p.z - s.z) < 120) return s.name;
  return '';
}
