import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const APP_DIR = path.resolve(__dirname, '..');
const PUB_DIR = path.join(APP_DIR, 'public');
const MOD_DIR = path.join(PUB_DIR, 'models', 's4_highrises');
const TEX_DIR = path.join(PUB_DIR, 'tex');

const ARCHS = ['curtain_tower', 'stonepaint_slab', 'tile_midrise', 'civic_brick'];
const N0_BOX = { x0: -819.63, x1: 2461.73, z0: -2297.62, z1: 1694.4 };

test('s4_highrises_pack.json is sanitized, valid, and strictly outer-district', () => {
  const pack = JSON.parse(fs.readFileSync(path.join(PUB_DIR, 'data', 's4_highrises_pack.json'), 'utf8'));
  assert.equal(pack.v, 3, `expected footprint-locked pack v3, got ${pack.v}`);
  assert.ok(Array.isArray(pack.items) && pack.items.length >= 150, `expected >= 150 real-footprint items, got ${pack.items?.length}`);
  const bannedKeys = new Set(['lat', 'lon', 'latitude', 'longitude', 'name', 'url', 'email', 'phone', 'address']);
  for (const it of pack.items) {
    for (const k of Object.keys(it)) {
      assert.ok(!bannedKeys.has(k.toLowerCase()), `banned key ${k} in ${it.id}`);
    }
    assert.ok(ARCHS.includes(it.arch), `invalid arch ${it.arch}`);
    assert.ok(Number.isFinite(it.x) && Number.isFinite(it.z) && Number.isFinite(it.rot));
    assert.ok(it.sx >= 0.55 && it.sx <= 1.80, `${it.id} sx ${it.sx} out of range`);
    assert.ok(it.sz >= 0.55 && it.sz <= 1.80, `${it.id} sz ${it.sz} out of range`);
    assert.ok(it.sy >= 0.60 && it.sy <= 1.80, `${it.id} sy ${it.sy} out of range`);
    const inN0 = it.x >= N0_BOX.x0 && it.x <= N0_BOX.x1 && it.z >= N0_BOX.z0 && it.z <= N0_BOX.z1;
    assert.ok(!inN0, `${it.id} inside N0 core box`);
    assert.ok(it.z <= 1450, `${it.id} inside saltlake band`);
  }
});

test('all 8 S4 GLBs (<= 500 KB) and 4 atlas WebP textures (<= 230 KB total) exist', () => {
  for (const a of ARCHS) {
    for (const lod of ['lod0', 'lod1']) {
      const f = path.join(MOD_DIR, `s4_hr_${a}_${lod}.glb`);
      assert.ok(fs.existsSync(f), `missing ${f}`);
      const sz = fs.statSync(f).size;
      assert.ok(sz > 1024 && sz <= 500 * 1024, `${f} size ${sz} out of budget`);
    }
  }
  const texFiles = ['s4_highrise_c.webp', 's4_highrise_n.webp', 's4_highrise_mr.webp', 's4_highrise_e.webp'];
  let total = 0;
  for (const tf of texFiles) {
    const f = path.join(TEX_DIR, tf);
    assert.ok(fs.existsSync(f), `missing ${f}`);
    total += fs.statSync(f).size;
  }
  assert.ok(total <= 230 * 1024, `atlas total ${total} bytes exceeds 230 KB`);
});

test('s4highrises.js follows repo license/perf invariants and is wired into main.js', () => {
  const src = fs.readFileSync(path.join(APP_DIR, 'src', 'modules', 's4highrises.js'), 'utf8');
  assert.match(src, /export const S4_ARCH_FILES/);
  assert.match(src, /export function initS4Highrises/);
  assert.match(src, /registerClearZones/);
  assert.match(src, /clearGenericBoxes/);
  assert.ok(!src.includes('three/examples/jsm/'), 'must not import three/examples/jsm/');
  assert.ok(!src.includes('THREE.Clock'), 'must not use THREE.Clock');

  const mainSrc = fs.readFileSync(path.join(APP_DIR, 'src', 'main.js'), 'utf8');
  assert.match(mainSrc, /_WANT_S4HR/);
  assert.match(mainSrc, /modules\/s4highrises\.js/);
  assert.match(mainSrc, /S4HighrisesRoot/);
  assert.match(mainSrc, /s4highrises\.update\(dt,\s*window\.__yhNight \|\| 0\)/);

  const citySrc = fs.readFileSync(path.join(APP_DIR, 'src', 'city.js'), 'utf8');
  assert.ok(citySrc.includes('city-l2-win'), 'city.js l2Mat must add procedural window grid');
  assert.ok(citySrc.includes("'s4_highrises'"), 'city.js notifyRegionReady must include s4_highrises');
});

test('clearGenericBoxes preserves 50 m horizontal city-l2 terrain triangles while collapsing vertical walls', async () => {
  const THREE = await import('three');
  const { clearGenericBoxes } = await import('../src/core/spot_registry.js');

  // Triangle 0: 50 m horizontal LOD2 terrain triangle centered inside clear zone
  // Triangle 1: vertical building wall triangle centered inside clear zone
  const pos = new Float32Array([
    -25, 10, -25,  25, 10, -25,  -25, 10, 25,
    -5, 10, 0,     5, 10, 0,     -5, 40, 0,
  ]);
  const idx = new Uint16Array([0, 1, 2, 3, 4, 5]);
  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geom.setIndex(new THREE.BufferAttribute(idx, 1));
  const mesh = new THREE.Mesh(geom, new THREE.MeshBasicMaterial());
  mesh.name = 'city-l2';
  const scene = new THREE.Scene();
  scene.add(mesh);

  const cleared = clearGenericBoxes(scene, [{ id: 'test_s4', kind: 'city', cx: 0, cz: 0, r: 40 }], THREE.Matrix4);
  assert.equal(cleared, 1, `expected only vertical wall tri collapsed, got ${cleared}`);
  // Terrain triangle untouched: [0, 1, 2]
  assert.equal(geom.index.getX(0), 0);
  assert.equal(geom.index.getX(1), 1);
  assert.equal(geom.index.getX(2), 2);
  // Wall triangle collapsed: [3, 3, 3]
  assert.equal(geom.index.getX(3), 3);
  assert.equal(geom.index.getX(4), 3);
  assert.equal(geom.index.getX(5), 3);
});
