// 盬街街面生成器 【估】: 晋南民居风格的沿街铺面（青砖墙、硬山青瓦顶、瓦当、披檐、木格扇、匾额、红灯笼）和古戏台。
// Built from written descriptions only (official pages: Ming-Qing / 晋南民居 style, 瓦当 eaves, 青石板, 古戏台 at the
// north end) — no photo survey, so lot widths, storeys and positions are generated, not measured.
// Everything is merged into one mesh per material. ?gujie=0 turns it off.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const FRONT = 7.2;        // street centreline -> facade (edge of the 14 m paving)
const DEPTH = 8.5;
const PLAZA_R = 48;       // keep 钟楼 square open
const H1 = 3.5, H2 = 2.9; // storey heights
const CHUNK = 160;          // metres of street per merged mesh (frustum culling)
const DETAIL = ['rib', 'gold', 'wood', 'woodDark'];   // small parts, hidden on chunks far from the camera
const DETAIL_R = 190;

const rng = (seed) => () => (seed = (seed * 16807) % 2147483647) / 2147483647;

// ---------- layout (pure, tested in node) ----------
export function along(line, s) {
  for (let i = 0; i + 1 < line.length; i++) {
    const [ax, az] = line[i], [bx, bz] = line[i + 1], L = Math.hypot(bx - ax, bz - az);
    if (s <= L || i + 2 === line.length) {
      const ux = (bx - ax) / L, uz = (bz - az) / L;
      return { x: ax + ux * s, z: az + uz * s, ux, uz };
    }
    s -= L;
  }
  return null;
}

export function lineLength(line) {
  let L = 0;
  for (let i = 0; i + 1 < line.length; i++) L += Math.hypot(line[i + 1][0] - line[i][0], line[i + 1][1] - line[i][1]);
  return L;
}

// rectangle of a lot (front edge at local z = 0, body towards -z), optionally grown
export function lotRect(lot, grow = 0, front = 0) {
  const c = Math.cos(lot.rot), s = Math.sin(lot.rot), hw = lot.w / 2 + grow;
  return [[-hw, front + grow], [hw, front + grow], [hw, -lot.d - grow], [-hw, -lot.d - grow]]
    .map(([lx, lz]) => [lot.x + lx * c + lz * s, lot.z - lx * s + lz * c]);
}

const inPoly = (x, z, p) => {
  let inside = false;
  for (let i = 0, j = p.length - 1; i < p.length; j = i++) {
    const [xi, zi] = p[i], [xj, zj] = p[j];
    if ((zi > z) !== (zj > z) && x < (xj - xi) * (z - zi) / (zj - zi) + xi) inside = !inside;
  }
  return inside;
};
const cross = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
const segHit = (a, b, c, d) => cross(a, b, c) * cross(a, b, d) < 0 && cross(c, d, a) * cross(c, d, b) < 0;
export function polysOverlap(p, q) {
  if (p.some(([x, z]) => inPoly(x, z, q)) || q.some(([x, z]) => inPoly(x, z, p))) return true;
  return p.some((a, i) => q.some((c, j) => segHit(a, p[(i + 1) % p.length], c, q[(j + 1) % q.length])));
}

