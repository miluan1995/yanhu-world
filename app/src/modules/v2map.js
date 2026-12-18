// veg-integrate · v2map (?veg2 on, ?v2map=0 off = c62ae78 behaviour): which of our species stands on each city vegetation slot.
// Data: app/public/data/veg2_species_map.json, built offline by tools/city/veg2_species_map.py from data/plan/plan.geojson +
// master_plan_pack.json (rules and sources in that script and work/veg-integrate/PLACEMENT_MAP.md):
//   pits   master_plan street pits whose species changes (法桐 / 银杏 / 国槐 streets by name, 垂柳 at water edges, park drives)
//   grid   20 m class raster for the tile tree points (no species in the tiles): PARK / CIV / RES
//   wgrid  5 m rendered-water raster (city_p city_water): 1 in water → no tree (pit or tile point), 2 land ≤ 15 m from water → 垂柳
//   balls  one topiary cluster per 平交渠化 island
// Species index (7): 0 国槐 · 1 法桐 · 2 白蜡 · 3 大叶女贞 · 4 银杏 · 5 垂柳 · 6 雪松 (0–3 = master_plan_pack's own order).
// No three.js import: streetpits.js / city.js / cityassembler.js read it.
import { VEG2 } from './vegflags.js';

const Q = (() => { try { return new URLSearchParams(location.search); } catch { return new URLSearchParams(''); } })();
export const V2MAP = VEG2 && Q.get('v2map') !== '0';
export const SPECIES7 = ['ve.guohuai', 've.fatong', 've.baila', 've.nvzhen_tree', 've.yinxing', 've.chuiliu', 've.xuesong'];
export const DROP = 255;   // pit / tile point inside rendered water: no tree
export const V2MAP_STATS = { loaded: false, pitOverrides: 0, tile: [0, 0, 0, 0, 0, 0, 0], tileInWater: 0, pitsSnapped: [0, 0, 0, 0, 0, 0, 0], balls: 0 };
if (typeof window !== 'undefined') window.__v2map = V2MAP_STATS;

let P = null, data = null;
/** fetch + decode once (zlib grid via DecompressionStream); resolves to null on any failure (callers keep their old rules). */
export function loadMap(base) {
  if (!V2MAP) return Promise.resolve(null);
  return P || (P = (async () => {
    const j = await fetch(base + 'veg2_species_map.json').then(r => (r.ok ? r.json() : null));
    if (!j) return null;
    const inflate = async (b64) => new Uint8Array(await new Response(new Blob([Uint8Array.from(atob(b64), c => c.charCodeAt(0))]).stream().pipeThrough(new DecompressionStream('deflate'))).arrayBuffer());
    const g = j.grid, raw = await inflate(g.data), w = j.wgrid ? { ...j.wgrid, a: await inflate(j.wgrid.data) } : null;
    const pits = new Map(); let n = 0;
    for (const [k, a] of Object.entries(j.pits || {})) { const m = new Map(); for (let i = 0; i + 1 < a.length; i += 2) m.set(a[i], a[i + 1]); pits.set(k, m); n += m.size; }
    data = { pits, grid: { ...g, a: raw }, wgrid: w, balls: j.balls || [] };
    Object.assign(V2MAP_STATS, { loaded: true, pitOverrides: n, balls: data.balls.length });
    return data;
  })().catch(e => { console.warn('v2map load failed', e); return null; }));
}
export const mapData = () => data;
/** species of master_plan pit #i in cell `key` (own species sp0 unless overridden; DROP = in water, no tree). */
export function pitSpecies(key, i, sp0) { const m = data && data.pits.get(key); const s = m && m.get(i); return s === undefined ? sp0 : s; }
/** raster class at world (x, z): 0 other · 1 PARK · 2 CIV · 3 RES (4 water edge · 5 water only in maps built without wgrid). */
export function classAt(x, z) { if (!data) return 0; const g = data.grid, j = Math.floor((x - g.x0) / g.cs), i = Math.floor((z - g.z0) / g.cs);
  return j < 0 || i < 0 || j >= g.nx || i >= g.nz ? 0 : g.a[i * g.nx + j]; }
/** 5 m rendered water at world (x, z): 0 land · 1 water · 2 land ≤ 15 m from water (no wgrid → 0). */
export function waterAt(x, z) { const g = data && data.wgrid; if (!g) return 0; const j = Math.floor((x - g.x0) / g.cs), i = Math.floor((z - g.z0) / g.cs);
  return j < 0 || i < 0 || j >= g.nx || i >= g.nz ? 0 : g.a[i * g.nx + j]; }
/** a tile tree point at (x, z) (no species in the tiles) → species, or -1 = none (it stands in drawn water); h ∈ [0,1) = the point's variant hash. */
export function tileSpeciesAt(x, z, h) { const w = waterAt(x, z); if (w === 1) return -1; if (w === 2) return 5; return tileSpecies(classAt(x, z), h); }
/** raster class → species (classes 4 / 5 only in maps built without wgrid). */
export function tileSpecies(cls, h) {
  if (cls === 4) return 5;                                    // 垂柳 on the water edge (old maps)
  if (cls === 5) return -1;                                   // in water (old maps): no tree
  if (cls === 1) return h < 0.4 ? 4 : h < 0.6 ? 6 : 0;        // park: 银杏 40 % · 雪松 20 % · 国槐 40 %
  if (cls === 2) return h < 0.3 ? 6 : 0;                      // school / hospital / government: 雪松 30 % · 国槐
  if (cls === 3) return h < 0.3 ? 3 : h < 0.45 ? 2 : 0;       // 小区: 大叶女贞 30 % · 白蜡 15 % · 国槐 55 %
  return 0;
}
