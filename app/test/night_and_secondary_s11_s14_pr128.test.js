import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  CORRIDOR_LAMP_OWNED_WAYS,
  FENGHUANG_CORRIDOR_SPEC,
  LUCUN_CORRIDOR_SPEC,
  YUDU_WEST_CORRIDOR_SPEC,
  GONGNONG_WEST_CORRIDOR_SPEC,
} from '../src/modules/street_corridors.js';
import { CORE_BOUNDS, selectCoreShopFrontages } from '../src/modules/core_streetscape.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const APP_DIR = path.resolve(__dirname, '..');

test('PR #128: S11-S14 specs resolve valid roads.json ways and CORRIDOR_LAMP_OWNED_WAYS covers >= 19 ways', () => {
  assert.ok(CORRIDOR_LAMP_OWNED_WAYS.size >= 19);
  const rsRaw = JSON.parse(fs.readFileSync(path.join(APP_DIR, 'public/data/roads.json'), 'utf8'));
  const rs = Array.isArray(rsRaw) ? rsRaw : rsRaw.r || [];
  const byId = new Map(rs.map((r) => [r.id, r]));

  for (const id of [
    FENGHUANG_CORRIDOR_SPEC.wayId,
    ...LUCUN_CORRIDOR_SPEC.wayIds,
    ...YUDU_WEST_CORRIDOR_SPEC.wayIds,
    GONGNONG_WEST_CORRIDOR_SPEC.wayId,
  ]) {
    assert.ok(CORRIDOR_LAMP_OWNED_WAYS.has(id), `missing owned lamp way: ${id}`);
    assert.ok(byId.get(id)?.p?.length >= 2, `missing roads.json way: ${id}`);
  }
});

test('PR #128: night light pools, emissive tick, yctex orb gate, BH03 ridge clamp, and S11-S14 hooks', () => {
  const sc = fs.readFileSync(path.join(APP_DIR, 'src/modules/street_corridors.js'), 'utf8');
  assert.match(sc, /import\s+\{\s*addLampPool\s*\}\s+from\s+'\.\/lightpool\.js'/);
  assert.ok((sc.match(/addLampPool\(/g) || []).length >= 6, 'expected addLampPool calls across lamp builders');
  for (const k of ['rmGlowMat', 'jfGlowMat', 'bhLanternMat', 'hdLanternMat', 'ovArchMat', 'fenghuang_avenue_trees', 'lucun_avenue_trees', 'yudu_west_trees', 'gongnong_west_trees']) {
    assert.match(sc, new RegExp(k), `missing ${k} in street_corridors.js`);
  }

  const yctex = fs.readFileSync(path.join(APP_DIR, 'src/modules/yctex.js'), 'utf8');
  assert.match(yctex, /allowYctexHalo/);
  assert.match(yctex, /ychalo/);

  const roads = fs.readFileSync(path.join(APP_DIR, 'src/roads.js'), 'utf8');
  assert.match(roads, /isBinhuWestCrest/);
  assert.match(roads, /clampCenter/);

  assert.ok(CORE_BOUNDS.x0 <= -1000, `CORE_BOUNDS.x0 too narrow: ${CORE_BOUNDS.x0}`);
  const mockRoads = [
    { id: 'fh1', n: '凤凰路', c: 'secondary', w: 16, p: [[-200, -600], [-150, -450]] },
    { id: 'lc1', n: '潞村街', c: 'tertiary', w: 12, p: [[200, -1550], [320, -1590]] },
  ];
  const mockBldgs = [
    { id: 'fb1', h: 12, y: 0, p: [[-215, -530], [-195, -530], [-195, -510], [-215, -510]] },
    { id: 'lb1', h: 12, y: 0, p: [[240, -1560], [260, -1560], [260, -1540], [240, -1540]] },
  ];
  const bays = selectCoreShopFrontages({ buildings: mockBldgs, roads: mockRoads, maxBays: 40 });
  assert.ok(bays.length >= 2, `expected Fenghuang/Lucun mock shopfront bays, got ${bays.length}`);

  const asm = fs.readFileSync(path.join(APP_DIR, 'src/modules/cityassembler.js'), 'utf8');
  assert.match(asm, /\[-244, -1389, -99, -281\]/);
  assert.match(asm, /\[608, -1706, -244, -1389\]/);
  assert.match(asm, /\[-93, -1023, -286, -809\]/);
  assert.match(asm, /\[-991, -2177, -615, -2303\]/);
});
