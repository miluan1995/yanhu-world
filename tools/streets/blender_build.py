"""Blender headless driver for the street-pipeline blocks (Blender 5.3, Actions streets.yml; local dry runs on 4.3.2).
streets-4: weather_vc.py bakes vertex-colour weathering into the Col alpha (COLOR_0.a) per segment (STREETS_VCW=0 → off).
  blender -b --factory-startup -noaudio -P tools/streets/blender_build.py -- BLOCK OUT_DIR [only_segment]
Builds tools/streets/gen_block.py geometry as Blender meshes (one object per building, materials city_wall / city_roof,
UV maps UVMap/uv1/uv2/uv3 → TEXCOORD_0..3, float colour attribute → COLOR_0, custom props → node extras) and exports
per segment OUT/blocks/<seg>.glb (LOD0) + OUT/blocks/<seg>_lod1.glb, plus OUT/blocks/<BLOCK>.json (stats + per-building
meta). Frame: app x east, y up, z south (m, 钟楼 origin) ↔ Blender (x, -z, y); the glTF exporter's +Y-up converts back.
glTF UVs are exported as (u, 1 - v), so v is pre-flipped here. No photo pixels, no image textures.
"""
import bpy, sys, os, json, math, time
argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
BLOCK = argv[0] if argv else 'F1'; OUT = os.path.abspath(argv[1] if len(argv) > 1 else 'out'); ONLY = argv[2] if len(argv) > 2 else None
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import gen_block as G
VCW = os.environ.get('STREETS_VCW', '1') != '0'   # streets-4 baked weathering (COLOR_0.a), STREETS_VCW=0 → off
if VCW: import weather_vc

os.makedirs(os.path.join(OUT, 'blocks'), exist_ok=True)

def mat(name, rgba):
    m = bpy.data.materials.get(name) or bpy.data.materials.new(name)
    m.use_nodes = True; bsdf = m.node_tree.nodes.get('Principled BSDF')
    if bsdf: bsdf.inputs['Base Color'].default_value = rgba; bsdf.inputs['Roughness'].default_value = 0.9
    return m
M_WALL, M_ROOF = mat('city_wall', (0.7, 0.68, 0.64, 1)), mat('city_roof', (0.6, 0.58, 0.55, 1))
M_L1W, M_L1R = mat('city_vcw', (0.5, 0.5, 0.5, 1)), mat('city_vc', (0.5, 0.5, 0.5, 1))

def mesh_from(name, accs, mats, props=None):
    """accs: list of G.Acc (one per material slot). Non-indexed triangles → one Blender mesh, flat faces."""
    verts, faces, mi = [], [], []
    for si, A in enumerate(accs):
        for t in range(A.ntri()):
            base = len(verts)
            for j in range(3):
                x, y, z = A.P[t * 3 + j]; verts.append((x, -z, y))
            faces.append((base, base + 1, base + 2)); mi.append(si)
    me = bpy.data.meshes.new(name); me.from_pydata(verts, [], faces); me.update(calc_edges=False)
    for m in mats: me.materials.append(m)
    me.polygons.foreach_set('material_index', mi)
    me.polygons.foreach_set('use_smooth', [False] * len(faces))
    def flat(attr, dim, flip=False):
        out = []
        for A in accs:
            for v in getattr(A, attr):
                v = list(v)[:dim]
                if flip: v[1] = 1.0 - v[1]
                out += v
        return out
    # loops == vertices order here (each face owns its 3 verts, loop i ↔ vertex i)
    for lname, attr in (('UVMap', 'UV0'), ('uv1', 'UV1'), ('uv2', 'UV2'), ('uv3', 'UV3')):
        uv = me.uv_layers.new(name=lname); uv.data.foreach_set('uv', flat(attr, 2, flip=True))
    ca = me.color_attributes.new(name='Col', type='FLOAT_COLOR', domain='CORNER')
    cols = []
    for A in accs:
        for c in A.C: cols += [c[0], c[1], c[2], 1.0]
    ca.data.foreach_set('color', cols)
    me.color_attributes.active_color = ca; me.color_attributes.render_color_index = 0
    ob = bpy.data.objects.new(name, me)
    for k, v in (props or {}).items(): ob[k] = v
    return ob

# ---- QA gate: EL4CTEO blender-asset-qa qa_check.py (MIT, cloned by the workflow at a pinned commit, not vendored) on welded
# copies of the segment's buildings (render profile, 5 mm coplanar eps as in the bake flow). z-fighting / floating parts
# are reported, not fatal: balconies, canopies, rooftop kit and string courses are separate shells touching the walls by
# design; anything else (degenerate faces, scale, missing / empty material slots) aborts the build.
QA = os.environ.get('EL4_QA'); QA_LOG = []
def qa_gate(name, objs):
    if not QA: return
    import bmesh
    sys.path.insert(0, QA); import qa_check
    cps = []
    for o in objs:
        c = o.copy(); c.data = o.data.copy(); c.name = 'qa_' + o.name; bpy.context.scene.collection.objects.link(c)
        bm = bmesh.new(); bm.from_mesh(c.data); bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-4); bm.to_mesh(c.data); bm.free(); cps.append(c)
    t = time.time(); r = qa_check.run(objects=[c.name for c in cps], profile='render', eps=0.005, uv=False, max_tris=300000)
    for c in cps: bpy.data.objects.remove(c, do_unlink=True)
    hard = [e for e in r['errors'] if not e.startswith(('z-fighting', 'floating'))]
    QA_LOG.append(dict(segment=name, passed=r['pass'], errors=len(r['errors']), hard=hard[:20], first=r['errors'][:12], warnings=r['warnings'][:12]))
    print('QA', name, '%.1fs' % (time.time() - t), 'pass', r['pass'], 'errors', len(r['errors']), 'hard', len(hard), flush=True)
    for e in r['errors'][:6]: print('QA  ', str(e)[:200], flush=True)
    if hard: raise SystemExit('qa_check gate failed: ' + '; '.join(map(str, hard[:5])))

