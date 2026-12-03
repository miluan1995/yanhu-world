#!/usr/bin/env python3
"""网上盐湖 · 白模数据管线 (step 3)

Inputs  (project assets/, not committed): OSM, Overture footprints, 3D-GloBFP heights,
        inventory.csv, Terrarium z15 DEM, ESA WorldCover.
Outputs (app/public/data/, committed; all derived from open data, see CREDITS):
        world.json      meta (origin, bbox, sources)
        terrain.bin     Float32 height grid (metres, local frame)
        ground.jpg      baked ground colour (land cover + roads), 1 px ≈ 1 m
        buildings.json  footprints in local metres + base elevation + height
        roads.json      road centrelines (local metres) with class/width/name
        landmarks.json  hand-measured landmarks (钟楼/鼓楼 placeholders)

Local frame: origin = 运城钟楼 110.99099E 35.01529N (WGS84; OSM/Overture/GloBFP are WGS84,
NOT GCJ-02). x = east (m), z = south (m)  [three.js: -z is north], y = up, elevation relative
to ORIGIN_ELEV (terrain height at origin).
"""
import csv, json, math, os, sys
import numpy as np
from shapely.geometry import shape, Polygon, MultiPolygon, LineString
from PIL import Image, ImageDraw, ImageFilter

HERE = os.path.dirname(os.path.abspath(__file__))
ASSETS = os.path.abspath(os.path.join(HERE, '..', '..', 'assets'))
OUT = os.path.abspath(os.path.join(HERE, '..', 'app', 'public', 'data'))
os.makedirs(OUT, exist_ok=True)

LON0, LAT0 = 110.99099, 35.01529
BBOX = (110.982, 35.000, 111.018, 35.036)
MX = math.cos(math.radians(LAT0)) * 111320.0
MY = 110574.0 + (111694.0 - 110574.0) * math.sin(math.radians(LAT0)) ** 2  # ≈ metres per deg lat

def ll2xz(lon, lat):
    return (lon - LON0) * MX, -(lat - LAT0) * MY

X0, Z1 = ll2xz(BBOX[0], BBOX[1])  # west, south
X1, Z0 = ll2xz(BBOX[2], BBOX[3])  # east, north
print('extent m: x %.0f..%.0f  z %.0f..%.0f' % (X0, X1, Z0, Z1))

# ---------------- terrain ----------------
tm = json.load(open(os.path.join(ASSETS, 'terrain/heightmap_terrarium_meta.json')))
dem = np.load(os.path.join(ASSETS, 'terrain/heightmap_terrarium_z15.npy')).astype(np.float64)
Z = 15; N = 2 ** Z; TX0 = tm['tiles_x'][0]; TY0 = tm['tiles_y'][0]

def merc_px(lon, lat):
    x = (lon + 180) / 360 * N
    y = (1 - math.log(math.tan(math.radians(lat)) + 1 / math.cos(math.radians(lat))) / math.pi) / 2 * N
    return (x - TX0) * 256 - 0.5, (y - TY0) * 256 - 0.5

# light smoothing: SRTM-derived z15 is upsampled; remove pixel steps
def blur(a, r=3):
    k = np.ones(2 * r + 1) / (2 * r + 1)
    a = np.apply_along_axis(lambda v: np.convolve(np.pad(v, r, mode='edge'), k, 'valid'), 0, a)
    return np.apply_along_axis(lambda v: np.convolve(np.pad(v, r, mode='edge'), k, 'valid'), 1, a)
dem_s = blur(dem, 4)

def dem_at(lon, lat):
    px, py = merc_px(lon, lat)
    i0, j0 = int(math.floor(py)), int(math.floor(px))
    fy, fx = py - i0, px - j0
    i0 = min(max(i0, 0), dem_s.shape[0] - 2); j0 = min(max(j0, 0), dem_s.shape[1] - 2)
    a = dem_s[i0, j0] * (1 - fx) + dem_s[i0, j0 + 1] * fx
    b = dem_s[i0 + 1, j0] * (1 - fx) + dem_s[i0 + 1, j0 + 1] * fx
    return a * (1 - fy) + b * fy

def xz2ll(x, z):
    return LON0 + x / MX, LAT0 - z / MY

ORIGIN_ELEV = dem_at(LON0, LAT0)
STEP = 8.0  # metres per terrain grid cell
nx = int(math.ceil((X1 - X0) / STEP)) + 1
nz = int(math.ceil((Z1 - Z0) / STEP)) + 1
H = np.zeros((nz, nx), np.float32)
for i in range(nz):
    for j in range(nx):
        lon, lat = xz2ll(X0 + j * STEP, Z0 + i * STEP)
        H[i, j] = dem_at(lon, lat) - ORIGIN_ELEV
