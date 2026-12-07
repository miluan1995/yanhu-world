// map-1 · pure world ↔ map math (no DOM, no three.js) — unit-tested in test/mapmath.test.js.
// World frame (world.json): x east m, z SOUTH m from origin 110.99099 E, 35.01529 N (运城钟楼), same ll2xz as pipeline/build_world.py.
// Map screen: u right, v down (canvas px). A view = { cx, cz (world m at the screen point sx, sy), s (px per m), b (bearing rad,
// clockwise from north, that points UP on screen: 0 = north-up full map, player bearing = heading-up minimap) }.
export const ORIGIN = { lon: 110.99099, lat: 35.01529 };
const D2R = Math.PI / 180;
export const MX = Math.cos(ORIGIN.lat * D2R) * 111320.0;
export const MY = 110574.0 + (111694.0 - 110574.0) * Math.sin(ORIGIN.lat * D2R) ** 2;
export const lonLatToWorld = (lon, lat) => ({ x: (lon - ORIGIN.lon) * MX, z: -(lat - ORIGIN.lat) * MY });
export const worldToLonLat = (x, z) => ({ lon: ORIGIN.lon + x / MX, lat: ORIGIN.lat - z / MY });

export const wrapAngle = (a) => { a = (a + Math.PI) % (2 * Math.PI); if (a < 0) a += 2 * Math.PI; return a - Math.PI; };
// main.js player: moving forward = (sin h, cos h) in (x east, z south) → compass bearing = atan2(east, north) = π − h
export const headingToBearing = (h) => wrapAngle(Math.PI - h);
// a direction vector (dx east, dz south), e.g. the camera's look direction → bearing
export const dirToBearing = (dx, dz) => Math.atan2(dx, -dz);

// canvas affine [a, b, c, d, e, f] (ctx.setTransform order): u = a·x + c·z + e, v = b·x + d·z + f
export function viewMatrix(v) {
  const C = Math.cos(v.b) * v.s, S = Math.sin(v.b) * v.s;
  const a = C, b = -S, c = S, d = C;
  return [a, b, c, d, v.sx - a * v.cx - c * v.cz, v.sy - b * v.cx - d * v.cz];
}
export function worldToScreen(v, x, z) {
  const m = viewMatrix(v);
  return { u: m[0] * x + m[2] * z + m[4], v: m[1] * x + m[3] * z + m[5] };
}
export function screenToWorld(v, u, w) {
  // inverse of the rotation·scale: R(b)ᵀ / s
  const du = (u - v.sx) / v.s, dv = (w - v.sy) / v.s, C = Math.cos(v.b), S = Math.sin(v.b);
  return { x: v.cx + C * du - S * dv, z: v.cz + S * du + C * dv };
}
// zoom by factor k keeping the world point under screen (u, w) fixed
export function zoomAt(v, k, u, w, sMin = 0.02, sMax = 16) {
  const p = screenToWorld(v, u, w), s = Math.min(sMax, Math.max(sMin, v.s * k));
  const n = { ...v, s }, q = screenToWorld(n, u, w);
  return { ...n, cx: n.cx + (p.x - q.x), cz: n.cz + (p.z - q.z) };
}
// pan by a screen-pixel drag (du, dw)
export function panBy(v, du, dw) {
  const C = Math.cos(v.b), S = Math.sin(v.b);
  return { ...v, cx: v.cx - (C * du - S * dw) / v.s, cz: v.cz - (S * du + C * dw) / v.s };
}

// raster tile pyramid in world metres: level i = tiles TILE_M[i] m square rendered at TILE_PX px (ppm = TILE_PX / TILE_M[i])
export const TILE_PX = 256, TILE_M = [1024, 256, 64];
export const levelPPM = (i) => TILE_PX / TILE_M[i];
// coarsest level whose resolution ≥ the device px/m needed (or the finest one)
export function pickLevel(devicePPM) {
  for (let i = 0; i < TILE_M.length; i++) if (levelPPM(i) >= devicePPM * 0.9) return i;
  return TILE_M.length - 1;
}
// tiles (level i) covering a screen rect W×H for view v: world AABB of the 4 corners
export function tilesFor(v, W, H, i) {
  const cs = [screenToWorld(v, 0, 0), screenToWorld(v, W, 0), screenToWorld(v, 0, H), screenToWorld(v, W, H)];
  const T = TILE_M[i], xs = cs.map(p => p.x), zs = cs.map(p => p.z);
  const i0 = Math.floor(Math.min(...xs) / T), i1 = Math.floor(Math.max(...xs) / T), j0 = Math.floor(Math.min(...zs) / T), j1 = Math.floor(Math.max(...zs) / T);
  const out = [];
  for (let j = j0; j <= j1; j++) for (let k = i0; k <= i1; k++) out.push({ i, tx: k, tz: j, x0: k * T, z0: j * T, size: T });
  return out;
}

// map-1b: minimap placement that never overlaps the HUD (index.html + veh/interact.js CSS). Two columns:
// right = under #panel (buttons), bottom of the column reserved for #act (bottom 130 + 52 px) / #jump (bottom 44 + 70 px);
// left = under #hud (text), bottom reserved for #joy (touch: bottom 34 + 130 px) or #help (desktop, one line).
// Picks the column that fits the largest circle (≤ want px, ≥ MIN_MINI px); null = no room (minimap hidden, M still opens the map).
export const MIN_MINI = 72;
export function placeMinimap({ W, H, coarse, want, panelBottom = 0, hudBottom = 0, gap = 10 }) {
  const cols = [
    { side: 'right', top: panelBottom + gap, reserve: 130 + 52 + gap },
    { side: 'left', top: hudBottom + gap, reserve: coarse ? 34 + 130 + gap : 44 },
  ];
  let best = null;
  for (const c of cols) {
    const size = Math.floor(Math.min(want, H - c.reserve - c.top, (W - 3 * gap) / 2));
    if (size >= MIN_MINI && (!best || size > best.size)) best = { side: c.side, top: c.top, size };
  }
  return best;
}
