// modules/s5modular.js — Mounts the 7 S5 era building archetypes (14 LOD0/LOD1 GLBs + roof/balcony parts)
// onto eligible ordinary N0 rectangular footprints via a camera-driven frustum + distance InstancedMesh pool
// (<= 14 draw calls total citywide). Keeps exact collision polygons in colGrid and adds replaced IDs to HIDDEN_BLDG_IDS.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { loadGLBCached } from '../core/json_cache.js';
import { cloneBakedGeometry } from '../core/geometry_utils.js';

export const S5_ARCHETYPES = {
  oldtown_shop: {
    key: 'oldtown_shop',
    lod0: 'models/s5_modular/s5_house_oldtown_shop.glb',
    lod1: 'models/s5_modular/s5_house_oldtown_shop_lod1.glb',
    dims: [15.92, 9.52, 10.43],
  },
  suburb_selfbuilt: {
    key: 'suburb_selfbuilt',
    lod0: 'models/s5_modular/s5_house_suburb_selfbuilt.glb',
    lod1: 'models/s5_modular/s5_house_suburb_selfbuilt_lod1.glb',
    dims: [10.86, 9.34, 11.06],
  },
  '80s_redbrick': {
    key: '80s_redbrick',
    lod0: 'models/s5_modular/s5_house_80s_redbrick.glb',
    lod1: 'models/s5_modular/s5_house_80s_redbrick_lod1.glb',
    dims: [18.24, 19.78, 12.05],
  },
  '90s_prefab_grey': {
    key: '90s_prefab_grey',
    lod0: 'models/s5_modular/s5_house_90s_prefab_grey.glb',
    lod1: 'models/s5_modular/s5_house_90s_prefab_grey_lod1.glb',
    dims: [19.84, 19.85, 12.45],
  },
  '00s_whitetile': {
    key: '00s_whitetile',
    lod0: 'models/s5_modular/s5_house_00s_whitetile.glb',
    lod1: 'models/s5_modular/s5_house_00s_whitetile_lod1.glb',
    dims: [20.14, 21.25, 13.01],
  },
  '10s_stonepaint': {
    key: '10s_stonepaint',
    lod0: 'models/s5_modular/s5_house_10s_stonepaint.glb',
    lod1: 'models/s5_modular/s5_house_10s_stonepaint_lod1.glb',
    dims: [21.90, 37.53, 14.32],
  },
  modern_curtain: {
    key: 'modern_curtain',
    lod0: 'models/s5_modular/s5_house_modern_curtain.glb',
    lod1: 'models/s5_modular/s5_house_modern_curtain_lod1.glb',
    dims: [23.34, 31.76, 20.17],
  },
};

