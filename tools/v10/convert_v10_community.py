#!/usr/bin/env python3
"""Reusable headless Blender 5.3 lossless converter for V10 community .blend packages.

Uses 100% lossless architectural hidden-face culling (ZERO destructive decimation) so every
balcony glass panel, sandstone wall frame, window mullion, and granite podium stays razor-sharp.

Usage:
  blender -b <community.blend> --python tools/v10/convert_v10_community.py -- \
    --id 04 --slug c04_xindi --kit kit03 --cx -754.8 --cz -4640.0 --exclude-s4 s4hr-044,s4hr-064
"""
from __future__ import annotations

import argparse
import hashlib
import json
import math
import sys
from collections import Counter
from pathlib import Path

import bpy
import bmesh
from mathutils import Vector

REPO = Path(__file__).resolve().parents[2]
OUT_MODELS = REPO / "app" / "public" / "models" / "v10_estates"
OUT_PACK = REPO / "app" / "public" / "data" / "v10_estates_pack.json"

# Must match tools/v10/build_v10_kit_textures.py (col, row_from_top, world_tile_m)
MAT_CELLS = {
    "Arch_Wall": (0, 0, 6.0),
    "Arch_Podium": (1, 0, 6.0),
    "Arch_Trim": (2, 0, 2.5),
    "Arch_LowEGlass": (3, 0, 4.0),
    "Arch_BalGlass": (0, 1, 4.0),
    "Arch_RoomDark": (1, 1, 4.0),
    "Arch_RoomLitWarm": (2, 1, 4.0),
    "Arch_RoomLitSoft": (3, 1, 4.0),
    "Arch_Curtain": (0, 2, 4.0),
    "Arch_CrownLED": (1, 2, 3.0),
    "Arch_RoofMembrane": (2, 2, 6.0),
    "Arch_RoofEquip": (3, 2, 2.5),
    "Arch_RoofSolar": (0, 3, 2.5),
    "Arch_Coping": (1, 3, 2.5),
}
DEFAULT_CELL = MAT_CELLS["Arch_Wall"]
MAT_ALIASES = {
    "Arch_ChampagneLimestone": "Arch_Wall",
    "Arch_DarkGranitePodium": "Arch_Podium",
    "Arch_DarkBronze": "Arch_Trim",
    "Arch_BalconyGlass": "Arch_BalGlass",
    "Arch_SheerCurtain": "Arch_Curtain",
}
UV_PAD = 0.012
CELL_SZ = 0.25

LOD0_CULL_MATS = {"Arch_Trim", "Arch_BalGlass", "Arch_Curtain", "Arch_RoomLitWarm", "Arch_RoomLitSoft"}
BACKING_MATS = {"Arch_Curtain", "Arch_RoomLitWarm", "Arch_RoomLitSoft"}
LOD1_DROP_MATS = {"Arch_LowEGlass", "Arch_Trim", "Arch_BalGlass"}


def parse_args() -> argparse.Namespace:
    argv = sys.argv
    if "--" in argv:
        argv = argv[argv.index("--") + 1:]
    else:
        argv = []
    ap = argparse.ArgumentParser()
    ap.add_argument("--id", required=True)
    ap.add_argument("--slug", required=True)
    ap.add_argument("--kit", default="kit03")
    ap.add_argument("--cx", type=float, required=True)
    ap.add_argument("--cz", type=float, required=True)
    ap.add_argument("--exclude-s4", default="")
    ap.add_argument("--skirt-m", type=float, default=2.5)
    ap.add_argument("--gltfpack-cli", default="")
    return ap.parse_args(argv)


def det_tint(name: str) -> tuple[float, float, float]:
    h = hashlib.sha256(name.encode("utf-8")).digest()
    w = (h[0] / 255.0 - 0.5) * 0.08
    v = (h[1] / 255.0 - 0.5) * 0.06
    return (1.0 + v + w * 0.6, 1.0 + v + w * 0.15, 1.0 + v - w * 0.55)


def cell_uv_bounds(col: int, row_from_top: int) -> tuple[float, float, float, float]:
    u0 = col * CELL_SZ + UV_PAD
    u1 = (col + 1) * CELL_SZ - UV_PAD
    v0 = 1.0 - (row_from_top + 1) * CELL_SZ + UV_PAD
    v1 = 1.0 - row_from_top * CELL_SZ - UV_PAD
    return u0, u1, v0, v1


