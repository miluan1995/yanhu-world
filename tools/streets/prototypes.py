#!/usr/bin/env python3
"""prototypes.py - street archetypes from the data, and the block definitions that follow.

Why: the 1:1 street-by-street work is still done one hand-written block at a time.
tools/streets/<BLOCK>.json is written by hand (ids + centreline), the Blender pipeline builds one
block per CI run, and the per-building values are estimated and then overridden by a Muse reply
per block. The per-building part is already data (facades.json city = style/shop/colour per
building, bldg_floors.json = floors per building), but the STREET-level part - what kind of street
this is, what its cross-section and frontage rules are - is re-decided by hand every time.

This derives the street level from the same data:
  * every OSM way in app/public/data/roads.json gets measured attributes (class, width, length,
    name, oneway, bridge) and its frontage (the buildings along it, with their facade style mix,
    shop ratio and height band);
  * those attributes map onto a small set of archetypes. The archetype carries the parameter slots
    the block generator needs (carriageway / walk / median / kerb, frontage radius, shop row,
    furniture spacing), the per-building data fills the rest;
  * the frontage radius also produces the block definition itself - the ids + centreline that
    tools/streets/<BLOCK>.json needs - so a new street is a data write, not a hand-authored file.

Usage
  python3 tools/streets/prototypes.py                      # the archetype table + coverage
  python3 tools/streets/prototypes.py --json               # the same, machine-readable
  python3 tools/streets/prototypes.py --emit-blocks DIR     # <BLOCK>.json for every street
  python3 tools/streets/prototypes.py --check F1            # overlap with the hand-written F1 block

Every number below is measured from the committed data; the parameter slots marked 【估】 are the
defaults the archetypes carry and are meant to be overridden by a reference photo (local corpus,
never committed) the same way gen_block.py's 【估】 values are.
"""
import json, math, os, sys
from collections import Counter, defaultdict

ROOT = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..'))
DATA = os.path.join(ROOT, 'app', 'public', 'data')

# ---------------------------------------------------------------- archetypes
# rule order matters: the first match wins. 'classes' = the OSM highway class; the width band
# only picks the cross-section numbers, never the archetype.
ARCHETYPES = [
    dict(id='A1', name='lane', cn='巷弄 / 步道',
         classes=['footway', 'path', 'steps'], max_width=1e9,
         frontage_radius=25,
         params=dict(carriageway=0.0, walk=0.0, kerb=False, median='none', shop_row=False,
                     trees='no', lamps_m=15, bollards=False, guardrail=False)),
    dict(id='A2', name='pedestrian', cn='步行街',
         classes=['pedestrian'], max_width=1e9,
         frontage_radius=25,
         params=dict(carriageway=0.0, walk=6.0, kerb=False, median='none', shop_row=True,
                     trees='yes', lamps_m=20, bollards=False, guardrail=False)),
    dict(id='A3', name='local', cn='支路 / 生活街',
         classes=['residential', 'unclassified', 'service', 'secondary_link'], max_width=1e9,
         frontage_radius=45,
         params=dict(carriageway=6.5, walk=3.0, kerb=True, median='none', shop_row='partial',
                     trees='yes', lamps_m=35, bollards=True, guardrail=False)),
    dict(id='A4', name='tertiary', cn='次支路',
         classes=['tertiary'], max_width=1e9,
         frontage_radius=45,
         params=dict(carriageway=10.0, walk=3.0, kerb=True, median='none', shop_row=True,
                     trees='yes', lamps_m=35, bollards=True, guardrail=False)),
    dict(id='A5', name='secondary', cn='次干路',
         classes=['secondary'], max_width=1e9,
         frontage_radius=40,
         params=dict(carriageway=14.0, walk=3.5, kerb=True, median='none', shop_row=True,
                     trees='yes', lamps_m=35, bollards=True, guardrail=True)),
    dict(id='A6', name='primary', cn='主干路',
         classes=['primary'], max_width=1e9,
         frontage_radius=40,
         params=dict(carriageway=18.0, walk=4.0, kerb=True, median='half', shop_row=True,
                     trees='yes', lamps_m=35, bollards=False, guardrail=True)),
    dict(id='A7', name='arterial', cn='快速路 / 环路',
         classes=['trunk'], max_width=1e9,
         frontage_radius=30,
         params=dict(carriageway=24.0, walk=3.0, kerb=True, median='full', shop_row=False,
                     trees='yes', lamps_m=45, bollards=False, guardrail=True)),
]
BY_CLASS = {c: a['id'] for a in ARCHETYPES for c in a['classes']}
A_BY_ID = {a['id']: a for a in ARCHETYPES}

