// det-hedge-3 · ve.hedge v3 — a clipped hedge built from scratch (own code, MIT like the repo; no textures from outside,
// the leaf atlas is drawn on a canvas at runtime → 0 B of files).
//
// Built like a real clipped privet / photinia hedge, not a shaded box:
//   1. dark woody core (rounded box, inset), so the gaps between leaves read as depth rather than sky
//   2. a shell of leaf sprigs (each card = a twig with 5–7 leaves) scattered on a rounded-box surface, 2–3 layers deep,
//      facing outward with random tilt; per-instance colour = species palette × depth AO × height ramp (foot dark,
//      top light, new growth yellow/red on the top face)
//   3. a few loose shoots poking 8–25 cm out of the top and the upper sides (the hedge between two trims)
//   4. far LOD: the core alone in the average leaf colour (same silhouette), swapped in by THREE.LOD
//
// makeHedge({ length, height, width, species, seed }) → THREE.LOD (Object3D). Origin = hedge foot centre, along +X.
// Species palettes 【估】 from 运城城管局 2024 hedge list (红叶石楠 / 金森女贞 / 大叶黄杨); not colour-matched to photos.
import * as THREE from 'three';

export const SPECIES = {
  jinsen_nvzhen: { leaf: [0x7f9a34, 0x96b040, 0x6a852c], tip: 0xc4cc56, core: 0x1f2a12, len: 0.055 },   // 金森女贞: yellow-green, small
  hongye_shinan: { leaf: [0x3f5a24, 0x4d6a2b, 0x34501f], tip: 0x9a2e1e, core: 0x1a2410, len: 0.075 },   // 红叶石楠: dark green, red new growth
  jinye_nvzhen: { leaf: [0xb3a434, 0xc6b840, 0x968a2a], tip: 0xe2d562, core: 0x2a2a12, len: 0.055 },   // 金叶女贞: golden yellow (veg-kit-3)
  daye_huangyang: { leaf: [0x2f5124, 0x3b6129, 0x28461e], tip: 0x6f9136, core: 0x15200e, len: 0.06 },   // 大叶黄杨: deep glossy green
};

function rng(seed) { let s = seed >>> 0 || 1; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }

// ── leaf sprig atlas: 4 sprigs in a 2×2 grid, 512² RGBA, drawn once and shared ──────────────────────────────────────
let ATLAS = null;
export function leafAtlas() {
  if (ATLAS) return ATLAS;
  const S = 512, c = document.createElement('canvas'); c.width = c.height = S; const g = c.getContext('2d'), r = rng(7);
  const n = document.createElement('canvas'); n.width = n.height = S; const gn = n.getContext('2d');
  gn.fillStyle = 'rgb(128,128,255)'; gn.fillRect(0, 0, S, S);
  for (let cell = 0; cell < 4; cell++) {
    const ox = (cell % 2) * S / 2, oy = Math.floor(cell / 2) * S / 2, C = S / 2;
    // twig from the cell's bottom centre up
    g.strokeStyle = 'rgb(70,58,40)'; g.lineWidth = 3; g.beginPath(); g.moveTo(ox + C / 2, oy + C - 6); g.lineTo(ox + C / 2 + (r() - 0.5) * 20, oy + 20); g.stroke();
    const nl = 6 + Math.floor(r() * 3);
    for (let i = 0; i < nl; i++) {
      const t = 0.12 + 0.8 * i / nl, side = i % 2 ? 1 : -1;
      const bx = ox + C / 2 + (r() - 0.5) * 8, by = oy + C - 6 - t * (C - 30);
      const ang = -Math.PI / 2 + side * (0.6 + r() * 0.5), L = C * (0.26 + r() * 0.1), Wd = L * (0.36 + r() * 0.08);
      const cx = bx + Math.cos(ang) * L * 0.55, cy = by + Math.sin(ang) * L * 0.55;
      for (const [ctx, isN] of [[g, false], [gn, true]]) {
        ctx.save(); ctx.translate(cx, cy); ctx.rotate(ang + Math.PI / 2);
        const grd = ctx.createLinearGradient(-Wd / 2, 0, Wd / 2, 0);
        if (isN) { grd.addColorStop(0, 'rgb(40,128,230)'); grd.addColorStop(0.5, 'rgb(128,128,255)'); grd.addColorStop(1, 'rgb(216,128,230)'); }
        else { const v = 190 + Math.floor(r() * 50); grd.addColorStop(0, `rgb(${v - 40},${v - 40},${v - 40})`); grd.addColorStop(0.5, `rgb(${v},${v},${v})`); grd.addColorStop(1, `rgb(${v - 60},${v - 60},${v - 60})`); }
        ctx.fillStyle = grd; ctx.beginPath(); ctx.ellipse(0, 0, Wd / 2, L / 2, 0, 0, Math.PI * 2); ctx.fill();
        if (!isN) { ctx.strokeStyle = 'rgba(255,255,230,0.55)'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(0, -L / 2 + 2); ctx.lineTo(0, L / 2 - 2); ctx.stroke(); }
        ctx.restore();
      }
    }
    // terminal leaf
    g.fillStyle = 'rgb(225,225,225)'; g.beginPath(); g.ellipse(ox + C / 2, oy + 22, C * 0.09, C * 0.16, 0, 0, Math.PI * 2); g.fill();
  }
  const map = new THREE.CanvasTexture(c); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 4; map.generateMipmaps = true;
  const nmap = new THREE.CanvasTexture(n); nmap.colorSpace = THREE.NoColorSpace;
  return (ATLAS = { map, nmap });
}

