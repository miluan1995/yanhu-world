"""网上运城 city-10 (v0.22) · 中条山 north face west of the GLO-30 face box (far grid cols 0–7 × rows 8–11, i.e. the range
south / south-west of 解州 that the 100 m terrarium backdrop drew so far) on a 30 m Copernicus GLO-30 grid, so the skyline
seen from the district (解州, the G521 corridor, the west ring) is the real ridge line. Input = the ridge source pack
(GLO-30 DSM crop, pipeline/ring/prep_ridge_src.py); output OUT/west.bin (int16 dm, heights relative to the 钟楼 origin like
far.json, bias-matched to the far grid by the median difference) + OUT/index.json. Drawn by app/src/ridge.js.
city-11 (v0.23): + the east block — 中条山 NE of the face box (far cols 17–21 × rows 0–7: x 20.6–37.4 km, z −11.6…14.0 km, the
range east / south-east of the city toward 夏县) from the district2 pack's GLO-30 crop (EAST_SRC_DIR = district2/east) → east.bin.
    python3 pipeline/ring/build_ridge.py RIDGE_SRC_DIR OUT_DIR [EAST_SRC_DIR]"""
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
face = json.load(open(os.path.join(HERE, '..', '..', 'app', 'public', 'data', 'saltlake', 'face.json')))
def block(src, name, COLS, ROWS, edge):
    x0 = far['x0'] + COLS[0] * CH; z0 = far['z0'] + ROWS[0] * CH; S = CH / CN
    nx = (COLS[1] - COLS[0]) * CN + 1; nz = (ROWS[1] - ROWS[0]) * CN + 1
    m = json.load(open(os.path.join(src, 'dem.json'))); D = np.load(os.path.join(src, 'dem.npy')).astype(np.float32) * m['scale']
    X, Z = np.meshgrid(x0 + np.arange(nx) * S, z0 + np.arange(nz) * S)
    fc = (LON0 + X / MX - m['lon0']) / m['deg']; fr = (m['lat0'] - (LAT0 - Z / MY)) / m.get('degy', m['deg'])
    c0 = np.clip(np.floor(fc).astype(int), 0, D.shape[1] - 2); r0 = np.clip(np.floor(fr).astype(int), 0, D.shape[0] - 2)
    tx = np.clip(fc - c0, 0, 1); ty = np.clip(fr - r0, 0, 1)
    H = (D[r0, c0] * (1 - tx) * (1 - ty) + D[r0, c0 + 1] * tx * (1 - ty) + D[r0 + 1, c0] * (1 - tx) * ty + D[r0 + 1, c0 + 1] * tx * ty) - ELEV0
    fj = (X - far['x0']) / far['step']; fi = (Z - far['z0']) / far['step']
    j0 = np.clip(np.floor(fj).astype(int), 0, far['nx'] - 2); i0 = np.clip(np.floor(fi).astype(int), 0, far['nz'] - 2); a = np.clip(fj - j0, 0, 1); b = np.clip(fi - i0, 0, 1)
    Fh = (FH[i0, j0] * (1 - a) + FH[i0, j0 + 1] * a) * (1 - b) + (FH[i0 + 1, j0] * (1 - a) + FH[i0 + 1, j0 + 1] * a) * b
    bias = float(np.median((Fh - H)[::5, ::5])); H = H + bias
    d = edge(X, Z, x0, z0, x0 + (nx - 1) * S, z0 + (nz - 1) * S)
    w = np.clip(1 - d / 300.0, 0, 1); w = w * w * (3 - 2 * w); H = H * (1 - w) + Fh * w
    np.round(H * 10).astype(np.int16).tofile(os.path.join(out, name))
    print('ridge', name, nx, nz, 'step %.2f' % S, 'bias %.2f m' % bias, 'range %.0f..%.0f' % (H.min(), H.max()), os.path.getsize(os.path.join(out, name)), 'B')
    return dict(file=name, x0=x0, z0=z0, nx=nx, nz=nz, step=S, chunk=CN, cols=list(COLS), rows=list(ROWS), scale=0.1, bias=round(bias, 2))
# west: rows 8–11 (row 7 holds 解州 (xiezhou.js patch) and the corridor patch r_7_7); its east edge meets the face grid (GLO-30
# too) and keeps its own heights there; the other edges blend to the far grid over 300 m
BL = [block(src, 'west.bin', (0, 8), (8, 12), lambda X, Z, x0, z0, x1, z1: np.minimum.reduce([X - x0, Z - z0, z1 - Z]))]
# east (city-11): the west edge meets the face grid only south of face.z0; north of it, and on the other edges, blend to the far grid
if len(sys.argv) > 3:
    BL.append(block(sys.argv[3], 'east.bin', (17, 22), (0, 8), lambda X, Z, x0, z0, x1, z1: np.minimum.reduce([np.where(Z < face['z0'], X - x0, 1e9), Z - z0, z1 - Z, x1 - X])))
json.dump(dict(blocks=BL,
               source='Copernicus GLO-30 DSM (produced using Copernicus WorldDEM-30 © DLR e.V. 2010-2014 and © Airbus Defence and Space GmbH 2014-2018 provided under COPERNICUS by the European Union and ESA)'),
          open(os.path.join(out, 'index.json'), 'w'))
