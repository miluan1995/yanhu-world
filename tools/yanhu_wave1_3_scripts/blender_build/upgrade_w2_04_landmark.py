#!/usr/bin/env python3
"""
AAA Landmark Upgrade for W2_04_saltlake_cultural_pavilion_hero.glb (运城盐湖/河东重檐歇山文旅地标阁楼 v2)
Upgrades over v1:
  - True multi-segment sweeping concave Chinese roofs (举折弧面) with dramatic 4-corner upturned flying eaves (飞檐起翘)
  - Real 4 diagonal hip ridges (垂脊), upturned corner ridge beasts, sculpted main ridge (正脊),
    curved dragon-head finials (鸱吻), and multi-tiered gilded lotus spire (鎏金宝顶)
  - Real 3-tier Dougong bracket sets (斗拱) & exposed timber rafters under BOTH 1F & 2F eaves
  - Genuine round cylindrical vermilion lacquer columns (14-seg cylinders) on sculpted stone drum bases (石鼓柱础)
  - Open carved 2F veranda balustrade (透空朱红雕花栏杆) instead of a solid box band
  - Ornate gold-framed lacquered plaques (金边匾额) on 1F & 2F + octagonal palace lanterns with gold caps & tassels
  - Grand bluestone terrace with carved central imperial ramp (御路) & stone-orb balustrade posts (望柱)
"""
import math
import os
import sys
import bpy
import bmesh
from mathutils import Vector, Matrix

sys.path.insert(0, "/working_dir/c_3404746444e6f863/artifacts/file_generation/ttl=63d/intermediate")
import build_yanhu_wave2_heroes as w2

MODEL_OUT = "/working_dir/c_3404746444e6f863/artifacts/file_generation/ttl=63d/intermediate/yanhu-world/app/public/models/wave2/W2_04_saltlake_cultural_pavilion_hero.glb"


def add_cylinder(mb, cx, cy, z0, z1, r_bot, r_top=None, segs=14):
    if r_top is None:
        r_top = r_bot
    h = z1 - z0
    if h <= 1e-4:
        return
    mat = Matrix.Translation((cx, cy, (z0 + z1) * 0.5))
    res = bmesh.ops.create_cone(
        mb.bm, cap_ends=True, cap_tris=False, segments=segs,
        radius1=r_bot, radius2=r_top, depth=h, matrix=mat
    )
    verts = res["verts"]
    faces = list({f for v in verts for f in v.link_faces})
    for f in faces:
        f.normal_update()
        f.smooth = True
        for l in f.loops:
            co = l.vert.co
            ang = math.atan2(co.y - cy, co.x - cx)
            u = (ang / (2 * math.pi) + 0.5) * (2 * math.pi * r_bot / mb.tile_m)
            v = co.z / mb.tile_m
            l[mb.uv_layer].uv = (u, v)
            l[mb.col_layer] = w2.wall_weathering(co, f.normal)


def add_sphere(mb, cx, cy, cz, r, segs=10, rings=6):
    mat = Matrix.Translation((cx, cy, cz))
    res = bmesh.ops.create_uvsphere(mb.bm, u_segments=segs, v_segments=rings, radius=r, matrix=mat)
    verts = res["verts"]
    faces = list({f for v in verts for f in v.link_faces})
    for f in faces:
        f.normal_update()
        f.smooth = True
        for l in f.loops:
            co = l.vert.co
            l[mb.uv_layer].uv = (co.x / mb.tile_m, co.z / mb.tile_m)
            l[mb.col_layer] = w2.wall_weathering(co, f.normal)


