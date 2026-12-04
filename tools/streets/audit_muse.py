#!/usr/bin/env python3
"""Audit Muse street metadata without modifying source data.

Run from the repository root:
    python tools/streets/audit_muse.py
    python tools/streets/audit_muse.py --format csv
The report detects structural/data conflicts; it does not claim that a URL supports
all populated fields. Source-to-field verification remains a human evidence task.
"""
import argparse
import csv
import json
import sys
from collections import defaultdict
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
STREETS = ROOT / "tools" / "streets"
FIELDS = ("name", "floors", "height_m", "facade", "roof", "source_url", "flags")
BLOCKING_ISSUES = {
    "json_error", "missing_footprint_id", "cross_file_conflict",
    "duplicate_conflict_within_file", "unknown_building_footprint_id",
    "outside_f1_scope", "missing_f1_muse_record", "reference_data_error",
    "duplicate_f1_scope_id", "missing_f1_scope_id",
}


def load_records():
    records = []
    for path in sorted(STREETS.glob("muse_*.json")):
        try:
            payload = json.loads(path.read_text(encoding="utf-8"))
        except Exception as exc:
            records.append({"block_file": path.name, "error": str(exc)})
            continue
        for index, item in enumerate(payload.get("buildings", [])):
            row = {key: item.get(key) for key in FIELDS}
            row.update(block_file=path.name, row=index + 1,
                       footprint_id=item.get("footprint_id"))
            records.append(row)
    return records


def audit(records):
    by_id = defaultdict(list)
    summary = {
        "files": len({r.get("block_file") for r in records}),
        "records": len(records),
        "estimated": 0,
        "pending": 0,
        "with_source_url": 0,
        "missing_footprint_id": 0,
        "errors": 0,
    }
    issues = []
    for row in records:
        if row.get("error"):
            summary["errors"] += 1
            issues.append({"type": "json_error", "block_file": row["block_file"],
                           "detail": row["error"]})
            continue
        flags = row.get("flags") or []
        summary["estimated"] += any("估" in str(flag) for flag in flags)
        summary["pending"] += any("待确认" in str(flag) for flag in flags)
        summary["with_source_url"] += bool(row.get("source_url"))
        fid = row.get("footprint_id")
        if not fid:
            summary["missing_footprint_id"] += 1
            issues.append({"type": "missing_footprint_id", "block_file": row["block_file"],
                           "row": row["row"]})
            continue
        by_id[fid].append(row)
        floors, height = row.get("floors"), row.get("height_m")
        if isinstance(floors, (int, float)) and isinstance(height, (int, float)) and floors > 0:
            ratio = height / floors
            if ratio < 2.2 or ratio > 6.5:
                issues.append({"type": "height_floor_ratio", "footprint_id": fid,
                               "block_file": row["block_file"], "floors": floors,
                               "height_m": height, "metres_per_floor": round(ratio, 2)})
    for fid, rows in by_id.items():
        if len(rows) < 2:
            continue
        comparable = []
        for row in rows:
            comparable.append({k: row.get(k) for k in
                               ("name", "floors", "height_m", "facade", "roof")})
        if any(value != comparable[0] for value in comparable[1:]):
            issues.append({
                "type": "cross_file_conflict" if len({r["block_file"] for r in rows}) > 1
                        else "duplicate_conflict_within_file",
                "footprint_id": fid,
                "records": [{"block_file": r["block_file"], "row": r["row"],
                             **{k: r.get(k) for k in
                                ("name", "floors", "height_m", "facade", "roof", "source_url", "flags")}}
                            for r in rows],
            })
        else:
            issues.append({"type": "duplicate_consistent_record", "footprint_id": fid,
                           "locations": [{"block_file": r["block_file"], "row": r["row"]}
                                         for r in rows]})
    return summary, issues



