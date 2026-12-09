// M4 CC0-1.0 真实低模载具、街头设施与公园/医院市政套件（?glbkit=1 开启，默认关闭）
// 既有载具植被源自 kayquer/kit-cidade-lowpoly (CC0-1.0)；波次二市政/急救套件源自 Poly Haven / Kenney (CC0-1.0)
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';

export async function init(scene, { roads, heightAt, lighting }) {
  if (!roads?.length) return null;
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  const M4 = import.meta.env.BASE_URL + 'models/m4/';
  const groundY = (x, z) => (window.__city?.heightAt?.(x, z) ?? heightAt(x, z));

  // Scale 校准：原巴西低模 ~1/5 需放大；波次二 Poly Haven / Kenney 均为 1:1 真实米制 (scale: 1.0)
  const SPECS = {
    onibus: { file: 'onibus_opt.glb', scale: 5.2 },
    carro: { file: 'carro_opt.glb', scale: 4.8 },
    taxi: { file: 'taxi_opt.glb', scale: 4.8 },
    carro_eletrico: { file: 'carro_eletrico_opt.glb', scale: 4.8 },
    arbustos: { file: 'arbustos_opt.glb', scale: 2.3 },
    araucaria: { file: 'araucaria_opt.glb', scale: 3.6 },
    hydrant: { file: 'hydrant.lite.glb', scale: 1.0 },
    bench: { file: 'bench-painted.glb', scale: 1.0 },
    barrier: { file: 'barrier-concrete.lite.glb', scale: 1.0 },
    aircon: { file: 'aircon-exterior.lite.glb', scale: 1.0 },
    floodlight: { file: 'floodlight-security.lite.glb', scale: 1.0 },
    ambulance: { file: 'ambulance.glb', scale: 1.0 },
    cone: { file: 'construction-cone.glb', scale: 1.0 },
    ponto_onibus: { file: 'ponto_onibus_opt.glb', scale: 4.6 },
    posto_recarga: { file: 'posto_recarga_opt.glb', scale: 4.5 },
  };

  // 提取 N0 交叉口位置（< 22 m 净空过滤，防止载具或街头设施挡在路口中央）
  const nodes = new Map();
  for (const r of roads) {
    if (!r.p || r.p.length < 2) continue;
    for (const [x, z] of r.p) {
      const k = Math.round(x / 3) + ',' + Math.round(z / 3);
      nodes.set(k, (nodes.get(k) || 0) + 1);
    }
  }
  const junctions = [];
  for (const [k, cnt] of nodes) {
    if (cnt >= 3) {
      const [ix, iz] = k.split(',').map(Number);
      junctions.push([ix * 3, iz * 3]);
    }
  }
  const nearJunction = (x, z) => junctions.some(([jx, jz]) => Math.hypot(x - jx, z - jz) < 22);

  const slots = Object.fromEntries(Object.keys(SPECS).map(k => [k, []]));
  const pushSlot = (key, x, y, z, yaw, limit) => {
    if (slots[key].length < limit) slots[key].push([x, y, z, yaw]);
  };

  // 1) 主干道车流与沿街人行道市政设施（r.w >= 10）
  let idx = 0;
  for (const r of roads) {
    if (!r.p || r.p.length < 2 || !r.w || r.w < 10 || !r.n) continue;
    const laneOff = Math.max(2.6, r.w * 0.28);
    const kerbOff = r.w * 0.5 + 1.3;
    const walkOff = r.w * 0.5 + 2.4;
    const facadeOff = r.w * 0.5 + 3.8;
    for (let i = 0; i + 1 < r.p.length; i++) {
      const [ax, az] = r.p[i], [bx, bz] = r.p[i + 1];
      const L = Math.hypot(bx - ax, bz - az);
      if (L < 36) continue;
      const ux = (bx - ax) / L, uz = (bz - az) / L;
      const nx = -uz, nz = ux;
      const yaw = Math.atan2(ux, uz);
      for (let s = 26; s < L - 26; s += 68) {
        const px = ax + ux * s, pz = az + uz * s;
        if (nearJunction(px, pz)) continue;
        const side = (idx % 2 === 0) ? 1 : -1;
        const vx = px + nx * laneOff * side, vz = pz + nz * laneOff * side;
        const vy = heightAt(vx, vz) + 0.04;
        const vehRot = side > 0 ? yaw : yaw + Math.PI;
        const pick = idx % 8;
        if (pick === 0) pushSlot('onibus', vx, vy, vz, vehRot, 44);
        else if (pick === 1 || pick === 5) pushSlot('taxi', vx, vy, vz, vehRot, 60);
        else if (pick === 2) pushSlot('carro_eletrico', vx, vy, vz, vehRot, 52);
        else if (pick === 7 && r.w >= 14) pushSlot('ambulance', vx, vy, vz, vehRot, 14);
        else pushSlot('carro', vx, vy, vz, vehRot, 84);

        const kx = px + nx * kerbOff * side, kz = pz + nz * kerbOff * side;
        const wx = px + nx * walkOff * side, wz = pz + nz * walkOff * side;
        const fx = px + nx * facadeOff * side, fz = pz + nz * facadeOff * side;
        const ky = heightAt(kx, kz) + 0.02;
        const wy = heightAt(wx, wz) + 0.02;
        const fy = heightAt(fx, fz);

        if (idx % 3 === 0) pushSlot('arbustos', wx, wy, wz, yaw, 96);
        if (idx % 4 === 1) pushSlot('hydrant', kx, ky, kz, yaw + (side > 0 ? -Math.PI * 0.5 : Math.PI * 0.5), 64);
        if (idx % 5 === 2 && r.w >= 14) pushSlot('bench', wx, wy, wz, yaw + (side > 0 ? Math.PI * 0.5 : -Math.PI * 0.5), 40);
        if (idx % 9 === 3) {
          pushSlot('barrier', kx, ky, kz, yaw, 28);
          pushSlot('cone', kx + ux * 1.4, ky, kz + uz * 1.4, 0, 64);
          pushSlot('cone', kx - ux * 1.4, ky, kz - uz * 1.4, 0, 64);
        }
        if (idx % 7 === 4) pushSlot('aircon', fx, fy + 2.8, fz, yaw + (side > 0 ? Math.PI * 0.5 : -Math.PI * 0.5), 36);
        if (idx % 8 === 6) pushSlot('floodlight', fx, fy + 3.4, fz, yaw + (side > 0 ? Math.PI * 0.5 : -Math.PI * 0.5), 32);
        if (idx % 12 === 5 && r.w >= 14) pushSlot('ponto_onibus', wx, wy, wz, yaw + (side > 0 ? Math.PI * 0.5 : -Math.PI * 0.5), 24);
        if (idx % 14 === 10) pushSlot('posto_recarga', kx, ky, kz, yaw + (side > 0 ? -Math.PI * 0.5 : Math.PI * 0.5), 24);
        idx++;
      }
    }
  }

  // 2) 7 座公园/广场（人民公园/涑水园/禹都公园/体育公园/圣惠公园/盐湖园/南风广场）长椅+乔木+消防栓+照明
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
      pushSlot('bench', bx, groundY(bx, bz) + 0.03, bz, a + Math.PI * 0.5, 96);
      const tx = px + Math.cos(a + 0.35) * (rad + 5), tz = pz + Math.sin(a + 0.35) * (rad + 5);
      pushSlot('araucaria', tx, groundY(tx, tz) + 0.02, tz, a, 64);
      if (i % 2 === 0) {
        const sx = px + Math.cos(a + 0.18) * (rad - 4), sz = pz + Math.sin(a + 0.18) * (rad - 4);
        pushSlot('arbustos', sx, groundY(sx, sz) + 0.02, sz, a, 128);
      }
    }
    pushSlot('hydrant', px + rad + 2, groundY(px + rad + 2, pz) + 0.03, pz, 0, 80);
    pushSlot('floodlight', px - rad, groundY(px - rad, pz) + 3.2, pz, 0, 56);
  }

  // 3) 两大医院（运城市中心医院 & 盐湖区人民医院）急救车辆、防撞墩与安全指引
  const HOSPITALS = [
    [3487.8, -2213.8, 0.35],
    [-406.1, -614.3, 0.0],
  ];
  for (const [hx, hz, rot] of HOSPITALS) {
    const c = Math.cos(rot), s = Math.sin(rot);
    const toW = (lx, lz) => [hx + lx * c + lz * s, hz - lx * s + lz * c];
    for (const [lx, lz, yaw] of [[-12, 28, rot], [0, 30, rot + 0.1], [14, 28, rot - 0.1]]) {
      const [wx, wz] = toW(lx, lz);
      pushSlot('ambulance', wx, groundY(wx, wz) + 0.04, wz, yaw, 28);
    }
    for (let j = -2; j <= 2; j++) {
      const [wx, wz] = toW(j * 4.2, 22);
      pushSlot('barrier', wx, groundY(wx, wz) + 0.02, wz, rot + Math.PI * 0.5, 48);
      if (j % 2 === 0) {
        const [cx, cz] = toW(j * 4.2 + 2.0, 23.5);
        pushSlot('cone', cx, groundY(cx, cz) + 0.02, cz, 0, 96);
      }
    }
    const [bx, bz] = toW(-20, 24);
    pushSlot('bench', bx, groundY(bx, bz) + 0.03, bz, rot, 96);
    const [fx, fz] = toW(20, 20);
    pushSlot('floodlight', fx, groundY(fx, fz) + 3.4, fz, rot + Math.PI, 64);
    const [hyx, hyz] = toW(-22, 26);
    pushSlot('hydrant', hyx, groundY(hyx, hyz) + 0.03, hyz, rot, 80);
  }

  // 4) 中心汽车站（公交大巴停靠排、隔离墩、候车长椅与警示锥桶）
  const BUS_HUB = [-1019.2, -3157.7];
  for (let i = -2; i <= 2; i++) {
    const bx = BUS_HUB[0] + i * 11, bz = BUS_HUB[1] + 24;
    pushSlot('onibus', bx, groundY(bx, bz) + 0.04, bz, 0.12, 56);
    const cx = bx + 4.5, cz = bz + 4;
    pushSlot('barrier', cx, groundY(cx, cz) + 0.02, cz, Math.PI * 0.5, 60);
    pushSlot('cone', cx + 1.5, groundY(cx + 1.5, cz) + 0.02, cz, 0, 104);
  }
  pushSlot('bench', BUS_HUB[0] - 18, groundY(BUS_HUB[0] - 18, BUS_HUB[1] + 18) + 0.03, BUS_HUB[1] + 18, 0, 100);
  pushSlot('bench', BUS_HUB[0] + 18, groundY(BUS_HUB[0] + 18, BUS_HUB[1] + 18) + 0.03, BUS_HUB[1] + 18, 0, 100);
  pushSlot('hydrant', BUS_HUB[0] + 22, groundY(BUS_HUB[0] + 22, BUS_HUB[1] + 20) + 0.03, BUS_HUB[1] + 20, 0, 88);
  pushSlot('ponto_onibus', BUS_HUB[0] - 24, groundY(BUS_HUB[0] - 24, BUS_HUB[1] + 20) + 0.02, BUS_HUB[1] + 20, 0, 30);
  pushSlot('posto_recarga', BUS_HUB[0] + 26, groundY(BUS_HUB[0] + 26, BUS_HUB[1] + 20) + 0.02, BUS_HUB[1] + 20, Math.PI, 30);

  const root = new THREE.Group();
  root.name = 'm4_glbkit';
  scene.add(root);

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
      }
    } catch (e) {
      console.warn('glbkit load failed:', key, e?.message || e);
    } finally {
      window.__yhPending--;
    }
  };

  await Promise.all(Object.keys(SPECS).map(loadInstanced));
  lighting?.register?.(root);
  window.__glbKitStats = Object.fromEntries(Object.entries(slots).map(([k, v]) => [k, v.length]));
  return window.__glbKitStats;
}
