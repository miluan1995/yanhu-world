#!/usr/bin/env python3
"""
Bake 2K (2048x2048) AAA PBR Texture & Trim Sheet Pack for Yuncheng Yanhu (yanhu-world).
Generates:
  1. yanhu_trim_sheet_2k_{color,normal,orm}.png  (8 horizontal bands, 256px each)
  2. yanhu_wall_tile_2k_{color,normal,orm}.png   (4m x 4m tileable Yuncheng ceramic strip tiles)
  3. yanhu_wall_granite_2k_{color,normal,orm}.png (3.6m x 3.6m dry-hung granite cladding)
  4. yanhu_wall_plaster_2k_{color,normal,orm}.png (4m x 4m weathered North China cement plaster)
  5. yanhu_interior_atlas_2k.png + yanhu_interior_emissive_2k.png (4x4 perspective rooms)
"""
import os
import math
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

OUT_DIR = "/working_dir/c_3404746444e6f863/artifacts/file_generation/ttl=63d/intermediate/yanhu_pbr_2k"
os.makedirs(OUT_DIR, exist_ok=True)
SIZE = 2048


def tileable_noise(size, grid, seed=0):
    """Smooth tileable 2D value noise in [0, 1]."""
    rng = np.random.default_rng(seed)
    base = rng.random((grid, grid), dtype=np.float32)
    # Bilinear/bicubic-like smooth upsampling via periodic FFT or PIL wrap
    # Pad by 2 cells periodically for seamless bicubic resize
    pad = 2
    padded = np.pad(base, pad, mode="wrap")
    cell = size / grid
    target = int(round((grid + 2 * pad) * cell))
    img = Image.fromarray((padded * 255.0).astype(np.uint8), mode="L")
    img = img.resize((target, target), Image.Resampling.BICUBIC)
    arr = np.asarray(img, dtype=np.float32) / 255.0
    off = int(round(pad * cell))
    return arr[off:off + size, off:off + size]


def fbm(size, octaves=((8, 0.5), (16, 0.25), (32, 0.15), (64, 0.10)), seed=42):
    out = np.zeros((size, size), dtype=np.float32)
    wsum = 0.0
    for i, (g, w) in enumerate(octaves):
        out += tileable_noise(size, g, seed + i * 97) * w
        wsum += w
    return np.clip(out / max(wsum, 1e-6), 0.0, 1.0)


def height_to_normal(h, strength=2.5):
    """Convert tileable heightfield [0,1] to OpenGL tangent-space RGB normal map."""
    # Sobel-like wrapped gradients
    dx = (np.roll(h, -1, axis=1) - np.roll(h, 1, axis=1)) * 0.5 * strength
    dy = (np.roll(h, -1, axis=0) - np.roll(h, 1, axis=0)) * 0.5 * strength
    # OpenGL normal: +X right, +Y up (so invert image dy)
    nx = -dx
    ny = dy
    nz = np.ones_like(h)
    inv_len = 1.0 / np.sqrt(nx * nx + ny * ny + nz * nz + 1e-8)
    nx *= inv_len
    ny *= inv_len
    nz *= inv_len
    rgb = np.stack([(nx * 0.5 + 0.5), (ny * 0.5 + 0.5), (nz * 0.5 + 0.5)], axis=-1)
    return np.clip(rgb * 255.0, 0, 255).astype(np.uint8)


def save_pbr(prefix, color_rgb, height, ao, rough, metal, normal_strength=3.0):
    Image.fromarray(np.clip(color_rgb * 255.0, 0, 255).astype(np.uint8), mode="RGB").save(
        os.path.join(OUT_DIR, f"{prefix}_color.png"), optimize=True
    )
    Image.fromarray(height_to_normal(height, strength=normal_strength), mode="RGB").save(
        os.path.join(OUT_DIR, f"{prefix}_normal.png"), optimize=True
    )
    orm = np.stack([
        np.clip(ao, 0.0, 1.0),
        np.clip(rough, 0.0, 1.0),
        np.clip(metal, 0.0, 1.0),
    ], axis=-1)
    Image.fromarray((orm * 255.0).astype(np.uint8), mode="RGB").save(
        os.path.join(OUT_DIR, f"{prefix}_orm.png"), optimize=True
    )
    print(f"Saved {prefix}_{{color,normal,orm}}.png")


