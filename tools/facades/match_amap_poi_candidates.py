#!/usr/bin/env python3
"""Create review-only text candidates between 69 prototype buildings and AMap POIs.

No spatial matching is performed: AMap coordinates are GCJ-02 while the project
centroids are WGS84-derived local metres. A candidate is never an identity claim.
"""
from __future__ import annotations
import argparse, csv, json, re
from pathlib import Path

CLASS_TERMS = {
    "school": ("学校", "学院", "大学", "中学", "小学", "幼儿园", "职业技术"),
    "hospital": ("医院", "卫生院", "诊所", "医疗", "妇幼", "疾控"),
    "industrial": ("工厂", "厂", "工业", "制造", "车间", "仓储", "物流", "盐化"),
    "commercial": ("商场", "购物", "超市", "市场", "商业", "酒店", "宾馆"),
    "civic": ("政府", "行政", "文化馆", "图书馆", "博物馆", "体育馆", "服务中心"),
}

def norm(value):
    return re.sub(r"[\s，。·、（）()\-—_]+", "", str(value or "")).lower()

def category_compatible(building_class, poi):
    text = norm(" ".join((poi.get("type",""), poi.get("name",""), poi.get("address",""))))
    terms = CLASS_TERMS.get(building_class, ())
    return any(norm(term) in text for term in terms)

def score_candidate(building, poi):
    name, address = norm(poi.get("name")), norm(poi.get("address"))
    # A candidate must have a meaningful named POI; category alone is too weak.
    if len(name) < 2:
        return 0, "no_usable_poi_name"
    score, reasons = 0, []
    # No building-name field exists in the 69-row prototype CSV. Do not invent one.
    if category_compatible(building.get("current_class",""), poi):
        score += 1
        reasons.append("category_keyword_compatible")
    # Exact building ID / street address evidence is not present in this input.
    # Keep every text-only hit at review level; do not emit a confirmed state.
    return score, ";".join(reasons) if reasons else "no_text_evidence"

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
        hits = []
        for poi in pois:
            score, reason = score_candidate(b, poi)
            if score:
                hits.append({
                    "poi_id": poi.get("id",""), "poi_name": poi.get("name",""),
                    "poi_type": poi.get("type",""), "poi_address": poi.get("address",""),
                    "score": score, "reason": reason,
                    "coordinate_system": "GCJ-02",
                    "review_status": "text_candidate_requires_manual_review",
                })
        for hit in hits:
            rows.append({"building_id":b["id"],"building_class":b["current_class"],
                         "building_x_m":b["centroid_x_m"],"building_z_m":b["centroid_z_m"],
                         **hit})
    out = Path(out_path)
    out.parent.mkdir(parents=True, exist_ok=True)
    fields = ["building_id","building_class","building_x_m","building_z_m","poi_id",
              "poi_name","poi_type","poi_address","score","reason","coordinate_system","review_status"]
    with out.open("w",encoding="utf-8-sig",newline="") as f:
        writer=csv.DictWriter(f,fieldnames=fields); writer.writeheader(); writer.writerows(rows)
    summary={"buildings":len(buildings),"pois":len(pois),"text_candidates":len(rows),
             "matched_building_ids":len({r["building_id"] for r in rows}),
             "confirmed_identities":0,"output":str(out)}
    print(json.dumps(summary,ensure_ascii=False,indent=2))
    return summary

def main():
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument("--buildings",required=True)
    p.add_argument("--pois",required=True)
    p.add_argument("--out",required=True)
    a=p.parse_args()
    run(a.buildings,a.pois,a.out)

if __name__=="__main__": main()