# 钟楼广场 is flat paving (2022). The 8 m SRTM-derived grid has ±3 m noise there, which would bury the
# plaza GLB (pipeline/blender/zhonglou.py). Flatten the plaza rectangle (tower-local frame) to the origin
# height, feathered over 30 m. ZL_ROT_PLAZA must equal the 钟楼 rot computed from 盬街 below (asserted).
ZL_ROT_PLAZA = 0.3366
PLAZA_LOCAL = (-62.0, 66.0, -55.0, 80.0)  # x0, x1, z0, z1 in tower-local metres (z = south along 盬街)
_c, _s = math.cos(ZL_ROT_PLAZA), math.sin(ZL_ROT_PLAZA)
_h0 = dem_at(LON0, LAT0) - ORIGIN_ELEV
for i in range(nz):
    for j in range(nx):
        x, z = X0 + j * STEP, Z0 + i * STEP
        lx, lz = x * _c - z * _s, x * _s + z * _c
        dx = max(PLAZA_LOCAL[0] - lx, 0, lx - PLAZA_LOCAL[1]); dz = max(PLAZA_LOCAL[2] - lz, 0, lz - PLAZA_LOCAL[3])
        d = math.hypot(dx, dz)
        if d < 30:
            t = (d / 30) ** 2 * (3 - 2 * d / 30)
            H[i, j] = _h0 * (1 - t) + H[i, j] * t
H.tofile(os.path.join(OUT, 'terrain.bin'))
print('terrain grid', nx, nz, 'rel range %.1f..%.1f' % (H.min(), H.max()), 'origin elev %.1f' % ORIGIN_ELEV)

def h_at(x, z):
    fj = (x - X0) / STEP; fi = (z - Z0) / STEP
    j0 = min(max(int(fj), 0), nx - 2); i0 = min(max(int(fi), 0), nz - 2)
    tx = min(max(fj - j0, 0), 1); tz = min(max(fi - i0, 0), 1)
    a = H[i0, j0] * (1 - tx) + H[i0, j0 + 1] * tx
    b = H[i0 + 1, j0] * (1 - tx) + H[i0 + 1, j0 + 1] * tx
    return float(a * (1 - tz) + b * tz)

# ---------------- buildings ----------------
inv = list(csv.DictReader(open(os.path.join(ASSETS, 'inventory.csv'), encoding='utf-8-sig')))
by_c = {}
for r in inv:
    try:
        by_c[(round(float(r['centroid_lon']), 5), round(float(r['centroid_lat']), 5))] = r
    except ValueError:
        pass

def to_local(poly):
    return [[round(x, 2), round(z, 2)] for x, z in (ll2xz(lon, lat) for lon, lat in poly.exterior.coords[:-1])]

def find_row(geom):
    c = geom.centroid
    for dl in (0, 1e-5, -1e-5):
        r = by_c.get((round(c.x + dl, 5), round(c.y, 5))) or by_c.get((round(c.x, 5), round(c.y + dl, 5)))
        if r: return r
    return None

feats = []
for f in json.load(open(os.path.join(ASSETS, 'osm/overture_buildings.geojson')))['features']:
    feats.append(('O', shape(f['geometry'])))
for f in json.load(open(os.path.join(ASSETS, 'heights/globfp_bbox.geojson')))['features']:
    feats.append(('G', shape(f['geometry']), f['properties'].get('height_m')))

# Footprints that sit inside the 2022 钟楼广场 or under the plaza massing of pipeline/blender/zhonglou.py
# (pre-redevelopment ML footprints; xhs 6853810f_1/3 aerials show open paving there). 2026-12-02.
PLAZA_DROP = {'B04142', 'B04906', 'B04141', 'B04140'}
zl_rows = [r for r in inv if r['group_xiaoqu'] == '钟楼小区' and r['id'].startswith(('B', 'G'))]
ZL13 = 13 * 3.0  # user 2026-12-02 14:15: 「先都按13层来」
stats = dict(total=0, matched=0, globfp_only=0, default_h=0, zl13=0, unmatched=0)
buildings = []
used_ids = set()
for item in feats:
    src, geom = item[0], item[1]
    polys = list(geom.geoms) if isinstance(geom, MultiPolygon) else [geom]
    row = find_row(geom)
    if src == 'G':
        if not row or not row['id'].startswith('G'):
            continue  # GloBFP polygon already represented by an Overture footprint
    if row and row['id'] in used_ids:
        continue
    if row and row['id'] in PLAZA_DROP:
        stats['plaza_drop'] = stats.get('plaza_drop', 0) + 1
        continue
    if row: used_ids.add(row['id'])
    else: stats['unmatched'] += 1
    h = None; flag = ''
    if row and row['height_globfp_m']:
        h = float(row['height_globfp_m'])
    elif src == 'G' and item[2]:
        h = float(item[2])
    if row and row['group_xiaoqu'] == '钟楼小区' and geom.area * MX * MY >= 100:
        h = ZL13; flag = 'zl13'; stats['zl13'] += 1
    if h is None:
        h = 9.0; flag = flag or 'default'; stats['default_h'] += 1
    for p in polys:
        if p.area * MX * MY < 6: continue
        pts = to_local(p)
        if len(pts) < 3: continue
        base = min(h_at(x, z) for x, z in pts)
        b = dict(id=row['id'] if row else None, h=round(h, 1), y=round(base, 2), p=pts)
        if flag: b['f'] = flag
        buildings.append(b)
    stats['total'] += 1
    if src == 'G': stats['globfp_only'] += 1
    elif row: stats['matched'] += 1
