"""Street archetypes (streets-arch-1 prototype, research in work/streets-arch-1/RESEARCH.md).

Replaces per-street hand values (gen_block.SIDEWALK, roads.json class widths, streetkit spacing constants) with a small set of
STREET ARCHETYPES = 断面形式 (单/两/三/四幅, CJJ 37-2012 §5.2) × 道路等级 (快速/主干/次干/支路, CJJ 37 §3.1), mapped from OSM tags
(China tagging guide: trunk≈快速/控制出入主干, primary=主干路, secondary=次干路, tertiary=支路; dual carriageway = two oneway ways).
Each archetype carries parameter RANGES + a default taken from the Chinese codes (sources per line); a street = archetype + diff,
where the diff holds only evidence-backed deviations (OSM lanes/width/sidewalk, measured pair spacing, measured frontage gap).

Inputs (all optional except the ways):
  ways   [{id, t: OSM tags, p: [[x, z], ...] world metres (钟楼 origin, x east, z south)}]
  polys  building footprints (buildings.json 'b' p lists) for the frontage-gap (红线 proxy) measurement
Outputs:
  classify_all(ways, polys) -> {id: {arch, section, grade, ev}}
  params(arch, ev)          -> dict: defaults ⊕ diff, every value tagged with its source ('code' / 'osm' / 'measured' / '估')
  block(...)                -> the F1.json schema gen_block.py consumes (block, name, osm_names, centre_wgs84, note, centreline, ids)
                               plus 'arch' (archetype, params, xsec, kit fields per way) — new keys, gen_block ignores them.
Pure Python, no deps. `python3 tools/streets/archetypes.py F1 红旗西街 红旗东街` writes nothing; prints the block JSON summary.
"""
import json, math, os, sys

ROOT = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..'))
DATA = os.path.join(ROOT, 'app', 'public', 'data')
O_LON, O_LAT, R_E = 110.99099, 35.01529, 6378137.0

def ll2xz(lon, lat): return ((lon - O_LON) * math.pi / 180 * R_E * math.cos(math.radians(O_LAT)), -(lat - O_LAT) * math.pi / 180 * R_E)
def xz2ll(x, z): return (O_LON + x / (math.pi / 180 * R_E * math.cos(math.radians(O_LAT))), O_LAT - z / (math.pi / 180 * R_E))

