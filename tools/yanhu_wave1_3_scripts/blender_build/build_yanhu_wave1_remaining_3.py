#!/usr/bin/env python3
"""
AAA Modular Hero Masters Builder for Wave-1 Remaining 3 Archetypes:
  - W1_02_gujie_3f_hero.glb          (老城/盬街 3F 晋南青砖仿古商住楼 + 硬山青瓦坡顶)
  - W1_03_oldres_6f_brick_hero.glb   (80-90年代银湖小区 6F 红砖板楼 + 双凸出楼梯间 + 太阳能)
  - W1_04_oldres_5f_pitched_hero.glb (90-00年代平改坡 5F 米白瓷砖板楼 + 朱红四坡瓦顶 + 老虎窗)
"""
import os
import math
import bpy
import bmesh
from mathutils import Vector, Matrix

# Reuse proven AAA helpers from our approved W1-01 hero builder!
import sys
sys.path.insert(0, "/working_dir/c_3404746444e6f863/artifacts/file_generation/ttl=63d/intermediate")
from build_yanhu_w1_01_hero import (
    clear_scene, make_pbr_mat, make_interior_mat, make_glass_mat, make_simple_mat,
    MeshBuilder, wall_weathering, build_wall_with_opening,
    add_recessed_window_unit, add_ac_unit, add_solar_water_heater
)

OUT_DIR = "/working_dir/c_3404746444e6f863/artifacts/file_generation/ttl=63d/output/wave1_glbs"
os.makedirs(OUT_DIR, exist_ok=True)


def add_sloped_quad(mb, p0, p1, p2, p3, uv_scale=3.2):
    """Add a sloped roof quad with world-projected UVs aligned to slope width & run."""
    v0, v1, v2, v3 = Vector(p0), Vector(p1), Vector(p2), Vector(p3)
    e_u = (v1 - v0)
    u_len = max(e_u.length, 1e-4)
    u_dir = e_u / u_len
    n = (v1 - v0).cross(v3 - v0)
    if n.length < 1e-6:
        return
    n.normalize()
    v_dir = n.cross(u_dir).normalized()
    uvs = []
    for v in (v0, v1, v2, v3):
        rel = v - v0
        uvs.append((rel.dot(u_dir) / uv_scale, rel.dot(v_dir) / uv_scale))
    mb.add_quad(p0, p1, p2, p3, uvs)


def add_gable_roof(roof_mb, brick_mb, trim_mb, x0, x1, y0, y1, z_eave, ridge_h, overhang=0.55):
    """Authentic Shanxi Gable Pitched Roof (晋南硬山青瓦坡屋顶) with stepped gable walls & timber rafters."""
    ym = 0.5 * (y0 + y1)
    zr = z_eave + ridge_h
    rx0, rx1 = x0 - overhang * 0.45, x1 + overhang * 0.45
    ry0, ry1 = y0 - overhang, y1 + overhang
    # Eave drop along overhang slope
    slope_drop = ridge_h * (overhang / max(0.5 * (y1 - y0), 0.1))
    ze = z_eave - slope_drop

    # Front (-Y) and Back (+Y) sloped corrugated tile planes (double-thick slab for clean underside)
    for thick in (0.0, -0.10):
        add_sloped_quad(roof_mb, (rx0, ry0, ze + thick), (rx1, ry0, ze + thick),
                        (rx1, ym, zr + thick), (rx0, ym, zr + thick), uv_scale=3.0)
        add_sloped_quad(roof_mb, (rx1, ry1, ze + thick), (rx0, ry1, ze + thick),
                        (rx0, ym, zr + thick), (rx1, ym, zr + thick), uv_scale=3.0)

    # Raised main ridge beam (正脊) + end ornaments (吻兽简化块)
    trim_mb.add_box(rx0 - 0.04, rx1 + 0.04, ym - 0.16, ym + 0.16, zr - 0.04, zr + 0.28,
                    bevel=0.015, uv_mode="trim", trim_key="bluestone", trim_u_scale=2.5)
    for ex in (rx0 + 0.08, rx1 - 0.08):
        trim_mb.add_box(ex - 0.14, ex + 0.14, ym - 0.18, ym + 0.18, zr + 0.24, zr + 0.52,
                        bevel=0.015, uv_mode="trim", trim_key="bluestone")

    # Left & Right brick gable triangles (硬山山墙) with bluestone verge coping
    for gx, g_in in ((x0, x0 + 0.32), (x1 - 0.32, x1)):
        # Build stepped triangular masonry fill
        steps = 8
        for s in range(steps):
            t0 = s / steps
            t1 = (s + 1) / steps
            sy0 = y0 + (ym - y0) * t0
            sy1 = y1 - (y1 - ym) * t0
            sz0 = z_eave + ridge_h * t0
            sz1 = z_eave + ridge_h * t1
            brick_mb.add_box(gx, g_in, sy0, sy1, sz0, sz1, bevel=0.0, uv_scale=4.0, vcol_fn=wall_weathering)

    # Exposed timber rafter tails (椽子) along front & back eaves
    n_rafters = int((x1 - x0) / 0.45)
    for i in range(n_rafters + 1):
        rx = x0 + (x1 - x0) * (i / n_rafters)
        trim_mb.add_cylinder((rx, y0 + 0.10, z_eave - 0.14), (rx, ry0 + 0.06, ze - 0.10), 0.038, 6, trim_key="timber")
        trim_mb.add_cylinder((rx, y1 - 0.10, z_eave - 0.14), (rx, ry1 - 0.06, ze - 0.10), 0.038, 6, trim_key="timber")


