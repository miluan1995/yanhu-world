import unittest

from tools.facades.fetch_wayback_evidence import (
    normalize_catalog,
    parse_release_date,
    tile_url,
    tilemap_url,
    xyz_for_lonlat,
)


class WaybackEvidenceTests(unittest.TestCase):
    def test_xyz_known_coordinates(self):
        self.assertEqual(xyz_for_lonlat(0.0, 0.0, 1), (1, 1))
        self.assertEqual(xyz_for_lonlat(0.0, 0.0, 2), (2, 2))

    def test_xyz_clamps_polar_edge(self):
        self.assertEqual(xyz_for_lonlat(180.0, 85.05112878, 2), (3, 0))
        self.assertEqual(xyz_for_lonlat(-180.0, -85.05112878, 2), (0, 3))

    def test_xyz_rejects_invalid_input(self):
        with self.assertRaises(ValueError):
            xyz_for_lonlat(0.0, 90.0, 3)
        with self.assertRaises(ValueError):
            xyz_for_lonlat(0.0, 0.0, 23)

    def test_release_date_uses_catalog_label(self):
        item = {"releaseDateLabel": "2024-03-15", "itemTitle": "Wayback 2020-01-01"}
        self.assertEqual(parse_release_date(item), "2024-03-15")

    def test_release_date_falls_back_to_title(self):
        self.assertEqual(
            parse_release_date({"itemTitle": "World Imagery (Wayback 2019-07-22)"}),
            "2019-07-22",
        )

    def test_catalog_is_sorted_by_date_not_release_number(self):
        payload = {
            "900": {
                "releaseNum": 900,
                "itemTitle": "World Imagery (Wayback 2023-12-07)",
                "itemURL": "https://wayback.example/MapServer/tile/900/{level}/{row}/{col}",
            },
            "10": {
                "releaseNum": 10,
                "itemTitle": "World Imagery (Wayback 2024-01-15)",
                "itemURL": "https://wayback.example/MapServer/tile/10/{level}/{row}/{col}",
            },
        }
        records = normalize_catalog(payload)
        self.assertEqual([r["release_date"] for r in records], ["2023-12-07", "2024-01-15"])

    def test_urls_are_derived_from_item_template(self):
        item = {
            "releaseNum": 1234,
            "tile_base": "https://wayback.example/MapServer",
        }
        self.assertEqual(
            tile_url(item, 18, 123, 456),
            "https://wayback.example/MapServer/tile/1234/18/456/123",
        )
        self.assertEqual(
            tilemap_url(item, 18, 123, 456),
            "https://wayback.example/MapServer/tilemap/1234/18/456/123/1/1",
        )


if __name__ == "__main__":
    unittest.main()
