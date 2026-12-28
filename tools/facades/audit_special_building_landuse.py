#!/usr/bin/env python3
"""Audit selected building footprints against OSM landuse/amenity polygons.

Inputs:
  --buildings app/public/data/buildings.json (local metre XZ footprints)
  --osm assets/osm/osm_city.json (WGS84 OSM extract with a "landuse" array)
  --ids CSV/text file containing building IDs (CSV must have an "id" column)

No classification is changed. The CSV is evidence for a later, reviewed correction.
"""
from __future__ import annotations

import argparse
import csv
import json
import math
from collections import defaultdict
from pathlib import Path
from numbers import Integral

from shapely.ops import unary_union
from shapely.geometry import Polygon
from shapely.strtree import STRtree

ORIGIN_LON, ORIGIN_LAT = 110.99099, 35.01529
MX = math.cos(math.radians(ORIGIN_LAT)) * 111320.0
MY = 110574.0 + (111694.0 - 110574.0) * math.sin(math.radians(ORIGIN_LAT)) ** 2

LANDUSE_CLASS = {
    "industrial": "industrial",
    "school": "school",
    "university": "school",
    "college": "school",
    "hospital": "hospital",
    "commercial": "commercial",
    "retail": "commercial",
}
CLASS_BUILDING_TAG = {
    "industrial": "industrial",
    "school": "school",
    "hospital": "hospital",
    "commercial": "mall",
}


def lonlat_to_xz(point):
    lon, lat = point[:2]
    return ((lon - ORIGIN_LON) * MX, -(lat - ORIGIN_LAT) * MY)


def polygon_from_local(points):
    if len(points) < 3:
        return None
    geom = Polygon(points)
    if not geom.is_valid:
        geom = geom.buffer(0)
    if geom.is_empty or geom.area <= 0:
        return None
    return geom


def read_ids(path):
    text = Path(path).read_text(encoding="utf-8-sig")
    if not text.strip():
        return set()
    lines = [line for line in text.splitlines()
             if line.strip() and not line.lstrip().startswith("#")]
    first = lines[0].strip().lstrip("\\ufeff")
    if first == "id" or "id" in next(csv.reader([first])):
        rows = csv.DictReader(lines)
        if rows.fieldnames and "id" in rows.fieldnames:
            return {r["id"].strip() for r in rows if r.get("id", "").strip()}
    return {line.strip().split(",")[0] for line in lines}


def load_landuse(path):
    data = json.loads(Path(path).read_text(encoding="utf-8"))
    features = []
    for index, item in enumerate(data.get("landuse", [])):
        tags = item.get("t") or {}
        raw_class = tags.get("landuse") or tags.get("amenity")
        category = LANDUSE_CLASS.get(raw_class)
        points = item.get("p") or []
        if not category or len(points) < 4:
            continue
        geom = Polygon(
            [lonlat_to_xz(p) for p in points],
            [[lonlat_to_xz(p) for p in ring] for ring in item.get("h", [])],
        )
        if not geom.is_valid:
            geom = geom.buffer(0)
        if geom.is_empty or geom.area <= 0:
            continue
        features.append({
            "index": index,
            "category": category,
            "raw_tag": raw_class,
            "name": tags.get("name", ""),
            "geometry": geom,
        })
    return features


def load_buildings(path, selected):
    data = json.loads(Path(path).read_text(encoding="utf-8"))
    parts = defaultdict(list)
    heights = {}
    indices = defaultdict(list)
    for index, item in enumerate(data.get("b", [])):
        bid = item.get("id")
        if bid not in selected:
            continue
        geom = polygon_from_local(item.get("p", []))
        if geom is not None:
            parts[bid].append(geom)
            indices[bid].append(index)
            if item.get("h") is not None:
                heights.setdefault(bid, item.get("h"))

    # build_world.py emits one record per polygon part. A MultiPolygon can
    # therefore produce repeated IDs; audit the complete footprint, not just
    # whichever part happened to occur last in buildings.json.
    found = {
        bid: {
            "index": indices[bid][0],
            "indices": indices[bid],
            "part_count": len(parts[bid]),
            "geometry": unary_union(parts[bid]),
            "height_m": heights.get(bid),
        }
        for bid in parts
    }
    missing = sorted(selected - set(found))
    return found, missing


