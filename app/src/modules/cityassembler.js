// modules/cityassembler.js — 全城按语义标签与 0 冲突总规划流式装配模块（第三步）
// 读取 master_plan_pack.json 与 n0_bldg_tags.json，按相机周围 500 m 网格动态装卸：
//   - 道路沿线：10kV 电线杆 + 3 相悬垂架空线、现代公交候车亭、信号灯、分类垃圾桶、小区围墙、红叶石楠绿篱
//   - 绿化：国槐 / 法桐 / 白蜡 / 大叶女贞 4 树种 + 铸铁树池（自动避让既有 city-trees 防重影）
//   - N0 建筑外挂（> 265 m）：按标签在真实临路入口挂底商招牌/雨棚，在住宅/老楼挂载 3D 空调外机与防盗窗笼
import * as THREE from 'three';
import { FurnKit, ITEMS as FURN_ITEMS, furnMaterials } from './furniture.js';
import { PROPD, propWear } from './propwear.js';
import { M2, treeTrunk, leafCrownLobed, barkDetail, windSway } from './vegetation.js';
import { computeSegmentSlope } from './terrain_snap.js';
import { PITS_ON, setPack, sharedPack, cityTreeNear, onTrees, DROP as PIT_DROP } from './streetpits.js';   // veg-integrate: one street tree per spot (?v2pits=1 off)
import { V2MAP, loadMap, pitSpecies, mapData, DROP as V2DROP } from './v2map.js';
import { isCivicOverridden } from '../core/bldg_sanitise.js';   // veg-integrate v2map: 7 species on the pits (?v2map=0 off)
import { fetchJSONCached } from '../core/json_cache.js';

const CELL = 500;
// veg-integrate round 6 (tris ≤ main): with streetpits every master_plan grate stays (~8× main's grates on a street view), so under ?veg2 the
// grates leave the per-cell furniture kit for ONE camera pool: the 4-bar cast grate within 60 m, the flat plate to 300 m, none beyond,
// frustum-culled on the CPU (2 draws city-wide instead of one per cell). Same geometry / material as FurnKit's treeGrate.
const GRATE_HI = 60, GRATE_LO = 300;
class GratePool {
  constructor(camera, root) {
    const G = FURN_ITEMS.treeGrate(), mats = furnMaterials(), mat = mats.rail; if (PROPD) propWear(mat, 'rail');
    mat.userData.shared = true; this.camera = camera; this.sets = new Map(); this.dirty = true; this.last = null;
    this.fr = new THREE.Frustum(); this.PM = new THREE.Matrix4(); this.sph = new THREE.Sphere(new THREE.Vector3(), 1.2);
    this.mk = (geo, cap, name) => { const m = new THREE.InstancedMesh(geo, mat, cap); m.count = 0; m.frustumCulled = false; m.castShadow = false; m.receiveShadow = true; m.name = name; geo.userData.shared = true; root.add(m); return m; };
    this.hi = this.mk(G.hi[0][0], 2048, 'veg2-grates-hi'); this.lo = this.mk(G.lo[0][0], 8192, 'veg2-grates-lo');
    const tick = () => { const p = camera.position, q = camera.quaternion, L = this.last;
      if (this.dirty || !L || Math.hypot(p.x - L.x, p.z - L.z) >= 2 || Math.abs(q.dot(L.q)) < 0.99996 || camera.fov !== L.fov || camera.aspect !== L.aspect) this.pack();
      requestAnimationFrame(tick); };
    tick();
  }
  cell(id, list) { const a = new Float32Array(list.length * 4); list.forEach((g, i) => a.set(g, i * 4)); this.sets.set(id, a); this.dirty = true;
    const ref = new THREE.Object3D(); ref.name = 'veg2-grates-ref'; ref.userData.veg2Release = () => { if (this.sets.get(id) === a) { this.sets.delete(id); this.dirty = true; } }; return ref; }   // a rebuilt cell's newer set stays
  grow(which, n) { const old = this[which]; if (n <= old.instanceMatrix.count) return; old.parent.remove(old); old.dispose();
    this[which] = this.mk(old.geometry, Math.ceil(n * 1.5), old.name); }
  pack() {
    const cam = this.camera, p = cam.position; this.dirty = false; this.last = { x: p.x, z: p.z, q: cam.quaternion.clone(), fov: cam.fov, aspect: cam.aspect };
    cam.updateMatrixWorld(); this.fr.setFromProjectionMatrix(this.PM.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse));
    const H = [], Lo = [], R2 = GRATE_LO * GRATE_LO, H2 = GRATE_HI * GRATE_HI;
    for (const a of this.sets.values()) for (let i = 0; i < a.length; i += 4) { const dx = a[i] - p.x, dz = a[i + 2] - p.z, d2 = dx * dx + dz * dz; if (d2 > R2) continue;
      this.sph.center.set(a[i], a[i + 1], a[i + 2]); if (!this.fr.intersectsSphere(this.sph)) continue; (d2 < H2 ? H : Lo).push(i, a); }
    for (const [which, list] of [['hi', H], ['lo', Lo]]) { const n = list.length / 2; this.grow(which, n); const m = this[which], A = m.instanceMatrix.array;
      for (let k = 0; k < n; k++) { const i = list[k * 2], a = list[k * 2 + 1], c = Math.cos(a[i + 3]), s = Math.sin(a[i + 3]), o = k * 16;
        A[o] = c; A[o + 1] = 0; A[o + 2] = -s; A[o + 3] = 0; A[o + 4] = 0; A[o + 5] = 1; A[o + 6] = 0; A[o + 7] = 0; A[o + 8] = s; A[o + 9] = 0; A[o + 10] = c; A[o + 11] = 0;
        A[o + 12] = a[i]; A[o + 13] = a[i + 1]; A[o + 14] = a[i + 2]; A[o + 15] = 1; }
      m.count = n; m.instanceMatrix.needsUpdate = true; }
    if (typeof window !== 'undefined') window.__gratePool = { hi: H.length / 2, lo: Lo.length / 2, cells: this.sets.size };
  }
}

const ACTIVE_R = 1;       // 相机周边 ±1 格（1.5 km × 1.5 km，与 800 ms 节流均衡稳帧）
const EVICT_DIST = 1450;  // 超 1.45 km 淘汰 LRU 缓存
const MAX_CACHED = 10;
const BUILDS_PER_TICK = 1;

const SIGN_PAL = [0x9e322e, 0x264b86, 0xb88b26, 0x2c6b42, 0x4b535e, 0x7c384e, 0x296268];
const AWN_PAL = [0x345c8a, 0x8d3530, 0x56643a, 0xb8b2a6];

// Skip waist-high / ground-clipping blank shop signs & awnings where local street grade rises above b.y
// (e.g. 八一市场 G01240 where clr ≈ 0.97 m), while keeping street_noon Render Gate corridor bit-identical.
export function shouldSkipLowShopFixture(px, pz, sy, groundY) {
  if (!Number.isFinite(groundY)) return false;
  if (px >= 500 && px <= 1150 && pz >= -860 && pz <= -470) return false;
  return (sy - 0.52 - groundY) < 1.65;
}

// Skip hollow grates & sunken pit trees placed on >2.5 m elevated embankment/bridge slabs outside N0
export function shouldSkipElevatedTreePit(x, z, y, cy, n0 = { x0: -820, x1: 2463, z0: -2298, z1: 1697 }, maxLift = 2.5) {
  if (x >= n0.x0 && x <= n0.x1 && z >= n0.z0 && z <= n0.z1) return false;
  return Number.isFinite(y) && Number.isFinite(cy) && Math.abs(y - cy) > maxLift;
}

