#!/usr/bin/env python3
"""
Blender 5.3+ headless generator for 运城盐湖彩虹门 (sl.rainbow_arch, MIT).
Exact coordinate match to saltlake.js:
  span = 52.5 m (Blender X), rise = 15.0 m (Blender Z), front rib Y=0, rear rib Y=-5.0 (glTF Z=+5.0).

Usage:
  blender -b -P tools/assets/build_sl_rainbow_arch_blender.py -- --tex-dir <dir> --out <sl_rainbow_arch.glb> --save-blend <qa.blend>
"""
import argparse
import math
import os
import sys
import bpy
import bmesh
from mathutils import Vector, Matrix

REPO_ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
DEFAULT_TEX = os.path.join(REPO_ROOT, ".cache", "tex_sl_landmarks")
DEFAULT_OUT = os.path.join(REPO_ROOT, "app", "public", "models", "landmarks", "sl_rainbow_arch.glb")


def parse_args():
    argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    ap = argparse.ArgumentParser()
    ap.add_argument("--tex-dir", default=DEFAULT_TEX)
    ap.add_argument("--out", default=DEFAULT_OUT)
    ap.add_argument("--save-blend", default="")
    return ap.parse_args(argv)


def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def make_mat(name, tex_dir, prefix=None, base=(0.9, 0.9, 0.9, 1.0), rough=0.4, metal=0.1, exact_color=None):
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
        if az >= ax and az >= ay:
            fn = lambda c: (c.x / tile, c.y / tile)
        elif ax >= ay:
            fn = lambda c: (c.y / tile, c.z / tile)
        else:
            fn = lambda c: (c.x / tile, c.z / tile)
        for l in f.loops:
            l[uv_layer].uv = fn(l.vert.co)


def add_box(bm, uv_layer, cx, cy, z0, z1, sx, sy, mat_idx, tile=2.0):
    hx, hy = sx * 0.5, sy * 0.5
    pts = [
        Vector((cx - hx, cy - hy, z0)), Vector((cx + hx, cy - hy, z0)),
        Vector((cx + hx, cy + hy, z0)), Vector((cx - hx, cy + hy, z0)),
        Vector((cx - hx, cy - hy, z1)), Vector((cx + hx, cy - hy, z1)),
        Vector((cx + hx, cy + hy, z1)), Vector((cx - hx, cy + hy, z1)),
    ]
    vs = [bm.verts.new(p) for p in pts]
    qidx = [(0, 3, 2, 1), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)]
    faces = []
    for qi in qidx:
        f = bm.faces.new(tuple(vs[i] for i in qi))
        f.material_index = mat_idx
        f.normal_update()
        faces.append(f)
    bmesh.ops.recalc_face_normals(bm, faces=faces)
    box_uv(faces, uv_layer, tile=tile)
    return faces


def add_tube(bm, uv_layer, p0, p1, r, segs=10, mat_idx=0):
    v0, v1 = Vector(p0), Vector(p1)
    d = v1 - v0
    L = d.length
    if L < 1e-4:
        return
    quat = Vector((0, 0, 1)).rotation_difference(d.normalized())
    mat = Matrix.Translation((v0 + v1) * 0.5) @ quat.to_matrix().to_4x4()
    res = bmesh.ops.create_cone(bm, cap_ends=True, cap_tris=True, segments=segs, radius1=r, radius2=r, depth=L, matrix=mat)
    faces = list({f for v in res["verts"] for f in v.link_faces})
    for f in faces:
        f.material_index = mat_idx
        f.smooth = True
    box_uv(faces, uv_layer, tile=1.5)


def arch_pt(th, span, rise):
    x = -math.cos(th) * span * 0.5
    z = (math.sin(th) ** 0.82) * rise
    return x, z


