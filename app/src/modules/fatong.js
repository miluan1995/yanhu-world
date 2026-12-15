// veg-fatong · procedural 法桐 / 二球悬铃木 (Platanus × acerifolia) street tree. Own code, MIT like the repo; 0 B texture files
// (leaf atlas drawn on a canvas at runtime, bark is a GLSL Voronoi camouflage; no photo pixels anywhere).
// Spec (work/veg-fatong/RESEARCH.md): 杯状形 "三股六叉十二枝" — clear trunk, 3 scaffolds ~120° apart in plan, ~45° from the
// trunk axis, each ×2 ×2 → 12 limbs with an open cup centre; mature 河东街 trees (planted 1988) carry thick knuckles at the cut
// points, each throwing 3–8 long arching shoots that close into a dome. Leaf: palmately 5-lobed, 10–24 cm, 1–2 coarse teeth per
// lobe, 3 main veins, petiole 3–10 cm; twigs red-brown, zig-zag. Bark: sheds in large plates → cream / olive / grey-brown mosaic,
// finer on thinner limbs; old trunks rougher and darker low down.
// Output per preset: one bark geometry (tube sweeps, attribute aR = local radius) + one leaf geometry (twig-cluster cards merged
// on the CPU: position/normal(bent)/uv(atlas)/color(AO·variation)) → the pool instances each as one draw (+1 impostor draw).
import * as THREE from 'three';

export const FATONG = {
  // 济南冷水路 2026 / 新疆 2026 / 运城国槐参照: 胸径 15 cm, H 6.5 m, 分枝点 2.8 m, 冠幅 3.5 m
  young: { seed: 7, dbh: 0.15, clear: 2.8, H: 6.5, crown: 3.5, flare: 0.25, band: 0,
    L: [0.7, 0.58, 0.48], el: [28, 23, 19], az2: 30, az3: 15, limbR: [0.055, 0.04, 0.03], knuckle: 1.25,
    shoots: [3, 4], shootLen: [0.85, 1.45], shootEl: [4, 34], shootR: 0.016, droop: 0.08, sec: [1, 2], secLen: [0.35, 0.55], secR: 0.007,
    // v2 (fix "lollipop"): leafy twig clusters also along the upper L1 / L2 / L3 scaffolds (limbLeaf = start fraction per order,
    // limbLeafK = density ×) so the crown reaches down toward the 2.8 m branch point; thinner radial counts pay for the cards
    limbLeaf: [0.2, 0.1, 0.0], limbLeafK: 2.2,
    card: [0.6, 0.8], cardsPerM: 7.2, contrast: 0.6, radial: [8, 6, 5, 3, 3, 3] },
  // 河东街 1988 法桐, ~38 a: 胸径 50 cm, H 15 m, 枝下高 3.2 m, 冠幅 13 m 【估】
  mature: { seed: 19, dbh: 0.5, clear: 3.2, H: 15, crown: 13, flare: 0.32, band: 1,
    // v2: scaffolds a little shorter / steeper and low shoots less flat → crown 13 m (was 14.6–15.1 m), H 15 kept
    L: [1.4, 1.2, 1.0], el: [40, 33, 27], az2: 30, az3: 15, limbR: [0.19, 0.14, 0.105], knuckle: 1.55,
    shoots: [4, 8], shootLen: [2.3, 8.4], shootEl: [6, 52], shootR: 0.06, droop: 0.26, sec: [3, 4], secLen: [1.3, 2.3], secR: 0.024,
    card: [0.95, 1.25], cardsPerM: 2.8, contrast: 1, radial: [14, 9, 8, 4, 4, 3] },
};

const rng = (seed) => { let s = seed >>> 0 || 1; return () => ((s = (s * 16807) % 2147483647) / 2147483647); };
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const UP = V(0, 1, 0);
const fromAz = (azDeg, elDeg) => { const a = azDeg * Math.PI / 180, e = elDeg * Math.PI / 180; return V(Math.sin(e) * Math.cos(a), Math.cos(e), Math.sin(e) * Math.sin(a)); };   // el = angle from vertical

