"""city-plan-m1 · M1: the build-time reader of data/plan/ (the one plan file the city build reads under CITY_PLAN=1).

pipeline/build_city.py imports this only when CITY_PLAN=1; with it off nothing here runs and the tiles are main's.
What the city build takes from the plan (instead of its own tables):
  road(osm way id)  cls / arch / xs, carriageway width w_cw, walk width w_walk + walk_side, lanes_n, grade + zprof + ic
                    (carried into the tile set's plan_roads.json for M3g; the ribbons stay draped — no heights this round)
  building class    plan parcel (OSM landuse sub-type) ▸ plan block zone class, replacing the OSM landuse polygon lookup
  keep-out          a building whose centroid lies in a plan keepout polygon (桥下空间 underdeck / 挡墙 U 槽 approach_wall)
                    or in a ramp / loop island block (block.ic set and lu RDR or OPEN) is not built
Frame = build_city's (origin 110.99099E 35.01529N, x east, z south).
"""
import json, math, os
from shapely.geometry import shape, Point
from shapely.ops import transform
from shapely.strtree import STRtree

LON0, LAT0 = 110.99099, 35.01529
MX = math.cos(math.radians(LAT0)) * 111320.0
MY = 110574.0 + (111694.0 - 110574.0) * math.sin(math.radians(LAT0)) ** 2
_xz = lambda lon, lat, z=None: ((lon - LON0) * MX, -(lat - LAT0) * MY)

# plan parcel sub-type (OSM value) → build_city building class; plan block zone → class (IND only: a zone class says less
# than an OSM tag, so COM / CIV blocks without a parcel keep the footprint / name rules and the size rule below)
SUB_CLS = {'industrial': 'ind', 'school': 'sch', 'university': 'sch', 'college': 'sch', 'kindergarten': 'sch', 'hospital': 'hos',
           'clinic': 'hos', 'commercial': 'mall', 'retail': 'mall'}
LU_CLS = {'IND': 'ind'}

class Plan:
    def __init__(s, root):
        d = os.path.join(root, 'data', 'plan')
        P = json.load(open(os.path.join(d, 'plan.geojson')))
        s.version = P.get('version'); s.schema = P.get('schema')
        s.rules = json.load(open(os.path.join(d, 'rules.json')))
        s.roads = {}; blk, par, ko = [], [], []
        for f in P['features']:
            p = f['properties']; L = p['layer']
            if L == 'road': s.roads[p['id']] = p
            elif L in ('block', 'parcel', 'keepout'):
                g = transform(_xz, shape(f['geometry'])).buffer(0)
                if g.is_empty: continue
                (blk if L == 'block' else par if L == 'parcel' else ko).append((g, p))
        s.blocks, s.parcels, s.keepouts = blk, par, ko
        s._bt = STRtree([g for g, _ in blk]); s._pt = STRtree([g for g, _ in par]); s._kt = STRtree([g for g, _ in ko])

    def road(s, osm_id):
        return s.roads.get('w' + str(osm_id).lstrip('w'))

    def _hit(s, tree, items, x, z):
        pt = Point(x, z)
        for j in tree.query(pt):
            if items[j][0].contains(pt): return items[j][1]
        return None
    def block_at(s, x, z): return s._hit(s._bt, s.blocks, x, z)
    def parcel_at(s, x, z): return s._hit(s._pt, s.parcels, x, z)
    def keepout_at(s, x, z):
        k = s._hit(s._kt, s.keepouts, x, z)
        if k is not None: return 'keepout:%s:%s' % (k['kind'], k.get('ic'))
        b = s.block_at(x, z)
        if b is not None and b.get('ic') and b.get('lu') in ('RDR', 'OPEN'): return 'island:%s:%s' % (b['id'], b['ic'])
        return None

    def bclass(s, x, z):
        """(class or None, source) from the plan: parcel sub-type first, then the block zone"""
        p = s.parcel_at(x, z)
        if p is not None and SUB_CLS.get(p.get('sub')): return SUB_CLS[p['sub']], 'parcel'
        b = s.block_at(x, z)
        if b is not None and LU_CLS.get(b.get('lu')): return LU_CLS[b['lu']], 'block'
        return None, (b or {}).get('lu')

    def road_record(s, p):
        """what plan_roads.json carries per way (M3g reads grade / zprof / ic from here)"""
        return {k: p[k] for k in ('cls', 'arch', 'xs', 'hw', 'name', 'lanes_n', 'w_cw', 'w_walk', 'walk_side', 'oneway', 'pair',
                                  'grade', 'osm_layer', 'zprof', 'zmax', 'zmin', 'ic') if p.get(k) not in (None, '')}