def add_hip_roof_with_dormers(roof_mb, trim_mb, plas_mb, x0, x1, y0, y1, z_eave, ridge_h, overhang=0.52):
    """Authentic 4-Slope Hip Roof (平改坡朱红四坡瓦顶) + projecting concrete eaves + 2 dormers."""
    xm = 0.5 * (x0 + x1)
    ym = 0.5 * (y0 + y1)
    rx0, rx1 = x0 - overhang, x1 + overhang
    ry0, ry1 = y0 - overhang, y1 + overhang
    half_d = 0.5 * (ry1 - ry0)
    # Ridge runs along X inset by half_d from each end
    ridge_x0 = rx0 + half_d * 0.85
    ridge_x1 = rx1 - half_d * 0.85
    zr = z_eave + ridge_h

    # Projecting concrete eaves cornice band around perimeter
    trim_mb.add_box(rx0, rx1, ry0, ry1, z_eave - 0.18, z_eave + 0.04,
                    bevel=0.018, uv_mode="trim", trim_key="concrete", trim_u_scale=3.6)

    # 4 Sloped hip planes (Front, Back, Left, Right)
    # Front (-Y) trapezoid
    add_sloped_quad(roof_mb, (rx0, ry0, z_eave), (rx1, ry0, z_eave),
                    (ridge_x1, ym, zr), (ridge_x0, ym, zr), uv_scale=3.2)
    # Back (+Y) trapezoid
    add_sloped_quad(roof_mb, (rx1, ry1, z_eave), (rx0, ry1, z_eave),
                    (ridge_x0, ym, zr), (ridge_x1, ym, zr), uv_scale=3.2)
    # Left (-X) triangle (degenerate quad)
    add_sloped_quad(roof_mb, (rx0, ry1, z_eave), (rx0, ry0, z_eave),
                    (ridge_x0, ym, zr), (ridge_x0, ym + 0.02, zr), uv_scale=3.2)
    # Right (+X) triangle
    add_sloped_quad(roof_mb, (rx1, ry0, z_eave), (rx1, ry1, z_eave),
                    (ridge_x1, ym, zr), (ridge_x1, ym - 0.02, zr), uv_scale=3.2)

    # Main ridge cap + 4 hip ridge caps
    trim_mb.add_box(ridge_x0 - 0.08, ridge_x1 + 0.08, ym - 0.14, ym + 0.14, zr - 0.06, zr + 0.16,
                    bevel=0.015, uv_mode="trim", trim_key="concrete")
    for cx, cy, rx in ((rx0, ry0, ridge_x0), (rx0, ry1, ridge_x0), (rx1, ry0, ridge_x1), (rx1, ry1, ridge_x1)):
        trim_mb.add_cylinder((cx, cy, z_eave + 0.04), (rx, ym, zr + 0.08), 0.09, 6, trim_key="concrete")

    # 2x Classic Pinggaipo Front Roof Dormer Vents (老虎窗)
    for dx in (xm - 4.8, xm + 4.8):
        dy = y0 + 1.1
        dz = z_eave + 0.72
        plas_mb.add_box(dx - 0.85, dx + 0.85, dy, dy + 1.5, dz, dz + 1.15, bevel=0.015, uv_scale=3.0)
        # Dormer mini pitched cap
        add_sloped_quad(roof_mb, (dx - 0.98, dy - 0.18, dz + 1.12), (dx, dy - 0.18, dz + 1.52),
                        (dx, dy + 1.6, dz + 1.52), (dx - 0.98, dy + 1.6, dz + 1.12), uv_scale=2.2)
        add_sloped_quad(roof_mb, (dx, dy - 0.18, dz + 1.52), (dx + 0.98, dy - 0.18, dz + 1.12),
                        (dx + 0.98, dy + 1.6, dz + 1.12), (dx, dy + 1.6, dz + 1.52), uv_scale=2.2)
        # Dormer shuttered louver face
        trim_mb.add_box(dx - 0.56, dx + 0.56, dy - 0.04, dy + 0.04, dz + 0.18, dz + 0.95,
                        bevel=0.008, uv_mode="trim", trim_key="alu_dark")


def add_chinese_lattice_window(trim_mb, int_mb, glass_mb, x0, x1, y_wall, z0, z1, room_cell, facing=-1):
    """Recessed dark-timber Chinese lattice window (晋南仿古花格窗) with bluestone sill."""
    sill_y0 = y_wall + facing * 0.14 if facing < 0 else y_wall - 0.04
    sill_y1 = y_wall + 0.04 if facing < 0 else y_wall + facing * 0.14
    if sill_y0 > sill_y1:
        sill_y0, sill_y1 = sill_y1, sill_y0
    trim_mb.add_box(x0 - 0.08, x1 + 0.08, sill_y0, sill_y1, z0 - 0.08, z0 + 0.015,
                    bevel=0.014, uv_mode="trim", trim_key="bluestone", trim_u_scale=2.2)

    y_fr = y_wall - facing * 0.22
    fy0, fy1 = y_fr - 0.045, y_fr + 0.045
    fw = 0.06
    # Outer dark walnut timber frame
    trim_mb.add_box(x0, x1, fy0, fy1, z1 - fw, z1, bevel=0.006, uv_mode="trim", trim_key="timber")
    trim_mb.add_box(x0, x1, fy0, fy1, z0, z0 + fw, bevel=0.006, uv_mode="trim", trim_key="timber")
    trim_mb.add_box(x0, x0 + fw, fy0, fy1, z0 + fw, z1 - fw, bevel=0.006, uv_mode="trim", trim_key="timber")
    trim_mb.add_box(x1 - fw, x1, fy0, fy1, z0 + fw, z1 - fw, bevel=0.006, uv_mode="trim", trim_key="timber")
    # Traditional wooden lattice mullions (3 cols x 2 rows + inner decorative bars)
    w = x1 - x0
    h = z1 - z0
    for fx in (0.33, 0.67):
        mx = x0 + w * fx
        trim_mb.add_box(mx - 0.022, mx + 0.022, fy0 + 0.01, fy1 - 0.01, z0 + fw, z1 - fw, uv_mode="trim", trim_key="timber")
    for fz in (0.28, 0.72):
        mz = z0 + h * fz
        trim_mb.add_box(x0 + fw, x1 - fw, fy0 + 0.01, fy1 - 0.01, mz - 0.018, mz + 0.018, uv_mode="trim", trim_key="timber")

    y_gl = y_fr - facing * 0.01
    if facing < 0:
        glass_mb.add_quad((x0 + fw, y_gl, z0 + fw), (x1 - fw, y_gl, z0 + fw),
                          (x1 - fw, y_gl, z1 - fw), (x0 + fw, y_gl, z1 - fw), [(0, 0), (1, 0), (1, 1), (0, 1)])
    else:
        glass_mb.add_quad((x1 - fw, y_gl, z0 + fw), (x0 + fw, y_gl, z0 + fw),
                          (x0 + fw, y_gl, z1 - fw), (x1 - fw, y_gl, z1 - fw), [(0, 0), (1, 0), (1, 1), (0, 1)])

    y_int = y_fr - facing * 0.26
    r_i, c_i = divmod(room_cell % 16, 4)
    u0, u1 = c_i * 0.25 + 0.004, (c_i + 1) * 0.25 - 0.004
    v1, v0 = 1.0 - r_i * 0.25 - 0.004, 1.0 - (r_i + 1) * 0.25 + 0.004
    if facing < 0:
        int_mb.add_quad((x0 + 0.02, y_int, z0 + 0.02), (x1 - 0.02, y_int, z0 + 0.02),
                        (x1 - 0.02, y_int, z1 - 0.02), (x0 + 0.02, y_int, z1 - 0.02), [(u0, v0), (u1, v0), (u1, v1), (u0, v1)])
    else:
        int_mb.add_quad((x1 - 0.02, y_int, z0 + 0.02), (x0 + 0.02, y_int, z0 + 0.02),
                        (x0 + 0.02, y_int, z1 - 0.02), (x1 - 0.02, y_int, z1 - 0.02), [(u0, v0), (u1, v0), (u1, v1), (u0, v1)])


def export_glb(filepath):
    bpy.ops.export_scene.gltf(
        filepath=filepath,
        export_format="GLB",
        export_yup=True,
        export_texcoords=True,
        export_normals=True,
        export_colors=True,
        export_materials="EXPORT",
        export_image_format="AUTO",
    )
    print(f"EXPORTED: {filepath} ({os.path.getsize(filepath)/1024/1024:.2f} MB)")


