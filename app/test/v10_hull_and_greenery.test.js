import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import * as THREE from 'three';
import { computeCommunityInnerHull, pointInPoly2D } from '../src/core/v10_hull.js';
import { registerClearZones, clearGenericBoxes } from '../src/core/spot_registry.js';
import { batchFurnitureProto, BGRADE_DYNAMIC_KEEP } from '../src/modules/bgrade_interact.js';

const ROOT = path.resolve(import.meta.dirname, '..', '..');

test('computeCommunityInnerHull returns inset convex hull for >=3 non-collinear buildings and null otherwise', () => {
  assert.equal(computeCommunityInnerHull({ cx: 0, cz: 0, buildings: [{ dx: 0, dz: 0 }, { dx: 10, dz: 0 }] }), null);
  assert.equal(computeCommunityInnerHull({
    cx: 0,
    cz: 0,
    buildings: [{ dx: -60, dz: 0 }, { dx: 0, dz: 0 }, { dx: 60, dz: 0 }],
  }, 2.0), null, 'collinear 3 buildings (area < 400 m2) must return null');
  const triHull = computeCommunityInnerHull({
    cx: 0,
    cz: 0,
    buildings: [{ dx: -40, dz: -30 }, { dx: 40, dz: -30 }, { dx: 0, dz: 40 }],
  }, 2.0);
  assert.ok(triHull);
  assert.equal(triHull.poly.length, 3);
  const hull = computeCommunityInnerHull({
    cx: 100,
    cz: -200,
    buildings: [
      { dx: -40, dz: -40 },
      { dx: 40, dz: -40 },
      { dx: 40, dz: 40 },
      { dx: -40, dz: 40 },
      { dx: 0, dz: 0 },
    ],
  }, 2.0);
  assert.ok(hull);
  assert.equal(hull.poly.length, 4);
  assert.ok(pointInPoly2D(100, -200, hull.poly), 'center inside hull');
  assert.ok(!pointInPoly2D(140, -160, hull.poly), 'inset pulls corners inside raw building centres');
  assert.ok(!pointInPoly2D(160, -200, hull.poly), 'outside point rejected');
});

test('real v10_estates_pack.json yields valid inner hulls for >=51 of 53 estates incl. v10c01/02/03/46', () => {
  const pack = JSON.parse(fs.readFileSync(path.join(ROOT, 'app/public/data/v10_estates_pack.json'), 'utf8'));
  const hulls = pack.communities.map((c) => [c.id, computeCommunityInnerHull(c, 2.0)]);
  const valid = hulls.filter(([, h]) => !!h);
  assert.ok(valid.length >= 51, `Expected >=51 valid hulls, got ${valid.length}`);
  const byId = new Map(hulls);
  for (const id of ['v10c01', 'v10c02', 'v10c03', 'v10c00', 'v10c46']) {
    assert.ok(byId.get(id), `Missing hull for ${id}`);
  }
  assert.equal(byId.get('v10c45'), null, '2-building v10c45 uses explicit box');
});

test('registerClearZones + clearGenericBoxes supports polygon zones accurately', () => {
  const poly = [[0, 0], [40, 0], [40, 40], [0, 40]];
  const zone = { id: 'test_poly_hull_unit', kind: 'city', cx: 20, cz: 20, r: 30, poly, wholeBuilding: true };
  registerClearZones([zone]);

  const g = new THREE.BufferGeometry();
  // Two non-indexed triangles: one inside polygon (20,20), one outside (80,80)
  const pos = new Float32Array([
    18, 0, 18, 22, 0, 18, 20, 5, 22,
    78, 0, 78, 82, 0, 78, 80, 5, 82,
  ]);
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const mesh = new THREE.Mesh(g, new THREE.MeshBasicMaterial());
  mesh.name = 'city-l0';
  const scene = new THREE.Scene();
  scene.add(mesh);

  const cleared = clearGenericBoxes(scene, [zone], THREE.Matrix4);
  assert.ok(cleared >= 1, 'interior triangle must be suppressed');
  assert.equal(pos[1], -250, 'inside vertex dropped');
  assert.equal(pos[10], 0, 'outside vertex preserved');
});

test('v10estates.js and parkveg.js wire inner-hull cleanup and new estate greenery', () => {
  const v10Src = fs.readFileSync(path.join(ROOT, 'app/src/modules/v10estates.js'), 'utf8');
  assert.match(v10Src, /computeCommunityInnerHull/);
  assert.match(v10Src, /v10c02_courtyard_box/);
  assert.match(v10Src, /v10c45_courtyard_box/);
  assert.match(v10Src, /v10c46_courtyard_box/);
  assert.match(v10Src, /v10c47_courtyard_box/);
  assert.match(v10Src, /__v10HullCount/);

  const pvSrc = fs.readFileSync(path.join(ROOT, 'app/src/modules/parkveg.js'), 'utf8');
  assert.match(pvSrc, /inHuangjinExcl/);
  assert.match(pvSrc, /inWuzhouExcl/);
});

