#!/usr/bin/env python3
"""网上运城 city-2 · source pack for pipeline/build_city.py (run once, offline; the pack is published as a GitHub Release
asset `city-src-v2` and fetched + cached by the Pages / shots workflows, so no tile binaries live in git).

  python3 prep_city_src.py RAW_DIR OUT_DIR [CMAB_SHP]

RAW_DIR holds the downloaded open data (not in the repo):
  cop30_N3{4,5}_00_E11{0,1}_00.tif   Copernicus GLO-30 DSM, https://copernicus-dem-30m.s3.amazonaws.com/ (Copernicus_DSM_COG_10_…_DEM)
  g2285/*.shp, g2307/*.shp           3D-GloBFP tiles 2285 / 2307 (figshare 54101471 / 54107147, CC BY 4.0)
  osm/m_*.osm                        OSM API 0.6 `map` extracts over the bbox below (ODbL)
CMAB_SHP: CMAB city 341 shapefile (processed_341_20211204_all.shp, figshare 27992417, CC BY 4.0)
WorldCover 2021 v200 is read straight from its public COG (byte ranges) on AWS.

OUT_DIR gets dem.npy + dem.json (GLO-30 crop, float32 m), wc.npy + wc_meta.json (WorldCover classes), osm_city.json
(roads / landuse / water / buildings with tags), buildings_city.json (merged footprints: OSM ▸ 3D-GloBFP ▸ CMAB, per
building source + confidence + both ML heights), buildings.csv.

city-2 extent: city-1's 12.8 × 12.8 km (far chunk rows 0–3, cols 9–12) + two 1.6 km tile rows south (z 1183 … 4383,
lat ≈ 34.976 … 35.005) so the city reaches the 盐池 north shore; footprints inside the north world rect and the salt-lake
strip rect are left to those layers.
"""
import json, math, os, sys, csv, collections, glob, io
import numpy as np

RAW, OUT = sys.argv[1], sys.argv[2]
CMAB = sys.argv[3] if len(sys.argv) > 3 else None
os.makedirs(OUT, exist_ok=True)
LON0, LAT0 = 110.99099, 35.01529
MX = math.cos(math.radians(LAT0)) * 111320.0
MY = 110574.0 + (111694.0 - 110574.0) * math.sin(math.radians(LAT0)) ** 2
ll2xz = lambda lon, lat: ((lon - LON0) * MX, -(lat - LAT0) * MY)
X0, X1, Z0, Z1 = -5023.52, 7776.48, -11616.82, 4383.18
NORTH = (-819.63, 2462.53, -2297.62, 1696.31)          # world.json extent (hand-built 钟楼 world)
STRIP = (-819.63, 3284.37, 1702.38, 3030.38)           # saltlake/meta.json extent (盐湖 south strip, own buildings)
BB = (X0 / MX + LON0 - 0.012, LAT0 - Z1 / MY - 0.006, X1 / MX + LON0 + 0.012, LAT0 - Z0 / MY + 0.006)   # lon0 lat0 lon1 lat1
print('bbox', [round(v, 4) for v in BB])
STEPS = set(os.environ.get('STEPS', 'dem,wc,gfp,osm,merge').split(','))

# ---------------- DEM crop ----------------
if 'dem' in STEPS:
    import tifffile
    d = 1 / 3600
    lat_top = math.ceil(BB[3] / 1) if False else 36
    rows = []
    for top in (36, 35):
        row = [tifffile.imread(os.path.join(RAW, 'cop30_N%02d_00_E%03d_00.tif' % (top - 1, lon))).astype(np.float32) for lon in (110, 111)]
        rows.append(np.concatenate(row, 1))
    full = np.concatenate(rows, 0)                       # lat 36 … 34, lon 110 … 112, pixel centres at k·d
    c0 = int((BB[0] - 110) / d); c1 = int((BB[2] - 110) / d) + 2
    r0 = int((36 - BB[3]) / d); r1 = int((36 - BB[1]) / d) + 2
    dem = np.ascontiguousarray(full[r0:r1, c0:c1]); del full
    np.save(os.path.join(OUT, 'dem.npy'), dem)
    json.dump(dict(lon0=110 + c0 * d, lat0=36 - r0 * d, deg=d, shape=dem.shape, src='Copernicus GLO-30 DSM, pixel-is-point'), open(os.path.join(OUT, 'dem.json'), 'w'))
    print('dem', dem.shape)

