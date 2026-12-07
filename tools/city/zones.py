#!/usr/bin/env python3
"""网上运城 city-zone-1 · map zones (Z0) + road hierarchy widths (Z1). Used by pipeline/build_city.py only when CITY_ZONE=1
(app ?zone=1 loads the tiles built that way from data/city_z/); with CITY_ZONE unset nothing here runs.

  python3 tools/city/zones.py SRC_DIR [OUT.json]     (stand-alone: zones + width stats, for measuring)

Z0 zones: every building gets one zone of zone_rules.json (OLD COM RES IND CIV VIL SLE). Unit = street block: the polygons
the car-road centrelines enclose (shapely polygonize); a block's zone comes from its own buildings (median height / footprint,
CMAB fn), the OSM landuse under it and the distance to 钟楼 (thresholds 【估】, PLAN §2). Blocks with < MIN_B buildings or
larger than BIG_M2 fall back to the 200 m cell rule (work/city-zone-1/zones_proto.py), so one 小区 = one zone where the
road net closes it. Each block also carries its alignment axis (area-weighted building OBB long-axis angle mod 90°) for Z3.
Z1 widths: dual carriageways (two oneway ways of one road running opposite and parallel — Blosm Bundle criterion as in
streets-arch-1 archetypes.pairs(): same name, or both unnamed of the same motorway/trunk class; ≥ 60 % of 20 m samples within
the grade search distance) are drawn per carriageway at ONE-WAY width (lanes per direction × lane width + 2 × 0.25 路缘带,
CJJ 37 表5.3.2/5.3.5), capped so the two never overlap (≥ median between them), with the sidewalk on the outer side only
(inner side = median). Lane counts: OSM lanes tag, else archetype default (streets-arch-1 ARCH, CJJ 37 / CJJ 193).
Everything else keeps the main widths. Sources and 【估】 marks: zone_rules.json.
"""
import json, math, os, sys
from collections import Counter, defaultdict
import numpy as np
from shapely.geometry import LineString, Polygon, Point
from shapely.ops import polygonize, unary_union
from shapely.strtree import STRtree
import shapely

HERE = os.path.dirname(os.path.abspath(__file__))
RULES = json.load(open(os.path.join(HERE, 'zone_rules.json')))
LON0, LAT0 = 110.99099, 35.01529
MX = math.cos(math.radians(LAT0)) * 111320.0
MY = 110574.0 + (111694.0 - 110574.0) * math.sin(math.radians(LAT0)) ** 2
xz = lambda lon, lat: ((lon - LON0) * MX, -(lat - LAT0) * MY)

CAR = {'motorway', 'trunk', 'primary', 'secondary', 'tertiary', 'residential', 'unclassified', 'living_street', 'service',
       'motorway_link', 'trunk_link', 'primary_link', 'secondary_link', 'tertiary_link'}
GRADE = {'motorway': 'EXP', 'trunk': 'ART', 'primary': 'ART', 'secondary': 'COL', 'tertiary': 'LOC', 'unclassified': 'LOC',
         'residential': 'LOC', 'living_street': 'LOC', 'service': 'LOC'}   # links never pair (they are one-way ramps)
SEARCH = {'EXP': 40.0, 'ART': 30.0, 'COL': 25.0, 'LOC': 20.0}       # Blosm way_cluster_params searchDist (streets-arch-1 §4.2)
ARCH2 = RULES['dual']
from shapely.geometry import box as _box
AREA = unary_union([_box(*a['bbox']) for a in RULES['areas'] if a['id'] in RULES['active']])   # Z1+ only inside (area by area)
ll = lambda x, z: (LON0 + x / MX, LAT0 - z / MY)                                                 # per grade: lanes_dir, lane_w, median_min, walk (CJJ 37)

def _num(v):
    try: return float(str(v).split(';')[0].split()[0])
    except Exception: return None

def _dir_line(r):
    p = [xz(lo, la) for lo, la in r['p']]
    if r['t'].get('oneway') == '-1': p = p[::-1]
    return p

