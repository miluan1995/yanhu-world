// veg-trees6 lookdev bench (own code, MIT like the repo): 雪松 / 垂柳 / 银杏, procedural near tree (≤ FT_NEAR) + baked impostor (dither 54–66 m).
// ?sp=xuesong|chuiliu|yinxing  ?age=young|mature  ?season=summer|autumn (雪松 evergreen: ignored)  ?t=noon|dusk
// ?cam=n10 (near 10 m) | s30 (down the row, 30 m) | d45 (side, 45 m, near trees) | s120 (side, 120 m) | a70 (70 m up) | bk (side-back light at dusk)
// ?wind=1 animates the willow strand pendulum; ?gain=a,b overrides the impostor tone gain; ?ftnear= (fartree) forces all-near / all-far.
// Scenes (RESEARCH.md §4 【估】): 雪松 plaza / compound forecourt, two rows ±7 m at 8 m; 垂柳 one waterside row at 7 m (water to the east);
// 银杏 street rows ±6.5 m at 6 m, carriageway 10 m (西高速口 / 人民北路 style).
import * as THREE from 'three';
import { FT_NEAR, bakeImpostor, ditherNear, ditherFar } from './modules/fartree.js';
import { trees6Tree, trees6Far, TREES6_FAR_GAIN, TREES6_FAR, TREES6_WIND, TREES6 } from './modules/trees6.js';
const q = new URLSearchParams(location.search), sp = TREES6[q.get('sp')] ? q.get('sp') : 'yinxing', cam = q.get('cam') || 'n10';
const age = q.get('age') === 'young' ? 'young' : 'mature', season = q.get('season') === 'autumn' ? 'autumn' : 'summer', tod = q.get('t') === 'dusk' ? 'dusk' : 'noon';
window.addEventListener('error', (e) => { window.__err = (window.__err || '') + e.message + ' | '; });
const R = new THREE.WebGLRenderer({ antialias: true }); R.setSize(innerWidth, innerHeight); R.shadowMap.enabled = true; R.toneMapping = THREE.ACESFilmicToneMapping; document.body.appendChild(R.domElement);
const S = new THREE.Scene(); S.background = new THREE.Color(tod === 'dusk' ? 0xd7b897 : 0xa9c4dd); S.fog = new THREE.Fog(S.background, 300, 1500);
S.add(new THREE.HemisphereLight(tod === 'dusk' ? 0xe6cfb8 : 0xcfe0f0, 0x6a6352, tod === 'dusk' ? 1.3 : 1.6));   // same lab light as veg-fatong v2
const sun = new THREE.DirectionalLight(tod === 'dusk' ? 0xffb27a : 0xfff3e0, tod === 'dusk' ? 2.2 : 3.0); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048);
const near0 = /^(n10|bk)$/.test(cam), sc = sun.shadow.camera; sc.left = sc.bottom = near0 ? -40 : -120; sc.right = sc.top = near0 ? 40 : 120; sc.far = 400; sun.shadow.bias = -0.0005; sun.shadow.normalBias = 0.02; S.add(sun, sun.target);
const plane = (w, d, col, x, y, rough = 1) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), new THREE.MeshStandardMaterial({ color: col, roughness: rough })); m.rotation.x = -Math.PI / 2; m.position.set(x, y, -1000 + 1500 / 2 - 250); m.receiveShadow = true; S.add(m); return m; };
const L = { xuesong: { rows: [-7, 7], gap: 8, H: { young: 5.5, mature: 15 } }, chuiliu: { rows: [5], gap: 7, H: { young: 5.5, mature: 11 } }, yinxing: { rows: [-6.5, 6.5], gap: 6, H: { young: 6.5, mature: 13 } } }[sp];
if (sp === 'xuesong') { plane(3000, 3000, 0x8f8b80, 0, 0); plane(9, 3000, 0xa9a397, 0, 0.01); }                          // plaza paving + lighter axis
else if (sp === 'chuiliu') { plane(3000, 3000, 0x7f7f6a, 0, 0); plane(3.5, 3000, 0x9a948a, 1.5, 0.01); plane(60, 3000, 0x5d6f73, 37, 0.02, 0.25); }   // bank, path, water
else { plane(3000, 3000, 0x8a877e, 0, 0); plane(10, 3000, 0x4a4a4a, 0, 0.01); }                                          // street
const pts = []; let sd = 5; const rnd = () => ((sd = (sd * 16807) % 2147483647) / 2147483647), Z0 = 2, GAP = L.gap;
for (let k = 0; Z0 + GAP * 3 - GAP * k > -500; k++) for (const x of L.rows) pts.push([x + (rnd() - 0.5) * 0.3, Z0 + GAP * 3 - GAP * k + (rnd() - 0.5) * 0.4, 0.94 + rnd() * 0.12, rnd()]);
const M = new THREE.Matrix4(), Qn = new THREE.Quaternion(), sv = new THREE.Vector3(), Y = new THREE.Vector3(0, 1, 0), cc = new THREE.Color(), mats = [];
pts.forEach(([x, z, s, v]) => { Qn.setFromAxisAngle(Y, v * 6.283); sv.set(s, s, s); M.compose(new THREE.Vector3(x, 0, z), Qn, sv); mats.push([M.toArray(), v, x, z]); });
const C = new THREE.PerspectiveCamera(50, innerWidth / innerHeight, 0.1, 3000), H = L.H[age], X = L.rows[L.rows.length - 1], XW = L.rows[0];
const P = { n10: sp === 'xuesong' ? [[0, 1.7, Z0 + (age === 'mature' ? 13 : 8)], [X, H * 0.45, Z0]] : [[X - 10 - (age === 'mature' ? 3 : 0), 1.7, Z0 + 2.5], [X, H * 0.45, Z0]], s30: [[(L.rows.length > 1 ? -1.5 : -4), 1.7, Z0 + GAP * 3 + 30], [(L.rows.length > 1 ? 0.5 : 1), H * 0.35, -60]],
  s120: [[-120, 6, Z0 - 50], [X, H * 0.45, Z0 - 50]], d45: [[XW - 45, 3, Z0 - 4], [XW, H * 0.48, Z0 - 4]], a70: [[-40, 70, 40], [0, 0, -25]],
  bk: L.rows.length > 1 ? [[X + 14, 1.7, Z0 + 4], [XW, H * 0.5, Z0 + 2]] : [[X + 16, 1.7, Z0 + 4], [X, H * 0.5, Z0 + 2]] }[cam] || [[X - 10, 1.7, Z0 + 2.5], [X, H * 0.45, Z0]];
