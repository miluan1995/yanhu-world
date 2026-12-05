// modules/signs.js — M3 road furniture, part 2 (module-m3 r3, user 12-05 14:56 「道路护栏 + 路标 先做」). Own code, MIT like the repo.
// Guardrails and traffic signs as FurnKit items (same instancing / chunked LOD as modules/furniture.js; register with registerSigns()).
// Dimensions from the standards (numbers only; 【估】 where a value is a typical product size, not a clause):
//   W-beam (波形梁) guardrail — JTG D81 / GB/T 31439.1 Gr-B class: beam 310 × 85 mm (3 mm), post Ø114 × 4.5 mm every 4 m, 196 × 178 mm
//     blockout, beam centre 0.60 m above the edge (top ≈ 0.75 m), beam length 4.32 m (4 m effective), galvanised.
//   city median / pedestrian isolation railing (市政隔离护栏) — measured proportions from a local 解放路 photo (numbers only): square
//     posts with gold ball caps on black weighted frustum bases, top / second / bottom rails, ornamental band between the top two rails,
//     dense pickets; champagne finish (overcast sRGB ≈ 160/155/125 → albedo c9bf92), bases ≈ 44484a, caps ≈ d9a94e. Height 1.1 m,
//     panel 2.5 m, pickets 0.125 m 【估 product sizes】.
//   signs — GB 5768.2-2009: warning = equilateral triangle, yellow ground, black border + symbol, side 0.9 m (urban ≤ 60 km/h);
//     prohibitory = white disc, red ring (≈ 0.1 D) + red bar, Ø 0.8 m; speed limit = prohibitory ring + black numerals; mandatory =
//     blue disc + white symbol, Ø 0.8 m; guide (指路) = blue rectangle (green on expressways, brown for tourist sites), white border
//     and legend. Single-column post Ø 89 mm, panel lower edge ≥ 2.0 m over a footway; cantilever (F) post Ø 273 mm, arm over the
//     lanes, clearance ≥ 5.0 m 【估 5.5 m used】. Legends are generic glyph blocks (no real place names, nothing copied from photos).
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { ITEMS, FURN } from './furniture.js';

const ni = (g) => (g.index ? g.toNonIndexed() : g);
const merge = (gs) => { const g = mergeGeometries(gs.map(ni).map(q => { q = q.clone(); q.deleteAttribute('uv'); q.deleteAttribute('normal'); return q; })); g.computeVertexNormals(); return g; };   // parts carry no uv (only sign faces do)
const box = (w, h, d, x = 0, y = 0, z = 0) => { const g = new THREE.BoxGeometry(w, h, d); g.translate(x, y, z); return g; };
const cyl = (r0, r1, h, n, x = 0, y = 0, z = 0) => { const g = new THREE.CylinderGeometry(r0, r1, h, n); g.translate(x, y, z); return g; };
const tint = (g, hex) => { g = ni(g); const c = new THREE.Color(hex), n = g.attributes.position.count, a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { a[i * 3] = c.r; a[i * 3 + 1] = c.g; a[i * 3 + 2] = c.b; } g.setAttribute('color', new THREE.BufferAttribute(a, 3)); return g; };

export const SIGNS = {
  wbeam: { post: 0.114, sp: 4.0, beamW: 0.31, beamD: 0.085, yC: 0.6, postH: 1.25, block: [0.178, 0.196] },
  median: { h: 1.1, len: 2.5, post: 0.08, pick: 0.125, base: [0.5, 0.18, 0.3], col: 0xc9bf92, baseCol: 0x44484a, cap: 0xd9a94e },
  // GB 5768 colours (sRGB, 【估】 from the standard's chromaticity boxes)
  col: { red: 0xc4161c, yellow: 0xf5c400, blue: 0x0a4ea2, green: 0x00804a, brown: 0x7a3e1d, white: 0xf2f2f0, black: 0x111111, pole: 0x9a9da0, back: 0x8c8f92 },
  warnSide: 0.9, disc: 0.8, guidePost: [1.2, 0.8], guideF: [4.0, 2.2],   // single-post guide panel 1.2 × 0.8 m 【估】 (larger guide panels go on F / gantry supports)
};

