// 网上盐湖 · street life around 钟楼广场 (realism pass 1): 悬铃木, 路灯, 花箱, parked 电动车 and cars.
// Everything is procedural geometry drawn with InstancedMesh (one draw call per part type).
// Placement is in 钟楼-local metres (x ⟂ 盬街 ≈ENE, z = south along 盬街) — 【估】 from offline reference aerials (not in repo) and
// offline reference frames of the 正南/北券门 (not in repo); not surveyed. Trees follow the season of the simulated date.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { addLampPool } from './modules/lightpool.js';

const COLD_OPT = typeof location !== 'undefined' ? new URLSearchParams(location.search).get('coldopt') !== '0' : true;

function rng(seed) { return () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; }; }
function paint(g, hex) {
  const c = new THREE.Color(hex), n = g.attributes.position.count, a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { a[i * 3] = c.r; a[i * 3 + 1] = c.g; a[i * 3 + 2] = c.b; }
  g.setAttribute('color', new THREE.BufferAttribute(a, 3)); return g;
}
const ni = (g) => (g.index ? g.toNonIndexed() : g);
function merge(list) { return mergeGeometries(list.map(g => { g = ni(g); for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'color'].includes(k)) g.deleteAttribute(k); return g; })); }

// ---- 悬铃木: trunk + 3 limbs + branches (recursive), crown of noisy lobes (leaf season) ----
function planeTree(season, seed = 5) {
  const r = rng(seed), parts = [], leaves = [];
  const bark = (h) => new THREE.Color().setHSL(0.11 + r() * 0.04, 0.12, 0.55 + r() * 0.12).getHex(); // mottled cream/grey-green bark
  function limb(p0, dir, len, rad, depth) {
    const g = new THREE.CylinderGeometry(rad * 0.68, rad, len, 6, 1, true);
    g.translate(0, len / 2, 0);
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
    g.applyQuaternion(q); g.translate(p0.x, p0.y, p0.z); parts.push(paint(g, bark()));
    const end = p0.clone().addScaledVector(dir, len);
    if (depth === 0) { if (season !== 'bare') leaves.push(end); return; }
    const n = depth === 3 ? 3 : 3;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + r() * 0.8, tilt = depth === 3 ? 0.55 + r() * 0.2 : 0.35 + r() * 0.35;
      const d = new THREE.Vector3(Math.cos(a) * Math.sin(tilt), Math.cos(tilt), Math.sin(a) * Math.sin(tilt)).lerp(dir, 0.35).normalize();
      limb(end, d, len * (0.62 + r() * 0.15), rad * 0.62, depth - 1);
    }
  }
  limb(new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, 1, 0), 3.4, 0.24, 3);
  const trunk = merge(parts);
  let crown = null;
  if (leaves.length) {
    const col = season === 'autumn' ? [0x9a7a3a, 0x8a5f2a, 0xa88a45] : [0x4f6b33, 0x5d7a3a, 0x46602d];
    const lobes = leaves.map((p, i) => {
      const g = new THREE.IcosahedronGeometry(1.5 + r() * 0.9, 1); const pa = g.attributes.position;
      for (let k = 0; k < pa.count; k++) { const s = 0.8 + r() * 0.4; pa.setXYZ(k, pa.getX(k) * s, pa.getY(k) * s * 0.8, pa.getZ(k) * s); }
      g.computeVertexNormals(); g.translate(p.x, p.y + 0.4, p.z); return paint(g, col[i % 3]);
    });
    crown = merge(lobes);
  }
  return { trunk, crown };
}

function lamp() { // single-arm street lamp, 9 m 【估】
  const p = [];
  const pole = new THREE.CylinderGeometry(0.07, 0.11, 9, 8); pole.translate(0, 4.5, 0); p.push(paint(pole, 0x6b6e70));
  const base = new THREE.CylinderGeometry(0.2, 0.22, 0.6, 8); base.translate(0, 0.3, 0); p.push(paint(base, 0x4b4d4f));
  const arm = new THREE.BoxGeometry(0.08, 0.08, 1.8); arm.translate(0, 8.9, 0.85); p.push(paint(arm, 0x6b6e70));
  const head = new THREE.BoxGeometry(0.32, 0.14, 0.75); head.translate(0, 8.85, 1.75); p.push(paint(head, 0x8a8d90));
  const glow = new THREE.BoxGeometry(0.26, 0.02, 0.6); glow.translate(0, 8.77, 1.75);
  return { body: merge(p), glow: ni(glow) };
}

