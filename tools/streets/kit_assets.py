"""Street kit assets for ?streets=1 (streets-wip). Run locally once; outputs are small and committed (like decals_cc0.webp):
  app/public/tex/streets/kit_c.webp   1024² colour atlas (RGB; roughness = per-tile constant in streets.js) of the street-surface / prop tiles
  app/public/tex/streets/kit_n.webp   1024² OpenGL normal atlas (same layout)
  app/public/tex/streets/fac_c.webp   1024² facade-detail atlas, 2×2 × 512 (luminance detail, RGB grey)
  app/public/tex/streets/fac_n.webp   1024² facade-detail normal atlas
  app/public/tex/streets/kit_props.glb  guardrail / bollard / tree grate / AC unit meshes (no materials; uv only on the AC)
Every source is CC0 1.0 (see CREDITS.md "streets-2"): CGBookcase (Dorian Zgraggen), ambientCG (Lennart Demes),
The Base Mesh (Tim Steer), 3dmodelscc0 City Environment Pack. Usage: python3 kit_assets.py CC0_DIR PROPS_DIR OUT_DIR
(PROPS_DIR = the four glbs after gltfpack -si … -noq -kv: guardrail 0.3, bollard 0.3, grate 0.12, AC 0.12; then gltfpack -cc -kn -km -kv -noq).
Layout (px, x y w h) = RECTS below; streets.js KIT_RECTS must match.
"""
import io, json, os, struct, sys
import numpy as np
from PIL import Image

CC0, PROPS, OUT = sys.argv[1:4]
CG = os.path.join(CC0, 'textures', 'cgbookcase'); AC = os.path.join(CC0, 'textures', 'ambientcg')
RECTS = {   # kit atlas, px in a 1024² image
    'road':    (0, 0, 1024, 256),     # two-lane-road-cracks-01, one lane band (rows 56–496 of 1024: between edge line and centre dashes)
    'paving':  (0, 256, 512, 512),    # paving-stone-09 (stretcher-bond pavers ≈ 透水砖)
    'granite': (512, 256, 256, 256),  # granite-03-small (kerb)
    'tact5':   (768, 256, 256, 256),  # ambientCG TactilePaving005 (行进 bars)
    'tact3':   (512, 512, 256, 256),  # ambientCG TactilePaving003 (提示 dots)
    'steel':   (768, 512, 256, 256),  # galvanized-steel-01 (guardrail / tree grate, tinted)
    'ac':      (0, 768, 256, 256),    # AC_Unit_Outdoor colour (3dmodelscc0)
    'conc':    (256, 768, 256, 256),  # stucco-wall-01 (bollard concrete)
}
FAC = {'tile_w': (0, 0), 'tile_l': (512, 0), 'stucco': (0, 512), 'steel_c': (512, 512)}   # 512² cells

def load(p, mode='RGB'): return Image.open(p).convert(mode)
def put(dst, im, r):
    x, y, w, h = r; dst.paste(im.resize((w, h), Image.LANCZOS), (x, y))

