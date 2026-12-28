import json
from pathlib import Path
import shutil
import tempfile
import unittest

from compile_f1 import ROOT, compile_world, checked_glb, polygon, unique


class ContractTests(unittest.TestCase):
    def test_duplicate_or_missing_id_is_rejected(self):
        with self.assertRaises(ValueError):
            unique([{'id':'A'},{'id':'A'}], 'id', 'test')
        with self.assertRaises(ValueError):
            unique([{'id':None}], 'id', 'test')

    def test_invalid_geometry_is_rejected(self):
        for bad in ([], [[0,0],[1,1],[2,2]], [[0,0],[1,float('nan')],[2,0]]):
            with self.assertRaises(ValueError):
                polygon(bad)
        self.assertEqual(polygon([[0,0],[2,0],[2,2],[0,2]]),4)

    def test_wrong_glb_envelope_and_path_are_rejected(self):
        with tempfile.TemporaryDirectory() as d:
            root = Path(d)
            (root/'bad.glb').write_bytes(b'not a glb')
            with self.assertRaises(ValueError):
                checked_glb(root,'bad.glb')
            with self.assertRaises(ValueError):
                checked_glb(root,'../file.glb')


STREETS = ROOT/'app/public/data/streets'


@unittest.skipUnless((STREETS/'streets.json').is_file(), 'generate F1 before integration tests')
class RealF1Tests(unittest.TestCase):
    def test_real_inputs_compile_deterministically_without_promoting_estimates(self):
        a = compile_world(ROOT, STREETS)
        b = compile_world(ROOT, STREETS)
        self.assertEqual(a,b)
        ids = [fid for s in a['segments'] for fid in s['building_ids']]
        self.assertEqual(len(ids),130)
        self.assertEqual(len(set(ids)),130)
        self.assertEqual(len(a['segments']),7)
        self.assertEqual(a['summary']['verified_identity'],0)
        self.assertTrue(all(field['verified_value'] is None
                            for r in a['buildings'] for field in r['fields'].values()))
        self.assertTrue(all(r['collision']['polygon_xz_m'] == r['fields']['footprint']['source_value_xz_m']
                            for r in a['buildings']))

    def test_pilot_has_exact_ownership_and_legacy_metadata(self):
        a = compile_world(ROOT, STREETS, 'F1_d')
        self.assertEqual(len(a['segments']),1)
        self.assertEqual(len(a['buildings']),47)
        self.assertEqual({b['segment'] for b in a['buildings']},{'F1_d'})
        self.assertEqual(set(a['segments'][0]['lods']),{'0','1'})
        self.assertEqual(a['summary']['unverified_estimates'],47)

    def test_duplicate_ownership_and_corrupt_asset_fail_closed(self):
        with tempfile.TemporaryDirectory() as d:
            root = Path(d)/'streets'
            shutil.copytree(STREETS,root)
            p = root/'streets.json'
            j = json.loads(p.read_text())
            j['blocks'][1]['ids'][0] = j['blocks'][0]['ids'][0]
            p.write_text(json.dumps(j))
            with self.assertRaises(ValueError):
                compile_world(ROOT,root)
            shutil.copyfile(STREETS/'streets.json',p)
            (root/'blocks/F1_d.glb').write_bytes(b'bad')
            with self.assertRaises(ValueError):
                compile_world(ROOT,root,'F1_d')


if __name__ == '__main__':
    unittest.main()
