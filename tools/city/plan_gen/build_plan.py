# city-masterplan · draft citywide layout (research round, offline, run by hand)
# python3 build_plan.py  → plan.geojson, rules.json, stats.json, roads_table.json (this directory)
# Inputs (read only): work/city-2/src (city-src-v2: osm_city.json, buildings_city.json, wc.npy),
#   /tmp/cmp-src/osm_extra.json (rail / aeroway / water / signals parsed from work/city-1/osm, OSM API 2026-12-03),
#   /tmp/cmp-src/named.json (named features from the same tiles), work/streets-arch-1/data/classified.json (archetypes),
#   main 3cae5fa tools/kit/kit.json (placement numbers), assets/registry/registry.json (ids, status).
# Frame = pipeline/build_city.py: origin 钟楼 110.99099E 35.01529N, x east m, z south m. GeoJSON coords stay WGS-84 (RFC 7946).
# Every threshold below is 【估】 unless it names a source. Nothing here is copied from Streetmix/Blosm/MapGenerator code.
import json, math, os, sys, collections, subprocess
import numpy as np
from shapely.geometry import LineString, Polygon, Point, MultiPolygon, box, mapping, shape
from shapely.ops import unary_union, polygonize
from shapely.strtree import STRtree

HERE = os.path.dirname(os.path.abspath(__file__))
W = os.path.abspath(os.path.join(HERE, '..'))
SRC = os.path.join(W, 'city-2', 'src')
LON0, LAT0 = 110.99099, 35.01529
MX = math.cos(math.radians(LAT0)) * 111320.0
MY = 110574.0 + (111694.0 - 110574.0) * math.sin(math.radians(LAT0)) ** 2
xz = lambda lon, lat: ((lon - LON0) * MX, -(lat - LAT0) * MY)
ll = lambda x, z: (round(LON0 + x / MX, 6), round(LAT0 - z / MY, 6))

# ---- coordinate helpers for 豆包 / Baidu pins (GCJ-02 / BD-09 → WGS-84), inverse by fixed-point iteration ----
A_, EE = 6378245.0, 0.00669342162296594323
def _tlat(x, y):
    r = -100 + 2 * x + 3 * y + .2 * y * y + .1 * x * y + .2 * math.sqrt(abs(x))
    r += (20 * math.sin(6 * x * math.pi) + 20 * math.sin(2 * x * math.pi)) * 2 / 3
    r += (20 * math.sin(y * math.pi) + 40 * math.sin(y / 3 * math.pi)) * 2 / 3
    r += (160 * math.sin(y / 12 * math.pi) + 320 * math.sin(y * math.pi / 30)) * 2 / 3; return r
def _tlon(x, y):
    r = 300 + x + 2 * y + .1 * x * x + .1 * x * y + .1 * math.sqrt(abs(x))
    r += (20 * math.sin(6 * x * math.pi) + 20 * math.sin(2 * x * math.pi)) * 2 / 3
    r += (20 * math.sin(x * math.pi) + 40 * math.sin(x / 3 * math.pi)) * 2 / 3
    r += (150 * math.sin(x / 12 * math.pi) + 300 * math.sin(x / 30 * math.pi)) * 2 / 3; return r
def wgs2gcj(lon, lat):
    dl, dp = _tlat(lon - 105, lat - 35), _tlon(lon - 105, lat - 35); rl = lat / 180 * math.pi
    m = 1 - EE * math.sin(rl) ** 2; sm = math.sqrt(m)
    dl = dl * 180 / ((A_ * (1 - EE)) / (m * sm) * math.pi); dp = dp * 180 / (A_ / sm * math.cos(rl) * math.pi)
    return lon + dp, lat + dl
def gcj2wgs(lon, lat):
    x, y = lon, lat
    for _ in range(4):
        gx, gy = wgs2gcj(x, y); x, y = x - (gx - lon), y - (gy - lat)
    return x, y
def bd2gcj(lon, lat):
    x, y = lon - 0.0065, lat - 0.006; z = math.hypot(x, y) - 2e-5 * math.sin(y * math.pi * 3000 / 180)
    t = math.atan2(y, x) - 3e-6 * math.cos(x * math.pi * 3000 / 180); return z * math.cos(t), z * math.sin(t)
def bd2wgs(lon, lat): return gcj2wgs(*bd2gcj(lon, lat))

# ---- inputs ----
O = json.load(open(os.path.join(SRC, 'osm_city.json')))
B = json.load(open(os.path.join(SRC, 'buildings_city.json')))
EX = json.load(open('/tmp/cmp-src/osm_extra.json'))
NM = json.load(open('/tmp/cmp-src/named.json'))
CL = {c['id'].replace('way/', 'w'): c for c in json.load(open(os.path.join(W, 'streets-arch-1', 'data', 'classified.json')))}
WT = os.path.join(W, 'city-zone-1', 'wt')
KIT = json.loads(subprocess.check_output(['git', '-C', WT, 'show', 'origin/main:tools/kit/kit.json']))
REG = json.loads(subprocess.check_output(['git', '-C', WT, 'show', 'origin/main:assets/registry/registry.json']))
REGS = {a['id']: a['status'] for a in REG['assets']}
WC = np.load(os.path.join(SRC, 'wc.npy')); WCM = json.load(open(os.path.join(SRC, 'wc_meta.json')))

# plan extent = city source pack (README: lon 110.924–111.088, lat 34.970–35.126)
EXT_LL = (110.924, 34.970, 111.088, 35.126)
x0, z1 = xz(EXT_LL[0], EXT_LL[1]); x1, z0 = xz(EXT_LL[2], EXT_LL[3])
EXT = box(x0, z0, x1, z1)
NORTH = box(-819.63, -2297.62, 2462.53, 1696.31)          # world.json extent: hand-built north world (roads.json / streets.js)
LAKESTRIP = box(-819.63, 1702.38, 3284.37, 3030.38)       # saltlake/meta.json extent (盐湖 hand-built strip)
P1 = box(-2000, 0, -820, 1600)                             # city-zone-1 zone_rules.json areas[P1]

def line_xz(p): return [xz(a, b) for a, b in p]

# ---- road network ----
RANK = {'motorway': 9, 'trunk': 8, 'primary': 7, 'secondary': 6, 'tertiary': 5, 'unclassified': 4, 'residential': 3,
        'living_street': 2, 'pedestrian': 2, 'service': 1}
def base(hw): return (hw or '').replace('_link', '')
roads = []
for r in O['roads']:
    hw = r['t'].get('highway'); b = base(hw)
    if b not in RANK or len(r['p']) < 2: continue
    c = CL.get(r['id'])
    roads.append(dict(id=r['id'], hw=hw, b=b, name=r['t'].get('name', ''), oneway=r['t'].get('oneway') == 'yes',
                      lanes=r['t'].get('lanes'), arch=(c or {}).get('arch'), paired=(c or {}).get('paired'),
                      v=(c or {}).get('v'), geom=LineString(line_xz(r['p']))))
rails = [LineString(line_xz(w['p'])) for w in EX['extra'] if w['t'].get('railway') == 'rail' and len(w['p']) >= 2]
waters = [w for w in O['water']]
river_lines = [LineString(line_xz(w['p'])) for w in waters if w['t'].get('waterway') in ('river', 'canal') and len(w['p']) >= 2]
water_polys = []
for w in waters + [e for e in EX['extra'] if e['t'].get('natural') == 'water']:
    p = w['p']
    if len(p) >= 4 and p[0] == p[-1] and (w['t'].get('natural') == 'water' or 'water' in w['t'] or w['t'].get('landuse') == 'salt_pond'):
        g = Polygon(line_xz(p)).buffer(0)
        if g.area > 50: water_polys.append((g, w['t']))