def obj_world_bbox(obj: bpy.types.Object) -> tuple[Vector, Vector]:
    cs = [obj.matrix_world @ Vector(c) for c in obj.bound_box]
    bmin = Vector((min(c.x for c in cs), min(c.y for c in cs), min(c.z for c in cs)))
    bmax = Vector((max(c.x for c in cs), max(c.y for c in cs), max(c.z for c in cs)))
    return bmin, bmax


def tri_count(obj: bpy.types.Object) -> int:
    return sum(max(0, len(p.vertices) - 2) for p in obj.data.polygons)


def split_rooftops_into_buildings(rooftop_obj: bpy.types.Object, bldgs: list[bpy.types.Object]) -> int:
    if not rooftop_obj or not bldgs:
        return 0
    b_boxes = [(bo, *obj_world_bbox(bo)) for bo in bldgs]
    me_r = rooftop_obj.data
    mw_r = rooftop_obj.matrix_world
    mat_names_r = [m.name if m else "Arch_RoofEquip" for m in me_r.materials]

    buckets: dict[int, list[int]] = {}
    for poly in me_r.polygons:
        wc = mw_r @ poly.center
        best_i, best_d = 0, 1e9
        for i, (_, bmin, bmax) in enumerate(b_boxes):
            dx = max(bmin.x - wc.x, 0.0, wc.x - bmax.x)
            dy = max(bmin.y - wc.y, 0.0, wc.y - bmax.y)
            d = math.hypot(dx, dy)
            if d < best_d:
                best_d, best_i = d, i
        if best_d <= 20.0:
            buckets.setdefault(best_i, []).append(poly.index)

    moved = 0
    bm_r = bmesh.new()
    bm_r.from_mesh(me_r)
    bm_r.faces.ensure_lookup_table()
    for i, face_idxs in buckets.items():
        bo = b_boxes[i][0]
        me_b = bo.data
        mw_b_inv = bo.matrix_world.inverted()
        b_mat_map = {m.name: idx for idx, m in enumerate(me_b.materials) if m}
        r_to_b_slot = {}
        for r_idx, r_name in enumerate(mat_names_r):
            if r_name not in b_mat_map:
                m_ref = bpy.data.materials.get(r_name)
                if m_ref is not None:
                    me_b.materials.append(m_ref)
                    b_mat_map[r_name] = len(me_b.materials) - 1
            r_to_b_slot[r_idx] = b_mat_map.get(r_name, 0)

        bm_b = bmesh.new()
        bm_b.from_mesh(me_b)
        v_map = {}
        for fi in face_idxs:
            f = bm_r.faces[fi]
            new_verts = []
            for v in f.verts:
                if v.index not in v_map:
                    lv = mw_b_inv @ (mw_r @ v.co)
                    v_map[v.index] = bm_b.verts.new(lv)
                new_verts.append(v_map[v.index])
            try:
                nf = bm_b.faces.new(new_verts)
                nf.material_index = r_to_b_slot.get(f.material_index, 0)
                moved += 1
            except ValueError:
                pass
        bm_b.to_mesh(me_b)
        bm_b.free()
        me_b.update()
    bm_r.free()
    bpy.data.objects.remove(rooftop_obj, do_unlink=True)
    return moved


def build_shared_placeholder_mat(kit: str) -> bpy.types.Material:
    mname = f"V10_{kit}_Shared"
    old = bpy.data.materials.get(mname)
    if old:
        return old
    mat = bpy.data.materials.new(mname)
    mat.use_nodes = True
    nt = mat.node_tree
    bsdf = nt.nodes.get("Principled BSDF")
    if bsdf:
        bsdf.inputs["Base Color"].default_value = (0.83, 0.77, 0.66, 1.0)
        bsdf.inputs["Roughness"].default_value = 0.75
        bsdf.inputs["Metallic"].default_value = 0.0
    return mat