def pairs(roads):
    """{road index: (partner index, D p10 m, D median m, partner side +1 left / -1 right)} for dual carriageways."""
    ow = [i for i, r in enumerate(roads) if r['t'].get('highway') in GRADE and r['t'].get('oneway') in ('yes', '-1') and len(r['p']) >= 2]
    L = {i: LineString(_dir_line(roads[i])) for i in ow}
    T = STRtree([L[i] for i in ow])
    out = {}
    for a in ow:
        ta = roads[a]['t']; ga = GRADE[ta['highway']]; sd = SEARCH[ga]; la = L[a]
        if la.length < 1: continue
        best = None
        for j in T.query(la.buffer(sd)):
            b = ow[j]
            if b == a: continue
            tb = roads[b]['t']
            if ta.get('name'):
                if tb.get('name') != ta.get('name'): continue
            elif tb.get('name') or tb['highway'] != ta['highway'] or ga not in ('EXP', 'ART'): continue
            lb = L[b]; n = max(2, int(lb.length // 20) + 1)
            S = [lb.interpolate(k / (n - 1), normalized=True) for k in range(n)]
            d = np.array([la.distance(s) for s in S]); hit = d < sd
            if hit.sum() < 0.6 * n: continue
            va = np.subtract(la.coords[-1], la.coords[0]); vb = np.subtract(lb.coords[-1], lb.coords[0])
            c = float(va @ vb) / ((np.linalg.norm(va) * np.linalg.norm(vb)) or 1)
            if c > -0.8: continue
            if best is None or hit.sum() > best[0]: best = (hit.sum(), b, d[hit])
        if best is None: continue
        out[a] = _rec(L, a, best[1], best[2])
    for a, (b, *_r) in list(out.items()):   # symmetric: a short piece can cover its partner but not the other way round
        if b not in out:
            la = L[a]; lb = L[b]; n = max(2, int(la.length // 20) + 1)
            d = np.array([lb.distance(la.interpolate(k / (n - 1), normalized=True)) for k in range(n)])
            out[b] = _rec(L, b, a, d[d < SEARCH[GRADE[roads[b]['t']['highway']]]] if (d < SEARCH[GRADE[roads[b]['t']['highway']]]).any() else d)
    return out

def _rec(L, a, b, dd):
    # partner side seen from a (left normal of a's drawn direction = (-tz, tx), same as build_city ribbon_way +1)
    la = L[a]; m = la.interpolate(0.5, normalized=True); s = la.project(m); p0 = la.interpolate(max(0, s - 2)); p1 = la.interpolate(min(la.length, s + 2))
    tx, tz = p1.x - p0.x, p1.y - p0.y; q = L[b].interpolate(L[b].project(m))
    side = 1 if (-tz) * (q.x - m.x) + tx * (q.y - m.y) > 0 else -1
    return (b, float(np.percentile(dd, 10)), float(np.median(dd)), side)

def pieces(p_lonlat, G=None):
    """split a way (lon/lat list) at the active-area boundary → [(lon/lat list, inside bool)]; cut points become new vertices."""
    G = AREA if G is None else G; L = LineString([xz(*q) for q in p_lonlat]); out = []
    for geom, ins in ((L.intersection(G), True), (L.difference(G), False)):
        for g in getattr(geom, 'geoms', [geom]):
            if g.is_empty or g.geom_type != 'LineString' or g.length < 0.5: continue
            out.append(([ll(x, z) for x, z in g.coords], ins))
    return out

def dual_widths(roads, pr, G=None):
    """{road index: dict(w carriageway m, sws {+1: m, -1: m}, D10, arch)} for paired ways (Z1)."""
    out = {}; G = AREA if G is None else G
    for a, (b, d10, dmed, side) in pr.items():
        if not any(LineString([xz(*q) for q in roads[k]['p']]).intersects(G) for k in (a, b)): continue
        t = roads[a]['t']; g = GRADE[t['highway']]; A = ARCH2[g]
        ld = _num(t.get('lanes')) or A['lanes_dir']; ld = max(1, ld)
        cw = ld * A['lane_w'] + 0.5
        D = min(d10, pr.get(b, (a, d10))[1])                       # the tighter of the two directions' p10 spacing
        m = A['median_min'] if D - A['median_min'] >= A['lane_w'] + 0.5 else max(0.3, D - (A['lane_w'] + 0.5))
        cap = max(1.0, D - m)                                      # both carriageways at cw ⇒ hw_a + hw_b = cw ≤ D − m
        w = round(min(cw, cap), 2)
        sws = {side: 0.0, -side: A['walk']}                        # partner side = median, outer side = walk
        out[a] = dict(w=w, sws=sws, D10=round(D, 1), arch=g, lanes_dir=ld)
    return out

# ------------------------------------------------------------------------------------------------------------- Z0 zones
def _lu(osm):
    G, K = [], []
    for f in osm['landuse']:
        t = f['t']; k = t.get('landuse') or t.get('amenity') or t.get('leisure')
        if k not in ('residential', 'industrial', 'commercial', 'retail', 'school', 'hospital', 'park', 'university', 'college') or len(f['p']) < 4: continue
        g = Polygon([xz(*q) for q in f['p']]).buffer(0)
        if not g.is_empty: G.append(g); K.append({'university': 'school', 'college': 'school'}.get(k, k))
    return G, K

def classify(bs, lu, cx, cz, R):
    """one zone for a group of buildings (block or cell); rule order = PLAN §2 (thresholds 【估】, zone_rules.json 'classify')."""
    C = R['classify']
    h = np.array([b['h'] for b in bs]); a = np.array([b['a'] for b in bs]); n = len(bs)
    fn = Counter(b.get('fn') or '' for b in bs); r = math.hypot(cx, cz); mh = float(np.median(h)); ma = float(np.median(a))
    if cz > C['sle_z'] and n < C['sle_n']: return 'SLE'
    if lu == 'industrial' or (ma > C['ind_fp'] and mh < C['ind_h']): return 'IND'
    if r < C['old_r'] and mh < C['old_h']: return 'OLD'
    if lu in ('commercial', 'retail') or fn['Business'] > C['com_bus'] * n: return 'COM'
    if lu in ('school', 'hospital', 'park'): return 'CIV'
    if mh >= C['res_h'] or lu == 'residential' or (fn['Residence'] > 0.5 * n and mh >= 9): return 'RES'
    if mh < C['vil_h'] and ma < C['vil_fp']: return 'VIL' if r > C['vil_r'] else 'OLD'
    return 'RES'

def obb_angle(p):
    P = Polygon(p).minimum_rotated_rectangle
    if P.geom_type != 'Polygon': return None, 0.0
    c = list(P.exterior.coords); e = [(c[k + 1][0] - c[k][0], c[k + 1][1] - c[k][1]) for k in range(2)]
    L = max(e, key=lambda v: math.hypot(*v)); return math.degrees(math.atan2(L[1], L[0])) % 180.0, max(math.hypot(*v) for v in e)

def axis(bs):
    """area-weighted dominant building axis mod 90° (doubled-angle mean on the 4-fold circle)."""
    sx = sy = 0.0
    for b in bs:
        ang, _ = obb_angle(b['p'])
        if ang is None: continue
        t = math.radians(ang * 4); sx += b['a'] * math.cos(t); sy += b['a'] * math.sin(t)
    if sx == 0 and sy == 0: return None, 0.0
    return round(math.degrees(math.atan2(sy, sx)) / 4 % 90.0, 1), round(math.hypot(sx, sy) / max(1e-9, sum(b['a'] for b in bs)), 2)

def zones(B, osm):
    """→ dict(by_id {building i: zone}, blocks [...], stats). B = buildings_city.json list (x, z, a, h, fn, p)."""
    R = RULES; C = R['classify']
    car = [LineString([xz(*q) for q in r['p']]) for r in osm['roads'] if r['t'].get('highway') in CAR and len(r['p']) >= 2]
    polys = [g for g in polygonize(unary_union(car)) if g.area >= C['block_min_m2']]
    PT = STRtree(polys)
    LG, LK = _lu(osm); LT = STRtree(LG)
    def lu_at(pt):
        c = Counter(LK[j] for j in LT.query(pt) if LG[j].contains(pt)); return c.most_common(1)[0][0] if c else None
    Bz = [b for b in B if b['a'] >= 20]
    pts = shapely.points([b['x'] for b in Bz], [b['z'] for b in Bz])
    hit = PT.query(pts, predicate='within')                      # (point idx, block idx)
    blk_of = {}
    for i, j in zip(*hit): blk_of[int(i)] = int(j)
    members = defaultdict(list)
    for i, j in blk_of.items(): members[j].append(i)
    by_id, blocks, how = {}, [], Counter()
    for j, idx in members.items():
        g = polys[j]
        if len(idx) < C['block_min_b'] or g.area > C['block_max_m2']: continue
        bs = [Bz[i] for i in idx]; rp = g.representative_point(); c = g.centroid
        z = classify(bs, lu_at(rp), c.x, c.y, R); ax, coh = axis(bs)
        blocks.append(dict(k=len(blocks), zone=z, n=len(bs), area=round(g.area), axis=ax, coh=coh, c=[round(c.x, 1), round(c.y, 1)]))
        for b in bs: by_id[b['i']] = (z, blocks[-1]['k']); how['block'] += 1
    cells = defaultdict(list); CM = C['cell_m']
    for b in Bz:
        if b['i'] not in by_id: cells[(int(b['x'] // CM), int(b['z'] // CM))].append(b)
    for (gx, gz), bs in cells.items():
        cx, cz = (gx + .5) * CM, (gz + .5) * CM
        z = classify(bs, lu_at(Point(cx, cz)), cx, cz, R)
        for b in bs: by_id[b['i']] = (z, -1); how['cell'] += 1
    for b in B:                                                   # < 20 m² sheds: nearest neighbour's zone via their cell rule
        if b['i'] not in by_id:
            bs = [b]; by_id[b['i']] = (classify(bs, lu_at(Point(b['x'], b['z'])), b['x'], b['z'], R), -1); how['tiny'] += 1
    zc = Counter(v[0] for v in by_id.values())
    st = dict(buildings=len(B), zoned=len(by_id), coverage_pct=round(100.0 * len(by_id) / max(1, len(B)), 2), by=dict(how),
              zone_counts=dict(zc), blocks=len(blocks), blocks_polygonized=len(polys))
    return dict(by_id=by_id, blocks=blocks, stats=st)

# ------------------------------------------------------------------------------------------------------------- Z2 setbacks
# Z2 (active area only): no building on a carriageway. Clearance from the carriageway centreline = half carriageway width
# (main widths below = pipeline/build_city.py WIDTH + lanes rule, L239–247, keep in sync; Z1 one-way width on paired ways)
# + max(sidewalk on that road class, zone setback_m[0]) 【估】. A footprint that touches the clearance band (> 0.5 m²) is cut
# back to its largest remaining piece; if that piece is < max(20 m², 40 % of the footprint) the building is dropped (it sat
# in the road: mostly GloBFP sheds / misregistered footprints). Buildings whose centroid is outside the area are untouched.
Z2_WIDTH = dict(motorway=26, trunk=24, primary=20, secondary=16, tertiary=12, primary_link=8, secondary_link=8, trunk_link=8, motorway_link=8,
                tertiary_link=7, residential=7, unclassified=7, living_street=6, service=5)
Z2_WALK = dict(trunk=3.5, primary=4.5, secondary=4.0, tertiary=3.5, residential=2.5, unclassified=2.0, living_street=1.5)   # build_city SIDEWALK

def _w_main(r):
    t = r['t']; c = t.get('highway'); w = Z2_WIDTH.get(c)
    if w and t.get('lanes') and c in ('primary', 'secondary', 'tertiary', 'trunk'):
        try: w = max(w * 0.5, int(t['lanes']) * 3.5 * (1 if t.get('oneway') == 'yes' else 2) + 2)
        except ValueError: pass
    return w

KEEP = set((RULES.get('z2_keep') or {}).get('ids', {}))

def _nudge(b, P, hits, cap=4.0):
    """move a kept footprint along the nearest road's normal until it clears that road's bare carriageway (+0.3 m); ≤ cap m, else as is."""
    i, L, hw, sw = min(hits, key=lambda s: s[1].distance(P)); d = L.distance(P)
    if d >= hw: return b
    c = P.centroid; q = L.interpolate(L.project(c)); vx, vz = c.x - q.x, c.y - q.y; n = (vx * vx + vz * vz) ** 0.5
    s = hw + 0.3 - d
    if n < 1e-6 or s > cap: return b
    dx, dz = vx / n * s, vz / n * s
    return dict(b, p=[[round(x + dx, 2), round(z + dz, 2)] for x, z in b['p']], x=round(b['x'] + dx, 1), z=round(b['z'] + dz, 1), z2='keep')

def z2(B, roads, by_id, ZW=None, G=None):
    """cut / drop active-area buildings that reach into the carriageway + clearance. → (new B list, stats). by_id = zones()['by_id']."""
    G = AREA if G is None else G; ZW = dual_widths(roads, pairs(roads), G) if ZW is None else ZW
    SB = {k: (v.get('setback_m') or [0])[0] for k, v in RULES['zones'].items()}
    segs = []
    for i, r in enumerate(roads):
        w = _w_main(r)
        if not w or len(r['p']) < 2 or LineString([xz(*q) for q in r['p']]).distance(G) > 60: continue
        c = r['t'].get('highway')
        for p, ins in (pieces(r['p'], G) if i in ZW else [(r['p'], True)]):
            dual = i in ZW and ins
            segs.append((i, LineString([xz(*q) for q in p]), (ZW[i]['w'] if dual else w) / 2, max(ZW[i]['sws'].values()) if dual else Z2_WALK.get(c, 0.0)))
    T = STRtree([s[1] for s in segs])
    out, st, per, zc = [], Counter(), Counter(), Counter()
    for b in B:
        if not G.contains(Point(b['x'], b['z'])): out.append(b); continue
        st['in_area'] += 1
        try: P = Polygon(b['p']).buffer(0)
        except Exception: out.append(b); continue
        zn = (by_id.get(b['i']) or ('RES', -1))[0]; cut = []; rds = set()
        for j in T.query(P.buffer(20)):
            i, L, hw, sw = segs[j]
            band = L.buffer(hw + max(sw, SB.get(zn, 0) or 0), cap_style=2, join_style=2)
            if band.intersection(P).area > 0.5: cut.append(band); rds.add(roads[i]['t'].get('name') or roads[i]['t'].get('highway'))
        if not cut: out.append(b); continue
        if str(b['i']) in KEEP:                                   # z2_keep: real building, footprint misregistered into a lane → nudge, never cut/drop
            out.append(_nudge(b, P, [segs[j] for j in T.query(P.buffer(20))])); st['kept'] += 1; continue
        rest = P.difference(unary_union(cut)); parts = [] if rest.is_empty else sorted(getattr(rest, 'geoms', [rest]), key=lambda g: -g.area)
        parts = [g for g in parts if g.geom_type == 'Polygon']
        for n in rds: per[n] += 1
        if not parts or parts[0].area < max(20.0, 0.4 * P.area):
            st['dropped'] += 1; zc['drop_' + zn] += 1; continue
        g = parts[0].simplify(0.05)
        q = [[round(x, 2), round(z, 2)] for x, z in list(g.exterior.coords)[:-1]]
        if len(q) < 3: st['dropped'] += 1; zc['drop_' + zn] += 1; continue
        b = dict(b, p=q, x=round(g.centroid.x, 1), z=round(g.centroid.y, 1), a=round(g.area, 1), z2='clip')
        st['clipped'] += 1; zc['clip_' + zn] += 1; out.append(b)
    return out, dict(st, by_zone=dict(zc), per_road=dict(per.most_common()))

def z2_check(B, roads, by_id, ZW=None, G=None):
    """→ dict(on_carriageway (> 1 m² in the bare carriageway band), in_clearance (> 0.5 m²)) over buildings in the area."""
    G = AREA if G is None else G; ZW = dual_widths(roads, pairs(roads), G) if ZW is None else ZW
    SB = {k: (v.get('setback_m') or [0])[0] for k, v in RULES['zones'].items()}
    segs = []
    for i, r in enumerate(roads):
        w = _w_main(r)
        if not w or len(r['p']) < 2 or LineString([xz(*q) for q in r['p']]).distance(G) > 60: continue
        c = r['t'].get('highway')
        for p, ins in (pieces(r['p'], G) if i in ZW else [(r['p'], True)]):
            dual = i in ZW and ins
            segs.append((LineString([xz(*q) for q in p]), (ZW[i]['w'] if dual else w) / 2, max(ZW[i]['sws'].values()) if dual else Z2_WALK.get(c, 0.0)))
    T = STRtree([s[0] for s in segs]); on = clr = n = 0
    for b in B:
        if not G.contains(Point(b['x'], b['z'])): continue
        n += 1; P = Polygon(b['p']).buffer(0); zn = (by_id.get(b['i']) or ('RES', -1))[0]
        hits = [segs[j] for j in T.query(P.buffer(20))]
        if any(L.buffer(hw, cap_style=2, join_style=2).intersection(P).area > 1.0 for L, hw, sw in hits): on += 1
        if str(b['i']) not in KEEP and any(L.buffer(hw + max(sw, SB.get(zn, 0) or 0), cap_style=2, join_style=2).intersection(P).area > 0.5 for L, hw, sw in hits): clr += 1
    return dict(buildings=n, on_carriageway=on, in_clearance=clr)

def axis_share(B, by_id, blocks, tol=10.0, G=None):
    """% of area buildings in a street block whose OBB long axis is within ±tol° (mod 90) of the block axis."""
    G = AREA if G is None else G; ax = {bl['k']: bl['axis'] for bl in blocks}; n = k = cell = 0
    for b in B:
        if not G.contains(Point(b['x'], b['z'])): continue
        z, bk = by_id.get(b['i']) or (None, -1)
        if bk < 0 or ax.get(bk) is None: cell += 1; continue
        a, _ = obb_angle(b['p'])
        if a is None: continue
        d = abs((a - ax[bk] + 45) % 90 - 45); n += 1; k += d <= tol
    return dict(in_blocks=n, within_tol=k, pct=round(100.0 * k / max(1, n), 1), not_in_block=cell, tol_deg=tol)

# ------------------------------------------------------------------------------------------------------------- Z3 alignment
# Z3 (active area only, after Z2): each building turns about its centroid onto its zone's alignment axis (zone_rules.json
# 'align'): street = direction of the nearest carriageway within Z3_STREET_M of the footprint (else the block / cell axis);
# block_axis = its street block's axis (else cell axis); cell_axis = area-weighted axis of its 200 m cell. Only when the residual
# is ≤ snap_max_deg (15°, 【估】) — real buildings further off stay as they are and are counted. A turn is undone when the turned
# footprint would reach the Z2 clearance band (> 0.5 m²) or add > 1 m² of overlap with a neighbour. z2_keep buildings never turn.
Z3_STREET_M = 60.0

def _segs(roads, G, ZW):
    out = []
    for i, r in enumerate(roads):
        w = _w_main(r)
        if not w or len(r['p']) < 2 or LineString([xz(*q) for q in r['p']]).distance(G) > 60: continue
        c = r['t'].get('highway')
        for p, ins in (pieces(r['p'], G) if i in ZW else [(r['p'], True)]):
            dual = i in ZW and ins
            out.append((i, LineString([xz(*q) for q in p]), (ZW[i]['w'] if dual else w) / 2, max(ZW[i]['sws'].values()) if dual else Z2_WALK.get(c, 0.0)))
    return out

def _tangent(L, P):
    d = L.project(P.centroid); a = L.interpolate(max(0.0, d - 2.0)); b = L.interpolate(min(L.length, d + 2.0))
    return math.degrees(math.atan2(b.y - a.y, b.x - a.x)) % 180.0

def _d90(a, t): return (a - t + 45.0) % 90.0 - 45.0

def _rot(p, cx, cz, deg):
    c, s = math.cos(math.radians(deg)), math.sin(math.radians(deg))
    return [[round(cx + (x - cx) * c - (z - cz) * s, 2), round(cz + (x - cx) * s + (z - cz) * c, 2)] for x, z in p]

def z3_targets(B, roads, by_id, blocks, ZW=None, G=None):
    """→ {building i: (target axis deg mod 90, source)} for area buildings (street / block / cell)."""
    G = AREA if G is None else G; ZW = dual_widths(roads, pairs(roads), G) if ZW is None else ZW
    segs = _segs(roads, G, ZW); T = STRtree([s[1] for s in segs]); bax = {bl['k']: bl['axis'] for bl in blocks}
    AL = {k: v.get('align', 'street') for k, v in RULES['zones'].items()}; CM = RULES['classify']['cell_m']
    inA = [b for b in B if G.contains(Point(b['x'], b['z']))]
    cells = defaultdict(list)
    for b in inA: cells[(int(b['x'] // CM), int(b['z'] // CM))].append(b)
    cax = {k: axis(v)[0] for k, v in cells.items()}
    out = {}
    for b in inA:
        zn, bk = by_id.get(b['i']) or ('RES', -1); al = AL.get(zn, 'street'); P = Polygon(b['p'])
        ca = cax.get((int(b['x'] // CM), int(b['z'] // CM))); ba = bax.get(bk) if bk >= 0 else None
        t = None
        if al == 'street':
            hits = [segs[j] for j in T.query(P.buffer(Z3_STREET_M))]
            if hits:
                i, L, hw, sw = min(hits, key=lambda s: s[1].distance(P))
                if L.distance(P) <= Z3_STREET_M: t = (_tangent(L, P) % 90.0, 'street')
        if t is None and al in ('street', 'block_axis') and ba is not None: t = (ba, 'block')
        if t is None and ca is not None: t = (ca, 'cell')
        if t is not None: out[b['i']] = t
    return out

Z3_GROUP_M = 2.0   # Z3b: buildings closer than this (共墙 / 贴邻) turn together as one group about the group centroid 【估】

def z3_groups(B, idx, near, PT, polys, members):
    """Z3b: connected components (gap < Z3_GROUP_M) over the near-area buildings; → list of index lists (k into B)."""
    par = {k: k for k in near}
    def f(k):
        while par[k] != k: par[k] = par[par[k]]; k = par[k]
        return k
    for k in near:
        for j in PT.query(polys[k].buffer(Z3_GROUP_M)):
            m = near[j]
            if m != k and polys[k].distance(polys[m]) < Z3_GROUP_M: par[f(k)] = f(m)
    g = defaultdict(list)
    for k in near: g[f(k)].append(k)
    return list(g.values())

def z3(B, roads, by_id, blocks, ZW=None, G=None):
    """turn active-area buildings onto their zone axis (≤ snap_max_deg). Z3b: touching / < 2 m neighbours turn as one group
    (one angle about the group centroid, relative positions kept); a group with any member outside the active area, any
    z2_keep member or no target stays. → (new B list, stats)."""
    G = AREA if G is None else G; ZW = dual_widths(roads, pairs(roads), G) if ZW is None else ZW
    SB = {k: (v.get('setback_m') or [0])[0] for k, v in RULES['zones'].items()}
    SM = {k: v.get('snap_max_deg', 15) for k, v in RULES['zones'].items()}
    tg = z3_targets(B, roads, by_id, blocks, ZW, G)
    segs = _segs(roads, G, ZW); T = STRtree([s[1] for s in segs])
    idx = {b['i']: k for k, b in enumerate(B)}; NB = list(B)
    near = [k for k, b in enumerate(B) if G.buffer(80).contains(Point(b['x'], b['z']))]
    PT = STRtree([Polygon(B[k]['p']).buffer(0) for k in near]); polys = {k: Polygon(B[k]['p']).buffer(0) for k in near}
    tgk = {idx[i]: v for i, v in tg.items()}
    groups = z3_groups(B, idx, near, PT, polys, tgk)
    st, zc, src = Counter(), Counter(), Counter(); gs = Counter()
    for grp in groups:
        if not any(k in tgk for k in grp): continue
        st['in_area'] += sum(k in tgk for k in grp); multi = len(grp) > 1; gs['groups_multi' if multi else 'singles'] += 1
        if multi: gs['grouped_bldgs'] += len(grp)
        if any(k not in tgk for k in grp): st['group_edge'] += len(grp); continue   # straddles the area edge → stay
        if any(B[k].get('z2') == 'keep' for k in grp): st['keep'] += len(grp); continue
        lead = max(grp, key=lambda k: polys[k].area); t, how = tgk[lead]; zn = (by_id.get(B[lead]['i']) or ('RES', -1))[0]
        a, _ = obb_angle(B[lead]['p']) if not multi else obb_angle([list(c) for c in unary_union([polys[k] for k in grp]).convex_hull.exterior.coords][:-1])
        if a is None: continue
        d = -_d90(a, t)
        if abs(d) <= 0.5: st['already'] += len(grp); continue
        if abs(d) > SM.get(zn, 15): st['too_far'] += len(grp); zc['far_' + zn] += len(grp); continue
        U = unary_union([polys[k] for k in grp]); c = U.centroid
        new = {k: _rot(B[k]['p'], c.x, c.y, d) for k in grp}; NP = {k: Polygon(q).buffer(0) for k, q in new.items()}
        bad = False
        for k in grp:
            zk = (by_id.get(B[k]['i']) or ('RES', -1))[0]
            if any(L.buffer(hw + max(sw, SB.get(zk, 0) or 0), cap_style=2, join_style=2).intersection(NP[k]).area > 0.5
                   for _, L, hw, sw in (segs[j] for j in T.query(NP[k].buffer(20)))): bad = True; break
        if bad: st['undo_road'] += len(grp); continue
        G0 = set(grp); ov0 = ov1 = 0.0
        for k in grp:
            for j in PT.query(NP[k].buffer(1)):
                m = near[j]
                if m in G0: continue
                Q = polys[m]; ov0 += Q.intersection(polys[k]).area; ov1 += Q.intersection(NP[k]).area
        if ov1 > ov0 + 1.0: st['undo_overlap'] += len(grp); continue
        for k in grp:
            polys[k] = NP[k]; NB[k] = dict(B[k], p=new[k], z3=round(d, 1), z3g=len(grp)); st['turned'] += 1
            zc['turn_' + (by_id.get(B[k]['i']) or ('RES', -1))[0]] += 1; src[how] += 1
    return NB, dict(st, by_zone=dict(zc), target_src=dict(src), groups=dict(gs), group_m=Z3_GROUP_M)

def z3_share(B, roads, by_id, blocks, tol=10.0, ZW=None, G=None, tg=None):
    """% of area buildings within ±tol° (mod 90) of (a) their zone axis (Z3 targets) and (b) the nearest carriageway ≤ 60 m."""
    G = AREA if G is None else G; ZW = dual_widths(roads, pairs(roads), G) if ZW is None else ZW
    tg = z3_targets(B, roads, by_id, blocks, ZW, G) if tg is None else tg
    segs = _segs(roads, G, ZW); T = STRtree([s[1] for s in segs]); n = k = nr = kr = 0
    for b in B:
        if b['i'] not in tg: continue
        a, _ = obb_angle(b['p'])
        if a is None: continue
        n += 1; k += abs(_d90(a, tg[b['i']][0])) <= tol
        P = Polygon(b['p']); hits = [segs[j] for j in T.query(P.buffer(Z3_STREET_M))]
        if hits:
            L = min(hits, key=lambda s: s[1].distance(P))[1]
            if L.distance(P) <= Z3_STREET_M: nr += 1; kr += abs(_d90(a, _tangent(L, P) % 90.0)) <= tol
    return dict(n=n, zone_axis_pct=round(100.0 * k / max(1, n), 1), near_road_n=nr, near_road_pct=round(100.0 * kr / max(1, nr), 1), tol_deg=tol)

if __name__ == '__main__':
    SRC = sys.argv[1]; OUT = sys.argv[2] if len(sys.argv) > 2 else None
    osm = json.load(open(os.path.join(SRC, 'osm_city.json'))); B = json.load(open(os.path.join(SRC, 'buildings_city.json')))
    Z = zones(B, osm); pr = pairs(osm['roads']); dw = dual_widths(osm['roads'], pr)
    print(json.dumps(Z['stats'], ensure_ascii=False)); print('dual carriageway ways', len(pr))
    if OUT:
        json.dump(dict(stats=Z['stats'], blocks=Z['blocks'], b={str(k): v for k, v in Z['by_id'].items()},
                       dual={str(k): v for k, v in dw.items()}), open(OUT, 'w'), ensure_ascii=False, separators=(',', ':'))

# ------------------------------------------------------------------------------------------------------------- G1 ground
# G1 (active area only, CITY_ZONE=1): every street block (carriageway centrelines polygonized) inside the area gets a ground
# plan by its zone (majority of its buildings' zones; no buildings + OSM park/grass → PARK; else OPEN, left as terrain).
# inner = block ∩ area − (carriageway + sidewalk bands). Per zone (all widths 【估】, no survey):
#   RES  围墙 on the inner edge (fence ring) · 环形内部路 5 m just inside it · 停车带 2.5 m inside that · 楼前硬化 3 m round each
#        footprint · the rest 宅间绿地 (ground paint green)
#   COM / OLD  临街硬化铺装 over the whole inner (to the building line)
#   CIV  硬化 + one 200 m 跑道 (stadium 2×r=18.5 m ends, 46 m straights) where an open 100×50 m patch fits — else paving only
#   IND  水泥场地 over the whole inner · VIL 土/硬化巷道 over the whole inner · SLE / OPEN untouched · PARK green + nothing else
G1_FENCE_IN, G1_RING_W, G1_PARK_W, G1_APRON = 0.6, 5.0, 2.5, 3.0
G1_VIL_FP, G1_FARM_COV, G1_TALL_H, G1_TALL_SHARE = 300.0, 0.06, 15.0, 0.3   # 【估】 from the Esri sample of 13 P1 blocks
def g1(B, osm, by_id, G=None, ZW=None):
    """→ (plan list of dict(zone, k, inner, parts={kind: geometry}, fence=[LineString]), stats)."""
    G = AREA if G is None else G; ZW = dual_widths(osm['roads'], pairs(osm['roads']), G) if ZW is None else ZW
    car = [LineString([xz(*q) for q in r['p']]) for r in osm['roads'] if r['t'].get('highway') in CAR and len(r['p']) >= 2]
    near = [L for L in car if L.distance(G) < 400]
    blocks0 = [g for g in polygonize(unary_union(near + [G.boundary])) if g.representative_point().within(G) and g.area >= 400]   # P1 edge closes open blocks
    CM = RULES['classify']['cell_m']; FPc = STRtree([Point(b['x'], b['z']) for b in B])
    blocks = []
    for g in blocks0:   # mixed-zone big blocks (open to the area edge / unsurveyed interiors): split on the 200 m cell grid 【估】
        zs = {(by_id.get(B[j]['i']) or ('RES', -1))[0] for j in FPc.query(g, predicate='contains')}
        if g.area <= 80000 or len(zs) <= 1: blocks.append(g); continue
        x0, z0, x1, z1 = g.bounds
        for gx in range(int(x0 // CM), int(x1 // CM) + 1):
            for gz in range(int(z0 // CM), int(z1 // CM) + 1):
                q = g.intersection(_box(gx * CM, gz * CM, (gx + 1) * CM, (gz + 1) * CM))
                for h in getattr(q, 'geoms', [q]):
                    if h.geom_type == 'Polygon' and h.area >= 400: blocks.append(h)
    segs = _segs(osm['roads'], G.buffer(300), ZW)
    band = unary_union([L.buffer(hw + sw, cap_style=2, join_style=2) for _, L, hw, sw in segs])
    LG, LK = _lu(osm); green = unary_union([g for g, k in zip(LG, LK) if k in ('park', 'grass', 'garden', 'village_green')]) if LG else Polygon()
    inA = [b for b in B if G.buffer(50).contains(Point(b['x'], b['z']))]
    FP = [Polygon(b['p']).buffer(0) for b in inA]; FT = STRtree(FP)
    plan, st = [], Counter(); area = Counter()
    for k, blk in enumerate(blocks):
        inner = blk.intersection(G).difference(band).buffer(0)
        if inner.is_empty or inner.area < 200: st['tiny'] += 1; continue
        fj = [j for j in FT.query(inner) if inner.contains(FP[j].centroid)]; fps = [FP[j] for j in fj]
        tall = sum(FP[j].area for j in fj if (inA[j].get('h') or 0) >= G1_TALL_H) / max(1.0, sum(FP[j].area for j in fj))
        zs = Counter((by_id.get(inA[j]['i']) or ('RES', -1))[0] for j in FT.query(inner) if inner.contains(FP[j].centroid))
        zn = zs.most_common(1)[0][0] if zs else ('PARK' if inner.intersection(green).area > 0.5 * inner.area else 'OPEN')
        fpu = unary_union(fps) if fps else Polygon(); free = inner.difference(fpu).buffer(0)
        # map check (Esri z17, REPORT §G1): many 'RES' / 'OLD' blocks in P1 are 城中村 (dense 1–3 storey, steel roofs, hard lanes,
        # no green) and the open blocks are 农田. Ground follows the morphology: dense small footprints → VIL ground; almost empty → FARM.
        cov = fpu.area / inner.area; mfp = float(np.median([f.area for f in fps])) if fps else 0.0
        if zn in ('RES', 'OLD', 'COM') and tall < G1_TALL_SHARE and mfp < G1_VIL_FP: zn = 'VIL'; st['to_vil'] += 1
        elif zn in ('RES', 'VIL', 'SLE', 'OPEN') and cov < G1_FARM_COV: zn = 'FARM'; st['to_farm'] += 1
        parts, fence = {}, []
        if zn == 'RES':
            ins = inner.buffer(-G1_FENCE_IN, join_style=2)
            near_rd = band.buffer(G1_FENCE_IN + 1.5)   # wall only where the compound faces a street (not on area / cell cut lines)
            for g in getattr(ins, 'geoms', [ins]):
                if g.geom_type == 'Polygon' and g.area > 200:
                    f = g.exterior.intersection(near_rd)
                    for h in getattr(f, 'geoms', [f]):
                        if h.geom_type == 'LineString' and h.length > 4: fence.append(h)
            ring = ins.intersection(band.buffer(G1_FENCE_IN + 1.5 + G1_RING_W))   # inner road + parking only along the street side
            park = ins.intersection(band.buffer(G1_FENCE_IN + 1.5 + G1_RING_W + G1_PARK_W)).difference(ring)
            apron = fpu.buffer(G1_APRON, join_style=2).intersection(ins)
            parts['res_road'] = ring.difference(fpu.buffer(0.5)); parts['res_parking'] = park.difference(fpu.buffer(G1_APRON))
            parts['res_apron'] = apron.difference(fpu).difference(ring).difference(park)
            parts['res_green'] = free.difference(ring).difference(park).difference(apron)
        elif zn in ('COM', 'OLD'): parts['com_paving'] = free
        elif zn == 'CIV':
            tr = _track(free, fpu, inner)
            if tr is not None: parts['civ_track'] = tr; free = free.difference(tr)
            parts['civ_paving'] = free
        elif zn == 'IND': parts['ind_cement'] = free
        elif zn == 'VIL': parts['vil_lane'] = free
        elif zn == 'PARK': parts['park_green'] = free
        elif zn == 'FARM': parts['farm_green'] = free
        parts = {a: g.buffer(0) for a, g in parts.items() if not g.is_empty and g.area > 1}
        st[zn] += 1; area['inner_' + zn] += inner.area
        for a, g in parts.items(): area[a] += g.area
        plan.append(dict(zone=zn, k=k, tall=round(tall, 2), cov=round(cov, 2), mfp=round(mfp), inner=inner, parts=parts, fence=fence, c=[round(inner.centroid.x, 1), round(inner.centroid.y, 1)], n=len(fps)))
    tot = sum(v for a, v in area.items() if a.startswith('inner_'))
    cov = sum(v for a, v in area.items() if not a.startswith('inner_'))
    stats = dict(blocks=len(plan), by_zone=dict(st), area_m2={a: round(v) for a, v in sorted(area.items())},
                 fence_m=round(sum(f.length for p in plan for f in p['fence'])), inner_m2=round(tot),
                 covered_pct=round(100.0 * cov / max(1.0, tot - sum(a.area for p in plan for a in [p['inner']] if False)), 1))
    return plan, stats

def _track(free, fpu, inner):
    """200 m running track (stadium 46 m straights + 2 × r 18.5 m outer, 6 m wide lanes band 【估】) on the open patch, axis = patch OBB."""
    if free.area < 6000: return None
    core = free.buffer(-3).buffer(0)
    if core.is_empty: return None
    big = max(getattr(core, 'geoms', [core]), key=lambda g: g.area)
    R = big.minimum_rotated_rectangle; c = big.centroid
    xs = list(R.exterior.coords); a = math.atan2(xs[1][1] - xs[0][1], xs[1][0] - xs[0][0])
    if math.dist(xs[1], xs[2]) > math.dist(xs[0], xs[1]): a = math.atan2(xs[2][1] - xs[1][1], xs[2][0] - xs[1][0])
    outer = LineString([(-23, 0), (23, 0)]).buffer(18.5); hole = LineString([(-23, 0), (23, 0)]).buffer(12.5)
    ca, sa = math.cos(a), math.sin(a)
    tf = lambda g: shapely.transform(g, lambda P: np.c_[c.x + P[:, 0] * ca - P[:, 1] * sa, c.y + P[:, 0] * sa + P[:, 1] * ca])
    o = tf(outer)
    if not big.contains(o): return None
    return tf(outer.difference(hole))

# ------------------------------------------------------------------------------------------------------------- G2 buildings
# G2 street-view sky slits (REPORT §G2). Two causes, both fixed here (CITY_ZONE=1 only):
#  (a) micro edges: CMAB footprints carry chamfered corners of 0.02–0.04 m edges and build_city walls() skips every edge
#      < 0.05 m, so each such corner is an open wall slit (≤ 5 cm; walls are one-sided, so through it the far walls are back
#      faces and the sky shows; zp1street G1on: a corner of #46374). g2_clean() drops the vertices that make an edge
#      < G2_MIN_EDGE — whole zone tile set (CMAB footprints), shape change ≤ 0.06 m / area ≤ max(1.5 m², 2 %).
#  (b) neighbours < 2 m apart (Z3b turned groups, Z2 cuts, source gaps): g2_seal() closes the gap — the lower building is
#      extended over the gap (shapely closing, radius G2_SEAL_R → gaps < 2.1 m) and G2_OVERLAP m into the taller one, so its
#      wall reaches inside the taller shell; pairs within G2_MERGE_DH in height become one shell (no coplanar roofs).
#      Not where the growth would reach into a third building no taller than it or into the Z2 carriageway clearance. Active area only.
G2_MIN_EDGE, G2_SEAL_R, G2_OVERLAP, G2_MERGE_DH = 0.06, 1.05, 0.45, 1.5

def _clean_ring(p, e=G2_MIN_EDGE):
    q = [list(p[0])]
    for v in p[1:]:
        if math.hypot(v[0] - q[-1][0], v[1] - q[-1][1]) >= e: q.append(list(v))
    while len(q) > 3 and math.hypot(q[0][0] - q[-1][0], q[0][1] - q[-1][1]) < e: q.pop()
    return q

def _main_poly(g, ref):
    gs = [h for h in getattr(g, 'geoms', [g]) if h.geom_type == 'Polygon']
    if not gs: return None
    h = max(gs, key=lambda h: h.intersection(ref).area)
    return Polygon(h.exterior)

def _ring_of(P):
    """polygon → clean rounded ring (no edge < G2_MIN_EDGE, valid) or None."""
    for _ in range(3):
        if P is None or P.is_empty: return None
        P = P.simplify(0.03, preserve_topology=True)
        q = _clean_ring([[round(x, 2), round(z, 2)] for x, z in list(P.exterior.coords)[:-1]])
        if len(q) >= 3 and Polygon(q).is_valid: return q
        P = _main_poly(Polygon(q).buffer(0), P) if len(q) >= 3 else None
    return None

def g2_clean(B):
    """drop footprint vertices that make an edge < G2_MIN_EDGE (walls() would leave it open). → (new B, stats)."""
    NB, st = [], Counter()
    for b in B:
        p = b['p']; n = len(p)
        short = sum(1 for k in range(n) if math.hypot(p[(k + 1) % n][0] - p[k][0], p[(k + 1) % n][1] - p[k][1]) < 0.05)
        if not short: NB.append(b); continue
        q = _clean_ring(p)
        if len(q) < 3 or not Polygon(q).is_valid:
            P0 = Polygon(p).buffer(0); q = _ring_of(_main_poly(P0, P0)) if not P0.is_empty else None
        if q is None or abs(Polygon(q).area - Polygon(p).buffer(0).area) > max(1.5, 0.02 * Polygon(p).buffer(0).area):
            st['kept_bad'] += 1; NB.append(b); continue
        st['bldgs'] += 1; st['short_edges'] += short; st['verts_dropped'] += n - len(q)
        NB.append(dict(b, p=q))
    return NB, dict(st)

def g2_seal(B, roads, by_id, G=None, ZW=None, passes=8):
    """close < 2 m gaps between active-area neighbours (see above). → (new B, stats)."""
    G = AREA if G is None else G; ZW = dual_widths(roads, pairs(roads), G) if ZW is None else ZW
    SB = {k: (v.get('setback_m') or [0])[0] for k, v in RULES['zones'].items()}
    segs = _segs(roads, G, ZW); TS_ = STRtree([s[1] for s in segs])
    NB = list(B); act = [k for k, b in enumerate(B) if G.contains(Point(b['x'], b['z']))]
    polys = {k: Polygon(B[k]['p']).buffer(0) for k in act}
    st = Counter(); dead = set()
    def clr(k, P):
        zk = (by_id.get(NB[k]['i']) or ('RES', -1))[0]
        return any(L.buffer(hw + max(sw, SB.get(zk, 0) or 0), cap_style=2, join_style=2).intersection(P).area > 0.5
                   for _, L, hw, sw in (segs[j] for j in TS_.query(P.buffer(20))))
    for ps in range(passes):
        T = STRtree([polys[k] for k in act]); pairs_ = set()
        for k in act:
            if k in dead: continue
            for j in T.query(polys[k].buffer(2.0)):
                m = act[j]
                if m > k and m not in dead and polys[k].distance(polys[m]) < 2.0: pairs_.add((k, m))
        if ps == 0: st['pairs'] = len(pairs_)
        st['passes'] = ps + 1; n0 = st['extended'] + st['merged']
        for k, m in sorted(pairs_, key=lambda km: polys[km[0]].distance(polys[km[1]])):
            if k in dead or m in dead: st['skip_merged'] += 1; continue
            A, Bq = polys[k], polys[m]; d = A.distance(Bq)
            C = unary_union([A, Bq]).buffer(G2_SEAL_R, join_style=2, mitre_limit=2.0).buffer(-G2_SEAL_R, join_style=2, mitre_limit=2.0)
            gap = C.difference(A).difference(Bq).intersection(A.buffer(d + 0.6)).intersection(Bq.buffer(d + 0.6)).buffer(0)
            if gap.area < 0.05: st['no_gap'] += 1; continue
            ha, hb = NB[k].get('h') or 0, NB[m].get('h') or 0
            lo, hi = (k, m) if ha <= hb else (m, k)
            merge = abs(ha - hb) < G2_MERGE_DH
            gp = gap.buffer(0.04, join_style=2)   # bridge the float sliver between the gap and the footprints
            if merge: new = _main_poly(unary_union([A, Bq, gp]).buffer(0), polys[hi])
            else: new = _main_poly(unary_union([polys[lo], gp, gap.buffer(G2_OVERLAP, join_style=2).intersection(polys[hi])]).buffer(0), polys[lo])
            if new is not None and new.intersection(gap).area < 0.8 * gap.area: st['skip_disjoint'] += 1; continue
            if new is None or not new.is_valid: st['skip_geom'] += 1; continue
            grow = new.difference(polys[lo] if not merge else unary_union([A, Bq]))
            third = [act[j] for j in T.query(grow.buffer(0.2)) if act[j] not in (k, m) and act[j] not in dead]
            hcap = max(ha, hb) if merge else min(ha, hb)   # growth inside a taller third building is hidden by it
            if any(polys[t].intersection(grow).area > 0.2 and (NB[t].get('h') or 0) <= hcap + 0.5 for t in third): st['skip_third'] += 1; continue
            if clr(lo if not merge else hi, grow): st['skip_clear'] += 1; continue
            q = _ring_of(new)
            if q is None: st['skip_geom'] += 1; continue
            tgt = hi if merge else lo
            NB[tgt] = dict(NB[tgt], p=q, a=round(Polygon(q).area, 1), g2s=('merge' if merge else 'ext'))
            polys[tgt] = Polygon(q)
            if merge: dead.add(lo); st['merged'] += 1
            else: st['extended'] += 1
            st['gap_m2'] += gap.area
        if st['extended'] + st['merged'] == n0: break
    st['gap_m2'] = round(st['gap_m2'], 1)
    return [b for k, b in enumerate(NB) if k not in dead], dict(st)

def g2_slit_pairs(B, G=None, r=G2_SEAL_R):
    """residual slit pairs: active-area neighbours < 2 m apart whose closing gap (radius r) is still > 0.05 m²; + short edges."""
    G = AREA if G is None else G
    act = [b for b in B if G.contains(Point(b['x'], b['z']))]; P = [Polygon(b['p']).buffer(0) for b in act]; T = STRtree(P)
    n = k = 0; short = 0
    for b in act:
        p = b['p']; short += sum(1 for i in range(len(p)) if math.hypot(p[(i + 1) % len(p)][0] - p[i][0], p[(i + 1) % len(p)][1] - p[i][1]) < 0.05)
    for i, A in enumerate(P):
        for j in T.query(A.buffer(2.0)):
            if j <= i or A.distance(P[j]) >= 2.0: continue
            n += 1; d = A.distance(P[j])
            C = unary_union([A, P[j]]).buffer(r, join_style=2, mitre_limit=2.0).buffer(-r, join_style=2, mitre_limit=2.0)
            gap = C.difference(A).difference(P[j]).intersection(A.buffer(d + 0.6)).intersection(P[j].buffer(d + 0.6))
            k += gap.area > 0.05
    return dict(pairs_lt2m=n, open_pairs=k, short_edges=short, n=len(act))

# ------------------------------------------------------------------------------------------------------------- G2 ground
# G2 (CITY_ZONE=1, active area only) replaces G1's block cut + ground plan. Blocks: carriageway centrelines + the inner streets
# of p1_lanes.json (traced from Esri z17 on the 钟楼 grid by tools/city/g2_lanes.py; each extended up to G2_REACH m until it
# meets a carriageway / earlier street / area edge) polygonized; road blocks > G2_SPLIT_M2 are split along the real building
# layout (_morph_split: per-building 60 m morphology class, Voronoi cells merged per class, ground > 35 m from any building
# its own part) — no 200 m grid. Zone of a block = majority of its buildings' zones, then morphology (Esri check, REPORT
# §G1/§G2): dense small footprints → VIL, almost empty → FARM (now also SLE blocks: the 盐湖北岸 south is fields + villages),
# big slab / tall footprints → RES. Parts (all widths / colours 【估】): inner streets + footprint-gap lanes ∩ block →
# 'int_road' (RES/COM/OLD/CIV/IND, dark grey) / 'lane_conc' (VIL, PARK concrete) / 'farm_track' (FARM packed earth).
#   RES  围墙 on the compound edge facing a road / street (gates where a street enters) · ring road 5 m inside it ·
#        parking 2.5 m · 楼前铺装 3 m round each footprint + every open strip narrower than ~6 m · 宅间绿地 only in the
#        middle of wider gaps (+ trees)
#   COM/OLD paving to the building line · CIV paving (+ 200 m track if it fits) · IND cement
#   VIL  concrete lanes, the rest of the open ground packed earth ('vil_yard')
#   FARM strip fields along the block's long axis (12–30 m strips, 4 crop tones, 1 m 田埂) · PARK green (+ trees)
G2_SNAP, G2_STREET_CUT, G2_BIG_FP, G2_FARM_COV, G2_GREEN_IN, G2_REACH = 6.0, 60.0, 350.0, 0.08, 4.0, 150.0
G2_SPLIT_M2, G2_NB_R, G2_EMPTY_R, G2_EMPTY_M2 = 20000.0, 60.0, 35.0, 6000.0
G3_LANE_SIMPL, G3_LANE_WMAX = 2.0, 6.0

def load_lanes(path=os.path.join(HERE, 'p1_lanes.json')):
    if not os.path.exists(path): return []
    # G3: the traces are 1 m raster steps (zigzag → stair-stepped block edges / walls from the air): simplify 2 m, clamp 6 m 【估】
    out = []
    for l in json.load(open(path))['lanes']:
        if len(l['p']) < 2: continue
        ls = LineString(l['p']).simplify(G3_LANE_SIMPL)
        if ls.length < 1.0: continue
        out.append(dict(l, ls=ls, w=min(float(l['w']), G3_LANE_WMAX)))
    return out

def g2_ground(B, osm, by_id, G=None, ZW=None, lanes=None):
    """→ (plan list of dict(zone, k, inner, parts={kind: geometry}, fence=[LineString], axis), stats)."""
    st = Counter()
    G = AREA if G is None else G; ZW = dual_widths(osm['roads'], pairs(osm['roads']), G) if ZW is None else ZW
    lanes = load_lanes() if lanes is None else lanes
    car = [LineString([xz(*q) for q in r['p']]) for r in osm['roads'] if r['t'].get('highway') in CAR and len(r['p']) >= 2]
    near = [L for L in car if L.distance(G) < 400]
    base_ = unary_union(near + [G.boundary]); cut = []
    for l in sorted([l for l in lanes if l.get('k') == 'street' and l['len'] >= G2_STREET_CUT], key=lambda l: -l['len']):
        c = list(l['ls'].coords); ends = []
        for p, q in ((c[0], c[1]), (c[-1], c[-2])):
            L = math.dist(p, q) or 1.0; u = ((p[0] - q[0]) / L, (p[1] - q[1]) / L)
            ray = LineString([p, (p[0] + u[0] * G2_REACH, p[1] + u[1] * G2_REACH)])
            hit = ray.intersection(unary_union([base_] + cut[-400:])) if cut else ray.intersection(base_)
            pts = [g for g in getattr(hit, 'geoms', [hit]) if not g.is_empty]
            dd = min((Point(p).distance(g) for g in pts), default=None)
            ends.append((p[0] + u[0] * ((dd + 0.5) if dd is not None else G2_SNAP), p[1] + u[1] * ((dd + 0.5) if dd is not None else G2_SNAP)))
        cut.append(LineString([ends[0]] + c[1:-1] + [ends[1]]) if len(c) > 2 else LineString([ends[0], ends[1]]))
    blocks0 = [g for g in polygonize(unary_union(near + cut + [G.boundary])) if g.representative_point().within(G) and g.area >= 300]
    blocks = []
    for g in blocks0:   # big blocks: split along the real building layout (no 200 m grid) — see _morph_split
        if g.area <= G2_SPLIT_M2: blocks.append(g); continue
        parts_ = _morph_split(g.intersection(G), B, by_id)
        st['morph_split'] += len(parts_) > 1; blocks += parts_
    segs = _segs(osm['roads'], G.buffer(300), ZW)
    band = unary_union([L.buffer(hw + sw, cap_style=2, join_style=2) for _, L, hw, sw in segs])
    sband = unary_union([l['ls'].buffer(l['w'] / 2, cap_style=2, join_style=2) for l in lanes if l.get('k') == 'street']) if lanes else Polygon()
    lband = unary_union([l['ls'].buffer(l['w'] / 2, cap_style=1) for l in lanes if l.get('k') != 'street']) if lanes else Polygon()
    LG, LK = _lu(osm); green = unary_union([g for g, k in zip(LG, LK) if k in ('park', 'grass', 'garden', 'village_green')]) if LG else Polygon()
    inA = [b for b in B if G.buffer(50).contains(Point(b['x'], b['z']))]
    FP = [Polygon(b['p']).buffer(0) for b in inA]; FT = STRtree(FP)
    plan, area = [], Counter()
    for k, blk in enumerate(blocks):
        inner = blk.intersection(G).difference(band).buffer(0)
        if inner.is_empty or inner.area < 200: st['tiny'] += 1; continue
        fj = [j for j in FT.query(inner) if inner.contains(FP[j].centroid)]; fps = [FP[j] for j in fj]
        fa = sum(f.area for f in fps)
        tall = sum(FP[j].area for j in fj if (inA[j].get('h') or 0) >= G1_TALL_H) / max(1.0, fa)
        big = sum(f.area for f in fps if f.area >= G2_BIG_FP) / max(1.0, fa)
        zs = Counter((by_id.get(inA[j]['i']) or ('RES', -1))[0] for j in fj)
        zn = zs.most_common(1)[0][0] if zs else ('PARK' if inner.intersection(green).area > 0.5 * inner.area else 'OPEN')
        fpu = unary_union(fps) if fps else Polygon(); free = inner.difference(fpu).buffer(0)
        cov = fpu.area / inner.area; mfp = float(np.median([f.area for f in fps])) if fps else 0.0
        if inner.intersection(green).area > 0.5 * inner.area and cov < 0.1: zn = 'PARK'
        elif zn in ('RES', 'VIL', 'SLE', 'OPEN', 'OLD') and cov < G2_FARM_COV: zn = 'FARM'; st['to_farm'] += 1
        elif zn in ('RES', 'OLD', 'COM', 'SLE') and tall < G1_TALL_SHARE and big < 0.5 and mfp < G1_VIL_FP: zn = 'VIL'; st['to_vil'] += 1
        elif zn in ('VIL', 'SLE') and (big >= 0.5 or tall >= G1_TALL_SHARE): zn = 'RES'; st['to_res'] += 1
        elif zn == 'SLE': zn = 'VIL'; st['sle_vil'] += 1
        R = inner.minimum_rotated_rectangle; xs = list(R.exterior.coords)
        e1, e2 = (xs[0], xs[1]), (xs[1], xs[2])
        lg = e1 if math.dist(*e1) >= math.dist(*e2) else e2; ax = math.atan2(lg[1][1] - lg[0][1], lg[1][0] - lg[0][0])
        st_in = sband.intersection(inner).difference(fpu).buffer(0) if not sband.is_empty else Polygon()
        ln_in = lband.intersection(inner).difference(fpu).difference(st_in).buffer(0) if not lband.is_empty else Polygon()
        free2 = free.difference(st_in).difference(ln_in).buffer(0)
        parts, fence = {}, []
        if zn == 'RES':
            ins = inner.buffer(-G1_FENCE_IN, join_style=2)
            face = band.union(sband).buffer(G1_FENCE_IN + 2.5) if not sband.is_empty else band.buffer(G1_FENCE_IN + 2.5)
            gate = sband.buffer(1.0) if not sband.is_empty else Polygon()
            for g in getattr(ins, 'geoms', [ins]):
                if g.geom_type == 'Polygon' and g.area > 200:
                    f = g.exterior.intersection(face).difference(gate).difference(fpu.buffer(0.3))
                    for h in getattr(f, 'geoms', [f]):
                        if h.geom_type == 'LineString' and h.length > 3: fence.append(h)
            ring = ins.intersection(face.buffer(G1_RING_W)).difference(fpu.buffer(0.5))
            park = ins.intersection(face.buffer(G1_RING_W + G1_PARK_W)).difference(ring).difference(fpu.buffer(G1_APRON))
            apron = fpu.buffer(G1_APRON, join_style=2).intersection(ins).difference(fpu)
            parts['int_road'] = unary_union([ring, st_in, ln_in]).intersection(ins.buffer(G1_FENCE_IN)).difference(fpu)
            parts['res_parking'] = park.difference(parts['int_road'])
            rest = free2.difference(ring).difference(park).difference(apron)
            rest = rest.buffer(0)
            try: core = rest.buffer(-G2_GREEN_IN, join_style=2).buffer(G2_GREEN_IN * 0.6, join_style=2).buffer(0).intersection(rest)   # 宅间绿地 = the middle of wide gaps
            except Exception: core = rest.buffer(-G2_GREEN_IN).buffer(G2_GREEN_IN * 0.6).buffer(0); st['geos_retry'] += 1
            parts['res_apron'] = apron.union(rest.difference(core)).difference(parts['int_road']).difference(park)
            parts['res_green'] = core
        elif zn in ('COM', 'OLD'): parts['int_road'] = unary_union([st_in, ln_in]); parts['com_paving'] = free2
        elif zn == 'CIV':
            parts['int_road'] = unary_union([st_in, ln_in])
            tr = _track(free2, fpu, inner)
            if tr is not None: parts['civ_track'] = tr; free2 = free2.difference(tr)
            parts['civ_paving'] = free2
        elif zn == 'IND': parts['int_road'] = unary_union([st_in, ln_in]); parts['ind_cement'] = free2
        elif zn == 'VIL': parts['lane_conc'] = unary_union([st_in, ln_in]); parts['vil_yard'] = free2
        elif zn == 'PARK': parts['lane_conc'] = st_in; parts['park_green'] = free2.union(ln_in)
        elif zn == 'FARM':
            parts['farm_track'] = unary_union([st_in, ln_in])
            for kd, g in _strips(free2, ax, k).items(): parts[kd] = g
        parts = {a: g.buffer(0) for a, g in parts.items() if g is not None and not g.is_empty and g.area > 1}
        st[zn] += 1; area['inner_' + zn] += inner.area
        for a, g in parts.items(): area[a] += g.area
        plan.append(dict(zone=zn, k=k, tall=round(tall, 2), big=round(big, 2), cov=round(cov, 2), mfp=round(mfp), inner=inner, parts=parts, fence=fence,
                         c=[round(inner.centroid.x, 1), round(inner.centroid.y, 1)], n=len(fps), axis=round(math.degrees(ax), 1), area=round(inner.area)))
    tot = sum(v for a, v in area.items() if a.startswith('inner_'))
    cov = sum(v for a, v in area.items() if not a.startswith('inner_'))
    stats = dict(blocks=len(plan), cut_streets=len(cut), by_zone={z: st[z] for z in ('RES', 'VIL', 'FARM', 'OLD', 'COM', 'CIV', 'IND', 'PARK', 'OPEN') if st[z]},
                 rules={k: st[k] for k in ('to_farm', 'to_vil', 'to_res', 'sle_vil', 'morph_split', 'tiny') if st[k]},
                 area_m2={a: round(v) for a, v in sorted(area.items())}, fence_m=round(sum(f.length for p in plan for f in p['fence'])),
                 inner_m2=round(tot), covered_pct=round(100.0 * cov / max(1.0, tot), 1),
                 block_m2_p50=round(float(np.median([p['area'] for p in plan]))) if plan else 0)
    return plan, stats


def _strips(free, ax, seed):
    """strip fields across the block: 12–30 m strips along the long axis (ax rad), 4 crop tones by hash, 1 m 田埂 between 【估】."""
    if free.is_empty: return {}
    c = free.centroid; ca, sa = math.cos(ax), math.sin(ax)
    x0, z0, x1, z1 = free.bounds; R = math.hypot(x1 - x0, z1 - z0) / 2 + 5
    out = {'farm_a': [], 'farm_b': [], 'farm_c': [], 'farm_d': [], 'farm_bund': []}
    v = -R; i = 0
    while v < R:
        w = 12 + 18 * ((seed * 7919 + i * 104729) % 1000) / 1000.0
        q = Polygon([(-R, v), (R, v), (R, v + w - 1.0), (-R, v + w - 1.0)]); b = Polygon([(-R, v + w - 1.0), (R, v + w - 1.0), (R, v + w), (-R, v + w)])
        tf = lambda g: shapely.transform(g, lambda P: np.c_[c.x + P[:, 0] * ca - P[:, 1] * sa, c.y + P[:, 0] * sa + P[:, 1] * ca])
        kd = 'farm_' + 'abcd'[(seed * 31 + i * 17) % 4]
        out[kd].append(tf(q)); out['farm_bund'].append(tf(b)); v += w; i += 1
    return {k: unary_union(v_).intersection(free) for k, v_ in out.items() if v_}

def _morph_split(g, B, by_id):
    """split a big road block along its real building layout instead of a grid: every building gets a local ground class from
    its own 60 m neighbourhood (dense small footprints → v, big slabs / tall → r, else its zone), smoothed by its 4 nearest
    neighbours; each building owns its Voronoi cell (clipped to the block); cells of one class are merged into one sub-block.
    Ground > G2_EMPTY_R m from any building becomes its own sub-block (fields / open land). Classes 【估】."""
    from shapely.ops import voronoi_diagram
    from shapely.geometry import MultiPoint
    ins = [b for b in B if g.contains(Point(b['x'], b['z']))]
    if len(ins) < 4: return [g]
    P = [Polygon(b['p']).buffer(0) for b in ins]; C = np.array([[b['x'], b['z']] for b in ins])
    cls = []
    for k, b in enumerate(ins):
        d = np.hypot(*(C - C[k]).T); nb = np.nonzero(d <= G2_NB_R)[0]
        fa = sum(P[j].area for j in nb); big = sum(P[j].area for j in nb if P[j].area >= G2_BIG_FP) / max(1.0, fa)
        tall = sum(P[j].area for j in nb if (ins[j].get('h') or 0) >= G1_TALL_H) / max(1.0, fa)
        mfp = float(np.median([P[j].area for j in nb]))
        cls.append('r' if (big >= 0.5 or tall >= G1_TALL_SHARE) else 'v' if mfp < G1_VIL_FP else (by_id.get(b['i']) or ('RES', -1))[0])
    sm = []
    for k in range(len(ins)):
        d = np.hypot(*(C - C[k]).T); nn = np.argsort(d)[:5]; sm.append(Counter(cls[j] for j in nn).most_common(1)[0][0])
    vd = voronoi_diagram(MultiPoint([tuple(c) for c in C]), envelope=g.buffer(50))
    cells = {}
    for cell in vd.geoms:
        k = int(np.argmin(np.hypot(*(C - np.array(cell.representative_point().coords[0])).T)))
        # the generating point is inside its own cell
        for j in np.argsort(np.hypot(*(C - np.array(cell.centroid.coords[0])).T))[:6]:
            if cell.contains(Point(*C[j])): k = int(j); break
        cells.setdefault(sm[k], []).append(cell)
    fpu = unary_union(P); empty = g.difference(fpu.buffer(G2_EMPTY_R, join_style=2)).buffer(-1, join_style=2).buffer(1, join_style=2)
    empty = unary_union([h for h in getattr(empty, 'geoms', [empty]) if h.geom_type == 'Polygon' and h.area >= G2_EMPTY_M2]) if not empty.is_empty else empty
    out = []
    for c_, cs in cells.items():
        r = unary_union(cs).intersection(g).difference(empty).buffer(0)
        out += [h for h in getattr(r, 'geoms', [r]) if h.geom_type == 'Polygon' and h.area >= 300]
    out += [h for h in getattr(empty, 'geoms', [empty]) if h.geom_type == 'Polygon' and h.area >= 300]
    return out or [g]
