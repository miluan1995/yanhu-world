#!/usr/bin/env python3
"""Generate pure-MIT deterministic 4x4 semantic PBR + Emissive atlases for all 6 V10 Yuncheng architectural kits.

Outputs (under app/public/tex/):
  - v10_kit0{1..6}_c.webp  (2048x2048 sRGB albedo)
  - v10_kit0{1..6}_n.webp  (1024x1024 linear tangent-space normal)
  - v10_kit0{1..6}_mr.webp (1024x1024 linear ORM-like: R=255, G=roughness, B=metalness)
  - v10_kit0{1..6}_e.webp  (1024x1024 sRGB night emissive)

Kit_03 retains the exact approved v2 pixel output from PR #49.
"""
from __future__ import annotations

import argparse
from pathlib import Path
import numpy as np
from PIL import Image

REPO = Path(__file__).resolve().parents[2]
TEX_DIR = REPO / "app" / "public" / "tex"

GRID = 4
CSZ = 512   # Albedo cell size -> 2048x2048
NSZ = 256   # Normal / MR / Emissive cell size -> 1024x1024

# Deterministic 4x4 cell map (col, row_from_top): shared with convert_v10_community.py
CELLS = {
    "Arch_Wall": (0, 0),
    "Arch_Podium": (1, 0),
    "Arch_Trim": (2, 0),
    "Arch_LowEGlass": (3, 0),
    "Arch_BalGlass": (0, 1),
    "Arch_RoomDark": (1, 1),
    "Arch_RoomLitWarm": (2, 1),
    "Arch_RoomLitSoft": (3, 1),
    "Arch_Curtain": (0, 2),
    "Arch_CrownLED": (1, 2),
    "Arch_RoofMembrane": (2, 2),
    "Arch_RoofEquip": (3, 2),
    "Arch_RoofSolar": (0, 3),
    "Arch_Coping": (1, 3),
}

