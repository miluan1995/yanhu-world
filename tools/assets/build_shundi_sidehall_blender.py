#!/usr/bin/env python3
"""
Blender 5.3+ headless generator for 舜帝陵 · 配殿通用精模 (lm.shundi_sidehall, MIT).
Reused for 过殿, 享厅, 戏台, 卷棚, and 寝宫 (scaled per footprint in district.js).
Envelope: 14.6 x 9.6 x 9.2 m, buried skirt to z = -0.8 m.
Reuses .cache/tex_shundi PBR textures.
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
DEFAULT_OUT = os.path.join(REPO_ROOT, "app", "public", "models", "landmarks", "shundi_sidehall.glb")


def parse_args():
    argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    ap = argparse.ArgumentParser()
    ap.add_argument("--tex-dir", default=DEFAULT_TEX)
    ap.add_argument("--out", default=DEFAULT_OUT)
    return ap.parse_args(argv)


def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def make_mat(name, tex_dir, prefix=None, base=(0.6, 0.6, 0.6, 1.0), rough=0.6, metal=0.0):
    mat = bpy.data.materials.new(name=name)
    mat.diffuse_color = base
    nt = mat.node_tree
    bsdf = next(n for n in nt.nodes if n.type == "BSDF_PRINCIPLED")
    bsdf.inputs["Base Color"].default_value = base
    bsdf.inputs["Roughness"].default_value = rough
    bsdf.inputs["Metallic"].default_value = metal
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


def add_col(bm, uv, cx, cy, z0, z1, r, mat_idx, segs=8):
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
            l[uv].uv = ((math.atan2(c.y - cy, c.x - cx) + math.pi) / (2.0 * math.pi), (c.z - z0) / 3.0)


def add_lantern(bm, uv, cx, cy, z_top, mat_lantern, mat_trim):
    add_box(bm, uv, cx, cy, z_top - 0.44, z_top, 0.04, 0.04, mat_trim, tile=0.5)
    mat = Matrix.Translation((cx, cy, z_top - 0.70)) @ Matrix.Diagonal((0.22, 0.22, 0.26, 1.0))
    res = bmesh.ops.create_uvsphere(bm, u_segments=8, v_segments=5, radius=1.0, matrix=mat)
    for f in {ff for v in res["verts"] for ff in v.link_faces}:
        f.material_index = mat_lantern
        f.smooth = True
        for l in f.loops:
            l[uv].uv = (0.5, 0.5)


def add_xieshan_roof(bm, uv, base_w, base_d, z_eave, z_ridge, mat_roof, mat_trim, mat_wood, mat_soffit):
    ridge_hw = base_w * 0.36
    steps = 4
    for sy in (-1, 1):
        prev_row = None
        for i in range(steps + 1):
            t = i / steps
            y = sy * (base_d * 0.5) * t
            z = z_ridge - (z_ridge - z_eave) * (t ** 0.74)
            half_x = ridge_hw + (base_w * 0.5 - ridge_hw) * (t ** 0.92)
            row = [bm.verts.new((((j / 6.0) * 2.0 - 1.0) * half_x, y, z + 0.42 * (t ** 1.8) * (abs((j / 6.0) * 2.0 - 1.0) ** 3.0))) for j in range(7)]
            if prev_row is not None:
                mat_i = mat_trim if i == steps else mat_roof
                for j in range(6):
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
            l[uv].uv = (l.vert.co.y / 2.4, l.vert.co.z / 2.4)
        prev_r = None
        for i in range(steps + 1):
            t = i / steps
            x = sx * (ridge_hw + (base_w * 0.5 - ridge_hw) * t)
            z = z_gable - (z_gable - z_eave) * (t ** 0.78)
            half_y = base_d * 0.24 + (base_d * 0.5 - base_d * 0.24) * t
            row = [bm.verts.new((x, ((j / 4.0) * 2.0 - 1.0) * half_y, z + 0.42 * (t ** 1.8) * (abs((j / 4.0) * 2.0 - 1.0) ** 3.0))) for j in range(5)]
            if prev_r is not None:
                mat_i = mat_trim if i == steps else mat_roof
                for j in range(4):
                    quad = (prev_r[j], row[j], row[j + 1], prev_r[j + 1]) if sx > 0 else (prev_r[j + 1], row[j + 1], row[j], prev_r[j])
                    f = bm.faces.new(quad)
                    f.material_index = mat_i
                    for l in f.loops:
                        l[uv].uv = (l.vert.co.y / 2.0, l.vert.co.x / 2.0)
            prev_r = row
    add_box(bm, uv, 0.0, 0.0, z_eave - 0.14, z_eave + 0.02, base_w - 0.4, base_d - 0.4, mat_soffit, tile=2.2)
    add_box(bm, uv, 0.0, 0.0, z_ridge - 0.06, z_ridge + 0.36, ridge_hw * 2.06, 0.44, mat_trim, tile=1.4)
    for sx in (-1, 1):
        add_box(bm, uv, sx * (ridge_hw + 0.10), 0.0, z_ridge + 0.06, z_ridge + 0.86, 0.48, 0.40, mat_trim, tile=0.9)


def build_sidehall(tex_dir, out_glb):
    clear_scene()
    mesh = bpy.data.meshes.new("shundi_sidehall_mesh")
    obj = bpy.data.objects.new("shundi_sidehall", mesh)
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
    ]
    for m in mats:
        obj.data.materials.append(m)
    STONE, BRICK, RED, YELLOW, GREEN, DOUGONG, LATTICE, LANTERN = range(8)
    bm = bmesh.new()
    uv = bm.loops.layers.uv.new("UVMap")

    # Podium (buried skirt to -0.8 m) + front steps
    add_box(bm, uv, 0.0, 0.0, -0.80, 0.85, 14.8, 9.8, STONE, tile=2.2)
    for st in range(4):
        add_box(bm, uv, 0.0, -5.1 - st * 0.42, -0.40, 0.85 - st * 0.20, 4.8, 0.46, STONE, tile=1.6)
    # 12 perimeter veranda columns
    for cx in (-6.6, -2.2, 2.2, 6.6):
        for cy in (-4.1, 4.1):
            add_box(bm, uv, cx, cy, 0.85, 1.15, 0.68, 0.68, STONE, tile=1.0)
            add_col(bm, uv, cx, cy, 1.15, 5.00, 0.23, RED, segs=8)
    for sx in (-6.6, 6.6):
        add_box(bm, uv, sx, 0.0, 0.85, 1.15, 0.68, 0.68, STONE, tile=1.0)
        add_col(bm, uv, sx, 0.0, 1.15, 5.00, 0.23, RED, segs=8)
    # Recessed core + warm lattice doors
    add_box(bm, uv, 0.0, 0.0, 0.85, 4.95, 11.4, 6.6, BRICK, tile=2.2)
    for sy in (-3.36, 3.36):
        for bx in (-3.6, 0.0, 3.6):
            add_box(bm, uv, bx, sy, 0.95, 4.45, 2.6, 0.16, LATTICE, tile=2.6)
    # Dougong + Xieshan glazed roof
    add_box(bm, uv, 0.0, 0.0, 4.95, 5.65, 13.6, 8.6, DOUGONG, tile=2.8)
    add_xieshan_roof(bm, uv, 16.8, 11.4, 5.38, 8.45, YELLOW, GREEN, RED, RED)
    # Hanging lanterns
    for lx in (-4.2, 4.2):
        add_lantern(bm, uv, lx, -4.5, 5.20, LANTERN, YELLOW)

    ngons = [f for f in bm.faces if len(f.verts) > 4]
    if ngons:
        bmesh.ops.triangulate(bm, faces=ngons)
    bmesh.ops.dissolve_degenerate(bm, dist=1e-4, edges=bm.edges)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(mesh)
    bm.free()

    bpy.context.view_layer.update()
    tris = sum(len(p.vertices) - 2 for p in obj.data.polygons)
    print(f"Shundi Sidehall built: verts={len(obj.data.vertices)} tris={tris} dims={tuple(round(d, 2) for d in obj.dimensions)}")
    bpy.ops.file.pack_all()
    os.makedirs(os.path.dirname(out_glb), exist_ok=True)
    bpy.ops.export_scene.gltf(
        filepath=out_glb, export_format="GLB", export_yup=True, export_apply=True,
        export_image_format="WEBP", export_image_quality=76, export_meshopt_compression_enable=False,
        export_normals=True, export_texcoords=True, export_materials="EXPORT",
    )
    print(f"Exported Shundi Sidehall GLB: {out_glb} ({os.path.getsize(out_glb)} bytes)")


if __name__ == "__main__":
    a = parse_args()
    build_sidehall(a.tex_dir, a.out)