# ---------------------------------------------------------------------------------------------------------------------------
# Archetype table. Ranges [min, max] and default d; sources: C37 = CJJ 37-2012(2016) (§/表), C193 = CJJ 193-2012, C45 = CJJ 45-2015,
# C75 = CJJ 75-97 (superseded by CJJ/T 75-2023, values unchanged where checked), G3 = GB 5768.3-2009. 【估】 = our estimate.
# lane_w: C37 表5.3.2 (≤60 km/h 3.50, >60 3.75). walk: C37 表5.3.4 (3.0 一般 / 2.0 最小; 商业 5.0/4.0). median: C37 表5.3.5
# (中间带 ≥60: 2.5, <60: 2.0; 分隔带 ≥1.5). side_sep (两侧带) same table. bike: C193 §5.3.2-4 (沿路单向 ≥2.5).
# tree: C75 §4.2.2 株距 ≥4 m (practice 6–8, 南京导则), trunk ≥0.75 m from kerb. lamp: C45 表5.1.3 截光型 S ≤ 3H.
# dash: G3 §4.3.3 同向分界 <60 km/h 2 m/4 m, ≥60 6 m/9 m; centre G3 §4.2.3 4 m/6 m yellow. kerb: C193 §5.5.2 (路侧 0.10–0.15, 分隔带 0.15–0.20).
# redline: C37 §5.2 条文说明 (三幅 ≥40 m, 主辅分行 ≥50 m) + 【估】 for the rest.
ARCH = {
  'EXP':  dict(name='快速路·两幅/四幅', grade='快速路', section='两幅', speed=[60, 80, 80],
               lanes_dir=[2, 3, 3], lane_w=[3.5, 3.75, 3.75], median=[2.5, 4.0, 3.0], side_sep=[0, 2.5, 0], bike=[0, 3.5, 0],
               walk=[0, 3.0, 0], redline=[40, 80, 50], tree=[0, 8, 0], tree_off=[0.75, 1.0, 1.0], lamp='中心对称', lamp_h=[12, 15, 12],
               dash='6/9', centre='中央分隔带+护栏', kerb=[0.15, 0.2, 0.18]),
  'ART4': dict(name='主干路(及宽次干路)·三幅/四幅 主辅/机非分行', grade='主干路', section='四幅', speed=[50, 60, 60],
               lanes_dir=[2, 3, 3], lane_w=[3.5, 3.5, 3.5], median=[2.0, 6.0, 3.0], side_sep=[2.0, 4.0, 2.5], bike=[2.5, 4.5, 3.5],
               walk=[3.0, 5.0, 4.0], redline=[40, 60, 50], tree=[4, 8, 6], tree_off=[0.75, 1.2, 1.0], lamp='双侧对称+中心', lamp_h=[10, 12, 12],
               dash='2/4', centre='中央分隔带', kerb=[0.10, 0.20, 0.15]),
  'ART2': dict(name='主干路·两幅', grade='主干路', section='两幅', speed=[40, 60, 50],
               lanes_dir=[2, 3, 3], lane_w=[3.5, 3.5, 3.5], median=[2.0, 5.0, 2.5], side_sep=[0, 0, 0], bike=[0, 2.5, 0],
               walk=[3.0, 5.0, 4.0], redline=[30, 50, 40], tree=[4, 8, 6], tree_off=[0.75, 1.2, 1.0], lamp='中心对称', lamp_h=[10, 12, 12],
               dash='2/4', centre='中央分隔带', kerb=[0.10, 0.20, 0.15]),
  'ART1': dict(name='主干路·单幅', grade='主干路', section='单幅', speed=[40, 60, 50],
               lanes_dir=[2, 3, 2], lane_w=[3.5, 3.5, 3.5], median=[0, 0.3, 0.3], side_sep=[0, 0, 0], bike=[0, 2.5, 0],
               walk=[3.0, 5.0, 4.0], redline=[25, 40, 32], tree=[4, 8, 6], tree_off=[0.75, 1.2, 1.0], lamp='双侧对称', lamp_h=[10, 12, 10],
               dash='2/4', centre='双黄实线', kerb=[0.10, 0.15, 0.15]),
  'COL2': dict(name='次干路·两幅', grade='次干路', section='两幅', speed=[30, 50, 40],
               lanes_dir=[2, 3, 2], lane_w=[3.25, 3.5, 3.5], median=[2.0, 4.0, 2.0], side_sep=[0, 0, 0], bike=[0, 2.5, 0],
               walk=[3.0, 5.0, 3.5], redline=[25, 40, 30], tree=[4, 8, 6], tree_off=[0.75, 1.2, 1.0], lamp='中心对称', lamp_h=[10, 12, 10],
               dash='2/4', centre='中央分隔带', kerb=[0.10, 0.20, 0.15]),
  'COL1': dict(name='次干路·单幅', grade='次干路', section='单幅', speed=[30, 50, 40],
               lanes_dir=[1, 2, 2], lane_w=[3.25, 3.5, 3.5], median=[0, 0.3, 0.3], side_sep=[0, 0, 0], bike=[0, 2.5, 0],
               walk=[2.0, 5.0, 3.0], redline=[16, 30, 24], tree=[4, 8, 6], tree_off=[0.75, 1.2, 1.0], lamp='双侧交错', lamp_h=[8, 10, 10],
               dash='2/4', centre='双黄实线/黄虚4-6', kerb=[0.10, 0.15, 0.15]),
  'LOC':  dict(name='支路/街坊路·单幅', grade='支路', section='单幅', speed=[20, 40, 30],
               lanes_dir=[1, 1, 1], lane_w=[3.0, 3.5, 3.25], median=[0, 0.15, 0.15], side_sep=[0, 0, 0], bike=[0, 0, 0],
               walk=[0, 3.0, 2.0], redline=[9, 20, 14], tree=[4, 8, 6], tree_off=[0.75, 1.0, 0.75], lamp='单侧', lamp_h=[6, 8, 8],
               dash='—', centre='黄虚4-6/无', kerb=[0.10, 0.15, 0.12]),
  'PED':  dict(name='步行街/古街', grade='步行', section='步行', speed=[0, 0, 0],
               lanes_dir=[0, 0, 0], lane_w=[0, 0, 0], median=[0, 0, 0], side_sep=[0, 0, 0], bike=[0, 0, 0],
               walk=[6, 15, 10], redline=[6, 20, 12], tree=[0, 10, 8], tree_off=[1.0, 2.0, 1.5], lamp='单侧/双侧装饰', lamp_h=[4, 6, 5],
               dash='—', centre='—', kerb=[0, 0, 0]),
}
# streetkit props not in the codes, kept as archetype-level 【估】 (were hard-coded in streetkit.js): guardrail runs / 石墩 / 盲道.
PROPS = dict(guardrail_run=24, guardrail_every=60, tact3_every=80, tact_strip=0.6, fc_max=12.0)

