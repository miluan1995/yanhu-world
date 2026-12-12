#!/usr/bin/env python3
"""
tools/kit/trim.py — Procedural 14-slot Ultimate Trim Atlas generator for yanhu-world (tex.trim, kit-3).

Follows:
- Olsen GDC 2015 Ultimate Trim: standardized horizontal strip layout + 45-degree normal-map bevels.
- ModKit (CC0): 1.2 cm bevel (~6 px at 512 px/m), 2.0 m per UV repeat (1024 px = 2.0 m -> 512 px/m).
- Authentic Yuncheng street weathering baked into albedo + micro-surface normal pitting:
  rainwater drip streaks under ledges, soot/dust in grout & louver troughs, masonry efflorescence
  (泛碱), subtle rust patina on steel/shutters/bars, mottled plaster water-stains, and chipped brick/tile variation.
- 14 canonical slots from assets/registry/tex.trim.md:
  coping, slab_band, sill, tile_45x95, tile_45x145, mosaic_25, brick_red, brick_grey,
  render, corrugated, shutter, sign_band, bars_011, details
"""
import argparse
import json
import math
import os
import subprocess
import numpy as np
from PIL import Image

SIZE = 1024
PX_PER_M = 512.0   # 2.0 m per UV repeat -> 512 px/m
BEVEL_PX = 6       # 1.2 cm bevel -> ~6.14 px at 512 px/m

SLOTS = [
    ("coping",      48),   # Roof parapet coping stone / metal cap
    ("slab_band",   56),   # Concrete floor-slab ring beam / stringcourse
    ("sill",        48),   # Window sill ledge with drip bevel
    ("tile_45x95",  80),   # 45x95 mm ceramic facade tiles (white/cream)
    ("tile_45x145", 80),   # 45x145 mm long ceramic tiles (Yuncheng residential)
    ("mosaic_25",   72),   # 25x25 mm vintage mosaic tiles
    ("brick_red",   88),   # Standard 240x115x53 mm red clay brick bond
    ("brick_grey",  88),   # Jinnan traditional grey-blue brick (晋南青砖)
    ("render",      88),   # Cement stucco / lime-wash render plaster
    ("corrugated",  72),   # Corrugated color-steel cladding (彩钢板)
    ("shutter",     80),   # Ground-floor shop rolling shutter slats (卷帘门)
    ("sign_band",   80),   # Shopfront aluminium composite sign fascia (门头铝塑板)
    ("bars_011",    64),   # 110 mm clear-gap security/guardrail vertical bars
    ("details",     80),   # Trim fasteners, vents, drip moldings, expansion joints
]
assert sum(h for _, h in SLOTS) == SIZE, f"Slot heights must sum to {SIZE}"


def tileable_noise(h, w, freqs=(4, 8, 16, 32), seed=42):
    """Horizontally seamless multi-octave value noise in [0, 1]."""
    rng = np.random.default_rng(seed)
    acc = np.zeros((h, w), dtype=np.float32)
    wt_sum = 0.0
    xs = np.linspace(0, 1, w, endpoint=False, dtype=np.float32)
    ys = np.linspace(0, 1, h, endpoint=False, dtype=np.float32)
    for idx, f in enumerate(freqs):
        wt = 0.5 ** idx
        gx = max(2, f)
        gy = max(2, int(round(f * h / w)))
        grid = rng.random((gy, gx), dtype=np.float32)
        u = xs * gx
        v = ys * gy
        x0 = np.floor(u).astype(np.int32) % gx
        x1 = (x0 + 1) % gx
        fx = u - np.floor(u)
        fx = fx * fx * (3.0 - 2.0 * fx)
        y0 = np.floor(v).astype(np.int32) % gy
        y1 = (y0 + 1) % gy
        fy = v - np.floor(v)
        fy = fy * fy * (3.0 - 2.0 * fy)
        c00 = grid[y0[:, None], x0[None, :]]
        c10 = grid[y0[:, None], x1[None, :]]
        c01 = grid[y1[:, None], x0[None, :]]
        c11 = grid[y1[:, None], x1[None, :]]
        top = c00 * (1.0 - fx[None, :]) + c10 * fx[None, :]
        bot = c01 * (1.0 - fx[None, :]) + c11 * fx[None, :]
        acc += (top * (1.0 - fy[:, None]) + bot * fy[:, None]) * wt
        wt_sum += wt
    return acc / max(1e-6, wt_sum)


