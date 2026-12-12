import unittest
from tools.facades.match_amap_poi_candidates import norm, score_candidate

class CandidateMatchingTests(unittest.TestCase):
    def test_normalization(self):
        self.assertEqual(norm("运城 一中（北校区）"),"运城一中北校区")
    def test_category_keyword_only_is_review_candidate(self):
        b={"current_class":"school"}
        p={"name":"运城实验中学","type":"教育;学校","address":"盐湖区"}
        score,reason=score_candidate(b,p)
        self.assertEqual(score,1)
        self.assertIn("category_keyword_compatible",reason)
    def test_no_text_signal_is_not_a_candidate(self):
        score,_=score_candidate({"current_class":"industrial"},{"name":"便利店","type":"购物","address":""})
        self.assertEqual(score,0)

if __name__=="__main__": unittest.main()
