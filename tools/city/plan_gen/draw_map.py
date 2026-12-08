# draws plan_map.png from build_plan.py's pickle (/tmp/cmp-src/plan.pkl). North up (−z up), x east, metres from 钟楼.
import pickle, os
import matplotlib; matplotlib.use('Agg')
import matplotlib.pyplot as plt
from matplotlib import font_manager
from matplotlib.patches import Patch, Rectangle
from matplotlib.lines import Line2D
from shapely.geometry import Polygon, MultiPolygon
from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
FONT = os.path.join(HERE, '..', 'det-bldg-1', 'font', 'NotoSansSC.otf')
font_manager.fontManager.addfont(FONT); fp = font_manager.FontProperties(fname=FONT)
plt.rcParams['font.family'] = fp.get_name()
D = pickle.load(open('/tmp/cmp-src/plan.pkl', 'rb'))
COL = {'OLD': ('#b5523b', '老城/传统商业街'), 'COM': ('#e0712c', '商业/商务'), 'RES': ('#f2c94c', '住宅小区'),
       'VIL': ('#c9a27e', '城中村/村庄'), 'IND': ('#8e7cc3', '工业/仓储'), 'CIV': ('#5b8def', '学校/医院/机关'),
       'PARK': ('#4caf50', '公园/广场'), 'GRN': ('#9ccc65', '防护绿地/林地'), 'FARM': ('#e6eecb', '农田条田'),
       'SALT': ('#b8e0ea', '盐湖/盐池'), 'WATER': ('#4fa3d9', '水面'), 'AIR': ('#bdbdbd', '机场'), 'TRN': ('#8d8d8d', '铁路用地'),
       'RDR': ('#d9d9d9', '道路用地(中央带等)'), 'OPEN': ('#f4efe6', '空地/待建')}
RW = {'motorway': (2.6, '#7a1f1f'), 'trunk': (2.2, '#b33a3a'), 'primary': (1.8, '#d9534f'), 'secondary': (1.2, '#e8913a'),
      'tertiary': (0.8, '#7f7f7f'), 'unclassified': (0.45, '#9a9a9a'), 'residential': (0.4, '#a5a5a5'), 'living_street': (0.35, '#b0b0b0'),
      'pedestrian': (0.6, '#6a8f3a'), 'service': (0.0, '#ccc')}
x0, z0, x1, z1 = D['ext']
fig = plt.figure(figsize=(11.5, 13.6), dpi=130)
ax = fig.add_axes([0.03, 0.15, 0.94, 0.80])
def poly(g, fc, ec='none', lw=0, z=1, a=1.0):
    gs = g.geoms if isinstance(g, MultiPolygon) else [g]
    for p in gs:
        if not isinstance(p, Polygon) or p.is_empty: continue
        xs, zs = p.exterior.xy; ax.fill(xs, [-v for v in zs], fc=fc, ec=ec, lw=lw, zorder=z, alpha=a)
for lu, g in D['blocks']: poly(g, COL[lu][0], ec='white', lw=0.15, z=1)
for c, g in D['parcels']: poly(g, COL[c][0], ec='white', lw=0.2, z=2)
for b, arch, nm, g in sorted(D['roads'], key=lambda r: ['service', 'living_street', 'residential', 'unclassified', 'pedestrian', 'tertiary', 'secondary', 'primary', 'trunk', 'motorway'].index(r[0])):
    w, c = RW[b]
    if w <= 0: continue
    xs, zs = g.xy; ax.plot(xs, [-v for v in zs], color=c, lw=w, zorder=3, solid_capstyle='round')
for g in D['rails']:
    xs, zs = g.xy; ax.plot(xs, [-v for v in zs], color='#333', lw=0.9, ls=(0, (3, 2)), zorder=4)
sx = [p[0] for p in D['sig']]; sz = [-p[1] for p in D['sig']]
ax.scatter(sx, sz, s=5, c='#111', zorder=5, linewidths=0)
for aid, nm, g, st in D['areas']:
    xs, zs = g.exterior.xy
    cc = {'P1': '#e0218a', 'N0': '#1a237e', 'L0': '#00838f'}.get(aid, '#6a1b9a')
    ax.plot(xs, [-v for v in zs], color=cc, lw=1.6 if aid in ('P1', 'N0', 'L0') else 0.9, ls='-' if aid == 'P1' else ('--' if aid in ('N0', 'L0') else ':'), zorder=6)
    ax.text(g.bounds[0] + 60, -g.bounds[1] - 60, {'P1': 'P1 试点', 'N0': 'N0 北区手工世界', 'L0': 'L0 盐湖手工带'}.get(aid, aid), fontsize=8.5 if aid in ('P1', 'N0', 'L0') else 7.5,
            color=cc, va='top', zorder=7, fontweight='bold')
SHOW = {'w295324744': '涑水园', 'LM01': '钟楼', 'LM02': '鼓楼', 'w1327197900': '池神庙', 'w514262736': '运城博物馆', 'n2997721596': '运城站',
        'n9513113927': '运城北站', 'w222283805': '盐湖机场', 'w255803272': '南风广场', 'w376498938': '人民公园', 'w648620936': '禹都公园',
        'w1576934667': '七彩盐湖', 'SL04': '观景台', 'w516653665': '万达广场', 'w1225765994': '尧梦湖公园'}
