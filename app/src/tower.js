// 运城钟楼（2022 重建）程序化模型：十字券洞城台 + 二层三檐 + 十字歇山顶。
// 官方尺寸：城台占地 432.64 m²（≈20.8 m 见方），台高 8.8 m，平座每边 9.58 m，脊刹顶 28.82 m。
// 其余分件尺寸（柱高、出檐、斗拱高）为按照片比例估算，标【估】。
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { pbr, boxUV, dougongTexture, latticeTexture, greyBrickMat, tongwaMat } from './materials.js';

const ZHONGLOU = {
  base: 20.8, baseH: 8.8, arch: 4.6, archSpring: 3.6, batter: 0.35,
  f1: { y: 8.8, plinth: 0.35, colHalf: 6.0, bays: 4, colH: 3.6, colR: 0.24, wallHalf: 4.2 },
  e1: { outer: 7.7, inner: 4.5, rise: 1.6, lift: 0.9 },
  pz: { half: 4.79, rail: 1.0 },                     // 平座 9.58 m（官方）
  f2: { wallHalf: 3.7, h: 3.1, colHalf: 4.5 },
  e2: { outer: 6.3, inner: 3.5, rise: 1.3, lift: 0.8 },
  f3: { wallHalf: 3.3, h: 1.1 },
  top: { outer: 5.8, inner: 3.4, skirtRise: 1.3, ridgeY: 26.2, lift: 0.8 },
  finial: 28.82,
  roof: 'glazed-green',
};

function eave(outer, inner, y0, rise, lift, segA = 14, segT = 6, t0 = 0, t1 = 1) {
  // four concave sides with 翼角起翘 (corners lifted and flung out)
  const pos = [], uv = [], idx = [];
  const sides = [[0, 1], [1, 0], [0, -1], [-1, 0]];
  const slope = Math.hypot(outer - inner, rise);
  for (const [dx, dz] of sides) {
    const px = -dz, pz = dx, base = pos.length / 3;
    for (let j = 0; j <= segT; j++) {
      const t = t0 + (t1 - t0) * j / segT, h = outer + (inner - outer) * t;
      for (let i = 0; i <= segA; i++) {
        const s = -1 + 2 * i / segA, a = s * h, c = Math.pow(Math.abs(s), 4) * (1 - t);
        const fling = lift * 0.7 * c;
        let x = dx * (h + fling) + px * a * (1 + fling / h), z = dz * (h + fling) + pz * a * (1 + fling / h);
        const y = y0 + rise * Math.pow(t, 1.7) + lift * c;
        pos.push(x, y, z); uv.push(a, t * slope);
      }
    }
    for (let j = 0; j < segT; j++) for (let i = 0; i < segA; i++) {
      const k = base + j * (segA + 1) + i, k2 = k + segA + 1;
      idx.push(k, k2, k + 1, k + 1, k2, k2 + 1);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx); g.computeVertexNormals();
  return g;
}
function soffit(g, drop) { // underside copy, flipped
  const s = g.clone(); s.translate(0, -drop, 0);
  const idx = s.index.array; for (let i = 0; i < idx.length; i += 3) { const t = idx[i]; idx[i] = idx[i + 1]; idx[i + 1] = t; }
  s.computeVertexNormals(); return s;
}
function hipRidges(outer, inner, y0, rise, lift, r) {
  const parts = [];
  for (const [sx, sz] of [[1, 1], [1, -1], [-1, -1], [-1, 1]]) {
    const pts = [];
    for (let j = 0; j <= 8; j++) {
      const t = j / 8, h = outer + (inner - outer) * t, c = 1 - t, fl = lift * 0.7 * c;
      pts.push(new THREE.Vector3(sx * (h + fl) * (1 + fl / h), y0 + rise * Math.pow(t, 1.7) + lift * c + r * 0.6, sz * (h + fl) * (1 + fl / h)));
    }
    parts.push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 12, r, 6));
  }
  return parts;
}
function ring(half, h, t, y) { // four thin boxes forming a square band, outer half-size `half`
  return [[0, half - t / 2, 2 * half, t], [0, -half + t / 2, 2 * half, t], [half - t / 2, 0, t, 2 * half - 2 * t], [-half + t / 2, 0, t, 2 * half - 2 * t]]
    .map(([x, z, w, d]) => { const g = new THREE.BoxGeometry(w, h, d); g.translate(x, y + h / 2, z); return g; });
}
function bandUV(g, half) { // u = perimeter metres, v = height
  g = g.index ? g.toNonIndexed() : g; const p = g.attributes.position, uv = new Float32Array(p.count * 2);
  const b = new THREE.Box3().setFromBufferAttribute(p);
  for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i); uv[i * 2] = Math.abs(x) > Math.abs(z) ? z : x; uv[i * 2 + 1] = (p.getY(i) - b.min.y) / (b.max.y - b.min.y || 1); }
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.computeVertexNormals(); return g;
}

