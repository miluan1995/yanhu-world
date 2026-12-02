#!/usr/bin/env python3
"""网上盐湖 · r4: 中条山 face backdrop from Copernicus GLO-30 (30 m). Own code (MIT, like the repo).

Inputs (not in the repo): assets/saltlake/raw/cop30_N34_00_E1{10,11}_00.tif — Copernicus DSM COG tiles from the public
AWS bucket copernicus-dem-30m (row 0 = lat 35.0, column 0 = the tile's west longitude, 1 arc-second).
Outputs (app/public/data/saltlake/):
  face.bin   float32 heights (local y, metres, same frame as far.bin) on a 50 m grid over the 中条山 face box
  face.json  grid description; the box is aligned to far.bin's 32-cell chunks so the app skips those far chunks
  tex/face_col.jpg  25 m baked colour (summer palette by elevation/slope + ridge/gully curvature + two-sided
             hillshade), draped by world x/z. Derived data only — no imagery pixels.
produced using Copernicus WorldDEM-30 © DLR e.V. 2010-2014 and © Airbus Defence and Space GmbH 2014-2018 provided under
COPERNICUS by the European Union and ESA; all rights reserved.
"""
import json, math, os
import numpy as np, tifffile
from PIL import Image
from scipy.ndimage import map_coordinates, gaussian_filter

HERE = os.path.dirname(os.path.abspath(__file__))
RAW = os.path.abspath(os.path.join(HERE, '..', '..', 'assets', 'saltlake', 'raw'))
OUT = os.path.abspath(os.path.join(HERE, '..', 'app', 'public', 'data', 'saltlake'))
LON0, LAT0 = 110.99099, 35.01529
MX = math.cos(math.radians(LAT0)) * 111320.0
MY = 110574.0 + (111694.0 - 110574.0) * math.sin(math.radians(LAT0)) ** 2
world = json.load(open(os.path.join(HERE, '..', 'app', 'public', 'data', 'world.json')))
ORIGIN_ELEV = world['origin']['elev_m']
meta = json.load(open(os.path.join(OUT, 'meta.json'))); WL = meta['water_level']
far = json.load(open(os.path.join(OUT, 'far.json')))

# box aligned to far chunks (32 cells × 100 m): rows 160..352, cols 256..544 (r4c: front ridge seen from the causeway is 8–11 km out, rows 174–247) of far.bin
R0, R1, C0, C1 = 160, 352, 256, 544
X0, X1 = far['x0'] + C0 * far['step'], far['x0'] + C1 * far['step']
Z0, Z1 = far['z0'] + R0 * far['step'], far['z0'] + R1 * far['step']

mos = np.concatenate([tifffile.imread(os.path.join(RAW, f'cop30_N34_00_E{e}_00.tif')).astype(np.float32) for e in (110, 111)], axis=1)
def dem(x, z):   # bicubic sample at local x/z
    lon = LON0 + x / MX; lat = LAT0 - z / MY
    col = (lon - 110.0) * 3600.0; row = (35.0 - lat) * 3600.0
    return map_coordinates(mos, [row, col], order=3, mode='nearest')

# ---- 50 m geometry grid ----
S = 50.0; nx = int(round((X1 - X0) / S)) + 1; nz = int(round((Z1 - Z0) / S)) + 1
gx, gz = np.meshgrid(X0 + np.arange(nx) * S, Z0 + np.arange(nz) * S)
# light pre-filter (σ≈1 cell) so the 50 m grid does not alias the 30 m DSM
H = (dem(gx, gz) - ORIGIN_ELEV).astype(np.float32)
H[H <= WL + 0.6] = WL - 2.0
F = np.fromfile(os.path.join(OUT, 'far.bin'), np.float32).reshape(far['nz'], far['nx'])
fi = (gz - far['z0']) / far['step']; fj = (gx - far['x0']) / far['step']
Fb = map_coordinates(F, [fi, fj], order=1, mode='nearest').astype(np.float32)
ii, jj = np.meshgrid(np.arange(nz), np.arange(nx), indexing='ij'); d = np.minimum.reduce([ii, jj, nz - 1 - ii, nx - 1 - jj])
bw = np.clip(d / 6.0, 0, 1).astype(np.float32); H = Fb + (H - Fb) * bw
H.tofile(os.path.join(OUT, 'face.bin'))

