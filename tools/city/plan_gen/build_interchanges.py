# city-masterplan · interchange / grade-separation layer (research round, offline, run by hand)
#   python3 parse_osm_grade.py && python3 build_interchanges.py   → interchanges.geojson, interchanges_table.json (this dir)
# Input: /tmp/cmp-src/osm_grade.json (parse_osm_grade.py: OSM API tiles work/city-1/osm, 2026-12-03, ODbL).
# Method (our code; idea = CityEngine "Generate Bridges" + OSM2World BridgeOrTunnel min-vertical-distance constraints):
#   1. every crossing of two ways that share no node and differ in layer (bridge ⇒ 1, tunnel ⇒ -1 when untagged) is a
#      vertical constraint at the crossing point: z_upper - z_lower ≥ clearance(lower) + deck depth;
#   2. which side moves: the upper way is lifted (zrel > 0), except short rail bridges (< 200 m) over roads — there the road
#      is cut down (下穿, zrel < 0) and the rail stays on its ~1 m embankment (惠民桥 / 安邑西路 / 迎太路 are 下穿 in reality);
#   3. heights propagate along each way and through shared nodes with a max grade per class (approach ramps / 引道 / U槽),
#      i.e. z(v) = max(req(v), max_n z(n) - g·d) — the CityEngine "insert nodes at the max-slope distance" rule as a relaxation;
#   4. structures = clusters (120 m buffer) of bridge / tunnel / link ways, named from a hand table with sources (RESEARCH §I).
# Every number marked 【估】 in CLEAR / GRADE below is an estimate (CJJ 37 / CJJ 69 / TB 10001 values from memory, not re-read).
import json, math, os, heapq, collections
from shapely.geometry import LineString, Point, box, MultiPoint, mapping
from shapely.ops import unary_union, substring
from shapely.strtree import STRtree

HERE = os.path.dirname(os.path.abspath(__file__))
LON0, LAT0 = 110.99099, 35.01529
MX = math.cos(math.radians(LAT0)) * 111320.0
MY = 110574.0 + (111694.0 - 110574.0) * math.sin(math.radians(LAT0)) ** 2
xz = lambda lon, lat: ((lon - LON0) * MX, -(lat - LAT0) * MY)
ll = lambda x, z: (round(LON0 + x / MX, 6), round(LAT0 - z / MY, 6))
EXT = box(-6108, -12300, 8844, 5040)          # plan extent (city-src-v2), local x/z m
WORK = EXT.buffer(1500)
NORTH = box(-819.63, -2297.62, 2462.53, 1696.31); LAKE = box(-819.63, 1702.38, 3284.37, 3030.38)

D = json.load(open('/tmp/cmp-src/osm_grade.json'))
N, W = D['nodes'], D['ways']

# ---- parameters 【估】 ----
CLEAR = dict(road=4.5, rail=6.6, foot=2.5, water=1.0)   # 净空 over the lower feature: CJJ 37 机动车 4.5 m / 人行 2.5 m; 电气化铁路 ≈6.55 m (TB) 【估】
DECK = dict(road=1.6, rail=1.8, foot=1.0)               # structure depth under the running surface 【估】 (箱梁 1.4–2.0 m)
GRADE = dict(main=0.04, link=0.05, minor=0.06, foot=0.5, rail=0.012, hsr=0.02)  # CJJ 37 60 km/h ≤5 % → 4 %; 天桥 = stairs; 普速 12‰ / 高铁 20‰ 【估】
RAIL_EMB = 1.0      # short rail bridge stays on a ~1 m embankment; the road below is cut 【估】
HSR_DECK = 12.0     # 大西高铁 viaduct rail level above ground 【估】 (typical 8–20 m piers)
PIER_S = dict(road=30.0, rail=32.0, foot=0)
ABUT_H = 3.0       # a road bridge deck never drops below min(peak, 3 m) inside its OSM bridge extent: OSM bridge=yes covers the 引桥 spans; the earth ramp starts at the abutment 【估】            # pier spacing 【估】 (柳河东路: 550 m / 17 跨 ≈ 32 m, ycwenming 2022-05-30)

def kind(t):
    if 'railway' in t: return 'rail'
    if t.get('waterway'): return 'water'
    h = t.get('highway', '')
    if h in ('footway', 'path', 'steps', 'pedestrian', 'cycleway', 'bridleway'): return 'foot'
    return 'road'
def lay(t):
    try: v = int(t.get('layer', '0'))
    except ValueError: v = 0
    if v == 0 and t.get('bridge') not in (None, 'no'): v = 1
    if v == 0 and t.get('tunnel') not in (None, 'no', 'building_passage'): v = -1
    return v
def isbridge(t): return t.get('bridge') not in (None, 'no')
def istunnel(t): return t.get('tunnel') not in (None, 'no', 'building_passage', 'culvert')
def grade_of(t):
    k = kind(t); h = t.get('highway', '')
    if k == 'rail': return GRADE['hsr'] if '高速' in t.get('name', '') else GRADE['rail']
    if k == 'foot': return GRADE['foot']
    if h.endswith('_link'): return GRADE['link']
    if h in ('motorway', 'trunk', 'primary', 'secondary', 'tertiary'): return GRADE['main']
    return GRADE['minor']