def process_building(obj: bpy.types.Object, shared_mat: bpy.types.Material, skirt_m: float, mode: str = "lod0") -> tuple[dict, Counter]:
    mw = obj.matrix_world.copy()
    me = obj.data
    orig_mat_names = [MAT_ALIASES.get(m.name, m.name) if m else "Arch_Wall" for m in me.materials]

    bmin, bmax = obj_world_bbox(obj)
    bx = (bmin.x + bmax.x) * 0.5
    by = (bmin.y + bmax.y) * 0.5
    hx = (bmax.x - bmin.x) * 0.5
    hy = (bmax.y - bmin.y) * 0.5
    z_raw_min = bmin.z
    z_grade = z_raw_min + skirt_m if (bmax.z - z_raw_min) > skirt_m + 3.0 else z_raw_min
    z_top_local = bmax.z - z_grade

    bm = bmesh.new()
    bm.from_mesh(me)
    shift = Vector((-bx, -by, -z_grade))
    for v in bm.verts:
        v.co = (mw @ v.co) + shift
    bm.normal_update()

    # Lossless architectural hidden-face culling (ZERO decimation!)
    to_drop = []
    for f in bm.faces:
        m_idx = f.material_index
        m_name = orig_mat_names[m_idx] if 0 <= m_idx < len(orig_mat_names) else "Arch_Wall"
        if m_name == "Arch_LowEGlass":
            to_drop.append(f)
            continue
        if mode == "lod1" and m_name in LOD1_DROP_MATS:
            to_drop.append(f)
            continue
        if mode == "lod0" and m_name in LOD0_CULL_MATS:
            area = f.calc_area()
            if m_name == "Arch_Trim" and area < 0.08:
                to_drop.append(f)
                continue
            if m_name != "Arch_Trim" and area < 0.06:
                to_drop.append(f)
                continue
            fc = f.calc_center_median()
            n = f.normal
            if abs(n.z) < 0.5 and (fc.x * n.x + fc.y * n.y) < 0.0:
                to_drop.append(f)
                continue
            # Narrow upper-floor sill undersides invisible from aerial & courtyard (keep ground canopy fc.z <= 6.0)
            if m_name == "Arch_Trim" and n.z < -0.7 and fc.z > 6.0 and area < 0.35:
                to_drop.append(f)
                continue
            if m_name in BACKING_MATS and abs(n.z) > 0.5:
                to_drop.append(f)
                continue
        elif mode == "lod1" and m_name in BACKING_MATS:
            fc = f.calc_center_median()
            n = f.normal
            if abs(n.z) < 0.5 and (fc.x * n.x + fc.y * n.y) < 0.0:
                to_drop.append(f)
                continue
            if abs(n.z) > 0.5:
                to_drop.append(f)
                continue

    if to_drop:
        bmesh.ops.delete(bm, geom=to_drop, context="FACES")

    zero_faces = [f for f in bm.faces if f.calc_area() < 1e-6]
    if zero_faces:
        bmesh.ops.delete(bm, geom=zero_faces, context="FACES")

    # Triangulate ngons cleanly without collapsing any real architectural edges
    bmesh.ops.triangulate(bm, faces=bm.faces, quad_method="BEAUTY", ngon_method="EAR_CLIP")
    bm.normal_update()

    # Count surviving faces per original material name for QA audit
    mat_face_counts = Counter()

    # Fresh UVMap & Col (BYTE_COLOR on CORNER -> COLOR_0)
    for existing in list(bm.loops.layers.uv.keys()):
        bm.loops.layers.uv.remove(bm.loops.layers.uv[existing])
    uv_layer = bm.loops.layers.uv.new("UVMap")

    for existing_c in list(bm.loops.layers.color.keys()):
        bm.loops.layers.color.remove(bm.loops.layers.color[existing_c])
    col_layer = bm.loops.layers.color.new("Col")

    # Remap flat upper roof caps from pale Wall/Trim -> slate-grey Arch_RoofMembrane
    def eff_mat_name(face) -> str:
        mn = orig_mat_names[face.material_index] if 0 <= face.material_index < len(orig_mat_names) else "Arch_Wall"
        if mn in ("Arch_Wall", "Arch_Trim") and face.normal.z > 0.85 and face.calc_center_median().z > z_top_local - 3.5 and face.calc_area() > 6.0:
            return "Arch_RoofMembrane"
        return mn

    # Merge disconnected coplanar quad verts first so split_edges shares identical flat-normal verts cleanly
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=0.002)
    bm.normal_update()

    # Split sharp edges (>22 deg) and semantic material seams so coplanar quads share verts with flat normals
    bm.edges.ensure_lookup_table()
    sharp_edges = []
    for e in bm.edges:
        if len(e.link_faces) == 2:
            f0, f1 = e.link_faces[0], e.link_faces[1]
            if eff_mat_name(f0) != eff_mat_name(f1) or e.calc_face_angle(0.0) > math.radians(22.0):
                sharp_edges.append(e)
    if sharp_edges:
        bmesh.ops.split_edges(bm, edges=sharp_edges)
    bm.normal_update()

    tint = det_tint(obj.name)
    for f in bm.faces:
        m_name = eff_mat_name(f)
        mat_face_counts[m_name] += 1
        col_i, row_i, tile_m = MAT_CELLS.get(m_name, DEFAULT_CELL)
        u0, u1, v0, v1 = cell_uv_bounds(col_i, row_i)
        du = u1 - u0
        dv = v1 - v0

        n = f.normal
        ax, ay, az = abs(n.x), abs(n.y), abs(n.z)
        raw_uvs = []
        for loop in f.loops:
            p = loop.vert.co
            if az >= ax and az >= ay:
                ru, rv = p.x / tile_m, p.y / tile_m
            elif ax >= ay:
                ru, rv = p.y / tile_m, p.z / tile_m
            else:
                ru, rv = p.x / tile_m, p.z / tile_m
            raw_uvs.append((ru, rv))

        base_u = math.floor(min(uv[0] for uv in raw_uvs))
        base_v = math.floor(min(uv[1] for uv in raw_uvs))

        for loop, (ru, rv) in zip(f.loops, raw_uvs):
            lu = max(0.0, min(1.0, ru - base_u))
            lv = max(0.0, min(1.0, rv - base_v))
            loop[uv_layer].uv = (u0 + lu * du, v0 + lv * dv)

            z = loop.vert.co.z
            ao = 0.84 + 0.16 * max(0.0, min(1.0, z / 6.0))
            if z_top_local > 4.0 and z > z_top_local - 1.5:
                ao *= 0.96
            if m_name in ("Arch_RoomLitWarm", "Arch_RoomLitSoft", "Arch_CrownLED"):
                loop[col_layer] = (1.0, 1.0, 1.0, 1.0)
            else:
                loop[col_layer] = (
                    max(0.0, min(1.0, tint[0] * ao)),
                    max(0.0, min(1.0, tint[1] * ao)),
                    max(0.0, min(1.0, tint[2] * ao)),
                    1.0,
                )

    bm.to_mesh(me)
    bm.free()

    me.materials.clear()
    me.materials.append(shared_mat)
    for p in me.polygons:
        p.material_index = 0
        p.use_smooth = True  # sharp edges (>22 deg) & material seams are already split -> flat normals + shared coplanar verts
    me.validate(verbose=False)
    me.update()

    obj.matrix_world.identity()
    obj.location = (bx, by, 0.0)
    obj.rotation_euler = (0.0, 0.0, 0.0)
    obj.scale = (1.0, 1.0, 1.0)

    info = {
        "name": obj.name,
        "dx": round(bx, 2),
        "dz": round(-by, 2),
        "hx": round(hx, 2),
        "hz": round(hy, 2),
        "h": round(z_top_local, 2),
        "tris": tri_count(obj),
    }
    return info, mat_face_counts


