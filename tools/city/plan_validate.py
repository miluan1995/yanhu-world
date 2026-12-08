#!/usr/bin/env python3
"""city-plan-m1 · M0 validator for data/plan/ (the city master plan, single source for the city build).

  python3 tools/city/plan_validate.py [PLAN_DIR]        exit 1 on any error; prints counts + warnings

Checks (errors):
  schema      plan.geojson schema yanhu-plan/1, FeatureCollection, frame origin = build_city origin; rules / interchanges load
  ids         every feature has layer + id; ids unique per layer; layers are known
  geometry    geometry type per layer; coordinates finite and inside the extent bbox (+2 km)
  road        hw, arch ∈ rules.roads, cls ∈ CLS, xs = arch[+grade] (grade ∈ BRG/APR/UND/RMP), lanes_n ≥ 0, 2 ≤ w_cw ≤ 60,
              w_walk ≥ 0, walk_side ∈ {-1,0,1,2}; zprof (if any) = [[s, zrel]…] with s non-decreasing and zmin ≤ zrel ≤ zmax;
              ic (if any) names an ic feature
  open roads  EXP only on motorway / motorway_link (运城绕城高速 S5902); EXP has no walk; every other car road has a walk
              on ≥ 1 side unless it is a ramp (RMP) — user 2026-12-08「全城没有封闭路」
  block       lu ∈ rules.zones; ic (if any) names an ic feature; 0 ≤ underdeck ≤ 1
  parcel/zone lu ∈ rules.zones
  rules       every rules.roads archetype has walk / lamp_s / tree_s; rules.roads lamp_s / lamp_h / walk agree with
              tools/kit/kit.json archetypes where kit.json names the same archetype (FurnKit reads kit.json)
  keepout     plan layer keepout: kind underdeck / approach_wall, ic names an ic feature
"""
import json, math, os, sys
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
D = sys.argv[1] if len(sys.argv) > 1 else os.path.join(ROOT, 'data', 'plan')
err, warn = [], []
E = lambda m: err.append(m); W = lambda m: warn.append(m)

plan = json.load(open(os.path.join(D, 'plan.geojson')))
rules = json.load(open(os.path.join(D, 'rules.json')))
icj = json.load(open(os.path.join(D, 'interchanges.geojson')))
if plan.get('type') != 'FeatureCollection': E('plan: not a FeatureCollection')
if plan.get('schema') != 'yanhu-plan/1': E('plan: schema %r != yanhu-plan/1' % plan.get('schema'))
o = (plan.get('frame') or {}).get('origin_wgs84')
if o != [110.99099, 35.01529]: E('plan: frame origin %r != build_city origin [110.99099, 35.01529]' % o)

LAYERS = dict(extent=('Polygon',), area=('Polygon', 'MultiPolygon'), zone=('Polygon', 'MultiPolygon'), block=('Polygon', 'MultiPolygon'),
              parcel=('Polygon', 'MultiPolygon'), road=('LineString',), ic=('Polygon', 'MultiPolygon'), node=('Point',), landmark=('Point',),
              keepout=('Polygon', 'MultiPolygon'), lane=('LineString',), viewcorridor=('Polygon',), override=None)
CLS = {'EXP', 'ART', 'COL', 'LOC', 'PED', 'RMP'}; GRADES = {'BRG', 'APR', 'UND', 'RMP'}
ZONES = set(rules['zones']); ARCH = set(rules['roads'])

def coords(g):
    c = g['coordinates']
    def walk(c):
        if isinstance(c[0], (int, float)): yield c
        else:
            for q in c: yield from walk(q)
    return list(walk(c))

ext = [f for f in plan['features'] if f['properties'].get('layer') == 'extent']
if len(ext) != 1: E('extent: %d features (want 1)' % len(ext)); bb = (-180, -90, 180, 90)
else:
    cs = coords(ext[0]['geometry']); pad = 0.02
    bb = (min(c[0] for c in cs) - pad, min(c[1] for c in cs) - pad, max(c[0] for c in cs) + pad, max(c[1] for c in cs) + pad)

