#!/usr/bin/env python3
"""Compile data/plan/interchanges.geojson into compact 3D runtime data app/public/data/viaducts.json."""
import json
import math
import os

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, '..', '..'))
SRC_GEOJSON = os.path.join(ROOT, 'data', 'plan', 'interchanges.geojson')
OUT_JSON = os.path.join(ROOT, 'app', 'public', 'data', 'viaducts.json')

MX = 91170.963117546
MY = 110942.74960622833


def ll2xz(lon, lat, lon0, lat0):
    return (lon - lon0) * MX, -(lat - lat0) * MY


def road_width(hw, oneway):
    h = hw or ''
    if h.startswith('rail'):
        return 11.5
    if h in ('footway', 'path'):
        return 3.8
    if h.endswith('_link'):
        return 7.5
    if h == 'motorway':
        return 12.5 if oneway else 24.0
    if h == 'trunk':
        return 11.5 if oneway else 22.0
    if h == 'primary':
        return 10.5 if oneway else 19.0
    if h == 'secondary':
        return 9.0 if oneway else 15.0
    if h == 'tertiary':
        return 7.5 if oneway else 11.5
    if h == 'service':
        return 7.0
    if h in ('residential', 'unclassified'):
        return 6.5 if oneway else 9.0
    return 9.0


def interp_zprof(zprof, s):
    if not zprof:
        return 0.0
    if s <= zprof[0][0]:
        return float(zprof[0][1])
    if s >= zprof[-1][0]:
        return float(zprof[-1][1])
    lo, hi = 0, len(zprof) - 1
    while lo + 1 < hi:
        mid = (lo + hi) // 2
        if zprof[mid][0] <= s:
            lo = mid
        else:
            hi = mid
    s0, z0 = zprof[lo]
    s1, z1 = zprof[hi]
    if s1 <= s0:
        return float(z0)
    t = (s - s0) / (s1 - s0)
    return float(z0 + (z1 - z0) * t)


def extract_approach_runs(zprof):
    runs = []
    i = 0
    n = len(zprof)
    while i < n:
        if abs(zprof[i][1]) >= 0.3:
            j = i
            while j + 1 < n and abs(zprof[j + 1][1]) >= 0.3:
                j += 1
            s0 = zprof[max(i - 1, 0)][0]
            s1 = zprof[min(j + 1, n - 1)][0]
            if s1 - s0 > 1.0:
                runs.append((s0, s1, [v for _, v in zprof[max(i - 1, 0):min(j + 2, n)]]))
            i = j + 1
        else:
            i += 1
    return runs


def polyline_arc(pts):
    acc = [0.0]
    for i in range(1, len(pts)):
        d = math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1])
        acc.append(acc[-1] + d)
    return acc


def resample_span(pts_xz, zprof, s_start, s_end, max_step=12.0):
    acc = polyline_arc(pts_xz)
    tot = acc[-1]
    span_s = max(s_end - s_start, 0.0)
    out = []

    def z_at(local_s):
        if tot <= 1e-6 or span_s <= 1e-6:
            return max(0.0, interp_zprof(zprof, s_start))
        s_full = s_start + (local_s / tot) * span_s
        return max(0.0, interp_zprof(zprof, s_full))

    for i in range(len(pts_xz) - 1):
        x0, z0 = pts_xz[i]
        x1, z1 = pts_xz[i + 1]
        seg_len = acc[i + 1] - acc[i]
        steps = max(1, int(math.ceil(seg_len / max_step)))
        for k in range(steps):
            t = k / steps
            x = x0 + (x1 - x0) * t
            z = z0 + (z1 - z0) * t
            ls = acc[i] + seg_len * t
            zr = z_at(ls)
            out.append([round(x, 1), round(z, 1), round(zr, 2)])
    lx, lz = pts_xz[-1]
    out.append([round(lx, 1), round(lz, 1), round(z_at(tot), 2)])
    return out


def project_to_spans(x, z, span_list):
    best_d2 = float('inf')
    best = None
    for sp in span_list:
        pts = sp['pts']
        for i in range(len(pts) - 1):
            ax, az, ay = pts[i]
            bx, bz, by = pts[i + 1]
            ex, ez = bx - ax, bz - az
            l2 = ex * ex + ez * ez
            t = 0.0 if l2 < 1e-8 else max(0.0, min(1.0, ((x - ax) * ex + (z - az) * ez) / l2))
            px = ax + ex * t
            pz = az + ez * t
            d2 = (x - px) ** 2 + (z - pz) ** 2
            if d2 < best_d2:
                best_d2 = d2
                yaw = math.atan2(ex, ez)
                zrel = ay + (by - ay) * t
                best = (zrel, yaw, sp['w'], sp['kind'], sp.get('ic') or '')
    return best