# ---- ways in the work area ----
WAYS = {}
for k, w in W.items():
    t = w['t']
    if t.get('highway') in ('construction', 'proposed', 'platform', 'raceway', 'elevator'): continue
    if 'railway' in t and 'highway' not in t and t.get('railway') not in ('rail', 'light_rail', 'subway', 'narrow_gauge'): continue
    if t.get('tunnel') == 'culvert': continue
    nds = [n for n in w['nd'] if n in N]
    if len(nds) < 2: continue
    p = [xz(*N[n]) for n in nds]
    g = LineString(p)
    if g.length < 1 or not g.intersects(WORK): continue
    WAYS[k] = dict(t=t, nd=nds, p=p, g=g, k=kind(t), L=lay(t))
keys = list(WAYS); T = STRtree([WAYS[k]['g'] for k in keys])

# ---- 1. crossings (no shared node, different layer) ----
X = []          # (upper way, lower way, point, sU, sL)
for k in keys:
    a = WAYS[k]
    if a['k'] == 'water': continue
    for i in T.query(a['g']):
        o = keys[i]
        if o == k: continue
        b = WAYS[o]
        if a['L'] <= b['L']: continue                     # handle each pair once, from the upper side
        if set(a['nd']) & set(b['nd']): continue
        if not a['g'].crosses(b['g']): continue
        ip = a['g'].intersection(b['g'])
        pts = [ip] if ip.geom_type == 'Point' else [q for q in getattr(ip, 'geoms', []) if q.geom_type == 'Point']
        for q in pts:
            X.append((k, o, (q.x, q.y), a['g'].project(q), b['g'].project(q)))
print('crossings', len(X))

# ---- vertex model: each way = list of stations (s, key); OSM nodes shared, crossing stations private ----
ST = collections.defaultdict(list)     # way → [(s, key)]
for k, a in WAYS.items():
    s = 0.0
    for i, n in enumerate(a['nd']):
        if i: s += math.dist(a['p'][i - 1], a['p'][i])
        ST[k].append((s, 'n' + n))
for j, (u, l, p, su, sl) in enumerate(X):
    ST[u].append((su, 'xu%d' % j)); ST[l].append((sl, 'xl%d' % j))
ADJ = collections.defaultdict(list)
for k, lst in ST.items():
    lst.sort(); g = grade_of(WAYS[k]['t'])
    for (s0, a0), (s1, a1) in zip(lst, lst[1:]):
        d = s1 - s0
        if d < 1e-6: d = 1e-6
        ADJ[a0].append((a1, d, g)); ADJ[a1].append((a0, d, g))

def short_rail(k): a = WAYS[k]; return a['k'] == 'rail' and isbridge(a['t']) and a['g'].length < 200
def hsr(k): a = WAYS[k]; return a['k'] == 'rail' and isbridge(a['t']) and a['g'].length >= 400

REQ_LO = collections.defaultdict(float)    # zrel ≥
REQ_HI = {}                                 # zrel ≤ (cuts)
for k, a in WAYS.items():
    if hsr(k):
        for s, key in ST[k]: REQ_LO[key] = max(REQ_LO[key], HSR_DECK)
    elif short_rail(k):
        for s, key in ST[k]: REQ_LO[key] = max(REQ_LO[key], RAIL_EMB)
# bridges with nothing crossing below (over water / ditches / lake): small fixed lift at mid-span
crossed = collections.Counter(u for u, *_ in X)
for k, a in WAYS.items():
    if isbridge(a['t']) and a['k'] != 'rail' and crossed[k] == 0:
        Lg = a['g'].length; h = 4.0 if Lg > 150 else (1.5 if Lg > 30 else 0.8)   # 跨湖 / 跨渠 / 涵 【估】
        mid = min(ST[k], key=lambda sk: abs(sk[0] - Lg / 2))[1]
        REQ_LO[mid] = max(REQ_LO[mid], h)

def relax_up(req):
    z = dict(req); pq = [(-v, k) for k, v in z.items() if v > 0]; heapq.heapify(pq)
    while pq:
        nv, u = heapq.heappop(pq); v = -nv
        if v < z.get(u, 0) - 1e-9: continue
        for w_, d, g in ADJ[u]:
            c = v - g * d
            if c > z.get(w_, 0) + 1e-6: z[w_] = c; heapq.heappush(pq, (-c, w_))
    return z
def relax_dn(req):
    z = dict(req); pq = [(v, k) for k, v in z.items() if v < 0]; heapq.heapify(pq)
    while pq:
        v, u = heapq.heappop(pq)
        if v > z.get(u, 0) + 1e-9: continue
        for w_, d, g in ADJ[u]:
            c = v + g * d
            if c < z.get(w_, 0) - 1e-6: z[w_] = c; heapq.heappush(pq, (c, w_))
    return z