/** Lots on both sides of 盬街. keepouts: [{x, z, r}] (牌楼, hand-placed models). */
export function gujieLayout(roads, keepouts = []) {
  const street = roads.find((r) => r.c === 'gujie' || r.n === '盬街');
  if (!street) return { lots: [], stage: null, line: [] };
  const line = street.p, L = lineLength(line);
  const crossing = roads.filter((r) => r !== street && !['footway', 'path', 'steps', 'pedestrian'].includes(r.c));

  const blocked = (lot) => {
    const pts = lotRect(lot, 0.3);
    if (pts.some(([x, z]) => Math.hypot(x, z) < PLAZA_R)) return true;
    if (keepouts.some((k) => polysOverlap(pts, [[k.x - k.r, k.z - k.r], [k.x + k.r, k.z - k.r], [k.x + k.r, k.z + k.r], [k.x - k.r, k.z + k.r]]))) return true;
    return crossing.some((r) => r.p.slice(1).some((b, i) => {
      const a = r.p[i], hw = (r.w || 6) / 2 + 1;
      const L2 = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, nx = -(b[1] - a[1]) / L2 * hw, nz = (b[0] - a[0]) / L2 * hw;
      return polysOverlap(pts, [[a[0] + nx, a[1] + nz], [b[0] + nx, b[1] + nz], [b[0] - nx, b[1] - nz], [a[0] - nx, a[1] - nz]]);
    }));
  };

  const lotAt = (s, side, w, extra) => {
    const p = along(line, s), nx = -p.uz * side, nz = p.ux * side;
    return { x: p.x + nx * FRONT, z: p.z + nz * FRONT, rot: Math.atan2(-nx, -nz), w, d: DEPTH, side, s, ...extra };
  };

  // 古戏台: first free spot walking from the north end
  let stage = null;
  for (let s = 40; s < L && !stage; s += 4) {
    for (const side of [1, -1]) {
      const c = lotAt(s, side, 13, { d: 8 });
      if (!blocked(c)) { stage = c; break; }
    }
  }

  const lots = [];
  for (const side of [1, -1]) {
    const r = rng(side > 0 ? 7919 : 104729);
    let s = 4;
    while (s < L - 4) {
      const w = 7 + r() * 5, floors = r() < 0.22 ? 1 : 2;
      const lot = lotAt(s + w / 2, side, w, { floors, bays: Math.max(2, Math.round((w - 1) / 2.9)), balcony: floors === 2 && r() < 0.4,
        lanterns: r() < 0.8, open: Math.floor(r() * 3), lift: r() * 0.35, seed: Math.floor(r() * 1e6) });
      if (s + w > L || blocked(lot) || (stage && polysOverlap(lotRect(lot), lotRect(stage, 0.5))) ||
          lots.some((o) => polysOverlap(lotRect(lot, -0.1), lotRect(o, -0.1)))) { s += 2; continue; }
      lots.push(lot);
      s += w + (r() < 0.1 ? 2.2 : 0.08);   // now and then a narrow lane
    }
  }
  return { lots, stage, line };
}

const distToLine = (x, z, line) => Math.min(...line.slice(1).map((b, i) => {
  const a = line[i], dx = b[0] - a[0], dz = b[1] - a[1];
  const t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz || 1)));
  return Math.hypot(x - a[0] - t * dx, z - a[1] - t * dz);
}));

// The 盬街 archway model has no collision of its own: four pillars and the two brick wing bases
// (positions from tools/assets/build_gujie_paifang_blender.py). The middle bay stays clear.
// `statue: true` = stands in the road on purpose, so the road clean-up passes keep it.
export function paifangColliders(pl, y) {
  const c = Math.cos(pl.rot || 0), s = Math.sin(pl.rot || 0);
  return [[-6, 1.08], [-3.1, 0.69], [3.1, 0.69], [6, 1.08]].map(([cx, hw]) => {
    const p = [[cx - hw, 1.5], [cx + hw, 1.5], [cx + hw, -1.5], [cx - hw, -1.5]].map(([lx, lz]) => [pl.x + lx * c + lz * s, pl.z - lx * s + lz * c]);
    const xs = p.map((q) => q[0]), zs = p.map((q) => q[1]);
    return { statue: true, p, top: y + 6.4, minx: Math.min(...xs), maxx: Math.max(...xs), minz: Math.min(...zs), maxz: Math.max(...zs) };
  });
}

/** (x, z) => true where other layers must not put trees / poles: the frontage and the street between the two rows. */
export function gujieKeepout(layout) {
  const rects = [...layout.lots, layout.stage].filter(Boolean).map((l) => lotRect(l, 0, 3.6));
  if (!rects.length) return () => false;
  const xs = rects.flat().map((p) => p[0]), zs = rects.flat().map((p) => p[1]);
  const x0 = Math.min(...xs) - 4, x1 = Math.max(...xs) + 4, z0 = Math.min(...zs) - 4, z1 = Math.max(...zs) + 4;
  return (x, z) => x > x0 && x < x1 && z > z0 && z < z1 &&
    (rects.some((r) => inPoly(x, z, r)) || (Math.hypot(x, z) > PLAZA_R && distToLine(x, z, layout.line) < FRONT));
}