// rounded box surface: sample a point on the outside of a box (width w along Z, height h, length l along X), corner radius rc
function sampleSurface(r, l, h, w, rc) {
  // area-weighted pick of top / ±Z sides / ±X ends
  const aTop = l * w, aSide = l * h, aEnd = w * h, tot = aTop + 2 * aSide + 2 * aEnd, u = r() * tot;
  const p = new THREE.Vector3(), nrm = new THREE.Vector3();
  if (u < aTop) { p.set((r() - 0.5) * l, h, (r() - 0.5) * w); }
  else if (u < aTop + 2 * aSide) { const s = u < aTop + aSide ? 1 : -1; p.set((r() - 0.5) * l, Math.pow(r(), 0.85) * h, s * w / 2); }
  else { const s = u < aTop + 2 * aSide + aEnd ? 1 : -1; p.set(s * l / 2, Math.pow(r(), 0.85) * h, (r() - 0.5) * w); }
  // project onto the rounded box: clamp to the inner box shrunk by rc, push out by rc along the difference
  const ix = THREE.MathUtils.clamp(p.x, -l / 2 + rc, l / 2 - rc), iy = THREE.MathUtils.clamp(p.y, rc, h - rc), iz = THREE.MathUtils.clamp(p.z, -w / 2 + rc, w / 2 - rc);
  nrm.set(p.x - ix, p.y - iy, p.z - iz); if (p.y < rc * 0.5) nrm.y = Math.max(nrm.y, 0);
  if (nrm.lengthSq() < 1e-8) nrm.set(0, 1, 0); nrm.normalize();
  p.set(ix, iy, iz).addScaledVector(nrm, rc);
  return { p, nrm };
}

function roundedBox(l, h, w, rc, seg = 3) {
  const g = new THREE.BoxGeometry(l, h, w, Math.max(2, Math.ceil(l / 0.25)), seg * 2, seg * 2), a = g.attributes.position, v = new THREE.Vector3();
  for (let i = 0; i < a.count; i++) {
    v.fromBufferAttribute(a, i); const ix = THREE.MathUtils.clamp(v.x, -l / 2 + rc, l / 2 - rc), iy = THREE.MathUtils.clamp(v.y, -h / 2 + rc, h / 2 - rc), iz = THREE.MathUtils.clamp(v.z, -w / 2 + rc, w / 2 - rc);
    const d = new THREE.Vector3(v.x - ix, v.y - iy, v.z - iz); if (d.lengthSq() > 1e-10) d.setLength(rc); a.setXYZ(i, ix + d.x, iy + d.y + h / 2, iz + d.z);
  }
  g.computeVertexNormals(); return g;
}

