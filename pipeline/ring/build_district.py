"""网上运城 city-10 (v0.22) · 盐湖区 north of the salt-lake far grid (the district reaches lat 35.37, the far grid stops at
lat 35.12): far-grid-aligned block cols 3–15 × rows −9…−1 (x −24.2…+17.4 km, z −40.4…−11.6 km, 13 × 9 chunks of 3.2 km)
at band level: Copernicus GLO-30 averaged to 2″ on a 60.4 m grid, bias-matched to the far grid along the shared edge;
OSM motorway–secondary + rail (one ribbon draw); 3D-GloBFP footprints where the ring pack covers the block (lat ≤ 35.13);
运城关公机场 aeroways (runway 08/26 3200 × 45 m, taxiways, apron; OSM) and the 舜帝陵 axis spec (near-only landmarks,
app/src/district.js). Inputs: DISTRICT_SRC (district pack: dem.npy/json, roads.json, airport.json, boundary.json) and
RING_SRC (ring pack: globfp.json, dem for the airport heights). Output OUT/{index.json, north.bin, roads.json, bld.json, lm.json}.
city-11 (v0.23): DISTRICT2_SRC (district2 pack) adds the 3D-GloBFP footprints north of lat 35.13 (237 950 in the tile
2285 crop; per far chunk files OUT/bn/C_R.bin, near-only in district.js) and OSM minor roads (unclassified / residential)
north of lat 35.13 to roads.json. Footprints are split at lat 35.13 by centroid (south = ring pack bld.json, north = bn/).
    python3 pipeline/ring/build_district.py DISTRICT_SRC RING_SRC OUT_DIR [DISTRICT2_SRC]"""
import json, math, os, sys
import numpy as np
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)
from srcpack import Pack, ll2xz, LON0, LAT0, ELEV0, MX, MY
dsrc, rsrc, out = sys.argv[1:4]; d2 = sys.argv[4] if len(sys.argv) > 4 else None; os.makedirs(out, exist_ok=True)
ZSPLIT = ll2xz(LON0, 35.13)[1]   # footprint split (centroid z): south of it = ring pack, north = district2 pack
far = json.load(open(os.path.join(HERE, '..', '..', 'app', 'public', 'data', 'saltlake', 'far.json')))
FH = np.fromfile(os.path.join(HERE, '..', '..', 'app', 'public', 'data', 'saltlake', 'far.bin'), np.float32).reshape(far['nz'], far['nx'])
CH, CN = 32 * far['step'], 53
COLS, ROWS = (3, 16), (-9, 0)
x0 = far['x0'] + COLS[0] * CH; z0 = far['z0'] + ROWS[0] * CH; S = CH / CN
nx = (COLS[1] - COLS[0]) * CN + 1; nz = (ROWS[1] - ROWS[0]) * CN + 1; x1 = x0 + (nx - 1) * S; z1 = z0 + (nz - 1) * S
m = json.load(open(os.path.join(dsrc, 'dem.json'))); D = np.load(os.path.join(dsrc, 'dem.npy')).astype(np.float32) * m['scale']
def dem(X, Z):
    fc = (LON0 + X / MX - m['lon0']) / m['deg']; fr = (m['lat0'] - (LAT0 - Z / MY)) / m['degy']
    c0 = np.clip(np.floor(fc).astype(int), 0, D.shape[1] - 2); r0 = np.clip(np.floor(fr).astype(int), 0, D.shape[0] - 2); tx = np.clip(fc - c0, 0, 1); ty = np.clip(fr - r0, 0, 1)
    return (D[r0, c0] * (1 - tx) * (1 - ty) + D[r0, c0 + 1] * tx * (1 - ty) + D[r0 + 1, c0] * (1 - tx) * ty + D[r0 + 1, c0 + 1] * tx * ty) - ELEV0
