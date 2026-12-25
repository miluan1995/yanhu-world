// Reusable static mesh batching helpers for landmarks and V10 community LODs.
// Preserves world transforms, promotes quantized Uint16/Int8 attributes via cloneBakedGeometry,
// and records per-building vertex ranges so terrain re-grounding stays O(V) in place.
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { cloneBakedGeometry } from './geometry_utils.js';

function harmonizeGeometries(geos, THREE) {
  if (!geos.length) return [];
  // Keep only attributes present on every geometry in the bucket
  const common = new Set(Object.keys(geos[0].attributes));
  for (let i = 1; i < geos.length; i++) {
    for (const k of [...common]) {
      if (!geos[i].attributes[k]) common.delete(k);
    }
  }
  const hasAnyIdx = geos.some((g) => !!g.index);
  const allIdx = geos.every((g) => !!g.index);
  const needNonIdx = hasAnyIdx && !allIdx;

  return geos.map((src) => {
    let g = needNonIdx && src.index ? src.toNonIndexed() : src;
    if (g !== src) src.dispose();
    // Drop non-common attributes & ensure consistent Float32/BufferAttribute layout
    for (const k of Object.keys(g.attributes)) {
      if (!common.has(k)) { g.deleteAttribute(k); continue; }
      const at = g.attributes[k];
      if (at && (!(at.array instanceof Float32Array) || at.isInterleavedBufferAttribute || at.normalized)) {
        const isz = at.itemSize || 2;
        const arr = new Float32Array(at.count * isz);
        for (let j = 0; j < at.count; j++) {
          const b = j * isz;
          arr[b] = at.getX(j);
          if (isz > 1) arr[b + 1] = at.getY(j);
          if (isz > 2) arr[b + 2] = at.getZ(j);
          if (isz > 3) arr[b + 3] = at.getW(j);
        }
        g.setAttribute(k, new THREE.BufferAttribute(arr, isz, false));
      }
    }
    if (!common.has('normal') && g.attributes.position) {
      g.computeVertexNormals();
    }
    // Check itemSize consistency (e.g., color 3 vs 4) — drop mismatched optional attrs
    if (g.attributes.color && g.attributes.color.itemSize !== 3 && g.attributes.color.itemSize !== 4) {
      g.deleteAttribute('color');
    }
    return g;
  });
}

function finalizeBucket(geos, THREE) {
  if (!geos.length) return null;
  let work = harmonizeGeometries(geos, THREE);
  // Ensure matching attribute key sets and itemSizes after any optional drops
  const keys = Object.keys(work[0].attributes);
  for (const k of keys) {
    const sz = work[0].attributes[k].itemSize;
    if (work.some((g) => !g.attributes[k] || g.attributes[k].itemSize !== sz)) {
      for (const g of work) g.deleteAttribute(k);
    }
  }
  // Convert all to non-indexed if index array types mismatch or merge fails
  let merged = null;
  try {
    merged = mergeGeometries(work, false);
  } catch {
    merged = null;
  }
  if (!merged) {
    const ni = work.map((g) => {
      if (!g.index) return g;
      const n = g.toNonIndexed();
      g.dispose();
      return n;
    });
    work = ni;
    merged = mergeGeometries(work, false);
  }
  for (const g of work) g.dispose();
  if (merged) {
    merged.computeBoundingBox();
    merged.computeBoundingSphere();
  }
  return merged;
}

/**
 * Merge static leaf meshes inside `root` by shared single material, preserving transforms
 * relative to `root`. Leaves InstancedMesh, SkinnedMesh, multi-material meshes, and
 * meshes matched by `keepNames` untouched.
 */
