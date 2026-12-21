import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const APP = path.resolve(__dirname, '..');

test('wetness.js: computeTargetWetness, updateWetness easing/override, and GLSL contract', async () => {
  const {
    WET_U,
    computeTargetWetness,
    updateWetness,
    setWetnessOverride,
    wetModeOf,
    wetSurfaceHook,
  } = await import('../src/modules/wetness.js');

  assert.equal(computeTargetWetness({ rain: 0, storm: false, fog: false, snow: false }), 0);
  assert.equal(computeTargetWetness({ rain: 0, storm: false, fog: true, snow: false }), 0.28);
  assert.equal(computeTargetWetness({ rain: 0, storm: false, fog: false, snow: true }), 0);
  assert.ok(computeTargetWetness({ rain: 0.85, storm: false }) >= 0.85);
  assert.equal(computeTargetWetness({ rain: 0.5, storm: true }), 1.0);

  assert.equal(wetModeOf('asphalt'), 0);
  assert.equal(wetModeOf('paving'), 1);
  assert.equal(wetModeOf('ground'), 2);

  setWetnessOverride(0);
  assert.equal(updateWetness(0.016, { rain: 1, storm: true }), 0);
  assert.equal(WET_U.uWet.value, 0);

  setWetnessOverride(1);
  assert.equal(updateWetness(0.016, { rain: 0, storm: false, frozen: true }), 1);
  assert.equal(WET_U.uWetRain.value, 0.65);
  assert.equal(WET_U.uWetTime.value, 1.7);

  setWetnessOverride(null);
  const wFrozenDry = updateWetness(0.016, { rain: 0, fog: false, frozen: true });
  assert.equal(wFrozenDry, 0);

  // Smooth live ramp-up during rain
  const w1 = updateWetness(0.05, { rain: 0.85, frozen: false });
  assert.ok(w1 > 0 && w1 < 0.85, `expected smooth ramp-up, got ${w1}`);

  // Verify shader hook injections and dry early-out
  const sh = {
    uniforms: {},
    vertexShader: '#include <common>\n#include <project_vertex>',
    fragmentShader: '#include <common>\n#include <roughnessmap_fragment>\n#include <normal_fragment_maps>\n#include <lights_fragment_end>',
  };
  wetSurfaceHook(sh, 'asphalt');
  assert.ok(sh.uniforms.uWet && sh.uniforms.uWetTime && sh.uniforms.uWetRain && sh.uniforms.uWetMode);
  assert.match(sh.vertexShader, /varying vec3 vWetW;/);
  assert.match(sh.fragmentShader, /if \( uWet > 0\.001 \)/);
  assert.match(sh.fragmentShader, /\( viewMatrix \* vec4\(/);
  assert.match(sh.fragmentShader, /indirectSpecular \*=/);
});

test('wetness & studio wiring and MIT runtime hygiene', () => {
  for (const rel of ['src/modules/wetness.js', 'src/modules/studio.js']) {
    const src = fs.readFileSync(path.join(APP, rel), 'utf8');
    assert.doesNotMatch(src, /three\/examples\/jsm\//, `${rel} must not use legacy JSM import`);
    assert.doesNotMatch(src, /\bTHREE\.Clock\b/, `${rel} must not use THREE.Clock`);
  }

  assert.match(fs.readFileSync(path.join(APP, 'src/lighting.js'), 'utf8'), /wetSurfaceHook/);
  assert.match(fs.readFileSync(path.join(APP, 'src/weather.js'), 'utf8'), /updateWetness/);
  assert.match(fs.readFileSync(path.join(APP, 'src/roads.js'), 'utf8'), /wetKind\s*=\s*'asphalt'/);
  assert.match(fs.readFileSync(path.join(APP, 'src/city.js'), 'utf8'), /wetKind\s*=\s*'ground'/);
  assert.match(fs.readFileSync(path.join(APP, 'src/modules/v10courtyard.js'), 'utf8'), /wetKind\s*=\s*'paving'/);
  assert.match(fs.readFileSync(path.join(APP, 'src/modules/citylandmarks.js'), 'utf8'), /wetKind\s*=\s*'paving'/);
  assert.match(fs.readFileSync(path.join(APP, 'src/modules/viaducts.js'), 'utf8'), /wetKind:\s*'asphalt'/);
  assert.match(fs.readFileSync(path.join(APP, 'src/main.js'), 'utf8'), /import\('\.\/modules\/studio\.js'\)/);
});
