// city-1/2 · 盐湖区城区底座 (v0.15: on by default with ?sl=1, ?city=0 off): GLO-30 terrain + 47 k open-data building
// footprints around the hand-built 钟楼 world down to the 盐池 north shore, streamed as 72 glTF tiles (meshopt; built in
// GitHub Actions by pipeline/city/build.sh, never committed) in three LODs. city-2: LOD0 walls/roofs carry the r12 facade
// styles (aFac) and r13 roofs (aRoof: grey-tile 硬山/悬山, parapets, shop canopies):
//   LOD2  all tiles, loaded up front (lod2_r*.glb, ~1.9 MB): 50 m terrain + tall/large buildings as boxes, merged → 1 draw
//   LOD1  < 3 km: 25 m terrain (128 px land cover) + simplified extrusions, 2 draws/tile
//   LOD0  < 1.5 km: 12.5 m terrain (512 px land cover) + walls (shared city facade material) + roofs, 3 draws/tile
// Built by pipeline/build_city.py. The north world (its own terrain + buildings) sits in a hole cut out of the tiles; the
// salt-lake far backdrop skips its chunks under the city (saltlake.js, same ?city=1). Failures never block the world.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';

export async function init(scene, ctx) {
  try { return await build(scene, ctx); } catch (e) { console.error('city init failed', e); window.__cityBusy = 0; return null; }
}

