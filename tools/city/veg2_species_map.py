#!/usr/bin/env python3
"""veg-integrate · veg2_species_map: which of our species stands on each vegetation slot of the city (?veg2, ?v2map).

Build input only (python3 + shapely + numpy + pillow); output app/public/data/veg2_species_map.json, read by
cityassembler.js (master_plan street pits) and city.js (tile tree points). Re-run when data/plan/plan.geojson or
master_plan_pack.json change:  python3 tools/city/veg2_species_map.py

Rules (sources: work/veg-placement/PLACEMENT_PLAN.md §3 — 运城晚报 / 智新云 / 运城市政府 reports quoted there):
  street pits (master_plan_pack `t`, species from plan_city_master: ART→国槐, COL→白蜡, LOC→大叶女贞, N0 OLD→法桐) are kept,
  except
   1. 法桐 on the old plane-tree streets: 河东东/西街 west of x 3900 m (人民路→学苑路, 1988 213 株; the 8 km eastern extension keeps
      its plan species), 潞村街, 人民南路, 工农东/西街 (1978–83), 老运临路
   2. 银杏 on 人民北路 and 圣惠路 (圣惠路→西高速口 "1 万余棵银杏和金枝槐")
   3. 国槐 forced on 解放路 / 解放北路 / 红旗东西街 (国槐 streets) and 滨湖大道
   0. no tree when the pit lies inside rendered water (DROP = 255)
   4. 垂柳 when the pit is on land within 15 m of rendered water (tools/city/veg2_water_mask.mjs; plan WATER zones only as fallback)
      (涑水河两岸、禹都公园湖边、盐湖堤埝)
   5. inside a PARK zone / parcel: 银杏 / 国槐 alternating (park drives)
  tile tree points (city.js; no species in the tiles) are classed by a 20 m raster:
   1 PARK  → 银杏 40 % / 雪松 20 % / 国槐     2 CIV (school / hospital / government) → 雪松 30 % / 国槐
   3 RES (小区) → 大叶女贞 30 % / 白蜡 15 % / 国槐     0 elsewhere → 国槐 (as before)
  water first, from the 5 m `wgrid`: inside rendered water → no tree; on land ≤ 15 m from it → 垂柳
  topiary: one red-tip-photinia / golden-privet ball cluster per 平交渠化 island (plan `ic`, 19) — 舜帝街×安邑西路 渠化岛 组团.
"""
import json, math, os, sys, zlib, base64
import numpy as np
from shapely.geometry import shape, Point, LineString
import warnings; warnings.filterwarnings('ignore', category=DeprecationWarning)
from shapely.ops import transform, unary_union
from shapely.strtree import STRtree
from PIL import Image, ImageDraw

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
LON0, LAT0 = 110.99099, 35.01529
MX = math.cos(math.radians(LAT0)) * 111320.0
MY = 110574.0 + (111694.0 - 110574.0) * math.sin(math.radians(LAT0)) ** 2
_xz = lambda lon, lat, z=None: ((lon - LON0) * MX, -(lat - LAT0) * MY)

SPECIES = ['ve.guohuai', 've.fatong', 've.baila', 've.nvzhen_tree', 've.yinxing', 've.chuiliu', 've.xuesong']
GH, FT, BL, NZ, YX, CL, XS = range(7)
DROP = 255   # pit / tile point inside rendered water: no tree
FATONG = {'河东东街', '河东西街', '河东东街辅路', '河东西街辅路', '潞村街', '人民南路', '人民南路辅路', '工农东街', '工农西街', '工农街',
          '工农东街辅路', '工农西街辅路', '老运临路'}
YINXING = {'人民北路', '圣惠路'}
GUOHUAI = {'解放路', '解放北路', '解放北路辅路', '红旗东街', '红旗西街', '红旗东街辅路', '滨湖大道'}


