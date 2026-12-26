// 地标：钟楼 = Blender 精模 GLB（pipeline/blender/zhonglou.py，meshopt + KTX2）+ 钟楼广场与周边仿古体块；
// 鼓楼 = Blender 5.3 自研二层重檐歇山 PBR GLB（tools/assets/build_gulou_blender.py）；
// GLB 未加载完 / 加载失败 / ?glb=0（或 ?gulouglb=0）时用程序化 tower.js 作为回退。
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { KTX2Loader } from 'three/addons/loaders/KTX2Loader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { buildTower } from './tower.js';
import { ageMasonry } from './aging.js';
import { appendShaderKey } from './core/shader_key.js';
import { loadGLBCached } from './core/json_cache.js';
import { addLampPool } from './modules/lightpool.js';
import { createClusteredTreeGroup } from './modules/vegetation.js';

const MODELS = import.meta.env.BASE_URL + 'models/';
const _QLM = typeof location !== 'undefined' ? new URLSearchParams(location.search) : new URLSearchParams('');
const useGLB = _QLM.get('glb') !== '0';
const COLD_OPT = _QLM.get('coldopt') !== '0';
let loader = null;
function gltfLoader(renderer) {
  if (loader) return loader;
  loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  if (renderer) loader.setKTX2Loader(new KTX2Loader().setTranscoderPath(import.meta.env.BASE_URL + 'basis/').detectSupport(renderer));
  return loader;
}

// tower-local (x, z) → world, same transform as the THREE.Group (rotation.y = rot)
const toWorld = (L, x, z) => { const c = Math.cos(L.rot || 0), s = Math.sin(L.rot || 0); return [L.x + x * c + z * s, L.z - x * s + z * c]; };
function colRec(pts, top) {
  const xs = pts.map(q => q[0]), zs = pts.map(q => q[1]);
  return { p: pts, top, minx: Math.min(...xs), maxx: Math.max(...xs), minz: Math.min(...zs), maxz: Math.max(...zs) };
}

// wall-base grime: darker, slightly browner albedo in the first ~1.2 m above the ground (splash, dust, damp)
export function addGrime(m, groundY = 0, strength = 0.3) {
  m.userData.hooks = [...(m.userData.hooks || []), 'grime'];
  const prev = m.onBeforeCompile;
  m.onBeforeCompile = (sh, r) => {
    prev.call(m, sh, r);
    sh.uniforms.uGrimeGY = { value: groundY };
    sh.uniforms.uGrimeS = { value: strength / 0.3 };
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vGW;')
      .replace('#include <project_vertex>', '#include <project_vertex>\nvGW = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vGW;\nuniform float uGrimeGY, uGrimeS;')
      .replace('#include <map_fragment>', `#include <map_fragment>
      { float h = vGW.y - uGrimeGY;
        float n = fract(sin(dot(floor(vGW.xz * 2.5 + vec2(vGW.y * 0.3)), vec2(12.9898, 78.233))) * 43758.5453);
        float g = 1.0 - smoothstep(0.0, 1.0 + 0.5 * n, h);
        diffuseColor.rgb *= mix(vec3(1.0), vec3(0.74, 0.70, 0.64), g * uGrimeS); }`);
  };
  if (COLD_OPT) appendShaderKey(m, 'grime', THREE.Material);
}
const GRIME = /brick|wall|render|stone|platform/i;

