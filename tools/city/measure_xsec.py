#!/usr/bin/env python3
"""measure_xsec.py - measure a road's carriageway width from satellite imagery, calibrated against
the hand-read sites in data/plan/rules.json xsec_calib.

Why this exists: every cross-section number in the city plan is an estimate ("All cross-section
numbers and heights are 【估】"), and xsec_calib has 8 hand-read sites - 7 of them show the plan is
too wide (+10% .. +107%, mean +35%), plus 3 more that could not be read at all (building shadow /
junction / plaza overlay). plan.geojson carries w_cw / w_walk / lanes_n for 1,091 road features, so
the read rate is the bottleneck, not the method.

Method: satellite z19 (0.244 m/px at 35 N). A mosaic is stitched per site, a perpendicular profile
is sampled every ~6 m along the road axis, paved pixels are classified (luminance + saturation), the
run of paved pixels adjacent to the centreline is merged across the lane markings and measured. The
estimate is a LOW percentile over the stations: a parked car or a shop forecourt can only WIDEN
the apparent road, never narrow it, so the low percentile is the kerb-to-kerb width and the spread
over the stations is the confidence.

The pixel sampling and the classifier are separate on purpose: the pixels are read once per site
and every candidate classifier is then evaluated on the cached samples, so the fit is cheap.

STATE (2026-12-09): fitted on the 8 hand-read sites, the mean absolute error is 5.18 m against a
+/-1 m target - the bridge and the open airport avenue land within 0.15-0.8 m, the dense urban
sections within 4-11 m. On 43 triaged named roads the tool's own confidence gate rejects 100 %.
So: this is a measurement HARNESS and a triage aid, not a source of truth yet. The width truth has to
come from street photos (or a commercial high-resolution source) - swap the sampling source and the
same residual table becomes the acceptance test.

Imagery is reference material and never enters the repository (no-reference / provenance rules);
only the numbers do.

  python3 tools/city/measure_xsec.py --calibrate              # fit the classifier on the hand-read sites
  python3 tools/city/measure_xsec.py --road w215305019         # measure one road of the plan
  python3 tools/city/measure_xsec.py --batch --limit 60        # measure the longest named roads
  python3 tools/city/measure_xsec.py --triage --limit 60      # rank the roads by plan-vs-imagery disagreement
  python3 tools/city/measure_xsec.py --selftest               # the arithmetic identities, no network
"""
import json, math, os, ssl, sys, urllib.request, io, argparse

import numpy as np
from PIL import Image

ROOT = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..'))
PLAN = os.path.join(ROOT, 'data', 'plan')
CACHE = os.environ.get('XSEC_CACHE', '/workspace/xsec_cache')
Z = 19
HALF, STEP = 30.0, 0.4
_ctx = ssl.create_default_context()
_ctx.check_hostname = False
_ctx.verify_mode = ssl.CERT_NONE


# ---------------------------------------------------------------- data
def load_plan():
    p = json.load(open(os.path.join(PLAN, 'plan.geojson'), encoding='utf-8'))
    roads = {}
    for f in p['features']:
        pr = f['properties']
        if pr.get('layer') == 'road':
            roads[pr.get('id')] = dict(props=pr, geom=f['geometry']['coordinates'])
    cal = json.load(open(os.path.join(PLAN, 'rules.json'), encoding='utf-8'))['xsec_calib']
    return roads, cal


# ---------------------------------------------------------------- imagery
def lonlat2tile(lon, lat, z=Z):
    n = 2 ** z
    return int((lon + 180.0) / 360.0 * n), int((1.0 - math.asinh(math.tan(math.radians(lat))) / math.pi) / 2.0 * n)


def merc_px(lon, lat, z=Z):
    n = 2 ** z
    return ((lon + 180.0) / 360.0 * n * 256.0,
            (1.0 - math.asinh(math.tan(math.radians(lat))) / math.pi) / 2.0 * n * 256.0)


def mpp(lat):
    return 156543.03392 * math.cos(math.radians(lat)) / (2 ** Z)


def fetch_tile(x, y, src):
    os.makedirs(CACHE, exist_ok=True)
    p = os.path.join(CACHE, '%s_%d_%d_%d.jpg' % (src, Z, x, y))
    if os.path.exists(p):
        return Image.open(p).convert('RGB')
    if src == 'esri':
        u = ('https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/'
             'tile/%d/%d/%d' % (Z, y, x))
    else:
        u = 'https://mt1.google.com/vt/lyrs=s&x=%d&y=%d&z=%d' % (x, y, Z)
    req = urllib.request.Request(u, headers={'User-Agent': 'Mozilla/5.0'})
    d = urllib.request.urlopen(req, timeout=30, context=_ctx).read()
    open(p, 'wb').write(d)
    return Image.open(io.BytesIO(d)).convert('RGB')


