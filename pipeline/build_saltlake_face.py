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
from scipy.ndimage import map_coordinates, gaussian_filter, spline_filter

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
# r6: rows from 128 (was 160) so the south-shore farmland/town band in front of the range is drawn from this bake too
R0, R1, C0, C1 = 128, 352, 256, 544
X0, X1 = far['x0'] + C0 * far['step'], far['x0'] + C1 * far['step']
Z0, Z1 = far['z0'] + R0 * far['step'], far['z0'] + R1 * far['step']

mos = np.concatenate([tifffile.imread(os.path.join(RAW, f'cop30_N34_00_E{e}_00.tif')).astype(np.float32) for e in (110, 111)], axis=1)
MOS3 = spline_filter(mos, order=3, mode='nearest')   # r6: prefilter once (was redone on every call)
def dem(x, z):   # bicubic sample at local x/z
    lon = LON0 + x / MX; lat = LAT0 - z / MY
    col = (lon - 110.0) * 3600.0; row = (35.0 - lat) * 3600.0
    return map_coordinates(MOS3, [row, col], order=3, mode='nearest', prefilter=False)

# ---- geometry grid: r14 30 m (GLO-30 native ≈ 30.9 × 25.3 m here; was 50 m), FACE_S=50 → r4–r13 ----
S = float(os.environ.get('FACE_S', 30)); nx = int(math.ceil((X1 - X0) / S - 1e-6)) + 1; nz = int(math.ceil((Z1 - Z0) / S - 1e-6)) + 1
X1, Z1 = X0 + (nx - 1) * S, Z0 + (nz - 1) * S   # r14: box snapped to whole cells (≤ 30 m past the far chunk edge at the back)
gx, gz = np.meshgrid(X0 + np.arange(nx) * S, Z0 + np.arange(nz) * S)
H = (dem(gx, gz) - ORIGIN_ELEV).astype(np.float32)
H[H <= WL + 0.6] = WL - 2.0
# r14: lake / pond water from Sentinel-2 2024-08-12 (MNDWI > 0 or SCL water, ≥ half of the 30 m cell) goes under the lake
# too — the DSM leaves 1–3 m dyke/bank bits above WL that drew as dark saw-tooth islands in the east lake (S2 sees water)
_S2F = os.environ.get('FACE_S2', os.path.join(HERE, '..', '..', 's2big.npz'))
if _S2F != '0' and os.path.exists(_S2F):
    _Sb = np.load(_S2F); _w = (((_Sb['green'] - _Sb['swir16']) / (_Sb['green'] + _Sb['swir16'] + 1e-6) > 0) | (_Sb['scl'] == 6)).astype(np.float32)
    _fi = (gz - float(_Sb['z0'])) / float(_Sb['st']) - 0.5; _fj = (gx - float(_Sb['x0'])) / float(_Sb['st']) - 0.5
    _in = (_fi > 0) & (_fi < _w.shape[0] - 1) & (_fj > 0) & (_fj < _w.shape[1] - 1)
    _wf = map_coordinates(_w, [_fi, _fj], order=1, mode='nearest')
    _sub = _in & (_wf > 0.5) & (H < WL + 6.0); H[_sub] = WL - 2.0; print('S2 water cells under the lake', int(_sub.sum()))
# r6: under the strip's own 8 m terrain (meta.terrain extent + 60 m) the face grid dives below the lake (no overlap)
SE = meta['extent']; H[(gx > SE['x0'] - 60) & (gx < SE['x1'] + 60) & (gz > SE['z0'] - 60) & (gz < SE['z1'] + 60)] = WL - 2.0
F = np.fromfile(os.path.join(OUT, 'far.bin'), np.float32).reshape(far['nz'], far['nx'])
fi = (gz - far['z0']) / far['step']; fj = (gx - far['x0']) / far['step']
Fb = map_coordinates(F, [fi, fj], order=1, mode='nearest').astype(np.float32)
ii, jj = np.meshgrid(np.arange(nz), np.arange(nx), indexing='ij'); d = np.minimum.reduce([ii, jj, nz - 1 - ii, nx - 1 - jj])
bw = np.clip(d / 6.0, 0, 1).astype(np.float32); H = Fb + (H - Fb) * bw
H.tofile(os.path.join(OUT, 'face.bin'))

