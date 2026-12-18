#!/usr/bin/env python3
"""Blender 5.3 self-authored MIT generator for Yuncheng S3 10C 8-piece street micro-props.

Usage:
  blender.exe --background --python tools/s3/build_10c_microprops.py

Outputs:
  - 8 compressed low-poly GLBs in app/public/models/s3_microprops/
    (<= 800 tris, <= 80 KB, worldMinY = 0, front +Z in glTF, clean atlas UVs)
  - 4x2 Cycles QA contact sheet in scratch/artifacts folder
"""

import math
from pathlib import Path
import bpy
import bmesh
from mathutils import Matrix, Vector

REPO = Path(__file__).resolve().parents[2]
MOD_DIR = REPO / "app" / "public" / "models" / "s3_microprops"
TEX_DIR = REPO / "app" / "public" / "tex"
QA_PATH = Path(
    r"C:\Users\admin\.gemini\antigravity\brain\bcf4a727-fe30-467c-9d8e-16ebc9622560\s3_10c_microprops_before_after\microprops_8kit_turntable.png"
)

ATLAS_PAD = 0.016


def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def set_cell_uv(bm, faces, col, row):
    uv_layer = bm.loops.layers.uv.verify()
    u0 = col * 0.25 + ATLAS_PAD
    u1 = (col + 1) * 0.25 - ATLAS_PAD
    # Blender V=0 is bottom; glTF flipY=false flips V on export (v_gltf = 1 - v_bl)
    v_top = 1.0 - (row * 0.25 + ATLAS_PAD)
    v_bot = 1.0 - ((row + 1) * 0.25 - ATLAS_PAD)
    for f in faces:
        n = len(f.loops)
        if n == 4:
            pts = [(u0, v_bot), (u1, v_bot), (u1, v_top), (u0, v_top)]
            for idx, lp in enumerate(f.loops):
                lp[uv_layer].uv = pts[idx]
        else:
            for idx, lp in enumerate(f.loops):
                ang = (idx / max(1, n)) * math.tau
                uu = 0.5 * (u0 + u1) + 0.45 * (u1 - u0) * math.cos(ang)
                vv = 0.5 * (v_bot + v_top) + 0.45 * (v_top - v_bot) * math.sin(ang)
                lp[uv_layer].uv = (uu, vv)


def add_box(bm, cx, cy, cz, sx, sy, sz, col, row, rx=0.0):
    ret = bmesh.ops.create_cube(bm, size=1.0)
    verts = ret["verts"]
    mat = (
        Matrix.Translation((cx, cy, cz))
        @ Matrix.Rotation(rx, 4, "X")
        @ Matrix.Diagonal((sx, sy, sz, 1.0))
    )
    bmesh.ops.transform(bm, matrix=mat, verts=verts)
    faces = list({f for v in verts for f in v.link_faces})
    set_cell_uv(bm, faces, col, row)


def add_cyl(bm, cx, cy, cz, radius, height, segs, col, row, rx=0.0, ry=0.0, rz=0.0, top_r=None):
    r2 = radius if top_r is None else top_r
    ret = bmesh.ops.create_cone(
        bm,
        cap_ends=True,
        cap_tris=False,
        segments=segs,
        radius1=radius,
        radius2=r2,
        depth=height,
    )
    verts = ret["verts"]
    rot = Matrix.Rotation(rz, 4, "Z") @ Matrix.Rotation(ry, 4, "Y") @ Matrix.Rotation(rx, 4, "X")
    mat = Matrix.Translation((cx, cy, cz)) @ rot
    bmesh.ops.transform(bm, matrix=mat, verts=verts)
    faces = list({f for v in verts for f in v.link_faces})
    set_cell_uv(bm, faces, col, row)