json.dump(dict(stats=stats, b=buildings), open(os.path.join(OUT, 'buildings.json'), 'w'), ensure_ascii=False, separators=(',', ':'))
print('buildings', stats, 'parts', len(buildings))

# ---------------- roads ----------------
WIDTH = dict(motorway=26, trunk=24, primary=20, secondary=16, tertiary=12, primary_link=8, secondary_link=8,
             tertiary_link=7, residential=7, unclassified=7, living_street=6, service=5, pedestrian=10,
             footway=3, path=2.5, steps=3, cycleway=3, track=4)
GUJIE = 'way/296015829'
roads = []
for f in json.load(open(os.path.join(ASSETS, 'osm/osm_all.geojson')))['features']:
    g = f.get('geometry'); p = f.get('properties') or {}
    if not g or g['type'] != 'LineString' or 'highway' not in p: continue
    cls = p['highway']; w = WIDTH.get(cls)
    if f.get('id') == GUJIE:
        cls, w, name = 'gujie', 14, '盬街'
    else:
        name = p.get('name', '')
    if not w: continue
    if p.get('lanes') and cls in ('primary', 'secondary', 'tertiary', 'trunk'):
        try: w = max(w * 0.5, int(p['lanes']) * 3.5 * (1 if p.get('oneway') == 'yes' else 2) + 2)
        except ValueError: pass
    pts = [[round(x, 1), round(z, 1)] for x, z in (ll2xz(lon, lat) for lon, lat in g['coordinates'])]
    roads.append(dict(id=f.get('id'), c=cls, w=round(w, 1), n=name, p=pts, br=p.get('bridge') == 'yes', oneway=p.get('oneway') == 'yes'))
json.dump(roads, open(os.path.join(OUT, 'roads.json'), 'w'), ensure_ascii=False, separators=(',', ':'))
print('roads', len(roads))

# ---------------- ground texture ----------------
RES = 1.0  # m per px
W = int((X1 - X0) / RES); Hh = int((Z1 - Z0) / RES)
SC = 4096 / max(W, Hh)
TW, TH = int(W * SC), int(Hh * SC)
wc = np.load(os.path.join(ASSETS, 'landcover/worldcover_bbox.npy'))
pal = {10: (78, 96, 58), 20: (110, 112, 72), 30: (118, 124, 82), 40: (138, 128, 88), 50: (150, 146, 138),
       60: (170, 160, 140), 80: (88, 112, 118), 90: (96, 116, 92)}
rgb = np.zeros(wc.shape + (3,), np.uint8) + np.array(pal[50], np.uint8)
for k, v in pal.items(): rgb[wc == k] = v
img = Image.fromarray(rgb).resize((TW, TH), Image.BILINEAR).filter(ImageFilter.GaussianBlur(3))
noise = (np.random.default_rng(7).normal(0, 6, (TH, TW, 1))).astype(np.int16)
img = Image.fromarray(np.clip(np.asarray(img).astype(np.int16) + noise, 0, 255).astype(np.uint8))
d = ImageDraw.Draw(img)
def tp(x, z): return ((x - X0) * SC, (z - Z0) * SC)
LC = {'water': (70, 98, 108), 'salt_pond': (128, 140, 150), 'grass': (96, 120, 70), 'park': (90, 116, 66),
      'pitch': (120, 110, 90), 'playground': (130, 120, 100)}
for f in json.load(open(os.path.join(ASSETS, 'osm/landuse_natural.geojson')))['features']:
    p = f['properties']; k = p.get('natural') or p.get('leisure') or p.get('landuse') or p.get('water')
    col = LC.get(k) or (LC['water'] if p.get('natural') == 'water' else None)
    if not col or f['geometry']['type'] not in ('Polygon', 'MultiPolygon'): continue
    g = shape(f['geometry'])
    for poly in (g.geoms if isinstance(g, MultiPolygon) else [g]):
        d.polygon([tp(*ll2xz(*c)) for c in poly.exterior.coords], fill=col)
