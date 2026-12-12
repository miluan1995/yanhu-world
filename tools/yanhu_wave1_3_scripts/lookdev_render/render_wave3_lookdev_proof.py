#!/usr/bin/env python3
"""
Render sunlit Cycles Hero Lookdev Proof Sheet for Wave-3 4 AAA masters
using the exact Wave-1 lighting, Filmic Medium High Contrast, asphalt + sidewalk,
and low street-level 3/4 hero cameras.
"""
import os
import sys
from PIL import Image, ImageDraw, ImageFont

sys.path.insert(0, "/working_dir/c_3404746444e6f863/artifacts/file_generation/ttl=63d/intermediate")
import render_wave2_lookdev_proof as r2

r2.GLB_DIR = "/working_dir/c_3404746444e6f863/artifacts/file_generation/ttl=63d/intermediate/yanhu-world/app/public/models/wave3"
RENDER_DIR = "/working_dir/c_3404746444e6f863/artifacts/file_generation/ttl=63d/intermediate/hero_renders"
OUT_PROOF = "/working_dir/c_3404746444e6f863/artifacts/file_generation/ttl=63d/output/wave3_all4_lookdev_proof.png"


def main():
    specs = [
        (
            "W3_01_mall_plaza_4f_hero.glb",
            "w3_01_hero.png",
            "W3-01: Yuncheng Modern Shopping Mall (4F)",
            (28.0, -40.0, 7.5),
            (0.0, 0.0, 10.0),
            34.0,
            -13.5,
        ),
        (
            "W3_02_cbd_office_10f_hero.glb",
            "w3_02_hero.png",
            "W3-02: Hedong CBD Modern Office Tower (10F)",
            (27.0, -42.0, 11.5),
            (0.0, 0.0, 19.5),
            32.0,
            -11.5,
        ),
        (
            "W3_03_industrial_factory_hero.glb",
            "w3_03_hero.png",
            "W3-03: Yanhu Industrial Steel-Frame Factory",
            (26.0, -34.0, 5.2),
            (0.0, 0.0, 5.6),
            34.0,
            -11.5,
        ),
        (
            "W3_04_hedong_grand_theater_hero.glb",
            "w3_04_hero.png",
            "W3-04: Hedong Cultural Arts Center / Grand Theater",
            (29.0, -41.0, 7.2),
            (0.0, 0.0, 10.0),
            34.0,
            -14.0,
        ),
    ]

    panels = []
    for glb, png_name, title, cam_loc, cam_tgt, lens, sw_y in specs:
        out_p = os.path.join(RENDER_DIR, png_name)
        tris, dims = r2.render_one(glb, out_p, cam_loc, cam_tgt, lens=lens, sw_y=sw_y)
        cap = f"{title}  |  {tris:,} tris  |  {dims[0]:.1f}x{dims[1]:.1f}x{dims[2]:.1f}m"
        panels.append((out_p, cap))
        print(f"[Render W3] {cap}")

    W, H = 900, 960
    pad, hdr, cap_h = 16, 68, 44
    CW = W * 2 + pad * 3
    CH = hdr + (H + cap_h) * 2 + pad * 3
    canvas = Image.new("RGB", (CW, CH), (15, 17, 21))
    draw = ImageDraw.Draw(canvas)
    try:
        f_t = ImageFont.truetype("/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf", 26)
        f_s = ImageFont.truetype("/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf", 17)
        f_c = ImageFont.truetype("/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf", 15)
    except Exception:
        f_t = f_s = f_c = ImageFont.load_default()

    draw.text((pad, 12), "yanhu-world Wave-3 AAA Hero Buildings — Full Wave-1/v2 Standard Lookdev Proof", fill=(242, 246, 250), font=f_t)
    draw.text((pad, 43), "Beveled Trims + 4-Layer Weathering + Crystal Glass (Alpha 0.14) + Lit Interiors (2.6-3.0) + 2K PBR + Raking 32deg Sun", fill=(172, 184, 198), font=f_s)

    for idx, (img_p, cap) in enumerate(panels):
        r, c = divmod(idx, 2)
        x = pad + c * (W + pad)
        y = hdr + pad + r * (H + cap_h + pad)
        im = Image.open(img_p).convert("RGB").resize((W, H), Image.LANCZOS)
        canvas.paste(im, (x, y))
        draw.rectangle([x, y + H, x + W, y + H + cap_h], fill=(22, 26, 33))
        draw.text((x + 12, y + H + 12), cap, fill=(235, 240, 246), font=f_c)

    canvas.save(OUT_PROOF, optimize=True)
    print(f"[Wave-3 Proof Saved] {OUT_PROOF} ({CW}x{CH})")


if __name__ == "__main__":
    main()
