// modules/parkveg.js — 8C 12 槽位写实公园/行道树/湿地植物群落模块（Three.js r187+）
// 默认玩家开启，门禁镜头 (?cam= / ?lookdev= / ?shot=) 自动隔离关闭，?pveg=0|1 可显式覆盖。
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export const PARK_VEG_SLOTS = [
  { slot: 've.guohuai', file: 've_guohuai.glb', name: '国槐' },
  { slot: 've.baila', file: 've_baila.glb', name: '白蜡' },
  { slot: 've.fatong', file: 've_fatong.glb', name: '法桐' },
  { slot: 've.nvzhen_tree', file: 've_nvzhen_tree.glb', name: '大叶女贞' },
  { slot: 've.chuiliu', file: 've_chuiliu.glb', name: '垂柳' },
  { slot: 've.yinxing', file: 've_yinxing.glb', name: '银杏' },
  { slot: 've.xuesong', file: 've_xuesong.glb', name: '雪松' },
  { slot: 've.hongye_shinan', file: 've_hongye_shinan.glb', name: '红叶石楠' },
  { slot: 've.jinsen_nvzhen', file: 've_jinsen_nvzhen.glb', name: '金森女贞' },
  { slot: 've.maidong', file: 've_maidong.glb', name: '麦冬' },
  { slot: 've.luwei', file: 've_luwei.glb', name: '盐湖芦苇' },
  { slot: 've.jianpeng', file: 've_jianpeng.glb', name: '盐湖碱蓬' },
];

/**
 * 椭球径向法线混合 + 3 通道树冠属性编码 (R=风摆强度, G=叶抖相位权重, B=树冠内部AO)。
 * 刻意写入自定义属性 aCrownAttr，不占用 color 属性，避免与 MeshStandardMaterial 顶点色冲突。
 */
export function encodeCrownAttributes(geo, crownCenterY, crownRadius, blendNormal = 0.82) {
  const pos = geo.attributes.position;
  if (!pos) return geo;
  if (!geo.attributes.normal) geo.computeVertexNormals();
  const nrm = geo.attributes.normal;
  const count = pos.count;
  const attr = new Float32Array(count * 3);
  const v = new THREE.Vector3();
  const n = new THREE.Vector3();
  const rn = new THREE.Vector3();
  const safeH = Math.max(0.5, crownCenterY + crownRadius);
  const safeR = Math.max(0.2, crownRadius);

  for (let i = 0; i < count; i++) {
    v.fromBufferAttribute(pos, i);
    rn.set(v.x, (v.y - crownCenterY) * 0.85, v.z);
    const dist = rn.length();
    if (dist > 1e-4) rn.divideScalar(dist);
    else rn.set(0, 1, 0);

    if (nrm) {
      n.fromBufferAttribute(nrm, i).lerp(rn, blendNormal).normalize();
      nrm.setXYZ(i, n.x, n.y, n.z);
    }
    const bend = THREE.MathUtils.clamp(v.y / safeH, 0, 1);
    const flutter = THREE.MathUtils.clamp(dist / safeR, 0, 1);
    const ao = THREE.MathUtils.clamp(0.35 + 0.65 * flutter, 0.32, 1.0);
    attr[i * 3] = bend;
    attr[i * 3 + 1] = flutter;
    attr[i * 3 + 2] = ao;
  }
  geo.setAttribute('aCrownAttr', new THREE.BufferAttribute(attr, 3));
  if (nrm) nrm.needsUpdate = true;
  return geo;
}

/**
 * 创建带 2D 全局风场、树冠内部 AO 压暗与 GDC 2011 背光透射的叶面 PBR 材质。
 * 各 GLB 叶卡 UV 为单块 [0,1]，透射厚度由 vCanopyAO 解析推导，避免采样不匹配图集导致错位。
 */
