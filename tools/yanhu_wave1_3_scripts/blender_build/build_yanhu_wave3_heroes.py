#!/usr/bin/env python3
"""
Wave-3 AAA Hero Buildings Builder for yanhu-world (Full Wave-1/v2 Standard — ZERO shortcuts):
  - W3_01_mall_plaza_4f_hero.glb       (运城现代商业综合体 4F)
  - W3_02_cbd_office_10f_hero.glb      (河东商务办公写字楼 10F)
  - W3_03_industrial_factory_hero.glb  (盐湖工业园大跨度钢构厂房)
  - W3_04_hedong_grand_theater_hero.glb (河东文化艺术中心 / 运城大剧院地标)
"""
import math
import os
import random
import sys
import bpy
import bmesh
from mathutils import Vector, Matrix

sys.path.insert(0, "/working_dir/c_3404746444e6f863/artifacts/file_generation/ttl=63d/intermediate")
import build_yanhu_wave2_heroes as w2

MODEL_OUT = "/working_dir/c_3404746444e6f863/artifacts/file_generation/ttl=63d/intermediate/yanhu-world/app/public/models/wave3"
os.makedirs(MODEL_OUT, exist_ok=True)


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
    for f in {f for v in res["verts"] for f in v.link_faces}:
        f.normal_update()
        f.smooth = True
        for l in f.loops:
            co = l.vert.co
            ang = math.atan2(co.y - cy, co.x - cx)
            l[mb.uv_layer].uv = ((ang / (2 * math.pi) + 0.5) * (2 * math.pi * r_bot / mb.tile_m), co.z / mb.tile_m)
            l[mb.col_layer] = w2.wall_weathering(co, f.normal)