function placeGLB(scene, L, file, onReady) {
  window.__yhPending = (window.__yhPending || 0) + 1;
  const done = () => { window.__yhPending--; };
  loadGLBCached(gltfLoader(), MODELS + file, { cache: false, retries: 2 }).then((g) => {
    const root = g.scene;
    const seen = new Set();
    root.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; if (o.material.map) o.material.map.anisotropy = 8;
      if (!seen.has(o.material)) { seen.add(o.material); const n = o.material.name;
        if (GRIME.test(n)) addGrime(o.material, L.y + 0.04);
        // pass 2 weathering (aging.js): AO grime everywhere except glass/metal/signs; per-kind stains/wear/dust
        if (!/glass|gold|iron|sign|guard|rail|alu|beast/i.test(n)) {
          if (/paving|apron|platform|asphalt/i.test(n)) {
            o.material.userData.wetKind = /asphalt/i.test(n) ? 'asphalt' : 'paving';
          }
          ageMasonry(o.material, {
            kind: /brick/i.test(n) ? 'brick' : /paving|apron|platform|asphalt/i.test(n) ? 'paving' : 'stone', groundY: L.y + 0.04,
            tower: { x: L.x, z: L.z, rot: L.rot || 0, half: (L.base || 20.8) / 2 } });
        } } } });
    if (window.__yhRegister) window.__yhRegister(root);
    root.position.set(L.x, L.y, L.z); root.rotation.y = L.rot || 0;
    scene.add(root); onReady && onReady(root);
    // bake-2 (default on since bake-8; ?bake=0 / ?lm=0 / ?lmzl=0 off): Blender/OptiX AO bake replaces the shipped TEXCOORD_1 aoMap (src/lightmap.js)
    const q = new URLSearchParams(location.search);
    if (file === 'zhonglou.glb' && q.get('bake') !== '0' && q.get('lm') !== '0' && q.get('lmzl') !== '0') { window.__yhPending++;
      import('./lightmap.js').then(m => m.applyZhonglouLm(root, file, THREE, MODELS + 'lm/')).catch(e => console.warn('zhonglou lm failed', e))
        .finally(() => { window.__yhPending--; }); }
    done();
  }).catch((e) => { done(); console.warn('GLB load failed, keeping procedural fallback:', file, e?.message || e); });
}

// night / dusk floodlighting (盬街望钟楼亮灯 2026-11 frame): warm gold on the timber pavilion, cool-white wash
// up the 城台 from ground spots, warm glow in the arches. Intensities 【估】, tuned by eye against that frame.
function towerNight(scene, L, root) {
  const warm = new THREE.Color(0xffb866), mats = new Set();
  root.traverse(o => { if (o.isMesh && /wood|column|dougong|dg_|beast|gold|lattice|shanhua|soffit|jianbian|tile_top|zhengwen|zoushou/i.test(o.material.name)) mats.add(o.material); });
  for (const m of mats) { m.emissive = warm.clone(); if (m.map) m.emissiveMap = m.map; m.emissiveIntensity = 0; }
  // pass-1: 城台 brick albedo 125/255 sRGB reads darker than the photos (lit wall ≈ #a1a09e) → lift 18 % 【估】
  root.traverse(o => { if (o.isMesh && /brick/i.test(o.material.name) && !o.material.userData.lifted) { o.material.color.multiplyScalar(1.18); o.material.userData.lifted = 1; } });
  // pass 2: the pass-1 runtime roof multipliers (tile_top / jianbian / ridge) now live in pipeline/blender/textures.py ROOF
  // and are baked into the re-exported GLB — removed here so they don't apply twice.
  const spots = [], c = Math.cos(L.rot || 0), s = Math.sin(L.rot || 0);
  const W = (x, z) => new THREE.Vector3(L.x + x * c + z * s, L.y, L.z - x * s + z * c);
  const half = 10.4;
  if (COLD_OPT) {
    // Zero-light night wash matching gulouNight: avoids adding 5 dynamic lights that trigger a full-scene D3D11 shader recompile.
    const wash = new THREE.Color(0xcad8ff), wallMats = new Set();
    root.traverse(o => { if (o.isMesh && /brick|stone/i.test(o.material.name)) wallMats.add(o.material); });
    for (const m of wallMats) { m.emissive = wash.clone(); if (m.map) m.emissiveMap = m.map; m.emissiveIntensity = 0; }
    for (const [dx, dz] of [[0, 1], [1, 0], [0, -1], [-1, 0]]) {
      const p = W(dx * 11.4, dz * 11.4);
      addLampPool(p.x, L.y, p.z, 0, { reach: 0, h: 3.0, k: 0.85, warm: true });
    }
    const ap = W(0, 0);
    addLampPool(ap.x, L.y, ap.z, 0, { reach: 0, h: 4.2, k: 1.35, warm: true });
    return (n, k = 1) => {
      for (const m of mats) m.emissiveIntensity = 0.32 * n * k;
      for (const m of wallMats) m.emissiveIntensity = 0.26 * n * k;
    };
  }
  // pass 2: one wide, soft wash per face from further out (two spots at ±6 m drew two hard lobes either side of the
  // arch; the 2026-11 night frame shows an even cool-white wash), decay 2 + finite distance (was 1.6 / 1.5) 【估】
  for (const [dx, dz] of [[0, 1], [1, 0], [0, -1], [-1, 0]]) {
    const sp = new THREE.SpotLight(0xdfe6ff, 0, 45, 1.05, 1.0, 2);
    const p = W(dx * 19, dz * 19); p.y += 0.4; sp.position.copy(p);
    sp.target.position.copy(W(dx * half, dz * half)); sp.target.position.y += 5.5;
    scene.add(sp, sp.target); spots.push(sp);
  }
  const arch = new THREE.PointLight(0xffc27a, 0, 18, 2); arch.position.copy(W(0, 0)); arch.position.y += 3.0; scene.add(arch);
  return (n, k = 1) => { // n: 0 day … 1 night; k: exposure compensation (lighting.lampK)
    for (const m of mats) m.emissiveIntensity = 0.3 * n * k;   // pass-1: 0.55 → 0.3 (walls read salmon/white)
    for (const sp of spots) sp.intensity = 900 * n * k;   // decay 2 from 9 m: ≈ old 170 @ decay 1.6 on the wall 【估, re-tuned by eye】
    arch.intensity = 300 * n * k;
  };
}

