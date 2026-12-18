#!/usr/bin/env python3
"""
Blender 5.3+ headless generator for 运城鼓楼 (lm.gulou v3 — Authentic 2-Story Double-Eave Xieshan Blueprint, MIT).
100% self-authored procedural architecture & PBR wiring matched to recovered Yuncheng Gulou reference:
  - Battered limestone-grey masonry city base (14.0 x 14.0 x 6.0 m) with 4-way cross-vault arches,
    stone voussoirs, arch plaques, drainage spouts, crenellated parapet wall, and iconic
    external diagonal stone staircase ascending the East (+X) masonry wall.
  - 2-story rectangular 5x3 bay vermilion timber pavilion (total height = 24.00 m):
    1F colonnade + carved lattice windows + Qing blue-green-gold painted dougong brackets +
    1F sweeping concave waist eave (charcoal-grey clay field tiles + emerald-green glazed eave border & hip ridges).
  - 2F open carved veranda balustrade + "鼓楼" plaques + painted dougong +
    Grand Xieshan (hip-and-gable) top roof with vermilion East/West gable walls (山花板),
    emerald-green glazed bargeboards/main ridge/Chiwen finials (绿琉璃鸱吻), and central spire (24.0 m).

Usage:
  blender -b -P tools/assets/build_gulou_blender.py -- --tex-dir <dir> --out <gulou.glb> --save-blend <qa.blend>
"""
import argparse
import math
import os
import sys
import bpy
import bmesh
from mathutils import Vector, Matrix

REPO_ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
DEFAULT_TEX_DIR = os.environ.get("YANHU_GULOU_TEX_DIR", os.path.join(REPO_ROOT, ".cache", "tex_gulou"))
DEFAULT_OUT = os.path.join(REPO_ROOT, "app", "public", "models", "landmarks", "gulou.glb")


def parse_args():
    argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    ap = argparse.ArgumentParser()
    ap.add_argument("--tex-dir", default=DEFAULT_TEX_DIR)
    ap.add_argument("--out", default=DEFAULT_OUT)
    ap.add_argument("--save-blend", default="")
    return ap.parse_args(argv)


def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def make_pbr_mat(name, tex_dir, prefix=None, base_color=(0.5, 0.5, 0.5, 1.0),
                 roughness=0.6, metallic=0.0):
    mat = bpy.data.materials.new(name=name)
    mat.diffuse_color = base_color
    nt = mat.node_tree
    bsdf = next(n for n in nt.nodes if n.type == "BSDF_PRINCIPLED")
    bsdf.inputs["Base Color"].default_value = base_color
    bsdf.inputs["Roughness"].default_value = roughness
    bsdf.inputs["Metallic"].default_value = metallic
    if not prefix:
        return mat

    c_path = os.path.join(tex_dir, f"{prefix}_color.png")
    n_path = os.path.join(tex_dir, f"{prefix}_normal.png")
    o_path = os.path.join(tex_dir, f"{prefix}_orm.png")

    if os.path.exists(c_path):
        img_c = bpy.data.images.load(c_path, check_existing=True)
        img_c.colorspace_settings.name = "sRGB"
        tc = nt.nodes.new("ShaderNodeTexImage")
        tc.image = img_c
        nt.links.new(tc.outputs["Color"], bsdf.inputs["Base Color"])

    if os.path.exists(n_path):
        img_n = bpy.data.images.load(n_path, check_existing=True)
        img_n.colorspace_settings.name = "Non-Color"
        tn = nt.nodes.new("ShaderNodeTexImage")
        tn.image = img_n
        nm = nt.nodes.new("ShaderNodeNormalMap")
        nm.inputs["Strength"].default_value = 0.85
        nt.links.new(tn.outputs["Color"], nm.inputs["Color"])
        nt.links.new(nm.outputs["Normal"], bsdf.inputs["Normal"])

    if os.path.exists(o_path):
        img_o = bpy.data.images.load(o_path, check_existing=True)
        img_o.colorspace_settings.name = "Non-Color"
        to = nt.nodes.new("ShaderNodeTexImage")
        to.image = img_o
        sep = nt.nodes.new("ShaderNodeSeparateColor")
        nt.links.new(to.outputs["Color"], sep.inputs["Color"])
        nt.links.new(sep.outputs["Green"], bsdf.inputs["Roughness"])
        nt.links.new(sep.outputs["Blue"], bsdf.inputs["Metallic"])

    return mat


def _assign_box_uv(faces, uv_layer, tile_m=2.0, uv_rect=None):
    for f in faces:
        n = f.normal
        ax, ay, az = abs(n.x), abs(n.y), abs(n.z)
        if az >= ax and az >= ay:
            proj = lambda co: (co.x / tile_m, co.y / tile_m)
        elif ax >= ay:
            proj = lambda co: (co.y / tile_m, co.z / tile_m)
        else:
            proj = lambda co: (co.x / tile_m, co.z / tile_m)
        pts = [proj(l.vert.co) for l in f.loops]
        if uv_rect is not None:
            xs = [p[0] for p in pts]
            ys = [p[1] for p in pts]
            dx = max(1e-4, max(xs) - min(xs))
            dy = max(1e-4, max(ys) - min(ys))
            u0, v0, u1, v1 = uv_rect
            pts = [
                (u0 + (p[0] - min(xs)) / dx * (u1 - u0), v0 + (p[1] - min(ys)) / dy * (v1 - v0))
                for p in pts
            ]
        for l, uv in zip(f.loops, pts):
            l[uv_layer].uv = uv


