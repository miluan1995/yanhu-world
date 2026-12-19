#!/usr/bin/env python3
"""Generate pure-MIT deterministic 4x4 semantic PBR + Emissive atlas for V10 Kit_03.

Outputs (under app/public/tex/):
  - v10_kit03_c.webp  (2048x2048 sRGB albedo)
  - v10_kit03_n.webp  (1024x1024 linear tangent-space normal)
  - v10_kit03_mr.webp (1024x1024 linear ORM-like: R=255, G=roughness, B=metalness)
  - v10_kit03_e.webp  (1024x1024 sRGB night emissive)
"""
from __future__ import annotations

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


def make_cell(name: str, sz: int, seed: int):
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
        # Warm Yuncheng sandstone-beige true-stone-paint (#D4C4A8) + stone speckle + horizontal reveal joints
        base = hex_rgb("#D4C4A8")
        n_fine = rng.normal(0.0, 1.0, (sz, sz)).astype(np.float32)
        n_mid = tileable_noise(rng, sz, 16)
        n_big = tileable_noise(rng, sz, 5)
        grain = n_fine * 4.5 + n_mid * 10.0 + n_big * 9.0
        # Slight warm/cool stone-paint speckle dots
        speck = (rng.random((sz, sz)) < 0.06).astype(np.float32) * (-16.0)
        c = base[None, None, :] + grain[..., None] + speck[..., None]
        h = 0.5 + n_fine * 0.08 + n_mid * 0.14
        # Horizontal course grooves (4 courses per tile) + subtle vertical panel seams
        cy = (yy % (sz // 4))
        groove_h = ((cy < max(1, sz // 160)) | (cy >= sz // 4 - max(1, sz // 256))).astype(np.float32)
        cx = (xx % (sz // 2))
        groove_v = (cx < max(1, sz // 256)).astype(np.float32) * 0.65
        groove = np.clip(groove_h + groove_v, 0.0, 1.0)
        c -= groove[..., None] * 26.0
        h -= groove * 0.35
        rgh = 0.78 + n_mid * 0.08 + groove * 0.08
        met[:] = 0.0

    elif name == "Arch_Podium":
        # Dark flamed grey-brown granite ashlar (#54504B) with staggered block joints
        base = hex_rgb("#54504B")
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
        # Warm champagne-travertine trim (#C4AE8A)
        base = hex_rgb("#C4AE8A")
        n_mid = tileable_noise(rng, sz, 10)
        streak = tileable_noise(rng, sz, 32)
        bands = np.sin(v * np.pi * 6.0) * 5.0
        c = base[None, None, :] + n_mid[..., None] * 7.0 + streak[..., None] * 4.0 + bands[..., None]
        h = 0.5 + bands * 0.02 + n_mid * 0.06
        rgh = 0.65 + n_mid * 0.06
        met[:] = 0.08

    elif name == "Arch_LowEGlass":
        # Deep architectural blue-slate Low-E glazing (#2A4458) with subtle reflection gradient & mullions
        top = hex_rgb("#355770")
        bot = hex_rgb("#1E3344")
        grad = top[None, None, :] * (1.0 - v[..., None]) + bot[None, None, :] * v[..., None]
        diag = np.sin((u * 0.9 + v * 0.45) * np.pi * 2.0) * 8.0
        n_s = tileable_noise(rng, sz, 8) * 5.0
        c = grad + diag[..., None] + n_s[..., None]
        # Thin anodized mullion cross
        mull = ((xx % (sz // 2) < max(2, sz // 128)) | (yy % (sz // 2) < max(2, sz // 128))).astype(np.float32)
        c = c * (1.0 - mull[..., None]) + hex_rgb("#3E434B")[None, None, :] * mull[..., None]
        rgh = 0.14 * (1.0 - mull) + 0.42 * mull
        met = 0.45 * (1.0 - mull) + 0.72 * mull
        h = 0.48 + mull * 0.15

    elif name == "Arch_BalGlass":
        # Semi-frosted tinted balcony balustrade glass (#4B687C)
        top = hex_rgb("#5A7B90")
        bot = hex_rgb("#3E586B")
        grad = top[None, None, :] * (1.0 - v[..., None]) + bot[None, None, :] * v[..., None]
        n_s = tileable_noise(rng, sz, 12) * 4.0
        c = grad + n_s[..., None]
        edge = ((yy < max(3, sz // 48)) | (yy > sz - max(3, sz // 48))).astype(np.float32)
        c = c * (1.0 - edge[..., None]) + hex_rgb("#4C5158")[None, None, :] * edge[..., None]
        rgh = 0.22 * (1.0 - edge) + 0.40 * edge
        met = 0.30 * (1.0 - edge) + 0.75 * edge
        h = 0.5 + edge * 0.12

    elif name == "Arch_RoomDark":
        # Deep charcoal-blue reflective glazing (#1E3244, r=0.16, m=0.44)
        top = hex_rgb("#263E52")
        bot = hex_rgb("#162634")
        grad = top[None, None, :] * (1.0 - v[..., None]) + bot[None, None, :] * v[..., None]
        depth = 0.88 + 0.14 * np.sin((u * 0.8 + v * 0.4) * np.pi * 2.0)
        c = grad * depth[..., None] + tileable_noise(rng, sz, 8)[..., None] * 3.5
        rgh[:] = 0.16
        met[:] = 0.44

    elif name == "Arch_RoomLitWarm":
        # Day: recessed dark blue-grey reflective glazing (#2D4558); Night emissive: warm golden-amber (#FFB866)
        top = hex_rgb("#355269")
        bot = hex_rgb("#223647")
        c = top[None, None, :] * (1.0 - v[..., None]) + bot[None, None, :] * v[..., None] + tileable_noise(rng, sz, 8)[..., None] * 3.0
        vign = np.clip(1.0 - 0.35 * ((u - 0.5) ** 2 + (v - 0.45) ** 2) * 2.4, 0.55, 1.0)
        ceil_band = np.clip(1.0 - v * 1.4, 0.0, 1.0) * 0.35
        drape = ((u < 0.14) | (u > 0.86)).astype(np.float32) * 0.45
        em_col = hex_rgb("#FFB866")
        em = em_col[None, None, :] * np.clip(vign + ceil_band - drape * 0.55, 0.25, 1.0)[..., None] * 0.95
        rgh[:] = 0.16
        met[:] = 0.42

    elif name == "Arch_RoomLitSoft":
        # Day: recessed blue-slate reflective glazing (#344E63); Night emissive: soft ivory-gold (#FFE0A8)
        top = hex_rgb("#3E5D75")
        bot = hex_rgb("#2A4052")
        c = top[None, None, :] * (1.0 - v[..., None]) + bot[None, None, :] * v[..., None] + tileable_noise(rng, sz, 8)[..., None] * 3.0
        vign = np.clip(1.0 - 0.32 * ((u - 0.5) ** 2 + (v - 0.5) ** 2) * 2.2, 0.58, 1.0)
        blind = (np.sin(v * np.pi * 16.0) * 0.04 + 0.96)
        drape = ((u < 0.10) | (u > 0.90)).astype(np.float32) * 0.35
        em_col = hex_rgb("#FFE0A8")
        em = em_col[None, None, :] * np.clip(vign * blind - drape * 0.45, 0.25, 1.0)[..., None] * 0.88
        rgh[:] = 0.16
        met[:] = 0.40

    elif name == "Arch_Curtain":
        # Deep blue-slate reflective glass tint over subtle vertical drapery (#2E475C, r=0.18, m=0.40)
        base = hex_rgb("#2E475C")
        folds = np.sin(u * np.pi * 14.0) * 6.5 + np.sin(u * np.pi * 7.0 + 0.8) * 3.0
        sheen = (0.92 + 0.16 * (1.0 - v))
        c = base[None, None, :] * sheen[..., None] + folds[..., None]
        h = 0.5 + folds * 0.006
        rgh[:] = 0.18
        met[:] = 0.40

    elif name == "Arch_CrownLED":
        # Warm linear crown LED strip (#D8C8A0 albedo, #FFD080 emissive)
        base = hex_rgb("#D8C8A0")
        band = np.clip(1.0 - np.abs(v - 0.5) * 1.4, 0.35, 1.0)
        c = base[None, None, :] * (0.85 + 0.2 * band[..., None])
        em = hex_rgb("#FFD080")[None, None, :] * (0.65 + 0.35 * band[..., None])
        rgh[:] = 0.32
        met[:] = 0.10

    elif name == "Arch_RoofMembrane":
        # Weathered grey SBS waterproof roof membrane (#767A7E) with seam grid
        base = hex_rgb("#767A7E")
        n_big = tileable_noise(rng, sz, 6) * 12.0
        n_fine = rng.normal(0.0, 1.0, (sz, sz)).astype(np.float32) * 4.0
        seam = ((yy % (sz // 4)) < max(2, sz // 140)).astype(np.float32)
        c = base[None, None, :] + n_big[..., None] + n_fine[..., None] - seam[..., None] * 18.0
        h = 0.5 + n_big * 0.01 - seam * 0.18
        rgh = 0.86 + n_big * 0.005
        met[:] = 0.0

    elif name == "Arch_RoofEquip":
        # Brushed galvanized MEP equipment (#8E949A) with louver lines
        base = hex_rgb("#8E949A")
        brush = tileable_noise(rng, sz, 32) * 5.0
        louver = ((yy % (sz // 16)) < max(1, sz // 96)).astype(np.float32) * ((u > 0.18) & (u < 0.82) & (v > 0.2) & (v < 0.8)).astype(np.float32)
        panel = ((xx < 3) | (xx > sz - 4) | (yy < 3) | (yy > sz - 4)).astype(np.float32)
        c = base[None, None, :] + brush[..., None] - louver[..., None] * 28.0 - panel[..., None] * 20.0
        h = 0.5 - louver * 0.25 - panel * 0.15
        rgh = 0.42 + louver * 0.2
        met = 0.65 - louver * 0.15

    elif name == "Arch_RoofSolar":
        # Deep navy photovoltaic cell grid (#1F3452) with silver busbars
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
        # Charcoal anodized parapet coping (#4A4E54)
        base = hex_rgb("#4A4E54")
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


def main() -> None:
    TEX_DIR.mkdir(parents=True, exist_ok=True)
    c_atlas = np.full((CSZ * GRID, CSZ * GRID, 3), 180, dtype=np.uint8)
    n_atlas = np.full((NSZ * GRID, NSZ * GRID, 3), [128, 128, 255], dtype=np.uint8)
    mr_atlas = np.full((NSZ * GRID, NSZ * GRID, 3), [255, 200, 0], dtype=np.uint8)
    e_atlas = np.zeros((NSZ * GRID, NSZ * GRID, 3), dtype=np.uint8)

    for idx, (name, (col, row)) in enumerate(CELLS.items()):
        c_cell, _, _, _ = make_cell(name, CSZ, seed=3000 + idx * 17)
        _, n_cell, mr_cell, e_cell = make_cell(name, NSZ, seed=3000 + idx * 17)
        c_atlas[row * CSZ:(row + 1) * CSZ, col * CSZ:(col + 1) * CSZ] = c_cell
        n_atlas[row * NSZ:(row + 1) * NSZ, col * NSZ:(col + 1) * NSZ] = n_cell
        mr_atlas[row * NSZ:(row + 1) * NSZ, col * NSZ:(col + 1) * NSZ] = mr_cell
        e_atlas[row * NSZ:(row + 1) * NSZ, col * NSZ:(col + 1) * NSZ] = e_cell

    outputs = [
        (TEX_DIR / "v10_kit03_c.webp", c_atlas, 84),
        (TEX_DIR / "v10_kit03_n.webp", n_atlas, 82),
        (TEX_DIR / "v10_kit03_mr.webp", mr_atlas, 80),
        (TEX_DIR / "v10_kit03_e.webp", e_atlas, 82),
    ]
    total = 0
    for path, arr, q in outputs:
        Image.fromarray(arr, mode="RGB").save(path, format="WEBP", quality=q, method=6)
        sz = path.stat().st_size
        total += sz
        print(f"WROTE {path.name}: {arr.shape[1]}x{arr.shape[0]}  {sz / 1024:.1f} KB")
    print(f"TOTAL v10_kit03 textures: {total / 1024:.1f} KB")


if __name__ == "__main__":
    main()
