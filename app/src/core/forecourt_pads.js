// core/forecourt_pads.js — 4 处重点公共建筑/公园/客运站前广场地坪与白模清理
import * as THREE from 'three';
import { SPOTS, pointInPad, clearGenericBoxes } from './spot_registry.js';
import { createClusteredTreeGroup } from '../modules/vegetation.js';
import { createUnifiedPadMaterial } from './suburb_materials.js';

const MAP_FIX = typeof location !== 'undefined' ? new URLSearchParams(location.search).get('mapfix') !== '0' : true;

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
  const lawnMat = new THREE.MeshStandardMaterial({ color: MAP_FIX ? 0x687556 : 0x5c7550, roughness: 0.96 });
  if (MAP_FIX) {
    lawnMat.onBeforeCompile = (sh) => {
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vClP;')
        .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvClP = (modelMatrix * vec4(transformed, 1.0)).xyz;');
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vClP;')
        .replace('#include <color_fragment>', `#include <color_fragment>
        {
          float n1 = sin(vClP.x * 0.09) * cos(vClP.z * 0.08);
          float n2 = sin(vClP.x * 0.31 + vClP.z * 0.27);
          float m = 0.90 + 0.12 * n1 + 0.06 * n2;
          diffuseColor.rgb = mix(diffuseColor.rgb * m, vec3(0.41, 0.39, 0.31), smoothstep(0.65, 1.0, abs(n1)) * 0.22);
        }`);
    };
    lawnMat.customProgramCacheKey = () => 'college-lawn-mf1';
  }
  const lawnMesh = new THREE.Mesh(
    new THREE.BoxGeometry(280, 12, 240),
    lawnMat
  );
  lawnMesh.position.set(0, -6.08, 0);
  lawnMesh.receiveShadow = true;
  if (MAP_FIX) {
    const bermMesh = new THREE.Mesh(
      new THREE.BoxGeometry(298, 11.4, 258),
      new THREE.MeshStandardMaterial({ color: 0xa49b87, roughness: 0.97 })
    );
    bermMesh.name = 'college_campus_berm';
    bermMesh.position.set(0, -6.02, 0);
    bermMesh.receiveShadow = true;
    collegePad.add(bermMesh);
  }
  const makePlazaMat = (col) => {
    const m = new THREE.MeshStandardMaterial({ color: col, roughness: 0.9 });
    m.userData.wetKind = 'paving';
    if (MAP_FIX) {
      m.onBeforeCompile = (sh) => {
        sh.vertexShader = sh.vertexShader
          .replace('#include <common>', '#include <common>\nvarying vec3 vCpP;')
          .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvCpP = (modelMatrix * vec4(transformed, 1.0)).xyz;');
        sh.fragmentShader = sh.fragmentShader
          .replace('#include <common>', '#include <common>\nvarying vec3 vCpP;')
          .replace('#include <color_fragment>', `#include <color_fragment>
          {
            vec2 gv = fract(vCpP.xz / 4.0);
            float jt = 1.0 - smoothstep(0.0, 0.06, min(min(gv.x, 1.0 - gv.x), min(gv.y, 1.0 - gv.y)));
            float tv = 0.94 + 0.09 * sin(floor(vCpP.x / 4.0) * 1.9 + floor(vCpP.z / 4.0) * 3.1);
            diffuseColor.rgb *= tv * (1.0 - 0.14 * jt);
          }`);
      };
      m.customProgramCacheKey = () => 'college-plaza-mf1';
    }
    return m;
  };
  const plazaMesh = new THREE.Mesh(
    new THREE.BoxGeometry(180, 0.12, 130),
    makePlazaMat(0xb8b2a8)
  );
  plazaMesh.position.set(0, -0.05, 10);
  plazaMesh.receiveShadow = true;
  const walkMesh = new THREE.Mesh(
    new THREE.BoxGeometry(16, 0.14, 150),
    makePlazaMat(0xc9c2b6)
  );
  walkMesh.position.set(0, -0.04, 20);
  walkMesh.receiveShadow = true;
  collegePad.add(lawnMesh, plazaMesh, walkMesh);
  if (MAP_FIX) {
    const tPts = [];
    // South entrance boulevard flanking rows
    for (let lz = 26; lz <= 92; lz += 13) {
      tPts.push([-12.5, lz, 1.05], [12.5, lz, 1.05]);
    }
    // East & west campus border groves
    for (let lz = -92; lz <= 92; lz += 18) {
      tPts.push([-118, lz, 1.15], [118, lz, 1.15]);
      if (lz < -38 || lz > 56) tPts.push([-96, lz, 0.95], [96, lz, 0.95]);
    }
    // Back grove behind the 3 teaching wings
    for (let lx = -96; lx <= 96; lx += 16) {
      tPts.push([lx, -96, 1.2], [lx + 6, -78, 0.95]);
    }
    const cTrees = createClusteredTreeGroup(
      tPts.map(([lx, lz, sc], i) => {
        const jit = ((i * 73) % 17) / 17 - 0.5;
        return [lx + jit * 2.2, -0.08, lz + jit * 1.8, sc * 1.45];
      }),
      { name: 'college_campus_trees', seed: 511, noAO: false, receiveShadow: true }
    );
    if (cTrees) collegePad.add(cTrees);
  }
  const syncCollegePad = () => {
    collegePadY = computeCollegePadY();
    collegePad.position.set(collegePadSpec.cx, collegePadY, collegePadSpec.cz);
  };
  syncCollegePad();
  root.add(collegePad);

  // 运城市中心医院干爽花岗岩前广场地坪
  const padMat = (kind, color, roughness) => {
    const wetKind = kind === 'asphalt' ? 'asphalt' : kind === 'granite' ? 'paving' : null;
    if (MAP_FIX) return createUnifiedPadMaterial(kind, { color, roughness, wetKind });
    const m = new THREE.MeshStandardMaterial({ color, roughness });
    if (wetKind) m.userData.wetKind = wetKind;
    return m;
  };
  const hospitalPad = new THREE.Group();
  hospitalPad.name = 'hospital_forecourt_pad';
  const hospBase = new THREE.Mesh(
    new THREE.BoxGeometry(84, 10, 76),
    padMat('granite', 0xc2bcb2, 0.9)
  );
  hospBase.position.set(0, -5.0, 0);
  hospBase.receiveShadow = true;
  const hospPlaza = new THREE.Mesh(
    new THREE.BoxGeometry(76, 0.06, 68),
    padMat('granite', 0xd0cbc2, 0.88)
  );
  hospPlaza.position.set(0, 0.0, 0);
  hospPlaza.receiveShadow = true;
  const hospWalk = new THREE.Mesh(
    new THREE.BoxGeometry(10, 0.08, 34),
    padMat('granite', 0xb0aba2, 0.86)
  );
  hospWalk.position.set(0, 0.0, 14);
  hospWalk.receiveShadow = true;
  hospitalPad.add(hospBase, hospPlaza, hospWalk);
  if (MAP_FIX) {
    const hospTreePts = [
      [-34, 0, -28, 1.05], [-34, 0, -14, 0.95], [-34, 0, 2, 1.02], [-34, 0, 16, 0.98], [-34, 0, 28, 1.04],
      [34, 0, -28, 1.00], [34, 0, -14, 1.06], [34, 0, 2, 0.96], [34, 0, 16, 1.02], [34, 0, 28, 0.95],
      [-22, 0, 28, 0.92], [-12, 0, 28, 0.96], [12, 0, 28, 0.94], [22, 0, 28, 1.00],
    ];
    const hTrees = createClusteredTreeGroup(hospTreePts, { name: 'hospital_trees', seed: 419, noAO: false, receiveShadow: true });
    if (hTrees) hospitalPad.add(hTrees);
  }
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
    padMat('lawn', 0x567247, 0.96)
  );
  parkLawn.position.set(0, -3.04, 0);
  parkLawn.receiveShadow = true;
  const parkStone = new THREE.Mesh(
    new THREE.BoxGeometry(44, 0.08, 44),
    padMat('granite', 0xc2bcb0, 0.9)
  );
  parkStone.position.set(0, -0.02, -4);
  parkStone.receiveShadow = true;
  const parkWalk = new THREE.Mesh(
    new THREE.BoxGeometry(10, 0.1, 68),
    padMat('granite', 0xd0c9bc, 0.88)
  );
  parkWalk.position.set(0, -0.01, 4);
  parkWalk.receiveShadow = true;
  peoplesparkPad.add(parkLawn, parkStone, parkWalk);
  if (MAP_FIX) {
    const parkTreePts = [
      [-40, -0.04, -36, 1.18], [-32, -0.04, -36, 1.10], [-24, -0.04, -35, 1.08], [-15, -0.04, -34, 1.02],
      [15, -0.04, -34, 1.08], [24, -0.04, -35, 1.05], [32, -0.04, -36, 1.14], [40, -0.04, -36, 1.16],
      [-40, -0.04, -22, 1.06], [-38, -0.04, -10, 1.12], [-40, -0.04, 2, 1.04], [-38, -0.04, 14, 1.08], [-40, -0.04, 26, 1.14], [-36, -0.04, 34, 1.10],
      [40, -0.04, -22, 1.08], [38, -0.04, -10, 1.04], [40, -0.04, 2, 1.12], [38, -0.04, 14, 1.06], [40, -0.04, 26, 1.10], [36, -0.04, 34, 1.14],
      [-28, -0.04, -22, 0.96], [-28, -0.04, -8, 1.02], [-28, -0.04, 8, 0.98], [-28, -0.04, 20, 0.96], [-24, -0.04, 33, 1.06], [-14, -0.04, 33, 1.00],
      [28, -0.04, -22, 1.00], [28, -0.04, -8, 0.96], [28, -0.04, 8, 1.04], [28, -0.04, 20, 0.98], [24, -0.04, 33, 1.08], [14, -0.04, 33, 1.02],
    ];
    const pTrees = createClusteredTreeGroup(parkTreePts, { name: 'peoplespark_trees', seed: 521, noAO: false, receiveShadow: true });
    if (pTrees) peoplesparkPad.add(pTrees);

    const hedges = new THREE.Group();
    hedges.name = 'peoplespark_hedges';
    const hedgeMat = padMat('lawn', 0x3f5b31, 0.94);
    for (const [cx, cz, w, d] of [
      [-28, -39, 32, 1.8], [28, -39, 32, 1.8],
      [-28, 39, 32, 1.8], [28, 39, 32, 1.8],
      [-43, -20, 1.8, 34], [-43, 20, 1.8, 34],
      [43, -20, 1.8, 34], [43, 20, 1.8, 34],
    ]) {
      const hm = new THREE.Mesh(new THREE.BoxGeometry(w, 1.15, d), hedgeMat);
      hm.position.set(cx, 0.54, cz);
      hm.receiveShadow = true;
      hm.castShadow = false;
      hedges.add(hm);
    }
    peoplesparkPad.add(hedges);
  }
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
    padMat('asphalt', 0x676a6e, 0.92)
  );
  busBase.position.set(0, -6.02, 0);
  busBase.receiveShadow = true;
  const busApron = new THREE.Mesh(
    new THREE.BoxGeometry(98, 0.08, 52),
    padMat('asphalt', 0x55585c, 0.9)
  );
  busApron.position.set(0, -0.02, 14);
  busApron.receiveShadow = true;
  const busPlatform = new THREE.Mesh(
    new THREE.BoxGeometry(92, 0.14, 34),
    padMat('granite', 0xc9c3b8, 0.88)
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