// ── tube sweep with parallel-transport frames; u = angle·r (m), v = arc length (m); aR = radius ──────────────────────────
function tube(B, pts0, rads0, nR) {
  return rads0[0] < 0.03 ? tubeRaw(B, pts0, rads0, nR) : tubeCap(B, pts0, rads0, nR);   // thin twigs: open tips are sub-pixel
}
function tubeCap(B, pts0, rads0, nR) {
  const m = pts0.length, ed = pts0[m - 1].clone().sub(pts0[m - 2]).normalize(), pts = [...pts0, pts0[m - 1].clone().addScaledVector(ed, rads0[m - 1] * 0.6)], rads = [...rads0, rads0[m - 1] * 0.15];   // closed tip: no see-through rim
  return tubeRaw(B, pts, rads, nR);
}
function tubeRaw(B, pts, rads, nR) {
  const n = pts.length, base = B.P.length / 3; let Nn = null, vlen = 0; const T = V(), prevT = V(), q = new THREE.Quaternion();
  for (let i = 0; i < n; i++) {
    T.copy(pts[Math.min(i + 1, n - 1)]).sub(pts[Math.max(i - 1, 0)]).normalize();
    if (!Nn) { Nn = Math.abs(T.y) < 0.9 ? V().crossVectors(T, UP).normalize() : V(1, 0, 0).cross(T).normalize(); }
    else { q.setFromUnitVectors(prevT, T); Nn.applyQuaternion(q); Nn.sub(T.clone().multiplyScalar(Nn.dot(T))).normalize(); }
    prevT.copy(T); const Bn = V().crossVectors(T, Nn); if (i) vlen += pts[i].distanceTo(pts[i - 1]);
    const r = rads[i];
    for (let j = 0; j <= nR; j++) { const a = j / nR * Math.PI * 2, c = Math.cos(a), s = Math.sin(a);
      const nx = Nn.x * c + Bn.x * s, ny = Nn.y * c + Bn.y * s, nz = Nn.z * c + Bn.z * s;
      B.P.push(pts[i].x + nx * r, pts[i].y + ny * r, pts[i].z + nz * r); B.N.push(nx, ny, nz); B.UV.push(a * Math.max(r, 0.004), vlen); B.R.push(r); }
  }
  for (let i = 0; i < n - 1; i++) for (let j = 0; j < nR; j++) { const a = base + i * (nR + 1) + j, b = a + nR + 1;
    B.I.push(a, b, a + 1, a + 1, b, b + 1); }
}

// a limb: from p0 along dir, length L, n segments; dir bends by `bend` (a vector per metre) and gnarl jitter
function limbPath(rnd, p0, dir, L, n, bend, gnarl) {
  const pts = [p0.clone()], d = dir.clone().normalize(), p = p0.clone(), st = L / n;
  for (let i = 1; i <= n; i++) {
    d.addScaledVector(bend, st).add(V(rnd() - 0.5, (rnd() - 0.5) * 0.5, rnd() - 0.5).multiplyScalar(gnarl)).normalize();
    p.addScaledVector(d, st); pts.push(p.clone()); }
  return pts;
}
const taper = (n, r0, r1, bulge = 0) => Array.from({ length: n + 1 }, (_, i) => { const t = i / n; let r = r0 + (r1 - r0) * Math.pow(t, 0.8);
  if (bulge) r *= 1 + bulge * Math.exp(-Math.pow((t - 0.93) / 0.07, 2)); return r; });