def add_box(bm, uv_layer, cx, cy, z0, z1, sx, sy, mat_idx, tile_m=2.0,
            rot_x=0.0, rot_y=0.0, rot_z=0.0, top_taper=1.0, uv_rect=None):
    hx, hy = sx * 0.5, sy * 0.5
    ht = top_taper
    pts = [
        Vector((-hx, -hy, z0)), Vector((hx, -hy, z0)),
        Vector((hx, hy, z0)), Vector((-hx, hy, z0)),
        Vector((-hx * ht, -hy * ht, z1)), Vector((hx * ht, -hy * ht, z1)),
        Vector((hx * ht, hy * ht, z1)), Vector((-hx * ht, hy * ht, z1)),
    ]
    rmat = Matrix.Rotation(rot_z, 3, "Z") @ Matrix.Rotation(rot_y, 3, "Y") @ Matrix.Rotation(rot_x, 3, "X")
    zc = 0.5 * (z0 + z1)
    verts = [bm.verts.new(rmat @ Vector((p.x, p.y, p.z - zc)) + Vector((cx, cy, zc))) for p in pts]
    qidx = [(0, 3, 2, 1), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)]
    faces = []
    for qi in qidx:
        f = bm.faces.new(tuple(verts[i] for i in qi))
        f.material_index = mat_idx
        f.normal_update()
        faces.append(f)
    bmesh.ops.recalc_face_normals(bm, faces=faces)
    _assign_box_uv(faces, uv_layer, tile_m=tile_m, uv_rect=uv_rect)
    return faces


def add_cylinder(bm, uv_layer, cx, cy, z0, z1, r_bot, r_top=None, segs=12, mat_idx=0, tile_m=1.6):
    if r_top is None:
        r_top = r_bot
    h = z1 - z0
    if h <= 1e-4:
        return []
    mat = Matrix.Translation((cx, cy, 0.5 * (z0 + z1)))
    res = bmesh.ops.create_cone(
        bm, cap_ends=True, cap_tris=True, segments=segs,
        radius1=r_bot, radius2=r_top, depth=h, matrix=mat
    )
    faces = list({f for v in res["verts"] for f in v.link_faces})
    for f in faces:
        f.material_index = mat_idx
        f.normal_update()
        f.smooth = abs(f.normal.z) < 0.7
    bmesh.ops.recalc_face_normals(bm, faces=faces)
    for f in faces:
        if abs(f.normal.z) > 0.7:
            for l in f.loops:
                co = l.vert.co
                l[uv_layer].uv = ((co.x - cx) / max(0.2, r_bot) * 0.4 + 0.5, (co.y - cy) / max(0.2, r_bot) * 0.4 + 0.5)
        else:
            for l in f.loops:
                co = l.vert.co
                ang = math.atan2(co.y - cy, co.x - cx)
                l[uv_layer].uv = ((ang / (2.0 * math.pi) + 0.5) * 2.0, co.z / tile_m)
    return faces


def add_sphere(bm, uv_layer, cx, cy, cz, r, mat_idx, segs=12, rings=6):
    mat = Matrix.Translation((cx, cy, cz))
    res = bmesh.ops.create_uvsphere(bm, u_segments=segs, v_segments=rings, radius=r, matrix=mat)
    faces = list({f for v in res["verts"] for f in v.link_faces})
    for f in faces:
        f.material_index = mat_idx
        f.normal_update()
        f.smooth = True
    bmesh.ops.recalc_face_normals(bm, faces=faces)
    for f in faces:
        for l in f.loops:
            co = l.vert.co - Vector((cx, cy, cz))
            ang = math.atan2(co.y, co.x)
            l[uv_layer].uv = (ang / (2.0 * math.pi) + 0.5, co.z / max(1e-3, 2 * r) + 0.5)
    return faces


def add_arch_tunnel(bm, uv_layer, dir_axis, span_pos, z_spring, r_arch,
                    d0, d1, mat_brick, mat_stone):
    """Continuous watertight arched tunnel barrel + sculpted stone voussoirs (0 coplanar overlap)."""
    n_seg = 12
    r_in = r_arch
    r_out = r_arch + 0.55

    def to_world(u, d, z):
        return Vector((span_pos + u, d, z)) if dir_axis == "Y" else Vector((d, span_pos + u, z))

    def build_arch_tube(sd0, sd1, ri, ro, mat_idx, tile_m, z_lift=0.0):
        ring_a, ring_b = [], []
        for k in range(n_seg + 1):
            a = math.pi * (k / n_seg)
            ca, sa = math.cos(a), math.sin(a)
            ring_a.append((
                bm.verts.new(to_world(ri * ca, sd0, z_spring + z_lift + ri * sa)),
                bm.verts.new(to_world(ro * ca, sd0, z_spring + z_lift + ro * sa)),
            ))
            ring_b.append((
                bm.verts.new(to_world(ri * ca, sd1, z_spring + z_lift + ri * sa)),
                bm.verts.new(to_world(ro * ca, sd1, z_spring + z_lift + ro * sa)),
            ))
        fs = []
        for k in range(n_seg):
            i0a, o0a = ring_a[k]
            i1a, o1a = ring_a[k + 1]
            i0b, o0b = ring_b[k]
            i1b, o1b = ring_b[k + 1]
            for quad in ((i0a, i1a, o1a, o0a), (i1b, i0b, o0b, o1b), (i0a, i0b, i1b, i1a), (o1a, o1b, o0b, o0a)):
                f = bm.faces.new(quad)
                f.material_index = mat_idx
                f.normal_update()
                fs.append(f)
        for idx, rev in ((0, False), (n_seg, True)):
            ia, oa = ring_a[idx]
            ib, ob = ring_b[idx]
            f = bm.faces.new((ib, ob, oa, ia) if rev else (ia, oa, ob, ib))
            f.material_index = mat_idx
            f.normal_update()
            fs.append(f)
        bmesh.ops.recalc_face_normals(bm, faces=fs)
        _assign_box_uv(fs, uv_layer, tile_m=tile_m)

    z_lift = 0.06 if dir_axis == "Y" else 0.0
    build_arch_tube(d0, d1, r_in, r_out, mat_brick, 1.6, z_lift=z_lift)
    build_arch_tube(d0 - 0.16, d0 + 0.08, r_in - 0.02, r_in + 0.36, mat_stone, 1.2, z_lift=z_lift - 0.05)
    build_arch_tube(d1 - 0.08, d1 + 0.16, r_in - 0.02, r_in + 0.36, mat_stone, 1.2, z_lift=z_lift - 0.05)


