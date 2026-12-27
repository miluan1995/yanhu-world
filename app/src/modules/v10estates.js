// V10 community estates streamer (?v10=0 off, needs ?sl=1).
// Loads optimized MIT PBR + Emissive 4x4 semantic atlasGLBs converted from V10 packages,
// deduplicates overlapping S4 outer high-rises via window.__v10ExcludeS4, clears underlying
// city_p/district generic boxes per-building, and grounds each building on exact terrain height.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { registerClearZones, clearGenericBoxes, getAllClearZones } from '../core/spot_registry.js';
import { initV10Courtyards } from './v10courtyard.js';
import { mergeCommunityLod, syncMergedLodHeights } from '../core/mesh_batch.js';
import { computeCommunityInnerHull } from '../core/v10_hull.js';
import { loadGLBCached } from '../core/json_cache.js';

const V10_OPT = (() => {
  try {
    return typeof location !== 'undefined' ? new URLSearchParams(location.search).get('v10opt') !== '0' : true;
  } catch {
    return true;
  }
})();
const V10_YARD_CLEAR_ON = (() => {
  try {
    return typeof location !== 'undefined' ? new URLSearchParams(location.search).get('v10yardclear') !== '0' : true;
  } catch {
    return true;
  }
})();

const V10_QUAD_ON = (() => {
  try {
    return typeof location !== 'undefined' ? new URLSearchParams(location.search).get('v10quad') !== '0' : true;
  } catch {
    return true;
  }
})();

const MAP_FIX = (() => {
  try {
    return typeof location !== 'undefined' ? new URLSearchParams(location.search).get('mapfix') !== '0' : true;
  } catch {
    return true;
  }
})();

const STREAM_IN_DIST = MAP_FIX ? 2300 : (V10_OPT ? (V10_QUAD_ON ? 1750 : 2200) : 2600);
const STREAM_OUT_DIST = MAP_FIX ? 2750 : (V10_OPT ? (V10_QUAD_ON ? 2150 : 2650) : 3100);
const YARD_IN_DIST = V10_OPT ? 480 : 650;
const YARD_OUT_DIST = V10_OPT ? 640 : 900;
const LOD1_DIST = V10_OPT && V10_QUAD_ON ? 340 : 420;
const LOD0_LAZY_DIST = 420;
const CULL_DIST = MAP_FIX ? 2400 : (V10_OPT ? (V10_QUAD_ON ? 1680 : 2100) : 2400);
const MAX_ACTIVE = MAP_FIX ? 14 : Infinity;
const UNMOUNT_CAP = MAP_FIX ? 16 : Infinity;
const V10_SHADOW_DIST = 340;
const NIGHT_EMISSIVE_MAX = 2.4;

// Verified legacy city_p boxes poking inside V10 courtyard lawns (clearGenericBoxes never touches V10EstatesRoot)
const V10_COURTYARD_CLEAR_ZONES = [
  { id: 'v10c01_courtyard_box', commId: 'v10c01', cx: -278, cz: -4828, hx: 52, hz: 46 },
  { id: 'v10c02_courtyard_box', commId: 'v10c02', cx: -2225, cz: -5818, hx: 52, hz: 44 },
  { id: 'v10c03_courtyard_box', commId: 'v10c03', cx: 1820, cz: -3363, hx: 72, hz: 56 },
  { id: 'v10c45_courtyard_box', commId: 'v10c45', cx: -87.2, cz: -4031.0, hx: 98, hz: 88 },
  { id: 'v10c46_courtyard_box', commId: 'v10c46', cx: -133.2, cz: -4146.2, hx: 86, hz: 56 },
  { id: 'v10c47_courtyard_box', commId: 'v10c47', cx: 4774.4, cz: -2563.6, hx: 118, hz: 78 },
];