# Distinct Yuncheng architectural style palettes
KIT_PROFILES = {
    "kit01": {  # 现代公建化 (silver-grey aluminum curtain + dark charcoal granite + gunmetal trim)
        "seed_offset": 1000,
        "wall_mode": "aluminum",
        "wall": "#B6BCC4",
        "podium": "#3B3E44",
        "trim": "#464C55",
        "trim_met": 0.62,
        "trim_rgh": 0.36,
        "lowe_top": "#31536F",
        "lowe_bot": "#1D3549",
        "bal_top": "#4F718A",
        "bal_bot": "#344E63",
        "roof_mode": "membrane",
        "roof": "#585E66",
        "coping": "#3D4249",
        "crown_em": "#DCEBFF",
        "crown_base": "#C4D0DC",
        "warm_em": "#FFD082",
        "soft_em": "#E8F0FF",
        "lit_scale": 1.0,
    },
    "kit02": {  # 新中式禅意 (warm limestone + dark espresso-bronze eaves + slate-tile roof)
        "seed_offset": 2000,
        "wall_mode": "stucco",
        "wall": "#C5BCB0",
        "podium": "#44413E",
        "trim": "#4A3B31",
        "trim_met": 0.28,
        "trim_rgh": 0.48,
        "lowe_top": "#335066",
        "lowe_bot": "#1D2F3E",
        "bal_top": "#566F80",
        "bal_bot": "#3B4F5E",
        "roof_mode": "tile",
        "roof": "#3E4248",
        "coping": "#3A332E",
        "crown_em": "#FFD588",
        "crown_base": "#C9B896",
        "warm_em": "#FFC466",
        "soft_em": "#FFE5B2",
        "lit_scale": 1.0,
    },
    "kit03": {  # 简欧暖驼真石漆 (approved v2 exact baseline!)
        "seed_offset": 3000,
        "wall_mode": "stucco",
        "wall": "#C7B08E",
        "podium": "#484542",
        "trim": "#8D7960",
        "trim_met": 0.18,
        "trim_rgh": 0.58,
        "lowe_top": "#355770",
        "lowe_bot": "#1E3344",
        "bal_top": "#5A7B90",
        "bal_bot": "#3E586B",
        "roof_mode": "membrane",
        "roof": "#62676D",
        "coping": "#4A4E54",
        "crown_em": "#FFD982",
        "crown_base": "#D8C8A0",
        "warm_em": "#FFC66B",
        "soft_em": "#FFE6B0",
        "lit_scale": 1.0,
    },
    "kit04": {  # 现代简约双色 (warm light-grey stucco + graphite trim + medium-dark granite)
        "seed_offset": 4000,
        "wall_mode": "stucco",
        "wall": "#B8B3AA",
        "podium": "#4E5156",
        "trim": "#5A5E65",
        "trim_met": 0.25,
        "trim_rgh": 0.48,
        "lowe_top": "#32526B",
        "lowe_bot": "#1C3142",
        "bal_top": "#537286",
        "bal_bot": "#3A5263",
        "roof_mode": "membrane",
        "roof": "#5E636A",
        "coping": "#464A50",
        "crown_em": "#FFE0A0",
        "crown_base": "#D0C8B8",
        "warm_em": "#FFC972",
        "soft_em": "#FFEBCA",
        "lit_scale": 1.0,
    },
    "kit05": {  # 90s-2000s 单位多层 (light beige-grey ceramic strips + taupe-brown frames + weathered concrete)
        "seed_offset": 5000,
        "wall_mode": "tile_strip",
        "wall": "#C4BCB0",
        "podium": "#6C6D6B",
        "trim": "#766F66",
        "trim_met": 0.08,
        "trim_rgh": 0.68,
        "lowe_top": "#31485A",
        "lowe_bot": "#1E2E3B",
        "bal_top": "#526876",
        "bal_bot": "#3B4D59",
        "roof_mode": "membrane",
        "roof": "#5C5F62",
        "coping": "#525456",
        "crown_em": "#FFD180",
        "crown_base": "#C8BEA8",
        "warm_em": "#FFBA5C",
        "soft_em": "#FFE0A3",
        "lit_scale": 0.90,
    },
    "kit06": {  # 晋南老旧红砖步梯楼 (weathered terracotta red brick + cement grey sills + dark asphalt roof)
        "seed_offset": 6000,
        "wall_mode": "red_brick",
        "wall": "#9E5B47",
        "podium": "#5E5C59",
        "trim": "#8E8B84",
        "trim_met": 0.04,
        "trim_rgh": 0.78,
        "lowe_top": "#2E404D",
        "lowe_bot": "#1B2832",
        "bal_top": "#54636C",
        "bal_bot": "#3B4850",
        "roof_mode": "membrane",
        "roof": "#56585A",
        "coping": "#4E4D4B",
        "crown_em": "#FFCB70",
        "crown_base": "#B5A894",
        "warm_em": "#FFB352",
        "soft_em": "#FFDDA0",
        "lit_scale": 0.85,
    },
}


def hex_rgb(h: str) -> np.ndarray:
    h = h.lstrip("#")
    return np.array([int(h[0:2], 16), int(h[2:4], 16), int(h[4:6], 16)], dtype=np.float32)


def height_to_normal(h: np.ndarray, strength: float = 1.6) -> np.ndarray:
    dx = (np.roll(h, -1, axis=1) - np.roll(h, 1, axis=1)) * 0.5 * strength
    dy = (np.roll(h, -1, axis=0) - np.roll(h, 1, axis=0)) * 0.5 * strength
    nx = -dx
    ny = dy  # OpenGL tangent Y+ up
    nz = np.ones_like(h)
    ln = np.sqrt(nx * nx + ny * ny + nz * nz) + 1e-8
    rgb = np.stack([(nx / ln) * 0.5 + 0.5, (ny / ln) * 0.5 + 0.5, (nz / ln) * 0.5 + 0.5], axis=-1)
    return np.clip(rgb * 255.0, 0, 255).astype(np.uint8)


