"""Regression tests for the read-only Muse/F1 data audit.

Run from the repository root:
    python -m unittest discover -s tools/streets -p 'test_audit_muse.py' -v
"""
import importlib.util
import json
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

MODULE_PATH = Path(__file__).with_name("audit_muse.py")
SPEC = importlib.util.spec_from_file_location("audit_muse", MODULE_PATH)
audit_muse = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(audit_muse)


class MuseAuditTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.root = Path(self.tmp.name)
        (self.root / "app/public/data").mkdir(parents=True)
        (self.root / "tools/streets").mkdir(parents=True)

    def tearDown(self):
        self.tmp.cleanup()

    def write_reference_data(self, building_ids, scope_ids):
        (self.root / "app/public/data/buildings.json").write_text(
            json.dumps({"b": [{"id": value} for value in building_ids]}),
            encoding="utf-8")
        (self.root / "tools/streets/F1.json").write_text(
            json.dumps({"ids": scope_ids}), encoding="utf-8")

    def run_scope_audit(self, rows, building_ids, scope_ids):
        self.write_reference_data(building_ids, scope_ids)
        with patch.object(audit_muse, "ROOT", self.root):
            return audit_muse.audit_f1_scope(rows)

    def row(self, footprint_id, row=1):
        return {"block_file": "muse_F1.json", "row": row,
                "footprint_id": footprint_id}

    def test_matching_ids_have_no_scope_issues(self):
        issues = self.run_scope_audit(
            [self.row("A"), self.row("B", 2)], ["A", "B"], ["A", "B"])
        self.assertEqual([], issues)

    def test_unknown_building_id_is_reported(self):
        issues = self.run_scope_audit([self.row("UNKNOWN")], ["A"], ["UNKNOWN"])
        self.assertIn("unknown_building_footprint_id",
                      {issue["type"] for issue in issues})

    def test_out_of_scope_id_is_reported(self):
        issues = self.run_scope_audit([self.row("A")], ["A"], ["B"])
        self.assertIn("outside_f1_scope", {issue["type"] for issue in issues})

    def test_missing_muse_record_is_reported(self):
        issues = self.run_scope_audit([], ["A"], ["A"])
        self.assertIn("missing_f1_muse_record", {issue["type"] for issue in issues})

    def test_duplicate_scope_id_is_blocking(self):
        issues = self.run_scope_audit([self.row("A")], ["A"], ["A", "A"])
        self.assertIn("duplicate_f1_scope_id", {issue["type"] for issue in issues})
        self.assertIn("duplicate_f1_scope_id", audit_muse.BLOCKING_ISSUES)

    def test_empty_scope_id_is_blocking(self):
        issues = self.run_scope_audit([], [], [""])
        self.assertIn("missing_f1_scope_id", {issue["type"] for issue in issues})
        self.assertIn("missing_f1_scope_id", audit_muse.BLOCKING_ISSUES)

    def test_conflicting_duplicate_muse_rows_are_blocking(self):
        base = {"name": "A", "floors": 3, "height_m": 9.0,
                "facade": {"material": "brick"}, "roof": "flat"}
        other = dict(base, floors=5)
        rows = [
            dict(base, block_file="muse_F1.json", row=1, footprint_id="A"),
            dict(other, block_file="muse_F2.json", row=1, footprint_id="A"),
        ]
        _, issues = audit_muse.audit(rows)
        self.assertIn("cross_file_conflict", {issue["type"] for issue in issues})
        self.assertIn("cross_file_conflict", audit_muse.BLOCKING_ISSUES)


if __name__ == "__main__":
    unittest.main()
