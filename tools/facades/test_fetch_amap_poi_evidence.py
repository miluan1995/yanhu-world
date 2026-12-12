import unittest
from tools.facades.fetch_amap_poi_evidence import normalize_poi, parse_location

class AMapEvidenceTests(unittest.TestCase):
    def test_gcj02_is_explicit_not_wgs84(self):
        row=normalize_poi({"id":"p1","name":"测试学校","location":"110.99,35.01"})
        self.assertEqual(row["coordinate_system"],"GCJ-02")
        self.assertEqual(row["longitude_gcj02"],110.99)
        self.assertEqual(row["latitude_gcj02"],35.01)
        self.assertNotIn("longitude_wgs84",row)
    def test_invalid_location_is_preserved_unparsed(self):
        row=normalize_poi({"id":"p2","location":"not-a-coordinate"})
        self.assertEqual(row["location_gcj02"],"not-a-coordinate")
        self.assertIsNone(row["longitude_gcj02"])
    def test_coordinate_ranges(self):
        self.assertIsNone(parse_location("181,35"))
        self.assertIsNone(parse_location("110,91"))
        self.assertEqual(parse_location("110,35"),(110.0,35.0))

if __name__ == "__main__": unittest.main()
