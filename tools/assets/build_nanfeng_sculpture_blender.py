#!/usr/bin/env python3
"""
Blender 5.3+ headless generator for 南风广场主雕塑《南风歌 / 凤凰腾飞》 (nanfeng_sculpture.glb, MIT).
Maintains exact `walkY` compatibility with CITY_LANDMARKS['nanfeng'] in citylandmarks.js:
  - Grade z = 0.0 (buried collar skirt down to z = -0.35 m)
  - Outer circular granite plaza pad: r = 25.5 m, top z = 0.14 m
  - Stepped granite plinth: r = 10.4 m (0.14 -> 0.45 m), inner tier r = 9.0 m (0.45 -> 0.90 m)
  - Reflecting turquoise-slate water pool annulus: r = 4.6 -> 8.2 m, water z = 0.84 m, rim z = 0.96 m
  - Sculpted octagonal bluestone & porphyry red-granite tiered pedestal (0.90 -> 5.40 m) w/ 「南风歌」 plaque
  - Sweeping gilded-bronze soaring Phoenix wings, arched neck/crest & trailing tail arcs (5.40 -> 21.8 m)
  - Recessed warm amber architectural uplight ring (nf_uplight) synced at night (zero dynamic lights)
"""
import argparse
import math
import os
import sys
import bpy
import bmesh
from mathutils import Vector, Matrix

REPO_ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
DEFAULT_TEX = os.path.join(REPO_ROOT, ".cache", "tex_nanfeng")
DEFAULT_OUT = os.path.join(REPO_ROOT, "app", "public", "models", "landmarks", "nanfeng_sculpture.glb")


def parse_args():
    argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    ap = argparse.ArgumentParser()
    ap.add_argument("--tex-dir", default=DEFAULT_TEX)
    ap.add_argument("--out", default=DEFAULT_OUT)
    ap.add_argument("--save-blend", default="")
    return ap.parse_args(argv)


def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def make_mat(name, tex_dir, prefix=None, base=(0.6, 0.6, 0.6, 1.0), rough=0.5, metal=0.0, exact_color=None):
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


def planar_uv(faces, uv, tile=3.0):
    for f in faces:
        n = f.normal
        ax, ay, az = abs(n.x), abs(n.y), abs(n.z)
        for l in f.loops:
            c = l.vert.co
            if az >= ax and az >= ay:
                l[uv].uv = (c.x / tile, c.y / tile)
            elif ax >= ay:
                l[uv].uv = (c.y / tile, c.z / tile)
            else:
                l[uv].uv = (c.x / tile, c.z / tile)


def add_cyl(bm, uv, r_bot, r_top, z0, z1, segs, mat_idx, tile=3.0, smooth_side=True):
    mat = Matrix.Translation((0.0, 0.0, 0.5 * (z0 + z1)))
    res = bmesh.ops.create_cone(
        bm, cap_ends=True, cap_tris=True, segments=segs, radius1=r_bot, radius2=r_top, depth=z1 - z0, matrix=mat
    )
    faces = list({f for v in res["verts"] for f in v.link_faces})
    for f in faces:
        f.material_index = mat_idx
        f.smooth = smooth_side and abs(f.normal.z) < 0.7
    bmesh.ops.recalc_face_normals(bm, faces=faces)
    planar_uv(faces, uv, tile=tile)


def add_annulus(bm, uv, r_in, r_out, z0, z1, segs, mat_idx, tile=2.6):
    ring_ib = [bm.verts.new((math.cos(2 * math.pi * i / segs) * r_in, math.sin(2 * math.pi * i / segs) * r_in, z0)) for i in range(segs)]
    ring_ob = [bm.verts.new((math.cos(2 * math.pi * i / segs) * r_out, math.sin(2 * math.pi * i / segs) * r_out, z0)) for i in range(segs)]
    ring_it = [bm.verts.new((math.cos(2 * math.pi * i / segs) * r_in, math.sin(2 * math.pi * i / segs) * r_in, z1)) for i in range(segs)]
    ring_ot = [bm.verts.new((math.cos(2 * math.pi * i / segs) * r_out, math.sin(2 * math.pi * i / segs) * r_out, z1)) for i in range(segs)]
    faces = []
    for i in range(segs):
        j = (i + 1) % segs
        for q in [
            (ring_it[i], ring_ot[i], ring_ot[j], ring_it[j]),
            (ring_ot[i], ring_ob[i], ring_ob[j], ring_ot[j]),
            (ring_ib[i], ring_it[i], ring_it[j], ring_ib[j]),
        ]:
            f = bm.faces.new(q)
            f.material_index = mat_idx
            faces.append(f)
    bmesh.ops.recalc_face_normals(bm, faces=faces)
    planar_uv(faces, uv, tile=tile)