def kit():
    C = Image.new('RGBA', (1024, 1024), (128, 128, 128, 230)); N = Image.new('RGB', (1024, 1024), (128, 128, 255))
    def tile(key, col, nor, rough=None, crop=None, tint=None):
        c = load(col); n = load(nor); r = load(rough, 'L') if rough else Image.new('L', c.size, 220)
        if crop: c, n, r = c.crop(crop), n.crop(crop), r.crop(crop)
        if tint is not None:
            a = np.asarray(c).astype(np.float32) * np.array(tint, np.float32); c = Image.fromarray(np.clip(a, 0, 255).astype(np.uint8))
        x, y, w, h = RECTS[key]; cc = c.resize((w, h), Image.LANCZOS).convert('RGBA'); cc.putalpha(r.resize((w, h), Image.LANCZOS))
        C.paste(cc, (x, y)); put(N, n, RECTS[key])
    j = lambda d, s, m: os.path.join(CG, d, '%s_%s_%s.jpg' % (d, s, m))
    a = lambda d, m: os.path.join(AC, d, '%s_1K-JPG_%s.jpg' % (d, m))
    tile('road', j('two-lane-road-cracks-01', '2k', 'color'), j('two-lane-road-cracks-01', '2k', 'nor_gl'), j('two-lane-road-cracks-01', '2k', 'rough'), crop=(0, 56, 2048, 496))
    tile('paving', j('paving-stone-09', '1k', 'color'), j('paving-stone-09', '1k', 'nor_gl'), j('paving-stone-09', '1k', 'rough'), tint=(0.93, 0.96, 1.02))   # 【估】 cooler grey 透水砖
    tile('granite', j('granite-03-small', '1k', 'color'), j('granite-03-small', '1k', 'nor_gl'), j('granite-03-small', '1k', 'rough'))
    tile('tact5', a('TactilePaving005', 'Color'), a('TactilePaving005', 'NormalGL'), a('TactilePaving005', 'Roughness'))
    tile('tact3', a('TactilePaving003', 'Color'), a('TactilePaving003', 'NormalGL'), a('TactilePaving003', 'Roughness'))
    tile('steel', j('galvanized-steel-01', '1k', 'color'), j('galvanized-steel-01', '1k', 'nor_gl'), j('galvanized-steel-01', '1k', 'rough'))
    tile('conc', j('stucco-wall-01', '1k', 'color'), j('stucco-wall-01', '1k', 'nor_gl'), j('stucco-wall-01', '1k', 'rough'))
    # AC unit: images embedded in its glb (colour, normal, MR with G = roughness)
    ims = glb_images(os.path.join(PROPS, 'AC_Unit_Outdoor.glb'))
    c, n, mr = [Image.open(io.BytesIO(ims[k])) for k in ('AC_Unit_Outdoor_color.jpg', 'AC_Unit_Outdoor_nor_gl.jpg', 'AC_Unit_Outdoor_mr.jpg')]
    x, y, w, h = RECTS['ac']; cc = c.convert('RGB').resize((w, h), Image.LANCZOS).convert('RGBA'); cc.putalpha(mr.convert('RGB').split()[1].resize((w, h), Image.LANCZOS))
    C.paste(cc, (x, y)); put(N, n.convert('RGB'), RECTS['ac'])
    C.convert('RGB').save(os.path.join(OUT, 'kit_c.webp'), quality=78, method=6); N.save(os.path.join(OUT, 'kit_n.webp'), quality=80, method=6)

def fac():
    C = Image.new('RGBA', (1024, 1024), (200, 200, 200, 220)); N = Image.new('RGB', (1024, 1024), (128, 128, 255))
    for key, d in (('tile_w', 'white-tiles-03'), ('tile_l', 'long-tiles-02'), ('stucco', 'stucco-wall-01'), ('steel_c', 'corrugated-metal-panel-01')):
        b = os.path.join(CG, d, d + '_1k_')
        c = np.asarray(load(b + 'color.jpg')).astype(np.float32).mean(2)   # luminance only: the facade colour stays ours
        c = c / max(1.0, c.mean()) * 180.0                                   # normalised: mean 180 → shader divides by 180/255
        cl = Image.fromarray(np.clip(c, 0, 255).astype(np.uint8)).convert('RGB').resize((512, 512), Image.LANCZOS).convert('RGBA')
        cl.putalpha(load(b + 'rough.jpg', 'L').resize((512, 512), Image.LANCZOS))
        C.paste(cl, FAC[key]); N.paste(load(b + 'nor_gl.jpg').resize((512, 512), Image.LANCZOS), FAC[key])
    C.convert('RGB').save(os.path.join(OUT, 'fac_c.webp'), quality=78, method=6); N.save(os.path.join(OUT, 'fac_n.webp'), quality=80, method=6)

def glb_read(p):
    d = open(p, 'rb').read(); L = struct.unpack('<I', d[12:16])[0]; j = json.loads(d[20:20 + L]); o = 20 + L
    bl = struct.unpack('<I', d[o:o + 4])[0]; return j, d[o + 8:o + 8 + bl]
def glb_images(p):
    j, b = glb_read(p); out = {}
    for im in j.get('images', []):
        v = j['bufferViews'][im['bufferView']]; out[im['name']] = b[v.get('byteOffset', 0):v.get('byteOffset', 0) + v['byteLength']]
    return out
