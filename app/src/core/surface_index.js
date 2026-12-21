// core/surface_index.js — O(1) 2D spatial triangle grid for exact road/walk surface heights.
// Replaces per-frame brute-force Three.js Raycaster scans over 100k+ road triangles in surfaceGroundAtW.

export const DEFAULT_CELL = 16;

/**
 * Build a 2D XZ spatial bucket index for all non-vertical, non-degenerate triangles of a mesh.
 * Each triangle is stored flat in `tris` (9 floats: ax,ay,az, bx,by,bz, cx,cy,cz).
 */
export function buildSurfaceTriIndex(mesh, cell = DEFAULT_CELL) {
  const g = mesh?.geometry;
  const pos = g?.attributes?.position;
  if (!pos || pos.count < 3) return null;
  const idx = g.index;
  const cnt = idx ? idx.count : pos.count;
  const triCount = Math.floor(cnt / 3);
  if (!triCount) return null;

  mesh.updateMatrixWorld?.(false);
  const e = mesh.matrixWorld?.elements || [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
  const tris = [];
  const buckets = new Map();
  let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;

  for (let t = 0; t < triCount; t++) {
    const i0 = idx ? idx.getX(t * 3) : t * 3;
    const i1 = idx ? idx.getX(t * 3 + 1) : t * 3 + 1;
    const i2 = idx ? idx.getX(t * 3 + 2) : t * 3 + 2;
    const x0 = pos.getX(i0), y0 = pos.getY(i0), z0 = pos.getZ(i0);
    const x1 = pos.getX(i1), y1 = pos.getY(i1), z1 = pos.getZ(i1);
    const x2 = pos.getX(i2), y2 = pos.getY(i2), z2 = pos.getZ(i2);

    const ax = e[0] * x0 + e[4] * y0 + e[8] * z0 + e[12];
    const ay = e[1] * x0 + e[5] * y0 + e[9] * z0 + e[13];
    const az = e[2] * x0 + e[6] * y0 + e[10] * z0 + e[14];
    const bx = e[0] * x1 + e[4] * y1 + e[8] * z1 + e[12];
    const by = e[1] * x1 + e[5] * y1 + e[9] * z1 + e[13];
    const bz = e[2] * x1 + e[6] * y1 + e[10] * z1 + e[14];
    const cx = e[0] * x2 + e[4] * y2 + e[8] * z2 + e[12];
    const cy = e[1] * x2 + e[5] * y2 + e[9] * z2 + e[13];
    const cz = e[2] * x2 + e[6] * y2 + e[10] * z2 + e[14];

    // Skip vertical walls / degenerate slivers in XZ
    const det = (bz - cz) * (ax - cx) + (cx - bx) * (az - cz);
    if (Math.abs(det) < 1e-4) continue;

    const ti = tris.length;
    tris.push(ax, ay, az, bx, by, bz, cx, cy, cz, 1 / det);

    const tx0 = Math.min(ax, bx, cx), tx1 = Math.max(ax, bx, cx);
    const tz0 = Math.min(az, bz, cz), tz1 = Math.max(az, bz, cz);
    if (tx0 < minX) minX = tx0;
    if (tx1 > maxX) maxX = tx1;
    if (tz0 < minZ) minZ = tz0;
    if (tz1 > maxZ) maxZ = tz1;

    const gx0 = Math.floor(tx0 / cell), gx1 = Math.floor(tx1 / cell);
    const gz0 = Math.floor(tz0 / cell), gz1 = Math.floor(tz1 / cell);
    // Guard against huge outlier spans bloating bucket map
    if ((gx1 - gx0 + 1) * (gz1 - gz0 + 1) > 256) continue;
    for (let gx = gx0; gx <= gx1; gx++) {
      for (let gz = gz0; gz <= gz1; gz++) {
        const k = gx * 65536 + gz;
        let arr = buckets.get(k);
        if (!arr) { arr = []; buckets.set(k, arr); }
        arr.push(ti);
      }
    }
  }

  if (!tris.length) return null;
  return {
    mesh,
    cell,
    minX,
    maxX,
    minZ,
    maxZ,
    tris: Float64Array.from(tris),
    buckets,
    sample(x, z, minY = -80, maxY = 180) {
      if (x < this.minX || x > this.maxX || z < this.minZ || z > this.maxZ) return null;
      const gx = Math.floor(x / this.cell);
      const gz = Math.floor(z / this.cell);
      const arr = this.buckets.get(gx * 65536 + gz);
      if (!arr) return null;
      const T = this.tris;
      let best = null;
      for (let i = 0; i < arr.length; i++) {
        const o = arr[i];
        const ax = T[o], ay = T[o + 1], az = T[o + 2];
        const bx = T[o + 3], by = T[o + 4], bz = T[o + 5];
        const cx = T[o + 6], cy = T[o + 7], cz = T[o + 8];
        const invDet = T[o + 9];
        const w1 = ((bz - cz) * (x - cx) + (cx - bx) * (z - cz)) * invDet;
        if (w1 < -1e-4 || w1 > 1.0001) continue;
        const w2 = ((cz - az) * (x - cx) + (ax - cx) * (z - cz)) * invDet;
        if (w2 < -1e-4 || w2 > 1.0001) continue;
        const w3 = 1 - w1 - w2;
        if (w3 < -1e-4) continue;
        const py = w1 * ay + w2 * by + w3 * cy;
        if (py >= minY && py <= maxY && (best === null || py > best)) best = py;
      }
      return best;
    },
  };
}
