// S4 12-district outer high-rise skyline streamer (?s4hr=0 off, needs ?sl=1).
// Shares 1 PBR + night-emissive 4x4 atlas material across 4 archetypes x 2 LODs (8 MIT GLBs).
// Enforces outer white-box clearance via spot_registry (registerClearZones / clearGenericBoxes),
// uses buried 2.5 m foundation skirts (grade level y = 0 in GLB -> NO -minY offset!),
// and streams non-blockingly by distance from the player camera.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { sampleFootprintMinY } from './terrain_snap.js';
import { registerClearZones, clearGenericBoxes } from '../core/spot_registry.js';

export const S4_ARCH_FILES = {
  curtain_tower: {
    lod0: 'models/s4_highrises/s4_hr_curtain_tower_lod0.glb',
    lod1: 'models/s4_highrises/s4_hr_curtain_tower_lod1.glb',
  },
  stonepaint_slab: {
    lod0: 'models/s4_highrises/s4_hr_stonepaint_slab_lod0.glb',
    lod1: 'models/s4_highrises/s4_hr_stonepaint_slab_lod1.glb',
  },
  tile_midrise: {
    lod0: 'models/s4_highrises/s4_hr_tile_midrise_lod0.glb',
    lod1: 'models/s4_highrises/s4_hr_tile_midrise_lod1.glb',
  },
  civic_brick: {
    lod0: 'models/s4_highrises/s4_hr_civic_brick_lod0.glb',
    lod1: 'models/s4_highrises/s4_hr_civic_brick_lod1.glb',
  },
};

const STREAM_IN_DIST = 2400;
const STREAM_OUT_DIST = 2900;
const LOD1_DIST = 380;
const CULL_DIST = 2200;
const NIGHT_EMISSIVE_SCALE = 1.55;