def add_rib(bm, uv_layer, span, rise, y_center, w_y, tk_r, mat_steel, mat_led, n_seg=64):
    """Bevelled octagonal white steel box-arch rib + recessed inner rainbow LED channel."""
    pts = [arch_pt(math.pi * i / n_seg, span, rise) for i in range(n_seg + 1)]
    rings = []
    led_in_pts = []
    ch = 0.14
    for i, (px, pz) in enumerate(pts):
        pa = pts[max(0, i - 1)]
        pb = pts[min(n_seg, i + 1)]
        tx, tz = pb[0] - pa[0], pb[1] - pa[1]
        tl = math.hypot(tx, tz) or 1.0
        nx, nz = -tz / tl, tx / tl  # outward normal in X-Z plane
        taper = 1.0 - 0.16 * math.sin(math.pi * i / n_seg)
        hy = w_y * 0.5 * taper
        hr = tk_r * 0.5 * taper
        prof = [
            (-hy + ch, -hr), (hy - ch, -hr),
            (hy, -hr + ch), (hy, hr - ch),
            (hy - ch, hr), (-hy + ch, hr),
            (-hy, hr - ch), (-hy, -hr + ch),
        ]
        ring = []
        for oy, od in prof:
            ring.append(bm.verts.new((px + nx * od, y_center + oy, max(0.0, pz + nz * od))))
        rings.append(ring)
        # Inner soffit rainbow LED ribbon (just proud of -hr face)
        led_w = w_y * 0.28 * taper
        led_in_pts.append((
            bm.verts.new((px - nx * (hr + 0.03), y_center - led_w, max(0.02, pz - nz * (hr + 0.03)))),
            bm.verts.new((px - nx * (hr + 0.03), y_center + led_w, max(0.02, pz - nz * (hr + 0.03)))),
        ))

    m = len(rings[0])
    for i in range(n_seg):
        u0, u1 = i / n_seg, (i + 1) / n_seg
        for j in range(m):
            jn = (j + 1) % m
            f = bm.faces.new((rings[i][j], rings[i][jn], rings[i + 1][jn], rings[i + 1][j]))
            f.material_index = mat_steel
            f.smooth = (j % 2 == 1)
            for l, uv in zip(f.loops, [(u0 * 12, j / m), (u0 * 12, (j + 1) / m), (u1 * 12, (j + 1) / m), (u1 * 12, j / m)]):
                l[uv_layer].uv = uv
        # Rainbow LED channel face facing inward
        a0, a1 = led_in_pts[i]
        b0, b1 = led_in_pts[i + 1]
        fl = bm.faces.new((a0, b0, b1, a1))
        fl.material_index = mat_led
        for l, uv in zip(fl.loops, [(u0, 0.1), (u1, 0.1), (u1, 0.9), (u0, 0.9)]):
            l[uv_layer].uv = uv


def add_sign_face(bm, uv_layer, center, w, h, facing, mat_idx):
    cx, cy, cz = center
    hw, hh = w * 0.5, h * 0.5
    if facing == "+Y":
        verts = [
            bm.verts.new((cx + hw, cy, cz - hh)),
            bm.verts.new((cx - hw, cy, cz - hh)),
            bm.verts.new((cx - hw, cy, cz + hh)),
            bm.verts.new((cx + hw, cy, cz + hh)),
        ]
    else:  # "-Y"
        verts = [
            bm.verts.new((cx - hw, cy, cz - hh)),
            bm.verts.new((cx + hw, cy, cz - hh)),
            bm.verts.new((cx + hw, cy, cz + hh)),
            bm.verts.new((cx - hw, cy, cz + hh)),
        ]
    f = bm.faces.new(verts)
    f.material_index = mat_idx
    for l, uv in zip(f.loops, [(0, 0), (1, 0), (1, 1), (0, 1)]):
        l[uv_layer].uv = uv


