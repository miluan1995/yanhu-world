import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import * as THREE from 'three';
import { computeCommunityInnerHull, pointInPoly2D } from '../src/core/v10_hull.js';
import { registerClearZones, clearGenericBoxes } from '../src/core/spot_registry.js';

const ROOT = path.resolve(import.meta.dirname, '..', '..');

test('computeCommunityInnerHull returns inset convex hull for >=4 buildings and null otherwise', () => {
  assert.equal(computeCommunityInnerHull({ cx: 0, cz: 0, buildings: [{ dx: 0, dz: 0 }, { dx: 10, dz: 0 }] }), null);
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

test('real v10_estates_pack.json yields valid inner hulls for >=45 of 53 estates incl. v10c01/02/03', () => {
  const pack = JSON.parse(fs.readFileSync(path.join(ROOT, 'app/public/data/v10_estates_pack.json'), 'utf8'));
  const hulls = pack.communities.map((c) => [c.id, computeCommunityInnerHull(c, 2.0)]);
  const valid = hulls.filter(([, h]) => !!h);
  assert.ok(valid.length >= 45, `Expected >=45 valid hulls, got ${valid.length}`);
  const byId = new Map(hulls);
  for (const id of ['v10c01', 'v10c02', 'v10c03', 'v10c00']) {
    assert.ok(byId.get(id), `Missing hull for ${id}`);
  }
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
  assert.match(v10Src, /__v10HullCount/);

  const pvSrc = fs.readFileSync(path.join(ROOT, 'app/src/modules/parkveg.js'), 'utf8');
  assert.match(pvSrc, /inHuangjinExcl/);
  assert.match(pvSrc, /inWuzhouExcl/);
});
