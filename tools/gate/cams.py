#!/usr/bin/env python3
"""tools/gate/cams.py — per-street gate cameras from the 豆包 photo lists (own code, MIT like the repo).

Reads (LOCAL ONLY, never committed / never uploaded to Actions):
  REF/doubao-F/F_coords.csv           per-photo rows: 批次, 文件名, 经度/纬度, 坐标精度 (GCJ-02 / WGS-84 / 待复核), 朝向角, 朝向(原文)
  ROWS (work/street-pipeline/rows.json) street id → OSM centreline centroid lon/lat (WGS-84)
Writes (committable — ids, numbers and flags only, no photo pixels, no photo text):
  tools/gate/cams.json   [{name, t, cam, street, photo, src, heading, flags}]  — same {name,t,cam} shape as tools/shots/shots.json

A camera is defined only for a photo that is eye level (机位 not 航拍/俯瞰/仰拍) and has a numeric heading
(朝向角, ° from north clockwise). Position:
  strict       the photo's own coordinates (GCJ-02 → WGS-84 by the iterative inverse, or WGS-84 as given)
  provisional  (only with --provisional) the street's OSM centreline centroid from rows.json, because the photo has no
               coordinates — flagged "provisional"; such a camera is fine for "did this block get worse than main"
               (both frames come from the same pose) but its absolute FLIP against the photo means little.
Provisional positions are snapped onto the nearest centreline of the street's own OSM road (app/public/data/roads.json,
name match, ≤ 300 m; else any road ≤ 60 m) and the heading is aligned with that road when within 45° of the photo's.
Eye height: rendered terrain height (terrain.bin, same triangle split as app/src/main.js heightAt) + 1.6 m.
Target: 100 m along the heading at the same height. vfov 60 (photos carry no lens data).
?cam= is in the 钟楼-local frame (landmarks.json zhonglou rot) — converted here.
"""
import argparse, csv, json, math, os, re, struct, sys

LON0, LAT0 = 110.99099, 35.01529
MX = math.cos(math.radians(LAT0)) * 111320.0
MY = 110574.0 + (111694.0 - 110574.0) * math.sin(math.radians(LAT0)) ** 2
EYE, AHEAD, VFOV = 1.6, 100.0, 60

# --- GCJ-02 ↔ WGS-84 (standard published transform; inverse by fixed-point iteration) ---
_A, _EE = 6378245.0, 0.00669342162296594323
def _tl(x, y):
    r = -100 + 2 * x + 3 * y + 0.2 * y * y + 0.1 * x * y + 0.2 * math.sqrt(abs(x)); r += (20 * math.sin(6 * x * math.pi) + 20 * math.sin(2 * x * math.pi)) * 2 / 3
    r += (20 * math.sin(y * math.pi) + 40 * math.sin(y / 3 * math.pi)) * 2 / 3; r += (160 * math.sin(y / 12 * math.pi) + 320 * math.sin(y * math.pi / 30)) * 2 / 3; return r
def _tn(x, y):
    r = 300 + x + 2 * y + 0.1 * x * x + 0.1 * x * y + 0.1 * math.sqrt(abs(x)); r += (20 * math.sin(6 * x * math.pi) + 20 * math.sin(2 * x * math.pi)) * 2 / 3
    r += (20 * math.sin(x * math.pi) + 40 * math.sin(x / 3 * math.pi)) * 2 / 3; r += (150 * math.sin(x / 12 * math.pi) + 300 * math.sin(x / 30 * math.pi)) * 2 / 3; return r
def w2g(lon, lat):
    dl, dn = _tl(lon - 105, lat - 35), _tn(lon - 105, lat - 35); rl = lat / 180 * math.pi; m = 1 - _EE * math.sin(rl) ** 2; s = math.sqrt(m)
    return lon + dn * 180 / (_A / s * math.cos(rl) * math.pi), lat + dl * 180 / ((_A * (1 - _EE)) / (m * s) * math.pi)
