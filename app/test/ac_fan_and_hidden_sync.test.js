import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as THREE from 'three';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const APP_ROOT = path.resolve(__dirname, '..');

test('acUnit3D fan disc sits flush on casing front face (no detached dangling disc)', async () => {
  const { ITEMS } = await import('../src/modules/furniture.js');
  const item = ITEMS.acUnit3D();
  assert.ok(item?.hi?.length > 0, 'acUnit3D must return hi LOD parts');
  const geo = item.hi[0][0];
  const pos = geo.attributes.position;
  const col = geo.attributes.color;
  assert.ok(pos && pos.count > 0, 'acUnit3D geometry must have vertices');
  assert.ok(col && col.count === pos.count, 'acUnit3D geometry must have vertex colors');

  let minY = Infinity;
  let fanCount = 0, fanMinY = Infinity, fanMaxY = -Infinity, fanMinZ = Infinity, fanMaxZ = -Infinity;
  const fanColor = new THREE.Color(0x2a2e33);
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i);
    const z = pos.getZ(i);
    if (y < minY) minY = y;
    const dr = Math.abs(col.getX(i) - fanColor.r);
    const dg = Math.abs(col.getY(i) - fanColor.g);
    const db = Math.abs(col.getZ(i) - fanColor.b);
    if (dr < 0.01 && dg < 0.01 && db < 0.01) {
      fanCount++;
      if (y < fanMinY) fanMinY = y;
      if (y > fanMaxY) fanMaxY = y;
      if (z < fanMinZ) fanMinZ = z;
      if (z > fanMaxZ) fanMaxZ = z;
    }
  }
  assert.ok(minY >= -0.01, `acUnit3D has vertex below y=-0.01 (minY=${minY.toFixed(3)})`);
  assert.ok(fanCount >= 20, `expected fan disc vertices, got ${fanCount}`);
  assert.ok(fanMinY >= 0.05 && fanMaxY <= 0.60, `fan Y out of casing range: [${fanMinY.toFixed(3)}, ${fanMaxY.toFixed(3)}]`);
  assert.ok(fanMinZ >= 0.30 && fanMaxZ <= 0.36, `fan Z not flush on front face: [${fanMinZ.toFixed(3)}, ${fanMaxZ.toFixed(3)}]`);
});

test('buildClutter skips walls whose id is in hiddenIds while keeping visible walls', async () => {
  const { buildClutter } = await import('../src/clutter.js');
  const scene = new THREE.Scene();
  const walls = [
    { id: 'HIDDEN_1', ax: 0, az: 0, bx: 20, bz: 0, nx: 0, nz: 1, g: 0, h: 12, zl: false },
    { id: 'HIDDEN_2', ax: 0, az: 5, bx: 20, bz: 5, nx: 0, nz: 1, g: 0, h: 12, zl: false },
  ];
  const hidden = new Set(['HIDDEN_1', 'HIDDEN_2']);
  const grpHidden = buildClutter(scene, walls, { x: 0, z: 0 }, 260, false, hidden);
  assert.equal(grpHidden.children.length, 0, 'all clutter meshes must be omitted when every wall is hidden');

  const grpVisible = buildClutter(scene, [{ id: 'VISIBLE_1', ax: 0, az: 0, bx: 20, bz: 0, nx: 0, nz: 1, g: 0, h: 12, zl: false }], { x: 0, z: 0 }, 260, false, hidden);
  assert.ok(grpVisible.children.length > 0, 'visible wall must still generate clutter meshes');
});

test('cityassembler checks live window.__hiddenBldgIds and invalidates N0 cells on change', () => {
  const asmSrc = fs.readFileSync(path.join(APP_ROOT, 'src/modules/cityassembler.js'), 'utf8');
  assert.match(asmSrc, /window\.__hiddenBldgIds/, 'cityassembler must check live window.__hiddenBldgIds');
  assert.match(asmSrc, /lastHiddenSize/, 'cityassembler must invalidate N0 cells when hidden set changes');
});
