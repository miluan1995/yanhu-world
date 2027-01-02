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
import { ITEMS, FURN, FurnKit, polyFrame, along } from './furniture.js';
import { evalSignalState } from './transit_sim.js';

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
const GUIDE_LEGENDS = {
  guide_1: { top: '↑ 解放路 · 南风广场', left: '← 红旗西街', right: '红旗东街 →' },
  guide_2: { top: '↑ 盐湖大道 · 池神庙', left: '← 盬街', right: '鼓楼 →' },
  guide_3: { top: '↑ 禹都大道 · 运城北站', left: '← 人民路', right: '槐东路 →' },
  guide_4: { top: '↑ 河东东街 · 博物馆', left: '← 运城站', right: '机场 →' },
};
function drawGuideCanvas(leg) {
  if (typeof document === 'undefined') return null;
  const C = SIGNS.col, hex = (c) => '#' + c.toString(16).padStart(6, '0');
  const W = 512, H = 308;
  const cv = document.createElement('canvas');
  cv.width = W; cv.height = H;
  const g = cv.getContext('2d');
  g.fillStyle = hex(C.blue); g.fillRect(0, 0, W, H);
  g.strokeStyle = hex(C.white); g.lineWidth = 9; g.strokeRect(12, 12, W - 24, H - 24);
  g.fillStyle = 'rgba(255,255,255,0.48)'; g.fillRect(28, H * 0.48, W - 56, 3);
  g.fillStyle = hex(C.white);
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.font = 'bold 42px "Microsoft YaHei", "SimHei", sans-serif';
  const topTxt = leg.top || (leg.straight ? `↑ ${leg.straight}` : '↑ 前方主干道');
  g.fillText(topTxt, W * 0.5, H * 0.27, W - 48);
  g.font = 'bold 34px "Microsoft YaHei", "SimHei", sans-serif';
  g.textAlign = 'left';
  const leftTxt = leg.left || (leg.leftName ? `← ${leg.leftName}` : '');
  if (leftTxt) g.fillText(leftTxt, 34, H * 0.72, W * 0.44);
  g.textAlign = 'right';
  const rightTxt = leg.right || (leg.rightName ? `${leg.rightName} →` : '');
  if (rightTxt) g.fillText(rightTxt, W - 34, H * 0.72, W * 0.44);
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}
export function createDynamicGuideTex({ straight = '', left = '', right = '' } = {}) {
  const key = `dyn_guide|${straight}|${left}|${right}`;
  if (TEX[key] !== undefined) return TEX[key];
  const tex = drawGuideCanvas({
    top: straight ? `↑ ${straight}` : '↑ 前方主干道',
    left: left ? `← ${left}` : '',
    right: right ? `${right} →` : '',
  });
  TEX[key] = tex;
  return tex;
}
function face(kind) {
  if (TEX[kind] !== undefined) return TEX[kind];
  if (typeof document === 'undefined') return (TEX[kind] = null);
  const C = SIGNS.col, hex = (c) => '#' + c.toString(16).padStart(6, '0'), cv = document.createElement('canvas');
  const isGuide = kind.startsWith('guide') || kind === 'tour';
  const W = isGuide ? 512 : 256;
  cv.width = W; cv.height = isGuide ? 308 : W;
  const g = cv.getContext('2d'), H = cv.height; g.fillStyle = hex(C.back); g.fillRect(0, 0, W, H);
  if (kind === 'warn') { const tri = (m, c) => { g.fillStyle = c; g.beginPath(); g.moveTo(W / 2, m * 0.866 + 6); g.lineTo(W - m, H - m * 0.5 - 20); g.lineTo(m, H - m * 0.5 - 20); g.closePath(); g.fill(); };
    tri(2, hex(C.black)); tri(16, hex(C.yellow)); g.fillStyle = hex(C.black); g.fillRect(W / 2 - 9, 96, 18, 62); g.fillRect(W / 2 - 9, 170, 18, 18); }   // generic "!" (注意危险)
  else if (kind === 'prohib' || kind === 'speed') { g.fillStyle = hex(C.red); g.beginPath(); g.arc(W / 2, H / 2, W / 2 - 2, 0, 7); g.fill(); g.fillStyle = hex(C.white); g.beginPath(); g.arc(W / 2, H / 2, W / 2 - 28, 0, 7); g.fill();
    if (kind === 'speed') { g.fillStyle = hex(C.black); g.font = 'bold 112px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('40', W / 2, H / 2 + 6); }   // a limit value, not copied from any photo
    else { g.save(); g.translate(W / 2, H / 2); g.rotate(-Math.PI / 4); g.fillStyle = hex(C.red); g.fillRect(-W / 2 + 30, -14, W - 60, 28); g.restore(); } }
  else if (kind === 'mand') { g.fillStyle = hex(C.blue); g.beginPath(); g.arc(W / 2, H / 2, W / 2 - 2, 0, 7); g.fill(); g.fillStyle = hex(C.white);
    g.fillRect(W / 2 - 14, 92, 28, 110); g.beginPath(); g.moveTo(W / 2, 46); g.lineTo(W / 2 + 46, 100); g.lineTo(W / 2 - 46, 100); g.closePath(); g.fill(); }   // 直行
  else if (GUIDE_LEGENDS[kind]) {
    const t = drawGuideCanvas(GUIDE_LEGENDS[kind]);
    return (TEX[kind] = t);
  }
  else { const bg = kind === 'guideG' ? C.green : kind === 'tour' ? C.brown : C.blue; g.fillStyle = hex(bg); g.fillRect(0, 0, W, H); g.strokeStyle = hex(C.white); g.lineWidth = 8; g.strokeRect(14, 14, W - 28, H - 28);
    g.fillStyle = hex(C.white); for (const [x, y, w] of [[48, 60, 184], [300, 60, 160], [48, 200, 140], [300, 200, 172]]) for (let k = 0; k < w; k += 48) g.fillRect(x + k, y, 36, 44);
    g.fillRect(W / 2 - 8, 60, 16, 184); g.beginPath(); g.moveTo(W / 2, 40); g.lineTo(W / 2 + 28, 80); g.lineTo(W / 2 - 28, 80); g.closePath(); g.fill(); }
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return (TEX[kind] = t);
}
const SHAPE = { warn: 'tri', prohib: 'disc', speed: 'disc', mand: 'disc', guide: 'rect', guideG: 'rect', tour: 'rect', guide_1: 'rect', guide_2: 'rect', guide_3: 'rect', guide_4: 'rect' };
function panel(kind, size) {   // face toward −x, lower edge at y = 0; uv on the face; back face plain
  const s = SHAPE[kind] || 'rect'; let g;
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
// When placed on right kerb with rotY = atan2(-rz, rx), local -X points over road and local +Z faces incoming traffic (-tx, -tz).
export function signF(kind = 'guide', { arm = 6.0, clr = 5.5, faceTraffic = false } = {}) {
  const [w, h] = SIGNS.guideF;
  const shouldFaceTraffic = faceTraffic || /^dyn_guide_/.test(kind) || /^guide_\d/.test(kind);
  let f, back;
  if (shouldFaceTraffic) {
    f = new THREE.PlaneGeometry(w, h).translate(-arm + w / 2 + 0.3, clr + h / 2, 0.14);
    back = new THREE.PlaneGeometry(w, h);
    back.rotateY(Math.PI);
    back.translate(-arm + w / 2 + 0.3, clr + h / 2, 0.08);
    back.deleteAttribute('uv');
  } else {
    ({ face: f, back } = panel(kind, [w, h]));
    f.rotateY(-Math.PI / 2); back.rotateY(-Math.PI / 2);
    f.translate(-arm + w / 2 + 0.3, clr, 0); back.translate(-arm + w / 2 + 0.3, clr, 0);
  }
  const H = clr + h + 0.3, pole = cyl(0.1365, 0.1365, H, 14, 0, H / 2, 0), arms = [box(arm, 0.2, 0.2, -arm / 2, clr + h * 0.8, 0.0), box(arm, 0.16, 0.16, -arm / 2, clr + h * 0.2, 0.0)];
  const flange = cyl(0.3, 0.3, 0.04, 14, 0, 0.02, 0);
  return { hi: [[f, 'sign_' + kind], [merge([pole, ...arms, flange, back]), 'signPole']], lo: [[f, 'sign_' + kind], [merge([box(0.27, H, 0.27, 0, H / 2, 0), box(arm, 0.2, 0.2, -arm / 2, clr + h / 2, 0.0)]), 'signPole']], lod: FURN.lod.lamp, kinds: [kind] };
}

function cleanRoadName(n) {
  return String(n || '').replace(/辅路$/, '').trim();
}
function segIntersect2D(a, b, c, d) {
  const rx = b[0] - a[0], rz = b[1] - a[1], sx = d[0] - c[0], sz = d[1] - c[1];
  const den = rx * sz - rz * sx;
  if (Math.abs(den) < 1e-9) return null;
  const qx = c[0] - a[0], qz = c[1] - a[1];
  const t = (qx * sz - qz * sx) / den;
  const u = (qx * rz - qz * rx) / den;
  if (t >= 0 && t <= 1 && u >= 0 && u <= 1) {
    return { x: a[0] + t * rx, z: a[1] + t * rz, sin: Math.abs(den) / ((Math.hypot(rx, rz) * Math.hypot(sx, sz)) || 1) };
  }
  return null;
}
/** Pure topology extractor: finds unique named arterial intersections and per-approach guide legends. */
export function extractNamedIntersections(roads, { minCrossSin = 0.42, dedupeDist = 52 } = {}) {
  const VALID = new Set(['trunk', 'primary', 'secondary', 'tertiary']);
  const art = (roads || []).filter(r => r && VALID.has(r.c) && r.n && Array.isArray(r.p) && r.p.length >= 2);
  const rawPts = [];

  for (let i = 0; i < art.length; i++) {
    const A = art[i];
    const nA = cleanRoadName(A.n);
    if (!nA) continue;
    for (let j = i + 1; j < art.length; j++) {
      const B = art[j];
      const nB = cleanRoadName(B.n);
      if (!nB || nA === nB) continue;
      let hit = null;
      for (let ia = 0; ia + 1 < A.p.length && !hit; ia++) {
        for (let ib = 0; ib + 1 < B.p.length; ib++) {
          const p = segIntersect2D(A.p[ia], A.p[ia + 1], B.p[ib], B.p[ib + 1]);
          if (p && p.sin >= minCrossSin) { hit = p; break; }
        }
      }
      if (!hit) {
        // Endpoint T-junction fallback (within 10 m)
        for (const endA of [A.p[0], A.p[A.p.length - 1]]) {
          const [d, qx, qz] = nearest(endA, [B]);
          if (d <= 10) { hit = { x: qx, z: qz, sin: 1 }; break; }
        }
      }
      if (hit) rawPts.push({ cx: hit.x, cz: hit.z, names: new Set([nA, nB]) });
    }
  }

  // Cluster intersections within dedupeDist
  const clusters = [];
  for (const pt of rawPts) {
    let cl = clusters.find(c => Math.hypot(c.cx - pt.cx, c.cz - pt.cz) < dedupeDist);
    if (!cl) {
      cl = { cx: pt.cx, cz: pt.cz, sumX: pt.cx, sumZ: pt.cz, count: 1, names: new Set(pt.names), approaches: [] };
      clusters.push(cl);
    } else {
      cl.sumX += pt.cx; cl.sumZ += pt.cz; cl.count++;
      cl.cx = cl.sumX / cl.count; cl.cz = cl.sumZ / cl.count;
      for (const nm of pt.names) cl.names.add(nm);
    }
  }

  // Build incoming approach vectors (pointing toward junction center)
  for (const cl of clusters) {
    const seenDir = [];
    for (const r of art) {
      const rName = cleanRoadName(r.n);
      const [d, qx, qz] = nearest([cl.cx, cl.cz], [r]);
      if (d > 26) continue;
      // Check both directions departing from (qx, qz) along polyline
      const pts = r.p;
      let bi = 0, bd = 1e18;
      for (let k = 0; k + 1 < pts.length; k++) {
        const [dk] = nearest([qx, qz], [{ p: [pts[k], pts[k + 1]] }]);
        if (dk < bd) { bd = dk; bi = k; }
      }
      const p0 = pts[bi], p1 = pts[Math.min(pts.length - 1, bi + 1)];
      const L = Math.hypot(p1[0] - p0[0], p1[1] - p0[1]) || 1;
      const ux = (p1[0] - p0[0]) / L, uz = (p1[1] - p0[1]) / L;
      const hw = Number((r.pw ?? r.w) || 10) * 0.5;
      // For one-way roads, ONLY accept legal incoming travel heading (+ux, +uz) so right kerb is always outer sidewalk
      const candDirs = r.oneway ? [[-ux, -uz]] : [[ux, uz], [-ux, -uz]];
      for (const [ox, oz] of candDirs) {
        // Incoming direction toward junction is (-ox, -oz)
        const tx = -ox, tz = -oz;
        const ang = Math.atan2(tz, tx);
        if (seenDir.some(a => Math.abs(Math.atan2(Math.sin(ang - a), Math.cos(ang - a))) < 0.55)) continue;
        const ax = qx + ox * 32, az = qz + oz * 32;
        // Confirm road actually extends >= 28 m out along (ox, oz)
        const [dExt] = nearest([ax, az], [r]);
        if (dExt > 12) continue;
        seenDir.push(ang);
        cl.approaches.push({ roadId: r.id, roadName: rName, roadW: hw * 2, hw, x: qx, z: qz, outX: ox, outZ: oz, tx, tz, oneway: !!r.oneway });
      }
    }
    // Resolve left/right/straight road names for each incoming approach (including cross-road names from cluster)
    for (const ap of cl.approaches) {
      const rx = -ap.tz, rz = ap.tx; // right-hand vector of incoming travel
      let straight = ap.roadName, left = '', right = '';
      for (const other of cl.approaches) {
        if (other === ap) continue;
        const dotFwd = other.outX * ap.tx + other.outZ * ap.tz;
        const dotRgt = other.outX * rx + other.outZ * rz;
        if (dotFwd > 0.72) straight = other.roadName;
        else if (dotRgt < -0.55) left = other.roadName;
        else if (dotRgt > 0.55) right = other.roadName;
      }
      // Also inspect raw cross-road segments at the cluster when one-way filtering pruned an outgoing branch
      for (const r of art) {
        const rn = cleanRoadName(r.n);
        if (!rn || rn === ap.roadName) continue;
        const [d, qx, qz] = nearest([cl.cx, cl.cz], [r]);
        if (d > 26) continue;
        for (const endP of [r.p[0], r.p[r.p.length - 1]]) {
          const ex = endP[0] - qx, ez = endP[1] - qz, el = Math.hypot(ex, ez);
          if (el < 20) continue;
          const dotFwd = (ex / el) * ap.tx + (ez / el) * ap.tz;
          const dotRgt = (ex / el) * rx + (ez / el) * rz;
          if (!straight && dotFwd > 0.72) straight = rn;
          else if (!left && dotRgt < -0.55) left = rn;
          else if (!right && dotRgt > 0.55) right = rn;
        }
      }
      if (!left && !right) {
        const alt = [...cl.names].find(n => n !== ap.roadName) || '';
        left = alt;
        right = alt;
      }
      ap.straightName = straight;
      ap.leftName = left;
      ap.rightName = right;
    }
  }
  return clusters.filter(c => c.names.size >= 2 && c.approaches.length >= 2);
}

// register the items + materials on the shared kit tables (call once before kit.item('wbeam' | 'median' | 'signpost' | 'signF'))
export function registerSigns(kit) {
  Object.assign(ITEMS, { wbeam: wBeam, median: medianRail, signpost: (o = {}) => signPost(o.kind, o), signF: (o = {}) => signF(o.kind, o) });
  const S = (c, r, m = 0, x = {}) => new THREE.MeshStandardMaterial({ color: c, roughness: r, metalness: m, ...x });
  const M = kit.mats; M.steelVC = S(0xffffff, 0.42, 0.75, { vertexColors: true }); M.paintVC = S(0xffffff, 0.5, 0.25, { vertexColors: true }); M.signPole = S(SIGNS.col.pole, 0.45, 0.6);
  for (const k of Object.keys(SHAPE)) M['sign_' + k] = S(0xffffff, 0.35, 0, { map: face(k), side: THREE.FrontSide });   // retro-reflective sheeting ≈ semi-gloss 【估】
  return kit;
}

// ---------- city slice: 解放路 (module-m3c, step 3 of the M3 plan) ----------
// Evidence only (numbers / positions, no photo pixels in the repo):
//   • median railing — 豆包 F3 解放路/04 (二郎庙市场段, 2019: champagne picket median railing, gold caps, black weighted bases; the
//     二郎庙 / 东星时代广场 frontage puts it at world ≈ (55, −690)) and F3 解放路/02 (elevated view from the 河东街 junction south to the
//     鼓楼: continuous low railing on the centre line for the whole stretch). Older street-level panoramas (2014) still show a painted
//     double yellow → the photos win (newer). Placed on the mid line of the paired oneway carriageways (OSM way/483337320 northbound,
//     way/804016834 + 376240225 + 483337316 southbound) from 22 m past the 河东街 junction to 22 m before the lane crossing at the
//     鼓楼, broken ±22 m across the 红旗街 junction (stop line + zebra 【估】); continuous past the two unclassified lanes (as in /04).
//   • street lamps — /02 (a lamp row on both sides along the whole stretch) + 2016 panoramas (tall single poles at the outer kerb):
//     the kit cobra light, 1.0 m onto the walk behind each outer kerb, arm over the carriageway, every 35 m 【估 spacing / type — the
//     photo's heads are double-arm over a service road the model does not have】, none within 15 m of a junction centre.
//   • signal poles — /02 shows cantilever signals at the 河东街 junction (its camera position); OSM has no traffic_signals on 解放路.
//     One cantilever per 解放路 approach at the stop line 18 m before the junction centre, right-hand kerb, arm 9 m over the lanes 【估】.
//   • signs — no GB 5768 sign is identifiable in the 解放路 photos → none placed (【待素材】).
// ?m3jf=0 = off (before / after shots). Instance ids jf-m3:<item>:<n> (deterministic, data order).
const JF = { a: 'way/483337320', b: ['way/804016834', 'way/376240225', 'way/483337316'], from: [-38, -903], to: [279, -80],
  gaps: [[164, -399]], gap: 28, lampSp: 35, lampO: 11.0, lampGap: 15, sig: [-38, -903], sigBack: 18, lift: 0.06, walk: 0.15 };
function nearest(p, ways) {   // nearest point on a set of OSM ways → [d, qx, qz]
  let best = [1e9, 0, 0];
  for (const r of ways) for (let k = 0; k + 1 < r.p.length; k++) {
    const [ax, az] = r.p[k], [bx, bz] = r.p[k + 1], ex = bx - ax, ez = bz - az, L = ex * ex + ez * ez || 1;
    const t = Math.max(0, Math.min(1, ((p[0] - ax) * ex + (p[1] - az) * ez) / L)), qx = ax + ex * t, qz = az + ez * t, d = Math.hypot(p[0] - qx, p[1] - qz);
    if (d < best[0]) best = [d, qx, qz]; }
  return best;
}
function rs(P, step = 2) { const out = [P[0]]; for (let k = 0; k + 1 < P.length; k++) { const [ax, az] = P[k], [bx, bz] = P[k + 1], n = Math.max(1, Math.floor(Math.hypot(bx - ax, bz - az) / step));
  for (let i = 1; i <= n; i++) out.push([ax + (bx - ax) * i / n, az + (bz - az) * i / n]); } return out; }
function stationOf(cl, F, p) { let bi = 0, bd = 1e18; cl.forEach((q, i) => { const d = (q[0] - p[0]) ** 2 + (q[1] - p[1]) ** 2; if (d < bd) { bd = d; bi = i; } }); return F.acc[bi]; }
export function cityFurniture(root, roads, heightAt, lighting) {
  const A = roads.find(r => r.id === JF.a), B = JF.b.map(id => roads.find(r => r.id === id)).filter(Boolean);
  if (!A || B.length !== JF.b.length) return null;
  const kit = registerSigns(new FurnKit({ name: 'jf-m3' }));
  // centre line = midpoint of each 2 m sample of the northbound way and its nearest point on the southbound chain
  const cl = rs(A.p).map(p => { const [, qx, qz] = nearest(p, B); return [(p[0] + qx) / 2, (p[1] + qz) / 2]; });
  const F = polyFrame(cl, cl.map(([x, z]) => heightAt(x, z) + JF.lift));
  const s0 = Math.min(stationOf(cl, F, JF.from), stationOf(cl, F, JF.to)), s1 = Math.max(stationOf(cl, F, JF.from), stationOf(cl, F, JF.to));
  const gapsC = JF.gaps.map(p => stationOf(cl, F, p));
  kit.run(kit.item('median'), F, { o: 0, s0: s0 + JF.gap, s1: s1 - JF.gap, sp: 2.5, skip: gapsC.map(s => [s - JF.gap, s + JF.gap]) });
  // lamps + signal on the right-hand (outer) kerb of each oneway: r = (−tz, tx) is the right of the travel direction
  const lamp = kit.item('cobra'), sig = kit.item('signal', { h: 7.0, arm: 9.0 });
  for (const way of [A.p, B.flatMap((r, i) => (i ? r.p.slice(1) : r.p))]) {
    const pl = rs(way), W = polyFrame(pl, pl.map(([x, z]) => heightAt(x, z) + JF.lift + JF.walk));
    const a = Math.min(stationOf(pl, W, JF.from), stationOf(pl, W, JF.to)), b = Math.max(stationOf(pl, W, JF.from), stationOf(pl, W, JF.to));
    const jc = [JF.from, JF.to, ...JF.gaps].map(p => stationOf(pl, W, p));
    const put = (it, s, o) => { const [x, y, z, tx, tz] = W.at(s), rx = -tz, rz = tx; kit.add(it, x + rx * o, y, z + rz * o, Math.atan2(-rz, rx)); };   // local −x → −r (over the road)
    for (const s of along(W, { sp: JF.lampSp, s0: a + JF.lampGap, s1: b - JF.lampGap, skip: jc.map(c => [c - JF.lampGap, c + JF.lampGap]) })) put(lamp, s, JF.lampO);
    // the signal approach: each oneway enters the junction at JF.sig travelling with increasing station → stop line JF.sigBack before it
    // (northbound: south of 河东街 inside the slice; southbound: north of it, on the head of way/804016834)
    put(sig, stationOf(pl, W, JF.sig) - JF.sigBack, JF.lampO - 0.6);
  }
  const st = kit.build(root); window.__m3jf = st;
  const tick = () => { kit.night(lighting?.su?.sunPosition?.value); requestAnimationFrame(tick); }; tick();
  return kit;
}

// ---------- 全城 N0 主次干道/支路国标街具全覆盖（单挑/双挑路灯 + 110mm 人行护栏 + 阻车桩） ----------
// 跳过 JF 已覆盖的解放路 800 m 切片与钟楼 185 m 核心区，自动继承 ?propd=1 与 ?kitv=2 几何与磨损着色器。
// 拆分 lampKit (400 m 块、保留日影) 与 railKit (300 m 块、关日影以防细竖杆锯齿与压帧率)，靠 FurnKit LOD 均匀覆盖全部 75.4 km 路网。
import { computeOnewayPairs } from './road_pairs.js';

// a1b-defaults: kitMedianIds = ids of the kit carriageways whose median double lamps kitv.js kitStreetLife already places
// (?kitv=2 with the street kit on, see kitMedianLampOwners). Those medians are skipped here so one system owns them (no doubled
// poles 30 m / 31 m apart on 红旗街); outer-walk lamps, railings and bollards are unchanged. null → as before.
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

export function cityStreetFurniture(root, roads, heightAt, lighting, placement = null, kitLay = null, busStops = null, kitMedianIds = null) {
  if (!Array.isArray(roads) || !roads.length) return null;
  const jfSkip = new Set([JF.a, ...JF.b]);
  const PAIR = computeOnewayPairs(roads);
  const unrle = (v, n) => {
    const o = new Float32Array(n);
    let i = 0;
    for (const [x, c] of v) for (let k = 0; k < c && i < n; k++) o[i++] = x / 10;
    while (i > 0 && i < n) { o[i] = o[i - 1]; i++; }
    return o;
  };
  const DENY_Z = new Set(['WATER', 'SALT', 'AIR']);
  const lampKit = registerSigns(new FurnKit({ name: 'city-m3', chunk: 800, shadows: false }));
  const railKit = registerSigns(new FurnKit({ name: 'city-m3-rail', chunk: 600, shadows: false }));
  const lamp10 = lampKit.item('cobra', { h: 10 });
  const lamp8 = lampKit.item('cobra', { h: 8 });
  const lampDbl = lampKit.item('cobra', { h: 10, double: true });
  const bol = lampKit.item('bollard');
  const rail = railKit.item('rail');

  let lamps = 0, railBays = 0, bollards = 0;
  const MAX_LAMPS = 6000, MAX_RAILS = 14000, MAX_BOLLARDS = 4000;
  const canPlacePoint = (x, z, r = 0.75, jClear = 16, busClear = 0) => {
    if (Math.hypot(x, z) < 185) return false;
    if (busClear > 0 && busStops?.near?.(x, z, busClear)) return false;
    if (!placement) return true;
    return placement.claim({
      x, z, r, tag: 'prop', owner: 'signs.js', allowCore: false, junctionClear: jClear,
      deniedZones: ['WATER', 'SALT', 'AIR'],
    }).ok;
  };
  const canPlaceRail = (mx, mz) => {
    if (Math.hypot(mx, mz) < 185) return false;
    if (busStops?.near?.(mx, mz, 12)) return false;
    if (!placement) return true;
    const lu = placement.zoneAt?.(mx, mz);
    if (lu && DENY_Z.has(lu)) return false;
    return !placement.nearJunction(mx, mz, 26) && !placement.inKeepout(mx, mz, 1.5) && !placement.inBuilding(mx, mz, 0.7);
  };

  for (const r of roads) {
    if (!['trunk', 'primary', 'secondary', 'tertiary'].includes(r.c)) continue;
    if (!r.p || r.p.length < 2 || jfSkip.has(r.id)) continue;
    if (lamps >= MAX_LAMPS && railBays >= MAX_RAILS && bollards >= MAX_BOLLARDS) break;

    const pts = rs(r.p, 2);
    if (pts.length < 2) continue;
    const lift = 0.04 + ((r.w || 10) / 1000) + 0.15;
    const W = polyFrame(pts, pts.map(([x, z]) => heightAt(x, z) + lift));
    if (W.len < 40) continue;
    const skipCorridorLamp = _corridorLampsOn() && CORRIDOR_LAMP_OWNED.has(r.id);

    const K = kitLay && kitLay.get(r.id);
    if (K && K.L) {
      const n = pts.length;
      const eP = unrle(K.L.e[0], n), pP = unrle(K.L.p[0], n);
      const eM = unrle(K.L.e[1], n), pM = unrle(K.L.p[1], n);
      const atIdx = (s) => {
        let i = 1;
        while (i < n - 1 && W.acc[i] < s) i++;
        return i;
      };
      // 外侧人行道（p > 0）单挑灯 + 18m/12m 节奏 110mm 人行护栏 + 开口阻车桩
      for (const [sd, eArr, pArr] of [[1, eP, pP], [-1, eM, pM]]) {
        if (!skipCorridorLamp) for (let s = 16; s <= W.len - 16 && lamps < MAX_LAMPS; s += 28) {
          const i = atIdx(s), ev = eArr[i], pv = pArr[i];
          if (!(pv > 0)) continue;
          const off = ev + 0.48;
          if (off > pv - 0.35) continue;
          const [x, y, z, tx, tz] = W.at(s), rx = -tz * sd, rz = tx * sd;
          const lx = x + rx * off, lz = z + rz * off;
          if (canPlacePoint(lx, lz, 0.75, 16, 7)) {
            lampKit.add(lamp10, lx, y, lz, Math.atan2(-rz, rx));
            lamps++;
          }
        }
        for (let s = 16; s + 2 <= W.len - 16 && (railBays < MAX_RAILS || bollards < MAX_BOLLARDS); s += 2) {
          const rel = (s - 16) % 30;
          const i0 = atIdx(s), i1 = atIdx(s + 2);
          if (!(pArr[i0] > 0 && pArr[i1] > 0)) continue;
          if (rel < 18 && railBays < MAX_RAILS) {
            const o0 = eArr[i0] + 0.18, o1 = eArr[i1] + 0.18;
            if (o0 <= pArr[i0] - 0.3 && o1 <= pArr[i1] - 0.3) {
              const [x0, y0, z0, tx0, tz0] = W.at(s), [x1, , z1, tx1, tz1] = W.at(s + 2);
              const ax = x0 + (-tz0 * sd) * o0, az = z0 + (tx0 * sd) * o0;
              const bx = x1 + (-tz1 * sd) * o1, bz = z1 + (tx1 * sd) * o1;
              const segLen = Math.hypot(bx - ax, bz - az);
              if (segLen >= 0.5 && segLen <= 3.5 && canPlaceRail((ax + bx) * 0.5, (az + bz) * 0.5)) {
                railKit.add(rail, ax, y0, az, Math.atan2(bx - ax, bz - az), segLen);
                railBays++;
              }
            }
          } else if ((rel === 18 || rel === 28) && bollards < MAX_BOLLARDS) {
            const ob = eArr[i0] + 0.42;
            if (ob <= pArr[i0] - 0.3) {
              const [x0, y0, z0, tx0, tz0] = W.at(s);
              const bx = x0 + (-tz0 * sd) * ob, bz = z0 + (tx0 * sd) * ob;
              if (canPlacePoint(bx, bz, 0.55, 14, 10)) {
                lampKit.add(bol, bx, y0, bz, 0);
                bollards++;
              }
            }
          }
        }
      }
      // 中央分隔带（p < 0，单对双幅仅放一次）双挑路灯
      if (!skipCorridorLamp && (!K.pair || String(r.id) < String(K.pair)) && !(kitMedianIds && (kitMedianIds.has(r.id) || (K.pair && kitMedianIds.has(K.pair))))) {
        for (let s = 18; s <= W.len - 18 && lamps < MAX_LAMPS; s += 30) {
          for (const [sd, pArr] of [[1, pP], [-1, pM]]) {
            const i = atIdx(s), pv = pArr[i];
            if (!(pv < -0.5)) continue;
            const [x, y, z, tx, tz] = W.at(s), rx = -tz * sd, rz = tx * sd;
            const lx = x + rx * Math.abs(pv), lz = z + rz * Math.abs(pv);
            if (canPlacePoint(lx, lz, 0.75, 16)) {
              lampKit.add(lampDbl, lx, y, lz, Math.atan2(-rz, rx));
              lamps++;
            }
            break;
          }
        }
      }
      continue;
    }

    // 非 KITLAY 道路：按 roads.js ST1 同一公式夹紧双向单行道并仅布在外侧人行道，防护栏/路灯落入人行道中后部或压站台
    const isMain = r.c === 'trunk' || r.c === 'primary';
    const isSec = r.c === 'secondary';
    const rawHw = ((r.pw ?? r.w) || 10) * 0.5;
    const P = PAIR.get(r.id);
    const hw = P ? Math.min(rawHw, P.sep * 0.5 - 0.3) : rawHw;
    const sides = P ? [-P.side] : ((r.oneway || r.c === 'tertiary') ? [1] : [1, -1]);
    const lampSp = isMain ? 28 : isSec ? 30 : 28;
    const lampItem = (isMain || isSec) ? lamp10 : lamp8;

    for (const sd of sides) {
      const ph = (isSec && sides.length === 2 && sd < 0) ? lampSp * 0.5 : 0;
      if (!skipCorridorLamp) for (let s = 16 + ph; s <= W.len - 16 && lamps < MAX_LAMPS; s += lampSp) {
        const [x, y, z, tx, tz] = W.at(s), rx = -tz * sd, rz = tx * sd;
        const lx = x + rx * (hw + 0.48), lz = z + rz * (hw + 0.48);
        if (canPlacePoint(lx, lz, 0.75, 16, 7)) {
          lampKit.add(lampItem, lx, y, lz, Math.atan2(-rz, rx));
          lamps++;
        }
      }
      if (isMain) {
        for (let s = 16; s + 2 <= W.len - 16 && (railBays < MAX_RAILS || bollards < MAX_BOLLARDS); s += 2) {
          const rel = (s - 16) % 30;
          if (rel < 18 && railBays < MAX_RAILS) {
            const [x0, y0, z0, tx0, tz0] = W.at(s), [x1, , z1, tx1, tz1] = W.at(s + 2);
            const ax = x0 + (-tz0 * sd) * (hw + 0.18), az = z0 + (tx0 * sd) * (hw + 0.18);
            const bx = x1 + (-tz1 * sd) * (hw + 0.18), bz = z1 + (tx1 * sd) * (hw + 0.18);
            const segLen = Math.hypot(bx - ax, bz - az);
            if (segLen >= 0.5 && segLen <= 3.5 && canPlaceRail((ax + bx) * 0.5, (az + bz) * 0.5)) {
              railKit.add(rail, ax, y0, az, Math.atan2(bx - ax, bz - az), segLen);
              railBays++;
            }
          } else if ((rel === 18 || rel === 28) && bollards < MAX_BOLLARDS) {
            const [x0, y0, z0, tx0, tz0] = W.at(s);
            const bx = x0 + (-tz0 * sd) * (hw + 0.42), bz = z0 + (tx0 * sd) * (hw + 0.42);
            if (canPlacePoint(bx, bz, 0.55, 14, 10)) {
              lampKit.add(bol, bx, y0, bz, 0);
              bollards++;
            }
          }
        }
      } else if (isSec) {
        for (let s = 20; s <= W.len - 20 && bollards < MAX_BOLLARDS; s += 60) {
          const [x0, y0, z0, tx0, tz0] = W.at(s);
          const bx = x0 + (-tz0 * sd) * (hw + 0.42), bz = z0 + (tx0 * sd) * (hw + 0.42);
          if (canPlacePoint(bx, bz, 0.55, 14, 10)) {
            lampKit.add(bol, bx, y0, bz, 0);
            bollards++;
          }
        }
      }
    }
  }

  // look-2 · 支路 / 小区路 / 人行路 lamps (work/look-2/RESEARCH.md B1, CJJ 45-2015 表 5.1.3 cut-off S ≤ 3H; 5.2.14 residential
  // footpaths ≥ 3.5 m): residential / unclassified / service / living_street → the kit's 8 m cobra lamp on one side every 24 m;
  // pedestrian / footway / path → a 4 m garden lamp (kitv's fu.lamp_garden form: cobra h 4, arm 0.35) every 15 m. Only where the
  // road runs through built-up land (a building within 40 m; not salt / water / airport), so the 14 km rural 机耕路 stay dark.
  const lampG = lampKit.item('cobra', { h: 4, arm: 0.35 });
  const MINOR = { residential: 1, unclassified: 1, service: 1, living_street: 1, pedestrian: 2, footway: 2, path: 2 };
  let minorLamps = 0; const MAX_MINOR = 3500;
  const dedupMinor = _corridorLampsOn();
  for (const r of roads) {
    const kind = MINOR[r.c]; if (!kind || !r.p || r.p.length < 2 || jfSkip.has(r.id)) continue;
    if (dedupMinor && CORRIDOR_LAMP_OWNED.has(r.id)) continue;
    const pts = rs(r.p, 2); if (pts.length < 2) continue;
    const W = polyFrame(pts, pts.map(([x, z]) => heightAt(x, z) + 0.04 + ((r.w || 7) / 1000) + 0.15));
    const sp = kind === 1 ? 24 : 15, hw = ((r.pw ?? r.w) || (kind === 1 ? 7 : 3)) * 0.5, off = hw + (kind === 1 ? 0.48 : 0.4);
    for (let s = sp * 0.5; s <= W.len - 4 && minorLamps < MAX_MINOR; s += sp) {
      const [x, y, z, tx, tz] = W.at(s), lx = x - tz * off, lz = z + tx * off;
      // Keep bespoke garden lanterns / ceremonial plaza lamps inside People's Park & Nanfeng Plaza
      if (Math.hypot(lx + 668.9, lz + 302.0) < 76 || Math.hypot(lx - 568.3, lz + 1432.5) < 88) continue;
      if (placement && !placement.inBuilding(lx, lz, 40)) continue;
      if (canPlacePoint(lx, lz, kind === 1 ? 0.6 : 0.4, kind === 1 ? 10 : 6, 7)) { lampKit.add(kind === 1 ? lamp8 : lampG, lx, y, lz, Math.atan2(-tx, -tz)); minorLamps++; }
    }
  }

  // PR #104/105 (?m3art=0 off): N0 arterial champagne median railings, real-name F-type Chinese guide signs,
  // live emissive cantilever signals (6 shared mats, 0 dynamic lights), & cast-iron manhole discs
  const artOn = typeof location === 'undefined' || new URLSearchParams(location.search).get('m3art') !== '0';
  let medianBays = 0, guideSigns = 0, liveSignals = 0, manholes = 0, realIntersections = 0;
  const guideSignList = [];
  const sigTimers = [];
  if (artOn) {
    const medItem = railKit.item('median');
    const signCoords = [];
    const mhMatrices = [];
    const M4 = new THREE.Matrix4();
    const EX_ZONES = [[0, 0, 145], [320, -68, 65], [568.3, -1432.5, 110], [-545, -1260, 110]];
    const inArtExcl = (x, z) => EX_ZONES.some(([ex, ez, er]) => Math.hypot(x - ex, z - ez) < er);

    // 1) Median railings + cast-iron manholes
    for (const r of roads) {
      if (!r?.p || r.p.length < 2 || jfSkip.has(r.id)) continue;
      if (!['trunk', 'primary', 'secondary'].includes(r.c)) continue;
      const rw = Number((r.pw ?? r.w) || 0);
      if (rw < 10) continue;
      const pts = rs(r.p, 2.5);
      if (pts.length < 2) continue;
      const liftRoad = 0.04 + rw / 1000;
      const W = polyFrame(pts, pts.map(([x, z]) => heightAt(x, z) + liftRoad));

      const skipCorridorMedian = _corridorLampsOn() && (CORRIDOR_LAMP_OWNED.has(r.id) || r.id === 'way/1179993477');
      if (!skipCorridorMedian && !r.oneway && rw >= 13 && medianBays < 420 && W.len > 90) {
        for (let s = 28; s + 2.5 <= W.len - 28 && medianBays < 420; s += 2.5) {
          const [x0, y0, z0] = W.at(s);
          const [x1, , z1] = W.at(s + 2.5);
          const mx = (x0 + x1) * 0.5, mz = (z0 + z1) * 0.5;
          if (inArtExcl(mx, mz)) continue;
          if (placement && (placement.nearJunction(mx, mz, 26) || placement.inKeepout(mx, mz, 1.5))) continue;
          railKit.add(medItem, x0, y0, z0, Math.atan2(x1 - x0, z1 - z0), Math.hypot(x1 - x0, z1 - z0));
          medianBays++;
        }
      }

      if (mhMatrices.length < 160 && W.len > 60) {
        const hw = rw * 0.5;
        const off = Math.max(1.2, hw - 1.1);
        for (let s = 22; s <= W.len - 22 && mhMatrices.length < 160; s += 45) {
          const [x, y, z, tx, tz] = W.at(s);
          const mx = x + (-tz) * off, mz = z + tx * off;
          if (inArtExcl(mx, mz)) continue;
          M4.makeTranslation(mx, y + 0.018, mz);
          mhMatrices.push(M4.clone());
        }
      }
    }

    // 2) Real-name F-type Chinese guide signs (strictly outer sidewalk, facing incoming traffic) + live emissive cantilever signals
    const intersections = extractNamedIntersections(roads, { minCrossSin: 0.42, dedupeDist: 52 });
    realIntersections = intersections.length;
    const isInsideMedianOrRoad = (x, z, skipRoadId, roadName) => {
      for (const r of roads) {
        if (!r || r.id === skipRoadId || !r.p || r.p.length < 2) continue;
        if (!['trunk', 'primary', 'secondary'].includes(r.c)) continue;
        if (roadName && cleanRoadName(r.n) !== roadName) continue;
        const partnerHw = Number((r.pw ?? r.w) || 10) * 0.5;
        const [d] = nearest([x, z], [r]);
        if (d < partnerHw + 3.2) return true;
      }
      return false;
    };
    const sigItem = lampKit.item('signal', { h: 6.8, arm: 7.5 });
    const sigMatAxes = [0, 1].map(() => ({
      red: new THREE.MeshStandardMaterial({ color: 0x3b0f0f, emissive: 0xff2820, emissiveIntensity: 0.08, roughness: 0.35 }),
      yellow: new THREE.MeshStandardMaterial({ color: 0x3a2f08, emissive: 0xffbe1a, emissiveIntensity: 0.08, roughness: 0.35 }),
      green: new THREE.MeshStandardMaterial({ color: 0x0b351f, emissive: 0x1ee878, emissiveIntensity: 2.8, roughness: 0.35 }),
    }));
    const sigLensGeo = new THREE.SphereGeometry(0.14, 8, 6);
    const sigLensBuckets = [[], []]; // axis 0, axis 1

    for (const inter of intersections) {
      if (inArtExcl(inter.cx, inter.cz)) continue;
      for (const ap of inter.approaches) {
        const rx = -ap.tz, rz = ap.tx;
        const rotY = Math.atan2(-rz, rx);
        const pairInfo = PAIR.get(ap.roadId);
        // Clamp kerb offset to true outer kerb on paired one-way carriageways
        const effHw = pairInfo ? Math.min(ap.hw, pairInfo.sep * 0.5 - 0.3) : ap.hw;
        const kerbO = effHw + 0.65;

        // Live cantilever signal pole at 17 m back from junction center (max 64)
        if (liveSignals < 64 && (!ap.oneway || ap.roadW >= 8)) {
          const sx = ap.x + ap.outX * 17 + rx * kerbO;
          const sz = ap.z + ap.outZ * 17 + rz * kerbO;
          if (!inArtExcl(sx, sz) && !isInsideMedianOrRoad(sx, sz, ap.roadId, ap.roadName) && !(placement && placement.inBuilding(sx, sz, 1.0))) {
            const sy = heightAt(sx, sz) + 0.19;
            lampKit.add(sigItem, sx, sy, sz, rotY);
            const axis = Math.abs(ap.tx) >= Math.abs(ap.tz) ? 0 : 1;
            const cR = Math.cos(rotY), sR = Math.sin(rotY);
            for (const lx of [-3.37, -5.25, -6.90]) {
              const wx = sx + lx * cR + 0.18 * sR;
              const wz = sz - lx * sR + 0.18 * cR;
              sigLensBuckets[axis].push([wx, sy, wz]);
            }
            liveSignals++;
          }
        }

        // Dynamic real-name F-type Chinese guide sign at 32 m back from junction center (max 44)
        if (guideSigns < 44) {
          const gx = ap.x + ap.outX * 32 + rx * (effHw + 0.95);
          const gz = ap.z + ap.outZ * 32 + rz * (effHw + 0.95);
          if (!inArtExcl(gx, gz)
            && !isInsideMedianOrRoad(gx, gz, ap.roadId, ap.roadName)
            && !signCoords.some(([ox, oz]) => Math.hypot(gx - ox, gz - oz) < 55)
            && !(placement && (placement.inBuilding(gx, gz, 1.2) || placement.inKeepout(gx, gz, 1.5)))) {
            const kind = `dyn_guide_${guideSigns}`;
            const tex = createDynamicGuideTex({ straight: ap.straightName, left: ap.leftName, right: ap.rightName });
            if (tex) {
              lampKit.mats['sign_' + kind] = new THREE.MeshStandardMaterial({ color: 0xffffff, map: tex, roughness: 0.35, metalness: 0.0, side: THREE.FrontSide });
              const armLen = Math.min(7.2, Math.max(5.2, effHw * 0.72 + 2.2));
              const item = signF(kind, { arm: armLen, clr: 5.5, faceTraffic: true });
              const gy = heightAt(gx, gz) + 0.19;
              lampKit.geo.set(kind, item);
              lampKit.add(kind, gx, gy, gz, rotY);
              signCoords.push([gx, gz]);
              guideSignList.push({
                x: gx, y: gy, z: gz, tx: ap.tx, tz: ap.tz, rx, rz, rotY,
                straight: ap.straightName, left: ap.leftName, right: ap.rightName,
                arm: armLen,
              });
              guideSigns++;
            }
          }
        }
      }
    }

    // Build shared emissive signal lens meshes (6 draw calls total city-wide, 0 dynamic lights)
    for (const axis of [0, 1]) {
      const pts = sigLensBuckets[axis];
      if (!pts.length) continue;
      const mats = sigMatAxes[axis];
      for (const [colorKey, yOff] of [['red', 6.18], ['yellow', 5.85], ['green', 5.52]]) {
        const im = new THREE.InstancedMesh(sigLensGeo, mats[colorKey], pts.length);
        im.name = `city-m3-sig-${axis}-${colorKey}`;
        im.castShadow = false;
        im.receiveShadow = false;
        for (let i = 0; i < pts.length; i++) {
          M4.makeTranslation(pts[i][0], pts[i][1] + yOff, pts[i][2]);
          im.setMatrixAt(i, M4);
        }
        im.instanceMatrix.needsUpdate = true;
        root.add(im);
      }
    }

    if (liveSignals > 0 && typeof setInterval !== 'undefined') {
      const t0 = Date.now();
      if (typeof window !== 'undefined') {
        window.__yhSignalClock = {
          t0,
          junctions: intersections
            .filter((j) => !inArtExcl(j.cx, j.cz))
            .map((j, idx) => ({ id: `sig-${idx}`, cx: j.cx, cz: j.cz, junctionOffset: 0 })),
        };
      }
      const syncSig = () => {
        const elapsed = (Date.now() - t0) * 0.001;
        for (const axis of [0, 1]) {
          const st = evalSignalState(elapsed, 0, axis);
          const m = sigMatAxes[axis];
          m.red.emissiveIntensity = st.vehColor === 'red' ? 2.8 : 0.08;
          m.yellow.emissiveIntensity = st.vehColor === 'yellow' ? 2.8 : 0.08;
          m.green.emissiveIntensity = st.vehColor === 'green' ? (st.vehBlink ? 0.4 : 2.8) : 0.08;
        }
      };
      syncSig();
      sigTimers.push(setInterval(syncSig, 250));
    }

    if (mhMatrices.length) {
      const mhGeo = new THREE.CylinderGeometry(0.36, 0.36, 0.015, 10);
      const mhMat = new THREE.MeshStandardMaterial({ color: 0x3b3d40, roughness: 0.62, metalness: 0.58 });
      const mhInst = new THREE.InstancedMesh(mhGeo, mhMat, mhMatrices.length);
      mhInst.name = 'city-m3-manholes';
      mhInst.castShadow = false;
      mhInst.receiveShadow = true;
      for (let i = 0; i < mhMatrices.length; i++) mhInst.setMatrixAt(i, mhMatrices[i]);
      mhInst.instanceMatrix.needsUpdate = true;
      root.add(mhInst);
      manholes = mhMatrices.length;
    }
  }

  const stL = lampKit.build(root);
  const stR = railKit.build(root);
  window.__m3city = { lamps, minorLamps, railBays, bollards, medianBays, realIntersections, guideSigns, liveSignals, manholes, guideSignList, lampStats: stL, railStats: stR, medianKitSkip: kitMedianIds ? kitMedianIds.size : 0 };
  const tick = () => { lampKit.night(lighting?.su?.sunPosition?.value); requestAnimationFrame(tick); };
  tick();
  return { lampKit, railKit };
}
