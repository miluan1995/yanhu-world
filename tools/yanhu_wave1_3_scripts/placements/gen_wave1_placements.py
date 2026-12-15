#!/usr/bin/env python3
"""
Select optimal real N0 street-facing footprints in yanhu-world/app/public/data/buildings.json
for Wave-1 AAA Hero GLB placement (W1-01, W1-02, W1-03, W1-04).
- Skips road_hide_idx & footprints too close to Zhonglou landmark
- Matches footprint aspect ratio, width/depth, and height to the 4 Wave-1 hero archetypes
- Computes exact centroid (x, z), ground y, road-facing yaw (rot), and subtle clamped scale (sx, sz)
Writes: app/public/data/wave1_hero_placements.json
"""
import os
import json
import math

DATA_DIR = "/working_dir/c_3404746444e6f863/artifacts/file_generation/ttl=63d/intermediate/yanhu-world/app/public/data"
OUT_JSON = os.path.join(DATA_DIR, "wave1_hero_placements.json")

# Archetype native dimensions (width X, depth Z, height Y) in Three.js (Y-up, front = +Z)
ARCHETYPES = {
    "W1_01": {
        "file": "wave1/W1_01_oldtown_mixed_hero.glb",
        "label": "老城沿街底商混合(6F)",
        "w": 14.4, "d": 10.2, "h": 20.4,
        "target_w": (11.5, 19.5), "target_d": (7.5, 13.5), "target_h": (13.0, 24.0),
        "max_count": 10,
    },
    "W1_02": {
        "file": "wave1/W1_02_gujie_3f_hero.glb",
        "label": "老城盬街青砖仿古(3F)",
        "w": 14.4, "d": 10.2, "h": 12.6,
        "target_w": (10.5, 19.0), "target_d": (7.0, 13.5), "target_h": (5.5, 13.0),
        "max_count": 8,
    },
    "W1_03": {
        "file": "wave1/W1_03_oldres_6f_brick_hero.glb",
        "label": "80-90年代老小区红砖板楼(6F)",
        "w": 21.6, "d": 10.8, "h": 20.0,
        "target_w": (17.5, 29.0), "target_d": (8.0, 14.0), "target_h": (14.0, 23.0),
        "max_count": 8,
    },
    "W1_04": {
        "file": "wave1/W1_04_oldres_5f_pitched_hero.glb",
        "label": "90-00年代平改坡朱红瓦板楼(5F)",
        "w": 21.6, "d": 10.8, "h": 19.2,
        "target_w": (17.5, 29.0), "target_d": (8.0, 14.0), "target_h": (11.5, 20.0),
        "max_count": 8,
    },
}


def footprint_obb(pts):
    """Compute centroid, principal long-axis angle, length (along long axis), width (perp)."""
    n = len(pts)
    cx = sum(p[0] for p in pts) / n
    cz = sum(p[1] for p in pts) / n
    # Find longest edge as primary facade orientation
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
    # Ensure span_u >= span_v (u = building width X, v = building depth Z)
    if span_v > span_u:
        span_u, span_v = span_v, span_u
        best_ang += math.pi * 0.5
    # Rectangularity check: polygon area vs OBB area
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

    road_hide = set(tags.get("road_hide_idx", []))
    segs = []
    for r in roads:
        pts = r.get("p", [])
        for i in range(len(pts) - 1):
            segs.append((pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1]))

    # Collect clean rectangular candidates within 520m of Zhonglou (0, 0) core streets
    candidates = []
    for idx, b in enumerate(bdata["b"]):
        if idx in road_hide:
            continue
        if b.get("f") == "zl13":
            continue
        pts = b.get("p", [])
        if len(pts) < 4:
            continue
        cx, cz, ang, w, d, rect = footprint_obb(pts)
        dist_origin = math.hypot(cx, cz)
        if dist_origin < 38.0 or dist_origin > 520.0:
            continue
        if rect < 0.72:
            continue
        rd_dist, (rx, rz) = nearest_road_point(cx, cz, segs)
        if rd_dist < 6.0 or rd_dist > 55.0:
            continue

        # In Three.js: GLB local +Z is front facade (exported from Blender -Y with export_yup=True).
        # Rotating by rot around Y maps local (0, 0, 1) -> (sin(rot), 0, cos(rot)).
        # Local +X maps to (cos(rot), 0, -sin(rot)).
        # Building long axis is (cos(ang), sin(ang)) in (x, z), so rot = -ang or -ang + pi.
        # Pick the side whose front normal (+Z rotated) points toward the nearest road!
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
            "dist_origin": round(dist_origin, 1),
        })

    # Sort by proximity to Zhonglou / Hongqi Street core + street adjacency
    candidates.sort(key=lambda c: c["dist_origin"] + c["rd_dist"] * 1.5)

    used_idx = set()
    used_centers = []
    placements = []
    counts = {k: 0 for k in ARCHETYPES}

    def too_close(cx, cz, min_sep=18.0):
        return any(math.hypot(cx - ux, cz - uz) < min_sep for ux, uz in used_centers)

    # First pass: match W1-01, W1-02 (closer to main streets), then W1-03 & W1-04 (residential slabs)
    order = ["W1_01", "W1_02", "W1_03", "W1_04"]
    for key in order:
        spec = ARCHETYPES[key]
        w_lo, w_hi = spec["target_w"]
        d_lo, d_hi = spec["target_d"]
        h_lo, h_hi = spec["target_h"]
        for c in candidates:
            if counts[key] >= spec["max_count"]:
                break
            if c["idx"] in used_idx:
                continue
            if not (w_lo <= c["w"] <= w_hi and d_lo <= c["d"] <= d_hi and h_lo <= c["h"] <= h_hi):
                continue
            # Prefer W1-01/02 right along main streets (rd_dist <= 28m)
            if key in ("W1_01", "W1_02") and c["rd_dist"] > 28.0:
                continue
            if too_close(c["x"], c["z"], 20.0):
                continue
            sx = max(0.84, min(1.18, c["w"] / spec["w"]))
            sz = max(0.84, min(1.18, c["d"] / spec["d"]))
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
                "sx": round(sx, 3),
                "sy": 1.0,
                "sz": round(sz, 3),
                "rd_dist": c["rd_dist"],
                "dist_origin": c["dist_origin"],
            })
            used_idx.add(c["idx"])
            used_centers.append((c["x"], c["z"]))
            counts[key] += 1

    out = {
        "version": "wave1-aaa-hero-v1",
        "total": len(placements),
        "counts": counts,
        "hide_idx": sorted(used_idx),
        "placements": placements,
    }
    with open(OUT_JSON, "w", encoding="utf-8") as f:
        json.dump(out, f, ensure_ascii=False, indent=2)
    print(f"Wrote {OUT_JSON}: total={len(placements)}, counts={counts}")
    for p in placements[:8]:
        print(" ", p["arch"], p["bldg_id"], f"pos=({p['x']},{p['z']})", f"rd={p['rd_dist']}m", f"scale=({p['sx']},{p['sz']})")


if __name__ == "__main__":
    main()
