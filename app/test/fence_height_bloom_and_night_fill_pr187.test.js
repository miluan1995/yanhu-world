import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { N0_CORRIDOR_BOUNDS, resolveCorridorSampleY } from '../src/modules/street_corridors.js';

const ROOT = path.resolve(import.meta.dirname, '..', '..');
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

test('PR #187: resolveCorridorSampleY avoids saltlake_far corruption outside N0 north/east/west while preserving N0 and Salt Lake', () => {
  // Inside N0: prefers groundAt (forecourt pads)
  assert.equal(
    resolveCorridorSampleY(500, -500, { heightAt: () => 1.0, groundAt: () => 1.45 }),
    1.45,
    'Inside N0 must keep groundAt priority',
  );
  // South of N0 (z > z1): prefers groundAt (saltlake causeway)
  assert.equal(
    resolveCorridorSampleY(1650, 1850, { heightAt: () => -43.664, groundAt: () => -50.25 }),
    -50.25,
    'Salt Lake south of N0 must keep groundAt priority',
  );
  // Outside N0 north (中银南路北延 E4): uses heightAt instead of saltlake_far +4.382 m overshoot
  assert.equal(
    resolveCorridorSampleY(849, -2833, { heightAt: () => 2.246, groundAt: () => 4.382 }),
    2.246,
    'zhongyinNorthExt north of N0 must use heightAt to match roads.js',
  );
  // Outside N0 east (红旗东街东延): uses heightAt instead of saltlake_far -34.803 m pit rim
  assert.equal(
    resolveCorridorSampleY(2700, -1515, { heightAt: () => 20.036, groundAt: () => -34.803 }),
    20.036,
    'hongqiEastExt east of N0 must use heightAt',
  );
  // Outside N0 west (红旗西街西延): uses heightAt instead of saltlake_far -13.268 m pit rim
  assert.equal(
    resolveCorridorSampleY(-1100, 140, { heightAt: () => -1.531, groundAt: () => -13.268 }),
    -1.531,
    'hongqiWest west of N0 must use heightAt',
  );
  // Falls back to groundAt when heightAt is non-finite
  assert.equal(
    resolveCorridorSampleY(849, -2833, { heightAt: () => NaN, groundAt: () => 2.25 }),
    2.25,
    'Must fall back to groundAt if heightAt is non-finite',
  );
  assert.ok(N0_CORRIDOR_BOUNDS.x0 < 0 && N0_CORRIDOR_BOUNDS.z1 > 1600);
});

test('PR #187: signs.js registers paintVC material on railKit and deduplicates street_corridors medians', () => {
  const src = read('app/src/modules/signs.js');
  assert.match(
    src,
    /const railKit = registerSigns\(new FurnKit\(\{ name: 'city-m3-rail', chunk: 600, shadows: false \}\)\);/,
    'railKit must call registerSigns so median rails use lit paintVC instead of unlit white fallback',
  );
  assert.match(
    src,
    /const skipCorridorMedian = _corridorLampsOn\(\) && \(CORRIDOR_LAMP_OWNED\.has\(r\.id\) \|\| r\.id === 'way\/1179993477'\);/,
    'signs.js must skip medianRail on roads owned by street_corridors.js',
  );
  assert.match(
    src,
    /if \(!skipCorridorMedian && !r\.oneway && rw >= 13 && medianBays < 420 && W\.len > 90\)/,
    'medianRail placement must honor skipCorridorMedian',
  );
});

test('PR #187: street_corridors.js routes sampleY through resolveCorridorSampleY and grounds zhongyinNorthExt fence & lamps', () => {
  const src = read('app/src/modules/street_corridors.js');
  assert.match(src, /const sampleY = \(x, z\) => resolveCorridorSampleY\(x, z, \{ heightAt, groundAt \}\);/);
  assert.match(src, /const zyN = ARTERIAL_EXT_SPECS\.zhongyinNorthExt;[\s\S]{0,400}addGoldAlongRun\(seg, 2\.8, 0\.06, true\);/);
  assert.match(src, /const lx = st\.x \+ rx \* s \* 10\.25, lz = st\.z \+ rz \* s \* 10\.25;[\s\S]{0,240}sampleY\(lx, lz\) \+ 0\.21/);
});

test('PR #187: lighting.js gates night dark-gap fill and contrast relaxation strictly on nightK (0.0 at dusk/noon)', () => {
  const src = read('app/src/lighting.js');
  assert.match(src, /const NIGHT_FILL_DEEP = 0\.\d+, NIGHT_MOON_DEEP = 0\.\d+;/);
  assert.match(src, /this\.gradeBase = \{ sat: g\.uniforms\.sat\.value, vib: g\.uniforms\.vib\.value, olive: g\.uniforms\.olive\.value, con: g\.uniforms\.con\.value \};/);
  assert.match(src, /THREE\.MathUtils\.smoothstep\(4 - el, 0, 8\) \* NIGHT_FILL \+ nightK \* NIGHT_FILL_DEEP/);
  assert.match(src, /THREE\.MathUtils\.smoothstep\(2 - el, 0, 8\) \* NIGHT_MOON \+ nightK \* NIGHT_MOON_DEEP/);
  assert.match(src, /g\.con\.value = THREE\.MathUtils\.lerp\(B\.con, 1\.0, nightK\);/);
});
