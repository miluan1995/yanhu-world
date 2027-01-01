import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import * as THREE from 'three';
import { createConiferTreeGroup } from '../src/modules/vegetation.js';

const ROOT = path.resolve(import.meta.dirname, '..', '..');
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

test('PR #184: createConiferTreeGroup builds InstancedMesh (<=250) and 3-level LOD cells (>250) with custom XZ/Y scaling', () => {
  const smallPts = [
    [0, 0, 0, 1.05, 1.1],
    [12, 0, 4, 0.58, 1.02, 0.7],
  ];
  const smallGrp = createConiferTreeGroup(smallPts, { name: 'test-conifers-small' });
  assert.ok(smallGrp instanceof THREE.Group);
  const smallMeshes = smallGrp.children.filter((c) => c.isInstancedMesh);
  assert.equal(smallMeshes.length, 2, 'trunk + crown InstancedMesh');
  assert.equal(smallMeshes[0].count, 2);
  assert.equal(smallMeshes[1].userData.noAO, true);

  const m0 = new THREE.Matrix4();
  const pos = new THREE.Vector3(), quat = new THREE.Quaternion(), scl = new THREE.Vector3();
  smallMeshes[0].getMatrixAt(1, m0);
  m0.decompose(pos, quat, scl);
  assert.ok(Math.abs(scl.x - 0.58) < 1e-3 && Math.abs(scl.y - 1.02) < 1e-3, `expected slender cypress scale (0.58, 1.02), got (${scl.x}, ${scl.y})`);

  const bigPts = Array.from({ length: 280 }, (_, i) => [(i % 20) * 45, 0, Math.floor(i / 20) * 45, 0.9, 1.0]);
  const bigGrp = createConiferTreeGroup(bigPts, { name: 'test-conifers-big', chunkSize: 600 });
  const lods = bigGrp.children.filter((c) => c.isLOD);
  assert.ok(lods.length >= 2, 'expected spatial LOD chunking for >250 conifers');
  assert.equal(lods[0].levels.length, 3, 'expected 3-level LOD per cell');
});

test('PR #184: outer_corridors upgrades conifers, plums, hedges, and tapered open-lattice HV pylons', () => {
  const ocSrc = read('app/src/modules/outer_corridors.js');
  assert.match(ocSrc, /import \{ createClusteredTreeGroup, createConiferTreeGroup \} from '\.\/vegetation\.js';/);
  assert.match(ocSrc, /createConiferTreeGroup\(coniferPts,/);
  assert.match(ocSrc, /outer-corr-plums-/);
  assert.doesNotMatch(ocSrc, /addCone\(gCedar,/);
  assert.doesNotMatch(ocSrc, /addSphere\(gPlum,/);

  assert.match(ocSrc, /attachHedgeFoliageShader\(mats\.hedge, 'outer-hedge-foliage-v1'\);/);
  assert.match(ocSrc, /attachHedgeFoliageShader\(mats\.redShrub, 'outer-redshrub-foliage-v1'\);/);

  // Tapered lattice pylons replace solid 2.8x2.8 tabletop slabs while keeping pr150 guard line intact
  assert.match(ocSrc, /\(spec\.id !== 'G02_baiyuan_east_st' \|\| mx > 6100\)/);
  assert.doesNotMatch(ocSrc, /addBox\(gSilver,\s*2\.8,\s*0\.18,\s*2\.8/);
  assert.match(ocSrc, /const towerH = 27\.0, rBot = 1\.75, rTop = 0\.55;/);
});
