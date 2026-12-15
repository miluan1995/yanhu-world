// det-hedge-3 lookdev bench (own code). ?cam=2m|15m|80m|top|macro  ?t=noon|dusk  ?sp=jinsen_nvzhen|hongye_shinan|daye_huangyang  ?old=1 = v1-style box
import * as THREE from 'three';
import { makeHedge } from './modules/hedge3.js';
const q = new URLSearchParams(location.search), cam = q.get('cam') || '2m', T = q.get('t') || 'noon', sp = q.get('sp') || 'jinsen_nvzhen';
const R = new THREE.WebGLRenderer({ antialias: true }); R.setSize(innerWidth, innerHeight); R.shadowMap.enabled = true; R.shadowMap.type = THREE.PCFShadowMap;
R.toneMapping = THREE.ACESFilmicToneMapping; R.toneMappingExposure = T === 'dusk' ? 0.85 : 1.0; document.body.appendChild(R.domElement);
const S = new THREE.Scene(); S.background = new THREE.Color(T === 'dusk' ? 0xd8a982 : 0xa9c4dd); S.fog = new THREE.Fog(S.background, 120, 600);
S.add(new THREE.HemisphereLight(T === 'dusk' ? 0xf0c8a0 : 0xcfe0f0, 0x4a4436, T === 'dusk' ? 1.2 : 1.7));
const sun = new THREE.DirectionalLight(T === 'dusk' ? 0xffb070 : 0xfff3e0, T === 'dusk' ? 2.0 : 3.0);
if (T === 'dusk') sun.position.set(-30, 8, 20); else sun.position.set(-12, 30, 14);
sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); const sc = sun.shadow.camera; sc.left = sc.bottom = -16; sc.right = sc.top = 16; sc.far = 120; sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.02; S.add(sun);
// ground: grass belt with a stone curb, asphalt beyond
const g = new THREE.Mesh(new THREE.PlaneGeometry(400, 400), new THREE.MeshStandardMaterial({ color: 0x5c5c58, roughness: 0.95 })); g.rotation.x = -Math.PI / 2; g.receiveShadow = true; S.add(g);
const belt = new THREE.Mesh(new THREE.PlaneGeometry(400, 3), new THREE.MeshStandardMaterial({ color: 0x4f5a30, roughness: 1 })); belt.rotation.x = -Math.PI / 2; belt.position.y = 0.15; belt.receiveShadow = true; S.add(belt);
for (const z of [-1.55, 1.55]) { const c = new THREE.Mesh(new THREE.BoxGeometry(400, 0.18, 0.12), new THREE.MeshStandardMaterial({ color: 0xb8b4aa, roughness: 0.9 })); c.position.set(0, 0.09, z); c.receiveShadow = c.castShadow = true; S.add(c); }
const hedges = [];
for (let i = -8; i < 8; i++) { const h = makeHedge({ length: 6, height: 0.9, width: 0.6, species: sp, seed: i + 20 }); h.position.set(i * 6.02, 0.15, 0); S.add(h); hedges.push(h); }
const C = new THREE.PerspectiveCamera(50, innerWidth / innerHeight, 0.05, 1500);
const P = { '2m': [[1.0, 1.6, 2.3], [-1.5, 0.7, 0]], '15m': [[-4, 1.65, 13], [6, 0.7, 0]], '80m': [[-40, 25, 70], [5, 0, 0]], top: [[0.5, 3.5, 2.2], [0, 0.9, 0]], macro: [[0.35, 1.25, 0.9], [-0.25, 0.85, 0.3]] }[cam] || [[1.2, 1.55, 2], [0, 0.7, 0]];
C.position.set(...P[0]); C.lookAt(...P[1]); sun.target.position.copy(new THREE.Vector3(...P[1])); S.add(sun.target);
sun.position.add(sun.target.position);
let f = 0; const tick = () => { hedges.forEach(h => h.update(C)); R.render(S, C); f++; if (f === 3) { const i = R.info.render; window.__stats = { draws: i.calls, tris: i.triangles, perHedge: hedges[0].userData.stats, err: R.getContext().getError() }; window.__done = true; } else requestAnimationFrame(tick); };
requestAnimationFrame(tick);
