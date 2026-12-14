// veg-kit-4 lawn mid ring + 麦冬 lookdev bench (own code). ?cam=1m|5m|15m|30m|pit|md1m|bed  ?t=noon|dusk  ?gr5=1 (mid ring + 麦冬; off = main's lawn)
// Lawn = a 'grass' ground material (grass.js grassField near blades exactly as in saltlake, veg-grade applied) — plain colour, no
// photo texture; a 4 m paved walk with 1.5 m concrete 树池 every 6 m (bare soil off, 麦冬 on) and a raised planter bed with a 麦冬 edge band.
import * as THREE from 'three';
import { grassField, GR5 } from './modules/grass.js';
import { vgrParams, vegGrade } from './modules/veggrade.js';
import { makeMaidong, pitClumps, edgeClumps } from './modules/maidong.js';
const q = new URLSearchParams(location.search), cam = q.get('cam') || '5m', T = q.get('t') || 'noon';
const R = new THREE.WebGLRenderer({ antialias: true }); R.setSize(innerWidth, innerHeight); R.shadowMap.enabled = true; R.shadowMap.type = THREE.PCFShadowMap;
R.toneMapping = THREE.ACESFilmicToneMapping; R.toneMappingExposure = T === 'dusk' ? 0.85 : 1.0; document.body.appendChild(R.domElement);
const S = new THREE.Scene(); S.background = new THREE.Color(T === 'dusk' ? 0xd8a982 : 0xa9c4dd); S.fog = new THREE.Fog(S.background, 150, 700);
S.add(new THREE.HemisphereLight(T === 'dusk' ? 0xf0c8a0 : 0xcfe0f0, 0x4a4436, T === 'dusk' ? 1.2 : 1.7));
const sun = new THREE.DirectionalLight(T === 'dusk' ? 0xffb070 : 0xfff3e0, T === 'dusk' ? 2.0 : 3.0);
sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); const sc = sun.shadow.camera; sc.left = sc.bottom = -25; sc.right = sc.top = 25; sc.far = 200; sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.02; S.add(sun);
const root = new THREE.Group(); S.add(root);
const V = vgrParams(q), LK = { value: 1 };
const box = (w, h, d, mat, x, y, z) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat); m.position.set(x, y, z); m.castShadow = m.receiveShadow = true; root.add(m); return m; };
// paving (everything) + lawn (x < 2) + walk (2–6) + bed (6.4–8.6)
const pave = new THREE.MeshStandardMaterial({ color: 0x8d8a84, roughness: 0.9 });
const g = new THREE.Mesh(new THREE.PlaneGeometry(600, 600), pave); g.rotation.x = -Math.PI / 2; g.position.y = -0.01; g.receiveShadow = true; root.add(g);
const lawnMat = new THREE.MeshStandardMaterial({ color: new THREE.Color(0x92c58e).multiply(new THREE.Color(0.316, 0.233, 0.104)), roughness: 0.95 }); lawnMat.userData.veg = 'grass';
const lawnG = new THREE.PlaneGeometry(130, 150, 26, 30); lawnG.rotateX(-Math.PI / 2); lawnG.translate(-63, 0.02, -65);
const lawn = new THREE.Mesh(lawnG, lawnMat); lawn.receiveShadow = true; root.add(lawn);
const kerb = new THREE.MeshStandardMaterial({ color: 0xb8b4aa, roughness: 0.85 }), conc = new THREE.MeshStandardMaterial({ color: 0xa6a39b, roughness: 0.9 }), soil = new THREE.MeshStandardMaterial({ color: 0x4a3a2a, roughness: 1 });
box(0.12, 0.14, 150, kerb, 2.0, 0.05, -65);   // lawn edge kerb
const bedMat = new THREE.MeshStandardMaterial({ color: 0x4f6a2a, roughness: 0.95 }); bedMat.userData.veg = 'bed';
const BED = { x0: 6.5, x1: 8.5, z0: 3, z1: -45, h: 0.45 };
const bedTop = new THREE.Mesh(new THREE.PlaneGeometry(BED.x1 - BED.x0, BED.z0 - BED.z1).rotateX(-Math.PI / 2), bedMat); bedTop.position.set((BED.x0 + BED.x1) / 2, BED.h - 0.04, (BED.z0 + BED.z1) / 2); bedTop.receiveShadow = true; root.add(bedTop);
for (const x of [BED.x0 - 0.06, BED.x1 + 0.06]) box(0.12, BED.h, BED.z0 - BED.z1 + 0.24, kerb, x, BED.h / 2, (BED.z0 + BED.z1) / 2);
for (const z of [BED.z0 + 0.06, BED.z1 - 0.06]) box(BED.x1 - BED.x0, BED.h, 0.12, kerb, (BED.x0 + BED.x1) / 2, BED.h / 2, z);
// 树池: 1.5 m concrete rim (12 cm wide, +6 cm), soil 4 cm below the paving, a young trunk
const pits = []; const trunk = new THREE.MeshStandardMaterial({ color: 0x5a4a3c, roughness: 0.9 });
for (let k = 0; k < 11; k++) { const x = 3.0, z = -2 - k * 6, s = 1.5;
  for (const [w, d, dx, dz] of [[s, 0.12, 0, s / 2 - 0.06], [s, 0.12, 0, -s / 2 + 0.06], [0.12, s, s / 2 - 0.06, 0], [0.12, s, -s / 2 + 0.06, 0]]) box(w, 0.12, d, conc, x + dx, 0.0, z + dz);
  const sp = new THREE.Mesh(new THREE.PlaneGeometry(s - 0.24, s - 0.24).rotateX(-Math.PI / 2), soil); sp.position.set(x, -0.005, z); sp.receiveShadow = true; root.add(sp);
  const tr = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 3.2, 10), trunk); tr.position.set(x, 1.6, z); tr.castShadow = tr.receiveShadow = true; root.add(tr);
  pits.push([x, z]); }