// ---------- geometry helpers ----------
function boxM(w, h, d) {   // box with UVs in metres
  const g = new THREE.BoxGeometry(w, h, d), uv = g.attributes.uv;
  const dim = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]];
  for (let f = 0; f < 6; f++) for (let v = 0; v < 4; v++) uv.setXY(f * 4 + v, uv.getX(f * 4 + v) * dim[f][0], uv.getY(f * 4 + v) * dim[f][1]);
  return g;
}
function quad(a, b, c, d, uvs) {   // a-b-c-d counter-clockwise seen from the front
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute([...a, ...b, ...c, ...a, ...c, ...d], 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute([0, 1, 2, 0, 2, 3].flatMap((i) => uvs[i]), 2));
  g.computeVertexNormals();
  return g;
}

function builder() {
  const bins = new Map();
  let M = new THREE.Matrix4(), chunk = 0;
  const put = (key, g, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) => {
    const m = new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(1, 1, 1));
    const n = g.index ? g.toNonIndexed() : g;
    n.applyMatrix4(new THREE.Matrix4().multiplyMatrices(M, m));
    const id = key + ':' + chunk;
    (bins.get(id) || bins.set(id, []).get(id)).push(n);
  };
  return { bins, put, frame: (x, y, z, rot) => { M = new THREE.Matrix4().makeRotationY(rot).setPosition(x, y, z); chunk = Math.floor(z / CHUNK); } };
}

// sloped tile surface from (z0,y0) to (z1,y1) over width w, with 瓦垄 ribs
function tiles(put, w, z0, y0, z1, y1, { cap = false } = {}) {
  const len = Math.hypot(z1 - z0, y1 - y0), x0 = -w / 2, x1 = w / 2;
  const a = [x0, y0, z0], b = [x1, y0, z0], c = [x1, y1, z1], d = [x0, y1, z1];
  const uv = [[0, 0], [w, 0], [w, len], [0, len]];
  put('roof', z0 > z1 ? quad(a, b, c, d, uv) : quad(b, a, d, c, uv));
  put('roofdark', z0 > z1 ? quad(b, a, d, c, uv) : quad(a, b, c, d, uv));   // underside
  const n = Math.floor(w / 0.34), step = w / n, tilt = Math.atan2(z1 - z0, y1 - y0);
  for (let i = 0; i <= n; i++) {
    const x = x0 + i * step;
    put('rib', new THREE.CylinderGeometry(0.07, 0.07, len, 3, 1, true), x, (y0 + y1) / 2 + 0.035, (z0 + z1) / 2, tilt);
    if (cap) put('rib', new THREE.CircleGeometry(0.085, 6), x, y0 + 0.02, z0 + 0.015);   // 瓦当
  }
}

function lantern(put, x, y, z) {
  const g = new THREE.SphereGeometry(0.27, 8, 6); g.scale(1, 0.86, 1);
  put('lantern', g, x, y, z);
  for (const dy of [0.25, -0.25]) put('gold', new THREE.CylinderGeometry(0.11, 0.11, 0.07, 8), x, y + dy, z);
  put('gold', new THREE.CylinderGeometry(0.015, 0.015, 0.22, 4), x, y - 0.38, z);
  put('woodDark', new THREE.CylinderGeometry(0.012, 0.012, 0.3, 4), x, y + 0.43, z);
}

// atlas cells (u0,v0,u1,v1): 0 格扇门, 1 上层格窗, 2 敞开铺面
const CELL = [[0, 0, 0.25, 1], [0.25, 0, 0.5, 1], [0.5, 0, 0.75, 1]];
function panel(put, cell, x, y, w, h, z) {
  const [u0, v0, u1, v1] = CELL[cell];
  put('lattice', quad([-w / 2, 0, 0], [w / 2, 0, 0], [w / 2, h, 0], [-w / 2, h, 0], [[u0, v0], [u1, v0], [u1, v1], [u0, v1]]), x, y, z);
}

const PL = { cols: 8, rows: 24, w: 192, h: 72 };
function plaque(put, idx, x, y, z, w, h) {
  const i = idx % (PL.cols * PL.rows), c = i % PL.cols, r = Math.floor(i / PL.cols);
  const u0 = c / PL.cols, u1 = (c + 1) / PL.cols, v1 = 1 - r / PL.rows, v0 = 1 - (r + 1) / PL.rows;
  put('woodDark', boxM(w + 0.1, h + 0.1, 0.08), x, y, z - 0.05);
  put('plaque', quad([-w / 2, -h / 2, 0], [w / 2, -h / 2, 0], [w / 2, h / 2, 0], [-w / 2, h / 2, 0], [[u0, v0], [u1, v0], [u1, v1], [u0, v1]]), x, y, z);
}