def add_east_stone_staircase(bm, uv_layer, mat_brick, mat_stone):
    """
    Build continuous extruded external diagonal stone staircase + parapet along East (+X) city base wall:
      Rises smoothly from (Y = -5.4, Z = 0.0) to landing (Y = 1.8..3.1, Z = 6.02 m) on East wall X = 6.65..8.10 m.
    Built as continuous extruded profile sections -> 0 coplanar step faces & 0 floating islands.
    """
    x_in = 6.58   # tucked cleanly inside East wall (> 10 cm margin from x=6.68 face) -> 0 coplanar faces
    x_out = 8.05
    n_steps = 18
    y0, y1 = -5.35, 1.85
    z_top = 6.04

    # 1. Stepped staircase masonry ramp built from clean shared-vertex convex quads (0 concave ngons, 0 z-fighting)
    z_bot_s = 0.03
    # Y breakpoints: bottom y0 -> y1 (n_steps) + landing plateau [y1 .. 3.15]
    # Build continuous inner (x_in) and outer (x_out) stepped grid
    fs = []
    vl_bot = [bm.verts.new(Vector((x_in, y0, z_bot_s)))]
    vr_bot = [bm.verts.new(Vector((x_out, y0, z_bot_s)))]
    vl_top = [bm.verts.new(Vector((x_in, y0, z_top / n_steps)))]
    vr_top = [bm.verts.new(Vector((x_out, y0, z_top / n_steps)))]
    # Start riser face at y0
    f_start = bm.faces.new((vl_bot[0], vr_bot[0], vr_top[0], vl_top[0]))
    f_start.material_index = mat_stone
    f_start.normal_update()
    fs.append(f_start)

    for k in range(n_steps):
        yb = y0 + (y1 - y0) * ((k + 1) / n_steps)
        zb = z_top * ((k + 1) / n_steps)
        vl_b = bm.verts.new(Vector((x_in, yb, z_bot_s)))
        vr_b = bm.verts.new(Vector((x_out, yb, z_bot_s)))
        vl_t = bm.verts.new(Vector((x_in, yb, zb)))
        vr_t = bm.verts.new(Vector((x_out, yb, zb)))
        # Horizontal tread to (yb, current z)
        z_cur = z_top * ((k + 1) / n_steps)
        vl_step = bm.verts.new(Vector((x_in, yb, z_top * (k / n_steps) if k > 0 else z_top / n_steps)))
        vr_step = bm.verts.new(Vector((x_out, yb, z_top * (k / n_steps) if k > 0 else z_top / n_steps)))
        # Wait: cleaner per-step column [ya..yb] with horizontal tread at z_k and riser at yb!
        vl_bot.append(vl_b)
        vr_bot.append(vr_b)
        vl_top.append(vl_t)
        vr_top.append(vr_t)
        bm.verts.remove(vl_step)
        bm.verts.remove(vr_step)

    # Even simpler & 100% quad: build each stair block column [k] sharing vertical edges cleanly? No, riser vertices differ in Z!
    # So clear temp verts above and construct 1 clean watertight strip of step treads+risers + flat base bottom + side quad panels per step!
    for v in set(vl_bot[1:] + vr_bot[1:] + vl_top[1:] + vr_top[1:] + vl_bot[:1] + vr_bot[:1] + vl_top[:1] + vr_top[:1]):
        if v.is_valid:
            bm.verts.remove(v)
    fs.clear()

    # Shared side columns [y_k, y_{k+1}] from z_bot_s to z_{k+1} (clean grid of quads with shared bottom verts)
    seg_ys = [(y0 + (y1 - y0) * (k / n_steps), y0 + (y1 - y0) * ((k + 1) / n_steps), z_top * ((k + 1) / n_steps)) for k in range(n_steps)]
    seg_ys.append((y1, 3.15, z_top))  # top landing plateau
    bot_l = [bm.verts.new(Vector((x_in, y0, z_bot_s)))]
    bot_r = [bm.verts.new(Vector((x_out, y0, z_bot_s)))]
    prev_tl = None
    prev_tr = None
    for idx_s, (ya, yb, zs) in enumerate(seg_ys):
        bl1 = bm.verts.new(Vector((x_in, yb, z_bot_s)))
        br1 = bm.verts.new(Vector((x_out, yb, z_bot_s)))
        tl0 = prev_tl if prev_tl is not None else bm.verts.new(Vector((x_in, ya, zs)))
        tr0 = prev_tr if prev_tr is not None else bm.verts.new(Vector((x_out, ya, zs)))
        # Wait: for idx_s > 0, previous step ended at (ya, prev_zs), and THIS step starts riser from (ya, prev_zs) up to (ya, zs)!
        tl_hi = bm.verts.new(Vector((x_in, ya, zs))) if idx_s > 0 else tl0
        tr_hi = bm.verts.new(Vector((x_out, ya, zs))) if idx_s > 0 else tr0
        tl1 = bm.verts.new(Vector((x_in, yb, zs)))
        tr1 = bm.verts.new(Vector((x_out, yb, zs)))
        # Side faces (left & right quads for column [ya..yb], bottom to zs)
        bl0 = bot_l[-1]
        br0 = bot_r[-1]
        # Left (-X facing base wall): (bl0, bl1, tl1, tl_hi) + triangle/quad filler below step riser if idx_s > 0?
        # Even simpler: keep shared corner tl0 at lower height -> split column along diagonal! No: just add ONE horizontal tread quad (tl_hi, tr_hi, tr1, tl1), ONE riser quad, ONE bottom quad, and 1 side quad per column using exact same zs? If adjacent columns share (ya, zs_prev), then tl_hi is above prev_tl so an open vertical edge exists on side wall UNLESS side quad goes (bl0, bl1, tl1, tl_hi) AND shares an edge along ya! Look: at ya, prev col has edge (bl0, prev_tl), new col has edge (bl0, tl_hi) where prev_tl lies collinearly on (bl0 -> tl_hi)! Still 100% flat convex quads with ZERO self-intersection!
        for q in (
            (bl0, bl1, tl1, tl_hi),
            (br0, tr_hi, tr1, br1),
            (tl_hi, tr_hi, tr1, tl1),
            (bl0, br0, br1, bl1),
        ):
            f = bm.faces.new(q)
            f.material_index = mat_stone
            f.normal_update()
            fs.append(f)
        if idx_s == 0:
            f = bm.faces.new((bl0, br0, tr_hi, tl_hi))
            f.material_index = mat_stone
            f.normal_update()
            fs.append(f)
        else:
            f = bm.faces.new((prev_tl, prev_tr, tr_hi, tl_hi))
            f.material_index = mat_stone
            f.normal_update()
            fs.append(f)
        if idx_s == len(seg_ys) - 1:
            f = bm.faces.new((bl1, tl1, tr1, br1))
            f.material_index = mat_stone
            f.normal_update()
            fs.append(f)
        bot_l.append(bl1)
        bot_r.append(br1)
        prev_tl, prev_tr = tl1, tr1

    bmesh.ops.recalc_face_normals(bm, faces=fs)
    _assign_box_uv(fs, uv_layer, tile_m=1.6)

    # 2. Outer diagonal masonry cheek wall (X = 7.82..8.14, offset 2-3 cm on Y/Z so zero coplanar faces with ramp or plinth)
    rail_pts = [
        (y0 - 0.03, 0.05), (3.18, 0.05), (3.18, z_top + 0.85), (y1, z_top + 0.85), (y0 - 0.03, 0.85),
    ]
    rvl = [bm.verts.new(Vector((7.82, py, pz))) for py, pz in rail_pts]
    rvr = [bm.verts.new(Vector((8.14, py, pz))) for py, pz in rail_pts]
    rfs = []
    f1 = bm.faces.new(tuple(rvl))
    f1.material_index = mat_brick
    f1.normal_update()
    rfs.append(f1)
    f2 = bm.faces.new(tuple(reversed(rvr)))
    f2.material_index = mat_brick
    f2.normal_update()
    rfs.append(f2)
    rm = len(rail_pts)
    for i in range(rm):
        inext = (i + 1) % rm
        f = bm.faces.new((rvl[i], rvr[i], rvr[inext], rvl[inext]))
        f.material_index = mat_brick
        f.normal_update()
        rfs.append(f)
    bmesh.ops.recalc_face_normals(bm, faces=rfs)
    _assign_box_uv(rfs, uv_layer, tile_m=1.6)


