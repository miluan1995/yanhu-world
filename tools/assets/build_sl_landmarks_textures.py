#!/usr/bin/env python3
"""
Procedural PBR texture generator for 盐湖驿站 (sl.yizhan) & 彩虹门 (sl.rainbow_arch).
100% self-authored MIT NumPy + Pillow generator (zero external photo pixels).
Writes Color / Normal / ORM PNGs into .cache/tex_sl_landmarks (packed as WebP inside GLBs).
"""
import argparse
import os
import numpy as np
from PIL import Image, ImageDraw, ImageFont

REPO_ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
DEFAULT_OUT = os.path.join(REPO_ROOT, ".cache", "tex_sl_landmarks")
FONT_BOLD = r"C:\Windows\Fonts\msyhbd.ttc"
FONT_KAISHU = r"C:\Windows\Fonts\simkai.ttf"


def load_font(path, size):
    for p in (path, FONT_BOLD, FONT_KAISHU):
        if os.path.exists(p):
            try:
                return ImageFont.truetype(p, size=size)
            except Exception:
                pass
    return ImageFont.load_default()


def tileable_fbm(size, octaves=(4, 8, 16, 32), seed=42):
    rng = np.random.default_rng(seed)
    acc = np.zeros((size, size), dtype=np.float32)
    wsum = 0.0
    for i, freq in enumerate(octaves):
        w = 0.5 ** i
        grid = rng.random((freq, freq), dtype=np.float32)
        tile3 = np.tile(grid, (3, 3))
        img = Image.fromarray((tile3 * 255.0).astype(np.uint8), mode="L")
        up = img.resize((size * 3, size * 3), resample=Image.Resampling.BICUBIC)
        crop = np.asarray(up, dtype=np.float32)[size:size * 2, size:size * 2] / 255.0
        acc += crop * w
        wsum += w
    acc /= max(1e-6, wsum)
    lo, hi = float(acc.min()), float(acc.max())
    return np.clip((acc - lo) / max(1e-6, hi - lo), 0.0, 1.0)


def height_to_normal(height, strength=2.2, wrap=True):
    h = height.astype(np.float32)
    if wrap:
        dx = np.roll(h, -1, axis=1) - np.roll(h, 1, axis=1)
        dy = np.roll(h, -1, axis=0) - np.roll(h, 1, axis=0)
    else:
        dx = np.gradient(h, axis=1) * 2.0
        dy = np.gradient(h, axis=0) * 2.0
    nx, ny, nz = -dx * strength, dy * strength, np.ones_like(h)
    norm = np.sqrt(nx * nx + ny * ny + nz * nz) + 1e-6
    rgb = np.stack([
        np.clip((nx / norm * 0.5 + 0.5) * 255.0, 0, 255),
        np.clip((ny / norm * 0.5 + 0.5) * 255.0, 0, 255),
        np.clip((nz / norm * 0.5 + 0.5) * 255.0, 0, 255),
    ], axis=-1).astype(np.uint8)
    return Image.fromarray(rgb, mode="RGB")


def save_pbr(out_dir, prefix, col_arr, height, rough, metal, ao=None, strength=2.2, wrap=True):
    Image.fromarray(np.clip(col_arr * 255.0, 0, 255).astype(np.uint8), mode="RGB").save(
        os.path.join(out_dir, f"{prefix}_color.png")
    )
    height_to_normal(height, strength=strength, wrap=wrap).save(
        os.path.join(out_dir, f"{prefix}_normal.png")
    )
    if ao is None:
        ao = np.clip(0.84 + 0.16 * height, 0.0, 1.0)
    orm = np.stack([ao, rough, metal], axis=-1)
    Image.fromarray(np.clip(orm * 255.0, 0, 255).astype(np.uint8), mode="RGB").save(
        os.path.join(out_dir, f"{prefix}_orm.png")
    )


