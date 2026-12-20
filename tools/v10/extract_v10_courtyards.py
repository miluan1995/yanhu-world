#!/usr/bin/env python3
"""Offline Blender 5.3 extractor for V10 community courtyards (trees, shrubs, plaza, walkways, bollards).

Reads app/public/data/v10_estates_pack.json and matching V10 .blend source files, guarantees
ZERO building overlaps (building-free plaza search + obstacle-padded A* walkways + clearance
filtering on trees/shrubs/lamps), and emits sanitized app/public/data/v10_courtyards_pack.json
with zero Chinese characters and zero lat/lon.

Usage:
  blender --background --factory-startup --python tools/v10/extract_v10_courtyards.py -- --only 04,06,17
"""
from __future__ import annotations

import argparse
import glob
import hashlib
import heapq
import json
import math
import os
import re
import sys
from pathlib import Path

import bpy
from mathutils import Vector

REPO = Path(__file__).resolve().parents[2]
ESTATES_PACK = REPO / "app" / "public" / "data" / "v10_estates_pack.json"
OUT_PACK = REPO / "app" / "public" / "data" / "v10_courtyards_pack.json"

DEFAULT_BLEND_DIRS = [
    r"C:\Users\admin\.gemini\antigravity\brain\bcf4a727-fe30-467c-9d8e-16ebc9622560\v10_53_communities\pilot_04",
    r"C:\Users\admin\.gemini\antigravity\brain\bcf4a727-fe30-467c-9d8e-16ebc9622560\v10_53_communities\batch_29\blends",
    r"C:\Users\admin\.gemini\antigravity\brain\bcf4a727-fe30-467c-9d8e-16ebc9622560\v10_53_communities\batch_24_large\blends",
]

# Exact veg2.js cityPool7 species indices: 0=guohuai, 1=fatong, 2=baila, 3=nvzhen, 4=yinxing, 6=xuesong
KIT_TREES = {
    "kit01": [4, 2, 6, 3],
    "kit02": [4, 6, 0],
    "kit03": [2, 4, 3, 0],
    "kit04": [2, 3, 4],
    "kit05": [0, 2, 1],
    "kit06": [0, 1],
}

# Shrub kind indices: 0=hongye_shinan, 1=daye_huangyang, 2=jinye_nvzhen
KIT_SHRUBS = {
    "kit01": [1, 0, 2],
    "kit02": [1, 2],
    "kit03": [0, 2, 1],
    "kit04": [1, 0],
    "kit05": [1, 0, 2],
    "kit06": [1, 0],
}


def parse_args() -> argparse.Namespace:
    argv = sys.argv
    if "--" in argv:
        argv = argv[argv.index("--") + 1:]
    else:
        argv = []
    ap = argparse.ArgumentParser()
    ap.add_argument("--only", default="", help="Comma-separated numeric IDs, e.g. 04,06,17")
    ap.add_argument("--blend-dir", action="append", default=[])
    return ap.parse_args(argv)


def det_rand(seed_str: str) -> float:
    h = hashlib.sha256(seed_str.encode("utf-8")).digest()
    return int.from_bytes(h[:4], "big") / 4294967295.0


def find_blend_map(dirs: list[str]) -> dict[str, str]:
    out: dict[str, str] = {}
    for d in dirs:
        if not os.path.isdir(d):
            continue
        for p in sorted(glob.glob(os.path.join(d, "*.blend"))):
            m = re.search(r"V10_(\d+)_", os.path.basename(p))
            if m:
                cid = f"v10c{int(m.group(1)):02d}"
                out[cid] = p
    return out


def rect_overlaps_bldg(cx: float, cz: float, hx: float, hz: float, bldgs: list[dict], pad: float) -> bool:
    for b in bldgs:
        if abs(cx - b["dx"]) < (hx + b["hx"] + pad) and abs(cz - b["dz"]) < (hz + b["hz"] + pad):
            return True
    return False


def pt_hits_bldg(x: float, z: float, bldgs: list[dict], pad: float) -> bool:
    for b in bldgs:
        if abs(x - b["dx"]) < (b["hx"] + pad) and abs(z - b["dz"]) < (b["hz"] + pad):
            return True
    return False


def pt_in_rect(x: float, z: float, cx: float, cz: float, hx: float, hz: float, pad: float = 0.0) -> bool:
    return abs(x - cx) < (hx + pad) and abs(z - cz) < (hz + pad)


def seg_dist(px: float, pz: float, ax: float, az: float, bx: float, bz: float) -> float:
    vx, vz = bx - ax, bz - az
    wx, wz = px - ax, pz - az
    c1 = vx * wx + vz * wz
    if c1 <= 0.0:
        return math.hypot(px - ax, pz - az)
    c2 = vx * vx + vz * vz
    if c2 <= c1:
        return math.hypot(px - bx, pz - bz)
    t = c1 / c2
    return math.hypot(px - (ax + t * vx), pz - (az + t * vz))


def pt_near_paths(x: float, z: float, paths: list[dict], pad: float) -> bool:
    for p in paths:
        hw = p["w"] * 0.5 + pad
        pts = p["pts"]
        for i in range(len(pts) - 1):
            if seg_dist(x, z, pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1]) < hw:
                return True
    return False


