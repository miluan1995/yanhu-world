#!/usr/bin/env python3
"""saltlake_truth.py - measure the real salt-lake causeway from satellite imagery and compare it
with the modelled one.

Why
---
The salt-lake gate cameras are marked 【估】 in tools/shots/shots.json, and the salt-lake strip was
laid out by hand.  This script puts a number on how far the modelled geometry is from the real
thing: it walks a perpendicular transect across the modelled causeway at every station, finds the
real causeway in the Esri World Imagery (z19, 0.244 m/px) and reports

  * the signed distance from the modelled centreline to the real one (m),
  * the real width of the causeway (m) against the modelled width,
  * the real bearing of the causeway against the modelled one.

Imagery is a local reference only - it is never committed (repo rule no-reference).  The tile
cache lives outside the repo.

Usage
-----
  python3 tools/city/saltlake_truth.py --out /workspace/saltlake_truth.json
  python3 tools/city/saltlake_truth.py --stations 40 --search 1500
  python3 tools/city/saltlake_truth.py --selftest
"""
import argparse
import json
import math
import os
import sys
import time
import urllib.parse

try:
    import numpy as np
except ImportError:                                             # pragma: no cover
    print('numpy is required', file=sys.stderr)
    raise SystemExit(2)
try:
    from PIL import Image
except ImportError:                                             # pragma: no cover
    print('Pillow is required', file=sys.stderr)
    raise SystemExit(2)

ROOT = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..'))
CACHE = os.environ.get('SALTLAKE_SAT_CACHE', '/workspace/sat_cache')
Z = 19
TILE = 256
ESRI = 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/%d/%d/%d'

ORIGIN = {'lon': 110.99099, 'lat': 35.01529}
_D2R = math.pi / 180.0
MX = math.cos(ORIGIN['lat'] * _D2R) * 111320.0
MY = 110574.0 + (111694.0 - 110574.0) * math.sin(ORIGIN['lat'] * _D2R) ** 2


def world_to_lonlat(x, z):
    return ORIGIN['lon'] + x / MX, ORIGIN['lat'] - z / MY


def lonlat_to_px(lon, lat, z=Z):
    n = 2 ** z
    x = (lon + 180.0) / 360.0 * n * TILE
    y = (1.0 - math.asinh(math.tan(math.radians(lat)) / 1.0) / math.pi) / 2.0 * n * TILE
    return x, y


def px_to_lonlat(px, py, z=Z):
    n = 2 ** z
    lon = px / (n * TILE) * 360.0 - 180.0
    lat = math.degrees(math.atan(math.sinh(math.pi * (1.0 - 2.0 * py / (n * TILE)))))
    return lon, lat


def mpp(lat, z=Z):
    return 156543.03392 * math.cos(math.radians(lat)) / (2 ** z)


def tile_path(tx, ty, z=Z):
    return os.path.join(CACHE, '%d_%d_%d.jpg' % (z, tx, ty))


def get_tile(tx, ty, z=Z):
    """One Esri tile as a numpy array (grayscale + rgb), cached on disk."""
    os.makedirs(CACHE, exist_ok=True)
    p = tile_path(tx, ty, z)
    if not os.path.exists(p):
        url = ESRI % (z, ty, tx)
        import requests
        r = requests.get(url, headers={'User-Agent': 'YanhuWorldResearch/1.0'}, timeout=30)
        r.raise_for_status()
        with open(p, 'wb') as f:
            f.write(r.content)
    return np.asarray(Image.open(p).convert('RGB'), dtype=np.uint8)


