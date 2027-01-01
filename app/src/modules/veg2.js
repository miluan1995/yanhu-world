// veg-integrate · ?veg2 (default ON): our procedural vegetation replaces the pv2 (G任务8C / parkveg.js) AI-card glbs while keeping
// pv2's placement points and rules. Own code, MIT like the repo; 0 B new files (every atlas is drawn / baked at runtime).
//   · parkveg.js initParkBiome(slotBuilders): each pv2 slot's instance list [[x, y, z, yaw, scale], …] goes to a builder here
//       ve.fatong → fatong.js · ve.baila / ve.nvzhen_tree → species.js · ve.yinxing / ve.chuiliu / ve.xuesong → trees6.js
//       (near procedural tree ≤ near m + baked impostor beyond, fartree.js bakeImpostor / ditherNear / ditherFar / attachPool)
//       ve.guohuai → the pv2 国槐 glb kept as the near tree + our impostor kit (bakeImpostor / attachPool)
//       ve.hongye_shinan / ve.jinsen_nvzhen → topiary.js balls (instanced: shared card shell near ≤ 35 m, ellipsoid beyond)
//       ve.maidong → maidong.js clump patches · ve.luwei / ve.jianpeng → saltmarsh.js (one shared instance, flushSaltmarsh)
//   · cityassembler.js street-tree swap: per-cell far impostor meshes + one global near pool per species (CityPool)
//   · cityassembler.js hedges: box core kept + hedge3 leaf-sprig cards in a camera window (cityHedge)
// Sizes: each procedural preset is scaled to pv2's own target height × pv2's placement scale (pv2 rules unchanged).
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { FT_NEAR, bakeImpostor, ditherNear, ditherFar, attachPool, fullerCrown, cityOpt, cityD2, nearTree, impostor, nearMaterials, farMaterial, farColour } from './fartree.js';
import { speciesTree } from './species.js';
import { fatongFar } from './fatong.js';
import { trees6Far, TREES6_FAR_GAIN, TREES6_FAR } from './trees6.js';
import { BIG_NEAR, CITY_CROWN, CITY_FAR, cityTint } from './vegflags.js';
import { loadGLBCached } from '../core/json_cache.js';

const Q = (() => { try { return new URLSearchParams(location.search); } catch { return new URLSearchParams(''); } })();
const TREE_SEASON = Q.get('season') === 'autumn' ? 'autumn' : 'summer';   // trees keep their default (summer); saltmarsh keeps its own (autumn)
// optional leaf-card alpha test for OUR leaf cards only (backup raised pv2 / saltlake crowns to 0.56–0.58); default: unchanged
const LEAF_AT = Q.get('v2at') ? +Q.get('v2at') : null;
// ?v2pvgh=1: round-5 behaviour (main's ProcThreeTree 国槐 glb on pits / park slots beside our city-tile 国槐)
export const PV2GH = (() => { try { return new URLSearchParams(location.search).get('v2pvgh') === '1'; } catch { return false; } })();
// ?ptt=0: rollback switch to procedural trees6.js for pilot species (chuiliu / yinxing)
export const PTT_ON = (() => { try { return new URLSearchParams(location.search).get('ptt') !== '0'; } catch { return true; } })();
export const PTT_SPECIES = {
  guohuai: 'models/veg_ptt/ptt_guohuai.glb',
  fatong: 'models/veg_ptt/ptt_fatong.glb',
  baila: 'models/veg_ptt/ptt_baila.glb',
  nvzhen: 'models/veg_ptt/ptt_nvzhen.glb',
  yinxing: 'models/veg_ptt/ptt_yinxing.glb',
  chuiliu: 'models/veg_ptt/ptt_chuiliu.glb',
  xuesong: 'models/veg_ptt/ptt_xuesong.glb',
};
const PTT_IMP_CFG = {
  chuiliu: { coverageMips: undefined, bakeAt: 0.50, farAt: 0.56, skipFill: true },
  xuesong: { coverageMips: 0.30, bakeAt: 0.46, farAt: 0.50, skipFill: true },
  guohuai: { coverageMips: 0.40, bakeAt: 0.44, farAt: 0.48, skipFill: false },
  fatong: { coverageMips: 0.40, bakeAt: 0.44, farAt: 0.48, skipFill: false },
  baila: { coverageMips: 0.40, bakeAt: 0.44, farAt: 0.48, skipFill: false },
  nvzhen: { coverageMips: 0.42, bakeAt: 0.45, farAt: 0.49, skipFill: false },
  yinxing: { coverageMips: 0.40, bakeAt: 0.44, farAt: 0.48, skipFill: false },
};
const _pttAssets = new Map();
let _pttPromise = null;
export const V2_STATS = { slots: {}, city: {}, bakeMs: 0, atlasBytes: 0, ptt: { enabled: PTT_ON, loaded: [] } };
if (typeof window !== 'undefined') window.__veg2 = V2_STATS;

function softenCrownNormals(geo, blend = 0.55) {
  const pos = geo.attributes.position;
  if (!pos) return geo;
  if (!geo.attributes.normal) geo.computeVertexNormals();
  const nrm = geo.attributes.normal;
  geo.computeBoundingBox();
  const c = geo.boundingBox.getCenter(new THREE.Vector3());
  const sz = geo.boundingBox.getSize(new THREE.Vector3());
  const r = Math.max(0.5, Math.hypot(sz.x, sz.y, sz.z) * 0.5);
  const v = new THREE.Vector3(), n = new THREE.Vector3(), rn = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    rn.set(v.x - c.x, (v.y - c.y) * 0.65 + r * 0.55, v.z - c.z);
    if (rn.lengthSq() > 1e-6) rn.normalize(); else rn.set(0, 1, 0);
    if (rn.y < 0.14) { rn.y = 0.14; rn.normalize(); }
    n.fromBufferAttribute(nrm, i).lerp(rn, blend).normalize();
    nrm.setXYZ(i, n.x, n.y, n.z);
  }
  nrm.needsUpdate = true;
  return geo;
}

const CORE_PTT_KEYS = ['guohuai', 'fatong'];
const DEFERRED_PTT_KEYS = ['baila', 'nvzhen', 'yinxing', 'chuiliu', 'xuesong'];