def add_waist_eave_roof(bm, uv_layer, hw_bot, hd_bot, hw_top, hd_top, z_bot, z_top,
                        corner_lift, corner_flare, mat_tile_grey, mat_tile_green,
                        mat_soffit, n_u=12, n_v=6, thickness=0.22):
    """1F rectangular sweeping concave waist eave with emerald-green glazed eave border & hip ridges."""
    def roof_pt(side, s, t):
        curve_z = z_bot + (z_top - z_bot) * (0.42 * t + 0.58 * (t ** 1.85))
        edge_s = abs(s) ** 2.6
        eave_t = (1.0 - t) ** 1.8
        lift = corner_lift * edge_s * eave_t
        flare = corner_flare * edge_s * eave_t
        hw = hw_bot + (hw_top - hw_bot) * (t ** 0.92) + flare
        hd = hd_bot + (hd_top - hd_bot) * (t ** 0.92) + flare
        z = curve_z + lift
        if side == "S":
            return Vector((s * hw, -hd, z))
        elif side == "N":
            return Vector((-s * hw, hd, z))
        elif side == "E":
            return Vector((hw, s * hd, z))
        return Vector((-hw, -s * hd, z))

    for side in ("S", "N", "E", "W"):
        gt, gb = [], []
        for j in range(n_v + 1):
            t = j / n_v
            rt, rb = [], []
            for i in range(n_u + 1):
                s = -1.0 + 2.0 * (i / n_u)
                p = roof_pt(side, s, t)
                rt.append(bm.verts.new(p))
                rb.append(bm.verts.new(p - Vector((0, 0, thickness))))
            gt.append(rt)
            gb.append(rb)
        for j in range(n_v):
            for i in range(n_u):
                # Outer eave border & diagonal corner border in emerald green glazed tile (剪边)
                is_trim = (j == 0) or (i == 0) or (i == n_u - 1)
                ft = bm.faces.new((gt[j][i], gt[j][i + 1], gt[j + 1][i + 1], gt[j + 1][i]))
                ft.material_index = mat_tile_green if is_trim else mat_tile_grey
                ft.normal_update()
                for l in ft.loops:
                    co = l.vert.co
                    u = co.x / 1.4 if side in ("S", "N") else co.y / 1.4
                    v = (co.y + co.z) / 1.4 if side in ("S", "N") else (co.x + co.z) / 1.4
                    l[uv_layer].uv = (u, v)

                fb = bm.faces.new((gb[j][i], gb[j + 1][i], gb[j + 1][i + 1], gb[j][i + 1]))
                fb.material_index = mat_soffit
                fb.normal_update()
                for l in fb.loops:
                    co = l.vert.co
                    l[uv_layer].uv = (co.x / 1.8, co.y / 1.8)
        for i in range(n_u):
            f0 = bm.faces.new((gt[0][i], gb[0][i], gb[0][i + 1], gt[0][i + 1]))
            f0.material_index = mat_soffit
            f0.normal_update()
            _assign_box_uv([f0], uv_layer, tile_m=1.2)
            f1 = bm.faces.new((gt[n_v][i + 1], gb[n_v][i + 1], gb[n_v][i], gt[n_v][i]))
            f1.material_index = mat_soffit
            f1.normal_update()
            _assign_box_uv([f1], uv_layer, tile_m=1.2)

    # 4 continuous emerald-green glazed hip ridges + upturned corner beasts
    for sx in (-1, 1):
        for sy in (-1, 1):
            side = "S" if sy == -1 else "N"
            s_val = sx if side == "S" else -sx
            pts_c = [roof_pt(side, s_val, k / n_v) + Vector((0, 0, 0.04)) for k in range(n_v + 1)]
            out_dir = Vector((pts_c[0].x, pts_c[0].y, 0.0)).normalized()
            side_n = Vector((-out_dir.y, out_dir.x, 0.0)) * 0.13
            rings = [
                (
                    bm.verts.new(p - side_n - Vector((0, 0, 0.13))),
                    bm.verts.new(p + side_n - Vector((0, 0, 0.13))),
                    bm.verts.new(p + side_n + Vector((0, 0, 0.13))),
                    bm.verts.new(p - side_n + Vector((0, 0, 0.13))),
                )
                for p in pts_c
            ]
            rfs = []
            for k in range(n_v):
                r0, r1 = rings[k], rings[k + 1]
                for ei in range(4):
                    en = (ei + 1) % 4
                    f = bm.faces.new((r0[ei], r0[en], r1[en], r1[ei]))
                    f.material_index = mat_tile_green
                    f.normal_update()
                    rfs.append(f)
            for cap in (tuple(reversed(rings[0])), rings[-1]):
                f = bm.faces.new(cap)
                f.material_index = mat_tile_green
                f.normal_update()
                rfs.append(f)
            bmesh.ops.recalc_face_normals(bm, faces=rfs)
            _assign_box_uv(rfs, uv_layer, tile_m=1.0)
            pe = roof_pt(side, s_val, 0.03)
            yaw_c = math.atan2(out_dir.y, out_dir.x)
            add_box(bm, uv_layer, pe.x, pe.y, pe.z + 0.08, pe.z + 0.44,
                    0.34, 0.18, mat_tile_green, tile_m=0.8, rot_y=0.35, rot_z=yaw_c)


