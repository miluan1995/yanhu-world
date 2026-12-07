#!/usr/bin/env python3
"""Fetch OSM identity evidence near the 24 industrial prototype building footprints.

Nearby features are evidence leads only; this script never changes classification.
"""
from __future__ import annotations

import argparse
import csv
import json
import math
import time
import urllib.parse
import urllib.request
from pathlib import Path

from shapely.geometry import LineString, Point, Polygon
from shapely.ops import polygonize, unary_union

ORIGIN_LON, ORIGIN_LAT = 110.99099, 35.01529
MX = math.cos(math.radians(ORIGIN_LAT)) * 111320.0
MY = 110574.0 + (111694.0 - 110574.0) * math.sin(math.radians(ORIGIN_LAT)) ** 2
ENDPOINTS = (
    "https://overpass.private.coffee/api/interpreter",
    "https://maps.mail.ru/osm/tools/overpass/api/interpreter",
    "https://ovp.dresel.systems/api-as/interpreter",
    "https://overpass-api.de/api/interpreter",
)


def lonlat_to_xz(point):
    return ((float(point["lon"]) - ORIGIN_LON) * MX,
            -(float(point["lat"]) - ORIGIN_LAT) * MY)


def load_targets(ids_path, buildings_path):
    with open(ids_path, newline="", encoding="utf-8-sig") as stream:
        rows = list(csv.DictReader(stream))
    data = json.loads(Path(buildings_path).read_text(encoding="utf-8"))
    by_id = {}
    for row in rows:
        if row.get("current_class") != "industrial":
            continue
        bid = row["id"]
        index = int(row["building_index"])
        item = data["b"][index]
        footprint = Polygon(item.get("p", []))
        if not footprint.is_valid:
            footprint = footprint.buffer(0)
        if footprint.is_empty:
            continue
        by_id.setdefault(bid, []).append(footprint)
    targets = []
    for row in rows:
        bid = row.get("id")
        if row.get("current_class") != "industrial" or bid not in by_id:
            continue
        footprint = unary_union(by_id[bid])
        targets.append({
            "id": bid,
            "footprint": footprint,
            "centroid_x_m": footprint.centroid.x,
            "centroid_z_m": footprint.centroid.y,
            "area_m2": round(footprint.area, 2),
            "height_m": float(row["height_m"]),
        })
    return targets


def build_query(targets, radius):
    clauses = []
    for target in targets:
        x, z = target["centroid_x_m"], target["centroid_z_m"]
        lon, lat = ORIGIN_LON + x / MX, ORIGIN_LAT - z / MY
        around = f"(around:{radius},{lat:.7f},{lon:.7f})"
        clauses.extend([
            f'nwr{around}["name"];',
            f'nwr{around}["industrial"];',
            f'nwr{around}["landuse"~"^(industrial|commercial|retail)$"];',
            f'nwr{around}["building"~"^(industrial|warehouse|commercial|retail)$"];',
            f'nwr{around}["craft"];',
            f'nwr{around}["man_made"~"^(works|warehouse|silo)$"];',
        ])
    return "[out:json][timeout:180];\n(\n" + "\n".join(clauses) + "\n);\nout geom tags;"


def fetch(query, timeout):
    errors = []
    for attempt in range(3):
        for endpoint in ENDPOINTS:
            try:
                body = urllib.parse.urlencode({"data": query}).encode()
                req = urllib.request.Request(endpoint, data=body, headers={
                    "User-Agent": "yanhu-world-industrial-identity-audit/1.1",
                    "Content-Type": "application/x-www-form-urlencoded",
                })
                with urllib.request.urlopen(req, timeout=timeout) as response:
                    data = json.loads(response.read().decode("utf-8"))
                if not isinstance(data, dict) or not isinstance(data.get("elements"), list):
                    raise ValueError("invalid Overpass elements response")
                return data
            except Exception as exc:
                errors.append(f"{endpoint}: {exc}")
        if attempt < 2:
            time.sleep(8 * (attempt + 1))
    raise RuntimeError("All Overpass endpoints failed: " + " | ".join(errors))