def build_w3_01_mall_plaza():
    """W3-01: Yuncheng Modern Shopping Mall / Commercial Plaza (4F, 34x22x20m)."""
    w2.clear_scene()
    m_alu = w2.load_pbr_material("W3_01_Alucobond", "yanhu_wall_alucobond_2k", normal_strength=1.18)
    m_gran = w2.load_pbr_material("W3_01_Granite", "yanhu_wall_granite_2k", normal_strength=1.22, bright_boost=1.06, rough_scale=0.86)
    m_bronze = w2.load_pbr_material("W3_01_Bronze", "yanhu_metal_bronze_2k", normal_strength=0.85)
    m_trim = w2.load_pbr_material("W3_01_Trim", "yanhu_trim_sheet_2k")
    m_plaster = w2.load_pbr_material("W3_01_Roof", "yanhu_wall_plaster_2k")
    m_glass = w2.make_glass_mat("W3_01_Glass", tint=(0.72, 0.84, 0.92), alpha=0.14, rough=0.03)
    m_int = w2.make_interior_mat("W3_01_Int", emit_strength=2.8)
    m_sign = w2.load_pbr_material("W3_01_SignRed", "yanhu_civic_crimson_2k", normal_strength=0.80)
    m_led = w2.make_solid_mat("W3_01_WarmLED", (1.0, 0.86, 0.58), rough=0.25, emit=2.6)

    mb_alu = w2.MeshBuilder("Mesh_Alucobond", m_alu, tile_m=3.6)
    mb_gran = w2.MeshBuilder("Mesh_GraniteBase", m_gran, tile_m=3.2)
    mb_bronze = w2.MeshBuilder("Mesh_BronzeCurtain", m_bronze, tile_m=2.4)
    mb_trim = w2.MeshBuilder("Mesh_Trim", m_trim, tile_m=2.5)
    mb_roof = w2.MeshBuilder("Mesh_RoofDeck", m_plaster, tile_m=4.0)
    mb_glass = w2.MeshBuilder("Mesh_Glass", m_glass, tile_m=2.0)
    mb_int = w2.MeshBuilder("Mesh_Interior", m_int, tile_m=2.0)
    mb_sign = w2.MeshBuilder("Mesh_SignBox", m_sign, tile_m=2.0)
    mb_led = w2.MeshBuilder("Mesh_LEDAccents", m_led, tile_m=1.0)

    W, D = 33.6, 21.6
    H1, H_UP = 5.2, 4.4  # 1F 5.2m + 3 upper floors @ 4.4m = 18.4m
    H_TOT = H1 + 3 * H_UP
    rng = random.Random(301)

    # 1F Granite Commercial Base with large perforated glass storefronts + recessed grand central atrium
    ops1_s = [(-12.2, 2.4, 5.4, 4.0), (-6.0, 2.4, 4.8, 4.0), (0.0, 2.5, 6.2, 4.4), (6.0, 2.4, 4.8, 4.0), (12.2, 2.4, 5.4, 4.0)]
    ops1_n = [(-11.0, 2.4, 5.0, 3.8), (0.0, 2.4, 5.6, 3.8), (11.0, 2.4, 5.0, 3.8)]
    ops1_e = [(-5.8, 2.4, 4.8, 3.8), (0.0, 2.4, 4.8, 3.8), (5.8, 2.4, 4.8, 3.8)]
    w2.add_perforated_wall(mb_gran, -W * 0.5, W * 0.5, 0.0, H1, -D * 0.5, 0.42, 'S', ops1_s)
    w2.add_perforated_wall(mb_gran, -W * 0.5, W * 0.5, 0.0, H1, D * 0.5, 0.42, 'N', ops1_n)
    w2.add_perforated_wall(mb_gran, -D * 0.5, D * 0.5, 0.0, H1, W * 0.5, 0.42, 'E', ops1_e)
    w2.add_perforated_wall(mb_gran, -D * 0.5, D * 0.5, 0.0, H1, -W * 0.5, 0.42, 'W', ops1_e)
    mb_roof.add_box(0, 0, 0.12, W - 0.8, D - 0.8, 0.24, bevel=0.0)

    for wx, wz, ww, wh in ops1_s:
        w2.add_recessed_window(mb_trim, mb_glass, mb_int, wx, -D * 0.5, wz, ww, wh, 'S', depth=0.36, mullions=4, rng=rng, frame_band=(0.01, 0.12))
    for wx, wz, ww, wh in ops1_n:
        w2.add_recessed_window(mb_trim, mb_glass, mb_int, wx, D * 0.5, wz, ww, wh, 'N', depth=0.34, mullions=3, rng=rng, frame_band=(0.01, 0.12))
    for wy, wz, ww, wh in ops1_e:
        w2.add_recessed_window(mb_trim, mb_glass, mb_int, W * 0.5, wy, wz, ww, wh, 'E', depth=0.34, mullions=3, rng=rng, frame_band=(0.01, 0.12))
        w2.add_recessed_window(mb_trim, mb_glass, mb_int, -W * 0.5, wy, wz, ww, wh, 'W', depth=0.34, mullions=3, rng=rng, frame_band=(0.01, 0.12))

    # Grand Cantilevered Entrance Canopy + Plaza Steps
    mb_gran.add_box(0, -D * 0.5 - 1.2, 0.18, 9.6, 2.4, 0.36, bevel=0.02)
    mb_bronze.add_box(0, -D * 0.5 - 2.1, H1 + 0.12, 10.6, 4.2, 0.42, bevel=0.025)
    mb_led.add_box(0, -D * 0.5 - 4.18, H1 + 0.12, 10.2, 0.08, 0.14, bevel=0.005)
    for sx in (-4.4, 4.4):
        mb_bronze.add_box(sx, -D * 0.5 - 3.6, H1 * 0.5, 0.46, 0.46, H1, bevel=0.02)

    # 2F-4F Champagne Alucobond Facade with tall Curtain-Wall Glass Atrium & Wing Bays
    ops_up_s = []
    ops_up_n = []
    ops_up_e = []
    for fl in range(3):
        zc = H1 + fl * H_UP + H_UP * 0.52
        # Central grand curtain-wall atrium glass bays + flanking panoramic mall windows
        for wx, ww in [(-12.2, 5.2), (-6.0, 4.6), (0.0, 6.6), (6.0, 4.6), (12.2, 5.2)]:
            ops_up_s.append((wx, zc, ww, 3.2))
        for wx, ww in [(-11.0, 4.8), (0.0, 5.6), (11.0, 4.8)]:
            ops_up_n.append((wx, zc, ww, 3.0))
        for wy, ww in [(-5.8, 4.6), (0.0, 4.6), (5.8, 4.6)]:
            ops_up_e.append((wy, zc, ww, 3.0))

    w2.add_perforated_wall(mb_alu, -W * 0.5, W * 0.5, H1, H_TOT, -D * 0.5, 0.40, 'S', ops_up_s)
    w2.add_perforated_wall(mb_alu, -W * 0.5, W * 0.5, H1, H_TOT, D * 0.5, 0.40, 'N', ops_up_n)
    w2.add_perforated_wall(mb_alu, -D * 0.5, D * 0.5, H1, H_TOT, W * 0.5, 0.40, 'E', ops_up_e)
    w2.add_perforated_wall(mb_alu, -D * 0.5, D * 0.5, H1, H_TOT, -W * 0.5, 0.40, 'W', ops_up_e)
    mb_roof.add_box(0, 0, H_TOT * 0.5, W - 2.0, D - 2.0, H_TOT - 0.6, bevel=0.0)

    for wx, wz, ww, wh in ops_up_s:
        w2.add_recessed_window(mb_trim, mb_glass, mb_int, wx, -D * 0.5, wz, ww, wh, 'S', depth=0.34, mullions=4, rng=rng, frame_band=(0.01, 0.12))
    for wx, wz, ww, wh in ops_up_n:
        w2.add_recessed_window(mb_trim, mb_glass, mb_int, wx, D * 0.5, wz, ww, wh, 'N', depth=0.32, mullions=3, rng=rng, frame_band=(0.01, 0.12))
    for wy, wz, ww, wh in ops_up_e:
        w2.add_recessed_window(mb_trim, mb_glass, mb_int, W * 0.5, wy, wz, ww, wh, 'E', depth=0.32, mullions=3, rng=rng, frame_band=(0.01, 0.12))
        w2.add_recessed_window(mb_trim, mb_glass, mb_int, -W * 0.5, wy, wz, ww, wh, 'W', depth=0.32, mullions=3, rng=rng, frame_band=(0.01, 0.12))

    # Dramatic Protruding Architectural Fins, Horizontal Champagne-Bronze Bands & Mall Lightbox Signage
    for fl in range(4):
        zf = H1 + fl * H_UP
        mb_bronze.add_box(0, -D * 0.5 - 0.16, zf, W + 0.5, 0.36, 0.34, bevel=0.018)
        mb_bronze.add_box(0, D * 0.5 + 0.12, zf, W + 0.4, 0.28, 0.30, bevel=0.018)
        mb_bronze.add_box(-W * 0.5 - 0.12, 0, zf, 0.28, D + 0.4, 0.30, bevel=0.018)
        mb_bronze.add_box(W * 0.5 + 0.12, 0, zf, 0.28, D + 0.4, 0.30, bevel=0.018)

    # Vertical bronze-clad piers framing the central glass atrium & corners
    for px in (-16.6, -9.1, -3.6, 3.6, 9.1, 16.6):
        mb_bronze.add_box(px, -D * 0.5 - 0.24, H1 + 1.5 * H_UP, 0.55, 0.55, 3 * H_UP + 1.4, bevel=0.022)
    # Warm LED vertical accent strips flanking the central atrium
    for px in (-3.6, 3.6):
        mb_led.add_box(px, -D * 0.5 - 0.52, H1 + 1.5 * H_UP, 0.10, 0.06, 3 * H_UP + 0.8, bevel=0.004)

    # Stepped Crown Parapet + Glowing Mall Signboard Box + Rooftop Skylight Atrium & HVAC Chillers
    mb_alu.add_box(0, -D * 0.5 + 0.25, H_TOT + 0.85, W + 0.4, 0.65, 1.7, bevel=0.022)
    mb_alu.add_box(0, D * 0.5 - 0.25, H_TOT + 0.65, W + 0.4, 0.55, 1.3, bevel=0.022)
    mb_alu.add_box(-W * 0.5 + 0.25, 0, H_TOT + 0.65, 0.55, D, 1.3, bevel=0.022)
    mb_alu.add_box(W * 0.5 - 0.25, 0, H_TOT + 0.65, 0.55, D, 1.3, bevel=0.022)
    # Central raised mall signboard crown
    mb_sign.add_box(0, -D * 0.5 - 0.22, H_TOT + 1.15, 11.2, 0.38, 1.85, bevel=0.022)
    mb_led.add_box(0, -D * 0.5 - 0.42, H_TOT + 1.15, 8.8, 0.08, 0.72, bevel=0.008)
    # Rooftop glass skylight barrel + HVAC units
    mb_bronze.add_box(0, 0, H_TOT + 0.85, 10.0, 6.4, 1.7, bevel=0.02)
    mb_glass.add_box(0, 0, H_TOT + 1.72, 9.6, 6.0, 0.12, bevel=0.0)
    mb_trim.add_box(-10.5, 4.5, H_TOT + 0.75, 4.2, 2.8, 1.5, band=(0.63, 0.74), bevel=0.02)
    mb_trim.add_box(10.5, 4.5, H_TOT + 0.75, 4.2, 2.8, 1.5, band=(0.63, 0.74), bevel=0.02)

    for mb in (mb_alu, mb_gran, mb_bronze, mb_trim, mb_roof, mb_glass, mb_int, mb_sign, mb_led):
        mb.finalize()
    return w2.export_glb(os.path.join(MODEL_OUT, "W3_01_mall_plaza_4f_hero.glb"))