export function createParkFoliageMaterial({
  map,
  sunDir = new THREE.Vector3(0.4, 0.8, 0.3),
  windStrength = 0.14,
  translucencyScale = 0.32,
} = {}) {
  const uniforms = {
    uTime: { value: 0 },
    uWindDir: { value: new THREE.Vector2(0.85, 0.52) },
    uWindStrength: { value: windStrength },
    uSunDir: { value: sunDir.clone().normalize() },
    uTranslucencyColor: { value: new THREE.Color(0.42, 0.52, 0.24) },
    uTranslucencyPower: { value: 3.2 },
    uTranslucencyScale: { value: translucencyScale },
  };

  const mat = new THREE.MeshStandardMaterial({
    map: map || null,
    alphaTest: 0.42,
    alphaToCoverage: true,
    side: THREE.DoubleSide,
    roughness: 0.72,
    metalness: 0.0,
    vertexColors: false,
  });

  mat.userData.foliageUniforms = uniforms;
  mat.userData.shared = true;
  mat.customProgramCacheKey = () => 'parkveg-foliage-v2';
  const prevCompile = mat.onBeforeCompile;
  mat.onBeforeCompile = (shader, renderer) => {
    if (prevCompile) prevCompile.call(mat, shader, renderer);
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>
        attribute vec3 aCrownAttr;
        varying float vCanopyAO;
        varying vec3 vWorldPos;
        uniform float uTime;
        uniform vec2 uWindDir;
        uniform float uWindStrength;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vCanopyAO = clamp(aCrownAttr.b, 0.30, 1.0);
        vec4 wp0 = modelMatrix * vec4(transformed, 1.0);
        #ifdef USE_INSTANCING
          wp0 = modelMatrix * instanceMatrix * vec4(transformed, 1.0);
        #endif
        float phase = dot(wp0.xz, uWindDir) * 0.22 + uTime * 1.45;
        float sway = sin(phase) * aCrownAttr.r * uWindStrength;
        float flut = sin(phase * 3.1 + dot(transformed.xyz, vec3(7.3))) * aCrownAttr.g * (uWindStrength * 0.22);
        transformed.x += (sway + flut) * uWindDir.x;
        transformed.z += (sway + flut) * uWindDir.y;
        vWorldPos = wp0.xyz;`);

    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
        varying float vCanopyAO;
        varying vec3 vWorldPos;
        uniform vec3 uSunDir;
        uniform vec3 uTranslucencyColor;
        uniform float uTranslucencyPower;
        uniform float uTranslucencyScale;`)
      .replace('#include <dithering_fragment>', `
        gl_FragColor.rgb *= mix(0.58, 1.0, vCanopyAO);
        vec3 V_pv = normalize(cameraPosition - vWorldPos);
        vec3 H_pv = normalize(uSunDir + vec3(0.0, 0.25, 0.0));
        float VdotH = pow(clamp(dot(V_pv, -H_pv), 0.0, 1.0), uTranslucencyPower);
        float thick = mix(0.45, 0.95, vCanopyAO);
        gl_FragColor.rgb += uTranslucencyColor * (VdotH * thick * uTranslucencyScale) * diffuseColor.rgb;
        #include <dithering_fragment>`);
  };
  return mat;
}

function normalizeCleanGeo(srcGeo, worldMat) {
  const nonIdx = srcGeo.index ? srcGeo.toNonIndexed() : srcGeo;
  const g = new THREE.BufferGeometry();
  for (const k of ['position', 'normal', 'uv']) {
    const at = nonIdx.attributes[k];
    if (!at) continue;
    const isz = at.itemSize;
    const arr = new Float32Array(at.count * isz);
    for (let i = 0; i < at.count; i++) {
      arr[i * isz] = at.getX(i);
      if (isz > 1) arr[i * isz + 1] = at.getY(i);
      if (isz > 2) arr[i * isz + 2] = at.getZ(i);
    }
    g.setAttribute(k, new THREE.BufferAttribute(arr, isz));
  }
  if (nonIdx !== srcGeo) nonIdx.dispose();
  if (worldMat) g.applyMatrix4(worldMat);
  if (!g.attributes.normal) g.computeVertexNormals();
  if (!g.attributes.uv) {
    const cnt = g.attributes.position.count;
    g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(cnt * 2), 2));
  }
  return g;
}

