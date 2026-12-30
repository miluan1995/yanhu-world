// Wave 1–8 AAA Hero Buildings & Urban Kit Loader (yanhu-world)
// Performance architecture:
//   - Wave 6 & Wave 8 (260 small facade/street kit props): GPU-instanced (THREE.InstancedMesh),
//     zero castShadow, single LOD0 fetch (skips LOD1), auto-hidden when camera leaves N0 core.
//   - Wave 1–5 & Wave 7 (143 hero buildings & landmarks): 3-level THREE.LOD
//       0 .. lodDist (default 110m): LOD0 (castShadow=true)
//       lodDist .. cullDist (520m, landmarks 950m): LOD1 (castShadow=false)
//       >= cullDist: empty Object3D (0 draw calls)
//   - Non-blocking 2-stage background load: Core (W7 + W1-3 + W6/8) first, Outer (W4-5) second.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { registerClearZones, clearGenericBoxes } from '../core/spot_registry.js';
import { addLampPool, updateLampPoolY } from './lightpool.js';
import { mergeGroupByMaterial } from '../core/mesh_batch.js';
import { loadGLBCached } from '../core/json_cache.js';

const KIT_PREFIXES = ['W6_', 'W8_'];
const SKIP_KIT_ARCHES = new Set(['W6_01', 'W6_03', 'W6_04']);
const isKitPlacement = (p) => KIT_PREFIXES.some((k) => (p.arch || '').startsWith(k));
const isLandmarkPlacement = (p) => /^(W7_|LM10A_)/.test(p.arch || '');

export const OUTER_HERO_BBOX = {
  'wave2/W2_03_civic_school_hospital_hero.glb': [27.1, 16.0],
  'wave3/W3_01_mall_plaza_4f_hero.glb': [34.1, 26.5],
  'wave4/W4_01_jinnan_courtyard_hero.glb': [14.2, 12.8],
  'wave4/W4_02_civic_hospital_6f_hero.glb': [28.5, 21.1],
  'wave4/W4_03_gas_ev_station_hero.glb': [24.0, 16.1],
  'wave4/W4_04_park_octagon_pavilion_hero.glb': [11.3, 11.3],
  'wave5/W5_01_newres_gate_house_hero.glb': [26.0, 8.1],
  'wave5/W5_02_highway_toll_gate_hero.glb': [25.0, 15.1],
  'wave5/W5_03_agri_greenhouse_hero.glb': [19.8, 10.6],
  'wave5/W5_04_construction_site_kit_hero.glb': [20.6, 16.4],
  'wave7/W7_03_sp_saltlake_deck_hero.glb': [8.2, 12.8],
  'wave7/W7_04_sp_guandimiao_hero.glb': [13.8, 8.2],
};

export function filterKitPlacements(placements, { includeLegacyW6 = false, hiddenBldgIds = null } = {}) {
  const list = Array.isArray(placements) ? placements : [];
  const hasHidden = hiddenBldgIds instanceof Set && hiddenBldgIds.size > 0;
  return list.filter((p) => {
    if (!includeLegacyW6 && SKIP_KIT_ARCHES.has(p?.arch || '')) return false;
    if (hasHidden && isKitPlacement(p) && p?.bldg_id && hiddenBldgIds.has(p.bldg_id)) return false;
    return true;
  });
}

export function partitionHeroPlacements(placements, {
  focus = { x: 0, z: 0 },
  coreRadius = 1100,
  coldOpt = true,
  includeLegacyW6 = false,
  hiddenBldgIds = null,
} = {}) {
  const kitList = [];
  const coreHeroList = [];
  const outerHeroList = [];
  const fx = Number.isFinite(focus?.x) ? focus.x : 0;
  const fz = Number.isFinite(focus?.z) ? focus.z : 0;
  for (const p of filterKitPlacements(placements, { includeLegacyW6, hiddenBldgIds })) {
    if (isKitPlacement(p)) {
      kitList.push(p);
    } else if (coldOpt) {
      const d = Math.hypot((p.x || 0) - fx, (p.z || 0) - fz);
      if (d <= coreRadius) coreHeroList.push(p);
      else outerHeroList.push(p);
    } else if ((p.arch || '').startsWith('LM10A_')) {
      if (Math.abs(p.x) < 1600 && Math.abs(p.z) < 1600) coreHeroList.push(p);
      else outerHeroList.push(p);
    } else if (isLandmarkPlacement(p) || /^(W1|W2|W3)_/.test(p.arch || '')) {
      coreHeroList.push(p);
    } else {
      outerHeroList.push(p);
    }
  }
  return { kitList, coreHeroList, outerHeroList };
}

export const HERO_NIGHT_SLOTS = {
  W7_01_CHISHENMIAO: { spot: 'temple', kind: 'temple', title: '池神庙大殿' },
  W4_04_01: { spot: 'peoplespark', kind: 'pavilion', title: '人民公园八角凉亭' },
  W4_02_01: { spot: 'hospital', kind: 'hospital', title: '运城市中心医院(东院)' },
  W4_BUS_01: { spot: 'busterminal', kind: 'busterminal', title: '运城中心汽车站候车大楼' },
  W4_EDU_01: { spot: 'college', kind: 'college_main', title: '运城学院主教学楼' },
  W4_EDU_02: { spot: 'college', kind: 'college_wing', title: '运城学院图书馆' },
  W4_EDU_03: { spot: 'college', kind: 'college_wing', title: '运城学院实验楼' },
};

const HERO_NIGHT_WINDOW_FILES = new Set([
  'wave4/W4_02_civic_hospital_6f_hero.glb',
  'wave4/W4_02_civic_hospital_6f_lod1.glb',
  'wave3/W3_01_mall_plaza_4f_hero.glb',
  'wave3/W3_01_mall_plaza_4f_lod1.glb',
  'wave2/W2_03_civic_school_hospital_hero.glb',
  'wave2/W2_03_civic_school_hospital_lod1.glb',
]);

