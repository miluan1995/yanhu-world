import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as THREE from 'three';
import { collapseMeshTriangle } from '../src/modules/citylandmarks.js';
import { SPOTS } from '../src/core/spot_registry.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const APP_DIR = path.resolve(__dirname, '..');

test('PR #111: collapseMeshTriangle never underflows Uint16Array vertices to 6.7km spikes', () => {
  // 1. Indexed mesh: collapses via degenerate index, leaves position untouched
  const idx = new THREE.Uint16BufferAttribute([0, 1, 2], 1);
  const posIdx = new THREE.BufferAttribute(new Uint16Array([10, 50, 20, 30, 80, 40, 50, 60, 60]), 3);
  assert.equal(collapseMeshTriangle(idx, posIdx, 0, 0, 1, 2), 'idx');
  assert.equal(idx.getX(0), 0);
  assert.equal(idx.getX(1), 0);
  assert.equal(idx.getX(2), 0);
  for (let i = 0; i < 3; i++) {
    assert.ok(posIdx.getY(i) >= 0 && posIdx.getY(i) <= 100, 'indexed Y mutated');
  }

  // 2. Non-indexed Uint16 mesh: collapses vertices to i0 instead of writing -250
  const posNon = new THREE.BufferAttribute(new Uint16Array([10, 50, 20, 30, 80, 40, 50, 60, 60]), 3);
  assert.equal(collapseMeshTriangle(null, posNon, 0, 0, 1, 2), 'pos');
  assert.equal(posNon.getX(1), 10);
  assert.equal(posNon.getY(1), 50);
  assert.equal(posNon.getZ(1), 20);
  assert.equal(posNon.getY(2), 50);
  for (let i = 0; i < 3; i++) {
    assert.ok(posNon.getY(i) >= 0 && posNon.getY(i) <= 100, `uint16 Y underflowed: ${posNon.getY(i)}`);
  }

  // 3. Non-indexed Float32 mesh: still sinks cleanly to -250
  const posF = new THREE.BufferAttribute(new Float32Array([0, 10, 0, 5, 10, 0, 0, 10, 5]), 3);
  assert.equal(collapseMeshTriangle(null, posF, 0, 0, 1, 2), 'pos');
  assert.equal(posF.getY(0), -250);
  assert.equal(posF.getY(1), -250);
  assert.equal(posF.getY(2), -250);
});

test('PR #111: landmark clear zones cover museum, wanda, and northstation city-l0 blockers', () => {
  const mZone = SPOTS.museum.clearZones.find(z => z.id === 'museum_plaza');
  assert.ok(mZone && mZone.r >= 115 && mZone.wholeBuilding === true);

  const wZone = SPOTS.wanda.clearZones.find(z => z.id === 'wanda_plaza');
  assert.ok(wZone && wZone.wholeBuilding === true);

  const nCity = SPOTS.northstation.clearZones.find(z => z.id === 'northstation_plaza_city');
  assert.ok(nCity && nCity.kind === 'city' && nCity.wholeBuilding === true);
});

test('PR #111: ground4 covers gl==1.0 urban grey flats and building/roof/median upgrades are wired', () => {
  const g4 = fs.readFileSync(path.join(APP_DIR, 'src/modules/ground4.js'), 'utf8');
  assert.match(g4, /flatUrban/);
  assert.match(g4, /isGrassBg/);
  assert.match(g4, /isDarkRoad/);
  assert.match(g4, /g4Dapple/);
  assert.match(g4, /uPatch = g4n/);
  assert.match(g4, /uSlate/);
  assert.match(g4, /uMoss/);
  assert.match(g4, /midJoint/);
  assert.match(g4, /warmSoil/);

  const bk = fs.readFileSync(path.join(APP_DIR, 'src/bldgkit.js'), 'utf8');
  assert.match(bk, /granite podium base/);
  assert.match(bk, /podium cornice/);

  const roofs = fs.readFileSync(path.join(APP_DIR, 'src/roofs.js'), 'utf8');
  assert.match(roofs, /vRoofW\.xz/);
  assert.match(roofs, /rSeam/);

  const v10 = fs.readFileSync(path.join(APP_DIR, 'src/modules/v10estates.js'), 'utf8');
  assert.match(v10, /v10-polish-v1/);

  const sk = fs.readFileSync(path.join(APP_DIR, 'src/streetkit.js'), 'utf8');
  assert.match(sk, />= 0\.72/);
});
