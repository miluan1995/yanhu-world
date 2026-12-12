import bpy
import bmesh
import math
import os
import random
from mathutils import Vector, Matrix
from PIL import Image, ImageDraw, ImageFont

BASE_INTER = "/working_dir/c_3404746444e6f863/artifacts/file_generation/ttl=63d/intermediate"
PBR_DIR = os.path.join(BASE_INTER, "yanhu_pbr_2k")
MODEL_OUT = os.path.join(BASE_INTER, "yanhu-world/app/public/models/wave2")
PROOF_OUT = "/working_dir/c_3404746444e6f863/artifacts/file_generation/ttl=63d/output/wave2_all4_lookdev_proof.png"
os.makedirs(MODEL_OUT, exist_ok=True)
os.makedirs(os.path.dirname(PROOF_OUT), exist_ok=True)


def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def load_pbr_material(name, prefix, uv_scale=1.0, normal_strength=1.18,
                      tint=(1.0, 1.0, 1.0), bright_boost=1.0, rough_scale=1.0,
                      metal_override=None, use_vcol=True):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    bsdf = nt.nodes.get("Principled BSDF")
    tc = nt.nodes.new("ShaderNodeTexCoord")
    mp = nt.nodes.new("ShaderNodeMapping")
    mp.inputs["Scale"].default_value = (uv_scale, uv_scale, 1.0)
    nt.links.new(tc.outputs["UV"], mp.inputs["Vector"])

    col_p = os.path.join(PBR_DIR, f"{prefix}_color.png")
    if os.path.exists(col_p):
        img = bpy.data.images.load(col_p, check_existing=True)
        tex = nt.nodes.new("ShaderNodeTexImage")
        tex.image = img
        nt.links.new(mp.outputs["Vector"], tex.inputs["Vector"])
        col_out = tex.outputs["Color"]

        if bright_boost != 1.0:
            bc = nt.nodes.new("ShaderNodeBrightContrast")
            bc.inputs["Bright"].default_value = bright_boost - 1.0
            nt.links.new(col_out, bc.inputs["Color"])
            col_out = bc.outputs["Color"]

        if tint != (1.0, 1.0, 1.0):
            mix_t = nt.nodes.new("ShaderNodeMixRGB")
            mix_t.blend_type = 'MULTIPLY'
            mix_t.inputs["Fac"].default_value = 1.0
            mix_t.inputs["Color2"].default_value = (*tint, 1.0)
            nt.links.new(col_out, mix_t.inputs["Color1"])
            col_out = mix_t.outputs["Color"]

        if use_vcol:
            vc = nt.nodes.new("ShaderNodeVertexColor")
            vc.layer_name = "Col"
            mix = nt.nodes.new("ShaderNodeMixRGB")
            mix.blend_type = 'MULTIPLY'
            mix.inputs["Fac"].default_value = 1.0
            nt.links.new(col_out, mix.inputs["Color1"])
            nt.links.new(vc.outputs["Color"], mix.inputs["Color2"])
            col_out = mix.outputs["Color"]

        nt.links.new(col_out, bsdf.inputs["Base Color"])

    orm_p = os.path.join(PBR_DIR, f"{prefix}_orm.png")
    if os.path.exists(orm_p):
        img = bpy.data.images.load(orm_p, check_existing=True)
        img.colorspace_settings.name = 'Non-Color'
        tex = nt.nodes.new("ShaderNodeTexImage")
        tex.image = img
        sep = nt.nodes.new("ShaderNodeSeparateColor")
        nt.links.new(mp.outputs["Vector"], tex.inputs["Vector"])
        nt.links.new(tex.outputs["Color"], sep.inputs["Color"])
        if rough_scale != 1.0:
            rmul = nt.nodes.new("ShaderNodeMath")
            rmul.operation = 'MULTIPLY'
            rmul.use_clamp = True
            rmul.inputs[1].default_value = rough_scale
            nt.links.new(sep.outputs["Green"], rmul.inputs[0])
            nt.links.new(rmul.outputs["Value"], bsdf.inputs["Roughness"])
        else:
            nt.links.new(sep.outputs["Green"], bsdf.inputs["Roughness"])
        if metal_override is not None:
            bsdf.inputs["Metallic"].default_value = metal_override
        else:
            nt.links.new(sep.outputs["Blue"], bsdf.inputs["Metallic"])

    nrm_p = os.path.join(PBR_DIR, f"{prefix}_normal.png")
    if os.path.exists(nrm_p):
        img = bpy.data.images.load(nrm_p, check_existing=True)
        img.colorspace_settings.name = 'Non-Color'
        tex = nt.nodes.new("ShaderNodeTexImage")
        tex.image = img
        nm = nt.nodes.new("ShaderNodeNormalMap")
        nm.inputs["Strength"].default_value = normal_strength
        nt.links.new(mp.outputs["Vector"], tex.inputs["Vector"])
        nt.links.new(tex.outputs["Color"], nm.inputs["Color"])
        nt.links.new(nm.outputs["Normal"], bsdf.inputs["Normal"])
    return m


def make_glass_mat(name="Mat_Glass", tint=(0.72, 0.82, 0.88), alpha=0.14, rough=0.03):
    """Wave-1 AAA crystal-clear reflective architectural glass revealing deep recessed interiors."""
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    m.blend_method = 'BLEND'
    nt = m.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    bsdf.inputs["Base Color"].default_value = (*tint, 1.0)
    bsdf.inputs["Roughness"].default_value = rough
    bsdf.inputs["Metallic"].default_value = 0.0
    bsdf.inputs["IOR"].default_value = 1.52
    bsdf.inputs["Specular"].default_value = 1.0
    bsdf.inputs["Alpha"].default_value = alpha
    nt.links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])
    return m


def make_interior_mat(name="Mat_Interior", emit_strength=2.6):
    """Wave-1 AAA warm lit perspective interior atlas."""
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    bsdf.inputs["Roughness"].default_value = 0.85
    bsdf.inputs["Specular"].default_value = 0.15
    col_p = os.path.join(PBR_DIR, "yanhu_interior_atlas_2k.png")
    emi_p = os.path.join(PBR_DIR, "yanhu_interior_emissive_2k.png")
    if os.path.exists(col_p):
        t = nt.nodes.new("ShaderNodeTexImage")
        t.image = bpy.data.images.load(col_p, check_existing=True)
        nt.links.new(t.outputs["Color"], bsdf.inputs["Base Color"])
    if os.path.exists(emi_p):
        t = nt.nodes.new("ShaderNodeTexImage")
        t.image = bpy.data.images.load(emi_p, check_existing=True)
        nt.links.new(t.outputs["Color"], bsdf.inputs["Emission"])
        bsdf.inputs["Emission Strength"].default_value = emit_strength
    nt.links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])
    return m


def make_solid_mat(name, color, rough=0.55, metal=0.0, emit=0.0):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    bsdf = m.node_tree.nodes.get("Principled BSDF")
    bsdf.inputs["Base Color"].default_value = (*color, 1.0)
    bsdf.inputs["Roughness"].default_value = rough
    bsdf.inputs["Metallic"].default_value = metal
    if emit > 0:
        bsdf.inputs["Emission"].default_value = (*color, 1.0)
        bsdf.inputs["Emission Strength"].default_value = emit
    return m


def wall_weathering(co, normal):
    """Wave-1 full 4-layer Yuncheng facade weathering:
    1) Base 1.35m dampness & splash darkening
    2) Floor-ledge rainwater darkening near horizontal slab bands
    3) Subtle vertical rainwater streak modulation
    4) Underside eave/balcony AO darkening (normal.z < -0.5)
    """
    z = co.z
    if z < 1.35:
        t = max(0.0, min(1.0, z / 1.35))
        damp = 0.74 + 0.26 * (t ** 0.7)
        if normal.z < -0.5:
            damp *= 0.76
        return (damp, damp * 0.99, damp * 0.97, 1.0)
    f = 1.0
    # Subtle floor-line cornice rainwater shadow every ~3.2m
    rem = z % 3.2
    if rem > 2.85 or rem < 0.25:
        d = min(rem, 3.2 - rem)
        f *= 0.91 + 0.09 * min(1.0, d / 0.35)
    streak = 0.94 + 0.06 * math.sin(co.x * 2.1 + co.y * 1.7 + 0.7) * math.cos(co.z * 0.45)
    if normal.z < -0.5:
        f *= 0.74
    v = max(0.66, min(1.0, f * streak))
    return (v, v * 0.995, v * 0.985, 1.0)