def main():
    P = json.load(open(os.path.join(ROOT, 'data', 'plan', 'plan.geojson')))
    pack = json.load(open(os.path.join(ROOT, 'app', 'public', 'data', 'master_plan_pack.json')))
    assert pack['species'] == SPECIES[:4], pack['species']
    roads, polys = [], {'PARK': [], 'CIV': [], 'RES': [], 'WATER': []}
    ics = []
    for f in P['features']:
        p = f['properties']; L = p.get('layer')
        if L == 'road' and p.get('name'):
            g = transform(_xz, shape(f['geometry']))
            roads.append((g, p['name'], (p.get('w_cw') or 7) / 2 + (p.get('w_walk') or 3) + 6))
        elif L in ('zone', 'parcel') and p.get('lu') in polys:
            g = transform(_xz, shape(f['geometry'])).buffer(0)
            if not g.is_empty: polys[p['lu']].append(g)
        elif L == 'ic' and '平交渠化' in (p.get('type') or ''):
            ics.append((p['id'], transform(_xz, shape(f['geometry']))))
    U = {k: unary_union(v) if v else None for k, v in polys.items()}
    water = U['WATER']
    # rendered water (tools/city/veg2_water_mask.mjs, city_p LOD0 city_water meshes, 5 m) beats the coarse plan WATER zones
    WM = None; mpath = os.path.join(ROOT, 'tools', 'city', 'veg2_water_mask.json')
    if os.path.exists(mpath):
        m = json.load(open(mpath)); W = np.frombuffer(zlib.decompress(base64.b64decode(m['data'])), dtype=np.uint8).reshape(m['nz'], m['nx']).astype(bool)
        band = W.copy(); H, Wd = W.shape
        for dy in range(-3, 4):   # 15 m Euclidean dilation (5 m cells, centre-to-centre ≤ 3 cells)
            for dx in range(-3, 4):
                if dx * dx + dy * dy > 9 or (dx == 0 and dy == 0): continue
                band[max(dy, 0):H + min(dy, 0), max(dx, 0):Wd + min(dx, 0)] |= W[max(-dy, 0):H + min(-dy, 0), max(-dx, 0):Wd + min(-dx, 0)]
        WM = {'m': m, 'W': W, 'E': band & ~W}
    def wcell(x, z):   # 0 land · 1 in rendered water · 2 land within 15 m of it
        if WM is None: return 0
        m = WM['m']; j, i = int((x - m['x0']) // m['cs']), int((z - m['z0']) // m['cs'])
        if not (0 <= i < m['nz'] and 0 <= j < m['nx']): return 0
        return 1 if WM['W'][i, j] else 2 if WM['E'][i, j] else 0
    weA = water.buffer(12).difference(water) if (water is not None and WM is None) else None   # fallback: plan zones
    weB = water.buffer(15).difference(water) if (water is not None and WM is None) else None
    rt = STRtree([g for g, _, _ in roads])

    def road_at(x, z):
        pt = Point(x, z); best = None
        for j in rt.query(pt.buffer(30)):
            g, nm, r = roads[j]; d = g.distance(pt)
            if d <= r and (best is None or d < best[0]): best = (d, nm)
        return best[1] if best else None

    def inside(G, x, z): return G is not None and G.contains(Point(x, z))

    # 1) street pits
    pits, cnt, tot = {}, {s: 0 for s in SPECIES}, 0
    rules = {'in_water_dropped': 0, 'fatong_street': 0, 'yinxing_street': 0, 'guohuai_street': 0, 'water_edge': 0, 'park': 0}
    for key, c in pack['cells'].items():
        T = c.get('t') or []; out = []
        for k in range(0, len(T) - 2, 3):
            x, z, sp = T[k] * 0.1, T[k + 1] * 0.1, T[k + 2] & 3; i = k // 3; ns = sp
            if z > 1350: continue      # cityassembler skips these (salt-lake strip owns them)
            tot += 1
            wc = wcell(x, z)
            if wc == 1: rules['in_water_dropped'] += 1; out += [i, DROP]; continue   # trees do not stand in the lake (cityassembler skips DROP)
            if wc == 2 or inside(weA, x, z): ns = CL; rules['water_edge'] += 1
            elif inside(U['PARK'], x, z): ns = YX if (i % 2 == 0) else GH; rules['park'] += 1
            else:
                nm = road_at(x, z)
                if nm in FATONG and not (nm.startswith('河东') and x > 3900): ns = FT; rules['fatong_street'] += 1   # 河东街 old section only (人民路→学苑路)
                elif nm in YINXING: ns = YX; rules['yinxing_street'] += 1
                elif nm in GUOHUAI: ns = GH; rules['guohuai_street'] += 1
            cnt[SPECIES[ns]] += 1
            if ns != sp: out += [i, ns]
        if out: pits[key] = out

    # 2) tile-tree class raster (20 m)
    x0, x1, z0, z1, cs = -5040.0, 7800.0, -11640.0, 4400.0, 20.0
    nx, nz = int(math.ceil((x1 - x0) / cs)), int(math.ceil((z1 - z0) / cs))
    img = Image.new('L', (nx, nz), 0); dr = ImageDraw.Draw(img)
    def draw(G, v):
        if G is None: return
        geoms = getattr(G, 'geoms', [G])
        for g in geoms:
            if g.geom_type != 'Polygon': continue
            ring = [((x - x0) / cs, (z - z0) / cs) for x, z in g.exterior.coords]
            if len(ring) >= 3: dr.polygon(ring, fill=v)
            for h in g.interiors:
                hr = [((x - x0) / cs, (z - z0) / cs) for x, z in h.coords]
                if len(hr) >= 3: dr.polygon(hr, fill=0)
    draw(U['RES'], 3); draw(U['CIV'], 2); draw(U['PARK'], 1)
    if WM is None: draw(weB, 4); draw(water, 5)
    A = np.asarray(img, dtype=np.uint8).copy()
    # water: no longer a 20 m class (too coarse — trees ended up standing in the 禹都 lake); the 5 m `wgrid` below decides
    # 0 land (→ 20 m class) · 1 in rendered water (→ no tree) · 2 land within 15 m of water (→ 垂柳)
    wgrid = None
    if WM is not None:
        m = WM['m']; G5 = WM['W'].astype(np.uint8); G5[WM['E']] = 2
        wgrid = {'x0': m['x0'], 'z0': m['z0'], 'cs': m['cs'], 'nx': m['nx'], 'nz': m['nz'], 'enc': 'zlib+base64 uint8 row-major',
                 'classes': {'0': 'land', '1': 'rendered water (no tree)', '2': 'land ≤15 m from water (垂柳)'},
                 'data': base64.b64encode(zlib.compress(G5.tobytes(), 9)).decode()}
    hist = {int(v): int((A == v).sum()) for v in np.unique(A)}
    grid = {'x0': x0, 'z0': z0, 'cs': cs, 'nx': nx, 'nz': nz, 'enc': 'zlib+base64 uint8 row-major',
            'classes': {'0': 'other → 国槐', '1': 'PARK', '2': 'CIV', '3': 'RES', '4': 'water edge (fallback only, no wgrid)', '5': 'water (fallback only)'},
            'data': base64.b64encode(zlib.compress(A.tobytes(), 9)).decode()}

    # 3) topiary balls on the 平交渠化 islands
    balls = []
    for icid, g in ics:
        c = g.representative_point(); balls.append([round(c.x, 1), round(c.y, 1), icid])

    out = {'v': 1, 'species': SPECIES, 'src': 'tools/city/veg2_species_map.py (data/plan/plan.geojson + master_plan_pack.json; PLACEMENT_PLAN §3)',
           'pits': pits, 'grid': grid, 'wgrid': wgrid, 'balls': balls,
           'stats': {'pits_total': tot, 'pits_by_species': cnt, 'rules': rules, 'pits_overridden': sum(len(v) // 2 for v in pits.values()),
                     'grid_cells_by_class': hist, 'balls': len(balls)}}
    dst = os.path.join(ROOT, 'app', 'public', 'data', 'veg2_species_map.json')
    json.dump(out, open(dst, 'w'), ensure_ascii=False, separators=(',', ':'))
    print(json.dumps(out['stats'], ensure_ascii=False, indent=1)); print(dst, os.path.getsize(dst), 'B')


if __name__ == '__main__':
    main()