function shop(put, lot, idx) {
  const { w, d, floors, bays } = lot;
  const top = H1 + (floors === 2 ? H2 : 0.5) + lot.lift;
  const bw = (w - 0.7) / bays;
  put('stone', boxM(w, 1.5, d + 0.1), 0, -0.6, -d / 2);                          // 台基 (reaches below sloping ground)
  put('brick', boxM(w - 0.04, top - 0.1, d - 0.25), 0, (top - 0.1) / 2 + 0.1, -d / 2 - 0.13);
  for (const sx of [-1, 1]) {                                                    // 墀头 piers
    put('brick', boxM(0.36, top, 0.6), sx * (w / 2 - 0.18), top / 2, -0.05);
    put('stone', boxM(0.46, 0.18, 0.72), sx * (w / 2 - 0.18), top - 0.09, -0.02);
  }
  for (let i = 0; i < bays; i++) {
    const x = -w / 2 + 0.35 + bw * (i + 0.5);
    const open = (i + lot.open) % 3 === 0;
    panel(put, open ? 2 : 0, x, 0.15, bw - 0.14, H1 - 0.75, -0.12);
    if (floors === 2) {
      panel(put, 1, x, H1 + 0.75 + lot.lift / 2, bw - 0.45, 1.65, 0.0);
      put('stone', boxM(bw - 0.3, 0.1, 0.2), x, H1 + 0.7 + lot.lift / 2, -0.02);
    }
  }
  for (let i = 0; i <= bays; i++) {                                              // 柱
    const x = -w / 2 + 0.35 + bw * i;
    put('wood', new THREE.CylinderGeometry(0.12, 0.13, H1 - 0.45, 8, 1, true), x, (H1 - 0.45) / 2 + 0.15, 0.02);
    put('stone', new THREE.CylinderGeometry(0.19, 0.21, 0.2, 8), x, 0.22, 0.02);
  }
  put('paint', boxM(w - 0.7, 0.34, 0.16), 0, H1 - 0.45, 0.04);                   // 额枋
  put('gold', boxM(w - 0.7, 0.04, 0.17), 0, H1 - 0.6, 0.045);

  if (floors === 2) {
    tiles(put, w - 0.1, 0.95, H1 - 0.05, -0.05, H1 + 0.45, { cap: true });       // 披檐
    put('woodDark', boxM(w - 0.1, 0.12, 0.08), 0, H1 - 0.12, 0.9);
    if (lot.balcony) {
      for (let x = -w / 2 + 0.45; x <= w / 2 - 0.45; x += 0.42) put('wood', boxM(0.07, 0.7, 0.06), x, H1 + 0.85, 0.3);
      for (const y of [H1 + 0.55, H1 + 1.22]) put('wood', boxM(w - 0.75, 0.09, 0.1), 0, y, 0.3);
    }
  }

  // main 硬山 roof with a slight 举折 curve
  const zF = 0.75, zB = -d - 0.4, zR = -d / 2, rise = d * 0.27, zm1 = zF + (zR - zF) * 0.5, zm2 = zB + (zR - zB) * 0.5;
  tiles(put, w, zF, top - 0.08, zm1, top + rise * 0.36, { cap: true });
  tiles(put, w, zm1, top + rise * 0.36, zR, top + rise);
  tiles(put, w, zB, top - 0.08, zm2, top + rise * 0.36);
  tiles(put, w, zm2, top + rise * 0.36, zR, top + rise);
  put('woodDark', boxM(w, 0.14, 0.1), 0, top - 0.17, zF - 0.06);
  for (let x = -w / 2 + 0.3; x < w / 2 - 0.2; x += 0.45) put('wood', boxM(0.1, 0.1, 0.75), x, top - 0.16, 0.3);   // 椽头
  for (const sx of [-1, 1]) {                                                    // 山墙
    const x = sx * (w / 2 - 0.02), pts = [[0, top - 0.1], [zm1, top + rise * 0.34], [zR, top + rise - 0.03], [zm2, top + rise * 0.34], [-d, top - 0.1]];
    for (let i = 0; i + 1 < pts.length; i++) {
      const [za, ya] = pts[i], [zb, yb] = pts[i + 1], base = top - 0.12;
      const a = [x, base, za], b = [x, base, zb], c = [x, yb, zb], e = [x, ya, za];
      const uv = [[0, 0], [za - zb, 0], [za - zb, yb - base], [0, ya - base]];
      put('brick', sx > 0 ? quad(a, b, c, e, uv) : quad(b, a, e, c, uv));
    }
    put('rib', boxM(0.3, 0.55, 0.34), sx * (w / 2 - 0.15), top + rise + 0.3, zR);   // 脊吻
    put('rib', boxM(0.12, 0.24, 0.12), sx * (w / 2 - 0.34), top + rise + 0.66, zR);
  }
  put('rib', boxM(w, 0.34, 0.3), 0, top + rise + 0.14, zR);                      // 正脊

  plaque(put, idx, 0, H1 - 0.45, 0.2, Math.min(3.0, w * 0.34), 0.72);
  if (lot.lanterns) for (const i of [0, bays]) lantern(put, -w / 2 + 0.35 + bw * i + (i ? -0.45 : 0.45), H1 - 1.0, 0.62);
}

