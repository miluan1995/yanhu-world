// M4 CC0-1.0 真实低模载具与街具实例化挂载模块（?glbkit=1 开启，默认关闭）
// 模型源自 kayquer/kit-cidade-lowpoly (CC0-1.0)，经 Blender 5.3.0 归底居中并按 1:1 真实米制缩放校准
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';

export async function init(scene, { roads, heightAt, lighting }) {
  if (!roads?.length) return null;
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  const M4 = import.meta.env.BASE_URL + 'models/m4/';

  // 从已测量 Blender 包围盒算出的 1:1 真实米制放大倍率（原巴西低模为 ~1/5 比例）
  const SPECS = {
    onibus: { file: 'onibus_opt.glb', scale: 5.2 },
    carro: { file: 'carro_opt.glb', scale: 4.8 },
    taxi: { file: 'taxi_opt.glb', scale: 4.8 },
    carro_eletrico: { file: 'carro_eletrico_opt.glb', scale: 4.8 },
    arbustos: { file: 'arbustos_opt.glb', scale: 2.3 },
    araucaria: { file: 'araucaria_opt.glb', scale: 3.6 },
  };

  // 提取 N0 交叉口位置（供 < 22 m 净空过滤，防止车辆停放在十字路口中央）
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

  // 采样主干道右侧车道与人行道绿篱坐标
  const slots = { onibus: [], carro: [], taxi: [], carro_eletrico: [], arbustos: [], araucaria: [] };
  let idx = 0;
  for (const r of roads) {
    if (!r.p || r.p.length < 2 || !r.w || r.w < 10 || !r.n) continue;
    const laneOff = Math.max(2.6, r.w * 0.28);
    const vergeOff = r.w * 0.5 + 1.8;
    for (let i = 0; i + 1 < r.p.length; i++) {
      const [ax, az] = r.p[i], [bx, bz] = r.p[i + 1];
      const L = Math.hypot(bx - ax, bz - az);
      if (L < 36) continue;
      const ux = (bx - ax) / L, uz = (bz - az) / L;
      const nx = -uz, nz = ux;
      const yaw = Math.atan2(ux, uz);
      for (let s = 24; s < L - 24; s += 68) {
        const px = ax + ux * s, pz = az + uz * s;
        if (nearJunction(px, pz)) continue;
        const side = (idx % 2 === 0) ? 1 : -1;
        const vx = px + nx * laneOff * side, vz = pz + nz * laneOff * side;
        const vy = heightAt(vx, vz) + 0.04;
        const vehRot = side > 0 ? yaw : yaw + Math.PI;
        const pick = idx % 7;
        if (pick === 0 && slots.onibus.length < 36) slots.onibus.push([vx, vy, vz, vehRot]);
        else if (pick === 1 && slots.taxi.length < 56) slots.taxi.push([vx, vy, vz, vehRot]);
        else if (pick === 2 && slots.carro_eletrico.length < 48) slots.carro_eletrico.push([vx, vy, vz, vehRot]);
        else if (slots.carro.length < 80) slots.carro.push([vx, vy, vz, vehRot]);

        if (idx % 3 === 0 && slots.arbustos.length < 90) {
          const sx = px + nx * vergeOff * side, sz = pz + nz * vergeOff * side;
          slots.arbustos.push([sx, heightAt(sx, sz) + 0.02, sz, yaw]);
        }
        idx++;
      }
    }
  }

  const root = new THREE.Group();
  root.name = 'm4_glbkit';
  scene.add(root);

  const loadInstanced = async (key) => {
    const spec = SPECS[key], list = slots[key];
    if (!spec || !list?.length) return;
    window.__yhPending = (window.__yhPending || 0) + 1;
    try {
      const gltf = await loader.loadAsync(M4 + spec.file);
      const parts = [];
      gltf.scene.updateMatrixWorld(true);
      gltf.scene.traverse(o => {
        if (o.isMesh) {
          const g = o.geometry.clone();
          g.applyMatrix4(o.matrixWorld);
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
