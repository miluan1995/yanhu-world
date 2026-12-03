"""网上运城 city-10 (v0.22) · 中条山 north face west of the GLO-30 face box (far grid cols 0–7 × rows 8–11, i.e. the range
south / south-west of 解州 that the 100 m terrarium backdrop drew so far) on a 30 m Copernicus GLO-30 grid, so the skyline
seen from the district (解州, the G521 corridor, the west ring) is the real ridge line. Input = the ridge source pack
(GLO-30 DSM crop, pipeline/ring/prep_ridge_src.py); output OUT/west.bin (int16 dm, heights relative to the 钟楼 origin like
far.json, bias-matched to the far grid by the median difference) + OUT/index.json. Drawn by app/src/ridge.js.
    python3 pipeline/ring/build_ridge.py RIDGE_SRC_DIR OUT_DIR"""
import json, math, os, sys
import numpy as np
HERE = os.path.dirname(os.path.abspath(__file__))
src, out = sys.argv[1], sys.argv[2]; os.makedirs(out, exist_ok=True)
LON0, LAT0, ELEV0 = 110.99099, 35.01529, 362.75
MX = math.cos(math.radians(LAT0)) * 111320.0
MY = 110574.0 + (111694.0 - 110574.0) * math.sin(math.radians(LAT0)) ** 2
far = json.load(open(os.path.join(HERE, '..', '..', 'app', 'public', 'data', 'saltlake', 'far.json')))
FH = np.fromfile(os.path.join(HERE, '..', '..', 'app', 'public', 'data', 'saltlake', 'far.bin'), np.float32).reshape(far['nz'], far['nx'])
CH, CN = 32 * far['step'], 107                      # 3.2 km far chunk = 107 cells of 29.9 m
COLS, ROWS = (0, 8), (8, 12)   # row 7 holds 解州 (xiezhou.js patch) and the corridor patch r_7_7: left to them
x0 = far['x0'] + COLS[0] * CH; z0 = far['z0'] + ROWS[0] * CH; S = CH / CN
nx = (COLS[1] - COLS[0]) * CN + 1; nz = (ROWS[1] - ROWS[0]) * CN + 1
m = json.load(open(os.path.join(src, 'dem.json'))); D = np.load(os.path.join(src, 'dem.npy')).astype(np.float32) * m['scale']
X, Z = np.meshgrid(x0 + np.arange(nx) * S, z0 + np.arange(nz) * S)
fc = (LON0 + X / MX - m['lon0']) / m['deg']; fr = (m['lat0'] - (LAT0 - Z / MY)) / m['degy']
c0 = np.clip(np.floor(fc).astype(int), 0, D.shape[1] - 2); r0 = np.clip(np.floor(fr).astype(int), 0, D.shape[0] - 2)
tx = np.clip(fc - c0, 0, 1); ty = np.clip(fr - r0, 0, 1)
H = (D[r0, c0] * (1 - tx) * (1 - ty) + D[r0, c0 + 1] * tx * (1 - ty) + D[r0 + 1, c0] * (1 - tx) * ty + D[r0 + 1, c0 + 1] * tx * ty) - ELEV0
# far grid (terrarium z12) at the same points → median bias (GLO-30 DSM vs terrarium differ by a few metres)
fj = (X - far['x0']) / far['step']; fi = (Z - far['z0']) / far['step']
j0 = np.clip(np.floor(fj).astype(int), 0, far['nx'] - 2); i0 = np.clip(np.floor(fi).astype(int), 0, far['nz'] - 2); a = fj - j0; b = fi - i0
Fh = (FH[i0, j0] * (1 - a) + FH[i0, j0 + 1] * a) * (1 - b) + (FH[i0 + 1, j0] * (1 - a) + FH[i0 + 1, j0 + 1] * a) * b
bias = float(np.median((Fh - H)[::5, ::5])); H = H + bias
# edges: the outer ring of cells blends to the far grid over 300 m (the neighbours are 100–400 m chunks; the east edge meets
# the face grid, which is GLO-30 too, so it keeps its own heights there)
d = np.minimum.reduce([X - x0, Z - z0, (z0 + (nz - 1) * S) - Z])
w = np.clip(1 - d / 300.0, 0, 1); w = w * w * (3 - 2 * w); H = H * (1 - w) + Fh * w
np.round(H * 10).astype(np.int16).tofile(os.path.join(out, 'west.bin'))
json.dump(dict(blocks=[dict(file='west.bin', x0=x0, z0=z0, nx=nx, nz=nz, step=S, chunk=CN, cols=list(COLS), rows=list(ROWS), scale=0.1)], bias=round(bias, 2),
               source='Copernicus GLO-30 DSM (produced using Copernicus WorldDEM-30 © DLR e.V. 2010-2014 and © Airbus Defence and Space GmbH 2014-2018 provided under COPERNICUS by the European Union and ESA)'),
          open(os.path.join(out, 'index.json'), 'w'))
print('ridge west', nx, nz, 'step %.2f' % S, 'bias %.2f m' % bias, 'range %.0f..%.0f' % (H.min(), H.max()), os.path.getsize(os.path.join(out, 'west.bin')), 'B')
