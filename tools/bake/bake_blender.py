# Own code (MIT like the repo). Blender 4.x (Cycles, CPU) top-down bake of sun shadow + sky occlusion for the ?sl=1 strip.
# usage: blender -b --factory-startup -P tools/bake/bake_blender.py -- IN_DIR OUT_DIR [scale]
#   IN_DIR/geo.bin + geo.json from tools/bake/export_geo.mjs (the app's own meshes, three.js world space).
# Method (no UVs needed): an orthographic camera looks straight down over each region; only receiver surfaces are visible
# to it (terrain, causeway deck/walls, dykes, buildings), casters (trees, lamps, villages, wind turbines) are hidden from
# the camera but cast shadows. Every surface is white Lambert and light bounces are 0, so each render is direct light only.
# Four renders per region:
#   A sun, everything casts      B sun, only the DEM surfaces cast      → sun visibility  = A / B
#   C sky, everything casts      D sky, only the DEM surfaces cast      → sky occlusion   = C / D
# The ratio cancels N·L, the receiver's albedo and the DEM's own terrain shading (the app shades the DEM itself), so the map
# holds only what the app lacks: contact shadows + occlusion from the strip's objects and the villages beyond CSM range.
# Output: OUT_DIR/<region>.png (R = sun visibility, G = sky occlusion, B = 255 where a receiver was seen) + bake.json.
import bpy, json, math, os, sys, time
import numpy as np

argv = sys.argv[sys.argv.index('--') + 1:]
IN, OUT = argv[0], argv[1]
SCALE = float(argv[2]) if len(argv) > 2 else 1.0
os.makedirs(OUT, exist_ok=True)
T0 = time.time()
log = lambda *a: print('[bake %6.1fs]' % (time.time() - T0), *a, flush=True)

G = json.load(open(os.path.join(IN, 'geo.json')))
P = np.fromfile(os.path.join(IN, 'geo.bin'), dtype='<f4').reshape(-1, 3)
# three (x east, y up, z south) → blender (x, y north, z up)
P = np.stack([P[:, 0], -P[:, 2], P[:, 1]], axis=1).astype(np.float32)

# ---- hero noon sun: app main.js simDate() with ?sl=1 → 07-15 12:30 北京, sun.js NOAA formula, at the 钟楼 origin ----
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
    three = (math.cos(alt) * math.sin(az), math.sin(alt), -math.cos(alt) * math.cos(az))
    return alt, az, three
ALT, AZ, SD3 = sun_dir()
log('sun alt %.2f° az %.2f° dir(three) %s' % (math.degrees(ALT), math.degrees(AZ), tuple(round(c, 4) for c in SD3)))

# ---- scene ----
bpy.ops.wm.read_factory_settings(use_empty=True)
sc = bpy.context.scene
sc.render.engine = 'CYCLES'
cy = sc.cycles
cy.device = 'CPU'; cy.max_bounces = 0; cy.diffuse_bounces = 0; cy.glossy_bounces = 0; cy.transmission_bounces = 0
cy.use_adaptive_sampling = False; cy.caustics_reflective = cy.caustics_refractive = False
sc.render.film_transparent = True
sc.render.threads_mode = 'AUTO'
sc.view_settings.view_transform = 'Standard'; sc.view_settings.look = 'None'
sc.render.image_settings.file_format = 'OPEN_EXR'; sc.render.image_settings.color_depth = '32'
sc.render.image_settings.color_mode = 'RGBA'

white = bpy.data.materials.new('white'); white.use_nodes = True
nt = white.node_tree; nt.nodes.clear()
d = nt.nodes.new('ShaderNodeBsdfDiffuse'); d.inputs['Color'].default_value = (1, 1, 1, 1)
o = nt.nodes.new('ShaderNodeOutputMaterial'); nt.links.new(d.outputs[0], o.inputs[0])

def make_obj(name, tris):
    n = len(tris) // 3
    me = bpy.data.meshes.new(name)
    me.vertices.add(n * 3); me.vertices.foreach_set('co', tris.reshape(-1))
    me.loops.add(n * 3); me.loops.foreach_set('vertex_index', np.arange(n * 3, dtype=np.int32))
    me.polygons.add(n); me.polygons.foreach_set('loop_start', np.arange(0, n * 3, 3, dtype=np.int32))
    me.update(calc_edges=False); me.materials.append(white)
    ob = bpy.data.objects.new(name, me); sc.collection.objects.link(ob); return ob