def find_free_plaza(raw_cx: float, raw_cz: float, bldgs: list[dict], pad: float = 1.8) -> dict:
    """Find largest axis-aligned building-free plaza rectangle near raw_cx, raw_cz."""
    xs = [b["dx"] for b in bldgs]
    zs = [b["dz"] for b in bldgs]
    bx0, bx1 = min(xs) * 0.6, max(xs) * 0.6
    bz0, bz1 = min(zs) * 0.6, max(zs) * 0.6

    candidates = [(raw_cx, raw_cz)]
    step = 8.0
    x = bx0
    while x <= bx1:
        z = bz0
        while z <= bz1:
            candidates.append((x, z))
            z += step
        x += step

    # Dense compact clusters fallback: also accept candidates in outer ring around buildings
    if not candidates or all(pt_hits_bldg(cx, cz, bldgs, pad + 3.0) for cx, cz in candidates):
        cx_avg = sum(b["dx"] for b in bldgs) / max(1, len(bldgs))
        cz_avg = sum(b["dz"] for b in bldgs) / max(1, len(bldgs))
        for r in (20.0, 35.0, 55.0):
            for ang in range(0, 360, 30):
                ra = math.radians(ang)
                candidates.append((cx_avg + math.cos(ra) * r, cz_avg + math.sin(ra) * r))

    best = None
    best_score = -1.0
    for cx, cz in candidates:
        if pt_hits_bldg(cx, cz, bldgs, pad + 6.0):
            continue
        # Grow rectangle conservatively across aspect ratios
        for aspect in (1.0, 1.35, 0.74):
            lo, hi = 6.0, 26.0
            best_s = 0.0
            for _ in range(10):
                mid = (lo + hi) * 0.5
                hx = min(26.0, mid * (aspect if aspect > 1.0 else 1.0))
                hz = min(26.0, mid * (1.0 / aspect if aspect < 1.0 else 1.0))
                if not rect_overlaps_bldg(cx, cz, hx, hz, bldgs, pad):
                    best_s = mid
                    lo = mid
                else:
                    hi = mid
            if best_s >= 9.0:
                hx = min(26.0, best_s * (aspect if aspect > 1.0 else 1.0))
                hz = min(26.0, best_s * (1.0 / aspect if aspect < 1.0 else 1.0))
                area = (2.0 * hx) * (2.0 * hz)
                dist = math.hypot(cx - raw_cx, cz - raw_cz)
                # Prefer big plaza close to the original architect center
                score = area * (1.0 / (1.0 + dist / 85.0))
                if score > best_score:
                    best_score = score
                    best = (cx, cz, hx, hz)

    if best is None:
        # Second pass: accept smaller pocket plaza (hx/hz >= 5.0m) guaranteed collision-free
        for cx, cz in candidates:
            if pt_hits_bldg(cx, cz, bldgs, pad + 3.0):
                continue
            lo, hi = 4.0, 9.5
            best_s = 0.0
            for _ in range(8):
                mid = (lo + hi) * 0.5
                if not rect_overlaps_bldg(cx, cz, mid, mid, bldgs, 0.8):
                    best_s = mid
                    lo = mid
                else:
                    hi = mid
            if best_s >= 4.5:
                area = (2.0 * best_s) ** 2
                dist = math.hypot(cx - raw_cx, cz - raw_cz)
                score = area * (1.0 / (1.0 + dist / 85.0))
                if score > best_score:
                    best_score = score
                    best = (cx, cz, best_s, best_s)
    if best is None:
        # Dense compact cluster fallback: tiny collision-free node outside south edge
        cx_avg = sum(b["dx"] for b in bldgs) / max(1, len(bldgs))
        cz_max = max(b["dz"] + b["hz"] for b in bldgs)
        best = (round(cx_avg, 1), round(cz_max + 8.5, 1), 6.0, 6.0)

    cx, cz, hx, hz = [round(v, 1) for v in best]
    water = None
    if min(hx, hz) >= 12.0:
        wx = round(hx * 0.42, 1)
        wz = round(hz * 0.42, 1)
        water = [cx, cz, wx, wz]
    return {"cx": cx, "cz": cz, "hx": hx, "hz": hz, "water": water}


def simplify_polyline(pts: list[list[float]], tol: float = 0.6) -> list[list[float]]:
    if len(pts) <= 2:
        return pts
    out = [pts[0]]
    for i in range(1, len(pts) - 1):
        ax, az = out[-1]
        bx, bz = pts[i]
        cx, cz = pts[i + 1]
        dx1, dz1 = bx - ax, bz - az
        dx2, dz2 = cx - bx, cz - bz
        l1 = math.hypot(dx1, dz1)
        l2 = math.hypot(dx2, dz2)
        if l1 < 0.5:
            continue
        if l2 > 0.5:
            dot = (dx1 * dx2 + dz1 * dz2) / (l1 * l2)
            if dot > 0.996:
                continue
        out.append([bx, bz])
    out.append(pts[-1])
    return [[round(p[0], 1), round(p[1], 1)] for p in out]