class MeshBuilder:
    def __init__(self, name, mat, tile_m=3.2, trim_band=None, default_bevel=0.012):
        self.name = name
        self.mat = mat
        self.tile_m = tile_m
        self.trim_band = trim_band
        self.default_bevel = default_bevel
        self.bm = bmesh.new()
        self.uv_layer = self.bm.loops.layers.uv.new("UVMap")
        self.col_layer = self.bm.loops.layers.color.new("Col")

    def add_box(self, cx, cy, cz, sx, sy, sz, rot_z=0.0, rot_x=0.0, band=None, uv_cell=None, bevel=None):
        if sx <= 1e-4 or sy <= 1e-4 or sz <= 1e-4:
            return
        mat = Matrix.Translation((cx, cy, cz))
        if rot_z != 0.0:
            mat = mat @ Matrix.Rotation(rot_z, 4, 'Z')
        if rot_x != 0.0:
            mat = mat @ Matrix.Rotation(rot_x, 4, 'X')
        mat = mat @ Matrix.Diagonal((sx, sy, sz, 1.0))
        res = bmesh.ops.create_cube(self.bm, size=1.0, matrix=mat)
        verts = res["verts"]

        b_amt = self.default_bevel if bevel is None else bevel
        if uv_cell is not None:
            b_amt = 0.0
        if b_amt > 0.0:
            max_b = min(sx, sy, sz) * 0.22
            eff_b = min(b_amt, max_b)
            if eff_b > 0.002:
                edges = list({e for v in verts for e in v.link_edges})
                bres = bmesh.ops.bevel(
                    self.bm,
                    geom=edges,
                    offset=eff_b,
                    offset_type='OFFSET',
                    segments=1,
                    profile=0.5,
                    affect='EDGES',
                    clamp_overlap=True,
                )
                all_v = set(verts) | set(bres.get("verts", []))
                faces = list({f for v in all_v if v.is_valid for f in v.link_faces})
            else:
                faces = list({f for v in verts for f in v.link_faces})
        else:
            faces = list({f for v in verts for f in v.link_faces})

        use_band = band if band is not None else self.trim_band
        for f in faces:
            f.normal_update()
            n = f.normal
            ax, ay, az = abs(n.x), abs(n.y), abs(n.z)
            for l in f.loops:
                co = l.vert.co
                if uv_cell is not None:
                    c_i, r_i = uv_cell
                    u_raw = (co.x - (cx - sx * 0.5)) / max(sx, 1e-4) if ay >= ax else (co.y - (cy - sy * 0.5)) / max(sy, 1e-4)
                    v_raw = (co.z - (cz - sz * 0.5)) / max(sz, 1e-4)
                    u = (c_i + max(0.02, min(0.98, u_raw))) * 0.25
                    v = (r_i + max(0.02, min(0.98, v_raw))) * 0.25
                elif use_band is not None:
                    v0, v1 = use_band
                    if az > 0.7:
                        u = co.x / 2.5
                        v = v0 + (v1 - v0) * max(0.0, min(1.0, (co.y - (cy - sy * 0.5)) / max(sy, 1e-4)))
                    else:
                        u = (co.x if ay >= ax else co.y) / 2.5
                        v = v0 + (v1 - v0) * max(0.0, min(1.0, (co.z - (cz - sz * 0.5)) / max(sz, 1e-4)))
                else:
                    if az > 0.7:
                        u, v = co.x / self.tile_m, co.y / self.tile_m
                    elif ay >= ax:
                        u, v = co.x / self.tile_m, co.z / self.tile_m
                    else:
                        u, v = co.y / self.tile_m, co.z / self.tile_m
                l[self.uv_layer].uv = (u, v)
                l[self.col_layer] = wall_weathering(co, n)

    def add_quad_prism(self, pts_bot, pts_top):
        bv = [self.bm.verts.new(p) for p in pts_bot]
        tv = [self.bm.verts.new(p) for p in pts_top]
        faces = []
        n = len(pts_bot)
        for i in range(n):
            j = (i + 1) % n
            faces.append(self.bm.faces.new((bv[i], bv[j], tv[j], tv[i])))
        faces.append(self.bm.faces.new(tv))
        faces.append(self.bm.faces.new(list(reversed(bv))))
        for f in faces:
            f.normal_update()
            for l in f.loops:
                co = l.vert.co
                l[self.uv_layer].uv = (co.x / self.tile_m, (co.y + co.z) / self.tile_m)
                l[self.col_layer] = wall_weathering(co, f.normal)

    def finalize(self):
        mesh = bpy.data.meshes.new(self.name)
        self.bm.to_mesh(mesh)
        self.bm.free()
        obj = bpy.data.objects.new(self.name, mesh)
        bpy.context.collection.objects.link(obj)
        obj.data.materials.append(self.mat)
        return obj


def add_perforated_wall(mb_wall, u_min, u_max, z_min, z_max, plane_coord, thickness, face, openings):
    """
    Build a REAL perforated exterior wall with true deep openings (bevel=0.0 on flush cells so zero dotted-line artifacts!).
    """
    us = sorted({round(u_min, 4), round(u_max, 4)} |
                {round(max(u_min, min(u_max, cu - w * 0.5)), 4) for cu, cz, w, h in openings} |
                {round(max(u_min, min(u_max, cu + w * 0.5)), 4) for cu, cz, w, h in openings})
    zs = sorted({round(z_min, 4), round(z_max, 4)} |
                {round(max(z_min, min(z_max, cz - h * 0.5)), 4) for cu, cz, w, h in openings} |
                {round(max(z_min, min(z_max, cz + h * 0.5)), 4) for cu, cz, w, h in openings})

    sgn = -1.0 if face in ('S', 'W') else 1.0
    mid_p = plane_coord - sgn * (thickness * 0.5)

    for i in range(len(us) - 1):
        ua, ub = us[i], us[i + 1]
        if ub - ua < 0.01:
            continue
        um = 0.5 * (ua + ub)
        for j in range(len(zs) - 1):
            za, zb = zs[j], zs[j + 1]
            if zb - za < 0.01:
                continue
            zm = 0.5 * (za + zb)
            inside = False
            for cu, cz, w, h in openings:
                if abs(um - cu) < w * 0.5 - 1e-3 and abs(zm - cz) < h * 0.5 - 1e-3:
                    inside = True
                    break
            if inside:
                continue
            if face in ('S', 'N'):
                mb_wall.add_box(um, mid_p, zm, ub - ua, thickness, zb - za, bevel=0.0)
            else:
                mb_wall.add_box(mid_p, um, zm, thickness, ub - ua, zb - za, bevel=0.0)


def add_recessed_window(mb_trim, mb_glass, mb_int, cx, cy, cz, w, h, face='S',
                        depth=0.28, mullions=2, cage=False, ac_unit=False, rng=None,
                        frame_band=(0.13, 0.24)):
    """Build real recessed window inside a perforated opening with beveled sill, frame, mullions, clear glass & lit interior."""
    if rng is None:
        rng = random.Random(int(abs(cx * 17 + cy * 31 + cz * 13)) + 1)
    cell = (rng.randint(0, 3), rng.randint(0, 3))
    if face in ('S', 'N'):
        sgn = -1.0 if face == 'S' else 1.0
        # Protruding beveled sill & lintel
        mb_trim.add_box(cx, cy + sgn * 0.06, cz - h * 0.5 - 0.04, w + 0.14, 0.24, 0.08, band=(0.75, 0.87), bevel=0.012)
        mb_trim.add_box(cx, cy + sgn * 0.03, cz + h * 0.5 + 0.05, w + 0.10, 0.16, 0.10, band=(0.75, 0.87), bevel=0.012)
        # Recessed beveled window frame
        fy = cy - sgn * (depth * 0.55)
        mb_trim.add_box(cx - w * 0.5 + 0.04, fy, cz, 0.08, 0.10, h, band=frame_band, bevel=0.006)
        mb_trim.add_box(cx + w * 0.5 - 0.04, fy, cz, 0.08, 0.10, h, band=frame_band, bevel=0.006)
        mb_trim.add_box(cx, fy, cz + h * 0.5 - 0.04, w, 0.10, 0.08, band=frame_band, bevel=0.006)
        mb_trim.add_box(cx, fy, cz - h * 0.5 + 0.04, w, 0.10, 0.08, band=frame_band, bevel=0.006)
        for k in range(1, mullions):
            mx = cx - w * 0.5 + w * (k / mullions)
            mb_trim.add_box(mx, fy, cz, 0.055, 0.09, h - 0.08, band=frame_band, bevel=0.004)
        mb_trim.add_box(cx, fy, cz + h * 0.20, w - 0.08, 0.08, 0.055, band=frame_band, bevel=0.004)
        # Crystal-clear glass + deeply recessed lit interior
        mb_glass.add_box(cx, fy - sgn * 0.02, cz, w - 0.10, 0.02, h - 0.10, bevel=0.0)
        mb_int.add_box(cx, cy - sgn * (depth + 0.05), cz, w + 0.04, 0.06, h + 0.04, uv_cell=cell, bevel=0.0)
        if cage:
            cy_c = cy + sgn * 0.20
            mb_trim.add_box(cx, cy_c, cz - h * 0.5, w + 0.10, 0.40, 0.035, band=(0.25, 0.36), bevel=0.005)
            mb_trim.add_box(cx, cy_c, cz + h * 0.5, w + 0.10, 0.40, 0.035, band=(0.25, 0.36), bevel=0.005)
            nbars = max(5, int(w / 0.24))
            for b in range(nbars + 1):
                bx = cx - w * 0.5 - 0.04 + (w + 0.08) * (b / nbars)
                mb_trim.add_box(bx, cy + sgn * 0.38, cz, 0.025, 0.025, h, band=(0.25, 0.36), bevel=0.0)
            for rz in (-0.25, 0.0, 0.25):
                mb_trim.add_box(cx, cy + sgn * 0.38, cz + h * rz, w + 0.08, 0.025, 0.025, band=(0.25, 0.36), bevel=0.0)
        if ac_unit:
            ax = cx + w * 0.5 + 0.52
            ay = cy + sgn * 0.28
            az = cz - h * 0.35
            mb_trim.add_box(ax, ay, az, 0.78, 0.34, 0.54, band=(0.63, 0.74), bevel=0.015)
            mb_trim.add_box(ax - 0.28, ay - sgn * 0.06, az - 0.30, 0.04, 0.42, 0.04, band=(0.25, 0.36), bevel=0.004)
            mb_trim.add_box(ax + 0.28, ay - sgn * 0.06, az - 0.30, 0.04, 0.42, 0.04, band=(0.25, 0.36), bevel=0.004)
    else:
        sgn = 1.0 if face == 'E' else -1.0
        mb_trim.add_box(cx + sgn * 0.06, cy, cz - h * 0.5 - 0.04, 0.24, w + 0.14, 0.08, band=(0.75, 0.87), bevel=0.012)
        mb_trim.add_box(cx + sgn * 0.03, cy, cz + h * 0.5 + 0.05, 0.16, w + 0.10, 0.10, band=(0.75, 0.87), bevel=0.012)
        fx = cx - sgn * (depth * 0.55)
        mb_trim.add_box(fx, cy - w * 0.5 + 0.04, cz, 0.10, 0.08, h, band=frame_band, bevel=0.006)
        mb_trim.add_box(fx, cy + w * 0.5 - 0.04, cz, 0.10, 0.08, h, band=frame_band, bevel=0.006)
        mb_trim.add_box(fx, cy, cz + h * 0.5 - 0.04, 0.10, w, 0.08, band=frame_band, bevel=0.006)
        mb_trim.add_box(fx, cy, cz - h * 0.5 + 0.04, 0.10, w, 0.08, band=frame_band, bevel=0.006)
        for k in range(1, mullions):
            my = cy - w * 0.5 + w * (k / mullions)
            mb_trim.add_box(fx, my, cz, 0.09, 0.055, h - 0.08, band=frame_band, bevel=0.004)
        mb_trim.add_box(fx, cy, cz + h * 0.20, 0.08, w - 0.08, 0.055, band=frame_band, bevel=0.004)
        mb_glass.add_box(fx - sgn * 0.02, cy, cz, 0.02, w - 0.10, h - 0.10, bevel=0.0)
        mb_int.add_box(cx - sgn * (depth + 0.05), cy, cz, 0.06, w + 0.04, h + 0.04, uv_cell=cell, bevel=0.0)


