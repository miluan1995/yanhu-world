import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { dedupeJunctions } from '../src/modules/storefronts.js';
import { filterKitPlacements } from '../src/modules/wave1_hero_buildings.js';

const ROOT = path.resolve(import.meta.dirname, '..', '..');

test('dedupeJunctions collapses tightly clustered Hongqi/Jiefang poles within 60m to 1 clean post', () => {
  const infra = JSON.parse(
    fs.readFileSync(path.join(ROOT, 'app', 'public', 'data', 'amap_roads_infra.json'), 'utf8'),
  );
  const hongqiCluster = (infra.junctions || []).filter(
    (j) => j?.name && j.name.includes('与') && Math.hypot(j.x - 80, j.z + 410) < 45,
  );
  assert.ok(hongqiCluster.length >= 3, `expected >=3 clustered junctions near Hongqi W St, got ${hongqiCluster.length}`);

  const deduped = dedupeJunctions(hongqiCluster, 60);
  assert.equal(deduped.length, 1);

  const fullDeduped = dedupeJunctions(infra.junctions || [], 60);
  assert.ok(fullDeduped.length < (infra.junctions || []).length);
});

test('filterKitPlacements drops floating W6_01/W6_04 and colliding W6_03 by default, preserving others', () => {
  const w6 = JSON.parse(
    fs.readFileSync(path.join(ROOT, 'app', 'public', 'data', 'wave6_street_kit_placements.json'), 'utf8'),
  ).placements;
  const filtered = filterKitPlacements(w6);
  assert.ok(filtered.length > 0 && filtered.length < w6.length);
  assert.equal(filtered.some((p) => ['W6_01', 'W6_03', 'W6_04'].includes(p.arch)), false);
  assert.equal(filtered.some((p) => p.arch === 'W6_02'), true);

  const restored = filterKitPlacements(w6, { includeLegacyW6: true });
  assert.equal(restored.length, w6.length);
});

test('lighting.js wires skyNight gradient uniform scaled by nightK without affecting daytime', () => {
  const src = fs.readFileSync(path.join(ROOT, 'app', 'src', 'lighting.js'), 'utf8');
  assert.match(src, /u\.skyNight\s*=\s*\{\s*value:\s*0\s*\}/);
  assert.match(src, /uniform float skyNight;/);
  assert.match(src, /this\.su\.skyNight\.value\s*=\s*nightK\s*\/\s*Math\.max\(this\.exposure,\s*1\.0\)/);
});
