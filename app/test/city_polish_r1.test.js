import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  polyAreaAndMinWidth,
  evaluateBuildingSliver,
  applyCivicOverride,
  isCivicOverridden,
} from '../src/core/bldg_sanitise.js';
import { lampPoolStrength, lampPoolBeam, lampPoolThrow } from '../src/modules/lightpool.js';

const ROOT = path.resolve(import.meta.dirname, '..', '..');

const rect = (w, l) => [[0, 0], [w, 0], [w, l], [0, l]];

test('evaluateBuildingSliver hides extreme tall paper-thin slivers and caps narrow spikes', () => {
  const m = polyAreaAndMinWidth(rect(2.11, 8.5));
  assert.ok(Math.abs(m.area - 17.935) < 0.05);
  assert.ok(Math.abs(m.minW - 2.11) < 0.05);

  // B03548-shaped (Jiefang Road sliver)
  assert.equal(evaluateBuildingSliver(rect(2.11, 8.5), 15.1).action, 'hide');
  // B05550-shaped (Nanfeng Plaza extreme tall sliver)
  assert.equal(evaluateBuildingSliver(rect(2.12, 6.4), 35.2).action, 'hide');
  // B05533-shaped (area=22.5, minW=3.01, h=12.0)
  assert.equal(evaluateBuildingSliver(rect(3.01, 7.47), 12.0).action, 'hide');
  // Narrow spike capped to realistic height
  const cap = evaluateBuildingSliver(rect(3.2, 11.8), 22.0);
  assert.equal(cap.action, 'cap');
  assert.ok(cap.h <= 9.6 && cap.h >= 6.5, `unexpected capped height: ${cap.h}`);
  // Low guardhouse/kiosk kept intact
  assert.equal(evaluateBuildingSliver(rect(2.2, 3.0), 3.6).action, 'keep');
  // Normal building kept intact
  assert.equal(evaluateBuildingSliver(rect(12, 24), 18.0).action, 'keep');
});

test('applyCivicOverride upgrades Nanfeng Plaza west backdrop and rolls back cleanly', () => {
  const orig = { s: 8, shop: 0, color: '#b9c6d1', bay: 6, floor: 6 };
  const on = applyCivicOverride('B05534', orig, '0', true);
  assert.equal(on.fac.s, 12);
  assert.equal(on.rf, 'f');
  assert.equal(applyCivicOverride('B05532', orig, '0', true).fac.s, 12);
  assert.equal(applyCivicOverride('B05540', orig, '0', true).fac.s, 12);

  const off = applyCivicOverride('B05534', orig, '0', false);
  assert.deepEqual(off.fac, orig);
  assert.equal(off.rf, '0');

  const untouched = applyCivicOverride('B99999', orig, '0', true);
  assert.deepEqual(untouched.fac, orig);
});

test('lampPoolStrength and lampPoolBeam boost arterial lamps only and preserve prop brightness', () => {
  assert.ok(lampPoolStrength(true) > lampPoolStrength(false));
  assert.equal(lampPoolStrength(false), 0.12);
  assert.ok(lampPoolBeam(10.7, true) < lampPoolBeam(10.7, false));
  assert.equal(lampPoolBeam(4.0, true), 2.2);
  assert.equal(lampPoolBeam(10.7, false), 2.2);

  const lpSrc = fs.readFileSync(path.join(ROOT, 'app/src/modules/lightpool.js'), 'utf8');
  assert.match(lpSrc, /const PROP_STRENGTH = 0\.12/, 'prop lighting stays decoupled from ground pool boost');
  assert.match(lpSrc, /lpool_boost/, '?lpool_boost=0 rollback switch present');
});

test('civic halls drop shop props and arterial pools throw over the carriageway', () => {
  assert.equal(isCivicOverridden('B05540', true), true);
  assert.equal(isCivicOverridden('B05540', false), false);
  assert.equal(isCivicOverridden('B99999', true), false);
  const caSrc = fs.readFileSync(path.join(ROOT, 'app/src/modules/cityassembler.js'), 'utf8');
  assert.match(caSrc, /isCivicOverridden\(b\.id\)/);
  assert.ok(lampPoolThrow(10.7, true) > 3);
  assert.equal(lampPoolThrow(4, true), 0);
  assert.equal(lampPoolThrow(10.7, false), 0);
});

test('main.js integrates sliver sanitiser and civic override with hidden-id sync', () => {
  const mainSrc = fs.readFileSync(path.join(ROOT, 'app/src/main.js'), 'utf8');
  assert.match(mainSrc, /evaluateBuildingSliver/);
  assert.match(mainSrc, /applyCivicOverride/);
  assert.match(mainSrc, /HIDDEN_BLDG_IDS\.add\(BID\)/);
  assert.match(mainSrc, /window\.__yhSliverStats/);
});
