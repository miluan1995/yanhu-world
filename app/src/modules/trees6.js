// veg-trees6 · procedural 雪松 (Cedrus deodara), 垂柳 (Salix babylonica), 银杏 (Ginkgo biloba). Own code, MIT like the repo;
// 0 B texture files (leaf / needle atlases drawn on a canvas at runtime, bark is GLSL noise; no photo pixels anywhere).
// Specs: work/veg-trees6/RESEARCH.md (运城 sizes / forms / colours) + RESEARCH_bigstudio.md (techniques):
//  · 雪松: straight excurrent trunk, whorl-like tiers of near-horizontal limbs (cone envelope), limbs sag then turn up at the tip,
//    flat spray plates (needle-mass cards, tilted 10°→30° with height) on the limbs and their laterals + hanging spray cards at
//    lateral / limb tips (小枝常下垂), nodding leader; evergreen grey/blue-green.
//    mature (v2, xuesongShelf): old-deodar form — few wide flat asymmetric shelves with sky gaps, drooping low tips, clothed apex
//    and long nodding leader, softer glaucous blue-green; far stand-in with coverage-preserving mips.
//  · 垂柳: short trunk → 3–5 ascending-arching limbs → arching twigs; long hanging "frond" ribbons (strips of lanceolate leaves on a
//    gravity-hung spine, 0.6–4.5 m) in an outer + inner layer; strand pendulum wind (aSw = hang distance, phase); late-autumn mix.
//    v2: mature H 11 m; own far stand-in (coverage mips, curtain normals, mip bias −1, bottom-dark ramp) keeps the weeping outline.
//  · 银杏: straight leader, loose whorls of stiff straight (jinked) laterals angled up; spur-cluster cards (fan leaves radiating
//    from short shoots); young narrow cone, mature broad ovoid; autumn butter yellow per card (a minority still yellow-green).
// Output per preset: bark geometry (tube sweeps, aR = radius) + foliage geometry (cards/ribbons merged on the CPU: position,
// normal (bent), uv (atlas), color (season colour × AO), aSw (hang, phase)) → a pool draws bark + foliage + impostor = 3 draws.
import * as THREE from 'three';
import { CROWN_LIGHT, MIP_ALPHA } from './fatong.js';
import { CEDAR_V3 } from './vegflags.js';

export const TREES6 = {
  xuesong: {
    // new school / plaza planting: H 5.5, crown 3.0, skirt 0.5 (疏除树干 50 cm 以下主枝), 地径 10 cm 【估 mid of 绛县 nursery sizes】
    young: { seed: 5, H: 5.5, W: 3.0, skirt: 0.5, dbh: 0.11, gap: 0.4, whorl: [4, 6], limbR: 0.022, nod: 0.55, card: [0.45, 0.68], plateM: 6.0, latGap: 0.12, latTube: false, hangK: 0.9, radial: [9, 3, 3] },
    // 机关 / 陵园 tree planted ~1980s–90s: H 15, crown 9, lowest limbs 1.2, DBH 45 【估】
    // v2 (trees6-fix): old-deodar "shelf" form — few wide flat tiers with gaps, drooping lower tips, asymmetric, long nodding leader
    mature: { seed: 11, shelf: true, H: 15, W: 9.2, skirt: 2.2, dbh: 0.45, gap: 1.8, tierN: [9, 6], envK: 0.45, limbR: 0.085, nod: 1.4, card: [0.95, 1.45], plateM: 4.0, latGap: 0.5, hangK: 0.95, radial: [14, 5, 3] },
  },
  chuiliu: {
    // park replant ~5 a: H 5.5, crown 4, branch point 2.2, DBH 12, curtains to ~1.0 m 【估】
    young: { seed: 3, H: 5.5, W: 4.0, trunkH: 2.2, dbh: 0.13, limbs: [4, 5], skirt: 1.0, strandGap: 0.23, strandW: 0.32, L1: 2.3, el1: [8, 22], el2: [8, 30], L2: 0.62, arch: 2.6, radial: [10, 6, 4, 3] },
    // 盐湖 / 禹都湖 / 涑水河 bank ~25 a: H 11, crown 11, branch point 2.0 (3–5 big limbs), DBH 45, curtains to 0.3–1.0 m 【估】
    mature: { seed: 17, H: 11, W: 11, trunkH: 2.3, dbh: 0.45, limbs: [5, 6], skirt: 0.5, strandGap: 0.245, strandW: 0.44, L1: 6.9,   // v2: limbs 6.0→6.9, trunk 2.0→2.3 → H 9.6→11.0 m; strand gap 0.215→0.245 keeps ≤15k tris
      el1: [6, 18], el2: [8, 30], L2: 0.62, arch: 2.6, radial: [14, 8, 5, 3] },
  },
  yinxing: {
    // 2024 tender: 胸径 10, 冠幅 2.5–3, 实生雄株 → narrow cone; H 6.5, clear 2.2 【估】
    young: { seed: 9, H: 6.5, W: 2.8, clear: 2.2, dbh: 0.11, gap: 0.42, whorl: [2, 4], el: [34, 44], shape: 'cone', limbR: 0.03, card: [0.4, 0.56], cardsPerM: 9, secGap: 0.32, radial: [9, 5, 3] },
    // 西高速口 / park ~25–35 a: H 13, crown 8, clear 2.8, DBH 35, broad ovoid open crown 【估】
    mature: { seed: 23, H: 13, W: 8.0, clear: 2.8, dbh: 0.36, gap: 0.62, whorl: [2, 4], el: [58, 40], shape: 'ovoid', limbR: 0.085, card: [0.56, 0.8], cardsPerM: 7.2, secGap: 0.42, radial: [14, 6, 4] },
  },
};
export const TREES6_INFO = {
  xuesong: { zh: '雪松', la: 'Cedrus deodara', id: 've.xuesong', evergreen: true },
  chuiliu: { zh: '垂柳', la: 'Salix babylonica', id: 've.chuiliu' },
  yinxing: { zh: '银杏', la: 'Ginkgo biloba', id: 've.yinxing' },
};

const rng = (seed) => { let s = seed >>> 0 || 1; return () => ((s = (s * 16807) % 2147483647) / 2147483647); };
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const UP = V(0, 1, 0);
const fromAz = (azDeg, elDeg) => { const a = azDeg * Math.PI / 180, e = elDeg * Math.PI / 180; return V(Math.sin(e) * Math.cos(a), Math.cos(e), Math.sin(e) * Math.sin(a)); };   // el from vertical
const lin = (hex) => new THREE.Color(hex);   // sRGB hex → linear (ColorManagement)
const sstep = THREE.MathUtils.smoothstep;

// ── bark: tube sweeps with parallel-transport frames (u = angle·r m, v = arc length m, aR = radius) ─────────────────────────
function tube(B, pts0, rads0, nR) {
  let pts = pts0, rads = rads0; const m = pts0.length;
  if (rads0[0] >= 0.03) { const ed = pts0[m - 1].clone().sub(pts0[m - 2]).normalize(); pts = [...pts0, pts0[m - 1].clone().addScaledVector(ed, rads0[m - 1] * 0.6)]; rads = [...rads0, rads0[m - 1] * 0.15]; }
  const n = pts.length, base = B.P.length / 3; let Nn = null, vlen = 0; const T = V(), prevT = V(), q = new THREE.Quaternion();
  for (let i = 0; i < n; i++) {
    T.copy(pts[Math.min(i + 1, n - 1)]).sub(pts[Math.max(i - 1, 0)]).normalize();
    if (!Nn) Nn = Math.abs(T.y) < 0.9 ? V().crossVectors(T, UP).normalize() : V(1, 0, 0).cross(T).normalize();
    else { q.setFromUnitVectors(prevT, T); Nn.applyQuaternion(q); Nn.sub(T.clone().multiplyScalar(Nn.dot(T))).normalize(); }
    prevT.copy(T); const Bn = V().crossVectors(T, Nn); if (i) vlen += pts[i].distanceTo(pts[i - 1]); const r = rads[i];
    for (let j = 0; j <= nR; j++) { const a = j / nR * Math.PI * 2, c = Math.cos(a), s = Math.sin(a);
      const nx = Nn.x * c + Bn.x * s, ny = Nn.y * c + Bn.y * s, nz = Nn.z * c + Bn.z * s;
      B.P.push(pts[i].x + nx * r, pts[i].y + ny * r, pts[i].z + nz * r); B.N.push(nx, ny, nz); B.UV.push(a * Math.max(r, 0.004), vlen); B.R.push(r); }
  }
  for (let i = 0; i < n - 1; i++) for (let j = 0; j < nR; j++) { const a = base + i * (nR + 1) + j, b = a + nR + 1; B.I.push(a, b, a + 1, a + 1, b, b + 1); }
}
// a branch path: n segments of length L/n; bend(t) is a direction change per unit of t (gravity / outward profiles), gnarl jitter
function path(rnd, p0, dir, L, n, bend, gnarl = 0) {
  const pts = [p0.clone()], d = dir.clone().normalize(), p = p0.clone();
  for (let i = 1; i <= n; i++) { const t = (i - 0.5) / n;
    d.addScaledVector(bend(t, d), 1 / n).add(V(rnd() - 0.5, (rnd() - 0.5) * 0.5, rnd() - 0.5).multiplyScalar(gnarl)).normalize();
    p.addScaledVector(d, L / n); pts.push(p.clone()); }
  return pts;
}
const taper = (n, r0, r1, k = 0.8) => Array.from({ length: n + 1 }, (_, i) => r0 + (r1 - r0) * Math.pow(i / n, k));
const at = (pts, t) => { const n = pts.length - 1, x = Math.min(n - 1e-4, Math.max(0, t * n)), i = Math.floor(x), f = x - i;
  return { p: pts[i].clone().lerp(pts[i + 1], f), d: pts[i + 1].clone().sub(pts[i]).normalize() }; };
