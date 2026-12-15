#!/usr/bin/env python3
"""
《网上运城 yanhu-world》3D 资产入库自动质检脚本 (v1.1)
依据：yanhu_3d_asset_spec_v1.md（先做像定版，减重放最后一步）

用法：
  # 阶段 1（默认，外观定版期）：只卡尺寸/原点落地/防泛白，面数体积压缩仅提示不打回
  python3 validate_yanhu_glb.py <model.glb 或 目录>

  # 阶段 2（最后一步减重封版）：全量严格检查（面数/体积/Meshopt/WebP/材质数全部卡死）
  python3 validate_yanhu_glb.py <model.glb 或 目录> --stage release

零外部强依赖（仅使用 Python 标准库）；如环境已安装 Pillow (PIL)，将自动加测贴图分辨率与 Albedo 纯白/死黑比例。
"""

from __future__ import annotations

import argparse
import base64
import io
import json
import math
import struct
import sys
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple

try:
    from PIL import Image  # type: ignore
    HAS_PIL = True
except Exception:
    HAS_PIL = False

CATEGORY_BUDGETS: Dict[str, Dict[str, Any]] = {
    "small_furniture": {
        "label": "市政小街具",
        "lod0_tris": 1500,
        "lod1_tris": 300,
        "tex_max": 512,
        "max_kb": 300,
        "max_materials": 2,
    },
    "large_furniture": {
        "label": "市政中大型街具",
        "lod0_tris": 5000,
        "lod1_tris": 1000,
        "tex_max": 1024,
        "max_kb": 300,
        "max_materials": 2,
    },
    "bldg_module": {
        "label": "模块化建筑构件",
        "lod0_tris": 2000,
        "lod1_tris": 400,
        "tex_max": 1024,
        "max_kb": 300,
        "max_materials": 2,
    },
    "civic": {
        "label": "运城公建/核心建筑",
        "lod0_tris": 12000,
        "lod1_tris": 2500,
        "tex_max": 2048,
        "max_kb": 800,
        "max_materials": 4,
    },
    "vehicle": {
        "label": "运城写实车辆",
        "lod0_tris": 6000,
        "lod1_tris": 1200,
        "tex_max": 1024,
        "max_kb": 800,
        "max_materials": 3,
    },
}

SMALL_FURNITURE_HINTS = (
    "trash", "bin", "bollard", "hydrant", "ac_", "acunit", "bench", "guardrail", "post", "cone"
)
EXEMPT_GLOSS_HINTS = ("glass", "window", "chrome", "lamp", "light", "led", "emissive", "mirror")


def parse_glb(path: Path) -> Tuple[Dict[str, Any], bytes]:
    data = path.read_bytes()
    if len(data) < 12:
        raise ValueError("文件小于 12 字节，不是合法 GLB")
    magic, version, _total_len = struct.unpack_from("<4sII", data, 0)
    if magic != b"glTF":
        raise ValueError(f"非法魔数 {magic!r}，不是 GLB 文件")
    if version != 2:
        raise ValueError(f"仅支持 GLB 2.0，当前版本为 {version}")

    offset = 12
    gltf_json: Optional[Dict[str, Any]] = None
    bin_chunk = b""
    while offset + 8 <= len(data):
        chunk_len, chunk_type = struct.unpack_from("<I4s", data, offset)
        offset += 8
        chunk_data = data[offset : offset + chunk_len]
        offset += chunk_len
        if chunk_type == b"JSON":
            gltf_json = json.loads(chunk_data.decode("utf-8"))
        elif chunk_type == b"BIN\x00":
            bin_chunk = chunk_data
    if gltf_json is None:
        raise ValueError("缺少 JSON chunk")
    return gltf_json, bin_chunk


def mat4_identity() -> List[float]:
    return [
        1.0, 0.0, 0.0, 0.0,
        0.0, 1.0, 0.0, 0.0,
        0.0, 0.0, 1.0, 0.0,
        0.0, 0.0, 0.0, 1.0,
    ]


def mat4_mul(a: List[float], b: List[float]) -> List[float]:
    out = [0.0] * 16
    for col in range(4):
        for row in range(4):
            out[col * 4 + row] = sum(a[k * 4 + row] * b[col * 4 + k] for k in range(4))
    return out


