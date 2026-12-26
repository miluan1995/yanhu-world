#!/usr/bin/env python3
"""
100% self-authored MIT PBR texture factory for 舜帝陵 (山门 & 正殿).
Physical-formation synthesis: T-junction fractured bluestone ashlar, weathered Shanxi
grey brick, imperial cinnabar vermilion timber, imperial amber-gold glazed barrel tiles,
emerald-green glazed trim borders, Qing painted dougong frieze, warm carved lattice doors,
cloud-dragon Danbi ramp relief, and crisp imperial plaques.
Zero photo pixels, zero external source code copied.
"""
import argparse
import math
import os
import numpy as np
from PIL import Image, ImageDraw, ImageFont

REPO_ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
DEFAULT_OUT = os.path.join(REPO_ROOT, ".cache", "tex_shundi")
FONT_KAISHU = r"C:\Windows\Fonts\simkai.ttf"
FONT_BOLD = r"C:\Windows\Fonts\msyhbd.ttc"


def load_font(path, size):
    for p in (path, FONT_BOLD):
        if os.path.exists(p):
            try:
                return ImageFont.truetype(p, size=size)
            except Exception:
                pass
    return ImageFont.load_default()


def tile_fbm(n, octaves=(4, 8, 16, 32), hurst=0.75, seed=1):
    rng = np.random.default_rng(seed)
    acc = np.zeros((n, n), dtype=np.float32)
    wsum = 0.0
    for i, f in enumerate(octaves):
        w = 0.5 ** (i * hurst)
        g = rng.random((f, f), dtype=np.float32)
        t3 = np.tile(g, (3, 3))
        up = np.asarray(
            Image.fromarray((t3 * 255).astype(np.uint8)).resize((n * 3, n * 3), Image.Resampling.BICUBIC),
            dtype=np.float32,
        )
        acc += (up[n:2 * n, n:2 * n] / 255.0) * w
        wsum += w
    acc /= max(1e-6, wsum)
    return (acc - acc.min()) / max(1e-6, acc.max() - acc.min())


def height_to_normal(h, strength=3.0, wrap=True):
    if wrap:
        dx = np.roll(h, -1, axis=1) - np.roll(h, 1, axis=1)
        dy = np.roll(h, -1, axis=0) - np.roll(h, 1, axis=0)
    else:
        dx = np.gradient(h, axis=1) * 2.0
        dy = np.gradient(h, axis=0) * 2.0
    nx, ny, nz = -dx * strength, dy * strength, np.ones_like(h)
    ln = np.sqrt(nx * nx + ny * ny + nz * nz) + 1e-6
    rgb = np.stack([
        np.clip((nx / ln * 0.5 + 0.5) * 255.0, 0, 255),
        np.clip((ny / ln * 0.5 + 0.5) * 255.0, 0, 255),
        np.clip((nz / ln * 0.5 + 0.5) * 255.0, 0, 255),
    ], axis=-1).astype(np.uint8)
    return Image.fromarray(rgb)


def save_pbr(out_dir, prefix, col, h, rough, metal, ao=None, strength=3.0):
    Image.fromarray(np.clip(col * 255.0, 0, 255).astype(np.uint8)).save(os.path.join(out_dir, f"{prefix}_color.png"))
    height_to_normal(h, strength=strength).save(os.path.join(out_dir, f"{prefix}_normal.png"))
    if ao is None:
        ao = np.clip(0.80 + 0.20 * h, 0.0, 1.0)
    orm = np.stack([ao, rough, metal], axis=-1)
    Image.fromarray(np.clip(orm * 255.0, 0, 255).astype(np.uint8)).save(os.path.join(out_dir, f"{prefix}_orm.png"))


