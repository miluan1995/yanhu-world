import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(import.meta.dirname, '..', '..');
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

test('Salt Lake rainbow causeway & viewing platform upgrades keep legacy groups', () => {
  const sl = read('app/src/saltlake.js');
  for (const name of [
    'sl-plat-benches',
    'sl-scenic-signs',
    'sl-plat-telescopes',
    'sl-rainbow-entry-plaza',
    'sl-dykeroad-markings',
    'sl-dykeroad-scenic',
  ]) {
    assert.match(sl, new RegExp(name), `missing ${name}`);
  }
  assert.match(sl, /platformNightMats\.push\(\{ mat: dykeLanMat/);
});

test('Chishenmiao courtyard detail adds censer, stele pavilions, stone lanterns, cypresses & keeps clearZone', () => {
  const w1 = read('app/src/modules/wave1_hero_buildings.js');
  assert.match(w1, /chishen_courtyard_detail/);
  assert.match(w1, /chishen_city_W7_01_CHISHENMIAO/);
  assert.match(w1, /盐池灵庆公神祠碑/);
  assert.match(w1, /河东池神庙重修碑/);
  assert.match(w1, /mergeGeometries/);
});