/** Preload MIT ProcThreeTree v2.20.0 pilot species GLBs. Defers non-core 5 species at default spawn (coldOpt). */
export function preloadPttSpecies(base = '') {
  if (!PTT_ON || typeof fetch !== 'function') return Promise.resolve(_pttAssets);
  if (_pttPromise) return _pttPromise;
  const pfx = base && !base.endsWith('/') ? base + '/' : (base || '');
  const loader = new GLTFLoader();
  loader.setMeshoptDecoder(MeshoptDecoder);

  const loadOnePtt = (sp) => {
    const rel = PTT_SPECIES[sp];
    if (!rel || _pttAssets.has(sp)) return Promise.resolve();
    return loadGLBCached(loader, pfx + rel, { cache: false, retries: 2 }).then((gltf) => {
      try {
        gltf.scene.updateMatrixWorld(true);
        let trunkGeo = null, crownGeo = null, trunkMat = null, leafMat = null;
        gltf.scene.traverse((o) => {
          if (!o.isMesh || !o.geometry) return;
          const nm = (o.name || o.parent?.name || '').toLowerCase();
          const m = Array.isArray(o.material) ? o.material[0] : o.material;
          const isLeaf = nm.includes('crown') || nm.includes('leaf') || m?.alphaTest > 0 || /leaf/i.test(m?.name || '');
          const g = o.geometry.clone();
          for (const attrName of ['position', 'normal', 'uv']) {
            const srcA = g.attributes[attrName];
            if (!srcA) continue;
            if (srcA.isInterleavedBufferAttribute || srcA.normalized || !(srcA.array instanceof Float32Array)) {
              const itemSize = srcA.itemSize, out = new Float32Array(srcA.count * itemSize);
              for (let i = 0; i < srcA.count; i++) for (let c = 0; c < itemSize; c++) {
                out[i * itemSize + c] = c === 0 ? srcA.getX(i) : c === 1 ? srcA.getY(i) : c === 2 ? srcA.getZ(i) : srcA.getW(i);
              }
              g.setAttribute(attrName, new THREE.BufferAttribute(out, itemSize));
            }
          }
          g.applyMatrix4(o.matrixWorld);
          g.computeBoundingBox();
          g.computeBoundingSphere();
          if (isLeaf && !crownGeo) {
            crownGeo = softenCrownNormals(g, 0.45);
            leafMat = m.clone();
            leafMat.alphaTest = LEAF_AT || 0.42;
            leafMat.transparent = false;
            leafMat.depthWrite = true;
            leafMat.side = THREE.DoubleSide;
            leafMat.roughness = 0.80;
            leafMat.metalness = 0.0;
          } else if (!trunkGeo) {
            trunkGeo = g;
            trunkMat = m.clone();
            trunkMat.roughness = 0.90;
            trunkMat.metalness = 0.0;
          }
        });
        if (trunkGeo && crownGeo && trunkMat && leafMat) {
          const box = trunkGeo.boundingBox.clone().union(crownGeo.boundingBox);
          const H = box.max.y - box.min.y;
          if (Number.isFinite(H) && H >= 2 && H <= 25) {
            trunkGeo.userData.shared = true;
            crownGeo.userData.shared = true;
            _pttAssets.set(sp, { trunkGeo, crownGeo, trunkMat, leafMat });
            if (!V2_STATS.ptt.loaded.includes(sp)) V2_STATS.ptt.loaded.push(sp);
          } else {
            console.warn('veg2 ptt rejected bad bounds:', sp, H);
          }
        }
      } catch (err) {
        console.warn('veg2 ptt parse failed:', sp, err);
      }
    }).catch((err) => {
      console.warn('veg2 ptt load failed:', sp, err);
    });
  };

  let deferredStarted = false;
  const loadDeferredPtt = () => {
    if (deferredStarted) return;
    deferredStarted = true;
    Promise.resolve(MeshoptDecoder.ready).then(() => Promise.all(DEFERRED_PTT_KEYS.map(loadOnePtt)));
  };
  if (typeof window !== 'undefined') window.__yhUnlockPtt = loadDeferredPtt;

  const isDefaultSpawn = Q.get('coldopt') !== '0' && !Q.get('spot') && !Q.get('shot');
  const eagerKeys = isDefaultSpawn ? CORE_PTT_KEYS : Object.keys(PTT_SPECIES);
  _pttPromise = Promise.resolve(MeshoptDecoder.ready).then(() => Promise.all(eagerKeys.map(loadOnePtt))).then(() => {
    if (isDefaultSpawn && typeof window !== 'undefined' && typeof setInterval !== 'undefined') {
      const iv = setInterval(() => {
        if (deferredStarted) { clearInterval(iv); return; }
        const p = window.__yhCam?.position || window.__yhPos;
        if (p && Math.hypot(p.x || 0, p.z || 0) >= 60) {
          clearInterval(iv);
          loadDeferredPtt();
        }
      }, 800);
    }
    return _pttAssets;
  });
  return _pttPromise;
}

// pv2 target heights (park_veg_v2_meta.json target_height_m) — pv2 placement scales were tuned against these
export const PV2_H = { 've.guohuai': 8.5, 've.baila': 8.0, 've.fatong': 9.5, 've.nvzhen_tree': 6.5, 've.chuiliu': 7.5, 've.yinxing': 8.5, 've.xuesong': 9.0 };
// slot → species key + age choice (the preset whose height is closest to pv2's target) + near switch distance
const SLOT_SP = {
  've.fatong': { sp: 'fatong', ages: { young: 6.5, mature: 15 } },
  've.baila': { sp: 'baila' }, 've.nvzhen_tree': { sp: 'nvzhen' },
  've.yinxing': { sp: 'yinxing', ages: { young: 6.5, mature: 13 } },
  've.chuiliu': { sp: 'chuiliu', ages: { young: 5.5, mature: 11 } },
  've.xuesong': { sp: 'xuesong', ages: { young: 5.5, mature: 15 } },
};
export const pickAge = (slot, targetH) => { const a = SLOT_SP[slot]?.ages; if (!a) return null;
  return Math.abs(a.young - targetH) <= Math.abs(a.mature - targetH) ? 'young' : 'mature'; };

