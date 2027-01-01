import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { computeDepsHash } from '../../tools/shots/ensure_deps.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, '../..');
const read = (rel) => fs.readFileSync(path.join(REPO_ROOT, rel), 'utf8');

function loadBuildMedianCutoutAsphaltMask() {
  const src = read('app/src/roads.js');
  const m = src.match(/export function buildMedianCutoutAsphaltMask[\s\S]*?\n\}/);
  assert.ok(m, 'buildMedianCutoutAsphaltMask must exist in roads.js');
  const fnBody = m[0].replace(/^export function buildMedianCutoutAsphaltMask/, 'function buildMedianCutoutAsphaltMask');
  return new Function(`${fnBody}; return buildMedianCutoutAsphaltMask;`)();
}

test('PR #177: tools/shots pins netmask 2.1.2 and workflows use ensure_deps.mjs', () => {
  const pkg = JSON.parse(read('tools/shots/package.json'));
  assert.equal(pkg.overrides?.netmask, '2.1.2');

  const ensureSrc = read('tools/shots/ensure_deps.mjs');
  assert.match(ensureSrc, /os\.tmpdir\(\)/);
  assert.match(ensureSrc, /'junction'/);
  assert.match(ensureSrc, /attempt <= 3/);
  assert.match(ensureSrc, /npm install --prefer-offline --no-audit --no-fund/);
  assert.match(computeDepsHash(JSON.stringify(pkg)), /^[0-9a-f]{12}$/);

  for (const wf of ['.github/workflows/ci-gate.yml', '.github/workflows/shots.yml']) {
    const wfSrc = read(wf);
    assert.match(wfSrc, /node ensure_deps\.mjs/, `${wf} must invoke node ensure_deps.mjs`);
    assert.doesNotMatch(wfSrc, /execSync\('npm install --no-audit --no-fund'/, `${wf} must not call uncached npm install`);
  }
});

test('PR #177: buildMedianCutoutAsphaltMask fills masked median spans + 1 neighbor while protecting Render Gate corridors', () => {
  const fn = loadBuildMedianCutoutAsphaltMask();
  const pts = [
    [1080, -2190], // 0: far from cutout
    [1092, -2198], // 1: 1-pt neighbor before cutout
    [1105, -2207], // 2: masked cutout (M1 禹都东街 × 中银大道)
    [615, -1703],  // 3: masked cutout (M2 禹都东街 × 人民南路)
    [812, -1232],  // 4: masked cutout (M3 人民南路 × 河东东街)
    [1597, -985],  // 5: masked cutout (M4 红旗东街 × 中银南路)
    [1610, -990],  // 6: 1-pt neighbor after cutout
    [1630, -1000], // 7: far from cutout
  ];
  const medMask = new Uint8Array([1, 1, 0, 0, 0, 0, 1, 1]);
  const fill = fn(pts, medMask);
  assert.deepEqual([...fill], [0, 1, 1, 1, 1, 1, 1, 0]);

  // Render Gate protected corridors must never be filled
  const rgPts = [
    [1008, -755], // street_noon
    [677, -612],  // street_noon
    [507, 1078],  // temple_noon
  ];
  const rgFill = fn(rgPts, new Uint8Array([0, 0, 0]));
  assert.deepEqual([...rgFill], [0, 0, 0]);

  // Empty / mismatched mask safely returns zeros
  assert.deepEqual([...fn(pts, null)], [0, 0, 0, 0, 0, 0, 0, 0]);
  assert.deepEqual([...fn([], new Uint8Array([]))], []);
});