X, Z = np.meshgrid(x0 + np.arange(nx) * S, z0 + np.arange(nz) * S); H = dem(X, Z)
# bias: GLO-30 vs the far grid's first row (the shared edge z = far.z0)
ex = X[-1]; fj = np.clip((ex - far['x0']) / far['step'], 0, far['nx'] - 1.001); j0 = fj.astype(int); a = fj - j0
Fe = FH[0, j0] * (1 - a) + FH[0, j0 + 1] * a; bias = float(np.median(Fe - H[-1])); H = H + bias
# last 300 m before the shared edge blend to the far grid's edge row (heights meet; the skirts hide the rest)
d = (z1 - Z); w = np.clip(1 - d / 300.0, 0, 1); w = w * w * (3 - 2 * w); H = H * (1 - w) + Fe[None, :] * w
np.round(H * 10).astype(np.int16).tofile(os.path.join(out, 'north.bin'))
def hat(x, z):   # block heights (bilinear), for roads / buildings / landmarks
    fj = np.clip((np.asarray(x) - x0) / S, 0, nx - 1.001); fi = np.clip((np.asarray(z) - z0) / S, 0, nz - 1.001); j = fj.astype(int); i = fi.astype(int); a = fj - j; b = fi - i
    return (H[i, j] * (1 - a) + H[i, j + 1] * a) * (1 - b) + (H[i + 1, j] * (1 - a) + H[i + 1, j + 1] * a) * b
