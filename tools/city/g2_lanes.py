#!/usr/bin/env python3
"""网上运城 city-zone-1 G2 · inner lanes of the active area from the gaps between building footprints (offline, run by hand).

  python3 tools/city/g2_lanes.py SRC_DIR            → tools/city/p1_lanes.json (committed; build_city reads it when CITY_ZONE=1)

OSM has only the arterials in P1 (no 巷 / 小区路), so the street blocks were 200 m cells (G1). Here the lanes come from the open
space itself: footprints after Z2/Z3/G2-seal (same calls as build_city) and the carriageway+sidewalk bands are rasterized at
1 m; open = inside the area, not building, not road band. Its medial axis (skimage skeletonize on the open mask, width = 2 ×
Euclidean distance to the nearest building / road edge) is kept where the open strip is LANE_W m wide — narrower is a gap
between two houses, wider is a yard / field / square (no lane centre). Skeleton pixels are traced into polylines between
junctions / ends, simplified (1.5 m), spurs < MIN_SPUR m dropped, ends within 10 m of a road band extended onto it.
Each lane: centreline (x, z m, city frame), width = median open width along it clipped to [3, 6] m 【估】, length.
Needs numpy, scipy, scikit-image, shapely (not in CI: the result is committed). Inputs are GloBFP / CMAB / OSM footprints
(CC BY 4.0 / ODbL) — no imagery pixels; Esri World Imagery z17 was only looked at to check the result (REPORT §G2).
"""
import json, math, os, sys, importlib.util
import numpy as np
from scipy import ndimage
from skimage.morphology import skeletonize
from shapely.geometry import LineString, Polygon, Point, box
from shapely.ops import unary_union
from PIL import Image, ImageDraw

HERE = os.path.dirname(os.path.abspath(__file__))
LANE_W = (2.6, 9.0)   # open-strip width that has a lane centre 【估】
MIN_SPUR, MIN_LANE, STREET_MIN = 18.0, 25.0, 50.0
RUN_MIN, RUN_GAP = 40, 7   # street trace: min straight run, max gap (m) 【估】
def main(SRC, dst=os.path.join(HERE, 'p1_lanes.json')):
    sp = importlib.util.spec_from_file_location('zones', os.path.join(HERE, 'zones.py')); ZM = importlib.util.module_from_spec(sp); sp.loader.exec_module(ZM)
    B = json.load(open(os.path.join(SRC, 'buildings_city.json'))); osm = json.load(open(os.path.join(SRC, 'osm_city.json')))
    Z = ZM.zones(B, osm); B, _ = ZM.z2(B, osm['roads'], Z['by_id']); B, _ = ZM.z3(B, osm['roads'], Z['by_id'], Z['blocks'])
    B, _ = ZM.g2_clean(B); B, _ = ZM.g2_seal(B, osm['roads'], Z['by_id'])
    G = ZM.AREA; x0, z0, x1, z1 = G.bounds; x0 -= 20; z0 -= 20; x1 += 20; z1 += 20; S = 1.0
    W, H = int((x1 - x0) / S), int((z1 - z0) / S)
    px = lambda x, z: ((x - x0) / S, (z - z0) / S)
    bim = Image.new('L', (W, H), 0); d = ImageDraw.Draw(bim)
    for b in B:
        if x0 - 50 < b['x'] < x1 + 50 and z0 - 50 < b['z'] < z1 + 50: d.polygon([px(*q) for q in b['p']], fill=255)
    rim = Image.new('L', (W, H), 0); dr = ImageDraw.Draw(rim)
    ZW = ZM.dual_widths(osm['roads'], ZM.pairs(osm['roads']), G)
    segs = ZM._segs(osm['roads'], G.buffer(300), ZW)
    band = unary_union([L.buffer(hw + sw, cap_style=2, join_style=2) for _, L, hw, sw in segs]).intersection(box(x0, z0, x1, z1))
    for g in getattr(band, 'geoms', [band]):
        if g.geom_type == 'Polygon': dr.polygon([px(*q) for q in g.exterior.coords], fill=255)
    aim = Image.new('L', (W, H), 0); ImageDraw.Draw(aim).polygon([px(*q) for q in G.exterior.coords], fill=255)
    bld, rd, ins = np.asarray(bim) > 0, np.asarray(rim) > 0, np.asarray(aim) > 0
    opn = ~bld & ~rd
    dt = ndimage.distance_transform_edt(opn) * S
    sk = skeletonize(opn & ins)
    wid = 2 * dt
    keep = sk & (wid >= LANE_W[0]) & (wid <= LANE_W[1])
    out = trace(keep, wid, x0, z0, S)
    st = streets_esri(os.environ.get('ESRI_DIR'), x0, z0, W, H, S, bld, rd, ins) if os.environ.get('ESRI_DIR') else []
    return finish(out, st, band, G, dst)

