"""Unit tests for stable-ID building data joins; no Blender runtime required."""
import json
import tempfile
import unittest
from pathlib import Path
from yanhu_building_kit.data_loader import load_building_record

class BuildingLoaderTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        root = Path(self.tmp.name)
        self.buildings = root / "buildings.json"
        self.facades = root / "facades.json"
        self.floors = root / "floors.json"
        self.preset = root / "preset.json"
        self._write(self.buildings, {"b":[{"id":"B03533","h":10,"y":2.68,
            "p":[[0,0],[10,0],[10,-8],[0,-8]]}]})
        self._write(self.facades, {"city":{"n":["x"],"s":["5"],"c":["#a89a86"],"shop":["1"]},
            "styles":{"5":{"name":"oldshop","floor":3.4}}})
        self._write(self.floors, {"b":{"B03533":[2.765,3.4,4.0]}})
        self._write(self.preset, {"building_id":"B03533","archetype":"residential_retail",
            "seed":3533,"photo_verified":False,"confidence":{"dimensions":0.55,"visual":0.25},
            "overrides":{"height_m":10.0}})
    def tearDown(self):
        self.tmp.cleanup()
    @staticmethod
    def _write(path, value):
        path.write_text(json.dumps(value), encoding="utf-8")
    def load(self):
        return load_building_record("B03533",self.buildings,self.facades,self.floors,self.preset)
    def test_joins_stable_id_and_source_fields(self):
        r=self.load()
        self.assertEqual(r.building_id,"B03533")
        self.assertEqual(r.facade_style_name,"oldshop")
        self.assertTrue(r.is_shop)
        self.assertEqual(r.ground_m,4.0)
        self.assertEqual(r.height_m,10.0)
        self.assertEqual(r.seed,3533)
        self.assertFalse(r.photo_verified)
        self.assertEqual(r.footprint,((0.0,-0.0),(10.0,-0.0),(10.0,8.0),(0.0,8.0)))
    def test_rejects_string_photo_verified(self):
        self._write(self.preset,{"building_id":"B03533","photo_verified":"false"})
        with self.assertRaisesRegex(ValueError,"photo_verified"):
            self.load()
    def test_rejects_misaligned_facade_arrays(self):
        self._write(self.facades,{"city":{"n":["x"],"s":[],"c":["#fff"],"shop":["1"]},"styles":{}})
        with self.assertRaisesRegex(ValueError,"lengths"):
            self.load()
    def test_rejects_non_finite_height(self):
        self._write(self.preset,{"building_id":"B03533","overrides":{"height_m":float("nan")}})
        with self.assertRaisesRegex(ValueError,"finite"):
            self.load()

if __name__ == "__main__":
    unittest.main()