def bake_wall_ceramic_tiles():
    """Yuncheng 1990s-2000s exterior ceramic strip tiles (4m x 4m)."""
    cols, rows = 20, 64  # ~20cm wide x 6.25cm tall strip tiles
    rng = np.random.default_rng(101)
    y_idx = np.arange(SIZE)[:, None]
    x_idx = np.arange(SIZE)[None, :]

    row_h = SIZE / rows
    col_w = SIZE / cols
    row_id = np.floor(y_idx / row_h).astype(np.int32)
    # Stagger every odd row by half a tile (running bond)
    x_shifted = (x_idx + (row_id % 2) * (col_w * 0.5)) % SIZE
    col_id = np.floor(x_shifted / col_w).astype(np.int32)

    u_local = (x_shifted % col_w) / col_w
    v_local = (y_idx % row_h) / row_h

    # Grout line widths (approx 4-5mm real world)
    gx = 0.028
    gy = 0.085
    # Smooth beveled tile edge
    ex = np.minimum(u_local, 1.0 - u_local)
    ey = np.minimum(v_local, 1.0 - v_local)
    bx = np.clip((ex - gx) / 0.025, 0.0, 1.0)
    by = np.clip((ey - gy) / 0.065, 0.0, 1.0)
    tile_mask = bx * by

    # Per-tile subtle tonal & roughness variation
    tile_tone = rng.normal(0.0, 0.032, size=(rows, cols)).astype(np.float32)
    tile_warm = rng.normal(0.0, 0.015, size=(rows, cols)).astype(np.float32)
    tile_dirty = (rng.random(size=(rows, cols)) < 0.035).astype(np.float32) * rng.uniform(0.06, 0.14, size=(rows, cols)).astype(np.float32)
    tone_map = tile_tone[row_id % rows, col_id % cols]
    warm_map = tile_warm[row_id % rows, col_id % cols]
    dirty_map = tile_dirty[row_id % rows, col_id % cols]

    # Macro weathering + vertical rain wash
    n_macro = fbm(SIZE, ((4, 0.45), (12, 0.3), (32, 0.15), (96, 0.1)), seed=202)
    n_streaks = fbm(SIZE, ((32, 0.6), (64, 0.4)), seed=203)
    # Stretch vertically for subtle rain wash
    streak_1d = np.mean(n_streaks, axis=0, keepdims=True)
    rain_wash = 0.65 * streak_1d + 0.35 * n_macro
    micro = tileable_noise(SIZE, 256, seed=204)

    # Warm Yuncheng off-white/cream strip tile base (#D9D1C3)
    tile_r = 0.84 + tone_map + warm_map - dirty_map - (rain_wash - 0.5) * 0.11 - (1.0 - micro) * 0.02
    tile_g = 0.80 + tone_map - dirty_map * 1.05 - (rain_wash - 0.5) * 0.12 - (1.0 - micro) * 0.02
    tile_b = 0.74 + tone_map - warm_map * 0.8 - dirty_map * 1.10 - (rain_wash - 0.5) * 0.13 - (1.0 - micro) * 0.02

    # Dark cement mortar grout (#66625B)
    grout_n = 0.38 + (micro - 0.5) * 0.08 - (rain_wash - 0.5) * 0.08
    grout_r = grout_n * 1.04
    grout_g = grout_n * 1.01
    grout_b = grout_n * 0.95

    r = tile_r * tile_mask + grout_r * (1.0 - tile_mask)
    g = tile_g * tile_mask + grout_g * (1.0 - tile_mask)
    b = tile_b * tile_mask + grout_b * (1.0 - tile_mask)
    color = np.stack([r, g, b], axis=-1)

    # Slight pillow curvature on glazed tile + deep grout recess
    pillow = np.sin(np.clip(u_local, 0, 1) * math.pi) * np.sin(np.clip(v_local, 0, 1) * math.pi)
    height = tile_mask * (0.78 + 0.12 * pillow + 0.04 * micro) + (1.0 - tile_mask) * (0.20 + 0.08 * micro)
    ao = tile_mask * (0.94 - 0.08 * rain_wash) + (1.0 - tile_mask) * 0.45
    rough = tile_mask * (0.36 + 0.16 * rain_wash + 0.08 * dirty_map + 0.05 * micro) + (1.0 - tile_mask) * 0.92
    metal = np.zeros((SIZE, SIZE), dtype=np.float32)

    save_pbr("yanhu_wall_tile_2k", color, height, ao, rough, metal, normal_strength=4.2)


