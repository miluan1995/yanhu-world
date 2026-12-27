// city-4 perf · static merge of the hand-built north world (钟楼 / 盬街 area) for the salt-lake build (?sl=1).
// At street level the default spawn drew 909 calls/frame (main+GTAO 384, 2 CSM cascades 362, mirror 144): the 钟楼 GLB
// parts, landmark pieces, roads, clutter and decals are hundreds of small meshes, each its own draw in every pass.
// Every static, non-instanced mesh outside the salt-lake / city roots whose bounding sphere is < MAXR m is baked to
// world space and merged with the others that share its material (+ shadow flags, render order, attribute set) inside
// CELL × CELL m cells. Shaders here read world position (modelMatrix · transformed), so baking to world keeps their look.
// Quantized / interleaved GLB attributes are expanded to float32. ?nmerge=0 off, ?nmerge=<cell m> (default 160).
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export function mergeStatic(scene, { skipRoots = [], cell = 160, maxR = 120 } = {}) {
  const skip = new Set(); for (const r of skipRoots) if (r) r.traverse(o => skip.add(o));
  scene.updateMatrixWorld(true);
  const groups = new Map(), sp = new THREE.Sphere(); let nIn = 0;
  const OBR = THREE.Object3D.prototype.onBeforeRender;
  scene.traverse(o => {
    if (!o.isMesh || skip.has(o) || o.isInstancedMesh || o.isSkinnedMesh || o.morphTargetInfluences) return;
    if (o.onBeforeRender !== OBR || o.frustumCulled === false || o.userData.noMerge) return;
    let v = o; while (v) { if (!v.visible || v.isLOD) return; v = v.parent; }
    const m = o.material; if (!m || Array.isArray(m) || m.isShaderMaterial || o.geometry.groups.length > 1) return;
    const g = o.geometry; if (!g.attributes.position || g.morphAttributes.position) return;
    if (!g.boundingSphere) g.computeBoundingSphere(); sp.copy(g.boundingSphere).applyMatrix4(o.matrixWorld); if (!(sp.radius < maxR)) return;
    const attrs = Object.keys(g.attributes).sort().join(',');
    const key = [m.uuid, attrs, !!g.index, o.castShadow ? 1 : 0, o.receiveShadow ? 1 : 0, o.renderOrder, Math.floor(sp.center.x / cell), Math.floor(sp.center.z / cell)].join('|');
    (groups.get(key) || groups.set(key, []).get(key)).push(o); nIn++;
  });
  const merged = [], removed = new Set(); let nOut = 0;
  const holder = new THREE.Group(); holder.name = 'nmerge'; scene.add(holder);
  for (const list of groups.values()) {
    if (list.length < 2) continue;
    const geos = [];
    for (const o of list) {
      const s = o.geometry, d = new THREE.BufferGeometry();
      for (const [k, at] of Object.entries(s.attributes)) {   // de-quantize / de-interleave → float32
        const n = at.count, isz = at.itemSize, arr = new Float32Array(n * isz);
        for (let i = 0; i < n; i++) { arr[i * isz] = at.getX(i); if (isz > 1) arr[i * isz + 1] = at.getY(i); if (isz > 2) arr[i * isz + 2] = at.getZ(i); if (isz > 3) arr[i * isz + 3] = at.getW(i); }
        d.setAttribute(k, new THREE.BufferAttribute(arr, isz));
      }
      if (s.index) { const idx = new Uint32Array(s.index.count); for (let i = 0; i < idx.length; i++) idx[i] = s.index.getX(i);
        if (o.matrixWorld.determinant() < 0) for (let i = 0; i < idx.length; i += 3) { const t = idx[i + 1]; idx[i + 1] = idx[i + 2]; idx[i + 2] = t; }
        d.setIndex(new THREE.BufferAttribute(idx, 1)); }
      d.applyMatrix4(o.matrixWorld); geos.push(d);
    }
    let mg = null; try { mg = mergeGeometries(geos); } catch (e) { mg = null; }
    geos.forEach(g => g.dispose()); if (!mg) continue;
    if (mg.index && mg.attributes.position.count < 65536) mg.setIndex(new THREE.BufferAttribute(Uint16Array.from(mg.index.array), 1));
    mg.computeBoundingSphere(); mg.computeBoundingBox();
    const a = list[0], mm = new THREE.Mesh(mg, a.material);
    mm.castShadow = a.castShadow; mm.receiveShadow = a.receiveShadow; mm.renderOrder = a.renderOrder; mm.name = 'nmerge';
    holder.add(mm); merged.push(mm);
    for (const o of list) { o.parent && o.parent.remove(o); removed.add(o); }
    nOut++;
  }
  holder.updateMatrixWorld(true);
  console.log('nmerge: candidates', nIn, 'merged', removed.size, '→', nOut, 'meshes');
  return { merged, removed, holder };
}

