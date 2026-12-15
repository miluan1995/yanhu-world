import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { isWin10dEnabled, window10dConfig } from '../src/windows.js';
import { classifyCorridor, pickCorridorSign } from '../src/modules/storefronts.js';
import { isHighrise10fEnabled } from '../src/modules/highrise_skyline.js';

const ROOT = path.resolve(import.meta.dirname, '..', '..');
const PUB = path.join(ROOT, 'app', 'public');

test('Track 1: 10D interior night atlases exist, default ON, and ?iwin10d=0 turns off', () => {
  const cfg = window10dConfig();
  for (const rel of Object.values(cfg.atlases)) {
    const p = path.join(PUB, rel);
    assert.ok(fs.existsSync(p), `Missing 10D atlas: ${rel}`);
    assert.ok(fs.statSync(p).size > 50_000, `10D atlas suspiciously small: ${rel}`);
  }
  assert.equal(isWin10dEnabled(''), true);
  assert.equal(isWin10dEnabled('?sl=1'), true);
  assert.equal(isWin10dEnabled('?iwin10d=0'), false);
  const vSrc = fs.readFileSync(path.join(ROOT, 'app', 'src', 'modules', 'viaducts.js'), 'utf8');
  assert.match(vSrc, /addLampPool\(/);
});

test('Track 2: 9D yanhu_shop_signs_200.json has 200 sanitized local signs & corridor selection', () => {
  const p = path.join(PUB, 'data', 'yanhu_shop_signs_200.json');
  const txt = fs.readFileSync(p, 'utf8');
  assert.equal(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/.test(txt), false);
  assert.equal(/"(poi_id|aoi_id|lon|lat|amap_key|api_key|source_poi_id)"/i.test(txt), false);
  const j = JSON.parse(txt);
  assert.equal(j.signs.length, 200);
  const byCorridor = {};
  for (const s of j.signs) {
    (byCorridor[s.street_type] = byCorridor[s.street_type] || []).push(s);
  }
  assert.equal(classifyCorridor(900, -1350), 'gujie_antique');
  assert.equal(classifyCorridor(100, -420), 'hongqi_oldtown');
  const picked = pickCorridorSign(900, -1350, '新瑞达(兄弟', byCorridor, 42);
  assert.equal(picked.corridor, 'gujie_antique');
  assert.equal(/[(（]$/.test(picked.name), false);
  assert.ok(picked.subText.length > 0);
  const kept = pickCorridorSign(100, -420, '晋南羊肉泡馍', byCorridor, 42);
  assert.equal(kept.name, '晋南羊肉泡馍');
});

test('Track 3: 10F highrise pack sanitized, buildings.json aligned with facades.json, main.js isolated', () => {
  assert.equal(isHighrise10fEnabled(''), true);
  assert.equal(isHighrise10fEnabled('?hr10f=0'), false);
  const p = path.join(PUB, 'data', 'highrise_skyline_10f.json');
  const txt = fs.readFileSync(p, 'utf8');
  assert.equal(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/.test(txt), false);
  assert.equal(/"(poi_id|aoi_id|lon|lat|source_url|source_poi_id)"/i.test(txt), false);
  const hr = JSON.parse(txt);
  assert.ok(hr.calibrated_n0_count >= 10);
  assert.ok(hr.towers.length >= 60);
  for (const t of hr.towers) {
    assert.ok(t.z <= 1550, `Tower in saltlake zone: ${t.id}`);
    assert.ok(t.h >= 18 && t.h <= 108, `Out of bounds height: ${t.id} ${t.h}`);
  }
  const blds = JSON.parse(fs.readFileSync(path.join(PUB, 'data', 'buildings.json'), 'utf8'));
  const fac = JSON.parse(fs.readFileSync(path.join(PUB, 'data', 'facades.json'), 'utf8'));
  assert.equal(blds.b.length, fac.city.n, 'buildings.json count must match facades.json city.n');

  const mainSrc = fs.readFileSync(path.join(ROOT, 'app', 'src', 'main.js'), 'utf8');
  assert.match(mainSrc, /dynRoots = \[[^\]]*HighriseSkylineRoot/);
  assert.match(mainSrc, /buildFarLOD[\s\S]*HighriseSkylineRoot/);
});
