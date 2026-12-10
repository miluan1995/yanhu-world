#!/usr/bin/env python3
"""将 data/plan/plan.geojson 编译为轻量前端全城图集 app/public/data/city_atlas.json。

投影公式严格与 app/src/map/mapmath.js 保持一致（原点 运城钟楼 110.99099 E, 35.01529 N）。
"""

from __future__ import annotations

import json
import math
from pathlib import Path

ORIGIN_LON = 110.99099
ORIGIN_LAT = 35.01529
D2R = math.pi / 180.0
MX = math.cos(ORIGIN_LAT * D2R) * 111320.0
MY = 110574.0 + (111694.0 - 110574.0) * (math.sin(ORIGIN_LAT * D2R) ** 2)

POI_RULES = [
    ("钟楼", "landmark", "zhonglou"),
    ("鼓楼", "landmark", "zhonglou"),
    ("池神庙", "landmark", "temple"),
    ("观景台", "landmark", "platform"),
    ("彩虹门", "landmark", "rainbow"),
    ("南风广场", "landmark", "nanfeng"),
    ("红旗", "landmark", "hongqi"),
    ("关帝", "landmark", "guandi"),
    ("博物馆", "landmark", "museum"),
    ("万达", "civic", "wanda"),
    ("运城北站", "transit", "northstation"),
    ("运城站", "transit", "station"),
    ("机场", "transit", "airport"),
    ("汽车站", "transit", "busterminal"),
    ("中心医院", "hospital", "hospital"),
    ("人民医院", "hospital", None),
    ("人民公园", "park", "peoplespark"),
    ("公园", "park", None),
    ("涑水园", "park", None),
    ("禹都", "park", None),
    ("圣惠", "park", None),
    ("盐湖园", "park", None),
    ("盐湖景区", "park", None),
    ("运城学院", "civic", "college"),
]

KEEP_ZONE_LU = {"PARK", "GRN", "WATER", "SALT", "AIR", "CIV", "COM", "OLD", "RES", "VIL", "IND"}
COARSE_ZONE_LU = {"RES", "VIL", "IND"}
KEEP_PARCEL_LU = {"PARK", "GRN", "CIV", "COM", "IND"}

AREA_SHORT_NAMES = {
    "N0": "N0 老城",
    "L0": "L0 盐湖",
    "P1": "P1 西缝",
    "P2": "P2 中心站",
    "P3": "P3 东缝",
    "P4": "P4 北环",
    "P5": "P5 东城",
    "P6": "P6 中北",
    "P7": "P7 空港",
    "P8": "P8 北站",
    "P9": "P9 南山",
    "P10": "P10 西翼",
}


def ll_to_world(lon: float, lat: float) -> list[float]:
    return [round((lon - ORIGIN_LON) * MX, 1), round(-(lat - ORIGIN_LAT) * MY, 1)]


def decimate_pts(coords: list[list[float]], min_dist: float, closed: bool = False) -> list[list[float]]:
    if not coords:
        return []
    pts = [ll_to_world(c[0], c[1]) for c in coords]
    if len(pts) <= 3:
        return pts
    out = [pts[0]]
    m2 = min_dist * min_dist
    last_idx = len(pts) - (1 if closed else 0)
    for p in pts[1:last_idx]:
        dx = p[0] - out[-1][0]
        dz = p[1] - out[-1][1]
        if dx * dx + dz * dz >= m2:
            out.append(p)
    if not closed and out[-1] != pts[-1]:
        out.append(pts[-1])
    return out


def extract_outer_rings(gtype: str | None, coords: list) -> list[list[list[float]]]:
    if gtype == "Polygon" and coords:
        return [coords[0]]
    if gtype == "MultiPolygon":
        return [poly[0] for poly in coords if poly]
    return []


def ring_bbox(pts: list[list[float]]) -> list[float]:
    xs = [p[0] for p in pts]
    zs = [p[1] for p in pts]
    return [round(min(xs), 1), round(min(zs), 1), round(max(xs), 1), round(max(zs), 1)]


def classify_poi(name: str) -> tuple[str, str | None]:
    for kw, cat, spot in POI_RULES:
        if kw in name:
            return cat, spot
    return "landmark", None