# =============================================================================
# W1-02: 老城 / 盬街历史街区 3F 仿古商住楼
# =============================================================================
def build_w1_02_gujie():
    clear_scene()
    root = bpy.data.objects.new("W1_02_gujie_3f_hero", None)
    bpy.context.collection.objects.link(root)

    mat_qbrick = make_pbr_mat("MAT_Jinnan_Qingbrick", "yanhu_wall_qingbrick_2k", use_vcol=True, normal_str=1.3)
    mat_groof = make_pbr_mat("MAT_Jinnan_GrayRoofTile", "yanhu_roof_graytile_2k", use_vcol=False, normal_str=1.35)
    mat_trim = make_pbr_mat("MAT_Yuncheng_TrimSheet", "yanhu_trim_sheet_2k", use_vcol=False, normal_str=1.15)
    mat_plas = make_pbr_mat("MAT_Yuncheng_Plaster", "yanhu_wall_plaster_2k", use_vcol=True, normal_str=1.0)
    mat_lantern = make_simple_mat("MAT_Red_Lantern", (0.82, 0.14, 0.10), rough=0.55, metal=0.0)
    mat_lantern.node_tree.nodes["Principled BSDF"].inputs["Emission"].default_value = (1.0, 0.36, 0.12, 1.0)
    mat_lantern.node_tree.nodes["Principled BSDF"].inputs["Emission Strength"].default_value = 2.2
    mat_int = make_interior_mat()
    mat_glass = make_glass_mat()

    brick_mb = MeshBuilder("Mesh_Qingbrick_Wall", mat_qbrick)
    roof_mb = MeshBuilder("Mesh_GrayTile_Roof", mat_groof)
    trim_mb = MeshBuilder("Mesh_Timber_Stone_Trim", mat_trim)
    plas_mb = MeshBuilder("Mesh_Inner_Core", mat_plas)
    lant_mb = MeshBuilder("Mesh_Lanterns", mat_lantern)
    int_mb = MeshBuilder("Mesh_Interior_Rooms", mat_int)
    glass_mb = MeshBuilder("Mesh_Glass_Panes", mat_glass)

    W, D = 14.4, 10.2
    X0, X1 = -W * 0.5, W * 0.5
    YF, YB = -D * 0.5, D * 0.5
    BAY = 3.6
    Z_GF = 4.0
    Z_EAVE = 10.0  # 1F(4.0) + 2F(3.0) + 3F(3.0)

    # Inner backup core (well behind shop & window interiors!)
    plas_mb.add_box(X0 + 0.45, X1 - 0.45, YF + 0.88, YB - 0.65, 0.0, Z_EAVE, uv_scale=4.0, vcol_fn=wall_weathering)

    # Dressed bluestone entry steps & base plinth (0.0..0.65m)
    trim_mb.add_box(X0 - 0.15, X1 + 0.15, YF - 0.52, YF + 0.25, 0.0, 0.16,
                    bevel=0.015, uv_mode="trim", trim_key="bluestone", trim_u_scale=3.0)
    trim_mb.add_box(X0 - 0.08, X1 + 0.08, YF - 0.26, YF + 0.25, 0.16, 0.30,
                    bevel=0.015, uv_mode="trim", trim_key="bluestone", trim_u_scale=3.0)

    # Side & Back 1F Qingbrick walls with bluestone plinth
    trim_mb.add_box(X0 - 0.03, X0 + 0.40, YF, YB, 0.0, 0.72, bevel=0.015, uv_mode="trim", trim_key="bluestone")
    trim_mb.add_box(X1 - 0.40, X1 + 0.03, YF, YB, 0.0, 0.72, bevel=0.015, uv_mode="trim", trim_key="bluestone")
    brick_mb.add_box(X0, X0 + 0.38, YF, YB, 0.72, Z_GF, bevel=0.0, uv_scale=4.0, vcol_fn=wall_weathering)
    brick_mb.add_box(X1 - 0.38, X1, YF, YB, 0.72, Z_GF, bevel=0.0, uv_scale=4.0, vcol_fn=wall_weathering)
    brick_mb.add_box(X0 + 0.38, X1 - 0.38, YB - 0.34, YB, 0.0, Z_GF, bevel=0.0, uv_scale=4.0, vcol_fn=wall_weathering)

    # 1F Front: Bluestone pillar bases + Dark Walnut Timber Columns + Carved Lintel Fascia
    for i in range(5):
        px = X0 + i * BAY
        trim_mb.add_box(px - 0.22, px + 0.22, YF - 0.06, YF + 0.42, 0.0, 0.65,
                        bevel=0.015, uv_mode="trim", trim_key="bluestone")
        trim_mb.add_box(px - 0.16, px + 0.16, YF - 0.02, YF + 0.34, 0.65, Z_GF,
                        bevel=0.012, uv_mode="trim", trim_key="timber")

    # Carved dark-timber lintel signboard beam (z = 2.95..3.75m)
    trim_mb.add_box(X0 - 0.10, X1 + 0.10, YF - 0.18, YF + 0.24, 2.95, 3.72,
                    bevel=0.015, uv_mode="trim", trim_key="timber", trim_u_scale=3.6)

    # Projecting 1F Traditional Eaves Canopy (飞檐挑檐雨棚) with grey roof tiles & rafters
    add_sloped_quad(roof_mb, (X0 - 0.24, YF - 0.92, 3.62), (X1 + 0.24, YF - 0.92, 3.62),
                    (X1 + 0.24, YF + 0.05, 4.18), (X0 - 0.24, YF + 0.05, 4.18), uv_scale=2.4)
    for i in range(29):
        rx = X0 - 0.16 + (W + 0.32) * (i / 28.0)
        trim_mb.add_cylinder((rx, YF, 4.08), (rx, YF - 0.88, 3.55), 0.032, 6, trim_key="timber")

    # 4 Warm Traditional Red Lanterns hanging beneath the 1F eaves
    for b in range(4):
        lx = X0 + (b + 0.5) * BAY
        trim_mb.add_cylinder((lx, YF - 0.55, 3.75), (lx, YF - 0.55, 3.35), 0.012, 6, trim_key="iron_dark")
        lant_mb.add_cylinder((lx, YF - 0.55, 2.95), (lx, YF - 0.55, 3.36), 0.18, 12, trim_key="timber")

    # 1F Recessed Traditional Wooden Lattice Shopfronts (warm noodle/tea/craft shops)
    for b in range(4):
        bx0 = X0 + b * BAY + 0.22
        bx1 = X0 + (b + 1) * BAY - 0.22
        y_sh = YF + 0.36
        # Lower wooden kick panel (0.30..0.78m) + lattice door mullions
        trim_mb.add_box(bx0, bx1, y_sh - 0.04, y_sh + 0.04, 0.30, 0.78, bevel=0.008, uv_mode="trim", trim_key="timber")
        trim_mb.add_box(bx0, bx1, y_sh - 0.04, y_sh + 0.04, 2.86, 2.96, bevel=0.006, uv_mode="trim", trim_key="timber")
        for k in range(5):
            mx = bx0 + (bx1 - bx0) * (k / 4.0)
            trim_mb.add_box(mx - 0.03, mx + 0.03, y_sh - 0.04, y_sh + 0.04, 0.30, 2.95, uv_mode="trim", trim_key="timber")
        trim_mb.add_box(bx0, bx1, y_sh - 0.03, y_sh + 0.03, 2.38, 2.44, uv_mode="trim", trim_key="timber")
        glass_mb.add_quad((bx0 + 0.04, y_sh, 0.78), (bx1 - 0.04, y_sh, 0.78),
                          (bx1 - 0.04, y_sh, 2.86), (bx0 + 0.04, y_sh, 2.86), [(0, 0), (1, 0), (1, 1), (0, 1)])
        cell = [9, 8, 9, 11][b]
        r_i, c_i = divmod(cell, 4)
        u0, u1 = c_i * 0.25 + 0.005, (c_i + 1) * 0.25 - 0.005
        v1, v0 = 1.0 - r_i * 0.25 - 0.005, 1.0 - (r_i + 1) * 0.25 + 0.005
        int_mb.add_quad((bx0 + 0.04, y_sh + 0.34, 0.32), (bx1 - 0.04, y_sh + 0.34, 0.32),
                        (bx1 - 0.04, y_sh + 0.34, 2.90), (bx0 + 0.04, y_sh + 0.34, 2.90), [(u0, v0), (u1, v0), (u1, v1), (u0, v1)])

    # 2F & 3F Qingbrick Masonry + Recessed Chinese Lattice Windows + 2F Timber Balustrade
    for fl in range(2):
        zf0 = Z_GF + fl * 3.0
        zf1 = zf0 + 3.0
        # Bluestone floor belt course
        trim_mb.add_box(X0 - 0.08, X1 + 0.08, YF - 0.08, YB + 0.08, zf0 - 0.06, zf0 + 0.08,
                        bevel=0.012, uv_mode="trim", trim_key="bluestone", trim_u_scale=3.6)
        for b in range(4):
            bx0 = X0 + b * BAY
            bx1 = bx0 + BAY
            wx0, wx1 = bx0 + 0.72, bx1 - 0.72
            wz0, wz1 = zf0 + 0.88, zf0 + 2.46
            build_wall_with_opening(brick_mb, bx0, bx1, YF, YF + 0.32, zf0, zf1, wx0, wx1, wz0, wz1, uv_scale=4.0)
            add_chinese_lattice_window(trim_mb, int_mb, glass_mb, wx0, wx1, YF, wz0, wz1,
                                       room_cell=(fl * 4 + b) % 8, facing=-1)
            # Back facade recessed windows
            build_wall_with_opening(brick_mb, bx0, bx1, YB - 0.32, YB, zf0, zf1, wx0, wx1, wz0, wz1, uv_scale=4.0)
            add_chinese_lattice_window(trim_mb, int_mb, glass_mb, wx0, wx1, YB, wz0, wz1,
                                       room_cell=(fl * 4 + b + 3) % 8, facing=+1)

        # 2F Front decorative carved dark-timber balustrade balcony strip
        if fl == 0:
            by0 = YF - 0.42
            trim_mb.add_box(X0 + 0.3, X1 - 0.3, by0, YF + 0.02, zf0 + 0.04, zf0 + 0.16,
                            bevel=0.01, uv_mode="trim", trim_key="timber")
            trim_mb.add_box(X0 + 0.3, X1 - 0.3, by0, by0 + 0.08, zf0 + 0.92, zf0 + 1.00,
                            bevel=0.008, uv_mode="trim", trim_key="timber")
            trim_mb.add_box(X0 + 0.3, X1 - 0.3, by0 + 0.01, by0 + 0.07, zf0 + 0.22, zf0 + 0.28,
                            uv_mode="trim", trim_key="timber")
            for k in range(36):
                kx = X0 + 0.35 + (W - 0.7) * (k / 35.0)
                trim_mb.add_box(kx - 0.02, kx + 0.02, by0 + 0.015, by0 + 0.065, zf0 + 0.16, zf0 + 0.94,
                                uv_mode="trim", trim_key="timber")

        # Side walls
        brick_mb.add_box(X0, X0 + 0.34, YF + 0.32, YB - 0.32, zf0, zf1, bevel=0.0, uv_scale=4.0, vcol_fn=wall_weathering)
        brick_mb.add_box(X1 - 0.34, X1, YF + 0.32, YB - 0.32, zf0, zf1, bevel=0.0, uv_scale=4.0, vcol_fn=wall_weathering)

    # Authentic Shanxi Gable Pitched Grey-Tile Roof (z_eave=10.0m, ridge=+2.6m -> 12.6m)
    add_gable_roof(roof_mb, brick_mb, trim_mb, X0, X1, YF, YB, Z_EAVE, ridge_h=2.55, overhang=0.62)

    for mb in (brick_mb, roof_mb, trim_mb, plas_mb, lant_mb, int_mb, glass_mb):
        mb.finalize(parent=root)
    export_glb(os.path.join(OUT_DIR, "W1_02_gujie_3f_hero.glb"))


