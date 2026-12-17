#!/usr/bin/env python3
"""Procedural 4x4 PBR atlas generator for Yuncheng S3 campus/estate/park kit.

100% self-authored NumPy + Pillow procedural textures (MIT license, zero AI / zero external photos).
Outputs glTF flipY=false 1024x1024 WebP maps into app/public/tex/:
  - campus_atlas_c.webp   (sRGB albedo)
  - campus_atlas_n.webp   (tangent-space normal from procedural heightfield)
  - campus_atlas_mr.webp  (R=255, G=Roughness, B=Metalness)
"""

from pathlib import Path
import numpy as np
from PIL import Image

REPO = Path(__file__).resolve().parents[2]
OUT_DIR = REPO / "app" / "public" / "tex"

SIZE = 1024
CELL = 256
MARGIN = 3


def fbm_noise(h: int, w: int, seed: int) -> np.ndarray:
    rng = np.random.default_rng(seed)
    acc = np.zeros((h, w), dtype=np.float32)
    amp = 1.0
    norm = 0.0
    for grid in (8, 16, 32, 64, 128):
        g = rng.random((grid, grid), dtype=np.float32)
        up = np.array(
            Image.fromarray((g * 255).astype(np.uint8)).resize((w, h), Image.Resampling.BILINEAR),
            dtype=np.float32,
        ) / 255.0
        acc += up * amp
        norm += amp
        amp *= 0.5
    fine = rng.random((h, w), dtype=np.float32)
    acc = (acc / norm) * 0.8 + fine * 0.2
    return np.clip(acc, 0.0, 1.0)


def clamp_pad_cell(arr: np.ndarray) -> np.ndarray:
    out = arr.copy()
    m = MARGIN
    out[:m, :] = out[m : m + 1, :]
    out[-m:, :] = out[-m - 1 : -m, :]
    out[:, :m] = out[:, m : m + 1]
    out[:, -m:] = out[:, -m - 1 : -m]
    return out


def make_brick_grid(
    n: np.ndarray,
    rows: int,
    cols: int,
    base_rgb: tuple[float, float, float],
    mortar_rgb: tuple[float, float, float],
    seed: int,
    rough_val: float,
    var_amp: float = 0.12,
    depth: float = 0.55,
):
    rng = np.random.default_rng(seed)
    yy, xx = np.mgrid[0:CELL, 0:CELL].astype(np.float32)
    row_h = CELL / rows
    col_w = CELL / cols
    r_idx = np.floor(yy / row_h).astype(np.int32)
    x_shift = (r_idx % 2) * (col_w * 0.5)
    c_idx = np.floor(((xx + x_shift) % CELL) / col_w).astype(np.int32)

    fy = (yy % row_h) / row_h
    fx = ((xx + x_shift) % col_w) / col_w
    mortar_y = (fy < 0.08) | (fy > 0.94)
    mortar_x = (fx < 0.045) | (fx > 0.965)
    mortar = mortar_y | mortar_x

    tile_rand = rng.uniform(-var_amp, var_amp, size=(rows + 1, cols + 1)).astype(np.float32)
    shade = tile_rand[r_idx % rows, c_idx % cols] + (n - 0.5) * 0.14

    c = np.zeros((CELL, CELL, 3), dtype=np.float32)
    for k in range(3):
        c[..., k] = base_rgb[k] * (1.0 + shade)
        c[..., k] = np.where(mortar, mortar_rgb[k] * (0.92 + 0.16 * n), c[..., k])

    h = 0.72 + (n - 0.5) * 0.16 + shade * 0.18
    h = np.where(mortar, 0.20 + 0.08 * n - (depth - 0.45) * 0.2, h)
    r = np.where(mortar, min(0.95, rough_val + 0.10), rough_val + (n - 0.5) * 0.08)
    m = np.zeros((CELL, CELL), dtype=np.float32)
    return c, h, r, m