def trs_to_mat4(t: List[float], r: List[float], s: List[float]) -> List[float]:
    x, y, z, w = r
    xx, yy, zz = x * x, y * y, z * z
    xy, xz, yz = x * y, x * z, y * z
    wx, wy, wz = w * x, w * y, w * z
    sx, sy, sz = s
    return [
        (1.0 - 2.0 * (yy + zz)) * sx, (2.0 * (xy + wz)) * sx, (2.0 * (xz - wy)) * sx, 0.0,
        (2.0 * (xy - wz)) * sy, (1.0 - 2.0 * (xx + zz)) * sy, (2.0 * (yz + wx)) * sy, 0.0,
        (2.0 * (xz + wy)) * sz, (2.0 * (yz - wx)) * sz, (1.0 - 2.0 * (xx + yy)) * sz, 0.0,
        t[0], t[1], t[2], 1.0,
    ]


def node_local_matrix(node: Dict[str, Any]) -> List[float]:
    if "matrix" in node:
        return [float(v) for v in node["matrix"]]
    t = [float(v) for v in node.get("translation", [0.0, 0.0, 0.0])]
    r = [float(v) for v in node.get("rotation", [0.0, 0.0, 0.0, 1.0])]
    s = [float(v) for v in node.get("scale", [1.0, 1.0, 1.0])]
    return trs_to_mat4(t, r, s)


def transform_point(m: List[float], p: Tuple[float, float, float]) -> Tuple[float, float, float]:
    x, y, z = p
    return (
        m[0] * x + m[4] * y + m[8] * z + m[12],
        m[1] * x + m[5] * y + m[9] * z + m[13],
        m[2] * x + m[6] * y + m[10] * z + m[14],
    )


def infer_category(path: Path) -> str:
    name = path.stem.lower()
    parts = [p.lower() for p in path.parts]
    if name.startswith("bm_"):
        return "bldg_module"
    if name.startswith("cv_"):
        return "civic"
    if name.startswith("veh_"):
        return "vehicle"
    if name.startswith("fu_"):
        return "small_furniture" if any(h in name for h in SMALL_FURNITURE_HINTS) else "large_furniture"
    if "bldg" in parts:
        return "bldg_module"
    if "civic" in parts or "landmarks" in parts or "lm" in parts:
        return "civic"
    if "vehicles" in parts:
        return "vehicle"
    if "furniture" in parts:
        return "small_furniture" if any(h in name for h in SMALL_FURNITURE_HINTS) else "large_furniture"
    if any(k in name for k in ("bus", "taxi", "car", "scooter")) and "stop" not in name:
        return "vehicle"
    if any(h in name for h in SMALL_FURNITURE_HINTS):
        return "small_furniture"
    return "large_furniture"


def extract_image_bytes(gltf: Dict[str, Any], bin_chunk: bytes, img_obj: Dict[str, Any]) -> Tuple[Optional[bytes], str]:
    mime = img_obj.get("mimeType", "")
    if "bufferView" in img_obj:
        bv = gltf.get("bufferViews", [])[img_obj["bufferView"]]
        start = bv.get("byteOffset", 0)
        length = bv.get("byteLength", 0)
        return bin_chunk[start : start + length], mime
    uri = img_obj.get("uri", "")
    if uri.startswith("data:"):
        header, b64 = uri.split(",", 1)
        if not mime and ";" in header:
            mime = header[5:].split(";")[0]
        return base64.b64decode(b64), mime
    return None, mime


def linear_to_srgb_255(v: float) -> float:
    v = max(0.0, min(1.0, v))
    s = v * 12.92 if v <= 0.0031308 else 1.055 * (v ** (1.0 / 2.4)) - 0.055
    return s * 255.0


