#!/usr/bin/env python3
"""
Select optimal real N0 street-facing footprints in yanhu-world/app/public/data/buildings.json
for Wave-2 AAA Hero GLB placement (W2-01, W2-02, W2-03, W2-04).
- Skips road_hide_idx, Wave-1 hide_idx, and Zhonglou core
- Matches real footprint width, depth, and height to the 4 Wave-2 hero archetypes
- Computes exact centroid (x, z), ground y, road-facing yaw (rot), and clamped scale (sx, sy, sz)
Writes: app/public/data/wave2_hero_placements.json
"""
import os
import json
import math

DATA_DIR = "/working_dir/c_3404746444e6f863/artifacts/file_generation/ttl=63d/intermediate/yanhu-world/app/public/data"
W1_JSON = os.path.join(DATA_DIR, "wave1_hero_placements.json")
OUT_JSON = os.path.join(DATA_DIR, "wave2_hero_placements.json")

# Wave-2 native dimensions (width X, depth Z, height Y) in Three.js (Y-up, front = +Z)
ARCHETYPES = {
    "W2_01": {
        "file": "wave2/W2_01_village_3f_hero.glb",
        "label": "城中村自建小楼(3F)",
        "w": 12.50, "d": 11.95, "h": 13.25,
        "target_w": (9.5, 16.5), "target_d": (8.5, 15.5), "target_h": (7.5, 15.0),
        "max_dist": 950.0,
        "max_count": 6,
    },
    "W2_02": {
        "file": "wave2/W2_02_newres_12f_tower_hero.glb",
        "label": "新建小区现代高层(12F)",
        "w": 23.30, "d": 15.95, "h": 39.96,
        "target_w": (17.5, 32.0), "target_d": (11.5, 22.0), "target_h": (26.0, 58.0),
        "max_dist": 1250.0,
        "max_count": 6,
    },
    "W2_03": {
        "file": "wave2/W2_03_civic_school_hospital_hero.glb",
        "label": "学校/医院公共主楼(5F)",
        "w": 27.16, "d": 16.02, "h": 21.27,
        "target_w": (21.0, 36.0), "target_d": (11.5, 22.0), "target_h": (14.0, 26.0),
        "max_dist": 1200.0,
        "max_count": 6,
    },
    "W2_04": {
        "file": "wave2/W2_04_saltlake_cultural_pavilion_hero.glb",
        "label": "盐湖文旅双层展馆(2F)",
        "w": 19.88, "d": 15.82, "h": 16.14,
        "target_w": (15.0, 26.0), "target_d": (11.5, 21.0), "target_h": (7.0, 17.5),
        "max_dist": 900.0,
        "max_count": 6,
    },
}


def footprint_obb(pts):
    n = len(pts)
    cx = sum(p[0] for p in pts) / n
    cz = sum(p[1] for p in pts) / n
    best_len = 0.0
    best_ang = 0.0
    for i in range(n):
        x0, z0 = pts[i]
        x1, z1 = pts[(i + 1) % n]
        dx, dz = x1 - x0, z1 - z0
        L = math.hypot(dx, dz)
        if L > best_len:
            best_len = L
            best_ang = math.atan2(dz, dx)
    ca, sa = math.cos(-best_ang), math.sin(-best_ang)
    us, vs = [], []
    for x, z in pts:
        rx, rz = x - cx, z - cz
        us.append(rx * ca - rz * sa)
        vs.append(rx * sa + rz * ca)
    span_u = max(us) - min(us)
    span_v = max(vs) - min(vs)
    if span_v > span_u:
        span_u, span_v = span_v, span_u
        best_ang += math.pi * 0.5
    area = 0.0
    for i in range(n):
        x0, z0 = pts[i]
        x1, z1 = pts[(i + 1) % n]
        area += x0 * z1 - x1 * z0
    area = abs(area) * 0.5
    rect_ratio = area / max(span_u * span_v, 1e-4)
    return cx, cz, best_ang, span_u, span_v, rect_ratio


def nearest_road_point(cx, cz, segs):
    best_d = 1e9
    best_pt = (cx, cz + 10.0)
    for ax, az, bx, bz in segs:
        ex, ez = bx - ax, bz - az
        t = max(0.0, min(1.0, ((cx - ax) * ex + (cz - az) * ez) / (ex * ex + ez * ez + 1e-9)))
        px, pz = ax + ex * t, az + ez * t
        d = math.hypot(cx - px, cz - pz)
        if d < best_d:
            best_d = d
            best_pt = (px, pz)
    return best_d, best_pt


