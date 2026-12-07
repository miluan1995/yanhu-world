import unittest

from shapely.geometry import Polygon

from tools.facades.fetch_industrial_identity_evidence import (
    element_geometry, match_evidence,
)


class IndustrialIdentityGeometryTests(unittest.TestCase):
    def setUp(self):
        self.target = {
            "id": "B00001",
            "footprint": Polygon([(0, 0), (10, 0), (10, 10), (0, 10)]),
        }

    def test_long_way_matches_by_geometry_not_center(self):
        element = {
            "type": "way", "id": 1,
            "geometry": [
                {"lon": 110.99099, "lat": 35.01529},
                {"lon": 110.99110, "lat": 35.01529},
            ],
            "tags": {"name": "长条厂区道路"},
        }
        # The full geometry is used; no synthetic center point is required.
        geom = element_geometry(element)
        self.assertIsNotNone(geom)
        self.assertEqual(geom.geom_type, "LineString")

    def test_closed_way_polygon_intersects_footprint(self):
        # Coordinates are generated from local X/Z using the production projection.
        from tools.facades.fetch_industrial_identity_evidence import ORIGIN_LON, ORIGIN_LAT, MX, MY
        def ll(x, z):
            return {"lon": ORIGIN_LON + x / MX, "lat": ORIGIN_LAT - z / MY}
        element = {
            "type": "way", "id": 2,
            "geometry": [ll(5, 5), ll(15, 5), ll(15, 15), ll(5, 15), ll(5, 5)],
            "tags": {"landuse": "industrial"},
        }
        rows = match_evidence([self.target], [element], 180)
        self.assertEqual(len(rows), 1)
        self.assertTrue(rows[0]["nearby_targets"][0]["intersects_footprint"])
        self.assertAlmostEqual(rows[0]["nearby_targets"][0]["distance_m"], 0.0, places=1)

    def test_node_uses_point_geometry(self):
        element = {"type": "node", "id": 3, "lat": 35.01529, "lon": 110.99099, "tags": {"name": "厂"}}
        self.assertEqual(element_geometry(element).geom_type, "Point")

    def test_relation_uses_member_geometry(self):
        from tools.facades.fetch_industrial_identity_evidence import ORIGIN_LON, ORIGIN_LAT, MX, MY
        def ll(x, z):
            return {"lon": ORIGIN_LON + x / MX, "lat": ORIGIN_LAT - z / MY}
        element = {
            "type": "relation", "id": 4, "tags": {"name": "厂区"},
            "members": [{"type": "way", "role": "outer", "geometry": [ll(5, 5), ll(15, 5), ll(15, 15), ll(5, 15), ll(5, 5)]}],
        }
        geom = element_geometry(element)
        self.assertIsNotNone(geom)
        self.assertGreater(geom.area, 0)

    def test_relation_inner_ring_remains_a_hole(self):
        from tools.facades.fetch_industrial_identity_evidence import ORIGIN_LON, ORIGIN_LAT, MX, MY
        from shapely.geometry import Point
        def ll(x, z):
            return {"lon": ORIGIN_LON + x / MX, "lat": ORIGIN_LAT - z / MY}
        outer = [ll(0, 0), ll(20, 0), ll(20, 20), ll(0, 20), ll(0, 0)]
        inner = [ll(5, 5), ll(15, 5), ll(15, 15), ll(5, 15), ll(5, 5)]
        element = {"type": "relation", "id": 5, "members": [
            {"type": "way", "role": "outer", "geometry": outer},
            {"type": "way", "role": "inner", "geometry": inner},
        ]}
        geom = element_geometry(element)
        self.assertAlmostEqual(geom.area, 300.0, places=1)
        self.assertFalse(geom.contains(Point(10, 10)))

    def test_relation_keeps_disjoint_outer_polygons(self):
        from tools.facades.fetch_industrial_identity_evidence import ORIGIN_LON, ORIGIN_LAT, MX, MY
        def ll(x, z):
            return {"lon": ORIGIN_LON + x / MX, "lat": ORIGIN_LAT - z / MY}
        rings = [
            [ll(0, 0), ll(2, 0), ll(2, 2), ll(0, 2), ll(0, 0)],
            [ll(10, 0), ll(12, 0), ll(12, 2), ll(10, 2), ll(10, 0)],
        ]
        element = {"type": "relation", "id": 6, "members": [
            {"type": "way", "role": "outer", "geometry": ring} for ring in rings
        ]}
        geom = element_geometry(element)
        self.assertEqual(geom.geom_type, "MultiPolygon")
        self.assertAlmostEqual(geom.area, 8.0, places=1)

    def test_relation_stitches_split_outer_and_inner_members(self):
        from tools.facades.fetch_industrial_identity_evidence import ORIGIN_LON, ORIGIN_LAT, MX, MY
        from shapely.geometry import Point
        def ll(x, z):
            return {"lon": ORIGIN_LON + x / MX, "lat": ORIGIN_LAT - z / MY}
        outer = [(0, 0), (20, 0), (20, 20), (0, 20), (0, 0)]
        inner = [(5, 5), (15, 5), (15, 15), (5, 15), (5, 5)]
        members = []
        for role, ring in (("outer", outer), ("inner", inner)):
            for i in range(4):
                members.append({"type": "way", "role": role,
                                "geometry": [ll(*ring[i]), ll(*ring[i + 1])]})
        geom = element_geometry({"type": "relation", "id": 7, "members": members})
        self.assertAlmostEqual(geom.area, 300.0, places=1)
        self.assertFalse(geom.contains(Point(10, 10)))


if __name__ == "__main__":
    unittest.main()