ZU, ZD = {}, {}
for it in range(5):
    lo = dict(REQ_LO); hi = dict(REQ_HI)
    for j, (u, l, p, su, sl) in enumerate(X):
        U, Lw = WAYS[u], WAYS[l]
        lk = Lw['k'] if Lw['k'] != 'water' else 'water'
        c = CLEAR[lk] + DECK.get(U['k'], 1.6)
        zl = ZU.get('xl%d' % j, 0) + ZD.get('xl%d' % j, 0)
        zu = ZU.get('xu%d' % j, 0) + ZD.get('xu%d' % j, 0)
        if short_rail(u) and Lw['k'] in ('road', 'foot'):
            hi['xl%d' % j] = min(hi.get('xl%d' % j, 0), RAIL_EMB - c)          # road cut under the rail
        elif istunnel(Lw['t']) or (Lw['L'] < 0 and U['L'] <= 0):
            hi['xl%d' % j] = min(hi.get('xl%d' % j, 0), zu - CLEAR['road'] - 1.2)  # tunnel / underpass below an at-grade way
        else:
            lo['xu%d' % j] = max(lo.get('xu%d' % j, 0), zl + c)
    for k, a in WAYS.items():     # deck floor inside the bridge extent (abutment height), from the previous pass' peak
        if isbridge(a['t']) and a['k'] in ('road', 'foot') and ZU:
            pk = max(ZU.get(key, 0) for s_, key in ST[k])
            f = min(pk, ABUT_H if a['k'] == 'road' else pk)
            for s_, key in ST[k]: lo[key] = max(lo.get(key, 0), f)
    ZU = relax_up(lo); ZD = relax_dn(hi)
Z = {}
for key in set(ZU) | set(ZD):
    up, dn = ZU.get(key, 0), ZD.get(key, 0)
    Z[key] = up if up > 0 else dn
conf = [key for key in set(ZU) & set(ZD) if ZU[key] > 0.5 and ZD[key] < -0.5]
print('nodes with z', sum(1 for v in Z.values() if abs(v) > 0.05), 'conflicts', len(conf))

def zprof(k):
    """elevation profile of way k as [[s, zrel], ...]: s = metres along the OSM way from its first node, every OSM vertex
    plus every crossing station (OpenDRIVE <elevationProfile> idea: height as a function of s, independent of the drawing)"""
    out = []
    for s_, key in ST[k]:
        z = round(Z.get(key, 0.0), 2)
        if out and abs(out[-1][0] - s_) < 0.05: out[-1][1] = max(out[-1][1], z, key=abs); continue
        out.append([round(s_, 1), z])
    g = grade_of(WAYS[k]['t']); fin = []   # long segments: the ramp reaches the grade line before the next vertex → add the toe station
    for i, (s_, z) in enumerate(out):
        if i:
            s0, z0 = fin[-1]
            for sgn in (1, -1):
                if sgn * z0 > 0 and sgn * z <= sgn * z0 and (s_ - s0) * g > abs(z0 - z) + 0.05:
                    toe = s0 + abs(z0 - z) / g
                    if toe < s_ - 0.5: fin.append([round(toe, 1), z])
                if sgn * z > 0 and sgn * z0 <= sgn * z and (s_ - s0) * g > abs(z - z0) + 0.05:
                    toe = s_ - abs(z - z0) / g
                    if toe > s0 + 0.5: fin.append([round(toe, 1), z0])
        fin.append([s_, z])
    return fin
def zvals(k): return [v for _, v in zprof(k)]
def zmax(k): return max(abs(Z.get(key, 0)) for s, key in ST[k]) * (1 if max(Z.get(key, 0) for s, key in ST[k]) >= -min(Z.get(key, 0) for s, key in ST[k]) else -1)

