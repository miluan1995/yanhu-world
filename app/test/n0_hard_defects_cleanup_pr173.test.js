import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as THREE from 'three';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '../..');
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

test('PR #173: isVillageOnSaltlakeApproach clears north approach boxes without touching z>2000 or PRNG order', () => {
  const slSrc = read('app/src/saltlake.js');
  const start = slSrc.indexOf('export function isVillageOnSaltlakeApproach(');
  const end = slSrc.indexOf('\n}', start) + 2;
  assert.ok(start >= 0 && end > start, 'isVillageOnSaltlakeApproach must be exported from saltlake.js');
  const fn = new Function(slSrc.slice(start, end).replace('export function isVillageOnSaltlakeApproach', 'return function isVillageOnSaltlakeApproach'))();

  // Exact offending village boxes blocking Salt Lake Ave north approach & gw_saltlake gantry
  assert.equal(fn(1304.7, 1404.5, 10.4, 8.1), true);
  assert.equal(fn(1332.4, 1408.2, 15.2, 10.0), true);
  assert.equal(fn(1327.3, 1438.4, 11.3, 10.9), true);
  assert.equal(fn(1239.0, 1292.9, 11.2, 11.5), true);

  // Strictly spare z > 1650 (all 9 Salt Lake Render Gate shots at z > 2000) and temple_noon
  assert.equal(fn(1946.4, 2565.3, 12, 12), false);
  assert.equal(fn(2024.6, 2514.7, 12, 12), false);
  assert.equal(fn(1600.0, 1850.0, 12, 12), false);
  assert.equal(fn(782.2, 866.0, 12, 12), false);

  // Verify zero-PRNG-drift collapse via M.makeScale(0, 0, 0) while preserving r() call order
  assert.match(slSrc, /M\.makeScale\(0,\s*0,\s*0\)/);
  assert.match(slSrc, /let x = r\(\), hx = PAL\[0\]\[0\];[\s\S]{0,220}isVillageOnSaltlakeApproach/);
});

test('PR #173: roads.js & stmark.js enable clampCenter for Yudu West while keeping Binhu West intact', () => {
  const rdSrc = read('app/src/roads.js');
  const smSrc = read('app/src/stmark.js');
  assert.match(rdSrc, /const isBinhuWestCrest = r\.id === 'way\/483338291';/);
  assert.match(rdSrc, /const isYuduWestCrest = r\.id === 'way\/804016833';/);
  assert.match(rdSrc, /const isCrestRoad = isBinhuWestCrest \|\| isYuduWestCrest;/);
  assert.match(smSrc, /const isBinhuWestCrest = r\.id === 'way\/483338291';/);
  assert.match(smSrc, /const isYuduWestCrest = r\.id === 'way\/804016833';/);
  assert.match(smSrc, /clampCenter = isBinhuWestCrest \|\| isYuduWestCrest;/);
});

test('PR #173: buildIntersectionCorners drops missing-leg ghost corners on northern T-junctions only', () => {
  const rdSrc = read('app/src/roads.js');
  const start = rdSrc.indexOf('export function buildIntersectionCorners(');
  const end = rdSrc.indexOf('\nexport function buildRoads(', start);
  assert.ok(start >= 0 && end > start);
  const buildIntersectionCorners = new Function('THREE', rdSrc.slice(start, end).replace('export function buildIntersectionCorners', 'return function buildIntersectionCorners'))(THREE);

  // Northern T-junction (z < -2200): road B terminates at junction, north side under IC05 viaduct also skipped (only south real corner remains)
  const northT = [
    { id: 'jf', n: '解放路', c: 'trunk', w: 24, p: [[-615, -2400], [-615, -2220]] },
    { id: 'gn', n: '工农西街', c: 'trunk', w: 12, p: [[-720, -2303], [-615, -2303]] },
  ];
  const resNorth = buildIntersectionCorners(northT, () => 4.8, { minCrossSin: 0.45, radius: 4.2 });
  assert.equal(resNorth.cornerArcs, 1, 'northern Gongnong T-junction must skip missing legs and north under-viaduct corner');

  // Same T-junction shape inside core (z > -2200) stays untouched (4 corners, protecting street_noon)
  const coreT = [
    { id: 'rm', n: '人民南路', c: 'trunk', w: 24, p: [[1000, -860], [1000, -660]] },
    { id: 'hq', n: '红旗东街', c: 'trunk', w: 12, p: [[900, -755], [1000, -755]] },
  ];
  const resCore = buildIntersectionCorners(coreT, () => 0.0, { minCrossSin: 0.45, radius: 4.2 });
  assert.equal(resCore.cornerArcs, 4, 'core intersections (z >= -2200) must stay untouched');
});

test('PR #173: viaduct bridge plaques add subtle night glow and N0 gantries cap night glow at 0.50', () => {
  const vdSrc = read('app/src/modules/viaducts.js');
  assert.match(vdSrc, /emissiveMap:\s*tex,\s*emissive:\s*0xd8ecff,\s*emissiveIntensity:\s*0\.06/);
  assert.match(vdSrc, /plaqueMats:\s*plaqueCache/);
  assert.match(vdSrc, /for \(const pm of mats\.plaqueMats\.values\(\)\) pm\.emissiveIntensity = 0\.06 \+ nVal \* 0\.34;/);

  const scSrc = read('app/src/modules/street_corridors.js');
  assert.match(scSrc, /emissive:\s*0xdceeff,\s*emissiveIntensity:\s*0\.06/);
  assert.match(scSrc, /for \(const gm of n0GantryPanelMats\) gm\.emissiveIntensity = 0\.06 \+ 0\.44 \* n;/);
});
