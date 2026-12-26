#!/usr/bin/env python3
"""
Blender 5.3+ headless generator for 解州关帝庙 · 春秋楼 (lm.guandi_chunqiu, MIT).
Official custodian dimensions: 7x6 bays, 2 storeys, 3 eaves Xieshan, L=31.0 m, W=23.0 m, H=23.41 m.
Features:
  - 1.8 m bluestone podium w/ carved balustrades & ceremonial south stairs w/ dragon ramp
  - 1F grand vermilion colonnade + carved lattice doors + olive-green/gold concave lower eave
  - 2F iconic open viewing gallery veranda + balustrades + suspended pillars + middle waist eave
  - Grand sweeping concave 3rd-eave Xieshan roof reaching exact 23.41 m w/ Chiwen finials
  - Upright imperial plaques: 春秋楼 & 大义参天 facing South (Blender -Y -> glTF +Z)
"""
import argparse
import os
import sys
import bpy
import bmesh

REPO_ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
sys.path.insert(0, os.path.join(REPO_ROOT, "tools", "assets"))
from build_guandi_chongning_blender import (
    clear_scene, make_mat, add_box, add_col, add_sign_south,
    add_concave_skirt_eave, add_xieshan_roof,
)

DEFAULT_TEX = os.path.join(REPO_ROOT, ".cache", "tex_guandi")
DEFAULT_OUT = os.path.join(REPO_ROOT, "app", "public", "models", "landmarks", "guandi_chunqiu.glb")


def parse_args():
    argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    ap = argparse.ArgumentParser()
    ap.add_argument("--tex-dir", default=DEFAULT_TEX)
    ap.add_argument("--out", default=DEFAULT_OUT)
    ap.add_argument("--save-blend", default="")
    return ap.parse_args(argv)