function stageHouse(put, plaqueIdx) {
  const w = 12, d = 7.5, base = 1.25, colH = 3.9, top = base + colH;
  put('brick', boxM(w, base + 0.9, d), 0, (base - 0.9) / 2, -d / 2);
  put('stone', boxM(w + 0.3, 0.16, d + 0.3), 0, base + 0.02, -d / 2);
  put('brick', boxM(w - 0.6, colH, 0.3), 0, base + colH / 2, -d + 0.3);
  for (let i = 0; i < 5; i++) panel(put, 0, -4 + i * 2, base + 0.1, 1.85, 2.9, -d + 0.47);
  for (const x of [-5.5, -2.2, 2.2, 5.5]) for (const z of [-0.35, -d + 1.6]) {
    put('wood', new THREE.CylinderGeometry(0.19, 0.21, colH, 12), x, base + colH / 2, z);
    put('stone', new THREE.CylinderGeometry(0.3, 0.34, 0.3, 12), x, base + 0.2, z);
  }
  put('paint', boxM(w - 0.4, 0.5, 0.22), 0, top - 0.35, -0.3);
  put('gold', boxM(w - 0.4, 0.05, 0.24), 0, top - 0.62, -0.3);
  const zF = 1.3, zB = -d - 0.9, zR = -d / 2, rise = 2.5;
  tiles(put, w + 2.0, zF, top, zF - 2.3, top + 0.8, { cap: true });
  tiles(put, w + 0.6, zF - 2.3, top + 0.8, zR, top + rise);
  tiles(put, w + 2.0, zB, top, zB + 2.3, top + 0.8, { cap: true });
  tiles(put, w + 0.6, zB + 2.3, top + 0.8, zR, top + rise);
  put('woodDark', boxM(w + 2.0, 0.2, 0.14), 0, top - 0.1, zF - 0.08);
  put('rib', boxM(w + 0.4, 0.42, 0.36), 0, top + rise + 0.16, zR);
  for (const sx of [-1, 1]) {
    put('rib', boxM(0.4, 0.85, 0.42), sx * (w / 2 + 0.1), top + rise + 0.5, zR);
    put('brick', boxM(0.2, 1.1, 3.6), sx * (w / 2 - 0.1), top + 0.3, zR);
  }
  plaque(put, plaqueIdx, 0, top - 0.35, -0.14, 3.4, 0.9);
  for (const x of [-4.4, -2.9, 2.9, 4.4]) lantern(put, x, top - 1.1, 0.35);
}

