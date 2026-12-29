// 10B 写实交通工具（小蓝 v2 / 家用三厢轿车）与微软 Rocketbox 骨骼行人模块（日常游玩默认开）
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';
import { loadGLBCached } from '../core/json_cache.js';
import { SPOTS } from '../core/spot_registry.js';

const NPC_FILES = [
  'npc_youth_male.glb',
  'npc_youth_female.glb',
  'npc_elder.glb',
  'npc_student.glb',
];

export const DOWNTOWN_HUB_NPC_ANCHORS = [
  { hub: 'jiefang_hongqi', x: 148.0, z: -354.0, yaw: 0.5, walkRadius: 4.0, speed: 1.06, phase: 0.4, onPlatform: false, isOuter: true },
  { hub: 'jiefang_hongqi', x: 154.0, z: -360.0, yaw: -1.1, walkRadius: 0, speed: 0, phase: 1.3, onPlatform: false, isOuter: true },
  { hub: 'nanfeng_renmin', x: 764.0, z: -1246.0, yaw: 0.8, walkRadius: 4.2, speed: 1.08, phase: 0.9, onPlatform: false, isOuter: true },
  { hub: 'nanfeng_renmin', x: 804.0, z: -1210.0, yaw: -0.7, walkRadius: 3.8, speed: 1.04, phase: 2.1, onPlatform: false, isOuter: true },
  { hub: 'renmin_hongqi', x: 964.0, z: -778.0, yaw: 1.2, walkRadius: 3.8, speed: 1.05, phase: 0.6, onPlatform: false, isOuter: true },
  { hub: 'renmin_hongqi', x: 970.0, z: -784.0, yaw: -1.4, walkRadius: 0, speed: 0, phase: 1.8, onPlatform: false, isOuter: true },
  { hub: 'zhongyin_hongqi', x: 1572.0, z: -1012.0, yaw: 0.3, walkRadius: 3.6, speed: 1.04, phase: 1.2, onPlatform: false, isOuter: true },
  { hub: 'zhongyin_hongqi', x: 1578.0, z: -1026.0, yaw: 2.2, walkRadius: 0, speed: 0, phase: 2.5, onPlatform: false, isOuter: true },
  { hub: 'renmin_yudu', x: 574.0, z: -1720.0, yaw: -0.4, walkRadius: 3.8, speed: 1.07, phase: 0.7, onPlatform: false, isOuter: true },
  { hub: 'renmin_yudu', x: 580.0, z: -1714.0, yaw: 1.5, walkRadius: 0, speed: 0, phase: 1.6, onPlatform: false, isOuter: true },
];

export const OLD_TOWN_PED_NPC_ANCHORS = [
  { hub: 'gujie_south', x: 76.0, z: 196.0, yaw: 0.4, walkRadius: 3.6, speed: 1.02, phase: 0.5, onPlatform: false, isOuter: true },
  { hub: 'gujie_south', x: 115.0, z: 296.0, yaw: -0.9, walkRadius: 3.8, speed: 1.05, phase: 1.7, onPlatform: false, isOuter: true },
  { hub: 'gujie_north', x: -52.0, z: -148.0, yaw: 1.1, walkRadius: 3.4, speed: 1.0, phase: 0.8, onPlatform: false, isOuter: true },
  { hub: 'gujie_north', x: -70.0, z: -200.0, yaw: -1.4, walkRadius: 3.2, speed: 0.98, phase: 2.2, onPlatform: false, isOuter: true },
  { hub: 'bayi_market', x: -260.0, z: -1013.0, yaw: 0.1, walkRadius: 3.6, speed: 1.02, phase: 0.4, onPlatform: false, isOuter: true },
  { hub: 'bayi_market', x: -210.0, z: -1011.0, yaw: 3.0, walkRadius: 3.4, speed: 1.0, phase: 1.9, onPlatform: false, isOuter: true },
];

export const NANFENG_PLAZA_NPC_ANCHORS = [
  { hub: 'nanfeng_plaza', x: 548.0, z: -1410.0, yaw: 0.6, walkRadius: 4.0, speed: 0.98, phase: 0.3, onPlatform: false, isOuter: true },
  { hub: 'nanfeng_plaza', x: 590.0, z: -1412.0, yaw: -1.1, walkRadius: 3.6, speed: 0.96, phase: 1.4, onPlatform: false, isOuter: true },
  { hub: 'nanfeng_plaza', x: 544.0, z: -1452.0, yaw: 1.2, walkRadius: 3.8, speed: 0.95, phase: 2.3, onPlatform: false, isOuter: true },
  { hub: 'nanfeng_plaza', x: 592.0, z: -1450.0, yaw: -0.5, walkRadius: 4.2, speed: 0.97, phase: 3.1, onPlatform: false, isOuter: true },
];