def draw_plaque(path, w, h, bg, border, title, sub, title_col, sub_col, title_size=108, sub_size=34):
    im = Image.new("RGB", (w, h), bg)
    d = ImageDraw.Draw(im)
    # Subtle brushed sheen gradient
    arr = np.asarray(im, dtype=np.float32) / 255.0
    yy = np.linspace(0, 1, h, dtype=np.float32)[:, None, None]
    arr = np.clip(arr * (1.08 - 0.18 * yy), 0, 1)
    im = Image.fromarray((arr * 255).astype(np.uint8), mode="RGB")
    d = ImageDraw.Draw(im)
    d.rectangle([10, 10, w - 11, h - 11], outline=border, width=6)
    d.rectangle([22, 22, w - 23, h - 23], outline=border, width=2)
    f_t = load_font(FONT_BOLD, title_size)
    f_s = load_font(FONT_BOLD, sub_size)
    ty = int(h * (0.42 if sub else 0.50))
    d.text((w // 2 + 2, ty + 3), title, fill=(10, 16, 26), font=f_t, anchor="mm")
    d.text((w // 2, ty), title, fill=title_col, font=f_t, anchor="mm")
    if sub:
        d.text((w // 2, int(h * 0.77)), sub, fill=sub_col, font=f_s, anchor="mm")
    im.save(path)


def build_all(out_dir=DEFAULT_OUT, size=512):
    os.makedirs(out_dir, exist_ok=True)
    yy, xx = np.mgrid[0:size, 0:size].astype(np.float32) / size

    # 1. yz_granite: warm flamed light-grey granite ashlar slabs
    n1 = tileable_fbm(size, (4, 8, 16, 32, 64), seed=101)
    n2 = tileable_fbm(size, (16, 32, 64), seed=102)
    rows, cols = 4, 4
    ry = (yy * rows) % 1.0
    r_idx = np.floor(yy * rows).astype(np.int32)
    rx = (xx * cols + 0.5 * (r_idx % 2)) % 1.0
    c_idx = np.floor(xx * cols + 0.5 * (r_idx % 2)).astype(np.int32)
    joint = ((ry < 0.025) | (ry > 0.975) | (rx < 0.018) | (rx > 0.982)).astype(np.float32)
    cell_var = ((np.sin(r_idx * 12.9 + c_idx * 78.2) * 43758.5) % 1.0) * 0.10 - 0.05
    base = np.stack([
        0.70 + cell_var + (n1 - 0.5) * 0.09 + (n2 - 0.5) * 0.06,
        0.69 + cell_var + (n1 - 0.5) * 0.09 + (n2 - 0.5) * 0.06,
        0.66 + cell_var + (n1 - 0.5) * 0.08 + (n2 - 0.5) * 0.05,
    ], axis=-1)
    col = base * (1.0 - 0.36 * joint[:, :, None])
    h = np.clip(0.75 + 0.15 * n2 - 0.55 * joint, 0, 1)
    r = np.clip(0.76 + 0.12 * n1 + 0.12 * joint, 0.4, 0.98)
    m = np.zeros_like(h)
    save_pbr(out_dir, "yz_granite", col, h, r, m, strength=2.6)

    # 2. yz_metal_roof: standing-seam titanium lake-blue coated steel
    n_mr = tileable_fbm(size, (4, 8, 16), seed=103)
    seam = np.exp(-(((xx * 8.0) % 1.0 - 0.5) / 0.045) ** 2)
    col = np.stack([
        0.19 + 0.04 * (n_mr - 0.5) + 0.07 * seam,
        0.36 + 0.05 * (n_mr - 0.5) + 0.08 * seam,
        0.54 + 0.06 * (n_mr - 0.5) + 0.08 * seam,
    ], axis=-1)
    h = np.clip(0.35 + 0.55 * seam + 0.06 * n_mr, 0, 1)
    r = np.clip(0.36 + 0.12 * (n_mr - 0.5) - 0.06 * seam, 0.22, 0.55)
    m = np.full_like(h, 0.45)
    save_pbr(out_dir, "yz_metal_roof", col, h, r, m, strength=3.0)

    # 3. yz_white_steel: satin powder-coated pearl-white steel
    n_ws = tileable_fbm(size, (4, 8, 16), seed=104)
    pjoint = (((yy * 2.0) % 1.0 < 0.012) | ((xx * 2.0) % 1.0 < 0.012)).astype(np.float32)
    col = np.stack([
        0.88 + 0.05 * (n_ws - 0.5) - 0.18 * pjoint,
        0.87 + 0.05 * (n_ws - 0.5) - 0.18 * pjoint,
        0.85 + 0.05 * (n_ws - 0.5) - 0.17 * pjoint,
    ], axis=-1)
    h = np.clip(0.75 + 0.06 * n_ws - 0.35 * pjoint, 0, 1)
    r = np.clip(0.34 + 0.10 * n_ws + 0.18 * pjoint, 0.22, 0.72)
    m = np.full_like(h, 0.22)
    save_pbr(out_dir, "yz_white_steel", col, h, r, m, strength=1.6)

    # 4. yz_wood_deck: warm cedar terrace planks
    n_wd = tileable_fbm(size, (4, 8, 16, 32), seed=105)
    grain = 0.5 + 0.5 * np.sin((yy * 28.0 + n_wd * 2.8) * np.pi * 2.0)
    plank_y = (yy * 8.0) % 1.0
    p_idx = np.floor(yy * 8.0).astype(np.int32)
    groove = ((plank_y < 0.04) | (plank_y > 0.96)).astype(np.float32)
    p_var = ((np.sin(p_idx * 41.7) * 9123.3) % 1.0) * 0.14 - 0.07
    col = np.stack([
        0.54 + p_var + 0.08 * (grain - 0.5) - 0.26 * groove,
        0.37 + p_var * 0.7 + 0.06 * (grain - 0.5) - 0.18 * groove,
        0.24 + p_var * 0.4 + 0.04 * (grain - 0.5) - 0.12 * groove,
    ], axis=-1)
    h = np.clip(0.72 + 0.14 * grain - 0.55 * groove, 0, 1)
    r = np.clip(0.68 + 0.16 * (1.0 - grain) + 0.18 * groove, 0.45, 0.95)
    m = np.zeros_like(h)
    save_pbr(out_dir, "yz_wood_deck", col, h, r, m, strength=2.6)

    # 5. yz_glass: low-E reflective blue-grey curtain glass with subtle warm interior depth
    n_gl = tileable_fbm(size, (4, 8, 16), seed=106)
    sheen = np.exp(-(((xx + yy * 0.65) % 1.0 - 0.35) / 0.12) ** 2) * 0.14
    col = np.stack([
        0.20 + 0.12 * (1.0 - yy) + sheen + 0.04 * n_gl,
        0.28 + 0.14 * (1.0 - yy) + sheen + 0.04 * n_gl,
        0.35 + 0.16 * (1.0 - yy) + sheen + 0.04 * n_gl,
    ], axis=-1)
    h = np.full_like(n_gl, 0.5)
    r = np.clip(0.10 + 0.08 * n_gl, 0.06, 0.24)
    m = np.full_like(h, 0.30)
    save_pbr(out_dir, "yz_glass", col, h, r, m, strength=0.6)

    # 6. arch_red_stone: terracotta-red sandstone masonry for Rainbow Arch abutments
    n_rs = tileable_fbm(size, (4, 8, 16, 32), seed=107)
    r_y = (yy * 6.0) % 1.0
    r_i = np.floor(yy * 6.0).astype(np.int32)
    r_x = (xx * 3.0 + 0.5 * (r_i % 2)) % 1.0
    r_jt = ((r_y < 0.03) | (r_y > 0.97) | (r_x < 0.02) | (r_x > 0.98)).astype(np.float32)
    col = np.stack([
        0.66 + 0.10 * (n_rs - 0.5) - 0.24 * r_jt,
        0.31 + 0.07 * (n_rs - 0.5) - 0.12 * r_jt,
        0.26 + 0.06 * (n_rs - 0.5) - 0.10 * r_jt,
    ], axis=-1)
    h = np.clip(0.75 + 0.16 * n_rs - 0.50 * r_jt, 0, 1)
    r = np.clip(0.80 + 0.12 * n_rs + 0.10 * r_jt, 0.55, 0.98)
    m = np.zeros_like(h)
    save_pbr(out_dir, "arch_red_stone", col, h, r, m, strength=2.6)

    # 7. arch_rainbow_led: 7-color spectral strip sweeping smoothly along U
    stops = np.array([
        [0.92, 0.25, 0.24],  # coral red
        [0.96, 0.56, 0.20],  # amber
        [0.96, 0.82, 0.26],  # gold
        [0.24, 0.78, 0.45],  # emerald
        [0.20, 0.76, 0.86],  # cyan
        [0.24, 0.48, 0.92],  # azure
        [0.62, 0.34, 0.88],  # violet
    ], dtype=np.float32)
    t = np.linspace(0, len(stops) - 1, size, dtype=np.float32)
    idx0 = np.clip(np.floor(t).astype(np.int32), 0, len(stops) - 2)
    frac = (t - idx0)[:, None]
    row = stops[idx0] * (1.0 - frac) + stops[idx0 + 1] * frac
    rb = np.broadcast_to(row[None, :, :], (128, size, 3)).copy()
    Image.fromarray(np.clip(rb * 255.0, 0, 255).astype(np.uint8), mode="RGB").save(
        os.path.join(out_dir, "arch_rainbow_led_color.png")
    )

    # 8–10. Crisp Chinese signage plaques (zero blur, gold-trimmed architectural look)
    draw_plaque(
        os.path.join(out_dir, "yz_sign_main_color.png"),
        1024, 256,
        bg=(24, 58, 104), border=(226, 194, 118),
        title="运城盐湖驿站", sub="中国死海 · 盐湖观景台",
        title_col=(255, 252, 240), sub_col=(236, 214, 156),
        title_size=108, sub_size=34,
    )
    draw_plaque(
        os.path.join(out_dir, "yz_sign_long_color.png"),
        1024, 192,
        bg=(24, 58, 104), border=(226, 194, 118),
        title="中国死海 · 运城盐湖驿站", sub="",
        title_col=(255, 252, 240), sub_col=(236, 214, 156),
        title_size=76, sub_size=26,
    )
    draw_plaque(
        os.path.join(out_dir, "arch_crown_sign_color.png"),
        1024, 256,
        bg=(22, 52, 92), border=(232, 202, 128),
        title="运城盐湖 · 七彩盐池", sub="YUNCHENG SALT LAKE",
        title_col=(255, 252, 242), sub_col=(228, 206, 148),
        title_size=88, sub_size=32,
    )
    print(f"Generated Salt Lake landmark PBR textures in {out_dir}")


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("--out-dir", default=DEFAULT_OUT)
    args = ap.parse_args()
    build_all(args.out_dir)
