#!/usr/bin/env python3
"""网上运城 city-8 (v0.21) · ring source pack: the open-data inputs of the 解州 patch (pipeline/xiezhou/prep_xz.py) and
of the village ring / road corridor (pipeline/ring/build_ring.py), cropped to lon 110.79–111.12, lat 34.88–35.13.
Run once offline; the tarball lives on the data-only branch `city-src` (never merged), pinned in pipeline/ring/source.env,
and the Pages / shots workflows build app/public/data/{xiezhou,ring}/ from it (nothing generated is committed).

  python3 prep_ring_src.py RAW_DIR OSM_GLOB OUT_DIR
RAW_DIR: cop30_N3{4,5}_00_E11{0,1}_00.tif (Copernicus GLO-30 DSM), g2285/*.shp + g2307/*.shp (3D-GloBFP, CC BY 4.0)
OSM_GLOB: OSM API 0.6 `map` extracts (ODbL), quoted glob
OUT_DIR gets dem.npy (int16 decimetres, GLO-30 1″ pixel-is-point crop) + dem.json, globfp.json (footprints as lon/lat
rings ×1e6 ints + GloBFP height), osm.json (highway / railway / water / landuse / leisure / natural ways with the few
tags used + the nodes as lon/lat ×1e7 ints).
"""
import json, os, sys, glob, struct
import numpy as np, tifffile, shapefile
import xml.etree.ElementTree as ET
RAW, OSMG, OUT = sys.argv[1:4]; os.makedirs(OUT, exist_ok=True)
LO0, LO1, LA0, LA1 = 110.79, 111.12, 34.88, 35.13
STEPS = set(os.environ.get('STEPS', 'dem,gfp,osm').split(','))
d = 1 / 3600.0
if 'dem' in STEPS:
    rows = []
    for top in (36, 35):
        rows.append(np.concatenate([tifffile.imread(os.path.join(RAW, 'cop30_N%02d_00_E%03d_00.tif' % (top - 1, lon))).astype(np.float32) for lon in (110, 111)], 1))
    full = np.concatenate(rows, 0)   # top-left pixel centre (110, 36); tiles share no edge pixel (3600 px each)
    c0 = int((LO0 - 110) / d); c1 = int((LO1 - 110) / d) + 2; r0 = int((36 - LA1) / d); r1 = int((36 - LA0) / d) + 2
    dem = np.round(full[r0:r1, c0:c1] * 10).astype(np.int16); del full
    np.save(os.path.join(OUT, 'dem.npy'), dem)
    json.dump(dict(lon0=110 + c0 * d, lat0=36 - r0 * d, deg=d, shape=list(dem.shape), scale=0.1, src='Copernicus GLO-30 DSM, pixel-is-point, int16 dm'), open(os.path.join(OUT, 'dem.json'), 'w'))
    print('dem', dem.shape)
if 'gfp' in STEPS:
    B = []
    for f in sorted(glob.glob(os.path.join(RAW, 'g2285', '*.shp')) + glob.glob(os.path.join(RAW, 'g2307', '*.shp'))):
        shx = np.fromfile(f[:-4] + '.shx', dtype='>i4', offset=100).reshape(-1, 2)
        mm = np.memmap(f, dtype=np.uint8, mode='r'); off = shx[:, 0].astype(np.int64) * 2 + 12   # record header 8 + shape type 4
        bb = np.stack([np.frombuffer(mm[o:o + 32].tobytes(), '<f8') for o in off]) if len(off) < 0 else None
        idx = (off[:, None] + np.arange(32)[None, :]); bb = np.frombuffer(np.ascontiguousarray(mm[idx]).tobytes(), '<f8').reshape(-1, 4)
        sel = np.nonzero((bb[:, 2] > LO0) & (bb[:, 0] < LO1) & (bb[:, 3] > LA0) & (bb[:, 1] < LA1))[0]
        r = shapefile.Reader(f); fn = [x[0] for x in r.fields[1:]]; hi = [k for k, n in enumerate(fn) if n.lower() == 'height']
        for i in sel:
            s = r.shape(int(i)); pts = s.points[:(s.parts[1] if len(s.parts) > 1 else None)]
            if len(pts) < 4: continue
            rec = r.record(int(i)); h = float(rec[hi[0]]) if hi else 3.0
            B.append([round(h, 1), [[round(x * 1e6), round(y * 1e6)] for x, y in pts[:-1]]])
        print(os.path.basename(f), 'records', len(shx), 'in box', len(sel))
    json.dump(dict(src='3D-GloBFP (Che et al. 2024, figshare, CC BY 4.0) tiles 2285 + 2307; [height m, ring lon/lat ×1e6]', b=B), open(os.path.join(OUT, 'globfp.json'), 'w'), separators=(',', ':'))
    print('globfp', len(B))
if 'osm' in STEPS:
    nodes, ways, keep = {}, {}, ('highway', 'railway', 'natural', 'water', 'landuse', 'leisure', 'name', 'ref', 'building')
    for f in sorted(glob.glob(OSMG)):
        rt = ET.parse(f).getroot()
        for n in rt.iter('node'): nodes[n.get('id')] = (round(float(n.get('lon')) * 1e7), round(float(n.get('lat')) * 1e7))
        for w in rt.iter('way'):
            t = {x.get('k'): x.get('v') for x in w.iter('tag') if x.get('k') in keep}
            if not any(k in t for k in ('highway', 'railway', 'natural', 'water', 'landuse', 'leisure')) and w.get('id') != '520809995': continue
            ways[w.get('id')] = dict(t=t, n=[x.get('ref') for x in w.iter('nd')])
    used = {r for w in ways.values() for r in w['n']}
    json.dump(dict(src='© OpenStreetMap contributors, ODbL (API 0.6 map extracts, 2026-12-03/04)', nodes={k: v for k, v in nodes.items() if k in used}, ways=ways),
              open(os.path.join(OUT, 'osm.json'), 'w'), separators=(',', ':'), ensure_ascii=False)
    print('osm ways', len(ways), 'nodes', len(used))
