// veg-integrate · master switch for our procedural vegetation (?veg2, default ON; ?veg2=0 = the backup branch's pv2 behaviour exactly).
// No imports on purpose (fartree.js / grass.js read it at module evaluation; a cycle through veg2.js would hit the TDZ).
// vflag(k): ?k=1 forces on, ?k=0 forces off, otherwise it follows VEG2 — so ?veg2=1&hedge3=0 or ?veg2=0&slimp=1 both work.
const Q = (() => { try { return new URLSearchParams(location.search); } catch { return new URLSearchParams(''); } })();
export const VEG2 = Q.get('veg2') !== '0';
export const vflag = (k) => { const v = Q.get(k); if (v === '1') return true; if (v === '0') return false; return VEG2; };
// large mature trees (法桐 / 银杏 / 雪松 / 垂柳 mature) switch near ↔ impostor here (PLACEMENT_PLAN §4 / D4: 35–40 m keeps the budget)
export const BIG_NEAR = +(Q.get('v2near') || 38);