const _kits = new Map();
// a material shared by a park kit and a city kit (cached build species, the pv2 glb) is dithered once only (a second wrap would redeclare vFtD)
const dn = (m, key, near, o = null) => (m.userData.ftGate ? m : ditherNear(m, key, near, o));
const _cityG = () => new THREE.Color(1 - 0.12 * (CITY_CROWN.sat - 1), 1, 1 - 0.3 * (CITY_CROWN.sat - 1)).multiplyScalar(CITY_CROWN.lum);
const tintOf = (c) => new THREE.Color().setHSL(c[0], c[1], c[2]);
/** procedural near tree + baked impostor for a species preset; cached per (species, age, near). */
export function treeKit(sp, age, renderer, near = null, { city = false } = {}) {   // city: cityassembler street trees → CITY_CROWN (fuller, greener)
  const big = age === 'mature' && sp !== 'baila' && sp !== 'nvzhen';
  near = near ?? (big ? Math.min(BIG_NEAR, FT_NEAR) : FT_NEAR);
  if (PTT_ON && _pttAssets.has(sp)) return pttGlbKit(_pttAssets.get(sp), sp, renderer, near, { city });
  const key = sp + '|' + (age || '-') + '|' + near + (city ? '|city' : ''); if (_kits.has(key)) return _kits.get(key);
  const FAT = sp === 'fatong', T6 = sp === 'xuesong' || sp === 'chuiliu' || sp === 'yinxing';
  let N = speciesTree(sp, null, { age: age || 'mature', season: TREE_SEASON, cardsMul: city ? CITY_CROWN.dense : 1 });
  if (city) { N = { ...N };   // build species (fatong / trees6) are cached objects shared with the park kit → never mutate them
    N.crown = fullerCrown(N.crown.clone(), CITY_CROWN.scale); N.box = N.trunk.boundingBox ? N.trunk.boundingBox.clone().union(N.crown.boundingBox) : N.box.clone().union(N.crown.boundingBox);
    N.crownCentre = N.crown.boundingBox.getCenter(new THREE.Vector3()); }
  const tint = FAT || T6 ? new THREE.Color(1, 1, 1) : tintOf(city ? cityTint(N.colour) : N.colour);
  const t0 = performance.now();
  const I = bakeImpostor({ trunk: N.trunk, crown: N.crown, crownMap: N.crownMat.map, crownBakeMat: N.crownBakeMat, barkBakeMat: T6 ? N.barkBakeMat() : undefined,
    barkColor: N.barkAvg || N.trunkMat.color, tint, box: N.box, crownCentre: N.crownCentre, coverageMips: T6 ? (TREES6_FAR[sp] || {}).coverageMips : (city && CITY_CROWN.dense > 1 ? 0.5 : undefined), diag: city && !!(CITY_FAR && CITY_FAR.diag) }, renderer);
  V2_STATS.bakeMs += performance.now() - t0; V2_STATS.atlasBytes += I.bytes;
  const fm0 = I.mat.clone();
  if (FAT) fatongFar(fm0, I.geo); else if (T6) trees6Far(fm0, I.geo, TREES6_FAR_GAIN[sp], TREES6_FAR[sp] || {});
  const k = 'v2' + sp + (age || '') + TREE_SEASON + (city ? 'city' : '');
  const farMat = ditherFar(fm0, k + 'f', near, city ? cityOpt('far', I) : null); farMat.map = I.tex;   // city: far fill / grow / 3-D switch (?v2far=1 off)
  if (LEAF_AT && N.crownMat) N.crownMat.alphaTest = LEAF_AT;
  const crownMat = dn(N.crownMat, k + 'c', near, city ? cityOpt('near') : null); if (!FAT && !T6) crownMat.color.copy(tint);
  const trunkMat = dn(N.trunkMat, k + 't', near, city ? cityOpt('near') : null);
  const H = N.box.max.y - Math.min(0, N.box.min.y);
  const vc0 = (c, v) => FAT || T6 ? c.setRGB(0.94 + 0.12 * v, 0.97 + 0.06 * (1 - v), 0.93 + 0.08 * v) : c.setRGB(0.92 + 0.16 * v, 0.95 + 0.1 * (1 - v), 0.9 + 0.1 * v);
  // city (fatong: white bake tint, hue in its cards) → instance colour pulled greener by the same saturation gain
  const vc = city && FAT && CITY_CROWN.sat !== 1 ? (c, v) => vc0(c, v).multiply(_cityG()) : vc0;
  const tris = (g) => (g.index ? g.index.count : g.attributes.position.count) / 3;
  const K = { sp, age, near, N, I, farMat, crownMat, trunkMat, H, vc, noRecvFar: !!(TREES6_FAR[sp] || {}).noRecv,
    trisNear: tris(N.trunk) + tris(N.crown) };
  _kits.set(key, K); return K;
}

/** MIT ProcThreeTree v2.20.0 GLB kit (7 Yuncheng flagship species) with species-tuned far impostor sharpness + dither LOD. */
export function pttGlbKit(asset, sp, renderer, near = FT_NEAR, { city = false } = {}) {
  const key = 'ptt|' + sp + '|' + near + (city ? '|city' : ''); if (_kits.has(key)) return _kits.get(key);
  if (!asset?.trunkGeo || !asset?.crownGeo) return null;
  const cfg = PTT_IMP_CFG[sp] || { coverageMips: 0.40, bakeAt: 0.44, farAt: 0.48, skipFill: false };
  const trunkGeo = asset.trunkGeo;
  const crownGeo = city ? fullerCrown(asset.crownGeo.clone(), sp === 'chuiliu' ? 1.02 : 1.05) : asset.crownGeo;
  trunkGeo.computeBoundingBox(); crownGeo.computeBoundingBox();
  const box = trunkGeo.boundingBox.clone().union(crownGeo.boundingBox);
  const map = asset.leafMat?.map || null;
  const crownBakeMat = new THREE.MeshStandardMaterial({
    map,
    alphaTest: cfg.bakeAt,
    side: THREE.DoubleSide,
    color: new THREE.Color(1, 1, 1),
    roughness: 0.85,
    metalness: 0.0,
  });
  const t0 = performance.now();
  const I = bakeImpostor({
    trunk: trunkGeo,
    crown: crownGeo,
    crownMap: map,
    crownBakeMat,
    barkColor: new THREE.Color(0x6b5f51),
    tint: null,
    box,
    crownCentre: crownGeo.boundingBox.getCenter(new THREE.Vector3()),
    coverageMips: cfg.coverageMips,
    diag: city && !cfg.skipFill && !!(CITY_FAR && CITY_FAR.diag),
  }, renderer);
  V2_STATS.bakeMs += performance.now() - t0; V2_STATS.atlasBytes += I.bytes;
  // Sharpen drooping willow far impostor by omitting aggressive puffball fill bias/expansion
  const farOpt = city ? (cfg.skipFill ? { d3: CITY_FAR?.d3 } : cityOpt('far', I)) : null;
  const farMat = ditherFar(I.mat.clone(), 'v2ptt' + sp + (city ? 'city' : '') + 'f', near, farOpt);
  farMat.map = I.tex;
  farMat.alphaTest = cfg.farAt;
  const crownMat = dn(asset.leafMat, 'v2ptt' + sp + 'c', near, city ? cityOpt('near') : null);
  const trunkMat = dn(asset.trunkMat, 'v2ptt' + sp + 't', near, city ? cityOpt('near') : null);
  const N = { trunk: trunkGeo, crown: crownGeo };
  const tris = (g) => (g.index ? g.index.count : g.attributes.position.count) / 3;
  const K = {
    sp, age: 'ptt', near, N, I, farMat, crownMat, trunkMat,
    H: box.max.y - Math.min(0, box.min.y), ptt: true,
    vc: (c, v) => c.setRGB(0.93 + 0.14 * v, 0.96 + 0.08 * (1 - v), 0.91 + 0.10 * v),
    trisNear: tris(N.trunk) + tris(N.crown),
  };
  _kits.set(key, K); return K;
}