export async function loadParkVegPrototypes(base = './') {
  const cleanBase = base.endsWith('/') ? base : base + '/';
  const texLoader = new THREE.TextureLoader();
  const gltfLoader = new GLTFLoader();

  const [barkC, barkN] = await Promise.all([
    texLoader.loadAsync(cleanBase + 'tex/veg/bark_pbr_c.webp'),
    texLoader.loadAsync(cleanBase + 'tex/veg/bark_pbr_n.webp'),
  ]);
  barkC.colorSpace = THREE.SRGBColorSpace;
  barkC.wrapS = barkC.wrapT = THREE.RepeatWrapping;
  barkC.anisotropy = 4;
  barkN.colorSpace = THREE.NoColorSpace;
  barkN.wrapS = barkN.wrapT = THREE.RepeatWrapping;
  barkN.anisotropy = 4;

  const barkMat = new THREE.MeshStandardMaterial({
    map: barkC,
    normalMap: barkN,
    normalScale: new THREE.Vector2(0.75, 0.75),
    roughness: 0.86,
    metalness: 0.0,
    side: THREE.DoubleSide,
  });
  barkMat.userData.shared = true;

  const bySlot = new Map();
  const foliageMats = [];

  await Promise.all(PARK_VEG_SLOTS.map(async (spec) => {
    try {
      const gltf = await gltfLoader.loadAsync(cleanBase + 'models/veg/' + spec.file);
      gltf.scene.updateMatrixWorld(true);
      const trunkParts = [];
      const foliageParts = [];
      let foliageMap = null;

      gltf.scene.traverse((o) => {
        if (!o.isMesh || !o.geometry?.attributes?.position) return;
        const m = Array.isArray(o.material) ? o.material[0] : o.material;
        const mName = m?.name || '';
        const cleaned = normalizeCleanGeo(o.geometry, o.matrixWorld);
        if (mName.startsWith('Bark')) {
          trunkParts.push(cleaned);
        } else {
          if (!foliageMap && m?.map) {
            foliageMap = m.map;
            foliageMap.colorSpace = THREE.SRGBColorSpace;
            foliageMap.anisotropy = 4;
            foliageMap.needsUpdate = true;
          }
          foliageParts.push(cleaned);
        }
      });

      let trunkGeo = null;
      if (trunkParts.length) {
        trunkGeo = trunkParts.length === 1 ? trunkParts[0] : mergeGeometries(trunkParts);
        if (trunkParts.length > 1) trunkParts.forEach((g) => g.dispose());
        trunkGeo.computeBoundingBox();
        trunkGeo.computeBoundingSphere();
        trunkGeo.userData.shared = true;
      }

      let crownGeo = null;
      let leafMat = null;
      if (foliageParts.length) {
        crownGeo = foliageParts.length === 1 ? foliageParts[0] : mergeGeometries(foliageParts);
        if (foliageParts.length > 1) foliageParts.forEach((g) => g.dispose());
        crownGeo.computeBoundingBox();
        const box = crownGeo.boundingBox;
        const center = new THREE.Vector3();
        const size = new THREE.Vector3();
        box.getCenter(center);
        box.getSize(size);
        const radius = Math.max(0.4, Math.max(size.x, size.y, size.z) * 0.55);
        encodeCrownAttributes(crownGeo, center.y, radius, 0.82);
        crownGeo.computeBoundingSphere();
        crownGeo.userData.shared = true;
        leafMat = createParkFoliageMaterial({ map: foliageMap });
        foliageMats.push(leafMat);
      }

      bySlot.set(spec.slot, {
        slot: spec.slot,
        name: spec.name,
        trunkGeo,
        trunkMat: trunkGeo ? barkMat : null,
        crownGeo,
        leafMat,
      });
    } catch (err) {
      console.warn('parkveg load failed:', spec.file, err?.message || err);
    }
  }));

  return {
    bySlot,
    foliageMats,
    barkMat,
    update(time, sunDir) {
      for (const m of foliageMats) {
        const u = m.userData?.foliageUniforms;
        if (!u) continue;
        u.uTime.value = time;
        if (sunDir) u.uSunDir.value.copy(sunDir).normalize();
      }
    },
  };
}

