import os
import numpy as np
from PIL import Image

OUT_DIR = "/working_dir/c_3404746444e6f863/artifacts/file_generation/ttl=63d/intermediate/yanhu_pbr_2k"
os.makedirs(OUT_DIR, exist_ok=True)
S = 2048


def tileable_noise(size, freq, seed=0):
    rng = np.random.default_rng(seed)
    g = rng.random((freq, freq), dtype=np.float32)
    # Periodic bilinear upsample
    y = np.linspace(0, freq, size, endpoint=False, dtype=np.float32)
    x = np.linspace(0, freq, size, endpoint=False, dtype=np.float32)
    xi = np.floor(x).astype(np.int32)
    yi = np.floor(y).astype(np.int32)
    xf = x - xi
    yf = y - yi
    # Smoothstep
    xf = xf * xf * (3 - 2 * xf)
    yf = yf * yf * (3 - 2 * yf)
    x1 = (xi + 1) % freq
    y1 = (yi + 1) % freq
    v00 = g[np.ix_(yi, xi)]
    v10 = g[np.ix_(yi, x1)]
    v01 = g[np.ix_(y1, xi)]
    v11 = g[np.ix_(y1, x1)]
    top = v00 * (1 - xf[None, :]) + v10 * xf[None, :]
    bot = v01 * (1 - xf[None, :]) + v11 * xf[None, :]
    return top * (1 - yf[:, None]) + bot * yf[:, None]


def fbm(size, freqs, weights, seed=0):
    acc = np.zeros((size, size), dtype=np.float32)
    wsum = 0.0
    for i, (f, w) in enumerate(zip(freqs, weights)):
        acc += tileable_noise(size, f, seed + i * 31) * w
        wsum += w
    return acc / wsum


def height_to_normal(h, strength=2.2):
    dx = (np.roll(h, -1, axis=1) - np.roll(h, 1, axis=1)) * 0.5 * strength
    dy = (np.roll(h, -1, axis=0) - np.roll(h, 1, axis=0)) * 0.5 * strength
    nx = -dx
    ny = dy
    nz = np.ones_like(h)
    norm = np.sqrt(nx * nx + ny * ny + nz * nz) + 1e-6
    r = np.clip((nx / norm) * 0.5 + 0.5, 0, 1)
    g = np.clip((ny / norm) * 0.5 + 0.5, 0, 1)
    b = np.clip((nz / norm) * 0.5 + 0.5, 0, 1)
    return np.stack([r, g, b], axis=-1)


def save_pbr(prefix, col, h, rough, metal, ao, normal_strength=2.2):
    Image.fromarray((np.clip(col, 0, 1) * 255).astype(np.uint8), "RGB").save(
        os.path.join(OUT_DIR, f"{prefix}_color.png"), optimize=False
    )
    nrm = height_to_normal(h, strength=normal_strength)
    Image.fromarray((np.clip(nrm, 0, 1) * 255).astype(np.uint8), "RGB").save(
        os.path.join(OUT_DIR, f"{prefix}_normal.png"), optimize=False
    )
    orm = np.stack([np.clip(ao, 0, 1), np.clip(rough, 0, 1), np.clip(metal, 0, 1)], axis=-1)
    Image.fromarray((orm * 255).astype(np.uint8), "RGB").save(
        os.path.join(OUT_DIR, f"{prefix}_orm.png"), optimize=False
    )
    print(f"[Bake W2] Saved {prefix} (2048x2048 color/normal/orm)")