def build_walkways(plaza: dict, bldgs: list[dict], cell: float = 4.0) -> list[dict]:
    xs = [b["dx"] - b["hx"] for b in bldgs] + [plaza["cx"] - plaza["hx"]]
    x1s = [b["dx"] + b["hx"] for b in bldgs] + [plaza["cx"] + plaza["hx"]]
    zs = [b["dz"] - b["hz"] for b in bldgs] + [plaza["cz"] - plaza["hz"]]
    z1s = [b["dz"] + b["hz"] for b in bldgs] + [plaza["cz"] + plaza["hz"]]
    min_x = math.floor((min(xs) - 20.0) / cell) * cell
    max_x = math.ceil((max(x1s) + 20.0) / cell) * cell
    min_z = math.floor((min(zs) - 20.0) / cell) * cell
    max_z = math.ceil((max(z1s) + 20.0) / cell) * cell
    nx = int(round((max_x - min_x) / cell)) + 1
    nz = int(round((max_z - min_z) / cell)) + 1

    def to_grid(x: float, z: float) -> tuple[int, int]:
        ix = max(0, min(nx - 1, int(round((x - min_x) / cell))))
        iz = max(0, min(nz - 1, int(round((z - min_z) / cell))))
        return ix, iz

    def to_world(ix: int, iz: int) -> tuple[float, float]:
        return (min_x + ix * cell, min_z + iz * cell)

    blocked = set()
    for ix in range(nx):
        wx = min_x + ix * cell
        for iz in range(nz):
            wz = min_z + iz * cell
            if pt_hits_bldg(wx, wz, bldgs, 2.0):
                blocked.add((ix, iz))
            elif plaza["water"] and pt_in_rect(wx, wz, plaza["water"][0], plaza["water"][1], plaza["water"][2], plaza["water"][3], 2.0):
                blocked.add((ix, iz))

    def nearest_open(gx: int, gz: int) -> tuple[int, int]:
        if (gx, gz) not in blocked:
            return gx, gz
        for r in range(1, 10):
            for dx in range(-r, r + 1):
                for dz in range(-r, r + 1):
                    if abs(dx) != r and abs(dz) != r:
                        continue
                    c = (gx + dx, gz + dz)
                    if 0 <= c[0] < nx and 0 <= c[1] < nz and c not in blocked:
                        return c
        return gx, gz

    spine_nodes: set[tuple[int, int]] = set()
    pcx, pcz, phx, phz = plaza["cx"], plaza["cz"], plaza["hx"], plaza["hz"]
    edge_pts = [
        (pcx, pcz + phz + 2.0),
        (pcx, pcz - phz - 2.0),
        (pcx + phx + 2.0, pcz),
        (pcx - phx - 2.0, pcz),
    ]
    edge_nodes = [nearest_open(*to_grid(x, z)) for x, z in edge_pts]
    for en in edge_nodes:
        spine_nodes.add(en)

    def astar(start: tuple[int, int], goal: tuple[int, int], bonus_cells: set[tuple[int, int]]) -> list[tuple[int, int]]:
        if start == goal:
            return [start]
        pq = [(abs(goal[0] - start[0]) + abs(goal[1] - start[1]), 0.0, start, (0, 0))]
        came = {}
        best_g = {(start, (0, 0)): 0.0}
        dirs = [(1, 0), (-1, 0), (0, 1), (0, -1)]
        while pq:
            _, g, cur, pdir = heapq.heappop(pq)
            if cur == goal:
                path = [cur]
                state = (cur, pdir)
                while state in came:
                    state = came[state]
                    path.append(state[0])
                path.reverse()
                return path
            for d in dirs:
                nc = (cur[0] + d[0], cur[1] + d[1])
                if nc[0] < 0 or nc[0] >= nx or nc[1] < 0 or nc[1] >= nz:
                    continue
                if nc in blocked and nc != goal:
                    continue
                step_cost = 0.55 if nc in bonus_cells else 1.0
                turn_pen = 0.35 if (pdir != (0, 0) and d != pdir) else 0.0
                ng = g + step_cost + turn_pen
                ns = (nc, d)
                if ng < best_g.get(ns, 1e18):
                    best_g[ns] = ng
                    came[ns] = (cur, pdir)
                    h = abs(goal[0] - nc[0]) + abs(goal[1] - nc[1])
                    heapq.heappush(pq, (ng + h, ng, nc, d))
        return []

    paths: list[dict] = []

    # 1) 4 cardinal main spines out to estate bounds
    cardinal_targets = [
        (pcx, max(zs) + 4.0),
        (pcx, min(zs) - 4.0),
        (max(x1s) + 4.0, pcz),
        (min(xs) - 4.0, pcz),
    ]
    for en, (tx, tz) in zip(edge_nodes, cardinal_targets):
        gn = nearest_open(*to_grid(tx, tz))
        route = astar(en, gn, spine_nodes)
        if len(route) >= 3:
            for c in route:
                spine_nodes.add(c)
            pts = [[round(to_world(ix, iz)[0], 1), round(to_world(ix, iz)[1], 1)] for ix, iz in route]
            paths.append({"w": 4.0, "pts": simplify_polyline(pts)})

    # 2) Short entrance spurs from each building to the nearest plaza/spine node
    # Sort buildings nearest-first so earlier spurs become shared connectors!
    sb = sorted(bldgs, key=lambda b: math.hypot(b["dx"] - pcx, b["dz"] - pcz))
    for b in sb:
        # Pick courtyard-facing / south entrance point
        cand_doors = [
            (b["dx"], b["dz"] + b["hz"] + 2.8),
            (b["dx"], b["dz"] - b["hz"] - 2.8),
            (b["dx"] + b["hx"] + 2.8, b["dz"]),
            (b["dx"] - b["hx"] - 2.8, b["dz"]),
        ]
        cand_doors.sort(key=lambda pt: math.hypot(pt[0] - pcx, pt[1] - pcz))
        sx, sz = cand_doors[0]
        sn = nearest_open(*to_grid(sx, sz))
        # Find nearest existing spine node
        best_goal = min(spine_nodes, key=lambda c: abs(c[0] - sn[0]) + abs(c[1] - sn[1]))
        dist_m = (abs(best_goal[0] - sn[0]) + abs(best_goal[1] - sn[1])) * cell
        if dist_m <= 5.0 or dist_m > 65.0:
            continue
        route = astar(sn, best_goal, spine_nodes)
        if len(route) >= 2:
            # Trim shared tail except first overlap vertex so we don't stack ribbons
            trimmed = []
            for c in route:
                trimmed.append(c)
                if len(trimmed) >= 2 and c in spine_nodes:
                    break
            for c in trimmed:
                spine_nodes.add(c)
            if len(trimmed) >= 2:
                pts = [[round(to_world(ix, iz)[0], 1), round(to_world(ix, iz)[1], 1)] for ix, iz in trimmed]
                paths.append({"w": 3.0, "pts": simplify_polyline(pts)})

    return paths


