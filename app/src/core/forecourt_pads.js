// core/forecourt_pads.js — 4 处重点公共建筑/公园/客运站前广场地坪与白模清理
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { SPOTS, pointInPad, clearGenericBoxes } from './spot_registry.js';
import { createClusteredTreeGroup } from '../modules/vegetation.js';
import { createUnifiedPadMaterial } from './suburb_materials.js';
import { addLampPool, updateLampPoolY } from '../modules/lightpool.js';

const MAP_FIX = typeof location !== 'undefined' ? new URLSearchParams(location.search).get('mapfix') !== '0' : true;

export const COLLEGE_ACCENT_POOL_SPECS = [
  { lx: 0, lz: 22, h: 10.5, k: 1.35 },    // 入口主干道中轴
  { lx: 0, lz: 8.5, h: 11.5, k: 1.45 },   // 中心喷泉广场
  { lx: 0, lz: -6, h: 10.5, k: 1.40 },    // 主教学楼入口台阶前坪
  { lx: -14.5, lz: 26, h: 8.2, k: 1.30 }, // 校训石碑前坪
];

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
  const padMat = (kind, color, roughness) => {
    const wetKind = kind === 'asphalt' ? 'asphalt' : kind === 'granite' ? 'paving' : null;
    if (MAP_FIX) return createUnifiedPadMaterial(kind, { color, roughness, wetKind });
    const m = new THREE.MeshStandardMaterial({ color, roughness });
    if (wetKind) m.userData.wetKind = wetKind;
    return m;
  };

  // 运城学院校区广场地坪托底
  const parkNightMats = [];
  const toWorldPad = (spec, lx, lz) => {
    const r = spec.rot || 0, c = Math.cos(r), s = Math.sin(r);
    return [spec.cx + lx * c + lz * s, spec.cz - lx * s + lz * c];
  };
  const pushBoxF = (arr, w, h, d, x, y, z, ry = 0) => {
    const g = new THREE.BoxGeometry(w, h, d);
    if (ry) g.rotateY(ry);
    g.translate(x, y, z);
    arr.push(g.index ? g.toNonIndexed() : g);
  };
  const pushCylF = (arr, r0, r1, h, seg, x, y, z) => {
    const g = new THREE.CylinderGeometry(r0, r1, h, seg);
    g.translate(x, y, z);
    arr.push(g.index ? g.toNonIndexed() : g);
  };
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
  // 运城学院前广场精细化：中心喷泉与铜质浑天球、校训石碑、三根礼仪旗杆、12 盏双球校园灯与 10 张座椅
  const collegeDetail = new THREE.Group();
  collegeDetail.name = 'college_detail';
  const colLampGlow = new THREE.MeshStandardMaterial({ color: 0xfff0cc, emissive: 0xffd082, emissiveIntensity: 0.08, roughness: 0.28 });
  const colFntGlow = new THREE.MeshStandardMaterial({ color: 0xbde8ff, emissive: 0x7fd4ff, emissiveIntensity: 0.06, roughness: 0.28 });
  parkNightMats.push({ mat: colLampGlow, maxI: 1.9, baseI: 0.08 }, { mat: colFntGlow, maxI: 1.5, baseI: 0.06 });
  const colDarkG = padMat('granite', 0x6f6c66, 0.86);
  const colSteel = new THREE.MeshStandardMaterial({ color: 0xc2c8ce, roughness: 0.30, metalness: 0.82 });
  const colBronze = new THREE.MeshStandardMaterial({ color: 0x9b7a3d, roughness: 0.32, metalness: 0.78 });
  const colWood = new THREE.MeshStandardMaterial({ color: 0x8d5e37, roughness: 0.74 });
  const colIron = new THREE.MeshStandardMaterial({ color: 0x2c3035, roughness: 0.45, metalness: 0.68 });
  // 中心圆形水景喷泉（local 0, +8.5，避开出生点 local 0,+27 与教学楼 -17.7）
  const fntZ = 8.5;
  const fntBasin = new THREE.Mesh(new THREE.CylinderGeometry(7.6, 7.9, 0.52, 40), colDarkG);
  fntBasin.position.set(0, 0.20, fntZ);
  fntBasin.receiveShadow = true;
  const fntWater = new THREE.Mesh(new THREE.CylinderGeometry(7.0, 7.0, 0.10, 40), new THREE.MeshStandardMaterial({ color: 0x1e607a, roughness: 0.14, metalness: 0.22 }));
  fntWater.position.set(0, 0.43, fntZ);
  const fntRingGlow = new THREE.Mesh(new THREE.RingGeometry(5.8, 6.2, 40), colFntGlow);
  fntRingGlow.rotation.x = -Math.PI * 0.5;
  fntRingGlow.position.set(0, 0.49, fntZ);
  const fntPed = new THREE.Mesh(new THREE.CylinderGeometry(1.4, 1.8, 1.4, 12), colDarkG);
  fntPed.position.set(0, 1.0, fntZ);
  const armGrp = new THREE.Group();
  armGrp.position.set(0, 2.85, fntZ);
  const globe = new THREE.Mesh(new THREE.SphereGeometry(0.92, 16, 12), colBronze);
  const r1 = new THREE.Mesh(new THREE.TorusGeometry(1.32, 0.06, 8, 28), colBronze);
  r1.rotation.x = 0.55;
  const r2 = new THREE.Mesh(new THREE.TorusGeometry(1.32, 0.06, 8, 28), colBronze);
  r2.rotation.y = 1.05;
  armGrp.add(globe, r1, r2);
  collegeDetail.add(fntBasin, fntWater, fntRingGlow, fntPed, armGrp);
  // 4 组围泉花坛 + 10 张座椅
  const colSoilG = [], colFlwR = [], colFlwY = [], colBnIron = [], colBnWood = [];
  for (let k = 0; k < 4; k++) {
    const a = k * Math.PI * 0.5 + Math.PI * 0.25;
    const fx = Math.sin(a) * 11.4, fz = fntZ + Math.cos(a) * 11.4;
    pushBoxF(colSoilG, 4.6, 0.40, 2.2, fx, 0.16, fz, a);
    for (let j = -1; j <= 1; j++) {
      const sg = new THREE.SphereGeometry(0.55, 7, 5);
      sg.scale(1.1, 0.65, 1.0);
      sg.translate(fx + Math.cos(a) * j * 1.25, 0.48, fz - Math.sin(a) * j * 1.25);
      ((j + k) % 2 === 0 ? colFlwR : colFlwY).push(sg.index ? sg.toNonIndexed() : sg);
    }
  }
  for (const [bx, bz, ry] of [
    [-9.5, 19, Math.PI * 0.5], [9.5, 19, -Math.PI * 0.5], [-9.5, 31, Math.PI * 0.5], [9.5, 31, -Math.PI * 0.5],
    [-16, 8.5, Math.PI * 0.5], [16, 8.5, -Math.PI * 0.5], [-16, -2, 0], [16, -2, 0], [-22, 16, 0], [22, 16, 0],
  ]) {
    const c = Math.cos(ry), s = Math.sin(ry);
    pushBoxF(colBnIron, 0.08, 0.44, 0.5, bx - 0.78 * c, 0.22, bz + 0.78 * s, ry);
    pushBoxF(colBnIron, 0.08, 0.44, 0.5, bx + 0.78 * c, 0.22, bz - 0.78 * s, ry);
    pushBoxF(colBnWood, 1.85, 0.07, 0.48, bx, 0.46, bz, ry);
    pushBoxF(colBnWood, 1.85, 0.34, 0.07, bx - 0.24 * s, 0.72, bz - 0.24 * c, ry);
  }
  // 校训景石碑「运城学院 · 立德树人 博学笃行」（local x=-14.5, z=+26）
  const colStele = new THREE.Group();
  colStele.position.set(-14.5, 0, 26);
  colStele.rotation.y = 0.24;
  const stBase = new THREE.Mesh(new THREE.BoxGeometry(5.6, 0.46, 1.6), colDarkG);
  stBase.position.set(0, 0.22, 0);
  const stBody = new THREE.Mesh(new THREE.BoxGeometry(4.8, 2.35, 0.72), new THREE.MeshStandardMaterial({ color: 0x6c2b29, roughness: 0.38, metalness: 0.12 }));
  stBody.position.set(0, 1.60, 0);
  colStele.add(stBase, stBody);
  if (typeof document !== 'undefined') {
    const cv = document.createElement('canvas'); cv.width = 768; cv.height = 384;
    const g2 = cv.getContext('2d');
    g2.fillStyle = '#5c2322'; g2.fillRect(0, 0, 768, 384);
    g2.strokeStyle = '#d9b563'; g2.lineWidth = 8; g2.strokeRect(18, 18, 732, 348);
    g2.fillStyle = '#f5d787'; g2.font = 'bold 88px "Microsoft YaHei", "SimHei", serif';
    g2.textAlign = 'center'; g2.textBaseline = 'middle';
    g2.fillText('运城学院', 384, 140);
    g2.fillStyle = '#efd9a0'; g2.font = 'bold 42px "Microsoft YaHei", "SimHei", serif';
    g2.fillText('立德树人 · 博学笃行', 384, 255);
    const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace;
    const tm = new THREE.MeshStandardMaterial({ map: t, emissiveMap: t, emissive: 0xffffff, emissiveIntensity: 0.06, roughness: 0.38 });
    parkNightMats.push({ mat: tm, maxI: 0.85, baseI: 0.06 });
    const fp = new THREE.Mesh(new THREE.PlaneGeometry(4.5, 2.2), tm);
    fp.position.set(0, 1.60, 0.38);
    colStele.add(fp);
  }
  collegeDetail.add(colStele);
  // 3 根校园礼仪旗杆 + 12 盏双球校园灯
  const cPoleG = [], cFlagG = [], cLanPoleG = [], cLanGlowG = [];
  for (let i = -1; i <= 1; i++) {
    const fx = 16 + i * 3.8, fh = i === 0 ? 12.6 : 10.8;
    pushBoxF(cPoleG, 0.6, 0.45, 0.6, fx, 0.22, -2.5);
    pushCylF(cPoleG, 0.055, 0.095, fh, 8, fx, fh * 0.5 + 0.35, -2.5);
    pushBoxF(cFlagG, 2.1, 1.35, 0.05, fx + 1.1, fh - 0.5, -2.5);
  }
  const collegePools = [], hospitalPools = [], peoplesparkPools = [], busterminalPools = [];
  const colLampPts = [
    [-9.5, 42], [9.5, 42], [-9.5, 28], [9.5, 28], [-9.5, 16], [9.5, 16],
    [-19, 8.5], [19, 8.5], [-19, -6], [19, -6], [-28, 16], [28, 16],
  ];
  for (const [lx, lz] of colLampPts) {
    pushCylF(cLanPoleG, 0.09, 0.14, 5.2, 8, lx, 2.6, lz);
    pushBoxF(cLanPoleG, 1.1, 0.09, 0.09, lx, 5.1, lz);
    for (const dx of [-0.5, 0.5]) {
      const gg = new THREE.SphereGeometry(0.22, 8, 6);
      gg.translate(lx + dx, 5.34, lz);
      cLanGlowG.push(gg.index ? gg.toNonIndexed() : gg);
    }
    const [wx, wz] = toWorldPad(collegePadSpec, lx, lz);
    collegePools.push(addLampPool(wx, collegePadY + 0.06, wz, 0, { reach: 0, h: 8.8, k: 1.45, warm: true }));
  }
  for (const ap of COLLEGE_ACCENT_POOL_SPECS) {
    const [wx, wz] = toWorldPad(collegePadSpec, ap.lx, ap.lz);
    collegePools.push(addLampPool(wx, collegePadY + 0.06, wz, 0, { reach: 0, h: ap.h, k: ap.k, warm: true }));
  }
  collegeDetail.add(
    new THREE.Mesh(mergeGeometries(colSoilG), colDarkG),
    new THREE.Mesh(mergeGeometries(colFlwR), new THREE.MeshStandardMaterial({ color: 0xc23e4b, roughness: 0.85 })),
    new THREE.Mesh(mergeGeometries(colFlwY), new THREE.MeshStandardMaterial({ color: 0xdca030, roughness: 0.85 })),
    new THREE.Mesh(mergeGeometries(colBnIron), colIron),
    new THREE.Mesh(mergeGeometries(colBnWood), colWood),
    new THREE.Mesh(mergeGeometries(cPoleG), colSteel),
    new THREE.Mesh(mergeGeometries(cFlagG), new THREE.MeshStandardMaterial({ color: 0xc4251c, roughness: 0.72, side: THREE.DoubleSide })),
    new THREE.Mesh(mergeGeometries(cLanPoleG), colIron),
    new THREE.Mesh(mergeGeometries(cLanGlowG), colLampGlow),
  );
  [colSoilG, colFlwR, colFlwY, colBnIron, colBnWood, cPoleG, cFlagG, cLanPoleG, cLanGlowG].forEach((a) => a.forEach((g) => g.dispose()));
  collegePad.add(collegeDetail);
  const syncCollegePad = () => {
    collegePadY = computeCollegePadY();
    collegePad.position.set(collegePadSpec.cx, collegePadY, collegePadSpec.cz);
    for (const hp of collegePools) updateLampPoolY(hp, collegePadY + 0.06);
  };
  syncCollegePad();
  root.add(collegePad);

  // 运城市中心医院干爽花岗岩前广场地坪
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
    const hTrees = createClusteredTreeGroup(hospTreePts, { name: 'hospital_trees', seed: 419, noAO: true, receiveShadow: true });
    if (hTrees) hospitalPad.add(hTrees);
  }
  // 运城市中心医院前广场：落客车道、白色斑马线、双发光导视牌、4 组花坛、6 张座椅与 8 盏庭院灯
  const hospitalDetail = new THREE.Group();
  hospitalDetail.name = 'hospital_detail';
  const hpAsph = padMat('asphalt', 0x4b4e54, 0.90);
  const hpWhite = new THREE.MeshStandardMaterial({ color: 0xf1f0ea, roughness: 0.74, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 });
  const hpYellow = new THREE.MeshStandardMaterial({ color: 0xe3b133, roughness: 0.76, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 });
  const hpDrive = new THREE.Mesh(new THREE.BoxGeometry(58, 0.09, 6.8), hpAsph);
  hpDrive.position.set(0, 0.015, 7.6);
  hpDrive.receiveShadow = true;
  hospitalDetail.add(hpDrive);
  const hpMkG = [], hpYlG = [];
  for (let x = -4.2; x <= 4.2; x += 1.2) pushBoxF(hpMkG, 0.56, 0.04, 5.2, x, 0.055, 7.6);
  for (const dz of [4.35, 10.85]) pushBoxF(hpYlG, 56, 0.04, 0.16, 0, 0.055, dz);
  // 4 组花岗岩花坛 + 6 张座椅
  const hpCurb = [], hpFlwR = [], hpFlwY = [], hpBnI = [], hpBnW = [];
  for (const [fx, fz] of [[-18, 17], [18, 17], [-25, 22], [25, 22]]) {
    pushBoxF(hpCurb, 5.4, 0.44, 2.8, fx, 0.22, fz);
    for (let j = -1; j <= 1; j++) {
      const sg = new THREE.SphereGeometry(0.58, 7, 5);
      sg.scale(1.15, 0.68, 1.0);
      sg.translate(fx + j * 1.4, 0.54, fz);
      ((j + (fx > 0 ? 1 : 0)) % 2 === 0 ? hpFlwR : hpFlwY).push(sg.index ? sg.toNonIndexed() : sg);
    }
  }
  for (const [bx, bz] of [[-12, 21], [12, 21], [-18, 23], [18, 23], [-24, 15], [24, 15]]) {
    pushBoxF(hpBnI, 0.08, 0.44, 0.5, bx - 0.78, 0.22, bz);
    pushBoxF(hpBnI, 0.08, 0.44, 0.5, bx + 0.78, 0.22, bz);
    pushBoxF(hpBnW, 1.85, 0.07, 0.48, bx, 0.46, bz);
    pushBoxF(hpBnW, 1.85, 0.34, 0.07, bx, 0.72, bz - 0.24);
  }
  // 双侧发光医疗导视牌（急诊 / 门诊大厅）
  if (typeof document !== 'undefined') {
    for (const [sx, txt, col] of [[-8.6, '门诊大厅', '#1b5fa8'], [8.6, '急诊通道', '#b82e2e']]) {
      const frame = new THREE.Mesh(new THREE.BoxGeometry(2.1, 3.1, 0.28), colIron);
      frame.position.set(sx, 1.55, 13.4);
      const cv = document.createElement('canvas'); cv.width = 256; cv.height = 384;
      const g2 = cv.getContext('2d');
      g2.fillStyle = col; g2.fillRect(0, 0, 256, 384);
      g2.fillStyle = '#ffffff'; g2.fillRect(108, 42, 40, 120); g2.fillRect(68, 82, 120, 40);
      g2.font = 'bold 46px "Microsoft YaHei", sans-serif'; g2.textAlign = 'center'; g2.textBaseline = 'middle';
      g2.fillText(txt, 128, 260);
      g2.font = '24px "Microsoft YaHei", sans-serif'; g2.fillText('↑ 前方直行', 128, 326);
      const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace;
      const tm = new THREE.MeshStandardMaterial({ map: t, emissiveMap: t, emissive: 0xffffff, emissiveIntensity: 0.12, roughness: 0.32 });
      parkNightMats.push({ mat: tm, maxI: 1.2, baseI: 0.12 });
      const face = new THREE.Mesh(new THREE.PlaneGeometry(1.9, 2.86), tm);
      face.position.set(sx, 1.55, 13.55);
      hospitalDetail.add(frame, face);
    }
  }
  // 8 盏医院庭院灯（严格按 HOSP_ROT 旋转世界坐标落位暖色光池）
  const hpLampP = [], hpLampG = [];
  for (const [lx, lz] of [[-7.2, 2], [7.2, 2], [-7.2, 22], [7.2, 22], [-22, 12.5], [22, 12.5], [-29, 2], [29, 2]]) {
    pushCylF(hpLampP, 0.08, 0.11, 3.8, 8, lx, 1.9, lz);
    pushCylF(hpLampG, 0.16, 0.16, 0.44, 8, lx, 3.92, lz);
    pushBoxF(hpLampP, 0.42, 0.08, 0.42, lx, 4.18, lz);
    const [wx, wz] = toWorldPad(hospitalPadSpec, lx, lz);
    hospitalPools.push(addLampPool(wx, hospitalPadY, wz, HOSP_ROT, { reach: 0, h: 5.8, k: 1.5, warm: true }));
  }
  hospitalDetail.add(
    new THREE.Mesh(mergeGeometries(hpMkG), hpWhite),
    new THREE.Mesh(mergeGeometries(hpYlG), hpYellow),
    new THREE.Mesh(mergeGeometries(hpCurb), colDarkG),
    new THREE.Mesh(mergeGeometries(hpFlwR), new THREE.MeshStandardMaterial({ color: 0xb93c46, roughness: 0.85 })),
    new THREE.Mesh(mergeGeometries(hpFlwY), new THREE.MeshStandardMaterial({ color: 0xd49a34, roughness: 0.85 })),
    new THREE.Mesh(mergeGeometries(hpBnI), colIron),
    new THREE.Mesh(mergeGeometries(hpBnW), colWood),
    new THREE.Mesh(mergeGeometries(hpLampP), colSteel),
    new THREE.Mesh(mergeGeometries(hpLampG), colLampGlow),
  );
  [hpMkG, hpYlG, hpCurb, hpFlwR, hpFlwY, hpBnI, hpBnW, hpLampP, hpLampG].forEach((a) => a.forEach((g) => g.dispose()));
  hospitalPad.add(hospitalDetail);
  hospitalPad.rotation.y = HOSP_ROT;
  const syncHospitalPad = () => {
    hospitalPadY = computeHospitalPadY();
    hospitalPad.position.set(HOSP_CX, hospitalPadY, HOSP_CZ);
    for (const hp of hospitalPools) updateLampPoolY(hp, hospitalPadY);
  };
  syncHospitalPad();
  root.add(hospitalPad);

  // 运城人民公园中式古典景观（门楼牌匾、中心圆广场、荷花池石桥、双廊架、四角花坛、16盏庭院灯、长椅与多环乔木）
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
    for (const hp of peoplesparkPools) updateLampPoolY(hp, peoplesparkPadY);
  };
  syncPeoplesparkPad();
  for (const [lx, lz] of lanternCoords) {
    peoplesparkPools.push(addLampPool(peoplesparkPadSpec.cx + lx, peoplesparkPadY, peoplesparkPadSpec.cz + lz, 0, { reach: 0, h: 5.5, k: 1.55, warm: true }));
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
  // 运城中心汽车站前广场：6 条客运发车位标线、斑马线、双玻璃钢候车连廊、排队护栏石球与 8 盏高灯
  const busDetail = new THREE.Group();
  busDetail.name = 'busterminal_detail';
  const bsWhite = [], bsYellow = [], bsSteelG = [], bsGlassG = [], bsWoodG = [], bsGlowG = [], bsCurbG = [], bsFlwG = [];
  // 6 处城际大巴发车泊位（左右各 3，中轴 x in [-8, +8] 保持通畅）
  for (const bx of [-34, -24, -14, 14, 24, 34]) {
    pushBoxF(bsWhite, 0.18, 0.04, 16.0, bx - 3.6, 0.04, 15.0);
    pushBoxF(bsWhite, 0.18, 0.04, 16.0, bx + 3.6, 0.04, 15.0);
    pushBoxF(bsYellow, 6.2, 0.04, 0.28, bx, 0.04, 7.2);
    pushBoxF(bsYellow, 6.2, 0.04, 0.28, bx, 0.04, 22.8);
  }
  // 站前人行斑马线
  for (let x = -6.0; x <= 6.0; x += 1.5) pushBoxF(bsWhite, 0.68, 0.04, 4.6, x, 0.045, 0.5);
  // 站台边缘安全护栏 + 阻车石球 + 4 组花坛
  for (const side of [-1, 1]) {
    for (let i = 0; i < 6; i++) {
      const rx = side * (6.2 + i * 5.2);
      pushCylF(bsSteelG, 0.06, 0.06, 1.05, 6, rx, 0.6, -5.2);
      if (i < 5) pushBoxF(bsSteelG, 5.2, 0.08, 0.08, rx + side * 2.6, 1.05, -5.2);
    }
    for (const sx of [5.8, 12.0]) {
      const sp = new THREE.SphereGeometry(0.32, 8, 6);
      sp.translate(side * sx, 0.36, -4.4);
      bsCurbG.push(sp.index ? sp.toNonIndexed() : sp);
    }
    for (const fx of [10.5, 31.5]) {
      pushBoxF(bsCurbG, 4.2, 0.45, 2.2, side * fx, 0.30, -8.5);
      for (let j = -1; j <= 1; j++) {
        const fg = new THREE.SphereGeometry(0.55, 7, 5);
        fg.scale(1.15, 0.65, 1.0);
        fg.translate(side * fx + j * 1.15, 0.64, -8.5);
        bsFlwG.push(fg.index ? fg.toNonIndexed() : fg);
      }
    }
  }
  // 2 座现代玻璃钢候车连廊（local x=±20, z=-9.5）
  for (const sx of [-20, 20]) {
    for (const dx of [-4.2, 0, 4.2]) pushCylF(bsSteelG, 0.12, 0.14, 3.2, 8, sx + dx, 1.65, -9.8);
    pushBoxF(bsSteelG, 10.2, 0.22, 3.6, sx, 3.30, -9.2);
    pushBoxF(bsGlassG, 9.6, 0.08, 3.2, sx, 3.44, -9.2);
    pushBoxF(bsGlowG, 8.8, 0.08, 0.32, sx, 3.16, -9.2);
    pushBoxF(bsWoodG, 6.8, 0.08, 0.56, sx, 0.54, -9.8);
  }
  // 8 盏双臂站前广场高灯（严格按 busterminalPadSpec.rot 旋转世界坐标）
  for (const [lx, lz] of [[-10, 4], [10, 4], [-28, 4], [28, 4], [-10, 26], [10, 26], [-28, 26], [28, 26]]) {
    pushCylF(bsSteelG, 0.10, 0.16, 7.2, 8, lx, 3.6, lz);
    pushBoxF(bsSteelG, 2.2, 0.10, 0.10, lx, 7.05, lz);
    for (const dx of [-0.95, 0.95]) pushBoxF(bsGlowG, 0.58, 0.16, 0.36, lx + dx, 6.95, lz);
    const [wx, wz] = toWorldPad(busterminalPadSpec, lx, lz);
    busterminalPools.push(addLampPool(wx, busterminalPadY, wz, busterminalPadSpec.rot || 0, { reach: 0, h: 8.5, k: 1.7, warm: true }));
  }
  for (const [lx, lz] of [[0, 26], [0, 34]]) {
    const [wx, wz] = toWorldPad(busterminalPadSpec, lx, lz);
    busterminalPools.push(addLampPool(wx, busterminalPadY, wz, busterminalPadSpec.rot || 0, { reach: 0, h: 7.2, k: 1.45, warm: true }));
  }
  busDetail.add(
    new THREE.Mesh(mergeGeometries(bsWhite), hpWhite),
    new THREE.Mesh(mergeGeometries(bsYellow), hpYellow),
    new THREE.Mesh(mergeGeometries(bsSteelG), colIron),
    new THREE.Mesh(mergeGeometries(bsGlassG), new THREE.MeshStandardMaterial({ color: 0x6ea0c4, transparent: true, opacity: 0.45, roughness: 0.18, metalness: 0.3 })),
    new THREE.Mesh(mergeGeometries(bsWoodG), colWood),
    new THREE.Mesh(mergeGeometries(bsGlowG), colLampGlow),
    new THREE.Mesh(mergeGeometries(bsCurbG), colDarkG),
    new THREE.Mesh(mergeGeometries(bsFlwG), new THREE.MeshStandardMaterial({ color: 0x3b6e3c, roughness: 0.88 })),
  );
  [bsWhite, bsYellow, bsSteelG, bsGlassG, bsWoodG, bsGlowG, bsCurbG, bsFlwG].forEach((a) => a.forEach((g) => g.dispose()));
  busterminalPad.add(busDetail);
  busterminalPad.rotation.y = busterminalPadSpec.rot || 0;
  const syncBusterminalPad = () => {
    busterminalPadY = computeBusterminalPadY();
    busterminalPad.position.set(busterminalPadSpec.cx, busterminalPadY, busterminalPadSpec.cz);
    for (const hp of busterminalPools) updateLampPoolY(hp, busterminalPadY);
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
