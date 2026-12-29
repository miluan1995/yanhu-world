import { tree2Skeleton, sprigAtlas, sprigCrown } from './tree2.js';
// kit-2 (LOOP L20): the modular kit manifest (tools/kit/kit.json → public/data/kit.json) read by the app behind ?kitv=2.
// Own code, MIT like the repo. Default OFF: with no ?kitv (or ?kitv=0/1) nothing here is fetched or run, so the app behaves
// exactly as before (kit.json is not loaded, streetkit keeps the kit_props.glb meshes, furniture.js keeps its defaults).
// ?kitv=2 (first kit step): one canonical piece per duplicated item —
//   fu.bollard  石墩   furniture.js bollard (150 tris) replaces the 262-tri kit_props.glb 'bollard' in the ?streets=1 street kit
//   fu.rail_ped 人行护栏 furniture.js railBay with the kit dims (h 1.05 m = the glb panel height, 2.0 m panel, bars every
//                      0.13 m (clear gap 110 mm, det-prop-1 R3; was 0.16 【估】/180) → 216 tris) replaces both the 189-tri glb 'guardrail' and the 228-tri railBay default
// Both consumers (streetkit merged mesh, FurnKit instanced board) then build from the same generator. Draw calls do not change
// (streetkit props stay in its one merged mesh; FurnKit keeps its 'rail' / 'stone' / 'white' materials).
import * as THREE from 'three';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { PROPD } from './propwear.js';

const _QK = (() => { try { return new URLSearchParams(location.search); } catch { return new URLSearchParams(); } })();
export const KITV = (() => {
  const raw = _QK.get('kitv');
  if (raw !== null) return Number(raw) | 0;
  return 2;   // a1b-defaults: kit-2 street archetypes by default (user 12-08 04:52「做好的就合」); ?kitv=0 off
})();
export const KIT2 = KITV >= 2;

// fallback dims = tools/kit/kit.json values at kit-2 (used if public/data/kit.json fails to load under ?kitv=2)
export const KIT_DIMS = { rail_ped: { h: 1.05, len: 2.0, bar: 0.13, post: 0.08, rail: 0.05 }, bollard: { h: 0.9, r: 0.1 } };
let manifest = null;
export async function loadKitManifest(base = './') {
  if (!KIT2) return null; if (manifest) return manifest;
  try { manifest = await (await fetch(base + 'data/kit.json')).json();
    const P = manifest.pieces || {}, r = P['fu.rail_ped']?.dims, b = P['fu.bollard']?.dims;
    if (r) Object.assign(KIT_DIMS.rail_ped, { len: r.panel ?? KIT_DIMS.rail_ped.len, h: r.h ?? KIT_DIMS.rail_ped.h, bar: r.bar ?? KIT_DIMS.rail_ped.bar });
    if (b) Object.assign(KIT_DIMS.bollard, { h: b.h ?? KIT_DIMS.bollard.h, r: b.r ?? KIT_DIMS.bollard.r });
  } catch (e) { console.warn('kitv: kit.json', e); manifest = { pieces: {} }; }
  return manifest;
}

// indexed copy (streetkit prop() walks .index); merged parts keep position + normal (uv dropped: streetkit world-projects tiles)
function indexed(parts) {
  const gs = parts.map(g => { const c = (g.index ? g.toNonIndexed() : g.clone()); for (const k of Object.keys(c.attributes)) if (k !== 'position' && k !== 'normal') c.deleteAttribute(k); return c; });
  let n = 0; for (const g of gs) n += g.attributes.position.count;
  const P = new Float32Array(n * 3), N = new Float32Array(n * 3); let o = 0;
  for (const g of gs) { P.set(g.attributes.position.array, o * 3); N.set(g.attributes.normal.array, o * 3); o += g.attributes.position.count; }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(N, 3));
  return mergeVertices(g);
}

