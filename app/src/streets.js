// Street pipeline blocks (?streets=1, off by default). The 豆包 F street blocks are rebuilt in Blender 4.3 headless on
// GitHub Actions (tools/streets: gen_block.py geometry, blender_build.py export, build.sh gltfpack; never committed) from
// our own footprints / heights (buildings.json) and facade classes (facades.json); colours are numbers only. Each block
// segment (≤ 400 m of centreline) is one LOD0 glb (walls city_wall with the r12 facade atlas streams, roof parts city_roof
// with roofs.js aRoof) + one LOD1 glb (plain prisms). main.js leaves those footprints out of its building chunks (their
// collision stays) and this module streams the blocks after the first frame:
//   · every segment's LOD1 first (a few KB each), drawn with the roof material (aRoof kind 3: flat kit colour);
//   · LOD0 for segments whose box lies within ?streetd= m (default 300; first-load budget: ≤ ~1–2 blocks) of the camera, nearest first, checked once a second;
//   · all resident geometry is re-merged into 2 meshes (walls: main.js stWallMat = the city wall chain + streetDetail facade
//     detail; roofMat) whenever the set changes, plus (streets-2, ?kit=0 off) 1 street-kit mesh (streetkit.js: CC0 road /
//     pavement / kerb / 盲道 surfaces of the block's roads + guardrails / bollards / tree grates / AC units of the LOD0 segments)
//     → +3 meshes in total, kit without shadows.
// window.__streetsBusy counts loads in flight (the shots harness waits for it); window.__streetsStats = bytes / tris / segs.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { loadKit, kitMaterial, streetDetail, buildSurfaces, buildProps, geom as KIT_GEOM } from './streetkit.js';
import { KIT2, loadKitManifest, unifyStreetTemplates, kitStreetLife } from './modules/kitv.js';   // kit-2: ?kitv=2 one canonical 石墩 / 人行护栏 (default off)
import { ITEMS as FURN_ITEMS, FurnKit } from './modules/furniture.js';   // streets-2: CC0 street kit + facade detail (?kit=0 off)
import { fetchJSON, fetchArrayBuffer } from './data-loader.js';

const Q = new URLSearchParams(location.search);
export const STREETS = Q.get('streets') !== '0';

export async function manifest(base) {
  if (!STREETS) return null;
  try { return await fetchJSON(base + 'streets/streets.json'); } catch (e) { console.warn('streets manifest', e); return null; }
}
export const hiddenIds = (M) => new Set(M ? M.blocks.flatMap(s => s.ids) : []);