// Zero-extra-light dusk/night emissive handler for 运城鼓楼 (preserves city-wide NUM_SPOT_LIGHTS=4 / NUM_POINT_LIGHTS=1,
// avoiding an ~88s D3D11 FXC shader recompile across the scene).
function gulouNight(root) {
  const warm = new THREE.Color(0xffb866);
  const lantern = new THREE.Color(0xffca7a);
  const wash = new THREE.Color(0xcad8ff);
  const warmMats = new Set(), winMats = new Set(), wallMats = new Set();
  root.traverse(o => {
    if (!o.isMesh || !o.material) return;
    const m = o.material;
    const n = m.name || '';
    if (/gl_lattice_win/i.test(n)) {
      winMats.add(m);
    } else if (/gl_brick_base|gl_stone_trim/i.test(n)) {
      wallMats.add(m);
      if (!m.userData.lifted && /gl_brick_base/i.test(n)) {
        m.color.multiplyScalar(1.12);
        m.userData.lifted = 1;
      }
    } else {
      warmMats.add(m);
    }
  });
  for (const m of warmMats) { m.emissive = warm.clone(); if (m.map) m.emissiveMap = m.map; m.emissiveIntensity = 0; }
  for (const m of winMats) { m.emissive = lantern.clone(); if (m.map) m.emissiveMap = m.map; m.emissiveIntensity = 0; }
  for (const m of wallMats) { m.emissive = wash.clone(); if (m.map) m.emissiveMap = m.map; m.emissiveIntensity = 0; }
  return (n, k = 1) => {
    for (const m of warmMats) m.emissiveIntensity = 0.34 * n * k;
    for (const m of winMats) m.emissiveIntensity = 0.90 * n * k;
    for (const m of wallMats) m.emissiveIntensity = 0.24 * n * k;
  };
}