// city-4 diagnostics: meshes drawn per top-level root (name of the scene child, else its type) for a camera frustum —
// window.__yhDiag() in the shots (tools/shots/shots.mjs) to see where the draws come from.
export function diag(scene, camera) {
  const fr = new THREE.Frustum(), M = new THREE.Matrix4(), sp = new THREE.Sphere(), out = {}, cast = {};
  camera.updateMatrixWorld(); M.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse); fr.setFromProjectionMatrix(M);
  for (const top of scene.children) {
    const k = top.name || (top.isMesh ? (top.material?.name || top.type) : top.type);
    top.traverse(o => { if (!o.isMesh && !o.isPoints && !o.isLine) return; let v = o; while (v) { if (!v.visible) return; v = v.parent; }
      cast[k] = (cast[k] || 0) + (o.castShadow ? 1 : 0);
      if (o.frustumCulled !== false) { const g = o.geometry; if (o.isInstancedMesh) { if (!o.boundingSphere) o.computeBoundingSphere(); sp.copy(o.boundingSphere).applyMatrix4(o.matrixWorld); }
        else { if (!g.boundingSphere) g.computeBoundingSphere(); sp.copy(g.boundingSphere).applyMatrix4(o.matrixWorld); }
        if (!fr.intersectsSphere(sp)) return; }
      out[k] = (out[k] || 0) + 1; });
  }
  return { inView: out, casters: cast };
}

