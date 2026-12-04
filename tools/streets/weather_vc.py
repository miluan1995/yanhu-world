"""streets-4: baked vertex-colour weathering for the street blocks (our own code; method idea only from the Pillowfort
review §4 — up-facing / height / crevice weights baked into vertex colours, no code taken from it).

Runs inside Blender (blender_build.py, per segment, before the QA gate and the glTF export). Writes ONE scalar per corner
into the ALPHA of the 'Col' colour attribute (→ glTF COLOR_0.a): a = 1 − d, neutral 1.0 = no change, 0..1 multiply-style.
COLOR_0.rgb is left untouched: it already carries the building paint colour that facades.js tints the atlas with (and
hashes for the sign palette), so the weathering cannot live in rgb without changing those.
The app (streets.js / streetkit.js vcwPatch) reads d = 1 − a:
  · faces whose normal points up (n.y > 0.7): d = dust amount → colour mixed toward a pale dust grey (lightening);
  · every other face: colour × (1 − d) (darkening).
Terms (all 【估】 strengths):
  dust    up-facing 0.10 + 0.08·hash(building), + 0.4 × occlusion (dust collects in corners), ≤ 0.35
  damp    wall-base band 0–0.6 m above the building's lowest wall vertex: walls are bisected at +0.6 m so the band has its
          own vertices; d = 0.15–0.27 (per building) at the base, 0 at 0.6 m (linear between)
  crevice cosine-hemisphere ray occlusion (8 rays, 1.2 m, BVH of the whole segment) × 0.22
  drip    straight-up ray ≤ 3 m hits an overhang (canopy, balcony, sill band, coping) → + 0.07 × (1 − t / 3)
  (window-sill rain streaks are already drawn at runtime by aging.js pass 5, so they are not baked again here.)
LOD1 prisms are not weathered (alpha stays 1).
"""
import bpy, bmesh, math
from mathutils import Vector
from mathutils.bvhtree import BVHTree

BAND = 0.6
DIRS = []   # 8 fixed cosine-weighted hemisphere directions around +z (rotated per normal)
for k in range(8):
    u = (k + 0.5) / 8.0; phi = k * 2.399963   # golden-angle spiral
    r = math.sqrt(u); DIRS.append(Vector((r * math.cos(phi), r * math.sin(phi), math.sqrt(max(0.0, 1 - u)))))

def _h(i, k):
    x = math.sin(i * 12.9898 + k * 78.233) * 43758.5453
    return x - math.floor(x)

def _basis(n):
    a = Vector((1, 0, 0)) if abs(n.x) < 0.9 else Vector((0, 1, 0))
    t = n.cross(a).normalized(); b = n.cross(t); return t, b

def bisect_band(ob):
    """Cut the vertical faces of ob that cross z = zmin + BAND (ob is non-indexed: each triangle owns its vertices)."""
    me = ob.data; bm = bmesh.new(); bm.from_mesh(me)
    zs = [v.co.z for f in bm.faces if abs(f.normal.z) < 0.3 for v in f.verts]
    if not zs: bm.free(); return None
    zb = min(zs); zc = zb + BAND
    faces = [f for f in bm.faces if abs(f.normal.z) < 0.3 and min(v.co.z for v in f.verts) < zc - 0.02 and max(v.co.z for v in f.verts) > zc + 0.02]
    if faces:
        geom = list({e for f in faces for e in f.edges}) + list({v for f in faces for v in f.verts}) + faces
        res = bmesh.ops.bisect_plane(bm, geom=geom, dist=1e-4, plane_co=(0, 0, zc), plane_no=(0, 0, 1))
        cut = [g for g in res['geom'] if isinstance(g, bmesh.types.BMFace)]
        bmesh.ops.triangulate(bm, faces=[f for f in bm.faces if len(f.verts) > 3])
        bmesh.ops.dissolve_degenerate(bm, dist=1e-4, edges=bm.edges[:])
        bmesh.ops.triangulate(bm, faces=[f for f in bm.faces if len(f.verts) > 3])
    bm.to_mesh(me); bm.free(); me.update()
    for p in me.polygons: p.use_smooth = False
    return zb

def weather_segment(objs, stats=None):
    """objs: the segment's building objects (LOD0). Bisects the wall base band, then writes Col alpha."""
    zbase = {}
    for o in objs: zbase[o.name] = bisect_band(o)
    # BVH over the whole segment (objects sit at identity, so mesh coords = world coords)
    V, P = [], []
    for o in objs:
        b = len(V); V += [v.co.copy() for v in o.data.vertices]; P += [[b + i for i in p.vertices] for p in o.data.polygons]
    bvh = BVHTree.FromPolygons(V, P, epsilon=0.0)
    tot = dict(corners=0, dmean=0.0, up=0, band=0)
    cache = {}
    for bi, o in enumerate(objs):
        me = o.data; ca = me.color_attributes.get('Col'); zb = zbase[o.name]
        hb = _h(bi + len(o.name), 3.1); damp = 0.15 + 0.12 * _h(bi, 7.7); dust0 = 0.10 + 0.08 * hb
        cols = [0.0] * (len(ca.data) * 4); ca.data.foreach_get('color', cols)
        for p in me.polygons:
            n = p.normal.copy(); up = n.z > 0.7; vert = abs(n.z) < 0.3
            t, b = _basis(n)
            for li in p.loop_indices:
                vi = me.loops[li].vertex_index; co = me.vertices[vi].co
                key = (round(co.x, 3), round(co.y, 3), round(co.z, 3), round(n.x, 1), round(n.y, 1), round(n.z, 1))
                if key in cache: occ, drip = cache[key]
                else:
                    o0 = co + n * 0.02; occ = 0.0
                    for d in DIRS:
                        w = (t * d.x + b * d.y + n * d.z).normalized(); hit = bvh.ray_cast(o0, w, 1.2)
                        if hit[0] is not None: occ += 1.0 - hit[3] / 1.2
                    occ /= len(DIRS); drip = 0.0
                    if vert:
                        hit = bvh.ray_cast(co + n * 0.03 + Vector((0, 0, 0.01)), Vector((0, 0, 1)), 3.0)
                        if hit[0] is not None: drip = 1.0 - hit[3] / 3.0
                    cache[key] = (occ, drip)
                if up: dd = min(0.35, dust0 + 0.4 * occ); tot['up'] += 1
                else:
                    dd = 0.22 * occ + 0.07 * drip
                    if vert and zb is not None:
                        hz = co.z - zb
                        if hz < BAND - 1e-3: dd += damp * max(0.0, 1.0 - hz / BAND); tot['band'] += 1
                    dd = min(0.4, dd)
                cols[li * 4 + 3] = 1.0 - dd; tot['corners'] += 1; tot['dmean'] += dd
        ca.data.foreach_set('color', cols)
    if stats is not None:
        stats.update(corners=tot['corners'], up=tot['up'], band=tot['band'], dmean=round(tot['dmean'] / max(1, tot['corners']), 4))
    return tot