// ---------- textures ----------
function latticeCanvases() {
  const W = 1024, H = 512, mk = () => { const c = document.createElement('canvas'); c.width = W; c.height = H; return c; };
  const col = mk(), glow = mk(), g = col.getContext('2d'), e = glow.getContext('2d');
  e.fillStyle = '#000'; e.fillRect(0, 0, W, H);
  const rect = (ctx, c, x, y, w, h) => { ctx.fillStyle = c; ctx.fillRect(x, y, w, h); };
  const bars = (x, y, w, h, step) => {
    g.strokeStyle = e.strokeStyle = '#000';
    for (let i = x + step; i < x + w - 4; i += step) { rect(g, '#4a2418', i - 3, y, 6, h); rect(e, '#000', i - 3, y, 6, h); }
    for (let j = y + step; j < y + h - 4; j += step) { rect(g, '#4a2418', x, j - 3, w, 6); rect(e, '#000', x, j - 3, w, 6); }
  };
  // 0 格扇门: two leaves, paper behind wooden lattice
  rect(g, '#8a3f27', 0, 0, 256, H);
  for (const x of [14, 134]) {
    rect(g, '#bda77f', x, 18, 108, 300); rect(e, '#b9813f', x, 18, 108, 300); bars(x, 18, 108, 300, 27);
    g.strokeStyle = '#5a2616'; g.lineWidth = 6; g.strokeRect(x, 18, 108, 300);
    rect(g, '#6f3020', x, 336, 108, 44); rect(g, '#6f3020', x, 396, 108, 98);
    g.strokeStyle = '#c08a48'; g.lineWidth = 4; g.strokeRect(x + 14, 410, 80, 70); g.strokeRect(x + 14, 344, 80, 28);
  }
  rect(g, '#3a1a0e', 126, 0, 4, H);
  // 1 上层格窗
  rect(g, '#8a3f27', 256, 0, 256, H); rect(g, '#b4a079', 276, 24, 216, 464); rect(e, '#a8743a', 276, 24, 216, 464);
  bars(276, 24, 216, 464, 43); rect(g, '#8a3f27', 374, 0, 20, H); rect(e, '#000', 374, 0, 20, H);
  // 2 敞开铺面: warm interior, 酒旗, jars on shelves, counter with baskets
  const bg = g.createLinearGradient(0, 0, 0, H); bg.addColorStop(0, '#3b2a1c'); bg.addColorStop(1, '#8a6a44');
  g.fillStyle = bg; g.fillRect(512, 0, 256, H); rect(e, '#7a5020', 512, 40, 256, 420);
  const r = rng(31);
  const blob = (x, y, rx, ry, c) => { g.fillStyle = c; g.beginPath(); g.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2); g.fill(); };
  for (const y of [190, 280]) {
    rect(g, '#6b442a', 524, y, 232, 9);
    for (let x = 546; x < 744; x += 34 + r() * 12) {
      const rx = 9 + r() * 7, ry = 13 + r() * 12, c = ['#7c3b22', '#a9793f', '#3f3a34', '#b7a589', '#5d2f1d'][Math.floor(r() * 5)];
      blob(x, y - ry, rx, ry, c); rect(g, c, x - rx * 0.5, y - ry * 2 - 5, rx, 7); blob(x, y - ry, rx * 0.55, rx * 0.55, '#b8331f');
    }
  }
  for (const x of [560, 640, 720]) { rect(g, '#2a170c', x - 1, 36, 3, 40); blob(x, 88, 17, 14, '#c0301f'); }
  rect(g, '#6a3a22', 534, 388, 212, 124); rect(g, '#9a6a40', 524, 372, 232, 20);
  for (const x of [565, 640, 715]) { blob(x, 368, 30, 12, '#a07a3c'); for (let i = 0; i < 9; i++) blob(x - 20 + r() * 40, 356 + r() * 8, 7, 6, ['#c8862d', '#a5432a', '#d8c690'][Math.floor(r() * 3)]); }
  g.strokeStyle = '#4a2413'; g.lineWidth = 5; g.strokeRect(550, 405, 82, 88); g.strokeRect(648, 405, 82, 88);
  rect(g, '#7a2a1c', 512, 0, 256, 38); rect(g, '#c59a48', 512, 34, 256, 4);
  return [col, glow];
}