aero = [Polygon(line_xz(e['p'])).buffer(0) for e in EX['extra'] if e['t'].get('aeroway') == 'aerodrome' and len(e['p']) >= 4]
runway = [LineString(line_xz(e['p'])) for e in EX['extra'] if e['t'].get('aeroway') == 'runway']

# ---- blocks = faces of the network (CityEngine / citygen / MapGenerator all do this) ----
# edges: every carriageway class except service (service = inside lots), plus rail and rivers; extent outline closes the edge faces
edge_lines = [r['geom'] for r in roads if r['b'] != 'service'] + rails + river_lines + [EXT.exterior]
merged = unary_union(edge_lines)
faces = [f for f in polygonize(merged) if f.area > 400]
faces = [f.intersection(EXT) for f in faces]
faces = [f for f in faces if not f.is_empty and f.area > 400]
print('faces', len(faces))

# ---- per-face evidence ----
LU = collections.defaultdict(list)
for l in O['landuse']:
    t = l['t']; p = l['p']
    if len(p) < 4: continue
    k = t.get('landuse') or t.get('leisure') or t.get('amenity') or t.get('natural')
    cat = {'residential': 'RES', 'commercial': 'COM', 'retail': 'COM', 'industrial': 'IND', 'park': 'PARK', 'grass': 'PARK',
           'forest': 'GRNF', 'wood': 'GRNF', 'garden': 'PARK', 'flowerbed': 'PARK', 'school': 'CIV', 'hospital': 'CIV',
           'pitch': 'CIV', 'stadium': 'CIV', 'sports_centre': 'CIV', 'railway': 'TRN', 'resort': 'PARK'}.get(k)
    if cat:
        g = Polygon(line_xz(p)).buffer(0)
        if g.area > 30: LU[cat].append(g)
LUT = {k: STRtree(v) for k, v in LU.items()}
# north hand-built world: its own buildings (app/public/data/buildings.json, main) are not in the city pack → add them as evidence
NB = json.loads(subprocess.check_output(['git', '-C', WT, 'show', 'origin/main:app/public/data/buildings.json']))['b']
nadd = 0
for nb in NB:
    pg = Polygon(nb['p'])
    if pg.area < 5: continue
    c = pg.centroid
    if not NORTH.contains(c): continue
    B.append(dict(x=c.x, z=c.y, a=pg.area, h=nb['h'], fn='', src='north')); nadd += 1
print('north buildings added', nadd)
bpts = np.array([[b['x'], b['z']] for b in B]); barea = np.array([b['a'] for b in B]); bh = np.array([b['h'] for b in B])
bfn = [b.get('fn') or '' for b in B]
BT = STRtree([Point(p) for p in bpts])
WTREE = STRtree([g for g, _ in water_polys]) if water_polys else None
SALT = [g for g, t in water_polys if t.get('landuse') == 'salt_pond' or t.get('water') == 'salt_lake']

def wc_hist(poly, step=20.0):
    minx, minz, maxx, maxz = poly.bounds; xs = np.arange(minx + step / 2, maxx, step); zs = np.arange(minz + step / 2, maxz, step)
    if len(xs) == 0 or len(zs) == 0: xs, zs = np.array([poly.centroid.x]), np.array([poly.centroid.y])
    X, Z = np.meshgrid(xs, zs); X = X.ravel(); Z = Z.ravel()
    from shapely import contains_xy
    m = contains_xy(poly, X, Z)
    if m.sum() == 0: X, Z = np.array([poly.representative_point().x]), np.array([poly.representative_point().y])
    else: X, Z = X[m], Z[m]
    lon = LON0 + X / MX; lat = LAT0 - Z / MY
    j = ((lon - WCM['lon0']) / WCM['deg']).astype(int); i = ((WCM['lat_top'] - lat) / WCM['deg']).astype(int)
    ok = (i >= 0) & (j >= 0) & (i < WC.shape[0]) & (j < WC.shape[1])
    v = WC[i[ok], j[ok]]
    h = collections.Counter(v.tolist()); n = max(1, sum(h.values()))
    return {k: c / n for k, c in h.items()}

def frac(poly, cat):
    if cat not in LUT: return 0.0
    a = 0.0
    for g in LUT[cat].geometries.take(LUT[cat].query(poly)):
        a += poly.intersection(g).area
    return min(1.0, a / poly.area)

blocks = []
for k, f in enumerate(faces):
    idx = [i for i in BT.query(f, predicate='contains')]
    n = len(idx); fa = barea[idx] if n else np.array([0.0]); hh = bh[idx] if n else np.array([0.0])
    cov = float(fa.sum() / f.area) if n else 0.0
    fnc = collections.Counter(bfn[i] for i in idx)
    res = (fnc['Residence'] + fnc['residential'] + fnc['apartments']) / max(1, n)
    bus = (fnc['Business'] + fnc['Office'] + fnc['commercial'] + fnc['retail'] + fnc['office']) / max(1, n)
    pub = (fnc['Public service'] + fnc['school'] + fnc['college']) / max(1, n)
    ind = (fnc['industrial'] + fnc['Industry'] + fnc['warehouse']) / max(1, n)
    c = f.representative_point(); d0 = math.hypot(c.x, c.y)
    ev = dict(n=n, cov=round(cov, 3), fp50=float(np.median(fa)), h50=float(np.median(hh)), h90=float(np.percentile(hh, 90)),
              res=round(res, 2), bus=round(bus, 2), pub=round(pub, 2), ind=round(ind, 2), d0=round(d0))
    for cat in ('RES', 'COM', 'IND', 'PARK', 'CIV', 'TRN', 'GRNF'): ev['lu_' + cat] = round(frac(f, cat), 2)
    wat = sum(f.intersection(g).area for g in WTREE.geometries.take(WTREE.query(f))) / f.area if WTREE else 0
    ev['water'] = round(min(1, wat), 2)
    ev['salt'] = round(min(1, sum(f.intersection(g).area for g in SALT) / f.area), 2) if SALT else 0
    ev['aero'] = round(min(1, sum(f.intersection(g).area for g in aero) / f.area), 2) if aero else 0
    wh = wc_hist(f)
    ev['wc_crop'] = round(wh.get(40, 0), 2); ev['wc_built'] = round(wh.get(50, 0), 2); ev['wc_tree'] = round(wh.get(10, 0) + wh.get(20, 0), 2)
    ev['wc_water'] = round(wh.get(80, 0) + wh.get(90, 0), 2); ev['wc_bare'] = round(wh.get(60, 0), 2); ev['wc_grass'] = round(wh.get(30, 0), 2)
    blocks.append(dict(k=k, g=f, ev=ev))

