# step 0 for build_plan.py: parse the cached OSM API tiles (work/city-1/osm, 2026-12-03) into /tmp/cmp-src/
#   osm_extra.json = rail / aeroway / water / salt / farmland ways (full geometry) + signal / crossing / bus_stop nodes
#   named.json     = every named feature with its centroid (landmarks)
import glob, xml.etree.ElementTree as ET, json, os
H = os.path.dirname(os.path.abspath(__file__)); os.makedirs('/tmp/cmp-src', exist_ok=True)
nodes, ways, sig, named = {}, [], {}, {}
for f in sorted(glob.glob(os.path.join(H, '..', 'city-1', 'osm', '*.osm'))):
    r = ET.parse(f).getroot()
    for n in r.iter('node'):
        c = (float(n.get('lon')), float(n.get('lat'))); nodes[n.get('id')] = c
        t = {k.get('k'): k.get('v') for k in n.findall('tag')}
        if t.get('highway') in ('traffic_signals', 'crossing', 'bus_stop', 'street_lamp') or t.get('crossing') == 'traffic_signals':
            sig[n.get('id')] = dict(id=n.get('id'), t=t, c=c)
    for el in r:
        if el.tag not in ('node', 'way', 'relation'): continue
        t = {k.get('k'): k.get('v') for k in el.findall('tag')}
        if el.tag == 'way' and (t.get('railway') == 'rail' or 'aeroway' in t or t.get('landuse') in ('salt_pond', 'farmland') or t.get('water') == 'salt_lake' or t.get('natural') in ('water', 'wetland')):
            ways.append(dict(id='w' + el.get('id'), t=t, nd=[nd.get('ref') for nd in el.findall('nd')]))
        if 'name' in t:
            if el.tag == 'node': c = nodes.get(el.get('id'))
            elif el.tag == 'way':
                p = [nodes.get(nd.get('ref')) for nd in el.findall('nd')]; p = [q for q in p if q]
                c = (sum(q[0] for q in p) / len(p), sum(q[1] for q in p) / len(p)) if p else None
            else: c = None
            named[el.tag[0] + el.get('id')] = dict(t=t, c=c)
seen, out = set(), []
for w in ways:
    if w['id'] in seen: continue
    seen.add(w['id']); p = [nodes[n] for n in w['nd'] if n in nodes]
    if len(p) >= 2: out.append(dict(id=w['id'], t=w['t'], p=p))
json.dump(dict(extra=out, nodes=list(sig.values())), open('/tmp/cmp-src/osm_extra.json', 'w'), ensure_ascii=False)
json.dump(named, open('/tmp/cmp-src/named.json', 'w'), ensure_ascii=False)
print(len(out), 'ways', len(sig), 'nodes', len(named), 'named')