function plaqueCanvas(names) {
  const c = document.createElement('canvas'); c.width = PL.cols * PL.w; c.height = PL.rows * PL.h;
  const g = c.getContext('2d'), skins = [['#241a14', '#e6c47a'], ['#5a1d18', '#f0d594'], ['#1d2a22', '#e3c886'], ['#d9cdb0', '#3a1f12']];
  g.textAlign = 'center'; g.textBaseline = 'middle';
  for (let i = 0; i < PL.cols * PL.rows; i++) {
    const name = names[i % names.length].slice(0, 8), [bg, fg] = skins[(i * 7) % skins.length];
    const x = (i % PL.cols) * PL.w, y = Math.floor(i / PL.cols) * PL.h;
    g.fillStyle = bg; g.fillRect(x, y, PL.w, PL.h);
    g.strokeStyle = '#b8924a'; g.lineWidth = 3; g.strokeRect(x + 4, y + 4, PL.w - 8, PL.h - 8);
    g.fillStyle = fg; g.font = `700 ${name.length <= 4 ? 38 : name.length <= 6 ? 28 : 21}px "STKaiti","KaiTi","Noto Serif CJK SC","Songti SC",serif`;
    g.fillText(name, x + PL.w / 2, y + PL.h / 2 + 2);
  }
  return c;
}

// ---------- scene ----------
/** names: one string per lot (shop signboards). Returns { group, colliders, update }. */
export function buildGujie(scene, { layout, names, heightAt, base = './' }) {
  const { lots, stage } = layout;
  if (!lots.length) return null;
  const { bins, put, frame } = builder();
  const colliders = [];
  const place = (lot, fn, height) => {
    const y = heightAt(lot.x, lot.z);
    frame(lot.x, y, lot.z, lot.rot);
    fn();
    const p = lotRect(lot, 0, 0.1), xs = p.map((q) => q[0]), zs = p.map((q) => q[1]);
    colliders.push({ p, top: y + height, minx: Math.min(...xs), maxx: Math.max(...xs), minz: Math.min(...zs), maxz: Math.max(...zs) });
  };
  lots.forEach((lot, i) => place(lot, () => shop(put, lot, i), 9));
  if (stage) place(stage, () => stageHouse(put, lots.length), 8);

  const loader = new THREE.TextureLoader();
  const tex = (file, metres, srgb) => {
    const t = loader.load(base + file);
    t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(1 / metres, 1 / metres); t.anisotropy = 4;
    if (srgb) t.colorSpace = THREE.SRGBColorSpace;
    return t;
  };
  const std = (o) => new THREE.MeshStandardMaterial({ roughness: 0.82, metalness: 0, ...o });
  const [latCol, latGlow] = latticeCanvases().map((c) => { const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; });
  const plq = new THREE.CanvasTexture(plaqueCanvas(names)); plq.colorSpace = THREE.SRGBColorSpace; plq.anisotropy = 4;
  const mats = {
    brick: std({ map: tex('tex/s5/jinnan_weathered_blue_brick_albedo.webp', 1.6, true), normalMap: tex('tex/s5/jinnan_weathered_blue_brick_normal.webp', 1.6), color: new THREE.Color(1.35, 1.35, 1.35) }),
    stone: std({ map: tex('tex/large_grey_tiles_Diffuse.webp', 2.4, true), color: 0xc9c5bb }),
    roof: std({ map: tex('tex/roof_tiles_Diffuse.webp', 2.0, true), color: 0x6c7276, side: THREE.DoubleSide }),
    roofdark: std({ color: 0x3a2a20 }),
    rib: std({ color: 0x4a5055, roughness: 0.7 }),
    wood: std({ color: 0x8e3f28, roughness: 0.65 }),
    woodDark: std({ color: 0x4a2f22 }),
    paint: std({ color: 0x2f5d57 }),
    gold: std({ color: 0xc59a48, roughness: 0.45, metalness: 0.4 }),
    lattice: std({ map: latCol, emissiveMap: latGlow, emissive: 0xffffff, emissiveIntensity: 0.1, roughness: 0.6 }),
    plaque: std({ map: plq, emissiveMap: plq, emissive: 0xffffff, emissiveIntensity: 0.05, roughness: 0.5 }),
    lantern: std({ color: 0xc4231c, emissive: 0xff3a18, emissiveIntensity: 0.12, roughness: 0.55 }),
  };

  const group = new THREE.Group(); group.name = 'gujie_street';
  const detail = [];
  for (const [id, list] of bins) {
    const key = id.split(':')[0], m = new THREE.Mesh(mergeGeometries(list), mats[key]);
    m.name = 'gujie_' + id; m.castShadow = !['lattice', 'plaque', 'rib'].includes(key); m.receiveShadow = true;
    m.geometry.computeBoundingSphere();
    if (DETAIL.includes(key)) detail.push(m);
    group.add(m); list.forEach((g) => g.dispose());
  }
  scene.add(group);

  let lastNight = -1;
  const update = (night, eye) => {
    if (eye) for (const m of detail) { const b = m.geometry.boundingSphere; m.visible = Math.hypot(eye.x - b.center.x, eye.z - b.center.z) - b.radius < DETAIL_R - CHUNK / 2; }
    if (Math.abs(night - lastNight) < 0.02) return;
    lastNight = night;
    mats.lattice.emissiveIntensity = 0.1 + night * 0.8;
    mats.lantern.emissiveIntensity = 0.12 + night * 1.5;
    mats.plaque.emissiveIntensity = 0.05 + night * 0.35;
  };
  return { group, colliders, update };
}

