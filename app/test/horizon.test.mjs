// look-3: horizon maps (src/modules/horizon.js) — flat ground sees the whole sky; a wall shadows the cells in front of it
import test from 'node:test';
import assert from 'node:assert/strict';
import { horizonMaps, packHorizon, HZ_DIRS, flowAccum } from '../src/modules/horizon.js';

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

test('look-4 flow accumulation: a V valley collects its slopes, crests get 1', () => {
  const nx = 21, nz = 30, H = new Float32Array(nx * nz);
  for (let i = 0; i < nz; i++) for (let j = 0; j < nx; j++) H[i * nx + j] = Math.abs(j - 10) * 10 + (nz - i) * 2;   // valley along j = 10, falling toward +i
  const acc = flowAccum(H, nx, nz);
  assert.equal(acc[0 * nx + 0], 1);                                  // upper corner: a divide
  assert.ok(acc[(nz - 1) * nx + 10] > nx * nz * 0.9);                // the outlet drains (almost) everything
  const p = packHorizon(horizonMaps(H, nx, nz, 30), nx * nz, acc);
  assert.equal(p.C[3], 0); assert.ok(p.C[4 * ((nz - 1) * nx + 10) + 3] > 120);
});
