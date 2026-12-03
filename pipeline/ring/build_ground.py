"""网上运城 city-10 (v0.22) · one ground colour for the far backdrop plain and the ring / corridor ground, from the
ESA WorldCover S2 true-colour composite (ground source pack, prep_ground_src.py), so the ring patches west of the city no
longer meet the tan city tiles in a green diagonal seam (ringw, v0.20–v0.21).
Colour = S2 reflectance × GAIN (linear, per channel): GAIN fitted once (city-10, offline) by least squares of the S2 mean
per WorldCover class against the city tiles' WorldCover palette (pipeline/build_city.py `pal`) over the city tile rect, so the
backdrop meets the city's own ground at the same mean colour. Written as an sRGB JPEG in the world frame (x east, z south,
axis-aligned, 50 m/px) over the far grid (far.json) and the district block north of it: OUT/ground.jpg + OUT/ground.json.
    python3 pipeline/ring/build_ground.py GROUND_SRC_DIR OUT_DIR"""
import json, math, os, sys
import numpy as np
from PIL import Image
HERE = os.path.dirname(os.path.abspath(__file__))
src, out = sys.argv[1], sys.argv[2]; os.makedirs(out, exist_ok=True)
LON0, LAT0 = 110.99099, 35.01529
MX = math.cos(math.radians(LAT0)) * 111320.0
MY = 110574.0 + (111694.0 - 110574.0) * math.sin(math.radians(LAT0)) ** 2
GAIN = np.array([1.713, 1.779, 1.514])            # city-10 fit (REPORT): S2 class means → city palette, linear
far = json.load(open(os.path.join(HERE, '..', '..', 'app', 'public', 'data', 'saltlake', 'far.json')))
S = 50.0
x0, z0 = far['x0'], far['z0']; x1 = x0 + (far['nx'] - 1) * far['step']; z1 = z0 + (far['nz'] - 1) * far['step']
z0 = far['z0'] - 9 * 32 * far['step']            # city-10: + the district block north of the far grid (build_district.py rows −9…−1)
m = json.load(open(os.path.join(src, 's2.json'))); A = np.load(os.path.join(src, 's2rgb.npy')).astype(np.float32) / 10000.0
nx = int(math.ceil((x1 - x0) / S)) + 1; nz = int(math.ceil((z1 - z0) / S)) + 1
X, Z = np.meshgrid(x0 + np.arange(nx) * S, z0 + np.arange(nz) * S)
fc = (LON0 + X / MX - m['lon0']) / m['deg'] - 0.5; fr = (m['lat_top'] - (LAT0 - Z / MY)) / m['deg'] - 0.5
c0 = np.clip(np.floor(fc).astype(int), 0, A.shape[2] - 2); r0 = np.clip(np.floor(fr).astype(int), 0, A.shape[1] - 2)
tx = np.clip(fc - c0, 0, 1); ty = np.clip(fr - r0, 0, 1)
L = (A[:, r0, c0] * (1 - tx) * (1 - ty) + A[:, r0, c0 + 1] * tx * (1 - ty) + A[:, r0 + 1, c0] * (1 - tx) * ty + A[:, r0 + 1, c0 + 1] * tx * ty)
L = np.clip(L * GAIN[:, None, None], 0, 1)
sr = np.where(L <= 0.0031308, L * 12.92, 1.055 * L ** (1 / 2.4) - 0.055)
Image.fromarray((np.clip(sr, 0, 1) * 255 + 0.5).astype(np.uint8).transpose(1, 2, 0)).save(os.path.join(out, 'ground.jpg'), quality=84)
json.dump(dict(file='ground.jpg', x0=x0, z0=z0, x1=x0 + (nx - 1) * S, z1=z0 + (nz - 1) * S, nx=nx, nz=nz, step=S, gain=GAIN.tolist(),
               source='ESA WorldCover 2021 S2 RGBNIR composite (CC BY 4.0), contains modified Copernicus Sentinel-2 data'),
          open(os.path.join(out, 'ground.json'), 'w'))
print('ground.jpg', nx, nz, os.path.getsize(os.path.join(out, 'ground.jpg')), 'B; mean lin', L.reshape(3, -1).mean(1).round(3))
