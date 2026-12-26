// M4 CC0-1.0 写实 Poly Haven PBR 市政设施套件（日常游玩默认开，门禁镜头默认关，?glbkit=0 关闭）
// 保留 4 种写实 Poly Haven CC0 PBR 市政件（混凝土防撞墩、施工锥筒、临街壁挂空调外机、安防泛光灯），
// 已剔除风格冲突的卡通低模车辆与巴西低模植物/充电桩；美式消防栓与室内风长椅 modkit-withdraw-1（2026-12-13，用户批准）撤出。
// 全部布点均接入 modules/placement.js 统一空间匹配裁决：
//   - 严禁悬空放置（空调外机与安防泛光灯仅挂载至真实临街墙体锚点，且避开公园/水系/盐湖）
//   - 避让钟楼核心区 185 m（不与 props.js 叠罗汉）、信号/拓扑交叉口、建筑碰撞盒、桥下禁建区与候车亭
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { cloneBakedGeometry } from '../core/geometry_utils.js';
import { computeOnewayPairs } from './road_pairs.js';
import { loadGLBCached } from '../core/json_cache.js';

export async function init(scene, { roads, heightAt, lighting, placement, busStops = null }) {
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
    barrier: { file: 'barrier-concrete.lite.glb', scale: 1.0, tag: 'prop', r: 1.1 },
    aircon: { file: 'aircon-exterior.lite.glb', scale: 1.0, tag: 'wall_mount', r: 0.8 },
    floodlight: { file: 'floodlight-security.lite.glb', scale: 1.0, tag: 'wall_mount', r: 0.7 },
    cone: { file: 'construction-cone.glb', scale: 1.0, tag: 'prop', r: 0.6 },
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

  // 1) N0 主干道沿街贴地市政设施（对齐 roads.js ST1 双向夹紧与全路网车道掩膜，严禁压占机动车道或站台）
  const PAIR = computeOnewayPairs(roads);
  const roadGrid = new Map();
  for (const r of roads) {
    if (!Array.isArray(r.p) || r.p.length < 2) continue;
    const rawHw = ((r.pw ?? r.w) || 8) * 0.5;
    const P = PAIR.get(r.id);
    const rHw = P ? Math.min(rawHw, P.sep * 0.5 - 0.3) : rawHw;
    for (let i = 0; i + 1 < r.p.length; i++) {
      const [ax, az] = r.p[i], [bx, bz] = r.p[i + 1];
      const pad = rHw + 2;
      const gx0 = Math.floor((Math.min(ax, bx) - pad) / 64), gx1 = Math.floor((Math.max(ax, bx) + pad) / 64);
      const gz0 = Math.floor((Math.min(az, bz) - pad) / 64), gz1 = Math.floor((Math.max(az, bz) + pad) / 64);
      const rec = [ax, az, bx, bz, rHw];
      for (let gx = gx0; gx <= gx1; gx++) for (let gz = gz0; gz <= gz1; gz++) {
        const k = gx + ',' + gz;
        let arr = roadGrid.get(k);
        if (!arr) { arr = []; roadGrid.set(k, arr); }
        arr.push(rec);
      }
    }
  }
  const hitsAnyRoad = (x, z, pad = 0.55) => {
    const gx0 = Math.floor((x - 16) / 64), gx1 = Math.floor((x + 16) / 64);
    const gz0 = Math.floor((z - 16) / 64), gz1 = Math.floor((z + 16) / 64);
    for (let gx = gx0; gx <= gx1; gx++) for (let gz = gz0; gz <= gz1; gz++) {
      const arr = roadGrid.get(gx + ',' + gz);
      if (!arr) continue;
      for (const s of arr) {
        const dx = s[2] - s[0], dz = s[3] - s[1], l2 = dx * dx + dz * dz || 1;
        const t = Math.max(0, Math.min(1, ((x - s[0]) * dx + (z - s[1]) * dz) / l2));
        const d2 = (x - (s[0] + t * dx)) ** 2 + (z - (s[1] + t * dz)) ** 2;
        const lim = s[4] + pad;
        if (d2 < lim * lim) return true;
      }
    }
    return false;
  };

  let idx = 0;
  for (const r of roads) {
    if (!r.p || r.p.length < 2 || !r.w || r.w < 10 || !r.n) continue;
    const rawHw = ((r.pw ?? r.w) || 10) * 0.5;
    const P = PAIR.get(r.id);
    const hw = P ? Math.min(rawHw, P.sep * 0.5 - 0.3) : rawHw;
    const kerbOff = hw + 0.85;
    for (let i = 0; i + 1 < r.p.length; i++) {
      const [ax, az] = r.p[i], [bx, bz] = r.p[i + 1];
      const L = Math.hypot(bx - ax, bz - az);
      if (L < 38) continue;
      const ux = (bx - ax) / L, uz = (bz - az) / L;
      const nx = -uz, nz = ux;
      const yaw = Math.atan2(ux, uz);
      for (let s = 26; s < L - 26; s += 72) {
        const px = ax + ux * s, pz = az + uz * s;
        const side = P ? -P.side : ((idx % 2 === 0) ? 1 : -1);
        const kx = px + nx * kerbOff * side, kz = pz + nz * kerbOff * side;
        const ky = heightAt(kx, kz) + 0.02;
        const kSafe = !hitsAnyRoad(kx, kz, 0.55) && !busStops?.near?.(kx, kz, 10);

        if (idx % 10 === 3 && kSafe) {
          const c1x = kx + ux * 1.4, c1z = kz + uz * 1.4;
          const c2x = kx - ux * 1.4, c2z = kz - uz * 1.4;
          if (!hitsAnyRoad(c1x, c1z, 0.55) && !hitsAnyRoad(c2x, c2z, 0.55) && tryPush('barrier', kx, ky, kz, yaw, 24, { deniedZones: DENY_WATER_AIR })) {
            slots.cone.push([c1x, sampleY(c1x, c1z) + 0.02, c1z, 0, 0.02, 1]);
            slots.cone.push([c2x, sampleY(c2x, c2z) + 0.02, c2z, 0, 0.02, 1]);
          }
        }
        idx++;
      }
    }
  }

  // 1b) 实景空调外机与安防泛光灯仅允许挂载到真实临街墙体锚点（window.__bldgDoor），绝不无墙悬空
  const doors = window.__bldgDoor;
  const HERITAGE_CLEAR = [[782.2, 826.4, 140], [0, 0, 90], [0, 260, 90], [568.3, -1432.5, 115]];
  if (doors && doors.size) {
    let aIdx = 0;
    for (const d of doors.values()) {
      if (slots.aircon.length >= 40 && slots.floodlight.length >= 24) break;
      const cur = aIdx++;
      if (!Number.isFinite(d.x) || !Number.isFinite(d.z) || !Number.isFinite(d.nx)) continue;
      if (HERITAGE_CLEAR.some(([hx, hz, hr]) => Math.hypot(d.x - hx, d.z - hz) < hr)) continue;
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

  // 2) 两大医院写实防撞墩与锥筒（已剔除卡通急救车）
  const HOSPITALS = [
    [3487.8, -2213.8, 0.35],
    [-406.1, -614.3, 0.0],
  ];
  for (const [hx, hz, rot] of HOSPITALS) {
    const c = Math.cos(rot), s = Math.sin(rot);
    const toW = (lx, lz) => [hx + lx * c + lz * s, hz - lx * s + lz * c];
    for (let j = -2; j <= 2; j++) {
      const [wx, wz] = toW(j * 4.2, -15);
      if (tryPush('barrier', wx, groundY(wx, wz) + 0.02, wz, rot + Math.PI * 0.5, 48, { junctionClear: 10, deniedZones: DENY_WATER_AIR, yPad: 0.02 })) {
        if (j % 2 === 0) {
          const [cx, cz] = toW(j * 4.2 + 2.0, -14);
          slots.cone.push([cx, groundY(cx, cz) + 0.02, cz, 0, 0.02, 1]);
        }
      }
    }
  }

  // 3) 中心汽车站写实防撞墩与锥筒（已剔除卡通大巴与充电桩）
  const BUS_HUB = [-1019.2, -3157.7];
  for (let i = -2; i <= 2; i++) {
    const bx = BUS_HUB[0] + i * 11, bz = BUS_HUB[1] + 24;
    const cx = bx + 4.5, cz = bz + 4;
    if (tryPush('barrier', cx, groundY(cx, cz) + 0.02, cz, Math.PI * 0.5, 60, { junctionClear: 10, deniedZones: DENY_WATER_AIR, yPad: 0.02 })) {
      slots.cone.push([cx + 1.5, groundY(cx + 1.5, cz) + 0.02, cz, 0, 0.02, 1]);
    }
  }

  const root = new THREE.Group();
  root.name = 'm4_glbkit';
  scene.add(root);

  const updaters = [];
  const loadInstanced = async (key) => {
    const spec = SPECS[key], list = slots[key];
    if (!spec || !list?.length) return;
    window.__yhPending = (window.__yhPending || 0) + 1;
    try {
      const gltf = await loadGLBCached(loader, M4 + spec.file, { cache: false, retries: 2 });
      gltf.scene.updateMatrixWorld(true);
      const sceneBox = new THREE.Box3().setFromObject(gltf.scene);
      const yOffset = Number.isFinite(sceneBox.min.y) ? -sceneBox.min.y : 0;
      const parts = [];
      gltf.scene.traverse(o => {
        if (o.isMesh) {
          const g = cloneBakedGeometry(o.geometry, o.matrixWorld, {
            yOffset,
            BufferAttributeCtor: THREE.BufferAttribute,
          });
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
  window.__yhTerrain?.registerSync?.('glbkit', syncHeights);
  window.__glbKitStats = Object.fromEntries(Object.entries(slots).map(([k, v]) => [k, v.length]));
  return window.__glbKitStats;
}