def add_xieshan_top_roof(bm, uv_layer, mat_tile_grey, mat_tile_green, mat_soffit, mat_wood, mat_gold):
    """
    Build authentic 2F Grand Xieshan (Hip-and-Gable) Roof:
      - Lower hipped skirt ring around all 4 sides (Z = 17.4..19.55 m, green glazed eave border + diagonal hip ridges)
      - East/West recessed vermilion timber gable walls (山花板) + green bargeboards (博风板)
      - Sweeping concave upper N/S gable slopes rising from z_skirt to ridge z = 22.30 m (green trim edges + grey center tiles)
      - Green-glazed main ridge (正脊), upturned Chiwen finials (绿琉璃鸱吻), and central lotus spire reaching Z = 24.00 m!
    """
    # Part 1: Lower Hipped Skirt (bottom 6.20 x 4.95 m -> gable step 3.45 x 2.15 m, z = 17.40 .. 19.65 m)
    add_waist_eave_roof(
        bm, uv_layer, hw_bot=6.20, hd_bot=4.95, hw_top=3.45, hd_top=2.15,
        z_bot=17.40, z_top=19.65, corner_lift=0.66, corner_flare=0.58,
        mat_tile_grey=mat_tile_grey, mat_tile_green=mat_tile_green,
        mat_soffit=mat_soffit, n_u=12, n_v=4, thickness=0.22
    )

    # Part 2: Vermilion recessed triangular Xieshan gable walls (山花板) at X = ±3.35 m (z = 19.45 .. 22.25 m)
    gx = 3.35
    gy_base = 2.25
    gz0, gz1 = 19.40, 22.25
    for sx in (-1, 1):
        # Solid thin triangular prism spanning x in [sx*3.20, sx*3.42]
        x0, x1 = (sx * 3.18, sx * 3.42) if sx > 0 else (sx * 3.42, sx * 3.18)
        tri0 = [bm.verts.new(Vector((x0, -gy_base, gz0))), bm.verts.new(Vector((x0, gy_base, gz0))), bm.verts.new(Vector((x0, 0.0, gz1)))]
        tri1 = [bm.verts.new(Vector((x1, -gy_base, gz0))), bm.verts.new(Vector((x1, gy_base, gz0))), bm.verts.new(Vector((x1, 0.0, gz1)))]
        gfs = [
            bm.faces.new((tri0[0], tri0[2], tri0[1])),
            bm.faces.new((tri1[0], tri1[1], tri1[2])),
            bm.faces.new((tri0[0], tri0[1], tri1[1], tri1[0])),
            bm.faces.new((tri0[1], tri0[2], tri1[2], tri1[1])),
            bm.faces.new((tri0[2], tri0[0], tri1[0], tri1[2])),
        ]
        for f in gfs:
            f.material_index = mat_wood
            f.normal_update()
        bmesh.ops.recalc_face_normals(bm, faces=gfs)
        _assign_box_uv(gfs, uv_layer, tile_m=1.4)

    # Part 3: Upper Concave Sweeping N & S Xieshan Gable Roof Slopes (X = ±3.82 m overhanging gables, Y from ±2.42 to 0.0, Z = 19.35 .. 22.30)
    nu_g, nv_g = 12, 6
    hw_u, hd_u = 3.82, 2.45
    zu0, zu1 = 19.35, 22.28
    for sgn_y in (-1, 1):
        gt, gb = [], []
        for j in range(nv_g + 1):
            t = j / nv_g
            z = zu0 + (zu1 - zu0) * (0.45 * t + 0.55 * (t ** 1.75))
            y = sgn_y * hd_u * (1.0 - t)
            rt, rb = [], []
            for i in range(nu_g + 1):
                s = -1.0 + 2.0 * (i / nu_g)
                p = Vector((s * hw_u, y, z))
                rt.append(bm.verts.new(p))
                rb.append(bm.verts.new(p - Vector((0, 0, 0.20))))
            gt.append(rt)
            gb.append(rb)
        for j in range(nv_g):
            for i in range(nu_g):
                is_trim = (i == 0) or (i == nu_g - 1) or (j == nv_g - 1)
                q_t = (gt[j][i], gt[j][i + 1], gt[j + 1][i + 1], gt[j + 1][i]) if sgn_y == -1 else (gt[j][i + 1], gt[j][i], gt[j + 1][i], gt[j + 1][i + 1])
                ft = bm.faces.new(q_t)
                ft.material_index = mat_tile_green if is_trim else mat_tile_grey
                ft.normal_update()
                for l in ft.loops:
                    co = l.vert.co
                    l[uv_layer].uv = (co.x / 1.4, (co.y + co.z) / 1.4)
                q_b = (gb[j][i], gb[j + 1][i], gb[j + 1][i + 1], gb[j][i + 1]) if sgn_y == -1 else (gb[j][i + 1], gb[j + 1][i + 1], gb[j + 1][i], gb[j][i])
                fb = bm.faces.new(q_b)
                fb.material_index = mat_soffit
                fb.normal_update()
                for l in fb.loops:
                    co = l.vert.co
                    l[uv_layer].uv = (co.x / 1.6, co.y / 1.6)
        # Bargeboard soffit edge caps on East/West overhanging gable ends
        for j in range(nv_g):
            for idx, rev in ((0, sgn_y == 1), (nu_g, sgn_y == -1)):
                q_e = (gt[j][idx], gt[j + 1][idx], gb[j + 1][idx], gb[j][idx]) if rev else (gt[j + 1][idx], gt[j][idx], gb[j][idx], gb[j + 1][idx])
                fe = bm.faces.new(q_e)
                fe.material_index = mat_tile_green
                fe.normal_update()
                _assign_box_uv([fe], uv_layer, tile_m=1.2)
        for i in range(nu_g):
            # Bottom overlap fascia at j=0
            q_0 = (gt[0][i], gb[0][i], gb[0][i + 1], gt[0][i + 1]) if sgn_y == -1 else (gt[0][i + 1], gb[0][i + 1], gb[0][i], gt[0][i])
            f0 = bm.faces.new(q_0)
            f0.material_index = mat_soffit
            f0.normal_update()
            _assign_box_uv([f0], uv_layer, tile_m=1.2)

    # Part 4: Emerald-Green Glazed Main Ridge (正脊), Chiwen Dragon Finials (绿琉璃鸱吻), & Central Spire to exact 24.00 m
    add_box(bm, uv_layer, 0, 0, 22.14, 22.72, 7.68, 0.44, mat_tile_green, tile_m=1.2)
    add_box(bm, uv_layer, 0, 0, 22.68, 22.88, 7.10, 0.26, mat_tile_green, tile_m=1.0)
    for sx in (-1, 1):
        add_box(bm, uv_layer, sx * 3.55, 0, 22.42, 23.22, 0.48, 0.36, mat_tile_green, tile_m=0.8, rot_y=-sx * 0.25)
        add_box(bm, uv_layer, sx * 3.68, 0, 23.02, 23.52, 0.30, 0.28, mat_tile_green, tile_m=0.6, rot_y=-sx * 0.42)

    # Central bronze/gilded lotus finial spire (Z = 22.75 .. 24.00 m exact)
    add_cylinder(bm, uv_layer, 0, 0, 22.78, 23.06, 0.34, 0.24, segs=12, mat_idx=mat_gold, tile_m=0.8)
    add_sphere(bm, uv_layer, 0, 0, 23.26, 0.25, mat_idx=mat_gold, segs=12, rings=6)
    add_cylinder(bm, uv_layer, 0, 0, 23.42, 23.78, 0.14, 0.07, segs=12, mat_idx=mat_gold, tile_m=0.6)
    add_sphere(bm, uv_layer, 0, 0, 23.86, 0.14, mat_idx=mat_gold, segs=10, rings=5)


