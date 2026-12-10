// Shared DEM terrain-snapping helpers (no DOM/Three dependency; unit-tested in app/test/terrain_snap.test.mjs)
// Enforces:
//   1. Smooth 36m N0 8m DEM <-> outer city 30m/60m GLO-30 boundary blending (blendN0Boundary)
//   2. Footprint 5-point minY grounding for large-base assets (sampleFootprintMinY)
//   3. Wheelbase/track pitch & roll slope snapping for vehicles (computeSlopePose, glTF forward = -Z)
//   4. Segment endpoint pitch & 3D slope length for hedges/railings (computeSegmentSlope, +Z segment axis)

export function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

export function blendN0Boundary(x, z, extent, n0Y, cityY, blendW = 36) {
  if (!extent || !Number.isFinite(cityY)) {
    return Number.isFinite(n0Y) ? n0Y : (Number.isFinite(cityY) ? cityY : 0);
  }
  const distEdge = Math.min(x - extent.x0, extent.x1 - x, z - extent.z0, extent.z1 - z);
  if (distEdge <= 0) return cityY;
  if (!Number.isFinite(n0Y)) return cityY;
  if (distEdge >= blendW) return n0Y;
  const t = distEdge / blendW;
  const s = t * t * (3 - 2 * t);
  return cityY + (n0Y - cityY) * s;
}

export function sampleFootprintMinY(groundAt, x, z, yaw = 0, halfW = 1.0, halfL = 1.0) {
  if (typeof groundAt !== 'function') return 0;
  const c = Math.cos(yaw);
  const s = Math.sin(yaw);
  const pts = [
    [0, 0],
    [-halfW, -halfL],
    [halfW, -halfL],
    [halfW, halfL],
    [-halfW, halfL],
  ];
  let minY = Infinity;
  let valid = 0;
  for (const [lx, lz] of pts) {
    const wx = x + lx * c + lz * s;
    const wz = z - lx * s + lz * c;
    const y = groundAt(wx, wz);
    if (Number.isFinite(y)) {
      valid++;
      if (y < minY) minY = y;
    }
  }
  return valid > 0 ? minY : null;
}

// Vehicles exported from Blender (+Y forward) have glTF local forward = -Z.
// Under Euler 'YXZ': rotY maps -Z -> (-sin(yaw), 0, -cos(yaw)); +pitch (rotX) tilts nose (-Z) UP (+Y);
// +roll (rotZ) lifts right (+X) UP (+Y).
export function computeSlopePose(groundAt, x, z, yaw = 0, halfWheelbase = 1.5, halfTrack = 0, maxTiltRad = 0.22) {
  const yc = typeof groundAt === 'function' ? groundAt(x, z) : 0;
  if (!Number.isFinite(yc) || halfWheelbase <= 0) {
    return { y: Number.isFinite(yc) ? yc : 0, pitch: 0, roll: 0 };
  }
  const fx = -Math.sin(yaw);
  const fz = -Math.cos(yaw);
  const rx = Math.cos(yaw);
  const rz = -Math.sin(yaw);

  const yf = groundAt(x + fx * halfWheelbase, z + fz * halfWheelbase);
  const yr = groundAt(x - fx * halfWheelbase, z - fz * halfWheelbase);
  let y = yc;
  let pitch = 0;
  if (Number.isFinite(yf) && Number.isFinite(yr)) {
    y = (yf + yr) * 0.5;
    pitch = clamp(Math.atan2(yf - yr, 2 * halfWheelbase), -maxTiltRad, maxTiltRad);
  }

  let roll = 0;
  if (halfTrack > 0) {
    const yl = groundAt(x - rx * halfTrack, z - rz * halfTrack);
    const yri = groundAt(x + rx * halfTrack, z + rz * halfTrack);
    if (Number.isFinite(yl) && Number.isFinite(yri)) {
      roll = clamp(Math.atan2(yri - yl, 2 * halfTrack), -maxTiltRad, maxTiltRad);
    }
  }
  return { y, pitch, roll };
}

// Segment aligned along local +Z from A=(ax, az) to B=(bx, bz).
// Under Euler 'YXZ': yaw = atan2(dx, dz) maps +Z -> A->B direction; rotX = -atan2(dy, horizLen) tilts +Z endpoint UP when yb > ya.
export function computeSegmentSlope(groundAt, ax, az, bx, bz, maxTiltRad = 0.30) {
  const ya = typeof groundAt === 'function' ? groundAt(ax, az) : 0;
  const yb = typeof groundAt === 'function' ? groundAt(bx, bz) : 0;
  if (!Number.isFinite(ya) || !Number.isFinite(yb)) return null;
  const dx = bx - ax;
  const dz = bz - az;
  const horizLen = Math.hypot(dx, dz);
  if (horizLen < 1e-4) return null;
  const yaw = Math.atan2(dx, dz);
  const pitch = clamp(-Math.atan2(yb - ya, horizLen), -maxTiltRad, maxTiltRad);
  const slopeLen = Math.hypot(horizLen, yb - ya);
  return { ya, yb, yaw, pitch, slopeLen, horizLen };
}
