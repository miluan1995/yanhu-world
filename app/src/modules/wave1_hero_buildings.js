// Wave 1–3 AAA Hero Buildings Loader (yanhu-world)
// Mounts the 12 verified Wave 1–3 AAA Meshopt+WebP Hero GLB masters onto 72 real N0
// street-facing footprints in Yuncheng Old Town.
// Toggle off individually for A/B comparison with ?w1hero=0, ?w2hero=0, ?w3hero=0.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';

export async function mountWave1HeroBuildings(scene, { base = '', heightAt, placements = [] } = {}) {
  if (!placements || !placements.length) return null;

  const loader = new GLTFLoader();
  loader.setMeshoptDecoder(MeshoptDecoder);

  const modelBase = base + 'models/';
  const group = new THREE.Group();
  group.name = 'Wave1_AAA_Hero_Buildings';
  scene.add(group);

  // Deduplicate unique GLB files so each master is fetched & parsed only ONCE
  const uniqueFiles = [...new Set(placements.map(p => p.file))];
  const protoMap = new Map();

  await Promise.all(uniqueFiles.map(async (file) => {
    try {
      const gltf = await loader.loadAsync(modelBase + file);
      const proto = gltf.scene;
      proto.traverse((obj) => {
        if (obj.isMesh) {
          obj.castShadow = true;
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
      protoMap.set(file, proto);
    } catch (err) {
      console.warn('[wave1_hero] failed to load', file, err);
    }
  }));

  let mounted = 0;
  for (const p of placements) {
    const proto = protoMap.get(p.file);
    if (!proto) continue;
    const inst = proto.clone(true);
    const gy = typeof heightAt === 'function' ? heightAt(p.x, p.z) : (p.y || 0);
    inst.position.set(p.x, gy, p.z);
    inst.rotation.y = p.rot || 0;
    inst.scale.set(p.sx || 1, p.sy || 1, p.sz || 1);
    inst.name = `${p.arch}_${p.bldg_id}`;
    inst.userData.wave1Hero = p;
    group.add(inst);
    mounted++;
  }

  if (typeof window !== 'undefined') {
    window.__wave1Hero = { count: mounted, group, placements };
  }
  console.log(`[wave1_hero] mounted ${mounted}/${placements.length} AAA Hero buildings (${protoMap.size} masters)`);
  return { count: mounted, group, placements };
}