def acc(j, b, i):
    a = j['accessors'][i]; v = j['bufferViews'][a['bufferView']]; o = v.get('byteOffset', 0) + a.get('byteOffset', 0)
    k = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4}[a['type']]; dt = {5126: np.float32, 5125: np.uint32, 5123: np.uint16}[a['componentType']]
    st = v.get('byteStride', 0); n = a['count']
    if st and st != k * np.dtype(dt).itemsize:
        raw = np.frombuffer(b, np.uint8, n * st, o).reshape(n, st)[:, :k * np.dtype(dt).itemsize]; return np.frombuffer(raw.tobytes(), dt).reshape(n, k)
    return np.frombuffer(b, dt, n * k, o).reshape(n, k) if k > 1 else np.frombuffer(b, dt, n, o)

def props():
    """One glb, 4 meshes (names = keys), float32 POSITION/NORMAL (+TEXCOORD_0 on the AC), uint32 indices, no materials."""
    meshes = []
    for name, f in (('guardrail', 'pedestrian_guardrail'), ('bollard', 'concrete_bollard'), ('grate', 'cast_iron_tree_grate_01'), ('ac', 'AC_Unit_Outdoor')):
        j, b = glb_read(os.path.join(PROPS, f + '.glb')); pr = j['meshes'][0]['primitives'][0]
        P = acc(j, b, pr['attributes']['POSITION']).astype(np.float32); Nn = acc(j, b, pr['attributes']['NORMAL']).astype(np.float32)
        T = acc(j, b, pr['attributes']['TEXCOORD_0']).astype(np.float32) if 'TEXCOORD_0' in pr['attributes'] and name == 'ac' else None
        I = acc(j, b, pr['indices']).astype(np.uint32)
        meshes.append((name, P, Nn, T, I))
    bin_ = bytearray(); bvs = []; accs = []; jm = []; nodes = []
    def add(arr, typ, target, minmax=False):
        nonlocal bin_
        while len(bin_) % 4: bin_ += b'\0'
        o = len(bin_); bin_ += arr.tobytes(); bvs.append(dict(buffer=0, byteOffset=o, byteLength=arr.nbytes, target=target))
        a = dict(bufferView=len(bvs) - 1, componentType=5125 if arr.dtype == np.uint32 else 5126, count=len(arr), type=typ)
        if minmax: a['min'] = arr.min(0).tolist(); a['max'] = arr.max(0).tolist()
        accs.append(a); return len(accs) - 1
    for name, P, Nn, T, I in meshes:
        at = dict(POSITION=add(P, 'VEC3', 34962, True), NORMAL=add(Nn, 'VEC3', 34962))
        if T is not None: at['TEXCOORD_0'] = add(T, 'VEC2', 34962)
        jm.append(dict(name=name, primitives=[dict(attributes=at, indices=add(I.reshape(-1), 'SCALAR', 34963))]))
        nodes.append(dict(name=name, mesh=len(jm) - 1))
        print(name, 'tris', len(I.reshape(-1)) // 3, 'bbox', P.min(0).round(3).tolist(), P.max(0).round(3).tolist())
    while len(bin_) % 4: bin_ += b'\0'
    js = dict(asset=dict(version='2.0', generator='yanhu-world tools/streets/kit_assets.py'), scene=0, scenes=[dict(nodes=list(range(len(nodes))))],
              nodes=nodes, meshes=jm, accessors=accs, bufferViews=bvs, buffers=[dict(byteLength=len(bin_))])
    jb = json.dumps(js, separators=(',', ':')).encode(); jb += b' ' * ((4 - len(jb) % 4) % 4)
    out = struct.pack('<III', 0x46546C67, 2, 12 + 8 + len(jb) + 8 + len(bin_)) + struct.pack('<II', len(jb), 0x4E4F534A) + jb + struct.pack('<II', len(bin_), 0x004E4942) + bytes(bin_)
    open(os.path.join(OUT, 'kit_props_raw.glb'), 'wb').write(out)

if __name__ == '__main__':
    os.makedirs(OUT, exist_ok=True); kit(); fac(); props()
    for f in sorted(os.listdir(OUT)): print(f, os.path.getsize(os.path.join(OUT, f)) // 1024, 'KB')
