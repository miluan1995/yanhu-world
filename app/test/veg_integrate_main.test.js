import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

const ROOT = path.resolve(import.meta.dirname, '..', '..');

test('veg2_species_map.json and streetpits/v2map runtime wiring preserve n0Bounds terrain isolation', () => {
  const mapPath = path.join(ROOT, 'app/public/data/veg2_species_map.json');
  assert.equal(fs.existsSync(mapPath), true, 'missing veg2_species_map.json');
  const mapData = JSON.parse(fs.readFileSync(mapPath, 'utf8'));
  for (const key of ['pits', 'grid', 'wgrid', 'balls']) {
    assert.ok(key in mapData, `missing key in veg2_species_map.json: ${key}`);
  }

  const mainSrc = fs.readFileSync(path.join(ROOT, 'app/src/main.js'), 'utf8');
  assert.match(mainSrc, /excludeBounds:\s*n0Bounds/);
  assert.doesNotMatch(mainSrc, /<<<<<<<|=======|>>>>>>>/);
  assert.match(mainSrc, /streetpits\.js/);
  assert.match(mainSrc, /init\(scene,\s*\{\s*camera,\s*base:\s*BASE,\s*mats:\s*\{\s*wallMat,\s*roofMat\s*\},\s*renderer\s*\}/);

  const citySrc = fs.readFileSync(path.join(ROOT, 'app/src/city.js'), 'utf8');
  assert.doesNotMatch(citySrc, /<<<<<<<|=======|>>>>>>>/);
  assert.match(citySrc, /clearGenericBoxes/);
  assert.match(citySrc, /notifyRegionReady/);
  assert.match(citySrc, /setTileActive/);
  assert.match(citySrc, /tileSpeciesAt/);
});

test('v2map exports 7 Yuncheng species and deterministic water/zone classification rules', async () => {
  const { SPECIES7, tileSpecies } = await import('../src/modules/v2map.js');
  assert.equal(SPECIES7.length, 7);
  assert.equal(tileSpecies(1, 0.1), 4);   // park: 银杏
  assert.equal(tileSpecies(4, 0.5), 5);   // waterfront: 垂柳
  assert.equal(tileSpecies(5, 0.5), -1);  // in water: drop tree
});
