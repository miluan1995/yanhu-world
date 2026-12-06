#!/usr/bin/env python3
"""网上运城 city-8 (v0.21) · village ring ≤ 8 km round the core + the G521 运潼线 corridor core → 解州.
Built in the Pages / shots workflows from the ring source pack (prep_ring_src.py; nothing generated is committed).

  python3 build_ring.py PACK_DIR OUT_DIR      → OUT_DIR/index.json + r_<row>_<col>.json (+ .bin terrain for 'far' patches)

A patch is one 3.2 km chunk of the salt-lake far grid (far.json, 32 × 100 m). Chunks were picked from 3D-GloBFP counts:
  ring     = chunks outside the city tiles (rows 0–4 × cols 9–12) whose nearest point is ≤ 8 km from 钟楼 and that hold
             buildings: col 8 rows 1–4 (west), col 13 rows 2–4 (east), row 5 cols 8–12 + row 6 cols 9–10 (south of 盐池)
  corridor = the chunks OSM G521 运潼线 (trunk) crosses between the city and the 解州 patch: (5,8) (5,7) (6,7) (7,7)
kind 'far'  (chunk drawn by the 100–400 m far backdrop): own GLO-30 ground at 25 m (terrain .bin), the far chunk is
            discarded under it once loaded (saltlake.js holes)
kind 'face' (chunk inside the GLO-30 中条山 face grid, face.json far_rows/cols): no ground of its own, buildings + roads on
            GLO-30 heights over the face mesh; the WorldCover village instances inside are discarded once loaded
Buildings: every 3D-GloBFP footprint whose centroid lies in the chunk (LOD2-like extrusions, 1 draw per patch), height =
GloBFP, base = min GLO-30 under the footprint. Roads: OSM highway / rail ways clipped to the chunk, densified to 25 m,
with GLO-30 heights. Load radius R (m from the chunk edge): 2000; the six south-of-盐池 chunks 600 (the fixed review shots
on the causeway are 1.1–2.2 km from them and keep the WorldCover villages, v0.20 budget).
"""
import json, os, sys, math
import numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from srcpack import Pack, chunk_rect
PACK, OUT = sys.argv[1:3]; os.makedirs(OUT, exist_ok=True); SP = Pack(PACK)
RING = [(1, 8), (2, 8), (3, 8), (4, 8), (2, 13), (3, 13), (4, 13), (5, 8), (5, 9), (5, 10), (5, 11), (5, 12), (6, 9), (6, 10)]
CORR = [(5, 7), (6, 7), (7, 7)]
# globfp-1 (12-06): fill chunks — 3D-GloBFP footprints of the 运城 box 110.90–111.10 E × 34.95–35.10 N that no layer drew
# (city rect / ring / district all skipped them: NW (0,8), NE (0,13) (1,13), W edge (1–4,7)); same ring pack, no new data
FILL = [(0, 8), (0, 13), (1, 13), (1, 7), (2, 7), (3, 7), (4, 7)]
LAKE = {(5, 9), (5, 10), (5, 11), (5, 12), (6, 9), (6, 10)}
FACE = lambda i, j: 4 <= i < 11 and 8 <= j < 17          # face.json far_rows 128–352, far_cols 256–544 (/ 32)
W = {'motorway': 24, 'trunk': 18, 'primary': 14, 'secondary': 12, 'tertiary': 9, 'motorway_link': 8, 'trunk_link': 8, 'primary_link': 8,
     'residential': 6, 'unclassified': 6, 'service': 4, 'track': 3}