def bake_stonepaint():
    """Warm champagne/sandstone 真石漆 with fine granite speckles & 4x8 architectural division grooves."""
    n_macro = fbm(S, [4, 8, 16], [0.5, 0.35, 0.15], seed=101)
    n_grain = fbm(S, [64, 128, 256], [0.4, 0.35, 0.25], seed=102)
    rng = np.random.default_rng(103)
    fleck_dark = (rng.random((S, S), dtype=np.float32) > 0.92).astype(np.float32)
    fleck_light = (rng.random((S, S), dtype=np.float32) > 0.94).astype(np.float32)

    # Division grooves (分格缝): 4 horizontal bands, 2 vertical joints staggered
    yy = np.arange(S)[:, None]
    xx = np.arange(S)[None, :]
    row = yy // (S // 4)
    h_groove = ((yy % (S // 4)) < 10)
    v_shift = (row % 2) * (S // 4)
    v_groove = (((xx + v_shift) % (S // 2)) < 8)
    groove = (h_groove | v_groove).astype(np.float32)

    base = np.array([0.82, 0.77, 0.69], dtype=np.float32)[None, None, :]
    col = base * (0.94 + 0.10 * n_macro[:, :, None] + 0.05 * (n_grain[:, :, None] - 0.5))
    col -= fleck_dark[:, :, None] * np.array([0.14, 0.13, 0.12], dtype=np.float32)[None, None, :]
    col += fleck_light[:, :, None] * np.array([0.08, 0.08, 0.07], dtype=np.float32)[None, None, :]
    # Darken division grooves
    groove_col = np.array([0.38, 0.35, 0.31], dtype=np.float32)[None, None, :]
    col = col * (1 - groove[:, :, None]) + groove_col * groove[:, :, None]

    h = 0.72 + 0.18 * n_grain + 0.06 * n_macro - 0.45 * groove
    rough = 0.76 + 0.14 * n_grain + 0.08 * groove
    ao = 1.0 - 0.35 * groove - 0.06 * (1 - n_grain)
    metal = np.zeros((S, S), dtype=np.float32)
    save_pbr("yanhu_wall_stonepaint_2k", col, h, rough, metal, ao, normal_strength=2.6)


def bake_terracotta():
    """Classic Shanxi civic warm terracotta-ochre ceramic/stone-paint facade tiles."""
    n_macro = fbm(S, [4, 8, 16], [0.55, 0.30, 0.15], seed=201)
    n_micro = fbm(S, [32, 64, 128], [0.45, 0.35, 0.20], seed=202)

    rows, cols = 16, 8
    rh, cw = S // rows, S // cols
    yy = np.arange(S)[:, None]
    xx = np.arange(S)[None, :]
    r_idx = yy // rh
    c_idx = ((xx + (r_idx % 2) * (cw // 2)) % S) // cw

    # Per-tile subtle shade variation
    rng = np.random.default_rng(203)
    tile_var = rng.uniform(-0.045, 0.045, size=(rows, cols)).astype(np.float32)
    t_var = tile_var[r_idx % rows, c_idx % cols]

    ly = yy % rh
    lx = (xx + (r_idx % 2) * (cw // 2)) % cw
    mortar = ((ly < 6) | (lx < 6)).astype(np.float32)

    base = np.array([0.66, 0.34, 0.24], dtype=np.float32)[None, None, :]
    col = base * (0.92 + 0.12 * n_macro[:, :, None] + 0.06 * n_micro[:, :, None]) + t_var[:, :, None]
    m_col = np.array([0.46, 0.42, 0.38], dtype=np.float32)[None, None, :]
    col = col * (1 - mortar[:, :, None]) + m_col * mortar[:, :, None]

    h = 0.78 + 0.12 * n_micro - 0.48 * mortar
    rough = 0.58 + 0.16 * n_micro + 0.28 * mortar
    ao = 1.0 - 0.40 * mortar
    metal = np.zeros((S, S), dtype=np.float32)
    save_pbr("yanhu_wall_terracotta_2k", col, h, rough, metal, ao, normal_strength=2.8)


def bake_bluetile():
    """Glazed Yuncheng blue-slate cylindrical roof tiles for village eaves & cultural accents."""
    n_macro = fbm(S, [4, 8, 16], [0.5, 0.35, 0.15], seed=301)
    n_micro = fbm(S, [32, 64], [0.6, 0.4], seed=302)

    yy = np.arange(S)[:, None].astype(np.float32)
    xx = np.arange(S)[None, :].astype(np.float32)
    # 16 vertical flutes, 10 overlapping rows
    flute = 0.5 + 0.5 * np.sin((xx / S) * 16.0 * 2.0 * np.pi)
    row_phase = (yy / S) * 10.0
    row_frac = row_phase - np.floor(row_phase)
    lip = (row_frac < 0.09).astype(np.float32)

    base = np.array([0.14, 0.25, 0.40], dtype=np.float32)[None, None, :]
    col = base * (0.78 + 0.32 * flute[:, :, None] + 0.12 * n_macro[:, :, None])
    col *= (1.0 - 0.30 * lip[:, :, None])

    h = 0.30 + 0.48 * flute + 0.12 * row_frac - 0.25 * lip + 0.04 * n_micro
    rough = 0.26 + 0.14 * (1 - flute) + 0.10 * n_macro + 0.25 * lip
    ao = 0.72 + 0.28 * flute - 0.30 * lip
    metal = np.full((S, S), 0.05, dtype=np.float32)
    save_pbr("yanhu_roof_bluetile_2k", col, h, rough, metal, ao, normal_strength=3.4)


if __name__ == "__main__":
    bake_stonepaint()
    bake_terracotta()
    bake_bluetile()
