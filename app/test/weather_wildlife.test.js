import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(import.meta.dirname, '..', '..');

function walkJs(dir) {
  const out = [];
  for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, ent.name);
    if (ent.isDirectory()) out.push(...walkJs(p));
    else if (ent.name.endsWith('.js')) out.push(p);
  }
  return out;
}

test('third-party AllWeatherJS & animaJS licenses and MIT hygiene', () => {
  const awxDir = path.join(ROOT, 'app', 'src', 'third_party', 'allweatherjs');
  const animaDir = path.join(ROOT, 'app', 'src', 'third_party', 'animajs');

  assert.equal(fs.existsSync(path.join(awxDir, 'LICENSE')), true, 'AllWeatherJS LICENSE missing');
  assert.equal(fs.existsSync(path.join(animaDir, 'LICENSE')), true, 'animaJS LICENSE missing');
  assert.equal(fs.existsSync(path.join(animaDir, 'credits', 'InsectWorld.txt')), true, 'InsectWorld notice missing');

  const filesToScan = [
    ...walkJs(awxDir),
    ...walkJs(animaDir),
    path.join(ROOT, 'app', 'src', 'weather.js'),
    path.join(ROOT, 'app', 'src', 'modules', 'wildlife.js'),
  ];

  for (const f of filesToScan) {
    const src = fs.readFileSync(f, 'utf8');
    assert.equal(/extras\/sculpts|\bsculptKeys\b/i.test(src), false, `AI sculpt reference forbidden in ${f}`);
    assert.equal(/three\/examples\/jsm\//.test(src), false, `Legacy examples/jsm forbidden in ${f}`);
    assert.equal(/\bTHREE\.Clock\b|\bnew Clock\s*\(/.test(src), false, `Deprecated Clock forbidden in ${f}`);
  }
});

test('wildlife far GLB packs exist, valid glTF header, and stay under 1.6 MB budget', () => {
  const packs = [
    'animals-streets-far.glb',
    'animals-riverside-far.glb',
    'animals-waterbirds-far.glb',
    'animals-twilight-far.glb',
  ];
  let total = 0;
  for (const file of packs) {
    const p = path.join(ROOT, 'app', 'public', 'models', 'wildlife', file);
    assert.equal(fs.existsSync(p), true, `Missing GLB ${file}`);
    const buf = fs.readFileSync(p);
    assert.equal(buf.subarray(0, 4).toString('ascii'), 'glTF', `Invalid glTF magic in ${file}`);
    total += buf.length;
  }
  assert.ok(total <= 1.6 * 1024 * 1024, `Wildlife GLBs total ${(total / 1048576).toFixed(2)} MB exceeds 1.6 MB`);
});

test('weather.js, wildlife.js, and main.js wire fallback flags and dynRoots guards', () => {
  const wx = fs.readFileSync(path.join(ROOT, 'app', 'src', 'weather.js'), 'utf8');
  const wl = fs.readFileSync(path.join(ROOT, 'app', 'src', 'modules', 'wildlife.js'), 'utf8');
  const main = fs.readFileSync(path.join(ROOT, 'app', 'src', 'main.js'), 'utf8');

  for (const tok of ['createPrecipitation', 'createLightning', 'createWeatherSound', "Q.get('awx')", "'storm'"]) {
    assert.equal(wx.includes(tok), true, `weather.js missing ${tok}`);
  }
  assert.equal(wl.includes('initWildlife'), true);
  assert.equal(wl.includes('lesser-glow-worm'), true);
  for (const rootName of ["'WildlifeRoot'", "'AllWeatherJS precipitation'", "'AllWeatherJS lightning'", 'roofAt']) {
    assert.equal(main.includes(rootName), true, `main.js missing ${rootName}`);
  }
});
