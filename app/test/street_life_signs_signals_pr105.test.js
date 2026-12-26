import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as THREE from 'three';
import { extractNamedIntersections, signF } from '../src/modules/signs.js';
import { selectStreetLifeSlots } from '../src/modules/street_life.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const APP_DIR = path.resolve(__dirname, '..');

test('extractNamedIntersections extracts real Yuncheng arterial intersections with directional legends', () => {
  const raw = JSON.parse(fs.readFileSync(path.join(APP_DIR, 'public/data/roads.json'), 'utf8'));
  const roads = Array.isArray(raw) ? raw : raw.roads;
  const inters = extractNamedIntersections(roads, { minCrossSin: 0.42, dedupeDist: 52 });
  assert.ok(inters.length >= 12, `expected >= 12 intersections, got ${inters.length}`);

  const hasJiefangHongqi = inters.some(
    (c) => [...c.names].some(n => n.includes('红旗')) && [...c.names].some(n => n.includes('解放') || n.includes('红旗东') || n.includes('红旗西'))
  );
  const hasRenminHedong = inters.some(
    (c) => [...c.names].some(n => n.includes('人民')) && [...c.names].some(n => n.includes('河东'))
  );
  assert.ok(hasJiefangHongqi, 'missing Hongqi intersection');
  assert.ok(hasRenminHedong, 'missing Renmin x Hedong intersection');
  for (const c of inters) {
    assert.ok(c.approaches.length >= 2);
    for (const ap of c.approaches) {
      assert.ok(typeof ap.straightName === 'string' && ap.straightName.length > 0);
    }
  }
});

test('signF with faceTraffic:true faces incoming traffic (-tx, -tz) with dot > 0.99', () => {
  const item = signF('dyn_guide_0', { arm: 6.0, clr: 5.5, faceTraffic: true });
  const faceGeo = item.hi[0][0];
  faceGeo.computeVertexNormals();
  const localN = new THREE.Vector3(
    faceGeo.attributes.normal.getX(0),
    faceGeo.attributes.normal.getY(0),
    faceGeo.attributes.normal.getZ(0)
  );

  for (const [tx, tz] of [[1, 0], [0, 1], [-0.6, 0.8], [0.707, -0.707]]) {
    const L = Math.hypot(tx, tz);
    const ux = tx / L, uz = tz / L;
    const rx = -uz, rz = ux;
    const rotY = Math.atan2(-rz, rx);
    const worldN = localN.clone().applyAxisAngle(new THREE.Vector3(0, 1, 0), rotY);
    const incoming = new THREE.Vector3(-ux, 0, -uz);
    const dot = worldN.dot(incoming);
    assert.ok(dot > 0.99, `expected sign to face incoming traffic, dot=${dot}`);
  }
});

test('buildIntersectionCorners generates rounded aprons, curved kerbs, and yellow tactile ramps without NaN', () => {
  const src = fs.readFileSync(path.join(APP_DIR, 'src/roads.js'), 'utf8');
  const start = src.indexOf('export function buildIntersectionCorners(');
  const end = src.indexOf('export function buildRoads(');
  assert.ok(start >= 0 && end > start, 'buildIntersectionCorners must be exported from roads.js');
  const fnSrc = src.slice(start, end).replace('export function buildIntersectionCorners', 'return function buildIntersectionCorners');
  const buildIntersectionCorners = new Function('THREE', fnSrc)(THREE);

  const roads = [
    { id: 'a', n: '解放路', c: 'primary', w: 16, p: [[0, -100], [0, 100]] },
    { id: 'b', n: '红旗东街', c: 'primary', w: 14, p: [[-100, 0], [100, 0]] },
  ];
  const res = buildIntersectionCorners(roads, () => 0.5, { minCrossSin: 0.45, radius: 4.2 });
  assert.equal(res.cornerArcs, 4);
  assert.equal(res.walkGeos.length, 4);
  assert.equal(res.kerbGeos.length, 4);
  assert.equal(res.tactileGeos.length, 4);
  for (const g of [...res.walkGeos, ...res.kerbGeos, ...res.tactileGeos]) {
    for (let i = 0; i < g.attributes.position.count; i++) {
      assert.ok(Number.isFinite(g.attributes.position.getX(i)));
      assert.ok(Number.isFinite(g.attributes.position.getY(i)));
      assert.ok(Number.isFinite(g.attributes.position.getZ(i)));
    }
  }
});

test('selectStreetLifeSlots populates cars, shared bikes, and bins while clearing Zhonglou core', () => {
  const raw = JSON.parse(fs.readFileSync(path.join(APP_DIR, 'public/data/roads.json'), 'utf8'));
  const roads = Array.isArray(raw) ? raw : raw.roads;
  const slots = selectStreetLifeSlots({ roads, heightAt: () => 0 });
  assert.ok(slots.cars.length >= 20, `expected >= 20 parked cars, got ${slots.cars.length}`);
  assert.ok(slots.bikeRacks.length >= 8, `expected >= 8 bike racks, got ${slots.bikeRacks.length}`);
  assert.ok(slots.bins.length >= 10, `expected >= 10 bins, got ${slots.bins.length}`);
  for (const c of slots.cars) {
    assert.ok(Math.hypot(c.x, c.z) >= 125, 'parked car entered Zhonglou core');
  }
  for (const r of slots.bikeRacks) {
    assert.ok(Math.hypot(r.x, r.z) >= 125, 'bike rack entered Zhonglou core');
  }
});

test('urban_lot_infill densification and outerfurniture signal/sign hooks are wired', () => {
  const infill = fs.readFileSync(path.join(APP_DIR, 'src/modules/urban_lot_infill.js'), 'utf8');
  assert.match(infill, /GRID_STEP\s*=\s*22/);
  assert.match(infill, /maxLots\s*=\s*340/);
  assert.match(infill, /urban_lots_cars_body/);

  const outer = fs.readFileSync(path.join(APP_DIR, 'src/modules/outerfurniture.js'), 'utf8');
  assert.match(outer, /registerSigns/);
  assert.match(outer, /createDynamicGuideTex/);
  assert.match(outer, /guideSigns/);

  const main = fs.readFileSync(path.join(APP_DIR, 'src/main.js'), 'utf8');
  assert.match(main, /initStreetLife/);
});