# ---- r6: 12.5 m baked colour, land cover from ESA WorldCover 2021 (10 m, CC BY 4.0) ----
# r4/r5 coloured the plain and the slopes by elevation only → a flat olive band in front of a pale, uniform range. The
# summer stills show a farmland/village band (white houses, field strips) and a dark teal forested range with bright
# grass/rock faces. WorldCover classes now drive the palette: 10 tree → dark teal, 30 grass → pale sage (sunlit faces),
# 40 crop → per-field strip tones, 50 built-up → pale grey roofs with dark gaps, 60 bare → pale stone. Tones 【估】 from
# the reference stills (colours only, no pixels). WorldCover crop: assets/saltlake/landcover/run_wc_face.py.
WC = os.path.abspath(os.path.join(RAW, '..', 'landcover'))
wc = np.load(os.path.join(WC, 'wc_face.npy')); wco = json.load(open(os.path.join(WC, 'wc_face_a.json')))['origin']; WDEG = 1 / 12000
T = float(os.environ.get('FACE_T', 12.5)); tx = int(round((X1 - X0) / T)); tz = int(round((Z1 - Z0) / T))
cx, cz = np.meshgrid(X0 + (np.arange(tx) + 0.5) * T, Z0 + (np.arange(tz) + 0.5) * T)
h = dem(cx, cz).astype(np.float64); e = h - ORIGIN_ELEV - WL
def wcs(x, z):   # nearest WorldCover class at local x/z (0 outside the crop)
    lon = LON0 + x / MX; lat = LAT0 - z / MY
    c = np.floor((lon - wco[0]) / WDEG).astype(int); r = np.floor((wco[1] - lat) / WDEG).astype(int)
    ok = (r >= 0) & (r < wc.shape[0]) & (c >= 0) & (c < wc.shape[1])
    out = np.zeros(x.shape, np.uint8); out[ok] = wc[r[ok], c[ok]]; return out
