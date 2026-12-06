// det-veh-1 I1 · vehicle tunables (?veh=1 only). Physics / interaction presets live here, separate from the meshes
// (Rocket League GDC 2018 idea, INTERACT2 §X5): asset rounds may swap the mesh but must not move these numbers.
// Interaction numbers: loop-scoot shared/config.lua (MIT, values only — no code copied) via INTERACT2.md E7; 【估】 = our estimate.

export const BIKE = {
  len: 1.75,          // overall length m (BLUEPRINTS 小蓝, 【估】 1.70–1.80)
  wb: 1.25,           // wheelbase m 【估】
  width: 0.62,        // handlebar width m 【估】
  wheelR: 0.25,       // 16" wheel ≈ 0.25 m radius 【估】
  seatH: 0.80,        // seat top above ground m 【估】
  vMax: 6.94,         // 25 km/h hard cap (GB 17761-2018); I1 reuses the old ebike movement capped to this
  riderLift: 0.35,    // avatar lift while seated (same as the old ebike mode)
};

export const INTERACT = {
  search: 6.0,        // candidate search radius m (loop-scoot interact.range 6.0)
  prompt: 2.0,        // prompt appears within m (loop-scoot promptRange 2.0)
  promptHide: 2.3,    // prompt hides beyond m (0.3 m band so the prompt does not blink at the edge) 【估】
  hyst: 0.5,          // keep the current target unless another bike is ≥0.5 m closer (INTERACT2 §4 【估】)
  mountMaxV: 0.55,    // get on only below m/s (loop-scoot maxMountSpeed)
  dismountMaxV: 1.1,  // get off only below m/s (loop-scoot maxDismountSpeed)
  transMs: 350,       // mount / dismount transition ms (loop-scoot launchDuration 350)
  mountSide: -1,      // −1 = rider's left (kickstand side, 【估】); +1 = right
  sideOff: 0.62,      // dismount / mount-marker lateral offset from the bike centre line m 【估】
  seatZ: -0.12,       // seat marker along the bike (+z = forward) m 【估】
  camMul: 1.4,        // chase-camera distance multiplier while riding (old ebike mode value), eased over transMs
};

// Parked 小蓝 spots (world metres of the north world, 钟楼 at 0,0; x east, z south). All 【估】 — plausible kerb-side
// spots near the default spawn (-14.9, -42.5) and the 鼓楼 (320.0, -67.7); not surveyed. yaw = bike heading (rad, +z fwd).
// The two spawn bikes are 0.6 m apart on purpose (prompt hysteresis gate, INTERACT2 X2).
export const SPOTS = [
  { id: 'spawn-a', x: -12.6, z: -39.6, yaw: 1.80 },
  { id: 'spawn-b', x: -12.4, z: -39.0, yaw: 1.80 },
  { id: 'spawn-c', x: -12.2, z: -38.4, yaw: 1.80 },
  { id: 'gulou-a', x: 312.0, z: -55.0, yaw: 0.0 },
  { id: 'gulou-b', x: 312.7, z: -55.0, yaw: 0.0 },
];