# ---- 2. hand table: named structures (sources in RESEARCH.md §I) ----
S_NAME = 'https://www.ycwenming.cn/2022-05/23/content_253882.html'   # 运城市政府 2022-05-16 18 座桥梁命名
S_WIKI = 'https://zh.wikipedia.org/wiki/运城绕城高速公路'
S_LIUHE = 'https://www.ycwenming.cn/2022-05/30/content_254777.html'
S_XY = 'https://www.3gcj.com/baogao/472788.html'
S_ZHI = 'https://forum.zhixiny.cn/thread-81087-1-1.html'
S_GZ = 'https://read01.com/xDQRgE2.html'
S_RM = 'https://read01.com/yykggmP.html'
S_SD = 'https://app.yunchengdaily.com/detailArticle/20074370_10347_ycxw.html?app=1'
S_GAJ = 'http://gaj.yuncheng.gov.cn/site/public/showinfo.aspx?id=2020050817473625190108'
S_TOLL = 'https://www.modiauto.com.cn/tollgate/20050.html'
S_HD = 'https://feng.ifeng.com/c/8yNz5LCpYQR'
HAND = [  # id, name, type, (x, z, r), roads, levels, note, sources, est
 ('IC01', '运城北互通（S5902 运城北收费站）', '喇叭形', (-2650, -8700, 650), ['运城绕城高速 S5902', '解放北路（乡运线）', '环城北路'], 2, '绕城主线 + 环形匝道 + 收费广场；收费站 35.0926N 110.9644E 在簇内', [S_WIKI, S_TOLL], False),
 ('IC02', '运城机场互通（S5902 机场收费站）', '喇叭形', (4300, -8200, 620), ['运城绕城高速 S5902（侯平共线）', '机场大道 G342', '机场大道辅路'], 2, '绕城跨机场大道 + 1 个环形匝道 + 收费站（Esri z17 目读）', [S_WIKI], False),
 ('IC03', '燕家卓枢纽（S5902 × S75 侯平高速）', 'Y形枢纽（含 1 环形匝道）', (300, -12050, 500), ['运城绕城高速 S5902', 'S75 侯平高速'], 2, '规划范围北缘，只有一部分在范围内；形式按正射目读【估】', [S_WIKI], True),
 ('IC04', '学苑桥（学苑路立交）', '组合式：部分苜蓿叶 + 高架直行 + 下穿', (1790, -4060, 700), ['学苑路 / 学苑北路', '机场大道 G342（原工农街）', '南同蒲铁路', '禹西路（下穿）', '迎太路'], 3, '学苑路主线高架跨机场大道与南同蒲（layer 1–2），西侧 2 个环形匝道，1 条匝道 layer 3；禹西路下穿；主线 60 km/h、匝道 35 km/h、2010 开工', [S_NAME, S_XY, S_GZ], False),
 ('IC05', '工农桥（机场大道跨解放路）', '分离式（高架跨线）', (-616, -2317, 330), ['机场大道 G342（OSM 仍名工农街）', '解放路'], 2, 'OSM 两幅各 553 m，无匝道；2020 工农街更名机场大道', [S_NAME, S_GZ], False),
 ('IC06', '建北桥（中银路 × 机场大道）', '跨线桥 + 匝道（部分苜蓿叶【估】）', (790, -3010, 260), ['机场大道 G342', '中银北路 / 中银南路', '南同蒲铁路', '工农东街'], 2, 'G342 跨南同蒲与中银南路（官方称"下穿桥"＝中银路从桥下过）；西北侧 2 条半环匝道接中银北路', [S_NAME], True),
 ('IC07', '栖凤桥（河东西街延长线跨铁路）', '铁路跨线桥 + 匝道', (-1250, -560, 520), ['河东西街', '南同蒲铁路 / 运城站货场', '货场西路（匝道）', '姚暹渠'], 2, '两幅各 735 m 跨货场多股道；货场西路 5 条 tertiary_link 落地', [S_NAME, 'https://www.ycwenming.cn/2022-05/23/content_253882.html'], False),
 ('IC08', '圣惠桥（圣惠路立交桥，跨南同蒲）', '铁路跨线桥', (-1690, -15, 420), ['圣惠南路 G521', '南同蒲铁路', '圣惠南路辅路', '红旗西街（桥头平交）'], 2, 'OSM layer 2 两幅各 692 m；1990 建，主桥 540.48 m、桥面 18 m、引桥架空 288 m；2021 维修加固', [S_NAME, S_ZHI, 'https://www.yuncheng.gov.cn/doc/2021/12/23/181609.shtml'], False),
 ('IC09', '惠民桥（人民南路下穿南同蒲）', '下穿', (349, -2404, 200), ['人民南路', '南同蒲铁路', '工农东街（南口平交）'], 2, '全长 465.931 m、红线 45 m；2021 通车', [S_NAME, S_RM, 'https://www.yuncheng.gov.cn/doc/2021/12/23/181609.shtml'], False),
 ('IC10', '解放桥（解放路下穿运城站铁路）', '下穿', (-328, -1614, 160), ['解放路 / 解放南路', '南同蒲铁路 + 运城站股道', '潞村街'], 2, '1987 建：全长 32.4 m，3 孔（机动车 1 孔 12 m + 非机动车 2 孔各 6 m）', [S_NAME, S_ZHI], False),
 ('IC11', '柳河东路跨线桥', '分离式（跨线桥）+ 北端 4 条右进右出匝道', (5235, -8970, 560), ['柳河东路', '机场大道 G342', '南同蒲铁路', '侯安公路', '陶朱公街'], 2, '总长 1.1 km、桥长约 550 m、宽 23.5 m、6 联 17 跨、双向 6 车道、60 km/h；防抛网 + 防撞护栏；2022-06-01 通车', [S_LIUHE, 'https://forum.zhixiny.cn/thread-77611-1-1.html'], False),
 ('IC12', '涑水桥（涑水东街跨涑水河）', '跨河桥', (1820, -6340, 260), ['涑水东街', '涑水河（湖面）'], 1, '两幅各 ≈307 m；官方列入"立交桥"命名，实为跨水', [S_NAME], False),
 ('IC13', '飞雁桥（河东东街 × 韩信路，OSM 名飞燕桥）', '跨湖桥（官方列为立交）', (5090, -3535, 260), ['河东东街', '湖面 / 公园步道', '韩信路'], 1, 'OSM 两幅各 ≈340 m 跨湖；与韩信路相交处是否有匝道，正射未见【估】', [S_NAME], True),
 ('IC14', '滨湖大道下穿解放路（北区手工世界内）', '下穿 + 4 条匝道（菱形【估】）', (1030, 940, 260), ['滨湖大道', '解放路（盐湖段）'], 2, '在 N0 北区手工世界范围内；名称 / 年份未查到【估】', [], True),
 ('IC15', '舜帝街下穿侯平高速（运三段）', '下穿（分离式）', (2272, -10112, 150), ['舜帝街 + 两侧辅路', '运城绕城高速 / S75 侯平高速共线段'], 2, '舜帝街东延工程，2022 前后建成', [S_SD], False),
 ('IC16', '机场航站楼出发层高架', '高架（落客平台）', (4200, -10850, 480), ['舜帝街', '航站楼出发车道', '到达层'], 2, 'service 道路 bridge×4，含 4 条 secondary_link', [], True),
 ('IC17', '安邑西路下穿南同蒲', '下穿', (3475, -6036, 120), ['安邑西路', '南同蒲铁路'], 2, '2020-04 封闭施工的"安邑西路下穿南同蒲铁路涵洞"', [S_GAJ], False),
 ('IC18', '迎太路下穿机场大道（双龙桥）与南同蒲', '下穿（分离式）', (2195, -4595, 120), ['迎太路', '机场大道 G342（双龙桥）+ 辅路', '南同蒲铁路'], 2, '与学苑桥相邻（≈500 m），OSM bridge:name 双龙桥', [], True),
 ('IC19', '运城北站下穿通道', '下穿', (-2811, -5972, 150), ['站区 tertiary 道路', '大西高铁运城北站股道'], 2, '125 m 隧道', [], True),
 ('IC20', '槐东路上跨铁路和机场大道立交桥（在建）', '跨线桥（在建）', None, ['槐东路', '机场大道', '南同蒲铁路'], 2, '2026-11-28 起二阶段施工至 2027-05-30（8 号墩）；OSM 未有几何 → 不画，仅登记', [S_HD, 'https://www.ycwenming.cn/2026-03/17/content_27106036.html'], True),
]
FOOT = [  # official footbridges (S_NAME); position only where OSM has the bridge
 ('FB1', '天逸桥（解放北路天逸公园前）', (-1850, -5410, 80)), ('FB2', '航天桥（红旗东街航天公园前）', (3215, -1790, 80)),
 ('FB3', '韩信桥（韩信路御景华庭前）', (4385, -3650, 80)),
 ('FB4', '迎薰桥（中银南路实验中学前）', None), ('FB5', '军民桥（人民南路人民路小学前）', None), ('FB6', '高家垣桥（人民南路南风广场东侧）', None),
 ('FB7', '光明桥（人民北路眼科医院前）', None), ('FB8', '德盛桥（解放北路示范学校前）', None), ('FB9', '留驾桥（学苑北路华林逸墅前）', None)]

