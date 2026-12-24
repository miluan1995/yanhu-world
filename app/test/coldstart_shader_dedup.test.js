import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import * as THREE from 'three';
import { prevShaderKey, appendShaderKey } from '../src/core/shader_key.js';

const ROOT = path.resolve(import.meta.dirname, '..', '..');

test('prevShaderKey and appendShaderKey ignore THREE.Material.prototype default key and never leak onBeforeCompile source', () => {
  const m1 = new THREE.MeshStandardMaterial();
  m1.onBeforeCompile = () => { /* secret closure */ };
  assert.equal(prevShaderKey(m1, THREE.Material), '');
  appendShaderKey(m1, 'ageM:stone', THREE.Material);
  assert.equal(m1.customProgramCacheKey(), 'ageM:stone');
  appendShaderKey(m1, 'grime', THREE.Material);
  assert.equal(m1.customProgramCacheKey(), 'ageM:stone|grime');
  assert.doesNotMatch(m1.customProgramCacheKey(), /secret closure/);
});

test('aging.js, landmarks.js, fartree.js, and saltlake.js use uniform-driven shader keys for program deduplication', () => {
  const agingSrc = fs.readFileSync(path.join(ROOT, 'app/src/aging.js'), 'utf8');
  assert.match(agingSrc, /uAgGroundY/);
  assert.match(agingSrc, /appendShaderKey\(mat,\s*'ageM:'\s*\+\s*kind,\s*THREE\.Material\)/);
  assert.match(agingSrc, /appendShaderKey\(mat,\s*`ageF:/);

  const lmSrc = fs.readFileSync(path.join(ROOT, 'app/src/landmarks.js'), 'utf8');
  assert.match(lmSrc, /uGrimeGY,\s*uGrimeS/);
  assert.match(lmSrc, /appendShaderKey\(m,\s*'grime',\s*THREE\.Material\)/);

  const ftSrc = fs.readFileSync(path.join(ROOT, 'app/src/modules/fartree.js'), 'utf8');
  assert.match(ftSrc, /uFtRange/);
  assert.match(ftSrc, /uFtFillA/);
  assert.match(ftSrc, /appendShaderKey\(mat,\s*'ft2:'\s*\+\s*keep/);

  const slSrc = fs.readFileSync(path.join(ROOT, 'app/src/saltlake.js'), 'utf8');
  assert.match(slSrc, /appendShaderKey\(m,\s*'slfix',\s*THREE\.Material\)/);
  assert.match(slSrc, /fetchJSONCached\(B \+ 'bank\.json'/);

  const stSrc = fs.readFileSync(path.join(ROOT, 'app/src/streets.js'), 'utf8');
  assert.match(stSrc, /fetchJSONCached\(base \+ 'streets\/streets\.json'/);
});

test('shouldHideNearSaltlake hides near-strip geometry in downtown but keeps Salt Lake visible from temple and aerial views', () => {
  const slSrc = fs.readFileSync(path.join(ROOT, 'app/src/saltlake.js'), 'utf8');
  const m = slSrc.match(/export function shouldHideNearSaltlake\(([^)]*)\)\s*\{([\s\S]*?)\}/);
  assert.ok(m, 'shouldHideNearSaltlake export missing from saltlake.js');
  const shouldHideNearSaltlake = new Function(...m[1].split(',').map((s) => s.trim()), m[2]);
  // Zhonglou Plaza / downtown
  assert.equal(shouldHideNearSaltlake({ x: 0, y: 3, z: 0 }, true), true);
  assert.equal(shouldHideNearSaltlake({ x: 545, y: 5, z: -556 }, true), true);
  assert.equal(shouldHideNearSaltlake({ x: -90, y: 4, z: -1003 }, true), true);
  // Temple (池神庙 z=826.4 overlooking the lake) & Salt Lake Platform
  assert.equal(shouldHideNearSaltlake({ x: 782.2, y: 5, z: 826.4 }, true), false);
  assert.equal(shouldHideNearSaltlake({ x: 1946, y: -38, z: 2565 }, true), false);
  // Aerial camera & opt-out
  assert.equal(shouldHideNearSaltlake({ x: 0, y: 120, z: 0 }, true), false);
  assert.equal(shouldHideNearSaltlake({ x: 0, y: 3, z: 0 }, false), false);
});

test('bake.js, lightmap.js, and propwear.js use safe appendShaderKey helper', () => {
  for (const rel of ['app/src/bake.js', 'app/src/lightmap.js', 'app/src/modules/propwear.js']) {
    const src = fs.readFileSync(path.join(ROOT, rel), 'utf8');
    assert.match(src, /appendShaderKey\(/, `${rel} should use appendShaderKey`);
    assert.doesNotMatch(src, /customProgramCacheKey\.bind\(/, `${rel} must not bind prototype customProgramCacheKey`);
  }
});