def add_solar_heater(mb_trim, mb_dark, cx, cy, z_base):
    for dx in (-0.85, 0.85):
        mb_trim.add_box(cx + dx, cy + 0.55, z_base + 0.65, 0.06, 0.06, 1.30, band=(0.25, 0.36), bevel=0.005)
        mb_trim.add_box(cx + dx, cy - 0.65, z_base + 0.22, 0.06, 0.06, 0.44, band=(0.25, 0.36), bevel=0.005)
        mb_trim.add_box(cx + dx, cy - 0.05, z_base + 0.04, 0.06, 1.30, 0.06, band=(0.25, 0.36), bevel=0.005)
    mb_trim.add_box(cx, cy + 0.55, z_base + 1.38, 1.95, 0.46, 0.46, band=(0.63, 0.74), bevel=0.02)
    mb_dark.add_box(cx, cy - 0.08, z_base + 0.76, 1.76, 1.48, 0.08, rot_x=math.radians(36), bevel=0.01)


def export_glb(filepath):
    bpy.ops.export_scene.gltf(
        filepath=filepath,
        export_format='GLB',
        export_yup=True,
        export_apply=True,
        export_colors=True,
        export_materials='EXPORT',
    )
    tris = 0
    min_x = min_y = min_z = 1e9
    max_x = max_y = max_z = -1e9
    for o in bpy.data.objects:
        if o.type == 'MESH':
            for p in o.data.polygons:
                tris += len(p.vertices) - 2
            for v in o.bound_box:
                w = o.matrix_world @ Vector(v)
                min_x, max_x = min(min_x, w.x), max(max_x, w.x)
                min_y, max_y = min(min_y, w.y), max(max_y, w.y)
                min_z, max_z = min(min_z, w.z), max(max_z, w.z)
    sz_mb = os.path.getsize(filepath) / (1024 * 1024)
    print(f"[Export] {os.path.basename(filepath)} | {tris:,} tris | {max_x-min_x:.2f}x{max_y-min_y:.2f}x{max_z-min_z:.2f}m | minZ={min_z:.3f} | {sz_mb:.2f} MB")
    return tris, (max_x - min_x, max_y - min_y, max_z - min_z)