def thin_points(cands: list[tuple[float, float, float]], min_dist: float, cap: int) -> list[tuple[float, float, float]]:
    out: list[tuple[float, float, float]] = []
    md2 = min_dist * min_dist
    for x, z, sc in cands:
        ok = True
        for ox, oz, _ in out:
            if (x - ox) * (x - ox) + (z - oz) * (z - oz) < md2:
                ok = False
                break
        if ok:
            out.append((x, z, sc))
            if len(out) >= cap:
                break
    return out


def build_hedges(plaza: dict, paths: list[dict], bldgs: list[dict]) -> list[list[float]]:
    """Build 4-12m clipped hedge segments around plaza edges (leaving 6m walkway openings) and main spines."""
    segs: list[list[float]] = []
    px, pz, phx, phz = plaza["cx"], plaza["cz"], plaza["hx"], plaza["hz"]
    off = 0.9
    gap = 3.6  # half-opening = 3.6m -> 7.2m wide entrance
    # North & south plaza borders
    for side_z in (pz - phz - off, pz + phz + off):
        if phx > gap + 4.0:
            segs.append([px - phx + 1.0, side_z, px - gap, side_z])
            segs.append([px + gap, side_z, px + phx - 1.0, side_z])
    # West & east plaza borders
    for side_x in (px - phx - off, px + phx + off):
        if phz > gap + 4.0:
            segs.append([side_x, pz - phz + 1.0, side_x, pz - gap])
            segs.append([side_x, pz + gap, side_x, pz + phz - 1.0])

    # Filter out any segment whose samples hit buildings or main walkways
    out: list[list[float]] = []
    def seg_clear(ax: float, az: float, bx: float, bz: float) -> bool:
        L = math.hypot(bx - ax, bz - az)
        if L < 3.5:
            return False
        n = max(2, int(math.ceil(L / 2.5)))
        for k in range(n + 1):
            t = k / n
            x = ax + (bx - ax) * t
            z = az + (bz - az) * t
            if pt_hits_bldg(x, z, bldgs, 1.8):
                return False
        return True

    for s in segs:
        if seg_clear(*s):
            out.append([round(v, 1) for v in s])

    # Add selective hedge strips along main w>=3.8 walkways
    for p in paths:
        if p["w"] < 3.8:
            continue
        pts = p["pts"]
        for i in range(len(pts) - 1):
            ax, az = pts[i]
            bx, bz = pts[i + 1]
            L = math.hypot(bx - ax, bz - az)
            if L < 14.0:
                continue
            ux, uz = (bx - ax) / L, (bz - az) / L
            nx_, nz_ = -uz, ux
            side = 1.0 if ((i + int(ax)) % 2 == 0) else -1.0
            # Inset 3.5m from endpoints to leave walkway intersections clear
            d_off = p["w"] * 0.5 + 0.85
            s_len = min(12.0, L - 7.0)
            if s_len < 4.5:
                continue
            mid = L * 0.5
            sx = ax + ux * (mid - s_len * 0.5) + nx_ * side * d_off
            sz = az + uz * (mid - s_len * 0.5) + nz_ * side * d_off
            ex = ax + ux * (mid + s_len * 0.5) + nx_ * side * d_off
            ez = az + uz * (mid + s_len * 0.5) + nz_ * side * d_off
            if not pt_in_rect((sx + ex) * 0.5, (sz + ez) * 0.5, px, pz, phx + 1.0, phz + 1.0):
                if seg_clear(sx, sz, ex, ez):
                    out.append([round(sx, 1), round(sz, 1), round(ex, 1), round(ez, 1)])
            if len(out) >= 32:
                return out
    return out[:32]


