# bake-1 (own code, MIT like the repo). Blender 4.x headless, run locally (light CPU, no rendering):
#   blender -b --factory-startup -P prep_lm.py -- pack/saltlake
# Builds one object per target group from geo.bin/geo.json (triangles in app order), welds it, cuts seams
# (sharp edges > 45° (hex balusters open up, every island disk-like) + 12 m spatial cells so km-long ribbons become packable strips), angle-based unwrap,
# equalised island scale, packed into a res² atlas with a pixel margin. Writes uv2.bin (float32 u,v per corner, app order,
# all target objects concatenated in geo.json order) and records uv2_offset / texel density in geo.json.
import sys, os, json, math, time
import numpy as np
import bpy, bmesh

argv = sys.argv[sys.argv.index('--') + 1:]
D = argv[0]
RES = {'arch': 1024, 'platform': 2048, 'cwrail': 2048}
MARGIN_PX = 6
CELL = 12.0
G = json.load(open(os.path.join(D, 'geo.json')))
P = np.fromfile(os.path.join(D, 'geo.bin'), dtype='<f4').reshape(-1, 3)
bpy.ops.wm.read_factory_settings(use_empty=True)
t0 = time.time()
groups = {}
for o in G['objects']:
    if o['role'] == 'target': groups.setdefault(o['group'], []).append(o)
uv_all = {}
stats = {}
ONLY = argv[1].split(',') if len(argv) > 1 else list(groups)
for gname, objs in groups.items():
    if gname not in ONLY:
        if not os.path.exists(os.path.join(D, 'uvst_%s.json' % gname)): continue
        st = json.load(open(os.path.join(D, 'uvst_%s.json' % gname))); stats[gname] = st
        uv = np.load(os.path.join(D, 'uv_%s.npy' % gname)); k = 0
        for o in objs: uv_all[o['key']] = uv[k:k + o['ntri']]; k += o['ntri']
        continue
    tri = np.concatenate([P[o['offset'] // 3: o['offset'] // 3 + o['ntri'] * 3] for o in objs]).reshape(-1, 3, 3)
    nt = len(tri)
    # three (x, y up, z south) → blender (x, y north, z up)
    tb = np.stack([tri[..., 0], -tri[..., 2], tri[..., 1]], axis=-1)
    key = np.round(tb.reshape(-1, 3) / 1e-4).astype(np.int64)
    uniq, inv = np.unique(key, axis=0, return_inverse=True)
    inv = inv.reshape(-1, 3)
    verts = (uniq * 1e-4).tolist(); faces = []
    for t in range(nt):
        a, b, c = inv[t]
        if a == b or b == c or a == c:   # degenerate after welding → give it its own verts (keeps face order and count)
            base = len(verts); verts.extend(tb[t].tolist()); faces.append((base, base + 1, base + 2))
        else: faces.append((int(a), int(b), int(c)))
    me = bpy.data.meshes.new('lm_' + gname); me.from_pydata(verts, [], faces); me.update()
    assert len(me.polygons) == nt, (gname, len(me.polygons), nt)
    ob = bpy.data.objects.new('lm_' + gname, me); bpy.context.scene.collection.objects.link(ob)
    bm = bmesh.new(); bm.from_mesh(me); bm.faces.ensure_lookup_table()
    cent = tb.mean(axis=1); cell = np.floor(cent / CELL).astype(np.int64)
    nsharp = ncell = 0
    for e in bm.edges:
        if len(e.link_faces) != 2: e.seam = True; continue
        f0, f1 = e.link_faces
        if f0.normal.angle(f1.normal, 0.0) > math.radians(45): e.seam = True; nsharp += 1
        elif (cell[f0.index] != cell[f1.index]).any(): e.seam = True; ncell += 1
    bm.to_mesh(me); bm.free()
    uvl = me.uv_layers.new(name='lm')
    bpy.context.view_layer.objects.active = ob; ob.select_set(True)
    bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT')
    me.uv_layers.active = uvl; bpy.context.scene.tool_settings.use_uv_select_sync = True
    r1 = bpy.ops.uv.unwrap(method='ANGLE_BASED', margin=0.0)
    r2 = bpy.ops.uv.average_islands_scale()
    r3 = bpy.ops.uv.pack_islands(rotate=True, shape_method='AABB', margin_method='FRACTION', margin=MARGIN_PX / RES[gname])
    print('OPS', gname, r1, r2, r3, bpy.context.mode, flush=True)
    bpy.ops.object.mode_set(mode='OBJECT'); ob.select_set(False)
    uv = np.empty(len(me.loops) * 2, dtype=np.float32); me.uv_layers['lm'].data.foreach_get('uv', uv); uv = uv.reshape(-1, 3, 2)
    # loops are in face order, 3 per triangle, corner order = from_pydata order → app corner order
    assert uv.shape[0] == nt
    lo, hi = float(uv.min()), float(uv.max())
    a3 = np.linalg.norm(np.cross(tb[:, 1] - tb[:, 0], tb[:, 2] - tb[:, 0]), axis=1).sum() / 2
    e1 = uv[:, 1] - uv[:, 0]; e2 = uv[:, 2] - uv[:, 0]; au = np.abs(e1[:, 0] * e2[:, 1] - e1[:, 1] * e2[:, 0]).sum() / 2
    tpm = math.sqrt(au * RES[gname] ** 2 / max(a3, 1e-9))
    stats[gname] = dict(tris=nt, res=RES[gname], area_m2=round(float(a3), 1), uv_fill=round(float(au), 3), texels_per_m=round(tpm, 1),
                        uv_min=round(lo, 4), uv_max=round(hi, 4), seams_sharp=nsharp, seams_cell=ncell)
    print('GROUP', gname, stats[gname], flush=True)
    np.save(os.path.join(D, 'uv_%s.npy' % gname), uv); json.dump(stats[gname], open(os.path.join(D, 'uvst_%s.json' % gname), 'w'))
    k = 0
    for o in objs:
        uv_all[o['key']] = uv[k:k + o['ntri']]; k += o['ntri']
if any(g not in stats for g in groups): print('PARTIAL', list(stats)); sys.exit(0)
# write uv2.bin in geo.json object order
off = 0; chunks = []
for o in G['objects']:
    if o['role'] != 'target': continue
    u = uv_all[o['key']].reshape(-1); o['uv2_offset'] = off; off += len(u); chunks.append(u)
    o['res'] = RES[o['group']]
np.concatenate(chunks).astype('<f4').tofile(os.path.join(D, 'uv2.bin'))
G['uv2'] = dict(file='uv2.bin', layout='float32 u,v per triangle corner, target objects in this file order, app triangle order; v up (Blender/glTF-flipped? no: Blender UV, v=0 bottom)',
                groups=stats, margin_px=MARGIN_PX, made_with='Blender %s angle-based unwrap + pack_islands' % bpy.app.version_string)
json.dump(G, open(os.path.join(D, 'geo.json'), 'w'), indent=1)
print('DONE', round(time.time() - t0, 1), 's', flush=True)