def add_curved_chinese_roof(mb_tile, mb_wood, mb_gold,
                            hw_bot, hd_bot, hw_top, hd_top,
                            z_bot, z_top, corner_lift=0.72, corner_flare=0.65,
                            n_u=10, n_v=6, thickness=0.22):
    """
    Build a sweeping concave Chinese hip-and-gable roof with dramatic 4-corner upturned flying eaves,
    underside dark-timber soffit, 4 curved diagonal hip ridges (垂脊), and corner ridge beasts.
    """
    def roof_pt(side, s, t):
        # s in [-1, 1] along horizontal span, t in [0, 1] from eave edge (0) to ridge/top (1)
        # Concave sweep (举折)
        curve_z = z_bot + (z_top - z_bot) * (0.42 * t + 0.58 * (t ** 1.85))
        # Corner flying eave upturn & outward flare strongest at |s|->1, t->0
        edge_s = abs(s) ** 2.6
        eave_t = (1.0 - t) ** 1.8
        lift = corner_lift * edge_s * eave_t
        flare = corner_flare * edge_s * eave_t

        hw = hw_bot + (hw_top - hw_bot) * (t ** 0.92) + flare
        hd = hd_bot + (hd_top - hd_bot) * (t ** 0.92) + flare
        z = curve_z + lift
        if side == 'S':
            return Vector((s * hw, -hd, z))
        elif side == 'N':
            return Vector((-s * hw, hd, z))
        elif side == 'E':
            return Vector((hw, s * hd, z))
        else:
            return Vector((-hw, -s * hd, z))

    for side in ('S', 'N', 'E', 'W'):
        grid_top = []
        grid_bot = []
        for j in range(n_v + 1):
            t = j / n_v
            row_t, row_b = [], []
            for i in range(n_u + 1):
                s = -1.0 + 2.0 * (i / n_u)
                p = roof_pt(side, s, t)
                row_t.append(mb_tile.bm.verts.new(p))
                row_b.append(mb_wood.bm.verts.new(p - Vector((0, 0, thickness))))
            grid_top.append(row_t)
            grid_bot.append(row_b)

        for j in range(n_v):
            for i in range(n_u):
                f_t = mb_tile.bm.faces.new((grid_top[j][i], grid_top[j][i + 1], grid_top[j + 1][i + 1], grid_top[j + 1][i]))
                f_t.normal_update()
                for l in f_t.loops:
                    co = l.vert.co
                    if side in ('S', 'N'):
                        u, v = co.x / mb_tile.tile_m, (co.y + co.z) / mb_tile.tile_m
                    else:
                        u, v = co.y / mb_tile.tile_m, (co.x + co.z) / mb_tile.tile_m
                    l[mb_tile.uv_layer].uv = (u, v)
                    l[mb_tile.col_layer] = w2.wall_weathering(co, f_t.normal)

                f_b = mb_wood.bm.faces.new((grid_bot[j][i], grid_bot[j + 1][i], grid_bot[j + 1][i + 1], grid_bot[j][i + 1]))
                f_b.normal_update()
                for l in f_b.loops:
                    co = l.vert.co
                    l[mb_wood.uv_layer].uv = (co.x / mb_wood.tile_m, co.y / mb_wood.tile_m)
                    l[mb_wood.col_layer] = (0.72, 0.72, 0.70, 1.0)

        # Eave edge fascia strip along t=0
        for i in range(n_u):
            p0 = roof_pt(side, -1.0 + 2.0 * (i / n_u), 0.0)
            p1 = roof_pt(side, -1.0 + 2.0 * ((i + 1) / n_u), 0.0)
            v0 = mb_wood.bm.verts.new(p0)
            v1 = mb_wood.bm.verts.new(p1)
            v2 = mb_wood.bm.verts.new(p1 - Vector((0, 0, thickness)))
            v3 = mb_wood.bm.verts.new(p0 - Vector((0, 0, thickness)))
            ff = mb_wood.bm.faces.new((v0, v3, v2, v1))
            ff.normal_update()
            for l in ff.loops:
                co = l.vert.co
                l[mb_wood.uv_layer].uv = (co.x / 2.0, co.z / 2.0)
                l[mb_wood.col_layer] = (0.85, 0.84, 0.82, 1.0)

    # 4 Sweeping Diagonal Hip Ridges (垂脊) + upturned corner beasts (仙人走兽)
    for sx in (-1, 1):
        for sy in (-1, 1):
            for k in range(n_v):
                t0 = k / n_v
                t1 = (k + 1) / n_v
                tm = 0.5 * (t0 + t1)
                # Diagonal corner point from 'S' or 'N' side at s = sx (or -sx for N)
                side = 'S' if sy == -1 else 'N'
                s_val = sx if side == 'S' else -sx
                p0 = roof_pt(side, s_val, t0)
                p1 = roof_pt(side, s_val, t1)
                dvec = p1 - p0
                seg_len = dvec.length + 0.06
                pm = 0.5 * (p0 + p1) + Vector((0, 0, 0.10))
                # Build smoothly pitched 3D ridge bar aligned along dvec
                horiz = max(math.hypot(dvec.x, dvec.y), 1e-4)
                yaw = math.atan2(dvec.y, dvec.x)
                pitch = -math.atan2(dvec.z, horiz)
                mat_r = (Matrix.Translation(pm) @ Matrix.Rotation(yaw, 4, 'Z')
                         @ Matrix.Rotation(pitch, 4, 'Y') @ Matrix.Diagonal((seg_len, 0.24, 0.22, 1.0)))
                res_r = bmesh.ops.create_cube(mb_wood.bm, size=1.0, matrix=mat_r)
                for f_r in {f for v in res_r["verts"] for f in v.link_faces}:
                    f_r.normal_update()
                    for l_r in f_r.loops:
                        co = l_r.vert.co
                        l_r[mb_wood.uv_layer].uv = (co.x / 2.0, co.z / 2.0)
                        l_r[mb_wood.col_layer] = w2.wall_weathering(co, f_r.normal)
            # Corner upturned finial / ridge beasts at t=0.04 and t=0.14
            side = 'S' if sy == -1 else 'N'
            s_val = sx if side == 'S' else -sx
            tip = roof_pt(side, s_val, 0.02)
            mb_gold.add_box(tip.x, tip.y, tip.z + 0.28, 0.24, 0.24, 0.42, bevel=0.02)
            mb_wood.add_box(tip.x * 0.96, tip.y * 0.96, tip.z + 0.16, 0.18, 0.18, 0.24, bevel=0.015)

    # Top cap deck (closes underside of upper ridge cleanly)
    mb_tile.add_box(0, 0, z_top - 0.06, hw_top * 2.0 + 0.2, hd_top * 2.0 + 0.2, 0.18, bevel=0.02)