C.position.set(...P[0]); C.lookAt(...P[1]); sun.target.position.set(C.position.x, 0, C.position.z - (near0 ? 10 : 60));
if (tod === 'dusk') sun.position.set(sun.target.position.x - 110, 28, sun.target.position.z - 40);   // low western sun
else sun.position.set(C.position.x - 60, 120, C.position.z - 10);
let nearN = 0, poolDraws = 0;
async function build() {
  const N = trees6Tree(sp, age, season), t0 = performance.now();
  const I = bakeImpostor({ trunk: N.trunk, crown: N.crown, crownMap: N.crownMat.map, crownBakeMat: N.crownBakeMat, barkBakeMat: N.barkBakeMat(), barkColor: N.barkAvg, tint: new THREE.Color(1, 1, 1), box: N.box, crownCentre: N.crownCentre, coverageMips: (TREES6_FAR[sp] || {}).coverageMips }, R);
  window.__bakeMs = Math.round(performance.now() - t0); window.__imp = I;
  const fm0 = I.mat.clone(); trees6Far(fm0, I.geo, q.get('gain') ? q.get('gain').split(',').map(Number) : TREES6_FAR_GAIN[sp], TREES6_FAR[sp] || {});
  const fm = ditherFar(fm0, 't6f' + sp + age + season); fm.map = I.tex; const far = new THREE.InstancedMesh(I.geo, fm, mats.length);
  const near = mats.filter(([, , x, z]) => Math.hypot(x - C.position.x, z - C.position.z) < FT_NEAR + 8); nearN = near.length;
  const cm = ditherNear(N.crownMat, 't6c' + sp + age + season), tm = ditherNear(N.trunkMat, 't6t' + sp + age);
  const it = new THREE.InstancedMesh(N.trunk, tm, Math.max(1, near.length)), ic = new THREE.InstancedMesh(N.crown, cm, Math.max(1, near.length));
  const vc = (v) => cc.setRGB(0.94 + 0.12 * v, 0.97 + 0.06 * (1 - v), 0.93 + 0.08 * v);
  mats.forEach(([m, v], i) => { far.instanceMatrix.array.set(m, i * 16); far.setColorAt(i, vc(v)); });
  near.forEach(([m, v], i) => { it.instanceMatrix.array.set(m, i * 16); ic.instanceMatrix.array.set(m, i * 16); ic.setColorAt(i, vc(v)); });
  it.count = ic.count = near.length; for (const o of [far, it, ic]) { o.castShadow = o.receiveShadow = true; o.frustumCulled = false; S.add(o); }
  if ((TREES6_FAR[sp] || {}).noRecv) far.receiveShadow = false;   // 垂柳: a crossed card's shadow drew a dark V across the face-on card
  poolDraws = [far, it, ic].filter(o => o.count > 0).length;
  window.__atlas = I.bytes; window.__tree = { tris: N.tris, cards: N.cards, box: N.box.getSize(new THREE.Vector3()).toArray().map(v => +v.toFixed(2)) };
}
const WIND = q.get('wind') === '1';
build().catch(e => { window.__err = (window.__err || '') + 'build ' + e.message; }).then(() => { let f = 0; const tick = (ms) => { if (WIND) TREES6_WIND.uTime.value = ms / 1000; R.render(S, C); f++;
  if (f === 3) { const i = R.info.render; window.__stats = { draws: i.calls, tris: i.triangles, pool: poolDraws, trees: mats.length, near: nearN, atlas: window.__atlas || 0, bakeMs: window.__bakeMs, tree: window.__tree, err: R.getContext().getError(), jsErr: window.__err || null }; window.__done = true; }
  if (f < 3 || WIND) requestAnimationFrame(tick); };
  requestAnimationFrame(tick); });
