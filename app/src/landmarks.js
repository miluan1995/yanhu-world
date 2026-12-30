// 地标：钟楼 = Blender 精模 GLB（pipeline/blender/zhonglou.py，meshopt + KTX2）+ 钟楼广场与周边仿古体块；
// 鼓楼 = Blender 5.3 自研二层重檐歇山 PBR GLB（tools/assets/build_gulou_blender.py）；
// GLB 未加载完 / 加载失败 / ?glb=0（或 ?gulouglb=0）时用程序化 tower.js 作为回退。
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { KTX2Loader } from 'three/addons/loaders/KTX2Loader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { buildTower } from './tower.js';
import { pbr } from './materials.js';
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
    for (const wzOff of [-36.0, -27.0, -18.0, 19.0, 28.0]) {
      const sp = W(0, wzOff);
      addLampPool(sp.x, L.y + 0.22, sp.z, 0, { reach: 0, h: 5.8, k: 1.35, warm: true });
    }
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

export async function buildLandmarks(scene, list, renderer, camera = null, heightAt = null) {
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
      L._drumNightU = { value: 0 };
      const syncZlNight = () => {
        if (!L._zlBaseNight) return;
        const baseFn = L._zlBaseNight;
        L.setNight = (n, k = 1) => {
          baseFn(n, k);
          if (L._drumNightU) L._drumNightU.value = n * k;
        };
      };
      placeGLB(scene, L, 'zhonglou.glb', (root) => { scene.remove(t.group); L.glb = true; L.setNight = towerNight(scene, L, root); L._zlBaseNight = L.setNight; syncZlNight(); });
      placeGLB(scene, L, 'zhonglou_plaza.glb', (pRoot) => {
        if (_QLM.get('mapfix') === '0') return;
        const patched = new Set();
        pRoot.traverse((o) => {
          if (!o.isMesh || !o.material || !/pz_grey_render/i.test(o.material.name || '')) return;
          const m = o.material;
          if (patched.has(m)) return;
          patched.add(m);
          const prev = m.onBeforeCompile;
          m.onBeforeCompile = (sh, r) => {
            prev && prev.call(m, sh, r);
            sh.uniforms.uDrumNight = L._drumNightU;
            sh.uniforms.uDrumGY = { value: L.y };
            sh.vertexShader = sh.vertexShader
              .replace('#include <common>', '#include <common>\nvarying vec3 vDrW;\nvarying vec3 vDrN;')
              .replace('#include <project_vertex>', '#include <project_vertex>\nvDrW = (modelMatrix * vec4(transformed, 1.0)).xyz;\nvDrN = normalize(mat3(modelMatrix) * objectNormal);');
            sh.fragmentShader = sh.fragmentShader
              .replace('#include <common>', `#include <common>
varying vec3 vDrW;
varying vec3 vDrN;
uniform float uDrumNight;
uniform float uDrumGY;
float drH(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }`)
              .replace('#include <map_fragment>', `#include <map_fragment>
float drWinEmit = 0.0;
{
  float isWall = step(abs(vDrN.y), 0.45);
  float hy = vDrW.y - uDrumGY;
  if (isWall > 0.5 && hy >= 0.0) {
    float uCoord = abs(vDrN.x) > abs(vDrN.z) ? vDrW.z : vDrW.x;
    float fw = max(fwidth(uCoord), 0.01);
    float fade = 1.0 - smoothstep(0.35, 1.1, fw);
    vec3 stone = vec3(0.56, 0.53, 0.48) * (0.94 + 0.08 * sin(hy * 6.0));
    if (hy < 4.2) {
      if (hy < 0.45) {
        diffuseColor.rgb = vec3(0.20, 0.19, 0.18);
      } else if (hy < 3.25) {
        float gx = fract(uCoord / 2.6);
        float mull = 1.0 - smoothstep(0.03, 0.06, min(gx, 1.0 - gx));
        vec3 glCol = mix(vec3(0.07, 0.09, 0.11), vec3(0.16, 0.19, 0.22), clamp((hy - 0.45) / 2.8, 0.0, 1.0));
        diffuseColor.rgb = mix(glCol, vec3(0.24, 0.23, 0.21), mull * fade);
        drWinEmit = (1.0 - mull * 0.85) * 0.85;
      } else if (hy < 4.10) {
        float trim = step(hy, 3.38) + step(4.02, hy);
        diffuseColor.rgb = trim > 0.5 ? vec3(0.58, 0.46, 0.22) : vec3(0.14, 0.12, 0.11);
      } else {
        diffuseColor.rgb = stone * 1.05;
      }
    } else if (hy < 10.2) {
      float fh = (hy - 4.2) / 3.0;
      float fl = floor(fh);
      float fy = fract(fh);
      float bay = uCoord / 2.8;
      float bi = floor(bay);
      float fx = fract(bay);
      float isPier = step(mod(bi, 3.0), 0.5) * (step(fx, 0.14) + step(0.86, fx));
      float inGlass = smoothstep(0.24, 0.27, fy) * (1.0 - smoothstep(0.84, 0.87, fy)) * (1.0 - clamp(isPier, 0.0, 1.0));
      float mull = (1.0 - smoothstep(0.03, 0.06, min(fx, 1.0 - fx))) * fade;
      vec3 glCol = mix(vec3(0.09, 0.12, 0.15), vec3(0.22, 0.27, 0.32), clamp((fy - 0.25) / 0.6, 0.0, 1.0));
      float h = drH(vec2(bi + 13.7, fl + 5.1));
      glCol = mix(glCol, vec3(0.32, 0.28, 0.22), step(h, 0.26) * 0.40);
      vec3 spand = stone * (fy < 0.26 ? 0.90 : 1.04);
      diffuseColor.rgb = mix(spand, mix(glCol, vec3(0.26, 0.25, 0.24), mull), inGlass);
      drWinEmit = inGlass * (1.0 - mull) * step(0.44, h) * (0.45 + 0.55 * fract(h * 7.1));
    } else {
      diffuseColor.rgb = stone * (hy > 10.6 ? 1.08 : 0.94);
    }
  }
}`)
              .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
totalEmissiveRadiance += vec3(0.95, 0.72, 0.42) * drWinEmit * uDrumNight * 0.46;`);
          };
          appendShaderKey(m, 'zl-drum-fac-v1', THREE.Material);
          m.needsUpdate = true;
        });
      });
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
          let shopWinMat = null;
          if (_QLM.get('mapfix') !== '0') {
            const sg = new THREE.Group();
            sg.name = 'gulou_streetscape';
            sg.position.set(L.x, L.y, L.z);
            const gOff = (ox, oz) => {
              if (typeof heightAt === 'function') {
                const gy = heightAt(L.x + ox, L.z + oz);
                if (Number.isFinite(gy)) return gy - L.y;
              }
              return 0;
            };
            const tilePlaneUV = (geo, w, d, tileM) => {
              const uv = geo.attributes.uv;
              for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * (w / tileM), uv.getY(i) * (d / tileM));
              uv.needsUpdate = true;
              return geo;
            };
            const drapePlane = (w, d, sx, sz, cx, cz, lift, tileM) => {
              const g = tilePlaneUV(new THREE.PlaneGeometry(w, d, sx, sz), w, d, tileM);
              g.rotateX(-Math.PI / 2);
              const pos = g.attributes.position;
              for (let i = 0; i < pos.count; i++) {
                const ox = pos.getX(i) + cx, oz = pos.getZ(i) + cz;
                pos.setXYZ(i, ox, gOff(ox, oz) + lift, oz);
              }
              g.computeVertexNormals();
              return g;
            };

            // 1. Terrain-draped Bluestone Plaza Apron (50 m E-W x 56 m N-S, ox in [-23, 27], oz in [-26, 30])
            const plazaMat = ageMasonry(pbr('large_grey_tiles', 2.4, { color: 0xc8c6c0, roughness: 0.88 }), { kind: 'paving', groundY: L.y + 0.08 });
            plazaMat.userData.wetKind = 'paving';
            plazaMat.polygonOffset = true; plazaMat.polygonOffsetFactor = -1; plazaMat.polygonOffsetUnits = -1;
            const plaza = new THREE.Mesh(drapePlane(50, 56, 20, 22, 2, 2, 0.08, 2.4), plazaMat);
            plaza.receiveShadow = true;
            plaza.renderOrder = 0;
            plaza.name = 'gulou_plaza_apron';
            sg.add(plaza);

            const curbMat = ageMasonry(new THREE.MeshStandardMaterial({ color: 0x8f8c85, roughness: 0.88, metalness: 0 }), { kind: 'kerb', groundY: L.y });
            const darkGraniteMat = ageMasonry(pbr('large_grey_tiles', 2.0, { color: 0x82807a, roughness: 0.84 }), { kind: 'paving', groundY: L.y + 0.11 });
            darkGraniteMat.userData.wetKind = 'paving';
            darkGraniteMat.polygonOffset = true; darkGraniteMat.polygonOffsetFactor = -1; darkGraniteMat.polygonOffsetUnits = -2;

            // Central ceremonial stone runner draped cleanly along terrain (south spawn straight through arch)
            const runner = new THREE.Mesh(drapePlane(8.5, 54, 6, 22, 0, 3, 0.105, 2.0), darkGraniteMat);
            runner.receiveShadow = true;
            runner.renderOrder = 0;
            runner.name = 'gulou_stone_runner';
            sg.add(runner);

            const mkBox = (w, h, d, x, y, z, mat, cast = false) => {
              const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
              m.position.set(x, y, z); m.castShadow = cast; m.receiveShadow = true; return m;
            };
            // Outer granite curb posts along E/N/W perimeter draped to terrain
            for (let ox = -23; ox <= 27; ox += 5) {
              const gy = gOff(ox, -26.0);
              sg.add(mkBox(5.2, 0.34, 0.45, ox, gy + 0.10, -26.0, curbMat));
            }
            for (const ex of [-23.0, 27.0]) {
              for (let oz = -24; oz <= 28; oz += 4) {
                const gy = gOff(ex, oz);
                sg.add(mkBox(0.45, 0.34, 4.2, ex, gy + 0.10, oz, curbMat));
              }
            }

            // 2-step granite plinth collar split cleanly on N/S archways (keep central x in [-3.2, 3.2] flat)
            for (const sx of [-1, 1]) {
              const py = gOff(sx * 6.0, 0);
              sg.add(
                mkBox(6.0, 0.32, 18.4, sx * 6.2, py + 0.04, 0, curbMat, true),
                mkBox(5.0, 0.24, 16.4, sx * 5.7, py + 0.22, 0, curbMat, true),
              );
            }

            // 2. Tree-pit granite curbs, raised boxwood planters, and cedar/granite benches (each snapped to exact terrain)
            const soilMat = new THREE.MeshStandardMaterial({ color: 0x3f372d, roughness: 0.98 });
            const hedgeMat = new THREE.MeshStandardMaterial({ color: 0x455a33, roughness: 0.92 });
            const woodMat = new THREE.MeshStandardMaterial({ color: 0x7b5233, roughness: 0.84 });
            const treePts = [];
            for (const [tx, tz, sc] of [[-14.5, -13, 1.05], [14.5, -13, 1.02], [-14.5, 0, 0.98], [14.5, 0, 1.04], [-14.5, 13, 1.06], [14.5, 13, 1.0]]) {
              const gy = gOff(tx, tz) + 0.08;
              sg.add(
                mkBox(2.2, 0.42, 0.22, tx, gy + 0.07, tz - 1.0, curbMat, true),
                mkBox(2.2, 0.42, 0.22, tx, gy + 0.07, tz + 1.0, curbMat, true),
                mkBox(0.22, 0.42, 1.8, tx - 1.0, gy + 0.07, tz, curbMat, true),
                mkBox(0.22, 0.42, 1.8, tx + 1.0, gy + 0.07, tz, curbMat, true),
                mkBox(1.85, 0.28, 1.85, tx, gy + 0.01, tz, soilMat),
              );
              treePts.push([tx, gy + 0.05, tz, sc]);
            }
            for (const [px, pz] of [[-15.5, -19], [15.5, -19], [-15.5, 19], [15.5, 19]]) {
              const gy = gOff(px, pz) + 0.08;
              sg.add(
                mkBox(4.8, 0.56, 2.4, px, gy + 0.14, pz, curbMat, true),
                mkBox(4.2, 0.56, 1.8, px, gy + 0.56, pz, hedgeMat, true),
              );
            }
            for (const [bx, bz] of [[-9.5, 16], [9.5, 16], [-9.5, 23], [9.5, 23]]) {
              const gy = gOff(bx, bz) + 0.08;
              sg.add(
                mkBox(0.55, 0.08, 2.1, bx, gy + 0.46, bz, woodMat, true),
                mkBox(0.48, 0.56, 0.18, bx, gy + 0.18, bz - 0.72, curbMat, true),
                mkBox(0.48, 0.56, 0.18, bx, gy + 0.18, bz + 0.72, curbMat, true),
              );
            }

            // 3. West-edge carved stone bollards separating plaza from 解放路 (keeps traffic visible)
            for (let bz = -22; bz <= 26; bz += 6) {
              const gy = gOff(-22.2, bz) + 0.08;
              const post = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.17, 1.04, 8), curbMat);
              post.position.set(-22.2, gy + 0.42, bz);
              post.castShadow = post.receiveShadow = true;
              const cap = new THREE.Mesh(new THREE.SphereGeometry(0.15, 8, 6), curbMat);
              cap.position.set(-22.2, gy + 0.96, bz);
              sg.add(post, cap);
            }

            // 4. Traditional grey-brick & vermilion-column colonnade framing (East flank & N-E / N-W corners)
            const brickMat = ageMasonry(new THREE.MeshStandardMaterial({ color: 0x6f706e, roughness: 0.9 }), { kind: 'brick', groundY: L.y });
            const roofTileMat = pbr('large_grey_tiles', 1.6, { color: 0x45494e, roughness: 0.82 });
            const ridgeMat = new THREE.MeshStandardMaterial({ color: 0x2d2f33, roughness: 0.82 });
            const pillarMat = new THREE.MeshStandardMaterial({ color: 0x7e251c, roughness: 0.7 });
            let _gulouShopTex = null;
            const makeGulouShopTex = () => {
              if (_gulouShopTex || typeof document === 'undefined') return _gulouShopTex;
              const cv = document.createElement('canvas');
              cv.width = 256;
              cv.height = 128;
              const ctx = cv.getContext('2d');
              ctx.fillStyle = '#2a1c14';
              ctx.fillRect(0, 0, 256, 128);
              const cols = 4, pw = 256 / cols;
              for (let i = 0; i < cols; i++) {
                const x0 = i * pw;
                const g = ctx.createLinearGradient(0, 10, 0, 118);
                const tone = i % 2 === 0 ? 0.85 : 0.68;
                g.addColorStop(0, `rgba(110, 72, 34, ${0.50 * tone})`);
                g.addColorStop(0.32, `rgba(232, 168, 88, ${0.86 * tone})`);
                g.addColorStop(0.75, `rgba(182, 116, 52, ${0.62 * tone})`);
                g.addColorStop(1, `rgba(74, 48, 28, ${0.46 * tone})`);
                ctx.fillStyle = g;
                ctx.fillRect(x0 + 5, 10, pw - 10, 108);
                ctx.fillStyle = '#2a1c14';
                ctx.fillRect(x0 + pw * 0.5 - 2, 10, 4, 108);
                ctx.fillRect(x0 + 5, 44, pw - 10, 4);
                ctx.fillRect(x0 + 5, 78, pw - 10, 4);
              }
              ctx.fillStyle = '#2a1c14';
              ctx.fillRect(0, 0, 256, 10);
              ctx.fillRect(0, 118, 256, 10);
              for (let i = 0; i <= cols; i++) ctx.fillRect(Math.round(i * pw) - 4, 0, 8, 128);
              _gulouShopTex = new THREE.CanvasTexture(cv);
              _gulouShopTex.colorSpace = THREE.SRGBColorSpace;
              _gulouShopTex.anisotropy = 4;
              return _gulouShopTex;
            };
            const shopTex = makeGulouShopTex();
            shopWinMat = new THREE.MeshStandardMaterial({
              color: shopTex ? 0xffffff : 0xa47949,
              map: shopTex || undefined,
              emissiveMap: shopTex || undefined,
              emissive: new THREE.Color(0xffb85c),
              emissiveIntensity: 0,
              roughness: 0.42,
            });
            const buildColonnadeWing = (cx, cz, len, depth, rotY) => {
              const wg = new THREE.Group();
              const gy = gOff(cx, cz) + 0.08;
              wg.position.set(cx, gy, cz);
              wg.rotation.y = rotY;
              const wallFrontX = 0.6 - (depth - 1.2) * 0.5;
              // Base stone plinth (extends down 0.5m into slope so zero floating gap) & grey-brick rear/side walls
              wg.add(
                mkBox(depth + 0.8, 0.78, len + 0.6, 0, -0.11, 0, curbMat, true),
                mkBox(depth - 1.2, 3.6, len, 0.6, 2.08, 0, brickMat, true),
                mkBox(depth + 0.3, 0.34, len + 0.3, 0, 3.72, 0, pillarMat, true),
              );
              const nBays = Math.max(2, Math.round(len / 4.0));
              for (let i = 0; i <= nBays; i++) {
                const lz = -len * 0.5 + (len * i) / nBays;
                const col = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.15, 3.55, 8), pillarMat);
                col.position.set(-depth * 0.5 + 0.28, 1.95, lz);
                col.castShadow = col.receiveShadow = true;
                wg.add(col);
                if (i < nBays) {
                  const mz = -len * 0.5 + (len * (i + 0.5)) / nBays;
                  wg.add(mkBox(0.12, 1.95, len / nBays - 0.9, wallFrontX - 0.06, 2.08, mz, shopWinMat));
                }
              }
              const slopeLen = Math.hypot(depth * 0.5 + 1.05, 1.72);
              const slopeAng = Math.atan2(1.72, depth * 0.5 + 1.05);
              for (const sd of [-1, 1]) {
                const rfGeo = tilePlaneUV(new THREE.BoxGeometry(slopeLen, 0.18, len + 1.4), slopeLen, len + 1.4, 1.6);
                const rf = new THREE.Mesh(rfGeo, roofTileMat);
                rf.position.set(sd * (depth * 0.25 + 0.22), 4.65, 0);
                rf.rotation.z = -sd * slopeAng;
                rf.castShadow = rf.receiveShadow = true;
                wg.add(rf);
              }
              wg.add(mkBox(0.32, 0.34, len + 1.4, 0, 5.52, 0, ridgeMat, true));
              sg.add(wg);
            };
            buildColonnadeWing(24.2, -10.5, 17.5, 5.6, 0);
            buildColonnadeWing(24.2, 10.5, 17.5, 5.6, 0);
            buildColonnadeWing(-15.5, -23.0, 13.0, 5.2, Math.PI / 2);
            buildColonnadeWing(15.5, -23.0, 13.0, 5.2, Math.PI / 2);

            // 5. Palace lantern posts (4 tower corners + 4 south approach lamps, pools snapped to plaza surface!)
            const postMat = new THREE.MeshStandardMaterial({ color: 0x26292e, roughness: 0.48, metalness: 0.65 });
            lanternMat = new THREE.MeshStandardMaterial({
              color: 0xc82b24,
              emissive: new THREE.Color(0xff5226),
              emissiveIntensity: 0,
              roughness: 0.35,
            });
            const lampPts = [
              [-11.5, -10.5], [11.5, -10.5], [-11.5, 10.5], [11.5, 10.5],
              [-10.5, 19.0], [10.5, 19.0], [-10.5, 26.5], [10.5, 26.5],
            ];
            for (const [ox, oz] of lampPts) {
              const gy = gOff(ox, oz) + 0.08;
              const post = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.11, 3.6, 8), postMat);
              post.position.set(ox, gy + 1.8, oz);
              post.castShadow = post.receiveShadow = true;
              const arm = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.08, 0.08), postMat);
              arm.position.set(ox + (ox < 0 ? 0.3 : -0.3), gy + 3.48, oz);
              const lantern = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.46, 10), lanternMat);
              lantern.position.set(ox + (ox < 0 ? 0.56 : -0.56), gy + 3.16, oz);
              sg.add(post, arm, lantern);
              addLampPool(L.x + ox, L.y + gy + 0.03, L.z + oz, 0, { reach: 0, h: 4.5, k: 1.5, warm: true });
            }
            for (const [ox, oz] of [[0, 15.0], [0, 23.0]]) {
              const gy = gOff(ox, oz) + 0.08;
              addLampPool(L.x + ox, L.y + gy + 0.03, L.z + oz, 0, { reach: 0, h: 5.5, k: 1.4, warm: true });
            }
            const gTrees = createClusteredTreeGroup(treePts, { name: 'gulou_trees', seed: 912, noAO: true, receiveShadow: true });
            if (gTrees) sg.add(gTrees);
            scene.add(sg);
            if (window.__yhRegister) window.__yhRegister(sg);
          }
          L.setNight = (n, k = 1) => {
            baseNight(n, k);
            if (lanternMat) lanternMat.emissiveIntensity = 1.65 * n * k;
            if (shopWinMat) shopWinMat.emissiveIntensity = 0.36 * n * k;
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
