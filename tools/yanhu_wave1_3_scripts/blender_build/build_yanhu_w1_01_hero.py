#!/usr/bin/env python3
"""
AAA Modular Hero Master Builder v2 (Lookdev Polished) for yanhu-world:
  W1_01_oldtown_mixed_hero.glb — 运城老城沿街底商混合 (6F, 4 x 3.6m bays = 14.4m x 10.2m)

Fixes applied after Cycles visual QA pass 1:
  - Seamless continuous ceramic strip-tile walls (zero flush-joint bevel dotted lines)
  - Clean sub-band Trim Sheet UV mapping (zero zebra banding on vertical aluminum mullions)
  - Crystal-clear reflective architectural glass revealing glowing recessed shop & home interiors
  - Brighter dry-hung Shanxi granite plinth with crisp panel seams & base weathering
  - Polished dark metal roughness (0.48) for non-plastic lookdev pass
"""
import os
import math
import random
import bpy
import bmesh
from mathutils import Vector, Matrix

PBR_DIR = "/working_dir/c_3404746444e6f863/artifacts/file_generation/ttl=63d/intermediate/yanhu_pbr_2k"
OUT_GLB = "/working_dir/c_3404746444e6f863/artifacts/file_generation/ttl=63d/output/wave1_glbs/W1_01_oldtown_mixed_hero.glb"
os.makedirs(os.path.dirname(OUT_GLB), exist_ok=True)


def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def load_img(name, colorspace="sRGB"):
    path = os.path.join(PBR_DIR, name)
    img = bpy.data.images.load(path, check_existing=True)
    img.colorspace_settings.name = colorspace
    try:
        img.pack()
    except Exception:
        pass
    return img


def make_pbr_mat(name, prefix, use_vcol=True, tint=(1.0, 1.0, 1.0), normal_str=1.0,
                 rough_scale=1.0, bright_boost=1.0):
    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    nt = mat.node_tree
    nt.nodes.clear()

    out = nt.nodes.new("ShaderNodeOutputMaterial")
    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    nt.links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])

    tex_c = nt.nodes.new("ShaderNodeTexImage")
    tex_c.image = load_img(f"{prefix}_color.png", "sRGB")
    col_out = tex_c.outputs["Color"]

    if bright_boost != 1.0:
        bc = nt.nodes.new("ShaderNodeBrightContrast")
        bc.inputs["Bright"].default_value = bright_boost - 1.0
        nt.links.new(col_out, bc.inputs["Color"])
        col_out = bc.outputs["Color"]

    if tint != (1.0, 1.0, 1.0):
        mix_t = nt.nodes.new("ShaderNodeMixRGB")
        mix_t.blend_type = "MULTIPLY"
        mix_t.inputs["Fac"].default_value = 1.0
        mix_t.inputs["Color2"].default_value = (*tint, 1.0)
        nt.links.new(col_out, mix_t.inputs["Color1"])
        col_out = mix_t.outputs["Color"]

    if use_vcol:
        vcol = nt.nodes.new("ShaderNodeVertexColor")
        vcol.layer_name = "Col"
        mix_v = nt.nodes.new("ShaderNodeMixRGB")
        mix_v.blend_type = "MULTIPLY"
        mix_v.inputs["Fac"].default_value = 1.0
        nt.links.new(col_out, mix_v.inputs["Color1"])
        nt.links.new(vcol.outputs["Color"], mix_v.inputs["Color2"])
        col_out = mix_v.outputs["Color"]

    nt.links.new(col_out, bsdf.inputs["Base Color"])

    tex_orm = nt.nodes.new("ShaderNodeTexImage")
    tex_orm.image = load_img(f"{prefix}_orm.png", "Non-Color")
    sep = nt.nodes.new("ShaderNodeSeparateColor")
    nt.links.new(tex_orm.outputs["Color"], sep.inputs["Color"])

    if rough_scale != 1.0:
        rmul = nt.nodes.new("ShaderNodeMath")
        rmul.operation = "MULTIPLY"
        rmul.use_clamp = True
        rmul.inputs[1].default_value = rough_scale
        nt.links.new(sep.outputs["Green"], rmul.inputs[0])
        nt.links.new(rmul.outputs["Value"], bsdf.inputs["Roughness"])
    else:
        nt.links.new(sep.outputs["Green"], bsdf.inputs["Roughness"])

    nt.links.new(sep.outputs["Blue"], bsdf.inputs["Metallic"])

    tex_n = nt.nodes.new("ShaderNodeTexImage")
    tex_n.image = load_img(f"{prefix}_normal.png", "Non-Color")
    nmap = nt.nodes.new("ShaderNodeNormalMap")
    nmap.inputs["Strength"].default_value = normal_str
    nt.links.new(tex_n.outputs["Color"], nmap.inputs["Color"])
    nt.links.new(nmap.outputs["Normal"], bsdf.inputs["Normal"])

    return mat


def make_interior_mat():
    mat = bpy.data.materials.new(name="MAT_Interior_Atlas")
    mat.use_nodes = True
    nt = mat.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    bsdf.inputs["Roughness"].default_value = 0.85
    bsdf.inputs["Specular"].default_value = 0.15

    tex_c = nt.nodes.new("ShaderNodeTexImage")
    tex_c.image = load_img("yanhu_interior_atlas_2k.png", "sRGB")
    tex_e = nt.nodes.new("ShaderNodeTexImage")
    tex_e.image = load_img("yanhu_interior_emissive_2k.png", "sRGB")

    nt.links.new(tex_c.outputs["Color"], bsdf.inputs["Base Color"])
    nt.links.new(tex_e.outputs["Color"], bsdf.inputs["Emission"])
    bsdf.inputs["Emission Strength"].default_value = 2.6
    nt.links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])
    return mat


def make_glass_mat():
    """Crystal-clear reflective architectural glass revealing recessed interiors behind it."""
    mat = bpy.data.materials.new(name="MAT_Glass_Interior")
    mat.use_nodes = True
    mat.blend_method = "BLEND"
    nt = mat.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    bsdf.inputs["Base Color"].default_value = (0.72, 0.82, 0.88, 1.0)
    bsdf.inputs["Roughness"].default_value = 0.03
    bsdf.inputs["Metallic"].default_value = 0.0
    bsdf.inputs["IOR"].default_value = 1.52
    bsdf.inputs["Specular"].default_value = 1.0
    bsdf.inputs["Alpha"].default_value = 0.14
    nt.links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])
    return mat