def bake_wall_granite():
    """Dry-hung Yuncheng dark-grey granite cladding (3.6m x 3.6m, 6x4 panels)."""
    cols, rows = 6, 4
    rng = np.random.default_rng(301)
    y_idx = np.arange(SIZE)[:, None]
    x_idx = np.arange(SIZE)[None, :]
    col_w = SIZE / cols
    row_h = SIZE / rows
    col_id = np.floor(x_idx / col_w).astype(np.int32)
    row_id = np.floor(y_idx / row_h).astype(np.int32)
    u_l = (x_idx % col_w) / col_w
    v_l = (y_idx % row_h) / row_h

    # Crisp 8mm recessed dark silicone joint
    ex = np.minimum(u_l, 1.0 - u_l)
    ey = np.minimum(v_l, 1.0 - v_l)
    bx = np.clip((ex - 0.008) / 0.010, 0.0, 1.0)
    by = np.clip((ey - 0.006) / 0.008, 0.0, 1.0)
    panel_mask = bx * by

    # Per-slab tonal difference (real dry-hung granite always varies slightly slab-to-slab)
    slab_var = rng.normal(0.0, 0.025, size=(rows, cols)).astype(np.float32)[row_id % rows, col_id % cols]

    # Fine crystalline granite speckle
    s1 = tileable_noise(SIZE, 512, seed=302)
    s2 = tileable_noise(SIZE, 256, seed=303)
    s3 = fbm(SIZE, ((8, 0.5), (24, 0.3), (64, 0.2)), seed=304)
    # High-contrast salt-and-pepper mineral grain
    quartz = (s1 > 0.72).astype(np.float32) * 0.14
    mica = (s2 < 0.25).astype(np.float32) * -0.10
    base = 0.34 + slab_var + (s3 - 0.5) * 0.08 + quartz + mica

    r = base * 1.02 * panel_mask + 0.08 * (1.0 - panel_mask)
    g = base * 1.00 * panel_mask + 0.08 * (1.0 - panel_mask)
    b = base * 0.97 * panel_mask + 0.09 * (1.0 - panel_mask)
    color = np.stack([r, g, b], axis=-1)

    height = panel_mask * (0.85 + 0.06 * s1 + 0.04 * s3) + (1.0 - panel_mask) * 0.12
    ao = panel_mask * (0.95 - 0.06 * (1.0 - s3)) + (1.0 - panel_mask) * 0.28
    rough = panel_mask * (0.34 + 0.14 * s2 - 0.06 * quartz) + (1.0 - panel_mask) * 0.88
    metal = np.zeros((SIZE, SIZE), dtype=np.float32)

    save_pbr("yanhu_wall_granite_2k", color, height, ao, rough, metal, normal_strength=3.6)


def bake_wall_plaster():
    """Weathered North China cement plaster & roof/balcony concrete."""
    n1 = fbm(SIZE, ((4, 0.4), (12, 0.3), (32, 0.2), (128, 0.1)), seed=401)
    n2 = tileable_noise(SIZE, 384, seed=402)
    n3 = fbm(SIZE, ((8, 0.5), (48, 0.5)), seed=403)

    base = 0.68 + (n1 - 0.5) * 0.16 + (n2 - 0.5) * 0.05
    r = base * 1.02 - (n3 - 0.5) * 0.03
    g = base * 1.00 - (n3 - 0.5) * 0.03
    b = base * 0.95 - (n3 - 0.5) * 0.02
    color = np.stack([r, g, b], axis=-1)

    height = 0.5 + (n1 - 0.5) * 0.25 + (n2 - 0.5) * 0.20
    ao = 0.88 + 0.12 * n1
    rough = 0.78 + 0.16 * (1.0 - n1) + 0.05 * n2
    metal = np.zeros((SIZE, SIZE), dtype=np.float32)

    save_pbr("yanhu_wall_plaster_2k", color, height, ao, rough, metal, normal_strength=2.4)