const plen = (pts) => { let l = 0; for (let i = 1; i < pts.length; i++) l += pts[i].distanceTo(pts[i - 1]); return l; };
const geoOf = (A) => { const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(A.P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(A.N, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(A.UV, 2));
  if (A.R) g.setAttribute('aR', new THREE.Float32BufferAttribute(A.R, 1));
  if (A.C) g.setAttribute('color', new THREE.Float32BufferAttribute(A.C, 3));
  if (A.S) g.setAttribute('aSw', new THREE.Float32BufferAttribute(A.S, 2));
  g.setIndex(A.I); return g; };

// ── foliage buffer: quads with bent normals + vertex colour + sway attribute ────────────────────────────────────────────────
function FB() { return { P: [], N: [], UV: [], C: [], S: [], I: [], n: 0 }; }
// card: base point o, "up" (v axis) and "side" (u axis) unit vectors, length s along up, width w along side; rect = [u0, v0, u1, v1]
function card(F, o, up, side, s, w, rect, flipU, nrm, col, sw = [0, 0]) {
  const b = F.P.length / 3; const [u0, v0, u1, v1] = rect;
  [[-0.5, 0], [0.5, 0], [0.5, 1], [-0.5, 1]].forEach(([u, v]) => { const q = o.clone().addScaledVector(side, u * w).addScaledVector(up, v * s);
    F.P.push(q.x, q.y, q.z); F.N.push(nrm.x, nrm.y, nrm.z); const uu = flipU ? 0.5 - u : u + 0.5; F.UV.push(u0 + uu * (u1 - u0), v0 + v * (v1 - v0));
    F.C.push(col.r, col.g, col.b); F.S.push(sw[0] * v, sw[1]); });
  F.I.push(b, b + 1, b + 2, b, b + 2, b + 3); F.n++;
}
const TILE = (t) => [(t % 2) * 0.5, Math.floor(t / 2) * 0.5, (t % 2) * 0.5 + 0.5, Math.floor(t / 2) * 0.5 + 0.5];   // 2×2 atlas
// crown envelope from card anchor points → bent normal + AO
function envelope(pts) { const bb = new THREE.Box3(); pts.forEach(p => bb.expandByPoint(p)); const c = bb.getCenter(V()), e = bb.getSize(V()).multiplyScalar(0.5); e.max(V(0.3, 0.3, 0.3)); return { c, e }; }
function bentAO(E, p, nrm, kUp = 0.25, floor = 0.74) {
  const rad = p.clone().sub(E.c).divide(E.e), radN = rad.clone().normalize();
  const bent = radN.clone().multiplyScalar(0.8).add(nrm.clone().multiplyScalar(0.35)).add(V(0, kUp, 0)).normalize();
  const ao = floor + (1 - floor) * sstep(Math.min(1, rad.length()), 0.3, 0.95) * (0.8 + 0.2 * Math.max(0, radN.y + 0.3));
  return { bent, ao, rad };
}

// ── season colours (linear) per species; per-card choice from a random + height / outside term (SpeedTree Seasons idea) ─────
const PAL = {
  xuesong: { any: [lin(0x57745f), lin(0x617f69), lin(0x6b8971)], tip: lin(0x86a07c) },
  chuiliu: { summer: [lin(0x7e9a45), lin(0x88a44c), lin(0x93ae52)], autumn: [lin(0x8a9f48), lin(0xa7b04a), lin(0xc9c063)] },
  yinxing: { summer: [lin(0x6a8a3e), lin(0x729244), lin(0x7a9a48)], autumn: [lin(0xc4c654), lin(0xf2d248), lin(0xffe468), lin(0xf8db54)] },
};
function seasonCol(sp, season, r, hf, outside) {
  const c = new THREE.Color();
  if (sp === 'xuesong') { const P = PAL.xuesong.any; c.copy(P[Math.floor(r * 3) % 3]); if (outside > 0.85 && r > 0.6) c.lerp(PAL.xuesong.tip, 0.5); return c; }
  if (season !== 'autumn') { const P = PAL[sp].summer; return c.copy(P[Math.floor(r * 3) % 3]); }
  const P = PAL[sp].autumn, turn = r + 0.35 * hf + 0.25 * outside;   // top / outside turn first
  if (sp === 'chuiliu') return c.copy(turn < 0.45 ? P[0] : turn < 0.95 ? P[1] : P[2]);   // ~20 % green, ~45 % yellow-green, ~35 % pale yellow
  return c.copy(turn < 0.28 ? P[0] : turn < 0.7 ? P[1] : turn < 1.05 ? P[3] : P[2]);     // ginkgo: a minority still yellow-green inside / low
}

// ════════════════════════════ 雪松 ══════════════════════════════════════════════════════════════════════════════════════
function xuesong(P, season) {
  if (P.shelf) return xuesongShelf(P, season);
  const rnd = rng(P.seed), B = { P: [], N: [], UV: [], R: [], I: [] }, plates = [], hangs = [];
  const rB = P.dbh / 2, Ht = P.H - P.nod * 0.55, R0 = P.radial;
  // trunk: straight, slight flare; the leader nods over in its top P.nod metres
  const nodAz = rnd() * 6.283, nodD = V(Math.cos(nodAz), 0, Math.sin(nodAz)), tp = [], tr = [], tn = 16;
  for (let i = 0; i <= tn; i++) { const t = i / tn, y = t * Ht; tp.push(V(Math.sin(t * 5 + 1) * 0.01 * P.H * 0.05, y, Math.cos(t * 4) * 0.01 * P.H * 0.05));
    tr.push(Math.max(0.006, rB * Math.pow(1 - t * 0.97, 1.0) * (1 + 0.25 * Math.exp(-y / 0.3)))); }
  const top = tp[tn], lead = path(rnd, top, V(0, 1, 0).addScaledVector(nodD, 0.25), P.nod, 4, (t) => nodD.clone().multiplyScalar(1.3).add(V(0, -1.6 * t, 0)));
  tube(B, tp, tr, R0[0]); tube(B, lead, taper(4, tr[tn], 0.003), 4);
  for (let i = 0; i < 10; i++) { const a = at(lead, i / 10); for (let k = 0; k < 2; k++) { const o = new THREE.Vector3(Math.cos(i * 2.4 + k * 3.1), 0, Math.sin(i * 2.4 + k * 3.1)); hangs.push({ p: a.p, out: o, s: P.card[0] * (0.55 + 0.04 * i), hf: 1, o: 1 }); } }
  for (let y = Ht - P.nod * 1.2; y < Ht; y += 0.12 * P.H / 5.5) for (let k = 0; k < 3; k++) { const o = new THREE.Vector3(Math.cos(y * 7 + k * 2.1), 0, Math.sin(y * 7 + k * 2.1)); plates.push({ p: V(0, y, 0).addScaledVector(o, 0.05), d: o.clone().add(V(0, 0.5, 0)).normalize(), out: o, s: P.card[0] * 0.7, hf: 1, o: 0.5 }); }
  // tiers: whorls from the skirt up; reach from a cone envelope (broad base, slightly convex), a few missing limbs / sparse whorls
  let h = P.skirt, wi = 0;
  while (h < Ht - 0.25) {
    const f = (h - P.skirt) / (Ht - P.skirt), reach = Math.max(0.18, P.W / 2 * Math.pow(1 - f, 0.62) * (1 - 0.12 * Math.exp(-f * 12)) * (0.85 + rnd() * 0.25));   // v2: broad shoulders, pointed nodding top
    const n = P.whorl[0] + Math.floor(rnd() * (P.whorl[1] - P.whorl[0] + 1)), az0 = rnd() * 360, sparse = rnd() < 0.1;
    const yT = h, rT = rB * Math.pow(1 - yT / Ht * 0.97, 1.0);
    for (let k = 0; k < n; k++) {
      if (rnd() < (sparse ? 0.45 : 0.06)) continue;
      const az = az0 + k * 360 / n + (rnd() - 0.5) * 40, el = 96 - 24 * Math.pow(f, 1.6) + (rnd() - 0.5) * 10;   // low limbs slightly down, top ones up-swept
      const d = fromAz(az, el), out = V(d.x, 0, d.z).normalize(), L = reach * (0.92 + rnd() * 0.16) / Math.sin(el * Math.PI / 180);
      const p0 = V(0, yT + (rnd() - 0.5) * P.gap * 0.3, 0).addScaledVector(out, rT * 0.6);
      const lp = path(rnd, p0, d, L, 5, (t) => V(0, -0.38 + 1.0 * t * t, 0), 0.04);   // sag, then the tip turns up
      for (let t = 0.3; t < 0.95; t += 0.6 / Math.max(1, L)) { const a = at(lp, t); hangs.push({ p: a.p, out, s: (P.card[0] + rnd() * (P.card[1] - P.card[0])) * 0.7, hf: f, o: t }); }
      const lr = Math.max(0.006, P.limbR * Math.pow(reach / (P.W / 2), 0.75));
      tube(B, lp, taper(5, lr, lr * 0.15), reach > 0.8 * P.W / 2 * 0.5 ? R0[1] : 4);
      const side = V().crossVectors(out, UP).normalize(), Ll = plen(lp);
      // spray plates along the limb's outer 2/3
      const nl = Math.max(1, Math.round(Ll * 0.66 * P.plateM));
      for (let j = 0; j < nl; j++) { const t = 0.34 + 0.66 * (j + rnd()) / nl, a = at(lp, t);
        plates.push({ p: a.p, d: a.d, out, s: P.card[0] + rnd() * (P.card[1] - P.card[0]), hf: f, o: t }); }
      // laterals: alternate, horizontal, shorter toward the tip; each carries 1–2 plates, often a hanging spray at its tip
      for (let t = 0.22 + rnd() * 0.08, s = rnd() < 0.5 ? 1 : -1; t < 0.95; t += P.latGap / Ll * (0.8 + rnd() * 0.5), s = -s) {
        const a = at(lp, t), lat = Math.min(0.55 * reach, P.W * 0.21) * Math.pow(1 - t, 0.5) * (0.7 + rnd() * 0.5);
        if (lat < 0.12) continue;
        const ld = a.d.clone().multiplyScalar(0.55).addScaledVector(side, s * 0.85).add(V(0, (rnd() - 0.45) * 0.15, 0)).normalize();
        const tip = a.p.clone().addScaledVector(ld, lat).add(V(0, -0.06 * lat, 0));
        if (P.latTube && lat > 0.45) tube(B, [a.p, tip], [lr * 0.32 * (1 - t * 0.6), 0.004], R0[2]);
        const np = Math.max(1, Math.round(lat * P.plateM * 0.9));
        for (let j = 0; j < np; j++) { const u = (j + 0.25 + rnd() * 0.5) / np * 0.7; plates.push({ p: a.p.clone().lerp(tip, u), d: ld, out, s: (P.card[0] + rnd() * (P.card[1] - P.card[0])) * 0.85, hf: f, o: t }); }
        if (rnd() < P.hangK) hangs.push({ p: tip, out, s: (P.card[0] + rnd() * (P.card[1] - P.card[0])) * 0.75, hf: f, o: 1 });
      }
      hangs.push({ p: lp[5], out, s: P.card[1] * 0.8, hf: f, o: 1 });
    }
    h += P.gap * (0.8 + rnd() * 0.4) * (1 - 0.35 * f); wi++;
  }
  // foliage cards
  const F = FB(), E = envelope([...plates, ...hangs].map(c => c.p)), r2 = rng(P.seed * 7 + 1);
  for (const c of plates) {
    const tilt = (10 + 22 * c.hf + (r2() - 0.5) * 10) * Math.PI / 180;   // shade/low ~10°, sun/top ~30° out of level
    const dh = V(c.d.x, 0, c.d.z).normalize(); if (!isFinite(dh.x)) dh.copy(c.out);
    const up = dh.clone().multiplyScalar(Math.cos(tilt * 0.4)).add(V(0, Math.sin(tilt * 0.4) * 0.3, 0)).normalize();
    let nrm = UP.clone().multiplyScalar(Math.cos(tilt)).addScaledVector(c.out, Math.sin(tilt)); nrm.sub(up.clone().multiplyScalar(nrm.dot(up))).normalize();
    const side = V().crossVectors(up, nrm).normalize();
    const { bent, ao, rad } = bentAO(E, c.p, nrm.clone().add(V(0, 0.6, 0)).normalize(), 0.45, 0.72);
    const col = seasonCol('xuesong', season, r2(), c.hf, Math.min(1, rad.length())).multiplyScalar(ao * (0.9 + r2() * 0.2));
    card(F, c.p.clone().addScaledVector(up, -c.s * 0.35), up, side, c.s, c.s * 0.8, TILE(Math.floor(r2() * 2)), r2() > 0.5, bent, col);
  }
  for (const c of hangs) {   // hanging spray: vertical card, anchored at the top, facing outward (+ slight random yaw)
    c.s = Math.min(c.s, Math.max(0.15, c.p.y - 0.2)); const yaw = (r2() - 0.5) * 0.9, out = c.out.clone().applyAxisAngle(UP, yaw), up = V(0, -1, 0).addScaledVector(out, 0.25).normalize();
    const side = V().crossVectors(up, out).normalize(), nrm = V().crossVectors(side, up).normalize();
    const { bent, ao, rad } = bentAO(E, c.p, nrm, 0.2, 0.72);
    const col = seasonCol('xuesong', season, r2(), c.hf, Math.min(1, rad.length())).multiplyScalar(ao * 0.95);
    const rect = TILE(2 + Math.floor(r2() * 2)); card(F, c.p.clone().addScaledVector(up, -c.s * 0.08), up, side, c.s, c.s * 0.7, [rect[0], rect[3], rect[2], rect[1]], r2() > 0.5, bent, col);
  }
  return { bark: geoOf(B), leaves: geoOf(F), cards: F.n, crownCentre: E.c };
}

// 雪松 mature v2 "shelf" form (old 机关 / 陵园 deodar): the v1 whorl-cone read as a dense spruce. Here the crown is built from a few
// wide, flat, near-horizontal tiers (shelves) with sky gaps between them; each tier is asymmetric (skew + random long / missing
// limbs), lower tiers broad with limb and lateral tips drooping, upper ones short and slightly up-swept; plates lie flat on the upper
// side (a thin second layer gives the shelf an edge), hanging sprays only at the fringe; the leader is long and nods over.
// v3 (veg-integrate park lookdev, ?v2cedar=1 = v2): the v2 glaucous palette (~164°) rendered teal-blue in the park next to the broadleaf
// crowns → same lightness / saturation turned to ~135° grey-green (needle bloom keeps it greyer and cooler than the broadleaves, RESEARCH.md §1),
// paler yellow-green new-growth tips; the needle strokes in the atlas lose their blue bias too.
const PAL_OLD = CEDAR_V3 ? { any: [lin(0x618169), lin(0x6b8b73), lin(0x77977f)], tip: lin(0x9fb49b) }
  : { any: [lin(0x62807a), lin(0x6c8a82), lin(0x78968c)], tip: lin(0x9cb3a6) };   // v2: softer glaucous blue-green
function xuesongShelf(P, season) {
  const rnd = rng(P.seed), B = { P: [], N: [], UV: [], R: [], I: [] }, plates = [], hangs = [];
  const rB = P.dbh / 2, Ht = P.H - P.nod * 0.45, R0 = P.radial;
  const nodAz = rnd() * 6.283, nodD = V(Math.cos(nodAz), 0, Math.sin(nodAz)), tp = [], tr = [], tn = 16;
  for (let i = 0; i <= tn; i++) { const t = i / tn, y = t * Ht; tp.push(V(Math.sin(t * 5 + 1) * 0.04 + nodD.x * 0.12 * t * t, y, Math.cos(t * 4) * 0.04 + nodD.z * 0.12 * t * t));
    tr.push(Math.max(0.008, rB * Math.pow(1 - t * 0.96, 1.1) * (1 + 0.28 * Math.exp(-y / 0.35)))); }
  tube(B, tp, tr, R0[0]);
  const top = tp[tn], lead = path(rnd, top, V(0, 1, 0).addScaledVector(nodD, 0.3), P.nod, 6, (t) => nodD.clone().multiplyScalar(1.5).add(V(0, -2.4 * t, 0)));
  tube(B, lead, taper(6, tr[tn], 0.004), 4);
  for (let i = 0; i < 11; i++) { const a = at(lead, 0.08 + i / 12); for (let k = 0; k < 2; k++) { const o = V(Math.cos(i * 2.4 + k * 3.1), 0, Math.sin(i * 2.4 + k * 3.1)).addScaledVector(nodD, 0.6).normalize();
    hangs.push({ p: a.p, out: o, s: P.card[0] * (0.45 + 0.03 * i), hf: 1, o: 0, lead: 1 }); } }
  for (let i = 0; i < 9; i++) { const a = at(lead, i / 10), o = V(Math.cos(i * 2.2), 0, Math.sin(i * 2.2));   // small plates clothe the nodding leader
    plates.push({ p: a.p, d: o.clone().addScaledVector(nodD, 0.8), out: o, s: P.card[0] * (0.75 - 0.04 * i), hf: 1, o: 0.5, k: 0 }); }
  for (let y = Ht - 1.2; y < Ht; y += 0.3) for (let j = 0; j < 3; j++) { const o = V(Math.cos(y * 5 + j * 2.1), 0, Math.sin(y * 5 + j * 2.1));
    plates.push({ p: V(top.x, y, top.z).addScaledVector(o, 0.2), d: o, out: o, s: P.card[0] * 0.8, hf: 1, o: 0.5, k: 0 }); }
  // tiers
  let h = P.skirt; const tiers = [];
  while (h < Ht - 0.9) { const f = (h - P.skirt) / (Ht - P.skirt); tiers.push([h, f]);
    let g = P.gap * (1 - 0.3 * f) * (0.75 + rnd() * 0.5); if (rnd() < 0.2 && f < 0.75) g *= 1.45; h += g; }
  // apex: small close tiers up to the leader, so the narrow top is clothed into the nod (no bare stick between the last shelf and the leader)
  let yA = tiers.length ? tiers[tiers.length - 1][0] + 0.55 : Ht - 2; const apex = [];
  while (yA < Ht - 0.15) { apex.push(yA); yA += 0.42 + rnd() * 0.12; }
  for (const [yT, f] of tiers) {
    const k = 1 - f, Rt = Math.max(1.3, P.W / 2 * Math.pow(1 - f, P.envK) * (0.82 + rnd() * 0.3)), rT = rB * Math.pow(1 - yT / Ht * 0.96, 1.1);
    const n = Math.round(P.tierN[0] + (P.tierN[1] - P.tierN[0]) * f + (rnd() - 0.5) * 2), az0 = rnd() * 360, azT = rnd() * 360, skew = 0.1 + rnd() * 0.16;
    for (let j = 0; j < n; j++) {
      if (rnd() < 0.12) continue;   // a missing limb: a notch in the shelf
      const az = az0 + j * 360 / n + (rnd() - 0.5) * 34, mult = (1 + skew * Math.cos((az - azT) * Math.PI / 180) + (rnd() - 0.5) * 0.34) * (rnd() < 0.15 ? 1.22 : 1);
      const reach = Rt * mult, el = 85 + 3 * k - 12 * f * f + (rnd() - 0.5) * 6, d = fromAz(az, el), out = V(d.x, 0, d.z).normalize();
      const L = reach / Math.sin(el * Math.PI / 180), p0 = V(tp[0].x, yT + (rnd() - 0.5) * 0.5, tp[0].z).addScaledVector(out, rT * 0.6);
      const dro = 0.05 + 0.3 * k * k - 0.18 * f;   // low tiers droop at the tip, top tiers turn slightly up
      const lp = path(rnd, p0, d, L, 5, (t) => V(0, -dro * 2 * t, 0), 0.035).map(q => (q.y = Math.max(q.y, 1.1), q)), Ll = plen(lp), side = V().crossVectors(out, UP).normalize();
      const lr = Math.max(0.008, P.limbR * Math.pow(Math.min(1, reach / (P.W / 2)), 0.7));
      tube(B, lp, taper(5, lr, lr * 0.15), reach > 1.4 ? R0[1] : 4);
      const nl = Math.max(1, Math.round(Ll * 0.7 * P.plateM));
      for (let i = 0; i < nl; i++) { const t = 0.3 + 0.7 * (i + rnd()) / nl, a = at(lp, t); plates.push({ p: a.p, d: a.d, out, s: P.card[0] + rnd() * (P.card[1] - P.card[0]), hf: f, o: t, k }); }
      for (let t = 0.2 + rnd() * 0.08, s = rnd() < 0.5 ? 1 : -1; t < 0.92; t += P.latGap / Ll * (0.8 + rnd() * 0.5), s = -s) {   // flat fan of laterals in the tier plane
        const a = at(lp, t), lat = Math.min(0.5 * reach, 2.0) * (1 - 0.55 * Math.abs(t - 0.62) / 0.42) * (0.7 + rnd() * 0.5);   // laterals longest in the outer half: the shelf is fullest out there, thin by the trunk
        if (lat < 0.3) continue;
        const ld = V(a.d.x, 0, a.d.z).normalize().multiplyScalar(0.5).addScaledVector(side, s * 0.87).normalize();
        const tip = a.p.clone().addScaledVector(ld, lat).add(V(0, -(0.04 + 0.16 * k * k) * lat, 0));
        if (lat > 0.7) tube(B, [a.p, tip], [lr * 0.3 * (1 - t * 0.6), 0.004], R0[2]);
        const np = Math.max(1, Math.round(lat * P.plateM));
        for (let i = 0; i < np; i++) { const u = (i + 0.3 + rnd() * 0.5) / np * 0.82; plates.push({ p: a.p.clone().lerp(tip, u), d: ld, out: ld, s: (P.card[0] + rnd() * (P.card[1] - P.card[0])) * 0.85, hf: f, o: 0.6 + 0.4 * u * t, k }); }
        if (rnd() < P.hangK) hangs.push({ p: tip, out: ld, s: (P.card[0] + rnd() * (P.card[1] - P.card[0])) * (0.48 + 0.35 * k), hf: f, o: 1 });
      }
      hangs.push({ p: lp[5], out, s: P.card[1] * (0.45 + 0.4 * k), hf: f, o: 1 });
      if (k > 0.4) { const a = at(lp, 0.82); hangs.push({ p: a.p, out, s: P.card[0] * (0.5 + 0.4 * k), hf: f, o: 0.9 }); }
    }
  }
  for (const yA of apex) { const fA = (Ht - yA) / Math.max(0.5, Ht - (tiers.length ? tiers[tiers.length - 1][0] : Ht - 2)), n = 3 + Math.floor(rnd() * 2), a0 = rnd() * 360;
    for (let j = 0; j < n; j++) { const out = fromAz(a0 + j * 360 / n + (rnd() - 0.5) * 40, 90); out.y = 0; out.normalize(); const L = 0.35 + 1.0 * fA * (0.75 + rnd() * 0.5);
      const p0 = V(top.x * (yA / Ht), yA, top.z * (yA / Ht)), tip = p0.clone().addScaledVector(out, L).add(V(0, -0.12 * L, 0));
      tube(B, [p0, tip], [0.012 + 0.012 * fA, 0.003], 3);
      const np = Math.max(1, Math.round(L * P.plateM * 0.9)); for (let i = 0; i < np; i++) plates.push({ p: p0.clone().lerp(tip, (i + 0.5) / np), d: out, out, s: P.card[0] * (0.6 + 0.25 * fA), hf: 0.95, o: 0.6, k: 0 });
      hangs.push({ p: tip, out, s: P.card[0] * (0.45 + 0.25 * fA), hf: 0.95, o: 1 }); } }
  const F = FB(), E = envelope([...plates, ...hangs].map(c => c.p)), r2 = rng(P.seed * 7 + 1);
  const col = (r, outside, ao) => { const c = PAL_OLD.any[Math.floor(r * 3) % 3].clone(); if (outside > 0.8 && r2() > 0.45) c.lerp(PAL_OLD.tip, 0.55); return c.multiplyScalar(ao); };
  const plate = (c, dy, sc, yawJ, tilt0 = 0) => {
    const tilt = (tilt0 || 5 + 12 * c.hf + (r2() - 0.5) * 12) * Math.PI / 180, droop = Math.max(0, c.o - 0.55) * (c.k || 0) * 0.75;   // rad, outer end lower on low tiers
    const dh = V(c.d.x, 0, c.d.z).normalize(); if (!isFinite(dh.x)) dh.copy(c.out); dh.applyAxisAngle(UP, yawJ);
    const up = dh.clone().multiplyScalar(Math.cos(droop)).add(V(0, -Math.sin(droop), 0)).normalize();
    let nrm = UP.clone().multiplyScalar(Math.cos(tilt)).addScaledVector(c.out, Math.sin(tilt)); nrm.sub(up.clone().multiplyScalar(nrm.dot(up))).normalize();
    const sd = V().crossVectors(up, nrm).normalize(), p = c.p.clone().add(V(0, dy, 0)), s = c.s * sc;
    const { bent, ao, rad } = bentAO(E, p, nrm.clone().add(V(0, 0.8, 0)).normalize(), 0.5, 0.7);
    card(F, p.addScaledVector(up, -s * 0.3), up, sd, s, s * 0.95, TILE(Math.floor(r2() * 2)), r2() > 0.5, bent, col(r2(), Math.min(1, rad.length()), ao * (0.92 + r2() * 0.16) * (dy < 0 ? 0.85 : 1)));
  };
  for (const c of plates) { plate(c, 0.06, 1, (r2() - 0.5) * 0.5); if (r2() < 0.7) plate(c, -0.2 - r2() * 0.15, 0.85, (r2() - 0.5) * 1.6, c.o > 0.45 ? 32 + r2() * 26 : 0);   // outer: rolled out to face sideways → the shelf edge reads from the side
    if (c.o > 0.4 && r2() < 0.3) plate(c, -0.42 - r2() * 0.12, 0.7, (r2() - 0.5) * 2.0, 45 + r2() * 25); }
  for (const c of hangs) {
    c.s = Math.min(c.s, Math.max(0.15, c.p.y - 0.35)); const yaw = (r2() - 0.5) * 0.9, out = c.out.clone().applyAxisAngle(UP, yaw), up = V(0, -1, 0).addScaledVector(out, 0.3).normalize();
    const sd = V().crossVectors(up, out).normalize(), nrm = V().crossVectors(sd, up).normalize();
    const { bent, ao, rad } = bentAO(E, c.p, nrm, 0.2, 0.7);
    const rect = TILE(2 + Math.floor(r2() * 2)); card(F, c.p.clone().addScaledVector(up, -c.s * 0.08), up, sd, c.s, c.s * 0.75, [rect[0], rect[3], rect[2], rect[1]], r2() > 0.5, bent, col(r2(), c.lead ? 0 : Math.min(1, rad.length()), ao * (c.lead ? 0.85 : 0.93)));
  }
  return { bark: geoOf(B), leaves: geoOf(F), cards: F.n, crownCentre: E.c };
}

// ════════════════════════════ 垂柳 ══════════════════════════════════════════════════════════════════════════════════════
function chuiliu(P, season) {
  const rnd = rng(P.seed), B = { P: [], N: [], UV: [], R: [], I: [] }, hosts = [], R0 = P.radial;
  const rB = P.dbh / 2, lean = V(rnd() - 0.5, 0, rnd() - 0.5).multiplyScalar(0.12), tp = [], tr = [];
  for (let i = 0; i <= 8; i++) { const t = i / 8, y = t * (P.trunkH + 0.3); tp.push(V(0, y, 0).addScaledVector(lean, y * y * 0.3).add(V(Math.sin(t * 4) * 0.03, 0, 0)));
    tr.push(rB * (1.05 - 0.2 * t) * (1 + 0.3 * Math.exp(-y / 0.3))); }
  tube(B, tp, tr, R0[0]);
  const head = tp[7], nL = P.limbs[0] + Math.floor(rnd() * (P.limbs[1] - P.limbs[0] + 1)), az0 = rnd() * 360;
  for (let k = 0; k < nL; k++) {
    const az = az0 + k * 360 / nL + (rnd() - 0.5) * 30, el = k === 0 ? 4 : P.el1[0] + rnd() * (P.el1[1] - P.el1[0]), d1 = fromAz(az, el), out = V(d1.x, 0, d1.z).normalize();
    const L1 = P.L1 * (0.85 + rnd() * 0.3), p1 = head.clone().add(V(0, (rnd() - 0.7) * 0.4, 0)).addScaledVector(out, rB * 0.5);
    const l1 = path(rnd, p1, d1, L1, 5, (t) => out.clone().multiplyScalar(0.18).add(V(0, -0.12 * t, 0)), 0.06);
    tube(B, l1, taper(5, rB * 0.62, rB * 0.3), R0[1]); hosts.push({ pts: l1, t0: 0.55, o: out });
    const n2 = 2 + Math.floor(rnd() * 2);
    for (let j = 0; j < n2; j++) {
      const a = at(l1, 0.45 + 0.55 * (j + rnd() * 0.6) / n2), az2 = az + (rnd() - 0.5) * 80, el2 = P.el2[0] + rnd() * (P.el2[1] - P.el2[0]), d2 = fromAz(az2, el2), o2 = V(d2.x, 0, d2.z).normalize();
      const L2 = P.L1 * P.L2 * (0.75 + rnd() * 0.35);
      const l2 = path(rnd, a.p, d2, L2, 5, (t) => o2.clone().multiplyScalar(0.45).add(V(0, -P.arch * t * t, 0)), 0.08);   // rise, then arch over
      tube(B, l2, taper(5, rB * 0.28, rB * 0.06), R0[2]); hosts.push({ pts: l2, t0: 0.12, o: o2 });
      const n3 = 3 + Math.floor(rnd() * 3);
      for (let m = 0; m < n3; m++) {
        const b = at(l2, 0.25 + 0.7 * (m + rnd() * 0.7) / n3), az3 = az2 + (rnd() - 0.5) * 110, d3 = fromAz(az3, 35 + rnd() * 40), o3 = V(d3.x, 0, d3.z).normalize();
        const L3 = P.L1 * (0.24 + rnd() * 0.22);
        const l3 = path(rnd, b.p, d3, L3, 3, (t) => o3.clone().multiplyScalar(0.4).add(V(0, -2.2 * t, 0)), 0.1);
        tube(B, l3, taper(3, rB * 0.07, 0.006), R0[3]); hosts.push({ pts: l3, t0: 0.0, o: o3 });
      }
    }
  }
  // strands: hanging ribbons from the arching twigs; outer layer long (to the skirt), inner layer shorter; crossed ribbon on long ones
  const anchors = [];
  for (const hst of hosts) { const L = plen(hst.pts), n = Math.max(1, Math.round(L * (1 - hst.t0) / P.strandGap));
    for (let i = 0; i < n; i++) { const a = at(hst.pts, hst.t0 + (1 - hst.t0) * (i + rnd()) / n); anchors.push({ p: a.p, d: a.d, o: hst.o }); } }
  const E = envelope(anchors.map(a => a.p)), F = FB(), r2 = rng(P.seed * 13 + 3), Rmax = Math.max(E.e.x, E.e.z);
  for (const a of anchors) {
    const rh = Math.hypot(a.p.x, a.p.z) / Rmax, outer = rh > 0.55 || a.p.y < E.c.y, hf = sstep(a.p.y, P.trunkH, P.H);
    const full = Math.max(0.4, a.p.y - P.skirt - r2() * 0.6 * (P.H / 11));
    let Ls = outer ? full * (0.72 + r2() * 0.28) : full * (0.3 + r2() * 0.35); Ls = Math.min(Ls, 4.6 * P.H / 11 + 0.6);
    const out = V(a.p.x, 0, a.p.z).normalize(); if (!isFinite(out.x)) out.copy(a.o);
    const dh = V(a.d.x, 0, a.d.z).multiplyScalar(0.6).addScaledVector(out, 0.5), off = 0.08 * Ls + 0.08, ph = r2() * 6.283, nS = 4;
    const sp = []; for (let i = 0; i <= nS; i++) { const s = i / nS; sp.push(a.p.clone().addScaledVector(dh, off * (1 - (1 - s) * (1 - s))).add(V(0, -Ls * Math.pow(s, 1.08) + 0.06 * Math.sin(s * 3.1), 0))); }
    const col = seasonCol('chuiliu', season, r2(), hf, Math.min(1, rh));
    const col0 = col.clone(), tile = Math.floor(r2() * 4), w = P.strandW * (0.85 + r2() * 0.3), v1 = 1 - Math.min(1, Ls / (2.4 * P.H / 11 + 0.4));
    const ribbon = (sideV, nrmV) => { const b0 = F.P.length / 3;
      sp.forEach((q, i) => { const s = i / nS, ww = w * (1 - 0.45 * s), { bent, ao } = bentAO(E, q, nrmV, 0.12, 0.7);
        const c = col0.clone().multiplyScalar(ao * (0.92 + 0.12 * (1 - s)));
        for (const u of [-0.5, 0.5]) { const x = q.clone().addScaledVector(sideV, u * ww); F.P.push(x.x, x.y, x.z); F.N.push(bent.x, bent.y, bent.z);
          F.UV.push((tile + u + 0.5) / 4, 1 - s * (1 - v1)); F.C.push(c.r, c.g, c.b); F.S.push(Ls * s, ph); } });
      for (let i = 0; i < nS; i++) { const k = b0 + i * 2; F.I.push(k, k + 2, k + 1, k + 1, k + 2, k + 3); } F.n++; };
    const yaw = (r2() - 0.5) * 0.8, o2 = out.clone().applyAxisAngle(UP, yaw), side = V().crossVectors(UP, o2).normalize();
    ribbon(side, o2);
    if (Ls > 1.6 * P.H / 11 + 0.5 && r2() < 0.65) ribbon(o2, side.clone().multiplyScalar(r2() < 0.5 ? 1 : -1));
  }
  return { bark: geoOf(B), leaves: geoOf(F), cards: F.n, crownCentre: E.c };
}

// ════════════════════════════ 银杏 ══════════════════════════════════════════════════════════════════════════════════════
function yinxing(P, season) {
  const rnd = rng(P.seed), B = { P: [], N: [], UV: [], R: [], I: [] }, segs = [], R0 = P.radial;
  const rB = P.dbh / 2, Ht = P.H * (P.shape === 'ovoid' ? 0.79 : 0.93), tp = [], tr = [], tn = 14;
  for (let i = 0; i <= tn; i++) { const t = i / tn, y = t * Ht; tp.push(V(Math.sin(t * 3.3 + P.seed) * 0.012 * P.H * t, y, Math.cos(t * 2.7) * 0.01 * P.H * t));
    tr.push(Math.max(0.005, rB * Math.pow(1 - t * 0.96, 1.1) * (1 + 0.22 * Math.exp(-y / 0.3)))); }
  tube(B, tp, tr, R0[0]); segs.push({ pts: tp.slice(Math.round(tn * (P.clear + 0.5) / Ht)), t0: 0.25, k: 0.5, main: true });
  const env = (f) => P.shape === 'cone' ? Math.pow(1 - f, 0.95) * (0.55 + 0.45 * sstep(f, 0, 0.12))
    : Math.sqrt(Math.max(0.02, 1 - Math.pow((f - 0.36) / 0.66, 2))) * (0.75 + 0.25 * sstep(f, 0, 0.15));
  let h = P.clear;
  while (h < Ht - 0.35) {
    const f = (h - P.clear) / (Ht - P.clear), n = P.whorl[0] + Math.floor(rnd() * (P.whorl[1] - P.whorl[0] + 1)), az0 = rnd() * 360;
    const rT = rB * Math.pow(1 - h / Ht * 0.96, 1.1), reach = P.W / 2 * env(f) * (0.85 + rnd() * 0.25);
    for (let k = 0; k < n; k++) {
      if (rnd() < 0.18) continue;
      const az = az0 + k * 360 / n + (rnd() - 0.5) * 70, el = P.el[0] + (P.el[1] - P.el[0]) * f + (rnd() - 0.5) * 18, d = fromAz(az, el), out = V(d.x, 0, d.z).normalize();
      const L = Math.max(0.25, reach / Math.sin(el * Math.PI / 180) * (0.75 + rnd() * 0.4));
      const p0 = V(tp[0].x, h + (rnd() - 0.5) * 0.2, tp[0].z).addScaledVector(out, rT * 0.5);
      // jinked: straight segments, one or two kinks; mature low scaffolds sag a little at the tip
      const sag = P.shape === 'ovoid' ? 0.25 * (1 - f) : 0.05, kink = rnd() < 0.6 ? Math.floor(1 + rnd() * 3) : -1;
      const lp = path(rnd, p0, d, L, 5, (t) => V(0, -sag * t, 0).add(Math.abs(t * 5 - kink - 0.5) < 0.5 ? V(rnd() - 0.5, rnd() * 0.3 - 0.1, rnd() - 0.5).multiplyScalar(1.4) : V()), 0.01);
      const lr = Math.max(0.008, P.limbR * Math.pow(Math.min(1, L / (P.W * 0.55)), 0.8));
      tube(B, lp, taper(5, lr, lr * 0.2), L > P.W * 0.2 ? R0[1] : 4); segs.push({ pts: lp, t0: 0.18, k: 1 });
      const side = V().crossVectors(out, UP).normalize(), Ll = plen(lp);
      for (let t = 0.2 + rnd() * 0.1, s = rnd() < 0.5 ? 1 : -1; t < 0.9; t += P.secGap / Ll * (0.8 + rnd() * 0.5), s = -s) {
        const a = at(lp, t), sl = Ll * (1 - t) * (0.35 + rnd() * 0.25);
        if (sl < 0.15) continue;
        const sd = a.d.clone().multiplyScalar(0.6).addScaledVector(side, s * 0.6).add(V(0, 0.35 + rnd() * 0.2, 0)).normalize();
        const sp = [a.p, a.p.clone().addScaledVector(sd, sl * 0.5).add(V((rnd() - 0.5) * 0.04, 0, (rnd() - 0.5) * 0.04)), a.p.clone().addScaledVector(sd, sl)];
        tube(B, sp, [lr * 0.35 * (1 - t * 0.5), lr * 0.2, 0.004], R0[2]); segs.push({ pts: sp, t0: 0.05, k: 1.2 });
      }
    }
    h += P.gap * (0.6 + rnd() * 0.8);
  }
  // spur-cluster cards along scaffolds / secondaries / upper leader: fans face outward and up
  const cards = [];
  for (const sg of segs) { const L = plen(sg.pts), n = Math.max(1, Math.round(L * (1 - sg.t0) * P.cardsPerM * sg.k));
    for (let i = 0; i < n; i++) { const a = at(sg.pts, sg.t0 + (1 - sg.t0) * (i + rnd()) / n); cards.push({ p: a.p, d: a.d, main: sg.main }); } }
  const E = envelope(cards.map(c => c.p)), F = FB(), r2 = rng(P.seed * 5 + 9);
  for (const c of cards) {
    const out = V(c.p.x, 0, c.p.z); if (out.lengthSq() < 1e-4) out.set(r2() - 0.5, 0, r2() - 0.5); out.normalize();
    const up = c.d.clone().multiplyScalar(0.45).add(V(0, 0.75, 0)).addScaledVector(out, 0.35).add(V(r2() - 0.5, 0, r2() - 0.5).multiplyScalar(0.7)).normalize();
    let nrm = out.clone().add(V(r2() - 0.5, 0.3 + r2() * 0.5, r2() - 0.5)).normalize(); nrm.sub(up.clone().multiplyScalar(nrm.dot(up))).normalize();
    const side = V().crossVectors(up, nrm).normalize(), s = P.card[0] + r2() * (P.card[1] - P.card[0]);
    const { bent, ao, rad } = bentAO(E, c.p, nrm, 0.25, 0.74);
    const col = seasonCol('yinxing', season, r2(), sstep(c.p.y, P.clear, P.H), Math.min(1, rad.length())).multiplyScalar(ao * (0.9 + r2() * 0.2));
    card(F, c.p.clone().addScaledVector(up, -s * 0.12), up, side, s, s, TILE(Math.floor(r2() * 4)), r2() > 0.5, bent, col);
  }
  return { bark: geoOf(B), leaves: geoOf(F), cards: F.n, crownCentre: E.c };
}
const BUILD = { xuesong, chuiliu, yinxing };
export function trees6Geo(sp, P, season = 'summer') { return BUILD[sp](P, season); }

// ── atlases: drawn near-neutral (hue comes from the vertex colour → per-card season mix), RGB dilated before mips ────────────
function finish(g, size) {
  const id = g.getImageData(0, 0, size, size), px = id.data;
  for (let it = 0; it < 6; it++) { const src = px.slice();
    for (let yy = 0; yy < size; yy++) for (let xx = 0; xx < size; xx++) { const i = (yy * size + xx) * 4; if (src[i + 3] > 8) continue;
      let r = 0, gg = 0, b = 0, n = 0;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const x2 = xx + dx, y2 = yy + dy; if (x2 < 0 || y2 < 0 || x2 >= size || y2 >= size) continue;
        const j = (y2 * size + x2) * 4; if (src[j + 3] > 8 || src[j] + src[j + 1] + src[j + 2] > 0) { r += src[j]; gg += src[j + 1]; b += src[j + 2]; n++; } }
      if (n) { px[i] = r / n; px[i + 1] = gg / n; px[i + 2] = b / n; } } }
  const tex = new THREE.DataTexture(new Uint8Array(px.buffer.slice(0)), size, size, THREE.RGBAFormat);
  tex.colorSpace = THREE.SRGBColorSpace; tex.flipY = true; tex.generateMipmaps = true; tex.minFilter = THREE.LinearMipmapLinearFilter; tex.magFilter = THREE.LinearFilter;
  tex.anisotropy = 4; tex.needsUpdate = true; tex.userData.size = size; return tex;
}
// draw inside a tile with y up (v up): (x, y) in px of the tile, origin bottom-left
function inTile(g, size, cols, rows, t, fn) { const Tw = size / cols, Th = size / rows, cx = (t % cols) * Tw, cy = Math.floor(t / cols) * Th;
  g.save(); g.beginPath(); g.rect(cx, size - cy - Th, Tw, Th); g.clip(); g.translate(cx, size - cy); g.scale(1, -1); fn(Tw, Th); g.restore(); }