// city-4 perf · distance rules (all off with ?perfd=0):
//  · strip detail (?sldet=, m, default 1500): the salt-lake strip's small parts (causeway kit, lamps, trees, cars, people, arch,
//    temple, platform, pond walls …) are hidden while the camera is farther than this from their bounding sphere — from the
//    north world (spawn ≈ 2 km away) they were 85 of the ~190 meshes in view and again in the mirror. Terrain / far / face /
//    water / dykes / villages / turbines / clouds stay. Only while the camera is outside the strip's terrain rect (+300 m).
//  · small shadow casters (?shd=, m, default 160; ?shr= radius, default 25 m): non-instanced casters smaller than ?shr stop casting beyond ?shd
//    (CSM far cascade reaches 420 m; their shadows are a few texels there).
const KEEP = /^sl-(terrain|far|face|far-mirror|villages|villages-shadow|wind|cumulus|water|dyke|tao|chip)$/;
export function distanceRules(scene, camera) {
  const Q = new URLSearchParams(location.search); if (Q.get('perfd') === '0') return null;
  const SLD = +(Q.get('sldet') ?? 1500), SHD = +(Q.get('shd') ?? 160), SHR = +(Q.get('shr') ?? 25);
  const sl = scene.getObjectByName('saltlake'), det = [], cast = [], box = new THREE.Box3();
  scene.updateMatrixWorld(true);
  if (sl && SLD > 0) for (const o of sl.children) {
    if (KEEP.test(o.name || '') || !o.visible || o.isLight) continue;
    let sp = new THREE.Sphere();
    if (o.isInstancedMesh) { o.computeBoundingSphere(); sp.copy(o.boundingSphere).applyMatrix4(o.matrixWorld); }
    else { box.setFromObject(o); if (box.isEmpty()) continue; box.getBoundingSphere(sp); }
    if (sp.radius > 1500) continue; det.push({ o, sp, far: false });
  }
  if (SHD > 0) { const sp = new THREE.Sphere(); scene.traverse(o => { if (!o.isMesh || o.isInstancedMesh || !o.castShadow) return;
    if (!o.geometry.boundingSphere) o.geometry.computeBoundingSphere(); sp.copy(o.geometry.boundingSphere).applyMatrix4(o.matrixWorld);
    if (sp.radius < SHR) cast.push({ o, sp: sp.clone(), off: false }); }); }
  // only while the camera is outside the strip (its own terrain rect + 300 m): every review shot on the strip keeps all detail
  const st = sl && sl.getObjectByName('sl-terrain'), R = st ? new THREE.Box3().setFromObject(st).expandByVector(new THREE.Vector3(300, 1e5, 300)) : null;
  // far mirror (?mirfar=0 off): while the camera is outside the strip the planar mirror renders only layer 6 — sky, clouds,
  // the far / face backdrop (mountains) and the strip terrain, plus every light — instead of everything on layer 0 (spawn:
  // 109–145 mirror draws for a lake sliver 2 km away behind the buildings)
  let nFar = 0;
  if (sl && Q.get('mirfar') !== '0') {
    scene.traverse(o => { if (o.isLight || o.isSky || o.material?.name === 'SkyShader') { o.layers.enable(6); if (o.target) o.target.layers.enable(6); nFar++; } });
    for (const o of sl.children) { let big = false;
      if (/^sl-(far|face|far-mirror|terrain|cumulus)$/.test(o.name || '')) big = true;
      else if (!o.isLight) { const b = new THREE.Box3().setFromObject(o); if (!b.isEmpty() && b.getBoundingSphere(new THREE.Sphere()).radius > 3000) big = true; }
      if (big) { o.traverse(m => m.layers.enable(6)); nFar++; } }
    scene.traverse(o => { if (o.name === 'sl-cumulus') o.traverse(m => m.layers.enable(6)); });
  }
  const cp = new THREE.Vector3(); let k = 0;
  let lastAerialHide = false;
  const aerialHidden = [];
  const AERIAL_PROP_RE = /^city-m3-(cobra|bollard|rail-rail)$/;
  console.log('distance rules: strip detail', det.length, 'small casters', cast.length, 'far-mirror objects', nFar);
  return { det, cast, update() { cp.setFromMatrixPosition(camera.matrixWorld);
    const outside = R ? !R.containsPoint(cp) : true; window.__slOutside = nFar > 0 && outside;
    for (const e of det) { const far = outside && cp.distanceTo(e.sp.center) - e.sp.radius > SLD;
      if (far) e.o.visible = false; else if (e.far) e.o.visible = true; e.far = far; }
    const aerialHide = cp.y > 105;
    if (aerialHide && (!lastAerialHide || (k % 60) === 0)) {
      for (const o of scene.children) {
        if (o.visible && AERIAL_PROP_RE.test(o.name || '')) {
          o.visible = false;
          aerialHidden.push(o);
        }
      }
    } else if (!aerialHide && lastAerialHide) {
      while (aerialHidden.length) {
        const o = aerialHidden.pop();
        o.visible = true;
      }
    }
    lastAerialHide = aerialHide;
    if ((k++ & 7) === 0) for (const e of cast) { const off = cp.distanceTo(e.sp.center) - e.sp.radius > SHD; if (off !== e.off) { e.o.castShadow = !off; e.off = off; } } } };
}

