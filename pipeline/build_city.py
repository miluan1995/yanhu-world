#!/usr/bin/env python3
"""网上运城 city-1/2 · 盐湖区城区底座 (terrain + every building footprint), tiled glTF for streaming (city.js).

  python3 pipeline/build_city.py SRC_DIR        (pipeline/city/build.sh runs it in row groups + gltfpack)

SRC_DIR = the city source pack made by pipeline/city/prep_city_src.py (GitHub Release asset `city-src-v2`, fetched and
cached by the Pages / shots workflows; nothing of it is committed):
  dem.npy + dem.json            Copernicus GLO-30 DSM crop
  wc.npy + wc_meta.json         ESA WorldCover 2021 v200 crop (CC BY 4.0)
  osm_city.json                 OSM roads/landuse/water/buildings (ODbL)
  buildings_city.json           merged footprints (OSM ▸ 3D-GloBFP ▸ CMAB), per-building source/confidence, OSM levels
Repo inputs (seams): app/public/data/terrain.bin (+world.json), saltlake/far.bin (+far.json), saltlake/face.bin
(+face.json), saltlake/terrain.bin (+meta.json); tools/facades/gen_facades.py (facade styles / palettes).
Output (not committed, .gitignore): app/public/data/city/manifest.json, t_<r>_<c>_l{0,1}.glb, lod2*.glb

Frame: same as build_world.py — origin 运城钟楼 110.99099E 35.01529N, x east m, z south m, y up relative to 362.75 m.
Tiles are aligned to the far backdrop's 3.2 km chunk grid (far.json) and to the GLO-30 face grid's 1.6 km chunks
(face.json): rows 0–7 = far chunk rows 0–3 × cols 9–12 (city-1, 12.8 × 12.8 km); city-2 adds rows 8–9 (z 1183…4383,
inside the face box) wherever a tile has land or buildings, so the city meets the 盐池 north shore. saltlake.js skips
the far chunks and face chunks listed in the manifest (far_hole / face_hole).
city-2: walls and roofs follow the r12/r13 rules — facade style / shop row / wall colour from gen_facades.py, OSM
building:levels × style floor height, roofs by roofs.js roofKind (硬山 / 悬山 grey tile with aRoof = 1, flat + parapet),
entrance canopies on road-facing shop edges. Vertex streams (gltfpack keeps TEXCOORD_n, drops custom attributes):
  walls  uv1 = (v at the roof line, seed/997), uv2 = (style + 16·shop, metres per facade v)  → aAge, aFac (city-6: was 8·shop)
  roofs  uv1 = (v roof, seed/997), uv2 = (aRoof kind, aRoof u), uv3 = (aRoof v, 0)          → aAge, aRoof
LOD1/LOD2 colours are the LOD0 materials' mean albedo (facade atlas ≈ 0.6 × wall colour, roofMat plaster × #b8b4ac),
so the near tiles no longer read darker/browner than the far boxes.
"""
import json, math, os, sys, struct, importlib.util, hashlib
import numpy as np
import mapbox_earcut
from PIL import Image, ImageDraw, ImageFilter
from shapely.geometry import Polygon

SRC = sys.argv[1] if len(sys.argv) > 1 else '.'
HERE = os.path.dirname(os.path.abspath(__file__))
DATA = os.path.abspath(os.path.join(HERE, '..', 'app', 'public', 'data'))
OUT = os.environ.get('CITY_OUT') or os.path.join(DATA, 'city'); os.makedirs(OUT, exist_ok=True)
ONLY = os.environ.get('ONLY')  # debug: "r,c"
ROWS = [int(v) for v in os.environ['ROWS'].split(',')] if os.environ.get('ROWS') else None

LON0, LAT0, ORIGIN_ELEV = 110.99099, 35.01529, 362.75
MX = math.cos(math.radians(LAT0)) * 111320.0
MY = 110574.0 + (111694.0 - 110574.0) * math.sin(math.radians(LAT0)) ** 2
xz2ll = lambda x, z: (LON0 + x / MX, LAT0 - z / MY)
far = json.load(open(os.path.join(DATA, 'saltlake/far.json')))
face = json.load(open(os.path.join(DATA, 'saltlake/face.json')))
slm = json.load(open(os.path.join(DATA, 'saltlake/meta.json')))
WL = slm['water_level']
CH_M = 32 * far['step']                       # 3200 m far chunk
CROWS, CCOLS = (0, 4), (9, 13)
X0 = far['x0'] + CCOLS[0] * CH_M; X1 = far['x0'] + CCOLS[1] * CH_M
Z0 = far['z0'] + CROWS[0] * CH_M; ZF = far['z0'] + CROWS[1] * CH_M     # ZF = 1183.18 = face.z0
TS = CH_M / 2                                  # 1600 m tile
NT = int(round((X1 - X0) / TS))                # 8 columns
NR = NT + 2                                    # city-2: + 2 rows south (inside the face box)
Z1 = Z0 + NR * TS
# the face grid (r14: 30 m) may be re-baked with other chunking: saltlake.js skips face chunks by a centre-in-city-tile test,
# so nothing here depends on its chunk grid; face_hole below is informational (1.6 km cells from face.x0 / z0 = 1183.18)
FC_OFF = int(round((X0 - face['x0']) / TS))
STEP = 12.5                                    # LOD0 terrain grid
NGX = int(round((X1 - X0) / STEP)) + 1; NGZ = int(round((Z1 - Z0) / STEP)) + 1
world = json.load(open(os.path.join(DATA, 'world.json')))
NORTH = (world['extent']['x0'], world['extent']['x1'], world['extent']['z0'], world['extent']['z1'])
SE = slm['extent']; STRIP = (SE['x0'], SE['x1'], SE['z0'], SE['z1'])
print('city extent x %.1f..%.1f z %.1f..%.1f, %d×%d tiles, grid %d×%d' % (X0, X1, Z0, Z1, NR, NT, NGZ, NGX))

# ---------------- DEM: GLO-30 → bare-ground approximation ----------------
dm = json.load(open(os.path.join(SRC, 'dem.json'))); dem = np.load(os.path.join(SRC, 'dem.npy')).astype(np.float32)
d = dm['deg']; dlon0, dlat0 = dm['lon0'], dm['lat0']
# GLO-30 is a DSM: roofs and tree crowns sit on it. Bare-ground approximation for the plain: 5×5 px (~130 m)
# minimum, then a 7×7 box blur. 【估】 (no open DTM at this resolution for China)
from numpy.lib.stride_tricks import sliding_window_view as swv
def minf(a, r):
    p = np.pad(a, r, mode='edge'); return swv(p, (2 * r + 1, 2 * r + 1)).min(axis=(2, 3))
def boxf(a, r):
    p = np.pad(a, r, mode='edge'); return swv(p, (2 * r + 1, 2 * r + 1)).mean(axis=(2, 3))
dtm = boxf(minf(dem, 2), 3)
def dem_at(lon, lat, A=None):
    A = dtm if A is None else A
    fx = (lon - dlon0) / d; fy = (dlat0 - lat) / d
    j0 = np.clip(np.floor(fx).astype(int), 0, A.shape[1] - 2); i0 = np.clip(np.floor(fy).astype(int), 0, A.shape[0] - 2)
    tx = np.clip(fx - j0, 0, 1); ty = np.clip(fy - i0, 0, 1)
    a = A[i0, j0] * (1 - tx) + A[i0, j0 + 1] * tx; b = A[i0 + 1, j0] * (1 - tx) + A[i0 + 1, j0 + 1] * tx
    return a * (1 - ty) + b * ty

gx = X0 + np.arange(NGX) * STEP; gz = Z0 + np.arange(NGZ) * STEP
GX, GZ = np.meshgrid(gx, gz)
lon, lat = xz2ll(GX, GZ)
H = dem_at(lon, lat) - ORIGIN_ELEV

# ---------------- buildings (needed for the tile set) ----------------
B = json.load(open(os.path.join(SRC, 'buildings_city.json')))
# city-4: r15 tower heights (pipeline/city/tower_heights.json, towers-r15b; ?CITY_TOWERS=0 off). Sets both h and lv (facade()
# re-derives h = lv × style floor). med-confidence 'uniform' / 'osm:building:levels' replace; low-confidence rules (band-*,
# listing, nearest-estate, low uniform) only raise: they apply when their height is above the city height, else the city
# height stays. Ids are checked by centroid (±3 m) so a rebuilt source pack cannot shift them onto other footprints.
TOWER_STATS = dict(r15_items=0, r15_replace=0, r15_raise=0, r15_kept=0, r15_nomatch=0)
_tf = os.path.join(HERE, 'city', 'tower_heights.json')
if os.environ.get('CITY_TOWERS', '1') == '1' and os.path.exists(_tf):
    _ov = json.load(open(_tf))['items']; _bi = {b['i']: b for b in B}; TOWER_STATS['r15_items'] = len(_ov)
    for _k, o in _ov.items():
        b = _bi.get(int(_k))
        if b is None or abs(o['x'] - b['x']) > 3 or abs(o['z'] - b['z']) > 3: TOWER_STATS['r15_nomatch'] += 1; continue
        if o['conf'] == 'med' and o['rule'] in ('uniform', 'osm:building:levels'):
            b['h0'] = b['h']; b['lv0'] = b.get('lv'); b['h'] = o['h']; b['lv'] = o['lv']; b['hs'] = 'r15:' + o['rule']; TOWER_STATS['r15_replace'] += 1
        elif o['h'] > b['h']:
            b['h0'] = b['h']; b['lv0'] = b.get('lv'); b['h'] = o['h']; b['lv'] = o['lv']; b['hs'] = 'r15:' + o['rule']; TOWER_STATS['r15_raise'] += 1
        else: TOWER_STATS['r15_kept'] += 1
print('r15 towers', TOWER_STATS)
# city-12 (v0.24): photo facades (pipeline/city/photo_facades.json, 豆包 G/H-group photos, local reference only): per-estate wall
# colour for the towers of 10 named estates, class palettes (school / hospital / mall / civic / industrial) and 彩钢 roof
# colours replace the v0.19 【估】 ones. Ids are centroid-checked (±3 m) like the r15 heights. CITY_PHOTOFAC=0 → v0.23 colours.
PHOTO_STATS = dict(est_items=0, est_ok=0, est_nomatch=0)
PHOTO_EST, PHOTO_STEEL = {}, None
_pf = os.path.join(HERE, 'city', 'photo_facades.json')
if os.environ.get('CITY_PHOTOFAC', '1') == '1' and os.path.exists(_pf):
    _pd = json.load(open(_pf)); _bi = {b['i']: b for b in B}
    for e in _pd['estates']:
        for i, x, z in e['ids']:
            PHOTO_STATS['est_items'] += 1; b = _bi.get(i)
            if b is None or abs(x - b['x']) > 3 or abs(z - b['z']) > 3: PHOTO_STATS['est_nomatch'] += 1; continue
            PHOTO_EST[i] = e['color']; PHOTO_STATS['est_ok'] += 1
    PHOTO_CLS = _pd['classes']; PHOTO_STEEL = _pd['steel']
else: PHOTO_CLS = {}
print('photo facades', PHOTO_STATS, 'classes', sorted(PHOTO_CLS))
# city-zone-1 Z0 + Z2 (CITY_ZONE=1 only): zones per building (computed once, reused for zones.json), then active-area buildings
# are cut back off the carriageway + clearance or dropped (tools/city/zones.py z2), then turned onto their zone axis (z3).
# Unset → nothing here runs, B as main.
Z2S = Z3S = G1S = G2C = G2S = None; G1P = []; G2AREA = None
if os.environ.get('CITY_ZONE') == '1':
    _zs0 = importlib.util.spec_from_file_location('zones', os.path.join(HERE, '..', 'tools', 'city', 'zones.py'))
    _ZM0 = importlib.util.module_from_spec(_zs0); _zs0.loader.exec_module(_ZM0)
    _osm0 = json.load(open(os.path.join(SRC, 'osm_city.json')))
    _Z = _ZM0.zones(B, _osm0)
    B, Z2S = _ZM0.z2(B, _osm0['roads'], _Z['by_id'])
    print('zone Z2', Z2S)
    B, Z3S = _ZM0.z3(B, _osm0['roads'], _Z['by_id'], _Z['blocks'])   # Z3: turn onto the zone axis (≤ 15°, active area only)
    print('zone Z3', Z3S)
    B, G2C = _ZM0.g2_clean(B)   # G2: drop the < 6 cm footprint edges walls() would leave open (sky slits), whole zone set
    B, G2S = _ZM0.g2_seal(B, _osm0['roads'], _Z['by_id'])   # G2: close < 2 m neighbour gaps (active area)
    print('zone G2 clean', G2C, 'seal', G2S, 'slits', _ZM0.g2_slit_pairs(B))
    G1P, G1S = _ZM0.g2_ground(B, _osm0, _Z['by_id'])   # G2: block ground plan, streets traced on the real map (active area only)
    G2AREA = _ZM0.AREA
    print('zone G2 ground', G1S); del _osm0