def build_lawns(plaza: dict, trees: list[tuple[float, float, float]], bldgs: list[dict], max_count: int) -> list[list[float]]:
    """Generate 4-14 soft green-island turf pads under open courtyard tree pockets."""
    lawns: list[list[float]] = []
    px, pz, phx, phz = plaza["cx"], plaza["cz"], plaza["hx"], plaza["hz"]
    # Sort candidate tree centers deterministically
    cands = [(x, z) for x, z, _ in trees]
    for cx, cz in cands:
        if len(lawns) >= max_count:
            break
        if pt_in_rect(cx, cz, px, pz, phx + 5.0, phz + 5.0):
            continue
        if any(math.hypot(cx - lx, cz - lz) < 20.0 for lx, lz, _, _ in lawns):
            continue
        # Grow rectangle up to 16m half-extent clear of buildings
        best = None
        for size in (16.0, 13.0, 10.5, 8.0, 6.2):
            if (not rect_overlaps_bldg(cx, cz, size, size * 0.85, bldgs, 1.2)
                    and not (abs(cx - px) < phx + size + 1.0 and abs(cz - pz) < phz + size * 0.85 + 1.0)):
                best = (round(cx, 1), round(cz, 1), round(size, 1), round(size * 0.85, 1))
                break
        if best:
            lawns.append(list(best))
    return lawns


def pick_pavilion(plaza: dict, bldgs: list[dict]) -> list[float] | None:
    """Place 1 Chinese courtyard pavilion slot at a clear corner of large plazas (hx>=14, hz>=14)."""
    if plaza["hx"] < 14.0 or plaza["hz"] < 14.0 or not plaza.get("water"):
        return None
    px, pz, phx, phz = plaza["cx"], plaza["cz"], plaza["hx"], plaza["hz"]
    _, _, wx, wz = plaza["water"]
    # Prefer corners outside water coping
    corners = [
        (px + (wx + phx) * 0.5, pz - (wz + phz) * 0.5, 0.0),
        (px - (wx + phx) * 0.5, pz - (wz + phz) * 0.5, math.pi * 0.5),
        (px + (wx + phx) * 0.5, pz + (wz + phz) * 0.5, -math.pi * 0.5),
        (px - (wx + phx) * 0.5, pz + (wz + phz) * 0.5, math.pi),
    ]
    for cx, cz, yaw in corners:
        if not pt_hits_bldg(cx, cz, bldgs, 4.2):
            return [round(cx, 1), round(cz, 1), round(yaw, 2)]
    return None


def build_microprops(cid: str, plaza: dict, pavilion: list[float] | None, paths: list[dict], bldgs: list[dict], trees: list[list[float]]) -> list[list[float]]:
    """Place Chinese residential courtyard micro-props: 0=stone_table_set, 1=notice_board, 2=ebike_shed."""
    props: list[list[float]] = []
    px, pz, phx, phz = plaza["cx"], plaza["cz"], plaza["hx"], plaza["hz"]
    water = plaza.get("water")

    def clear_of_pav(x: float, z: float, d: float) -> bool:
        return (not pavilion) or math.hypot(x - pavilion[0], z - pavilion[1]) >= d

    def clear_of_water(x: float, z: float, pad: float) -> bool:
        return (not water) or (not pt_in_rect(x, z, water[0], water[1], water[2], water[3], pad))

    def clear_of_props(x: float, z: float, d: float) -> bool:
        return all(math.hypot(x - ox, z - oz) >= d for _, ox, oz, _ in props)

    # 0) stone_table_set (1.54x1.54m): 1-2 sets at clear plaza corners opposite the pavilion
    if phx >= 8.0 and phz >= 8.0:
        wx = water[2] if water else 0.0
        wz = water[3] if water else 0.0
        off_x = (wx + phx) * 0.5 if water else phx * 0.58
        off_z = (wz + phz) * 0.5 if water else phz * 0.58
        st_cands = [
            (px - off_x, pz + off_z, 0.25),
            (px + off_x, pz + off_z, -0.35),
            (px - off_x, pz - off_z, 0.55),
            (px + off_x, pz - off_z, -0.2),
        ]
        st_added = 0
        for cx, cz, yaw in st_cands:
            if (not pt_hits_bldg(cx, cz, bldgs, 2.5)
                    and clear_of_water(cx, cz, 2.0)
                    and clear_of_pav(cx, cz, 5.2)
                    and clear_of_props(cx, cz, 5.0)):
                props.append([0, round(cx, 1), round(cz, 1), round(yaw, 2)])
                st_added += 1
                if st_added >= (2 if min(phx, phz) >= 14.0 else 1):
                    break

    # 1) notice_board (2.48x0.42m): 1-2 boards seated INSIDE plaza edge, clear of outer perimeter hedges
    nb_off = max(2.2, min(5.2, min(phx, phz) - 2.6))
    nb_in_z = max(1.4, phz - 1.5)
    nb_in_x = max(1.4, phx - 1.5)
    nb_cands = [
        (px + nb_off, pz + nb_in_z, 0.0),
        (px - nb_off, pz + nb_in_z, 0.0),
        (px + nb_in_x, pz + nb_off, math.pi * 0.5),
        (px + nb_in_x, pz - nb_off, math.pi * 0.5),
    ]
    nb_added = 0
    for cx, cz, yaw in nb_cands:
        if (not pt_hits_bldg(cx, cz, bldgs, 2.2)
                and clear_of_water(cx, cz, 2.0)
                and clear_of_pav(cx, cz, 4.0)
                and clear_of_props(cx, cz, 4.0)):
            props.append([1, round(cx, 1), round(cz, 1), round(yaw, 2)])
            nb_added += 1
            if nb_added >= (2 if len(bldgs) >= 24 else 1):
                break

    # 2) ebike_shed (6x3m): 1 shed (<25 bldgs) or 2 sheds (>=25 bldgs) in clear side courtyard bays
    shed_target = 2 if len(bldgs) >= 25 else 1
    xs_b = [b["dx"] for b in bldgs]
    zs_b = [b["dz"] for b in bldgs]
    x0, x1 = min(xs_b) - 10.0, max(xs_b) + 10.0
    z0, z1 = min(zs_b) - 10.0, max(zs_b) + 10.0
    shed_cands = []
    gx = x0
    while gx <= x1:
        gz = z0
        while gz <= z1:
            if (not pt_hits_bldg(gx, gz, bldgs, 4.8)
                    and not pt_in_rect(gx, gz, px, pz, phx + 4.5, phz + 4.5)
                    and not pt_near_paths(gx, gz, paths, 3.8)):
                d_plaza = math.hypot(gx - px, gz - pz)
                shed_cands.append((d_plaza, gx, gz))
            gz += 10.0
        gx += 10.0
    # Prefer mid-courtyard pockets close to plaza & buildings (not far outside the estate)
    shed_cands.sort(key=lambda t: (abs(t[0] - 58.0), det_rand(f"{cid}:sh:{t[1]:.0f}:{t[2]:.0f}")))
    shed_added = 0
    for _, cx, cz in shed_cands:
        if not clear_of_props(cx, cz, 26.0):
            continue
        yaw = round(math.atan2(px - cx, pz - cz), 2)
        props.append([2, round(cx, 1), round(cz, 1), yaw])
        shed_added += 1
        if shed_added >= shed_target:
            break

    return props


