import os
import math
import bpy
import bmesh
from mathutils import Vector, Matrix

BASE_DIR = os.environ.get(
    "YANHU_BGRADE_DIR",
    os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "..", "tmp_bgrade_build")),
)
TEX_DIR = os.path.join(BASE_DIR, "tex")
GLB_DIR = os.path.join(BASE_DIR, "glb")
QA_DIR = os.path.join(BASE_DIR, "qa")


def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def select_hierarchy(root):
    bpy.ops.object.select_all(action="DESELECT")
    stack = [root]
    while stack:
        o = stack.pop()
        o.select_set(True)
        stack.extend(list(o.children))
    bpy.context.view_layer.objects.active = root


def make_mat(name, color, metallic=0.0, roughness=0.4, coat=0.0, emission=None, emission_strength=0.0, alpha=1.0):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes.get("Principled BSDF")
    bsdf.inputs["Base Color"].default_value = (*color, 1.0)
    bsdf.inputs["Metallic"].default_value = metallic
    bsdf.inputs["Roughness"].default_value = roughness
    if "Coat Weight" in bsdf.inputs and coat > 0:
        bsdf.inputs["Coat Weight"].default_value = coat
        bsdf.inputs["Coat Roughness"].default_value = 0.05
    if emission is not None and emission_strength > 0:
        bsdf.inputs["Emission Color"].default_value = (*emission, 1.0)
        bsdf.inputs["Emission Strength"].default_value = emission_strength
    if alpha < 1.0:
        bsdf.inputs["Alpha"].default_value = alpha
        if "Specular IOR Level" in bsdf.inputs:
            bsdf.inputs["Specular IOR Level"].default_value = 0.88
        if hasattr(mat, "surface_render_method"):
            mat.surface_render_method = "BLENDED"
        if hasattr(mat, "blend_method"):
            mat.blend_method = "BLEND"
    return mat


def make_tex_mat(name, img_path, roughness=0.22, metallic=0.05, coat=0.4, emission_strength=0.0):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    nt = mat.node_tree
    bsdf = nt.nodes.get("Principled BSDF")
    bsdf.inputs["Roughness"].default_value = roughness
    bsdf.inputs["Metallic"].default_value = metallic
    if "Coat Weight" in bsdf.inputs and coat > 0:
        bsdf.inputs["Coat Weight"].default_value = coat
        bsdf.inputs["Coat Roughness"].default_value = 0.06
    tex = nt.nodes.new("ShaderNodeTexImage")
    img = bpy.data.images.load(img_path, check_existing=True)
    img.colorspace_settings.name = "sRGB"
    tex.image = img
    nt.links.new(tex.outputs["Color"], bsdf.inputs["Base Color"])
    if emission_strength > 0:
        nt.links.new(tex.outputs["Color"], bsdf.inputs["Emission Color"])
        bsdf.inputs["Emission Strength"].default_value = emission_strength
    return mat


def add_box(bm, center, size, mat_idx=0):
    ret = bmesh.ops.create_cube(bm, size=1.0)
    verts = ret["verts"]
    cx, cy, cz = center
    sx, sy, sz = size
    for v in verts:
        v.co.x = cx + v.co.x * sx
        v.co.y = cy + v.co.y * sy
        v.co.z = cz + v.co.z * sz
    for f in bm.faces:
        if all(v in verts for v in f.verts):
            f.material_index = mat_idx
    return verts


def add_cyl(bm, p0, p1, r0, r1=None, segs=16, mat_idx=0):
    if r1 is None:
        r1 = r0
    v0, v1 = Vector(p0), Vector(p1)
    vec = v1 - v0
    length = vec.length
    if length < 1e-6:
        return []
    mid = (v0 + v1) * 0.5
    rot = Vector((0, 0, 1)).rotation_difference(vec.normalized()).to_matrix().to_4x4()
    mat = Matrix.Translation(mid) @ rot
    ret = bmesh.ops.create_cone(bm, cap_ends=True, cap_tris=False, segments=segs, radius1=r0, radius2=r1, depth=length, matrix=mat)
    verts = ret["verts"]
    for f in bm.faces:
        if all(v in verts for v in f.verts):
            f.material_index = mat_idx
    return verts


def add_uv_quad(bm, pts, uv_coords, mat_idx=0):
    vs = [bm.verts.new(p) for p in pts]
    f = bm.faces.new(vs)
    f.material_index = mat_idx
    uv_layer = bm.loops.layers.uv.verify()
    for loop, uv in zip(f.loops, uv_coords):
        loop[uv_layer].uv = uv
    return f


