// Pure 2D convex hull helper for V10 community interior courtyard cleanup.
// Zero DOM / Three.js imports so unit tests run directly under node --test.

function cross(o, a, b) {
  return (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
}

/** 2D ray-casting point-in-polygon check. */
export function pointInPoly2D(x, z, poly) {
  if (!Array.isArray(poly) || poly.length < 3) return false;
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const xi = poly[i][0], zi = poly[i][1];
    const xj = poly[j][0], zj = poly[j][1];
    if ((zi > z) !== (zj > z) && x < ((xj - xi) * (z - zi)) / (zj - zi || 1e-9) + xi) {
      inside = !inside;
    }
  }
  return inside;
}

/**
 * Compute an inset convex hull over a V10 community's building centres so stray
 * legacy city_p/district boxes trapped inside the estate courtyard are cleared
 * without clipping neighboring non-V10 street-front buildings outside the perimeter.
 */
export function computeCommunityInnerHull(comm, insetM = 2.0) {
  const bldgs = comm?.buildings;
  if (!Array.isArray(bldgs) || bldgs.length < 3) return null;
  const cx0 = Number(comm.cx) || 0;
  const cz0 = Number(comm.cz) || 0;

  const pts = [];
  for (const b of bldgs) {
    if (!Number.isFinite(b?.dx) || !Number.isFinite(b?.dz)) continue;
    pts.push([cx0 + b.dx, cz0 + b.dz]);
  }
  if (pts.length < 3) return null;

  pts.sort((a, b) => (a[0] === b[0] ? a[1] - b[1] : a[0] - b[0]));
  const lower = [];
  for (const p of pts) {
    while (lower.length >= 2 && cross(lower[lower.length - 2], lower[lower.length - 1], p) <= 0) lower.pop();
    lower.push(p);
  }
  const upper = [];
  for (let i = pts.length - 1; i >= 0; i--) {
    const p = pts[i];
    while (upper.length >= 2 && cross(upper[upper.length - 2], upper[upper.length - 1], p) <= 0) upper.pop();
    upper.push(p);
  }
  lower.pop();
  upper.pop();
  const hull = lower.concat(upper);
  if (hull.length < 3) return null;

  let hcx = 0, hcz = 0;
  for (const p of hull) { hcx += p[0]; hcz += p[1]; }
  hcx /= hull.length;
  hcz /= hull.length;

  const poly = [];
  let maxR = 0;
  for (const p of hull) {
    const dx = p[0] - hcx;
    const dz = p[1] - hcz;
    const d = Math.hypot(dx, dz);
    if (d < 1e-3) {
      poly.push([p[0], p[1]]);
      continue;
    }
    const pull = Math.min(Math.max(0, insetM), d * 0.25);
    const nx = hcx + dx * ((d - pull) / d);
    const nz = hcz + dz * ((d - pull) / d);
    poly.push([+nx.toFixed(2), +nz.toFixed(2)]);
    const nr = Math.hypot(nx - hcx, nz - hcz);
    if (nr > maxR) maxR = nr;
  }
  if (maxR < 4) return null;
  let area2 = 0;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    area2 += poly[j][0] * poly[i][1] - poly[i][0] * poly[j][1];
  }
  if (Math.abs(area2) * 0.5 < 400) return null;
  return { cx: +hcx.toFixed(2), cz: +hcz.toFixed(2), r: +(maxR + 1.0).toFixed(2), poly };
}