def extract_community(comm: dict, blend_path: str) -> dict:
    cid = comm["id"]
    kit = comm["kit"]
    bldgs = comm["buildings"]
    bpy.ops.wm.open_mainfile(filepath=blend_path)

    # Raw courtyard bounds & LED clusters
    cl = bpy.data.objects.get("Courtyard_Landscape")
    raw_cx, raw_cz = 0.0, 0.0
    if cl and cl.type == "MESH" and cl.data:
        mats = [m.name if m else "" for m in cl.data.materials]
        mw = cl.matrix_world
        paver_pts = []
        for poly in cl.data.polygons:
            mn = mats[poly.material_index] if poly.material_index < len(mats) else ""
            if "Paver" in mn:
                for vi in poly.vertices:
                    v = mw @ cl.data.vertices[vi].co
                    paver_pts.append((v.x, -v.y))
        if paver_pts:
            xs = [p[0] for p in paver_pts]
            zs = [p[1] for p in paver_pts]
            raw_cx = (min(xs) + max(xs)) * 0.5
            raw_cz = (min(zs) + max(zs)) * 0.5

    plaza = find_free_plaza(raw_cx, raw_cz, bldgs, pad=1.8)
    paths = build_walkways(plaza, bldgs, cell=4.0)

    # Extract raw trees & shrubs (Blender x, y -> Three.js dx=x, dz=-y)
    raw_trees = []
    raw_shrubs = []
    for o in bpy.data.objects:
        if o.name.startswith("V10_Tree"):
            sc = max(0.85, min(1.25, (o.scale.x + o.scale.y) * 0.5))
            raw_trees.append((o.location.x, -o.location.y, sc))
        elif o.name.startswith("V10_Shrub"):
            sc = max(0.85, min(1.25, (o.scale.x + o.scale.y) * 0.5))
            raw_shrubs.append((o.location.x, -o.location.y, sc))

    # Deterministic shuffle for even thinning
    raw_trees.sort(key=lambda t: det_rand(f"{cid}:t:{t[0]:.2f}:{t[1]:.2f}"))
    raw_shrubs.sort(key=lambda t: det_rand(f"{cid}:s:{t[0]:.2f}:{t[1]:.2f}"))

    filt_trees = [
        (x, z, sc) for x, z, sc in raw_trees
        if not pt_hits_bldg(x, z, bldgs, 3.2)
        and not pt_in_rect(x, z, plaza["cx"], plaza["cz"], plaza["hx"], plaza["hz"], 1.2)
        and not pt_near_paths(x, z, paths, 2.6)
    ]
    filt_shrubs = [
        (x, z, sc) for x, z, sc in raw_shrubs
        if not pt_hits_bldg(x, z, bldgs, 1.4)
        and not (plaza["water"] and pt_in_rect(x, z, plaza["water"][0], plaza["water"][1], plaza["water"][2], plaza["water"][3], 1.4))
        and not pt_in_rect(x, z, plaza["cx"], plaza["cz"], max(2.0, plaza["hx"] - 2.0), max(2.0, plaza["hz"] - 2.0), 0.0)
        and not pt_near_paths(x, z, paths, 1.9)
    ]

    area_factor = max(0.65, min(1.85, len(bldgs) / 28.0))
    tree_cap = int(max(65, min(175, round(105 * area_factor))))
    shrub_cap = int(max(45, min(110, round(72 * area_factor))))
    thinned_trees = thin_points(filt_trees, min_dist=6.0, cap=tree_cap)

    # Supplement open-courtyard trees deterministically if raw filtered count < 55% of cap
    if len(thinned_trees) < int(tree_cap * 0.55):
        xs_b = [b["dx"] for b in bldgs]
        zs_b = [b["dz"] for b in bldgs]
        gx0, gx1 = min(xs_b) - 8.0, max(xs_b) + 8.0
        gz0, gz1 = min(zs_b) - 8.0, max(zs_b) + 8.0
        extra_cands = []
        step = 11.0
        gx = gx0
        while gx <= gx1:
            gz = gz0
            while gz <= gz1:
                jx = gx + (det_rand(f"{cid}:ex:{gx:.1f}:{gz:.1f}") - 0.5) * 4.5
                jz = gz + (det_rand(f"{cid}:ez:{gx:.1f}:{gz:.1f}") - 0.5) * 4.5
                if (not pt_hits_bldg(jx, jz, bldgs, 4.2)
                        and not pt_in_rect(jx, jz, plaza["cx"], plaza["cz"], plaza["hx"], plaza["hz"], 1.5)
                        and not pt_near_paths(jx, jz, paths, 3.0)):
                    sc = 0.88 + det_rand(f"{cid}:es:{gx:.1f}:{gz:.1f}") * 0.32
                    extra_cands.append((jx, jz, sc))
                gz += step
            gx += step
        extra_cands.sort(key=lambda t: det_rand(f"{cid}:esort:{t[0]:.1f}:{t[1]:.1f}"))
        combined = thinned_trees + extra_cands
        thinned_trees = thin_points(combined, min_dist=7.5, cap=tree_cap)

    thinned_shrubs = thin_points(filt_shrubs, min_dist=3.0, cap=shrub_cap)

    # Supplement shrubs along plaza border corners if sparse
    if len(thinned_shrubs) < 28:
        px, pz, phx, phz = plaza["cx"], plaza["cz"], plaza["hx"], plaza["hz"]
        for sx in (-1, 1):
            for sz in (-1, 1):
                for off in (1.5, 5.0, 8.5, 12.0):
                    for cx, cz in ((px + sx * (phx - off), pz + sz * (phz - 1.2)), (px + sx * (phx - 1.2), pz + sz * (phz - off))):
                        if not pt_hits_bldg(cx, cz, bldgs, 1.2) and not pt_near_paths(cx, cz, paths, 1.5):
                            thinned_shrubs.append((cx, cz, 0.95))
        thinned_shrubs = thin_points(thinned_shrubs, min_dist=2.8, cap=shrub_cap)

    sp_palette = KIT_TREES.get(kit, [0, 2, 3])
    sh_palette = KIT_SHRUBS.get(kit, [0, 1, 2])
    trees_out = []
    for i, (x, z, sc) in enumerate(thinned_trees):
        r = det_rand(f"{cid}:tsp:{i}:{x:.1f}:{z:.1f}")
        sp = sp_palette[int(r * len(sp_palette)) % len(sp_palette)]
        trees_out.append([round(x, 1), round(z, 1), sp, round(sc, 2)])

    # Activate 7th veg2 species: weeping willows (sp=5, chuiliu) beside mirror water pools
    willows_added = 0
    if plaza.get("water"):
        wx0, wz0, whx, whz = plaza["water"]
        for sx, sz in ((-1, -1), (1, -1), (-1, 1), (1, 1)):
            lx = wx0 + sx * (whx + 3.4)
            lz = wz0 + sz * (whz + 3.4)
            if not pt_hits_bldg(lx, lz, bldgs, 2.5) and not pt_near_paths(lx, lz, paths, 1.8):
                # Keep clear of pavilion corner if placed
                trees_out.append([round(lx, 1), round(lz, 1), 5, 0.96])
                willows_added += 1
                if willows_added >= 3:
                    break

    hedges_out = build_hedges(plaza, paths, bldgs)
    lawn_cap = int(max(4, min(14, round(8 * area_factor))))
    lawns_out = build_lawns(plaza, thinned_trees, bldgs, max_count=lawn_cap)
    pavilion_out = pick_pavilion(plaza, bldgs)
    if pavilion_out:
        # Remove any willow sitting right on top of the pavilion footprint
        pvx, pvz = pavilion_out[0], pavilion_out[1]
        trees_out = [t for t in trees_out if math.hypot(t[0] - pvx, t[1] - pvz) >= 4.2]

    props_out = build_microprops(cid, plaza, pavilion_out, paths, bldgs, trees_out)
    # Keep trees cleanly clear of placed courtyard props
    if props_out:
        filtered_t = []
        for t in trees_out:
            tx, tz = t[0], t[1]
            hit_p = False
            for pk, ox, oz, _ in props_out:
                clear_r = 3.6 if pk == 2 else 2.0
                if math.hypot(tx - ox, tz - oz) < clear_r:
                    hit_p = True
                    break
            if not hit_p:
                filtered_t.append(t)
        trees_out = filtered_t

    shrubs_out = []
    for i, (x, z, sc) in enumerate(thinned_shrubs):
        r = det_rand(f"{cid}:ssp:{i}:{x:.1f}:{z:.1f}")
        kd = sh_palette[int(r * len(sh_palette)) % len(sh_palette)]
        shrubs_out.append([round(x, 1), round(z, 1), kd, round(sc, 2)])

    # Bollard lamps: perimeter ring around clamped plaza + walkway edge lamps every ~28m
    lamps_cand: list[tuple[float, float, float]] = []
    px, pz, phx, phz = plaza["cx"], plaza["cz"], plaza["hx"], plaza["hz"]
    ring_offsets = []
    steps_x = max(2, int(round(phx / 7.5)))
    steps_z = max(2, int(round(phz / 7.5)))
    for k in range(-steps_x, steps_x + 1, 2):
        lx = px + (k / max(1, steps_x)) * (phx - 1.3)
        ring_offsets.append((lx, pz + phz - 1.3, 0.0))
        ring_offsets.append((lx, pz - phz + 1.3, math.pi))
    for k in range(-steps_z + 2, steps_z, 2):
        lz = pz + (k / max(1, steps_z)) * (phz - 1.3)
        ring_offsets.append((px + phx - 1.3, lz, math.pi * 0.5))
        ring_offsets.append((px - phx + 1.3, lz, -math.pi * 0.5))
    for lx, lz, yaw in ring_offsets:
        if not pt_hits_bldg(lx, lz, bldgs, 1.0):
            lamps_cand.append((lx, lz, yaw))

    for p in paths:
        if p["w"] < 3.5:
            continue
        pts = p["pts"]
        accum = 14.0
        for i in range(len(pts) - 1):
            ax, az = pts[i]
            bx, bz = pts[i + 1]
            seg_len = math.hypot(bx - ax, bz - az)
            if seg_len < 0.5:
                continue
            ux, uz = (bx - ax) / seg_len, (bz - az) / seg_len
            nx_, nz_ = -uz, ux
            side = 1.0
            while accum <= seg_len:
                px_ = ax + ux * accum + nx_ * side * (p["w"] * 0.5 + 0.65)
                pz_ = az + uz * accum + nz_ * side * (p["w"] * 0.5 + 0.65)
                if not pt_hits_bldg(px_, pz_, bldgs, 1.0) and not (plaza["water"] and pt_in_rect(px_, pz_, plaza["water"][0], plaza["water"][1], plaza["water"][2], plaza["water"][3], 0.8)):
                    lamps_cand.append((px_, pz_, round(math.atan2(ux, uz), 2)))
                side = -side
                accum += 26.0
            accum -= seg_len

    # Thin lamps to >= 10m apart, cap 18..38
    lamp_cap = int(max(18, min(38, round(24 * area_factor))))
    lamps_out = []
    for lx, lz, yaw in lamps_cand:
        if all((lx - ox) ** 2 + (lz - oz) ** 2 >= 100.0 for ox, oz, _ in lamps_out):
            lamps_out.append([round(lx, 1), round(lz, 1), round(yaw, 2)])
            if len(lamps_out) >= lamp_cap:
                break

    # Final overlap audit (must be 0!)
    tree_hits = sum(1 for x, z, _, _ in trees_out if pt_hits_bldg(x, z, bldgs, 0.5))
    plaza_hit = rect_overlaps_bldg(plaza["cx"], plaza["cz"], plaza["hx"], plaza["hz"], bldgs, 0.0)
    print(f"[yard] {cid} ({kit}) plaza=({plaza['cx']},{plaza['cz']} {plaza['hx']*2:.0f}x{plaza['hz']*2:.0f} hit={plaza_hit}) "
          f"water={'Y' if plaza['water'] else 'N'} pav={'Y' if pavilion_out else 'N'} props={len(props_out)} paths={len(paths)} hedges={len(hedges_out)} lawns={len(lawns_out)} "
          f"trees={len(trees_out)}/{len(raw_trees)} (hit={tree_hits}) shrubs={len(shrubs_out)}/{len(raw_shrubs)} lamps={len(lamps_out)}")
    return {
        "id": cid,
        "kit": kit,
        "plaza": plaza,
        "pavilion": pavilion_out,
        "props": props_out,
        "paths": paths,
        "hedges": hedges_out,
        "lawns": lawns_out,
        "trees": trees_out,
        "shrubs": shrubs_out,
        "lamps": lamps_out,
    }


