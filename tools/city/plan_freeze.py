#!/usr/bin/env python3
"""city-plan-m1 · M0: freeze the city master-plan draft into the versioned repo input data/plan/.

  python3 tools/city/plan_freeze.py DRAFT_DIR [OSM_CITY_JSON]

DRAFT_DIR = the city-masterplan draft (plan.geojson, rules.json, interchanges.geojson; made by tools/city/plan_gen/,
which reads OSM / GloBFP / WorldCover inputs that are not in this repo). OSM_CITY_JSON (optional) = osm_city.json of the
pinned city source pack (pipeline/city/source.env); with it each `parcel` gets `sub` (the OSM landuse/amenity value of the
polygon it was made from, e.g. school / hospital), which build_city needs to keep its school / hospital facades.

What freezing adds on top of the draft (all deterministic, no new survey):
  * schema yanhu-plan/1, coordinates rounded to 1e-6 deg (≈ 0.1 m), compact JSON
  * node ids N000…, every feature has an id
  * road: `cls` (CJJ class: EXP / ART / COL / LOC / PED / RMP), `xs` (cross-section id = rules.roads archetype, `+GRADE`
    for a bridge / approach / underpass / ramp section, e.g. ART4+BRG), and the cross-section numbers build_city reads
    instead of its own WIDTH / SIDEWALK / LANES tables:
      lanes_n   lanes on this way (OSM lanes tag, else archetype default per direction × 1 or 2)
      w_cw      kerb-to-kerb carriageway m = lanes_n × lane_w + bike (ART4, per kerb side) + median (two-way divided)
                + shoulders (EXP); an OSM width tag wins (clamped 2…60 m) except on EXP
      w_walk    sidewalk m per side (rules.roads[arch].walk; 0 on EXP and on *_link ramps)
      walk_side 2 = both sides, 1 = left only, -1 = right only, 0 = none. left = (-t_z, t_x) in x/z (build_city ribbon
                normal). A paired one-way carriageway (OSM `pair`) gets a walk on its outer side only (the side away from
                its partner), so the inner walk no longer lies on the partner carriageway (city-zone-1 Z1 finding).
    lane widths / default lanes / bike / median / shoulder widths are 【估】 (CJJ 37 typical values, not surveyed).
  * EXP only on 运城绕城高速 S5902 (motorway / motorway_link); every other road is an open urban road (user 2026-12-08 09:30
    「全城没有封闭路」). plan_validate.py enforces it.
"""
import json, math, os, sys, hashlib

DRAFT = sys.argv[1]; OSMJ = sys.argv[2] if len(sys.argv) > 2 else None
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
OUT = os.path.join(ROOT, 'data', 'plan'); os.makedirs(OUT, exist_ok=True)
LON0, LAT0 = 110.99099, 35.01529
MX = math.cos(math.radians(LAT0)) * 111320.0
MY = 110574.0 + (111694.0 - 110574.0) * math.sin(math.radians(LAT0)) ** 2
xz = lambda lo, la: ((lo - LON0) * MX, -(la - LAT0) * MY)

