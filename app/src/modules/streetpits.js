// veg-integrate · one street tree per spot (?veg2 on, cityassembler running; ?v2pits=1 = 42bde72 behaviour, ?veg2=0 = backup).
// Two systems plant street trees along the same kerbs: city.js (tile tree points → our ftree2 国槐 row) and cityassembler.js
// (master_plan_pack `t` → 铸铁树池 + a pit tree). cityassembler's old dedup scanned the scene for city-trees once, when a cell was
// built — but city tree points only exist in LOD0 tiles, which stream in later, so near the camera both rows stood ~1 / ~3 m apart.
// Now (order-independent): city.js snaps each of its trees into the nearest pit within SNAP m when it is also that pit's nearest tree
// in the tile (mutual nearest → never two trees in one pit), and registers the tile's tree positions here (snapped AND original, so a
// pit beside our row loses its tree even when our tree moved into the neighbouring pit); cityassembler keeps every grate, drops a pit's
// own tree when one of those positions is within DROP m (the old dedup radius), and re-runs that check when a tile registers.
// Round 7 (GPU city_a70 empty rows): a tile's positions only count while that tile's LOD0 is SHOWN (city.js show()/drop() → setTileActive).
// Before, every tile ever registered kept suppressing its pits' trees: whenever the tile was not on LOD0 (still loading after a camera jump,
// LOD0 byte budget / view wedge → LOD1, or disposed > 3 km away) both rows were gone — main always keeps the pit trees there.
// No imports beyond vegflags (city.js and cityassembler.js both import this module).
import { VEG2 } from './vegflags.js';
import { V2MAP, loadMap, pitSpecies, mapData, DROP as V2DROP } from './v2map.js';   // v2map: each pit's species (snapped tile trees take it)

const Q = (() => { try { return new URLSearchParams(location.search); } catch { return new URLSearchParams(''); } })();
export const PITS_ON = VEG2 && Q.get('v2pits') !== '1';
export const SNAP = 3.5, DROP = 4.6;
const G = 8;   // hash cell (m)
const key = (x, z) => Math.floor(x / G) + ',' + Math.floor(z / G);

let pits = null;            // Map hash → Float32Array-ish [x, z, …]
let ready = null;           // pending until the pack (pit list) is in
const trees = new Map();    // hash → [x, z, tile#, …] (registered city tree positions, all tiles ever loaded; only active tiles count)
const tilesDone = new Map();   // tile id → count
const tileNo = new Map(), tileBox = new Map(), active = new Set();   // tile key 'r,c' → tile#, bbox; active = tile#s whose LOD0 is shown
const tkey = (id) => String(id).split(':')[0];   // city.js pit id 'r,c:k' (k = point primitive) → tile key 'r,c'
const listeners = new Set();
export const PITS_STATS = { pits: 0, tiles: 0, trees: 0, snapped: 0, active: 0 };

/** main.js, before city.js init: cityassembler will run → fetch its master_plan_pack.json now (cityassembler reuses it via sharedPack());
 *  LOD0 city tiles wait for the pit list before planting their trees (no 2nd fetch, no later double row). */
let packP = null;
export function expect(url, prefetched = null) { if (!PITS_ON || ready) return;
  packP = prefetched ? Promise.resolve(prefetched) : fetch(url).then(r => (r.ok ? r.json() : null)).catch(() => null);
  const mapP = V2MAP ? loadMap(url.replace(/[^/]*$/, '')) : Promise.resolve(null);
  ready = Promise.all([packP, mapP]).then(([p]) => setPack(p, 1350, true)); }
export function sharedPack() { return packP; }
export function whenReady() { return ready; }
/** publish the pack's pit positions (same z filter as cityassembler's own tree loop); idempotent. */
export function setPack(pack, zMax = 1350, force = false) {
  if (!PITS_ON || pits || !pack?.cells) return;
  if (V2MAP && !force && !mapData() && ready) return;   // expect() publishes once the species map is in too
  pits = new Map(); let n = 0;
  for (const [ck, c] of Object.entries(pack.cells)) { const T = c?.t; if (!T) continue;
    for (let i = 0; i + 2 < T.length; i += 3) { const x = T[i] * 0.1, z = T[i + 1] * 0.1; if (z > zMax) continue;
      const sp = V2MAP ? pitSpecies(ck, i / 3, T[i + 2] & 3) : T[i + 2] & 3; if (sp === V2DROP) continue;   // v2map: pit in drawn water — no tree, nothing to snap to
      const k = key(x, z); let a = pits.get(k); if (!a) pits.set(k, a = []); a.push(x, z, sp); n++; } }
  PITS_STATS.pits = n;
}