export const LOD_FAR = 45;   // m: cards → coloured rounded box
export function makeHedge({ length = 6, height = 0.9, width = 0.6, species = 'jinsen_nvzhen', seed = 1, density = 1 } = {}) {
  const sp = SPECIES[species] || SPECIES.jinsen_nvzhen, r = rng(seed * 9973 + 11), rc = Math.min(0.1, width * 0.18);
  const { map, nmap } = leafAtlas();
  const near = new THREE.Group(); near.name = 'hedge3-near';

  // 1 · woody core, 6 cm inside the leaf shell
  const coreMat = new THREE.MeshStandardMaterial({ color: sp.core, roughness: 1 });
  const core = new THREE.Mesh(roundedBox(length - 0.12, height - 0.07, width - 0.12, rc * 0.7), coreMat);
  core.castShadow = core.receiveShadow = true; near.add(core);

  // 2 · leaf sprig shell
  const area = length * width + 2 * length * height + 2 * width * height, card = sp.len / 0.15 * 0.62;   // the atlas card holds 4 sprigs; one leaf ≈ 0.15 of the card
  const N = Math.round(area * 260 * density), shoots = Math.round(length * 2.5 * density);
  const q = new THREE.PlaneGeometry(card, card); q.translate(0, card * 0.1, 0);   // pivot near the card centre: clipped shell, sprigs lie along the surface
  // bend the card normals outward (+Z of the card) so the shell lights like a surface, not a bag of random planes
  const leafMat = new THREE.MeshStandardMaterial({ map, normalMap: nmap, normalScale: new THREE.Vector2(0.6, 0.6), alphaTest: 0.45, side: THREE.DoubleSide, roughness: 0.62, metalness: 0 });
  leafMat.onBeforeCompile = (s) => {   // back faces: flip the normal and dim (translucency-lite: light through the leaf, warmer)
    s.fragmentShader = s.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\n  if (!gl_FrontFacing) diffuseColor.rgb *= vec3(0.78, 0.86, 0.6);');
  };
  const im = new THREE.InstancedMesh(q, leafMat, N + shoots * 4); im.castShadow = true; im.receiveShadow = true;
  const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), S = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0), tmp = new THREE.Vector3();
  const base = sp.leaf.map(c => new THREE.Color(c)), tip = new THREE.Color(sp.tip), col = new THREE.Color();
  let k = 0;
  const place = (p, out, depth, scale, isTip) => {
    // orientation: card's +Y (twig direction) mostly along the outward normal tilted toward up; card's +Z faces out
    const t1 = new THREE.Vector3().crossVectors(out, Math.abs(out.y) > 0.9 ? new THREE.Vector3(1, 0, 0) : up).normalize(), t2 = new THREE.Vector3().crossVectors(out, t1);
    const a = r() * Math.PI * 2, dir = t1.multiplyScalar(Math.cos(a)).add(t2.multiplyScalar(Math.sin(a))).addScaledVector(out, isTip ? 1.4 : (out.y > 0.7 ? 0.02 : 0.08) + r() * 0.15).normalize();
    const face = out.clone().add(tmp.set(r() - 0.5, r() - 0.3, r() - 0.5).multiplyScalar(0.5)).normalize();
    const x = new THREE.Vector3().crossVectors(dir, face).normalize(), z = new THREE.Vector3().crossVectors(x, dir).normalize();
    M.makeBasis(x, dir, z); Q.setFromRotationMatrix(M); S.setScalar(scale);
    M.compose(p, Q, S); im.setMatrixAt(k, M);
    // colour: palette pick × depth AO × height ramp; top face lighter, foot darker
    const hN = THREE.MathUtils.clamp(p.y / height, 0, 1), topness = Math.max(0, out.y);
    col.copy(base[Math.floor(r() * base.length)]);
    const ao = 1 - 0.4 * depth;                                  // inner layers darker
    const ramp = 0.7 + 0.35 * Math.pow(hN, 0.7) + 0.12 * topness;    // foot ≈ 0.7, top ≈ 1.17
    col.multiplyScalar(ao * ramp * (0.88 + r() * 0.24));
    if (isTip || (topness > 0.6 && r() < 0.28)) col.lerp(tip, isTip ? 0.65 : 0.35 + r() * 0.3);   // new growth on top
    im.setColorAt(k, col); k++;
  };
  for (let i = 0; i < N; i++) {
    const { p, nrm } = sampleSurface(r, length - 0.04, height - 0.01, width - 0.04, rc);
    const depth = Math.pow(r(), 1.6);                              // 0 = outermost, 1 = 7 cm deep
    p.addScaledVector(nrm, 0.01 - depth * 0.06);
    place(p, nrm, depth, 0.8 + r() * 0.45, false);
  }
  // 3 · loose shoots: a short chain of 3–4 sprigs rising out of the top / upper sides
  for (let i = 0; i < shoots; i++) {
    const onTop = r() < 0.7, { p, nrm } = onTop ? { p: new THREE.Vector3((r() - 0.5) * (length - 0.2), height, (r() - 0.5) * (width - 0.1)), nrm: up.clone() }
      : sampleSurface(r, length - 0.1, height, width - 0.04, rc);
    if (!onTop && p.y < height * 0.6) p.y = height * (0.6 + r() * 0.35);
    const out = nrm.clone().add(up.clone().multiplyScalar(onTop ? 0 : 0.8)).add(tmp.set(r() - 0.5, 0, r() - 0.5).multiplyScalar(0.5)).normalize();
    const len = 0.08 + r() * 0.18, steps = 3 + (r() < 0.4 ? 1 : 0);
    for (let s = 0; s < steps; s++) { const pp = p.clone().addScaledVector(out, len * (s + 0.3) / steps); place(pp, out, 0, 0.75 + r() * 0.3, s === steps - 1); }
  }
  im.count = k; im.instanceMatrix.needsUpdate = true; if (im.instanceColor) im.instanceColor.needsUpdate = true;
  im.frustumCulled = false; near.add(im);

  // 4 · far LOD: same rounded silhouette in the mean leaf colour (no cards)
  const mean = new THREE.Color(); base.forEach(c => mean.add(c)); mean.multiplyScalar(0.5 / base.length);
  const fg = roundedBox(length, height, width, rc), fp = fg.attributes.position, fn = fg.attributes.normal, vc = new Float32Array(fp.count * 3);
  for (let i = 0; i < fp.count; i++) { const hN = fp.getY(i) / height, v = 0.7 + 0.35 * Math.pow(Math.max(hN, 0), 0.7) + 0.12 * Math.max(0, fn.getY(i)); vc.set([mean.r * v, mean.g * v, mean.b * v], i * 3); }
  fg.setAttribute('color', new THREE.BufferAttribute(vc, 3));
  const farMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9 });
  const far = new THREE.Mesh(fg, farMat); far.castShadow = far.receiveShadow = true;
  const lod = new THREE.LOD(); lod.addLevel(near, 0); lod.addLevel(far, LOD_FAR); lod.name = 'hedge3';
  lod.userData.cards = im; lod.userData.farColor = mean;
  lod.userData.stats = { cards: k, tris: k * 2 + core.geometry.index.count / 3, draws: 2 };
  return lod;
}

