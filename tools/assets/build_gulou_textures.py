#!/usr/bin/env python3
"""
Procedural PBR texture generator for 运城鼓楼 (lm.gulou v3, MIT / 100% self-authored).
Matched to recovered architectural reference (aged limestone brick base + stone stairs +
charcoal-grey roof tiles with emerald-green glazed ceramic eave trim & ridges +
vermilion timber + blue-green-gold Qing painted dougong + carved lattice windows + "鼓楼" plaque).

Usage:
  python tools/assets/build_gulou_textures.py --out-dir <dir>
"""
import argparse
import math
import os
import numpy as np
from PIL import Image, ImageDraw, ImageFont

REPO_ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
DEFAULT_OUT = os.environ.get("YANHU_GULOU_TEX_DIR", os.path.join(REPO_ROOT, ".cache", "tex_gulou"))
FONT_KAISHU = r"C:\Windows\Fonts\simkai.ttf"
FONT_SANS = r"C:\Windows\Fonts\msyhbd.ttc"


def load_font(path, size):
    for p in (path, FONT_SANS):
        if os.path.exists(p):
            try:
                return ImageFont.truetype(p, size=size)
            except Exception:
                pass
    return ImageFont.load_default()


def tileable_fbm(size, octaves=(4, 8, 16, 32, 64), seed=42):
    rng = np.random.default_rng(seed)
    acc = np.zeros((size, size), dtype=np.float32)
    wsum = 0.0
    for idx, freq in enumerate(octaves):
        w = 0.5 ** idx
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


def height_to_normal(height, strength=2.4, wrap=True):
    h = height.astype(np.float32)
    if wrap:
        dx = np.roll(h, -1, axis=1) - np.roll(h, 1, axis=1)
        dy = np.roll(h, -1, axis=0) - np.roll(h, 1, axis=0)
    else:
        dx = np.gradient(h, axis=1) * 2.0
        dy = np.gradient(h, axis=0) * 2.0
    nx = -dx * strength
    ny = dy * strength
    nz = np.ones_like(h)
    norm = np.sqrt(nx * nx + ny * ny + nz * nz) + 1e-6
    rgb = np.stack([
        np.clip((nx / norm * 0.5 + 0.5) * 255.0, 0, 255),
        np.clip((ny / norm * 0.5 + 0.5) * 255.0, 0, 255),
        np.clip((nz / norm * 0.5 + 0.5) * 255.0, 0, 255),
    ], axis=-1).astype(np.uint8)
    return Image.fromarray(rgb, mode="RGB")


def save_pbr_set(out_dir, prefix, col_img, height, rough, metal, ao=None, normal_strength=2.5, wrap=True):
    col_img.save(os.path.join(out_dir, f"{prefix}_color.png"))
    height_to_normal(height, strength=normal_strength, wrap=wrap).save(os.path.join(out_dir, f"{prefix}_normal.png"))
    if ao is None:
        ao = np.clip(0.84 + 0.16 * height, 0.0, 1.0)
    orm = np.stack([
        np.clip(ao * 255.0, 0, 255),
        np.clip(rough * 255.0, 0, 255),
        np.clip(metal * 255.0, 0, 255),
    ], axis=-1).astype(np.uint8)
    Image.fromarray(orm, mode="RGB").save(os.path.join(out_dir, f"{prefix}_orm.png"))