# ---------------- WorldCover crop (public COG, byte ranges) ----------------
if 'wc' in STEPS:
    import requests, tifffile
    class RangeFile(io.RawIOBase):
        def __init__(s, url): s.url = url; s.pos = 0; s.size = int(requests.head(url, timeout=30).headers['Content-Length']); s.cache = {}
        def seekable(s): return True
        def readable(s): return True
        def tell(s): return s.pos
        def seek(s, o, w=0): s.pos = o if w == 0 else (s.pos + o if w == 1 else s.size + o); return s.pos
        def read(s, n=-1):
            if n < 0: n = s.size - s.pos
            B = 1 << 16; out = b''; p = s.pos; end = min(s.pos + n, s.size)
            while p < end:
                b = p // B
                if b not in s.cache: s.cache[b] = requests.get(s.url, headers={'Range': f'bytes={b * B}-{min((b + 1) * B, s.size) - 1}'}, timeout=60).content
                c = s.cache[b]; off = p - b * B; take = min(end - p, len(c) - off); out += c[off:off + take]; p += take
            s.pos = p; return out
        def readinto(s, b): dd = s.read(len(b)); b[:len(dd)] = dd; return len(dd)
    def crop(url, lon0, lat0, lon1, lat1, tile_lon0, tile_lat_top, deg):
        f = RangeFile(url); tf = tifffile.TiffFile(f); p = tf.pages[0]
        tw, th = p.tilewidth, p.tilelength; W, H = p.imagewidth, p.imagelength
        c0 = max(0, int((lon0 - tile_lon0) / deg)); c1 = min(W, int(math.ceil((lon1 - tile_lon0) / deg)))
        r0 = max(0, int((tile_lat_top - lat1) / deg)); r1 = min(H, int(math.ceil((tile_lat_top - lat0) / deg)))
        out = np.zeros((r1 - r0, c1 - c0), p.dtype); ntx = math.ceil(W / tw)
        for ty in range(r0 // th, (r1 - 1) // th + 1):
            for tx in range(c0 // tw, (c1 - 1) // tw + 1):
                i = ty * ntx + tx; f.seek(p.dataoffsets[i]); data = f.read(p.databytecounts[i])
                a, _, _ = p.decode(data, i); a = a.reshape(a.shape[-3], a.shape[-2]) if a.ndim > 2 else a
                ys, xs = ty * th, tx * tw; y0, y1 = max(r0, ys), min(r1, ys + th); x0, x1 = max(c0, xs), min(c1, xs + tw)
                out[y0 - r0:y1 - r0, x0 - c0:x1 - c0] = a[y0 - ys:y1 - ys, x0 - xs:x1 - xs]
        return out, (tile_lon0 + c0 * deg, tile_lat_top - r0 * deg)
    deg = 1 / 12000
    U = 'https://esa-worldcover.s3.eu-central-1.amazonaws.com/v200/2021/map/ESA_WorldCover_10m_2021_v200_{}_Map.tif'
    a, o1 = crop(U.format('N33E108'), BB[0], BB[1], 111.0, BB[3], 108, 36, deg)
    b, o2 = crop(U.format('N33E111'), 111.0, BB[1], BB[2], BB[3], 111, 36, deg)
    h = min(a.shape[0], b.shape[0]); w = np.concatenate([a[:h], b[:h]], 1)
    np.save(os.path.join(OUT, 'wc.npy'), w); json.dump(dict(lon0=o1[0], lat_top=o1[1], deg=deg, shape=w.shape), open(os.path.join(OUT, 'wc_meta.json'), 'w'))
    print('wc', w.shape)

# ---------------- 3D-GloBFP clip ----------------
gfp_path = os.path.join(OUT, '_globfp.json')
if 'gfp' in STEPS:
    import shapefile
    G = []
    for f in sorted(glob.glob(os.path.join(RAW, 'g2285', '*.shp')) + glob.glob(os.path.join(RAW, 'g2307', '*.shp'))):
        r = shapefile.Reader(f); fn = [x[0] for x in r.fields[1:]]
        for i, s in enumerate(r.iterShapes()):
            b = s.bbox
            if b[2] < BB[0] or b[0] > BB[2] or b[3] < BB[1] or b[1] > BB[3]: continue
            rec = dict(zip(fn, r.record(i)))
            G.append(dict(h=rec.get('Height') or rec.get('height'), p=[[round(v, 7) for v in pt] for pt in s.points[:(s.parts[1] if len(s.parts) > 1 else None)]]))
    json.dump(G, open(gfp_path, 'w')); print('globfp', len(G))

# ---------------- OSM parse ----------------
if 'osm' in STEPS:
    import xml.etree.ElementTree as ET
    nodes = {}; ways = {}; rels = {}
    for f in sorted(glob.glob(os.path.join(RAW, 'osm', 'm_*.osm'))):
        for ev, el in ET.iterparse(f):
            if el.tag == 'node': nodes[el.get('id')] = (float(el.get('lon')), float(el.get('lat'))); el.clear()
            elif el.tag == 'way': ways[el.get('id')] = dict(nd=[n.get('ref') for n in el.findall('nd')], t={t.get('k'): t.get('v') for t in el.findall('tag')}); el.clear()
            elif el.tag == 'relation': rels[el.get('id')] = dict(m=[(m.get('type'), m.get('ref'), m.get('role')) for m in el.findall('member')], t={t.get('k'): t.get('v') for t in el.findall('tag')}); el.clear()
    coords = lambda w: [nodes[n] for n in w['nd'] if n in nodes]
    B, R, L, W = [], [], [], []
    for wid, w in sorted(ways.items()):
        t = w['t']; c = coords(w)
        if len(c) < 2: continue
        if 'building' in t or 'building:part' in t:
            if len(c) >= 4: B.append(dict(id='w' + wid, t=t, p=c))
        elif 'highway' in t: R.append(dict(id='w' + wid, t={k: t[k] for k in t if k in ('highway', 'name', 'lanes', 'width', 'bridge', 'tunnel', 'layer', 'oneway')}, p=c))
        elif t.get('waterway') or t.get('natural') == 'water' or t.get('water'): W.append(dict(id='w' + wid, t=t, p=c))
        elif t.get('landuse') or t.get('leisure') or t.get('natural') or t.get('amenity') in ('school', 'university', 'hospital', 'parking'):
            if len(c) >= 4: L.append(dict(id='w' + wid, t=t, p=c))
        elif t.get('railway'): R.append(dict(id='w' + wid, t={'railway': t['railway'], 'name': t.get('name', '')}, p=c))
    for rid, r in sorted(rels.items()):
        t = r['t']
        if t.get('type') != 'multipolygon': continue
        for ty, ref, role in r['m']:
            if ty != 'way' or role != 'outer' or ref not in ways: continue
            c = coords(ways[ref])
            if len(c) < 4 or c[0] != c[-1]: continue
            dd = dict(id='r' + rid, t=t, p=c)
            if 'building' in t: B.append(dd)
            elif t.get('natural') == 'water' or t.get('water'): W.append(dd)
            elif t.get('landuse') or t.get('leisure') or t.get('natural'): L.append(dd)
    json.dump(dict(buildings=B, roads=R, landuse=L, water=W), open(os.path.join(OUT, 'osm_city.json'), 'w'), separators=(',', ':'))
    print('osm bld', len(B), 'roads', len(R), 'landuse', len(L), 'water', len(W), 'levels-tagged', sum('building:levels' in b['t'] for b in B))

# ---------------- merge: OSM ▸ 3D-GloBFP ▸ CMAB ----------------
if 'merge' in STEPS:
    import shapefile
    from shapely.geometry import Polygon
    from shapely.strtree import STRtree
    from shapely.validation import make_valid
    from pyproj import Transformer
    in_rect = lambda x, z, r: r[0] <= x <= r[1] and r[2] <= z <= r[3]
    def poly_xz(pts):
        q = [ll2xz(*p) for p in pts]
        try:
            P = Polygon(q)
            if not P.is_valid:
                P = make_valid(P); P = max(getattr(P, 'geoms', [P]), key=lambda g: g.area) if P.geom_type != 'Polygon' else P
            return P if P.geom_type == 'Polygon' and P.area > 0 else None
        except Exception: return None
    G = json.load(open(gfp_path)); gp, gh = [], []
    for g in G:
        P = poly_xz(g['p'])
        if P is None: continue
        c = P.centroid
        if not (X0 <= c.x <= X1 and Z0 <= c.y <= Z1): continue
        gp.append(P); gh.append(float(g['h']) if g['h'] is not None else None)
    cp, cr = [], []
    if CMAB:
        T = Transformer.from_crs(3857, 4326, always_xy=True)
        r = shapefile.Reader(CMAB, encoding='utf-8'); fn = [f[0] for f in r.fields[1:]]
        for sr in r.iterShapeRecords():
            s = sr.shape; pts = s.points[:(s.parts[1] if len(s.parts) > 1 else None)]
            P = poly_xz([T.transform(x, y) for x, y in pts])
            if P is None: continue
            c = P.centroid
            if not (X0 - 200 <= c.x <= X1 + 200 and Z0 - 200 <= c.y <= Z1 + 200): continue
            cp.append(P); cr.append(dict(zip(fn, sr.record)))
    ctree = STRtree(cp) if cp else None
    O = json.load(open(os.path.join(OUT, 'osm_city.json')))['buildings']; op, ot = [], []
    for b in O:
        P = poly_xz(b['p'])
        if P is not None: op.append(P); ot.append(b)
    print('globfp', len(gp), 'cmab', len(cp), 'osm', len(op))
    def osm_h(t):
        for k in ('height', 'building:height'):
            if k in t:
                try: return float(t[k].replace('m', '').strip()), 'osm:height'
                except ValueError: pass
        if 'building:levels' in t:
            try: return float(t['building:levels']) * 3.0, 'osm:levels'
            except ValueError: pass
        return None, None
    def est_h(area, func):   # 【估】 by type when nothing else
        if func in ('Industrial',): return 8.0
        return 4.0 if area < 120 else 7.0 if area < 400 else 10.0
    def roof_type(h, area, func, osmt):
        rs = (osmt or {}).get('roof:shape')
        if rs: return rs
        if func == 'Industrial' and area > 1500: return 'flat_ind'
        if h <= 7.5 and area < 220: return 'gable'
        if h >= 15: return 'flat_parapet'
        return 'flat'
    out = []; stats = collections.Counter(); seen = set()
    def add(P, src, h, hsrc, conf, func, cmh, gfh, osmid, osmt):
        c = P.centroid
        if in_rect(c.x, c.y, NORTH): stats['skip_north'] += 1; return
        if in_rect(c.x, c.y, STRIP): stats['skip_strip'] += 1; return
        if not (X0 <= c.x <= X1 and Z0 <= c.y <= Z1): stats['skip_out'] += 1; return
        if P.area < 8: stats['skip_tiny'] += 1; return
        key = (round(c.x, 1), round(c.y, 1))
        if key in seen: stats['skip_dup'] += 1; return
        seen.add(key)
        lv = None
        if osmt and 'building:levels' in osmt:
            try: lv = int(float(osmt['building:levels']))
            except ValueError: pass
        out.append(dict(i=len(out), src=src, x=round(c.x, 1), z=round(c.y, 1), a=round(P.area, 1), h=round(h, 1), hs=hsrc, conf=conf, fn=func or '',
                        cmab_h=cmh, gfp_h=gfh, osm=osmid or '', roof=roof_type(h, P.area, func, osmt), lv=lv, name=(osmt or {}).get('name', ''),
                        p=[[round(x, 2), round(z, 2)] for x, z in list(P.exterior.coords)[:-1]]))
        stats['src_' + src] += 1; stats['h_' + hsrc] += 1
    gtree = STRtree(gp); g_taken = set()
    for P, b in zip(op, ot):
        h, hs = osm_h(b['t']); conf = 'high' if hs == 'osm:height' else 'med' if hs else None
        gfh = []
        for gi in gtree.query(P):
            if P.contains(gp[gi].centroid): g_taken.add(int(gi)); gfh.append((gp[gi].area, gh[gi]))
        cm = [int(ci) for ci in ctree.query(P) if P.contains(cp[ci].centroid)] if ctree else []
        cmh = max((cr[ci]['Height'] for ci in cm), default=None); func = cr[cm[0]]['Function'] if cm else None
        gfa = sum(a * hh for a, hh in gfh if hh) / max(1e-9, sum(a for a, hh in gfh if hh)) if any(hh for a, hh in gfh) else None
        if h is None and gfa: h, hs, conf = gfa, 'globfp', 'ml'
        if h is None and cmh: h, hs, conf = cmh, 'cmab', 'ml'
        if h is None: h, hs, conf = est_h(P.area, func), 'est', 'low'
        add(P, 'osm', h, hs, conf, func or b['t'].get('building'), round(cmh, 1) if cmh else None, round(gfa, 1) if gfa else None, b['id'], b['t'])
    for gi, P in enumerate(gp):
        if gi in g_taken: continue
        cm = [int(ci) for ci in ctree.query(P.centroid.buffer(0.5)) if cp[ci].contains(P.centroid)] if ctree else []
        cmh = cr[cm[0]]['Height'] if cm else None; func = cr[cm[0]]['Function'] if cm else None
        h = gh[gi]
        if h and h > 0: hs, conf = 'globfp', 'ml'      # city-2 check (work/city-2/height_cmp): GloBFP kept as first ML source
        elif cmh: h, hs, conf = cmh, 'cmab', 'ml'
        else: h, hs, conf = est_h(P.area, func), 'est', 'low'
        add(P, 'globfp', h, hs, conf, func, round(cmh, 1) if cmh else None, round(gh[gi], 1) if gh[gi] else None, None, None)
    if cp:
        allp = gp + op; atree = STRtree(allp)
        for ci, P in enumerate(cp):
            if any(allp[k].intersects(P) for k in atree.query(P)): continue
            add(P, 'cmab', float(cr[ci]['Height']), 'cmab', 'ml', cr[ci]['Function'], round(cr[ci]['Height'], 1), None, None, None)
    print(dict(stats))
    json.dump(out, open(os.path.join(OUT, 'buildings_city.json'), 'w'), separators=(',', ':'), ensure_ascii=False)
    with open(os.path.join(OUT, 'buildings.csv'), 'w', newline='') as f:
        w = csv.writer(f); w.writerow(['i', 'footprint_src', 'x_m', 'z_m', 'area_m2', 'height_m', 'height_src', 'confidence', 'function', 'cmab_h', 'globfp_h', 'osm_id', 'osm_levels', 'roof', 'name'])
        for b in out: w.writerow([b['i'], b['src'], b['x'], b['z'], b['a'], b['h'], b['hs'], b['conf'], b['fn'], b['cmab_h'], b['gfp_h'], b['osm'], b['lv'] or '', b['roof'], b['name']])
    n = len(out); hs = collections.Counter(b['hs'] for b in out)
    print('N', n, {k: (v, round(v / n * 100, 1)) for k, v in hs.items()})
