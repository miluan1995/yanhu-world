import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  AREA_A_CORRIDOR_SPECS,
  isOuterCorridorOwned,
  extractOuterCorridorRuns,
} from '../src/modules/outer_corridors.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '../..');
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

test('PR #141: AREA_A_CORRIDOR_SPECS encodes all 5 verified East New Town corridors', () => {
  const byId = new Map(AREA_A_CORRIDOR_SPECS.map((s) => [s.id, s]));
  assert.equal(AREA_A_CORRIDOR_SPECS.length, 5);
  assert.equal(byId.get('E01_xueyuan_rd')?.medianKind, 'gold_fence');
  assert.equal(byId.get('E01_xueyuan_rd')?.lampStyle, 'silver_y');
  assert.equal(byId.get('E02_hedong_east_ext')?.medianKind, 'green_belt');
  assert.equal(byId.get('E02_hedong_east_ext')?.bikeLane, 'full_red');
  assert.equal(byId.get('E02_hedong_east_ext')?.lampPos, 'center');
  assert.equal(byId.get('E02_hedong_east_ext')?.treePalette, 'cedar_broadleaf');
  assert.equal(byId.get('E03_hongqi_east_ext')?.medianKind, 'double_yellow');
  assert.equal(byId.get('E03_hongqi_east_ext')?.sideGuardrail, 'green_white_arch');
  assert.equal(byId.get('E04_yuxi_rd')?.lampStyle, 'charcoal_y_flat');
  assert.equal(byId.get('E04_yuxi_rd')?.bikeLane, 'junction_red');
  assert.equal(byId.get('E05_puan_st')?.roadName, '辅安街');
  assert.equal(byId.get('E05_puan_st')?.treePalette, 'broadleaf_cypress_plum');
});

test('PR #141: isOuterCorridorOwned isolates Area A bounds and never claims N0 or unrelated roads', () => {
  assert.equal(isOuterCorridorOwned('学苑路', 2550, -2250), true);
  assert.equal(isOuterCorridorOwned('河东东街', 3380, -2320), true);
  assert.equal(isOuterCorridorOwned('河东东街', 1200, -1350), false, 'N0 core S03 must stay owned by street_corridors.js');
  assert.equal(isOuterCorridorOwned('红旗东街', 3165, -1765), true);
  assert.equal(isOuterCorridorOwned('红旗东街', 1500, -950), false, 'N0 core S04 must stay untouched');
  assert.equal(isOuterCorridorOwned('禹西路', 2995, -2845), true);
  assert.equal(isOuterCorridorOwned('辅安街', 3120, -3380), true);
  assert.equal(isOuterCorridorOwned('解放路', 3120, -3380), false);
});

test('PR #141: extractOuterCorridorRuns pairs all 5 real Area A streets outside N0', () => {
  const atlas = JSON.parse(read('app/public/data/city_atlas.json'));
  const world = JSON.parse(read('app/public/data/world.json'));
  const n0 = world.extent;
  for (const spec of AREA_A_CORRIDOR_SPECS) {
    const runs = extractOuterCorridorRuns(atlas.roads, spec, n0);
    assert.ok(runs.length > 0, `expected runs for ${spec.id}`);
    let pairedSamples = 0;
    for (const run of runs) {
      for (const s of run.samples) {
        if (s.paired) pairedSamples++;
        assert.ok(
          !(s.x >= n0.x0 - 16 && s.x <= n0.x1 + 16 && s.z >= n0.z0 - 16 && s.z <= n0.z1 + 16),
          `${spec.id} sample leaked inside N0: (${s.x}, ${s.z})`
        );
      }
    }
    assert.ok(pairedSamples >= 10, `${spec.id} expected paired dual-carriageway samples, got ${pairedSamples}`);
  }
});

test('PR #141: outerfurniture.js dedupes owned corridors and main.js wires outer_corridors', () => {
  const of = read('app/src/modules/outerfurniture.js');
  assert.match(of, /import\s+\{\s*isOuterCorridorOwned\s*\}\s+from\s+'\.\/outer_corridors\.js'/);
  assert.match(of, /isOuterCorridorOwned\(r\.n,\s*lx,\s*lz\)/);
  assert.match(of, /isOuterCorridorOwned\(r\.n,\s*mx,\s*mz\)/);
  assert.match(of, /isOuterCorridorOwned\(r\.n,\s*bx,\s*bz\)/);

  const main = read('app/src/main.js');
  assert.match(main, /import\('\.\/modules\/outer_corridors\.js'\)/);
  assert.match(main, /window\.__syncOuterCorridors\?\.\(\)/);

  const oc = read('app/src/modules/outer_corridors.js');
  assert.match(oc, /otherRoadGrid/);
  assert.match(oc, /const inCrossRoad =/);
});
