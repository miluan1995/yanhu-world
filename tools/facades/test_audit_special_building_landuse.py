"""Regression tests for special-building land-use overlap auditing."""
import json
import tempfile
import unittest
from pathlib import Path

from shapely.geometry import Polygon

from tools.facades.audit_special_building_landuse import audit, load_buildings


def feature(category, polygon, name):
    return {
        "index": 0,
        "category": category,
        "raw_tag": category,
        "name": name,
        "geometry": polygon,
    }


class LanduseOverlapAuditTests(unittest.TestCase):
    def test_same_class_polygons_are_unioned_before_ranking(self):
        building = Polygon([(0, 0), (10, 0), (10, 10), (0, 10)])
        landuse = [
            feature("industrial", Polygon([(0, 0), (6, 0), (6, 10), (0, 10)]), "厂区东"),
            feature("industrial", Polygon([(4, 0), (10, 0), (10, 10), (4, 10)]), "厂区西"),
            feature("school", Polygon([(0, 0), (3, 0), (3, 10), (0, 10)]), "学校"),
        ]
        rows = audit(
            {"B00001": {"index": 1, "geometry": building, "height_m": 8.0}},
            landuse,
        )
        row = rows[0]
        self.assertEqual(row["primary_landuse_class"], "industrial")
        self.assertAlmostEqual(row["primary_overlap_m2"], 100.0)
        self.assertAlmostEqual(row["primary_building_coverage_pct"], 100.0)
        self.assertAlmostEqual(row["second_class_overlap_m2"], 30.0)
        self.assertEqual(row["review_flag"], "mixed_landuse")

    def test_no_landuse_intersection_is_flagged(self):
        building = Polygon([(0, 0), (10, 0), (10, 10), (0, 10)])
        landuse = [
            feature("school", Polygon([(20, 20), (30, 20), (30, 30), (20, 30)]), "远处学校")
        ]
        rows = audit(
            {"B00002": {"index": 2, "geometry": building, "height_m": 6.0}},
            landuse,
        )
        self.assertEqual(rows[0]["review_flag"], "no_landuse_overlap")
        self.assertEqual(rows[0]["primary_landuse_class"], "")


    def test_load_landuse_preserves_inner_ring_holes(self):
        payload = {
            "landuse": [{
                "id": "relation/1",
                "p": [[110.99, 35.01], [111.00, 35.01], [111.00, 35.02], [110.99, 35.02], [110.99, 35.01]],
                "h": [[[110.994, 35.014], [110.996, 35.014], [110.996, 35.016], [110.994, 35.016], [110.994, 35.014]]],
                "t": {"landuse": "industrial"},
            }]
        }
        with tempfile.TemporaryDirectory() as directory:
            path = Path(directory) / "osm.json"
            path.write_text(json.dumps(payload), encoding="utf-8")
            landuse = __import__("tools.facades.audit_special_building_landuse", fromlist=["load_landuse"]).load_landuse(path)
        geom = landuse[0]["geometry"]
        self.assertEqual(len(geom.interiors), 1)
        self.assertGreater(geom.area, 0)

    def test_repeated_building_id_unions_all_polygon_parts(self):
        payload = {
            "b": [
                {"id": "B00069", "h": 12.0, "p": [[0, 0], [10, 0], [10, 10], [0, 10]]},
                {"id": "B00069", "h": 12.0, "p": [[20, 0], [30, 0], [30, 10], [20, 10]]},
            ]
        }
        with tempfile.TemporaryDirectory() as directory:
            path = Path(directory) / "buildings.json"
            path.write_text(json.dumps(payload), encoding="utf-8")
            buildings, missing = load_buildings(path, {"B00069"})
        self.assertEqual(missing, [])
        self.assertEqual(buildings["B00069"]["part_count"], 2)
        self.assertEqual(buildings["B00069"]["indices"], [0, 1])
        self.assertAlmostEqual(buildings["B00069"]["geometry"].area, 200.0)

if __name__ == "__main__":
    unittest.main()
