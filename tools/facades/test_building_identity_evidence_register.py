import csv
import unittest
from pathlib import Path

REGISTER = Path(__file__).with_name("building_identity_evidence_register.csv")


class BuildingIdentityEvidenceRegisterTests(unittest.TestCase):
    def test_register_has_required_audit_fields(self):
        with REGISTER.open(encoding="utf-8-sig", newline="") as f:
            reader = csv.DictReader(f)
            required = {
                "building_id", "evidence_id", "evidence_type", "source_or_record",
                "source_date", "claim_supported", "claim_not_supported",
                "spatial_relation", "confidence", "review_status",
                "next_required_evidence",
            }
            self.assertTrue(required.issubset(set(reader.fieldnames or [])))
            rows = list(reader)
        self.assertGreaterEqual(len(rows), 1)
        self.assertEqual(len({r["evidence_id"] for r in rows}), len(rows))
        self.assertTrue(all(r["claim_not_supported"].strip() for r in rows))
        self.assertEqual(
            {r["building_id"] for r in rows},
            {"B02293", "B05534", "B06475"},
        )

    def test_no_identity_is_marked_confirmed(self):
        with REGISTER.open(encoding="utf-8-sig", newline="") as f:
            rows = list(csv.DictReader(f))
        for row in rows:
            self.assertNotIn("confirmed", row["review_status"].lower())
            self.assertNotIn("已确认", row["review_status"])


if __name__ == "__main__":
    unittest.main()
