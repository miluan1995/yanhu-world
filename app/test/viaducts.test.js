import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createTerrainOracle } from '../src/core/terrain_oracle.js';
import { sampleViaductSurface, BRIDGE_LABELS } from '../src/modules/viaducts.js';

const VIADUCTS_PATH = path.resolve(import.meta.dirname, '..', 'public', 'data', 'viaducts.json');

test('viaducts.json compiles cleanly with required interchanges, rail viaducts, footbridges, piers and abutments', () => {
  assert.equal(fs.existsSync(VIADUCTS_PATH), true);
  const data = JSON.parse(fs.readFileSync(VIADUCTS_PATH, 'utf-8'));
  assert.equal(data.schema, 'yanhu-viaducts/1');
  assert.ok(Array.isArray(data.spans) && data.spans.length >= 250);
  assert.ok(Array.isArray(data.piers) && data.piers.length > 400);
  assert.ok(Array.isArray(data.abutments) && data.abutments.length > 100);

  const icIds = new Set(data.spans.map((s) => s.ic).filter(Boolean));
  for (const reqIc of ['IC04', 'IC05', 'IC06', 'IC08', 'IC16', 'RV01', 'FB1', 'FB2', 'FB3']) {
    assert.equal(icIds.has(reqIc), true, `missing expected interchange/bridge ${reqIc}`);
  }

  for (const sp of data.spans) {
    assert.ok(sp.pts.length >= 2);
    assert.ok(Number.isFinite(sp.w) && sp.w > 0);
    for (const [x, z, zr] of sp.pts) {
      assert.ok(Number.isFinite(x) && Number.isFinite(z) && Number.isFinite(zr) && zr >= 0);
    }
  }
});

test('core/terrain_oracle supports multi-level decks only when refY is supplied', () => {
  const oracle = createTerrainOracle({ isShot: false });
  oracle.registerSource('n0', { priority: 10, heightAt: () => 100 });
  const spans = [
    {
      kind: 'deck',
      w: 12,
      bb: [0, -10, 50, 10],
      pts: [[0, 0, 0], [50, 0, 6]],
    },
  ];
  oracle.registerDeck('viaducts', (x, z, refY, groundY) => sampleViaductSurface(spans, x, z, refY, groundY));

  // Trees/props query ground-only (refY === null): must return 100, never deck height
  assert.equal(oracle.sample(25, 0), 100);
  assert.equal(oracle.sample(25, 0, null), 100);

  // Walking underneath the bridge (refY near ground 100): stays at 100
  assert.equal(oracle.sample(25, 0, 100), 100);

  // Walking/driving onto bridge deck at mid-ramp (deckY = 103, refY = 102.8): snaps up onto deck!
  assert.ok(Math.abs(oracle.sample(25, 0, 102.8) - 103) < 1e-6);

  // Outside bridge width (z = 20): returns terrain 100
  assert.equal(oracle.sample(25, 20, 103), 100);
});

test('sampleViaductSurface skips rail viaducts and out-of-range vertical jumps', () => {
  const railSpan = [
    { kind: 'rail', w: 11.5, bb: [0, -10, 50, 10], pts: [[0, 0, 12], [50, 0, 12]] },
  ];
  assert.equal(sampleViaductSurface(railSpan, 25, 0, 112, 100), null);

  const highRoad = [
    { kind: 'deck', w: 12, bb: [0, -10, 50, 10], pts: [[0, 0, 8], [50, 0, 8]] },
  ];
  // refY = 100 cannot teleport straight up +8m onto bridge
  assert.equal(sampleViaductSurface(highRoad, 25, 0, 100, 100), null);
  // refY = 107.5 on bridge stays smoothly on deck (108)
  assert.equal(sampleViaductSurface(highRoad, 25, 0, 107.5, 100), 108);
});

test('terrain_oracle rejects depressed -50.25m far city-hole floor and preserves real mountains', () => {
  const oracle = createTerrainOracle({ isShot: false });
  const n0Ext = { x0: -819, x1: 2462, z0: -2297, z1: 1696 };
  oracle.registerSource('n0', { priority: 10, heightAt: () => 5.0 });
  oracle.registerSource('saltlake_far', {
    priority: 20,
    excludeBounds: n0Ext,
    heightAt: (x) => {
      const h = x < 0 ? -50.25 : 120.0;
      return Number.isFinite(h) && h > -43.5 ? h : null;
    },
  });

  // Just outside N0 with no city tile loaded yet: -50.25m hole rejected, falls back cleanly to N0 (5.0m)
  assert.equal(oracle.sample(-615, -2320), 5.0);
  // Real Zhongtiao Mountain elevation (> -43.5m) preserved cleanly
  assert.equal(oracle.sample(3000, 4000), 120.0);
});

test('BRIDGE_LABELS covers all 12 flagship municipal bridges and footbridges', () => {
  for (const id of ['IC04', 'IC05', 'IC06', 'IC07', 'IC08', 'IC11', 'IC12', 'IC13', 'IC16', 'FB1', 'FB2', 'FB3']) {
    assert.ok(typeof BRIDGE_LABELS[id] === 'string' && BRIDGE_LABELS[id].length >= 2, `missing label ${id}`);
  }
});