# ---- 3. structures from geometry ----
def gsep(k):
    t = WAYS[k]['t']
    return isbridge(t) or istunnel(t)
UNDER = collections.defaultdict(set); OVER = collections.defaultdict(set); PART = collections.defaultdict(set)
for u, l, p, su, sl in X:
    UNDER[u].add(WAYS[l]['k'] if WAYS[l]['t'].get('highway') != 'motorway' else 'motorway'); OVER[l].add(WAYS[u]['k'] if WAYS[u]['t'].get('highway') != 'motorway' else 'motorway')
    PART[u].add(l); PART[l].add(u)
feat = [k for k in keys if WAYS[k]['g'].intersects(EXT) and WAYS[k]['k'] != 'water' and (gsep(k) or WAYS[k]['t'].get('highway', '').endswith('_link'))]
own = {}   # way -> named structure (nearest hand centre within its radius; a way belongs to one structure)
for k in feat:
    if hsr(k): continue
    m = WAYS[k]['g'].interpolate(0.5, normalized=True); best = None
    for h in HAND:
        if not h[3]: continue
        d = math.hypot(m.x - h[3][0], m.y - h[3][1])
        if d < h[3][2] and (best is None or d < best[0]): best = (d, h)
    if best: own[k] = best[1]
STRUCT = []
for h in HAND:
    ks = [k for k in feat if own.get(k) is h]
    if ks: STRUCT.append(dict(hand=h, ks=ks, poly=unary_union([WAYS[k]['g'].buffer(120) for k in ks]), c=None, auto=None))
