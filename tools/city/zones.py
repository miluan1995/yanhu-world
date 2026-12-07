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

def z3(B, roads, by_id, blocks, ZW=None, G=None):
    """turn active-area buildings onto their zone axis (≤ snap_max_deg). → (new B list, stats)."""
    G = AREA if G is None else G; ZW = dual_widths(roads, pairs(roads), G) if ZW is None else ZW
    SB = {k: (v.get('setback_m') or [0])[0] for k, v in RULES['zones'].items()}
    SM = {k: v.get('snap_max_deg', 15) for k, v in RULES['zones'].items()}
    tg = z3_targets(B, roads, by_id, blocks, ZW, G)
    segs = _segs(roads, G, ZW); T = STRtree([s[1] for s in segs])
    idx = {b['i']: k for k, b in enumerate(B)}; NB = list(B)
    near = [k for k, b in enumerate(B) if G.buffer(80).contains(Point(b['x'], b['z']))]
    PT = STRtree([Polygon(B[k]['p']).buffer(0) for k in near]); polys = {k: Polygon(B[k]['p']).buffer(0) for k in near}
    st, zc, src = Counter(), Counter(), Counter()
    for i, (t, how) in tg.items():
        k = idx[i]; b = B[k]; zn = (by_id.get(i) or ('RES', -1))[0]; st['in_area'] += 1
        if b.get('z2') == 'keep': st['keep'] += 1; continue
        a, _ = obb_angle(b['p'])
        if a is None: continue
        d = -_d90(a, t)
        if abs(d) <= 0.5: st['already'] += 1; continue
        if abs(d) > SM.get(zn, 15): st['too_far'] += 1; zc['far_' + zn] += 1; continue
        P0 = polys[k]; c = P0.centroid; q = _rot(b['p'], c.x, c.y, d); P1 = Polygon(q).buffer(0)
        bad = any(L.buffer(hw + max(sw, SB.get(zn, 0) or 0), cap_style=2, join_style=2).intersection(P1).area > 0.5
                  for _, L, hw, sw in (segs[j] for j in T.query(P1.buffer(20))))
        if bad: st['undo_road'] += 1; continue
        ov0 = ov1 = 0.0
        for j in PT.query(P1.buffer(1)):
            m = near[j]
            if m == k: continue
            Q = polys[m]; ov0 += Q.intersection(P0).area; ov1 += Q.intersection(P1).area
        if ov1 > ov0 + 1.0: st['undo_overlap'] += 1; continue
        polys[k] = P1; NB[k] = dict(b, p=q, z3=round(d, 1)); st['turned'] += 1; zc['turn_' + zn] += 1; src[how] += 1
    return NB, dict(st, by_zone=dict(zc), target_src=dict(src))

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
