// 网上盐湖 · CC0 decals for 旧感 (realism pass 2). Atlas public/tex/aging/decals_cc0.webp = 4 × 256 px tiles, built
// from ambientCG (CC0 1.0, Lennart Demes) Leaking001 | Leaking008 | ManholeCover008 | Grate001 (Color + Opacity →
// RGBA); see assets/CREDITS.md. Placed as thin quads (InstancedMesh, polygonOffset), no projection:
//   · run-off streaks hanging from the 城台 parapet (8.8 m), following the 0.35 m batter, away from the arches;
//   · manhole covers and gully grates along 盬街 (north + south of the plaza).
// Positions/counts 【估】 (no survey of the real covers). ?decals=0 turns them off.
import * as THREE from 'three';

export function buildDecals(scene, L, heightAt, { base = './', mobile = false } = {}) {
  if (!L || new URLSearchParams(location.search).get('decals') === '0') return null;
  // clones share the Source; they only upload once the image is there, so flag every clone in onLoad (flagging
  // before load logs "Texture marked for update but no image data" and the clones stay blank)
  const clones = [];
  const tex = new THREE.TextureLoader().load(base + 'tex/aging/decals_cc0.webp', () => { for (const t of clones) t.needsUpdate = true; });
  tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
  const tile = (i) => { const t = tex.clone(); if (!tex.image) t.version = 0; t.repeat.set(0.25, 1); t.offset.set(i * 0.25, 0); clones.push(t); return t; };
  const mat = (i, o = {}) => new THREE.MeshStandardMaterial({ map: tile(i), transparent: true, depthWrite: false, alphaTest: 0.02,
    roughness: o.rough ?? 0.9, metalness: o.metal ?? 0, color: o.color ?? 0xffffff, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 });
  const c = Math.cos(L.rot || 0), s = Math.sin(L.rot || 0);
  const W = (x, z) => [L.x + x * c + z * s, L.z - x * s + z * c];
  const grp = new THREE.Group(); grp.name = 'decals'; scene.add(grp);
  const M = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), v = new THREE.Vector3(), sc = new THREE.Vector3();
  const inst = (geo, m, list) => {
    const im = new THREE.InstancedMesh(geo, m, list.length);
    list.forEach((t, i) => { e.set(t.rx || 0, t.ry || 0, 0, 'YXZ'); q.setFromEuler(e); M.compose(v.set(...t.p), q, sc.set(t.sx, t.sy, 1)); im.setMatrixAt(i, M); });
    im.receiveShadow = true; im.renderOrder = 5; grp.add(im); return im;
  };
  const plane = new THREE.PlaneGeometry(1, 1);

  // 1 城台 streaks: faces at local ±half (10.4 m at the ground, batter 0.35 m over 8.8 m). Arches sit mid-face, so
  // streaks go at |u| 4.2–8.6 m. Quad hangs from 8.75 m, 2.5–4.5 m long, leaning with the batter.
  const H = 8.75, half = (h) => 10.4 - 0.35 * h / 8.8, lean = Math.atan2(0.35, 8.8);
  let sd = 7; const r = () => (sd = (sd * 16807) % 2147483647) / 2147483647;
  const st = [[], []];
  for (const [dx, dz] of [[0, 1], [1, 0], [0, -1], [-1, 0]]) for (const side of [-1, 1]) for (let k = 0; k < 2; k++) {
    const u = side * (4.2 + r() * 4.4), len = 2.5 + r() * 2.0, w = 1.2 + r() * 1.4, ym = H - len / 2, off = half(ym) + 0.03;
    const lx = dx * off - dz * u, lz = dz * off + dx * u;
    const [x, z] = W(lx, lz);
    const ry = Math.atan2(dx, dz) + (L.rot || 0);   // plane +Z faces out of this face
    st[k % 2].push({ p: [x, L.y + ym, z], ry, rx: -lean, sx: w, sy: len });
  }
  inst(plane, mat(0, { color: 0xb8b4aa }), st[0]); inst(plane, mat(1, { color: 0xa8a49a }), st[1]);

  // 2 盬街 ground: covers every ~22 m, alternating sides, grates at the kerb line (x = ±5.5 m) 【估】
  const flat = plane.clone(); flat.rotateX(-Math.PI / 2);
  const mh = [], gr = [];
  for (const [z0, z1] of [[-165, -66], [92, 196]]) for (let z = z0 + 6; z < z1; z += 22) {
    const [x, zz] = W((Math.floor(z / 22) % 2 ? 1.6 : -1.6), z); mh.push({ p: [x, heightAt(x, zz) + 0.1, zz], ry: (L.rot || 0), sx: 0.8, sy: 0.8 });
    for (const side of [-1, 1]) { const [gx, gz] = W(side * 5.5, z + 11); gr.push({ p: [gx, heightAt(gx, gz) + 0.1, gz], ry: (L.rot || 0), sx: 0.75, sy: 0.75 }); }
  }
  if (!mobile) { inst(flat, mat(2, { rough: 0.55, metal: 0.4, color: 0x9a9a98 }), mh); inst(flat, mat(3, { rough: 0.7, metal: 0.2 }), gr); }
  console.log('decals:', { streaks: st[0].length + st[1].length, manholes: mh.length, grates: gr.length });
  return grp;
}
