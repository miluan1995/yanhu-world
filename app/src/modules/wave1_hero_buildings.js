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
import { registerClearZones, clearGenericBoxes } from '../core/spot_registry.js';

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

export function mountWave1HeroBuildings(scene, { base = '', heightAt, placements = [], initialFocus = null } = {}) {
  if (!placements || !placements.length) return null;

  const sp = typeof location !== 'undefined' ? new URLSearchParams(location.search) : null;
  const lodParam = sp ? sp.get('herolod') : null;
  const lodDist = lodParam !== null && Number.isFinite(+lodParam) ? Math.max(0, +lodParam) : 110;
  const useLod1 = lodDist > 0;
  const lmLodDist = Math.max(lodDist, 220);
  const bldgCullDist = 520;
  const lmCullDist = 950;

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

  const kitList = [];
  const coreHeroList = [];
  const outerHeroList = [];
  const includeLegacyW6 = sp?.get('w6legacy') === '1';
  const enableOuterClear = sp?.get('outerclear') !== '0';

  const heroClearZones = [];
  for (const p of placements) {
    if (!p || isKitPlacement(p)) continue;
    const arch = String(p.arch || '');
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
  for (const p of filterKitPlacements(placements, { includeLegacyW6, hiddenBldgIds: _hiddenIds })) {
    if (isKitPlacement(p)) kitList.push(p);
    else if ((p.arch || '').startsWith('LM10A_')) {
      if (Math.abs(p.x) < 1600 && Math.abs(p.z) < 1600) coreHeroList.push(p);
      else outerHeroList.push(p);
    } else if (isLandmarkPlacement(p) || /^(W1|W2|W3)_/.test(p.arch || '')) coreHeroList.push(p);
    else outerHeroList.push(p);
  }

  const proto0Map = new Map();
  const proto1Map = new Map();

  async function fetchModels(list, { needLod1 = true, castShadow = true } = {}) {
    const files = [...new Set(list.map((p) => p.file))].filter((f) => !proto0Map.has(f));
    await Promise.all(files.map(async (file) => {
      const lod1File = file.replace(/_(hero|lod0)\.glb$/, '_lod1.glb');
      const tasks = [
        loader.loadAsync(modelBase + file)
          .then((gltf) => proto0Map.set(file, prepareProto(gltf.scene, { castShadow })))
          .catch((err) => console.warn('[wave1_hero] failed to load LOD0', file, err)),
      ];
      if (needLod1 && useLod1 && lod1File !== file) {
        tasks.push(
          loader.loadAsync(modelBase + lod1File)
            .then((gltf) => proto1Map.set(file, prepareProto(gltf.scene, { castShadow: false })))
            .catch(() => {})
        );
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
      heroGroup.add(node);
      mountedNodes.push({ node, p });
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
    for (const { node, p } of mountedNodes) {
      if (p.use_abs_y) continue;
      const ny = sampleY(p, fn);
      if (Number.isFinite(ny)) node.position.y = ny;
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
    streamRadius: 2400,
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
  const pendingOuter = outerCtrl.pendingOuter;
  const streamOuterNear = outerCtrl.streamNear;
  const ensureLoaded = outerCtrl.ensureLoaded;

  if (initialFocus && Number.isFinite(initialFocus.x) && Number.isFinite(initialFocus.z)) {
    ensureLoaded(initialFocus.x, initialFocus.z);
  }

  (async () => {
    await Promise.all([
      fetchModels(coreHeroList, { needLod1: true, castShadow: true }),
      fetchModels(kitList, { needLod1: false, castShadow: false }),
    ]);
    mountHeroBatch(coreHeroList);
    mountKitBatch(kitList);
    if (typeof window !== 'undefined') window.__yhRegister?.(group);

    console.log(
      `[wave1_hero] mounted ${mounted}/${placements.length} core assets ` +
      `(heroLOD=${mountedNodes.length}, instancedKit=${kitList.length} in ${instancedGroups.length} draw calls, ` +
      `outerLazy=${pendingOuter.length}, lod=${useLod1 ? lodDist + 'm/' + bldgCullDist + 'm' : 'off'})`
    );
  })();

  let lastKitVis = true;
  let lastSyncX = 0, lastSyncZ = 0, lastSyncT = 0;
  let lastStreamCheckT = 0;
  const update = (px, pz, force = false) => {
    // Hide N0 instanced kit automatically when player travels far away (e.g. Salt Lake / Xiezhou / Airport)
    const nearCore = px > -2200 && px < 2200 && pz > -2200 && pz < 1800;
    if (nearCore !== lastKitVis) {
      kitGroup.visible = nearCore;
      lastKitVis = nearCore;
    }
    const now = performance.now();
    if (pendingOuter.length && (force || now - lastStreamCheckT > 600)) {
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