/** the pv2 国槐 glb as the near tree + our impostor baked from it (pv2 materials kept near, dithered). */
export function pv2GlbKit(asset, slot, renderer, near = FT_NEAR, { city = false } = {}) {
  const key = 'pv2|' + slot + '|' + near + (city ? '|city' : ''); if (_kits.has(key)) return _kits.get(key);
  if (!asset?.trunkGeo || !asset?.crownGeo) return null;
  if (city) asset = { ...asset, crownGeo: fullerCrown(asset.crownGeo.clone(), CITY_CROWN.scale) };   // city street 国槐: crown ×1.15 (glb cards, no extra cards)
  const map = asset.leafMat?.map || asset.leafMat?.userData?.map || null;
  asset.trunkGeo.computeBoundingBox(); asset.crownGeo.computeBoundingBox();
  const box = asset.trunkGeo.boundingBox.clone().union(asset.crownGeo.boundingBox);
  const tintArr = asset.grade?.tint || [1.05, 1.02, 0.95];
  const bakeMul = tintArr[0] > 1.5 ? 0.36 : 0.95;
  // bake the crown with a plain alpha-tested material carrying the slot's albedo tint (main 6ade80b: ProcThreeTree normal albedo vs legacy dark AI card)
  const crownBakeMat = new THREE.MeshStandardMaterial({ map, alphaTest: 0.45, side: THREE.DoubleSide, color: new THREE.Color(tintArr[0] * bakeMul, tintArr[1] * bakeMul, tintArr[2] * bakeMul) });
  if (city) crownBakeMat.color.multiply(_cityG());
  const t0 = performance.now();
  const I = bakeImpostor({ trunk: asset.trunkGeo, crown: asset.crownGeo, crownMap: map, crownBakeMat, barkColor: new THREE.Color(0x6b6256), tint: null, box,
    crownCentre: asset.crownGeo.boundingBox.getCenter(new THREE.Vector3()), coverageMips: city && CITY_CROWN.dense > 1 ? 0.5 : undefined, diag: city && !!(CITY_FAR && CITY_FAR.diag) }, renderer);
  V2_STATS.bakeMs += performance.now() - t0; V2_STATS.atlasBytes += I.bytes;
  const farMat = ditherFar(I.mat.clone(), 'v2pv' + slot + (city ? 'city' : '') + 'f', near, city ? cityOpt('far', I) : null); farMat.map = I.tex;
  const crownMat = dn(asset.leafMat, 'v2pv' + slot + 'c', near), trunkMat = dn(asset.trunkMat, 'v2pv' + slot + 't', near);
  const N = { trunk: asset.trunkGeo, crown: asset.crownGeo };
  const tris = (g) => (g.index ? g.index.count : g.attributes.position.count) / 3;
  const K = { sp: slot, age: 'pv2', near, N, I, farMat, crownMat, trunkMat, H: box.max.y - Math.min(0, box.min.y), pv2: true,
    vc: (c) => { c.setRGB(0.92 + Math.random() * 0.18, 0.93 + Math.random() * 0.16, 0.88 + Math.random() * 0.14); return city ? c.multiply(_cityG()) : c; }, trisNear: tris(N.trunk) + tris(N.crown) };
  _kits.set(key, K); return K;
}

/** veg-integrate round 6: THE 国槐 under ?veg2 — our procedural city 国槐 (fartree.js nearTree + its baked impostor, the crowns tuned in the
 *  42bde72 rounds), the same tree the city tiles plant. Used for cityassembler pit 国槐, parkveg ve.guohuai and the v2map pools, so two
 *  different 国槐 never stand side by side. main's ProcThreeTree ve_guohuai.glb stays in use only under ?veg2=0 (pv2GlbKit kept for ?v2pvgh=1). */
export function ftKit(renderer = null) {
  if (_kits.has('ft|guohuai')) return _kits.get('ft|guohuai');
  const N0 = nearTree(), I = impostor(renderer), nm = nearMaterials(), farMat = farMaterial(renderer), [h, s, l] = N0.colour;
  I.geo.userData.shared = true; N0.trunk.userData.shared = true; N0.crown.userData.shared = true;
  const tris = (g) => (g.index ? g.index.count : g.attributes.position.count) / 3;
  const K = { sp: 'guohuai', age: 'ft', near: FT_NEAR, N: { trunk: N0.trunk, crown: N0.crown }, I, farMat, crownMat: nm.crown, trunkMat: nm.trunk,
    H: N0.box.max.y - Math.min(0, N0.box.min.y), ft: true,
    vc: (c, v) => farColour(c, v),                                                              // far: white × variant (tint is in the bake), as city.js
    vcNear: (c, v) => c.setHSL(h + (v - 0.5) * 0.03, s, l * (0.9 + 0.2 * v)),                   // near crown: city 国槐 tint, as fartree nearPool
    trisNear: tris(N0.trunk) + tris(N0.crown) };
  _kits.set('ft|guohuai', K); return K;
}