rest = [k for k in feat if k not in own and not hsr(k)]
parts = unary_union([WAYS[k]['g'].buffer(120) for k in rest]) if rest else None
parts = (list(parts.geoms) if hasattr(parts, 'geoms') else [parts]) if parts else []
def cls_auto(ks):
    br = [k for k in ks if isbridge(WAYS[k]['t'])]; tu = [k for k in ks if istunnel(WAYS[k]['t'])]
    if not br and not tu: return 'channelized'                       # at-grade 渠化 right-turn slips
    und = set().union(*[UNDER[k] for k in br]) if br else set(); ovr = set().union(*[OVER[k] for k in tu]) if tu else set()
    if br and all(WAYS[k]['k'] == 'foot' for k in br) and not tu: return 'footbridge' if und - {'water'} else 'water'
    if 'motorway' in ovr or (any(WAYS[k]['t'].get('highway') == 'motorway' for k in br) and (und - {'water'})): return 'motorway_overpass'
    if 'rail' in ovr or any(short_rail(k) and (UNDER[k] - {'water'}) for k in br): return 'rail_over_road'
    if br and und <= {'water'} and not tu: return 'water'
    return 'other'
for p in parts:
    ks = [k for k in rest if WAYS[k]['g'].intersects(p)]
    c = p.centroid
    STRUCT.append(dict(hand=None, ks=ks, poly=p, c=(c.x, c.y), auto=cls_auto(ks)))
for k in keys:
    if hsr(k) and WAYS[k]['g'].intersects(EXT): STRUCT.append(dict(hand=None, ks=[k], poly=WAYS[k]['g'].intersection(EXT).buffer(15), c=None, auto='rail_viaduct'))

AUTO_NAME = dict(motorway_overpass=('绕城高速跨线（分离式）', '分离式'), rail_over_road=('南同蒲跨路（路面下穿）', '下穿（铁路跨线）'), water=('跨河/渠小桥', '跨河/渠桥'),
                 footbridge=('人行天桥 / 园路桥', '人行天桥'), channelized=('平交渠化（右转匝道，非立交）', '平交渠化'), other=('其他分离式交叉', '分离式'),
                 rail_viaduct=('大西高铁高架', '铁路高架'))
def names_near(ks, poly):
    nm = collections.Counter()
    for k in ks:
        t = WAYS[k]['t']; n = t.get('name') or ''
        if n: nm[n] += 1
    for i in T.query(poly):
        t = WAYS[keys[i]]['t']
        if t.get('highway') in ('motorway', 'trunk', 'primary', 'secondary', 'tertiary') and t.get('name') and WAYS[keys[i]]['g'].intersects(poly): nm[t['name']] += 1
    return [n for n, _ in nm.most_common(6)]

OUT, TABLE = [], []
def gj_line(k, zs=None):
    return {'type': 'LineString', 'coordinates': [list(ll(*p)) for p in WAYS[k]['p']]}
def gj_poly(p):
    p = p.simplify(3.0)
    if p.geom_type == 'MultiPolygon': return {'type': 'MultiPolygon', 'coordinates': [[[list(ll(*q)) for q in g.exterior.coords]] for g in p.geoms]}
    return {'type': 'Polygon', 'coordinates': [[list(ll(*q)) for q in p.exterior.coords]]}
seq = collections.Counter()
for s in STRUCT:
    h = s['hand']
    if h: sid, nm, ty, roads, lv, note, src, est = h[0], h[1], h[2], h[4], h[5], h[6], h[7], h[8]
    else:
        a = s['auto']; nm, ty = AUTO_NAME[a]; seq[a] += 1
        sid = {'motorway_overpass': 'MO', 'rail_over_road': 'RR', 'water': 'WB', 'footbridge': 'FT', 'channelized': 'CH', 'other': 'OX', 'rail_viaduct': 'RV'}[a] + '%02d' % seq[a]
        roads = names_near(s['ks'], s['poly']); lv = 1 if a in ('channelized', 'water') else 2; note = 'auto from OSM tags'; src = []; est = True
        if a == 'rail_viaduct': nm = WAYS[s['ks'][0]]['t'].get('name') or '铁路高架（运城北站联络线）'; lv = 2
    # FOOT names
    if not h and s['auto'] == 'footbridge' and s['c']:
        for fid, fnm, pos in FOOT:
            if pos and math.hypot(s['c'][0] - pos[0], s['c'][1] - pos[1]) < pos[2] + 120: nm = fnm; sid = fid; est = False; src = [S_NAME]; break
    ks = s['ks']; partners = sorted({o for k in ks if gsep(k) for o in PART[k] if WAYS[o]['k'] != 'water' and o not in ks and not hsr(o)}) if s['auto'] != 'rail_viaduct' else []
    br = [k for k in ks if isbridge(WAYS[k]['t'])]; tu = [k for k in ks if istunnel(WAYS[k]['t'])]; ln = [k for k in ks if WAYS[k]['t'].get('highway', '').endswith('_link')]
    hull0 = unary_union([WAYS[k]['g'].buffer(15) for k in ks])
    zs = [Z.get(key, 0) for k in ks for _, key in ST[k]] + [Z.get(key, 0) for k in partners for s_, key in ST[k] if WAYS[k]['g'].interpolate(s_).distance(hull0) < 60]
    zhi = max(zs) if zs else 0; zlo = min(zs) if zs else 0
    layers = sorted({WAYS[k]['L'] for k in ks})
    decks = len([k for k in br if WAYS[k]['k'] != 'rail'])
    c = s['poly'].centroid; lon, lat = ll(c.x, c.y)
    hull = unary_union([WAYS[k]['g'].intersection(EXT).buffer(15) for k in ks]).convex_hull if ks else s['poly']
    bb = hull.minimum_rotated_rectangle; e = list(bb.exterior.coords)
    dims = sorted([math.dist(e[0], e[1]), math.dist(e[1], e[2])])
    rec = dict(id=sid, name=nm, type=ty, auto=s['auto'], roads=roads, osm_layers=layers, levels=lv, decks=decks, bridges=len(br), tunnels=len(tu), links=len(ln),
               zrel_max_m=round(zhi, 1), zrel_min_m=round(zlo, 1), footprint_m=[round(dims[1]), round(dims[0])], footprint_ha=round(hull.area / 1e4, 1),
               wgs84=[lon, lat], xz=[round(c.x), round(c.y)], in_extent=bool(EXT.contains(c)), area=('N0' if NORTH.contains(c) else 'L0' if LAKE.contains(c) else 'city'),
               note=note, src=src, est=est, osm_ways=ks, crossing_ways=partners)
    TABLE.append(rec)
    OUT.append({'type': 'Feature', 'properties': dict(layer='ic', **{k: v for k, v in rec.items() if k not in ('osm_ways', 'crossing_ways')}, n_osm_ways=len(ks)), 'geometry': gj_poly(hull)})
    if s['auto'] == 'channelized' and not h: continue
    # members: deck / underpass / ramp / approach lines with zrel per vertex
    for k in ks + partners:
        t = WAYS[k]['t']; role = 'deck' if isbridge(t) else 'underpass' if istunnel(t) else 'ramp' if k in ks else 'crossed'
        OUT.append({'type': 'Feature', 'properties': dict(layer=role, ic=sid, id='w' + k[1:] if k.startswith('w') else k, name=t.get('name', ''), hw=t.get('highway') or 'rail:' + t.get('railway', ''),
                    osm_layer=WAYS[k]['L'], oneway=t.get('oneway') == 'yes', len_m=round(WAYS[k]['g'].length), zprof=zprof(k), zmax=max(zvals(k)), zmin=min(zvals(k)), bridge_name=t.get('bridge:name', ''), src='OSM ODbL 2026-12-03; zrel = build_interchanges solver 【估】'), 'geometry': gj_line(k)})