// ?kitv=2: replace the duplicated streetkit templates by the canonical furniture.js pieces (ITEMS passed in to avoid a cycle).
// glb guardrail = 2 m panel along x, centred, y 0…1.05; railBay = unit length along +z from 0 (post at z = 0) → scale z by the
// panel length, centre, turn to x. glb bollard origin at its base, same as furniture.js bollard.
export function unifyStreetTemplates(tpl, ITEMS) {
  if (!KIT2 || !tpl) return tpl;
  const D = KIT_DIMS.rail_ped, rb = ITEMS.rail({ h: D.h, len: D.len, bar: D.bar, post: D.post, rail: D.rail });
  const rail = rb.hi.map(([g]) => g.clone()); for (const g of rail) { g.scale(1, 1, D.len); g.translate(0, 0, -D.len / 2); g.rotateY(Math.PI / 2); }
  const bo = ITEMS.bollard(KIT_DIMS.bollard).hi.map(([g]) => g.clone());
  const out = { ...tpl, guardrail: indexed(rail), bollard: indexed(bo) };
  if (typeof window !== 'undefined') window.__kitv = { v: KITV, tris: { guardrail: out.guardrail.index.count / 3, bollard: out.bollard.index.count / 3 },
    was: { guardrail: tpl.guardrail ? tpl.guardrail.index.count / 3 : null, bollard: tpl.bollard ? tpl.bollard.index.count / 3 : null } };
  return out;
}

// ---------------------------------------------------------------------------------------------------------------------------
// kit-2 step 2 (?kitv=2 only): street lamps + street trees per archetype from kit.json (archetypes[a].lamp / lamp_h / lamp_layout /
// lamp_s / tree_s / tree_off / tree_species, road_map, placement). Lamps = furniture.js cobraLamp({ h, double, arm }) in one
// FurnKit (chunked LOD, 2 materials); trees = 国槐 at the 运城 2024 补栽 spec (胸径 15 cm, 分枝点 2.8 m, 冠幅 3 m) built from the
// vegetation.js generators (treeTrunk / leafCrownLobed / barkDetail — called, vegetation.js not edited) in 600 m instanced cells.
// Placement runs on the street kit's own 2 m stations and kerb layout (streetkit.js resample / frames / layout passed in).
const ARCH_FALLBACK = { lamp: 'fu.lamp_double', lamp_h: 12, lamp_layout: '中心对称', lamp_s: 31, tree_s: 6, tree_off: 1.0, tree_species: 've.guohuai' };
const PLACE_FALLBACK = { lamp_setback: 0.5, garden_arm: 0.35, end_clear: 15, tree_pits: true };
export function archOf(r) {
  const m = manifest?.road_map, A = manifest?.archetypes || {}; if (r.arch && A[r.arch]) return r.arch; if (!m) return 'ART2';
  const g = m.grade[r.c]; if (!g) return null; return (g === 'ART' || g === 'COL') ? (r.pair ? m.paired : m.single)[g] : g;
}
// one kit carriageway → { arch, lamps: [[kind, x, z, yaw]], trees: [[x, z, yaw, s, sd]] } (x/z world, y added by the caller)
export function kitPlan(r, pts, F, Ly) {
  const a = archOf(r), A = { ...ARCH_FALLBACK, ...(manifest?.archetypes?.[a] || {}) }, P = { ...PLACE_FALLBACK, ...(manifest?.placement || {}) };
  const out = { arch: a, lamps: [], trees: [] }; if (!a) return out;
  const L = F[F.length - 1].s, n = pts.length, idx = (s) => { let i = 1; while (i < n - 1 && F[i].s < s) i++; return i; };
  const at = (s, sd, o) => { const i = idx(s), f0 = F[i - 1], f1 = F[i], t = (s - f0.s) / ((f1.s - f0.s) || 1), k = sd > 0 ? 0 : 1;
    const x = pts[i - 1][0] + (pts[i][0] - pts[i - 1][0]) * t, z = pts[i - 1][1] + (pts[i][1] - pts[i - 1][1]) * t, e = Ly.e[k][i], p = Ly.p[k][i];
    return { x, z, e, p, nx: f1.nx, nz: f1.nz, put: (off) => [x + f1.nx * sd * off, z + f1.nz * sd * off] }; };
  const yawOver = (q, sd) => Math.atan2(-sd * q.nz, sd * q.nx);   // FurnKit local −x (the arm) → toward the carriageway
  const lay = A.lamp_layout || '', h = A.lamp_h, ls = A.lamp_s || Math.round(0.85 * 3 * h), E = P.end_clear;
  const hasMed = [0, 1].some(k => Ly.p[k].some(v => v < 0));
  const garden = A.lamp === 'fu.lamp_garden', kindW = garden ? 'garden' : 'cobra';
  let walkSides = [];
  if (/双侧|装饰/.test(lay)) walkSides = [1, -1]; else if (/单侧/.test(lay)) walkSides = [1];
  if (/中心/.test(lay) && !hasMed && !walkSides.length) walkSides = [1, -1];   // 中心对称 archetype on a carriageway without a median
  const lampS = { 1: [], '-1': [] };
  for (const sd of walkSides) {
    const ph = /交错/.test(lay) && sd < 0 ? ls / 2 : 0;
    for (let s = E + ph; s <= L - E; s += ls) { const q = at(s, sd); if (!(q.p > 0)) continue;
      const [x, z] = q.put(q.e + 0.3 + P.lamp_setback); out.lamps.push([kindW, x, z, yawOver(q, sd)]); lampS[sd].push(s); }
  }
  if (/中心/.test(lay) && hasMed && (!r.pair || String(r.id) < String(r.pair))) {   // one median row per carriageway pair
    for (let s = E; s <= L - E; s += ls) for (const sd of [1, -1]) { const q = at(s, sd); if (!(q.p < 0)) continue;
      const [x, z] = q.put(Math.abs(q.p)); out.lamps.push(['double', x, z, yawOver(q, sd)]); }
  }
  const ts = A.tree_s || 0;
  if (ts > 0 && A.tree_species) for (const sd of [1, -1]) {
    for (let s = E + ts / 2; s <= L - E; s += ts) { const q = at(s, sd), off = q.e + 0.3 + A.tree_off;
      if (!(q.p > 0) || off > q.p - 0.6) continue;   // walk side only, pit inside the paving
      if (lampS[sd].some(t => Math.abs(t - s) < 2)) continue;   // 树/灯错开 (CJJ 45 §5.2.13)
      const [x, z] = q.put(off); out.trees.push([x, z, Math.atan2(-q.nz, q.nx), s, sd, off]); }
  }
  return out;
}
// a1b-defaults: the kit carriageways whose median double lamps kitStreetLife places (KIT2 + street manifest loaded + ?kit≠0, the same
// condition streets.js uses to call it). signs.js cityStreetFurniture skips its own median row on these, so each median has one owner.
export function kitMedianLampOwners(stm, kitOn = true) { return KIT2 && kitOn && stm && (stm.kit || []).length ? new Set(stm.kit.map(k => k.id)) : null; }
export function kitTreePits() { return KIT2 && ({ ...PLACE_FALLBACK, ...(manifest?.placement || {}) }).tree_pits; }