def loft_rings(bm, rings, mat_indices=None, cap_start=False, cap_end=False):
    n_ring = len(rings[0])
    v_rings = [[bm.verts.new(p) for p in r] for r in rings]
    for r_i in range(len(v_rings) - 1):
        ra, rb = v_rings[r_i], v_rings[r_i + 1]
        m_idx = mat_indices[r_i] if mat_indices else 0
        for i in range(n_ring):
            j = (i + 1) % n_ring
            f = bm.faces.new((ra[i], ra[j], rb[j], rb[i]))
            f.material_index = m_idx
    if cap_start:
        f = bm.faces.new(list(reversed(v_rings[0])))
        f.material_index = mat_indices[0] if mat_indices else 0
    if cap_end:
        f = bm.faces.new(v_rings[-1])
        f.material_index = mat_indices[-1] if mat_indices else 0
    return v_rings


def create_mesh_obj(name, bm, mats, parent=None, smooth=True, bevel_width=0.0, weighted_normal=False, subsurf=0):
    bm.normal_update()
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    for m in mats:
        obj.data.materials.append(m)
    if smooth:
        for p in obj.data.polygons:
            p.use_smooth = True
    if subsurf > 0:
        ss = obj.modifiers.new("Subsurf", "SUBSURF")
        ss.levels = subsurf
        ss.render_levels = subsurf
    if bevel_width > 0:
        bev = obj.modifiers.new("Bevel", "BEVEL")
        bev.width = bevel_width
        bev.segments = 2
        bev.limit_method = "ANGLE"
        bev.angle_limit = math.radians(34)
        bev.use_clamp_overlap = True
    if weighted_normal:
        wn = obj.modifiers.new("WeightedNormal", "WEIGHTED_NORMAL")
        wn.mode = "FACE_AREA"
        wn.keep_sharp = True
    if parent:
        obj.parent = parent
    return obj


def build_sedan_wheel(name, parent, loc, mat_tire, mat_rim, mat_caliper):
    bm = bmesh.new()
    segs = 32
    w_half = 0.105
    r_out = 0.315
    r_sh = 0.290
    r_rim = 0.215

    profile = [
        (-w_half * 0.86, r_rim),
        (-w_half, r_sh),
        (-w_half * 0.78, r_out),
        (w_half * 0.78, r_out),
        (w_half, r_sh),
        (w_half * 0.86, r_rim),
    ]
    rings = []
    for px, pr in profile:
        rings.append([bm.verts.new((px, pr * math.cos(2 * math.pi * i / segs), pr * math.sin(2 * math.pi * i / segs))) for i in range(segs)])
    for r_idx in range(len(rings) - 1):
        ra, rb = rings[r_idx], rings[r_idx + 1]
        for i in range(segs):
            j = (i + 1) % segs
            f = bm.faces.new((ra[i], ra[j], rb[j], rb[i]))
            f.material_index = 0

    # Recessed dark brake rotor disc
    add_cyl(bm, (-0.04, 0, 0), (0.04, 0, 0), 0.155, segs=24, mat_idx=2)

    # 10-spoke alloy rim on outer side
    side_sign = -1 if loc[0] < 0 else 1
    x_hub = side_sign * 0.088
    x_rim = side_sign * 0.072
    # Center hub cap + outer rim lip ring
    add_cyl(bm, (side_sign * 0.04, 0, 0), (x_hub + side_sign * 0.01, 0, 0), 0.048, segs=16, mat_idx=1)
    for i in range(10):
        a = 2.0 * math.pi * i / 10
        p0 = (x_hub, 0.042 * math.cos(a), 0.042 * math.sin(a))
        p1 = (x_rim, r_rim * 0.96 * math.cos(a), r_rim * 0.96 * math.sin(a))
        add_cyl(bm, p0, p1, 0.012, 0.010, segs=8, mat_idx=1)
    # Outer rim barrel ring
    for i in range(segs):
        a0 = 2.0 * math.pi * i / segs
        a1 = 2.0 * math.pi * (i + 1) / segs
        add_cyl(bm, (x_rim, r_rim * math.cos(a0), r_rim * math.sin(a0)), (x_rim, r_rim * math.cos(a1), r_rim * math.sin(a1)), 0.012, segs=6, mat_idx=1)

    obj = create_mesh_obj(name, bm, [mat_tire, mat_rim, mat_caliper], parent=parent, smooth=True)
    obj.location = loc
    return obj