def make_cell(u_col: int, v_row: int):
    seed = 121700 + v_row * 10 + u_col
    n = fbm_noise(CELL, CELL, seed)
    yy, xx = np.mgrid[0:CELL, 0:CELL].astype(np.float32)
    u = xx / CELL
    v = yy / CELL
    c = np.zeros((CELL, CELL, 3), dtype=np.float32)
    h = np.full((CELL, CELL), 0.5, dtype=np.float32)
    r = np.full((CELL, CELL), 0.8, dtype=np.float32)
    m = np.zeros((CELL, CELL), dtype=np.float32)

    if (u_col, v_row) == (0, 0):
        # 暖米灰干挂石材砌块
        c, h, r, m = make_brick_grid(n, 4, 2, (226, 214, 194), (174, 164, 149), seed, 0.72, 0.07, 0.55)
    elif (u_col, v_row) == (1, 0):
        # 浅米黄水刷石/真石漆抹灰墙面 + 微弱踢脚过渡
        grad = 1.0 - 0.09 * np.clip((v - 0.65) / 0.35, 0.0, 1.0)
        speck = (n - 0.5) * 26.0
        c[..., 0] = 232 * grad + speck
        c[..., 1] = 221 * grad + speck
        c[..., 2] = 198 * grad + speck * 0.9
        h = 0.5 + (n - 0.5) * 0.24
        r = 0.85 + (n - 0.5) * 0.08
    elif (u_col, v_row) == (2, 0):
        # 运城红褐窑烧砖墙
        c, h, r, m = make_brick_grid(n, 8, 4, (172, 86, 62), (194, 188, 178), seed, 0.86, 0.14, 0.65)
    elif (u_col, v_row) == (3, 0):
        # 青灰毛石/青砖端柱
        c, h, r, m = make_brick_grid(n, 6, 3, (148, 154, 160), (190, 190, 184), seed, 0.84, 0.13, 0.70)
    elif (u_col, v_row) == (0, 1):
        # 中式深灰筒瓦屋面
        wave_x = np.sin(u * 2.0 * np.pi * 8.0)
        drip_y = ((v * 6.0) % 1.0)
        tile_seam = drip_y > 0.88
        val = 104 + wave_x * 16.0 + (n - 0.5) * 14.0 - drip_y * 12.0
        val = np.where(tile_seam, val * 0.72, val)
        c[..., 0] = val * 0.96
        c[..., 1] = val * 0.99
        c[..., 2] = val * 1.05
        h = 0.55 + wave_x * 0.28 + (0.25 - drip_y * 0.25) - np.where(tile_seam, 0.18, 0.0)
        r = 0.70 + (n - 0.5) * 0.10
    elif (u_col, v_row) == (1, 1):
        # 中式朱红漆木柱与栏杆
        grain = fbm_noise(CELL, 32, seed + 5)
        grain = np.array(Image.fromarray((grain * 255).astype(np.uint8)).resize((CELL, CELL), Image.Resampling.BILINEAR), dtype=np.float32) / 255.0
        c[..., 0] = 186 + (grain - 0.5) * 28.0 + (n - 0.5) * 8.0
        c[..., 1] = 58 + (grain - 0.5) * 16.0
        c[..., 2] = 46 + (grain - 0.5) * 12.0
        h = 0.55 + (grain - 0.5) * 0.14
        r = 0.45 + (grain - 0.5) * 0.10
    elif (u_col, v_row) == (2, 1):
        # 门卫室铝合金玻璃窗
        fx = (u * 2.0) % 1.0
        fy = (v * 2.0) % 1.0
        frame = (fx < 0.09) | (fx > 0.91) | (fy < 0.09) | (fy > 0.91) | (np.abs(u - 0.5) < 0.03)
        refl = np.clip(0.5 + 0.35 * np.sin((u + v) * 3.14), 0.15, 0.95)
        c[..., 0] = np.where(frame, 188 + (n - 0.5) * 16, 62 + refl * 52)
        c[..., 1] = np.where(frame, 192 + (n - 0.5) * 16, 94 + refl * 56)
        c[..., 2] = np.where(frame, 198 + (n - 0.5) * 16, 124 + refl * 64)
        h = np.where(frame, 0.80, 0.35)
        r = np.where(frame, 0.34, 0.18)
        m = np.where(frame, 0.72, 0.15)
    elif (u_col, v_row) == (3, 1):
        # 单元门/雨棚深灰钢化玻璃与铝框
        frame = (u < 0.07) | (u > 0.93) | (v < 0.07) | (v > 0.93) | (np.abs(u - 0.5) < 0.025) | (np.abs(v - 0.5) < 0.025)
        diag = np.exp(-((u - v + 0.15) ** 2) * 18.0) * 42.0
        c[..., 0] = np.where(frame, 112 + (n - 0.5) * 14, 52 + diag * 0.8)
        c[..., 1] = np.where(frame, 118 + (n - 0.5) * 14, 78 + diag * 0.95)
        c[..., 2] = np.where(frame, 126 + (n - 0.5) * 14, 102 + diag * 1.1)
        h = np.where(frame, 0.75, 0.38)
        r = np.where(frame, 0.38, 0.16)
        m = np.where(frame, 0.78, 0.20)
    elif (u_col, v_row) == (0, 2):
        # 浅灰混凝土台基与拉毛地坪
        seam = (np.abs(u - 0.5) < 0.014) | (np.abs(v - 0.5) < 0.014)
        val = 192 + (n - 0.5) * 26.0
        val = np.where(seam, 146 + (n - 0.5) * 14.0, val)
        c[..., 0] = val * 1.01
        c[..., 1] = val * 1.00
        c[..., 2] = val * 0.97
        h = 0.52 + (n - 0.5) * 0.22 - np.where(seam, 0.22, 0.0)
        r = 0.88 + (n - 0.5) * 0.06
    elif (u_col, v_row) == (1, 2):
        # 哑光深炭黑烤漆锻铁/钢构
        val = 82 + (n - 0.5) * 18.0
        c[..., 0] = val * 0.96
        c[..., 1] = val * 0.99
        c[..., 2] = val * 1.06
        h = 0.50 + (n - 0.5) * 0.10
        r = 0.42 + (n - 0.5) * 0.08
        m = np.full((CELL, CELL), 0.75, dtype=np.float32)
    elif (u_col, v_row) == (2, 2):
        # 拉丝不锈钢/镀锌金属
        streak = fbm_noise(32, CELL, seed + 9)
        streak = np.array(Image.fromarray((streak * 255).astype(np.uint8)).resize((CELL, CELL), Image.Resampling.BILINEAR), dtype=np.float32) / 255.0
        val = 204 + (streak - 0.5) * 32.0 + (n - 0.5) * 10.0
        c[..., 0] = val * 0.98
        c[..., 1] = val * 1.00
        c[..., 2] = val * 1.03
        h = 0.55 + (streak - 0.5) * 0.10
        r = 0.28 + (streak - 0.5) * 0.08
        m = np.full((CELL, CELL), 0.88, dtype=np.float32)
    elif (u_col, v_row) == (3, 2):
        # 蓝青色半透光阳光板雨棚（充电棚弧顶）
        rib = np.abs(np.sin(u * np.pi * 16.0))
        seam = (u < 0.03) | (u > 0.97) | (np.abs(u - 0.5) < 0.015)
        c[..., 0] = np.where(seam, 72, 62 + rib * 34 + (n - 0.5) * 12)
        c[..., 1] = np.where(seam, 134, 168 + rib * 38 + (n - 0.5) * 12)
        c[..., 2] = np.where(seam, 168, 214 + rib * 30 + (n - 0.5) * 10)
        h = 0.5 + rib * 0.18 - np.where(seam, 0.2, 0.0)
        r = 0.26 + (1.0 - rib) * 0.08
        m = np.full((CELL, CELL), 0.05, dtype=np.float32)
    elif (u_col, v_row) == (0, 3):
        # 暖雪松原木条（长椅/凉亭木座）
        plank_seam = ((v * 6.0) % 1.0) > 0.90
        plank_id = np.floor(v * 6.0)
        grain = fbm_noise(32, CELL, seed + 13)
        grain = np.array(Image.fromarray((grain * 255).astype(np.uint8)).resize((CELL, CELL), Image.Resampling.BILINEAR), dtype=np.float32) / 255.0
        tone = ((plank_id * 37) % 13) / 13.0 - 0.5
        c[..., 0] = np.where(plank_seam, 84, 184 + tone * 24 + (grain - 0.5) * 28)
        c[..., 1] = np.where(plank_seam, 54, 126 + tone * 18 + (grain - 0.5) * 22)
        c[..., 2] = np.where(plank_seam, 34, 78 + tone * 12 + (grain - 0.5) * 14)
        h = np.where(plank_seam, 0.18, 0.60 + (grain - 0.5) * 0.16)
        r = np.where(plank_seam, 0.85, 0.68 + (grain - 0.5) * 0.10)
    elif (u_col, v_row) == (1, 3):
        # 安全金黄/暖琥珀点缀漆（灯笼/宝顶/健身架/电箱）
        c[..., 0] = 228 + (n - 0.5) * 18
        c[..., 1] = 176 + (n - 0.5) * 16
        c[..., 2] = 68 + (n - 0.5) * 14
        h = 0.55 + (n - 0.5) * 0.08
        r = 0.36 + (n - 0.5) * 0.06
        m = np.full((CELL, CELL), 0.25, dtype=np.float32)
    elif (u_col, v_row) == (2, 3):
        # 警示红白斜条/陶红点缀（道闸红白杠/红旗/篮筐）
        stripe = ((u * 4.0 + v * 2.0) % 1.0) > 0.5
        c[..., 0] = np.where(stripe, 206 + (n - 0.5) * 14, 238 + (n - 0.5) * 10)
        c[..., 1] = np.where(stripe, 52 + (n - 0.5) * 10, 234 + (n - 0.5) * 10)
        c[..., 2] = np.where(stripe, 46 + (n - 0.5) * 10, 228 + (n - 0.5) * 10)
        h = 0.52 + (n - 0.5) * 0.08
        r = 0.48 + (n - 0.5) * 0.06
        m = np.full((CELL, CELL), 0.10, dtype=np.float32)
    elif (u_col, v_row) == (3, 3):
        # 丙烯酸陶红球场地坪 + 场线点缀
        line = (np.abs(v - 0.12) < 0.022) | (np.abs(u - 0.12) < 0.022)
        c[..., 0] = np.where(line, 240, 166 + (n - 0.5) * 20)
        c[..., 1] = np.where(line, 240, 74 + (n - 0.5) * 14)
        c[..., 2] = np.where(line, 236, 58 + (n - 0.5) * 12)
        h = 0.50 + (n - 0.5) * 0.18
        r = np.where(line, 0.65, 0.78 + (n - 0.5) * 0.06)

    c = np.clip(c, 0.0, 255.0).astype(np.uint8)
    h = np.clip(h, 0.0, 1.0)
    r = np.clip(r, 0.05, 1.0)
    m = np.clip(m, 0.0, 1.0)
    return clamp_pad_cell(c), clamp_pad_cell(h), clamp_pad_cell(r), clamp_pad_cell(m)