const _M = new THREE.Matrix4(), _q = new THREE.Quaternion(), _p = new THREE.Vector3(), _s = new THREE.Vector3(), _Y = new THREE.Vector3(0, 1, 0), _c = new THREE.Color();
// streets that own their frontage (gujie.js) veto trees at the source — the near pools refill themselves, so hiding afterwards cannot work
const clearPts = (pts) => { const f = globalThis.__yhStreetClear, fo = globalThis.__yhOuterRoadTreeClear; return (f || fo) ? pts.filter(([x, , z]) => !(f && f(x, z)) && !(fo && fo(x, z))) : pts; };
function matsOf(K, pts, mul) {
  const n = pts.length, allM = new Float32Array(n * 16), allC = new Float32Array(n * 3), allCn = K.vcNear ? new Float32Array(n * 3) : allC;
  pts.forEach(([x, y, z, yaw, sc], i) => { const f = sc * mul, v = (i * 0.618034) % 1; _q.setFromAxisAngle(_Y, yaw); _M.compose(_p.set(x, y, z), _q, _s.set(f, f, f)); _M.toArray(allM, i * 16);
    K.vc(_c, v); allC[i * 3] = _c.r; allC[i * 3 + 1] = _c.g; allC[i * 3 + 2] = _c.b;
    if (K.vcNear) { K.vcNear(_c, v); allCn[i * 3] = _c.r; allCn[i * 3 + 1] = _c.g; allCn[i * 3 + 2] = _c.b; } });
  return { allM, allC, allCn };   // allCn: near-crown colours (ftKit: tint per instance; others = allC)
}
/** one site's trees: far impostors for all (1 draw) + near trunk / crown pool (2 draws) refilled around the camera. */
export function treeGroup(K, pts, camera, { mul = 1, name = 'veg2-trees' } = {}) {
  pts = clearPts(pts);
  const n = pts.length, g = new THREE.Group(); g.name = name; if (!n) return g;
  const { allM, allC, allCn } = matsOf(K, pts, mul);
  const far = new THREE.InstancedMesh(K.I.geo, K.farMat, n); far.instanceMatrix.array.set(allM); far.instanceColor = new THREE.InstancedBufferAttribute(allC.slice(), 3);
  far.castShadow = true; far.receiveShadow = !K.noRecvFar; far.userData.noAO = true; far.name = name + '-far'; far.computeBoundingSphere();
  const it = new THREE.InstancedMesh(K.N.trunk, K.trunkMat, n), ic = new THREE.InstancedMesh(K.N.crown, K.crownMat, n);
  ic.instanceColor = new THREE.InstancedBufferAttribute(allCn.slice(), 3);
  for (const m of [it, ic]) { m.castShadow = m.receiveShadow = true; m.name = name + '-near'; }
  ic.userData.noAO = true; g.add(far, it, ic);
  attachPool([it, ic], allM, allCn, camera, K.near);
  g.userData.veg2 = { trees: n, near: K.near, trisNear: K.trisNear, sp: K.sp, age: K.age };
  return g;
}

// ── topiary balls, instanced: one shell of sprig cards per kind (from topiary.js makeBall) copied onto every ball within BALL_FAR,
//    a dark core sphere under the near shells, and the far ellipsoid (mean leaf colour) beyond — 3 draws per kind, not 2 per ball ──
let _topi = null;
async function topiaryMod() { return (_topi ||= import('./topiary.js')); }
const _balls = new Map();
async function ballKit(kind) {
  if (_balls.has(kind)) return _balls.get(kind);
  const { makeBall, BALL_FAR, BALLS } = await topiaryMod();
  const lod = makeBall(kind, 3), near = lod.levels[0].object, farMesh = lod.levels[1].object;
  let cards = null, core = null; near.traverse(o => { if (o.isInstancedMesh) cards = o; else if (o.isMesh) core = o; });
  const n = cards.count, loc = cards.instanceMatrix.array.slice(0, n * 16), col = cards.instanceColor.array.slice(0, n * 3);
  if (LEAF_AT) cards.material.alphaTest = LEAF_AT;
  const coreLocal = new THREE.Matrix4().compose(core.position, core.quaternion, core.scale);
  const K = { kind, far: BALL_FAR, cards, loc, col, n, core, coreLocal, farMesh, B: BALLS[kind], tris: n * 2 };
  _balls.set(kind, K); return K;
}
export async function ballGroup(kind, pts, camera, { mul = 1, maxNear = 48 } = {}) {
  const K = await ballKit(kind), g = new THREE.Group(); g.name = 'veg2-topiary-' + kind; if (!pts.length) return g;
  const n = pts.length, all = pts.map(([x, y, z, yaw, sc]) => { _q.setFromAxisAngle(_Y, yaw); return new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), _q.clone(), new THREE.Vector3(sc * mul, sc * mul, sc * mul)); });
  const farMat = ditherFar(K.farMesh.material.clone(), 'v2ball' + kind + 'f', K.far);
  const far = new THREE.InstancedMesh(K.farMesh.geometry, farMat, n); all.forEach((m, i) => far.setMatrixAt(i, m)); far.castShadow = far.receiveShadow = true; far.computeBoundingSphere();
  const shellMat = dn(K.cards.material, 'v2ball' + kind + 'c', K.far);   // kit material shared by every ball group → wrap once (a 2nd wrap redeclares vFtD)
  const shell = new THREE.InstancedMesh(K.cards.geometry, shellMat, K.n * maxNear); shell.count = 0; shell.frustumCulled = false; shell.castShadow = shell.receiveShadow = true; shell.userData.noAO = true;
  const C = new Float32Array(K.n * maxNear * 3); for (let k = 0; k < maxNear; k++) C.set(K.col, k * K.n * 3); shell.instanceColor = new THREE.InstancedBufferAttribute(C, 3);
  const core = new THREE.InstancedMesh(K.core.geometry, dn(K.core.material, 'v2ball' + kind + 'k', K.far), maxNear); core.count = 0; core.frustumCulled = false; core.castShadow = core.receiveShadow = true;
  g.add(far, shell, core);
  // the kit's geometries / near materials are shared by every ball group (parkveg, cityassembler islands): a cell dispose must not free them
  for (const x of [K.farMesh.geometry, K.cards.geometry, K.core.geometry, shellMat, core.material]) x.userData.shared = true;
  // round 6: the per-frame refill stops when the group is released (cityassembler cell unload → disposeCellGroup → veg2Release)
  let dead = false; g.userData.veg2Release = () => { dead = true; };
  const A = new THREE.Matrix4(), B = new THREE.Matrix4(), out = shell.instanceMatrix.array, R = K.far + 6; let last = null;
  const tick = () => { if (dead) return; const p = camera.position;
    if (!last || Math.hypot(p.x - last.x, p.z - last.z) >= 1.5) { last = p.clone(); let c = 0, k = 0;
      for (const m of all) { const e = m.elements; if ((e[12] - p.x) ** 2 + (e[14] - p.z) ** 2 > R * R || k >= maxNear) continue;
        for (let i = 0; i < K.n; i++) { B.fromArray(K.loc, i * 16).premultiply(m); B.toArray(out, (c + i) * 16); } c += K.n;
        A.multiplyMatrices(m, K.coreLocal); core.setMatrixAt(k, A); k++; }
      shell.count = c; core.count = k; shell.instanceMatrix.needsUpdate = true; core.instanceMatrix.needsUpdate = true;
      V2_STATS.slots['topiary-' + kind] = { balls: n, near: k }; }
    requestAnimationFrame(tick); };
  tick();
  return g;
}