inb = lambda x, z: x0 <= x <= x1 and z0 <= z <= z1
# roads in the block (densified to 60 m, clipped to the block), widths by class 【估 like the ring】
WID = dict(motorway=26, trunk=22, primary=18, secondary=14, motorway_link=8, trunk_link=8, primary_link=8, secondary_link=7, rail=6, unclassified=6, residential=5, living_street=4, tertiary_link=6)
R = []
WAYS = json.load(open(os.path.join(dsrc, 'roads.json')))['ways'] + (json.load(open(os.path.join(d2, 'minor.json')))['ways'] if d2 else [])
for wy in WAYS:
    pts = [ll2xz(a / 1e6, b / 1e6) for a, b in wy['p']]; seg = []
    for k in range(len(pts)):
        if k:
            (ax, az), (bx, bz) = pts[k - 1], pts[k]; L = math.hypot(bx - ax, bz - az); n = max(1, int(L // 60))
            for t in range(1, n + 1): q = (ax + (bx - ax) * t / n, az + (bz - az) * t / n); seg.append(q) if inb(*q) else (R.append((wy['c'], seg)) if len(seg) > 1 else None, seg := [])
        elif inb(*pts[0]): seg.append(pts[0])
    if len(seg) > 1: R.append((wy['c'], seg))
json.dump(dict(roads=[dict(c=c, w=WID.get(c, 8), p=[round(v, 1) for q in s for v in q]) for c, s in R]), open(os.path.join(out, 'roads.json'), 'w'), separators=(',', ':'))
# 3D-GloBFP footprints inside the block (the ring pack reaches lat 35.13); base = min block height under the footprint
SP = Pack(rsrc); B = []
for h, ring in SP.footprints():
    if not all(inb(x, z) for x, z in ring) or len(ring) < 4: continue
    if d2 and sum(z for _, z in ring) / len(ring) < ZSPLIT: continue   # north of lat 35.13: the district2 pack has them
    base = float(min(hat(x, z) for x, z in ring)); B.append([round(float(h), 1), round(base, 1), [round(v, 1) for q in ring[:-1] for v in q]])
json.dump(dict(b=B), open(os.path.join(out, 'bld.json'), 'w'), separators=(',', ':'))
# city-11: 3D-GloBFP north of lat 35.13 (district2 pack), one Int16 file per far chunk (3.2 km): per building n, height dm,
# base dm (min block height under the ring), then n (dx, dz) dm from the chunk centre
BN = []
if d2:
    os.makedirs(os.path.join(out, 'bn'), exist_ok=True)
    gn = np.load(os.path.join(d2, 'gfp_n.npy')).astype(np.int64); gh = np.load(os.path.join(d2, 'gfp_h.npy')); gxy = np.load(os.path.join(d2, 'gfp_xy.npy')).astype(np.float64) / 1e6
    gx, gz = ll2xz(gxy[:, 0], gxy[:, 1]); st = np.concatenate([[0], np.cumsum(gn)]); bid = np.repeat(np.arange(len(gn)), gn)
    cx = np.bincount(bid, gx) / gn; cz = np.bincount(bid, gz) / gn
    ok = (np.minimum.reduceat(gx, st[:-1]) >= x0) & (np.maximum.reduceat(gx, st[:-1]) <= x1) & (np.minimum.reduceat(gz, st[:-1]) >= z0) & (np.maximum.reduceat(gz, st[:-1]) <= z1) & (cz < ZSPLIT) & (gn >= 3)
    hv = hat(gx, gz); base = np.minimum.reduceat(hv, st[:-1])
    cj = np.floor((cx - x0) / CH).astype(int); ci = np.floor((cz - z0) / CH).astype(int)
    for (i, j) in sorted(set(zip(ci[ok].tolist(), cj[ok].tolist()))):
        sel = np.nonzero(ok & (ci == i) & (cj == j))[0]; ox = x0 + (j + 0.5) * CH; oz = z0 + (i + 0.5) * CH; buf = []
        for b in sel:
            a, e = st[b], st[b + 1]; buf += [int(gn[b]), int(gh[b]), int(round(base[b] * 10))]; buf += np.round(np.stack([gx[a:e] - ox, gz[a:e] - oz], 1) * 10).astype(int).ravel().tolist()
        np.array(buf, np.int16).tofile(os.path.join(out, 'bn', '%d_%d.bin' % (j, i))); BN.append([j, i, len(sel)])
# landmarks. Airport aeroways (OSM): heights from the ring pack GLO-30 + the same bias (most of it lies on the city tiles)
AP = []
for wy in json.load(open(os.path.join(dsrc, 'airport.json')))['ways']:
    pts = [ll2xz(a / 1e6, b / 1e6) for a, b in wy['p']]
    if len(pts) < 2: continue
    AP.append(dict(k=wy['k'], name=wy.get('name'), ref=wy.get('ref'), w=float(wy['w']) if wy.get('w') else None, p=[[round(x, 1), round(float(SP.h(x, z)) + bias, 2), round(z, 1)] for x, z in pts]))
# 舜帝陵 (陵冢 position 【估 ±150 m】: lat 35.1250 (zh.wikipedia 35°07′30″N), lon 110.9165 (axis of the scenic-area gate 110.9158 and the
# heritage-db point 110.9182; zh.wikipedia's 110.9061 is 1 km off that axis); axis N–S (坐北朝南)
sx, sz = ll2xz(110.9165, 35.1250)
SDL = dict(x=round(sx, 1), z=round(sz, 1), y=round(float(hat(sx, sz)), 2), src='陵冢 13.3 m square × 2.9 m, 周长 51 m (zh.wikipedia 舜帝陵庙 / yuncheng.gov.cn); 皇城 walls 49 m E–W × 112 m N–S × 6.9 m (清嘉庆二十一年, site caption via ctrip); 皇城 ~30 m north of the 陵; axis 山门–过殿–享厅–陵–戏台–卷棚–献殿–正殿–寝宫; 正殿 面阔五间 重檐歇山; 神道 ~1000 m; other sizes 【估】')
json.dump(dict(airport=AP, sdl=SDL), open(os.path.join(out, 'lm.json'), 'w'), ensure_ascii=False, separators=(',', ':'))
json.dump(dict(file='north.bin', x0=x0, z0=z0, nx=nx, nz=nz, step=S, chunk=CN, scale=0.1, bias=round(bias, 2), lmR=3000, bn=BN, bnChunk=CH, zsplit=round(ZSPLIT, 1),
               sources=['Copernicus GLO-30 DSM (produced using Copernicus WorldDEM-30 © DLR e.V. 2010-2014 and © Airbus Defence and Space GmbH 2014-2018 provided under COPERNICUS by the European Union and ESA)',
                        'OpenStreetMap contributors (ODbL): roads, rail, aeroways, 盐湖区 boundary relation 3224226', '3D-GloBFP (Che et al. 2024, CC BY 4.0)']),
          open(os.path.join(out, 'index.json'), 'w'), ensure_ascii=False)
print('district north', nx, nz, 'step %.1f' % S, 'bias %.2f' % bias, 'H %.0f..%.0f' % (H.min(), H.max()), 'roads', len(R), 'bld', len(B), 'north bld', sum(b[2] for b in BN), 'in', len(BN), 'chunks', 'airport ways', len(AP), 'sdl', SDL['x'], SDL['z'], SDL['y'],
      {f: os.path.getsize(os.path.join(out, f)) for f in os.listdir(out) if f != 'bn'}, 'bn bytes', sum(os.path.getsize(os.path.join(out, 'bn', f)) for f in os.listdir(os.path.join(out, 'bn'))) if BN else 0)
