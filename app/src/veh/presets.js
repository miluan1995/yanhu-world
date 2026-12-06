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

// I1-rework: seated rider (bike-local m, +z forward, ground 0), fitted to the placeholder bike above: seat top BIKE.seatH 0.80
// (saddle centre z −0.18), footboard top 0.42 (deck z −0.44…+0.34), grips at y 1.00, z 0.54, ±BIKE.width/2.
// Body: GB/T 10000-1988 adult male 50th percentile, from memory 【估】: thigh 0.47→0.44 (hip-to-knee joint), shin 0.45,
// upper arm 0.31, forearm+hand to grip centre 0.30, hip-to-neck seated 0.52. Real 小蓝 seat/deck heights 【待核】 (BLUEPRINTS §3).
export const RIDER = {
  hipY: 0.88, hipZ: -0.10,   // hip joint 0.08 above the seat top (buttock), front half of the saddle 【估】
  hipW: 0.10,                // half hip-joint spacing
  lean: 0.33,                // torso forward lean rad (~19°), upright scooter posture 【估】
  torso: 0.52, headUp: 0.17, headFwd: 0.03,
  thigh: 0.44, shin: 0.45,
  footX: 0.10, footY: 0.47, footZ: 0.10,   // ankle 0.05 above the footboard top, mid-deck 【估】
  shW: 0.18, shDown: 0.05, upperArm: 0.31, foreArm: 0.30,
  gripX: 0.27, gripY: 1.00, gripZ: 0.54,  // = handlebar ends (BIKE.width 0.62, bar y 1.00 z 0.54 in bikeGeometry)
};
