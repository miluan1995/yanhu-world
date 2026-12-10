// M4 CC0-1.0 真实低模载具与市政设施套件（日常游玩默认开，门禁镜头默认关，?glbkit=0 关闭）
// 全部布点均接入 modules/placement.js 统一空间匹配裁决：
//   - 严禁悬空放置（空调外机与安防泛光灯仅挂载至真实临街墙体锚点，且避开公园/水系/盐湖）
//   - 避让钟楼核心区 185 m（不与 props.js 叠罗汉）、信号/拓扑交叉口、建筑碰撞盒、桥下禁建区与候车亭
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';

export async function init(scene, { roads, heightAt, lighting, placement }) {
  if (!roads?.length) return null;
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  const M4 = import.meta.env.BASE_URL + 'models/m4/';
  const sampleY = (x, z) => {
    const cy = window.__city?.heightAt?.(x, z);
    if (Number.isFinite(cy)) return cy;
    if (z < -6500) {
      const dy = window.__lmDistrictH?.(x, z);
      if (Number.isFinite(dy)) return dy;
    }
    const hy = heightAt(x, z);
    return Number.isFinite(hy) ? hy : 0;
  };
  const groundY = sampleY;

  const DENY_WATER_AIR = ['WATER', 'SALT', 'AIR'];
  const DENY_WALL_GREEN = ['PARK', 'GRN', 'WATER', 'SALT'];
  const DENY_PARK_BAD = ['WATER', 'SALT', 'AIR', 'IND'];

  const SPECS = {
    onibus: { file: 'onibus_opt.glb', scale: 5.2, tag: 'vehicle', r: 4.5 },
    carro: { file: 'carro_opt.glb', scale: 4.8, tag: 'vehicle', r: 2.6 },
    taxi: { file: 'taxi_opt.glb', scale: 4.8, tag: 'vehicle', r: 2.6 },
    carro_eletrico: { file: 'carro_eletrico_opt.glb', scale: 4.8, tag: 'vehicle', r: 2.5 },
    arbustos: { file: 'arbustos_opt.glb', scale: 2.3, tag: 'prop', r: 1.2 },
    araucaria: { file: 'araucaria_opt.glb', scale: 3.6, tag: 'tree', r: 2.4 },
    hydrant: { file: 'hydrant.lite.glb', scale: 1.0, tag: 'prop', r: 0.7 },
    bench: { file: 'bench-painted.glb', scale: 1.0, tag: 'prop', r: 1.2 },
    barrier: { file: 'barrier-concrete.lite.glb', scale: 1.0, tag: 'prop', r: 1.1 },
    aircon: { file: 'aircon-exterior.lite.glb', scale: 1.0, tag: 'wall_mount', r: 0.8 },
    floodlight: { file: 'floodlight-security.lite.glb', scale: 1.0, tag: 'wall_mount', r: 0.7 },
    ambulance: { file: 'ambulance.glb', scale: 1.0, tag: 'vehicle', r: 3.2 },
    cone: { file: 'construction-cone.glb', scale: 1.0, tag: 'prop', r: 0.6 },
    posto_recarga: { file: 'posto_recarga_opt.glb', scale: 4.5, tag: 'prop', r: 1.3 },
  };

  const slots = Object.fromEntries(Object.keys(SPECS).map(k => [k, []]));
  const tryPush = (key, x, y, z, yaw, limit, opts = {}) => {
    if (slots[key].length >= limit) return false;
    const spec = SPECS[key];
    if (placement) {
      const res = placement.claim({
        x,
        z,
        r: opts.r ?? spec.r,
        tag: spec.tag,
        owner: 'glbkit.js',
        allowCore: opts.allowCore ?? false,
        allowClutterZone: opts.allowClutterZone ?? true,
        junctionClear: opts.junctionClear ?? 22,
        wallAnchor: opts.wallAnchor ?? null,
        allowedZones: opts.allowedZones ?? null,
        deniedZones: opts.deniedZones ?? null,
      });
      if (!res.ok) return false;
    }
    const baseY = sampleY(x, z);
    const yPad = opts.yPad !== undefined ? opts.yPad : (spec.tag === 'wall_mount' ? (y - baseY) : Math.max(0.02, y - baseY));
    slots[key].push([x, y, z, yaw, yPad, spec.tag === 'wall_mount' ? 0 : 1]);
    return true;
  };

  // 1) N0 主干道车流与沿街贴地市政设施（r.w >= 10，逐点向 placement 申请落位）
  let idx = 0;
  for (const r of roads) {
    if (!r.p || r.p.length < 2 || !r.w || r.w < 10 || !r.n) continue;
    const laneOff = Math.max(2.6, r.w * 0.28);
    const kerbOff = r.w * 0.5 + 1.3;
    const walkOff = r.w * 0.5 + 2.4;
    for (let i = 0; i + 1 < r.p.length; i++) {
      const [ax, az] = r.p[i], [bx, bz] = r.p[i + 1];
      const L = Math.hypot(bx - ax, bz - az);
      if (L < 38) continue;
      const ux = (bx - ax) / L, uz = (bz - az) / L;
      const nx = -uz, nz = ux;
      const yaw = Math.atan2(ux, uz);
      for (let s = 26; s < L - 26; s += 72) {
        const px = ax + ux * s, pz = az + uz * s;
        const side = (idx % 2 === 0) ? 1 : -1;
        const vx = px + nx * laneOff * side, vz = pz + nz * laneOff * side;
        const vy = heightAt(vx, vz) + 0.04;
        const vehRot = side > 0 ? yaw : yaw + Math.PI;
        const pick = idx % 8;
        if (pick === 0) tryPush('onibus', vx, vy, vz, vehRot, 40, { deniedZones: DENY_WATER_AIR });
        else if (pick === 1 || pick === 5) tryPush('taxi', vx, vy, vz, vehRot, 56, { deniedZones: DENY_WATER_AIR });
        else if (pick === 2) tryPush('carro_eletrico', vx, vy, vz, vehRot, 48, { deniedZones: DENY_WATER_AIR });
        else if (pick === 7 && r.w >= 14) tryPush('ambulance', vx, vy, vz, vehRot, 12, { deniedZones: DENY_WATER_AIR });
        else tryPush('carro', vx, vy, vz, vehRot, 76, { deniedZones: DENY_WATER_AIR });

        const kx = px + nx * kerbOff * side, kz = pz + nz * kerbOff * side;
        const wx = px + nx * walkOff * side, wz = pz + nz * walkOff * side;
        const ky = heightAt(kx, kz) + 0.02;
        const wy = heightAt(wx, wz) + 0.02;

        if (idx % 3 === 0) tryPush('arbustos', wx, wy, wz, yaw, 90, { deniedZones: DENY_WATER_AIR });
        if (idx % 4 === 1) tryPush('hydrant', kx, ky, kz, yaw + (side > 0 ? -Math.PI * 0.5 : Math.PI * 0.5), 56, { deniedZones: DENY_WATER_AIR });
        if (idx % 5 === 2 && r.w >= 14) tryPush('bench', wx, wy, wz, yaw + (side > 0 ? Math.PI * 0.5 : -Math.PI * 0.5), 36, { deniedZones: DENY_WATER_AIR });
        if (idx % 10 === 3) {
          if (tryPush('barrier', kx, ky, kz, yaw, 24, { deniedZones: DENY_WATER_AIR })) {
            const c1x = kx + ux * 1.4, c1z = kz + uz * 1.4;
            const c2x = kx - ux * 1.4, c2z = kz - uz * 1.4;
            slots.cone.push([c1x, sampleY(c1x, c1z) + 0.02, c1z, 0, 0.02, 1]);
            slots.cone.push([c2x, sampleY(c2x, c2z) + 0.02, c2z, 0, 0.02, 1]);
          }
        }
        if (idx % 14 === 10) tryPush('posto_recarga', kx, ky, kz, yaw + (side > 0 ? -Math.PI * 0.5 : Math.PI * 0.5), 24, { deniedZones: DENY_WATER_AIR });
        idx++;
      }
    }
  }

  // 1b) 实景空调外机与安防泛光灯仅允许挂载到真实临街墙体锚点（window.__bldgDoor），绝不无墙悬空
  const doors = window.__bldgDoor;
  if (doors && doors.size) {
    let aIdx = 0;
    for (const d of doors.values()) {
      if (slots.aircon.length >= 40 && slots.floodlight.length >= 24) break;
      const cur = aIdx++;
      if (!Number.isFinite(d.x) || !Number.isFinite(d.z) || !Number.isFinite(d.nx)) continue;
      if (cur % 5 === 0 && slots.aircon.length < 40) {
        const wx = d.x + d.nz * 1.6 + d.nx * 0.18;
        const wz = d.z - d.nx * 1.6 + d.nz * 0.18;
        const wy = (Number.isFinite(d.y) ? d.y : heightAt(wx, wz)) + 3.2;
        const yaw = Math.atan2(d.nx, d.nz);
        tryPush('aircon', wx, wy, wz, yaw, 40, {
          allowClutterZone: false,
          junctionClear: 0,
          wallAnchor: d,
          deniedZones: DENY_WALL_GREEN,
        });
      } else if (cur % 9 === 4 && slots.floodlight.length < 24) {
        const fx = d.x - d.nz * 1.4 + d.nx * 0.16;
        const fz = d.z + d.nx * 1.4 + d.nz * 0.16;
        const fy = (Number.isFinite(d.y) ? d.y : heightAt(fx, fz)) + 4.2;
        const yaw = Math.atan2(d.nx, d.nz);
        tryPush('floodlight', fx, fy, fz, yaw, 24, {
          allowClutterZone: false,
          junctionClear: 0,
          wallAnchor: d,
          allowedZones: ['COM', 'CIV', 'IND', 'OLD'],
          deniedZones: DENY_WALL_GREEN,
        });
      }
    }
  }

  // 2) 7 座公园/广场长椅 + 乔木 + 灌木 + 消防栓
  const PARKS = [
    [-668.9, -309.0, 26],
    [338.1, -2613.0, 32],
    [4833.5, -3951.7, 36],
    [3493.5, -2643.4, 34],
    [-1302.2, 1473.7, 28],
    [3098.2, -1044.7, 30],
    [643.6, -1437.9, 28],
  ];
  for (const [px, pz, rad] of PARKS) {
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const bx = px + Math.cos(a) * rad, bz = pz + Math.sin(a) * rad;
      tryPush('bench', bx, groundY(bx, bz) + 0.03, bz, a + Math.PI * 0.5, 96, { junctionClear: 10, deniedZones: DENY_PARK_BAD });
      const tx = px + Math.cos(a + 0.35) * (rad + 5), tz = pz + Math.sin(a + 0.35) * (rad + 5);
      tryPush('araucaria', tx, groundY(tx, tz) + 0.02, tz, a, 64, { junctionClear: 10, deniedZones: DENY_PARK_BAD });
      if (i % 2 === 0) {
        const sx = px + Math.cos(a + 0.18) * (rad - 4), sz = pz + Math.sin(a + 0.18) * (rad - 4);
        tryPush('arbustos', sx, groundY(sx, sz) + 0.02, sz, a, 128, { junctionClear: 10, deniedZones: DENY_PARK_BAD });
      }
    }
    tryPush('hydrant', px + rad + 2, groundY(px + rad + 2, pz) + 0.03, pz, 0, 80, { junctionClear: 10, deniedZones: DENY_PARK_BAD });
  }

  // 3) 两大医院急救车辆、防撞墩与消防栓（停靠区前移至传送视角正前方与医院主楼之间）
  const HOSPITALS = [
    [3487.8, -2213.8, 0.35],
    [-406.1, -614.3, 0.0],
  ];
  for (const [hx, hz, rot] of HOSPITALS) {
    const c = Math.cos(rot), s = Math.sin(rot);
    const toW = (lx, lz) => [hx + lx * c + lz * s, hz - lx * s + lz * c];
    for (const [lx, lz, yaw] of [[-12, -12, rot], [0, -10, rot + 0.1], [14, -12, rot - 0.1]]) {
      const [wx, wz] = toW(lx, lz);
      tryPush('ambulance', wx, groundY(wx, wz) + 0.04, wz, yaw, 28, { junctionClear: 10, deniedZones: DENY_WATER_AIR, yPad: 0.04 });
    }
    for (let j = -2; j <= 2; j++) {
      const [wx, wz] = toW(j * 4.2, -15);
      if (tryPush('barrier', wx, groundY(wx, wz) + 0.02, wz, rot + Math.PI * 0.5, 48, { junctionClear: 10, deniedZones: DENY_WATER_AIR, yPad: 0.02 })) {
        if (j % 2 === 0) {
          const [cx, cz] = toW(j * 4.2 + 2.0, -14);
          slots.cone.push([cx, groundY(cx, cz) + 0.02, cz, 0, 0.02, 1]);
        }
      }
    }
    const [bx, bz] = toW(-20, -13);
    tryPush('bench', bx, groundY(bx, bz) + 0.03, bz, rot, 96, { junctionClear: 10, deniedZones: DENY_WATER_AIR, yPad: 0.03 });
    const [hyx, hyz] = toW(-22, -11);
    tryPush('hydrant', hyx, groundY(hyx, hyz) + 0.03, hyz, rot, 80, { junctionClear: 10, deniedZones: DENY_WATER_AIR, yPad: 0.03 });
  }

  // 4) 中心汽车站停靠区与充电站
  const BUS_HUB = [-1019.2, -3157.7];
  for (let i = -2; i <= 2; i++) {
    const bx = BUS_HUB[0] + i * 11, bz = BUS_HUB[1] + 24;
    tryPush('onibus', bx, groundY(bx, bz) + 0.04, bz, 0.12, 56, { junctionClear: 10, deniedZones: DENY_WATER_AIR, yPad: 0.04 });
    const cx = bx + 4.5, cz = bz + 4;
    if (tryPush('barrier', cx, groundY(cx, cz) + 0.02, cz, Math.PI * 0.5, 60, { junctionClear: 10, deniedZones: DENY_WATER_AIR, yPad: 0.02 })) {
      slots.cone.push([cx + 1.5, groundY(cx + 1.5, cz) + 0.02, cz, 0, 0.02, 1]);
    }
  }
  tryPush('bench', BUS_HUB[0] - 18, groundY(BUS_HUB[0] - 18, BUS_HUB[1] + 18) + 0.03, BUS_HUB[1] + 18, 0, 100, { junctionClear: 10, deniedZones: DENY_WATER_AIR });
  tryPush('bench', BUS_HUB[0] + 18, groundY(BUS_HUB[0] + 18, BUS_HUB[1] + 18) + 0.03, BUS_HUB[1] + 18, 0, 100, { junctionClear: 10, deniedZones: DENY_WATER_AIR });
  tryPush('hydrant', BUS_HUB[0] + 22, groundY(BUS_HUB[0] + 22, BUS_HUB[1] + 20) + 0.03, BUS_HUB[1] + 20, 0, 88, { junctionClear: 10, deniedZones: DENY_WATER_AIR });
  tryPush('posto_recarga', BUS_HUB[0] + 26, groundY(BUS_HUB[0] + 26, BUS_HUB[1] + 20) + 0.02, BUS_HUB[1] + 20, Math.PI, 30, { junctionClear: 10, deniedZones: DENY_WATER_AIR });

  const root = new THREE.Group();
  root.name = 'm4_glbkit';
  scene.add(root);

  const updaters = [];
  const loadInstanced = async (key) => {
    const spec = SPECS[key], list = slots[key];
    if (!spec || !list?.length) return;
    window.__yhPending = (window.__yhPending || 0) + 1;
    try {
      const gltf = await loader.loadAsync(M4 + spec.file);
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
        im.castShadow = list.length <= 60;
        im.receiveShadow = true;
        for (let i = 0; i < list.length; i++) {
          const [x, y, z, yaw] = list[i];
          dummy.position.set(x, y, z);
          dummy.rotation.set(0, yaw, 0);
          dummy.scale.setScalar(spec.scale);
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
          if (!rec[5]) continue;
          const ny = sampleY(rec[0], rec[2]) + (rec[4] ?? 0.02);
          if (Math.abs(ny - rec[1]) > 0.08 && Math.abs(ny - rec[1]) < 120) {
            rec[1] = ny;
            dummy.position.set(rec[0], ny, rec[2]);
            dummy.rotation.set(0, rec[3], 0);
            dummy.scale.setScalar(spec.scale);
            dummy.updateMatrix();
            for (const im of meshes) {
              im.setMatrixAt(i, dummy.matrix);
              im.instanceMatrix.needsUpdate = true;
            }
          }
        }
      });
    } catch (e) {
      console.warn('glbkit load failed:', key, e?.message || e);
    } finally {
      window.__yhPending--;
    }
  };

  await Promise.all(Object.keys(SPECS).map(loadInstanced));
  lighting?.register?.(root);
  const syncHeights = () => updaters.forEach(fn => fn());
  window.__syncGlbKitHeights = syncHeights;
  setTimeout(syncHeights, 2000);
  setTimeout(syncHeights, 5000);
  window.__glbKitStats = Object.fromEntries(Object.entries(slots).map(([k, v]) => [k, v.length]));
  return window.__glbKitStats;
}