const grey = (L, k = [0.96, 1, 0.94]) => `rgb(${k.map(v => Math.min(255, L * v) | 0)})`;

function atlasXuesong(size, seed) {
  const cv = document.createElement('canvas'); cv.width = cv.height = size; const g = cv.getContext('2d'), rnd = rng(seed); g.lineCap = 'round';
  // needle rosette (short-shoot spur, 15–20 needles) / radiating needles
  const tuft = (x, y, len, n, base, spread = Math.PI * 2, a0 = 0) => { for (let i = 0; i < n; i++) { const a = a0 + (i / n - 0.5) * spread + (rnd() - 0.5) * 0.4, l = len * (0.6 + rnd() * 0.5), L = base * (0.8 + rnd() * 0.35);
    g.strokeStyle = grey(L, CEDAR_V3 ? [0.96, 1, 0.95] : [0.92, 1, 1.0]); g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); g.stroke(); } };
  for (let t = 0; t < 2; t++) inTile(g, size, 2, 2, t, (W, H) => {   // plate: top view of a flat spray, twig axis along +y from the bottom
    g.lineWidth = Math.max(1.4, W * 0.006);
    const axis = []; for (let i = 0; i <= 10; i++) axis.push([W / 2 + Math.sin(i * 0.7 + t) * W * 0.02, H * 0.06 + i / 10 * H * 0.86]);
    g.strokeStyle = '#6b5b48'; g.lineWidth = W * 0.012; g.beginPath(); axis.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.stroke(); g.lineWidth = Math.max(1.4, W * 0.006);
    for (let i = 1; i < 10; i++) { const [x, y] = axis[i], wv = Math.sin(Math.PI * (i / 10)) * (0.42 + rnd() * 0.08) * W * (1 - i / 14);   // plate outline: broad in the middle, tapering to the tip
      for (const s of [-1, 1]) { const ex = x + s * wv, ey = y + H * 0.05; g.strokeStyle = '#6f6050'; g.lineWidth = W * 0.005; g.beginPath(); g.moveTo(x, y); g.lineTo(ex, ey); g.stroke(); g.lineWidth = Math.max(1.4, W * 0.006);
        for (let k = 0; k <= 4; k++) { const u = k / 4; tuft(x + (ex - x) * u + (rnd() - 0.5) * 6, y + (ey - y) * u + (rnd() - 0.5) * 6, W * 0.055, 15, 150 + rnd() * 90); } } }
    for (let i = 0; i < 9; i++) tuft(axis[i][0], axis[i][1], W * 0.05, 14, 140 + rnd() * 80);
    tuft(axis[10][0], axis[10][1], W * 0.06, 9, 225, Math.PI * 0.9, Math.PI / 2);   // paler leading tip
  });
  for (let t = 2; t < 4; t++) inTile(g, size, 2, 2, t, (W, H) => {   // hanging spray: side view, twig from the top centre drooping down
    g.lineWidth = Math.max(1.4, W * 0.006);
    const main = []; let x = W / 2, y = H * 0.97; for (let i = 0; i < 9; i++) { main.push([x, y]); x += (rnd() - 0.5) * W * 0.05 + (t === 2 ? 1 : -1) * W * 0.012; y -= H * 0.1; }
    g.strokeStyle = '#6b5b48'; g.lineWidth = W * 0.01; g.beginPath(); main.forEach(([a, b], i) => (i ? g.lineTo(a, b) : g.moveTo(a, b))); g.stroke(); g.lineWidth = Math.max(1.4, W * 0.006);
    main.forEach(([a, b], i) => { if (i < 1) return; for (const s of [-1, 1]) { if (rnd() < 0.25) continue; const L = W * (0.12 + 0.2 * Math.sin(Math.PI * i / 9)) * (0.7 + rnd() * 0.5);
        const tw = []; for (let k = 0; k <= 4; k++) tw.push([a + s * L * k / 4, b - L * 0.9 * Math.pow(k / 4, 1.6)]);   // drooping twiglets
        g.strokeStyle = '#6f6050'; g.lineWidth = W * 0.004; g.beginPath(); tw.forEach(([p, q], j) => (j ? g.lineTo(p, q) : g.moveTo(p, q))); g.stroke(); g.lineWidth = Math.max(1.4, W * 0.006);
        tw.forEach(([p, q]) => tuft(p + (rnd() - 0.5) * 5, q, W * 0.05, 13, 140 + rnd() * 90)); } tuft(a, b, W * 0.05, 12, 150 + rnd() * 80); });
  });
  return finish(g, size);
}
function atlasChuiliu(size, seed) {   // 4 vertical strips (128 × 512): a pendulous twig with alternate narrow lanceolate leaves
  const cv = document.createElement('canvas'); cv.width = cv.height = size; const g = cv.getContext('2d'), rnd = rng(seed);
  const leaf = (L, Wd) => { g.beginPath(); g.moveTo(0, 0); g.quadraticCurveTo(Wd, -L * 0.35, 0, -L); g.quadraticCurveTo(-Wd, -L * 0.35, 0, 0); g.closePath(); };
  for (let t = 0; t < 4; t++) inTile(g, size, 4, 1, t, (W, H) => {
    const st = []; let x = W / 2; for (let i = 0; i <= 40; i++) { st.push([x, H * (1 - i / 40)]); x += (rnd() - 0.5) * W * 0.03 + Math.sin(i * 0.4 + t) * W * 0.006; x = Math.min(W * 0.62, Math.max(W * 0.38, x)); }
    g.strokeStyle = '#8a8256'; g.lineWidth = W * 0.022; g.lineCap = 'round'; g.beginPath(); st.forEach(([a, b], i) => (i ? g.lineTo(a, b) : g.moveTo(a, b))); g.stroke();
    for (let y = H * 0.985, s = 1; y > H * 0.02; y -= H * (0.011 + rnd() * 0.006), s = -s) {
      const i = Math.min(40, Math.round((1 - y / H) * 40)), sx = st[i][0], tip = y / H;   // leaves shrink toward the strand tip (bottom)
      const L = H * (0.055 + rnd() * 0.03) * (0.55 + 0.45 * Math.min(1, tip * 2.2)), ang = s * (0.35 + rnd() * 0.5);
      g.save(); g.translate(sx, y); g.rotate(Math.PI + ang); const Lm = 175 + rnd() * 80;
      g.fillStyle = grey(Lm, [0.95, 1, 0.86]); leaf(L, W * (0.035 + rnd() * 0.012)); g.fill();
      g.strokeStyle = grey(Lm * 1.12, [1, 1, 0.9]); g.lineWidth = 0.8; g.beginPath(); g.moveTo(0, 0); g.lineTo(0, -L * 0.9); g.stroke(); g.restore();
    }
  });
  return finish(g, size);
}
function atlasYinxing(size, seed) {   // 2×2 spur-cluster tiles: twig + 2–3 short shoots, each with 3–7 fan leaves on long petioles
  const cv = document.createElement('canvas'); cv.width = cv.height = size; const g = cv.getContext('2d'), rnd = rng(seed); g.lineCap = 'round';
  const fan = (r, half, notch, Lm) => { g.beginPath(); g.moveTo(0, 0); const n = 14;
    for (let i = 0; i <= n; i++) { const a = -half + 2 * half * i / n, wav = 1 + 0.05 * Math.sin(i * 2.7 + rnd()) - (notch && Math.abs(i - n / 2) < 0.6 ? 0.28 : 0);
      g.lineTo(Math.sin(a) * r * wav, Math.cos(a) * r * wav); }
    g.closePath(); g.fillStyle = grey(Lm, [0.97, 1, 0.84]); g.fill(); g.strokeStyle = grey(Lm * 0.72, [0.9, 1, 0.8]); g.lineWidth = 0.9; g.stroke();
    g.strokeStyle = grey(Lm * 0.86, [0.95, 1, 0.85]); g.lineWidth = 0.6;   // dichotomous radiating veins
    for (let i = 1; i < 9; i++) { const a = -half + 2 * half * i / 9; g.beginPath(); g.moveTo(Math.sin(a) * r * 0.12, Math.cos(a) * r * 0.12); g.lineTo(Math.sin(a) * r * 0.95, Math.cos(a) * r * 0.95); g.stroke(); } };
  for (let t = 0; t < 4; t++) inTile(g, size, 2, 2, t, (W, H) => {
    const x0 = W * (0.45 + (rnd() - 0.5) * 0.1), tw = [[x0, 0], [x0 + (rnd() - 0.5) * W * 0.12, H * 0.5], [x0 + (rnd() - 0.5) * W * 0.2, H * 0.92]];
    g.strokeStyle = '#7a6a55'; g.lineWidth = W * 0.016; g.beginPath(); tw.forEach(([a, b], i) => (i ? g.lineTo(a, b) : g.moveTo(a, b))); g.stroke();
    const spurs = [[0.25, -1], [0.55, 1], [0.86, 0]].slice(0, 2 + (t % 2));
    const leaves = [];
    for (const [u, s] of spurs) { const i = u < 0.5 ? 0 : 1, f = (u - i * 0.5) / 0.5, sx = tw[i][0] + (tw[i + 1][0] - tw[i][0]) * f, sy = tw[i][1] + (tw[i + 1][1] - tw[i][1]) * f;
      const bx = sx + s * W * 0.04, by = sy + H * 0.02; g.strokeStyle = '#6e604c'; g.lineWidth = W * 0.022; g.beginPath(); g.moveTo(sx, sy); g.lineTo(bx, by); g.stroke();   // short shoot (stubby)
      const n = 4 + Math.floor(rnd() * 4); for (let k = 0; k < n; k++) leaves.push({ bx, by, a: s * 0.35 + (k / (n - 1) - 0.5) * 2.3 + (rnd() - 0.5) * 0.3, pet: H * (0.09 + rnd() * 0.05), r: W * (0.085 + rnd() * 0.035), z: rnd() }); }
    leaves.sort((p, q) => p.z - q.z);
    for (const lf of leaves) { g.save(); g.translate(lf.bx, lf.by); g.rotate(-lf.a); g.strokeStyle = '#8b8a5c'; g.lineWidth = W * 0.006; g.beginPath(); g.moveTo(0, 0); g.lineTo(0, lf.pet); g.stroke();
      g.translate(0, lf.pet * 0.94); fan(lf.r, 0.62 + rnd() * 0.35, rnd() < 0.55, (170 + lf.z * 80) * (0.92 + rnd() * 0.12)); g.restore(); }
  });
  return finish(g, size);
}
const ATLAS = { xuesong: atlasXuesong, chuiliu: atlasChuiliu, yinxing: atlasYinxing };