def add_dougong_ring(mb_wood, mb_red, mb_gold, hw, hd, z_beam, step_x=1.45, step_y=1.45):
    """Add authentic 3-tier Chinese Dougong (斗拱) bracket sets under an eave ring."""
    # South & North faces
    nx = max(4, int(round((hw * 2.0) / step_x)))
    for i in range(nx + 1):
        x = -hw + (2.0 * hw) * (i / nx)
        for sy in (-1, 1):
            y = sy * hd
            # Tier 1: 坐斗 (cap block)
            mb_wood.add_box(x, y, z_beam + 0.10, 0.34, 0.34, 0.16, bevel=0.012)
            # Tier 2: 翘昂 (cantilever bracket arm)
            mb_red.add_box(x, y + sy * 0.18, z_beam + 0.26, 0.44, 0.56, 0.14, bevel=0.012)
            # Tier 3: 撩檐枋承托 (outer eave support)
            mb_wood.add_box(x, y + sy * 0.36, z_beam + 0.40, 0.52, 0.72, 0.14, bevel=0.012)
            mb_gold.add_box(x, y + sy * 0.70, z_beam + 0.40, 0.14, 0.08, 0.10, bevel=0.008)

    # East & West faces
    ny = max(3, int(round((hd * 2.0) / step_y)))
    for j in range(1, ny):
        y = -hd + (2.0 * hd) * (j / ny)
        for sx in (-1, 1):
            x = sx * hw
            mb_wood.add_box(x, y, z_beam + 0.10, 0.34, 0.34, 0.16, bevel=0.012)
            mb_red.add_box(x + sx * 0.18, y, z_beam + 0.26, 0.56, 0.44, 0.14, bevel=0.012)
            mb_wood.add_box(x + sx * 0.36, y, z_beam + 0.40, 0.72, 0.52, 0.14, bevel=0.012)
            mb_gold.add_box(x + sx * 0.70, y, z_beam + 0.40, 0.08, 0.14, 0.10, bevel=0.008)


def add_palace_lantern(mb_lantern, mb_gold, mb_red, cx, cy, z_top):
    """Sculpted octagonal glowing Chinese palace lantern with gold top/bottom caps & red tassel."""
    # Hanging rod
    mb_gold.add_box(cx, cy, z_top - 0.16, 0.04, 0.04, 0.32, bevel=0.004)
    # Top gold cap
    add_cylinder(mb_gold, cx, cy, z_top - 0.36, z_top - 0.28, 0.22, 0.14, segs=8)
    # Glowing red lantern body
    add_cylinder(mb_lantern, cx, cy, z_top - 0.84, z_top - 0.36, 0.21, 0.21, segs=8)
    # Bottom gold cap
    add_cylinder(mb_gold, cx, cy, z_top - 0.92, z_top - 0.84, 0.14, 0.22, segs=8)
    # Red silk tassel
    add_cylinder(mb_red, cx, cy, z_top - 1.18, z_top - 0.92, 0.045, 0.025, segs=6)