def finalize_mesh(name, bm):
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bmesh.ops.triangulate(bm, faces=bm.faces)
    # Clamp Z >= 0 cleanly
    min_z = min((v.co.z for v in bm.verts), default=0.0)
    if abs(min_z) > 1e-6:
        bmesh.ops.translate(bm, verts=bm.verts, vec=(0.0, 0.0, -min_z))
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    return obj, len(mesh.polygons)


def build_ebike_corral():
    bm = bmesh.new()
    # Flat ground frame border strips
    add_box(bm, 0.0, -0.52, 0.015, 3.20, 0.08, 0.03, 0, 0)
    add_box(bm, 0.0, 0.52, 0.015, 3.20, 0.08, 0.03, 0, 0)
    # Two U-shaped end rails (top bar + 2 posts each)
    for sx in (-1.52, 1.52):
        add_cyl(bm, sx, -0.34, 0.39, 0.032, 0.78, 8, 0, 0)
        add_cyl(bm, sx, 0.34, 0.39, 0.032, 0.78, 8, 0, 0)
        add_cyl(bm, sx, 0.0, 0.78, 0.034, 0.72, 8, 0, 0, rx=math.pi * 0.5)
    # Middle low docking rack bar
    add_cyl(bm, 0.0, 0.15, 0.24, 0.025, 2.96, 8, 0, 0, ry=math.pi * 0.5)
    # Four reflective yellow-black bollard posts along front curb (-Y -> +Z in glTF)
    for bx in (-1.15, -0.38, 0.38, 1.15):
        add_cyl(bm, bx, -0.52, 0.36, 0.045, 0.72, 10, 1, 0)
        add_cyl(bm, bx, -0.52, 0.025, 0.075, 0.05, 10, 3, 1)
    return finalize_mesh("fu_mp_ebike_corral", bm)


def build_parcel_locker():
    bm = bmesh.new()
    # Concrete base pad
    add_box(bm, 0.0, 0.0, 0.05, 2.68, 0.72, 0.10, 3, 1)
    # Left & Right 24-cell locker towers (dark side housing + locker doors front/back)
    for lx in (-0.72, 0.72):
        add_box(bm, lx, 0.01, 1.08, 1.16, 0.58, 1.96, 0, 1)
        add_box(bm, lx, -0.295, 1.08, 1.10, 0.03, 1.88, 2, 0)
    # Center smart kiosk console + screen
    add_box(bm, 0.0, 0.01, 1.08, 0.34, 0.58, 1.96, 0, 1)
    add_box(bm, 0.0, -0.295, 1.32, 0.26, 0.03, 0.44, 3, 0)
    # Rain canopy overhang roof
    add_box(bm, 0.0, -0.09, 2.11, 2.74, 0.88, 0.08, 0, 1, rx=0.07)
    return finalize_mesh("fu_mp_parcel_locker", bm)


def build_notice_board():
    bm = bmesh.new()
    # Two column bases & structural pillars
    for px in (-1.12, 1.12):
        add_box(bm, px, 0.0, 0.07, 0.22, 0.26, 0.14, 3, 1)
        add_box(bm, px, 0.0, 1.14, 0.12, 0.14, 2.12, 0, 1)
    # Showcase box + dual-sided notice sheets
    add_box(bm, 0.0, 0.0, 1.44, 2.14, 0.16, 1.18, 0, 1)
    add_box(bm, 0.0, -0.09, 1.44, 2.02, 0.02, 1.06, 1, 1)
    add_box(bm, 0.0, 0.09, 1.44, 2.02, 0.02, 1.06, 1, 1)
    # Pitched protective cap header
    add_box(bm, 0.0, 0.0, 2.18, 2.48, 0.42, 0.10, 0, 1)
    add_box(bm, 0.0, 0.0, 2.26, 2.34, 0.28, 0.08, 0, 1)
    return finalize_mesh("fu_mp_notice_board", bm)


