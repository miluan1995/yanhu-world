#!/usr/bin/env python3
"""Encode PNG/JPEG image bytes to resized WebP using Pillow."""
import sys
from PIL import Image

in_path, out_path, max_dim, quality = sys.argv[1], sys.argv[2], int(sys.argv[3]), int(sys.argv[4])
im = Image.open(in_path)
if im.width > max_dim or im.height > max_dim:
    im.thumbnail((max_dim, max_dim), Image.LANCZOS)
# Preserve RGBA if alpha channel has any non-255 pixel, else RGB
if im.mode in ("RGBA", "LA") or (im.mode == "P" and "transparency" in im.info):
    im = im.convert("RGBA")
    extrema = im.getchannel("A").getextrema()
    if extrema == (255, 255):
        im = im.convert("RGB")
elif im.mode != "RGB":
    im = im.convert("RGB")
im.save(out_path, format="WEBP", quality=quality, method=6)