def build_w2_01_village_3f():
    clear_scene()
    m_tile = load_pbr_material("W2_01_Tile", "yanhu_wall_tile_2k", normal_strength=1.22, bright_boost=1.04, rough_scale=0.92)
    m_gran = load_pbr_material("W2_01_Granite", "yanhu_wall_granite_2k", normal_strength=1.20, bright_boost=1.08, rough_scale=0.88)
    m_terra = load_pbr_material("W2_01_Terra", "yanhu_wall_terracotta_2k", normal_strength=1.25, rough_scale=0.90)
    m_blue = load_pbr_material("W2_01_BlueTile", "yanhu_roof_bluetile_2k", normal_strength=1.25, rough_scale=0.68)
    m_trim = load_pbr_material("W2_01_Trim", "yanhu_trim_sheet_2k")
    m_plaster = load_pbr_material("W2_01_Plaster", "yanhu_wall_plaster_2k")
    m_glass = make_glass_mat("W2_01_Glass")
    m_int = make_interior_mat("W2_01_Int")
    m_dark = load_pbr_material("W2_01_DarkMetal", "yanhu_metal_dark_2k", normal_strength=0.75)

    mb_tile = MeshBuilder("Mesh_TileWall", m_tile, tile_m=3.2)
    mb_gran = MeshBuilder("Mesh_GranitePlinth", m_gran, tile_m=3.0)
    mb_terra = MeshBuilder("Mesh_TerraAccent", m_terra, tile_m=3.0)
    mb_blue = MeshBuilder("Mesh_BlueEaves", m_blue, tile_m=2.2)
    mb_trim = MeshBuilder("Mesh_Trim", m_trim, tile_m=2.5)
    mb_roof = MeshBuilder("Mesh_RoofDeck", m_plaster, tile_m=3.5)
    mb_glass = MeshBuilder("Mesh_Glass", m_glass, tile_m=2.0)
    mb_int = MeshBuilder("Mesh_Interior", m_int, tile_m=2.0)
    mb_dark = MeshBuilder("Mesh_SolarDark", m_dark, tile_m=2.0)

    W, D = 11.4, 10.2
    H1, H2, H3 = 3.6, 3.2, 3.2
    Htot = H1 + H2 + H3
    sy, ny, ex, wx_ = -D * 0.5, D * 0.5, W * 0.5, -W * 0.5
    t_wall = 0.34

    # Inner dark structural core (recessed 0.55m so openings have real depth and zero light leaks)
    mb_roof.add_box(0, 0, Htot * 0.5, W - 1.1, D - 1.1, Htot - 0.1)

    # 1F Perforated Granite Walls (South has roller shutter + security door + 1F window)
    ops_1f_s = [(-2.4, 1.45, 3.2, 2.90), (2.4, 1.20, 1.45, 2.40), (4.3, 1.85, 1.5, 1.5)]
    add_perforated_wall(mb_gran, -W * 0.5, W * 0.5, 0.0, H1, sy, t_wall, 'S', ops_1f_s)
    add_perforated_wall(mb_gran, -W * 0.5, W * 0.5, 0.0, H1, ny, t_wall, 'N', [])
    add_perforated_wall(mb_gran, -D * 0.5, D * 0.5, 0.0, H1, ex, t_wall, 'E', [])
    add_perforated_wall(mb_gran, -D * 0.5, D * 0.5, 0.0, H1, wx_, t_wall, 'W', [])

    # 2F-3F Perforated Cream Ceramic Tile Walls
    ops_u_s, ops_u_n, ops_u_e, ops_u_w = [], [], [], []
    for fz in (H1 + 1.65, H1 + H2 + 1.65):
        ops_u_s.extend([(-2.4, fz - 0.15, 2.8, 2.2), (1.5, fz, 1.8, 1.6), (4.0, fz, 1.6, 1.6)])
        ops_u_n.extend([(-3.2, fz, 1.7, 1.5), (0.0, fz, 1.7, 1.5), (3.2, fz, 1.7, 1.5)])
        ops_u_e.extend([(-2.2, fz, 1.5, 1.5), (2.2, fz, 1.5, 1.5)])
        ops_u_w.extend([(-2.2, fz, 1.5, 1.5), (2.2, fz, 1.5, 1.5)])

    add_perforated_wall(mb_tile, -W * 0.5, W * 0.5, H1, Htot, sy, t_wall, 'S', ops_u_s)
    add_perforated_wall(mb_tile, -W * 0.5, W * 0.5, H1, Htot, ny, t_wall, 'N', ops_u_n)
    add_perforated_wall(mb_tile, -D * 0.5, D * 0.5, H1, Htot, ex, t_wall, 'E', ops_u_e)
    add_perforated_wall(mb_tile, -D * 0.5, D * 0.5, H1, Htot, wx_, t_wall, 'W', ops_u_w)

    # Terracotta corner pilasters & belt bands
    for sx in (-1, 1):
        for sy_s in (-1, 1):
            mb_terra.add_box(sx * (W * 0.5 - 0.22), sy_s * (D * 0.5 - 0.22), H1 + (H2 + H3) * 0.5, 0.50, 0.50, H2 + H3 + 0.04)
    for zb in (H1, H1 + H2, Htot - 0.12):
        mb_terra.add_box(0, sy - 0.04, zb, W + 0.16, 0.16, 0.26)
        mb_terra.add_box(0, ny + 0.04, zb, W + 0.16, 0.16, 0.26)
        mb_terra.add_box(ex + 0.04, 0, zb, 0.16, D + 0.16, 0.26)
        mb_terra.add_box(wx_ - 0.04, 0, zb, 0.16, D + 0.16, 0.26)

    # 1F Recessed corrugated roller shutter + security entrance door + blue canopy
    mb_trim.add_box(-2.4, sy - 0.04, 3.05, 3.4, 0.34, 0.38, band=(0.50, 0.61))
    mb_trim.add_box(-2.4, sy + 0.20, 1.45, 3.22, 0.08, 2.90, band=(0.38, 0.49))
    mb_trim.add_box(2.4, sy + 0.18, 1.20, 1.46, 0.10, 2.40, band=(0.25, 0.36))
    mb_trim.add_box(2.4, sy - 0.32, 0.14, 1.90, 0.72, 0.28, band=(0.75, 0.87))
    mb_blue.add_quad_prism(
        [Vector((1.2, sy - 0.95, 2.55)), Vector((3.6, sy - 0.95, 2.55)),
         Vector((3.6, sy + 0.02, 2.55)), Vector((1.2, sy + 0.02, 2.55))],
        [Vector((1.2, sy - 0.05, 3.05)), Vector((3.6, sy - 0.05, 3.05)),
         Vector((3.6, sy + 0.02, 3.05)), Vector((1.2, sy + 0.02, 3.05))]
    )
    add_recessed_window(mb_trim, mb_glass, mb_int, 4.3, sy, 1.85, 1.5, 1.5, 'S', mullions=2, cage=True)
    mb_trim.add_box(W * 0.5 - 0.18, sy - 0.12, Htot * 0.5, 0.11, 0.11, Htot, band=(0.63, 0.74))
    mb_trim.add_box(0.55, sy - 0.08, 1.55, 0.48, 0.18, 0.62, band=(0.63, 0.74))

    # 2F-3F Windows, balconies, cages, AC units
    for fi, fz in enumerate([H1 + 1.65, H1 + H2 + 1.65]):
        mb_trim.add_box(-2.4, sy - 0.58, fz - 1.55, 4.2, 1.25, 0.16, band=(0.75, 0.87))
        mb_trim.add_box(-2.4, sy - 1.16, fz - 0.45, 4.1, 0.05, 0.05, band=(0.25, 0.36))
        for bx in (-4.4, -3.4, -2.4, -1.4, -0.4):
            mb_trim.add_box(bx, sy - 1.16, fz - 0.96, 0.04, 0.04, 1.02, band=(0.25, 0.36))
        mb_trim.add_box(-4.4, sy - 0.58, fz - 0.45, 0.05, 1.16, 0.05, band=(0.25, 0.36))
        mb_trim.add_box(-0.4, sy - 0.58, fz - 0.45, 0.05, 1.16, 0.05, band=(0.25, 0.36))
        add_recessed_window(mb_trim, mb_glass, mb_int, -2.4, sy, fz - 0.15, 2.8, 2.2, 'S', mullions=3, ac_unit=True)
        add_recessed_window(mb_trim, mb_glass, mb_int, 1.5, sy, fz, 1.8, 1.6, 'S', mullions=2, cage=True, ac_unit=(fi == 0))
        add_recessed_window(mb_trim, mb_glass, mb_int, 4.0, sy, fz, 1.6, 1.6, 'S', mullions=2, cage=True)
        for nx in (-3.2, 0.0, 3.2):
            add_recessed_window(mb_trim, mb_glass, mb_int, nx, ny, fz, 1.7, 1.5, 'N', mullions=2, cage=True)
        for wy in (-2.2, 2.2):
            add_recessed_window(mb_trim, mb_glass, mb_int, ex, wy, fz, 1.5, 1.5, 'E', mullions=2)
            add_recessed_window(mb_trim, mb_glass, mb_int, wx_, wy, fz, 1.5, 1.5, 'W', mullions=2)

    # Roof deck + parapet + pitched glazed blue-tile eaves + stairwell hut + solar heater
    mb_roof.add_box(0, 0, Htot + 0.06, W - 0.3, D - 0.3, 0.12)
    ph = 1.05
    for sx in (-1, 1):
        mb_tile.add_box(sx * (W * 0.5 - 0.15), 0, Htot + ph * 0.5, 0.30, D, ph)
    for sy_s in (-1, 1):
        mb_tile.add_box(0, sy_s * (D * 0.5 - 0.15), Htot + ph * 0.5, W, 0.30, ph)
    ow, od = W * 0.5 + 0.55, D * 0.5 + 0.55
    iw, id_ = W * 0.5 - 0.25, D * 0.5 - 0.25
    z0, z1 = Htot + ph - 0.12, Htot + ph + 0.52
    mb_blue.add_quad_prism(
        [Vector((-ow, -od, z0)), Vector((ow, -od, z0)), Vector((ow, od, z0)), Vector((-ow, od, z0))],
        [Vector((-iw, -id_, z1)), Vector((iw, -id_, z1)), Vector((iw, id_, z1)), Vector((-iw, id_, z1))]
    )
    mb_tile.add_box(2.8, 2.2, Htot + 1.35, 3.2, 3.6, 2.7)
    mb_blue.add_quad_prism(
        [Vector((0.9, 0.1, Htot + 2.65)), Vector((4.7, 0.1, Htot + 2.65)),
         Vector((4.7, 4.3, Htot + 2.65)), Vector((0.9, 4.3, Htot + 2.65))],
        [Vector((1.3, 0.5, Htot + 3.25)), Vector((4.3, 0.5, Htot + 3.25)),
         Vector((4.3, 3.9, Htot + 3.25)), Vector((1.3, 3.9, Htot + 3.25))]
    )
    add_solar_heater(mb_trim, mb_dark, -2.2, 1.4, Htot + 0.12)
    mb_trim.add_box(-2.4, -1.8, Htot + 0.85, 1.1, 1.1, 1.45, band=(0.25, 0.36))

    for mb in (mb_tile, mb_gran, mb_terra, mb_blue, mb_trim, mb_roof, mb_glass, mb_int, mb_dark):
        mb.finalize()
    return export_glb(os.path.join(MODEL_OUT, "W2_01_village_3f_hero.glb"))