def main() -> None:
    root = Path(__file__).resolve().parents[2]
    plan_path = root / "data" / "plan" / "plan.geojson"
    out_path = root / "app" / "public" / "data" / "city_atlas.json"

    plan = json.loads(plan_path.read_text(encoding="utf-8"))
    roads = []
    areas = []
    zones = []
    parcels = []
    keepouts = []
    nodes = []
    pois = []
    seen_poi = set()

    for feat in plan.get("features", []):
        props = feat.get("properties") or {}
        geom = feat.get("geometry") or {}
        gtype = geom.get("type")
        coords = geom.get("coords") if "coords" in geom else geom.get("coordinates")
        if not coords:
            continue
        layer = props.get("layer")

        if layer == "road":
            lines = [coords] if gtype == "LineString" else (coords if gtype == "MultiLineString" else [])
            hw = props.get("hw") or "unclassified"
            w = float(props.get("w_cw") or 10.0)
            name = props.get("name") or ""
            step = 2.5 if w >= 12 else 5.0
            for ln in lines:
                pts = decimate_pts(ln, step, closed=False)
                if len(pts) >= 2:
                    item = {"c": hw, "w": round(w, 1), "p": pts}
                    if name:
                        item["n"] = name
                    roads.append(item)

        elif layer == "area":
            aid = props.get("id") or ""
            name = props.get("name") or aid
            for ring in extract_outer_rings(gtype, coords):
                pts = decimate_pts(ring, 5.0, closed=True)
                if len(pts) >= 3:
                    areas.append({
                        "id": aid,
                        "name": name,
                        "short": AREA_SHORT_NAMES.get(aid, aid),
                        "bb": ring_bbox(pts),
                        "p": pts,
                    })

        elif layer == "zone":
            lu = props.get("lu")
            if lu not in KEEP_ZONE_LU:
                continue
            step = 14.0 if lu in COARSE_ZONE_LU else 5.0
            for ring in extract_outer_rings(gtype, coords):
                pts = decimate_pts(ring, step, closed=True)
                if len(pts) >= 3:
                    zones.append({"lu": lu, "p": pts})

        elif layer == "parcel":
            lu = props.get("lu")
            if lu not in KEEP_PARCEL_LU:
                continue
            for ring in extract_outer_rings(gtype, coords):
                pts = decimate_pts(ring, 4.0, closed=True)
                if len(pts) >= 3:
                    parcels.append({"lu": lu, "p": pts})

        elif layer == "keepout":
            for ring in extract_outer_rings(gtype, coords):
                pts = [ll_to_world(c[0], c[1]) for c in ring]
                if not pts:
                    continue
                x0, z0, x1, z1 = ring_bbox(pts)
                cx = round((x0 + x1) * 0.5, 1)
                cz = round((z0 + z1) * 0.5, 1)
                r = round(math.hypot(x1 - x0, z1 - z0) * 0.5, 1)
                keepouts.append({"bb": [x0, z0, x1, z1], "c": [cx, cz, r]})

        elif layer == "node" and gtype == "Point":
            nodes.append(ll_to_world(coords[0], coords[1]))

        elif layer == "landmark" and gtype == "Point":
            name = props.get("name") or props.get("id") or ""
            wx, wz = ll_to_world(coords[0], coords[1])
            cat, spot = classify_poi(name)
            pois.append({"name": name, "x": wx, "z": wz, "cat": cat, **({"spot": spot} if spot else {})})
            seen_poi.add(name)

    rot_zl = 0.3366
    czl, szl = math.cos(rot_zl), math.sin(rot_zl)
    extra_pois = [
        {
            "name": "红旗街商业核心",
            "x": round(700.0 * czl + (-355.0) * szl, 1),
            "z": round(-700.0 * szl + (-355.0) * czl, 1),
            "cat": "civic",
            "spot": "hongqi",
        },
        {
            "name": "解州关帝庙",
            "x": round(-16550.0 * czl + 6355.0 * szl, 1),
            "z": round(16550.0 * szl + 6355.0 * czl, 1),
            "cat": "landmark",
            "spot": "guandi",
        },
    ]
    for ep in extra_pois:
        if ep["name"] not in seen_poi:
            pois.append(ep)

    atlas = {
        "origin": {"lon": ORIGIN_LON, "lat": ORIGIN_LAT},
        "areas": areas,
        "roads": roads,
        "zones": zones,
        "parcels": parcels,
        "keepouts": keepouts,
        "nodes": nodes,
        "pois": pois,
    }
    text = json.dumps(atlas, ensure_ascii=False, separators=(",", ":"))
    out_path.write_text(text, encoding="utf-8")
    size_kb = out_path.stat().st_size / 1024.0
    print(
        f"city_atlas.json built: {size_kb:.1f} KB | "
        f"areas={len(areas)} roads={len(roads)} zones={len(zones)} parcels={len(parcels)} "
        f"keepouts={len(keepouts)} nodes={len(nodes)} pois={len(pois)}"
    )


if __name__ == "__main__":
    main()