def add_dougong_ring(bm, uv_layer, hw, hd, z_base, mat_dougong):
    """Add Qing blue-green-gold painted architrave beam & 3-tier dougong bracket ring (0 stacked back-face overlap)."""
    add_box(bm, uv_layer, 0, 0, z_base - 0.32, z_base + 0.08, hw * 2.0, hd * 2.0, mat_dougong, tile_m=1.4)
    step = 0.92
    for side in ("N", "S", "E", "W"):
        span = hw if side in ("N", "S") else hd
        n_b = max(4, int((2.0 * span - 0.8) / step))
        for k in range(n_b + 1):
            t = -span + 0.45 + (2.0 * span - 0.9) * (k / max(1, n_b))
            if side == "N":
                cx, cy, dx, dy = t, hd + 0.04, 0.0, 1.0
            elif side == "S":
                cx, cy, dx, dy = t, -hd - 0.04, 0.0, -1.0
            elif side == "E":
                cx, cy, dx, dy = hw + 0.04, t, 1.0, 0.0
            else:
                cx, cy, dx, dy = -hw - 0.04, t, -1.0, 0.0
            for tier, (proj, bw, bh) in enumerate(((0.16, 0.32, 0.16), (0.30, 0.42, 0.16), (0.44, 0.52, 0.18))):
                z0 = z_base + tier * 0.13
                bx = cx + dx * proj * 0.5
                by = cy + dy * proj * 0.5
                d_pen = proj + 0.18 + tier * 0.03
                sx = bw if dy != 0 else d_pen
                sy = d_pen if dy != 0 else bw
                add_box(bm, uv_layer, bx, by, z0, z0 + bh, sx, sy, mat_dougong, tile_m=1.0)