def vertical_streaks(h, w, freqs=(12, 28, 64), seed=99):
    """Horizontally seamless vertical rain-drip / soot-streak field in [0, 1]."""
    row1 = tileable_noise(4, w, freqs=freqs, seed=seed).mean(axis=0, keepdims=True)
    fine = tileable_noise(h, w, freqs=(8, 24, 64), seed=seed + 13)
    return np.clip(row1 * 0.72 + fine * 0.28, 0.0, 1.0)


def apply_trim_bevel(height_strip, bevel_px=BEVEL_PX, depth=0.35):
    """Apply 45-degree Ultimate Trim bevel along top and bottom edges of a horizontal strip."""
    h, w = height_strip.shape
    y = np.arange(h, dtype=np.float32)
    dist = np.minimum(y, (h - 1) - y)
    ramp = np.clip(dist / max(1.0, float(bevel_px)), 0.0, 1.0)
    return height_strip * (1.0 - depth) + ramp[:, None] * depth


def add_street_weathering(albedo, height, seed=100, rain_top=0.55, grime_bot=0.35, rust=0.0, efflor=0.0, grit=0.06):
    """Add horizontally seamless Yuncheng street weathering: rain streaks, soot, dust, rust, efflorescence, micro-grit."""
    h, w, _ = albedo.shape
    y_norm = np.linspace(0.0, 1.0, h, dtype=np.float32)[:, None]
    streaks = vertical_streaks(h, w, seed=seed)
    blotch = tileable_noise(h, w, (4, 10, 24, 64), seed=seed + 31)
    fine = tileable_noise(h, w, (32, 96, 192), seed=seed + 57)

    soot_col = np.array([0.16, 0.15, 0.135], dtype=np.float32)
    dust_col = np.array([0.54, 0.49, 0.41], dtype=np.float32)   # Shanxi loess dust (黄土浮尘)
    rust_col = np.array([0.38, 0.17, 0.08], dtype=np.float32)
    salt_col = np.array([0.82, 0.80, 0.75], dtype=np.float32)   # Alkali efflorescence (泛碱)

    # 1. Rainwater soot streaks hanging from top edge
    if rain_top > 0:
        drip_len = np.clip(1.0 - y_norm / (0.35 + 0.65 * streaks), 0.0, 1.0)
        drip_mask = np.clip((streaks - 0.36) * 2.4, 0.0, 1.0) * (drip_len ** 1.2) * rain_top
        albedo = albedo * (1.0 - drip_mask[:, :, None]) + soot_col * drip_mask[:, :, None]

    # 2. Loess dust & splash grime along bottom / recessed edges
    if grime_bot > 0:
        bot_m = (y_norm ** 1.8) * (0.45 + 0.55 * blotch) * grime_bot
        albedo = albedo * (1.0 - bot_m[:, :, None]) + dust_col * bot_m[:, :, None]

    # 3. Mottled weathering blotches (age variation)
    mottle = (blotch - 0.5) * 0.22 + (fine - 0.5) * 0.12
    albedo = np.clip(albedo * (1.0 + mottle[:, :, None]), 0.0, 1.0)

    # 4. Rust patina (for steel, shutters, bars, fasteners)
    if rust > 0:
        r_mask = np.clip((blotch * 0.65 + streaks * 0.35 - 0.50) * 3.0, 0.0, 1.0) * rust
        albedo = albedo * (1.0 - r_mask[:, :, None]) + rust_col * r_mask[:, :, None]
        height = np.clip(height - r_mask * 0.08, 0.0, 1.0)

    # 5. Subtle masonry alkali efflorescence (运城盐碱泛白)
    if efflor > 0:
        e_mask = np.clip((blotch - 0.60) * 3.2, 0.0, 1.0) * (0.4 + 0.6 * fine) * efflor
        albedo = albedo * (1.0 - e_mask[:, :, None]) + salt_col * e_mask[:, :, None]

    # 6. Micro-pitting & surface grit into height map for tactile normal detail
    height = np.clip(height + (fine - 0.5) * grit + (blotch - 0.5) * (grit * 0.6), 0.0, 1.0)
    return np.clip(albedo, 0.0, 1.0), height


