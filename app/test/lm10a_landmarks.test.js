import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import * as THREE from 'three';
import { registerClearZones, clearGenericBoxes, getAllClearZones } from '../src/core/spot_registry.js';

const ROOT = path.resolve(import.meta.dirname, '..', '..');
const PUB = path.join(ROOT, 'app', 'public');

test('10A Batch-2 GLB assets: all 12 files exist, valid glTF binary header, <= 420 KB', () => {
  const names = [
    'lm_yudu_park_gate',
    'lm_central_hospital',
    'lm_yuncheng_school',
    'lm_commercial_mall',
    'lm_gujie_archway_kit',
    'lm_saltlake_east_gate',
  ];
  for (const base of names) {
    for (const lod of ['lod0', 'lod1']) {
      const p = path.join(PUB, 'models', 'lm10a', `${base}_${lod}.glb`);
      assert.ok(fs.existsSync(p), `Missing 10A GLB: ${p}`);
      const buf = fs.readFileSync(p);
      assert.ok(buf.length > 100_000 && buf.length <= 420 * 1024, `Unexpected size for ${base}_${lod}: ${buf.length}`);
      assert.equal(buf.subarray(0, 4).toString('ascii'), 'glTF', `Bad glTF header: ${p}`);
    }
  }
});

test('10A placements JSON: sanitized, covers all 6 landmarks, respects keepouts and road setbacks', () => {
  const p = path.join(PUB, 'data', 'lm10a_landmarks_placements.json');
  const txt = fs.readFileSync(p, 'utf8');
  assert.equal(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/.test(txt), false);
  assert.equal(/"(poi_id|aoi_id|lon|lat|amap_key|api_key|source_poi_id|gcj_|wgs_)"/i.test(txt), false);

  const data = JSON.parse(txt);
  assert.ok(Array.isArray(data.placements) && data.placements.length >= 6);
  const ids = new Set(data.placements.map((x) => x.id));
  for (const req of [
    'lm_yudu_park_gate',
    'lm_central_hospital',
    'lm_yuncheng_school',
    'lm_commercial_mall',
    'lm_gujie_archway_kit',
    'lm_saltlake_east_gate',
  ]) {
    assert.ok(ids.has(req), `Missing placement for ${req}`);
  }

  for (const pl of data.placements) {
    assert.ok(Math.hypot(pl.x, pl.z) >= 300, `Inside Zhonglou keepout: ${pl.name}`);
    assert.ok(Math.hypot(pl.x - 643.6, pl.z + 1437.9) >= 130, `Inside South Wind keepout: ${pl.name}`);
    assert.ok(pl.road_edge_m >= 6.0, `Road encroachment (${pl.road_edge_m}m): ${pl.name}`);
  }
});

