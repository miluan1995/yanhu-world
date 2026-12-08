import unittest

from shapely.geometry import Polygon

from tools.facades.audit_building_osm_geometry_conflicts import compare, osm_way_geometry


class BuildingOsmGeometryConflictTests(unittest.TestCase):
    def test_polygon_overlap_reports_both_coverage_ratios(self):
        building = Polygon([(0, 0), (10, 0), (10, 10), (0, 10)])
        elements = [{
            "type": "way", "id": 255803272,
            "geometry": [
                {"lon": 110.99099, "lat": 35.01529},
                {"lon": 110.99110, "lat": 35.01529},
                {"lon": 110.99110, "lat": 35.01520},
                {"lon": 110.99099, "lat": 35.01520},
                {"lon": 110.99099, "lat": 35.01529},
            ],
            "tags": {"name": "南风广场"},
        }]
        rows = compare({"B05534": building}, elements)
        self.assertEqual(len(rows), 1)
        self.assertEqual(rows[0]["osm_id"], "way/255803272")
        self.assertEqual(rows[0]["distance_m"], 0.0)
        self.assertGreater(rows[0]["building_overlap_pct"], 0)
        self.assertGreater(rows[0]["osm_overlap_pct"], 0)
        self.assertEqual(rows[0]["decision"], "geometry_conflict_review_only")

    def test_open_way_is_line_and_does_not_invent_area(self):
        element = {
            "type": "way", "id": 1,
            "geometry": [
                {"lon": 110.99099, "lat": 35.01529},
                {"lon": 110.99110, "lat": 35.01529},
            ],
            "tags": {},
        }
        geom = osm_way_geometry(element)
        self.assertEqual(geom.geom_type, "LineString")
        self.assertEqual(geom.area, 0)

    def test_missing_osm_geometry_is_explicit(self):
        building = Polygon([(0, 0), (10, 0), (10, 10), (0, 10)])
        rows = compare({"B06475": building}, [])
        self.assertEqual(len(rows), 2)
        self.assertTrue(all(row["status"] == "missing_geometry" for row in rows))

    def test_report_exports_exact_building_footprint_rings(self):
        building = Polygon([(1.25, 2.5), (8.75, 2.5), (8.75, 9.5), (1.25, 9.5)])
        elements = [{
            "type": "way", "id": 255803272,
            "geometry": [
                {"lon": 110.99099, "lat": 35.01529},
                {"lon": 110.99110, "lat": 35.01529},
                {"lon": 110.99110, "lat": 35.01520},
                {"lon": 110.99099, "lat": 35.01520},
                {"lon": 110.99099, "lat": 35.01529},
            ],
            "tags": {"name": "南风广场"},
        }]
        rows = compare({"B05534": building}, elements)
        ring = rows[0]["building_geometry"][0]
        self.assertEqual(
            ring["exterior_xz"],
            [[1.25, 2.5], [8.75, 2.5], [8.75, 9.5], [1.25, 9.5], [1.25, 2.5]],
        )
        self.assertEqual(
            ring["exterior_lonlat"][0],
            [round(110.99099 + 1.25 / 91170.9631, 10),
             round(35.01529 - 2.5 / 110942.7496, 10)],
        )
        self.assertEqual(ring["interiors_xz"], [])

    def test_report_preserves_exact_osm_way_vertices(self):
        building = Polygon([(0, 0), (10, 0), (10, 10), (0, 10)])
        vertices = [
            {"lon": 110.99099, "lat": 35.01529},
            {"lon": 110.99110, "lat": 35.01529},
            {"lon": 110.99110, "lat": 35.01520},
            {"lon": 110.99099, "lat": 35.01520},
            {"lon": 110.99099, "lat": 35.01529},
        ]
        elements = [{
            "type": "way", "id": 473467133,
            "geometry": vertices,
            "tags": {"name": "公园道壹号"},
        }]
        rows = compare({"B06475": building}, elements)
        residential = next(row for row in rows if row["osm_id"] == "way/473467133")
        self.assertEqual(
            residential["osm_geometry_lonlat"],
            [[110.99099, 35.01529], [110.99110, 35.01529],
             [110.99110, 35.01520], [110.99099, 35.01520],
             [110.99099, 35.01529]],
        )


if __name__ == "__main__":
    unittest.main()
