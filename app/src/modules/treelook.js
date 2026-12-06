import * as THREE from 'three';
// det-tree-1 R1 · tree lookdev rig (?lookdev=tree, opt-in, never placed in the normal world): a row of 5 street 国槐 at the free
// rectangle of the building lookdev (bldgkit.js LOOKDEV: x 2170–2370, z 662–762, no footprint / road within 5 m), 6 m apart
// (kit tree_s), plus 4 fixed cameras (&ldcam=2m|15m|80m|back; review shots lookdev_tree_2m/_15m/_80m/_back_noon).
// Default = the kit-2 国槐 (kitv.js kitTrees); &tree2=1 = det-tree-1 generator (tree2.js). Own code, MIT like the repo.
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
  else res = (await import('./kitv.js')).kitTrees(list, V, coverageTexture);
  res.grp.name = 'lookdev-trees'; scene.add(res.grp); window.__treeLD = res.stats; console.log('lookdev tree', JSON.stringify(res.stats));
  return res;
}
