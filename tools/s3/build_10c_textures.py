#!/usr/bin/env python3
"""Procedural 4x4 PBR atlas generator for Yuncheng S3 10C street micro-props.

100% self-authored NumPy + Pillow procedural textures (MIT license, zero AI / zero external photos).
Outputs glTF flipY=false 1024x1024 WebP maps into app/public/tex/:
  - s3_microprops_c.webp   (sRGB albedo)
  - s3_microprops_n.webp   (tangent-space normal map from heightfield)
  - s3_microprops_mr.webp  (R=255, G=Roughness, B=Metalness)
"""

from pathlib import Path
import numpy as np
from PIL import Image

REPO = Path(__file__).resolve().parents[2]
OUT_DIR = REPO / "app" / "public" / "tex"

SIZE = 1024
CELL = 256
MARGIN = 4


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


def pad_cell(arr: np.ndarray) -> np.ndarray:
    out = arr.copy()
    m = MARGIN
    out[:m, :] = out[m : m + 1, :]
    out[-m:, :] = out[-m - 1 : -m, :]
    out[:, :m] = out[:, m : m + 1]
    out[:, -m:] = out[:, -m - 1 : -m]
    return out


def make_cell(u_col: int, v_row: int):
    idx = v_row * 4 + u_col
    n = fbm_noise(CELL, CELL, 3100 + idx * 71)
    yy, xx = np.mgrid[0:CELL, 0:CELL].astype(np.float32)
    u = xx / CELL
    v = yy / CELL

    c = np.zeros((CELL, CELL, 3), dtype=np.float32)
    h = np.full((CELL, CELL), 0.5, dtype=np.float32)
    r = np.full((CELL, CELL), 0.55, dtype=np.float32)
    m = np.zeros((CELL, CELL), dtype=np.float32)

    key = (u_col, v_row)
    if key == (0, 0):
        # 共享电驴蓝白烤漆栏杆
        band = ((v > 0.25) & (v < 0.75))
        c[..., 0] = np.where(band, 44, 232) + (n - 0.5) * 10
        c[..., 1] = np.where(band, 128, 238) + (n - 0.5) * 10
        c[..., 2] = np.where(band, 214, 244) + (n - 0.5) * 10
        h = 0.55 + (n - 0.5) * 0.05
        r = 0.34 + (n - 0.5) * 0.06
        m[:] = 0.45
    elif key == (1, 0):
        # 黄黑反光标桩警示条纹
        stripe = ((v * 5.0) % 1.0) > 0.45
        c[..., 0] = np.where(stripe, 234, 34) + (n - 0.5) * 10
        c[..., 1] = np.where(stripe, 184, 36) + (n - 0.5) * 10
        c[..., 2] = np.where(stripe, 38, 42) + (n - 0.5) * 8
        h = 0.52 + np.where(stripe, 0.04, 0.0) + (n - 0.5) * 0.05
        r = np.where(stripe, 0.28, 0.48)
        m[:] = 0.15
    elif key == (2, 0):
        # 社区快递柜多格金属箱门
        gx = (u * 4.0) % 1.0
        gy = (v * 6.0) % 1.0
        seam = (gx < 0.05) | (gx > 0.95) | (gy < 0.07) | (gy > 0.93)
        handle = (gx > 0.76) & (gx < 0.86) & (gy > 0.38) & (gy < 0.62)
        c[..., 0] = np.where(seam, 148, np.where(handle, 85, 224)) + (n - 0.5) * 8
        c[..., 1] = np.where(seam, 154, np.where(handle, 95, 228)) + (n - 0.5) * 8
        c[..., 2] = np.where(seam, 162, np.where(handle, 105, 232)) + (n - 0.5) * 8
        h = np.where(seam, 0.25, np.where(handle, 0.68, 0.56)) + (n - 0.5) * 0.04
        r = np.where(seam, 0.55, 0.38)
        m[:] = 0.48
    elif key == (3, 0):
        # 深灰雨檐 + 蓝色快递柜中控触屏
        scr = (u > 0.20) & (u < 0.80) & (v > 0.22) & (v < 0.72)
        c[..., 0] = np.where(scr, 48, 56) + (n - 0.5) * 8
        c[..., 1] = np.where(scr, 148, 66) + (n - 0.5) * 8
        c[..., 2] = np.where(scr, 228, 78) + (n - 0.5) * 8
        h = np.where(scr, 0.46, 0.54) + (n - 0.5) * 0.05
        r = np.where(scr, 0.16, 0.42)
        m = np.where(scr, 0.1, 0.65)
    elif key == (0, 1):
        # 深蓝灰结构钢立柱 / 框体烤漆
        c[..., 0] = 48 + (n - 0.5) * 10
        c[..., 1] = 60 + (n - 0.5) * 10
        c[..., 2] = 74 + (n - 0.5) * 12
        h = 0.52 + (n - 0.5) * 0.06
        r = 0.40 + (n - 0.5) * 0.06
        m[:] = 0.58
    elif key == (1, 1):
        # 便民宣传栏橱窗（红头栏 + 浅米公告纸张块）
        hdr = v < 0.20
        box1 = (u > 0.12) & (u < 0.46) & (v > 0.28) & (v < 0.86)
        box2 = (u > 0.54) & (u < 0.88) & (v > 0.28) & (v < 0.86)
        paper = box1 | box2
        c[..., 0] = np.where(hdr, 178, np.where(paper, 240, 208)) + (n - 0.5) * 8
        c[..., 1] = np.where(hdr, 44, np.where(paper, 236, 202)) + (n - 0.5) * 8
        c[..., 2] = np.where(hdr, 38, np.where(paper, 224, 188)) + (n - 0.5) * 8
        h = np.where(paper, 0.56, 0.50) + (n - 0.5) * 0.04
        r = 0.28 + (n - 0.5) * 0.05
        m[:] = 0.08
    elif key == (2, 1):
        # 市政地上消防栓大红铸铁烤漆
        rib = ((u * 8.0) % 1.0) < 0.08
        c[..., 0] = 196 + np.where(rib, -14, 0) + (n - 0.5) * 14
        c[..., 1] = 32 + (n - 0.5) * 8
        c[..., 2] = 28 + (n - 0.5) * 8
        h = 0.55 + np.where(rib, 0.06, 0.0) + (n - 0.5) * 0.12
        r = 0.36 + (n - 0.5) * 0.08
        m[:] = 0.32
    elif key == (3, 1):
        # 市政浅灰现浇混凝土基座
        c[..., 0] = 154 + (n - 0.5) * 26
        c[..., 1] = 154 + (n - 0.5) * 26
        c[..., 2] = 150 + (n - 0.5) * 24
        h = 0.52 + (n - 0.5) * 0.26
        r = 0.86 + (n - 0.5) * 0.06
        m[:] = 0.0
    elif key == (0, 2):
        # 箱式变电站灰绿箱体 + 散热百叶格栅
        louver = (u > 0.18) & (u < 0.82) & (v > 0.30) & (v < 0.78)
        slat = ((v * 28.0) % 1.0) < 0.45
        vent = louver & slat
        c[..., 0] = np.where(vent, 82, 128) + (n - 0.5) * 12
        c[..., 1] = np.where(vent, 94, 142) + (n - 0.5) * 12
        c[..., 2] = np.where(vent, 86, 130) + (n - 0.5) * 12
        h = np.where(vent, 0.28, 0.58) + (n - 0.5) * 0.06
        r = 0.48 + (n - 0.5) * 0.08
        m[:] = 0.42
    elif key == (1, 2):
        # 高压警示黄牌黑框
        border = (u < 0.10) | (u > 0.90) | (v < 0.10) | (v > 0.90)
        tri = (v > 0.25) & (v < 0.78) & (np.abs(u - 0.5) < (v - 0.25) * 0.65)
        c[..., 0] = np.where(border, 28, np.where(tri, 240, 232))
        c[..., 1] = np.where(border, 28, np.where(tri, 194, 184))
        c[..., 2] = np.where(border, 28, 28)
        h = np.where(border, 0.58, 0.52) + (n - 0.5) * 0.04
        r[:] = 0.42
        m[:] = 0.20
    elif key == (2, 2):
        # 公园芝麻灰花岗岩石材
        speck = fbm_noise(CELL, CELL, 8821)
        grain = np.where(speck > 0.68, -26, np.where(speck < 0.30, 18, 0))
        c[..., 0] = 176 + grain + (n - 0.5) * 16
        c[..., 1] = 175 + grain + (n - 0.5) * 16
        c[..., 2] = 170 + grain + (n - 0.5) * 16
        h = 0.55 + (speck - 0.5) * 0.22
        r = 0.68 + (n - 0.5) * 0.10
        m[:] = 0.0
    elif key == (3, 2):
        # 户外摊车暖杉木板拼接
        plank = np.floor(v * 6.0)
        seam = ((v * 6.0) % 1.0) < 0.07
        grain = np.sin(u * 38.0 + plank * 2.1 + n * 4.0) * 8.0
        c[..., 0] = np.where(seam, 92, 168 + grain) + (n - 0.5) * 12
        c[..., 1] = np.where(seam, 64, 118 + grain * 0.7) + (n - 0.5) * 10
        c[..., 2] = np.where(seam, 42, 74 + grain * 0.5) + (n - 0.5) * 8
        h = np.where(seam, 0.25, 0.55 + grain * 0.01) + (n - 0.5) * 0.08
        r = 0.68 + (n - 0.5) * 0.08
        m[:] = 0.0
    elif key == (0, 3):
        # 盬街遮阳伞蓝白/暖米条纹帆布
        alt = ((u * 8.0) % 2.0) < 1.0
        c[..., 0] = np.where(alt, 42, 238) + (n - 0.5) * 12
        c[..., 1] = np.where(alt, 108, 232) + (n - 0.5) * 12
        c[..., 2] = np.where(alt, 174, 214) + (n - 0.5) * 10
        weave = np.sin(u * 120.0) * np.sin(v * 120.0) * 0.03
        h = 0.52 + weave + (n - 0.5) * 0.05
        r = 0.78 + (n - 0.5) * 0.06
        m[:] = 0.0
    elif key == (1, 3):
        # 城市公交电子站牌竖屏界面
        bezel = (u < 0.10) | (u > 0.90) | (v < 0.08) | (v > 0.92)
        hdr = v < 0.24
        row = ((v * 12.0) % 1.0) > 0.62
        c[..., 0] = np.where(bezel, 38, np.where(hdr, 24, np.where(row, 218, 28)))
        c[..., 1] = np.where(bezel, 48, np.where(hdr, 98, np.where(row, 232, 46)))
        c[..., 2] = np.where(bezel, 62, np.where(hdr, 172, np.where(row, 244, 72)))
        h = np.where(bezel, 0.58, 0.48) + (n - 0.5) * 0.03
        r = np.where(bezel, 0.35, 0.18)
        m = np.where(bezel, 0.55, 0.05)
    elif key == (2, 3):
        # 公厕微亭拉丝浅灰白铝塑外墙板
        joint = (np.abs(u - 0.5) < 0.018) | (np.abs(v - 0.5) < 0.018)
        c[..., 0] = np.where(joint, 152, 218) + (n - 0.5) * 8
        c[..., 1] = np.where(joint, 156, 222) + (n - 0.5) * 8
        c[..., 2] = np.where(joint, 162, 226) + (n - 0.5) * 8
        h = np.where(joint, 0.30, 0.55) + (n - 0.5) * 0.04
        r = 0.42 + (n - 0.5) * 0.06
        m[:] = 0.35
    elif key == (3, 3):
        # 磨砂窗与拉丝不锈钢五金
        c[..., 0] = 178 + (n - 0.5) * 14
        c[..., 1] = 194 + (n - 0.5) * 14
        c[..., 2] = 206 + (n - 0.5) * 14
        h = 0.50 + (n - 0.5) * 0.05
        r = 0.24 + (n - 0.5) * 0.06
        m[:] = 0.72

    c = np.clip(c, 0.0, 255.0).astype(np.uint8)
    h = np.clip(h, 0.0, 1.0)
    r = np.clip(r, 0.08, 0.96)
    m = np.clip(m, 0.0, 1.0)
    return pad_cell(c), pad_cell(h), pad_cell(r), pad_cell(m)


