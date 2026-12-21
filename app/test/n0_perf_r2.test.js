import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as THREE from 'three';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const APP_ROOT = path.resolve(__dirname, '..');

test('buildSurfaceTriIndex computes exact heights for sloped, indexed, overlapping triangles and skips vertical walls', async () => {
  const { buildSurfaceTriIndex } = await import('../src/core/surface_index.js');

  // Sloped quad (y = 0.1 * x + 2.0) + overlapping higher deck (y = 5.0) + vertical wall
  const g = new THREE.BufferGeometry();
  const verts = new Float32Array([
    0, 2.0, 0,   20, 4.0, 0,   20, 4.0, 20,   0, 2.0, 20, // sloped quad
    5, 5.0, 5,   15, 5.0, 5,   15, 5.0, 15,   // upper triangle
    0, 0.0, 0,   0, 10.0, 0,   20, 10.0, 0,   // vertical wall (must be skipped)
  ]);
  g.setAttribute('position', new THREE.BufferAttribute(verts, 3));
  g.setIndex([0, 1, 2, 0, 2, 3, 4, 5, 6, 7, 8, 9]);
  const mesh = new THREE.Mesh(g, new THREE.MeshBasicMaterial());
  mesh.position.set(100, 1, -50);
  mesh.updateMatrixWorld(true);

  const idx = buildSurfaceTriIndex(mesh, 8);
  assert.ok(idx, 'index should build');
  // Inside sloped quad only (world x=102, z=-40 -> local x=2, z=10 -> y = 1 + 0.1*2 + 2.0 = 3.2)
  const h1 = idx.sample(102, -40);
  assert.ok(h1 !== null && Math.abs(h1 - 3.2) < 1e-4, `expected 3.2, got ${h1}`);
  // Inside overlapping upper triangle (world x=112, z=-43 -> local x=12, z=7 -> y = 1 + 5.0 = 6.0)
  const h2 = idx.sample(112, -43);
  assert.ok(h2 !== null && Math.abs(h2 - 6.0) < 1e-4, `expected 6.0, got ${h2}`);
  // Outside bounds
  assert.equal(idx.sample(0, 0), null);
  assert.equal(idx.sample(130, -40), null);
});

test('shouldSkipPlanarMirror skips N0/V10 street views and preserves saltlake & aerial views', () => {
  const src = fs.readFileSync(path.join(APP_ROOT, 'src/saltlake.js'), 'utf8');
  const fnMatch = src.match(/export function shouldSkipPlanarMirror\([\s\S]*?\n\}/);
  assert.ok(fnMatch);
  // eslint-disable-next-line no-new-func
  const shouldSkipPlanarMirror = new Function(fnMatch[0].replace('export ', '') + '\nreturn shouldSkipPlanarMirror;')();

  assert.equal(shouldSkipPlanarMirror({ x: 242, y: 15, z: -148 }, true, true), true);
  assert.equal(shouldSkipPlanarMirror({ x: 2234, y: 5, z: -6118 }, true, true), true);
  assert.equal(shouldSkipPlanarMirror({ x: 1946, y: 6, z: 2565 }, false, true), false);
  assert.equal(shouldSkipPlanarMirror({ x: 242, y: 120, z: -148 }, true, true), false);
  assert.equal(shouldSkipPlanarMirror({ x: 242, y: 15, z: -148 }, true, false), false);
});

test('shouldRunLightProps skips daytime and enables night processing', async () => {
  const { shouldRunLightProps } = await import('../src/modules/lightpool.js');
  assert.equal(shouldRunLightProps({ lampN: 0, lampsLen: 500, now: 10000, lastAdd: 0, hasTimer: false, lpOpt: true }), false);
  assert.equal(shouldRunLightProps({ lampN: 0.5, lampsLen: 500, now: 10000, lastAdd: 0, hasTimer: false, lpOpt: true }), true);
  assert.equal(shouldRunLightProps({ lampN: 0, lampsLen: 500, now: 10000, lastAdd: 0, hasTimer: false, lpOpt: false }), true);
});

test('Round 2 perf invariants wired with rollback flags', () => {
  const mainSrc = fs.readFileSync(path.join(APP_ROOT, 'src/main.js'), 'utf8');
  assert.match(mainSrc, /buildSurfaceTriIndex/, 'main.js must use O(1) spatial surface index');
  assert.match(mainSrc, /surfidx/, 'main.js must keep ?surfidx=0 rollback');

  const bkSrc = fs.readFileSync(path.join(APP_ROOT, 'src/bldgkit.js'), 'utf8');
  assert.match(bkSrc, /im\.castShadow = Q\.get\('kitacsh'\) === '1'/, 'kit-ac castShadow default off');
  assert.match(bkSrc, /im\.userData\.noAO = true/, 'kit-ac skips GTAO prepass');

  const signsSrc = fs.readFileSync(path.join(APP_ROOT, 'src/modules/signs.js'), 'utf8');
  assert.match(signsSrc, /name: 'city-m3', chunk: 800/, 'city-m3 chunk widened to 800');

  const vehSrc = fs.readFileSync(path.join(APP_ROOT, 'src/veh/interact.js'), 'utf8');
  assert.match(vehSrc, /vehcull/, 'veh/interact.js supports ?vehcull=0 rollback');

  const bgSrc = fs.readFileSync(path.join(APP_ROOT, 'src/modules/bgrade_interact.js'), 'utf8');
  assert.match(bgSrc, /bgcull/, 'bgrade_interact.js supports ?bgcull=0 rollback');
  assert.match(bgSrc, /_SHARED_SIG_POLE_MAT/, 'bgrade_interact.js shares signal pole material');
});
