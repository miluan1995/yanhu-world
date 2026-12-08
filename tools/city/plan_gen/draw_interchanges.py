# draws interchange_map.png: whole plan area (grade-separation overlay) + 3 insets coloured by solved zrel.
# Inputs: plan.geojson, interchanges.geojson (this dir). North up (−z up), x east, metres from 钟楼.
import json, os, math
import matplotlib; matplotlib.use('Agg')
import matplotlib.pyplot as plt
from matplotlib import font_manager, cm, colors
from matplotlib.lines import Line2D
from matplotlib.patches import Patch
from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
FONT = os.path.join(HERE, '..', 'det-bldg-1', 'font', 'NotoSansSC.otf')
font_manager.fontManager.addfont(FONT); fp = font_manager.FontProperties(fname=FONT)
plt.rcParams['font.family'] = fp.get_name()
LON0, LAT0 = 110.99099, 35.01529
MX = math.cos(math.radians(LAT0)) * 111320.0
MY = 110574.0 + (111694.0 - 110574.0) * math.sin(math.radians(LAT0)) ** 2
def P(c): return ((c[0] - LON0) * MX, (c[1] - LAT0) * MY)       # x, −z (north up)
PL = json.load(open(os.path.join(HERE, 'plan.geojson')))['features']
IC = json.load(open(os.path.join(HERE, 'interchanges.geojson')))['features']
TB = {r['id']: r for r in json.load(open(os.path.join(HERE, 'interchanges_table.json')))}
LUC = {'RES': '#efe6c8', 'VIL': '#eadccb', 'OLD': '#e8cfc4', 'COM': '#f0d9c4', 'IND': '#e2dcef', 'CIV': '#d9e4f7', 'PARK': '#d6ead2', 'GRN': '#e2edd6',
       'FARM': '#f3f5e9', 'SALT': '#d8edf2', 'WATER': '#b9dbef', 'AIR': '#e3e3e3', 'TRN': '#dedede', 'RDR': '#ececec', 'OPEN': '#f7f4ee'}
CAT = {'IC': ('#c2185b', '命名立交 / 跨线桥 / 下穿（IC）'), 'MO': ('#6a1b9a', '绕城高速分离式跨线（MO）'), 'RR': ('#1565c0', '南同蒲跨路·路面下穿（RR）'),
       'FB': ('#2e7d32', '人行天桥（FB，官方命名）'), 'RV': ('#455a64', '铁路高架（RV）'), 'WB': ('#80cbc4', '跨河/渠小桥（WB）'), 'CH': ('#bdbdbd', '平交渠化·非立交（CH）')}
def cat(i): return i[:2]
fig = plt.figure(figsize=(13.2, 14.4), dpi=110)
ax = fig.add_axes([0.02, 0.30, 0.60, 0.67])
def draw_base(a, bbox=None, lw_scale=1.0):
    for f in PL:
        p = f['properties']; g = f['geometry']
        if p['layer'] == 'block':
            rings = g['coordinates'] if g['type'] == 'Polygon' else [r for pp in g['coordinates'] for r in pp]
            r = rings[0]; xs, ys = zip(*[P(c) for c in r])
            if bbox and (max(xs) < bbox[0] or min(xs) > bbox[2] or max(ys) < bbox[1] or min(ys) > bbox[3]): continue
            a.fill(xs, ys, fc=LUC.get(p['lu'], '#f5f5f5'), ec='white', lw=0.2, zorder=1)
        elif p['layer'] == 'road' and p['hw'] not in ('service',):
            xs, ys = zip(*[P(c) for c in g['coordinates']])
            if bbox and (max(xs) < bbox[0] or min(xs) > bbox[2] or max(ys) < bbox[1] or min(ys) > bbox[3]): continue
            w = {'motorway': 1.6, 'trunk': 1.3, 'primary': 1.1, 'secondary': 0.8, 'tertiary': 0.5}.get(p['hw'].replace('_link', ''), 0.3) * lw_scale
            a.plot(xs, ys, color='#9e9e9e' if p['arch'] != 'EXP' else '#6d4c41', lw=w, zorder=2, solid_capstyle='round')