def build_w2_02_newres_tower():
    clear_scene()
    m_sp = load_pbr_material("W2_02_StonePaint", "yanhu_wall_stonepaint_2k", normal_strength=1.25, bright_boost=1.03, rough_scale=0.95)
    m_gran = load_pbr_material("W2_02_Granite", "yanhu_wall_granite_2k", normal_strength=1.22, bright_boost=1.06, rough_scale=0.85)
    m_trim = load_pbr_material("W2_02_Trim", "yanhu_trim_sheet_2k")
    m_plaster = load_pbr_material("W2_02_Roof", "yanhu_wall_plaster_2k")
    m_glass = make_glass_mat("W2_02_Glass", tint=(0.70, 0.82, 0.90), alpha=0.14, rough=0.03)
    m_int = make_interior_mat("W2_02_Int")
    m_bronze = load_pbr_material("W2_02_Bronze", "yanhu_metal_bronze_2k", normal_strength=0.85)

    mb_sp = MeshBuilder("Mesh_StonePaint", m_sp, tile_m=4.0)
    mb_gran = MeshBuilder("Mesh_GraniteBase", m_gran, tile_m=3.2)
    mb_trim = MeshBuilder("Mesh_Trim", m_trim, tile_m=2.5)
    mb_roof = MeshBuilder("Mesh_RoofDeck", m_plaster, tile_m=4.0)
    mb_glass = MeshBuilder("Mesh_Glass", m_glass, tile_m=2.0)
    mb_int = MeshBuilder("Mesh_Interior", m_int, tile_m=2.0)
    mb_bronze = MeshBuilder("Mesh_BronzeFrame", m_bronze, tile_m=2.0)

    W, D = 22.8, 13.4
    H_base = 6.6
    N_upper = 10
    fh = 3.0
    Htot = H_base + N_upper * fh
    sy, ny, ex, wx_ = -D * 0.5, D * 0.5, W * 0.5, -W * 0.5
    t_wall = 0.36

    # Inner core
    mb_roof.add_box(0, 0, Htot * 0.5, W - 1.2, D - 1.2, Htot - 0.1)

    # 1F-2F Granite podium perforated walls
    ops_base_s = [(0, 1.9, 4.6, 3.4), (0, 5.15, 4.6, 1.8),
                  (-7.4, 1.85, 5.2, 3.1), (7.4, 1.85, 5.2, 3.1),
                  (-7.4, 5.05, 5.2, 1.9), (7.4, 5.05, 5.2, 1.9)]
    add_perforated_wall(mb_gran, -W * 0.5 - 0.1, W * 0.5 + 0.1, 0.0, H_base, sy - 0.1, t_wall, 'S', ops_base_s)
    add_perforated_wall(mb_gran, -W * 0.5 - 0.1, W * 0.5 + 0.1, 0.0, H_base, ny + 0.1, t_wall, 'N', [])
    add_perforated_wall(mb_gran, -D * 0.5 - 0.1, D * 0.5 + 0.1, 0.0, H_base, ex + 0.1, t_wall, 'E', [])
    add_perforated_wall(mb_gran, -D * 0.5 - 0.1, D * 0.5 + 0.1, 0.0, H_base, wx_ - 0.1, t_wall, 'W', [])

    # 3F-12F StonePaint perforated walls
    ops_u_s, ops_u_n, ops_u_e, ops_u_w = [], [], [], []
    for fi in range(N_upper):
        fz_mid = H_base + fi * fh + 1.55
        ops_u_s.extend([(-7.5, fz_mid - 0.05, 4.4, 2.25), (0.0, fz_mid, 3.6, 1.85), (7.5, fz_mid - 0.05, 4.4, 2.25)])
        ops_u_n.extend([(-7.2, fz_mid, 3.2, 1.65), (0.0, fz_mid, 3.2, 1.65), (7.2, fz_mid, 3.2, 1.65)])
        ops_u_e.append((0.0, fz_mid, 2.4, 1.70))
        ops_u_w.append((0.0, fz_mid, 2.4, 1.70))

    add_perforated_wall(mb_sp, -W * 0.5, W * 0.5, H_base, Htot, sy, t_wall, 'S', ops_u_s)
    add_perforated_wall(mb_sp, -W * 0.5, W * 0.5, H_base, Htot, ny, t_wall, 'N', ops_u_n)
    add_perforated_wall(mb_sp, -D * 0.5, D * 0.5, H_base, Htot, ex, t_wall, 'E', ops_u_e)
    add_perforated_wall(mb_sp, -D * 0.5, D * 0.5, H_base, Htot, wx_, t_wall, 'W', ops_u_w)

    # Vertical pilasters & bronze accent fins
    for px in (-W * 0.5 + 0.35, -3.8, 3.8, W * 0.5 - 0.35):
        mb_sp.add_box(px, sy - 0.10, H_base + (N_upper * fh) * 0.5, 0.70, 0.24, N_upper * fh + 0.4)
        mb_bronze.add_box(px, sy - 0.24, H_base + (N_upper * fh) * 0.5, 0.12, 0.10, N_upper * fh + 0.4)

    # Lobby canopy + 1F-2F windows
    mb_bronze.add_box(0, sy - 1.15, 3.85, 6.2, 2.3, 0.34)
    mb_bronze.add_box(-2.8, sy - 1.9, 1.92, 0.26, 0.26, 3.84)
    mb_bronze.add_box(2.8, sy - 1.9, 1.92, 0.26, 0.26, 3.84)
    add_recessed_window(mb_trim, mb_glass, mb_int, 0, sy - 0.10, 1.9, 4.6, 3.4, 'S', depth=0.34, mullions=4)
    add_recessed_window(mb_trim, mb_glass, mb_int, 0, sy - 0.10, 5.15, 4.6, 1.8, 'S', depth=0.28, mullions=3)
    for bx in (-7.4, 7.4):
        add_recessed_window(mb_trim, mb_glass, mb_int, bx, sy - 0.10, 1.85, 5.2, 3.1, 'S', depth=0.30, mullions=4)
        add_recessed_window(mb_trim, mb_glass, mb_int, bx, sy - 0.10, 5.05, 5.2, 1.9, 'S', depth=0.28, mullions=4)

    # 3F-12F windows, glass loggias, slab ledges & AC louver bays
    rng = random.Random(202)
    for fi in range(N_upper):
        fz_slab = H_base + fi * fh
        fz_mid = fz_slab + 1.55
        ledge_d = 0.24 if (fi % 3 == 0) else 0.12
        mb_sp.add_box(0, sy - ledge_d * 0.5, fz_slab, W + ledge_d * 2, ledge_d, 0.20)
        mb_sp.add_box(0, ny + ledge_d * 0.5, fz_slab, W + ledge_d * 2, ledge_d, 0.20)
        mb_sp.add_box(ex + ledge_d * 0.5, 0, fz_slab, ledge_d, D + ledge_d * 2, 0.20)
        mb_sp.add_box(wx_ - ledge_d * 0.5, 0, fz_slab, ledge_d, D + ledge_d * 2, 0.20)

        for bx in (-7.5, 7.5):
            mb_sp.add_box(bx, sy - 0.38, fz_slab + 0.08, 5.2, 0.82, 0.16)
            mb_glass.add_box(bx, sy - 0.74, fz_slab + 0.60, 5.0, 0.035, 0.94)
            mb_bronze.add_box(bx, sy - 0.74, fz_slab + 1.10, 5.1, 0.07, 0.07)
            for post_x in (bx - 2.45, bx - 0.82, bx + 0.82, bx + 2.45):
                mb_bronze.add_box(post_x, sy - 0.74, fz_slab + 0.60, 0.05, 0.05, 0.96)
            add_recessed_window(mb_trim, mb_glass, mb_int, bx, sy, fz_mid - 0.05, 4.4, 2.25, 'S', depth=0.32, mullions=3, rng=rng)

        add_recessed_window(mb_trim, mb_glass, mb_int, 0.0, sy, fz_mid, 3.6, 1.85, 'S', depth=0.28, mullions=3, rng=rng)
        for lx in (-2.75, 2.75):
            mb_bronze.add_box(lx, sy - 0.04, fz_mid, 1.05, 0.10, 1.45)
            for s_i in range(5):
                mb_trim.add_box(lx, sy - 0.10, fz_mid - 0.56 + s_i * 0.28, 0.94, 0.05, 0.05, band=(0.13, 0.24))

        for nx in (-7.2, 0.0, 7.2):
            add_recessed_window(mb_trim, mb_glass, mb_int, nx, ny, fz_mid, 3.2, 1.65, 'N', depth=0.26, mullions=3, rng=rng)
        add_recessed_window(mb_trim, mb_glass, mb_int, ex, 0.0, fz_mid, 2.4, 1.70, 'E', depth=0.26, mullions=2, rng=rng)
        add_recessed_window(mb_trim, mb_glass, mb_int, wx_, 0.0, fz_mid, 2.4, 1.70, 'W', depth=0.26, mullions=2, rng=rng)

    # Crown & elevator machine room
    mb_roof.add_box(0, 0, Htot + 0.08, W - 0.4, D - 0.4, 0.16)
    mb_sp.add_box(0, 0, Htot + 0.65, W + 0.5, D + 0.5, 0.42)
    for sx in (-1, 1):
        mb_sp.add_box(sx * (W * 0.5 - 0.2), 0, Htot + 0.65, 0.4, D, 1.3)
    for sy_s in (-1, 1):
        mb_sp.add_box(0, sy_s * (D * 0.5 - 0.2), Htot + 0.65, W, 0.4, 1.3)
    mb_sp.add_box(0, sy + 0.35, Htot + 2.35, 11.2, 0.65, 0.55)
    mb_sp.add_box(-5.3, sy + 0.35, Htot + 1.45, 0.65, 0.65, 1.8)
    mb_sp.add_box(5.3, sy + 0.35, Htot + 1.45, 0.65, 0.65, 1.8)
    mb_sp.add_box(0, 1.2, Htot + 1.65, 6.8, 5.2, 3.1)
    mb_bronze.add_box(0, 1.2, Htot + 3.25, 7.1, 5.5, 0.22)

    for mb in (mb_sp, mb_gran, mb_trim, mb_roof, mb_glass, mb_int, mb_bronze):
        mb.finalize()
    return export_glb(os.path.join(MODEL_OUT, "W2_02_newres_12f_tower_hero.glb"))