export function mergeGroupByMaterial(root, { THREE, keepNames = null } = {}) {
  if (!root || !THREE) return { beforeMeshes: 0, afterMeshes: 0, mergedGroups: 0 };
  root.updateMatrixWorld(true);
  const invRoot = new THREE.Matrix4().copy(root.matrixWorld).invert();
  const relMat = new THREE.Matrix4();

  const buckets = new Map();
  const allStatic = [];
  root.traverse((o) => {
    if (!o.isMesh || o.isInstancedMesh || o.isSkinnedMesh) return;
    if (Array.isArray(o.material) || !o.material || !o.geometry?.attributes?.position) return;
    if (keepNames && keepNames.test(o.name || '')) return;
    allStatic.push(o);
    const key = o.material;
    let list = buckets.get(key);
    if (!list) {
      list = [];
      buckets.set(key, list);
    }
    list.push(o);
  });

  let mergedGroups = 0;
  let afterMeshes = 0;
  const toRemove = new Set();
  const added = [];

  for (const [mat, meshes] of buckets.entries()) {
    if (meshes.length < 2) {
      afterMeshes += meshes.length;
      continue;
    }
    const clones = [];
    let castShadow = false;
    let receiveShadow = false;
    for (const m of meshes) {
      relMat.multiplyMatrices(invRoot, m.matrixWorld);
      clones.push(cloneBakedGeometry(m.geometry, relMat, { BufferAttributeCtor: THREE.BufferAttribute }));
      if (m.castShadow) castShadow = true;
      if (m.receiveShadow) receiveShadow = true;
    }
    const mergedGeo = finalizeBucket(clones, THREE);
    if (!mergedGeo) {
      afterMeshes += meshes.length;
      continue;
    }
    const nm = `batched_${mat.name || mergedGroups}`;
    const out = new THREE.Mesh(mergedGeo, mat);
    out.name = nm;
    out.castShadow = castShadow;
    out.receiveShadow = receiveShadow;
    added.push(out);
    for (const m of meshes) toRemove.add(m);
    mergedGroups++;
    afterMeshes++;
  }

  for (const m of toRemove) {
    if (m.parent) m.parent.remove(m);
    m.geometry?.dispose?.();
  }
  for (const out of added) root.add(out);

  return { beforeMeshes: allStatic.length, afterMeshes, mergedGroups };
}

/**
 * Merge all `Bldg_XXX` single-material meshes of a V10 community LOD group into one
 * BufferGeometry mesh (or 2x2 spatial quadrant meshes when `groups.length > splitThreshold`)
 * while preserving per-building vertex ranges for O(V) height sync.
 */