// ---------- guardrails (bay along +z, unit length, scale.z = bay length) ----------
function wBeam(P = SIGNS.wbeam) {   // one post at z = 0 + blockout + the W profile beam to the next post; traffic face −x
  const prof = new THREE.Shape(); const w = P.beamW, d = P.beamD;   // W profile (two crests) in the x–y plane, extruded along z
  const pts = [[0, -w / 2], [-d, -w / 2 + 0.03], [-d, -w / 2 + 0.11], [-d * 0.35, -0.02], [-d * 0.35, 0.02], [-d, w / 2 - 0.11], [-d, w / 2 - 0.03], [0, w / 2]];
  prof.moveTo(pts[0][0], pts[0][1]); for (const [x, y] of pts.slice(1)) prof.lineTo(x, y); for (const [x, y] of pts.slice().reverse()) prof.lineTo(x + 0.004, y);
  const beam = new THREE.ExtrudeGeometry(prof, { depth: 1, bevelEnabled: false }); beam.translate(-P.block[0] - P.post / 2, P.yC, 0);
  const post = cyl(P.post / 2, P.post / 2, P.postH, 10, 0, P.postH / 2 - 0.0, 0), cap = cyl(P.post / 2 + 0.004, P.post / 2 + 0.004, 0.02, 10, 0, P.postH, 0);
  const blk = box(P.block[0], P.block[1], 0.12, -P.post / 2 - P.block[0] / 2, P.yC, 0);
  const hi = merge([tint(beam, 0xb8bcbf), tint(post, 0xa9adb0), tint(cap, 0xa9adb0), tint(blk, 0xa9adb0)]);
  const lo = merge([tint(box(d, w, 1, -P.block[0] - P.post / 2 - d / 2, P.yC, 0.5), 0xb8bcbf), tint(box(P.post, P.postH, P.post, 0, P.postH / 2, 0), 0xa9adb0)]);
  return { hi: [[hi, 'steelVC']], lo: [[lo, 'steelVC']], lod: [120, 1200] };
}
function medianRail(P = SIGNS.median) {   // one post + base + cap at z = 0 and the panel to the next post (unit length after scale)
  const L = P.len, h = P.h, b0 = P.base[1], parts = [], C = P.col;
  const base = new THREE.CylinderGeometry(P.base[0] * 0.32, P.base[0] * 0.55, b0, 4); base.rotateY(Math.PI / 4); base.scale(1, 1, P.base[2] / P.base[0]); base.translate(0, b0 / 2, 0);
  parts.push(tint(base, P.baseCol), tint(box(P.post, h, P.post, 0, b0 + h / 2, 0), C), tint(new THREE.SphereGeometry(0.05, 8, 5).translate(0, b0 + h + 0.05, 0), P.cap));
  for (const y of [h - 0.03, h - 0.2, 0.12]) parts.push(tint(box(0.03, 0.04, L, 0, b0 + y, L / 2), C));
  for (let z = P.pick; z < L - 1e-3; z += P.pick) { parts.push(tint(box(0.016, h - 0.37, 0.016, 0, b0 + 0.12 + (h - 0.37) / 2, z), C)); parts.push(tint(box(0.012, 0.08, 0.06, 0, b0 + h - 0.115, z - P.pick / 2), C)); }
  const hi = merge(parts); hi.scale(1, 1, 1 / L);
  const lo = merge([tint(box(0.3, b0, 0.3, 0, b0 / 2, 0), P.baseCol), tint(box(P.post, h, P.post, 0, b0 + h / 2, 0), C), tint(box(0.02, h - 0.1, L, 0, b0 + h / 2, L / 2), C)]); lo.scale(1, 1, 1 / L);
  return { hi: [[hi, 'paintVC']], lo: [[lo, 'paintVC']], lod: FURN.lod.fence };
}

