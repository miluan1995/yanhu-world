import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { N0_CORE_STREET_SIGNS } from '../src/modules/street_corridors.js';
import { ALL_OUTER_CORRIDOR_SPECS } from '../src/modules/outer_corridors.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '../..');
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

const EXPECTED_N0_AVENUES = [
  '人民南路', '解放路', '河东东街', '红旗东街', '禹都东街', '红旗西街', '河东西街',
  '滨湖大道', '槐东路', '中银南路', '凤凰路', '潞村街', '禹都西街', '工农西街',
];

test('PR #169: N0_CORE_STREET_SIGNS covers all 14 N0 core avenues with unique valid entries', () => {
  assert.equal(N0_CORE_STREET_SIGNS.length, 14);
  assert.equal(new Set(N0_CORE_STREET_SIGNS.map((s) => s.id)).size, 14, 'sign IDs must be unique');
  const titles = new Set(N0_CORE_STREET_SIGNS.map((s) => s.title));
  for (const name of EXPECTED_N0_AVENUES) {
    assert.ok(titles.has(name), `missing N0 street-name sign for ${name}`);
  }
  for (const s of N0_CORE_STREET_SIGNS) {
    assert.ok(typeof s.sub === 'string' && s.sub.length > 0, `missing subtitle on ${s.id}`);
    assert.ok(Number.isFinite(s.x) && Number.isFinite(s.z) && Number.isFinite(s.yaw), `invalid coords on ${s.id}`);
  }
});

test('PR #169: N0 signs isolate Render Gate frustums and reach 78/78 citywide wayfinding coverage', () => {
  for (const s of N0_CORE_STREET_SIGNS) {
    const inStreetNoon = s.x >= 550 && s.x <= 1120 && s.z >= -840 && s.z <= -520;
    assert.equal(inStreetNoon, false, `${s.id} must stay outside street_noon frustum`);
    const dTemple = Math.hypot(s.x - 507.4, s.z - 1078.1);
    assert.ok(dTemple > 120, `${s.id} too close to temple_noon: ${dTemple.toFixed(1)}m`);
  }
  assert.equal(N0_CORE_STREET_SIGNS.length + ALL_OUTER_CORRIDOR_SPECS.length, 78);
  const unsignedOuter = ALL_OUTER_CORRIDOR_SPECS.filter((s) => !(s.streetNameSigns?.length));
  assert.equal(unsignedOuter.length, 0, 'all 64 outer corridors must remain signed');
});

test('PR #169: street_corridors.js renders N0 street-name signs with night self-illumination', () => {
  const src = read('app/src/modules/street_corridors.js');
  assert.match(src, /function makeN0StreetSignTex\(/);
  assert.match(src, /for \(const sn of N0_CORE_STREET_SIGNS\)/);
  assert.match(src, /for \(const sm of n0SignMats\) sm\.emissiveIntensity = 0\.06 \+ 0\.74 \* n;/);
  assert.match(src, /streetSigns:\s*N0_CORE_STREET_SIGNS\.length/);
});