def make_simple_mat(name, color, rough=0.58, metal=0.45):
    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes.get("Principled BSDF")
    bsdf.inputs["Base Color"].default_value = (*color, 1.0)
    bsdf.inputs["Roughness"].default_value = rough
    bsdf.inputs["Metallic"].default_value = metal
    return mat


# Explicit clean V-ranges in yanhu_trim_sheet_2k (Blender V=1 is top of PNG)
TRIM_V_RANGES = {
    "coping":       (0.885, 0.990),  # Band 0: Concrete parapet coping
    "alu_silver":   (0.828, 0.865),  # Band 1 top: Silver anodized aluminum
    "alu_dark":     (0.762, 0.802),  # Band 1 bot: Dark charcoal broken-bridge aluminum
    "stainless":    (0.698, 0.742),  # Band 2 top: Brushed stainless steel
    "iron_dark":    (0.632, 0.678),  # Band 2 bot: Dark painted iron
    "shutter":      (0.506, 0.618),  # Band 3: Corrugated galvanized roller shutter
    "acp_dark":     (0.444, 0.492),  # Band 4 top: Matte slate-charcoal ACP fascia
    "acp_bronze":   (0.382, 0.432),  # Band 4 bot: Warm bronze-grey ACP
    "pvc":          (0.262, 0.365),  # Band 5: Matte off-white PVC & AC casing
    "concrete":     (0.135, 0.242),  # Band 6: Cast concrete sill, belt course, steps
    "timber":       (0.068, 0.118),  # Band 7 top: Aged walnut timber
    "bluestone":    (0.008, 0.056),  # Band 7 bot: Dressed Shanxi bluestone
}


class MeshBuilder:
    def __init__(self, name, mat):
        self.name = name
        self.mat = mat
        self.bm = bmesh.new()
        self.uv_layer = self.bm.loops.layers.uv.new("UVMap")
        self.col_layer = self.bm.loops.layers.color.new("Col")

    def add_box(self, x0, x1, y0, y1, z0, z1, bevel=0.0, uv_mode="world", uv_scale=4.0,
                trim_key=None, trim_u_scale=2.4, vcol_fn=None):
        if x1 <= x0 + 1e-5 or y1 <= y0 + 1e-5 or z1 <= z0 + 1e-5:
            return
        cx, cy, cz = 0.5 * (x0 + x1), 0.5 * (y0 + y1), 0.5 * (z0 + z1)
        sx, sy, sz = (x1 - x0), (y1 - y0), (z1 - z0)
        ret = bmesh.ops.create_cube(self.bm, size=1.0)
        verts = ret["verts"]
        for v in verts:
            v.co.x = cx + v.co.x * sx
            v.co.y = cy + v.co.y * sy
            v.co.z = cz + v.co.z * sz
        faces = list({f for v in verts for f in v.link_faces})
        if bevel > 0.0:
            edges = list({e for f in faces for e in f.edges})
            max_b = min(sx, sy, sz) * 0.25
            b_amt = min(bevel, max_b)
            if b_amt > 1e-4:
                bres = bmesh.ops.bevel(
                    self.bm, geom=edges, offset=b_amt, segments=2,
                    affect="EDGES", clamp_overlap=True
                )
                faces = list(set(faces) | set(bres["faces"]))
        self._apply_uv_and_vcol(faces, uv_mode, uv_scale, trim_key, trim_u_scale, z0, z1, vcol_fn)

    def add_cylinder(self, p0, p1, radius, segments=12, trim_key="pvc", vcol_fn=None):
        p0 = Vector(p0)
        p1 = Vector(p1)
        axis = p1 - p0
        length = axis.length
        if length < 1e-5:
            return
        mid = 0.5 * (p0 + p1)
        z_dir = axis.normalized()
        rot = Vector((0, 0, 1)).rotation_difference(z_dir).to_matrix().to_4x4()
        mat = Matrix.Translation(mid) @ rot
        ret = bmesh.ops.create_cone(
            self.bm, cap_ends=True, cap_tris=False, segments=segments,
            radius1=radius, radius2=radius, depth=length, matrix=mat
        )
        verts = ret["verts"]
        faces = list({f for v in verts for f in v.link_faces})
        z0 = min(p0.z, p1.z)
        z1 = max(p0.z, p1.z) + 1e-4
        self._apply_uv_and_vcol(faces, "trim", 1.0, trim_key, 1.5, z0, z1, vcol_fn)

    def add_quad(self, p0, p1, p2, p3, uvs, vcol=(1.0, 1.0, 1.0, 1.0)):
        vs = [self.bm.verts.new(Vector(p)) for p in (p0, p1, p2, p3)]
        f = self.bm.faces.new(vs)
        for loop, uv in zip(f.loops, uvs):
            loop[self.uv_layer].uv = uv
            loop[self.col_layer] = vcol

    def _apply_uv_and_vcol(self, faces, uv_mode, uv_scale, trim_key, trim_u_scale, z0, z1, vcol_fn):
        dz = max(z1 - z0, 1e-4)
        for f in faces:
            if not f.is_valid:
                continue
            f.normal_update()
            n = f.normal
            ax, ay, az = abs(n.x), abs(n.y), abs(n.z)
            for loop in f.loops:
                co = loop.vert.co
                if uv_mode == "trim" and trim_key in TRIM_V_RANGES:
                    v_lo, v_hi = TRIM_V_RANGES[trim_key]
                    if az >= ax and az >= ay:
                        u = (co.x + co.y) / trim_u_scale
                        v = 0.5 * (v_lo + v_hi)
                    else:
                        u = (co.x if ay >= ax else co.y) / trim_u_scale
                        # Normalized local Z inside box [0..1] -> stays strictly inside sub-band!
                        t = max(0.0, min(1.0, (co.z - z0) / dz))
                        v = v_lo + t * (v_hi - v_lo)
                    loop[self.uv_layer].uv = (u, v)
                else:
                    if az >= ax and az >= ay:
                        u, v = co.x / uv_scale, co.y / uv_scale
                    elif ay >= ax:
                        u, v = co.x / uv_scale, co.z / uv_scale
                    else:
                        u, v = co.y / uv_scale, co.z / uv_scale
                    loop[self.uv_layer].uv = (u, v)

                if vcol_fn is not None:
                    c = vcol_fn(co, n)
                    loop[self.col_layer] = (c[0], c[1], c[2], 1.0)
                else:
                    loop[self.col_layer] = (1.0, 1.0, 1.0, 1.0)

    def finalize(self, parent=None):
        mesh = bpy.data.meshes.new(self.name)
        self.bm.normal_update()
        self.bm.to_mesh(mesh)
        self.bm.free()
        mesh.materials.append(self.mat)
        obj = bpy.data.objects.new(self.name, mesh)
        bpy.context.collection.objects.link(obj)
        if parent:
            obj.parent = parent
        return obj


