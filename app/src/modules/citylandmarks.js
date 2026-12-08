// 运城 6 座核心可步入地标 3D GLB + 鼓楼实测尺寸精修（零修改 city.js / ground4.js）
// - 运城博物馆 v5.1 / 运城万达广场 v5.1 / 运城站 v4 / 南风广场主雕塑 / 运城北站 v5.1 / 运城盐湖国际机场 v2
// - 支持按 1600 m 距离流式加载，或 ?lm6=1 / 点击传送直达触发加载；自动抑制底图通用白模穿模并挂载可步入地面高度
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';

export const CITY_LANDMARKS = [
  {
    id: 'w514262736',
    spot: 'museum',
    name: '运城博物馆',
    file: 'yuncheng_museum.glb',
    x: 3240.8,
    z: -2653.8,
    rot: -1.23,
    fallbackY: 3.8,
    clearRect: [-52, 52, -38, 45],
    walkY(lx, lz) {
      if (Math.abs(lx) <= 14.5 && lz >= 29.4 && lz <= 37.2) {
        const t = Math.max(0, Math.min(1, (37.2 - lz) / 7.8));
        return 0.05 + t * 2.18;
      }
      if (Math.abs(lx) <= 44.2 && Math.abs(lz) <= 29.6) return 2.23;
      if (Math.abs(lx) <= 46.2 && Math.abs(lz) <= 31.4) return 1.46;
      if (Math.abs(lx) <= 48.2 && Math.abs(lz) <= 33.2) return 0.71;
      return null;
    },
    tpLocal: [0, 56],
    tpYaw: 0,
  },
  {
    id: 'w516653665',
    spot: 'wanda',
    name: '运城万达广场',
    file: 'yuncheng_wanda.glb',
    x: 2976.6,
    z: -3139.5,
    rot: -1.31,
    fallbackY: 4.35,
    clearRect: [-80, 80, -52, 62],
    walkY(lx, lz) {
      if (Math.abs(lx) <= 52 && Math.abs(lz) <= 29) return 0.73;
      if (Math.abs(lx) <= 78 && lz >= -48 && lz <= 60) return 0.06;
      return null;
    },
    tpLocal: [0, 68],
    tpYaw: 0,
  },
  {
    id: 'n2997721596',
    spot: 'station',
    name: '运城站（关公广场）',
    file: 'yuncheng_station.glb',
    x: -546.5,
    z: -1291.0,
    rot: 0.25,
    fallbackY: 0.87,
    clearRect: [-50, 50, -24, 38],
    walkY(lx, lz) {
      if (Math.abs(lx) <= 11 && lz >= 11.5 && lz <= 14.2) {
        const t = Math.max(0, Math.min(1, (14.2 - lz) / 2.7));
        return 0.65 + t * 0.82;
      }
      if (Math.abs(lx) <= 38 && lz >= -19.5 && lz <= 12.2) return 1.47;
      if (Math.abs(lx) <= 46 && lz >= -20 && lz <= 35) return 0.62;
      return null;
    },
    tpLocal: [0, 44],
    tpYaw: 0,
  },
  {
    id: 'w255803272',
    spot: 'nanfeng',
    name: '南风广场主雕塑',
    file: 'nanfeng_sculpture.glb',
    x: 643.6,
    z: -1437.9,
    rot: 0.34,
    fallbackY: 0.26,
    clearRect: [-14, 14, -14, 14],
    walkY(lx, lz) {
      const r = Math.hypot(lx, lz);
      if (r <= 9.0) return 0.9;
      if (r <= 10.4) return 0.45;
      return null;
    },
    tpLocal: [0, 26],
    tpYaw: 0,
  },
  {
    id: 'n9513113927',
    spot: 'northstation',
    name: '运城北站（大西高铁）',
    file: 'yuncheng_north_station.glb',
    x: -1222.9,
    z: -9386.6,
    rot: 0.22,
    fallbackY: -13.0,
    clearRect: [-74, 74, -32, 48],
    walkY(lx, lz) {
      if (Math.abs(lx) <= 17.5 && lz >= 25.8 && lz <= 28.8) {
        const t = Math.max(0, Math.min(1, (28.8 - lz) / 3.0));
        return 0.25 + t * 1.0;
      }
      if (Math.abs(lx) <= 64 && Math.abs(lz) <= 26.5) return 1.25;
      if (Math.abs(lx) <= 71 && lz >= -28 && lz <= 44) return 0.08;
      return null;
    },
    tpLocal: [0, 56],
    tpYaw: 0,
  },
  {
    id: 'w222283805',
    spot: 'airport',
    name: '运城盐湖国际机场',
    file: 'yuncheng_airport.glb',
    x: 4145.9,
    z: -11347.4,
    rot: 0.14,
    fallbackY: -10.5,
    clearRect: [-76, 76, -35, 42],
    walkY(lx, lz) {
      if (Math.abs(lx) <= 58 && lz >= -28 && lz <= 16) return 1.08;
      if (Math.abs(lx) <= 73 && lz >= -32 && lz <= 38) return 0.10;
      return null;
    },
    tpLocal: [0, 50],
    tpYaw: 0,
  },
];

