import unittest
from tools.facades.match_amap_poi_candidates import norm, score_candidate

class CandidateMatchingTests(unittest.TestCase):
    def test_normalization(self):
        self.assertEqual(norm("运城 一中（北校区）"), "运城一中北校区")

    def test_category_alone_is_not_a_candidate(self):
        building = {"current_class": "school"}
        poi = {"name": "运城实验中学", "type": "教育;学校", "address": "盐湖区"}
        self.assertEqual(score_candidate(building, poi)[0], 0)

    def test_exact_building_name_overlap_is_review_candidate(self):
        building = {"verified_name": "运城实验中学", "current_class": "school"}
        poi = {"name": "运城实验中学北校区", "address": "盐湖区"}
        score, reason = score_candidate(building, poi)
        self.assertEqual(score, 3)
        self.assertIn("building_name_text_overlap", reason)

    def test_address_overlap_is_review_candidate(self):
        building = {"verified_address": "红旗东街100号"}
        poi = {"name": "某单位", "address": "运城市盐湖区红旗东街100号"}
        score, reason = score_candidate(building, poi)
        self.assertEqual(score, 2)
        self.assertIn("building_address_text_overlap", reason)

    def test_no_verified_fields_means_no_match(self):
        score, reason = score_candidate({"current_class":"industrial"}, {"name":"盐化工厂","type":"工厂"})
        self.assertEqual(score, 0)
        self.assertEqual(reason, "insufficient_verified_name_address_fields")

if __name__ == "__main__":
    unittest.main()
