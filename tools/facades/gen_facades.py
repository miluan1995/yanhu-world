#!/usr/bin/env python3
"""r12: per-building facade assignment for the city blocks (app/public/data/buildings.json) and the salt-lake strip
(app/public/data/saltlake/buildings.json) → app/public/data/facades.json (aligned with each file's 'b' order).

Inputs are only the repo's own data (footprints, heights, named OSM roads in roads.json). The style rules and the
wall colours (sRGB hex, numbers only) come from the 豆包 F-group street photos, which stay local reference
(never in this repo). Rules (all 【估】 unless a footprint is matched by name in the REPORT table):
  floors = round(h / floor height of the style); style by height band × nearest named road × old-town core distance;
  shopfront = ground floor within reach of a primary/secondary/tertiary/named road; colour picked per building
  (deterministic hash) from the style's measured palette.
Writes also a per-building CSV next to --csv (local work file, not part of the app).
"""
import json, math, sys, csv, hashlib, os

ROOT = os.path.join(os.path.dirname(__file__), '..', '..')
D = os.path.join(ROOT, 'app', 'public', 'data')

# style id → (name, bay m, floor m, palette [(hex, source)], roof)
STY = {
  0: ('generic',  3.4, 3.0, [('#f2eee6', 'v0.12 tint')], 'flat grey'),
  1: ('tile90',   3.3, 2.9, [('#d1ccc6', '东城墙路/01'), ('#c1b79e', '南城墙街/01'), ('#bdb49c', '银湖街/01'), ('#cfcbc2', '滨湖佳苑/01 (lifted)')], 'flat, parapet'),
  2: ('greyren',  3.6, 3.0, [('#93908e', '银湖街/02'), ('#87878a', '解放路/05'), ('#a3a19c', '南城墙街/02 【估】')], 'flat, parapet'),
  3: ('pink',     3.3, 2.9, [('#bd8d81', '葡萄园街/02'), ('#c9a08f', '葡萄园街/02 lifted')], 'flat'),
  4: ('highrise', 3.6, 2.9, [('#a4948b', '红旗街/01 R'), ('#c8b48e', '红旗街/01 L 【估】'), ('#b3a79a', '楠枫华庭/03 lifted'), ('#d8cfc0', '中银大道/02 【估】')], 'flat, stair/lift box'),
  5: ('oldshop',  3.6, 3.4, [('#b59063', '府东街/01'), ('#9a8a78', '凤凰南路/02 lifted'), ('#a89a86', '老西街/01 【估】')], 'flat or tile'),
  6: ('lane',     4.0, 0.0, [('#8a7a62', '老城巷弄/01 【估】 (lit brick)'), ('#7f7a72', '老东街/01 grey brick')], 'grey tile'),
  7: ('comm',     4.0, 4.0, [('#c9ccce', '河东街/01'), ('#b9bcbe', '解放路/04 【估】')], 'flat'),
}

def H(s, k=0):
    return int(hashlib.md5(f'{s}:{k}'.encode()).hexdigest()[:8], 16) / 0xffffffff

def seg_d(px, pz, a, b):
    ax, az = a; bx, bz = b; dx, dz = bx - ax, bz - az; L2 = dx * dx + dz * dz or 1e-9
    t = max(0.0, min(1.0, ((px - ax) * dx + (pz - az) * dz) / L2))
    return math.hypot(px - ax - t * dx, pz - az - t * dz)

