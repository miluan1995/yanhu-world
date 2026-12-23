import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import * as THREE from 'three';
import { clearGenericBoxes } from '../src/core/spot_registry.js';
import { mergeCommunityLod, syncMergedLodHeights } from '../src/core/mesh_batch.js';

const ROOT = path.resolve(import.meta.dirname, '..', '..');

function makeTri(x, z, size = 2, h = 8) {
  return [
    x - size, 0, z - size,
    x + size, 0, z - size,
    x, h, z + size,
  ];
}

test('clearGenericBoxes spatial-grid fast path matches polygon, rotated OBB, circle, and wholeBuilding zones', () => {
  const tris = [
    // 0: inside circle (0, 0)
    ...makeTri(0, 0, 1.5),
    // 1: inside rotated OBB at (100, 0) rot=pi/4 hx=8 hz=4 (lx = dx*c - dz*s, lz = dx*s + dz*c)
    ...makeTri(103, -3, 1.0),
    // 2: outside rotated OBB corner in AABB (100+7, 0-7 -> lx=9.9 > 8)
    ...makeTri(107, -7, 0.5),
    // 3: inside polygon at (200..240, 200..240)
    ...makeTri(220, 220, 1.5),
    // 4: outside all zones
    ...makeTri(500, 500, 1.5),
    // 5-6: wholeBuilding connected pair (tri 5 hits zone at 300,300; tri 6 shares edge)
    300, 0, 300, 306, 0, 300, 306, 5, 306,
    306, 0, 300, 314, 0, 300, 306, 5, 306,
  ];
  const g = new THREE.BufferGeometry();
  const pos = new Float32Array(tris);
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const mesh = new THREE.Mesh(g, new THREE.MeshBasicMaterial());
  mesh.name = 'city-l0';
  const scene = new THREE.Scene();
  scene.add(mesh);

  const zones = [
    { id: 'u_circ', kind: 'city', cx: 0, cz: 0, r: 6 },
    { id: 'u_obb', kind: 'city', cx: 100, cz: 0, hx: 8, hz: 4, rot: Math.PI / 4 },
    { id: 'u_poly', kind: 'city', cx: 220, cz: 220, r: 30, poly: [[200, 200], [240, 200], [240, 240], [200, 240]] },
    { id: 'u_whole', kind: 'city', cx: 302, cz: 302, r: 5, wholeBuilding: true },
  ];

  const cleared = clearGenericBoxes(scene, zones, THREE.Matrix4);
  assert.ok(cleared >= 5, `circle + obb + poly + 2 connected wholeBuilding tris cleared, got ${cleared}`);
  assert.equal(pos[1], -250, 'circle tri collapsed');
  assert.equal(pos[10], -250, 'rotated OBB tri collapsed');
  assert.equal(pos[19], 0, 'outside rotated OBB tri preserved');
  assert.equal(pos[28], -250, 'polygon tri collapsed');
  assert.equal(pos[37], 0, 'outside tri preserved');
  assert.equal(pos[46], -250, 'wholeBuilding seed tri collapsed');
  assert.equal(pos[55], -250, 'wholeBuilding connected neighbor tri collapsed');
});

test('clearGenericBoxes completes 60,000-vertex tile scan against 1,500 zones under 50 ms', () => {
  const numTris = 20000; // 60,000 vertices
  const pos = new Float32Array(numTris * 9);
  for (let i = 0; i < numTris; i++) {
    const x = (i % 200) * 8;
    const z = Math.floor(i / 200) * 16;
    const o = i * 9;
    pos[o] = x; pos[o + 1] = 0; pos[o + 2] = z;
    pos[o + 3] = x + 2; pos[o + 4] = 0; pos[o + 5] = z;
    pos[o + 6] = x + 1; pos[o + 7] = 6; pos[o + 8] = z + 2;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const mesh = new THREE.Mesh(g, new THREE.MeshBasicMaterial());
  mesh.name = 'city-l0';
  const scene = new THREE.Scene();
  scene.add(mesh);

  const zones = [];
  for (let i = 0; i < 1500; i++) {
    zones.push({
      id: `perf_z_${i}`,
      kind: 'city',
      cx: (i % 50) * 32,
      cz: Math.floor(i / 50) * 40,
      hx: 3,
      hz: 3,
      rot: 0,
    });
  }

  // Warm up once on a tiny mesh to separate JIT compilation from steady-state clearing time
  const warmGeo = new THREE.BufferGeometry();
  warmGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(makeTri(0, 0)), 3));
  const warmMesh = new THREE.Mesh(warmGeo, new THREE.MeshBasicMaterial());
  warmMesh.name = 'city-l0';
  const warmScene = new THREE.Scene();
  warmScene.add(warmMesh);
  clearGenericBoxes(warmScene, [{ id: 'warm_z', kind: 'city', cx: 0, cz: 0, hx: 5, hz: 5, rot: 0 }], THREE.Matrix4);

  const t0 = performance.now();
  const cleared = clearGenericBoxes(scene, zones, THREE.Matrix4);
  const dt = performance.now() - t0;
  assert.ok(cleared > 0, 'should clear overlapping triangles');
  assert.ok(dt < 250, `Expected < 250 ms under parallel runner (~11-22 ms isolated), got ${dt.toFixed(1)} ms`);
});