def build_fire_hydrant():
    bm = bmesh.new()
    # Concrete base collar
    add_cyl(bm, 0.0, 0.0, 0.04, 0.20, 0.08, 12, 3, 1)
    # Main red flange + upright barrel + collar + dome top + pentagon nut
    add_cyl(bm, 0.0, 0.0, 0.11, 0.15, 0.06, 12, 2, 1)
    add_cyl(bm, 0.0, 0.0, 0.44, 0.105, 0.62, 14, 2, 1)
    add_cyl(bm, 0.0, 0.0, 0.77, 0.135, 0.05, 14, 2, 1)
    add_cyl(bm, 0.0, 0.0, 0.84, 0.11, 0.10, 14, 2, 1, top_r=0.055)
    add_cyl(bm, 0.0, 0.0, 0.91, 0.036, 0.05, 6, 3, 3)
    # Front 100mm pumper nozzle (-Y -> +Z)
    add_cyl(bm, 0.0, -0.14, 0.54, 0.068, 0.11, 10, 2, 1, rx=math.pi * 0.5)
    add_cyl(bm, 0.0, -0.20, 0.54, 0.075, 0.035, 10, 3, 3, rx=math.pi * 0.5)
    # Side 65mm hose nozzles
    for sx in (-1, 1):
        add_cyl(bm, sx * 0.13, 0.0, 0.56, 0.048, 0.10, 10, 2, 1, ry=math.pi * 0.5)
        add_cyl(bm, sx * 0.18, 0.0, 0.56, 0.055, 0.03, 10, 3, 3, ry=math.pi * 0.5)
    return finalize_mesh("fu_mp_fire_hydrant", bm)


def build_box_substation():
    bm = bmesh.new()
    # Heavy concrete plinth
    add_box(bm, 0.0, 0.0, 0.12, 2.86, 1.84, 0.24, 3, 1)
    # Main sage-grey ventilated cabinet body
    add_box(bm, 0.0, 0.0, 1.18, 2.66, 1.66, 1.88, 0, 2)
    # Overhanging sloped roof cap
    add_box(bm, 0.0, 0.0, 2.19, 2.88, 1.88, 0.14, 0, 1)
    add_box(bm, 0.0, 0.0, 2.30, 2.74, 1.72, 0.10, 0, 1)
    # High-voltage warning sign on front door (-Y -> +Z)
    add_box(bm, 0.72, -0.84, 1.38, 0.34, 0.02, 0.42, 1, 2)
    # Door trim frames
    add_box(bm, -0.58, -0.84, 1.18, 0.92, 0.025, 1.56, 0, 1)
    return finalize_mesh("fu_mp_box_substation", bm)


def build_stone_table_set():
    bm = bmesh.new()
    # Center round stone table
    add_cyl(bm, 0.0, 0.0, 0.04, 0.34, 0.08, 12, 2, 2)
    add_cyl(bm, 0.0, 0.0, 0.39, 0.19, 0.62, 12, 2, 2)
    add_cyl(bm, 0.0, 0.0, 0.72, 0.56, 0.08, 16, 2, 2)
    # 4 surrounding round stools at 45 deg diagonal for natural legroom
    for ang_deg in (45, 135, 225, 315):
        ang = math.radians(ang_deg)
        sx = math.cos(ang) * 0.78
        sy = math.sin(ang) * 0.78
        add_cyl(bm, sx, sy, 0.21, 0.18, 0.42, 12, 2, 2)
        add_cyl(bm, sx, sy, 0.43, 0.22, 0.05, 12, 2, 2)
    return finalize_mesh("fu_mp_stone_table_set", bm)


