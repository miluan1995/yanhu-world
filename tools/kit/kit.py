"""运城 modular kit manifest tools (kit-1). Pure Python, no third-party deps, no rendering.

    python3 tools/kit/kit.py            # validate kit.json against archetypes.py, print the per-archetype piece table + budget estimate
    python3 tools/kit/kit.py --json     # same, machine-readable

kit.json is the single record of reusable pieces (street cross-section, furniture, building modules, vegetation): dimensions,
variants, texture slot, LOD, tri/draw cost, implementation or 'gap'. This module
  · validate(kit, arch)       — every reference resolves, every archetype has a row, grid/budget sanity, status/impl consistency;
  · pieces_for(kit, a, arch)  — archetype → ordered piece ids (cross-section from archetypes.xsec(), then lamp, furniture, trees,
                                hedge, frontage modules);
  · estimate(kit, a, arch)    — instances / triangles (hi LOD) per 100 m of street for that archetype, from the archetype's own
                                spacings (CJJ 45 S = 0.85·3H, tree spacing, archetypes.PROPS guardrail runs) + a few 【估】 densities
                                (signals per junction every 300 m, bins every 50 m, bus stops every 500 m per side).
Nothing in app/ reads kit.json yet (kit-2 wires it in behind a URL flag).
"""
import json, math, os, sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, '..', 'streets'))
import archetypes as A   # noqa: E402  (tools/streets/archetypes.py, branch streets-arch-1)

KIT_PATH = os.path.join(HERE, 'kit.json')
STATUS = ('exists', 'partial', 'gap')
CATS = ('xsec', 'furniture', 'building', 'vegetation')
# 【估】 densities not given by a code (documented in REPORT kit-1 §2)
JUNCTION_EVERY = 300.0     # m between signalised junctions on ART/COL (运城 grid ~300–500 m blocks 【估】)
SIGNALS_PER_JUNCTION = 4   # one cantilever per approach
PED_SIGNALS_PER_JUNCTION = 8
BIN_EVERY = 50.0           # per walk side
BUS_EVERY = 500.0          # per direction
SIGN_EVERY = 100.0         # single-post signs per direction
BOLLARDS_PER_60M = 3       # streetkit.buildProps: 3 石墩 in each 36 m gap of a 60 m guardrail cycle


def load(path=KIT_PATH):
    with open(path, encoding='utf-8') as f:
        return json.load(f)


def defaults(a):
    """archetype default parameter values (index 2 of each [min, max, default] triple), as archetypes.params() would emit."""
    d = A.ARCH[a]
    return {k: (v[2] if isinstance(v, list) and len(v) == 3 else v) for k, v in d.items()}


def _refs(row):
    out = []
    for k in ('lamp', 'lamp_center', 'hedge'):
        if row.get(k): out.append(row[k])
    for k in ('furniture', 'trees', 'frontage'):
        out += row.get(k, [])
    return out