STEP = 25.0; N = 128
fps = SP.footprints()
C = np.array([[sum(q[0] for q in p) / len(p), sum(q[1] for q in p) / len(p)] for h, p in fps])
ways = SP.osm(); idx = []
def clip_dense(p, x0, z0, x1, z1, m=30.0):
    out, cur = [], []
    for k in range(len(p) - 1):
        (ax, az), (bx, bz) = p[k], p[k + 1]; L = math.hypot(bx - ax, bz - az); n = max(1, int(L / STEP))
        for s in range(n + (k == len(p) - 2)):
            t = s / n; x = ax + (bx - ax) * t; z = az + (bz - az) * t
            if x0 - m < x < x1 + m and z0 - m < z < z1 + m: cur.append((x, z))
            elif cur: (out.append(cur) if len(cur) > 1 else None); cur = []
    if len(cur) > 1: out.append(cur)
    return out
for (i, j) in RING + CORR + FILL:
    x0, z0, x1, z1 = chunk_rect(i, j); kind = 'face' if FACE(i, j) else 'far'
    name = 'r_%d_%d' % (i, j); P = dict(i=i, j=j, kind=kind, set='corridor' if (i, j) in CORR or (i, j) == (5, 8) else 'fill' if (i, j) in FILL else 'ring',
                                        R=600 if (i, j) in LAKE else 2000, extent=dict(x0=round(x0, 2), z0=round(z0, 2), x1=round(x1, 2), z1=round(z1, 2)))
    if kind == 'far':
        xs = x0 + np.arange(N + 1) * STEP; zs = z0 + np.arange(N + 1) * STEP; ZZ, XX = np.meshgrid(zs, xs, indexing='ij')
        SP.h(XX, ZZ).astype(np.float32).tofile(os.path.join(OUT, name + '.bin')); P['terrain'] = dict(file=name + '.bin', n=N + 1, step=STEP)
    sel = np.nonzero((C[:, 0] > x0) & (C[:, 0] < x1) & (C[:, 1] > z0) & (C[:, 1] < z1))[0]; B = []
    for k in sel:
        h, p = fps[k]
        if len(p) < 3: continue
        A = np.array(p); y = float(SP.h(A[:, 0], A[:, 1]).min())
        B.append([round(max(2.5, h), 1), round(y, 1), [v for q in p for v in (round(q[0] - x0, 1), round(q[1] - z0, 1))]])
    R = []
    for wid, t, p in ways:
        c = t.get('highway'); c = c if c in W else ('rail' if t.get('railway') == 'rail' else None)
        if not c or len(p) < 2: continue
        for seg in clip_dense(p, x0, z0, x1, z1):
            A = np.array(seg); Y = SP.h(A[:, 0], A[:, 1])
            R.append(dict(c=c, w=W.get(c, 5), n=t.get('name', '') or t.get('ref', ''), p=[v for (x, z), y in zip(seg, Y) for v in (round(x - x0, 1), round(float(y), 1), round(z - z0, 1))]))
    P['b'] = B; P['roads'] = R
    json.dump(P, open(os.path.join(OUT, name + '.json'), 'w'), ensure_ascii=False, separators=(',', ':'))
    e = {k: v for k, v in P.items() if k not in ('b', 'roads')}; e.update(file=name + '.json', nb=len(B), nr=len(R), bytes=os.path.getsize(os.path.join(OUT, name + '.json'))); idx.append(e)
    print(name, kind, P['set'], 'buildings', len(B), 'roads', len(R), 'KB', e['bytes'] // 1000)
json.dump(dict(frame='x east m, z south m, y up m relative to the 钟楼 origin (world.json); patch coordinates relative to extent x0/z0',
               patches=idx, sources=['Copernicus GLO-30 DSM (© DLR e.V. 2010-2014 and © Airbus Defence and Space GmbH 2014-2018, provided under COPERNICUS by the EU and ESA)',
                                     '3D-GloBFP (Che et al. 2024, CC BY 4.0)', 'OpenStreetMap contributors (ODbL)']),
          open(os.path.join(OUT, 'index.json'), 'w'), ensure_ascii=False, separators=(',', ':'))
print('patches', len(idx), 'buildings', sum(e['nb'] for e in idx), 'MB', round(sum(e['bytes'] for e in idx) / 1e6, 2))
