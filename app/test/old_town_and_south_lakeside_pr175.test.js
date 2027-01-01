import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  N0_CORE_STREET_SIGNS,
  OLD_TOWN_WAYFINDING_SIGNS,
} from '../src/modules/street_corridors.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '../..');
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

test('PR #175: OLD_TOWN_WAYFINDING_SIGNS adds 5 unique cultural/south signs without altering N0_CORE_STREET_SIGNS', () => {
  assert.equal(N0_CORE_STREET_SIGNS.length, 14, 'preserve PR #169 core 14-sign count');
  assert.equal(OLD_TOWN_WAYFINDING_SIGNS.length, 5);
  const all = [...N0_CORE_STREET_SIGNS, ...OLD_TOWN_WAYFINDING_SIGNS];
  const ids = new Set(all.map((s) => s.id));
  assert.equal(ids.size, 19, 'all 19 street signs must have unique IDs');

  const titles = new Set(OLD_TOWN_WAYFINDING_SIGNS.map((s) => s.title));
  for (const t of ['盬街', '八一市场', '北阜巷', '阜巷', '盐湖大道']) {
    assert.ok(titles.has(t), `missing sign title ${t}`);
  }

  for (const sn of OLD_TOWN_WAYFINDING_SIGNS) {
    assert.ok(sn.z < 2000, `${sn.id} must stay north of Salt Lake Render Gate shots (z > 2000)`);
    assert.ok(Math.hypot(sn.x - 507.4, sn.z - 1078.1) > 250, `${sn.id} must stay clear of temple_noon`);
    // Ensure clear of Zhonglou core (95 m) and street_noon Hongqi East St corridor (x 600..1026, z -762..-583)
    assert.ok(Math.hypot(sn.x, sn.z) > 100, `${sn.id} must clear Zhonglou core`);
    const inStreetNoon = sn.x >= 560 && sn.x <= 1060 && sn.z >= -800 && sn.z <= -540;
    assert.equal(inStreetNoon, false, `${sn.id} must stay clear of street_noon`);
  }
});

test('PR #175: street_corridors.js renders old-town signs with night glow and clears saltlakeLink lamps around gantry', () => {
  const scSrc = read('app/src/modules/street_corridors.js');
  assert.match(scSrc, /for \(const sn of N0_CORE_STREET_SIGNS\) addStreetSign\(sn\);/);
  assert.match(scSrc, /for \(const sn of OLD_TOWN_WAYFINDING_SIGNS\) addStreetSign\(sn\);/);
  assert.match(scSrc, /streetSigns:\s*N0_CORE_STREET_SIGNS\.length \+ OLD_TOWN_WAYFINDING_SIGNS\.length/);
  const slStart = scSrc.indexOf('const slSpec = OUTER_HANDOFF_SPECS.saltlakeLink;');
  const slEnd = scSrc.indexOf('for (const gw of OUTER_HANDOFF_SPECS.gatewayTargets)', slStart);
  assert.ok(slStart > 0 && slEnd > slStart);
  assert.match(scSrc.slice(slStart, slEnd), /isNearN0Gantry\(lx, lz, n0GantryAnchors, 20\)/);
});
