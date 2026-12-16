// look-3: horizon maps (src/modules/horizon.js) — flat ground sees the whole sky; a wall shadows the cells in front of it
import test from 'node:test';
import assert from 'node:assert/strict';
import { horizonMaps, packHorizon, HZ_DIRS } from '../src/modules/horizon.js';

test('flat plane: horizons at or below 0, sky-view factor 1, normals up', () => {
  const nx = 20, nz = 15, H = new Float32Array(nx * nz).fill(5);
  const { hz, nrm, svf } = horizonMaps(H, nx, nz, 30);
  for (let c = 0; c < nx * nz; c++) { assert.ok(Math.abs(svf[c] - 1) < 1e-6); assert.ok(Math.abs(nrm[3 * c + 1] - 1) < 1e-6); }
  for (const h of hz) assert.ok(h <= 1e-9);
});

test('a 300 m ridge to the east: horizon toward +x at a cell 600 m west is atan(300/600); svf < 1 there', () => {
  const nx = 40, nz = 5, H = new Float32Array(nx * nz);
  for (let i = 0; i < nz; i++) H[i * nx + 30] = 300;   // a wall 1 cell wide at j = 30
  const { hz, svf } = horizonMaps(H, nx, nz, 30), N = nx * nz, c = 2 * nx + 10, kE = HZ_DIRS.findIndex(([dx, dz]) => dx === 1 && dz === 0);
  assert.ok(Math.abs(hz[kE * N + c] - Math.atan(300 / 600)) < 2e-3);
  const kW = HZ_DIRS.findIndex(([dx, dz]) => dx === -1 && dz === 0); assert.ok(hz[kW * N + c] <= 0);
  assert.ok(svf[c] < 1 && svf[c] > 0.8);
  const p = packHorizon(horizonMaps(H, nx, nz, 30), N); assert.equal(p.A.length, 4 * N); assert.equal(p.C[4 * c + 3], 255);
});

test('convex hull: a nearer low bump does not hide a taller far ridge', () => {
  const nx = 50, nz = 1, H = new Float32Array(nx);
  H[12] = 60; H[40] = 1200;   // from cell 10: bump 2 cells away (45°), ridge 30 cells away (atan(1200/900) ≈ 53°)
  const { hz } = horizonMaps(H, nx, nz, 30), N = nx;
  assert.ok(Math.abs(hz[0 * N + 10] - Math.atan(1200 / 900)) < 2e-3);
});
