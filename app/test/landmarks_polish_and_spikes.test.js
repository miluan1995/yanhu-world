import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(import.meta.dirname, '..', '..');
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

test('city.js, ring.js, and xiezhou.js define stable userData.hookKey on custom shader materials', () => {
  const citySrc = read('app/src/city.js');
  assert.match(citySrc, /vcwMat\.userData\.hookKey\s*=/);
  assert.match(citySrc, /bandMat\.userData\.hookKey\s*=\s*'city-band-c7'/);
  assert.match(citySrc, /l2Mat\.userData\.hookKey\s*=/);
  assert.match(citySrc, /road\.userData\.hookKey\s*=\s*'city-road-st'/);
  assert.match(citySrc, /walk\.userData\.hookKey\s*=\s*'city-walk-st'/);
  assert.match(citySrc, /e\.bandLoading\s*=\s*true;\s*inflight\+\+;\s*window\.__cityBusy\+\+/);

  const ringSrc = read('app/src/ring.js');
  assert.match(ringSrc, /mat\.userData\.hookKey\s*=\s*'ring-bld-c8'/);

  const xzSrc = read('app/src/xiezhou.js');
  assert.match(xzSrc, /mat\.userData\.hookKey\s*=\s*'xz-bld-c7'/);
  assert.match(xzSrc, /mat\.userData\.hookKey\s*=\s*'xz-guandi-arch-v2'/);
});

test('saltlake.js gates background car and maidong ticks behind ?perfspike=0', () => {
  const slSrc = read('app/src/saltlake.js');
  assert.match(slSrc, /PERF_SPIKE_FIX\s*=\s*Q\.get\('perfspike'\)\s*!==\s*'0'/);
  assert.match(slSrc, /if\s*\(!PERF_SPIKE_FIX\s*\|\|\s*ims\[0\]\.visible\)/);
  assert.match(slSrc, /if\s*\(!PERF_SPIKE_FIX\s*\|\|\s*Math\.hypot\(camera\.position\.x\s*-\s*1955/);
});

test('citylandmarks.js and parkveg.js fix Wanda Gate1Sign and add Station plaza planters/benches/greenery', () => {
  const lmSrc = read('app/src/modules/citylandmarks.js');
  assert.match(lmSrc, /lmfix/);
  assert.match(lmSrc, /Gate1SignCabinet/);
  assert.match(lmSrc, /gate1\.position\.y\s*=\s*8\.80/);
  assert.match(lmSrc, /gate1\.position\.z\s*=\s*37\.42/);
  assert.match(lmSrc, /station_plaza_furn/);
  assert.match(lmSrc, /wMinX/);
  assert.match(lmSrc, /fastPos/);

  const pvSrc = read('app/src/modules/parkveg.js');
  assert.match(pvSrc, /stnX\s*=\s*-546\.5/);
  assert.match(pvSrc, /basePlanterY/);
  assert.match(pvSrc, /ve\.hongye_shinan/);
  assert.match(pvSrc, /ve\.guohuai/);
  assert.match(pvSrc, /ve\.yinxing/);
});

test('xiezhou.js wires Guandi Temple architectural shader, upward normals, shadows, and 3D grove cleanly', () => {
  const xzSrc = read('app/src/xiezhou.js');
  assert.match(xzSrc, /XZ_DETAIL\s*=\s*Q\.get\('xzdetail'\)\s*!==\s*'0'/);
  assert.match(xzSrc, /aXzKind/);
  assert.match(xzSrc, /makeGuandiArchMaterial/);
  assert.match(xzSrc, /fixUpNormals/);
  assert.match(xzSrc, /addImperialPathAndCourtyardProps/);
  assert.match(xzSrc, /bronzeCenser/);
  assert.match(xzSrc, /balustradeRing/);
  assert.match(xzSrc, /cityPool7/);
  assert.match(xzSrc, /ballGroup/);
  assert.match(xzSrc, /dougongCourse/);
  assert.match(xzSrc, /makeGuandiPlaqueTex/);
  assert.match(xzSrc, /mountGuandiPlaques/);
  for (const txt of ['气肃千秋', '春秋楼', '崇宁殿', '刀楼', '印楼']) {
    assert.ok(xzSrc.includes(txt), `Missing Guandi plaque inscription: ${txt}`);
  }
  assert.doesNotMatch(xzSrc, /void\s+uTile/, 'GLSL must not contain JS void syntax');
});

test('citylandmarks.js adds Museum and North Station forecourt planters, benches, and veg2 greenery', () => {
  const lmSrc = read('app/src/modules/citylandmarks.js');
  assert.match(lmSrc, /museum_plaza_furn/);
  assert.match(lmSrc, /northstation_plaza_furn/);
  assert.match(lmSrc, /populateLandmarkForecourtVeg/);
});
