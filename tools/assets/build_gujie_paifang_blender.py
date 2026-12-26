#!/usr/bin/env python3
"""
Blender 5.3+ headless generator for 盬街四柱三楼青砖琉璃牌楼 (gujie_paifang.glb, MIT).
Features:
  - Envelope: W = 14.4 m (E-W), D = 3.8 m (N-S), H = 11.8 m; buried plinth skirt to z = -0.50 m
  - 4 carved bluestone drum plinths (抱鼓石) with wide central clearance (5.6 m wide x 5.2 m tall)
  - 4 tall vermilion pillars + double carved cross-lintels (额枋) + grey-brick flanking wing bases
  - Staggered 三楼 concave upturned Xieshan roofs (center high + two side pavilions lower, offset soffits)
  - Painted Qing dougong bands, smooth hip ridges, Chiwen finials
  - 4 hanging red palace lanterns + double-sided upright 「盬街」 plaques (South -Y and North +Y)
"""
import argparse
import math
import os
import sys
import bpy
import bmesh
from mathutils import Vector, Matrix

REPO_ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
DEFAULT_TEX = os.path.join(REPO_ROOT, ".cache", "tex_gujie")
DEFAULT_OUT = os.path.join(REPO_ROOT, "app", "public", "models", "landmarks", "gujie_paifang.glb")


def parse_args():
    argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    ap = argparse.ArgumentParser()
    ap.add_argument("--tex-dir", default=DEFAULT_TEX)
    ap.add_argument("--out", default=DEFAULT_OUT)
    ap.add_argument("--save-blend", default="")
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


def box_uv(faces, uv_layer, tile=2.0):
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


def add_box(bm, uv, cx, cy, z0, z1, sx, sy, mat_idx, tile=2.0):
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


def add_col(bm, uv, cx, cy, z0, z1, r, mat_idx, segs=12):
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


def add_drum_stone(bm, uv, cx, cy, z0, r, thick, mat_idx):
    mat = Matrix.Translation((cx, cy, z0 + r)) @ Matrix.Rotation(math.pi * 0.5, 4, "Y")
    res = bmesh.ops.create_cone(bm, cap_ends=True, cap_tris=True, segments=14, radius1=r, radius2=r, depth=thick, matrix=mat)
    faces = list({f for v in res["verts"] for f in v.link_faces})
    for f in faces:
        f.material_index = mat_idx
        f.smooth = abs(f.normal.x) < 0.7
    box_uv(faces, uv, tile=1.5)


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


def add_sign_face(bm, uv, cx, cy, cz, w, h, mat_idx, north=False):
    hw, hh = w * 0.5, h * 0.5
    if not north:
        vs = [
            bm.verts.new((cx - hw, cy, cz - hh)),
            bm.verts.new((cx + hw, cy, cz - hh)),
            bm.verts.new((cx + hw, cy, cz + hh)),
            bm.verts.new((cx - hw, cy, cz + hh)),
        ]
    else:
        vs = [
            bm.verts.new((cx + hw, cy, cz - hh)),
            bm.verts.new((cx - hw, cy, cz - hh)),
            bm.verts.new((cx - hw, cy, cz + hh)),
            bm.verts.new((cx + hw, cy, cz + hh)),
        ]
    f = bm.faces.new(vs)
    f.material_index = mat_idx
    for l, t in zip(f.loops, [(0, 0), (1, 0), (1, 1), (0, 1)]):
        l[uv].uv = t
    f.normal_update()