def build_w3_02_cbd_office_tower():
    """W3-02: Hedong Modern CBD Office Tower (10F, 26x18x38m)."""
    w2.clear_scene()
    m_sp = w2.load_pbr_material("W3_02_Limestone", "yanhu_wall_stonepaint_2k", normal_strength=1.22, bright_boost=1.04, rough_scale=0.92)
    m_gran = w2.load_pbr_material("W3_02_Granite", "yanhu_wall_granite_2k", normal_strength=1.22, bright_boost=1.06, rough_scale=0.84)
    m_bronze = w2.load_pbr_material("W3_02_DarkFrame", "yanhu_metal_dark_2k", normal_strength=0.82)
    m_alu = w2.load_pbr_material("W3_02_CrownAlu", "yanhu_wall_alucobond_2k", normal_strength=1.15)
    m_trim = w2.load_pbr_material("W3_02_Trim", "yanhu_trim_sheet_2k")
    m_plaster = w2.load_pbr_material("W3_02_Roof", "yanhu_wall_plaster_2k")
    m_glass = w2.make_glass_mat("W3_02_Glass", tint=(0.64, 0.78, 0.90), alpha=0.14, rough=0.025)
    m_int = w2.make_interior_mat("W3_02_Int", emit_strength=2.6)

    mb_sp = w2.MeshBuilder("Mesh_LimestoneFins", m_sp, tile_m=3.4)
    mb_gran = w2.MeshBuilder("Mesh_GranitePodium", m_gran, tile_m=3.2)
    mb_frame = w2.MeshBuilder("Mesh_CurtainFrame", m_bronze, tile_m=2.4)
    mb_alu = w2.MeshBuilder("Mesh_CrownAlu", m_alu, tile_m=3.4)
    mb_trim = w2.MeshBuilder("Mesh_Trim", m_trim, tile_m=2.5)
    mb_roof = w2.MeshBuilder("Mesh_RoofDeck", m_plaster, tile_m=4.0)
    mb_glass = w2.MeshBuilder("Mesh_Glass", m_glass, tile_m=2.0)
    mb_int = w2.MeshBuilder("Mesh_Interior", m_int, tile_m=2.0)

    W, D = 25.6, 17.6
    H_POD = 6.2   # Monumental double-height granite lobby
    H_FL = 3.45   # 9 office floors above lobby -> 6.2 + 9*3.45 = 37.25m
    H_TOT = H_POD + 9 * H_FL
    rng = random.Random(302)

    # Double-height granite lobby with wide recessed curtain-wall bays
    ops_p_s = [(-8.6, 3.1, 4.8, 4.8), (0.0, 3.1, 7.6, 5.0), (8.6, 3.1, 4.8, 4.8)]
    ops_p_e = [(-4.4, 3.1, 4.4, 4.6), (4.4, 3.1, 4.4, 4.6)]
    w2.add_perforated_wall(mb_gran, -W * 0.5, W * 0.5, 0.0, H_POD, -D * 0.5, 0.46, 'S', ops_p_s)
    w2.add_perforated_wall(mb_gran, -W * 0.5, W * 0.5, 0.0, H_POD, D * 0.5, 0.46, 'N', ops_p_s)
    w2.add_perforated_wall(mb_gran, -D * 0.5, D * 0.5, 0.0, H_POD, W * 0.5, 0.46, 'E', ops_p_e)
    w2.add_perforated_wall(mb_gran, -D * 0.5, D * 0.5, 0.0, H_POD, -W * 0.5, 0.46, 'W', ops_p_e)
    mb_roof.add_box(0, 0, 0.14, W - 0.8, D - 0.8, 0.28, bevel=0.0)

    for wx, wz, ww, wh in ops_p_s:
        w2.add_recessed_window(mb_trim, mb_glass, mb_int, wx, -D * 0.5, wz, ww, wh, 'S', depth=0.40, mullions=4, rng=rng, frame_band=(0.01, 0.12))
        w2.add_recessed_window(mb_trim, mb_glass, mb_int, wx, D * 0.5, wz, ww, wh, 'N', depth=0.38, mullions=4, rng=rng, frame_band=(0.01, 0.12))
    for wy, wz, ww, wh in ops_p_e:
        w2.add_recessed_window(mb_trim, mb_glass, mb_int, W * 0.5, wy, wz, ww, wh, 'E', depth=0.38, mullions=3, rng=rng, frame_band=(0.01, 0.12))
        w2.add_recessed_window(mb_trim, mb_glass, mb_int, -W * 0.5, wy, wz, ww, wh, 'W', depth=0.38, mullions=3, rng=rng, frame_band=(0.01, 0.12))

    # Grand Lobby Canopy & Granite Steps
    mb_gran.add_box(0, -D * 0.5 - 1.1, 0.18, 10.0, 2.2, 0.36, bevel=0.02)
    mb_frame.add_box(0, -D * 0.5 - 1.9, H_POD - 0.25, 9.6, 3.8, 0.34, bevel=0.02)
    for sx in (-4.1, 4.1):
        mb_gran.add_box(sx, -D * 0.5 - 3.3, H_POD * 0.48, 0.58, 0.58, H_POD - 0.3, bevel=0.022)

    # 9 Upper Curtain-Wall Office Floors with Perforated Limestone/Granite Pier Grid
    ops_f_s, ops_f_e = [], []
    for fl in range(9):
        zc = H_POD + fl * H_FL + H_FL * 0.52
        for wx in (-9.6, -4.8, 0.0, 4.8, 9.6):
            ops_f_s.append((wx, zc, 3.7, 2.55))
        for wy in (-5.2, 0.0, 5.2):
            ops_f_e.append((wy, zc, 3.8, 2.55))

    w2.add_perforated_wall(mb_sp, -W * 0.5, W * 0.5, H_POD, H_TOT, -D * 0.5, 0.38, 'S', ops_f_s)
    w2.add_perforated_wall(mb_sp, -W * 0.5, W * 0.5, H_POD, H_TOT, D * 0.5, 0.38, 'N', ops_f_s)
    w2.add_perforated_wall(mb_sp, -D * 0.5, D * 0.5, H_POD, H_TOT, W * 0.5, 0.38, 'E', ops_f_e)
    w2.add_perforated_wall(mb_sp, -D * 0.5, D * 0.5, H_POD, H_TOT, -W * 0.5, 0.38, 'W', ops_f_e)
    mb_roof.add_box(0, 0, H_TOT * 0.5, W - 2.0, D - 2.0, H_TOT - 0.6, bevel=0.0)

    for wx, wz, ww, wh in ops_f_s:
        w2.add_recessed_window(mb_trim, mb_glass, mb_int, wx, -D * 0.5, wz, ww, wh, 'S', depth=0.32, mullions=3, rng=rng, frame_band=(0.01, 0.12))
        w2.add_recessed_window(mb_trim, mb_glass, mb_int, wx, D * 0.5, wz, ww, wh, 'N', depth=0.32, mullions=3, rng=rng, frame_band=(0.01, 0.12))
    for wy, wz, ww, wh in ops_f_e:
        w2.add_recessed_window(mb_trim, mb_glass, mb_int, W * 0.5, wy, wz, ww, wh, 'E', depth=0.32, mullions=3, rng=rng, frame_band=(0.01, 0.12))
        w2.add_recessed_window(mb_trim, mb_glass, mb_int, -W * 0.5, wy, wz, ww, wh, 'W', depth=0.32, mullions=3, rng=rng, frame_band=(0.01, 0.12))

    # Protruding Vertical Structural Fins (giving real skyscraper shadow depth!)
    for fx in (-12.5, -7.2, -2.4, 2.4, 7.2, 12.5):
        for sy in (-1, 1):
            mb_sp.add_box(fx, sy * (D * 0.5 + 0.22), H_POD + 4.5 * H_FL, 0.54, 0.52, 9 * H_FL + 0.4, bevel=0.022)
    for fy in (-8.5, -2.6, 2.6, 8.5):
        for sx in (-1, 1):
            mb_sp.add_box(sx * (W * 0.5 + 0.22), fy, H_POD + 4.5 * H_FL, 0.52, 0.54, 9 * H_FL + 0.4, bevel=0.022)

    # Dark metallic horizontal spandrel strips every 3 floors + stepped aluminum crown
    for fl in (0, 3, 6, 9):
        zf = H_POD + fl * H_FL
        mb_frame.add_box(0, -D * 0.5 - 0.12, zf, W + 0.6, 0.28, 0.34, bevel=0.015)
        mb_frame.add_box(0, D * 0.5 + 0.12, zf, W + 0.6, 0.28, 0.34, bevel=0.015)
        mb_frame.add_box(-W * 0.5 - 0.12, 0, zf, 0.28, D + 0.6, 0.34, bevel=0.015)
        mb_frame.add_box(W * 0.5 + 0.12, 0, zf, 0.28, D + 0.6, 0.34, bevel=0.015)

    # Sculptural Stepped Crown + Mechanical Penthouse
    mb_alu.add_box(0, 0, H_TOT + 1.15, W + 0.5, D + 0.5, 2.3, bevel=0.025)
    mb_frame.add_box(0, -D * 0.5 - 0.30, H_TOT + 1.15, W - 3.0, 0.16, 1.5, bevel=0.015)
    mb_alu.add_box(0, 0, H_TOT + 3.2, 13.0, 9.0, 2.2, bevel=0.025)

    for mb in (mb_sp, mb_gran, mb_frame, mb_alu, mb_trim, mb_roof, mb_glass, mb_int):
        mb.finalize()
    return w2.export_glb(os.path.join(MODEL_OUT, "W3_02_cbd_office_10f_hero.glb"))


