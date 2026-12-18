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
        bsdf.inputs["Coat Roughness"].default_value = 0.06
    if emission is not None and emission_strength > 0:
        bsdf.inputs["Emission Color"].default_value = (*emission, 1.0)
        bsdf.inputs["Emission Strength"].default_value = emission_strength
    if alpha < 1.0:
        bsdf.inputs["Alpha"].default_value = alpha
        if "Specular IOR Level" in bsdf.inputs:
            bsdf.inputs["Specular IOR Level"].default_value = 0.85
        if hasattr(mat, "surface_render_method"):
            mat.surface_render_method = "BLENDED"
        if hasattr(mat, "blend_method"):
            mat.blend_method = "BLEND"
    return mat


def make_tex_mat(name, img_path, roughness=0.25, metallic=0.1, coat=0.5, emission_strength=0.0):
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
    v0 = Vector(p0)
    v1 = Vector(p1)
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


def create_mesh_obj(name, bm, mats, parent=None, smooth=True, bevel_width=0.0, weighted_normal=False):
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
    if bevel_width > 0:
        bev = obj.modifiers.new("Bevel", "BEVEL")
        bev.width = bevel_width
        bev.segments = 2
        bev.limit_method = "ANGLE"
        bev.angle_limit = math.radians(32)
        bev.use_clamp_overlap = True
    if weighted_normal:
        wn = obj.modifiers.new("WeightedNormal", "WEIGHTED_NORMAL")
        wn.mode = "FACE_AREA"
        wn.keep_sharp = True
    if parent:
        obj.parent = parent
    return obj


def build_bus_wheel(name, parent, loc, mat_tire, mat_rim, mat_disc):
    bm = bmesh.new()
    # Tire along X axis (width 0.28, outer radius 0.48, rim radius 0.27)
    segs = 32
    w_half = 0.14
    r_out = 0.48
    r_shoulder = 0.44
    r_rim = 0.26

    # Profile ring in (X, R) revolved around X
    profile = [
        (-w_half * 0.85, r_rim),
        (-w_half, r_shoulder),
        (-w_half * 0.78, r_out),
        (w_half * 0.78, r_out),
        (w_half, r_shoulder),
        (w_half * 0.85, r_rim),
    ]
    rings = []
    for px, pr in profile:
        ring = []
        for i in range(segs):
            a = 2.0 * math.pi * i / segs
            ring.append(bm.verts.new((px, pr * math.cos(a), pr * math.sin(a))))
        rings.append(ring)

    for r_idx in range(len(rings) - 1):
        ra, rb = rings[r_idx], rings[r_idx + 1]
        for i in range(segs):
            j = (i + 1) % segs
            f = bm.faces.new((ra[i], ra[j], rb[j], rb[i]))
            f.material_index = 0

    # Inner & outer alloy rim discs + hub cap
    for side in (-1, 1):
        x_face = side * (w_half * 0.78)
        x_hub = side * (w_half * 0.88)
        c_v = bm.verts.new((x_hub, 0, 0))
        rim_ring = [bm.verts.new((x_face, r_rim * math.cos(2 * math.pi * i / segs), r_rim * math.sin(2 * math.pi * i / segs))) for i in range(segs)]
        for i in range(segs):
            j = (i + 1) % segs
            verts = (c_v, rim_ring[i], rim_ring[j]) if side > 0 else (c_v, rim_ring[j], rim_ring[i])
            f = bm.faces.new(verts)
            f.material_index = 1

    # 8 lug bolts on outer side
    side_sign = -1 if loc[0] < 0 else 1
    for i in range(8):
        a = 2.0 * math.pi * i / 8
        by, bz = 0.13 * math.cos(a), 0.13 * math.sin(a)
        add_cyl(bm, (side_sign * 0.10, by, bz), (side_sign * 0.135, by, bz), 0.014, segs=8, mat_idx=2)

    obj = create_mesh_obj(name, bm, [mat_tire, mat_rim, mat_disc], parent=parent, smooth=True)
    obj.location = loc
    return obj