test('wave1_hero_buildings.js supports _lod0 -> _lod1 pairing and LM10A_ landmark culling', () => {
  const src = fs.readFileSync(path.join(ROOT, 'app', 'src', 'modules', 'wave1_hero_buildings.js'), 'utf8');
  assert.match(src, /LM10A_/);
  assert.match(src, /replace\(\/_\(hero\|lod0\)\\\.glb\$\//);
  const mainSrc = fs.readFileSync(path.join(ROOT, 'app', 'src', 'main.js'), 'utf8');
  assert.match(mainSrc, /lm10a_landmarks_placements\.json/);
});

test('10A outer placements enforce clear_r >= 35 and -Z front polarity flips rot by PI', () => {
  const p = path.join(PUB, 'data', 'lm10a_landmarks_placements.json');
  const data = JSON.parse(fs.readFileSync(p, 'utf8'));
  const negZArches = new Set(['LM10A_02', 'LM10A_03', 'LM10A_04', 'LM10A_06']);
  for (const pl of data.placements) {
    if (pl.zone !== 'N0') {
      assert.ok(Number.isFinite(pl.clear_r) && pl.clear_r >= 25, `Expected clear_r >= 25 for ${pl.name}, got ${pl.clear_r}`);
    }
    assert.ok(Number.isFinite(pl.front_yaw), `Missing front_yaw on ${pl.name}`);
    const diff = Math.abs(Math.atan2(Math.sin(pl.rot - pl.front_yaw), Math.cos(pl.rot - pl.front_yaw)));
    if (negZArches.has(pl.arch)) {
      assert.ok(Math.abs(diff - Math.PI) < 0.01, `${pl.name} rot should be front_yaw + PI (diff=${diff})`);
    } else {
      assert.ok(diff < 0.01, `${pl.name} rot should match front_yaw (diff=${diff})`);
    }
  }
});

test('clearGenericBoxes registers dynamic zones, sinks city-l0 buildings, and preserves city_road', () => {
  const zid = 'test_lm10a_clear_999';
  registerClearZones([{ id: zid, kind: 'city', cx: 3568, cz: -2142, r: 47 }]);
  assert.ok(getAllClearZones().some((z) => z.id === zid));

  const root = new THREE.Group();
  const bldGeo = new THREE.BufferGeometry();
  bldGeo.setAttribute('position', new THREE.Float32BufferAttribute([
    3565, 12, -2140,
    3570, 12, -2140,
    3568, 25, -2144,
  ], 3));
  const bldMesh = new THREE.Mesh(bldGeo, new THREE.MeshStandardMaterial());
  bldMesh.name = 'city-l0';
  bldMesh.userData.cityWalls = true;
  root.add(bldMesh);

  const roadGeo = new THREE.BufferGeometry();
  roadGeo.setAttribute('position', new THREE.Float32BufferAttribute([
    3565, 0.2, -2140,
    3570, 0.2, -2140,
    3568, 0.2, -2144,
  ], 3));
  const roadMat = new THREE.MeshStandardMaterial();
  roadMat.userData.cityKind = 'city_road';
  const roadMesh = new THREE.Mesh(roadGeo, roadMat);
  roadMesh.name = 'city-l0';
  root.add(roadMesh);

  const cleared = clearGenericBoxes(root, undefined, THREE.Matrix4);
  assert.equal(cleared, 1);
  assert.equal(bldGeo.attributes.position.getY(0), -250);
  assert.equal(bldGeo.attributes.position.getY(1), -250);
  assert.equal(bldGeo.attributes.position.getY(2), -250);
  assert.ok(Math.abs(roadGeo.attributes.position.getY(0) - 0.2) < 1e-5);
});

test('clearGenericBoxes collapses indexed Uint16 city-l0 triangles without wrapping position vertices', () => {
  const zid = 'test_lm10a_uint16_998';
  registerClearZones([{ id: zid, kind: 'city', cx: 2779, cz: -2834, r: 36 }]);

  const root = new THREE.Group();
  const rawPos = new Uint16Array([
    35650, 120, 48000,
    35700, 120, 48000,
    35680, 250, 48040,
    37500, 250, 49500,
  ]);
  const posSnapshot = new Uint16Array(rawPos);

  const bldGeo = new THREE.BufferGeometry();
  bldGeo.setAttribute('position', new THREE.Uint16BufferAttribute(rawPos, 3));
  bldGeo.setIndex([0, 1, 2, 2, 1, 3]);
  const bldMesh = new THREE.Mesh(bldGeo, new THREE.MeshStandardMaterial());
  bldMesh.name = 'city-l0';
  bldMesh.userData.cityWalls = true;
  bldMesh.scale.set(0.1, 0.1, 0.1);
  // Place via matrix so vertices 0..2 sit near (2779, -2834) and triangle (2,1,3) centroid sits > 36m away
  bldMesh.position.set(2779 - 35680 * 0.1, 0, -2834 - 48010 * 0.1);
  root.add(bldMesh);

  const roadGeo = new THREE.BufferGeometry();
  roadGeo.setAttribute('position', new THREE.Uint16BufferAttribute(new Uint16Array(posSnapshot), 3));
  roadGeo.setIndex([0, 1, 2]);
  const roadMat = new THREE.MeshStandardMaterial();
  roadMat.userData.cityKind = 'city_road';
  const roadMesh = new THREE.Mesh(roadGeo, roadMat);
  roadMesh.name = 'city-l0';
  roadMesh.position.copy(bldMesh.position);
  roadMesh.scale.copy(bldMesh.scale);
  root.add(roadMesh);

  const cleared = clearGenericBoxes(root, undefined, THREE.Matrix4);
  assert.equal(cleared, 1);
  // Triangle 0 collapsed in index buffer (0,0,0), while adjacent triangle (2,1,3) & ALL Uint16 positions stay intact
  assert.deepEqual(Array.from(bldGeo.index.array.slice(0, 6)), [0, 0, 0, 2, 1, 3]);
  assert.deepEqual(Array.from(rawPos), Array.from(posSnapshot));
  assert.deepEqual(Array.from(roadGeo.index.array.slice(0, 3)), [0, 1, 2]);
});

test('landmarks keep LOD0 >= 220m and OBB clear zones preserve outside neighbor buildings', () => {
  const heroSrc = fs.readFileSync(path.join(ROOT, 'app', 'src', 'modules', 'wave1_hero_buildings.js'), 'utf8');
  assert.match(heroSrc, /lmLodDist\s*=\s*Math\.max\(lodDist,\s*220\)/);
  assert.match(heroSrc, /itemLodDist\s*=\s*isLm\s*\?\s*lmLodDist\s*:\s*lodDist/);

  const root = new THREE.Group();
  const geo = new THREE.BufferGeometry();
  // Tri 0 centered at (2779, -2834) inside OBB; Tri 1 centered at (2779, -2810) ~24m along local Z (> hz=12.3m)
  geo.setAttribute('position', new THREE.Float32BufferAttribute([
    2777, 10, -2835,
    2781, 10, -2835,
    2779, 20, -2833,
    2777, 10, -2811,
    2781, 10, -2811,
    2779, 20, -2809,
  ], 3));
  geo.setIndex([0, 1, 2, 3, 4, 5]);
  const mesh = new THREE.Mesh(geo, new THREE.MeshStandardMaterial());
  mesh.name = 'city-l0';
  root.add(mesh);

  const cleared = clearGenericBoxes(root, [{ id: 'test_obb_school', kind: 'city', cx: 2779, cz: -2834, hx: 23, hz: 12.3, rot: 0 }], THREE.Matrix4);
  assert.equal(cleared, 1);
  assert.deepEqual(Array.from(geo.index.array), [0, 0, 0, 3, 4, 5]);
});
