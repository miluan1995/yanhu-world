import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  isNearN0Gantry,
  OUTER_HANDOFF_SPECS,
  N0_GANTRY_PANEL_SPECS,
  resolveGantryFacePanels,
} from '../src/modules/street_corridors.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '../..');
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

test('PR #174: isNearN0Gantry clears lamp poles within 20 m and spares outer poles', () => {
  const anchors = [
    { x: -455, z: -762 },
    { x: 2703, z: -1511 },
    { x: 830, z: -2880 },
  ];
  assert.equal(isNearN0Gantry(2703, -1511, anchors, 20), true);
  assert.equal(isNearN0Gantry(2718, -1518, anchors, 20), true);
  assert.equal(isNearN0Gantry(2730, -1525, anchors, 20), false);
  assert.equal(isNearN0Gantry(830, -2865, anchors, 20), true);
  assert.equal(isNearN0Gantry(830, -2855, anchors, 20), false);
  assert.equal(isNearN0Gantry(0, 0, [], 20), false);
});

test('PR #174: gw_hongqi_e centers across paired ways and all extension/connector hedges slope continuously', () => {
  const gwHq = OUTER_HANDOFF_SPECS.gatewayTargets.find((g) => g.id === 'gw_hongqi_e');
  assert.equal(gwHq?.pairWayId, 'way/1178733946', 'gw_hongqi_e must pair with way/1178733946 to center across both carriageways');
  assert.ok(gwHq.targetX <= 2460, 'gw_hongqi_e must stay inside N0 world.extent.x1 so boot-time sampleY never buries it');

  const scSrc = read('app/src/modules/street_corridors.js');
  // Verify no flat addOrientedBox(curbG/hedgeG/hedgeTopG) remains inside extension/connector loops
  const extStart = scSrc.indexOf('const hqE = ARTERIAL_EXT_SPECS.hongqiEastExt;');
  const extEnd = scSrc.indexOf('const swDual = CONNECTOR_BRANCH_SPECS.swDualBranch;', extStart);
  assert.ok(extStart > 0 && extEnd > extStart);
  const extSlice = scSrc.slice(extStart, extEnd);
  assert.doesNotMatch(extSlice, /addOrientedBox\(hedgeG,/);
  assert.doesNotMatch(extSlice, /addOrientedBox\(hedgeTopG,/);
  assert.doesNotMatch(extSlice, /addOrientedBox\(hqRailGreenG,/);
  const slopedMatches = extSlice.match(/addSlopedRoadsideHedge\(/g) || [];
  assert.equal(slopedMatches.length, 3, 'hongqiEastExt, zhongyinNorthExt, and buildSingleConnector must all use addSlopedRoadsideHedge');
  assert.match(extSlice, /isNearN0Gantry\(/);
});

test('PR #174: gw_hongqi_e and gw_zhongyin_n resolve bidirectional Chinese guide panels cleanly', () => {
  const hqOut = resolveGantryFacePanels(N0_GANTRY_PANEL_SPECS.gw_hongqi_e, -0.875, 0.484);
  assert.match(hqOut['-1']['-1'].title, /红旗东街/);
  assert.match(hqOut['1']['1'].title, /机场大道/);

  const zyOut = resolveGantryFacePanels(N0_GANTRY_PANEL_SPECS.gw_zhongyin_n, 0.378, 0.926);
  assert.match(zyOut['-1']['-1'].title, /中银南路/);
  assert.match(zyOut['1']['1'].title, /中银大道/);
});
