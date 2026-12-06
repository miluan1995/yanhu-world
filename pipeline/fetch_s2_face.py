#!/usr/bin/env python3
"""terrain-2 (P5): fetch Sentinel-2 L2A summer scenes over the 中条山 face box from the public Earth Search STAC
(https://earth-search.aws.element84.com/v1, AWS open data bucket sentinel-cogs; no sign-up) and resample B4/B3/B2 + SCL
to the face box's local x/z grid at 20 m. Output (not in the repo, input for build_terrain2.py):
  ../../s2face.npz  red/green/blue/scl stacks (date, z, x) + per-scene sun elevation/azimuth + grid description.
Contains modified Copernicus Sentinel data 2023–2025 (Copernicus free, full and open data policy).
Own code (MIT, like the repo). Needs rasterio + pyproj (GDAL /vsicurl range reads of the COGs).
"""
import json, math, os, sys, urllib.request
import numpy as np, rasterio, pyproj
from rasterio.windows import from_bounds
from scipy.ndimage import map_coordinates

HERE = os.path.dirname(os.path.abspath(__file__))
D = os.path.join(HERE, '..', 'app', 'public', 'data', 'saltlake')
OUT = os.environ.get('S2FACE', os.path.abspath(os.path.join(HERE, '..', '..', 's2face.npz')))
LON0, LAT0 = 110.99099, 35.01529
MX = math.cos(math.radians(LAT0)) * 111320.0
MY = 110574.0 + (111694.0 - 110574.0) * math.sin(math.radians(LAT0)) ** 2
face = json.load(open(os.path.join(D, 'face.json')))
T = 20.0
NX, NZ = int(round((face['x1'] - face['x0']) / T)), int(round((face['z1'] - face['z0']) / T))
cx = face['x0'] + (np.arange(NX) + 0.5) * T; cz = face['z0'] + (np.arange(NZ) + 0.5) * T
CX, CZ = np.meshgrid(cx, cz)
LON = LON0 + CX / MX; LAT = LAT0 - CZ / MY
utm = pyproj.Transformer.from_crs('EPSG:4326', 'EPSG:32649', always_xy=True)
E, N = utm.transform(LON, LAT)
# summer (Jun–Aug) dates with both MGRS tiles 49SDU + 49SEU at < 5 % cloud (STAC search 2026-12-06)
DATES = os.environ.get('S2DATES', '20230609,20230614,20230704,20230709,20240812,20250812').split(',')
os.environ.setdefault('GDAL_DISABLE_READDIR_ON_OPEN', 'EMPTY_DIR'); os.environ.setdefault('AWS_NO_SIGN_REQUEST', 'YES')
os.environ.setdefault('CPL_VSIL_CURL_ALLOWED_EXTENSIONS', '.tif')

def item(tile, date):
    for v in range(3):
        for sat in ('S2A', 'S2B', 'S2C'):
            u = f'https://earth-search.aws.element84.com/v1/collections/sentinel-2-l2a/items/{sat}_{tile}_{date}_{v}_L2A'
            try: return json.load(urllib.request.urlopen(u, timeout=30))
            except Exception: pass
    return None

stacks = {b: [] for b in ('red', 'green', 'blue', 'scl')}; sun = []; used = []
for date in DATES:
    out = {b: np.full((NZ, NX), np.nan, np.float32) for b in stacks}; ok = False; se = []
    for tile in ('49SDU', '49SEU'):
        it = item(tile, date)
        if not it: print('missing', tile, date); continue
        p = it['properties']; se.append((p['view:sun_elevation'], p['view:sun_azimuth']))
        for b in stacks:
            href = it['assets'][b]['href']
            with rasterio.open(href) as src:
                res = src.res[0]; e0, n0, e1, n1 = E.min() - 100, N.min() - 100, E.max() + 100, N.max() + 100
                w = from_bounds(e0, n0, e1, n1, src.transform).round_offsets().round_lengths()
                f = max(1, int(round(T / res))) if b != 'scl' else 1
                shape = (max(1, int(w.height // f)), max(1, int(w.width // f)))
                a = src.read(1, window=w, out_shape=shape, resampling=rasterio.enums.Resampling.average if b != 'scl' else rasterio.enums.Resampling.nearest, boundless=True, fill_value=0).astype(np.float32)
                tr = src.window_transform(w); px = (E - tr.c) / (tr.a * f); py = (N - tr.f) / (tr.e * f)
                inside = (px >= 0) & (py >= 0) & (px < shape[1] - 1) & (py < shape[0] - 1)
                v = map_coordinates(a, [py - 0.5, px - 0.5], order=0 if b == 'scl' else 1, mode='nearest')
                full = map_coordinates((a > 0).astype(np.float32), [py - 0.5, px - 0.5], order=1, mode='nearest') > 0.999   # no bilinear mixing with the tile's nodata edge (loop 1: a dark seam at the 49SDU/49SEU edge)
                v = np.where(inside & full & (v > 0), v, np.nan)
                out[b] = np.where(np.isnan(out[b]), v, out[b])
        ok = True; print(date, tile, 'ok', flush=True)
    if ok:
        for b in stacks: stacks[b].append(out[b])
        sun.append(np.mean(se, 0)); used.append(date)
np.savez_compressed(OUT, **{b: np.stack(v) for b, v in stacks.items()}, sun=np.array(sun), dates=np.array(used), x0=face['x0'], z0=face['z0'], st=T, nx=NX, nz=NZ)
print('saved', OUT, used)
