// det-veh-1 I1 · pure interaction logic (no three.js, unit-tested by tools/veh/test_pick.mjs).
import { INTERACT as I } from './presets.js';

// Which parked bike gets the prompt. bikes: [{x, z, rider}] (rider = someone is on it → skipped); cur = index or -1.
// Rules: candidates within I.search; show within I.prompt; keep the current target while it is within I.promptHide
// unless another candidate is ≥ I.hyst closer (no flicker between bikes 0.6 m apart).
export function pickTarget(px, pz, bikes, cur = -1) {
  let best = -1, bd = Infinity, cd = Infinity;
  for (let i = 0; i < bikes.length; i++) { const b = bikes[i]; if (b.rider) continue;
    const d = Math.hypot(b.x - px, b.z - pz); if (d > I.search) continue;
    if (d < bd) { bd = d; best = i; } if (i === cur) cd = d; }
  if (cur >= 0 && cd <= I.promptHide) return (best !== cur && bd < cd - I.hyst) ? best : cur;
  return bd <= I.prompt ? best : -1;
}

export const canMount = (v) => v < I.mountMaxV;
export const canDismount = (v) => v < I.dismountMaxV;
// smoothstep ease for the transition, t in [0,1]
export const ease = (t) => { t = Math.min(1, Math.max(0, t)); return t * t * (3 - 2 * t); };
// shortest-arc angle lerp
export const lerpAng = (a, b, t) => a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * t;
// mount-side marker of a bike in world metres (local +x = rider's left, +z = forward)
export function sidePoint(b, off = I.sideOff, side = I.mountSide) {
  const lx = (side === -1 ? 1 : -1) * off, c = Math.cos(b.yaw), s = Math.sin(b.yaw);
  return { x: b.x + lx * c, z: b.z - lx * s };
}
export function seatPoint(b, dz = I.seatZ) { return { x: b.x + Math.sin(b.yaw) * dz, z: b.z + Math.cos(b.yaw) * dz }; }