GRADE = {'motorway': 'EXP', 'motorway_link': 'EXP', 'trunk': 'ART', 'trunk_link': 'ART', 'primary': 'ART', 'primary_link': 'ART',
         'secondary': 'COL', 'secondary_link': 'COL', 'tertiary': 'LOC', 'tertiary_link': 'LOC', 'unclassified': 'LOC',
         'residential': 'LOC', 'living_street': 'LOC', 'service': 'LOC', 'pedestrian': 'PED', 'gujie': 'PED'}
SEARCH = {'EXP': 40, 'ART': 30, 'COL': 25, 'LOC': 20, 'PED': 5}   # Blosm way_cluster_params.searchDist (m), by our grade group

# ---------------------------------------------------------------------------------------------------------------------------
def _len(p): return sum(math.hypot(p[i + 1][0] - p[i][0], p[i + 1][1] - p[i][1]) for i in range(len(p) - 1))
def _res(p, step):
    out = [list(p[0])]
    for i in range(1, len(p)):
        (ax, az), (bx, bz) = p[i - 1], p[i]; L = math.hypot(bx - ax, bz - az); n = max(1, math.ceil(L / step))
        for k in range(1, n + 1): out.append([ax + (bx - ax) * k / n, az + (bz - az) * k / n])
    return out
def _proj(x, z, p):
    best = (1e9, 0.0, 0.0, 0.0, 0.0)
    for i in range(len(p) - 1):
        (ax, az), (bx, bz) = p[i], p[i + 1]; dx, dz = bx - ax, bz - az; L2 = dx * dx + dz * dz or 1
        t = max(0.0, min(1.0, ((x - ax) * dx + (z - az) * dz) / L2)); px, pz = ax + dx * t, az + dz * t; d = math.hypot(px - x, pz - z)
        if d < best[0]: L = math.sqrt(L2); best = (d, px, pz, dx / L, dz / L)
    return best

def grade_of(t):
    if t.get('name') == '盬街': return 'PED'
    return GRADE.get(t.get('highway'))

def pairs(ways):
    """dual carriageways: OSM dual_carriageway=yes, or two oneway ways of the same name running opposite and parallel
    (Blosm Bundle criterion, adapted: ≥60 % of 20 m samples within SEARCH[grade] and |direction cos| > 0.8, opposite sense)."""
    by = {}
    for w in ways:
        t = w['t']; g = grade_of(t)
        if g and t.get('name') and t.get('oneway') in ('yes', '-1', True): by.setdefault(t['name'], []).append(w)
    out = {}
    for name, L in by.items():
        for a in L:
            g = grade_of(a['t']); sd = SEARCH.get(g, 20); best = None
            for b in L:
                if b is a: continue
                pts = _res(b['p'], 20); hit = 0; opp = 0
                for x, z in pts:
                    d, px, pz, tx, tz = _proj(x, z, a['p'])
                    if d < sd: hit += 1
                if hit < 0.6 * len(pts): continue
                # direction: compare overall vectors
                va = (a['p'][-1][0] - a['p'][0][0], a['p'][-1][1] - a['p'][0][1]); vb = (b['p'][-1][0] - b['p'][0][0], b['p'][-1][1] - b['p'][0][1])
                c = (va[0] * vb[0] + va[1] * vb[1]) / ((math.hypot(*va) * math.hypot(*vb)) or 1)
                if c > -0.8: continue   # same sense → not the other carriageway (consecutive pieces of one carriageway)
                if best is None or hit > best[0]: best = (hit, b['id'])
            if best: out[a['id']] = best[1]
    for a, b in list(out.items()):   # symmetric (a short piece can cover its partner but not the other way round)
        if b and b not in out: out[b] = a
    for w in ways:
        if w['t'].get('dual_carriageway') == 'yes': out.setdefault(w['id'], None)
    return out

