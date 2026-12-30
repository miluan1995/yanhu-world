// 运城 6 座核心可步入地标 3D GLB + 鼓楼实测尺寸精修（零修改 city.js / ground4.js）
// - 运城博物馆 v5.1 / 运城万达广场 v5.1 / 运城站 v4 / 南风广场主雕塑 / 运城北站 v5.1 / 运城盐湖国际机场 v2
// - 支持按 1600 m 距离流式加载，或 ?lm6=1 / 点击传送直达触发加载；自动抑制底图通用白模穿模并挂载可步入地面高度
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { attachNightFacade, syncNightFacade } from '../core/night_facade.js';
import { SPOTS, pointInPad } from '../core/spot_registry.js';
import { addLampPool } from './lightpool.js';
import { mergeGroupByMaterial } from '../core/mesh_batch.js';
import { fetchJSONCached, fetchArrayBufferCached, loadGLBCached } from '../core/json_cache.js';
import { createUnifiedPadMaterial } from '../core/suburb_materials.js';
import { createClusteredTreeGroup } from './vegetation.js';

const MAP_FIX = (() => {
  try {
    return typeof location !== 'undefined' ? new URLSearchParams(location.search).get('mapfix') !== '0' : true;
  } catch {
    return true;
  }
})();

const LM_OPT = (() => {
  try {
    return typeof location !== 'undefined' ? new URLSearchParams(location.search).get('lmopt') !== '0' : true;
  } catch {
    return true;
  }
})();
const COLD_OPT = (() => {
  try {
    return typeof location !== 'undefined' ? new URLSearchParams(location.search).get('coldopt') !== '0' : true;
  } catch {
    return true;
  }
})();
const LM_FIX_ON = (() => {
  try {
    return typeof location !== 'undefined' ? new URLSearchParams(location.search).get('lmfix') !== '0' : true;
  } catch {
    return true;
  }
})();
const PLAZA_GREEN_ON = (() => {
  try {
    return typeof location !== 'undefined' ? new URLSearchParams(location.search).get('plazagreen') !== '0' : true;
  } catch {
    return true;
  }
})();
const LM_SHADOW_DIST = 550;

/**
 * Evaluate each building footprint vertex range [start[i], start[i+1]) by its 2D world centroid.
 * Sinks either ALL vertices of a matched building or NONE — prevents slicing single wall triangles diagonally.
 */
export function collapseMeshTriangle(idx, posAttr, t, i0, i1, i2) {
  if (idx) {
    idx.setX(t + 1, i0);
    idx.setX(t + 2, i0);
    return 'idx';
  }
  const raw = posAttr.data?.array || posAttr.array;
  const isFloat = raw instanceof Float32Array || raw instanceof Float64Array;
  if (!isFloat && typeof posAttr.setXYZ === 'function') {
    const x0 = posAttr.getX(i0), y0 = posAttr.getY(i0), z0 = posAttr.getZ(i0);
    posAttr.setXYZ(i1, x0, y0, z0);
    posAttr.setXYZ(i2, x0, y0, z0);
    return 'pos';
  }
  posAttr.setY(i0, -250);
  posAttr.setY(i1, -250);
  posAttr.setY(i2, -250);
  return 'pos';
}

