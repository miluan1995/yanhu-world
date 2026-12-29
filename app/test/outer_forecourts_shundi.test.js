import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(import.meta.dirname, '..', '..');
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

test('main.js awaits ensureDistrict before calling __yhEnsureShundi on far-north teleports', () => {
  const main = read('app/src/main.js');
  assert.match(main, /const ensureDistrict =/);
  assert.match(main, /ensureDistrict\(\)\.then\(/);
  assert.match(main, /window\.__yhEnsureShundi\?\.\(\)/);
});

test('forecourt_pads.js upgrades hospital, busterminal & college while preserving legacy contracts', () => {
  const pads = read('app/src/core/forecourt_pads.js');
  for (const name of [
    'hospital_detail',
    'hospital_trees',
    'busterminal_detail',
    'college_detail',
    'college_campus_berm',
    'college_campus_trees',
    'college-lawn-mf1',
    'peoplespark_trees',
    'peoplespark_hedges',
  ]) {
    assert.match(pads, new RegExp(name), `missing ${name}`);
  }
  assert.match(pads, /立德树人 · 博学笃行/);
  assert.match(pads, /急诊通道/);
  assert.match(pads, /toWorldPad\(/);
});

test('initForecourtPads executes cleanly at runtime and mounts all 4 pads with detail groups', async () => {
  const THREE = await import('three');
  const prevWin = globalThis.window;
  globalThis.window = { __yhTerrain: { registerPad() {}, registerSync() {} } };
  try {
    const { initForecourtPads } = await import('../src/core/forecourt_pads.js');
    const scene = new THREE.Scene();
    const res = initForecourtPads(scene, { heightAt: () => 0 });
    assert.ok(res?.root);
    const padNames = res.root.children.map((c) => c.name);
    for (const [pad, sub] of [
      ['college_campus_pad', 'college_detail'],
      ['hospital_forecourt_pad', 'hospital_detail'],
      ['peoplespark_plaza_pad', 'peoplespark_gate'],
      ['busterminal_plaza_pad', 'busterminal_detail'],
    ]) {
      assert.ok(padNames.includes(pad), `missing ${pad}`);
      const obj = res.root.getObjectByName(pad);
      assert.ok(obj?.getObjectByName(sub), `missing ${sub} inside ${pad}`);
    }
    assert.equal(typeof res.update, 'function');
  } finally {
    globalThis.window = prevWin;
  }
});