def build_w2_03_civic_school_hospital():
    clear_scene()
    m_sp = load_pbr_material("W2_03_CreamWall", "yanhu_wall_stonepaint_2k", normal_strength=1.22, bright_boost=1.04, rough_scale=0.94)
    m_terra = load_pbr_material("W2_03_Terra", "yanhu_wall_terracotta_2k", normal_strength=1.28, rough_scale=0.88)
    m_gran = load_pbr_material("W2_03_Granite", "yanhu_wall_granite_2k", normal_strength=1.22, bright_boost=1.08, rough_scale=0.86)
    m_trim = load_pbr_material("W2_03_Trim", "yanhu_trim_sheet_2k")
    m_plaster = load_pbr_material("W2_03_Roof", "yanhu_wall_plaster_2k")
    m_glass = make_glass_mat("W2_03_Glass", tint=(0.72, 0.84, 0.90), alpha=0.14, rough=0.03)
    m_int = make_interior_mat("W2_03_Int")
    m_sign = load_pbr_material("W2_03_Signboard", "yanhu_civic_crimson_2k", normal_strength=0.85)
    m_gold = make_solid_mat("W2_03_Emblem", (0.78, 0.60, 0.20), rough=0.28, metal=0.82)

    mb_sp = MeshBuilder("Mesh_CreamFacade", m_sp, tile_m=3.8)
    mb_terra = MeshBuilder("Mesh_TerraBands", m_terra, tile_m=3.4)
    mb_gran = MeshBuilder("Mesh_GranitePodium", m_gran, tile_m=3.0)
    mb_trim = MeshBuilder("Mesh_Trim", m_trim, tile_m=2.5)
    mb_roof = MeshBuilder("Mesh_RoofDeck", m_plaster, tile_m=4.0)
    mb_glass = MeshBuilder("Mesh_Glass", m_glass, tile_m=2.0)
    mb_int = MeshBuilder("Mesh_Interior", m_int, tile_m=2.0)
    mb_sign = MeshBuilder("Mesh_CivicSign", m_sign, tile_m=2.0)
    mb_gold = MeshBuilder("Mesh_EmblemGold", m_gold, tile_m=2.0)

    W, D = 26.8, 12.8
    H_pod = 1.0
    N_fl = 5
    fh = 3.6
    Htot = H_pod + N_fl * fh
    sy, ny, ex, wx_ = -D * 0.5, D * 0.5, W * 0.5, -W * 0.5
    t_wall = 0.36

    # Podium + steps + inner core
    mb_gran.add_box(0, 0, H_pod * 0.5, W + 0.30, D + 0.30, H_pod)
    for si in range(5):
        sw = 9.4 + si * 0.3
        sh = H_pod * (1.0 - si * 0.18)
        mb_gran.add_box(0, sy - 1.5 - si * 0.34, sh * 0.5, sw, 0.36, sh)
    mb_roof.add_box(0, 0, H_pod + (N_fl * fh) * 0.5, W - 1.2, D - 1.2, N_fl * fh - 0.1)

    # Gather all openings on South, North, East, West
    wing_xs = [-10.2, -6.5, 6.5, 10.2]
    ops_s = [(0.0, H_pod + 1.8, 5.6, 3.2)]
    ops_n, ops_e, ops_w = [], [], []
    for fi in range(N_fl):
        fz = H_pod + fi * fh + 1.85
        for wx in wing_xs:
            ops_s.append((wx, fz, 2.8, 1.9))
        if fi >= 2:
            ops_s.append((0.0, fz, 5.8, 2.1))
        for nx in (-10.2, -6.5, -2.8, 2.8, 6.5, 10.2):
            ops_n.append((nx, fz, 2.8, 1.8))
        ops_e.append((0.0, fz, 2.4, 1.8))
        ops_w.append((0.0, fz, 2.4, 1.8))

    # Perforated cream main facades (S/N) & terracotta end wings (E/W)
    add_perforated_wall(mb_sp, -W * 0.5, W * 0.5, H_pod, Htot, sy, t_wall, 'S', ops_s)
    add_perforated_wall(mb_sp, -W * 0.5, W * 0.5, H_pod, Htot, ny, t_wall, 'N', ops_n)
    add_perforated_wall(mb_terra, -D * 0.5, D * 0.5, H_pod, Htot, ex, t_wall, 'E', ops_e)
    add_perforated_wall(mb_terra, -D * 0.5, D * 0.5, H_pod, Htot, wx_, t_wall, 'W', ops_w)

    # Terracotta corner pilasters & horizontal spandrel bands (non-overlapping with openings)
    for sx in (-1, 1):
        mb_terra.add_box(sx * (W * 0.5 - 0.65), sy - 0.04, H_pod + (N_fl * fh) * 0.5, 1.35, 0.14, N_fl * fh)
        mb_terra.add_box(sx * (W * 0.5 - 0.65), ny + 0.04, H_pod + (N_fl * fh) * 0.5, 1.35, 0.14, N_fl * fh)
    for fi in range(N_fl + 1):
        zb = H_pod + fi * fh
        mb_terra.add_box(0, sy - 0.06, zb, W + 0.18, 0.16, 0.34)
        mb_terra.add_box(0, ny + 0.06, zb, W + 0.18, 0.16, 0.34)
        mb_terra.add_box(ex + 0.06, 0, zb, 0.16, D + 0.18, 0.34)
        mb_terra.add_box(wx_ - 0.06, 0, zb, 0.16, D + 0.18, 0.34)

    # Central protruding civic portico
    mb_gran.add_box(0, sy - 1.0, H_pod + 7.2, 9.0, 2.2, 0.45)
    mb_sign.add_box(0, sy - 2.12, H_pod + 7.45, 8.6, 0.18, 0.95)
    mb_gold.add_box(0, sy - 2.24, H_pod + 7.45, 5.2, 0.06, 0.36)
    for cx in (-3.9, -1.35, 1.35, 3.9):
        mb_gran.add_box(cx, sy - 1.65, H_pod + 3.5, 0.62, 0.62, 7.0)
        mb_gran.add_box(cx, sy - 1.65, H_pod + 0.25, 0.78, 0.78, 0.50)

    # Populate all recessed windows
    rng = random.Random(303)
    add_recessed_window(mb_trim, mb_glass, mb_int, 0.0, sy, H_pod + 1.8, 5.6, 3.2, 'S', depth=0.34, mullions=4, rng=rng)
    for fi in range(N_fl):
        fz = H_pod + fi * fh + 1.85
        for wx in wing_xs:
            add_recessed_window(mb_trim, mb_glass, mb_int, wx, sy, fz, 2.8, 1.9, 'S', depth=0.28, mullions=4, rng=rng)
        if fi >= 2:
            add_recessed_window(mb_trim, mb_glass, mb_int, 0.0, sy, fz, 5.8, 2.1, 'S', depth=0.30, mullions=5, rng=rng)
        for nx in (-10.2, -6.5, -2.8, 2.8, 6.5, 10.2):
            add_recessed_window(mb_trim, mb_glass, mb_int, nx, ny, fz, 2.8, 1.8, 'N', depth=0.26, mullions=4, rng=rng)
        add_recessed_window(mb_trim, mb_glass, mb_int, ex, 0.0, fz, 2.4, 1.8, 'E', depth=0.26, mullions=2, rng=rng)
        add_recessed_window(mb_trim, mb_glass, mb_int, wx_, 0.0, fz, 2.4, 1.8, 'W', depth=0.26, mullions=2, rng=rng)

    # Roof + pediment + HVAC chillers
    mb_roof.add_box(0, 0, Htot + 0.08, W - 0.3, D - 0.3, 0.16)
    for sx in (-1, 1):
        mb_sp.add_box(sx * (W * 0.5 - 0.2), 0, Htot + 0.55, 0.4, D, 1.1)
    for sy_s in (-1, 1):
        mb_sp.add_box(0, sy_s * (D * 0.5 - 0.2), Htot + 0.55, W, 0.4, 1.1)
    mb_terra.add_box(0, sy + 0.35, Htot + 1.35, 9.2, 0.65, 1.85)
    mb_gold.add_box(0, sy - 0.02, Htot + 1.45, 1.4, 0.12, 1.4)
    for hx in (-6.5, 6.5):
        mb_trim.add_box(hx, 1.8, Htot + 0.95, 3.2, 1.8, 1.6, band=(0.63, 0.74))

    for mb in (mb_sp, mb_terra, mb_gran, mb_trim, mb_roof, mb_glass, mb_int, mb_sign, mb_gold):
        mb.finalize()
    return export_glb(os.path.join(MODEL_OUT, "W2_03_civic_school_hospital_hero.glb"))


