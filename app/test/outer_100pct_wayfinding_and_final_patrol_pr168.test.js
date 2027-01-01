import test from 'node:test';
import assert from 'node:assert/strict';
import { ALL_OUTER_CORRIDOR_SPECS } from '../src/modules/outer_corridors.js';

const PR168_SIGN_IDS = new Set([
  'e02_hedong_east_ext_sign', 'c02_shundi_st_sign', 'c03_anyi_east_rd_sign', 'c05_anyi_west_rd_sign',
  'c07_yudu_east_ext_sign', 'c09_yingbin_st_sign', 'c10_weifeng_st_sign', 'd03_huancheng_north_rd_sign',
  'd04_gongnong_west_st_sign', 'd05_subei_line_sign', 'd07_houan_hwy_sign', 'd08_fudan_ave_sign',
  'e06_yuntong_line_sign', 'e07_houfeng_line_sign', 'f01_gongnong_east_st_sign', 'f02_hanxin_rd_sign',
  'f03_zhouxi_rd_sign', 'f07_yingtai_rd_sign', 'g01_juntun_st_sign', 'g02_baiyuan_east_st_sign',
  'g03_kangjie_south_rd_sign', 'g04_huochang_rd_sign', 'g07_yongle_st_sign', 'g09_kudong_rd_sign',
  'g11_mianbei_st_sign', 'h03_binhu_east_ext_sign',
]);

test('PR #168: 100% outer wayfinding milestone — all 64 unique corridors declare >=1 streetNameSign', () => {
  assert.equal(ALL_OUTER_CORRIDOR_SPECS.length, 64);
  const corridorIds = ALL_OUTER_CORRIDOR_SPECS.map((s) => s.id);
  assert.equal(new Set(corridorIds).size, 64, 'corridor IDs must be unique');

  const unsigned = ALL_OUTER_CORRIDOR_SPECS.filter((s) => !(s.streetNameSigns?.length));
  assert.deepEqual(unsigned.map((s) => s.id), [], 'every outer corridor must declare >= 1 streetNameSign');

  const allSigns = ALL_OUTER_CORRIDOR_SPECS.flatMap((s) => s.streetNameSigns || []);
  const allShelters = ALL_OUTER_CORRIDOR_SPECS.flatMap((s) => s.busShelters || []);
  const allGantries = ALL_OUTER_CORRIDOR_SPECS.flatMap((s) => s.gantries || []);
  assert.ok(allSigns.length >= 64, `expected >= 64 streetNameSigns, got ${allSigns.length}`);
  assert.equal(new Set(allSigns.map((x) => x.id)).size, allSigns.length, 'streetNameSign IDs must be unique');
  assert.ok(allShelters.length >= 18, `expected >= 18 busShelters, got ${allShelters.length}`);
  assert.ok(allGantries.length >= 13, `expected >= 13 gantries, got ${allGantries.length}`);
});

test('PR #168: every streetNameSign has valid fields and stays strictly outside N0', () => {
  for (const sp of ALL_OUTER_CORRIDOR_SPECS) {
    for (const sn of sp.streetNameSigns || []) {
      assert.ok(typeof sn.id === 'string' && sn.id.length > 0, `invalid sign id on ${sp.id}`);
      assert.ok(typeof sn.title === 'string' && sn.title.length > 0, `invalid sign title on ${sn.id}`);
      assert.ok(typeof sn.sub === 'string' && sn.sub.length > 0, `invalid sign sub on ${sn.id}`);
      assert.ok(Number.isFinite(sn.x) && Number.isFinite(sn.z), `invalid sign coords on ${sn.id}`);
      const inN0 = sn.x >= -836 && sn.x <= 2479 && sn.z >= -2314 && sn.z <= 1713;
      assert.equal(inN0, false, `${sn.id} must remain outside N0`);
    }
  }
});

test('PR #168: all 26 newly added signs clear parent junctionCuts by >20m', () => {
  let checked = 0;
  for (const sp of ALL_OUTER_CORRIDOR_SPECS) {
    for (const sn of sp.streetNameSigns || []) {
      if (!PR168_SIGN_IDS.has(sn.id)) continue;
      checked++;
      for (const [cx, cz, r] of sp.junctionCuts || []) {
        const d = Math.hypot(sn.x - cx, sn.z - cz);
        assert.ok(d > r + 20, `${sn.id} too close to junctionCut (${cx},${cz}): d=${d.toFixed(1)} <= ${r + 20}`);
      }
    }
  }
  assert.equal(checked, 26, 'must verify all 26 newly added PR #168 signs');
});