function nearestPit(x, z, R) { if (!pits) return null; let bd = R * R, bx = 0, bz = 0, bs = 0, hit = false; const gx = Math.floor(x / G), gz = Math.floor(z / G);
  for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) { const a = pits.get((gx + dx) + ',' + (gz + dz)); if (!a) continue;
    for (let i = 0; i < a.length; i += 3) { const d = (a[i] - x) ** 2 + (a[i + 1] - z) ** 2; if (d < bd) { bd = d; bx = a[i]; bz = a[i + 1]; bs = a[i + 2]; hit = true; } } }
  return hit ? [bx, bz, bd, bs] : null; }

/** city.js, one LOD0 tile: xz = Float64Array/array [x0, z0, x1, z1, …] (world) → snapped in place; registers the tile.
 *  spOut (optional Int8Array, filled -1 by the caller): species index of the pit each snapped tree moved into (v2map). */
export function snapTile(id, xz, spOut = null) {
  if (!PITS_ON) return 0;
  if (!pits) { register(id, xz); return 0; }
  const orig = Float64Array.from(xz);   // the drop test also uses where our tree stood before the snap (its whole old spot)
  const n = xz.length / 2, best = new Map(); const cand = new Array(n);
  for (let i = 0; i < n; i++) { const p = nearestPit(xz[i * 2], xz[i * 2 + 1], SNAP); if (!p) continue; cand[i] = p;
    const pk = p[0] + ',' + p[1], b = best.get(pk); if (!b || p[2] < b[1]) best.set(pk, [i, p[2]]); }
  let s = 0; for (const [, [i]] of best) { const p = cand[i]; xz[i * 2] = p[0]; xz[i * 2 + 1] = p[1]; if (spOut) spOut[i] = p[3]; s++; }
  if (!tilesDone.has(id)) PITS_STATS.snapped += s;
  register(id, xz, orig); return s;
}
function register(id, xz, orig = null) {
  if (tilesDone.has(id)) return;   // tile reloads are deterministic: same positions
  const tk = tkey(id); let tn = tileNo.get(tk); if (tn === undefined) tileNo.set(tk, tn = tileNo.size);
  const b = tileBox.get(tk) || { x0: Infinity, x1: -Infinity, z0: Infinity, z1: -Infinity };
  const n = xz.length / 2;
  for (const L of orig ? [xz, orig] : [xz]) for (let i = 0; i < n; i++) { const x = L[i * 2], z = L[i * 2 + 1]; if (L === orig && x === xz[i * 2] && z === xz[i * 2 + 1]) continue;
    const k = key(x, z); let a = trees.get(k); if (!a) trees.set(k, a = []); a.push(x, z, tn);
    if (x < b.x0) b.x0 = x; if (x > b.x1) b.x1 = x; if (z < b.z0) b.z0 = z; if (z > b.z1) b.z1 = z; }
  tileBox.set(tk, b); tilesDone.set(id, n); PITS_STATS.tiles = tilesDone.size; PITS_STATS.trees += n;
  if (n && active.has(tn)) for (const f of listeners) f(b);   // (a tile registers before it is shown: normally inactive here)
}
/** city.js: tile 'r,c' shows its LOD0 (on = true) or not (LOD1 / LOD2 / disposed / still loading). Its registered trees suppress the pit trees
 *  only while on; a change re-runs the pit check of the cells under the tile (cityassembler onTrees). */
export function setTileActive(tk, on) {
  if (!PITS_ON) return; let tn = tileNo.get(tk); if (tn === undefined) { if (!on) return; tileNo.set(tk, tn = tileNo.size); }
  if (on === active.has(tn)) return; if (on) active.add(tn); else active.delete(tn); PITS_STATS.active = active.size;
  const b = tileBox.get(tk); if (b) for (const f of listeners) f(b);
}
/** a registered city tree of a tile whose LOD0 is shown, within r m of (x, z)? */
export function cityTreeNear(x, z, r = DROP) { const gx = Math.floor(x / G), gz = Math.floor(z / G), r2 = r * r, c = Math.ceil(r / G);
  for (let dx = -c; dx <= c; dx++) for (let dz = -c; dz <= c; dz++) { const a = trees.get((gx + dx) + ',' + (gz + dz)); if (!a) continue;
    for (let i = 0; i < a.length; i += 3) if (active.has(a[i + 2]) && (a[i] - x) ** 2 + (a[i + 1] - z) ** 2 < r2) return true; }
  return false; }
/** cityassembler: called with the bbox of a tile whose trees start / stop counting (setTileActive). */
export function onTrees(f) { listeners.add(f); return () => listeners.delete(f); }
if (typeof window !== 'undefined') window.__pitsStats = PITS_STATS;