def height_to_normal(height: np.ndarray, strength: float = 2.4) -> np.ndarray:
    hp = np.pad(height.astype(np.float32), 1, mode="edge")
    dx = (hp[1:-1, 2:] - hp[1:-1, :-2]) * strength
    dy = (hp[2:, 1:-1] - hp[:-2, 1:-1]) * strength
    nx, ny, nz = -dx, -dy, np.ones_like(height)
    ln = np.sqrt(nx * nx + ny * ny + nz * nz) + 1e-8
    out = np.zeros((height.shape[0], height.shape[1], 3), dtype=np.uint8)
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

    normal = height_to_normal(height, strength=2.4)
    mr = np.zeros((SIZE, SIZE, 3), dtype=np.uint8)
    mr[..., 0] = 255
    mr[..., 1] = np.clip(rough * 255.0, 0, 255).astype(np.uint8)
    mr[..., 2] = np.clip(metal * 255.0, 0, 255).astype(np.uint8)

    p_c = OUT_DIR / "s3_microprops_c.webp"
    p_n = OUT_DIR / "s3_microprops_n.webp"
    p_mr = OUT_DIR / "s3_microprops_mr.webp"

    Image.fromarray(albedo, mode="RGB").save(p_c, format="WEBP", quality=86, method=6)
    Image.fromarray(normal, mode="RGB").save(p_n, format="WEBP", quality=84, method=6)
    Image.fromarray(mr, mode="RGB").save(p_mr, format="WEBP", quality=86, method=6)

    tot = p_c.stat().st_size + p_n.stat().st_size + p_mr.stat().st_size
    print(f"Generated s3_microprops WebPs ({tot / 1024:.1f} KB total):")
    for p in (p_c, p_n, p_mr):
        print(f"  {p.relative_to(REPO)} : {p.stat().st_size / 1024:.1f} KB")


if __name__ == "__main__":
    main()
