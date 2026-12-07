import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const [pipeline, city] = await Promise.all([
  readFile(new URL('../../pipeline/build_city.py', import.meta.url), 'utf8'),
  readFile(new URL('../src/city.js', import.meta.url), 'utf8')
]);

test('LOD1 non-industrial walls carry their own facade bay and floor values', () => {
  assert.match(pipeline, /walls\(mw, p, y0, top, wl, \(0, 0\), bay=0, fac2=\(fac\['bay'\], fl\)\)/);
});

test('city_vcw exports the per-vertex facade values as TEXCOORD_2', () => {
  assert.match(pipeline, /if mat == 'city_vcw':[\s\S]{0,180}attrs\['TEXCOORD_2'\] = add_acc\(np\.array\(m\.F, np\.float32\), 'VEC2'\)/);
});

test('city_vcw shader uses the imported per-building bay and floor values', () => {
  assert.match(city, /attribute vec2 aBayFloor/);
  assert.match(city, /dot\(vCwP\.xz, t\) \/ \$\{LBF \? 'vCwBayFloor\.x' : '3\.4'\}/);
  assert.match(city, /vCwP\.y \/ \$\{LBF \? 'vCwBayFloor\.y' : '3\.0'\}/);
});

test('?lbf=0 kill switch restores the fixed 3.4 m / 3.0 m grid and the old program cache key', () => {
  assert.match(city, /const LBF = Q\.get\('lbf'\) !== '0'/);
  assert.match(city, /LBF \? 'city-vcw-c8-bay-floor' : 'city-vcw-c6'/);
  assert.match(city, /if \(!LBF\) \{ if \(bf\) g\.deleteAttribute\('uv2'\); \}/);
});

test('legacy LOD1 GLBs retain the 3.4 m / 3.0 m fallback', () => {
  assert.match(city, /fallback\[i\] = 3\.4; fallback\[i \+ 1\] = 3\.0/);
});

test('industrial LOD1 remains on city_vc and is excluded from city_vcw', () => {
  assert.match(pipeline, /mb if f\['cls'\] in \('ind', 'shed'\) else mbw/);
  assert.match(city, /name === 'city_vcw'/);
});
