#!/usr/bin/env python3
"""
Blender 5.3+ headless generator for 舜帝陵 · 正殿 (lm.shundi_zhengdian, MIT).
Envelope matching district.js: ~28 x 20 x 18.8 m (5x4 bays w/ 周围廊, double-eave Xieshan).
Features:
  - 2.2 m T-junction bluestone Sumeru podium w/ buried foundation skirt to z = -1.2 m
  - Perimeter stone balustrade w/ lotus posts
  - Triple front stone stairs w/ central sloped cloud-dragon Danbi ramp
  - 22 perimeter vermilion veranda columns on stone drum bases
  - Recessed 5-bay hall core w/ warm carved lattice doors & Shanxi grey-brick flanks
  - Concave double-eave Xieshan roof (imperial yellow-gold tiles + emerald-green trim & smooth hip ridges + Chiwen)
  - Hanging red palace lanterns under front eaves
  - Proud imperial plaques: 舜帝正殿 (upper) & 德孝千秋 (lower) facing South (Blender -Y -> glTF +Z)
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
DEFAULT_OUT = os.path.join(REPO_ROOT, "app", "public", "models", "landmarks", "shundi_zhengdian.glb")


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


def box_uv(faces, uv_layer, tile=2.4):
    for f in faces:
        n = f.normal
        ax, ay, az = abs(n.x), abs(n.y), abs(n.z)
        if az >= ax and az >= ay:
            fn = lambda c: (c.x / tile, c.y / tile)
        elif ax >= ay:
            fn = lambda c: (c.y / tile, c.z / tile)
        else:
            fn = lambda c: (c.x / tile, c.z / tile)
        for l in f.loops:
            l[uv_layer].uv = fn(l.vert.co)


def add_box(bm, uv, cx, cy, z0, z1, sx, sy, mat_idx, tile=2.4):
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
    return faces


def add_col(bm, uv, cx, cy, z0, z1, r, mat_idx, segs=12):
    mat = Matrix.Translation((cx, cy, 0.5 * (z0 + z1)))
    res = bmesh.ops.create_cone(
        bm, cap_ends=True, cap_tris=True, segments=segs, radius1=r, radius2=r * 0.94, depth=z1 - z0, matrix=mat
    )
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
    add_box(bm, uv, cx, cy, z_top - 0.55, z_top, 0.05, 0.05, mat_trim, tile=0.5)
    add_col(bm, uv, cx, cy, z_top - 0.62, z_top - 0.54, 0.16, mat_trim, segs=8)
    add_col(bm, uv, cx, cy, z_top - 1.24, z_top - 1.16, 0.14, mat_trim, segs=8)
    mat = Matrix.Translation((cx, cy, z_top - 0.89)) @ Matrix.Diagonal((0.30, 0.30, 0.34, 1.0))
    res = bmesh.ops.create_uvsphere(bm, u_segments=10, v_segments=6, radius=1.0, matrix=mat)
    for f in {ff for v in res["verts"] for ff in v.link_faces}:
        f.material_index = mat_lantern
        f.smooth = True
        for l in f.loops:
            l[uv].uv = (0.5, 0.5)


def add_sign_south(bm, uv, cx, cy, cz, w, h, mat_idx):
    hw, hh = w * 0.5, h * 0.5
    vs = [
        bm.verts.new((cx - hw, cy, cz - hh)),
        bm.verts.new((cx + hw, cy, cz - hh)),
        bm.verts.new((cx + hw, cy, cz + hh)),
        bm.verts.new((cx - hw, cy, cz + hh)),
    ]
    f = bm.faces.new(vs)
    f.material_index = mat_idx
    for l, t in zip(f.loops, [(0, 0), (1, 0), (1, 1), (0, 1)]):
        l[uv].uv = t
    f.normal_update()


def add_concave_skirt_eave(bm, uv, inner_w, inner_d, outer_w, outer_d, z_top, z_bot, mat_roof, mat_trim, mat_soffit, steps=5):
    def ring(t):
        u = 1.0 - t
        z = z_bot + (z_top - z_bot) * (u ** 1.55)
        hw = (inner_w + (outer_w - inner_w) * t) * 0.5
        hd = (inner_d + (outer_d - inner_d) * t) * 0.5
        pts = []
        n_edge = 8
        corners = [(-hw, -hd), (hw, -hd), (hw, hd), (-hw, hd)]
        for ci in range(4):
            ax, ay = corners[ci]
            bx, by = corners[(ci + 1) % 4]
            for j in range(n_edge):
                f = j / n_edge
                px, py = ax + (bx - ax) * f, ay + (by - ay) * f
                cf = (abs(px / hw) * abs(py / hd)) ** 3.0
                kz = z + (0.64 * (t ** 1.8) * cf)
                pts.append(bm.verts.new((px, py, kz)))
        return pts

    rings = [ring(i / steps) for i in range(steps + 1)]
    soff_rings = [[bm.verts.new((v.co.x, v.co.y, v.co.z - 0.14)) for v in r] for r in rings]
    m = len(rings[0])
    for i in range(steps):
        mat_i = mat_trim if i == steps - 1 else mat_roof
        for j in range(m):
            jn = (j + 1) % m
            f = bm.faces.new((rings[i][j], rings[i + 1][j], rings[i + 1][jn], rings[i][jn]))
            f.material_index = mat_i
            f.normal_update()
            for l, t in zip(f.loops, [(j * 0.4, i * 0.4), (j * 0.4, (i + 1) * 0.4), ((j + 1) * 0.4, (i + 1) * 0.4), ((j + 1) * 0.4, i * 0.4)]):
                l[uv].uv = t
            fs = bm.faces.new((soff_rings[i][jn], soff_rings[i + 1][jn], soff_rings[i + 1][j], soff_rings[i][j]))
            fs.material_index = mat_soffit
            for l in fs.loops:
                l[uv].uv = (l.vert.co.x / 2.0, l.vert.co.y / 2.0)
    for j in range(m):
        jn = (j + 1) % m
        fl = bm.faces.new((rings[steps][j], soff_rings[steps][j], soff_rings[steps][jn], rings[steps][jn]))
        fl.material_index = mat_trim
        for l in fl.loops:
            l[uv].uv = (j * 0.3, 0.5)

    for sx in (-1, 1):
        for sy in (-1, 1):
            for i in range(steps):
                t0, t1 = i / steps, (i + 1) / steps
                p0 = Vector((
                    sx * (inner_w + (outer_w - inner_w) * t0) * 0.5,
                    sy * (inner_d + (outer_d - inner_d) * t0) * 0.5,
                    z_bot + (z_top - z_bot) * ((1.0 - t0) ** 1.55) + 0.64 * (t0 ** 1.8) + 0.08,
                ))
                p1 = Vector((
                    sx * (inner_w + (outer_w - inner_w) * t1) * 0.5,
                    sy * (inner_d + (outer_d - inner_d) * t1) * 0.5,
                    z_bot + (z_top - z_bot) * ((1.0 - t1) ** 1.55) + 0.64 * (t1 ** 1.8) + 0.08,
                ))
                dvec = p1 - p0
                seg_l = dvec.length
                if seg_l > 1e-4:
                    q = Vector((0, 0, 1)).rotation_difference(dvec.normalized())
                    mat = Matrix.Translation((p0 + p1) * 0.5) @ q.to_matrix().to_4x4()
                    res = bmesh.ops.create_cone(bm, cap_ends=True, cap_tris=True, segments=6, radius1=0.18, radius2=0.16, depth=seg_l + 0.14, matrix=mat)
                    for f in {ff for v in res["verts"] for ff in v.link_faces}:
                        f.material_index = mat_trim
                        for l in f.loops:
                            l[uv].uv = (i * 0.5, 0.5)


def add_xieshan_roof(bm, uv, base_w, base_d, z_eave, z_ridge, mat_roof, mat_trim, mat_wood, mat_soffit):
    ridge_hw = base_w * 0.32
    steps = 6
    for sy in (-1, 1):
        prev_row = None
        for i in range(steps + 1):
            t = i / steps
            y = sy * (base_d * 0.5) * t
            z = z_ridge - (z_ridge - z_eave) * (t ** 0.72)
            half_x = ridge_hw + (base_w * 0.5 - ridge_hw) * (t ** 0.92)
            n_x = 10
            row = []
            for j in range(n_x + 1):
                fx = (j / n_x) * 2.0 - 1.0
                px = fx * half_x
                kick = 0.68 * (t ** 1.8) * (abs(fx) ** 3.2)
                row.append(bm.verts.new((px, y, z + kick)))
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
        gv = [
            bm.verts.new((gx, -base_d * 0.24, z_gable)),
            bm.verts.new((gx, base_d * 0.24, z_gable)),
            bm.verts.new((gx, 0.0, z_ridge - 0.14)),
        ]
        fg = bm.faces.new(gv if sx > 0 else list(reversed(gv)))
        fg.material_index = mat_wood
        for l in fg.loops:
            l[uv].uv = (l.vert.co.y / 3.0, l.vert.co.z / 3.0)
        prev_r = None
        for i in range(steps + 1):
            t = i / steps
            x = sx * (ridge_hw + (base_w * 0.5 - ridge_hw) * t)
            z = z_gable - (z_gable - z_eave) * (t ** 0.78)
            half_y = base_d * 0.24 + (base_d * 0.5 - base_d * 0.24) * t
            row = []
            for j in range(9):
                fy = (j / 8.0) * 2.0 - 1.0
                kick = 0.68 * (t ** 1.8) * (abs(fy) ** 3.2)
                row.append(bm.verts.new((x, fy * half_y, z + kick)))
            if prev_r is not None:
                mat_i = mat_trim if i == steps else mat_roof
                for j in range(8):
                    quad = (prev_r[j], row[j], row[j + 1], prev_r[j + 1]) if sx > 0 else (prev_r[j + 1], row[j + 1], row[j], prev_r[j])
                    f = bm.faces.new(quad)
                    f.material_index = mat_i
                    for l in f.loops:
                        l[uv].uv = (l.vert.co.y / 2.2, l.vert.co.x / 2.2)
            prev_r = row

    add_box(bm, uv, 0.0, 0.0, z_eave - 0.14, z_eave + 0.02, base_w - 0.5, base_d - 0.5, mat_soffit, tile=2.5)
    add_box(bm, uv, 0.0, 0.0, z_ridge - 0.08, z_ridge + 0.54, ridge_hw * 2.06, 0.60, mat_trim, tile=1.5)
    for sx in (-1, 1):
        add_box(bm, uv, sx * (ridge_hw + 0.14), 0.0, z_ridge + 0.08, z_ridge + 1.38, 0.72, 0.58, mat_trim, tile=1.0)
        add_box(bm, uv, sx * (ridge_hw + 0.34), 0.0, z_ridge + 0.82, z_ridge + 1.22, 0.40, 0.42, mat_trim, tile=1.0)


def build_zhengdian(tex_dir, out_glb, save_blend=""):
    clear_scene()
    mesh = bpy.data.meshes.new("shundi_zhengdian_mesh")
    obj = bpy.data.objects.new("shundi_zhengdian", mesh)
    bpy.context.collection.objects.link(obj)

    mats = [
        make_mat("sd_bluestone", tex_dir, "sd_bluestone", (0.56, 0.54, 0.50, 1), 0.80, 0.0),          # 0
        make_mat("sd_brick", tex_dir, "sd_brick", (0.40, 0.40, 0.39, 1), 0.84, 0.0),                  # 1
        make_mat("sd_vermilion", tex_dir, "sd_vermilion", (0.54, 0.12, 0.09, 1), 0.46, 0.0),          # 2
        make_mat("sd_dragon_stone", tex_dir, "sd_dragon_stone", (0.60, 0.58, 0.52, 1), 0.72, 0.0),    # 3
        make_mat("sd_glaze_yellow", tex_dir, "sd_glaze_yellow", (0.72, 0.50, 0.12, 1), 0.25, 0.14),   # 4
        make_mat("sd_glaze_green", tex_dir, "sd_glaze_green", (0.14, 0.40, 0.26, 1), 0.25, 0.12),     # 5
        make_mat("sd_dougong", tex_dir, "sd_dougong", (0.14, 0.38, 0.32, 1), 0.54, 0.14),             # 6
        make_mat("sd_lattice", tex_dir, "sd_lattice", (0.70, 0.52, 0.32, 1), 0.58, 0.0),              # 7
        make_mat("sd_lantern", tex_dir, None, (0.86, 0.18, 0.10, 1), 0.40, 0.0),                      # 8
        make_mat("sd_plaque_zhengdian", tex_dir, None, (0.28, 0.08, 0.06, 1), 0.34, 0.16, "sd_plaque_zhengdian_color.png"),  # 9
        make_mat("sd_plaque_dexiao", tex_dir, None, (0.08, 0.14, 0.28, 1), 0.34, 0.16, "sd_plaque_dexiao_color.png"),        # 10
    ]
    for m in mats:
        obj.data.materials.append(m)

    STONE, BRICK, RED, DRAGON, YELLOW, GREEN, DOUGONG, LATTICE, LANTERN, PL_MAIN, PL_SUB = range(11)
    bm = bmesh.new()
    uv = bm.loops.layers.uv.new("UVMap")

    # 1. 2.2 m T-junction bluestone Sumeru podium w/ buried skirt to -1.2 m
    add_box(bm, uv, 0.0, 0.0, -1.20, 0.55, 28.0, 20.0, STONE, tile=2.5)
    add_box(bm, uv, 0.0, 0.0, 0.55, 1.72, 27.0, 19.0, STONE, tile=2.5)
    add_box(bm, uv, 0.0, 0.0, 1.72, 2.20, 27.6, 19.6, STONE, tile=2.5)
    # Stone balustrades + lotus posts (E/W/N edges)
    for sx in (-1, 1):
        add_box(bm, uv, sx * 13.45, 0.0, 2.20, 3.16, 0.34, 19.2, STONE, tile=2.0)
        for py in range(-9, 10, 3):
            add_box(bm, uv, sx * 13.45, float(py), 2.20, 3.42, 0.48, 0.48, STONE, tile=1.2)
    add_box(bm, uv, 0.0, 9.45, 2.20, 3.16, 27.2, 0.34, STONE, tile=2.0)
    for px in range(-12, 13, 4):
        add_box(bm, uv, float(px), 9.45, 2.20, 3.42, 0.48, 0.48, STONE, tile=1.2)

    # Triple front stone stairs (South -Y) + central sloped cloud-dragon Danbi ramp
    for ox in (-6.2, 0.0, 6.2):
        w_s = 5.2 if ox == 0.0 else 3.0
        for st in range(7):
            add_box(bm, uv, ox, -9.85 - st * 0.46, -0.40, 2.20 - st * 0.30, w_s, 0.50, STONE, tile=1.8)
        for sx in (-1, 1):
            add_box(bm, uv, ox + sx * (w_s * 0.5 + 0.22), -11.4, -0.40, 1.85, 0.40, 3.5, STONE, tile=1.4)
    rmp = [
        bm.verts.new((-1.0, -12.95, 0.05)), bm.verts.new((1.0, -12.95, 0.05)),
        bm.verts.new((1.0, -9.80, 2.18)), bm.verts.new((-1.0, -9.80, 2.18)),
        bm.verts.new((-1.0, -9.80, 0.05)), bm.verts.new((1.0, -9.80, 0.05)),
    ]
    for qv in [(rmp[0], rmp[1], rmp[2], rmp[3]), (rmp[0], rmp[3], rmp[4]), (rmp[1], rmp[5], rmp[2])]:
        ff = bm.faces.new(qv)
        ff.material_index = DRAGON
        for l in ff.loops:
            l[uv].uv = (l.vert.co.x * 0.5, (l.vert.co.y + l.vert.co.z) * 0.3)

    # 2. 22 perimeter vermilion veranda columns (6 E-W x 5 N-S ring)
    xs = [-11.8 + i * (23.6 / 5.0) for i in range(6)]
    ys = [-8.2 + j * (16.4 / 4.0) for j in range(5)]
    for cx in xs:
        for cy in ys:
            if abs(cx) < 11.5 and abs(cy) < 7.9:
                continue
            add_box(bm, uv, cx, cy, 2.20, 2.58, 0.94, 0.94, STONE, tile=1.2)
            add_col(bm, uv, cx, cy, 2.58, 7.65, 0.31, RED, segs=12)

    # 3. Recessed 5-bay hall core (brick flanks + carved lattice doors)
    add_box(bm, uv, 0.0, 0.0, 2.20, 7.60, 19.6, 12.6, BRICK, tile=2.5)
    for sy in (-6.36, 6.36):
        for bx in [-7.2, -3.6, 0.0, 3.6, 7.2]:
            add_box(bm, uv, bx, sy, 2.30, 6.95, 3.05, 0.22, LATTICE, tile=3.0)
            add_col(bm, uv, bx - 1.8, sy, 2.20, 7.60, 0.23, RED, segs=10)
        add_col(bm, uv, 9.0, sy, 2.20, 7.60, 0.23, RED, segs=10)

    # 4. Lower Qing painted dougong frieze + sweeping concave waist eave (下檐)
    add_box(bm, uv, 0.0, 0.0, 7.55, 8.60, 24.4, 17.2, DOUGONG, tile=3.5)
    add_concave_skirt_eave(bm, uv, 20.6, 13.6, 28.4, 21.0, 9.55, 8.05, YELLOW, GREEN, RED, steps=5)

    # 5. Upper clerestory hall + top painted dougong + Xieshan roof (Z ~ 18.8 m)
    add_box(bm, uv, 0.0, 0.0, 9.35, 12.55, 19.2, 12.2, RED, tile=2.4)
    for bx in [-5.6, -2.8, 0.0, 2.8, 5.6]:
        add_box(bm, uv, bx, -6.18, 9.85, 11.95, 2.3, 0.16, LATTICE, tile=2.6)
    add_box(bm, uv, 0.0, 0.0, 12.45, 13.55, 20.0, 13.0, DOUGONG, tile=3.0)
    add_xieshan_roof(bm, uv, 24.4, 17.0, 13.10, 17.42, YELLOW, GREEN, RED, RED)

    # 6. Hanging palace lanterns under front eave
    for lx in (-8.4, -4.2, 4.2, 8.4):
        add_lantern(bm, uv, lx, -8.55, 8.15, LANTERN, YELLOW)

    # 7. Proud imperial plaques: 舜帝正殿 (upper) & 德孝千秋 (lower, clear of eave lips)
    add_box(bm, uv, 0.0, -6.58, 11.65, 13.20, 4.8, 0.22, RED, tile=1.0)
    add_sign_south(bm, uv, 0.0, -6.71, 12.42, 4.50, 1.40, PL_MAIN)
    add_box(bm, uv, 0.0, -8.55, 6.20, 7.52, 4.2, 0.22, RED, tile=1.0)
    add_sign_south(bm, uv, 0.0, -8.68, 6.86, 3.92, 1.18, PL_SUB)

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
    print(f"Shundi Zhengdian built: verts={len(obj.data.vertices)} tris={tris} minZ={min_z:.2f} maxZ={max_z:.2f} dims={tuple(round(d, 2) for d in obj.dimensions)}")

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
    print(f"Exported Shundi Zhengdian GLB: {out_glb} ({os.path.getsize(out_glb)} bytes)")


if __name__ == "__main__":
    a = parse_args()
    build_zhengdian(a.tex_dir, a.out, a.save_blend)