// ── 麦冬: a pv2 clump point becomes a small patch of our procedural clumps (maidong.js pitClumps without a trunk hole) ──
export async function maidongGroup(pts, camera, renderer) {
  const { makeMaidong, pitClumps } = await import('./maidong.js'); const cl = [];
  pts.forEach(([x, y, z, yaw, sc], i) => { for (const c of pitClumps(x, y, z, 0.95 * sc, 0, 101 + i, yaw)) cl.push(c); });
  const MDG = makeMaidong({ clumps: cl, camera, renderer });
  const loop = () => { MDG.update(); requestAnimationFrame(loop); }; requestAnimationFrame(loop);
  V2_STATS.slots['ve.maidong'] = { points: pts.length, clumps: cl.length };
  return MDG.group;
}

// ── 芦苇 / 碱蓬: every source (pv2 wetland slots, yctex reed / 碱蓬 card points) is queued and built as ONE saltmarsh instance ──
const SMQ = { jp: [], lw: [] };
const h1 = (a) => { const x = Math.sin(a * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };
/** pv2 reed clump point (clump ≈ 2.2 m × scale) → one saltmarsh reed clump (culms within ~0.45 m). */
export function queueReed(x, y, z, sc = 1, seed = 1) {
  const n = 9 + Math.floor(h1(seed) * 8), r = 0.32 + 0.14 * h1(seed + 1), Hc = 1.5 * sc * (0.85 + 0.3 * h1(seed + 2)), lean = h1(seed + 3) * 6.2832, culms = []; let Hm = 0;
  for (let k = 0; k < n; k++) { const a = h1(seed * 13 + k) * 6.2832, rr = r * Math.sqrt(h1(seed * 17 + k)), H = Hc * (0.7 + 0.35 * h1(seed * 19 + k)) * (1 - 0.25 * rr / r);
    culms.push([x + Math.cos(a) * rr, y, z + Math.sin(a) * rr, h1(seed * 23 + k), H, lean + (h1(seed * 29 + k) - 0.5) * 1.2]); Hm = Math.max(Hm, H); }
  SMQ.lw.push({ x, y, z, r, H: Hm, culms, seed: h1(seed + 7) });
}
/** pv2 碱蓬 point (0.55 m bush × scale) → a small patch of 6–11 plants within ~0.5 m; zone = 0 inland … 1 brine (red in autumn). */
export function queueSuaeda(x, y, z, sc = 1, seed = 1, zone = 0.6) {
  const n = 6 + Math.floor(h1(seed) * 6);
  for (let k = 0; k < n; k++) { const a = h1(seed * 31 + k) * 6.2832, rr = 0.5 * Math.sqrt(h1(seed * 37 + k));
    SMQ.jp.push([x + Math.cos(a) * rr, y, z + Math.sin(a) * rr, h1(seed * 41 + k), sc * (0.75 + 0.5 * h1(seed * 43 + k)), Math.min(1, Math.max(0, zone + (h1(seed * 47 + k) - 0.5) * 0.3))]); }
}
let _sm = null;
export async function flushSaltmarsh(scene, camera, renderer) {
  if (_sm || (!SMQ.jp.length && !SMQ.lw.length)) return _sm;
  const { makeSaltmarsh } = await import('./saltmarsh.js');
  _sm = makeSaltmarsh({ jp: SMQ.jp, lw: SMQ.lw, camera, renderer }); scene.add(_sm.group);
  const loop = () => { _sm.update(); requestAnimationFrame(loop); }; requestAnimationFrame(loop);
  V2_STATS.slots.saltmarsh = { jp: SMQ.jp.length, lwClumps: SMQ.lw.length, bakeMs: _sm.stats.bakeMs };
  return _sm;
}

// ── parkveg.js slot builders ──
export function parkSlotBuilders({ camera, renderer, prototypes }) {
  const B = new Map();
  const treeSlot = (slot) => async (root, pts) => {
    // park / plaza / bank sites (钟楼广场, park clusters, 盐湖东岸): the MATURE preset (old trees), scaled to pv2's target height → near ≤ BIG_NEAR m;
    // white-wax / privet have one preset. City street swap (cityassembler) picks the preset closest to the street height instead (pickAge).
    const age = SLOT_SP[slot].ages ? 'mature' : null, K = treeKit(SLOT_SP[slot].sp, age, renderer);
    const mul = Math.min(1.35, Math.max(0.6, PV2_H[slot] / K.H));
    root.add(treeGroup(K, pts, camera, { mul, name: 'veg2-' + slot }));
    V2_STATS.slots[slot] = { trees: pts.length, sp: K.sp, age: K.age, near: K.near, mul: +mul.toFixed(2), trisNear: K.trisNear };
  };
  for (const s of Object.keys(SLOT_SP)) B.set(s, treeSlot(s));
  B.set('ve.guohuai', async (root, pts) => { const K = (PTT_ON && _pttAssets.has('guohuai')) ? pttGlbKit(_pttAssets.get('guohuai'), 'guohuai', renderer, Math.min(BIG_NEAR, FT_NEAR)) : (PV2GH ? pv2GlbKit(prototypes?.bySlot?.get('ve.guohuai'), 've.guohuai', renderer) : ftKit(renderer));   // round 6 / ptt wave2: one 国槐
    if (!K) return false; const mul = K.pv2 ? 1 : Math.min(1.35, Math.max(0.6, PV2_H['ve.guohuai'] / K.H));
    root.add(treeGroup(K, pts, camera, { mul, name: 'veg2-ve.guohuai' })); V2_STATS.slots['ve.guohuai'] = { trees: pts.length, kit: K.ptt ? 'ptt' : (K.ft ? 'ft' : 'pv2glb'), near: K.near, mul: +mul.toFixed(2) }; });
  // pv2 shrub (1.0–1.1 m crown, placed with +0.56 m lift in planters) → clipped balls of the same species family
  const ball = (kind) => async (root, pts) => root.add(await ballGroup(kind, pts, camera, { mul: 0.95 }));
  B.set('ve.hongye_shinan', ball('hongye_shinan'));
  B.set('ve.jinsen_nvzhen', ball('jinye_nvzhen'));
  B.set('ve.maidong', async (root, pts) => root.add(await maidongGroup(pts, camera, renderer)));
  B.set('ve.luwei', async (root, pts) => { pts.forEach(([x, y, z, , sc], i) => queueReed(x, y + 0.3, z, sc, 1 + i)); V2_STATS.slots['ve.luwei'] = { points: pts.length }; });
  B.set('ve.jianpeng', async (root, pts) => { pts.forEach(([x, y, z, , sc], i) => queueSuaeda(x, y, z, sc, 501 + i)); V2_STATS.slots['ve.jianpeng'] = { points: pts.length }; });
  return B;
}

// ── cityassembler street trees: per-cell far impostors + one global near pool per species ──
const _fr = new THREE.Frustum(), _PM = new THREE.Matrix4(), _sph = new THREE.Sphere();
export class CityPool {
  constructor(K, camera, root, max = 260, { merged = false } = {}) {
    this.K = K; this.sets = new Map(); this.dirty = true; this.last = null;
    // v2map merged far: every registered set (cityassembler cells + city.js tiles) in ONE far mesh per species (1 draw total, not 1 per cell)
    this.merged = merged; this.root = root; this.far = null; this.farCap = 0; this.farDirty = false;
    const it = this.it = new THREE.InstancedMesh(K.N.trunk, K.trunkMat, max), ic = this.ic = new THREE.InstancedMesh(K.N.crown, K.crownMat, max);
    ic.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(max * 3), 3);
    for (const m of [it, ic]) { m.count = 0; m.visible = false; m.frustumCulled = false; m.castShadow = m.receiveShadow = true; m.name = 'veg2-city-near'; root.add(m); }
    ic.userData.noAO = true; this.max = max;
    const R = K.near + Math.min(8, K.near * 0.2);
    const tick = () => { const p = camera.position;
      if (this.dirty || !this.last || Math.hypot(p.x - this.last.x, p.y - this.last.y, p.z - this.last.z) >= 2) { this.dirty = false; this.last = p.clone(); let k = 0;
        if (p.y <= 105) {
          for (const { m, c, cn, n } of this.sets.values()) for (let i = 0; i < n && k < max; i++) { if (cityD2(m[i * 16 + 12] - p.x, m[i * 16 + 13] - p.y, m[i * 16 + 14] - p.z) > R * R) continue;   // 3-D under CITY_FAR.d3 (matches the switch)
            it.instanceMatrix.array.set(m.subarray(i * 16, i * 16 + 16), k * 16); ic.instanceMatrix.array.set(m.subarray(i * 16, i * 16 + 16), k * 16); ic.instanceColor.array.set((cn || c).subarray(i * 3, i * 3 + 3), k * 3); k++; }
        }
        it.count = ic.count = k; it.visible = ic.visible = k > 0; it.instanceMatrix.needsUpdate = ic.instanceMatrix.needsUpdate = ic.instanceColor.needsUpdate = true;
        V2_STATS.city[K.sp + (K.age || '')] = { ...(V2_STATS.city[K.sp + (K.age || '')] || {}), sets: this.sets.size, near: k, trisNear: K.trisNear }; }
      if (this.merged && !this.farDirty && this.far) {   // round 6: the merged far mesh is packed with what the camera can see → re-pack on a move / turn
        const q = camera.quaternion, L = this.farCam;
        if (!L || Math.hypot(p.x - L.x, p.y - L.y, p.z - L.z) >= 2 || Math.abs(q.dot(L.q)) < 0.99996 || camera.fov !== L.fov || camera.aspect !== L.aspect) this.farDirty = true; }
      if (this.farDirty) this.rebuildFar();
      requestAnimationFrame(tick); };
    this.camera = camera; tick();
  }
  /** build one cell's far mesh (1 draw) and register its matrices with the near pool; returns the mesh (dispose → remove(id)). */
  rebuildFar() {
    this.farDirty = false; let n = 0; for (const st of this.sets.values()) n += st.n;
    if (n > this.farCap) {
      if (this.far) { this.root.remove(this.far); this.far.dispose(); }
      this.farCap = Math.ceil(n * 1.3) + 64;
      const far = this.far = new THREE.InstancedMesh(this.K.I.geo, this.K.farMat, this.farCap);
      far.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(this.farCap * 3), 3);
      far.receiveShadow = !this.K.noRecvFar; far.castShadow = false; far.userData.noAO = true; far.frustumCulled = false; far.name = 'veg2-city-far'; this.root.add(far);
    }
    if (!this.far) return;
    // round 6 (tris ≤ main): the merged mesh has no per-cell bounds for three's culling, so it is culled here instead — only instances inside
    // the camera frustum (+6 m) and beyond the near pool's fully-near radius (the far cards are dithered away inside it) are packed
    const cam = this.camera, p = cam.position; cam.updateMatrixWorld(); _fr.setFromProjectionMatrix(_PM.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse));
    this.farCam = { x: p.x, y: p.y, z: p.z, q: cam.quaternion.clone(), fov: cam.fov, aspect: cam.aspect };
    const r0 = Math.max(0, this.K.near - Math.min(6, this.K.near * 0.15) - 4), r02 = r0 * r0, cr = this.K.H * 0.6, A = this.far.instanceMatrix.array, Cc = this.far.instanceColor.array;
    let k = 0; for (const st of this.sets.values()) { const m = st.m, c = st.c;
      for (let i = 0; i < st.n; i++) { const o = i * 16, x = m[o + 12], y = m[o + 13], z = m[o + 14];
        if (cityD2(x - p.x, y - p.y, z - p.z) < r02) continue;
        const sc = Math.hypot(m[o], m[o + 1], m[o + 2]); _sph.center.set(x, y + cr * sc, z); _sph.radius = cr * sc + 6;
        if (!_fr.intersectsSphere(_sph)) continue;
        for (let j = 0; j < 16; j++) A[k * 16 + j] = m[o + j]; Cc[k * 3] = c[i * 3]; Cc[k * 3 + 1] = c[i * 3 + 1]; Cc[k * 3 + 2] = c[i * 3 + 2]; k++; } }
    this.far.count = k; this.far.visible = k > 0; this.far.instanceMatrix.needsUpdate = this.far.instanceColor.needsUpdate = true;
    V2_STATS.city[this.K.sp + (this.K.age || '')] = { ...(V2_STATS.city[this.K.sp + (this.K.age || '')] || {}), far: k, farAll: n };
  }
  cell(id, list, mul) {
    list = clearPts(list);
    if (this.merged) { const { allM, allC, allCn } = matsOf(this.K, list, mul);
      this.sets.set(id, { m: allM, c: allC, cn: allCn, n: list.length }); this.dirty = this.farDirty = true;
      const ref = new THREE.Object3D(); ref.name = 'veg2-city-farref';
      const st = this.sets.get(id); ref.userData.veg2Release = () => { if (this.sets.get(id) === st) { this.sets.delete(id); this.dirty = this.farDirty = true; } };   // a rebuilt cell's newer set stays
      return ref; }
    const { allM, allC, allCn } = matsOf(this.K, list, mul), n = list.length;
    const far = new THREE.InstancedMesh(this.K.I.geo, this.K.farMat, n); far.instanceMatrix.array.set(allM); far.instanceColor = new THREE.InstancedBufferAttribute(allC, 3);
    far.receiveShadow = !this.K.noRecvFar; far.castShadow = false; far.userData.noAO = true; far.name = 'veg2-city-far'; far.computeBoundingSphere();
    this.sets.set(id, { m: allM, c: allC, cn: allCn, n }); this.dirty = true;
    far.userData.veg2Release = () => { this.sets.delete(id); this.dirty = true; };
    return far;
  }
}