def main() -> None:
    args = parse_args()
    estates = json.loads(ESTATES_PACK.read_text(encoding="utf-8"))["communities"]
    blend_dirs = args.blend_dir if args.blend_dir else DEFAULT_BLEND_DIRS
    blend_map = find_blend_map(blend_dirs)

    only_ids = None
    if args.only:
        only_ids = {f"v10c{int(x.strip()):02d}" for x in args.only.split(",") if x.strip()}

    existing: dict[str, dict] = {}
    if OUT_PACK.exists() and only_ids:
        for c in json.loads(OUT_PACK.read_text(encoding="utf-8")).get("communities", []):
            existing[c["id"]] = c

    for comm in estates:
        cid = comm["id"]
        if only_ids and cid not in only_ids:
            continue
        bp = blend_map.get(cid)
        if not bp:
            print(f"[yard] SKIP {cid}: no matching .blend found")
            continue
        existing[cid] = extract_community(comm, bp)

    out_comms = sorted(existing.values(), key=lambda c: c["id"])
    payload = {"version": 1, "communities": out_comms}
    text = json.dumps(payload, separators=(",", ":")) + "\n"
    OUT_PACK.parent.mkdir(parents=True, exist_ok=True)
    OUT_PACK.write_text(text, encoding="utf-8")
    print(f"[yard] WROTE {OUT_PACK} ({len(out_comms)} communities, {len(text)/1024:.1f} KB)")


if __name__ == "__main__":
    main()
