#!/usr/bin/env python3
"""
Blender 5.3+ headless generator for 运城盐湖驿站 (sl.yizhan, MIT).
100% self-authored architectural PBR GLB matching saltlake.js exact footprint:
  w = 7.8 m (Blender X), d = 25.8 m (Blender Y), h = 4.2 m (Blender Z).
  Blender -Y = glTF +Z (south, facing circular viewing platform); Blender -X = Salt Lake shore.

Usage:
  blender -b -P tools/assets/build_sl_yizhan_blender.py -- --tex-dir <dir> --out <sl_yizhan.glb> --save-blend <qa.blend>
"""
import argparse
import os
import sys
import bpy
import bmesh
from mathutils import Vector, Matrix

REPO_ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
DEFAULT_TEX = os.path.join(REPO_ROOT, ".cache", "tex_sl_landmarks")
DEFAULT_OUT = os.path.join(REPO_ROOT, "app", "public", "models", "landmarks", "sl_yizhan.glb")


def parse_args():
    argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    ap = argparse.ArgumentParser()
    ap.add_argument("--tex-dir", default=DEFAULT_TEX)
    ap.add_argument("--out", default=DEFAULT_OUT)
    ap.add_argument("--save-blend", default="")
    return ap.parse_args(argv)


def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def make_mat(name, tex_dir, prefix=None, base=(0.8, 0.8, 0.8, 1.0), rough=0.5, metal=0.0, exact_color=None):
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


def add_sign_quad(bm, uv_layer, center, w, h, facing, mat_idx):
    """Upright non-mirrored rectangular sign face facing '-Y', '+X', or '-X'."""
    cx, cy, cz = center
    hw, hh = w * 0.5, h * 0.5
    if facing == "-Y":
        # Viewer stands at -Y looking +Y: left is -X, right is +X
        verts = [
            bm.verts.new((cx - hw, cy, cz - hh)),
            bm.verts.new((cx + hw, cy, cz - hh)),
            bm.verts.new((cx + hw, cy, cz + hh)),
            bm.verts.new((cx - hw, cy, cz + hh)),
        ]
    elif facing == "+Y":
        # Viewer stands at +Y looking -Y: left is +X, right is -X
        verts = [
            bm.verts.new((cx + hw, cy, cz - hh)),
            bm.verts.new((cx - hw, cy, cz - hh)),
            bm.verts.new((cx - hw, cy, cz + hh)),
            bm.verts.new((cx + hw, cy, cz + hh)),
        ]
    elif facing == "-X":
        # Viewer stands at -X looking +X: left is +Y, right is -Y
        verts = [
            bm.verts.new((cx, cy + hw, cz - hh)),
            bm.verts.new((cx, cy - hw, cz - hh)),
            bm.verts.new((cx, cy - hw, cz + hh)),
            bm.verts.new((cx, cy + hw, cz + hh)),
        ]
    else:  # "+X"
        # Viewer stands at +X looking -X: left is -Y, right is +Y
        verts = [
            bm.verts.new((cx, cy - hw, cz - hh)),
            bm.verts.new((cx, cy + hw, cz - hh)),
            bm.verts.new((cx, cy + hw, cz + hh)),
            bm.verts.new((cx, cy - hw, cz + hh)),
        ]
    f = bm.faces.new(verts)
    f.material_index = mat_idx
    uvs = [(0.0, 0.0), (1.0, 0.0), (1.0, 1.0), (0.0, 1.0)]
    for l, uv in zip(f.loops, uvs):
        l[uv_layer].uv = uv
    f.normal_update()
    return f