def build_w2_04_landmark_v2():
    w2.clear_scene()
    m_brick = w2.load_pbr_material("W2_04_QingBrick", "yanhu_wall_qingbrick_2k", normal_strength=1.28, rough_scale=0.95)
    m_tile = w2.load_pbr_material("W2_04_GrayTile", "yanhu_roof_graytile_2k", normal_strength=1.32, rough_scale=0.84)
    m_gran = w2.load_pbr_material("W2_04_Bluestone", "yanhu_wall_granite_2k", normal_strength=1.25, bright_boost=1.06, rough_scale=0.88)
    m_trim = w2.load_pbr_material("W2_04_Trim", "yanhu_trim_sheet_2k")
    m_glass = w2.make_glass_mat("W2_04_Glass", tint=(0.82, 0.76, 0.66), alpha=0.15, rough=0.03)
    m_int = w2.make_interior_mat("W2_04_Int", emit_strength=2.8)
    m_red = w2.load_pbr_material("W2_04_Vermilion", "yanhu_timber_vermilion_2k", normal_strength=0.95)
    m_wood = w2.load_pbr_material("W2_04_DarkWood", "yanhu_timber_dark_2k", normal_strength=1.10)
    m_lantern = w2.make_solid_mat("W2_04_Lantern", (0.92, 0.18, 0.06), rough=0.32, emit=2.2)
    # Brushed antique imperial bronze-gold (rough=0.34 so it glints without blowing out in WebGL!)
    m_gold = w2.make_solid_mat("W2_04_GoldFinial", (0.76, 0.56, 0.18), rough=0.34, metal=0.82)

    mb_brick = w2.MeshBuilder("Mesh_QingBrick", m_brick, tile_m=3.0)
    mb_tile = w2.MeshBuilder("Mesh_GrayTileRoof", m_tile, tile_m=2.4)
    mb_stone = w2.MeshBuilder("Mesh_BluestoneTerrace", m_gran, tile_m=3.0)
    mb_trim = w2.MeshBuilder("Mesh_Trim", m_trim, tile_m=2.5)
    mb_glass = w2.MeshBuilder("Mesh_Glass", m_glass, tile_m=2.0)
    mb_int = w2.MeshBuilder("Mesh_Interior", m_int, tile_m=2.0)
    mb_red = w2.MeshBuilder("Mesh_VermilionTimber", m_red, tile_m=2.0)
    mb_wood = w2.MeshBuilder("Mesh_DarkTimber", m_wood, tile_m=2.0)
    mb_lantern = w2.MeshBuilder("Mesh_Lanterns", m_lantern, tile_m=1.0)
    mb_gold = w2.MeshBuilder("Mesh_FinialGold", m_gold, tile_m=1.0)

    # 1. Grand Bluestone Sumpter Terrace (须弥座台基) + Imperial Ramp (御路) + Stone-Orb Balustrade (望柱)
    TW, TD, TH = 19.6, 13.8, 1.35
    mb_stone.add_box(0, 0, 0.20, TW + 0.44, TD + 0.44, 0.40, bevel=0.025)
    mb_stone.add_box(0, 0, TH * 0.5 + 0.12, TW, TD, TH - 0.16, bevel=0.02)
    mb_stone.add_box(0, 0, TH + 0.06, TW + 0.34, TD + 0.34, 0.14, bevel=0.022)

    # Grand 6-step front staircase split by a carved sloped imperial stone ramp (御路)
    for si in range(6):
        sh = TH * (1.0 - si * 0.16)
        sy_pos = -TD * 0.5 - 0.32 - si * 0.36
        mb_stone.add_box(-2.2, sy_pos, sh * 0.5, 2.3, 0.40, sh, bevel=0.015)
        mb_stone.add_box(2.2, sy_pos, sh * 0.5, 2.3, 0.40, sh, bevel=0.015)
    # Central sloped imperial relief slab (御路石雕) flush with stairs (high at -TD/2, low at -TD/2-2.2)
    mb_stone.add_box(0.0, -TD * 0.5 - 1.15, TH * 0.50, 2.0, 2.35, 0.26, rot_x=math.radians(26), bevel=0.02)
    # Solid stepped pedestal under imperial ramp so zero gap
    mb_stone.add_box(0.0, -TD * 0.5 - 0.65, TH * 0.36, 1.96, 1.25, TH * 0.72, bevel=0.015)
    # Cheek walls flanking stairs (sloping down cleanly from terrace to ground)
    for sx in (-3.45, 3.45):
        mb_stone.add_box(sx, -TD * 0.5 - 0.65, TH * 0.46, 0.30, 1.30, TH * 0.92, bevel=0.018)
        mb_stone.add_box(sx, -TD * 0.5 - 1.65, TH * 0.26, 0.30, 1.10, TH * 0.52, bevel=0.018)
        mb_stone.add_box(sx, -TD * 0.5 - 2.32, 0.48, 0.38, 0.38, 0.96, bevel=0.02)
        add_sphere(mb_stone, sx, -TD * 0.5 - 2.32, 1.06, 0.16)

    # Perimeter bluestone balustrade with carved panels & stone-orb posts (望柱)
    for bx in (-9.4, -7.4, -5.4, -3.45, 3.45, 5.4, 7.4, 9.4):
        mb_stone.add_box(bx, -TD * 0.5 + 0.22, TH + 0.52, 0.24, 0.24, 0.92, bevel=0.015)
        add_sphere(mb_stone, bx, -TD * 0.5 + 0.22, TH + 1.06, 0.13)
    for cx_r in (-6.42, 6.42):
        mb_stone.add_box(cx_r, -TD * 0.5 + 0.22, TH + 0.86, 6.0, 0.14, 0.14, bevel=0.012)
        mb_stone.add_box(cx_r, -TD * 0.5 + 0.22, TH + 0.46, 5.8, 0.08, 0.56, bevel=0.01)
    for sx in (-1, 1):
        px = sx * (TW * 0.5 - 0.22)
        for by in (-6.6, -4.4, -2.2, 0.0, 2.2, 4.4, 6.6):
            mb_stone.add_box(px, by, TH + 0.52, 0.24, 0.24, 0.92, bevel=0.015)
            add_sphere(mb_stone, px, by, TH + 1.06, 0.13)
        mb_stone.add_box(px, 0.0, TH + 0.86, 0.14, TD - 0.44, 0.14, bevel=0.012)
        mb_stone.add_box(px, 0.0, TH + 0.46, 0.08, TD - 0.60, 0.56, bevel=0.01)

    # 2. 1F Perforated Jinnan Grey-Brick Main Hall + Warm Lit Lattice Openings
    W1, D1, H1 = 14.4, 8.6, 4.8
    ops1 = [(-4.8, TH + 2.1, 3.2, 3.3), (0.0, TH + 2.1, 3.6, 3.4), (4.8, TH + 2.1, 3.2, 3.3)]
    ops1_side = [(0.0, TH + 2.15, 3.2, 2.7)]
    w2.add_perforated_wall(mb_brick, -W1 * 0.5, W1 * 0.5, TH, TH + H1, -D1 * 0.5, 0.36, 'S', ops1)
    w2.add_perforated_wall(mb_brick, -W1 * 0.5, W1 * 0.5, TH, TH + H1, D1 * 0.5, 0.36, 'N', ops1)
    w2.add_perforated_wall(mb_brick, -D1 * 0.5, D1 * 0.5, TH, TH + H1, W1 * 0.5, 0.36, 'E', ops1_side)
    w2.add_perforated_wall(mb_brick, -D1 * 0.5, D1 * 0.5, TH, TH + H1, -W1 * 0.5, 0.36, 'W', ops1_side)
    mb_wood.add_box(0, 0, TH + H1 * 0.5, W1 - 1.2, D1 - 1.2, H1 - 0.2, bevel=0.0)

    for wx, wz, ww, wh in ops1:
        w2.add_recessed_window(mb_trim, mb_glass, mb_int, wx, -D1 * 0.5, wz, ww, wh, 'S', depth=0.28, mullions=4, frame_band=(0.88, 0.99))
        w2.add_recessed_window(mb_trim, mb_glass, mb_int, wx, D1 * 0.5, wz, ww, wh, 'N', depth=0.28, mullions=4, frame_band=(0.88, 0.99))
    w2.add_recessed_window(mb_trim, mb_glass, mb_int, W1 * 0.5, 0.0, TH + 2.15, 3.2, 2.7, 'E', depth=0.28, mullions=4, frame_band=(0.88, 0.99))
    w2.add_recessed_window(mb_trim, mb_glass, mb_int, -W1 * 0.5, 0.0, TH + 2.15, 3.2, 2.7, 'W', depth=0.28, mullions=4, frame_band=(0.88, 0.99))

    # 3. Genuine Round Cylindrical Vermilion Colonnade (圆柱) + Sculpted Stone Drum Bases (石鼓柱础) + Architraves + Palace Lanterns
    col_xs = [-7.8, -4.68, -1.65, 1.65, 4.68, 7.8]
    for cx in col_xs:
        for sy_s in (-1, 1):
            cy = sy_s * 5.25
            # Stepped square plinth + round stone drum base
            mb_stone.add_box(cx, cy, TH + 0.10, 0.64, 0.64, 0.20, bevel=0.02)
            add_cylinder(mb_stone, cx, cy, TH + 0.20, TH + 0.42, 0.29, 0.25, segs=12)
            # Round cylindrical vermilion column
            add_cylinder(mb_red, cx, cy, TH + 0.42, TH + H1 - 0.15, 0.22, 0.205, segs=14)
            # Decorative gold collar ring near top of column
            add_cylinder(mb_gold, cx, cy, TH + H1 - 0.48, TH + H1 - 0.36, 0.225, 0.225, segs=14)
            # Sculpted Palace Lanterns hanging along front porch
            if sy_s == -1 and abs(cx) < 7.0:
                add_palace_lantern(mb_lantern, mb_gold, mb_red, cx, cy - 0.46, TH + H1 - 0.30)
    for cy in (-1.75, 1.75):
        for sx in (-1, 1):
            cx = sx * 7.8
            mb_stone.add_box(cx, cy, TH + 0.10, 0.64, 0.64, 0.20, bevel=0.02)
            add_cylinder(mb_stone, cx, cy, TH + 0.20, TH + 0.42, 0.29, 0.25, segs=12)
            add_cylinder(mb_red, cx, cy, TH + 0.42, TH + H1 - 0.15, 0.22, 0.205, segs=14)
            add_cylinder(mb_gold, cx, cy, TH + H1 - 0.48, TH + H1 - 0.36, 0.225, 0.225, segs=14)

    # Rich architrave frieze beams (额枋) + 1F Dougong bracket ring (一层斗拱)
    z_beam1 = TH + H1 - 0.22
    mb_wood.add_box(0, -5.25, z_beam1, 16.2, 0.44, 0.44, bevel=0.015)
    mb_wood.add_box(0, 5.25, z_beam1, 16.2, 0.44, 0.44, bevel=0.015)
    mb_wood.add_box(-7.8, 0, z_beam1, 0.44, 11.0, 0.44, bevel=0.015)
    mb_wood.add_box(7.8, 0, z_beam1, 0.44, 11.0, 0.44, bevel=0.015)
    add_dougong_ring(mb_wood, mb_red, mb_gold, 7.8, 5.25, z_beam1 + 0.16, step_x=1.55, step_y=1.50)

    # Ornate 1F Front Plaque (一层金边雕花匾额)
    mb_gold.add_box(0, -5.66, z_beam1 + 0.08, 3.20, 0.14, 1.05, bevel=0.02)
    mb_red.add_box(0, -5.72, z_beam1 + 0.08, 2.92, 0.08, 0.80, bevel=0.01)
    for gx in (-0.90, -0.30, 0.30, 0.90):
        mb_gold.add_box(gx, -5.77, z_beam1 + 0.08, 0.36, 0.04, 0.42, bevel=0.005)

    # 4. Sweeping Concave 1F Flying-Eave Roof (一层弧面举折飞檐大屋顶)
    z_e1_0 = z_beam1 + 0.62
    z_e1_1 = z_e1_0 + 1.95
    add_curved_chinese_roof(
        mb_tile, mb_wood, mb_gold,
        hw_bot=9.75, hd_bot=7.05, hw_top=6.55, hd_top=4.35,
        z_bot=z_e1_0, z_top=z_e1_1, corner_lift=0.68, corner_flare=0.62,
        n_u=10, n_v=5, thickness=0.22
    )

    # 5. 2F Perforated Upper Pavilion + Open Carved Vermilion Veranda Balustrade (二层透空朱红游廊)
    W2, D2, H2 = 10.6, 6.0, 3.95
    z2_base = z_e1_1 - 0.05
    ops2 = [(-3.1, z2_base + 2.05, 2.2, 2.3), (0.0, z2_base + 2.05, 2.5, 2.4), (3.1, z2_base + 2.05, 2.2, 2.3)]
    ops2_side = [(0.0, z2_base + 2.05, 2.2, 2.1)]
    w2.add_perforated_wall(mb_brick, -W2 * 0.5, W2 * 0.5, z2_base, z2_base + H2, -D2 * 0.5, 0.32, 'S', ops2)
    w2.add_perforated_wall(mb_brick, -W2 * 0.5, W2 * 0.5, z2_base, z2_base + H2, D2 * 0.5, 0.32, 'N', ops2)
    w2.add_perforated_wall(mb_brick, -D2 * 0.5, D2 * 0.5, z2_base, z2_base + H2, W2 * 0.5, 0.32, 'E', ops2_side)
    w2.add_perforated_wall(mb_brick, -D2 * 0.5, D2 * 0.5, z2_base, z2_base + H2, -W2 * 0.5, 0.32, 'W', ops2_side)
    mb_wood.add_box(0, 0, z2_base + H2 * 0.5, W2 - 1.0, D2 - 1.0, H2 - 0.2, bevel=0.0)

    for wx, wz, ww, wh in ops2:
        w2.add_recessed_window(mb_trim, mb_glass, mb_int, wx, -D2 * 0.5, wz, ww, wh, 'S', depth=0.24, mullions=3, frame_band=(0.88, 0.99))
        w2.add_recessed_window(mb_trim, mb_glass, mb_int, wx, D2 * 0.5, wz, ww, wh, 'N', depth=0.24, mullions=3, frame_band=(0.88, 0.99))
    w2.add_recessed_window(mb_trim, mb_glass, mb_int, W2 * 0.5, 0.0, z2_base + 2.05, 2.2, 2.1, 'E', depth=0.24, mullions=3, frame_band=(0.88, 0.99))
    w2.add_recessed_window(mb_trim, mb_glass, mb_int, -W2 * 0.5, 0.0, z2_base + 2.05, 2.2, 2.1, 'W', depth=0.24, mullions=3, frame_band=(0.88, 0.99))

    # 2F Round Vermilion Columns + Open Carved Balustrade (NOT a solid red wall!)
    for cx in (-5.7, -2.85, 0.0, 2.85, 5.7):
        for sy_s in (-1, 1):
            add_cylinder(mb_red, cx, sy_s * 3.55, z2_base, z2_base + H2 - 0.1, 0.17, 0.16, segs=12)
            add_cylinder(mb_gold, cx, sy_s * 3.55, z2_base + H2 - 0.42, z2_base + H2 - 0.32, 0.18, 0.18, segs=12)
    for cy in (-1.2, 1.2):
        for sx in (-1, 1):
            add_cylinder(mb_red, sx * 5.7, cy, z2_base, z2_base + H2 - 0.1, 0.17, 0.16, segs=12)

    # Open carved 2F balcony railing (top rail + bottom rail + rhythmic balusters)
    for sy_s in (-1, 1):
        ry = sy_s * 3.58
        mb_red.add_box(0, ry, z2_base + 0.95, 11.6, 0.12, 0.10, bevel=0.01)
        mb_red.add_box(0, ry, z2_base + 0.16, 11.6, 0.12, 0.12, bevel=0.01)
        for bi in range(25):
            bx = -5.5 + 11.0 * (bi / 24.0)
            mb_red.add_box(bx, ry, z2_base + 0.55, 0.07, 0.07, 0.72, bevel=0.005)
    for sx in (-1, 1):
        rx = sx * 5.72
        mb_red.add_box(rx, 0, z2_base + 0.95, 0.12, 7.2, 0.10, bevel=0.01)
        mb_red.add_box(rx, 0, z2_base + 0.16, 0.12, 7.2, 0.12, bevel=0.01)
        for bi in range(15):
            by = -3.4 + 6.8 * (bi / 14.0)
            mb_red.add_box(rx, by, z2_base + 0.55, 0.07, 0.07, 0.72, bevel=0.005)

    # 2F Architrave + Dougong Bracket Ring (二层斗拱) + Upper Gold-Framed Plaque (二层匾额)
    z_beam2 = z2_base + H2 - 0.18
    mb_wood.add_box(0, -3.55, z_beam2, 11.8, 0.38, 0.38, bevel=0.015)
    mb_wood.add_box(0, 3.55, z_beam2, 11.8, 0.38, 0.38, bevel=0.015)
    mb_wood.add_box(-5.7, 0, z_beam2, 0.38, 7.4, 0.38, bevel=0.015)
    mb_wood.add_box(5.7, 0, z_beam2, 0.38, 7.4, 0.38, bevel=0.015)
    add_dougong_ring(mb_wood, mb_red, mb_gold, 5.7, 3.55, z_beam2 + 0.12, step_x=1.42, step_y=1.40)

    # 2F Ornate Plaque
    mb_gold.add_box(0, -3.95, z_beam2 + 0.05, 2.55, 0.12, 0.88, bevel=0.018)
    mb_red.add_box(0, -4.00, z_beam2 + 0.05, 2.30, 0.07, 0.66, bevel=0.008)
    for gx in (-0.66, -0.22, 0.22, 0.66):
        mb_gold.add_box(gx, -4.04, z_beam2 + 0.05, 0.28, 0.035, 0.34, bevel=0.004)

    # 6. Grand Upper Sweeping Concave Roof (二层重檐歇山飞檐大屋顶) + Sculpted 正脊/鸱吻/鎏金宝顶
    z_e2_0 = z_beam2 + 0.56
    z_e2_1 = z_e2_0 + 3.85
    add_curved_chinese_roof(
        mb_tile, mb_wood, mb_gold,
        hw_bot=7.85, hd_bot=5.35, hw_top=4.15, hd_top=0.38,
        z_bot=z_e2_0, z_top=z_e2_1, corner_lift=0.88, corner_flare=0.72,
        n_u=10, n_v=6, thickness=0.22
    )

    # Sculpted Main Ridge (正脊)
    mb_wood.add_box(0, 0, z_e2_1 + 0.24, 8.6, 0.44, 0.52, bevel=0.025)
    mb_gold.add_box(0, 0, z_e2_1 + 0.52, 8.3, 0.24, 0.10, bevel=0.012)

    # Sculpted Chiwen Dragon-Tail Ridge Finials (鸱吻) at both ridge ends
    for sx in (-1, 1):
        ex = sx * 4.25
        mb_gold.add_box(ex, 0, z_e2_1 + 0.64, 0.46, 0.34, 0.54, bevel=0.025)
        mb_gold.add_box(ex - sx * 0.14, 0, z_e2_1 + 1.02, 0.34, 0.28, 0.38, rot_z=0.0, bevel=0.02)
        mb_gold.add_box(ex - sx * 0.28, 0, z_e2_1 + 1.24, 0.26, 0.22, 0.22, bevel=0.015)

    # Multi-tiered Gilded Lotus Spire (鎏金莲花宝顶) at center of main ridge
    add_cylinder(mb_wood, 0, 0, z_e2_1 + 0.50, z_e2_1 + 0.68, 0.42, 0.34, segs=12)
    add_cylinder(mb_gold, 0, 0, z_e2_1 + 0.68, z_e2_1 + 0.92, 0.36, 0.22, segs=12)
    add_sphere(mb_gold, 0, 0, z_e2_1 + 1.10, 0.24, segs=12, rings=8)
    add_cylinder(mb_gold, 0, 0, z_e2_1 + 1.28, z_e2_1 + 1.65, 0.12, 0.02, segs=10)

    for mb in (mb_brick, mb_tile, mb_stone, mb_trim, mb_glass, mb_int, mb_red, mb_wood, mb_lantern, mb_gold):
        mb.finalize()
    return w2.export_glb(MODEL_OUT)


if __name__ == "__main__":
    print("=== Rebuilding W2-04 Salt Lake / Hedong Cultural Landmark Pavilion (AAA v2) ===")
    build_w2_04_landmark_v2()