export function attachHeroNightWindowShader(mat, uHeroNight) {
  if (!mat || mat.userData?.heroNightHooked) return false;
  mat.userData.heroNightHooked = true;
  mat.userData.hookKey = 'hero-night-win-v1';
  mat.customProgramCacheKey = () => 'hero-night-win-v1';
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uHeroNight = uHeroNight;
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vHNWP;\nvarying vec3 vHNWN;')
      .replace(
        '#include <worldpos_vertex>',
        `#include <worldpos_vertex>
vHNWP = (modelMatrix * vec4(transformed, 1.0)).xyz;
vHNWN = normalize(mat3(modelMatrix) * objectNormal);`
      );
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float uHeroNight;\nvarying vec3 vHNWP;\nvarying vec3 vHNWN;')
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
if (uHeroNight > 0.005) {
  float hnLuma = dot(diffuseColor.rgb, vec3(0.2126, 0.7152, 0.0722));
  float hnDarkGlass = 1.0 - smoothstep(0.15, 0.34, hnLuma);
  float hnRough = 1.0 - smoothstep(0.18, 0.40, roughnessFactor);
  float hnVert = 1.0 - step(0.55, abs(vHNWN.y));
  vec2 hnLocal = vec2((vHNWP.x + vHNWP.z) / 3.4, vHNWP.y / 3.2);
  vec2 hnCell = floor(hnLocal);
  vec2 hnFrac = fract(hnLocal);
  float hnMull = smoothstep(0.06, 0.14, hnFrac.x) * (1.0 - smoothstep(0.86, 0.94, hnFrac.x))
               * smoothstep(0.08, 0.18, hnFrac.y) * (1.0 - smoothstep(0.82, 0.92, hnFrac.y));
  float hnH = fract(sin(dot(hnCell, vec2(127.1, 311.7))) * 43758.5453);
  float hnLit = step(0.56, hnH);
  float hnLobby = (1.0 - smoothstep(0.0, 5.5, max(vHNWP.y, 0.0))) * 0.14;
  vec3 hnCol = mix(vec3(1.0, 0.78, 0.46), vec3(0.94, 0.91, 0.78), fract(hnH * 17.3));
  totalEmissiveRadiance += hnCol * (hnDarkGlass * hnRough * hnVert * hnMull * max(hnLit, hnLobby) * pow(uHeroNight, 0.65) * 0.26);
}`
      );
  };
  mat.needsUpdate = true;
  return true;
}

const _heroSignTexCache = new Map();
function makeHeroSignTex(title, { bg = '#133e75', border = '#e8f0fa', fg = '#ffffff' } = {}) {
  if (typeof document === 'undefined') return null;
  const key = `${bg}|${border}|${fg}|${title}`;
  if (_heroSignTexCache.has(key)) return _heroSignTexCache.get(key);
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 128;
  const ctx = c.getContext('2d');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, c.width, c.height);
  ctx.strokeStyle = border;
  ctx.lineWidth = 6;
  ctx.strokeRect(8, 8, c.width - 16, c.height - 16);
  ctx.fillStyle = fg;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = 'bold 46px "Microsoft YaHei", "SimHei", sans-serif';
  ctx.fillText(title, c.width * 0.5, c.height * 0.52, c.width - 44);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  _heroSignTexCache.set(key, tex);
  return tex;
}

const _lobbyGlassTexCache = new Map();
function makeLobbyGlassTex(cols = 6) {
  if (typeof document === 'undefined') return null;
  const key = `lobby:${cols}`;
  if (_lobbyGlassTexCache.has(key)) return _lobbyGlassTexCache.get(key);
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 128;
  const ctx = c.getContext('2d');
  // Subtle dark tinted glass base with warm interior depth gradient
  ctx.fillStyle = '#182430';
  ctx.fillRect(0, 0, 256, 128);
  const paneW = 256 / cols;
  for (let i = 0; i < cols; i++) {
    const x0 = i * paneW;
    const tone = i % 3 === 0 ? 0.88 : i % 3 === 1 ? 0.62 : 0.78;
    const grad = ctx.createLinearGradient(0, 6, 0, 122);
    grad.addColorStop(0, `rgba(110, 86, 56, ${0.42 * tone})`);
    grad.addColorStop(0.28, `rgba(248, 206, 138, ${0.86 * tone})`);
    grad.addColorStop(0.68, `rgba(220, 168, 98, ${0.68 * tone})`);
    grad.addColorStop(1, `rgba(92, 70, 48, ${0.45 * tone})`);
    ctx.fillStyle = grad;
    ctx.fillRect(x0 + 3, 6, paneW - 6, 116);
    // Soft interior vertical depth pillars inside each bay
    ctx.fillStyle = 'rgba(28, 32, 38, 0.24)';
    ctx.fillRect(x0 + paneW * 0.24, 24, paneW * 0.14, 96);
    ctx.fillStyle = 'rgba(255, 240, 200, 0.22)';
    ctx.fillRect(x0 + paneW * 0.56, 20, paneW * 0.18, 24);
  }
  // Dark aluminum mullions & horizontal transom
  ctx.fillStyle = '#1d242c';
  ctx.fillRect(0, 0, 256, 7);
  ctx.fillRect(0, 120, 256, 8);
  ctx.fillRect(0, 40, 256, 5);
  for (let i = 0; i <= cols; i++) {
    ctx.fillRect(Math.round(i * paneW) - 3, 0, 6, 128);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  _lobbyGlassTexCache.set(key, tex);
  return tex;
}

function buildHeroNightFixture(spec, p, gy, emissiveEntries, lightEntries, poolHandles = null) {
  const grp = new THREE.Group();
  grp.name = `HeroNight_${p.slot_id}`;

  const addEmissive = (mat, colorHex, maxI) => {
    emissiveEntries.push({ mat, color: new THREE.Color(colorHex), maxI });
    return mat;
  };
  const addPoint = (x, y, z, colorHex, maxI, distance, decay = 1.4) => {
    if (typeof location !== 'undefined' && new URLSearchParams(location.search).get('coldopt') !== '0') {
      addPoolLocal(x, z, { h: Math.min(9.5, Math.max(4.5, (distance || 24) * 0.25)), k: 1.45, warm: true });
      return null;
    }
    const l = new THREE.PointLight(colorHex, 0, distance, decay);
    l.position.set(x, y, z);
    l.visible = false;
    grp.add(l);
    lightEntries.push({ light: l, maxI, wx: p.x, wz: p.z });
    return l;
  };
  const addPoolLocal = (lx, lz, { h = 7.5, k = 1.15, warm = true } = {}) => {
    const c = Math.cos(p.rot || 0);
    const s = Math.sin(p.rot || 0);
    const sx = p.sx || 1;
    const sz = p.sz || 1;
    const ox = lx * sx;
    const oz = lz * sz;
    const wx = p.x + ox * c + oz * s;
    const wz = p.z - ox * s + oz * c;
    const ph = addLampPool(wx, gy, wz, p.rot || 0, { reach: 0, h, k, warm });
    if (poolHandles && ph) poolHandles.push(ph);
  };

  if (spec.kind === 'temple') {
    const lanternMat = addEmissive(
      new THREE.MeshStandardMaterial({ color: 0xe62d16, emissive: 0xff5a18, emissiveIntensity: 0, roughness: 0.45 }),
      0xff5a18,
      2.6
    );
    const capMat = new THREE.MeshStandardMaterial({ color: 0x3a2414, roughness: 0.6, metalness: 0.4 });
    const stoneMat = new THREE.MeshStandardMaterial({ color: 0x9b9286, roughness: 0.85 });
    const lanternGeo = new THREE.SphereGeometry(0.28, 10, 8);
    lanternGeo.scale(1.0, 1.25, 1.0);
    const capGeo = new THREE.CylinderGeometry(0.14, 0.14, 0.08, 8);
    const placeLantern = (x, y, z) => {
      const m = new THREE.Mesh(lanternGeo, lanternMat);
      m.position.set(x, y, z);
      grp.add(m);
      const t = new THREE.Mesh(capGeo, capMat);
      t.position.set(x, y + 0.34, z);
      grp.add(t);
    };
    for (const x of [-5.4, -3.2, -1.1, 1.1, 3.2, 5.4]) placeLantern(x, 4.35, 6.22);
    placeLantern(-7.45, 4.35, 2.2);
    placeLantern(7.45, 4.35, 2.2);

    const postGeo = new THREE.BoxGeometry(0.42, 1.2, 0.42);
    const bulbGeo = new THREE.BoxGeometry(0.34, 0.42, 0.34);
    const bollardGlow = addEmissive(
      new THREE.MeshStandardMaterial({ color: 0xffd796, emissive: 0xffb858, emissiveIntensity: 0, roughness: 0.3 }),
      0xffb858,
      1.75
    );
    for (const [bx, bz] of [[-4.2, 8.6], [4.2, 8.6], [-7.4, 9.6], [7.4, 9.6]]) {
      const post = new THREE.Mesh(postGeo, stoneMat);
      post.position.set(bx, 0.6, bz);
      grp.add(post);
      const bulb = new THREE.Mesh(bulbGeo, bollardGlow);
      bulb.position.set(bx, 1.4, bz);
      grp.add(bulb);
      const cap = new THREE.Mesh(capGeo, capMat);
      cap.scale.set(2.4, 1.2, 2.4);
      cap.position.set(bx, 1.66, bz);
      grp.add(cap);
    }
    const templeTex = makeHeroSignTex('池神庙', { bg: '#6d1a14', border: '#e2ba5a', fg: '#fff0bd' });
    const templeSignMat = addEmissive(
      new THREE.MeshStandardMaterial({
        color: templeTex ? 0xffffff : 0x6d1a14,
        map: templeTex || undefined,
        emissiveMap: templeTex || undefined,
        emissive: 0xffe0a8,
        emissiveIntensity: 0,
        roughness: 0.36,
        metalness: 0.14,
      }),
      0xffe0a8,
      0.72
    );
    const templeSign = new THREE.Mesh(new THREE.BoxGeometry(3.6, 1.08, 0.16), templeSignMat);
    templeSign.position.set(0, 4.88, 6.26);
    grp.add(templeSign);
    addPoint(-4.6, 2.4, 8.2, 0xffc670, 105, 48, 1.4);
    addPoint(4.6, 2.4, 8.2, 0xffc670, 105, 48, 1.4);
    for (const [px, pz] of [[-5.0, 8.4], [0, 8.4], [5.0, 8.4], [-6.5, 13.5], [0, 13.5], [6.5, 13.5]]) {
      addPoolLocal(px, pz, { h: 7.0, k: 0.75, warm: true });
    }
  } else if (spec.kind === 'pavilion') {
    const lanternMat = addEmissive(
      new THREE.MeshStandardMaterial({ color: 0xee6020, emissive: 0xff8028, emissiveIntensity: 0, roughness: 0.4 }),
      0xff8028,
      2.5
    );
    const capMat = new THREE.MeshStandardMaterial({ color: 0x3b2416, roughness: 0.65, metalness: 0.35 });
    const lGeo = new THREE.SphereGeometry(0.24, 10, 8);
    lGeo.scale(1.0, 1.28, 1.0);
    const cGeo = new THREE.CylinderGeometry(0.12, 0.12, 0.08, 8);
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
      const lx = Math.cos(a) * 4.25;
      const lz = Math.sin(a) * 4.25;
      const m = new THREE.Mesh(lGeo, lanternMat);
      m.position.set(lx, 3.65, lz);
      grp.add(m);
      const c = new THREE.Mesh(cGeo, capMat);
      c.position.set(lx, 3.96, lz);
      grp.add(c);
    }
    addPoint(0, 3.8, 0, 0xffc878, 135, 36, 1.4);
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2;
      addPoolLocal(Math.cos(a) * 6.8, Math.sin(a) * 6.8, { h: 6.5, k: 0.75, warm: true });
    }
  } else if (spec.kind === 'hospital') {
    const stripMat = addEmissive(
      new THREE.MeshStandardMaterial({ color: 0xfff5e8, emissive: 0xffe8c8, emissiveIntensity: 0, roughness: 0.3 }),
      0xffe8c8,
      0.95
    );
    const strip = new THREE.Mesh(new THREE.BoxGeometry(11.6, 0.24, 0.28), stripMat);
    strip.position.set(0, 4.15, 10.95);
    grp.add(strip);

    const crossMat = addEmissive(
      new THREE.MeshStandardMaterial({ color: 0xff3b30, emissive: 0xff2d20, emissiveIntensity: 0, roughness: 0.25 }),
      0xff2d20,
      1.65
    );
    const vBar = new THREE.Mesh(new THREE.BoxGeometry(0.58, 1.9, 0.22), crossMat);
    vBar.position.set(0, 6.2, 10.92);
    const hBar = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.58, 0.22), crossMat);
    hBar.position.set(0, 6.2, 10.92);
    grp.add(vBar, hBar);

    const hospLobbyTex = makeLobbyGlassTex(4);
    const lobbyMat = addEmissive(
      new THREE.MeshStandardMaterial({
        color: hospLobbyTex ? 0xffffff : 0x223240,
        map: hospLobbyTex || undefined,
        emissiveMap: hospLobbyTex || undefined,
        emissive: 0xffd89e,
        emissiveIntensity: 0,
        roughness: 0.22,
        metalness: 0.30,
      }),
      0xffd89e,
      0.34
    );
    for (const sx of [-7.5, 7.5]) {
      const band = new THREE.Mesh(new THREE.BoxGeometry(5.6, 2.2, 0.14), lobbyMat);
      band.position.set(sx, 2.1, 10.68);
      grp.add(band);
    }

    const hospTex = makeHeroSignTex('运城市中心医院', { bg: '#0f4c75', border: '#e6f1fa', fg: '#ffffff' });
    const hospSignMat = addEmissive(
      new THREE.MeshStandardMaterial({
        color: hospTex ? 0xffffff : 0x0f4c75,
        map: hospTex || undefined,
        emissiveMap: hospTex || undefined,
        emissive: 0xffe4be,
        emissiveIntensity: 0,
        roughness: 0.35,
        metalness: 0.1,
      }),
      0xffe4be,
      0.72
    );
    const hospSign = new THREE.Mesh(new THREE.BoxGeometry(7.8, 1.12, 0.18), hospSignMat);
    hospSign.position.set(0, 4.92, 10.98);
    grp.add(hospSign);

    addPoint(-7.2, 3.6, 13.8, 0xffe6c8, 62, 52, 1.4);
    addPoint(7.2, 3.6, 13.8, 0xffe6c8, 62, 52, 1.4);
    for (const [px, pz, warm] of [[-9.5, 13.8, false], [0, 14.5, false], [9.5, 13.8, false], [0, 21.0, true]]) {
      addPoolLocal(px, pz, { h: 8.5, k: 0.55, warm });
    }
  } else if (spec.kind === 'busterminal') {
    const stripMat = addEmissive(
      new THREE.MeshStandardMaterial({ color: 0xfff0d2, emissive: 0xffdca0, emissiveIntensity: 0, roughness: 0.3 }),
      0xffdca0,
      0.95
    );
    const mainStrip = new THREE.Mesh(new THREE.BoxGeometry(22.0, 0.26, 0.32), stripMat);
    mainStrip.position.set(0, 4.45, 13.55);
    grp.add(mainStrip);

    const pillarGlow = addEmissive(
      new THREE.MeshStandardMaterial({ color: 0x9aa3ad, emissive: 0xffca7a, emissiveIntensity: 0, roughness: 0.32, metalness: 0.45 }),
      0xffca7a,
      0.70
    );
    for (const px of [-10.5, -3.5, 3.5, 10.5]) {
      const col = new THREE.Mesh(new THREE.BoxGeometry(0.28, 3.2, 0.22), pillarGlow);
      col.position.set(px, 2.2, 13.45);
      grp.add(col);
    }
    const busTex = makeHeroSignTex('运城中心汽车站', { bg: '#143f78', border: '#e8f0fa', fg: '#ffffff' });
    const busSignMat = addEmissive(
      new THREE.MeshStandardMaterial({
        color: busTex ? 0xffffff : 0x143f78,
        map: busTex || undefined,
        emissiveMap: busTex || undefined,
        emissive: 0xffe4be,
        emissiveIntensity: 0,
        roughness: 0.35,
        metalness: 0.1,
      }),
      0xffe4be,
      0.75
    );
    const signBar = new THREE.Mesh(new THREE.BoxGeometry(10.4, 1.22, 0.24), busSignMat);
    signBar.position.set(0, 6.18, 13.56);
    grp.add(signBar);

    addPoint(-9.0, 3.8, 16.5, 0xffe0b4, 68, 56, 1.4);
    addPoint(9.0, 3.8, 16.5, 0xffe0b4, 68, 56, 1.4);
    for (const [px, pz] of [[-12.0, 16.2], [-6.0, 16.2], [0, 16.2], [6.0, 16.2], [12.0, 16.2]]) {
      addPoolLocal(px, pz, { h: 8.5, k: 0.55, warm: true });
    }
  } else if (spec.kind === 'college_main' || spec.kind === 'college_wing') {
    const stripMat = addEmissive(
      new THREE.MeshStandardMaterial({ color: 0xfff0d4, emissive: 0xffdaa0, emissiveIntensity: 0, roughness: 0.3 }),
      0xffdaa0,
      0.90
    );
    const strip = new THREE.Mesh(new THREE.BoxGeometry(12.2, 0.24, 0.26), stripMat);
    strip.position.set(0, 4.3, 8.28);
    grp.add(strip);

    const colLobbyTex = makeLobbyGlassTex(6);
    const lobbyGlow = addEmissive(
      new THREE.MeshStandardMaterial({
        color: colLobbyTex ? 0xffffff : 0x24323f,
        map: colLobbyTex || undefined,
        emissiveMap: colLobbyTex || undefined,
        emissive: 0xffd088,
        emissiveIntensity: 0,
        roughness: 0.22,
        metalness: 0.30,
      }),
      0xffd088,
      0.34
    );
    const winBand = new THREE.Mesh(new THREE.BoxGeometry(9.6, 2.1, 0.16), lobbyGlow);
    winBand.position.set(0, 2.2, 8.18);
    grp.add(winBand);

    const colLabel = p.slot_id === 'W4_EDU_02' ? '运城学院 · 图书馆' : p.slot_id === 'W4_EDU_03' ? '运城学院 · 实验楼' : '运城学院 · 主教学楼';
    const colTex = makeHeroSignTex(colLabel, { bg: '#6b1d24', border: '#e6c878', fg: '#fff6e0' });
    const colSignMat = addEmissive(
      new THREE.MeshStandardMaterial({
        color: colTex ? 0xffffff : 0x6b1d24,
        map: colTex || undefined,
        emissiveMap: colTex || undefined,
        emissive: 0xffe2b6,
        emissiveIntensity: 0,
        roughness: 0.36,
        metalness: 0.1,
      }),
      0xffe2b6,
      0.72
    );
    const colSign = new THREE.Mesh(new THREE.BoxGeometry(7.4, 1.05, 0.18), colSignMat);
    colSign.position.set(0, 5.12, 8.32);
    grp.add(colSign);

    if (spec.kind === 'college_main') {
      addPoint(-7.0, 3.2, 10.8, 0xffe2b6, 62, 52, 1.4);
      addPoint(7.0, 3.2, 10.8, 0xffe2b6, 62, 52, 1.4);
      for (const [px, pz] of [[-7.0, 12.2], [0, 13.5], [7.0, 12.2]]) {
        addPoolLocal(px, pz, { h: 8.0, k: 0.55, warm: true });
      }
    } else {
      addPoint(0, 3.2, 10.4, 0xffe2b6, 52, 46, 1.4);
      for (const [px, pz] of [[-5.0, 12.0], [5.0, 12.0]]) {
        addPoolLocal(px, pz, { h: 7.5, k: 0.50, warm: true });
      }
    }
  }

  mergeGroupByMaterial(grp, { THREE });
  return grp;
}

function prepareProto(proto, { castShadow = true } = {}) {
  proto.traverse((obj) => {
    if (obj.isMesh) {
      obj.castShadow = castShadow;
      obj.receiveShadow = true;
      const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
      for (const m of mats) {
        if (!m) continue;
        if (m.map) m.map.anisotropy = 4;
        if (m.normalMap) m.normalMap.anisotropy = 4;
        if (m.roughnessMap) m.roughnessMap.anisotropy = 4;
      }
    }
  });
  return proto;
}

function sampleY(p, fn) {
  if (p.use_abs_y && Number.isFinite(p.y)) return p.y;
  const baseY = typeof fn === 'function' ? fn(p.x, p.z) : (p.y || 0);
  return baseY + (Number.isFinite(p.y_offset) ? p.y_offset : 0);
}

function buildInstancedGroup(proto, list, heightAt) {
  const holder = new THREE.Group();
  proto.updateMatrixWorld(true);

  const subMeshes = [];
  proto.traverse((obj) => {
    if (obj.isMesh && obj.geometry) {
      subMeshes.push({
        geometry: obj.geometry,
        material: obj.material,
        localMatrix: obj.matrixWorld.clone(),
      });
    }
  });

  const count = list.length;
  const dummy = new THREE.Object3D();
  const mat4 = new THREE.Matrix4();
  const instancedEntries = [];

  for (const sm of subMeshes) {
    const im = new THREE.InstancedMesh(sm.geometry, sm.material, count);
    im.castShadow = false;
    im.receiveShadow = true;
    im.frustumCulled = true;
    for (let i = 0; i < count; i++) {
      const p = list[i];
      dummy.position.set(p.x, sampleY(p, heightAt), p.z);
      dummy.rotation.set(0, p.rot || 0, 0);
      dummy.scale.set(p.sx || 1, p.sy || 1, p.sz || 1);
      dummy.updateMatrix();
      mat4.multiplyMatrices(dummy.matrix, sm.localMatrix);
      im.setMatrixAt(i, mat4);
    }
    im.instanceMatrix.needsUpdate = true;
    im.computeBoundingSphere();
    holder.add(im);
    instancedEntries.push({ im, localMatrix: sm.localMatrix, list });
  }

  return { holder, instancedEntries };
}

export function createOuterStreamController(outerList, {
  streamRadius = 2400,
  maxRetries = 2,
  fetchBatch,
  hasLoaded,
  mountBatch,
  onBatchMounted,
} = {}) {
  const pendingOuter = [...(outerList || [])];
  const retryCounts = new Map();
  const queuedTargets = [];
  let activeStreamPromise = null;

  const hasPendingNear = (px, pz) =>
    pendingOuter.some((p) => Math.hypot(p.x - px, p.z - pz) <= streamRadius);

  const drainQueue = () => {
    if (activeStreamPromise) return activeStreamPromise;
    activeStreamPromise = (async () => {
      try {
        while (queuedTargets.length && pendingOuter.length) {
          const target = queuedTargets.shift();
          const due = [];
          for (let i = 0; i < pendingOuter.length; i++) {
            const p = pendingOuter[i];
            if (Math.hypot(p.x - target.x, p.z - target.z) <= streamRadius) {
              due.push(p);
            }
          }
          if (!due.length) continue;
          await fetchBatch(due);
          const loaded = [];
          const dueSet = new Set(due);
          for (let i = pendingOuter.length - 1; i >= 0; i--) {
            const p = pendingOuter[i];
            if (!dueSet.has(p)) continue;
            if (hasLoaded(p)) {
              loaded.push(p);
              pendingOuter.splice(i, 1);
            } else {
              const tries = (retryCounts.get(p) || 0) + 1;
              retryCounts.set(p, tries);
              if (tries > maxRetries) pendingOuter.splice(i, 1);
            }
          }
          if (loaded.length) {
            mountBatch(loaded);
            onBatchMounted?.(loaded);
          }
        }
      } finally {
        activeStreamPromise = null;
        if (queuedTargets.length && pendingOuter.length) drainQueue();
      }
    })();
    return activeStreamPromise;
  };

  const streamNear = (px, pz) => {
    if (!pendingOuter.length || !Number.isFinite(px) || !Number.isFinite(pz)) {
      return Promise.resolve();
    }
    if (!hasPendingNear(px, pz)) {
      return activeStreamPromise || Promise.resolve();
    }
    const last = queuedTargets[queuedTargets.length - 1];
    if (!last || Math.hypot(last.x - px, last.z - pz) > 120) {
      queuedTargets.push({ x: px, z: pz });
    }
    return drainQueue();
  };

  const ensureLoaded = async (px, pz) => {
    if (!pendingOuter.length || !Number.isFinite(px) || !Number.isFinite(pz)) return;
    if (hasPendingNear(px, pz)) {
      queuedTargets.unshift({ x: px, z: pz });
    }
    if (activeStreamPromise || queuedTargets.length) {
      await drainQueue();
    }
  };

  return {
    pendingOuter,
    streamNear,
    ensureLoaded,
    hasPendingNear,
  };
}

export function mountWave1HeroBuildings(scene, { base = '', heightAt, placements = [], initialFocus = null, coldOpt = true, heroNight = null } = {}) {
  if (!placements || !placements.length) return null;

  const sp = typeof location !== 'undefined' ? new URLSearchParams(location.search) : null;
  const heroNightOn = typeof heroNight === 'boolean' ? heroNight : (sp ? sp.get('heronight') !== '0' : true);
  const lodParam = sp ? sp.get('herolod') : null;
  const lodDist = lodParam !== null && Number.isFinite(+lodParam) ? Math.max(0, +lodParam) : 110;
  const useLod1 = lodDist > 0;
  const lmLodDist = Math.max(lodDist, 220);
  const bldgCullDist = 520;
  const lmCullDist = 950;
  const uHeroNight = { value: (typeof window !== 'undefined' && Number.isFinite(window.__yhNight)) ? Math.max(0, Math.min(1, window.__yhNight)) : 0 };
  const nightEmissives = [];
  const nightLights = [];
  const nightMountedSlots = new Set();
  const signMatSeen = new Set();
  const signEntries = [];
  let lastNightApplied = -1;

  const loader = new GLTFLoader();
  loader.setMeshoptDecoder(MeshoptDecoder);

  const modelBase = base + 'models/';
  const group = new THREE.Group();
  group.name = 'Wave1_AAA_Hero_Buildings';
  scene.add(group);

  const kitGroup = new THREE.Group();
  kitGroup.name = 'Wave6_8_Instanced_Kit';
  group.add(kitGroup);

  const heroGroup = new THREE.Group();
  heroGroup.name = 'Wave1_5_7_Hero_LOD';
  group.add(heroGroup);

  const mountedNodes = [];
  const instancedGroups = [];
  let mounted = 0;
  let lodEnabled = 0;

  const includeLegacyW6 = sp?.get('w6legacy') === '1';
  const enableOuterClear = sp?.get('outerclear') !== '0';
  const csGlbOn = sp ? sp.get('csglb') !== '0' : true;
  const gjGlbOn = sp ? sp.get('gjglb') !== '0' : true;
  const effPlacements = placements.map((p) => {
    if (!csGlbOn && p?.slot_id === 'W7_01_CHISHENMIAO') {
      return { ...p, file: 'wave7/W7_01_sp_chishenmiao_hero.glb' };
    }
    if (!gjGlbOn && p?.slot_id && p.slot_id.startsWith('W7_02_GUJIE_')) {
      return { ...p, file: 'wave7/W7_02_sp_gujie_kit_hero.glb' };
    }
    return p;
  });

  const heroClearZones = [];
  for (const p of effPlacements) {
    if (!p || isKitPlacement(p)) continue;
    const arch = String(p.arch || '');
    if (p.slot_id === 'W7_01_CHISHENMIAO' && csGlbOn) {
      heroClearZones.push({ id: 'chishen_city_W7_01_CHISHENMIAO', kind: 'city', cx: p.x, cz: p.z, hx: 44, hz: 22, rot: p.rot || 0, wholeBuilding: true });
      heroClearZones.push({ id: 'chishen_dist_W7_01_CHISHENMIAO', kind: 'dist', cx: p.x, cz: p.z, hx: 44, hz: 22, rot: p.rot || 0, wholeBuilding: true });
    }
    if (arch.startsWith('LM10A_')) {
      if (p.zone === 'N0') continue;
      const [bw = 36, , bd = 24] = Array.isArray(p.bbox_xyz_m) ? p.bbox_xyz_m : [36, 20, 24];
      const hasObb = Number.isFinite(p.clear_hx) && p.clear_hx > 0 && Number.isFinite(p.clear_hz) && p.clear_hz > 0;
      const r = Number.isFinite(p.clear_r) && p.clear_r > 0 ? p.clear_r : Math.ceil(Math.hypot(bw, bd) * 0.5 + 12);
      const key = p.slot_id || p.id || `${Math.round(p.x)}_${Math.round(p.z)}`;
      const shape = hasObb ? { hx: p.clear_hx, hz: p.clear_hz, rot: p.rot || 0 } : { r };
      heroClearZones.push({ id: `lm10a_city_${key}`, kind: 'city', cx: p.x, cz: p.z, ...shape });
      heroClearZones.push({ id: `lm10a_dist_${key}`, kind: 'dist', cx: p.x, cz: p.z, ...shape });
    } else if (enableOuterClear && /^(W4|W5|W7)_/.test(arch) && (Math.abs(p.x) >= 1600 || Math.abs(p.z) >= 1600)) {
      const dims = OUTER_HERO_BBOX[p.file] || [20.0, 16.0];
      const hx = +(dims[0] * (p.sx || 1) * 0.5 + 1.0).toFixed(1);
      const hz = +(dims[1] * (p.sz || 1) * 0.5 + 1.0).toFixed(1);
      const key = p.slot_id || p.bldg_id || `${arch}_${Math.round(p.x)}_${Math.round(p.z)}`;
      heroClearZones.push({ id: `outer_city_${key}`, kind: 'city', cx: p.x, cz: p.z, hx, hz, rot: p.rot || 0, wholeBuilding: true });
      heroClearZones.push({ id: `outer_dist_${key}`, kind: 'dist', cx: p.x, cz: p.z, hx, hz, rot: p.rot || 0, wholeBuilding: true });
    }
  }
  if (heroClearZones.length) {
    registerClearZones(heroClearZones);
    clearGenericBoxes(scene, heroClearZones, THREE.Matrix4);
  }

  const _hiddenIds = typeof window !== 'undefined' && window.__hiddenBldgIds instanceof Set ? window.__hiddenBldgIds : null;
  const { kitList, coreHeroList, outerHeroList } = partitionHeroPlacements(effPlacements, {
    focus: initialFocus || { x: 0, z: 0 },
    coreRadius: coldOpt ? 180 : 1100,
    coldOpt,
    includeLegacyW6,
    hiddenBldgIds: _hiddenIds,
  });

  const proto0Map = new Map();
  const proto1Map = new Map();
  const protoInflight = new Map();
  const proto1Inflight = new Map();

  function applyHeroNightToProto(proto, file) {
    if (!heroNightOn || !HERO_NIGHT_WINDOW_FILES.has(file)) return;
    proto.traverse((obj) => {
      if (!obj.isMesh) return;
      const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
      for (const m of mats) {
        if (!m) continue;
        if (m.name === 'MAT_BLDG_ATLAS') {
          attachHeroNightWindowShader(m, uHeroNight);
        } else if (m.name === 'MAT_SIGN_DYNAMIC' && !signMatSeen.has(m)) {
          signMatSeen.add(m);
          if (m.color) m.color.setHex(0x222c38);
          if (m.emissive) m.emissive.setHex(0x283648);
          m.emissiveIntensity = 0;
          signEntries.push({ mat: m, maxI: 0.04 });
        }
      }
    });
  }

  async function fetchModels(list, { needLod1 = true, castShadow = true } = {}) {
    const files = [...new Set(list.map((p) => p.file))].filter((f) => !proto0Map.has(f));
    await Promise.all(files.map(async (file) => {
      const lod1File = file.replace(/_(hero|lod0)\.glb$/, '_lod1.glb');
      let p0 = protoInflight.get(file);
      if (!p0) {
        p0 = loadGLBCached(loader, modelBase + file, { cache: false, retries: 2 })
          .then((gltf) => {
            const pr = prepareProto(gltf.scene, { castShadow });
            applyHeroNightToProto(pr, file);
            proto0Map.set(file, pr);
          })
          .catch((err) => console.warn('[wave1_hero] failed to load LOD0', file, err))
          .finally(() => protoInflight.delete(file));
        protoInflight.set(file, p0);
      }
      const tasks = [p0];
      if (needLod1 && useLod1 && lod1File !== file && !proto1Map.has(file)) {
        let p1 = proto1Inflight.get(lod1File);
        if (!p1) {
          p1 = loadGLBCached(loader, modelBase + lod1File, { cache: false, retries: 2 })
            .then((gltf) => {
              const pr1 = prepareProto(gltf.scene, { castShadow: false });
              applyHeroNightToProto(pr1, lod1File);
              proto1Map.set(file, pr1);
            })
            .catch(() => {})
            .finally(() => proto1Inflight.delete(lod1File));
          proto1Inflight.set(lod1File, p1);
        }
        tasks.push(p1);
      }
      await Promise.all(tasks);
    }));
  }

  function mountHeroBatch(list) {
    for (const p of list) {
      const proto0 = proto0Map.get(p.file);
      if (!proto0) continue;
      const proto1 = useLod1 ? proto1Map.get(p.file) : null;
      const gy = sampleY(p, heightAt);
      const isLm = isLandmarkPlacement(p);
      const cullDist = isLm ? lmCullDist : bldgCullDist;
      const itemLodDist = isLm ? lmLodDist : lodDist;

      let node;
      if (useLod1) {
        const lod = new THREE.LOD();
        lod.addLevel(proto0.clone(true), 0);
        if (proto1) {
          lod.addLevel(proto1.clone(true), itemLodDist);
          lodEnabled++;
        }
        lod.addLevel(new THREE.Object3D(), cullDist);
        node = lod;
      } else {
        node = proto0.clone(true);
      }

      node.position.set(p.x, gy, p.z);
      node.rotation.y = p.rot || 0;
      node.scale.set(p.sx || 1, p.sy || 1, p.sz || 1);
      node.name = `${p.arch}_${p.slot_id || p.bldg_id || mounted}`;
      node.userData.wave1Hero = p;
      const poolHandles = [];
      const isChishenHero = p.slot_id === 'W7_01_CHISHENMIAO' && p.file === 'landmarks/chishen_sandadian.glb';
      const isGujieHero = !!(p.slot_id && p.slot_id.startsWith('W7_02_GUJIE_') && p.file === 'landmarks/gujie_paifang.glb');
      if (isChishenHero) {
        node.traverse((o) => {
          if (!o.isMesh || !o.material) return;
          o.castShadow = true;
          o.receiveShadow = true;
          const m = o.material;
          if (m.map) m.map.anisotropy = 8;
          const mn = m.name || '';
          if (/^cs_lattice/i.test(mn)) {
            if (m.map) m.emissiveMap = m.map;
            m.emissive = new THREE.Color(0xffbe6b);
            m.emissiveIntensity = 0;
            nightEmissives.push({ mat: m, maxI: 0.85 });
          } else if (/^cs_plaque_/i.test(mn)) {
            if (m.map) m.emissiveMap = m.map;
            m.emissive = new THREE.Color(0xffdfa0);
            m.emissiveIntensity = 0;
            nightEmissives.push({ mat: m, maxI: 1.25 });
          } else if (/^cs_lantern/i.test(mn)) {
            m.emissive = new THREE.Color(0xe63b14);
            m.emissiveIntensity = 0;
            nightEmissives.push({ mat: m, maxI: 0.95 });
          } else if (/^cs_dougong/i.test(mn)) {
            if (m.map) m.emissiveMap = m.map;
            m.emissive = new THREE.Color(0xffbe68);
            m.emissiveIntensity = 0;
            nightEmissives.push({ mat: m, maxI: 0.40 });
          } else if (/^cs_vermilion/i.test(mn)) {
            if (m.map) m.emissiveMap = m.map;
            m.emissive = new THREE.Color(0xd95838);
            m.emissiveIntensity = 0;
            nightEmissives.push({ mat: m, maxI: 0.22 });
          }
        });
        for (const lx of [-20, 0, 20]) {
          addLampPool(p.x + lx, gy, p.z + 15, p.rot || 0, { reach: 0, h: 7.0, k: 0.9, warm: true });
        }
        // 池神庙三大殿前庭礼仪广场（逐点采样真实地面高程，避免大殿台基与前庭 4.12 m 高差导致浮空）
        const csYard = new THREE.Group();
        csYard.name = 'chishen_courtyard_detail';
        const csGroundAt = (lx, lz) => {
          const hy = typeof heightAt === 'function' ? heightAt(p.x + lx, p.z + lz) : gy;
          return Number.isFinite(hy) ? (hy - gy) : -4.12;
        };
        const csGraniteLight = new THREE.MeshStandardMaterial({ color: 0xc8c0b2, roughness: 0.86, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 });
        const csGraniteDark = new THREE.MeshStandardMaterial({ color: 0x6f6c66, roughness: 0.88, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 });
        const csMarble = new THREE.MeshStandardMaterial({ color: 0xe6e1d7, roughness: 0.72 });
        const csBronze = new THREE.MeshStandardMaterial({ color: 0x4f4432, roughness: 0.38, metalness: 0.76 });
        const csVermilion = new THREE.MeshStandardMaterial({ color: 0x7a261e, roughness: 0.62 });
        const csBlueTile = new THREE.MeshStandardMaterial({ color: 0x1e4a7a, roughness: 0.48, metalness: 0.14 });
        const csStoneLanGlow = new THREE.MeshStandardMaterial({ color: 0xffe4b0, emissive: 0xffc05e, emissiveIntensity: 0.1, roughness: 0.32 });
        const csEmberMat = new THREE.MeshStandardMaterial({ color: 0xff9436, emissive: 0xff6a14, emissiveIntensity: 0.25, roughness: 0.5 });
        nightEmissives.push({ mat: csStoneLanGlow, maxI: 1.85 }, { mat: csEmberMat, maxI: 1.35 });
        const pb = (arr, w, h, d, x, y0, z, ry = 0) => {
          const g = new THREE.BoxGeometry(w, h, d);
          if (ry) g.rotateY(ry);
          g.translate(x, y0, z);
          arr.push(g.index ? g.toNonIndexed() : g);
        };
        const pc = (arr, r0, r1, h, seg, x, y0, z) => {
          const g = new THREE.CylinderGeometry(r0, r1, h, seg);
          g.translate(x, y0, z);
          arr.push(g.index ? g.toNonIndexed() : g);
        };

        // 1) 中轴御道（local z = +16..+44，宽 6.4 m，连续平滑斜坡彻底消除阶梯锯齿穿模）
        const ydLight = [], ydDark = [];
        const yS = csGroundAt(0, 16), yE = csGroundAt(0, 44);
        const yLen = Math.hypot(28, yE - yS), yPitch = Math.atan2(yS - yE, 28), yMid = (yS + yE) * 0.5 + 0.08;
        const addSlopeBox = (arr, w, h, d, x, y0, z) => {
          const g = new THREE.BoxGeometry(w, h, d);
          g.rotateX(yPitch);
          g.translate(x, y0, z);
          arr.push(g.index ? g.toNonIndexed() : g);
        };
        addSlopeBox(ydLight, 5.4, 0.24, yLen, 0, yMid - 0.06, 30);
        for (const sx of [-3.0, 3.0]) addSlopeBox(ydDark, 0.65, 0.28, yLen, sx, yMid - 0.04, 30);
        for (const dz of [19.5, 32.5, 39.0]) {
          const t = (dz - 16) / 28;
          const g = new THREE.BoxGeometry(2.1, 0.08, 2.1);
          g.rotateY(Math.PI * 0.25);
          g.rotateX(yPitch);
          g.translate(0, yS + (yE - yS) * t + 0.145, dz);
          ydDark.push(g.index ? g.toNonIndexed() : g);
        }
        csYard.add(new THREE.Mesh(mergeGeometries(ydLight), csGraniteLight), new THREE.Mesh(mergeGeometries(ydDark), csGraniteDark));
        ydLight.forEach((g) => g.dispose()); ydDark.forEach((g) => g.dispose());

        // 2) 三足青铜大香炉（local x=0, z=+25.5，台基向下埋入 0.9 m 防悬空）
        const cnY = csGroundAt(0, 25.5);
        const cnStone = [], cnBronze = [];
        pc(cnStone, 2.6, 2.8, 1.35, 8, 0, cnY - 0.25, 25.5);
        pc(cnStone, 2.05, 2.15, 0.38, 8, 0, cnY + 0.56, 25.5);
        for (let k = 0; k < 3; k++) {
          const a = (k / 3) * Math.PI * 2;
          pc(cnBronze, 0.18, 0.24, 1.15, 8, Math.sin(a) * 0.85, cnY + 1.28, 25.5 + Math.cos(a) * 0.85);
        }
        pc(cnBronze, 1.15, 0.96, 0.95, 12, 0, cnY + 2.14, 25.5);
        pc(cnBronze, 1.32, 1.22, 0.22, 12, 0, cnY + 2.64, 25.5);
        for (const sx of [-1.25, 1.25]) pb(cnBronze, 0.22, 0.85, 0.18, sx, cnY + 2.71, 25.5);
        pc(cnBronze, 0.95, 1.55, 0.65, 8, 0, cnY + 3.51, 25.5);
        pc(cnBronze, 0.15, 0.55, 0.52, 8, 0, cnY + 4.08, 25.5);
        const ember = new THREE.Mesh(new THREE.CylinderGeometry(0.92, 0.92, 0.12, 12), csEmberMat);
        ember.position.set(0, cnY + 2.72, 25.5);
        csYard.add(new THREE.Mesh(mergeGeometries(cnStone), csGraniteDark), new THREE.Mesh(mergeGeometries(cnBronze), csBronze), ember);
        cnStone.forEach((g) => g.dispose()); cnBronze.forEach((g) => g.dispose());

        // 3) 东西双御碑亭（local x=±14.5, z=+25，孔雀蓝琉璃顶呼应三大殿）
        const stTitles = ['盐池灵庆公神祠碑', '河东池神庙重修碑'];
        const spBase = [], spWood = [], spRoof = [], spTab = [];
        for (let idx = 0; idx < 2; idx++) {
          const sx = idx === 0 ? -14.5 : 14.5, sz = 25.0;
          const sy = csGroundAt(sx, sz);
          pb(spBase, 5.2, 1.65, 5.2, sx, sy - 0.42, sz);
          pb(spBase, 4.6, 0.28, 4.6, sx, sy + 0.52, sz);
          for (const dx of [-1.75, 1.75]) for (const dz of [-1.75, 1.75]) {
            pc(spWood, 0.18, 0.20, 4.2, 8, sx + dx, sy + 2.75, sz + dz);
          }
          pb(spWood, 4.2, 0.36, 4.2, sx, sy + 4.92, sz);
          pc(spRoof, 2.4, 3.9, 1.35, 4, sx, sy + 5.65, sz);
          pc(spRoof, 0.12, 1.4, 0.95, 4, sx, sy + 6.65, sz);
          pb(spTab, 1.5, 2.95, 0.42, sx, sy + 2.15, sz);
          pb(spTab, 1.7, 0.42, 0.56, sx, sy + 3.72, sz);
          if (typeof document !== 'undefined') {
            const cv = document.createElement('canvas'); cv.width = 256; cv.height = 512;
            const g2 = cv.getContext('2d');
            g2.fillStyle = '#252629'; g2.fillRect(0, 0, 256, 512);
            g2.strokeStyle = '#d4b260'; g2.lineWidth = 6; g2.strokeRect(14, 14, 228, 484);
            g2.fillStyle = '#f2d380'; g2.font = 'bold 42px "Songti SC","SimSun","Microsoft YaHei",serif';
            g2.textAlign = 'center'; g2.textBaseline = 'middle';
            const chars = [...stTitles[idx]];
            chars.forEach((ch, ci) => g2.fillText(ch, 128, 66 + ci * 52));
            const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace;
            const tm = new THREE.MeshStandardMaterial({ map: t, roughness: 0.45 });
            const face = new THREE.Mesh(new THREE.PlaneGeometry(1.32, 2.65), tm);
            face.position.set(sx, sy + 2.15, sz + 0.22);
            csYard.add(face);
          }
        }
        csYard.add(
          new THREE.Mesh(mergeGeometries(spBase), csGraniteDark),
          new THREE.Mesh(mergeGeometries(spWood), csVermilion),
          new THREE.Mesh(mergeGeometries(spRoof), csBlueTile),
          new THREE.Mesh(mergeGeometries(spTab), csGraniteDark),
        );
        [spBase, spWood, spRoof, spTab].forEach((a) => a.forEach((g) => g.dispose()));

        // 4) 8 盏御道石宫灯（addLampPool 暖色地面光池）
        const slPost = [], slHead = [];
        for (const sx of [-5.6, 5.6]) for (const sz of [17, 24, 31, 38]) {
          const ly = csGroundAt(sx, sz);
          pc(slPost, 0.42, 0.56, 1.32, 6, sx, ly - 0.14, sz);
          pc(slPost, 0.16, 0.22, 1.45, 6, sx, ly + 1.22, sz);
          pb(slPost, 0.72, 0.14, 0.72, sx, ly + 2.02, sz);
          pb(slHead, 0.46, 0.56, 0.46, sx, ly + 2.38, sz);
          pc(slPost, 0.08, 0.62, 0.42, 6, sx, ly + 2.86, sz);
          addLampPool(p.x + sx, gy + ly, p.z + sz, p.rot || 0, { reach: 0, h: 5.5, k: 1.55, warm: true });
        }
        csYard.add(new THREE.Mesh(mergeGeometries(slPost), csGraniteLight), new THREE.Mesh(mergeGeometries(slHead), csStoneLanGlow));
        slPost.forEach((g) => g.dispose()); slHead.forEach((g) => g.dispose());

        // 5) 10 株东西翼古柏（遮挡左侧现代灰楼，保持三大殿 40 m 中轴全开）
        const cyTrunk = [], cyLeaf = [];
        const cyPts = [
          [-23, 18, 1.15], [-25, 25, 1.25], [-24, 33, 1.10], [-27, 40, 1.20], [-22, 42, 1.05],
          [23, 18, 1.15], [25, 25, 1.25], [24, 33, 1.10], [27, 40, 1.20], [22, 42, 1.05],
        ];
        for (const [cx, cz, sc] of cyPts) {
          const cy0 = csGroundAt(cx, cz);
          pc(cyTrunk, 0.22 * sc, 0.36 * sc, 4.0 * sc, 7, cx, cy0 + 0.8 * sc, cz);
          for (let ti = 0; ti < 4; ti++) {
            const cg = new THREE.ConeGeometry((2.1 - ti * 0.42) * sc, 3.2 * sc, 7);
            cg.translate(cx, cy0 + (3.4 + ti * 1.9) * sc, cz);
            cyLeaf.push(cg.index ? cg.toNonIndexed() : cg);
          }
        }
        const cyLeafMesh = new THREE.Mesh(mergeGeometries(cyLeaf), new THREE.MeshStandardMaterial({ color: 0x264428, roughness: 0.92 }));
        cyLeafMesh.userData.noAO = true;
        csYard.add(new THREE.Mesh(mergeGeometries(cyTrunk), new THREE.MeshStandardMaterial({ color: 0x4a3829, roughness: 0.92 })), cyLeafMesh);
        cyTrunk.forEach((g) => g.dispose()); cyLeaf.forEach((g) => g.dispose());

        // 6) 南侧汉白玉护栏（留出 9 m 中轴出入口）
        const blG = [];
        for (const side of [-1, 1]) {
          for (let i = 0; i < 6; i++) {
            const bx = side * (4.8 + i * 3.8);
            const by = csGroundAt(bx, 44.5);
            pb(blG, 0.34, 1.95, 0.34, bx, by + 0.18, 44.5);
            const fin = new THREE.SphereGeometry(0.18, 6, 5);
            fin.translate(bx, by + 1.24, 44.5);
            blG.push(fin.index ? fin.toNonIndexed() : fin);
            if (i < 5) {
              const by2 = csGroundAt(bx + side * 1.9, 44.5);
              pb(blG, 3.8, 0.16, 0.18, bx + side * 1.9, by2 + 0.96, 44.5);
              pb(blG, 3.8, 0.45, 0.14, bx + side * 1.9, by2 + 0.48, 44.5);
            }
          }
        }
        csYard.add(new THREE.Mesh(mergeGeometries(blG), csMarble));
        blG.forEach((g) => g.dispose());
        csYard.traverse((o) => { if (o.isMesh && !o.userData.noAO) { o.castShadow = true; o.receiveShadow = true; } });
        node.add(csYard);
        if (typeof window !== 'undefined') window.__chishenHeroLoaded = true;
        lastNightApplied = -1;
      } else if (isGujieHero) {
        node.traverse((o) => {
          if (!o.isMesh || !o.material) return;
          o.castShadow = true;
          o.receiveShadow = true;
          const m = o.material;
          if (m.map) m.map.anisotropy = 8;
          const mn = m.name || '';
          if (/^gj_lantern/i.test(mn)) {
            m.emissive = new THREE.Color(0xe63b14);
            m.emissiveIntensity = 0;
            nightEmissives.push({ mat: m, maxI: 0.95 });
          } else if (/^gj_plaque_gujie/i.test(mn)) {
            if (m.map) m.emissiveMap = m.map;
            m.emissive = new THREE.Color(0xffdfa0);
            m.emissiveIntensity = 0;
            nightEmissives.push({ mat: m, maxI: 1.25 });
          } else if (/^gj_dougong/i.test(mn)) {
            if (m.map) m.emissiveMap = m.map;
            m.emissive = new THREE.Color(0xffbe68);
            m.emissiveIntensity = 0;
            nightEmissives.push({ mat: m, maxI: 0.40 });
          } else if (/^gj_vermilion/i.test(mn)) {
            if (m.map) m.emissiveMap = m.map;
            m.emissive = new THREE.Color(0xd95838);
            m.emissiveIntensity = 0;
            nightEmissives.push({ mat: m, maxI: 0.22 });
          }
        });
        const ph = addLampPool(p.x, gy, p.z, p.rot || 0, { reach: 0, h: 6.2, k: 0.95, warm: true });
        if (ph) poolHandles.push(ph);
        if (typeof window !== 'undefined') window.__gujiePaifangLoaded = true;
        lastNightApplied = -1;
      } else {
        const nightSpec = heroNightOn && p.slot_id ? HERO_NIGHT_SLOTS[p.slot_id] : null;
        if (nightSpec && !nightMountedSlots.has(p.slot_id)) {
          nightMountedSlots.add(p.slot_id);
          const fix = buildHeroNightFixture(nightSpec, p, gy, nightEmissives, nightLights, poolHandles);
          node.add(fix);
          lastNightApplied = -1;
        }
      }
      heroGroup.add(node);
      mountedNodes.push({ node, p, poolHandles });
      mounted++;
    }
  }

  function mountKitBatch(list) {
    const byFile = new Map();
    for (const p of list) {
      if (!byFile.has(p.file)) byFile.set(p.file, []);
      byFile.get(p.file).push(p);
    }
    for (const [file, items] of byFile) {
      const proto0 = proto0Map.get(file);
      if (!proto0) continue;
      const { holder, instancedEntries } = buildInstancedGroup(proto0, items, heightAt);
      holder.name = `Instanced_${file.split('/').pop()}`;
      kitGroup.add(holder);
      instancedGroups.push(...instancedEntries);
      mounted += items.length;
    }
  }

  const syncHeights = (fn, { skipClear = false, skipInstanced = false } = {}) => {
    if (!skipClear && heroClearZones.length) clearGenericBoxes(scene, heroClearZones, THREE.Matrix4);
    if (typeof fn !== 'function') return;
    for (const { node, p, poolHandles } of mountedNodes) {
      if (p.use_abs_y) continue;
      const ny = sampleY(p, fn);
      if (Number.isFinite(ny)) {
        node.position.y = ny;
        if (poolHandles?.length) {
          for (const ph of poolHandles) updateLampPoolY(ph, ny);
        }
      }
    }
    if (skipInstanced) return;
    const dummy = new THREE.Object3D();
    const mat4 = new THREE.Matrix4();
    for (const { im, localMatrix, list } of instancedGroups) {
      for (let i = 0; i < list.length; i++) {
        const p = list[i];
        dummy.position.set(p.x, sampleY(p, fn), p.z);
        dummy.rotation.set(0, p.rot || 0, 0);
        dummy.scale.set(p.sx || 1, p.sy || 1, p.sz || 1);
        dummy.updateMatrix();
        mat4.multiplyMatrices(dummy.matrix, localMatrix);
        im.setMatrixAt(i, mat4);
      }
      im.instanceMatrix.needsUpdate = true;
    }
  };

  // Non-blocking stage-1 load for N0 core; outer buildings stream lazily when player approaches within 2400 m
  const outerCtrl = createOuterStreamController(outerHeroList, {
    streamRadius: coldOpt ? 260 : 2400,
    maxRetries: 2,
    fetchBatch: (due) => fetchModels(due, { needLod1: true, castShadow: true }),
    hasLoaded: (p) => proto0Map.has(p.file),
    mountBatch: mountHeroBatch,
    onBatchMounted: () => {
      if (heroClearZones.length) clearGenericBoxes(scene, heroClearZones, THREE.Matrix4);
      syncHeights(heightAt);
      if (typeof window !== 'undefined') window.__yhRegister?.(heroGroup);
    },
  });
  const deferOuterAtSpawn = coldOpt && Math.hypot(initialFocus?.x || 0, initialFocus?.z || 0) < 60;
  let outerUnlocked = !deferOuterAtSpawn;
  const pendingOuter = outerCtrl.pendingOuter;
  const streamOuterNear = outerCtrl.streamNear;
  const ensureLoaded = (px, pz) => {
    outerUnlocked = true;
    return outerCtrl.ensureLoaded(px, pz);
  };

  if (!coldOpt && initialFocus && Number.isFinite(initialFocus.x) && Number.isFinite(initialFocus.z)) {
    ensureLoaded(initialFocus.x, initialFocus.z);
  }

  const deferKit = coldOpt && kitList.length > 0 && Math.hypot(initialFocus?.x || 0, initialFocus?.z || 0) < 60;
  let kitLoaded = !deferKit;
  const ensureKitLoaded = () => {
    if (kitLoaded || !kitList.length) return;
    kitLoaded = true;
    fetchModels(kitList, { needLod1: false, castShadow: false })
      .then(() => {
        mountKitBatch(kitList);
        if (typeof window !== 'undefined') window.__yhRegister?.(kitGroup);
      })
      .catch((err) => console.warn('[wave1_hero] lazy kit load failed', err));
  };

  (async () => {
    await Promise.all(
      deferKit
        ? [fetchModels(coreHeroList, { needLod1: !coldOpt, castShadow: true })]
        : [
            fetchModels(coreHeroList, { needLod1: !coldOpt, castShadow: true }),
            fetchModels(kitList, { needLod1: false, castShadow: false }),
          ]
    );
    mountHeroBatch(coreHeroList);
    if (!deferKit) mountKitBatch(kitList);
    if (typeof window !== 'undefined') window.__yhRegister?.(group);

    console.log(
      `[wave1_hero] mounted ${mounted}/${placements.length} core assets ` +
      `(heroLOD=${mountedNodes.length}, instancedKit=${deferKit ? 0 : kitList.length} in ${instancedGroups.length} draw calls, ` +
      `kitLazy=${deferKit ? kitList.length : 0}, outerLazy=${pendingOuter.length}, lod=${useLod1 ? lodDist + 'm/' + bldgCullDist + 'm' : 'off'})`
    );
  })();

  let lastKitVis = true;
  let lastSyncX = 0, lastSyncZ = 0, lastSyncT = 0;
  let lastStreamCheckT = 0;
  const syncHeroNight = (px, pz, night = 0) => {
    const n = heroNightOn ? Math.max(0, Math.min(1, Number.isFinite(night) ? night : 0)) : 0;
    const nightChanged = Math.abs(n - lastNightApplied) > 0.004;
    if (nightChanged) {
      lastNightApplied = n;
      uHeroNight.value = n;
      const emScale = n > 0.005 ? Math.pow(n, 0.65) : 0;
      for (const e of nightEmissives) e.mat.emissiveIntensity = emScale * e.maxI;
      for (const e of signEntries) e.mat.emissiveIntensity = emScale * e.maxI;
    }
    let activeLights = 0;
    for (const entry of nightLights) {
      const dist = Math.hypot((entry.wx || 0) - px, (entry.wz || 0) - pz);
      const vis = heroNightOn && n > 0.005 && dist < 260;
      entry.light.visible = vis;
      entry.light.intensity = vis ? n * entry.maxI : 0;
      if (vis) activeLights++;
    }
    if (typeof window !== 'undefined') {
      window.__heroNightStats = {
        enabled: heroNightOn,
        fixtures: nightMountedSlots.size,
        lights: nightLights.length,
        activeLights,
        lastNight: +n.toFixed(3),
      };
    }
  };
  const update = (px, pz, night = 0, force = false) => {
    syncHeroNight(px, pz, night);
    if (!kitLoaded && Math.hypot(px, pz) >= 60) ensureKitLoaded();
    // Hide N0 instanced kit automatically when player travels far away (e.g. Salt Lake / Xiezhou / Airport)
    const nearCore = px > -2200 && px < 2200 && pz > -2200 && pz < 1800;
    if (nearCore !== lastKitVis) {
      kitGroup.visible = nearCore;
      lastKitVis = nearCore;
    }
    const now = performance.now();
    if (!outerUnlocked && (force || Math.hypot(px, pz) >= 62)) {
      outerUnlocked = true;
    }
    if (outerUnlocked && pendingOuter.length && (force || now - lastStreamCheckT > 600)) {
      lastStreamCheckT = now;
      streamOuterNear(px, pz);
    }
    if (!nearCore && mountedNodes.length && typeof heightAt === 'function') {
      if (now - lastSyncT > 1500 && Math.hypot(px - lastSyncX, pz - lastSyncZ) > 80) {
        lastSyncX = px; lastSyncZ = pz; lastSyncT = now;
        for (const { node, p } of mountedNodes) {
          if (p.use_abs_y) continue;
          if (p.x > -2200 && p.x < 2200 && p.z > -2200 && p.z < 1800) continue;
          const ny = sampleY(p, heightAt);
          if (Number.isFinite(ny) && Math.abs(node.position.y - ny) > 0.05) node.position.y = ny;
        }
      }
    }
  };

  const handle = {
    get count() { return mounted; },
    get lodEnabled() { return lodEnabled; },
    lodDist,
    group,
    placements,
    update,
    ensureLoaded,
  };

  if (typeof window !== 'undefined') {
    window.__wave1Hero = handle;
    window.__syncHeroHeights = syncHeights;
    window.__yhTerrain?.registerSync?.('hero_buildings', (oracle, region) => {
      const fn = oracle.sampleGround || oracle.sample;
      if (typeof region === 'string' && region.startsWith('city:')) {
        syncHeights(fn, { skipClear: true, skipInstanced: true });
      } else {
        syncHeights(fn);
      }
    });
  }
  return handle;
}
