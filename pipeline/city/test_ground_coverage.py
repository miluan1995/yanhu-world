import unittest
import numpy as np

from city.ground_coverage import (
    CLASS_NAMES, osm_landuse_class, osm_road_class, worldcover_class_array,
)


class GroundCoverageTests(unittest.TestCase):
    def test_worldcover_unknown_is_not_built_up(self):
        source = np.array([[0, 10, 20, 30, 40, 50, 60, 70, 80, 90, 95, 100, 255]], dtype=np.uint8)
        actual = worldcover_class_array(source)
        self.assertEqual(actual.tolist(), [[0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 9, 10, 0]])

    def test_osm_landuse_overlay(self):
        self.assertEqual(osm_landuse_class({"landuse": "farmland"}), 4)
        self.assertEqual(osm_landuse_class({"leisure": "park"}), 11)
        self.assertEqual(osm_landuse_class({"natural": "wetland"}), 9)
        self.assertEqual(osm_landuse_class({"landuse": "unknown_value"}), 0)

    def test_osm_roads(self):
        self.assertEqual(osm_road_class("primary"), 13)
        self.assertEqual(osm_road_class("residential"), 14)
        self.assertEqual(osm_road_class("footway"), 15)
        self.assertEqual(osm_road_class("rail", "rail"), 16)
        self.assertEqual(osm_road_class("unknown"), 0)

    def test_every_class_has_a_name(self):
        self.assertEqual(set(CLASS_NAMES), set(range(17)))


if __name__ == "__main__":
    unittest.main()
