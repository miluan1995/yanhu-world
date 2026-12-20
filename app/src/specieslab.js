// veg-kit-2 lookdev bench (own code). ?sp=baila|nvzhen|fatong  ?ft=0 old pv2 glb | 1 new procedural tree (near ≤60 m + baked impostor)
// ?cam=n10|n4|s30|s120|a70 (fatong: s120 = side view of the avenue from 120 m, a70 = 70 m up, near pool + impostors; row = 5 trees a side seen down the street, rowx = the same row from the side)
// fatong (veg-fatong): ?age=young|mature  ?t=noon|dusk  ?gap=6 (m between trees)  ?n=… trees a side; street: carriageway 10 m,
// trees 6.5 m off the centre line (河东街-like 【估】). fatong is always the new procedural tree (ft ignored).
// fatong v2: ?cam=bk = from the east kerb toward the west row (with t=dusk the low western sun is side-behind the crowns → back-light);
// ?gain= overrides the impostor tone gain (FATONG_FAR_GAIN) for near/far matching; ?ftnear= (fartree) forces all-near / all-far.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { FT_NEAR, bakeImpostor, ditherNear, ditherFar } from './modules/fartree.js';
import { speciesTree, SPECIES } from './modules/species.js';
import { fatongFar } from './modules/fatong.js';
const q = new URLSearchParams(location.search), cam = q.get('cam') || 's30', sp = q.get('sp') || 'baila', FAT = sp === 'fatong', NEW = FAT || q.get('ft') === '1';
const age = q.get('age') === 'young' ? 'young' : 'mature', tod = q.get('t') === 'dusk' ? 'dusk' : 'noon';
window.addEventListener('error', (e) => { window.__err = (window.__err || '') + e.message + ' | '; });
const R = new THREE.WebGLRenderer({ antialias: true }); R.setSize(innerWidth, innerHeight); R.shadowMap.enabled = true; R.toneMapping = THREE.ACESFilmicToneMapping; document.body.appendChild(R.domElement);
const S = new THREE.Scene(); S.background = new THREE.Color(FAT && tod === 'dusk' ? 0xd7b897 : 0xa9c4dd); S.fog = new THREE.Fog(S.background, 300, 1500);
// fatong v2: ground bounce from pale paving (0x6a6352) and a warm dusk sky at 1.3 (was 0x4a4436 ground, dusk 0.9 → near black-green crowns)
const hemi = FAT ? new THREE.HemisphereLight(tod === 'dusk' ? 0xe6cfb8 : 0xcfe0f0, 0x6a6352, tod === 'dusk' ? 1.3 : 1.6) : new THREE.HemisphereLight(0xcfe0f0, 0x4a4436, 1.6); S.add(hemi);
const sun = new THREE.DirectionalLight(FAT && tod === 'dusk' ? 0xffb27a : 0xfff3e0, FAT && tod === 'dusk' ? 2.2 : 3.0); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048);
const near0 = FAT && /^(n10|row|rowx|bk)$/.test(cam), sc = sun.shadow.camera; sc.left = sc.bottom = near0 ? -40 : -120; sc.right = sc.top = near0 ? 40 : 120; sc.far = 400; sun.shadow.bias = -0.0005; sun.shadow.normalBias = 0.02; S.add(sun); S.add(sun.target);
const g = new THREE.Mesh(new THREE.PlaneGeometry(3000, 3000), new THREE.MeshStandardMaterial({ color: 0x8a877e, roughness: 1 })); g.rotation.x = -Math.PI / 2; g.receiveShadow = true; S.add(g);
const road = new THREE.Mesh(new THREE.PlaneGeometry(FAT ? 10 : 14, 3000), new THREE.MeshStandardMaterial({ color: 0x4a4a4a, roughness: 1 })); road.rotation.x = -Math.PI / 2; road.position.y = 0.01; road.receiveShadow = true; S.add(road);
const pts = []; let sd = 5; const rnd = () => ((sd = (sd * 16807) % 2147483647) / 2147483647);
const X = FAT ? 6.5 : 9, GAP = +(q.get('gap') || 6), Z0 = 2, NMAX = +(q.get('n') || (FAT && /^row/.test(cam) ? 5 : 999));
if (FAT) { for (let k = 0; k < NMAX && Z0 + GAP * 3 - GAP * k > -500; k++) for (const x of [-X, X]) pts.push([x + (rnd() - 0.5) * 0.3, Z0 + GAP * (NMAX < 50 ? 0 : 3) - GAP * k + (rnd() - 0.5) * 0.4, 0.94 + rnd() * 0.12, rnd()]); }
else for (let z = 20; z > -500; z -= 6) for (const x of [-9, 9]) pts.push([x + (rnd() - 0.5) * 0.4, z + (rnd() - 0.5), 0.92 + rnd() * 0.16, rnd()]);
const M = new THREE.Matrix4(), Qn = new THREE.Quaternion(), sv = new THREE.Vector3(), Y = new THREE.Vector3(0, 1, 0), cc = new THREE.Color(), mats = [];
pts.forEach(([x, z, s, v]) => { Qn.setFromAxisAngle(Y, v * 6.283); sv.set(s, FAT ? s : s * (0.9 + 0.2 * v), s); M.compose(new THREE.Vector3(x, 0, z), Qn, sv); mats.push([M.toArray(), v, x, z]); });
const C = new THREE.PerspectiveCamera(50, innerWidth / innerHeight, 0.1, 3000);
const H = FAT ? (age === 'young' ? 6.5 : 15) : 6;
const P = FAT ? { n10: [[X - 10, 1.7, Z0 + 2.5], [X, H * (age === 'young' ? 0.42 : 0.47), Z0]], s30: [[-1.5, 1.7, Z0 + GAP * 3 + 30], [0.5, H * 0.35, -60]],
  s120: [[-120, 6, Z0 - 50], [X, H * 0.45, Z0 - 50]], a70: [[-40, 70, 40], [0, 0, -25]],
  row: [[-1.2, 1.7, Z0 + 12], [0.8, H * 0.38, Z0 - 4 * GAP]], bk: [[X + 14, 1.7, Z0 + 4], [-X, H * 0.5, Z0 + 2]], rowx: [[-X - 22, 4, Z0 + 16], [X, H * 0.4, Z0 - 2 * GAP]] }[cam]
  : { s30: [[-3, 1.7, 40], [-1, 3, -60]], s120: [[0, 1.7, 130], [0, 3, 0]], a70: [[-90, 70, 60], [0, 0, -80]], n10: [[1, 1.7, 8], [9, 3.6, -1]], n4: [[5.5, 1.6, 3], [9, 3.4, -1]] }[cam];
