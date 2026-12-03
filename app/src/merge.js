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
    let v = o; while (v) { if (!v.visible) return; v = v.parent; }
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