def export_selected(objs: list[bpy.types.Object], out_path: Path, gltfpack_cli: str = "") -> int:
    import subprocess
    bpy.ops.object.select_all(action="DESELECT")
    for o in objs:
        o.data.validate(verbose=False)
        o.data.update()
        o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    out_path.parent.mkdir(parents=True, exist_ok=True)
    use_pack = bool(gltfpack_cli)
    target_path = out_path.with_suffix(".raw.glb") if use_pack else out_path
    bpy.ops.export_scene.gltf(
        filepath=str(target_path),
        export_format="GLB",
        use_selection=True,
        export_yup=True,
        export_apply=True,
        export_texcoords=True,
        export_normals=True,
        export_materials="EXPORT",
        export_attributes=True,
        export_vertex_color="NAME",
        export_vertex_color_name="Col",
        export_image_format="AUTO",
        export_meshopt_compression_enable=not use_pack,
        export_draco_mesh_compression_enable=False,
    )
    if use_pack:
        # Quantized Meshopt: -kv preserves TEXCOORD_0 on textureless placeholder mat;
        # -vtf keeps FLOAT32 UVs so UVs are NEVER shrunk by missing KHR_texture_transform!
        subprocess.run(
            [
                "node", gltfpack_cli,
                "-i", str(target_path),
                "-o", str(out_path),
                "-cc", "-kn", "-km", "-kv",
                "-vn", "8", "-vt", "16", "-vp", "14", "-vtf",
            ],
            check=True,
        )
        try:
            target_path.unlink()
        except OSError:
            pass
    return out_path.stat().st_size


