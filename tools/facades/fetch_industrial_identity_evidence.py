#!/usr/bin/env python3
"""Fetch named/tagged OSM features around the 24 industrial prototype buildings.

The local X/Z centroids come from special_buildings_69.csv and are converted
with the exact projection constants used by audit_special_building_landuse.py.
This is an identity-evidence extract only; it never changes building classes.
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

ORIGIN_LON, ORIGIN_LAT = 110.99099, 35.01529
MX = math.cos(math.radians(ORIGIN_LAT)) * 111320.0
MY = 110574.0 + (111694.0 - 110574.0) * math.sin(math.radians(ORIGIN_LAT)) ** 2
ENDPOINTS = (
    "https://overpass.private.coffee/api/interpreter",
    "https://maps.mail.ru/osm/tools/overpass/api/interpreter",
    "https://ovp.dresel.systems/api-as/interpreter",
    "https://overpass-api.de/api/interpreter",
)


def load_targets(path):
    with open(path, newline="", encoding="utf-8-sig") as stream:
        rows = list(csv.DictReader(stream))
    targets = []
    for row in rows:
        if row.get("current_class") != "industrial":
            continue
        x, z = float(row["centroid_x_m"]), float(row["centroid_z_m"])
        targets.append({
            "id": row["id"],
            "x_m": x,
            "z_m": z,
            "lon": ORIGIN_LON + x / MX,
            "lat": ORIGIN_LAT - z / MY,
            "area_m2": float(row["footprint_area_m2"]),
            "height_m": float(row["height_m"]),
        })
    return targets


def build_query(targets, radius):
    clauses = []
    for target in targets:
        around = f'(around:{radius},{target["lat"]:.7f},{target["lon"]:.7f})'
        clauses.extend([
            f'nwr{around}["name"];',
            f'nwr{around}["industrial"];',
            f'nwr{around}["landuse"~"^(industrial|commercial|retail)$"];',
            f'nwr{around}["building"~"^(industrial|warehouse|commercial|retail)$"];',
            f'nwr{around}["craft"];',
            f'nwr{around}["man_made"~"^(works|warehouse|silo)$"];',
        ])
    return "[out:json][timeout:180];\n(\n" + "\n".join(clauses) + "\n);\nout center tags;"

def fetch(query, timeout):
    errors = []
    for attempt in range(3):
        for endpoint in ENDPOINTS:
            try:
                body = urllib.parse.urlencode({"data": query}).encode()
                req = urllib.request.Request(endpoint, data=body, headers={
                    "User-Agent": "yanhu-world-industrial-identity-audit/1.0",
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


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--ids", default="tools/facades/special_buildings_69.csv")
    parser.add_argument("--radius", type=int, default=180)
    parser.add_argument("--timeout", type=int, default=180)
    parser.add_argument("--out", default="artifacts/industrial_identity_evidence.json")
    args = parser.parse_args()

    targets = load_targets(args.ids)
    data = fetch(build_query(targets, args.radius), args.timeout)
    elements = []
    for element in data["elements"]:
        tags = element.get("tags") or {}
        center = element.get("center") or {}
        if "lat" not in center or "lon" not in center:
            # Nodes have their own coordinates; ways/relations normally have center.
            center = {"lat": element.get("lat"), "lon": element.get("lon")}
        if center.get("lat") is None or center.get("lon") is None:
            continue
        matched = []
        for target in targets:
            dx = (center["lon"] - target["lon"]) * MX
            dz = -(center["lat"] - target["lat"]) * MY
            distance = math.hypot(dx, dz)
            if distance <= args.radius:
                matched.append({"building_id": target["id"], "distance_m": round(distance, 1)})
        if matched:
            elements.append({
                "osm_id": f'{element.get("type")}/{element.get("id")}',
                "tags": tags,
                "center": center,
                "nearby_targets": sorted(matched, key=lambda item: item["distance_m"]),
            })

    result = {
        "meta": {
            "source": "OpenStreetMap Overpass API",
            "radius_m": args.radius,
            "target_count": len(targets),
            "element_count": len(data["elements"]),
            "matched_evidence_count": len(elements),
            "warning": "Nearby features are identity clues, not proof of building identity or classification.",
        },
        "targets": targets,
        "evidence": elements,
    }
    output = Path(args.out)
    output.parent.mkdir(parents=True, exist_ok=True)
    output.write_text(json.dumps(result, ensure_ascii=False, indent=2), encoding="utf-8")
    print(json.dumps(result["meta"], ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()
