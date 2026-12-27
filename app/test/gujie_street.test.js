// 盬街街面 (modules/gujie.js): layout invariants on the real roads data
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import * as THREE from 'three';
import { gujieLayout, gujieKeepout, makeFrontageSweep, lotRect, polysOverlap } from '../src/modules/gujie.js';

const J = (f) => JSON.parse(fs.readFileSync(fileURLToPath(new URL('../public/data/' + f, import.meta.url)), 'utf8'));
const roads = J('roads.json');
const keepouts = [...J('lm10a_landmarks_placements.json').placements.map((p) => ({ x: p.x, z: p.z, r: 12 })),
  ...J('wave7_landmark_placements.json').placements.map((p) => ({ x: p.x, z: p.z, r: 8 }))];
const L = gujieLayout(roads, keepouts);

test('both sides of 盬街 get a continuous row and the stage sits on it', () => {
  for (const side of [1, -1]) assert.ok(L.lots.filter((l) => l.side === side).length >= 45, `side ${side}`);
  assert.ok(L.stage, 'stage placed');
});

test('lots do not overlap each other, the stage, the 钟楼 square or the walking line', () => {
  const all = [...L.lots, L.stage];
  const rects = all.map((l) => lotRect(l, -0.1));
  for (let i = 0; i < rects.length; i++) for (let j = i + 1; j < rects.length; j++) assert.ok(!polysOverlap(rects[i], rects[j]), `${i} x ${j}`);
  for (const r of rects) for (const [x, z] of r) assert.ok(Math.hypot(x, z) > 40, 'square stays open');
  for (let i = 0; i + 1 < L.line.length; i++) {
    const [ax, az] = L.line[i], [bx, bz] = L.line[i + 1];
    for (let t = 0; t <= 1; t += 0.02) {
      const x = ax + (bx - ax) * t, z = az + (bz - az) * t;
      for (const r of rects) assert.ok(!polysOverlap(r, [[x - 3, z - 3], [x + 3, z - 3], [x + 3, z + 3], [x - 3, z + 3]]), 'street stays walkable');
    }
  }
});

test('keepout covers the frontage and leaves the square and the rest of the city alone', () => {
  const clear = gujieKeepout(L);
  const l = L.lots[L.lots.length >> 1];
  assert.equal(clear(l.x, l.z), true);
  assert.equal(clear(10, 10), false);
  assert.equal(clear(2000, 2000), false);
});

test('layout is deterministic', () => {
  assert.deepEqual(gujieLayout(roads, keepouts).lots, L.lots);
});

test('盬街: the sweep removes instanced props standing inside a shopfront and leaves the rest', () => {
  const lot = L.lots[10];
  const inside = [lot.x - Math.sin(lot.rot) * 3, lot.z - Math.cos(lot.rot) * 3];   // 3 m behind the facade
  const spots = [inside, [60, 158], [2000, 2000]];                                 // mid-street, far away
  const mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 4, 1), new THREE.MeshBasicMaterial(), spots.length);
  spots.forEach(([x, z], i) => mesh.setMatrixAt(i, new THREE.Matrix4().makeTranslation(x, 2, z)));
  const scene = new THREE.Scene(); scene.add(mesh);
  const sweep = makeFrontageSweep(scene, L, null);
  const scaleOf = (i) => { const m = new THREE.Matrix4(); mesh.getMatrixAt(i, m); return m.getMaxScaleOnAxis(); };
  sweep();
  assert.deepEqual([0, 1, 2].map(scaleOf), [0, 1, 1]);
});

test('盬街: every texture the module asks for is in the repo', () => {
  const src = fs.readFileSync(fileURLToPath(new URL('../src/modules/gujie.js', import.meta.url)), 'utf8');
  const files = src.match(/'tex\/[^']+'/g).map((s) => s.slice(1, -1));
  assert.ok(files.length >= 4);
  for (const f of files) assert.ok(fs.existsSync(fileURLToPath(new URL('../public/' + f, import.meta.url))), f);
});

test('no traffic route runs on 盬街 (pedestrian street), even with the planned road width applied', async () => {
  const { selectCoreTrafficTracks } = await import('../src/modules/core_traffic.js');
  const tracks = selectCoreTrafficTracks([
    { id: 'g', n: '盬街', c: 'gujie', w: 14, pw: 14, p: [[0, 0], [0, 800]] },
    { id: 'a', n: '红旗西街', c: 'primary', w: 20, p: [[0, 0], [800, 0]] },
  ]);
  assert.deepEqual([...new Set(tracks.map((t) => t.name))], ['红旗西街']);
});

test('the north archway straddles 盬街 and only its pillars collide', async () => {
  const fs = await import('node:fs');
  const { paifangColliders } = await import('../src/modules/gujie.js');
  const root = new URL('../public/data/', import.meta.url);
  const J = (f) => JSON.parse(fs.readFileSync(new URL(f, root)));
  const pl = J('wave7_landmark_placements.json').placements.find((p) => p.slot_id === 'W7_02_GUJIE_NORTH');
  const line = J('roads.json').find((r) => r.c === 'gujie').p;
  const off = (x, z) => Math.min(...line.slice(1).map((b, i) => {
    const a = line[i], dx = b[0] - a[0], dz = b[1] - a[1];
    const t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz)));
    return Math.hypot(x - a[0] - t * dx, z - a[1] - t * dz);
  }));
  assert.ok(off(pl.x, pl.z) < 0.5, 'archway centre is not on the street centre line');
  const recs = paifangColliders(pl, 0);
  assert.equal(recs.length, 4);
  for (const r of recs) for (const [x, z] of r.p) assert.ok(off(x, z) > 2 && off(x, z) < 8, `pillar corner ${off(x, z).toFixed(1)} m from the centre line`);
});