# =============================================================================
# W1-03: 80-90 年代运城老小区红砖板楼 (6F, 银湖小区/家属院)
# =============================================================================
def build_w1_03_oldres_brick():
    clear_scene()
    root = bpy.data.objects.new("W1_03_oldres_6f_brick_hero", None)
    bpy.context.collection.objects.link(root)

    mat_rbrick = make_pbr_mat("MAT_Yuncheng_RedBrick", "yanhu_wall_redbrick_2k", use_vcol=True, normal_str=1.3)
    mat_plas = make_pbr_mat("MAT_Yuncheng_Plaster", "yanhu_wall_plaster_2k", use_vcol=True, normal_str=1.0)
    mat_trim = make_pbr_mat("MAT_Yuncheng_TrimSheet", "yanhu_trim_sheet_2k", use_vcol=False, normal_str=1.15)
    mat_dark = make_simple_mat("MAT_Dark_Solar_And_Iron", (0.10, 0.16, 0.14), rough=0.58, metal=0.50)
    mat_roof = make_simple_mat("MAT_Roof_Waterproof", (0.22, 0.23, 0.24), rough=0.88, metal=0.0)
    mat_int = make_interior_mat()
    mat_glass = make_glass_mat()

    brick_mb = MeshBuilder("Mesh_RedBrick_Wall", mat_rbrick)
    plas_mb = MeshBuilder("Mesh_Plaster_Base", mat_plas)
    trim_mb = MeshBuilder("Mesh_Architectural_Trim", mat_trim)
    dark_mb = MeshBuilder("Mesh_DarkMetal_Solar", mat_dark)
    roof_mb = MeshBuilder("Mesh_Roof_Deck", mat_roof)
    int_mb = MeshBuilder("Mesh_Interior_Rooms", mat_int)
    glass_mb = MeshBuilder("Mesh_Glass_Panes", mat_glass)

    W, D = 21.6, 10.8   # 6 x 3.6m bays (2 residential units!)
    X0, X1 = -W * 0.5, W * 0.5
    YF, YB = -D * 0.5, D * 0.5
    BAY = 3.6
    Z_PLINTH = 0.95
    FLOOR_H = 3.0
    N_FLOORS = 6
    Z_ROOF = Z_PLINTH + N_FLOORS * FLOOR_H  # 18.95m

    # Inner backup core
    plas_mb.add_box(X0 + 0.45, X1 - 0.45, YF + 0.65, YB - 0.65, 0.0, Z_ROOF, uv_scale=4.0, vcol_fn=wall_weathering)

    # 0.95m Cement Base Plinth (水泥勒脚) + recessed semi-basement vents
    plas_mb.add_box(X0 - 0.04, X1 + 0.04, YF - 0.04, YB + 0.04, 0.0, Z_PLINTH,
                    bevel=0.015, uv_scale=3.6, vcol_fn=wall_weathering)
    trim_mb.add_box(X0 - 0.07, X1 + 0.07, YF - 0.07, YB + 0.07, Z_PLINTH - 0.06, Z_PLINTH + 0.04,
                    bevel=0.012, uv_mode="trim", trim_key="concrete", trim_u_scale=3.6)
    for b in (0, 2, 3, 5):
        vx = X0 + (b + 0.5) * BAY
        dark_mb.add_box(vx - 0.55, vx + 0.55, YF - 0.06, YF + 0.02, 0.25, 0.72, uv_mode="trim", trim_key="iron_dark")

    # 6 Floors of Aged Red Brick
    for fl in range(N_FLOORS):
        zf0 = Z_PLINTH + fl * FLOOR_H
        zf1 = zf0 + FLOOR_H
        fl_num = fl + 1

        # White-grey concrete belt course at 2F & 5F (classic 80s-90s Yuncheng brick slab look!)
        if fl_num in (2, 5):
            trim_mb.add_box(X0 - 0.06, X1 + 0.06, YF - 0.08, YB + 0.06, zf0 - 0.06, zf0 + 0.08,
                            bevel=0.012, uv_mode="trim", trim_key="concrete", trim_u_scale=3.6)

        for b in range(6):
            bx0 = X0 + b * BAY
            bx1 = bx0 + BAY

            if b in (1, 4):
                # Twin Protruding Stairwell Towers (双单元凸出楼梯间, projects 0.55m forward!)
                sy = YF - 0.55
                sx0, sx1 = bx0 + 0.35, bx1 - 0.35
                # Side return fill of red brick
                brick_mb.add_box(bx0, sx0, YF, YF + 0.30, zf0, zf1, uv_scale=4.0, vcol_fn=wall_weathering)
                brick_mb.add_box(sx1, bx1, YF, YF + 0.30, zf0, zf1, uv_scale=4.0, vcol_fn=wall_weathering)
                # Protruding stairwell side cheeks
                brick_mb.add_box(sx0, sx0 + 0.28, sy, YF, zf0, zf1, uv_scale=4.0, vcol_fn=wall_weathering)
                brick_mb.add_box(sx1 - 0.28, sx1, sy, YF, zf0, zf1, uv_scale=4.0, vcol_fn=wall_weathering)

                if fl == 0:
                    # Ground floor recessed iron green-grey unit security door + concrete steps + canopy
                    dx0, dx1 = sx0 + 0.65, sx1 - 0.65
                    build_wall_with_opening(brick_mb, sx0, sx1, sy, sy + 0.28, zf0, zf1, dx0, dx1, zf0, zf0 + 2.30, uv_scale=4.0)
                    dark_mb.add_box(dx0 + 0.04, dx1 - 0.04, sy + 0.24, sy + 0.32, 0.30, zf0 + 2.26, bevel=0.01, uv_mode="trim", trim_key="iron_dark")
                    # Entry concrete steps leading down from plinth
                    trim_mb.add_box(dx0 - 0.35, dx1 + 0.35, sy - 0.78, sy + 0.28, 0.0, 0.30, bevel=0.015, uv_mode="trim", trim_key="concrete")
                    trim_mb.add_box(dx0 - 0.25, dx1 + 0.25, sy - 0.45, sy + 0.28, 0.30, 0.62, bevel=0.015, uv_mode="trim", trim_key="concrete")
                    # Cantilevered concrete unit rain canopy
                    trim_mb.add_box(sx0 - 0.12, sx1 + 0.12, sy - 0.95, sy + 0.08, zf0 + 2.32, zf0 + 2.52,
                                    bevel=0.016, uv_mode="trim", trim_key="concrete")
                else:
                    # Staggered half-landing vertical stairwell window (13 = warm stairwell interior!)
                    wx0, wx1 = sx0 + 0.72, sx1 - 0.72
                    wz0, wz1 = zf0 + 0.55, zf0 + 2.35
                    build_wall_with_opening(brick_mb, sx0, sx1, sy, sy + 0.28, zf0, zf1, wx0, wx1, wz0, wz1, uv_scale=4.0)
                    add_recessed_window_unit(trim_mb, int_mb, glass_mb, wx0, wx1, sy, wz0, wz1,
                                             room_cell=13, depth=0.20, dark_frame=False, add_cage=False, facing=-1)
            else:
                # Residential bays: alternating window bay & cantilevered enclosed old balcony
                if b in (0, 5):
                    wx0, wx1 = bx0 + 0.68, bx1 - 0.68
                    wz0, wz1 = zf0 + 0.88, zf0 + 2.42
                    build_wall_with_opening(brick_mb, bx0, bx1, YF, YF + 0.30, zf0, zf1, wx0, wx1, wz0, wz1, uv_scale=4.0)
                    add_recessed_window_unit(trim_mb, int_mb, glass_mb, wx0, wx1, YF, wz0, wz1,
                                             room_cell=(fl * 5 + b) % 8, depth=0.22, dark_frame=False,
                                             add_cage=(fl_num <= 3), facing=-1)
                    if (fl_num + b) % 2 == 0:
                        ac_x = (bx1 - 0.44) if b == 0 else (bx0 + 0.44)
                        add_ac_unit(trim_mb, dark_mb, ac_x, YF, zf0 + 0.38)
                else:
                    # Center twin cantilevered balconies (bays 2 & 3)
                    dx0, dx1 = bx0 + 0.72, bx1 - 0.72
                    dz0, dz1 = zf0 + 0.16, zf0 + 2.35
                    build_wall_with_opening(brick_mb, bx0, bx1, YF, YF + 0.30, zf0, zf1, dx0, dx1, dz0, dz1, uv_scale=4.0)
                    add_recessed_window_unit(trim_mb, int_mb, glass_mb, dx0, dx1, YF, dz0, dz1,
                                             room_cell=(fl * 3 + b) % 8, depth=0.20, dark_frame=False, add_cage=False, facing=-1)
                    bal_x0, bal_x1 = bx0 + 0.16, bx1 - 0.16
                    bal_y0 = YF - 0.82
                    trim_mb.add_box(bal_x0, bal_x1, bal_y0, YF + 0.04, zf0 - 0.06, zf0 + 0.12,
                                    bevel=0.015, uv_mode="trim", trim_key="concrete")
                    if fl == N_FLOORS - 1:
                        trim_mb.add_box(bal_x0, bal_x1, bal_y0, YF + 0.04, zf1 - 0.12, zf1 + 0.04,
                                        bevel=0.015, uv_mode="trim", trim_key="concrete")
                    pz1 = zf0 + 1.05
                    plas_mb.add_box(bal_x0, bal_x1, bal_y0, bal_y0 + 0.14, zf0 + 0.12, pz1, uv_scale=3.6, vcol_fn=wall_weathering)
                    plas_mb.add_box(bal_x0, bal_x0 + 0.14, bal_y0 + 0.14, YF, zf0 + 0.12, pz1, uv_scale=3.6, vcol_fn=wall_weathering)
                    plas_mb.add_box(bal_x1 - 0.14, bal_x1, bal_y0 + 0.14, YF, zf0 + 0.12, pz1, uv_scale=3.6, vcol_fn=wall_weathering)
                    trim_mb.add_box(bal_x0 - 0.03, bal_x1 + 0.03, bal_y0 - 0.03, bal_y0 + 0.17, pz1, pz1 + 0.06,
                                    bevel=0.01, uv_mode="trim", trim_key="concrete")
                    if (fl_num + b) % 3 != 1:
                        ey = bal_y0 + 0.06
                        ez0, ez1 = pz1 + 0.06, zf1 - 0.08
                        trim_mb.add_box(bal_x0 + 0.04, bal_x1 - 0.04, ey - 0.03, ey + 0.03, ez1 - 0.05, ez1, uv_mode="trim", trim_key="alu_silver")
                        trim_mb.add_box(bal_x0 + 0.04, bal_x1 - 0.04, ey - 0.03, ey + 0.03, ez0, ez0 + 0.05, uv_mode="trim", trim_key="alu_silver")
                        for k in range(5):
                            mx = bal_x0 + 0.06 + (bal_x1 - bal_x0 - 0.12) * (k / 4.0)
                            trim_mb.add_box(mx - 0.022, mx + 0.022, ey - 0.03, ey + 0.03, ez0, ez1, uv_mode="trim", trim_key="alu_silver")
                        glass_mb.add_quad((bal_x0 + 0.06, ey, ez0 + 0.04), (bal_x1 - 0.06, ey, ez0 + 0.04),
                                          (bal_x1 - 0.06, ey, ez1 - 0.04), (bal_x0 + 0.06, ey, ez1 - 0.04), [(0, 0), (1, 0), (1, 1), (0, 1)])
                    else:
                        rz = pz1 + 0.22
                        trim_mb.add_cylinder((bal_x0 + 0.08, bal_y0 + 0.07, rz), (bal_x1 - 0.08, bal_y0 + 0.07, rz), 0.016, 8, trim_key="stainless")

            # Back facade recessed windows
            wx0, wx1 = bx0 + 0.80, bx1 - 0.80
            wz0, wz1 = zf0 + 0.90, zf0 + 2.38
            build_wall_with_opening(brick_mb, bx0, bx1, YB - 0.30, YB, zf0, zf1, wx0, wx1, wz0, wz1, uv_scale=4.0)
            add_recessed_window_unit(trim_mb, int_mb, glass_mb, wx0, wx1, YB, wz0, wz1,
                                     room_cell=(fl * 4 + b + 1) % 8, depth=0.20, dark_frame=False, facing=+1)

        # Side gable walls
        brick_mb.add_box(X0, X0 + 0.34, YF + 0.30, YB - 0.30, zf0, zf1, uv_scale=4.0, vcol_fn=wall_weathering)
        brick_mb.add_box(X1 - 0.34, X1, YF + 0.30, YB - 0.30, zf0, zf1, uv_scale=4.0, vcol_fn=wall_weathering)

    # PVC Downpipes
    for dx in (X0 + 0.16, 0.0, X1 - 0.16):
        py = YF - 0.10
        trim_mb.add_cylinder((dx, py, 0.35), (dx, py, Z_ROOF + 0.15), 0.052, 10, trim_key="pvc")
        for cz in range(2, 19, 2):
            dark_mb.add_cylinder((dx, py, cz), (dx, py, cz + 0.05), 0.062, 8, trim_key="iron_dark")

    # Roof Parapet + Twin Stairwell Penthouses + 3x Signature Yuncheng Solar Water Heaters!
    roof_mb.add_box(X0 + 0.25, X1 - 0.25, YF + 0.25, YB - 0.25, Z_ROOF - 0.15, Z_ROOF + 0.06)
    ph, pw = 1.05, 0.28
    brick_mb.add_box(X0, X1, YF, YF + pw, Z_ROOF, Z_ROOF + ph, uv_scale=4.0, vcol_fn=wall_weathering)
    brick_mb.add_box(X0, X1, YB - pw, YB, Z_ROOF, Z_ROOF + ph, uv_scale=4.0, vcol_fn=wall_weathering)
    brick_mb.add_box(X0, X0 + pw, YF + pw, YB - pw, Z_ROOF, Z_ROOF + ph, uv_scale=4.0, vcol_fn=wall_weathering)
    brick_mb.add_box(X1 - pw, X1, YF + pw, YB - pw, Z_ROOF, Z_ROOF + ph, uv_scale=4.0, vcol_fn=wall_weathering)
    trim_mb.add_box(X0 - 0.08, X1 + 0.08, YF - 0.08, YF + pw + 0.06, Z_ROOF + ph, Z_ROOF + ph + 0.12,
                    bevel=0.016, uv_mode="trim", trim_key="coping", trim_u_scale=3.6)
    trim_mb.add_box(X0 - 0.08, X1 + 0.08, YB - pw - 0.06, YB + 0.08, Z_ROOF + ph, Z_ROOF + ph + 0.12,
                    bevel=0.016, uv_mode="trim", trim_key="coping", trim_u_scale=3.6)
    trim_mb.add_box(X0 - 0.08, X0 + pw + 0.06, YF + pw, YB - pw, Z_ROOF + ph, Z_ROOF + ph + 0.12,
                    bevel=0.016, uv_mode="trim", trim_key="coping", trim_u_scale=3.6)
    trim_mb.add_box(X1 - pw - 0.06, X1 + 0.08, YF + pw, YB - pw, Z_ROOF + ph, Z_ROOF + ph + 0.12,
                    bevel=0.016, uv_mode="trim", trim_key="coping", trim_u_scale=3.6)

    # Twin Stairwell Tower Roof Caps
    for b in (1, 4):
        sx0 = X0 + b * BAY + 0.35
        sx1 = sx0 + BAY - 0.70
        brick_mb.add_box(sx0, sx1, YF - 0.55, YF + 2.8, Z_ROOF, Z_ROOF + 2.45, uv_scale=4.0, vcol_fn=wall_weathering)
        trim_mb.add_box(sx0 - 0.14, sx1 + 0.14, YF - 0.68, YF + 2.94, Z_ROOF + 2.45, Z_ROOF + 2.62,
                        bevel=0.016, uv_mode="trim", trim_key="coping")

    # 3x Rooftop Vacuum-Tube Solar Water Heaters (classic Yuncheng residential skyline!)
    for sx in (-8.2, -0.4, 8.2):
        add_solar_water_heater(trim_mb, dark_mb, sx, -1.8, Z_ROOF + 0.06)

    for mb in (brick_mb, plas_mb, trim_mb, dark_mb, roof_mb, int_mb, glass_mb):
        mb.finalize(parent=root)
    export_glb(os.path.join(OUT_DIR, "W1_03_oldres_6f_brick_hero.glb"))