// glb mesh → plain float32 geometry in world space with the app's attribute names (same streams as city.js prep)
function convert(mesh, kind) {
  const g = mesh.geometry, A = g.attributes, n = A.position.count, mw = mesh.matrixWorld, nm = new THREE.Matrix3().getNormalMatrix(mw);
  const rd = (a, k) => { const o = new Float32Array(n * k); for (let i = 0; i < n; i++) { o[i * k] = a.getX(i); if (k > 1) o[i * k + 1] = a.getY(i); if (k > 2) o[i * k + 2] = a.getZ(i); } return o; };
  const d = new THREE.BufferGeometry();
  d.setAttribute('position', new THREE.BufferAttribute(rd(A.position, 3), 3)); d.attributes.position.applyMatrix4(mw);
  d.setAttribute('normal', new THREE.BufferAttribute(rd(A.normal, 3), 3)); d.attributes.normal.applyNormalMatrix(nm);   // applyNormalMatrix re-normalises
  d.setAttribute('color', new THREE.BufferAttribute(A.color ? rd(A.color, 3) : new Float32Array(n * 3).fill(0.6), 3));
  const ag = new Float32Array(n * 3);
  if (kind === 'lod1') {   // flat kit colour on the roof material: uv = plan metres, aRoof = (3, 0, 0)
    const p = d.attributes.position.array, uv = new Float32Array(n * 2), ar = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { uv[i * 2] = p[i * 3]; uv[i * 2 + 1] = -p[i * 3 + 2]; ar[i * 3] = 3; ag[i * 3] = 3; ag[i * 3 + 1] = 1; }
    d.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); d.setAttribute('aRoof', new THREE.BufferAttribute(ar, 3));
  } else {
    const uv0 = A.uv, uv1 = A.uv1, uv2 = A.uv2, uv3 = A.uv3;
    if (kind === 'wall') { const dt = new Float32Array(n); if (uv3) for (let i = 0; i < n; i++) dt[i] = Math.round(uv3.getX(i)); d.setAttribute('aDet', new THREE.BufferAttribute(dt, 1)); }
    d.setAttribute('uv', new THREE.BufferAttribute(rd(uv0, 2), 2));
    const wall = kind === 'wall', af = wall ? new Float32Array(n * 2) : null, ar = wall ? null : new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      const fs = uv2.getX(i), fl = wall ? uv2.getY(i) : 3;
      ag[i * 3] = fl > 0.1 ? fl : 3; ag[i * 3 + 1] = uv1.getX(i); ag[i * 3 + 2] = Math.round(uv1.getY(i) * 997);
      if (wall) { const sh = fs >= 15.5 ? 1 : 0; af[i * 2] = Math.round(fs - 16 * sh); af[i * 2 + 1] = sh; }
      else { ar[i * 3] = Math.round(fs); ar[i * 3 + 1] = uv2.getY(i); ar[i * 3 + 2] = uv3 ? uv3.getX(i) : 0; }
    }
    if (wall) d.setAttribute('aFac', new THREE.BufferAttribute(af, 2)); else d.setAttribute('aRoof', new THREE.BufferAttribute(ar, 3));
  }
  d.setAttribute('aAge', new THREE.BufferAttribute(ag, 3));
  // streets-4 baked weathering: COLOR_0.a (1 = neutral) → aVcw = 1 − a (0 = neutral, also the WebGL default for meshes without it)
  const vw = new Float32Array(n); if (kind !== 'lod1' && A.color && A.color.itemSize === 4) for (let i = 0; i < n; i++) vw[i] = Math.min(1, Math.max(0, 1 - A.color.getW(i)));
  d.setAttribute('aVcw', new THREE.BufferAttribute(vw, 1));
  if (g.index) { const ix = new Uint32Array(g.index.count); for (let i = 0; i < ix.length; i++) ix[i] = g.index.getX(i); d.setIndex(new THREE.BufferAttribute(ix, 1)); }
  else d.setIndex(new THREE.BufferAttribute(Uint32Array.from({ length: n }, (_, i) => i), 1));
  return d;
}

