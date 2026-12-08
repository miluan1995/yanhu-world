import * as THREE from 'three';
// det-tree-1 R1 · tree lookdev rig (?lookdev=tree, opt-in, never placed in the normal world): a row of 5 street 国槐 at the free
// rectangle of the building lookdev (bldgkit.js LOOKDEV: x 2170–2370, z 662–762, no footprint / road within 5 m), 6 m apart
// (kit tree_s), plus 4 fixed cameras (&ldcam=2m|15m|80m|back; review shots lookdev_tree_2m/_15m/_80m/_back_noon).
// Default = the kit-2 国槐 (same generator calls as kit-2 kitv.js kitTrees, inlined here because kitv.js is not on main);
// &tree2=1 = det-tree-1 generator (tree2.js). Own code, MIT like the repo.
const Q = new URLSearchParams(location.search);
export const TREE_LD = { x0: 2260, z: 720, n: 5, step: 6 };
// [eye dx, eye h, eye dz, target dx, target h, target dz, vfov] relative to the middle tree base (x 2272); h over local ground.
// noon sun is high in the south (+z) → 'back' looks from the north side (−z) toward +z, into the light.
const CAMS = { '2m': [0.4, 1.6, 2.0, 0, 2.9, 0, 60], '15m': [0, 1.6, 15, 0, 3.0, 0, 50], '80m': [0, 1.6, 80, 0, 2.6, 0, 35], back: [0, 1.6, -15, 0, 3.6, 0, 50] };
export const LOOKDEV_TREE = Q.get('lookdev') === 'tree';
export function treeLookdevCam(heightAt) {
  const c = CAMS[Q.get('ldcam') || '15m'] || CAMS['15m'], x = TREE_LD.x0 + TREE_LD.step * 2, z = TREE_LD.z;
  const ge = heightAt(x + c[0], z + c[2]), gt = heightAt(x + c[3], z + c[5]);
  return { p: new THREE.Vector3(x + c[0], ge + c[1], z + c[2]), t: new THREE.Vector3(x + c[3], gt + c[4], z + c[5]), fov: c[6] };
}
export async function buildTreeLookdev(scene, heightAt) {
  const V = await import('./vegetation.js'), { coverageTexture } = await import('./grass.js');
  const list = []; for (let i = 0; i < TREE_LD.n; i++) { const x = TREE_LD.x0 + i * TREE_LD.step; list.push([x, heightAt(x, TREE_LD.z), TREE_LD.z, i * 1.3]); }
  let res;
  if (Q.get('tree2') === '1') res = (await import('./tree2.js')).tree2Row(list, V, coverageTexture);
  else res = kitRow(list, V, coverageTexture);
  res.grp.name = 'lookdev-trees'; scene.add(res.grp); window.__treeLD = res.stats; console.log('lookdev tree', JSON.stringify(res.stats));
  return res;
}
// kit-2 国槐 reference (kitv.js GUOHUAI + leafCard + kitTrees without the 600 m LOD cells): vegetation.js treeTrunk +
// leafCrownLobed, 308 tris, 2 draws. Lookdev only; the street placement of kit-2 stays on its own branch.
const GUOHUAI = { trunk: { height: 3.4, r0: 0.09, taper: 0.42, flare: 0.03, forkH: 2.8, limbs: 4, limbEl: 0.95, limbLen: 0.75, limbR: 0.05, twigs: 3 },
  crown: { cards: 56, cy: 4.15, rx: 1.5, ry: 1.3, seed: 29, spread: 0.5, size: [0.8, 0.4] }, colour: [0.27, 0.42, 0.2] };
function kitLeafCard(cov, size = 128, seed = 41) {
  const cv = document.createElement('canvas'); cv.width = cv.height = size; const g = cv.getContext('2d'); let s = seed; const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  g.clearRect(0, 0, size, size);
  for (let k = 0; k < 260; k++) { const a = r() * 6.283, d = Math.pow(r(), 0.6) * size * 0.42, x = size / 2 + Math.cos(a) * d, y = size / 2 + Math.sin(a) * d, L = (150 + r() * 100) | 0;
    g.save(); g.translate(x, y); g.rotate(r() * 6.283); g.fillStyle = `rgb(${(L * 0.92) | 0},${L},${(L * 0.8) | 0})`; g.beginPath(); g.ellipse(0, 0, size * 0.03, size * 0.016, 0, 0, 6.283); g.fill(); g.restore(); }
  return cov(cv, 0.5);
}
function kitRow(list, V, cov) {
  const grp = new THREE.Group(), T = { ...V.M2.trunk, ...GUOHUAI.trunk }, C = GUOHUAI.crown, TK = V.treeTrunk(T);
  const crown = V.leafCrownLobed(TK.tips, C.cards, C.cy, C.rx, C.ry, C.seed, V.M2.crown.tint, V.M2.crown.bright, C.spread, C.size);
  const trunkMat = new THREE.MeshStandardMaterial({ color: V.M2.bark.color, roughness: 0.9 }); V.barkDetail(trunkMat, V.M2.bark);
  const crownMat = new THREE.MeshStandardMaterial({ map: kitLeafCard(cov), alphaTest: 0.5, alphaToCoverage: true, side: THREE.DoubleSide, roughness: 0.85, vertexColors: true });
  const imT = new THREE.InstancedMesh(TK.geo, trunkMat, list.length), imC = new THREE.InstancedMesh(crown, crownMat, list.length);
  const M = new THREE.Matrix4(), q = new THREE.Quaternion(), Y = new THREE.Vector3(0, 1, 0), p = new THREE.Vector3(), sc = new THREE.Vector3(), col = new THREE.Color();
  let seed = 7; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647), triOf = (g) => (g.index ? g.index.count : g.attributes.position.count) / 3;
  list.forEach(([x, y, z, yaw], i) => { const s = 0.92 + rnd() * 0.16; q.setFromAxisAngle(Y, yaw + rnd() * 6.283); M.compose(p.set(x, y, z), q, sc.set(s, s, s));
    imT.setMatrixAt(i, M); imC.setMatrixAt(i, M); const [hh, ss, ll] = GUOHUAI.colour; imC.setColorAt(i, col.setHSL(hh + (rnd() - 0.5) * 0.03, ss, ll * (0.9 + rnd() * 0.2))); });
  for (const im of [imT, imC]) { im.computeBoundingSphere(); im.castShadow = im.receiveShadow = true; grp.add(im); }
  const st = { trees: list.length, draws: 2, tris: (triOf(TK.geo) + triOf(crown)) * list.length, triEach: triOf(TK.geo) + triOf(crown) };
  return { grp, stats: st };
}