function buildRoadClearanceCheck(roads) {
  if (!Array.isArray(roads) || !roads.length) return () => false;
  const CELL = 80;
  const grid = new Map();
  const segs = [];
  for (const r of roads) {
    if (!r.p || r.p.length < 2) continue;
    const half = ((r.pw ?? r.w) || 8) * 0.5 + 1.8;
    const h2 = half * half;
    for (let i = 0; i + 1 < r.p.length; i++) {
      const [ax, az] = r.p[i], [bx, bz] = r.p[i + 1];
      const dx = bx - ax, dz = bz - az, l2 = dx * dx + dz * dz;
      if (l2 < 0.25) continue;
      const si = segs.length;
      segs.push([ax, az, dx, dz, l2, h2]);
      const minX = Math.floor((Math.min(ax, bx) - half) / CELL);
      const maxX = Math.floor((Math.max(ax, bx) + half) / CELL);
      const minZ = Math.floor((Math.min(az, bz) - half) / CELL);
      const maxZ = Math.floor((Math.max(az, bz) + half) / CELL);
      for (let gx = minX; gx <= maxX; gx++) {
        for (let gz = minZ; gz <= maxZ; gz++) {
          const k = gx + ',' + gz;
          let arr = grid.get(k);
          if (!arr) { arr = []; grid.set(k, arr); }
          arr.push(si);
        }
      }
    }
  }
  return (x, z) => {
    const arr = grid.get(Math.floor(x / CELL) + ',' + Math.floor(z / CELL));
    if (!arr) return false;
    for (let i = 0; i < arr.length; i++) {
      const s = segs[arr[i]];
      const t = Math.max(0, Math.min(1, ((x - s[0]) * s[2] + (z - s[1]) * s[3]) / s[4]));
      const px = s[0] + s[2] * t - x, pz = s[1] + s[3] * t - z;
      if (px * px + pz * pz < s[5]) return true;
    }
    return false;
  };
}

function mulberry(seed = 104729) {
  let s = seed >>> 0 || 1;
  return () => ((s = (s * 16807) % 2147483647) / 2147483647);
}

/**
 * Strict spatial exclusion check for Salt Lake wetland vegetation:
 * rejects points inside the r=58m circular viewing platform (+pad) or within the 50m causeway embankment (+pad).
 */
export function isValidSaltlakeWetlandPoint(x, z, platform, causewayCl, cwHalfExcl = 36, platPad = 6) {
  if (platform?.edge?.length >= 2) {
    const px = platform.edge[0], pz = platform.edge[1];
    const minR = (Number(platform.r) || 58) + platPad;
    if (Math.hypot(x - px, z - pz) < minR) return false;
  }
  if (Array.isArray(causewayCl) && causewayCl.length >= 2) {
    const minSq = cwHalfExcl * cwHalfExcl;
    for (let i = 0; i + 1 < causewayCl.length; i++) {
      const [ax, az] = causewayCl[i], [bx, bz] = causewayCl[i + 1];
      const dx = bx - ax, dz = bz - az, l2 = dx * dx + dz * dz;
      if (l2 < 1e-6) continue;
      const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / l2));
      const rx = ax + dx * t - x, rz = az + dz * t - z;
      if (rx * rx + rz * rz < minSq) return false;
    }
  }
  return true;
}