root.traverse(o => { if (o.isMesh && o.material.userData.veg) vegGrade(o.material, V, LK, 0); });
const C = new THREE.PerspectiveCamera(50, innerWidth / innerHeight, 0.05, 1500);
const E = 1.65, P = { '1m': [[0.6, E, 1.5], [0.2, 0, 0.3]], '5m': [[0.6, E, 1.5], [-0.5, 0, -3.5]], '15m': [[0.6, E, 1.5], [-2, 0, -13.5]], '30m': [[0.6, E, 1.5], [-3, 0, -28.5]],
  pit: [[3.9, 1.35, -0.6], [3.0, 0.05, -2.0]], md1m: [[3.55, 0.95, -1.15], [3.0, 0.08, -2.0]], bed: [[5.2, 1.45, -1.0], [7.0, 0.4, -4.0]] }[cam] || [[0.6, E, 1.5], [-0.5, 0, -3.5]];
C.position.set(...P[0]); C.lookAt(...P[1]);
sun.target.position.set(P[1][0], 0, P[1][2]); S.add(sun.target); if (T === 'dusk') sun.position.set(-40, 9, 25); else sun.position.set(-14, 32, 16); sun.position.add(sun.target.position);
const GRF = grassField({ root, renderer: R, camera: C, V, LK, WL: 0, mirror: null });
let MDG = null;
if (GR5) { const cl = []; pits.forEach(([x, z], k) => cl.push(...pitClumps(x, -0.005, z, 1.5 - 0.24, 0.12, k + 1)));
  const y = BED.h - 0.04, rect = [[BED.x0, y, BED.z0], [BED.x0, y, BED.z1], [BED.x1, y, BED.z1], [BED.x1, y, BED.z0]];   // CCW seen from above (x → −z): left side = inside
  cl.push(...edgeClumps(rect, 0.3, 0.02, 3, true)); MDG = makeMaidong({ clumps: cl, camera: C, renderer: R }); root.add(MDG.group); }
let f = 0; const tick = () => { MDG && MDG.update(); R.render(S, C); f++;
  if (f === 8) { const i = R.info.render; window.__stats = { draws: i.calls, tris: i.triangles, gr2: window.__gr2 || null, gr5: window.__gr5 || null, maidong: window.__maidong || null, err: R.getContext().getError() }; window.__done = true; }
  else requestAnimationFrame(tick); };
requestAnimationFrame(tick);