// GTAO normal/depth prepass distance (?aodist=, m, default 400): meshes whose bounding sphere lies entirely beyond it are left out
// of the AO prepass (no AO there — at 400 m the 1.2 m AO radius is sub-pixel); they still draw in the main pass.
// ci-gate-1: was ?aod=, which is also the aerosol optical depth (weather.js; ?wx=haze sets aod=0.7) → every haze shot dropped
// everything beyond 0.7 m from the AO prepass (GTAO effectively off). Legacy: an ?aod= ≥ 10 (never a physical AOD) with no
// ?aodist= is still read as the AO distance, so old perf URLs like &aod=200 keep their meaning; weather.js ignores it then.
export function aoDistParam(Q = new URLSearchParams(location.search)) {
  const d = Q.get('aodist'); if (d !== null) return +d;
  const a = Q.get('aod'); return a !== null && +a >= 10 ? +a : 400;
}
export function gtaoDistance(ao, camera) {
  const Q = new URLSearchParams(location.search);
  const D = aoDistParam(Q); if (!ao || !(D > 0) || Q.get('perfd') === '0') return;
  const useCache = Q.get('aocache') !== '0';
  const gtaoFix = Q.get('gtaofix') !== '0';
  const effD = (gtaoFix && Q.get('aodist') === null && Q.get('aod') === null) ? Math.min(D, 200) : D;
  const prev = ao._overrideVisibility.bind(ao), sp = new THREE.Sphere(), cp = new THREE.Vector3();
  let cacheTick = 0, lastChildCount = -1, aoGeoMeshes = [], cullMeshes = [];
  const rebuildLists = (sc) => {
    aoGeoMeshes = []; cullMeshes = [];
    sc.traverse(o => {
      if (!o.isMesh) return;
      if (o.userData.aoGeo) aoGeoMeshes.push(o);
      cullMeshes.push(o);
    });
    lastChildCount = sc.children.length;
    cacheTick = 0;
  };
  const isAncestorVisible = (o) => { let p = o.parent; while (p) { if (!p.visible) return false; p = p.parent; } return true; };
  ao._overrideVisibility = function () { prev(); cp.setFromMatrixPosition(camera.matrixWorld); const cache = this._visibilityCache;
    const keepFar = !gtaoFix || (typeof window !== 'undefined' && !!window.__yhAgradeOn);
    // look-3: far land (userData.aoKeep: 中条山 face / far backdrop / 30 m ridge) stays in the prepass — AtmoGrade reads this depth to
    // exempt far land from the noon grade, and without it every face tile beyond D was graded grey (causeway_noon colour blocks)
    // look-4: that kept far land cost +2.5 M prepass tris on PC (look-3 17.3 → 19.8 M) → a mesh with userData.aoGeo (the face tiles'
    // half-resolution copy, saltlake.js) draws that coarser copy in the prepass only; the grade's far-land test needs depth, not detail
    const sw = this._aoGeoSwap = [];
    if (!useCache) {
      this.scene.traverse(o => { if (o.visible && o.isMesh && o.userData.aoGeo && (keepFar || !o.userData.aoKeep)) { sw.push([o, o.geometry]); o.geometry = o.userData.aoGeo; } });
      this.scene.traverse(o => { if (!o.visible || !(o.isMesh) || (keepFar && o.userData.aoKeep)) return; const g = o.geometry;
        if (o.isInstancedMesh) { if (!o.boundingSphere) o.computeBoundingSphere(); sp.copy(o.boundingSphere); } else { if (!g.boundingSphere) g.computeBoundingSphere(); sp.copy(g.boundingSphere); }
        sp.applyMatrix4(o.matrixWorld); if (cp.distanceTo(sp.center) - sp.radius > effD) { o.visible = false; cache.push(o); } });
      return;
    }
    if (this.scene.children.length !== lastChildCount || (cacheTick++ % 30) === 0) rebuildLists(this.scene);
    for (let i = 0; i < aoGeoMeshes.length; i++) {
      const o = aoGeoMeshes[i];
      if (!o.parent || !o.visible || !o.userData.aoGeo || (!keepFar && o.userData.aoKeep) || !isAncestorVisible(o)) continue;
      sw.push([o, o.geometry]); o.geometry = o.userData.aoGeo;
    }
    for (let i = 0; i < cullMeshes.length; i++) {
      const o = cullMeshes[i];
      if (!o.parent || !o.visible || (keepFar && o.userData.aoKeep) || !isAncestorVisible(o)) continue;
      const g = o.geometry;
      if (o.isInstancedMesh) { if (!o.boundingSphere) o.computeBoundingSphere(); sp.copy(o.boundingSphere); }
      else { if (!g.boundingSphere) g.computeBoundingSphere(); sp.copy(g.boundingSphere); }
      sp.applyMatrix4(o.matrixWorld);
      if (cp.distanceTo(sp.center) - sp.radius > effD) { o.visible = false; cache.push(o); }
    }
  };
  const rest = ao._restoreVisibility.bind(ao);
  ao._restoreVisibility = function () { rest(); for (const [o, g] of this._aoGeoSwap || []) o.geometry = g; this._aoGeoSwap = null; };
}

