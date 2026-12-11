"""Tests for OSM relation polygon assembly."""
import unittest

from tools.facades.fetch_osm_landuse import _polygonize_member_rings


def way(role, coords):
    return {
        "type": "way",
        "role": role,
        "geometry": [{"lon": x, "lat": y} for x, y in coords],
    }


class RelationPolygonTests(unittest.TestCase):
    def test_inner_ring_is_preserved_as_hole(self):
        members = [
            way("outer", [(0, 0), (10, 0), (10, 10), (0, 10), (0, 0)]),
            way("inner", [(4, 4), (6, 4), (6, 6), (4, 6), (4, 4)]),
        ]
        polygons = _polygonize_member_rings(members)
        self.assertEqual(len(polygons), 1)
        self.assertEqual(len(polygons[0].interiors), 1)
        self.assertAlmostEqual(polygons[0].area, 96.0)

    def test_disjoint_outer_rings_remain_separate_polygons(self):
        members = [
            way("outer", [(0, 0), (2, 0), (2, 2), (0, 2), (0, 0)]),
            way("outer", [(5, 5), (7, 5), (7, 7), (5, 7), (5, 5)]),
        ]
        polygons = _polygonize_member_rings(members)
        self.assertEqual(len(polygons), 2)
        self.assertAlmostEqual(sum(p.area for p in polygons), 8.0)


if __name__ == "__main__":
    unittest.main()
