"""Regression tests for special-building land-use overlap auditing."""
import unittest

from shapely.geometry import Polygon

from tools.facades.audit_special_building_landuse import audit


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


if __name__ == "__main__":
    unittest.main()