// ── skeleton + leaf anchors ─────────────────────────────────────────────────────────────────────────────────────────────
export function fatongSkeleton(P) {
  const rnd = rng(P.seed), B = { P: [], N: [], UV: [], R: [], I: [] }, leafSegs = [], knuckles = [];
  const rB = P.dbh / 2, head = V((rnd() - 0.5) * 0.08 * P.clear, P.clear, (rnd() - 0.5) * 0.08 * P.clear);
  // trunk: root flare + slight bow, ends a little above the head so the scaffolds grow out of it
  const tn = 9, tp = [], tr = [];
  for (let i = 0; i <= tn; i++) { const t = i / tn, y = t * (P.clear + 0.25 * rB * 4);
    const off = head.clone().multiplyScalar(Math.pow(t, 1.6)); tp.push(V(off.x + Math.sin(t * 3) * 0.01, y, off.z));
    tr.push(rB * (1.08 - 0.22 * t) * (1 + P.flare * Math.exp(-y / 0.35))); }
  tube(B, tp, tr, P.radial[0]);
  const az0 = rnd() * 360, R = P.radial;
  const limbs = [];   // L1..L3
  for (let k = 0; k < 3; k++) {
    const az1 = az0 + k * 120 + (rnd() - 0.5) * 16, d1 = fromAz(az1, P.el[0] + (rnd() - 0.5) * 6);
    const p1 = head.clone().add(V(0, -0.15 * rB * 4, 0)), L1 = P.L[0] * (0.9 + rnd() * 0.2);
    const pts1 = limbPath(rnd, p1, d1, L1, 4, V(0, 0.08, 0), 0.05); tube(B, pts1, taper(4, P.limbR[0], P.limbR[1] * 1.1, 0.25), R[1]);
    if (P.limbLeaf && P.limbLeaf[0] != null) leafSegs.push({ pts: pts1, t0: P.limbLeaf[0], kind: 3 });
    for (const s2 of [-1, 1]) {
      const az2 = az1 + s2 * P.az2 + (rnd() - 0.5) * 8, d2 = fromAz(az2, P.el[1] + (rnd() - 0.5) * 6), L2 = P.L[1] * (0.85 + rnd() * 0.3);
      const pts2 = limbPath(rnd, pts1[4], d2, L2, 4, V(0, 0.06, 0), 0.06); tube(B, pts2, taper(4, P.limbR[1], P.limbR[2] * 1.1, 0.3), R[2]);
      if (P.limbLeaf && P.limbLeaf[1] != null) leafSegs.push({ pts: pts2, t0: P.limbLeaf[1], kind: 3 });
      for (const s3 of [-1, 1]) {
        const az3 = az2 + s3 * P.az3 + (rnd() - 0.5) * 8, d3 = fromAz(az3, P.el[2] + (rnd() - 0.5) * 6), L3 = P.L[2] * (0.85 + rnd() * 0.3);
        const pts3 = limbPath(rnd, pts2[4], d3, L3, 4, V(0, 0.05, 0), 0.06);
        tube(B, pts3, taper(4, P.limbR[2], P.limbR[2] * 0.82, P.knuckle - 1), R[2]);
        knuckles.push({ p: pts3[4], az: az3, d: d3 }); limbs.push(pts3); if (!P.band) leafSegs.push({ pts: pts3, t0: P.limbLeaf ? P.limbLeaf[2] : 0.3, kind: 3 });
      }
    }
  }
  // shoots from every knuckle (pollard head), arching outward; secondaries carry the leaf clusters
  for (const kn of knuckles) {
    const ns = P.shoots[0] + Math.floor(rnd() * (P.shoots[1] - P.shoots[0] + 1));
    for (let s = 0; s < ns; s++) {
      const az = kn.az + (rnd() - 0.5) * 100, ue = Math.pow(rnd(), 1.3), el = P.shootEl[0] + ue * (P.shootEl[1] - P.shootEl[0]), L = P.shootLen[1] - (ue * 0.8 + rnd() * 0.2) * (P.shootLen[1] - P.shootLen[0]);   // upright shoots longest → dome
      const out = fromAz(az, 90); const d = fromAz(az, el), nseg = P.band ? 5 : 4;
      // arch: outward pull + gravity grows toward the tip (bend vector per metre)
      const st = kn.p.clone().add(V(rnd() - 0.5, rnd() * 0.6, rnd() - 0.5).multiplyScalar(P.limbR[2] * 1.6));   // shoots spread over the knuckle, not one point
      const dr = P.droop * (0.6 + ue * 1.4);   // low outward shoots arch over and hang (skirt of the dome)
      const pts = limbPath(rnd, st, d, L, nseg, out.clone().multiplyScalar(dr * 0.1).add(V(0, -dr * 0.12, 0)), 0.14);
      const r0 = P.shootR * (0.8 + rnd() * 0.4); tube(B, pts, taper(nseg, r0, r0 * 0.22), R[3]);
      leafSegs.push({ pts, t0: P.band ? 0.3 : 0.15, kind: 1 });
      const nsec = P.sec[0] + Math.floor(rnd() * (P.sec[1] - P.sec[0] + 1));
      for (let j = 0; j < nsec; j++) {
        const t = 0.4 + 0.55 * (j + rnd() * 0.8) / nsec, i0 = Math.min(nseg - 1, Math.floor(t * nseg)), f = t * nseg - i0;
        const p0 = pts[i0].clone().lerp(pts[i0 + 1], f), sd = pts[i0 + 1].clone().sub(pts[i0]).normalize();
        const side = V().crossVectors(sd, UP).normalize().multiplyScalar(j % 2 ? 1 : -1);
        const dd = sd.clone().multiplyScalar(0.55).add(side.multiplyScalar(0.8)).add(V(0, (rnd() - 0.6) * 0.5, 0)).normalize();
        const Ls = P.secLen[0] + rnd() * (P.secLen[1] - P.secLen[0]);
        const sp = limbPath(rnd, p0, dd, Ls, 2, V(0, -0.15 * P.droop, 0), 0.15); tube(B, sp, taper(2, P.secR, P.secR * 0.4), R[5]);
        leafSegs.push({ pts: sp, t0: 0.15, kind: 2 });
      }
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(B.P, 3)); geo.setAttribute('normal', new THREE.Float32BufferAttribute(B.N, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(B.UV, 2)); geo.setAttribute('aR', new THREE.Float32BufferAttribute(B.R, 1)); geo.setIndex(B.I);
  return { bark: geo, leafSegs, knuckles, rnd };
}

// ── leaves: twig-cluster cards on the outer shoots/secondaries, bent normals from the crown ellipsoid, AO in vertex colour ─
export function fatongLeaves(P, S) {
  const rnd = rng(P.seed * 31 + 5), cards = [];
  for (const seg of S.leafSegs) {
    const n = seg.pts.length - 1; let len = 0; for (let i = 0; i < n; i++) len += seg.pts[i].distanceTo(seg.pts[i + 1]);
    const cnt = Math.max(1, Math.round(len * (1 - seg.t0) * P.cardsPerM * (seg.kind === 2 ? 1.25 : seg.kind === 3 ? (P.limbLeafK ?? 1) : 1)));
    for (let k = 0; k < cnt; k++) {
      const t = seg.t0 + (1 - seg.t0) * (k + rnd()) / cnt, x = t * n, i0 = Math.min(n - 1, Math.floor(x)), f = x - i0;
      const p = seg.pts[i0].clone().lerp(seg.pts[i0 + 1], f), dir = seg.pts[i0 + 1].clone().sub(seg.pts[i0]).normalize();
      cards.push({ p, dir, s: P.card[0] + rnd() * (P.card[1] - P.card[0]), r: [rnd(), rnd(), rnd(), rnd(), rnd(), rnd()] });
    }
  }
  const bb = new THREE.Box3(); cards.forEach(c => bb.expandByPoint(c.p));
  const cc = bb.getCenter(V()), ext = bb.getSize(V()).multiplyScalar(0.5); cc.y -= ext.y * 0.15;
  const Pp = [], Nn = [], UV = [], C = [], I = [];
  for (const c of cards) {
    const [a, b, e, g, h, k] = c.r;
    const rad = c.p.clone().sub(cc).divide(ext); const radN = rad.clone().normalize();
    // card "up" follows the twig with some droop, normal leans outward/up so clusters face the light like real leaf mosaics
    const up = c.dir.clone().multiplyScalar(0.6).add(V(a - 0.5, -0.25, b - 0.5).multiplyScalar(0.9)).normalize();
    let nrm = radN.clone().add(V(e - 0.5, 0.6 + g * 0.4, h - 0.5)).normalize();
    nrm.sub(up.clone().multiplyScalar(nrm.dot(up))).normalize(); const side = V().crossVectors(up, nrm).normalize();
    const s = c.s, o = c.p.clone().addScaledVector(up, -s * 0.08);
    const corners = [[-0.5, 0], [0.5, 0], [0.5, 1], [-0.5, 1]].map(([u, v]) => o.clone().addScaledVector(side, u * s).addScaledVector(up, v * s));
    const tile = Math.floor(k * 4) % 4, tu = (tile % 2) * 0.5, tv = Math.floor(tile / 2) * 0.5, flip = h > 0.5;
    const bent = radN.clone().multiplyScalar(0.8).add(nrm.clone().multiplyScalar(0.35)).add(V(0, 0.25, 0)).normalize();
    const dr = Math.min(1, rad.length()), ao = 0.76 + 0.24 * THREE.MathUtils.smoothstep(dr, 0.3, 0.95) * (0.8 + 0.2 * Math.max(0, radN.y + 0.3));   // v2: interior AO floor 0.6 → 0.76
    const vlum = (0.86 + a * 0.28) * ao, hueShift = (b - 0.5) * 0.06;
    const base = Pp.length / 3;
    corners.forEach((q, j) => { Pp.push(q.x, q.y, q.z); Nn.push(bent.x, bent.y, bent.z);
      const u = [0, 1, 1, 0][j], v = [0, 0, 1, 1][j]; UV.push(tu + (flip ? 1 - u : u) * 0.5, tv + v * 0.5);
      C.push(vlum * (1 + hueShift), vlum, vlum * (1 - hueShift * 1.5)); });
    I.push(base, base + 1, base + 2, base, base + 2, base + 3);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(Pp, 3)); geo.setAttribute('normal', new THREE.Float32BufferAttribute(Nn, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(UV, 2)); geo.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); geo.setIndex(I);
  return { leaves: geo, cards: cards.length, crownCentre: cc };
}

// ── leaf atlas: 2×2 twig clusters of 5-lobed leaves on a red-brown zig-zag twig, drawn on a canvas; RGB dilated before mips ─
function leafPath(g, L, rnd) {   // leaf with its base at (0,0) pointing −y (canvas up), blade length L
  const lobes = [[0, 1], [-48, 0.86], [48, 0.86], [-98, 0.52], [98, 0.52]].sort((p, q) => p[0] - q[0]);
  const pts = [], add = (ang, r) => { const a = (ang - 90) * Math.PI / 180; pts.push([Math.cos(a) * r * L, Math.sin(a) * r * L]); };
  add(-128, 0.22);
  lobes.forEach(([ang, len], i) => {
    const tw = len * (0.85 + rnd() * 0.2);
    if (i) add(ang - 24, 0.5 * Math.min(len, lobes[i - 1][1]) + 0.08);   // sinus, cut ≈ 1/3–1/2
    add(ang - 13, tw * 0.72); add(ang - 9, tw * 0.66 + 0.04 * rnd()); // tooth
    add(ang, tw);                                                       // lobe tip
    add(ang + 9, tw * 0.66 + 0.04 * rnd()); add(ang + 13, tw * 0.72);
  });
  add(128, 0.22); add(180, 0.1);
  g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath();
}
export function fatongAtlas(size = 512, seed = 3) {
  const cv = document.createElement('canvas'); cv.width = cv.height = size; const g = cv.getContext('2d'), rnd = rng(seed), T = size / 2;
  g.clearRect(0, 0, size, size); g.lineCap = 'round'; g.lineJoin = 'round';
  for (let tile = 0; tile < 4; tile++) {
    const ox = (tile % 2) * T, oy = (1 - Math.floor(tile / 2)) * T;   // canvas y down; uv v up → tile row 0 is the bottom half
    g.save(); g.beginPath(); g.rect(ox, oy, T, T); g.clip(); g.translate(ox + T / 2, oy + T);
    // zig-zag sympodial twig from the bottom centre (card anchor) upward
    const nodes = [[0, 0]]; let x = 0, y = 0; const nn = 5 + (tile % 2);
    for (let i = 0; i < nn; i++) { x += (i % 2 ? 1 : -1) * T * 0.05 + (rnd() - 0.5) * T * 0.03; y -= T * (0.11 + rnd() * 0.03); nodes.push([x, y]); }
    g.strokeStyle = '#6d4a36'; g.lineWidth = T * 0.022; g.beginPath(); nodes.forEach(([a, b], i) => (i ? g.lineTo(a, b) : g.moveTo(a, b))); g.stroke();
    // leaves: alternate, on petioles, largest mid-twig; back row darker (self shading), front row lighter
    const leaves = [];
    nodes.slice(1).forEach(([nx, ny], i) => { const sgn = i % 2 ? 1 : -1, ang = sgn * (0.75 + rnd() * 0.5) + (rnd() - 0.5) * 0.3;
      leaves.push({ nx, ny, ang, L: T * (0.2 + rnd() * 0.07) * (i === nn - 1 ? 0.75 : 1), pet: T * (0.06 + rnd() * 0.04), z: rnd() }); });
    leaves.push({ nx: x, ny: y, ang: (rnd() - 0.5) * 0.4, L: T * 0.17, pet: T * 0.05, z: 1 });
    leaves.sort((p, q) => p.z - q.z);
    for (const lf of leaves) {
      g.save(); g.translate(lf.nx, lf.ny); g.rotate(lf.ang);
      g.strokeStyle = '#7d6a3e'; g.lineWidth = T * 0.01; g.beginPath(); g.moveTo(0, 0); g.lineTo(0, -lf.pet); g.stroke();
      g.translate(0, -lf.pet + lf.L * 0.12); g.rotate((rnd() - 0.5) * 0.25); g.scale(1, 0.92 + rnd() * 0.1);
      const sh = 0.7 + lf.z * 0.45, hue = rnd();   // summer upper side ~#3E5F2A–#4F6E32; a few younger yellow-green
      const c0 = hue < 0.12 ? [143, 168, 74] : [62 + hue * 18, 95 + hue * 16, 42 + hue * 8];
      const grd = g.createLinearGradient(0, 0, 0, -lf.L);
      grd.addColorStop(0, `rgb(${c0.map(v => Math.min(255, v * sh * 0.85) | 0)})`); grd.addColorStop(1, `rgb(${c0.map(v => Math.min(255, v * sh * 1.12) | 0)})`);
      leafPath(g, lf.L, rnd); g.fillStyle = grd; g.fill();
      g.strokeStyle = `rgba(30,45,20,0.45)`; g.lineWidth = T * 0.004; g.stroke();
      // 3 palmate veins from slightly above the base + faint secondaries
      g.strokeStyle = `rgba(190,205,140,${0.35 * sh})`; g.lineWidth = T * 0.006;
      for (const va of [0, -46, 46]) { const a = (va - 90) * Math.PI / 180, r = lf.L * (va ? 0.66 : 0.82); g.beginPath(); g.moveTo(0, -lf.L * 0.03); g.lineTo(Math.cos(a) * r, Math.sin(a) * r); g.stroke(); }
      g.lineWidth = T * 0.003; for (const va of [-96, 96]) { const a = (va - 90) * Math.PI / 180, r = lf.L * 0.4; g.beginPath(); g.moveTo(0, -lf.L * 0.03); g.lineTo(Math.cos(a) * r, Math.sin(a) * r); g.stroke(); }
      g.restore();
    }
    g.restore();
  }
  // dilate RGB into transparent texels so mip levels do not pull in black fringes
  const id = g.getImageData(0, 0, size, size), px = id.data;
  for (let it = 0; it < 6; it++) { const src = px.slice();
    for (let yy = 0; yy < size; yy++) for (let xx = 0; xx < size; xx++) { const i = (yy * size + xx) * 4; if (src[i + 3] > 8) continue;
      let r = 0, gg = 0, b = 0, n = 0;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const x2 = xx + dx, y2 = yy + dy; if (x2 < 0 || y2 < 0 || x2 >= size || y2 >= size) continue;
        const j = (y2 * size + x2) * 4; if (src[j + 3] > 8 || src[j] + src[j + 1] + src[j + 2] > 0) { r += src[j]; gg += src[j + 1]; b += src[j + 2]; n++; } }
      if (n) { px[i] = r / n; px[i + 1] = gg / n; px[i + 2] = b / n; } } }
  const tex = new THREE.DataTexture(new Uint8Array(px.buffer.slice(0)), size, size, THREE.RGBAFormat);
  tex.colorSpace = THREE.SRGBColorSpace; tex.flipY = true; tex.generateMipmaps = true; tex.minFilter = THREE.LinearMipmapLinearFilter; tex.magFilter = THREE.LinearFilter;
  tex.anisotropy = 4; tex.needsUpdate = true; tex.userData.size = size;
  return tex;
}

// ── materials ───────────────────────────────────────────────────────────────────────────────────────────────────────────
const BARK_GLSL = `
vec2 ftH22(vec2 p){ p = vec2(dot(p, vec2(127.1, 311.7)), dot(p, vec2(269.5, 183.3))); return fract(sin(p) * 43758.5453); }
float ftVN(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(ftH22(i).x, ftH22(i + vec2(1.0, 0.0)).x, f.x), mix(ftH22(i + vec2(0.0, 1.0)).x, ftH22(i + vec2(1.0, 1.0)).x, f.x), f.y); }
vec3 ftVor(vec2 p){ vec2 i = floor(p), f = fract(p); float d1 = 8.0, d2 = 8.0, id = 0.0;
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { vec2 gq = vec2(float(x), float(y)); vec2 r = gq + ftH22(i + gq) - f; float d = dot(r, r);
    if (d < d1) { d2 = d1; d1 = d; id = ftH22(i + gq + 17.0).x; } else if (d < d2) d2 = d; }
  return vec3(sqrt(d1), sqrt(d2), id); }
uniform vec3 uBkCream, uBkOlive, uBkOld, uBkRim, uBkBase, uBkTwig, uBkRed; uniform float uBkBand, uBkCon;
varying vec2 vBkUv; varying float vBkR; varying float vBkY;
vec3 ftBark(out float rough){
  float r = vBkR, cell = clamp(r * 0.55, 0.03, 0.13);
  vec2 p = vBkUv / cell * vec2(1.0, 0.6);
  p += (vec2(ftVN(p * 0.6), ftVN(p * 0.6 + 5.3)) - 0.5) * 1.3;
  vec3 v = ftVor(p), v2 = ftVor(p * 0.38 + 11.0);
  float id = v.z; vec3 col = id < 0.42 ? uBkCream : (id < 0.74 ? uBkOlive : uBkOld);
  col = mix(col, uBkOld, step(0.62, v2.z) * 0.45);                       // big plates of older bark
  col = mix(uBkOlive * 1.05, col, uBkCon); col *= 0.92 + 0.16 * ftVN(p * 3.1);
  float e = v.y - v.x; col = mix(col, uBkRim, (1.0 - smoothstep(0.0, 0.035, e)) * (0.35 + 0.5 * step(0.5, fract(id * 7.0)))); // lifted plate rims
  float aa = clamp(length(fwidth(p)) * 0.9 - 0.15, 0.0, 1.0); col = mix(col, (uBkCream + uBkOlive + uBkOld * 1.6) / 3.6, aa);
  col = mix(uBkTwig, col, smoothstep(0.018, 0.04, r)); col = mix(uBkRed, col, smoothstep(0.007, 0.016, r));
  rough = 0.82;
  if (uBkBand > 0.5) { float n = ftVN(vec2(vBkUv.x * 9.0, vBkY * 2.0)), rid = abs(ftVN(vec2(vBkUv.x * 22.0, vBkY * 4.0)) - 0.5) * 2.0;
    float t = 1.0 - smoothstep(0.9, 1.7, vBkY + (n - 0.5) * 0.6); col = mix(col, uBkBase * (0.85 + 0.35 * rid), t); rough = mix(rough, 0.97, t); }
  return col; }
`;
export function barkMaterial(P) {
  const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.85 });
  const U = { uBkCream: 0xdcd9b4, uBkOlive: 0xa7a885, uBkOld: 0x7f7a66, uBkRim: 0x4a473c, uBkBase: 0x6a6152, uBkTwig: 0x8a8d6c, uBkRed: 0x7a5642 };
  const unis = Object.fromEntries(Object.entries(U).map(([k, v]) => [k, { value: new THREE.Color(v) }])); unis.uBkBand = { value: P.band }; unis.uBkCon = { value: P.contrast ?? 1 };
  m.onBeforeCompile = (sh) => { Object.assign(sh.uniforms, unis);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float aR; varying vec2 vBkUv; varying float vBkR; varying float vBkY;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvBkUv = uv; vBkR = aR; vBkY = position.y;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\n' + BARK_GLSL)
      .replace('vec4 diffuseColor = vec4( diffuse, opacity );', 'float bkRough; vec4 diffuseColor = vec4( diffuse * ftBark(bkRough), opacity );')
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = bkRough;'); };
  m.customProgramCacheKey = () => 'fatong-bark2';
  m.userData.avg = new THREE.Color(0x8b8a6e);
  return m;
}
// shared crown light terms (near leaves + impostor), v2: crowns were near black-green on the shade side / interior / at dusk.
//  · sky light scattered through the crown: indirect ×1.35 (leaves transmit ~10–20 %, the interior is lit by many bounces)
//  · diffuse transmission: the sun lights the shaded side through the leaves (bent normal facing away from the sun), yellowed
//  · forward scatter: sun behind the crown toward the eye (wide lobe), scaled by the card's AO (vertex colour) so rims glow most
export const CROWN_LIGHT = (w = '1.0') => `
  { float clW = ${w};
  reflectedLight.indirectDiffuse *= 1.0 + 0.35 * clW;
  #if NUM_DIR_LIGHTS > 0
  { vec3 Ld = directionalLights[0].direction, Lc = directionalLights[0].color, Vd = normalize(vViewPosition);
    float fs = pow(max(dot(Vd, -Ld), 0.0), 2.0), tr = max(dot(normal, -Ld), 0.0);
    // v3: under a warm low sun the glow read uniformly yellow / autumnal. Light through green leaves stays yellow-green, so for a
    // warm sun (linear b/r < 0.7; noon 0xfff3e0 is ~0.75 → warm 0, unchanged) desaturate the light, tint greener and cut forward scatter by ~1/3.
    float warm = 1.0 - smoothstep(0.3, 0.7, Lc.b / max(Lc.r, 1e-4));
    vec3 Lt = mix(Lc, vec3(dot(Lc, vec3(0.2126, 0.7152, 0.0722))), 0.6 * warm) * mix(vec3(1.0, 1.08, 0.72), vec3(0.86, 1.08, 0.70), warm);
    reflectedLight.indirectDiffuse += clW * diffuseColor.rgb * Lt * (fs * 0.7 * (1.0 - 0.33 * warm) + tr * 0.22); }
  #endif
  }`;
