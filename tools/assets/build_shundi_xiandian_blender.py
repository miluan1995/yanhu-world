#!/usr/bin/env python3
"""
Blender 5.3+ headless generator for 舜帝陵 · 献殿 (lm.shundi_xiandian, MIT).
Envelope matching district.js: ~18 x 12 x 11.2 m (5x3 bays, single-eave Xieshan).
Reuses .cache/tex_shundi PBR textures so the whole imperial courtyard matches 山门 & 正殿.
"""
import argparse
import math
import os
import sys
import bpy
import bmesh
from mathutils import Vector, Matrix

REPO_ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
DEFAULT_TEX = os.path.join(REPO_ROOT, ".cache", "tex_shundi")
DEFAULT_OUT = os.path.join(REPO_ROOT, "app", "public", "models", "landmarks", "shundi_xiandian.glb")


def parse_args():
    argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    ap = argparse.ArgumentParser()
    ap.add_argument("--tex-dir", default=DEFAULT_TEX)
    ap.add_argument("--out", default=DEFAULT_OUT)
    return ap.parse_args(argv)


def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def make_mat(name, tex_dir, prefix=None, base=(0.6, 0.6, 0.6, 1.0), rough=0.6, metal=0.0, exact_color=None):
    mat = bpy.data.materials.new(name=name)
    mat.diffuse_color = base
    nt = mat.node_tree
    bsdf = next(n for n in nt.nodes if n.type == "BSDF_PRINCIPLED")
    bsdf.inputs["Base Color"].default_value = base
    bsdf.inputs["Roughness"].default_value = rough
    bsdf.inputs["Metallic"].default_value = metal
    if exact_color:
        p = os.path.join(tex_dir, exact_color)
        if os.path.exists(p):
            img = bpy.data.images.load(p, check_existing=True)
            img.colorspace_settings.name = "sRGB"
            tn = nt.nodes.new("ShaderNodeTexImage")
            tn.image = img
            nt.links.new(tn.outputs["Color"], bsdf.inputs["Base Color"])
        return mat
    if not prefix:
        return mat
    for suffix, cs, slot in [("color", "sRGB", "color"), ("normal", "Non-Color", "normal"), ("orm", "Non-Color", "orm")]:
        p = os.path.join(tex_dir, f"{prefix}_{suffix}.png")
        if not os.path.exists(p):
            continue
        img = bpy.data.images.load(p, check_existing=True)
        img.colorspace_settings.name = cs
        tn = nt.nodes.new("ShaderNodeTexImage")
        tn.image = img
        if slot == "color":
            nt.links.new(tn.outputs["Color"], bsdf.inputs["Base Color"])
        elif slot == "normal":
            nm = nt.nodes.new("ShaderNodeNormalMap")
            nm.inputs["Strength"].default_value = 0.85
            nt.links.new(tn.outputs["Color"], nm.inputs["Color"])
            nt.links.new(nm.outputs["Normal"], bsdf.inputs["Normal"])
        elif slot == "orm":
            sep = nt.nodes.new("ShaderNodeSeparateColor")
            nt.links.new(tn.outputs["Color"], sep.inputs["Color"])
            nt.links.new(sep.outputs["Green"], bsdf.inputs["Roughness"])
            nt.links.new(sep.outputs["Blue"], bsdf.inputs["Metallic"])
    return mat


def box_uv(faces, uv_layer, tile=2.2):
    for f in faces:
        n = f.normal
        ax, ay, az = abs(n.x), abs(n.y), abs(n.z)
        for l in f.loops:
            c = l.vert.co
            if az >= ax and az >= ay:
                l[uv_layer].uv = (c.x / tile, c.y / tile)
            elif ax >= ay:
                l[uv_layer].uv = (c.y / tile, c.z / tile)
            else:
                l[uv_layer].uv = (c.x / tile, c.z / tile)