def build_umbrella_stall():
    bm = bmesh.new()
    # Wooden vendor cart body + side wheels + push bar
    add_box(bm, 0.0, 0.0, 0.54, 1.65, 0.82, 0.74, 3, 2)
    add_box(bm, 0.0, 0.0, 0.93, 1.76, 0.94, 0.06, 3, 2)
    for sx in (-0.64, 0.64):
        add_cyl(bm, sx, -0.42, 0.18, 0.18, 0.06, 12, 0, 1, rx=math.pi * 0.5)
        add_cyl(bm, sx, 0.42, 0.18, 0.18, 0.06, 12, 0, 1, rx=math.pi * 0.5)
    # Center pole & umbrella base
    add_cyl(bm, 0.0, 0.0, 1.56, 0.032, 1.80, 8, 3, 3)
    # 8-sided striped market umbrella canopy + finial
    add_cyl(bm, 0.0, 0.0, 2.24, 1.32, 0.46, 8, 0, 3, top_r=0.05)
    return finalize_mesh("fu_mp_umbrella_stall", bm)


def build_etransit_restroom():
    bm = bmesh.new()
    # Left bus smart e-totem column (-1.22, -0.1)
    add_box(bm, -1.22, -0.10, 0.05, 0.68, 0.38, 0.10, 3, 1)
    add_box(bm, -1.22, -0.10, 1.32, 0.52, 0.18, 2.46, 0, 1)
    add_box(bm, -1.22, -0.20, 1.52, 0.42, 0.025, 1.05, 1, 3)
    # Right modular public restroom kiosk (+0.55)
    add_box(bm, 0.55, 0.0, 0.06, 2.18, 1.68, 0.12, 3, 1)
    add_box(bm, 0.55, 0.0, 1.34, 2.06, 1.54, 2.44, 2, 3)
    # Door & frosted upper clerestory strip facing -Y (+Z in glTF)
    add_box(bm, 0.55, -0.78, 1.10, 0.86, 0.03, 2.04, 3, 3)
    add_box(bm, 0.55, -0.78, 2.34, 1.72, 0.03, 0.24, 3, 3)
    # Cantilever roof fascia
    add_box(bm, 0.55, -0.06, 2.63, 2.28, 1.82, 0.14, 0, 1)
    return finalize_mesh("fu_mp_etransit_restroom", bm)


SPECS = [
    ("fu_mp_ebike_corral", "Shared E-Bike Corral", build_ebike_corral),
    ("fu_mp_parcel_locker", "Smart Parcel Locker", build_parcel_locker),
    ("fu_mp_notice_board", "Community Notice Board", build_notice_board),
    ("fu_mp_fire_hydrant", "Municipal Fire Hydrant", build_fire_hydrant),
    ("fu_mp_box_substation", "Box Substation", build_box_substation),
    ("fu_mp_stone_table_set", "Park Stone Table Set", build_stone_table_set),
    ("fu_mp_umbrella_stall", "Umbrella Street Stall", build_umbrella_stall),
    ("fu_mp_etransit_restroom", "E-Transit & Restroom Kiosk", build_etransit_restroom),
]


def setup_atlas_material():
    mat = bpy.data.materials.new("S3MicropropsAtlas")
    mat.use_nodes = True
    nt = mat.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    nt.links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])

    def add_img(fname, colorspace):
        n = nt.nodes.new("ShaderNodeTexImage")
        img = bpy.data.images.load(str(TEX_DIR / fname))
        img.colorspace_settings.name = colorspace
        n.image = img
        return n

    tc = add_img("s3_microprops_c.webp", "sRGB")
    tn = add_img("s3_microprops_n.webp", "Non-Color")
    tmr = add_img("s3_microprops_mr.webp", "Non-Color")

    nt.links.new(tc.outputs["Color"], bsdf.inputs["Base Color"])

    nrm = nt.nodes.new("ShaderNodeNormalMap")
    nrm.inputs["Strength"].default_value = 0.85
    nt.links.new(tn.outputs["Color"], nrm.inputs["Color"])
    nt.links.new(nrm.outputs["Normal"], bsdf.inputs["Normal"])

    sep = nt.nodes.new("ShaderNodeSeparateColor")
    nt.links.new(tmr.outputs["Color"], sep.inputs["Color"])
    nt.links.new(sep.outputs["Green"], bsdf.inputs["Roughness"])
    nt.links.new(sep.outputs["Blue"], bsdf.inputs["Metallic"])
    return mat