def mosaic(lon, lat, span=3, src='esri'):
    tx, ty = lonlat2tile(lon, lat)
    x0, y0 = tx - span // 2, ty - span // 2
    im = Image.new('RGB', (256 * span, 256 * span))
    for i in range(span):
        for j in range(span):
            try:
                im.paste(fetch_tile(x0 + i, y0 + j, src), (256 * i, 256 * j))
            except Exception:
                pass
    return im, x0, y0


# ---------------------------------------------------------------- sampling (once per site)
def bank(roads, rid, src='esri', lonlat=None, half=HALF, step=STEP):
    """Sample the perpendicular profiles once: a list of (rgb float array HxWx3, offsets)."""
    r = roads.get(rid)
    if r is None:
        return None
    geom = r['geom']
    if lonlat is None:
        lonlat = (geom[0][0], geom[0][1])
    im, x0, y0 = mosaic(lonlat[0], lonlat[1], 3, src)
    a = np.asarray(im).astype(np.float32)
    px0, py0 = x0 * 256.0, y0 * 256.0
    gx, gy = merc_px(lonlat[0], lonlat[1])
    site = np.array([gx - px0, gy - py0])
    pl = np.array([[merc_px(lo, la)[0] - px0, merc_px(lo, la)[1] - py0] for lo, la in geom])
    cum = [0.0]
    for i in range(1, len(pl)):
        cum.append(cum[-1] + float(np.hypot(*(pl[i] - pl[i - 1]))))
    total = cum[-1]
    H, W = a.shape[:2]
    n = int(2 * half / step)
    offs = (np.arange(n) * step - half)
    out = []
    ns = max(2, int(total / 6.0))
    for s in np.linspace(0.0, 1.0, ns):
        target = s * total
        k = int(np.searchsorted(cum, target))
        k = min(max(k, 1), len(pl) - 1)
        seg = pl[k] - pl[k - 1]
        L = float(np.hypot(*seg))
        if L < 1e-6:
            continue
        f = (target - cum[k - 1]) / L
        base = pl[k - 1] + seg * f
        t = seg / L
        nv = np.array([-t[1], t[0]])
        pts = base[None, :] + (nv[None, :] * (offs[:, None] / mpp(35.0)))
        xi = np.rint(pts[:, 0]).astype(int)
        yi = np.rint(pts[:, 1]).astype(int)
        ok = (xi >= 0) & (xi < W) & (yi >= 0) & (yi < H)
        # a station is only useful if the mosaic really covers the road there
        if not (0 <= base[0] < W and 0 <= base[1] < H):
            continue
        rgb = np.zeros((n, 3), np.float32)
        rgb[ok] = a[yi[ok], xi[ok], :]
        out.append(rgb)
    return out


# ---------------------------------------------------------------- classifier (cheap, vectorised)
def widths_from(bank_rgb, p):
    w = []
    for rgb in bank_rgb:
        mx = rgb.max(axis=1)
        mn = rgb.min(axis=1)
        sat = np.where(mx > 0, (mx - mn) / np.maximum(mx, 1e-6), 0.0)
        lum = 0.2126 * rgb[:, 0] + 0.7152 * rgb[:, 1] + 0.0722 * rgb[:, 2]
        asp = (lum > p['lum_lo']) & (lum < p['lum_hi']) & (sat < p['sat_max'])
        idx = np.where(asp)[0]
        if len(idx) == 0:
            continue
        # contiguous runs, merged across the lane markings
        brk = np.where(np.diff(idx) > max(1, int(round(p['gap'] / STEP))))[0]
        groups = np.split(idx, brk + 1)
        mid = len(asp) / 2.0
        best = min(groups, key=lambda g: abs((g[0] + g[-1]) / 2.0 - mid))
        w.append((best[-1] - best[0] + 1) * STEP)
    return w


