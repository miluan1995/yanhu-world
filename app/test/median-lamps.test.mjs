// a1b-defaults: one owner per median lamp row. With ?kitv=2 and the street kit on, kitv.js kitStreetLife places the median double
// lamps of the kit carriageways (红旗西/东街 pairs); signs.js cityStreetFurniture (m3all) must not place a second row there.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as THREE from 'three';

globalThis.window = globalThis.window || {};
globalThis.location = globalThis.location || { search: '' };
globalThis.requestAnimationFrame = globalThis.requestAnimationFrame || (() => 0);
const { cityStreetFurniture } = await import('../src/modules/signs.js');
const { kitMedianLampOwners, kitPlan, loadKitManifest } = await import('../src/modules/kitv.js');
const { geom } = await import('../src/streetkit.js');

const DATA = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'public', 'data');
const roads = JSON.parse(fs.readFileSync(path.join(DATA, 'roads.json'), 'utf8'));
// streets/streets.json is generated (tools/streets, deployed with the site, not in git): skip when this checkout has none
const STF = path.join(DATA, 'streets', 'streets.json'), HAVE = fs.existsSync(STF);
const stm = HAVE ? JSON.parse(fs.readFileSync(STF, 'utf8')) : { kit: [] };
const kitLay = new Map(stm.kit.filter(k => k.L && k.pair).map(k => [k.id, k]));
const flat = () => 0;

const m3Doubles = (owners) => { const g = new THREE.Group(); const { lampKit } = cityStreetFurniture(g, roads, flat, null, null, kitLay, null, owners);
  const id = [...lampKit.inst.keys()].find(k => /cobra/.test(k) && /double/.test(k)); return id ? lampKit.inst.get(id).map(([x, , z]) => [x, z]) : []; };
const near = (a, B, d) => B.some(([x, z]) => Math.hypot(x - a[0], z - a[1]) < d);

test('kitMedianLampOwners: kit ids only with the street manifest and ?kit != 0', { skip: !HAVE && 'no streets/streets.json' }, () => {
  assert.equal(kitMedianLampOwners(null, true), null);
  assert.equal(kitMedianLampOwners(stm, false), null);
  assert.deepEqual([...kitMedianLampOwners(stm, true)].sort(), stm.kit.map(k => k.id).sort());
});

test('median double lamps on the kit carriageways have one owner (kitv=2), m3all keeps them when the kit is off', { skip: !HAVE && 'no streets/streets.json' }, async () => {
  globalThis.fetch = async (u) => ({ ok: true, json: async () => JSON.parse(fs.readFileSync(path.join(DATA, 'kit.json'), 'utf8')) });
  await loadKitManifest('/');
  const kitD = [];
  for (const r of stm.kit) { const pts = geom.resample(r.p, 2), F = geom.frames(pts), Ly = geom.layout(r, pts.length);
    for (const [k, x, z] of kitPlan(r, pts, F, Ly).lamps) if (k === 'double') kitD.push([x, z]); }
  assert.ok(kitD.length > 10, `kit median lamps ${kitD.length}`);
  const before = m3Doubles(null), after = m3Doubles(kitMedianLampOwners(stm, true));
  const dupBefore = before.filter(p => near(p, kitD, 20)).length, dupAfter = after.filter(p => near(p, kitD, 20)).length;
  assert.ok(dupBefore > 10, `expected the old double row to be detectable, got ${dupBefore}`);
  assert.equal(dupAfter, 0, `m3all still places ${dupAfter} median doubles next to kit ones`);
  assert.equal(before.length - after.length, dupBefore, 'only the kit medians are dropped');
});