def audit_f1_scope(records):
    """Validate F1 Muse IDs against the canonical building inventory and F1 block list."""
    buildings_path = ROOT / "app" / "public" / "data" / "buildings.json"
    # Derive from ROOT at call time so tests can isolate the repository tree.\n    block_path = ROOT / "tools" / "streets" / "F1.json"
    issues = []
    try:
        buildings = json.loads(buildings_path.read_text(encoding="utf-8")).get("b", [])
        known_ids = {item.get("id") for item in buildings if isinstance(item, dict) and item.get("id")}
    except Exception as exc:
        return [{"type": "reference_data_error", "file": str(buildings_path.relative_to(ROOT)),
                 "detail": str(exc)}]
    try:
        block = json.loads(block_path.read_text(encoding="utf-8"))
        scope_list = block.get("ids", [])
        if not isinstance(scope_list, list):
            raise ValueError("F1 ids must be a JSON array")
        missing_scope_ids = [i for i, fid in enumerate(scope_list) if not fid]
        if missing_scope_ids:
            issues.extend({"type": "missing_f1_scope_id", "row": i + 1,
                           "detail": "F1 scope contains an empty footprint ID"}
                          for i in missing_scope_ids)
        seen = set()
        duplicate_ids = set()
        for fid in scope_list:
            if fid in seen:
                duplicate_ids.add(fid)
            seen.add(fid)
        for fid in sorted(duplicate_ids, key=str):
            issues.append({"type": "duplicate_f1_scope_id", "footprint_id": fid,
                           "detail": "F1.json ids contains this footprint ID more than once"})
        scope_ids = {fid for fid in scope_list if fid}
    except Exception as exc:
        return [{"type": "reference_data_error", "file": str(block_path.relative_to(ROOT)),
                 "detail": str(exc)}]

    f1_rows = [r for r in records if r.get("block_file") == "muse_F1.json" and not r.get("error")]
    muse_ids = {r.get("footprint_id") for r in f1_rows if r.get("footprint_id")}
    for row in f1_rows:
        fid = row.get("footprint_id")
        if fid and fid not in known_ids:
            issues.append({"type": "unknown_building_footprint_id", "footprint_id": fid,
                           "block_file": row["block_file"], "row": row["row"],
                           "detail": "ID is absent from app/public/data/buildings.json"})
        if fid and fid not in scope_ids:
            issues.append({"type": "outside_f1_scope", "footprint_id": fid,
                           "block_file": row["block_file"], "row": row["row"],
                           "detail": "ID is absent from tools/streets/F1.json ids"})
    for fid in sorted(scope_ids - muse_ids):
        issues.append({"type": "missing_f1_muse_record", "footprint_id": fid,
                       "detail": "F1 scope contains this footprint but muse_F1.json has no record"})
    return issues


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--format", choices=("json", "csv"), default="json")
    args = parser.parse_args()
    records = load_records()
    summary, issues = audit(records)
    scope_issues = audit_f1_scope(records)
    summary["f1_scope_checks"] = len(scope_issues)
    issues.extend(scope_issues)
    if args.format == "json":
        json.dump({"summary": summary, "issues": issues}, sys.stdout,
                  ensure_ascii=False, indent=2)
        print()
    else:
        writer = csv.DictWriter(sys.stdout, fieldnames=("type", "footprint_id",
                                 "block_file", "row", "detail", "records", "locations"))
        writer.writeheader()
        for issue in issues:
            row = {key: issue.get(key) for key in writer.fieldnames}
            extra = {key: value for key, value in issue.items() if key not in writer.fieldnames}
            if extra:
                row["detail"] = json.dumps(extra, ensure_ascii=False)
            for key in ("records", "locations"):
                if isinstance(row.get(key), (dict, list)):
                    row[key] = json.dumps(row[key], ensure_ascii=False)
            writer.writerow(row)
    return 1 if any(issue.get("type") in BLOCKING_ISSUES for issue in issues) else 0


if __name__ == "__main__":
    raise SystemExit(main())
