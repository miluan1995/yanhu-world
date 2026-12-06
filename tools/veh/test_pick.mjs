// det-veh-1 I1 · unit gates for app/src/veh/pick.js (node tools/veh/test_pick.mjs)
import { pickTarget, canMount, canDismount, sidePoint, seatPoint, ease } from '../../app/src/veh/pick.js';
import { INTERACT as I, SPOTS } from '../../app/src/veh/presets.js';
let fail = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };
// 1 · two bikes 0.6 m apart: walk past them at 1.0 m with sub-cm jitter, back and forth; hysteresis → ≤1 switch per pass
const bikes = [{ x: 0, z: 0 }, { x: 0.6, z: 0 }];
for (const off of [0.8, 1.0, 1.5]) {
  let cur = -1, sw = 0, naive = 0, nl = -1, shown = 0;
  for (let pass = 0; pass < 4; pass++) for (let k = 0; k <= 400; k++) { const t = pass % 2 ? 1 - k / 400 : k / 400, x = -2 + 4.6 * t + Math.sin(k * 7.3) * 0.02, z = off + Math.cos(k * 5.1) * 0.02;
    const n = pickTarget(x, z, bikes, cur); if (cur >= 0 && n >= 0 && n !== cur) sw++; if (n >= 0) shown++; cur = n;
    const d0 = Math.hypot(x - 0, z), d1 = Math.hypot(x - 0.6, z), nn = Math.min(d0, d1) <= I.prompt ? (d0 < d1 ? 0 : 1) : -1; if (nl >= 0 && nn >= 0 && nn !== nl) naive++; nl = nn; }
  ok(sw <= 4 && shown > 0, `hysteresis lateral ${off} m: ${sw} target switches over 4 passes (plain nearest: ${naive}); prompt shown ${shown} steps`); }
// 2 · standing still exactly between them for 1000 jittered frames → 0 switches
{ let cur = pickTarget(0.3, 1.0, bikes, -1), sw = 0, nv = 0, nl = -1; for (let k = 0; k < 1000; k++) { const x = 0.3 + Math.sin(k) * 0.03, n = pickTarget(x, 1.0, bikes, cur); if (n !== cur) sw++; cur = n;
  const nn = Math.hypot(x, 1) < Math.hypot(x - 0.6, 1) ? 0 : 1; if (nl >= 0 && nn !== nl) nv++; nl = nn; } ok(sw === 0, `standing between two bikes (±3 cm jitter): ${sw} switches / 1000 frames (plain nearest: ${nv})`); }
// 3 · radii
ok(pickTarget(0, 2.05, bikes, -1) === -1 && pickTarget(0, 1.95, bikes, -1) === 0, 'prompt appears at ≤2.0 m, not at 2.05 m');
ok(pickTarget(0, 2.25, bikes, 0) === 0 && pickTarget(0, 2.35, bikes, 0) === -1, 'held target released beyond 2.3 m');
ok(pickTarget(0, 1, [{ x: 0, z: 0, rider: true }], -1) === -1, 'ridden bike is not a candidate');
// 4 · speed gates
ok(canMount(0.54) && !canMount(0.55) && !canMount(1.6), 'mount only < 0.55 m/s (walk 1.6 refused)');
ok(canDismount(1.09) && !canDismount(1.1) && !canDismount(6.94), 'dismount only < 1.1 m/s');
// 5 · markers: mount side is the rider's left (local +x), seat on the centre line
{ const b = { x: 0, z: 0, yaw: 0 }, s = sidePoint(b), q = seatPoint(b); ok(Math.abs(s.x - I.sideOff) < 1e-9 && Math.abs(s.z) < 1e-9 && Math.abs(q.z - I.seatZ) < 1e-9, `markers yaw 0: side (${s.x.toFixed(2)},${s.z.toFixed(2)}) seat z ${q.z}`); }
ok(ease(0) === 0 && ease(1) === 1 && Math.abs(ease(0.5) - 0.5) < 1e-9, 'ease endpoints');
ok(SPOTS.length >= 4 && SPOTS.length <= 8, `${SPOTS.length} parked spots`);
console.log(fail ? `${fail} FAIL` : 'all pass'); process.exit(fail ? 1 : 0);