def synth_slot(name, h, w=SIZE):
    """Return (albedo_rgb float32 [0..1], height float32 [0..1]) for one weathered Yuncheng trim strip."""
    sd = abs(hash(name)) % 10000
    n1 = tileable_noise(h, w, (4, 12, 32), seed=sd + 1)
    n2 = tileable_noise(h, w, (16, 48, 96), seed=sd + 7)
    n3 = tileable_noise(h, w, (48, 128), seed=sd + 19)
    yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)
    albedo = np.zeros((h, w, 3), dtype=np.float32)
    height = np.full((h, w), 0.72, dtype=np.float32)

    if name == "coping":
        base = np.array([0.55, 0.53, 0.49], dtype=np.float32)
        albedo[:] = base * (0.86 + 0.22 * n1[:, :, None])
        joint = (xx % 512 < 5) | (xx % 512 > 507)
        albedo[joint] *= 0.48
        height = 0.78 + 0.12 * n2
        height[joint] = 0.22
        albedo, height = add_street_weathering(albedo, height, seed=sd + 101, rain_top=0.72, grime_bot=0.45, efflor=0.22, grit=0.14)

    elif name == "slab_band":
        base = np.array([0.62, 0.59, 0.54], dtype=np.float32)
        albedo[:] = base * (0.85 + 0.22 * n1[:, :, None])
        groove = (yy > h - 14) & (yy < h - 8)
        albedo[groove] *= 0.52
        height = 0.76 + 0.12 * n2
        height[groove] = 0.25
        albedo, height = add_street_weathering(albedo, height, seed=sd + 102, rain_top=0.68, grime_bot=0.35, efflor=0.18, grit=0.14)

    elif name == "sill":
        base = np.array([0.67, 0.64, 0.59], dtype=np.float32)
        albedo[:] = base * (0.86 + 0.20 * n1[:, :, None])
        slope = np.clip(1.0 - yy / max(1.0, h * 0.7), 0.0, 1.0)
        height = 0.55 + 0.35 * slope + 0.08 * n2
        albedo, height = add_street_weathering(albedo, height, seed=sd + 103, rain_top=0.65, grime_bot=0.48, efflor=0.20, grit=0.12)

    elif name in ("tile_45x95", "tile_45x145"):
        tw = 48 if name == "tile_45x95" else 74
        th = 24
        row = (yy // th).astype(np.int32)
        col = (xx // tw).astype(np.int32)
        t_hash = np.sin(row * 12.9898 + col * 78.233) * 43758.5453
        t_var = (t_hash - np.floor(t_hash)) * 0.14 - 0.07
        # Occasional darkened/aged replacement tile
        aged = ((np.sin(row * 41.3 + col * 19.7) * 43758.5453) % 1.0) > 0.90
        base = np.array([0.76, 0.74, 0.69], dtype=np.float32) if name == "tile_45x95" else np.array([0.71, 0.65, 0.57], dtype=np.float32)
        albedo[:] = np.clip(base + t_var[:, :, None] + (n2[:, :, None] - 0.5) * 0.08, 0, 1)
        albedo[aged] *= 0.84
        grout = ((xx % tw) < 3) | ((yy % th) < 3)
        albedo[grout] = np.array([0.34, 0.33, 0.30], dtype=np.float32) * (0.85 + 0.3 * n3[grout, None])
        height = np.where(grout, 0.24, 0.82 + 0.06 * n2)
        albedo, height = add_street_weathering(albedo, height, seed=sd + 104, rain_top=0.58, grime_bot=0.40, efflor=0.15, grit=0.08)

    elif name == "mosaic_25":
        ts = 16
        row = (yy // ts).astype(np.int32)
        col = (xx // ts).astype(np.int32)
        t_hash = np.sin(row * 19.1 + col * 53.7) * 43758.5453
        t_var = (t_hash - np.floor(t_hash)) * 0.22 - 0.11
        # Missing/patched dark mosaic cells (~3%)
        missing = ((np.sin(row * 93.1 + col * 37.3) * 43758.5453) % 1.0) > 0.965
        base = np.array([0.69, 0.70, 0.67], dtype=np.float32)
        albedo[:] = np.clip(base + t_var[:, :, None], 0, 1)
        albedo[missing] = np.array([0.42, 0.40, 0.37], dtype=np.float32)
        grout = ((xx % ts) < 2) | ((yy % ts) < 2)
        albedo[grout] = np.array([0.30, 0.30, 0.28], dtype=np.float32)
        height = np.where(grout | missing, 0.22, 0.84 + 0.05 * n2)
        albedo, height = add_street_weathering(albedo, height, seed=sd + 105, rain_top=0.60, grime_bot=0.42, efflor=0.18, grit=0.10)

    elif name in ("brick_red", "brick_grey"):
        bw, bh = 128, 28
        row = (yy // bh).astype(np.int32)
        x_shift = (xx + (row % 2) * (bw // 2)) % w
        col = (x_shift // bw).astype(np.int32)
        b_hash = np.sin(row * 17.3 + col * 91.7) * 43758.5453
        b_var = (b_hash - np.floor(b_hash)) * 0.22 - 0.11
        if name == "brick_red":
            base = np.array([0.48, 0.23, 0.16], dtype=np.float32)
            mortar = np.array([0.52, 0.49, 0.44], dtype=np.float32)
        else:
            base = np.array([0.36, 0.38, 0.40], dtype=np.float32)
            mortar = np.array([0.54, 0.52, 0.48], dtype=np.float32)
        albedo[:] = np.clip(base + b_var[:, :, None] + (n1[:, :, None] - 0.5) * 0.14 + (n3[:, :, None] - 0.5) * 0.08, 0, 1)
        # Slightly irregular weathered mortar joints
        jitter = (n2 - 0.5) * 2.2
        joint = (((x_shift + jitter) % bw) < 5.5) | (((yy + jitter * 0.5) % bh) < 4.5)
        albedo[joint] = mortar * (0.78 + 0.32 * n3[joint, None])
        height = np.where(joint, 0.22, 0.78 + 0.16 * n2)
        albedo, height = add_street_weathering(albedo, height, seed=sd + 106, rain_top=0.55, grime_bot=0.48, efflor=0.35, grit=0.18)

    elif name == "render":
        base = np.array([0.67, 0.63, 0.56], dtype=np.float32)
        albedo[:] = base * (0.80 + 0.28 * n1[:, :, None] + (n2[:, :, None] - 0.5) * 0.14)
        # Subtle peeling/exposed darker cement patch
        peel = n1 > 0.76
        albedo[peel] *= 0.76
        height = 0.68 + 0.20 * n2
        height[peel] -= 0.18
        albedo, height = add_street_weathering(albedo, height, seed=sd + 107, rain_top=0.66, grime_bot=0.55, efflor=0.28, grit=0.20)

    elif name == "corrugated":
        wave = 0.5 + 0.5 * np.sin(xx * (2.0 * math.pi / 32.0))
        base = np.array([0.21, 0.32, 0.46], dtype=np.float32)
        albedo[:] = base * (0.80 + 0.24 * wave[:, :, None] + (n1[:, :, None] - 0.5) * 0.14)
        height = 0.30 + 0.60 * wave
        albedo, height = add_street_weathering(albedo, height, seed=sd + 108, rain_top=0.58, grime_bot=0.45, rust=0.62, grit=0.10)

    elif name == "shutter":
        slat_h = 16
        slat_phase = (yy % slat_h) / float(slat_h)
        ridge = np.sin(slat_phase * math.pi)
        base = np.array([0.52, 0.53, 0.54], dtype=np.float32)
        albedo[:] = base * (0.76 + 0.28 * ridge[:, :, None] + (n1[:, :, None] - 0.5) * 0.14)
        seam = (yy % slat_h) < 2
        albedo[seam] *= 0.42
        height = 0.35 + 0.55 * ridge
        height[seam] = 0.12
        albedo, height = add_street_weathering(albedo, height, seed=sd + 109, rain_top=0.45, grime_bot=0.68, rust=0.42, grit=0.12)

    elif name == "sign_band":
        base = np.array([0.75, 0.76, 0.76], dtype=np.float32)
        albedo[:] = base * (0.88 + 0.16 * n1[:, :, None])
        seam = (xx % 256 < 3) | (yy < 10) | (yy > h - 10)
        albedo[seam] *= 0.45
        height = np.where(seam, 0.22, 0.84)
        albedo, height = add_street_weathering(albedo, height, seed=sd + 110, rain_top=0.62, grime_bot=0.32, rust=0.22, grit=0.07)

    elif name == "bars_011":
        pitch = 64
        bar = ((xx % pitch) < 10) | (yy < 10) | (yy > h - 10)
        albedo[:] = np.where(bar[:, :, None], np.array([0.22, 0.23, 0.24], dtype=np.float32), np.array([0.07, 0.08, 0.09], dtype=np.float32))
        height = np.where(bar, 0.88, 0.12)
        albedo, height = add_street_weathering(albedo, height, seed=sd + 111, rain_top=0.35, grime_bot=0.35, rust=0.58, grit=0.08)

    elif name == "details":
        base = np.array([0.45, 0.45, 0.44], dtype=np.float32)
        albedo[:] = base * (0.82 + 0.24 * n1[:, :, None])
        cell_x = (xx % 128)
        vent = (cell_x > 20) & (cell_x < 108) & (yy > 18) & (yy < h - 18) & ((yy % 8) < 3)
        rivet = (((cell_x - 10) ** 2 + (yy - h * 0.5) ** 2) < 16) | (((cell_x - 118) ** 2 + (yy - h * 0.5) ** 2) < 16)
        albedo[vent] *= 0.38
        albedo[rivet] = np.array([0.66, 0.64, 0.60], dtype=np.float32)
        height = 0.68 + 0.10 * n2
        height[vent] = 0.18
        height[rivet] = 0.96
        albedo, height = add_street_weathering(albedo, height, seed=sd + 112, rain_top=0.55, grime_bot=0.45, rust=0.52, grit=0.14)

    height = apply_trim_bevel(height, BEVEL_PX, depth=0.35)
    return np.clip(albedo, 0.0, 1.0), np.clip(height, 0.0, 1.0)


def height_to_normal(height_map, strength=3.6):
    """Convert [0..1] height map to OpenGL tangent-space normal map RGB [0..255] (horizontally periodic)."""
    dx = (np.roll(height_map, -1, axis=1) - np.roll(height_map, 1, axis=1)) * strength
    dy = (np.roll(height_map, -1, axis=0) - np.roll(height_map, 1, axis=0)) * strength
    nx = -dx
    ny = dy
    nz = np.ones_like(height_map, dtype=np.float32)
    inv_len = 1.0 / np.sqrt(nx * nx + ny * ny + nz * nz + 1e-8)
    nx *= inv_len
    ny *= inv_len
    nz *= inv_len
    rgb = np.stack([(nx * 0.5 + 0.5), (ny * 0.5 + 0.5), (nz * 0.5 + 0.5)], axis=-1)
    return np.clip(rgb * 255.0, 0, 255).astype(np.uint8)


def generate_trim_atlas(out_dir, write_png=True):
    os.makedirs(out_dir, exist_ok=True)
    albedo_full = np.zeros((SIZE, SIZE, 3), dtype=np.float32)
    height_full = np.zeros((SIZE, SIZE), dtype=np.float32)
    manifest_slots = {}

    y = 0
    for name, sh in SLOTS:
        alb, hgt = synth_slot(name, sh, SIZE)
        albedo_full[y:y + sh, :, :] = alb
        height_full[y:y + sh, :] = hgt
        manifest_slots[name] = {
            "y_px": y,
            "h_px": sh,
            "v_min": round(1.0 - (y + sh) / float(SIZE), 6),
            "v_max": round(1.0 - y / float(SIZE), 6),
            "bevel_px": BEVEL_PX,
            "repeat_m": 2.0,
        }
        y += sh

    c_img = Image.fromarray(np.clip(albedo_full * 255.0, 0, 255).astype(np.uint8))
    n_img = Image.fromarray(height_to_normal(height_full, strength=3.6))

    c_img.save(os.path.join(out_dir, "trim_c.webp"), format="WEBP", quality=88, method=6)
    n_img.save(os.path.join(out_dir, "trim_n.webp"), format="WEBP", quality=92, method=6)

    if write_png:
        c_img.save(os.path.join(out_dir, "trim_c.png"))
        n_img.save(os.path.join(out_dir, "trim_n.png"))

    ktx_built = False
    if subprocess.run(["which", "toktx"], capture_output=True).returncode == 0:
        subprocess.run(["toktx", "--t2", "--encode", "etc1s", "--srgb", os.path.join(out_dir, "trim_c.ktx2"), os.path.join(out_dir, "trim_c.png")], check=False)
        subprocess.run(["toktx", "--t2", "--encode", "uastc", "--normal_mode", os.path.join(out_dir, "trim_n.ktx2"), os.path.join(out_dir, "trim_n.png")], check=False)
        ktx_built = True

    manifest = {
        "id": "tex.trim",
        "size": SIZE,
        "texel_density_px_per_m": PX_PER_M,
        "uv_repeat_m": 2.0,
        "bevel_cm": 1.2,
        "bevel_px": BEVEL_PX,
        "weathering": "yuncheng_street_v2",
        "slot_count": len(SLOTS),
        "ktx2_built": ktx_built,
        "slots": manifest_slots,
    }
    with open(os.path.join(out_dir, "trim_manifest.json"), "w", encoding="utf-8") as f:
        json.dump(manifest, f, indent=2, ensure_ascii=False)
    return manifest


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("--out", default="app/public/tex/kit", help="Output directory")
    args = ap.parse_args()
    m = generate_trim_atlas(args.out)
    print(f"Generated weathered tex.trim ({m['slot_count']} slots, {m['size']}x{m['size']}) -> {args.out}")