def side_roads(ways, pr):
    """三/四幅 evidence (主辅分行): a way named '<name>辅路' parallel within 45 m of a way of <name> (C37 §5.2 条文说明).
    Returns {main way id: side way id, side way id: main way id}."""
    base = {}
    for w in ways:
        n = w['t'].get('name', '')
        if n.endswith('辅路'): base.setdefault(n[:-2], []).append(w)
    out = {}
    for w in ways:
        n = w['t'].get('name'); 
        if not n or n not in base: continue
        for s in base[n]:
            pts = _res(s['p'], 20)
            if sum(_proj(x, z, w['p'])[0] < 45 for x, z in pts) >= 0.5 * len(pts): out[w['id']] = s['id']; out.setdefault(s['id'], w['id']); break
    return out

class Grid:
    def __init__(self, polys, cell=25.0):
        self.c = cell; self.g = {}; self.P = polys
        for i, p in enumerate(polys):
            xs = [q[0] for q in p]; zs = [q[1] for q in p]
            for gx in range(int(math.floor(min(xs) / cell)), int(math.floor(max(xs) / cell)) + 1):
                for gz in range(int(math.floor(min(zs) / cell)), int(math.floor(max(zs) / cell)) + 1): self.g.setdefault((gx, gz), []).append(i)
    def ray(self, x, z, dx, dz, maxd):
        seen = set(); best = None; s = 0.0
        while s <= maxd + self.c:
            key = (int(math.floor((x + dx * s) / self.c)), int(math.floor((z + dz * s) / self.c)))
            for i in self.g.get(key, ()):
                if i in seen: continue
                seen.add(i); p = self.P[i]; n = len(p)
                for k in range(n):
                    (ax, az), (bx, bz) = p[k], p[(k + 1) % n]; ex, ez = bx - ax, bz - az; den = dx * ez - dz * ex
                    if abs(den) < 1e-9: continue
                    t = ((ax - x) * ez - (az - z) * ex) / den; u = ((ax - x) * dz - (az - z) * dx) / den
                    if 0 <= u <= 1 and 0 < t < maxd and (best is None or t < best): best = t
            if best is not None and best < s: break
            s += self.c * 0.5
        return best

