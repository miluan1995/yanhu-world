import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { lampPoolStrength } from '../src/modules/lightpool.js';
import { computeCenterLampPoolParams } from '../src/modules/outer_corridors.js';

const ROOT = path.resolve(import.meta.dirname, '..', '..');
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

test('PR #183: lightpool ground pool reflectance calibrated without touching wall washes or prop strength', () => {
  assert.equal(lampPoolStrength(true), 0.13);
  assert.equal(lampPoolStrength(false), 0.12);
  assert.ok(lampPoolStrength(true) > lampPoolStrength(false));

  const lpSrc = read('app/src/modules/lightpool.js');
  assert.match(lpSrc, /if \( vIsWall > 0\.5 \) \{\s*float ew = max\( 1\.0 - r2, 0\.0 \);\s*f = 0\.42 \* pow/);
  assert.match(lpSrc, /\} else \{\s*f \*= 0\.45;\s*\}/);
  assert.match(lpSrc, /const PROP_STRENGTH = 0\.12/);
});

test('PR #183: outer_corridors normalizes lamp-pool k and enables night retroreflective yellowLine', () => {
  const narrow = computeCenterLampPoolParams(12.0);
  const wide = computeCenterLampPoolParams(20.4);
  assert.equal(narrow.cPoolK, 0.95);
  assert.equal(wide.cPoolK, 1.05);
  assert.ok(narrow.cPoolK <= 1.1 && wide.cPoolK <= 1.1);
  assert.equal(narrow.cPoolH, 11.2);
  assert.equal(wide.cPoolH, 12.8);

  const ocSrc = read('app/src/modules/outer_corridors.js');
  assert.match(ocSrc, /const poolK = wide \? 1\.0 : 0\.92;/);
  assert.match(ocSrc, /yellowLine: new THREE\.MeshStandardMaterial\(\{ color: 0xdeb238, emissive: 0xdeb238, emissiveIntensity: 0/);
  assert.match(ocSrc, /\{\s*mat:\s*mats\.yellowLine,\s*maxI:\s*0\.28\s*\}/);
});

test('PR #183: city.js and stmark.js gate night marking retroreflectivity strictly on LAMPN > 0', () => {
  const citySrc = read('app/src/city.js');
  assert.match(citySrc, /import \{ LAMPN \} from '\.\/modules\/lightpool\.js';/);
  assert.match(citySrc, /sh\.uniforms\.uCityLampN = LAMPN;/);
  assert.match(citySrc, /if \(uCityLampN > 0\.0\) totalEmissiveRadiance \+= vCityMarkEm \* uCityLampN;/);
  assert.match(citySrc, /road\.userData\.hookKey\s*=\s*'city-road-st'/);

  const stSrc = read('app/src/stmark.js');
  assert.match(stSrc, /import \{ LAMPN \} from '\.\/modules\/lightpool\.js';/);
  assert.match(stSrc, /s\.uniforms\.uMkLampN = LAMPN;/);
  assert.match(stSrc, /if \(uMkLampN > 0\.0\) totalEmissiveRadiance \+= diffuseColor\.rgb \* \(0\.45 \* uMkLampN\);/);
  assert.match(stSrc, /m\.customProgramCacheKey = \(\) => 'st3-markings';/);
});
