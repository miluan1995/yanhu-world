# bake-2 (own code, MIT like the repo): turn a bake_lm.py output into the app's ?bake=1 lightmap assets.
#   python3 tools/bake/lm/pack_lm.py OUT_DIR PACK_DIR MATCH_JSON APP_DIR
#     OUT_DIR    = bake_lm.py output root (OUT_DIR/saltlake/lm_<g>.png + stats.json, OUT_DIR/zhonglou/...)
#     PACK_DIR   = the input pack the bake used (PACK_DIR/saltlake/{geo.json,uv2.bin}, PACK_DIR/zhonglou/geo.json)
#     MATCH_JSON = match_lm.mjs output for the salt-lake pack against the current app build
# Writes
#   APP_DIR/public/data/saltlake/bake/lm/lm_<g>.webp   lossless RGB (R sun visibility, G AO, B coverage), as baked (8-bit linear)
#   APP_DIR/public/data/saltlake/bake/lm/lm_uv2.bin    Uint16 u,v per target corner (u·65535, v flipped to glTF: 1 − v_blender)
#   APP_DIR/public/data/saltlake/bake/lm/lm.json       groups, targets (sig, rank, p0, ntri, uv = Uint16 offset), sun dir
#   APP_DIR/public/models/lm/zl_<g>.webp               钟楼 AO (= G of the bake) as a grey aoMap for the shipped TEXCOORD_1
#   APP_DIR/public/models/lm/zhonglou_lm.json          per GLB: material → group + expected triangle count
import sys, os, json, math, hashlib
import numpy as np
from PIL import Image

OUT, PACK, MATCH, APP = sys.argv[1:5]
SL = os.path.join(APP, 'public/data/saltlake/bake/lm'); ZL = os.path.join(APP, 'public/models/lm')
os.makedirs(SL, exist_ok=True); os.makedirs(ZL, exist_ok=True)
sha = lambda p: hashlib.sha256(open(p, 'rb').read()).hexdigest()

def load(pack, g, res):
    p = os.path.join(OUT, pack, 'lm_%s.png' % g); im = Image.open(p)
    assert im.size == (res, res), (p, im.size, res)
    a = np.asarray(im.convert('RGB'))
    return a

def sundir(stats):
    alt, az = math.radians(stats['sun']['alt_deg']), math.radians(stats['sun']['az_deg'])
    return [round(math.cos(alt) * math.sin(az), 5), round(math.sin(alt), 5), round(-math.cos(alt) * math.cos(az), 5)]

# ---------------- salt lake ----------------
G = json.load(open(os.path.join(PACK, 'saltlake/geo.json'))); ST = json.load(open(os.path.join(OUT, 'saltlake/stats.json')))
assert ST.get('ok'), 'saltlake stats not ok'
M = {t['key']: t for t in json.load(open(MATCH))['targets']}
uvf = np.fromfile(os.path.join(PACK, 'saltlake/uv2.bin'), '<f4').reshape(-1, 2)
tg = [o for o in G['objects'] if o['role'] == 'target']
groups, targets, chunks, off = {}, [], [], 0
for o in tg:
    g = o['group'];
    if g not in groups:
        res = ST['groups'][g]['res']; a = load('saltlake', g, res)
        f = os.path.join(SL, 'lm_%s.webp' % g); Image.fromarray(a, 'RGB').save(f, 'WEBP', lossless=True, quality=100, method=6)
        back = np.asarray(Image.open(f).convert('RGB')); assert (back == a).all(), 'webp not lossless ' + g
        s = ST['groups'][g]; groups[g] = dict(file=os.path.basename(f), res=res, bytes=os.path.getsize(f), sun_mean=s['sun']['mean'], ao_mean=s['ao']['mean'],
                                            coverage=s['coverage'], ao_distance=s.get('ao_distance'), sha256=sha(f))
    m = M[o['key']]; assert m['sig'] == o['sig'] and m['ntri'] == o['ntri']
    n = o['ntri'] * 3; c = o['uv2_offset'] // 2   # uv2_offset counts floats
    u = uvf[c:c + n].copy(); u[:, 1] = 1.0 - u[:, 1]
    q = np.clip(np.round(u * 65535), 0, 65535).astype('<u2'); chunks.append(q)
    targets.append(dict(key=o['key'], group=g, sig=o['sig'], rank=m['rank'], p0=m['p0'], ntri=o['ntri'], uv=off)); off += n * 2
uv = np.concatenate(chunks); uv.tofile(os.path.join(SL, 'lm_uv2.bin'))
LM = dict(note='bake-2 UV2 lightmaps (tools/bake/lm/), Blender %s %s, sun %d spp / AO %d spp, no denoise; R sun visibility, G AO, B coverage; '
               'uv = Uint16 offset into lm_uv2.bin (2 per corner)' % (ST['blender'], ST['device'], ST['spp_sun'], ST['spp_ao']),
          sun=sundir(ST), sun_date=ST['sun'].get('date'), uv_file='lm_uv2.bin', uv_bytes=int(uv.nbytes), groups=groups, targets=targets)
json.dump(LM, open(os.path.join(SL, 'lm.json'), 'w'), indent=1, ensure_ascii=False)
print('saltlake', {g: (v['res'], v['bytes']) for g, v in groups.items()}, 'uv', uv.nbytes, 'targets', len(targets))

# ---------------- 钟楼 ----------------
Z = json.load(open(os.path.join(PACK, 'zhonglou/geo.json'))); SZ = json.load(open(os.path.join(OUT, 'zhonglou/stats.json')))
assert SZ.get('ok'), 'zhonglou stats not ok'
zg, files = {}, {}
users = {}   # material → (file, set of roles)
for o in Z['objects']:
    for mn in o['mat'].split(','):
        users.setdefault((o['file'], mn), []).append(o)
for o in Z['objects']:
    if o['role'] != 'target': continue
    g = o['group']
    if g not in zg:
        res = SZ['groups'][g]['res']; a = load('zhonglou', g, res)
        f = os.path.join(ZL, '%s.webp' % g); Image.fromarray(a[:, :, 1], 'L').save(f, 'WEBP', lossless=True, quality=100, method=6)
        zg[g] = dict(file=os.path.basename(f), res=res, bytes=os.path.getsize(f), ao_mean=SZ['groups'][g]['ao']['mean'], sha256=sha(f))
    F = files.setdefault(o['file'], dict(materials={}))
    mn = o['mat']; us = users[(o['file'], mn)]
    if any(u['role'] != 'target' or u['group'] != g for u in us):
        print('zhonglou: material', mn, 'also drawn without this UV2 group → keep shipped AO'); continue
    F['materials'][mn] = dict(group=g, tris=sum(u['ntri'] for u in us))
json.dump(dict(note='bake-2 钟楼 AO (G of the Cycles bake) for the shipped TEXCOORD_1 aoMap; Blender %s %s, AO %d spp' % (SZ['blender'], SZ['device'], SZ['spp_ao']),
               groups=zg, files=files), open(os.path.join(ZL, 'zhonglou_lm.json'), 'w'), indent=1, ensure_ascii=False)
print('zhonglou', {g: (v['res'], v['bytes']) for g, v in zg.items()}, {k: len(v['materials']) for k, v in files.items()})