function ik2(a, c, l1, l2, pole) {
  const d = new THREE.Vector3().subVectors(c, a);
  let L = d.length();
  const u = d.clone().normalize();
  L = Math.min(L, Math.max(0.05, l1 + l2 - 1e-4));
  const x = (l1 * l1 - l2 * l2 + L * L) / (2 * L);
  const h = Math.sqrt(Math.max(0, l1 * l1 - x * x));
  const pv = pole.clone().addScaledVector(u, -pole.dot(u));
  if (pv.lengthSq() > 1e-6) pv.normalize();
  else pv.set(0, 1, 0);
  return a.clone().addScaledVector(u, x).addScaledVector(pv, h);
}

// 将父骨骼指向子骨骼的当前世界方向旋转到 targetWorldDir，消除不同骨架局部轴向差异
function aimBoneToward(parentBone, childBone, targetWorldPos) {
  if (!parentBone || !childBone) return;
  parentBone.updateMatrixWorld(true);
  const pW = new THREE.Vector3();
  const cW = new THREE.Vector3();
  parentBone.getWorldPosition(pW);
  childBone.getWorldPosition(cW);
  const curDir = cW.sub(pW);
  const wantDir = targetWorldPos.clone().sub(pW);
  if (curDir.lengthSq() < 1e-8 || wantDir.lengthSq() < 1e-8) return;
  curDir.normalize();
  wantDir.normalize();
  const deltaW = new THREE.Quaternion().setFromUnitVectors(curDir, wantDir);
  const pWorldQ = new THREE.Quaternion();
  const parentOfParentQ = new THREE.Quaternion();
  parentBone.getWorldQuaternion(pWorldQ);
  if (parentBone.parent) parentBone.parent.getWorldQuaternion(parentOfParentQ);
  const targetWorldQ = deltaW.multiply(pWorldQ);
  parentBone.quaternion.copy(parentOfParentQ.invert().multiply(targetWorldQ));
  parentBone.updateMatrixWorld(true);
}

function getBone(root, name) {
  const alt = name.replace(/ /g, '_');
  let found = null;
  root.traverse((o) => {
    if (!found && o.isBone && (o.name === name || o.name === alt)) found = o;
  });
  return found;
}