def trace(keep, wid, x0, z0, S, min_spur=MIN_SPUR, wclip=(3.0, 6.0)):
    """skeleton pixels → polylines between junctions / ends (spurs < min_spur dropped), width = median open width."""
    yy, xx = np.nonzero(keep); P = set(zip(yy.tolist(), xx.tolist()))
    nb = lambda p: [(p[0] + a, p[1] + b) for a in (-1, 0, 1) for b in (-1, 0, 1) if (a or b) and (p[0] + a, p[1] + b) in P]
    deg = {p: len(nb(p)) for p in P}
    nodes = {p for p, k in deg.items() if k != 2}
    seen_e = set(); lines = []
    def walk(a, b):
        path = [a, b]; prev, cur = a, b
        while cur not in nodes:
            nx = [q for q in nb(cur) if q != prev and q not in path[-3:]]
            if not nx: break
            prev, cur = cur, nx[0]; path.append(cur)
        return path
    for a in nodes:
        for b in nb(a):
            if (a, b) in seen_e: continue
            path = walk(a, b); seen_e.add((a, b)); seen_e.add((path[-1], path[-2]) if len(path) > 1 else (a, b))
            lines.append(path)
    # pure loops (no nodes)
    used = {q for L in lines for q in L}
    for p in P - used:
        if p in used: continue
        nx = nb(p)
        if nx: path = walk(p, nx[0]); used |= set(path); lines.append(path)
    out = []
    endc = {}
    for L in lines:
        for e in (L[0], L[-1]): endc[e] = endc.get(e, 0) + 1
    for L in lines:
        if len(L) < 2: continue
        pts = [(x0 + (c + 0.5) * S, z0 + (r + 0.5) * S) for r, c in L]
        ls = LineString(pts)
        dangling = deg.get(L[0], 0) <= 1 or deg.get(L[-1], 0) <= 1
        if ls.length < (min_spur if dangling else 4.0): continue
        w = float(np.median([wid[r, c] for r, c in L]))
        out.append(dict(ls=ls.simplify(1.5), w=round(min(wclip[1], max(wclip[0], w)), 1), dangling=dangling))
    return out