def build_w3_03_industrial_factory():
    """W3-03: Yanhu Industrial Park Steel-Frame Factory / Logistics Warehouse (32x18x12m)."""
    w2.clear_scene()
    m_corr = w2.load_pbr_material("W3_03_Corrugated", "yanhu_wall_corrugated_2k", normal_strength=1.30)
    m_conc = w2.load_pbr_material("W3_03_ConcreteBase", "yanhu_wall_plaster_2k", normal_strength=1.18, bright_boost=0.96, rough_scale=0.95)
    m_steel = w2.load_pbr_material("W3_03_SteelFrame", "yanhu_metal_dark_2k", normal_strength=0.90)
    m_trim = w2.load_pbr_material("W3_03_Trim", "yanhu_trim_sheet_2k")
    m_glass = w2.make_glass_mat("W3_03_Glass", tint=(0.74, 0.84, 0.90), alpha=0.16, rough=0.04)
    m_int = w2.make_interior_mat("W3_03_Int", emit_strength=2.2)
    m_warn = w2.make_solid_mat("W3_03_SafetyYellow", (0.86, 0.64, 0.08), rough=0.38, metal=0.15)

    mb_corr = w2.MeshBuilder("Mesh_CorrugatedWall", m_corr, tile_m=3.2)
    mb_conc = w2.MeshBuilder("Mesh_ConcreteBase", m_conc, tile_m=3.2)
    mb_steel = w2.MeshBuilder("Mesh_SteelColumns", m_steel, tile_m=2.5)
    mb_trim = w2.MeshBuilder("Mesh_Trim", m_trim, tile_m=2.5)
    mb_glass = w2.MeshBuilder("Mesh_Glass", m_glass, tile_m=2.0)
    mb_int = w2.MeshBuilder("Mesh_Interior", m_int, tile_m=2.0)
    mb_warn = w2.MeshBuilder("Mesh_SafetyBollards", m_warn, tile_m=1.0)

    W, D = 31.6, 17.6
    H_BASE = 1.8
    H_EAVE = 9.2
    H_RIDGE = 11.4
    rng = random.Random(303)

    # Concrete wainscoting base (0..1.8m) with 3 loading-dock cutouts on South face
    ops_base_s = [(-9.0, 0.9, 4.2, 1.8), (0.0, 0.9, 4.2, 1.8), (9.0, 0.9, 4.2, 1.8)]
    w2.add_perforated_wall(mb_conc, -W * 0.5, W * 0.5, 0.0, H_BASE, -D * 0.5, 0.38, 'S', ops_base_s)
    mb_conc.add_box(0, D * 0.5 - 0.19, H_BASE * 0.5, W, 0.38, H_BASE, bevel=0.012)
    mb_conc.add_box(-W * 0.5 + 0.19, 0, H_BASE * 0.5, 0.38, D - 0.76, H_BASE, bevel=0.012)
    mb_conc.add_box(W * 0.5 - 0.19, 0, H_BASE * 0.5, 0.38, D - 0.76, H_BASE, bevel=0.012)
    mb_conc.add_box(0, 0, 0.12, W - 0.6, D - 0.6, 0.24, bevel=0.0)

    # Corrugated steel upper walls (1.8..9.2m) with high clerestory factory strip windows + upper loading bay doors
    ops_up_s = [
        (-9.0, 3.0, 4.2, 2.4), (0.0, 3.0, 4.2, 2.4), (9.0, 3.0, 4.2, 2.4),
        (-11.5, 7.2, 5.2, 1.6), (-4.5, 7.2, 5.2, 1.6), (4.5, 7.2, 5.2, 1.6), (11.5, 7.2, 5.2, 1.6),
    ]
    ops_up_n = [(-11.5, 7.2, 5.2, 1.6), (-4.5, 7.2, 5.2, 1.6), (4.5, 7.2, 5.2, 1.6), (11.5, 7.2, 5.2, 1.6)]
    ops_up_e = [(-4.2, 6.8, 5.0, 1.6), (4.2, 6.8, 5.0, 1.6)]
    w2.add_perforated_wall(mb_corr, -W * 0.5, W * 0.5, H_BASE, H_EAVE, -D * 0.5, 0.34, 'S', ops_up_s)
    w2.add_perforated_wall(mb_corr, -W * 0.5, W * 0.5, H_BASE, H_EAVE, D * 0.5, 0.34, 'N', ops_up_n)
    w2.add_perforated_wall(mb_corr, -D * 0.5, D * 0.5, H_BASE, H_EAVE, W * 0.5, 0.34, 'E', ops_up_e)
    w2.add_perforated_wall(mb_corr, -D * 0.5, D * 0.5, H_BASE, H_EAVE, -W * 0.5, 0.34, 'W', ops_up_e)

    # 3 Corrugated Roll-Up Loading Dock Shutters + Steel Canopies + Yellow Safety Bollards
    for dx in (-9.0, 0.0, 9.0):
        mb_trim.add_box(dx, -D * 0.5 + 0.14, 2.1, 4.1, 0.12, 4.15, band=(0.38, 0.49), bevel=0.01)
        mb_steel.add_box(dx, -D * 0.5 - 0.04, 4.30, 4.5, 0.24, 0.22, bevel=0.015)
        mb_steel.add_box(dx, -D * 0.5 - 1.15, 4.65, 5.0, 2.3, 0.16, rot_x=math.radians(8), bevel=0.015)
        for sx in (-2.35, 2.35):
            add_cylinder(mb_warn, dx + sx, -D * 0.5 - 0.45, 0.0, 1.05, 0.10, 0.10, segs=10)
            mb_steel.add_box(dx + sx, -D * 0.5 - 0.05, 2.15, 0.18, 0.22, 4.3, bevel=0.01)

    # High Clerestory Factory Strip Windows
    for wx, wz, ww, wh in ops_up_s[3:]:
        w2.add_recessed_window(mb_trim, mb_glass, mb_int, wx, -D * 0.5, wz, ww, wh, 'S', depth=0.26, mullions=5, rng=rng, frame_band=(0.13, 0.24))
    for wx, wz, ww, wh in ops_up_n:
        w2.add_recessed_window(mb_trim, mb_glass, mb_int, wx, D * 0.5, wz, ww, wh, 'N', depth=0.26, mullions=5, rng=rng, frame_band=(0.13, 0.24))
    for wy, wz, ww, wh in ops_up_e:
        w2.add_recessed_window(mb_trim, mb_glass, mb_int, W * 0.5, wy, wz, ww, wh, 'E', depth=0.26, mullions=4, rng=rng, frame_band=(0.13, 0.24))
        w2.add_recessed_window(mb_trim, mb_glass, mb_int, -W * 0.5, wy, wz, ww, wh, 'W', depth=0.26, mullions=4, rng=rng, frame_band=(0.13, 0.24))

    # Exterior Steel I-Beam Pilasters & Girt Belt
    for px in (-15.7, -12.0, -6.0, 0.0, 6.0, 12.0, 15.7):
        for sy in (-1, 1):
            mb_steel.add_box(px, sy * (D * 0.5 + 0.10), H_EAVE * 0.5, 0.28, 0.26, H_EAVE, bevel=0.015)
    mb_steel.add_box(0, -D * 0.5 - 0.06, H_BASE, W + 0.3, 0.22, 0.16, bevel=0.01)
    mb_steel.add_box(0, -D * 0.5 - 0.12, H_EAVE - 0.15, W + 0.6, 0.34, 0.32, bevel=0.015)

    # Pitched Steel Gable Roof + Skylight Ridge Vent + Cylindrical Exhaust Fans
    slope_ang = math.atan2(H_RIDGE - H_EAVE, D * 0.5)
    slope_len = math.hypot(D * 0.5 + 0.65, H_RIDGE - H_EAVE)
    z_mid = 0.5 * (H_EAVE + H_RIDGE)
    mb_corr.add_box(0, -D * 0.25 - 0.15, z_mid, W + 0.8, slope_len, 0.24, rot_x=slope_ang, bevel=0.018)
    mb_corr.add_box(0, D * 0.25 + 0.15, z_mid, W + 0.8, slope_len, 0.24, rot_x=-slope_ang, bevel=0.018)
    # Gable end triangles (approximated cleanly with stepped prism)
    for sx in (-1, 1):
        gx = sx * (W * 0.5 - 0.16)
        mb_corr.add_quad_prism(
            [Vector((gx - 0.16, -D * 0.5, H_EAVE)), Vector((gx + 0.16, -D * 0.5, H_EAVE)),
             Vector((gx + 0.16, D * 0.5, H_EAVE)), Vector((gx - 0.16, D * 0.5, H_EAVE))],
            [Vector((gx - 0.16, -0.35, H_RIDGE)), Vector((gx + 0.16, -0.35, H_RIDGE)),
             Vector((gx + 0.16, 0.35, H_RIDGE)), Vector((gx - 0.16, 0.35, H_RIDGE))]
        )
    # Continuous raised ridge skylight ventilator + 4 rooftop rotary exhaust turbines
    mb_steel.add_box(0, 0, H_RIDGE + 0.55, W - 4.0, 2.2, 0.95, bevel=0.02)
    mb_glass.add_box(0, -1.12, H_RIDGE + 0.55, W - 4.4, 0.06, 0.65, bevel=0.0)
    mb_glass.add_box(0, 1.12, H_RIDGE + 0.55, W - 4.4, 0.06, 0.65, bevel=0.0)
    mb_steel.add_box(0, 0, H_RIDGE + 1.08, W - 3.4, 2.8, 0.16, bevel=0.015)
    for vx in (-10.0, -3.5, 3.5, 10.0):
        add_cylinder(mb_trim, vx, -3.6, H_EAVE + 1.1, H_EAVE + 2.05, 0.42, 0.48, segs=12)

    for mb in (mb_corr, mb_conc, mb_steel, mb_trim, mb_glass, mb_int, mb_warn):
        mb.finalize()
    return w2.export_glb(os.path.join(MODEL_OUT, "W3_03_industrial_factory_hero.glb"))