# cross-section numbers 【估】 (CJJ 37-2012 typical: 3.5 m arterial lane, 3.25 collector, 3.0 local; EXP 3.75 + 3 m shoulders)
LANE_W = dict(EXP=3.75, ART4=3.5, ART2=3.5, ART1=3.5, COL2=3.25, COL1=3.25, LOC=3.25, PED=0.0)
LANES_DIR = dict(EXP=2, ART4=3, ART2=2, ART1=2, COL2=2, COL1=2, LOC=1, PED=0)
# non-motorised lane on the carriageway side, per kerb side: ART4 separated bike lane (机非分隔), others painted / mixed
# (rules.roads ART2 bike '(mixed or painted)'); LOC only on OSM tertiary (支路 with 非机动车道), not on residential / lanes
BIKE = dict(ART4=3.5, ART2=2.5, ART1=2.5, COL2=2.0, COL1=2.0, LOC=1.5)
MEDIAN = dict(EXP=3.0, ART4=2.0, ART2=2.0, COL2=2.0)   # divided two-way on ONE OSM way (paired ways: median lies between them)
SHOULDER = dict(EXP=3.0)
PED_W = 8.0
# plan-width-1 calibration (2026-12-08, Esri/Google z19 0.244 m/px measurements + 运城 bid/news red-line notices; table in
# rules.json `xsec_calib`): a 三/四幅路 (ART4) carries its non-motorised lane BEHIND a 机非隔离带, not on the motor
# carriageway (机场大道 2026-11 notice「机非隔离带及相邻两条机动车道、非机动车道」; 中银路 2021「机动车道和非机动车道中间的花带石」),
# measured motor carriageways = lanes × 3.5 + marginal strips (机场大道 4 lanes 14–14.5 m per direction). So for ART4:
#   w_cw   = lanes × 3.5 + 2 × 0.25 (路缘带) [+ 0.5 double yellow on an undivided single two-way way]
#   w_sep  = 机非隔离带 2.0 【估】 (measured 1.5–3), w_bike = 3.5 【估】 — data for M3 sections; build_city has only cw + walk,
#            so until M3 the side strip + bike lane are drawn as part of the walk band: w_walk = walk + w_sep + w_bike,
#            w_walk_ped keeps the pedestrian part (4.0).
#   frontage road mapped (OSM '<name>辅路' within 45 m along ≥ half the way): the 辅路 IS the non-motorised / side road → no bike, w_walk = w_sep
#            (the tree strip between main carriageway and 辅路; 中银南路 / 机场大道 measured 1.5–3.5 m).
#   single two-way ART4 way without a lanes tag: 2 lanes per direction (中银南路 north measured 4 lanes / 14.5 m; a divided
#            6-lane road is mapped as a pair in OSM), median = 0.5 painted (中银南路: centre line, no island).
# An arterial (ART*) bridge / underpass main line (grade BRG / UND): no bike lane on the carriageway (工农街 / 栖凤桥 decks are
# motor-only, bikes use the at-grade 辅路; 工农街 deck measured 15.5 m for 2 × 2 lanes). Collector / local
# bridges and railway underpasses keep their bike lane (no parallel at-grade route; 栖凤桥 deck ≈ 25 m read at z18, not changed).
ART4_SEP, ART4_EDGE, UNDIV_MEDIAN = 2.0, 0.25, 0.5
FRONTAGE = {}      # way id -> True when a '<name>辅路' way runs within 45 m (filled below)
CLS = dict(EXP='EXP', ART4='ART', ART2='ART', ART1='ART', COL2='COL', COL1='COL', LOC='LOC', PED='PED')

r6 = lambda v: round(v, 6)
def rgeom(g):
    def rc(c):
        if isinstance(c[0], (int, float)): return [r6(c[0]), r6(c[1])]
        return [rc(q) for q in c]
    return dict(type=g['type'], coordinates=rc(g['coordinates']))

plan = json.load(open(os.path.join(DRAFT, 'plan.geojson')))
rules = json.load(open(os.path.join(DRAFT, 'rules.json')))
icj = json.load(open(os.path.join(DRAFT, 'interchanges.geojson')))
roads_by_id = {f['properties']['id']: f for f in plan['features'] if f['properties']['layer'] == 'road'}

def to_int(v):
    try: return int(str(v).split(';')[0])
    except (TypeError, ValueError): return None

def side_of_partner(f, g):
    """+1 if partner way g lies on the left (-t_z, t_x) of way f, -1 right, 0 unknown (mean over f's vertices)"""
    P = [xz(*c) for c in f['geometry']['coordinates']]; Q = [xz(*c) for c in g['geometry']['coordinates']]
    acc = 0.0; n = 0
    for i in range(len(P) - 1):
        (ax, az), (bx, bz) = P[i], P[i + 1]; L = math.hypot(bx - ax, bz - az)
        if L < 1: continue
        tx, tz = (bx - ax) / L, (bz - az) / L; nx, nz = -tz, tx; mx, mz = (ax + bx) / 2, (az + bz) / 2
        best = None
        for j in range(len(Q) - 1):
            (cx, cz), (dx, dz) = Q[j], Q[j + 1]; ex, ez = dx - cx, dz - cz; ll = ex * ex + ez * ez
            t = 0 if ll < 1e-9 else max(0, min(1, ((mx - cx) * ex + (mz - cz) * ez) / ll))
            px, pz = cx + ex * t, cz + ez * t; d = math.hypot(px - mx, pz - mz)
            if best is None or d < best[0]: best = (d, px, pz)
        if best and best[0] < 80: acc += (best[1] - mx) * nx + (best[2] - mz) * nz; n += 1
    return 0 if n == 0 or abs(acc) < 1e-6 else (1 if acc > 0 else -1)