def build_w2_04_saltlake_cultural_pavilion():
    clear_scene()
    m_brick = load_pbr_material("W2_04_QingBrick", "yanhu_wall_qingbrick_2k", normal_strength=1.28, rough_scale=0.95)
    m_tile = load_pbr_material("W2_04_GrayTile", "yanhu_roof_graytile_2k", normal_strength=1.30, rough_scale=0.86)
    m_gran = load_pbr_material("W2_04_Bluestone", "yanhu_wall_granite_2k", normal_strength=1.25, tint=(0.82, 0.86, 0.90), bright_boost=1.05, rough_scale=0.88)
    m_trim = load_pbr_material("W2_04_Trim", "yanhu_trim_sheet_2k")
    m_glass = make_glass_mat("W2_04_Glass", tint=(0.82, 0.76, 0.66), alpha=0.16, rough=0.04)
    m_int = make_interior_mat("W2_04_Int", emit_strength=2.8)
    m_red = load_pbr_material("W2_04_Vermilion", "yanhu_timber_vermilion_2k", normal_strength=0.95)
    m_wood = load_pbr_material("W2_04_DarkWood", "yanhu_timber_dark_2k", normal_strength=1.10)
    m_lantern = make_solid_mat("W2_04_Lantern", (0.90, 0.16, 0.07), rough=0.35, emit=1.8)
    m_gold = make_solid_mat("W2_04_GoldFinial", (0.82, 0.62, 0.18), rough=0.25, metal=0.88)

    mb_brick = MeshBuilder("Mesh_QingBrick", m_brick, tile_m=3.0)
    mb_tile = MeshBuilder("Mesh_GrayTileRoof", m_tile, tile_m=2.6)
    mb_stone = MeshBuilder("Mesh_BluestoneTerrace", m_gran, tile_m=3.0)
    mb_trim = MeshBuilder("Mesh_Trim", m_trim, tile_m=2.5)
    mb_glass = MeshBuilder("Mesh_Glass", m_glass, tile_m=2.0)
    mb_int = MeshBuilder("Mesh_Interior", m_int, tile_m=2.0)
    mb_red = MeshBuilder("Mesh_VermilionTimber", m_red, tile_m=2.0)
    mb_wood = MeshBuilder("Mesh_DarkTimber", m_wood, tile_m=2.0)
    mb_lantern = MeshBuilder("Mesh_Lanterns", m_lantern, tile_m=1.0)
    mb_gold = MeshBuilder("Mesh_FinialGold", m_gold, tile_m=1.0)

    TW, TD, TH = 19.6, 13.6, 1.2
    mb_stone.add_box(0, 0, TH * 0.5, TW, TD, TH)
    mb_stone.add_box(0, 0, TH + 0.06, TW + 0.28, TD + 0.28, 0.12)
    for si in range(5):
        mb_stone.add_box(0, -TD * 0.5 - 0.35 - si * 0.38, (TH * (1 - si * 0.19)) * 0.5, 6.2, 0.42, TH * (1 - si * 0.19))
    for bx in (-9.4, -7.2, -5.0, -3.2, 3.2, 5.0, 7.2, 9.4):
        mb_stone.add_box(bx, -TD * 0.5 + 0.2, TH + 0.48, 0.22, 0.22, 0.85)
    mb_stone.add_box(-6.3, -TD * 0.5 + 0.2, TH + 0.80, 6.4, 0.14, 0.14)
    mb_stone.add_box(6.3, -TD * 0.5 + 0.2, TH + 0.80, 6.4, 0.14, 0.14)
    for sx in (-1, 1):
        for by in (-5.0, -2.5, 0.0, 2.5, 5.0, 6.6):
            mb_stone.add_box(sx * (TW * 0.5 - 0.2), by, TH + 0.48, 0.22, 0.22, 0.85)
        mb_stone.add_box(sx * (TW * 0.5 - 0.2), 0.0, TH + 0.80, 0.14, TD - 0.4, 0.14)

    # 1F Perforated Jinnan grey-brick hall with tall timber-lattice openings
    W1, D1, H1 = 14.4, 8.6, 4.6
    ops1 = [(-4.8, TH + 2.0, 3.2, 3.2), (0.0, TH + 2.0, 3.4, 3.3), (4.8, TH + 2.0, 3.2, 3.2)]
    ops1_side = [(0.0, TH + 2.1, 3.2, 2.6)]
    add_perforated_wall(mb_brick, -W1 * 0.5, W1 * 0.5, TH, TH + H1, -D1 * 0.5, 0.36, 'S', ops1)
    add_perforated_wall(mb_brick, -W1 * 0.5, W1 * 0.5, TH, TH + H1, D1 * 0.5, 0.36, 'N', ops1)
    add_perforated_wall(mb_brick, -D1 * 0.5, D1 * 0.5, TH, TH + H1, W1 * 0.5, 0.36, 'E', ops1_side)
    add_perforated_wall(mb_brick, -D1 * 0.5, D1 * 0.5, TH, TH + H1, -W1 * 0.5, 0.36, 'W', ops1_side)
    mb_wood.add_box(0, 0, TH + H1 * 0.5, W1 - 1.2, D1 - 1.2, H1 - 0.2)

    for wx, wz, ww, wh in ops1:
        add_recessed_window(mb_trim, mb_glass, mb_int, wx, -D1 * 0.5, wz, ww, wh, 'S', depth=0.28, mullions=4, frame_band=(0.88, 0.99))
        add_recessed_window(mb_trim, mb_glass, mb_int, wx, D1 * 0.5, wz, ww, wh, 'N', depth=0.28, mullions=4, frame_band=(0.88, 0.99))
    add_recessed_window(mb_trim, mb_glass, mb_int, W1 * 0.5, 0.0, TH + 2.1, 3.2, 2.6, 'E', depth=0.28, mullions=4, frame_band=(0.88, 0.99))
    add_recessed_window(mb_trim, mb_glass, mb_int, -W1 * 0.5, 0.0, TH + 2.1, 3.2, 2.6, 'W', depth=0.28, mullions=4, frame_band=(0.88, 0.99))

    # Vermilion perimeter colonnade + red lanterns + dark timber bracket frieze
    col_xs = [-7.8, -4.68, -1.56, 1.56, 4.68, 7.8]
    for cx in col_xs:
        for sy_s in (-1, 1):
            cy = sy_s * 5.2
            mb_stone.add_box(cx, cy, TH + 0.18, 0.54, 0.54, 0.36)
            mb_red.add_box(cx, cy, TH + H1 * 0.5, 0.38, 0.38, H1 - 0.2)
            if sy_s == -1 and abs(cx) < 7.0:
                mb_lantern.add_box(cx, cy - 0.48, TH + H1 - 0.95, 0.36, 0.36, 0.48)
    for cy in (-1.8, 1.8):
        for sx in (-1, 1):
            cx = sx * 7.8
            mb_stone.add_box(cx, cy, TH + 0.18, 0.54, 0.54, 0.36)
            mb_red.add_box(cx, cy, TH + H1 * 0.5, 0.38, 0.38, H1 - 0.2)
    mb_wood.add_box(0, -5.2, TH + H1 - 0.18, 16.0, 0.46, 0.42)
    mb_wood.add_box(0, 5.2, TH + H1 - 0.18, 16.0, 0.46, 0.42)
    mb_wood.add_box(-7.8, 0, TH + H1 - 0.18, 0.46, 10.8, 0.42)
    mb_wood.add_box(7.8, 0, TH + H1 - 0.18, 0.46, 10.8, 0.42)
    mb_gold.add_box(0, -5.48, TH + H1 - 0.25, 2.8, 0.12, 0.85)

    # Lower sweeping flying eave
    z_e1_0, z_e1_1 = TH + H1 - 0.20, TH + H1 + 1.65
    mb_tile.add_quad_prism(
        [Vector((-9.6, -6.8, z_e1_0)), Vector((9.6, -6.8, z_e1_0)),
         Vector((9.6, 6.8, z_e1_0)), Vector((-9.6, 6.8, z_e1_0))],
        [Vector((-6.6, -4.2, z_e1_1)), Vector((6.6, -4.2, z_e1_1)),
         Vector((6.6, 4.2, z_e1_1)), Vector((-6.6, 4.2, z_e1_1))]
    )

    # 2F Perforated upper pavilion + vermilion balcony railing
    W2, D2, H2 = 10.8, 6.0, 3.8
    z2_base = z_e1_1
    ops2 = [(-3.2, z2_base + 1.95, 2.2, 2.2), (0.0, z2_base + 1.95, 2.4, 2.2), (3.2, z2_base + 1.95, 2.2, 2.2)]
    ops2_side = [(0.0, z2_base + 1.95, 2.2, 2.0)]
    add_perforated_wall(mb_brick, -W2 * 0.5, W2 * 0.5, z2_base, z2_base + H2, -D2 * 0.5, 0.32, 'S', ops2)
    add_perforated_wall(mb_brick, -W2 * 0.5, W2 * 0.5, z2_base, z2_base + H2, D2 * 0.5, 0.32, 'N', ops2)
    add_perforated_wall(mb_brick, -D2 * 0.5, D2 * 0.5, z2_base, z2_base + H2, W2 * 0.5, 0.32, 'E', ops2_side)
    add_perforated_wall(mb_brick, -D2 * 0.5, D2 * 0.5, z2_base, z2_base + H2, -W2 * 0.5, 0.32, 'W', ops2_side)
    mb_wood.add_box(0, 0, z2_base + H2 * 0.5, W2 - 1.0, D2 - 1.0, H2 - 0.2)

    for wx, wz, ww, wh in ops2:
        add_recessed_window(mb_trim, mb_glass, mb_int, wx, -D2 * 0.5, wz, ww, wh, 'S', depth=0.24, mullions=3, frame_band=(0.88, 0.99))
        add_recessed_window(mb_trim, mb_glass, mb_int, wx, D2 * 0.5, wz, ww, wh, 'N', depth=0.24, mullions=3, frame_band=(0.88, 0.99))
    add_recessed_window(mb_trim, mb_glass, mb_int, W2 * 0.5, 0.0, z2_base + 1.95, 2.2, 2.0, 'E', depth=0.24, mullions=3, frame_band=(0.88, 0.99))
    add_recessed_window(mb_trim, mb_glass, mb_int, -W2 * 0.5, 0.0, z2_base + 1.95, 2.2, 2.0, 'W', depth=0.24, mullions=3, frame_band=(0.88, 0.99))

    for cx in (-5.6, -2.8, 0.0, 2.8, 5.6):
        for sy_s in (-1, 1):
            mb_red.add_box(cx, sy_s * 3.4, z2_base + H2 * 0.5, 0.30, 0.30, H2)
    mb_red.add_box(0, -3.45, z2_base + 0.55, 11.4, 0.12, 0.95)
    mb_red.add_box(0, 3.45, z2_base + 0.55, 11.4, 0.12, 0.95)
    mb_red.add_box(-5.65, 0, z2_base + 0.55, 0.12, 7.0, 0.95)
    mb_red.add_box(5.65, 0, z2_base + 0.55, 0.12, 7.0, 0.95)

    # Upper grand hip-and-gable grey-tile roof + ridge + gold finials
    z_e2_0, z_e2_1 = z2_base + H2 - 0.15, z2_base + H2 + 3.65
    mb_tile.add_quad_prism(
        [Vector((-7.6, -5.0, z_e2_0)), Vector((7.6, -5.0, z_e2_0)),
         Vector((7.6, 5.0, z_e2_0)), Vector((-7.6, 5.0, z_e2_0))],
        [Vector((-3.8, -0.35, z_e2_1)), Vector((3.8, -0.35, z_e2_1)),
         Vector((3.8, 0.35, z_e2_1)), Vector((-3.8, 0.35, z_e2_1))]
    )
    mb_wood.add_box(0, 0, z_e2_1 + 0.22, 8.0, 0.42, 0.46)
    mb_gold.add_box(-3.9, 0, z_e2_1 + 0.65, 0.45, 0.35, 0.72)
    mb_gold.add_box(3.9, 0, z_e2_1 + 0.65, 0.45, 0.35, 0.72)
    mb_gold.add_box(0, 0, z_e2_1 + 0.78, 0.48, 0.48, 0.92)

    for mb in (mb_brick, mb_tile, mb_stone, mb_trim, mb_glass, mb_int, mb_red, mb_wood, mb_lantern, mb_gold):
        mb.finalize()
    return export_glb(os.path.join(MODEL_OUT, "W2_04_saltlake_cultural_pavilion_hero.glb"))


