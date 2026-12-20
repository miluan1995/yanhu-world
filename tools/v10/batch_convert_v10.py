#!/usr/bin/env python3
"""Batch driver converting all 29 uploaded V10 communities with quantized Meshopt GLBs.

Reads exact aligned centers and S4 deduplication IDs from v10_aligned_check.json,
invokes headless Blender 5.3 + convert_v10_community.py + local gltfpack CLI.
"""
from __future__ import annotations

import argparse
import json
import re
import subprocess
import sys
import time
from pathlib import Path

REPO = Path(__file__).resolve().parents[2]
CONVERTER = REPO / "tools" / "v10" / "convert_v10_community.py"
OUT_MODELS = REPO / "app" / "public" / "models" / "v10_estates"
OUT_PACK = REPO / "app" / "public" / "data" / "v10_estates_pack.json"

BLENDER = r"D:\MyAppPrograms\Blender\blender-5.3.0-windows-x64\blender.exe"
GLTFPACK_CLI = r"C:\Users\admin\.gemini\antigravity\brain\bcf4a727-fe30-467c-9d8e-16ebc9622560\scratch\gltfpack_tool\node_modules\gltfpack\cli.js"
ALIGNED_JSON = Path(r"C:\Users\admin\.gemini\antigravity\brain\bcf4a727-fe30-467c-9d8e-16ebc9622560\v10_53_communities\v10_aligned_check.json")
SEARCH_DIRS = [
    Path(r"C:\Users\admin\.gemini\antigravity\brain\bcf4a727-fe30-467c-9d8e-16ebc9622560\v10_53_communities\pilot_04"),
    Path(r"C:\Users\admin\.gemini\antigravity\brain\bcf4a727-fe30-467c-9d8e-16ebc9622560\v10_53_communities\batch_29\blends"),
    Path(r"C:\Users\admin\.gemini\antigravity\brain\bcf4a727-fe30-467c-9d8e-16ebc9622560\v10_53_communities\batch_24_large\blends"),
]

# Pure ASCII slugs (no Chinese in runtime data / filenames)
SLUGS = {
    0: "c00_huangjinshuian",
    1: "c01_sijilvcheng",
    2: "c02_wuzhouguanlan",
    3: "c03_yuxiangyuan",
    4: "c04_xindi",
    5: "c05_xinghecheng",
    6: "c06_waitan",
    7: "c07_yangguangcheng",
    8: "c08_yanhucheng",
    9: "c09_jinxiu_s",
    10: "c10_yudu",
    11: "c11_chunmuyuan",
    12: "c12_haitian",
    13: "c13_jinxiu_n",
    14: "c14_xinhemingdu",
    15: "c15_huicui_n",
    16: "c16_shuianhuating",
    17: "c17_zhonglou",
    18: "c18_yijinghuating",
    19: "c19_meijingtiancheng",
    20: "c20_yuxi",
    21: "c21_xingfuli",
    22: "c22_dongjun",
    23: "c23_guanlv",
    24: "c24_huicui_s",
    25: "c25_yuqinyuan",
    26: "c26_xiandaicheng",
    27: "c27_ziwei",
    28: "c28_xinglin",
    29: "c29_hengda",
    30: "c30_yayuan_d",
    31: "c31_tianmaocheng",
    32: "c32_chunyuan_a",
    33: "c33_junyuan_c",
    34: "c34_yuze",
    35: "c35_xiuyuan_b",
    36: "c36_ouxiang",
    37: "c37_hanlin",
    38: "c38_heping",
    39: "c39_gongyuandao",
    40: "c40_zhongxin",
    41: "c41_qinshui",
    42: "c42_yanhuyayuan",
    43: "c43_lvgu",
    44: "c44_jindi",
    45: "c45_xinrui",
    46: "c46_yishi",
    47: "c47_yunhuwan",
    48: "c48_cuilin",
    49: "c49_jinshui",
    50: "c50_fengxi",
    51: "c51_minzheng",
    52: "c52_xinghe_xtd",
}


def find_blend_map() -> dict[int, Path]:
    out: dict[int, Path] = {}
    for d in SEARCH_DIRS:
        if not d.exists():
            continue
        for p in sorted(d.glob("yanhu_V10_*.blend")):
            m = re.match(r"yanhu_V10_(\d+)_", p.name)
            if m:
                out[int(m.group(1))] = p
    return out


def style_to_kit(style_id: str) -> str:
    # "Kit_03" -> "kit03"
    m = re.search(r"(\d+)", style_id)
    return f"kit{int(m.group(1)):02d}" if m else "kit03"


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--only", default="", help="Comma-separated numeric community IDs")
    args = ap.parse_args()
    target_ids = sorted(int(x.strip()) for x in args.only.split(",") if x.strip()) if args.only else sorted(SLUGS)

    aligned = json.loads(ALIGNED_JSON.read_text(encoding="utf-8"))
    comm_by_id = {c["id"]: c for c in aligned["communities"]}
    blend_map = find_blend_map()

    missing = [cid for cid in target_ids if cid not in blend_map]
    if missing:
        print("MISSING .blend files for ids:", missing, file=sys.stderr)
        sys.exit(2)

    t0 = time.time()
    stats = []
    for cid in target_ids:
        slug = SLUGS[cid]
        c = comm_by_id[cid]
        kit = style_to_kit(c["styleId"])
        cx = c["yanhu_x"]
        cz = c["yanhu_z"]
        excl = ",".join(c.get("s4_ids") or [])
        blend = blend_map[cid]

        cmd = [
            BLENDER, "-b", str(blend), "--python", str(CONVERTER), "--",
            "--id", f"{cid:02d}",
            "--slug", slug,
            "--kit", kit,
            "--cx", str(cx),
            "--cz", str(cz),
            "--exclude-s4", excl,
            "--gltfpack-cli", GLTFPACK_CLI,
        ]
        st = time.time()
        res = subprocess.run(cmd, capture_output=True, text=True, encoding="utf-8", errors="replace")
        dt = time.time() - st
        if res.returncode != 0:
            print(f"FAIL id={cid:02d} {slug} ({dt:.1f}s)\n{res.stderr[-1200:]}\n{res.stdout[-800:]}", file=sys.stderr)
            sys.exit(1)

        l0 = (OUT_MODELS / f"v10_{slug}_lod0.glb").stat().st_size
        l1 = (OUT_MODELS / f"v10_{slug}_lod1.glb").stat().st_size
        kept_line = next((ln for ln in res.stdout.splitlines() if "[convert_v10] Kept " in ln), "")
        stats.append((cid, slug, kit, l0, l1, dt, excl))
        print(f"OK id={cid:02d} {kit} {slug:<18} lod0={l0/1024/1024:.2f}MB lod1={l1/1024/1024:.2f}MB ({dt:.1f}s) excl=[{excl}] | {kept_line}")

    total_l0 = sum(x[3] for x in stats)
    total_l1 = sum(x[4] for x in stats)
    print(f"\nDONE {len(stats)} communities in {time.time() - t0:.1f}s")
    print(f"TOTAL LOD0: {total_l0/1024/1024:.2f} MB | LOD1: {total_l1/1024/1024:.2f} MB | COMBINED: {(total_l0+total_l1)/1024/1024:.2f} MB")
    # Re-sort pack deterministically
    pack = json.loads(OUT_PACK.read_text(encoding="utf-8"))
    pack["communities"].sort(key=lambda x: x["id"])
    OUT_PACK.write_text(json.dumps(pack, indent=2) + "\n", encoding="utf-8")


if __name__ == "__main__":
    main()