def add_swept_ribbon(bm, uv, spine_pts, mat_idx, seg_sides=10, tile=2.2):
    """Sweep a smooth elliptical airfoil/feather cross-section along spine_pts=[(pos, rx, ry)]."""
    rings = []
    n = len(spine_pts)
    for idx, (p, rx, ry) in enumerate(spine_pts):
        p0 = spine_pts[max(0, idx - 1)][0]
        p1 = spine_pts[min(n - 1, idx + 1)][0]
        tang = (p1 - p0).normalized()
        up = Vector((0, 0, 1)) if abs(tang.z) < 0.92 else Vector((1, 0, 0))
        side = tang.cross(up).normalized()
        norm = side.cross(tang).normalized()
        ring = []
        for k in range(seg_sides):
            ang = 2.0 * math.pi * k / seg_sides
            off = side * (math.cos(ang) * rx) + norm * (math.sin(ang) * ry)
            ring.append(bm.verts.new(p + off))
        rings.append(ring)
    faces = []
    for i in range(n - 1):
        for k in range(seg_sides):
            kn = (k + 1) % seg_sides
            f = bm.faces.new((rings[i][k], rings[i + 1][k], rings[i + 1][kn], rings[i][kn]))
            f.material_index = mat_idx
            f.smooth = True
            for l, t_uv in zip(f.loops, [(k / seg_sides, i * 0.25), (k / seg_sides, (i + 1) * 0.25), ((k + 1) / seg_sides, (i + 1) * 0.25), ((k + 1) / seg_sides, i * 0.25)]):
                l[uv].uv = t_uv
            faces.append(f)
    # Caps
    f_start = bm.faces.new(list(reversed(rings[0])))
    f_start.material_index = mat_idx
    f_end = bm.faces.new(rings[-1])
    f_end.material_index = mat_idx
    for f in (f_start, f_end):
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