// ---------- sign faces (procedural canvas, GB 5768 layout; generic legends) ----------
const TEX = {};
function face(kind) {
  if (TEX[kind] !== undefined) return TEX[kind];
  if (typeof document === 'undefined') return (TEX[kind] = null);
  const C = SIGNS.col, hex = (c) => '#' + c.toString(16).padStart(6, '0'), cv = document.createElement('canvas'), W = 256; cv.width = W; cv.height = kind.startsWith('guide') || kind === 'tour' ? 154 : W;
  const g = cv.getContext('2d'), H = cv.height; g.fillStyle = hex(C.back); g.fillRect(0, 0, W, H);
  if (kind === 'warn') { const tri = (m, c) => { g.fillStyle = c; g.beginPath(); g.moveTo(W / 2, m * 0.866 + 6); g.lineTo(W - m, H - m * 0.5 - 20); g.lineTo(m, H - m * 0.5 - 20); g.closePath(); g.fill(); };
    tri(2, hex(C.black)); tri(16, hex(C.yellow)); g.fillStyle = hex(C.black); g.fillRect(W / 2 - 9, 96, 18, 62); g.fillRect(W / 2 - 9, 170, 18, 18); }   // generic "!" (注意危险)
  else if (kind === 'prohib' || kind === 'speed') { g.fillStyle = hex(C.red); g.beginPath(); g.arc(W / 2, H / 2, W / 2 - 2, 0, 7); g.fill(); g.fillStyle = hex(C.white); g.beginPath(); g.arc(W / 2, H / 2, W / 2 - 28, 0, 7); g.fill();
    if (kind === 'speed') { g.fillStyle = hex(C.black); g.font = 'bold 112px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('40', W / 2, H / 2 + 6); }   // a limit value, not copied from any photo
    else { g.save(); g.translate(W / 2, H / 2); g.rotate(-Math.PI / 4); g.fillStyle = hex(C.red); g.fillRect(-W / 2 + 30, -14, W - 60, 28); g.restore(); } }
  else if (kind === 'mand') { g.fillStyle = hex(C.blue); g.beginPath(); g.arc(W / 2, H / 2, W / 2 - 2, 0, 7); g.fill(); g.fillStyle = hex(C.white);
    g.fillRect(W / 2 - 14, 92, 28, 110); g.beginPath(); g.moveTo(W / 2, 46); g.lineTo(W / 2 + 46, 100); g.lineTo(W / 2 - 46, 100); g.closePath(); g.fill(); }   // 直行
  else { const bg = kind === 'guideG' ? C.green : kind === 'tour' ? C.brown : C.blue; g.fillStyle = hex(bg); g.fillRect(0, 0, W, H); g.strokeStyle = hex(C.white); g.lineWidth = 5; g.strokeRect(7, 7, W - 14, H - 14);
    g.fillStyle = hex(C.white); for (const [x, y, w] of [[24, 30, 92], [150, 30, 80], [24, 100, 70], [150, 100, 86]]) for (let k = 0; k < w; k += 24) g.fillRect(x + k, y, 18, 22);   // legend blocks (no real text)
    g.fillRect(W / 2 - 4, 30, 8, 92); g.beginPath(); g.moveTo(W / 2, 20); g.lineTo(W / 2 + 14, 40); g.lineTo(W / 2 - 14, 40); g.closePath(); g.fill(); }
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return (TEX[kind] = t);
}
const SHAPE = { warn: 'tri', prohib: 'disc', speed: 'disc', mand: 'disc', guide: 'rect', guideG: 'rect', tour: 'rect' };
function panel(kind, size) {   // face toward −x, lower edge at y = 0; uv on the face; back face plain
  const s = SHAPE[kind]; let g;
  if (s === 'disc') g = new THREE.CircleGeometry(size / 2, 28).translate(0, size / 2, 0);
  else if (s === 'tri') { g = new THREE.BufferGeometry(); const a = size, hgt = a * 0.866;
    g.setAttribute('position', new THREE.Float32BufferAttribute([-a / 2, 0, 0, a / 2, 0, 0, 0, hgt, 0], 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute([0.04, 0.08, 0.96, 0.08, 0.5, 0.97], 2)); g.computeVertexNormals(); }
  else g = new THREE.PlaneGeometry(size[0], size[1]).translate(0, size[1] / 2, 0);
  g.rotateY(-Math.PI / 2); g.translate(-0.03, 0, 0);   // plane normal +z → −x
  const back = g.clone(); back.rotateY(Math.PI); back.translate(-0.06, 0, 0); back.deleteAttribute('uv');
  return { face: g, back };
}
// sign on a single column: panel lower edge at `y0` (2.0 m GB 5768 footway minimum, 2.2 used 【估】)
function signPost(kind = 'prohib', { y0 = 2.2 } = {}) {
  const size = SHAPE[kind] === 'tri' ? SIGNS.warnSide : SHAPE[kind] === 'disc' ? SIGNS.disc : SIGNS.guidePost, top = y0 + (Array.isArray(size) ? size[1] : SHAPE[kind] === 'tri' ? size * 0.866 : size);
  const { face: f, back } = panel(kind, size); f.translate(0, y0, 0); back.translate(0, y0, 0);
  const pole = merge([cyl(0.0445, 0.0445, top + 0.05, 10, 0.03, (top + 0.05) / 2, 0), cyl(0.05, 0.05, 0.01, 10, 0.03, top + 0.055, 0)]);
  return { hi: [[f, 'sign_' + kind], [merge([pole, back]), 'signPole']], lo: [[f, 'sign_' + kind], [box(0.06, top, 0.06, 0.03, top / 2, 0), 'signPole']], lod: FURN.lod.small, kinds: [kind] };
}
// cantilever (F) guide sign: Ø273 post at the kerb, arm along −x over the lanes, guide panel 4.0 × 2.2 m, clearance 5.5 m 【估】
function signF(kind = 'guide', { arm = 6.0, clr = 5.5 } = {}) {
  const [w, h] = SIGNS.guideF, { face: f, back } = panel(kind, [w, h]);
  const rot = (g) => { g.rotateY(-Math.PI / 2); return g; };   // face (−x) → −z: the panel spans the arm and faces traffic coming along −z
  rot(f); rot(back); f.translate(-arm + w / 2 + 0.3, clr, 0); back.translate(-arm + w / 2 + 0.3, clr, 0);
  const H = clr + h + 0.3, pole = cyl(0.1365, 0.1365, H, 14, 0, H / 2, 0), arms = [box(arm, 0.2, 0.2, -arm / 2, clr + h * 0.8, 0.12), box(arm, 0.16, 0.16, -arm / 2, clr + h * 0.2, 0.12)];
  const flange = cyl(0.3, 0.3, 0.04, 14, 0, 0.02, 0);
  return { hi: [[f, 'sign_' + kind], [merge([pole, ...arms, flange, back]), 'signPole']], lo: [[f, 'sign_' + kind], [merge([box(0.27, H, 0.27, 0, H / 2, 0), box(arm, 0.2, 0.2, -arm / 2, clr + h / 2, 0.12)]), 'signPole']], lod: FURN.lod.lamp, kinds: [kind] };
}

// register the items + materials on the shared kit tables (call once before kit.item('wbeam' | 'median' | 'signpost' | 'signF'))
export function registerSigns(kit) {
  Object.assign(ITEMS, { wbeam: wBeam, median: medianRail, signpost: (o = {}) => signPost(o.kind, o), signF: (o = {}) => signF(o.kind, o) });
  const S = (c, r, m = 0, x = {}) => new THREE.MeshStandardMaterial({ color: c, roughness: r, metalness: m, ...x });
  const M = kit.mats; M.steelVC = S(0xffffff, 0.42, 0.75, { vertexColors: true }); M.paintVC = S(0xffffff, 0.5, 0.25, { vertexColors: true }); M.signPole = S(SIGNS.col.pole, 0.45, 0.6);
  for (const k of Object.keys(SHAPE)) M['sign_' + k] = S(0xffffff, 0.35, 0, { map: face(k), side: THREE.FrontSide });   // retro-reflective sheeting ≈ semi-gloss 【估】
  return kit;
}
