// modules/civicbuildings.js — Wave-3 十栋 CC0-1.0 公共与商业建筑全城部署（日常游玩默认开，门禁镜头默认关，?wave3=0 关闭）
// 接入 modules/placement.js 统一占位与 CIV/COM 用地约束，并在主城区/北部 DEM 就绪后自动贴合地面高度
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';

const SPECS = {
  universidade: { file: 'universidade_opt.glb', scale: 6.8, baseSpan: 6.0, r: 22.0 },
  hospital: { file: 'hospital_opt.glb', scale: 6.5, baseSpan: 4.0, r: 15.0 },
  escola: { file: 'escola_opt.glb', scale: 6.5, baseSpan: 4.0, r: 15.0 },
  prefeitura: { file: 'prefeitura_opt.glb', scale: 6.5, baseSpan: 4.0, r: 15.0 },
  biblioteca: { file: 'biblioteca_opt.glb', scale: 7.0, baseSpan: 2.01, r: 9.0 },
  bombeiros: { file: 'bombeiros_opt.glb', scale: 6.5, baseSpan: 2.0, r: 8.5 },
  posto_saude: { file: 'posto_saude_opt.glb', scale: 6.5, baseSpan: 2.01, r: 8.5 },
  shopping: { file: 'shopping_opt.glb', scale: 6.8, baseSpan: 3.9, r: 15.5 },
  mercado: { file: 'mercado_opt.glb', scale: 6.8, baseSpan: 1.9, r: 8.5 },
  loja_esquina: { file: 'loja_esquina_opt.glb', scale: 6.5, baseSpan: 1.92, r: 8.5 },
};

const CORE_LANDMARK_CENTERS = [
  [3240.8, -2653.8], // 运城博物馆
  [2976.6, -3139.5], // 运城万达广场
  [3487.8, -2213.8], // 运城市中心医院
  [-546.5, -1291.0], // 运城站
  [643.6, -1437.9], // 南风广场
  [-1222.9, -9386.6], // 运城北站
  [4145.9, -11347.4], // 运城盐湖国际机场
];

const HERO_ANCHORS = [
  // P8 运城学院大学城组团（传送落地在正前方 (-6167.9, -12111.0)，正面朝北望向三栋教学与图书馆建筑）
  { key: 'universidade', x: -6167.9, z: -12155.7, yaw: 0, scale: 6.8, r: 22 },
  { key: 'escola', x: -6228.0, z: -12150.0, yaw: 0, scale: 6.2, r: 14 },
  { key: 'biblioteca', x: -6112.0, z: -12150.0, yaw: 0, scale: 6.8, r: 9 },
  // P5 运城市中心医院主楼已由 Wave 4 W4_02 (3474, -2248) 接管，仅保留东侧社区服务站避免重影穿模
  { key: 'posto_saude', x: 3522.0, z: -2236.0, yaw: 0.35, scale: 6.4, r: 8.5 },
  // N0 盐湖区人民医院（位于急救车与防撞通道北后方 26 m）
  { key: 'hospital', x: -406.1, z: -640.0, yaw: 0, scale: 5.6, r: 13 },
  // P5 万达广场周边商业组团（严格避让万达与博物馆净空区）
  { key: 'shopping', x: 2850.0, z: -3150.0, yaw: -1.31, scale: 6.8, r: 15.5 },
  { key: 'mercado', x: 2910.0, z: -3255.0, yaw: -1.31, scale: 6.8, r: 8.5 },
  { key: 'loja_esquina', x: 3085.0, z: -3040.0, yaw: -1.31, scale: 6.5, r: 8.5 },
  // P4/P5 城区配套市政与消防站
  { key: 'prefeitura', x: 1680.3, z: -743.4, yaw: 0, scale: 6.5, r: 15 },
  { key: 'bombeiros', x: 1309.3, z: -702.4, yaw: 0.15, scale: 6.5, r: 8.5 },
];