def build_rainbow_arch(tex_dir, out_glb, save_blend=""):
    clear_scene()
    mesh = bpy.data.meshes.new("sl_rainbow_arch_mesh")
    obj = bpy.data.objects.new("sl_rainbow_arch", mesh)
    bpy.context.collection.objects.link(obj)

    mats = [
        make_mat("sl_arch_steel", tex_dir, "yz_white_steel", (0.93, 0.93, 0.91, 1), 0.30, 0.25),            # 0
        make_mat("sl_arch_rainbow_led", tex_dir, None, (1.0, 0.9, 0.8, 1), 0.25, 0.0, "arch_rainbow_led_color.png"), # 1
        make_mat("sl_arch_red_stone", tex_dir, "arch_red_stone", (0.65, 0.31, 0.26, 1), 0.82, 0.0),          # 2
        make_mat("sl_arch_granite", tex_dir, "yz_granite", (0.68, 0.67, 0.64, 1), 0.78, 0.0),                # 3
        make_mat("sl_arch_dark_trim", tex_dir, None, (0.14, 0.17, 0.22, 1), 0.38, 0.68),                     # 4
        make_mat("sl_arch_crown_sign", tex_dir, None, (0.12, 0.22, 0.38, 1), 0.32, 0.15, "arch_crown_sign_color.png"), # 5
    ]
    for m in mats:
        obj.data.materials.append(m)

    STEEL, LED, RED, GRANITE, DARK, SIGN = range(6)
    bm = bmesh.new()
    uv = bm.loops.layers.uv.new("UVMap")

    span1, rise1 = 52.5, 15.0
    span2, rise2 = 45.2, 12.6
    y1, y2 = 0.0, -5.0

    # 1. Primary & secondary white bevelled steel arch ribs + inner rainbow LED strips
    add_rib(bm, uv, span1, rise1, y1, 2.2, 0.95, STEEL, LED, n_seg=64)
    add_rib(bm, uv, span2, rise2, y2, 1.6, 0.75, STEEL, LED, n_seg=56)

    # 2. 12 tubular steel cross-bracing struts & collar plates connecting both ribs
    for th_deg in [14, 24, 35, 50, 66, 80, 100, 114, 130, 145, 156, 166]:
        th = math.radians(th_deg)
        p1 = arch_pt(th, span1, rise1)
        p2 = arch_pt(th, span2, rise2)
        add_tube(bm, uv, (p1[0], y1 - 0.55, p1[1]), (p2[0], y2 + 0.55, p2[1]), 0.16, segs=10, mat_idx=STEEL)
        # Diagonal secondary brace near the haunches for engineered truss elegance
        if th_deg in (14, 24, 156, 166):
            th_n = math.radians(th_deg + (6 if th_deg < 90 else -6))
            p2b = arch_pt(th_n, span2, rise2)
            add_tube(bm, uv, (p1[0], y1 - 0.55, p1[1]), (p2b[0], y2 + 0.55, p2b[1]), 0.11, segs=8, mat_idx=DARK)

    # 3. Monumental stepped terracotta-red masonry & granite abutments on both sides
    for sgn in (-1, 1):
        cx = sgn * 24.4
        cy = -2.5
        # Wide lower granite plinth
        add_box(bm, uv, cx, cy, 0.00, 0.34, 9.6, 8.2, GRANITE, tile=2.0)
        # Stepped terracotta-red sandstone pier body
        add_box(bm, uv, cx, cy, 0.34, 1.02, 8.4, 7.2, RED, tile=2.0)
        # Decorative granite vertical corner pilasters
        for dx in (-3.9, 3.9):
            for dy in (-3.3, 3.3):
                add_box(bm, uv, cx + dx, cy + dy, 0.34, 1.06, 0.55, 0.55, GRANITE, tile=1.5)
        # Top granite coping cap
        add_box(bm, uv, cx, cy, 1.02, 1.24, 8.9, 7.6, GRANITE, tile=2.0)
        # Heavy steel base anchor plates seating both ribs firmly
        add_box(bm, uv, sgn * span1 * 0.5, y1, 1.20, 1.42, 2.2, 2.8, DARK, tile=1.0)
        add_box(bm, uv, sgn * span2 * 0.5, y2, 1.20, 1.42, 1.8, 2.2, DARK, tile=1.0)

    # 4. Double-sided sculpted crown gateway plaque centered cleanly ABOVE the primary arch rib
    add_box(bm, uv, 0.0, y1, 15.55, 17.35, 13.8, 0.36, DARK, tile=1.5)
    add_box(bm, uv, 0.0, y1, 14.70, 15.60, 0.90, 0.48, DARK, tile=1.0)
    add_box(bm, uv, -5.0, y1, 14.40, 15.60, 0.36, 0.44, DARK, tile=1.0)
    add_box(bm, uv, 5.0, y1, 14.40, 15.60, 0.36, 0.44, DARK, tile=1.0)
    add_sign_face(bm, uv, (0.0, y1 + 0.19, 16.45), 13.4, 1.62, "+Y", SIGN)
    add_sign_face(bm, uv, (0.0, y1 - 0.19, 16.45), 13.4, 1.62, "-Y", SIGN)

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
    tris = sum(len(p.vertices) - 2 for p in obj.data.polygons)
    print(f"Rainbow Arch built: verts={len(obj.data.vertices)} tris={tris} dims={tuple(round(d,2) for d in obj.dimensions)}")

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
    print(f"Exported Rainbow Arch GLB: {out_glb} ({os.path.getsize(out_glb)} bytes)")


if __name__ == "__main__":
    a = parse_args()
    build_rainbow_arch(a.tex_dir, a.out, a.save_blend)