draw_base(ax)
ext = next(f for f in PL if f['properties']['layer'] == 'extent'); xs, ys = zip(*[P(c) for c in ext['geometry']['coordinates'][0]])
ax.plot(xs, ys, color='#444', lw=0.8, zorder=3)
for f in IC:
    p = f['properties']; g = f['geometry']
    if p['layer'] in ('approach',):
        xs, ys = zip(*[P(c) for c in g['coordinates']]); ax.plot(xs, ys, color='#ef9a9a' if p['kind'] == 'embankment' else '#90caf9', lw=1.6, zorder=4)
    elif p['layer'] in ('deck', 'ramp', 'underpass') and p.get('ic'):
        xs, ys = zip(*[P(c) for c in g['coordinates']])
        col = '#d32f2f' if p['layer'] == 'deck' else ('#1565c0' if p['layer'] == 'underpass' else '#ef6c00')
        if p['hw'].startswith('rail'): col = '#37474f'
        ax.plot(xs, ys, color=col, lw=1.8 if p['layer'] != 'ramp' else 1.0, zorder=5)
for f in IC:
    p = f['properties']
    if p['layer'] != 'ic' or not p['in_extent']: continue
    c = cat(p['id']); col = CAT.get(c, ('#000', ''))[0]
    x, y = P(p['wgs84'])
    if c == 'CH': ax.scatter([x], [y], s=10, marker='o', facecolors='none', edgecolors=col, lw=0.8, zorder=6); continue
    if c in ('WB',): ax.scatter([x], [y], s=8, c=col, zorder=6); continue
    ax.scatter([x], [y], s=34 if c == 'IC' else 18, marker='s' if c == 'IC' else 'D', c=col, edgecolors='white', lw=0.5, zorder=7)
    if c in ('IC', 'FB', 'MO', 'RV', 'RR'):
        lab = p['id'] if c != 'IC' else p['id'] + ' ' + p['name'].split('（')[0]
        ax.text(x + 120, y + 60, lab, fontsize=6.6 if c == 'IC' else 5.6, color=col, zorder=8, bbox=dict(boxstyle='round,pad=0.1', fc='white', ec='none', alpha=0.7))
x0, y0, x1, y1 = min(xs), min(ys), max(xs), max(ys)
ax.set_xlim(-6300, 9050); ax.set_ylim(-5300, 12500); ax.set_aspect('equal'); ax.set_xticks([]); ax.set_yticks([])
ax.set_title('运城·全城立体交叉（立交 / 跨线桥 / 下穿 / 铁路高架）草案 — city-masterplan 2026-12-08', fontsize=11)
# insets coloured by zrel
norm = colors.TwoSlopeNorm(vmin=-6, vcenter=0, vmax=14); cmap = matplotlib.colormaps['RdYlBu_r']
INS = [('IC04 学苑桥 + IC18 迎太路下穿', (1790, -4150), 800), ('IC07 栖凤桥 + IC08 圣惠桥', (-1450, -300), 700), ('IC01 运城北互通（喇叭形）', (-2650, -8700), 750)]
for i, (title, (cx, cz), r) in enumerate(INS):
    a = fig.add_axes([0.64, 0.68 - i * 0.31 + 0.0, 0.34, 0.29])
    bb = (cx - r, -cz - r, cx + r, -cz + r)
    draw_base(a, bbox=bb, lw_scale=2.2)
    for f in IC:
        p = f['properties']; g = f['geometry']
        if g['type'] != 'LineString' or 'zprof' not in p: continue
        pts = [P(c) for c in g['coordinates']]
        if all(not (bb[0] <= x <= bb[2] and bb[1] <= y <= bb[3]) for x, y in pts): continue
        # colour each vertex by interpolating zprof along the polyline (s from the first vertex of this geometry)
        zp = p['zprof']; s = [0.0]
        for (xa, ya), (xb, yb) in zip(pts, pts[1:]): s.append(s[-1] + math.hypot(xb - xa, yb - ya))
        off = 0.0 if p['layer'] != 'approach' else None
        if off is None:   # approach geometry is clipped: map by nearest stations via its own zmax/zmin colour
            col = cmap(norm(p['zmax'] if p['kind'] == 'embankment' else p['zmin'])); a.plot([q[0] for q in pts], [q[1] for q in pts], color=col, lw=2.0, zorder=4); continue
        def zat(sv):
            for (s0, z0), (s1, z1) in zip(zp, zp[1:]):
                if s0 <= sv <= s1: return z0 + (z1 - z0) * (sv - s0) / max(1e-6, s1 - s0)
            return zp[-1][1]
        for j in range(len(pts) - 1):
            sm = (s[j] + s[j + 1]) / 2
            a.plot([pts[j][0], pts[j + 1][0]], [pts[j][1], pts[j + 1][1]], color=cmap(norm(zat(sm))), lw=3.0 if p['layer'] in ('deck', 'underpass') else 2.0, zorder=5, solid_capstyle='round')
    for f in IC:
        p = f['properties']
        if p['layer'] == 'pier':
            x, y = P(f['geometry']['coordinates'])
            if bb[0] <= x <= bb[2] and bb[1] <= y <= bb[3]: a.scatter([x], [y], s=4, c='#212121', zorder=6, linewidths=0)
    a.set_xlim(bb[0], bb[2]); a.set_ylim(bb[1], bb[3]); a.set_aspect('equal'); a.set_xticks([]); a.set_yticks([])
    a.set_title(title + '（颜色 = 求解 zrel m，点 = 桥墩【估】）', fontsize=8)
