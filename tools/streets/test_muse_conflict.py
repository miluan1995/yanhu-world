"""Do not apply unresolved building claims to legacy F1 geometry."""
import sys
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / 'tools/streets'))
import gen_block


class MuseConflict(unittest.TestCase):
    def test_all_candidate_overrides_are_quarantined(self):
        _, buildings, facades, idx, muse = gen_block.load_block('F1')
        fid = 'B03535'
        bi = idx[fid]
        b = buildings[bi]
        c = facades['city']
        fac = (int(c['s'][bi], 36), int(c['shop'][bi]), c['c'][bi])
        se = c.get('se', {}).get(str(bi))
        base = gen_block.build_building(b, bi, fac, facades['styles'], se, None)[2]
        claim = dict(
            muse[fid],
            floors=100,
            height_m=999,
            roof='平顶',
            facade={'shop_ground': not bool(fac[1]), 'material': '彩钢', 'colour_hex': '#ff00ff'},
            flags=['【待确认】'],
        )
        actual = gen_block.build_building(b, bi, fac, facades['styles'], se, claim)[2]
        self.assertEqual(actual['height_m'], b['h'])
        self.assertEqual(actual['floors'], base['floors'])
        self.assertEqual(actual['shop'], base['shop'])
        self.assertEqual(actual['roof'], base['roof'])
        self.assertEqual(actual['detail'], base['detail'])
        self.assertTrue(any('quarantined' in f for f in actual['flags']))


if __name__ == '__main__':
    unittest.main()