// city-5 perf · shadow proxies (?shp=0 off, ?shp=<cell m>, default 200): at the spawn the 2 CSM cascades drew 275 calls —
// every static caster (钟楼 GLB parts, landmark pieces, merged chunks, strip kit) once per cascade. Each static, opaque,
// non-instanced caster outside the city tiles / player is copied (positions + index only, world space) into ONE depth-only
// proxy per CELL × CELL m cell and shadow side; the proxy lives on layer 7, which only the shadow cameras see (r187
// WebGLShadowMap uses shadow.camera.layers when it has a layer other than 0), and the original stops casting. Same
// triangles → same shadows; main / GTAO / mirror passes untouched. Safety: every 60 frames the originals' world matrices
// are compared with the baked ones; a cell whose part moved is dropped and its parts cast again.
const SHL = 7;
export function shadowProxies(scene, camera, { skipRoots = [], cell = 200 } = {}) {
  const skip = new Set(); for (const r of skipRoots) if (r) r.traverse(o => skip.add(o));
  scene.updateMatrixWorld(true);
  const OBR = THREE.Object3D.prototype.onBeforeRender, sp = new THREE.Sphere(), cells = new Map(); let nIn = 0;
  const SIDE = { 0: 1, 1: 0, 2: 2 };
  scene.traverse(o => {
    if (!o.isMesh || skip.has(o) || !o.castShadow || o.isInstancedMesh || o.isSkinnedMesh || o.morphTargetInfluences) return;
    if (o.onBeforeRender !== OBR || o.frustumCulled === false || o.customDepthMaterial || o.customDistanceMaterial) return;
    let v = o; while (v) { if (!v.visible || v.isLOD) return; v = v.parent; }
    const m = o.material; if (!m || Array.isArray(m) || m.transparent || m.alphaTest > 0 || m.alphaMap || m.displacementMap || m.alphaToCoverage || (m.clippingPlanes && m.clippingPlanes.length)) return;
    const g = o.geometry; if (!g.attributes.position || g.morphAttributes.position || !(g.attributes.position.count > 0)) return;
    if (!g.boundingSphere) g.computeBoundingSphere(); sp.copy(g.boundingSphere).applyMatrix4(o.matrixWorld); if (!(sp.radius < 2000)) return;
    const side = m.shadowSide ?? SIDE[m.side] ?? 1, key = side + '|' + Math.floor(sp.center.x / cell) + ',' + Math.floor(sp.center.z / cell);
    (cells.get(key) || cells.set(key, { side, parts: [] }).get(key)).parts.push(o); nIn++;
  });
  const holder = new THREE.Group(); holder.name = 'shproxy'; scene.add(holder);
  const live = [], mats = {};
  for (const c of cells.values()) {
    let nv = 0, ni = 0; for (const o of c.parts) { const g = o.geometry; nv += g.attributes.position.count; ni += g.index ? g.index.count : g.attributes.position.count; }
    const P = new Float32Array(nv * 3), I = nv < 65536 ? new Uint16Array(ni) : new Uint32Array(ni), v = new THREE.Vector3(); let pv = 0, pi = 0;
    for (const o of c.parts) { const g = o.geometry, at = g.attributes.position, n = at.count, flip = o.matrixWorld.determinant() < 0;
      for (let i = 0; i < n; i++) { v.fromBufferAttribute(at, i).applyMatrix4(o.matrixWorld); P[(pv + i) * 3] = v.x; P[(pv + i) * 3 + 1] = v.y; P[(pv + i) * 3 + 2] = v.z; }
      const idx = g.index, cnt = idx ? idx.count : n;
      for (let t = 0; t < cnt; t += 3) { const a = idx ? idx.getX(t) : t, b = idx ? idx.getX(t + 1) : t + 1, d = idx ? idx.getX(t + 2) : t + 2;
        I[pi++] = pv + a; I[pi++] = pv + (flip ? d : b); I[pi++] = pv + (flip ? b : d); }
      pv += n; }
    const pg = new THREE.BufferGeometry(); pg.setAttribute('position', new THREE.BufferAttribute(P, 3)); pg.setIndex(new THREE.BufferAttribute(I, 1)); pg.computeBoundingSphere();
    const mat = mats[c.side] || (mats[c.side] = new THREE.MeshBasicMaterial({ colorWrite: false, side: c.side === 1 ? THREE.BackSide : c.side === 2 ? THREE.DoubleSide : THREE.FrontSide }));
    mat.shadowSide = c.side;   // explicit: the proxy's depth pass culls exactly like the originals' did
    const pm = new THREE.Mesh(pg, mat); pm.name = 'shproxy'; pm.castShadow = true; pm.receiveShadow = false; pm.layers.set(SHL); pm.matrixAutoUpdate = false; holder.add(pm);
    for (const o of c.parts) o.castShadow = false;
    live.push({ pm, parts: c.parts, mw: c.parts.map(o => o.matrixWorld.clone()) });
  }
  holder.updateMatrixWorld(true);
  const lights = []; scene.traverse(o => { if (o.isLight && o.shadow) lights.push(o); });
  console.log('shadow proxies: casters', nIn, '→', live.length, 'proxies, lights', lights.length);
  window.__shProxy = { casters: nIn, proxies: live.length, dropped: 0 };
  const shpCullOn = new URLSearchParams(location.search).get('shpcull') !== '0';
  const cp = new THREE.Vector3();
  const SHP_MAX_D = 550; // CSM maxFar is 420 m; proxies beyond 550 m cannot cast visible pixels
  let k = 0;
  return { update() {
    const mask = camera.layers.mask | (1 << SHL);
    for (const l of lights) l.shadow.camera.layers.mask = mask;
    if (shpCullOn && (k & 7) === 0) {
      cp.setFromMatrixPosition(camera.matrixWorld);
      for (let i = 0; i < live.length; i++) {
        const pm = live[i].pm, sp2 = pm.geometry.boundingSphere;
        if (!sp2) continue;
        pm.visible = cp.distanceTo(sp2.center) - sp2.radius <= SHP_MAX_D;
      }
    }
    if ((k++ % 60) !== 59) return;
    for (let i = live.length - 1; i >= 0; i--) { const e = live[i];
      if (e.parts.some((o, j) => !o.matrixWorld.equals(e.mw[j]))) { for (const o of e.parts) o.castShadow = true; holder.remove(e.pm); e.pm.geometry.dispose(); live.splice(i, 1); window.__shProxy.dropped++; } } } };
}