test('batchFurnitureProto merges static garden-lamp meshes while preserving bounds', () => {
  const grp = new THREE.Group();
  const matA = new THREE.MeshStandardMaterial({ color: 0x333333, name: 'AntiqueBronze' });
  const matB = new THREE.MeshStandardMaterial({ color: 0xffeedd, name: 'LampBulb' });
  for (let i = 0; i < 20; i++) {
    const geo = new THREE.BoxGeometry(0.2, 0.3, 0.2);
    const mesh = new THREE.Mesh(geo, i < 16 ? matA : matB);
    mesh.name = i < 16 ? `Part_${i}` : `Bulb_${i}`;
    mesh.position.set(i * 0.1, i * 0.15, 0);
    grp.add(mesh);
  }
  const beforeBox = new THREE.Box3().setFromObject(grp);
  const res = batchFurnitureProto('models/furniture/fu_lamp_garden_yuncheng_pbr_clean.glb', grp, { enabled: true });
  const afterBox = new THREE.Box3().setFromObject(grp);
  assert.equal(res.skipped, false);
  assert.equal(res.beforeMeshes, 20);
  assert.equal(res.afterMeshes, 2);
  assert.equal(res.mergedGroups, 2);
  assert.ok(beforeBox.min.distanceTo(afterBox.min) < 1e-4, 'min bound preserved');
  assert.ok(beforeBox.max.distanceTo(afterBox.max) < 1e-4, 'max bound preserved');
});

test('batchFurnitureProto preserves dynamic gantry and signal nodes by exact name', () => {
  const gantry = new THREE.Group();
  const steelMat = new THREE.MeshStandardMaterial({ name: 'GalvanizedSteel' });
  const signMat = new THREE.MeshStandardMaterial({ name: 'SignFace' });
  for (let i = 0; i < 6; i++) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.2, 0.2), steelMat);
    m.name = `Bolt_${i}`;
    gantry.add(m);
  }
  for (const name of ['SignFace_Left', 'SignFace_Right']) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(1, 0.5, 0.05), signMat);
    m.name = name;
    assert.ok(BGRADE_DYNAMIC_KEEP.test(name), `keep regex matches ${name}`);
    gantry.add(m);
  }
  const gRes = batchFurnitureProto('models/furniture/fu_sign_gantry_rig.glb', gantry, { enabled: true });
  assert.equal(gRes.skipped, false);
  assert.equal(gRes.beforeMeshes, 6);
  assert.equal(gRes.afterMeshes, 1);
  assert.ok(gantry.getObjectByName('SignFace_Left'), 'SignFace_Left preserved');
  assert.ok(gantry.getObjectByName('SignFace_Right'), 'SignFace_Right preserved');

  const sig = new THREE.Group();
  const bodyMat = new THREE.MeshStandardMaterial({ name: 'SigSteel' });
  const ledMat = new THREE.MeshStandardMaterial({ name: 'LED' });
  for (let i = 0; i < 5; i++) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.1, 0.1), bodyMat);
    m.name = `SigPart_${i}`;
    sig.add(m);
  }
  for (const name of ['Lens_Top28', 'Lens_MidRed', 'Lens_BotGrn']) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.1, 0.1), ledMat);
    m.name = name;
    assert.ok(BGRADE_DYNAMIC_KEEP.test(name), `keep regex matches ${name}`);
    sig.add(m);
  }
  const sRes = batchFurnitureProto('models/furniture/fu_signal_ped_rig.glb', sig, { enabled: true });
  assert.equal(sRes.skipped, false);
  assert.equal(sRes.beforeMeshes, 5);
  assert.equal(sRes.afterMeshes, 1);
  for (const name of ['Lens_Top28', 'Lens_MidRed', 'Lens_BotGrn']) {
    assert.ok(sig.getObjectByName(name), `${name} preserved`);
  }
});

test('batchFurnitureProto skips vehicles, respects enabled=false, and bgrade_interact.js wires bgopt', () => {
  const veh = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial();
  veh.add(new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), mat));
  veh.add(new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), mat));
  assert.equal(batchFurnitureProto('models/vehicles/veh_bus_dayun_b_grade.glb', veh, { enabled: true }).skipped, true);
  assert.equal(batchFurnitureProto('models/furniture/fu_bin_yuncheng_pbr_clean.glb', veh, { enabled: false }).skipped, true);

  const src = fs.readFileSync(path.join(ROOT, 'app/src/modules/bgrade_interact.js'), 'utf8');
  assert.match(src, /mergeGroupByMaterial/);
  assert.match(src, /batchFurnitureProto/);
  assert.match(src, /bgopt/);
});