cls = wcs(cx, cz)
frac = lambda k, sg: gaussian_filter((cls == k).astype(np.float32), sg)
fT, fG, fC, fB, fBa = frac(10, 0.8), frac(30, 0.8), frac(40, 0.8), frac(50, 0.6), frac(60, 0.8)
gzz, gxx = np.gradient(gaussian_filter(h, 0.7 * 25 / T), T)
nrm = np.stack([-gxx, np.ones_like(h), -gzz], -1); nrm /= np.linalg.norm(nrm, axis=-1, keepdims=True)
slope = 1 - nrm[..., 1]
k = 25 / T
c1 = h - gaussian_filter(h, 2.0 * k); c2 = h - gaussian_filter(h, 8.0 * k); c3 = h - gaussian_filter(h, 20.0 * k)
cv = 0.25 * c1 + 0.35 * c2 + 0.5 * c3 * 0.6
lin = lambda hx: np.array([((int(hx[i:i + 2], 16) / 255) / 12.92 if int(hx[i:i + 2], 16) / 255 <= 0.04045 else ((int(hx[i:i + 2], 16) / 255 + 0.055) / 1.055) ** 2.4) for i in (1, 3, 5)])
cl = lambda a: np.clip(a, 0, 1)[..., None]
rng = np.random.default_rng(6)
# cropland: strip fields ≈ 40 × 160 m, axis rotated per 600 m block (the plain's field grain follows the canals) 【估】
FC = [lin(c) for c in ('#55663c', '#4b6a36', '#6c7446', '#7c7a50', '#5e6b45', '#3f5e33', '#77705a')]
blk = (np.floor(cx / 600).astype(np.int64) * 7919 + np.floor(cz / 600).astype(np.int64) * 104729)
ang = ((blk * 2654435761) % 1000) / 1000 * 0.6 - 0.3 + np.where((blk % 2) == 0, 0, np.pi / 2)
u = cx * np.cos(ang) + cz * np.sin(ang); v = -cx * np.sin(ang) + cz * np.cos(ang)
fid = (np.floor(u / 40).astype(np.int64) * 73856093) ^ (np.floor(v / 160).astype(np.int64) * 19349663) ^ blk
crop = np.stack(FC)[(np.abs(fid) % len(FC))]
crop = crop * (0.9 + 0.2 * ((np.abs(fid * 31) % 97) / 97))[..., None]
# built-up: pale roofs / walls with dark lanes (texel noise), 【估】
bn = rng.random(cx.shape)
built = np.where((bn > 0.45)[..., None], lin('#c9c8c2'), np.where((bn > 0.2)[..., None], lin('#8f8d86'), lin('#4a4a44')))
cTree, cGrass, cGrassHi, cBare, cWater = lin('#173230'), lin('#2c4a47'), lin('#8ea89f'), lin('#a3a291'), lin('#3d5a5a')   # r6 pass 3: teal, not sage
cRidge, cGully = lin('#b9c6b2'), lin('#132a28')
# r6 pass 2: the stills show a dark teal range whose pale faces are the low spurs / fans; grass brightens on steep low slopes only
low = np.clip((700 - e) / 400, 0, 1)
grass = cGrass + (cGrassHi - cGrass) * cl((slope - 0.18) * 2.5 * low)
C = (fT[..., None] * cTree + fG[..., None] * grass + fC[..., None] * crop + fB[..., None] * built + fBa[..., None] * cBare)
wsum = (fT + fG + fC + fB + fBa)[..., None]
C = np.where(wsum > 0.05, C / np.maximum(wsum, 1e-3), lin('#55663c'))
C = np.where((cls == 80)[..., None] & (e < 30)[..., None], cWater, C)
w = cl((e - 120) / 200)
C = C + (cRidge - C) * cl(cv / 24) * 0.6 * w * (0.35 + 0.65 * low)[..., None]
gw = cl(-cv / 24) * w
# look-3: gully darkening halved (0.45 → 0.225): the app now darkens gullies by their own sky-view factor (saltlake.js horizon
# maps, ambient only), so the bake keeps only half as occlusion-in-colour (BF3). The r6 two-sided hillshade (a fixed light baked
# into the albedo, ×(−0.4…1.84) on facets) is removed — it was the pale-flank / dark-gully stripe pattern on the range at noon
# (work/look-3/RESEARCH.md); the live sun + per-pixel horizon shadow light the range instead.
C = C + (cGully - C) * gw * 0.7; C = C * (1 - cl(-cv / 35) * 0.225 * w)
# ---- r14: lowland colour from Sentinel-2 L2A 2024-08-12 (10 m, sampled at 20 m; contains modified Copernicus Sentinel
# data 2024). The WorldCover palette painted the lake shores as a teal 'water' band and the south-shore plain as uniform olive
# strips; the summer stills (and S2) show a pale beige shore / salt-flat band, villages and a mixed field mosaic there.
# Below ~110 m above the lake the bake takes the S2 colour (BOA reflectance → linear, scaled so its median luminance
# matches the palette's lowland median), fading back to the hand-tuned range palette by 190 m. FACE_S2=0 → r13 bake.
S2F = os.environ.get('FACE_S2', os.path.join(HERE, '..', '..', 's2big.npz'))
if S2F != '0' and os.path.exists(S2F):
    from scipy.ndimage import map_coordinates as mc
    Sb = np.load(S2F); sx0, sz0, sst = float(Sb['x0']), float(Sb['z0']), float(Sb['st'])
    fi_ = (cz - sz0) / sst - 0.5; fj_ = (cx - sx0) / sst - 0.5
    ok = (fi_ > 2) & (fi_ < Sb['red'].shape[0] - 3) & (fj_ > 2) & (fj_ < Sb['red'].shape[1] - 3)
    S2C = np.stack([mc(Sb[b], [fi_, fj_], order=1, mode='nearest') for b in ('red', 'green', 'blue')], -1) / 10000.0
    lum = lambda a: a[..., 0] * 0.2126 + a[..., 1] * 0.7152 + a[..., 2] * 0.0722
    wS = np.clip((190 - e) / 80, 0, 1) * ok * np.clip(np.minimum.reduce([fi_ - 2, fj_ - 2, Sb['red'].shape[0] - 3 - fi_, Sb['red'].shape[1] - 3 - fj_]) / 40, 0, 1)
    sel = (wS > 0.99) & (e > 1.0)
    k = float(np.median(lum(C)[sel]) / max(np.median(lum(S2C)[sel]), 1e-4)) if sel.any() else 1.0
    S2C = S2C * k; C = C + (S2C - C) * wS[..., None]
    print('S2 lowland blend: scale %.2f, texels %.1f %%' % (k, 100 * float((wS > 0.5).mean())))
srgb = np.where(C <= 0.0031308, C * 12.92, 1.055 * np.power(np.clip(C, 0, None), 1 / 2.4) - 0.055)
Image.fromarray((np.clip(srgb, 0, 1) * 255 + 0.5).astype(np.uint8)).save(os.path.join(OUT, 'tex', 'face_col.jpg'), quality=86)

