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

from shapely.geometry import LineString, Polygon
from shapely.ops import polygonize, unary_union

BBOX = (35.000, 110.982, 35.036, 111.018)  # south, west, north, east
# Public global instances; queried sequentially for this one-off city audit.
OVERPASS = (
    "https://overpass.private.coffee/api/interpreter",
    "https://maps.mail.ru/osm/tools/overpass/api/interpreter",
    "https://ovp.dresel.systems/api-as/interpreter",
    "https://overpass-api.de/api/interpreter",
)

def request_overpass(endpoint: str, query: str, timeout: int):
    payload = urllib.parse.urlencode({"data": query}).encode()
    req = urllib.request.Request(
        endpoint, data=payload,
        headers={"User-Agent": "yanhu-world-landuse-audit/1.0", "Content-Type": "application/x-www-form-urlencoded"},
    )
    with urllib.request.urlopen(req, timeout=timeout) as response:
        return json.loads(response.read().decode("utf-8"))



def _polygonize_member_rings(members):
    """Build outer polygons while preserving relation inner rings as holes."""
    grouped = {"outer": [], "inner": []}
    for member in members:
        role = member.get("role")
        if member.get("type") != "way" or role not in grouped:
            continue
        coords = [(p["lon"], p["lat"]) for p in member.get("geometry", [])]
        if len(coords) >= 2:
            grouped[role].append(LineString(coords))

    def polygons(lines):
        if not lines:
            return []
        return [p for p in polygonize(unary_union(lines))
                if not p.is_empty and p.area > 0]

    outer_polygons = polygons(grouped["outer"])
    inner_polygons = polygons(grouped["inner"])
    result = []
    for outer in outer_polygons:
        holes = [
            list(inner.exterior.coords)
            for inner in inner_polygons
            if outer.contains(inner.representative_point()) and outer.covers(inner)
        ]
        geom = Polygon(outer.exterior.coords, holes)
        if not geom.is_empty and geom.area > 0:
            result.append(geom)
    return result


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
  way["landuse"~"^(industrial|commercial|retail|education|healthcare)$"]({south},{west},{north},{east});
  way["amenity"~"^(school|university|college|hospital)$"]({south},{west},{north},{east});
  way["building"~"^(industrial|commercial|retail|school|university|college|hospital)$"]({south},{west},{north},{east});
  way["industrial"]({south},{west},{north},{east});
  way["healthcare"]({south},{west},{north},{east});
  relation["landuse"~"^(industrial|commercial|retail|education|healthcare)$"]({south},{west},{north},{east});
  relation["amenity"~"^(school|university|college|hospital)$"]({south},{west},{north},{east});
  relation["building"~"^(industrial|commercial|retail|school|university|college|hospital)$"]({south},{west},{north},{east});
  relation["industrial"]({south},{west},{north},{east});
  relation["healthcare"]({south},{west},{north},{east});
);
out body geom;
"""
    data = None
    errors = []
    # Try each global instance once per round, then back off. A failed mirror
    # must never be interpreted as an empty OSM result.
    for attempt in range(args.retries + 1):
        for endpoint in OVERPASS:
            try:
                candidate = request_overpass(endpoint, query, args.timeout)
                if not isinstance(candidate, dict) or not isinstance(candidate.get("elements"), list):
                    raise ValueError("Overpass response is not a JSON elements document")
                data = candidate
                break
            except Exception as exc:
                errors.append(f"attempt {attempt + 1} {endpoint}: {exc}")
                time.sleep(1)
        if data is not None:
            break
        if attempt < args.retries:
            time.sleep(8 * (attempt + 1))
    if data is None:
        raise SystemExit("Overpass request failed:\n" + "\n".join(errors))

    features = []
    skipped = []
    for element in data.get("elements", []):
        tags = element.get("tags") or {}
        if not any(tags.get(key) for key in ("landuse", "amenity", "building", "industrial", "healthcare")):
            continue
        rings = []
        if element.get("type") == "way":
            coords = [[p["lon"], p["lat"]] for p in element.get("geometry", [])]
            if len(coords) >= 4 and coords[0] == coords[-1]:
                rings = [coords]
        elif element.get("type") == "relation":
            rings = _polygonize_member_rings(element.get("members", []))
        if not rings:
            skipped.append(f'{element.get("type")}/{element.get("id")}')
            continue
        for part, ring in enumerate(rings):
            if isinstance(ring, Polygon):
                shell = [list(coord[:2]) for coord in ring.exterior.coords]
                holes = [
                    [list(coord[:2]) for coord in interior.coords]
                    for interior in ring.interiors
                ]
            else:
                shell, holes = ring, []
            features.append({
                "id": f'{element.get("type")}/{element.get("id")}' + (f':{part}' if len(rings) > 1 else ''),
                "p": shell,
                "h": holes,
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