function worldToLocal(lm, wx, wz) {
  const dx = wx - lm.x, dz = wz - lm.z;
  const c = Math.cos(lm.rot || 0), s = Math.sin(lm.rot || 0);
  // 逆旋转（对应 group.rotation.y = rot: wx = x + lx*c + lz*s, wz = z - lx*s + lz*c）
  return [dx * c - dz * s, dx * s + dz * c];
}

export function spotCoords(spotId) {
  const lm = CITY_LANDMARKS.find(l => l.spot === spotId);
  if (!lm) return null;
  const c = Math.cos(lm.rot || 0), s = Math.sin(lm.rot || 0);
  const [lx, lz] = lm.tpLocal || [0, 48];
  return {
    name: lm.name,
    wx: lm.x + lx * c + lz * s,
    wz: lm.z - lx * s + lz * c,
    yaw: lm.rot + (lm.tpYaw || 0),
    lm,
  };
}

export async function init(scene, { camera, lighting, heightAt, base, colGrid }) {
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  const modelsBase = import.meta.env.BASE_URL + 'models/landmarks/';

  // 北部 district DEM（供北站/机场在 dist-ground 加载前提供精确标高，避免跌落）
  let distDem = null;
  const loadDistDem = async () => {
    if (distDem !== null) return distDem;
    try {
      const ix = await (await fetch(base + 'district/index.json')).json();
      const buf = await (await fetch(base + 'district/' + ix.file)).arrayBuffer();
      distDem = { ix, H: new Int16Array(buf) };
    } catch {
      distDem = false;
    }
    return distDem;
  };

  const distHeightAt = (x, z) => {
    if (!distDem || !distDem.ix) return null;
    const { ix, H } = distDem;
    const nx = ix.nx, nz = ix.nz, S = ix.step;
    if (x < ix.x0 || x > ix.x0 + (nx - 1) * S || z < ix.z0 || z > ix.z0 + (nz - 1) * S) return null;
    const fj = Math.min(Math.max((x - ix.x0) / S, 0), nx - 1.001);
    const fi = Math.min(Math.max((z - ix.z0) / S, 0), nz - 1.001);
    const j = fj | 0, i = fi | 0, a = fj - j, b = fi - i;
    const v = (r, c) => H[r * nx + c] * ix.scale;
    return (v(i, j) * (1 - a) + v(i, j + 1) * a) * (1 - b) + (v(i + 1, j) * (1 - a) + v(i + 1, j + 1) * a) * b;
  };

  // 如果存在北部地标或用户已处于/前往北部，提前读一次轻量索引
  const wantAll = q.get('lm6') === '1';
  const lmCam = q.get('lmcam') || '';
  const startSpot = q.get('spot') || '';
  if (wantAll || startSpot === 'northstation' || startSpot === 'airport' || lmCam.startsWith('northstation') || lmCam.startsWith('airport')) {
    await loadDistDem();
  } else {
    loadDistDem();
  }

  const ray = new THREE.Raycaster();
  ray.layers.enable(5);
  ray.layers.enable(6);
  const DOWN = new THREE.Vector3(0, -1, 0);

  const sampleGroundMeshY = (x, z) => {
    const hits = [];
    const grounds = [];
    scene.traverse(o => {
      if (!o.isMesh || o.isInstancedMesh || !o.visible) return;
      if (o.name === 'dist-ground' || o.userData?.cityGround) grounds.push(o);
    });
    if (!grounds.length) return null;
    ray.set(new THREE.Vector3(x, 220, z), DOWN);
    ray.far = 420;
    for (const g of grounds) {
      const res = ray.intersectObject(g, false);
      if (res.length) hits.push(res[0].point.y);
    }
    if (!hits.length) return null;
    return Math.min(...hits);
  };

  const baseHeight = (x, z, fb) => {
    const gy = sampleGroundMeshY(x, z);
    if (gy !== null && Number.isFinite(gy)) return gy;
    if (window.__city?.heightAt) {
      const cy = window.__city.heightAt(x, z);
      if (cy !== null && Number.isFinite(cy)) return cy;
    }
    if (z < -7000) {
      const dy = distHeightAt(x, z);
      if (dy !== null && Number.isFinite(dy)) return dy;
    }
    if (x > -819 && x < 2462 && z > -2297 && z < 1696) {
      return heightAt(x, z);
    }
    return fb;
  };

  const state = new Map();
  const rootGroup = new THREE.Group();
  rootGroup.name = 'citylandmarks';
  scene.add(rootGroup);

  // 清除 N0 碰撞网格中落在某地标净空矩形内的旧碰撞体，确保大门可直接走入
  const clearN0Collision = (lm) => {
    if (!colGrid) return;
    const [x0, x1, z0, z1] = lm.clearRect;
    for (const list of colGrid.values()) {
      for (let i = list.length - 1; i >= 0; i--) {
        const rec = list[i];
        const rcx = (rec.minx + rec.maxx) * 0.5;
        const rcz = (rec.minz + rec.maxz) * 0.5;
        const [lx, lz] = worldToLocal(lm, rcx, rcz);
        if (lx >= x0 && lx <= x1 && lz >= z0 && lz <= z1) {
          list.splice(i, 1);
        }
      }
    }
  };

  // 将通用城市/北部瓦片落在精模净空矩形内的白模三角形下沉隐藏（绝不触碰路面或地形）
  const suppressGenericBoxes = (lm) => {
    const [x0, x1, z0, z1] = lm.clearRect;
    const c = Math.cos(lm.rot || 0), s = Math.sin(lm.rot || 0);
    const hitLocal = (wx, wz) => {
      const dx = wx - lm.x, dz = wz - lm.z;
      const lx = dx * c - dz * s, lz = dx * s + dz * c;
      return lx >= x0 && lx <= x1 && lz >= z0 && lz <= z1;
    };
    const M4 = new THREE.Matrix4();
    scene.traverse(o => {
      if (!o.isMesh || o.isInstancedMesh || !o.geometry?.attributes?.position) return;
      if (o.userData?.cityGround || o.userData?.cityKind) return;
      const nm = o.name || '';
      const isGeneric = !!o.userData?.bldg || !!o.userData?.cityWalls || nm === 'dist-bld' || nm === 'dist-bn' || nm === 'city-band' || nm === 'city-l2' || nm === 'city-l1' || nm === 'city-l0';
      if (!isGeneric) return;
      const sp = o.geometry.boundingSphere || (o.geometry.computeBoundingSphere(), o.geometry.boundingSphere);
      if (sp) {
        const center = sp.center.clone().applyMatrix4(o.matrixWorld);
        if (Math.hypot(center.x - lm.x, center.z - lm.z) > sp.radius + 140) return;
      }
      o.userData.__lmCleared = o.userData.__lmCleared || new Set();
      if (o.userData.__lmCleared.has(lm.id)) return;
      o.userData.__lmCleared.add(lm.id);

      const g = o.geometry;
      const posAttr = g.attributes.position;
      const idx = g.index;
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
        const i0 = idx ? idx.getX(t) : t;
        const i1 = idx ? idx.getX(t + 1) : t + 1;
        const i2 = idx ? idx.getX(t + 2) : t + 2;
        const p0 = toW(i0), p1 = toW(i1), p2 = toW(i2);
        const cx = (p0[0] + p1[0] + p2[0]) / 3;
        const cz = (p0[1] + p1[1] + p2[1]) / 3;
        if (hitLocal(cx, cz)) {
          posAttr.setY(i0, -250);
          posAttr.setY(i1, -250);
          posAttr.setY(i2, -250);
          changed = true;
        }
      }
      if (changed) {
        posAttr.needsUpdate = true;
        g.computeBoundingSphere();
      }
    });
  };

  const loadLandmark = (lm) => {
    const st = state.get(lm.id);
    if (st && (st.loading || st.group)) return;
    const rec = { loading: true, group: null, y: lm.fallbackY, supTick: 0 };
    state.set(lm.id, rec);
    window.__yhPending = (window.__yhPending || 0) + 1;
    loader.load(modelsBase + lm.file, (gltf) => {
      const grp = gltf.scene;
      grp.name = 'lm_' + lm.id;
      const y = baseHeight(lm.x, lm.z, lm.fallbackY);
      rec.y = y;
      grp.position.set(lm.x, y, lm.z);
      grp.rotation.y = lm.rot || 0;
      grp.traverse(o => {
        if (o.isMesh) {
          o.castShadow = true;
          o.receiveShadow = true;
          if (o.material?.map) o.material.map.anisotropy = 8;
        }
      });
      rootGroup.add(grp);
      lighting?.register?.(grp);
      rec.group = grp;
      rec.loading = false;
      clearN0Collision(lm);
      suppressGenericBoxes(lm);
      window.__yhPending--;
      console.log('citylandmarks: loaded', lm.name, 'y=', y.toFixed(2));
    }, undefined, (err) => {
      rec.loading = false;
      window.__yhPending--;
      console.warn('citylandmarks load failed:', lm.file, err?.message || err);
    });
  };

  // 链式挂载可步入台基与室内地板高程
  const prevSlHeight = window.__slHeightAt;
  window.__slHeightAt = (x, z) => {
    let best = prevSlHeight ? prevSlHeight(x, z) : null;
    for (const lm of CITY_LANDMARKS) {
      const rec = state.get(lm.id);
      if (!rec?.group) continue;
      const [lx, lz] = worldToLocal(lm, x, z);
      const ly = lm.walkY(lx, lz);
      if (ly !== null) {
        const wy = rec.y + ly;
        best = best !== null ? Math.max(best, wy) : wy;
      }
    }
    return best;
  };

  // 为主循环提供北部 DEM 高程兜底及玩家行动边界
  window.__lmDistrictH = (x, z) => distHeightAt(x, z);
  window.__lmExtendBounds = () => ({ x0: -9000, x1: 11000, z0: -14000, z1: 5500 });

  // 如 URL 带 ?spot= 或 ?lm6=1 则预加载对应或全部核心地标；默认 spawn 不预先请求网络，等玩家移动 > 60 m 且进入 1150 m 内或点击传送时流式加载
  const spawnX = camera.position.x, spawnZ = camera.position.z;
  const spotParam = startSpot;
  if (wantAll) {
    for (const lm of CITY_LANDMARKS) loadLandmark(lm);
  } else if (spotParam) {
    const hit = CITY_LANDMARKS.find(l => l.spot === spotParam);
    if (hit) loadLandmark(hit);
  } else if (lmCam) {
    const k = lmCam.split('_')[0];
    const hit = CITY_LANDMARKS.find(l => l.spot === k);
    if (hit) loadLandmark(hit);
  }

  let lastReproject = 0;
  const tick = (forceSpotId = null) => {
    const cx = camera.position.x, cz = camera.position.z;
    const moved = Math.hypot(cx - spawnX, cz - spawnZ);
    const now = performance.now();
    for (const lm of CITY_LANDMARKS) {
      const d = Math.hypot(cx - lm.x, cz - lm.z);
      const rec = state.get(lm.id);
      if (!rec && (forceSpotId === lm.spot || (moved > 60 && d < 1150))) {
        loadLandmark(lm);
      } else if (rec?.group && d < 2200 && now - rec.supTick > 1500) {
        rec.supTick = now;
        const gy = baseHeight(lm.x, lm.z, rec.y);
        if (Math.abs(gy - rec.y) > 0.08 && Math.abs(gy - rec.y) < 35) {
          rec.y = gy;
          rec.group.position.y = gy;
        }
        suppressGenericBoxes(lm);
      }
    }
    if (activeShotCam) activeShotCam.sync?.();
    lastReproject = now;
  };

  let activeShotCam = null;
  // 支持 ?lm6=1&lmcam=museum_ext|museum_in|wanda_ext|wanda_in|station_ext|station_in|nanfeng_ext|northstation_ext|northstation_in|airport_ext|airport_in 返回局部-转-世界摄影机位
  const LMVIEWS = {
    museum_ext: [-26, 12, 70, 0, 9, 0, 50],
    museum_in: [0, 4.2, 22, 0, 5.2, -16, 62],
    wanda_ext: [-32, 13, 82, 0, 10, 0, 52],
    wanda_in: [-14, 3.6, 20, 4, 8.5, -14, 65],
    station_ext: [-14, 9, 54, 0, 6.5, 6, 50],
    station_in: [0, 3.5, 5, 0, 5.5, -14, 60],
    nanfeng_ext: [16, 8, 28, 0, 9, 0, 52],
    northstation_ext: [-24, 12, 72, 0, 9, 0, 52],
    northstation_in: [-8, 3.8, 12, 0, 5.2, -14, 62],
    airport_ext: [-28, 13, 66, 0, 8, 0, 52],
    airport_in: [-12, 3.5, 10, 4, 5.5, -15, 62],
  };
  const getLmCam = (name) => {
    const v = LMVIEWS[name];
    if (!v) return null;
    const spotKey = name.split('_')[0];
    const lm = CITY_LANDMARKS.find(l => l.spot === spotKey);
    if (!lm) return null;
    const camObj = { p: new THREE.Vector3(), t: new THREE.Vector3(), fov: v[6] || 55, sync: null };
    const c = Math.cos(lm.rot || 0), s = Math.sin(lm.rot || 0);
    camObj.sync = () => {
      const rec = state.get(lm.id);
      const gy = rec?.group ? rec.y : baseHeight(lm.x, lm.z, lm.fallbackY);
      camObj.p.set(lm.x + v[0] * c + v[2] * s, gy + v[1], lm.z - v[0] * s + v[2] * c);
      camObj.t.set(lm.x + v[3] * c + v[5] * s, gy + v[4], lm.z - v[3] * s + v[5] * c);
    };
    camObj.sync();
    activeShotCam = camObj;
    return camObj;
  };

  if (wantAll || spotParam || lmCam) tick(spotParam || (lmCam ? lmCam.split('_')[0] : null));
  const timer = setInterval(() => tick(), 700);
  window.__cityLandmarks = { list: CITY_LANDMARKS, state, loadLandmark, spotCoords, tick, getLmCam, stop: () => clearInterval(timer) };
  return window.__cityLandmarks;
}