def wall_weathering(co, normal):
    z = co.z
    if z < 1.3:
        t = max(0.0, min(1.0, z / 1.3))
        damp = 0.78 + 0.22 * (t ** 0.7)
        return (damp, damp * 0.99, damp * 0.97)
    f = 1.0
    if 3.7 < z < 4.25:
        f *= 0.90 + 0.10 * abs(z - 4.05) / 0.45
    if 18.6 < z < 19.3:
        f *= 0.88 + 0.12 * abs(19.2 - z) / 0.6
    streak = 0.95 + 0.05 * math.sin(co.x * 2.1 + 0.7) * math.cos(co.z * 0.45)
    if normal.z < -0.5:
        f *= 0.76
    v = max(0.68, min(1.0, f * streak))
    return (v, v * 0.996, v * 0.988)


def build_wall_with_opening(mb, x0, x1, y_out, y_in, z0, z1, wx0, wx1, wz0, wz1,
                            uv_scale=4.0, vcol_fn=wall_weathering):
    """Seamless 3D wall slab with deeply recessed opening (zero flush-seam bevel artifacts!)."""
    mb.add_box(x0, wx0, y_out, y_in, z0, z1, bevel=0.0, uv_scale=uv_scale, vcol_fn=vcol_fn)
    mb.add_box(wx1, x1, y_out, y_in, z0, z1, bevel=0.0, uv_scale=uv_scale, vcol_fn=vcol_fn)
    mb.add_box(wx0, wx1, y_out, y_in, z0, wz0, bevel=0.0, uv_scale=uv_scale, vcol_fn=vcol_fn)
    mb.add_box(wx0, wx1, y_out, y_in, wz1, z1, bevel=0.0, uv_scale=uv_scale, vcol_fn=vcol_fn)


def add_recessed_window_unit(trim_mb, int_mb, glass_mb, x0, x1, y_wall, z0, z1,
                             room_cell, depth=0.22, dark_frame=True, add_cage=False, facing=-1):
    fk = "alu_dark" if dark_frame else "alu_silver"

    sill_y0 = y_wall + facing * 0.14 if facing < 0 else y_wall - 0.04
    sill_y1 = y_wall + 0.04 if facing < 0 else y_wall + facing * 0.14
    if sill_y0 > sill_y1:
        sill_y0, sill_y1 = sill_y1, sill_y0
    # Beveled projecting concrete window sill
    trim_mb.add_box(x0 - 0.08, x1 + 0.08, sill_y0, sill_y1, z0 - 0.07, z0 + 0.015,
                    bevel=0.014, uv_mode="trim", trim_key="concrete", trim_u_scale=2.2)

    # Recessed aluminum window frame
    y_fr = y_wall - facing * depth
    fy0, fy1 = min(y_fr - 0.04, y_fr + 0.04), max(y_fr - 0.04, y_fr + 0.04)
    fw = 0.055
    trim_mb.add_box(x0, x1, fy0, fy1, z1 - fw, z1, bevel=0.005, uv_mode="trim", trim_key=fk)
    trim_mb.add_box(x0, x1, fy0, fy1, z0, z0 + fw, bevel=0.005, uv_mode="trim", trim_key=fk)
    trim_mb.add_box(x0, x0 + fw, fy0, fy1, z0 + fw, z1 - fw, bevel=0.005, uv_mode="trim", trim_key=fk)
    trim_mb.add_box(x1 - fw, x1, fy0, fy1, z0 + fw, z1 - fw, bevel=0.005, uv_mode="trim", trim_key=fk)

    # Top transom hopper bar + 2 vertical mullions
    zt = z0 + (z1 - z0) * 0.72
    trim_mb.add_box(x0 + fw, x1 - fw, fy0 + 0.01, fy1 - 0.01, zt - 0.022, zt + 0.022,
                    bevel=0.003, uv_mode="trim", trim_key=fk)
    w = x1 - x0
    for frac in (0.33, 0.67):
        mx = x0 + w * frac
        trim_mb.add_box(mx - 0.02, mx + 0.02, fy0 + 0.012, fy1 - 0.012, z0 + fw, z1 - fw,
                        bevel=0.003, uv_mode="trim", trim_key=fk)

    # Clear reflective glass pane
    y_gl = y_fr - facing * 0.01
    if facing < 0:
        glass_mb.add_quad((x0 + fw, y_gl, z0 + fw), (x1 - fw, y_gl, z0 + fw),
                          (x1 - fw, y_gl, z1 - fw), (x0 + fw, y_gl, z1 - fw),
                          [(0, 0), (1, 0), (1, 1), (0, 1)])
    else:
        glass_mb.add_quad((x1 - fw, y_gl, z0 + fw), (x0 + fw, y_gl, z0 + fw),
                          (x0 + fw, y_gl, z1 - fw), (x1 - fw, y_gl, z1 - fw),
                          [(0, 0), (1, 0), (1, 1), (0, 1)])

    # Recessed 3D perspective interior room backdrop (0.26m behind glass)
    y_int = y_fr - facing * 0.26
    r_i, c_i = divmod(room_cell % 16, 4)
    u0, u1 = c_i * 0.25 + 0.004, (c_i + 1) * 0.25 - 0.004
    v1 = 1.0 - r_i * 0.25 - 0.004
    v0 = 1.0 - (r_i + 1) * 0.25 + 0.004
    if facing < 0:
        int_mb.add_quad((x0 + 0.02, y_int, z0 + 0.02), (x1 - 0.02, y_int, z0 + 0.02),
                        (x1 - 0.02, y_int, z1 - 0.02), (x0 + 0.02, y_int, z1 - 0.02),
                        [(u0, v0), (u1, v0), (u1, v1), (u0, v1)])
    else:
        int_mb.add_quad((x1 - 0.02, y_int, z0 + 0.02), (x0 + 0.02, y_int, z0 + 0.02),
                        (x0 + 0.02, y_int, z1 - 0.02), (x1 - 0.02, y_int, z1 - 0.02),
                        [(u0, v0), (u1, v0), (u1, v1), (u0, v1)])

    # Stainless-steel anti-theft cage (防盗笼)
    if add_cage and facing < 0:
        cy_out = y_wall - 0.34
        cx0, cx1 = x0 - 0.04, x1 + 0.04
        cz0, cz1 = z0 - 0.02, z1 + 0.08
        r_bar = 0.0095
        trim_mb.add_box(cx0 - 0.03, cx1 + 0.03, cy_out - 0.04, y_wall + 0.01, cz1 - 0.02, cz1 + 0.025,
                        bevel=0.005, uv_mode="trim", trim_key="stainless")
        for rz in (cz0, 0.5 * (cz0 + cz1), cz1 - 0.04):
            trim_mb.add_cylinder((cx0, cy_out, rz), (cx1, cy_out, rz), r_bar, 6, trim_key="stainless")
            trim_mb.add_cylinder((cx0, y_wall, rz), (cx0, cy_out, rz), r_bar, 6, trim_key="stainless")
            trim_mb.add_cylinder((cx1, y_wall, rz), (cx1, cy_out, rz), r_bar, 6, trim_key="stainless")
        n_bars = max(6, int((cx1 - cx0) / 0.14))
        for i in range(n_bars + 1):
            bx = cx0 + (cx1 - cx0) * (i / n_bars)
            trim_mb.add_cylinder((bx, cy_out, cz0), (bx, cy_out, cz1 - 0.03), r_bar * 0.85, 6, trim_key="stainless")
        for side_x in (cx0, cx1):
            for fy in (cy_out + 0.11, cy_out + 0.22):
                trim_mb.add_cylinder((side_x, fy, cz0), (side_x, fy, cz1 - 0.03), r_bar * 0.8, 6, trim_key="stainless")


