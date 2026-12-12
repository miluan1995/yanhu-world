import test from 'node:test';
import assert from 'node:assert/strict';
import { resolveCrossSection, medianGreenVariant, XSEC_SPEC } from '../src/modules/xsec_kit.js';

test('xs.paving_ped: PED archetype selects granite_slab or brick_herringbone', () => {
  const g = resolveCrossSection({ w: 10, sw: 0, arch: 'PED', n: '南风广场步行街' });
  assert.equal(g.isPed, true);
  assert.equal(g.pedVariant, 'granite_slab');
  assert.equal(g.hasBike, false);

  const b = resolveCrossSection({ w: 8, sw: 0, arch: 'PED', n: '盬街历史街区' });
  assert.equal(b.isPed, true);
  assert.equal(b.pedVariant, 'brick_herringbone');
});

test('xs.side_sep & xs.bike: arterial road with sufficient sidewalk width allocates separator + bike lane', () => {
  const art = resolveCrossSection({ w: 14, sw: 9.0, arch: 'ART1' });
  assert.equal(art.isPed, false);
  assert.equal(art.hasSideSep, true);
  assert.equal(art.hasBike, true);
  assert.ok(art.sepW >= XSEC_SPEC.side_sep.minW && art.sepW <= XSEC_SPEC.side_sep.maxW);
  assert.ok(art.bikeW >= XSEC_SPEC.bike.minW && art.bikeW <= XSEC_SPEC.bike.maxW);
});

test('xs.median_green: CJJ 75 §4.2 threshold splits hedge_only (<1.5m) vs hedge_trees (>=1.5m)', () => {
  assert.equal(medianGreenVariant(0.4), 'none');
  assert.equal(medianGreenVariant(1.2), 'hedge_only');
  assert.equal(medianGreenVariant(2.4), 'hedge_trees');
});