// ── materials ───────────────────────────────────────────────────────────────────────────────────────────────────────────
export const TREES6_WIND = { uTime: { value: 0 }, uWind: { value: new THREE.Vector3(0.8, 0, 0.35) } };   // shared; lab advances uTime with ?wind=1
// foliage: alpha test + mip coverage boost, both faces lit by the bent normal, slightly paler/duller back face (same hue — yellow
// ginkgo stays yellow), fatong CROWN_LIGHT terms; 垂柳 strands swing as pendulums (∝ hang², per-strand phase, ~0.45 Hz + ripple).
export function leafMat6(tex, sp) {
  const m = new THREE.MeshStandardMaterial({ map: tex, alphaTest: 0.5, side: THREE.DoubleSide, roughness: sp === 'xuesong' ? 0.86 : 0.74, vertexColors: true });
  const sz = (tex.userData.size || 512).toFixed(1), wind = sp === 'chuiliu';
  m.onBeforeCompile = (sh) => { Object.assign(sh.uniforms, TREES6_WIND);
    if (wind) sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 aSw; uniform float uTime; uniform vec3 uWind;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        { float hg = aSw.x, ph = aSw.y, sw = sin(uTime * 2.83 + ph) * 0.7 + 0.3 * sin(uTime * 7.1 + ph * 2.3);
          vec3 wd = uWind; transformed += (wd * (0.5 + 0.5 * sw) + vec3(-wd.z, 0.0, wd.x) * 0.35 * sin(uTime * 1.9 + ph * 1.7)) * 0.045 * hg * hg; transformed.y += 0.02 * hg * hg * abs(sw) * length(wd) * 0.3; }`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <map_fragment>', `#include <map_fragment>
        ${MIP_ALPHA(sz)}
        if (!gl_FrontFacing) diffuseColor.rgb = mix(diffuseColor.rgb, vec3(dot(diffuseColor.rgb, vec3(0.33))), 0.25) * 0.92;`)
      .replace('#include <normal_fragment_begin>', THREE.ShaderChunk.normal_fragment_begin.replace('normal *= faceDirection;', '').replace('normal = normal * faceDirection;', ''))
      .replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\n' + CROWN_LIGHT()); };
  m.customProgramCacheKey = () => 'trees6-leaf1' + (wind ? 'w' : '');
  return m;
}
// impostor bakes: crown with the same mip alpha boost (opaque → alpha 1), bark texels written with alpha 0.8 so the far material
// tells leaves from bark by alpha (fatong's green-dominant test fails for yellow ginkgo / pale willow).
export function bakeMat6(tex) {
  const m = new THREE.MeshStandardMaterial({ map: tex, alphaTest: 0.5, side: THREE.DoubleSide, vertexColors: true }), sz = (tex.userData.size || 512).toFixed(1);
  m.onBeforeCompile = (sh) => { sh.fragmentShader = sh.fragmentShader.replace('#include <map_fragment>', '#include <map_fragment>\n' + MIP_ALPHA(sz)); };
  m.customProgramCacheKey = () => 'trees6-bake'; return m;
}
export function barkBake6(col) {
  const m = new THREE.MeshBasicMaterial({ color: col });
  m.onBeforeCompile = (sh) => { sh.fragmentShader = sh.fragmentShader.replace('#include <opaque_fragment>', 'gl_FragColor = vec4(outgoingLight, 0.8);'); };
  m.customProgramCacheKey = () => 'trees6-barkbake'; return m;
}
const BARK_GLSL = `
float t6H(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float t6N(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(t6H(i), t6H(i + vec2(1.0, 0.0)), f.x), mix(t6H(i + vec2(0.0, 1.0)), t6H(i + vec2(1.0, 1.0)), f.x), f.y); }
uniform vec3 uB1, uB2, uB3; uniform vec4 uBk; varying vec2 vBkUv; varying float vBkR;
vec3 t6Bark(){
  // uBk: x furrow spacing (m, around), y vertical stretch, z plate (scaly) amount, w furrow darkness
  float r = vBkR, sc = clamp(uBk.x * (0.4 + r * 3.0), 0.012, uBk.x);
  vec2 p = vBkUv / sc; p.y /= uBk.y; p.x += (t6N(p * vec2(0.5, 0.35)) - 0.5) * 1.6;
  float fr = abs(fract(p.x) - 0.5) * 2.0, n = t6N(p * vec2(1.0, 2.0)), plate = t6N(floor(p * vec2(1.0, 1.7)) + 3.1);
  float furrow = smoothstep(0.55, 0.95, fr + (n - 0.5) * 0.5);
  vec3 col = mix(uB1, uB2, mix(n, plate, uBk.z));
  col *= 1.0 - uBk.w * furrow; col *= 0.9 + 0.2 * t6N(p * 4.3);
  float aa = clamp(length(fwidth(p)) * 0.8 - 0.1, 0.0, 1.0); col = mix(col, (uB1 + uB2) * 0.5 * (1.0 - uBk.w * 0.3), aa);
  return mix(uB3, col, smoothstep(0.012, 0.035, r)); }
`;
const BARK = {   // colours sRGB; xuesong dark grey fine scaly plates, chuiliu grey-black deeply furrowed, yinxing grey-brown fissured
  xuesong: { c: [0x7a746c, 0x5a554f, 0x7d6f5c], k: [0.07, 1.6, 0.7, 0.3], avg: 0x6a655e },
  chuiliu: { c: [0x77726a, 0x56524b, 0x8f8a5c], k: [0.05, 3.5, 0.15, 0.5], avg: 0x66625b },
  yinxing: { c: [0x948a7a, 0x736a5d, 0x8a8268], k: [0.06, 3.0, 0.3, 0.38], avg: 0x847b6d },
};
export function barkMat6(sp, age) {
  const b = BARK[sp], m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.92 });
  const u = { uB1: { value: lin(b.c[0]) }, uB2: { value: lin(b.c[1]) }, uB3: { value: lin(b.c[2]) }, uBk: { value: new THREE.Vector4(...b.k) } };
  if (age === 'young') { u.uBk.value.w *= 0.5; u.uBk.value.x *= 0.6; }   // young bark smoother
  m.onBeforeCompile = (sh) => { Object.assign(sh.uniforms, u);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float aR; varying vec2 vBkUv; varying float vBkR;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvBkUv = uv; vBkR = aR;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\n' + BARK_GLSL)
      .replace('vec4 diffuseColor = vec4( diffuse, opacity );', 'vec4 diffuseColor = vec4( diffuse * t6Bark(), opacity );'); };
  m.customProgramCacheKey = () => 'trees6-bark1'; m.userData.avg = lin(b.avg); return m;
}
// far impostor material (on the clone before ditherFar): crown light on leaf texels (alpha 1; bark baked at 0.8), tone gain to
// match the near crown at the cross-fade, per-card view-angle fade (aFace) so edge-on cards do not streak.
export const TREES6_FAR_GAIN = { xuesong: [0.8, 0.68], chuiliu: [0.42, 0.4], yinxing: [1.25, 0.85] };   // v2 (trees6-fix): 雪松 / 垂柳 re-measured s120 far vs all-near (?ftnear=300) crown mean, with coverage mips (+ 垂柳 curtain normals / bias)
// per-species far stand-in options (yinxing: fartree defaults). coverageMips rescales alpha, so the bark-at-0.8 marker no longer holds →
// leaves are told from bark by colour instead: 'sat' (green / yellow willow vs grey bark), 'green' (blue-green cedar: g/r vs grey-brown bark)
export const TREES6_FAR = {
  chuiliu: { coverageMips: 0.5, boost: 0.15, lodBias: -1.0, cyl: true, leafBy: 'sat', noRecv: true },
  xuesong: { coverageMips: 0.5, boost: 0.2, leafBy: 'green' },   // v2: the thin upper shelves melted away in the mips (bands + a floating top at 120 m)
};   // per-species far stand-in options (others: fartree defaults)
// opts (TREES6_FAR[sp]): boost = face-on alpha boost (default 0.6); lodBias = mip bias on the atlas (−: sharper, keeps strand streaks);
// cyl = curtain normals: the vertical cards light like a hanging cylinder (horizontal normals low, rounding only at the top) instead of a ball,
//   plus a bottom-dark / top-light ramp on the leaves (the near curtain's self-shadow) and darker bark
export function trees6Far(mat, geo, gain = [1.25, 0.85], opts = {}) {
  const boost = opts.boost ?? 0.6, bias = opts.lodBias || 0;
  if (opts.cyl && !geo.userData.cyl) { geo.userData.cyl = true; const p = geo.attributes.position, n = geo.attributes.normal; let y0 = 1e9, y1 = -1e9;
    for (let i = 0; i < 8; i++) { y0 = Math.min(y0, p.getY(i)); y1 = Math.max(y1, p.getY(i)); }
    for (let i = 0; i < 8; i++) { const h = (p.getY(i) - y0) / (y1 - y0), v = new THREE.Vector3(n.getX(i), 0, n.getZ(i)).normalize().multiplyScalar(1 - 0.5 * h).add(new THREE.Vector3(0, 0.12 + 0.75 * h, 0)).normalize(); n.setXYZ(i, v.x, v.y, v.z); }
    n.needsUpdate = true; }
  if (!geo.attributes.aFace) { const F = [0, 0, 1, 1, 0, 0, 0, 1, 0], a = []; for (let k = 0; k < 3; k++) for (let j = 0; j < 4; j++) a.push(F[k * 3], F[k * 3 + 1], F[k * 3 + 2]);
    geo.setAttribute('aFace', new THREE.Float32BufferAttribute(a, 3)); }
  const prev = mat.onBeforeCompile, uG = { value: new THREE.Vector2(...gain) };
  mat.onBeforeCompile = (sh, r) => { prev && prev.call(mat, sh, r); sh.uniforms.uT6Gain = uG;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 aFace; varying float vFace; varying float vFaceY;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
      { vec4 fw = vec4(transformed, 1.0); vec3 fn = aFace;
        #ifdef USE_INSTANCING
        fw = instanceMatrix * fw; fn = mat3(instanceMatrix) * fn;
        #endif
        fw = modelMatrix * fw; fn = normalize(mat3(modelMatrix) * fn); vFace = abs(dot(fn, normalize(cameraPosition - fw.xyz))); vFaceY = abs(aFace.y); }`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vFace; varying float vFaceY; uniform vec2 uT6Gain;')
      .replace('#include <map_fragment>', `${bias ? '#ifdef USE_MAP\n diffuseColor *= texture2D(map, vMapUv, ' + bias.toFixed(2) + ');\n#endif' : '#include <map_fragment>'}
        float ftLeaf = ${opts.leafBy === 'sat' ? 'smoothstep(0.35, 0.55, (max(diffuseColor.r, diffuseColor.g) - diffuseColor.b) / max(diffuseColor.g, 1e-3))' : opts.leafBy === 'green' ? 'smoothstep(1.1, 1.3, diffuseColor.g / max(diffuseColor.r, 1e-3))' : 'smoothstep(0.84, 0.94, diffuseColor.a)'};   // leaves baked opaque (1), bark at 0.8; coverage mips rescale alpha → tell green / yellow leaves from grey bark by saturation
        diffuseColor.rgb *= mix(1.0, mix(uT6Gain.x, uT6Gain.y, vFaceY), ftLeaf);${opts.cyl ? ' diffuseColor.rgb *= mix(0.3, mix(0.68, 1.12, smoothstep(0.12, 0.85, vMapUv.y)), ftLeaf);' : ''} diffuseColor.a *= smoothstep(0.18, 0.45, vFace) * (1.0 + ${boost.toFixed(2)} * smoothstep(0.5, 0.95, vFace));`)
      .replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\n' + CROWN_LIGHT('ftLeaf')); };
  const pk = mat.customProgramCacheKey; mat.customProgramCacheKey = () => (pk ? pk.call(mat) : '') + 'trees6Far' + boost + '_' + bias + (opts.cyl ? 'c' : '') + (opts.leafBy || ''); return mat;
}

// ── one tree per (species, age, season), cached: same shape as speciesTree / fatongTree ─────────────────────────────────────
const CACHE = {};
export function trees6Tree(sp, age = 'mature', season = 'summer', atlasSize = 512) {
  if (TREES6_INFO[sp].evergreen) season = 'summer';
  const key = sp + age + season; if (CACHE[key]) return CACHE[key];
  const P = TREES6[sp][age] || TREES6[sp].mature, G = trees6Geo(sp, P, season);
  const tex = typeof document !== 'undefined' ? (CACHE['tex' + sp] ||= ATLAS[sp](atlasSize, P.seed + 100)) : null;
  const trunkMat = barkMat6(sp, age), crownMat = tex ? leafMat6(tex, sp) : null;
  G.bark.computeBoundingBox(); G.leaves.computeBoundingBox(); const box = G.bark.boundingBox.clone().union(G.leaves.boundingBox);
  return (CACHE[key] = { trunk: G.bark, crown: G.leaves, trunkMat, crownMat, crownBakeMat: tex ? bakeMat6(tex) : null, barkBakeMat: () => barkBake6(trunkMat.userData.avg),
    box, crownCentre: G.crownCentre, colour: [0.3, 0.35, 0.3], tris: { bark: G.bark.index.count / 3, leaves: G.leaves.index.count / 3 }, cards: G.cards,
    barkAvg: trunkMat.userData.avg, spec: P, sp, age, season });
}