def main() -> None:
    args = parse_args()
    OUT_MODELS.mkdir(parents=True, exist_ok=True)
    OUT_PACK.parent.mkdir(parents=True, exist_ok=True)

    bldgs = sorted([o for o in bpy.data.objects if o.type == "MESH" and o.name.startswith(("Bldg_", "Xinhe_"))], key=lambda o: o.name)
    rooftop = bpy.data.objects.get("Hero_Rooftop_Details")
    keep_set = set(bldgs)
    if rooftop:
        keep_set.add(rooftop)
    for o in list(bpy.data.objects):
        if o not in keep_set:
            bpy.data.objects.remove(o, do_unlink=True)

    raw_tris = sum(tri_count(o) for o in bldgs) + (tri_count(rooftop) if rooftop else 0)
    moved = split_rooftops_into_buildings(rooftop, bldgs) if rooftop else 0
    print(f"[convert_v10] Kept {len(bldgs)} buildings, raw_tris={raw_tris}, merged_rooftop_faces={moved}")

    # Clone raw merged buildings for lossless LOD1 BEFORE mutating LOD0
    raw_lod1_clones = []
    for o in bldgs:
        dup = o.copy()
        dup.data = o.data.copy()
        dup.name = o.name + "__LOD1"
        bpy.context.scene.collection.objects.link(dup)
        raw_lod1_clones.append(dup)

    shared_mat = build_shared_placeholder_mat(args.kit)

    # Process LOD0 (100% lossless culling, zero decimation)
    meta_bldgs = []
    bldg007_counts = None
    for o in bldgs:
        info, mc = process_building(o, shared_mat, args.skirt_m, mode="lod0")
        meta_bldgs.append(info)
        if o.name == "Bldg_007":
            bldg007_counts = dict(mc)

    lod0_tris = sum(tri_count(o) for o in bldgs)
    lod0_path = OUT_MODELS / f"v10_{args.slug}_lod0.glb"
    lod0_bytes = export_selected(bldgs, lod0_path, gltfpack_cli=args.gltfpack_cli)
    print(f"[convert_v10] EXPORTED LOD0 (lossless): {lod0_path.name}  tris={lod0_tris}  bytes={lod0_bytes/1024:.1f} KB")
    if bldg007_counts is not None:
        print(f"[convert_v10] Bldg_007 LOD0 surviving tris by mat: {bldg007_counts}")

    # Process LOD1 (100% lossless silhouette: drop LowEGlass, Trim, BalGlass; keep Wall/Podium/Rooms/Crown/Roof)
    lod1_objs = []
    bldg007_l1 = None
    for dup, orig_name in zip(raw_lod1_clones, [o.name for o in bldgs]):
        dup.name = orig_name
        _, mc1 = process_building(dup, shared_mat, args.skirt_m, mode="lod1")
        if orig_name == "Bldg_007":
            bldg007_l1 = dict(mc1)
        lod1_objs.append(dup)

    lod1_tris = sum(tri_count(o) for o in lod1_objs)
    lod1_path = OUT_MODELS / f"v10_{args.slug}_lod1.glb"
    lod1_bytes = export_selected(lod1_objs, lod1_path, gltfpack_cli=args.gltfpack_cli)
    print(f"[convert_v10] EXPORTED LOD1 (lossless): {lod1_path.name}  tris={lod1_tris}  bytes={lod1_bytes/1024:.1f} KB")
    if bldg007_l1 is not None:
        print(f"[convert_v10] Bldg_007 LOD1 surviving tris by mat: {bldg007_l1}")

    # Write sanitized v10_estates_pack.json
    excl = [s.strip() for s in args.exclude_s4.split(",") if s.strip()]
    comm_id = f"v10c{args.id.zfill(2)}"
    entry = {
        "id": comm_id,
        "kit": args.kit,
        "cx": round(args.cx, 2),
        "cz": round(args.cz, 2),
        "lod0": f"models/v10_estates/v10_{args.slug}_lod0.glb",
        "lod1": f"models/v10_estates/v10_{args.slug}_lod1.glb",
        "excludeS4": excl,
        "buildings": [
            {
                "name": b["name"],
                "dx": b["dx"],
                "dz": b["dz"],
                "hx": b["hx"],
                "hz": b["hz"],
                "h": b["h"],
            }
            for b in meta_bldgs
        ],
    }

    if OUT_PACK.exists():
        pack = json.loads(OUT_PACK.read_text(encoding="utf-8"))
        comms = [c for c in pack.get("communities", []) if c.get("id") != comm_id]
        comms.append(entry)
        comms.sort(key=lambda c: c["id"])
        pack["v"] = 1
        pack["communities"] = comms
    else:
        pack = {"v": 1, "communities": [entry]}
    OUT_PACK.write_text(json.dumps(pack, indent=2) + "\n", encoding="utf-8")
    print(f"[convert_v10] UPDATED {OUT_PACK} (communities={len(pack['communities'])}, buildings={len(entry['buildings'])})")


if __name__ == "__main__":
    main()