export function clearBuildingsByCentroid(posAttr, start, e, hitsPredicate, ids = null, hiddenSet = null) {
  if (!posAttr || !start?.length) return 0;
  let cleared = 0;
  const totalV = posAttr.count;
  for (let bi = 0; bi < start.length; bi++) {
    const v0 = start[bi];
    const v1 = bi + 1 < start.length ? start[bi + 1] : totalV;
    if (v1 <= v0) continue;
    let sx = 0, sz = 0, alive = 0;
    for (let vi = v0; vi < v1; vi++) {
      const y = posAttr.getY(vi);
      if (y <= -200) continue;
      const x = posAttr.getX(vi), z = posAttr.getZ(vi);
      sx += e[0] * x + e[4] * y + e[8] * z + e[12];
      sz += e[2] * x + e[6] * y + e[10] * z + e[14];
      alive++;
    }
    if (!alive) continue;
    if (hitsPredicate(sx / alive, sz / alive)) {
      for (let vi = v0; vi < v1; vi++) posAttr.setY(vi, -250);
      if (ids && hiddenSet && ids[bi]) hiddenSet.add(ids[bi]);
      cleared++;
    }
  }
  return cleared;
}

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
    clearRect: [-98, 98, -66, 92],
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
    clearRect: [-50, 50, -24, 42],
    walkY(lx, lz) {
      if (Math.abs(lx) <= 11 && lz >= 11.5 && lz <= 14.2) {
        const t = Math.max(0, Math.min(1, (14.2 - lz) / 2.7));
        return 0.65 + t * 0.82;
      }
      if (Math.abs(lx) <= 38 && lz >= -19.5 && lz <= 12.2) return 1.47;
      if (Math.abs(lx) <= 46 && lz >= -20 && lz <= 37.0) return 0.62;
      if (Math.abs(lx) <= 16 && lz > 37.0 && lz <= 40.6) {
        const t = Math.max(0, Math.min(1, (40.6 - lz) / 3.6));
        return t * 0.62;
      }
      return null;
    },
    tpLocal: [0, 50],
    tpYaw: 0,
  },
  {
    id: 'w255803272',
    spot: 'nanfeng',
    name: '南风广场主雕塑',
    file: 'nanfeng_sculpture.glb',
    x: 568.3,
    z: -1432.5,
    rot: 0.0,
    fallbackY: 0.26,
    clearRect: [-72, 72, -52, 72],
    walkY(lx, lz) {
      const r = Math.hypot(lx, lz);
      if (r <= 9.0) return 0.9;
      if (r <= 10.4) return 0.45;
      if (r <= 62.0) return 0.14;
      return null;
    },
    tpLocal: [0, 48],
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
      if (Math.abs(lx) <= 74 && lz >= -30 && lz <= 66) return 0.08;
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
      if (Math.abs(lx) <= 76 && lz >= -34 && lz <= 58) return 0.10;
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

export async function init(scene, { camera, lighting, heightAt, base, colGrid, roads }) {
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  const modelsBase = import.meta.env.BASE_URL + 'models/landmarks/';

  // 北部 district DEM（供北站/机场在 dist-ground 加载前提供精确标高，避免跌落）
  let distDem = null;
  let distDemPromise = null;
  const loadDistDem = async () => {
    if (distDem !== null) return distDem;
    if (distDemPromise) return distDemPromise;
    distDemPromise = (async () => {
      try {
        const ix = await fetchJSONCached(base + 'district/index.json');
        const buf = await fetchArrayBufferCached(base + 'district/' + ix.file);
        distDem = { ix, H: new Int16Array(buf) };
        if (window.__yhTerrain?.notifyRegionReady) window.__yhTerrain.notifyRegionReady('district');
        else {
          window.__syncWave3Heights?.();
          if (window.__yhGroundAt) window.__syncHeroHeights?.(window.__yhGroundAt);
        }
      } catch {
        distDem = false;
      }
      return distDem;
    })();
    return distDemPromise;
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
  const q = new URLSearchParams(location.search);
  const wantAll = q.get('lm6') === '1';
  const lmCam = q.get('lmcam') || '';
  const startSpot = q.get('spot') || '';
  const targetSpot = startSpot || (lmCam ? lmCam.split('_')[0] : '');
  if (targetSpot === 'northstation' || targetSpot === 'airport' || targetSpot === 'college' || targetSpot === 'shundi' || (wantAll && !targetSpot)) {
    await loadDistDem();
  }

  const ray = new THREE.Raycaster();
  ray.layers.enable(5);
  ray.layers.enable(6);
  const DOWN = new THREE.Vector3(0, -1, 0);
  const _rayOrigin = new THREE.Vector3();
  const _meshBox = new THREE.Box3();

  let _gList = [];
  let _gListLoads = -1;
  let _gListSceneLen = -1;
  const _gCache = new Map();
  const sampleGroundMeshY = (x, z) => {
    if (LM_OPT && window.__city?.heightAt) {
      const ch = window.__city.heightAt(x, z);
      if (ch !== null && Number.isFinite(ch) && ch > -40) return ch;
    }
    if (window.__districtHeightAt) {
      const dhy = window.__districtHeightAt(x, z);
      if (dhy !== null && Number.isFinite(dhy)) return dhy;
    }
    const qx = Math.round(x / 8) * 8;
    const qz = Math.round(z / 8) * 8;
    const curLoads = window.__cityStats?.loads || 0;
    const curLen = scene.children.length;
    if (!LM_OPT || curLoads !== _gListLoads || curLen !== _gListSceneLen) {
      _gList = [];
      scene.traverse(o => {
        if (!o.isMesh || o.isInstancedMesh || !o.visible) return;
        if (!o.userData?.cityGround) return;
        const g = o.geometry;
        if (g && !g.boundingBox) g.computeBoundingBox();
        if (g?.boundingBox) {
          o.updateMatrixWorld(false);
          _meshBox.copy(g.boundingBox).applyMatrix4(o.matrixWorld);
          _gList.push({ m: o, x0: _meshBox.min.x, x1: _meshBox.max.x, z0: _meshBox.min.z, z1: _meshBox.max.z });
        } else {
          _gList.push({ m: o, x0: -Infinity, x1: Infinity, z0: -Infinity, z1: Infinity });
        }
      });
      _gListLoads = curLoads;
      _gListSceneLen = curLen;
      _gCache.clear();
    }
    const ck = `${qx},${qz}`;
    if (LM_OPT && _gCache.has(ck)) return _gCache.get(ck);
    if (_gCache.size > 4096) _gCache.clear();
    if (!_gList.length) {
      if (LM_OPT) _gCache.set(ck, null);
      return null;
    }
    const hits = [];
    _rayOrigin.set(x, 220, z);
    ray.set(_rayOrigin, DOWN);
    ray.far = 420;
    for (const e of _gList) {
      if (x < e.x0 || x > e.x1 || z < e.z0 || z > e.z1) continue;
      const res = ray.intersectObject(e.m, false);
      if (res.length) hits.push(res[0].point.y);
    }
    const best = hits.length ? Math.max(...hits) : null;
    if (LM_OPT) _gCache.set(ck, best);
    return best;
  };

  const baseHeight = (x, z, fb) => {
    if (window.__districtHeightAt) {
      const dhy = window.__districtHeightAt(x, z);
      if (dhy !== null && Number.isFinite(dhy)) return dhy;
    }
    const dy = distHeightAt(x, z);
    if (dy !== null && Number.isFinite(dy)) return dy;
    const gy = sampleGroundMeshY(x, z);
    if (gy !== null && Number.isFinite(gy)) return gy;
    if (window.__city?.heightAt) {
      const cy = window.__city.heightAt(x, z);
      if (cy !== null && Number.isFinite(cy)) return cy;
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

  // 为带 padSpec 的核心地标（博物馆/万达/北站/机场）构建齐平广场垫层，彻底消除周边 DEM 坡地掩埋建筑或前广场塌陷坑
  const landmarkPads = new Map();
  const computeLandmarkPadY = (lm, padSpec) => {
    const vals = [];
    for (const [px, pz] of padSpec.samples || [[lm.x, lm.z]]) {
      const gy = sampleGroundMeshY(px, pz);
      const cy = window.__city?.heightAt?.(px, pz);
      const dy = pz < -6500 ? (window.__districtHeightAt?.(px, pz) ?? distHeightAt(px, pz)) : null;
      const fy = window.__slFarHeightAt?.(px, pz);
      const candidates = [gy, cy, dy, fy].filter((v) => Number.isFinite(v));
      if (candidates.length) vals.push(Math.max(...candidates));
      else vals.push(baseHeight(px, pz, lm.fallbackY));
    }
    const best = vals.length ? Math.max(...vals) : baseHeight(lm.x, lm.z, lm.fallbackY);
    return best + (padSpec.lift || 0.35);
  };
  const ensureLandmarkPad = (lm) => {
    const padSpec = SPOTS[lm.spot]?.padSpec;
    if (!padSpec) return null;
    let padRec = landmarkPads.get(lm.spot);
    if (!padRec) {
      const grp = new THREE.Group();
      grp.name = padSpec.id;
      const w = padSpec.halfX * 2, d = padSpec.halfZ * 2;
      const skirt = new THREE.Mesh(
        new THREE.BoxGeometry(w, 16, d),
        MAP_FIX
          ? createUnifiedPadMaterial('granite', { color: 0xbbb6ad, roughness: 0.92, wetKind: 'paving' })
          : new THREE.MeshStandardMaterial({ color: 0xbbb6ad, roughness: 0.92 })
      );
      skirt.position.set(0, -8.02, 0);
      skirt.receiveShadow = true;
      const deck = new THREE.Mesh(
        new THREE.BoxGeometry(w - 2, 0.08, d - 2),
        MAP_FIX
          ? createUnifiedPadMaterial('granite', { color: 0xcbc6bc, roughness: 0.88, wetKind: 'paving' })
          : new THREE.MeshStandardMaterial({ color: 0xcbc6bc, roughness: 0.88 })
      );
      deck.position.set(0, -0.02, 0);
      deck.receiveShadow = true;
      grp.add(skirt, deck);
      if (MAP_FIX) {
        const edgeX = Math.max(24, padSpec.halfX - 6);
        const spanZ = Math.max(20, padSpec.halfZ - 12);
        const pts = [];
        for (const sd of [-1, 1]) {
          for (let i = 0; i < 7; i++) {
            const lz = -spanZ + (i / 6) * (spanZ * 2);
            pts.push([sd * edgeX, 0, lz, 0.96 + (i % 3) * 0.08]);
          }
        }
        const padTrees = createClusteredTreeGroup(pts, {
          name: 'lm_pad_trees_' + lm.spot,
          seed: 870 + lm.spot.length * 19,
          noAO: false,
          receiveShadow: true,
        });
        if (padTrees) grp.add(padTrees);
      }
      grp.rotation.y = padSpec.rot || 0;
      rootGroup.add(grp);
      lighting?.register?.(grp);
      padRec = { spec: padSpec, group: grp, y: computeLandmarkPadY(lm, padSpec) };
      grp.position.set(padSpec.cx, padRec.y, padSpec.cz);
      landmarkPads.set(lm.spot, padRec);
      window.__yhTerrain?.registerPad?.(padSpec.id, (x, z) => (pointInPad(padSpec, x, z) ? padRec.y + (padSpec.walkLift || 0.03) : null));
    }
    return padRec;
  };
  const syncLandmarkPad = (lm) => {
    const padRec = ensureLandmarkPad(lm);
    if (!padRec) return null;
    const ny = computeLandmarkPadY(lm, padRec.spec);
    const changed = Math.abs(ny - padRec.y) > 0.08 && Math.abs(ny - padRec.y) < 300;
    if (changed) {
      padRec.y = ny;
      padRec.group.position.set(padRec.spec.cx, ny, padRec.spec.cz);
    }
    const rec = state.get(lm.id);
    if (rec?.group && Math.abs(padRec.y - rec.y) > 0.05) {
      rec.y = padRec.y;
      rec.group.position.y = padRec.y + (rec.yOffset || 0);
    }
    if (changed) window.__yhTerrain?.notifyRegionReady?.('landmark_pad:' + lm.spot);
    return padRec.y;
  };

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
  const isUnderCityRoot = (obj) => {
    let p = obj?.parent;
    while (p) {
      if (p.name === 'city') return true;
      p = p.parent;
    }
    return false;
  };
  const suppressGenericBoxes = (lm) => {
    const [x0, x1, z0, z1] = lm.clearRect;
    const c = Math.cos(lm.rot || 0), s = Math.sin(lm.rot || 0);
    let wMinX = Infinity, wMaxX = -Infinity, wMinZ = Infinity, wMaxZ = -Infinity;
    for (const [lx, lz] of [[x0, z0], [x1, z0], [x1, z1], [x0, z1]]) {
      const wx = lm.x + lx * c + lz * s;
      const wz = lm.z - lx * s + lz * c;
      if (wx < wMinX) wMinX = wx;
      if (wx > wMaxX) wMaxX = wx;
      if (wz < wMinZ) wMinZ = wz;
      if (wz > wMaxZ) wMaxZ = wz;
    }
    wMinX -= 1.0; wMaxX += 1.0; wMinZ -= 1.0; wMaxZ += 1.0;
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
      if (/ground|road|street|water|terrain/i.test(nm)) return;
      let isGeneric = !!o.userData?.bldg || !!o.userData?.cityWalls || nm === 'dist-bld' || nm === 'dist-bn' || nm === 'city-band' || nm === 'city-l2' || nm === 'city-l1' || nm === 'city-l0';
      if (!isGeneric && isUnderCityRoot(o)) {
        const bb = o.geometry.boundingBox || (o.geometry.computeBoundingBox(), o.geometry.boundingBox);
        if (bb && (bb.max.y - bb.min.y) > 2.2) isGeneric = true;
      }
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
      const rawArr = posAttr.array;
      const fastPos = !posAttr.isInterleavedBufferAttribute && posAttr.itemSize === 3
        && rawArr instanceof Float32Array && e[4] === 0 && e[8] === 0 && e[2] === 0 && e[6] === 0;
      const e0 = e[0], e10 = e[10], e12 = e[12], e14 = e[14];
      const inv3 = 1 / 3;
      const toW = (vi) => {
        const x = posAttr.getX(vi), y = posAttr.getY(vi), z = posAttr.getZ(vi);
        return [e[0] * x + e[4] * y + e[8] * z + e[12], e[2] * x + e[6] * y + e[10] * z + e[14]];
      };
      let posChanged = false;
      let idxChanged = false;
      if (o.userData?.bldg?.start) {
        const nC = clearBuildingsByCentroid(posAttr, o.userData.bldg.start, e, hitLocal, o.userData.bldg.ids, window.__hiddenBldgIds);
        if (nC > 0) { posChanged = true; window.__rebuildKitAC?.(); }
      } else {
        const cnt = idx ? idx.count : posAttr.count;
        for (let t = 0; t + 2 < cnt; t += 3) {
          const i0 = idx ? idx.getX(t) : t;
          const i1 = idx ? idx.getX(t + 1) : t + 1;
          const i2 = idx ? idx.getX(t + 2) : t + 2;
          let cx, cz;
          if (fastPos) {
            const o0 = i0 * 3, o1 = i1 * 3, o2 = i2 * 3;
            cx = (rawArr[o0] + rawArr[o1] + rawArr[o2]) * inv3 * e0 + e12;
            cz = (rawArr[o0 + 2] + rawArr[o1 + 2] + rawArr[o2 + 2]) * inv3 * e10 + e14;
          } else {
            const p0 = toW(i0), p1 = toW(i1), p2 = toW(i2);
            cx = (p0[0] + p1[0] + p2[0]) * inv3;
            cz = (p0[1] + p1[1] + p2[1]) * inv3;
          }
          if (cx < wMinX || cx > wMaxX || cz < wMinZ || cz > wMaxZ) continue;
          if (hitLocal(cx, cz)) {
            if (collapseMeshTriangle(idx, posAttr, t, i0, i1, i2) === 'idx') idxChanged = true;
            else posChanged = true;
          }
        }
      }
      if (idxChanged) idx.needsUpdate = true;
      if (posChanged) posAttr.needsUpdate = true;
      if (idxChanged || posChanged) {
        g.computeBoundingSphere();
      }
    });
  };

  const populateLandmarkForecourtVeg = async (lm, rec) => {
    const lmRenderer = lighting?.renderer || null;
    if (!lmRenderer || !camera) return;
    try {
      const { cityPool7, ballGroup } = await import('./veg2.js');
      const c = Math.cos(lm.rot || 0), s = Math.sin(lm.rot || 0);
      const toW = (lx, lz) => [lm.x + lx * c + lz * s, lm.z - lx * s + lz * c];
      const vg = new THREE.Group();
      vg.name = `lm_forecourt_veg_${lm.spot}`;
      const redPts = [], goldPts = [], boxPts = [];
      const treeSpecs = [];
      if (lm.spot === 'museum') {
        for (const side of [-1, 1]) {
          [[-1.7, 0.0, 'red'], [0.0, 0.25, 'gold'], [1.7, 0.0, 'red']].forEach(([ox, oz, k], i) => {
            const [wx, wz] = toW(side * 18.5 + ox, 39.2 + oz);
            const pt = [wx, rec.y + 0.48, wz, i * 1.3 + side, k === 'gold' ? 1.05 : 0.92];
            if (k === 'gold') goldPts.push(pt);
            else redPts.push(pt);
          });
          const [gx, gz] = toW(side * 26.0, 37.5);
          const [sx, sz] = toW(side * 31.0, 41.0);
          treeSpecs.push([4, [[gx, rec.y + 0.06, gz, side * 1.1, 1.0]], 10.5]);
          treeSpecs.push([6, [[sx, rec.y + 0.06, sz, side * 2.2, 1.0]], 11.5]);
        }
      } else if (lm.spot === 'northstation') {
        for (const side of [-1, 1]) {
          [[-2.1, -0.1, 'red'], [-0.7, 0.25, 'gold'], [0.7, 0.25, 'box'], [2.1, -0.1, 'red']].forEach(([ox, oz, k], i) => {
            const [wx, wz] = toW(side * 15.5 + ox, 36.5 + oz);
            const pt = [wx, rec.y + 0.50, wz, i * 1.4 + side, k === 'gold' ? 1.10 : 0.96];
            if (k === 'gold') goldPts.push(pt);
            else if (k === 'box') boxPts.push(pt);
            else redPts.push(pt);
          });
          const [hx, hz] = toW(side * 24.5, 37.5);
          const [gx, gz] = toW(side * 30.5, 39.5);
          treeSpecs.push([0, [[hx, rec.y + 0.08, hz, side * 0.8, 1.0]], 10.5]);
          treeSpecs.push([4, [[gx, rec.y + 0.08, gz, side * 1.9, 1.0]], 10.0]);
        }
      } else if (lm.spot === 'wanda') {
        for (const side of [-1, 1]) {
          [[-2.0, -0.1, 'red'], [-0.6, 0.25, 'gold'], [0.8, 0.25, 'box'], [2.2, -0.1, 'red']].forEach(([ox, oz, k], i) => {
            const [wx, wz] = toW(side * 22.0 + ox, 47.5 + oz);
            const pt = [wx, rec.y + 1.04, wz, i * 1.3 + side, k === 'gold' ? 1.08 : 0.94];
            if (k === 'gold') goldPts.push(pt);
            else if (k === 'box') boxPts.push(pt);
            else redPts.push(pt);
          });
          const [gx, gz] = toW(side * 29.0, 47.0);
          const [sx, sz] = toW(side * 34.5, 49.5);
          treeSpecs.push([4, [[gx, rec.y + 0.60, gz, side * 1.2, 1.0]], 10.5]);
          treeSpecs.push([6, [[sx, rec.y + 0.60, sz, side * 2.1, 1.0]], 11.2]);
        }
      } else if (lm.spot === 'airport') {
        for (const side of [-1, 1]) {
          [[-2.4, -0.1, 'red'], [-0.8, 0.25, 'gold'], [0.8, 0.25, 'box'], [2.4, -0.1, 'red']].forEach(([ox, oz, k], i) => {
            const [wx, wz] = toW(side * 18.0 + ox, 42.5 + oz);
            const pt = [wx, rec.y + 0.50, wz, i * 1.3 + side, k === 'gold' ? 1.08 : 0.95];
            if (k === 'gold') goldPts.push(pt);
            else if (k === 'box') boxPts.push(pt);
            else redPts.push(pt);
          });
          const [gx, gz] = toW(side * 29.5, 43.5);
          const [sx, sz] = toW(side * 35.5, 46.5);
          treeSpecs.push([4, [[gx, rec.y + 0.06, gz, side * 1.0, 1.0]], 10.0]);
          treeSpecs.push([6, [[sx, rec.y + 0.06, sz, side * 2.1, 1.0]], 10.8]);
        }
      }
      if (redPts.length) vg.add(await ballGroup('hongye_shinan', redPts, camera, { mul: lm.spot === 'museum' ? 1.05 : 1.1 }));
      if (goldPts.length) vg.add(await ballGroup('jinye_nvzhen', goldPts, camera, { mul: lm.spot === 'museum' ? 1.05 : 1.1 }));
      if (boxPts.length) vg.add(await ballGroup('daye_huangyang', boxPts, camera, { mul: 1.1 }));
      for (const [idx, pts, targetH] of treeSpecs) {
        const poolObj = cityPool7(idx, { renderer: lmRenderer, camera, scene, targetH });
        if (poolObj?.pool) {
          const ref = poolObj.pool.cell(`lm-${lm.spot}-${idx}-${Math.round(pts[0][0])}`, pts, poolObj.scaleMul);
          if (ref) vg.add(ref);
        }
      }
      rootGroup.add(vg);
      lighting?.register?.(vg);
      rec.vegGrp = vg;
    } catch (err) {
      console.warn('citylandmarks: forecourt veg skipped', lm.spot, err);
    }
  };

  const loadLandmark = (lm) => {
    const st = state.get(lm.id);
    if (st && (st.loading || st.group)) return;
    const rec = { loading: true, group: null, y: lm.fallbackY, supTick: 0 };
    state.set(lm.id, rec);
    window.__yhPending = (window.__yhPending || 0) + 1;
    loadGLBCached(loader, modelsBase + lm.file, { cache: false, retries: 2 }).then((gltf) => {
      const grp = gltf.scene;
      grp.name = 'lm_' + lm.id;
      const padY = syncLandmarkPad(lm);
      let y = Number.isFinite(padY) ? padY : baseHeight(lm.x, lm.z, lm.fallbackY);
      if (lm.spot === 'nanfeng' && !Number.isFinite(padY)) {
        const samples = [y];
        for (let k = 0; k < 8; k++) {
          const a = (k / 8) * Math.PI * 2;
          samples.push(baseHeight(lm.x + Math.sin(a) * 62.0, lm.z + Math.cos(a) * 62.0, lm.fallbackY));
        }
        for (let k = 0; k < 4; k++) {
          const a = (k / 4) * Math.PI * 2;
          samples.push(baseHeight(lm.x + Math.sin(a) * 82.0, lm.z + Math.cos(a) * 82.0, lm.fallbackY));
        }
        y = Math.max(...samples) + 0.14;
      }
      rec.y = y;
      if (lm.targetHeight) {
        const rawBox = new THREE.Box3().setFromObject(grp);
        const rawH = rawBox.max.y - rawBox.min.y;
        if (rawH > 0.01) {
          const sc = lm.targetHeight / rawH;
          grp.scale.setScalar(sc);
          grp.updateMatrixWorld(true);
        }
      }
      const fitBox = lm.targetHeight ? new THREE.Box3().setFromObject(grp) : null;
      const yOffset = fitBox ? -fitBox.min.y : 0;
      rec.yOffset = yOffset;
      grp.position.set(lm.x, y + yOffset, lm.z);
      grp.rotation.y = lm.rot || 0;
      grp.traverse(o => {
        if (o.isMesh) {
          o.castShadow = true;
          o.receiveShadow = true;
          if (o.material?.map) o.material.map.anisotropy = 8;
          if (lm.spot === 'northstation' && /StationSignTex/i.test(o.material?.name || '')) {
            o.position.y += 0.58;
            o.userData.__signLifted = true;
          }
          if (lm.spot === 'station' && /^PlazaGranite$/i.test(o.material?.name || '') && MAP_FIX) {
            o.material = createUnifiedPadMaterial('granite', { color: 0xc2bdb4, roughness: 0.86, wetKind: 'paving' });
          }
          if (o.material && !/glass|metal|gold|sign|rail|alu|copper|bronze|wood/i.test(o.material.name || '')
            && /plaza|apron|pave|step|ground|floor|terrace/i.test((o.name || '') + ' ' + (o.material.name || ''))) {
            o.material.userData.wetKind = 'paving';
          }
        }
      });
      if (lm.spot === 'station') {
        const steps = new THREE.Group();
        steps.name = 'station_front_steps';
        const stepMat = MAP_FIX
          ? createUnifiedPadMaterial('granite', { color: 0xc8c3ba, roughness: 0.86, wetKind: 'paving' })
          : new THREE.MeshStandardMaterial({ color: 0xc8c3ba, roughness: 0.86 });
        const curbMat = MAP_FIX
          ? createUnifiedPadMaterial('granite', { color: 0xb6b0a6, roughness: 0.9, wetKind: 'paving' })
          : new THREE.MeshStandardMaterial({ color: 0xb6b0a6, roughness: 0.9 });
        const nSteps = 5;
        const stepDepth = 3.6 / nSteps;
        const stepWidth = 32;
        const skirtBottom = -0.50;
        for (let i = 0; i < nSteps; i++) {
          const topY = ((nSteps - i) / nSteps) * 0.62;
          const h = topY - skirtBottom;
          const m = new THREE.Mesh(new THREE.BoxGeometry(stepWidth, h, stepDepth + 0.04), stepMat);
          m.position.set(0, skirtBottom + h * 0.5, 37.0 + (i + 0.5) * stepDepth);
          m.castShadow = true;
          m.receiveShadow = true;
          steps.add(m);
        }
        for (const sx of [-16.25, 16.25]) {
          const h = 0.66 - skirtBottom;
          const curb = new THREE.Mesh(new THREE.BoxGeometry(0.5, h, 3.8), curbMat);
          curb.position.set(sx, skirtBottom + h * 0.5, 38.8);
          curb.castShadow = true;
          curb.receiveShadow = true;
          steps.add(curb);
        }
        grp.add(steps);
      }
      if (lm.spot === 'nanfeng') {
        const apron = new THREE.Group();
        apron.name = 'nanfeng_ceremonial_plaza';
        const innerMat = MAP_FIX
          ? createUnifiedPadMaterial('granite', { color: 0xa8a39a, roughness: 0.88, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 })
          : new THREE.MeshStandardMaterial({ color: 0xa8a39a, roughness: 0.88, metalness: 0.02, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 });
        innerMat.userData.wetKind = 'paving';
        const borderMat = MAP_FIX
          ? createUnifiedPadMaterial('granite', { color: 0x676560, roughness: 0.86, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 })
          : new THREE.MeshStandardMaterial({ color: 0x676560, roughness: 0.86, metalness: 0.04, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 });
        borderMat.userData.wetKind = 'paving';
        const postMat = new THREE.MeshStandardMaterial({ color: 0x2c3036, roughness: 0.45, metalness: 0.65 });
        const woodMat = new THREE.MeshStandardMaterial({ color: 0x7c5436, roughness: 0.72 });
        const lanternMat = new THREE.MeshStandardMaterial({ name: 'NanfengBollardGlass', color: 0xffe8c2, roughness: 0.25, metalness: 0.0 });
        lanternMat.userData.nightMaxI = 1.45;
        if (padY === null || !Number.isFinite(padY)) {
          // Sample 12 perimeter points along the 124m plaza + 4 walk ends to lift above western grass hillock
          const extra = [];
          for (let k = 0; k < 8; k++) {
            const a = (k / 8) * Math.PI * 2;
            extra.push(baseHeight(lm.x + Math.sin(a) * 62.0, lm.z + Math.cos(a) * 62.0, lm.fallbackY));
          }
          for (let k = 0; k < 4; k++) {
            const a = (k / 4) * Math.PI * 2;
            extra.push(baseHeight(lm.x + Math.sin(a) * 82.0, lm.z + Math.cos(a) * 82.0, lm.fallbackY));
          }
          const peak = Math.max(y, ...extra);
          if (peak > y) { y = peak + 0.14; rec.y = y; grp.position.y = y + (rec.yOffset || 0); }
        }
        const topY = 0.14;
        const skirtBottom = -1.35;
        const hAll = topY - skirtBottom;
        // Grand 124 m circular ceremonial plaza matching real OSM circular ring (way 295324745)
        const outerDisk = new THREE.Mesh(new THREE.CylinderGeometry(62.0, 62.6, hAll, 64), borderMat);
        outerDisk.position.y = skirtBottom + hAll * 0.5;
        outerDisk.receiveShadow = true;
        apron.add(outerDisk);
        const mainField = new THREE.Mesh(new THREE.CylinderGeometry(58.2, 58.2, 0.04, 64), innerMat);
        mainField.position.y = topY + 0.004 - 0.02;
        mainField.receiveShadow = true;
        apron.add(mainField);
        const accentRing = new THREE.Mesh(new THREE.RingGeometry(39.0, 41.2, 64), borderMat);
        accentRing.rotation.x = -Math.PI * 0.5;
        accentRing.position.y = topY + 0.012;
        accentRing.receiveShadow = true;
        apron.add(accentRing);
        const innerRing = new THREE.Mesh(new THREE.RingGeometry(26.2, 28.0, 48), borderMat);
        innerRing.rotation.x = -Math.PI * 0.5;
        innerRing.position.y = topY + 0.012;
        innerRing.receiveShadow = true;
        apron.add(innerRing);
        // 4 broad cardinal axial granite approach walks (r=62..86m, width 10m)
        for (let k = 0; k < 4; k++) {
          const ang = k * Math.PI * 0.5;
          const walkMesh = new THREE.Mesh(new THREE.BoxGeometry(10.0, hAll - 0.02, 24.0), innerMat);
          walkMesh.position.set(Math.sin(ang) * 73.5, skirtBottom + (hAll - 0.02) * 0.5, Math.cos(ang) * 73.5);
          walkMesh.rotation.y = ang;
          walkMesh.receiveShadow = true;
          apron.add(walkMesh);
        }
        // 同心喷泉水景环（r = 10.5..15.6 m，避让主雕塑 r <= 10.4 m 台阶，无动态光源）
        const fountainRing = new THREE.Group();
        fountainRing.name = 'nanfeng_fountain_ring';
        const curbOuter = new THREE.Mesh(
          new THREE.RingGeometry(15.5, 16.3, 64),
          borderMat
        );
        curbOuter.rotation.x = -Math.PI * 0.5;
        curbOuter.position.y = topY + 0.42;
        curbOuter.receiveShadow = true;
        const curbWall = new THREE.Mesh(
          new THREE.CylinderGeometry(16.3, 16.45, 0.48, 64, 1, true),
          borderMat
        );
        curbWall.position.y = topY + 0.18;
        curbWall.castShadow = true; curbWall.receiveShadow = true;
        const curbInner = new THREE.Mesh(
          new THREE.CylinderGeometry(15.5, 15.5, 0.42, 64, 1, true),
          borderMat
        );
        curbInner.material = borderMat;
        curbInner.position.y = topY + 0.21;
        const waterMat = new THREE.MeshStandardMaterial({ color: 0x1e607a, roughness: 0.12, metalness: 0.22 });
        waterMat.userData.wetKind = 'paving';
        const waterRing = new THREE.Mesh(
          new THREE.RingGeometry(10.55, 15.55, 64),
          waterMat
        );
        waterRing.rotation.x = -Math.PI * 0.5;
        waterRing.position.y = topY + 0.30;
        waterRing.receiveShadow = true;
        const fntGlowMat = new THREE.MeshStandardMaterial({
          name: 'NanfengFountainGlow',
          color: 0xbde8ff,
          emissive: 0x7fd4ff,
          emissiveIntensity: 0.06,
          roughness: 0.25,
        });
        fntGlowMat.userData.nightMaxI = 1.6;
        const glowRing = new THREE.Mesh(
          new THREE.RingGeometry(11.1, 11.45, 64),
          fntGlowMat
        );
        glowRing.rotation.x = -Math.PI * 0.5;
        glowRing.position.y = topY + 0.315;
        const nzG = [], jetG = [];
        for (let k = 0; k < 24; k++) {
          const a = (k / 24) * Math.PI * 2;
          const nx = Math.sin(a) * 14.3, nz = Math.cos(a) * 14.3;
          const ng = new THREE.CylinderGeometry(0.08, 0.12, 0.24, 6);
          ng.translate(nx, topY + 0.36, nz);
          nzG.push(ng.index ? ng.toNonIndexed() : ng);
          const jh = k % 2 === 0 ? 2.8 : 1.9;
          const jg = new THREE.CylinderGeometry(0.04, 0.16, jh, 6, 1, true);
          jg.rotateX(Math.sin(a) * 0.22);
          jg.rotateZ(-Math.cos(a) * 0.22);
          jg.translate(Math.sin(a) * 14.0, topY + 0.45 + jh * 0.48, Math.cos(a) * 14.0);
          jetG.push(jg.index ? jg.toNonIndexed() : jg);
        }
        const bronzeMat = new THREE.MeshStandardMaterial({ color: 0x5c4a32, roughness: 0.42, metalness: 0.72 });
        const jetMat = new THREE.MeshStandardMaterial({ color: 0xe6f4ff, transparent: true, opacity: 0.52, roughness: 0.2, depthWrite: false, side: THREE.DoubleSide });
        jetMat.userData.nightMaxI = 0.55;
        fountainRing.add(
          curbOuter, curbWall, curbInner, waterRing, glowRing,
          new THREE.Mesh(mergeGeometries(nzG), bronzeMat),
          new THREE.Mesh(mergeGeometries(jetG), jetMat),
        );
        nzG.forEach((g) => g.dispose()); jetG.forEach((g) => g.dispose());
        apron.add(fountainRing);

        // 8 组弧段花岗岩花坛与 12 张广场木面长椅（严格避开四向中轴 |sin|<0.20 || |cos|<0.20）
        const fbCurb = [], fbSoil = [], fbRed = [], fbGold = [], bnCurb = [], bnWood = [];
        const addOB = (arr, w, h, d, x, y0, z, ry) => {
          const g = new THREE.BoxGeometry(w, h, d);
          g.rotateY(ry);
          g.translate(x, y0, z);
          arr.push(g.index ? g.toNonIndexed() : g);
        };
        for (const [rad, cnt] of [[29.5, 4], [45.0, 4]]) {
          for (let k = 0; k < cnt; k++) {
            const ang = k * Math.PI * 0.5 + Math.PI * 0.25;
            const fx = Math.sin(ang) * rad, fz = Math.cos(ang) * rad;
            addOB(fbCurb, 7.6, 0.46, 2.8, fx, topY + 0.16, fz, ang);
            addOB(fbSoil, 6.8, 0.34, 2.1, fx, topY + 0.30, fz, ang);
            for (let j = -2; j <= 2; j++) {
              const sg = new THREE.SphereGeometry(0.55 + (Math.abs(j) % 2) * 0.12, 7, 5);
              sg.scale(1.15, 0.65, 1.0);
              sg.translate(fx + Math.cos(ang) * (j * 1.25), topY + 0.58, fz - Math.sin(ang) * (j * 1.25));
              ((j + k) % 2 === 0 ? fbRed : fbGold).push(sg.index ? sg.toNonIndexed() : sg);
            }
          }
        }
        for (let k = 0; k < 12; k++) {
          const ang = (k / 12) * Math.PI * 2 + Math.PI / 12;
          if (Math.min(Math.abs(Math.sin(ang)), Math.abs(Math.cos(ang))) < 0.20) continue;
          const bx = Math.sin(ang) * 35.5, bz = Math.cos(ang) * 35.5;
          addOB(bnCurb, 4.2, 0.42, 0.9, bx, topY + 0.16, bz, ang);
          addOB(bnWood, 4.0, 0.08, 0.82, bx, topY + 0.41, bz, ang);
        }
        apron.add(
          new THREE.Mesh(mergeGeometries(fbCurb), borderMat),
          new THREE.Mesh(mergeGeometries(fbSoil), new THREE.MeshStandardMaterial({ color: 0x3b582d, roughness: 0.94 })),
          new THREE.Mesh(mergeGeometries(fbRed), new THREE.MeshStandardMaterial({ color: 0xb93c46, roughness: 0.85 })),
          new THREE.Mesh(mergeGeometries(fbGold), new THREE.MeshStandardMaterial({ color: 0xd49a34, roughness: 0.85 })),
          new THREE.Mesh(mergeGeometries(bnCurb), borderMat),
          new THREE.Mesh(mergeGeometries(bnWood), woodMat),
        );
        [fbCurb, fbSoil, fbRed, fbGold, bnCurb, bnWood].forEach((a) => a.forEach((g) => g.dispose()));

        // 8 盏古典多球广场高灯（h = 9.2 m，r = 49.5 m，配 addLampPool 零动态光源）
        const tallLamps = new THREE.Group();
        tallLamps.name = 'nanfeng_tall_lamps';
        const tallPoleG = [], tallGlobeG = [];
        const tallGlassMat = new THREE.MeshStandardMaterial({
          name: 'NanfengTallLampGlass',
          color: 0xfff0cc,
          emissive: 0xffcf7a,
          emissiveIntensity: 0.06,
          roughness: 0.25,
        });
        tallGlassMat.userData.nightMaxI = 2.1;
        const cR = Math.cos(lm.rot || 0), sR = Math.sin(lm.rot || 0);
        for (let k = 0; k < 8; k++) {
          const a = (k / 8) * Math.PI * 2 + Math.PI / 8;
          const lx = Math.sin(a) * 49.5, lz = Math.cos(a) * 49.5;
          addOB(tallPoleG, 0.95, 0.65, 0.95, lx, topY + 0.25, lz, a);
          const col = new THREE.CylinderGeometry(0.11, 0.22, 8.6, 8);
          col.translate(lx, topY + 4.5, lz);
          tallPoleG.push(col.index ? col.toNonIndexed() : col);
          for (let j = 0; j < 4; j++) {
            const ba = a + j * Math.PI * 0.5;
            const gx = lx + Math.sin(ba) * 0.85, gz = lz + Math.cos(ba) * 0.85;
            addOB(tallPoleG, 0.08, 0.08, 0.9, lx + Math.sin(ba) * 0.42, topY + 8.35, lz + Math.cos(ba) * 0.42, ba);
            const gg = new THREE.SphereGeometry(0.26, 8, 6);
            gg.translate(gx, topY + 8.62, gz);
            tallGlobeG.push(gg.index ? gg.toNonIndexed() : gg);
          }
          const wx = lm.x + lx * cR + lz * sR;
          const wz = lm.z - lx * sR + lz * cR;
          addLampPool(wx, y + topY, wz, 0, { reach: 0, h: 11.5, k: 1.85, warm: true });
        }
        for (const [lx, lz] of [[-10.5, 39.0], [10.5, 39.0]]) {
          addLampPool(lm.x + lx * cR + lz * sR, y + topY, lm.z - lx * sR + lz * cR, 0, { reach: 0, h: 6.5, k: 0.95, warm: true });
        }
        tallLamps.add(
          new THREE.Mesh(mergeGeometries(tallPoleG), postMat),
          new THREE.Mesh(mergeGeometries(tallGlobeG), tallGlassMat),
        );
        tallPoleG.forEach((g) => g.dispose()); tallGlobeG.forEach((g) => g.dispose());
        apron.add(tallLamps);

        // 南入口「南风广场」绛红花岗岩景石碑（local x=+11.5, z=+63.5，双面高清金字 + 夜间微亮）
        const steleGrp = new THREE.Group();
        steleGrp.name = 'nanfeng_stele';
        const redGraniteMat = new THREE.MeshStandardMaterial({ color: 0x6e2c2a, roughness: 0.36, metalness: 0.14 });
        const plinth1 = new THREE.Mesh(new THREE.BoxGeometry(6.4, 0.48, 2.0), borderMat);
        plinth1.position.y = 0.09;
        const plinth2 = new THREE.Mesh(new THREE.BoxGeometry(5.8, 0.32, 1.45), innerMat);
        plinth2.position.y = 0.49;
        const monolith = new THREE.Mesh(new THREE.BoxGeometry(5.4, 2.8, 0.85), redGraniteMat);
        monolith.position.y = 2.02;
        monolith.castShadow = true; monolith.receiveShadow = true;
        steleGrp.add(plinth1, plinth2, monolith);
        if (typeof document !== 'undefined') {
          const sc = document.createElement('canvas');
          sc.width = 768; sc.height = 384;
          const sg = sc.getContext('2d');
          sg.fillStyle = '#5e2321'; sg.fillRect(0, 0, 768, 384);
          sg.strokeStyle = '#d9b563'; sg.lineWidth = 8; sg.strokeRect(20, 20, 728, 344);
          sg.fillStyle = '#f5d787'; sg.font = 'bold 124px "Microsoft YaHei", "SimHei", serif';
          sg.textAlign = 'center'; sg.textBaseline = 'middle';
          sg.fillText('南风广场', 384, 155);
          sg.fillStyle = '#ead092'; sg.font = '38px "Microsoft YaHei", "SimHei", sans-serif';
          sg.fillText('凤鸣河东 · 运城客厅', 384, 265);
          const sTex = new THREE.CanvasTexture(sc);
          sTex.colorSpace = THREE.SRGBColorSpace;
          const sMat = new THREE.MeshStandardMaterial({ map: sTex, emissiveMap: sTex, emissive: 0xffffff, emissiveIntensity: 0.06, roughness: 0.35 });
          sMat.userData.nightMaxI = 0.9;
          const fPlane = new THREE.Mesh(new THREE.PlaneGeometry(5.1, 2.55), sMat);
          fPlane.position.set(0, 2.02, 0.44);
          const bPlane = new THREE.Mesh(new THREE.PlaneGeometry(5.1, 2.55), sMat);
          bPlane.rotation.y = Math.PI;
          bPlane.position.set(0, 2.02, -0.44);
          steleGrp.add(fPlane, bPlane);
        }
        steleGrp.position.set(11.5, topY, 63.5);
        steleGrp.rotation.y = -0.22;
        apron.add(steleGrp);

        // 北轴线 5 根礼仪旗杆（local z=-54，破开北侧横墙单调轮廓）
        const fpPoleG = [], fpFlagG = [];
        for (let i = -2; i <= 2; i++) {
          const fx = i === 0 ? 0 : i * 6.5 + (i < 0 ? -5.5 : 5.5);
          const fh = i === 0 ? 14.0 : 12.2;
          addOB(fpPoleG, 0.72, 0.55, 0.72, fx, topY + 0.16, -54, 0);
          const pg = new THREE.CylinderGeometry(0.06, 0.11, fh, 8);
          pg.translate(fx, topY + fh * 0.5 + 0.15, -54);
          fpPoleG.push(pg.index ? pg.toNonIndexed() : pg);
          addOB(fpFlagG, 2.4, 1.55, 0.05, fx + 1.25, topY + fh - 0.85, -54, 0);
        }
        apron.add(
          new THREE.Mesh(mergeGeometries(fpPoleG), new THREE.MeshStandardMaterial({ color: 0xc9cdd1, roughness: 0.28, metalness: 0.85 })),
          new THREE.Mesh(mergeGeometries(fpFlagG), new THREE.MeshStandardMaterial({ color: 0xc4251c, roughness: 0.72, side: THREE.DoubleSide })),
        );
        fpPoleG.forEach((g) => g.dispose()); fpFlagG.forEach((g) => g.dispose());

        // 16 perimeter night bollards at r=56.5m (warm lightpools, 0 dynamic lights)
        const postGeo = new THREE.CylinderGeometry(0.12, 0.15, 1.25, 8);
        const headGeo = new THREE.CylinderGeometry(0.11, 0.11, 0.28, 8);
        for (let k = 0; k < 16; k++) {
          const a = (k / 16) * Math.PI * 2 + Math.PI / 16;
          const lx = Math.sin(a) * 56.5;
          const lz = Math.cos(a) * 56.5;
          const post = new THREE.Mesh(postGeo, postMat);
          post.position.set(lx, topY + 0.625, lz);
          post.castShadow = true;
          post.receiveShadow = true;
          const head = new THREE.Mesh(headGeo, lanternMat);
          head.position.set(lx, topY + 1.38, lz);
          apron.add(post, head);
          const wx = lm.x + lx * cR + lz * sR;
          const wz = lm.z - lx * sR + lz * cR;
          addLampPool(wx, y + topY, wz, 0, { reach: 0, h: 6.2, k: 1.45, warm: true });
        }
        if (MAP_FIX) {
          const nfPts = [];
          for (let k = 0; k < 16; k++) {
            const ang = (k / 16) * Math.PI * 2 + Math.PI / 16;
            if (Math.min(Math.abs(Math.sin(ang)), Math.abs(Math.cos(ang))) < 0.20) continue;
            nfPts.push([Math.sin(ang) * 71.0, 0.0, Math.cos(ang) * 71.0, 0.96 + (k % 3) * 0.1]);
          }
          const nfTrees = createClusteredTreeGroup(nfPts, { name: 'nanfeng_plaza_trees', seed: 8741, noAO: false, receiveShadow: true });
          if (nfTrees) apron.add(nfTrees);
        }
        grp.add(apron);
      }
      if (lm.spot === 'wanda' && PLAZA_GREEN_ON) {
        const furn = new THREE.Group();
        furn.name = 'wanda_plaza_furn';
        const baseY = 0.60;
        const curbMat = new THREE.MeshStandardMaterial({ color: 0xb9b3a9, roughness: 0.88 });
        const trimMat = new THREE.MeshStandardMaterial({ color: 0x8c734b, roughness: 0.42, metalness: 0.55 });
        const soilMat = new THREE.MeshStandardMaterial({ color: 0x4b4034, roughness: 0.96 });
        const ironMat = new THREE.MeshStandardMaterial({ color: 0x2b3036, roughness: 0.48, metalness: 0.6 });
        const woodMat = new THREE.MeshStandardMaterial({ color: 0x7c5436, roughness: 0.72 });
        const curbGeo = new THREE.BoxGeometry(6.6, 0.46, 2.6);
        const trimGeo = new THREE.BoxGeometry(6.68, 0.05, 2.68);
        const soilGeo = new THREE.BoxGeometry(6.1, 0.08, 2.1);
        for (const side of [-1, 1]) {
          const lx = side * 22.0, lz = 47.5;
          const curb = new THREE.Mesh(curbGeo, curbMat);
          curb.position.set(lx, baseY + 0.23, lz);
          curb.castShadow = true; curb.receiveShadow = true;
          const trim = new THREE.Mesh(trimGeo, trimMat);
          trim.position.set(lx, baseY + 0.46, lz);
          trim.receiveShadow = true;
          const soil = new THREE.Mesh(soilGeo, soilMat);
          soil.position.set(lx, baseY + 0.42, lz);
          soil.receiveShadow = true;
          furn.add(curb, trim, soil);
          const bg = new THREE.Group();
          bg.position.set(lx, baseY, 50.8);
          for (const bx of [-0.95, 0.95]) {
            const leg = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.44, 0.52), ironMat);
            leg.position.set(bx, 0.22, 0);
            leg.castShadow = true; leg.receiveShadow = true;
            bg.add(leg);
          }
          for (const sz of [-0.14, 0.0, 0.14]) {
            const sl = new THREE.Mesh(new THREE.BoxGeometry(2.3, 0.06, 0.13), woodMat);
            sl.position.set(0, 0.46, sz);
            sl.castShadow = true; sl.receiveShadow = true;
            bg.add(sl);
          }
          furn.add(bg);
        }
        grp.add(furn);
        // 6 warm foreground ground light pools flanking Wanda's granite plaza approach (0 dynamic lights)
        const cRW = Math.cos(lm.rot || 0), sRW = Math.sin(lm.rot || 0);
        for (const [lx, lz] of [[-22.0, 44.0], [0, 44.0], [22.0, 44.0], [-18.0, 54.0], [0, 54.0], [18.0, 54.0]]) {
          addLampPool(lm.x + lx * cRW + lz * sRW, y + baseY, lm.z - lx * sRW + lz * cRW, lm.rot || 0, {
            reach: 0,
            h: 10.5,
            k: 1.75,
            warm: true,
          });
        }
      }
      if (lm.spot === 'wanda' && LM_FIX_ON) {
        const gate1 = grp.getObjectByName('Gate1Sign');
        if (gate1) {
          gate1.position.y = 8.80;
          gate1.position.z = 37.42;
          const cabMat = new THREE.MeshStandardMaterial({ color: 0x1e2228, roughness: 0.55, metalness: 0.35 });
          const cab = new THREE.Mesh(new THREE.BoxGeometry(11.46, 2.04, 0.24), cabMat);
          cab.name = 'Gate1SignCabinet';
          cab.position.set(0, 8.80, 37.29);
          cab.castShadow = true;
          cab.receiveShadow = true;
          grp.add(cab);
        }
        // Soften flat cream-white ground-floor retail interior panels into mullioned warm storefronts
        let wandaShopTex = null;
        if (typeof document !== 'undefined') {
          const cv = document.createElement('canvas');
          cv.width = 256;
          cv.height = 128;
          const ctx = cv.getContext('2d');
          ctx.fillStyle = '#1b222a';
          ctx.fillRect(0, 0, 256, 128);
          const cols = 4;
          const pw = 256 / cols;
          for (let i = 0; i < cols; i++) {
            const x0 = i * pw;
            const tone = i % 2 === 0 ? 0.82 : 0.62;
            const g = ctx.createLinearGradient(0, 8, 0, 120);
            g.addColorStop(0, `rgba(115, 92, 62, ${0.42 * tone})`);
            g.addColorStop(0.28, `rgba(244, 198, 128, ${0.84 * tone})`);
            g.addColorStop(0.72, `rgba(204, 152, 86, ${0.60 * tone})`);
            g.addColorStop(1, `rgba(74, 56, 38, ${0.42 * tone})`);
            ctx.fillStyle = g;
            ctx.fillRect(x0 + 4, 8, pw - 8, 112);
            ctx.fillStyle = 'rgba(28, 28, 32, 0.28)';
            ctx.fillRect(x0 + pw * 0.26, 26, pw * 0.14, 92);
            ctx.fillStyle = 'rgba(255, 236, 196, 0.20)';
            ctx.fillRect(x0 + pw * 0.56, 20, pw * 0.20, 20);
          }
          ctx.fillStyle = '#1e242c';
          ctx.fillRect(0, 0, 256, 8);
          ctx.fillRect(0, 118, 256, 10);
          ctx.fillRect(0, 38, 256, 5);
          for (let i = 0; i <= cols; i++) ctx.fillRect(Math.round(i * pw) - 3, 0, 6, 128);
          wandaShopTex = new THREE.CanvasTexture(cv);
          wandaShopTex.colorSpace = THREE.SRGBColorSpace;
          wandaShopTex.anisotropy = 4;
        }
        grp.traverse((o) => {
          if (!o.isMesh || !o.material) return;
          const list = Array.isArray(o.material) ? o.material : [o.material];
          for (const m of list) {
            if (m && m.name === 'ShopInteriorWarm') {
              m.color.setHex(0xffffff);
              if (wandaShopTex) {
                m.map = wandaShopTex;
                m.emissiveMap = wandaShopTex;
                m.map.wrapS = m.map.wrapT = THREE.RepeatWrapping;
              }
              m.emissive.setHex(0xffd088);
              m.emissiveIntensity = 0.34;
              m.roughness = 0.35;
              m.needsUpdate = true;
            }
          }
        });
      }
      if (lm.spot === 'station' && PLAZA_GREEN_ON) {
        const furn = new THREE.Group();
        furn.name = 'station_plaza_furn';
        const baseY = 0.62;
        const curbMat = new THREE.MeshStandardMaterial({ color: 0xb9b3a9, roughness: 0.88 });
        const soilMat = new THREE.MeshStandardMaterial({ color: 0x4b4034, roughness: 0.96 });
        const ironMat = new THREE.MeshStandardMaterial({ color: 0x2b3036, roughness: 0.48, metalness: 0.6 });
        const woodMat = new THREE.MeshStandardMaterial({ color: 0x7c5436, roughness: 0.72 });
        const curbGeo = new THREE.BoxGeometry(4.8, 0.42, 2.3);
        const soilGeo = new THREE.BoxGeometry(4.3, 0.08, 1.8);
        for (const side of [-1, 1]) {
          const lx = side * 11.5, lz = 31.5;
          const curb = new THREE.Mesh(curbGeo, curbMat);
          curb.position.set(lx, baseY + 0.21, lz);
          curb.castShadow = true;
          curb.receiveShadow = true;
          const soil = new THREE.Mesh(soilGeo, soilMat);
          soil.position.set(lx, baseY + 0.38, lz);
          soil.receiveShadow = true;
          furn.add(curb, soil);
        }
        const legGeo = new THREE.BoxGeometry(0.10, 0.44, 0.50);
        const backPostGeo = new THREE.BoxGeometry(0.08, 0.44, 0.08);
        const seatSlatGeo = new THREE.BoxGeometry(2.1, 0.05, 0.13);
        const backSlatGeo = new THREE.BoxGeometry(2.1, 0.12, 0.05);
        for (const [bx, bz] of [[-9.5, 34.4], [-13.5, 34.4], [9.5, 34.4], [13.5, 34.4]]) {
          const bg = new THREE.Group();
          bg.position.set(bx, baseY, bz);
          for (const lx of [-0.90, 0.90]) {
            const leg = new THREE.Mesh(legGeo, ironMat);
            leg.position.set(lx, 0.22, 0);
            leg.castShadow = true;
            leg.receiveShadow = true;
            const bp = new THREE.Mesh(backPostGeo, ironMat);
            bp.position.set(lx, 0.64, -0.20);
            bp.rotation.x = -0.14;
            bp.castShadow = true;
            bg.add(leg, bp);
          }
          for (const sz of [-0.14, 0.0, 0.14]) {
            const sl = new THREE.Mesh(seatSlatGeo, woodMat);
            sl.position.set(0, 0.45, sz);
            sl.castShadow = true;
            sl.receiveShadow = true;
            bg.add(sl);
          }
          for (const [by, bzOff] of [[0.66, -0.22], [0.82, -0.24]]) {
            const bs = new THREE.Mesh(backSlatGeo, woodMat);
            bs.position.set(0, by, bzOff);
            bs.rotation.x = -0.14;
            bs.castShadow = true;
            bs.receiveShadow = true;
            bg.add(bs);
          }
          furn.add(bg);
        }
        const flagSteelMat = new THREE.MeshStandardMaterial({ color: 0xbac0c6, roughness: 0.30, metalness: 0.85 });
        const flagBannerMat = new THREE.MeshStandardMaterial({ color: 0xa62018, roughness: 0.72, side: THREE.DoubleSide });
        const stnBollardGlass = new THREE.MeshStandardMaterial({ name: 'StationBollardGlass', color: 0xffe8c2, roughness: 0.25, metalness: 0.0 });
        stnBollardGlass.userData.nightMaxI = 1.45;
        const cRS = Math.cos(lm.rot || 0), sRS = Math.sin(lm.rot || 0);
        for (const side of [-1, 1]) {
          const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.10, 10.8, 10), flagSteelMat);
          pole.position.set(side * 18.0, baseY + 5.4, 30.8);
          pole.castShadow = true;
          const banner = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 1.0), flagBannerMat);
          banner.position.set(side * 18.0 + 0.82, baseY + 9.9, 30.8);
          const pBase = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.38, 0.34, 10), curbMat);
          pBase.position.set(side * 18.0, baseY + 0.17, 30.8);
          furn.add(pole, banner, pBase);
        }
        for (const [bx, bz] of [[-7.2, 34.8], [-15.8, 34.8], [7.2, 34.8], [15.8, 34.8]]) {
          const post = new THREE.Mesh(new THREE.CylinderGeometry(0.10, 0.12, 1.15, 8), ironMat);
          post.position.set(bx, baseY + 0.575, bz);
          post.castShadow = true;
          const head = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.095, 0.26, 8), stnBollardGlass);
          head.position.set(bx, baseY + 1.25, bz);
          furn.add(post, head);
          addLampPool(lm.x + bx * cRS + bz * sRS, y + baseY, lm.z - bx * sRS + bz * cRS, 0, { reach: 0, h: 4.8, k: 1.45, warm: true });
        }
        grp.add(furn);
      }
      if (lm.spot === 'museum' && PLAZA_GREEN_ON) {
        const furn = new THREE.Group();
        furn.name = 'museum_plaza_furn';
        const baseY = 0.04;
        const curbMat = new THREE.MeshStandardMaterial({ color: 0xb9b3a9, roughness: 0.88 });
        const trimMat = new THREE.MeshStandardMaterial({ color: 0x8c734b, roughness: 0.42, metalness: 0.55 });
        const soilMat = new THREE.MeshStandardMaterial({ color: 0x4b4034, roughness: 0.96 });
        const ironMat = new THREE.MeshStandardMaterial({ color: 0x2b3036, roughness: 0.48, metalness: 0.6 });
        const woodMat = new THREE.MeshStandardMaterial({ color: 0x7c5436, roughness: 0.72 });
        const curbGeo = new THREE.BoxGeometry(5.4, 0.46, 2.5);
        const trimGeo = new THREE.BoxGeometry(5.48, 0.05, 2.58);
        const soilGeo = new THREE.BoxGeometry(4.9, 0.08, 2.0);
        for (const side of [-1, 1]) {
          const lx = side * 18.5, lz = 39.2;
          const curb = new THREE.Mesh(curbGeo, curbMat);
          curb.position.set(lx, baseY + 0.23, lz);
          curb.castShadow = true; curb.receiveShadow = true;
          const trim = new THREE.Mesh(trimGeo, trimMat);
          trim.position.set(lx, baseY + 0.46, lz);
          trim.receiveShadow = true;
          const soil = new THREE.Mesh(soilGeo, soilMat);
          soil.position.set(lx, baseY + 0.42, lz);
          soil.receiveShadow = true;
          furn.add(curb, trim, soil);
          // Stone-and-timber plaza bench facing south (+Z)
          const bg = new THREE.Group();
          bg.position.set(lx, baseY, 42.2);
          for (const bx of [-0.95, 0.95]) {
            const leg = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.44, 0.52), ironMat);
            leg.position.set(bx, 0.22, 0);
            leg.castShadow = true; leg.receiveShadow = true;
            bg.add(leg);
          }
          for (const sz of [-0.14, 0.0, 0.14]) {
            const sl = new THREE.Mesh(new THREE.BoxGeometry(2.3, 0.06, 0.13), woodMat);
            sl.position.set(0, 0.46, sz);
            sl.castShadow = true; sl.receiveShadow = true;
            bg.add(sl);
          }
          furn.add(bg);
        }
        grp.add(furn);
      }
      if (lm.spot === 'northstation' && PLAZA_GREEN_ON) {
        const furn = new THREE.Group();
        furn.name = 'northstation_plaza_furn';
        const baseY = 0.08;
        const curbMat = new THREE.MeshStandardMaterial({ color: 0xb9b3a9, roughness: 0.88 });
        const soilMat = new THREE.MeshStandardMaterial({ color: 0x4b4034, roughness: 0.96 });
        const ironMat = new THREE.MeshStandardMaterial({ color: 0x2b3036, roughness: 0.48, metalness: 0.6 });
        const woodMat = new THREE.MeshStandardMaterial({ color: 0x7c5436, roughness: 0.72 });
        const curbGeo = new THREE.BoxGeometry(6.4, 0.44, 2.8);
        const soilGeo = new THREE.BoxGeometry(5.8, 0.08, 2.2);
        for (const side of [-1, 1]) {
          const lx = side * 15.5, lz = 36.5;
          const curb = new THREE.Mesh(curbGeo, curbMat);
          curb.position.set(lx, baseY + 0.22, lz);
          curb.castShadow = true; curb.receiveShadow = true;
          const soil = new THREE.Mesh(soilGeo, soilMat);
          soil.position.set(lx, baseY + 0.40, lz);
          soil.receiveShadow = true;
          furn.add(curb, soil);
        }
        const legGeo = new THREE.BoxGeometry(0.10, 0.44, 0.50);
        const backPostGeo = new THREE.BoxGeometry(0.08, 0.44, 0.08);
        const seatSlatGeo = new THREE.BoxGeometry(2.1, 0.05, 0.13);
        const backSlatGeo = new THREE.BoxGeometry(2.1, 0.12, 0.05);
        for (const [bx, bz] of [[-13.2, 39.6], [-17.8, 39.6], [13.2, 39.6], [17.8, 39.6]]) {
          const bg = new THREE.Group();
          bg.position.set(bx, baseY, bz);
          for (const lx of [-0.90, 0.90]) {
            const leg = new THREE.Mesh(legGeo, ironMat);
            leg.position.set(lx, 0.22, 0);
            leg.castShadow = true; leg.receiveShadow = true;
            const bp = new THREE.Mesh(backPostGeo, ironMat);
            bp.position.set(lx, 0.64, -0.20);
            bp.rotation.x = -0.14;
            bp.castShadow = true;
            bg.add(leg, bp);
          }
          for (const sz of [-0.14, 0.0, 0.14]) {
            const sl = new THREE.Mesh(seatSlatGeo, woodMat);
            sl.position.set(0, 0.45, sz);
            sl.castShadow = true; sl.receiveShadow = true;
            bg.add(sl);
          }
          for (const [by, bzOff] of [[0.66, -0.22], [0.82, -0.24]]) {
            const bs = new THREE.Mesh(backSlatGeo, woodMat);
            bs.position.set(0, by, bzOff);
            bs.rotation.x = -0.14;
            bs.castShadow = true; bs.receiveShadow = true;
            bg.add(bs);
          }
          furn.add(bg);
        }
        const nsSteelMat = new THREE.MeshStandardMaterial({ color: 0xbec4ca, roughness: 0.28, metalness: 0.85 });
        const nsBannerMat = new THREE.MeshStandardMaterial({ color: 0x9e1e18, roughness: 0.72, side: THREE.DoubleSide });
        const nsBollardGlass = new THREE.MeshStandardMaterial({ name: 'NorthStnBollardGlass', color: 0xffe8c2, roughness: 0.25, metalness: 0.0 });
        nsBollardGlass.userData.nightMaxI = 1.45;
        const cRN = Math.cos(lm.rot || 0), sRN = Math.sin(lm.rot || 0);
        for (const side of [-1, 1]) {
          // Crisp granite tree-pit curbs around the 4 forecourt trees
          for (const [tx, tz] of [[side * 24.5, 37.5], [side * 30.5, 39.5]]) {
            const pit = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.38, 2.8), curbMat);
            pit.position.set(tx, baseY + 0.19, tz);
            pit.castShadow = true; pit.receiveShadow = true;
            const pitSoil = new THREE.Mesh(new THREE.BoxGeometry(2.3, 0.08, 2.3), soilMat);
            pitSoil.position.set(tx, baseY + 0.35, tz);
            furn.add(pit, pitSoil);
          }
          // Welcoming flagpoles
          const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.11, 11.2, 10), nsSteelMat);
          pole.position.set(side * 21.0, baseY + 5.6, 36.2);
          pole.castShadow = true;
          const banner = new THREE.Mesh(new THREE.PlaneGeometry(1.75, 1.05), nsBannerMat);
          banner.position.set(side * 21.0 + 0.90, baseY + 10.2, 36.2);
          const pBase = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.42, 0.36, 10), curbMat);
          pBase.position.set(side * 21.0, baseY + 0.18, 36.2);
          furn.add(pole, banner, pBase);
        }
        for (const [bx, bz] of [[-11.5, 36.5], [-19.5, 36.5], [11.5, 36.5], [19.5, 36.5]]) {
          const post = new THREE.Mesh(new THREE.CylinderGeometry(0.10, 0.12, 1.15, 8), ironMat);
          post.position.set(bx, baseY + 0.575, bz);
          post.castShadow = true;
          const head = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.095, 0.26, 8), nsBollardGlass);
          head.position.set(bx, baseY + 1.25, bz);
          furn.add(post, head);
          addLampPool(lm.x + bx * cRN + bz * sRN, y + baseY, lm.z - bx * sRN + bz * cRN, 0, { reach: 0, h: 4.8, k: 1.45, warm: true });
        }
        grp.add(furn);
      }
      if (lm.spot === 'airport' && PLAZA_GREEN_ON) {
        const furn = new THREE.Group();
        furn.name = 'airport_plaza_furn';
        const baseY = 0.04;
        const curbMat = new THREE.MeshStandardMaterial({ color: 0x2f343c, roughness: 0.72, metalness: 0.12 });
        const trimMat = new THREE.MeshStandardMaterial({ color: 0x9e8b66, roughness: 0.38, metalness: 0.58 });
        const soilMat = new THREE.MeshStandardMaterial({ color: 0x4b4034, roughness: 0.96 });
        const ironMat = new THREE.MeshStandardMaterial({ color: 0x262b33, roughness: 0.44, metalness: 0.65 });
        const woodMat = new THREE.MeshStandardMaterial({ color: 0x855a3b, roughness: 0.68 });
        const bollardGlassMat = new THREE.MeshStandardMaterial({ name: 'AirportBollardGlass', color: 0xffe8c2, roughness: 0.25, metalness: 0.0 });
        bollardGlassMat.userData.nightMaxI = 1.45;
        const curbGeo = new THREE.BoxGeometry(7.2, 0.46, 2.8);
        const trimGeo = new THREE.BoxGeometry(7.28, 0.05, 2.88);
        const soilGeo = new THREE.BoxGeometry(6.6, 0.08, 2.2);
        for (const side of [-1, 1]) {
          const lx = side * 18.0, lz = 42.5;
          const curb = new THREE.Mesh(curbGeo, curbMat);
          curb.position.set(lx, baseY + 0.23, lz);
          curb.castShadow = true; curb.receiveShadow = true;
          const trim = new THREE.Mesh(trimGeo, trimMat);
          trim.position.set(lx, baseY + 0.46, lz);
          trim.receiveShadow = true;
          const soil = new THREE.Mesh(soilGeo, soilMat);
          soil.position.set(lx, baseY + 0.42, lz);
          soil.receiveShadow = true;
          furn.add(curb, trim, soil);
        }
        const legGeo = new THREE.BoxGeometry(0.10, 0.44, 0.50);
        const backPostGeo = new THREE.BoxGeometry(0.08, 0.44, 0.08);
        const seatSlatGeo = new THREE.BoxGeometry(2.1, 0.05, 0.13);
        const backSlatGeo = new THREE.BoxGeometry(2.1, 0.12, 0.05);
        for (const [bx, bz] of [[-15.5, 45.8], [-20.5, 45.8], [15.5, 45.8], [20.5, 45.8]]) {
          const bg = new THREE.Group();
          bg.position.set(bx, baseY, bz);
          for (const lx of [-0.90, 0.90]) {
            const leg = new THREE.Mesh(legGeo, ironMat);
            leg.position.set(lx, 0.22, 0);
            leg.castShadow = true; leg.receiveShadow = true;
            const bp = new THREE.Mesh(backPostGeo, ironMat);
            bp.position.set(lx, 0.64, -0.20);
            bp.rotation.x = -0.14;
            bp.castShadow = true;
            bg.add(leg, bp);
          }
          for (const sz of [-0.14, 0.0, 0.14]) {
            const sl = new THREE.Mesh(seatSlatGeo, woodMat);
            sl.position.set(0, 0.45, sz);
            sl.castShadow = true; sl.receiveShadow = true;
            bg.add(sl);
          }
          for (const [by, bzOff] of [[0.66, -0.22], [0.82, -0.24]]) {
            const bs = new THREE.Mesh(backSlatGeo, woodMat);
            bs.position.set(0, by, bzOff);
            bs.rotation.x = -0.14;
            bs.castShadow = true; bs.receiveShadow = true;
            bg.add(bs);
          }
          furn.add(bg);
        }
        const postGeo = new THREE.CylinderGeometry(0.10, 0.12, 1.15, 8);
        const headGeo = new THREE.CylinderGeometry(0.095, 0.095, 0.26, 8);
        const cR = Math.cos(lm.rot || 0), sR = Math.sin(lm.rot || 0);
        for (const [bx, bz] of [[-12.8, 41.6], [-23.2, 41.6], [12.8, 41.6], [23.2, 41.6]]) {
          const post = new THREE.Mesh(postGeo, ironMat);
          post.position.set(bx, baseY + 0.575, bz);
          post.castShadow = true; post.receiveShadow = true;
          const head = new THREE.Mesh(headGeo, bollardGlassMat);
          head.position.set(bx, baseY + 1.25, bz);
          furn.add(post, head);
          const wx = lm.x + bx * cR + bz * sR;
          const wz = lm.z - bx * sR + bz * cR;
          addLampPool(wx, y + baseY, wz, 0, { reach: 0, h: 4.8, k: 1.5, warm: true });
        }
        const airSteelMat = new THREE.MeshStandardMaterial({ color: 0xc4cad0, roughness: 0.26, metalness: 0.88 });
        const airBannerMat = new THREE.MeshStandardMaterial({ color: 0x164a8a, roughness: 0.68, side: THREE.DoubleSide });
        for (const side of [-1, 1]) {
          // Dark-granite & champagne-trim tree pit curbs around outward-shifted trees
          for (const [tx, tz] of [[side * 29.5, 43.5], [side * 35.5, 46.5]]) {
            const pit = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.38, 2.8), curbMat);
            pit.position.set(tx, baseY + 0.19, tz);
            pit.castShadow = true; pit.receiveShadow = true;
            const pitTrim = new THREE.Mesh(new THREE.BoxGeometry(2.88, 0.05, 2.88), trimMat);
            pitTrim.position.set(tx, baseY + 0.38, tz);
            const pitSoil = new THREE.Mesh(new THREE.BoxGeometry(2.3, 0.08, 2.3), soilMat);
            pitSoil.position.set(tx, baseY + 0.34, tz);
            furn.add(pit, pitTrim, pitSoil);
          }
          // Sleek airport welcoming flagpoles
          const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.11, 12.0, 10), airSteelMat);
          pole.position.set(side * 25.0, baseY + 6.0, 42.2);
          pole.castShadow = true;
          const banner = new THREE.Mesh(new THREE.PlaneGeometry(1.9, 1.1), airBannerMat);
          banner.position.set(side * 25.0 + 0.96, baseY + 11.0, 42.2);
          const pBase = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.42, 0.38, 10), curbMat);
          pBase.position.set(side * 25.0, baseY + 0.19, 42.2);
          furn.add(pole, banner, pBase);
        }
        grp.add(furn);
      }
      if (LM_OPT) {
        const mb = mergeGroupByMaterial(grp, { THREE });
        console.log('citylandmarks: batched', lm.name, `${mb.beforeMeshes}->${mb.afterMeshes} meshes`);
      }
      const lmUplights = lm.id === 'w516653665'
        ? [
            { x: -22, y: 12, z: 34, intensity: 16, distance: 44, decay: 2.0 },
            { x: 22, y: 12, z: 34, intensity: 16, distance: 44, decay: 2.0 },
          ]
        : (LM_FIX_ON && lm.id === 'w222283805'
            ? [
                { x: -24, y: 10.0, z: 26, color: 0xfff0d6, intensity: 28, distance: 56, decay: 1.75 },
                { x: 24, y: 10.0, z: 26, color: 0xfff0d6, intensity: 28, distance: 56, decay: 1.75 },
              ]
            : (LM_FIX_ON && lm.id === 'w255803272'
                ? [
                    { x: -6.5, y: 4.2, z: 7.5, color: 0xffd58a, intensity: 30, distance: 42, decay: 1.6 },
                    { x: 6.5, y: 9.8, z: 7.5, color: 0xffe4a8, intensity: 28, distance: 42, decay: 1.6 },
                  ]
                : []));
      if (COLD_OPT && lmUplights.length) {
        const cR = Math.cos(lm.rot || 0), sR = Math.sin(lm.rot || 0);
        for (const u of lmUplights) {
          addLampPool(lm.x + u.x * cR + u.z * sR, y, lm.z - u.x * sR + u.z * cR, lm.rot || 0, { reach: 0, h: 7.5, k: 1.45, warm: true });
        }
      }
      rec.nightFacade = attachNightFacade(grp, {
        isShot: false,
        PointLightCtor: COLD_OPT ? null : THREE.PointLight,
        uplights: COLD_OPT ? [] : lmUplights,
      });
      if (lm.spot === 'nanfeng') {
        const nfMats = [];
        grp.traverse((o) => {
          if (!o.isMesh || !o.material) return;
          const m = o.material;
          if (m.map) m.map.anisotropy = 8;
          const mn = m.name || '';
          if (/^nf_uplight/i.test(mn)) {
            nfMats.push({ mat: m, color: 0xffbe58, maxI: 1.35 });
          } else if (/^nf_plaque_nanfeng/i.test(mn)) {
            if (m.map) m.emissiveMap = m.map;
            nfMats.push({ mat: m, color: 0xffdfa0, maxI: 1.25 });
          } else if (/^nf_bronze_gold/i.test(mn)) {
            nfMats.push({ mat: m, color: 0xd88828, maxI: 0.18 });
          }
        });
        if (nfMats.length) {
          rec.nightFacade = rec.nightFacade || { lights: [], mats: [] };
          const existing = new Set(rec.nightFacade.mats.map((e) => e.mat));
          for (const e of nfMats) if (!existing.has(e.mat)) rec.nightFacade.mats.push(e);
        }
      }
      rootGroup.add(grp);
      lighting?.register?.(grp);
      if (lm.replacesPlaceholder) {
        const ph = scene.getObjectByName(lm.replacesPlaceholder);
        if (ph) ph.visible = false;
      }
      rec.group = grp;
      rec.loading = false;
      syncNightFacade(rec.nightFacade, window.__yhNight || 0);
      clearN0Collision(lm);
      suppressGenericBoxes(lm);
      if (PLAZA_GREEN_ON && (lm.spot === 'museum' || lm.spot === 'wanda' || lm.spot === 'northstation' || lm.spot === 'airport')) {
        populateLandmarkForecourtVeg(lm, rec);
      }
      if (Number.isFinite(padY)) window.__yhTerrain?.notifyRegionReady?.('landmark_loaded:' + lm.spot);
      window.__yhPending--;
      console.log('citylandmarks: loaded', lm.name, 'y=', y.toFixed(2));
    }).catch((err) => {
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

  // 为主循环提供北部 DEM 高程兜底及玩家行动边界（优先 O(1) city/distDem/far.bin → AABB 裁剪后的地面网格）
  window.__lmDistrictH = (x, z) => {
    if (LM_OPT && window.__city?.heightAt) {
      const ch = window.__city.heightAt(x, z);
      if (ch !== null && Number.isFinite(ch) && ch > -40) return ch;
    }
    if (window.__districtHeightAt) {
      const dhy = window.__districtHeightAt(x, z);
      if (dhy !== null && Number.isFinite(dhy)) return dhy;
    }
    const dy = distHeightAt(x, z);
    if (dy !== null) return dy;
    const sy = window.__slFarHeightAt?.(x, z);
    if (Number.isFinite(sy)) return sy;
    const gy = sampleGroundMeshY(x, z);
    if (gy !== null && Number.isFinite(gy)) return gy;
    for (const lm of CITY_LANDMARKS) {
      if (Math.hypot(x - lm.x, z - lm.z) <= 260) return state.get(lm.id)?.y ?? lm.fallbackY;
    }
    if (Math.hypot(x + 6167.9, z + 12111.0) <= 260) return 22.0;
    return null;
  };
  window.__lmExtendBounds = () => ({ x0: -18000, x1: 12000, z0: -15000, z1: 14000 });

  // 如 URL 带 ?spot= 或 ?lmcam= 则优先加载目标地标；仅在单独 ?lm6=1 时全量预载；其余随玩家移动 > 60 m 且进入 1150 m 内按需流式加载
  const spawnX = camera.position.x, spawnZ = camera.position.z;
  const spotParam = startSpot;
  if (targetSpot) {
    const hit = CITY_LANDMARKS.find(l => l.spot === targetSpot);
    if (hit) loadLandmark(hit);
  } else if (wantAll) {
    for (const lm of CITY_LANDMARKS) loadLandmark(lm);
  }

  let activeShotCam = null;
  let lastReproject = 0;
  const tick = (forceSpotId = null) => {
    const cx = camera.position.x, cz = camera.position.z;
    const moved = Math.hypot(cx - spawnX, cz - spawnZ);
    const now = performance.now();
    if ((cz < -6500 || forceSpotId === 'northstation' || forceSpotId === 'airport' || forceSpotId === 'college' || forceSpotId === 'shundi') && distDem === null) loadDistDem();
    const curLoads = window.__cityStats?.loads || 0;
    const distReady = !!(distDem && distDem.ix);
    for (const lm of CITY_LANDMARKS) {
      const d = Math.hypot(cx - lm.x, cz - lm.z);
      const rec = state.get(lm.id);
      if (rec?.nightFacade) syncNightFacade(rec.nightFacade, window.__yhNight || 0);
      if (rec?.group && LM_OPT) {
        const wantShadow = d < LM_SHADOW_DIST;
        if (rec.shadowOn !== wantShadow) {
          rec.shadowOn = wantShadow;
          rec.group.traverse((o) => {
            if (o.isMesh && o.name !== 'nanfeng_ceremonial_plaza') o.castShadow = wantShadow;
          });
        }
      }
      const needsSync = forceSpotId === lm.spot || !LM_OPT || curLoads !== rec?.lastCityLoads || distReady !== rec?.lastDistReady;
      if (!rec && (forceSpotId === lm.spot || (moved > 60 && d < 1150))) {
        loadLandmark(lm);
      } else if (rec?.group && d < 2200 && needsSync && (forceSpotId === lm.spot || now - rec.supTick > 1500)) {
        rec.supTick = now;
        rec.lastCityLoads = curLoads;
        rec.lastDistReady = distReady;
        const padY = syncLandmarkPad(lm);
        if (!Number.isFinite(padY)) {
          const gy = baseHeight(lm.x, lm.z, rec.y);
          if (Math.abs(gy - rec.y) > 0.08 && Math.abs(gy - rec.y) < 300) {
            rec.y = gy;
            rec.group.position.y = gy + (rec.yOffset || 0);
          }
        }
        suppressGenericBoxes(lm);
      }
    }
    if (activeShotCam) activeShotCam.sync?.();
    lastReproject = now;
  };
  window.__yhTerrain?.registerSync?.('city_landmarks', () => {
    for (const lm of CITY_LANDMARKS) {
      if (state.get(lm.id)?.group && SPOTS[lm.spot]?.padSpec) syncLandmarkPad(lm);
    }
  });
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

  // 一次性清理 N0 通用白模侵占宽度 >= 12 m 主干道机动车道（距离中心线 < r.w * 0.36）的冲突三角形与碰撞盒，绝不触碰路面或地形
  const clearCarriagewayConflicts = () => {
    if (!roads?.length) return 0;
    const _q = new URLSearchParams(location.search);
    if (_q.get('lm6') === '0') return 0;   // a1-one-view: main's player default

    const segs = [];
    const CELL = 64;
    const grid = new Map();
    const putCell = (gx, gz, si) => {
      const k = gx + ',' + gz;
      let a = grid.get(k);
      if (!a) { a = []; grid.set(k, a); }
      a.push(si);
    };
    for (const r of roads) {
      if (!r.p || r.p.length < 2 || !r.w || r.w < 12) continue;
      const half = r.w * 0.36;
      const h2 = half * half;
      for (let i = 0; i + 1 < r.p.length; i++) {
        const [ax, az] = r.p[i], [bx, bz] = r.p[i + 1];
        const dx = bx - ax, dz = bz - az, len2 = dx * dx + dz * dz;
        if (len2 < 1) continue;
        const si = segs.length;
        segs.push([ax, az, dx, dz, len2, h2]);
        const minX = Math.floor((Math.min(ax, bx) - half) / CELL);
        const maxX = Math.floor((Math.max(ax, bx) + half) / CELL);
        const minZ = Math.floor((Math.min(az, bz) - half) / CELL);
        const maxZ = Math.floor((Math.max(az, bz) + half) / CELL);
        for (let gx = minX; gx <= maxX; gx++) {
          for (let gz = minZ; gz <= maxZ; gz++) putCell(gx, gz, si);
        }
      }
    }
    if (!segs.length) return 0;

    const hitsRoad = (wx, wz) => {
      const a = grid.get(Math.floor(wx / CELL) + ',' + Math.floor(wz / CELL));
      if (!a) return false;
      for (let i = 0; i < a.length; i++) {
        const s = segs[a[i]];
        const t = Math.max(0, Math.min(1, ((wx - s[0]) * s[2] + (wz - s[1]) * s[3]) / s[4]));
        const px = s[0] + s[2] * t - wx, pz = s[1] + s[3] * t - wz;
        if (px * px + pz * pz <= s[5]) return true;
      }
      return false;
    };

    if (colGrid) {
      for (const list of colGrid.values()) {
        for (let i = list.length - 1; i >= 0; i--) {
          const rec = list[i];
          if (!rec.statue && hitsRoad((rec.minx + rec.maxx) * 0.5, (rec.minz + rec.maxz) * 0.5)) list.splice(i, 1);   // keep 盬街 archway pillar colliders
        }
      }
    }

    let clearedTris = 0;
    const M4 = new THREE.Matrix4();
    scene.traverse(o => {
      if (!o.isMesh || o.isInstancedMesh || !o.geometry?.attributes?.position) return;
      if (o.userData?.cityGround || o.userData?.cityKind) return;
      if (!o.userData?.bldg && !o.userData?.cityWalls) return;
      if (o.userData.__lmRoadCleared) return;
      o.userData.__lmRoadCleared = true;
      const g = o.geometry, posAttr = g.attributes.position, idx = g.index;
      o.updateMatrixWorld(true);
      M4.copy(o.matrixWorld);
      const e = M4.elements;
      const toW = (vi) => {
        const x = posAttr.getX(vi), y = posAttr.getY(vi), z = posAttr.getZ(vi);
        return [e[0] * x + e[4] * y + e[8] * z + e[12], e[2] * x + e[6] * y + e[10] * z + e[14]];
      };
      let posChanged = false;
      let idxChanged = false;
      if (o.userData?.bldg?.start) {
        const nC = clearBuildingsByCentroid(posAttr, o.userData.bldg.start, e, hitsRoad, o.userData.bldg.ids, window.__hiddenBldgIds);
        if (nC > 0) {
          posChanged = true;
          clearedTris += nC;
          window.__rebuildKitAC?.();
        }
      } else {
        const cnt = idx ? idx.count : posAttr.count;
        for (let t = 0; t + 2 < cnt; t += 3) {
          const i0 = idx ? idx.getX(t) : t, i1 = idx ? idx.getX(t + 1) : t + 1, i2 = idx ? idx.getX(t + 2) : t + 2;
          const p0 = toW(i0), p1 = toW(i1), p2 = toW(i2);
          if (hitsRoad(p0[0], p0[1]) && hitsRoad(p1[0], p1[1]) && hitsRoad(p2[0], p2[1])) {
            if (collapseMeshTriangle(idx, posAttr, t, i0, i1, i2) === 'idx') idxChanged = true;
            else posChanged = true;
            clearedTris++;
          }
        }
      }
      if (idxChanged) idx.needsUpdate = true;
      if (posChanged) posAttr.needsUpdate = true;
      if (idxChanged || posChanged) {
        g.computeBoundingSphere();
      }
    });
    window.__lmRoadCleared = clearedTris;
    return clearedTris;
  };
  clearCarriagewayConflicts();

  if (wantAll || spotParam || lmCam) tick(spotParam || (lmCam ? lmCam.split('_')[0] : null));
  const timer = setInterval(() => tick(), 700);
  window.__cityLandmarks = { list: CITY_LANDMARKS, state, loadLandmark, spotCoords, tick, getLmCam, clearCarriagewayConflicts, stop: () => clearInterval(timer) };
  return window.__cityLandmarks;
}