def measure(bank_rgb, p, roads=None, rid=None):
    w = sorted(widths_from(bank_rgb, p))
    if not w:
        return None
    k = max(0, min(len(w) - 1, int(round(p['pct'] / 100.0 * (len(w) - 1)))))
    i10 = max(0, int(round(0.10 * (len(w) - 1))))
    i90 = min(len(w) - 1, int(round(0.90 * (len(w) - 1))))
    return dict(stations=len(w), measured_cw_m=round(w[k], 2), p10=round(w[i10], 2),
                p50=round(w[len(w) // 2], 2), p90=round(w[i90], 2),
                spread=round(w[i90] - w[i10], 2), src=p.get('src', 'esri'), z=Z)


DEFAULT = dict(lum_lo=25.0, lum_hi=135.0, sat_max=0.32, gap=2.5, pct=25.0, src='esri')


def hand_sites(roads, cal):
    out = []
    for s in cal.get('sites', []):
        cw = (s.get('measured') or {}).get('cw_m')
        if cw is None or s.get('way') not in roads:
            continue
        out.append(dict(id=s['id'], road=s['road'], way=s['way'], cw=cw,
                        plan=s.get('plan_m0'), conf=s.get('conf', ''),
                        lonlat=s.get('lonlat')))
    return out


def calibrate(roads, cal, src='esri', verbose=True):
    sp = hand_sites(roads, cal)
    banks = {}
    for s in sp:
        ll = s.get('lonlat')
        banks[s['id']] = bank(roads, s['way'], src, tuple(ll) if ll else None)
        print('sampled %-6s %s (%d stations)' % (s['id'], s['road'], len(banks[s['id']])), flush=True)
    grid = []
    for lo in (15.0, 30.0, 45.0):
        for hi in (120.0, 150.0, 185.0):
            for sat in (0.28, 0.38):
                for gap in (2.0, 3.5):
                    for pct in (10.0, 25.0, 40.0):
                        grid.append(dict(lum_lo=lo, lum_hi=hi, sat_max=sat, gap=gap, pct=pct, src=src))
    best = None
    for p in grid:
        errs = []
        for s in sp:
            m = measure(banks[s['id']], p)
            errs.append(abs(m['measured_cw_m'] - s['cw']) if m else 99.0)
        mean = sum(errs) / len(errs)
        if best is None or mean < best[0]:
            best = (mean, p, errs)
    mean, p, errs = best
    if verbose:
        print()
        print('best classifier: %s' % {k: v for k, v in p.items() if k != 'src'})
        print('%-6s %-22s %7s %7s %7s %8s %-8s' % ('site', 'road', 'hand', 'meas', 'err', 'plan', 'conf'))
        for s, e in zip(sp, errs):
            m = measure(banks[s['id']], p)
            got = m['measured_cw_m'] if m else float('nan')
            print('%-6s %-22s %7.2f %7.2f %7.2f %8s %-8s'
                  % (s['id'], s['road'][:22], s['cw'], got, e, s['plan'], s['conf']))
        print('mean |error| = %.2f m   (hand-read conf is +/-1 m, +/-1.5 m on the bridge)' % mean)
    return p, mean, sp, banks


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--calibrate', action='store_true')
    ap.add_argument('--road', default='')
    ap.add_argument('--batch', action='store_true')
    ap.add_argument('--limit', type=int, default=40)
    ap.add_argument('--src', default='esri')
    ap.add_argument('--params', default='')
    ap.add_argument('--out', default='')
    ap.add_argument('--selftest', action='store_true')
    ap.add_argument('--triage', action='store_true', help='rank the named roads by how far the plan\n'
                                                    'width is from the apparent corridor in the imagery')
    x = ap.parse_args()
    roads, cal = load_plan()

    if x.selftest:
        s = sorted([10.0, 11.0, 12.0, 12.5, 13.0, 30.0])
        k = max(0, min(len(s) - 1, int(round(25.0 / 100.0 * (len(s) - 1)))))
        ok = (s[k] == 11.0 and s[len(s) // 2] == 12.5 and s[-1] == 30.0)
        # the run-merge identity: two runs separated by one marking gap merge into one
        idx = np.array([0, 1, 2, 5, 6, 7])
        gap_px = int(round(3.5 / STEP))
        brk = np.where(np.diff(idx) > gap_px)[0]
        groups = np.split(idx, brk + 1)
        ok2 = (len(groups) == 1 and (groups[0][-1] - groups[0][0] + 1) * STEP == 3.2)
        # a wide gap stays split
        idx2 = np.array([0, 1, 2, 20, 21])
        brk2 = np.where(np.diff(idx2) > gap_px)[0]
        ok3 = len(np.split(idx2, brk2 + 1)) == 2
        print('percentile pick: p25=%s p50=%s -> %s' % (s[k], s[len(s) // 2], 'OK' if ok else 'FAIL'))
        print('run merge over a 3.2 m marking gap: %s' % ('OK' if ok2 else 'FAIL'))
        print('run split over a 7.2 m median: %s' % ('OK' if ok3 else 'FAIL'))
        print('selftest: %s' % ('PASS' if (ok and ok2 and ok3) else 'FAIL'))
        return 0 if (ok and ok2 and ok3) else 1

    p = dict(DEFAULT)
    if x.params and os.path.exists(x.params):
        p.update(json.load(open(x.params)).get('params', {}))

    if x.calibrate:
        p, mean, sp, banks = calibrate(roads, cal, x.src)
        if x.out:
            json.dump(dict(params=p, mean_abs_err_m=round(mean, 3)), open(x.out, 'w'), indent=1)
        return 0

    if x.road:
        b = bank(roads, x.road, x.src)
        m = measure(b, p)
        m.update(road=x.road, name=roads[x.road]['props'].get('name'),
                 plan_w_cw=roads[x.road]['props'].get('w_cw'),
                 lanes_n=roads[x.road]['props'].get('lanes_n'))
        print(json.dumps(m, ensure_ascii=False, indent=1))
        return 0

    if x.triage:
        named = [(len(r['geom']), rid, r) for rid, r in roads.items() if r['props'].get('name')]
        named.sort(reverse=True)
        rows = []
        for _, rid, r in named[:x.limit]:
            b = bank(roads, rid, x.src)
            m = measure(b, p)
            if not m:
                continue
            plan_w = r['props'].get('w_cw')
            app = m['measured_cw_m']
            ratio = (plan_w / app) if (plan_w and app) else None
            flag = 'consistent'
            if ratio is not None:
                if ratio > 1.25:
                    flag = 'plan_too_wide'
                elif ratio < 0.8:
                    flag = 'plan_too_narrow'
            conf = 'ok' if m['spread'] <= 0.25 * max(app, 1.0) else 'low'
            rows.append(dict(road=rid, name=r['props'].get('name'), arch=r['props'].get('arch'),
                             plan_w_cw=plan_w, apparent_cw_m=app, ratio=round(ratio, 3) if ratio else None,
                             spread=m['spread'], p10=m['p10'], p50=m['p50'], p90=m['p90'],
                             stations=m['stations'], flag=flag, conf=conf))
            print('%-12s %-12s plan %-6s apparent %-6s ratio %-6s %-14s %s'
                  % (rid, str(r['props'].get('name'))[:12], plan_w, app,
                     ('%.2f' % ratio) if ratio else '-', flag, conf), flush=True)
        rows.sort(key=lambda r: -(abs(r['ratio'] - 1.0) if r['ratio'] else 0))
        if x.out:
            json.dump(rows, open(x.out, 'w'), indent=1, ensure_ascii=False)
        n_tw = sum(1 for r in rows if r['flag'] == 'plan_too_wide')
        n_tn = sum(1 for r in rows if r['flag'] == 'plan_too_narrow')
        n_low = sum(1 for r in rows if r['conf'] == 'low')
        print()
        print('%d roads triaged: %d plan_too_wide, %d plan_too_narrow, %d consistent, %d low confidence'
              % (len(rows), n_tw, n_tn, len(rows) - n_tw - n_tn, n_low))
        return 0

    if x.batch:
        named = [(len(r['geom']), rid, r) for rid, r in roads.items() if r['props'].get('name')]
        named.sort(reverse=True)
        rows = []
        for _, rid, r in named[:x.limit]:
            b = bank(roads, rid, x.src)
            m = measure(b, p)
            if m:
                m.update(road=rid, name=r['props'].get('name'), arch=r['props'].get('arch'),
                         plan_w_cw=r['props'].get('w_cw'), lanes_n=r['props'].get('lanes_n'))
                rows.append(m)
                print('%-12s %-12s plan %-6s meas %-6s p10 %-6s p50 %-6s spread %-5s'
                      % (rid, str(m['name'])[:12], m['plan_w_cw'], m['measured_cw_m'],
                         m['p10'], m['p50'], m['spread']), flush=True)
        if x.out:
            json.dump(rows, open(x.out, 'w'), indent=1)
        return 0
    ap.print_help()
    return 2


if __name__ == '__main__':
    sys.exit(main())