async function build(scene, { camera, base, mats }) {
  const Q = new URLSearchParams(location.search);
  const B = base + 'city/';
  const man = await (await fetch(B + 'manifest.json')).json();
  const root = new THREE.Group(); root.name = 'city'; scene.add(root);
  camera.far = Math.max(camera.far, 24000); camera.updateProjectionMatrix();
  const loader = new GLTFLoader(); loader.setMeshoptDecoder(MeshoptDecoder);
  const vcMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, metalness: 0 });
  const groundMats = new Map();
  const D0 = +(Q.get('citylod0') || 1500), D1 = +(Q.get('citylod1') || 3000);   // city-2: 1.5 / 3 km (was 4 km: first load 5.1–5.8 MB > 5 MB budget)
  window.__cityBusy = 0; window.__cityStats = { bytes: 0, loads: 0, lod: [0, 0, 0] };
  const fetchGLB = async (f) => { window.__cityBusy++;
    try { const buf = await (await fetch(B + f)).arrayBuffer(); window.__cityStats.bytes += buf.byteLength; window.__cityStats.loads++;
      return await new Promise((res, rej) => loader.parse(buf, B, res, rej)); } finally { window.__cityBusy--; } };
  // material swap: glTF material names come from the pipeline (city_ground / city_wall / city_roof / city_vc)
  const prep = (obj, lod) => {
    obj.traverse(o => { if (!o.isMesh) return;
      const name = o.material?.name, g = o.geometry;
      if (name === 'city_wall' || name === 'city_roof') {
        // city-2 vertex streams (build_city.py): uv1 = (v at the roof line, seed/997); walls uv2 = (style + 8·shop, metres per
        // facade v) → aAge (aging.js) + aFac (facades.js atlas); roofs uv2/uv3 = aRoof (kind, u, v) for roofs.js patchRoofMat
        const uv1 = g.attributes.uv1, uv2 = g.attributes.uv2, uv3 = g.attributes.uv3, n = g.attributes.position.count, ag = new Float32Array(n * 3);
        const wall = name === 'city_wall', af = wall ? new Float32Array(n * 2) : null, ar = wall ? null : new Float32Array(n * 3);
        for (let i = 0; i < n; i++) {
          const fs = uv2 ? uv2.getX(i) : 0, fl = wall && uv2 ? uv2.getY(i) : 3;
          ag[i * 3] = fl > 0.1 ? fl : 3; ag[i * 3 + 1] = uv1 ? uv1.getX(i) : 3; ag[i * 3 + 2] = uv1 ? Math.round(uv1.getY(i) * 997) : 0;
          if (wall) { const sh = fs >= 7.5 ? 1 : 0; af[i * 2] = Math.round(fs - 8 * sh); af[i * 2 + 1] = sh; }
          else { ar[i * 3] = uv2 ? Math.round(uv2.getX(i)) : 0; ar[i * 3 + 1] = uv2 ? uv2.getY(i) : 0; ar[i * 3 + 2] = uv3 ? uv3.getX(i) : 0; }
        }
        g.setAttribute('aAge', new THREE.BufferAttribute(ag, 3));
        if (wall) g.setAttribute('aFac', new THREE.BufferAttribute(af, 2)); else g.setAttribute('aRoof', new THREE.BufferAttribute(ar, 3));
        for (const k of ['uv1', 'uv2', 'uv3']) if (g.attributes[k]) g.deleteAttribute(k);
        o.material = name === 'city_wall' ? mats.wallMat : mats.roofMat;
        o.castShadow = lod === 0; o.receiveShadow = true;
      } else if (name === 'city_ground') {
        const m = o.material; m.roughness = 0.95; m.metalness = 0; m.vertexColors = false; if (m.map) { m.map.anisotropy = 8; m.map.colorSpace = THREE.SRGBColorSpace; }
        groundMats.set(m.uuid, m); o.receiveShadow = true; o.castShadow = false;
      } else { o.material.dispose?.(); o.material = vcMat; o.receiveShadow = lod < 2; o.castShadow = false; }
      o.name = 'city-l' + lod;
    });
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
  l2Mat.onBeforeCompile = (sh) => { sh.uniforms.uHide = { value: hideMask };
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float aTile; uniform float uHide[' + NTL + '];')
      .replace('#include <project_vertex>', '#include <project_vertex>\nif (uHide[int(aTile + 0.5)] > 0.5) gl_Position = vec4(0.0, 0.0, -2.0, 1.0);'); };
  const l2Mesh = new THREE.Mesh(g2, l2Mat); l2Mesh.name = 'city-l2'; l2Mesh.receiveShadow = false; l2Mesh.castShadow = false; root.add(l2Mesh);
  window.__yhRegister?.(l2Mesh);
  // LOD0/LOD1 live on layer 5 only: the main camera (and its shadow pass) sees them, the planar mirror (layer 0) reflects LOD2
  const LAYER = 5; camera.layers.enable(LAYER);
  // ---- streaming ----
  const MAXQ = 2; let inflight = 0;
  const dist = (t, p) => { const dx = Math.max(t.x0 - p.x, 0, p.x - (t.x0 + man.tile)), dz = Math.max(t.z0 - p.z, 0, p.z - (t.z0 + man.tile)); return Math.hypot(dx, dz, Math.max(0, p.y) * 0.5); };
  const show = (e) => { const lod = e.cur; hideMask[e.idx] = lod === 2 ? 0 : 1; e.obj.forEach((o, k) => { if (o) o.visible = k === lod; }); };
  const update = () => {
    const p = camera.position, order = [];
    for (const e of tiles.values()) { const d = dist(e.t, p); e.want = d < D0 ? 0 : d < D1 ? 1 : 2; order.push([d, e]); }
    order.sort((a, b) => a[0] - b[0]);
    for (const [, e] of order) {
      if (e.want === 2) { if (e.cur !== 2) { e.cur = 2; show(e); } continue; }
      if (e.obj[e.want]) { if (e.cur !== e.want) { e.cur = e.want; show(e); } continue; }
      // wanted LOD not resident: show the best resident finer/coarser level meanwhile, queue the load
      const alt = e.obj[e.want === 0 ? 1 : 0]; if (alt && e.cur !== (e.want === 0 ? 1 : 0)) { e.cur = e.want === 0 ? 1 : 0; show(e); }
      if (!e.loading && inflight < MAXQ) { e.loading = true; inflight++; const lod = e.want;
        fetchGLB(e.t.files[lod]).then(g => { const s = prep(g.scene, lod); s.traverse(o => o.layers.set(LAYER)); s.visible = false; root.add(s); e.obj[lod] = s; })
          .catch(err => console.warn('city tile', e.t.files[lod], err)).finally(() => { e.loading = false; inflight--; }); }
    }
    const st = window.__cityStats.lod = [0, 0, 0]; for (const e of tiles.values()) st[e.cur]++;
  };
  update(); setInterval(update, 300);
  console.log('city: tiles', tiles.size, 'buildings', man.tiles.reduce((s, t) => s + t.nb, 0));
  return { root, manifest: man };
}