def xsec(p, tags_w):
    arch = p['arch']; hw = p['hw']; link = hw.endswith('_link'); ow = bool(p.get('oneway'))
    if arch == 'PED': return dict(lanes_n=0, w_cw=PED_W, w_walk=0.0, walk_side=0)
    ln = to_int(p.get('lanes'))
    if ln is not None: ln = max(1, min(ln, 4 if (ow or link) else 8))
    minor = hw in ('residential', 'unclassified', 'living_street', 'service')   # e.g. 禹都东街辅路: frontage road classed with its arterial
    a4 = arch == 'ART4' and not link and not minor; fr = a4 and FRONTAGE.get(p['id'], False)
    if ln is None: ln = (1 if (link or minor) else (2 if (a4 and not ow) else LANES_DIR[arch])) * (1 if (ow or link) else 2)
    w = ln * (3.5 if link else LANE_W['LOC'] if minor else LANE_W[arch])
    sides = 1 if ow else 2
    nobike = p.get('grade') in ('BRG', 'UND') and arch in ('ART4', 'ART2', 'ART1')   # arterial 跨线桥 / 下穿 main line
    extra = {}
    if not link and not minor:
        if a4:                                          # plan-width-1: bike behind the 机非隔离带, not on the carriageway
            w += 2 * ART4_EDGE + (0.0 if ow else UNDIV_MEDIAN)
            if not nobike and not fr: extra = dict(w_sep=ART4_SEP, w_bike=BIKE['ART4'])
            elif fr: extra = dict(w_sep=ART4_SEP, w_bike=0.0, frontage=1)
        else:
            if (arch != 'LOC' or hw == 'tertiary') and not nobike: w += BIKE.get(arch, 0.0) * (1 if ow else 2)
            if not ow: w += MEDIAN.get(arch, 0.0)
        w += SHOULDER.get(arch, 0.0) * sides + (0.75 if (ow and arch == 'EXP') else 0.0)   # EXP one-way: + left strip
    else: w += 2.5                                      # ramp: 1.25 m marginal strips each side 【估】
    if tags_w and arch != 'EXP': w = max(2.0, min(60.0, tags_w))
    walk = 0.0 if (link or arch == 'EXP') else float(rules['roads'][arch]['walk'])
    if extra and walk > 0:
        extra['w_walk_ped'] = 0.0 if fr else walk
        walk = extra['w_sep'] if fr else walk + extra['w_sep'] + extra['w_bike']
    ws = 2 if walk > 0 else 0
    if walk > 0 and ow and p.get('pair'):
        g = roads_by_id.get('w' + str(p['pair']).split('/')[-1])
        if g is not None:
            s = side_of_partner(roads_by_id[p['id']], g)
            if s: ws = -s                                 # walk on the side away from the partner
    return dict(lanes_n=ln, w_cw=round(w, 2), w_walk=walk, walk_side=ws, **extra)

# frontage roads (辅路): a way named '<name>辅路' within 45 m of an ART4 way (local metres)
from shapely.geometry import LineString as _LS
_fl = {}
for f in plan['features']:
    q = f['properties']
    if q['layer'] == 'road' and (q.get('name') or '').endswith('辅路'):
        _fl.setdefault(q['name'][:-2], []).append(_LS([xz(*c) for c in f['geometry']['coordinates']]))