def g2w(lon, lat):
    w = [lon, lat]
    for _ in range(10):
        g = w2g(*w); w = [w[0] - (g[0] - lon), w[1] - (g[1] - lat)]
    return w
def ll2xz(lon, lat): return (lon - LON0) * MX, -(lat - LAT0) * MY

class Terrain:
    def __init__(self, data):
        w = json.load(open(os.path.join(data, 'world.json'))); self.T = T = w['terrain']; self.extent = w['extent']
        raw = open(os.path.join(data, T['file']), 'rb').read(); self.H = struct.unpack(f'<{len(raw) // 4}f', raw)
    def at(self, x, z):   # == app/src/main.js heightAt
        T, H = self.T, self.H; nx = T['nx']; fj, fi = (x - T['x0']) / T['step'], (z - T['z0']) / T['step']
        j0 = min(max(math.floor(fj), 0), nx - 2); i0 = min(max(math.floor(fi), 0), T['nz'] - 2)
        tx, tz = min(max(fj - j0, 0), 1), min(max(fi - i0, 0), 1)
        a, b, c, d = H[i0 * nx + j0], H[i0 * nx + j0 + 1], H[(i0 + 1) * nx + j0], H[(i0 + 1) * nx + j0 + 1]
        return a + (b - a) * tx + (c - a) * tz if tx + tz <= 1 else d + (c - d) * (1 - tx) + (b - d) * (1 - tz)

def num(s):
    m = re.match(r'\s*(-?\d+(?:\.\d+)?)', s or ''); return float(m.group(1)) if m else None

