#!/usr/bin/env python3
"""修复 data/plan/plan.geojson 全城边界与 12 个功能分区（N0/L0/P1..P10）。

消除 4 处历史盲区与边界微缝重叠：
  1) EXT 西扩至 110.92100、北扩至 35.12650，囊括运城学院并对齐 P7/P8；
  2) P2 扩展至 [110.96357, 110.98200] x [35.01529, 35.04503]，纳入中心汽车站；
  3) P8 改为 L 形闭环，纳入运城北站与运城学院且与 P6/P7 零重叠；
  4) P3/P5 东扩至 111.08800 并对齐 111.01800，新增 P9（南山新境/盐湖南岸）与 P10（西翼/盐湖西岸）。
"""

from __future__ import annotations

import json
from pathlib import Path


def rect_ring(x0: float, y0: float, x1: float, y1: float) -> list[list[float]]:
    return [
        [x0, y0],
        [x1, y0],
        [x1, y1],
        [x0, y1],
        [x0, y0],
    ]


def point_in_ring(lon: float, lat: float, ring: list[list[float]]) -> bool:
    """射线法判定点是否在闭合多边形内（含边界容差）。"""
    inside = False
    n = len(ring)
    j = n - 1
    for i in range(n):
        xi, yi = ring[i][0], ring[i][1]
        xj, yj = ring[j][0], ring[j][1]
        min_x, max_x = (xi, xj) if xi <= xj else (xj, xi)
        min_y, max_y = (yi, yj) if yi <= yj else (yj, yi)
        if min_x - 1e-9 <= lon <= max_x + 1e-9 and min_y - 1e-9 <= lat <= max_y + 1e-9:
            cross = abs((lon - xi) * (yj - yi) - (lat - yi) * (xj - xi))
            if cross <= 1e-11:
                return True
        if ((yi > lat) != (yj > lat)) and (lon < (xj - xi) * (lat - yi) / (yj - yi) + xi):
            inside = not inside
        j = i
    return inside


def strictly_inside_ring(lon: float, lat: float, ring: list[list[float]]) -> bool:
    """严格内部判定（不含边界线段），用于两两分区重叠检测。"""
    n = len(ring)
    j = n - 1
    inside = False
    for i in range(n):
        xi, yi = ring[i][0], ring[i][1]
        xj, yj = ring[j][0], ring[j][1]
        min_x, max_x = (xi, xj) if xi <= xj else (xj, xi)
        min_y, max_y = (yi, yj) if yi <= yj else (yj, yi)
        if min_x - 1e-8 <= lon <= max_x + 1e-8 and min_y - 1e-8 <= lat <= max_y + 1e-8:
            cross = abs((lon - xi) * (yj - yi) - (lat - yi) * (xj - xi))
            if cross <= 1e-10:
                return False
        if ((yi > lat) != (yj > lat)) and (lon < (xj - xi) * (lat - yi) / (yj - yi) + xi):
            inside = not inside
        j = i
    return inside


EXT_RING = rect_ring(110.92100, 34.97000, 111.08800, 35.12650)

AREA_UPDATES: dict[str, dict] = {
    "P2": {
        "name": "西缝北段（圣惠南路–中心汽车站）",
        "ring": rect_ring(110.96357, 35.01529, 110.98200, 35.04503),
    },
    "P3": {
        "name": "东缝（学苑路/槐东路/盐湖园）",
        "ring": rect_ring(111.01800, 35.00000, 111.08800, 35.02701),
    },
    "P4": {
        "name": "北区以北老城外环",
        "ring": rect_ring(110.98200, 35.03600, 111.01800, 35.04503),
    },
    "P5": {
        "name": "东城（万达/博物馆/中心医院/禹都公园/八一水库）",
        "ring": rect_ring(111.01800, 35.02701, 111.08800, 35.07839),
    },
    "P6": {
        "name": "中北城（学苑北/人民北/中银北/涑水）",
        "ring": rect_ring(110.96357, 35.04503, 111.01800, 35.07839),
    },
    "P7": {
        "name": "空港·经开区（机场大道/康杰北路）",
        "ring": rect_ring(111.00744, 35.07839, 111.08800, 35.12650),
    },
    "P8": {
        "name": "西北（运城北站/运城学院/解放北路/复旦大街）",
        "ring": [
            [110.92100, 35.04233],
            [110.96357, 35.04233],
            [110.96357, 35.07839],
            [111.00744, 35.07839],
            [111.00744, 35.12650],
            [110.92100, 35.12650],
            [110.92100, 35.04233],
        ],
    },
}