OFF = {'LM02': (60, 90), 'SL04': (-80, 120), 'w1576934667': (80, -60), 'w1327197900': (60, 140)}
for lm in D['lm']:
    if lm[2] is None or lm[0] not in SHOW: continue
    ax.scatter([lm[2]], [-lm[3]], marker='*', s=70, c='#c62828', edgecolors='white', linewidths=0.5, zorder=8)
    dx, dz = OFF.get(lm[0], (70, 40))
    ax.text(lm[2] + dx, -lm[3] + dz, SHOW[lm[0]], fontsize=7.5, color='#3b0a0a', zorder=9,
            bbox=dict(boxstyle='round,pad=0.15', fc='white', ec='none', alpha=0.75))
# a few road names (longest named secondary+)
done = set()
for b, arch, nm, g in sorted(D['roads'], key=lambda r: -r[3].length):
    if not nm or nm in done or b not in ('trunk', 'primary', 'secondary', 'motorway') or g.length < 900: continue
    if len(done) >= 26: break
    p = g.interpolate(0.5, normalized=True)
    if not (x0 + 300 < p.x < x1 - 300 and z0 + 300 < p.y < z1 - 300): continue
    done.add(nm); ax.text(p.x, -p.y, nm, fontsize=6.3, color='#5a1a00', zorder=7, ha='center', va='center',
                          bbox=dict(boxstyle='round,pad=0.1', fc='#fff7e6', ec='none', alpha=0.8))
ax.set_xlim(x0, x1); ax.set_ylim(-z1, -z0); ax.set_aspect('equal')
ax.set_xticks(range(-6000, 9001, 2000)); ax.set_yticks(range(-4000, 12001, 2000))
ax.tick_params(labelsize=7); ax.set_xlabel('x 东 (m，原点 钟楼 110.99099E 35.01529N)', fontsize=8); ax.set_ylabel('北 = −z (m)', fontsize=8)
ax.grid(color='#999', lw=0.3, alpha=0.4)
# scale bar + north arrow
ax.add_patch(Rectangle((x0 + 400, -z1 + 400), 2000, 90, fc='black', zorder=10)); ax.text(x0 + 1400, -z1 + 560, '2 km', ha='center', fontsize=8, zorder=10)
ax.annotate('N', xy=(x1 - 500, -z0 - 300), xytext=(x1 - 500, -z0 - 1100), ha='center', fontsize=11, fontweight='bold',
            arrowprops=dict(arrowstyle='-|>', lw=1.5, color='black'), zorder=10)
fig.text(0.03, 0.965, '网上运城 · 全城位置规划草图（city-masterplan 草案，2026-12-08）', fontsize=14, fontweight='bold')
fig.text(0.03, 0.952, '地块 = OSM 路网围合面（不含 service），公园/学校医院叠加 OSM 实际地块，用地按 OSM landuse + CMAB 功能 + 建筑形态 + WorldCover 判定，大部分为【估】；铁路虚线；黑点 = OSM 信号灯 145 个', fontsize=7.8, color='#444')
h = [Patch(fc=COL[k][0], ec='#888', lw=0.3, label=COL[k][1]) for k in ['OLD', 'COM', 'RES', 'VIL', 'IND', 'CIV', 'PARK', 'GRN', 'FARM', 'SALT', 'WATER', 'AIR', 'TRN', 'RDR', 'OPEN']]
h2 = [Line2D([0], [0], color=RW[k][1], lw=RW[k][0] * 1.4, label=l) for k, l in [('motorway', '高速 motorway'), ('trunk', '国道/快速 trunk'), ('primary', '主干 primary'), ('secondary', '次干 secondary'), ('tertiary', '支路 tertiary'), ('residential', '街坊路')]]
h2 += [Line2D([0], [0], color='#6a1b9a', lw=1, ls=':', label='P2–P8 分期区【估】'), Line2D([0], [0], color='#333', lw=1, ls=(0, (3, 2)), label='铁路'), Line2D([0], [0], marker='o', color='w', markerfacecolor='#111', markersize=4, label='信号灯'),
       Line2D([0], [0], marker='*', color='w', markerfacecolor='#c62828', markersize=9, label='地标')]
fig.legend(handles=h, loc='lower left', bbox_to_anchor=(0.03, 0.01), ncol=5, fontsize=8, title='用地 / 片区', title_fontsize=9, frameon=False)
fig.legend(handles=h2, loc='lower right', bbox_to_anchor=(0.985, 0.01), ncol=2, fontsize=8, title='道路 / 点', title_fontsize=9, frameon=False)
out = os.path.join(HERE, 'plan_map.png')
fig.savefig(out, dpi=130); plt.close(fig)
im = Image.open(out).convert('RGB').quantize(colors=128, method=Image.Quantize.MEDIANCUT, dither=Image.Dither.NONE)
im.save(out, optimize=True)
print(out, os.path.getsize(out), Image.open(out).size)
