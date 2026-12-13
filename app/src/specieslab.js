// veg-kit-2 lookdev bench (own code). ?sp=baila|nvzhen  ?ft=0 old pv2 glb | 1 new procedural tree (near ≤60 m + baked impostor)
// ?cam=n10|n4|s30|s120|a70
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { FT_NEAR, bakeImpostor, ditherNear, ditherFar } from './modules/fartree.js';
import { speciesTree, SPECIES } from './modules/species.js';
const q = new URLSearchParams(location.search), cam = q.get('cam') || 's30', NEW = q.get('ft') === '1', sp = q.get('sp') || 'baila';
const R = new THREE.WebGLRenderer({ antialias: true }); R.setSize(innerWidth, innerHeight); R.shadowMap.enabled = true; R.toneMapping = THREE.ACESFilmicToneMapping; document.body.appendChild(R.domElement);
const S = new THREE.Scene(); S.background = new THREE.Color(0xa9c4dd); S.fog = new THREE.Fog(S.background, 300, 1500);
S.add(new THREE.HemisphereLight(0xcfe0f0, 0x4a4436, 1.6));
const sun = new THREE.DirectionalLight(0xfff3e0, 3.0); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048);
const sc = sun.shadow.camera; sc.left = sc.bottom = -120; sc.right = sc.top = 120; sc.far = 400; sun.shadow.bias = -0.0005; S.add(sun); S.add(sun.target);
const g = new THREE.Mesh(new THREE.PlaneGeometry(3000, 3000), new THREE.MeshStandardMaterial({ color: 0x8a877e, roughness: 1 })); g.rotation.x = -Math.PI / 2; g.receiveShadow = true; S.add(g);
const road = new THREE.Mesh(new THREE.PlaneGeometry(14, 3000), new THREE.MeshStandardMaterial({ color: 0x4a4a4a, roughness: 1 })); road.rotation.x = -Math.PI / 2; road.position.y = 0.01; road.receiveShadow = true; S.add(road);
const pts = []; let sd = 5; const rnd = () => ((sd = (sd * 16807) % 2147483647) / 2147483647);
for (let z = 20; z > -500; z -= 6) for (const x of [-9, 9]) pts.push([x + (rnd() - 0.5) * 0.4, z + (rnd() - 0.5), 0.92 + rnd() * 0.16, rnd()]);
const M = new THREE.Matrix4(), Qn = new THREE.Quaternion(), sv = new THREE.Vector3(), Y = new THREE.Vector3(0, 1, 0), cc = new THREE.Color(), mats = [];
pts.forEach(([x, z, s, v]) => { Qn.setFromAxisAngle(Y, v * 6.283); sv.set(s, s * (0.9 + 0.2 * v), s); M.compose(new THREE.Vector3(x, 0, z), Qn, sv); mats.push([M.toArray(), v, x, z]); });
const C = new THREE.PerspectiveCamera(50, innerWidth / innerHeight, 0.1, 3000);
const P = { s30: [[-3, 1.7, 40], [-1, 3, -60]], s120: [[0, 1.7, 130], [0, 3, 0]], a70: [[-90, 70, 60], [0, 0, -80]], n10: [[1, 1.7, 8], [9, 3.6, -1]], n4: [[5.5, 1.6, 3], [9, 3.4, -1]] }[cam];
C.position.set(...P[0]); C.lookAt(...P[1]); sun.target.position.set(C.position.x, 0, C.position.z - 60); sun.position.set(C.position.x - 60, 120, C.position.z - 10);
let nearN = 0;
async function build() {
  if (!NEW) {   // old: the pv2 glb (flag-only today) instanced as is
    const gl = await new GLTFLoader().loadAsync(`/models/veg/${SPECIES[sp].id.replace('ve.', 've_')}.glb`); gl.scene.updateMatrixWorld(true);
    gl.scene.traverse(o => { if (!o.isMesh) return; const im = new THREE.InstancedMesh(o.geometry, o.material, mats.length), L = o.matrixWorld;
      mats.forEach(([m], i) => { M.fromArray(m).multiply(L); im.setMatrixAt(i, M); }); im.castShadow = im.receiveShadow = true; S.add(im); });
    return; }
  const N = speciesTree(sp), [h, s, l] = N.colour, tint = new THREE.Color().setHSL(h, s, l);
  const I = bakeImpostor({ trunk: N.trunk, crown: N.crown, crownMap: N.crownMat.map, barkColor: N.trunkMat.color, tint, box: N.box, crownCentre: N.crownCentre }, R);
  const fm = ditherFar(I.mat.clone(), 'lf' + sp); fm.map = I.tex; const far = new THREE.InstancedMesh(I.geo, fm, mats.length);
  const near = mats.filter(([, , x, z]) => Math.hypot(x - C.position.x, z - C.position.z) < FT_NEAR + 8); nearN = near.length;
  const cm = ditherNear(N.crownMat, 'lc' + sp); cm.color.copy(tint); const tm = ditherNear(N.trunkMat, 'lt' + sp);
  const it = new THREE.InstancedMesh(N.trunk, tm, Math.max(1, near.length)), ic = new THREE.InstancedMesh(N.crown, cm, Math.max(1, near.length));
  mats.forEach(([m, v], i) => { far.instanceMatrix.array.set(m, i * 16); far.setColorAt(i, cc.setRGB(0.92 + 0.16 * v, 0.95 + 0.1 * (1 - v), 0.9 + 0.1 * v)); });
  near.forEach(([m, v], i) => { it.instanceMatrix.array.set(m, i * 16); ic.instanceMatrix.array.set(m, i * 16); ic.setColorAt(i, cc.setRGB(0.92 + 0.16 * v, 0.95 + 0.1 * (1 - v), 0.9 + 0.1 * v)); });
  it.count = ic.count = near.length; for (const o of [far, it, ic]) { o.castShadow = o.receiveShadow = true; S.add(o); }
  window.__atlas = I.bytes;
}
build().then(() => { let f = 0; const tick = () => { R.render(S, C); f++; if (f === 3) { const i = R.info.render;
  window.__stats = { draws: i.calls, tris: i.triangles, trees: mats.length, near: nearN, atlas: window.__atlas || 0, err: R.getContext().getError() }; window.__done = true; } else requestAnimationFrame(tick); };
  requestAnimationFrame(tick); });
