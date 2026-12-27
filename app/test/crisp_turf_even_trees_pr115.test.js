import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const APP_DIR = path.resolve(__dirname, '..');

test('PR #115: ground4 sharpens turf borders with curbs and harmonizes rural tiles for R12 seam', () => {
  const g4 = fs.readFileSync(path.join(APP_DIR, 'src/modules/ground4.js'), 'utf8');
  assert.match(g4, /g4Curb/);
  assert.match(g4, /sharpGrass/);
  assert.match(g4, /ruralCol/);
  assert.match(g4, /inUrbanCore/);
  assert.match(g4, /uMoss/);
  assert.match(g4, /blkVar/);
  assert.match(g4, /g4Dapple/);
  assert.match(g4, /uPatch = g4n/);
});

test('PR #115: urban_lot_infill uses coprime stride 2657, covers outer R08/R10 bounds, and merges hedges before addMerged', () => {
  const infill = fs.readFileSync(path.join(APP_DIR, 'src/modules/urban_lot_infill.js'), 'utf8');
  assert.match(infill, /COURTYARD_BOUNDS = \{ x0: -960, x1: 2580, z0: -2350, z1: 1720 \}/);
  assert.match(infill, /2657/);
  assert.match(infill, /extraCourtyardCap = 1200/);
  assert.match(infill, /addBox\(turfG, 4\.8, 0\.72, 1\.1/);
  assert.ok(infill.indexOf('courtyardAdded') < infill.indexOf("addMerged(turfG, turfMat"), 'hedges must be queued before addMerged(turfG)');

  // Verify coprime stride distributes across all 4 quadrants incl. R08 (x < -820) and R10 (x > 2150)
  const bs = JSON.parse(fs.readFileSync(path.join(APP_DIR, 'public/data/buildings.json'), 'utf8')).b;
  const totalB = bs.length;
  const gcd = (a, b) => (b === 0 ? a : gcd(b, a % b));
  assert.equal(gcd(totalB, 2657), 1, `stride 2657 not coprime with ${totalB}`);
  let hitR08 = 0, hitR10 = 0, nw = 0, ne = 0, sw = 0, se = 0;
  for (let step = 0; step < Math.min(totalB, 3600); step++) {
    const b = bs[(step * 2657) % totalB];
    if (!b?.p?.length) continue;
    const x = b.p[0][0], z = b.p[0][1];
    if (x < -820) hitR08++;
    if (x > 2150) hitR10++;
    if (z < -300 && x < 820) nw++;
    else if (z < -300) ne++;
    else if (x < 820) sw++;
    else se++;
  }
  assert.ok(nw > 400 && ne > 400 && sw > 400 && se > 200, `unbalanced quadrant coverage: ${JSON.stringify({ nw, ne, sw, se })}`);
  assert.ok(hitR08 > 0 && hitR10 > 0, `outer regions missed: R08=${hitR08}, R10=${hitR10}`);
});