def height_to_normal(height: np.ndarray, strength: float = 2.6) -> np.ndarray:
    h = height.astype(np.float32)
    hp = np.pad(h, 1, mode="edge")
    dx = (hp[1:-1, 2:] - hp[1:-1, :-2]) * strength
    dy = (hp[2:, 1:-1] - hp[:-2, 1:-1]) * strength
    nx = -dx
    ny = -dy
    nz = np.ones_like(h)
    ln = np.sqrt(nx * nx + ny * ny + nz * nz) + 1e-8
    out = np.zeros((h.shape[0], h.shape[1], 3), dtype=np.uint8)
    out[..., 0] = np.clip((nx / ln * 0.5 + 0.5) * 255.0, 0, 255).astype(np.uint8)
    out[..., 1] = np.clip((ny / ln * 0.5 + 0.5) * 255.0, 0, 255).astype(np.uint8)
    out[..., 2] = np.clip((nz / ln * 0.5 + 0.5) * 255.0, 0, 255).astype(np.uint8)
    return out


def main():
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    albedo = np.zeros((SIZE, SIZE, 3), dtype=np.uint8)
    height = np.zeros((SIZE, SIZE), dtype=np.float32)
    rough = np.zeros((SIZE, SIZE), dtype=np.float32)
    metal = np.zeros((SIZE, SIZE), dtype=np.float32)

    for v_row in range(4):
        for u_col in range(4):
            c, h, r, m = make_cell(u_col, v_row)
            x0, x1 = u_col * CELL, (u_col + 1) * CELL
            y0, y1 = v_row * CELL, (v_row + 1) * CELL
            albedo[y0:y1, x0:x1] = c
            height[y0:y1, x0:x1] = h
            rough[y0:y1, x0:x1] = r
            metal[y0:y1, x0:x1] = m

    normal = height_to_normal(height, strength=2.6)
    mr = np.zeros((SIZE, SIZE, 3), dtype=np.uint8)
    mr[..., 0] = 255
    mr[..., 1] = np.clip(rough * 255.0, 0, 255).astype(np.uint8)
    mr[..., 2] = np.clip(metal * 255.0, 0, 255).astype(np.uint8)

    p_c = OUT_DIR / "campus_atlas_c.webp"
    p_n = OUT_DIR / "campus_atlas_n.webp"
    p_mr = OUT_DIR / "campus_atlas_mr.webp"

    Image.fromarray(albedo, mode="RGB").save(p_c, format="WEBP", quality=88, method=6)
    Image.fromarray(normal, mode="RGB").save(p_n, format="WEBP", quality=86, method=6)
    Image.fromarray(mr, mode="RGB").save(p_mr, format="WEBP", quality=88, method=6)

    tot = p_c.stat().st_size + p_n.stat().st_size + p_mr.stat().st_size
    print(f"Generated campus_atlas WebPs ({tot / 1024:.1f} KB total):")
    for p in (p_c, p_n, p_mr):
        print(f"  {p.relative_to(REPO)} : {p.stat().st_size / 1024:.1f} KB")


if __name__ == "__main__":
    main()
