#!/usr/bin/env python3
"""网上运城 city-7 · 解州 patch (关帝庙 + 解州镇): one 3.2 × 3.2 km square that is exactly the salt-lake far-backdrop chunk
(far.json: x0 −33823.52, z0 −11616.82, 100 m cells, 32-cell chunks → rows 224–256, cols 192–224) holding the temple.
Run once offline; output is small derived data committed like app/public/data/saltlake/* (no tiles, no reference images).

  python3 prep_xz.py RAW_DIR OSM_FILE OUT_DIR
RAW_DIR: cop30_N34_00_E110_00.tif (Copernicus GLO-30 DSM), g2307/*.shp (3D-GloBFP tile 2307, CC BY 4.0)
OSM_FILE: OSM API 0.6 map extract over the square (ODbL) — roads, landuse, water, the 关帝庙 wall (way 520809995)
OUT_DIR gets terrain.bin (float32, (n+1)² heights, 25 m, relative to the 钟楼 origin elevation like world.json), meta.json
(extent, grid, roads, landuse, water, temple wall polygon, sources) and buildings.json ({b: [{p, h, y}]}, GloBFP footprints
whose centroid lies in the square and outside the temple wall; h = GloBFP height, y = min terrain under the footprint).
"""
import json, math, os, sys, glob
import numpy as np, tifffile, shapefile
import xml.etree.ElementTree as ET
RAW, OSMF, OUT = sys.argv[1:4]; os.makedirs(OUT, exist_ok=True)
LON0, LAT0, ELEV0 = 110.99099, 35.01529, 362.75                       # world.json origin (运城钟楼)
MX = math.cos(math.radians(LAT0)) * 111320.0
MY = 110574.0 + (111694.0 - 110574.0) * math.sin(math.radians(LAT0)) ** 2
ll2xz = lambda lon, lat: ((lon - LON0) * MX, -(lat - LAT0) * MY)
xz2ll = lambda x, z: (x / MX + LON0, LAT0 - z / MY)
FX0, FZ0, FST, CH = -33823.52, -11616.82, 100.0, 32
X0, Z0 = FX0 + 192 * FST, FZ0 + 224 * FST; S = CH * FST; X1, Z1 = X0 + S, Z0 + S   # the far chunk (i0 224, j0 192)
STEP = 25.0; N = int(S / STEP)
# ---- terrain: GLO-30 (1″, pixel-is-point) bilinear at 25 m ----
dem = tifffile.imread(os.path.join(RAW, 'cop30_N34_00_E110_00.tif')).astype(np.float32)   # lat 35 … 34, lon 110 … 111
d = 1 / 3600.0
xs = X0 + np.arange(N + 1) * STEP; zs = Z0 + np.arange(N + 1) * STEP
ZZ, XX = np.meshgrid(zs, xs, indexing='ij'); LON = XX / MX + LON0; LAT = LAT0 - ZZ / MY
fc = (LON - 110) / d; fr = (35 - LAT) / d; c0 = np.floor(fc).astype(int); r0 = np.floor(fr).astype(int); tx = fc - c0; ty = fr - r0
H = (dem[r0, c0] * (1 - tx) * (1 - ty) + dem[r0, c0 + 1] * tx * (1 - ty) + dem[r0 + 1, c0] * (1 - tx) * ty + dem[r0 + 1, c0 + 1] * tx * ty) - ELEV0
(H.astype(np.float32)).tofile(os.path.join(OUT, 'terrain.bin'))
def h_at(x, z):
    j = np.clip((np.asarray(x) - X0) / STEP, 0, N - 1e-6); i = np.clip((np.asarray(z) - Z0) / STEP, 0, N - 1e-6)
    j0 = np.floor(j).astype(int); i0 = np.floor(i).astype(int); a = j - j0; b = i - i0
    return H[i0, j0] * (1 - a) * (1 - b) + H[i0, j0 + 1] * a * (1 - b) + H[i0 + 1, j0] * (1 - a) * b + H[i0 + 1, j0 + 1] * a * b
