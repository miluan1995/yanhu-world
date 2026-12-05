# 网上运城 bake-1 (own code, MIT like the repo). Cycles UV2 lightmaps for the 盐湖 structures and 钟楼.
#   blender -b --factory-startup -P bake_lm.py -- PACK_DIR OUT_DIR [--device OPTIX] [--spp-sun 256] [--spp-ao 1024]
#                                                  [--scale 1] [--groups a,b] [--sun-angle 0.53]
# PACK_DIR = pack/saltlake or pack/zhonglou (geo.bin + geo.json + uv2.bin). Geometry is built straight from the pack
# (triangles in the app's order, UV map "lm" = uv2.bin) — no unwrap, no import/export, version independent (4.2/4.3/5.x).
# Per target group one res² lightmap:  R = sun visibility (Cycles SHADOW bake, hero sun 07-15 12:30 北京)
#                                      G = ambient occlusion (Cycles AO bake, per-group distance)
#                                      B = 1 where a texel was baked (coverage), 0 in empty atlas space
# Output OUT_DIR/<pack>/lm_<group>.exr (float), lm_<group>.png (8-bit linear), preview/<group>.jpg, stats.json,
#        send/ (files ≤ 950 KB each, ready to attach to the reply mail).
import sys, os, json, math, time, subprocess
import numpy as np
import bpy

argv = sys.argv[sys.argv.index('--') + 1:]
PACK, OUT = os.path.abspath(argv[0]), os.path.abspath(argv[1])
def opt(k, d):
    return type(d)(argv[argv.index(k) + 1]) if k in argv else d
DEVICE = opt('--device', 'OPTIX'); SPP_SUN = opt('--spp-sun', 256); SPP_AO = opt('--spp-ao', 1024)
SCALE = opt('--scale', 1.0); ONLY = [g for g in opt('--groups', '').split(',') if g]; SUN_ANGLE = opt('--sun-angle', 0.53)
AO_DIST = {'arch': 4.0, 'platform': 3.0, 'cwrail': 4.0, 'zl_base': 3.0, 'zl_tower': 1.5, 'zl_ground': 4.0, 'zl_blocks': 2.0}
MARGIN = 8
G = json.load(open(os.path.join(PACK, 'geo.json')))
PNAME = os.path.basename(PACK.rstrip('/\\'))
OD = os.path.join(OUT, PNAME); os.makedirs(os.path.join(OD, 'preview'), exist_ok=True); os.makedirs(os.path.join(OD, 'send'), exist_ok=True)
T0 = time.time()
LOG = open(os.path.join(OD, 'bake.log'), 'w', encoding='utf-8')
def log(*a):
    s = '[bake %7.1fs] ' % (time.time() - T0) + ' '.join(str(x) for x in a); print(s, flush=True); LOG.write(s + '\n'); LOG.flush()

P = np.fromfile(os.path.join(PACK, 'geo.bin'), dtype='<f4').reshape(-1, 3)
P = np.stack([P[:, 0], -P[:, 2], P[:, 1]], axis=1)          # three (x, y up, z south) → blender (x, y north, z up)
UV = np.fromfile(os.path.join(PACK, 'uv2.bin'), dtype='<f4')

def vram():
    try: return int(subprocess.check_output(['nvidia-smi', '--query-gpu=memory.used', '--format=csv,noheader,nounits'], timeout=10).decode().split()[0])
    except Exception: return None

# ---- hero noon sun (same formula as tools/bake/bake_blender.py: app sun.js NOAA, 07-15 12:30 北京, 钟楼 origin) ----
def sun_dir(month=7, day=15, hh=12, mm=30, lat=35.01529, lon=110.99099, year=2026):
    import datetime
    utc = datetime.datetime(year, month, day, hh, mm, tzinfo=datetime.timezone.utc) - datetime.timedelta(hours=8)
    jd = utc.timestamp() / 86400.0 + 2440587.5; n = jd - 2451545.0
    L = (280.46 + 0.9856474 * n) % 360; g = math.radians((357.528 + 0.9856003 * n) % 360)
    lam = math.radians(L + 1.915 * math.sin(g) + 0.02 * math.sin(2 * g)); eps = math.radians(23.439 - 0.0000004 * n)
    dec = math.asin(math.sin(eps) * math.sin(lam)); ra = math.atan2(math.cos(eps) * math.sin(lam), math.cos(lam))
    gmst = (18.697374558 + 24.06570982441908 * n) % 24; ha = math.radians(gmst * 15 + lon) - ra; la = math.radians(lat)
    alt = math.asin(math.sin(la) * math.sin(dec) + math.cos(la) * math.cos(dec) * math.cos(ha))
    az = math.atan2(-math.sin(ha), math.tan(dec) * math.cos(la) - math.sin(la) * math.cos(ha)) % (2 * math.pi)
    return alt, az, (math.cos(alt) * math.sin(az), math.sin(alt), -math.cos(alt) * math.cos(az))