for f in plan['features']:
    q = f['properties']
    if q['layer'] == 'road' and q['arch'] == 'ART4' and q.get('name') in _fl:
        g = _LS([xz(*c) for c in f['geometry']['coordinates']])
        n = max(2, int(g.length // 10)); pts = [g.interpolate(g.length * i / (n - 1)) for i in range(n)]
        FRONTAGE[q['id']] = sum(1 for pt in pts if any(h.distance(pt) < 45 for h in _fl[q['name']])) >= 0.5 * n   # 辅路 alongside ≥ half the way

# OSM width tags + parcel sub-type from the pinned source pack (optional)
osm_w, lu_src = {}, []
if OSMJ:
    o = json.load(open(OSMJ))
    for r in o['roads']:
        t = r['t']
        if t.get('width'):
            try: osm_w['w' + str(r['id']).lstrip('w')] = float(str(t['width']).split()[0].replace('m', ''))
            except ValueError: pass
    from shapely.geometry import Polygon, shape
    for f in o['landuse']:
        t = f['t']; k = t.get('amenity') or t.get('landuse') or t.get('leisure') or t.get('natural')
        if k and len(f['p']) >= 4:
            try:
                g = Polygon(f['p']).buffer(0)
                if not g.is_empty: lu_src.append((g, k))
            except Exception: pass

out_f = []; nn = 0; stat = dict(roads=0, exp=0, paired_outer=0, osm_width=0, parcel_sub=0)
for f in plan['features']:
    p = dict(f['properties']); L = p['layer']
    if L == 'node' and not p.get('id'): p['id'] = 'N%03d' % nn; nn += 1
    if L == 'road':
        stat['roads'] += 1
        p['cls'] = 'RMP' if p['hw'].endswith('_link') and p['arch'] != 'EXP' else CLS[p['arch']]
        p['xs'] = p['arch'] + ('+' + p['grade'] if p.get('grade') else '')
        tw = osm_w.get(p['id']); stat['osm_width'] += tw is not None and p['arch'] != 'EXP'
        p.update(xsec(p, tw)); stat['frontage'] = stat.get('frontage', 0) + bool(p.get('frontage')); stat['exp'] += p['arch'] == 'EXP'; stat['paired_outer'] += p['walk_side'] in (1, -1)
    if L == 'parcel' and lu_src:
        from shapely.geometry import shape
        g = shape(f['geometry']).buffer(0); best = (0, None)
        for g2, k in lu_src:
            if g2.bounds[0] > g.bounds[2] or g2.bounds[2] < g.bounds[0] or g2.bounds[1] > g.bounds[3] or g2.bounds[3] < g.bounds[1]: continue
            a = g.intersection(g2).area / max(g.area, 1e-12)
            if a > best[0]: best = (a, k)
        if best[1] and best[0] > 0.6: p['sub'] = best[1]; stat['parcel_sub'] += 1
    out_f.append(dict(type='Feature', properties=p, geometry=rgeom(f['geometry'])))

# ic layer: the draft plan carries the 55 structures; the 19 平交渠化 clusters (CH, not 立交) that roads reference by `ic`
# come from interchanges.geojson so every road.ic resolves. keepout polygons (underdeck 桥下空间 / approach_wall 挡墙 U 槽)
# move into the plan as layer `keepout` with the id of the ic hull they overlap most.
from shapely.geometry import shape
have = {f['properties']['id'] for f in out_f if f['properties']['layer'] == 'ic'}
ich = [(f['properties']['id'], shape(f['geometry']).buffer(0)) for f in icj['features'] if f['properties'].get('layer') == 'ic']
for f in icj['features']:
    q = f['properties']
    if q.get('layer') == 'ic' and q['id'] not in have:
        out_f.append(dict(type='Feature', properties=dict(layer='ic', id=q['id'], name=q.get('name'), type=q.get('type'), levels=q.get('levels'),
                     zmax=q.get('zrel_max_m'), zmin=q.get('zrel_min_m'), est=q.get('est'), detail='interchanges.geojson'), geometry=rgeom(f['geometry'])))
        stat['ic_added'] = stat.get('ic_added', 0) + 1
nk = 0
for f in icj['features']:
    q = f['properties']
    if q.get('layer') != 'keepout': continue
    g = shape(f['geometry']).buffer(0); best = (-1.0, None)
    for i_, h in ich:
        a = g.intersection(h).area if g.intersects(h) else -g.distance(h)
        if a > best[0]: best = (a, i_)
    out_f.append(dict(type='Feature', properties=dict(layer='keepout', id='K%03d' % nk, kind=q['kind'], ic=best[1], area_m2=q.get('area_m2'), rule=q.get('rule')),
                      geometry=rgeom(f['geometry']))); nk += 1
stat['keepout'] = nk
for f in out_f:
    p = f['properties']
    if p['layer'] == 'road' and p.get('zprof') and any(p['zprof'][i + 1][0] < p['zprof'][i][0] for i in range(len(p['zprof']) - 1)):
        p['zprof'] = sorted(p['zprof']); p['zprof_note'] = 'sorted by s at freeze (draft solver emitted two pieces out of order) — recheck in M3g'
        stat['zprof_sorted'] = stat.get('zprof_sorted', 0) + 1
src_sha = {k: hashlib.sha256(open(os.path.join(DRAFT, k), 'rb').read()).hexdigest()[:12] for k in ('plan.geojson', 'rules.json', 'interchanges.geojson')}
head = {k: v for k, v in plan.items() if k not in ('features', 'schema', 'type', 'name')}
P = dict(type='FeatureCollection', name='yanhu-plan', schema='yanhu-plan/1', version='m0b-plan-width-1-2026-12-08', draft_sha256_12=src_sha,
         xsec_est='lane_w ' + json.dumps(LANE_W) + ', lanes/dir ' + json.dumps(LANES_DIR) + ', bike ' + json.dumps(BIKE) + ', median ' + json.dumps(MEDIAN) + ', shoulder ' + json.dumps(SHOULDER) + ' — all 【估】; plan-width-1: ART4 w_cw = lanes×3.5 + 2×0.25 (+0.5 undivided), bike + 机非隔离带 2.0 moved to w_sep/w_bike (drawn in the walk band until M3), 辅路-mapped ART4 → walk = sep only, BRG/UND no bike — calibrated on 8 measured sections (rules.json xsec_calib)',
         licence='© OpenStreetMap contributors (ODbL 1.0); GloBFP / CMAB / ESA WorldCover CC BY 4.0; classification and estimates = this repo',
         **head, features=out_f)
json.dump(P, open(os.path.join(OUT, 'plan.geojson'), 'w'), ensure_ascii=False, separators=(',', ':'))
rules['schema'] = 'yanhu-plan-rules/1'
CAL = json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'xsec_calib.json')))
rules['xsec_calib'] = CAL
_meas = {q['way']: q['measured']['cw_m'] for q in CAL['sites']}
for f in out_f:
    q = f['properties']
    if q['layer'] == 'road' and q['id'] in _meas: q['w_meas'] = _meas[q['id']]   # measured kerb-to-kerb (per carriageway / direction), rules.json xsec_calib