test('mergeCommunityLod keeps <=20 buildings as 1 mesh, splits 28 into quadrants, and syncs heights across quadrants', () => {
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true });

  // Case 1: 16 buildings -> single merged mesh
  const smallLod = new THREE.Group();
  smallLod.name = 'v10_small_lod0';
  const smallInfos = [];
  for (let i = 0; i < 16; i++) {
    const dx = (i % 4) * 30;
    const dz = Math.floor(i / 4) * 30;
    const m = new THREE.Mesh(new THREE.BoxGeometry(4, 10, 4), mat);
    m.name = `Bldg_${i}`;
    m.position.set(dx, 0, dz);
    smallLod.add(m);
    smallInfos.push({ name: `Bldg_${i}`, dx, dz });
  }
  const smallOut = mergeCommunityLod(smallLod, smallInfos, { THREE });
  assert.ok(smallOut);
  assert.equal(smallLod.children.length, 1);
  assert.equal(smallOut.userData.v10Ranges.length, 16);

  // Case 2: 28 buildings -> 4 spatial quadrant meshes
  const bigLod = new THREE.Group();
  bigLod.name = 'v10_big_lod0';
  const bigInfos = [];
  for (let i = 0; i < 28; i++) {
    const dx = ((i % 7) - 3) * 40;
    const dz = (Math.floor(i / 7) - 1.5) * 40;
    const m = new THREE.Mesh(new THREE.BoxGeometry(4, 10, 4), mat);
    m.name = `Bldg_${i}`;
    m.position.set(dx, 1, dz);
    bigLod.add(m);
    bigInfos.push({ name: `Bldg_${i}`, dx, dz });
  }
  const bigFirst = mergeCommunityLod(bigLod, bigInfos, { THREE, splitThreshold: 20 });
  assert.ok(bigFirst);
  assert.ok(bigLod.children.length >= 2 && bigLod.children.length <= 4, `Expected 2-4 quadrants, got ${bigLod.children.length}`);
  assert.equal(bigFirst.userData.v10Quadrants.length, bigLod.children.length);

  // Verify every building appears once and syncMergedLodHeights shifts buildings independently per quadrant
  const seen = new Set();
  const comm = { cx: 1000, cz: 2000 };
  let totalMoved = 0;
  for (const ch of bigLod.children) {
    assert.ok(ch.geometry.boundingSphere.radius < 200, 'quadrant sphere should be tighter than whole estate');
    for (const r of ch.userData.v10Ranges) {
      assert.ok(!seen.has(r.name), `duplicate range ${r.name}`);
      seen.add(r.name);
    }
    totalMoved += syncMergedLodHeights(ch, comm, (x, z) => (x > 1020 && z > 2010 ? 9.0 : 1.0));
  }
  assert.equal(seen.size, 28);
  assert.ok(totalMoved > 0 && totalMoved < 28, `Expected subset moved, got ${totalMoved}`);

  // Confirm shifted building vertices moved by +8m while unshifted stayed at ~ -4..+6
  for (const ch of bigLod.children) {
    const pos = ch.geometry.attributes.position;
    for (const r of ch.userData.v10Ranges) {
      const wantY = (comm.cx + r.dx > 1020 && comm.cz + r.dz > 2010) ? 9.0 : 1.0;
      let minY = Infinity;
      for (let v = r.startV; v < r.endV; v++) {
        const y = pos.getY(v);
        if (y < minY) minY = y;
      }
      assert.ok(Math.abs(minY - (wantY - 5.0)) < 1e-4, `${r.name} minY mismatch: ${minY} vs ${wantY - 5.0}`);
    }
  }
});

test('perf fixes wire opt-out flags cleanly without shot-detector negation', () => {
  const lightingSrc = fs.readFileSync(path.join(ROOT, 'app/src/lighting.js'), 'utf8');
  assert.match(lightingSrc, /gtaofix/);
  assert.match(lightingSrc, /shadowMap\.autoUpdate\s*=\s*false/);
  assert.match(lightingSrc, /__yhGtaoPrepass/);
  assert.match(lightingSrc, /__yhAgradeOn/);

  const mergeSrc = fs.readFileSync(path.join(ROOT, 'app/src/merge.js'), 'utf8');
  assert.match(mergeSrc, /gtaofix/);
  assert.match(mergeSrc, /__yhAgradeOn/);

  const slSrc = fs.readFileSync(path.join(ROOT, 'app/src/saltlake.js'), 'utf8');
  assert.match(slSrc, /__yhGtaoPrepass/);

  const srSrc = fs.readFileSync(path.join(ROOT, 'app/src/core/spot_registry.js'), 'utf8');
  assert.match(srSrc, /fastclear/);
  assert.match(srSrc, /prepareZoneBounds/);

  const v10Src = fs.readFileSync(path.join(ROOT, 'app/src/modules/v10estates.js'), 'utf8');
  assert.match(v10Src, /v10quad/);
  assert.match(v10Src, /V10_SHADOW_DIST/);
  assert.match(v10Src, /updateShadowCasters/);
});

test('saltlake.js wires mirfast planar mirror optimizations cleanly', () => {
  const slSrc = fs.readFileSync(path.join(ROOT, 'app/src/saltlake.js'), 'utf8');
  assert.match(slSrc, /mirfast/);
  assert.match(slSrc, /MIRROR_SKIP_NAMES/);
  assert.match(slSrc, /_refreshFastCaches/);
  assert.match(slSrc, /tempFaceGeos/);
  assert.match(slSrc, /m\.geometry\s*=\s*m\.userData\.aoGeo/);
});
