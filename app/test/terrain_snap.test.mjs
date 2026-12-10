import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as THREE from 'three';
import {
  blendN0Boundary,
  sampleFootprintMinY,
  computeSlopePose,
  computeSegmentSlope,
} from '../src/modules/terrain_snap.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const APP_ROOT = path.resolve(__dirname, '..');

test('blendN0Boundary smoothly interpolates 36m edge strip without discontinuity', () => {
  const extent = { x0: -800, x1: 2400, z0: -2200, z1: 1700 };
  assert.equal(blendN0Boundary(-805, 0, extent, 12, 4), 4);
  assert.equal(blendN0Boundary(-800, 0, extent, 12, 4), 4);
  assert.equal(blendN0Boundary(-782, 0, extent, 12, 4), 8); // Hermite midpoint s=0.5
  assert.equal(blendN0Boundary(-764, 0, extent, 12, 4), 12);
  assert.equal(blendN0Boundary(0, 0, extent, 12, 4), 12);
  assert.equal(blendN0Boundary(-782, 0, extent, 12, null), 12); // Null city tile fallback
});

test('sampleFootprintMinY picks minimum elevation across 5 footprint corners', () => {
  const tiltedGround = (x, z) => 10 + 0.1 * x - 0.05 * z;
  const minY = sampleFootprintMinY(tiltedGround, 0, 0, 0, 4.0, 2.0);
  // Corner (+4, +2) -> 10 + 0.4 - 0.1 = 10.3; (-4, +2) -> 10 - 0.4 - 0.1 = 9.5
  assert.ok(Math.abs(minY - 9.5) < 1e-6);
});

test('computeSlopePose matches Three.js YXZ Euler vehicle wheels to inclined road', () => {
  // Upward slope toward -Z: ground rises as z decreases
  const ground = (_x, z) => -0.1 * z;
  const yaw = 0; // glTF -Z points toward world -Z (uphill!)
  const pose = computeSlopePose(ground, 0, 0, yaw, 2.0, 1.0);
  assert.ok(pose.pitch > 0, `expected nose UP (+pitch) when uphill at -Z, got ${pose.pitch}`);
  assert.ok(Math.abs(pose.roll) < 1e-6);

  // Verify actual 3D rotated front wheel vertex lands on ground height
  const eu = new THREE.Euler(pose.pitch, yaw, pose.roll, 'YXZ');
  const frontWheel = new THREE.Vector3(0, 0, -2.0).applyEuler(eu);
  const rearWheel = new THREE.Vector3(0, 0, 2.0).applyEuler(eu);
  assert.ok(Math.abs((pose.y + frontWheel.y) - ground(frontWheel.x, frontWheel.z)) < 0.02);
  assert.ok(Math.abs((pose.y + rearWheel.y) - ground(rearWheel.x, rearWheel.z)) < 0.02);
});

test('computeSegmentSlope aligns +Z segment A->B onto 3D sloped ground', () => {
  const ground = (x, z) => 0.15 * x + 0.08 * z;
  const s = computeSegmentSlope(ground, 10, 20, 14, 23);
  assert.ok(s !== null);
  const eu = new THREE.Euler(s.pitch, s.yaw, 0, 'YXZ');
  const endVec = new THREE.Vector3(0, 0, s.slopeLen).applyEuler(eu);
  assert.ok(Math.abs(endVec.x - 4) < 1e-3);
  assert.ok(Math.abs(endVec.z - 3) < 1e-3);
  assert.ok(Math.abs((s.ya + endVec.y) - s.yb) < 1e-3);
});

test('master_plan_pack.json v2 has zero Zhonglou core clutter and includes gantries/bays', () => {
  const packPath = path.join(APP_ROOT, 'public', 'data', 'master_plan_pack.json');
  const pack = JSON.parse(fs.readFileSync(packPath, 'utf8'));
  assert.equal(pack.v, 2);
  assert.ok(Array.isArray(pack.road_names) && pack.road_names.length > 10);

  let gantries = 0;
  let busBays = 0;
  let taxiStands = 0;
  for (const c of Object.values(pack.cells || {})) {
    const checkZeroZhonglou = (arr, stride) => {
      if (!arr) return;
      for (let i = 0; i + stride - 1 < arr.length; i += stride) {
        const x = arr[i] * 0.1;
        const z = arr[i + 1] * 0.1;
        assert.ok(Math.hypot(x, z) >= 34.9, `unexpected item inside Zhonglou [0,0,35] at (${x}, ${z})`);
      }
    };
    checkZeroZhonglou(c.g, 6);
    checkZeroZhonglou(c.s, 3);
    checkZeroZhonglou(c.bs, 3);
    checkZeroZhonglou(c.b, 3);
    checkZeroZhonglou(c.lg, 3);
    checkZeroZhonglou(c.vb, 5);
    checkZeroZhonglou(c.vt, 5);
    if (c.g) gantries += c.g.length / 6;
    if (c.vb) busBays += c.vb.length / 5;
    if (c.vt) taxiStands += c.vt.length / 5;
  }
  assert.ok(gantries > 50, `expected >50 real arterial gantries, got ${gantries}`);
  assert.ok(busBays > 0, `expected >=1 real bus bay, got ${busBays}`);
  assert.ok(taxiStands > 10, `expected >10 real taxi stands, got ${taxiStands}`);
});