def build_bus():
    clear_scene()
    root = bpy.data.objects.new("Veh_Bus_Dayun_Root", None)
    bpy.context.collection.objects.link(root)

    # Materials
    m_white = make_mat("Mat_Bus_White", (0.93, 0.94, 0.96), metallic=0.05, roughness=0.22, coat=0.7)
    m_livery = make_tex_mat("Mat_Bus_Livery", os.path.join(TEX_DIR, "bus_dayun_livery.png"), roughness=0.24, metallic=0.08, coat=0.7)
    m_dark = make_mat("Mat_Bus_TrimDark", (0.07, 0.08, 0.09), metallic=0.15, roughness=0.42)
    m_chrome = make_mat("Mat_Bus_Chrome", (0.85, 0.88, 0.92), metallic=0.95, roughness=0.14)
    m_glass = make_mat("Mat_Bus_Glass", (0.14, 0.24, 0.28), metallic=0.05, roughness=0.04, alpha=0.25)
    m_led_front = make_tex_mat("Mat_Bus_LED_Front", os.path.join(TEX_DIR, "bus_led_front.png"), roughness=0.15, coat=0.2, emission_strength=3.2)
    m_plate = make_tex_mat("Mat_Bus_Plate", os.path.join(TEX_DIR, "plate_bus_ev.png"), roughness=0.25, coat=0.3, emission_strength=0.15)
    m_headlight = make_mat("Mat_Bus_Headlight", (0.96, 0.98, 1.0), roughness=0.1, emission=(0.95, 0.98, 1.0), emission_strength=4.0)
    m_taillight = make_mat("Mat_Bus_Taillight", (0.85, 0.08, 0.06), roughness=0.15, emission=(0.95, 0.08, 0.05), emission_strength=2.6)
    m_amber = make_mat("Mat_Bus_Amber", (0.95, 0.55, 0.05), roughness=0.15, emission=(1.0, 0.58, 0.06), emission_strength=2.2)

    m_floor = make_mat("Mat_Bus_Floor", (0.14, 0.16, 0.18), roughness=0.65)
    m_seat_blue = make_mat("Mat_Bus_SeatBlue", (0.08, 0.28, 0.62), roughness=0.58)
    m_seat_shell = make_mat("Mat_Bus_SeatShell", (0.76, 0.78, 0.80), roughness=0.35)
    m_pole_yellow = make_mat("Mat_Bus_PoleYellow", (0.96, 0.74, 0.06), metallic=0.2, roughness=0.28)
    m_green_scan = make_mat("Mat_Bus_Scanner", (0.08, 0.82, 0.38), roughness=0.2, emission=(0.1, 0.9, 0.4), emission_strength=2.0)
    m_ceil_led = make_mat("Mat_Bus_CeilLED", (0.98, 0.98, 0.94), roughness=0.15, emission=(1.0, 0.98, 0.92), emission_strength=2.4)
    m_tire = make_mat("Mat_Bus_Tire", (0.06, 0.06, 0.065), roughness=0.72)
    m_rim = make_mat("Mat_Bus_Rim", (0.78, 0.81, 0.85), metallic=0.88, roughness=0.22)
    m_disc = make_mat("Mat_Bus_Disc", (0.35, 0.37, 0.40), metallic=0.82, roughness=0.35)

    # ---- 1. BODY SHELL (10.5m x 2.55m x 3.15m) ----
    # Indices: 0:white, 1:livery, 2:dark, 3:chrome, 4:led_front, 5:plate, 6:headlight, 7:taillight, 8:amber
    body_mats = [m_white, m_livery, m_dark, m_chrome, m_led_front, m_plate, m_headlight, m_taillight, m_amber]
    bm = bmesh.new()
    uv_layer = bm.loops.layers.uv.verify()

    W_half = 1.275
    Y_front = 5.25
    Y_rear = -5.25

    # Livery UV helpers: Z in [0.28..3.06] -> V in [0..1]
    def uv_left(y, z):  # -X side viewed from -X: left is +Y, right is -Y
        return ((5.25 - y) / 10.5, max(0.0, min(1.0, (z - 0.28) / (3.06 - 0.28))))

    def uv_right(y, z):  # +X side viewed from +X: left is -Y, right is +Y
        return ((y + 5.25) / 10.5, max(0.0, min(1.0, (z - 0.28) / (3.06 - 0.28))))

    # Left (-X) continuous side lower belt (split around wheel wells y=[2.25..3.45] & y=[-3.25..-2.05])
    # Segments along Y from -5.20 to +5.15
    y_segs_L = [
        (-5.20, -3.25, 0.30, 1.18),
        (-3.25, -2.05, 1.04, 1.18),  # above rear wheel arch
        (-2.05, 2.25, 0.30, 1.18),
        (2.25, 3.45, 1.04, 1.18),    # above front wheel arch
        (3.45, 5.15, 0.30, 1.18),
    ]
    for y0, y1, z0, z1 in y_segs_L:
        # Outer skin with slight inward tumblehome at bottom
        x_bot = -1.24 if z0 < 0.5 else -W_half
        pts = [(-W_half, y0, z1), (-W_half, y1, z1), (x_bot, y1, z0), (x_bot, y0, z0)]
        uvs = [uv_left(y0, z1), uv_left(y1, z1), uv_left(y1, z0), uv_left(y0, z0)]
        add_uv_quad(bm, pts, uvs, mat_idx=1)
        # Inner wall thickness
        add_box(bm, (-1.20, (y0 + y1) * 0.5, (z0 + z1) * 0.5), (0.06, y1 - y0, z1 - z0), mat_idx=2)

    # Right (+X) side lower belt (door openings at Mid [-0.65..0.55] & Front [3.45..4.65])
    y_segs_R = [
        (-5.20, -3.25, 0.30, 1.18),
        (-3.25, -2.05, 1.04, 1.18),
        (-2.05, -0.65, 0.30, 1.18),
        (0.55, 2.25, 0.30, 1.18),
        (2.25, 3.45, 1.04, 1.18),
        (4.65, 5.15, 0.30, 1.18),
    ]
    for y0, y1, z0, z1 in y_segs_R:
        x_bot = 1.24 if z0 < 0.5 else W_half
        pts = [(W_half, y1, z1), (W_half, y0, z1), (x_bot, y0, z0), (x_bot, y1, z0)]
        uvs = [uv_right(y1, z1), uv_right(y0, z1), uv_right(y0, z0), uv_right(y1, z0)]
        add_uv_quad(bm, pts, uvs, mat_idx=1)
        add_box(bm, (1.20, (y0 + y1) * 0.5, (z0 + z1) * 0.5), (0.06, y1 - y0, z1 - z0), mat_idx=2)

    # Upper window header & roof cantrails (both sides, z=2.44..3.06)
    for side in (-1, 1):
        add_box(bm, (side * 1.21, 0.0, 2.76), (0.13, 10.38, 0.60), mat_idx=0)
        add_box(bm, (side * 1.24, 0.0, 2.43), (0.08, 10.30, 0.06), mat_idx=2)
    # Lower window-sill trim: continuous on -X, split around doorways on +X
    add_box(bm, (-1.24, 0.0, 1.18), (0.08, 10.30, 0.05), mat_idx=2)
    for y0, y1 in [(-5.15, -0.68), (0.58, 3.42), (4.68, 5.15)]:
        add_box(bm, (1.24, (y0 + y1) * 0.5, 1.18), (0.08, y1 - y0, 0.05), mat_idx=2)

    # Window pillars (z=1.18..2.44)
    pillars_L = [-5.08, -3.55, -1.95, -0.35, 1.25, 2.85, 4.95]
    for py in pillars_L:
        pw = 0.24 if abs(py) > 4.8 else 0.13
        add_box(bm, (-1.22, py, 1.81), (0.10, pw, 1.26), mat_idx=2)
    pillars_R = [-5.08, -3.55, -2.05, -0.73, 0.63, 2.00, 3.37, 4.73, 5.05]
    for py in pillars_R:
        pw = 0.22 if py < -4.8 else 0.13
        add_box(bm, (1.22, py, 1.81), (0.10, pw, 1.26), mat_idx=2)

    # Smooth continuous wheel arch flares (4 wheel wells)
    for sx in (-1, 1):
        for wy in (2.85, -2.65):
            n_seg = 18
            r_in, r_out = 0.54, 0.61
            x_in, x_out = sx * 1.22, sx * 1.29
            in_ring, out_ring = [], []
            for i in range(n_seg + 1):
                a = math.pi * i / n_seg
                ca, sa = math.cos(a), math.sin(a)
                in_ring.append(bm.verts.new((x_out, wy + r_in * ca, 0.48 + r_in * sa)))
                out_ring.append(bm.verts.new((x_out, wy + r_out * ca, 0.48 + r_out * sa)))
            for i in range(n_seg):
                f = bm.faces.new((in_ring[i], in_ring[i + 1], out_ring[i + 1], out_ring[i]))
                f.material_index = 2

    # Roof slab + streamlined rooftop AC pod
    add_box(bm, (0.0, 0.0, 3.04), (2.48, 10.40, 0.12), mat_idx=0)
    add_box(bm, (0.0, 0.35, 3.21), (1.72, 4.10, 0.24), mat_idx=0)
    add_box(bm, (0.0, 0.35, 3.22), (1.76, 3.40, 0.08), mat_idx=2)  # AC vent grille band
    add_box(bm, (0.0, -3.20, 3.17), (1.50, 1.85, 0.16), mat_idx=0)  # Rear battery pack fairing

    # Front Mask (Y = +5.15..5.25)
    add_box(bm, (0.0, 5.14, 0.74), (2.48, 0.22, 0.88), mat_idx=0)  # Lower front panel
    add_box(bm, (0.0, 5.20, 0.38), (2.52, 0.18, 0.22), mat_idx=2)  # Front bumper
    add_box(bm, (0.0, 5.24, 0.94), (1.70, 0.04, 0.05), mat_idx=3)  # Dayun chrome grille bar
    add_box(bm, (0.0, 5.15, 2.78), (2.44, 0.22, 0.52), mat_idx=0)  # Upper forehead above windshield
    # Front LED destination sign box (viewed from +Y: +X is left, -X is right)
    add_uv_quad(
        bm,
        [(0.92, 5.265, 2.58), (-0.92, 5.265, 2.58), (-0.92, 5.265, 2.94), (0.92, 5.265, 2.94)],
        [(0, 0), (1, 0), (1, 1), (0, 1)],
        mat_idx=4,
    )
    # Front headlights + amber turn signals
    for sx in (-1, 1):
        add_box(bm, (sx * 0.96, 5.24, 0.72), (0.34, 0.06, 0.14), mat_idx=6)
        add_box(bm, (sx * 1.14, 5.23, 0.84), (0.10, 0.05, 0.08), mat_idx=8)
    # Front plate
    add_uv_quad(
        bm,
        [(0.24, 5.295, 0.33), (-0.24, 5.295, 0.33), (-0.24, 5.295, 0.47), (0.24, 5.295, 0.47)],
        [(0, 0), (1, 0), (1, 1), (0, 1)],
        mat_idx=5,
    )

    # Rear Mask (Y = -5.25..-5.12)
    add_box(bm, (0.0, -5.16, 0.88), (2.48, 0.18, 1.16), mat_idx=0)
    add_box(bm, (0.0, -5.20, 0.38), (2.52, 0.16, 0.22), mat_idx=2)  # Rear bumper
    add_box(bm, (0.0, -5.16, 2.66), (2.46, 0.18, 0.76), mat_idx=0)  # Rear top header
    for sx in (-1, 1):
        add_box(bm, (sx * 1.06, -5.25, 0.92), (0.18, 0.04, 0.44), mat_idx=7)  # Red tail lamps
        add_box(bm, (sx * 1.06, -5.25, 1.22), (0.18, 0.04, 0.12), mat_idx=8)  # Amber indicator
    add_uv_quad(
        bm,
        [(-0.24, -5.285, 0.56), (0.24, -5.285, 0.56), (0.24, -5.285, 0.70), (-0.24, -5.285, 0.70)],
        [(0, 0), (1, 0), (1, 1), (0, 1)],
        mat_idx=5,
    )

    # Side mirrors on tubular brackets
    for sx in (-1, 1):
        add_cyl(bm, (sx * 1.24, 5.05, 2.05), (sx * 1.44, 5.25, 2.00), 0.016, segs=8, mat_idx=2)
        add_cyl(bm, (sx * 1.24, 5.05, 1.65), (sx * 1.44, 5.25, 1.72), 0.016, segs=8, mat_idx=2)
        add_box(bm, (sx * 1.45, 5.26, 1.86), (0.10, 0.16, 0.38), mat_idx=2)

    create_mesh_obj("Body_Shell", bm, body_mats, parent=root, smooth=True, bevel_width=0.025, weighted_normal=True)

    # ---- 2. TRANSPARENT GLASS WINDOWS ----
    bm_g = bmesh.new()
    # Left & Right side window panes
    add_box(bm_g, (-1.22, -0.05, 1.81), (0.02, 9.85, 1.20), mat_idx=0)
    # Right side panes split around doors
    add_box(bm_g, (1.22, -2.85, 1.81), (0.02, 4.20, 1.20), mat_idx=0)
    add_box(bm_g, (1.22, 2.00, 1.81), (0.02, 2.65, 1.20), mat_idx=0)
    # Front panoramic windshield (slightly sloped)
    add_uv_quad(
        bm_g,
        [(-1.18, 5.18, 1.18), (1.18, 5.18, 1.18), (1.16, 5.05, 2.52), (-1.16, 5.05, 2.52)],
        [(0, 0), (1, 0), (1, 1), (0, 1)],
        mat_idx=0,
    )
    # Rear window
    add_box(bm_g, (0.0, -5.20, 1.88), (2.15, 0.02, 0.80), mat_idx=0)
    create_mesh_obj("Glass_Windows", bm_g, [m_glass], parent=root, smooth=False)

    # ---- 3. 4 HINGED ANIMATABLE DOORS ----
    door_specs = [
        ("Door_Front_L", (1.23, 3.48, 0.18), +0.58, 1),
        ("Door_Front_R", (1.23, 4.62, 0.18), -0.58, -1),
        ("Door_Mid_L", (1.23, -0.62, 0.18), +0.58, 1),
        ("Door_Mid_R", (1.23, 0.52, 0.18), -0.58, -1),
    ]
    for dname, hinge_pos, span_y, _ in door_specs:
        bm_d = bmesh.new()
        cy = span_y * 0.5
        # Aluminum frame + lower body + glass upper
        add_box(bm_d, (0.0, cy, 0.45), (0.045, abs(span_y) - 0.02, 0.90), mat_idx=0)  # Lower panel
        add_box(bm_d, (0.0, 0.03 * (1 if span_y > 0 else -1), 1.45), (0.05, 0.06, 1.12), mat_idx=1)  # Hinge stile
        add_box(bm_d, (0.0, span_y - 0.03 * (1 if span_y > 0 else -1), 1.45), (0.05, 0.06, 1.12), mat_idx=1)  # Latch stile
        add_box(bm_d, (0.0, cy, 1.98), (0.05, abs(span_y) - 0.02, 0.08), mat_idx=1)  # Top rail
        add_box(bm_d, (0.0, cy, 1.42), (0.018, abs(span_y) - 0.12, 1.04), mat_idx=2)  # Door glass
        dobj = create_mesh_obj(dname, bm_d, [m_white, m_dark, m_glass], parent=root, smooth=True, bevel_width=0.008)
        dobj.location = hinge_pos

    # ---- 4. DETAILED INTERIOR (Interior_Root) ----
    int_root = bpy.data.objects.new("Interior_Root", None)
    int_root.parent = root
    bpy.context.collection.objects.link(int_root)

    bm_int = bmesh.new()
    # Floor & steps (0:floor, 1:seat_blue, 2:seat_shell, 3:pole_yellow, 4:dark, 5:scanner, 6:ceil_led, 7:glass)
    int_mats = [m_floor, m_seat_blue, m_seat_shell, m_pole_yellow, m_dark, m_green_scan, m_ceil_led, m_glass]
    add_box(bm_int, (0.0, 0.0, 0.38), (2.34, 10.10, 0.06), mat_idx=0)  # Main floor
    # Stepwells
    for sy in (4.05, -0.05):
        add_box(bm_int, (1.02, sy, 0.22), (0.42, 1.16, 0.06), mat_idx=3)  # Yellow edge lower step
        add_box(bm_int, (0.82, sy, 0.32), (0.34, 1.16, 0.06), mat_idx=3)  # Upper step

    # Driver cockpit: dash, steering wheel, shield partition
    add_box(bm_int, (-0.72, 4.78, 0.92), (0.86, 0.42, 0.56), mat_idx=4)  # Dashboard
    add_cyl(bm_int, (-0.72, 4.62, 0.98), (-0.72, 4.44, 1.15), 0.032, segs=12, mat_idx=4)  # Steering column
    # Steering wheel ring
    for i in range(16):
        a0 = 2 * math.pi * i / 16
        a1 = 2 * math.pi * (i + 1) / 16
        p0 = (-0.72 + 0.20 * math.cos(a0), 4.44 - 0.10 * math.sin(a0), 1.15 + 0.17 * math.sin(a0))
        p1 = (-0.72 + 0.20 * math.cos(a1), 4.44 - 0.10 * math.sin(a1), 1.15 + 0.17 * math.sin(a1))
        add_cyl(bm_int, p0, p1, 0.018, segs=8, mat_idx=4)
    # Driver seat
    add_box(bm_int, (-0.72, 4.10, 0.72), (0.48, 0.48, 0.12), mat_idx=1)
    add_box(bm_int, (-0.72, 3.88, 1.08), (0.46, 0.12, 0.64), mat_idx=1)
    # Driver safety shield behind driver
    add_box(bm_int, (-0.72, 3.55, 1.15), (0.88, 0.04, 1.45), mat_idx=7)

    # Farebox + QR Card Scanner by front door
    add_box(bm_int, (0.38, 4.45, 0.84), (0.28, 0.34, 0.88), mat_idx=4)
    add_box(bm_int, (0.54, 4.25, 1.16), (0.14, 0.16, 0.22), mat_idx=5)  # Glowing green scanner

    # 16 Passenger seats (8 left, 8 right in main cabin)
    def add_seat(sx, sy):
        add_box(bm_int, (sx, sy, 0.66), (0.42, 0.42, 0.08), mat_idx=1)  # Cushion
        add_box(bm_int, (sx, sy - 0.19, 0.98), (0.40, 0.08, 0.56), mat_idx=2)  # Backrest shell
        add_box(bm_int, (sx, sy - 0.16, 0.98), (0.36, 0.04, 0.48), mat_idx=1)  # Backrest pad
        add_box(bm_int, (sx, sy - 0.19, 1.29), (0.38, 0.05, 0.05), mat_idx=3)  # Top yellow grab rail
        add_cyl(bm_int, (sx, sy, 0.41), (sx, sy, 0.62), 0.03, segs=8, mat_idx=4)  # Pedestal leg

    seat_ys_left = [2.75, 1.85, 0.95, 0.05, -0.85, -1.85, -2.85, -3.85]
    for sy in seat_ys_left:
        add_seat(-0.88, sy)
    seat_ys_right = [2.65, 1.75, -1.35, -2.25, -3.15, -4.05]
    for sy in seat_ys_right:
        add_seat(0.88, sy)
    # Rear 2 inner seats
    add_seat(-0.36, -4.45)
    add_seat(0.36, -4.45)

    # Yellow vertical stanchion poles + overhead grab rails + hand straps
    for px, py in [(-0.42, 3.25), (0.42, 3.25), (-0.42, 1.25), (0.42, 1.25), (-0.42, -0.85), (0.42, -0.85), (-0.42, -2.95), (0.42, -2.95)]:
        add_cyl(bm_int, (px, py, 0.40), (px, py, 2.75), 0.020, segs=10, mat_idx=3)
    for rx in (-0.42, 0.42):
        add_cyl(bm_int, (rx, -3.5, 2.38), (rx, 3.6, 2.38), 0.018, segs=10, mat_idx=3)
        for hy in (-2.5, -1.5, -0.3, 0.8, 1.9, 2.9):
            add_cyl(bm_int, (rx, hy, 2.38), (rx, hy, 2.15), 0.008, segs=6, mat_idx=4)
            add_box(bm_int, (rx, hy, 2.10), (0.03, 0.09, 0.09), mat_idx=3)

    # Ceiling LED lighting strips
    for lx in (-0.55, 0.55):
        add_box(bm_int, (lx, 0.0, 2.94), (0.12, 8.60, 0.03), mat_idx=6)

    create_mesh_obj("Bus_Interior_Mesh", bm_int, int_mats, parent=int_root, smooth=True)

    # ---- 5. WHEELS & INTERACTION EMPTIES ----
    steer_fl = bpy.data.objects.new("Steer_FL", None)
    steer_fl.location = (-1.05, 2.85, 0.48)
    steer_fl.parent = root
    bpy.context.collection.objects.link(steer_fl)
    build_bus_wheel("Wheel_FL", steer_fl, (0, 0, 0), m_tire, m_rim, m_disc)

    steer_fr = bpy.data.objects.new("Steer_FR", None)
    steer_fr.location = (1.05, 2.85, 0.48)
    steer_fr.parent = root
    bpy.context.collection.objects.link(steer_fr)
    build_bus_wheel("Wheel_FR", steer_fr, (0, 0, 0), m_tire, m_rim, m_disc)

    build_bus_wheel("Wheel_RL", root, (-1.05, -2.65, 0.48), m_tire, m_rim, m_disc)
    build_bus_wheel("Wheel_RR", root, (1.05, -2.65, 0.48), m_tire, m_rim, m_disc)

    empties = [
        ("Seat_Driver", (-0.72, 4.10, 0.78)),
        ("Seat_Pass_01", (-0.88, 2.75, 0.72)),
        ("Seat_Pass_02", (0.88, 2.65, 0.72)),
        ("Seat_Pass_03", (-0.88, 1.85, 0.72)),
        ("Seat_Pass_04", (0.88, 1.75, 0.72)),
        ("Seat_Pass_05", (-0.88, 0.05, 0.72)),
        ("Seat_Pass_06", (0.88, -1.35, 0.72)),
        ("Seat_Pass_07", (-0.88, -2.85, 0.72)),
        ("Seat_Pass_08", (0.88, -3.15, 0.72)),
        ("Door_Trigger_Front", (1.65, 4.05, 0.90)),
        ("Door_Trigger_Mid", (1.65, -0.05, 0.90)),
    ]
    for ename, eloc in empties:
        eobj = bpy.data.objects.new(ename, None)
        eobj.location = eloc
        eobj.parent = root
        bpy.context.collection.objects.link(eobj)

    out_glb = os.path.join(GLB_DIR, "veh_bus_dayun_b_grade.glb")
    select_hierarchy(root)
    bpy.ops.export_scene.gltf(filepath=out_glb, use_selection=True, export_format="GLB", export_image_format="AUTO")
    print("EXPORTED:", out_glb)
    return out_glb