cax = fig.add_axes([0.66, 0.045, 0.30, 0.012])
cb = fig.colorbar(cm.ScalarMappable(norm=norm, cmap=cmap), cax=cax, orientation='horizontal'); cb.set_label('zrel：相对地面高度 m（负 = 下穿 U 槽，正 = 桥面 / 引道）', fontsize=8)
# legend + counts
lg = fig.add_axes([0.02, 0.06, 0.60, 0.22]); lg.axis('off')
H = [Patch(fc=v[0], label=v[1]) for v in CAT.values()] + [Line2D([], [], color='#d32f2f', lw=2, label='桥面 deck'), Line2D([], [], color='#ef6c00', lw=1.2, label='匝道 ramp'),
     Line2D([], [], color='#1565c0', lw=2, label='下穿 underpass'), Line2D([], [], color='#ef9a9a', lw=2, label='引道填方（求解）'), Line2D([], [], color='#90caf9', lw=2, label='下穿引道 U 槽（求解）'),
     Line2D([], [], color='#6d4c41', lw=1.6, label='EXP 封闭高速（仅绕城 S5902）'), Line2D([], [], color='#9e9e9e', lw=1.2, label='开放式城市道路（其余全部）')]
lg.legend(handles=H, loc='upper left', ncol=2, fontsize=7.6, frameon=False)
import collections
cnt = collections.Counter(cat(r['id']) for r in TB.values() if r['in_extent'])
txt = ('范围内：命名立交/跨线/下穿 IC %d（含在建 1 未画）· 绕城分离式 MO %d · 南同蒲跨路下穿 RR %d · 人行天桥 FB %d（另 6 座官方命名无 OSM 位置）· 铁路高架 RV %d · 跨河/渠小桥 WB %d · 平交渠化 CH %d\n'
       '数据：OSM API 2026-12-03（ODbL）bridge/tunnel/layer/*_link；名称：运城市政府 2022-05-16 18 座桥梁命名、维基 S5902 互通表、运城文明网等（RESEARCH §I）。\n'
       'zrel 为求解估计：净空 4.5 m（路）/ 6.6 m（电气化铁路）+ 梁高 1.6 m，纵坡 4 %%（匝道 5 %%），桥内不低于 3 m —— 全部【估】，未测量。') % (
       cnt['IC'], cnt['MO'], cnt['RR'], cnt['FB'], cnt['RV'], cnt['WB'], cnt['CH'])
lg.text(0.0, 0.30, txt, fontsize=7.2, va='bottom', wrap=True)
out = os.path.join(HERE, 'interchange_map.png')
fig.savefig(out, dpi=110)
im = Image.open(out).convert('RGB'); im = im.quantize(colors=128, method=Image.MEDIANCUT).convert('RGB') if os.path.getsize(out) > 1.5e6 else im
im.save(out, optimize=True)
print(out, os.path.getsize(out), im.size)