def main():
    bdata = json.load(open(os.path.join(DATA_DIR, "buildings.json"), "r", encoding="utf-8"))
    tags = json.load(open(os.path.join(DATA_DIR, "n0_bldg_tags.json"), "r", encoding="utf-8"))
    roads = json.load(open(os.path.join(DATA_DIR, "roads.json"), "r", encoding="utf-8"))
    w1_data = json.load(open(W1_JSON, "r", encoding="utf-8")) if os.path.exists(W1_JSON) else {}

    road_hide = set(tags.get("road_hide_idx", []))
    w1_hide = set(w1_data.get("hide_idx", []))
    w1_centers = [(p["x"], p["z"]) for p in w1_data.get("placements", [])]

    segs = []
    for r in roads:
        pts = r.get("p", [])
        for i in range(len(pts) - 1):
            segs.append((pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1]))

    candidates = []
    for idx, b in enumerate(bdata["b"]):
        if idx in road_hide or idx in w1_hide:
            continue
        if b.get("f") == "zl13":
            continue
        pts = b.get("p", [])
        if len(pts) < 4:
            continue
        cx, cz, ang, w, d, rect = footprint_obb(pts)
        dist_origin = math.hypot(cx, cz)
        if dist_origin < 55.0 or dist_origin > 1250.0:
            continue
        if rect < 0.72:
            continue
        rd_dist, (rx, rz) = nearest_road_point(cx, cz, segs)
        if rd_dist < 8.0 or rd_dist > 45.0:
            continue

        rot1 = -ang
        rot2 = -ang + math.pi
        to_rx, to_rz = rx - cx, rz - cz
        dot1 = math.sin(rot1) * to_rx + math.cos(rot1) * to_rz
        dot2 = math.sin(rot2) * to_rx + math.cos(rot2) * to_rz
        rot = rot1 if dot1 >= dot2 else rot2

        candidates.append({
            "idx": idx,
            "id": b.get("id", f"N{idx:05d}"),
            "x": round(cx, 3),
            "y": round(b.get("y", 0.0), 3),
            "z": round(cz, 3),
            "h": round(b.get("h", 12.0), 2),
            "w": round(w, 2),
            "d": round(d, 2),
            "rot": round(rot, 4),
            "rd_dist": round(rd_dist, 1),
            "rx": round(rx, 2),
            "rz": round(rz, 2),
            "dist_origin": round(dist_origin, 1),
        })

    # Prefer closer to city core & street-facing
    candidates.sort(key=lambda c: c["dist_origin"] + c["rd_dist"] * 2.5)

    used_idx = set()
    used_centers = list(w1_centers)
    placements = []
    counts = {k: 0 for k in ARCHETYPES}

    def too_close(cx, cz, min_sep=28.0):
        return any(math.hypot(cx - ux, cz - uz) < min_sep for ux, uz in used_centers)

    for key in ["W2_02", "W2_03", "W2_04", "W2_01"]:
        spec = ARCHETYPES[key]
        w_lo, w_hi = spec["target_w"]
        d_lo, d_hi = spec["target_d"]
        h_lo, h_hi = spec["target_h"]
        for c in candidates:
            if counts[key] >= spec["max_count"]:
                break
            if c["idx"] in used_idx:
                continue
            if c["dist_origin"] > spec["max_dist"]:
                continue
            if not (w_lo <= c["w"] <= w_hi and d_lo <= c["d"] <= d_hi and h_lo <= c["h"] <= h_hi):
                continue
            if too_close(c["x"], c["z"], 32.0):
                continue
            sx = round(max(0.84, min(1.16, c["w"] / spec["w"])), 3)
            sz = round(max(0.84, min(1.16, c["d"] / spec["d"])), 3)
            placements.append({
                "arch": key,
                "file": spec["file"],
                "label": spec["label"],
                "bldg_idx": c["idx"],
                "bldg_id": c["id"],
                "x": c["x"],
                "y": c["y"],
                "z": c["z"],
                "rot": c["rot"],
                "sx": sx,
                "sy": 1.0,
                "sz": sz,
                "orig_w": c["w"],
                "orig_d": c["d"],
                "orig_h": c["h"],
                "rd_dist": c["rd_dist"],
                "road_pt": [c["rx"], c["rz"]],
            })
            used_idx.add(c["idx"])
            used_centers.append((c["x"], c["z"]))
            counts[key] += 1

    out = {
        "version": "wave2_hero_v1",
        "counts": counts,
        "hide_idx": sorted(used_idx),
        "placements": placements,
    }
    with open(OUT_JSON, "w", encoding="utf-8") as f:
        json.dump(out, f, ensure_ascii=False, indent=2)
    print(f"[Wave-2 Placements] Wrote {len(placements)} placements to {OUT_JSON}")
    print("Counts:", counts)
    for key in ["W2_01", "W2_02", "W2_03", "W2_04"]:
        first = next((p for p in placements if p["arch"] == key), None)
        if first:
            print(f"  {key} sample: {first['bldg_id']} at ({first['x']}, {first['z']}), rot={first['rot']}, rd_dist={first['rd_dist']}m, road_pt={first['road_pt']}")


if __name__ == "__main__":
    main()
