// veg-kit-3 · clipped topiary balls 造型球 (own code, MIT like the repo; 0 B of files — reuses hedge3's runtime leaf atlas).
// Same build as hedge3 on a sphere: dark woody core + 2–3 layer sprig shell + a few loose shoots (between trims) + far LOD
// (low-poly ellipsoid in the mean leaf colour). 运城 2024 中心城区补栽采购: 红叶石楠球 净球 冠幅 1.0 / 1.2 m, 大叶黄杨毛球 冠幅 0.8 m;
// common spec text: 高≈冠幅, 球形饱满, 不脱脚, 落地起蓬 (foliage down to the ground, slightly flattened foot).
import * as THREE from 'three';
import { SPECIES, leafAtlas } from './hedge3.js';
import { TOPI_V2 } from './vegflags.js';
// v2 (veg-integrate park lookdev): balls read too dark next to the park crowns → brighter summer-green leaf palettes for the balls only
// (hedge3 hedges keep SPECIES), a lighter shell AO ramp, a lighter woody core and a far ellipsoid re-matched to the brighter shell. ?v2topi=1 = v1.
const LEAF_V2 = {
  hongye_shinan: { leaf: [0x557a30, 0x648a38, 0x4a6c2a], core: 0x24331a },   // 红叶石楠 summer: mid glossy green (red only on the new tips)
  daye_huangyang: { leaf: [0x46742f, 0x548437, 0x3e6829], core: 0x1f3016 },  // 大叶黄杨: clipped box-leaf green
  jinye_nvzhen: { leaf: [0xbcae3c, 0xcec048, 0xa29530], core: 0x34341a },    // 金叶女贞: same gold, a touch lighter
};
const AO = TOPI_V2 ? { depth: 0.28, base: 0.8, h: 0.3, far: 0.27, sat: 0.25 } : { depth: 0.4, base: 0.66, h: 0.4, far: 0.21, sat: 0.12 };

function rng(seed) { let s = seed >>> 0 || 1; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }
export const BALL_FAR = 35;   // m
export const BALLS = {
  hongye_shinan: { d: 1.2, h: 1.1, species: 'hongye_shinan', shoots: 6 },     // 红叶石楠球 净球 1.2 m
  jinye_nvzhen: { d: 1.2, h: 1.1, species: 'jinye_nvzhen', shoots: 5 },       // 金叶女贞球
  daye_huangyang: { d: 0.8, h: 0.75, species: 'daye_huangyang', shoots: 14 }, // 大叶黄杨毛球 0.8 m (毛球: looser, more shoots)
};
// point on the ball surface: ellipsoid (rx = d/2, ry = h/2) centred at y = h/2, foot flattened below 12 % of h
function surf(r, rx, ry) { const u = r() * 2 - 1, th = r() * 6.283, s = Math.sqrt(1 - u * u);
  const n = new THREE.Vector3(s * Math.cos(th), u, s * Math.sin(th)), p = new THREE.Vector3(n.x * rx, ry + n.y * ry, n.z * rx);
  if (p.y < ry * 0.24) { p.y = ry * 0.24 * (0.6 + 0.4 * r()); n.y = Math.max(n.y, -0.35); n.normalize(); }
  return { p, n: new THREE.Vector3(n.x / rx, n.y / ry, n.z / rx).normalize() }; }

