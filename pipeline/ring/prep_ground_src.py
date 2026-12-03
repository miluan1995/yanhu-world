"""网上运城 city-10 · ground colour source pack: ESA WorldCover 2021 S2 RGBNIR composite (10 m, AWS open data,
s3://esa-worldcover-s2/rgbnir/2021/), red/green/blue averaged to 1/1500° (≈ 61 × 74 m) over lon 110.55–111.45 ×
lat 34.60–35.40 (the far grid + the whole 盐湖区). Output: OUT/s2rgb.npy (uint16 reflectance × 10000, 3 × 1200 × 1350,
north-up), s2.json, README. Run once, by hand (needs rasterio + network); the pack goes on the data-only branch city-src.
    python3 pipeline/ring/prep_ground_src.py OUT_DIR"""
import json, os, sys
import numpy as np
import rasterio
from rasterio.windows import from_bounds
L0, L1, B0, B1, DEG = 110.55, 111.45, 34.60, 35.40, 1 / 1500.
out = sys.argv[1]; os.makedirs(out, exist_ok=True)
W = int(round((L1 - L0) / DEG)); H = int(round((B1 - B0) / DEG)); A = np.zeros((3, H, W), np.uint16)
for t in ['N34E110', 'N34E111', 'N35E110', 'N35E111']:
    u = f'https://esa-worldcover-s2.s3.eu-central-1.amazonaws.com/rgbnir/2021/{t[:3]}/ESA_WorldCover_10m_2021_v200_{t}_S2RGBNIR.tif'
    with rasterio.open(u) as d:
        b = d.bounds; l0, l1, b0, b1 = max(L0, b.left), min(L1, b.right), max(B0, b.bottom), min(B1, b.top)
        if l1 <= l0 or b1 <= b0: continue
        w = int(round((l1 - l0) / DEG)); h = int(round((b1 - b0) / DEG))
        a = d.read([1, 2, 3], window=from_bounds(l0, b0, l1, b1, d.transform), out_shape=(3, h, w), resampling=rasterio.enums.Resampling.average)
        c0 = int(round((l0 - L0) / DEG)); r0 = int(round((B1 - b1) / DEG)); A[:, r0:r0 + h, c0:c0 + w] = a
np.save(os.path.join(out, 's2rgb.npy'), A)
json.dump(dict(lon0=L0, lat_top=B1, deg=DEG, shape=[H, W], bands='B04 B03 B02 (reflectance x 10000)'), open(os.path.join(out, 's2.json'), 'w'))
open(os.path.join(out, 'README'), 'w').write('ESA WorldCover 10m 2021 v200 Sentinel-2 RGBNIR composite (red/green/blue only), averaged to 1/1500 deg.\n'
    '© ESA WorldCover project 2021 / Contains modified Copernicus Sentinel data (2021) processed by ESA WorldCover consortium. Licence CC BY 4.0.\n'
    'Source: https://esa-worldcover-s2.s3.eu-central-1.amazonaws.com/rgbnir/2021/ (N34E110 N34E111 N35E110 N35E111).\n')
print('s2rgb', A.shape, A.reshape(3, -1).mean(1))