export async function initParkBiome(scene, {
  prototypes,
  groundAt,
  heightAt,
  lighting,
  pvegAnchors = null,
  slEnabled = false,
  roads = null,
  base = './data/',
} = {}) {
  if (!scene || !prototypes?.bySlot) return null;
  const root = new THREE.Group();
  root.name = 'parkveg-biome';
  scene.add(root);

  const sampleY = (x, z) => {
    if (typeof groundAt === 'function') {
      const gy = groundAt(x, z);
      if (Number.isFinite(gy)) return gy;
    }
    if (typeof heightAt === 'function') {
      const hy = heightAt(x, z);
      if (Number.isFinite(hy)) return hy;
    }
    return 0;
  };
  const onRoad = buildRoadClearanceCheck(roads);
  const rnd = mulberry(20261212);
  const buckets = new Map();
  const push = (slot, x, y, z, yaw, scale) => {
    if (!prototypes.bySlot.has(slot)) return;
    let arr = buckets.get(slot);
    if (!arr) { arr = []; buckets.set(slot, arr); }
    arr.push([x, y, z, yaw, scale]);
  };

  // 1) 钟楼广场既有行道树点位与陶盆升级
  if (pvegAnchors?.trees?.length) {
    pvegAnchors.trees.forEach((t, idx) => {
      const slot = idx % 3 === 0 ? 've.guohuai' : 've.fatong';
      const sc = (t.s || 1) * (slot === 've.fatong' ? 0.80 : 0.88);
      push(slot, t.x, sampleY(t.x, t.z), t.z, t.ry ?? rnd() * 6.283, sc);
    });
  }
  if (pvegAnchors?.planters?.length) {
    pvegAnchors.planters.forEach((p, idx) => {
      const slot = idx % 2 === 0 ? 've.hongye_shinan' : 've.jinsen_nvzhen';
      const gy = sampleY(p.x, p.z);
      push(slot, p.x, gy + 0.56, p.z, p.ry ?? rnd() * 6.283, (p.s || 1) * 0.98);
    });
  }

  // 2) 钟楼东南开阔绿地公园组团 (before_C2 相机 (8,32) 朝南偏东可视且零压路)
  const scatterCluster = (cx, cz, rx, rz, slotCounts, { checkRoad = true, minScale = 0.85, maxScale = 1.12 } = {}) => {
    for (const [slot, count] of slotCounts) {
      for (let i = 0; i < count; i++) {
        const a = rnd() * Math.PI * 2;
        const rad = Math.sqrt(rnd());
        const x = cx + Math.cos(a) * rx * rad;
        const z = cz + Math.sin(a) * rz * rad;
        if (checkRoad && onRoad(x, z)) continue;
        const gy = sampleY(x, z);
        const sc = minScale + rnd() * (maxScale - minScale);
        push(slot, x, gy, z, rnd() * 6.283, sc);
      }
    }
  };

  scatterCluster(56, 76, 13, 22, [
    ['ve.yinxing', 5],
    ['ve.xuesong', 3],
    ['ve.guohuai', 3],
    ['ve.nvzhen_tree', 3],
  ], { minScale: 0.78, maxScale: 1.02 });
  scatterCluster(55, 76, 13, 24, [
    ['ve.hongye_shinan', 12],
    ['ve.jinsen_nvzhen', 12],
    ['ve.maidong', 22],
  ], { minScale: 0.78, maxScale: 1.10 });

  // 3) 人民南路西侧南风/禹都公园大片开阔绿地 (Site E 相机左侧清晰可见)
  scatterCluster(625, -1555, 42, 72, [
    ['ve.xuesong', 11],
    ['ve.yinxing', 11],
    ['ve.guohuai', 9],
    ['ve.baila', 7],
    ['ve.chuiliu', 5],
    ['ve.nvzhen_tree', 7],
  ], { minScale: 0.84, maxScale: 1.14 });
  scatterCluster(630, -1550, 44, 76, [
    ['ve.hongye_shinan', 26],
    ['ve.jinsen_nvzhen', 26],
    ['ve.maidong', 40],
  ], { minScale: 0.82, maxScale: 1.15 });

  // 4) 盐湖圆形观景台周边真实水面与堤岸 (严格读取 features.json 58m 平台 + causeway.json 50m 路堤避让)
  if (slEnabled) {
    const cleanDataBase = base.endsWith('/') ? base : base + '/';
    const [feats, cwData] = await Promise.all([
      fetch(cleanDataBase + 'saltlake/features.json').then(r => (r.ok ? r.json() : null)).catch(() => null),
      fetch(cleanDataBase + 'saltlake/causeway.json').then(r => (r.ok ? r.json() : null)).catch(() => null),
    ]);
    const platform = feats?.platform || { edge: [1983.98, 2542.27], r: 58.0, y: -41.0 };
    const cwCl = cwData?.cl || null;
    const wlY = (Number(cwData?.wl) || -44.25) - 0.03;
    const pcx = platform.edge[0], pcz = platform.edge[1];
    const minDist = (Number(platform.r) || 58) + 8;

    // 西/西南侧开阔浅水区芦苇与碱蓬（严禁落上 58m 混凝土观景台或 50m 盐湖大道）
    for (let k = 0; k < 140 && (buckets.get('ve.luwei')?.length || 0) < 90; k++) {
      const ang = (145 + rnd() * 83) * (Math.PI / 180);
      const dist = minDist + rnd() * 42;
      const x = pcx + Math.cos(ang) * dist;
      const z = pcz + Math.sin(ang) * dist;
      if (onRoad(x, z) || !isValidSaltlakeWetlandPoint(x, z, platform, cwCl, 38, 8)) continue;
      const gy = sampleY(x, z);
      if (gy > wlY + 0.45) continue;
      push('ve.luwei', x, wlY, z, rnd() * 6.283, 0.88 + rnd() * 0.48);
    }
    for (let k = 0; k < 120 && (buckets.get('ve.jianpeng')?.length || 0) < 72; k++) {
      const ang = (145 + rnd() * 83) * (Math.PI / 180);
      const dist = minDist + rnd() * 38;
      const x = pcx + Math.cos(ang) * dist;
      const z = pcz + Math.sin(ang) * dist;
      if (onRoad(x, z) || !isValidSaltlakeWetlandPoint(x, z, platform, cwCl, 38, 8)) continue;
      const gy = sampleY(x, z);
      if (gy > wlY + 0.45) continue;
      push('ve.jianpeng', x, wlY, z, rnd() * 6.283, 0.85 + rnd() * 0.45);
    }
    // 周边盐湖堤岸斜坡垂柳与麦冬（严守避让 58m 平台与 50m 盐湖大道路面，只落陆地斜坡）
    for (let k = 0; k < 220; k++) {
      const ang = rnd() * Math.PI * 2;
      const dist = minDist + rnd() * 110;
      const x = pcx + Math.cos(ang) * dist;
      const z = pcz + Math.sin(ang) * dist;
      if (onRoad(x, z) || !isValidSaltlakeWetlandPoint(x, z, platform, cwCl, 36, 8)) continue;
      const gy = sampleY(x, z);
      if (gy >= -43.6 && gy <= -40.8) {
        if ((buckets.get('ve.chuiliu')?.length || 0) < 12 && rnd() < 0.25) {
          push('ve.chuiliu', x, gy, z, rnd() * 6.283, 0.85 + rnd() * 0.25);
        } else if ((buckets.get('ve.maidong')?.length || 0) < 36) {
          push('ve.maidong', x, gy, z, rnd() * 6.283, 0.85 + rnd() * 0.35);
        }
      }
    }
  }

  const M = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const Yax = new THREE.Vector3(0, 1, 0);
  const pos = new THREE.Vector3();
  const scl = new THREE.Vector3();
  const bySlotCounts = {};
  let totalInstances = 0;

  for (const [slotName, pts] of buckets.entries()) {
    const asset = prototypes.bySlot.get(slotName);
    if (!asset || !pts.length) continue;
    if (asset.trunkGeo && asset.trunkMat) {
      const imT = new THREE.InstancedMesh(asset.trunkGeo, asset.trunkMat, pts.length);
      imT.name = `pveg-${slotName}-trunk`;
      imT.castShadow = true;
      imT.receiveShadow = true;
      pts.forEach(([x, y, z, yaw, sc], idx) => {
        q.setFromAxisAngle(Yax, yaw);
        M.compose(pos.set(x, y, z), q, scl.set(sc, sc, sc));
        imT.setMatrixAt(idx, M);
      });
      imT.instanceMatrix.needsUpdate = true;
      imT.computeBoundingSphere();
      root.add(imT);
    }
    if (asset.crownGeo && asset.leafMat) {
      const imC = new THREE.InstancedMesh(asset.crownGeo, asset.leafMat, pts.length);
      imC.name = `pveg-${slotName}-crown`;
      imC.castShadow = true;
      imC.receiveShadow = true;
      pts.forEach(([x, y, z, yaw, sc], idx) => {
        q.setFromAxisAngle(Yax, yaw);
        M.compose(pos.set(x, y, z), q, scl.set(sc, sc, sc));
        imC.setMatrixAt(idx, M);
      });
      imC.instanceMatrix.needsUpdate = true;
      imC.computeBoundingSphere();
      root.add(imC);
    }
    bySlotCounts[slotName] = pts.length;
    totalInstances += pts.length;
  }

  lighting?.register?.(root);
  const stats = {
    loadedSlots: prototypes.bySlot.size,
    bySlotCounts,
    totalInstances,
  };
  if (typeof window !== 'undefined') window.__parkVegStats = stats;
  return { root, stats };
}