def streets_esri(ED, x0, z0, W, H, S, bld, rd, ins):
    """inner streets traced from the Esri World Imagery z17 tiles in ED (reference only — read here, never copied into the
    repo; only the traced centrelines are kept, like OSM tracing). P1 streets run on the 钟楼 grid (rot 0.3366 rad), so the
    trace works in that local frame (u along 'E–W' streets, v along 'N–S'): road-like pixels (HSV V ≥ 140, S ≤ 0.22 【估】)
    that are not a footprint (+1 m) and not an OSM road band, 1 m raster; per row (and per column) runs ≥ RUN_MIN m with gaps
    ≤ RUN_GAP m (cars, trees) are marked; each connected band of marked pixels 3–14 m thick is one street: centre = mean
    across, ends = its run ends, width = median thickness clipped [4, 12] m. Diagonal streets are not traced (counted 0)."""
    import glob
    R_ = 0.3366; c, s_ = math.cos(R_), math.sin(R_)
    fs = glob.glob(os.path.join(ED, '17_*.jpg')); have = {tuple(map(int, os.path.basename(f)[3:-4].split('_'))): f for f in fs}
    tx0, ty0 = min(k[0] for k in have), min(k[1] for k in have); nx, ny = max(k[0] for k in have) - tx0 + 1, max(k[1] for k in have) - ty0 + 1
    mos = Image.new('RGB', (nx * 256, ny * 256))
    for (tx, ty), f in have.items(): mos.paste(Image.open(f).convert('RGB'), ((tx - tx0) * 256, (ty - ty0) * 256))
    M = np.asarray(mos)
    LON0, LAT0 = 110.99099, 35.01529; MX = math.cos(math.radians(LAT0)) * 111320.0; MY = 110574.0 + (111694.0 - 110574.0) * math.sin(math.radians(LAT0)) ** 2
    cor = [(x * c - z * s_, x * s_ + z * c) for x in (x0, x0 + W * S) for z in (z0, z0 + H * S)]
    u0, u1 = min(p[0] for p in cor), max(p[0] for p in cor); v0, v1 = min(p[1] for p in cor), max(p[1] for p in cor)
    UU, VV = np.meshgrid(np.arange(u0, u1, 1.0) + 0.5, np.arange(v0, v1, 1.0) + 0.5)
    X = UU * c + VV * s_; Z = -UU * s_ + VV * c
    lon = LON0 + X / MX; lat = LAT0 - Z / MY; n = 2 ** 17
    px_ = ((lon + 180) / 360 * n - tx0) * 256; py_ = ((1 - np.arcsinh(np.tan(np.radians(lat))) / np.pi) / 2 * n - ty0) * 256
    E = M[np.clip(py_.astype(int), 0, ny * 256 - 1), np.clip(px_.astype(int), 0, nx * 256 - 1)].astype(np.float32)
    mx, mn = E.max(2), E.min(2); road = (mx >= 140) & ((mx - mn) / np.maximum(mx, 1) <= 0.22)
    J = np.clip(((X - x0) / S).astype(int), 0, W - 1); I = np.clip(((Z - z0) / S).astype(int), 0, H - 1)
    inb = (X >= x0) & (X < x0 + W * S) & (Z >= z0) & (Z < z0 + H * S)
    bd = ndimage.binary_dilation(bld, iterations=1)
    road &= inb & ~bd[I, J] & ~rd[I, J] & ins[I, J]
    del E, M
    out = []
    for axis in (1, 0):   # 1: runs along u (rows) → 'E–W' streets; 0: along v (columns)
        st_ = ndimage.binary_closing(road, structure=np.ones((1, RUN_GAP)) if axis == 1 else np.ones((RUN_GAP, 1)))
        mark = np.zeros_like(st_)
        A = st_ if axis == 1 else st_.T
        Mk = mark if axis == 1 else mark.T
        for r in range(A.shape[0]):
            row = A[r]; d = np.diff(np.r_[0, row.astype(np.int8), 0]); a_, b_ = np.nonzero(d == 1)[0], np.nonzero(d == -1)[0]
            for p, q in zip(a_, b_):
                if q - p >= RUN_MIN: Mk[r, p:q] = True
        lab, nl = ndimage.label(mark)
        for k, sl in enumerate(ndimage.find_objects(lab), 1):
            m = lab[sl] == k
            th = m.sum(axis=0 if axis == 1 else 1); th = th[th > 0]
            if not len(th): continue
            w = float(np.median(th))
            if w < 3 or w > 14: continue
            rr, cc = np.nonzero(m); rr = rr + sl[0].start; cc = cc + sl[1].start
            if axis == 1: vc = v0 + rr.mean() + 0.5; ua, ub = u0 + cc.min(), u0 + cc.max() + 1; pts = [(ua, vc), (ub, vc)]
            else: uc = u0 + cc.mean() + 0.5; va, vb = v0 + rr.min(), v0 + rr.max() + 1; pts = [(uc, va), (uc, vb)]
            wp = [(pu * c + pv * s_, -pu * s_ + pv * c) for pu, pv in pts]
            out.append(dict(ls=LineString(wp), w=round(min(12.0, max(4.0, w)), 1), dangling=False, kind='street'))
    return out

def finish(out, st, band, G, dst):
    for o in out: o.setdefault('kind', 'lane')
    out = out + st
    # extend ends that stop within 10 m of a road band onto it
    for o in out:
        c = list(o['ls'].coords)
        for end in (0, -1):
            p = Point(c[end])
            if band.distance(p) < 10 and band.distance(p) > 0.5:
                q = band.exterior.interpolate(band.exterior.project(p)) if band.geom_type == 'Polygon' else min((g.exterior.interpolate(g.exterior.project(p)) for g in getattr(band, 'geoms', [band])), key=lambda q: q.distance(p))
                if end == 0: c.insert(0, (q.x, q.y))
                else: c.append((q.x, q.y))
        o['ls'] = LineString(c)
    lanes = [dict(p=[[round(x, 1), round(z, 1)] for x, z in o['ls'].coords], w=o['w'], len=round(o['ls'].length, 1), k=o['kind']) for o in out if o['ls'].length >= MIN_LANE or not o['dangling']]
    tot = sum(l['len'] for l in lanes)
    meta = dict(about=__doc__.split('\n\n')[0].strip(), area='P1', bbox=[round(v, 1) for v in G.bounds], raster_m=1.0, lane_open_w=LANE_W, min_spur_m=MIN_SPUR, street_min_m=STREET_MIN,
                n=len(lanes), total_m=round(tot), streets=sum(l['k'] == 'street' for l in lanes), street_m=round(sum(l['len'] for l in lanes if l['k'] == 'street')), width_hist={str(w): sum(1 for l in lanes if l['w'] == w) for w in sorted({l['w'] for l in lanes})},
                sources='GloBFP / CMAB footprints (CC BY 4.0), OSM roads (ODbL); widths 【估】')
    json.dump(dict(meta=meta, lanes=lanes), open(dst, "w"), ensure_ascii=False, separators=(',', ':'))
    print(json.dumps(meta, ensure_ascii=False))
    return lanes
if __name__ == '__main__':
    main(sys.argv[1], *(sys.argv[2:3]))