def main():
    MOD_DIR.mkdir(parents=True, exist_ok=True)
    QA_PATH.parent.mkdir(parents=True, exist_ok=True)
    clear_scene()

    objs = []
    for fname, _, fn in SPECS:
        obj, tris = fn()
        print(f"BUILT {fname}: {tris} tris")
        assert tris <= 800, f"{fname} exceeded 800 tris ({tris})"
        # Export slim GLB without embedding duplicate WebP images (s3campus.js binds shared s3_microprops atlas)
        bpy.ops.object.select_all(action="DESELECT")
        obj.select_set(True)
        bpy.context.view_layer.objects.active = obj
        out_glb = MOD_DIR / f"{fname}.glb"
        bpy.ops.export_scene.gltf(
            filepath=str(out_glb),
            export_format="GLB",
            use_selection=True,
            export_yup=True,
            export_apply=True,
            export_materials="PLACEHOLDER",
        )
        print(f"  EXPORTED {out_glb.name} ({out_glb.stat().st_size / 1024:.1f} KB)")
        assert out_glb.stat().st_size <= 80 * 1024, f"{fname}.glb exceeded 80 KB"
        objs.append(obj)

    # Render 4x2 turntable QA contact sheet using the generated PBR atlas
    mat = setup_atlas_material()
    for idx, obj in enumerate(objs):
        obj.data.materials.clear()
        obj.data.materials.append(mat)
        col = idx % 4
        row = idx // 4
        x_stagger = 0.0 if row == 0 else 1.55
        obj.location = Vector(((col - 1.5) * 4.2 + x_stagger - 0.5, (row - 0.5) * -4.0, 0.0))
        obj.rotation_euler = (0.0, 0.0, 0.35)

    # White studio backdrop
    bpy.ops.mesh.primitive_plane_add(size=40.0, location=(0.0, 0.0, -0.01))
    floor = bpy.context.active_object
    fmat = bpy.data.materials.new("WhiteFloor")
    fmat.use_nodes = True
    fmat.node_tree.nodes["Principled BSDF"].inputs["Base Color"].default_value = (0.86, 0.88, 0.90, 1.0)
    fmat.node_tree.nodes["Principled BSDF"].inputs["Roughness"].default_value = 0.88
    floor.data.materials.append(fmat)

    world = bpy.data.worlds.new("Studio")
    bpy.context.scene.world = world
    world.use_nodes = True
    bg = world.node_tree.nodes["Background"]
    bg.inputs["Color"].default_value = (0.88, 0.91, 0.95, 1.0)
    bg.inputs["Strength"].default_value = 0.9

    bpy.ops.object.light_add(type="SUN", location=(6.0, -8.0, 10.0), rotation=(0.65, 0.25, 0.5))
    bpy.context.active_object.data.energy = 3.2
    bpy.ops.object.light_add(type="AREA", location=(-6.0, -6.0, 6.0), rotation=(0.8, 0.0, -0.6))
    bpy.context.active_object.data.energy = 120.0
    bpy.context.active_object.data.size = 6.0

    bpy.ops.object.camera_add(location=(0.0, -17.6, 7.6), rotation=(math.radians(66), 0.0, 0.0))
    cam = bpy.context.active_object
    cam.data.lens = 38.0
    bpy.context.scene.camera = cam

    scene = bpy.context.scene
    scene.render.engine = "CYCLES"
    scene.cycles.device = "CPU"
    scene.cycles.samples = 16
    scene.render.resolution_x = 1600
    scene.render.resolution_y = 900
    scene.render.filepath = str(QA_PATH)
    bpy.ops.render.render(write_still=True)
    print(f"RENDERED QA SHEET: {QA_PATH}")


if __name__ == "__main__":
    main()