def audit(buildings, landuse):
    geoms = [f["geometry"] for f in landuse]
    tree = STRtree(geoms) if geoms else None
    identity = {id(g): i for i, g in enumerate(geoms)}
    landuse_area_by_class = {}
    for category in {f["category"] for f in landuse}:
        landuse_area_by_class[category] = unary_union(
            [f["geometry"] for f in landuse if f["category"] == category]
        ).area
    rows = []
    for bid, b in buildings.items():
        footprint = b["geometry"]
        by_class = defaultdict(list)
        representative = {}
        for hit in (tree.query(footprint) if tree is not None else []):
            if isinstance(hit, Integral) or hasattr(hit, "__index__"):
                f = landuse[int(hit)]
            else:
                f = landuse[identity[id(hit)]]
            if not footprint.intersects(f["geometry"]):
                continue
            inter = footprint.intersection(f["geometry"])
            if inter.area <= 0.01:
                continue
            by_class[f["category"]].append(inter)
            previous = representative.get(f["category"])
            if previous is None or inter.area > previous[1]:
                representative[f["category"]] = (f, inter.area)

        # Union same-class intersections to avoid double-counting overlapping OSM polygons.
        class_intersections = {
            category: unary_union(parts)
            for category, parts in by_class.items()
        }
        class_areas = {
            category: geom.area for category, geom in class_intersections.items()
        }
        ordered = sorted(class_areas.items(), key=lambda item: item[1], reverse=True)
        primary_class, primary_area = ordered[0] if ordered else (None, 0.0)
        second_class, second_area = ordered[1] if len(ordered) > 1 else ("", 0.0)
        primary_feature = representative[primary_class][0] if primary_class else None
        all_union = unary_union(list(class_intersections.values())) if class_intersections else None
        building_area = footprint.area
        coverage = primary_area / building_area if building_area else 0.0
        rows.append({
            "id": bid,
            "building_index": b["index"],
            "building_indices": ";".join(map(str, b.get("indices", [b["index"]]))),
            "building_part_count": b.get("part_count", 1),
            "height_m": b["height_m"],
            "building_area_m2": round(building_area, 2),
            "primary_landuse_class": primary_class or "",
            "primary_landuse_name": primary_feature["name"] if primary_feature else "",
            "primary_landuse_tag": primary_feature["raw_tag"] if primary_feature else "",
            "primary_overlap_m2": round(primary_area, 2),
            "primary_building_coverage_pct": round(coverage * 100, 2),
            "primary_landuse_coverage_pct": round(
                primary_area / landuse_area_by_class[primary_class] * 100, 4
            ) if primary_class and landuse_area_by_class.get(primary_class, 0) else 0.0,
            "all_intersections_building_coverage_pct": round(
                min(all_union.area / building_area, 1.0) * 100, 2
            ) if all_union is not None and building_area else 0.0,
            "second_class": second_class,
            "second_class_overlap_m2": round(second_area, 2),
            "class_area_breakdown": ";".join(
                f"{category}:{area:.2f}" for category, area in ordered
            ),
            "candidate": CLASS_BUILDING_TAG.get(primary_class, "") if primary_class else "",
            "review_flag": (
                "no_landuse_overlap" if not ordered else
                "mixed_landuse" if len(ordered) > 1 and second_area >= primary_area * 0.25 else
                "weak_overlap" if coverage < 0.25 else
                "review" if coverage < 0.60 else
                "strong_overlap"
            ),
        })
    return rows


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--buildings", required=True)
    parser.add_argument("--osm", required=True, help="OSM JSON containing a landuse array")
    parser.add_argument("--ids", required=True, help="CSV with id column, or one ID per line")
    parser.add_argument("--out", required=True)
    args = parser.parse_args()

    selected = read_ids(args.ids)
    buildings, missing = load_buildings(args.buildings, selected)
    landuse = load_landuse(args.osm)
    rows = audit(buildings, landuse)
    fields = list(rows[0]) if rows else [
        "id", "building_index", "building_indices", "building_part_count", "height_m", "building_area_m2",
        "primary_landuse_class", "primary_landuse_name", "primary_landuse_tag",
        "primary_overlap_m2", "primary_building_coverage_pct",
        "primary_landuse_coverage_pct", "all_intersections_building_coverage_pct",
        "second_class", "second_class_overlap_m2", "class_area_breakdown",
        "candidate", "review_flag",
    ]
    output_path = Path(args.out)
    output_path.parent.mkdir(parents=True, exist_ok=True)
    with open(output_path, "w", newline="", encoding="utf-8-sig") as stream:
        writer = csv.DictWriter(stream, fieldnames=fields)
        writer.writeheader()
        writer.writerows(rows)
    print(json.dumps({
        "requested_ids": len(selected),
        "matched_buildings": len(buildings),
        "missing_ids": missing,
        "landuse_polygons": len(landuse),
        "rows_written": len(rows),
        "output": args.out,
    }, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()