def add_box(bm, uv, cx, cy, z0, z1, sx, sy, mat_idx, tile=2.2):
    hx, hy = sx * 0.5, sy * 0.5
    pts = [
        Vector((cx - hx, cy - hy, z0)), Vector((cx + hx, cy - hy, z0)),
        Vector((cx + hx, cy + hy, z0)), Vector((cx - hx, cy + hy, z0)),
        Vector((cx - hx, cy - hy, z1)), Vector((cx + hx, cy - hy, z1)),
        Vector((cx + hx, cy + hy, z1)), Vector((cx - hx, cy + hy, z1)),
    ]
    vs = [bm.verts.new(p) for p in pts]
    faces = []
    for qi in [(0, 3, 2, 1), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)]:
        f = bm.faces.new(tuple(vs[i] for i in qi))
        f.material_index = mat_idx
        f.normal_update()
        faces.append(f)
    bmesh.ops.recalc_face_normals(bm, faces=faces)
    box_uv(faces, uv, tile=tile)


def add_col(bm, uv, cx, cy, z0, z1, r, mat_idx, segs=10):
    mat = Matrix.Translation((cx, cy, 0.5 * (z0 + z1)))
    res = bmesh.ops.create_cone(bm, cap_ends=True, cap_tris=True, segments=segs, radius1=r, radius2=r * 0.94, depth=z1 - z0, matrix=mat)
    faces = list({f for v in res["verts"] for f in v.link_faces})
    for f in faces:
        f.material_index = mat_idx
        f.smooth = abs(f.normal.z) < 0.7
    bmesh.ops.recalc_face_normals(bm, faces=faces)
    for f in faces:
        for l in f.loops:
            c = l.vert.co
            ang = math.atan2(c.y - cy, c.x - cx)
            l[uv].uv = ((ang + math.pi) / (2.0 * math.pi), (c.z - z0) / 3.0)


def add_lantern(bm, uv, cx, cy, z_top, mat_lantern, mat_trim):
    add_box(bm, uv, cx, cy, z_top - 0.50, z_top, 0.05, 0.05, mat_trim, tile=0.5)
    add_col(bm, uv, cx, cy, z_top - 0.56, z_top - 0.49, 0.14, mat_trim, segs=8)
    add_col(bm, uv, cx, cy, z_top - 1.12, z_top - 1.05, 0.12, mat_trim, segs=8)
    mat = Matrix.Translation((cx, cy, z_top - 0.80)) @ Matrix.Diagonal((0.26, 0.26, 0.30, 1.0))
    res = bmesh.ops.create_uvsphere(bm, u_segments=8, v_segments=5, radius=1.0, matrix=mat)
    for f in {ff for v in res["verts"] for ff in v.link_faces}:
        f.material_index = mat_lantern
        f.smooth = True
        for l in f.loops:
            l[uv].uv = (0.5, 0.5)


def add_sign_south(bm, uv, cx, cy, cz, w, h, mat_idx):
    hw, hh = w * 0.5, h * 0.5
    vs = [bm.verts.new((cx - hw, cy, cz - hh)), bm.verts.new((cx + hw, cy, cz - hh)), bm.verts.new((cx + hw, cy, cz + hh)), bm.verts.new((cx - hw, cy, cz + hh))]
    f = bm.faces.new(vs)
    f.material_index = mat_idx
    for l, t in zip(f.loops, [(0, 0), (1, 0), (1, 1), (0, 1)]):
        l[uv].uv = t
    f.normal_update()


