#!/usr/bin/env python3
"""
Bake 4 additional 2K (2048x2048) AAA PBR texture sets for Wave-1 remaining 3 hero masters:
  1. yanhu_wall_qingbrick_2k_{color,normal,orm}.png  (Jinnan grey-blue brick masonry)
  2. yanhu_wall_redbrick_2k_{color,normal,orm}.png   (1980s-90s aged Yuncheng red clay brick)
  3. yanhu_roof_graytile_2k_{color,normal,orm}.png   (Jinnan ribbed grey cylindrical roof tiles)
  4. yanhu_roof_redtile_2k_{color,normal,orm}.png    (Pinggaipo terracotta-red corrugated roof tiles)
"""
import os
import math
import numpy as np
from PIL import Image

OUT_DIR = "/working_dir/c_3404746444e6f863/artifacts/file_generation/ttl=63d/intermediate/yanhu_pbr_2k"
os.makedirs(OUT_DIR, exist_ok=True)
SIZE = 2048


def tileable_noise(size, grid, seed=0):
    rng = np.random.default_rng(seed)
    base = rng.random((grid, grid), dtype=np.float32)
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


def height_to_normal(h, strength=3.0):
    dx = (np.roll(h, -1, axis=1) - np.roll(h, 1, axis=1)) * 0.5 * strength
    dy = (np.roll(h, -1, axis=0) - np.roll(h, 1, axis=0)) * 0.5 * strength
    nx, ny, nz = -dx, dy, np.ones_like(h)
    inv_len = 1.0 / np.sqrt(nx * nx + ny * ny + nz * nz + 1e-8)
    rgb = np.stack([(nx * inv_len * 0.5 + 0.5), (ny * inv_len * 0.5 + 0.5), (nz * inv_len * 0.5 + 0.5)], axis=-1)
    return np.clip(rgb * 255.0, 0, 255).astype(np.uint8)


def save_pbr(prefix, color_rgb, height, ao, rough, metal, normal_strength=3.6):
    Image.fromarray(np.clip(color_rgb * 255.0, 0, 255).astype(np.uint8), mode="RGB").save(
        os.path.join(OUT_DIR, f"{prefix}_color.png"), optimize=True
    )
    Image.fromarray(height_to_normal(height, strength=normal_strength), mode="RGB").save(
        os.path.join(OUT_DIR, f"{prefix}_normal.png"), optimize=True
    )
    orm = np.stack([np.clip(ao, 0.0, 1.0), np.clip(rough, 0.0, 1.0), np.clip(metal, 0.0, 1.0)], axis=-1)
    Image.fromarray((orm * 255.0).astype(np.uint8), mode="RGB").save(
        os.path.join(OUT_DIR, f"{prefix}_orm.png"), optimize=True
    )
    print(f"Saved {prefix}_{{color,normal,orm}}.png")


def bake_brick(prefix, base_rgb, mortar_rgb, seed_base, cols=16, rows=56, rough_base=0.84):
    """Authentic running-bond Shanxi brick masonry (4m x 4m real-world tile)."""
    rng = np.random.default_rng(seed_base)
    y_idx = np.arange(SIZE)[:, None]
    x_idx = np.arange(SIZE)[None, :]

    row_h = SIZE / rows
    col_w = SIZE / cols
    row_id = np.floor(y_idx / row_h).astype(np.int32)
    x_shifted = (x_idx + (row_id % 2) * (col_w * 0.5)) % SIZE
    col_id = np.floor(x_shifted / col_w).astype(np.int32)

    u_l = (x_shifted % col_w) / col_w
    v_l = (y_idx % row_h) / row_h

    # Organic slight mortar irregularity
    wobble = (fbm(SIZE, ((16, 0.5), (64, 0.5)), seed=seed_base + 1) - 0.5) * 0.018
    ex = np.minimum(u_l, 1.0 - u_l) + wobble
    ey = np.minimum(v_l, 1.0 - v_l) + wobble * 1.4
    bx = np.clip((ex - 0.026) / 0.024, 0.0, 1.0)
    by = np.clip((ey - 0.088) / 0.068, 0.0, 1.0)
    brick_mask = bx * by

    # Per-brick color variation (realistic kiln firing spread)
    var_l = rng.normal(0.0, 0.065, size=(rows, cols)).astype(np.float32)[row_id % rows, col_id % cols]
    var_w = rng.normal(0.0, 0.028, size=(rows, cols)).astype(np.float32)[row_id % rows, col_id % cols]
    n_macro = fbm(SIZE, ((4, 0.45), (12, 0.30), (32, 0.15), (96, 0.10)), seed=seed_base + 2)
    n_micro = tileable_noise(SIZE, 384, seed=seed_base + 3)

    br_r = base_rgb[0] + var_l + var_w - (n_macro - 0.5) * 0.14 + (n_micro - 0.5) * 0.06
    br_g = base_rgb[1] + var_l * 0.92 - (n_macro - 0.5) * 0.13 + (n_micro - 0.5) * 0.05
    br_b = base_rgb[2] + var_l * 0.85 - var_w * 0.6 - (n_macro - 0.5) * 0.12 + (n_micro - 0.5) * 0.05

    m_mod = 1.0 + (n_micro - 0.5) * 0.14 - (n_macro - 0.5) * 0.14
    mr, mg, mb = mortar_rgb[0] * m_mod, mortar_rgb[1] * m_mod, mortar_rgb[2] * m_mod

    r = br_r * brick_mask + mr * (1.0 - brick_mask)
    g = br_g * brick_mask + mg * (1.0 - brick_mask)
    b = br_b * brick_mask + mb * (1.0 - brick_mask)
    color = np.stack([r, g, b], axis=-1)

    height = brick_mask * (0.76 + 0.16 * n_micro + 0.08 * n_macro) + (1.0 - brick_mask) * (0.18 + 0.10 * n_micro)
    ao = brick_mask * (0.94 - 0.12 * (1.0 - n_macro)) + (1.0 - brick_mask) * 0.38
    rough = brick_mask * (rough_base + 0.10 * n_micro - 0.06 * n_macro) + (1.0 - brick_mask) * 0.94
    metal = np.zeros((SIZE, SIZE), dtype=np.float32)

    save_pbr(prefix, color, height, ao, rough, metal, normal_strength=4.5)