def element_geometry(element):
    """Build a local-metre geometry from Overpass out-geom way/relation data."""
    kind = element.get("type")
    if kind == "node" and element.get("lat") is not None and element.get("lon") is not None:
        return Point(lonlat_to_xz({"lat": element["lat"], "lon": element["lon"]}))
    if kind == "way":
        coords = [lonlat_to_xz(p) for p in element.get("geometry", [])]
        if len(coords) < 2:
            return None
        if len(coords) >= 4 and coords[0] == coords[-1]:
            polygon = Polygon(coords)
            return polygon if polygon.is_valid else polygon.buffer(0)
        return LineString(coords)
    if kind == "relation":
        outer_lines, inner_rings = [], []
        for member in element.get("members", []):
            if member.get("type") != "way":
                continue
            coords = [lonlat_to_xz(p) for p in member.get("geometry", [])]
            if len(coords) < 4 or coords[0] != coords[-1]:
                continue
            ring = Polygon(coords)
            if not ring.is_valid:
                ring = ring.buffer(0)
            if ring.is_empty or ring.area <= 0:
                continue
            if member.get("role") == "inner":
                inner_rings.append(ring)
            else:
                outer_lines.append(LineString(coords))
        if not outer_lines:
            return None
        outer_polygons = list(polygonize(unary_union(outer_lines)))
        if not outer_polygons:
            return None
        assembled = []
        for outer in outer_polygons:
            holes = [
                list(inner.exterior.coords) for inner in inner_rings
                if outer.contains(inner.representative_point()) and outer.covers(inner)
            ]
            polygon = Polygon(outer.exterior.coords, holes)
            if not polygon.is_valid:
                polygon = polygon.buffer(0)
            if not polygon.is_empty and polygon.area > 0:
                assembled.append(polygon)
        return unary_union(assembled) if assembled else None
    return None


def match_evidence(targets, elements, radius):
    matched = []
    for element in elements:
        tags = element.get("tags") or {}
        geometry = element_geometry(element)
        if geometry is None or geometry.is_empty:
            continue
        nearby = []
        for target in targets:
            distance = target["footprint"].distance(geometry)
            if distance <= radius:
                nearby.append({
                    "building_id": target["id"],
                    "distance_m": round(distance, 1),
                    "intersects_footprint": distance <= 0.01,
                })
        if nearby:
            matched.append({
                "osm_id": f'{element.get("type")}/{element.get("id")}',
                "tags": tags,
                "geometry_type": geometry.geom_type,
                "nearby_targets": sorted(nearby, key=lambda item: item["distance_m"]),
            })
    return matched


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--ids", default="tools/facades/special_buildings_69.csv")
    parser.add_argument("--buildings", default="app/public/data/buildings.json")
    parser.add_argument("--radius", type=int, default=180)
    parser.add_argument("--timeout", type=int, default=180)
    parser.add_argument("--out", default="artifacts/industrial_identity_evidence.json")
    args = parser.parse_args()

    targets = load_targets(args.ids, args.buildings)
    data = fetch(build_query(targets, args.radius), args.timeout)
    evidence = match_evidence(targets, data["elements"], args.radius)
    result = {
        "meta": {
            "source": "OpenStreetMap Overpass API",
            "radius_m": args.radius,
            "target_count": len(targets),
            "element_count": len(data["elements"]),
            "matched_evidence_count": len(evidence),
            "distance_method": "minimum planar distance between full OSM geometry and building footprint",
            "warning": "Nearby features are identity clues, not proof of building identity or classification.",
        },
        "targets": [{
            "id": t["id"], "centroid_x_m": round(t["centroid_x_m"], 2),
            "centroid_z_m": round(t["centroid_z_m"], 2),
            "area_m2": t["area_m2"], "height_m": t["height_m"],
        } for t in targets],
        "evidence": evidence,
    }
    output = Path(args.out)
    output.parent.mkdir(parents=True, exist_ok=True)
    output.write_text(json.dumps(result, ensure_ascii=False, indent=2), encoding="utf-8")
    print(json.dumps(result["meta"], ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()