def add_xieshan_roof(bm, uv, base_w, base_d, z_eave, z_ridge, mat_roof, mat_trim, mat_wood, mat_soffit):
    ridge_hw = base_w * 0.34
    steps = 5
    for sy in (-1, 1):
        prev_row = None
        for i in range(steps + 1):
            t = i / steps
            y = sy * (base_d * 0.5) * t
            z = z_ridge - (z_ridge - z_eave) * (t ** 0.72)
            half_x = ridge_hw + (base_w * 0.5 - ridge_hw) * (t ** 0.92)
            n_x = 8
            row = [bm.verts.new((((j / n_x) * 2.0 - 1.0) * half_x, y, z + 0.52 * (t ** 1.8) * (abs((j / n_x) * 2.0 - 1.0) ** 3.0))) for j in range(n_x + 1)]
            if prev_row is not None:
                mat_i = mat_trim if i == steps else mat_roof
                for j in range(n_x):
                    quad = (prev_row[j], row[j], row[j + 1], prev_row[j + 1]) if sy < 0 else (prev_row[j + 1], row[j + 1], row[j], prev_row[j])
                    f = bm.faces.new(quad)
                    f.material_index = mat_i
                    for l, t_uv in zip(f.loops, [(j * 0.6, i * 0.5), (j * 0.6, (i + 1) * 0.5), ((j + 1) * 0.6, (i + 1) * 0.5), ((j + 1) * 0.6, i * 0.5)]):
                        l[uv].uv = t_uv
            prev_row = row
    z_gable = z_eave + (z_ridge - z_eave) * 0.42
    for sx in (-1, 1):
        gx = sx * ridge_hw
        gv = [bm.verts.new((gx, -base_d * 0.24, z_gable)), bm.verts.new((gx, base_d * 0.24, z_gable)), bm.verts.new((gx, 0.0, z_ridge - 0.12))]
        fg = bm.faces.new(gv if sx > 0 else list(reversed(gv)))
        fg.material_index = mat_wood
        for l in fg.loops:
            l[uv].uv = (l.vert.co.y / 2.6, l.vert.co.z / 2.6)
        prev_r = None
        for i in range(steps + 1):
            t = i / steps
            x = sx * (ridge_hw + (base_w * 0.5 - ridge_hw) * t)
            z = z_gable - (z_gable - z_eave) * (t ** 0.78)
            half_y = base_d * 0.24 + (base_d * 0.5 - base_d * 0.24) * t
            row = [bm.verts.new((x, ((j / 6.0) * 2.0 - 1.0) * half_y, z + 0.52 * (t ** 1.8) * (abs((j / 6.0) * 2.0 - 1.0) ** 3.0))) for j in range(7)]
            if prev_r is not None:
                mat_i = mat_trim if i == steps else mat_roof
                for j in range(6):
                    quad = (prev_r[j], row[j], row[j + 1], prev_r[j + 1]) if sx > 0 else (prev_r[j + 1], row[j + 1], row[j], prev_r[j])
                    f = bm.faces.new(quad)
                    f.material_index = mat_i
                    for l in f.loops:
                        l[uv].uv = (l.vert.co.y / 2.2, l.vert.co.x / 2.2)
            prev_r = row
    add_box(bm, uv, 0.0, 0.0, z_eave - 0.14, z_eave + 0.02, base_w - 0.4, base_d - 0.4, mat_soffit, tile=2.4)
    add_box(bm, uv, 0.0, 0.0, z_ridge - 0.06, z_ridge + 0.42, ridge_hw * 2.06, 0.50, mat_trim, tile=1.4)
    for sx in (-1, 1):
        add_box(bm, uv, sx * (ridge_hw + 0.12), 0.0, z_ridge + 0.08, z_ridge + 1.05, 0.56, 0.46, mat_trim, tile=1.0)