def build_gulou_textures(out_dir, size=512):
    os.makedirs(out_dir, exist_ok=True)
    yy, xx = np.mgrid[0:size, 0:size].astype(np.float32) / size

    # 1. Aged Shanxi warm-grey limestone brick masonry (城台古砖石)
    fbm1 = tileable_fbm(size, (4, 8, 16, 32, 64), seed=11)
    fbm2 = tileable_fbm(size, (8, 16, 32, 64), seed=12)
    rows, cols = 16, 8
    ry = yy * rows
    ri = np.floor(ry).astype(np.int32)
    fy = ry - ri
    rx = xx * cols + (ri % 2) * 0.5
    ci = np.floor(rx).astype(np.int32) % cols
    fx = rx - np.floor(rx)
    mortar = (fy < 0.08) | (fy > 0.945) | (fx < 0.04) | (fx > 0.96)
    rng = np.random.default_rng(17)
    bvar = rng.uniform(-0.07, 0.07, size=(rows, cols))[ri % rows, ci]
    weather_streak = tileable_fbm(size, (8, 16, 32), seed=19)
    h_brick = np.clip(np.where(mortar, 0.25 + 0.1 * fbm2, 0.70 + 0.16 * fbm1 + 0.08 * fbm2 + bvar * 0.25), 0.0, 1.0)
    base_l = 0.56 + bvar * 0.55 + (fbm1 - 0.5) * 0.10 - (weather_streak - 0.4) * 0.07
    r_b = np.where(mortar, 0.64, base_l * 1.03)
    g_b = np.where(mortar, 0.62, base_l * 0.99)
    b_b = np.where(mortar, 0.58, base_l * 0.92)
    col_brick = Image.fromarray(np.clip(np.stack([r_b, g_b, b_b], axis=-1) * 255.0, 0, 255).astype(np.uint8), mode="RGB")
    save_pbr_set(out_dir, "gulou_brick", col_brick, h_brick, np.where(mortar, 0.94, 0.80 + 0.10 * fbm2),
                 np.zeros_like(h_brick), np.where(mortar, 0.65, 0.88 + 0.12 * fbm1), normal_strength=2.9)

    # 2. Carved ashlar limestone / bluestone stairs, voussoirs & plinth (条石)
    fbm_s = tileable_fbm(size, (4, 8, 16, 32), seed=21)
    fbm_s2 = tileable_fbm(size, (16, 32, 64), seed=22)
    s_joint = (np.abs((yy * 4) % 1.0 - 0.5) > 0.484) | (np.abs((xx * 4 + np.floor(yy * 4) * 0.5) % 1.0 - 0.5) > 0.488)
    h_stone = np.where(s_joint, 0.25, 0.66 + 0.20 * fbm_s + 0.10 * fbm_s2)
    tone = np.where(s_joint, 0.46, 0.60 + (fbm_s - 0.5) * 0.12 + (fbm_s2 - 0.5) * 0.05)
    col_stone = Image.fromarray(np.clip(np.stack([tone * 1.01, tone * 0.99, tone * 0.94], axis=-1) * 255.0, 0, 255).astype(np.uint8), mode="RGB")
    save_pbr_set(out_dir, "gulou_stone", col_stone, h_stone, np.where(s_joint, 0.92, 0.72 + 0.14 * fbm_s2),
                 np.zeros_like(h_stone), np.where(s_joint, 0.64, 0.90 + 0.10 * fbm_s), normal_strength=2.6)

    # 3. Charcoal-grey cylindrical clay field tiles (青灰筒瓦)
    fbm_t = tileable_fbm(size, (4, 8, 16, 32), seed=31)
    rib = np.sin(((xx * 18.0) % 1.0) * math.pi) ** 0.72
    lap = 1.0 - 0.34 * np.exp(-((((yy * 14.0) % 1.0) - 0.06) / 0.04) ** 2)
    h_tg = np.clip(0.32 + 0.58 * rib * lap + 0.08 * (fbm_t - 0.5), 0.0, 1.0)
    val = (0.29 + 0.08 * rib + (fbm_t - 0.5) * 0.07) * (0.86 + 0.14 * lap)
    col_tg = Image.fromarray(np.clip(np.stack([val * 0.98, val * 1.00, val * 1.02], axis=-1) * 255.0, 0, 255).astype(np.uint8), mode="RGB")
    save_pbr_set(out_dir, "gulou_tile_grey", col_tg, h_tg, 0.58 + 0.16 * (1.0 - rib) + 0.08 * fbm_t,
                 np.zeros_like(h_tg), np.clip(0.68 + 0.32 * rib * lap, 0.0, 1.0), normal_strength=3.4)

    # 4. Emerald-green glazed ceramic border/ridge tiles (绿琉璃剪边与脊瓦)
    fbm_gr = tileable_fbm(size, (4, 8, 16, 32), seed=41)
    rib_g = np.sin(((xx * 14.0) % 1.0) * math.pi) ** 0.75
    lap_g = 1.0 - 0.28 * np.exp(-((((yy * 10.0) % 1.0) - 0.07) / 0.04) ** 2)
    h_gr = np.clip(0.35 + 0.56 * rib_g * lap_g + 0.06 * (fbm_gr - 0.5), 0.0, 1.0)
    r_g = (0.11 + 0.05 * rib_g + (fbm_gr - 0.5) * 0.04) * (0.88 + 0.12 * lap_g)
    g_g = (0.37 + 0.12 * rib_g + (fbm_gr - 0.5) * 0.06) * (0.88 + 0.12 * lap_g)
    b_g = (0.24 + 0.07 * rib_g + (fbm_gr - 0.5) * 0.05) * (0.88 + 0.12 * lap_g)
    col_gr = Image.fromarray(np.clip(np.stack([r_g, g_g, b_g], axis=-1) * 255.0, 0, 255).astype(np.uint8), mode="RGB")
    save_pbr_set(out_dir, "gulou_tile_green", col_gr, h_gr, 0.28 + 0.12 * (1.0 - rib_g) + 0.06 * fbm_gr,
                 np.full_like(h_gr, 0.05), np.clip(0.75 + 0.25 * rib_g * lap_g, 0.0, 1.0), normal_strength=3.1)

    # 5. Vermilion lacquer timber (朱漆木构与山花板)
    fbm_w = tileable_fbm(size, (4, 8, 16, 64), seed=51)
    grain = 0.5 + 0.5 * np.sin((xx * 24.0 + fbm_w * 3.2) * math.pi * 2.0)
    h_wood = np.clip(0.55 + 0.22 * grain + 0.14 * fbm_w, 0.0, 1.0)
    r_w = 0.54 + 0.07 * grain + (fbm_w - 0.5) * 0.05
    g_w = 0.14 + 0.02 * grain
    b_w = 0.09 + 0.02 * grain
    col_wood = Image.fromarray(np.clip(np.stack([r_w, g_w, b_w], axis=-1) * 255.0, 0, 255).astype(np.uint8), mode="RGB")
    save_pbr_set(out_dir, "gulou_wood", col_wood, h_wood, 0.42 + 0.14 * fbm_w,
                 np.full_like(h_wood, 0.04), 0.86 + 0.14 * grain, normal_strength=1.5)

    # 6. Qing-style blue-green-gold painted architrave & dougong trim (青绿彩绘斗拱)
    dg_img = Image.new("RGB", (size, size), (24, 68, 114))  # deep cobalt architrave ground
    dg = ImageDraw.Draw(dg_img)
    h_dg = np.full((size, size), 0.55, dtype=np.float32)
    m_dg = np.full((size, size), 0.05, dtype=np.float32)
    r_dg = np.full((size, size), 0.45, dtype=np.float32)
    # Horizontal bands: green jade + gold filigree + vermilion bracket soffit + floral medallions
    dg.rectangle([0, 0, size, 160], fill=(122, 28, 22))
    dg.rectangle([0, 160, size, 235], fill=(32, 114, 92))
    dg.rectangle([0, 790, size, 865], fill=(32, 114, 92))
    dg.rectangle([0, 865, size, size], fill=(122, 28, 22))
    for gy in (154, 232, 788, 862):
        dg.rectangle([0, gy, size, gy + 12], fill=(224, 182, 74))
        h_dg[gy:gy + 12, :] = 0.78
        m_dg[gy:gy + 12, :] = 0.75
        r_dg[gy:gy + 12, :] = 0.25
    # Repeating floral/lotus painted medallions along middle blue band
    for cx in range(128, size, 256):
        dg.ellipse([cx - 88, 395, cx + 88, 629], fill=(30, 118, 96), outline=(228, 186, 76), width=10)
        dg.ellipse([cx - 46, 445, cx + 46, 579], fill=(154, 38, 28), outline=(238, 200, 92), width=7)
        h_dg[445:579, cx - 46:cx + 46] = 0.70
    save_pbr_set(out_dir, "gulou_dougong", dg_img, h_dg, r_dg, m_dg, normal_strength=1.8, wrap=True)

    # 7. Carved timber lattice window + warm translucent panes (花格棂窗)
    lat_img = Image.new("RGB", (size, size), (222, 182, 122))
    ld = ImageDraw.Draw(lat_img)
    h_lat = np.full((size, size), 0.30, dtype=np.float32)
    border = 48
    ld.rectangle([0, 0, size - 1, size - 1], outline=(126, 30, 22), width=border)
    h_lat[:border, :] = h_lat[-border:, :] = h_lat[:, :border] = h_lat[:, -border:] = 0.86
    for k in range(1, 8):
        pos = int(k * size / 8)
        w_bar = 22 if k in (2, 4, 6) else 12
        ld.rectangle([pos - w_bar // 2, 0, pos + w_bar // 2, size], fill=(134, 34, 24))
        ld.rectangle([0, pos - w_bar // 2, size, pos + w_bar // 2], fill=(134, 34, 24))
        h_lat[:, max(0, pos - w_bar // 2):min(size, pos + w_bar // 2)] = 0.86
        h_lat[max(0, pos - w_bar // 2):min(size, pos + w_bar // 2), :] = 0.86
    paper_n = tileable_fbm(size, (8, 16, 32), seed=61)
    lat_arr = np.asarray(lat_img, dtype=np.float32) / 255.0
    is_paper = h_lat < 0.5
    lat_arr[is_paper] *= (0.90 + 0.12 * paper_n[is_paper, None])
    col_lat = Image.fromarray(np.clip(lat_arr * 255.0, 0, 255).astype(np.uint8), mode="RGB")
    save_pbr_set(out_dir, "gulou_lattice", col_lat, h_lat, np.where(is_paper, 0.74, 0.44),
                 np.zeros_like(h_lat), np.where(is_paper, 0.92, 0.85), normal_strength=2.2, wrap=False)

    # 8. Gold-framed dark-lacquer "鼓楼" calligraphic plaque (1024x512)
    pw, ph = 1024, 512
    p_img = Image.new("RGB", (pw, ph), (22, 24, 34))
    pd = ImageDraw.Draw(p_img)
    pd.rectangle([10, 10, pw - 11, ph - 11], outline=(218, 176, 78), width=22)
    pd.rectangle([42, 42, pw - 43, ph - 43], outline=(168, 126, 46), width=8)
    f_plaque = load_font(FONT_KAISHU, 260)
    text = "鼓  楼"
    bb = pd.textbbox((0, 0), text, font=f_plaque)
    tx = (pw - (bb[2] - bb[0])) // 2 - bb[0]
    ty = (ph - (bb[3] - bb[1])) // 2 - bb[1]
    pd.text((tx + 5, ty + 6), text, font=f_plaque, fill=(10, 10, 14))
    pd.text((tx, ty), text, font=f_plaque, fill=(240, 198, 88))
    p_arr = np.asarray(p_img, dtype=np.float32) / 255.0
    is_gold = (p_arr[:, :, 0] > 0.45) & (p_arr[:, :, 1] > 0.35)
    save_pbr_set(out_dir, "gulou_plaque", p_img, np.where(is_gold, 0.82, 0.40).astype(np.float32),
                 np.where(is_gold, 0.24, 0.36).astype(np.float32), np.where(is_gold, 0.88, 0.08).astype(np.float32),
                 np.where(is_gold, 0.96, 0.86), normal_strength=2.0, wrap=False)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--out-dir", default=DEFAULT_OUT)
    args = ap.parse_args()
    build_gulou_textures(args.out_dir)
    print(f"Generated {len(os.listdir(args.out_dir))} Gulou PBR textures in {args.out_dir}")


if __name__ == "__main__":
    main()