export function makeBall(kind = 'hongye_shinan', seed = 1, density = 1) {
  const B = BALLS[kind] || BALLS.hongye_shinan, sp = TOPI_V2 && LEAF_V2[B.species] ? { ...SPECIES[B.species], ...LEAF_V2[B.species] } : SPECIES[B.species], r = rng(seed * 7919 + 3), rx = B.d / 2, ry = B.h / 2;
  const { map, nmap } = leafAtlas(); const near = new THREE.Group(); near.name = 'ball-near';
  const core = new THREE.Mesh(new THREE.SphereGeometry(1, 10, 7), new THREE.MeshStandardMaterial({ color: sp.core, roughness: 1 }));
  core.scale.set(rx - 0.06, ry - 0.05, rx - 0.06); core.position.y = ry; core.castShadow = core.receiveShadow = true; near.add(core);
  const area = 4 * Math.PI * Math.pow((rx * rx * 2 + ry * ry) / 3, 1), card = sp.len / 0.15 * 0.62;
  const N = Math.round(area * 260 * density), shoots = Math.round(B.shoots * density);
  const q = new THREE.PlaneGeometry(card, card); q.translate(0, card * 0.1, 0);
  const leafMat = new THREE.MeshStandardMaterial({ map, normalMap: nmap, normalScale: new THREE.Vector2(0.6, 0.6), alphaTest: 0.45, side: THREE.DoubleSide, roughness: 0.62 });
  leafMat.onBeforeCompile = (s) => { s.fragmentShader = s.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\n  if (!gl_FrontFacing) diffuseColor.rgb *= vec3(0.78, 0.86, 0.6);'); };
  const im = new THREE.InstancedMesh(q, leafMat, N + shoots * 4); im.castShadow = im.receiveShadow = true; im.userData.noAO = true;
  const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), S = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0), tmp = new THREE.Vector3();
  const base = sp.leaf.map(c => new THREE.Color(c)), tip = new THREE.Color(sp.tip), col = new THREE.Color(); let k = 0;
  const place = (p, out, depth, scale, isTip) => {
    const t1 = new THREE.Vector3().crossVectors(out, Math.abs(out.y) > 0.9 ? new THREE.Vector3(1, 0, 0) : up).normalize(), t2 = new THREE.Vector3().crossVectors(out, t1);
    const a = r() * 6.283, dir = t1.multiplyScalar(Math.cos(a)).add(t2.multiplyScalar(Math.sin(a))).addScaledVector(out, isTip ? 1.4 : 0.05 + r() * 0.15).normalize();
    const face = out.clone().add(tmp.set(r() - 0.5, r() - 0.3, r() - 0.5).multiplyScalar(0.5)).normalize();
    const x = new THREE.Vector3().crossVectors(dir, face).normalize(), z = new THREE.Vector3().crossVectors(x, dir).normalize();
    M.makeBasis(x, dir, z); Q.setFromRotationMatrix(M); S.setScalar(scale); M.compose(p, Q, S); im.setMatrixAt(k, M);
    const hN = THREE.MathUtils.clamp(p.y / B.h, 0, 1), topness = Math.max(0, out.y);
    col.copy(base[Math.floor(r() * base.length)]).multiplyScalar((1 - AO.depth * depth) * (AO.base + AO.h * Math.pow(hN, 0.8) + 0.1 * topness) * (0.88 + r() * 0.24));
    if (isTip || (topness > 0.5 && r() < 0.3)) col.lerp(tip, isTip ? 0.65 : 0.35 + r() * 0.3);
    im.setColorAt(k, col); k++; };
  for (let i = 0; i < N; i++) { const { p, n } = surf(r, rx - 0.02, ry - 0.01), depth = Math.pow(r(), 1.6); p.addScaledVector(n, 0.01 - depth * 0.06); place(p, n, depth, 0.8 + r() * 0.45, false); }
  for (let i = 0; i < shoots; i++) { let { p, n } = surf(r, rx, ry); if (p.y < B.h * 0.55) { p.y = B.h * (0.6 + r() * 0.35); }
    const out = n.clone().addScaledVector(up, 0.6).add(tmp.set(r() - 0.5, 0, r() - 0.5).multiplyScalar(0.4)).normalize(), len = 0.08 + r() * 0.18, st = 3 + (r() < 0.4 ? 1 : 0);
    for (let s = 0; s < st; s++) place(p.clone().addScaledVector(out, len * (s + 0.3) / st), out, 0, 0.75 + r() * 0.3, s === st - 1); }
  im.count = k; im.frustumCulled = false; near.add(im);
  const mean = new THREE.Color(); base.forEach(c => mean.add(c)); mean.multiplyScalar(AO.far / base.length); mean.offsetHSL(0, AO.sat, 0);   // cards are ~0.6 luminance × shell AO → far shell ≈ 0.3 × palette mean (lab farall=1 match)
  const fg = new THREE.SphereGeometry(1, 14, 9);   // smooth (icosa non-indexed read faceted)
  fg.scale(rx, ry, rx); fg.translate(0, ry, 0);   // veg-integrate fix: these two calls had slipped into the comment above → far LOD was a unit sphere at the foot
  const fp = fg.attributes.position, vc = new Float32Array(fp.count * 3);
  for (let i = 0; i < fp.count; i++) { const y = fp.getY(i), v = (AO.base + AO.h * Math.pow(Math.max(y / B.h, 0), 0.8)) * (0.85 + 0.3 * Math.abs(Math.sin(fp.getX(i) * 23 + y * 17) * Math.cos(fp.getZ(i) * 19))); vc.set([mean.r * v, mean.g * v, mean.b * v], i * 3); }
  fg.setAttribute('color', new THREE.BufferAttribute(vc, 3)); fg.computeVertexNormals();
  const far = new THREE.Mesh(fg, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9 })); far.castShadow = far.receiveShadow = true;
  const lod = new THREE.LOD(); lod.addLevel(near, 0); lod.addLevel(far, BALL_FAR); lod.name = 'ball-' + kind;
  lod.userData.stats = { cards: k, tris: k * 2 + core.geometry.index.count / 3, farTris: fg.index.count / 3 }; return lod;
}