def build_taxi():
    clear_scene()
    root = bpy.data.objects.new("Veh_Taxi_QinEV_Root", None)
    bpy.context.collection.objects.link(root)

    # Materials (Pearl White + Tiffany Teal Yuncheng Qin EV clearcoat)
    m_white = make_mat("Mat_Taxi_PearlWhite", (0.94, 0.95, 0.96), metallic=0.12, roughness=0.16, coat=0.75)
    m_teal = make_mat("Mat_Taxi_TiffanyTeal", (0.04, 0.64, 0.61), metallic=0.22, roughness=0.18, coat=0.75)
    m_dark = make_mat("Mat_Taxi_TrimDark", (0.05, 0.055, 0.06), metallic=0.15, roughness=0.38)
    m_chrome = make_mat("Mat_Taxi_Chrome", (0.88, 0.90, 0.94), metallic=0.96, roughness=0.12)
    m_glass = make_mat("Mat_Taxi_Glass", (0.14, 0.22, 0.25), metallic=0.05, roughness=0.04, alpha=0.26)
    m_head = make_mat("Mat_Taxi_Headlight", (0.96, 0.98, 1.0), roughness=0.08, emission=(0.95, 0.98, 1.0), emission_strength=3.8)
    m_tail = make_mat("Mat_Taxi_Taillight", (0.88, 0.06, 0.05), roughness=0.12, emission=(0.96, 0.07, 0.05), emission_strength=2.8)
    m_plate = make_tex_mat("Mat_Taxi_Plate", os.path.join(TEX_DIR, "plate_taxi_ev.png"), roughness=0.24, coat=0.3, emission_strength=0.12)
    m_roof_sign = make_tex_mat("Mat_Taxi_RoofSign", os.path.join(TEX_DIR, "taxi_roof_sign.png"), roughness=0.18, coat=0.4, emission_strength=2.4)
    m_decal = make_tex_mat("Mat_Taxi_DoorDecal", os.path.join(TEX_DIR, "taxi_door_decal.png"), roughness=0.20, coat=0.7)
    m_dash_ui = make_tex_mat("Mat_Taxi_DashUI", os.path.join(TEX_DIR, "taxi_dash_ui.png"), roughness=0.15, emission_strength=2.4)

    m_seat = make_mat("Mat_Taxi_SeatLeather", (0.14, 0.15, 0.17), roughness=0.48)
    m_seat_accent = make_mat("Mat_Taxi_SeatTeal", (0.06, 0.45, 0.44), roughness=0.45)
    m_carpet = make_mat("Mat_Taxi_Carpet", (0.08, 0.085, 0.09), roughness=0.82)
    m_tire = make_mat("Mat_Taxi_Tire", (0.055, 0.058, 0.06), roughness=0.72)
    m_rim = make_mat("Mat_Taxi_Rim", (0.80, 0.83, 0.87), metallic=0.90, roughness=0.20)
    m_caliper = make_mat("Mat_Taxi_Rotor", (0.34, 0.36, 0.38), metallic=0.82, roughness=0.35)

    # ---- 1. STREAMLINED CURVED SEDAN BODY SHELL (4.68m x 1.77m x 1.50m) ----
    # 0:white, 1:teal, 2:dark, 3:chrome, 4:head, 5:tail, 6:plate, 7:roof_sign
    body_mats = [m_white, m_teal, m_dark, m_chrome, m_head, m_tail, m_plate, m_roof_sign]
    bm = bmesh.new()

    # Build curved front hood + fenders (Y: +0.86 to +2.34) via smooth cross-section lofting
    # Each ring has 10 points around the cross-section (bottom-L, lower-L, waist-L, hood-L, hood-C, hood-R, waist-R, lower-R, bottom-R, under-C)
    def front_ring(y, xw, z_bot, z_waist, z_top, nose_curve=0.0):
        yc = y + nose_curve
        return [
            (-xw * 0.88, y, z_bot),
            (-xw, y, (z_bot + z_waist) * 0.5),
            (-xw * 0.97, y, z_waist),
            (-xw * 0.72, yc, z_top - 0.03),
            (0.0, yc + nose_curve * 0.4, z_top),
            (xw * 0.72, yc, z_top - 0.03),
            (xw * 0.97, y, z_waist),
            (xw, y, (z_bot + z_waist) * 0.5),
            (xw * 0.88, y, z_bot),
            (0.0, yc, z_bot - 0.02),
        ]

    front_rings = [
        front_ring(2.31, 0.72, 0.24, 0.46, 0.58, nose_curve=0.04),
        front_ring(2.20, 0.83, 0.21, 0.56, 0.68, nose_curve=0.03),
        front_ring(1.80, 0.88, 0.24, 0.68, 0.76, nose_curve=0.01),
        front_ring(1.66, 0.885, 0.50, 0.70, 0.78, nose_curve=0.0),
        front_ring(1.42, 0.885, 0.65, 0.74, 0.81, nose_curve=0.0),   # Cleanly clears 0.63m tire top
        front_ring(1.16, 0.88, 0.50, 0.75, 0.83, nose_curve=0.0),
        front_ring(0.92, 0.88, 0.22, 0.76, 0.86, nose_curve=0.0),    # Cowl / A-pillar base
    ]
    # Teal lower + White hood: assign white (0) to upper hood faces, teal (1) to fenders/bumper
    v_fr = loft_rings(bm, front_rings, mat_indices=[1, 1, 1, 1, 1, 1], cap_start=True, cap_end=True)
    for f in bm.faces:
        # Upper hood & grille top faces white
        if f.calc_center_median().z > 0.64 and abs(f.calc_center_median().x) < 0.68:
            f.material_index = 0

    # Rear trunk + rear fenders (Y: -2.34 to -1.12)
    rear_rings = [
        front_ring(-1.12, 0.88, 0.24, 0.80, 0.92, nose_curve=0.0),
        front_ring(-1.18, 0.88, 0.52, 0.82, 0.94, nose_curve=0.0),
        front_ring(-1.42, 0.885, 0.66, 0.84, 0.96, nose_curve=0.0),  # Cleanly clears 0.63m tire top
        front_ring(-1.68, 0.87, 0.50, 0.85, 0.97, nose_curve=0.0),
        front_ring(-1.86, 0.86, 0.24, 0.86, 0.99, nose_curve=0.0),
        front_ring(-2.22, 0.81, 0.26, 0.84, 0.96, nose_curve=-0.02),
        front_ring(-2.32, 0.72, 0.28, 0.72, 0.84, nose_curve=-0.03),
    ]
    loft_rings(bm, rear_rings, mat_indices=[1, 1, 1, 1, 1, 1], cap_start=True, cap_end=True)
    for f in bm.faces:
        c = f.calc_center_median()
        if c.y < -1.10 and c.z > 0.86 and abs(c.x) < 0.66:
            f.material_index = 0

    # Underbody floor pan & side rocker sills (connecting front to rear smoothly)
    add_box(bm, (0.0, -0.08, 0.22), (1.68, 2.25, 0.08), mat_idx=2)
    for sx in (-1, 1):
        add_box(bm, (sx * 0.83, -0.10, 0.24), (0.12, 2.15, 0.12), mat_idx=1)

    # Streamlined arched roof + A/B/C pillars (Pearl White)
    roof_rings = [
        [(-0.62, 0.42, 1.41), (0.0, 0.44, 1.46), (0.62, 0.42, 1.41), (0.60, 0.42, 1.37), (-0.60, 0.42, 1.37)],
        [(-0.65, -0.15, 1.45), (0.0, -0.15, 1.50), (0.65, -0.15, 1.45), (0.63, -0.15, 1.41), (-0.63, -0.15, 1.41)],
        [(-0.63, -0.75, 1.43), (0.0, -0.75, 1.48), (0.63, -0.75, 1.43), (0.61, -0.75, 1.39), (-0.61, -0.75, 1.39)],
        [(-0.58, -1.25, 1.33), (0.0, -1.25, 1.37), (0.58, -1.25, 1.33), (0.56, -1.25, 1.29), (-0.56, -1.25, 1.29)],
    ]
    loft_rings(bm, roof_rings, mat_indices=[0, 0, 0], cap_start=True, cap_end=True)

    # Smooth sculpted A-pillars, B-pillars, C-pillars (flush with roof & fenders)
    for sx in (-1, 1):
        # Flush lofted A-pillar
        loft_rings(
            bm,
            [
                [(sx * 0.72, 0.90, 0.85), (sx * 0.78, 0.90, 0.85), (sx * 0.76, 0.82, 0.88), (sx * 0.70, 0.82, 0.88)],
                [(sx * 0.56, 0.42, 1.41), (sx * 0.62, 0.42, 1.41), (sx * 0.60, 0.34, 1.42), (sx * 0.54, 0.34, 1.42)],
            ],
            mat_indices=[0],
            cap_start=True,
            cap_end=True,
        )
        # B-pillar (black gloss trim)
        add_box(bm, (sx * 0.72, -0.15, 1.15), (0.04, 0.11, 0.56), mat_idx=2)
        # Flush lofted C-pillar fastback sail
        loft_rings(
            bm,
            [
                [(sx * 0.68, -1.72, 0.97), (sx * 0.78, -1.72, 0.97), (sx * 0.76, -1.56, 1.02), (sx * 0.66, -1.56, 1.02)],
                [(sx * 0.53, -1.25, 1.33), (sx * 0.60, -1.25, 1.33), (sx * 0.58, -1.12, 1.35), (sx * 0.51, -1.12, 1.35)],
            ],
            mat_indices=[0],
            cap_start=True,
            cap_end=True,
        )

    # Smooth continuous wheel arch flares (4 curved arches around y=+1.42 and y=-1.42)
    for sx in (-1, 1):
        for wy in (1.42, -1.42):
            n_seg = 16
            r_in, r_out = 0.34, 0.385
            in_r, out_r = [], []
            for i in range(n_seg + 1):
                a = math.pi * i / n_seg
                in_r.append(bm.verts.new((sx * 0.885, wy + r_in * math.cos(a), 0.315 + r_in * math.sin(a))))
                out_r.append(bm.verts.new((sx * 0.875, wy + r_out * math.cos(a), 0.315 + r_out * math.sin(a))))
            for i in range(n_seg):
                f = bm.faces.new((in_r[i], in_r[i + 1], out_r[i + 1], out_r[i]))
                f.material_index = 2

    # BYD Dragon Face front grille + chrome moustache + flush sculpted LED headlights + EV plate
    add_box(bm, (0.0, 2.31, 0.40), (1.02, 0.06, 0.22), mat_idx=2)
    add_box(bm, (0.0, 2.31, 0.58), (1.28, 0.05, 0.04), mat_idx=3)
    for sx in (-1, 1):
        add_box(bm, (sx * 0.62, 2.16, 0.63), (0.30, 0.14, 0.07), mat_idx=4)
        add_box(bm, (sx * 0.70, 2.22, 0.42), (0.18, 0.07, 0.055), mat_idx=2)
    add_uv_quad(
        bm,
        [(0.22, 2.345, 0.34), (-0.22, 2.345, 0.34), (-0.22, 2.345, 0.46), (0.22, 2.345, 0.46)],
        [(0, 0), (1, 0), (1, 1), (0, 1)],
        mat_idx=6,
    )

    # Rear full-width LED taillight bar + lower diffuser + EV plate
    add_box(bm, (0.0, -2.30, 0.82), (1.42, 0.05, 0.07), mat_idx=5)
    add_box(bm, (0.0, -2.29, 0.32), (1.28, 0.08, 0.12), mat_idx=2)
    add_uv_quad(
        bm,
        [(-0.22, -2.345, 0.56), (0.22, -2.345, 0.56), (0.22, -2.345, 0.68), (-0.22, -2.345, 0.68)],
        [(0, 0), (1, 0), (1, 1), (0, 1)],
        mat_idx=6,
    )

    # Taxi roof dome sign (TAXI 运城·空车)
    add_box(bm, (0.0, 0.02, 1.50), (0.56, 0.20, 0.04), mat_idx=2)
    add_box(bm, (0.0, 0.02, 1.58), (0.52, 0.16, 0.14), mat_idx=7)
    add_uv_quad(
        bm,
        [(0.25, 0.105, 1.515), (-0.25, 0.105, 1.515), (-0.25, 0.105, 1.645), (0.25, 0.105, 1.645)],
        [(0, 0), (1, 0), (1, 1), (0, 1)],
        mat_idx=7,
    )
    add_uv_quad(
        bm,
        [(-0.25, -0.065, 1.515), (0.25, -0.065, 1.515), (0.25, -0.065, 1.645), (-0.25, -0.065, 1.645)],
        [(0, 0), (1, 0), (1, 1), (0, 1)],
        mat_idx=7,
    )

    create_mesh_obj("Body_Shell", bm, body_mats, parent=root, smooth=True, bevel_width=0.015, weighted_normal=True)

    # ---- 2. TRANSPARENT GLASS (Windshield + Rear Glass) ----
    bm_g = bmesh.new()
    add_uv_quad(
        bm_g,
        [(-0.74, 0.90, 0.87), (0.74, 0.90, 0.87), (0.58, 0.42, 1.38), (-0.58, 0.42, 1.38)],
        [(0, 0), (1, 0), (1, 1), (0, 1)],
        mat_idx=0,
    )
    add_uv_quad(
        bm_g,
        [(0.72, -1.75, 0.97), (-0.72, -1.75, 0.97), (-0.56, -1.25, 1.31), (0.56, -1.25, 1.31)],
        [(0, 0), (1, 0), (1, 1), (0, 1)],
        mat_idx=0,
    )
    create_mesh_obj("Glass_Windows", bm_g, [m_glass], parent=root, smooth=False)

    # ---- 3. 4 HINGED ANIMATABLE DOORS (Front-edge hinge pivots!) ----
    # Door_FL / Door_FR: Y=[+0.88 .. -0.12] (hinge at Y=+0.88, span=-1.00)
    # Door_RL / Door_RR: Y=[-0.16 .. -1.10] (hinge at Y=-0.16, span=-0.94)
    def make_door(dname, side_x, y_hinge, y_span, is_front):
        bm_d = bmesh.new()
        # Local coords: origin at hinge (side_x * 0.86, y_hinge, 0.30)
        # Body extends in Y from 0 to y_span (negative)
        ym = y_span * 0.5
        L = abs(y_span) - 0.02
        # Curved outer door skin (teal lower + subtle upper beltline bulge)
        add_box(bm_d, (0.0, ym, 0.28), (0.06, L, 0.56), mat_idx=0)  # Teal outer panel
        # Inner dark door trim card + armrest
        add_box(bm_d, (-side_x * 0.04, ym, 0.28), (0.04, L - 0.06, 0.48), mat_idx=1)
        add_box(bm_d, (-side_x * 0.07, ym, 0.32), (0.05, 0.42, 0.06), mat_idx=1)
        # Window frame + glass (clean sloped loop matching glass corners)
        p_bot_f = (-side_x * 0.02, -0.04, 0.56)
        p_bot_r = (-side_x * 0.02, y_span + 0.04, 0.56)
        p_top_r = (-side_x * 0.15, y_span + 0.08 if not is_front else y_span + 0.04, 1.07)
        p_top_f = (-side_x * 0.15, -0.46 if is_front else -0.04, 1.07)
        if is_front:
            add_cyl(bm_d, p_bot_f, p_top_f, 0.018, segs=8, mat_idx=1)
            add_cyl(bm_d, p_top_f, p_top_r, 0.018, segs=8, mat_idx=1)
            add_cyl(bm_d, p_top_r, p_bot_r, 0.020, segs=8, mat_idx=1)
            # Side mirror on front door
            add_box(bm_d, (side_x * 0.11, -0.14, 0.62), (0.16, 0.10, 0.09), mat_idx=0)
            # Door decal: -X side viewed from -X has +Y (front) on left; +X side viewed from +X has -Y (rear) on left
            if side_x < 0:
                add_uv_quad(
                    bm_d,
                    [(-0.034, ym + 0.24, 0.26), (-0.034, ym - 0.24, 0.26), (-0.034, ym - 0.24, 0.48), (-0.034, ym + 0.24, 0.48)],
                    [(0, 0), (1, 0), (1, 1), (0, 1)],
                    mat_idx=4,
                )
            else:
                add_uv_quad(
                    bm_d,
                    [(0.034, ym - 0.24, 0.26), (0.034, ym + 0.24, 0.26), (0.034, ym + 0.24, 0.48), (0.034, ym - 0.24, 0.48)],
                    [(0, 0), (1, 0), (1, 1), (0, 1)],
                    mat_idx=4,
                )
        else:
            p_top_r = (-side_x * 0.15, y_span + 0.22, 1.03)
            add_cyl(bm_d, p_bot_f, p_top_f, 0.018, segs=8, mat_idx=1)
            add_cyl(bm_d, p_top_f, p_top_r, 0.018, segs=8, mat_idx=1)
            add_cyl(bm_d, p_top_r, p_bot_r, 0.020, segs=8, mat_idx=1)
        # Door handle
        add_box(bm_d, (side_x * 0.035, y_span + 0.14, 0.46), (0.025, 0.14, 0.035), mat_idx=3)
        # Sloped transparent door window pane
        add_uv_quad(
            bm_d,
            [p_bot_f, p_bot_r, p_top_r, p_top_f],
            [(0, 0), (1, 0), (1, 1), (0, 1)],
            mat_idx=2,
        )
        dobj = create_mesh_obj(dname, bm_d, [m_teal, m_dark, m_glass, m_chrome, m_decal], parent=root, smooth=True, bevel_width=0.008)
        dobj.location = (side_x * 0.85, y_hinge, 0.30)
        return dobj

    make_door("Door_FL", -1, 0.86, -0.98, is_front=True)
    make_door("Door_FR", 1, 0.86, -0.98, is_front=True)
    make_door("Door_RL", -1, -0.14, -0.94, is_front=False)
    make_door("Door_RR", 1, -0.14, -0.94, is_front=False)

    # ---- 4. DETAILED INTERIOR COCKPIT & 5 SEATS (Interior_Root) ----
    int_root = bpy.data.objects.new("Interior_Root", None)
    int_root.parent = root
    bpy.context.collection.objects.link(int_root)

    bm_int = bmesh.new()
    # 0:carpet, 1:dark, 2:seat, 3:seat_accent, 4:dash_ui, 5:chrome
    int_mats = [m_carpet, m_dark, m_seat, m_seat_accent, m_dash_ui, m_chrome]
    add_box(bm_int, (0.0, -0.10, 0.28), (1.52, 1.98, 0.04), mat_idx=0)  # Cabin floor
    # Dashboard + center console
    add_box(bm_int, (0.0, 0.68, 0.72), (1.46, 0.38, 0.30), mat_idx=1)
    add_box(bm_int, (0.0, 0.22, 0.46), (0.24, 0.92, 0.28), mat_idx=1)  # Center console + armrest
    add_cyl(bm_int, (0.0, 0.32, 0.60), (0.0, 0.32, 0.68), 0.025, segs=10, mat_idx=5)  # Gear selector

    # Digital instrument cluster (left half of taxi_dash_ui.png)
    add_uv_quad(
        bm_int,
        [(-0.54, 0.49, 0.72), (-0.22, 0.49, 0.72), (-0.22, 0.49, 0.87), (-0.54, 0.49, 0.87)],
        [(0.02, 0.04), (0.48, 0.04), (0.48, 0.96), (0.02, 0.96)],
        mat_idx=4,
    )
    # BYD rotatable DiLink center tablet (upper right of taxi_dash_ui.png)
    add_box(bm_int, (0.0, 0.48, 0.84), (0.28, 0.025, 0.18), mat_idx=1)
    add_uv_quad(
        bm_int,
        [(-0.13, 0.465, 0.76), (0.13, 0.465, 0.76), (0.13, 0.465, 0.92), (-0.13, 0.465, 0.92)],
        [(0.52, 0.34), (0.98, 0.34), (0.98, 0.96), (0.52, 0.96)],
        mat_idx=4,
    )
    # Glowing red taximeter display on dash top/center
    add_box(bm_int, (0.0, 0.56, 0.93), (0.18, 0.06, 0.07), mat_idx=1)
    add_uv_quad(
        bm_int,
        [(-0.08, 0.528, 0.90), (0.08, 0.528, 0.90), (0.08, 0.528, 0.96), (-0.08, 0.528, 0.96)],
        [(0.52, 0.03), (0.98, 0.03), (0.98, 0.28), (0.52, 0.28)],
        mat_idx=4,
    )

    # 3-spoke steering wheel (driver at X = -0.38)
    add_cyl(bm_int, (-0.38, 0.55, 0.75), (-0.38, 0.38, 0.82), 0.026, segs=12, mat_idx=1)
    for i in range(18):
        a0, a1 = 2 * math.pi * i / 18, 2 * math.pi * (i + 1) / 18
        p0 = (-0.38 + 0.165 * math.cos(a0), 0.38 - 0.05 * math.sin(a0), 0.82 + 0.155 * math.sin(a0))
        p1 = (-0.38 + 0.165 * math.cos(a1), 0.38 - 0.05 * math.sin(a1), 0.82 + 0.155 * math.sin(a1))
        add_cyl(bm_int, p0, p1, 0.016, segs=8, mat_idx=1)
    add_cyl(bm_int, (-0.38, 0.38, 0.82), (-0.23, 0.38, 0.82), 0.014, segs=8, mat_idx=5)
    add_cyl(bm_int, (-0.38, 0.38, 0.82), (-0.53, 0.38, 0.82), 0.014, segs=8, mat_idx=5)
    add_cyl(bm_int, (-0.38, 0.38, 0.82), (-0.38, 0.38, 0.67), 0.014, segs=8, mat_idx=5)

    # 2 Front bucket seats + 3-seat rear bench w/ headrests
    def add_car_seat(sx, sy):
        add_box(bm_int, (sx, sy, 0.42), (0.46, 0.48, 0.11), mat_idx=2)
        add_box(bm_int, (sx, sy - 0.21, 0.74), (0.44, 0.11, 0.54), mat_idx=2)
        add_box(bm_int, (sx, sy - 0.19, 0.74), (0.28, 0.05, 0.44), mat_idx=3)  # Teal sport insert
        add_box(bm_int, (sx, sy - 0.22, 1.09), (0.22, 0.09, 0.17), mat_idx=2)  # Headrest

    add_car_seat(-0.38, 0.06)
    add_car_seat(0.38, 0.06)
    # Rear 3-seat bench
    add_box(bm_int, (0.0, -0.78, 0.44), (1.30, 0.50, 0.14), mat_idx=2)
    add_box(bm_int, (0.0, -1.00, 0.76), (1.28, 0.12, 0.52), mat_idx=2)
    for hx in (-0.42, 0.0, 0.42):
        add_box(bm_int, (hx, -1.01, 1.08), (0.22, 0.09, 0.15), mat_idx=2)

    create_mesh_obj("Taxi_Interior_Mesh", bm_int, int_mats, parent=int_root, smooth=True, bevel_width=0.01)

    # ---- 5. 4 WHEELS & SEAT EMPTIES ----
    steer_fl = bpy.data.objects.new("Steer_FL", None)
    steer_fl.location = (-0.77, 1.42, 0.315)
    steer_fl.parent = root
    bpy.context.collection.objects.link(steer_fl)
    build_sedan_wheel("Wheel_FL", steer_fl, (0, 0, 0), m_tire, m_rim, m_caliper)

    steer_fr = bpy.data.objects.new("Steer_FR", None)
    steer_fr.location = (0.77, 1.42, 0.315)
    steer_fr.parent = root
    bpy.context.collection.objects.link(steer_fr)
    build_sedan_wheel("Wheel_FR", steer_fr, (0, 0, 0), m_tire, m_rim, m_caliper)

    build_sedan_wheel("Wheel_RL", root, (-0.77, -1.42, 0.315), m_tire, m_rim, m_caliper)
    build_sedan_wheel("Wheel_RR", root, (0.77, -1.42, 0.315), m_tire, m_rim, m_caliper)

    for ename, eloc in [
        ("Seat_Driver", (-0.38, 0.06, 0.50)),
        ("Seat_Pass_FR", (0.38, 0.06, 0.50)),
        ("Seat_Pass_RL", (-0.40, -0.76, 0.52)),
        ("Seat_Pass_RR", (0.40, -0.76, 0.52)),
    ]:
        eobj = bpy.data.objects.new(ename, None)
        eobj.location = eloc
        eobj.parent = root
        bpy.context.collection.objects.link(eobj)

    out_glb = os.path.join(GLB_DIR, "veh_taxi_qinev_b_grade.glb")
    select_hierarchy(root)
    bpy.ops.export_scene.gltf(filepath=out_glb, use_selection=True, export_format="GLB", export_image_format="AUTO")
    print("EXPORTED:", out_glb)
    return out_glb


