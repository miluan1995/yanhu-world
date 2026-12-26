#!/usr/bin/env python3
"""
Blender 5.3+ headless generator for 池神庙 · 中禁门 (lm.chishen_zhongjinmen, MIT).
Envelope matching saltlake.js: ~16.4 x 9.6 x 12.2 m, buried skirt to -2.0 m (卧云岗 slope).
Reuses .cache/tex_chishen PBR textures (grey brick bastion, arched tunnel gateway,
upper 3-bay gatehouse, Jin-nan 筒板布瓦 + 黄绿蓝琉璃剪边 Xieshan roof, 中禁门 plaque).
"""
import argparse
import math
import os
import sys
import bpy
import bmesh
from mathutils import Vector, Matrix

REPO_ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
DEFAULT_TEX = os.path.join(REPO_ROOT, ".cache", "tex_chishen")
DEFAULT_OUT = os.path.join(REPO_ROOT, "app", "public", "models", "landmarks", "chishen_zhongjinmen.glb")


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
    add_box(bm, uv, cx, cy, z_top - 0.45, z_top, 0.05, 0.05, mat_trim, tile=0.5)
    add_col(bm, uv, cx, cy, z_top - 0.52, z_top - 0.45, 0.14, mat_trim, segs=8)
    add_col(bm, uv, cx, cy, z_top - 1.06, z_top - 0.99, 0.12, mat_trim, segs=8)
    mat = Matrix.Translation((cx, cy, z_top - 0.75)) @ Matrix.Diagonal((0.25, 0.25, 0.28, 1.0))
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


def add_xieshan_roof(bm, uv, base_w, base_d, z_eave, z_ridge, mat_roof, mat_trim, mat_gold, mat_wood, mat_soffit):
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
            row = [bm.verts.new((((j / n_x) * 2.0 - 1.0) * half_x, y, z + 0.48 * (t ** 1.8) * (abs((j / n_x) * 2.0 - 1.0) ** 3.0))) for j in range(n_x + 1)]
            if prev_row is not None:
                mat_i = mat_trim if i == steps else mat_roof
                for j in range(n_x):
                    quad = (prev_row[j], row[j], row[j + 1], prev_row[j + 1]) if sy < 0 else (prev_row[j + 1], row[j + 1], row[j], prev_row[j])
                    f = bm.faces.new(quad)
                    f.material_index = mat_i
                    v0 = 0.0 if mat_i == mat_trim else i * 0.5
                    v1 = 0.98 if mat_i == mat_trim else (i + 1) * 0.5
                    for l, t_uv in zip(f.loops, [(j * 0.65, v0), (j * 0.65, v1), ((j + 1) * 0.65, v1), ((j + 1) * 0.65, v0)]):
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
            row = [bm.verts.new((x, ((j / 6.0) * 2.0 - 1.0) * half_y, z + 0.48 * (t ** 1.8) * (abs((j / 6.0) * 2.0 - 1.0) ** 3.0))) for j in range(7)]
            if prev_r is not None:
                mat_i = mat_trim if i == steps else mat_roof
                for j in range(6):
                    quad = (prev_r[j], row[j], row[j + 1], prev_r[j + 1]) if sx > 0 else (prev_r[j + 1], row[j + 1], row[j], prev_r[j])
                    f = bm.faces.new(quad)
                    f.material_index = mat_i
                    for l in f.loops:
                        l[uv].uv = (l.vert.co.y / 2.0, l.vert.co.x / 2.0)
            prev_r = row
    add_box(bm, uv, 0.0, 0.0, z_eave - 0.14, z_eave + 0.02, base_w - 0.4, base_d - 0.4, mat_soffit, tile=2.2)
    add_box(bm, uv, 0.0, 0.0, z_ridge - 0.06, z_ridge + 0.42, ridge_hw * 2.08, 0.48, mat_gold, tile=1.4)
    for sx in (-1, 1):
        add_box(bm, uv, sx * (ridge_hw + 0.12), 0.0, z_ridge + 0.08, z_ridge + 1.02, 0.56, 0.46, mat_gold, tile=0.9)


