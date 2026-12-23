import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import * as THREE from 'three';
import { mergeGroupByMaterial, mergeCommunityLod, syncMergedLodHeights } from '../src/core/mesh_batch.js';

const ROOT = path.resolve(import.meta.dirname, '..', '..');

test('mergeGroupByMaterial merges same-material meshes and handles quantized Uint16 attrs', () => {
  const root = new THREE.Group();
  const matA = new THREE.MeshStandardMaterial({ name: 'matA', color: 0xffffff });
  const matB = new THREE.MeshStandardMaterial({ name: 'matB', color: 0x222222 });

  const g1 = new THREE.BoxGeometry(2, 2, 2);
  const g2 = new THREE.BoxGeometry(2, 2, 2).toNonIndexed();
  // Quantize g2 position to Uint16 to prove promotion works
  const p2 = g2.attributes.position;
  const u16 = new Uint16Array(p2.count * 3);
  for (let i = 0; i < u16.length; i++) u16[i] = Math.round(p2.array[i] + 10);
  g2.setAttribute('position', new THREE.BufferAttribute(u16, 3));

  const m1 = new THREE.Mesh(g1, matA);
  m1.position.set(10, 0, 0);
  const m2 = new THREE.Mesh(g2, matA);
  m2.position.set(0, 5, 0);
  const m3 = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), matB);
  m3.position.set(-5, 0, 0);

  const sub = new THREE.Group();
  sub.position.set(0, 0, 4);
  sub.add(m2);
  root.add(m1, sub, m3);

  const boxBefore = new THREE.Box3().setFromObject(root);
  const stats = mergeGroupByMaterial(root, { THREE });
  assert.equal(stats.beforeMeshes, 3);
  assert.equal(stats.afterMeshes, 2);
  assert.equal(stats.mergedGroups, 1);

  const boxAfter = new THREE.Box3().setFromObject(root);
  assert.ok(Math.abs(boxBefore.max.x - boxAfter.max.x) < 1e-4);
  assert.ok(Math.abs(boxBefore.min.x - boxAfter.min.x) < 1e-4);
});

test('mergeCommunityLod preserves vertex ranges and syncMergedLodHeights shifts only changed buildings', () => {
  const lod = new THREE.Group();
  lod.name = 'v10_test_lod0';
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true });

  const b1 = new THREE.Mesh(new THREE.BoxGeometry(4, 10, 4), mat);
  b1.name = 'Bldg_001';
  b1.position.set(0, 2, 0);
  const b2 = new THREE.Mesh(new THREE.BoxGeometry(4, 10, 4), mat);
  b2.name = 'Bldg_002';
  b2.position.set(20, 2, 0);
  lod.add(b1, b2);

  const infos = [
    { name: 'Bldg_001', dx: 0, dz: 0 },
    { name: 'Bldg_002', dx: 20, dz: 0 },
  ];
  const merged = mergeCommunityLod(lod, infos, { THREE });
  assert.ok(merged);
  assert.equal(lod.children.length, 1);
  assert.equal(merged.userData.v10Ranges.length, 2);

  const [r1, r2] = merged.userData.v10Ranges;
  const b2MinBefore = Math.min(...Array.from({ length: r2.endV - r2.startV }, (_, k) => merged.geometry.attributes.position.getY(r2.startV + k)));
  const b1MinBefore = Math.min(...Array.from({ length: r1.endV - r1.startV }, (_, k) => merged.geometry.attributes.position.getY(r1.startV + k)));

  const comm = { cx: 100, cz: 200 };
  const moved = syncMergedLodHeights(merged, comm, (x) => (x < 110 ? 7.0 : 2.0));
  assert.equal(moved, 1);

  const b1MinAfter = Math.min(...Array.from({ length: r1.endV - r1.startV }, (_, k) => merged.geometry.attributes.position.getY(r1.startV + k)));
  const b2MinAfter = Math.min(...Array.from({ length: r2.endV - r2.startV }, (_, k) => merged.geometry.attributes.position.getY(r2.startV + k)));
  assert.ok(Math.abs((b1MinAfter - b1MinBefore) - 5.0) < 1e-4, 'Bldg_001 must shift +5 m');
  assert.ok(Math.abs(b2MinAfter - b2MinBefore) < 1e-4, 'Bldg_002 must stay unchanged');
});

