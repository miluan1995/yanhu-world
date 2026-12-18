import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import * as THREE from 'three';
import { clearGenericBoxes } from '../src/core/spot_registry.js';

const ROOT = path.resolve(import.meta.dirname, '..', '..');
const APP = path.join(ROOT, 'app');
const PUB = path.join(APP, 'public');

test('campus_atlas PBR WebPs exist, have valid RIFF/WEBP headers, and total <= 320 KB', () => {
  let total = 0;
  for (const suffix of ['c', 'n', 'mr']) {
    const p = path.join(PUB, 'tex', `campus_atlas_${suffix}.webp`);
    assert.ok(fs.existsSync(p), `Missing texture: ${p}`);
    const buf = fs.readFileSync(p);
    assert.equal(buf.subarray(0, 4).toString('ascii'), 'RIFF');
    assert.equal(buf.subarray(8, 12).toString('ascii'), 'WEBP');
    total += buf.length;
  }
  assert.ok(total <= 320 * 1024, `campus_atlas WebPs too large: ${total} bytes`);
});

test('s3campus.js wires campus_atlas with flipY=false and supports ?s3tex=0 fallback', () => {
  const src = fs.readFileSync(path.join(APP, 'src', 'modules', 's3campus.js'), 'utf8');
  assert.match(src, /campus_atlas_c\.webp/);
  assert.match(src, /campus_atlas_n\.webp/);
  assert.match(src, /campus_atlas_mr\.webp/);
  assert.match(src, /flipY\s*=\s*false/);
  assert.match(src, /s3tex/);
});

test('wave1_hero_buildings.js registers OBB clear zones for outer W4/W5/W7 heroes with ?outerclear=0 flag', () => {
  const src = fs.readFileSync(path.join(APP, 'src', 'modules', 'wave1_hero_buildings.js'), 'utf8');
  assert.match(src, /OUTER_HERO_BBOX/);
  assert.match(src, /\^\(W4\|W5\|W7\)_/);
  assert.match(src, /outerclear/);
});

test('LM10A_06_08 Salt Lake East Gate clears all saltlake/buildings.json vertices by >= 22 m', () => {
  const lm = JSON.parse(fs.readFileSync(path.join(PUB, 'data', 'lm10a_landmarks_placements.json'), 'utf8'));
  const slBlds = JSON.parse(fs.readFileSync(path.join(PUB, 'data', 'saltlake', 'buildings.json'), 'utf8')).b || [];
  const gate = lm.placements.find((p) => p.slot_id === 'LM10A_06_08');
  assert.ok(gate, 'Missing LM10A_06_08');
  let minD = 1e9;
  for (const b of slBlds) {
    for (const [bx, bz] of b.p || []) {
      const d = Math.hypot(gate.x - bx, gate.z - bz);
      if (d < minD) minD = d;
    }
  }
  assert.ok(minD >= 22.0, `Salt Lake East Gate too close to existing building: ${minD.toFixed(1)} m`);
});

function makeBoxMesh(name, boxes) {
  const positions = [];
  const indices = [];
  for (const [x0, x1, z0, z1, y0, y1] of boxes) {
    const base = positions.length / 3;
    const corners = [
      [x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1],
      [x0, y1, z0], [x1, y1, z0], [x1, y1, z1], [x0, y1, z1],
    ];
    for (const c of corners) positions.push(...c);
    const tris = [
      [0, 1, 5], [0, 5, 4], [1, 2, 6], [1, 6, 5],
      [2, 3, 7], [2, 7, 6], [3, 0, 4], [3, 4, 7],
      [4, 5, 6], [4, 6, 7],
    ];
    for (const [a, b, c] of tris) indices.push(base + a, base + b, base + c);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setIndex(indices);
  const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial());
  m.name = name;
  return m;
}

function countLiveTris(mesh, yMin = -Infinity) {
  const idx = mesh.geometry.index;
  const pos = mesh.geometry.attributes.position;
  let live = 0;
  for (let t = 0; t + 2 < idx.count; t += 3) {
    const a = idx.getX(t), b = idx.getX(t + 1), c = idx.getX(t + 2);
    if (a === b || b === c || a === c) continue;
    if (pos.getY(a) >= yMin) live++;
  }
  return live;
}

test('clearGenericBoxes atomically clears whole colliding building (wall + sibling roof) while keeping nearby buildings', () => {
  const tileGroup = new THREE.Group();
  // Building A at [0..20, 0..20], Neighbor B at [35..55, 0..20] (15m gap)
  const wallMesh = makeBoxMesh('city-l0', [
    [0, 20, 0, 20, 0, 10],
    [35, 55, 0, 20, 0, 10],
  ]);
  const roofMesh = makeBoxMesh('city-l0', [
    [0, 20, 0, 20, 10, 11],
    [35, 55, 0, 20, 10, 11],
  ]);
  tileGroup.add(wallMesh, roofMesh);

  // Zone only grazes east edge of Building A (around x=19, z=10)
  const cleared = clearGenericBoxes(tileGroup, [
    { id: 'test_whole_1', kind: 'city', cx: 24, cz: 10, hx: 6, hz: 6, rot: 0, wholeBuilding: true },
  ], THREE.Matrix4);

  assert.equal(cleared, 20, 'Expected all 10 wall + 10 roof triangles of Building A to be collapsed');
  assert.equal(countLiveTris(wallMesh), 10, 'Neighbor B wall triangles must remain intact');
  assert.equal(countLiveTris(roofMesh), 10, 'Neighbor B roof triangles must remain intact');
});

test('city.js notifies terrainOracle on LOD0/LOD1 tile load and main.js resnaps urlSpawnPos', () => {
  const citySrc = fs.readFileSync(path.join(APP, 'src', 'city.js'), 'utf8');
  const mainSrc = fs.readFileSync(path.join(APP, 'src', 'main.js'), 'utf8');
  assert.match(citySrc, /if\s*\(lod\s*<\s*2\)\s*window\.__yhTerrain\?\.notifyRegionReady\?\./);
  assert.match(mainSrc, /let\s+urlSpawnPos\s*=\s*null/);
  assert.match(mainSrc, /urlSpawnPos\s*=\s*\{\s*x:\s*pos\.x,\s*z:\s*pos\.z\s*\}/);
});

test('main.js freezes immutable n0Bounds for excludeBounds and saltlake.js registers saltlake_strip terrain source', () => {
  const mainSrc = fs.readFileSync(path.join(APP, 'src', 'main.js'), 'utf8');
  const slSrc = fs.readFileSync(path.join(APP, 'src', 'saltlake.js'), 'utf8');
  assert.match(mainSrc, /const\s+n0Bounds\s*=\s*Object\.freeze\(\{\s*\.\.\.world\.extent\s*\}\)/);
  assert.match(mainSrc, /excludeBounds:\s*n0Bounds/);
  assert.equal(/excludeBounds:\s*world\.extent/.test(mainSrc), false, 'Mutable world.extent must not be passed as excludeBounds');
  assert.match(slSrc, /registerSource\?\.\(\s*'saltlake_strip'/);
});