# =============================================================================
# W1-04: 90-00 年代平改坡老小区板楼 (5F 米白瓷砖 + 砖红腰线 + 朱红四坡瓦顶)
# =============================================================================
def build_w1_04_oldres_pitched():
    clear_scene()
    root = bpy.data.objects.new("W1_04_oldres_5f_pitched_hero", None)
    bpy.context.collection.objects.link(root)

    mat_tile = make_pbr_mat("MAT_Yuncheng_CeramicTile", "yanhu_wall_tile_2k", use_vcol=True, normal_str=1.25)
    # Terracotta-red decorative ceramic tile accent band (tinted from our crisp 2K strip tile!)
    mat_accent = make_pbr_mat("MAT_Yuncheng_RedTileAccent", "yanhu_wall_tile_2k", use_vcol=True,
                              tint=(0.76, 0.34, 0.28), normal_str=1.25)
    mat_granite = make_pbr_mat("MAT_Yuncheng_GranitePlinth", "yanhu_wall_granite_2k", use_vcol=True,
                               normal_str=1.2, bright_boost=1.18)
    mat_rroof = make_pbr_mat("MAT_Pinggaipo_RedRoofTile", "yanhu_roof_redtile_2k", use_vcol=False, normal_str=1.35)
    mat_plas = make_pbr_mat("MAT_Yuncheng_Plaster", "yanhu_wall_plaster_2k", use_vcol=True, normal_str=1.0)
    mat_trim = make_pbr_mat("MAT_Yuncheng_TrimSheet", "yanhu_trim_sheet_2k", use_vcol=False, normal_str=1.15)
    mat_dark = make_simple_mat("MAT_Dark_Metal", (0.12, 0.14, 0.16), rough=0.56, metal=0.52)
    mat_int = make_interior_mat()
    mat_glass = make_glass_mat()

    tile_mb = MeshBuilder("Mesh_CreamTile_Wall", mat_tile)
    acc_mb = MeshBuilder("Mesh_RedTile_Accent", mat_accent)
    gran_mb = MeshBuilder("Mesh_SemiBasement_Plinth", mat_granite)
    roof_mb = MeshBuilder("Mesh_RedTile_HipRoof", mat_rroof)
    plas_mb = MeshBuilder("Mesh_Concrete_Plaster", mat_plas)
    trim_mb = MeshBuilder("Mesh_Architectural_Trim", mat_trim)
    dark_mb = MeshBuilder("Mesh_DarkMetal", mat_dark)
    int_mb = MeshBuilder("Mesh_Interior_Rooms", mat_int)
    glass_mb = MeshBuilder("Mesh_Glass_Panes", mat_glass)

    W, D = 21.6, 10.8
    X0, X1 = -W * 0.5, W * 0.5
    YF, YB = -D * 0.5, D * 0.5
    BAY = 3.6
    Z_PLINTH = 1.10
    FLOOR_H = 3.0
    N_FLOORS = 5
    Z_EAVE = Z_PLINTH + N_FLOORS * FLOOR_H  # 16.10m

    # Inner backup core
    plas_mb.add_box(X0 + 0.45, X1 - 0.45, YF + 0.65, YB - 0.65, 0.0, Z_EAVE, uv_scale=4.0, vcol_fn=wall_weathering)

    # 1.1m Grey Granite Semi-Basement Plinth
    gran_mb.add_box(X0 - 0.05, X1 + 0.05, YF - 0.05, YB + 0.05, 0.0, Z_PLINTH,
                    bevel=0.018, uv_scale=3.6, vcol_fn=wall_weathering)
    trim_mb.add_box(X0 - 0.08, X1 + 0.08, YF - 0.08, YB + 0.08, Z_PLINTH - 0.05, Z_PLINTH + 0.06,
                    bevel=0.014, uv_mode="trim", trim_key="concrete", trim_u_scale=3.6)

    for fl in range(N_FLOORS):
        zf0 = Z_PLINTH + fl * FLOOR_H
        zf1 = zf0 + FLOOR_H
        fl_num = fl + 1

        # Terracotta-red horizontal decorative tile accent bands at 1F/2F & 5F (signature Pinggaipo!)
        if fl_num in (2, 5):
            acc_mb.add_box(X0 - 0.03, X1 + 0.03, YF - 0.04, YB + 0.04, zf0 - 0.02, zf0 + 0.34,
                           uv_scale=4.0, vcol_fn=wall_weathering)

        for b in range(6):
            bx0 = X0 + b * BAY
            bx1 = bx0 + BAY

            if b in (1, 4):
                # Twin Unit Entrance & Vertical Stairwell Window Bays
                if fl == 0:
                    dx0, dx1 = bx0 + 0.92, bx1 - 0.92
                    build_wall_with_opening(tile_mb, bx0, bx1, YF, YF + 0.30, zf0, zf1, dx0, dx1, zf0, zf0 + 2.35, uv_scale=4.0)
                    dark_mb.add_box(dx0 + 0.04, dx1 - 0.04, YF + 0.24, YF + 0.32, 0.45, zf0 + 2.30, bevel=0.01, uv_mode="trim", trim_key="acp_dark")
                    # Raised entrance concrete steps & cantilevered canopy
                    trim_mb.add_box(dx0 - 0.35, dx1 + 0.35, YF - 0.95, YF + 0.25, 0.0, 0.38, bevel=0.015, uv_mode="trim", trim_key="concrete")
                    trim_mb.add_box(dx0 - 0.28, dx1 + 0.28, YF - 0.62, YF + 0.25, 0.38, 0.76, bevel=0.015, uv_mode="trim", trim_key="concrete")
                    trim_mb.add_box(dx0 - 0.22, dx1 + 0.22, YF - 0.30, YF + 0.25, 0.76, Z_PLINTH, bevel=0.015, uv_mode="trim", trim_key="concrete")
                    trim_mb.add_box(bx0 + 0.42, bx1 - 0.42, YF - 0.88, YF + 0.06, zf0 + 2.38, zf0 + 2.58,
                                    bevel=0.015, uv_mode="trim", trim_key="concrete")
                else:
                    wx0, wx1 = bx0 + 1.05, bx1 - 1.05
                    wz0, wz1 = zf0 + 0.48, zf0 + 2.42
                    build_wall_with_opening(tile_mb, bx0, bx1, YF, YF + 0.30, zf0, zf1, wx0, wx1, wz0, wz1, uv_scale=4.0)
                    add_recessed_window_unit(trim_mb, int_mb, glass_mb, wx0, wx1, YF, wz0, wz1,
                                             room_cell=13, depth=0.22, dark_frame=True, facing=-1)
            elif b in (0, 5):
                # Outer Window Bays
                wx0, wx1 = bx0 + 0.68, bx1 - 0.68
                wz0, wz1 = zf0 + 0.90, zf0 + 2.46
                build_wall_with_opening(tile_mb, bx0, bx1, YF, YF + 0.30, zf0, zf1, wx0, wx1, wz0, wz1, uv_scale=4.0)
                add_recessed_window_unit(trim_mb, int_mb, glass_mb, wx0, wx1, YF, wz0, wz1,
                                         room_cell=(fl * 4 + b + 2) % 8, depth=0.22, dark_frame=True,
                                         add_cage=(fl_num <= 3), facing=-1)
                if (fl_num + b) % 2 == 1:
                    ac_x = (bx1 - 0.44) if b == 0 else (bx0 + 0.44)
                    add_ac_unit(trim_mb, dark_mb, ac_x, YF, zf0 + 0.42)
            else:
                # Center Twin Balconies (bays 2 & 3) with terracotta-red parapet stripe
                dx0, dx1 = bx0 + 0.72, bx1 - 0.72
                dz0, dz1 = zf0 + 0.16, zf0 + 2.38
                build_wall_with_opening(tile_mb, bx0, bx1, YF, YF + 0.30, zf0, zf1, dx0, dx1, dz0, dz1, uv_scale=4.0)
                add_recessed_window_unit(trim_mb, int_mb, glass_mb, dx0, dx1, YF, dz0, dz1,
                                         room_cell=(fl * 3 + b + 1) % 8, depth=0.20, dark_frame=True, facing=-1)
                bal_x0, bal_x1 = bx0 + 0.16, bx1 - 0.16
                bal_y0 = YF - 0.72
                trim_mb.add_box(bal_x0, bal_x1, bal_y0, YF + 0.04, zf0 - 0.06, zf0 + 0.12,
                                bevel=0.015, uv_mode="trim", trim_key="concrete")
                pz1 = zf0 + 1.06
                tile_mb.add_box(bal_x0, bal_x1, bal_y0, bal_y0 + 0.14, zf0 + 0.12, pz1 - 0.22, uv_scale=4.0, vcol_fn=wall_weathering)
                acc_mb.add_box(bal_x0, bal_x1, bal_y0 - 0.01, bal_y0 + 0.14, pz1 - 0.22, pz1, uv_scale=4.0, vcol_fn=wall_weathering)
                tile_mb.add_box(bal_x0, bal_x0 + 0.14, bal_y0 + 0.14, YF, zf0 + 0.12, pz1, uv_scale=4.0, vcol_fn=wall_weathering)
                tile_mb.add_box(bal_x1 - 0.14, bal_x1, bal_y0 + 0.14, YF, zf0 + 0.12, pz1, uv_scale=4.0, vcol_fn=wall_weathering)
                trim_mb.add_box(bal_x0 - 0.03, bal_x1 + 0.03, bal_y0 - 0.03, bal_y0 + 0.17, pz1, pz1 + 0.06,
                                bevel=0.01, uv_mode="trim", trim_key="concrete")
                if (fl_num + b) % 3 != 0:
                    ey = bal_y0 + 0.06
                    ez0, ez1 = pz1 + 0.06, zf1 - 0.08
                    fk = "alu_dark" if (fl_num + b) % 2 == 0 else "alu_silver"
                    trim_mb.add_box(bal_x0 + 0.04, bal_x1 - 0.04, ey - 0.03, ey + 0.03, ez1 - 0.05, ez1, uv_mode="trim", trim_key=fk)
                    trim_mb.add_box(bal_x0 + 0.04, bal_x1 - 0.04, ey - 0.03, ey + 0.03, ez0, ez0 + 0.05, uv_mode="trim", trim_key=fk)
                    for k in range(5):
                        mx = bal_x0 + 0.06 + (bal_x1 - bal_x0 - 0.12) * (k / 4.0)
                        trim_mb.add_box(mx - 0.022, mx + 0.022, ey - 0.03, ey + 0.03, ez0, ez1, uv_mode="trim", trim_key=fk)
                    glass_mb.add_quad((bal_x0 + 0.06, ey, ez0 + 0.04), (bal_x1 - 0.06, ey, ez0 + 0.04),
                                      (bal_x1 - 0.06, ey, ez1 - 0.04), (bal_x0 + 0.06, ey, ez1 - 0.04), [(0, 0), (1, 0), (1, 1), (0, 1)])
                else:
                    rz = pz1 + 0.22
                    trim_mb.add_cylinder((bal_x0 + 0.08, bal_y0 + 0.07, rz), (bal_x1 - 0.08, bal_y0 + 0.07, rz), 0.016, 8, trim_key="stainless")

            # Back facade
            wx0, wx1 = bx0 + 0.80, bx1 - 0.80
            wz0, wz1 = zf0 + 0.90, zf0 + 2.38
            build_wall_with_opening(tile_mb, bx0, bx1, YB - 0.30, YB, zf0, zf1, wx0, wx1, wz0, wz1, uv_scale=4.0)
            add_recessed_window_unit(trim_mb, int_mb, glass_mb, wx0, wx1, YB, wz0, wz1,
                                     room_cell=(fl * 4 + b + 3) % 8, depth=0.20, dark_frame=True, facing=+1)

        # Side walls
        tile_mb.add_box(X0, X0 + 0.32, YF + 0.30, YB - 0.30, zf0, zf1, uv_scale=4.0, vcol_fn=wall_weathering)
        tile_mb.add_box(X1 - 0.32, X1, YF + 0.30, YB - 0.30, zf0, zf1, uv_scale=4.0, vcol_fn=wall_weathering)

    # PVC Downpipes
    for dx in (X0 + 0.16, 0.0, X1 - 0.16):
        py = YF - 0.10
        trim_mb.add_cylinder((dx, py, 0.35), (dx, py, Z_EAVE - 0.15), 0.052, 10, trim_key="pvc")
        for cz in range(2, 16, 2):
            dark_mb.add_cylinder((dx, py, cz), (dx, py, cz + 0.05), 0.062, 8, trim_key="iron_dark")

    # Authentic 4-Slope Terracotta-Red Hip Roof + 2 Dormers (平改坡朱红四坡瓦顶)
    add_hip_roof_with_dormers(roof_mb, trim_mb, plas_mb, X0, X1, YF, YB, Z_EAVE, ridge_h=3.15, overhang=0.58)

    for mb in (tile_mb, acc_mb, gran_mb, roof_mb, plas_mb, trim_mb, dark_mb, int_mb, glass_mb):
        mb.finalize(parent=root)
    export_glb(os.path.join(OUT_DIR, "W1_04_oldres_5f_pitched_hero.glb"))


if __name__ == "__main__":
    build_w1_02_gujie()
    build_w1_03_oldres_brick()
    build_w1_04_oldres_pitched()
    print("ALL 3 REMAINING WAVE-1 AAA HERO MASTERS EXPORTED!")