def validate_glb(path: Path, category_override: str = "auto", stage: str = "lookdev") -> Dict[str, Any]:
    errors: List[str] = []
    warnings: List[str] = []
    size_kb = path.stat().st_size / 1024.0
    is_release = stage == "release"

    def record_opt(msg: str) -> None:
        if is_release:
            errors.append(msg)
        else:
            warnings.append(f"[待最后减重] {msg}")

    category = infer_category(path) if category_override == "auto" else category_override
    budget = CATEGORY_BUDGETS[category]
    is_lod1 = "_lod1" in path.stem.lower()
    tri_limit = budget["lod1_tris"] if is_lod1 else budget["lod0_tris"]

    try:
        gltf, bin_chunk = parse_glb(path)
    except Exception as exc:
        return {
            "file": path.name,
            "path": str(path),
            "status": "FAIL",
            "stage": stage,
            "category": category,
            "errors": [f"GLB 解析失败: {exc}"],
            "warnings": [],
        }

    # 1. 命名槽位检查
    valid_prefixes = ("fu_", "bm_", "cv_", "veh_")
    if not path.stem.lower().startswith(valid_prefixes):
        warnings.append(f"命名未按标准槽位前缀 ({'/'.join(valid_prefixes)}) 规范: {path.name}")

    # 2. 体积检查（lookdev 期仅提示，release 期卡死）
    if size_kb > budget["max_kb"]:
        record_opt(f"文件体积超标: {size_kb:.1f} KB > 上限 {budget['max_kb']} KB")

    # 3. 压缩扩展检查（lookdev 期仅提示，release 期卡死）
    ext_used = set(gltf.get("extensionsUsed", []))
    if "EXT_meshopt_compression" not in ext_used:
        if "KHR_draco_mesh_compression" in ext_used:
            record_opt("使用了 Draco 压缩而非 EXT_meshopt_compression（引擎标准为 Meshopt）")
        else:
            record_opt("未开启 EXT_meshopt_compression 几何压缩")

    # 4. 统计面数、Draw Call、材质数（lookdev 期仅提示，release 期卡死）
    accessors = gltf.get("accessors", [])
    meshes = gltf.get("meshes", [])
    materials = gltf.get("materials", [])
    nodes = gltf.get("nodes", [])

    total_tris = 0
    total_primitives = 0
    for mesh in meshes:
        for prim in mesh.get("primitives", []):
            total_primitives += 1
            mode = prim.get("mode", 4)
            if "indices" in prim:
                count = accessors[prim["indices"]].get("count", 0)
            else:
                pos_idx = prim.get("attributes", {}).get("POSITION")
                count = accessors[pos_idx].get("count", 0) if pos_idx is not None else 0
            if mode == 4:
                total_tris += count // 3
            elif mode in (5, 6) and count >= 3:
                total_tris += count - 2

    if total_tris > tri_limit:
        lod_tag = "LOD1" if is_lod1 else "LOD0"
        record_opt(f"{lod_tag} 三角面超标: {total_tris:,} > 上限 {tri_limit:,}（{budget['label']}）")

    mat_count = len(materials)
    if mat_count > budget["max_materials"]:
        record_opt(f"材质数量过多: {mat_count} > 上限 {budget['max_materials']}")
    if total_primitives > max(4, budget["max_materials"] * 2):
        warnings.append(f"[待最后减重] Primitive/Draw Call 较多 ({total_primitives})，封版前建议合并 Mesh")

    # 5. 世界空间包围盒与原点（Pivot）检查（两个阶段都是硬门禁）
    bbox_min = [math.inf, math.inf, math.inf]
    bbox_max = [-math.inf, -math.inf, -math.inf]

    def walk_node(node_idx: int, parent_m: List[float]) -> None:
        node = nodes[node_idx]
        world_m = mat4_mul(parent_m, node_local_matrix(node))
        if "mesh" in node:
            mesh = meshes[node["mesh"]]
            for prim in mesh.get("primitives", []):
                pos_idx = prim.get("attributes", {}).get("POSITION")
                if pos_idx is None:
                    continue
                acc = accessors[pos_idx]
                pmin = acc.get("min")
                pmax = acc.get("max")
                if not pmin or not pmax or len(pmin) < 3 or len(pmax) < 3:
                    continue
                for cx in (pmin[0], pmax[0]):
                    for cy in (pmin[1], pmax[1]):
                        for cz in (pmin[2], pmax[2]):
                            wx, wy, wz = transform_point(world_m, (cx, cy, cz))
                            bbox_min[0] = min(bbox_min[0], wx)
                            bbox_min[1] = min(bbox_min[1], wy)
                            bbox_min[2] = min(bbox_min[2], wz)
                            bbox_max[0] = max(bbox_max[0], wx)
                            bbox_max[1] = max(bbox_max[1], wy)
                            bbox_max[2] = max(bbox_max[2], wz)
        for child_idx in node.get("children", []):
            walk_node(child_idx, world_m)

    scenes = gltf.get("scenes", [])
    scene_idx = gltf.get("scene", 0)
    root_nodes = scenes[scene_idx].get("nodes", []) if scenes else list(range(len(nodes)))
    for rn in root_nodes:
        walk_node(rn, mat4_identity())

    dims = None
    min_y = None
    if bbox_min[0] < math.inf:
        dims = (
            round(bbox_max[0] - bbox_min[0], 3),
            round(bbox_max[1] - bbox_min[1], 3),
            round(bbox_max[2] - bbox_min[2], 3),
        )
        min_y = round(bbox_min[1], 4)
        if not (-0.005 <= bbox_min[1] <= 0.005):
            errors.append(f"底面原点偏移: Box3.min.y = {min_y:+.4f} m（要求 [-0.005, +0.005]，否则悬空或埋地）")
        cx = (bbox_min[0] + bbox_max[0]) * 0.5
        cz = (bbox_min[2] + bbox_max[2]) * 0.5
        if abs(cx) > 0.15 or abs(cz) > 0.15:
            warnings.append(f"水平中心偏移: center=({cx:+.2f}, {cz:+.2f}) m，建议归零至底面几何中心")
        if max(dims) > 80.0:
            warnings.append(f"尺寸异常偏大 ({dims[0]}×{dims[1]}×{dims[2]} m)，请确认是否误用厘米单位导出")
    else:
        warnings.append("无法从 POSITION accessor 读取包围盒 min/max")

    # 6. 贴图格式、尺寸与 Albedo 纯白/死黑检查
    textures = gltf.get("textures", [])
    images = gltf.get("images", [])
    basecolor_img_indices = set()
    for mat in materials:
        mat_name = mat.get("name", "unnamed")
        mat_name_l = mat_name.lower()
        is_emissive = any(v > 0.01 for v in mat.get("emissiveFactor", [0, 0, 0]))
        is_exempt_gloss = (
            is_emissive
            or mat.get("alphaMode") == "BLEND"
            or any(h in mat_name_l for h in EXEMPT_GLOSS_HINTS)
        )
        pbr = mat.get("pbrMetallicRoughness", {})
        bc_tex = pbr.get("baseColorTexture")
        if bc_tex is not None:
            tex_obj = textures[bc_tex["index"]]
            src = tex_obj.get("source")
            if src is None:
                src = tex_obj.get("extensions", {}).get("EXT_texture_webp", {}).get("source")
            if src is None:
                src = tex_obj.get("extensions", {}).get("KHR_texture_basisu", {}).get("source")
            if src is not None:
                basecolor_img_indices.add(src)
        bc_factor = pbr.get("baseColorFactor")
        if bc_factor and bc_tex is None and not is_exempt_gloss:
            srgb = [linear_to_srgb_255(c) for c in bc_factor[:3]]
            if max(srgb) > 220:
                errors.append(f"材质 '{mat_name}' 无贴图且纯色泛白 (sRGB≈{int(max(srgb))} > 220)")
            if max(srgb) < 25:
                warnings.append(f"材质 '{mat_name}' 无贴图且过黑 (sRGB≈{int(max(srgb))} < 25)")
        if "metallicRoughnessTexture" not in pbr and not is_exempt_gloss:
            rf = pbr.get("roughnessFactor", 1.0)
            if rf < 0.50:
                warnings.append(f"材质 '{mat_name}' roughnessFactor={rf:.2f} 偏低（易出油腻塑料感，建议 0.55–0.90）")

    for idx, img_obj in enumerate(images):
        raw, mime = extract_image_bytes(gltf, bin_chunk, img_obj)
        if mime not in ("image/webp", "image/ktx2"):
            record_opt(f"贴图 #{idx} 格式为 '{mime or 'unknown'}'，未转为 WebP 或 KTX2")
        if HAS_PIL and raw and mime != "image/ktx2":
            try:
                im = Image.open(io.BytesIO(raw))
                w, h = im.size
                if max(w, h) > budget["tex_max"]:
                    record_opt(f"贴图 #{idx} 分辨率超标: {w}×{h} > 上限 {budget['tex_max']}²")
                if idx in basecolor_img_indices:
                    rgb = im.convert("RGB")
                    small = rgb.resize((128, 128))
                    pixels = list(small.getdata())
                    total_px = len(pixels)
                    white_px = sum(1 for r, g, b in pixels if r > 220 and g > 220 and b > 220)
                    black_px = sum(1 for r, g, b in pixels if r < 25 and g < 25 and b < 25)
                    if white_px / total_px > 0.05:
                        warnings.append(
                            f"BaseColor 贴图 #{idx} 含 {white_px/total_px*100:.1f}% 过白像素 (sRGB>220)，AgX 下易泛白塑料感"
                        )
                    if black_px / total_px > 0.15:
                        warnings.append(
                            f"BaseColor 贴图 #{idx} 含 {black_px/total_px*100:.1f}% 死黑像素 (sRGB<25)"
                        )
            except Exception as exc:
                warnings.append(f"贴图 #{idx} 像素解码跳过: {exc}")

    status = "PASS" if not errors else "FAIL"
    return {
        "file": path.name,
        "path": str(path),
        "status": status,
        "stage": stage,
        "category": category,
        "category_label": budget["label"],
        "lod": "LOD1" if is_lod1 else "LOD0",
        "size_kb": round(size_kb, 1),
        "tris": total_tris,
        "tri_limit": tri_limit,
        "materials": mat_count,
        "primitives": total_primitives,
        "dims_m": dims,
        "min_y": min_y,
        "meshopt": "EXT_meshopt_compression" in ext_used,
        "errors": errors,
        "warnings": warnings,
    }


