#!/usr/bin/env python3
"""Generate pure procedural 2048x2048 4x4 PBR + night emissive atlas for S4 12-district high-rises.

AAA trim/atlas standards (Matrix Awakens / City Sample, Spider-Man, GTA V / Watch Dogs):
  - 2048x2048 (512x512 per cell, 10 px clamped edge padding against mip bleed)
  - 100% pure procedural NumPy + Pillow (zero photos, zero AI, MIT clean provenance)
  - Depth-layered interior window hints (ceilings, blinds/curtains, varied room temperatures)

Outputs 4 WebP maps to app/public/tex/:
  s4_highrise_c.webp   (sRGB albedo)
  s4_highrise_n.webp   (OpenGL +Y tangent-space normal)
  s4_highrise_mr.webp  (G=roughness, B=metalness)
  s4_highrise_e.webp   (sRGB night emissive interior rooms; pure black on opaque cells)

4x4 cell layout (col, row; Blender row 0 = top of image -> glTF flipY=False):
  Row 0 (Glass Curtain & Metals):
    (0,0) Low-E blue-grey curtain glass bays + ceiling/blind depth (emissive: 45% office mix)
    (1,0) Brushed dark aluminum-composite cladding panels + beveled panel joints
    (2,0) Double-height commercial podium glazing + warm backlit lobby (emissive: 80%)
    (3,0) Galvanized HVAC louver screen / mechanical refuge-floor grille
  Row 1 (2010s Stone-Paint Residential):
    (0,1) Warm Yuncheng sandstone/beige real-stone paint + aggregate grain & chamfered joints
    (1,1) Residential low-E window glass + curtains/rooms & bronze sash (emissive: 40% warm amber)
    (2,1) Recessed AC condenser louver bay with dark fan silhouette behind slats
    (3,1) Dry-hung dark-grey flamed granite 2F podium stone courses
  Row 2 (2000s Ceramic-Tile Slab & Roof):
    (0,2) 2000s warm off-white vertical ceramic mosaic tiles + grout & subtle jitter
    (1,2) Enclosed silver-aluminum sun-balcony windows + lived-in curtain depth (emissive: 35%)
    (2,2) Deep terracotta/burgundy architectural trim & roof tile courses
    (3,2) Weathered dark concrete/SBS waterproof roof membrane + tar seams & gravel
  Row 3 (Jinnan Civic Red-Brick & MEP):
    (0,3) Authentic Jinnan terracotta-red stretcher-bond brick + recessed lime mortar
    (1,3) Classical double-hung civic office window panes + mullions (emissive: 35%)
    (2,3) Light-grey bush-hammered granite civic plinth & cornice stone
    (3,3) Brushed galvanized steel MEP / elevator penthouse door + chiller grille
"""
from pathlib import Path
import numpy as np
from PIL import Image

REPO = Path(__file__).resolve().parents[2]
OUT_DIR = REPO / "app" / "public" / "tex"
OUT_DIR.mkdir(parents=True, exist_ok=True)

SIZE = 2048
GRID = 4
CELL = SIZE // GRID  # 512
PAD = 10

RNG = np.random.default_rng(20261219)

albedo = np.zeros((SIZE, SIZE, 3), dtype=np.float32)
height = np.full((SIZE, SIZE), 0.5, dtype=np.float32)
rough = np.full((SIZE, SIZE), 0.80, dtype=np.float32)
metal = np.zeros((SIZE, SIZE), dtype=np.float32)
emissive = np.zeros((SIZE, SIZE, 3), dtype=np.float32)