# named streets that are their own case (a named street in this city is a design decision, not a
# class). 【估】 - the photo decides the final numbers.
NAME_OVERRIDE = {
    'gujie': ('A8', '古城街'),
    '滨湖大道': ('A7', '滨湖大道'),
    '人民南路': ('A6', '人民南路'),
    '中银南路': ('A6', '中银南路'),
    '解放路': ('A5', '解放路'),
    '红旗西街': ('A5', '红旗西街'),
    '红旗东街': ('A5', '红旗东街'),
}
A8 = dict(id='A8', name='special', cn='特别街（逐街定案）',
           classes=[], max_width=1e9, frontage_radius=45,
           params=dict(carriageway=12.0, walk=3.0, kerb=True, median='none', shop_row=True,
                       trees='yes', lamps_m=35, bollards=True, guardrail=False))
A_BY_ID['A8'] = A8
ARCHETYPES.append(A8)

# ---------------------------------------------------------------- geometry helpers
def plen(poly):
    return sum(math.hypot(poly[i + 1][0] - poly[i][0], poly[i + 1][1] - poly[i][1])
               for i in range(len(poly) - 1))


def seg_dist(px, pz, ax, az, bx, bz):
    dx, dy = bx - ax, bz - az
    L = dx * dx + dy * dy
    t = 0.0 if L <= 0 else max(0.0, min(1.0, ((px - ax) * dx + (pz - az) * dy) / L))
    return math.hypot(px - (ax + t * dx), pz - (az + t * dy))


def bbox(poly):
    xs = [p[0] for p in poly]
    zs = [p[1] for p in poly]
    return min(xs), min(zs), max(xs), max(zs)


def bbox_dist(b1, b2):
    dx = max(b1[0] - b2[2], b2[0] - b1[2], 0.0)
    dz = max(b1[1] - b2[3], b2[1] - b1[3], 0.0)
    return math.hypot(dx, dz)


def centroid(poly):
    return (sum(p[0] for p in poly) / len(poly), sum(p[1] for p in poly) / len(poly))


def line_dist(pt, line):
    best = 1e9
    for i in range(len(line) - 1):
        d = seg_dist(pt[0], pt[1], line[i][0], line[i][1], line[i + 1][0], line[i + 1][1])
        if d < best:
            best = d
    return best


# ---------------------------------------------------------------- load
def load():
    roads = json.load(open(os.path.join(DATA, 'roads.json'), encoding='utf-8'))
    bld = json.load(open(os.path.join(DATA, 'buildings.json'), encoding='utf-8'))
    fac = json.load(open(os.path.join(DATA, 'facades.json'), encoding='utf-8'))
    floors = json.load(open(os.path.join(DATA, 'bldg_floors.json'), encoding='utf-8')).get('b', {})
    return roads, bld['b'], fac['city'], fac['styles'], floors


def dominant_class(ways):
    """A street's class is the one it carries the most length (a name can span several classes:
    解放路 is 14 ways, 禹都东街 mixes trunk with its links)."""
    by = defaultdict(float)
    for w in ways:
        by[w.get('c')] += plen(w['p'])
    return max(by.items(), key=lambda kv: kv[1])[0]


def archetype_for(way):
    name = way.get('n') or ''
    if name in NAME_OVERRIDE:
        return NAME_OVERRIDE[name][0]
    for base in name.replace('辅路', ''):
        if base in NAME_OVERRIDE:
            return NAME_OVERRIDE[base][0]
    c = way.get('c')
    if c == 'gujie':
        return 'A8'
    return BY_CLASS.get(c, 'A3')