export function initV10Estates({ scene, camera = null, renderer = null, pos, heightAt, groundAt, lighting = null, base = './', prefetchedPack = null, coldOpt = true }) {
  const root = new THREE.Group();
  root.name = 'V10EstatesRoot';
  scene.add(root);
  const _deferV10AtSpawn = coldOpt && typeof location !== 'undefined' && !new URLSearchParams(location.search).get('spot') && Math.hypot(pos?.x || 0, pos?.z || 0) < 60;
  let v10Unlocked = !_deferV10AtSpawn;
  const courtyards = initV10Courtyards({ scene, parent: root, camera, renderer, base });

  const assetBase = base.replace(/\/data\/?$/, '/').replace(/\/?$/, '/');
  const dataBase = assetBase + 'data/';
  const texBase = assetBase + 'tex/';
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  const texLoader = new THREE.TextureLoader();

  const kitMats = new Map();
  const kitReady = new Map();
  const kitPromises = new Map();

  function prepTex(t, isSrgb) {
    t.flipY = false;
    t.wrapS = THREE.ClampToEdgeWrapping;
    t.wrapT = THREE.ClampToEdgeWrapping;
    t.anisotropy = 4;
    if (isSrgb) t.colorSpace = THREE.SRGBColorSpace;
    t.needsUpdate = true;
    return t;
  }

  function ensureKitMat(kit) {
    if (kitMats.has(kit)) return kitMats.get(kit);
    const mat = new THREE.MeshStandardMaterial({
      roughness: 1.0,
      metalness: 1.0,
      vertexColors: true,
      side: THREE.FrontSide,
      emissive: new THREE.Color(0xffffff),
      emissiveIntensity: 0.0,
    });
    mat.onBeforeCompile = (sh) => {
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vV10W; varying vec3 vV10N;')
        .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvV10W = (modelMatrix * vec4(transformed, 1.0)).xyz; vV10N = normalize(mat3(modelMatrix) * objectNormal);');
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vV10W; varying vec3 vV10N;')
        .replace('#include <color_fragment>', `#include <color_fragment>
        {
          if (abs(vV10N.y) > 0.65) {
            vec2 rq = vV10W.xz / 5.0;
            vec2 rf = abs(fract(rq) - 0.5);
            float rw = max(fwidth(rq.x), fwidth(rq.y)) + 1e-4;
            float rfade = 1.0 - smoothstep(0.08, 0.35, rw);
            float rSeam = smoothstep(0.46, 0.50, max(rf.x, rf.y)) * rfade;
            float rGravel = (fract(sin(dot(floor(vV10W.xz * 0.8), vec2(12.9898, 78.233))) * 43758.5453) - 0.5) * 0.12 * rfade;
            float rHash = fract(sin(dot(floor(vV10W.xz / 24.0), vec2(41.7, 289.3))) * 43758.5453);
            vec3 rTint = mix(vec3(0.86, 0.85, 0.83), vec3(1.06, 1.02, 0.96), rHash);
            diffuseColor.rgb *= rTint * (1.0 + rGravel) * (1.0 - 0.18 * rSeam);
          } else {
            float bHash = fract(sin(dot(floor(vV10W.xz / 26.0), vec2(12.9898, 78.233))) * 43758.5453);
            vec3 bTint = mix(vec3(0.91, 0.93, 0.96), vec3(1.09, 1.03, 0.95), bHash);
            float fy = fract(vV10W.y / 3.0);
            float fwY = fwidth(vV10W.y / 3.0) + 1e-4;
            float lFade = 1.0 - smoothstep(0.10, 0.38, fwY);
            float slabLine = smoothstep(0.92, 0.99, fy) * lFade;
            diffuseColor.rgb *= bTint * (1.0 - 0.14 * slabLine);
          }
        }`);
    };
    mat.userData.hookKey = 'v10-polish-v1';
    mat.customProgramCacheKey = () => 'v10-polish-v1';
    kitMats.set(kit, mat);
    kitReady.set(kit, false);

    let pending = 4;
    const p = new Promise((resolve) => {
      const done = () => {
        if (--pending <= 0) {
          kitReady.set(kit, true);
          mat.needsUpdate = true;
          publishStats();
          resolve(mat);
        }
      };
      mat.map = texLoader.load(texBase + `v10_${kit}_c.webp`, (t) => { prepTex(t, true); done(); }, undefined, done);
      prepTex(mat.map, true);
      mat.normalMap = texLoader.load(texBase + `v10_${kit}_n.webp`, (t) => { prepTex(t, false); done(); }, undefined, done);
      prepTex(mat.normalMap, false);
      mat.normalScale = new THREE.Vector2(0.85, 0.85);
      const mrTex = texLoader.load(texBase + `v10_${kit}_mr.webp`, (t) => { prepTex(t, false); done(); }, undefined, done);
      prepTex(mrTex, false);
      mat.roughnessMap = mrTex;
      mat.metalnessMap = mrTex;
      mat.emissiveMap = texLoader.load(texBase + `v10_${kit}_e.webp`, (t) => { prepTex(t, true); done(); }, undefined, done);
      prepTex(mat.emissiveMap, true);
    });
    kitPromises.set(kit, p);
    return mat;
  }

  if (lighting && typeof lighting.register === 'function') lighting.register(root);

  const l2Ray = new THREE.Raycaster();
  const l2Origin = new THREE.Vector3();
  const l2Down = new THREE.Vector3(0, -1, 0);
  const l2Cache = new Map();
  let lastCityLoads = typeof window !== 'undefined' ? (window.__cityStats?.loads || 0) : 0;

  let cachedL2 = null;
  function sampleCityL2Ground(x, z) {
    // 16m cell cache + cached city-l2 ref avoids thousands of un-accelerated Raycaster scans on courtyard vertices
    const qx = Math.round(x / 16) * 16;
    const qz = Math.round(z / 16) * 16;
    const key = `${qx},${qz}`;
    if (l2Cache.has(key)) return l2Cache.get(key);
    if (l2Cache.size > 2048) l2Cache.clear();
    if (!cachedL2 || !cachedL2.parent) cachedL2 = scene.getObjectByName('city-l2');
    if (!cachedL2) return null;
    l2Origin.set(qx, 260, qz);
    l2Ray.set(l2Origin, l2Down);
    const hits = l2Ray.intersectObject(cachedL2, false);
    let bestY = null;
    for (const h of hits) {
      if (!h.face || h.face.normal.y <= 0.7 || h.point.y <= -40) continue;
      if (bestY === null || h.point.y < bestY) bestY = h.point.y;
    }
    l2Cache.set(key, bestY);
    return bestY;
  }

  function sampleGround(x, z) {
    if (typeof window !== 'undefined' && typeof window.__city?.heightAt === 'function') {
      const ch = window.__city.heightAt(x, z);
      if (Number.isFinite(ch) && ch > -40) return ch;
    }
    const l2h = sampleCityL2Ground(x, z);
    if (Number.isFinite(l2h) && l2h > -40) return l2h;
    const g = typeof groundAt === 'function' ? groundAt(x, z) : NaN;
    if (Number.isFinite(g) && g > -40) return g;
    const h = typeof heightAt === 'function' ? heightAt(x, z) : 0;
    return Number.isFinite(h) ? h : 0;
  }

  function loadSingleGlb(relPath, mat, castShadow) {
    return loadGLBCached(loader, assetBase + relPath, { cache: false, retries: 2 })
      .then((gltf) => {
        gltf.scene.updateMatrixWorld(true);
        gltf.scene.traverse((o) => {
          if (!o.isMesh) return;
          const prev = o.material;
          o.material = mat;
          o.castShadow = castShadow;
          o.receiveShadow = true;
          if (prev && prev !== mat && typeof prev.dispose === 'function') prev.dispose();
        });
        return gltf.scene;
      })
      .catch((err) => {
        console.warn('[v10estates] glb failed', relPath, err);
        return null;
      });
  }

  let pack = null;
  let clearZones = [];
  const commClearZones = new Map();
  let disposed = false;
  let timer = coldOpt ? -1.8 : 0.85;
  let citySyncDelay = -1;
  let citySyncWait = 0;
  const active = new Map();

  function publishStats() {
    let spawned = 0;
    let bldgs = 0;
    let em = 0;
    let lazyLod0Count = 0;
    for (const mat of kitMats.values()) {
      em = Math.max(em, mat.emissiveIntensity);
    }
    for (const rec of active.values()) {
      if (rec.pending) continue;
      spawned++;
      bldgs += rec.comm.buildings?.length || 0;
      if (rec.hasLod0 === false) lazyLod0Count++;
    }
    const allReady = kitReady.size > 0 && [...kitReady.values()].every(Boolean);
    window.__v10Stats = {
      loaded: !!pack,
      atlasReady: allReady,
      total: pack?.communities?.length || 0,
      active: spawned,
      lazyLod0Count,
      buildings: bldgs,
      excludeS4Count: typeof window !== 'undefined' && window.__v10ExcludeS4 ? window.__v10ExcludeS4.size : 0,
      emissiveIntensity: +em.toFixed(3),
    };
  }

  function groundCommunityNode(comm, lodNode, fn = sampleGround) {
    const bmap = new Map();
    for (const b of comm.buildings || []) bmap.set(b.name, b);
    const apply = (grp) => {
      if (!grp) return;
      for (const ch of grp.children) {
        if (ch.userData?.v10Ranges) {
          syncMergedLodHeights(ch, comm, fn);
          continue;
        }
        const info = bmap.get(ch.name) || bmap.get((ch.name || '').replace(/\.\d+$/, ''));
        if (!info) continue;
        const gy = fn(comm.cx + info.dx, comm.cz + info.dz);
        if (Number.isFinite(gy) && Math.abs(ch.position.y - gy) > 0.02) {
          ch.position.y = gy;
        }
      }
    };
    for (const lvl of lodNode.levels || []) apply(lvl.object);
  }

  let lastAerial = false;

  function updateShadowCasters(fx = pos.x, fz = pos.z) {
    if (!V10_OPT || !V10_QUAD_ON) return;
    const rx = camera?.position?.x ?? fx;
    const rz = camera?.position?.z ?? fz;
    const aerial = (camera?.position?.y ?? 0) > 95;
    for (const rec of active.values()) {
      if (rec.pending || !rec.node) continue;
      if (MAP_FIX && aerial) {
        rec.node.traverse((ch) => { if (ch.isMesh) ch.castShadow = false; });
        continue;
      }
      const lod0 = rec.node.levels?.[0]?.object;
      const lod1 = rec.node.levels?.[1]?.object;
      if (lod1 && lod1 !== lod0) lod1.traverse((ch) => { if (ch.isMesh) ch.castShadow = false; });
      if (!lod0 || !rec.hasLod0) continue;
      lod0.traverse((ch) => {
        if (!ch.isMesh) return;
        if (!ch.geometry.boundingSphere) ch.geometry.computeBoundingSphere();
        const bs = ch.geometry.boundingSphere;
        if (!bs) return;
        const d = Math.hypot((rec.comm.cx + bs.center.x) - rx, (rec.comm.cz + bs.center.z) - rz) - bs.radius;
        ch.castShadow = d <= V10_SHADOW_DIST;
      });
    }
  }

  function upgradeCommunityLod0(rec, fx = pos.x, fz = pos.z) {
    if (disposed || !rec || rec.pending || rec.hasLod0 || rec.lod0Pending || !rec.comm?.lod0) return Promise.resolve();
    rec.lod0Pending = true;
    const mat = ensureKitMat(rec.comm.kit || 'kit03');
    return loadSingleGlb(rec.comm.lod0, mat, true).then((lod0) => {
      if (disposed || !lod0 || active.get(rec.comm.id) !== rec) return;
      const bmap = new Map();
      for (const b of rec.comm.buildings || []) bmap.set(b.name, b);
      for (const ch of lod0.children) {
        const info = bmap.get(ch.name) || bmap.get((ch.name || '').replace(/\.\d+$/, ''));
        if (!info) continue;
        const gy = sampleGround(rec.comm.cx + info.dx, rec.comm.cz + info.dz);
        if (Number.isFinite(gy) && Math.abs(ch.position.y - gy) > 0.02) ch.position.y = gy;
      }
      if (V10_OPT) {
        const splitThreshold = V10_QUAD_ON ? 20 : 0;
        mergeCommunityLod(lod0, rec.comm.buildings, { THREE, castShadow: true, receiveShadow: true, splitThreshold });
      }
      const lod = rec.node;
      lod.levels.length = 0;
      lod.clear();
      lod.addLevel(lod0, 0);
      if (rec.lod1) lod.addLevel(rec.lod1, LOD1_DIST);
      lod.addLevel(new THREE.Object3D(), CULL_DIST);
      rec.hasLod0 = true;
      rec.lod0Pending = false;
      updateShadowCasters(fx, fz);
      publishStats();
    });
  }

  function mountCommunity(comm, fx = pos.x, fz = pos.z) {
    if (active.has(comm.id)) return Promise.resolve();
    active.set(comm.id, { pending: true, comm });
    const mat = ensureKitMat(comm.kit || 'kit03');
    const dInit = Math.hypot(fx - comm.cx, fz - comm.cz);
    const needLod0Now = !MAP_FIX || !comm.lod1 || dInit <= LOD0_LAZY_DIST;
    const loadP = needLod0Now
      ? Promise.all([loadSingleGlb(comm.lod0, mat, true), loadSingleGlb(comm.lod1, mat, false)])
      : loadSingleGlb(comm.lod1, mat, false).then((lod1) => [null, lod1]);
    return loadP.then(([lod0, lod1]) => {
      if (disposed || (!lod0 && !lod1) || !active.has(comm.id)) return;
      const lod = new THREE.LOD();
      lod.name = comm.id;
      lod.userData.v10Community = comm;
      if (lod0) {
        lod.addLevel(lod0, 0);
        if (lod1) lod.addLevel(lod1, LOD1_DIST);
      } else {
        lod.addLevel(lod1, 0);
      }
      lod.addLevel(new THREE.Object3D(), CULL_DIST);
      lod.position.set(comm.cx, 0, comm.cz);
      groundCommunityNode(comm, lod);
      if (V10_OPT) {
        const splitThreshold = V10_QUAD_ON ? 20 : 0;
        if (lod0) mergeCommunityLod(lod0, comm.buildings, { THREE, castShadow: true, receiveShadow: true, splitThreshold });
        if (lod1) mergeCommunityLod(lod1, comm.buildings, { THREE, castShadow: false, receiveShadow: true, splitThreshold });
      }
      if (MAP_FIX && lod1) {
        lod1.userData.noAO = true;
        lod1.traverse((o) => { if (o.isMesh) o.userData.noAO = true; });
      }
      root.add(lod);
      active.set(comm.id, { pending: false, node: lod, comm, lod1, hasLod0: !!lod0, lod0Pending: false });
      updateShadowCasters(fx, fz);
      const dYard = Math.hypot(fx - comm.cx, fz - comm.cz);
      const yp = dYard <= YARD_IN_DIST ? courtyards.mount(comm, sampleGround) : Promise.resolve();
      const cZones = commClearZones.get(comm.id);
      if (cZones?.length) {
        if (MAP_FIX) registerClearZones(cZones);
        clearGenericBoxes(scene, cZones, THREE.Matrix4);
      }
      publishStats();
      return yp;
    });
  }

  function refresh(focusX = pos.x, focusZ = pos.z, maxNew = Infinity) {
    if (disposed || !pack?.communities) return [];
    const promises = [];
    const candidates = [];
    for (const comm of pack.communities) {
      const d = Math.hypot(focusX - comm.cx, focusZ - comm.cz);
      if (d <= STREAM_IN_DIST) candidates.push({ comm, d });
    }
    candidates.sort((a, b) => a.d - b.d);
    let spawnedNew = 0;
    for (const { comm } of candidates) {
      if (!active.has(comm.id)) {
        if (spawnedNew >= maxNew || active.size >= MAX_ACTIVE) continue;
        spawnedNew++;
        promises.push(mountCommunity(comm, focusX, focusZ));
      }
    }
    const activeDists = [];
    for (const [id, rec] of active.entries()) {
      if (rec.pending) continue;
      const d = Math.hypot(focusX - rec.comm.cx, focusZ - rec.comm.cz);
      if (d > STREAM_OUT_DIST) {
        if (rec.node) root.remove(rec.node);
        courtyards.unmount(id);
        active.delete(id);
      } else {
        activeDists.push({ id, rec, d });
        if (MAP_FIX && !rec.hasLod0 && !rec.lod0Pending && d <= LOD0_LAZY_DIST) {
          promises.push(upgradeCommunityLod0(rec, focusX, focusZ));
        }
        if (d <= YARD_IN_DIST) {
          promises.push(courtyards.mount(rec.comm, sampleGround));
        } else if (d > YARD_OUT_DIST) {
          courtyards.unmount(id);
        }
      }
    }
    if (activeDists.length > UNMOUNT_CAP) {
      activeDists.sort((a, b) => b.d - a.d);
      while (activeDists.length > UNMOUNT_CAP) {
        const { id, rec } = activeDists.shift();
        if (rec.node) root.remove(rec.node);
        courtyards.unmount(id);
        active.delete(id);
      }
    }
    updateShadowCasters(focusX, focusZ);
    publishStats();
    return promises;
  }

  function syncHeights(fn = sampleGround, { clear = false } = {}) {
    if (disposed) return;
    if (clear) {
      const actZones = [];
      for (const rec of active.values()) {
        const cz = commClearZones.get(rec.comm.id);
        if (cz?.length) actZones.push(...cz);
      }
      if (actZones.length) clearGenericBoxes(scene, actZones, THREE.Matrix4);
    }
    for (const rec of active.values()) {
      if (rec.pending || !rec.node) continue;
      groundCommunityNode(rec.comm, rec.node, fn);
    }
    courtyards.syncHeights(fn);
  }

  const packPromise = (prefetchedPack ? Promise.resolve(prefetchedPack) : fetch(dataBase + 'v10_estates_pack.json').then((r) => (r.ok ? r.json() : null)))
    .then((j) => {
      if (disposed || !j || !Array.isArray(j.communities)) return;
      pack = j;
      clearZones = [];
      commClearZones.clear();
      const excl = (typeof window !== 'undefined' && window.__v10ExcludeS4 instanceof Set)
        ? window.__v10ExcludeS4
        : new Set();

      for (const comm of pack.communities) {
        const perComm = [];
        for (const sid of comm.excludeS4 || []) excl.add(sid);
        for (const b of comm.buildings || []) {
          const shape = {
            hx: (b.hx || 10) + 1.5,
            hz: (b.hz || 10) + 1.5,
            rot: 0,
          };
          const zCity = {
            id: `v10_city_${comm.id}_${b.name}`,
            kind: 'city',
            cx: comm.cx + b.dx,
            cz: comm.cz + b.dz,
            ...shape,
            wholeBuilding: true,
          };
          const zDist = {
            id: `v10_dist_${comm.id}_${b.name}`,
            kind: 'dist',
            cx: comm.cx + b.dx,
            cz: comm.cz + b.dz,
            ...shape,
            wholeBuilding: true,
          };
          clearZones.push(zCity, zDist);
          perComm.push(zCity, zDist);
        }
        commClearZones.set(comm.id, perComm);
      }
      if (typeof window !== 'undefined') {
        window.__v10ExcludeS4 = excl;
        // Immediately unmount any overlapping S4 towers already spawned
        window.__s4Highrises?.refresh?.();
      }
      const c20Zones = commClearZones.get('v10c20');
      for (const z of getAllClearZones()) {
        if (z.id.startsWith('yuxi_east_shard_')) {
          clearZones.push(z);
          if (c20Zones) c20Zones.push(z);
        }
      }
      let hullCount = 0;
      if (V10_YARD_CLEAR_ON) {
        const skipGhostBoxes = new Set(['v10c45_courtyard_box', 'v10c46_courtyard_box', 'v10c47_courtyard_box']);
        for (const cz of V10_COURTYARD_CLEAR_ZONES) {
          if (MAP_FIX && skipGhostBoxes.has(cz.id)) continue;
          const cCity = { id: `${cz.id}_city`, kind: 'city', cx: cz.cx, cz: cz.cz, hx: cz.hx, hz: cz.hz, rot: 0, wholeBuilding: true };
          const cDist = { id: `${cz.id}_dist`, kind: 'dist', cx: cz.cx, cz: cz.cz, hx: cz.hx, hz: cz.hz, rot: 0, wholeBuilding: true };
          clearZones.push(cCity, cDist);
          const list = commClearZones.get(cz.commId);
          if (list) list.push(cCity, cDist);
        }
        // Systematic all-53 communities inset inner-hull cleanup: clears stray legacy boxes trapped inside estate courtyards
        for (const comm of pack.communities) {
          const hull = computeCommunityInnerHull(comm, 2.0);
          if (!hull) continue;
          const hCity = { id: `v10_hull_city_${comm.id}`, kind: 'city', ...hull, wholeBuilding: true };
          const hDist = { id: `v10_hull_dist_${comm.id}`, kind: 'dist', ...hull, wholeBuilding: true };
          clearZones.push(hCity, hDist);
          const list = commClearZones.get(comm.id);
          if (list) list.push(hCity, hDist);
          hullCount++;
        }
      }
      if (typeof window !== 'undefined') window.__v10HullCount = hullCount;
      if (!MAP_FIX && clearZones.length) {
        registerClearZones(clearZones);
        clearGenericBoxes(scene, clearZones, THREE.Matrix4);
      }
      if (v10Unlocked) refresh();
    })
    .catch((e) => console.warn('[v10estates] pack fetch', e));

  async function ensureLoaded(px, pz) {
    v10Unlocked = true;
    await packPromise;
    if (disposed) return;
    const fx = Number.isFinite(px) ? px : pos.x;
    const fz = Number.isFinite(pz) ? pz : pos.z;
    const ps = refresh(fx, fz);
    if (ps.length) await Promise.all(ps);
    await courtyards.ready;
    if (kitPromises.size) await Promise.all([...kitPromises.values()]);
    if (typeof window !== 'undefined') window.__s4Highrises?.refresh?.(fx, fz);
    syncHeights(sampleGround, { clear: true });
  }

  function update(dt, night = 0) {
    if (disposed) return;
    const curAerial = (camera?.position?.y ?? 0) > 95;
    if (curAerial !== lastAerial) {
      lastAerial = curAerial;
      updateShadowCasters(pos.x, pos.z);
    }
    if (!v10Unlocked && Math.hypot(pos?.x || 0, pos?.z || 0) >= 60) {
      v10Unlocked = true;
      if (pack) refresh(pos.x, pos.z, coldOpt ? 2 : Infinity);
    }
    const n = Math.max(0, Math.min(1, Number.isFinite(night) ? night : 0));
    const em = n > 0.01 ? Math.min(NIGHT_EMISSIVE_MAX, Math.pow(n, 0.65) * 2.5) : 0.0;
    for (const mat of kitMats.values()) mat.emissiveIntensity = em;
    courtyards.update(n);
    if (typeof window !== 'undefined') {
      const curLoads = window.__cityStats?.loads || 0;
      if (curLoads !== lastCityLoads) {
        lastCityLoads = curLoads;
        citySyncDelay = 1.2;
      }
      if (citySyncDelay >= 0) {
        citySyncDelay -= dt;
        citySyncWait += dt;
        if (citySyncDelay <= 0 || citySyncWait >= 2.5) {
          citySyncDelay = -1;
          citySyncWait = 0;
          syncHeights(sampleGround, { clear: true });
        }
      }
    }
    if (!pack || !v10Unlocked) return;
    timer += dt;
    if (timer >= (MAP_FIX ? 0.55 : 0.9)) {
      timer = 0;
      refresh(pos.x, pos.z, coldOpt ? (MAP_FIX ? (active.size < 10 ? 3 : 2) : 1) : Infinity);
    }
  }

  function dispose() {
    if (disposed) return;
    disposed = true;
    courtyards.dispose();
    active.clear();
    scene.remove(root);
    for (const mat of kitMats.values()) {
      mat.map?.dispose?.();
      mat.normalMap?.dispose?.();
      mat.roughnessMap?.dispose?.();
      mat.metalnessMap?.dispose?.();
      mat.emissiveMap?.dispose?.();
      mat.dispose?.();
    }
    kitMats.clear();
  }

  const api = { update, refresh, syncHeights, ensureLoaded, dispose, active, root };
  if (typeof window !== 'undefined') {
    window.__v10Estates = api;
    window.__v10Stats = {
      loaded: false,
      atlasReady: false,
      total: 0,
      active: 0,
      buildings: 0,
      excludeS4Count: 0,
      emissiveIntensity: 0,
    };
    window.__yhTerrain?.registerSync?.('v10_estates', (oracle) => {
      syncHeights(oracle.sampleGround || oracle.sample);
    });
  }
  return api;
}
