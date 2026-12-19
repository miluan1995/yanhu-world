import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const APP = path.resolve(__dirname, '..');

test('v10_estates_pack.json: valid sanitized pilot schema and S4 deduplication IDs', () => {
  const packPath = path.join(APP, 'public/data/v10_estates_pack.json');
  const raw = fs.readFileSync(packPath, 'utf8');
  assert.doesNotMatch(raw, /[\u4e00-\u9fff]/, 'pack must not contain Chinese names/PII');
  assert.doesNotMatch(raw, /"(lat|lon|lng|latitude|longitude)"/i, 'pack must not contain lat/lon');
  const pack = JSON.parse(raw);
  assert.equal(pack.v, 1);
  assert.ok(Array.isArray(pack.communities) && pack.communities.length >= 1);
  const c04 = pack.communities.find((c) => c.id === 'v10c04');
  assert.ok(c04, 'missing pilot v10c04');
  assert.equal(c04.kit, 'kit03');
  assert.equal(c04.buildings.length, 24);
  assert.ok(c04.excludeS4.includes('s4hr-044'));
  assert.ok(c04.excludeS4.includes('s4hr-064'));
});

test('v10_estates pilot GLBs and Kit03 PBR+Emissive WebPs exist within budgets', () => {
  const lod0 = path.join(APP, 'public/models/v10_estates/v10_c04_xindi_lod0.glb');
  const lod1 = path.join(APP, 'public/models/v10_estates/v10_c04_xindi_lod1.glb');
  for (const [p, maxBytes] of [[lod0, 8_500_000], [lod1, 2_500_000]]) {
    const buf = fs.readFileSync(p);
    assert.equal(buf.toString('ascii', 0, 4), 'glTF', `${path.basename(p)} bad glTF magic`);
    assert.ok(buf.length > 10_000 && buf.length <= maxBytes, `${path.basename(p)} size ${buf.length} exceeds budget ${maxBytes}`);
  }
  let texBytes = 0;
  for (const name of ['v10_kit03_c.webp', 'v10_kit03_n.webp', 'v10_kit03_mr.webp', 'v10_kit03_e.webp']) {
    const p = path.join(APP, 'public/tex', name);
    assert.ok(fs.existsSync(p), `missing texture ${name}`);
    texBytes += fs.statSync(p).size;
  }
  assert.ok(texBytes <= 360 * 1024, `Kit03 textures too large: ${texBytes}`);
});

test('v10estates wiring in s4highrises.js, main.js, and city.js', () => {
  const s4 = fs.readFileSync(path.join(APP, 'src/modules/s4highrises.js'), 'utf8');
  assert.match(s4, /__v10ExcludeS4/, 's4highrises.js must honor window.__v10ExcludeS4');
  const main = fs.readFileSync(path.join(APP, 'src/main.js'), 'utf8');
  assert.match(main, /v10estates\.js/);
  assert.match(main, /V10EstatesRoot/);
  assert.match(main, /_QPLAY\.get\('v10'\)/);
  const city = fs.readFileSync(path.join(APP, 'src/city.js'), 'utf8');
  assert.match(city, /'v10_estates'/);
});