export function poseRocketboxSeated(riderRoot) {
  // 必须在挂载进 ebike 之前（root.parent === null，纯车体局部坐标系 +Z 朝前）执行世界坐标求逆
  riderRoot.position.set(0, 0, 0);
  riderRoot.rotation.set(0, 0, 0);
  riderRoot.updateMatrixWorld(true);

  const pelvis = getBone(riderRoot, 'Bip01 Pelvis');
  if (pelvis) {
    const pPos = new THREE.Vector3();
    pelvis.getWorldPosition(pPos);
    riderRoot.position.set(0, 0.87 - pPos.y, -0.14 - pPos.z);
    riderRoot.updateMatrixWorld(true);
  }

  // 绕 +X 轴前倾脊柱（头向 +Z 方向略倾约 16°）使双手自然够到车把
  const spine = getBone(riderRoot, 'Bip01 Spine');
  if (spine) {
    const sW = new THREE.Quaternion();
    const pW = new THREE.Quaternion();
    spine.getWorldQuaternion(sW);
    if (spine.parent) spine.parent.getWorldQuaternion(pW);
    const leanQ = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), 0.28);
    spine.quaternion.copy(pW.invert().multiply(leanQ.multiply(sW)));
    spine.updateMatrixWorld(true);
  }

  for (const side of ['L', 'R']) {
    const s = side === 'L' ? 1 : -1;
    const thigh = getBone(riderRoot, `Bip01 ${side} Thigh`);
    const calf = getBone(riderRoot, `Bip01 ${side} Calf`);
    const foot = getBone(riderRoot, `Bip01 ${side} Foot`);
    if (thigh && calf && foot) {
      const hipW = new THREE.Vector3();
      const kneeW = new THREE.Vector3();
      const ankW = new THREE.Vector3();
      thigh.getWorldPosition(hipW);
      calf.getWorldPosition(kneeW);
      foot.getWorldPosition(ankW);
      const l1 = Math.max(0.2, hipW.distanceTo(kneeW));
      const l2 = Math.max(0.2, kneeW.distanceTo(ankW));
      const footTgt = new THREE.Vector3(s * 0.14, 0.44, 0.16);
      const kneeTgt = ik2(hipW, footTgt, l1, l2, new THREE.Vector3(s * 0.12, 0.45, 0.9).normalize());
      aimBoneToward(thigh, calf, kneeTgt);
      aimBoneToward(calf, foot, footTgt);
    }

    const uArm = getBone(riderRoot, `Bip01 ${side} UpperArm`);
    const fArm = getBone(riderRoot, `Bip01 ${side} Forearm`);
    const hand = getBone(riderRoot, `Bip01 ${side} Hand`);
    if (uArm && fArm && hand) {
      const shW = new THREE.Vector3();
      const elW = new THREE.Vector3();
      const hdW = new THREE.Vector3();
      uArm.getWorldPosition(shW);
      fArm.getWorldPosition(elW);
      hand.getWorldPosition(hdW);
      const l1 = Math.max(0.15, shW.distanceTo(elW));
      const l2 = Math.max(0.15, elW.distanceTo(hdW));
      const gripTgt = new THREE.Vector3(s * 0.27, 0.97, 0.40);
      const elTgt = ik2(shW, gripTgt, l1, l2, new THREE.Vector3(s * 0.45, -0.7, -0.25).normalize());
      aimBoneToward(uArm, fArm, elTgt);
      aimBoneToward(fArm, hand, gripTgt);
    }
  }
}

function prepModel(obj) {
  obj.traverse((o) => {
    if (o.isMesh) {
      o.castShadow = true;
      o.receiveShadow = true;
      o.frustumCulled = false;
      if (o.material?.map) o.material.map.anisotropy = 4;
    }
  });
}

function clipByName(clips, re) {
  return clips.find((c) => re.test(c.name)) || clips[0] || null;
}