def main() -> int:
    parser = argparse.ArgumentParser(description="《网上运城 yanhu-world》GLB 入库自动质检工具")
    parser.add_argument("target", help="单个 .glb 文件或包含 .glb 的目录")
    parser.add_argument(
        "--stage",
        default="lookdev",
        choices=["lookdev", "release"],
        help="质检阶段：lookdev（默认，外观定版期，不卡减重）| release（最后一步统一减重封版）",
    )
    parser.add_argument(
        "--category",
        default="auto",
        choices=["auto", *CATEGORY_BUDGETS.keys()],
        help="资产分类（默认按文件名/目录自动识别）",
    )
    parser.add_argument("--json", dest="json_out", help="可选：导出 JSON 体检报告路径")
    args = parser.parse_args()

    target = Path(args.target)
    if not target.exists():
        print(f"错误：路径不存在 -> {target}", file=sys.stderr)
        return 2

    files = sorted(target.rglob("*.glb")) if target.is_dir() else [target]
    if not files:
        print(f"未找到任何 .glb 文件：{target}")
        return 0

    results = [validate_glb(f, args.category, args.stage) for f in files]
    pass_cnt = sum(1 for r in results if r["status"] == "PASS")
    fail_cnt = len(results) - pass_cnt

    stage_label = "外观定版期(lookdev)" if args.stage == "lookdev" else "终版减重封版(release)"
    print(f"=== yanhu-world GLB 质检报告 [{stage_label}]（共 {len(results)} 个：通过 {pass_cnt} / 打回 {fail_cnt}）===")
    for r in results:
        dims_str = f"{r['dims_m'][0]}×{r['dims_m'][1]}×{r['dims_m'][2]}m" if r.get("dims_m") else "N/A"
        print(
            f"[{r['status']}] {r['file']} | {r.get('category_label', r['category'])}({r.get('lod','LOD0')}) | "
            f"{r.get('tris',0):,}/{r.get('tri_limit',0):,}面 | {r.get('size_kb',0)}KB | "
            f"材质:{r.get('materials',0)} | 尺寸:{dims_str} | min.y:{r.get('min_y')}"
        )
        for e in r["errors"]:
            print(f"   ❌ {e}")
        for w in r["warnings"]:
            print(f"   ⚠️  {w}")

    if args.json_out:
        Path(args.json_out).write_text(json.dumps(results, ensure_ascii=False, indent=2), encoding="utf-8")
        print(f"\n已保存 JSON 报告：{args.json_out}")

    return 0 if fail_cnt == 0 else 1


if __name__ == "__main__":
    sys.exit(main())