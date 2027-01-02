import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  ALL_OUTER_CORRIDOR_SPECS,
  extractOuterCorridorRuns,
  buildOuterCorridorTrafficTracks,
} from '../src/modules/outer_corridors.js';

const ROOT = path.resolve(import.meta.dirname, '..', '..');
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

function segDist(px, pz, ax, az, bx, bz) {
  const dx = bx - ax, dz = bz - az, l2 = dx * dx + dz * dz || 1;
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (pz - az) * dz) / l2));
  return Math.hypot(px - (ax + dx * t), pz - (az + dz * t));
}

test('PR #192: cityassembler buries Hongqi West Extension poles and skips elevated outer tree pits', () => {
  const src = read('app/src/modules/cityassembler.js');
  // Preserve PR #124 lock verbatim while extending underground corridor westward
  assert.match(src, /\[-90, -290, -1210, 185\],/);
  assert.match(src, /\[-1210, 185, -1985, 520\],/);
  assert.match(src, /export function shouldSkipElevatedTreePit\(/);
  assert.match(src, /if \(shouldSkipElevatedTreePit\(x, z, y, cy, \{ x0: n0x0, x1: n0x1, z0: n0z0, z1: n0z1 \}\)\) continue;/);

  // Extract pure function for direct numeric verification (avoids importing browser-only Three.js addons in Node)
  const m = src.match(/export function shouldSkipElevatedTreePit\([\s\S]*?\n\}/);
  assert.ok(m, 'shouldSkipElevatedTreePit definition not found');
  const fn = new Function(`${m[0].replace(/^export /, '')}; return shouldSkipElevatedTreePit;`)();
  assert.equal(fn(2082, -3256, 8.95, 2.90), true);
  assert.equal(fn(500, -500, 8.95, 2.90), false);
  assert.equal(fn(3204, -6429, 10.2, 10.19), false);
});

test('PR #192: city.js exports and applies isBuriedUnderElevatedDeck strictly outside N0', () => {
  const src = read('app/src/city.js');
  const m = src.match(/export function isBuriedUnderElevatedDeck\([\s\S]*?\n\}/);
  assert.ok(m, 'isBuriedUnderElevatedDeck definition not found');
  const fn = new Function(`${m[0].replace(/^export /, '')}; return isBuriedUnderElevatedDeck;`)();
  assert.equal(fn(2082, 2.9, -3256, 8.95), true);
  assert.equal(fn(600, 2.9, -583, 8.95), false);
  assert.equal(fn(2082, 2.9, -3256, 3.1), false);
  assert.equal(fn(2082, 2.9, -3256, 20.0), false);

  assert.match(src, /const isBuried = \(v\) => !!\(surfGround && isBuriedUnderElevatedDeck\(v\.x, v\.y, v\.z, surfGround\(v\.x, v\.z\)\)\);/);
  assert.match(src, /if \(\(clearInRoad && clearInRoad\(vv\.x, vv\.z\)\) \|\| isBuried\(vv\)\) return -1;/);
  assert.match(src, /if \(!SP && \(\(clearInRoad && clearInRoad\(v\.x, v\.z\)\) \|\| isBuried\(v\)\)\) continue;/);
});

test('PR #192: E01 junctionCuts covers actual Yudu×Xueyuan intersection and ALL 53 corridors have zero uncovered viaduct overlaps', () => {
  const byId = new Map(ALL_OUTER_CORRIDOR_SPECS.map((s) => [s.id, s]));
  const e01 = byId.get('E01_xueyuan_rd');
  assert.ok(e01?.junctionCuts?.some(([x, z, r]) => x === 2085 && z === -3318 && r === 30));
  assert.ok(e01?.junctionCuts?.some(([x, z, r]) => x === 2096 && z === -3274 && r === 52));
  assert.ok(!byId.get('E07_houfeng_line')?.underpassLampPools, 'E07_houfeng_line is its own overpass');

  const atlas = JSON.parse(read('app/public/data/city_atlas.json'));
  const vd = JSON.parse(read('app/public/data/viaducts.json'));
  const spans = vd.spans || vd || [];

  const uncoveredReport = [];
  for (const sp of ALL_OUTER_CORRIDOR_SPECS) {
    for (const c of sp.viaductCuts || []) {
      assert.equal(c.length, 5, `${sp.id} viaductCuts entry must be 5-tuple`);
    }
    const runs = extractOuterCorridorRuns(atlas.roads, sp);
    let uncovered = 0;
    for (const r of runs) {
      for (const s of r.samples) {
        let cut = false;
        for (const [ax, az, bx, bz, rad] of sp.viaductCuts || []) {
          if (segDist(s.x, s.z, ax, az, bx, bz) < rad) { cut = true; break; }
        }
        if (!cut) {
          for (const [cx, cz, cr] of sp.junctionCuts || []) {
            if (Math.hypot(s.x - cx, s.z - cz) < cr) { cut = true; break; }
          }
        }
        if (cut) continue;
        for (const v of spans) {
          if ((v.zmax || 0) < 3.5 || !Array.isArray(v.pts)) continue;
          let hit = false;
          for (let i = 1; i < v.pts.length; i++) {
            const a = v.pts[i - 1], b = v.pts[i];
            if (Math.max(a[2] || 0, b[2] || 0) < 2.2) continue;
            if (segDist(s.x, s.z, a[0], a[1], b[0], b[1]) < 15) {
              uncovered++;
              hit = true;
              break;
            }
          }
          if (hit) break;
        }
      }
    }
    if (uncovered > 0) uncoveredReport.push(`${sp.id}: ${uncovered}`);
  }
  assert.deepEqual(uncoveredReport, [], `uncovered viaduct overlaps remain: ${uncoveredReport.join(', ')}`);

  const tracks = buildOuterCorridorTrafficTracks(atlas.roads, ALL_OUTER_CORRIDOR_SPECS, null, { maxTracks: 20 });
  assert.ok(tracks.length >= 12, `expected >= 12 outer traffic tracks, got ${tracks.length}`);
});
