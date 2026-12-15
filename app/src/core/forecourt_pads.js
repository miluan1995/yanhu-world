// core/forecourt_pads.js — 4 处重点公共建筑/公园/客运站前广场地坪与白模清理
import * as THREE from 'three';
import { SPOTS, pointInPad, clearGenericBoxes } from './spot_registry.js';

export function initForecourtPads(scene, { heightAt, lighting } = {}) {
  const sampleY = (x, z) => {
    const by = window.__yhBaseGroundAt?.(x, z);
    if (Number.isFinite(by)) return by;
    const cy = window.__city?.heightAt?.(x, z);
    if (Number.isFinite(cy)) return cy;
    if (z < -6500) {
      const dy = window.__lmDistrictH?.(x, z);
      if (Number.isFinite(dy)) return dy;
    }
    const sy = window.__slFarHeightAt?.(x, z);
    if (Number.isFinite(sy)) return sy;
    const hy = typeof heightAt === 'function' ? heightAt(x, z) : 0;
    return Number.isFinite(hy) ? hy : 0;
  };

  const sampleSurfaceOrBase = (x, z) => {
    const by = sampleY(x, z);
    const sy = window.__yhSurfaceGroundAt?.(x, z);
    if (Number.isFinite(sy) && Number.isFinite(by) && Math.abs(sy - by) < 35) return Math.max(sy, by);
    return Number.isFinite(sy) ? sy : by;
  };

  const collegePadSpec = SPOTS.college.padSpec;
  const computeCollegePadY = () => Math.max(...collegePadSpec.samples.map(([px, pz]) => sampleSurfaceOrBase(px, pz))) + collegePadSpec.lift;
  const inCollegePad = (x, z) => pointInPad(collegePadSpec, x, z);
  let collegePadY = computeCollegePadY();
  const collegePadHeightAt = (x, z) => (inCollegePad(x, z) ? collegePadY + collegePadSpec.walkLift : null);
  window.__collegePadHeightAt = collegePadHeightAt;
  window.__yhTerrain?.registerPad?.(collegePadSpec.id, collegePadHeightAt);

  const hospitalPadSpec = SPOTS.hospital.padSpec;
  const HOSP_CX = hospitalPadSpec.cx, HOSP_CZ = hospitalPadSpec.cz, HOSP_ROT = hospitalPadSpec.rot;
  const inHospitalPad = (x, z) => pointInPad(hospitalPadSpec, x, z);
  const computeHospitalPadY = () => Math.max(...hospitalPadSpec.samples.map(([px, pz]) => sampleSurfaceOrBase(px, pz))) + hospitalPadSpec.lift;
  let hospitalPadY = computeHospitalPadY();
  const hospitalPadHeightAt = (x, z) => (inHospitalPad(x, z) ? hospitalPadY + hospitalPadSpec.walkLift : null);
  window.__hospitalPadHeightAt = hospitalPadHeightAt;
  window.__yhTerrain?.registerPad?.(hospitalPadSpec.id, hospitalPadHeightAt);

  const peoplesparkPadSpec = SPOTS.peoplespark.padSpec;
  const inPeoplesparkPad = (x, z) => pointInPad(peoplesparkPadSpec, x, z);
  const computePeoplesparkPadY = () => Math.max(...peoplesparkPadSpec.samples.map(([px, pz]) => sampleSurfaceOrBase(px, pz))) + peoplesparkPadSpec.lift;
  let peoplesparkPadY = computePeoplesparkPadY();
  const peoplesparkPadHeightAt = (x, z) => (inPeoplesparkPad(x, z) ? peoplesparkPadY + peoplesparkPadSpec.walkLift : null);
  window.__peoplesparkPadHeightAt = peoplesparkPadHeightAt;
  window.__yhTerrain?.registerPad?.(peoplesparkPadSpec.id, peoplesparkPadHeightAt);

  const busterminalPadSpec = SPOTS.busterminal.padSpec;
  const inBusterminalPad = (x, z) => pointInPad(busterminalPadSpec, x, z);
  const computeBusterminalPadY = () => Math.max(...busterminalPadSpec.samples.map(([px, pz]) => sampleSurfaceOrBase(px, pz))) + busterminalPadSpec.lift;
  let busterminalPadY = computeBusterminalPadY();
  const busterminalPadHeightAt = (x, z) => (inBusterminalPad(x, z) ? busterminalPadY + busterminalPadSpec.walkLift : null);
  window.__busterminalPadHeightAt = busterminalPadHeightAt;
  window.__yhTerrain?.registerPad?.(busterminalPadSpec.id, busterminalPadHeightAt);

  const root = new THREE.Group();
  root.name = 'forecourt_pads';
  scene.add(root);

  // 运城学院校区广场地坪托底
  const collegePad = new THREE.Group();
  collegePad.name = 'college_campus_pad';
  const lawnMesh = new THREE.Mesh(
    new THREE.BoxGeometry(280, 12, 240),
    new THREE.MeshStandardMaterial({ color: 0x5c7550, roughness: 0.95 })
  );
  lawnMesh.position.set(0, -6.08, 0);
  lawnMesh.receiveShadow = true;
  const plazaMesh = new THREE.Mesh(
    new THREE.BoxGeometry(180, 0.12, 130),
    new THREE.MeshStandardMaterial({ color: 0xb8b2a8, roughness: 0.9 })
  );
  plazaMesh.position.set(0, -0.05, 10);
  plazaMesh.receiveShadow = true;
  const walkMesh = new THREE.Mesh(
    new THREE.BoxGeometry(16, 0.14, 150),
    new THREE.MeshStandardMaterial({ color: 0xc9c2b6, roughness: 0.88 })
  );
  walkMesh.position.set(0, -0.04, 20);
  walkMesh.receiveShadow = true;
  collegePad.add(lawnMesh, plazaMesh, walkMesh);
  const syncCollegePad = () => {
    collegePadY = computeCollegePadY();
    collegePad.position.set(collegePadSpec.cx, collegePadY, collegePadSpec.cz);
  };
  syncCollegePad();
  root.add(collegePad);

  // 运城市中心医院干爽花岗岩前广场地坪
  const hospitalPad = new THREE.Group();
  hospitalPad.name = 'hospital_forecourt_pad';
  const hospBase = new THREE.Mesh(
    new THREE.BoxGeometry(84, 10, 76),
    new THREE.MeshStandardMaterial({ color: 0xc2bcb2, roughness: 0.9 })
  );
  hospBase.position.set(0, -5.0, 0);
  hospBase.receiveShadow = true;
  const hospPlaza = new THREE.Mesh(
    new THREE.BoxGeometry(76, 0.06, 68),
    new THREE.MeshStandardMaterial({ color: 0xd0cbc2, roughness: 0.88 })
  );
  hospPlaza.position.set(0, 0.0, 0);
  hospPlaza.receiveShadow = true;
  const hospWalk = new THREE.Mesh(
    new THREE.BoxGeometry(10, 0.08, 34),
    new THREE.MeshStandardMaterial({ color: 0xb0aba2, roughness: 0.86 })
  );
  hospWalk.position.set(0, 0.0, 14);
  hospWalk.receiveShadow = true;
  hospitalPad.add(hospBase, hospPlaza, hospWalk);
  hospitalPad.rotation.y = HOSP_ROT;
  const syncHospitalPad = () => {
    hospitalPadY = computeHospitalPadY();
    hospitalPad.position.set(HOSP_CX, hospitalPadY, HOSP_CZ);
  };
  syncHospitalPad();
  root.add(hospitalPad);

  // 运城人民公园草坪与休闲石板广场地坪
  const peoplesparkPad = new THREE.Group();
  peoplesparkPad.name = 'peoplespark_plaza_pad';
  const parkLawn = new THREE.Mesh(
    new THREE.BoxGeometry(92, 6, 84),
    new THREE.MeshStandardMaterial({ color: 0x567247, roughness: 0.96 })
  );
  parkLawn.position.set(0, -3.04, 0);
  parkLawn.receiveShadow = true;
  const parkStone = new THREE.Mesh(
    new THREE.BoxGeometry(44, 0.08, 44),
    new THREE.MeshStandardMaterial({ color: 0xc2bcb0, roughness: 0.9 })
  );
  parkStone.position.set(0, -0.02, -4);
  parkStone.receiveShadow = true;
  const parkWalk = new THREE.Mesh(
    new THREE.BoxGeometry(10, 0.1, 68),
    new THREE.MeshStandardMaterial({ color: 0xd0c9bc, roughness: 0.88 })
  );
  parkWalk.position.set(0, -0.01, 4);
  parkWalk.receiveShadow = true;
  peoplesparkPad.add(parkLawn, parkStone, parkWalk);
  const syncPeoplesparkPad = () => {
    peoplesparkPadY = computePeoplesparkPadY();
    peoplesparkPad.position.set(peoplesparkPadSpec.cx, peoplesparkPadY, peoplesparkPadSpec.cz);
  };
  syncPeoplesparkPad();
  root.add(peoplesparkPad);

  // 运城中心汽车站站前客运广场与发车坪
  const busterminalPad = new THREE.Group();
  busterminalPad.name = 'busterminal_plaza_pad';
  const busBase = new THREE.Mesh(
    new THREE.BoxGeometry(108, 12, 92),
    new THREE.MeshStandardMaterial({ color: 0x676a6e, roughness: 0.92 })
  );
  busBase.position.set(0, -6.02, 0);
  busBase.receiveShadow = true;
  const busApron = new THREE.Mesh(
    new THREE.BoxGeometry(98, 0.08, 52),
    new THREE.MeshStandardMaterial({ color: 0x55585c, roughness: 0.9 })
  );
  busApron.position.set(0, -0.02, 14);
  busApron.receiveShadow = true;
  const busPlatform = new THREE.Mesh(
    new THREE.BoxGeometry(92, 0.14, 34),
    new THREE.MeshStandardMaterial({ color: 0xc9c3b8, roughness: 0.88 })
  );
  busPlatform.position.set(0, 0.02, -22);
  busPlatform.receiveShadow = true;
  busterminalPad.add(busBase, busApron, busPlatform);
  busterminalPad.rotation.y = busterminalPadSpec.rot || 0;
  const syncBusterminalPad = () => {
    busterminalPadY = computeBusterminalPadY();
    busterminalPad.position.set(busterminalPadSpec.cx, busterminalPadY, busterminalPadSpec.cz);
  };
  syncBusterminalPad();
  root.add(busterminalPad);

  lighting?.register?.(root);

  const syncHeights = () => {
    syncCollegePad();
    syncHospitalPad();
    syncPeoplesparkPad();
    syncBusterminalPad();
    clearGenericBoxes(scene, undefined, THREE.Matrix4);
  };
  window.__yhTerrain?.registerSync?.('forecourt_pads', syncHeights);

  return { root, syncHeights };
}