objs = {}
for role in ('dem', 'recv', 'occ'):
    idx = [g for g in G['groups'] if g['role'] == role]
    if not idx: continue
    tris = np.concatenate([P[g['offset'] // 3: g['offset'] // 3 + g['ntri'] * 3] for g in idx])
    objs[role] = make_obj('bake_' + role, tris); log(role, len(tris) // 3, 'tris')
if 'occ' in objs: objs['occ'].visible_camera = False

sunL = bpy.data.lights.new('sun', 'SUN'); sunL.energy = 1.0; sunL.angle = math.radians(0.53)
sunO = bpy.data.objects.new('sun', sunL); sc.collection.objects.link(sunO)
from mathutils import Vector
sbl = Vector((SD3[0], -SD3[2], SD3[1])).normalized()
sunO.rotation_mode = 'QUATERNION'; sunO.rotation_quaternion = sbl.to_track_quat('Z', 'Y')
world = bpy.data.worlds.new('w'); sc.world = world; world.use_nodes = True
bg = world.node_tree.nodes['Background']

cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam')); sc.collection.objects.link(cam); sc.camera = cam
cam.data.type = 'ORTHO'; cam.data.clip_start = 1.0; cam.data.clip_end = 20000.0

def render(path, mode, samples, cast_all, denoise):
    sunL.energy = 1.0 if mode == 'sun' else 0.0
    sunO.hide_render = mode != 'sun'
    bg.inputs['Strength'].default_value = 1.0 if mode == 'sky' else 0.0
    bg.inputs['Color'].default_value = (1, 1, 1, 1)
    for r in ('recv', 'occ'):
        if r in objs: objs[r].visible_shadow = cast_all
    cy.samples = samples; cy.use_denoising = denoise
    if denoise: cy.denoiser = 'OPENIMAGEDENOISE'
    sc.render.filepath = path
    t = time.time(); bpy.ops.render.render(write_still=True); log('render', os.path.basename(path), '%.1fs' % (time.time() - t))
    img = bpy.data.images.load(path); a = np.empty(img.size[0] * img.size[1] * 4, dtype=np.float32)
    img.pixels.foreach_get(a); W, H = img.size; bpy.data.images.remove(img)
    return a.reshape(H, W, 4)[::-1]   # blender pixels are bottom-up → row 0 = top = north

def region(name, x0, x1, z0, z1, px, s_sun, s_sky):
    px = px / SCALE
    W, H = int(round((x1 - x0) / px)), int(round((z1 - z0) / px)); x1 = x0 + W * px; z1 = z0 + H * px
    sc.render.resolution_x, sc.render.resolution_y, sc.render.resolution_percentage = W, H, 100
    cam.data.ortho_scale = max(W, H) * px; cam.data.sensor_fit = 'AUTO'
    cam.location = ((x0 + x1) / 2, -(z0 + z1) / 2, 6000.0); cam.rotation_euler = (0, 0, 0)
    log('region', name, W, 'x', H, '@', px, 'm/px')
    tmp = os.path.join(OUT, '_' + name)
    A = render(tmp + '_A.exr', 'sun', s_sun, True, False)
    B = render(tmp + '_B.exr', 'sun', s_sun, False, False)
    C = render(tmp + '_C.exr', 'sky', s_sky, True, True)
    D = render(tmp + '_D.exr', 'sky', s_sky, False, True)
    seen = B[..., 3] > 0.5
    lum = lambda X: X[..., :3].mean(-1)
    for k, X in zip('ABCD', (A, B, C, D)): log('  %s lum mean %.4f p1 %.4f p99 %.4f alpha %.3f' % (k, lum(X).mean(), *np.percentile(lum(X), [1, 99]), X[..., 3].mean()))
    vis = np.where(seen & (lum(B) > 1e-4), lum(A) / np.maximum(lum(B), 1e-4), 1.0).clip(0, 1)
    ao = np.where(seen & (lum(D) > 1e-4), lum(C) / np.maximum(lum(D), 1e-4), 1.0).clip(0, 1)
    rgb = np.stack([vis, ao, seen.astype(np.float32)], -1)
    out = bpy.data.images.new(name, W, H, alpha=False, float_buffer=False)
    rgba = np.concatenate([rgb, np.ones((H, W, 1), np.float32)], -1)[::-1].reshape(-1)
    out.pixels.foreach_set(rgba.astype(np.float32)); out.filepath_raw = os.path.join(OUT, name + '.png'); out.file_format = 'PNG'
    out.colorspace_settings.name = 'Non-Color'; out.save()
    if SCALE < 1:   # quick test: keep the raw renders (debug)
        for f in 'ABCD': os.rename(tmp + '_%s.exr' % f, os.path.join(OUT, 'dbg_%s_%s.exr' % (name, f)))
    else:
        for f in 'ABCD': os.remove(tmp + '_%s.exr' % f)
    st = dict(w=W, h=H, x0=x0, x1=x1, z0=z0, z1=z1, px=px, seen=float(seen.mean()),
              vis_mean_seen=float(vis[seen].mean()) if seen.any() else 1, ao_mean_seen=float(ao[seen].mean()) if seen.any() else 1,
              vis_lt_05=float((vis[seen] < 0.5).mean()) if seen.any() else 0, ao_lt_08=float((ao[seen] < 0.8).mean()) if seen.any() else 0)
    log('stats', name, json.dumps(st)); return st

E = G['extent']
meta = dict(sun=dict(alt_deg=math.degrees(ALT), az_deg=math.degrees(AZ), dir_three=SD3, date='07-15 12:30 Beijing'), regions={})
# strip: the app's terrain extent at 1 m/px; villages/plain band (sl-villages bbox + margin) at 5 m/px
meta['regions']['strip'] = region('strip', E['x0'], E['x1'], E['z0'], E['z1'], 1.0, 16, 48)
meta['regions']['plain'] = region('plain', -8400.0, 12400.0, 1000.0, 12100.0, 5.0, 8, 48)
json.dump(meta, open(os.path.join(OUT, 'bake.json'), 'w'), indent=1)
log('done')