export function buildTower(L, cfg = ZHONGLOU, opts = {}) {
  const C = cfg, grp = new THREE.Group();
  // colours sampled from 2025 aerial photos (offline reference, not in repo): 城台 #a6a29e, 柱/枋 #6e3524, 瓦面灰 + 孔雀蓝绿琉璃剪边
  const brick = greyBrickMat(2);
  const tiles = tongwaMat([128, 126, 119]);
  const tilesG = tongwaMat([64, 138, 126], { roughness: 0.3, metalness: 0.05 });
  const ridgeM = new THREE.MeshStandardMaterial({ color: opts.ridgeColor ?? 0x3d7d70, roughness: 0.3 });
  const red = pbr('wood_table_001', 2, { color: opts.woodColor ?? 0x9a4a2c, roughness: 0.6 });
  const soff = new THREE.MeshStandardMaterial({ color: 0x4a3226, roughness: 0.9 });
  const dgT = dougongTexture(); dgT.repeat.set(1 / 1.6, 1);
  const dg = new THREE.MeshStandardMaterial({ map: dgT, roughness: 0.8 });
  const latT = latticeTexture(); latT.repeat.set(1 / 1.8, 1);
  const lat = new THREE.MeshStandardMaterial({ map: latT, roughness: 0.7 });
  const gold = new THREE.MeshStandardMaterial({ color: 0xc9a24a, roughness: 0.3, metalness: 0.7 });
  const plaster = new THREE.MeshStandardMaterial({ color: 0x97928c, roughness: 0.95 });
  const iron = new THREE.MeshStandardMaterial({ color: 0x2c2c2e, roughness: 0.5, metalness: 0.6 });
  // eave = grey 筒瓦 field + glazed band at the eave edge (剪边)
  const roofEave = (o, i, y, rs, lf) => { add(eave(o, i, y, rs, lf, 14, 2, 0, 0.2), tilesG); add(eave(o, i, y, rs, lf, 14, 5, 0.2, 1), tiles); return eave(o, i, y, rs, lf); };
  const add = (geos, mat, shadow = true) => { const m = new THREE.Mesh(Array.isArray(geos) ? mergeGeometries(geos.map(g => g.index ? g.toNonIndexed() : g)) : geos, mat); m.castShadow = shadow; m.receiveShadow = true; grp.add(m); return m; };

  // ---------- 城台 (十字券洞) ----------
  const s = C.base, h = C.baseH, a = C.arch, q = (s - a) / 2, crown = C.archSpring + a / 2;
  const baseGeos = [];
  for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
    const g = new THREE.BoxGeometry(q, h, q);
    // 收分 (batter): pull outer top vertices in
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) if (p.getY(i) > 0) {
      if (Math.sign(p.getX(i)) === sx) p.setX(i, p.getX(i) - sx * C.batter);
      if (Math.sign(p.getZ(i)) === sz) p.setZ(i, p.getZ(i) - sz * C.batter);
    }
    g.translate(sx * (a + q) / 2, h / 2, sz * (a + q) / 2); baseGeos.push(g);
  }
  // vault arms: profile = rect a×h minus semicircular-topped opening, extruded along arm
  const prof = new THREE.Shape(); prof.moveTo(-a / 2, 0); prof.lineTo(-a / 2, h); prof.lineTo(a / 2, h); prof.lineTo(a / 2, 0); prof.lineTo(a / 2, C.archSpring);
  prof.absarc(0, C.archSpring, a / 2, 0, Math.PI, false); prof.lineTo(-a / 2, 0);
  for (const dir of [0, 1, 2, 3]) {
    const g = new THREE.ExtrudeGeometry(prof, { depth: q - (dir % 2 ? 0 : 0), bevelEnabled: false, curveSegments: 16 });
    g.translate(0, 0, a / 2); g.rotateY(dir * Math.PI / 2); baseGeos.push(g);
  }
  { const g = new THREE.BoxGeometry(a, h - crown, a); g.translate(0, crown + (h - crown) / 2, 0); baseGeos.push(g); }
  // 宇墙 + 垛口 on top
  const par = 1.1, inset = C.batter;
  baseGeos.push(...ring(s / 2 - inset, par, 0.6, h));
  const per = s - 2 * inset, n = Math.floor(per / 2.2);
  for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) for (let i = 0; i < n; i++) {
    const t = -per / 2 + (i + 0.5) * per / n, g = new THREE.BoxGeometry(dz ? 1.2 : 0.6, 0.6, dz ? 0.6 : 1.2);
    g.translate(dz ? t : dx * (per / 2 - 0.3), h + par + 0.3, dz ? dz * (per / 2 - 0.3) : t); baseGeos.push(g);
  }
  add(boxUV(mergeGeometries(baseGeos.map(g => g.index ? g.toNonIndexed() : g))), brick);
  // top paving + 匾额 above each arch
  { const g = new THREE.BoxGeometry(s - 2 * inset - 1.2, 0.1, s - 2 * inset - 1.2); g.translate(0, h + 0.05, 0); add(g, plaster); }
  for (let d = 0; d < 4; d++) { const g = new THREE.BoxGeometry(2.6, 1.0, 0.12); g.translate(0, crown + 1.5, s / 2 + 0.02); g.rotateY(d * Math.PI / 2); add(g, new THREE.MeshStandardMaterial({ color: 0xbdb4a4, roughness: 0.8 })); }

  // ---------- 一层 ----------
  const F = C.f1, y1 = F.y + F.plinth;
  { const g = new THREE.BoxGeometry(2 * F.colHalf + 1.2, F.plinth, 2 * F.colHalf + 1.2); g.translate(0, F.y + F.plinth / 2, 0); add(boxUV(g), brick); }
  const cols = [];
  for (let i = 0; i <= F.bays; i++) for (const [sx, sz, sw] of [[1, 0, 0], [0, 1, 1]]) {
    const t = -F.colHalf + 2 * F.colHalf * i / F.bays;
    for (const sgn of [1, -1]) { if (sw === 1 && (i === 0 || i === F.bays)) continue;
      const g = new THREE.CylinderGeometry(F.colR, F.colR * 1.06, F.colH, 12); g.translate(sx ? t : sgn * F.colHalf, y1 + F.colH / 2, sx ? sgn * F.colHalf : t); cols.push(g); }
  }
  add(cols, red);
  add(bandUV(mergeGeometries(ring(F.wallHalf, F.colH, 0.4, y1).map(g => g.toNonIndexed())), F.wallHalf), lat);
  add(bandUV(mergeGeometries(ring(F.colHalf + F.colR, 0.8, 0.5, y1 + F.colH).map(g => g.toNonIndexed())), F.colHalf), dg);
  const ey1 = y1 + F.colH + 0.8;
  const E1 = C.e1, r1 = roofEave(E1.outer, E1.inner, ey1, E1.rise, E1.lift);
  add(soffit(r1, 0.35), soff, false); add(hipRidges(E1.outer, E1.inner, ey1, E1.rise, E1.lift, 0.16), ridgeM);

  // ---------- 平座 + 二层 ----------
  const P = C.pz, yP = ey1 + E1.rise;
  { const g = new THREE.BoxGeometry(2 * P.half, 0.3, 2 * P.half); g.translate(0, yP, 0); add(g, red); }
  const rail = [...ring(P.half, 0.12, 0.12, yP + P.rail - 0.12), ...ring(P.half, 0.1, 0.1, yP + 0.25)];
  const per2 = 2 * P.half, nb = Math.round(per2 / 0.5);
  for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) for (let i = 0; i <= nb; i++) {
    const t = -P.half + i * per2 / nb, g = new THREE.BoxGeometry(0.06, P.rail, 0.06);
    g.translate(dz ? t : dx * (P.half - 0.05), yP + P.rail / 2, dz ? dz * (P.half - 0.05) : t); rail.push(g);
  }
  add(rail, red);
  const F2 = C.f2, y2 = yP + 0.15;
  add(bandUV(mergeGeometries(ring(F2.wallHalf, F2.h, 0.35, y2).map(g => g.toNonIndexed())), F2.wallHalf), lat);
  const c2 = [];
  for (const [sx, sz] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) for (const k of [0, 1]) {
    const g = new THREE.CylinderGeometry(0.2, 0.2, F2.h, 10); g.translate(sx * (k ? F2.colHalf : F2.wallHalf), y2 + F2.h / 2, sz * (k ? F2.colHalf : F2.wallHalf)); c2.push(g);
  }
  add(c2, red);
  add(bandUV(mergeGeometries(ring(F2.colHalf + 0.2, 0.7, 0.5, y2 + F2.h).map(g => g.toNonIndexed())), F2.colHalf), dg);
  const ey2 = y2 + F2.h + 0.7, E2 = C.e2, r2 = roofEave(E2.outer, E2.inner, ey2, E2.rise, E2.lift);
  add(soffit(r2, 0.3), soff, false); add(hipRidges(E2.outer, E2.inner, ey2, E2.rise, E2.lift, 0.14), ridgeM);

  // ---------- 三层（阁）+ 十字歇山顶 ----------
  const F3 = C.f3, y3 = ey2 + E2.rise;
  add(bandUV(mergeGeometries(ring(F3.wallHalf, F3.h, 0.35, y3).map(g => g.toNonIndexed())), F3.wallHalf), lat);
  add(bandUV(mergeGeometries(ring(F3.wallHalf + 0.25, 0.6, 0.5, y3 + F3.h).map(g => g.toNonIndexed())), F3.wallHalf), dg);
  const T = C.top, ey3 = y3 + F3.h + 0.6, r3 = roofEave(T.outer, T.inner, ey3, T.skirtRise, T.lift);
  add(soffit(r3, 0.3), soff, false); add(hipRidges(T.outer, T.inner, ey3, T.skirtRise, T.lift, 0.13), ridgeM);
  // two crossing gable prisms (歇山上部) → 十字歇山
  const yk = ey3 + T.skirtRise, k = T.inner, R = k + 0.35, ry = T.ridgeY;
  const gable = [], shan = [];
  for (const rot of [0, Math.PI / 2]) {
    const pos = [], uv = [], idx = [], SEG = 8;
    for (const side of [1, -1]) {
      const b = pos.length / 3;
      for (let j = 0; j <= SEG; j++) { const t = j / SEG, zz = side * (k + 0.5) * (1 - t), yy = yk - 0.25 + (ry - yk + 0.25) * Math.pow(t, 1.4);
        for (const xx of [-R, R]) { pos.push(xx, yy, zz); uv.push(xx, t * 5); } }
      for (let j = 0; j < SEG; j++) { const q0 = b + j * 2; side > 0 ? idx.push(q0, q0 + 1, q0 + 2, q0 + 1, q0 + 3, q0 + 2) : idx.push(q0, q0 + 2, q0 + 1, q0 + 1, q0 + 2, q0 + 3); }
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals(); g.rotateY(rot); gable.push(g);
    // 山花 (gable triangles, red with gold 博缝)
    for (const end of [1, -1]) { const sh = new THREE.Shape(); sh.moveTo(-k, 0); sh.lineTo(k, 0); sh.lineTo(0, ry - yk - 0.2); sh.lineTo(-k, 0);
      const sg = new THREE.ShapeGeometry(sh); sg.translate(0, yk, 0); if (end < 0) sg.rotateY(Math.PI); sg.translate(0, 0, 0); sg.rotateY(Math.PI / 2); sg.translate(end * (R - 0.3), 0, 0); sg.rotateY(rot); shan.push(sg); }
    const rg = new THREE.BoxGeometry(2 * R + 0.4, 0.5, 0.35); rg.translate(0, ry + 0.15, 0); rg.rotateY(rot); add(rg, ridgeM);
  }
  add(gable, tiles); add(soffit(mergeGeometries(gable), 0.2), soff, false);
  const shM = new THREE.MeshStandardMaterial({ color: 0x7a4630, roughness: 0.7, side: THREE.DoubleSide }); add(shan, shM);
  // 宝顶 / 脊刹 to official 28.82 m
  const fin = [], fy = ry + 0.4, fh = C.finial - fy;
  { const g = new THREE.CylinderGeometry(0.55, 0.75, fh * 0.25, 12); g.translate(0, fy + fh * 0.125, 0); fin.push(g); }
  { const g = new THREE.SphereGeometry(0.6, 16, 12); g.translate(0, fy + fh * 0.4, 0); fin.push(g); }
  add(fin, gold);
  // 铁刹 (iron trident spire, dark) per photo
  { const g = new THREE.CylinderGeometry(0.06, 0.12, fh * 0.5, 8); g.translate(0, fy + fh * 0.75, 0); add(g, iron);
    const t = new THREE.TorusGeometry(0.45, 0.04, 6, 16, Math.PI); t.rotateZ(Math.PI); t.translate(0, fy + fh * 0.82, 0); add(t, iron); }

  grp.position.set(L.x, L.y, L.z); grp.rotation.y = L.rot || 0;
  if (opts.scale) grp.scale.set(opts.scale[0], opts.scale[1], opts.scale[0]);
  return { group: grp, piers: [[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([sx, sz]) => ({ cx: sx * (a + q) / 2, cz: sz * (a + q) / 2, r: q / 2 })), baseH: h };
}
export { ZHONGLOU };