by_tile = {}
for b in B:
    tc = int((b['x'] - X0) // TS); tr = int((b['z'] - Z0) // TS)
    if 0 <= tc < NT and 0 <= tr < NR: by_tile.setdefault((tr, tc), []).append(b)

# ---------------- tile set: rows 0–7 all; rows 8–9 where there is land (DEM above the lake) or ≥ 25 buildings ----------------
in_rect = lambda x, z, r: (x >= r[0]) & (x <= r[1]) & (z >= r[2]) & (z <= r[3])
TILES = []
for r in range(NR):
    for c in range(NT):
        if r < 8: TILES.append((r, c)); continue
        sel = (GX >= X0 + c * TS) & (GX < X0 + (c + 1) * TS) & (GZ >= Z0 + r * TS) & (GZ < Z0 + (r + 1) * TS)
        sel &= ~in_rect(GX, GZ, NORTH) & ~in_rect(GX, GZ, STRIP)
        land = float(((H > WL + 1.5) & sel).sum()) / max(1, int(((GX >= X0 + c * TS) & (GX < X0 + (c + 1) * TS) & (GZ >= Z0 + r * TS) & (GZ < Z0 + (r + 1) * TS)).sum()))
        nb = len(by_tile.get((r, c), []))
        keep = nb >= 25 or land >= 0.35
        print('row %d col %d land %.2f buildings %d → %s' % (r, c, land, nb, 'city' if keep else 'face'))
        if keep: TILES.append((r, c))
TSET = set(TILES)
UNC = [(X0 + c * TS, X0 + (c + 1) * TS, Z0 + r * TS, Z0 + (r + 1) * TS) for r in range(NR) for c in range(NT) if (r, c) not in TSET]

# ---------------- seams: far backdrop (z < 1183), GLO-30 face (z ≥ 1183), north world + salt-lake strip (holes) ----------------
def grid_sampler(arr, nx, nz, x0, z0, st):
    A = arr.reshape(nz, nx)
    def f(x, z):
        fj = (x - x0) / st; fi = (z - z0) / st
        j0 = np.clip(np.floor(fj).astype(int), 0, nx - 2); i0 = np.clip(np.floor(fi).astype(int), 0, nz - 2)
        tx = np.clip(fj - j0, 0, 1); tz = np.clip(fi - i0, 0, 1)
        a = A[i0, j0] * (1 - tx) + A[i0, j0 + 1] * tx; b = A[i0 + 1, j0] * (1 - tx) + A[i0 + 1, j0 + 1] * tx
        return a * (1 - tz) + b * tz
    return f
FH = np.fromfile(os.path.join(DATA, 'saltlake', far['file']), np.float32)
far_at = grid_sampler(FH, far['nx'], far['nz'], far['x0'], far['z0'], far['step'])
face_at = grid_sampler(np.fromfile(os.path.join(DATA, 'saltlake', face['file']), np.float32), face['nx'], face['nz'], face['x0'], face['z0'], face['step'])
back_at = lambda x, z: np.where(z >= ZF, face_at(x, z), far_at(x, z))
T = world['terrain']
north_at = grid_sampler(np.fromfile(os.path.join(DATA, T['file']), np.float32), T['nx'], T['nz'], T['x0'], T['z0'], T['step'])
ST = slm['terrain']
strip_at = grid_sampler(np.fromfile(os.path.join(DATA, 'saltlake', ST['file']), np.float32), ST['nx'], ST['nz'], ST['x0'], ST['z0'], ST['step'])
# global bias: GLO-30 vs the existing grids (terrarium/SRTM) differ by a few metres → match the far grid's median (city-1 rows)
inside_n = in_rect(GX, GZ, NORTH)
cityrows = GZ < ZF
bias = float(np.median((far_at(GX, GZ) - H)[(~inside_n) & cityrows][::7]))
nb_ = float(np.median((north_at(GX, GZ) - H)[inside_n]))
print('bias vs far %.2f m, vs north world %.2f m' % (bias, nb_))
H = H + bias
# lake: like the face grid, everything at or below the brine level dives 2 m under the water sheet (no z-fight)
H[H <= WL + 0.6] = WL - 2.0
ss = lambda t: t * t * (3 - 2 * t)
BAND = 480.0
# distance to the nearest ground NOT drawn by the city tiles (outside the extent or an uncovered tile) → blend to backdrop
dout = np.minimum.reduce([GX - X0, X1 - GX, GZ - Z0, Z1 - GZ])
for (a0, a1, b0, b1) in UNC:
    dout = np.minimum(dout, np.hypot(np.maximum(np.maximum(a0 - GX, GX - a1), 0), np.maximum(np.maximum(b0 - GZ, GZ - b1), 0)))
w_bk = ss(np.clip(1 - dout / BAND, 0, 1))
H = H * (1 - w_bk) + back_at(GX, GZ) * w_bk
def hole_blend(H, R, at, off):
    ddx = np.maximum(np.maximum(R[0] - GX, GX - R[1]), 0); ddz = np.maximum(np.maximum(R[2] - GZ, GZ - R[3]), 0)
    dist = np.hypot(ddx, ddz)
    cx = np.clip(GX, R[0], R[1] - 6); cz = np.clip(GZ, R[2], R[3] - 6)
    w = ss(np.clip(1 - dist / 300.0, 0, 1))
    return H * (1 - w) + (at(cx, cz) - off * (dist == 0)) * w
# north world / strip: their own terrain wins inside their rect (our triangles are cut there)
H = hole_blend(H, NORTH, north_at, 0.3)
H = hole_blend(H, STRIP, strip_at, 0.3)
H = H.astype(np.float32)
print('terrain rel range %.1f..%.1f' % (H.min(), H.max()))
def h_at(x, z):
    fj = (x - X0) / STEP; fi = (z - Z0) / STEP
    j0 = np.clip(np.floor(fj).astype(int), 0, NGX - 2); i0 = np.clip(np.floor(fi).astype(int), 0, NGZ - 2)
    tx = np.clip(fj - j0, 0, 1); tz = np.clip(fi - i0, 0, 1)
    a = H[i0, j0] * (1 - tx) + H[i0, j0 + 1] * tx; b = H[i0 + 1, j0] * (1 - tx) + H[i0 + 1, j0 + 1] * tx
    return a * (1 - tz) + b * tz

# ---------------- ground colour: WorldCover + OSM landuse/water/roads, 3.125 m/px ----------------
PX = 4096; SC = PX / (X1 - X0); PZ = int(round((Z1 - Z0) * SC))
wcm = json.load(open(os.path.join(SRC, 'wc_meta.json'))); wc = np.load(os.path.join(SRC, 'wc.npy'))
pal = {10: (78, 96, 58), 20: (110, 112, 72), 30: (118, 124, 82), 40: (138, 128, 88), 50: (150, 146, 138),
       60: (170, 160, 140), 80: (88, 112, 118), 90: (96, 116, 92), 0: (150, 146, 138)}
lut = np.zeros((256, 3), np.uint8) + np.array(pal[50], np.uint8)
for k, v in pal.items(): lut[k] = v
px = X0 + (np.arange(PX) + 0.5) / SC; pz = Z0 + (np.arange(PZ) + 0.5) / SC
PXg, PZg = np.meshgrid(px, pz)
plon, plat = xz2ll(PXg, PZg)
wj = np.clip(((plon - wcm['lon0']) / wcm['deg']).astype(int), 0, wc.shape[1] - 1)
wi = np.clip(((wcm['lat_top'] - plat) / wcm['deg']).astype(int), 0, wc.shape[0] - 1)
rgb = lut[wc[wi, wj]]; del PXg, PZg, plon, plat, wi, wj
img = Image.fromarray(rgb).filter(ImageFilter.GaussianBlur(1.2))
noise = np.random.default_rng(7).normal(0, 5, (PZ, PX, 1)).astype(np.int16)
img = Image.fromarray(np.clip(np.asarray(img).astype(np.int16) + noise, 0, 255).astype(np.uint8))
dr = ImageDraw.Draw(img)
osm = json.load(open(os.path.join(SRC, 'osm_city.json')))
# city-zone-1 (CITY_ZONE=1 → app ?zone=1, tiles in data/city_z/): Z0 zones per building + Z1 dual-carriageway widths
# (tools/city/zones.py). Unset → ZW = {} and every line below behaves exactly as main.
ZONE = os.environ.get('CITY_ZONE') == '1'
ZW, ZONES = {}, None
if ZONE:
    _zs = importlib.util.spec_from_file_location('zones', os.path.join(HERE, '..', 'tools', 'city', 'zones.py'))
    ZM = importlib.util.module_from_spec(_zs); _zs.loader.exec_module(ZM)
    ZW = ZM.dual_widths(osm['roads'], ZM.pairs(osm['roads']))
    print('zone: dual carriageway ways', len(ZW))
tp = lambda lon, lat: (((lon - LON0) * MX - X0) * SC, (-(lat - LAT0) * MY - Z0) * SC)
LC = {'water': (70, 98, 108), 'grass': (96, 120, 70), 'park': (90, 116, 66), 'pitch': (120, 110, 90), 'playground': (130, 120, 100),
      'forest': (70, 92, 56), 'wood': (70, 92, 56), 'farmland': (112, 116, 74), 'orchard': (96, 112, 66), 'garden': (92, 116, 70),
      'cemetery': (110, 116, 90), 'parking': (120, 120, 118)}
for f in osm['landuse']:
    t = f['t']; k = t.get('natural') or t.get('leisure') or t.get('landuse') or t.get('amenity')
    col = LC.get(k)
    if col and len(f['p']) >= 3: dr.polygon([tp(*c) for c in f['p']], fill=col)
# city-zone-1 G1 (CITY_ZONE=1, active area only): the block ground plan is painted into the ground texture too (LOD1/LOD2 and
# the green parts read from the terrain; LOD0 gets the hard parts as paving sheets + the 小区 walls in street_build)
# G3: field tones from Esri z17 P1 samples (dark wheat green / mid green / yellow-green / bare tilled soil) 【估】
G1_PAINT = dict(farm_a=(46, 70, 36), farm_b=(78, 104, 50), farm_c=(112, 122, 66), farm_d=(132, 112, 84), farm_bund=(168, 152, 118),
                farm_track=(150, 134, 106), park_green=(70, 98, 52), res_green=(78, 104, 56), vil_yard=(152, 138, 116),
                com_paving=(166, 163, 156), civ_paving=(164, 161, 154), ind_cement=(160, 160, 156), res_apron=(170, 168, 162),
                res_parking=(104, 105, 107), int_road=(86, 87, 90), lane_conc=(172, 168, 158), civ_track=(150, 70, 56))
# G3 paint order: parts with footprint / green holes first (PIL fills the exterior only, so G2's order painted 宅间绿地 over),
# then the hole-free green / fields / bunds / tracks on top
G1_KINDS = ('com_paving', 'civ_paving', 'ind_cement', 'vil_yard', 'res_apron', 'res_parking', 'int_road', 'lane_conc', 'civ_track',
            'park_green', 'res_green', 'farm_a', 'farm_b', 'farm_c', 'farm_d', 'farm_bund', 'farm_track')
txz = lambda x, z: ((x - X0) * SC, (z - Z0) * SC)
G3_UNDER = dict(int_road='res_apron', res_parking='res_apron')   # G3 LOD0: asphalt is a vector sheet → paint the texture under it
                                                               # in the paving tone (no dark blur halo where mips bleed out)
def g2_paint(dr_, tf_, lod0=False, lw=1):
    for _kd in G1_KINDS:
        col0 = G1_PAINT[G3_UNDER.get(_kd, _kd)] if lod0 else G1_PAINT[_kd]
        for _p in G1P:
            _t = int(((_p['k'] * 2654435761) % 13) - 6) if _kd in ('com_paving', 'res_apron', 'vil_yard', 'civ_paving') else 0   # per-block tone ±6 【估】
            col_ = tuple(max(0, min(255, v + _t)) for v in col0)
            _g = _p['parts'].get(_kd)
            for _q in getattr(_g, 'geoms', [_g]) if _g is not None else []:
                if _q.geom_type == 'Polygon' and _q.area > 1:
                    dr_.polygon([tf_(*c) for c in _q.exterior.coords], fill=col_)
    for _p in G1P:   # G3: 小区 walls as a thin dark line (LOD1+ only show this; LOD0 has the 3D strip near the camera)
        for _f in _p['fence']: dr_.line([tf_(*c) for c in _f.coords], fill=(74, 70, 66), width=lw)
g2_paint(dr, txz)
for f in osm['water']:
    if len(f['p']) >= 3 and f['p'][0] == f['p'][-1]: dr.polygon([tp(*c) for c in f['p']], fill=LC['water'])
    elif f['t'].get('waterway'): dr.line([tp(*c) for c in f['p']], fill=LC['water'], width=max(1, int(6 * SC)))
WIDTH = dict(motorway=26, trunk=24, primary=20, secondary=16, tertiary=12, primary_link=8, secondary_link=8, trunk_link=8, motorway_link=8,
             tertiary_link=7, residential=7, unclassified=7, living_street=6, service=5, pedestrian=10, footway=3, path=2.5, steps=3, cycleway=3, track=4)
roads = []
for ri, r in enumerate(osm['roads']):
    t = r['t']; c = t.get('highway'); w = WIDTH.get(c)
    if t.get('railway') in ('rail',): c, w = 'rail', 5
    if not w: continue
    if t.get('lanes') and c in ('primary', 'secondary', 'tertiary', 'trunk'):
        try: w = max(w * 0.5, int(t['lanes']) * 3.5 * (1 if t.get('oneway') == 'yes' else 2) + 2)
        except ValueError: pass
    if ri in ZW:   # city-zone-1 Z1: one-way width per carriageway, inside the active area only (zone_rules.json 'active')
        for q_, ins in ZM.pieces(r['p']): roads.append((ZW[ri]['w'] if ins else w, c, [tp(*q) for q in q_]))
        continue
    roads.append((w, c, [tp(*q) for q in r['p']]))
roads.sort(key=lambda r: r[0])
SOFT = {'footway', 'path', 'steps', 'pedestrian', 'track', 'cycleway'}
for w, c, p in roads:
    if c not in SOFT and c != 'rail': dr.line(p, fill=(158, 154, 146), width=max(1, int((w + 6) * SC)), joint='curve')
for w, c, p in roads:
    col = (150, 144, 132) if c in SOFT else (96, 90, 84) if c == 'rail' else (52, 54, 56)
    dr.line(p, fill=col, width=max(1, int(w * SC)), joint='curve')
ground = np.asarray(img)
print('ground', ground.shape, 'roads', len(roads))
# city-5 · colour continuity at the north-world seam (CITY_SEAM=0 off): within SEAM_B m outside the north rect the tile
# ground keeps its own detail (roads, land cover edges) but takes the north world's low-frequency colour — the north
# ground.jpg sampled at the nearest point inside its rect (edge-clamped), both blurred to ~40 m — fading to the city's own
# palette over the band. The two were built from different palettes (north: tan built-up, city: grey WorldCover 50), which
# read as a hard edge where the hole meets the tiles.
SEAM_B = 220.0
if os.environ.get('CITY_SEAM', '1') == '1':
    NGd = world['ground']; ng = Image.open(os.path.join(DATA, NGd['file'])).convert('RGB')
    gw, gh = max(8, ng.width // 8), max(8, ng.height // 8)   # ≈ 8 m / px
    ngs = np.asarray(ng.resize((gw, gh), Image.BILINEAR).filter(ImageFilter.GaussianBlur(6))).astype(np.float32)
    bx0, bx1, bz0, bz1 = NORTH[0] - SEAM_B, NORTH[1] + SEAM_B, NORTH[2] - SEAM_B, NORTH[3] + SEAM_B
    j0 = max(0, int((bx0 - X0) * SC)); j1 = min(PX, int((bx1 - X0) * SC) + 1); i0 = max(0, int((bz0 - Z0) * SC)); i1 = min(PZ, int((bz1 - Z0) * SC) + 1)
    if j1 > j0 and i1 > i0:
        sub = ground[i0:i1, j0:j1].astype(np.float32)
        low = np.asarray(Image.fromarray(ground[i0:i1, j0:j1]).filter(ImageFilter.GaussianBlur(40.0 * SC / 2.5))).astype(np.float32)
        XX, ZZ = np.meshgrid(px[j0:j1], pz[i0:i1])
        cx = np.clip(XX, NORTH[0] + 4, NORTH[1] - 4); cz = np.clip(ZZ, NORTH[2] + 4, NORTH[3] - 4)
        uj = np.clip(((cx - NGd['x0']) / (NGd['x1'] - NGd['x0']) * gw).astype(int), 0, gw - 1)
        ui = np.clip(((cz - NGd['z0']) / (NGd['z1'] - NGd['z0']) * gh).astype(int), 0, gh - 1)
        nlow = ngs[ui, uj]
        dd = np.hypot(np.maximum(np.maximum(NORTH[0] - XX, XX - NORTH[1]), 0), np.maximum(np.maximum(NORTH[2] - ZZ, ZZ - NORTH[3]), 0))
        wgt = ss(np.clip(1 - dd / SEAM_B, 0, 1))[..., None]
        out = np.clip(sub + (nlow - low) * wgt, 0, 255).astype(np.uint8)
        if os.environ.get('CITY_SEAMDUMP'):   # debug: before | after crops of the band
            Image.fromarray(np.concatenate([sub.astype(np.uint8), out], 1)).save(os.environ['CITY_SEAMDUMP'])
        ground = ground.copy(); ground[i0:i1, j0:j1] = out
        print('seam blend: %d x %d px, mean shift %s' % (j1 - j0, i1 - i0, np.round(((nlow - low) * wgt).reshape(-1, 3).mean(0), 1).tolist()))
GBLUR = np.asarray(Image.fromarray(ground).filter(ImageFilter.BoxBlur(3))).astype(np.float32) / 255.0
if G1P and G2AREA is not None:   # city-zone-1 G2: LOD2 (50 m vertex colour) reads the block ground as its 50 m mean inside the active area
    _gb = np.asarray(Image.fromarray(ground).filter(ImageFilter.BoxBlur(3))).astype(np.float32) / 255.0   # G3: ~10 m (was 25 m: the strip fields averaged away)
    _ax0, _az0, _ax1, _az1 = G2AREA.bounds
    _jj = slice(max(0, int((_ax0 - 60 - X0) * SC)), min(PX, int((_ax1 + 60 - X0) * SC) + 1)); _ii = slice(max(0, int((_az0 - 60 - Z0) * SC)), min(PZ, int((_az1 + 60 - Z0) * SC) + 1))
    GBLUR = GBLUR.copy(); GBLUR[_ii, _jj] = _gb[_ii, _jj]; del _gb


# ---------------- buildings: r12 facade styles + r13 roofs (rules from tools/facades/gen_facades.py / app/src/roofs.js) ----------------
_spec = importlib.util.spec_from_file_location('gen_facades', os.path.join(HERE, '..', 'tools', 'facades', 'gen_facades.py'))
GF = importlib.util.module_from_spec(_spec); _spec.loader.exec_module(GF)
STY = GF.STY
GH = {0: 4.2, 1: 4.2, 2: 4.5, 3: 4.2, 4: 4.5, 5: 4.0, 7: 5.0}          # ground-floor (底商) height per style, main.js r13 【估】
srgb2lin = lambda c: np.where(np.asarray(c) <= 0.04045, np.asarray(c) / 12.92, ((np.asarray(c) + 0.055) / 1.055) ** 2.4)
hexlin = lambda h: tuple(float(v) for v in srgb2lin(np.array([int(h[1:3], 16), int(h[3:5], 16), int(h[5:7], 16)]) / 255.0))
TINT = [0xf2eee6, 0xe6ded0, 0xf4f1ec, 0xdcd6cc, 0xe9e2d6, 0xd7d9da]
tintl = [hexlin('#%06x' % c) for c in TINT]
RC = {k: hexlin(v) for k, v in dict(tile='#5d6163', ridge='#44484a', cap='#b9b6ae', canopy='#d7d8d6', canopyRed='#9e3a32',
                                     steel='#6f8aa3', glassN='#3d4a55').items()}   # city-6: 彩钢 blue-grey steel roof, north-light glazing 【估】
# LOD1/LOD2 albedo = LOD0 material mean (city-1 near tiles read darker/browner than the LOD2 boxes):
#   walls: facade atlas ≈ 0.6 × wall colour (glass/frames/sign bands) 【估】; flat roofs: tint × roofMat colour #b8b4ac ×
#   plastered_wall_02 mean (linear .494/.441/.367, measured from app/public/tex) ; tile roofs: #5d6163 × 0.86 (shader mid tone)
ROOFMUL = tuple(a * b for a, b in zip(hexlin('#b8b4ac'), (0.494, 0.441, 0.367)))
WALLMUL = 0.6
# roads (OSM, xz) on a 100 m grid → nearest road for style / shop rules (gen_facades.py nearest())
WIDTH = dict(motorway=26, trunk=24, primary=20, secondary=16, tertiary=12, primary_link=8, secondary_link=8, trunk_link=8, motorway_link=8,
             tertiary_link=7, residential=7, unclassified=7, living_street=6, service=5, pedestrian=10, footway=3, path=2.5, steps=3, cycleway=3, track=4)
_osm = json.load(open(os.path.join(SRC, 'osm_city.json')))
RG = 100.0; rgrid = {}
for r in _osm['roads']:
    cls = r['t'].get('highway')
    if cls in (None, 'footway', 'path', 'steps', 'service', 'track', 'cycleway'): continue
    rr = dict(n=r['t'].get('name', ''), c=cls, w=WIDTH.get(cls, 7))
    pts = [((lo - LON0) * MX, -(la - LAT0) * MY) for lo, la in r['p']]
    for a, b in zip(pts, pts[1:]):
        for gxx in range(int(min(a[0], b[0]) // RG) - 1, int(max(a[0], b[0]) // RG) + 2):
            for gzz in range(int(min(a[1], b[1]) // RG) - 1, int(max(a[1], b[1]) // RG) + 2):
                rgrid.setdefault((gxx, gzz), []).append((a, b, rr))
def nearest(x, z):
    best = (1e9, None)
    for a, b, rr in rgrid.get((int(x // RG), int(z // RG)), []):
        dd = GF.seg_d(x, z, a, b) - rr['w'] / 2
        if dd < best[0]: best = (dd, rr)
    return best
# city-6 (v0.19) building classes: the large flat buildings read as untextured grey boxes with the residential bays —
# class per footprint from its own tag (OSM building=* / CMAB function), else its name, else the OSM landuse / amenity area
# its centroid falls in; only footprints >= CLS_MIN m² (a gatehouse in a school compound stays a house). ?CITY_CLS=0 off.
from shapely.strtree import STRtree
from shapely.geometry import Point
CLS_ON = os.environ.get('CITY_CLS', '1') != '0'; CLS_MIN = 400.0
FN_CLS = {'industrial': 'ind', 'Industry': 'ind', 'Industrial': 'ind', 'warehouse': 'ind', 'factory': 'ind', 'manufacture': 'ind',
          'school': 'sch', 'college': 'sch', 'university': 'sch', 'kindergarten': 'sch', 'hospital': 'hos', 'clinic': 'hos',
          'commercial': 'mall', 'retail': 'mall', 'supermarket': 'mall', 'train_station': 'mall', 'office': 'gov', 'government': 'gov', 'public': 'gov'}
LU_CLS = {'industrial': 'ind', 'school': 'sch', 'university': 'sch', 'college': 'sch', 'hospital': 'hos', 'commercial': 'mall', 'retail': 'mall'}
NAME_CLS = [('ind', ('厂', '工业', '仓储', '仓库', '物流', '车间')), ('sch', ('学校', '中学', '小学', '学院', '大学', '幼儿园', '教学楼')),
            ('hos', ('医院', '卫生院', '门诊')), ('mall', ('商场', '广场', '超市', '购物', '市场', '万达', '商城', '车站')),
            ('gov', ('政府', '人民法院', '检察院', '公安', '税务', '委员会', '局'))]
_lu_g, _lu_c = [], []
for f_ in _osm['landuse']:
    t_ = f_['t']; k_ = LU_CLS.get(t_.get('landuse')) or LU_CLS.get(t_.get('amenity'))
    if not k_ or len(f_['p']) < 4: continue
    try: g_ = Polygon([((lo - LON0) * MX, -(la - LAT0) * MY) for lo, la in f_['p']]).buffer(0)
    except Exception: continue
    if not g_.is_empty: _lu_g.append(g_); _lu_c.append(k_)
_lu_t = STRtree(_lu_g) if _lu_g else None
def bclass(b):
    if not CLS_ON or b['a'] < CLS_MIN: return None
    k = FN_CLS.get(b.get('fn') or '')
    if k: return k
    nm = b.get('name') or ''
    for k, keys in NAME_CLS:
        if any(w in nm for w in keys): return k
    if _lu_t is not None:
        pt = Point(b['x'], b['z'])
        for j in _lu_t.query(pt):
            if _lu_g[j].contains(pt): return _lu_c[j]
    if b.get('fn') in ('Business',) and b['a'] >= 3000 and b['h'] < 30: return 'mall'
    if b.get('fn') in ('Public service', 'Office') and b['a'] >= 1500: return 'gov'
    if (b.get('fn') or '') in ('', 'yes', 'roof') and b['a'] >= 2000 and b['h'] <= 13: return 'shed'   # 【估】 untagged large low span → factory / warehouse / market hall
    return None
# class → facade style (facades.js STYLES 8..12, atlas columns 8..12): (name, bay m, floor m, palette, roof) — all 【估】
# (no street photos of these classes yet): proportions from common PRC practice (6 m portal-frame bays, 3.6 m school /
# 3.9 m hospital storeys, 5 m mall storeys), colours = typical cladding / tile / stone tones
CLS_S = {'ind': 8, 'shed': 8, 'sch': 9, 'hos': 10, 'mall': 11, 'gov': 12}
CLS_STY = {
  8: ('industrial', 6.0, 6.0, [('#c3c8cc', '【估】 grey steel cladding'), ('#b9c6d1', '【估】 pale-blue cladding'), ('#d4d0c6', '【估】 cream panel')]),
  9: ('school', 3.6, 3.6, [('#ece7dc', '【估】 white tile'), ('#e6d8c4', '【估】 cream tile')]),
  10: ('hospital', 3.9, 3.9, [('#eeeeea', '【估】 white tile'), ('#e4e6e4', '【估】 light grey tile')]),
  11: ('mall', 6.0, 5.0, [('#c4c7c9', '【估】 aluminium panel'), ('#b7b2a8', '【估】 stone panel')]),
  12: ('civic', 3.9, 3.6, [('#d9d2c2', '【估】 beige stone'), ('#cfcac0', '【估】 grey stone')]),
}
for _c, _pal in PHOTO_CLS.items():   # city-12: photo class palettes (see PHOTO_EST above)
    _s = CLS_S[_c]; CLS_STY[_s] = CLS_STY[_s][:3] + ([(h, 'photo ' + n) for h, n in _pal],)
ROOF_SHAPE = {'gabled': 'g', 'flat': 'f', 'hipped': 'x', 'pyramidal': 'x', 'half-hipped': 'x', 'skillion': 'f', 'dome': 'n'}
SHOPCLS = ('primary', 'secondary', 'tertiary', 'trunk', 'residential', 'unclassified', 'pedestrian')

def facade(b):
    """gen_facades.py city rule → dict(s, shop, color, bay, floor, gH, h, rf, se)"""
    p = b['p']; n = len(p); h = b['h']; bid = 'C%d' % b['i']
    cx, cz = b['x'], b['z']; area = b['a']
    dd, road = 1e9, None
    for q in p[::max(1, n // 8)] + [[cx, cz]]:
        d2, r2 = nearest(q[0], q[1])
        if d2 < dd: dd, road = d2, r2
    name = (road or {}).get('n') or ''; cls = (road or {}).get('c') or ''
    core = math.hypot(cx, cz); u = GF.H(bid)
    if h < 4.6: s = 6
    elif h < 8.2: s = 5 if (core < 1000 or '凤凰' in name or '阜巷' in name) else 1
    elif h < 22:
        if area > 2500 and ('河东东街' in name or '解放路' in name or '红旗' in name) and dd < 30: s = 7
        elif core < 700 and h < 11 and dd < 25: s = 5
        else: s = 2 if u < 0.30 else (3 if u < 0.42 else 1)
    else: s = 7 if (area > 4000 and h < 40 and dd < 30 and ('河东东街' in name or '解放路' in name)) else 4
    st = STY[s]
    shop = 1 if (s in (5, 7)) or (s in (1, 2, 3, 4) and road is not None and dd < 8 and cls in SHOPCLS) else 0
    pal = st[3]; col = pal[int(GF.H(bid, 1) * len(pal)) % len(pal)][0]
    fl = st[2] or max(2.5, h); gH = GH.get(s, 4.2) if (shop and s != 6) else fl
    if b.get('lv') and st[2]: h = gH + (b['lv'] - 1) * fl if shop and s != 6 else b['lv'] * fl     # OSM building:levels wins
    rf = ROOF_SHAPE.get(b['roof'], '0') if b['roof'] not in ('gable', 'flat', 'flat_parapet', 'flat_ind') else '0'
    se = []
    if shop:
        for k in range(n):
            a, c2 = p[k], p[(k + 1) % n]
            if math.hypot(c2[0] - a[0], c2[1] - a[1]) < 3: continue
            d3, r3 = nearest((a[0] + c2[0]) / 2, (a[1] + c2[1]) / 2)
            if r3 is not None and d3 < 10: se.append(k)
    cls = bclass(b) if h >= 4.6 else None
    if cls:   # city-6: class facade, no shop row / canopies; OSM levels × class storey
        s = CLS_S[cls]; st = CLS_STY[s]; pal = st[3]; col = pal[int(GF.H(bid, 1) * len(pal)) % len(pal)][0]
        fl = st[2]; gH = fl; shop = 0; se = []
        if b.get('lv'): h = b['lv'] * fl
        return dict(s=s, shop=0, color=col, bay=st[1], floor=fl, gH=gH, h=h, rf=rf, se=se, cls=cls)
    if b['i'] in PHOTO_EST: col = PHOTO_EST[b['i']]   # city-12: estate wall colour from the 豆包 G-group photos
    return dict(s=s, shop=shop, color=col, bay=st[1], floor=fl, gH=gH, h=h, rf=rf, se=se, cls=None)

def obb(p):   # roofs.js obb(): minimum-area rectangle over the edge directions, u = long axis
    best = None; A = abs(sum(p[i][0] * p[(i + 1) % len(p)][1] - p[(i + 1) % len(p)][0] * p[i][1] for i in range(len(p)))) / 2
    P = np.array(p)
    for i in range(len(p)):
        a, b2 = p[i], p[(i + 1) % len(p)]; L = math.hypot(b2[0] - a[0], b2[1] - a[1])
        if L < 0.5: continue
        ux, uz = (b2[0] - a[0]) / L, (b2[1] - a[1]) / L
        s_ = P[:, 0] * ux + P[:, 1] * uz; t_ = -P[:, 0] * uz + P[:, 1] * ux
        ar = (s_.max() - s_.min()) * (t_.max() - t_.min())
        if best is None or ar < best['ar']:
            sc, tc = (s_.min() + s_.max()) / 2, (t_.min() + t_.max()) / 2
            best = dict(ar=ar, cx=sc * ux - tc * uz, cz=sc * uz + tc * ux, u=(ux, uz), hu=(s_.max() - s_.min()) / 2, hv=(t_.max() - t_.min()) / 2)
    if best is None: return None
    if best['hu'] < best['hv']: ux, uz = best['u']; best['u'] = (-uz, ux); best['hu'], best['hv'] = best['hv'], best['hu']
    best['fill'] = A / (best['ar'] or 1); return best

def hsh(i, k):   # roofs.js H()
    x = math.sin(i * 12.9898 + k * 78.233) * 43758.5453; return x - math.floor(x)

def roof_kind(fac, h, i, o):   # roofs.js roofKind()
    if fac['rf'] != '0': return fac['rf']
    s = fac['s']
    if fac.get('cls') in ('ind', 'shed'):   # city-6: north-light sawtooth on compact large sheds, else low-pitch corrugated steel
        if o and o['fill'] >= 0.85 and o['hv'] >= 6 and o['hu'] >= 12 and h <= 18 and hsh(i, 5) < 0.5: return 's'
        return 'k'
    if fac.get('cls'): return 'f'
    if not o or o['fill'] < 0.82 or o['hv'] > 9 or o['hu'] > 40: return 'n' if h < 4 else 'f'
    if s == 6: return 'g' if hsh(i, 3) < 0.55 else 'x'
    if s == 5 and h < 8.2 and o['hv'] < 7.5: return 'g' if hsh(i, 3) < 0.6 else ('x' if hsh(i, 4) < 0.5 else 'f')
    return 'n' if h < 4 else 'f'

class Mesh:
    def __init__(s): s.P, s.N, s.U, s.C, s.A, s.F, s.R, s.I = [], [], [], [], [], [], [], []; s.n = 0
    def v(s, p, n, uv, col, a=(0, 0), f=(0, 0), r=(0, 0)):
        s.P.append(p); s.N.append(n); s.U.append(uv); s.C.append(col); s.A.append(a); s.F.append(f); s.R.append(r); s.n += 1; return s.n - 1
    @staticmethod
    def _front(a, b, c, nrm):
        e1 = np.subtract(b, a); e2 = np.subtract(c, a); g = np.cross(e1, e2); return float(np.dot(g, nrm)) >= 0
    def quad(s, a, b, c, dd, nrm, uv, col, age, f=None, r=None):
        f = f or [(0, 0)] * 4; r = r or [(0, 0)] * 4
        if not Mesh._front(a, b, c, nrm): a, b, c, dd = a, dd, c, b; uv = [uv[0], uv[3], uv[2], uv[1]]; f = [f[0], f[3], f[2], f[1]]; r = [r[0], r[3], r[2], r[1]]
        k = [s.v(p, nrm, u, col, age, ff, rr) for p, u, ff, rr in zip((a, b, c, dd), uv, f, r)]
        s.I += [k[0], k[1], k[2], k[0], k[2], k[3]]
    def tri(s, pts, nrm, uvs, col, age, f=None, r=None):
        f = f or [(0, 0)] * 3; r = r or [(0, 0)] * 3
        if not Mesh._front(pts[0], pts[1], pts[2], nrm): pts = [pts[0], pts[2], pts[1]]; uvs = [uvs[0], uvs[2], uvs[1]]; f = [f[0], f[2], f[1]]; r = [r[0], r[2], r[1]]
        s.I += [s.v(p, nrm, u, col, age, ff, rr) for p, u, ff, rr in zip(pts, uvs, f, r)]
    def poly(s, pts2, y, col, age, f=(0, 0)):  # flat polygon (x,z) at height y, earcut, faces +y
        arr = np.array(pts2, np.float64)
        idx = mapbox_earcut.triangulate_float64(arr, np.array([len(arr)], np.uint32))
        base = s.n
        for x, z in arr: s.v((x, y, z), (0, 1, 0), (x, -z), col, age, f)
        for k in range(0, len(idx), 3):
            a, b2, c = idx[k], idx[k + 1], idx[k + 2]
            (ax, az), (bx, bz), (cx2, cz2) = arr[a], arr[b2], arr[c]
            cr = (bx - ax) * (cz2 - az) - (bz - az) * (cx2 - ax)
            s.I += [base + a, base + c, base + b2] if cr > 0 else [base + a, base + b2, base + c]
    def box(s, cx, y0, cz, w, dpt, h, u, col, age):   # roofs.js box(), aRoof kind 3 (plain colour)
        ux, uz = u; vx, vz = -uz, ux; P = lambda a, b: (cx + ux * a + vx * b, cz + uz * a + vz * b)
        W, D = w / 2, dpt / 2; y1 = y0 + h; c = [P(-W, -D), P(W, -D), P(W, D), P(-W, D)]
        R3 = [(3, 0)] * 4
        for k in range(4):
            a, b2 = c[k], c[(k + 1) % 4]; L = math.hypot(b2[0] - a[0], b2[1] - a[1]) or 1
            s.quad((b2[0], y0, b2[1]), (a[0], y0, a[1]), (a[0], y1, a[1]), (b2[0], y1, b2[1]), (-(b2[1] - a[1]) / L, 0, (b2[0] - a[0]) / L), [(0, 0)] * 4, col, age, R3)
        s.quad(*[(q[0], y1, q[1]) for q in c], (0, 1, 0), [(0, 0)] * 4, col, age, R3)

def ccw_xz(p):  # counter-clockwise seen from above (+y): area in (x, -z) > 0
    a = sum(p[i][0] * -p[(i + 1) % len(p)][1] - p[(i + 1) % len(p)][0] * -p[i][1] for i in range(len(p)))
    return p if a > 0 else p[::-1]

def walls(m, p, y0, y1, col, age, bay=3.4, fl=3.0, fac2=(0, 3.0), split=None):
    """main.js wall UVs: u = whole bays, v = floors from y0 = base − 2 m; split = (ground-floor top y, gH): shop row v 0..1"""
    n = len(p)
    for k in range(n):
        ax, az = p[k]; bx, bz = p[(k + 1) % n]; L = math.hypot(bx - ax, bz - az)
        if L < 0.05: continue
        nrm = (-(bz - az) / L, 0, (bx - ax) / L)
        u1 = max(1, round(L / bay)) if bay else L
        F = [fac2] * 4
        if split and y1 > split[0] + 0.5:
            yg, gH = split
            m.quad((ax, y0, az), (bx, y0, bz), (bx, yg, bz), (ax, yg, az), nrm, [(0, -2 / gH), (u1, -2 / gH), (u1, 1), (0, 1)], col, age, F)
            v2 = 1 + (y1 - yg) / fl
            m.quad((ax, yg, az), (bx, yg, bz), (bx, y1, bz), (ax, y1, az), nrm, [(0, 1), (u1, 1), (u1, v2), (0, v2)], col, age, F)
        else:
            v0, v1 = -2 / fl, (y1 - y0 - 2) / fl
            m.quad((ax, y0, az), (bx, y0, bz), (bx, y1, bz), (ax, y1, az), nrm, [(0, v0), (u1, v0), (u1, v1), (0, v1)], col, age, F)

def inset(p, t):   # roofs.js inset() (p CCW-from-above after ccw_xz)
    s_ = 1 if sum(p[i][0] * p[(i + 1) % len(p)][1] - p[(i + 1) % len(p)][0] * p[i][1] for i in range(len(p))) > 0 else -1
    n = len(p); out = []
    for i in range(n):
        a, b, c = p[(i + n - 1) % n], p[i], p[(i + 1) % n]
        e1 = (b[0] - a[0], b[1] - a[1]); e2 = (c[0] - b[0], c[1] - b[1]); l1 = math.hypot(*e1) or 1; l2 = math.hypot(*e2) or 1
        n1 = (-e1[1] / l1 * s_, e1[0] / l1 * s_); n2 = (-e2[1] / l2 * s_, e2[0] / l2 * s_)
        mm = (n1[0] + n2[0], n1[1] + n2[1]); ml = math.hypot(*mm) or 1; mm = (mm[0] / ml, mm[1] / ml)
        cosh = max(0.35, mm[0] * n1[0] + mm[1] * n1[1]); out.append((b[0] + mm[0] * t / cosh, b[1] + mm[1] * t / cosh))
    return out

def gable(mr, mw, o, y1, wallCol, xuan, i, age, fac2):   # roofs.js gable(): 硬山 / 悬山 grey tile, aRoof kind 1
    ux, uz = o['u']; vx, vz = -uz, ux
    P = lambda a, b, y: (o['cx'] + ux * a + vx * b, y, o['cz'] + uz * a + vz * b)
    hu, hv, ov = o['hu'], o['hv'], 0.35; ex = 0.45 if xuan else 0.05; pitch = 0.47 + hsh(i, 11) * 0.08
    rh = min(2.6, hv * pitch); drop = ov * pitch; ye = y1 - drop; yr = y1 + rh; U = hu + ex; sl = math.hypot(hv + ov, rh + drop)
    def slope(a, b, c, dd, uv):
        e1 = np.subtract(b, a); e2 = np.subtract(c, a); nn = np.cross(e1, e2); nn = nn / (np.linalg.norm(nn) or 1)
        if nn[1] < 0: nn = -nn
        mr.quad(a, b, c, dd, tuple(nn), [(q[0], -q[2]) for q in (a, b, c, dd)], RC['tile'], age, [(1, u_) for u_, v_ in uv], [(v_, 0) for u_, v_ in uv])
    slope(P(-U, -hv - ov, ye), P(U, -hv - ov, ye), P(U, 0, yr), P(-U, 0, yr), [(0, sl), (2 * U, sl), (2 * U, 0), (0, 0)])
    slope(P(U, hv + ov, ye), P(-U, hv + ov, ye), P(-U, 0, yr), P(U, 0, yr), [(2 * U, sl), (0, sl), (0, 0), (2 * U, 0)])
    R3 = [(3, 0)] * 4
    for sv in (-1, 1):   # eave edge (dark line)
        a, b = P(-U, sv * (hv + ov), ye - 0.12), P(U, sv * (hv + ov), ye - 0.12)
        mr.quad(a, b, (b[0], ye, b[2]), (a[0], ye, a[2]), (vx * sv, 0, vz * sv), [(0, 0)] * 4, RC['ridge'], age, R3)
    for sa in (-1, 1):   # gable walls in wall colour (roofs.js: plain kit colour, aRoof kind 3)
        A, Bq, Tq = P(sa * hu, -hv, y1), P(sa * hu, hv, y1), P(sa * hu, 0, yr - 0.05)
        mr.tri([A, Tq, Bq], (ux * sa, 0, uz * sa), [(0, 0)] * 3, wallCol, age, [(3, 0)] * 3)
    mr.box(o['cx'], yr - 0.08, o['cz'], 2 * U + 0.1, 0.28, 0.32, o['u'], RC['ridge'], age)

def parapet(mr, p, y1, ph, wallCol, age):   # roofs.js parapet: 0.24 m thick, outer + inner faces in wall colour, light cap
    q = inset(p, 0.24); n = len(p); y2 = y1 + ph; wc = tuple(c * 0.93 for c in wallCol); R3 = [(3, 0)] * 4
    for k in range(n):
        a, c = p[k], p[(k + 1) % n]; ai, ci = q[k], q[(k + 1) % n]; L = math.hypot(c[0] - a[0], c[1] - a[1])
        if L < 0.05: continue
        no = (-(c[1] - a[1]) / L, 0, (c[0] - a[0]) / L)
        mr.quad((a[0], y1, a[1]), (c[0], y1, c[1]), (c[0], y2, c[1]), (a[0], y2, a[1]), no, [(0, 0)] * 4, wc, age, R3)
        mr.quad((ci[0], y1, ci[1]), (ai[0], y1, ai[1]), (ai[0], y2, ai[1]), (ci[0], y2, ci[1]), (-no[0], 0, -no[2]), [(0, 0)] * 4, wc, age, R3)
        mr.quad((a[0], y2, a[1]), (c[0], y2, c[1]), (ci[0], y2, ci[1]), (ai[0], y2, ai[1]), (0, 1, 0), [(0, 0)] * 4, RC['cap'], age, R3)

def canopy(mr, a, c, y, i, k, age):   # roofs.js canopy(): 1.1 m deep slab over a road-facing shop edge (p CCW → outward = right normal)
    L = math.hypot(c[0] - a[0], c[1] - a[1])
    if L < 3: return
    ux, uz = (c[0] - a[0]) / L, (c[1] - a[1]) / L; nx, nz = -uz, ux
    dd, t, m = 1.1, 0.14, 0.3; col = RC['canopyRed'] if hsh(i, 50 + k) < 0.25 else RC['canopy']
    A = (a[0] + ux * m, a[1] + uz * m); Bq = (c[0] - ux * m, c[1] - uz * m)
    P = lambda q, o, yy: (q[0] + nx * o, yy, q[1] + nz * o); R3 = [(3, 0)] * 4
    mr.quad(P(A, 0, y + t), P(Bq, 0, y + t), P(Bq, dd, y + t), P(A, dd, y + t), (0, 1, 0), [(0, 0)] * 4, col, age, R3)
    mr.quad(P(A, dd, y), P(Bq, dd, y), P(Bq, dd, y + t), P(A, dd, y + t), (nx, 0, nz), [(0, 0)] * 4, col, age, R3)
    mr.quad(P(Bq, 0, y), P(A, 0, y), P(A, dd, y), P(Bq, dd, y), (0, -1, 0), [(0, 0)] * 4, tuple(v * 0.7 for v in col), age, R3)

def steel_col(i):   # city-12: 彩钢 roof colour per building (photo palette, weighted by hash), v0.19 grey-blue without it
    if not PHOTO_STEEL: return RC['steel']
    u = hsh(i, 7); acc = 0
    for hx, w, _ in PHOTO_STEEL:
        acc += w
        if u < acc: return hexlin(hx)
    return hexlin(PHOTO_STEEL[-1][0])

def steel_roof(mr, p, y, o, age, i=0):   # city-6: low-pitch corrugated steel (彩钢瓦), aRoof kind 4: u = metres across the ribs
    arr = np.array(p, np.float64); idx = mapbox_earcut.triangulate_float64(arr, np.array([len(arr)], np.uint32))
    ux, uz = o['u'] if o else (1.0, 0.0); col = steel_col(i); base_ = mr.n
    for x, z in arr: mr.v((x, y + 0.05, z), (0, 1, 0), (x, -z), col, age, (4, x * ux + z * uz), (-x * uz + z * ux, 0))
    for k in range(0, len(idx), 3):
        a, b2, c = idx[k], idx[k + 1], idx[k + 2]; (ax, az), (bx, bz), (cx2, cz2) = arr[a], arr[b2], arr[c]
        cr = (bx - ax) * (cz2 - az) - (bz - az) * (cx2 - ax)
        mr.I += [base_ + a, base_ + c, base_ + b2] if cr > 0 else [base_ + a, base_ + b2, base_ + c]

def sawtooth(mr, o, y1, wallCol, i, age):   # city-6: north-light sawtooth over the OBB — steel slopes (kind 4) + glazing (kind 3)
    ux, uz = o['u']; vx, vz = -uz, ux; hu, hv = o['hu'], o['hv']
    sgn = 1 if vz < 0 else -1   # glazing faces the more-northern (−z) side 【估: −z = north in world space】
    P = lambda a, b, y: (o['cx'] + ux * a + vx * b * sgn, y, o['cz'] + uz * a + vz * b * sgn)
    n = max(2, round(2 * hv / 8.0)); S = 2 * hv / n; H = min(2.2, S * 0.3); R3 = [(3, 0)] * 4
    for k in range(n):
        b0 = -hv + k * S; b1 = b0 + S
        a, bq, c, d = P(-hu, b0, y1), P(hu, b0, y1), P(hu, b1, y1 + H), P(-hu, b1, y1 + H)
        e1 = np.subtract(bq, a); e2 = np.subtract(c, a); nn = np.cross(e1, e2); nn = nn / (np.linalg.norm(nn) or 1)
        if nn[1] < 0: nn = -nn
        sl = math.hypot(S, H)
        mr.quad(a, bq, c, d, tuple(nn), [(q[0], -q[2]) for q in (a, bq, c, d)], steel_col(i), age, [(4, 0), (4, 2 * hu), (4, 2 * hu), (4, 0)], [(0, 0), (0, 0), (sl, 0), (sl, 0)])
        gn = (vx * sgn, 0, vz * sgn)   # vertical glazing on the high edge, facing +b
        mr.quad(P(hu, b1, y1), P(-hu, b1, y1), P(-hu, b1, y1 + H), P(hu, b1, y1 + H), gn, [(0, 0)] * 4, RC['glassN'], age, R3)
        for sa in (-1, 1):   # end triangles in wall colour
            mr.tri([P(sa * hu, b0, y1), P(sa * hu, b1, y1), P(sa * hu, b1, y1 + H)], (ux * sa, 0, uz * sa), [(0, 0)] * 3, wallCol, age, [(3, 0)] * 3)

def building(mw, mr, b, base, lod, seed, fac):
    p = ccw_xz([tuple(q) for q in b['p']])
    h = fac['h']; s = fac['s']
    wcol = hexlin(fac['color']); tcol = tintl[seed % len(tintl)]
    fl = fac['floor']; age = (h / fl, (seed % 997) / 997.0); fac2 = (s + 16 * fac['shop'], fl)   # city-6: 13 styles → shop flag at +16
    y0 = base - 2; top = base + h
    o = obb(p); kind = roof_kind(fac, h, b['i'], o)
    if lod > 0:   # LOD1 / LOD2: one vertex-colour mesh, colours = LOD0 mean albedo
        if lod == 1:
            P = Polygon(p).simplify(1.5, preserve_topology=True)
            if P.is_empty or P.geom_type != 'Polygon' or len(P.exterior.coords) < 4: return
            p = ccw_xz(list(P.exterior.coords)[:-1])
        wl = tuple(c * WALLMUL for c in wcol)
        if kind in ('g', 'x') and o:
            rc = tuple(c * 0.86 for c in RC['tile']); top = base + h + min(2.6, o['hv'] * 0.5) * 0.5
        elif kind in ('k', 's'): rc = tuple(c * 0.9 for c in steel_col(b['i']))
        else: rc = tuple(a * b2 for a, b2 in zip(tcol, ROOFMUL))
        walls(mw, p, y0, top, wl, (0, 0), bay=0, fac2=(fac['bay'], fl)); mr.poly(p, top, rc, (0, 0)); return
    split = (base + fac['gH'], fac['gH']) if fac['shop'] and s != 6 else None
    if kind in ('g', 'x') and o:
        walls(mw, p, y0, top, wcol, age, fac['bay'], fl, fac2, split)
        gable(mr, mw, o, top, wcol, kind == 'x', b['i'], age, fac2)
    elif kind == 's' and o:
        walls(mw, p, y0, top, wcol, age, fac['bay'], fl, fac2, split); sawtooth(mr, o, top, wcol, b['i'], age)
    elif kind == 'k':
        walls(mw, p, y0, top, wcol, age, fac['bay'], fl, fac2, split); steel_roof(mr, p, top, o, age, b['i'])
    else:
        walls(mw, p, y0, top, wcol, age, fac['bay'], fl, fac2, split)
        mr.poly(p, top, tcol, age)
        if kind == 'f': parapet(mr, p, top, 1.2 if s == 4 or h > 24 else 0.9, wcol, age)
    if fac['se']:   # edges were computed on b['p'] order; map through ccw_xz (reversed when the source was clockwise)
        q = [tuple(v) for v in b['p']]; rev = ccw_xz(q) is not q; n = len(q)
        for k in fac['se']:
            a, c = (q[(k + 1) % n], q[k]) if rev else (q[k], q[(k + 1) % n])
            canopy(mr, a, c, base + fac['gH'] * 0.77, b['i'], k, age)

BAND_ON = os.environ.get('CITY_BAND', '1') != '0'
def band_box(m, b, base, fac):
    """city-7 band file (tiles 2.2–3.4 km away that sit on LOD2): one oriented box per building LOD2 leaves out — 12 shared
    vertices (wall ring bottom/top in the LOD1 wall albedo, roof quad in the LOD1 roof albedo), 10 triangles, no normals"""
    R = Polygon(b['p']).minimum_rotated_rectangle
    if R.geom_type != 'Polygon': return
    c = ccw_xz([tuple(q) for q in list(R.exterior.coords)[:-1]])
    if len(c) != 4: return
    h = fac['h']; o = obb(ccw_xz([tuple(q) for q in b['p']])); kind = roof_kind(fac, h, b['i'], o)
    top = base + h; wl = tuple(v * WALLMUL for v in hexlin(fac['color']))
    if kind in ('g', 'x') and o: rc = tuple(v * 0.86 for v in RC['tile']); top += min(2.6, o['hv'] * 0.5) * 0.5
    elif kind in ('k', 's'): rc = tuple(v * 0.9 for v in steel_col(b['i']))
    else: rc = tuple(a * b2 for a, b2 in zip(tintl[b['i'] % len(tintl)], ROOFMUL))
    y0 = base - 2; k0 = m.n
    for x, z in c: m.v((x, y0, z), (0, 0, 0), (0, 0), wl)
    for x, z in c: m.v((x, top, z), (0, 0, 0), (0, 0), wl)
    for x, z in c: m.v((x, top, z), (0, 0, 0), (0, 0), rc)
    # ccw from above in (x, -z): outward wall faces wind a_bot, a_top, b_top (seen from outside)
    for k in range(4):
        a, b2 = k, (k + 1) % 4
        P0, P1, P2 = m.P[k0 + a], m.P[k0 + b2], m.P[k0 + 4 + b2]
        ex, ez = c[b2][0] - c[a][0], c[b2][1] - c[a][1]; out = (ez, 0, -ex)   # right of a→b in x/z for a ccw-in-(x,-z) ring
        cx, cz = sum(q[0] for q in c) / 4, sum(q[1] for q in c) / 4
        mx, mz = (c[a][0] + c[b2][0]) / 2 - cx, (c[a][1] + c[b2][1]) / 2 - cz
        if out[0] * mx + out[2] * mz < 0: out = (-out[0], 0, -out[2])
        tri = [k0 + a, k0 + b2, k0 + 4 + b2]
        if not Mesh._front(P0, P1, P2, out): m.I += [k0 + a, k0 + 4 + b2, k0 + b2, k0 + a, k0 + 4 + a, k0 + 4 + b2]
        else: m.I += [k0 + a, k0 + b2, k0 + 4 + b2, k0 + a, k0 + 4 + b2, k0 + 4 + a]
    r = [k0 + 8 + q for q in range(4)]
    if Mesh._front(m.P[r[0]], m.P[r[1]], m.P[r[2]], (0, 1, 0)): m.I += [r[0], r[1], r[2], r[0], r[2], r[3]]
    else: m.I += [r[0], r[2], r[1], r[0], r[3], r[2]]

def terrain_mesh(r, c, step, with_col=False):
    s = int(round(step / STEP)); n = int(TS / STEP)
    i0, j0 = r * n, c * n
    I = np.arange(i0, i0 + n + 1, s); J = np.arange(j0, j0 + n + 1, s)
    tx0, tz0 = X0 + c * TS, Z0 + r * TS
    II, JJ = np.meshgrid(I, J, indexing='ij')
    x = gx[JJ]; z = gz[II]; y = H[II, JJ]
    hx = (H[II, np.minimum(JJ + s, NGX - 1)] - H[II, np.maximum(JJ - s, 0)]) / (2 * step)
    hz = (H[np.minimum(II + s, NGZ - 1), JJ] - H[np.maximum(II - s, 0), JJ]) / (2 * step)
    L = np.sqrt(hx * hx + 1 + hz * hz)
    m = Mesh()
    m.P = list(zip(x.ravel(), y.ravel(), z.ravel())); m.N = list(zip((-hx / L).ravel(), (1 / L).ravel(), (-hz / L).ravel()))
    m.U = list(zip(((x - tx0) / TS).ravel(), (1 - (z - tz0) / TS).ravel()))
    if with_col:
        gi = np.clip(((z - Z0) * SC).astype(int), 0, PX - 1); gj = np.clip(((x - X0) * SC).astype(int), 0, PX - 1)
        blur = GBLUR
        m.C = list(map(tuple, srgb2lin(blur[gi, gj]).reshape(-1, 3)))
    else: m.C = [(1, 1, 1)] * len(m.P)
    m.A = [(0, 0)] * len(m.P); m.F = [(0, 0)] * len(m.P); m.R = [(0, 0)] * len(m.P); m.n = len(m.P)
    W = len(J); NI = len(I)
    a, b2 = np.meshgrid(np.arange(NI - 1), np.arange(W - 1), indexing='ij')
    p0 = (a * W + b2).ravel(); q = p0 + 1; rr = p0 + W; t = rr + 1
    xm = (x[:-1, :-1] + x[1:, 1:]).ravel() / 2; zm = (z[:-1, :-1] + z[1:, 1:]).ravel() / 2
    cut = lambda R: (R[0] + step < xm) & (xm < R[1] - step) & (R[2] + step < zm) & (zm < R[3] - step)
    keep = ~(cut(NORTH) | cut(STRIP))   # holes: the north world and the salt-lake strip draw their own terrain
    m.I = np.stack([p0, rr, q, q, rr, t], 1)[keep].ravel().tolist()
    def sk(lst):
        for k in range(len(lst) - 1):
            a_, b_ = lst[k], lst[k + 1]; pa, pb = m.P[a_], m.P[b_]
            base = m.n
            for pp in (pa, pb): m.P.append((pp[0], pp[1] - 12, pp[2])); m.N.append(m.N[a_]); m.U.append(m.U[a_]); m.C.append(m.C[a_]); m.A.append((0, 0)); m.F.append((0, 0)); m.R.append((0, 0))
            m.n += 2; m.I += [a_, base, b_, b_, base, base + 1, a_, b_, base, b_, base + 1, base]
    sk([j for j in range(W)]); sk([(NI - 1) * W + j for j in range(W)]); sk([i * W for i in range(NI)]); sk([i * W + W - 1 for i in range(NI)])
    return m

# ---------------- city-4: street-level ground detail in LOD0 (roads, kerbs, sidewalks, plazas, water, trees) ----------------
# OSM ways → draped ribbons on the 12.5 m city terrain. Carriageway width = the ground-paint width (WIDTH / lanes tag);
# sidewalks + kerbs (0.15 m) outside it per class, trees in the sidewalk 1 m from the kerb every 8 m; plazas (pedestrian
# areas, parking, squares) as paving; waterways / water polygons as water sheets; park / garden / forest / grass trees.
# Lane markings are drawn in the road shader (city.js) from per-vertex data, so no texture is shipped.
# Widths, sidewalk widths, lane defaults, tree spacing: 【估】 (no survey; OSM width/lanes tags win where present).
from shapely.geometry import box as sbox, Point as SPoint
from shapely.strtree import STRtree
import shapely
STREET = os.environ.get('CITY_STREET', '1') == '1'
SIDEWALK = dict(trunk=3.5, primary=4.5, secondary=4.0, tertiary=3.5, residential=2.5, unclassified=2.0, living_street=1.5)   # links / ramps: none
LANES = dict(motorway=4, trunk=6, primary=6, secondary=4, tertiary=2, residential=2, unclassified=2, living_street=1, service=1)
RANK = dict(motorway=1, trunk=2, primary=3, secondary=4, tertiary=5, motorway_link=5, trunk_link=5, primary_link=5, secondary_link=6,
            tertiary_link=6, residential=7, unclassified=7, living_street=8, service=9, pedestrian=10, footway=11, path=11, cycleway=11, steps=11)
WALKW = dict(pedestrian=8.0, footway=2.5, path=2.0, cycleway=2.5, steps=2.5)
WATERW = dict(river=14.0, canal=8.0, stream=5.0, ditch=4.0, drain=3.0)
SEG = 15.0
xzll = lambda lon, lat: ((lon - LON0) * MX, -(lat - LAT0) * MY)
def in_holes(x, z, m=0.0):
    return any(R[0] - m <= x <= R[1] + m and R[2] - m <= z <= R[3] + m for R in (NORTH, STRIP))
def tile_of(x, z):
    return (int((z - Z0) // TS), int((x - X0) // TS))
ST_ROAD, ST_WALK, ST_WATER, ST_TREES = {}, {}, {}, {}
def _M(d, k):
    if k not in d: d[k] = Mesh()
    return d[k]
def _hy(x, z): return float(h_at(np.array([x]), np.array([z]))[0])

ACTIVE = {(r, c) for r, c in TILES if (ROWS is None or r in ROWS) and (not ONLY or ONLY == '%d,%d' % (r, c))}
def street_prep():
    node_n, node_w = {}, {}
    ways = []
    for ri, r in enumerate(osm['roads']):
        t = r['t']; c = t.get('highway')
        if c is None or c in ('track', 'construction', 'proposed', 'platform', 'abandoned', 'disused', 'razed', 'bus_stop'): continue
        car = c not in WALKW
        w = WIDTH.get(c) if car else WALKW[c]
        if not w: continue
        if t.get('width'):
            try: w = max(2.0, min(60.0, float(str(t['width']).split()[0].replace('m', ''))))
            except ValueError: pass
        elif car and t.get('lanes') and c in ('primary', 'secondary', 'tertiary', 'trunk'):
            try: w = max(w * 0.5, int(t['lanes']) * 3.5 * (1 if t.get('oneway') == 'yes' else 2) + 2)
            except ValueError: pass
        lanes = LANES.get(c, 1)
        try: lanes = int(t['lanes']) if t.get('lanes') else lanes
        except ValueError: pass
        ow = 1 if t.get('oneway') == 'yes' or c in ('motorway',) or c.endswith('_link') else 0
        if ow and not t.get('lanes'): lanes = max(1, lanes // 2)
        zw0 = ZW.get(ri)   # city-zone-1 Z1: paired one-way carriageway → one-way width, walk on the outer side only (active area only)
        w0 = w
        for rp, ins in (ZM.pieces(r['p']) if zw0 else [(r['p'], False)]):
            zw = zw0 if ins else None; w = zw['w'] if zw else w0
            keys = [(round(lo, 7), round(la, 7)) for lo, la in rp]
            for k in set(keys): node_n[k] = node_n.get(k, 0) + 1; node_w[k] = max(node_w.get(k, 0), (w + sum(zw['sws'].values()) if zw else w + 2 * SIDEWALK.get(c, 0)) if car else w)
            closed = keys[0] == keys[-1] and len(keys) > 3
            ways.append(dict(c=c, car=car, w=w, sw=SIDEWALK.get(c, 0.0) if car else 0.0, lanes=lanes, ow=ow, keys=keys, closed=closed,
                             pts=[xzll(lo, la) for lo, la in rp], area=t.get('area') == 'yes'))
            if zw: ways[-1].update(sws=zw['sws'], sw=max(zw['sws'].values()))
    return ways, node_n, node_w

def ribbon_way(wy, node_n, node_w):
    pts, keys = wy['pts'], wy['keys']
    # densify, keep along-distance s and junction stations
    P, S, J = [pts[0]], [0.0], []
    if node_n.get(keys[0], 0) > 1: J.append((0.0, node_w[keys[0]]))
    for k in range(1, len(pts)):
        a, b = pts[k - 1], pts[k]; L = math.hypot(b[0] - a[0], b[1] - a[1])
        if L < 0.05: continue
        n = max(1, int(math.ceil(L / SEG)))
        for q in range(1, n + 1): P.append((a[0] + (b[0] - a[0]) * q / n, a[1] + (b[1] - a[1]) * q / n)); S.append(S[-1] + L / n)
        if node_n.get(keys[k], 0) > 1: J.append((S[-1], node_w[keys[k]]))
    N = len(P)
    if N < 2: return
    # miter normals (left = (-tz, tx) in x/z; z south)
    nrm = []
    for i in range(N):
        a, b = P[max(i - 1, 0)], P[min(i + 1, N - 1)]
        d0 = (P[i][0] - P[max(i - 1, 0)][0], P[i][1] - P[max(i - 1, 0)][1]); d1 = (P[min(i + 1, N - 1)][0] - P[i][0], P[min(i + 1, N - 1)][1] - P[i][1])
        def un(d): L = math.hypot(*d); return (d[0] / L, d[1] / L) if L > 1e-6 else None
        u0, u1 = un(d0), un(d1); u0 = u0 or u1; u1 = u1 or u0
        n0 = (-u0[1], u0[0]); n1 = (-u1[1], u1[0]); m = (n0[0] + n1[0], n0[1] + n1[1]); ml = math.hypot(*m)
        if ml < 1e-6: m = n1; ml = 1
        m = (m[0] / ml, m[1] / ml); cs = max(0.5, m[0] * n1[0] + m[1] * n1[1]); nrm.append((m[0] / cs, m[1] / cs))
    jd = []
    for s in S:
        d = 1e3
        for sj, wj in J: d = min(d, abs(s - sj) - (wj * 0.5 + 1.0))
        jd.append(d)
    w, sw, hw = wy['w'], wy['sw'], wy['w'] / 2
    rk = (12 - RANK.get(wy['c'], 11)) * 0.006
    # runs of segments in the same tile, outside the holes
    seg_tile = []
    for i in range(N - 1):
        mx, mz = (P[i][0] + P[i + 1][0]) / 2, (P[i][1] + P[i + 1][1]) / 2
        seg_tile.append(None if in_holes(mx, mz, hw + sw) else tile_of(mx, mz))
    i = 0
    while i < N - 1:
        tk = seg_tile[i]
        if tk is None or tk not in ACTIVE: i += 1; continue
        j = i
        while j + 1 < N - 1 and seg_tile[j + 1] == tk: j += 1
        emit_run(wy, P, S, nrm, jd, i, j + 1, tk, w, sw, hw, rk)
        i = j + 1

def emit_run(wy, P, S, nrm, jd, a, b, tk, w, sw, hw, rk):
    car = wy['car']; m = _M(ST_ROAD if car else ST_WALK, tk)
    base = m.n; idxs = range(a, b + 1)
    hs = []
    for i in idxs:
        (x, z), (nx, nz) = P[i], nrm[i]
        yl = _hy(x + nx * hw, z + nz * hw); yr = _hy(x - nx * hw, z - nz * hw); hs.append((yl, yr))
    ROADC = (0.11, 0.11, 0.115) if car else (0.62, 0.6, 0.56)
    code = (wy['lanes'] + 16 * wy['ow'], RANK.get(wy['c'], 11))
    for q, i in enumerate(idxs):
        (x, z), (nx, nz) = P[i], nrm[i]; yl, yr = hs[q]; off = 0.2 + rk if car else 0.18
        if car:
            m.v((x + nx * hw, yl + off, z + nz * hw), (0, 1, 0), (0.0, S[i]), ROADC, (w, code[0]), (code[1], jd[i]))
            m.v((x - nx * hw, yr + off, z - nz * hw), (0, 1, 0), (w, S[i]), ROADC, (w, code[0]), (code[1], jd[i]))
        else:
            m.v((x + nx * hw, yl + off, z + nz * hw), (0, 1, 0), (x + nx * hw - (X0 + tk[1] * TS), z + nz * hw - (Z0 + tk[0] * TS)), ROADC)
            m.v((x - nx * hw, yr + off, z - nz * hw), (0, 1, 0), (x - nx * hw - (X0 + tk[1] * TS), z - nz * hw - (Z0 + tk[0] * TS)), ROADC)
    for q in range(len(idxs) - 1):
        k = base + 2 * q; m.I += [k, k + 2, k + 1, k + 1, k + 2, k + 3]
    if not (car and sw > 0): return
    # sidewalks + kerbs (cut within junctions: jd < 0), street trees
    wk = _M(ST_WALK, tk); ox, oz = X0 + tk[1] * TS, Z0 + tk[0] * TS
    KERB, PAVE = (0.58, 0.57, 0.55), (0.50, 0.47, 0.43)
    sws = wy.get('sws')   # city-zone-1: per-side walk (paired carriageway: 0 on the median side)
    for side in (1, -1):
        if sws is not None:
            sw = sws[side]
            if sw <= 0: continue
        prev = None
        for q, i in enumerate(idxs):
            ok = jd[i] > 0
            (x, z), (nx, nz) = P[i], nrm[i]; yr_ = hs[q][0] if side == 1 else hs[q][1]
            ex, ez = x + side * nx * hw, z + side * nz * hw; fx, fz = x + side * nx * (hw + sw), z + side * nz * (hw + sw)
            yo = _hy(fx, fz); yk = max(yr_, yo) + 0.36 + rk; yrd = yr_ + 0.2 + rk
            if ok:
                kn = (-side * nx, 0, -side * nz)
                v = [wk.v((ex, yrd, ez), kn, (0, 0), KERB), wk.v((ex, yk, ez), kn, (0, 0.15), KERB),
                     wk.v((ex, yk, ez), (0, 1, 0), (ex - ox, ez - oz), KERB), wk.v((fx, yk, fz), (0, 1, 0), (fx - ox, fz - oz), PAVE),
                     wk.v((fx, yo - 0.05, fz), (side * nx, 0.3, side * nz), (fx - ox, fz - oz), PAVE)]
                if prev is not None:
                    p_ = prev
                    for (u0, u1) in ((0, 1), (2, 3), (3, 4)):
                        wk.I += [p_[u0], v[u0], p_[u1], p_[u1], v[u0], v[u1]]
                prev = v
            else: prev = None
        # trees 1.0 m inside the sidewalk from the kerb, every 8 m 【估】
        if sw >= 2.0 and RANK.get(wy['c'], 11) <= 7:
            s0 = S[a]; nxt = math.ceil(s0 / 8.0) * 8.0
            for q in range(len(idxs) - 1):
                i = idxs[q]
                while nxt <= S[i + 1]:
                    t = (nxt - S[i]) / max(1e-6, S[i + 1] - S[i])
                    jj = jd[i] * (1 - t) + jd[i + 1] * t
                    if jj > 3.0:
                        x = P[i][0] + (P[i + 1][0] - P[i][0]) * t; z = P[i][1] + (P[i + 1][1] - P[i][1]) * t
                        nx = nrm[i][0] * (1 - t) + nrm[i + 1][0] * t; nz = nrm[i][1] * (1 - t) + nrm[i + 1][1] * t
                        tx_, tz_ = x + side * nx * (hw + 1.0), z + side * nz * (hw + 1.0)
                        if tile_of(tx_, tz_) == tk and not in_holes(tx_, tz_): _M(ST_TREES, tk).v((tx_, _hy(tx_, tz_) + 0.36, tz_), (0, 1, 0), (0, 0), (0.9 + 0.3 * hsh(int(nxt), side), hsh(int(nxt), 7 + side), 0))
                    nxt += 8.0

def poly_tiles(poly, mesh_d, y_mode, col, uvworld=True, dy=0.08):
    """clip a shapely polygon to each tile it touches (minus the holes), earcut, drape at min terrain (flat sheet)"""
    if poly.is_empty or not poly.is_valid: poly = poly.buffer(0)
    if poly.is_empty: return
    holes = sbox(NORTH[0], NORTH[2], NORTH[1], NORTH[3]).union(sbox(STRIP[0], STRIP[2], STRIP[1], STRIP[3]))
    poly = poly.difference(holes)
    if poly.is_empty: return
    x0_, z0_, x1_, z1_ = poly.bounds
    for r in range(max(0, int((z0_ - Z0) // TS)), min(NR, int((z1_ - Z0) // TS) + 1)):
        for c in range(max(0, int((x0_ - X0) // TS)), min(NT, int((x1_ - X0) // TS) + 1)):
            if (r, c) not in ACTIVE: continue
            q = poly.intersection(sbox(X0 + c * TS, Z0 + r * TS, X0 + (c + 1) * TS, Z0 + (r + 1) * TS))
            for g in getattr(q, 'geoms', [q]):
                if g.is_empty or g.geom_type != 'Polygon' or g.area < 4: continue
                ext = np.array(g.exterior.coords)[:-1]; rings = [ext] + [np.array(h.coords)[:-1] for h in g.interiors]
                allp = np.concatenate(rings); hh = h_at(allp[:, 0], allp[:, 1])
                y = float(hh.min() if y_mode == 'min' else np.median(hh)) + dy
                m = _M(mesh_d, (r, c)); base = m.n; ox, oz = X0 + c * TS, Z0 + r * TS
                for x, z in allp: m.v((x, y, z), (0, 1, 0), (x - ox, z - oz), col)
                ends = np.cumsum([len(rg) for rg in rings]).astype(np.uint32)
                idx = mapbox_earcut.triangulate_float64(allp.astype(np.float64), ends)
                for k in range(0, len(idx), 3):
                    a_, b_, c_ = idx[k], idx[k + 1], idx[k + 2]
                    (ax, az), (bx, bz), (cx2, cz2) = allp[a_], allp[b_], allp[c_]
                    cr = (bx - ax) * (cz2 - az) - (bz - az) * (cx2 - ax)
                    m.I += [base + a_, base + c_, base + b_] if cr > 0 else [base + a_, base + b_, base + c_]

# city-zone-1 G3 (CITY_ZONE=1): hard ground parts → crisp vector sheets in city_walk (0 extra draws). G2 cut every part on the
# 12.5 m terrain grid + diagonal (100 k tris in (7,2), stair-stepped edges from the air); G3 cuts on a 50 m cell and only falls
# back to the 12.5 m triangles where the terrain inside that cell is not one plane (> G3_FLAT m off), simplifies outlines 0.5 m
# and lifts the sheets 0.15 m (gltfpack quantizes positions to ~0.1 m on a 1.6 km tile). Vector = asphalt (int roads / parking,
# kind 1), concrete lanes (kind 2) and the 小区 楼前铺装 (kind 0); COM/OLD/CIV/IND paving, fields, green, village yards are ground
# texture only (budget: (7,2) LOD0 ≤ main + 0.3 MB shipped).
# TEXCOORD_0.x carries the kind (+ 1e5 × kind), read by city.js ?zone=1: 0 paving (0.5 m joints, as main), 1 asphalt (no joints),
# 2 concrete lanes (4 × 3 m slab joints), 3 wall (no joints; drawn only < G3 wall distance, beyond it the 1 px line in the texture).
# 小区 walls: one continuous strip per compound edge (vertices shared along the edge, mitred corners, a station every ≤ 12.5 m on
# the terrain) — 1.8 m, 0.5 m grey-brick base, plaster above, 0.24 m coping (fu.fence_xiaoqu dims). Colours / heights 【估】.
G1_MESH = dict(com_paving=((0.42, 0.41, 0.38), 0), civ_paving=((0.41, 0.40, 0.37), 0), ind_cement=((0.39, 0.39, 0.37), 0),
               res_apron=((0.45, 0.44, 0.41), 0), res_parking=((0.14, 0.14, 0.15), 1), int_road=((0.095, 0.096, 0.10), 1),
               lane_conc=((0.43, 0.41, 0.37), 2), civ_track=((0.30, 0.07, 0.05), 1))
G3_VEC = tuple(k for k in os.environ.get('CITY_G3_VEC', 'int_road,res_parking,lane_conc,civ_track,res_apron').split(',') if k in G1_MESH)
G2_KIND_U = 1e5
G3_CELL, G3_FLAT, G3_DY, G3_SIMPL = 50.0, 0.10, 0.15, 0.5
G1_STATS = {}
def _htri(x, z):   # the LOD0 terrain mesh surface (12.5 m grid, quads split p0-rr-q / q-rr-t as terrain_mesh)
    fj = (x - X0) / STEP; fi = (z - Z0) / STEP; j0 = min(max(int(math.floor(fj)), 0), NGX - 2); i0 = min(max(int(math.floor(fi)), 0), NGZ - 2)
    tx, tz = min(max(fj - j0, 0.0), 1.0), min(max(fi - i0, 0.0), 1.0)
    h00, h01, h10, h11 = float(H[i0, j0]), float(H[i0, j0 + 1]), float(H[i0 + 1, j0]), float(H[i0 + 1, j0 + 1])
    if tx + tz <= 1.0: return h00 + (h01 - h00) * tx + (h10 - h00) * tz
    return h11 + (h10 - h11) * (1 - tx) + (h01 - h11) * (1 - tz)
_G3_FLATC = {}
def _cell_flat(ci, cj):   # 50 m cell: every 12.5 m terrain node within G3_FLAT of the plane through the cell's corner nodes
    if (ci, cj) in _G3_FLATC: return _G3_FLATC[(ci, cj)]
    s = int(G3_CELL / STEP); i0, j0 = ci * s, cj * s
    if i0 < 0 or j0 < 0 or i0 + s >= NGZ or j0 + s >= NGX: _G3_FLATC[(ci, cj)] = False; return False
    blk = H[i0:i0 + s + 1, j0:j0 + s + 1].astype(np.float64); a = np.linspace(0, 1, s + 1)
    tz, tx = np.meshgrid(a, a, indexing='ij')
    bil = blk[0, 0] * (1 - tx) * (1 - tz) + blk[0, -1] * tx * (1 - tz) + blk[-1, 0] * (1 - tx) * tz + blk[-1, -1] * tx * tz
    ok = bool(np.abs(blk - bil).max() < G3_FLAT and abs(blk[0, 0] + blk[-1, -1] - blk[0, -1] - blk[-1, 0]) < G3_FLAT)
    _G3_FLATC[(ci, cj)] = ok; G1_STATS['cells_flat' if ok else 'cells_fine'] = G1_STATS.get('cells_flat' if ok else 'cells_fine', 0) + 1
    return ok
def _g3_piece(g, tk, col, kind, dy, hf):
    if g.is_empty or g.geom_type != 'Polygon' or g.area < 0.3: return
    ext = np.array(g.exterior.coords)[:-1]; rings = [ext] + [np.array(h.coords)[:-1] for h in g.interiors if len(h.coords) > 3]
    allp = np.concatenate(rings); m = _M(ST_WALK, tk); base = m.n; ox, oz = X0 + tk[1] * TS, Z0 + tk[0] * TS
    for x, z in allp: m.v((x, hf(x, z) + dy, z), (0, 1, 0), (x - ox + G2_KIND_U * kind, z - oz), col)
    ends = np.cumsum([len(rg) for rg in rings]).astype(np.uint32)
    idx = mapbox_earcut.triangulate_float64(allp.astype(np.float64), ends)
    for k in range(0, len(idx), 3):
        a_, b_, c_ = idx[k], idx[k + 1], idx[k + 2]
        (ax, az), (bx, bz), (cx2, cz2) = allp[a_], allp[b_], allp[c_]
        cr = (bx - ax) * (cz2 - az) - (bz - az) * (cx2 - ax)
        m.I += [base + a_, base + c_, base + b_] if cr > 0 else [base + a_, base + b_, base + c_]
    G1_STATS['sheet_tris'] = G1_STATS.get('sheet_tris', 0) + len(idx) // 3
def g2_sheet(poly, col, kind, dy=G3_DY):
    if poly.is_empty: return
    poly = poly.simplify(G3_SIMPL, preserve_topology=True).buffer(0)
    if poly.is_empty: return
    x0_, z0_, x1_, z1_ = poly.bounds
    for cj in range(int((x0_ - X0) // G3_CELL), int((x1_ - X0) // G3_CELL) + 1):
        for ci in range(int((z0_ - Z0) // G3_CELL), int((z1_ - Z0) // G3_CELL) + 1):
            cx0, cz0 = X0 + cj * G3_CELL, Z0 + ci * G3_CELL
            cb = sbox(cx0, cz0, cx0 + G3_CELL, cz0 + G3_CELL)
            if not poly.intersects(cb): continue
            tk = tile_of(cx0 + G3_CELL / 2, cz0 + G3_CELL / 2)
            if tk not in ACTIVE or in_holes(cx0 + G3_CELL / 2, cz0 + G3_CELL / 2): continue
            try: q = poly.intersection(cb)
            except Exception: G1_STATS['skip'] = G1_STATS.get('skip', 0) + 1; continue
            if q.is_empty: continue
            if _cell_flat(ci, cj):
                h00 = float(H[ci * 4, cj * 4]); h01 = float(H[ci * 4, cj * 4 + 4]); h10 = float(H[ci * 4 + 4, cj * 4]); h11 = float(H[ci * 4 + 4, cj * 4 + 4])
                hf = lambda x, z, a=cx0, b=cz0: (lambda tx, tz: h00 * (1 - tx) * (1 - tz) + h01 * tx * (1 - tz) + h10 * (1 - tx) * tz + h11 * tx * tz)(min(max((x - a) / G3_CELL, 0), 1), min(max((z - b) / G3_CELL, 0), 1))
                for g in getattr(q, 'geoms', [q]): _g3_piece(g, tk, col, kind, dy, hf)
                continue
            for j in range(int((cx0 - X0) // STEP), int((cx0 + G3_CELL - X0) // STEP)):   # not one plane: G2's per terrain triangle cut
                for i in range(int((cz0 - Z0) // STEP), int((cz0 + G3_CELL - Z0) // STEP)):
                    tx0_, tz0_ = X0 + j * STEP, Z0 + i * STEP
                    for tri in (Polygon([(tx0_, tz0_), (tx0_, tz0_ + STEP), (tx0_ + STEP, tz0_)]), Polygon([(tx0_ + STEP, tz0_), (tx0_, tz0_ + STEP), (tx0_ + STEP, tz0_ + STEP)])):
                        try: r_ = q.intersection(tri)
                        except Exception: continue
                        for g in getattr(r_, 'geoms', [r_]): _g3_piece(g, tk, col, kind, dy, _htri)
def g2_wall(line, H1=1.8, T=0.24):
    line = line.simplify(0.5)
    if line.length < 3: return
    c = list(line.coords); pts = [c[0]]
    for a, b in zip(c[:-1], c[1:]):
        L = math.dist(a, b); k = max(1, int(math.ceil(L / STEP)))
        pts += [(a[0] + (b[0] - a[0]) * t / k, a[1] + (b[1] - a[1]) * t / k) for t in range(1, k + 1)]
    pts = [p for i, p in enumerate(pts) if i == 0 or math.dist(p, pts[i - 1]) > 0.05]
    if len(pts) < 2: return
    tk = tile_of(*np.mean(pts, 0))
    if tk not in ACTIVE or in_holes(*pts[0]): return
    m = _M(ST_WALK, tk); ox, oz = X0 + tk[1] * TS, Z0 + tk[0] * TS; u = G2_KIND_U * 3
    brick, plaster, cap = (0.36, 0.34, 0.32), (0.66, 0.63, 0.58), (0.52, 0.50, 0.47)
    segn = []
    for a, b in zip(pts[:-1], pts[1:]):
        L = math.dist(a, b); segn.append(((b[1] - a[1]) / L, -(b[0] - a[0]) / L))
    rows = []   # per station: (+side 4 rows, −side 4 rows, cap 2)
    s_ = 0.0
    for i, p in enumerate(pts):
        if i: s_ += math.dist(p, pts[i - 1])
        na = segn[max(0, i - 1)]; nb = segn[min(i, len(segn) - 1)]; nx, nz = na[0] + nb[0], na[1] + nb[1]; nl = math.hypot(nx, nz) or 1.0
        nx, nz = nx / nl, nz / nl; mit = 1.0 / max(0.5, nx * nb[0] + nz * nb[1])   # mitre, capped at 2×
        y = _htri(*p); r_ = []
        for sg in (1, -1):
            px, pz = p[0] + nx * T / 2 * mit * sg, p[1] + nz * T / 2 * mit * sg; n3 = (nx * sg, 0, nz * sg)
            for h, col in ((-0.3, brick), (0.5, brick), (0.5, plaster), (H1, plaster)): r_.append(m.v((px, y + h, pz), n3, (u + s_, h), col))
        for sg in (1, -1): r_.append(m.v((p[0] + nx * T / 2 * mit * sg, y + H1, p[1] + nz * T / 2 * mit * sg), (0, 1, 0), (u + s_, 0), cap))
        rows.append(r_)
    for a, b in zip(rows[:-1], rows[1:]):
        for o in (0, 2, 4, 6): m.I += [a[o], b[o], b[o + 1], a[o], b[o + 1], a[o + 1]]   # bands (winding fixed by glb())
        m.I += [a[8], b[8], b[9], a[8], b[9], a[9]]
    G1_STATS['wall_tris'] = G1_STATS.get('wall_tris', 0) + 10 * (len(rows) - 1)
    G1_STATS['wall_m'] = G1_STATS.get('wall_m', 0) + round(line.length)
G3_CLUMP = dict(res_green=(26.0, 5, 10), park_green=(22.0, 6, 12), vil_yard=(48.0, 4, 8), farm_bund=(70.0, 4, 7))   # spacing m, trees per clump 【估】
def g2_trees(poly, kd, seed, fp_tree):   # G3: trees as clumps (Esri: dark tree clumps in 小区 green / village yards / field edges)
    if poly.is_empty or poly.area < 60: return
    sp_, n0, n1 = G3_CLUMP[kd]; x0_, z0_, x1_, z1_ = poly.bounds
    gx_, gz_ = np.meshgrid(np.arange(x0_ + sp_ / 2, x1_, sp_), np.arange(z0_ + sp_ / 2, z1_, sp_)); gx_ = gx_.ravel(); gz_ = gz_.ravel()
    if not len(gx_): return
    rng = np.random.default_rng(seed); cx_ = gx_ + (rng.random(len(gx_)) - 0.5) * sp_ * 0.7; cz_ = gz_ + (rng.random(len(gz_)) - 0.5) * sp_ * 0.7
    inner = poly.buffer(-1.0) if kd != 'farm_bund' else poly.buffer(2.0)
    ok = shapely.contains_xy(inner, cx_, cz_)
    if not ok.any(): return
    xs, zs = [], []
    for cx, cz in zip(cx_[ok], cz_[ok]):
        n = int(rng.integers(n0, n1 + 1)); a = rng.random(n) * 6.283; r = np.sqrt(rng.random(n)) * (3.0 + 0.5 * n)
        xs += (cx + r * np.cos(a)).tolist(); zs += (cz + r * np.sin(a)).tolist()
    xs, zs = np.array(xs), np.array(zs)
    hit = fp_tree.query(shapely.points(xs, zs).tolist(), predicate='dwithin', distance=2.5); bad = set(hit[0].tolist())
    for q, (jx, jz) in enumerate(zip(xs, zs)):
        tk = tile_of(jx, jz)
        if q in bad or tk not in ACTIVE or in_holes(jx, jz): continue
        _M(ST_TREES, tk).v((jx, _hy(jx, jz), jz), (0, 1, 0), (0, 0), (0.85 + 0.55 * hsh(int(jx * 3), int(jz)), hsh(int(jz * 3), int(jx) + 3), 1.0 if kd != 'vil_yard' else 0))
        G1_STATS['trees'] = G1_STATS.get('trees', 0) + 1
def g1_build():
    fp_tree = STRtree([Polygon(b['p']).buffer(0) for b in B if G2AREA is None or G2AREA.buffer(60).contains(SPoint(b['x'], b['z']))])
    for p in G1P:
        for kd in G3_VEC:
            col, kind = G1_MESH[kd]; g = p['parts'].get(kd)
            if g is None or g.is_empty: continue
            g2_sheet(g, col, kind); G1_STATS[kd + '_m2'] = G1_STATS.get(kd + '_m2', 0) + round(g.area)
        for f in p['fence']: g2_wall(f)
        for kd in G3_CLUMP:
            g = p['parts'].get(kd)
            if g is not None and not g.is_empty: g2_trees(g, kd, 1000 + p['k'] * 7 + len(kd), fp_tree)
    print('zone G3 mesh', G1_STATS)

TREE_SP = dict(forest=7.0, wood=7.0, park=10.0, garden=9.0, grass=18.0, cemetery=12.0, orchard=5.0, village_green=12.0, recreation_ground=14.0)
def street_build():
    ways, node_n, node_w = street_prep()
    za, zb = min(Z0 + r * TS for r, c in ACTIVE) - 100 if ACTIVE else 0, max(Z0 + (r + 1) * TS for r, c in ACTIVE) + 100 if ACTIVE else 0
    for wy in ways:
        if not ACTIVE or not any(za <= p_[1] <= zb for p_ in wy['pts']): continue
        if wy['closed'] and (wy['area'] or wy['c'] == 'pedestrian'):
            try: poly_tiles(Polygon(wy['pts']), ST_WALK, 'median', (0.55, 0.52, 0.47))
            except Exception: pass
            continue
        ribbon_way(wy, node_n, node_w)
    # plazas / parking
    fp_polys = [Polygon(b['p']) for b in B]
    bt = STRtree(fp_polys)
    for f in osm['landuse']:
        t = f['t']; k = t.get('amenity') if t.get('amenity') == 'parking' else ('square' if t.get('place') == 'square' else None)
        if k and len(f['p']) >= 4:
            try: poly_tiles(Polygon([xzll(*q) for q in f['p']]), ST_WALK, 'median', (0.46, 0.45, 0.43) if k == 'parking' else (0.6, 0.57, 0.52))
            except Exception: pass
    if G1P: g1_build()
    # water
    for f in osm['water']:
        t = f['t']; ww = WATERW.get(t.get('waterway'))
        try:
            if len(f['p']) >= 4 and f['p'][0] == f['p'][-1] and not ww: poly_tiles(Polygon([xzll(*q) for q in f['p']]), ST_WATER, 'min', (1, 1, 1), dy=0.1)
            elif ww and len(f['p']) >= 2:
                from shapely.geometry import LineString
                poly_tiles(LineString([xzll(*q) for q in f['p']]).buffer(ww / 2, cap_style=2, join_style=2), ST_WATER, 'min', (1, 1, 1), dy=0.1)
        except Exception as e: print('water skip', e)
    # green-space trees: jittered grid, off buildings and off roads
    for f in osm['landuse']:
        t = f['t']; k = t.get('landuse') or t.get('leisure') or t.get('natural')
        sp_ = TREE_SP.get(k)
        if not sp_ or len(f['p']) < 4: continue
        try: g = Polygon([xzll(*q) for q in f['p']]).buffer(0)
        except Exception: continue
        if g.is_empty or g.area < 150: continue
        x0_, z0_, x1_, z1_ = g.bounds; seed = int(abs(x0_ * 7 + z0_ * 13)) % 9973
        gx_, gz_ = np.meshgrid(np.arange(x0_ + sp_ / 2, x1_, sp_), np.arange(z0_ + sp_ / 2, z1_, sp_)); gx_ = gx_.ravel(); gz_ = gz_.ravel()
        if len(gx_) > 40000: continue
        rng = np.random.default_rng(seed); jx_ = gx_ + (rng.random(len(gx_)) - 0.5) * sp_ * 0.8; jz_ = gz_ + (rng.random(len(gz_)) - 0.5) * sp_ * 0.8
        ok = shapely.contains_xy(g, jx_, jz_)
        rows_ = ((jz_ - Z0) // TS).astype(int); cols_ = ((jx_ - X0) // TS).astype(int)
        ok &= np.array([(a_, b_) in ACTIVE for a_, b_ in zip(rows_, cols_)], bool) if len(jx_) else ok
        for R in (NORTH, STRIP): ok &= ~((jx_ >= R[0]) & (jx_ <= R[1]) & (jz_ >= R[2]) & (jz_ <= R[3]))
        if not ok.any(): continue
        jx_, jz_ = jx_[ok], jz_[ok]; pts_ = shapely.points(jx_, jz_)
        hit = bt.query(pts_, predicate='intersects'); keep = np.ones(len(jx_), bool); keep[hit[0]] = False
        for jx, jz, kp in zip(jx_, jz_, keep):
            if not kp: continue
            d_, rr = nearest(jx, jz)
            if d_ < 2.0: continue
            _M(ST_TREES, tile_of(jx, jz)).v((jx, _hy(jx, jz), jz), (0, 1, 0), (0, 0), (0.8 + 0.5 * hsh(int(jx), int(jz)), hsh(int(jz), int(jx) + 3), 1 if k in ('forest', 'wood') else 0))
    for d in (ST_ROAD, ST_WALK, ST_WATER, ST_TREES): print('street', {k: 0 for k in []}, sum(m.n for m in d.values()), 'verts in', len(d), 'tiles')
if STREET:
    street_build()

# ---------------- minimal glTF 2.0 writer ----------------
def glb(path, meshes, origin, images=None, nodes_in=None):
    """meshes: list of (Mesh, material_name, image_index|None); or nodes_in = [(name, origin, meshes)] → one node per entry."""
    if nodes_in is None: nodes_in = [(os.path.basename(path)[:-4], origin, meshes)]
    bin_ = bytearray(); views = []; accs = []; gmeshes = []; mats = []; textures = []; imgs = []
    def add_view(data, target=None):
        while len(bin_) % 4: bin_.append(0)
        views.append(dict(buffer=0, byteOffset=len(bin_), byteLength=len(data), **({'target': target} if target else {}))); bin_.extend(data); return len(views) - 1
    def add_acc(arr, typ, comp=5126, target=34962, minmax=False, norm=False):
        v = add_view(arr.tobytes(), target)
        a = dict(bufferView=v, componentType=comp, count=int(arr.shape[0]), type=typ)
        if norm: a['normalized'] = True
        if minmax: a['min'] = arr.min(0).tolist(); a['max'] = arr.max(0).tolist()
        accs.append(a); return len(accs) - 1
    for k, im in enumerate(images or []):
        v = add_view(im); imgs.append(dict(bufferView=v, mimeType='image/jpeg')); textures.append(dict(source=k, sampler=0))
    gm = []; nodes = []; matidx = {}
    for nname, origin, meshes in nodes_in:
      prims = []
      for m, mat, tex in meshes:
          if getattr(m, 'mode', 4) == 0:   # city-4: point primitive (tree positions; COLOR_0 = scale, variant, kind)
              if not m.n: continue
              P = (np.array(m.P, np.float64) - np.array(origin)).astype(np.float32)
              attrs = dict(POSITION=add_acc(P, 'VEC3', minmax=True), COLOR_0=add_acc(np.array(m.C, np.float32), 'VEC3'))
              md = dict(name=mat, pbrMetallicRoughness=dict(baseColorFactor=[1, 1, 1, 1], metallicFactor=0, roughnessFactor=1))
              key = (mat, None)
              if key not in matidx: mats.append(md); matidx[key] = len(mats) - 1
              prims.append(dict(attributes=attrs, mode=0, material=matidx[key])); continue
          if not m.I: continue
          P = (np.array(m.P, np.float64) - np.array(origin)).astype(np.float32)
          if mat in ('city_band', 'city_bandn'):   # city-7: band boxes — position + colour only (flat-shaded from derivatives in city.js)
              attrs = dict(POSITION=add_acc(P, 'VEC3', minmax=True), COLOR_0=add_acc(np.array(m.C, np.float32), 'VEC3'))
              ia = add_acc(np.array(m.I, np.uint32), 'SCALAR', comp=5125, target=34963)
              md = dict(name=mat, pbrMetallicRoughness=dict(baseColorFactor=[1, 1, 1, 1], metallicFactor=0, roughnessFactor=0.95))
              if (mat, None) not in matidx: mats.append(md); matidx[(mat, None)] = len(mats) - 1
              prims.append(dict(attributes=attrs, indices=ia, material=matidx[(mat, None)])); continue
          attrs = dict(POSITION=add_acc(P, 'VEC3', minmax=True), NORMAL=add_acc(np.array(m.N, np.float32), 'VEC3'),
                       TEXCOORD_0=add_acc(np.array(m.U, np.float32), 'VEC2'), COLOR_0=add_acc(np.array(m.C, np.float32), 'VEC3'))
          if mat == 'city_road':
              attrs['TEXCOORD_1'] = add_acc(np.array(m.A, np.float32), 'VEC2'); attrs['TEXCOORD_2'] = add_acc(np.array(m.F, np.float32), 'VEC2')
          if mat in ('city_wall', 'city_roof'):
              attrs['TEXCOORD_1'] = add_acc(np.array(m.A, np.float32), 'VEC2'); attrs['TEXCOORD_2'] = add_acc(np.array(m.F, np.float32), 'VEC2')
              if mat == 'city_roof': attrs['TEXCOORD_3'] = add_acc(np.array(m.R, np.float32), 'VEC2')
          if mat == 'city_vcw':   # LOD1 per-building bay / floor for city.js window grid
              attrs['TEXCOORD_2'] = add_acc(np.array(m.F, np.float32), 'VEC2')
          idx = np.array(m.I, np.uint32)
          if mat in ('city_road', 'city_walk', 'city_water') and len(idx):   # city-4: wind every triangle to face its vertex normal
              T3 = idx.reshape(-1, 3); PP = np.array(m.P, np.float64); NN = np.array(m.N, np.float64)
              gn = np.cross(PP[T3[:, 1]] - PP[T3[:, 0]], PP[T3[:, 2]] - PP[T3[:, 0]]); flip = (gn * NN[T3[:, 0]]).sum(1) < 0
              T3[flip] = T3[flip][:, [0, 2, 1]]; idx = T3.ravel().astype(np.uint32)
          ia = add_acc(idx, 'SCALAR', comp=5125, target=34963)
          md = dict(name=mat, pbrMetallicRoughness=dict(baseColorFactor=[1, 1, 1, 1], metallicFactor=0, roughnessFactor=0.95))
          if tex is not None: md['pbrMetallicRoughness']['baseColorTexture'] = dict(index=tex)
          key = (mat, tex)
          if key not in matidx: mats.append(md); matidx[key] = len(mats) - 1
          prims.append(dict(attributes=attrs, indices=ia, material=matidx[key]))
      if prims: gm.append(dict(primitives=prims)); nodes.append(dict(name=nname, mesh=len(gm) - 1, translation=list(map(float, origin))))
    js = dict(asset=dict(version='2.0', generator='yanhu-world build_city.py'), scene=0, scenes=[dict(nodes=list(range(len(nodes))))], nodes=nodes,
              meshes=gm, accessors=accs, bufferViews=views, buffers=[dict(byteLength=len(bin_))], materials=mats)
    if imgs: js.update(images=imgs, textures=textures, samplers=[dict(magFilter=9729, minFilter=9987, wrapS=33071, wrapT=33071)])
    j = json.dumps(js, separators=(',', ':')).encode()
    while len(j) % 4: j += b' '
    while len(bin_) % 4: bin_.append(0)
    with open(path, 'wb') as f:
        f.write(struct.pack('<III', 0x46546C67, 2, 12 + 8 + len(j) + 8 + len(bin_)))
        f.write(struct.pack('<II', len(j), 0x4E4F534A)); f.write(j)
        f.write(struct.pack('<II', len(bin_), 0x004E4942)); f.write(bin_)

import io
def jpg(arr, size, q):
    im = Image.fromarray(arr).resize((size, size), Image.LANCZOS); bio = io.BytesIO(); im.save(bio, 'JPEG', quality=q, optimize=True); return bio.getvalue()
G2_HI = 1024   # city-zone-1 G3: active-area LOD0 ground texture 1024 px (1.56 m/px; G2 2048 = +570 KB shipped; main 512 = 3.1 m/px):
               # the tile ground upscaled, then the block plan painted again at this size with hard edges (strip fields, yards,
               # green, 1 px wall line) and asphalt under its vector sheets in the paving tone; roads painted 1 m narrower than
               # their LOD0 ribbons (no dark halo). No grain / shading baked in.
def g2_hires(gsub, tx0, tz0):
    im = Image.fromarray(gsub).resize((G2_HI, G2_HI), Image.BICUBIC); d_ = ImageDraw.Draw(im); k_ = G2_HI / TS
    g2_paint(d_, lambda x, z: ((x - tx0) * k_, (z - tz0) * k_), lod0=True)
    hp = lambda q: ((q[0] / SC + X0 - tx0) * k_, (q[1] / SC + Z0 - tz0) * k_)
    near_ = [(w, c, p) for w, c, p in roads if any(-200 <= q[0] / SC + X0 - tx0 <= TS + 200 and -200 <= q[1] / SC + Z0 - tz0 <= TS + 200 for q in p)]
    for w, c, p in near_:
        if c not in SOFT and c != 'rail': d_.line([hp(q) for q in p], fill=(150, 146, 138), width=max(1, int((w + 4) * k_)), joint='curve')
    for w, c, p in near_:
        d_.line([hp(q) for q in p], fill=(150, 144, 132) if c in SOFT else (96, 90, 84) if c == 'rail' else (70, 71, 73), width=max(1, int((w - 1) * k_)), joint='curve')
    bio = io.BytesIO(); im.save(bio, 'JPEG', quality=int(os.environ.get('CITY_G3_Q', '60')), optimize=True); return bio.getvalue()

manifest = dict(version=2, frame=world['frame'], origin=world['origin'], x0=X0, z0=Z0, x1=X1, z1=Z1, tile=TS, n=NT, rows=NR,
                far_hole=dict(rows=list(CROWS), cols=list(CCOLS)), face_hole=[[r - 8, c + FC_OFF] for r, c in TILES if r >= 8],
                north=list(NORTH), strip=list(STRIP), terrain_bias_m=round(bias, 2), lod_dist=[1500, 3000], tiles=[],
                sources=['Copernicus GLO-30 DEM (bare-ground approx. 【估】)', 'ESA WorldCover 2021 v200 (CC BY 4.0)', 'OpenStreetMap contributors (ODbL)',
                         '3D-GloBFP (Che et al. 2024, CC BY 4.0)', 'CMAB (Zhang, Zhao, Long 2025, CC BY 4.0)'])
lod2_parts = []
import collections
fstats = collections.Counter()
for r, c in TILES:
        if ONLY and ONLY != '%d,%d' % (r, c): continue
        if ROWS is not None and r not in ROWS: continue
        tx0, tz0 = X0 + c * TS, Z0 + r * TS; org = (tx0, 0.0, tz0)
        bl = by_tile.get((r, c), [])
        gsub = ground[int(round(r * TS * SC)):int(round((r + 1) * TS * SC)), int(round(c * TS * SC)):int(round((c + 1) * TS * SC))]
        bases = []; facs = []
        for b in bl:
            p = np.array(b['p']); bases.append(float(h_at(p[:, 0], p[:, 1]).min())); f = facade(b); facs.append(f)
            if 'h0' in b:   # r15: final height vs what the city layer had (same facade rules)
                dh = f['h'] - facade(dict(b, h=b['h0'], lv=b['lv0']))['h']
                if abs(dh) >= 1: fstats['r15_changed'] += 1; fstats['r15_up' if dh > 0 else 'r15_down'] += 1; fstats['r15_dh_sum'] += round(dh, 1)
            fstats['s%d' % f['s']] += 1; fstats['cls_%s' % f['cls']] += bool(f['cls']); fstats['shop'] += f['shop']; fstats['canopy_edges'] += len(f['se']); fstats['lv'] += bool(b.get('lv'))
            fstats['roof_' + roof_kind(f, f['h'], b['i'], obb(ccw_xz([tuple(q) for q in b['p']])))] += 1
        ent = dict(r=r, c=c, x0=tx0, z0=tz0, nb=len(bl), files=[])
        # LOD0
        mw, mr = Mesh(), Mesh()
        for b, base, f in zip(bl, bases, facs): building(mw, mr, b, base, 0, b['i'], f)
        t0 = terrain_mesh(r, c, 12.5)
        l0parts = [(t0, 'city_ground', 0), (mw, 'city_wall', None), (mr, 'city_roof', None)]
        for dct, nm in ((ST_ROAD, 'city_road'), (ST_WALK, 'city_walk'), (ST_WATER, 'city_water'), (ST_TREES, 'city_treepts')):   # city-4 street detail
            sm = dct.get((r, c))
            if sm is not None and sm.n:
                if nm == 'city_treepts': sm.mode = 0
                l0parts.append((sm, nm, None)); fstats[nm + '_v'] += sm.n
        g2t = bool(G1P) and G2AREA is not None and G2AREA.intersects(sbox(tx0, tz0, tx0 + TS, tz0 + TS))   # city-zone-1 G2 active-area tile
        f0 = 't_%d_%d_l0.glb' % (r, c); glb(os.path.join(OUT, f0), l0parts, org, [g2_hires(gsub, tx0, tz0) if g2t else jpg(gsub, 512, 80)])
        if g2t: fstats['g2_hires_tiles'] += 1
        # LOD1: 25 m terrain + simplified extrusions, one vertex-colour mesh
        mb, mbw = Mesh(), Mesh()   # city-6: walls that get the LOD1 window grid (city_vcw) apart from roofs / industrial cladding
        for b, base, f in zip(bl, bases, facs):
            if b['a'] >= 60: building(mb if f['cls'] in ('ind', 'shed') else mbw, mb, b, base, 1, b['i'], f)
        t1 = terrain_mesh(r, c, 25.0)
        f1 = 't_%d_%d_l1.glb' % (r, c); glb(os.path.join(OUT, f1), [(t1, 'city_ground', 0), (mb, 'city_vc', None)] + ([(mbw, 'city_vcw', None)] if mbw.n else []), org, [jpg(gsub, 256 if g2t else 128, 78)])
        # LOD2: 50 m terrain (vertex colour) + big/tall buildings as boxes → part of the shared lod2 file
        m2 = terrain_mesh(r, c, 50.0, with_col=True)
        for b, base, f in zip(bl, bases, facs):
            if f['h'] >= 18 or b['a'] >= 1200:
                R = Polygon(b['p']).minimum_rotated_rectangle
                if R.geom_type == 'Polygon': building(m2, m2, dict(b, p=list(R.exterior.coords)[:-1]), base, 2, b['i'], dict(f, rf='n'))
        lod2_parts.append((m2, org, r, c))
        ent['files'] = [f0, f1]
        if BAND_ON:   # city-7: band file = what LOD2 leaves out, as boxes (city.js streams it for LOD2 tiles in view < ?cband m)
            mbd = Mesh()   # one primitive (1 draw per band tile)
            for b, base, f in zip(bl, bases, facs):
                if b['a'] < 60 or f['h'] >= 18 or b['a'] >= 1200: continue
                band_box(mbd, b, base, f)
            if mbd.n:
                fb = 't_%d_%d_b.glb' % (r, c); glb(os.path.join(OUT, fb), [(mbd, 'city_band', None)], org)
                ent['files'].append(fb)
        ent['bytes'] = [os.path.getsize(os.path.join(OUT, f)) for f in ent['files']]
        manifest['tiles'].append(ent)
        print('tile', r, c, 'b', len(bl), ' '.join('%s %.0f KB' % (f_.split('_')[-1][:-4], v / 1024) for f_, v in zip(ent['files'], ent['bytes'])), flush=True)
# LOD2: one glb per row group, one node/mesh per tile; row groups built separately → manifest_r*.json (merged by build.sh)
tag = ('_r' + '_'.join(map(str, ROWS))) if ROWS is not None else ''
if lod2_parts:
    glb(os.path.join(OUT, 'lod2%s.glb' % tag), None, None, nodes_in=[('l2_%d_%d' % (r, c), org, [(m, 'city_vc', None)]) for m, org, r, c in lod2_parts])
    manifest['lod2'] = ['lod2%s.glb' % tag]
fstats.update({k: v for k, v in TOWER_STATS.items() if ROWS is None or ROWS[0] == 0})   # counted once (row group 0)
manifest['facade_stats'] = dict(fstats); manifest['photo_facades'] = PHOTO_STATS
if ZONE:   # city-zone-1 Z0: zone per building (+ block axis) → zones.json beside the tiles (row group 0 writes it)
    manifest['zone'] = dict(_Z['stats'], dual_ways=len(ZW), active=ZM.RULES['active'], rules='tools/city/zone_rules.json', z2=Z2S, z3=Z3S)
    if ROWS is None or ROWS[0] == 0:
        json.dump(dict(blocks=_Z['blocks'], b={str(k): v for k, v in _Z['by_id'].items()}), open(os.path.join(OUT, 'zones.json'), 'w'), separators=(',', ':'))
json.dump(manifest, open(os.path.join(OUT, 'manifest%s.json' % tag), 'w'), ensure_ascii=False, separators=(',', ':'))
print('buildings', sum(t['nb'] for t in manifest['tiles']), dict(fstats))
