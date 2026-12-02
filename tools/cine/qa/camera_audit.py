#!/usr/bin/env python3
"""camera_audit.py: audit the camera paths in shots.json before anything renders (scenario-labs/skills Blender
blockout audits, MIT method, ported to our JSON): per frame inside each shot

  focal step      |Δfocal| <= 0.5 mm per frame
  position jump   step <= 5 x the shot's median step (a key typo shows up as a jump)
  past the cut    path keys extend beyond t_end (so the camera never settles on the cut frame)
  pitch / height  camera above the deck/water (y > -44.25 + 0.3 for 盐湖 shots), reported min height

usage: python3 tools/cine/qa/camera_audit.py [--shots tools/cine/shots.json] [--fps 24] [--only id,id]
Interpolation mirrors lib/cine.mjs camAt() (linear / Catmull-Rom).
"""
import argparse, json, math, os, statistics, sys

HERE = os.path.dirname(os.path.abspath(__file__))


def lerp(a, b, u):
    return [x + (y - x) * u for x, y in zip(a, b)]


def cr(p0, p1, p2, p3, u):
    u2, u3 = u * u, u * u * u
    return [0.5 * (2 * b + (-a + c) * u + (2 * a - 5 * b + 4 * c - d) * u2 + (-a + 3 * b - 3 * c + d) * u3) for a, b, c, d in zip(p0, p1, p2, p3)]


def cam_at(s, t):
    c, P = s['camera'], s.get('path') or []
    if not P:
        return c['pos'], c['target'], c['focal_mm']
    if t <= P[0]['t']:
        return P[0]['pos'], P[0]['target'], P[0].get('focal_mm', c['focal_mm'])
    if t >= P[-1]['t']:
        return P[-1]['pos'], P[-1]['target'], P[-1].get('focal_mm', c['focal_mm'])
    i = max(j for j in range(len(P) - 1) if P[j]['t'] <= t)
    a, b = P[i], P[i + 1]; u = (t - a['t']) / (b['t'] - a['t'])
    f = a.get('focal_mm', c['focal_mm']) + (b.get('focal_mm', c['focal_mm']) - a.get('focal_mm', c['focal_mm'])) * u
    if s.get('interp') == 'catmull':
        p0, p3 = P[max(0, i - 1)], P[min(len(P) - 1, i + 2)]
        return cr(p0['pos'], a['pos'], b['pos'], p3['pos'], u), cr(p0['target'], a['target'], b['target'], p3['target'], u), f
    return lerp(a['pos'], b['pos'], u), lerp(a['target'], b['target'], u), f


def main():
    ap = argparse.ArgumentParser(); ap.add_argument('--shots', default=os.path.join(os.path.dirname(HERE), 'shots.json'))
    ap.add_argument('--fps', type=float, default=24); ap.add_argument('--only'); a = ap.parse_args()
    doc = json.load(open(a.shots)); bad = 0
    for s in doc['shots']:
        if a.only and s['id'] not in a.only.split(','):
            continue
        if s['kind'] == 'still':
            print(f"{s['id']:13s} still  focal {s['camera']['focal_mm']} mm  y {s['camera']['pos'][1]:.1f} m"); continue
        n = max(2, round((s['t_end'] - s['t_start']) * a.fps))
        cams = [cam_at(s, s['t_start'] + k / a.fps) for k in range(n)]
        steps = [math.dist(cams[k][0], cams[k - 1][0]) for k in range(1, n)]
        fsteps = [abs(cams[k][2] - cams[k - 1][2]) for k in range(1, n)]
        med = statistics.median(steps) or 1e-9
        jumps = [k for k in range(1, n) if steps[k - 1] > 5 * med and steps[k - 1] > 0.01]
        past = (s.get('path') or [{}])[-1].get('t', 0) > s['t_end']
        ymin = min(c[0][1] for c in cams)
        issues = []
        if max(fsteps) > 0.5: issues.append(f'focal step {max(fsteps):.3f} mm/frame > 0.5')
        if jumps: issues.append(f'position jumps at frames {jumps[:10]}')
        if not past and s.get('path') and s['id'] != 'zl_orbit': issues.append('path keys end at/before the cut')
        if ymin < -44.25 + 0.3 and any(k in s.get('app_query', {}) for k in ('sl',)): issues.append(f'camera at/under the water line (y {ymin:.2f})')
        bad += bool(issues)
        print(f"{s['id']:13s} {n:4d} fr  speed med {med * a.fps:6.2f} m/s max {max(steps) * a.fps:6.2f}  focal {cams[0][2]:.1f}→{cams[-1][2]:.1f} mm "
              f"(max step {max(fsteps):.3f})  y min {ymin:6.2f}  {'OK' if not issues else 'ISSUES: ' + '; '.join(issues)}")
    print('PASS camera audit' if not bad else f'FAIL camera audit ({bad} shot(s))')
    sys.exit(1 if bad else 0)


if __name__ == '__main__':
    main()