def build_xiandian(tex_dir, out_glb):
    clear_scene()
    mesh = bpy.data.meshes.new("shundi_xiandian_mesh")
    obj = bpy.data.objects.new("shundi_xiandian", mesh)
    bpy.context.collection.objects.link(obj)
    mats = [
        make_mat("sd_bluestone", tex_dir, "sd_bluestone", (0.56, 0.54, 0.50, 1), 0.80, 0.0),
        make_mat("sd_brick", tex_dir, "sd_brick", (0.40, 0.40, 0.39, 1), 0.84, 0.0),
        make_mat("sd_vermilion", tex_dir, "sd_vermilion", (0.54, 0.12, 0.09, 1), 0.46, 0.0),
        make_mat("sd_glaze_yellow", tex_dir, "sd_glaze_yellow", (0.72, 0.50, 0.12, 1), 0.25, 0.14),
        make_mat("sd_glaze_green", tex_dir, "sd_glaze_green", (0.14, 0.40, 0.26, 1), 0.25, 0.12),
        make_mat("sd_dougong", tex_dir, "sd_dougong", (0.14, 0.38, 0.32, 1), 0.54, 0.14),
        make_mat("sd_lattice", tex_dir, "sd_lattice", (0.70, 0.52, 0.32, 1), 0.58, 0.0),
        make_mat("sd_lantern", tex_dir, None, (0.86, 0.18, 0.10, 1), 0.40, 0.0),
        make_mat("sd_plaque_xiandian", tex_dir, None, (0.08, 0.14, 0.28, 1), 0.34, 0.16, "sd_plaque_xiandian_color.png"),
    ]
    for m in mats:
        obj.data.materials.append(m)
    STONE, BRICK, RED, YELLOW, GREEN, DOUGONG, LATTICE, LANTERN, PLAQUE = range(9)
    bm = bmesh.new()
    uv = bm.loops.layers.uv.new("UVMap")

    # Podium w/ buried skirt down to -0.8 m
    add_box(bm, uv, 0.0, 0.0, -0.80, 1.10, 18.4, 12.2, STONE, tile=2.4)
    for st in range(5):
        add_box(bm, uv, 0.0, -6.3 - st * 0.45, -0.40, 1.10 - st * 0.22, 6.4, 0.50, STONE, tile=1.8)
    for sx in (-1, 1):
        add_box(bm, uv, sx * 3.4, -7.25, -0.40, 1.40, 0.38, 2.5, STONE, tile=1.2)

    # 14 perimeter vermilion veranda columns (6 E-W x 3 N-S edges)
    xs = [-7.8 + i * (15.6 / 5.0) for i in range(6)]
    for cx in xs:
        for cy in (-4.9, 4.9):
            add_box(bm, uv, cx, cy, 1.10, 1.42, 0.78, 0.78, STONE, tile=1.2)
            add_col(bm, uv, cx, cy, 1.42, 5.75, 0.26, RED, segs=10)
    for sx in (-7.8, 7.8):
        add_box(bm, uv, sx, 0.0, 1.10, 1.42, 0.78, 0.78, STONE, tile=1.2)
        add_col(bm, uv, sx, 0.0, 1.42, 5.75, 0.26, RED, segs=10)

    # Recessed 5-bay core w/ brick flanks & warm lattice doors
    add_box(bm, uv, 0.0, 0.0, 1.10, 5.70, 14.4, 8.2, BRICK, tile=2.2)
    for sy in (-4.16, 4.16):
        for bx in (-4.8, -2.4, 0.0, 2.4, 4.8):
            add_box(bm, uv, bx, sy, 1.20, 5.20, 2.1, 0.16, LATTICE, tile=2.8)

    # Qing painted dougong + concave single-eave Xieshan roof
    add_box(bm, uv, 0.0, 0.0, 5.70, 6.50, 16.4, 10.2, DOUGONG, tile=3.0)
    add_xieshan_roof(bm, uv, 20.6, 14.2, 6.18, 9.85, YELLOW, GREEN, RED, RED)

    # Hanging red palace lanterns + proud plaque
    for lx in (-4.6, 4.6):
        add_lantern(bm, uv, lx, -5.6, 5.85, LANTERN, YELLOW)
    add_box(bm, uv, 0.0, -5.18, 4.55, 5.75, 3.65, 0.20, RED, tile=1.0)
    add_sign_south(bm, uv, 0.0, -5.30, 5.15, 3.40, 1.12, PLAQUE)

    ngons = [f for f in bm.faces if len(f.verts) > 4]
    if ngons:
        bmesh.ops.triangulate(bm, faces=ngons)
    bmesh.ops.dissolve_degenerate(bm, dist=1e-4, edges=bm.edges)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(mesh)
    bm.free()

    bpy.context.view_layer.update()
    tris = sum(len(p.vertices) - 2 for p in obj.data.polygons)
    print(f"Shundi Xiandian built: verts={len(obj.data.vertices)} tris={tris} dims={tuple(round(d, 2) for d in obj.dimensions)}")
    bpy.ops.file.pack_all()
    os.makedirs(os.path.dirname(out_glb), exist_ok=True)
    bpy.ops.export_scene.gltf(
        filepath=out_glb, export_format="GLB", export_yup=True, export_apply=True,
        export_image_format="WEBP", export_image_quality=76, export_meshopt_compression_enable=False,
        export_normals=True, export_texcoords=True, export_materials="EXPORT",
    )
    print(f"Exported Shundi Xiandian GLB: {out_glb} ({os.path.getsize(out_glb)} bytes)")


if __name__ == "__main__":
    a = parse_args()
    build_xiandian(a.tex_dir, a.out)