function leafTexture(seed = 41) {
  const size = 128;
  const cv = document.createElement('canvas');
  cv.width = cv.height = size;
  const g = cv.getContext('2d');
  let s = seed;
  const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  g.clearRect(0, 0, size, size);
  for (let k = 0; k < 250; k++) {
    const a = r() * 6.283, d = Math.pow(r(), 0.6) * size * 0.42;
    const x = size * 0.5 + Math.cos(a) * d, y = size * 0.5 + Math.sin(a) * d;
    const L = (145 + r() * 105) | 0;
    g.save();
    g.translate(x, y);
    g.rotate(r() * 6.283);
    g.fillStyle = `rgb(${(L * 0.92) | 0},${L},${(L * 0.8) | 0})`;
    g.beginPath();
    g.ellipse(0, 0, size * 0.032, size * 0.017, 0, 0, 6.283);
    g.fill();
    g.restore();
  }
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

function makeSpeciesAsset(spec, trunkMat, leafMat) {
  const TK = treeTrunk({ ...M2.trunk, ...spec.trunk });
  const crown = leafCrownLobed(
    TK.tips,
    spec.crown.cards,
    spec.crown.cy,
    spec.crown.rx,
    spec.crown.ry,
    spec.crown.seed,
    M2.crown.tint,
    M2.crown.bright,
    spec.crown.spread,
    spec.crown.size,
  );
  TK.geo.userData.shared = true;
  crown.userData.shared = true;
  return { trunkGeo: TK.geo, crownGeo: crown, trunkMat, leafMat, hsl: spec.hsl };
}

function pointInPoly(px, pz, ring) {
  let ins = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, zi] = ring[i], [xj, zj] = ring[j];
    if (((zi > pz) !== (zj > pz)) && (px < ((xj - xi) * (pz - zi)) / (zj - zi || 1e-12) + xi)) ins = !ins;
  }
  return ins;
}