def build_yizhan(tex_dir, out_glb, save_blend=""):
    clear_scene()
    mesh = bpy.data.meshes.new("sl_yizhan_mesh")
    obj = bpy.data.objects.new("sl_yizhan", mesh)
    bpy.context.collection.objects.link(obj)

    mats = [
        make_mat("sl_yz_granite", tex_dir, "yz_granite", (0.70, 0.69, 0.66, 1), 0.78, 0.0),          # 0
        make_mat("sl_yz_white_steel", tex_dir, "yz_white_steel", (0.88, 0.87, 0.85, 1), 0.36, 0.22), # 1
        make_mat("sl_yz_metal_roof", tex_dir, "yz_metal_roof", (0.20, 0.36, 0.54, 1), 0.38, 0.45),   # 2
        make_mat("sl_yz_wood_deck", tex_dir, "yz_wood_deck", (0.54, 0.37, 0.24, 1), 0.72, 0.0),      # 3
        make_mat("sl_yz_glass", tex_dir, "yz_glass", (0.22, 0.32, 0.40, 1), 0.14, 0.28),             # 4
        make_mat("sl_yz_frame_dark", tex_dir, None, (0.14, 0.16, 0.19, 1), 0.42, 0.65),              # 5
        make_mat("sl_yz_clerestory_glass", tex_dir, "yz_glass", (0.30, 0.42, 0.50, 1), 0.15, 0.22),  # 6
        make_mat("sl_yz_sign_main", tex_dir, None, (0.12, 0.24, 0.42, 1), 0.32, 0.15, "yz_sign_main_color.png"), # 7
        make_mat("sl_yz_sign_long", tex_dir, None, (0.12, 0.24, 0.42, 1), 0.32, 0.15, "yz_sign_long_color.png"), # 8
        make_mat("sl_yz_eave_led", tex_dir, None, (1.0, 0.90, 0.70, 1), 0.25, 0.0),                  # 9
        make_mat("sl_yz_rail_glass", tex_dir, "yz_glass", (0.24, 0.34, 0.42, 1), 0.14, 0.25),        # 10 (unlit exterior balustrade)
    ]
    for m in mats:
        obj.data.materials.append(m)

    GRANITE, STEEL, ROOF, WOOD, GLASS, DARK, SKY_GL, SIGN_M, SIGN_L, LED, RAIL_GL = range(11)
    bm = bmesh.new()
    uv = bm.loops.layers.uv.new("UVMap")

    # 1. Two-tier granite plinth + south entrance steps
    add_box(bm, uv, 0.0, 0.0, 0.00, 0.18, 9.0, 27.2, GRANITE, tile=2.0)
    add_box(bm, uv, 0.0, 0.0, 0.18, 0.36, 8.4, 26.4, GRANITE, tile=2.0)
    add_box(bm, uv, 0.0, -13.70, 0.00, 0.18, 5.2, 1.0, GRANITE, tile=1.5)
    add_box(bm, uv, 0.0, -13.30, 0.18, 0.36, 5.2, 0.6, GRANITE, tile=1.5)

    # 2. Cantilevered cedar lakeside viewing deck on West (-X) face with slim steel/glass rail
    add_box(bm, uv, -4.95, 0.0, 0.20, 0.38, 2.2, 25.6, WOOD, tile=2.2)
    # Slim lakeside rail along X = -5.92
    add_box(bm, uv, -5.92, 0.0, 1.36, 1.44, 0.08, 25.4, DARK, tile=1.0)
    add_box(bm, uv, -5.92, 0.0, 0.44, 1.36, 0.04, 25.0, RAIL_GL, tile=2.0)
    for ry in [-12.5, -8.33, -4.16, 0.0, 4.16, 8.33, 12.5]:
        add_box(bm, uv, -5.92, ry, 0.36, 1.40, 0.08, 0.08, DARK, tile=1.0)

    # 3. Exposed white steel H-beam portal frame (8 pairs across 25.2 m length)
    ys = [-12.6 + i * (25.2 / 7.0) for i in range(8)]
    for py in ys:
        for px in (-3.85, 3.85):
            add_box(bm, uv, px, py, 0.36, 0.46, 0.42, 0.42, DARK, tile=1.0)    # steel base plate
            add_box(bm, uv, px, py, 0.46, 4.24, 0.28, 0.28, STEEL, tile=2.0)   # column
        # Overhead portal beam
        add_box(bm, uv, 0.0, py, 4.00, 4.28, 8.20, 0.24, STEEL, tile=2.0)

    # Corner white masonry/composite piers framing glass bays
    for px in (-3.65, 3.65):
        for py in (-12.55, 12.55):
            add_box(bm, uv, px, py, 0.36, 4.22, 0.62, 0.62, STEEL, tile=2.0)

    # 4. Recessed low-E curtain wall glazing + dark aluminium mullions (all 4 facades)
    # Interior warm wood reception ceiling & reception counter silhouette visible through glass
    add_box(bm, uv, 0.0, 0.0, 3.74, 3.92, 9.6, 26.8, WOOD, tile=2.0)  # under-eave warm cedar soffit
    add_box(bm, uv, 0.0, -3.5, 0.36, 1.40, 3.2, 1.0, STEEL, tile=1.5) # reception desk
    add_box(bm, uv, 0.0, -3.5, 1.38, 1.46, 3.4, 1.15, WOOD, tile=1.5) # desk timber top
    add_box(bm, uv, 1.2, 0.0, 0.36, 3.74, 0.22, 24.4, WOOD, tile=2.0) # interior accent back wall

    # West (-X) and East (+X) curtain walls
    add_box(bm, uv, -3.56, 0.0, 0.48, 3.76, 0.08, 24.8, GLASS, tile=3.0)
    add_box(bm, uv, 3.56, 0.0, 0.48, 3.76, 0.08, 24.8, GLASS, tile=3.0)
    # South (-Y) and North (+Y) curtain walls
    add_box(bm, uv, 0.0, -12.60, 0.48, 3.76, 6.8, 0.08, GLASS, tile=2.4)
    add_box(bm, uv, 0.0, 12.60, 0.48, 3.76, 6.8, 0.08, GLASS, tile=2.4)

    # Dark mullions along E/W facades + horizontal transom
    for sx in (-3.60, 3.60):
        add_box(bm, uv, sx, 0.0, 0.36, 0.50, 0.22, 25.2, DARK, tile=1.0)
        add_box(bm, uv, sx, 0.0, 2.75, 2.86, 0.16, 25.2, DARK, tile=1.0)
        add_box(bm, uv, sx, 0.0, 3.70, 3.82, 0.20, 25.2, DARK, tile=1.0)
        for py in [-10.8, -7.2, -3.6, 0.0, 3.6, 7.2, 10.8]:
            add_box(bm, uv, sx, py, 0.48, 3.76, 0.14, 0.10, DARK, tile=1.0)
    # South & North mullions + double entrance doors
    for sy in (-12.66, 12.66):
        add_box(bm, uv, 0.0, sy, 0.36, 0.50, 7.2, 0.22, DARK, tile=1.0)
        add_box(bm, uv, 0.0, sy, 2.75, 2.86, 7.2, 0.16, DARK, tile=1.0)
        for px in (-2.1, -0.95, 0.95, 2.1):
            add_box(bm, uv, px, sy, 0.48, 3.76, 0.10, 0.14, DARK, tile=1.0)
    # South entrance stainless door canopy frame
    add_box(bm, uv, 0.0, -13.15, 2.78, 2.94, 3.2, 0.95, DARK, tile=1.0)

    # 5. Deep white steel roof fascia + gently pitched titanium lake-blue standing-seam metal roof
    add_box(bm, uv, 0.0, 0.0, 3.92, 4.30, 10.4, 27.6, STEEL, tile=2.5)
    # Sloped roof cap (built directly via gentle ridge along Y=0..±13.8)
    r_w, r_l, z_eave, z_ridge = 5.35, 13.95, 4.28, 4.78
    rv = [
        bm.verts.new((-r_w, -r_l, z_eave)), bm.verts.new((0.0, -r_l, z_ridge)),
        bm.verts.new((0.0, r_l, z_ridge)), bm.verts.new((-r_w, r_l, z_eave)),
        bm.verts.new((r_w, -r_l, z_eave)), bm.verts.new((r_w, r_l, z_eave)),
    ]
    rf1 = bm.faces.new((rv[0], rv[1], rv[2], rv[3]))
    rf2 = bm.faces.new((rv[1], rv[4], rv[5], rv[2]))
    rg1 = bm.faces.new((rv[0], rv[4], rv[1]))
    rg2 = bm.faces.new((rv[3], rv[2], rv[5]))
    for f in (rf1, rf2, rg1, rg2):
        f.material_index = ROOF
        f.normal_update()
    bmesh.ops.recalc_face_normals(bm, faces=[rf1, rf2, rg1, rg2])
    box_uv([rf1, rf2, rg1, rg2], uv, tile=2.2)

    # 6. Central raised glass clerestory skylight monitor
    add_box(bm, uv, 0.0, 0.0, 4.58, 4.76, 3.6, 15.0, DARK, tile=1.5)
    add_box(bm, uv, 0.0, 0.0, 4.76, 5.26, 3.1, 14.2, SKY_GL, tile=2.2)
    add_box(bm, uv, 0.0, 0.0, 5.26, 5.44, 3.8, 15.2, ROOF, tile=2.0)
    for py in (-7.0, -3.5, 0.0, 3.5, 7.0):
        add_box(bm, uv, -1.58, py, 4.76, 5.26, 0.12, 0.12, DARK, tile=1.0)
        add_box(bm, uv, 1.58, py, 4.76, 5.26, 0.12, 0.12, DARK, tile=1.0)

    # 7. Crisp 3D backlit signage plaques mounted cleanly on the fascia (zero overhang clipping!)
    # South platform main plaque (Y = -13.94 facing -Y -> glTF +Z)
    add_box(bm, uv, 0.0, -13.86, 3.22, 4.18, 6.8, 0.16, DARK, tile=1.0)
    add_sign_quad(bm, uv, (0.0, -13.95, 3.70), 6.55, 0.86, "-Y", SIGN_M)
    # West lakeside & East avenue long plaques
    add_box(bm, uv, -5.24, 0.0, 3.44, 4.24, 0.16, 9.8, DARK, tile=1.0)
    add_sign_quad(bm, uv, (-5.33, 0.0, 3.84), 9.45, 0.72, "-X", SIGN_L)
    add_box(bm, uv, 5.24, 0.0, 3.44, 4.24, 0.16, 9.8, DARK, tile=1.0)
    add_sign_quad(bm, uv, (5.33, 0.0, 3.84), 9.45, 0.72, "+X", SIGN_L)

    # 8. Recessed perimeter under-eave warm LED strip (night glow)
    for py in (-13.45, 13.45):
        add_box(bm, uv, 0.0, py, 3.89, 3.94, 9.4, 0.12, LED, tile=1.0)
    for px in (-4.85, 4.85):
        add_box(bm, uv, px, 0.0, 3.89, 3.94, 0.12, 26.8, LED, tile=1.0)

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
    print(f"Yizhan built: verts={len(obj.data.vertices)} tris={tris} dims={tuple(round(d,2) for d in obj.dimensions)}")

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
    print(f"Exported Yizhan GLB: {out_glb} ({os.path.getsize(out_glb)} bytes)")


if __name__ == "__main__":
    a = parse_args()
    build_yizhan(a.tex_dir, a.out, a.save_blend)