// det-hedge-3 · strip use (盐湖大道 belts): one 6 m segment's cards, re-placed along a curve in a sliding window around the
// camera (1 InstancedMesh, 1 draw). place(segs) takes [[x, y, z, yaw]] segment origins (foot centre, local +X along the hedge).
export function hedgeStrip({ height = 0.9, width = 1.1, species = 'jinsen_nvzhen', seg = 6, maxSegs = 40 } = {}) {
  const src = makeHedge({ length: seg, height, width, species, seed: 3 }), im0 = src.userData.cards, n = im0.count;
  const loc = im0.instanceMatrix.array.slice(0, n * 16), col = im0.instanceColor.array.slice(0, n * 3);
  const im = new THREE.InstancedMesh(im0.geometry, im0.material, n * maxSegs); im.count = 0; im.frustumCulled = false;
  const C = new Float32Array(n * maxSegs * 3); for (let k = 0; k < maxSegs; k++) C.set(col, k * n * 3);
  im.instanceColor = new THREE.InstancedBufferAttribute(C, 3);
  const A = new THREE.Matrix4(), B = new THREE.Matrix4(), out = im.instanceMatrix.array;
  im.userData.place = (segs) => { let c = 0;
    for (const [x, y, z, yaw] of segs.slice(0, maxSegs)) { A.makeRotationY(yaw).setPosition(x, y, z);
      for (let i = 0; i < n; i++) { B.fromArray(loc, i * 16); B.premultiply(A); B.toArray(out, (c + i) * 16); } c += n; }
    im.count = c; im.instanceMatrix.needsUpdate = true; };
  im.userData.perSeg = n; im.userData.farColor = src.userData.farColor; im.userData.coreColor = new THREE.Color((SPECIES[species] || SPECIES.jinsen_nvzhen).core);
  return im;
}