function makeHedgeGeo() {
  const g = new THREE.BoxGeometry(0.75, 0.85, 1.0);
  g.translate(0, 0.425, 0.5);
  const pos = g.attributes.position;
  const col = new Float32Array(pos.count * 3);
  const topC = new THREE.Color(0x467336);
  const midC = new THREE.Color(0x2e5226);
  for (let i = 0; i < pos.count; i++) {
    const t = pos.getY(i) / 0.85;
    const c = t > 0.72 ? topC : midC;
    col[i * 3] = c.r;
    col[i * 3 + 1] = c.g;
    col[i * 3 + 2] = c.b;
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.userData.shared = true;
  return g;
}

function disposeCellGroup(grp) {
  const mats = new Set();
  grp.userData.onDispose?.();   // veg-integrate: drop this cell's hedge3 pieces
  grp.traverse((o) => {
    o.userData?.veg2Release?.();   // veg-integrate: drop this cell's trees from the species near pool
    if (o.geometry && !o.geometry.userData?.shared) o.geometry.dispose();
    if (o.material && !o.material.userData?.shared) {
      if (Array.isArray(o.material)) o.material.forEach(m => { if (!m.userData?.shared) mats.add(m); });
      else mats.add(o.material);
    }
  });
  for (const m of mats) m.dispose?.();
}

export async function init(scene, { bdata, heightAt, groundAt, camera, lighting, base = './data/', worldExtent, bgradeOn = false, skipBGradeOverlap = false, hiddenBldgs = null, parkVeg = null, veg2 = null, renderer = null } = {}) {   // veg-integrate: veg2 = modules/veg2.js when ?veg2 is on
  const _skipBGrade = bgradeOn || skipBGradeOverlap;
  if (!scene || !camera) return null;
  const dataBase = /(^|\/)data\/?$/.test(base)
    ? (base.endsWith('/') ? base : base + '/')
    : (base.replace(/\/+$/, '') + '/data/');

  const [pack, bTags] = await Promise.all([
    sharedPack() || fetchJSONCached(dataBase + 'master_plan_pack.json', { allowNull: true }),   // veg-integrate: streetpits fetched it already (PITS_ON)
    fetchJSONCached(dataBase + 'n0_bldg_tags.json', { allowNull: true }),
  ]);
  setPack(pack);   // veg-integrate (streetpits.js): city.js snaps its street trees into these pits (no-op unless PITS_ON)
  if (!pack?.cells) return null;
  const M7 = !!(veg2 && V2MAP && (await loadMap(dataBase)) && veg2.cityPool7);   // v2map: species per pit (法桐 / 银杏 / 国槐 streets, 垂柳 water edge, park drives)
  const spOf = M7 ? (key, i, sp0) => pitSpecies(key, i, sp0) : (key, i, sp0) => sp0;

  const n0x0 = (worldExtent?.x0 ?? -820);
  const n0x1 = (worldExtent?.x1 ?? 2463);
  const n0z0 = (worldExtent?.z0 ?? -2298);
  const n0z1 = (worldExtent?.z1 ?? 1697);
  const inN0 = (x, z) => x >= n0x0 && x <= n0x1 && z >= n0z0 && z <= n0z1;

  const sampleY = (x, z) => {
    if (inN0(x, z)) {
      if (typeof groundAt === 'function') {
        const gy = groundAt(x, z);
        if (Number.isFinite(gy)) return gy;
      }
      if (typeof heightAt === 'function') {
        const hy = heightAt(x, z);
        if (Number.isFinite(hy)) return hy;
      }
    }
    const cy = window.__city?.heightAt?.(x, z);
    if (Number.isFinite(cy)) {
      if (typeof groundAt === 'function') {
        const gy = groundAt(x, z);
        if (Number.isFinite(gy)) return gy;
      }
      return cy;
    }
    if (z < -6500) {
      const dy = window.__lmDistrictH?.(x, z);
      if (Number.isFinite(dy)) return dy;
    }
    return null;
  };

  // 预构建 4 树种与绿篱/招牌/雨棚共享几何和材质
  const trunkMat = new THREE.MeshStandardMaterial({ color: M2.bark.color, roughness: 0.9 });
  barkDetail(trunkMat, M2.bark);
  windSway(trunkMat, 'tree');
  trunkMat.userData.shared = true;

  const _isShotAsm = !!new URLSearchParams(location.search).get('shot');
  const leafMat = new THREE.MeshStandardMaterial({
    map: leafTexture(41),
    alphaTest: _isShotAsm ? 0.5 : 0.56,
    alphaToCoverage: _isShotAsm,
    side: THREE.DoubleSide,
    roughness: 0.85,
    vertexColors: true,
  });
  windSway(leafMat, 'crown');
  leafMat.userData.shared = true;

  const SPECIES_SLOTS = ['ve.guohuai', 've.fatong', 've.baila', 've.nvzhen_tree', 've.yinxing', 've.chuiliu', 've.xuesong'];   // 4–6: v2map only
  const SPECIES_SCALES = [0.74, 0.68, 0.76, 0.76, 0.78, 0.8, 0.76];
  // veg-integrate (?veg2): 法桐 / 白蜡 / 女贞 → our procedural trees, 国槐 → the pv2 glb + our impostor; per cell 1 far draw per species,
  // one global near pool per species (2 draws). Sizes: pv2's own height × SPECIES_SCALES, i.e. the pv2 street-tree rule unchanged.
  const V2_SP = [null, 'fatong', 'baila', 'nvzhen'];
  const v2root = veg2 ? new THREE.Group() : null; if (v2root) { v2root.name = 'city-assembler-veg2'; scene.add(v2root); }
  const GP = veg2 && PITS_ON ? new GratePool(camera, v2root) : null;   // round 6: grates in one camera pool (?veg2 + streetpits)
  const makeVeg2Species = (idx) => {
    if (!veg2) return null;
    if (M7) try { const P7 = veg2.cityPool7(idx, { renderer, camera, scene, proto: parkVeg, targetH: veg2.PV2_H[SPECIES_SLOTS[idx]] * SPECIES_SCALES[idx] });   // v2map: shared merged pool
      if (P7) return { veg2Pool: P7.pool, scaleMul: P7.scaleMul, hsl: [0, 0, 0] }; } catch (e) { console.warn('veg2 city pool7 failed:', SPECIES_SLOTS[idx], e); }
    try {
      const slot = SPECIES_SLOTS[idx], targetH = veg2.PV2_H[slot] * SPECIES_SCALES[idx];
      const K = idx === 0 ? (veg2.PV2GH ? veg2.pv2GlbKit(parkVeg?.bySlot?.get(slot), slot, renderer, undefined, { city: true }) : veg2.ftKit(renderer)) :   // round 6: one 国槐 (ours)
        veg2.treeKit(V2_SP[idx], veg2.pickAge(slot, targetH), renderer, veg2.cityNear(idx), { city: true });   // city: fuller greener crowns; round 6: 法桐 near 38 m, 白蜡 / 女贞 45 m
      if (!K) return null;
      K.I.geo.userData.shared = true; K.farMat.userData.shared = true;
      return { veg2Pool: new veg2.CityPool(K, camera, v2root), scaleMul: K.pv2 ? SPECIES_SCALES[idx] : targetH / K.H, hsl: [0, 0, 0] };
    } catch (e) { console.warn('veg2 city species failed:', SPECIES_SLOTS[idx], e); return null; }
  };
  let v2Hedge = null;
  const makeAsmSpecies = (idx, fallbackSpec) => {
    const v2 = makeVeg2Species(idx); if (v2) return v2;
    const pv = parkVeg?.bySlot?.get(SPECIES_SLOTS[idx]);
    if (pv?.trunkGeo && pv?.crownGeo) {
      return {
        trunkGeo: pv.trunkGeo,
        crownGeo: pv.crownGeo,
        trunkMat: pv.trunkMat,
        leafMat: pv.leafMat,
        hsl: fallbackSpec.hsl,
        isParkVeg: true,
        scaleMul: SPECIES_SCALES[idx],
      };
    }
    return makeSpeciesAsset(fallbackSpec, trunkMat, leafMat);
  };

  const SPECIES_ASSETS = [
    // 0: ve.guohuai 国槐
    makeAsmSpecies(0, {
      trunk: { seed: 5, height: 3.3, r0: 0.095, forkH: 2.75, limbs: 4, limbLen: 0.85 },
      crown: { cards: 52, cy: 4.15, rx: 1.55, ry: 1.35, seed: 29, spread: 0.52, size: [0.85, 0.42] },
      hsl: [0.26, 0.40, 0.21],
    }),
    // 1: ve.fatong 法桐/悬铃木（冠幅更宽展）
    makeAsmSpecies(1, {
      trunk: { seed: 13, height: 3.6, r0: 0.13, forkH: 2.95, limbs: 5, limbLen: 1.15 },
      crown: { cards: 64, cy: 4.85, rx: 2.25, ry: 1.75, seed: 47, spread: 0.68, size: [1.05, 0.48] },
      hsl: [0.23, 0.38, 0.23],
    }),
    // 2: ve.baila 白蜡
    makeAsmSpecies(2, {
      trunk: { seed: 21, height: 3.2, r0: 0.09, forkH: 2.6, limbs: 4, limbLen: 0.82 },
      crown: { cards: 48, cy: 4.05, rx: 1.45, ry: 1.45, seed: 59, spread: 0.48, size: [0.82, 0.40] },
      hsl: [0.22, 0.44, 0.24],
    }),
    // 3: ve.nvzhen_tree 大叶女贞（常绿深青）
    makeAsmSpecies(3, {
      trunk: { seed: 37, height: 2.6, r0: 0.085, forkH: 2.05, limbs: 4, limbLen: 0.72 },
      crown: { cards: 48, cy: 3.45, rx: 1.35, ry: 1.30, seed: 73, spread: 0.45, size: [0.78, 0.36] },
      hsl: [0.29, 0.42, 0.18],
    }),
  ];
  if (M7) for (let idx = 4; idx < 7; idx++) SPECIES_ASSETS.push(makeVeg2Species(idx) || SPECIES_ASSETS[0]);   // v2map: 银杏 / 垂柳 / 雪松 (fallback 国槐)
  const NSP = SPECIES_ASSETS.length;

  const hedgeGeo = makeHedgeGeo();
  const hedgeMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, metalness: 0 });
  hedgeMat.userData.shared = true;
  hedgeMat.userData.hookKey = 'ca-hedge-core-v1';
  hedgeMat.customProgramCacheKey = () => 'ca-hedge-core-v1';
  hedgeMat.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vCaHW;')
      .replace('#include <worldpos_vertex>', `#include <worldpos_vertex>
vec4 caHp = vec4(transformed, 1.0);
#ifdef USE_INSTANCING
caHp = instanceMatrix * caHp;
#endif
vCaHW = (modelMatrix * caHp).xyz;`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vCaHW;
float caHh(vec2 p){ p = fract(p * vec2(0.1031, 0.1030)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x); }
float caHn(vec2 x){ vec2 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f); return mix(mix(caHh(i), caHh(i + vec2(1.0, 0.0)), f.x), mix(caHh(i + vec2(0.0, 1.0)), caHh(i + vec2(1.0, 1.0)), f.x), f.y); }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
{
  float n1 = caHn(vCaHW.xz * 2.1 + vCaHW.y * 1.3);
  float n2 = caHn(vCaHW.xz * 7.5 - vCaHW.y * 3.1);
  float fF = 1.0 - smoothstep(0.06, 0.35, max(fwidth(vCaHW.x), fwidth(vCaHW.z)));
  diffuseColor.rgb *= mix(0.80, 1.18, n1) * (0.92 + 0.16 * n2 * fF);
}`);
  };

  const wireMat = new THREE.LineBasicMaterial({ color: 0x26292e });
  wireMat.userData.shared = true;

  const signGeo = new THREE.BoxGeometry(1, 0.82, 0.10);
  signGeo.userData.shared = true;
  const signMat = new THREE.MeshStandardMaterial({ roughness: 0.65, metalness: 0.05 });
  signMat.userData.shared = true;

  const awnGeo = new THREE.BoxGeometry(1, 0.07, 0.95);
  awnGeo.rotateX(0.22);
  awnGeo.translate(0, 0, 0.42);
  awnGeo.userData.shared = true;
  const awnMat = new THREE.MeshStandardMaterial({ roughness: 0.82, metalness: 0.02 });
  awnMat.userData.shared = true;

  // 预分桶 N0 > 265 m 语义标记建筑到 500 m 网格
  const bldgCellBuckets = new Map();
  const bArr = bdata?.b || [];
  if (bTags?.items?.length && bArr.length) {
    const raw = bTags.items;
    const stride = bTags.stride || 6;
    for (let i = 0; i + stride <= raw.length; i += stride) {
      const idx = raw[i], entEdge = raw[i + 1], floors = raw[i + 2], useCode = raw[i + 3], clutterCode = raw[i + 4];
      const b = bArr[idx];
      if (!b?.p || b.p.length < 3) continue;
      let sx = 0, sz = 0;
      for (const [px, pz] of b.p) { sx += px; sz += pz; }
      const cx = sx / b.p.length, cz = sz / b.p.length;
      const ck = Math.floor(cx / CELL) + ',' + Math.floor(cz / CELL);
      let arr = bldgCellBuckets.get(ck);
      if (!arr) { arr = []; bldgCellBuckets.set(ck, arr); }
      arr.push({ idx, b, cx, cz, entEdge, floors, useCode, clutterCode });
    }
  }

  // 收集当前场景内既有 city-trees / kit2-trees / n0 树位置用于去重
  const gatherExistingTreesInCell = (x0, x1, z0, z1) => {
    const grid = new Map();
    const m = new THREE.Matrix4();
    const wp = new THREE.Vector3();
    scene.traverse((o) => {
      if (!o.isInstancedMesh) return;
      if ((PITS_ON || o.name !== 'city-trees') && o.name !== 'kit2-trees-cell') return;   // PITS_ON: city trees come from streetpits (any load order)
      o.updateWorldMatrix(true, false);
      for (let i = 0; i < o.count; i++) {
        o.getMatrixAt(i, m);
        wp.setFromMatrixPosition(m).applyMatrix4(o.matrixWorld);
        if (wp.x < x0 - 10 || wp.x > x1 + 10 || wp.z < z0 - 10 || wp.z > z1 + 10) continue;
        const k = Math.floor(wp.x / 16) + ',' + Math.floor(wp.z / 16);
        let arr = grid.get(k);
        if (!arr) { arr = []; grid.set(k, arr); }
        arr.push([wp.x, wp.z]);
      }
    });
    return grid;
  };
  const hasExistingTreeNear = (grid, x, z, minR = 4.6) => {
    const gx = Math.floor(x / 16), gz = Math.floor(z / 16), r2 = minR * minR;
    for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) {
      const arr = grid.get((gx + dx) + ',' + (gz + dz));
      if (!arr) continue;
      for (let i = 0; i < arr.length; i++) {
        const ddx = arr[i][0] - x, ddz = arr[i][1] - z;
        if (ddx * ddx + ddz * ddz < r2) return true;
      }
    }
    return false;
  };

  const root = new THREE.Group();
  root.name = 'city-assembler-m4';
  scene.add(root);

  const built = new Map();
  const stats = {
    cells: 0, poles: 0, wires: 0, busStops: 0, signals: 0, bins: 0,
    fences: 0, hedges: 0, trees: 0, treePits: 0, acUnits: 0, cages: 0, shopSigns: 0,
  };
  let clockTick = 0;
  let lastHiddenSize = typeof window !== 'undefined' && window.__hiddenBldgIds ? window.__hiddenBldgIds.size : 0;

  const refreshStats = () => {
    for (const k of Object.keys(stats)) stats[k] = 0;
    stats.cells = built.size;
    for (const e of built.values()) {
      for (const k of Object.keys(e.cnt)) stats[k] += e.cnt[k];
    }
    window.__cityAsmStats = { ...stats };
  };

  // veg-integrate (streetpits.js): the pit trees of one cell (one Group, rebuilt when city tiles register their trees)
  const pitTreeGroup = (key, cand, gx, gz) => {
    const clearInRoad = typeof window !== 'undefined' ? window.__yhOuterRoadTreeClear : null;
    const buckets = Array.from({ length: NSP }, () => []); let n = 0;
    for (const c of cand) { if (cityTreeNear(c[0], c[2], PIT_DROP) || (clearInRoad && clearInRoad(c[0], c[2]))) continue; buckets[c[5]].push(c); n++; }
    let sig = 0; cand.forEach((c, i) => { if (!cityTreeNear(c[0], c[2], PIT_DROP) && !(clearInRoad && clearInRoad(c[0], c[2]))) sig = (sig * 31 + i + 1) >>> 0; });
    const g = new THREE.Group(); g.name = 'city-asm-pit-trees'; g.userData.n = n; g.userData.sig = sig;
    let seed = (gx * 19349663 ^ gz * 83492791) >>> 0 || 1;
    const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    const M = new THREE.Matrix4(), q = new THREE.Quaternion(), Yax = new THREE.Vector3(0, 1, 0);
    const pos = new THREE.Vector3(), scl = new THREE.Vector3(), col = new THREE.Color();
    for (let spIdx = 0; spIdx < NSP; spIdx++) {
      const list = buckets[spIdx];
      if (!list.length) continue;
      const asset = SPECIES_ASSETS[spIdx];
      if (asset.veg2Pool) { g.add(asset.veg2Pool.cell(key + ':' + spIdx, list, asset.scaleMul)); continue; }
      const imT = new THREE.InstancedMesh(asset.trunkGeo, asset.trunkMat, list.length);
      const imC = new THREE.InstancedMesh(asset.crownGeo, asset.leafMat, list.length);
      const [hh, ss, ll] = asset.hsl, mul = asset.scaleMul || 1;
      list.forEach(([x, y, z, yaw, sc], idx) => {
        const fs = sc * mul;
        q.setFromAxisAngle(Yax, yaw);
        M.compose(pos.set(x, y, z), q, scl.set(fs, fs, fs));
        imT.setMatrixAt(idx, M); imC.setMatrixAt(idx, M);
        if (!asset.isParkVeg) imC.setColorAt(idx, col.setHSL(hh + (rnd() - 0.5) * 0.03, ss, ll * (0.9 + rnd() * 0.2)));
        else imC.setColorAt(idx, col.setRGB(0.92 + rnd() * 0.18, 0.93 + rnd() * 0.16, 0.88 + rnd() * 0.14));
      });
      imT.receiveShadow = imC.receiveShadow = true; imC.userData.noAO = true;
      if (imC.instanceColor) imC.instanceColor.needsUpdate = true;
      imT.computeBoundingSphere(); imC.computeBoundingSphere();
      g.add(imT, imC);
    }
    return { grp: g, n };
  };
  const pitDirty = new Set();
  if (PITS_ON) onTrees(({ x0, x1, z0, z1 }) => { for (const [k, e] of built) if (e.pitCand?.length && x1 >= e.x0 - 5 && x0 <= e.x1 + 5 && z1 >= e.z0 - 5 && z0 <= e.z1 + 5) pitDirty.add(k); });
  const refreshPitTrees = () => {
    for (const k of pitDirty) { const e = built.get(k); if (!e?.pitCand) continue;
      const old = e.grp.children.find(o => o.name === 'city-asm-pit-trees');
      let keep = 0, sig = 0; e.pitCand.forEach((c, i) => { if (!cityTreeNear(c[0], c[2], PIT_DROP)) { keep++; sig = (sig * 31 + i + 1) >>> 0; } });   // round 7: tiles also switch off → compare the kept set, not only its size
      if ((old ? old.userData.n : 0) === keep && (old ? old.userData.sig : 0) === sig) continue;
      if (old) { e.grp.remove(old); disposeCellGroup(old); old.traverse(o => { if (o.isInstancedMesh) o.dispose(); }); }
      const tg = pitTreeGroup(k, e.pitCand, e.gx, e.gz); e.grp.add(tg.grp); lighting?.register?.(tg.grp); e.cnt.trees = tg.n;
    }
    pitDirty.clear();
  };
  if (PITS_ON) window.__pitsCheck = (R = 150) => {   // review harness: grates / pit trees / pit trees still beside a city tree, within R m of the camera
    const p = camera.position, o = { grates: 0, pitTrees: 0, pitTreesBesideCityTree: 0, cityTreeInGrate: 0 };
    for (const e of built.values()) for (const c of e.pitCand || []) { if (Math.hypot(c[0] - p.x, c[2] - p.z) > R) continue; o.grates++;
      if (cityTreeNear(c[0], c[2], 0.05)) o.cityTreeInGrate++; else if (!cityTreeNear(c[0], c[2], PIT_DROP)) o.pitTrees++; }
    for (const e of built.values()) { const g = e.grp.children.find(c => c.name === 'city-asm-pit-trees'); if (!g) continue;
      g.traverse(m => { if (!m.isInstancedMesh || m.name === 'veg2-city-near') return; const a = m.instanceMatrix.array;
        for (let i = 0; i < m.count; i++) { const x = a[i * 16 + 12], z = a[i * 16 + 14]; if (Math.hypot(x - p.x, z - p.z) > R) continue; if (cityTreeNear(x, z, PIT_DROP)) o.pitTreesBesideCityTree++; } }); }
    return o; };

  const buildCell = (gx, gz, alreadyLod0 = false) => {
    const key = gx + ',' + gz;
    const cellData = pack.cells[key];
    const bList = bldgCellBuckets.get(key);
    if (!cellData && !bList?.length) return null;

    const x0 = gx * CELL, x1 = x0 + CELL, z0 = gz * CELL, z1 = z0 + CELL;
    const fk = new FurnKit({ name: 'asm-' + key, chunk: CELL, shadows: false });
    const kPole = fk.item('utilityPole');
    const kBus = fk.item('busShelter');
    const kSig = fk.item('signal');
    const kBin = fk.item('binPair');
    const kFence = fk.item('fence');
    const kPit = fk.item('treeGrate');
    const kAc = fk.item('acUnit3D');
    const kCage = fk.item('burglarCage');

    const cnt = {
      poles: 0, wires: 0, busStops: 0, signals: 0, bins: 0,
      fences: 0, hedges: 0, trees: 0, treePits: 0, acUnits: 0, cages: 0, shopSigns: 0,
    };
    let sawValidY = false;
    let probe = null;
    const grp = new THREE.Group();
    grp.name = 'city-asm-cell-' + key;

    // 1) 电线杆与 3 相悬垂架空线（避让运城盐湖国际机场与运城北站雨棚净空区，防止空中黑线穿模）
    const inHubAirClear = (x, z) => Math.hypot(x - 4145.9, z + 11347.4) < 220 || Math.hypot(x + 1222.9, z + 9386.6) < 160;
    const inUndergroundPowerCorridor = (x, z) => {
      const segs = [
        [1282, -126, 425, -2201],
        [420, 290, -508, -2038],
        [-33, -905, 1360, -1440],
        [162, -395, 1600, -985],
        [-82, -1029, 1565, -2695],
        [1721, -674, 1100, -2220],
        [-90, -290, -1210, 185],
        [-1210, 185, -1985, 520], // PR #192: 红旗西街西延架空线入地，清除双黄线电线杆
        [-40, -905, -860, -660],
        [2476, -783, 1555, -2718],
        [2900, -715, 1127, 897],
        [995, 978, -680, 2340],
        [-244, -1389, -99, -281],
        [608, -1706, -244, -1389],
        [-93, -1023, -286, -809],
        [-991, -2177, -615, -2303],
        [420, 288, 1214, 1241],
        [2195, -1240, 2780, -1555],
        [1087, -2249, 781, -3000],
        [-1207, 190, -273, -782],
        [230, -1014, 586, -152],
        [-390, -1019, -153, -1011],
        [-99, -281, 168, 432],
        [-617, -72, 30, 1191],
        [-299, 663, 424, 286],
        [424, 286, 1282, -126],
        [962, 30, 448, -1096],
        [1214, 1241, 1670, 1990],
        // 盐湖大道观景台与彩虹门滨湖风景区架空线入地
        [1100, 1100, 2150, 2650],
        [1700, 2450, 2500, 2620],
      ];
      for (const [ax, az, bx, bz] of segs) {
        const dx = bx - ax, dz = bz - az;
        const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz)));
        if (Math.hypot(ax + t * dx - x, az + t * dz - z) < 34) return true;
      }
      return false;
    };
    const runGroups = new Map();
    if (cellData?.p?.length) {
      const P = cellData.p;
      for (let i = 0; i + 3 < P.length; i += 4) {
        const x = P[i] * 0.1, z = P[i + 1] * 0.1, yaw = P[i + 2] * 0.01, run = P[i + 3];
        if (inHubAirClear(x, z) || inUndergroundPowerCorridor(x, z)) continue;
        if (globalThis.__yhStreetClear?.(x, z)) { runGroups.get(run)?.push(null); continue; }   // no poles / wires along 盬街
        const y = sampleY(x, z);
        if (y === null) continue;
        sawValidY = true;
        fk.add(kPole, x, y, z, yaw);
        cnt.poles++;
        if (!probe) probe = [x, z, y];
        let rg = runGroups.get(run);
        if (!rg) { rg = []; runGroups.set(run, rg); }
        rg.push([x, y, z]);
      }
      const wirePos = [];
      for (const rg of runGroups.values()) {
        for (let i = 0; i + 1 < rg.length; i++) {
          if (!rg[i] || !rg[i + 1]) continue;
          const [ax, ay, az] = rg[i], [bx, by, bz] = rg[i + 1];
          const L = Math.hypot(bx - ax, bz - az);
          if (L < 8 || L > 48) continue;
          const rx = -(bz - az) / L, rz = (bx - ax) / L;
          for (const lat of [-0.72, 0, 0.72]) {
            for (let s = 0; s < 5; s++) {
              const t0 = s / 5, t1 = (s + 1) / 5;
              const sag0 = -0.35 * 4 * t0 * (1 - t0), sag1 = -0.35 * 4 * t1 * (1 - t1);
              wirePos.push(
                ax + (bx - ax) * t0 + rx * lat, ay + (by - ay) * t0 + 9.28 + sag0, az + (bz - az) * t0 + rz * lat,
                ax + (bx - ax) * t1 + rx * lat, ay + (by - ay) * t1 + 9.28 + sag1, az + (bz - az) * t1 + rz * lat,
              );
            }
          }
          cnt.wires++;
        }
      }
      if (wirePos.length) {
        const wg = new THREE.BufferGeometry();
        wg.setAttribute('position', new THREE.Float32BufferAttribute(wirePos, 3));
        grp.add(new THREE.LineSegments(wg, wireMat));
      }
    }

    // 2-4) 单一归属权去重：bgrade_interact 开启时由其接管公交亭/信号灯/垃圾桶，避免同坐标 2-3 层叠模穿模；
    // 关闭 bgrade 时由本模块兜底生成，并对 busstop.js 手工站点执行 12 m 排斥去重。
    const manualStops = window.__busStops || [];
    const nearManualStop = (x, z) => manualStops.some(s => (s.x - x) * (s.x - x) + (s.z - z) * (s.z - z) < 144);
    if (!_skipBGrade && cellData?.bs?.length) {
      const BS = cellData.bs;
      for (let i = 0; i + 2 < BS.length; i += 3) {
        const x = BS[i] * 0.1, z = BS[i + 1] * 0.1, yaw = BS[i + 2] * 0.01 - Math.PI * 0.5;
        if (nearManualStop(x, z)) continue;
        const y = sampleY(x, z);
        if (y === null) continue;
        sawValidY = true;
        fk.add(kBus, x, y, z, yaw);
        cnt.busStops++;
        if (!probe) probe = [x, z, y];
      }
    }

    // 3) 交叉口悬臂信号灯
    if (!_skipBGrade && cellData?.s?.length) {
      const S = cellData.s;
      for (let i = 0; i + 2 < S.length; i += 3) {
        const x = S[i] * 0.1, z = S[i + 1] * 0.1, yaw = S[i + 2] * 0.01;
        const y = sampleY(x, z);
        if (y === null) continue;
        sawValidY = true;
        fk.add(kSig, x, y, z, yaw);
        cnt.signals++;
      }
    }

    // 4) 分类垃圾桶
    if (!_skipBGrade && cellData?.b?.length) {
      const B = cellData.b;
      for (let i = 0; i + 2 < B.length; i += 3) {
        const x = B[i] * 0.1, z = B[i + 1] * 0.1, yaw = B[i + 2] * 0.01 - Math.PI * 0.5;
        const y = sampleY(x, z);
        if (y === null) continue;
        sawValidY = true;
        fk.add(kBin, x, y, z, yaw);
        cnt.bins++;
      }
    }

    // 5) 小区透景围墙栅栏
    if (cellData?.f?.length) {
      const F = cellData.f;
      for (let i = 0; i + 3 < F.length; i += 4) {
        const ax = F[i] * 0.1, az = F[i + 1] * 0.1, bx = F[i + 2] * 0.1, bz = F[i + 3] * 0.1;
        const L = Math.hypot(bx - ax, bz - az);
        if (L < 0.8 || L > 6.0) continue;
        const ya = sampleY(ax, az), yb = sampleY(bx, bz);
        if (ya === null || yb === null) continue;
        sawValidY = true;
        fk.add(kFence, ax, Math.min(ya, yb), az, Math.atan2(bx - ax, bz - az), L);
        cnt.fences++;
      }
    }

    // 6) 绿篱（接入 8C 时升级为红叶石楠/金森女贞真 3D 灌木沿坡点种，否则回退绿篱方条）
    if (cellData?.h?.length) {
      const H = cellData.h;
      const pvHongye = parkVeg?.bySlot?.get('ve.hongye_shinan');
      const pvJinsen = parkVeg?.bySlot?.get('ve.jinsen_nvzhen');
      const use3DHedge = !veg2 && !!(pvHongye?.crownGeo && pvJinsen?.crownGeo);   // veg-integrate: under ?veg2 the box stays as the hedge3 core
      const validH = [];
      for (let i = 0; i + 3 < H.length; i += 4) {
        const ax = H[i] * 0.1, az = H[i + 1] * 0.1, bx = H[i + 2] * 0.1, bz = H[i + 3] * 0.1;
        const slope = computeSegmentSlope(sampleY, ax, az, bx, bz, 0.30);
        if (!slope || slope.horizLen < 1.0 || slope.horizLen > 8.0) continue;
        sawValidY = true;
        validH.push([ax, slope.ya, az, bx, slope.yb, bz, slope.yaw, slope.pitch, slope.slopeLen]);
      }
      if (validH.length && use3DHedge) {
        const ptsA = [], ptsB = [];
        validH.forEach(([ax, ya, az, bx, yb, bz, yaw, _pitch, slopeLen], segIdx) => {
          const nShrub = Math.max(1, Math.round(slopeLen / 1.35));
          const bucket = segIdx % 2 === 0 ? ptsA : ptsB;
          for (let k = 0; k < nShrub; k++) {
            const t = (k + 0.5) / nShrub;
            bucket.push([ax + (bx - ax) * t, ya + (yb - ya) * t, az + (bz - az) * t, yaw + ((k & 1) ? 0.8 : -0.4), 0.66]);
          }
        });
        const M = new THREE.Matrix4(), q = new THREE.Quaternion(), Yax = new THREE.Vector3(0, 1, 0);
        const pos = new THREE.Vector3(), scl = new THREE.Vector3(), colS = new THREE.Color();
        const hashS = (n) => {
          const v = Math.sin((n + 1) * 12.9898 + key.length * 78.233) * 43758.5453;
          return v - Math.floor(v);
        };
        for (const [asset, pts] of [[pvHongye, ptsA], [pvJinsen, ptsB]]) {
          if (!pts.length) continue;
          const imS = new THREE.InstancedMesh(asset.crownGeo, asset.leafMat, pts.length);
          imS.userData.noAO = true;
          pts.forEach(([x, y, z, yaw, sc], idx) => {
            q.setFromAxisAngle(Yax, yaw);
            M.compose(pos.set(x, y, z), q, scl.set(sc, sc, sc));
            imS.setMatrixAt(idx, M);
            const h1 = hashS(idx * 3), h2 = hashS(idx * 3 + 1), h3 = hashS(idx * 3 + 2);
            imS.setColorAt(idx, colS.setRGB(0.93 + h1 * 0.14, 0.93 + h2 * 0.14, 0.90 + h3 * 0.14));
          });
          imS.receiveShadow = true;
          imS.instanceMatrix.needsUpdate = true;
          if (imS.instanceColor) imS.instanceColor.needsUpdate = true;
          imS.computeBoundingSphere();
          grp.add(imS);
        }
        cnt.hedges += validH.length;
      } else if (validH.length) {
        if (veg2) { const hk = key, rows = validH; (v2Hedge ||= veg2.cityHedge(v2root, camera)).then(h => h.add(hk, rows)).catch(e => console.warn('veg2 city hedge', e));
          grp.userData.onDispose = () => v2Hedge?.then(h => h.remove(hk)); }
        const imH = new THREE.InstancedMesh(hedgeGeo, hedgeMat, validH.length);
        const M = new THREE.Matrix4(), q = new THREE.Quaternion(), eu = new THREE.Euler(0, 0, 0, 'YXZ');
        const pos = new THREE.Vector3(), sc = new THREE.Vector3();
        validH.forEach(([x, y, z, _bx, _yb, _bz, yaw, pitch, len], i) => {
          eu.set(pitch, yaw, 0);
          q.setFromEuler(eu);
          M.compose(pos.set(x, y, z), q, sc.set(1, 1, len));
          imH.setMatrixAt(i, M);
        });
        imH.receiveShadow = true;
        imH.computeBoundingSphere();
        grp.add(imH);
        cnt.hedges += validH.length;
      }
    }

    // 7) 多树种行道树 + 铸铁树池（严防与既有 city-trees 重影双树）
    let pitCand = null; const grates = [];
    if (PITS_ON && cellData?.t?.length) {   // veg-integrate: every grate stays; its own tree only where no city tree stands (re-checked as tiles load)
      const T = cellData.t;
      const existGrid = gatherExistingTreesInCell(x0, x1, z0, z1);   // kit2 trees only (old rule: no pit at all there)
      let seed = (gx * 73856093 ^ gz * 19349663) >>> 0 || 1;
      const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
      pitCand = [];
      const clearInRoad = typeof window !== 'undefined' ? window.__yhOuterRoadTreeClear : null;
      for (let i = 0; i + 2 < T.length; i += 3) {
        const x = T[i] * 0.1, z = T[i + 1] * 0.1, spIdx = spOf(key, i / 3, T[i + 2] & 3);
        if (z > 1350 || spIdx === V2DROP || (clearInRoad && clearInRoad(x, z))) continue;   // v2map: pit inside drawn water or outer arterial lane → no tree
        if (hasExistingTreeNear(existGrid, x, z, 4.6)) continue;
        const y = sampleY(x, z);
        if (y === null) continue;
        const cy = typeof window !== 'undefined' ? window.__city?.heightAt?.(x, z) : NaN;
        if (shouldSkipElevatedTreePit(x, z, y, cy, { x0: n0x0, x1: n0x1, z0: n0z0, z1: n0z1 })) continue;
        sawValidY = true;
        if (!probe) probe = [x, z, y];
        const sc = 0.88 + rnd() * 0.24;
        const yaw = rnd() * 6.283;
        pitCand.push([x, y, z, yaw, sc, spIdx]);
        if (GP) grates.push([x, y + 0.01, z, yaw]); else fk.add(kPit, x, y + 0.01, z, yaw);
        cnt.treePits++;
      }
      const tg = pitTreeGroup(key, pitCand, gx, gz);
      if (tg) { grp.add(tg.grp); cnt.trees = tg.n; }
    } else if (cellData?.t?.length) {
      const T = cellData.t;
      const existGrid = gatherExistingTreesInCell(x0, x1, z0, z1);
      const buckets = Array.from({ length: NSP }, () => []);
      let seed = (gx * 73856093 ^ gz * 19349663) >>> 0 || 1;
      const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);

      const clearInRoad = typeof window !== 'undefined' ? window.__yhOuterRoadTreeClear : null;
      for (let i = 0; i + 2 < T.length; i += 3) {
        const x = T[i] * 0.1, z = T[i + 1] * 0.1, spIdx = spOf(key, i / 3, T[i + 2] & 3);
        if (z > 1350 || spIdx === V2DROP || (clearInRoad && clearInRoad(x, z))) continue;   // v2map: pit inside drawn water or outer arterial lane → no tree
        if (hasExistingTreeNear(existGrid, x, z, 4.6)) continue;
        const y = sampleY(x, z);
        if (y === null) continue;
        const cy = typeof window !== 'undefined' ? window.__city?.heightAt?.(x, z) : NaN;
        if (shouldSkipElevatedTreePit(x, z, y, cy, { x0: n0x0, x1: n0x1, z0: n0z0, z1: n0z1 })) continue;
        sawValidY = true;
        if (!probe) probe = [x, z, y];
        const sc = 0.88 + rnd() * 0.24;
        const yaw = rnd() * 6.283;
        buckets[spIdx].push([x, y, z, yaw, sc]);
        fk.add(kPit, x, y + 0.01, z, yaw);
        cnt.treePits++;
      }

      const M = new THREE.Matrix4(), q = new THREE.Quaternion(), Yax = new THREE.Vector3(0, 1, 0);
      const pos = new THREE.Vector3(), scl = new THREE.Vector3(), col = new THREE.Color();
      for (let spIdx = 0; spIdx < NSP; spIdx++) {
        const list = buckets[spIdx];
        if (!list.length) continue;
        const asset = SPECIES_ASSETS[spIdx];
        if (asset.veg2Pool) { grp.add(asset.veg2Pool.cell(key + ':' + spIdx, list, asset.scaleMul)); cnt.trees += list.length; continue; }   // veg-integrate
        const imT = new THREE.InstancedMesh(asset.trunkGeo, asset.trunkMat, list.length);
        const imC = new THREE.InstancedMesh(asset.crownGeo, asset.leafMat, list.length);
        const [hh, ss, ll] = asset.hsl;
        const mul = asset.scaleMul || 1;
        list.forEach(([x, y, z, yaw, sc], idx) => {
          const fs = sc * mul;
          q.setFromAxisAngle(Yax, yaw);
          M.compose(pos.set(x, y, z), q, scl.set(fs, fs, fs));
          imT.setMatrixAt(idx, M);
          imC.setMatrixAt(idx, M);
          if (!asset.isParkVeg) {
            imC.setColorAt(idx, col.setHSL(hh + (rnd() - 0.5) * 0.03, ss, ll * (0.9 + rnd() * 0.2)));
          } else {
            imC.setColorAt(idx, col.setRGB(0.92 + rnd() * 0.18, 0.93 + rnd() * 0.16, 0.88 + rnd() * 0.14));
          }
        });
        imT.receiveShadow = true;
        imC.receiveShadow = true;
        imC.userData.noAO = true;
        if (imC.instanceColor) imC.instanceColor.needsUpdate = true;
        imT.computeBoundingSphere();
        imC.computeBoundingSphere();
        grp.add(imT, imC);
        cnt.trees += list.length;
      }
    }

    // 8) N0 按标签驱动建筑外挂（空调外机 + 老楼防盗窗 + 真实临路底商门头招牌雨棚）
    if (bList?.length) {
      const signMats = [], awnMats = [];
      let sSeed = 31 + Math.abs(gx * 97 + gz * 17);
      const srnd = () => ((sSeed = (sSeed * 16807) % 2147483647) / 2147483647);

      const liveHidden = typeof window !== 'undefined' ? window.__hiddenBldgIds : null;
      for (const entry of bList) {
        const { idx, b, cx, cz, entEdge, floors, useCode, clutterCode } = entry;
        if ((hiddenBldgs && (hiddenBldgs.has(idx) || (b.id && hiddenBldgs.has(b.id)))) || (liveHidden && b.id && liveHidden.has(b.id))) continue;
        if (isCivicOverridden(b.id)) continue;   // civic halls (bldg_sanitise.js): no shop signs / awnings / AC / cages
        const pts = b.p;
        const baseY = Number(b.y || 0);
        const maxWallY = baseY + Math.max(0, Number(b.h || 0) - 1.0);
        const fh = floors > 0 ? Math.max(2.6, Math.min(4.2, Number(b.h || 6) / floors)) : 3.0;
        const isShopBldg = useCode === 1 || useCode === 2;
        const wantClutter = clutterCode >= 2;
        if (!isShopBldg && !wantClutter) continue;
        sawValidY = true;

        for (let k = 0; k < pts.length; k++) {
          const p0 = pts[k], p1 = pts[(k + 1) % pts.length];
          const len = Math.hypot(p1[0] - p0[0], p1[1] - p0[1]);
          if (len < 4.5) continue;
          const tx = (p1[0] - p0[0]) / len, tz = (p1[1] - p0[1]) / len;
          let nx = tz, nz = -tx;
          const mx = (p0[0] + p1[0]) * 0.5, mz = (p0[1] + p1[1]) * 0.5;
          if (pointInPoly(mx + nx * 0.2, mz + nz * 0.2, pts) || ((mx - cx) * nx + (mz - cz) * nz < 0)) {
            nx = -nx; nz = -nz;
          }
          const yaw = Math.atan2(nx, nz);

          // 临路底商招牌与雨棚（严格只挂真实临路入口边）
          if (isShopBldg && k === entEdge) {
            const bays = Math.max(1, Math.min(8, Math.round(len / 4.2)));
            const bw = len / bays;
            for (let bi = 0; bi < bays; bi++) {
              const u = (bi + 0.5) * bw;
              const px = p0[0] + tx * u + nx * 0.14, pz = p0[1] + tz * u + nz * 0.14;
              const sy = baseY + (floors >= 2 ? Math.min(fh * 0.92, 3.45) : Math.max(2.6, Number(b.h) * 0.65));
              const signHex = SIGN_PAL[Math.floor(srnd() * SIGN_PAL.length)];
              const wantAwn = srnd() < 0.35;
              const awnHex = wantAwn ? AWN_PAL[Math.floor(srnd() * AWN_PAL.length)] : 0;
              const groundY = sampleY(px, pz);
              if (shouldSkipLowShopFixture(px, pz, sy, groundY)) continue;
              signMats.push([px, sy, pz, yaw, bw * 0.84, signHex]);
              if (wantAwn) {
                awnMats.push([px + nx * 0.04, sy - 0.52, pz + nz * 0.04, yaw, bw * 0.86, awnHex]);
              }
            }
          }

          // 高/中等级住宅或老楼立面外挂：空调外机 + 防盗窗笼
          if (wantClutter && len >= 6.0) {
            const bays = Math.min(5, Math.floor(len / 5.2));
            const maxF = Math.min(floors, 6);
            const inCoreShop = cx >= -180 && cx <= 620 && cz >= -580 && cz <= 140;
            const flStart = (isShopBldg || inCoreShop) ? 2 : 1;
            for (let bi = 0; bi < bays; bi++) {
              const u = (bi + 0.62) * (len / bays);
              for (let fl = flStart; fl < maxF; fl++) {
                if (srnd() > (clutterCode === 3 ? 0.42 : 0.26)) continue;
                const wx = p0[0] + tx * u + nx * 0.04, wz = p0[1] + tz * u + nz * 0.04;
                const wy = baseY + fl * fh + 0.45;
                if (wy > maxWallY) continue;
                fk.add(kAc, wx, wy, wz, yaw);
                cnt.acUnits++;
              }
              if (clutterCode === 3 && floors <= 7 && k === entEdge) {
                const maxCageF = Math.min(floors, 3);
                for (let fl = 1; fl < maxCageF; fl++) {
                  if (srnd() > 0.45) continue;
                  const cy = baseY + fl * fh + 0.85;
                  if (cy > maxWallY) continue;
                  const cxp = p0[0] + tx * (bi + 0.35) * (len / bays) + nx * 0.02;
                  const czp = p0[1] + tz * (bi + 0.35) * (len / bays) + nz * 0.02;
                  fk.add(kCage, cxp, cy, czp, yaw);
                  cnt.cages++;
                }
              }
            }
          }
        }
      }

      const M = new THREE.Matrix4(), q = new THREE.Quaternion(), Yax = new THREE.Vector3(0, 1, 0);
      const pos = new THREE.Vector3(), sc = new THREE.Vector3(), col = new THREE.Color();
      if (signMats.length) {
        const imS = new THREE.InstancedMesh(signGeo, signMat, signMats.length);
        signMats.forEach(([x, y, z, yaw, sx, hex], i) => {
          q.setFromAxisAngle(Yax, yaw);
          M.compose(pos.set(x, y, z), q, sc.set(sx, 1, 1));
          imS.setMatrixAt(i, M);
          imS.setColorAt(i, col.setHex(hex));
        });
        imS.computeBoundingSphere();
        grp.add(imS);
        cnt.shopSigns = signMats.length;
      }
      if (awnMats.length) {
        const imA = new THREE.InstancedMesh(awnGeo, awnMat, awnMats.length);
        awnMats.forEach(([x, y, z, yaw, sx, hex], i) => {
          q.setFromAxisAngle(Yax, yaw);
          M.compose(pos.set(x, y, z), q, sc.set(sx, 1, 1));
          imA.setMatrixAt(i, M);
          imA.setColorAt(i, col.setHex(hex));
        });
        imA.computeBoundingSphere();
        grp.add(imA);
      }
    }

    if (!sawValidY) return null;
    if (GP && grates.length) grp.add(GP.cell(key, grates));
    fk.build(grp);
    if (!grp.children.length) return null;
    // v2map: 平交渠化 islands (plan `ic`) → one red-tip-photinia ball ringed by 4 golden-privet balls (舜帝街×安邑西路 渠化岛 组团)
    if (M7 && veg2.ballGroup) for (const [bx, bz] of mapData().balls) { if (bx < x0 || bx >= x1 || bz < z0 || bz >= z1) continue;
      const by = sampleY(bx, bz); if (by === null) continue; const R = 1.7, A = [], B = [[bx, by, bz, 0, 1.15]];
      for (let k = 0; k < 4; k++) { const a = k * Math.PI / 2 + 0.4, x = bx + Math.cos(a) * R, z = bz + Math.sin(a) * R, y = sampleY(x, z); A.push([x, y ?? by, z, a, 0.85]); }
      Promise.all([veg2.ballGroup('hongye_shinan', B, camera), veg2.ballGroup('jinye_nvzhen', A, camera)]).then(gs => { if (built.get(key)?.grp !== grp) { gs.forEach(g => disposeCellGroup(g)); return; } gs.forEach(g => { g.name = 'v2map-ic-balls'; grp.add(g); }); lighting?.register?.(grp); }).catch(e => console.warn('v2map balls', e)); }
    root.add(grp);
    lighting?.register?.(grp);

    const entry = {
      gx, gz, pitCand, x0, x1, z0, z1,
      cx: x0 + CELL * 0.5, cz: z0 + CELL * 0.5,
      grp, fk,
      probeX: probe ? probe[0] : (x0 + CELL * 0.5),
      probeZ: probe ? probe[1] : (z0 + CELL * 0.5),
      probeY: probe ? probe[2] : 0,
      hasProbe: !!probe,
      rebuilt: alreadyLod0 || inN0(x0 + CELL * 0.5, z0 + CELL * 0.5),
      lastUsed: ++clockTick,
      cnt,
    };
    built.set(key, entry);
    return entry;
  };

  const evictFarIfNeeded = (cx, cz) => {
    if (built.size <= MAX_CACHED) return;
    const cands = [];
    for (const [k, e] of built) {
      const d = Math.hypot(e.cx - cx, e.cz - cz);
      if (d > EVICT_DIST) cands.push([e.lastUsed, k, e]);
    }
    cands.sort((a, b) => a[0] - b[0]);
    for (let i = 0; i < cands.length && built.size > MAX_CACHED; i++) {
      const [, k, e] = cands[i];
      root.remove(e.grp);
      disposeCellGroup(e.grp);
      built.delete(k);
    }
  };

  const tick = () => {
    clockTick++;
    const liveHidden = typeof window !== 'undefined' ? window.__hiddenBldgIds : null;
    if (liveHidden && liveHidden.size !== lastHiddenSize) {
      lastHiddenSize = liveHidden.size;
      for (const [k, e] of built) {
        if (!inN0(e.cx, e.cz)) continue;
        root.remove(e.grp);
        disposeCellGroup(e.grp);
        built.delete(k);
      }
    }
    const cx = camera.position.x, cz = camera.position.z;
    const cgx = Math.floor(cx / CELL), cgz = Math.floor(cz / CELL);
    const wanted = [];
    for (let dx = -ACTIVE_R; dx <= ACTIVE_R; dx++) {
      for (let dz = -ACTIVE_R; dz <= ACTIVE_R; dz++) {
        const gx = cgx + dx, gz = cgz + dz, key = gx + ',' + gz;
        if (!pack.cells[key] && !bldgCellBuckets.has(key)) continue;
        wanted.push([dx * dx + dz * dz, gx, gz, key]);
      }
    }
    wanted.sort((a, b) => a[0] - b[0]);

    let work = 0;
    for (const [, gx, gz, key] of wanted) {
      const cur = built.get(key);
      if (cur) {
        cur.lastUsed = clockTick;
        if (cur.hasProbe && work < BUILDS_PER_TICK) {
          const ny = sampleY(cur.probeX, cur.probeZ);
          if (ny !== null && Math.abs(ny - cur.probeY) > 0.16) {
            root.remove(cur.grp);
            disposeCellGroup(cur.grp);
            built.delete(key);
            buildCell(gx, gz, true);
            work++;
          }
        }
      } else if (work < BUILDS_PER_TICK) {
        if (buildCell(gx, gz, false)) work++;
      }
    }

    evictFarIfNeeded(cx, cz);
    if (pitDirty.size) refreshPitTrees();   // veg-integrate: drop pit trees under newly loaded city trees

    const sunDir = lighting?.su?.sunPosition?.value;
    if (sunDir) {
      for (const e of built.values()) e.fk.night(sunDir);
    }
    refreshStats();
  };

  window.__syncCityAsm = tick;
  refreshStats();
  tick();
  setInterval(tick, 800);
  return { root, tick, stats };
}
