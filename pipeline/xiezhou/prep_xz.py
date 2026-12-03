#!/usr/bin/env python3
"""网上运城 city-7 · 解州 patch (关帝庙 + 解州镇): one 3.2 × 3.2 km square that is exactly the salt-lake far-backdrop chunk
(far.json: x0 −33823.52, z0 −11616.82, 100 m cells, 32-cell chunks → rows 224–256, cols 192–224) holding the temple.
city-8: built in the Pages / shots workflows from the ring source pack (pipeline/ring/prep_ring_src.py, pinned in
pipeline/ring/source.env, data-only branch city-src); app/public/data/xiezhou/ is no longer committed.

  python3 prep_xz.py PACK_DIR OUT_DIR
PACK_DIR: dem.npy/dem.json (Copernicus GLO-30 DSM crop), globfp.json (3D-GloBFP 2285 + 2307, CC BY 4.0), osm.json (OSM,
ODbL — roads, landuse, water, the 关帝庙 wall way 520809995)
OUT_DIR gets terrain.bin (float32, (n+1)² heights, 25 m, relative to the 钟楼 origin elevation like world.json), meta.json
(extent, grid, roads, landuse, water, temple wall polygon, sources) and buildings.json ({b: [{p, h, y}]}, GloBFP footprints
whose centroid lies in the square and outside the temple wall; h = GloBFP height, y = min terrain under the footprint).
"""
import json, math, os, sys
import numpy as np
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'ring'))
from srcpack import Pack, ll2xz, LON0, LAT0, MX, MY
PACK, OUT = sys.argv[1:3]; os.makedirs(OUT, exist_ok=True); SP = Pack(PACK)
xz2ll = lambda x, z: (x / MX + LON0, LAT0 - z / MY)
FX0, FZ0, FST, CH = -33823.52, -11616.82, 100.0, 32
X0, Z0 = FX0 + 192 * FST, FZ0 + 224 * FST; S = CH * FST; X1, Z1 = X0 + S, Z0 + S   # the far chunk (i0 224, j0 192)
STEP = 25.0; N = int(S / STEP)
# ---- terrain: GLO-30 (1″, pixel-is-point) bilinear at 25 m ----
xs = X0 + np.arange(N + 1) * STEP; zs = Z0 + np.arange(N + 1) * STEP
ZZ, XX = np.meshgrid(zs, xs, indexing='ij'); H = SP.h(XX, ZZ)
(H.astype(np.float32)).tofile(os.path.join(OUT, 'terrain.bin'))
def h_at(x, z): return SP.h(x, z)
print('terrain', H.shape, 'rel h', round(float(H.min()), 1), round(float(H.max()), 1))
# ---- OSM ----
roads, land, water, temple = [], [], [], None
W = {'trunk': 18, 'primary': 14, 'secondary': 12, 'tertiary': 9, 'residential': 6, 'unclassified': 6, 'service': 4, 'track': 3}
inb = lambda p: any(X0 - 50 < a < X1 + 50 and Z0 - 50 < b < Z1 + 50 for a, b in p)
for wid, t, p in SP.osm():
    if len(p) < 2 or not inb(p): continue
    p = [[round(a, 2), round(b, 2)] for a, b in p]
    if wid == '520809995': temple = p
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
B = []; inside_t = 0
for h, pts in SP.footprints():
    if len(pts) < 3: continue
    cx = sum(q[0] for q in pts) / len(pts); cz = sum(q[1] for q in pts) / len(pts)
    if not (X0 < cx < X1 and Z0 < cz < Z1): continue
    if temple and pip(cx, cz, temple): inside_t += 1; continue          # the hand-made 关帝庙 model replaces these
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