def render_lookdev_panel(glb_path, out_png, cam_dist_mult=1.50):
    clear_scene()
    bpy.ops.import_scene.gltf(filepath=glb_path)

    min_v = Vector((1e9, 1e9, 1e9))
    max_v = Vector((-1e9, -1e9, -1e9))
    for o in bpy.data.objects:
        if o.type == 'MESH':
            for v in o.bound_box:
                w = o.matrix_world @ Vector(v)
                min_v.x, max_v.x = min(min_v.x, w.x), max(max_v.x, w.x)
                min_v.y, max_v.y = min(min_v.y, w.y), max(max_v.y, w.y)
                min_v.z, max_v.z = min(min_v.z, w.z), max(max_v.z, w.z)
    center = (min_v + max_v) * 0.5
    diag = (max_v - min_v).length

    bpy.ops.mesh.primitive_plane_add(size=diag * 6.0, location=(0, 0, -0.02))
    g = bpy.context.active_object
    g.data.materials.append(make_solid_mat("LookdevGround", (0.16, 0.155, 0.145), rough=0.88))

    scene = bpy.context.scene
    scene.render.engine = 'CYCLES'
    scene.cycles.device = 'CPU'
    scene.cycles.samples = 36
    scene.cycles.use_denoising = False
    scene.cycles.max_bounces = 6
    scene.render.resolution_x = 1120
    scene.render.resolution_y = 920
    scene.render.image_settings.file_format = 'PNG'
    scene.view_settings.view_transform = 'Filmic'
    scene.view_settings.look = 'Medium High Contrast'
    scene.view_settings.exposure = -3.3

    world = bpy.data.worlds.new("LookdevSky")
    scene.world = world
    world.use_nodes = True
    nt = world.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputWorld")
    bg = nt.nodes.new("ShaderNodeBackground")
    sky = nt.nodes.new("ShaderNodeTexSky")
    sky.sky_type = 'NISHITA'
    sky.sun_disc = True
    sky.sun_elevation = math.radians(30.0)
    sky.sun_rotation = math.radians(145.0)
    sky.altitude = 370.0
    bg.inputs["Strength"].default_value = 1.0
    nt.links.new(sky.outputs["Color"], bg.inputs["Color"])
    nt.links.new(bg.outputs["Background"], out.inputs["Surface"])

    cam_d = bpy.data.cameras.new("Cam")
    cam_d.lens = 34.0
    cam_d.clip_end = 1000.0
    cam = bpy.data.objects.new("Cam", cam_d)
    bpy.context.collection.objects.link(cam)
    dist = diag * cam_dist_mult
    cam.location = Vector((center.x + dist * 0.56, center.y - dist * 0.80, center.z + dist * 0.22))
    cam.rotation_euler = (center - cam.location).to_track_quat('-Z', 'Y').to_euler()
    scene.camera = cam
    scene.render.filepath = out_png
    bpy.ops.render.render(write_still=True)


def main():
    specs = [
        ("W2_01_village_3f_hero.glb", "W2-01: Yuncheng Urban-Village Self-Built (3F)", build_w2_01_village_3f, 1.52),
        ("W2_02_newres_12f_tower_hero.glb", "W2-02: New-Estate Modern High-Rise Tower (12F)", build_w2_02_newres_tower, 1.46),
        ("W2_03_civic_school_hospital_hero.glb", "W2-03: Civic School / Hospital Main Building (5F)", build_w2_03_civic_school_hospital, 1.44),
        ("W2_04_saltlake_cultural_pavilion_hero.glb", "W2-04: Salt Lake / Hedong Double-Eave Pavilion (2F)", build_w2_04_saltlake_cultural_pavilion, 1.46),
    ]
    panels = []
    for fname, label, fn, mult in specs:
        tris, dims = fn()
        glb_path = os.path.join(MODEL_OUT, fname)
        png_path = os.path.join(BASE_INTER, f"proof_{fname}.png")
        render_lookdev_panel(glb_path, png_path, cam_dist_mult=mult)
        panels.append((png_path, f"{label}  |  {tris:,} tris  |  {dims[0]:.1f}x{dims[1]:.1f}x{dims[2]:.1f}m"))

    imgs = [Image.open(p[0]).convert("RGB") for p in panels]
    w, h = imgs[0].size
    pad = 18
    hdr = 78
    lbl_h = 38
    W = w * 2 + pad * 3
    H = hdr + (h + lbl_h + pad) * 2 + pad
    canvas = Image.new("RGB", (W, H), (16, 18, 22))
    draw = ImageDraw.Draw(canvas)
    font_candidates = [
        "/usr/share/fonts/opentype/noto/NotoSansCJK-Bold.ttc",
        "/usr/share/fonts/truetype/wqy/wqy-zenhei.ttc",
        "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf",
    ]
    fp = next((p for p in font_candidates if os.path.exists(p)), None)
    f_t = ImageFont.truetype(fp, 30) if fp else ImageFont.load_default()
    f_s = ImageFont.truetype(fp, 20) if fp else ImageFont.load_default()

    draw.text((pad, 12), "yanhu-world Wave-2 AAA Hero Buildings — 4-Archetype Cycles 2K PBR Lookdev Proof", fill=(242, 246, 250), font=f_t)
    draw.text((pad, 48), "Perforated 0.34m Walls + Real Recessed Glass & Interiors + 2K Tileable PBR | --stage lookdev", fill=(160, 174, 192), font=f_s)

    coords = [(pad, hdr), (pad * 2 + w, hdr), (pad, hdr + h + lbl_h + pad), (pad * 2 + w, hdr + h + lbl_h + pad)]
    for (x, y), im, (_, txt) in zip(coords, imgs, panels):
        canvas.paste(im, (x, y))
        draw.text((x + 6, y + h + 8), txt, fill=(224, 232, 240), font=f_s)

    canvas.save(PROOF_OUT, quality=95)
    print(f"[Proof] Saved Wave-2 4-panel proof sheet -> {PROOF_OUT}")


if __name__ == "__main__":
    print("=== Building Wave-2 AAA Hero Buildings (Full Wave-1 Standard: Bevel + 4-Layer Weathering + Crystal Glass + 2K PBR) ===")
    build_w2_01_village_3f()
    build_w2_02_newres_tower()
    build_w2_03_civic_school_hospital()
    build_w2_04_saltlake_cultural_pavilion()
    print("=== Wave-2 All 4 AAA Hero GLBs Exported! ===")
