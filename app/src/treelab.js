// det-fartree-1 lookdev bench (own code). ?ft=0 old lollipop | 1 ftree2 (near 国槐 ≤60 m + baked impostor)  ?cam=s30|s120|a70|top  ?t=noon
import * as THREE from 'three';
import { nearPool, farMaterial, impostor, farColour, FT_NEAR, cityD2 } from './modules/fartree.js';
const q = new URLSearchParams(location.search), cam = q.get('cam') || 's30', FT = q.get('ft') === '1';
const R = new THREE.WebGLRenderer({ antialias: true }); R.setSize(innerWidth, innerHeight); R.shadowMap.enabled = true; R.toneMapping = THREE.ACESFilmicToneMapping; document.body.appendChild(R.domElement);
const S = new THREE.Scene(); S.background = new THREE.Color(0xa9c4dd); S.fog = new THREE.Fog(S.background, 300, 1500);
S.add(new THREE.HemisphereLight(0xcfe0f0, 0x4a4436, 1.6));
const sun = new THREE.DirectionalLight(0xfff3e0, 3.0); sun.position.set(-60, 120, 50); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048);
const sc = sun.shadow.camera; sc.left = sc.bottom = -120; sc.right = sc.top = 120; sc.far = 400; sun.shadow.bias = -0.0005; S.add(sun); S.add(sun.target);
const g = new THREE.Mesh(new THREE.PlaneGeometry(3000, 3000), new THREE.MeshStandardMaterial({ color: 0x8a877e, roughness: 1 })); g.rotation.x = -Math.PI / 2; g.receiveShadow = true; S.add(g);
const road = new THREE.Mesh(new THREE.PlaneGeometry(14, 3000), new THREE.MeshStandardMaterial({ color: 0x4a4a4a, roughness: 1 })); road.rotation.x = -Math.PI / 2; road.position.y = 0.01; road.receiveShadow = true; S.add(road);
// trees: both kerbs (x = ±9), every 7 m from z = +20 to −700, plus a block grid of yard trees for the aerial view
const pts = []; let sd = 5; const rnd = () => ((sd = (sd * 16807) % 2147483647) / 2147483647);
for (let z = 20; z > -700; z -= 7) for (const x of [-9, 9]) pts.push([x + (rnd() - 0.5), z + (rnd() - 0.5) * 2, 0.9 + rnd() * 0.2, rnd()]);
for (let bx = -200; bx <= 200; bx += 40) for (let bz = 0; bz > -400; bz -= 40) if (Math.abs(bx) > 20) for (let k = 0; k < 6; k++) pts.push([bx + rnd() * 30, bz - rnd() * 30, 0.85 + rnd() * 0.3, rnd()]);
const M = new THREE.Matrix4(), Qn = new THREE.Quaternion(), sv = new THREE.Vector3(), Y = new THREE.Vector3(0, 1, 0), cc = new THREE.Color(), mats = [];
pts.forEach(([x, z, s, v]) => { Qn.setFromAxisAngle(Y, v * 6.283); sv.set(s, s * (0.85 + 0.3 * v), s); M.compose(new THREE.Vector3(x, 0, z), Qn, sv); mats.push([M.toArray(), v, x, z]); });
let near = null;
if (!FT) {   // city.js old tree, copied 1:1
  const t = new THREE.CylinderGeometry(0.13, 0.2, 2.6, 5); t.translate(0, 1.3, 0); const c = new THREE.IcosahedronGeometry(1, 0); c.scale(2.3, 2.0, 2.3); c.translate(0, 3.9, 0);
  const col = (g, r, gg, b) => { const n = g.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) { a[i * 3] = r; a[i * 3 + 1] = gg; a[i * 3 + 2] = b; } g.setAttribute('color', new THREE.BufferAttribute(a, 3)); };
  const t2 = t.toNonIndexed(), c2 = c.toNonIndexed(); t2.deleteAttribute('uv'); c2.deleteAttribute('uv'); col(t2, 0.16, 0.12, 0.08); col(c2, 0.09, 0.15, 0.05); for (const gg of [t2, c2]) gg.computeVertexNormals();
  const tm = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, flatShading: true });
  const ims = [t2, c2].map(gg => new THREE.InstancedMesh(gg, tm, mats.length));
  mats.forEach(([m, v], i) => { ims.forEach(im => im.instanceMatrix.array.set(m, i * 16)); ims[1].setColorAt(i, cc.setRGB(0.85 + 0.3 * v, 0.9 + 0.2 * (1 - v), 0.8 + 0.2 * v)); });
  ims.forEach(im => { im.castShadow = im.receiveShadow = true; S.add(im); });
} else {
  const fm = farMaterial(R), I = impostor(R), im = new THREE.InstancedMesh(I.geo, fm, mats.length);
  mats.forEach(([m, v], i) => { im.instanceMatrix.array.set(m, i * 16); im.setColorAt(i, farColour(cc, v)); });
  im.castShadow = im.receiveShadow = true; S.add(im);
  near = nearPool(800); S.add(near);
}
const C = new THREE.PerspectiveCamera(50, innerWidth / innerHeight, 0.1, 3000);
const P = { s30: [[-3, 1.7, 40], [-1, 3, -60]], s120: [[0, 1.7, 130], [0, 3, 0]], a70: [[-90, 70, 60], [0, 0, -80]], top: [[0, 70, -60], [0, 0, -61]], tr: [[-2, 1.7, -40], [6, 4, -70]], n10: [[1, 1.7, 8], [9, 3.6, -1]], n4: [[5.5, 1.6, 3], [9, 3.4, -1]] }[cam];
C.position.set(...P[0]); C.lookAt(...P[1]); sun.target.position.set(C.position.x, 0, C.position.z - 60); sun.position.set(C.position.x - 60, 120, C.position.z - 10);
if (near) near.userData.set(mats.filter(([, , x, z]) => cityD2(x - C.position.x, -C.position.y, z - C.position.z) < (FT_NEAR + 8) ** 2).map(([m, v]) => [m, v]));
let f = 0; const tick = () => { R.render(S, C); f++; if (f === 3) { const i = R.info.render; window.__stats = { draws: i.calls, tris: i.triangles, trees: mats.length, near: near ? near.children[0].count : 0, err: R.getContext().getError() }; window.__done = true; } else requestAnimationFrame(tick); };
requestAnimationFrame(tick);
