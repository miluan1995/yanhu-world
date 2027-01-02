// city-1/2 · 盐湖区城区底座 (v0.16: on by default with ?sl=1, ?city=0 off): GLO-30 terrain + 47 k open-data building
// footprints around the hand-built 钟楼 world down to the 盐池 north shore, streamed as 72 glTF tiles (meshopt; built in
// GitHub Actions by pipeline/city/build.sh, never committed) in three LODs. city-2: LOD0 walls/roofs carry the r12 facade
// styles (aFac) and r13 roofs (aRoof: grey-tile 硬山/悬山, parapets, shop canopies):
//   LOD2  all tiles, loaded up front (lod2_r*.glb, ~1.9 MB): 50 m terrain + tall/large buildings as boxes, merged → 1 draw
//   LOD1  < 3 km: 25 m terrain (128 px land cover) + simplified extrusions, 2 draws/tile
//   LOD0  < 0.9 km: 12.5 m terrain (512 px land cover) + walls (shared city facade material) + roofs, 3 draws/tile
// city-3 streaming (first-load city bytes ≤ 5 MB on every review shot and the default spawn; was ~10 MB at street level):
//   · tile distance ignores the part of a tile inside the north-world hole (that ground is the hand-built world's), so the
//     tiles ringing 钟楼 no longer count as "0 m away" from anywhere in the hole;
//   · priority = distance, +600 m for tiles outside the view wedge; LOD0 only inside the wedge (or < 150 m) and within a
//     resident LOD0 byte budget (manifest bytes, 1.8 MB ≈ 3 tiles), the rest falls back to LOD1;
//   · LOD1 beyond 1.5 km only inside the wedge (tiles behind the camera stay on the merged LOD2 until you turn);
//   · streaming starts at the first rendered frame (the camera is placed then, not at the scene origin);
//   · LOD0 meshes > 3 km away and LOD1 meshes > 4.6 km away are disposed (bounded memory while walking/flying).
// Built by pipeline/build_city.py. The north world (its own terrain + buildings) sits in a hole cut out of the tiles; the
// salt-lake far backdrop skips its chunks under the city (saltlake.js, same ?city=1). Failures never block the world.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { windSway } from './modules/vegetation.js';   // cloud-1
import { FT2, FT_NEAR, impostor, farMaterial, farColour, nearPool, cityD2 } from './modules/fartree.js';   // det-fartree-1: ?ftree2=1 near 国槐 + baked impostor (default off)
import { g4On, g4Tile, g4Hook } from './modules/ground4.js';   // city-ground-g4 (M2 R0)
import { GR5, lawnSource } from './modules/grass.js';   // veg-kit-4 (?gr5=1, needs ?g4=1): 小区 / park turf of the g4 map gets the lawn blades + mid ring
import { PITS_ON, whenReady as pitsReady, snapTile, setTileActive } from './modules/streetpits.js';   // veg-integrate: one street tree per spot (?v2pits=1 off)
import { V2MAP, loadMap, tileSpeciesAt, V2MAP_STATS } from './modules/v2map.js';   // veg-integrate v2map: species per tile tree (?v2map=0 off)
import { clearGenericBoxes } from './core/spot_registry.js';
import { fetchArrayBuffer, createRetryGate } from './data-loader.js';
import { fetchJSONCached } from './core/json_cache.js';
import { LAMPN } from './modules/lightpool.js';

export function isBuriedUnderElevatedDeck(x, y, z, surfY, n0 = { x0: -820, x1: 2463, z0: -2298, z1: 1697 }) {
  if (x >= n0.x0 && x <= n0.x1 && z >= n0.z0 && z <= n0.z1) return false;
  return Number.isFinite(surfY) && Number.isFinite(y) && (surfY - y) > 2.5 && (surfY - y) <= 12.0;
}

export async function init(scene, ctx) {
  try { return await build(scene, ctx); } catch (e) { console.error('city init failed', e); window.__cityBusy = 0; return null; }
}