# ---- 25 m baked colour ----
T = 25.0; tx = int(round((X1 - X0) / T)); tz = int(round((Z1 - Z0) / T))
cx, cz = np.meshgrid(X0 + (np.arange(tx) + 0.5) * T, Z0 + (np.arange(tz) + 0.5) * T)
h = dem(cx, cz).astype(np.float64); e = h - ORIGIN_ELEV - WL
gzz, gxx = np.gradient(gaussian_filter(h, 0.7), T)
nrm = np.stack([-gxx, np.ones_like(h), -gzz], -1); nrm /= np.linalg.norm(nrm, axis=-1, keepdims=True)
slope = 1 - nrm[..., 1]
# curvature at two scales (metres above the local mean): ~75 m and ~250 m
c1 = h - gaussian_filter(h, 2.0); c2 = h - gaussian_filter(h, 8.0); c3 = h - gaussian_filter(h, 20.0)
# weight the broad spur/valley scale (200–500 m) over the fine 50 m rills, which read as loess-like lace at 25 m texels
cv = 0.15 * c1 + 0.35 * c2 + 0.5 * c3 * 0.6
lin = lambda hx: np.array([((int(hx[i:i + 2], 16) / 255) / 12.92 if int(hx[i:i + 2], 16) / 255 <= 0.04045 else ((int(hx[i:i + 2], 16) / 255 + 0.055) / 1.055) ** 2.4) for i in (1, 3, 5)])
cFarm, cFoot, cSlope, cRock, cTop = lin('#4a5838'), lin('#4f6449'), lin('#3f5c4e'), lin('#8a978c'), lin('#55695d')
cRidge, cGully = lin('#b7c0ae'), lin('#173230')   # r4 pass 2: wider ridge/gully separation (summer stills read sharp spurs)
cl = lambda a: np.clip(a, 0, 1)[..., None]
C = np.where((e < 40)[..., None], cFarm + (cFoot - cFarm) * 0.25, 0)
C = np.where(((e >= 40) & (e < 220))[..., None], cFarm + (cFoot - cFarm) * cl((e - 40) / 180), C)
hi = cFoot + (cSlope - cFoot) * cl((e - 220) / 250); hi = hi + (cTop - hi) * cl((e - 800) / 400)
C = np.where((e >= 220)[..., None], hi, C)
C = C + (cRock - C) * (cl((slope - 0.16) / 0.22) * 0.85 * (e > 150)[..., None])
w = cl((e - 120) / 200)
C = C + (cRidge - C) * cl(cv / 24) * 0.85 * w
gw = cl(-cv / 24) * w
C = C + (cGully - C) * gw * 0.8; C = C * (1 - cl(-cv / 35) * 0.5 * w)
# two-sided hillshade: summer noon stills light the spurs' W and E facets alike (sun high, N face toward camera)
L1 = np.array([-0.55, 0.62, 0.2]); L1 /= np.linalg.norm(L1); L2 = np.array([0.55, 0.62, 0.2]); L2 /= np.linalg.norm(L2)
hs = 0.5 * np.clip(nrm @ L1, 0, 1) + 0.5 * np.clip(nrm @ L2, 0, 1)
C = C * (1 + 1.25 * w * (hs[..., None] * 1.6 - 1.0))
srgb = np.where(C <= 0.0031308, C * 12.92, 1.055 * np.power(np.clip(C, 0, None), 1 / 2.4) - 0.055)
Image.fromarray((np.clip(srgb, 0, 1) * 255 + 0.5).astype(np.uint8)).save(os.path.join(OUT, 'tex', 'face_col.jpg'), quality=88)

json.dump(dict(nx=nx, nz=nz, step=S, x0=round(X0, 2), z0=round(Z0, 2), x1=round(X1, 2), z1=round(Z1, 2), file='face.bin',
               tex='tex/face_col.jpg', far_rows=[R0, R1], far_cols=[C0, C1],
               note='produced using Copernicus WorldDEM-30 © DLR e.V. 2010-2014 and © Airbus Defence and Space GmbH 2014-2018 provided under COPERNICUS by the European Union and ESA; all rights reserved'),
          open(os.path.join(OUT, 'face.json'), 'w'), indent=1)
print('face', nx, nz, 'max %.0f' % H.max(), 'tex', tx, tz)