def frontage(p, grid, partner=None, step=20.0, maxd=60.0):
    """红线 proxy: building-to-building gap measured on perpendicular rays every `step` m from the street axis (the midline
    of the pair for dual carriageways). Returns dict(gap median, left/right medians, n samples with both sides, coverage)."""
    pts = _res(p, step); L, R, G = [], [], []; anyhit = 0
    for i in range(1, len(pts) - 1):
        (ax, az), (bx, bz) = pts[i - 1], pts[i + 1]; tx, tz = bx - ax, bz - az; l = math.hypot(tx, tz) or 1; tx /= l; tz /= l; nx, nz = -tz, tx
        x, z = pts[i]
        if partner is not None:
            d, px, pz, _, _ = _proj(x, z, partner)
            if d < 40: x, z = (x + px) / 2, (z + pz) / 2
        a = grid.ray(x, z, nx, nz, maxd); b = grid.ray(x, z, -nx, -nz, maxd)
        if a is not None: L.append(a)
        if b is not None: R.append(b)
        if a is not None and b is not None: G.append(a + b)
        if a is not None or b is not None: anyhit += 1
    med = lambda v: sorted(v)[len(v) // 2] if v else None
    n = max(1, len(pts) - 2)
    return dict(gap=med(G), left=med(L), right=med(R), n=len(G), cov=round(len(G) / n, 2), cov_any=round(anyhit / n, 2))

def classify(w, pr, sr, fr=None):
    """→ (arch, evidence). fr = frontage() result or None."""
    t = w['t']; g = grade_of(t); ev = {}
    if not g: return None, ev
    paired = w['id'] in pr; ev['paired'] = pr.get(w['id']); ev['side_road'] = sr.get(w['id'])
    gap = fr and fr.get('gap')
    if g == 'EXP': return 'EXP', ev
    if t.get('name', '').endswith('辅路') and w['id'] in sr: ev['role'] = '辅路'; return 'ART4', ev   # side road of a 三/四幅 street
    if g == 'PED': return 'PED', ev
    if g == 'ART':
        if t.get('highway', '').startswith('trunk') and (not fr or fr['cov_any'] < 0.2):   # 公路型 trunk (no building frontage)
            ev['no_frontage'] = 'measured' if fr else 'outside buildings.json【估】'; return 'EXP', ev
        if sr.get(w['id']): ev['role'] = '主路'; return 'ART4', ev
        if paired: return 'ART2', ev
        lanes = _num(t.get('lanes'))
        two_way = t.get('oneway') not in ('yes', '-1', True)
        if two_way and ((gap and gap >= 40) or (lanes and lanes >= 6) or t.get('cycleway') == 'track'): ev['three_fu'] = '候选【估】'; return 'ART4', ev
        return 'ART1', ev
    if g == 'COL':
        if sr.get(w['id']): ev['role'] = '主路'; return 'ART4', ev   # 红线较宽的次干路 with 辅路 → 三/四幅 (C37 §5.2.1 条文说明)
        return ('COL2' if paired else 'COL1'), ev
    return 'LOC', ev

def _num(v):
    try: return float(str(v).split(';')[0].split()[0])
    except Exception: return None

def params(arch, t=None, ev=None, fr=None, partner_d=None):
    """archetype defaults ⊕ evidence diff. Returns dict(values, src, diff) — diff lists the keys that differ from the default."""
    A = ARCH[arch]; t = t or {}; v = {}; src = {}
    for k in ('lanes_dir', 'lane_w', 'median', 'side_sep', 'bike', 'walk', 'redline', 'tree', 'tree_off', 'lamp_h', 'kerb', 'speed'):
        v[k] = A[k][2]; src[k] = 'arch'
    v['lamp'] = A['lamp']; v['dash'] = A['dash']; v['centre'] = A['centre']; src.update(lamp='arch', dash='arch', centre='arch')
    diff = []
    oneway = t.get('oneway') in ('yes', '-1', True)
    lanes = _num(t.get('lanes'))
    if lanes and A['lanes_dir'][1]:
        ld = lanes if oneway else lanes / 2
        if ld != v['lanes_dir']: v['lanes_dir'] = ld; src['lanes_dir'] = 'osm'; diff.append('lanes_dir')
    wd = _num(t.get('width'))
    if partner_d and A['section'] in ('两幅', '四幅'):
        # measured carriageway-centreline spacing D = lanes_dir·lane_w + 2·0.25 (路缘带) + median. Without an OSM lanes tag the lane
        # count is inferred from D first (fit the most lanes that leave ≥ the code-minimum median), then the median is the remainder.
        mmin = A['median'][0] or 0.5
        if src['lanes_dir'] != 'osm':
            ld = int(max(A['lanes_dir'][0], min(A['lanes_dir'][1], math.floor((partner_d - mmin - 0.5) / v['lane_w']))))
            if ld != v['lanes_dir']: v['lanes_dir'] = ld; src['lanes_dir'] = 'measured'; diff.append('lanes_dir')
        m = round(max(mmin, partner_d - v['lanes_dir'] * v['lane_w'] - 0.5), 1)
        if abs(m - v['median']) > 0.25: v['median'] = m; src['median'] = 'measured'; diff.append('median')
    if fr and fr.get('gap') and A['walk'][1]:
        gap = fr['gap']; v['redline_meas'] = round(gap, 1); src['redline_meas'] = 'measured'
        cw = carriageway(v, A['section'])
        side = (gap - cw) / 2   # walk + facility + setback per side
        if side < v['walk']:   # frontage closer than default walk: walk shrinks (≥ code minimum 2.0, LOC may be 0)
            nw = round(max(A['walk'][0], side), 1)
            if abs(nw - v['walk']) > 0.25: v['walk'] = nw; src['walk'] = 'measured'; diff.append('walk')
        v['setback'] = round(max(0.0, side - v['walk']), 1); src['setback'] = 'measured'
    sw = t.get('sidewalk')
    if sw == 'no' and v['walk']: v['walk'] = 0; src['walk'] = 'osm'; diff.append('walk')
    if wd: v['width_osm'] = wd; src['width_osm'] = 'osm'
    v['dash_m'] = [2, 4] if v['speed'] < 60 else [6, 9]
    v['lamp_s'] = round(0.85 * 3 * v['lamp_h'])   # C45 S ≤ 3H (截光型), 0.85 margin 【估】
    v['tree_phase'] = round(v['tree'] / 2, 1)     # C45 §5.2.13 树/灯轴线错开 → trees offset by half a spacing 【估】
    return dict(values=v, src=src, diff=diff)

def carriageway(v, section):
    """total paved width between outer kerbs (both directions) excluding walks: lanes + 路缘带 0.25/side (C37 表5.3.5, <60 km/h)
    + median / centre marking + side separators + bike lanes."""
    lanes = 2 * v['lanes_dir'] * v['lane_w']
    if section == '步行': return v['walk']
    return lanes + 4 * 0.25 * (1 if section in ('两幅', '四幅') else 0.5) + v['median'] + (2 * (v['side_sep'] + v['bike']) if section in ('三幅', '四幅') else 0)

def xsec(v, section):
    """ordered cross-section, left kerb-line → right (Streetmix-style slices: [kind, width m, elevation m])."""
    k = v['kerb']; out = []
    walk = [['walk', v['walk'], k]] if v['walk'] else []
    side = ([['bike', v['bike'], 0]] if v['bike'] else []) + ([['side_sep', v['side_sep'], k]] if v['side_sep'] else [])
    half = [['lane', v['lane_w'], 0]] * int(round(v['lanes_dir']))
    if section == '步行': return [['paving', v['walk'], 0]]
    mid = [['median', v['median'], k]] if section in ('两幅', '四幅') else [['centre_line', v['median'], 0]]
    return walk + side[::-1] + half + mid + half + side + walk

def kit_fields(w, arch, P, pair=None):
    """the per-way record gen_block.kit_roads() emits (id, c, w, sw, oneway, pair) — from the archetype instead of SIDEWALK / roads.json w."""
    v = P['values']; sec = ARCH[arch]['section']; oneway = w['t'].get('oneway') in ('yes', '-1', True) if 't' in w else bool(w.get('oneway'))
    if oneway and sec in ('两幅', '四幅'): cw = v['lanes_dir'] * v['lane_w'] + 0.5
    elif oneway: cw = v['lanes_dir'] * v['lane_w'] + 0.5
    else: cw = 2 * v['lanes_dir'] * v['lane_w'] + 0.5 + v['median']
    return dict(id=w['id'], c=w['t'].get('highway') if 't' in w else w.get('c'), w=round(cw, 1), sw=v['walk'], oneway=oneway, pair=pair,
                median=v['median'] if sec in ('两幅', '四幅') else 0.0)

# ---------------------------------------------------------------------------------------------------------------------------
def chains(ways):
    """join ways end-to-end into polylines (same direction), longest first."""
    segs = [list(map(list, w['p'])) for w in ways]; out = []
    while segs:
        c = segs.pop(0); grown = True
        while grown:
            grown = False
            for i, s in enumerate(segs):
                if math.hypot(s[0][0] - c[-1][0], s[0][1] - c[-1][1]) < 1.0: c += s[1:]; segs.pop(i); grown = True; break
                if math.hypot(s[-1][0] - c[0][0], s[-1][1] - c[0][1]) < 1.0: c = s[:-1] + c; segs.pop(i); grown = True; break
        out.append(c)
    return sorted(out, key=_len, reverse=True)

def block(block_id, name, names, ways, polys, ids_of, clip=1800.0, bld_buf=None, chain='way'):
    """F1.json-schema block from archetypes. ways: all ways (with t, p); polys/ids_of: buildings.json polygons + ids.
    centreline = one carriageway per pair (the one listed first in OSM order, like the hand F1.json): chain='way' → the longest
    single OSM way per name (= the hand F1.json rule); chain='join' → ways joined end-to-end (longer, crosses the 钟楼 box).
    centre_wgs84 = centroid of the named ways' segment start points inside the ±clip box (= build_rows.py rule).
    ids = footprints whose centroid lies within bld_buf of any carriageway of the street (default: half the archetype red line
    + 25 m frontage band 【估】; the hand F1 used a flat 45 m)."""
    W = [w for w in ways if w['t'].get('name') in names and grade_of(w['t'])]
    pr = pairs(ways); sr = side_roads(ways, pr)
    grid = Grid(polys)
    recs = []; arches = {}
    for w in W:
        partner = next((o['p'] for o in ways if o['id'] == pr.get(w['id'])), None)
        fr = frontage(w['p'], grid, partner)
        a, ev = classify(w, pr, sr, fr)
        pd = None
        if partner:
            ds = [_proj(x, z, partner)[0] for x, z in _res(w['p'], 20)]; ds = [d for d in ds if d < 40]
            pd = sorted(ds)[len(ds) // 2] if ds else None
        P = params(a, w['t'], ev, fr, pd)
        recs.append(dict(way=w['id'], arch=a, ev=ev, frontage=fr, pair_d=pd and round(pd, 1), P=P, kit=kit_fields(w, a, P, pr.get(w['id']))))
        arches[a] = arches.get(a, 0) + _len(w['p'])
    main = max(arches, key=arches.get)
    base = [w for w in W if not (w['id'] in pr and pr[w['id']] in [o['id'] for o in W] and W.index(next(o for o in W if o['id'] == pr[w['id']])) < W.index(w))]
    cl = []
    for n in names:
        bw = [w for w in base if w['t'].get('name') == n and grade_of(w['t']) and w['t'].get('highway') not in ('residential', 'service')]
        cs = chains(bw) if chain == 'join' else sorted((list(map(list, w['p'])) for w in bw), key=_len, reverse=True)
        for c in cs[:1]: cl.append([[round(x, 1), round(z, 1)] for x, z in c])
    rb = bld_buf or (ARCH[main]['redline'][2] / 2 + 25.0)
    segs = [(a, b) for w in W for a, b in zip(w['p'], w['p'][1:]) if abs(a[0]) < clip and abs(a[1]) < clip]
    ids = []
    for i, p in enumerate(polys):
        cx = sum(q[0] for q in p) / len(p); cz = sum(q[1] for q in p) / len(p)
        if abs(cx) > clip or abs(cz) > clip: continue
        for (ax, az), (bx, bz) in segs:
            dx, dz = bx - ax, bz - az; L2 = dx * dx + dz * dz or 1; t = max(0, min(1, ((cx - ax) * dx + (cz - az) * dz) / L2))
            if math.hypot(cx - ax - t * dx, cz - az - t * dz) < rb: ids.append(ids_of[i]); break
    xs = [q for s_ in segs for q in s_]; cx = sum(q[0] for q in xs) / len(xs); cz = sum(q[1] for q in xs) / len(xs); lon, lat = xz2ll(cx, cz)
    v = recs[0]['P']['values'] if recs else {}
    mainrec = max((r for r in recs if r['arch'] == main), key=lambda r: _len(next(w for w in W if w['id'] == r['way'])['p']))
    return dict(block=block_id, name=name, osm_names=list(names), centre_wgs84=[round(lon, 6), round(lat, 6)],
                note='archetypes.py (streets-arch-1): centreline = OSM (ODbL) carriageway chain per name; ids = footprints within '
                     '%.0f m (= half red line %s + 25 m band 【估】)' % (rb, main), centreline=cl, ids=ids,
                arch=dict(archetype=main, name=ARCH[main]['name'], params=mainrec['P'], xsec=xsec(mainrec['P']['values'], ARCH[main]['section']),
                          props=PROPS, ways=[dict(way=r['way'], arch=r['arch'], pair_d=r['pair_d'], frontage=r['frontage'], diff=r['P']['diff'],
                                                 kit=r['kit']) for r in recs]))

def load_repo_ways(tags_path=None):
    """roads.json (repo) → ways with OSM tags; tags_path = {way id: tags} (ODbL extract) enriches lanes/width/sidewalk."""
    R = json.load(open(os.path.join(DATA, 'roads.json'))); T = json.load(open(tags_path)) if tags_path else {}
    out = []
    for r in R:
        t = dict(T.get(r['id'].split('/')[-1], {}))
        t.setdefault('highway', 'pedestrian' if r['c'] == 'gujie' else r['c']); t.setdefault('name', r.get('n', ''))
        if r.get('oneway'): t.setdefault('oneway', 'yes')
        out.append(dict(id=r['id'], t=t, p=r['p']))
    return out

def load_polys():
    B = json.load(open(os.path.join(DATA, 'buildings.json')))['b']
    return [json.loads(b['p']) if isinstance(b['p'], str) else b['p'] for b in B], [b['id'] for b in B]

if __name__ == '__main__':
    a = sys.argv[1:]
    if len(a) < 2: print(__doc__); sys.exit(0)
    tags = os.environ.get('ARCH_TAGS')
    polys, ids = load_polys(); W = load_repo_ways(tags)
    b = block(a[0], a[1], a[1:], W, polys, ids)
    print(json.dumps({k: (v if k != 'ids' else len(v)) for k, v in b.items() if k != 'centreline'}, ensure_ascii=False, indent=1)[:4000])
