// veg-integrate · master switch for our procedural vegetation (?veg2, default ON; ?veg2=0 = the backup branch's pv2 behaviour exactly).
// No imports on purpose (fartree.js / grass.js read it at module evaluation; a cycle through veg2.js would hit the TDZ).
// vflag(k): ?k=1 forces on, ?k=0 forces off, otherwise it follows VEG2 — so ?veg2=1&hedge3=0 or ?veg2=0&slimp=1 both work.
const Q = (() => { try { return new URLSearchParams(location.search); } catch { return new URLSearchParams(''); } })();
export const VEG2 = Q.get('veg2') !== '0';
export const vflag = (k) => { const v = Q.get(k); if (v === '1') return true; if (v === '0') return false; return VEG2; };
// large mature trees (法桐 / 银杏 / 雪松 / 垂柳 mature) switch near ↔ impostor here (PLACEMENT_PLAN §4 / D4: 35–40 m keeps the budget)
export const BIG_NEAR = +(Q.get('v2near') || 38);
// veg-integrate · city street trees only (city.js ?ftree2 国槐 + cityassembler species): fuller, greener crowns so the 70 m aerial keeps the
// backup's green mass. Crown scale about the crown centre, leaf-card count multiplier, HSL saturation gain / lightness gain. ?v2crown=1&v2dense=1&v2sat=1&v2lum=1 = previous look.
const qn = (k, d) => { const v = Q.get(k); return v === null || v === '' || isNaN(+v) ? (VEG2 ? d : 1) : +v; };   // ?veg2=0: all 1 (backup / previous look)
export const CITY_CROWN = { scale: qn('v2crown', 1.15), dense: qn('v2dense', 1.35), sat: qn('v2sat', 1.12), lum: qn('v2lum', 0.90) };
export const cityTint = ([h, s, l]) => [h + 0.01 * (CITY_CROWN.sat > 1 ? 1 : 0), Math.min(0.85, s * CITY_CROWN.sat), l * CITY_CROWN.lum];
// veg-integrate · city far crowns (70 m aerial looked see-through / sparse next to the backup's solid ball crowns): city impostors only —
// alpha threshold eases from the material's 0.5 to `at` and the texture is read `bias` mips softer from the switch distance outwards (fills the
// gaps between cards into one solid crown), the card grows to `grow` about the crown centre, and the near↔far switch measures 3-D distance
// (`d3`; street level ≈ unchanged, an aerial camera no longer cross-fades trees right below it → no screen-door grain). Ramp: near → near + `ramp` m.
// ?v2far=1 = previous look (dbcecd8); ?veg2=0 = off; tuning knobs ?v2farat ?v2fargrow ?v2farbias ?v2farramp ?v2far3d=0 ?v2fardiag=0.
const qf = (k, d) => { const v = Q.get(k); return v === null || v === '' || isNaN(+v) ? d : +v; };
export const CITY_FAR = Q.get('v2far') === '1' || !VEG2 ? null
  : { at: qf('v2farat', 0.36), grow: qf('v2fargrow', 1.05), bias: qf('v2farbias', 0.25), ramp: qf('v2farramp', 36), d3: Q.get('v2far3d') !== '0', diag: Q.get('v2fardiag') !== '0' };   // diag: +2 diagonal impostor cards (no X-shaped crown between the front / side views)
// veg-integrate · park lookdev (n0park, pv2 slots only — street trees untouched): 雪松 read teal-blue and the 造型球 too dark next to the
// broadleaf crowns. CEDAR_V3: greener grey-green deodar palette + warmer needle atlas (trees6 xuesong v3); ?v2cedar=1 = aba1a94 look.
// TOPI_V2: brighter summer-green balls (near sprig shell, core and far ellipsoid; topiary v2); ?v2topi=1 = aba1a94 look. ?veg2=0 = off (backup).
export const CEDAR_V3 = VEG2 && Q.get('v2cedar') !== '1';
export const TOPI_V2 = VEG2 && Q.get('v2topi') !== '1';