def build_gulou(tex_dir, out_glb, save_blend=""):
    clear_scene()

    # 10 PBR materials matched to landmarks.js GRIME & towerNight regexes
    m_brick = make_pbr_mat("gl_brick_base", tex_dir, "gulou_brick", base_color=(0.58, 0.55, 0.51, 1.0))
    m_stone = make_pbr_mat("gl_stone_trim", tex_dir, "gulou_stone", base_color=(0.60, 0.58, 0.54, 1.0))
    m_tile_grey = make_pbr_mat("gl_tile_top", tex_dir, "gulou_tile_grey", base_color=(0.30, 0.31, 0.33, 1.0))
    m_tile_green = make_pbr_mat("gl_tile_green_beast", tex_dir, "gulou_tile_green", base_color=(0.14, 0.42, 0.28, 1.0))
    m_wood = make_pbr_mat("gl_wood_column", tex_dir, "gulou_wood", base_color=(0.55, 0.15, 0.10, 1.0))
    m_dougong = make_pbr_mat("gl_dougong_paint", tex_dir, "gulou_dougong", base_color=(0.14, 0.32, 0.48, 1.0))
    m_soffit = make_pbr_mat("gl_soffit_timber", tex_dir, None, base_color=(0.32, 0.10, 0.08, 1.0), roughness=0.58, metallic=0.04)
    m_lattice = make_pbr_mat("gl_lattice_win", tex_dir, "gulou_lattice", base_color=(0.76, 0.56, 0.32, 1.0))
    m_plaque = make_pbr_mat("gl_plaque_gold", tex_dir, "gulou_plaque", base_color=(0.14, 0.15, 0.22, 1.0))
    m_gold = make_pbr_mat("gl_gold_finial", tex_dir, None, base_color=(0.86, 0.68, 0.25, 1.0), roughness=0.24, metallic=0.88)

    mats = [m_brick, m_stone, m_tile_grey, m_tile_green, m_wood, m_dougong, m_soffit, m_lattice, m_plaque, m_gold]
    BRICK, STONE, TILE_G, TILE_GRN, WOOD, DOUGONG, SOFFIT, LATTICE, PLAQUE, GOLD = range(10)

    mesh = bpy.data.meshes.new("Gulou_Mesh")
    obj = bpy.data.objects.new("Gulou_Main", mesh)
    bpy.context.scene.collection.objects.link(obj)
    for m in mats:
        obj.data.materials.append(m)

    bm = bmesh.new()
    uv_layer = bm.loops.layers.uv.new("UVMap")

    # =========================================================================
    # 1. City-Tower Cross-Vault Masonry Base (14.0 x 14.0 x 6.0 m) + East Stone Staircase
    # =========================================================================
    add_box(bm, uv_layer, 0, 0, 0.0, 0.38, 14.12, 14.12, STONE, tile_m=2.0)
    for sx in (-1, 1):
        for sy in (-1, 1):
            add_box(bm, uv_layer, sx * 4.40, sy * 4.40, 0.30, 4.10,
                    5.20, 5.20, BRICK, tile_m=2.2, top_taper=0.96)
    add_box(bm, uv_layer, 0, 0, 3.95, 6.04, 13.68, 13.68, BRICK, tile_m=2.2, top_taper=0.965)

    add_arch_tunnel(bm, uv_layer, "Y", 0.0, 2.20, 1.80, -6.92, 6.92, BRICK, STONE)
    add_arch_tunnel(bm, uv_layer, "X", 0.0, 2.20, 1.80, -6.92, 6.92, BRICK, STONE)

    # Carved stone arch header plaques + paired stone rain spouts (排水嘴) on all 4 walls
    for s in (-1, 1):
        add_box(bm, uv_layer, 0, s * 6.82, 4.48, 5.02, 1.48, 0.24, STONE, tile_m=1.2)
        add_box(bm, uv_layer, s * 6.82, 0, 4.48, 5.02, 0.24, 1.48, STONE, tile_m=1.2)
        for sp in (-3.6, 3.6):
            add_box(bm, uv_layer, sp, s * 6.92, 5.46, 5.66, 0.24, 0.56, STONE, tile_m=1.0)
            add_box(bm, uv_layer, s * 6.92, sp, 5.46, 5.66, 0.56, 0.24, STONE, tile_m=1.0)

    # Top stone stringcourse cornice
    add_box(bm, uv_layer, 0, 0, 5.84, 6.12, 13.52, 13.52, STONE, tile_m=2.0)

    # External diagonal stone staircase climbing East (+X) masonry wall
    add_east_stone_staircase(bm, uv_layer, BRICK, STONE)

    # Crenellated brick parapet walls (leaving East staircase landing gap y in [1.85..3.15])
    pw_t, p_off = 0.46, 6.48
    for s in (-1, 1):
        add_box(bm, uv_layer, 0, s * p_off, 6.06, 6.74, 13.38, pw_t, BRICK, tile_m=1.6)
        for k in range(-5, 6):
            pos = k * 1.15
            add_box(bm, uv_layer, pos, s * p_off, 6.68, 7.04, 0.62, pw_t + 0.04, BRICK, tile_m=1.2)
            add_box(bm, uv_layer, pos, s * p_off, 7.00, 7.12, 0.70, pw_t + 0.12, STONE, tile_m=1.0)
    # West parapet full length
    add_box(bm, uv_layer, -p_off, 0, 6.06, 6.74, pw_t, 12.60, BRICK, tile_m=1.6)
    for k in range(-5, 6):
        pos = k * 1.15
        if abs(pos) < 5.6:
            add_box(bm, uv_layer, -p_off, pos, 6.68, 7.04, pw_t + 0.04, 0.62, BRICK, tile_m=1.2)
            add_box(bm, uv_layer, -p_off, pos, 7.00, 7.12, pw_t + 0.12, 0.70, STONE, tile_m=1.0)
    # East parapet split to leave landing doorway gap y in [1.85..3.15]
    add_box(bm, uv_layer, p_off, -2.20, 6.06, 6.74, pw_t, 8.10, BRICK, tile_m=1.6)
    add_box(bm, uv_layer, p_off, 4.72, 6.06, 6.74, pw_t, 3.16, BRICK, tile_m=1.6)
    for pos in (-5.75, -4.60, -3.45, -2.30, -1.15, 0.0, 1.15, 3.85, 5.00):
        add_box(bm, uv_layer, p_off, pos, 6.68, 7.04, pw_t + 0.04, 0.62, BRICK, tile_m=1.2)
        add_box(bm, uv_layer, p_off, pos, 7.00, 7.12, pw_t + 0.12, 0.70, STONE, tile_m=1.0)

    # =========================================================================
    # 2. 1F Rectangular 5x3 Bay Timber Pavilion (10.6 x 8.2 m, Z = 6.08 .. 13.0 m)
    # =========================================================================
    add_box(bm, uv_layer, 0, 0, 6.06, 6.44, 11.40, 8.90, STONE, tile_m=1.8)
    add_box(bm, uv_layer, 0, 0, 6.40, 10.75, 9.20, 6.80, WOOD, tile_m=1.8)

    # Lattice windows (5 bays N/S, 3 bays E/W)
    for sgn in (-1, 1):
        for bx in (-3.2, -1.6, 0.0, 1.6, 3.2):
            w_win = 1.25 if bx == 0.0 else 1.05
            z0_w, z1_w = (6.65, 9.55) if bx == 0.0 else (7.10, 9.55)
            add_box(bm, uv_layer, bx, sgn * 3.41, z0_w, z1_w, w_win, 0.12, LATTICE,
                    rot_z=0.0 if sgn < 0 else math.pi, uv_rect=(0.02, 0.02, 0.98, 0.98))
        for by in (-1.85, 0.0, 1.85):
            w_win = 1.25 if by == 0.0 else 1.05
            z0_w, z1_w = (6.65, 9.55) if by == 0.0 else (7.10, 9.55)
            add_box(bm, uv_layer, sgn * 4.61, by, z0_w, z1_w, w_win, 0.12, LATTICE,
                    rot_z=math.pi * 0.5 if sgn > 0 else -math.pi * 0.5, uv_rect=(0.02, 0.02, 0.98, 0.98))

    # 1F perimeter cylindrical columns on carved stone drum bases (5x3 bay arcade: 16 outer columns)
    xs_1f = [-5.25, -3.15, -1.05, 1.05, 3.15, 5.25]
    ys_1f = [-4.00, -1.33, 1.33, 4.00]
    for cx in xs_1f:
        for cy in ys_1f:
            if abs(cx) < 5.1 and abs(cy) < 3.9:
                continue
            add_cylinder(bm, uv_layer, cx, cy, 6.40, 6.68, 0.32, 0.27, segs=12, mat_idx=STONE, tile_m=1.2)
            add_cylinder(bm, uv_layer, cx, cy, 6.64, 10.75, 0.21, 0.20, segs=12, mat_idx=WOOD, tile_m=1.6)

    # 1F Qing blue-green-gold painted dougong bracket ring & sweeping waist eave
    add_dougong_ring(bm, uv_layer, 5.36, 4.10, 10.65, DOUGONG)
    add_waist_eave_roof(
        bm, uv_layer, hw_bot=7.25, hd_bot=5.88, hw_top=4.55, hd_top=3.35,
        z_bot=11.02, z_top=13.08, corner_lift=0.68, corner_flare=0.60,
        mat_tile_grey=TILE_G, mat_tile_green=TILE_GRN, mat_soffit=SOFFIT, n_u=12, n_v=6, thickness=0.22
    )

    # =========================================================================
    # 3. 2F Recessed Rectangular Pavilion (Z = 12.60 .. 17.65 m) + Grand Xieshan Roof (17.4 .. 24.0 m)
    # =========================================================================
    add_box(bm, uv_layer, 0, 0, 12.56, 12.96, 9.50, 7.05, WOOD, tile_m=1.8)
    bx_off, by_off = 4.62, 3.40
    for s in (-1, 1):
        add_box(bm, uv_layer, 0, s * by_off, 12.92, 13.04, 9.20, 0.13, WOOD, tile_m=1.2)
        add_box(bm, uv_layer, 0, s * by_off, 13.70, 13.82, 9.20, 0.15, WOOD, tile_m=1.2)
        add_box(bm, uv_layer, s * bx_off, 0, 12.94, 13.06, 0.13, 6.72, WOOD, tile_m=1.2)
        add_box(bm, uv_layer, s * bx_off, 0, 13.72, 13.84, 0.15, 6.72, WOOD, tile_m=1.2)
        for px in (-4.62, -3.08, -1.54, 0.0, 1.54, 3.08, 4.62):
            add_box(bm, uv_layer, px, s * by_off, 12.90, 13.92, 0.17, 0.17, WOOD, tile_m=1.0)
        for py in (-2.26, -1.13, 0.0, 1.13, 2.26):
            add_box(bm, uv_layer, s * bx_off, py, 12.90, 13.92, 0.17, 0.17, WOOD, tile_m=1.0)

    # 2F core walls + carved lattice windows
    add_box(bm, uv_layer, 0, 0, 12.92, 17.18, 7.40, 5.10, WOOD, tile_m=1.8)
    for sgn in (-1, 1):
        for bx in (-2.4, -1.2, 0.0, 1.2, 2.4):
            add_box(bm, uv_layer, bx, sgn * 2.56, 13.40, 15.65, 0.92, 0.12, LATTICE,
                    rot_z=0.0 if sgn < 0 else math.pi, uv_rect=(0.02, 0.02, 0.98, 0.98))
        for by in (-1.35, 0.0, 1.35):
            add_box(bm, uv_layer, sgn * 3.71, by, 13.40, 15.65, 0.92, 0.12, LATTICE,
                    rot_z=math.pi * 0.5 if sgn > 0 else -math.pi * 0.5, uv_rect=(0.02, 0.02, 0.98, 0.98))

    # 2F perimeter cylindrical columns
    xs_2f = [-4.22, -2.11, 0.0, 2.11, 4.22]
    ys_2f = [-3.02, -1.01, 1.01, 3.02]
    for cx in xs_2f:
        for cy in ys_2f:
            if abs(cx) < 4.1 and abs(cy) < 2.9:
                continue
            add_cylinder(bm, uv_layer, cx, cy, 12.92, 17.18, 0.18, 0.17, segs=12, mat_idx=WOOD, tile_m=1.5)

    # N/S Gold-framed "鼓楼" plaques mounted into 2F upper beam
    add_box(bm, uv_layer, 0, -3.08, 15.95, 16.82, 2.30, 0.22, PLAQUE,
            rot_x=0.12, uv_rect=(0.02, 0.02, 0.98, 0.98))
    add_box(bm, uv_layer, 0, 3.08, 15.95, 16.82, 2.30, 0.22, PLAQUE,
            rot_x=-0.12, rot_z=math.pi, uv_rect=(0.02, 0.02, 0.98, 0.98))

    # 2F painted dougong ring + Grand Xieshan Roof reaching exact Z = 24.00 m
    add_dougong_ring(bm, uv_layer, 4.32, 3.12, 17.08, DOUGONG)
    add_xieshan_top_roof(bm, uv_layer, TILE_G, TILE_GRN, SOFFIT, WOOD, GOLD)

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
    print(f"Gulou Xieshan built: verts={len(obj.data.vertices)} polys={len(obj.data.polygons)} tris={tris} "
          f"minZ={min(v.co.z for v in obj.data.vertices):.4f} maxZ={max_z:.4f}")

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
        export_image_quality=78,
        export_meshopt_compression_enable=False,
        export_normals=True,
        export_texcoords=True,
        export_materials="EXPORT",
    )
    print(f"Exported Gulou GLB: {out_glb} ({os.path.getsize(out_glb)} bytes)")


if __name__ == "__main__":
    args = parse_args()
    build_gulou(args.tex_dir, args.out, args.save_blend)