def add_ac_unit(trim_mb, dark_mb, x_center, y_wall, z_bot):
    w, d, h = 0.82, 0.32, 0.56
    x0, x1 = x_center - w * 0.5, x_center + w * 0.5
    y1 = y_wall - 0.05
    y0 = y1 - d
    z0, z1 = z_bot, z_bot + h

    trim_mb.add_box(x0, x1, y0, y1, z0, z1, bevel=0.015, uv_mode="trim", trim_key="pvc")
    fan_x = x0 + w * 0.36
    fan_z = z0 + h * 0.50
    dark_mb.add_cylinder((fan_x, y0 + 0.02, fan_z), (fan_x, y0 - 0.012, fan_z), 0.21, 16, trim_key="iron_dark")
    for lz in (-0.15, -0.09, -0.03, 0.03, 0.09, 0.15):
        trim_mb.add_box(fan_x - 0.21, fan_x + 0.21, y0 - 0.018, y0 - 0.006,
                        fan_z + lz - 0.008, fan_z + lz + 0.008, uv_mode="trim", trim_key="pvc")
    for bx in (x0 + 0.14, x1 - 0.14):
        dark_mb.add_box(bx - 0.02, bx + 0.02, y0 + 0.02, y_wall + 0.02, z0 - 0.04, z0, uv_mode="trim", trim_key="iron_dark")
        dark_mb.add_box(bx - 0.02, bx + 0.02, y_wall - 0.04, y_wall + 0.02, z0 - 0.34, z0, uv_mode="trim", trim_key="iron_dark")
        dark_mb.add_cylinder((bx, y0 + 0.06, z0 - 0.02), (bx, y_wall - 0.02, z0 - 0.30), 0.014, 6, trim_key="iron_dark")
    px = x1 + 0.06
    trim_mb.add_cylinder((x1 - 0.02, y0 + 0.14, z0 + 0.14), (px, y0 + 0.14, z0 + 0.14), 0.026, 8, trim_key="pvc")
    trim_mb.add_cylinder((px, y0 + 0.14, z0 + 0.14), (px, y_wall + 0.02, z0 + 0.26), 0.026, 8, trim_key="pvc")


def add_solar_water_heater(trim_mb, dark_mb, x_center, y_center, z_roof):
    tank_len = 1.95
    tank_r = 0.23
    tank_z = z_roof + 1.48
    tank_y = y_center + 0.52

    trim_mb.add_cylinder((x_center - tank_len * 0.5, tank_y, tank_z),
                         (x_center + tank_len * 0.5, tank_y, tank_z),
                         tank_r, 16, trim_key="stainless")
    for sx in (x_center - 0.72, x_center + 0.72):
        trim_mb.add_cylinder((sx, tank_y, z_roof), (sx, tank_y, tank_z - tank_r * 0.7), 0.022, 6, trim_key="stainless")
        trim_mb.add_cylinder((sx, y_center - 0.82, z_roof), (sx, tank_y, tank_z - tank_r * 0.7), 0.022, 6, trim_key="stainless")
        trim_mb.add_cylinder((sx, y_center - 0.85, z_roof + 0.02), (sx, tank_y + 0.08, z_roof + 0.02), 0.022, 6, trim_key="stainless")
    trim_mb.add_box(x_center - 0.88, x_center + 0.88, y_center - 0.82, y_center - 0.72,
                    z_roof + 0.06, z_roof + 0.13, bevel=0.008, uv_mode="trim", trim_key="stainless")
    n_tubes = 18
    for i in range(n_tubes):
        tx = x_center - 0.82 + 1.64 * (i / (n_tubes - 1))
        dark_mb.add_cylinder((tx, y_center - 0.76, z_roof + 0.10),
                             (tx, tank_y - 0.05, tank_z - 0.08),
                             0.028, 8, trim_key="alu_dark")


