import unittest
import tempfile
from pathlib import Path
from unittest.mock import patch

from tools.facades.fetch_wayback_evidence import (
    normalize_catalog,
    parse_release_date,
    tile_url,
    tilemap_url,
    xyz_for_lonlat,
    summarize_metadata,
    tiles_for_bbox,
    lonlat_for_tile_center,
    acquire_extent,
    CONFIG_URL,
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

    @patch("tools.facades.fetch_wayback_evidence.request_bytes")
    @patch("tools.facades.fetch_wayback_evidence.request_json")
    def test_same_size_different_tile_content_is_kept(self, mock_json, mock_bytes):
        from tools.facades.fetch_wayback_evidence import changed_releases

        mock_json.return_value = {"valid": True, "size": [1200]}
        mock_bytes.side_effect = [b"first-image", b"second-img"]
        catalog = [
            {"release_date": "2024-01-01", "releaseNum": 1,
             "itemURL": "https://example.test/MapServer/tile/1/{level}/{row}/{col}",
             "tile_base": "https://example.test/MapServer"},
            {"release_date": "2024-02-01", "releaseNum": 2,
             "itemURL": "https://example.test/MapServer/tile/2/{level}/{row}/{col}",
             "tile_base": "https://example.test/MapServer"},
        ]
        changed = changed_releases(catalog, 18, 1, 2)
        self.assertEqual(len(changed), 2)
        self.assertNotEqual(changed[0]["tile_sha256"], changed[1]["tile_sha256"])
        self.assertEqual(changed[0]["_tile_data"], b"first-image")
        self.assertEqual(changed[1]["_tile_data"], b"second-img")

    @patch("tools.facades.fetch_wayback_evidence.request_bytes")
    @patch("tools.facades.fetch_wayback_evidence.request_json")
    def test_identical_tile_content_is_deduplicated_even_if_size_differs(self, mock_json, mock_bytes):
        from tools.facades.fetch_wayback_evidence import changed_releases

        mock_json.side_effect = [
            {"valid": True, "size": [1200]},
            {"valid": True, "size": [1300]},
        ]
        mock_bytes.side_effect = [b"same-image", b"same-image"]
        catalog = [
            {"release_date": "2024-01-01", "releaseNum": 1,
             "itemURL": "https://example.test/MapServer/tile/1/{level}/{row}/{col}",
             "tile_base": "https://example.test/MapServer"},
            {"release_date": "2024-02-01", "releaseNum": 2,
             "itemURL": "https://example.test/MapServer/tile/2/{level}/{row}/{col}",
             "tile_base": "https://example.test/MapServer"},
        ]
        changed = changed_releases(catalog, 18, 1, 2)
        self.assertEqual(len(changed), 1)
        self.assertEqual(changed[0]["tile_sha256"], __import__("hashlib").sha256(b"same-image").hexdigest())


    def test_metadata_selects_only_layer_matching_requested_zoom(self):
        payload = {"results": [
            {"layerId": 0, "layerName": "coarse", "attributes": {
                "MinMapLevel": 0, "MaxMapLevel": 15, "SRC_DATE": "2020-01-01"}},
            {"layerId": 1, "layerName": "detail", "attributes": {
                "MinMapLevel": 16, "MaxMapLevel": 22, "SRC_DATE": "2023-06-01",
                "SRC_DATE2": "2023-06-02", "SRC_RES": 0.3, "SAMP_RES": 0.5,
                "SRC_DESC": "Provider A"}},
        ]}
        summary = summarize_metadata(payload, 18)
        self.assertEqual(summary["selection_status"], "matched")
        self.assertEqual(summary["selected_count"], 1)
        self.assertEqual(summary["selected"][0]["src_date"], "2023-06-01")
        self.assertEqual(summary["selected"][0]["layer_id"], 1)


    def test_metadata_matching_layer_without_capture_date_is_not_date_confirmed(self):
        payload = {"results": [{
            "layerId": 7, "layerName": "detail",
            "attributes": {"MinMapLevel": 16, "MaxMapLevel": 22, "SRC_RES": 0.3},
        }]}
        summary = summarize_metadata(payload, 18)
        self.assertEqual(summary["selection_status"], "matched")
        self.assertEqual(summary["selected_count"], 1)
        self.assertEqual(summary["capture_date_status"], "missing")
        self.assertEqual(summary["selected"][0]["capture_date_status"], "missing")

    def test_metadata_capture_date_can_be_confirmed_by_src_date2(self):
        payload = {"results": [{
            "layerId": 8, "attributes": {
                "MinMapLevel": "16", "MaxMapLevel": "22", "SRC_DATE2": "2021-09-12",
            },
        }]}
        summary = summarize_metadata(payload, 18)
        self.assertEqual(summary["capture_date_status"], "confirmed")
        self.assertEqual(summary["selected"][0]["capture_date_status"], "confirmed")

    def test_metadata_empty_results_are_explicit(self):
        summary = summarize_metadata({"results": []}, 18)
        self.assertEqual(summary["selection_status"], "no_matching_layer")
        self.assertEqual(summary["selected"], [])

    def test_metadata_missing_zoom_bounds_are_not_selected(self):
        payload = {"results": [{"layerId": 4, "attributes": {"SRC_DATE": "2022-01-01"}}]}
        summary = summarize_metadata(payload, 18)
        self.assertEqual(summary["selection_status"], "unresolved_no_zoom_range")
        self.assertEqual(summary["selected_count"], 0)
        self.assertEqual(summary["unresolved_candidates"][0]["src_date"], "2022-01-01")

    def test_metadata_duplicate_source_records_are_deduplicated(self):
        attrs = {"MinMapLevel": 16, "MaxMapLevel": 22, "SRC_DATE": "2024-01-01",
                 "SRC_RES": 0.3, "SRC_DESC": "Provider A"}
        payload = {"results": [
            {"layerId": 1, "attributes": dict(attrs)},
            {"layerId": 2, "attributes": dict(attrs)},
        ]}
        summary = summarize_metadata(payload, 18)
        self.assertEqual(summary["result_count"], 2)
        self.assertEqual(summary["selected_count"], 1)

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


    def test_bbox_enumerates_all_intersecting_tiles(self):
        zoom = 3
        n = 2 ** zoom
        west = (1 / n) * 360.0 - 180.0 - 0.01
        east = (1 / n) * 360.0 - 180.0 + 0.01
        tiles = tiles_for_bbox(west, -0.01, east, 0.01, zoom)
        self.assertEqual(len(tiles), 4)
        self.assertEqual(tiles, sorted(tiles, key=lambda p: (p[1], p[0])))

    def test_bbox_rejects_invalid_bounds_and_tile_explosion(self):
        with self.assertRaises(ValueError):
            tiles_for_bbox(2, 0, 1, 1, 5)
        with self.assertRaises(ValueError):
            tiles_for_bbox(-180, -85, 180, 85, 5, max_tiles=4)

    def test_tile_center_round_trip(self):
        x, y = xyz_for_lonlat(110.981356, 35.016314, 18)
        lon, lat = lonlat_for_tile_center(x, y, 18)
        self.assertEqual(xyz_for_lonlat(lon, lat, 18), (x, y))

    @patch("tools.facades.fetch_wayback_evidence.request_bytes")
    @patch("tools.facades.fetch_wayback_evidence.request_json")
    def test_changed_releases_hash_each_tile_independently(self, mock_json, mock_bytes):
        from tools.facades.fetch_wayback_evidence import changed_releases_for_tiles
        mock_json.return_value = {"valid": True, "size": [100]}
        mock_bytes.side_effect = [b"a1", b"b1", b"a2", b"b1"]
        catalog = [
            {"release_date": "2024-01-01", "releaseNum": 1,
             "itemURL": "https://example.test/MapServer/tile/1/{level}/{row}/{col}",
             "tile_base": "https://example.test/MapServer"},
            {"release_date": "2024-02-01", "releaseNum": 2,
             "itemURL": "https://example.test/MapServer/tile/2/{level}/{row}/{col}",
             "tile_base": "https://example.test/MapServer"},
        ]
        changed = changed_releases_for_tiles(catalog, 18, [(10, 20), (11, 20)])
        self.assertEqual([(v["tile_x"], v["tile_y"]) for v in changed],
                         [(10, 20), (11, 20), (10, 20)])
        self.assertEqual(changed[-1]["release_date"], "2024-02-01")

    @patch("tools.facades.fetch_wayback_evidence.changed_releases_for_tiles")
    @patch("tools.facades.fetch_wayback_evidence.request_json")
    def test_metadata_timeout_keeps_tile_and_writes_manifest(self, mock_json, mock_changed):
        def request_json_side_effect(url):
            if url == CONFIG_URL:
                return {
                    "123": {
                        "releaseNum": 123,
                        "releaseDateLabel": "2024-01-01",
                        "itemTitle": "Wayback 2024-01-01",
                        "itemURL": "https://example.test/MapServer/tile/123/{level}/{row}/{col}",
                    }
                }
            raise TimeoutError("identify timed out")

        mock_json.side_effect = request_json_side_effect
        mock_changed.return_value = [{
            "release_date": "2024-01-01", "releaseNum": 123,
            "itemTitle": "Wayback 2024-01-01", "metadataLayerUrl": "https://example.test/MapServer",
            "tile_x": 1, "tile_y": 2,
            "tile_size": 100, "tile_sha256": "abc123", "_tile_data": b"image-bytes",
        }]
        with tempfile.TemporaryDirectory() as temp_dir:
            out_dir = Path(temp_dir)
            manifest = acquire_extent(0, 0, 0, 0, 2, out_dir, pause=0)
            self.assertEqual(len(manifest["records"]), 1)
            record = manifest["records"][0]
            self.assertEqual(record["metadata_status"], "failed")
            self.assertIn("TimeoutError", record["metadata_error"])
            self.assertTrue((out_dir / record["tile_path"]).exists())
            self.assertTrue((out_dir / record["metadata_summary_path"]).exists())
            self.assertTrue((out_dir / "manifest.json").exists())


if __name__ == "__main__":
    unittest.main()