def build_chunqiu(tex_dir, out_glb, save_blend=""):
    clear_scene()
    mesh = bpy.data.meshes.new("guandi_chunqiu_mesh")
    obj = bpy.data.objects.new("guandi_chunqiu", mesh)
    bpy.context.collection.objects.link(obj)

    mats = [
        make_mat("gd_bluestone", tex_dir, "gd_bluestone", (0.54, 0.53, 0.50, 1), 0.80, 0.0),         # 0
        make_mat("gd_brick", tex_dir, "gd_brick", (0.40, 0.40, 0.39, 1), 0.84, 0.0),                 # 1
        make_mat("gd_vermilion", tex_dir, "gd_vermilion", (0.52, 0.13, 0.10, 1), 0.46, 0.0),         # 2
        make_mat("gd_glaze_roof", tex_dir, "gd_glaze_roof", (0.28, 0.37, 0.24, 1), 0.28, 0.08),      # 3
        make_mat("gd_glaze_gold", tex_dir, "gd_glaze_gold", (0.78, 0.56, 0.14, 1), 0.24, 0.16),      # 4
        make_mat("gd_dougong", tex_dir, "gd_dougong", (0.18, 0.38, 0.45, 1), 0.55, 0.12),            # 5
        make_mat("gd_lattice", tex_dir, "gd_lattice", (0.68, 0.48, 0.30, 1), 0.58, 0.0),             # 6
        make_mat("gd_plaque_chunqiu", tex_dir, None, (0.1, 0.2, 0.4, 1), 0.36, 0.15, "gd_plaque_chunqiu_color.png"), # 7
        make_mat("gd_plaque_dayi", tex_dir, None, (0.1, 0.2, 0.4, 1), 0.36, 0.15, "gd_plaque_dayi_color.png"),       # 8
    ]
    for m in mats:
        obj.data.materials.append(m)

    STONE, BRICK, RED, ROOF, GOLD, DOUGONG, LATTICE, PL_MAIN, PL_SUB = range(9)
    bm = bmesh.new()
    uv = bm.loops.layers.uv.new("UVMap")

    # 1. 1.8 m bluestone podium + perimeter stone balustrade + wide south ceremonial stairs w/ dragon ramp
    add_box(bm, uv, 0.0, 0.0, 0.00, 0.40, 34.4, 26.4, STONE, tile=2.5)
    add_box(bm, uv, 0.0, 0.0, 0.40, 1.40, 33.4, 25.4, STONE, tile=2.5)
    add_box(bm, uv, 0.0, 0.0, 1.40, 1.80, 34.0, 26.0, STONE, tile=2.5)
    for sx in (-1, 1):
        add_box(bm, uv, sx * 16.6, 0.0, 1.80, 2.75, 0.34, 25.4, STONE, tile=2.0)
    add_box(bm, uv, 0.0, 12.6, 1.80, 2.75, 33.6, 0.34, STONE, tile=2.0)
    for st in range(6):
        add_box(bm, uv, 0.0, -13.1 - st * 0.48, 0.0, 1.8 - st * 0.28, 7.6, 0.52, STONE, tile=1.8)
    add_box(bm, uv, 0.0, -14.4, 0.15, 1.72, 2.2, 2.8, STONE, tile=1.5)

    # 2. 1F grand vermilion colonnade (8x6 grid) + recessed core w/ Shanxi brick & full carved lattice doors
    xs1 = [-15.0 + i * (30.0 / 7.0) for i in range(8)]
    ys1 = [-11.0 + j * (22.0 / 5.0) for j in range(6)]
    for cx in xs1:
        for cy in ys1:
            if abs(cx) < 14.8 and abs(cy) < 10.8:
                continue
            add_box(bm, uv, cx, cy, 1.80, 2.15, 0.88, 0.88, STONE, tile=1.2)
            add_col(bm, uv, cx, cy, 2.15, 7.25, 0.28, RED, segs=10)
    add_box(bm, uv, 0.0, 0.0, 1.80, 7.20, 25.4, 17.0, BRICK, tile=2.5)
    for sy in (-8.58, 8.58):
        for bx in [-10.4, -6.2, -2.1, 2.1, 6.2, 10.4]:
            add_box(bm, uv, bx, sy, 1.90, 6.75, 3.45, 0.22, LATTICE, tile=3.0)

    # 1F dougong + sweeping concave lower eave (第一重檐)
    add_box(bm, uv, 0.0, 0.0, 7.20, 8.28, 31.2, 23.2, DOUGONG, tile=3.5)
    add_concave_skirt_eave(bm, uv, 26.8, 18.8, 35.4, 27.4, 9.20, 7.80, ROOF, GOLD, RED, steps=5)

    # 3. 2F iconic open viewing gallery veranda (二层悬梁吊柱回廊) + middle waist eave (第二重腰檐)
    add_box(bm, uv, 0.0, 0.0, 9.05, 9.55, 29.0, 21.0, RED, tile=2.2)
    # 2F wooden veranda balustrade around all 4 sides
    for sy in (-10.2, 10.2):
        add_box(bm, uv, 0.0, sy, 9.55, 10.65, 28.4, 0.22, RED, tile=1.5)
    for sx in (-14.2, 14.2):
        add_box(bm, uv, sx, 0.0, 9.55, 10.65, 0.22, 20.6, RED, tile=1.5)
    # 2F perimeter suspended columns + recessed lattice walls
    xs2 = [-13.6 + i * (27.2 / 7.0) for i in range(8)]
    ys2 = [-9.6 + j * (19.2 / 5.0) for j in range(6)]
    for cx in xs2:
        for cy in ys2:
            if abs(cx) < 13.4 and abs(cy) < 9.4:
                continue
            add_col(bm, uv, cx, cy, 9.55, 14.20, 0.22, RED, segs=10)
    add_box(bm, uv, 0.0, 0.0, 9.55, 14.15, 23.4, 15.2, RED, tile=2.4)
    for sy in (-7.68, 7.68):
        for bx in [-9.2, -4.6, 0.0, 4.6, 9.2]:
            add_box(bm, uv, bx, sy, 9.85, 13.55, 3.6, 0.18, LATTICE, tile=3.0)
    for sx in (-11.78, 11.78):
        for by in [-4.4, 0.0, 4.4]:
            add_box(bm, uv, sx, by, 9.85, 13.55, 0.18, 3.2, LATTICE, tile=3.0)

    # 2F middle waist eave (第二重腰檐)
    add_box(bm, uv, 0.0, 0.0, 14.10, 15.10, 28.4, 20.4, DOUGONG, tile=3.2)
    add_concave_skirt_eave(bm, uv, 24.4, 16.4, 32.8, 24.8, 15.95, 14.60, ROOF, GOLD, RED, steps=4)

    # 4. Top clerestory + 3rd-eave Grand Xieshan Roof reaching exact Z = 23.41 m
    add_box(bm, uv, 0.0, 0.0, 15.75, 16.95, 23.8, 15.6, DOUGONG, tile=3.0)
    add_xieshan_roof(bm, uv, 29.8, 20.4, 16.45, 21.93, ROOF, GOLD, RED, RED)

    # 5. Upright imperial plaques: 春秋楼 (2F upper) & 大义参天 (1F front, lowered clear of eave lip)
    add_box(bm, uv, 0.0, -10.35, 14.55, 16.15, 5.1, 0.22, RED, tile=1.0)
    add_sign_south(bm, uv, 0.0, -10.47, 15.35, 4.80, 1.44, PL_MAIN)
    add_box(bm, uv, 0.0, -11.78, 6.08, 7.42, 4.2, 0.22, RED, tile=1.0)
    add_sign_south(bm, uv, 0.0, -11.90, 6.75, 3.92, 1.20, PL_SUB)

    ngons = [f for f in bm.faces if len(f.verts) > 4]
    if ngons:
        bmesh.ops.triangulate(bm, faces=ngons)
    bmesh.ops.dissolve_degenerate(bm, dist=1e-4, edges=bm.edges)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(mesh)
    bm.free()

    bpy.context.view_layer.update()
    min_z = min(v.co.z for v in obj.data.vertices)
    if abs(min_z) > 1e-4:
        for v in obj.data.vertices:
            v.co.z -= min_z
        obj.data.update()
    max_z = max(v.co.z for v in obj.data.vertices)
    tris = sum(len(p.vertices) - 2 for p in obj.data.polygons)
    print(f"Chunqiu Pavilion built: verts={len(obj.data.vertices)} tris={tris} maxZ={max_z:.2f} dims={tuple(round(d,2) for d in obj.dimensions)}")

    bpy.ops.file.pack_all()
    if save_blend:
        os.makedirs(os.path.dirname(save_blend), exist_ok=True)
        bpy.ops.wm.save_as_mainfile(filepath=save_blend)
    os.makedirs(os.path.dirname(out_glb), exist_ok=True)
    bpy.ops.export_scene.gltf(
        filepath=out_glb,
        export_format="GLB",
        export_yup=True,
        export_apply=True,
        export_image_format="WEBP",
        export_image_quality=76,
        export_meshopt_compression_enable=False,
        export_normals=True,
        export_texcoords=True,
        export_materials="EXPORT",
    )
    print(f"Exported Chunqiu GLB: {out_glb} ({os.path.getsize(out_glb)} bytes)")


if __name__ == "__main__":
    a = parse_args()
    build_chunqiu(a.tex_dir, a.out, a.save_blend)