export function initS4Highrises({ scene, pos, heightAt, groundAt, lighting = null, base = './' }) {
  const root = new THREE.Group();
  root.name = 'S4HighrisesRoot';
  scene.add(root);

  const assetBase = base.replace(/\/data\/?$/, '/').replace(/\/?$/, '/');
  const dataBase = assetBase + 'data/';
  const texBase = assetBase + 'tex/';
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);

  const sharedMat = new THREE.MeshStandardMaterial({
    roughness: 1.0,
    metalness: 1.0,
    vertexColors: true,
    side: THREE.FrontSide,
    emissive: new THREE.Color(0xffffff),
    emissiveIntensity: 0.0,
  });

  let atlasReady = false;
  let texPending = 4;
  const texLoader = new THREE.TextureLoader();
  let atlasResolve = null;
  const atlasPromise = new Promise((res) => { atlasResolve = res; });

  const prepTex = (t, isSrgb) => {
    t.flipY = false;
    t.wrapS = THREE.ClampToEdgeWrapping;
    t.wrapT = THREE.ClampToEdgeWrapping;
    t.anisotropy = 4;
    if (isSrgb) t.colorSpace = THREE.SRGBColorSpace;
    t.needsUpdate = true;
    return t;
  };
  const onTexDone = () => {
    if (--texPending <= 0) {
      atlasReady = true;
      sharedMat.needsUpdate = true;
      publishStats();
      atlasResolve?.();
    }
  };

  sharedMat.map = texLoader.load(texBase + 's4_highrise_c.webp', (t) => { prepTex(t, true); onTexDone(); }, undefined, onTexDone);
  prepTex(sharedMat.map, true);
  sharedMat.normalMap = texLoader.load(texBase + 's4_highrise_n.webp', (t) => { prepTex(t, false); onTexDone(); }, undefined, onTexDone);
  prepTex(sharedMat.normalMap, false);
  sharedMat.normalScale = new THREE.Vector2(0.9, 0.9);
  const mrTex = texLoader.load(texBase + 's4_highrise_mr.webp', (t) => { prepTex(t, false); onTexDone(); }, undefined, onTexDone);
  prepTex(mrTex, false);
  sharedMat.roughnessMap = mrTex;
  sharedMat.metalnessMap = mrTex;
  sharedMat.emissiveMap = texLoader.load(texBase + 's4_highrise_e.webp', (t) => { prepTex(t, true); onTexDone(); }, undefined, onTexDone);
  prepTex(sharedMat.emissiveMap, true);

  if (lighting && typeof lighting.register === 'function') lighting.register(root);

  const l2Ray = new THREE.Raycaster();
  const l2Origin = new THREE.Vector3();
  const l2Down = new THREE.Vector3(0, -1, 0);
  const l2Cache = new Map();
  let lastCityLoads = typeof window !== 'undefined' ? (window.__cityStats?.loads || 0) : 0;

  function sampleCityL2Ground(x, z) {
    const key = `${Math.round(x)},${Math.round(z)}`;
    if (l2Cache.has(key)) return l2Cache.get(key);
    const l2 = scene.getObjectByName('city-l2');
    if (!l2) return null;
    l2Origin.set(x, 260, z);
    l2Ray.set(l2Origin, l2Down);
    const hits = l2Ray.intersectObject(l2, false);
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

  function itemFootprintHalf(it) {
    const baseDims = (pack?.base && pack.base[it.arch]) || [26, 16, 50];
    return [baseDims[0] * (it.sx || 1) * 0.5, baseDims[1] * (it.sz || 1) * 0.5];
  }

  function sampleItemY(it, fn = sampleGround) {
    const [hw, hd] = itemFootprintHalf(it);
    const footY = sampleFootprintMinY(fn, it.x, it.z, it.rot || 0, hw, hd);
    if (Number.isFinite(footY) && footY > -900) return footY;
    const g = fn(it.x, it.z);
    return Number.isFinite(g) ? g : 0;
  }

  const protoCache = new Map();
  const protoPending = new Map();

  function loadSingleGlb(relPath, castShadow) {
    return new Promise((resolve) => {
      loader.load(
        assetBase + relPath,
        (gltf) => {
          gltf.scene.updateMatrixWorld(true);
          gltf.scene.traverse((o) => {
            if (!o.isMesh) return;
            const prev = o.material;
            o.material = sharedMat;
            o.castShadow = castShadow;
            o.receiveShadow = true;
            if (prev && prev !== sharedMat && typeof prev.dispose === 'function') prev.dispose();
          });
          resolve(gltf.scene);
        },
        undefined,
        (err) => {
          console.warn('[s4highrises] glb failed', relPath, err);
          resolve(null);
        }
      );
    });
  }

  function loadArchetype(arch) {
    const spec = S4_ARCH_FILES[arch];
    if (!spec) return Promise.resolve(null);
    if (protoCache.has(arch)) return Promise.resolve(protoCache.get(arch));
    if (protoPending.has(arch)) return protoPending.get(arch);
    const p = Promise.all([
      loadSingleGlb(spec.lod0, true),
      loadSingleGlb(spec.lod1, false),
    ]).then(([lod0, lod1]) => {
      const entry = lod0 ? { lod0, lod1 } : null;
      if (entry) protoCache.set(arch, entry);
      protoPending.delete(arch);
      return entry;
    });
    protoPending.set(arch, p);
    return p;
  }

  let pack = null;
  let clearZones = [];
  let disposed = false;
  let timer = 0.85;
  const active = new Map();

  function publishStats() {
    const byArch = {};
    const byZone = {};
    let spawned = 0;
    for (const rec of active.values()) {
      if (rec.pending) continue;
      spawned++;
      byArch[rec.item.arch] = (byArch[rec.item.arch] || 0) + 1;
      byZone[rec.item.zone] = (byZone[rec.item.zone] || 0) + 1;
    }
    window.__s4Stats = {
      loaded: !!pack,
      atlasReady,
      total: pack?.items?.length || 0,
      active: spawned,
      byArch,
      byZone,
      emissiveIntensity: +sharedMat.emissiveIntensity.toFixed(3),
    };
  }

  function mountItem(it) {
    if (active.has(it.id)) return Promise.resolve();
    active.set(it.id, { pending: true, item: it });
    return loadArchetype(it.arch).then((entry) => {
      if (disposed || !entry || !active.has(it.id)) return;
      const lod = new THREE.LOD();
      lod.name = it.id;
      lod.userData.s4Highrise = it;
      lod.addLevel(entry.lod0.clone(true), 0);
      if (entry.lod1) lod.addLevel(entry.lod1.clone(true), LOD1_DIST);
      lod.addLevel(new THREE.Object3D(), CULL_DIST);

      // Buried 2.5 m foundation skirt sits below y = 0; grade level is y = 0 (NO -minY offset!)
      const gy = sampleItemY(it);
      lod.position.set(it.x, gy, it.z);
      lod.rotation.y = it.rot || 0;
      lod.scale.set(it.sx || 1, it.sy || 1, it.sz || 1);

      root.add(lod);
      active.set(it.id, { pending: false, node: lod, item: it });
      publishStats();
    });
  }

  function refresh(focusX = pos.x, focusZ = pos.z) {
    if (disposed || !pack?.items) return [];
    const excl = typeof window !== 'undefined' ? window.__v10ExcludeS4 : null;
    const promises = [];
    const cands = [];
    for (const it of pack.items) {
      if (excl && excl.has(it.id)) continue;
      const d = Math.hypot(focusX - it.x, focusZ - it.z);
      if (d <= STREAM_IN_DIST) cands.push({ it, d });
    }
    cands.sort((a, b) => a.d - b.d);
    for (const c of cands) promises.push(mountItem(c.it));

    for (const [id, rec] of active.entries()) {
      if (rec.pending) continue;
      if ((excl && excl.has(id)) || Math.hypot(focusX - rec.item.x, focusZ - rec.item.z) > STREAM_OUT_DIST) {
        if (rec.node) root.remove(rec.node);
        active.delete(id);
      }
    }
    publishStats();
    return promises;
  }

  function syncHeights(fn = sampleGround) {
    if (disposed) return;
    if (clearZones.length) clearGenericBoxes(scene, clearZones, THREE.Matrix4);
    for (const rec of active.values()) {
      if (rec.pending || !rec.node) continue;
      const ny = sampleItemY(rec.item, fn);
      if (Number.isFinite(ny) && Math.abs(rec.node.position.y - ny) > 0.02) {
        rec.node.position.y = ny;
      }
    }
  }

  const packPromise = fetch(dataBase + 's4_highrises_pack.json')
    .then((r) => (r.ok ? r.json() : null))
    .then((j) => {
      if (disposed || !j || !Array.isArray(j.items)) return;
      pack = j;
      clearZones = [];
      for (const it of pack.items) {
        const shape =
          Number.isFinite(it.clear_hx) && it.clear_hx > 0 && Number.isFinite(it.clear_hz) && it.clear_hz > 0
            ? { hx: it.clear_hx, hz: it.clear_hz, rot: it.rot || 0 }
            : { r: 24 };
        clearZones.push({ id: `s4hr_city_${it.id}`, kind: 'city', cx: it.x, cz: it.z, ...shape, wholeBuilding: true });
        clearZones.push({ id: `s4hr_dist_${it.id}`, kind: 'dist', cx: it.x, cz: it.z, ...shape, wholeBuilding: true });
      }
      if (clearZones.length) {
        registerClearZones(clearZones);
        clearGenericBoxes(scene, clearZones, THREE.Matrix4);
      }
      refresh();
    })
    .catch((e) => console.warn('[s4highrises] pack fetch', e));

  async function ensureLoaded(px, pz) {
    await Promise.all([packPromise, atlasPromise]);
    if (disposed) return;
    const fx = Number.isFinite(px) ? px : pos.x;
    const fz = Number.isFinite(pz) ? pz : pos.z;
    const ps = refresh(fx, fz);
    if (ps.length) await Promise.all(ps);
    syncHeights();
  }

  function update(dt, night = 0) {
    if (disposed) return;
    const n = Math.max(0, Math.min(1, Number.isFinite(night) ? night : 0));
    sharedMat.emissiveIntensity = n * NIGHT_EMISSIVE_SCALE;
    if (typeof window !== 'undefined') {
      const curLoads = window.__cityStats?.loads || 0;
      if (curLoads !== lastCityLoads) {
        lastCityLoads = curLoads;
        syncHeights();
      }
    }
    if (!pack) return;
    timer += dt;
    if (timer >= 0.9) {
      timer = 0;
      refresh();
    }
  }

  function dispose() {
    if (disposed) return;
    disposed = true;
    active.clear();
    scene.remove(root);
    sharedMat.map?.dispose?.();
    sharedMat.normalMap?.dispose?.();
    sharedMat.roughnessMap?.dispose?.();
    sharedMat.metalnessMap?.dispose?.();
    sharedMat.emissiveMap?.dispose?.();
    sharedMat.dispose?.();
  }

  const api = { update, refresh, syncHeights, ensureLoaded, dispose, active, root };
  if (typeof window !== 'undefined') {
    window.__s4Highrises = api;
    window.__s4Stats = {
      loaded: false,
      atlasReady: false,
      total: 0,
      active: 0,
      byArch: {},
      byZone: {},
      emissiveIntensity: 0,
    };
    window.__yhTerrain?.registerSync?.('s4_highrises', (oracle) => {
      syncHeights(oracle.sampleGround || oracle.sample);
    });
  }
  return api;
}
