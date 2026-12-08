#!/usr/bin/env python3
"""Compare selected building footprints with exact OSM way geometries.

The report is diagnostic only: polygon overlap does not establish a building's
real-world identity or justify changing its class.
"""
from __future__ import annotations

import argparse
import json
import time
import urllib.parse
import urllib.request
from pathlib import Path

from shapely.geometry import Polygon
from shapely.ops import unary_union

ORIGIN_LON, ORIGIN_LAT = 110.99099, 35.01529
import math
MX = math.cos(math.radians(ORIGIN_LAT)) * 111320.0
MY = 110574.0 + (111694.0 - 110574.0) * math.sin(math.radians(ORIGIN_LAT)) ** 2

TARGETS = {
    "B05534": ("way/255803272",),
    "B06475": ("way/376498939", "way/473467133"),
}
OVERPASS = (
    "https://overpass.private.coffee/api/interpreter",
    "https://maps.mail.ru/osm/tools/overpass/api/interpreter",
    "https://ovp.dresel.systems/api-as/interpreter",
    "https://overpass-api.de/api/interpreter",
)


def lonlat_to_xz(lon, lat):
    return ((float(lon) - ORIGIN_LON) * MX,
            -(float(lat) - ORIGIN_LAT) * MY)


def building_footprints(buildings_path, selected=None):
    data = json.loads(Path(buildings_path).read_text(encoding="utf-8"))
    selected = set(selected or TARGETS)
    parts = {}
    for item in data.get("b", []):
        bid = item.get("id")
        if bid not in selected:
            continue
        points = item.get("p") or []
        if len(points) < 3:
            continue
        geom = Polygon(points)
        if not geom.is_valid:
            geom = geom.buffer(0)
        if not geom.is_empty and geom.area > 0:
            parts.setdefault(bid, []).append(geom)
    return {bid: unary_union(items) for bid, items in parts.items()}


def osm_way_geometry(element):
    coords = [lonlat_to_xz(p["lon"], p["lat"])
              for p in element.get("geometry", [])
              if p.get("lon") is not None and p.get("lat") is not None]
    if len(coords) < 2:
        return None
    if len(coords) >= 4 and coords[0] == coords[-1]:
        geom = Polygon(coords)
        if not geom.is_valid:
            geom = geom.buffer(0)
    else:
        from shapely.geometry import LineString
        geom = LineString(coords)
    return None if geom.is_empty else geom


def polygon_rings(geom):
    """Return exact exterior/interior rings for polygonal source geometry."""
    polygons = list(geom.geoms) if geom.geom_type == "MultiPolygon" else [geom]
    result = []
    for polygon in polygons:
        result.append({
            "exterior_xz": [[round(float(x), 4), round(float(z), 4)] for x, z in polygon.exterior.coords],
            "interiors_xz": [
                [[round(float(x), 4), round(float(z), 4)] for x, z in ring.coords]
                for ring in polygon.interiors
            ],
            "exterior_lonlat": [
                [round(ORIGIN_LON + float(x) / MX, 10),
                 round(ORIGIN_LAT - float(z) / MY, 10)]
                for x, z in polygon.exterior.coords
            ],
            "interiors_lonlat": [
                [[round(ORIGIN_LON + float(x) / MX, 10),
                  round(ORIGIN_LAT - float(z) / MY, 10)] for x, z in ring.coords]
                for ring in polygon.interiors
            ],
        })
    return result