export const MIP_ALPHA = (sz) => `{ vec2 tq = vMapUv * ${sz}; float lod = 0.5 * log2(max(dot(dFdx(tq), dFdx(tq)), dot(dFdy(tq), dFdy(tq))));
          diffuseColor.a *= 1.0 + 0.32 * max(lod, 0.0); }`;
// leaves: alpha test with mip-aware coverage boost, both faces lit by the bent normal, paler felted underside, crown light terms
export function leafMaterial(tex) {
  const m = new THREE.MeshStandardMaterial({ map: tex, alphaTest: 0.5, side: THREE.DoubleSide, roughness: 0.78, vertexColors: true });
  const sz = (tex.userData.size || 512).toFixed(1);
  m.onBeforeCompile = (sh) => {
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <map_fragment>', `#include <map_fragment>
        ${MIP_ALPHA(sz)}
        if (!gl_FrontFacing) diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.20, 0.32, 0.11), 0.35);`)
      .replace('#include <normal_fragment_begin>', THREE.ShaderChunk.normal_fragment_begin.replace('normal *= faceDirection;', '').replace('normal = normal * faceDirection;', ''))
      .replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\n' + CROWN_LIGHT()); };
  m.customProgramCacheKey = () => 'fatong-leaf3';
  return m;
}
// impostor bake material for the crown: same mip-aware alpha boost as the near leaves (the 256² tiles sample the atlas ~5 mips
// down; without it the baked crown lost coverage → darker, stripier far cards). Passed to bakeImpostor as N.crownBakeMat.
export function fatongBakeMat(tex) {
  const m = new THREE.MeshStandardMaterial({ map: tex, alphaTest: 0.5, side: THREE.DoubleSide, vertexColors: true });
  const sz = (tex.userData.size || 512).toFixed(1);
  m.onBeforeCompile = (sh) => { sh.fragmentShader = sh.fragmentShader.replace('#include <map_fragment>', '#include <map_fragment>\n' + MIP_ALPHA(sz)); };
  m.customProgramCacheKey = () => 'fatong-bake';
  return m;
}
// far impostor material (call on the clone before ditherFar): crown light terms like the near tree, tone gain to match it at the
// cross-fade, and view-angle fade of each card (aFace = card plane normal) so edge-on cards do not draw as streaks from above.
export const FATONG_FAR_GAIN = [1.3, 0.85];   // [vertical cards, top card], measured near vs far crown luminance (s120 side, a70 aerial)
export function fatongFar(mat, geo, gain = FATONG_FAR_GAIN) {
  if (!geo.attributes.aFace) { const F = [0, 0, 1, 1, 0, 0, 0, 1, 0], a = [];   // bakeImpostor card order: front (XY), side (ZY), top (XZ)
    for (let k = 0; k < 3; k++) for (let j = 0; j < 4; j++) a.push(F[k * 3], F[k * 3 + 1], F[k * 3 + 2]);
    geo.setAttribute('aFace', new THREE.Float32BufferAttribute(a, 3)); }
  const prev = mat.onBeforeCompile, uG = { value: new THREE.Vector2(...(Array.isArray(gain) ? gain : [gain, gain])) };
  mat.onBeforeCompile = (sh, r) => { prev && prev.call(mat, sh, r); sh.uniforms.uFtGain = uG;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 aFace; varying float vFace; varying float vFaceY;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
      { vec4 fw = vec4(transformed, 1.0); vec3 fn = aFace;
        #ifdef USE_INSTANCING
        fw = instanceMatrix * fw; fn = mat3(instanceMatrix) * fn;
        #endif
        fw = modelMatrix * fw; fn = normalize(mat3(modelMatrix) * fn); vFace = abs(dot(fn, normalize(cameraPosition - fw.xyz))); vFaceY = abs(aFace.y); }`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vFace; varying float vFaceY; uniform vec2 uFtGain;')
      .replace('#include <map_fragment>', `#include <map_fragment>
        float ftLeaf = smoothstep(0.004, 0.03, diffuseColor.g - diffuseColor.r);   // baked leaves are green-dominant, baked bark is not
        diffuseColor.rgb *= mix(1.0, mix(uFtGain.x, uFtGain.y, vFaceY), ftLeaf); diffuseColor.a *= smoothstep(0.18, 0.45, vFace) * (1.0 + 0.6 * smoothstep(0.5, 0.95, vFace));`)
      .replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\n' + CROWN_LIGHT('ftLeaf')); };
  const pk = mat.customProgramCacheKey; mat.customProgramCacheKey = () => (pk ? pk.call(mat) : '') + 'fatongFar';
  mat.userData.ftGain = uG; return mat;
}

// ── one tree per preset (cached): { trunk, crown, trunkMat, crownMat, box, crownCentre, colour, tris } — same shape as speciesTree ─
const CACHE = {};
export function fatongTree(age = 'mature', atlasSize = 512) {
  if (CACHE[age]) return CACHE[age];
  const P = FATONG[age] || FATONG.mature, S = fatongSkeleton(P), L = fatongLeaves(P, S);
  const tex = typeof document !== 'undefined' ? fatongAtlas(atlasSize, P.seed) : null;
  const trunkMat = barkMaterial(P), crownMat = tex ? leafMaterial(tex) : null;
  S.bark.computeBoundingBox(); L.leaves.computeBoundingBox(); const box = S.bark.boundingBox.clone().union(L.leaves.boundingBox);
  const tris = { bark: S.bark.index.count / 3, leaves: L.leaves.index.count / 3 };
  return (CACHE[age] = { trunk: S.bark, crown: L.leaves, trunkMat, crownMat, crownBakeMat: tex ? fatongBakeMat(tex) : null, box, crownCentre: L.crownCentre, colour: [0.27, 0.33, 0.3], tris, cards: L.cards,
    barkAvg: trunkMat.userData.avg, spec: P });
}