test('mergeCommunityLod handles Blender-style nested Group wrappers and .001 LOD1 suffixes', () => {
  const lod = new THREE.Group();
  lod.name = 'v10_test_lod1';
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true });

  const g1 = new THREE.Group();
  g1.name = 'Bldg_001.001';
  g1.position.set(0, 3, 0);
  g1.add(new THREE.Mesh(new THREE.BoxGeometry(4, 10, 4), mat));

  const g2 = new THREE.Group();
  g2.name = 'Bldg_002.001';
  g2.position.set(25, 3, 0);
  g2.add(new THREE.Mesh(new THREE.BoxGeometry(4, 10, 4), mat));

  lod.add(g1, g2);
  const infos = [
    { name: 'Bldg_001', dx: 0, dz: 0 },
    { name: 'Bldg_002', dx: 25, dz: 0 },
  ];
  const merged = mergeCommunityLod(lod, infos, { THREE });
  assert.ok(merged);
  assert.equal(lod.children.length, 1);
  assert.equal(merged.userData.v10Ranges.length, 2);
  assert.equal(merged.userData.v10Ranges[0].name, 'Bldg_001');
  assert.equal(merged.userData.v10Ranges[1].name, 'Bldg_002');

  const [r1, r2] = merged.userData.v10Ranges;
  const minY = (r) => Math.min(...Array.from({ length: r.endV - r.startV }, (_, k) => merged.geometry.attributes.position.getY(r.startV + k)));
  const b1Before = minY(r1);
  const b2Before = minY(r2);
  const moved = syncMergedLodHeights(merged, { cx: 10, cz: 20 }, (x) => (x > 25 ? 8.0 : 3.0));
  assert.equal(moved, 1);
  assert.ok(Math.abs(minY(r1) - b1Before) < 1e-4, 'Bldg_001 stays unchanged');
  assert.ok(Math.abs((minY(r2) - b2Before) - 5.0) < 1e-4, 'Bldg_002 shifts +5 m');
});

test('citylandmarks, v10estates, and parkveg wire perf and polish flags cleanly', () => {
  const lmSrc = fs.readFileSync(path.join(ROOT, 'app/src/modules/citylandmarks.js'), 'utf8');
  assert.match(lmSrc, /lmopt/);
  assert.match(lmSrc, /mergeGroupByMaterial/);
  assert.match(lmSrc, /LM_SHADOW_DIST/);
  assert.match(lmSrc, /lastCityLoads/);

  const v10Src = fs.readFileSync(path.join(ROOT, 'app/src/modules/v10estates.js'), 'utf8');
  assert.match(v10Src, /v10opt/);
  assert.match(v10Src, /v10yardclear/);
  assert.match(v10Src, /mergeCommunityLod/);
  assert.match(v10Src, /syncMergedLodHeights/);
  assert.match(v10Src, /v10c01_courtyard_box/);
  assert.match(v10Src, /v10c03_courtyard_box/);

  const cySrc = fs.readFileSync(path.join(ROOT, 'app/src/modules/v10courtyard.js'), 'utf8');
  assert.match(cySrc, /mergeGroupByMaterial/);

  const pvSrc = fs.readFileSync(path.join(ROOT, 'app/src/modules/parkveg.js'), 'utf8');
  assert.match(pvSrc, /plazagreen/);
  assert.match(pvSrc, /inNanfengExcl/);
  assert.match(pvSrc, /inYuxiangExcl/);
});
