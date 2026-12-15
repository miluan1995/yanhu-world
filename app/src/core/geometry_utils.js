// Shared geometry baking helpers for meshopt / KHR_mesh_quantization GLBs.
//
// GLTF meshes compressed with KHR_mesh_quantization + EXT_meshopt_compression
// frequently store `position` as Uint16Array/Int16Array and `normal`/`tangent`
// as Int8Array/Int16Array (often normalized or interleaved), with real-world
// scale baked into the node's `matrixWorld`.
//
// Calling `BufferGeometry.applyMatrix4(matrixWorld)` directly on integer-backed
// attributes writes transformed floats back into the integer TypedArray,
// causing negative coordinates to wrap around to 65535 (e.g. 445 km slabs) and
// fractional Y values to truncate to 0.
//
// Always promote non-Float32 / interleaved / normalized spatial attributes to
// plain Float32Array BufferAttributes BEFORE calling applyMatrix4 / translate.

const SPATIAL_ATTRS = ['position', 'normal', 'tangent'];

/**
 * Promote non-Float32Array, interleaved, or normalized spatial attributes
 * (`position`, `normal`, `tangent`) on `geo` to plain `Float32Array`
 * BufferAttributes in place.
 *
 * @param {import('three').BufferGeometry} geo
 * @param {typeof import('three').BufferAttribute} [BufferAttributeCtor]
 * @returns {import('three').BufferGeometry}
 */
export function promoteQuantizedAttributes(geo, BufferAttributeCtor) {
  if (!geo || typeof geo.getAttribute !== 'function') return geo;

  for (const name of SPATIAL_ATTRS) {
    const at = geo.getAttribute(name);
    if (!at) continue;

    const needsPromote =
      !(at.array instanceof Float32Array) ||
      Boolean(at.isInterleavedBufferAttribute) ||
      Boolean(at.normalized);

    if (!needsPromote) continue;

    const itemSize = at.itemSize || 3;
    const count = at.count || 0;
    const arr = new Float32Array(count * itemSize);

    for (let i = 0; i < count; i++) {
      const base = i * itemSize;
      arr[base] = at.getX(i);
      if (itemSize > 1) arr[base + 1] = at.getY(i);
      if (itemSize > 2) arr[base + 2] = at.getZ(i);
      if (itemSize > 3) arr[base + 3] = at.getW(i);
    }

    const Ctor =
      BufferAttributeCtor ||
      (!at.isInterleavedBufferAttribute && at.constructor ? at.constructor : null);
    if (!Ctor) {
      throw new Error(
        `promoteQuantizedAttributes: BufferAttributeCtor required for interleaved attribute "${name}"`
      );
    }

    geo.setAttribute(name, new Ctor(arr, itemSize, false));
  }

  return geo;
}

/**
 * Clone a source BufferGeometry, promote any quantized/interleaved spatial
 * attributes to Float32Array, apply `matrixWorld` and optional `yOffset`,
 * and recompute bounding box and bounding sphere.
 *
 * @param {import('three').BufferGeometry} srcGeo
 * @param {import('three').Matrix4} matrixWorld
 * @param {{ yOffset?: number, BufferAttributeCtor?: typeof import('three').BufferAttribute }} [opts]
 * @returns {import('three').BufferGeometry}
 */
export function cloneBakedGeometry(srcGeo, matrixWorld, opts = {}) {
  const { yOffset = 0, BufferAttributeCtor } = opts;
  const g = srcGeo.clone();
  promoteQuantizedAttributes(g, BufferAttributeCtor);
  if (matrixWorld) g.applyMatrix4(matrixWorld);
  if (yOffset) g.translate(0, yOffset, 0);
  g.computeBoundingBox();
  g.computeBoundingSphere();
  return g;
}