const KIT = Q.get('kit') !== '0';
// streets-4: apply the baked weathering (tools/streets/weather_vc.py) on the street wall / roof materials (?vcw=0 off).
// d = aVcw: up-facing faces (world n.y > 0.7) → mix toward a pale dust grey (lightening); all others → colour × (1 − d).
// Injected just before lights_physical_fragment, i.e. after every map / atlas / aging hook has set diffuseColor.
const VCW = Q.get('vcw') !== '0';
export function vcwPatch(mat) {
  if (!VCW || mat.userData.vcw) return; mat.userData.vcw = true;
  const prev = mat.onBeforeCompile;
  mat.onBeforeCompile = (sh, r) => {
    if (prev) prev.call(mat, sh, r);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float aVcw; varying float vVcw; varying float vVcwUp;')
      .replace('#include <project_vertex>', '#include <project_vertex>\nvVcw = aVcw; vVcwUp = normalize(mat3(modelMatrix) * objectNormal).y;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vVcw; varying float vVcwUp;')
      .replace('#include <lights_physical_fragment>', `{
        float vd = clamp(vVcw, 0.0, 1.0);
        if (vVcwUp > 0.7) diffuseColor.rgb = mix(diffuseColor.rgb, max(diffuseColor.rgb, vec3(0.50, 0.47, 0.42)), vd);   // dust (linear ≈ sRGB #bcb6ad)
        else diffuseColor.rgb *= 1.0 - vd;
      }
      #include <lights_physical_fragment>`);
  };
  const key = mat.customProgramCacheKey ? mat.customProgramCacheKey.bind(mat) : () => '';
  mat.customProgramCacheKey = () => key() + '|vcw-1'; mat.needsUpdate = true;
}
export function init(scene, { camera, base, mats, M, heightAt, glass = true, roadsFallback = null }) {
  if (!M || !M.blocks.length) return null;
  vcwPatch(mats.wallMat); vcwPatch(mats.roofMat);
  const B = base + 'streets/blocks/', loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  const root = new THREE.Group(); root.name = 'streets'; scene.add(root);
  const D = +(Q.get('streetd') || 300), st = window.__streetsStats = { vcw: VCW, bytes: 0, loads: 0, lod0: [], tris: 0, segs: M.blocks.length };
  window.__streetsBusy = (window.__streetsBusy || 0) + 1;   // held until the first pass (LOD1 + LOD0 in range) is resident
  const segs = M.blocks.map(s => ({ ...s, l1: null, l0: null, want0: false, busy: false, l1Busy: false, l0Failures: 0, l0RetryAfter: 0, l1Failures: 0, l1RetryAfter: 0 }));
  const load = async (f) => { window.__streetsBusy++;
    try { const buf = await fetchArrayBuffer(B + f); st.bytes += buf.byteLength; st.loads++;
      const gl = await new Promise((res, rej) => loader.parse(buf, B, res, rej)); gl.scene.updateMatrixWorld(true); return gl.scene; }
    finally { window.__streetsBusy--; } };
  const parts = (sceneObj, lod1) => { const w = [], r = [];
    sceneObj.traverse(o => { if (!o.isMesh) return; const nm = o.material?.name;
      if (lod1) r.push(convert(o, 'lod1')); else if (nm === 'city_wall') w.push(convert(o, 'wall')); else r.push(convert(o, 'roof'));
      o.geometry.dispose(); });
    return { w, r }; };
  let meshW = null, meshR = null, meshK = null, kit = null, kitSurf = null, kitMat = null;
  const rebuild = () => {
    const w = [], r = [];
    const k = kitSurf ? [kitSurf] : [];
    for (const s of segs) { if (s.l0) { w.push(...s.l0.w); r.push(...s.l0.r); if (s.kp) k.push(s.kp); } else if (s.l1) r.push(...s.l1.r); }
    for (const m of [meshW, meshR, meshK]) if (m) { root.remove(m); m.geometry.dispose(); }
    meshW = meshR = meshK = null; st.tris = 0;
    const mk = (list, mat) => { if (!list.length) return null; const g = mergeGeometries(list); if (!g) return null;
      const m = new THREE.Mesh(g, mat); m.castShadow = m.receiveShadow = true; g.computeBoundingSphere();
      m.onBeforeRender = function () {};   // not the prototype hook → merge.js mergeStatic / shadowProxies leave these dynamic meshes alone
      m.userData.noMerge = true; root.add(m); st.tris += g.index.count / 3; return m; };
    meshW = mk(w, mats.wallMat); meshR = mk(r, mats.roofMat); if (meshW) meshW.userData.cityWalls = true;
    if (kitMat && k.length) { meshK = mk(k, kitMat); meshK.castShadow = false; meshK.renderOrder = 2; st.kitTris = meshK.geometry.index.count / 3; }
    st.lod0 = segs.filter(s => s.l0).map(s => s.id);
  };
  const dist = (s, p) => { const [x0, z0, x1, z1] = s.bbox; return Math.hypot(Math.max(x0 - p.x, 0, p.x - x1), Math.max(z0 - p.z, 0, p.z - z1)); };
  const tick = async () => {
    const p = camera.getWorldPosition(new THREE.Vector3());
    const want = segs.filter(s => dist(s, p) < D).sort((a, b) => dist(a, p) - dist(b, p));
    let changed = false;
    for (const s of segs) if (s.l0 && !want.includes(s) && dist(s, p) > D * 1.5) { s.l0.w.concat(s.l0.r).forEach(g => g.dispose()); s.l0 = null; if (s.kp) { s.kp.dispose(); s.kp = null; } changed = true; }
    for (const s of want) {
      if (!s.l1 && !s.l1Busy && Date.now() >= s.l1RetryAfter) {
        // Do not await a failed LOD1 retry here: one slow/offline segment must not block
        // LOD0 streaming for every nearer segment later in this camera tick.
        s.l1Busy = true;
        load(s.lod1).then(sceneObj => {
          s.l1 = parts(sceneObj, true); s.l1Failures = 0; s.l1RetryAfter = 0; rebuild();
        }).catch(e => {
          s.l1Failures++; s.l1RetryAfter = Date.now() + Math.min(30000, 1000 * (2 ** Math.min(s.l1Failures - 1, 5)));
          console.warn('streets lod1', s.id, e);
        }).finally(() => { s.l1Busy = false; });
      }
      if (!s.l0 && !s.busy && Date.now() >= s.l0RetryAfter) { s.busy = true;
        try { s.l0 = parts(await load(s.file), false); s.l0Failures = 0; s.l0RetryAfter = 0; changed = true;
          if (kit && heightAt) { s.kp = buildProps(M.kit || [], s, kit.tpl, heightAt); st.kitProps[s.id] = s.kp.userData; } }
        catch (e) { s.l0Failures++; s.l0RetryAfter = Date.now() + Math.min(30000, 1000 * (2 ** Math.min(s.l0Failures - 1, 5))); console.warn('streets lod0', s.id, e); }
        finally { s.busy = false; } }
    }
    if (changed) rebuild();
  };
  (async () => {
    while ((window.__frames || 0) < 1) await new Promise(r => setTimeout(r, 100));   // stream after the first frame
    try {
      if (KIT && heightAt && (M.kit || []).length) {
        try { st.kitProps = {}; kit = await loadKit(import.meta.env.BASE_URL, st);   // tex/streets/ sits beside data/, not in it
          if (KIT2) { await loadKitManifest(import.meta.env.BASE_URL); kit.tpl = unifyStreetTemplates(kit.tpl, FURN_ITEMS); }
          if (KIT2) { const V = await import('./modules/vegetation.js'), { coverageTexture } = await import('./modules/grass.js'); st.kit2 = kitStreetLife(root, M.kit, heightAt, { FurnKit, V, G: KIT_GEOM, cov: coverageTexture }); }   // kit-2: lamps + 国槐 per archetype
          kitMat = kitMaterial(kit.kit); streetDetail(mats.wallMat, kit.fac, { glass }); mats.wallMat.needsUpdate = true;
          kitSurf = buildSurfaces(M.kit, heightAt); st.kitSurfTris = kitSurf.index.count / 3;
          const cr = document.getElementById('credit'); if (cr) cr.textContent += ' · 街道 CC0: CGBookcase · ambientCG · The Base Mesh · 3dmodelscc0'; }
        catch (e) { console.warn('streets kit', e); kit = null; kitMat = null; }
      }
      if (!kitSurf && roadsFallback) { roadsFallback(); roadsFallback = null; }   // streets-4: kit off / failed → roads.js ribbons back
      await Promise.all(segs.map(async s => { try { s.l1 = parts(await load(s.lod1), true); } catch (e) { s.l1Failures++; s.l1RetryAfter = Date.now() + Math.min(30000, 1000 * (2 ** Math.min(s.l1Failures - 1, 5))); console.warn('streets lod1', s.id, e); } }));
      rebuild(); await tick();
    } finally { window.__streetsBusy--; }
    setInterval(() => { tick().catch(e => console.warn('streets tick', e)); }, 1000);
  })();
  return root;
}