// ── v2map: one shared species pool for cityassembler pits AND city.js tile trees (7 species, merged far, one near pool each) ──
const _SP7 = [null, 'fatong', 'baila', 'nvzhen', 'yinxing', 'chuiliu', 'xuesong'];
const _SLOT7 = ['ve.guohuai', 've.fatong', 've.baila', 've.nvzhen_tree', 've.yinxing', 've.chuiliu', 've.xuesong'];
const _pools7 = new Map();
// round 6 (tris ≤ main): the build species (法桐, trees6 银杏 / 垂柳 / 雪松) carry ~3–5k-tri near trees vs ~0.5k for 白蜡 / 女贞 — in the city
// pools they switch to their impostor at BIG_NEAR_CITY (26 m) instead of FT_NEAR (60 m)
export const CITY_HEAVY = new Set([1, 4, 5, 6]);
// ?v2hnear= (m, default 26): city-pool switch distance of these heavy species (park / plaza mature trees keep ?v2near = 38 m).
// 26 m (round-6 acceptance, SwiftShader list_city5): water_willow tris 4.06 M → 3.86 M (main 3.88 M), hedong 6.08 M → 5.97 M (main 6.07 M);
// ?v2hnear=38 = ae90979
export const BIG_NEAR_CITY = Math.min(FT_NEAR, (() => { try { return +(new URLSearchParams(location.search).get('v2hnear') || 46); } catch { return 46; } })());
// 白蜡 / 女贞 (~0.6–0.8k-tri near trees, 2× the city 国槐's 0.35k) at 45 m (?v2cnear=, default 45): with the tile trees now split into species
// (v2map) the city pools carry ~2× main's near trees on a street view, and their crowns also draw in every shadow cascade
export const CITY_NEAR_LIGHT = Math.min(FT_NEAR, (() => { try { return +(new URLSearchParams(location.search).get('v2cnear') || 45); } catch { return 45; } })());
export const cityNear = (idx) => (CITY_HEAVY.has(idx) ? BIG_NEAR_CITY : idx === 2 || idx === 3 ? (PTT_ON ? BIG_NEAR_CITY : CITY_NEAR_LIGHT) : null);
/** idx 0–6 (v2map SPECIES7) → { pool, K, scaleMul(targetH) } ; 0 = the pv2 国槐 glb kit (needs the parkveg prototype). */
export function cityPool7(idx, { renderer, camera, scene, proto = null, targetH = null }) {
  const slot = _SLOT7[idx], tH = targetH ?? PV2_H[slot] * 0.76;
  let e = _pools7.get(idx);
  if (!e) {
    const K = idx === 0
      ? ((PTT_ON && _pttAssets.has('guohuai')) ? pttGlbKit(_pttAssets.get('guohuai'), 'guohuai', renderer, BIG_NEAR_CITY, { city: true }) : (PV2GH ? pv2GlbKit(proto?.bySlot?.get(slot), slot, renderer, undefined, { city: true }) : ftKit(renderer)))
      : treeKit(_SP7[idx], pickAge(slot, tH), renderer, cityNear(idx), { city: true });
    if (!K) return null;
    K.I.geo.userData.shared = true; K.farMat.userData.shared = true;
    let root = scene.getObjectByName('veg2-city-pools'); if (!root) { root = new THREE.Group(); root.name = 'veg2-city-pools'; scene.add(root); }
    e = { K, pool: new CityPool(K, camera, root, 260, { merged: true }) }; _pools7.set(idx, e);
  }
  return { pool: e.pool, K: e.K, scaleMul: e.K.pv2 ? tH / PV2_H[slot] : tH / e.K.H };
}

