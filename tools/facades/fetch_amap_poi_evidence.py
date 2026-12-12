#!/usr/bin/env python3
"""Bounded AMap POI evidence collector. Raw coordinates remain explicitly GCJ-02."""
from __future__ import annotations
import argparse, json, os, urllib.parse, urllib.request
from datetime import datetime, timezone
from pathlib import Path

API = "https://restapi.amap.com/v5/place/text"
PAGE_SIZE, MAX_RESULTS = 25, 200

def parse_location(value):
    if not isinstance(value, str): return None
    parts = value.split(",")
    if len(parts) != 2: return None
    try: lon, lat = (float(x) for x in parts)
    except (TypeError, ValueError): return None
    if not (-180 <= lon <= 180 and -90 <= lat <= 90): return None
    return lon, lat

def normalize_poi(poi):
    raw = poi.get("location") or ""
    point = parse_location(raw)
    return {
        "id": str(poi.get("id") or ""), "name": poi.get("name") or "",
        "type": poi.get("type") or "", "typecode": poi.get("typecode") or "",
        "address": poi.get("address") or "", "province": poi.get("pname") or "",
        "city": poi.get("cityname") or "", "district": poi.get("adname") or "",
        "location_gcj02": raw,
        "longitude_gcj02": point[0] if point else None,
        "latitude_gcj02": point[1] if point else None,
        "coordinate_system": "GCJ-02", "source": "AMap Web Service POI v5",
    }

def request_page(key, keywords, region, page_num, timeout):
    params = urllib.parse.urlencode({
        "key": key, "keywords": keywords, "region": region,
        "city_limit": "true", "page_size": str(PAGE_SIZE), "page_num": str(page_num),
    })
    req = urllib.request.Request(API + "?" + params, headers={"User-Agent": "yanhu-world-amap-evidence/1.0"})
    with urllib.request.urlopen(req, timeout=timeout) as response:
        payload = json.loads(response.read().decode("utf-8"))
    if not isinstance(payload, dict) or payload.get("status") != "1":
        code = payload.get("infocode", "unknown") if isinstance(payload, dict) else "invalid"
        info = payload.get("info", "invalid response") if isinstance(payload, dict) else "invalid response"
        raise RuntimeError(f"AMap API error infocode={code}: {info}")
    pois = payload.get("pois")
    if not isinstance(pois, list): raise RuntimeError("AMap response is missing a POI list")
    return pois, int(payload.get("count") or 0)

def collect(key, keywords, region, timeout=20):
    records, seen, reported_count = [], set(), None
    for page_num in range(1, MAX_RESULTS // PAGE_SIZE + 1):
        page, reported_count = request_page(key, keywords, region, page_num, timeout)
        if not page: break
        for poi in page:
            row = normalize_poi(poi)
            identity = row["id"] or (row["name"], row["address"], row["location_gcj02"])
            if identity not in seen:
                seen.add(identity); records.append(row)
                if len(records) >= MAX_RESULTS: break
        if len(records) >= MAX_RESULTS or page_num * PAGE_SIZE >= reported_count: break
    return records, reported_count

def selftest():
    assert parse_location("110.99,35.01") == (110.99, 35.01)
    assert parse_location("bad") is None and parse_location("181,35") is None
    row = normalize_poi({"id":"x1","name":"测试学校","location":"110.99,35.01"})
    assert row["coordinate_system"] == "GCJ-02"
    assert row["longitude_gcj02"] == 110.99 and "longitude_wgs84" not in row
    print("AMap POI evidence selftest: PASS")

def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("--keywords", required=True, help="One focused keyword per run")
    p.add_argument("--region", default="运城市盐湖区")
    p.add_argument("--out", required=True)
    p.add_argument("--timeout", type=int, default=20)
    p.add_argument("--selftest", action="store_true")
    a = p.parse_args()
    if a.selftest: selftest(); return
    key = os.environ.get("AMAP_KEY", "").strip()
    if not key: raise SystemExit("AMAP_KEY environment variable is required; do not pass the key as an argument")
    if not a.keywords.strip() or not a.region.strip(): raise SystemExit("--keywords and --region must not be empty")
    records, count = collect(key, a.keywords.strip(), a.region.strip(), a.timeout)
    output = {
        "schema":"amap-poi-evidence-v1", "source":"AMap Web Service POI v5",
        "retrieved_at_utc":datetime.now(timezone.utc).isoformat(),
        "query":{"keywords":a.keywords.strip(),"region":a.region.strip()},
        "coordinate_system":"GCJ-02",
        "coordinate_policy":"Raw AMap coordinates only; never treat as WGS84 or write to project geometry.",
        "reported_count":count, "returned_count":len(records),
        "page_size":PAGE_SIZE, "hard_result_cap":MAX_RESULTS, "pois":records,
    }
    path=Path(a.out); path.parent.mkdir(parents=True,exist_ok=True)
    path.write_text(json.dumps(output,ensure_ascii=False,indent=2)+"\n",encoding="utf-8")
    print(json.dumps({"output":str(path),"returned_count":len(records),"reported_count":count,"coordinate_system":"GCJ-02"},ensure_ascii=False))

if __name__ == "__main__": main()
