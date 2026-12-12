// Wave 1–3 AAA Hero Buildings Loader (yanhu-world)
// Mounts the 12 verified Wave 1–3 AAA Meshopt+WebP Hero GLB masters onto 72 real N0
// street-facing footprints in Yuncheng Old Town, with automatic THREE.LOD switching:
//   - LOD0 (*_hero.glb, 1K WebP + Meshopt): 0 .. lodDist (default 160 m)
//   - LOD1 (*_lod1.glb, 512px WebP + 0.30 simplify + Meshopt): >= lodDist
// Query overrides: ?w1hero=0, ?w2hero=0, ?w3hero=0, ?herolod=<metres> (0 = LOD0 only).
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';

function prepareProto(proto, { castShadow = true } = {}) {
  proto.traverse((obj) => {
    if (obj.isMesh) {
      obj.castShadow = castShadow;
      obj.receiveShadow = true;
      const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
      for (const m of mats) {
        if (!m) continue;
        if (m.map) m.map.anisotropy = 8;
        if (m.normalMap) m.normalMap.anisotropy = 8;
        if (m.roughnessMap) m.roughnessMap.anisotropy = 8;
      }
    }
  });
  return proto;
}

export async function mountWave1HeroBuildings(scene, { base = '', heightAt, placements = [] } = {}) {
  if (!placements || !placements.length) return null;

  const sp = typeof location !== 'undefined' ? new URLSearchParams(location.search) : null;
  const lodParam = sp ? sp.get('herolod') : null;
  const lodDist = lodParam !== null && Number.isFinite(+lodParam) ? Math.max(0, +lodParam) : 160;
  const useLod1 = lodDist > 0;

  const loader = new GLTFLoader();
  loader.setMeshoptDecoder(MeshoptDecoder);

  const modelBase = base + 'models/';
  const group = new THREE.Group();
  group.name = 'Wave1_AAA_Hero_Buildings';
  scene.add(group);

  // Deduplicate unique GLB files so each master (LOD0 + LOD1) is fetched & parsed only ONCE
  const uniqueFiles = [...new Set(placements.map(p => p.file))];
  const proto0Map = new Map();
  const proto1Map = new Map();

  await Promise.all(uniqueFiles.map(async (file) => {
    const lod1File = file.replace(/_hero\.glb$/, '_lod1.glb');
    const tasks = [
      loader.loadAsync(modelBase + file)
        .then(gltf => proto0Map.set(file, prepareProto(gltf.scene, { castShadow: true })))
        .catch(err => console.warn('[wave1_hero] failed to load LOD0', file, err)),
    ];
    if (useLod1 && lod1File !== file) {
      tasks.push(
        loader.loadAsync(modelBase + lod1File)
          .then(gltf => proto1Map.set(file, prepareProto(gltf.scene, { castShadow: false })))
          .catch(err => console.warn('[wave1_hero] LOD1 unavailable, falling back to LOD0', lod1File, err))
      );
    }
    await Promise.all(tasks);
  }));

  let mounted = 0;
  let lodEnabled = 0;
  for (const p of placements) {
    const proto0 = proto0Map.get(p.file);
    if (!proto0) continue;
    const proto1 = useLod1 ? proto1Map.get(p.file) : null;
    const gy = typeof heightAt === 'function' ? heightAt(p.x, p.z) : (p.y || 0);

    let node;
    if (proto1) {
      const lod = new THREE.LOD();
      lod.addLevel(proto0.clone(true), 0);
      lod.addLevel(proto1.clone(true), lodDist);
      node = lod;
      lodEnabled++;
    } else {
      node = proto0.clone(true);
    }

    node.position.set(p.x, gy, p.z);
    node.rotation.y = p.rot || 0;
    node.scale.set(p.sx || 1, p.sy || 1, p.sz || 1);
    node.name = `${p.arch}_${p.bldg_id}`;
    node.userData.wave1Hero = p;
    group.add(node);
    mounted++;
  }

  if (typeof window !== 'undefined') {
    window.__wave1Hero = { count: mounted, lodEnabled, lodDist, group, placements };
  }
  console.log(
    `[wave1_hero] mounted ${mounted}/${placements.length} AAA Hero buildings ` +
    `(${proto0Map.size} LOD0, ${proto1Map.size} LOD1, switch=${useLod1 ? lodDist + 'm' : 'off'})`
  );
  return { count: mounted, lodEnabled, lodDist, group, placements };
}