// ---------- keep the frontage clear of instanced trees / lamps placed by other layers ----------
const CELL_M = 12;
// rectangles bucketed on a CELL_M grid: a point test looks at the two or three lots near it, not all of them
function rectIndex(rects) {
  const grid = new Map();
  for (const p of rects) {
    const xs = p.map((q) => q[0]), zs = p.map((q) => q[1]);
    for (let i = Math.floor(Math.min(...xs) / CELL_M); i <= Math.floor(Math.max(...xs) / CELL_M); i++)
      for (let j = Math.floor(Math.min(...zs) / CELL_M); j <= Math.floor(Math.max(...zs) / CELL_M); j++) {
        const k = i * 4096 + j; (grid.get(k) || grid.set(k, []).get(k)).push(p);
      }
  }
  return (x, z) => !!grid.get(Math.floor(x / CELL_M) * 4096 + Math.floor(z / CELL_M))?.some((p) => inPoly(x, z, p));
}

export function makeFrontageSweep(scene, layout, skip) {
  const rects = [...layout.lots, layout.stage].filter(Boolean);
  if (!rects.length) return () => {};
  const tall = rects.map((l) => lotRect(l, 0, 3.6));
  const inTall = rectIndex(tall), inLow = rectIndex(rects.map((l) => lotRect(l, 0, 0.6)));
  const xs = tall.flat().map((p) => p[0]), zs = tall.flat().map((p) => p[1]);
  const x0 = Math.min(...xs), x1 = Math.max(...xs), z0 = Math.min(...zs), z1 = Math.max(...zs);
  const seen = new WeakMap(), zero = new THREE.Matrix4().makeScale(0, 0, 0), m = new THREE.Matrix4();
  let list = [], frame = 0;
  return () => {
    if (frame++ % 30 === 0 && (frame <= 600 || (globalThis.window?.__yhPending || 0) > 0)) { list = []; scene.traverse((o) => { if (o.isInstancedMesh && o.parent !== skip) list.push(o); }); }
    for (const o of list) {
      const key = o.instanceMatrix.version * 1e7 + o.count;
      if (seen.get(o) === key) continue;
      o.updateWorldMatrix(true, false);
      if (!o.geometry.boundingBox) o.geometry.computeBoundingBox();
      const bb = o.geometry.boundingBox, hGeo = bb.max.y - bb.min.y, W = o.matrixWorld.elements, A = o.instanceMatrix.array;
      let changed = false;
      for (let i = 0, k = 0; i < o.count; i++, k += 16) {
        const px = A[k + 12], py = A[k + 13], pz = A[k + 14];
        const x = W[0] * px + W[4] * py + W[8] * pz + W[12];
        if (x < x0 || x > x1) continue;
        const z = W[2] * px + W[6] * py + W[10] * pz + W[14];
        if (z < z0 || z > z1) continue;
        const h = hGeo * Math.hypot(A[k + 4], A[k + 5], A[k + 6]) * Math.hypot(W[4], W[5], W[6]);
        if (h === 0 || !(h > 2.4 || bb.min.y > 1.5 ? inTall : inLow)(x, z)) continue;
        o.setMatrixAt(i, m.copy(zero).setPosition(px, py, pz)); changed = true;
      }
      if (changed) o.instanceMatrix.needsUpdate = true;
      seen.set(o, o.instanceMatrix.version * 1e7 + o.count);
    }
  };
}