def main():
    with open(SRC_GEOJSON, 'r', encoding='utf-8') as f:
        gj = json.load(f)

    lon0, lat0 = gj['frame']['origin_wgs84']
    fs = gj['features']

    # Group approach features by id so multi-run approaches align cleanly in order
    approach_cursor = {}
    spans = []
    by_id = {}
    kind_counts = {}

    for feat in fs:
        p = feat.get('properties') or {}
        lyr = p.get('layer')
        if lyr not in ('deck', 'ramp', 'approach'):
            continue
        if lyr == 'approach' and p.get('kind') != 'embankment':
            continue
        if (p.get('zmax') or 0.0) < 0.3:
            continue

        coords = feat['geometry']['coordinates']
        if len(coords) < 2:
            continue
        pts_xz = [ll2xz(c[0], c[1], lon0, lat0) for c in coords]
        zprof = p.get('zprof') or []
        if not zprof:
            continue

        if lyr == 'approach':
            wid = p.get('id')
            runs = extract_approach_runs(zprof)
            idx = approach_cursor.get(wid, 0)
            approach_cursor[wid] = idx + 1
            if idx < len(runs):
                s0, s1, run_z = runs[idx]
                if max(run_z) < 0.3:
                    continue
            else:
                s0, s1 = zprof[0][0], zprof[-1][0]
            pts = resample_span(pts_xz, zprof, s0, s1, max_step=12.0)
        else:
            pts = resample_span(pts_xz, zprof, zprof[0][0], zprof[-1][0], max_step=12.0)

        max_z = max(pt[2] for pt in pts)
        if max_z < 0.3:
            continue

        hw = p.get('hw') or ''
        oneway = bool(p.get('oneway'))
        w = road_width(hw, oneway)

        if hw.startswith('rail'):
            skind = 'rail'
        elif hw in ('footway', 'path'):
            skind = 'foot'
        elif lyr == 'approach':
            skind = 'approach'
        else:
            skind = 'deck'

        xs = [pt[0] for pt in pts]
        zs = [pt[1] for pt in pts]
        rec = {
            'id': p.get('id') or '',
            'ic': p.get('ic') or '',
            'name': p.get('name') or p.get('bridge_name') or '',
            'kind': skind,
            'hw': hw,
            'w': round(w, 1),
            'oneway': oneway,
            'zmax': round(max_z, 2),
            'bb': [round(min(xs), 1), round(min(zs), 1), round(max(xs), 1), round(max(zs), 1)],
            'pts': pts,
        }
        spans.append(rec)
        if rec['id']:
            by_id.setdefault(rec['id'], []).append(rec)
        kind_counts[skind] = kind_counts.get(skind, 0) + 1

    piers = []
    skipped_piers = 0
    for feat in fs:
        p = feat.get('properties') or {}
        if p.get('layer') != 'pier':
            continue
        way = p.get('way') or ''
        targets = by_id.get(way)
        if not targets:
            skipped_piers += 1
            continue
        x, z = ll2xz(feat['geometry']['coordinates'][0], feat['geometry']['coordinates'][1], lon0, lat0)
        proj = project_to_spans(x, z, targets)
        if not proj:
            skipped_piers += 1
            continue
        zrel, yaw, w, skind, ic = proj
        if zrel < 1.2:
            skipped_piers += 1
            continue
        pkind = 'rail' if skind == 'rail' else ('foot' if skind == 'foot' else 'road')
        piers.append({
            'x': round(x, 1),
            'z': round(z, 1),
            'zrel': round(zrel, 2),
            'yaw': round(yaw, 3),
            'w': round(w, 1),
            'kind': pkind,
            'ic': ic,
            'way': way,
        })

    abutments = []
    skipped_abuts = 0
    for feat in fs:
        p = feat.get('properties') or {}
        if p.get('layer') != 'abutment':
            continue
        way = p.get('way') or ''
        targets = by_id.get(way)
        if not targets:
            skipped_abuts += 1
            continue
        x, z = ll2xz(feat['geometry']['coordinates'][0], feat['geometry']['coordinates'][1], lon0, lat0)
        proj = project_to_spans(x, z, targets)
        if not proj:
            skipped_abuts += 1
            continue
        zrel, yaw, w, skind, ic = proj
        if zrel < 0.3:
            skipped_abuts += 1
            continue
        akind = 'rail' if skind == 'rail' else ('foot' if skind == 'foot' else 'road')
        abutments.append({
            'x': round(x, 1),
            'z': round(z, 1),
            'zrel': round(zrel, 2),
            'yaw': round(yaw, 3),
            'w': round(w, 1),
            'kind': akind,
            'ic': ic,
            'way': way,
        })

    # Validate zero NaN / Inf across all generated numbers
    for sp in spans:
        for val in sp['bb']:
            assert math.isfinite(val), f'non-finite bb in {sp["id"]}'
        for x, z, zr in sp['pts']:
            assert math.isfinite(x) and math.isfinite(z) and math.isfinite(zr) and zr >= 0.0
    for item in piers + abutments:
        for k in ('x', 'z', 'zrel', 'yaw', 'w'):
            assert math.isfinite(item[k]), f'non-finite {k} in {item}'

    out = {
        'schema': 'yanhu-viaducts/1',
        'origin_wgs84': [lon0, lat0],
        'summary': {
            'spans': len(spans),
            'kinds': kind_counts,
            'piers': len(piers),
            'skipped_piers': skipped_piers,
            'abutments': len(abutments),
            'skipped_abuts': skipped_abuts,
        },
        'spans': spans,
        'piers': piers,
        'abutments': abutments,
    }
    os.makedirs(os.path.dirname(OUT_JSON), exist_ok=True)
    with open(OUT_JSON, 'w', encoding='utf-8') as f:
        json.dump(out, f, ensure_ascii=False, separators=(',', ':'))

    size_kb = os.path.getsize(OUT_JSON) / 1024.0
    print(f'Wrote {OUT_JSON} ({size_kb:.1f} KB)')
    print('Summary:', json.dumps(out['summary'], ensure_ascii=False))


if __name__ == '__main__':
    main()