def bake_corrugated_roof_tiles(prefix, base_rgb, seed_base, cols=24, rows=16, rough_base=0.66):
    """Chinese ribbed grey cylindrical tiles (小青瓦) or Pinggaipo terracotta-red roof tiles."""
    rng = np.random.default_rng(seed_base)
    y_idx = np.arange(SIZE)[:, None]
    x_idx = np.arange(SIZE)[None, :]

    col_w = SIZE / cols
    row_h = SIZE / rows
    col_id = np.floor(x_idx / col_w).astype(np.int32)
    row_id = np.floor(y_idx / row_h).astype(np.int32)

    u_l = (x_idx % col_w) / col_w
    v_l = (y_idx % row_h) / row_h

    # Arched cylindrical tile rib across X + stepped overlap lip along Y
    rib = np.sin(u_l * math.pi) ** 0.72
    trough = (np.abs(u_l - 0.5) > 0.44).astype(np.float32)
    lap_step = 1.0 - v_l  # stepped downward overlap
    lap_shadow = np.exp(-((v_l - 0.04) / 0.045) ** 2)

    var_t = rng.normal(0.0, 0.042, size=(rows, cols)).astype(np.float32)[row_id % rows, col_id % cols]
    n_macro = fbm(SIZE, ((4, 0.45), (16, 0.35), (48, 0.20)), seed=seed_base + 2)
    n_micro = tileable_noise(SIZE, 256, seed=seed_base + 3)

    shade = 0.86 + 0.18 * rib - 0.24 * trough - 0.26 * lap_shadow + var_t - (n_macro - 0.5) * 0.16
    r = base_rgb[0] * shade + (n_micro - 0.5) * 0.03
    g = base_rgb[1] * shade + (n_micro - 0.5) * 0.03
    b = base_rgb[2] * shade + (n_micro - 0.5) * 0.03
    color = np.stack([r, g, b], axis=-1)

    height = 0.22 + 0.58 * rib + 0.16 * lap_step - 0.18 * trough + (n_micro - 0.5) * 0.04
    ao = 0.96 - 0.38 * trough - 0.36 * lap_shadow - 0.08 * (1.0 - n_macro)
    rough = rough_base + 0.18 * trough + 0.10 * (1.0 - n_macro) + 0.06 * n_micro
    metal = np.zeros((SIZE, SIZE), dtype=np.float32)

    save_pbr(prefix, color, height, ao, rough, metal, normal_strength=4.8)


if __name__ == "__main__":
    # 1. Jinnan Qingbrick (晋南青灰砖)
    bake_brick("yanhu_wall_qingbrick_2k", base_rgb=(0.41, 0.43, 0.45), mortar_rgb=(0.56, 0.55, 0.52),
               seed_base=601, cols=16, rows=56, rough_base=0.86)
    # 2. 1980s-90s Aged Red Brick (运城老小区红砖)
    bake_brick("yanhu_wall_redbrick_2k", base_rgb=(0.56, 0.31, 0.24), mortar_rgb=(0.54, 0.52, 0.48),
               seed_base=701, cols=16, rows=56, rough_base=0.85)
    # 3. Jinnan Grey Roof Tiles (晋南青灰瓦)
    bake_corrugated_roof_tiles("yanhu_roof_graytile_2k", base_rgb=(0.30, 0.32, 0.35),
                               seed_base=801, cols=28, rows=18, rough_base=0.72)
    # 4. Pinggaipo Terracotta-Red Roof Tiles (平改坡朱红瓦)
    bake_corrugated_roof_tiles("yanhu_roof_redtile_2k", base_rgb=(0.58, 0.24, 0.18),
                               seed_base=901, cols=24, rows=16, rough_base=0.64)
    print("ALL 4 EXTRA WAVE-1 2K PBR SETS BAKED!")