def tileable_noise(rng: np.random.Generator, sz: int, freq: int) -> np.ndarray:
    base = rng.normal(0.0, 1.0, (freq, freq)).astype(np.float32)
    pil = Image.fromarray(((base - base.min()) / (np.ptp(base) + 1e-6) * 255.0).astype(np.uint8), mode="L")
    up = np.asarray(pil.resize((sz, sz), Image.Resampling.BICUBIC), dtype=np.float32) / 255.0
    return up - 0.5


def make_cell(name: str, sz: int, seed: int, prof: dict):
    rng = np.random.default_rng(seed)
    c = np.zeros((sz, sz, 3), dtype=np.float32)
    h = np.full((sz, sz), 0.5, dtype=np.float32)
    rgh = np.full((sz, sz), 0.78, dtype=np.float32)
    met = np.zeros((sz, sz), dtype=np.float32)
    em = np.zeros((sz, sz, 3), dtype=np.float32)

    yy, xx = np.mgrid[0:sz, 0:sz]
    u = xx / float(sz)
    v = yy / float(sz)

    if name == "Arch_Wall":
        base = hex_rgb(prof["wall"])
        wm = prof["wall_mode"]
        if wm == "stucco":
            n_fine = rng.normal(0.0, 1.0, (sz, sz)).astype(np.float32)
            n_mid = tileable_noise(rng, sz, 16)
            n_big = tileable_noise(rng, sz, 5)
            grain = n_fine * 5.5 + n_mid * 12.0 + n_big * 10.0
            speck = (rng.random((sz, sz)) < 0.08).astype(np.float32) * (-20.0)
            c = base[None, None, :] + grain[..., None] + speck[..., None]
            h = 0.5 + n_fine * 0.09 + n_mid * 0.16
            cy = (yy % (sz // 4))
            groove_h = ((cy < max(1, sz // 140)) | (cy >= sz // 4 - max(1, sz // 240))).astype(np.float32)
            cx = (xx % (sz // 2))
            groove_v = (cx < max(1, sz // 240)).astype(np.float32) * 0.72
            groove = np.clip(groove_h + groove_v, 0.0, 1.0)
            c -= groove[..., None] * 30.0
            h -= groove * 0.38
            rgh = 0.80 + n_mid * 0.08 + groove * 0.08
            met[:] = 0.0
        elif wm == "aluminum":
            n_mid = tileable_noise(rng, sz, 8)
            brush = tileable_noise(rng, sz, 32)
            ph = sz // 4
            pw = sz // 2
            ri = yy // ph
            ci = xx // pw
            prng = np.random.default_rng(seed + 7)
            ptint = prng.uniform(-7.0, 7.0, (8, 8, 1)).astype(np.float32)[ri % 8, ci % 8]
            gy = (yy % ph) < max(2, sz // 128)
            gx = (xx % pw) < max(2, sz // 128)
            seam = (gy | gx).astype(np.float32)
            c = base[None, None, :] + ptint + n_mid[..., None] * 5.0 + brush[..., None] * 3.0 - seam[..., None] * 48.0
            h = 0.52 + brush * 0.02 - seam * 0.45
            rgh = 0.34 + n_mid * 0.05 + seam * 0.35
            met = 0.60 - seam * 0.45
        elif wm == "tile_strip":
            # 90s-2000s Chinese residential thin horizontal mosaic/ceramic strips
            n_fine = rng.normal(0.0, 1.0, (sz, sz)).astype(np.float32)
            n_big = tileable_noise(rng, sz, 6)
            rh = max(6, sz // 32)
            cw = max(16, sz // 8)
            ri = yy // rh
            xsh = (xx + (ri % 2) * (cw // 2)) % sz
            ci = xsh // cw
            trng = np.random.default_rng(seed + 13)
            tval = trng.uniform(-12.0, 12.0, (64, 16, 1)).astype(np.float32)[ri % 64, ci % 16]
            mortar_h = (yy % rh) < max(1, sz // 256)
            mortar_v = (xsh % cw) < max(1, sz // 256)
            mortar = (mortar_h | mortar_v).astype(np.float32)
            mcol = hex_rgb("#9B958C")
            tc = base[None, None, :] + tval + n_big[..., None] * 14.0 + n_fine[..., None] * 3.5
            c = tc * (1.0 - mortar[..., None]) + mcol[None, None, :] * mortar[..., None]
            h = 0.55 + n_fine * 0.04 - mortar * 0.32
            rgh = 0.52 + n_big * 0.08 + mortar * 0.38
            met[:] = 0.0
        elif wm == "red_brick":
            # Weathered southern Shanxi running-bond red brick masonry
            n_fine = rng.normal(0.0, 1.0, (sz, sz)).astype(np.float32)
            n_big = tileable_noise(rng, sz, 5)
            n_soot = np.clip(tileable_noise(rng, sz, 9) + 0.1, -0.4, 0.5)
            rh = max(8, sz // 24)
            cw = max(20, sz // 8)
            ri = yy // rh
            xsh = (xx + (ri % 2) * (cw // 2)) % sz
            ci = xsh // cw
            brng = np.random.default_rng(seed + 29)
            bv = brng.uniform(-18.0, 18.0, (64, 16, 1)).astype(np.float32)
            br_r = brng.uniform(-10.0, 14.0, (64, 16, 1)).astype(np.float32)
            btint = np.concatenate([bv + br_r, bv + br_r * 0.3, bv - br_r * 0.25], axis=-1)[ri % 64, ci % 16]
            mortar_h = (yy % rh) < max(2, sz // 180)
            mortar_v = (xsh % cw) < max(2, sz // 180)
            mortar = (mortar_h | mortar_v).astype(np.float32)
            mcol = hex_rgb("#9B958C")
            bc = base[None, None, :] + btint + n_fine[..., None] * 6.0 + n_big[..., None] * 14.0 - n_soot[..., None] * 22.0
            c = bc * (1.0 - mortar[..., None]) + mcol[None, None, :] * mortar[..., None]
            h = 0.56 + n_fine * 0.10 - mortar * 0.42
            rgh = 0.86 + n_big * 0.06 + mortar * 0.08
            met[:] = 0.0

    elif name == "Arch_Podium":
        base = hex_rgb(prof["podium"])
        n_fine = rng.normal(0.0, 1.0, (sz, sz)).astype(np.float32)
        n_mid = tileable_noise(rng, sz, 20)
        row_h = sz // 4
        col_w = sz // 2
        row_idx = yy // row_h
        x_shift = (xx + (row_idx % 2) * (col_w // 2)) % sz
        col_idx = x_shift // col_w
        block_rng = np.random.default_rng(seed + 11)
        block_val = block_rng.uniform(-11.0, 11.0, (8, 8, 1)).astype(np.float32)
        block_warm = block_rng.uniform(-2.0, 2.5, (8, 8, 1)).astype(np.float32)
        block_tint = np.concatenate([block_val + block_warm, block_val + block_warm * 0.3, block_val - block_warm * 0.6], axis=-1)
        tint = block_tint[row_idx % 8, col_idx % 8]
        c = base[None, None, :] + tint + n_fine[..., None] * 5.0 + n_mid[..., None] * 8.0
        gy = (yy % row_h) < max(2, sz // 140)
        gx = (x_shift % col_w) < max(2, sz // 140)
        joint = (gy | gx).astype(np.float32)
        c -= joint[..., None] * 28.0
        h = 0.52 + n_fine * 0.06 + n_mid * 0.09 - joint * 0.40
        rgh = 0.66 + n_mid * 0.09 + joint * 0.16
        met[:] = 0.05

    elif name == "Arch_Trim":
        base = hex_rgb(prof["trim"])
        n_mid = tileable_noise(rng, sz, 10)
        streak = tileable_noise(rng, sz, 32)
        bands = np.sin(v * np.pi * 6.0) * 5.0
        c = base[None, None, :] + n_mid[..., None] * 8.0 + streak[..., None] * 4.5 + bands[..., None]
        h = 0.5 + bands * 0.02 + n_mid * 0.08
        rgh = prof["trim_rgh"] + n_mid * 0.06
        met[:] = prof["trim_met"]

    elif name == "Arch_LowEGlass":
        top = hex_rgb(prof["lowe_top"])
        bot = hex_rgb(prof["lowe_bot"])
        grad = top[None, None, :] * (1.0 - v[..., None]) + bot[None, None, :] * v[..., None]
        diag = np.sin((u * 0.9 + v * 0.45) * np.pi * 2.0) * 8.0
        n_s = tileable_noise(rng, sz, 8) * 5.0
        c = grad + diag[..., None] + n_s[..., None]
        mull = ((xx % (sz // 2) < max(2, sz // 128)) | (yy % (sz // 2) < max(2, sz // 128))).astype(np.float32)
        c = c * (1.0 - mull[..., None]) + hex_rgb("#3E434B")[None, None, :] * mull[..., None]
        rgh = 0.14 * (1.0 - mull) + 0.42 * mull
        met = 0.45 * (1.0 - mull) + 0.72 * mull
        h = 0.48 + mull * 0.15

    elif name == "Arch_BalGlass":
        top = hex_rgb(prof["bal_top"])
        bot = hex_rgb(prof["bal_bot"])
        grad = top[None, None, :] * (1.0 - v[..., None]) + bot[None, None, :] * v[..., None]
        n_s = tileable_noise(rng, sz, 12) * 4.0
        c = grad + n_s[..., None]
        edge = ((yy < max(3, sz // 48)) | (yy > sz - max(3, sz // 48))).astype(np.float32)
        c = c * (1.0 - edge[..., None]) + hex_rgb("#4C5158")[None, None, :] * edge[..., None]
        rgh = 0.22 * (1.0 - edge) + 0.40 * edge
        met = 0.30 * (1.0 - edge) + 0.75 * edge
        h = 0.5 + edge * 0.12

    elif name == "Arch_RoomDark":
        top = hex_rgb("#263E52")
        bot = hex_rgb("#162634")
        grad = top[None, None, :] * (1.0 - v[..., None]) + bot[None, None, :] * v[..., None]
        depth = 0.88 + 0.14 * np.sin((u * 0.8 + v * 0.4) * np.pi * 2.0)
        c = grad * depth[..., None] + tileable_noise(rng, sz, 8)[..., None] * 3.5
        rgh[:] = 0.16
        met[:] = 0.44

    elif name == "Arch_RoomLitWarm":
        top = hex_rgb("#2C4860")
        bot = hex_rgb("#1C3244")
        c = top[None, None, :] * (1.0 - v[..., None]) + bot[None, None, :] * v[..., None] + tileable_noise(rng, sz, 8)[..., None] * 3.0
        vign = np.clip(1.0 - 0.25 * ((u - 0.5) ** 2 + (v - 0.45) ** 2) * 2.0, 0.72, 1.0)
        ceil_band = np.clip(1.0 - v * 1.3, 0.0, 1.0) * 0.25
        drape = ((u < 0.12) | (u > 0.88)).astype(np.float32) * 0.35
        em_col = hex_rgb(prof["warm_em"])
        em = em_col[None, None, :] * (np.clip(vign + ceil_band - drape * 0.45, 0.45, 1.0) * prof["lit_scale"])[..., None]
        rgh[:] = 0.16
        met[:] = 0.42

    elif name == "Arch_RoomLitSoft":
        top = hex_rgb("#35556E")
        bot = hex_rgb("#21384B")
        c = top[None, None, :] * (1.0 - v[..., None]) + bot[None, None, :] * v[..., None] + tileable_noise(rng, sz, 8)[..., None] * 3.0
        vign = np.clip(1.0 - 0.22 * ((u - 0.5) ** 2 + (v - 0.5) ** 2) * 1.8, 0.74, 1.0)
        blind = (np.sin(v * np.pi * 16.0) * 0.03 + 0.97)
        drape = ((u < 0.09) | (u > 0.91)).astype(np.float32) * 0.28
        em_col = hex_rgb(prof["soft_em"])
        em = em_col[None, None, :] * (np.clip(vign * blind - drape * 0.38, 0.45, 1.0) * prof["lit_scale"])[..., None]
        rgh[:] = 0.16
        met[:] = 0.40

    elif name == "Arch_Curtain":
        base = hex_rgb("#2E475C")
        folds = np.sin(u * np.pi * 14.0) * 6.5 + np.sin(u * np.pi * 7.0 + 0.8) * 3.0
        sheen = (0.92 + 0.16 * (1.0 - v))
        c = base[None, None, :] * sheen[..., None] + folds[..., None]
        h = 0.5 + folds * 0.006
        rgh[:] = 0.18
        met[:] = 0.40

    elif name == "Arch_CrownLED":
        base = hex_rgb(prof["crown_base"])
        band = np.clip(1.0 - np.abs(v - 0.5) * 1.2, 0.55, 1.0)
        c = base[None, None, :] * (0.85 + 0.2 * band[..., None])
        em = hex_rgb(prof["crown_em"])[None, None, :] * ((0.75 + 0.25 * band) * prof["lit_scale"])[..., None]
        rgh[:] = 0.32
        met[:] = 0.10

    elif name == "Arch_RoofMembrane":
        base = hex_rgb(prof["roof"])
        n_big = tileable_noise(rng, sz, 6) * 14.0
        n_fine = rng.normal(0.0, 1.0, (sz, sz)).astype(np.float32) * 4.5
        if prof["roof_mode"] == "tile":
            # New-Chinese standing-seam slate roof tile ribs
            rib = np.sin(u * np.pi * 24.0) * 0.5 + 0.5
            lap = ((yy % (sz // 8)) < max(2, sz // 140)).astype(np.float32)
            c = base[None, None, :] + n_big[..., None] * 0.6 + n_fine[..., None] + (rib[..., None] - 0.5) * 18.0 - lap[..., None] * 22.0
            h = 0.5 + (rib - 0.5) * 0.35 - lap * 0.25
            rgh = 0.68 + (1.0 - rib) * 0.14
            met[:] = 0.08
        else:
            seam = ((yy % (sz // 4)) < max(2, sz // 130)).astype(np.float32)
            c = base[None, None, :] + n_big[..., None] + n_fine[..., None] - seam[..., None] * 20.0
            h = 0.5 + n_big * 0.01 - seam * 0.20
            rgh = 0.86 + n_big * 0.005
            met[:] = 0.0

    elif name == "Arch_RoofEquip":
        base = hex_rgb("#8E949A")
        brush = tileable_noise(rng, sz, 32) * 5.0
        louver = ((yy % (sz // 16)) < max(1, sz // 96)).astype(np.float32) * ((u > 0.18) & (u < 0.82) & (v > 0.2) & (v < 0.8)).astype(np.float32)
        panel = ((xx < 3) | (xx > sz - 4) | (yy < 3) | (yy > sz - 4)).astype(np.float32)
        c = base[None, None, :] + brush[..., None] - louver[..., None] * 28.0 - panel[..., None] * 20.0
        h = 0.5 - louver * 0.25 - panel * 0.15
        rgh = 0.42 + louver * 0.2
        met = 0.65 - louver * 0.15

    elif name == "Arch_RoofSolar":
        base = hex_rgb("#1F3452")
        gx = (xx % (sz // 6)) < max(1, sz // 180)
        gy = (yy % (sz // 8)) < max(1, sz // 180)
        bus = (gx | gy).astype(np.float32)
        sheen = np.sin((u + v) * np.pi) * 10.0
        c = (base[None, None, :] + sheen[..., None]) * (1.0 - bus[..., None]) + hex_rgb("#BAC6D4")[None, None, :] * bus[..., None]
        h = 0.5 + bus * 0.08
        rgh = 0.20 * (1.0 - bus) + 0.35 * bus
        met = 0.55 * (1.0 - bus) + 0.85 * bus

    elif name == "Arch_Coping":
        base = hex_rgb(prof["coping"])
        n_m = tileable_noise(rng, sz, 12) * 5.0
        seam = ((xx % (sz // 2)) < max(1, sz // 160)).astype(np.float32)
        c = base[None, None, :] + n_m[..., None] - seam[..., None] * 18.0
        h = 0.5 - seam * 0.2
        rgh[:] = 0.50
        met[:] = 0.45

    return (
        np.clip(c, 0, 255).astype(np.uint8),
        height_to_normal(h, strength=2.2),
        np.clip(np.stack([np.full((sz, sz), 255.0), rgh * 255.0, met * 255.0], axis=-1), 0, 255).astype(np.uint8),
        np.clip(em, 0, 255).astype(np.uint8),
    )


def build_kit(kit: str) -> int:
    prof = KIT_PROFILES[kit]
    c_atlas = np.full((CSZ * GRID, CSZ * GRID, 3), 180, dtype=np.uint8)
    n_atlas = np.full((NSZ * GRID, NSZ * GRID, 3), [128, 128, 255], dtype=np.uint8)
    mr_atlas = np.full((NSZ * GRID, NSZ * GRID, 3), [255, 200, 0], dtype=np.uint8)
    e_atlas = np.zeros((NSZ * GRID, NSZ * GRID, 3), dtype=np.uint8)

    for idx, (name, (col, row)) in enumerate(CELLS.items()):
        c_cell, _, _, _ = make_cell(name, CSZ, seed=prof["seed_offset"] + idx * 17, prof=prof)
        _, n_cell, mr_cell, e_cell = make_cell(name, NSZ, seed=prof["seed_offset"] + idx * 17, prof=prof)
        c_atlas[row * CSZ:(row + 1) * CSZ, col * CSZ:(col + 1) * CSZ] = c_cell
        n_atlas[row * NSZ:(row + 1) * NSZ, col * NSZ:(col + 1) * NSZ] = n_cell
        mr_atlas[row * NSZ:(row + 1) * NSZ, col * NSZ:(col + 1) * NSZ] = mr_cell
        e_atlas[row * NSZ:(row + 1) * NSZ, col * NSZ:(col + 1) * NSZ] = e_cell

    outputs = [
        (TEX_DIR / f"v10_{kit}_c.webp", c_atlas, 84),
        (TEX_DIR / f"v10_{kit}_n.webp", n_atlas, 82),
        (TEX_DIR / f"v10_{kit}_mr.webp", mr_atlas, 80),
        (TEX_DIR / f"v10_{kit}_e.webp", e_atlas, 82),
    ]
    total = 0
    for path, arr, q in outputs:
        Image.fromarray(arr, mode="RGB").save(path, format="WEBP", quality=q, method=6)
        sz = path.stat().st_size
        total += sz
        print(f"  WROTE {path.name}: {arr.shape[1]}x{arr.shape[0]}  {sz / 1024:.1f} KB")
    print(f"TOTAL v10_{kit}: {total / 1024:.1f} KB")
    return total


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--kits", default="kit01,kit02,kit03,kit04,kit05,kit06")
    args = ap.parse_args()
    TEX_DIR.mkdir(parents=True, exist_ok=True)
    grand = 0
    for k in [x.strip() for x in args.kits.split(",") if x.strip()]:
        if k == "kit03" and (TEX_DIR / "v10_kit03_c.webp").exists():
            # Preserve approved PR #49 kit03 files untouched byte-for-byte
            kbytes = sum((TEX_DIR / f"v10_kit03_{s}.webp").stat().st_size for s in ("c", "n", "mr", "e"))
            print(f"KEEP existing approved v10_kit03: {kbytes / 1024:.1f} KB")
            grand += kbytes
            continue
        print(f"Building v10_{k}...")
        grand += build_kit(k)
    print(f"GRAND TOTAL all kits: {grand / 1024:.1f} KB ({grand / 1024 / 1024:.2f} MB)")


if __name__ == "__main__":
    main()
