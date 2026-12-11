import json
import math
import os
import sys
import unittest

HERE = os.path.dirname(os.path.abspath(__file__))
if HERE not in sys.path:
    sys.path.insert(0, HERE)

from road_filter import filter_road_encroaching_buildings, road_carriageway_width


class _MockPlan:
    def __init__(self, overrides):
        self._overrides = overrides

    def road(self, osm_id):
        return self._overrides.get(osm_id)


def _rect_poly(cx, cz, hw, hd):
    return [
        [cx - hw, cz - hd],
        [cx + hw, cz - hd],
        [cx + hw, cz + hd],
        [cx - hw, cz + hd],
    ]


class RoadFilterTests(unittest.TestCase):
    LON0 = 110.99099
    LAT0 = 35.01529
    MY = 110942.75
    MX = 91170.96

    def _road(self, rid, highway, x0, z0, x1, z1, **tags):
        lon_a = self.LON0 + x0 / self.MX
        lat_a = self.LAT0 - z0 / self.MY
        lon_b = self.LON0 + x1 / self.MX
        lat_b = self.LAT0 - z1 / self.MY
        t = {'highway': highway}
        t.update(tags)
        return {'id': rid, 't': t, 'p': [[lon_a, lat_a], [lon_b, lat_b]]}

    def test_synthetic_encroachment_cases(self):
        roads = [
            self._road(1, 'secondary', -100, 0, 100, 0),      # hw = 8.0, thr = 7.65
            self._road(2, 'footway', -100, 40, 100, 40),       # excluded non-vehicular
            self._road(3, 'service', -100, -40, 100, -40),     # excluded service
        ]
        bldgs = [
            {'i': 1, 'p': _rect_poly(0, 0, 4, 3)},             # straddles centerline -> drop
            {'i': 2, 'p': _rect_poly(10, 9.0, 4, 2)},          # south edge at z=7.0 < 7.65 -> drop
            {'i': 3, 'p': _rect_poly(20, 12.0, 4, 2.5)},       # south edge at z=9.5 > 7.65 -> keep
            {'i': 4, 'p': _rect_poly(0, 40, 3, 2)},            # overlaps footway -> keep
            {'i': 5, 'p': _rect_poly(0, -40, 3, 2)},           # overlaps service -> keep
        ]
        audit = []
        kept, stats = filter_road_encroaching_buildings(
            bldgs, roads, self.LON0, self.LAT0, self.MX, self.MY, audit_records=audit
        )
        self.assertEqual([b['i'] for b in kept], [3, 4, 5])
        self.assertEqual(stats['dropped'], 2)
        self.assertEqual(stats['by_cls'], {'secondary': 2})
        self.assertEqual([x['building_index'] for x in audit], [1, 2])
        self.assertEqual([x['road_osm_id'] for x in audit], [1, 1])
        self.assertTrue(all(x['buffer_threshold_m'] == 7.65 for x in audit))
        self.assertTrue(all(x['decision'] == 'drop' for x in audit))
        self.assertEqual(len(audit[0]['footprint_xz']), 4)
        self.assertEqual(len(audit[0]['matched_road_segment_xz']), 2)
        self.assertEqual(len(audit[0]['building_bbox_xz']), 4)
        self.assertGreaterEqual(audit[0]['buffer_overlap_pct'], 1.0)

    def test_tiny_road_buffer_sliver_keeps_whole_building_for_review(self):
        roads = [self._road(20, 'secondary', -100, 0, 200, 0)]
        bldgs = [{'i': 9, 'p': [[0, 7.5], [100, 7.5], [100, 107.5], [0, 107.5]], 'a': 10000}]
        audit = []
        kept, stats = filter_road_encroaching_buildings(
            bldgs, roads, self.LON0, self.LAT0, self.MX, self.MY, audit_records=audit
        )
        self.assertEqual(kept, bldgs)
        self.assertEqual(stats['dropped'], 0)
        self.assertEqual(stats['review_kept'], 1)
        self.assertEqual(audit[0]['decision'], 'keep_review_low_overlap')
        self.assertLess(audit[0]['buffer_overlap_pct'], 1.0)

    def test_plan_width_override(self):
        roads = [self._road(10, 'secondary', -80, 0, 80, 0)]  # default w=16 -> hw=8, thr=7.65
        bldgs = [{'i': 1, 'p': _rect_poly(0, 11.0, 3, 2.5)}]   # edge at z=8.5
        kept_no_plan, _ = filter_road_encroaching_buildings(
            bldgs, roads, self.LON0, self.LAT0, self.MX, self.MY
        )
        self.assertEqual(len(kept_no_plan), 1)
        self.assertEqual(road_carriageway_width(roads[0]), 16.0)
        wide_road = self._road(11, 'secondary', -80, 0, 80, 0, lanes='8')
        self.assertEqual(road_carriageway_width(wide_road), 30.0)

        plan = _MockPlan({10: {'w_cw': 22.0}})                 # hw=11, thr=10.65 -> catches z=8.5
        kept_with_plan, stats = filter_road_encroaching_buildings(
            bldgs, roads, self.LON0, self.LAT0, self.MX, self.MY, plan=plan
        )
        self.assertEqual(kept_with_plan, [])
        self.assertEqual(stats['dropped'], 1)

    @unittest.skipUnless(
        os.environ.get('RUN_CITY_SRC_TEST') == '1'
        and os.path.isfile(os.path.join(os.environ.get('CITY_SRC_DIR', ''), 'buildings_city.json')),
        'set RUN_CITY_SRC_TEST=1 and CITY_SRC_DIR to the extracted city-src directory',
    )
    def test_real_city_src_buildings(self):
        src = os.environ['CITY_SRC_DIR']
        with open(os.path.join(src, 'buildings_city.json'), 'r', encoding='utf-8') as f:
            buildings = json.load(f)
        with open(os.path.join(src, 'osm_city.json'), 'r', encoding='utf-8') as f:
            osm = json.load(f)
        audit = []
        kept, stats = filter_road_encroaching_buildings(
            buildings, osm['roads'], self.LON0, self.LAT0, self.MX, self.MY, audit_records=audit
        )
        self.assertGreaterEqual(stats['dropped'], 1500)
        self.assertLessEqual(stats['dropped'], 2100)
        self.assertEqual(len(audit), stats['dropped'] + stats['review_kept'] + stats['review_invalid'])
        self.assertEqual(len({x['building_index'] for x in audit}), len(audit))
        self.assertTrue(all(x['road_osm_id'] is not None for x in audit if x.get('decision') != 'keep_review_invalid_polygon'))
        self.assertGreater(stats['review_kept'], 0)
        kept2, stats2 = filter_road_encroaching_buildings(
            kept, osm['roads'], self.LON0, self.LAT0, self.MX, self.MY
        )
        self.assertEqual(stats2['dropped'], 0)
        self.assertEqual(len(kept2), len(kept))


if __name__ == '__main__':
    unittest.main()