def draw_imperial_plaque(path, text, bg=(16, 30, 56), w=1024, h=384):
    im = Image.new("RGB", (w, h), bg)
    arr = np.asarray(im, dtype=np.float32) / 255.0
    yy = np.linspace(0, 1, h, dtype=np.float32)[:, None, None]
    xx = np.linspace(0, 1, w, dtype=np.float32)[None, :, None]
    sheen = 0.90 + 0.18 * (1.0 - yy) - 0.10 * np.abs(xx - 0.5)
    im = Image.fromarray(np.clip(arr * sheen * 255.0, 0, 255).astype(np.uint8))
    d = ImageDraw.Draw(im)
    gold = (242, 204, 102)
    dark_gold = (168, 124, 42)
    d.rectangle([10, 10, w - 11, h - 11], outline=dark_gold, width=16)
    d.rectangle([26, 26, w - 27, h - 27], outline=gold, width=6)
    d.rectangle([42, 42, w - 43, h - 43], outline=gold, width=2)
    for cx, cy in [(52, 52), (w - 52, 52), (52, h - 52), (w - 52, h - 52)]:
        d.rectangle([cx - 12, cy - 12, cx + 12, cy + 12], outline=gold, width=3)
    chars = len(text.replace(" ", ""))
    fsize = 176 if chars <= 2 else 156 if chars == 3 else 132
    font = load_font(FONT_KAISHU, fsize)
    d.text((w // 2 + 4, h // 2 + 5), text, fill=(10, 14, 24), font=font, anchor="mm")
    d.text((w // 2, h // 2), text, fill=(250, 218, 126), font=font, anchor="mm")
    im.save(path)


def build_all(out_dir=DEFAULT_OUT, size=512):
    os.makedirs(out_dir, exist_ok=True)
    yy, xx = np.mgrid[0:size, 0:size].astype(np.float32) / size

    # 1. sd_bluestone: T-junction fractured Shanxi bluestone ashlar
    rng = np.random.default_rng(401)
    joint = np.zeros((size, size), dtype=np.float32)
    for count, ang0, spread, ap, max_len in [
        (4, 0.03, 0.05, 1.5, size),
        (7, 1.57, 0.09, 1.2, size // 2),
        (10, -0.42, 0.45, 0.9, size // 3),
    ]:
        prev = joint.copy()
        for _ in range(count):
            sx, sy = int(rng.integers(0, size)), int(rng.integers(0, size))
            ab = ang0 + float(rng.normal(0, spread))
            for sgn in (-1, 1):
                x, y, ang = float(sx), float(sy), ab
                for step in range(max_len):
                    ix, iy = int(x) % size, int(y) % size
                    if step > 5 and prev[iy, ix] > 0.1:
                        break
                    w = int(math.ceil(ap))
                    for oy in range(-w, w + 1):
                        for ox in range(-w, w + 1):
                            if ox * ox + oy * oy <= ap * ap:
                                px, py = (ix + ox) % size, (iy + oy) % size
                                joint[py, px] = max(joint[py, px], ap)
                    ang += float(rng.normal(0, 0.012))
                    x += math.cos(ang) * sgn
                    y += math.sin(ang) * sgn
    j_norm = np.clip(joint / 1.5, 0, 1)
    j_stain = np.asarray(
        Image.fromarray((j_norm * 255).astype(np.uint8))
        .resize((size // 12, size // 12), Image.Resampling.BILINEAR)
        .resize((size, size), Image.Resampling.BICUBIC),
        dtype=np.float32,
    ) / 255.0
    f_st1 = tile_fbm(size, (4, 8, 16, 32), 0.78, seed=402)
    f_st2 = tile_fbm(size, (16, 32, 64), 0.68, seed=403)
    ry = (yy * 4.0) % 1.0
    ri = np.floor(yy * 4.0).astype(np.int32)
    rx = (xx * 2.0 + 0.5 * (ri % 2)) % 1.0
    ash = ((ry < 0.025) | (ry > 0.975) | (rx < 0.018) | (rx > 0.982)).astype(np.float32)
    col = np.stack([
        0.57 + 0.12 * (f_st1 - 0.5) + 0.07 * (f_st2 - 0.5),
        0.55 + 0.11 * (f_st1 - 0.5) + 0.07 * (f_st2 - 0.5),
        0.51 + 0.10 * (f_st1 - 0.5) + 0.06 * (f_st2 - 0.5),
    ], axis=-1)
    col = col * (1.0 - j_stain[:, :, None] * 0.34) * (1.0 - 0.36 * j_norm[:, :, None]) * (1.0 - 0.30 * ash[:, :, None])
    h = np.clip(0.75 + 0.13 * f_st2 - 0.40 * j_norm - 0.34 * ash, 0, 1)
    r = np.clip(0.78 + 0.12 * f_st1 - 0.10 * j_stain + 0.10 * ash, 0.48, 0.98)
    save_pbr(out_dir, "sd_bluestone", col, h, r, np.zeros_like(h), strength=3.6)

    # 2. sd_brick: staggered weathered Shanxi grey brick with lime efflorescence
    courses, aspect = 12, 3.0
    f_w = tile_fbm(size, (8, 16, 32), 0.8, seed=410) - 0.5
    f_m = tile_fbm(size, (16, 32, 64), 0.7, seed=411)
    f_eff = tile_fbm(size, (4, 8, 16), 0.72, seed=412)
    row_f = yy * courses + f_w * 0.04
    r_idx = np.floor(row_f).astype(np.int32) % courses
    rv = row_f - np.floor(row_f)
    cols = max(1, int(round(courses / aspect)))
    col_f = xx * cols + 0.5 * (r_idx % 2) + f_w * 0.025
    c_idx = np.floor(col_f).astype(np.int32) % cols
    cv = col_f - np.floor(col_f)
    d_edge = np.minimum(np.minimum(cv, 1.0 - cv) * aspect, np.minimum(rv, 1.0 - rv))
    mask_b = np.clip((d_edge - 0.042) / 0.032, 0, 1)
    hsh = np.abs(np.sin(r_idx * 127.1 + c_idx * 311.7) * 43758.5453) % 1.0
    sw = np.where(
        (hsh < 0.34)[:, :, None],
        np.array([0.31, 0.32, 0.33]),
        np.where((hsh < 0.78)[:, :, None], np.array([0.41, 0.41, 0.40]), np.array([0.47, 0.43, 0.39])),
    )
    br_c = sw * (0.86 + 0.25 * f_m[:, :, None])
    mt_c = np.array([0.55, 0.53, 0.49]) * (0.85 + 0.24 * f_m[:, :, None])
    col = br_c * mask_b[:, :, None] + mt_c * (1.0 - mask_b[:, :, None])
    eff = np.clip((f_eff - 0.68) * 1.6, 0.0, 0.22) * (1.0 - 0.4 * mask_b)
    col = col * (1.0 - eff[:, :, None]) + np.array([0.78, 0.77, 0.73]) * eff[:, :, None]
    h = np.clip(0.24 + 0.56 * mask_b + 0.08 * (f_m - 0.5), 0, 1)
    r = np.clip(0.80 + 0.14 * (1.0 - mask_b) + 0.08 * (f_m - 0.5), 0.58, 0.98)
    save_pbr(out_dir, "sd_brick", col, h, r, np.zeros_like(h), strength=3.4)

    # 3. sd_vermilion: aged imperial cinnabar-red lacquered timber with vertical grain
    f_wd = tile_fbm(size, (4, 8, 16, 32), 0.75, seed=420)
    grain = 0.5 + 0.5 * np.sin((xx * 26.0 + f_wd * 2.1) * math.pi * 2.0)
    col = np.stack([
        0.54 + 0.09 * (f_wd - 0.5) + 0.04 * (grain - 0.5),
        0.12 + 0.04 * (f_wd - 0.5) + 0.02 * (grain - 0.5),
        0.09 + 0.03 * (f_wd - 0.5),
    ], axis=-1)
    h = np.clip(0.64 + 0.18 * grain + 0.10 * f_wd, 0, 1)
    r = np.clip(0.42 + 0.16 * (1.0 - grain) + 0.08 * f_wd, 0.28, 0.72)
    save_pbr(out_dir, "sd_vermilion", col, h, r, np.zeros_like(h), strength=1.5)

    # 4. sd_glaze_yellow: imperial amber/ochre-gold glazed ceramic barrel tiles (emperor mausoleum!)
    f_gy = tile_fbm(size, (4, 8, 16), 0.72, seed=430)
    rib_x = np.cos((xx * 18.0) % 1.0 * math.pi * 2.0) * 0.5 + 0.5
    lap_y = np.clip(1.0 - ((yy * 10.0) % 1.0) * 0.30, 0.0, 1.0)
    h = np.clip(0.18 + 0.68 * rib_x * lap_y + 0.06 * f_gy, 0, 1)
    weath = np.clip((1.0 - rib_x) * (f_gy - 0.40) * 1.2, 0, 0.34)
    col = np.stack([
        0.68 + 0.19 * rib_x + 0.05 * (f_gy - 0.5),
        0.47 + 0.16 * rib_x + 0.04 * (f_gy - 0.5),
        0.11 + 0.06 * rib_x + 0.02 * (f_gy - 0.5),
    ], axis=-1)
    col = col * (1.0 - weath[:, :, None]) + np.array([0.42, 0.30, 0.10]) * weath[:, :, None]
    r = np.clip(0.22 + 0.17 * (1.0 - rib_x) + 0.18 * weath, 0.14, 0.68)
    m = np.full_like(h, 0.14)
    save_pbr(out_dir, "sd_glaze_yellow", col, h, r, m, strength=4.5)

    # 5. sd_glaze_green: emerald/peacock-green glazed trim borders & corner ridges
    f_gg = tile_fbm(size, (4, 8, 16), 0.72, seed=440)
    rib_g = np.cos((xx * 12.0) % 1.0 * math.pi * 2.0) * 0.5 + 0.5
    col = np.stack([
        0.12 + 0.09 * rib_g + 0.03 * (f_gg - 0.5),
        0.38 + 0.16 * rib_g + 0.05 * (f_gg - 0.5),
        0.25 + 0.10 * rib_g + 0.04 * (f_gg - 0.5),
    ], axis=-1)
    h = np.clip(0.26 + 0.62 * rib_g + 0.08 * f_gg, 0, 1)
    r = np.clip(0.22 + 0.15 * (1.0 - rib_g), 0.15, 0.52)
    m = np.full_like(h, 0.12)
    save_pbr(out_dir, "sd_glaze_green", col, h, r, m, strength=3.4)

    # 6. sd_dougong: gold-and-malachite painted Qing dougong & lintel frieze
    dg = Image.new("RGB", (size, size), (22, 62, 56))
    dd = ImageDraw.Draw(dg)
    dd.rectangle([0, 0, size, int(size * 0.18)], fill=(138, 32, 24))
    dd.rectangle([0, int(size * 0.80), size, size], fill=(22, 86, 64))
    dd.line([(0, int(size * 0.20)), (size, int(size * 0.20))], fill=(242, 202, 96), width=8)
    dd.line([(0, int(size * 0.78)), (size, int(size * 0.78))], fill=(242, 202, 96), width=8)
    for k in range(8):
        cx = int((k + 0.5) * size / 8)
        dd.rectangle([cx - 20, int(size * 0.22), cx + 20, int(size * 0.44)], fill=(20, 108, 76), outline=(244, 204, 102), width=3)
        dd.polygon(
            [(cx - 28, int(size * 0.46)), (cx + 28, int(size * 0.46)), (cx + 18, int(size * 0.70)), (cx - 18, int(size * 0.70))],
            fill=(18, 48, 92),
            outline=(244, 204, 102),
            width=3,
        )
        dd.ellipse([cx - 10, int(size * 0.52), cx + 10, int(size * 0.64)], fill=(240, 202, 96))
    col_dg = np.asarray(dg, dtype=np.float32) / 255.0
    h_dg = np.clip(0.35 + 0.45 * np.abs(np.sin(xx * math.pi * 8.0)) * np.sin(yy * math.pi), 0, 1)
    save_pbr(out_dir, "sd_dougong", col_dg, h_dg, np.full_like(h_dg, 0.54), np.full_like(h_dg, 0.14), strength=2.6)

    # 7. sd_lattice: dark-timber carved 隔扇门窗 with warm cream window paper
    lat = Image.new("RGB", (size, size), (218, 188, 134))
    dl = ImageDraw.Draw(lat)
    bar = (108, 28, 20)
    dl.rectangle([0, 0, size - 1, size - 1], outline=bar, width=22)
    dl.rectangle([0, int(size * 0.68), size, size], fill=(98, 24, 18))
    dl.rectangle([24, int(size * 0.72), size - 24, size - 24], outline=(224, 182, 94), width=5)
    for gx in range(0, size + 1, 64):
        dl.line([(gx, 0), (gx, int(size * 0.68))], fill=bar, width=10)
    for gy in range(0, int(size * 0.68) + 1, 48):
        dl.line([(0, gy), (size, gy)], fill=bar, width=8)
    for gx in range(0, size, 64):
        for gy in range(0, int(size * 0.64), 48):
            dl.polygon(
                [(gx + 32, gy + 4), (gx + 60, gy + 24), (gx + 32, gy + 44), (gx + 4, gy + 24)],
                outline=bar,
                width=4,
            )
    col_lt = np.asarray(lat, dtype=np.float32) / 255.0
    is_paper = (col_lt[:, :, 0] > 0.68).astype(np.float32)
    h_lt = np.clip(0.82 - 0.50 * is_paper, 0, 1)
    r_lt = np.clip(0.48 + 0.36 * is_paper, 0.35, 0.90)
    save_pbr(out_dir, "sd_lattice", col_lt, h_lt, r_lt, np.zeros_like(h_lt), strength=2.8)

    # 8. sd_dragon_stone: carved stone cloud-dragon Danbi ramp relief
    f_ds = tile_fbm(size, (4, 8, 16, 32), 0.75, seed=460)
    swirl = 0.5 + 0.5 * np.sin((xx * 6.0 + np.sin(yy * math.pi * 4.0) * 0.6) * math.pi * 2.0)
    cloud = np.clip(np.sin(xx * math.pi * 8.0 + f_ds * 3.8) * np.cos(yy * math.pi * 10.0 + f_ds * 3.1), 0, 1)
    ridge = np.exp(-((np.abs(xx - 0.5) - 0.34) / 0.04) ** 2)
    relief = np.clip(0.30 + 0.34 * swirl * (0.65 + 0.35 * cloud) + 0.25 * cloud + 0.18 * ridge, 0, 1)
    col = np.stack([
        0.55 + 0.22 * relief + 0.05 * (f_ds - 0.5),
        0.53 + 0.21 * relief + 0.05 * (f_ds - 0.5),
        0.48 + 0.19 * relief + 0.05 * (f_ds - 0.5),
    ], axis=-1)
    r = np.clip(0.76 - 0.14 * relief + 0.10 * f_ds, 0.48, 0.96)
    save_pbr(out_dir, "sd_dragon_stone", col, relief, r, np.zeros_like(relief), strength=4.2)

    # 9–12. Crisp imperial plaques
    draw_imperial_plaque(os.path.join(out_dir, "sd_plaque_shundi_color.png"), "舜 帝 陵", bg=(18, 30, 56))
    draw_imperial_plaque(os.path.join(out_dir, "sd_plaque_zhengdian_color.png"), "舜 帝 正 殿", bg=(72, 18, 16))
    draw_imperial_plaque(os.path.join(out_dir, "sd_plaque_dexiao_color.png"), "德 孝 千 秋", bg=(18, 30, 56))
    draw_imperial_plaque(os.path.join(out_dir, "sd_plaque_xiandian_color.png"), "献   殿", bg=(18, 30, 56))
    print(f"Generated Shundiling PBR textures in {out_dir}")


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("--out-dir", default=DEFAULT_OUT)
    args = ap.parse_args()
    build_all(args.out_dir)
