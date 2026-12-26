#!/usr/bin/env python3
"""
Blender 5.3+ headless generator for 舜帝陵 · 山门 (lm.shundi_shanmen, MIT).
Envelope matching district.js: ~24 x 13 x 15.5 m (2 storeys, 5-bay upper gate pavilion).
Features:
  - 1.1 m bluestone podium with buried foundation skirt to z = -0.8 m (prevents slope floating)
  - Front & rear stone stairs with carved stone balustrades
  - Shanxi grey-brick three-arch gate base + recessed dark nail-studded wooden gates
  - 6 front vermilion columns on stone drum bases + hanging red palace lanterns
  - Upper 5-bay pavilion w/ warm carved lattice windows + Qing painted dougong bands
  - Concave double-eave Xieshan roof (imperial yellow-gold tiles + emerald-green trim & smooth hip ridges + Chiwen)
  - Upright calligraphy plaque: 舜帝陵 facing South (Blender -Y -> glTF +Z)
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
DEFAULT_OUT = os.path.join(REPO_ROOT, "app", "public", "models", "landmarks", "shundi_shanmen.glb")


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
    # Cord
    add_box(bm, uv, cx, cy, z_top - 0.55, z_top, 0.05, 0.05, mat_trim, tile=0.5)
    # Caps
    add_col(bm, uv, cx, cy, z_top - 0.62, z_top - 0.54, 0.16, mat_trim, segs=8)
    add_col(bm, uv, cx, cy, z_top - 1.24, z_top - 1.16, 0.14, mat_trim, segs=8)
    # Body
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
                kz = z + (0.58 * (t ** 1.8) * cf)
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
                    z_bot + (z_top - z_bot) * ((1.0 - t0) ** 1.55) + 0.58 * (t0 ** 1.8) + 0.08,
                ))
                p1 = Vector((
                    sx * (inner_w + (outer_w - inner_w) * t1) * 0.5,
                    sy * (inner_d + (outer_d - inner_d) * t1) * 0.5,
                    z_bot + (z_top - z_bot) * ((1.0 - t1) ** 1.55) + 0.58 * (t1 ** 1.8) + 0.08,
                ))
                dvec = p1 - p0
                seg_l = dvec.length
                if seg_l > 1e-4:
                    q = Vector((0, 0, 1)).rotation_difference(dvec.normalized())
                    mat = Matrix.Translation((p0 + p1) * 0.5) @ q.to_matrix().to_4x4()
                    res = bmesh.ops.create_cone(bm, cap_ends=True, cap_tris=True, segments=6, radius1=0.17, radius2=0.15, depth=seg_l + 0.14, matrix=mat)
                    for f in {ff for v in res["verts"] for ff in v.link_faces}:
                        f.material_index = mat_trim
                        for l in f.loops:
                            l[uv].uv = (i * 0.5, 0.5)


def add_xieshan_roof(bm, uv, base_w, base_d, z_eave, z_ridge, mat_roof, mat_trim, mat_wood, mat_soffit):
    ridge_hw = base_w * 0.34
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
                kick = 0.62 * (t ** 1.8) * (abs(fx) ** 3.2)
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
                kick = 0.62 * (t ** 1.8) * (abs(fy) ** 3.2)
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
    add_box(bm, uv, 0.0, 0.0, z_ridge - 0.08, z_ridge + 0.48, ridge_hw * 2.06, 0.56, mat_trim, tile=1.4)
    for sx in (-1, 1):
        add_box(bm, uv, sx * (ridge_hw + 0.14), 0.0, z_ridge + 0.08, z_ridge + 1.24, 0.66, 0.52, mat_trim, tile=1.0)
        add_box(bm, uv, sx * (ridge_hw + 0.30), 0.0, z_ridge + 0.72, z_ridge + 1.08, 0.36, 0.38, mat_trim, tile=1.0)


def build_shanmen(tex_dir, out_glb, save_blend=""):
    clear_scene()
    mesh = bpy.data.meshes.new("shundi_shanmen_mesh")
    obj = bpy.data.objects.new("shundi_shanmen", mesh)
    bpy.context.collection.objects.link(obj)

    mats = [
        make_mat("sd_bluestone", tex_dir, "sd_bluestone", (0.56, 0.54, 0.50, 1), 0.80, 0.0),          # 0
        make_mat("sd_brick", tex_dir, "sd_brick", (0.40, 0.40, 0.39, 1), 0.84, 0.0),                  # 1
        make_mat("sd_vermilion", tex_dir, "sd_vermilion", (0.54, 0.12, 0.09, 1), 0.46, 0.0),          # 2
        make_mat("sd_glaze_yellow", tex_dir, "sd_glaze_yellow", (0.72, 0.50, 0.12, 1), 0.25, 0.14),   # 3
        make_mat("sd_glaze_green", tex_dir, "sd_glaze_green", (0.14, 0.40, 0.26, 1), 0.25, 0.12),     # 4
        make_mat("sd_dougong", tex_dir, "sd_dougong", (0.14, 0.38, 0.32, 1), 0.54, 0.14),             # 5
        make_mat("sd_lattice", tex_dir, "sd_lattice", (0.70, 0.52, 0.32, 1), 0.58, 0.0),              # 6
        make_mat("sd_lantern", tex_dir, None, (0.86, 0.18, 0.10, 1), 0.40, 0.0),                      # 7
        make_mat("sd_plaque_shundi", tex_dir, None, (0.08, 0.14, 0.28, 1), 0.34, 0.16, "sd_plaque_shundi_color.png"),  # 8
    ]
    for m in mats:
        obj.data.materials.append(m)

    STONE, BRICK, RED, YELLOW, GREEN, DOUGONG, LATTICE, LANTERN, PL_MAIN = range(9)
    bm = bmesh.new()
    uv = bm.loops.layers.uv.new("UVMap")

    # 1. Bluestone podium (buried skirt down to -0.8 m so zero floating on slight slope)
    add_box(bm, uv, 0.0, 0.0, -0.80, 1.10, 24.4, 13.0, STONE, tile=2.4)
    # Front (South -Y) and Rear (North +Y) stairs + balustrades
    for sy in (-1, 1):
        for st in range(5):
            add_box(bm, uv, 0.0, sy * (6.7 + st * 0.48), -0.40, 1.10 - st * 0.22, 8.6, 0.52, STONE, tile=1.8)
        for sx in (-1, 1):
            add_box(bm, uv, sx * 4.55, sy * 7.75, -0.40, 1.45, 0.44, 2.8, STONE, tile=1.4)

    # 2. Shanxi grey-brick three-arch gate base (with recessed dark nail-studded timber gates)
    add_box(bm, uv, 0.0, 0.0, 1.10, 6.45, 22.0, 10.6, BRICK, tile=2.4)
    # Red archivolts & recessed wooden doors (center 3.6x4.4 m, side arches 2.4x3.4 m)
    for ax, aw, ah in [(-5.6, 2.4, 3.4), (0.0, 3.6, 4.4), (5.6, 2.4, 3.4)]:
        for sy in (-1, 1):
            # Brick/red portal surround + dark studded wooden door leaf
            add_box(bm, uv, ax, sy * 5.34, 1.10, 1.10 + ah + 0.35, aw + 0.72, 0.24, STONE, tile=1.6)
            add_box(bm, uv, ax, sy * 5.40, 1.10, 1.10 + ah, aw, 0.18, RED, tile=2.0)
            add_box(bm, uv, ax, sy * 5.47, 1.10, 1.10 + ah - 0.10, aw - 0.36, 0.08, LATTICE, tile=3.0)

    # 3. 6 front vermilion columns on stone drum bases (South -Y) + 4 rear columns
    for cx in (-9.6, -5.8, -2.4, 2.4, 5.8, 9.6):
        add_col(bm, uv, cx, -5.65, 1.10, 1.46, 0.46, STONE, segs=10)
        add_col(bm, uv, cx, -5.65, 1.46, 6.50, 0.30, RED, segs=12)
        if abs(cx) > 3.0:
            add_col(bm, uv, cx, 5.65, 1.10, 1.46, 0.46, STONE, segs=10)
            add_col(bm, uv, cx, 5.65, 1.46, 6.50, 0.30, RED, segs=12)

    # 4. Lower painted dougong band & sweeping concave waist eave (下檐)
    add_box(bm, uv, 0.0, 0.0, 6.45, 7.35, 22.8, 11.8, DOUGONG, tile=3.4)
    add_concave_skirt_eave(bm, uv, 19.6, 9.8, 25.8, 15.2, 8.20, 6.85, YELLOW, GREEN, RED, steps=5)

    # 5. Upper 5-bay gate pavilion + lattice windows + painted dougong + Xieshan roof
    add_box(bm, uv, 0.0, 0.0, 7.95, 10.65, 18.8, 8.8, RED, tile=2.4)
    for bx in (-6.8, -3.4, 0.0, 3.4, 6.8):
        for sy in (-4.46, 4.46):
            add_box(bm, uv, bx, sy, 8.35, 10.15, 2.45, 0.16, LATTICE, tile=2.6)
        add_col(bm, uv, bx - 1.7, -4.52, 7.95, 10.70, 0.22, RED, segs=10)
    add_col(bm, uv, 8.5, -4.52, 7.95, 10.70, 0.22, RED, segs=10)
    add_box(bm, uv, 0.0, 0.0, 10.55, 11.45, 19.6, 9.6, DOUGONG, tile=3.0)
    add_xieshan_roof(bm, uv, 23.8, 13.6, 11.05, 14.30, YELLOW, GREEN, RED, RED)

    # 6. Hanging palace lanterns under front lower eave
    for lx in (-7.6, -3.8, 3.8, 7.6):
        add_lantern(bm, uv, lx, -6.55, 6.95, LANTERN, YELLOW)

    # 7. Proud imperial plaque: 舜帝陵 facing South (-Y), clear of eave lips
    add_box(bm, uv, 0.0, -5.85, 5.20, 6.62, 4.55, 0.22, RED, tile=1.0)
    add_sign_south(bm, uv, 0.0, -5.98, 5.91, 4.25, 1.38, PL_MAIN)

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
    print(f"Shundi Shanmen built: verts={len(obj.data.vertices)} tris={tris} minZ={min_z:.2f} maxZ={max_z:.2f} dims={tuple(round(d, 2) for d in obj.dimensions)}")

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
    print(f"Exported Shundi Shanmen GLB: {out_glb} ({os.path.getsize(out_glb)} bytes)")


if __name__ == "__main__":
    a = parse_args()
    build_shanmen(a.tex_dir, a.out, a.save_blend)