def bake_trim_sheet():
    """
    8-band horizontal 2K Yuncheng Trim Sheet (each band = 256px tall).
    Row 0 (y 0..256):    Parapet concrete coping & drip groove
    Row 1 (y 256..512):  Aluminum window frames (top: silver anodized, bot: dark bronze/charcoal)
    Row 2 (y 512..768):  Brushed stainless steel cage/rail + dark iron AC bracket
    Row 3 (y 768..1024): Galvanized corrugated roller shutter + shutter box
    Row 4 (y 1024..1280): Shopfront ACP fascia + awning trim
    Row 5 (y 1280..1536): PVC downpipe + iron clamp + AC conduit
    Row 6 (y 1536..1792): Concrete belt course / window sill / worn steps
    Row 7 (y 1792..2048): Jinnan dark aged timber + dressed bluestone
    """
    color = np.zeros((SIZE, SIZE, 3), dtype=np.float32)
    height = np.full((SIZE, SIZE), 0.5, dtype=np.float32)
    ao = np.ones((SIZE, SIZE), dtype=np.float32)
    rough = np.full((SIZE, SIZE), 0.7, dtype=np.float32)
    metal = np.zeros((SIZE, SIZE), dtype=np.float32)

    n_med = fbm(SIZE, ((8, 0.45), (24, 0.35), (64, 0.2)), seed=501)
    n_fine = tileable_noise(SIZE, 384, seed=502)
    # Horizontal brushed metal grain
    n_brush = tileable_noise(SIZE, 64, seed=503)
    n_brush = np.mean(n_brush.reshape(SIZE, 8, SIZE // 8), axis=2)
    n_brush = np.repeat(n_brush, SIZE // 8, axis=1)

    bh = 256

    # --- Band 0: Concrete Parapet Coping & Drip Groove (y 0..256) ---
    y0, y1 = 0, bh
    v = np.linspace(0, 1, bh)[:, None]
    drip = np.exp(-((v - 0.78) / 0.035) ** 2)
    bevel = np.minimum(v / 0.08, (1.0 - v) / 0.08)
    bevel = np.clip(bevel, 0.0, 1.0)
    base = 0.62 + (n_med[y0:y1] - 0.5) * 0.16 + (n_fine[y0:y1] - 0.5) * 0.06 - drip * 0.22
    color[y0:y1, :, 0] = base * 1.01
    color[y0:y1, :, 1] = base * 0.99
    color[y0:y1, :, 2] = base * 0.95
    height[y0:y1] = 0.55 + 0.25 * bevel - 0.38 * drip + (n_fine[y0:y1] - 0.5) * 0.08
    ao[y0:y1] = 0.92 - 0.45 * drip
    rough[y0:y1] = 0.80 + 0.12 * n_med[y0:y1]

    # --- Band 1: Aluminum Window Frames (y 256..512) ---
    y0, y1 = bh, 2 * bh
    v = np.linspace(0, 1, bh)[:, None]
    # Top half: silver anodized aluminum; Bottom half: dark charcoal/bronze broken-bridge aluminum
    is_dark = (v > 0.5).astype(np.float32)
    gasket = (np.abs(v - 0.44) < 0.035) | (np.abs(v - 0.92) < 0.035)
    gasket_f = gasket.astype(np.float32)
    groove = np.exp(-((v - 0.25) / 0.025) ** 2) + np.exp(-((v - 0.72) / 0.025) ** 2)
    silver_c = 0.76 + (n_brush[y0:y1] - 0.5) * 0.06
    dark_c = 0.20 + (n_brush[y0:y1] - 0.5) * 0.04
    base = silver_c * (1.0 - is_dark) + dark_c * is_dark
    base = base * (1.0 - gasket_f) + 0.06 * gasket_f
    color[y0:y1, :, 0] = base * (1.0 - 0.02 * is_dark)
    color[y0:y1, :, 1] = base
    color[y0:y1, :, 2] = base * (1.02 - 0.02 * is_dark)
    height[y0:y1] = 0.72 - 0.28 * groove - 0.22 * gasket_f
    ao[y0:y1] = 0.95 - 0.35 * groove - 0.35 * gasket_f
    rough[y0:y1] = (0.30 * (1.0 - is_dark) + 0.36 * is_dark) * (1.0 - gasket_f) + 0.82 * gasket_f
    metal[y0:y1] = (0.82 * (1.0 - is_dark) + 0.72 * is_dark) * (1.0 - gasket_f)

    # --- Band 2: Brushed Stainless Steel & Dark Painted Iron (y 512..768) ---
    y0, y1 = 2 * bh, 3 * bh
    v = np.linspace(0, 1, bh)[:, None]
    is_iron = (v > 0.55).astype(np.float32)
    ss_c = 0.80 + (n_brush[y0:y1] - 0.5) * 0.08
    rust = np.clip((n_med[y0:y1] - 0.62) * 3.0, 0.0, 1.0) * is_iron
    ir_r = 0.20 + 0.30 * rust
    ir_g = 0.21 + 0.14 * rust
    ir_b = 0.22 + 0.04 * rust
    color[y0:y1, :, 0] = ss_c * (1.0 - is_iron) + ir_r * is_iron
    color[y0:y1, :, 1] = ss_c * (1.0 - is_iron) + ir_g * is_iron
    color[y0:y1, :, 2] = ss_c * 1.02 * (1.0 - is_iron) + ir_b * is_iron
    height[y0:y1] = 0.65 + (n_fine[y0:y1] - 0.5) * 0.06 * is_iron
    ao[y0:y1] = 0.95 - 0.10 * rust
    rough[y0:y1] = 0.24 * (1.0 - is_iron) + (0.48 + 0.35 * rust) * is_iron
    metal[y0:y1] = 0.90 * (1.0 - is_iron) + (0.70 - 0.50 * rust) * is_iron

    # --- Band 3: Galvanized Corrugated Roller Shutter (y 768..1024) ---
    y0, y1 = 3 * bh, 4 * bh
    v = np.linspace(0, 1, bh)[:, None]
    slats = 10.0
    slat_phase = (v * slats) % 1.0
    # Concave corrugated metal profile with sharp seam shadow
    slat_h = np.sin(slat_phase * math.pi) ** 0.75
    seam = (slat_phase < 0.09).astype(np.float32)
    dust = (v ** 1.6) * 0.16 * n_med[y0:y1]
    base = 0.62 + 0.06 * slat_h - 0.28 * seam - dust + (n_brush[y0:y1] - 0.5) * 0.05
    color[y0:y1, :, 0] = base * 0.99
    color[y0:y1, :, 1] = base * 1.00
    color[y0:y1, :, 2] = base * 1.02
    height[y0:y1] = 0.25 + 0.62 * slat_h * (1.0 - seam)
    ao[y0:y1] = 0.96 - 0.62 * seam
    rough[y0:y1] = 0.38 + 0.28 * dust + 0.20 * seam
    metal[y0:y1] = 0.76 * (1.0 - dust * 1.5)

    # --- Band 4: Shopfront ACP Fascia & Awning Trim (y 1024..1280) ---
    y0, y1 = 4 * bh, 5 * bh
    v = np.linspace(0, 1, bh)[:, None]
    u = np.linspace(0, 1, SIZE)[None, :]
    # Subtle vertical panel joints every 1/8 of width
    v_seam = (np.abs(((u * 8.0) % 1.0) - 0.5) > 0.485).astype(np.float32)
    h_seam = (np.abs(v - 0.5) < 0.018).astype(np.float32)
    seams = np.maximum(v_seam, h_seam)
    # Deep matte slate-charcoal ACP top, warm bronze-grey bottom
    is_bot = (v > 0.5).astype(np.float32)
    c_top = np.array([0.16, 0.19, 0.23], dtype=np.float32)
    c_bot = np.array([0.28, 0.26, 0.24], dtype=np.float32)
    for ch in range(3):
        c_val = c_top[ch] * (1.0 - is_bot) + c_bot[ch] * is_bot + (n_med[y0:y1] - 0.5) * 0.03
        color[y0:y1, :, ch] = c_val * (1.0 - seams) + 0.04 * seams
    height[y0:y1] = 0.75 * (1.0 - seams) + 0.18 * seams
    ao[y0:y1] = 0.95 - 0.60 * seams
    rough[y0:y1] = 0.42 + 0.12 * n_med[y0:y1]
    metal[y0:y1] = 0.35 * (1.0 - seams)

    # --- Band 5: PVC Downpipe & AC Conduit (y 1280..1536) ---
    y0, y1 = 5 * bh, 6 * bh
    v = np.linspace(0, 1, bh)[:, None]
    base = 0.78 - 0.12 * n_med[y0:y1] + (n_fine[y0:y1] - 0.5) * 0.03
    color[y0:y1, :, 0] = base * 1.00
    color[y0:y1, :, 1] = base * 1.00
    color[y0:y1, :, 2] = base * 0.98
    height[y0:y1] = 0.60 + (n_fine[y0:y1] - 0.5) * 0.04
    ao[y0:y1] = 0.94
    rough[y0:y1] = 0.46 + 0.18 * n_med[y0:y1]

    # --- Band 6: Cast Concrete Belt Course, Window Sill & Steps (y 1536..1792) ---
    y0, y1 = 6 * bh, 7 * bh
    v = np.linspace(0, 1, bh)[:, None]
    # Horizontal sill nose + shadow lip
    lip = np.exp(-((v - 0.18) / 0.05) ** 2)
    under = np.exp(-((v - 0.32) / 0.06) ** 2)
    grime = np.clip((v - 0.35) * 1.4, 0.0, 1.0) * n_med[y0:y1] * 0.18
    base = 0.58 + (n_med[y0:y1] - 0.5) * 0.15 + (n_fine[y0:y1] - 0.5) * 0.07 + 0.08 * lip - 0.14 * under - grime
    color[y0:y1, :, 0] = base * 1.01
    color[y0:y1, :, 1] = base * 0.99
    color[y0:y1, :, 2] = base * 0.95
    height[y0:y1] = 0.52 + 0.32 * lip - 0.25 * under + (n_fine[y0:y1] - 0.5) * 0.10
    ao[y0:y1] = 0.92 - 0.38 * under - 0.18 * grime
    rough[y0:y1] = 0.82 + 0.12 * n_fine[y0:y1]

    # --- Band 7: Jinnan Aged Timber & Carved Bluestone (y 1792..2048) ---
    y0, y1 = 7 * bh, 8 * bh
    v = np.linspace(0, 1, bh)[:, None]
    is_stone = (v > 0.5).astype(np.float32)
    wood_g = n_brush[y0:y1] * 0.7 + n_fine[y0:y1] * 0.3
    w_r = 0.26 + 0.10 * wood_g
    w_g = 0.15 + 0.06 * wood_g
    w_b = 0.10 + 0.04 * wood_g
    s_v = 0.36 + (n_med[y0:y1] - 0.5) * 0.12 + (n_fine[y0:y1] - 0.5) * 0.06
    color[y0:y1, :, 0] = w_r * (1.0 - is_stone) + s_v * 0.96 * is_stone
    color[y0:y1, :, 1] = w_g * (1.0 - is_stone) + s_v * 0.99 * is_stone
    color[y0:y1, :, 2] = w_b * (1.0 - is_stone) + s_v * 1.04 * is_stone
    height[y0:y1] = 0.50 + (wood_g - 0.5) * 0.18 * (1.0 - is_stone) + (n_fine[y0:y1] - 0.5) * 0.18 * is_stone
    ao[y0:y1] = 0.90
    rough[y0:y1] = 0.72 * (1.0 - is_stone) + 0.86 * is_stone

    save_pbr("yanhu_trim_sheet_2k", color, height, ao, rough, metal, normal_strength=3.2)


def bake_interior_atlas():
    """
    Bake 2048x2048 4x4 perspective interior room atlas + emissive map.
    Each 512x512 cell is a crisp 1-point perspective room with ceiling, walls, floor,
    curtains/blinds/shelves, and realistic warm or cool interior lighting.
    """
    img = Image.new("RGB", (SIZE, SIZE), (24, 24, 28))
    emi = Image.new("RGB", (SIZE, SIZE), (0, 0, 0))
    draw = ImageDraw.Draw(img)
    edraw = ImageDraw.Draw(emi)

    cell = 512
    # 16 curated room definitions: (kind, lit_strength, wall_col, curtain_col, light_col)
    rooms = [
        # Row 0: Residential living/bedrooms (warm curtains, mix of lit & daytime dim)
        ("res_curtain", 0.85, (198, 184, 162), (226, 212, 186), (255, 224, 168)),
        ("res_curtain", 0.25, (150, 146, 138), (175, 184, 192), (255, 228, 180)),
        ("res_blinds",  0.70, (186, 178, 165), (214, 208, 196), (255, 232, 188)),
        ("res_curtain", 0.15, (132, 128, 122), (195, 168, 148), (240, 210, 160)),
        # Row 1: Residential mix
        ("res_curtain", 0.60, (192, 182, 168), (218, 214, 206), (255, 230, 185)),
        ("res_curtain", 0.18, (140, 144, 148), (162, 172, 184), (220, 228, 240)),
        ("res_curtain", 0.90, (206, 188, 160), (230, 206, 172), (255, 214, 148)),
        ("res_blinds",  0.30, (155, 152, 146), (188, 186, 180), (245, 235, 210)),
        # Row 2: Ground-floor Yuncheng street shops
        ("shop_mart",   1.00, (226, 230, 234), (200, 72, 58),   (242, 248, 255)),
        ("shop_noodle", 1.00, (218, 192, 154), (176, 86, 46),   (255, 220, 158)),
        ("shop_pharm",  1.00, (232, 238, 236), (48, 148, 108),  (235, 252, 246)),
        ("shop_salon",  0.90, (206, 202, 196), (72, 82, 96),    (255, 238, 206)),
        # Row 3: Balcony / stairwell / office
        ("balcony_int", 0.25, (165, 160, 152), (196, 190, 182), (255, 232, 192)),
        ("stairwell",   0.55, (168, 164, 156), (132, 128, 122), (255, 218, 152)),
        ("office_lit",  0.80, (210, 214, 218), (195, 200, 206), (235, 245, 255)),
        ("res_curtain", 0.45, (176, 168, 156), (204, 194, 180), (255, 224, 174)),
    ]

    for idx, (kind, lit, wcol, accent, lcol) in enumerate(rooms):
        r_i, c_i = divmod(idx, 4)
        x0, y0 = c_i * cell, r_i * cell
        x1, y1 = x0 + cell, y0 + cell
        # Back wall inset rectangle (1-point perspective)
        bx0, by0 = x0 + 112, y0 + 96
        bx1, by1 = x1 - 112, y1 - 96

        def scale_c(c, f):
            return tuple(int(np.clip(v * f, 0, 255)) for v in c)

        amb = 0.28 + 0.72 * lit
        ceil_c = scale_c((232, 230, 224), amb * 0.95)
        back_c = scale_c(wcol, amb * 0.72)
        side_l = scale_c(wcol, amb * 0.56)
        side_r = scale_c(wcol, amb * 0.62)
        floor_c = scale_c((128, 108, 86) if "shop" not in kind else (172, 170, 164), amb * 0.52)

        # Ceiling, floor, left wall, right wall, back wall
        draw.polygon([(x0, y0), (x1, y0), (bx1, by0), (bx0, by0)], fill=ceil_c)
        draw.polygon([(x0, y1), (x1, y1), (bx1, by1), (bx0, by1)], fill=floor_c)
        draw.polygon([(x0, y0), (bx0, by0), (bx0, by1), (x0, y1)], fill=side_l)
        draw.polygon([(x1, y0), (bx1, by0), (bx1, by1), (x1, y1)], fill=side_r)
        draw.rectangle([bx0, by0, bx1, by1], fill=back_c)

        # Ceiling light fixture
        lx0, ly0, lx1, ly1 = x0 + 188, y0 + 28, x1 - 188, y0 + 62
        draw.rectangle([lx0, ly0, lx1, ly1], fill=scale_c(lcol, 0.35 + 0.65 * lit))
        if lit > 0.35:
            edraw.rectangle([lx0, ly0, lx1, ly1], fill=scale_c(lcol, lit))
            # Soft ambient room bounce on back wall
            edraw.rectangle([bx0 + 10, by0 + 10, bx1 - 10, by1 - 10], fill=scale_c(lcol, lit * 0.24))

        if kind == "res_curtain":
            # Back wall framed picture or cabinet
            draw.rectangle([bx0 + 48, by0 + 55, bx0 + 135, by0 + 135], fill=scale_c((115, 96, 78), amb))
            draw.rectangle([bx0 + 170, by0 + 95, bx1 - 24, by1], fill=scale_c((136, 108, 82), amb * 0.85))
            # Left & right draped curtains near foreground window edge
            cw = 104
            for cx in range(x0, x0 + cw, 16):
                shade = 0.82 + 0.18 * math.sin((cx - x0) * 0.25)
                draw.rectangle([cx, y0, cx + 16, y1], fill=scale_c(accent, amb * shade * 0.88))
            for cx in range(x1 - cw, x1, 16):
                shade = 0.82 + 0.18 * math.sin((cx - (x1 - cw)) * 0.25)
                draw.rectangle([cx, y0, cx + 16, y1], fill=scale_c(accent, amb * shade * 0.88))
        elif kind == "res_blinds":
            for sy in range(y0 + 8, y0 + 270, 22):
                draw.rectangle([x0 + 12, sy, x1 - 12, sy + 13], fill=scale_c(accent, amb * 0.85))
                draw.line([(x0 + 12, sy + 14), (x1 - 12, sy + 14)], fill=scale_c((80, 78, 72), amb), width=2)
        elif kind == "shop_mart":
            # Supermarket shelves with colorful product blocks
            palette = [(214, 62, 54), (242, 190, 48), (52, 138, 206), (68, 168, 92), (235, 232, 224)]
            for s_row, sy in enumerate(range(by0 + 45, by1 - 20, 56)):
                draw.rectangle([bx0 + 12, sy + 38, bx1 - 12, sy + 46], fill=(175, 178, 182))
                for p_i, px in enumerate(range(bx0 + 18, bx1 - 36, 32)):
                    col = palette[(s_row * 5 + p_i) % len(palette)]
                    draw.rectangle([px, sy + 6, px + 24, sy + 37], fill=col)
            # Bright shop fluorescent tubes
            edraw.rectangle([x0 + 80, y0 + 26, x1 - 80, y0 + 50], fill=(245, 250, 255))
            edraw.rectangle([bx0, by0, bx1, by1], fill=(110, 118, 126))
        elif kind == "shop_noodle":
            # Warm Yuncheng noodle shop counter + illuminated menu board
            draw.rectangle([bx0 + 24, by0 + 22, bx1 - 24, by0 + 92], fill=(215, 72, 46))
            edraw.rectangle([bx0 + 28, by0 + 26, bx1 - 28, by0 + 88], fill=(255, 188, 108))
            draw.rectangle([bx0 + 10, by1 - 108, bx1 - 10, by1], fill=(158, 108, 66))
            # Pendant lamps
            for px in (x0 + 170, x0 + 340):
                draw.ellipse([px - 22, y0 + 62, px + 22, y0 + 96], fill=(255, 224, 152))
                edraw.ellipse([px - 18, y0 + 66, px + 18, y0 + 92], fill=(255, 212, 132))
            edraw.rectangle([bx0 + 10, by0 + 95, bx1 - 10, by1 - 10], fill=(140, 108, 68))
        elif kind == "shop_pharm":
            # Crisp pharmacy shelves + green cross header
            draw.rectangle([bx0 + 16, by0 + 18, bx1 - 16, by0 + 72], fill=(42, 152, 108))
            edraw.rectangle([bx0 + 20, by0 + 22, bx1 - 20, by0 + 68], fill=(95, 220, 175))
            for sy in range(by0 + 92, by1 - 16, 48):
                draw.rectangle([bx0 + 18, sy, bx1 - 18, sy + 36], fill=(224, 232, 230))
            edraw.rectangle([x0 + 75, y0 + 24, x1 - 75, y0 + 52], fill=(238, 255, 248))
            edraw.rectangle([bx0 + 12, by0 + 76, bx1 - 12, by1 - 12], fill=(110, 132, 126))
        elif kind == "shop_salon":
            # Mirror + warm side sconces
            draw.rectangle([bx0 + 55, by0 + 36, bx1 - 55, by1 - 56], fill=(176, 188, 198))
            edraw.rectangle([bx0 + 30, by0 + 50, bx0 + 44, by1 - 70], fill=(255, 230, 175))
            edraw.rectangle([bx1 - 44, by0 + 50, bx1 - 30, by1 - 70], fill=(255, 230, 175))
            edraw.rectangle([bx0 + 10, by0 + 20, bx1 - 10, by1 - 20], fill=(108, 100, 88))
        elif kind == "office_lit":
            for sy in range(y0 + 12, y0 + 190, 20):
                draw.rectangle([x0 + 8, sy, x1 - 8, sy + 11], fill=scale_c(accent, 0.9))
            edraw.rectangle([x0 + 90, y0 + 22, x1 - 90, y0 + 46], fill=(225, 240, 255))
            edraw.rectangle([bx0 + 15, by0 + 15, bx1 - 15, by1 - 15], fill=(82, 94, 108))

        # Subtle depth vignette around cell perimeter
        draw.rectangle([x0, y0, x1 - 1, y1 - 1], outline=(16, 16, 18), width=4)

    img = img.filter(ImageFilter.GaussianBlur(radius=0.8))
    emi = emi.filter(ImageFilter.GaussianBlur(radius=2.2))
    img.save(os.path.join(OUT_DIR, "yanhu_interior_atlas_2k.png"), optimize=True)
    emi.save(os.path.join(OUT_DIR, "yanhu_interior_emissive_2k.png"), optimize=True)
    print("Saved yanhu_interior_atlas_2k.png & yanhu_interior_emissive_2k.png")


if __name__ == "__main__":
    bake_wall_ceramic_tiles()
    bake_wall_granite()
    bake_wall_plaster()
    bake_trim_sheet()
    bake_interior_atlas()
    print("ALL 2K PBR & TRIM ASSETS BAKED:", OUT_DIR)
