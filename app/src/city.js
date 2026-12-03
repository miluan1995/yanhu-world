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
  const D0 = +(Q.get('citylod0') || 900), D1 = +(Q.get('citylod1') || 3000), D1B = 1500;   // city-3: LOD0 0.9 km (was 1.5), LOD1 3 km (1.5 km behind the camera)
  const B0 = +(Q.get('citylod0mb') || 1.8) * 1e6;   // city-3: resident LOD0 byte budget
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
  const show = (e) => { const lod = e.cur; hideMask[e.idx] = lod === 2 ? 0 : 1; e.obj.forEach((o, k) => { if (o) o.visible = k === lod; }); };
  const drop = (e, lod) => { const o = e.obj[lod]; if (!o) return; root.remove(o);
    o.traverse(m => { if (m.isMesh) { m.geometry.dispose(); if (groundMats.has(m.material?.uuid)) { m.material.map?.dispose(); m.material.dispose(); groundMats.delete(m.material.uuid); } } });
    e.obj[lod] = null; };
  const update = () => {
    if ((window.__frames || 0) < 1) return;   // city-3: wait until the camera is placed
    const p = camera.position, order = [];
    camera.getWorldDirection(fwd); const fl = Math.hypot(fwd.x, fwd.z);
    const hf = Math.atan(Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * camera.aspect) + 0.25;
    const cosH = fl < 0.3 ? -2 : Math.cos(Math.min(hf, Math.PI)), fx = fwd.x / (fl || 1), fz = fwd.z / (fl || 1);
    for (const e of tiles.values()) { const d = dist(e.t, p), v = inView(e.t, p, fx, fz, cosH); e.d = d; order.push([v ? d : d + 600, e, v]); }
    order.sort((a, b) => a[0] - b[0]);
    let b0 = 0;
    for (const [, e, v] of order) { const d = e.d, by = e.t.bytes ? e.t.bytes[0] : 6e5;
      let want = d < D0 ? 0 : d < D1 ? 1 : 2;
      if (want === 0 && !v && d > 150) want = 1;
      if (want === 0 && b0 + by > B0 && b0 > 0) want = 1;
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
