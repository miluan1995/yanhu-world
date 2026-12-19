#!/usr/bin/env python3
"""Export sanitized S4 outer high-rise placement pack from Stage-1 master real-footprint registry.

Reads master_building_registry.json (all real OSM/3D-GloBFP/CMAB footprints locked at 0.00 m error)
and exports app/public/data/s4_highrises_pack.json (v=3, 171 items, zero lat/lon/names/PII).

Usage:
  python tools/s4/build_s4_from_footprints.py [--registry PATH] [--out PATH]
"""
import argparse
import json
from collections import Counter
from pathlib import Path

REPO = Path(__file__).resolve().parents[2]
DEFAULT_REG = Path(
    r"C:\Users\admin\.gemini\antigravity\brain\bcf4a727-fe30-467c-9d8e-16ebc9622560\scratch\master_building_registry.json"
)
DEFAULT_OUT = REPO / "app" / "public" / "data" / "s4_highrises_pack.json"

BASE_DIMS = {
    "curtain_tower": (26.0, 20.0, 54.0),
    "stonepaint_slab": (28.0, 16.0, 60.0),
    "tile_midrise": (24.0, 15.0, 36.0),
    "civic_brick": (26.0, 16.0, 27.0),
}

PACK_TO_ARCH = {
    "s4_curtain_tower": "curtain_tower",
    "s4_stonepaint_slab": "stonepaint_slab",
    "s4_tile_midrise": "tile_midrise",
    "s4_civic_brick": "civic_brick",
}


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--registry", type=Path, default=DEFAULT_REG)
    ap.add_argument("--out", type=Path, default=DEFAULT_OUT)
    args = ap.parse_args()

    reg = json.loads(args.registry.read_text(encoding="utf-8"))
    cands = reg["s4_candidates"]

    items = []
    by_zone = Counter()
    by_arch = Counter()
    for c in cands:
        if float(c["z"]) > 1450.0:
            continue  # Exclude saltlake south-shore strip (owned by saltlake.js)
        arch = PACK_TO_ARCH[c["pack"]]
        bw, bd, bh = BASE_DIMS[arch]
        sx = round(float(c["w"]) / bw, 3)
        sz = round(float(c["d"]) / bd, 3)
        sy = round(float(c["h"]) / bh, 3)
        clear_hx = round(float(c["w"]) * 0.5 + 1.5, 1)
        clear_hz = round(float(c["d"]) * 0.5 + 1.5, 1)
        i = len(items)
        items.append({
            "id": f"s4hr-{i:03d}",
            "zone": str(c["zone"]),
            "arch": arch,
            "x": round(float(c["x"]), 1),
            "z": round(float(c["z"]), 1),
            "rot": round(float(c["rot"]), 3),
            "sx": sx,
            "sy": sy,
            "sz": sz,
            "clear_hx": clear_hx,
            "clear_hz": clear_hz,
        })
        by_zone[c["zone"]] += 1
        by_arch[arch] += 1

    out = {
        "v": 3,
        "note": (
            "S4 12-district outer high-rise pack locked 1:1 to real OSM/3D-GloBFP/CMAB building footprints "
            "(city-src-v2 + tower_heights.json, 0.00 m alignment error). World metres only; zero lat/lon/names/PII."
        ),
        "base": {k: list(v) for k, v in BASE_DIMS.items()},
        "items": items,
    }
    args.out.parent.mkdir(parents=True, exist_ok=True)
    args.out.write_text(json.dumps(out, separators=(",", ":")), encoding="utf-8")
    print(f"WROTE {args.out} ({args.out.stat().st_size / 1024:.1f} KB, {len(items)} items)")
    print("BY_ZONE:", dict(by_zone.most_common()))
    print("BY_ARCH:", dict(by_arch.most_common()))

    # Print densest clusters in P6, P5, P7, P4 for picking unobstructed LOD0 shot cameras
    import math
    for z in ("P6", "P5", "P7", "P4"):
        zs = [it for it in items if it["zone"] == z]
        if not zs:
            continue
        best = None
        best_n = -1
        for a in zs:
            near = [b for b in zs if math.hypot(b["x"] - a["x"], b["z"] - a["z"]) < 260]
            if len(near) > best_n:
                best_n = len(near)
                best = (a, near)
        anchor, near = best
        archs = Counter(x["arch"] for x in near)
        print(
            f"CLUSTER {z}: anchor={anchor['id']} ({anchor['arch']}) pos=({anchor['x']}, {anchor['z']}) "
            f"rot={anchor['rot']} sy={anchor['sy']} near260={best_n} archs={dict(archs)}"
        )
        for nb in near[:5]:
            if nb["arch"] in ("civic_brick", "curtain_tower", "stonepaint_slab") or z == "P4":
                print(f"   - {nb['id']} {nb['arch']} ({nb['x']}, {nb['z']}) rot={nb['rot']} sx={nb['sx']} sy={nb['sy']} sz={nb['sz']}")


if __name__ == "__main__":
    main()
