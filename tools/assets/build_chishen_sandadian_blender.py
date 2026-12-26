#!/usr/bin/env python3
"""
Blender 5.3+ headless generator for 池神庙三大殿 (lm.chishen_sandadian, MIT).
Official custodian dimensions (盐湖区文物保护中心):
  - Shared elevated 月台 terrace: 64 x 25 m, top at z = 2.0 m, buried skirt to z = -2.8 m (卧云岗 slope)
  - 中殿 (池神庙 / 灵庆公殿) at x = 0: 台明 21.4 x 21.2 m, 面阔三间 + 周围廊, 重檐歇山
  - 东殿 (太阳殿) at x = +20.4 m & 西殿 (风神殿) at x = -20.4 m: 台明 18.3 x 17.7 m, 重檐歇山
  - Interlocking side-hall lower eaves (勾心斗角) slightly offset in height to eliminate z-fighting
  - Jin-nan grey clay barrel tiles (筒板布瓦) w/ signature 黄绿蓝琉璃剪边 borders & golden ridges
  - All facades, triple stairs, incense burner & plaques face South (Blender -Y -> glTF +Z)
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
DEFAULT_OUT = os.path.join(REPO_ROOT, "app", "public", "models", "landmarks", "chishen_sandadian.glb")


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


def add_col(bm, uv, cx, cy, z0, z1, r, mat_idx, segs=10):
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


def add_concave_skirt_eave(bm, uv, ox, oy, inner_w, inner_d, outer_w, outer_d, z_top, z_bot, mat_roof, mat_trim, mat_soffit, steps=4):
    def ring(t):
        u = 1.0 - t
        z = z_bot + (z_top - z_bot) * (u ** 1.55)
        hw = (inner_w + (outer_w - inner_w) * t) * 0.5
        hd = (inner_d + (outer_d - inner_d) * t) * 0.5
        pts = []
        n_edge = 6
        corners = [(-hw, -hd), (hw, -hd), (hw, hd), (-hw, hd)]
        for ci in range(4):
            ax, ay = corners[ci]
            bx, by = corners[(ci + 1) % 4]
            for j in range(n_edge):
                f = j / n_edge
                px, py = ax + (bx - ax) * f, ay + (by - ay) * f
                cf = (abs(px / hw) * abs(py / hd)) ** 3.0
                kz = z + (0.50 * (t ** 1.8) * cf)
                pts.append(bm.verts.new((ox + px, oy + py, kz)))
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
            for l, t in zip(f.loops, [(j * 0.45, i / steps), (j * 0.45, (i + 1) / steps), ((j + 1) * 0.45, (i + 1) / steps), ((j + 1) * 0.45, i / steps)]):
                l[uv].uv = t
            fs = bm.faces.new((soff_rings[i][jn], soff_rings[i + 1][jn], soff_rings[i + 1][j], soff_rings[i][j]))
            fs.material_index = mat_soffit
            for l in fs.loops:
                l[uv].uv = ((l.vert.co.x - ox) / 2.0, (l.vert.co.y - oy) / 2.0)
    for j in range(m):
        jn = (j + 1) % m
        fl = bm.faces.new((rings[steps][j], soff_rings[steps][j], soff_rings[steps][jn], rings[steps][jn]))
        fl.material_index = mat_trim
        for l in fl.loops:
            l[uv].uv = (j * 0.35, 0.5)

    for sx in (-1, 1):
        for sy in (-1, 1):
            for i in range(steps):
                t0, t1 = i / steps, (i + 1) / steps
                p0 = Vector((
                    ox + sx * (inner_w + (outer_w - inner_w) * t0) * 0.5,
                    oy + sy * (inner_d + (outer_d - inner_d) * t0) * 0.5,
                    z_bot + (z_top - z_bot) * ((1.0 - t0) ** 1.55) + 0.50 * (t0 ** 1.8) + 0.08,
                ))
                p1 = Vector((
                    ox + sx * (inner_w + (outer_w - inner_w) * t1) * 0.5,
                    oy + sy * (inner_d + (outer_d - inner_d) * t1) * 0.5,
                    z_bot + (z_top - z_bot) * ((1.0 - t1) ** 1.55) + 0.50 * (t1 ** 1.8) + 0.08,
                ))
                dvec = p1 - p0
                seg_l = dvec.length
                if seg_l > 1e-4:
                    q = Vector((0, 0, 1)).rotation_difference(dvec.normalized())
                    mat = Matrix.Translation((p0 + p1) * 0.5) @ q.to_matrix().to_4x4()
                    res = bmesh.ops.create_cone(bm, cap_ends=True, cap_tris=True, segments=6, radius1=0.16, radius2=0.14, depth=seg_l + 0.12, matrix=mat)
                    for f in {ff for v in res["verts"] for ff in v.link_faces}:
                        f.material_index = mat_trim
                        for l in f.loops:
                            l[uv].uv = (i * 0.5, 0.5)


def add_xieshan_roof(bm, uv, ox, oy, base_w, base_d, z_eave, z_ridge, mat_roof, mat_trim, mat_gold, mat_wood, mat_soffit):
    ridge_hw = base_w * 0.30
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
                kick = 0.58 * (t ** 1.8) * (abs(fx) ** 3.2)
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
        gv = [
            bm.verts.new((gx, oy - base_d * 0.24, z_gable)),
            bm.verts.new((gx, oy + base_d * 0.24, z_gable)),
            bm.verts.new((gx, oy, z_ridge - 0.14)),
        ]
        fg = bm.faces.new(gv if sx > 0 else list(reversed(gv)))
        fg.material_index = mat_wood
        for l in fg.loops:
            l[uv].uv = ((l.vert.co.y - oy) / 3.0, l.vert.co.z / 3.0)
        prev_r = None
        for i in range(steps + 1):
            t = i / steps
            x = ox + sx * (ridge_hw + (base_w * 0.5 - ridge_hw) * t)
            z = z_gable - (z_gable - z_eave) * (t ** 0.78)
            half_y = base_d * 0.24 + (base_d * 0.5 - base_d * 0.24) * t
            row = []
            for j in range(7):
                fy = (j / 6.0) * 2.0 - 1.0
                kick = 0.58 * (t ** 1.8) * (abs(fy) ** 3.2)
                row.append(bm.verts.new((x, oy + fy * half_y, z + kick)))
            if prev_r is not None:
                mat_i = mat_trim if i == steps else mat_roof
                for j in range(6):
                    quad = (prev_r[j], row[j], row[j + 1], prev_r[j + 1]) if sx > 0 else (prev_r[j + 1], row[j + 1], row[j], prev_r[j])
                    f = bm.faces.new(quad)
                    f.material_index = mat_i
                    for l in f.loops:
                        l[uv].uv = ((l.vert.co.y - oy) / 2.2, (l.vert.co.x - ox) / 2.2)
            prev_r = row

    add_box(bm, uv, ox, oy, z_eave - 0.14, z_eave + 0.02, base_w - 0.5, base_d - 0.5, mat_soffit, tile=2.5)
    add_box(bm, uv, ox, oy, z_ridge - 0.08, z_ridge + 0.50, ridge_hw * 2.08, 0.56, mat_gold, tile=1.5)
    for sx in (-1, 1):
        add_box(bm, uv, ox + sx * (ridge_hw + 0.12), oy, z_ridge + 0.08, z_ridge + 1.24, 0.66, 0.52, mat_gold, tile=1.0)
        add_box(bm, uv, ox + sx * (ridge_hw + 0.30), oy, z_ridge + 0.72, z_ridge + 1.08, 0.36, 0.38, mat_gold, tile=1.0)


def build_hall(bm, uv, ox, oy, z_terrace, w, d, k, mats, pl_upper, pl_lower=None):
    STONE, BRICK, RED, TILE, TRIM, GOLD, DOUGONG, LATTICE, LANTERN = mats
    # 台明
    h_taiming = 1.0 * k
    add_box(bm, uv, ox, oy, z_terrace, z_terrace + h_taiming, w, d, STONE, tile=2.4)
    z0 = z_terrace + h_taiming
    body_w = w - 3.4
    body_d = d - 3.4
    h_low = 4.9 * k

    # Perimeter veranda columns (周围廊) on stone drum bases
    cx_list = [ox - w * 0.5 + 0.8 + i * ((w - 1.6) / 3.0) for i in range(4)]
    cy_list = [oy - d * 0.5 + 0.8 + j * ((d - 1.6) / 3.0) for j in range(4)]
    for cx in cx_list:
        for cy in cy_list:
            if abs(cx - ox) < w * 0.5 - 1.5 and abs(cy - oy) < d * 0.5 - 1.5:
                continue
            add_box(bm, uv, cx, cy, z0, z0 + 0.36, 0.86, 0.86, STONE, tile=1.2)
            add_col(bm, uv, cx, cy, z0 + 0.36, z0 + h_low, 0.28, RED, segs=10)

    # Recessed 3-bay hall core (grey brick flanks + warm lattice doors)
    add_box(bm, uv, ox, oy, z0, z0 + h_low, body_w, body_d, BRICK, tile=2.4)
    bay_w = (body_w - 2.6) / 3.0
    for sy in (-body_d * 0.5 - 0.06, body_d * 0.5 + 0.06):
        for bi in (-1, 0, 1):
            bx = ox + bi * (bay_w + 0.3)
            add_box(bm, uv, bx, oy + sy, z0 + 0.10, z0 + h_low - 0.35, bay_w - 0.25, 0.18, LATTICE, tile=3.0)

    # Lower painted dougong band & sweeping concave skirt eave (下檐)
    z_dg1 = z0 + h_low
    add_box(bm, uv, ox, oy, z_dg1, z_dg1 + 0.90 * k, w - 0.6, d - 0.6, DOUGONG, tile=3.4)
    add_concave_skirt_eave(
        bm, uv, ox, oy, body_w * 0.84, body_d * 0.84, w + 4.0, d + 3.6,
        z_dg1 + 1.55 * k, z_dg1 + 0.22 * k, TILE, TRIM, RED, steps=4
    )

    # Upper clerestory hall + top dougong + Xieshan roof
    z_u0 = z_dg1 + 1.35 * k
    h_up = 2.65 * k
    uw = body_w * 0.80
    ud = body_d * 0.80
    add_box(bm, uv, ox, oy, z_u0, z_u0 + h_up, uw, ud, RED, tile=2.4)
    for bi in (-1, 0, 1):
        add_box(bm, uv, ox + bi * (uw * 0.27), oy - ud * 0.5 - 0.06, z_u0 + 0.35 * k, z_u0 + h_up - 0.45 * k, uw * 0.22, 0.14, LATTICE, tile=2.6)
    z_dg2 = z_u0 + h_up
    add_box(bm, uv, ox, oy, z_dg2 - 0.08, z_dg2 + 0.85 * k, uw + 0.8, ud + 0.8, DOUGONG, tile=3.0)
    add_xieshan_roof(
        bm, uv, ox, oy, uw + 4.8, ud + 4.6,
        z_dg2 + 0.48 * k, z_dg2 + 5.2 * k, TILE, TRIM, GOLD, RED, RED
    )

    # Hanging palace lanterns under front lower eave
    for lx in (ox - w * 0.34, ox + w * 0.34):
        add_lantern(bm, uv, lx, oy - d * 0.5 - 0.85, z_dg1 + 0.30 * k, LANTERN, GOLD)

    # Proud plaques facing South (-Y), clear of eave lips
    add_box(bm, uv, ox, oy - ud * 0.5 - 0.46, z_u0 + h_up - 1.25 * k, z_u0 + h_up + 0.15 * k, 4.1, 0.20, RED, tile=1.0)
    add_sign_south(bm, uv, ox, oy - ud * 0.5 - 0.58, z_u0 + h_up - 0.55 * k, 3.85, 1.22, pl_upper)
    if pl_lower is not None:
        add_box(bm, uv, ox, oy - d * 0.5 - 0.14, z0 + h_low - 1.38 * k, z0 + h_low - 0.12 * k, 3.75, 0.20, RED, tile=1.0)
        add_sign_south(bm, uv, ox, oy - d * 0.5 - 0.26, z0 + h_low - 0.75 * k, 3.50, 1.12, pl_lower)


def build_sandadian(tex_dir, out_glb, save_blend=""):
    clear_scene()
    mesh = bpy.data.meshes.new("chishen_sandadian_mesh")
    obj = bpy.data.objects.new("chishen_sandadian", mesh)
    bpy.context.collection.objects.link(obj)

    mats = [
        make_mat("cs_bluestone", tex_dir, "cs_bluestone", (0.55, 0.54, 0.51, 1), 0.80, 0.0),         # 0
        make_mat("cs_brick", tex_dir, "cs_brick", (0.42, 0.42, 0.41, 1), 0.84, 0.0),                 # 1
        make_mat("cs_vermilion", tex_dir, "cs_vermilion", (0.51, 0.13, 0.10, 1), 0.46, 0.0),         # 2
        make_mat("cs_tile_grey", tex_dir, "cs_tile_grey", (0.28, 0.30, 0.32, 1), 0.55, 0.0),         # 3
        make_mat("cs_glaze_trim", tex_dir, "cs_glaze_trim", (0.16, 0.42, 0.45, 1), 0.24, 0.16),      # 4
        make_mat("cs_glaze_gold", tex_dir, "cs_glaze_gold", (0.76, 0.55, 0.14, 1), 0.24, 0.16),      # 5
        make_mat("cs_dougong", tex_dir, "cs_dougong", (0.16, 0.38, 0.48, 1), 0.54, 0.14),            # 6
        make_mat("cs_lattice", tex_dir, "cs_lattice", (0.70, 0.52, 0.32, 1), 0.58, 0.0),             # 7
        make_mat("cs_lantern", tex_dir, None, (0.86, 0.18, 0.10, 1), 0.40, 0.0),                     # 8
        make_mat("cs_plaque_chishen", tex_dir, None, (0.08, 0.14, 0.28, 1), 0.34, 0.16, "cs_plaque_chishen_color.png"),   # 9
        make_mat("cs_plaque_lingqing", tex_dir, None, (0.28, 0.08, 0.06, 1), 0.34, 0.16, "cs_plaque_lingqing_color.png"), # 10
        make_mat("cs_plaque_taiyang", tex_dir, None, (0.08, 0.14, 0.28, 1), 0.34, 0.16, "cs_plaque_taiyang_color.png"),   # 11
        make_mat("cs_plaque_fengshen", tex_dir, None, (0.08, 0.14, 0.28, 1), 0.34, 0.16, "cs_plaque_fengshen_color.png"), # 12
    ]
    for m in mats:
        obj.data.materials.append(m)

    STONE, BRICK, RED, TILE, TRIM, GOLD, DOUGONG, LATTICE, LANTERN, PL_CS, PL_LQ, PL_TY, PL_FS = range(13)
    base_mats = (STONE, BRICK, RED, TILE, TRIM, GOLD, DOUGONG, LATTICE, LANTERN)
    bm = bmesh.new()
    uv = bm.loops.layers.uv.new("UVMap")

    # 1. Shared elevated 月台 terrace (64 x 25 m, top z=2.0 m, buried skirt down to z=-2.8 m for 卧云岗 slope)
    add_box(bm, uv, 0.0, 0.0, -2.80, 1.45, 64.0, 25.4, BRICK, tile=2.8)
    add_box(bm, uv, 0.0, 0.0, 1.45, 2.00, 64.6, 26.0, STONE, tile=2.5)
    # Perimeter carved stone balustrade on E/W/N edges + south flanks
    for sx in (-1, 1):
        add_box(bm, uv, sx * 32.0, 0.0, 2.00, 2.98, 0.34, 25.4, STONE, tile=2.0)
        for py in range(-12, 13, 4):
            add_box(bm, uv, sx * 32.0, float(py), 2.00, 3.22, 0.48, 0.48, STONE, tile=1.2)
    add_box(bm, uv, 0.0, 12.7, 2.00, 2.98, 64.2, 0.34, STONE, tile=2.0)
    # South balustrade broken cleanly by 3 staircases
    for seg_x, seg_w in [(-27.2, 9.6), (-10.4, 13.8), (10.4, 13.8), (27.2, 9.6)]:
        add_box(bm, uv, seg_x, -12.7, 2.00, 2.98, seg_w, 0.34, STONE, tile=2.0)

    # 3 south-facing stone staircases descending from z=2.0 m to z=0.0 m
    for sx, sw in [(-20.4, 3.6), (0.0, 6.2), (20.4, 3.6)]:
        for st in range(7):
            add_box(bm, uv, sx, -13.15 - st * 0.46, -0.80, 2.0 - st * 0.28, sw, 0.50, STONE, tile=1.8)
        for side in (-1, 1):
            add_box(bm, uv, sx + side * (sw * 0.5 + 0.22), -14.7, -0.80, 1.85, 0.40, 3.5, STONE, tile=1.4)

    # Bronze/stone incense burner on central terrace forecourt
    add_box(bm, uv, 0.0, -11.4, 2.00, 2.48, 2.2, 1.8, STONE, tile=1.2)
    add_col(bm, uv, 0.0, -11.4, 2.48, 3.55, 0.62, GOLD, segs=10)
    add_box(bm, uv, 0.0, -11.4, 3.55, 3.92, 1.35, 1.15, TILE, tile=1.0)

    # 2. Three interlocking halls (三大殿 · 勾心斗角):
    # Side halls scaled k=0.88 so inner eaves interlock gracefully without coplanar z-fighting!
    build_hall(bm, uv, 0.0, 0.6, 2.00, 21.4, 21.2, 1.00, base_mats, PL_CS, PL_LQ)
    build_hall(bm, uv, 20.4, 0.2, 2.00, 18.3, 17.7, 0.88, base_mats, PL_TY, None)
    build_hall(bm, uv, -20.4, 0.2, 2.00, 18.3, 17.7, 0.88, base_mats, PL_FS, None)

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
    print(f"Chishenmiao Sandadian built: verts={len(obj.data.vertices)} tris={tris} minZ={min_z:.2f} maxZ={max_z:.2f} dims={tuple(round(d, 2) for d in obj.dimensions)}")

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
        export_image_quality=72,
        export_meshopt_compression_enable=False,
        export_normals=True,
        export_texcoords=True,
        export_materials="EXPORT",
    )
    print(f"Exported Chishenmiao GLB: {out_glb} ({os.path.getsize(out_glb)} bytes)")


if __name__ == "__main__":
    a = parse_args()
    build_sandadian(a.tex_dir, a.out, a.save_blend)
