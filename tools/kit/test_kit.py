"""Unit tests for tools/kit (kit-1). Run: python3 -m unittest tools/kit/test_kit.py -v   (from the repo root)"""
import copy, os, sys, unittest

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import kit as K   # noqa: E402


class KitManifest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.kit = K.load()

    def test_validates_clean(self):
        self.assertEqual(K.validate(self.kit), [])

    def test_every_archetype_has_a_row_and_pieces(self):
        for a in K.A.ARCH:
            self.assertIn(a, self.kit['archetypes'])
            self.assertTrue(K.pieces_for(self.kit, a), a)

    def test_cross_section_mapping_follows_the_archetype(self):
        ped = K.pieces_for(self.kit, 'PED')
        self.assertNotIn('xs.lane', ped); self.assertIn('xs.paving_ped', ped)
        art2 = K.pieces_for(self.kit, 'ART2')
        self.assertIn('xs.median_green', art2)          # median 2.5 m ≥ 1.5 → planted (CJJ 75) with a hedge
        self.assertNotIn('xs.median', art2)
        self.assertIn('fu.lamp_double', art2)           # 两幅 → 中心对称 (CJJ 45)
        loc = K.pieces_for(self.kit, 'LOC')
        self.assertNotIn('xs.median_green', loc); self.assertIn('xs.centre_line', loc)
        art4 = K.pieces_for(self.kit, 'ART4')
        for i in ('xs.side_sep', 'xs.bike', 'fu.lamp_cobra', 'fu.lamp_double'): self.assertIn(i, art4)

    def test_building_grid_is_3M(self):
        g = self.kit['grid']
        for b in g['bays']: self.assertAlmostEqual(b / 0.3, round(b / 0.3), places=6)
        self.assertNotAlmostEqual(g['bay_legacy'] / 0.3, round(g['bay_legacy'] / 0.3), places=3)   # 3.4 m is the legacy, off-grid bay

    def test_lamp_density_is_cjj45(self):
        e = K.estimate(self.kit, 'ART2')
        self.assertAlmostEqual(e['counts']['fu.lamp_double'], 100 / round(0.85 * 3 * 12), places=2)   # one centre row, H 12 m (kit-2: S rounded = archetypes.params lamp_s)
        for a, row in self.kit['archetypes'].items():   # kit-2: the placed spacing stays within CJJ 45 S ≤ 3H
            self.assertEqual(row['lamp_s'], round(0.85 * 3 * row['lamp_h']), a); self.assertLessEqual(row['lamp_s'], 3 * row['lamp_h'], a)
        e = K.estimate(self.kit, 'ART1')
        self.assertAlmostEqual(e['counts']['fu.lamp_cobra'], 2 * 100 / round(0.85 * 3 * 10), places=2)   # 双侧对称, H 10 m

    def test_budget_findings(self):
        art2 = K.estimate(self.kit, 'ART2')
        self.assertTrue(art2['over']['furniture'])        # the champagne median railing (584 tris / 2.5 m) blows the per-100 m cap
        self.assertIn('fu.rail_median', art2['hogs'])
        for a in ('COL1', 'LOC', 'PED'): self.assertFalse(any(K.estimate(self.kit, a)['over'].values()), a)

    def test_validator_catches_breakage(self):
        k = copy.deepcopy(self.kit)
        k['archetypes']['LOC']['furniture'].append('fu.nope')
        k['pieces']['fu.bin']['status'] = 'maybe'
        k['pieces']['xs.lane']['tex'] = 'kit:asphalt_xx'
        k['grid']['bays'].append(3.4)
        del k['archetypes']['PED']
        e = '\n'.join(K.validate(k))
        for s in ('fu.nope', 'bad status', 'no slot asphalt_xx', 'not a multiple of building_h', 'PED has no kit row'): self.assertIn(s, e)


if __name__ == '__main__':
    unittest.main()