async function build(scene, { camera, base, mats, renderer = null }) {
  const Q = new URLSearchParams(location.search);
  // city-plan-m1: ?plan=1 → tiles built with CITY_PLAN=1 (road class / width / cross-section, zoning, keep-outs from data/plan/,
  // data/city_p/); default off = main tiles
  const B = base + (Q.get('plan') !== '0' ? 'city_p/' : 'city/');
  const man = await fetchJSONCached(B + 'manifest.json');
  const G4 = g4On(Q, man);   // city-ground-g4 (M2 R0): on when the tiles carry manifest.g4 (both sets do now); ?g4=0 off
  const root = new THREE.Group(); root.name = 'city'; scene.add(root);
  camera.far = Math.max(camera.far, 24000); camera.updateProjectionMatrix();
  const loader = new GLTFLoader(); loader.setMeshoptDecoder(MeshoptDecoder);
  const vcMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, metalness: 0 });
  const groundMats = new Map();
  // city-6 (v0.19): LOD1 walls were flat vertex colour → the 0.9–2.4 km ring read as blank grey boxes. Window grid from world
  // position (3.4 m bays along the wall, 3 m storeys), mean-preserving (pier ×1.21, glass ×0.45 over 28 % of the wall), fading
  // to the flat mean once a cell is < ~2.5 px (no shimmer); no new vertex data. ?cwin=0 off
  const LBF = Q.get('lbf') !== '0', L1W = Q.get('lod1win') === '1';
  const vcwNightU = { value: 0 };
  const vcwMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, metalness: 0 });
  if (Q.get('cwin') !== '0') { vcwMat.onBeforeCompile = (sh) => {
    if (L1W) sh.uniforms.uLod1Night = vcwNightU;
    // lod1-bay-1 (from fix/lod1-facade-grid-params, miluan1995): per-building bay / floor from TEXCOORD_2 (uv2 → aBayFloor);
    // ?lbf=0 = exactly the old fixed 3.4 m / 3.0 m grid (old shader text + cache key, uv2 dropped)
    const BF = LBF ? ' attribute vec2 aBayFloor; varying vec2 vCwBayFloor;' : '';
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vCwP; varying vec3 vCwN;' + BF)
      .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvCwP = (modelMatrix * vec4(transformed, 1.0)).xyz; vCwN = normalize(mat3(modelMatrix) * objectNormal);' + (LBF ? ' vCwBayFloor = max(aBayFloor, vec2(0.1));' : ''));
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vCwP; varying vec3 vCwN;' + (LBF ? ' varying vec2 vCwBayFloor;' : '') + (L1W ? '\nuniform float uLod1Night;' : ''))
      .replace('#include <color_fragment>', `#include <color_fragment>
      vec2 yhCwG; float yhCwWin = 0.0; float yhCwFade = 0.0;
      { vec2 bId = floor(vCwP.xz / 18.0);
        float bh = fract(sin(dot(bId, vec2(12.9898, 78.233))) * 43758.5453);
        vec3 bTint = mix(vec3(0.92, 0.90, 0.87), vec3(1.08, 1.03, 0.96), bh);
        if (abs(vCwN.y) > 0.5) {
          vec2 rId = floor(vCwP.xz / 16.0);
          float rh = fract(sin(dot(rId, vec2(41.7, 289.3))) * 43758.5453);
          float rNoise = fract(sin(dot(floor(vCwP.xz / 3.5), vec2(127.1, 311.7))) * 43758.5453);
          vec2 rmCell = vCwP.xz / 5.5;
          vec2 rmF = abs(fract(rmCell) - 0.5);
          float rmW = max(fwidth(rmCell.x), fwidth(rmCell.y)) + 1e-4;
          float rmSeam = smoothstep(0.46, 0.50, max(rmF.x, rmF.y)) * (1.0 - smoothstep(0.08, 0.35, rmW));
          vec3 roofCol = mix(vec3(0.84, 0.82, 0.78), vec3(1.06, 1.02, 0.96), rNoise * 0.5 + rh * 0.5) * (1.0 - 0.16 * rmSeam);
          if (rh > 0.86) roofCol = mix(roofCol, vec3(0.68, 0.84, 1.02), 0.35);
          diffuseColor.rgb *= roofCol;
        } else {
          vec2 t = normalize(vec2(-vCwN.z, vCwN.x) + 1e-5); vec2 g = vec2(dot(vCwP.xz, t) / ${LBF ? 'vCwBayFloor.x' : '3.4'}, vCwP.y / ${LBF ? 'vCwBayFloor.y' : '3.0'});
          vec2 f = fract(g), w = fwidth(g); float fade = clamp(1.6 - max(w.x, w.y) * 2.5, 0.0, 1.0);
          float win = step(0.22, f.x) * step(f.x, 0.78) * step(0.30, f.y) * step(f.y, 0.80);
          float mullion = step(0.47, f.x) * step(f.x, 0.53) * win;
          float sill = step(0.20, f.x) * step(f.x, 0.80) * step(0.24, f.y) * step(f.y, 0.30);
          float lintel = step(0.20, f.x) * step(f.x, 0.80) * step(0.80, f.y) * step(f.y, 0.86);
          float band = step(0.95, f.y);
          float podium = smoothstep(7.5, 4.5, vCwP.y);
          vec3 glassCol = mix(vec3(0.26, 0.34, 0.44), vec3(0.48, 0.62, 0.76), smoothstep(0.30, 0.80, f.y));
          vec3 wallBase = diffuseColor.rgb * bTint * mix(1.0, 1.10, fade) * mix(1.0, 0.78, podium);
          vec3 facCol = mix(wallBase, glassCol, (win - mullion * 0.65) * fade * 0.88);
          facCol = mix(facCol, vec3(0.76, 0.74, 0.70), sill * fade * 0.45);
          facCol *= 1.0 - lintel * fade * 0.24 - band * fade * 0.22;
          yhCwG = floor(g); yhCwWin = win; yhCwFade = fade;
          diffuseColor.rgb = facCol;
        } }`);
    if (L1W) {
      sh.fragmentShader = sh.fragmentShader.replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
      if (uLod1Night > 0.01 && yhCwWin > 0.5 && yhCwFade > 0.05) {
        vec2 blk = floor(vCwP.xz * 0.08);
        float h1 = fract(sin(dot(yhCwG + blk * 17.3, vec2(127.1, 311.7))) * 43758.5453);
        float h2 = fract(sin(dot(yhCwG + blk * 31.7, vec2(269.5, 183.3))) * 43758.5453);
        float lit = step(0.64, h1) * (0.45 + 0.55 * h2);
        vec3 col = mix(vec3(1.0, 0.78, 0.46), vec3(0.90, 0.94, 1.0), step(0.72, h2));
        totalEmissiveRadiance += col * lit * uLod1Night * yhCwFade * 1.15;
      }`);
    } };
    vcwMat.customProgramCacheKey = () => (LBF ? 'city-vcw-c8-bay-floor' : 'city-vcw-c6') + (L1W ? '-nwin' : '');
    vcwMat.userData.hookKey = (LBF ? 'city-vcw-c8-bay-floor' : 'city-vcw-c6') + (L1W ? '-nwin' : ''); }
  // city-7 (v0.20) coarse band: tiles on LOD2 inside the view wedge within ?cband= m (air, default 3.6 km) / ?cbandg= m (camera
  // < 120 m up, 2.6 km) also show their band file (build_city.py band_box: every building LOD2 leaves out as an oriented box,
  // position + colour only, ~46 B/building) — the 2.2–3.6 km mid-ground no longer drops to the sparse LOD2 boxes. Flat
  // normals from derivatives; the same world-space window grid as city_vcw on the walls. ?cband=0 off
  const bandMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92, metalness: 0, flatShading: true });
  if (Q.get('cwin') !== '0') { bandMat.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vCwP;')
      .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvCwP = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vCwP;')
      .replace('#include <color_fragment>', `#include <color_fragment>
      { vec3 nW = normalize(cross(dFdx(vCwP), dFdy(vCwP)));
        vec2 bId = floor(vCwP.xz / 18.0);
        float bh = fract(sin(dot(bId, vec2(12.9898, 78.233))) * 43758.5453);
        vec3 bTint = mix(vec3(0.92, 0.90, 0.87), vec3(1.08, 1.03, 0.96), bh);
        if (abs(nW.y) > 0.5) {
          float rh = fract(sin(dot(floor(vCwP.xz / 16.0), vec2(41.7, 289.3))) * 43758.5453);
          vec3 roofCol = mix(vec3(0.88, 0.85, 0.81), vec3(1.06, 1.02, 0.96), rh);
          if (rh > 0.86) roofCol = mix(roofCol, vec3(0.68, 0.84, 1.02), 0.35);
          diffuseColor.rgb *= roofCol;
        } else {
          vec2 t = normalize(vec2(-nW.z, nW.x) + 1e-5); vec2 g = vec2(dot(vCwP.xz, t) / 3.4, vCwP.y / 3.0);
          vec2 f = fract(g), w = fwidth(g); float fade = clamp(1.6 - max(w.x, w.y) * 2.5, 0.0, 1.0);
          float win = step(0.22, f.x) * step(f.x, 0.78) * step(0.30, f.y) * step(f.y, 0.80);
          vec3 glassCol = mix(vec3(0.26, 0.34, 0.44), vec3(0.48, 0.62, 0.76), smoothstep(0.30, 0.80, f.y));
          diffuseColor.rgb = mix(diffuseColor.rgb * bTint * mix(1.0, 1.12, fade), glassCol, win * fade * 0.82);
        } }`); };
    bandMat.customProgramCacheKey = () => 'city-band-c7';
    bandMat.userData.hookKey = 'city-band-c7'; }
  // city-5 seam: the north world's ground detail (CC0 plaster, 1 tile = 3 m, mean-preserving ×(d / 0.62) at 0.75, main.js) on
  // the city ground too, so the two grounds read the same up close where they meet; ?cseam=0 off
  const MAP_FIX = Q.get('mapfix') !== '0';
  let gDetail = null;
  if (Q.get('cseam') !== '0') { const dt = new THREE.TextureLoader().load(import.meta.env.BASE_URL + 'tex/plastered_wall_02_Diffuse.webp');
    dt.wrapS = dt.wrapT = THREE.RepeatWrapping; dt.colorSpace = THREE.SRGBColorSpace; dt.anisotropy = 8;
    const swPlainFrag = MAP_FIX
      ? ' float swP = smoothstep(-3200.0, -4500.0, vGdW.x) * smoothstep(1100.0, 2400.0, vGdW.z); if (swP > 0.001) { float l0 = dot(diffuseColor.rgb, vec3(0.299, 0.587, 0.114)); float isW = smoothstep(0.025, 0.075, diffuseColor.b - max(diffuseColor.r, diffuseColor.g)); float isR = 1.0 - smoothstep(0.085, 0.155, l0); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.104, 0.106, 0.086) * (0.85 + 0.30 * d.r), swP * (1.0 - isW) * (1.0 - isR) * 0.94); }'
      : '';
    gDetail = (sh) => { sh.uniforms.gDetailMap = { value: dt };
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vGdW;').replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvGdW = (modelMatrix * vec4(transformed, 1.0)).xyz;');
      let fs = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vGdW; uniform sampler2D gDetailMap;')
        .replace('#include <map_fragment>', '#include <map_fragment>\n{ vec3 d = texture2D(gDetailMap, vGdW.xz / 3.0).rgb; diffuseColor.rgb *= mix(vec3(1.0), d / 0.62, 0.75);' + swPlainFrag + ' }');
      if (MAP_FIX) {
        fs = fs.replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, 1.0, smoothstep(-3200.0, -4500.0, vGdW.x) * smoothstep(1100.0, 2400.0, vGdW.z));')
          .replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\n{ float swS = smoothstep(-3200.0, -4500.0, vGdW.x) * smoothstep(1100.0, 2400.0, vGdW.z); if (swS > 0.001) { float sk = mix(1.0, 0.25, swS); reflectedLight.directSpecular *= sk; reflectedLight.indirectSpecular *= sk; } }');
      }
      sh.fragmentShader = fs; }; }
  const D0 = +(Q.get('citylod0') || (MAP_FIX ? 1150 : 900)), D1 = +(Q.get('citylod1') || 3000);
  // city-5: LOD1 ring 2.4 km for a camera near the ground (< 120 m up; beyond that the haze + the north world hide it), 3 km
  // from the air (first-load street 4.9 → ≤ 4.5 MB); far-tile rules: a LOD0 tile's walls / roofs / trees stop casting beyond
  // CSD m (the CSM reaches 420 m), its trees stop casting beyond TSD m and drop their trunks beyond TTD m; ?cperf=0 off
  const D1G = +(Q.get('citylod1g') || (MAP_FIX ? 3000 : 2400)), CP = Q.get('cperf') !== '0', CSD = +(Q.get('ccsd') || 450), TSD = +(Q.get('ctsd') || 220), TTD = +(Q.get('cttd') || 350), D1A = CP ? +(Q.get('citylod1a') || 2200) : D1, D1B = CP ? +(Q.get('citylod1b') || (MAP_FIX ? 1200 : 800)) : 1500;
  const DBA = +(Q.get('cband') ?? (MAP_FIX ? 4400 : 3600)), DBG = +(Q.get('cbandg') ?? (MAP_FIX ? 3400 : 2600));
  const B0 = +(Q.get('citylod0mb') || (MAP_FIX ? 3.6 : 1.8)) * 1e6;
  // city-6: first-load ≤ 5 MB on citystreet / cityshore (were 5.53 / 5.94; tiles are 1600 m so only whole-tile steps count,
  // checked with work/city-6/sim.py): LOD1 ring from the air 3 → 2.2 km (?citylod1a=), LOD1 for tiles outside the view wedge
  // only within 1 km (was 1.5; ?citylod1b=) — behind the camera they stay on LOD2 until you turn   // city-3: resident LOD0 byte budget
  window.__cityBusy = 0; window.__cityStats = { bytes: 0, loads: 0, lod: [0, 0, 0] };
  const retryGate = createRetryGate();
  const fetchGLB = async (f) => { window.__cityBusy++;
    try { const buf = await fetchArrayBuffer(B + f); window.__cityStats.bytes += buf.byteLength; window.__cityStats.loads++;
      return await new Promise((res, rej) => loader.parse(buf, B, res, rej)); } finally { window.__cityBusy--; } };
  // city-4 street detail (LOD0): roads with shader lane markings, kerbs / sidewalks / plazas (paving), water, instanced trees
  // v2map (?veg2 on, FT2): tile trees take the species of the pit they snapped into, or of their raster class (park / civic / 小区 / water
  // edge); non-国槐 trees go to veg2's shared merged species pools (1 far draw per species city-wide + its near pool)
  const v2m = V2MAP && FT2 && renderer ? Promise.all([loadMap(base), import('./modules/veg2.js')]).then(([d, m]) => (d && m.cityPool7 ? { m, renderer, camera, scene } : null)).catch(() => null) : null;
  let V2M = null; if (v2m) v2m.then(x => { V2M = x; });
  const street = streetKit(Q, () => V2M, MAP_FIX);
  // material swap: glTF material names come from the pipeline (city_ground / city_wall / city_roof / city_vc)
  const prep = (obj, lod, e) => {
    obj.updateMatrixWorld(true);
    const pts = []; obj.traverse(o => { if (o.isPoints && o.material?.name === 'city_treepts') pts.push(o); });
    pts.forEach((o, k) => { const im = street.trees(o, lod, (PITS_ON || V2MAP) && e ? e.t.r + ',' + e.t.c + ':' + k : null); o.parent.remove(o); o.geometry.dispose(); if (im) obj.add(im); });
    obj.traverse(o => { if (!o.isMesh || o.isInstancedMesh) return;
      const sm = street.mat(o); if (sm) { o.name = 'city-l' + lod; return; }
      const name = o.material?.name, g = o.geometry;
      if (name === 'city_wall' || name === 'city_roof') {
        // city-2 vertex streams (build_city.py): uv1 = (v at the roof line, seed/997); walls uv2 = (style + 8·shop, metres per
        // facade v) → aAge (aging.js) + aFac (facades.js atlas); roofs uv2/uv3 = aRoof (kind, u, v) for roofs.js patchRoofMat
        const uv1 = g.attributes.uv1, uv2 = g.attributes.uv2, uv3 = g.attributes.uv3, n = g.attributes.position.count, ag = new Float32Array(n * 3);
        const wall = name === 'city_wall', af = wall ? new Float32Array(n * 2) : null, ar = wall ? null : new Float32Array(n * 3);
        for (let i = 0; i < n; i++) {
          const fs = uv2 ? uv2.getX(i) : 0, fl = wall && uv2 ? uv2.getY(i) : 3;
          ag[i * 3] = fl > 0.1 ? fl : 3; ag[i * 3 + 1] = uv1 ? uv1.getX(i) : 3; ag[i * 3 + 2] = uv1 ? Math.round(uv1.getY(i) * 997) : 0;
          if (wall) { const sh = fs >= 15.5 ? 1 : 0; af[i * 2] = Math.round(fs - 16 * sh); af[i * 2 + 1] = sh; }   // city-6: style + 16·shop (13 styles)
          else { ar[i * 3] = uv2 ? Math.round(uv2.getX(i)) : 0; ar[i * 3 + 1] = uv2 ? uv2.getY(i) : 0; ar[i * 3 + 2] = uv3 ? uv3.getX(i) : 0; }
        }
        g.setAttribute('aAge', new THREE.BufferAttribute(ag, 3));
        if (wall) g.setAttribute('aFac', new THREE.BufferAttribute(af, 2)); else g.setAttribute('aRoof', new THREE.BufferAttribute(ar, 3));
        for (const k of ['uv1', 'uv2', 'uv3']) if (g.attributes[k]) g.deleteAttribute(k);
        o.material = name === 'city_wall' ? mats.wallMat : mats.roofMat; if (name === 'city_wall') o.userData.cityWalls = true;
        o.castShadow = lod === 0; o.receiveShadow = true;
      } else if (name === 'city_ground') {
        const m = o.material; m.roughness = 0.95; m.metalness = 0; m.vertexColors = false;
        // build_city.py writes the ground uv v-up (v = 1 - (z - tz0) / TS) but glTF loads the raster with flipY = false
        // (v = 0 is the top image row), so the raster lands z-mirrored inside each tile; flip the sampling back.
        if (m.map) { m.map.anisotropy = 8; m.map.colorSpace = THREE.SRGBColorSpace; m.map.repeat.set(1, -1); m.map.offset.set(0, 1); }
        if (e.g4tex) g4Hook(m, e.g4tex, gDetail);
        if (GR5 && lod === 0 && e.g4tex) lawnSource(o, e.g4tex);   // veg-kit-4: g4 green channel = turf → grass.js masks
        else if (gDetail) { m.onBeforeCompile = gDetail; m.userData.hookKey = 'city-ground-c5'; m.customProgramCacheKey = () => 'city-ground-c5'; }
        m.userData.wetKind = 'ground';
        groundMats.set(m.uuid, m); o.receiveShadow = true; o.castShadow = false; o.userData.cityGround = true;
      } else if (name === 'city_vcw') {   // city-6/c8: LOD1 window grid uses per-building bay/floor in TEXCOORD_2
        const bf = g.attributes.uv2;
        if (!LBF) { if (bf) g.deleteAttribute('uv2'); }
        else if (bf) { g.setAttribute('aBayFloor', bf); g.deleteAttribute('uv2'); }
        else { const fallback = new Float32Array(g.attributes.position.count * 2); for (let i = 0; i < fallback.length; i += 2) { fallback[i] = 3.4; fallback[i + 1] = 3.0; } g.setAttribute('aBayFloor', new THREE.BufferAttribute(fallback, 2)); }
        o.material.dispose?.(); o.material = vcwMat; o.receiveShadow = true; o.castShadow = false; o.userData.cityWalls = true;
      } else { o.material.dispose?.(); o.material = vcMat; o.receiveShadow = lod < 2; o.castShadow = false; o.userData.cityWalls = lod === 1; }
      o.name = 'city-l' + lod;
    });
    // city-5: per-tile shadow / tree distance rules (update below): the wall + roof casters and the instanced trees of this tile
    const cst = [], trs = []; obj.traverse(o => { if (o.isInstancedMesh && o.name === 'city-trees') trs.push(o); else if (o.isMesh && o.castShadow) cst.push(o); });
    obj.userData.cast = cst; obj.userData.trees = trs; obj.userData.castOn = true; obj.userData.treeLvl = 2;
    clearGenericBoxes(obj, undefined, THREE.Matrix4);
    obj.userData.col = collisionOf(obj, e, lod);   // city-4: walk / drive on the city tiles
    window.__yhRegister?.(obj);
    return obj;
  };
  // ---- LOD2 (always resident) ----
  // r1b perf: the 64 LOD2 tile meshes are merged into ONE draw (world-space float copy + per-vertex tile id); a tile whose
  // LOD1/LOD0 is shown is dropped in the vertex shader (uniform mask) → 1 draw in the main pass and 1 in the mirror.
  const tiles = new Map();   // key r,c → { t, idx, cur, obj: [l0, l1], want, loading }
  man.tiles.forEach((t, i) => tiles.set(t.r + ',' + t.c, { t, idx: i, cur: 2, obj: [null, null], want: 2, loading: false }));
  const l2s = await Promise.all(man.lod2.map(f => fetchGLB(f)));
  const parts = [];
  for (const g of l2s) { g.scene.updateMatrixWorld(true);
    g.scene.traverse(o => { if (!o.isMesh) return; let p = o; while (p && !/^l2_\d+_\d+$/.test(p.name || '')) p = p.parent; if (!p) return;
      const e = tiles.get(p.name.slice(3).replace('_', ',')); if (!e) return;
      const src = o.geometry, n = src.attributes.position.count, out = new THREE.BufferGeometry();
      for (const [k, nc] of [['position', 3], ['normal', 3], ['color', 3]]) { const a = src.attributes[k], f = new Float32Array(n * nc);
        if (a) for (let i = 0; i < n; i++) for (let c = 0; c < nc; c++) f[i * nc + c] = a.getComponent(i, c); else f.fill(1);
        out.setAttribute(k, new THREE.BufferAttribute(f, nc)); }
      out.setIndex(src.index ? Array.from(src.index.array) : null); out.applyMatrix4(o.matrixWorld);
      out.setAttribute('aTile', new THREE.BufferAttribute(new Float32Array(n).fill(e.idx), 1)); parts.push(out); src.dispose(); }); }
  const { mergeGeometries } = await import('three/addons/utils/BufferGeometryUtils.js');
  const g2 = mergeGeometries(parts); parts.forEach(g => g.dispose()); g2.computeBoundingSphere();
  const NTL = man.tiles.length, hideMask = new Float32Array(NTL);   // city-2: 72 tiles (rows 8–9 only where there is land)
  const l2Mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, metalness: 0 });
  const L2WIN = Q.get('cwin') !== '0';
  l2Mat.onBeforeCompile = (sh) => {
    sh.uniforms.uHide = { value: hideMask };
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float aTile; uniform float uHide[' + NTL + '];' + (L2WIN ? '\nvarying vec3 vL2P;' : ''))
      .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>' + (L2WIN ? '\nvL2P = (modelMatrix * vec4(transformed, 1.0)).xyz;' : ''))
      .replace('#include <project_vertex>', '#include <project_vertex>\nif (uHide[int(aTile + 0.5)] > 0.5) gl_Position = vec4(0.0, 0.0, -2.0, 1.0);');
    if (L2WIN) {
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vL2P;')
        .replace('#include <color_fragment>', `#include <color_fragment>
      { vec3 nW = normalize(cross(dFdx(vL2P), dFdy(vL2P)));
        float bh = fract(sin(dot(floor(vL2P.xz / 18.0), vec2(12.9898, 78.233))) * 43758.5453);
        vec3 bTint = mix(vec3(0.92, 0.90, 0.87), vec3(1.08, 1.03, 0.96), bh);
        if (abs(nW.y) > 0.5) {
          float rh = fract(sin(dot(floor(vL2P.xz / 16.0), vec2(41.7, 289.3))) * 43758.5453);
          diffuseColor.rgb *= mix(vec3(0.90, 0.87, 0.83), vec3(1.05, 1.02, 0.97), rh);
        } else {
          vec2 t = normalize(vec2(-nW.z, nW.x) + 1e-5); vec2 g = vec2(dot(vL2P.xz, t) / 3.4, vL2P.y / 3.0);
          vec2 f = fract(g), w = fwidth(g); float fade = clamp(1.6 - max(w.x, w.y) * 2.5, 0.0, 1.0);
          float win = step(0.22, f.x) * step(f.x, 0.78) * step(0.30, f.y) * step(f.y, 0.80);
          vec3 glassCol = mix(vec3(0.26, 0.34, 0.44), vec3(0.48, 0.62, 0.76), smoothstep(0.30, 0.80, f.y));
          diffuseColor.rgb = mix(diffuseColor.rgb * bTint * mix(1.0, 1.12, fade), glassCol, win * fade * 0.78);
        } }`);
    }
  };
  l2Mat.customProgramCacheKey = () => (L2WIN ? 'city-l2-win' : 'city-l2');
  l2Mat.userData.hookKey = L2WIN ? 'city-l2-win' : 'city-l2';
  const l2Mesh = new THREE.Mesh(g2, l2Mat); l2Mesh.name = 'city-l2'; l2Mesh.receiveShadow = false; l2Mesh.castShadow = false; if (MAP_FIX) l2Mesh.userData.noAO = true; root.add(l2Mesh);
  window.__yhRegister?.(l2Mesh);
  // LOD0/LOD1 live on layer 5 only: the main camera (and its shadow pass) sees them, the planar mirror (layer 0) reflects LOD2
  const LAYER = 5; camera.layers.enable(LAYER);
  // ---- streaming ----
  const MAXQ = MAP_FIX ? 4 : 2; let inflight = 0;
  const [NX0, NX1, NZ0, NZ1] = man.north || [0, 0, 0, 0], T = man.tile;
  const rd = (x0, x1, z0, z1, p) => Math.hypot(Math.max(x0 - p.x, 0, p.x - x1), Math.max(z0 - p.z, 0, p.z - z1));
  const dist = (t, p) => { const x0 = t.x0, z0 = t.z0, x1 = x0 + T, z1 = z0 + T; let d;
    if (p.x > NX0 && p.x < NX1 && p.z > NZ0 && p.z < NZ1) {   // camera in the north world: distance to the tile minus the hole
      const parts = [];
      if (x0 < NX0) parts.push([x0, Math.min(x1, NX0), z0, z1]);
      if (x1 > NX1) parts.push([Math.max(x0, NX1), x1, z0, z1]);
      if (z0 < NZ0) parts.push([Math.max(x0, NX0), Math.min(x1, NX1), z0, Math.min(z1, NZ0)]);
      if (z1 > NZ1) parts.push([Math.max(x0, NX0), Math.min(x1, NX1), Math.max(z0, NZ1), z1]);
      d = 1e9; for (const q of parts) if (q[0] < q[1] && q[2] < q[3]) d = Math.min(d, rd(q[0], q[1], q[2], q[3], p));
    } else d = rd(x0, x1, z0, z1, p);
    return Math.hypot(d, Math.max(0, p.y) * 0.5); };
  // view wedge: horizontal half-fov + 0.25 rad; a camera looking (nearly) straight down sees every direction
  const fwd = new THREE.Vector3();
  const inView = (t, p, fx, fz, cosH) => { if (cosH < -1) return true;
    if (p.x >= t.x0 && p.x <= t.x0 + T && p.z >= t.z0 && p.z <= t.z0 + T) return true;
    for (let a = 0; a <= 2; a++) for (let b = 0; b <= 2; b++) { const dx = t.x0 + a * T / 2 - p.x, dz = t.z0 + b * T / 2 - p.z, L = Math.hypot(dx, dz);
      if (L < 1 || (dx * fx + dz * fz) / L > cosH) return true; }
    return false; };
  // round 7: a tile's street trees suppress the cityassembler pit trees only while its LOD0 is shown (streetpits.setTileActive) — otherwise the
  // pits keep their own trees, as on main (GPU city_a70: LOD0 not yet in after the camera jump → both rows were empty)
  const show = (e) => { const lod = e.cur; hideMask[e.idx] = lod === 2 ? 0 : 1; e.obj.forEach((o, k) => { if (o) o.visible = k === lod; });
    if (PITS_ON) setTileActive(e.t.r + ',' + e.t.c, lod === 0 && !!e.obj[0]); };
  const drop = (e, lod) => { const o = e.obj[lod]; if (!o) return; root.remove(o); if (PITS_ON && lod === 0) setTileActive(e.t.r + ',' + e.t.c, false);
    o.traverse(m => { m.userData?.veg2Release?.();   /* v2map: this tile's trees leave the shared species pools */ if (m.isMesh) { if (GR5) lawnSource(m, null, false); m.geometry.dispose(); if (groundMats.has(m.material?.uuid)) { m.material.map?.dispose(); m.material.dispose(); groundMats.delete(m.material.uuid); } } });
    e.obj[lod] = null; if (!e.obj[0] && !e.obj[1] && e.g4tex) { e.g4tex.dispose(); e.g4tex = null; } };
  let lastP = null;
  const update = () => {
    if (L1W) vcwNightU.value = Math.max(0, Math.min(1, window.__yhNight || 0));
    if ((window.__frames || 0) < 1) return;   // city-3: wait until the camera is placed
    const p = camera.position, order = [];
    // city-5: no new loads while the camera jumps (> 30 m per 300 ms tick: the chase camera lerping in at start-up, a
    // teleport) — at the spawn the slow first frames left the lerp path's tiles loaded (5.18 MB vs 4.06 on v0.17)
    const moved = lastP ? lastP.distanceTo(p) : 1e9; lastP = (lastP || new THREE.Vector3()).copy(p); const settled = !CP || moved < 30;
    camera.getWorldDirection(fwd); const fl = Math.hypot(fwd.x, fwd.z);
    const hf = Math.atan(Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * camera.aspect) + 0.25;
    const cosH = fl < 0.3 ? -2 : Math.cos(Math.min(hf, Math.PI)), fx = fwd.x / (fl || 1), fz = fwd.z / (fl || 1);
    for (const e of tiles.values()) { const d = dist(e.t, p), v = inView(e.t, p, fx, fz, cosH); e.d = d; order.push([v ? d : d + 600, e, v]); }
    order.sort((a, b) => a[0] - b[0]);
    let b0 = 0;
    const b0Cap = (MAP_FIX && CP && p.y < 65 && p.x > NX0 && p.x < NX1 && p.z > NZ0 && p.z < NZ1) ? 1.8e6 : B0;
    const atSpawn = MAP_FIX && CP && p.y < 65 && Math.hypot(p.x, p.z) < 60;
    for (const [, e, v] of order) { const d = e.d, by = (e.t.bytes ? e.t.bytes[0] : 6e5) + (G4 && e.t.g4_bytes ? e.t.g4_bytes : 0);
      const d1 = CP && p.y < 120 ? (atSpawn ? Math.min(D1G, 2000) : D1G) : D1A;
      let want = d < D0 ? 0 : d < d1 ? 1 : 2;
      if (want === 0 && !v && d > 150) want = 1;
      if (want === 0 && b0 + by > b0Cap && b0 > 0) want = 1;
      if (want === 1 && !v && d > D1B) want = 2;
      if (want === 0) b0 += by;
      e.want = want; }
    for (const [, e] of order) {
      if (e.d > D1 && e.obj[0] && e.cur !== 0) drop(e, 0);
      if (e.d > D1 + T && e.obj[1] && e.cur !== 1) drop(e, 1);
      if (e.want === 2) { if (e.cur !== 2) { e.cur = 2; show(e); } continue; }
      if (e.obj[e.want]) { if (e.cur !== e.want) { e.cur = e.want; show(e); } continue; }
      // wanted LOD not resident: show the best resident finer/coarser level meanwhile, queue the load
      const alt = e.obj[e.want === 0 ? 1 : 0]; if (alt && e.cur !== (e.want === 0 ? 1 : 0)) { e.cur = e.want === 0 ? 1 : 0; show(e); }
      if (!e.loading && retryGate.ready(e.t.files[e.want]) && inflight < MAXQ && settled) { e.loading = true; inflight++; const lod = e.want; window.__cityBusy++;   // round 7: busy until the tile is planted (was: only while the GLB fetch/parse ran → shots taken mid-load)
        const g4p = (G4 && lod < 2 && e.t.g4 && !e.g4tex) ? g4Tile(B, e.t.g4, window.__cityStats).catch(() => null) : null;
        fetchGLB(e.t.files[lod]).then(async g => {
          if (g4p && !e.g4tex) e.g4tex = await g4p;
          if (PITS_ON && lod === 0 && pitsReady()) await pitsReady();   // veg-integrate: cityassembler's pit list first (snap trees into pits)
          if (v2m && lod === 0) await v2m;   // v2map: species map + veg2 before the trees are planted
          const s = prep(g.scene, lod, e); s.traverse(o => o.layers.set(LAYER)); s.visible = false; root.add(s); e.obj[lod] = s; retryGate.success(e.t.files[lod]);
          if (lod < 2) window.__yhTerrain?.notifyRegionReady?.(`city:${e.t.r}_${e.t.c}:l${lod}`, new Set(['hero_buildings', 'active_player', 's4_highrises', 'v10_estates'])); })
          .catch(err => { retryGate.fail(e.t.files[lod]); console.warn('city tile', e.t.files[lod], err); }).finally(() => { e.loading = false; inflight--; window.__cityBusy--; }); }
    }
    // city-7 band files (after the LOD loads, so they never delay a LOD0/LOD1 tile)
    if (DBA > 0) for (const [, e, v] of order) { const f = e.t.files[2]; if (!f) continue;
      const db = atSpawn ? Math.min(DBG, 2400) : (p.y > 110 ? Math.min(DBA, 3400) : (CP && p.y < 120 ? DBG : DBA)), bw = e.want === 2 && v && e.d < db;
      if (e.band) { e.band.visible = bw && e.cur === 2; if (e.d > db + T) { root.remove(e.band); e.band.traverse(m => { if (m.isMesh) m.geometry.dispose(); }); e.band = null; } continue; }
      if (bw && !e.bandLoading && retryGate.ready(f) && inflight < MAXQ && settled) { e.bandLoading = true; inflight++; window.__cityBusy++;
        fetchGLB(f).then(g => { const s = g.scene; s.traverse(o => { o.layers.set(LAYER); if (o.isMesh) { o.material.dispose?.(); o.material = bandMat; o.castShadow = o.receiveShadow = false; o.name = 'city-band'; if (MAP_FIX) o.userData.noAO = true; } });
          s.visible = false; root.add(s); e.band = s; retryGate.success(f); clearGenericBoxes(s, undefined, THREE.Matrix4); window.__yhRegister?.(s); })
          .catch(err => { retryGate.fail(f); console.warn('city band', f, err); }).finally(() => { e.bandLoading = false; inflight--; window.__cityBusy--; }); } }
    const st = window.__cityStats.lod = [0, 0, 0]; for (const e of tiles.values()) st[e.cur]++;
    window.__cityStats.band = [...tiles.values()].filter(e => e.band && e.band.visible).length;
    if (CP) for (const e of tiles.values()) { const o = e.obj[0]; if (!o || !o.userData.cast) continue;
      const on = e.d < CSD; if (on !== o.userData.castOn) { o.userData.castOn = on; for (const m of o.userData.cast) m.castShadow = on; }
      const lvl = e.d < TSD ? 2 : e.d < TTD ? 1 : 0;   // 2: trees cast, 1: no tree shadows, 0: crowns only
      if (lvl !== o.userData.treeLvl) { o.userData.treeLvl = lvl; o.userData.trees.forEach((im, k) => { im.castShadow = lvl === 2; if (k === 0 && !FT2) im.visible = lvl > 0; }); } }
    if (FT2) ftNear();
  };
  // det-fartree-1: the near pool takes every city tree within FT_NEAR + 8 m of the camera (dither band 54–66 m), max 600
  let ftPool = null, ftLast = null;
  const ftNear = () => { if (!ftPool) { ftPool = nearPool(600); ftPool.traverse(o => o.layers.set(LAYER)); root.add(ftPool); }
    // refresh when the camera moved ≥ 2 m OR the set of loaded tile objects changed (GPU run4: the first call ran before any tile
    // had loaded, out = [], and a static camera never refilled the pool → no near trees in the shots)
    let key = 0; for (const e of tiles.values()) if (e.obj[e.cur]) key += 1 + e.cur * 1000;
    const p = camera.position; if (ftLast && ftLast.key === key && Math.hypot(p.x - ftLast.x, p.y - ftLast.y, p.z - ftLast.z) < 2) return; ftLast = p.clone(); ftLast.key = key;
    const R = FT_NEAR + 8, out = []; let dT = 0, dF = 0;
    for (const e of tiles.values()) { const o = e.obj[e.cur]; if (!o) continue;
      // plain tile-box distance (e.d subtracts the north-world hole and the view bias → GPU run: ftNear = 0 at citystreet)
      const bx = Math.max(e.t.x0 - p.x, 0, p.x - e.t.x0 - T), bz = Math.max(e.t.z0 - p.z, 0, p.z - e.t.z0 - T); if (bx * bx + bz * bz > R * R) continue;
      dT++; for (const im of o.userData.trees || []) { const L = im.userData.ft; if (!L) continue; dF++;
        for (let i = 0; i < L.n; i++) { if (cityD2(L.m[i * 16 + 12] - p.x, L.m[i * 16 + 13] - p.y, L.m[i * 16 + 14] - p.z) < R * R) out.push([L.m.subarray(i * 16, i * 16 + 16), L.v[i]]); } } }
    ftPool.userData.set(out); window.__cityStats.ftNear = out.length;
    const dbg = window.__cityStats.ftDbg = window.__cityStats.ftDbg || { calls: 0 }; dbg.calls++; Object.assign(dbg, { key, tilesNear: dT, ftMeshes: dF, out: out.length, cam: [+p.x.toFixed(1), +p.z.toFixed(1)], first: out[0] ? [+out[0][0][12].toFixed(1), +out[0][0][14].toFixed(1)] : null, rootPos: root.position.toArray() });
  };
  update(); setInterval(update, 300);
  console.log('city: tiles', tiles.size, 'buildings', man.tiles.reduce((s, t) => s + t.nb, 0));
  // city-4: ground height + building collision for the player outside the north world (LOD0 grid, else LOD1)
  const RSURF = Q.get('rsurf') !== '0';
  const tileAt = (x, z) => tiles.get(Math.floor((z - man.z0) / T) + ',' + Math.floor((x - man.x0) / T));
  const colOf = (x, z) => { const e = tileAt(x, z); if (!e) return null; return (e.obj[0] && e.obj[0].userData.col) || (e.obj[1] && e.obj[1].userData.col) || null; };
  const api = { root, manifest: man, extent: { x0: man.x0, x1: man.x1, z0: man.z0, z1: man.z1 },
    heightAt(x, z) { const c = colOf(x, z); if (!c || !c.H) return null; const fj = (x - c.x0) / c.st, fi = (z - c.z0) / c.st;
      const j = Math.min(Math.max(Math.floor(fj), 0), c.n - 2), i = Math.min(Math.max(Math.floor(fi), 0), c.n - 2), tx = Math.min(Math.max(fj - j, 0), 1), tz = Math.min(Math.max(fi - i, 0), 1);
      const H = c.H, n = c.n, a = H[i * n + j], b = H[i * n + j + 1], cc = H[(i + 1) * n + j], d = H[(i + 1) * n + j + 1];
      const w0 = (1 - tx) * (1 - tz), w1 = tx * (1 - tz), w2 = (1 - tx) * tz, w3 = tx * tz;
      let wSum = 0, hSum = 0;
      if (a > -1e8) { wSum += w0; hSum += a * w0; }
      if (b > -1e8) { wSum += w1; hSum += b * w1; }
      if (cc > -1e8) { wSum += w2; hSum += cc * w2; }
      if (d > -1e8) { wSum += w3; hSum += d * w3; }
      if (wSum === 0) return null;
      const hg = hSum / wSum;
      if (c.RS && RSURF) { const rj = Math.floor((x - c.x0) / c.rs), ri = Math.floor((z - c.z0) / c.rs);   // city-5: road / sidewalk / water surface
        const maxLift = 4.0;
        if (rj >= 0 && ri >= 0 && rj < c.rn && ri < c.rn) { const r = c.RS[ri * c.rn + rj]; if (r > hg && r < hg + maxLift) return r; } }
      return hg; },
    pushOut(pos, r, feetY) { const c = colOf(pos.x, pos.z); if (!c || !c.seg) return; const list = c.seg.get(Math.floor(pos.x / 20) + ',' + Math.floor(pos.z / 20)); if (!list) return;
      const S = c.S; for (const k of list) { const ax = S[k], az = S[k + 1], bx = S[k + 2], bz = S[k + 3], top = S[k + 4]; if (feetY > top - 0.3) continue;
        const ex = bx - ax, ez = bz - az, L2 = ex * ex + ez * ez || 1; let t = ((pos.x - ax) * ex + (pos.z - az) * ez) / L2; t = Math.max(0, Math.min(1, t));
        const qx = ax + ex * t, qz = az + ez * t, dx = pos.x - qx, dz = pos.z - qz, d = Math.hypot(dx, dz);
        if (d < r) { if (d < 1e-4) continue; pos.x = qx + dx / d * r; pos.z = qz + dz / d * r; } } } };
  window.__city = api;
  return api;
}

// height grid (ground mesh vertices snapped to their 12.5 / 25 m grid) + wall base segments (vertical triangles' low edges)
function collisionOf(obj, e, lod) {
  if (!e || lod > 1) return null;
  const st = lod === 0 ? 12.5 : 25, n = Math.round(e.t.x0 !== undefined ? 1600 / st : 0) + 1, H = new Float32Array(n * n).fill(-1e9);
  const x0 = e.t.x0, z0 = e.t.z0, v = new THREE.Vector3(), segs = [], roadMs = [];
  obj.traverse(o => { if (!o.isMesh || o.isInstancedMesh) return; const g = o.geometry, P = g.attributes.position, nm = o.material?.userData?.cityKind || o.material?.name;
    if (o.userData.cityGround) { for (let i = 0; i < P.count; i++) { v.fromBufferAttribute(P, i).applyMatrix4(o.matrixWorld);
        const j = Math.round((v.x - x0) / st), k = Math.round((v.z - z0) / st); if (j < 0 || k < 0 || j >= n || k >= n) continue;
        if (Math.abs(v.x - x0 - j * st) > 0.6 || Math.abs(v.z - z0 - k * st) > 0.6) continue; if (v.y > H[k * n + j]) H[k * n + j] = v.y; } return; }
    const kind = o.material?.userData?.cityKind;
    if (lod === 0 && (kind === 'city_road' || kind === 'city_walk' || kind === 'city_water')) { roadMs.push(o); return; }
    if (!o.userData.cityWalls) return;
    const I = g.index, cnt = I ? I.count : P.count, a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
    for (let t = 0; t < cnt; t += 3) { a.fromBufferAttribute(P, I ? I.getX(t) : t).applyMatrix4(o.matrixWorld); b.fromBufferAttribute(P, I ? I.getX(t + 1) : t + 1).applyMatrix4(o.matrixWorld); c.fromBufferAttribute(P, I ? I.getX(t + 2) : t + 2).applyMatrix4(o.matrixWorld);
      const ux = b.x - a.x, uy = b.y - a.y, uz = b.z - a.z, wx = c.x - a.x, wy = c.y - a.y, wz = c.z - a.z, ny = uz * wx - ux * wz, nl = Math.hypot(uy * wz - uz * wy, ny, ux * wy - uy * wx) || 1;
      if (Math.abs(ny / nl) > 0.2) continue;
      const q = [a, b, c].sort((p, r) => p.y - r.y); if (Math.abs(q[0].y - q[1].y) > 0.5 || Math.hypot(q[0].x - q[1].x, q[0].z - q[1].z) < 0.3) continue;
      segs.push(q[0].x, q[0].z, q[1].x, q[1].z, q[2].y); } });
  // city-5 walk test: the carriageway sits 0.2 m and the sidewalks 0.36 m above the 12.5 m terrain grid, so feet on the
  // grid sank 0.17–0.29 m into the road (CI &walktest). Top faces of the road / sidewalk ribbons are rasterized into a 2.5 m
  // surface grid (max y per cell centre, barycentric) that heightAt takes when it is above the terrain.
  let RS = null; const rs = 2.5, rn = Math.round(1600 / rs);
  if (roadMs.length) { RS = new Float32Array(rn * rn).fill(-1e9); const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
    for (const o of roadMs) { const g = o.geometry, P = g.attributes.position, I = g.index, cnt = I ? I.count : P.count;
      for (let t = 0; t < cnt; t += 3) { a.fromBufferAttribute(P, I ? I.getX(t) : t).applyMatrix4(o.matrixWorld); b.fromBufferAttribute(P, I ? I.getX(t + 1) : t + 1).applyMatrix4(o.matrixWorld); c.fromBufferAttribute(P, I ? I.getX(t + 2) : t + 2).applyMatrix4(o.matrixWorld);
        const d = (b.z - c.z) * (a.x - c.x) + (c.x - b.x) * (a.z - c.z); if (Math.abs(d) < 1e-6) continue;
        const ny = (b.z - a.z) * (c.x - a.x) - (b.x - a.x) * (c.z - a.z), area = Math.abs(d) / 2, slope = Math.max(Math.abs(a.y - b.y), Math.abs(b.y - c.y), Math.abs(a.y - c.y));
        if (slope > 0.12 + 0.5 * Math.sqrt(area)) continue;   // kerb faces / skirts (vertical) — top faces only
        const j0 = Math.max(0, Math.ceil((Math.min(a.x, b.x, c.x) - x0) / rs - 0.5)), j1 = Math.min(rn - 1, Math.floor((Math.max(a.x, b.x, c.x) - x0) / rs - 0.5));
        const i0 = Math.max(0, Math.ceil((Math.min(a.z, b.z, c.z) - z0) / rs - 0.5)), i1 = Math.min(rn - 1, Math.floor((Math.max(a.z, b.z, c.z) - z0) / rs - 0.5));
        for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) { const px = x0 + (j + 0.5) * rs, pz = z0 + (i + 0.5) * rs;
          const l1 = ((b.z - c.z) * (px - c.x) + (c.x - b.x) * (pz - c.z)) / d, l2 = ((c.z - a.z) * (px - c.x) + (a.x - c.x) * (pz - c.z)) / d, l3 = 1 - l1 - l2;
          if (l1 < -1e-4 || l2 < -1e-4 || l3 < -1e-4) continue; const y = l1 * a.y + l2 * b.y + l3 * c.y; if (y > RS[i * rn + j]) RS[i * rn + j] = y; } } } }
  const S = new Float32Array(segs), seg = new Map();
  for (let k = 0; k < S.length; k += 5) { const x0_ = Math.floor(Math.min(S[k], S[k + 2]) / 20 - 0.1), x1_ = Math.floor(Math.max(S[k], S[k + 2]) / 20 + 0.1), z0_ = Math.floor(Math.min(S[k + 1], S[k + 3]) / 20 - 0.1), z1_ = Math.floor(Math.max(S[k + 1], S[k + 3]) / 20 + 0.1);
    for (let gx = x0_; gx <= x1_; gx++) for (let gz = z0_; gz <= z1_; gz++) { const key = gx + ',' + gz; (seg.get(key) || seg.set(key, []).get(key)).push(k); } }
  return { H, n, st, x0, z0, S, seg, RS, rs, rn };
}

// city-4 street kit: shared materials for the LOD0 street layers + instanced trees from the tile's point primitive
// v2map: tile tree target heights per species (m, × the point's own scale); street pits use pv2 height × the street scale instead
const TILE_H7 = [null, 8.5, 7.0, 6.0, 8.0, 8.0, 8.5];
function streetKit(Q, v2mOf = () => null, mapFix = true) {
  const off = Q.get('street') === '0', RDD = Q.get('cperf') === '0' ? 1e5 : +(Q.get('rdd') || 300), WDD = Q.get('cperf') === '0' ? 1e5 : 140;
  const worldPos = (sh) => { sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vStW;')
      .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvStW = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vStW;\nfloat stH(vec2 p){ p = fract(p * vec2(0.1031, 0.1030)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x); }\nfloat stN(vec2 x){ vec2 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f); return mix(mix(stH(i), stH(i + vec2(1, 0)), f.x), mix(stH(i + vec2(0, 1)), stH(i + vec2(1, 1)), f.x), f.y); }'); };
  // road: asphalt (vertex colour) + value-noise wear; markings from aRdU (m across, m along), aRdA (width, lanes + 16·oneway),
  // aRdB (class rank, distance to the nearest junction): white edge lines, yellow double centre line on rank ≤ 5 two-way roads,
  // dashed 6 / 9 m lane lines, faded inside junctions 【估 GB 5768 practice】
  const road = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92, metalness: 0, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 });
  road.onBeforeCompile = (sh) => { worldPos(sh);
    sh.uniforms.uCityLampN = LAMPN;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 aRdU; attribute vec2 aRdA; attribute vec2 aRdB; varying vec2 vRdU; varying vec2 vRdA; varying vec2 vRdB;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvRdU = aRdU; vRdA = aRdA; vRdB = aRdB;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
uniform float uCityLampN;
varying vec2 vRdU; varying vec2 vRdA; varying vec2 vRdB;
float vCityRut = 0.0; float vCityPaint = 0.0; vec3 vCityMarkEm = vec3(0.0);
float rdL(float x, float c, float hw){ float fw = max(fwidth(x), 1e-3); return 1.0 - smoothstep(hw - fw * 0.5, hw + fw * 0.5, abs(x - c)); }
float rdDash(float s, float onLen, float per){ float fw = clamp(fwidth(s), 0.01, per * 0.25); float a = mod(s, per); float d = smoothstep(0.0, fw, a) * (1.0 - smoothstep(onLen - fw, onLen, a)); return mix(d, onLen / per, smoothstep(per * 0.15, per * 0.45, fw)); }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
      { const float RDD = ${RDD.toFixed(1)}; float x = vRdU.x, s = vRdU.y, w = vRdA.x, rdCode = floor(vRdA.y + 0.5), lanes = mod(rdCode, 16.0), ow = step(15.5, rdCode), rk = floor(vRdB.x + 0.5), jd = vRdB.y;
        float vd = length(vViewPosition);   // city-5: lane lines / fine wear only within RDD m (sub-pixel beyond; the loop was paid on every far road pixel)
        float n = stN(vStW.xz * 0.35) * 0.6 + (vd < RDD ? stN(vStW.xz * 2.1) : 0.5) * 0.4; diffuseColor.rgb *= (0.82 + 0.36 * n) * 0.6;   // c3 citystreet: asphalt read light grey → ×0.6 【估】
        if (vd < RDD) {
        float on = (rk < 8.5 ? 1.0 : 0.0) * smoothstep(0.0, 1.5, jd) * (1.0 - smoothstep(RDD * 0.7, RDD, vd));
        float fZ = (1.0 - smoothstep(140.0, 220.0, vd));
        float per = ow > 0.5 ? max(lanes, 1.0) : max(floor(lanes * 0.5 + 0.01), 1.0);
        float lw = (ow > 0.5 ? w : w * 0.5) / per;
        // Wheel-path polish + subtle transverse crack seal every 18 m
        float lanePos = fract((ow > 0.5 ? x : (x < w * 0.5 ? x : x - w * 0.5)) / max(lw, 1.0)) * lw - lw * 0.5;
        float rut = exp(-pow((abs(lanePos) - 0.85) / 0.35, 2.0)) * step(0.4, x) * step(x, w - 0.4) * fZ;
        vCityRut = rut;
        diffuseColor.rgb *= 1.0 - 0.11 * rut;
        float cs = floor(s / 18.0);
        if (stH(vec2(cs, 5.7)) < 0.28) {
          float sc = cs * 18.0 + 3.0 + 12.0 * stH(vec2(cs, 2.3)) + 0.22 * (stN(vec2(x * 0.5, cs)) - 0.5);
          float fwS = max(fwidth(s), 0.015);
          float seal = (1.0 - smoothstep(0.025, 0.025 + fwS, abs(s - sc))) * fZ;
          diffuseColor.rgb *= 1.0 - 0.22 * seal;
        }
        float isGuide = step(7.2, jd) * step(jd, 28.0) * step(rk, 7.4);
        float dash = max(rdDash(s, 6.0, 15.0), isGuide);
        float white = 0.0, yel = 0.0;
        if (rk < 7.5 && w > 6.05) white = max(rdL(x, 0.45, 0.08), rdL(x, w - 0.45, 0.08));
        if (ow < 0.5 && lanes >= 1.5) { if (rk < 5.5) yel = max(rdL(x, w * 0.5 - 0.15, 0.075), rdL(x, w * 0.5 + 0.15, 0.075)); else white = max(white, rdL(x, w * 0.5, 0.075) * max(rdDash(s, 2.0, 6.0), isGuide)); }
        for (int k = 1; k < 4; k++) { if (float(k) >= per - 0.5) break; float c = float(k) * lw; white = max(white, rdL(x, c, 0.075) * dash); if (ow < 0.5) white = max(white, rdL(x, w - c, 0.075) * dash); }
        // Intersection crosswalk (jd 1.8..5.8 m) + stop line (jd 6.8..7.2 m)
        if (rk < 7.5 && w >= 6.95 && fZ > 0.01) {
          float inCw = step(1.8, jd) * step(jd, 5.8) * step(0.5, x) * step(x, w - 0.5);
          float fwX = max(fwidth(x), 0.015);
          float barP = abs(fract((x + 50.0) / 1.05) - 0.5) * 1.05;
          float bar = 1.0 - smoothstep(0.225 - fwX * 0.5, 0.225 + fwX * 0.5, barP);
          if (inCw > 0.5) { white = max(white, bar * fZ); yel *= 1.0 - fZ; }
          float inStop = step(6.8, jd) * step(jd, 7.2) * (ow > 0.5 ? step(0.3, x) * step(x, w - 0.3) : step(w * 0.5 + 0.25, x) * step(x, w - 0.3));
          white = max(white, inStop * fZ);
        }
        float wear = 0.75 + 0.25 * stN(vStW.xz * 1.3);
        vCityPaint = max(white, yel) * on * wear;
        vCityMarkEm = (vec3(0.26, 0.26, 0.25) * white + vec3(0.32, 0.21, 0.025) * yel) * on * wear * (1.0 - smoothstep(90.0, 180.0, vd));
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.72, 0.72, 0.68), white * on * wear);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.62, 0.44, 0.08), yel * on * wear); } }`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
      if (uCityLampN > 0.0) totalEmissiveRadiance += vCityMarkEm * uCityLampN;`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
      roughnessFactor = mix(roughnessFactor, 0.76, vCityRut);
      roughnessFactor = mix(roughnessFactor, 0.55, vCityPaint);`); };
  road.userData.cityKind = 'city_road';
  road.userData.wetKind = 'asphalt';
  road.userData.hookKey = 'city-road-st';
  // kerbs / sidewalks / plazas: vertex colour × 0.5 m paver joints (uv = metres) + granite mottling + tactile strip hint
  const walk = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.88, metalness: 0, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 });
  walk.onBeforeCompile = (sh) => { worldPos(sh);
    sh.fragmentShader = sh.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
      { vec2 p = vStW.xz; float j = 0.0, h = 0.5;
        if (length(vViewPosition) < ${WDD.toFixed(1)}) { vec2 g = abs(fract(p * vec2(2.0, 4.0)) - 0.5); float fw = max(fwidth(p.x * 4.0), 1e-3);   // city-5: joints faded out by ~80 m anyway (fw term)
          j = smoothstep(0.5 - fw, 0.5, max(g.x, g.y)) * (1.0 - smoothstep(0.3, 0.9, fw * 4.0)); h = stH(floor(p * vec2(2.0, 4.0))); }
        float n = stN(p * 0.5) * 0.5 + h * 0.5;
        vec3 warmG = mix(vec3(0.95, 0.94, 0.92), vec3(1.06, 1.03, 0.97), h);
        diffuseColor.rgb *= warmG * (0.86 + 0.24 * n) * (1.0 - 0.28 * j); }`); };
  walk.userData.cityKind = 'city_walk';
  walk.userData.wetKind = 'paving';
  walk.userData.hookKey = 'city-walk-st';
  const water = new THREE.MeshStandardMaterial({ color: 0x2f4a4c, roughness: 0.1, metalness: 0.05, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 });
  water.userData.cityKind = 'city_water';
  // trees: one low-poly broadleaf (5-sided trunk + 20-face crown), flat shaded, vertex colours; instance scale / tint from COLOR_0
  const tg = (() => { const t = new THREE.CylinderGeometry(0.13, 0.2, 2.6, 5); t.translate(0, 1.3, 0);
    const c = new THREE.IcosahedronGeometry(1, 0); c.scale(2.3, 2.0, 2.3); c.translate(0, 3.9, 0);
    const col = (g, r, gg, b) => { const n = g.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) { a[i * 3] = r; a[i * 3 + 1] = gg; a[i * 3 + 2] = b; } g.setAttribute('color', new THREE.BufferAttribute(a, 3)); };
    const t2 = t.toNonIndexed(), c2 = c.toNonIndexed(); t2.deleteAttribute('uv'); c2.deleteAttribute('uv'); col(t2, 0.16, 0.12, 0.08); col(c2, 0.09, 0.15, 0.05);
    for (const g of [t2, c2]) g.computeVertexNormals(); return [t2, c2]; })();
  const treeMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, metalness: 0, flatShading: true });
  windSway(treeMat, 'city');   // cloud-1: city trees sway with the live wind (?treesway=0 off)
  let ftMat = null;   // det-fartree-1 impostor material (built on first use)
  return {
    mat(o) { if (off && /^city_(road|walk|water)$/.test(o.material?.name || '')) { o.visible = false; return true; }
      const nm = o.material?.name, g = o.geometry;
      if (nm === 'city_road') { const u = g.attributes.uv, a = g.attributes.uv1, b = g.attributes.uv2;
        const cp = (at) => { const n = at.count, f = new Float32Array(n * 2); for (let i = 0; i < n; i++) { f[i * 2] = at.getX(i); f[i * 2 + 1] = at.getY(i); } return new THREE.BufferAttribute(f, 2); };
        if (u && a && b) { g.setAttribute('aRdU', cp(u)); g.setAttribute('aRdA', cp(a)); g.setAttribute('aRdB', cp(b)); }
        for (const k of ['uv', 'uv1', 'uv2']) if (g.attributes[k]) g.deleteAttribute(k);
        o.material.dispose?.(); o.material = road; o.receiveShadow = true; o.castShadow = false; return true; }
      if (nm === 'city_walk') { o.material.dispose?.(); o.material = walk; o.receiveShadow = true; o.castShadow = false; if (g.attributes.uv) g.deleteAttribute('uv'); return true; }
      if (nm === 'city_water') {
        if (mapFix) {
          if (!g.boundingBox) g.computeBoundingBox();
          const wbb = g.boundingBox ? g.boundingBox.clone().applyMatrix4(o.matrixWorld) : null;
          if (wbb && wbb.max.y < -32) { o.visible = false; return true; }
        }
        o.material.dispose?.(); o.material = water; o.receiveShadow = true; o.castShadow = false; return true;
      }
      return false; },
    trees(pts, lod, pitId = null) { if (off || Q.get('ctrees') === '0') return null;
      const P = pts.geometry.attributes.position, C = pts.geometry.attributes.color, n = P.count; if (!n) return null;
      const clearInRoad = typeof window !== 'undefined' ? window.__yhOuterRoadTreeClear : null;
      const surfGround = typeof window !== 'undefined' ? window.__yhSurfaceGroundAt : null;
      const isBuried = (v) => !!(surfGround && isBuriedUnderElevatedDeck(v.x, v.y, v.z, surfGround(v.x, v.z)));
      // veg-integrate (streetpits.js): world xz of every tree, snapped into the cityassembler 树池 it shares a spot with; tile registered
      const V2M = FT2 && pitId ? v2mOf() : null, SPO = V2M && PITS_ON ? new Int8Array(n).fill(-1) : null;   // v2map: pit species of each snapped tree
      let SXZ = null; if (pitId && PITS_ON) { const v0 = new THREE.Vector3(); SXZ = new Float64Array(n * 2);
        for (let i = 0; i < n; i++) { v0.fromBufferAttribute(P, i).applyMatrix4(pts.matrixWorld); SXZ[i * 2] = v0.x; SXZ[i * 2 + 1] = v0.z; } snapTile(pitId, SXZ, SPO); }
      const at = (v, i) => { v.fromBufferAttribute(P, i).applyMatrix4(pts.matrixWorld); if (SXZ) { v.x = SXZ[i * 2]; v.z = SXZ[i * 2 + 1]; } return v; };
      if (FT2) {   // det-fartree-1: one impostor instance per tree (6 tris, 1 draw per tile); matrices kept for the near pool
        if (!ftMat) { ftMat = farMaterial(); }
        // v2map: species per tree (0 国槐 stays in this tile's impostor mesh; others → veg2 shared pools)
        let spOf = null, lists = null;
        if (V2M) { lists = new Map(); const vv = new THREE.Vector3();
          spOf = (i) => { at(vv, i); if ((clearInRoad && clearInRoad(vv.x, vv.z)) || isBuried(vv)) return -1; if (SPO && SPO[i] >= 0) return SPO[i]; const h = C ? (C.getY(i) * 7.31) % 1 : 0.5; return tileSpeciesAt(vv.x, vv.z, h); }; }   // -1: stands in drawn water or outer arterial lane → no tree
        const SP = spOf ? new Int8Array(n) : null; let n0 = n;
        if (SP) { n0 = 0; for (let i = 0; i < n; i++) { SP[i] = spOf(i); if (SP[i] === 0) n0++; if (SP[i] < 0) V2MAP_STATS.tileInWater++; else V2MAP_STATS.tile[SP[i]]++; } }
        const I = impostor(), im = new THREE.InstancedMesh(I.geo, ftMat, Math.max(n0, 1)), M = new THREE.Matrix4(), q = new THREE.Quaternion(), sc = new THREE.Vector3(), v = new THREE.Vector3(), cc = new THREE.Color(), Y = new THREE.Vector3(0, 1, 0);
        const vs = new Float32Array(n0); let j = 0;
        for (let i = 0; i < n; i++) { at(v, i);
          if (!SP && ((clearInRoad && clearInRoad(v.x, v.z)) || isBuried(v))) continue;
          const s = C ? C.getX(i) : 1, var_ = C ? C.getY(i) : 0.5, forest = C ? C.getZ(i) > 0.5 : false;
          if (SP && SP[i] < 0) continue; if (SP && SP[i] !== 0) { let L = lists.get(SP[i]); if (!L) lists.set(SP[i], L = []); L.push([v.x, v.y, v.z, var_ * 6.283, s * (forest ? 1.15 : 1)]); continue; }
          q.setFromAxisAngle(Y, var_ * 6.283); const k = s * (forest ? 1.25 : 1); sc.set(k, k * (0.85 + 0.3 * var_), k);
          M.compose(v, q, sc); im.setMatrixAt(j, M); im.setColorAt(j, farColour(cc, var_).multiplyScalar(forest ? 0.8 : 1)); vs[j] = var_; j++; }
        im.count = j;
        im.castShadow = lod === 0; im.receiveShadow = true; im.computeBoundingSphere(); im.name = 'city-trees';
        im.userData.ft = { m: im.instanceMatrix.array, v: vs, n: j }; im.userData.noAO = true;   // impostor quads out of the GTAO prepass (alpha ignored there → dark boxes on GPU)
        const g = new THREE.Group(); g.name = 'city-trees'; g.add(im);
        if (lists) for (const [sp, L] of lists) { try { const P7 = V2M.m.cityPool7(sp, { renderer: V2M.renderer, camera: V2M.camera, scene: V2M.scene, targetH: TILE_H7[sp] });
          if (P7) g.add(P7.pool.cell('tile:' + pitId + ':' + sp, L, P7.scaleMul)); } catch (err) { console.warn('v2map tile species', sp, err); } }
        return g; }
      const g = new THREE.Group(); g.name = 'city-trees'; const ims = tg.map(geo => new THREE.InstancedMesh(geo, treeMat, n));
      const M = new THREE.Matrix4(), q = new THREE.Quaternion(), sc = new THREE.Vector3(), v = new THREE.Vector3(), cc = new THREE.Color(), Y = new THREE.Vector3(0, 1, 0);
      let j = 0;
      for (let i = 0; i < n; i++) { at(v, i);
        if ((clearInRoad && clearInRoad(v.x, v.z)) || isBuried(v)) continue;
        const s = C ? C.getX(i) : 1, var_ = C ? C.getY(i) : 0.5, forest = C ? C.getZ(i) > 0.5 : false;
        q.setFromAxisAngle(Y, var_ * 6.283); const k = s * (forest ? 1.25 : 1); sc.set(k, k * (0.85 + 0.3 * var_), k);
        M.compose(v, q, sc); ims[0].setMatrixAt(j, M); ims[1].setMatrixAt(j, M);
        cc.setRGB(0.85 + 0.3 * var_, 0.9 + 0.2 * (1 - var_), 0.8 + 0.2 * var_).multiplyScalar(forest ? 0.8 : 1); ims[1].setColorAt(j, cc); j++; }
      for (const im of ims) { im.count = j; im.castShadow = lod === 0; im.receiveShadow = true; im.computeBoundingSphere(); im.name = 'city-trees'; g.add(im); }
      return g; },
  };
}