ROADCOL = dict(gujie=(118, 116, 110), footway=(150, 144, 132), path=(150, 140, 120), steps=(150, 144, 132),
               pedestrian=(140, 136, 128))
order = sorted(roads, key=lambda r: r['w'])
for r in order:  # sidewalk band
    if r['c'] in ROADCOL: continue
    d.line([tp(*q) for q in r['p']], fill=(158, 154, 146), width=max(1, int((r['w'] + 6) * SC)), joint='curve')
for r in order:
    col = ROADCOL.get(r['c'], (52, 54, 56))
    d.line([tp(*q) for q in r['p']], fill=col, width=max(1, int(r['w'] * SC)), joint='curve')
for r in order:  # centre line on main roads
    if r['c'] in ('primary', 'secondary', 'trunk', 'tertiary'):
        d.line([tp(*q) for q in r['p']], fill=(200, 190, 120), width=max(1, int(0.3 * SC)))
img.save(os.path.join(OUT, 'ground.jpg'), quality=82)
print('ground', TW, TH)

# ---------------- landmarks ----------------
_gj = [r for r in roads if r['c'] == 'gujie'][0]['p']
_ux, _uz = _gj[0][0] - _gj[1][0], _gj[0][1] - _gj[1][1]
ZL_ROT = math.atan2(_ux, _uz) % math.pi  # 券洞轴线对齐盬街
assert abs(round(ZL_ROT, 4) - ZL_ROT_PLAZA) < 1e-3, ('update ZL_ROT_PLAZA', ZL_ROT)
lx, lz = ll2xz(110.99099, 35.01529); gx, gz = ll2xz(110.9945, 35.0159)
landmarks = [
    dict(id='LM01', name='运城钟楼', kind='zhonglou', x=round(lx, 2), z=round(lz, 2), y=round(h_at(lx, lz), 2),
         base=20.8, baseH=8.8, top=28.82, rot=round(ZL_ROT, 4), note='台基8.8 m、脊刹28.82 m、城台约20.8 m见方（官方432.64 m²）；方向按十字券洞正南北'),
    dict(id='LM02', name='运城鼓楼', kind='gulou', x=round(gx, 2), z=round(gz, 2), y=round(h_at(gx, gz), 2),
         base=14.0, baseH=6.0, top=24.0, rot=0, note='通高24 m官方；城台尺寸【待确认】，此处14 m/6 m为占位'),
]
json.dump(landmarks, open(os.path.join(OUT, 'landmarks.json'), 'w'), ensure_ascii=False, indent=1)

# spawn: on 盬街 centreline ~45 m north of 钟楼, camera behind the player looking at the tower
gj = [r for r in roads if r['c'] == 'gujie'][0]['p']
ux, uz = gj[0][0] - gj[1][0], gj[0][1] - gj[1][1]; L = math.hypot(ux, uz); ux, uz = ux / L, uz / L
SPAWN = dict(x=round(lx + ux * 45, 1), z=round(lz + uz * 45, 1), yaw=round(math.atan2(ux, uz), 3))
meta = dict(origin=dict(lon=LON0, lat=LAT0, elev_m=round(ORIGIN_ELEV, 2), name='运城钟楼'),
            frame='x east m, z south m, y up m (relative to origin elev)', bbox_lonlat=BBOX,
            extent=dict(x0=round(X0, 2), x1=round(X1, 2), z0=round(Z0, 2), z1=round(Z1, 2)),
            terrain=dict(file='terrain.bin', nx=nx, nz=nz, step=STEP, x0=round(X0, 2), z0=round(Z0, 2)),
            ground=dict(file='ground.jpg', w=TW, h=TH, x0=round(X0, 2), z0=round(Z0, 2), x1=round(X0 + TW / SC, 2), z1=round(Z0 + TH / SC, 2)),
            spawn=SPAWN,
            sources=['OpenStreetMap contributors (ODbL)', 'Overture Maps / East Asian Buildings doi:10.5281/zenodo.8174931 (CC BY 4.0)',
                     '3D-GloBFP (Che et al. 2024, CC BY 4.0)', 'Mapzen/Tilezen Terrain Tiles (SRTM, public domain)',
                     'ESA WorldCover 2021 v200 (CC BY 4.0)'])
json.dump(meta, open(os.path.join(OUT, 'world.json'), 'w'), ensure_ascii=False, indent=1)
print('done')