ALT, AZ, SD3 = sun_dir()
rot = G.get('rot_y', 0.0)   # zhonglou pack is tower-local: world = Ry(rot)·local → local = Ry(-rot)·world
c, s = math.cos(-rot), math.sin(-rot)
SD3 = (c * SD3[0] + s * SD3[2], SD3[1], -s * SD3[0] + c * SD3[2])
log('blender', bpy.app.version_string, 'pack', PNAME, 'sun alt %.2f az %.2f dir(three, pack frame) %s' % (math.degrees(ALT), math.degrees(AZ), tuple(round(x, 4) for x in SD3)))

# ---- scene ----
bpy.ops.wm.read_factory_settings(use_empty=True)
sc = bpy.context.scene; sc.render.engine = 'CYCLES'; cy = sc.cycles
dev_used = 'CPU'
if DEVICE != 'CPU':
    pr = bpy.context.preferences.addons['cycles'].preferences
    for typ in [DEVICE] + [t for t in ('OPTIX', 'CUDA') if t != DEVICE]:
        try:
            pr.compute_device_type = typ; pr.refresh_devices()
            gpus = [d for d in pr.devices if d.type == typ]
            if gpus:
                for d in pr.devices: d.use = d.type == typ
                cy.device = 'GPU'; dev_used = typ + ':' + ','.join(d.name for d in gpus); break
        except Exception as e: log('device', typ, 'failed', e)
log('device', dev_used)
cy.use_denoising = False                      # bakes are not denoised by Cycles; high spp instead (OIDN across UV islands smears seams)
cy.max_bounces = 4; cy.diffuse_bounces = 4
world = bpy.data.worlds.new('w'); sc.world = world; world.use_nodes = True
world.node_tree.nodes['Background'].inputs['Color'].default_value = (1, 1, 1, 1)
world.node_tree.nodes['Background'].inputs['Strength'].default_value = 1.0
sunL = bpy.data.lights.new('sun', 'SUN'); sunL.energy = 3.0; sunL.angle = math.radians(SUN_ANGLE)
sunO = bpy.data.objects.new('sun', sunL); sc.collection.objects.link(sunO)
from mathutils import Vector
sunO.rotation_mode = 'QUATERNION'; sunO.rotation_quaternion = Vector((SD3[0], -SD3[2], SD3[1])).normalized().to_track_quat('Z', 'Y')

grey = bpy.data.materials.new('bake_grey'); grey.use_nodes = True
grey.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = (0.35, 0.33, 0.30, 1)
grey.node_tree.nodes['Principled BSDF'].inputs['Roughness'].default_value = 0.9

def tri_mesh(name, tris, uv=None):
    n = len(tris) // 3
    me = bpy.data.meshes.new(name)
    me.vertices.add(n * 3); me.vertices.foreach_set('co', tris.reshape(-1).astype(np.float32))
    me.loops.add(n * 3); me.loops.foreach_set('vertex_index', np.arange(n * 3, dtype=np.int32))
    me.polygons.add(n); me.polygons.foreach_set('loop_start', np.arange(0, n * 3, 3, dtype=np.int32))
    me.update(calc_edges=True)
    if uv is not None:
        l = me.uv_layers.new(name='lm'); l.data.foreach_set('uv', uv.reshape(-1).astype(np.float32))
    me.materials.append(grey)
    ob = bpy.data.objects.new(name, me); sc.collection.objects.link(ob); return ob

