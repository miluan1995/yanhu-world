"""网上运城 city-8 · readers for the ring source pack (pipeline/ring/prep_ring_src.py): DEM sampler, footprints, OSM ways,
all in the world frame (x east m, z south m, y relative to the 钟楼 origin elevation like world.json)."""
import json, math, os
import numpy as np
LON0, LAT0, ELEV0 = 110.99099, 35.01529, 362.75
MX = math.cos(math.radians(LAT0)) * 111320.0
MY = 110574.0 + (111694.0 - 110574.0) * math.sin(math.radians(LAT0)) ** 2
ll2xz = lambda lon, lat: ((lon - LON0) * MX, -(lat - LAT0) * MY)
FX0, FZ0, CHS = -33823.52, -11616.82, 3200.0          # salt-lake far grid (far.json) origin, 32 × 100 m chunks
def chunk_rect(i, j): x0 = FX0 + j * CHS; z0 = FZ0 + i * CHS; return x0, z0, x0 + CHS, z0 + CHS

class Pack:
    def __init__(s, d):
        s.d = d; m = json.load(open(os.path.join(d, 'dem.json'))); s.dm = m
        s.dem = np.load(os.path.join(d, 'dem.npy')).astype(np.float32) * m['scale']
        s._g = None; s._o = None
    def h(s, x, z):   # GLO-30 bilinear (pixel-is-point) at world x/z → height relative to ELEV0
        x = np.asarray(x, np.float64); z = np.asarray(z, np.float64); m = s.dm
        lon = x / MX + LON0; lat = LAT0 - z / MY
        fc = (lon - m['lon0']) / m['deg']; fr = (m['lat0'] - lat) / m['deg']
        c0 = np.clip(np.floor(fc).astype(int), 0, s.dem.shape[1] - 2); r0 = np.clip(np.floor(fr).astype(int), 0, s.dem.shape[0] - 2)
        tx = fc - c0; ty = fr - r0; D = s.dem
        return (D[r0, c0] * (1 - tx) * (1 - ty) + D[r0, c0 + 1] * tx * (1 - ty) + D[r0 + 1, c0] * (1 - tx) * ty + D[r0 + 1, c0 + 1] * tx * ty) - ELEV0
    def footprints(s):   # [(height, [(x, z), …]), …]
        if s._g is None:
            g = json.load(open(os.path.join(s.d, 'globfp.json')))['b']
            s._g = [(h, [ll2xz(a / 1e6, b / 1e6) for a, b in p]) for h, p in g]
        return s._g
    def osm(s):          # [(way id, tags, [(x, z), …]), …]
        if s._o is None:
            o = json.load(open(os.path.join(s.d, 'osm.json'), encoding='utf-8')); N = o['nodes']
            s._o = [(wid, w['t'], [ll2xz(N[r][0] / 1e7, N[r][1] / 1e7) for r in w['n'] if r in N]) for wid, w in o['ways'].items()]
        return s._o