NOT_EYE = re.compile(r'航拍|俯瞰|仰拍|鸟瞰|无人机|夜')
def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--ref', default='../assets/reference/user-photos', help='local reference root (never in the repo)')
    ap.add_argument('--rows', default='../work/street-pipeline/rows.json')
    ap.add_argument('--data', default='app/public/data')
    ap.add_argument('--out', default='tools/gate/cams.json')
    ap.add_argument('--provisional', action='store_true', help='allow street-centroid positions for photos without coordinates')
    a = ap.parse_args()
    ter = Terrain(a.data); E = ter.extent
    L = next(l for l in json.load(open(os.path.join(a.data, 'landmarks.json'))) if l.get('kind') == 'zhonglou')
    c, s = math.cos(L['rot']), math.sin(L['rot'])
    def local(X, Y, Z):   # inverse of main.js shotCam w(): world = (L.x + x c + z s, L.y + y, L.z - x s + z c)
        dx, dz = X - L['x'], Z - L['z']; return dx * c - dz * s, Y - L.get('y', 0), dx * s + dz * c
    rows = {r['id']: r for r in json.load(open(a.rows))}
    roads = json.load(open(os.path.join(a.data, 'roads.json')))
    rig, rdir = {}, {}   # (street id, file) → 机位 / 方向 text from each folder's 清单.txt (first line "F1 红旗街")
    for root, _, files in os.walk(os.path.join(a.ref, 'doubao-F')):
        if '清单.txt' not in files: continue
        lines = open(os.path.join(root, '清单.txt'), encoding='utf-8-sig').read().splitlines()
        m = re.match(r'\s*(F\d+)', lines[0] if lines else '')
        if not m: continue
        for ln in lines:
            f = re.match(r'\s*(\d+\.jpe?g)｜', ln)
            if f: rig[(m.group(1), f.group(1))] = ln; rdir[(m.group(1), f.group(1))] = os.path.relpath(root, a.ref)
    cams, skipped = [], []
    for p in csv.DictReader(open(os.path.join(a.ref, 'doubao-F/F_coords.csv'), encoding='utf-8-sig')):
        sid = p['批次'].split('_')[1]; photo = f"{p['批次']}/{p['文件名']}"
        hd = num(p['朝向角(°北0顺时针)']); lon, lat = num(p['经度(WGS84)']), num(p['纬度(WGS84)'])
        view = p['朝向(原文)'] + p.get('备注', '') + rig.get((sid, p['文件名']), '')
        flags = []
        if '待核' in p['朝向角(°北0顺时针)'] or '推断' in p['朝向角(°北0顺时针)']: flags.append('heading_inferred')
        why = None
        if hd is None: why = 'no numeric heading'
        elif NOT_EYE.search(view): why = 'not eye level'
        if lon is not None and lat is not None:
            if 'GCJ' in p['坐标精度']: lon, lat = g2w(lon, lat); src = 'photo_gcj02'
            else: src = 'photo_wgs84'
            if '地点级' in p['坐标精度'] or '锚点' in p['坐标精度']: flags.append('place_level_anchor')
        elif a.provisional and sid in rows and isinstance(rows[sid].get('lon'), (int, float)):
            lon, lat, src = rows[sid]['lon'], rows[sid]['lat'], 'street_centroid'; flags.append('provisional')
        else:
            src = None; why = why or 'no coordinates'
        if why: skipped.append({'photo': photo, 'street': sid, 'why': why}); continue
        X, Z = ll2xz(lon, lat)
        if src == 'street_centroid':   # a centroid can sit beside the road (inside a block) → snap onto the named road's centreline
            base = re.sub(r'[（(].*', '', rows[sid]['name']); seg = None
            for cand in ([r for r in roads if r.get('n') and r['n'].startswith(base) and '辅路' not in r['n']], roads):
                for r in cand:
                    for (x0, z0), (x1, z1) in zip(r['p'], r['p'][1:]):
                        vx, vz = x1 - x0, z1 - z0; L2 = vx * vx + vz * vz or 1e-9; t = max(0, min(1, ((X - x0) * vx + (Z - z0) * vz) / L2))
                        px, pz = x0 + t * vx, z0 + t * vz; d = math.hypot(X - px, Z - pz)
                        if seg is None or d < seg[0]: seg = (d, px, pz, vx, vz, r.get('n') or '?')
                if seg and seg[0] < (300 if cand is not roads else 60): break
                seg = None
            if seg:
                X, Z = seg[1], seg[2]; b = math.degrees(math.atan2(seg[3], -seg[4])) % 360
                b = min((b, (b + 180) % 360), key=lambda v: abs((v - hd + 180) % 360 - 180))
                if abs((b - hd + 180) % 360 - 180) <= 45: hd = round(b, 1); flags.append('heading_along_road')
                flags.append(f'snapped_to_road:{seg[5]}:{seg[0]:.0f}m')
        if not (E['x0'] < X < E['x1'] and E['z0'] < Z < E['z1']): skipped.append({'photo': photo, 'street': sid, 'why': 'outside terrain extent'}); continue
        Y = ter.at(X, Z) + EYE; h = math.radians(hd); TX, TZ = X + AHEAD * math.sin(h), Z - AHEAD * math.cos(h)
        p0, p1 = local(X, Y, Z), local(TX, Y, TZ)
        name = f"gate_{sid}_{os.path.splitext(p['文件名'])[0]}"
        cams.append({'name': name, 't': 'noon', 'cam': ','.join(f'{v:.1f}' for v in (*p0, *p1)) + f',{VFOV}',
                     'street': sid, 'photo': photo, 'ref': os.path.join(rdir.get((sid, p['文件名']), '?'), p['文件名']), 'src': src, 'wgs84': [round(lon, 6), round(lat, 6)], 'heading': hd, 'flags': flags})
    json.dump(cams, open(a.out, 'w'), ensure_ascii=False, indent=1)
    print(f'{len(cams)} cameras → {a.out}; {len(skipped)} photos skipped:', file=sys.stderr)
    from collections import Counter
    for k, n in Counter(x['why'] for x in skipped).items(): print(f'  {n:3d} {k}', file=sys.stderr)
    for cm in cams: print(' ', cm['name'], cm['src'], cm['heading'], cm['flags'], cm['cam'], file=sys.stderr)
    strict = sum('provisional' not in cm['flags'] for cm in cams)
    print(f'strict (own photo coords + heading): {strict}', file=sys.stderr)

if __name__ == '__main__': main()