// ── cityassembler hedges (master_plan `h`, 1–8 m segments along 小区 walls): the box core stays; hedge3 leaf-sprig cards are copied
//    onto the 2 m pieces within ±W m of the camera (1 draw, half density) ──
export async function cityHedge(root, camera, { W = 30, maxSegs = 64 } = {}) {
  const { hedgeStrip } = await import('./hedge3.js');
  const strip = hedgeStrip({ height: 0.92, width: 0.86, seg: 2, maxSegs, species: 'jinsen_nvzhen' })   /* wraps the 0.75 × 0.85 m box core */;
  if (LEAF_AT) strip.material.alphaTest = LEAF_AT;
  strip.name = 'veg2-city-hedge3'; strip.castShadow = false; strip.receiveShadow = true; strip.userData.noAO = true; root.add(strip);
  const segs = new Map(); let dirty = true, last = null;
  const tick = () => { const p = camera.position;
    if (dirty || !last || Math.hypot(p.x - last.x, p.z - last.z) >= 3) { dirty = false; last = p.clone(); const out = [];
      for (const list of segs.values()) for (const s of list) { const d2 = (s[0] - p.x) ** 2 + (s[2] - p.z) ** 2; if (d2 < W * W) out.push([d2, s]); }
      out.sort((a, b) => a[0] - b[0]); strip.userData.place(out.slice(0, maxSegs).map(o => o[1])); V2_STATS.city.hedge3 = { cells: segs.size, near: Math.min(out.length, maxSegs) }; }
    requestAnimationFrame(tick); };
  tick();
  return {
    // validH rows: [ax, ya, az, bx, yb, bz, yaw(atan2(dx, dz)), pitch, len] → 2 m pieces, local +X along the segment
    add(id, rows) { const list = [];
      for (const [ax, ya, az, bx, yb, bz] of rows) { const L = Math.hypot(bx - ax, bz - az), k = Math.max(1, Math.round(L / 2)), yaw = Math.atan2(-(bz - az), bx - ax);
        for (let j = 0; j < k; j++) { const t = (j + 0.5) / k; list.push([ax + (bx - ax) * t, ya + (yb - ya) * t, az + (bz - az) * t, yaw]); } }
      segs.set(id, list); dirty = true; },
    remove(id) { if (segs.delete(id)) dirty = true; },
  };
}