// 国槐 young street tree, 运城园林绿化服务中心 2024 补栽 spec: 胸径 15 cm (r 0.075 m at 1.3 m), 分枝点 2.8 m, 冠幅 3 m
export const GUOHUAI = { trunk: { height: 3.4, r0: 0.09, taper: 0.42, flare: 0.03, forkH: 2.8, limbs: 4, limbEl: 0.95, limbLen: 0.75, limbR: 0.05, twigs: 3 },
  crown: { cards: 56, cy: 4.15, rx: 1.5, ry: 1.3, seed: 29, spread: 0.5, size: [0.8, 0.4] }, colour: [0.27, 0.42, 0.2] };   // HSL 【估】 summer 国槐 dark green
export function leafCard(size = 128, seed = 41, cov = null) {   // own procedural compound-leaf card (国槐 small ovate leaflets), luminance only
  const cv = document.createElement('canvas'); cv.width = cv.height = size; const g = cv.getContext('2d'); let s = seed; const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  g.clearRect(0, 0, size, size);
  for (let k = 0; k < 260; k++) { const a = r() * 6.283, d = Math.pow(r(), 0.6) * size * 0.42, x = size / 2 + Math.cos(a) * d, y = size / 2 + Math.sin(a) * d, L = (150 + r() * 100) | 0;
    g.save(); g.translate(x, y); g.rotate(r() * 6.283); g.fillStyle = `rgb(${(L * 0.92) | 0},${L},${(L * 0.8) | 0})`; g.beginPath(); g.ellipse(0, 0, size * 0.03, size * 0.016, 0, 0, 6.283); g.fill(); g.restore(); }
  if (cov) return cov(cv, 0.5);   // L20 gate: coverage-preserving mips + un-premultiplied colour (grass.js) — plain mips gave grey card quads + dark fringe
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}
// trees [[x, y, z, yaw]] → Group of 600 m cells (THREE.LOD: shown to 400 m + cell radius, kit tree LOD), 2 draws per cell
export function kitTrees(list, V, cov = null) {
  const grp = new THREE.Group(); grp.name = 'kit2-trees'; if (!list.length) return { grp, stats: { trees: 0, draws: 0, tris: 0 } };
  const USE_T2 = typeof location !== 'undefined' && new URLSearchParams(location.search).get('tree2') === '1';
  let TK, crown, crownMat;
  if (USE_T2) {
    const sk = tree2Skeleton(); TK = { geo: sk.geo, tips: sk.tips };
    crown = sprigCrown(sk);
    crownMat = new THREE.MeshStandardMaterial({ map: sprigAtlas(cov), alphaTest: 0.42, alphaToCoverage: true, side: THREE.DoubleSide, roughness: 0.82, vertexColors: true });
  } else {
    const T = { ...V.M2.trunk, ...GUOHUAI.trunk }, C = GUOHUAI.crown; TK = V.treeTrunk(T);
    crown = V.leafCrownLobed(TK.tips, C.cards, C.cy, C.rx, C.ry, C.seed, V.M2.crown.tint, V.M2.crown.bright, C.spread, C.size);
    crownMat = new THREE.MeshStandardMaterial({ map: leafCard(128, 41, cov), alphaTest: 0.5, alphaToCoverage: true, side: THREE.DoubleSide, roughness: 0.85, vertexColors: true });
  }
  const trunkMat = new THREE.MeshStandardMaterial({ color: V.M2.bark.color, roughness: 0.9 }); V.barkDetail(trunkMat, V.M2.bark);
  const cells = new Map(); for (const t of list) { const k = Math.floor(t[0] / 600) + "," + Math.floor(t[2] / 600); if (!cells.has(k)) cells.set(k, []); cells.get(k).push(t); }
  const M = new THREE.Matrix4(), q = new THREE.Quaternion(), Y = new THREE.Vector3(0, 1, 0), p = new THREE.Vector3(), sc = new THREE.Vector3(), col = new THREE.Color();
  let seed = 7; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647); const st = { trees: list.length, draws: 0, tris: 0, cells: cells.size };
  const triOf = (g) => (g.index ? g.index.count : g.attributes.position.count) / 3;
  for (const ts of cells.values()) {
    const cx = ts.reduce((a, t) => a + t[0], 0) / ts.length, cy = ts.reduce((a, t) => a + t[1], 0) / ts.length, cz = ts.reduce((a, t) => a + t[2], 0) / ts.length;
    const lod = new THREE.LOD(); lod.position.set(cx, cy, cz); lod.name = 'kit2-trees-cell'; const g = new THREE.Group();
    const imT = new THREE.InstancedMesh(TK.geo, trunkMat, ts.length), imC = new THREE.InstancedMesh(crown, crownMat, ts.length);
    ts.forEach(([x, y, z, yaw], i) => { const s = 0.92 + rnd() * 0.16; q.setFromAxisAngle(Y, yaw + rnd() * 6.283); M.compose(p.set(x - cx, y - cy, z - cz), q, sc.set(s, s, s));
      imT.setMatrixAt(i, M); imC.setMatrixAt(i, M); const [hh, ss, ll] = GUOHUAI.colour; imC.setColorAt(i, col.setHSL(hh + (rnd() - 0.5) * 0.03, ss, ll * (0.9 + rnd() * 0.2))); });
    for (const im of [imT, imC]) { im.computeBoundingSphere(); im.castShadow = true; im.receiveShadow = true; g.add(im); st.draws++; st.tris += triOf(im.geometry) * ts.length; }
    const rad = Math.max(...ts.map(t => Math.hypot(t[0] - cx, t[2] - cz)));
    lod.addLevel(g, 0); lod.addLevel(new THREE.Object3D(), 400 + rad); grp.add(lod);
  }
  st.triEach = triOf(TK.geo) + triOf(crown); return { grp, stats: st };
}
// lamps + trees for every kit carriageway (built once; independent of the per-segment prop budget). H = heightAt.
// FurnKit / ITEMS come from furniture.js, V = vegetation.js exports, G = streetkit { resample, frames, layout } (no import cycles).
// PR #125: S05–S10 ways whose streetlamps are owned by street_corridors.js (avoid doubled grey cobra poles).
const CORRIDOR_LAMP_OWNED = new Set([
  'way/376406467', 'way/1178243960',
  'way/141301317', 'way/376240222',
  'way/295324741', 'way/1180001725',
  'way/392016319', 'way/483338291',
  'way/483897907', 'way/848211001',
  'way/483894468', 'way/483894511', 'way/483894523',
  'way/296015828', 'way/483894466', 'way/483894517',
  'way/804016833', 'way/804016832', 'way/1037888507',
  'way/141301345', 'way/484226005', 'way/357208506', 'way/1178733946', 'way/215305019',
  'way/296015846', 'way/296015824', 'way/296015825', 'way/296015826',
  'way/376237682', 'way/483337318', 'way/1037863390',
  'way/1183483329', 'way/1183483330', 'way/473467137',
  'way/484225997', 'way/484226008',
]);
const _corridorLampsOn = () => !(typeof location !== 'undefined' && (new URLSearchParams(location.search).get('scorridor') === '0' || new URLSearchParams(location.search).get('mapfix') === '0'));