print('terrain', H.shape, 'rel h', round(float(H.min()), 1), round(float(H.max()), 1))
# ---- OSM ----
root = ET.parse(OSMF).getroot()
nodes = {n.get('id'): ll2xz(float(n.get('lon')), float(n.get('lat'))) for n in root.iter('node')}
roads, land, water, temple = [], [], [], None
W = {'trunk': 18, 'primary': 14, 'secondary': 12, 'tertiary': 9, 'residential': 6, 'unclassified': 6, 'service': 4, 'track': 3}
for w in root.iter('way'):
    t = {x.get('k'): x.get('v') for x in w.iter('tag')}; p = [nodes[n.get('ref')] for n in w.iter('nd') if n.get('ref') in nodes]
    if len(p) < 2: continue
    p = [[round(a, 2), round(b, 2)] for a, b in p]
    if w.get('id') == '520809995': temple = p
    elif t.get('highway') in W: roads.append(dict(c=t['highway'], n=t.get('name', ''), w=W[t['highway']], p=p))
    elif t.get('railway') == 'rail': roads.append(dict(c='rail', n=t.get('name', ''), w=5, p=p))
    elif t.get('natural') == 'water' or t.get('water') or t.get('landuse') in ('reservoir', 'basin'): water.append(dict(p=p))
    elif t.get('landuse') or t.get('leisure') or t.get('natural'): land.append(dict(k=t.get('landuse') or t.get('leisure') or t.get('natural'), p=p))
print('osm roads', len(roads), 'land', len(land), 'water', len(water), 'temple wall', len(temple or []))
# ---- 3D-GloBFP ----
def pip(x, z, p):
    ins = False
    for i in range(len(p)):
        (ax, az), (bx, bz) = p[i], p[i - 1]
        if (az > z) != (bz > z) and x < (bx - ax) * (z - az) / (bz - az) + ax: ins = not ins
    return ins
lo0, la1 = xz2ll(X0, Z0); lo1, la0 = xz2ll(X1, Z1); B = []; inside_t = 0
for f in glob.glob(os.path.join(RAW, 'g2307', '*.shp')):
    r = shapefile.Reader(f); fn = [x[0] for x in r.fields[1:]]
    for i, s in enumerate(r.iterShapes()):
        b = s.bbox
        if b[2] < lo0 or b[0] > lo1 or b[3] < la0 or b[1] > la1: continue
        pts = [ll2xz(*q) for q in s.points[:(s.parts[1] if len(s.parts) > 1 else None)]][:-1]
        if len(pts) < 3: continue
        cx = sum(q[0] for q in pts) / len(pts); cz = sum(q[1] for q in pts) / len(pts)
        if not (X0 < cx < X1 and Z0 < cz < Z1): continue
        if temple and pip(cx, cz, temple): inside_t += 1; continue          # the hand-made 关帝庙 model replaces these
        rec = dict(zip(fn, r.record(i))); h = float(rec.get('Height') or rec.get('height') or 3.0)
        P = np.array(pts); y = float(h_at(P[:, 0], P[:, 1]).min())
        B.append(dict(p=[[round(a, 1), round(c, 1)] for a, c in pts], h=round(max(2.5, h), 1), y=round(y, 2)))
print('globfp', len(B), 'dropped inside temple wall', inside_t)
json.dump(dict(b=B), open(os.path.join(OUT, 'buildings.json'), 'w'), separators=(',', ':'))
tc = [sum(q[0] for q in temple) / len(temple), sum(q[1] for q in temple) / len(temple)] if temple else None
json.dump(dict(frame='x east m, z south m, y up m relative to the 钟楼 origin (world.json)', extent=dict(x0=X0, z0=Z0, x1=X1, z1=Z1),
               terrain=dict(file='terrain.bin', n=N + 1, step=STEP), far_chunk=dict(i0=224, j0=192, n=CH),
               temple=dict(wall=temple, c=tc), roads=roads, land=land, water=water,
               sources=['Copernicus GLO-30 DSM (© DLR e.V. 2010-2014 and © Airbus Defence and Space GmbH 2014-2018, provided under COPERNICUS by the EU and ESA)',
                        '3D-GloBFP (Che et al. 2024, CC BY 4.0)', 'OpenStreetMap contributors (ODbL)']),
          open(os.path.join(OUT, 'meta.json'), 'w'), ensure_ascii=False, separators=(',', ':'))