def build_zhongjinmen(tex_dir, out_glb):
    clear_scene()
    mesh = bpy.data.meshes.new("chishen_zhongjinmen_mesh")
    obj = bpy.data.objects.new("chishen_zhongjinmen", mesh)
    bpy.context.collection.objects.link(obj)
    mats = [
        make_mat("cs_bluestone", tex_dir, "cs_bluestone", (0.55, 0.54, 0.51, 1), 0.80, 0.0),
        make_mat("cs_brick", tex_dir, "cs_brick", (0.42, 0.42, 0.41, 1), 0.84, 0.0),
        make_mat("cs_vermilion", tex_dir, "cs_vermilion", (0.51, 0.13, 0.10, 1), 0.46, 0.0),
        make_mat("cs_tile_grey", tex_dir, "cs_tile_grey", (0.28, 0.30, 0.32, 1), 0.55, 0.0),
        make_mat("cs_glaze_trim", tex_dir, "cs_glaze_trim", (0.16, 0.42, 0.45, 1), 0.24, 0.16),
        make_mat("cs_glaze_gold", tex_dir, "cs_glaze_gold", (0.76, 0.55, 0.14, 1), 0.24, 0.16),
        make_mat("cs_dougong", tex_dir, "cs_dougong", (0.16, 0.38, 0.48, 1), 0.54, 0.14),
        make_mat("cs_lattice", tex_dir, "cs_lattice", (0.70, 0.52, 0.32, 1), 0.58, 0.0),
        make_mat("cs_lantern", tex_dir, None, (0.86, 0.18, 0.10, 1), 0.40, 0.0),
        make_mat("cs_plaque_zhongjinmen", tex_dir, None, (0.08, 0.14, 0.28, 1), 0.34, 0.16, "cs_plaque_zhongjinmen_color.png"),
    ]
    for m in mats:
        obj.data.materials.append(m)
    STONE, BRICK, RED, TILE, TRIM, GOLD, DOUGONG, LATTICE, LANTERN, PLAQUE = range(10)
    bm = bmesh.new()
    uv = bm.loops.layers.uv.new("UVMap")

    # Bastion platform w/ buried slope skirt (-2.0 m -> 4.6 m) & central arched gateway frame
    add_box(bm, uv, -5.0, 0.0, -2.00, 4.60, 6.2, 9.2, BRICK, tile=2.4)
    add_box(bm, uv, 5.0, 0.0, -2.00, 4.60, 6.2, 9.2, BRICK, tile=2.4)
    add_box(bm, uv, 0.0, 0.0, 3.60, 4.60, 3.8, 9.2, BRICK, tile=2.4)
    # Stone cornice + crenellated parapet walls around bastion top
    add_box(bm, uv, 0.0, 0.0, 4.45, 4.78, 16.6, 9.6, STONE, tile=2.2)
    for sx in (-1, 1):
        for cx in range(-7, 8, 2):
            add_box(bm, uv, float(cx), sx * 4.55, 4.78, 5.55, 1.15, 0.42, BRICK, tile=1.6)
    # Recessed dark timber gate leaves & bluestone gateway arch surround
    for sy in (-4.62, 4.62):
        add_box(bm, uv, 0.0, sy, 0.0, 3.85, 4.5, 0.22, STONE, tile=1.8)
    add_box(bm, uv, 0.0, -0.8, 0.0, 3.55, 3.6, 0.24, RED, tile=2.0)

    # Upper 3-bay vermilion gatehouse w/ lattice doors
    add_box(bm, uv, 0.0, 0.0, 4.78, 8.20, 12.2, 6.8, RED, tile=2.2)
    for sy in (-3.45, 3.45):
        for bx in (-3.2, 0.0, 3.2):
            add_box(bm, uv, bx, sy, 5.00, 7.65, 2.4, 0.16, LATTICE, tile=2.6)
    for cx in (-5.8, -1.9, 1.9, 5.8):
        add_col(bm, uv, cx, -3.55, 4.78, 8.25, 0.24, RED, segs=10)
        add_col(bm, uv, cx, 3.55, 4.78, 8.25, 0.24, RED, segs=10)

    # Qing painted dougong + concave Xieshan roof (筒板布瓦 + 黄绿蓝琉璃剪边)
    add_box(bm, uv, 0.0, 0.0, 8.15, 8.90, 13.0, 7.6, DOUGONG, tile=3.0)
    add_xieshan_roof(bm, uv, 16.4, 10.6, 8.60, 11.75, TILE, TRIM, GOLD, RED, RED)

    # Hanging palace lanterns + proud plaque 中禁门 facing South (-Y toward Salt Lake)
    for lx in (-4.4, 4.4):
        add_lantern(bm, uv, lx, -4.3, 8.35, LANTERN, GOLD)
    add_box(bm, uv, 0.0, -4.74, 3.65, 4.75, 3.7, 0.20, RED, tile=1.0)
    add_sign_south(bm, uv, 0.0, -4.86, 4.20, 3.45, 1.05, PLAQUE)

    ngons = [f for f in bm.faces if len(f.verts) > 4]
    if ngons:
        bmesh.ops.triangulate(bm, faces=ngons)
    bmesh.ops.dissolve_degenerate(bm, dist=1e-4, edges=bm.edges)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(mesh)
    bm.free()

    bpy.context.view_layer.update()
    tris = sum(len(p.vertices) - 2 for p in obj.data.polygons)
    print(f"Chishen Zhongjinmen built: verts={len(obj.data.vertices)} tris={tris} dims={tuple(round(d, 2) for d in obj.dimensions)}")
    bpy.ops.file.pack_all()
    os.makedirs(os.path.dirname(out_glb), exist_ok=True)
    bpy.ops.export_scene.gltf(
        filepath=out_glb, export_format="GLB", export_yup=True, export_apply=True,
        export_image_format="WEBP", export_image_quality=76, export_meshopt_compression_enable=False,
        export_normals=True, export_texcoords=True, export_materials="EXPORT",
    )
    print(f"Exported Chishen Zhongjinmen GLB: {out_glb} ({os.path.getsize(out_glb)} bytes)")


if __name__ == "__main__":
    a = parse_args()
    build_zhongjinmen(a.tex_dir, a.out)