t0 = time.time(); stats = dict(block=BLOCK, blender=bpy.app.version_string, segments=[], buildings=[])
# export uses the context scene: build everything in the default scene, one segment at a time
scene = bpy.context.scene
for o in list(scene.objects): bpy.data.objects.remove(o, do_unlink=True)
for name, parts, l1 in G.build_block(BLOCK):
    if ONLY and name != ONLY: continue
    objs = []
    for W, R, m in parts:
        props = dict(footprint_id=m['footprint_id'], floors=m['floors'], height_m=m['height_m'], flags=m['flags'] or [], style=m['style'], shop=m['shop'], roof=m['roof'])
        objs.append(mesh_from(m['footprint_id'], [W, R], [M_WALL, M_ROOF], props)); stats['buildings'].append(dict(m, segment=name))
    for o in objs: scene.collection.objects.link(o)
    vcw = {}
    if VCW: t1 = time.time(); weather_vc.weather_segment(objs, vcw); vcw['s'] = round(time.time() - t1, 1); print('VCW', name, vcw, flush=True)
    qa_gate(name, objs)
    for o in scene.objects: o.select_set(o in objs)
    p0 = os.path.join(OUT, 'blocks', name + '.glb')
    bpy.ops.export_scene.gltf(filepath=p0, export_format='GLB', use_selection=True, export_yup=True, export_apply=False,
                              export_texcoords=True, export_normals=True, export_tangents=False, export_materials='EXPORT',
                              export_vertex_color='ACTIVE', export_all_vertex_colors=False, export_attributes=False,
                              export_extras=True, export_animations=False, export_cameras=False, export_lights=False)
    tri0 = sum(len(o.data.polygons) for o in objs) if VCW else sum(W.ntri() + R.ntri() for W, R, m in parts)   # after the band bisect
    for o in objs: bpy.data.objects.remove(o, do_unlink=True)
    # LOD1: one object, plain prisms (walls city_vcw / roofs city_vc split by normal)
    LW, LR = G.Acc(), G.Acc()
    for t in range(l1.ntri()):
        dst = LR if all(abs(l1.P[t * 3 + j][1] - l1.P[t * 3][1]) < 1e-6 for j in range(3)) else LW
        for j in range(3):
            i = t * 3 + j; dst.P.append(l1.P[i]); dst.UV0.append(l1.UV0[i]); dst.C.append(l1.C[i]); dst.UV1.append(l1.UV1[i]); dst.UV2.append(l1.UV2[i]); dst.UV3.append(l1.UV3[i])
    ol = mesh_from(name + '_lod1', [LW, LR], [M_L1W, M_L1R], dict(segment=name, lod=1))
    scene.collection.objects.link(ol)
    for o in scene.objects: o.select_set(o == ol)
    p1 = os.path.join(OUT, 'blocks', name + '_lod1.glb')
    bpy.ops.export_scene.gltf(filepath=p1, export_format='GLB', use_selection=True, export_yup=True, export_apply=False,
                              export_texcoords=False, export_normals=True, export_tangents=False, export_materials='EXPORT',
                              export_vertex_color='ACTIVE', export_all_vertex_colors=False, export_attributes=False,
                              export_extras=True, export_animations=False, export_cameras=False, export_lights=False)
    bpy.data.objects.remove(ol, do_unlink=True)
    xs = [q[0] for W, R, m in parts for q in W.P + R.P]; zs = [q[2] for W, R, m in parts for q in W.P + R.P]
    stats['segments'].append(dict(id=name, file='%s.glb' % name, lod1='%s_lod1.glb' % name, n=len(parts), tris_lod0=tri0, tris_lod1=l1.ntri(),
                                  bytes_raw=os.path.getsize(p0), bytes_lod1_raw=os.path.getsize(p1),
                                  bbox=[round(min(xs), 1), round(min(zs), 1), round(max(xs), 1), round(max(zs), 1)],
                                  ids=[m['footprint_id'] for _, _, m in parts], draws_est=2, vcw=vcw, ac=[q for _, _, m in parts for q in m['ac']]))
    print('SEG', name, len(parts), 'tris', tri0, 'lod1', l1.ntri(), 'bytes', os.path.getsize(p0), flush=True)
stats['seconds'] = round(time.time() - t0, 1); stats['qa'] = QA_LOG; stats['kit'] = G.kit_roads(BLOCK)
json.dump(stats, open(os.path.join(OUT, 'blocks', BLOCK + '.json'), 'w'), ensure_ascii=False, indent=1)
print('DONE', BLOCK, len(stats['segments']), 'segments', stats['seconds'], 's', flush=True)
