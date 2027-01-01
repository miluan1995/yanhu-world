import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ALL_OUTER_CORRIDOR_SPECS,
} from '../src/modules/outer_corridors.js';

const NARROW_WILLOW_IDS = [
  'F05_anyi_rd',
  'G05_huayuan_west_st',
  'G06_weisi_rd',
  'G08_leida_st',
  'G10_guanghua_rd',
  'H01_hongqi_west_ext',
  'H05_laoyunlin_rd',
  'H06_buqing_rd',
  'H07_gangcai_mid_rd',
  'H08_xingyuan_st',
];

const NEW_SIGN_IDS = [
  'anyi_rd_sign',
  'huayuan_w_sign',
  'weisi_rd_sign',
  'leida_st_sign',
  'guanghua_rd_sign',
  'gangcai_mid_sign',
  'xingyuan_st_sign',
];

test('PR #166: wayfinding totals reach >=39 streetNameSigns, >=18 busShelters, >=13 gantries', () => {
  assert.equal(ALL_OUTER_CORRIDOR_SPECS.length, 64);
  const allSigns = ALL_OUTER_CORRIDOR_SPECS.flatMap((s) => s.streetNameSigns || []);
  const allShelters = ALL_OUTER_CORRIDOR_SPECS.flatMap((s) => s.busShelters || []);
  const allGantries = ALL_OUTER_CORRIDOR_SPECS.flatMap((s) => s.gantries || []);

  assert.ok(allSigns.length >= 39, `expected >= 39 streetNameSigns, got ${allSigns.length}`);
  assert.ok(allShelters.length >= 18, `expected >= 18 busShelters, got ${allShelters.length}`);
  assert.ok(allGantries.length >= 13, `expected >= 13 gantries, got ${allGantries.length}`);
});

test('PR #166: all 10 narrow willow-cleared corridors declare >=1 streetNameSign', () => {
  const byId = new Map(ALL_OUTER_CORRIDOR_SPECS.map((s) => [s.id, s]));
  for (const id of NARROW_WILLOW_IDS) {
    const sp = byId.get(id);
    assert.ok(sp, `missing corridor ${id}`);
    assert.ok((sp.streetNameSigns || []).length >= 1, `${id} must declare >= 1 streetNameSign`);
  }
  const signIds = new Set(ALL_OUTER_CORRIDOR_SPECS.flatMap((s) => (s.streetNameSigns || []).map((x) => x.id)));
  for (const id of NEW_SIGN_IDS) assert.ok(signIds.has(id), `missing sign ${id}`);
  const shelterIds = new Set(ALL_OUTER_CORRIDOR_SPECS.flatMap((s) => (s.busShelters || []).map((x) => x.id)));
  assert.ok(shelterIds.has('anyi_rd_bus'), 'missing anyi_rd_bus shelter');
});

test('PR #166: all 7 new signs and anyi_rd_bus clear junctionCuts by >20m and sit outside N0', () => {
  for (const sp of ALL_OUTER_CORRIDOR_SPECS) {
    const items = [
      ...(sp.streetNameSigns || []).filter((x) => NEW_SIGN_IDS.includes(x.id)),
      ...(sp.busShelters || []).filter((x) => x.id === 'anyi_rd_bus'),
    ];
    for (const it of items) {
      const inN0 = it.x >= -836 && it.x <= 2479 && it.z >= -2314 && it.z <= 1713;
      assert.equal(inN0, false, `${it.id} must stay outside N0`);
      for (const [cx, cz, r] of sp.junctionCuts || []) {
        const d = Math.hypot(it.x - cx, it.z - cz);
        assert.ok(d > r + 20, `${it.id} too close to junctionCut (${cx},${cz}): d=${d.toFixed(1)} <= ${r + 20}`);
      }
    }
  }
});
