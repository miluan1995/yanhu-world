import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(import.meta.dirname, '..', '..');
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

test('People Park overhaul keeps legacy groups and adds classical gate, pond, pergolas, and lanterns', () => {
  const src = read('app/src/core/forecourt_pads.js');
  for (const name of [
    'peoplespark_trees',
    'peoplespark_hedges',
    'peoplespark_gate',
    'peoplespark_pond',
    'peoplespark_pergolas',
    'peoplespark_lanterns',
  ]) {
    assert.match(src, new RegExp(name), `missing ${name}`);
  }
  assert.match(src, /运城市人民公园/);
  assert.match(src, /addLampPool\(/);
});

test('Nanfeng Plaza overhaul keeps legacy markers and adds fountain ring, tall lamps, stele, and flagpoles', () => {
  const src = read('app/src/modules/citylandmarks.js');
  for (const name of [
    'nanfeng_ceremonial_plaza',
    'NanfengBollardGlass',
    'nanfeng_fountain_ring',
    'nanfeng_tall_lamps',
    'NanfengTallLampGlass',
    'nanfeng_stele',
  ]) {
    assert.match(src, new RegExp(name), `missing ${name}`);
  }
  assert.match(src, /南风广场/);
  assert.match(src, /mergeGeometries/);
});

test('signs.js suppresses generic cobra lamps inside People Park and Nanfeng Plaza', () => {
  const src = read('app/src/modules/signs.js');
  assert.match(src, /Math\.hypot\(lx \+ 668\.9, lz \+ 302\.0\) < 76/);
  assert.match(src, /Math\.hypot\(lx - 568\.3, lz \+ 1432\.5\) < 88/);
});

test('Salt Lake boulevard overhead poles are undergrounded and early teleport queues hero load', () => {
  const asm = read('app/src/modules/cityassembler.js');
  assert.match(asm, /\[1100, 1100, 2150, 2650\]/);
  const main = read('app/src/main.js');
  assert.match(main, /_pendingHeroLoad/);
  assert.match(main, /_forecourtPads\?\.update/);
});
