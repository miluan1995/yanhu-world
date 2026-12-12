#!/usr/bin/env python3
"""Create conservative name/address candidates between building records and AMap POIs.

This is a review aid, not an identity resolver. Category compatibility alone is
never sufficient: it would create Cartesian-product false matches across a class.
No spatial matching is performed because AMap coordinates are GCJ-02.
"""
from __future__ import annotations
import argparse, csv, json, re
from pathlib import Path

BUILDING_NAME_FIELDS = ("verified_name", "official_name", "building_name", "name")
BUILDING_ADDRESS_FIELDS = ("verified_address", "official_address", "building_address", "address")

def norm(value):
    compact = "".join(str(value or "").split())
    return re.sub(r"[，。·、（）()\\-—_]+", "", compact).lower()

def score_candidate(building, poi):
    poi_name = norm(poi.get("name"))
    poi_address = norm(poi.get("address"))
    if len(poi_name) < 2 and len(poi_address) < 4:
        return 0, "no_usable_poi_name_or_address"
    names = [(field, norm(building.get(field))) for field in BUILDING_NAME_FIELDS]
    addresses = [(field, norm(building.get(field))) for field in BUILDING_ADDRESS_FIELDS]
    names = [(field, value) for field, value in names if len(value) >= 2]
    addresses = [(field, value) for field, value in addresses if len(value) >= 4]
    for field, value in names:
        if value == poi_name or value in poi_name or poi_name in value:
            return 3, "building_name_text_overlap:" + field
    for field, value in addresses:
        if value == poi_address or value in poi_address or poi_address in value:
            return 2, "building_address_text_overlap:" + field
    return 0, "insufficient_verified_name_address_fields"

def run(buildings_path, pois_path, out_path):
    with open(buildings_path, encoding="utf-8-sig", newline="") as f:
        buildings = list(csv.DictReader(f))
    data = json.loads(Path(pois_path).read_text(encoding="utf-8"))
    if data.get("coordinate_system") != "GCJ-02":
        raise ValueError("POI snapshot must declare coordinate_system=GCJ-02")
    pois = data.get("pois")
    if not isinstance(pois, list):
        raise ValueError("POI snapshot missing pois array")
    rows = []
    for b in buildings:
        for poi in pois:
            score, reason = score_candidate(b, poi)
            if score:
                rows.append({
                    "building_id": b.get("id", ""), "building_class": b.get("current_class", ""),
                    "building_name_evidence": next((b.get(k, "") for k in BUILDING_NAME_FIELDS if b.get(k)), ""),
                    "building_address_evidence": next((b.get(k, "") for k in BUILDING_ADDRESS_FIELDS if b.get(k)), ""),
                    "poi_id": poi.get("id", ""), "poi_name": poi.get("name", ""),
                    "poi_type": poi.get("type", ""), "poi_address": poi.get("address", ""),
                    "score": score, "reason": reason, "coordinate_system": "GCJ-02",
                    "review_status": "text_candidate_requires_manual_review",
                })
    out = Path(out_path)
    out.parent.mkdir(parents=True, exist_ok=True)
    fields = ["building_id","building_class","building_name_evidence","building_address_evidence",
              "poi_id","poi_name","poi_type","poi_address","score","reason","coordinate_system","review_status"]
    with out.open("w", encoding="utf-8-sig", newline="") as f:
        writer = csv.DictWriter(f, fieldnames=fields)
        writer.writeheader()
        writer.writerows(rows)
    summary = {"buildings":len(buildings), "pois":len(pois), "text_candidates":len(rows),
               "matched_building_ids":len({r["building_id"] for r in rows}),
               "confirmed_identities":0, "output":str(out)}
    print(json.dumps(summary, ensure_ascii=False, indent=2))
    return summary

def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("--buildings", required=True)
    p.add_argument("--pois", required=True)
    p.add_argument("--out", required=True)
    a = p.parse_args()
    run(a.buildings, a.pois, a.out)

if __name__ == "__main__":
    main()