# ---- land-use rule (order matters; every threshold 【估】; same spirit as city-zone-1 zones.py Z0 + new non-built classes) ----
def classify(e, g):
    c = g.representative_point()
    if 2 * g.area / g.length < 12 and e['n'] == 0: return 'RDR', 'thin face between carriageways / road edges (道路用地: median, verge, ramp gore); width = 2A/P < 12 m'
    if e['salt'] > 0.3 or (LAKESTRIP.contains(c) and (e['wc_water'] + e['wc_bare']) > 0.5 and e['n'] < 10): return 'SALT', 'OSM salt_pond/salt_lake or lake strip + WorldCover water/bare'
    if e['water'] > 0.5 or e['wc_water'] > 0.6: return 'WATER', 'OSM water / WorldCover 80-90'
    if e['aero'] > 0.3: return 'AIR', 'OSM aeroway=aerodrome'
    if e['lu_TRN'] > 0.4: return 'TRN', 'OSM landuse=railway'
    if e['lu_PARK'] > 0.4: return 'PARK', 'OSM park/grass/garden'
    if e['lu_GRNF'] > 0.5 and e['cov'] < 0.05: return 'GRN', 'OSM landuse=forest / natural=wood (中条山 foothill forest polygon)'
    if e['lu_CIV'] > 0.3 or (e['pub'] > 0.4 and e['n'] >= 3): return 'CIV', 'OSM school/hospital/pitch or CMAB Public service'
    if e['lu_IND'] > 0.3 or e['ind'] > 0.3 or (e['n'] >= 3 and e['fp50'] > 1200 and e['h50'] < 16): return 'IND', 'OSM industrial / CMAB / footprint >1200 m² & h<16 【估】'
    if e['d0'] <= 1300 and e['n'] >= 5 and e['h50'] < 12: return 'OLD', 'within 1.3 km of 钟楼, median h <12 m 【估】'
    if e['lu_COM'] > 0.3 or (e['bus'] > 0.3 and e['n'] >= 3): return 'COM', 'OSM commercial/retail or CMAB Business/Office'
    if e['lu_RES'] > 0.3 or (e['res'] > 0.5 and e['n'] >= 3) or (e['n'] >= 3 and e['h50'] >= 15): return 'RES', 'OSM residential / CMAB Residence / median h ≥15 m'
    if e['n'] >= 8 and e['fp50'] < 300 and e['h50'] < 10 and e['cov'] > 0.12: return 'VIL', 'dense low small footprints (城中村/村庄) 【估】'
    if e['wc_crop'] >= 0.35 and e['cov'] < 0.12: return 'FARM', 'WorldCover cropland 40 (条田)'
    if e['n'] >= 3 and e['cov'] >= 0.08: return ('VIL' if e['fp50'] < 300 else 'RES'), 'built, no tag → by footprint 【估】'
    if e['wc_tree'] + e['wc_grass'] > 0.5: return 'GRN', 'WorldCover tree/shrub/grass (防护绿地/林地)'
    if e['wc_crop'] >= 0.2: return 'FARM', 'WorldCover cropland 40'
    return 'OPEN', 'unbuilt, untagged (空地/待建) 【估】'
for b in blocks:
    b['lu'], b['why'] = classify(b['ev'], b['g'])
    b['est'] = b['why'].count('【估】') > 0 or not any(s in b['why'] for s in ('OSM',))

# ---- districts = dissolved same-class blocks (CityEngine/ArcGIS Urban: zoning boundaries never overlap, merge adjacent same type) ----
zones = []
by = collections.defaultdict(list)
for b in blocks: by[b['lu']].append(b['g'].buffer(0.5))
for lu, gs in by.items():
    u = unary_union(gs).buffer(-0.5)
    parts = list(u.geoms) if isinstance(u, MultiPolygon) else [u]
    for p in parts:
        if p.area > 2000: zones.append(dict(lu=lu, g=p))

# ---- roads: named arterial / secondary table ----
XSEC = {  # cross-section types (streets-arch-1 ARCH, CJJ 37 §5.2/5.3; local photo/news evidence in RESEARCH §3)
 'EXP': dict(zh='高速公路·封闭（仅运城绕城高速 S5902，城外）', segs=['shoulder 3', 'lane×2', 'median 2.5–4 + rail', 'lane×2', 'shoulder 3'], walk=0, median='xs.median + fu.wbeam', side_sep=None, bike=None,
             note='用户 2026-12-08 09:30「全城没有封闭路」: EXP is used only for the motorway ring outside the built-up city (assumption, PLAN §8 Q2)'),
 'ART4': dict(zh='主干路·三/四幅', segs=['walk 4', 'bike 3.5–4', 'side_sep 2–6', 'lane×3', 'median 2–6', 'lane×3', 'side_sep', 'bike', 'walk'], walk=4.0, median='xs.median_green', side_sep='xs.side_sep', bike='xs.bike'),
 'ART2': dict(zh='主干路·两幅', segs=['walk 4', 'lane×2–3', 'median 2–5 (green)', 'lane×2–3', 'walk 4'], walk=4.0, median='xs.median_green', side_sep=None, bike='(mixed or painted)'),
 'ART1': dict(zh='主干路·单幅', segs=['walk 4', 'lane×2', 'double yellow / fu.rail_median', 'lane×2', 'walk 4'], walk=4.0, median='xs.centre_line (+fu.rail_median where photo)', side_sep=None, bike=None),
 'COL2': dict(zh='次干路·两幅', segs=['walk 3.5', 'lane×2', 'median 2–4', 'lane×2', 'walk 3.5'], walk=3.5, median='xs.median_green', side_sep=None, bike=None),
 'COL1': dict(zh='次干路·单幅', segs=['walk 3', 'lane×1–2', 'centre line', 'lane×1–2', 'walk 3'], walk=3.0, median='xs.centre_line', side_sep=None, bike=None),
 'LOC': dict(zh='支路/街坊路', segs=['walk 0–3', 'lane', 'lane', 'walk 0–3'], walk=2.0, median=None, side_sep=None, bike=None),
 'PED': dict(zh='步行街', segs=['paving 6–15 wall to wall'], walk=10.0, median=None, side_sep=None, bike=None),
}
# grade-separated sections (interchanges.geojson; worn ON TOP of the surface archetype, which keeps the road's lanes / median):
XSEC_G = {
 'BRG': dict(zh='桥面（跨线桥 / 高架 / 匝道桥）', segs=['xs.deck_edge 0.5 + fu.bridge_barrier (F 型混凝土护栏 0.5×1.1)', 'lanes (as the surface archetype, no walk unless OSM sidewalk / 人非共板 evidence)', 'median barrier (fu.bridge_barrier double) or fu.rail_median', 'mirror'],
             under='fu.pier every 25–35 m (柳河东路 550 m / 17 跨 ≈ 32 m) + xs.deck_soffit; fu.abutment at the OSM bridge ends', top=['fu.lamp_double on the median barrier or fu.lamp_cobra on the edge barrier (H10–12)', 'fu.antithrow_net over railways / roads (柳河东路 防抛网)', 'fu.sound_wall only where a RES block is ≤ 30 m from the deck edge 【估】'],
             no=['trees', 'bins', 'bus stops', 'bollards', 'manholes']),
 'APR': dict(zh='引道（桥头填土 / 挡墙段）', segs=['walk on top only if the surface archetype has one', 'lanes', 'xs.retaining_wall both sides (vertical, 0–H m) or 1:1.5 slope where the corridor is ≥ 2·H wider than the road 【估】'],
             top=['fu.wbeam or fu.bridge_barrier where zrel > 1.5 m', 'lamps as the surface archetype'], no=['street trees in tree pits (use the wall-top planter)', 'bus stops where zrel > 1.0 m']),
 'UND': dict(zh='下穿（U 槽 + 框架桥）', segs=['xs.u_trough wall both sides (0–6 m)', 'walk 1.5–3 (解放桥: 机动车 1 孔 12 m + 非机动车 2 孔 6 m)', 'lanes'], top=['fu.rail_ped on the trough coping', 'fu.lamp_wall in the box'], no=['trees', 'bus stops', 'frontage']),
 'RMP': dict(zh='匝道（互通 / 跨线桥匝道，单向 1–2 车道 7–9 m）', segs=['xs.deck_edge or xs.retaining_wall', 'lane×1–2 (oneway)', 'shoulder 1–2.5'], top=['fu.bridge_barrier', 'fu.lamp_cobra single side'], no=['walk', 'trees on deck', 'bus stops']),
}
ARCH_OVR = {  # road-level diff over the streets-arch-1 classifier, each with its evidence (RESEARCH §3.2)
 '圣惠路': ('ART4', '机非隔离栏 + 红色非机动车道 (运城文明网 2023-05-08); classifier said EXP (trunk, no frontage)'),
 '圣惠南路': ('ART4', 'same street as 圣惠路 (2023-05-08 news covers 圣惠路); 【估】 for the south part'),
 '禹都东街': ('ART4', '机非分离、人非共板 (人民网山西 2022-03-17)'),
 '红旗东街': ('ART4', '双向八车道 + 景观大道 (yuncheng.gov.cn 2021-12-23); classifier agrees'),
}
OPEN_SRC = '用户 2026-12-08 09:30「全城没有封闭路」→ 开放式城市主干（人行道、临街带、公交站、信号）; classifier said EXP'
FULU = {r['t'].get('name', '')[:-2] for r in O['roads'] if r['t'].get('name', '').endswith('辅路')}   # roads with OSM 辅路 = 三/四幅
def open_arch(r):   # trunk / primary the classifier called EXP → open urban arterial
    return 'ART4' if r['name'] in FULU else ('ART2' if r['paired'] else 'ART1')
