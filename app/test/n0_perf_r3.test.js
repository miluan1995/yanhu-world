import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const APP_ROOT = path.resolve(__dirname, '..');

test('terrain_oracle pre-sorts sources in registerSource and respects priority & excludeBounds', async () => {
  const { createTerrainOracle } = await import('../src/core/terrain_oracle.js');
  const oracle = createTerrainOracle({ isShot: false });
  oracle.registerSource('low', { priority: 10, heightAt: () => 5 });
  oracle.registerSource('high', { priority: 50, excludeBounds: { x0: 0, x1: 10, z0: 0, z1: 10 }, heightAt: () => 20 });
  oracle.registerSource('deck', { priority: 120, heightAt: (x) => (x > 50 ? 35 : null) });
  assert.equal(oracle.sampleBase(5, 5), 5, 'excluded high source falls back to low');
  assert.equal(oracle.sampleBase(20, 20), 20, 'high source wins outside excludeBounds');
  assert.equal(oracle.sampleBase(60, 20), 35, 'deck priority >=100 wins max');

  const src = fs.readFileSync(path.join(APP_ROOT, 'src/core/terrain_oracle.js'), 'utf8');
  assert.match(src, /orderedSources = \[\.\.\.sources\.values\(\)\]\.sort/, 'sources must be pre-sorted on register');
});

test('Round 3 micro-optimizations wired with clean rollback flags', () => {
  const lSrc = fs.readFileSync(path.join(APP_ROOT, 'src/lighting.js'), 'utf8');
  assert.match(lSrc, /noaocache/, 'lighting.js must cache userData.noAO with ?noaocache=0 rollback');

  const mSrc = fs.readFileSync(path.join(APP_ROOT, 'src/merge.js'), 'utf8');
  assert.match(mSrc, /shpcull/, 'merge.js must distance-cull shadow proxies with ?shpcull=0 rollback');
  assert.match(mSrc, /SHP_MAX_D = 550/, 'shadow proxy cull radius must exceed CSM maxFar (420m)');

  const mainSrc = fs.readFileSync(path.join(APP_ROOT, 'src/main.js'), 'utf8');
  assert.match(mainSrc, /_surfChildCount/, 'surfaceGroundAtW must rescan on child count change');
  assert.match(mainSrc, /_surfBox\.copy\(g\.boundingBox\)/, 'surfaceGroundAtW must reuse geometry.boundingBox');
});
