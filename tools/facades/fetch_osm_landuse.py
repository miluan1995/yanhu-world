#!/usr/bin/env python3
"""Fetch tagged OSM landuse/amenity polygons for the Yuncheng city model.

Writes the compact schema consumed by audit_special_building_landuse.py:
  {"landuse": [{"id": "way/…", "p": [[lon, lat], ...], "t": {...}}]}
The source bbox is the same WGS84 bbox used by pipeline/build_world.py.
"""
from __future__ import annotations

import argparse
import json
import time
import urllib.parse
import urllib.request
from pathlib import Path

from shapely.geometry import LineString
from shapely.ops import polygonize, unary_union

BBOX = (35.000, 110.982, 35.036, 111.018)  # south, west, north, east
OVERPASS = (
    "https://overpass-api.de/api/interpreter",
    "https://overpass.kumi.systems/api/interpreter",
)
TAG_FILTER = (
    '["landuse"~"^(industrial|commercial|retail)$"]'
    ';["amenity"~"^(school|university|college|hospital)$"]'
)


def request_overpass(endpoint: str, query: str, timeout: int):
    payload = urllib.parse.urlencode({"data": query}).encode()
    req = urllib.request.Request(
        endpoint, data=payload,
        headers={"User-Agent": "yanhu-world-landuse-audit/1.0", "Content-Type": "application/x-www-form-urlencoded"},
    )
    with urllib.request.urlopen(req, timeout=timeout) as response:
        return json.loads(response.read().decode("utf-8"))


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--out", default="assets/osm/osm_city.json")
    parser.add_argument("--timeout", type=int, default=180)
    parser.add_argument("--retries", type=int, default=2)
    args = parser.parse_args()

    south, west, north, east = BBOX
    query = f"""
[out:json][timeout:{args.timeout}];
(
  way["landuse"~"^(industrial|commercial|retail)$"]({south},{west},{north},{east});
  way["amenity"~"^(school|university|college|hospital)$"]({south},{west},{north},{east});
  relation["landuse"~"^(industrial|commercial|retail)$"]({south},{west},{north},{east});
  relation["amenity"~"^(school|university|college|hospital)$"]({south},{west},{north},{east});
);
out body geom;
"""
    data = None
    errors = []
    for attempt in range(args.retries + 1):
        for endpoint in OVERPASS:
            try:
                data = request_overpass(endpoint, query, args.timeout)
                break
            except Exception as exc:
                errors.append(f"{endpoint}: {exc}")
        if data is not None:
            break
        if attempt < args.retries:
            time.sleep(3 * (attempt + 1))
    if data is None:
        raise SystemExit("Overpass request failed:\n" + "\n".join(errors))

    features = []
    skipped = []
    for element in data.get("elements", []):
        tags = element.get("tags") or {}
        if not (tags.get("landuse") or tags.get("amenity")):
            continue
        rings = []
        if element.get("type") == "way":
            coords = [[p["lon"], p["lat"]] for p in element.get("geometry", [])]
            if len(coords) >= 4 and coords[0] == coords[-1]:
                rings = [coords]
        elif element.get("type") == "relation":
            segments = []
            for member in element.get("members", []):
                if member.get("type") != "way" or member.get("role") != "outer":
                    continue
                coords = [(p["lon"], p["lat"]) for p in member.get("geometry", [])]
                if len(coords) >= 2:
                    segments.append(LineString(coords))
            if segments:
                merged = unary_union(segments)
                rings = [
                    [list(coord[:2]) for coord in poly.exterior.coords]
                    for poly in polygonize(merged)
                    if not poly.is_empty and poly.area > 0
                ]
        if not rings:
            skipped.append(f'{element.get("type")}/{element.get("id")}')
            continue
        for part, ring in enumerate(rings):
            features.append({
                "id": f'{element.get("type")}/{element.get("id")}' + (f':{part}' if len(rings) > 1 else ''),
                "p": ring,
                "t": tags,
            })

    output = {
        "meta": {
            "source": "OpenStreetMap Overpass API",
            "bbox_south_west_north_east": list(BBOX),
            "query": query.strip(),
            "element_count": len(data.get("elements", [])),
            "polygon_count": len(features),
            "skipped_unclosed_or_unpolygonized": skipped,
        },
        "landuse": features,
    }
    path = Path(args.out)
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(output, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    print(json.dumps({
        "output": str(path),
        "osm_elements": output["meta"]["element_count"],
        "landuse_polygons": len(features),
        "skipped": len(skipped),
    }, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()