def build_nanfeng(tex_dir, out_glb, save_blend=""):
    clear_scene()
    mesh = bpy.data.meshes.new("nanfeng_sculpture_mesh")
    obj = bpy.data.objects.new("nanfeng_sculpture", mesh)
    bpy.context.collection.objects.link(obj)

    mats = [
        make_mat("nf_granite_plaza", tex_dir, "nf_granite_plaza", (0.66, 0.65, 0.62, 1), 0.78, 0.0),   # 0
        make_mat("nf_red_granite", tex_dir, "nf_red_granite", (0.44, 0.16, 0.15, 1), 0.28, 0.06),      # 1
        make_mat("nf_bluestone", tex_dir, "nf_bluestone", (0.52, 0.51, 0.48, 1), 0.76, 0.0),           # 2
        make_mat("nf_bronze_gold", tex_dir, "nf_bronze_gold", (0.84, 0.65, 0.24, 1), 0.26, 0.84),      # 3
        make_mat("nf_pool_water", tex_dir, "nf_pool_water", (0.10, 0.30, 0.36, 1), 0.08, 0.22),        # 4
        make_mat("nf_uplight", tex_dir, None, (0.98, 0.78, 0.40, 1), 0.28, 0.0),                       # 5
        make_mat("nf_plaque_nanfeng", tex_dir, None, (0.30, 0.08, 0.06, 1), 0.34, 0.15, "nf_plaque_nanfeng_color.png"),  # 6
    ]
    for m in mats:
        obj.data.materials.append(m)

    PLAZA, RED, STONE, BRONZE, WATER, UPLIGHT, PLAQUE = range(7)
    bm = bmesh.new()
    uv = bm.loops.layers.uv.new("UVMap")

    # 1. Exact walkY-compatible stepped plinth + reflecting water pool (sits cleanly atop nanfeng_ceremonial_plaza at z=0.14)
    add_cyl(bm, uv, 10.6, 10.5, -0.35, 0.45, 40, PLAZA, tile=2.8, smooth_side=False)
    add_cyl(bm, uv, 9.0, 9.0, 0.45, 0.90, 40, STONE, tile=2.4, smooth_side=False)
    # Reflecting fountain pool annulus + raised carved stone rim
    add_annulus(bm, uv, 4.6, 8.2, 0.62, 0.84, 36, WATER, tile=3.0)
    add_annulus(bm, uv, 8.2, 8.75, 0.82, 0.98, 36, RED, tile=2.0)
    add_annulus(bm, uv, 4.15, 4.65, 0.82, 0.98, 36, RED, tile=2.0)

    # 2. Tiered octagonal pedestal (bluestone + polished imperial porphyry red granite + bronze friezes)
    add_cyl(bm, uv, 4.25, 4.05, 0.90, 1.85, 8, STONE, tile=2.2, smooth_side=False)
    add_cyl(bm, uv, 3.65, 3.25, 1.85, 4.55, 8, RED, tile=2.0, smooth_side=False)
    add_cyl(bm, uv, 3.72, 3.72, 2.02, 2.24, 8, BRONZE, tile=1.5, smooth_side=False)
    add_cyl(bm, uv, 3.42, 3.42, 4.12, 4.38, 8, BRONZE, tile=1.5, smooth_side=False)
    add_cyl(bm, uv, 3.55, 2.85, 4.55, 5.40, 8, STONE, tile=2.0, smooth_side=False)
    # Recessed warm amber uplight ring around sculpture base (zero dynamic lights)
    add_annulus(bm, uv, 2.35, 2.80, 5.38, 5.48, 24, UPLIGHT, tile=1.0)

    # Upright calligraphy plaque: 南风歌 facing South (-Y -> glTF +Z)
    add_sign_south(bm, uv, 0.0, -3.52, 3.18, 2.55, 0.96, PLAQUE)

    # 3. Sculpted gilded-bronze 《南风歌 / 凤凰腾飞》 centerpiece (5.40 -> 21.8 m)
    # Central soaring flame/wind spire
    core_spine = [
        (Vector((0.0, 0.0, 5.35)), 1.05, 0.85),
        (Vector((0.0, -0.35, 8.20)), 0.82, 0.62),
        (Vector((0.0, -0.70, 11.40)), 0.62, 0.48),
        (Vector((0.0, -0.45, 14.80)), 0.48, 0.36),
        (Vector((0.0, -0.15, 18.20)), 0.34, 0.24),
        (Vector((0.0, -0.55, 20.60)), 0.22, 0.16),
        (Vector((0.0, -1.35, 21.80)), 0.09, 0.07),
    ]
    add_swept_ribbon(bm, uv, core_spine, BRONZE, seg_sides=12)

    # Phoenix head crest arc (proud forward South)
    crest_spine = [
        (Vector((0.0, -0.55, 18.60)), 0.18, 0.12),
        (Vector((0.0, -1.65, 20.15)), 0.14, 0.10),
        (Vector((0.0, -2.55, 19.60)), 0.09, 0.06),
        (Vector((0.0, -2.95, 18.75)), 0.05, 0.04),
    ]
    add_swept_ribbon(bm, uv, crest_spine, BRONZE, seg_sides=8)

    # Symmetric multi-ribbon soaring wings (3 sweeping layered plumes per side!)
    for sx in (-1.0, 1.0):
        for w_idx, (span, h_top, y_back, rx0) in enumerate([
            (7.4, 18.9, 1.2, 0.56),
            (6.0, 15.6, 2.0, 0.46),
            (4.5, 12.6, 2.6, 0.36),
        ]):
            pts = []
            z_base = 8.4 + w_idx * 0.75
            for i in range(13):
                t = i / 12.0
                x = sx * (0.45 + span * (t ** 0.88))
                y = -0.35 + y_back * (t ** 1.35) - math.sin(t * math.pi) * 1.15
                z = z_base + (h_top - z_base) * (t ** 0.78) + math.sin(t * math.pi) * 1.4
                scale = (1.0 - 0.86 * (t ** 1.4))
                pts.append((Vector((x, y, z)), max(0.06, rx0 * scale), max(0.04, 0.22 * scale)))
            add_swept_ribbon(bm, uv, pts, BRONZE, seg_sides=8)

        # Sweeping helical tail ribbons rising around the pedestal
        for t_idx, (ang_off, r_arc, z_hi) in enumerate([(0.35, 3.8, 13.8), (-0.45, 3.1, 11.4)]):
            tpts = []
            for i in range(12):
                t = i / 11.0
                ang = sx * (0.65 + t * 2.15 + ang_off)
                rad = r_arc * (1.0 - 0.70 * t)
                x = math.sin(ang) * rad
                y = math.cos(ang) * rad + 0.4
                z = 5.65 + (z_hi - 5.65) * (t ** 0.92)
                s = 1.0 - 0.80 * t
                tpts.append((Vector((x, y, z)), max(0.06, 0.32 * s), max(0.04, 0.14 * s)))
            add_swept_ribbon(bm, uv, tpts, BRONZE, seg_sides=8)

    # Golden sun-pearl ring floating dynamically behind the wing nexus
    sun_pts = []
    for i in range(25):
        ang = 2.0 * math.pi * i / 24.0
        sun_pts.append((Vector((math.cos(ang) * 2.35, 0.55, 13.2 + math.sin(ang) * 2.35)), 0.13, 0.13))
    add_swept_ribbon(bm, uv, sun_pts, BRONZE, seg_sides=8)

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
    print(f"Nanfeng Sculpture built: verts={len(obj.data.vertices)} tris={tris} minZ={min_z:.2f} maxZ={max_z:.2f} dims={tuple(round(d, 2) for d in obj.dimensions)}")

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
    print(f"Exported Nanfeng Sculpture GLB: {out_glb} ({os.path.getsize(out_glb)} bytes)")


if __name__ == "__main__":
    a = parse_args()
    build_nanfeng(a.tex_dir, a.out, a.save_blend)