def render_bus_qa(glb_path):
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

        bpy.ops.mesh.primitive_plane_add(size=36, location=(0, 0, -0.002))
        fl = bpy.context.active_object
        fl.data.materials.append(make_mat("Floor", (0.18, 0.19, 0.21), roughness=0.72))

        for name, loc, rot, eng, sz in [
            ("Key", (8.0, 9.0, 8.5), (50, 0, 140), 1200, 6.0),
            ("Fill", (-8.0, -7.0, 6.0), (60, 0, -45), 650, 7.0),
            ("Rim", (0.0, -10.0, 7.5), (55, 0, 0), 800, 6.0),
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

    # 1. Closed front-right 45
    setup_scene()
    shoot((7.6, 8.8, 3.0), (0.0, 0.2, 1.35), 40, "bus_closed_front.png")

    # 2. Closed rear-left 45
    setup_scene()
    shoot((-7.6, -8.8, 3.1), (0.0, -0.2, 1.35), 40, "bus_closed_back.png")

    # 3. Doors open + front wheels steered (set XYZ rotation_mode first!)
    setup_scene()
    for o in bpy.data.objects:
        o.rotation_mode = "XYZ"
        if o.name in ("Door_Front_L", "Door_Mid_L"):
            o.rotation_euler.z = math.radians(-82)
        elif o.name in ("Door_Front_R", "Door_Mid_R"):
            o.rotation_euler.z = math.radians(82)
        elif o.name in ("Steer_FL", "Steer_FR"):
            o.rotation_euler.z = math.radians(22)
    shoot((6.8, 7.2, 2.5), (0.4, 1.4, 1.25), 38, "bus_doors_open.png")

    # 4. Interior close-up looking into front door & cabin
    setup_scene()
    for o in bpy.data.objects:
        o.rotation_mode = "XYZ"
        if o.name in ("Door_Front_L", "Door_Mid_L"):
            o.rotation_euler.z = math.radians(-85)
        elif o.name in ("Door_Front_R", "Door_Mid_R"):
            o.rotation_euler.z = math.radians(85)
    shoot((3.6, 4.3, 1.65), (-0.4, 2.6, 1.15), 26, "bus_interior.png")


if __name__ == "__main__":
    glb = build_bus()
    render_bus_qa(glb)
    print("DONE BUS B-GRADE")