# approaches (引道) = at-grade-tagged ways whose solved zrel is not ~0 (embankment / U-trough)
APP = []
for k, a in WAYS.items():
    if gsep(k) or a['k'] in ('water',) or not a['g'].intersects(EXT): continue
    zp = zprof(k); zv = [v for _, v in zp]
    if max(abs(v) for v in zv) < 0.3: continue
    if a['k'] == 'rail' and max(zv) <= RAIL_EMB + 0.05 and min(zv) >= 0: continue      # rail embankment baseline, not an approach
    # clip to the elevated / cut stretch: from the last ~0 station before to the first ~0 station after each run
    st = zp; runs = []; i = 0
    while i < len(st):
        if abs(st[i][1]) >= 0.3:
            j = i
            while j + 1 < len(st) and abs(st[j + 1][1]) >= 0.3: j += 1
            runs.append((st[max(i - 1, 0)][0], st[min(j + 1, len(st) - 1)][0])); i = j + 1
        else: i += 1
    clip = [substring(a['g'], s0, s1) for s0, s1 in runs if s1 - s0 > 1]
    if not clip: continue
    APP.append((k, clip))
    for cg in clip:
      OUT.append({'type': 'Feature', 'properties': dict(layer='approach', id=k, name=a['t'].get('name', ''), hw=a['t'].get('highway') or 'rail', kind=('embankment' if max(zv) > 0 else 'cut'),
                zprof=zp, zmax=round(max(zv), 2), zmin=round(min(zv), 2), len_m=round(cg.length), src='solver 【估】: grade-limited ramp from the structure, geometry clipped to the |zrel| ≥ 0.3 m stretch (zprof s is along the full OSM way); OSM has no 引道 geometry'), 'geometry': {'type': 'LineString', 'coordinates': [list(ll(*q)) for q in cg.coords]}})
