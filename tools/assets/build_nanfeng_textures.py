#!/usr/bin/env python3
"""
100% self-authored MIT PBR texture factory for 南风广场主雕塑 (nanfeng_sculpture.glb).
Generates: pale Shanxi plaza granite, polished imperial porphyry red granite,
T-junction fractured bluestone pedestal, brushed gilded-bronze soaring Phoenix metal,
turquoise-slate fountain pool ripples, and crisp 「南风歌」 plaque.
Zero photo pixels, zero external source code copied.
"""
import argparse
import math
import os
import numpy as np
from PIL import Image, ImageDraw, ImageFont

REPO_ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
DEFAULT_OUT = os.path.join(REPO_ROOT, ".cache", "tex_nanfeng")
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


def draw_nanfeng_plaque(path, w=1024, h=384):
    im = Image.new("RGB", (w, h), (76, 18, 16))
    arr = np.asarray(im, dtype=np.float32) / 255.0
    yy = np.linspace(0, 1, h, dtype=np.float32)[:, None, None]
    xx = np.linspace(0, 1, w, dtype=np.float32)[None, :, None]
    sheen = 0.88 + 0.20 * (1.0 - yy) - 0.12 * np.abs(xx - 0.5)
    im = Image.fromarray(np.clip(arr * sheen * 255.0, 0, 255).astype(np.uint8))
    d = ImageDraw.Draw(im)
    gold = (242, 206, 108)
    dark_gold = (164, 122, 42)
    d.rectangle([10, 10, w - 11, h - 11], outline=dark_gold, width=16)
    d.rectangle([26, 26, w - 27, h - 27], outline=gold, width=6)
    d.rectangle([42, 42, w - 43, h - 43], outline=gold, width=2)
    f_main = load_font(FONT_KAISHU, 148)
    f_sub = load_font(FONT_BOLD, 34)
    d.text((w // 2 + 4, h // 2 - 22), "南 风 歌", fill=(18, 8, 8), font=f_main, anchor="mm")
    d.text((w // 2, h // 2 - 26), "南 风 歌", fill=(250, 220, 130), font=f_main, anchor="mm")
    d.text((w // 2, h - 68), "运 城 南 风 广 场", fill=(228, 194, 118), font=f_sub, anchor="mm")
    im.save(path)


def build_all(out_dir=DEFAULT_OUT, size=512):
    os.makedirs(out_dir, exist_ok=True)
    yy, xx = np.mgrid[0:size, 0:size].astype(np.float32) / size

    # 1. nf_granite_plaza: pale Shanxi granite paving w/ mineral speckle & joints
    f1 = tile_fbm(size, (4, 8, 16, 32), 0.78, seed=601)
    f2 = tile_fbm(size, (32, 64), 0.65, seed=602)
    rng = np.random.default_rng(603)
    speck = rng.random((size, size), dtype=np.float32)
    ry = (yy * 4.0) % 1.0
    ri = np.floor(yy * 4.0).astype(np.int32)
    rx = (xx * 4.0 + 0.5 * (ri % 2)) % 1.0
    joint = ((ry < 0.020) | (ry > 0.980) | (rx < 0.020) | (rx > 0.980)).astype(np.float32)
    col = np.stack([
        0.66 + 0.10 * (f1 - 0.5) + 0.08 * (f2 - 0.5) - 0.08 * (speck > 0.88),
        0.65 + 0.10 * (f1 - 0.5) + 0.08 * (f2 - 0.5) - 0.08 * (speck > 0.88),
        0.62 + 0.09 * (f1 - 0.5) + 0.07 * (f2 - 0.5) - 0.08 * (speck > 0.88),
    ], axis=-1)
    col = col * (1.0 - 0.28 * joint[:, :, None])
    h = np.clip(0.76 + 0.12 * f2 - 0.34 * joint, 0, 1)
    r = np.clip(0.72 + 0.16 * f1 + 0.10 * joint, 0.45, 0.96)
    save_pbr(out_dir, "nf_granite_plaza", col, h, r, np.zeros_like(h), strength=2.6)

    # 2. nf_red_granite: polished imperial porphyry red granite
    f_rg = tile_fbm(size, (8, 16, 32, 64), 0.72, seed=610)
    sp_rg = rng.random((size, size), dtype=np.float32)
    seam = (((yy * 3.0) % 1.0 < 0.015) | ((xx * 3.0) % 1.0 < 0.015)).astype(np.float32)
    col = np.stack([
        0.44 + 0.14 * (f_rg - 0.5) + 0.12 * (sp_rg > 0.90) - 0.12 * (sp_rg < 0.12),
        0.16 + 0.06 * (f_rg - 0.5) + 0.08 * (sp_rg > 0.90) - 0.06 * (sp_rg < 0.12),
        0.15 + 0.05 * (f_rg - 0.5) + 0.07 * (sp_rg > 0.90) - 0.05 * (sp_rg < 0.12),
    ], axis=-1) * (1.0 - 0.28 * seam[:, :, None])
    h = np.clip(0.80 + 0.10 * f_rg - 0.35 * seam, 0, 1)
    r = np.clip(0.24 + 0.16 * (1.0 - f_rg) + 0.28 * seam, 0.14, 0.72)
    save_pbr(out_dir, "nf_red_granite", col, h, r, np.full_like(h, 0.06), strength=2.4)

    # 3. nf_bluestone: T-junction fractured bluestone pedestal
    j_map = np.zeros((size, size), dtype=np.float32)
    for count, ang0, spread, ap, max_len in [(4, 0.03, 0.05, 1.4, size), (7, 1.57, 0.08, 1.1, size // 2)]:
        prev = j_map.copy()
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
                                j_map[py, px] = max(j_map[py, px], ap)
                    ang += float(rng.normal(0, 0.012))
                    x += math.cos(ang) * sgn
                    y += math.sin(ang) * sgn
    jn = np.clip(j_map / 1.4, 0, 1)
    fb = tile_fbm(size, (4, 8, 16, 32), 0.76, seed=620)
    col = np.stack([
        0.52 + 0.12 * (fb - 0.5),
        0.51 + 0.12 * (fb - 0.5),
        0.48 + 0.11 * (fb - 0.5),
    ], axis=-1) * (1.0 - 0.34 * jn[:, :, None])
    h = np.clip(0.76 + 0.14 * fb - 0.42 * jn, 0, 1)
    r = np.clip(0.76 + 0.12 * (1.0 - fb), 0.50, 0.96)
    save_pbr(out_dir, "nf_bluestone", col, h, r, np.zeros_like(h), strength=3.4)

    # 4. nf_bronze_gold: brushed gilded-bronze soaring Phoenix metal
    f_br = tile_fbm(size, (4, 8, 16, 32), 0.74, seed=630)
    streak = 0.5 + 0.5 * np.sin((yy * 42.0 + f_br * 2.4) * math.pi * 2.0)
    patina = np.clip((0.46 - f_br) * 1.4, 0.0, 0.32)
    col = np.stack([
        0.84 + 0.10 * (streak - 0.5) + 0.05 * (f_br - 0.5),
        0.65 + 0.09 * (streak - 0.5) + 0.04 * (f_br - 0.5),
        0.24 + 0.05 * (streak - 0.5),
    ], axis=-1)
    col = col * (1.0 - patina[:, :, None]) + np.array([0.42, 0.31, 0.14]) * patina[:, :, None]
    h = np.clip(0.60 + 0.18 * streak + 0.12 * f_br, 0, 1)
    r = np.clip(0.24 + 0.14 * (1.0 - streak) + 0.18 * patina, 0.16, 0.54)
    m = np.clip(0.84 - 0.20 * patina, 0.58, 0.92)
    save_pbr(out_dir, "nf_bronze_gold", col, h, r, m, strength=1.8)

    # 5. nf_pool_water: deep turquoise-slate reflecting fountain pool ripples
    cx, cy = xx - 0.5, yy - 0.5
    rad = np.sqrt(cx * cx + cy * cy)
    rip = 0.5 + 0.5 * np.sin(rad * 42.0 * math.pi)
    fw = tile_fbm(size, (8, 16, 32), 0.70, seed=640)
    h = np.clip(0.5 + 0.26 * (rip - 0.5) + 0.22 * (fw - 0.5), 0, 1)
    col = np.stack([
        0.09 + 0.05 * fw,
        0.28 + 0.09 * fw,
        0.34 + 0.10 * fw,
    ], axis=-1)
    save_pbr(out_dir, "nf_pool_water", col, h, np.full_like(h, 0.08), np.full_like(h, 0.22), strength=2.2)

    # 6. Plaque
    draw_nanfeng_plaque(os.path.join(out_dir, "nf_plaque_nanfeng_color.png"))
    print(f"Generated Nanfeng Plaza PBR textures in {out_dir}")


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("--out-dir", default=DEFAULT_OUT)
    args = ap.parse_args()
    build_all(args.out_dir)