def main():
    roads = json.load(open(os.path.join(D, 'roads.json')))
    segs = []
    for r in roads:
        if r['c'] in ('footway', 'path', 'steps', 'service'): continue
        for a, b in zip(r['p'], r['p'][1:]): segs.append((a, b, r))
    # coarse grid for the road segments
    G = 100; grid = {}
    for s in segs:
        (ax, az), (bx, bz), _ = s
        for gx in range(int(min(ax, bx) // G) - 1, int(max(ax, bx) // G) + 2):
            for gz in range(int(min(az, bz) // G) - 1, int(max(az, bz) // G) + 2):
                grid.setdefault((gx, gz), []).append(s)
    def nearest(x, z):
        best = (1e9, None)
        for s in grid.get((int(x // G), int(z // G)), []):
            d = seg_d(x, z, s[0], s[1]) - s[2]['w'] / 2
            if d < best[0]: best = (d, s[2])
        return best

    out = {'v': 1, 'styles': {k: {'name': v[0], 'bay': v[1], 'floor': v[2]} for k, v in STY.items()}}
    rows = []
    for which, path in (('city', 'buildings.json'), ('strip', os.path.join('saltlake', 'buildings.json'))):
        B = json.load(open(os.path.join(D, path)))['b']
        S, SH, C = [], [], []
        for i, b in enumerate(B):
            p = b['p']; n = len(p); h = b['h']; bid = b.get('id', f'S{i:03d}')
            cx = sum(q[0] for q in p) / n; cz = sum(q[1] for q in p) / n
            area = abs(sum(p[k][0] * p[(k + 1) % n][1] - p[(k + 1) % n][0] * p[k][1] for k in range(n))) / 2
            d, road = (1e9, None)
            if which == 'city':                  # nearest road to any footprint corner (centroids of deep blocks sit far back)
                for q in p + [[cx, cz]]:
                    dd, rr = nearest(q[0], q[1])
                    if dd < d: d, road = dd, rr
            name = (road or {}).get('n') or ''
            cls = (road or {}).get('c') or ''
            core = math.hypot(cx, cz)            # metres from 钟楼 (origin)
            u = H(bid)
            if b.get('f') == 'zl13': s = 0       # 钟楼小区 keeps its own whole-height facade
            elif which == 'strip':
                s = 6 if h < 5.0 else (1 if h < 12 else 2) if area < 1500 else 7
            elif h < 4.6: s = 6
            elif h < 8.2:                         # 1–2 storeys
                s = 5 if (core < 1000 or '凤凰' in name or '阜巷' in name) else 1
            elif h < 22:                          # 3–7 storeys
                if area > 2500 and ('河东东街' in name or '解放路' in name or '红旗' in name) and d < 30: s = 7
                elif core < 700 and h < 11 and d < 25: s = 5
                else: s = 2 if u < 0.30 else (3 if u < 0.42 else 1)
            else:
                s = 7 if (area > 4000 and h < 40 and d < 30 and ('河东东街' in name or '解放路' in name)) else 4
            st = STY[s]
            shop = 1 if (s in (5, 7)) or (s in (1, 2, 3, 4) and road is not None and d < 8 and cls in ('primary', 'secondary', 'tertiary', 'trunk', 'residential', 'unclassified', 'gujie', 'pedestrian')) else 0
            pal = st[3]; ci = int(H(bid, 1) * len(pal)) % len(pal)
            S.append(s); SH.append(shop); C.append(pal[ci][0])
            fl = 1 if s == 6 else max(1, round(h / st[2]))
            rows.append([which, bid, name or ('—' if which == 'city' else '盐湖北岸'), fl, round(h, 1), st[1], pal[ci][0], st[4], 'y' if shop else 'n',
                         f'style {st[0]} ← {pal[ci][1]}', 'rule 【估】' if s else 'unchanged'])
        out[which] = {'s': ''.join(map(str, S)), 'shop': ''.join(map(str, SH)), 'c': C, 'n': len(B)}
    json.dump(out, open(os.path.join(D, 'facades.json'), 'w'), separators=(',', ':'), ensure_ascii=False)
    if len(sys.argv) > 2 and sys.argv[1] == '--csv':
        with open(sys.argv[2], 'w', newline='') as f:
            w = csv.writer(f); w.writerow(['set', 'name', 'street', 'floors', 'height_m', 'bay_m', 'wall_hex', 'roof', 'shopfront', 'source', 'confidence'])
            w.writerows(rows)
    import collections
    for which in ('city', 'strip'):
        print(which, collections.Counter(out[which]['s']), 'shops', out[which]['shop'].count('1'))

if __name__ == '__main__':
    main()
