import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { CORE_BOUNDS, selectCoreShopFrontages } from '../src/modules/core_streetscape.js';
import { RENMIN_CORRIDOR_SPEC } from '../src/modules/street_corridors.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const APP_DIR = path.resolve(__dirname, '..');

test('PR #121: core_streetscape filters both string IDs and numeric hidden indices across full Renmin South Rd', () => {
  assert.ok(CORE_BOUNDS.z0 <= -2200 && CORE_BOUNDS.x1 >= 1260, `CORE_BOUNDS too small: ${JSON.stringify(CORE_BOUNDS)}`);

  const mainSrc = fs.readFileSync(path.join(APP_DIR, 'src/main.js'), 'utf8');
  assert.match(mainSrc, /hiddenIds:\s*new Set\(\[\.\.\.HIDDEN_BLDG_IDS,\s*\.\.\.HIDE,\s*\.\.\.ROAD_HIDE,\s*\.\.\.W1_HIDE\]\)/);
  assert.match(mainSrc, /import\('\.\/modules\/street_corridors\.js'\)/);

  const buildings = [
    { id: 'B01', h: 12, p: [[700, -1460], [700, -1440], [685, -1440], [685, -1460]] },
    { id: 'B02', h: 12, p: [[700, -1500], [700, -1480], [685, -1480], [685, -1500]] },
  ];
  const roads = [{ n: '人民南路', c: 'primary', w: 16, p: [[715, -1420], [715, -1540]] }];
  // Hide B02 by numeric index (1) to verify no freestanding shopfront spawns
  const bays = selectCoreShopFrontages({ buildings, roads, hiddenIds: new Set([1]) });
  assert.ok(bays.length > 0);
  assert.ok(bays.every((bay) => bay.z > -1470), 'hidden numeric-index building must not spawn shopfronts');
});

test('PR #121: cityassembler removes overhead poles along Renmin South Rd and bldgkit adds Renmin palette', () => {
  const asm = fs.readFileSync(path.join(APP_DIR, 'src/modules/cityassembler.js'), 'utf8');
  assert.match(asm, /inUndergroundPowerCorridor/);

  const bk = fs.readFileSync(path.join(APP_DIR, 'src/bldgkit.js'), 'utf8');
  assert.match(bk, /KIT_STREETS = \['红旗', '解放', '河东', '人民'\]/);
  assert.match(bk, /uKitLow\[25\]/);
  assert.match(bk, /uKitBody\[32\]/);
  assert.match(bk, /sp < 4\.5/);
});

test('PR #121: street_corridors defines complete S01 Renmin South Rd features', () => {
  assert.equal(RENMIN_CORRIDOR_SPEC.id, 'S01_renmin_south_rd');
  assert.ok(RENMIN_CORRIDOR_SPEC.southFenceSegs.length >= 1);
  assert.ok(RENMIN_CORRIDOR_SPEC.medianGreenSegs.length >= 4);
  assert.ok(RENMIN_CORRIDOR_SPEC.busBays.length === 4);
  assert.ok(RENMIN_CORRIDOR_SPEC.treeSpine.length >= 4);
  const src = fs.readFileSync(path.join(APP_DIR, 'src/modules/street_corridors.js'), 'utf8');
  assert.match(src, /renmin_gold_guardrails/);
  assert.match(src, /renmin_y_lamps/);
  assert.match(src, /renmin_bus_bay_red/);
  assert.match(src, /renmin_plane_trees/);
  assert.match(src, /noAO:\s*true/);
});