def smooth_noise(h: int, w: int, scale: int) -> np.ndarray:
    sh = max(2, h // scale)
    sw = max(2, w // scale)
    base = RNG.random((sh, sw), dtype=np.float32)
    img = Image.fromarray((base * 255).astype(np.uint8)).resize((w, h), Image.Resampling.BICUBIC)
    return np.asarray(img, dtype=np.float32) / 255.0


def fbm(h: int, w: int, scales=(64, 32, 16, 8), weights=(0.45, 0.28, 0.17, 0.10)) -> np.ndarray:
    acc = np.zeros((h, w), dtype=np.float32)
    for s, wt in zip(scales, weights):
        acc += smooth_noise(h, w, s) * wt
    return acc


def set_cell(cx: int, cy: int, col: np.ndarray, hgt: np.ndarray, rgh: np.ndarray, met: np.ndarray, em: np.ndarray | None = None):
    x0, y0 = cx * CELL, cy * CELL
    inner = CELL - 2 * PAD

    def pad_arr(a: np.ndarray) -> np.ndarray:
        arr = (np.clip(a, 0.0, 1.0) * 255.0).astype(np.uint8)
        s = np.asarray(Image.fromarray(arr).resize((inner, inner), Image.Resampling.BILINEAR), dtype=np.float32) / 255.0
        if a.ndim == 2:
            return np.pad(s, ((PAD, PAD), (PAD, PAD)), mode="edge")
        return np.pad(s, ((PAD, PAD), (PAD, PAD), (0, 0)), mode="edge")

    albedo[y0:y0 + CELL, x0:x0 + CELL] = pad_arr(col)
    height[y0:y0 + CELL, x0:x0 + CELL] = pad_arr(hgt)
    rough[y0:y0 + CELL, x0:x0 + CELL] = pad_arr(rgh)
    metal[y0:y0 + CELL, x0:x0 + CELL] = pad_arr(met)
    if em is not None:
        emissive[y0:y0 + CELL, x0:x0 + CELL] = pad_arr(em)


def fill(val: float, shape=(CELL, CELL)) -> np.ndarray:
    return np.full(shape, val, dtype=np.float32)


def rgb_img(r: float, g: float, b: float) -> np.ndarray:
    return np.stack([fill(r), fill(g), fill(b)], axis=-1)


def draw_curtain_drapes(em_patch: np.ndarray, col_patch: np.ndarray, h: int, w: int, is_lit: bool, warm_color: np.ndarray):
    """Add subtle interior depth (ceiling strip, vertical blinds/curtains, lower desk/furniture shadow)."""
    yy = np.linspace(0.0, 1.0, h, dtype=np.float32)[:, None]
    xx = np.linspace(0.0, 1.0, w, dtype=np.float32)[None, :]
    # Subtle exterior sky reflection gradient on glass
    sky_grad = 0.85 + 0.30 * (1.0 - yy)
    col_patch *= sky_grad[..., None]
    # Interior ceiling soffit shadow + floor furniture block
    depth_mask = np.clip(1.0 - 0.38 * (1.0 - np.clip(yy / 0.22, 0.0, 1.0)), 0.45, 1.0)
    furn_mask = np.where(yy > 0.72, 0.58 + 0.14 * np.sin(xx * 18.0 + RNG.uniform(0, 6.28)), 1.0).astype(np.float32)
    if RNG.random() < 0.65:
        # Left/right fabric curtain silhouettes
        c_w = RNG.uniform(0.14, 0.28)
        curtain = np.where((xx < c_w) | (xx > 1.0 - c_w), 0.35 + 0.10 * np.sin(xx * 65.0), 1.0).astype(np.float32)
    else:
        # Horizontal Venetian blind slats in upper third
        blind_h = RNG.uniform(0.20, 0.45)
        slats = (0.42 + 0.35 * (np.sin(yy * 130.0) > 0).astype(np.float32))
        curtain = np.where(yy < blind_h, slats, 1.0).astype(np.float32)
    occ = depth_mask * furn_mask * curtain
    col_patch += (occ[..., None] - 0.75) * 0.045
    if is_lit:
        em_patch[:] = warm_color[None, None, :] * (occ[..., None] * RNG.uniform(0.65, 1.0))


# ── ROW 0: Glass Curtain Tower & Aluminum Metals ──────────────────────────────
# (0,0) Low-E blue-grey curtain glass bays + ceiling/blind depth (emissive: 45%)
n_macro = fbm(CELL, CELL, (128, 64, 32))
col = np.zeros((CELL, CELL, 3), dtype=np.float32)
col[..., 0] = 0.17 + 0.07 * n_macro
col[..., 1] = 0.25 + 0.08 * n_macro
col[..., 2] = 0.34 + 0.09 * n_macro
hgt = fill(0.28)
rgh = fill(0.11) + (n_macro - 0.5) * 0.05
met = fill(0.62)
em = np.zeros((CELL, CELL, 3), dtype=np.float32)

cw, ch = 4, 4
pw, ph = CELL // cw, CELL // ch
for ry in range(ch):
    for rx in range(cw):
        x0, x1 = rx * pw, (rx + 1) * pw
        y0, y1 = ry * ph, (ry + 1) * ph
        # Per-pane sky reflection tint variation
        pane_shift = RNG.uniform(-0.045, 0.055)
        p_col = np.clip(col[y0 + 4:y1 - 24, x0 + 5:x1 - 5] + pane_shift, 0.07, 0.65)
        is_lit = RNG.random() < 0.45
        if RNG.random() < 0.52:
            wc = np.array([0.84, 0.92, 1.00], dtype=np.float32)  # cool LED office
        else:
            wc = np.array([1.00, 0.82, 0.54], dtype=np.float32)  # warm office
        p_em = np.zeros_like(p_col)
        draw_curtain_drapes(p_em, p_col, p_col.shape[0], p_col.shape[1], is_lit, wc)
        col[y0 + 4:y1 - 24, x0 + 5:x1 - 5] = p_col
        em[y0 + 4:y1 - 24, x0 + 5:x1 - 5] = p_em
        # Opaque dark spandrel band with crisp aluminum sill trim
        col[y1 - 24:y1, x0:x1] = [0.13, 0.17, 0.22]
        col[y1 - 24:y1 - 20, x0:x1] = [0.46, 0.51, 0.56]
        hgt[y1 - 24:y1, x0:x1] = 0.60
        hgt[y1 - 24:y1 - 20, x0:x1] = 0.78
        rgh[y1 - 24:y1, x0:x1] = 0.36
        met[y1 - 24:y1, x0:x1] = 0.72
        em[y1 - 24:y1, x0:x1] = 0.0
        # Anodized vertical mullions
        for mx0, mx1 in [(x0, x0 + 5), (x1 - 5, x1)]:
            col[y0:y1, mx0:mx1] = [0.42, 0.46, 0.51]
            hgt[y0:y1, mx0:mx1] = 0.82
            rgh[y0:y1, mx0:mx1] = 0.30
            met[y0:y1, mx0:mx1] = 0.86
            em[y0:y1, mx0:mx1] = 0.0
        # Mid-pane subtle transom
        ym = y0 + (y1 - y0 - 24) // 2
        col[ym - 1:ym + 2, x0 + 5:x1 - 5] = [0.38, 0.42, 0.47]
        hgt[ym - 1:ym + 2, x0 + 5:x1 - 5] = 0.72
        em[ym - 1:ym + 2, x0 + 5:x1 - 5] = 0.0
set_cell(0, 0, col, hgt, rgh, met, em)

# (1,0) Brushed dark aluminum-composite cladding panels + beveled panel joints
n2 = fbm(CELL, CELL, (64, 24, 8))
brush = smooth_noise(CELL, CELL, 4) * 0.02
col = rgb_img(0.31, 0.35, 0.40) + (n2[..., None] - 0.5) * 0.06 + brush[..., None]
hgt = fill(0.62)
rgh = fill(0.38) + (n2 - 0.5) * 0.08
met = fill(0.76)
for y in range(0, CELL, 64):
    col[y:y + 4, :] *= 0.52
    col[y + 4:y + 6, :] *= 1.12
    hgt[y:y + 4, :] = 0.25
    hgt[y + 4:y + 6, :] = 0.74
for x in range(0, CELL, 128):
    col[:, x:x + 4] *= 0.55
    col[:, x + 4:x + 6] *= 1.10
    hgt[:, x:x + 4] = 0.28
    hgt[:, x + 4:x + 6] = 0.74
set_cell(1, 0, col, hgt, rgh, met)

# (2,0) Double-height commercial podium glazing + warm backlit lobby (emissive: 80%)
col = rgb_img(0.16, 0.22, 0.28) + (n_macro[..., None] - 0.5) * 0.05
hgt = fill(0.28)
rgh = fill(0.14)
met = fill(0.45)
em = np.zeros((CELL, CELL, 3), dtype=np.float32)
for rx in range(4):
    x0 = rx * 128
    p_col = col[44:CELL - 34, x0 + 20:x0 + 108].copy()
    p_em = np.zeros_like(p_col)
    is_lit = RNG.random() < 0.80
    wc = np.array([1.00, 0.86, 0.60], dtype=np.float32)
    draw_curtain_drapes(p_em, p_col, p_col.shape[0], p_col.shape[1], is_lit, wc)
    col[44:CELL - 34, x0 + 20:x0 + 108] = p_col
    em[44:CELL - 34, x0 + 20:x0 + 108] = p_em * 1.15
    # Horizontal steel canopy transom
    col[160:170, x0 + 20:x0 + 108] = [0.28, 0.31, 0.35]
    hgt[160:170, x0 + 20:x0 + 108] = 0.78
    em[160:170, x0 + 20:x0 + 108] = 0.0
    # Warm dry-hung limestone piers
    for px0, px1 in [(x0, x0 + 20), (x0 + 108, x0 + 128)]:
        col[:, px0:px1] = rgb_img(0.62, 0.59, 0.53)[:, :px1 - px0] + (n2[:, px0:px1, None] - 0.5) * 0.06
        hgt[:, px0:px1] = 0.84
        rgh[:, px0:px1] = 0.68
        met[:, px0:px1] = 0.04
        em[:, px0:px1] = 0.0
col[0:44, :] = [0.56, 0.53, 0.48]
col[CELL - 34:CELL, :] = [0.34, 0.33, 0.32]
hgt[0:44, :] = 0.86
hgt[CELL - 34:CELL, :] = 0.88
rgh[0:44, :] = 0.70
rgh[CELL - 34:CELL, :] = 0.68
met[0:44, :] = 0.02
met[CELL - 34:CELL, :] = 0.02
em[0:44, :] = 0.0
em[CELL - 34:CELL, :] = 0.0
set_cell(2, 0, col, hgt, rgh, met, em)

# (3,0) Galvanized HVAC louver screen / mechanical refuge-floor grille
col = rgb_img(0.32, 0.35, 0.38) + (n2[..., None] - 0.5) * 0.05
hgt = fill(0.42)
rgh = fill(0.48)
met = fill(0.70)
for y in range(0, CELL, 14):
    col[y:y + 6, :] *= 0.36
    hgt[y:y + 6, :] = 0.14
    col[y + 6:y + 10, :] *= 1.18
    hgt[y + 6:y + 10, :] = 0.78
for x in range(0, CELL, 128):
    col[:, x:x + 12] = [0.42, 0.45, 0.48]
    hgt[:, x:x + 12] = 0.88
set_cell(3, 0, col, hgt, rgh, met)

# ── ROW 1: 2010s Yuncheng Stone-Paint Residential (真石漆) ────────────────────
# (0,1) Warm sandstone real-stone paint with micro-aggregate & chamfered joints
speck = RNG.normal(0.0, 0.032, (CELL, CELL)).astype(np.float32)
n3 = fbm(CELL, CELL, (96, 32, 12))
col = rgb_img(0.77, 0.70, 0.59) + (n3[..., None] - 0.5) * 0.09 + speck[..., None]
hgt = fill(0.60) + speck * 2.2
rgh = fill(0.86) + (n3 - 0.5) * 0.06
met = fill(0.0)
for y in range(0, CELL, 64):
    col[y:y + 4, :] *= 0.68
    hgt[y:y + 4, :] = 0.28
for ry in range(CELL // 64):
    y0 = ry * 64
    off = 64 if ry % 2 else 0
    for x in range(off, CELL, 128):
        col[y0:y0 + 64, x:x + 3] *= 0.74
        hgt[y0:y0 + 64, x:x + 3] = 0.34
# Subtle vertical rain-streak shading from upper edge
streak = 0.94 + 0.06 * smooth_noise(1, CELL, 16)  # shape (1, CELL)
col *= streak[:, :, None]
set_cell(0, 1, col, hgt, rgh, met)

# (1,1) Residential low-E window glass + curtains/rooms & bronze aluminum sash (emissive: 40%)
col = rgb_img(0.18, 0.23, 0.29) + (n3[..., None] - 0.5) * 0.04
hgt = fill(0.28)
rgh = fill(0.15)
met = fill(0.32)
em = np.zeros((CELL, CELL, 3), dtype=np.float32)
# 2x2 large residential pane group (fills recessed 3D window openings cleanly!)
for ry in range(2):
    for rx in range(2):
        x0, x1 = rx * 256, (rx + 1) * 256
        y0, y1 = ry * 256, (ry + 1) * 256
        p_col = col[y0 + 16:y1 - 16, x0 + 16:x1 - 16].copy()
        p_em = np.zeros_like(p_col)
        is_lit = RNG.random() < 0.42
        wc = np.array([1.00, 0.79, 0.46], dtype=np.float32) if RNG.random() < 0.78 else np.array([0.88, 0.93, 1.00], dtype=np.float32)
        draw_curtain_drapes(p_em, p_col, p_col.shape[0], p_col.shape[1], is_lit, wc)
        col[y0 + 16:y1 - 16, x0 + 16:x1 - 16] = p_col
        em[y0 + 16:y1 - 16, x0 + 16:x1 - 16] = p_em
        # Bronze sash frame
        for t in (slice(y0, y0 + 16), slice(y1 - 16, y1)):
            col[t, x0:x1] = [0.27, 0.23, 0.20]
            hgt[t, x0:x1] = 0.78
            rgh[t, x0:x1] = 0.44
            met[t, x0:x1] = 0.42
        for t in (slice(x0, x0 + 16), slice(x1 - 16, x1)):
            col[y0:y1, t] = [0.27, 0.23, 0.20]
            hgt[y0:y1, t] = 0.78
            rgh[y0:y1, t] = 0.44
            met[y0:y1, t] = 0.42
        # Vertical center mullion
        xm = (x0 + x1) // 2
        col[y0 + 16:y1 - 16, xm - 6:xm + 6] = [0.29, 0.25, 0.22]
        hgt[y0 + 16:y1 - 16, xm - 6:xm + 6] = 0.76
        em[y0 + 16:y1 - 16, xm - 6:xm + 6] = 0.0
set_cell(1, 1, col, hgt, rgh, met, em)

# (2,1) Recessed AC condenser louver bay with dark fan silhouette behind slats
yy, xx = np.mgrid[0:CELL, 0:CELL].astype(np.float32) / CELL
fan_d = np.hypot((xx - 0.5) * 1.4, (yy - 0.5) * 1.4)
fan_bg = np.where(fan_d < 0.34, 0.14, 0.22).astype(np.float32)
col = np.stack([fan_bg * 1.0, fan_bg * 1.0, fan_bg * 1.05], axis=-1)
hgt = fill(0.18)
rgh = fill(0.62)
met = fill(0.35)
for y in range(0, CELL, 22):
    col[y:y + 10, :] = [0.58, 0.53, 0.45]
    hgt[y:y + 10, :] = 0.72
    col[y + 10:y + 13, :] = [0.36, 0.32, 0.27]
    hgt[y + 10:y + 13, :] = 0.42
# Outer border surround
for b in (slice(0, 22), slice(CELL - 22, CELL)):
    col[b, :] = [0.70, 0.63, 0.53]
    col[:, b] = [0.70, 0.63, 0.53]
    hgt[b, :] = 0.86
    hgt[:, b] = 0.86
    met[b, :] = 0.0
    met[:, b] = 0.0
set_cell(2, 1, col, hgt, rgh, met)

# (3,1) Dry-hung dark-grey flamed granite 2F podium courses
n4 = fbm(CELL, CELL, (80, 28, 10))
col = rgb_img(0.42, 0.41, 0.39) + (n4[..., None] - 0.5) * 0.10 + speck[..., None] * 1.1
hgt = fill(0.64) + speck * 1.6
rgh = fill(0.66) + (n4 - 0.5) * 0.10
met = fill(0.06)
for y in range(0, CELL, 64):
    col[y:y + 4, :] *= 0.58
    hgt[y:y + 4, :] = 0.26
for ry in range(CELL // 64):
    y0 = ry * 64
    off = 64 if ry % 2 else 0
    for x in range(off, CELL, 128):
        col[y0:y0 + 64, x:x + 4] *= 0.62
        hgt[y0:y0 + 64, x:x + 4] = 0.28
        col[y0 + 4:y0 + 64, x + 4:x + 128] *= RNG.uniform(0.93, 1.07)
set_cell(3, 1, col, hgt, rgh, met)

# ── ROW 2: 2000s Ceramic-Tile Slab & Waterproof Roof ─────────────────────────
# (0,2) Cream/white vertical ceramic tiles with grout & per-tile jitter
col = rgb_img(0.84, 0.81, 0.74) + (n3[..., None] - 0.5) * 0.06
hgt = fill(0.66)
rgh = fill(0.40) + (n3 - 0.5) * 0.08
met = fill(0.02)
for ry in range(CELL // 32):
    y0 = ry * 32
    col[y0:y0 + 3, :] = [0.64, 0.61, 0.55]
    hgt[y0:y0 + 3, :] = 0.34
    off = 32 if ry % 2 else 0
    for x in range(off, CELL, 64):
        col[y0:y0 + 32, x:x + 3] = [0.66, 0.63, 0.57]
        hgt[y0:y0 + 32, x:x + 3] = 0.36
        col[y0 + 3:y0 + 32, x + 3:min(CELL, x + 64)] *= RNG.uniform(0.95, 1.04)
set_cell(0, 2, col, hgt, rgh, met)

# (1,2) Enclosed silver-aluminum sun-balcony windows (2x2 grid, deterministic 2 lit / 2 unlit)
col = rgb_img(0.20, 0.26, 0.32) + (n3[..., None] - 0.5) * 0.04
hgt = fill(0.30)
rgh = fill(0.16)
met = fill(0.30)
em = np.zeros((CELL, CELL, 3), dtype=np.float32)
for ry in range(2):
    for rx in range(2):
        x0, x1 = rx * 256, (rx + 1) * 256
        y0, y1 = ry * 256, (ry + 1) * 256
        p_col = col[y0 + 18:y1 - 20, x0 + 16:x1 - 16].copy()
        p_em = np.zeros_like(p_col)
        is_lit = (rx + ry) % 2 == 0  # deterministic 50% warm amber glow at night
        draw_curtain_drapes(p_em, p_col, p_col.shape[0], p_col.shape[1], is_lit, np.array([1.0, 0.80, 0.46], dtype=np.float32))
        col[y0 + 18:y1 - 20, x0 + 16:x1 - 16] = p_col
        em[y0 + 18:y1 - 20, x0 + 16:x1 - 16] = p_em
        for t in (slice(y0, y0 + 18), slice(y1 - 20, y1)):
            col[t, x0:x1] = [0.72, 0.74, 0.76]
            hgt[t, x0:x1] = 0.82
            rgh[t, x0:x1] = 0.34
            met[t, x0:x1] = 0.72
            em[t, x0:x1] = 0.0
        for t in (slice(x0, x0 + 16), slice(x1 - 16, x1)):
            col[y0:y1, t] = [0.72, 0.74, 0.76]
            hgt[y0:y1, t] = 0.82
            rgh[y0:y1, t] = 0.34
            met[y0:y1, t] = 0.72
            em[y0:y1, t] = 0.0
        xm = (x0 + x1) // 2
        col[y0 + 18:y1 - 20, xm - 5:xm + 5] = [0.70, 0.72, 0.74]
        em[y0 + 18:y1 - 20, xm - 5:xm + 5] = 0.0
set_cell(1, 2, col, hgt, rgh, met, em)

# (2,2) Terracotta/burgundy roof tiles & trim band
col = rgb_img(0.55, 0.24, 0.19) + (n3[..., None] - 0.5) * 0.09
hgt = fill(0.55)
rgh = fill(0.68)
met = fill(0.0)
for x in range(0, CELL, 32):
    wave = np.sin(np.linspace(0, np.pi, 32), dtype=np.float32)[None, :]
    col[:, x:x + 32] *= (0.78 + 0.32 * wave[..., None])
    hgt[:, x:x + 32] = 0.35 + 0.45 * wave
for y in range(0, CELL, 48):
    col[y:y + 5, :] *= 0.62
    hgt[y:y + 5, :] = 0.22
set_cell(2, 2, col, hgt, rgh, met)

# (3,2) Weathered concrete / SBS waterproof roof membrane
col = rgb_img(0.35, 0.36, 0.37) + (n4[..., None] - 0.5) * 0.16 + speck[..., None] * 1.4
hgt = fill(0.48) + (n4 - 0.5) * 0.18 + speck * 1.5
rgh = fill(0.90) + (n4 - 0.5) * 0.08
met = fill(0.0)
# Tar seam strips across membrane rolls
for x in range(0, CELL, 128):
    col[:, x:x + 8] *= 0.68
    hgt[:, x:x + 8] = 0.62
    rgh[:, x:x + 8] = 0.72
set_cell(3, 2, col, hgt, rgh, met)

# ── ROW 3: Jinnan Civic Red-Brick (红砖) & MEP Steel ──────────────────────────
# (0,3) Authentic Jinnan terracotta-red stretcher-bond brick
col = rgb_img(0.57, 0.27, 0.20) + (n3[..., None] - 0.5) * 0.09
hgt = fill(0.70)
rgh = fill(0.86)
met = fill(0.0)
mortar = np.array([0.70, 0.67, 0.61], dtype=np.float32)
for ry in range(CELL // 32):
    y0 = ry * 32
    col[y0:y0 + 5, :] = mortar
    hgt[y0:y0 + 5, :] = 0.30
    off = 40 if ry % 2 else 0
    for x in range(off, CELL, 80):
        col[y0 + 5:y0 + 32, x:x + 5] = mortar
        hgt[y0 + 5:y0 + 32, x:x + 5] = 0.30
        col[y0 + 5:y0 + 32, x + 5:min(CELL, x + 80)] *= RNG.uniform(0.86, 1.14)
set_cell(0, 3, col, hgt, rgh, met)

# (1,3) Classical double-hung civic office window panes (deterministic warm interior glow)
col = rgb_img(0.17, 0.22, 0.28) + (n3[..., None] - 0.5) * 0.04
hgt = fill(0.28)
rgh = fill(0.15)
met = fill(0.28)
em = np.zeros((CELL, CELL, 3), dtype=np.float32)
p_col = col[24:CELL - 24, 24:CELL - 24].copy()
p_em = np.zeros_like(p_col)
draw_curtain_drapes(p_em, p_col, p_col.shape[0], p_col.shape[1], True, np.array([1.0, 0.86, 0.56], dtype=np.float32) * 0.78)
col[24:CELL - 24, 24:CELL - 24] = p_col
em[24:CELL - 24, 24:CELL - 24] = p_em
# Darken upper-left & lower-right quadrants slightly so panes look naturally occupied at night
em[24:CELL // 2 - 8, 24:CELL // 2 - 8] *= 0.25
em[CELL // 2 + 8:CELL - 24, CELL // 2 + 8:CELL - 24] *= 0.25
for t in (slice(0, 24), slice(CELL - 24, CELL)):
    col[t, :] = [0.76, 0.75, 0.72]
    hgt[t, :] = 0.86
    rgh[t, :] = 0.52
for t in (slice(0, 24), slice(CELL - 24, CELL)):
    col[:, t] = [0.76, 0.75, 0.72]
    hgt[:, t] = 0.86
    rgh[:, t] = 0.52
# Cross mullions
col[CELL // 2 - 8:CELL // 2 + 8, :] = [0.76, 0.75, 0.72]
col[:, CELL // 2 - 8:CELL // 2 + 8] = [0.76, 0.75, 0.72]
em[CELL // 2 - 8:CELL // 2 + 8, :] = 0.0
em[:, CELL // 2 - 8:CELL // 2 + 8] = 0.0
set_cell(1, 3, col, hgt, rgh, met, em)

# (2,3) Light-grey bush-hammered granite civic plinth & cornice
col = rgb_img(0.60, 0.59, 0.56) + (n4[..., None] - 0.5) * 0.08 + speck[..., None] * 0.9
hgt = fill(0.64) + speck * 1.4
rgh = fill(0.72)
met = fill(0.03)
for y in range(0, CELL, 64):
    col[y:y + 4, :] *= 0.70
    hgt[y:y + 4, :] = 0.34
for ry in range(CELL // 64):
    y0 = ry * 64
    off = 64 if ry % 2 else 0
    for x in range(off, CELL, 128):
        col[y0:y0 + 64, x:x + 3] *= 0.74
        hgt[y0:y0 + 64, x:x + 3] = 0.36
set_cell(2, 3, col, hgt, rgh, met)

# (3,3) Brushed galvanized steel MEP / elevator penthouse door + chiller grille
col = rgb_img(0.58, 0.60, 0.61) + (n2[..., None] - 0.5) * 0.08 + brush[..., None]
hgt = fill(0.58)
rgh = fill(0.46)
met = fill(0.62)
# Steel maintenance door on left
col[110:CELL - 12, 42:186] = [0.29, 0.33, 0.37]
hgt[110:CELL - 12, 42:186] = 0.42
col[110:122, 42:186] = [0.20, 0.22, 0.24]
# Louver exhaust grille on right
for y in range(72, 236, 16):
    col[y:y + 7, 230:468] = [0.20, 0.23, 0.26]
    hgt[y:y + 7, 230:468] = 0.20
# Circular cooling fan shroud motif
fd = np.hypot((xx - 0.68) * 3.0, (yy - 0.72) * 3.0)
col[fd < 0.48] = [0.22, 0.24, 0.27]
hgt[fd < 0.48] = 0.24
col[(fd >= 0.42) & (fd < 0.50)] = [0.46, 0.48, 0.50]
hgt[(fd >= 0.42) & (fd < 0.50)] = 0.80
set_cell(3, 3, col, hgt, rgh, met)

# ── Tangent-space normal map (OpenGL +Y up) ──────────────────────────────────
strength = 3.2
gx = (np.roll(height, -1, axis=1) - np.roll(height, 1, axis=1)) * strength
gy = (np.roll(height, -1, axis=0) - np.roll(height, 1, axis=0)) * strength
nx = -gx
ny = gy
nz = np.ones_like(height)
inv_len = 1.0 / np.sqrt(nx * nx + ny * ny + nz * nz + 1e-8)
normal = np.stack([(nx * inv_len) * 0.5 + 0.5, (ny * inv_len) * 0.5 + 0.5, (nz * inv_len) * 0.5 + 0.5], axis=-1)

# ── Save 4 optimized WebP maps (2K albedo/normal balanced <= 280 KB total) ───
mr = np.stack([np.zeros_like(rough), np.clip(rough, 0.08, 1.0), np.clip(metal, 0.0, 1.0)], axis=-1)
p_c = OUT_DIR / "s4_highrise_c.webp"
p_n = OUT_DIR / "s4_highrise_n.webp"
p_mr = OUT_DIR / "s4_highrise_mr.webp"
p_e = OUT_DIR / "s4_highrise_e.webp"

# Slightly reduce micro-speckle entropy in normal map by gentle smoothing for crisp architectural bevels
n_img = Image.fromarray((np.clip(normal, 0, 1) * 255).astype(np.uint8)).resize((1024, 1024), Image.Resampling.LANCZOS)
Image.fromarray((np.clip(albedo, 0, 1) * 255).astype(np.uint8)).save(p_c, format="WEBP", quality=76, method=6)
n_img.save(p_n, format="WEBP", quality=72, method=6)
Image.fromarray((np.clip(mr, 0, 1) * 255).astype(np.uint8)).save(p_mr, format="WEBP", quality=70, method=6)
Image.fromarray((np.clip(emissive, 0, 1) * 255).astype(np.uint8)).save(p_e, format="WEBP", quality=78, method=6)

total_kb = sum(p.stat().st_size for p in (p_c, p_n, p_mr, p_e)) / 1024.0
for p in (p_c, p_n, p_mr, p_e):
    print(f"WROTE {p.name}: {p.stat().st_size / 1024:.1f} KB")
print(f"TOTAL 2K ATLAS: {total_kb:.1f} KB")
