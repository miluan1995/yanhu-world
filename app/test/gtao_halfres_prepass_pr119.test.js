import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { aoDistParam } from '../src/merge.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const APP_DIR = path.resolve(__dirname, '..');

test('PR #119: lighting.js uses half-res GTAO with ?aoscale= override and keeps existing perf flags', () => {
  const src = fs.readFileSync(path.join(APP_DIR, 'src/lighting.js'), 'utf8');
  assert.match(src, /aoscale/);
  assert.match(src, /origSetSize/);
  assert.match(src, /halfAo/);
  assert.match(src, /gtaofix/);
  assert.match(src, /noaocache/);
  assert.match(src, /aerialNoAo/);
});

test('PR #119: merge.js tightens default GTAO prepass distance to 200m while preserving aoDistParam()', () => {
  assert.equal(aoDistParam(new URLSearchParams('')), 400);
  assert.equal(aoDistParam(new URLSearchParams('aodist=320')), 320);

  const src = fs.readFileSync(path.join(APP_DIR, 'src/merge.js'), 'utf8');
  assert.match(src, /const effD = \(gtaoFix && Q\.get\('aodist'\) === null && Q\.get\('aod'\) === null\) \? Math\.min\(D, 200\) : D;/);
  assert.match(src, /cp\.distanceTo\(sp\.center\) - sp\.radius > effD/);
});

test('PR #119: thin street furniture and far city-l2/city-band meshes skip GTAO prepass', () => {
  const furn = fs.readFileSync(path.join(APP_DIR, 'src/modules/furniture.js'), 'utf8');
  assert.match(furn, /cobra\|rail\|fence\|bollard\|sign\|signal\|utilityPole\|wallLamp\|treeGrate\|binPair/);

  const city = fs.readFileSync(path.join(APP_DIR, 'src/city.js'), 'utf8');
  assert.match(city, /l2Mesh\.userData\.noAO = true/);
  assert.match(city, /o\.name = 'city-band'; if \(MAP_FIX\) o\.userData\.noAO = true/);
});