export async function initMobilityNpc({
  scene,
  avatar,
  ebike,
  car,
  groundAt,
  lighting,
  camera,
  baseUrl = './',
}) {
  const cleanBase = baseUrl.endsWith('/') ? baseUrl : baseUrl + '/';
  const loader = new GLTFLoader();
  loader.setMeshoptDecoder(MeshoptDecoder);

  const root = new THREE.Group();
  root.name = 'MobilityNpcRoot';
  scene.add(root);

  const coldOpt = typeof location !== 'undefined' ? new URLSearchParams(location.search).get('coldopt') !== '0' : false;
  const initCamDist = camera?.position ? Math.hypot(camera.position.x, camera.position.z) : 999;
  const deferExtraNpcs = coldOpt && initCamDist < 120;
  const eagerNpcFiles = deferExtraNpcs ? NPC_FILES.slice(0, 2) : NPC_FILES;
  const lazyNpcFiles = deferExtraNpcs ? NPC_FILES.slice(2) : [];

  const [xiaolanGltf, sedanGltf, ...npcGltfs] = await Promise.all([
    loadGLBCached(loader, cleanBase + 'models/veh/veh_xiaolan_v2.glb', { cache: false, retries: 2 }).catch(() => null),
    loadGLBCached(loader, cleanBase + 'models/veh/veh_sedan_family.glb', { cache: true, retries: 2 }).catch(() => null),
    ...eagerNpcFiles.map((f) => loadGLBCached(loader, cleanBase + 'models/npc/' + f, { cache: false, retries: 2 }).catch(() => null)),
  ]);

  const npcTemplates = npcGltfs.filter(Boolean);
  const maleTemplate = npcTemplates[0] || null;

  // A. 玩家步行角色换装 10B 写实青年男（Idle / Walk 平滑混合）
  let playerMixer = null;
  let idleAct = null;
  let walkAct = null;
  let hasPlayerNpc = false;
  if (avatar && maleTemplate) {
    const pNpc = SkeletonUtils.clone(maleTemplate.scene);
    pNpc.name = 'player-npc-10b';
    prepModel(pNpc);
    for (const c of avatar.children) c.visible = false;
    avatar.add(pNpc);
    hasPlayerNpc = true;
    const idleClip = clipByName(maleTemplate.animations, /idle/i);
    const walkClip = clipByName(maleTemplate.animations, /walk/i);
    playerMixer = new THREE.AnimationMixer(pNpc);
    if (idleClip) {
      idleAct = playerMixer.clipAction(idleClip);
      idleAct.play();
    }
    if (walkClip) {
      walkAct = playerMixer.clipAction(walkClip);
      walkAct.setEffectiveWeight(0);
      walkAct.play();
    }
    lighting?.register?.(pNpc);
  }

  // B. 玩家电动车换装小蓝 v2 + 坐姿写实骑手（彻底解决无腿胶囊悬空 #2）
  const bikeWheels = [];
  let hasBikeModel = false;
  if (ebike && xiaolanGltf) {
    const bikeObj = xiaolanGltf.scene.clone(true);
    bikeObj.name = 'player-ebike-10b';
    prepModel(bikeObj);
    for (const c of ebike.children) c.visible = false;
    bikeObj.traverse((o) => {
      if (o.name === 'wheel_front' || o.name === 'wheel_rear') bikeWheels.push(o);
    });
    ebike.add(bikeObj);
    hasBikeModel = true;

    if (maleTemplate) {
      const riderNpc = SkeletonUtils.clone(maleTemplate.scene);
      riderNpc.name = 'player-ebike-rider-10b';
      prepModel(riderNpc);
      poseRocketboxSeated(riderNpc);
      ebike.add(riderNpc);
    }
    lighting?.register?.(ebike);
  }

  // C. 玩家汽车换装 10B 家用三厢轿车 + 四轮滚动（解决双层方砖 #15）
  const carWheels = [];
  let hasCarModel = false;
  if (car && sedanGltf) {
    const carObj = sedanGltf.scene.clone(true);
    carObj.name = 'player-car-10b';
    prepModel(carObj);
    for (const c of car.children) c.visible = false;
    carObj.traverse((o) => {
      if (/^wheel_(fl|fr|rl|rr)$/i.test(o.name)) carWheels.push(o);
    });
    car.add(carObj);
    hasCarModel = true;
    lighting?.register?.(car);
  }

  // D. 盐湖圆形观景台 + 钟楼广场写实动态行人（上限 14 人 + 115 m 距离裁剪省帧率）
  const npcs = [];
  const sampleY = (x, z) => {
    const gy = typeof groundAt === 'function' ? groundAt(x, z) : 0;
    return Number.isFinite(gy) ? gy : 0;
  };

  if (npcTemplates.length) {
    const anchors = [];
    const slPts = Array.isArray(window.__slPlatformNpcPts) && window.__slPlatformNpcPts.length
      ? window.__slPlatformNpcPts
      : [
          [1942.0, 2518.0, -41.0],
          [1932.5, 2546.0, -41.0],
          [1968.0, 2514.0, -41.0],
          [1974.0, 2538.0, -41.0],
          [1956.0, 2504.0, -41.0],
          [1936.0, 2566.0, -41.0],
          [1964.0, 2574.0, -41.0],
          [1945.0, 2581.0, -41.0],
          [1978.0, 2562.0, -41.0],
          [1930.0, 2530.0, -41.0],
        ];
    slPts.slice(0, 10).forEach(([x, z, py], i) => {
      anchors.push({
        x,
        z,
        y: Number.isFinite(py) ? py : sampleY(x, z),
        yaw: (i * 1.37) % (Math.PI * 2),
        walkRadius: i % 2 === 0 ? 4.5 : 0,
        speed: 1.05 + (i % 3) * 0.12,
        phase: i * 1.1,
        onPlatform: true,
      });
    });

    // 钟楼周边宽阔石板人行区 4 名散步行人
    const zhonglouWalkers = [
      { x: -10.5, z: -26.0, yaw: 0.4, walkRadius: 5.5, speed: 1.15, phase: 0.3 },
      { x: 14.0, z: -34.0, yaw: -1.1, walkRadius: 4.8, speed: 1.08, phase: 1.8 },
      { x: -16.0, z: 24.0, yaw: 1.9, walkRadius: 5.0, speed: 1.12, phase: 2.9 },
      { x: 22.0, z: 18.0, yaw: 2.6, walkRadius: 0, speed: 0, phase: 0.5 },
    ];
    for (const w of zhonglouWalkers) anchors.push({ ...w, y: sampleY(w.x, w.z), onPlatform: false });

    // 人民公园、中心医院前广场、中心汽车站广场、鼓楼与红旗街各 2 名动态行人（距离 <115 m 才显示/更新）
    for (const key of ['peoplespark', 'hospital', 'busterminal']) {
      const sp = SPOTS[key];
      if (!sp) continue;
      anchors.push(
        { x: sp.wx - 8.5, z: sp.wz + 4.5, yaw: 0.6, walkRadius: 4.2, speed: 1.02, phase: 0.7, onPlatform: false, isOuter: true },
        { x: sp.wx + 9.0, z: sp.wz + 3.0, yaw: -1.2, walkRadius: 0, speed: 0, phase: 1.5, onPlatform: false, isOuter: true }
      );
    }
    if (SPOTS.gulou) {
      anchors.push(
        { x: SPOTS.gulou.wx - 7.5, z: SPOTS.gulou.wz + 4.0, yaw: 0.4, walkRadius: 4.2, speed: 1.06, phase: 0.5, onPlatform: false, isOuter: true },
        { x: SPOTS.gulou.wx + 8.0, z: SPOTS.gulou.wz + 2.5, yaw: -1.3, walkRadius: 0, speed: 0, phase: 1.9, onPlatform: false, isOuter: true }
      );
    }
    if (SPOTS.hongqi) {
      anchors.push(
        { x: SPOTS.hongqi.wx - 6.0, z: SPOTS.hongqi.wz + 5.0, yaw: 0.9, walkRadius: 4.4, speed: 1.08, phase: 1.1, onPlatform: false, isOuter: true },
        { x: SPOTS.hongqi.wx + 7.5, z: SPOTS.hongqi.wz - 4.0, yaw: -0.9, walkRadius: 0, speed: 0, phase: 2.3, onPlatform: false, isOuter: true }
      );
    }
    for (const ha of DOWNTOWN_HUB_NPC_ANCHORS) {
      anchors.push({ ...ha, y: sampleY(ha.x, ha.z) });
    }
    for (const oa of OLD_TOWN_PED_NPC_ANCHORS) {
      anchors.push({ ...oa, y: sampleY(oa.x, oa.z) });
    }
    for (const na of NANFENG_PLAZA_NPC_ANCHORS) {
      anchors.push({ ...na, y: sampleY(na.x, na.z) });
    }

    const spawnAnchor = (a, idx) => {
      const tpl = npcTemplates[idx % npcTemplates.length];
      const obj = SkeletonUtils.clone(tpl.scene);
      obj.name = `npc-10b-${idx}`;
      prepModel(obj);
      let slSnapped = !a.onPlatform;
      if (a.onPlatform && window.__yhSlLoaded && typeof window.__slHeightAt === 'function') {
        const sy = window.__slHeightAt(a.x, a.z);
        if (Number.isFinite(sy)) { a.y = sy; slSnapped = true; }
      }
      obj.position.set(a.x, a.y, a.z);
      obj.rotation.y = a.yaw;
      root.add(obj);

      const mixer = new THREE.AnimationMixer(obj);
      const wantWalk = a.walkRadius > 0.5;
      const clip = clipByName(tpl.animations, wantWalk ? /walk/i : /idle/i);
      if (clip) {
        const act = mixer.clipAction(clip);
        act.time = (idx * 0.47) % Math.max(0.5, clip.duration || 1);
        act.play();
      }
      const meshes = [];
      obj.traverse((o) => {
        if (o.isMesh) meshes.push(o);
      });
      npcs.push({
        obj,
        meshes,
        castSh: true,
        mixer,
        ax: a.x,
        az: a.z,
        ay: a.y,
        yaw: a.yaw,
        walkRadius: a.walkRadius,
        speed: a.speed,
        phase: a.phase,
        onPlatform: a.onPlatform,
        slSnapped,
        distCull: false,
      });
    };

    const coreAnchors = deferExtraNpcs ? anchors.filter((a) => !a.onPlatform && !a.isOuter) : anchors;
    const outerAnchors = deferExtraNpcs ? anchors.filter((a) => a.onPlatform || a.isOuter) : [];
    coreAnchors.slice(0, 42).forEach((a, idx) => spawnAnchor(a, idx));
    lighting?.register?.(root);

    let extraNpcsLoaded = !deferExtraNpcs;
    const loadExtraNpcs = () => {
      if (extraNpcsLoaded) return;
      extraNpcsLoaded = true;
      Promise.all(
        lazyNpcFiles.map((f) => loadGLBCached(loader, cleanBase + 'models/npc/' + f, { cache: false, retries: 2 }).catch(() => null))
      ).then((extraGltfs) => {
        for (const eg of extraGltfs) if (eg) npcTemplates.push(eg);
        const startIdx = npcs.length;
        outerAnchors.slice(0, Math.max(0, 42 - startIdx)).forEach((a, k) => spawnAnchor(a, startIdx + k));
        stats.worldNpcs = npcs.length;
        lighting?.register?.(root);
      });
    };
    if (deferExtraNpcs && typeof setInterval !== 'undefined') {
      const iv = setInterval(() => {
        if (extraNpcsLoaded) { clearInterval(iv); return; }
        const p = camera?.position;
        if (p && Math.hypot(p.x, p.z) > 90) {
          clearInterval(iv);
          loadExtraNpcs();
        }
      }, 600);
    }
  }

  const stats = {
    ready: true,
    hasPlayerNpc,
    hasBikeModel,
    hasCarModel,
    worldNpcs: npcs.length,
  };
  if (typeof window !== 'undefined') window.__mobilityNpcStats = stats;

  let elapsed = 0;
  return {
    ...stats,
    cloneParkedBike() {
      if (!xiaolanGltf) return null;
      const c = xiaolanGltf.scene.clone(true);
      prepModel(c);
      return c;
    },
    cloneSeatedRider() {
      if (!maleTemplate) return null;
      const r = SkeletonUtils.clone(maleTemplate.scene);
      prepModel(r);
      poseRocketboxSeated(r);
      return r;
    },
    update(dt, { speed = 0, run = false, mode = 'walk', pos = null } = {}) {
      elapsed += dt;
      if (playerMixer && mode === 'walk') {
        const moving = THREE.MathUtils.clamp(speed / 1.4, 0, 1);
        if (idleAct && walkAct) {
          idleAct.setEffectiveWeight(1 - moving);
          walkAct.setEffectiveWeight(moving);
          walkAct.setEffectiveTimeScale(run ? 1.55 : 1.05);
        }
        playerMixer.update(dt);
      }
      if (mode === 'ebike' && bikeWheels.length) {
        const dAng = (speed * dt) / 0.25;
        for (const w of bikeWheels) w.rotation.x += dAng;
      }
      if (mode === 'car' && carWheels.length) {
        const dAng = (speed * dt) / 0.33;
        for (const w of carWheels) w.rotation.x += dAng;
      }
      const refPos = camera ? camera.position : pos;
      for (const n of npcs) {
        if (n.onPlatform && !n.slSnapped && window.__yhSlLoaded && typeof window.__slHeightAt === 'function') {
          const sy = window.__slHeightAt(n.ax, n.az);
          if (Number.isFinite(sy)) {
            n.ay = sy;
            n.obj.position.y = sy;
            n.slSnapped = true;
          }
        }
        const dist = refPos ? Math.hypot(n.obj.position.x - refPos.x, n.obj.position.z - refPos.z) : 0;
        const vis = dist < 115;
        n.obj.visible = vis;
        if (!vis) continue;
        const wantSh = dist < 45;
        if (n.castSh !== wantSh) {
          n.castSh = wantSh;
          for (const m of n.meshes) m.castShadow = wantSh;
        }
        if (n.walkRadius > 0.5) {
          const t = elapsed * (n.speed / n.walkRadius) + n.phase;
          const x = n.ax + Math.cos(t) * n.walkRadius;
          const z = n.az + Math.sin(t) * n.walkRadius;
          const vx = -Math.sin(t);
          const vz = Math.cos(t);
          const sy = n.onPlatform && typeof window.__slHeightAt === 'function' ? window.__slHeightAt(x, z) : null;
          const py = n.onPlatform ? (Number.isFinite(sy) ? sy : n.ay) : sampleY(x, z);
          n.obj.position.set(x, py, z);
          n.obj.rotation.y = Math.atan2(vx, vz);
        } else if (!n.onPlatform && n.ay === 0) {
          n.ay = sampleY(n.ax, n.az);
          n.obj.position.y = n.ay;
        }
        n.mixer.update(dt);
      }
    },
  };
}