def add_xieshan_pavilion(bm, uv, ox, oy, base_w, base_d, z_eave, z_ridge, mat_roof, mat_trim, mat_wood, mat_soffit):
    ridge_hw = base_w * 0.34
    steps = 5
    for sy in (-1, 1):
        prev_row = None
        for i in range(steps + 1):
            t = i / steps
            y = oy + sy * (base_d * 0.5) * t
            z = z_ridge - (z_ridge - z_eave) * (t ** 0.72)
            half_x = ridge_hw + (base_w * 0.5 - ridge_hw) * (t ** 0.92)
            n_x = 8
            row = []
            for j in range(n_x + 1):
                fx = (j / n_x) * 2.0 - 1.0
                px = ox + fx * half_x
                kick = 0.42 * (t ** 1.8) * (abs(fx) ** 3.0)
                row.append(bm.verts.new((px, y, z + kick)))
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
        gx = ox + sx * ridge_hw
        gv = [bm.verts.new((gx, oy - base_d * 0.24, z_gable)), bm.verts.new((gx, oy + base_d * 0.24, z_gable)), bm.verts.new((gx, oy, z_ridge - 0.12))]
        fg = bm.faces.new(gv if sx > 0 else list(reversed(gv)))
        fg.material_index = mat_wood
        for l in fg.loops:
            l[uv].uv = ((l.vert.co.y - oy) / 2.2, l.vert.co.z / 2.2)
        prev_r = None
        for i in range(steps + 1):
            t = i / steps
            x = ox + sx * (ridge_hw + (base_w * 0.5 - ridge_hw) * t)
            z = z_gable - (z_gable - z_eave) * (t ** 0.78)
            half_y = base_d * 0.24 + (base_d * 0.5 - base_d * 0.24) * t
            row = []
            for j in range(5):
                fy = (j / 4.0) * 2.0 - 1.0
                kick = 0.42 * (t ** 1.8) * (abs(fy) ** 3.0)
                row.append(bm.verts.new((x, oy + fy * half_y, z + kick)))
            if prev_r is not None:
                mat_i = mat_trim if i == steps else mat_roof
                for j in range(4):
                    quad = (prev_r[j], row[j], row[j + 1], prev_r[j + 1]) if sx > 0 else (prev_r[j + 1], row[j + 1], row[j], prev_r[j])
                    f = bm.faces.new(quad)
                    f.material_index = mat_i
                    for l in f.loops:
                        l[uv].uv = ((l.vert.co.y - oy) / 2.0, (l.vert.co.x - ox) / 2.0)
            prev_r = row

    # Offset soffit closing deck (zero coplanar z-fighting)
    add_box(bm, uv, ox, oy, z_eave - 0.14, z_eave + 0.02, base_w - 0.4, base_d - 0.4, mat_soffit, tile=2.0)
    # Ridge & Chiwen finials
    add_box(bm, uv, ox, oy, z_ridge - 0.06, z_ridge + 0.36, ridge_hw * 2.08, 0.42, mat_trim, tile=1.2)
    for sx in (-1, 1):
        add_box(bm, uv, ox + sx * (ridge_hw + 0.10), oy, z_ridge + 0.06, z_ridge + 0.88, 0.48, 0.40, mat_trim, tile=0.8)