def validate(kit, arch=A.ARCH):
    err = []
    P = kit['pieces']; atl = kit['atlases']; g = kit['grid']
    for pid, p in P.items():
        pre = pid.split('.')[0]
        want = {'xs': 'xsec', 'fu': 'furniture', 'bm': 'building', 've': 'vegetation'}.get(pre)
        if p.get('cat') not in CATS: err.append(f'{pid}: bad cat {p.get("cat")}')
        elif want != p['cat']: err.append(f'{pid}: id prefix {pre} ≠ cat {p["cat"]}')
        if p.get('status') not in STATUS: err.append(f'{pid}: bad status {p.get("status")}')
        if p.get('status') in ('exists', 'partial') and (not p.get('impl') or p['impl'] == '—'): err.append(f'{pid}: {p["status"]} without impl')
        if not p.get('src'): err.append(f'{pid}: no src')
        t = p.get('tris', {})
        if 'hi' in t and 'lo' in t and t['lo'] > t['hi']: err.append(f'{pid}: tris lo > hi')
        tex = p.get('tex', '')
        if isinstance(tex, str) and ':' in tex and tex.split(':')[0] in atl:
            name, slots = tex.split(':', 1)
            for s in slots.split('|'):
                s = s.split(' ')[0]
                if s not in (atl[name].get('slots') or [r[0] for r in atl[name].get('rows_px', [])]): err.append(f'{pid}: atlas {name} has no slot {s}')
        lod = p.get('lod')
        if isinstance(lod, str) and lod in ('lamp', 'small', 'fence', 'tree') and lod not in kit['lod']: err.append(f'{pid}: lod {lod} undefined')
    for kind, ids in kit['xsec_map'].items():
        for i in ids:
            if i not in P: err.append(f'xsec_map[{kind}]: unknown piece {i}')
    xs_kinds = set()
    for a in arch:
        v = defaults(a); xs_kinds |= {s[0] for s in A.xsec(v, A.ARCH[a]['section'])}
    for k in sorted(xs_kinds):
        if k not in kit['xsec_map']: err.append(f'xsec kind {k} (archetypes.xsec) not mapped')
    for a in arch:
        row = kit['archetypes'].get(a)
        if row is None: err.append(f'archetype {a} has no kit row'); continue
        for i in _refs(row):
            if i not in P: err.append(f'archetypes[{a}]: unknown piece {i}')
        if row.get('lamp') and P.get(row['lamp'], {}).get('cat') != 'furniture': err.append(f'archetypes[{a}]: lamp is not furniture')
    for a in kit['archetypes']:
        if a not in arch: err.append(f'kit row {a} not an archetype')
    M, H = g['M'], g['building_h']
    if abs(H / M - round(H / M)) > 1e-9: err.append('grid.building_h not a multiple of M')
    for b in g['bays']:
        if abs(b / H - round(b / H)) > 1e-6: err.append(f'grid.bays {b} not a multiple of building_h {H} (GB/T 50002 3nM)')
    for s in g['storey_res'] + g['storey_shop']:
        if abs(s / M - round(s / M)) > 1e-6: err.append(f'storey {s} not nM')
    if abs(g['bay_legacy'] / H - round(g['bay_legacy'] / H)) < 1e-6: err.append('bay_legacy unexpectedly on the 3M grid — drop the legacy note')
    for k in ('street_segment_tris', 'furniture_draws_per_chunk', 'furniture_tris_per_100m_hi', 'vegetation_tris_per_100m_hi'):
        if not kit['budgets'].get(k): err.append(f'budgets.{k} missing')
    return err


def pieces_for(kit, a, arch=A.ARCH):
    v = defaults(a); out = []
    for kind, _w, _e in A.xsec(v, arch[a]['section']):
        for i in kit['xsec_map'].get(kind, []):
            if i == 'xs.median_green' and v.get('median', 0) < 1.5: continue   # CJJ 75: <1.5 m → hard median / shrubs only
            if i == 'xs.median' and v.get('median', 0) >= 1.5 and kit['archetypes'][a].get('hedge'): continue   # planted median replaces the hard top
            if i == 'xs.tree_pit' and not v.get('tree'): continue
            if i not in out: out.append(i)
    row = kit['archetypes'][a]
    for i in _refs(row):
        if i not in out: out.append(i)
    return out


def _lamp_rows(layout):
    return {'中心对称': 1, '双侧对称': 2, '双侧对称+中心': 3, '双侧交错': 1, '单侧': 1, '单侧/双侧装饰': 1}.get(layout, 2)


