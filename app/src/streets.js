// Street pipeline blocks (?streets=1, off by default). The 豆包 F street blocks are rebuilt in Blender 4.3 headless on
// GitHub Actions (tools/streets: gen_block.py geometry, blender_build.py export, build.sh gltfpack; never committed) from
// our own footprints / heights (buildings.json) and facade classes (facades.json); colours are numbers only. Each block
// segment (≤ 400 m of centreline) is one LOD0 glb (walls city_wall with the r12 facade atlas streams, roof parts city_roof
// with roofs.js aRoof) + one LOD1 glb (plain prisms). main.js leaves those footprints out of its building chunks (their
// collision stays) and this module streams the blocks after the first frame:
//   · every segment's LOD1 first (a few KB each), drawn with the roof material (aRoof kind 3: flat kit colour);
//   · LOD0 for segments whose box lies within ?streetd= m (default 300; first-load budget: ≤ ~1–2 blocks) of the camera, nearest first, checked once a second;
//   · all resident geometry is re-merged into 2 meshes (wallMat, roofMat) whenever the set changes → +2 draws in total.
// window.__streetsBusy counts loads in flight (the shots harness waits for it); window.__streetsStats = bytes / tris / segs.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const Q = new URLSearchParams(location.search);
export const STREETS = Q.get('streets') === '1';

export async function manifest(base) {
  if (!STREETS) return null;
  try { const r = await fetch(base + 'streets/streets.json'); return r.ok ? await r.json() : null; } catch (e) { console.warn('streets manifest', e); return null; }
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
  if (g.index) { const ix = new Uint32Array(g.index.count); for (let i = 0; i < ix.length; i++) ix[i] = g.index.getX(i); d.setIndex(new THREE.BufferAttribute(ix, 1)); }
  else d.setIndex(new THREE.BufferAttribute(Uint32Array.from({ length: n }, (_, i) => i), 1));
  return d;
}

export function init(scene, { camera, base, mats, M }) {
  if (!M || !M.blocks.length) return null;
  const B = base + 'streets/blocks/', loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  const root = new THREE.Group(); root.name = 'streets'; scene.add(root);
  const D = +(Q.get('streetd') || 300), st = window.__streetsStats = { bytes: 0, loads: 0, lod0: [], tris: 0, segs: M.blocks.length };
  window.__streetsBusy = (window.__streetsBusy || 0) + 1;   // held until the first pass (LOD1 + LOD0 in range) is resident
  const segs = M.blocks.map(s => ({ ...s, l1: null, l0: null, want0: false, busy: false }));
  const load = async (f) => { window.__streetsBusy++;
    try { const buf = await (await fetch(B + f)).arrayBuffer(); st.bytes += buf.byteLength; st.loads++;
      const gl = await new Promise((res, rej) => loader.parse(buf, B, res, rej)); gl.scene.updateMatrixWorld(true); return gl.scene; }
    finally { window.__streetsBusy--; } };
  const parts = (sceneObj, lod1) => { const w = [], r = [];
    sceneObj.traverse(o => { if (!o.isMesh) return; const nm = o.material?.name;
      if (lod1) r.push(convert(o, 'lod1')); else if (nm === 'city_wall') w.push(convert(o, 'wall')); else r.push(convert(o, 'roof'));
      o.geometry.dispose(); });
    return { w, r }; };
  let meshW = null, meshR = null;
  const rebuild = () => {
    const w = [], r = [];
    for (const s of segs) { if (s.l0) { w.push(...s.l0.w); r.push(...s.l0.r); } else if (s.l1) r.push(...s.l1.r); }
    for (const m of [meshW, meshR]) if (m) { root.remove(m); m.geometry.dispose(); }
    meshW = meshR = null; st.tris = 0;
    const mk = (list, mat) => { if (!list.length) return null; const g = mergeGeometries(list); if (!g) return null;
      const m = new THREE.Mesh(g, mat); m.castShadow = m.receiveShadow = true; g.computeBoundingSphere();
      m.onBeforeRender = function () {};   // not the prototype hook → merge.js mergeStatic / shadowProxies leave these dynamic meshes alone
      m.userData.noMerge = true; root.add(m); st.tris += g.index.count / 3; return m; };
    meshW = mk(w, mats.wallMat); meshR = mk(r, mats.roofMat); if (meshW) meshW.userData.cityWalls = true;
    st.lod0 = segs.filter(s => s.l0).map(s => s.id);
  };
  const dist = (s, p) => { const [x0, z0, x1, z1] = s.bbox; return Math.hypot(Math.max(x0 - p.x, 0, p.x - x1), Math.max(z0 - p.z, 0, p.z - z1)); };
  const tick = async () => {
    const p = camera.getWorldPosition(new THREE.Vector3());
    const want = segs.filter(s => dist(s, p) < D).sort((a, b) => dist(a, p) - dist(b, p));
    let changed = false;
    for (const s of segs) if (s.l0 && !want.includes(s) && dist(s, p) > D * 1.5) { s.l0.w.concat(s.l0.r).forEach(g => g.dispose()); s.l0 = null; changed = true; }
    for (const s of want) if (!s.l0 && !s.busy) { s.busy = true;
      try { s.l0 = parts(await load(s.file), false); changed = true; } catch (e) { console.warn('streets lod0', s.id, e); } finally { s.busy = false; } }
    if (changed) rebuild();
  };
  (async () => {
    while ((window.__frames || 0) < 1) await new Promise(r => setTimeout(r, 100));   // stream after the first frame
    try {
      await Promise.all(segs.map(async s => { try { s.l1 = parts(await load(s.lod1), true); } catch (e) { console.warn('streets lod1', s.id, e); } }));
      rebuild(); await tick();
    } finally { window.__streetsBusy--; }
    setInterval(() => { tick().catch(e => console.warn('streets tick', e)); }, 1000);
  })();
  return root;
}
