import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
// det-tree-1 · 国槐 street tree v2 (?tree2=1 only; default path never imports this file). Own code, MIT like the repo.
// Method (work/det-tree-1/RESEARCH.md S5 ez-tree / S6 proctree, re-written, nothing copied): recursive swept tubes, child radius =
// factor × parent radius at the fork (continuous taper), child base sunk into the parent (no floating joints), per-section
// gnarl ∝ 1/√r and an upward force ∝ 1/r (thin wood bends to the light more). 国槐 (FOC Styphnolobium japonicum, street spec
// 运城 2024 补栽: 胸径 15 cm, 分枝点 2.8 m, 冠幅 3 m): 4 scaffolds 35–55° from 2.8 m, 2 secondaries each, a short leader.
// R2 = skeleton + bark only (crown = the kit crown on the new tips); R3 sprig leaves.
export const T2 = {
  seed: 11, trunkH: 2.8, leaderH: 1.0, r0: 0.085, flare: 0.035, trunkSides: 6, trunkSecs: 6,
  scaff: { n: 4, el: [0.5, 0.8], len: [1.25, 1.55], rk: 0.62, sides: 5, secs: 4, gnarl: 0.05, up: 0.0012 },
  sec: { n: 2, el: [0.35, 0.8], len: [0.65, 0.9], rk: 0.55, sides: 3, secs: 3, gnarl: 0.08, up: 0.0008, at: [0.45, 0.85] },
  bark: { color: 0x6b6358, furrowLo: 0.5, furrowHi: 1.12, bump: 0.025 },
};
const UP = new THREE.Vector3(0, 1, 0);
// swept tube along pts (Vector3[]) with radii rs[]; frames by parallel transport; ao[] per ring → vertex colour
function tube(pts, rs, sides, ao) {
  const P = [], C = [], I = [], n = pts.length; let nrm = new THREE.Vector3(1, 0, 0), t = new THREE.Vector3(), b = new THREE.Vector3(), prevT = null;
  for (let k = 0; k < n; k++) {
    t.copy(pts[Math.min(k + 1, n - 1)]).sub(pts[Math.max(k - 1, 0)]).normalize();
    if (!prevT) { nrm.set(0, 0, 1); if (Math.abs(t.dot(nrm)) > 0.9) nrm.set(1, 0, 0); nrm.sub(t.clone().multiplyScalar(nrm.dot(t))).normalize(); }
    else { const q = new THREE.Quaternion().setFromUnitVectors(prevT, t); nrm.applyQuaternion(q); }
    prevT = t.clone(); b.crossVectors(t, nrm);
    for (let j = 0; j <= sides; j++) { const a = j / sides * Math.PI * 2, c = Math.cos(a), s = Math.sin(a);
      P.push(pts[k].x + (nrm.x * c + b.x * s) * rs[k], pts[k].y + (nrm.y * c + b.y * s) * rs[k], pts[k].z + (nrm.z * c + b.z * s) * rs[k]); C.push(ao[k], ao[k], ao[k]); } }
  for (let k = 0; k < n - 1; k++) for (let j = 0; j < sides; j++) { const a = k * (sides + 1) + j, d = a + sides + 1; I.push(a, d, a + 1, a + 1, d, d + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.setIndex(I);
  g.computeVertexNormals(); return g.toNonIndexed();
}
// one branch: grow `secs` sections from o along dir; returns centre line + radii
function grow(o, dir, len, r0, r1, secs, gnarl, up, rnd) {
  const pts = [o.clone()], rs = [r0], d = dir.clone(), p = o.clone();
  for (let k = 1; k <= secs; k++) { const r = r0 + (r1 - r0) * k / secs, g = gnarl / Math.sqrt(Math.max(r, 0.005)) * 0.1;
    d.x += (rnd() - 0.5) * g; d.z += (rnd() - 0.5) * g; d.y += (rnd() - 0.5) * g * 0.5; d.addScaledVector(UP, up / Math.max(r, 0.005)).normalize();
    p.addScaledVector(d, len / secs); pts.push(p.clone()); rs.push(r); }
  return { pts, rs };
}
const at = (B, u) => { const f = u * (B.pts.length - 1), i = Math.min(B.pts.length - 2, Math.floor(f)), w = f - i;
  return { p: B.pts[i].clone().lerp(B.pts[i + 1], w), r: B.rs[i] + (B.rs[i + 1] - B.rs[i]) * w, d: B.pts[i + 1].clone().sub(B.pts[i]).normalize() }; };
export function tree2Skeleton(P = T2) {
  let s = P.seed; const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647), lerp = (a) => a[0] + (a[1] - a[0]) * rnd();
  const parts = [], tips = [], twigs = [];
  // trunk: flare at the base, slight bow, continues as a thin leader above the fork
  const tp = [], tr = [], ta = [], H = P.trunkH + P.leaderH, NS = P.trunkSecs;
  for (let k = 0; k <= NS; k++) { const h = H * k / NS, sp = h <= P.trunkH ? h / P.trunkH : 1;
    const r = h <= P.trunkH ? P.r0 * (1 - 0.18 * sp) + P.flare * Math.exp(-h * 6) : P.r0 * 0.82 * (1 - 0.75 * (h - P.trunkH) / P.leaderH);
    tp.push(new THREE.Vector3(0.03 * Math.sin(h * 1.3), h, 0.02 * h * h / 7)); tr.push(r); ta.push(0.55 + 0.45 * Math.min(1, h / 0.6)); }
  parts.push(tube(tp, tr, P.trunkSides, ta)); tips.push(tp[NS].clone());
  const trunk = { pts: tp, rs: tr };
  for (let i = 0; i < P.scaff.n; i++) { const S = P.scaff, yaw = i * 6.2832 / S.n + (rnd() - 0.5) * 0.7, el = lerp(S.el), h0 = P.trunkH - 0.1 + rnd() * 0.35;
    const base = at(trunk, h0 / H), r0 = base.r * S.rk, dir = new THREE.Vector3(Math.cos(yaw) * Math.cos(el), Math.sin(el), Math.sin(yaw) * Math.cos(el));
    const o = base.p.clone().addScaledVector(dir, -base.r * 0.4 + 0.0);   // sink the base into the trunk
    const B = grow(o, dir, lerp(S.len), r0, r0 * 0.35, S.secs, S.gnarl, S.up, rnd);
    parts.push(tube(B.pts, B.rs, S.sides, B.pts.map((_, k) => 0.7 + 0.3 * k / S.secs))); tips.push(B.pts[S.secs].clone());
    for (let j = 0; j < P.sec.n; j++) { const C = P.sec, u = lerp(C.at), a = at(B, u), side = (j ? 1 : -1) * (0.5 + rnd() * 0.5);
      const q = new THREE.Quaternion().setFromAxisAngle(UP, side), d2 = a.d.clone().applyQuaternion(q); d2.y = Math.max(d2.y, 0) + lerp(C.el) * 0.5; d2.normalize();
      const r2 = a.r * C.rk, B2 = grow(a.p.clone().addScaledVector(d2, -a.r * 0.4), d2, lerp(C.len), r2, r2 * 0.3, C.secs, C.gnarl, C.up, rnd);
      parts.push(tube(B2.pts, B2.rs, C.sides, B2.pts.map(() => 0.85 + 0.15 * rnd()))); tips.push(B2.pts[C.secs].clone());
      for (let k = 1; k <= C.secs; k++) twigs.push({ p: B2.pts[k].clone(), d: B2.pts[k].clone().sub(B2.pts[k - 1]).normalize() }); }
    for (let k = 2; k <= S.secs; k++) twigs.push({ p: B.pts[k].clone(), d: B.pts[k].clone().sub(B.pts[k - 1]).normalize() }); }
  const geo = mergeGeometries(parts); geo.computeBoundingSphere(); return { geo, tips, twigs };
}
// bark: kit barkDetail (vertical furrows, derivative bump, fwidth fade) + roughness from the furrow height (furrows rougher)
function bark2(V, B) {
  const m = new THREE.MeshStandardMaterial({ color: B.color, roughness: 0.92, vertexColors: true }); V.barkDetail(m, B);
  const prev = m.onBeforeCompile, pk = m.customProgramCacheKey;
  m.onBeforeCompile = (sh, r) => { prev.call(m, sh, r);
    sh.fragmentShader = sh.fragmentShader.replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n roughnessFactor = clamp( roughnessFactor * mix( 1.06, 0.78, bkH ), 0.4, 1.0 );'); };
  m.customProgramCacheKey = () => pk() + ':t2r'; return m;
}
// R3 · 国槐 sprig atlas (own procedural canvas, 256 × 128 = 2 variants of 128²): a green twig from the card's bottom centre with
// 4–5 alternate pinnate compound leaves (FOC: rachis 15–25 cm, 9–15 leaflets, leaflet ovate 2.5–6 × 1.5–3 cm, underside glaucous →
// a share of leaflets lighter / bluer). Card ≈ 0.6–0.85 m → 1 px ≈ 5–7 mm, leaflet ≈ 5–9 px long. Luminance-led (instance colour
// sets the hue). Coverage-preserving mips (grass.js coverageTexture). Base 128 KB RGBA8, + mips ≈ 171 KB.
export function sprigAtlas(cov, W = 256, H = 128) {
  const cv = document.createElement('canvas'); cv.width = W; cv.height = H; const g = cv.getContext('2d'); g.clearRect(0, 0, W, H);
  for (let v = 0; v < 2; v++) { let s = 101 + v * 37; const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
    const ox = v * 128, S = 128, tw = [[ox + S * 0.5, S * 0.99]];   // twig polyline from the bottom centre (canvas y down)
    for (let k = 1; k <= 4; k++) { const [px, py] = tw[k - 1]; tw.push([px + (r() - 0.5) * S * 0.08, py - S * 0.17]); }
    g.strokeStyle = 'rgb(120,140,70)'; g.lineWidth = 1.6; g.beginPath(); g.moveTo(...tw[0]); for (const q of tw) g.lineTo(...q); g.stroke();
    const nL = 4 + v;
    for (let L = 0; L < nL; L++) { const u = 0.25 + 0.75 * L / (nL - 1), k = Math.min(3, Math.floor(u * 4)), w = u * 4 - k;
      const bx = tw[k][0] + (tw[k + 1][0] - tw[k][0]) * w, by = tw[k][1] + (tw[k + 1][1] - tw[k][1]) * w;
      const side = L % 2 ? 1 : -1, ang = -Math.PI / 2 + side * (0.55 + r() * 0.45) * (L === nL - 1 ? 0.25 : 1);   // last = terminal, near vertical
      const len = S * (0.36 + r() * 0.12), nPair = 4 + ((r() * 3) | 0);   // 9–13 leaflets incl. the terminal one
      const dx = Math.cos(ang), dy = Math.sin(ang), curv = (r() - 0.5) * 0.5;
      const pt = (t) => { const a = ang + curv * t; return [bx + Math.cos(a) * len * t, by + Math.sin(a) * len * t, a]; };
      g.strokeStyle = 'rgb(110,135,60)'; g.lineWidth = 0.9; g.beginPath(); g.moveTo(bx, by); for (let t = 0.1; t <= 1.001; t += 0.1) g.lineTo(...pt(t).slice(0, 2)); g.stroke();
      const leaflet = (x, y, a, lw, lh) => { const under = r() < 0.22, Lm = (under ? 205 : 150) + r() * 45;   // glaucous underside: lighter, bluer
        g.save(); g.translate(x, y); g.rotate(a); g.fillStyle = under ? `rgb(${(Lm * 0.86) | 0},${Lm | 0},${(Lm * 0.9) | 0})` : `rgb(${(Lm * 0.9) | 0},${Lm | 0},${(Lm * 0.72) | 0})`;
        g.beginPath(); g.ellipse(lh * 0.5, 0, lh * 0.5, lw * 0.5, 0, 0, 6.283); g.fill();   // ovate: pointed tip via a small triangle
        g.beginPath(); g.moveTo(lh * 0.85, -lw * 0.25); g.lineTo(lh * 1.12, 0); g.lineTo(lh * 0.85, lw * 0.25); g.fill();
        g.strokeStyle = `rgba(70,90,40,0.55)`; g.lineWidth = 0.5; g.beginPath(); g.moveTo(0, 0); g.lineTo(lh * 0.95, 0); g.stroke(); g.restore(); };
      for (let p = 0; p < nPair; p++) { const t = 0.18 + 0.78 * p / nPair, [x, y, a] = pt(t), sz = S * (0.055 + 0.03 * Math.sin(Math.PI * t)) * (0.85 + r() * 0.3);
        for (const sd of [-1, 1]) leaflet(x, y, a + sd * (1.05 + r() * 0.25), sz * 0.55, sz); }
      const [x, y, a] = pt(1); leaflet(x, y, a, S * 0.035, S * 0.07); } }
  const t = cov(cv, 0.5); t.userData.bytes = W * H * 4; t.userData.bytesMips = Math.round(W * H * 4 * 4 / 3); return t;
}
// R3 crown: crossed card pairs at every tip + twig site, oriented along the twig (pointing outward/up), plus single shell cards
// around the tips; normals = ½ cluster + ½ crown centre + up bias (S1/S5); vertex colour AO from crown depth.
export function sprigCrown(SK, { shell = 50, size = [0.52, 0.2], seed = 53 } = {}) {
  let s = seed; const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  const P = [], N = [], UV = [], CC = [], I = [], sites = [...SK.tips.map(p => ({ p, d: null })), ...SK.twigs];
  const c = new THREE.Vector3(); for (const t of sites) c.add(t.p); c.divideScalar(sites.length); c.y += 0.25;
  let rx = 0, ry = 0; for (const t of sites) { rx = Math.max(rx, Math.hypot(t.p.x - c.x, t.p.z - c.z)); ry = Math.max(ry, Math.abs(t.p.y - c.y)); } rx += 0.4; ry += 0.4;
  const v = new THREE.Vector3(), n = new THREE.Vector3(), a = new THREE.Vector3(), b = new THREE.Vector3();
  const quad = (o, up, side, sz, cell) => { const base = P.length / 3, u0 = cell * 0.5;
    for (const [i, j, uu, vv] of [[-1, 0, 0, 0], [1, 0, 1, 0], [1, 1, 1, 1], [-1, 1, 0, 1]]) {
      v.copy(o).addScaledVector(side, i * sz * 0.5).addScaledVector(up, j * sz); P.push(v.x, v.y, v.z);
      a.copy(v).sub(o).normalize(); b.copy(v).sub(c).normalize(); n.copy(a).multiplyScalar(0.5).addScaledVector(b, 0.5); n.y += 0.35; n.normalize(); N.push(n.x, n.y, n.z);
      UV.push(u0 + uu * 0.5, vv);
      const rr = Math.min(1, Math.hypot((v.x - c.x) / rx, (v.y - c.y) / ry, (v.z - c.z) / rx)), ao = 0.45 + 0.55 * Math.min(1, rr * 0.85 + 0.15 + 0.2 * (v.y - c.y) / ry), j2 = 0.92 + rnd() * 0.16;
      CC.push(ao * j2, ao * j2, ao * j2 * 0.97); }
    I.push(base, base + 1, base + 2, base, base + 2, base + 3); };
  const out = (p) => { const o = new THREE.Vector3(p.x - c.x, 0, p.z - c.z); if (o.lengthSq() < 1e-4) o.set(rnd() - 0.5, 0, rnd() - 0.5); return o.normalize(); };
  for (const t of sites) { const up = (t.d ? t.d.clone() : new THREE.Vector3(0, 1, 0)).multiplyScalar(0.5).add(out(t.p).multiplyScalar(0.35)); up.y += 0.55; up.normalize();
    const side = new THREE.Vector3().crossVectors(up, new THREE.Vector3(0, 1, 0)); if (side.lengthSq() < 1e-4) side.set(1, 0, 0); side.normalize().applyAxisAngle(up, (rnd() - 0.5) * 0.8);
    const sz = size[0] + rnd() * size[1], cell = rnd() < 0.5 ? 0 : 1, o = t.p.clone().addScaledVector(up, -0.08);
    quad(o, up, side, sz, cell); quad(o, up, side.clone().applyAxisAngle(up, Math.PI / 2), sz, 1 - cell); }
  for (let k = 0; k < shell; k++) { const t = SK.tips[k % SK.tips.length], gs = () => (rnd() + rnd() + rnd() - 1.5) * 0.5;
    const o = new THREE.Vector3(t.x + gs(), t.y + 0.1 + gs() * 0.7, t.z + gs()), up = out(o).multiplyScalar(0.7); up.y += 0.6 + rnd() * 0.4; up.normalize();
    const side = new THREE.Vector3().crossVectors(up, new THREE.Vector3(0, 1, 0)); if (side.lengthSq() < 1e-4) side.set(1, 0, 0); side.normalize().applyAxisAngle(up, rnd() * 3.1416);
    quad(o, up, side, size[0] + rnd() * size[1], rnd() < 0.5 ? 0 : 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(UV, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(CC, 3)); g.setIndex(I); g.computeBoundingSphere(); return g;
}
const triOf = (g) => (g.index ? g.index.count : g.attributes.position.count) / 3;
// trees [[x, y, z, yaw]] → Group (one InstancedMesh per part); R2: kit crown (leafCrownLobed) on the new tips
export function tree2Row(list, V, cov) {
  const grp = new THREE.Group(), SK = tree2Skeleton(T2);
  const C = { cards: 56, cy: 4.15, rx: 1.5, ry: 1.3, seed: 29, spread: 0.5, size: [0.8, 0.4] };   // = kitv.js GUOHUAI.crown (R2 isolates the skeleton)
  const KITLEAF = new URLSearchParams(location.search).get('t2leaf') === 'kit';   // R3: sprig crown by default under ?tree2=1; &t2leaf=kit = R2 crown
  const crown = KITLEAF ? V.leafCrownLobed(SK.tips, C.cards, C.cy, C.rx, C.ry, C.seed, V.M2.crown.tint, V.M2.crown.bright, C.spread, C.size) : sprigCrown(SK);
  const map = KITLEAF ? kitLeafCard(cov) : sprigAtlas(cov);
  const leafMat = new THREE.MeshStandardMaterial({ map, alphaTest: 0.5, alphaToCoverage: true, side: THREE.DoubleSide, roughness: 0.85, vertexColors: true });
  const imT = new THREE.InstancedMesh(SK.geo, bark2(V, T2.bark), list.length), imC = new THREE.InstancedMesh(crown, leafMat, list.length);
  const M = new THREE.Matrix4(), q = new THREE.Quaternion(), p = new THREE.Vector3(), sc = new THREE.Vector3(), col = new THREE.Color();
  let s = 7; const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  list.forEach(([x, y, z, yaw], i) => { const k = 0.92 + rnd() * 0.16; q.setFromAxisAngle(UP, yaw + rnd() * 6.283); M.compose(p.set(x, y, z), q, sc.set(k, k, k));
    imT.setMatrixAt(i, M); imC.setMatrixAt(i, M); imC.setColorAt(i, col.setHSL(0.27 + (rnd() - 0.5) * 0.03, 0.42, 0.2 * (0.9 + rnd() * 0.2))); });
  for (const im of [imT, imC]) { im.computeBoundingSphere(); im.castShadow = im.receiveShadow = true; grp.add(im); }
  const st = { trees: list.length, woodTris: triOf(SK.geo), leafTris: triOf(crown), draws: 2, tips: SK.tips.length, twigs: SK.twigs.length, leafTexBytes: map.userData.bytes || 0, leafTexBytesMips: map.userData.bytesMips || 0, leafCov: map.userData.coverage };
  st.triEach = st.woodTris + st.leafTris; return { grp, stats: st };
}
// same card as kitv.js leafCard (R2 keeps the kit crown; R3 replaces it with the 国槐 sprig atlas)
function kitLeafCard(cov, size = 128, seed = 41) {
  const cv = document.createElement('canvas'); cv.width = cv.height = size; const g = cv.getContext('2d'); let s = seed; const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  for (let k = 0; k < 260; k++) { const a = r() * 6.283, d = Math.pow(r(), 0.6) * size * 0.42, x = size / 2 + Math.cos(a) * d, y = size / 2 + Math.sin(a) * d, L = (150 + r() * 100) | 0;
    g.save(); g.translate(x, y); g.rotate(r() * 6.283); g.fillStyle = `rgb(${(L * 0.92) | 0},${L},${(L * 0.8) | 0})`; g.beginPath(); g.ellipse(0, 0, size * 0.03, size * 0.016, 0, 0, 6.283); g.fill(); g.restore(); }
  return cov(cv, 0.5);
}