def build_paifang(tex_dir, out_glb, save_blend=""):
    clear_scene()
    mesh = bpy.data.meshes.new("gujie_paifang_mesh")
    obj = bpy.data.objects.new("gujie_paifang", mesh)
    bpy.context.collection.objects.link(obj)

    mats = [
        make_mat("gj_bluestone", tex_dir, "gj_bluestone", (0.56, 0.55, 0.52, 1), 0.78, 0.0),    # 0
        make_mat("gj_brick", tex_dir, "gj_brick", (0.42, 0.42, 0.41, 1), 0.84, 0.0),            # 1
        make_mat("gj_vermilion", tex_dir, "gj_vermilion", (0.54, 0.13, 0.10, 1), 0.46, 0.0),    # 2
        make_mat("gj_tile_grey", tex_dir, "gj_tile_grey", (0.28, 0.30, 0.32, 1), 0.55, 0.0),    # 3
        make_mat("gj_glaze_trim", tex_dir, "gj_glaze_trim", (0.14, 0.46, 0.30, 1), 0.24, 0.16), # 4
        make_mat("gj_dougong", tex_dir, "gj_dougong", (0.16, 0.38, 0.48, 1), 0.54, 0.14),       # 5
        make_mat("gj_lantern", tex_dir, None, (0.86, 0.18, 0.10, 1), 0.40, 0.0),                # 6
        make_mat("gj_plaque_gujie", tex_dir, None, (0.08, 0.14, 0.28, 1), 0.34, 0.16, "gj_plaque_gujie_color.png"),  # 7
    ]
    for m in mats:
        obj.data.materials.append(m)

    STONE, BRICK, RED, TILE, TRIM, DOUGONG, LANTERN, PLAQUE = range(8)
    bm = bmesh.new()
    uv = bm.loops.layers.uv.new("UVMap")

    # 4 tall vermilion columns with wide central clear span (5.6 m clear!)
    cols_x = [-6.0, -3.1, 3.1, 6.0]
    for cx in cols_x:
        h_top = 8.45 if abs(cx) < 4.0 else 6.45
        # Buried bluestone plinth base down to -0.50 m
        add_box(bm, uv, cx, 0.0, -0.50, 0.55, 1.38, 1.65, STONE, tile=1.6)
        # Carved drum stones (抱鼓石) flanking each pillar along N-S
        for sy in (-0.98, 0.98):
            add_drum_stone(bm, uv, cx, sy, 0.0, 0.52, 0.48, STONE)
        # Tall vermilion main column
        add_col(bm, uv, cx, 0.0, 0.55, h_top, 0.32, RED, segs=12)

    # Grey-brick low wing aprons on far east/west flanks (never blocking arches)
    for sx in (-1, 1):
        add_box(bm, uv, sx * 6.0, 0.0, -0.50, 2.15, 0.95, 1.35, BRICK, tile=1.8)

    # Cross-lintels (额枋) & Qing painted dougong frieze bands
    # Center bay (clear passage up to z = 5.20 m!)
    add_box(bm, uv, 0.0, 0.0, 5.20, 6.05, 6.50, 0.85, RED, tile=2.0)
    add_box(bm, uv, 0.0, 0.0, 6.05, 6.95, 6.65, 1.05, DOUGONG, tile=2.6)
    add_box(bm, uv, 0.0, 0.0, 6.95, 7.65, 6.20, 0.72, RED, tile=2.0)
    add_box(bm, uv, 0.0, 0.0, 7.65, 8.55, 6.90, 1.35, DOUGONG, tile=2.6)
    # Side bays
    for sx in (-1, 1):
        add_box(bm, uv, sx * 4.55, 0.0, 4.35, 5.10, 3.10, 0.78, RED, tile=1.8)
        add_box(bm, uv, sx * 4.55, 0.0, 5.10, 6.15, 3.30, 1.15, DOUGONG, tile=2.2)

    # Staggered 三楼 concave upturned Xieshan roofs
    add_xieshan_pavilion(bm, uv, 0.0, 0.0, 8.20, 3.70, 8.40, 10.85, TILE, TRIM, RED, RED)
    for sx in (-1, 1):
        add_xieshan_pavilion(bm, uv, sx * 4.95, 0.0, 4.85, 3.10, 6.00, 7.95, TILE, TRIM, RED, RED)

    # 4 hanging red palace lanterns under side & center eaves
    for lx, ly, zt in [(-4.55, -0.95, 4.45), (-4.55, 0.95, 4.45), (4.55, -0.95, 4.45), (4.55, 0.95, 4.45)]:
        add_lantern(bm, uv, lx, ly, zt, LANTERN, TRIM)

    # Double-sided upright calligraphy plaque: 盬街 (South -Y and North +Y)
    add_box(bm, uv, 0.0, 0.0, 6.55, 7.82, 3.55, 1.06, RED, tile=1.0)
    add_sign_face(bm, uv, 0.0, -0.56, 7.18, 3.32, 1.16, PLAQUE, north=False)
    add_sign_face(bm, uv, 0.0, 0.56, 7.18, 3.32, 1.16, PLAQUE, north=True)

    ngons = [f for f in bm.faces if len(f.verts) > 4]
    if ngons:
        bmesh.ops.triangulate(bm, faces=ngons)
    bmesh.ops.dissolve_degenerate(bm, dist=1e-4, edges=bm.edges)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(mesh)
    bm.free()

    bpy.context.view_layer.update()
    max_z = max(v.co.z for v in obj.data.vertices)
    min_z = min(v.co.z for v in obj.data.vertices)
    tris = sum(len(p.vertices) - 2 for p in obj.data.polygons)
    print(f"Gujie Paifang built: verts={len(obj.data.vertices)} tris={tris} minZ={min_z:.2f} maxZ={max_z:.2f} dims={tuple(round(d, 2) for d in obj.dimensions)}")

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
    print(f"Exported Gujie Paifang GLB: {out_glb} ({os.path.getsize(out_glb)} bytes)")


if __name__ == "__main__":
    a = parse_args()
    build_paifang(a.tex_dir, a.out, a.save_blend)