function ebike() { // parked e-bike / scooter, ~1.7 m long; body tinted per instance
  const body = [], dark = [];
  for (const z of [-0.6, 0.6]) { const w = new THREE.TorusGeometry(0.23, 0.07, 6, 14); w.rotateY(Math.PI / 2); w.translate(0, 0.3, z); dark.push(paint(w, 0x1b1b1c)); }
  const deck = new THREE.BoxGeometry(0.3, 0.12, 0.9); deck.translate(0, 0.42, 0); body.push(paint(deck, 0xffffff));
  const rear = new THREE.BoxGeometry(0.34, 0.38, 0.6); rear.translate(0, 0.62, -0.38); body.push(paint(rear, 0xffffff));
  const seat = new THREE.BoxGeometry(0.28, 0.08, 0.55); seat.translate(0, 0.86, -0.35); dark.push(paint(seat, 0x222222));
  const fork = new THREE.BoxGeometry(0.12, 0.8, 0.12); fork.rotateX(-0.3); fork.translate(0, 0.72, 0.55); body.push(paint(fork, 0xffffff));
  const bar = new THREE.CylinderGeometry(0.025, 0.025, 0.62, 6); bar.rotateZ(Math.PI / 2); bar.translate(0, 1.1, 0.66); dark.push(paint(bar, 0x222222));
  const box = new THREE.BoxGeometry(0.36, 0.3, 0.36); box.translate(0, 1.05, -0.62); dark.push(paint(box, 0x303234)); // 尾箱
  return { body: merge(body), dark: merge(dark) };
}

function car() { // generic Chinese family sedan/SUV silhouette, 4.6 × 1.8 m
  const body = [], dark = [];
  const lo = new THREE.BoxGeometry(1.8, 0.62, 4.6, 1, 1, 1); lo.translate(0, 0.58, 0);
  const pa = lo.attributes.position; for (let i = 0; i < pa.count; i++) if (pa.getY(i) > 0.8) pa.setX(i, pa.getX(i) * 0.97);
  body.push(paint(lo, 0xffffff));
  const hood = new THREE.BoxGeometry(1.72, 0.12, 1.2); hood.translate(0, 0.92, 1.55); body.push(paint(hood, 0xffffff));
  const cab = new THREE.BoxGeometry(1.6, 0.6, 2.3); const cp = cab.attributes.position;
  for (let i = 0; i < cp.count; i++) if (cp.getY(i) > 0) { cp.setX(i, cp.getX(i) * 0.9); cp.setZ(i, cp.getZ(i) * 0.78 - 0.1); }
  cab.translate(0, 1.18, -0.25); dark.push(paint(cab, 0x1d252d));
  const roof = new THREE.BoxGeometry(1.42, 0.05, 1.7); roof.translate(0, 1.5, -0.35); body.push(paint(roof, 0xffffff));
  for (const [x, z] of [[-0.8, 1.45], [0.8, 1.45], [-0.8, -1.45], [0.8, -1.45]]) {
    const w = new THREE.CylinderGeometry(0.33, 0.33, 0.24, 12); w.rotateZ(Math.PI / 2); w.translate(x, 0.33, z); dark.push(paint(w, 0x151515));
  }
  for (const x of [-0.6, 0.6]) { const l = new THREE.BoxGeometry(0.35, 0.1, 0.04); l.translate(x, 0.78, 2.31); dark.push(paint(l, 0xd8d8d0)); const t = l.clone(); t.translate(0, 0, -4.62); dark.push(paint(t, 0x8a1010)); }
  return { body: merge(body), dark: merge(dark) };
}