export function mergeCommunityLod(lodGroup, bldgInfos, { THREE, castShadow = true, receiveShadow = true, splitThreshold = 20 } = {}) {
  if (!lodGroup || !THREE) return null;
  lodGroup.updateMatrixWorld(true);
  const bmap = new Map();
  for (const b of bldgInfos || []) bmap.set(b.name, b);

  const groups = [];
  let mat = null;
  for (const ch of lodGroup.children) {
    const leafMeshes = [];
    if (ch.isMesh) {
      leafMeshes.push(ch);
    } else {
      ch.traverse((o) => {
        if (o.isMesh) leafMeshes.push(o);
      });
    }
    if (!leafMeshes.length) continue;
    for (const m of leafMeshes) {
      if (Array.isArray(m.material) || !m.geometry?.attributes?.position) return null;
      if (!mat) mat = m.material;
      if (m.material !== mat) return null; // mixed materials: skip safely
    }
    const baseName = (ch.name || '').replace(/\.\d+$/, '');
    const info = bmap.get(ch.name) || bmap.get(baseName) || null;
    groups.push({
      node: ch,
      leafMeshes,
      baseName,
      dx: info ? info.dx : (ch.position.x || 0),
      dz: info ? info.dz : (ch.position.z || 0),
    });
  }
  if (groups.length < 2 || !mat) return null;

  const invRoot = new THREE.Matrix4().copy(lodGroup.matrixWorld).invert();
  const relMat = new THREE.Matrix4();

  const buildMergedChunk = (chunkGroups, chunkName) => {
    const prepared = [];
    const ranges = [];
    let cursor = 0;

    for (const { node: ch, leafMeshes, baseName, dx, dz } of chunkGroups) {
      const startV = cursor;
      for (const m of leafMeshes) {
        relMat.multiplyMatrices(invRoot, m.matrixWorld);
        let g = cloneBakedGeometry(m.geometry, relMat, { BufferAttributeCtor: THREE.BufferAttribute });
        // Convert to non-indexed when merging mixed topologies so ranges always stay exact
        if (g.index) {
          const ni = g.toNonIndexed();
          g.dispose();
          g = ni;
        }
        cursor += g.attributes.position.count;
        prepared.push(g);
      }
      ranges.push({
        name: baseName,
        dx,
        dz,
        startV,
        endV: cursor,
        curY: ch.position.y || 0,
      });
    }

    const mergedGeo = finalizeBucket(prepared, THREE);
    if (!mergedGeo) return null;

    const merged = new THREE.Mesh(mergedGeo, mat);
    merged.name = chunkName;
    merged.castShadow = castShadow;
    merged.receiveShadow = receiveShadow;
    merged.userData.v10Ranges = ranges;
    return merged;
  };

  let created = [];
  if (!splitThreshold || splitThreshold <= 0 || groups.length <= splitThreshold) {
    const single = buildMergedChunk(groups, `${lodGroup.name || 'v10_lod'}_batched`);
    if (!single) return null;
    created = [single];
  } else {
    let mx = 0, mz = 0;
    for (let i = 0; i < groups.length; i++) { mx += groups[i].dx; mz += groups[i].dz; }
    mx /= groups.length;
    mz /= groups.length;
    const rawBuckets = [[], [], [], []];
    for (let i = 0; i < groups.length; i++) {
      const g = groups[i];
      const bi = (g.dx >= mx ? 1 : 0) + (g.dz >= mz ? 2 : 0);
      rawBuckets[bi].push(g);
    }
    const buckets = rawBuckets.filter((b) => b.length > 0);
    // Merge any singleton bucket into another non-empty bucket so every chunk has >= 2 buildings
    for (let i = buckets.length - 1; i >= 0; i--) {
      if (buckets[i].length < 2 && buckets.length > 1) {
        const orphan = buckets.splice(i, 1)[0];
        let targetIdx = 0;
        for (let j = 1; j < buckets.length; j++) {
          if (buckets[j].length < buckets[targetIdx].length) targetIdx = j;
        }
        buckets[targetIdx].push(...orphan);
      }
    }
    for (let bi = 0; bi < buckets.length; bi++) {
      const nm = buckets.length === 1
        ? `${lodGroup.name || 'v10_lod'}_batched`
        : `${lodGroup.name || 'v10_lod'}_batched_q${bi}`;
      const chunk = buildMergedChunk(buckets[bi], nm);
      if (!chunk) {
        for (const prev of created) prev.geometry?.dispose?.();
        return null;
      }
      created.push(chunk);
    }
    if (created.length > 1) created[0].userData.v10Quadrants = created;
  }

  for (const { node: ch, leafMeshes } of groups) {
    lodGroup.remove(ch);
    for (const m of leafMeshes) m.geometry?.dispose?.();
  }
  for (const mesh of created) lodGroup.add(mesh);
  return created[0];
}

/**
 * Shift vertex Y positions in place for buildings inside a batched V10 LOD mesh
 * whose sampled terrain elevation changed by more than 0.02 m.
 */
export function syncMergedLodHeights(mesh, comm, sampleFn) {
  const ranges = mesh?.userData?.v10Ranges;
  const posAttr = mesh?.geometry?.attributes?.position;
  if (!ranges?.length || !posAttr || typeof sampleFn !== 'function') return 0;

  const arr = posAttr.array;
  let moved = 0;
  for (let i = 0; i < ranges.length; i++) {
    const r = ranges[i];
    const gy = sampleFn(comm.cx + r.dx, comm.cz + r.dz);
    if (!Number.isFinite(gy)) continue;
    const dy = gy - r.curY;
    if (Math.abs(dy) <= 0.02) continue;
    for (let v = r.startV; v < r.endV; v++) {
      arr[v * 3 + 1] += dy;
    }
    r.curY = gy;
    moved++;
  }
  if (moved > 0) {
    posAttr.needsUpdate = true;
    mesh.geometry.computeBoundingBox();
    mesh.geometry.computeBoundingSphere();
  }
  return moved;
}