def compare(buildings, elements):
    by_osm = {}
    for element in elements:
        osm_id = f'{element.get("type")}/{element.get("id")}'
        geom = osm_way_geometry(element)
        if geom is not None:
            by_osm[osm_id] = (element, geom)
    rows = []
    for bid, footprint in buildings.items():
        for osm_id in TARGETS.get(bid, ()):
            pair = by_osm.get(osm_id)
            if pair is None:
                rows.append({"building_id": bid, "osm_id": osm_id,
                             "status": "missing_geometry"})
                continue
            element, geom = pair
            inter = footprint.intersection(geom)
            area_overlap = inter.area if footprint.area and geom.area else 0.0
            rows.append({
                "building_id": bid,
                "building_area_m2": round(footprint.area, 2),
                "building_bounds_xz": [round(v, 2) for v in footprint.bounds],
                "building_geometry": polygon_rings(footprint),
                "osm_id": osm_id,
                "osm_name": (element.get("tags") or {}).get("name", ""),
                "osm_geometry_type": geom.geom_type,
                "osm_area_m2": round(geom.area, 2) if geom.geom_type in ("Polygon", "MultiPolygon") else None,
                "osm_bounds_xz": [round(v, 2) for v in geom.bounds],
                "osm_geometry_lonlat": [
                    [round(float(point["lon"]), 8), round(float(point["lat"]), 8)]
                    for point in element.get("geometry", [])
                    if point.get("lon") is not None and point.get("lat") is not None
                ],
                "osm_valid": bool(geom.is_valid),
                "intersection_area_m2": round(area_overlap, 2),
                "building_overlap_pct": round(100 * area_overlap / footprint.area, 4) if footprint.area else 0,
                "osm_overlap_pct": round(100 * area_overlap / geom.area, 4) if geom.geom_type in ("Polygon", "MultiPolygon") and geom.area else None,
                "distance_m": round(footprint.distance(geom), 3),
                "decision": "geometry_conflict_review_only",
            })
    return rows


def fetch_ways(ids, timeout=180, retries=2):
    numeric_ids = sorted({int(value.split("/", 1)[1]) for value in ids})
    query = "[out:json][timeout:%d];way(id:%s);out geom tags;" % (timeout, ",".join(map(str, numeric_ids)))
    errors = []
    for attempt in range(retries + 1):
        for endpoint in OVERPASS:
            try:
                body = urllib.parse.urlencode({"data": query}).encode()
                request = urllib.request.Request(endpoint, data=body, headers={
                    "User-Agent": "yanhu-world-geometry-conflict-audit/1.0",
                    "Content-Type": "application/x-www-form-urlencoded",
                })
                with urllib.request.urlopen(request, timeout=timeout) as response:
                    payload = json.loads(response.read().decode("utf-8"))
                if not isinstance(payload, dict) or not isinstance(payload.get("elements"), list):
                    raise ValueError("invalid Overpass elements response")
                return payload["elements"]
            except Exception as exc:
                errors.append(f"{endpoint}: {exc}")
        if attempt < retries:
            time.sleep(5 * (attempt + 1))
    raise RuntimeError("Unable to fetch exact OSM ways: " + " | ".join(errors))


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--buildings", default="app/public/data/buildings.json")
    parser.add_argument("--out", default="artifacts/building_osm_geometry_conflicts.json")
    parser.add_argument("--timeout", type=int, default=180)
    args = parser.parse_args()
    buildings = building_footprints(args.buildings)
    missing = sorted(set(TARGETS) - set(buildings))
    if missing:
        raise SystemExit("Missing target building footprints: " + ", ".join(missing))
    ids = [osm_id for values in TARGETS.values() for osm_id in values]
    elements = fetch_ways(ids, timeout=args.timeout)
    rows = compare(buildings, elements)
    output = {
        "meta": {
            "source": "OpenStreetMap Overpass API",
            "projection": "project local X/Z metres, equirectangular approximation",
            "targets": list(TARGETS),
            "warning": "Geometry overlap is a data-quality signal, not proof of building identity or classification.",
            "missing_osm_ids": sorted(set(ids) - {f'{e.get("type")}/{e.get("id")}' for e in elements}),
        },
        "results": rows,
    }
    path = Path(args.out)
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(output, ensure_ascii=False, indent=2), encoding="utf-8")
    print(json.dumps({"output": str(path), "rows": len(rows),
                      "missing_osm_ids": output["meta"]["missing_osm_ids"]},
                     ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()
