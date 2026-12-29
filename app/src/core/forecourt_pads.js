// core/forecourt_pads.js — 4 处重点公共建筑/公园/客运站前广场地坪与白模清理
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { SPOTS, pointInPad, clearGenericBoxes } from './spot_registry.js';
import { createClusteredTreeGroup } from '../modules/vegetation.js';
import { createUnifiedPadMaterial } from './suburb_materials.js';
import { addLampPool } from '../modules/lightpool.js';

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

  // 运城人民公园中式古典景观（门楼牌匾、中心圆广场、荷花池石桥、双廊架、四角花坛、16盏庭院灯、长椅与多环乔木）
  const parkNightMats = [];
  const peoplesparkPad = new THREE.Group();
  peoplesparkPad.name = 'peoplespark_plaza_pad';
  // 贴合周边建筑退界（西止 -50 避开 B06467，南止 +46 避开南侧建筑，北/东向外延展覆盖原灰地）
  const parkLawn = new THREE.Mesh(
    new THREE.BoxGeometry(118, 6, 120),
    padMat('lawn', 0x4d6b3f, 0.96)
  );
  parkLawn.position.set(9, -3.04, -12);
  parkLawn.receiveShadow = true;

  const parkGraniteLight = padMat('granite', 0xc9c2b4, 0.88);
  const parkGraniteDark = padMat('granite', 0x76726b, 0.86);
  const parkStone = new THREE.Mesh(
    new THREE.CylinderGeometry(18.5, 18.8, 0.1, 48),
    parkGraniteLight
  );
  parkStone.position.set(0, -0.02, -7);
  parkStone.receiveShadow = true;

  const parkRing1 = new THREE.Mesh(
    new THREE.RingGeometry(14.5, 15.5, 48),
    parkGraniteDark
  );
  parkRing1.rotation.x = -Math.PI * 0.5;
  parkRing1.position.set(0, 0.036, -7);
  parkRing1.receiveShadow = true;

  const parkRing2 = new THREE.Mesh(
    new THREE.RingGeometry(18.2, 19.3, 48),
    parkGraniteDark
  );
  parkRing2.rotation.x = -Math.PI * 0.5;
  parkRing2.position.set(0, 0.035, -7);
  parkRing2.receiveShadow = true;

  // 四向十字花岗岩步道（保持 local (0,+10) 出生点至 W4_04_01 凉亭 (0,-7) 中轴畅通）
  const parkWalkNS = new THREE.Mesh(
    new THREE.BoxGeometry(6.4, 0.1, 86),
    parkGraniteLight
  );
  parkWalkNS.position.set(0, -0.015, -4);
  parkWalkNS.receiveShadow = true;
  const parkWalkEW = new THREE.Mesh(
    new THREE.BoxGeometry(88, 0.1, 6.4),
    parkGraniteLight
  );
  parkWalkEW.position.set(0, -0.016, -7);
  parkWalkEW.receiveShadow = true;

  // 外环游园步道（四角切角）
  const walkBorderG = [], walkFillG = [];
  const pushBox = (arr, w, h, d, x, y, z, ry = 0) => {
    const g = new THREE.BoxGeometry(w, h, d);
    if (ry) g.rotateY(ry);
    g.translate(x, y, z);
    arr.push(g.index ? g.toNonIndexed() : g);
  };
  // 南北步道缘石
  for (const sx of [-3.35, 3.35]) {
    pushBox(walkBorderG, 0.3, 0.14, 24, sx, -0.01, 25);
    pushBox(walkBorderG, 0.3, 0.14, 21, sx, -0.01, -36);
  }
  // 东西步道缘石
  for (const sz of [-10.35, -3.65]) {
    pushBox(walkBorderG, 25, 0.14, 0.3, -31.5, -0.01, sz);
    pushBox(walkBorderG, 25, 0.14, 0.3, 31.5, -0.01, sz);
  }
  // 环园小径（r=34..37 矩形环）
  pushBox(walkFillG, 74, 0.08, 3.6, 0, -0.018, 28);
  pushBox(walkFillG, 74, 0.08, 3.6, 0, -0.018, -40);
  pushBox(walkFillG, 3.6, 0.08, 71.6, -35.2, -0.018, -6);
  pushBox(walkFillG, 3.6, 0.08, 71.6, 35.2, -0.018, -6);
  const parkWalkExtra = new THREE.Mesh(mergeGeometries(walkFillG), parkGraniteLight);
  parkWalkExtra.receiveShadow = true;
  walkFillG.forEach((g) => g.dispose());
  const parkWalkCurbs = new THREE.Mesh(mergeGeometries(walkBorderG), parkGraniteDark);
  parkWalkCurbs.receiveShadow = true;
  walkBorderG.forEach((g) => g.dispose());

  peoplesparkPad.add(parkLawn, parkStone, parkRing1, parkRing2, parkWalkNS, parkWalkEW, parkWalkExtra, parkWalkCurbs);

  const brickMat = new THREE.MeshStandardMaterial({ color: 0x5f6468, roughness: 0.88, metalness: 0.04 });
  const roofMatP = new THREE.MeshStandardMaterial({ color: 0x3b4146, roughness: 0.78, metalness: 0.06 });
  const timberMat = new THREE.MeshStandardMaterial({ color: 0x7e2920, roughness: 0.65, metalness: 0.05 });
  const darkWoodMat = new THREE.MeshStandardMaterial({ color: 0x4b2f21, roughness: 0.78 });
  const woodSeatMat = new THREE.MeshStandardMaterial({ color: 0x9b6b42, roughness: 0.72 });
  const ironMat = new THREE.MeshStandardMaterial({ color: 0x262a2e, roughness: 0.45, metalness: 0.68 });
  const lanternGlowMat = new THREE.MeshStandardMaterial({ color: 0xffe8bd, emissive: 0xffc873, emissiveIntensity: 0.08, roughness: 0.3 });
  const redLanternMat = new THREE.MeshStandardMaterial({ color: 0xc4251c, emissive: 0xff3b18, emissiveIntensity: 0.1, roughness: 0.55 });
  parkNightMats.push({ mat: lanternGlowMat, maxI: 1.85, baseI: 0.08 }, { mat: redLanternMat, maxI: 1.45, baseI: 0.1 });

  // 南入口中式牌楼门（local z = +37，净宽 5.6 m × 净高 4.2 m，可直接步入）
  const parkGate = new THREE.Group();
  parkGate.name = 'peoplespark_gate';
  const gBrick = [], gRoof = [], gWood = [], gStone = [], gRedLan = [];
  const pushCyl = (arr, r0, r1, h, seg, x, y, z) => {
    const g = new THREE.CylinderGeometry(r0, r1, h, seg);
    g.translate(x, y, z);
    arr.push(g.index ? g.toNonIndexed() : g);
  };
  for (const sx of [-3.35, 3.35]) {
    pushBox(gStone, 1.3, 0.7, 1.3, sx, 0.25, 37);
    pushBox(gBrick, 1.0, 4.1, 1.0, sx, 2.55, 37);
    pushCyl(gWood, 0.24, 0.26, 4.5, 10, sx, 2.45, 37.65);
    pushCyl(gStone, 0.34, 0.38, 0.34, 10, sx, 0.17, 37.65);
    // 两侧青砖影壁墙
    pushBox(gBrick, 6.2, 1.9, 0.5, sx + (sx < 0 ? -3.6 : 3.6), 0.9, 37);
    pushBox(gStone, 6.4, 0.2, 0.72, sx + (sx < 0 ? -3.6 : 3.6), 1.92, 37);
    // 门前红灯笼
    const lg = new THREE.SphereGeometry(0.28, 8, 6);
    lg.scale(1, 0.86, 1);
    lg.translate(sx * 0.85, 4.1, 38.0);
    gRedLan.push(lg.index ? lg.toNonIndexed() : lg);
  }
  pushBox(gWood, 8.6, 0.52, 1.25, 0, 4.7, 37);
  pushBox(gRoof, 10.4, 0.32, 3.4, 0, 5.15, 37);
  pushBox(gRoof, 9.2, 0.45, 2.4, 0, 5.52, 37);
  pushBox(gRoof, 8.2, 0.4, 1.2, 0, 5.88, 37);
  pushBox(gRoof, 7.6, 0.35, 0.45, 0, 6.22, 37);
  for (const sx of [-3.9, 3.9]) pushBox(gRoof, 0.4, 0.65, 0.5, sx, 6.38, 37);
  parkGate.add(
    new THREE.Mesh(mergeGeometries(gStone), parkGraniteDark),
    new THREE.Mesh(mergeGeometries(gBrick), brickMat),
    new THREE.Mesh(mergeGeometries(gWood), timberMat),
    new THREE.Mesh(mergeGeometries(gRoof), roofMatP),
    new THREE.Mesh(mergeGeometries(gRedLan), redLanternMat),
  );
  [gStone, gBrick, gWood, gRoof, gRedLan].forEach((a) => a.forEach((g) => g.dispose()));
  parkGate.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  // 「运城市人民公园」牌匾（双面可见 + 夜间微发光）
  if (typeof document !== 'undefined') {
    const pc = document.createElement('canvas');
    pc.width = 512; pc.height = 128;
    const ctx2 = pc.getContext('2d');
    ctx2.fillStyle = '#183328'; ctx2.fillRect(0, 0, 512, 128);
    ctx2.strokeStyle = '#d9b563'; ctx2.lineWidth = 8; ctx2.strokeRect(8, 8, 496, 112);
    ctx2.fillStyle = '#f3d485'; ctx2.font = 'bold 58px "Microsoft YaHei", "SimHei", serif';
    ctx2.textAlign = 'center'; ctx2.textBaseline = 'middle';
    ctx2.fillText('运城市人民公园', 256, 66);
    const pTex = new THREE.CanvasTexture(pc);
    pTex.colorSpace = THREE.SRGBColorSpace;
    const pMat = new THREE.MeshStandardMaterial({ map: pTex, emissiveMap: pTex, emissive: 0xffffff, emissiveIntensity: 0.08, roughness: 0.45 });
    parkNightMats.push({ mat: pMat, maxI: 0.85, baseI: 0.08 });
    const pFrame = new THREE.Mesh(new THREE.BoxGeometry(4.4, 1.08, 0.14), darkWoodMat);
    pFrame.position.set(0, 4.72, 37.68);
    const pFront = new THREE.Mesh(new THREE.PlaneGeometry(4.2, 0.94), pMat);
    pFront.position.set(0, 4.72, 37.76);
    const pBack = new THREE.Mesh(new THREE.PlaneGeometry(4.2, 0.94), pMat);
    pBack.rotation.y = Math.PI;
    pBack.position.set(0, 4.72, 36.24);
    parkGate.add(pFrame, pFront, pBack);
  }
  peoplesparkPad.add(parkGate);

  // 东侧景观荷花池与石拱小桥 (local x=+24, z=-18, 18×14 m)
  const parkPond = new THREE.Group();
  parkPond.name = 'peoplespark_pond';
  const pondRim = new THREE.Mesh(new THREE.CylinderGeometry(8.8, 9.2, 0.34, 32), parkGraniteDark);
  pondRim.scale.set(1.18, 1, 0.86);
  pondRim.position.set(24, 0.08, -19);
  pondRim.receiveShadow = true;
  const pondWaterMat = new THREE.MeshStandardMaterial({ color: 0x2a6664, roughness: 0.14, metalness: 0.22 });
  pondWaterMat.userData.wetKind = 'paving';
  const pondWater = new THREE.Mesh(new THREE.CylinderGeometry(8.2, 8.2, 0.08, 32), pondWaterMat);
  pondWater.scale.set(1.16, 1, 0.84);
  pondWater.position.set(24, 0.17, -19);
  pondWater.receiveShadow = true;
  const padGeoL = [], lotusG = [], rockG = [];
  for (let i = 0; i < 18; i++) {
    const a = i * 2.399, rr = 1.6 + (i % 5) * 1.25;
    const px = 24 + Math.cos(a) * rr * 1.15, pz = -19 + Math.sin(a) * rr * 0.78;
    const d = new THREE.CylinderGeometry(0.42 + (i % 3) * 0.12, 0.42 + (i % 3) * 0.12, 0.03, 10);
    d.translate(px, 0.22, pz);
    padGeoL.push(d.index ? d.toNonIndexed() : d);
    if (i % 3 === 0) {
      const f = new THREE.ConeGeometry(0.18, 0.22, 6);
      f.rotateX(Math.PI);
      f.translate(px + 0.08, 0.31, pz);
      lotusG.push(f.index ? f.toNonIndexed() : f);
    }
  }
  for (const [rx, rz, rs] of [[15.5, -24, 1.3], [16.8, -24.8, 0.85], [32.2, -13.5, 1.15], [31.0, -24.2, 1.0]]) {
    const rg = new THREE.IcosahedronGeometry(rs, 1);
    rg.scale(1.2, 0.72, 1.0);
    rg.translate(rx, 0.36, rz);
    rockG.push(rg.index ? rg.toNonIndexed() : rg);
  }
  // 小型花岗岩曲桥（横跨池南缘）
  const bridgeG = [];
  for (let i = -2; i <= 2; i++) {
    const archH = 0.28 + Math.cos(i * 0.55) * 0.42;
    pushBox(bridgeG, 1.75, 0.22, 2.2, 24 + i * 1.65, archH, -12.6);
    pushBox(bridgeG, 0.2, 0.55, 0.2, 24 + i * 1.65, archH + 0.32, -11.65);
    pushBox(bridgeG, 0.2, 0.55, 0.2, 24 + i * 1.65, archH + 0.32, -13.55);
  }
  parkPond.add(
    pondRim, pondWater,
    new THREE.Mesh(mergeGeometries(padGeoL), new THREE.MeshStandardMaterial({ color: 0x3b7240, roughness: 0.75 })),
    new THREE.Mesh(mergeGeometries(lotusG), new THREE.MeshStandardMaterial({ color: 0xe6849d, roughness: 0.65 })),
    new THREE.Mesh(mergeGeometries(rockG), new THREE.MeshStandardMaterial({ color: 0x6f7270, roughness: 0.92 })),
    new THREE.Mesh(mergeGeometries(bridgeG), parkGraniteLight),
  );
  [padGeoL, lotusG, rockG, bridgeG].forEach((a) => a.forEach((g) => g.dispose()));
  peoplesparkPad.add(parkPond);

  // 两座对称中式木廊架 (西侧 -25, -19 与 东南侧 +24, +14)
  const parkPergolas = new THREE.Group();
  parkPergolas.name = 'peoplespark_pergolas';
  const pgWood = [], pgDark = [], pgStone = [], pgSeat = [], pgLan = [];
  for (const [cx, cz, len, wid, rot] of [[-25, -19, 12, 3.6, Math.PI * 0.5], [23, 14, 10, 3.6, 0]]) {
    const c = Math.cos(rot), s = Math.sin(rot);
    const toL = (lx, ly, lz) => [cx + lx * c + lz * s, ly, cz - lx * s + lz * c];
    pushBox(pgStone, wid + 0.8, 0.22, len + 0.8, cx, 0.06, cz, rot);
    const nCol = 4;
    for (let i = 0; i < nCol; i++) {
      const lz = -len * 0.44 + (len * 0.88 * i) / (nCol - 1);
      for (const lx of [-wid * 0.4, wid * 0.4]) {
        const [wx, wy, wz] = toL(lx, 1.75, lz);
        pushCyl(pgWood, 0.14, 0.16, 3.3, 8, wx, wy, wz);
      }
      const [bx, by, bz] = toL(0, 3.55, lz);
      pushBox(pgDark, wid + 1.1, 0.22, 0.22, bx, by, bz, rot);
    }
    for (const lx of [-wid * 0.4, wid * 0.4]) {
      const [bx, by, bz] = toL(lx, 3.38, 0);
      pushBox(pgWood, 0.24, 0.28, len + 0.8, bx, by, bz, rot);
      const [sx, sy, sz] = toL(lx * 0.72, 0.48, 0);
      pushBox(pgSeat, 0.5, 0.1, len * 0.74, sx, sy, sz, rot);
    }
    for (let i = -3; i <= 3; i++) {
      const [tx, ty, tz] = toL((i / 3) * (wid * 0.52), 3.74, 0);
      pushBox(pgDark, 0.12, 0.14, len + 1.2, tx, ty, tz, rot);
    }
    for (const lz of [-len * 0.28, len * 0.28]) {
      const [lx, ly, lzz] = toL(0, 3.05, lz);
      const lg = new THREE.SphereGeometry(0.24, 8, 6);
      lg.scale(1, 0.86, 1);
      lg.translate(lx, ly, lzz);
      pgLan.push(lg.index ? lg.toNonIndexed() : lg);
    }
  }
  parkPergolas.add(
    new THREE.Mesh(mergeGeometries(pgStone), parkGraniteDark),
    new THREE.Mesh(mergeGeometries(pgWood), timberMat),
    new THREE.Mesh(mergeGeometries(pgDark), darkWoodMat),
    new THREE.Mesh(mergeGeometries(pgSeat), woodSeatMat),
    new THREE.Mesh(mergeGeometries(pgLan), redLanternMat),
  );
  [pgStone, pgWood, pgDark, pgSeat, pgLan].forEach((a) => a.forEach((g) => g.dispose()));
  parkPergolas.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  peoplesparkPad.add(parkPergolas);

  // 4 座对称花坛 + 12 张休闲长椅
  const fbCurbG = [], fbMulchG = [], fbFlowerR = [], fbFlowerY = [];
  for (const [fx, fz] of [[-13, -24], [11, -24], [-13, 10], [12, 10]]) {
    pushBox(fbCurbG, 6.2, 0.42, 4.2, fx, 0.18, fz);
    pushBox(fbMulchG, 5.5, 0.32, 3.5, fx, 0.32, fz);
    for (let i = 0; i < 6; i++) {
      const ox = -2.0 + (i % 3) * 2.0, oz = i < 3 ? -0.85 : 0.85;
      const g = new THREE.SphereGeometry(0.56 + (i % 2) * 0.12, 7, 5);
      g.scale(1.15, 0.65, 1.05);
      g.translate(fx + ox, 0.56, fz + oz);
      (i % 2 === 0 ? fbFlowerR : fbFlowerY).push(g.index ? g.toNonIndexed() : g);
    }
  }
  const bnIron = [], bnWood = [];
  const benchList = [
    [-8, 17, Math.PI * 0.5], [8, 17, -Math.PI * 0.5],
    [-8, 30, Math.PI * 0.5], [8, 30, -Math.PI * 0.5],
    [-19, -2.2, 0], [-19, -11.8, Math.PI],
    [19, -2.2, 0], [19, -11.8, Math.PI],
    [-12, -19, 0.78], [12, -19, -0.78],
    [-10, 4, 2.35], [10, 4, -2.35],
  ];
  for (const [bx, bz, ry] of benchList) {
    const c = Math.cos(ry), s = Math.sin(ry);
    const addB = (arr, w, h, d, lx, ly, lz) => pushBox(arr, w, h, d, bx + lx * c + lz * s, ly, bz - lx * s + lz * c, ry);
    addB(bnIron, 0.08, 0.44, 0.52, -0.78, 0.22, 0);
    addB(bnIron, 0.08, 0.44, 0.52, 0.78, 0.22, 0);
    addB(bnWood, 1.85, 0.07, 0.48, 0, 0.46, 0);
    addB(bnWood, 1.85, 0.34, 0.07, 0, 0.72, -0.24);
  }
  peoplesparkPad.add(
    new THREE.Mesh(mergeGeometries(fbCurbG), parkGraniteDark),
    new THREE.Mesh(mergeGeometries(fbMulchG), padMat('lawn', 0x3b582d, 0.94)),
    new THREE.Mesh(mergeGeometries(fbFlowerR), new THREE.MeshStandardMaterial({ color: 0xb93c46, roughness: 0.85 })),
    new THREE.Mesh(mergeGeometries(fbFlowerY), new THREE.MeshStandardMaterial({ color: 0xd49a34, roughness: 0.85 })),
    new THREE.Mesh(mergeGeometries(bnIron), ironMat),
    new THREE.Mesh(mergeGeometries(bnWood), woodSeatMat),
  );
  [fbCurbG, fbMulchG, fbFlowerR, fbFlowerY, bnIron, bnWood].forEach((a) => a.forEach((g) => g.dispose()));

  // 16 盏古典中式庭院灯（无动态点光，配 addLampPool 暖色地面光池）
  const parkLanterns = new THREE.Group();
  parkLanterns.name = 'peoplespark_lanterns';
  const glPost = [], glHead = [];
  const lanternCoords = [
    [-4.2, 33], [4.2, 33], [-4.2, 20], [4.2, 20],
    [-4.2, -26], [4.2, -26], [-4.2, -38], [4.2, -38],
    [-19, -2.5], [19, -2.5], [-31, -2.5], [31, -2.5],
    [-13.5, -19], [13.5, -19], [-13.5, 6], [13.5, 6],
  ];
  for (const [lx, lz] of lanternCoords) {
    pushBox(glPost, 0.36, 0.42, 0.36, lx, 0.21, lz);
    pushBox(glPost, 0.12, 2.55, 0.12, lx, 1.55, lz);
    pushBox(glPost, 0.46, 0.08, 0.46, lx, 2.86, lz);
    pushBox(glHead, 0.32, 0.46, 0.32, lx, 3.12, lz);
    pushBox(glPost, 0.56, 0.12, 0.56, lx, 3.4, lz);
    pushBox(glPost, 0.12, 0.16, 0.12, lx, 3.52, lz);
  }
  parkLanterns.add(
    new THREE.Mesh(mergeGeometries(glPost), ironMat),
    new THREE.Mesh(mergeGeometries(glHead), lanternGlowMat),
  );
  [glPost, glHead].forEach((a) => a.forEach((g) => g.dispose()));
  peoplesparkPad.add(parkLanterns);

  if (MAP_FIX) {
    const parkTreePts = [
      // 原有内环与外围乔木
      [-40, -0.04, -36, 1.38], [-32, -0.04, -36, 1.30], [-24, -0.04, -35, 1.28], [-15, -0.04, -34, 1.25],
      [15, -0.04, -34, 1.28], [24, -0.04, -35, 1.26], [32, -0.04, -36, 1.35], [40, -0.04, -36, 1.38],
      [-40, -0.04, -22, 1.28], [-38, -0.04, -10, 1.34], [-40, -0.04, 2, 1.26], [-38, -0.04, 14, 1.30], [-40, -0.04, 26, 1.36], [-36, -0.04, 34, 1.32],
      [40, -0.04, -22, 1.30], [38, -0.04, -10, 1.26], [40, -0.04, 2, 1.34], [38, -0.04, 14, 1.28], [40, -0.04, 26, 1.32], [36, -0.04, 34, 1.36],
      [-28, -0.04, -30, 1.25], [-28, -0.04, 8, 1.25], [-28, -0.04, 22, 1.25], [-22, -0.04, 32, 1.30], [-14, -0.04, 32, 1.25],
      [28, -0.04, -32, 1.26], [34, -0.04, 2, 1.25], [22, -0.04, 32, 1.32], [14, -0.04, 32, 1.26],
      // 北侧/东北侧多层林屏（彻底遮挡公园后方空旷灰地）
      [-44, -0.04, -49, 1.48], [-34, -0.04, -52, 1.52], [-24, -0.04, -50, 1.45], [-14, -0.04, -52, 1.42],
      [0, -0.04, -56, 1.55], [14, -0.04, -52, 1.44], [26, -0.04, -50, 1.50], [38, -0.04, -52, 1.48],
      [48, -0.04, -46, 1.46], [52, -0.04, -32, 1.42], [54, -0.04, -18, 1.40], [54, -0.04, -4, 1.44],
      [52, -0.04, 12, 1.40], [50, -0.04, 26, 1.38], [58, -0.04, -42, 1.50], [60, -0.04, -26, 1.48],
      [-44, -0.04, -60, 1.55], [-28, -0.04, -62, 1.60], [-12, -0.04, -62, 1.55], [10, -0.04, -62, 1.58],
      [28, -0.04, -62, 1.55], [46, -0.04, -60, 1.52],
    ];
    const pTrees = createClusteredTreeGroup(parkTreePts, { name: 'peoplespark_trees', seed: 521, noAO: false, receiveShadow: true });
    if (pTrees) peoplesparkPad.add(pTrees);

    const hedges = new THREE.Group();
    hedges.name = 'peoplespark_hedges';
    const hedgeMat = padMat('lawn', 0x3f5b31, 0.94);
    for (const [cx, cz, w, d] of [
      [-28, -44, 32, 1.8], [28, -44, 32, 1.8],
      [-28, 39, 30, 1.8], [28, 39, 30, 1.8],
      [-43, -22, 1.8, 36], [-43, 20, 1.8, 34],
      [43, -22, 1.8, 36], [43, 20, 1.8, 34],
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
  for (const [lx, lz] of lanternCoords) {
    addLampPool(peoplesparkPadSpec.cx + lx, peoplesparkPadY, peoplesparkPadSpec.cz + lz, 0, { reach: 0, h: 5.5, k: 1.55, warm: true });
  }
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

  let lastParkNight = -1;
  const update = (night = 0) => {
    const n = Math.max(0, Math.min(1, Number.isFinite(night) ? night : 0));
    if (Math.abs(n - lastParkNight) < 0.02) return;
    lastParkNight = n;
    for (const entry of parkNightMats) {
      entry.mat.emissiveIntensity = entry.baseI + (entry.maxI - entry.baseI) * n;
    }
  };
  return { root, syncHeights, update };
}