export async function buildLandmarks(scene, list, renderer, camera = null) {
  const col = [];
  const useGulouGLB = useGLB && new URLSearchParams(location.search).get('gulouglb') !== '0';
  gltfLoader(renderer);
  for (const L of list) {
    const opts = L.kind === 'gulou'
      ? { scale: [L.base / 20.8, L.top / 28.82], roofColor: 0x55585b, ridgeColor: 0x45474a, woodColor: 0x7d241a }
      : {};
    const t = buildTower(L, undefined, opts);
    if (L.kind === 'gulou') t.group.name = 'lm_gulou_placeholder';
    scene.add(t.group);
    const sx = opts.scale ? opts.scale[0] : 1, sy = opts.scale ? opts.scale[1] : 1;
    for (const p of t.piers) {
      const pts = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([u, v]) => toWorld(L, (p.cx + u * p.r) * sx, (p.cz + v * p.r) * sx));
      col.push(colRec(pts, L.y + t.baseH * sy));
    }
    if (L.kind === 'zhonglou' && useGLB) {
      placeGLB(scene, L, 'zhonglou.glb', (root) => { scene.remove(t.group); L.glb = true; L.setNight = towerNight(scene, L, root); });
      placeGLB(scene, L, 'zhonglou_plaza.glb');
      try { // collision for the plaza massing (tower-local footprints exported by the Blender script)
        const pz = await (await fetch(MODELS + 'zhonglou_plaza.json')).json();
        for (const b of pz.blocks) col.push(colRec(b.p.map(([x, z]) => toWorld(L, x, z)), L.y + b.h));
      } catch (e) { console.warn('plaza collision json missing', e); }
    } else if (L.kind === 'gulou' && useGulouGLB) {
      let gulouStarted = false;
      const mountGulou = () => {
        if (gulouStarted) return;
        gulouStarted = true;
        placeGLB(scene, L, 'landmarks/gulou.glb', (root) => {
          scene.remove(t.group);
          L.glb = true;
          L.setNight = gulouNight(root);
          const baseNight = L.setNight;
          let lanternMat = null;
          if (_QLM.get('mapfix') !== '0') {
            const sg = new THREE.Group();
            sg.name = 'gulou_streetscape';
            sg.position.set(L.x, L.y, L.z);
            const postMat = new THREE.MeshStandardMaterial({ color: 0x26292e, roughness: 0.48, metalness: 0.65 });
            lanternMat = new THREE.MeshStandardMaterial({
              color: 0xc82b24,
              emissive: new THREE.Color(0xff5226),
              emissiveIntensity: 0,
              roughness: 0.35,
            });
            for (const [ox, oz] of [[-11.5, -10.5], [11.5, -10.5], [-11.5, 10.5], [11.5, 10.5]]) {
              const post = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.11, 3.6, 8), postMat);
              post.position.set(ox, 1.8, oz);
              post.castShadow = post.receiveShadow = true;
              const arm = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.08, 0.08), postMat);
              arm.position.set(ox + (ox < 0 ? 0.3 : -0.3), 3.48, oz);
              const lantern = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.46, 10), lanternMat);
              lantern.position.set(ox + (ox < 0 ? 0.56 : -0.56), 3.16, oz);
              sg.add(post, arm, lantern);
              addLampPool(L.x + ox, L.y, L.z + oz, 0, { reach: 0, h: 4.5, k: 1.5, warm: true });
            }
            const gTrees = createClusteredTreeGroup(
              [[-14.5, 0, -13, 1.05], [14.5, 0, -13, 1.02], [-14.5, 0, 0, 0.98], [14.5, 0, 0, 1.04], [-14.5, 0, 13, 1.06], [14.5, 0, 13, 1.0]],
              { name: 'gulou_trees', seed: 912, noAO: false, receiveShadow: true }
            );
            if (gTrees) sg.add(gTrees);
            scene.add(sg);
            if (window.__yhRegister) window.__yhRegister(sg);
          }
          L.setNight = (n, k = 1) => {
            baseNight(n, k);
            if (lanternMat) lanternMat.emissiveIntensity = 1.65 * n * k;
          };
        });
      };
      if (typeof window !== 'undefined') window.__yhEnsureGulou = mountGulou;
      const deferGulou = COLD_OPT && camera && !/^(gulou)$/i.test(_QLM.get('spot') || '') && !_QLM.get('cam') && !_QLM.get('shot') && !_QLM.get('lmcam');
      if (!deferGulou) {
        mountGulou();
      } else {
        t.group.visible = false;
        setTimeout(() => { if (!gulouStarted) t.group.visible = true; }, 1200);
        const iv = setInterval(() => {
          if (gulouStarted) { clearInterval(iv); return; }
          const p = camera.position;
          if (p && Math.hypot(p.x - L.x, p.z - L.z) <= 240) {
            clearInterval(iv);
            mountGulou();
          }
        }, 500);
      }
    }
  }
  return col;
}