function planter(potOnly = false) {
  const pot = new THREE.CylinderGeometry(0.62, 0.5, 0.75, 14); pot.translate(0, 0.375, 0); paint(pot, 0x6e5a48);
  if (potOnly) return pot;
  const bush = new THREE.IcosahedronGeometry(0.75, 1); bush.scale(1, 0.85, 1); bush.translate(0, 1.25, 0); paint(bush, 0x4d6a30);
  return merge([pot, bush]);
}

export function buildProps(scene, L, mobile, { pveg = false } = {}) {
  const grp = new THREE.Group(); grp.position.set(L.x, L.y, L.z); grp.rotation.y = L.rot || 0; scene.add(grp);
  const r = rng(11);
  const month = new Date(Date.now() + 8 * 3600e3).getUTCMonth() + 1; // 北京时间
  const season = new URLSearchParams(location.search).get('season') || ((month >= 12 || month <= 3) ? 'bare' : month === 11 ? 'autumn' : 'leaf');
  const vc = (o = {}) => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8, ...o });
  const inst = (geo, mat, xs, shadow = true) => {
    const m = new THREE.InstancedMesh(geo, mat, xs.length); const M4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler();
    xs.forEach((t, i) => { e.set(0, t.ry || 0, 0); q.setFromEuler(e); M4.compose(new THREE.Vector3(t.x, t.y || 0.04, t.z), q, new THREE.Vector3(t.s || 1, t.s || 1, t.s || 1)); m.setMatrixAt(i, M4); if (t.c !== undefined) m.setColorAt(i, new THREE.Color(t.c)); });
    m.castShadow = shadow && !mobile; m.receiveShadow = true; grp.add(m); return m;
  };
  // ---- 悬铃木 rows along the streets bounding the plaza 【估】
  const T = [];
  for (let z = -48; z <= 78; z += 8.5) { T.push({ x: 71, z }); T.push({ x: -67, z: z + 4 }); }
  for (let x = -60; x <= 64; x += 8.5) T.push({ x, z: 85 });
  for (let x = -14; x <= 14; x += 9.5) if (Math.abs(x) > 6) T.push({ x, z: -58 });
  T.forEach(t => { t.ry = r() * 6.28; t.s = 0.85 + r() * 0.35; });
  if (!pveg) {
    const tree = planeTree(season);
    inst(tree.trunk, vc({ roughness: 0.9 }), T);
    if (tree.crown) inst(tree.crown, vc({ roughness: 0.85 }), T);
  }
  // ---- 路灯 along the same streets, between trees
  const Lp = [];
  for (let z = -44; z <= 76; z += 25.5) { Lp.push({ x: 69.5, z, ry: -Math.PI / 2 }); Lp.push({ x: -65.5, z: z + 6, ry: Math.PI / 2 }); }
  const lm = lamp();
  inst(lm.body, vc({ roughness: 0.5, metalness: 0.5 }), Lp);
  const glowMat = new THREE.MeshStandardMaterial({ color: 0x333333, emissive: 0xffd9a0, emissiveIntensity: 0 });
  inst(lm.glow, glowMat, Lp, false);
  // ---- 花箱 planters on the south approach (正南 frame shows rows of large pots) 【估】
  const P = [];
  for (const x of [-9, -5, 5, 9]) for (const z of [24, 32]) P.push({ x, z, ry: r() * 6, s: 0.9 + r() * 0.2 });
  inst(planter(pveg), vc({ roughness: 0.85 }), P);
  // ---- parked e-bikes: rows in front of the west block shops and the east block 【估】
  const EB = [], cols = [0xe8e6e0, 0x2a5aa8, 0xc23b3b, 0x9ea3a8, 0x2b2b2b, 0xf0c419, 0x7bb3d6, 0xe7a1b3];
  const _isShotEB = typeof location !== 'undefined' && !!new URLSearchParams(location.search).get('shot');
  const row = (x0, z0, n, dx, dz, ry) => { for (let i = 0; i < n; i++) if (r() > 0.18) EB.push({ x: x0 + dx * i + (r() - 0.5) * 0.15, z: z0 + dz * i, ry: ry + (r() - 0.5) * 0.25, c: cols[Math.floor(r() * cols.length)] }); };
  row(-58, 26.8, 22, 0.75, 0, 0); row(-21.5, 40, 10, 0, 0.75, Math.PI / 2); row(16, _isShotEB ? 13.5 : 15.3, 14, 0.78, 0, 0); if (_isShotEB) row(-5.5, -14, 6, -0.75, 0, Math.PI);
  const eb = ebike();
  inst(eb.body, vc({ roughness: 0.4, metalness: 0.1 }), EB);
  inst(eb.dark, vc({ roughness: 0.7 }), EB.map(t => ({ ...t, c: 0xffffff })));
  // ---- parked cars along the west E–W lane (south kerb) and the east road 【估】
  const C = [], ccols = [0xf2f2f0, 0xc9ccce, 0x1c1e20, 0x5b6066, 0xf2f2f0, 0x8a1d22, 0x2d4a6e];
  for (let x = -58; x < -24; x += 5.6) if (r() > 0.25) C.push({ x, z: 23.1, ry: Math.PI / 2 + (r() - 0.5) * 0.04, c: ccols[Math.floor(r() * ccols.length)] });
  for (let z = -40; z < 70; z += 6.2) if (r() > 0.5) C.push({ x: 74.5, z, ry: (r() > 0.5 ? 0 : Math.PI), c: ccols[Math.floor(r() * ccols.length)] });
  const cr = car();
  inst(cr.body, vc({ roughness: 0.25, metalness: 0.4 }), C);
  inst(cr.dark, vc({ roughness: 0.15, metalness: 0.2 }), C.map(t => ({ ...t, c: 0xffffff })));
  // pass 2 · lamp hygiene (scottstts practical lighting / wolffe lighting, MIT — method): every lamp head glows
  // (emissive), and only a fixed pool of the 8 lamps nearest the camera are real PointLights (decay 2, finite
  // distance; fixed count so materials never recompile). Replaces the player-following streetGlow.
  grp.updateMatrixWorld(true);
  const toAnchor = (t) => {
    const v = grp.localToWorld(new THREE.Vector3(t.x, t.y || 0.04, t.z));
    return { x: v.x, y: v.y, z: v.z, ry: (t.ry || 0) + (L.rot || 0), s: t.s || 1 };
  };
  const pvegAnchors = { trees: T.map(toAnchor), planters: P.map(toAnchor) };
  const heads = Lp.map(t => { const v = new THREE.Vector3(Math.sin(t.ry) * 1.75, 8.7, Math.cos(t.ry) * 1.75).add(new THREE.Vector3(t.x, 0.04, t.z)); return grp.localToWorld(v); });
  const _isShotP = typeof location !== 'undefined' && !!new URLSearchParams(location.search).get('shot');
  const POOL = (mobile || COLD_OPT) ? 0 : 8, pool = [];
  if (COLD_OPT && !mobile) {
    for (const h of heads) addLampPool(h.x, h.y - 8.7, h.z, 0, { reach: 0, h: 8.7, k: 1.55, warm: true });
  }
  for (let i = 0; i < POOL; i++) { const l = new THREE.PointLight(0xffc58a, 0, _isShotP ? 16 : 28, _isShotP ? 2 : 1.6); scene.add(l); pool.push(l); }   // ≈2700 K 【估】 (盬街 2026-11 night frame: warm white heads)
  let poolT = 0;
  return {
    group: grp, season, heads, pvegAnchors,
    update(day, k = 1, cam = null, dt = 0) {
      const n = 1 - day;
      glowMat.emissiveIntensity = n * 6 * k;
      if (!POOL || !cam) return;
      poolT -= dt;
      if (poolT <= 0) { poolT = 0.5;
        const order = heads.map((h, i) => [h.distanceToSquared(cam.position), i]).sort((a, b) => a[0] - b[0]);
        pool.forEach((l, j) => { const o = order[j]; if (o) l.position.copy(heads[o[1]]); });
      }
      for (const l of pool) { l.intensity = n * 120 * k; }   // ≈0.2 (exposure-compensated units) on the kerb 9 m below 【估】
    },
  };
}