export async function init(scene, { atlas = null, heightAt, lighting, placement } = {}) {
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  const M4B = import.meta.env.BASE_URL + 'models/m4/buildings/';
  const _Q = typeof location !== 'undefined' ? new URLSearchParams(location.search) : null;
  const _IS_SHOT = !!(_Q && (_Q.get('cam') || _Q.get('lookdev') || _Q.get('shot')));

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
    const sy = !_IS_SHOT ? window.__yhSurfaceGroundAt?.(x, z) : null;
    if (Number.isFinite(sy) && Number.isFinite(by) && Math.abs(sy - by) < 35) return Math.max(sy, by);
    return Number.isFinite(sy) ? sy : by;
  };

  const COLLEGE_SAMPLES = [
    [-6167.9, -12111.0],
    [-6167.9, -12155.7],
    [-6228.0, -12150.0],
    [-6112.0, -12150.0],
    [-6167.9, -12138.0],
  ];
  const computeCollegePadY = () => Math.max(...COLLEGE_SAMPLES.map(([px, pz]) => sampleSurfaceOrBase(px, pz))) + 0.35;
  const inCollegePad = (x, z) => Math.abs(x + 6167.9) <= 140 && Math.abs(z + 12138.0) <= 120;
  let collegePadY = computeCollegePadY();
  window.__collegePadHeightAt = (x, z) => (!_IS_SHOT && inCollegePad(x, z) ? collegePadY + 0.03 : null);

  const HOSP_CX = 3478.0, HOSP_CZ = -2236.0, HOSP_ROT = 0.35;
  const HOSP_COS = Math.cos(HOSP_ROT), HOSP_SIN = Math.sin(HOSP_ROT);
  const inHospitalPad = (x, z) => {
    const dx = x - HOSP_CX, dz = z - HOSP_CZ;
    const lx = dx * HOSP_COS - dz * HOSP_SIN;
    const lz = dx * HOSP_SIN + dz * HOSP_COS;
    return Math.abs(lx) <= 42 && Math.abs(lz) <= 38;
  };
  const HOSP_SAMPLES = [
    [3474.0, -2248.0],
    [3483.6, -2221.7],
    [3478.0, -2236.0],
    [3455.0, -2244.0],
    [3502.0, -2228.0],
  ];
  const computeHospitalPadY = () => Math.max(...HOSP_SAMPLES.map(([px, pz]) => sampleSurfaceOrBase(px, pz))) + 0.25;
  let hospitalPadY = computeHospitalPadY();
  window.__hospitalPadHeightAt = (x, z) => (!_IS_SHOT && inHospitalPad(x, z) ? hospitalPadY + 0.03 : null);

  const slots = Object.fromEntries(Object.keys(SPECS).map(k => [k, []]));
  const tryPlace = (key, x, z, yaw, scale, opts = {}) => {
    const spec = SPECS[key];
    if (!spec) return false;
    const sc = scale ?? spec.scale;
    const rad = opts.r ?? (spec.baseSpan * sc * 0.52);
    if (placement) {
      const res = placement.claim({
        x,
        z,
        r: rad,
        tag: 'civic_bldg',
        owner: 'civicbuildings.js',
        allowCore: false,
        allowBuilding: true,
        junctionClear: opts.junctionClear ?? 16,
        allowedZones: opts.allowedZones ?? null,
        deniedZones: opts.deniedZones ?? ['WATER', 'SALT', 'AIR', 'PARK', 'GRN'],
      });
      if (!res.ok) return false;
    }
    const baseY = inCollegePad(x, z) ? collegePadY : sampleY(x, z);
    slots[key].push({ x, y: baseY - 0.05, z, yaw, scale: sc });
    return true;
  };

  // 1) 层 A：重点公建与商业组团精确落位
  for (const h of HERO_ANCHORS) {
    tryPlace(h.key, h.x, h.z, h.yaw, h.scale, { r: h.r, junctionClear: 14 });
  }

  // 2) 层 B：基于全城细颗粒 CIV / COM 地块自动匹配建筑原型
  const CIV_CYCLE = ['escola', 'hospital', 'prefeitura', 'biblioteca', 'bombeiros', 'posto_saude'];
  const COM_CYCLE = ['shopping', 'mercado', 'loja_esquina'];
  let civIdx = 0;
  let comIdx = 0;
  if (Array.isArray(atlas?.parcels)) {
    for (const p of atlas.parcels) {
      if ((p.lu !== 'CIV' && p.lu !== 'COM') || !Array.isArray(p.p) || p.p.length < 3) continue;
      let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
      for (const [px, pz] of p.p) {
        if (px < x0) x0 = px;
        if (px > x1) x1 = px;
        if (pz < z0) z0 = pz;
        if (pz > z1) z1 = pz;
      }
      const cx = (x0 + x1) * 0.5;
      const cz = (z0 + z1) * 0.5;
      const minSpan = Math.min(x1 - x0, z1 - z0);
      if (minSpan < 26) continue;
      if (Math.hypot(cx, cz) < 220) continue;
      if (CORE_LANDMARK_CENTERS.some(([lx, lz]) => Math.hypot(cx - lx, cz - lz) < 120)) continue;

      const key = p.lu === 'CIV'
        ? CIV_CYCLE[civIdx++ % CIV_CYCLE.length]
        : COM_CYCLE[comIdx++ % COM_CYCLE.length];
      const spec = SPECS[key];
      const maxScale = (minSpan * 0.45) / spec.baseSpan;
      const sc = Math.max(4.2, Math.min(spec.scale, maxScale));
      const yaw = ((Math.abs(Math.round(cx)) % 4) * Math.PI) * 0.5;
      tryPlace(key, cx, cz, yaw, sc, {
        junctionClear: 18,
        allowedZones: [p.lu],
        deniedZones: ['WATER', 'SALT', 'AIR', 'PARK', 'GRN'],
      });
    }
  }

  const root = new THREE.Group();
  root.name = 'm4_wave3_civic_buildings';
  scene.add(root);

  const updaters = [];
  const loadInstanced = async (key) => {
    const spec = SPECS[key];
    const list = slots[key];
    if (!spec || !list?.length) return;
    window.__yhPending = (window.__yhPending || 0) + 1;
    try {
      const gltf = await loader.loadAsync(M4B + spec.file);
      gltf.scene.updateMatrixWorld(true);
      const sceneBox = new THREE.Box3().setFromObject(gltf.scene);
      const yOffset = Number.isFinite(sceneBox.min.y) ? -sceneBox.min.y : 0;
      const parts = [];
      gltf.scene.traverse(o => {
        if (o.isMesh) {
          const g = o.geometry.clone();
          g.applyMatrix4(o.matrixWorld);
          if (yOffset) g.translate(0, yOffset, 0);
          parts.push({ geo: g, mat: o.material });
        }
      });
      const dummy = new THREE.Object3D();
      const meshes = [];
      for (const { geo, mat } of parts) {
        const im = new THREE.InstancedMesh(geo, mat, list.length);
        im.castShadow = true;
        im.receiveShadow = true;
        for (let i = 0; i < list.length; i++) {
          const rec = list[i];
          dummy.position.set(rec.x, rec.y, rec.z);
          dummy.rotation.set(0, rec.yaw, 0);
          dummy.scale.setScalar(rec.scale);
          dummy.updateMatrix();
          im.setMatrixAt(i, dummy.matrix);
        }
        im.instanceMatrix.needsUpdate = true;
        im.computeBoundingSphere();
        root.add(im);
        meshes.push(im);
      }
      updaters.push(() => {
        for (let i = 0; i < list.length; i++) {
          const rec = list[i];
          const ny = (inCollegePad(rec.x, rec.z) ? collegePadY : sampleY(rec.x, rec.z)) - 0.05;
          if (Math.abs(ny - rec.y) > 0.05 && Math.abs(ny - rec.y) < 200) {
            rec.y = ny;
            dummy.position.set(rec.x, rec.y, rec.z);
            dummy.rotation.set(0, rec.yaw, 0);
            dummy.scale.setScalar(rec.scale);
            dummy.updateMatrix();
            for (const im of meshes) {
              im.setMatrixAt(i, dummy.matrix);
              im.instanceMatrix.needsUpdate = true;
            }
          }
        }
      });
    } catch (e) {
      console.warn('civicbuildings load failed:', key, e?.message || e);
    } finally {
      window.__yhPending--;
    }
  };

  await Promise.all(Object.keys(SPECS).map(loadInstanced));

  // 运城学院校区广场地坪托底（多点取最高地面并加 12m 裙边，确保绝不被粗糙 dist-ground 倾斜三角面掩埋）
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
    collegePad.position.set(-6167.9, collegePadY, -12138.0);
  };
  if (!_IS_SHOT) {
    syncCollegePad();
    root.add(collegePad);
  }

  // 运城市中心医院干爽花岗岩前广场地坪（带 10m 裙边，防止与周边地形/路网高差穿插）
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
  if (!_IS_SHOT) {
    syncHospitalPad();
    root.add(hospitalPad);
  }

  lighting?.register?.(root);

  const suppressHeroWhiteBoxes = () => {
    if (_IS_SHOT) return;
    const M4 = new THREE.Matrix4();
    scene.traverse(o => {
      if (!o.isMesh || o.isInstancedMesh || !o.geometry?.attributes?.position) return;
      if (o.userData?.cityGround || o.userData?.cityKind) return;
      const nm = o.name || '';
      const isDistBld = nm === 'dist-bn' || nm === 'dist-bld';
      const isCityBld = nm === 'city-l0' || nm === 'city-l1' || nm === 'city-l2' || nm === 'city-band' || !!o.userData?.cityWalls;
      if (!isDistBld && !isCityBld) return;
      const g = o.geometry, posAttr = g.attributes.position, idx = g.index;
      o.updateMatrixWorld(true);
      M4.copy(o.matrixWorld);
      const e = M4.elements;
      const toW = (vi) => {
        const x = posAttr.getX(vi), y = posAttr.getY(vi), z = posAttr.getZ(vi);
        return [e[0] * x + e[4] * y + e[8] * z + e[12], e[2] * x + e[6] * y + e[10] * z + e[14]];
      };
      let changed = false;
      const cnt = idx ? idx.count : posAttr.count;
      for (let t = 0; t + 2 < cnt; t += 3) {
        const i0 = idx ? idx.getX(t) : t, i1 = idx ? idx.getX(t + 1) : t + 1, i2 = idx ? idx.getX(t + 2) : t + 2;
        const p0 = toW(i0), p1 = toW(i1), p2 = toW(i2);
        const cx = (p0[0] + p1[0] + p2[0]) / 3, cz = (p0[1] + p1[1] + p2[1]) / 3;
        const hitCollege = isDistBld && Math.hypot(cx + 6167.9, cz + 12155.7) < 88;
        const hitHospital = isCityBld && Math.hypot(cx - 3474.0, cz + 2248.0) < 46;
        if (hitCollege || hitHospital) {
          posAttr.setY(i0, -250); posAttr.setY(i1, -250); posAttr.setY(i2, -250);
          changed = true;
        }
      }
      if (changed) { posAttr.needsUpdate = true; g.computeBoundingSphere(); }
    });
  };

  const syncHeights = () => { if (!_IS_SHOT) { syncCollegePad(); syncHospitalPad(); } updaters.forEach(fn => fn()); suppressHeroWhiteBoxes(); };
  window.__syncWave3Heights = syncHeights;
  setTimeout(syncHeights, 2000);
  setTimeout(syncHeights, 6000);

  window.__wave3Stats = {
    byType: Object.fromEntries(Object.entries(slots).map(([k, v]) => [k, v.length])),
    total: Object.values(slots).reduce((acc, v) => acc + v.length, 0),
  };
  return window.__wave3Stats;
}