function stableHash(str) {
  let h = 2166136261;
  const s = String(str || '');
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function inForbiddenZone(cx, cz, zones) {
  if (!zones?.length) return false;
  for (let i = 0; i < zones.length; i++) {
    const z = zones[i];
    if (z.r !== undefined) {
      const dx = cx - z.cx, dz = cz - z.cz;
      if (dx * dx + dz * dz <= z.r * z.r) return true;
    } else if (z.halfX !== undefined && z.halfZ !== undefined) {
      const dx = cx - z.cx, dz = cz - z.cz;
      if (!z.rot) {
        if (Math.abs(dx) <= z.halfX && Math.abs(dz) <= z.halfZ) return true;
      } else {
        const c = Math.cos(z.rot), s = Math.sin(z.rot);
        const lx = dx * c - dz * s, lz = dx * s + dz * c;
        if (Math.abs(lx) <= z.halfX && Math.abs(lz) <= z.halfZ) return true;
      }
    }
  }
  return false;
}

/**
 * Pure deterministic evaluator deciding whether an ordinary N0 footprint upgrades to an S5 modular GLB.
 */
export function pickS5Candidate(b0, { bid = '', fac = null, tagUse = 0, height = 0, obbFn = null, forbiddenZones = [] } = {}) {
  if (!b0?.p || b0.p.length < 3 || typeof obbFn !== 'function') return null;
  if (!Number.isFinite(height) || height < 5.0 || height > 42.0) return null;
  const o = obbFn(b0.p);
  if (!o || !Number.isFinite(o.hu) || !Number.isFinite(o.hv) || o.hv <= 0.1) return null;
  const w = o.hu * 2;
  const d = o.hv * 2;
  if (o.fill < 0.74) return null;
  if (o.hu / o.hv > 3.6) return null;
  if (d < 6.0 || w > 50.0) return null;
  if (inForbiddenZone(o.cx, o.cz, forbiddenZones)) return null;

  const isComm = fac?.s === 7 || tagUse === 2;
  const isShop = !!(fac?.shop || tagUse === 1);
  const hHash = stableHash(bid || `${o.cx.toFixed(1)},${o.cz.toFixed(1)}`);

  let arch;
  if (height <= 11.5) {
    if (isShop) arch = 'oldtown_shop';
    else if (w <= 19.0) arch = 'suburb_selfbuilt';
    else arch = '80s_redbrick';
  } else if (height <= 22.5) {
    if (isComm) arch = 'modern_curtain';
    else {
      const s = fac?.s ?? -1;
      if (s === 0 || s === 3) arch = '80s_redbrick';
      else if (s === 1 || s === 5) arch = '90s_prefab_grey';
      else if (s === 2 || s === 4) arch = '00s_whitetile';
      else arch = ['80s_redbrick', '90s_prefab_grey', '00s_whitetile'][hHash % 3];
    }
  } else {
    arch = isComm ? 'modern_curtain' : '10s_stonepaint';
  }

  const spec = S5_ARCHETYPES[arch];
  if (!spec) return null;
  const [natL, natH, natW] = spec.dims;
  const sx = w / natL;
  const sz = d / natW;
  const sy = height / natH;
  if (sx < 0.55 || sx > 1.85 || sz < 0.55 || sz > 1.85 || sy < 0.58 || sy > 1.68) return null;

  // Align local +X (model long axis) to OBB long axis u = [ux, uz]: rotation.y = atan2(-uz, ux)
  const yaw = Math.atan2(-o.u[1], o.u[0]);
  return {
    id: bid,
    arch,
    cx: o.cx,
    cz: o.cz,
    y: Number.isFinite(b0.y) ? b0.y : 0,
    w,
    d,
    h: height,
    yaw,
  };
}

export function buildS5ForbiddenZones(SPOTS = {}) {
  const zones = [{ id: 'zhonglou_core', cx: 0, cz: 0, r: 110 }];
  for (const [id, sp] of Object.entries(SPOTS || {})) {
    if (sp?.padSpec) {
      zones.push({
        id: `pad_${id}`,
        cx: sp.padSpec.cx,
        cz: sp.padSpec.cz,
        halfX: sp.padSpec.halfX + 6,
        halfZ: sp.padSpec.halfZ + 6,
        rot: sp.padSpec.rot || 0,
      });
    }
    for (const cz of sp?.clearZones || []) {
      zones.push({ id: `cz_${cz.id}`, cx: cz.cx, cz: cz.cz, r: (cz.r || 40) + 6 });
    }
  }
  return zones;
}

const LOD0_DIST = 140;
const LOD1_DIST = 1050;

const S5_MAP_FIX = (() => {
  try {
    return typeof location !== 'undefined' ? new URLSearchParams(location.search).get('mapfix') !== '0' : true;
  } catch {
    return true;
  }
})();

const S5_LAZY_LOD0 = (() => {
  try {
    return typeof location !== 'undefined' ? new URLSearchParams(location.search).get('coldopt') !== '0' : true;
  } catch {
    return true;
  }
})();

function attachS5NightWindows(mat, uS5Night) {
  if (!mat || mat.userData?.s5NightHooked) return;
  mat.userData.s5NightHooked = true;
  const hookKey = S5_MAP_FIX ? 's5-night-win-v3' : 's5-night-win-v2';
  mat.userData.hookKey = hookKey;
  mat.customProgramCacheKey = () => hookKey;
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uS5Night = uS5Night;
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vS5WP;\nvarying vec3 vS5WN;')
      .replace(
        '#include <worldpos_vertex>',
        `#include <worldpos_vertex>
vec4 s5p = vec4(transformed, 1.0);
vec3 s5n = objectNormal;
#ifdef USE_INSTANCING
s5p = instanceMatrix * s5p;
s5n = mat3(instanceMatrix) * s5n;
#endif
vS5WP = (modelMatrix * s5p).xyz;
vS5WN = normalize(mat3(modelMatrix) * s5n);`
      );
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float uS5Night;\nvarying vec3 vS5WP;\nvarying vec3 vS5WN;')
      .replace(
        '#include <color_fragment>',
        S5_MAP_FIX
          ? `#include <color_fragment>
{
  float s5Roof = smoothstep(0.72, 0.90, vS5WN.y);
  if (s5Roof > 0.01) {
    vec2 s5Bld = floor(vS5WP.xz / 14.0);
    float s5Bh = fract(sin(dot(s5Bld, vec2(41.7, 289.3))) * 43758.5453);
    vec2 s5Unit = floor(vS5WP.xz / 4.2);
    float s5Uh = fract(sin(dot(s5Unit, vec2(127.1, 311.7))) * 43758.5453);
    vec2 s5Lf = fract(vS5WP.xz / 4.2) - 0.5;
    float s5Box = step(max(abs(s5Lf.x), abs(s5Lf.y)), 0.24) * step(0.84, s5Uh);
    float s5Tile = step(0.76, s5Bh);
    vec3 s5Membrane = mix(vec3(0.32, 0.33, 0.34), vec3(0.46, 0.44, 0.40), fract(s5Bh * 7.3));
    vec3 s5Steel = vec3(0.26, 0.42, 0.56);
    vec3 s5RoofCol = mix(s5Membrane, s5Steel, s5Tile * 0.55);
    s5RoofCol = mix(s5RoofCol, vec3(0.56, 0.56, 0.54), s5Box * 0.72);
    diffuseColor.rgb = mix(diffuseColor.rgb, s5RoofCol, s5Roof * 0.68);
  }
}`
          : '#include <color_fragment>'
      )
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
if (uS5Night > 0.005) {
  float s5Luma = dot(diffuseColor.rgb, vec3(0.2126, 0.7152, 0.0722));
  float s5DarkGlass = 1.0 - smoothstep(0.16, 0.30, s5Luma);
  float isGlass = (1.0 - smoothstep(0.18, 0.34, roughnessFactor)) * s5DarkGlass * (1.0 - step(0.55, abs(vS5WN.y)));
  vec2 s5Cell = floor(vec2((vS5WP.x + vS5WP.z) / 3.2, vS5WP.y / 3.1));
  float s5H = fract(sin(dot(s5Cell, vec2(127.1, 311.7))) * 43758.5453);
  float s5Lit = step(0.44, s5H);
  vec3 s5Col = mix(vec3(1.0, 0.76, 0.40), vec3(1.0, 0.92, 0.72), fract(s5H * 13.7));
  totalEmissiveRadiance += s5Col * (isGlass * s5Lit * uS5Night * 1.75);
}`
      );
  };
  mat.needsUpdate = true;
}

function extractNormalizedProto(gltfScene) {
  gltfScene.updateMatrixWorld(true);
  let mesh = null;
  gltfScene.traverse((o) => {
    if (!mesh && o.isMesh && o.geometry?.attributes?.position) mesh = o;
  });
  if (!mesh) return null;

  const geo = cloneBakedGeometry(mesh.geometry, mesh.matrixWorld, { BufferAttributeCtor: THREE.BufferAttribute });
  geo.computeBoundingBox();
  const bb = geo.boundingBox;
  const sx = Math.max(bb.max.x - bb.min.x, 1e-4);
  const sy = Math.max(bb.max.y - bb.min.y, 1e-4);
  const sz = Math.max(bb.max.z - bb.min.z, 1e-4);
  const cx = (bb.min.x + bb.max.x) * 0.5;
  const cz = (bb.min.z + bb.max.z) * 0.5;

  // Normalize to [-0.5..0.5] in X/Z and [0..1] in Y so instance scale (w, h, d) seats min.y === 0 cleanly
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    pos.setXYZ(
      i,
      (pos.getX(i) - cx) / sx,
      (pos.getY(i) - bb.min.y) / sy,
      (pos.getZ(i) - cz) / sz
    );
  }
  pos.needsUpdate = true;
  geo.computeBoundingBox();
  geo.computeBoundingSphere();

  const mat = Array.isArray(mesh.material) ? mesh.material[0] : mesh.material;
  if (mat?.map) mat.map.anisotropy = 4;
  if (mat) mat.side = THREE.FrontSide;
  return { geo, mat };
}

export async function initS5Modular({ scene, camera, lighting, base = './', placements = [], groundAt = null }) {
  if (!scene || !camera || !placements?.length) return null;
  const root = new THREE.Group();
  root.name = 'S5ModularRoot';
  scene.add(root);

  const byArch = new Map();
  for (const p of placements) {
    let list = byArch.get(p.arch);
    if (!list) { list = []; byArch.set(p.arch, list); }
    list.push(p);
  }

  const assetBase = base.replace(/\/data\/?$/, '/').replace(/\/?$/, '/');
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  const loadOne = (rel) => loadGLBCached(loader, assetBase + rel, { cache: false, retries: 2 })
    .then((gltf) => extractNormalizedProto(gltf.scene))
    .catch((err) => {
      console.warn('[s5modular] failed to load', rel, err?.message || err);
      return null;
    });

  const stats = { total: placements.length, lod0: 0, lod1: 0, lazyLod0Skipped: 0, byArch: {}, ready: false };
  if (typeof window !== 'undefined') window.__s5Stats = stats;

  const initX = Number.isFinite(camera?.position?.x) ? camera.position.x : 0;
  const initZ = Number.isFinite(camera?.position?.z) ? camera.position.z : 0;
  const uS5Night = { value: (typeof window !== 'undefined' && Number.isFinite(window.__yhNight)) ? Math.max(0, Math.min(1, window.__yhNight)) : 0 };
  const pools = [];
  const entries = [...byArch.entries()];
  await Promise.all(entries.map(async ([arch, list]) => {
    const spec = S5_ARCHETYPES[arch];
    if (!spec) return;
    stats.byArch[arch] = list.length;
    const needLod0Now = !S5_LAZY_LOD0 || list.some((it) => Math.hypot(it.cx - initX, it.cz - initZ) <= LOD0_DIST + 40);
    let p0 = null;
    let p1 = null;
    if (needLod0Now) {
      [p0, p1] = await Promise.all([loadOne(spec.lod0), loadOne(spec.lod1)]);
    } else {
      p1 = await loadOne(spec.lod1);
      if (p1) stats.lazyLod0Skipped++;
      else p0 = await loadOne(spec.lod0);
    }
    if (!p0 && !p1) return;
    const proto1 = p1 || p0;
    attachS5NightWindows(proto1.mat, uS5Night);
    const im1 = new THREE.InstancedMesh(proto1.geo, proto1.mat, list.length);
    im1.name = `s5_${arch}_lod1`;
    im1.castShadow = false;
    im1.receiveShadow = true;
    im1.frustumCulled = false;
    im1.count = 0;

    let im0 = null;
    if (p0) {
      attachS5NightWindows(p0.mat, uS5Night);
      im0 = new THREE.InstancedMesh(p0.geo, p0.mat, list.length);
      im0.name = `s5_${arch}_lod0`;
      im0.castShadow = true;
      im0.receiveShadow = true;
      im0.frustumCulled = false;
      im0.count = 0;
      root.add(im0);
    }

    root.add(im1);
    pools.push({
      arch,
      spec,
      list,
      im0,
      im1,
      hasLod0: !!im0,
      lod0Loading: false,
      lod0Failed: false,
    });
  }));

  lighting?.register?.(root);

  const fr = new THREE.Frustum();
  const pm = new THREE.Matrix4();
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const posV = new THREE.Vector3();
  const sclV = new THREE.Vector3();
  const yAx = new THREE.Vector3(0, 1, 0);
  const sph = new THREE.Sphere();

  let lastCamX = 1e9, lastCamZ = 1e9, lastQuat = new THREE.Quaternion();
  let lastNight = uS5Night.value;
  let dirty = true;
  let disposed = false;

  const ensurePoolLod0 = (pool) => {
    if (!pool || pool.im0 || pool.lod0Loading || pool.lod0Failed || disposed) return;
    pool.lod0Loading = true;
    loadOne(pool.spec.lod0).then((p0) => {
      if (disposed) return;
      if (!p0) {
        pool.lod0Failed = true;
        pool.lod0Loading = false;
        return;
      }
      attachS5NightWindows(p0.mat, uS5Night);
      const im0 = new THREE.InstancedMesh(p0.geo, p0.mat, pool.list.length);
      im0.name = `s5_${pool.arch}_lod0`;
      im0.castShadow = true;
      im0.receiveShadow = true;
      im0.frustumCulled = false;
      im0.count = 0;
      root.add(im0);
      lighting?.register?.(im0);
      pool.im0 = im0;
      pool.hasLod0 = true;
      pool.lod0Loading = false;
      dirty = true;
    });
  };

  const repack = () => {
    dirty = false;
    camera.updateMatrixWorld();
    fr.setFromProjectionMatrix(pm.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    const cx = camera.position.x, cz = camera.position.z;
    lastCamX = cx; lastCamZ = cz; lastQuat.copy(camera.quaternion);
    let n0 = 0, n1 = 0;
    for (const pool of pools) {
      let c0 = 0, c1 = 0;
      for (let i = 0; i < pool.list.length; i++) {
        const it = pool.list[i];
        const dx = it.cx - cx, dz = it.cz - cz;
        const d = Math.hypot(dx, dz);
        if (d > LOD1_DIST) continue;
        sph.center.set(it.cx, it.y + it.h * 0.5, it.cz);
        sph.radius = Math.max(it.w, it.d, it.h) * 0.72 + 4;
        if (!fr.intersectsSphere(sph)) continue;
        posV.set(it.cx, it.y - 0.12, it.cz);
        q.setFromAxisAngle(yAx, it.yaw);
        sclV.set(it.w, it.h, it.d);
        m.compose(posV, q, sclV);
        if (d <= LOD0_DIST) {
          if (pool.im0) pool.im0.setMatrixAt(c0++, m);
          else {
            pool.im1.setMatrixAt(c1++, m);
            ensurePoolLod0(pool);
          }
        } else {
          pool.im1.setMatrixAt(c1++, m);
        }
      }
      if (pool.im0) { pool.im0.count = c0; pool.im0.instanceMatrix.needsUpdate = true; }
      pool.im1.count = c1; pool.im1.instanceMatrix.needsUpdate = true;
      n0 += c0; n1 += c1;
    }
    stats.lod0 = n0;
    stats.lod1 = n1;
  };

  repack();
  stats.ready = true;
  let raf = 0;
  const tick = () => {
    if (disposed) return;
    const rawN = (typeof window !== 'undefined' && Number.isFinite(window.__yhNight)) ? window.__yhNight : 0;
    const nn = Math.max(0, Math.min(1, rawN));
    if (Math.abs(nn - lastNight) > 0.004) {
      lastNight = nn;
      uS5Night.value = nn;
    }
    if (dirty || Math.hypot(camera.position.x - lastCamX, camera.position.z - lastCamZ) > 16 || Math.abs(camera.quaternion.dot(lastQuat)) < 0.9994) {
      repack();
    }
    raf = requestAnimationFrame(tick);
  };
  raf = requestAnimationFrame(tick);

  const syncHeights = (fn = groundAt) => {
    if (typeof fn !== 'function') return;
    for (const p of placements) {
      const gy = fn(p.cx, p.cz);
      if (Number.isFinite(gy) && Math.abs(gy - p.y) > 0.05) p.y = gy;
    }
    dirty = true;
  };
  if (typeof window !== 'undefined') {
    window.__yhTerrain?.registerSync?.('s5_modular', (oracle) => syncHeights(oracle.sampleGround || oracle.sample));
  }

  console.log(`s5modular: mounted ${placements.length} buildings across ${pools.length} archetypes (lod0=${stats.lod0}, lod1=${stats.lod1})`);
  return {
    root,
    stats,
    repack,
    syncHeights,
    dispose() {
      disposed = true;
      if (raf) cancelAnimationFrame(raf);
      scene.remove(root);
    },
  };
}
