import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildSuburbRoadGeometry } from '../src/core/suburb_roads.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const APP_DIR = path.resolve(__dirname, '..');

test('buildSuburbRoadGeometry supports 2D flat, 3D flat, and nested polylines with embankment skirts', () => {
  const flat2d = [
    { c: 'primary', w: 14, p: [0, 0, 40, 0, 80, 0] },
    { c: 'rail', w: 6, p: [0, 30, 50, 30] },
  ];
  const g1 = buildSuburbRoadGeometry(flat2d, { heightAt: () => 2.0, lift: 0.5, skirtDepth: 1.6, pointStride: 2 });
  assert.ok(g1.attributes.position.count > 0);
  assert.ok(g1.attributes.uv.count === g1.attributes.position.count);
  assert.ok(g1.attributes.aRoadMeta.count === g1.attributes.position.count);
  assert.equal(g1.userData.roadStats.segments, 3);
  assert.equal(g1.userData.roadStats.railSegs, 1);
  assert.equal(g1.userData.roadStats.skirtQuads, 6);

  // Verify no NaNs and kinds include road (0), rail (2), and skirt (3)
  const kinds = new Set();
  for (let i = 0; i < g1.attributes.position.count; i++) {
    assert.ok(Number.isFinite(g1.attributes.position.getX(i)));
    assert.ok(Number.isFinite(g1.attributes.position.getY(i)));
    assert.ok(Number.isFinite(g1.attributes.position.getZ(i)));
    kinds.add(g1.attributes.aRoadMeta.getY(i));
  }
  assert.ok(kinds.has(0));
  assert.ok(kinds.has(2));
  assert.ok(kinds.has(3));

  const flat3d = [{ c: 'secondary', w: 10, p: [0, 5, 0, 25, 6, 0] }];
  const g2 = buildSuburbRoadGeometry(flat3d, { originX: 100, originZ: -200, pointStride: 3, lift: 0.4, skirtDepth: 1.5 });
  assert.equal(g2.userData.roadStats.segments, 1);
  assert.ok(g2.attributes.position.getX(0) >= 99);
  assert.ok(g2.attributes.position.getZ(0) <= -194);

  const nested = [{ c: 'residential', w: 5, p: [[0, 0], [20, 0], [20, 20]] }];
  const g3 = buildSuburbRoadGeometry(nested, { heightAt: () => 0, lift: 0.3, skirtDepth: 1.2 });
  assert.equal(g3.userData.roadStats.segments, 2);
  assert.equal(g3.attributes.aRoadMeta.getY(0), 1);
});

test('cold-start trims: yctex procedural warm halo and hero outer defer at spawn', () => {
  const yctex = fs.readFileSync(path.join(APP_DIR, 'src/modules/yctex.js'), 'utf8');
  assert.match(yctex, /function makeWarmHaloTex\(/);
  assert.doesNotMatch(yctex, /yuncheng_weather_vfx_alpha_1024_v1\.webp/);

  const hero = fs.readFileSync(path.join(APP_DIR, 'src/modules/wave1_hero_buildings.js'), 'utf8');
  assert.match(hero, /coreRadius:\s*coldOpt\s*\?\s*180\s*:\s*1100/);
  assert.match(hero, /deferOuterAtSpawn/);
  assert.match(hero, /outerUnlocked/);
});

test('all-city road overhaul shaders and furniture hooks are wired', () => {
  const sm = fs.readFileSync(path.join(APP_DIR, 'src/core/suburb_materials.js'), 'utf8');
  assert.match(sm, /aRoadMeta/);
  assert.match(sm, /vSrMeta/);
  assert.match(sm, /suburb-road-v2/);

  const city = fs.readFileSync(path.join(APP_DIR, 'src/city.js'), 'utf8');
  assert.match(city, /inCw/);
  assert.match(city, /inStop/);
  assert.match(city, /vCityRut/);

  const stmark = fs.readFileSync(path.join(APP_DIR, 'src/stmark.js'), 'utf8');
  assert.match(stmark, /turnArrow/);
  assert.match(stmark, /diamond/);
  assert.match(stmark, /edgeLine/);

  const signs = fs.readFileSync(path.join(APP_DIR, 'src/modules/signs.js'), 'utf8');
  assert.match(signs, /GUIDE_LEGENDS/);
  assert.match(signs, /解放路 · 南风广场/);
  assert.match(signs, /medianBays/);
  assert.match(signs, /city-m3-manholes/);
});