def build_hero_w1_01():
    clear_scene()
    root = bpy.data.objects.new("W1_01_oldtown_mixed_hero", None)
    bpy.context.collection.objects.link(root)

    # Materials
    mat_tile = make_pbr_mat("MAT_Yuncheng_CeramicTile", "yanhu_wall_tile_2k", use_vcol=True, normal_str=1.25)
    mat_granite = make_pbr_mat("MAT_Yuncheng_GranitePlinth", "yanhu_wall_granite_2k", use_vcol=True,
                               normal_str=1.2, bright_boost=1.14)
    mat_plaster = make_pbr_mat("MAT_Yuncheng_Plaster", "yanhu_wall_plaster_2k", use_vcol=True, normal_str=1.0)
    mat_trim = make_pbr_mat("MAT_Yuncheng_TrimSheet", "yanhu_trim_sheet_2k", use_vcol=False, normal_str=1.15)
    mat_dark_metal = make_simple_mat("MAT_Dark_Solar_And_Iron", (0.09, 0.12, 0.18), rough=0.56, metal=0.55)
    mat_roof_tar = make_simple_mat("MAT_Roof_Waterproof", (0.22, 0.23, 0.24), rough=0.88, metal=0.0)
    mat_int = make_interior_mat()
    mat_glass = make_glass_mat()

    tile_mb = MeshBuilder("Mesh_Wall_CeramicTile", mat_tile)
    gran_mb = MeshBuilder("Mesh_Ground_GranitePlinth", mat_granite)
    plas_mb = MeshBuilder("Mesh_Concrete_Plaster", mat_plaster)
    trim_mb = MeshBuilder("Mesh_Architectural_Trim", mat_trim)
    dark_mb = MeshBuilder("Mesh_DarkMetal_Solar", mat_dark_metal)
    roof_mb = MeshBuilder("Mesh_Roof_Deck", mat_roof_tar)
    int_mb = MeshBuilder("Mesh_Interior_Rooms", mat_int)
    glass_mb = MeshBuilder("Mesh_Glass_Panes", mat_glass)

    W = 14.4
    D = 10.2
    X0, X1 = -W * 0.5, W * 0.5
    YF, YB = -D * 0.5, D * 0.5
    BAY = 3.6
    Z_GF = 4.2
    FLOOR_H = 3.0
    N_UPPER = 5
    Z_ROOF = Z_GF + N_UPPER * FLOOR_H  # 19.2m

    # 1. GROUND FLOOR (z = 0.0 .. 4.2m)
    trim_mb.add_box(X0 - 0.15, X1 + 0.15, YF - 0.55, YF + 0.20, 0.0, 0.14,
                    bevel=0.015, uv_mode="trim", trim_key="concrete", trim_u_scale=3.0)
    trim_mb.add_box(X0 - 0.08, X1 + 0.08, YF - 0.30, YF + 0.20, 0.14, 0.28,
                    bevel=0.015, uv_mode="trim", trim_key="concrete", trim_u_scale=3.0)

    plas_mb.add_box(X0 + 0.36, X1 - 0.36, YF + 0.85, YB - 0.28, 0.0, Z_GF,
                    uv_scale=4.0, vcol_fn=wall_weathering)

    gran_mb.add_box(X0, X0 + 0.42, YF, YB, 0.0, Z_GF, bevel=0.02, uv_scale=3.6, vcol_fn=wall_weathering)
    gran_mb.add_box(X1 - 0.42, X1, YF, YB, 0.0, Z_GF, bevel=0.02, uv_scale=3.6, vcol_fn=wall_weathering)
    gran_mb.add_box(X0 + 0.42, X1 - 0.42, YB - 0.32, YB, 0.0, Z_GF, bevel=0.018, uv_scale=3.6, vcol_fn=wall_weathering)

    pil_w = 0.46
    for i in range(5):
        px = X0 + i * BAY
        px0 = max(X0, px - pil_w * 0.5)
        px1 = min(X1, px + pil_w * 0.5)
        gran_mb.add_box(px0, px1, YF - 0.08, YF + 0.48, 0.0, Z_GF,
                        bevel=0.022, uv_scale=3.6, vcol_fn=wall_weathering)

    # Continuous modular Shopfront Signboard Fascia Backing
    trim_mb.add_box(X0 - 0.04, X1 + 0.04, YF - 0.22, YF + 0.05, 2.96, 3.98,
                    bevel=0.018, uv_mode="trim", trim_key="acp_dark", trim_u_scale=4.8)
    trim_mb.add_box(X0 - 0.06, X1 + 0.06, YF - 0.25, YF - 0.16, 3.95, 4.02,
                    bevel=0.008, uv_mode="trim", trim_key="alu_silver", trim_u_scale=3.6)
    trim_mb.add_box(X0 - 0.06, X1 + 0.06, YF - 0.25, YF - 0.16, 2.92, 2.98,
                    bevel=0.008, uv_mode="trim", trim_key="alu_silver", trim_u_scale=3.6)

    shop_cells = [8, 9, 10, 11]
    for b in range(4):
        bx0 = X0 + b * BAY + pil_w * 0.5
        bx1 = X0 + (b + 1) * BAY - pil_w * 0.5
        if b == 0:
            bx0 = X0 + pil_w * 0.5
        if b == 3:
            bx1 = X1 - pil_w * 0.5

        if b < 3:
            trim_mb.add_box(bx0, bx1, YF + 0.04, YF + 0.36, 2.62, 2.94,
                            bevel=0.01, uv_mode="trim", trim_key="shutter", trim_u_scale=2.4)
            if b == 2:
                trim_mb.add_box(bx0 + 0.02, bx1 - 0.02, YF + 0.16, YF + 0.22, 1.65, 2.64,
                                uv_mode="trim", trim_key="shutter", trim_u_scale=2.4)
            y_sh = YF + 0.34
            trim_mb.add_box(bx0, bx1, y_sh - 0.04, y_sh + 0.04, 0.28, 0.38, uv_mode="trim", trim_key="alu_dark")
            trim_mb.add_box(bx0, bx1, y_sh - 0.04, y_sh + 0.04, 2.54, 2.64, uv_mode="trim", trim_key="alu_dark")
            trim_mb.add_box(bx0, bx0 + 0.07, y_sh - 0.04, y_sh + 0.04, 0.28, 2.64, uv_mode="trim", trim_key="alu_dark")
            trim_mb.add_box(bx1 - 0.07, bx1, y_sh - 0.04, y_sh + 0.04, 0.28, 2.64, uv_mode="trim", trim_key="alu_dark")
            dm = 0.5 * (bx0 + bx1)
            for dx in (dm - 0.72, dm, dm + 0.72):
                trim_mb.add_box(dx - 0.03, dx + 0.03, y_sh - 0.035, y_sh + 0.035, 0.28, 2.60, uv_mode="trim", trim_key="alu_dark")
            for hx in (dm - 0.08, dm + 0.08):
                trim_mb.add_cylinder((hx, y_sh - 0.06, 0.95), (hx, y_sh - 0.06, 1.48), 0.015, 8, trim_key="stainless")

            glass_mb.add_quad((bx0 + 0.06, y_sh, 0.38), (bx1 - 0.06, y_sh, 0.38),
                              (bx1 - 0.06, y_sh, 2.55), (bx0 + 0.06, y_sh, 2.55),
                              [(0, 0), (1, 0), (1, 1), (0, 1)])
            r_i, c_i = divmod(shop_cells[b], 4)
            u0, u1 = c_i * 0.25 + 0.005, (c_i + 1) * 0.25 - 0.005
            v1 = 1.0 - r_i * 0.25 - 0.005
            v0 = 1.0 - (r_i + 1) * 0.25 + 0.005
            y_int = y_sh + 0.34
            int_mb.add_quad((bx0 + 0.04, y_int, 0.32), (bx1 - 0.04, y_int, 0.32),
                            (bx1 - 0.04, y_int, 2.60), (bx0 + 0.04, y_int, 2.60),
                            [(u0, v0), (u1, v0), (u1, v1), (u0, v1)])
        else:
            mid_x = 0.5 * (bx0 + bx1) + 0.15
            y_sh = YF + 0.34
            trim_mb.add_box(bx0, mid_x - 0.08, YF + 0.04, YF + 0.36, 2.62, 2.94,
                            bevel=0.01, uv_mode="trim", trim_key="shutter", trim_u_scale=2.0)
            trim_mb.add_box(bx0, mid_x - 0.08, y_sh - 0.04, y_sh + 0.04, 0.28, 0.38, uv_mode="trim", trim_key="alu_dark")
            trim_mb.add_box(bx0, mid_x - 0.08, y_sh - 0.04, y_sh + 0.04, 2.54, 2.64, uv_mode="trim", trim_key="alu_dark")
            glass_mb.add_quad((bx0 + 0.05, y_sh, 0.38), (mid_x - 0.12, y_sh, 0.38),
                              (mid_x - 0.12, y_sh, 2.55), (bx0 + 0.05, y_sh, 2.55),
                              [(0, 0), (1, 0), (1, 1), (0, 1)])
            r_i, c_i = divmod(shop_cells[3], 4)
            u0, u1 = c_i * 0.25 + 0.005, (c_i + 1) * 0.25 - 0.005
            v1, v0 = 1.0 - r_i * 0.25 - 0.005, 1.0 - (r_i + 1) * 0.25 + 0.005
            int_mb.add_quad((bx0 + 0.04, y_sh + 0.32, 0.32), (mid_x - 0.10, y_sh + 0.32, 0.32),
                            (mid_x - 0.10, y_sh + 0.32, 2.60), (bx0 + 0.04, y_sh + 0.32, 2.60),
                            [(u0, v0), (u1, v0), (u1, v1), (u0, v1)])
            gran_mb.add_box(mid_x - 0.08, mid_x + 0.12, YF - 0.02, YF + 0.48, 0.28, 2.96,
                            bevel=0.015, uv_scale=3.6, vcol_fn=wall_weathering)
            ux0, ux1 = mid_x + 0.12, bx1
            y_dr = YF + 0.42
            dark_mb.add_box(ux0 + 0.06, ux1 - 0.06, y_dr - 0.03, y_dr + 0.04, 0.28, 2.38,
                            bevel=0.01, uv_mode="trim", trim_key="acp_dark")
            glass_mb.add_quad((ux0 + 0.12, y_dr - 0.02, 2.42), (ux1 - 0.12, y_dr - 0.02, 2.42),
                              (ux1 - 0.12, y_dr - 0.02, 2.78), (ux0 + 0.12, y_dr - 0.02, 2.78),
                              [(0, 0), (1, 0), (1, 1), (0, 1)])
            trim_mb.add_box(mid_x + 0.15, mid_x + 0.28, y_dr - 0.06, y_dr, 1.32, 1.56,
                            bevel=0.005, uv_mode="trim", trim_key="stainless")
            trim_mb.add_box(ux0 - 0.08, ux1 + 0.08, YF - 0.58, YF + 0.05, 2.76, 2.94,
                            bevel=0.015, uv_mode="trim", trim_key="concrete")

    # Bold Beveled Concrete Cornice Ledge at +4.2m
    trim_mb.add_box(X0 - 0.18, X1 + 0.18, YF - 0.36, YB + 0.14, Z_GF - 0.12, Z_GF + 0.16,
                    bevel=0.022, uv_mode="trim", trim_key="concrete", trim_u_scale=3.6)

    # 2. UPPER FLOORS (2F..6F)
    plas_mb.add_box(X0 + 0.42, X1 - 0.42, YF + 0.56, YB - 0.56, Z_GF, Z_ROOF,
                    uv_scale=4.0, vcol_fn=wall_weathering)

    for fl in range(N_UPPER):
        zf0 = Z_GF + fl * FLOOR_H
        zf1 = zf0 + FLOOR_H
        floor_num = fl + 2

        if floor_num in (4, 6):
            trim_mb.add_box(X0 - 0.06, X1 + 0.06, YF - 0.08, YB + 0.06, zf0 - 0.06, zf0 + 0.08,
                            bevel=0.012, uv_mode="trim", trim_key="concrete", trim_u_scale=3.6)

        for b in range(4):
            bx0 = X0 + b * BAY
            bx1 = bx0 + BAY

            if b in (0, 3):
                wx0, wx1 = bx0 + 0.68, bx1 - 0.68
                wz0, wz1 = zf0 + 0.92, zf0 + 2.48
                build_wall_with_opening(
                    tile_mb, bx0, bx1, YF, YF + 0.30, zf0, zf1,
                    wx0, wx1, wz0, wz1, uv_scale=4.0
                )
                room_cell = (fl * 4 + b * 3 + 1) % 8
                add_cage = (floor_num <= 4)
                add_recessed_window_unit(
                    trim_mb, int_mb, glass_mb, wx0, wx1, YF, wz0, wz1,
                    room_cell=room_cell, depth=0.22, dark_frame=True, add_cage=add_cage, facing=-1
                )
                if (floor_num + b) % 2 == 0 or floor_num in (2, 5):
                    ac_x = (bx1 - 0.42) if b == 0 else (bx0 + 0.42)
                    add_ac_unit(trim_mb, dark_mb, ac_x, YF, zf0 + 0.42)
            else:
                dx0, dx1 = bx0 + 0.72, bx1 - 0.72
                dz0, dz1 = zf0 + 0.16, zf0 + 2.38
                build_wall_with_opening(
                    tile_mb, bx0, bx1, YF, YF + 0.30, zf0, zf1,
                    dx0, dx1, dz0, dz1, uv_scale=4.0
                )
                add_recessed_window_unit(
                    trim_mb, int_mb, glass_mb, dx0, dx1, YF, dz0, dz1,
                    room_cell=(fl * 3 + b * 2) % 8, depth=0.20, dark_frame=True, add_cage=False, facing=-1
                )

                bal_x0, bal_x1 = bx0 + 0.18, bx1 - 0.18
                bal_y0 = YF - 0.68
                trim_mb.add_box(bal_x0, bal_x1, bal_y0, YF + 0.05, zf0 - 0.06, zf0 + 0.12,
                                bevel=0.015, uv_mode="trim", trim_key="concrete", trim_u_scale=3.2)
                if fl == N_UPPER - 1:
                    trim_mb.add_box(bal_x0, bal_x1, bal_y0, YF + 0.05, zf1 - 0.12, zf1 + 0.04,
                                    bevel=0.015, uv_mode="trim", trim_key="concrete", trim_u_scale=3.2)

                pz1 = zf0 + 1.06
                tile_mb.add_box(bal_x0, bal_x1, bal_y0, bal_y0 + 0.14, zf0 + 0.12, pz1,
                                bevel=0.0, uv_scale=4.0, vcol_fn=wall_weathering)
                tile_mb.add_box(bal_x0, bal_x0 + 0.14, bal_y0 + 0.14, YF, zf0 + 0.12, pz1,
                                bevel=0.0, uv_scale=4.0, vcol_fn=wall_weathering)
                tile_mb.add_box(bal_x1 - 0.14, bal_x1, bal_y0 + 0.14, YF, zf0 + 0.12, pz1,
                                bevel=0.0, uv_scale=4.0, vcol_fn=wall_weathering)
                trim_mb.add_box(bal_x0 - 0.03, bal_x1 + 0.03, bal_y0 - 0.03, bal_y0 + 0.17,
                                pz1, pz1 + 0.06, bevel=0.01, uv_mode="trim", trim_key="concrete")

                is_enclosed = ((floor_num + b) % 3 != 0)
                if is_enclosed:
                    ey = bal_y0 + 0.06
                    ez0, ez1 = pz1 + 0.06, zf1 - 0.08
                    # Clean consistent aluminum sunroom frame (alternating silver & dark bronze by household!)
                    fk_bal = "alu_silver" if (floor_num + b) % 2 == 0 else "alu_dark"
                    trim_mb.add_box(bal_x0 + 0.04, bal_x1 - 0.04, ey - 0.03, ey + 0.03, ez1 - 0.05, ez1, uv_mode="trim", trim_key=fk_bal)
                    trim_mb.add_box(bal_x0 + 0.04, bal_x1 - 0.04, ey - 0.03, ey + 0.03, ez0, ez0 + 0.05, uv_mode="trim", trim_key=fk_bal)
                    for k in range(5):
                        mx = bal_x0 + 0.06 + (bal_x1 - bal_x0 - 0.12) * (k / 4.0)
                        trim_mb.add_box(mx - 0.022, mx + 0.022, ey - 0.03, ey + 0.03, ez0, ez1, uv_mode="trim", trim_key=fk_bal)
                    for sx in (bal_x0 + 0.06, bal_x1 - 0.06):
                        trim_mb.add_box(sx - 0.025, sx + 0.025, ey, YF, ez1 - 0.05, ez1, uv_mode="trim", trim_key=fk_bal)
                        trim_mb.add_box(sx - 0.025, sx + 0.025, ey, YF, ez0, ez0 + 0.05, uv_mode="trim", trim_key=fk_bal)
                    glass_mb.add_quad((bal_x0 + 0.06, ey, ez0 + 0.04), (bal_x1 - 0.06, ey, ez0 + 0.04),
                                      (bal_x1 - 0.06, ey, ez1 - 0.04), (bal_x0 + 0.06, ey, ez1 - 0.04),
                                      [(0, 0), (1, 0), (1, 1), (0, 1)])
                else:
                    rz = pz1 + 0.22
                    trim_mb.add_cylinder((bal_x0 + 0.08, bal_y0 + 0.07, rz), (bal_x1 - 0.08, bal_y0 + 0.07, rz),
                                         0.016, 8, trim_key="stainless")
                    for px in (bal_x0 + 0.12, 0.5 * (bal_x0 + bal_x1), bal_x1 - 0.12):
                        trim_mb.add_cylinder((px, bal_y0 + 0.07, pz1 + 0.04), (px, bal_y0 + 0.07, rz),
                                             0.014, 6, trim_key="stainless")
                    trim_mb.add_cylinder((bal_x0 + 0.35, bal_y0 + 0.32, zf1 - 0.32),
                                         (bal_x1 - 0.35, bal_y0 + 0.32, zf1 - 0.32), 0.012, 6, trim_key="stainless")

                if (floor_num == 3 and b == 1) or (floor_num == 4 and b == 2):
                    add_ac_unit(trim_mb, dark_mb, bal_x0 + 0.55 if b == 1 else bal_x1 - 0.55, bal_y0, zf0 + 0.25)

        # Back facade
        for b in range(4):
            bx0 = X0 + b * BAY
            bx1 = bx0 + BAY
            wx0, wx1 = bx0 + 0.85, bx1 - 0.85
            wz0, wz1 = zf0 + 0.95, zf0 + 2.38
            build_wall_with_opening(
                tile_mb, bx0, bx1, YB - 0.30, YB, zf0, zf1,
                wx0, wx1, wz0, wz1, uv_scale=4.0
            )
            add_recessed_window_unit(
                trim_mb, int_mb, glass_mb, wx0, wx1, YB, wz0, wz1,
                room_cell=(fl * 5 + b + 2) % 8, depth=0.20, dark_frame=True, add_cage=False, facing=+1
            )

        # Seamless side gable walls (continuous ceramic tile)
        tile_mb.add_box(X0, X0 + 0.32, YF + 0.30, YB - 0.30, zf0, zf1,
                        bevel=0.0, uv_scale=4.0, vcol_fn=wall_weathering)
        tile_mb.add_box(X1 - 0.32, X1, YF + 0.30, YB - 0.30, zf0, zf1,
                        bevel=0.0, uv_scale=4.0, vcol_fn=wall_weathering)

    # 3. PVC RAINWATER DOWNPIPES
    for dx in (X0 + 0.16, X1 - 0.16):
        py = YF - 0.10
        trim_mb.add_cylinder((dx, py, Z_GF + 0.18), (dx, py, Z_ROOF + 0.15), 0.052, 10, trim_key="pvc")
        trim_mb.add_cylinder((dx, py, Z_GF + 0.18), (dx, py - 0.30, Z_GF + 0.02), 0.052, 8, trim_key="pvc")
        trim_mb.add_cylinder((dx, py - 0.30, Z_GF + 0.02), (dx, py, Z_GF - 0.22), 0.052, 8, trim_key="pvc")
        trim_mb.add_cylinder((dx, py, 0.34), (dx, py, Z_GF - 0.22), 0.052, 10, trim_key="pvc")
        trim_mb.add_cylinder((dx, py, 0.34), (dx, py - 0.18, 0.22), 0.052, 8, trim_key="pvc")
        for cz in range(2, 19, 2):
            dark_mb.add_cylinder((dx, py, cz), (dx, py, cz + 0.05), 0.062, 10, trim_key="iron_dark")

    # 4. ROOFTOP ARCHITECTURE
    roof_mb.add_box(X0 + 0.25, X1 - 0.25, YF + 0.25, YB - 0.25, Z_ROOF - 0.15, Z_ROOF + 0.06)

    ph = 1.15
    pw = 0.28
    tile_mb.add_box(X0, X1, YF, YF + pw, Z_ROOF, Z_ROOF + ph, bevel=0.0, uv_scale=4.0, vcol_fn=wall_weathering)
    tile_mb.add_box(X0, X1, YB - pw, YB, Z_ROOF, Z_ROOF + ph, bevel=0.0, uv_scale=4.0, vcol_fn=wall_weathering)
    tile_mb.add_box(X0, X0 + pw, YF + pw, YB - pw, Z_ROOF, Z_ROOF + ph, bevel=0.0, uv_scale=4.0, vcol_fn=wall_weathering)
    tile_mb.add_box(X1 - pw, X1, YF + pw, YB - pw, Z_ROOF, Z_ROOF + ph, bevel=0.0, uv_scale=4.0, vcol_fn=wall_weathering)

    trim_mb.add_box(X0 - 0.08, X1 + 0.08, YF - 0.08, YF + pw + 0.06, Z_ROOF + ph, Z_ROOF + ph + 0.12,
                    bevel=0.018, uv_mode="trim", trim_key="coping", trim_u_scale=3.2)
    trim_mb.add_box(X0 - 0.08, X1 + 0.08, YB - pw - 0.06, YB + 0.08, Z_ROOF + ph, Z_ROOF + ph + 0.12,
                    bevel=0.018, uv_mode="trim", trim_key="coping", trim_u_scale=3.2)
    trim_mb.add_box(X0 - 0.08, X0 + pw + 0.06, YF + pw, YB - pw, Z_ROOF + ph, Z_ROOF + ph + 0.12,
                    bevel=0.018, uv_mode="trim", trim_key="coping", trim_u_scale=3.2)
    trim_mb.add_box(X1 - pw - 0.06, X1 + 0.08, YF + pw, YB - pw, Z_ROOF + ph, Z_ROOF + ph + 0.12,
                    bevel=0.018, uv_mode="trim", trim_key="coping", trim_u_scale=3.2)

    # Rooftop Stairwell Penthouse
    st_x0, st_x1 = 1.6, 5.2
    st_y0, st_y1 = -1.2, 2.8
    st_z1 = Z_ROOF + 2.65
    tile_mb.add_box(st_x0, st_x1, st_y0, st_y1, Z_ROOF, st_z1, bevel=0.018, uv_scale=4.0, vcol_fn=wall_weathering)
    trim_mb.add_box(st_x0 - 0.16, st_x1 + 0.16, st_y0 - 0.16, st_y1 + 0.16, st_z1, st_z1 + 0.18,
                    bevel=0.018, uv_mode="trim", trim_key="coping", trim_u_scale=3.0)
    dark_mb.add_box(st_x0 + 0.6, st_x0 + 1.55, st_y0 - 0.04, st_y0 + 0.02, Z_ROOF + 0.08, Z_ROOF + 2.08,
                    bevel=0.01, uv_mode="trim", trim_key="acp_dark")

    # 2x Signature Yuncheng Vacuum-Tube Solar Water Heaters (positioned clearly near front-mid roof)
    add_solar_water_heater(trim_mb, dark_mb, -4.2, -2.6, Z_ROOF + 0.06)
    add_solar_water_heater(trim_mb, dark_mb, -1.2, -2.6, Z_ROOF + 0.06)

    # 3x Ventilation Flues
    for fx, fy in ((-5.6, 2.4), (-2.0, 2.6), (5.8, -2.2)):
        plas_mb.add_box(fx - 0.28, fx + 0.28, fy - 0.28, fy + 0.28, Z_ROOF, Z_ROOF + 1.55,
                        bevel=0.014, uv_scale=3.0, vcol_fn=wall_weathering)
        for px in (fx - 0.22, fx + 0.22):
            for py in (fy - 0.22, fy + 0.22):
                plas_mb.add_box(px - 0.03, px + 0.03, py - 0.03, py + 0.03, Z_ROOF + 1.55, Z_ROOF + 1.72, uv_scale=2.0)
        trim_mb.add_box(fx - 0.36, fx + 0.36, fy - 0.36, fy + 0.36, Z_ROOF + 1.72, Z_ROOF + 1.80,
                        bevel=0.01, uv_mode="trim", trim_key="coping")

    for mb in (tile_mb, gran_mb, plas_mb, trim_mb, dark_mb, roof_mb, int_mb, glass_mb):
        mb.finalize(parent=root)

    bpy.ops.export_scene.gltf(
        filepath=OUT_GLB,
        export_format="GLB",
        export_yup=True,
        export_texcoords=True,
        export_normals=True,
        export_colors=True,
        export_materials="EXPORT",
        export_image_format="AUTO",
    )
    print(f"EXPORTED POLISHED HERO GLB: {OUT_GLB} ({os.path.getsize(OUT_GLB)/1024/1024:.2f} MB)")


if __name__ == "__main__":
    build_hero_w1_01()