# piers / abutments along road + rail bridge decks (skip within 6 m of a way below, OSM2World filterWorldObjectCollisions idea)
PIERS = []
for k, a in WAYS.items():
    t = a['t']
    if not isbridge(t) or not a['g'].intersects(EXT) or a['k'] == 'foot': continue
    sp = PIER_S['rail' if a['k'] == 'rail' else 'road']; Lg = a['g'].length
    if Lg < 25: continue            # short bridge = single span: abutments only
    n = max(1, int(Lg // sp)); below = [WAYS[keys[i]]['g'] for i in T.query(a['g'].buffer(10)) if keys[i] != k and WAYS[keys[i]]['L'] < a['L']]
    for i in range(1, n):
        q = a['g'].interpolate(Lg * i / n)
        if not EXT.contains(q) or any(b.distance(q) < 6 for b in below): continue
        PIERS.append((k, q))
for k, q in PIERS:
    OUT.append({'type': 'Feature', 'properties': dict(layer='pier', way=k, src='equal spacing 【估】 (no bridge:support in OSM)'), 'geometry': {'type': 'Point', 'coordinates': list(ll(q.x, q.y))}})
for k, a in WAYS.items():
    if isbridge(a['t']) and a['g'].intersects(EXT) and a['k'] != 'foot':
        for q in (a['p'][0], a['p'][-1]):
            OUT.append({'type': 'Feature', 'properties': dict(layer='abutment', way=k, src='OSM bridge end node'), 'geometry': {'type': 'Point', 'coordinates': list(ll(*q))}})
# keep-out footprints for ground / blocks: deck shadow (under-deck space) and approach walls
def hw_w(t):
    h = t.get('highway', ''); return {'motorway': 26, 'trunk': 24, 'primary': 20, 'secondary': 16, 'tertiary': 12}.get(h.replace('_link', ''), 8) if not h.endswith('_link') else 8
deck_fp = unary_union([WAYS[k]['g'].buffer(hw_w(WAYS[k]['t']) / 2 + 1.0, cap_style=2) for k in keys if isbridge(WAYS[k]['t']) and WAYS[k]['k'] == 'road' and WAYS[k]['g'].intersects(EXT) and max(zvals(k)) >= 4.5])   # walkable 桥下空间 only under real overpasses
def wall_runs(k, thr=1.5):   # stretches where |zrel| ≥ thr: a vertical wall / U-trough that blocks frontage
    st = zprof(k); out = []; i = 0
    while i < len(st):
        if abs(st[i][1]) >= thr:
            j = i
            while j + 1 < len(st) and abs(st[j + 1][1]) >= thr: j += 1
            if st[j][0] - st[i][0] > 1: out.append(substring(WAYS[k]['g'], st[i][0], st[j][0]))
            i = j + 1
        else: i += 1
    return out
app_fp = unary_union([cg.buffer(hw_w(WAYS[k]['t']) / 2 + 2.0, cap_style=2) for k, cl in APP if WAYS[k]['k'] == 'road' for cg in wall_runs(k)])
for nm, g in (('underdeck', deck_fp), ('approach_wall', app_fp)):
    for p in (list(g.geoms) if hasattr(g, 'geoms') else [g]):
        if p.area < 50: continue
        OUT.append({'type': 'Feature', 'properties': dict(layer='keepout', kind=nm, area_m2=round(p.area), rule=('no building / block fill; ground = 桥下空间 (paving / green / parking); piers only' if nm == 'underdeck' else 'solid embankment or U-trough wall: blocks and props must not overlap; walk + rail on top')), 'geometry': gj_poly(p)})

fc = {'type': 'FeatureCollection', 'name': 'yanhu-interchanges', 'schema': 'yanhu-plan/0 · interchanges draft', 'frame': {'origin_wgs84': [LON0, LAT0], 'axes': 'x east, z south, zrel = metres above local terrain (DEM)'},
      'params': dict(ABUT_H=ABUT_H, CLEAR=CLEAR, DECK=DECK, GRADE=GRADE, RAIL_EMB=RAIL_EMB, HSR_DECK=HSR_DECK, PIER_S=PIER_S, note='all 【估】; CJJ 37 / CJJ 69 / TB values from memory, not re-read this round'),
      'features': OUT}
json.dump(fc, open(os.path.join(HERE, 'interchanges.geojson'), 'w'), ensure_ascii=False, separators=(',', ':'))
json.dump(sorted(TABLE, key=lambda r: r['id']), open(os.path.join(HERE, 'interchanges_table.json'), 'w'), ensure_ascii=False, indent=1)
# road-way annotations for plan.geojson (layer / bridge / tunnel / zrel / ic)
ann = {}
icmap = {k: r['id'] for r in TABLE for k in r['osm_ways']}
for k, a in WAYS.items():
    zp = zprof(k); zv = [v for _, v in zp]
    if gsep(k) or max(abs(v) for v in zv) >= 0.3 or k in icmap:
        ann['w' + k[1:]] = dict(layer=a['L'], bridge=isbridge(a['t']), tunnel=istunnel(a['t']), zprof=zp, zmax=round(max(zv), 2), zmin=round(min(zv), 2), ic=icmap.get(k))
json.dump(ann, open('/tmp/cmp-src/road_ann.json', 'w'))
cnt = collections.Counter((r['type'] if not r['auto'] == 'channelized' else '平交渠化') for r in TABLE if r['in_extent'])
print(json.dumps(cnt, ensure_ascii=False, indent=0))
print('features', len(OUT), 'piers', len(PIERS), 'approach ways', len(APP), 'bytes', os.path.getsize(os.path.join(HERE, 'interchanges.geojson')))
for r in sorted(TABLE, key=lambda r: r['id']):
    print(r['id'], r['name'], '|', r['type'], '| decks', r['decks'], 'br', r['bridges'], 'tu', r['tunnels'], 'ln', r['links'], 'z', r['zrel_min_m'], '…', r['zrel_max_m'], r['footprint_m'], r['xz'], r['area'], r['in_extent'])