NEW_AREAS: list[dict] = [
    {
        "type": "Feature",
        "properties": {
            "layer": "area",
            "id": "P9",
            "name": "东南（南山新境生态体育公园/盐湖南岸生态带）",
            "status": "planned 【估】 (patch_plan_areas 12-area full coverage)",
        },
        "geometry": {
            "type": "Polygon",
            "coordinates": [[
                [110.98200, 34.97000],
                [111.08800, 34.97000],
                [111.08800, 35.00000],
                [111.02701, 35.00000],
                [111.02701, 34.98797],
                [110.98200, 34.98797],
                [110.98200, 34.97000],
            ]],
        },
    },
    {
        "type": "Feature",
        "properties": {
            "layer": "area",
            "id": "P10",
            "name": "西翼（解州通道/盐湖西岸）",
            "status": "planned 【估】 (patch_plan_areas 12-area full coverage)",
        },
        "geometry": {
            "type": "Polygon",
            "coordinates": [[
                [110.92100, 34.97000],
                [110.98200, 34.97000],
                [110.98200, 35.00087],
                [110.96905, 35.00087],
                [110.96905, 35.01529],
                [110.96357, 35.01529],
                [110.96357, 35.04233],
                [110.92100, 35.04233],
                [110.92100, 34.97000],
            ]],
        },
    },
]


def main() -> None:
    root = Path(__file__).resolve().parents[2]
    plan_path = root / "data" / "plan" / "plan.geojson"
    plan = json.loads(plan_path.read_text(encoding="utf-8"))

    existing_area_ids = set()
    last_area_idx = -1
    for idx, feat in enumerate(plan["features"]):
        props = feat.get("properties") or {}
        layer = props.get("layer")
        fid = props.get("id")
        if layer == "extent":
            feat["geometry"] = {"type": "Polygon", "coordinates": [EXT_RING]}
        elif layer == "area":
            existing_area_ids.add(fid)
            last_area_idx = idx
            if fid in AREA_UPDATES:
                upd = AREA_UPDATES[fid]
                props["name"] = upd["name"]
                feat["geometry"] = {"type": "Polygon", "coordinates": [upd["ring"]]}

    insert_offset = 1
    for na in NEW_AREAS:
        nid = na["properties"]["id"]
        if nid in existing_area_ids:
            for feat in plan["features"]:
                if (feat.get("properties") or {}).get("layer") == "area" and feat["properties"].get("id") == nid:
                    feat["properties"] = na["properties"]
                    feat["geometry"] = na["geometry"]
                    break
        else:
            plan["features"].insert(last_area_idx + insert_offset, na)
            insert_offset += 1

    areas = [
        (f["properties"]["id"], f["properties"]["name"], f["geometry"]["coordinates"][0])
        for f in plan["features"]
        if (f.get("properties") or {}).get("layer") == "area"
    ]
    assert len(areas) == 12, f"期望 12 个分区，实际 {len(areas)}"

    landmarks = [
        f for f in plan["features"] if (f.get("properties") or {}).get("layer") == "landmark"
    ]
    bad_lm = []
    for lm in landmarks:
        lon, lat = lm["geometry"]["coordinates"][:2]
        in_ext = point_in_ring(lon, lat, EXT_RING)
        hits = [aid for aid, _, ring in areas if point_in_ring(lon, lat, ring)]
        if not in_ext or len(hits) != 1:
            bad_lm.append((lm["properties"].get("id"), lm["properties"].get("name"), in_ext, hits))
    assert not bad_lm, f"地标分区覆盖异常: {bad_lm}"

    overlaps = 0
    nx, ny = 120, 120
    for ix in range(nx):
        lon = 110.92100 + (ix + 0.5) * (111.08800 - 110.92100) / nx
        for iy in range(ny):
            lat = 34.97000 + (iy + 0.5) * (35.12650 - 34.97000) / ny
            hits = [aid for aid, _, ring in areas if strictly_inside_ring(lon, lat, ring)]
            if len(hits) > 1:
                overlaps += 1
    assert overlaps == 0, f"检测到 {overlaps} 个网格点存在分区内部重叠"

    plan_path.write_text(json.dumps(plan, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    area_map = {a: r for a, _, r in areas}
    print(f"patch_plan_areas OK: areas={len(areas)}, landmarks={len(landmarks)}/24 unique, interior_overlaps={overlaps}")
    for aid, nm, _ in areas:
        cnt = sum(
            1
            for lm in landmarks
            if point_in_ring(lm["geometry"]["coordinates"][0], lm["geometry"]["coordinates"][1], area_map[aid])
        )
        print(f"  {aid:3s}: {cnt:2d} landmarks | {nm}")


if __name__ == "__main__":
    main()