C.position.set(...P[0]); C.lookAt(...P[1]); sun.target.position.set(C.position.x, 0, C.position.z - (near0 ? 10 : 60));
if (FAT && tod === 'dusk') sun.position.set(sun.target.position.x - 110, 28, sun.target.position.z - 40);   // low western sun, back-lights the crowns in s30/row
else sun.position.set(C.position.x - 60, 120, C.position.z - 10);
let nearN = 0, poolDraws = 0;
async function build() {
  if (!NEW) {   // old: the pv2 glb (flag-only today) instanced as is
    const gltfLoader = new GLTFLoader();
    gltfLoader.setMeshoptDecoder(MeshoptDecoder);
    const gl = await gltfLoader.loadAsync(`/models/veg/${SPECIES[sp].id.replace('ve.', 've_')}.glb`); gl.scene.updateMatrixWorld(true);
    gl.scene.traverse(o => { if (!o.isMesh) return; const im = new THREE.InstancedMesh(o.geometry, o.material, mats.length), L = o.matrixWorld;
      mats.forEach(([m], i) => { M.fromArray(m).multiply(L); im.setMatrixAt(i, M); }); im.castShadow = im.receiveShadow = true; S.add(im); });
    return; }
  const N = FAT ? speciesTree('fatong', null, { age }) : speciesTree(sp), [h, s, l] = N.colour, tint = FAT ? new THREE.Color(1, 1, 1) : new THREE.Color().setHSL(h, s, l);
  const t0 = performance.now();
  const I = bakeImpostor({ trunk: N.trunk, crown: N.crown, crownMap: N.crownMat.map, crownBakeMat: N.crownBakeMat, barkColor: N.barkAvg || N.trunkMat.color, tint, box: N.box, crownCentre: N.crownCentre }, R);
  window.__bakeMs = Math.round(performance.now() - t0);
  const fm0 = I.mat.clone(); if (FAT) fatongFar(fm0, I.geo, q.get('gain') ? q.get('gain').split(',').map(Number) : undefined); const fm = ditherFar(fm0, 'lf' + sp + age); fm.map = I.tex; const far = new THREE.InstancedMesh(I.geo, fm, mats.length);
  const near = mats.filter(([, , x, z]) => Math.hypot(x - C.position.x, z - C.position.z) < FT_NEAR + 8); nearN = near.length;
  const cm = ditherNear(N.crownMat, 'lc' + sp + age); if (!FAT) cm.color.copy(tint); const tm = ditherNear(N.trunkMat, 'lt' + sp + age);
  const it = new THREE.InstancedMesh(N.trunk, tm, Math.max(1, near.length)), ic = new THREE.InstancedMesh(N.crown, cm, Math.max(1, near.length));
  const vc = (v) => FAT ? cc.setRGB(0.94 + 0.12 * v, 0.97 + 0.06 * (1 - v), 0.92 + 0.1 * v) : cc.setRGB(0.92 + 0.16 * v, 0.95 + 0.1 * (1 - v), 0.9 + 0.1 * v);
  mats.forEach(([m, v], i) => { far.instanceMatrix.array.set(m, i * 16); far.setColorAt(i, vc(v)); });
  near.forEach(([m, v], i) => { it.instanceMatrix.array.set(m, i * 16); ic.instanceMatrix.array.set(m, i * 16); ic.setColorAt(i, vc(v)); });
  it.count = ic.count = near.length; for (const o of [far, it, ic]) { o.castShadow = o.receiveShadow = true; S.add(o); }
  poolDraws = [far, it, ic].filter(o => o.count > 0).length;
  window.__atlas = I.bytes; window.__tree = { tris: N.tris, cards: N.cards, box: N.box.getSize(new THREE.Vector3()).toArray().map(v => +v.toFixed(2)) };
}
build().catch(e => { window.__err = (window.__err || '') + 'build ' + e.message; }).then(() => { let f = 0; const tick = () => { R.render(S, C); f++; if (f === 3) { const i = R.info.render;
  window.__stats = { draws: i.calls, tris: i.triangles, pool: poolDraws, trees: mats.length, near: nearN, atlas: window.__atlas || 0, bakeMs: window.__bakeMs, tree: window.__tree, err: R.getContext().getError(), jsErr: window.__err || null }; window.__done = true; } else requestAnimationFrame(tick); };
  requestAnimationFrame(tick); });