export function kitStreetLife(root, K, H, { FurnKit, V, G, cov = null }) {
  if (!KIT2) return null;
  const P = { ...PLACE_FALLBACK, ...(manifest?.placement || {}) }, fk = new FurnKit({ name: 'kit2-lamps' }), trees = [], per = {};
  const dedupCorridor = _corridorLampsOn();
  for (const r of K) {
    const pts = G.resample(r.p, 2), F = G.frames(pts), Ly = G.layout(r, pts.length), top = 0.04 + r.w / 1000 + 0.15 + 0.008, pl = kitPlan(r, pts, F, Ly);
    const A = { ...ARCH_FALLBACK, ...(manifest?.archetypes?.[pl.arch] || {}) };
    const id = { cobra: fk.item('cobra', { h: A.lamp_h }), double: fk.item('cobra', { h: A.lamp_h, double: true }), garden: fk.item('cobra', { h: A.lamp_h, arm: P.garden_arm }) };
    if (!(dedupCorridor && CORRIDOR_LAMP_OWNED.has(r.id))) {
      for (const [k, x, z, yaw] of pl.lamps) fk.add(id[k], x, H(x, z) + top, z, yaw);
    }
    for (const [x, z, yaw] of pl.trees) trees.push([x, H(x, z) + top, z, yaw]);
    per[r.id] = { arch: pl.arch, lamps: (dedupCorridor && CORRIDOR_LAMP_OWNED.has(r.id)) ? 0 : pl.lamps.length, trees: pl.trees.length };
  }
  const lg = new THREE.Group(); lg.name = 'kit2-lamps'; const ls = fk.build(lg); root.add(lg);
  if (PROPD) { const L = window.__yhLighting; if (L) { const tk = () => { fk.night(L.su?.sunPosition?.value); requestAnimationFrame(tk); }; tk(); } }   // det-prop-1 R2: kit lamps glow at night
  const { grp, stats } = kitTrees(trees, V, cov); root.add(grp);
  const out = { lamps: ls, trees: stats, per };
  if (typeof window !== 'undefined') window.__kitv = { ...(window.__kitv || {}), life: out };
  return out;
}
