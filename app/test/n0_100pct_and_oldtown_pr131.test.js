import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  CORRIDOR_LAMP_OWNED_WAYS,
  ARTERIAL_EXT_SPECS,
  CONNECTOR_BRANCH_SPECS,
  OLD_TOWN_PED_SPECS,
} from '../src/modules/street_corridors.js';
import { OLD_TOWN_PED_NPC_ANCHORS } from '../src/modules/mobility_npc.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '../..');
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

test('PR #131: 100% N0 arterial extensions & connector branches resolve valid roads.json ways and lamp ownership (>= 34)', () => {
  assert.ok(CORRIDOR_LAMP_OWNED_WAYS.size >= 34);
  const rsRaw = JSON.parse(fs.readFileSync(path.join(ROOT, 'app/public/data/roads.json'), 'utf8'));
  const rs = Array.isArray(rsRaw) ? rsRaw : rsRaw.r || [];
  const byId = new Map(rs.map((r) => [r.id, r]));

  for (const id of [
    ARTERIAL_EXT_SPECS.jiefangSouth.wayA,
    ARTERIAL_EXT_SPECS.jiefangSouth.wayB,
    ARTERIAL_EXT_SPECS.hongqiEastExt.wayA,
    ARTERIAL_EXT_SPECS.hongqiEastExt.wayB,
    ARTERIAL_EXT_SPECS.zhongyinNorthExt.wayId,
    CONNECTOR_BRANCH_SPECS.westSecondary.wayId,
    ...CONNECTOR_BRANCH_SPECS.singleBranches.map((s) => s.wayId),
    CONNECTOR_BRANCH_SPECS.swDualBranch.wayA,
    CONNECTOR_BRANCH_SPECS.swDualBranch.wayB,
  ]) {
    assert.ok(CORRIDOR_LAMP_OWNED_WAYS.has(id), `missing owned lamp way: ${id}`);
    assert.ok(byId.get(id)?.p?.length >= 2, `missing roads.json way: ${id}`);
  }

  for (const id of [
    OLD_TOWN_PED_SPECS.gujie.wayId,
    ...OLD_TOWN_PED_SPECS.bayiMarket.wayIds,
    ...OLD_TOWN_PED_SPECS.alleys.map((a) => a.wayId),
  ]) {
    assert.ok(byId.get(id)?.p?.length >= 2, `missing old-town way: ${id}`);
  }

  const zlExcl = OLD_TOWN_PED_SPECS.gujie.excludeZones.find((z) => z.x === 0 && z.z === 0);
  assert.ok(zlExcl && zlExcl.r >= 90, 'Gujie must strictly exclude Zhonglou core >= 90 m');
});

test('PR #131: old-town stall meshes, lamp dedup, underground power, and lazy market walkers wired', () => {
  const sc = read('app/src/modules/street_corridors.js');
  for (const name of [
    'oldtown_stall_wood',
    'oldtown_stall_canopy_red',
    'oldtown_stall_canopy_indigo',
    'oldtown_stall_canopy_ochre',
    'oldtown_lantern_wires',
    'ext_connector_trees',
    'addOverheadLanternString',
    'addAlleyWallLampPost',
  ]) {
    assert.match(sc, new RegExp(name), `missing ${name} in street_corridors.js`);
  }

  assert.equal(OLD_TOWN_PED_NPC_ANCHORS.length, 6);
  assert.ok(OLD_TOWN_PED_NPC_ANCHORS.every((a) => a.isOuter === true));

  const signs = read('app/src/modules/signs.js');
  const kitv = read('app/src/modules/kitv.js');
  for (const id of ['way/141301345', 'way/357208506', 'way/215305019', 'way/296015846', 'way/1183483329']) {
    assert.match(signs, new RegExp(id));
    assert.match(kitv, new RegExp(id));
  }

  const asm = read('app/src/modules/cityassembler.js');
  for (const seg of ['\\[420, 288, 1214, 1241\\]', '\\[2195, -1240, 2780, -1555\\]', '\\[1087, -2249, 781, -3000\\]', '\\[230, -1014, 586, -152\\]', '\\[-390, -1019, -153, -1011\\]']) {
    assert.match(asm, new RegExp(seg));
  }
});