def build_w3_04_hedong_grand_theater():
    """W3-04: Hedong Cultural Arts Center / Yuncheng Grand Theater Landmark (32x22x20m)."""
    w2.clear_scene()
    m_sp = w2.load_pbr_material("W3_04_Sandstone", "yanhu_wall_stonepaint_2k", normal_strength=1.24, bright_boost=1.05, rough_scale=0.90)
    m_gran = w2.load_pbr_material("W3_04_Bluestone", "yanhu_wall_granite_2k", normal_strength=1.25, bright_boost=1.06, rough_scale=0.86)
    m_bronze = w2.load_pbr_material("W3_04_Bronze", "yanhu_metal_bronze_2k", normal_strength=0.92)
    m_tile = w2.load_pbr_material("W3_04_GrayTile", "yanhu_roof_graytile_2k", normal_strength=1.28, rough_scale=0.85)
    m_red = w2.load_pbr_material("W3_04_Crimson", "yanhu_timber_vermilion_2k", normal_strength=0.95)
    m_trim = w2.load_pbr_material("W3_04_Trim", "yanhu_trim_sheet_2k")
    m_glass = w2.make_glass_mat("W3_04_Glass", tint=(0.76, 0.80, 0.84), alpha=0.14, rough=0.025)
    m_int = w2.make_interior_mat("W3_04_Int", emit_strength=3.0)
    m_gold = w2.make_solid_mat("W3_04_AntiqueGold", (0.76, 0.56, 0.20), rough=0.34, metal=0.82)

    mb_sp = w2.MeshBuilder("Mesh_SandstonePiers", m_sp, tile_m=3.4)
    mb_gran = w2.MeshBuilder("Mesh_BluestonePlaza", m_gran, tile_m=3.2)
    mb_bronze = w2.MeshBuilder("Mesh_BronzeCanopy", m_bronze, tile_m=2.6)
    mb_tile = w2.MeshBuilder("Mesh_RoofTile", m_tile, tile_m=2.8)
    mb_red = w2.MeshBuilder("Mesh_CrimsonAccent", m_red, tile_m=2.4)
    mb_trim = w2.MeshBuilder("Mesh_Trim", m_trim, tile_m=2.5)
    mb_glass = w2.MeshBuilder("Mesh_Glass", m_glass, tile_m=2.0)
    mb_int = w2.MeshBuilder("Mesh_Interior", m_int, tile_m=2.0)
    mb_gold = w2.MeshBuilder("Mesh_GoldLattice", m_gold, tile_m=1.0)

    # 1. Monumental Stepped Bluestone Plaza (31.6 x 21.6m, 1.5m tall)
    PW, PD, PH = 31.6, 21.6, 1.5
    mb_gran.add_box(0, 0, PH * 0.5, PW, PD, PH, bevel=0.025)
    for si in range(6):
        sh = PH * (1.0 - si * 0.16)
        mb_gran.add_box(0, -PD * 0.5 - 0.36 - si * 0.40, sh * 0.5, 14.5, 0.44, sh, bevel=0.015)

    # 2. Inner Recessed Grand Glass Foyer Hall (22.0 x 14.0 x 13.0m) with Tall Curtain Wall & Warm Lit Interior
    HW, HD, HH = 22.0, 14.0, 13.0
    ops_s = [(-7.2, PH + 6.4, 5.4, 11.2), (0.0, PH + 6.4, 6.8, 11.4), (7.2, PH + 6.4, 5.4, 11.2)]
    ops_e = [(-3.6, PH + 6.4, 4.8, 10.6), (3.6, PH + 6.4, 4.8, 10.6)]
    w2.add_perforated_wall(mb_sp, -HW * 0.5, HW * 0.5, PH, PH + HH, -HD * 0.5, 0.44, 'S', ops_s)
    w2.add_perforated_wall(mb_sp, -HW * 0.5, HW * 0.5, PH, PH + HH, HD * 0.5, 0.44, 'N', ops_s)
    w2.add_perforated_wall(mb_sp, -HD * 0.5, HD * 0.5, PH, PH + HH, HW * 0.5, 0.44, 'E', ops_e)
    w2.add_perforated_wall(mb_sp, -HD * 0.5, HD * 0.5, PH, PH + HH, -HW * 0.5, 0.44, 'W', ops_e)
    mb_gran.add_box(0, 0, PH + HH * 0.5, HW - 1.6, HD - 1.6, HH - 0.4, bevel=0.0)

    rng = random.Random(304)
    for wx, wz, ww, wh in ops_s:
        w2.add_recessed_window(mb_trim, mb_glass, mb_int, wx, -HD * 0.5, wz, ww, wh, 'S', depth=0.38, mullions=4, rng=rng, frame_band=(0.01, 0.12))
        w2.add_recessed_window(mb_trim, mb_glass, mb_int, wx, HD * 0.5, wz, ww, wh, 'N', depth=0.38, mullions=4, rng=rng, frame_band=(0.01, 0.12))
    for wy, wz, ww, wh in ops_e:
        w2.add_recessed_window(mb_trim, mb_glass, mb_int, HW * 0.5, wy, wz, ww, wh, 'E', depth=0.38, mullions=3, rng=rng, frame_band=(0.01, 0.12))
        w2.add_recessed_window(mb_trim, mb_glass, mb_int, -HW * 0.5, wy, wz, ww, wh, 'W', depth=0.38, mullions=3, rng=rng, frame_band=(0.01, 0.12))

    # 3. Monumental Perimeter Colonnade of Sculpted Sandstone/Granite Piers + Crimson & Gold Lattice Screens
    pier_xs = [-13.6, -9.6, -5.6, -2.0, 2.0, 5.6, 9.6, 13.6]
    for px in pier_xs:
        for sy in (-1, 1):
            py = sy * 9.2
            mb_gran.add_box(px, py, PH + 0.45, 1.35, 1.35, 0.90, bevel=0.025)
            mb_sp.add_box(px, py, PH + HH * 0.5 + 0.1, 0.96, 1.05, HH - 0.3, bevel=0.025)
            mb_bronze.add_box(px, py, PH + HH - 0.25, 1.24, 1.24, 0.45, bevel=0.02)
    for py in (-4.6, 0.0, 4.6):
        for sx in (-1, 1):
            px = sx * 13.6
            mb_gran.add_box(px, py, PH + 0.45, 1.35, 1.35, 0.90, bevel=0.025)
            mb_sp.add_box(px, py, PH + HH * 0.5 + 0.1, 1.05, 0.96, HH - 0.3, bevel=0.025)
            mb_bronze.add_box(px, py, PH + HH - 0.25, 1.24, 1.24, 0.45, bevel=0.02)

    # Decorative Brushed-Gold Chinese Lattice Screens in upper side bays
    for gx in (-11.6, -7.6, 7.6, 11.6):
        mb_gold.add_box(gx, -9.2, PH + HH - 2.2, 2.8, 0.10, 3.2, bevel=0.01)
        mb_red.add_box(gx, -9.2, PH + HH - 2.2, 2.4, 0.14, 2.8, bevel=0.01)
        mb_gold.add_box(gx, -9.2, PH + HH - 2.2, 0.12, 0.18, 2.8, bevel=0.008)
        mb_gold.add_box(gx, -9.2, PH + HH - 2.2, 2.4, 0.18, 0.12, bevel=0.008)

    # 4. Dramatic Sweeping Modern-Chinese Cantilevered Roof Canopy (现代新中式飞翼大屋盖)
    z_roof0 = PH + HH
    # Deep coffered bronze entablature ring
    mb_bronze.add_box(0, 0, z_roof0 + 0.55, 30.8, 20.8, 1.1, bevel=0.03)
    mb_red.add_box(0, -10.42, z_roof0 + 0.55, 29.2, 0.14, 0.42, bevel=0.012)
    mb_gold.add_box(0, -10.50, z_roof0 + 0.55, 7.2, 0.12, 0.85, bevel=0.015)

    # Sweeping cantilevered flying-wing roof (curved upward toward both ends & corners!)
    z_roof1 = z_roof0 + 1.1
    z_roof2 = z_roof1 + 3.6
    # Use multi-segment curved roof for graceful modern-Chinese sweeping wing silhouette
    n_u, n_v = 12, 5
    hw_b, hd_b = 17.4, 12.2
    hw_t, hd_t = 10.2, 4.8
    for side in ('S', 'N', 'E', 'W'):
        gt, gb = [], []
        for j in range(n_v + 1):
            t = j / n_v
            rt, rb = [], []
            for i in range(n_u + 1):
                s = -1.0 + 2.0 * (i / n_u)
                cz = z_roof1 + (z_roof2 - z_roof1) * (0.45 * t + 0.55 * (t ** 1.7))
                lift = 0.85 * (abs(s) ** 2.4) * ((1.0 - t) ** 1.6)
                flare = 0.55 * (abs(s) ** 2.4) * ((1.0 - t) ** 1.6)
                hw = hw_b + (hw_t - hw_b) * t + flare
                hd = hd_b + (hd_t - hd_b) * t + flare
                if side == 'S':
                    p = Vector((s * hw, -hd, cz + lift))
                elif side == 'N':
                    p = Vector((-s * hw, hd, cz + lift))
                elif side == 'E':
                    p = Vector((hw, s * hd, cz + lift))
                else:
                    p = Vector((-hw, -s * hd, cz + lift))
                rt.append(mb_tile.bm.verts.new(p))
                rb.append(mb_bronze.bm.verts.new(p - Vector((0, 0, 0.36))))
            gt.append(rt)
            gb.append(rb)
        for j in range(n_v):
            for i in range(n_u):
                ft = mb_tile.bm.faces.new((gt[j][i], gt[j][i + 1], gt[j + 1][i + 1], gt[j + 1][i]))
                ft.normal_update()
                for l in ft.loops:
                    co = l.vert.co
                    l[mb_tile.uv_layer].uv = (co.x / 3.0, (co.y + co.z) / 3.0)
                    l[mb_tile.col_layer] = w2.wall_weathering(co, ft.normal)
                fb = mb_bronze.bm.faces.new((gb[j][i], gb[j + 1][i], gb[j + 1][i + 1], gb[j][i + 1]))
                fb.normal_update()
                for l in fb.loops:
                    co = l.vert.co
                    l[mb_bronze.uv_layer].uv = (co.x / 3.0, co.y / 3.0)
                    l[mb_bronze.col_layer] = (0.76, 0.76, 0.74, 1.0)
    # Upper crown skylight lantern atop the grand roof
    mb_bronze.add_box(0, 0, z_roof2 + 0.45, hw_t * 2.0 + 0.4, hd_t * 2.0 + 0.4, 1.0, bevel=0.03)
    mb_gold.add_box(0, -hd_t - 0.22, z_roof2 + 0.45, hw_t * 1.85, 0.12, 0.26, bevel=0.012)
    mb_tile.add_box(0, 0, z_roof2 + 1.05, hw_t * 2.1, hd_t * 2.1, 0.28, bevel=0.025)

    for mb in (mb_sp, mb_gran, mb_bronze, mb_tile, mb_red, mb_trim, mb_glass, mb_int, mb_gold):
        mb.finalize()
    return w2.export_glb(os.path.join(MODEL_OUT, "W3_04_hedong_grand_theater_hero.glb"))


if __name__ == "__main__":
    print("=== Building Wave-3 AAA Hero Buildings (Full Wave-1/v2 Standard) ===")
    build_w3_01_mall_plaza()
    build_w3_02_cbd_office_tower()
    build_w3_03_industrial_factory()
    build_w3_04_hedong_grand_theater()
    print("=== Wave-3 All 4 AAA Hero GLBs Exported! ===")
