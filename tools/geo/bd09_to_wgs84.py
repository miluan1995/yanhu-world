#!/usr/bin/env python3
"""BD-09 (Baidu) → GCJ-02 → WGS-84, and the forward transforms (own code, MIT like the repo).

bd09 → gcj02: closed form (inverse of Baidu's published gcj→bd offset) + 2 fixed-point refinements.
gcj02 → wgs84: fixed-point iteration of the public wgs→gcj formula (Krasovsky ellipsoid
offset), converges to < 1e-7° in 3–4 steps inside China. Outside China the offset is 0.

usage: python3 bd09_to_wgs84.py LNG LAT            → prints "lng_wgs lat_wgs"
       python3 bd09_to_wgs84.py --json in.json      → adds lon/lat (WGS-84) to rows with bd_lng/bd_lat
       python3 bd09_to_wgs84.py --test              → round-trip self test
"""
import json, math, sys

A, EE = 6378245.0, 0.00669342162296594323
XP = math.pi * 3000.0 / 180.0


def _out_of_china(lng, lat):
    return not (72.004 <= lng <= 137.8347 and 0.8293 <= lat <= 55.8271)


def _tl(x, y):
    r = -100 + 2 * x + 3 * y + 0.2 * y * y + 0.1 * x * y + 0.2 * math.sqrt(abs(x))
    r += (20 * math.sin(6 * x * math.pi) + 20 * math.sin(2 * x * math.pi)) * 2 / 3
    r += (20 * math.sin(y * math.pi) + 40 * math.sin(y / 3 * math.pi)) * 2 / 3
    r += (160 * math.sin(y / 12 * math.pi) + 320 * math.sin(y * math.pi / 30)) * 2 / 3
    return r


def _tg(x, y):
    r = 300 + x + 2 * y + 0.1 * x * x + 0.1 * x * y + 0.1 * math.sqrt(abs(x))
    r += (20 * math.sin(6 * x * math.pi) + 20 * math.sin(2 * x * math.pi)) * 2 / 3
    r += (20 * math.sin(x * math.pi) + 40 * math.sin(x / 3 * math.pi)) * 2 / 3
    r += (150 * math.sin(x / 12 * math.pi) + 300 * math.sin(x / 30 * math.pi)) * 2 / 3
    return r


def wgs84_to_gcj02(lng, lat):
    if _out_of_china(lng, lat):
        return lng, lat
    dl, dg = _tl(lng - 105, lat - 35), _tg(lng - 105, lat - 35)
    rl = lat / 180 * math.pi
    m = 1 - EE * math.sin(rl) ** 2
    s = math.sqrt(m)
    dl = dl * 180 / ((A * (1 - EE)) / (m * s) * math.pi)
    dg = dg * 180 / (A / s * math.cos(rl) * math.pi)
    return lng + dg, lat + dl


def gcj02_to_bd09(lng, lat):
    z = math.sqrt(lng * lng + lat * lat) + 0.00002 * math.sin(lat * XP)
    t = math.atan2(lat, lng) + 0.000003 * math.cos(lng * XP)
    return z * math.cos(t) + 0.0065, z * math.sin(t) + 0.006


def bd09_to_gcj02(lng, lat):
    x, y = lng - 0.0065, lat - 0.006
    z = math.sqrt(x * x + y * y) - 0.00002 * math.sin(y * XP)
    t = math.atan2(y, x) - 0.000003 * math.cos(x * XP)
    g = (z * math.cos(t), z * math.sin(t))   # closed form (≈ 0.1 m); 2 fixed-point refinements → < 1 mm
    for _ in range(2):
        b = gcj02_to_bd09(*g)
        g = (g[0] - (b[0] - lng), g[1] - (b[1] - lat))
    return g


def gcj02_to_wgs84(lng, lat, it=4):
    w = (lng, lat)
    for _ in range(it):
        g = wgs84_to_gcj02(*w)
        w = (w[0] - (g[0] - lng), w[1] - (g[1] - lat))
    return w


def bd09_to_wgs84(lng, lat):
    return gcj02_to_wgs84(*bd09_to_gcj02(lng, lat))


def _test():
    for lng, lat in [(110.99099, 35.01529), (111.00286, 35.02237), (110.9879415, 35.0239105)]:
        bd = gcj02_to_bd09(*wgs84_to_gcj02(lng, lat))
        back = bd09_to_wgs84(*bd)
        err = math.hypot((back[0] - lng) * 91000, (back[1] - lat) * 111000)
        print(f'wgs {lng:.7f},{lat:.7f} → bd {bd[0]:.7f},{bd[1]:.7f} → wgs {back[0]:.7f},{back[1]:.7f}  err {err*1000:.2f} mm')
        assert err < 0.005
    print('ok')


if __name__ == '__main__':
    a = sys.argv[1:]
    if a and a[0] == '--test':
        _test()
    elif a and a[0] == '--json':
        rows = json.load(open(a[1]))
        for r in rows:
            if 'bd_lng' in r:
                r['lon'], r['lat'] = (round(v, 7) for v in bd09_to_wgs84(r['bd_lng'], r['bd_lat']))
        json.dump(rows, sys.stdout, ensure_ascii=False, indent=1)
    elif len(a) == 2:
        print('%.7f %.7f' % bd09_to_wgs84(float(a[0]), float(a[1])))
    else:
        print(__doc__)