groups = {}
occ = []
dbl = []
for o in G['objects']:
    t = P[o['offset'] // 3: o['offset'] // 3 + o['ntri'] * 3]
    if o['role'] == 'target':
        u = UV[o['uv2_offset']: o['uv2_offset'] + o['ntri'] * 6].copy()
        groups.setdefault(o['group'], []).append([t.copy(), u, o.get('res', 2048), bool(o.get('double'))])
    else: occ.append(t)
if PNAME == 'zhonglou':   # surroundings ground (render-only, like zhonglou.py's render_ground)
    q = np.array([[-600, -600, -0.06], [600, -600, -0.06], [600, 600, -0.06], [-600, -600, -0.06], [600, 600, -0.06], [-600, 600, -0.06]], np.float32)
    occ.append(q)
occ_ob = tri_mesh('occluders', np.concatenate(occ))
log('occluder tris', sum(len(x) for x in occ) // 3)

# ---- DoubleSide targets (app material side: DoubleSide, e.g. retaining walls, kerbs): the app shades the visible side, the bake
# shades the winding side. Orient each such triangle toward its more open side (8 short rays per side against every object,
# 2 m), swapping corners 1↔2 together with their uv (vertex↔uv pairs stay intact → the app's corner order is unaffected).
from mathutils import Vector as V3
def open_score(c, n, deps):
    hits = 0
    for k in range(8):
        a = 2 * math.pi * k / 8; tng = n.orthogonal().normalized(); bt = n.cross(tng)
        d = (n * 0.8 + (tng * math.cos(a) + bt * math.sin(a)) * 0.6).normalized()
        if sc.ray_cast(deps, c + n * 0.01, d, distance=2.0)[0]: hits += 1
    return hits
tmp = [tri_mesh('tmp_' + g, np.concatenate([p[0] for p in ps])) for g, ps in groups.items()]
bpy.context.view_layer.update(); deps = bpy.context.evaluated_depsgraph_get()
nflip = 0; ndbl = 0
for g, ps in groups.items():
    for p in ps:
        if not p[3]: continue
        t = p[0].reshape(-1, 3, 3); u = p[1].reshape(-1, 3, 2)
        for i in range(len(t)):
            a, b, c3 = (V3(x) for x in t[i]); n = (b - a).cross(c3 - a)
            if n.length < 1e-9: continue
            n.normalize(); cc = (a + b + c3) / 3; ndbl += 1
            if open_score(cc, -n, deps) < open_score(cc, n, deps):
                t[i, [1, 2]] = t[i, [2, 1]]; u[i, [1, 2]] = u[i, [2, 1]]; nflip += 1
        p[0] = t.reshape(-1, 3); p[1] = u.reshape(-1)
for o in tmp: bpy.data.objects.remove(o)
log('double-sided target tris', ndbl, 'flipped toward the open side', nflip)
# ---- lift targets 2 cm along their face normals: coplanar app surfaces (walks meeting the 观景台 top, plinths on the deck)
# would otherwise black out the AO/shadow rays that start inside them
for g, ps in groups.items():
    for p in ps:
        t = p[0].reshape(-1, 3, 3); n = np.cross(t[:, 1] - t[:, 0], t[:, 2] - t[:, 0]); n /= np.linalg.norm(n, axis=1, keepdims=True) + 1e-12
        p[0] = (t + n[:, None, :] * 0.02).reshape(-1, 3).astype(np.float32)

stats = dict(pack=PNAME, blender=bpy.app.version_string, device=dev_used, spp_sun=SPP_SUN, spp_ao=SPP_AO, scale=SCALE,
             sun=dict(alt_deg=round(math.degrees(ALT), 2), az_deg=round(math.degrees(AZ), 2), angle_deg=SUN_ANGLE, date='07-15 12:30 Beijing'),
             vram_start_mib=vram(), groups={})
bake_ok = True
for gname, parts in groups.items():
    if ONLY and gname not in ONLY: continue
    res = max(32, int(parts[0][2] * SCALE))
    ob = tri_mesh('lm_' + gname, np.concatenate([p[0] for p in parts]), np.concatenate([p[1] for p in parts]))
    mt = bpy.data.materials.new('mt_' + gname); mt.use_nodes = True; ob.data.materials[0] = mt
    nt = mt.node_tree; tn = nt.nodes.new('ShaderNodeTexImage'); uvn = nt.nodes.new('ShaderNodeUVMap'); uvn.uv_map = 'lm'
    nt.links.new(uvn.outputs['UV'], tn.inputs['Vector']); nt.nodes.active = tn
    nt.nodes['Principled BSDF'].inputs['Base Color'].default_value = (0.35, 0.33, 0.30, 1)
    imgs = {}
    for ch in ('sun', 'ao', 'mask'):
        im = bpy.data.images.new('%s_%s' % (gname, ch), res, res, float_buffer=True, alpha=False)
        im.colorspace_settings.name = 'Non-Color'; imgs[ch] = im
    for o2 in sc.objects: o2.select_set(False)
    ob.select_set(True); bpy.context.view_layer.objects.active = ob
    g = dict(res=res, tris=sum(len(p[0]) for p in parts) // 3, ao_distance=AO_DIST.get(gname, 3.0))
    try:
        tn.image = imgs['sun']; cy.samples = SPP_SUN; t = time.time()
        bpy.ops.object.bake(type='SHADOW', margin=MARGIN, margin_type='EXTEND', use_clear=True, uv_layer='lm')
        g['sun_s'] = round(time.time() - t, 1)
        world.light_settings.distance = AO_DIST.get(gname, 3.0)
        tn.image = imgs['ao']; cy.samples = SPP_AO; t = time.time()
        bpy.ops.object.bake(type='AO', margin=MARGIN, margin_type='EXTEND', use_clear=True, uv_layer='lm')
        g['ao_s'] = round(time.time() - t, 1)
        # coverage: bake a constant white emission with no margin → 1 inside triangles, 0 elsewhere
        em = nt.nodes.new('ShaderNodeEmission'); em.inputs['Color'].default_value = (1, 1, 1, 1)
        out = nt.nodes['Material Output']; old = out.inputs['Surface'].links[0].from_socket
        nt.links.new(em.outputs['Emission'], out.inputs['Surface']); nt.nodes.active = tn
        tn.image = imgs['mask']; cy.samples = 1
        bpy.ops.object.bake(type='EMIT', margin=0, use_clear=True, uv_layer='lm')
        nt.links.new(old, out.inputs['Surface'])
    except Exception as e:
        log('BAKE FAILED', gname, repr(e)); g['error'] = repr(e); stats['groups'][gname] = g; bake_ok = False; continue
    px = {}
    for ch, im in imgs.items():
        a = np.empty(res * res * 4, np.float32); im.pixels.foreach_get(a); px[ch] = a.reshape(res, res, 4)[..., 0]
    m = px['mask'] > 0.5
    R, Gc = np.clip(px['sun'], 0, 1), np.clip(px['ao'], 0, 1)
    out = np.zeros((res, res, 4), np.float32); out[..., 0] = R; out[..., 1] = Gc; out[..., 2] = m; out[..., 3] = 1
    for k, a in (('sun', R), ('ao', Gc)):
        v = a[m] if m.any() else a.reshape(-1)
        g[k] = dict(mean=round(float(v.mean()), 4), p1=round(float(np.percentile(v, 1)), 4), p50=round(float(np.percentile(v, 50)), 4), lt_0_5=round(float((v < 0.5).mean()), 4))
    g['coverage'] = round(float(m.mean()), 4)
    # sanity: a black/flat map with exit 0 happened before (GPU3 任务3) → flag it
    g['suspect'] = bool(g['ao']['mean'] < 0.2 or g['ao']['p1'] > 0.999 or g['coverage'] < 0.02)
    if g['suspect']: bake_ok = False
    ex = bpy.data.images.new('lm_' + gname, res, res, float_buffer=True, alpha=True); ex.colorspace_settings.name = 'Non-Color'
    ex.pixels.foreach_set(out.reshape(-1))
    ex.filepath_raw = os.path.join(OD, 'lm_%s.exr' % gname); ex.file_format = 'OPEN_EXR'; ex.save()
    b8 = bpy.data.images.new('lm8_' + gname, res, res, alpha=False); b8.colorspace_settings.name = 'Non-Color'
    b8.pixels.foreach_set(out.reshape(-1)); b8.filepath_raw = os.path.join(OD, 'lm_%s.png' % gname); b8.file_format = 'PNG'; b8.save()
    # send/: ≤ 950 KB per file (mail channel limit 1 MB): PNG → lossless WEBP → separate R / G grayscale PNG → JPEG q95 R/G
    sent = []
    def save_as(img, path, fmt, **kw):
        img.filepath_raw = path; img.file_format = fmt
        for k2, v2 in kw.items(): setattr(img, k2, v2) if hasattr(img, k2) else None
        img.save(); return os.path.getsize(path)
    p = os.path.join(OD, 'send', 'lm_%s.png' % gname)
    import shutil; shutil.copy(os.path.join(OD, 'lm_%s.png' % gname), p)
    if os.path.getsize(p) > 950_000:
        os.remove(p); p = os.path.join(OD, 'send', 'lm_%s.webp' % gname)
        sc.render.image_settings.file_format = 'WEBP'; sc.render.image_settings.quality = 100; sc.render.image_settings.color_mode = 'RGB'
        try: b8.save_render(p, scene=sc)
        except Exception as e: log('webp failed', e)
        if not os.path.exists(p) or os.path.getsize(p) > 950_000:
            if os.path.exists(p): os.remove(p)
            for ci, ch in ((0, 'R'), (1, 'G')):
                one = np.zeros((res, res, 4), np.float32); one[..., 0] = one[..., 1] = one[..., 2] = out[..., ci]; one[..., 3] = 1
                im1 = bpy.data.images.new('%s_%s' % (gname, ch), res, res, alpha=False); im1.colorspace_settings.name = 'Non-Color'
                im1.pixels.foreach_set(one.reshape(-1))
                q = os.path.join(OD, 'send', 'lm_%s_%s.png' % (gname, ch)); sc.render.image_settings.file_format = 'PNG'
                sc.render.image_settings.color_mode = 'BW'; sc.render.image_settings.color_depth = '8'; im1.save_render(q, scene=sc)
                if os.path.getsize(q) > 950_000:
                    os.remove(q); q = q[:-4] + '.jpg'; sc.render.image_settings.file_format = 'JPEG'; sc.render.image_settings.quality = 95; im1.save_render(q, scene=sc)
                sent.append(os.path.basename(q))
            mk = os.path.join(OD, 'send', 'lm_%s_mask.png' % gname)
            onem = np.zeros((res, res, 4), np.float32); onem[..., :3] = m[..., None]; onem[..., 3] = 1
            imm = bpy.data.images.new('%s_m' % gname, res, res, alpha=False); imm.colorspace_settings.name = 'Non-Color'; imm.pixels.foreach_set(onem.reshape(-1))
            sc.render.image_settings.file_format = 'PNG'; sc.render.image_settings.color_mode = 'BW'; imm.save_render(mk, scene=sc); sent.append(os.path.basename(mk))
        else: sent.append(os.path.basename(p))
    else: sent.append(os.path.basename(p))
    g['send'] = {f: os.path.getsize(os.path.join(OD, 'send', f)) for f in sent}
    # preview 512 px JPEG (R/G side by side is in the PNG itself; preview = RGB as is)
    pv = b8.copy(); pv.scale(min(512, res), min(512, res)); sc.render.image_settings.file_format = 'JPEG'; sc.render.image_settings.quality = 85
    sc.render.image_settings.color_mode = 'RGB'; pv.save_render(os.path.join(OD, 'preview', '%s.jpg' % gname), scene=sc)
    g['vram_mib'] = vram()
    stats['groups'][gname] = g; log('GROUP', gname, json.dumps(g, ensure_ascii=False))
    bpy.data.objects.remove(ob)
stats['total_s'] = round(time.time() - T0, 1); stats['ok'] = bake_ok
json.dump(stats, open(os.path.join(OD, 'stats.json'), 'w'), indent=1, ensure_ascii=False)
import shutil; shutil.copy(os.path.join(OD, 'stats.json'), os.path.join(OD, 'send', 'stats_%s.json' % PNAME))
log('DONE ok=%s total %.1fs' % (bake_ok, stats['total_s']))