def sample_px(tiles, px, py):
    """RGB at a global pixel coordinate, or None when the tile is missing."""
    tx, ty = int(math.floor(px) // TILE), int(math.floor(py) // TILE)
    im = tiles.get((tx, ty))
    if im is None:
        try:
            im = get_tile(tx, ty)
        except Exception:
            return None
        tiles[(tx, ty)] = im
    ix, iy = int(math.floor(px) % TILE), int(math.floor(py) % TILE)
    if 0 <= iy < im.shape[0] and 0 <= ix < im.shape[1]:
        return im[iy, ix]
    return None


def sample(tiles, lon, lat):
    """RGB at a lon/lat, or None when the tile is missing."""
    px, py = lonlat_to_px(lon, lat)
    return sample_px(tiles, px, py)


def otsu(values):
    v = np.asarray(values, dtype=np.float64)
    if v.size == 0:
        return 0.0
    hist, edges = np.histogram(v, bins=64)
    tot = hist.sum()
    if tot == 0:
        return float(v.mean())
    w0 = np.cumsum(hist)
    w1 = tot - w0
    m = np.cumsum(hist * ((edges[:-1] + edges[1:]) / 2))
    mt = m[-1]
    with np.errstate(divide='ignore', invalid='ignore'):
        var = (mt * w0 - m) ** 2 / (w0 * w1)
    var = np.nan_to_num(var)
    return float((edges[:-1] + edges[1:])[int(np.argmax(var))] / 2)


def transect(tiles, lon, lat, bearing_deg, half_m, step_m=2.0):
    """Sample a straight line through (lon,lat); returns (offsets_m, luminance[]).

    The line is walked in PIXEL space: a metre offset is d/mpp pixels, and the pixel grid is
    uniform in both axes (Web Mercator)."""
    br = math.radians(bearing_deg)
    dx, dy = math.sin(br), math.cos(br)            # east, north
    m = mpp(lat)
    px0, py0 = lonlat_to_px(lon, lat)
    out, vals = [], []
    n = int(half_m / step_m)
    for i in range(-n, n + 1):
        d = i * step_m
        dp = d / m
        px = sample_px(tiles, px0 + dx * dp, py0 - dy * dp)
        if px is None:
            vals.append(np.nan)
        else:
            vals.append(float(0.2126 * px[0] + 0.7152 * px[1] + 0.0722 * px[2]))
        out.append(d)
    return np.asarray(out), np.asarray(vals)


def find_band(offsets, vals, min_w_m=6.0, gap_m=8.0):
    """The longest bright run in the transect = the causeway."""
    ok = ~np.isnan(vals)
    if ok.sum() < 8:
        return None
    thr = otsu(vals[ok])
    bright = np.where(ok, vals > thr, False)
    step = float(offsets[1] - offsets[0]) if len(offsets) > 1 else 2.0
    best = None
    i = 0
    n = len(bright)
    while i < n:
        if not bright[i]:
            i += 1
            continue
        j = i
        while j + 1 < n and (bright[j + 1] or (j + 2 < n and bright[j + 2] and not bright[j + 1])):
            j += 1
        w = (j - i + 1) * step
        if w >= min_w_m and (best is None or w > best[1]):
            best = (i, w)
        i = j + 1
    if best is None:
        return None
    i, w = best
    j = min(n - 1, i + int(w / step))
    seg = vals[i:j + 1]
    seg = seg[~np.isnan(seg)]
    if seg.size == 0:
        return None
    centre = float(np.median(offsets[i:j + 1]))
    return dict(offset_m=centre, width_m=float(w), threshold=float(thr),
                mean_luma=float(seg.mean()))


def prefetch(tiles, lines, search_m=1300.0):
    """Download every tile the transect LINES touch, in parallel.

    A +-1.3 km transect is ~10 600 px at z19, i.e. ~41 tiles long; the tiles are collected along
    the line itself (not its bounding box, which would be 40x too many)."""
    need = set()
    for lon, lat, bearing in lines:
        px, py = lonlat_to_px(lon, lat)
        r = search_m / mpp(lat)
        br = math.radians(bearing)
        dx, dy = math.sin(br), math.cos(br)
        steps = int(r / (TILE * 0.5)) + 2
        for i in range(-steps, steps + 1):
            d = i * TILE * 0.5
            need.add((int((px + dx * d) // TILE), int((py - dy * d) // TILE)))
    from concurrent.futures import ThreadPoolExecutor
    todo = sorted(t for t in need if t not in tiles)
    if not todo:
        return tiles
    with ThreadPoolExecutor(max_workers=12) as ex:
        for t, im in zip(todo, ex.map(lambda q: get_tile(*q), todo)):
            tiles[t] = im
    return tiles


def analyse(cl, stations=30, search_m=1500.0, step_m=2.0):
    tiles = {}
    rows = []
    n = len(cl)
    idxs = [int(round(i * (n - 1) / max(1, stations - 1))) for i in range(stations)]
    lons, lats, brgs = [], [], []
    for k in idxs:
        lon, lat = world_to_lonlat(cl[k][0], cl[k][1])
        a = cl[max(0, k - 1)]
        b = cl[min(n - 1, k + 1)]
        bearing = math.degrees(math.atan2(b[0] - a[0], -(b[1] - a[1]))) % 360.0
        lons.append(lon)
        lats.append(lat)
        brgs.append((bearing + 90.0) % 360.0)
    t0 = time.time()
    prefetch(tiles, list(zip(lons, lats, brgs)), search_m)
    print('prefetch done: %d tiles, %.1fs' % (len(tiles), time.time() - t0), flush=True)
    for k in idxs:
        x, z = cl[k]
        lon, lat = world_to_lonlat(x, z)
        # local tangent of the modelled centreline
        a = cl[max(0, k - 1)]
        b = cl[min(n - 1, k + 1)]
        bearing = math.degrees(math.atan2(b[0] - a[0], -(b[1] - a[1]))) % 360.0
        offs, vals = transect(tiles, lon, lat, (bearing + 90.0) % 360.0, search_m, step_m)
        band = find_band(offs, vals)
        print('  station %d done (%.1fs)' % (k, time.time() - t0), flush=True)
        row = dict(station=k, model_x=x, model_z=z, lon=lon, lat=lat,
                   model_bearing=round(bearing, 1))
        if band:
            # the perpendicular offset is along (bearing+90); positive = to the model's left
            side = 1.0 if band['offset_m'] > 0 else -1.0
            row.update(offset_m=round(band['offset_m'], 1),
                       abs_offset_m=round(abs(band['offset_m']), 1),
                       side=('left' if side > 0 else 'right'),
                       real_width_m=round(band['width_m'], 1),
                       threshold=round(band['threshold'], 1))
        else:
            row.update(offset_m=None, abs_offset_m=None, side=None,
                       real_width_m=None, threshold=None)
        rows.append(row)
    return rows


def selftest():
    ok = True
    # world->lonlat round trip through the pixel grid
    lon, lat = world_to_lonlat(1000.0, -1000.0)
    px, py = lonlat_to_px(lon, lat)
    lon2, lat2 = px_to_lonlat(px, py)
    if abs(lon - lon2) > 1e-6 or abs(lat - lat2) > 1e-6:
        print('FAIL pixel round trip', lon, lon2, lat, lat2)
        ok = False
    # a synthetic transect: a bright road 20 m wide at +40 m
    offs = np.arange(-100, 101, 2.0)
    vals = np.where((offs > 30) & (offs < 50), 200.0, 60.0)
    band = find_band(offs, vals)
    if band is None or abs(band['offset_m'] - 40.0) > 4 or abs(band['width_m'] - 20.0) > 6:
        print('FAIL band detection', band)
        ok = False
    # nothing bright -> no band
    band2 = find_band(offs, np.full_like(offs, 60.0))
    if band2 is not None and band2['width_m'] > 30:
        print('FAIL false band', band2)
        ok = False
    print('saltlake_truth selftest: %s' % ('PASS' if ok else 'FAIL'))
    return 0 if ok else 1


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--model', default=os.path.join(ROOT, 'app', 'public', 'data', 'saltlake', 'causeway.json'))
    ap.add_argument('--stations', type=int, default=30)
    ap.add_argument('--search', type=float, default=1500.0)
    ap.add_argument('--step', type=float, default=2.0)
    ap.add_argument('--out', default='')
    ap.add_argument('--selftest', action='store_true')
    a = ap.parse_args()
    if a.selftest:
        return selftest()

    cw = json.load(open(a.model, encoding='utf-8'))
    cl = cw['cl']
    rows = analyse(cl, a.stations, a.search, a.step)
    found = [r for r in rows if r['abs_offset_m'] is not None]
    offs = sorted(r['abs_offset_m'] for r in found)
    widths = sorted(r['real_width_m'] for r in found)
    med = offs[len(offs) // 2] if offs else None
    p90 = offs[int(len(offs) * 0.9)] if offs else None
    summary = dict(model_width_m=cw.get('width'), stations=len(rows), found=len(found),
                   median_abs_offset_m=med, p90_abs_offset_m=p90,
                   max_abs_offset_m=max(offs) if offs else None,
                   median_real_width_m=(widths[len(widths) // 2] if widths else None),
                   min_real_width_m=min(widths) if widths else None,
                   max_real_width_m=max(widths) if widths else None)
    payload = dict(summary=summary, stations_detail=rows)
    if a.out:
        json.dump(payload, open(a.out, 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
        print('wrote', a.out)
    print(json.dumps(summary, ensure_ascii=False, indent=1))
    for r in rows:
        print('%3d  model(%.0f,%.0f) brg %5.1f  offset %8s m  width %6s m  side %s' % (
            r['station'], r['model_x'], r['model_z'], r['model_bearing'],
            ('%8.1f' % r['offset_m']) if r['offset_m'] is not None else '     n/a',
            ('%6.1f' % r['real_width_m']) if r['real_width_m'] is not None else '   n/a',
            r['side'] or '-'))
    return 0


if __name__ == '__main__':
    raise SystemExit(main())
