# step 0b: grade-separation inventory source. Parses the cached OSM API tiles (work/city-1/osm, 2026-12-03)
# → /tmp/cmp-src/osm_grade.json: every highway/railway way with full tags + node refs, node coords, motorway_junction nodes.
import glob, xml.etree.ElementTree as ET, json, os
H = os.path.dirname(os.path.abspath(__file__)); os.makedirs('/tmp/cmp-src', exist_ok=True)
nodes, ntag, ways = {}, {}, {}
for f in sorted(glob.glob(os.path.join(H, '..', 'city-1', 'osm', '*.osm'))):
    r = ET.parse(f).getroot()
    for n in r.iter('node'):
        nodes[n.get('id')] = (float(n.get('lon')), float(n.get('lat')))
        t = {k.get('k'): k.get('v') for k in n.findall('tag')}
        if t.get('highway') == 'motorway_junction' or t.get('highway') == 'traffic_signals': ntag[n.get('id')] = t
    for w in r.iter('way'):
        t = {k.get('k'): k.get('v') for k in w.findall('tag')}
        if 'highway' in t or 'railway' in t or 'waterway' in t:
            ways['w' + w.get('id')] = dict(t=t, nd=[nd.get('ref') for nd in w.findall('nd')])
json.dump(dict(nodes=nodes, ntag=ntag, ways=ways), open('/tmp/cmp-src/osm_grade.json', 'w'), ensure_ascii=False)
print(len(nodes), 'nodes', len(ways), 'ways', sum(1 for t in ntag.values() if t.get('highway') == 'motorway_junction'), 'junctions')