# ---- r6: village / town buildings (instances) from WorldCover built-up, visible side of the range only ----
# one house per 30 m cell whose built-up fraction ≥ 0.3; footprint 9–16 × 8–13 m, 2–4 storeys; 4 % 6–18-storey slabs
# where the cell is ≥ 85 % built (解州 / 盐湖 south-shore towns) — all sizes 【估】 (no height data for the plain)
G = 30.0; gxn = int((X1 - X0) / G); gzn = int((Z1 - Z0) / G)
bx, bz = np.meshgrid(X0 + (np.arange(gxn) + 0.5) * G, Z0 + (np.arange(gzn) + 0.5) * G)
bsub = np.zeros(bx.shape)
for oy in (-11, -4, 4, 11):
    for ox in (-11, -4, 4, 11): bsub += (wcs(bx + ox, bz + oy) == 50)
bf = bsub / 16
by = dem(bx, bz) - ORIGIN_ELEV
# visibility from above the causeway (local 1400, WL+60, 2600): march the DEM along the ray, 40 samples
ox_, oy_, oz_ = 1400.0, WL + 60.0, 2600.0
vis = np.ones(bx.shape, bool)
for t in np.linspace(0.05, 0.97, 40):
    px = ox_ + (bx - ox_) * t; pz = oz_ + (bz - oz_) * t; py = oy_ + (by + 8 - oy_) * t
    vis &= dem(px, pz) - ORIGIN_ELEV < py
inS = (bx > SE['x0'] - 60) & (bx < SE['x1'] + 60) & (bz > SE['z0'] - 60) & (bz < SE['z1'] + 60)   # the strip has its own buildings
sel = (bf >= 0.3) & vis & (by - WL < 400) & ~inS
n = int(sel.sum()); jx = rng.uniform(-6, 6, n); jz = rng.uniform(-6, 6, n)
W_ = rng.uniform(9, 16, n); D_ = rng.uniform(8, 13, n); H_ = rng.choice([6.5, 9.5, 12.5], n, p=[0.45, 0.4, 0.15])
tall = (bf[sel] >= 0.85) & (rng.random(n) < 0.04); H_[tall] = rng.uniform(18, 54, tall.sum()); W_[tall] = rng.uniform(30, 60, tall.sum()); D_[tall] = 14
rot = (np.round(rng.uniform(0, 1, n)) * 0.0 + ang[0, 0] * 0) + rng.normal(0, 0.08, n) + 0.33
inst = np.stack([bx[sel] + jx, by[sel] - 0.5, bz[sel] + jz, W_, D_, H_, rot], 1).astype(np.float32)
inst.tofile(os.path.join(OUT, 'villages.bin'))
# ---- r6: wind turbines on the 中条山 crest (OpenStreetMap, ODbL: assets/saltlake/osm/wind_turbines_overpass.json) ----
wt = json.load(open(os.path.join(RAW, '..', 'osm', 'wind_turbines_overpass.json')))['elements']
tw = []
for el in wt:
    x = (el['lon'] - LON0) * MX; z = (LAT0 - el['lat']) * MY
    if X0 - 6000 < x < X1 + 6000 and Z0 - 2000 < z < Z1: tw.append([round(x, 1), round(float(dem(np.array([x]), np.array([z]))[0] - ORIGIN_ELEV), 1), round(z, 1)])
json.dump({'t': tw, 'hub': 80, 'rotor': 41, 'note': 'positions © OpenStreetMap contributors (ODbL); hub height / rotor radius 【估】 (typical 2 MW class)'},
          open(os.path.join(OUT, 'turbines.json'), 'w'))
print('villages', n, 'tall', int(tall.sum()), 'turbines', len(tw))

json.dump(dict(nx=nx, nz=nz, step=S, x0=round(X0, 2), z0=round(Z0, 2), x1=round(X1, 2), z1=round(Z1, 2), file='face.bin',
               tex='tex/face_col.jpg', far_rows=[R0, R1], far_cols=[C0, C1],
               note='produced using Copernicus WorldDEM-30 © DLR e.V. 2010-2014 and © Airbus Defence and Space GmbH 2014-2018 provided under COPERNICUS by the European Union and ESA; all rights reserved'),
          open(os.path.join(OUT, 'face.json'), 'w'), indent=1)
print('face', nx, nz, 'T', T, 'max %.0f' % H.max(), 'tex', tx, tz)