seen = {}; cnt = {}
ics = {f['properties']['id'] for f in plan['features'] if f['properties'].get('layer') == 'ic'}
for k, f in enumerate(plan['features']):
    p = f.get('properties') or {}; L = p.get('layer'); fid = p.get('id')
    if L not in LAYERS: E('feature %d: unknown layer %r' % (k, L)); continue
    cnt[L] = cnt.get(L, 0) + 1
    if not fid: E('%s feature %d: no id' % (L, k)); continue
    if (L, fid) in seen: E('%s %s: duplicate id' % (L, fid))
    seen[(L, fid)] = 1
    g = f.get('geometry') or {}
    if LAYERS[L] and g.get('type') not in LAYERS[L]: E('%s %s: geometry %s not in %s' % (L, fid, g.get('type'), LAYERS[L]))
    pad2 = 0.15 if L == 'road' else 0.0   # through roads run on past the extent (district.js far ring); ≤ ~15 km
    for c in coords(g):
        if not all(math.isfinite(v) for v in c[:2]) or not (bb[0] - pad2 <= c[0] <= bb[2] + pad2 and bb[1] - pad2 <= c[1] <= bb[3] + pad2):
            E('%s %s: coordinate %r outside extent bbox' % (L, fid, c)); break
    if L in ('block', 'parcel', 'zone'):
        if p.get('lu') not in ZONES: E('%s %s: lu %r not a rules.zones class' % (L, fid, p.get('lu')))
    if L == 'block':
        if p.get('ic') and p['ic'] not in ics: E('block %s: ic %r is not an ic feature' % (fid, p['ic']))
        u = p.get('underdeck')
        if u is not None and not (0 <= u <= 1): E('block %s: underdeck %r not in 0..1' % (fid, u))
    if L == 'road':
        a = p.get('arch'); hw = p.get('hw') or ''
        if not hw: E('road %s: no hw' % fid)
        if a not in ARCH: E('road %s: arch %r not in rules.roads' % (fid, a)); continue
        if p.get('cls') not in CLS: E('road %s: cls %r' % (fid, p.get('cls')))
        gr = p.get('grade')
        if gr and gr not in GRADES: E('road %s: grade %r' % (fid, gr))
        if p.get('xs') != a + ('+' + gr if gr else ''): E('road %s: xs %r != arch+grade' % (fid, p.get('xs')))
        for k2 in ('lanes_n', 'w_cw', 'w_walk', 'walk_side'):
            if not isinstance(p.get(k2), (int, float)): E('road %s: %s missing' % (fid, k2))
        if isinstance(p.get('w_cw'), (int, float)) and not (2 <= p['w_cw'] <= 60): E('road %s: w_cw %r' % (fid, p['w_cw']))
        if p.get('walk_side') not in (-1, 0, 1, 2): E('road %s: walk_side %r' % (fid, p.get('walk_side')))
        if (p.get('w_walk') or 0) < 0: E('road %s: w_walk < 0' % fid)
        if a == 'EXP':
            if hw not in ('motorway', 'motorway_link'): E('road %s: EXP on %s (only 运城绕城高速 S5902 is closed)' % (fid, hw))
            if p.get('w_walk'): E('road %s: EXP with a walk' % fid)
        elif p.get('cls') not in ('RMP', 'PED') and not (p.get('w_walk') and p.get('walk_side')): E('road %s (%s %s): open road without a walk' % (fid, a, p.get('name')))
        if hw in ('motorway', 'motorway_link') and a != 'EXP': W('road %s: %s not EXP' % (fid, hw))
        zp = p.get('zprof')
        if zp is not None:
            ok = isinstance(zp, list) and all(isinstance(q, list) and len(q) == 2 for q in zp)
            if not ok: E('road %s: zprof not [[s, zrel]…]' % fid)
            else:
                if any(zp[i + 1][0] < zp[i][0] - 1e-6 for i in range(len(zp) - 1)): E('road %s: zprof s decreasing' % fid)
                zm, zx = p.get('zmin'), p.get('zmax')
                if zm is not None and zx is not None and any(not (zm - 0.05 <= q[1] <= zx + 0.05) for q in zp): E('road %s: zprof outside zmin..zmax' % fid)
        if p.get('ic') and p['ic'] not in ics: E('road %s: ic %r is not an ic feature' % (fid, p['ic']))

for k, r in rules['roads'].items():
    for f in ('walk', 'lamp_s', 'tree_s'):
        if f not in r: E('rules.roads.%s: no %s' % (k, f))
kp = os.path.join(ROOT, 'tools', 'kit', 'kit.json')
if os.path.exists(kp):
    kit = json.load(open(kp)); KA = kit.get('archetypes') or {}
    for k, r in rules['roads'].items():
        ka = KA.get(k)
        if not isinstance(ka, dict): continue
        for f in ('lamp_s', 'lamp_h', 'walk'):
            if f in ka and f in r and ka[f] != r[f]: E('rules.roads.%s.%s = %r but tools/kit/kit.json archetypes.%s.%s = %r' % (k, f, r[f], k, f, ka[f]))
ko = [f for f in plan['features'] if f['properties'].get('layer') == 'keepout']
if not ko: E('plan: no keepout polygons (underdeck / approach_wall)')
for f in ko:
    if f['properties'].get('kind') not in ('underdeck', 'approach_wall'): E('keepout %s: kind %r' % (f['properties'].get('id'), f['properties'].get('kind')))
    if f['properties'].get('ic') not in ics: E('keepout %s: ic %r is not an ic feature' % (f['properties'].get('id'), f['properties'].get('ic')))
    if f['geometry']['type'] not in ('Polygon', 'MultiPolygon'): E('keepout %s: geometry %s' % (f['properties'].get('ic'), f['geometry']['type']))
    if not f['properties'].get('ic'): E('keepout without ic id')

print('plan_validate:', json.dumps(cnt, ensure_ascii=False), 'keepout', len(ko))
for w in warn[:20]: print('WARN', w)
for e in err[:60]: print('ERROR', e)
print('plan_validate: %d errors, %d warnings' % (len(err), len(warn)))
sys.exit(1 if err else 0)