def render_taxi_qa(glb_path):
    def setup_scene():
        clear_scene()
        bpy.ops.import_scene.gltf(filepath=glb_path)
        scene = bpy.context.scene
        scene.render.engine = "BLENDER_EEVEE"
        scene.eevee.taa_render_samples = 48
        scene.render.resolution_x = 1280
        scene.render.resolution_y = 860
        scene.render.image_settings.file_format = "PNG"
        scene.view_settings.view_transform = "AgX"
        try:
            scene.view_settings.look = "AgX - Medium High Contrast"
        except Exception:
            pass
        world = bpy.data.worlds.new("W")
        scene.world = world
        world.use_nodes = True
        bg = world.node_tree.nodes.get("Background")
        bg.inputs["Color"].default_value = (0.18, 0.20, 0.24, 1.0)
        bg.inputs["Strength"].default_value = 0.95

        bpy.ops.mesh.primitive_plane_add(size=24, location=(0, 0, -0.002))
        fl = bpy.context.active_object
        fl.data.materials.append(make_mat("Floor", (0.18, 0.19, 0.21), roughness=0.72))

        for name, loc, rot, eng, sz in [
            ("Key", (4.5, 5.0, 4.5), (50, 0, 140), 580, 3.5),
            ("Fill", (-4.5, -4.0, 3.2), (60, 0, -45), 320, 4.0),
            ("Rim", (0.0, -5.5, 4.0), (55, 0, 0), 380, 3.5),
        ]:
            ld = bpy.data.lights.new(name, type="AREA")
            ld.energy = eng
            ld.size = sz
            lo = bpy.data.objects.new(name, ld)
            bpy.context.collection.objects.link(lo)
            lo.location = loc
            lo.rotation_euler = tuple(math.radians(a) for a in rot)

    def shoot(cam_pos, target, lens, out_png):
        cam_d = bpy.data.cameras.new("Cam")
        cam_d.lens = lens
        cam = bpy.data.objects.new("Cam", cam_d)
        bpy.context.collection.objects.link(cam)
        cam.location = cam_pos
        cam.rotation_euler = (Vector(target) - Vector(cam_pos)).to_track_quat("-Z", "Y").to_euler()
        bpy.context.scene.camera = cam
        bpy.context.scene.render.filepath = os.path.join(QA_DIR, out_png)
        bpy.ops.render.render(write_still=True)

    setup_scene()
    shoot((3.6, 4.1, 1.55), (0.0, 0.0, 0.65), 42, "taxi_closed_front.png")

    setup_scene()
    shoot((-3.6, -4.2, 1.60), (0.0, 0.0, 0.65), 42, "taxi_closed_back.png")

    setup_scene()
    for o in bpy.data.objects:
        o.rotation_mode = "XYZ"
        if o.name in ("Door_FL", "Door_RL"):
            o.rotation_euler.z = math.radians(-52)
        elif o.name in ("Door_FR", "Door_RR"):
            o.rotation_euler.z = math.radians(52)
        elif o.name in ("Steer_FL", "Steer_FR"):
            o.rotation_euler.z = math.radians(22)
    shoot((3.8, 3.8, 1.75), (0.0, -0.1, 0.68), 40, "taxi_doors_open.png")

    setup_scene()
    for o in bpy.data.objects:
        o.rotation_mode = "XYZ"
        if o.name in ("Door_FL", "Door_RL"):
            o.rotation_euler.z = math.radians(-58)
        elif o.name in ("Door_FR", "Door_RR"):
            o.rotation_euler.z = math.radians(58)
    shoot((-2.05, -0.55, 1.28), (0.02, 0.52, 0.78), 28, "taxi_interior.png")


if __name__ == "__main__":
    glb = build_taxi()
    render_taxi_qa(glb)
    print("DONE TAXI B-GRADE")