def streets(roads, buildings, city):
    """Group the ways into streets (same name = one street) and measure each one."""
    bb = [bbox(b['p']) for b in buildings]
    cc = [centroid(b['p']) for b in buildings]
    groups = defaultdict(list)
    for w in roads:
        groups[w.get('n') or ('way:' + w['id'].split('/')[-1])].append(w)
    out = []
    for name, ways in groups.items():
        lines = [w['p'] for w in ways]
        lb = bbox([p for line in lines for p in line])
        aid = archetype_for(dict(ways[0], c=dominant_class(ways)))
        radius = A_BY_ID[aid]['frontage_radius']
        ids, styles, shops, hs = [], [], [], []
        for i, b in enumerate(buildings):
            if bbox_dist(lb, bb[i]) > radius:
                continue
            d = min(line_dist(cc[i], line) for line in lines)
            if d > radius:
                continue
            ids.append(b['id'])
            ch = city['s'][i]
            if ch.isdigit():
                styles.append(int(ch))
            shops.append(1 if city['shop'][i] == '1' else 0)
            hs.append(b['h'])
        out.append(dict(
            name=name, ways=ways, lines=lines, archetype=aid,
            classes=Counter(w['c'] for w in ways), dom_class=dominant_class(ways),
            widths=[w['w'] for w in ways], length=round(sum(plen(w['p']) for w in ways)),
            named=bool(ways[0].get('n')),
            ids=ids, n_frontage=len(ids),
            styles=Counter(styles),
            shop_ratio=(sum(shops) / len(shops)) if shops else 0.0,
            h50=(sorted(hs)[len(hs) // 2]) if hs else 0.0,
            oneway=all(w.get('oneway') for w in ways),
            bridge=any(w.get('br') for w in ways),
        ))
    out.sort(key=lambda s: -s['length'])
    return out


def table(streets_):
    rows = []
    for a in ARCHETYPES:
        ss = [s for s in streets_ if s['archetype'] == a['id']]
        if not ss:
            continue
        touched = {i for s in ss for i in s['ids']}
        styles = Counter()
        for s in ss:
            styles.update(s['styles'])
        rows.append(dict(
            id=a['id'], name=a['name'], cn=a['cn'], streets=len(ss),
            named=sum(1 for s in ss if s['named']),
            ways=sum(len(s['ways']) for s in ss),
            km=round(sum(s['length'] for s in ss) / 1000.0, 1),
            buildings=len(touched),
            w_med=sorted(w for s in ss for w in s['widths'])[len([w for s in ss for w in s['widths']]) // 2],
            shop=round(sum(s['shop_ratio'] * s['n_frontage'] for s in ss) /
                       max(1, sum(s['n_frontage'] for s in ss)), 2),
            styles=dict(styles.most_common(4)),
            params=a['params'],
        ))
    return rows


def main():
    import argparse
    ap = argparse.ArgumentParser()
    ap.add_argument('--json', action='store_true')
    ap.add_argument('--emit-blocks', default='')
    ap.add_argument('--check', default='')
    x = ap.parse_args()

    roads, buildings, city, styles, floors = load()
    st = streets(roads, buildings, city)
    rows = table(st)
    touched = {i for s in st for i in s['ids']}

    if x.emit_blocks:
        out = x.emit_blocks
        os.makedirs(out, exist_ok=True)
        n = 0
        for s in st:
            if not s['ids']:
                continue
            blk = s['name'].replace('/', '_').replace(':', '_') or 'way'
            spec = dict(block=blk, name=s['name'],
                        osm_names=sorted({w.get('n') for w in s['ways'] if w.get('n')}),
                        centreline=s['lines'], ids=s['ids'],
                        note='generated by tools/streets/prototypes.py (frontage = centroid within '
                             '%d m of the OSM centreline); hand-written blocks stay authoritative'
                             % A_BY_ID[s['archetype']]['frontage_radius'],
                        archetype=s['archetype'], params=A_BY_ID[s['archetype']]['params'])
            json.dump(spec, open(os.path.join(out, blk + '.json'), 'w'),
                      ensure_ascii=False, indent=1)
            n += 1
        print('wrote %d block specs to %s' % (n, out))

    if x.check:
        hand = json.load(open(os.path.join(ROOT, 'tools', 'streets', x.check + '.json'),
                              encoding='utf-8'))
        hs = set(hand['ids'])
        mine = None
        for s in st:
            if s['name'] in hand.get('osm_names', []):
                mine = mine or []
                mine.extend(s['ids'])
        mine = set(mine or [])
        print('%s: hand %d ids, generated %d, overlap %d (%.0f%% of hand), %d generated ids not in hand'
              % (x.check, len(hs), len(mine), len(hs & mine),
                 100.0 * len(hs & mine) / max(1, len(hs)), len(mine - hs)))

    if x.json:
        json.dump(dict(
            archetypes=rows,
            coverage=dict(ways=len(roads), streets=len(st),
                          buildings_total=len(buildings),
                          buildings_with_frontage=len(touched),
                          pct=round(100.0 * len(touched) / len(buildings), 1)),
            streets=[dict(name=s['name'], archetype=s['archetype'], length=s['length'],
                          ways=len(s['ways']), classes=dict(s['classes']),
                          frontage=s['n_frontage'], shop_ratio=round(s['shop_ratio'], 2),
                          h50=s['h50']) for s in st],
        ), sys.stdout, ensure_ascii=False, indent=1)
        return 0

    print('archetype table (%d ways, %d streets, %d/%d buildings = %.1f%% have an OSM frontage)'
          % (len(roads), len(st), len(touched), len(buildings),
             100.0 * len(touched) / len(buildings)))
    print()
    print('%-4s %-14s %-18s %6s %6s %7s %9s %6s %6s %-22s' %
          ('id', 'name', 'cn', 'streets', 'ways', 'km', 'buildings', '%', 'shop', 'style mix'))
    for r in rows:
        sm = ','.join('%s:%d' % (styles.get(str(k), {}).get('name', k), v)
                       for k, v in r['styles'].items())
        print('%-4s %-14s %-18s %6d %6d %7.1f %9d %5.1f%% %6.2f %-22s' %
              (r['id'], r['name'], r['cn'], r['streets'], r['ways'], r['km'], r['buildings'],
               100.0 * r['buildings'] / max(1, len(touched)), r['shop'], sm[:22]))
    print()
    print('named streets (the 1:1 work list):')
    for s in st:
        if s['named'] and s['length'] > 300:
            print('  %-10s %-3s %5d m  %2d way(s)  frontage %3d  shop %.2f  h50 %5.1f m' %
                  (s['name'], s['archetype'], s['length'], len(s['ways']), s['n_frontage'],
                   s['shop_ratio'], s['h50']))
    return 0


if __name__ == '__main__':
    sys.exit(main())