def arch_of(r):
    if r['name'] in ARCH_OVR: return ARCH_OVR[r['name']][0]
    if r['b'] == 'motorway': return 'EXP'                      # 运城绕城高速 S5902 (+ its toll ramps): the only closed road
    if r['arch'] == 'EXP': return open_arch(r)
    if r['arch']: return r['arch']
    return {'motorway': 'EXP', 'trunk': 'ART1', 'primary': 'ART1', 'secondary': 'COL1', 'pedestrian': 'PED'}.get(r['b'], 'LOC')
named = collections.defaultdict(list)
for r in roads:
    if r['name'] and r['b'] in ('motorway', 'trunk', 'primary', 'secondary', 'tertiary'): named[r['name']].append(r)
roads_table = []
for nm, rs in named.items():
    L = sum(r['geom'].length for r in rs); top = max(rs, key=lambda r: RANK[r['b']])
    ac = collections.Counter(arch_of(r) for r in rs for _ in range(max(1, int(r['geom'].length // 50))))
    arch = ac.most_common(1)[0][0]; cl = top['b']
    inside = sum(r['geom'].intersection(EXT).length for r in rs)
    if inside < 150: continue
    lanes = collections.Counter(r['lanes'] for r in rs if r['lanes']).most_common(1)
    meds = [r['v']['median'] for r in rs if r.get('v') and r['v'].get('median')]
    dualf = 0.5 if any(r['paired'] for r in rs) else 1.0
    roads_table.append(dict(name=nm, street_km=round(inside * dualf / 1000, 2), arch_src=(ARCH_OVR[nm][1] if nm in ARCH_OVR else OPEN_SRC + (' (OSM 有辅路 → 三/四幅)' if nm in FULU else '') if any(r['arch'] == 'EXP' and r['b'] != 'motorway' for r in rs) else 'streets-arch-1 classify (OSM)'), cls=cl, cjj={'motorway': '快速路/高速', 'trunk': '快速/主干(国道)', 'primary': '主干路', 'secondary': '次干路', 'tertiary': '支路'}[cl],
        arch=arch, arch_mix=dict(ac), xsec=XSEC[arch]['zh'], km=round(inside / 1000, 2), ways=len(rs),
        dual=any(r['paired'] for r in rs), lanes_osm=lanes[0][0] if lanes else None,
        median_m=round(float(np.median(meds)), 1) if meds else None,
        pieces=dict(lamp=KIT['archetypes'].get(arch, {}).get('lamp'), lamp_s=KIT['archetypes'].get(arch, {}).get('lamp_s'),
                    tree=KIT['archetypes'].get(arch, {}).get('tree_species'), tree_s=KIT['archetypes'].get(arch, {}).get('tree_s'),
                    median=XSEC[arch]['median'], side_sep=XSEC[arch]['side_sep'], bike=XSEC[arch]['bike'])))
roads_table.sort(key=lambda r: (-RANK[r['cls']], -r['km']))

# ---- grade separation (build_interchanges.py → /tmp/cmp-src/road_ann.json + interchanges.geojson) ----
ANN = json.load(open('/tmp/cmp-src/road_ann.json')) if os.path.exists('/tmp/cmp-src/road_ann.json') else {}
ICF = json.load(open(os.path.join(HERE, 'interchanges.geojson')))['features'] if os.path.exists(os.path.join(HERE, 'interchanges.geojson')) else []
def _xzpoly(geom):
    from shapely.geometry import shape as _sh
    g = _sh(geom); from shapely.ops import transform as _tf
    return _tf(lambda X_, Y_, Z_=None: xz(X_, Y_), g)
IC_POLY = [(f['properties'], _xzpoly(f['geometry'])) for f in ICF if f['properties']['layer'] == 'ic' and f['properties']['auto'] not in ('channelized',)]
KEEP = [(f['properties']['kind'], _xzpoly(f['geometry'])) for f in ICF if f['properties']['layer'] == 'keepout']
UNDERDECK = unary_union([g for k_, g in KEEP if k_ == 'underdeck']).simplify(1.0) if KEEP else None
APR_LINES = unary_union([g for k_, g in KEEP if k_ == 'approach_wall']).buffer(3, resolution=4) if KEEP else None   # wall stretches (|zrel| ≥ 1.5 m) + 3 m
_mem = collections.defaultdict(list)
for f in ICF:
    q = f['properties']
    if q.get('ic') and q['layer'] in ('deck', 'ramp', 'underpass', 'crossed'): _mem[q['ic']].append((q['layer'], _xzpoly(f['geometry'])))
IC_BAND = {}
for k_, v in _mem.items():
    core = unary_union([g for l_, g in v if l_ != 'crossed'])
    IC_BAND[k_] = unary_union([core] + [g.intersection(core.buffer(250)) for l_, g in v if l_ == 'crossed']).buffer(22, resolution=4).simplify(2.0)
_BK = list(IC_BAND); _BT = STRtree([IC_BAND[k_] for k_ in _BK])
def grade_of(r):
    a = ANN.get(r['id'])
    if not a: return None
    if a['bridge']: return 'BRG' if not r['hw'].endswith('_link') else 'RMP'
    if a['tunnel'] or a['zmin'] < -0.3: return 'UND'
    if r['hw'].endswith('_link') and a.get('ic'): return 'RMP'
    if a['zmax'] > 0.3: return 'APR'
    return None
for r in roads: r['grade'] = grade_of(r); r['ann'] = ANN.get(r['id'])
for rec in roads_table:
    rs = named[rec['name']]
    def _len(r, up):
        a = r['ann']
        if not a: return 0.0
        zp = a['zprof']; L = 0.0
        for (s0, z0), (s1, z1) in zip(zp, zp[1:]):
            if (up and min(z0, z1) >= 0.3) or (not up and max(z0, z1) <= -0.3): L += s1 - s0
        return L
    dual = 0.5 if any(r['paired'] for r in rs) else 1.0
    rec['grade_km'] = {k_: v_ for k_, v_ in dict(deck=round(dual * sum(r['geom'].length for r in rs if r['ann'] and r['ann']['bridge']) / 1000, 2),
                                                 raised=round(dual * sum(_len(r, True) for r in rs) / 1000, 2), cut=round(dual * sum(_len(r, False) for r in rs) / 1000, 2)).items() if v_ > 0}
    rec['ic'] = sorted({r['ann']['ic'] for r in rs if r['ann'] and r['ann'].get('ic')})
    if rec['cls'] == 'trunk': rec['cjj'] = '国道过境段·城市主干（开放）'
for b in blocks:   # ramp / loop island = small block whose outline runs ≥ 70 % along the structure's ways (within 22 m)
    b['ic'] = None
    if b['g'].area < 60000:
        ring = b['g'].exterior
        for k_, band in ((_BK[i], IC_BAND[_BK[i]]) for i in _BT.query(ring)):
            if ring.intersects(band) and ring.intersection(band).length >= 0.7 * ring.length: b['ic'] = k_; break
    b['keep'] = round(b['g'].intersection(UNDERDECK).area / max(1.0, b['g'].area), 3) if UNDERDECK is not None and b['g'].intersects(UNDERDECK) else 0.0   # share under a deck
    b['apr_edge'] = round(b['g'].exterior.intersection(APR_LINES).length) if b['g'].intersects(APR_LINES) else 0 if APR_LINES is not None else 0       # frontage facing a ramp wall / U-trough

# ---- junctions (signals) ----
sig_xz = [xz(*n['c']) for n in EX['nodes'] if n['t'].get('highway') == 'traffic_signals' or n['t'].get('crossing') == 'traffic_signals']
cross_xz = [xz(*n['c']) for n in EX['nodes'] if n['t'].get('highway') == 'crossing' and n['t'].get('crossing') != 'traffic_signals']

# ---- landmarks (project data + OSM named features; x/z local) ----
LM = [
 ('LM01', '运城钟楼', 0.0, 0.0, 'app/public/data/landmarks.json LM01 (豆包 GCJ-02→WGS-84, r13 ±4 m)', 'lm.zhonglou', 'live'),
 ('LM02', '运城鼓楼', 320.01, -67.68, 'landmarks.json LM02', 'lm.gulou', 'live (placeholder dims)'),
]
for key, nm, reg in [('w1327197900', '池神庙', 'SL01'), ('w514262736', '运城博物馆', None), ('w516653665', '万达广场', None),
                     ('n2997721596', '运城站(南同蒲)', None), ('n9513113927', '运城北站(大西高铁)', None), ('w222283805', '运城盐湖国际机场', 'GL07'),
                     ('w255803272', '南风广场', None), ('w376498938', '运城市人民公园', None), ('w295324744', '涑水园', None),
                     ('w648620936', '禹都公园', None), ('w686369535', '体育公园', None), ('w1225765994', '尧梦湖公园', None),
                     ('w376498937', '圣惠公园', None), ('w1576934667', '七彩盐湖景区', 'SL06'), ('w514264538', '运城市中心医院', None),
                     ('w473505926', '运城学院', None), ('w483405820', '中心汽车站', None), ('w449385729', '盐湖区人民医院', None),
                     ('w1427906022', '盐湖园', None), ('w1579156113', '南山新境生态体育公园', None)]:
    v = NM.get(key)
    if v and v['c']:
        x, z = xz(*v['c']); LM.append((key, nm, round(x, 1), round(z, 1), f'OSM {key} (API 0.6, 2026-12-03, centroid)', None, reg or 'not modelled'))
LM += [('SL04', '圆形观景台', 1983.98, 2542.27, 'saltlake/features.json platform.edge (z18 ortho, r≈58 m 【估】)', None, 'live'),
       ('SL05', '彩虹门', 2050.51, 2504.23, 'saltlake/features.json arch (layout-1, ±2 m)', None, 'live'),
       ('SL02', '中禁门+河东池盐博物馆', None, None, 'area-matrix SL02: Esri z18; position in saltlake.js (not re-read this round)', None, 'live')]

# ---- placement rules (one record per piece; numbers from kit.json / CJJ / news, else 【估】) ----
A = KIT['archetypes']
rules = {
 'schema': 'yanhu-plan-rules/0 (draft, city-masterplan)',
 'frame': {'origin_wgs84': [LON0, LAT0], 'axes': 'x east m, z south m, y up', 'mx': MX, 'my': MY, 'geojson_crs': 'WGS-84 lon/lat (RFC 7946); convert with the same MX/MY as pipeline/build_city.py',
           'pins': 'GCJ-02 (Gaode/豆包) and BD-09 (Baidu) pins must go through gcj2wgs / bd2wgs (build_plan.py) before they enter plan.geojson; every feature keeps src_crs'},
 'precedence': ['landmark (hand-built, never overridden)', 'hand world rect (north / saltlake strip: their own data until each is migrated)', 'area override (P1… diff fields)', 'block land use', 'zone default', 'road archetype default'],
 'zones': {
  'OLD': {'zh': '老城/传统商业街', 'setback_m': [0, 3], 'align': 'street', 'storey_m': [3.0, 3.9], 'floors': [2, 6], 'ground': ['paving_granite', 'paving_grey'], 'frontage': ['bm.shop_bay', 'bm.bay_low_brick', 'bm.clutter', 'bm.burglar_bar', 'bm.ac_unit'], 'edge': None, 'tree': 've.guohuai', 'est': True},
  'COM': {'zh': '商业/商务', 'setback_m': [5, 10], 'align': 'street', 'storey_m': [3.9, 4.5], 'floors': [3, 30], 'ground': ['paving_grey', 'asphalt_parking'], 'frontage': ['bm.shop_bay', 'bm.bay_slab', 'bm.clutter'], 'edge': None, 'tree': 've.guohuai', 'control_example': '红旗街周边老城片区 A-07-34-1 商业: 容积率 ≤5.5, 密度 ≤68 %, 绿地率 ≥10 %, 限高 50 m (运政函〔2026〕6号)', 'est': True},
  'RES': {'zh': '住宅小区', 'setback_m': [5, 10], 'align': 'block_axis', 'storey_m': [2.8, 3.0], 'floors': [6, 33], 'ground': ['paving_grey', 'res_green_treeclump', 'inner_road'], 'frontage': ['bm.bay_slab', 'bm.bay_balcony', 'bm.bay_tile_white', 'bm.floor_band', 'bm.ac_unit'], 'edge': 'fu.fence_xiaoqu', 'tree': 've.guohuai', 'control_example': 'A-07-34-2 城镇住宅: 容积率 ≤2.9, 密度 ≤30 %, 绿地率 ≥30 %, 限高 80 m (运政函〔2026〕6号)', 'est': True},
  'VIL': {'zh': '城中村/村庄', 'setback_m': [0, 2], 'align': 'cell_axis', 'storey_m': [3.0, 3.3], 'floors': [1, 4], 'ground': ['concrete_lane', 'courtyard'], 'frontage': ['bm.bay_low_brick', 'bm.roof_kit', 'bm.burglar_bar'], 'edge': None, 'tree': 've.fatong', 'est': True},
  'IND': {'zh': '工业/仓储', 'setback_m': [10, 20], 'align': 'street', 'storey_m': [6, 12], 'floors': [1, 4], 'ground': ['concrete_yard'], 'frontage': ['city class 8', 'steel_roof', 'sawtooth'], 'edge': 'fu.fence_xiaoqu', 'tree': 've.baila', 'est': True},
  'CIV': {'zh': '学校/医院/机关', 'setback_m': [10, 20], 'align': 'street', 'storey_m': [3.6, 4.2], 'floors': [2, 12], 'ground': ['paving_grey', 'track_red', 'pitch_green'], 'frontage': ['city class 9/10/12'], 'edge': 'fu.fence_xiaoqu', 'tree': 've.guohuai', 'est': True},
  'PARK': {'zh': '公园/广场绿地', 'ground': ['ve.turf', 'paving_granite', 'tree_clump'], 'lamp': 'fu.lamp_garden', 'est': True},
  'GRN': {'zh': '防护绿地/林地', 'ground': ['tree_clump', 'grass'], 'est': True},
  'FARM': {'zh': '农田条田', 'ground': ['crop_strip'], 'strip_w_m': [20, 60], 'strip_l_m': [150, 250], 'strip_src': 'Esri z17 reading (city-ground-research ref ④); CS1 farm pieces 32×64 / 64×128 m', 'est': True},
  'SALT': {'zh': '盐湖/盐池', 'ground': ['env.brine', 'env.saltflat'], 'note': 'hand-built strip (saltlake.js) wins', 'est': False},
  'WATER': {'zh': '水面', 'ground': ['water'], 'est': False},
  'AIR': {'zh': '机场', 'ground': ['concrete', 'asphalt'], 'note': 'district.js airport ways', 'est': False},
  'TRN': {'zh': '铁路用地', 'ground': ['ballast'], 'est': False},
  'RDR': {'zh': '道路用地(中央带/绿化带/匝道岛)', 'ground': ['xs.median_green', 've.turf', 've.hedge'], 'note': 'not a block; filled by the road cross-section', 'est': False},
  'OPEN': {'zh': '空地/待建', 'ground': ['bare_soil', 'weeds'], 'est': True}},
 'roads': {k: dict(XSEC[k], lamp=A.get(k, {}).get('lamp'), lamp_center=A.get(k, {}).get('lamp_center'), lamp_h=A.get(k, {}).get('lamp_h'),
                   lamp_layout=A.get(k, {}).get('lamp_layout'), lamp_s=A.get(k, {}).get('lamp_s'), tree_s=A.get(k, {}).get('tree_s'),
                   tree_off=A.get(k, {}).get('tree_off'), trees=A.get(k, {}).get('trees'), furniture=A.get(k, {}).get('furniture'))
           for k in XSEC},
 'roads_grade': XSEC_G,
 'grade_rules': {'clearance_m': {'road': 4.5, 'rail': 6.6, 'ped': 2.5, 'water': 1.0}, 'deck_depth_m': {'road': 1.6, 'rail': 1.8, 'foot': 1.0}, 'max_grade': {'arterial': 0.04, 'ramp': 0.05, 'minor': 0.06, 'rail': 0.012, 'hsr': 0.02}, 'abutment_floor_m': 3.0,
                 'src': 'CJJ 37-2012 净空 4.5 m / 纵坡 60 km/h ≤5 %、CJJ 69 天桥、铁路建筑限界 6.55 m: values from memory, not re-read this round → all 【估】; solver = build_interchanges.py',
                 'blocks': 'a block whose representative point lies in an ic hull is ramp / loop island → RDR-ic (no buildings, ground = xs.median_green / slope turf); keepout underdeck = 桥下空间 (paving / parking / green, piers only); keepout approach_wall = solid (no block fill, no props)'},
 'props': [
  {'id': 'fu.lamp_cobra / fu.lamp_double / fu.lamp_lantern / fu.lamp_garden', 'where': 'by road archetype (roads[*].lamp, lamp_layout)', 'spacing_m': 'roads[*].lamp_s = round(0.85·3·H) (CJJ 45 S≤3H, kit.json placement)', 'side': 'kerb line +0.5 m behind (kit lamp_setback); 中心对称 on medians ≥2 m', 'phase': 'start at end_clear 15 m from junction', 'exclude': ['crossing ±3 m', 'bus stop footprint', 'driveway'], 'override': 'causeway 盐湖大道 uses causeway.json lamps (323 宫灯, gov notice)'},
  {'id': 've.guohuai / ve.baila / ve.nvzhen_tree / ve.fatong', 'where': 'walk tree pits (xs.tree_pit) on ART/COL/LOC; medians ≥2.5 m; side_sep ≥1.5 m', 'spacing_m': 6, 'spacing_src': 'CJJ 75 ≥4 m, practice 6–8 m (kit tree_s)', 'side': 'trunk 0.75–1.0 m from kerb (CJJ 75 §4.2)', 'phase': 'half a tree spacing off lamps, none within 2 m of a lamp (CJJ 45 §5.2.13)', 'exclude': ['sight triangle 20 m before junction 【估】', 'bus stop', 'crossing ±2 m'], 'species_by_zone': {'OLD': 've.guohuai', 'RES': 've.guohuai', 'IND': 've.baila', 'VIL': 've.fatong'}},
  {'id': 've.hedge', 'where': 'xs.median_green / xs.side_sep / RES fence base', 'spacing_m': 'continuous', 'note': '红叶石楠/金森女贞 (城管局 2024-10, registry)'},
  {'id': 'fu.bus_stop (gap)', 'where': 'ART4/ART2/ART1/COL2 (kit archetype furniture)', 'spacing_m': [400, 600], 'spacing_src': '【估】 (CJJ/T 15 / GB 50220 500 m 服务半径 not re-read this round)', 'side': 'far side of signalised junction, 30–50 m past stop line 【估】, walk ≥3 m else totem only', 'evidence_first': 'OSM 2 nodes + photo/pano stops (gap-bus-stop) then rule', 'exclude': ['crossing', 'driveway', 'shop entrance'], 'blocks': ['lamp', 'tree', 'parking', 'rail (door gaps)']},
  {'id': 'fu.bin (gap)', 'where': 'all walks except EXP', 'spacing_m': {'COM/OLD/PED': 25, 'ART/COL': 50, 'LOC/RES': 80}, 'spacing_src': '【估】 (city 环卫 standards not read)', 'side': 'furniture zone, next to lamp/tree pit, never in tactile path', 'plus': 'one at each bus stop and each crossing corner'},
  {'id': 'fu.signal_cantilever / fu.signal_ped (gap)', 'where': 'every OSM traffic_signals node (145 in bbox) on ART/COL', 'placement': 'one cantilever per approach on the far-right corner, arm over the lanes; ped heads both ends of each crossing', 'src': 'OSM highway/crossing=traffic_signals'},
  {'id': 'fu.sign_gantry (gap) / fu.sign_F', 'where': 'EXP and ART4 approaches', 'spacing_m': 'gantry 150–300 m before major junction / interchange 【估】; sign_F 50–100 m before junction on ART/COL', 'src': 'GB 5768.2 not read this round → 【估】'},
  {'id': 'fu.bollard', 'where': 'crossing kerb ramps, forecourt (xs.forecourt) edges in OLD/COM, plaza entries', 'spacing_m': 1.5, 'spacing_src': '【估】 (河东街 阻车桩 news 2021-12-23)'},
  {'id': 'fu.rail_ped', 'where': 'junction corners on ART/COL (24 m each way 【估】 kit PROPS), side_sep rail variant (圣惠路/河东街 机非隔离栏 2023)', 'spacing_m': 'continuous panels 2.0 m', 'gaps': 'crossings, bus stop doors'},
  {'id': 'fu.rail_median', 'where': 'ART1 single carriageway only where a photo shows it (解放路 /04)', 'spacing_m': 'continuous', 'gaps': 'break 5–8 m before crosswalk (河东街×禹西路 news)'},
  {'id': 'fu.wbeam', 'where': 'EXP shoulders, SLE causeway edges, bridge approaches', 'spacing_m': 'posts 4.0 (registry)'},
  {'id': 'fu.fence_xiaoqu', 'where': 'RES/CIV/IND block outline facing streets (offset band 0.6 m inside red line)', 'spacing_m': 'bay 3.0 (registry)', 'gaps': 'gate every compound entrance (unknown → one per side ≥120 m 【估】)'},
  {'id': 'fu.manhole', 'where': 'carriageway, lane centre', 'spacing_m': [30, 50], 'spacing_src': '【估】'},
  {'id': 'fu.planter', 'where': 'OLD/PED walks ≥5 m', 'spacing_m': 15, 'spacing_src': '【估】'},
  {'id': 'fu.bridge_barrier (gap)', 'where': 'both deck edges of BRG / RMP, APR where zrel > 1.5 m, medians of BRG', 'spacing_m': 'continuous (precast 2.0 m segments)', 'src': '柳河东路 防撞护栏 (ycwenming 2022-05-30)'},
  {'id': 'fu.pier (gap) / fu.abutment (gap)', 'where': 'interchanges.geojson layer=pier / abutment (equal spacing 30 m road, 32 m rail, never within 6 m of a way below)', 'spacing_m': 30, 'src': 'OSM2World BridgeModule (50 m default, avoid objects below); 柳河东路 550 m / 17 跨'},
  {'id': 'xs.deck_edge (gap) / xs.deck_soffit (gap)', 'where': 'BRG / RMP outline (edge beam + cornice), underside', 'spacing_m': 'continuous'},
  {'id': 'xs.retaining_wall (gap) / xs.u_trough (gap)', 'where': 'APR (zrel > 0) both sides; UND (zrel < 0) both sides', 'spacing_m': 'continuous, height = |zrel| + 1.1 coping'},
  {'id': 'fu.antithrow_net (gap)', 'where': 'BRG spans over railways and over roads in IC04 / IC07 / IC08 / IC11', 'spacing_m': 'continuous', 'src': '柳河东路 防抛网 (2022-05-30)'},
  {'id': 'fu.sound_wall (gap)', 'where': 'BRG / APR within 30 m of a RES block 【估】 (no local evidence read)', 'spacing_m': 'continuous'},
  {'id': 'fu.footbridge (gap)', 'where': 'interchanges FB1–FB3 (OSM) + 6 named 天桥 without OSM position', 'spacing_m': 'n/a', 'src': '运城市政府 2022-05-16 18 座桥梁命名'}],
 'exclusion': {'end_clear_m': 15, 'crossing_clear_m': 3, 'driveway_clear_m': 2, 'deck': 'no trees / bins / bus stops / bollards on BRG, RMP, UND; bus stops ≥ 50 m from any APR / UND end 【估】', 'underdeck': 'interchanges keepout underdeck: no buildings, only piers + parking / paving / green', 'note': 'UE City Sample entrance volumes / Insomniac parking volumes: every placed prop reserves a footprint that later props test against'},
 'registry_status': {k: REGS.get(k) for k in ['fu.lamp_cobra', 'fu.lamp_double', 'fu.lamp_lantern', 'fu.lamp_garden', 'fu.bus_stop', 'fu.bin', 'fu.signal_cantilever', 'fu.signal_ped', 'fu.sign_gantry', 'fu.sign_F', 'fu.sign_post', 'fu.bollard', 'fu.rail_ped', 'fu.rail_median', 'fu.wbeam', 'fu.fence_xiaoqu', 'fu.manhole', 'fu.planter', 've.guohuai', 've.baila', 've.nvzhen_tree', 've.fatong', 've.hedge', 'xs.median_green', 'xs.side_sep', 'xs.bike', 'xs.paving_ped', 'xs.tree_pit', 'fu.bridge_barrier', 'fu.pier', 'fu.abutment', 'xs.deck_edge', 'xs.deck_soffit', 'xs.retaining_wall', 'xs.u_trough', 'fu.antithrow_net', 'fu.sound_wall', 'fu.footbridge', 'fu.lamp_wall']},
}

# ---- build areas (where the zone/road/ground work is switched on, one at a time) ----
AREAS = [('P1', '西缝·红旗西街–圣惠南路–盐湖北岸', P1, 'active (city-zone-1, ?zone=1)'),
         ('N0', '北区手工世界（钟楼 2 km² 底座 + streetk）', NORTH, 'hand-built: roads.json + streets.js + ground.jpg; migrate last'),
         ('L0', '盐湖手工带', LAKESTRIP, 'hand-built: saltlake.js; never regenerated'),
         ('P2', '西缝北段（圣惠南路–河东西街）', box(-2000, -1000, -820, 0), 'planned 【估】 (city-zone-1 PLAN §8)'),
         ('P3', '东缝（学苑路/槐东路）', box(2462, -1300, 3800, 200), 'planned 【估】 (PLAN §8)'),
         ('P4', '北区以北老城外环', box(-820, -3300, 2462, -2298), 'planned 【估】 (PLAN §8)'),
         ('P5', '东城（万达/博物馆/禹都公园/八一水库）', box(2462, -4500, 6000, -1300), 'planned 【估】'),
         ('P6', '中北城（学苑北/人民北/中银北/涑水）', box(-2500, -7000, 2462, -3300), 'planned 【估】'),
         ('P7', '空港·经开区（机场大道/康杰北路）', box(1500, -12300, 8844, -7000), 'planned 【估】'),
         ('P8', '西北（运城北站/解放北路/复旦大街）', box(-6108, -12300, -2500, -3000), 'planned 【估】')]

# ---- write plan.geojson ----
def gj(g):
    def tr(coords): return [ll(x, z) for x, z in coords]
    if isinstance(g, Polygon): return {'type': 'Polygon', 'coordinates': [tr(g.exterior.coords)] + [tr(i.coords) for i in g.interiors]}
    if isinstance(g, MultiPolygon): return {'type': 'MultiPolygon', 'coordinates': [[tr(p.exterior.coords)] + [tr(i.coords) for i in p.interiors] for p in g.geoms]}
    if isinstance(g, LineString): return {'type': 'LineString', 'coordinates': tr(g.coords)}
    if isinstance(g, Point): return {'type': 'Point', 'coordinates': ll(g.x, g.y)}
    raise ValueError(type(g))
F = []
F.append({'type': 'Feature', 'properties': {'layer': 'extent', 'id': 'EXT', 'src': 'city-src-v2 README extent'}, 'geometry': gj(EXT)})
for aid, nm, g, st in AREAS: F.append({'type': 'Feature', 'properties': {'layer': 'area', 'id': aid, 'name': nm, 'status': st}, 'geometry': gj(g)})
for i, z in enumerate(zones):
    F.append({'type': 'Feature', 'properties': {'layer': 'zone', 'id': f'Z{i:04d}', 'lu': z['lu'], 'area_m2': round(z['g'].area), 'est': rules['zones'][z['lu']]['est']}, 'geometry': gj(z['g'].simplify(2.0))})
for b in blocks:
    F.append({'type': 'Feature', 'properties': {'layer': 'block', 'id': f'B{b["k"]:05d}', 'lu': b['lu'], 'why': b['why'], 'est': b['est'], 'area_m2': round(b['g'].area), **{k: b['ev'][k] for k in ('n', 'cov', 'h50', 'd0')}, **({'ic': b['ic']} if b['ic'] else {}), **({'underdeck': b['keep']} if b['keep'] > 0.01 else {}), **({'apr_edge_m': b['apr_edge']} if b['apr_edge'] > 20 else {})}, 'geometry': gj(b['g'].simplify(1.0))})
for f in ICF:
    if f['properties']['layer'] == 'ic' and f['properties']['auto'] != 'channelized':
        q = f['properties']; F.append({'type': 'Feature', 'properties': {'layer': 'ic', 'id': q['id'], 'name': q['name'], 'type': q['type'], 'levels': q['levels'], 'zmax': q['zrel_max_m'], 'zmin': q['zrel_min_m'], 'est': q['est'], 'detail': 'interchanges.geojson'}, 'geometry': f['geometry']})
for cat, gs in LU.items():   # OSM parcels (sub-block truth where tagged: parks, schools, compounds, factories)
    for i, g in enumerate(gs):
        if g.area < 1500 or not EXT.intersects(g): continue
        F.append({'type': 'Feature', 'properties': {'layer': 'parcel', 'id': f'{cat}{i:03d}', 'lu': {'GRNF': 'GRN'}.get(cat, cat), 'area_m2': round(g.area), 'src': 'OSM landuse/leisure/amenity polygon (ODbL)'}, 'geometry': gj(g.intersection(EXT).simplify(1.0))})
for r in roads:
    if r['b'] in ('service',): continue
    pr = {'layer': 'road', 'id': r['id'], 'name': r['name'], 'hw': r['hw'], 'arch': arch_of(r), 'oneway': r['oneway'], 'pair': r['paired'], 'lanes': r['lanes'], 'src': 'OSM ODbL 2026-12-03; arch = streets-arch-1 classify'}
    if r['ann']:
        a = r['ann']; pr.update(osm_layer=a['layer'], grade=r['grade'], zprof=a['zprof'], zmax=a['zmax'], zmin=a['zmin'], ic=a.get('ic'))
    F.append({'type': 'Feature', 'properties': pr, 'geometry': gj(r['geom'])})
for x, z in sig_xz: F.append({'type': 'Feature', 'properties': {'layer': 'node', 'kind': 'signal', 'src': 'OSM'}, 'geometry': gj(Point(x, z))})
for lm in LM:
    if lm[2] is None: continue
    F.append({'type': 'Feature', 'properties': {'layer': 'landmark', 'id': lm[0], 'name': lm[1], 'src': lm[4], 'status': lm[6]}, 'geometry': gj(Point(lm[2], lm[3]))})
plan = {'type': 'FeatureCollection', 'name': 'yanhu-plan', 'schema': 'yanhu-plan/0 (draft)', 'frame': rules['frame'], 'features': F}
json.dump(plan, open(os.path.join(HERE, 'plan.geojson'), 'w'), ensure_ascii=False, separators=(',', ':'))
json.dump(rules, open(os.path.join(HERE, 'rules.json'), 'w'), ensure_ascii=False, indent=1)
json.dump(roads_table, open(os.path.join(HERE, 'roads_table.json'), 'w'), ensure_ascii=False, indent=1)

# ---- stats ----
lu_n = collections.Counter(b['lu'] for b in blocks); lu_a = collections.Counter()
for b in blocks: lu_a[b['lu']] += b['g'].area
zn = collections.Counter(z['lu'] for z in zones)
cls_n = collections.Counter(r['cls'] for r in roads_table)
urban = [b for b in blocks if b['g'].area <= 600000 and b['lu'] not in ('FARM', 'WATER', 'SALT', 'GRN', 'OPEN', 'RDR')]
stats = {'extent_km': [round((x1 - x0) / 1000, 2), round((z1 - z0) / 1000, 2)], 'extent_xz': [round(x0), round(z0), round(x1), round(z1)],
         'faces': len(blocks), 'urban_blocks': len(urban), 'blocks_by_lu': dict(lu_n), 'km2_by_lu': {k: round(v / 1e6, 2) for k, v in lu_a.items()},
         'zones_by_lu': dict(zn), 'zones_total': len(zones), 'named_roads': len(roads_table), 'named_roads_by_cls': dict(cls_n),
         'named_roads_by_arch': dict(collections.Counter(r['arch'] for r in roads_table)), 'road_ways': len([r for r in roads if r['b'] != 'service']),
         'signals': len(sig_xz), 'crossings': len(cross_xz), 'landmarks': len([l for l in LM if l[2] is not None]),
         'est_blocks_pct': round(100 * sum(1 for b in blocks if b['est']) / len(blocks), 1),
         'blocks_in_P1': sum(1 for b in blocks if P1.contains(b['g'].representative_point())),
         'blocks_in_north': sum(1 for b in blocks if NORTH.contains(b['g'].representative_point())),
         'by_area': {aid: dict(collections.Counter(b['lu'] for b in blocks if g.contains(b['g'].representative_point()))) for aid, nm, g, st in AREAS},
         'roads_by_grade': dict(collections.Counter(r['grade'] for r in roads if r['grade'] and r['b'] != 'service')), 'blocks_in_ic': dict(collections.Counter(b['lu'] for b in blocks if b['ic'])), 'blocks_underdeck_gt30pct': sum(1 for b in blocks if b['keep'] > 0.3), 'blocks_facing_approach_wall': sum(1 for b in blocks if b['apr_edge'] > 20),
         'plan_bytes': os.path.getsize(os.path.join(HERE, 'plan.geojson'))}
json.dump(stats, open(os.path.join(HERE, 'stats.json'), 'w'), ensure_ascii=False, indent=1)
print(json.dumps(stats, ensure_ascii=False, indent=1))
# for the map
import pickle
pickle.dump(dict(parcels=[(c, g) for c, gs in LU.items() if c in ('PARK', 'CIV') for g in gs if g.area > 1500], blocks=[(b['lu'], b['g']) for b in blocks], roads=[(r['b'], arch_of(r), r['name'], r['geom']) for r in roads], rails=rails,
                 sig=sig_xz, lm=LM, areas=AREAS, ext=(x0, z0, x1, z1), north=NORTH, lake=LAKESTRIP), open('/tmp/cmp-src/plan.pkl', 'wb'))