def estimate(kit, a, arch=A.ARCH, L=100.0):
    """instances and hi-LOD triangles per L metres of street (both directions) for archetype a."""
    P = kit['pieces']; v = defaults(a); row = kit['archetypes'][a]; d = arch[a]
    walks = 2 if v.get('walk') else 0
    n = {}
    H = row.get('lamp_h') or v.get('lamp_h') or 10
    S = row.get('lamp_s') or 0.85 * 3 * H          # CJJ 45 截光型 S ≤ 3H, 0.85 margin (archetypes REPORT 【估】); kit-2: row lamp_s (what the app places)
    rows = _lamp_rows(d['lamp'])
    if row.get('lamp_center') and rows >= 3:       # 双侧对称 + 中心: side rows use 'lamp', centre row 'lamp_center'
        n[row['lamp']] = n.get(row['lamp'], 0) + 2 * L / S
        n[row['lamp_center']] = n.get(row['lamp_center'], 0) + L / S
    elif row.get('lamp'):
        n[row['lamp']] = rows * L / S
    ts = row.get('tree_s', v.get('tree'))           # kit-2: row tree_s / tree_species (what the app places under ?kitv=2)
    for t in ([row['tree_species']] if row.get('tree_species') else row.get('trees', [])[:1]):   # first species = default row
        if ts: n[t] = walks * L / ts
    f = set(row.get('furniture', []))
    if 'fu.rail_ped' in f: n['fu.rail_ped'] = walks * (A.PROPS['guardrail_run'] / A.PROPS['guardrail_every']) * L / 2.0
    if 'fu.bollard' in f: n['fu.bollard'] = walks * BOLLARDS_PER_60M * L / 60.0
    if 'fu.rail_median' in f: n['fu.rail_median'] = L / 2.5   # where evidenced; 100 % assumed here = worst case
    if 'fu.signal_cantilever' in f: n['fu.signal_cantilever'] = SIGNALS_PER_JUNCTION * L / JUNCTION_EVERY
    if 'fu.signal_ped' in f: n['fu.signal_ped'] = PED_SIGNALS_PER_JUNCTION * L / JUNCTION_EVERY
    if 'fu.bin' in f: n['fu.bin'] = max(walks, 1) * L / BIN_EVERY
    if 'fu.bus_stop' in f: n['fu.bus_stop'] = 2 * L / BUS_EVERY
    if 'fu.sign_post' in f: n['fu.sign_post'] = 2 * L / SIGN_EVERY
    if 'fu.wbeam' in f: n['fu.wbeam'] = 2 * L / P['fu.wbeam']['dims']['post_sp']
    if row.get('hedge') and v.get('median', 0) >= 1.5: n[row['hedge'] + '#m'] = L   # metres of hedge along the median
    furn = veg = 0.0; draws = set(); hogs = []
    for i, c in n.items():
        pid = i.split('#')[0]; p = P[pid]; t = p.get('tris', {})
        tri = (t.get('per_m', 0) if i.endswith('#m') else t.get('hi', 0)) * c
        if p['cat'] == 'vegetation': veg += tri
        else: furn += tri
        if p.get('draws'): draws.add(pid)
        if tri > 0.5 * kit['budgets']['furniture_tris_per_100m_hi'] * L / 100.0 and p['cat'] != 'vegetation': hogs.append(pid)
    B = kit['budgets']
    return dict(arch=a, per_m=L, counts={k: round(c, 2) for k, c in n.items()}, furniture_tris=round(furn), vegetation_tris=round(veg),
                furniture_types=len([d_ for d_ in draws if P[d_]['cat'] != 'vegetation']),
                draws_per_chunk=sum(P[d_]['draws'] for d_ in draws),
                over=dict(furniture=furn > B['furniture_tris_per_100m_hi'] * L / 100.0, vegetation=veg > B['vegetation_tris_per_100m_hi'] * L / 100.0,
                          draws=sum(P[d_]['draws'] for d_ in draws) > B['furniture_draws_per_chunk']),
                hogs=sorted(set(hogs)), gaps=[i for i in pieces_for(kit, a, arch) if P[i]['status'] == 'gap'])


def coverage(kit):
    P = kit['pieces']; by = {}
    for pid, p in P.items():
        by.setdefault(p['cat'], {s: 0 for s in STATUS})[p['status']] += 1
    return by


def main():
    kit = load(); err = validate(kit)
    rep = dict(errors=err, coverage=coverage(kit), archetypes={a: dict(pieces=pieces_for(kit, a), estimate=estimate(kit, a)) for a in A.ARCH})
    if '--json' in sys.argv: print(json.dumps(rep, ensure_ascii=False, indent=1)); return 1 if err else 0
    print('kit.json:', len(kit['pieces']), 'pieces;', 'errors:', len(err))
    for e in err: print('  ERR', e)
    for c, s in rep['coverage'].items(): print(f'  {c:10s}', ' '.join(f'{k}={v}' for k, v in s.items()))
    print(f'\n{"arch":5s} {"pieces":>6s} {"gaps":>4s} {"furn tris/100m":>14s} {"veg tris/100m":>13s} {"draws/chunk":>11s}  over      hogs')
    for a, r in rep['archetypes'].items():
        e = r['estimate']; o = ','.join(k for k, v in e['over'].items() if v) or '-'
        print(f'{a:5s} {len(r["pieces"]):6d} {len(e["gaps"]):4d} {e["furniture_tris"]:14d} {e["vegetation_tris"]:13d} {e["draws_per_chunk"]:11d}  {o:9s} {",".join(e["hogs"]) or "-"}')
    return 1 if err else 0


if __name__ == '__main__':
    sys.exit(main())