json.dump(rules, open(os.path.join(OUT, 'rules.json'), 'w'), ensure_ascii=False, indent=1)
icj_f = [dict(type='Feature', properties=f['properties'], geometry=rgeom(f['geometry'])) for f in icj['features']]
json.dump(dict({k: v for k, v in icj.items() if k != 'features'}, schema='yanhu-plan/1 · interchanges', features=icj_f),
          open(os.path.join(OUT, 'interchanges.geojson'), 'w'), ensure_ascii=False, separators=(',', ':'))
# north world N0 (app roads.js reads app/public/data/roads.json with its own SIDEWALK table): the plan cross-section per way,
# keyed by the roads.json id, fetched by main.js only under ?plan=1 (app/public/data/plan_n0.json, a few KB)
rj = json.load(open(os.path.join(ROOT, 'app', 'public', 'data', 'roads.json')))
n0 = {}
for r in rj:
    pr = roads_by_id.get('w' + str(r.get('id', '')).split('/')[-1])
    if pr is None: continue
    q = next(f['properties'] for f in out_f if f['properties'].get('id') == pr['properties']['id'] and f['properties']['layer'] == 'road')
    if q['arch'] == 'PED' or r.get('c') in ('gujie', 'pedestrian', 'footway', 'path', 'steps', 'cycleway', 'track'): continue   # 盬街 stone etc. stay hand-set
    n0[r['id']] = dict(a=q['arch'], w=q['w_cw'], sw=q['w_walk'] if q['walk_side'] else 0.0, ws=q['walk_side'])
json.dump(dict(schema='yanhu-plan/1 · n0 roads', version=P['version'], src='data/plan/plan.geojson (tools/city/plan_freeze.py)', roads=n0),
          open(os.path.join(ROOT, 'app', 'public', 'data', 'plan_n0.json'), 'w'), ensure_ascii=False, separators=(',', ':'))
print('plan_n0.json', len(n0), 'of', len(rj), 'roads.json ways')
for k in ('plan.geojson', 'rules.json', 'interchanges.geojson'): print(k, os.path.getsize(os.path.join(OUT, k)), 'B')
print(stat)
