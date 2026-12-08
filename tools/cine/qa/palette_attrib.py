#!/usr/bin/env python3
"""palette_attrib.py — split a shot's palette error per surface and rank what to fix next.

Why: the look-dev loop judges a shot by one number (palette dE) and then fixes surfaces one by
one, blind. This tool says *which* surface costs how much: the material-id mask (app/src/matid.js,
?matid=1) tells every pixel which surface it belongs to (sl-cw = 盐湖大道路面, sl-water = 水面,
sl-trees = 植被, sl-dyke = 堤顶, kit-ac = 楼宇模块, ...), so the render's mean colour per surface
can be compared against that surface's target colour.

Input
  --render  shot.png          the frame as rendered
  --matid   shot_matid.png    the id mask (R = id, G = B = 255)
  --legend  legend.json       {"<id>": "<surface>"} from window.__yhMatIdCapture()
  --target  targets.json      optional {"<surface>": "#rrggbb" | [L, a, b]} target colours
  --out     outdir            report dir (json + md + chart)

Output
  per surface: pixel share, mean sRGB + Lab, luma p1/p50/p99, mean saturation, colour spread
  with --target: dE00 per surface and a ranking by contribution (share x dE00) — the worklist.

  python3 tools/cine/qa/palette_attrib.py --render r.png --matid m.png --legend l.json --out out/
  python3 tools/cine/qa/palette_attrib.py --selftest          # dE00 against Sharma's test data
"""
import argparse, json, math, os, sys
from collections import OrderedDict

import numpy as np
from PIL import Image

# ---------------------------------------------------------------- colour helpers

def srgb_to_lab(rgb):
    """rgb in 0..1 (sRGB) -> CIE Lab (D65)."""
    c = np.asarray(rgb, np.float64)
    c = np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)
    m = np.array([[0.4124564, 0.3575761, 0.1804375],
                  [0.2126729, 0.7151522, 0.0721750],
                  [0.0193339, 0.1191920, 0.9503041]])
    xyz = m @ c
    white = np.array([0.95047, 1.0, 1.08883])
    t = xyz / white
    d = 6.0 / 29.0
    f = np.where(t > d ** 3, np.cbrt(t), t / (3 * d * d) + 4.0 / 29.0)
    return np.array([116 * f[1] - 16, 500 * (f[0] - f[1]), 200 * (f[1] - f[2])])


def hex_to_lab(h):
    h = h.lstrip('#')
    return srgb_to_lab([int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)])


def deltaE_ciede2000(lab1, lab2, kL=1.0, kC=1.0, kH=1.0):
    """CIEDE2000 colour difference (Sharma et al. formulation)."""
    L1, a1, b1 = [float(v) for v in lab1]
    L2, a2, b2 = [float(v) for v in lab2]
    C1, C2 = math.hypot(a1, b1), math.hypot(a2, b2)
    Cbar = (C1 + C2) / 2.0
    G = 0.5 * (1 - math.sqrt(Cbar ** 7 / (Cbar ** 7 + 25.0 ** 7))) if Cbar > 0 else 0.0
    a1p, a2p = (1 + G) * a1, (1 + G) * a2
    C1p, C2p = math.hypot(a1p, b1), math.hypot(a2p, b2)
    h1p = math.degrees(math.atan2(b1, a1p)) % 360 if (a1p or b1) else 0.0
    h2p = math.degrees(math.atan2(b2, a2p)) % 360 if (a2p or b2) else 0.0
    dLp = L2 - L1
    dCp = C2p - C1p
    if C1p * C2p == 0:
        dhp = 0.0
    elif abs(h2p - h1p) <= 180:
        dhp = h2p - h1p
    elif h2p - h1p > 180:
        dhp = h2p - h1p - 360
    else:
        dhp = h2p - h1p + 360
    dHp = 2 * math.sqrt(C1p * C2p) * math.sin(math.radians(dhp / 2))
    Lbp = (L1 + L2) / 2.0
    Cbp = (C1p + C2p) / 2.0
    if C1p * C2p == 0:
        hbp = h1p + h2p
    elif abs(h1p - h2p) <= 180:
        hbp = (h1p + h2p) / 2.0
    elif h1p + h2p < 360:
        hbp = (h1p + h2p + 360) / 2.0
    else:
        hbp = (h1p + h2p - 360) / 2.0
    T = (1 - 0.17 * math.cos(math.radians(hbp - 30)) + 0.24 * math.cos(math.radians(2 * hbp))
         + 0.32 * math.cos(math.radians(3 * hbp + 6)) - 0.20 * math.cos(math.radians(4 * hbp - 63)))
    dth = 30 * math.exp(-((hbp - 275) / 25.0) ** 2)
    Rc = 2 * math.sqrt(Cbp ** 7 / (Cbp ** 7 + 25.0 ** 7)) if Cbp > 0 else 0.0
    Sl = 1 + (0.015 * (Lbp - 50) ** 2) / math.sqrt(20 + (Lbp - 50) ** 2)
    Sc = 1 + 0.045 * Cbp
    Sh = 1 + 0.015 * Cbp * T
    Rt = -math.sin(math.radians(2 * dth)) * Rc
    return math.sqrt((dLp / (kL * Sl)) ** 2 + (dCp / (kC * Sc)) ** 2 + (dHp / (kH * Sh)) ** 2
                     + Rt * (dCp / (kC * Sc)) * (dHp / (kH * Sh)))


SELFTEST = [  # Sharma et al. CIEDE2000 test data (subset)
    ((50.0000, 2.6772, -79.7751), (50.0000, 0.0000, -82.7485), 2.0425),
    ((50.0000, 3.1571, -77.2803), (50.0000, 0.0000, -82.7485), 2.8615),
    ((50.0000, 2.8361, -74.0200), (50.0000, 0.0000, -82.7485), 3.4412),
    ((50.0000, -1.3802, -84.2814), (50.0000, 0.0000, -82.7485), 1.0000),
]


def ranking_selftest():
    """Synthetic scene: three flat surfaces, one perturbed - the ranking must put it first."""
    h = w = 60
    ids = np.zeros((h, w), np.int32)
    ids[:20] = 0; ids[20:40] = 1; ids[40:] = 2
    render = np.zeros((h, w, 3), np.float64)
    base = {0: (0.35, 0.38, 0.30), 1: (0.55, 0.55, 0.56), 2: (0.22, 0.24, 0.27)}
    for i, c in base.items():
        m = ids == i
        render[m] = c
    targets = {}
    legend = {'0': 'surface-a', '1': 'surface-b', '2': 'surface-c'}
    for i, c in base.items():
        targets[legend[str(i)]] = '#%02x%02x%02x' % tuple(int(round(v * 255)) for v in c)
    # perturb surface-b: clearly warmer and lighter
    m = ids == 1
    render[m] = (0.72, 0.66, 0.52)
    rows = analyse(render, ids, legend, targets)
    rows.sort(key=lambda r: -r.get('contribution', 0))
    top = rows[0]['surface']
    ok = top == 'surface-b' and rows[0]['dE00'] > 5
    print('ranking selftest: perturbed surface = %s (dE00 %.2f, share %.1f%%) -> %s' %
          (top, rows[0]['dE00'], rows[0]['share'], 'OK' if ok else 'FAIL'))
    for r in rows:
        print('   %-10s share %6.2f%%  dE00 %6.2f  contribution %6.2f' %
              (r['surface'], r['share'], r['dE00'], r['contribution']))
    return 0 if ok else 1


def selftest():
    bad = 0
    for a, b, want in SELFTEST:
        got = deltaE_ciede2000(a, b)
        ok = abs(got - want) < 0.0002
        bad += 0 if ok else 1
        print("%-46s vs %-46s dE00 %.4f (want %.4f) %s" %
              (a, b, got, want, "OK" if ok else "MISMATCH"))
    print("selftest: %s" % ("PASS" if bad == 0 else "FAIL (%d)" % bad))
    bad += ranking_selftest()
    return 0 if bad == 0 else 1


# ---------------------------------------------------------------- analysis

def load_rgb(p):
    return np.asarray(Image.open(p).convert('RGB'), np.float64) / 255.0


def load_ids(p):
    """The id mask is a label map: the R byte IS the surface id (not a colour)."""
    return np.asarray(Image.open(p).convert('RGB'))[:, :, 0].astype(np.int32)


def analyse(render, matid, legend, targets=None, reference=None):
    if render.shape[:2] != matid.shape[:2]:
        h, w = matid.shape[:2]
        render = np.asarray(Image.fromarray((render * 255).astype(np.uint8)).resize((w, h), Image.LANCZOS)) / 255.0
    ids = matid                                          # R channel = id byte (uint8)
    flat = ids.reshape(-1)
    uniq, counts = np.unique(flat, return_counts=True)
    total = flat.size
    luma = render @ np.array([0.2126, 0.7152, 0.0722])
    mx, mn = render.max(axis=2), render.min(axis=2)
    sat = np.where(mx > 0, (mx - mn) / np.maximum(mx, 1e-6), 0)

    rows = []
    for u, c in zip(uniq, counts):
        name = legend.get(str(int(u)))
        if name is None:
            name = "id:%d" % int(u)
        m2 = ids == u                      # 2D mask for the image, flat mask for the 1D arrays
        m = m2.reshape(-1)
        px = render[m2]
        s = sat.reshape(-1)[m]
        l = luma.reshape(-1)[m]
        mean = px.mean(axis=0)
        lab = srgb_to_lab(mean)
        row = OrderedDict(surface=name, id=int(u), pixels=int(c), share=round(100.0 * c / total, 3),
                          mean_hex='#%02x%02x%02x' % tuple(int(round(v * 255)) for v in mean),
                          mean_lab=[round(float(v), 2) for v in lab],
                          luma_p1=round(float(np.percentile(l, 1)), 4),
                          luma_p50=round(float(np.percentile(l, 50)), 4),
                          luma_p99=round(float(np.percentile(l, 99)), 4),
                          sat=round(float(s.mean()), 4),
                          spread=round(float(np.mean(np.abs(px - mean))), 4))
        # the target colour: an explicit table wins, otherwise it is SAMPLED from the reference
        # photo over this surface's own pixels - the same framing means the photo shows this surface
        # there. The median (not the mean) is used: a car or a pedestrian in the region moves the
        # mean, not the median.
        t = targets.get(name) if targets else None
        src = 'table' if t is not None else None
        if t is None and reference is not None:
            rpx = reference[m2]
            if len(rpx):
                med = np.median(rpx, axis=0)
                t = '#%02x%02x%02x' % tuple(int(round(v * 255)) for v in med)
                src = 'reference'
                row['reference_hex'] = t
                row['reference_spread'] = round(float(np.mean(np.abs(rpx - rpx.mean(axis=0)))), 4)
        if t is None:
            row['target'] = None
            row['target_src'] = None
        else:
            tl = hex_to_lab(t) if isinstance(t, str) else np.asarray(t, float)
            de = deltaE_ciede2000(lab, tl)
            row['target'] = t if isinstance(t, str) else list(map(float, t))
            row['target_src'] = src
            row['dE00'] = round(float(de), 3)
            row['contribution'] = round(float(de * row['share'] / 100.0), 3)
        rows.append(row)

    rows.sort(key=lambda r: (-r.get('contribution', 0), -r['share']))
    if targets or reference is not None:
        for i, r in enumerate(rows):
            r['rank'] = i + 1
    return rows


def write_report(rows, outdir, has_targets):
    os.makedirs(outdir, exist_ok=True)
    with open(os.path.join(outdir, 'palette_attrib.json'), 'w') as f:
        json.dump({'surfaces': rows}, f, indent=1, ensure_ascii=False)
    lines = []
    if has_targets:
        lines += ['| # | surface | share % | mean | target | dE00 | contribution | source |', '|---|---|---|---|---|---|---|---|']
        for r in rows:
            lines.append('| %d | %s | %.2f | %s | %s | %s | %s | %s |' % (
                r.get('rank', 0), r['surface'], r['share'], r['mean_hex'],
                r.get('target') if r.get('target') else '-',
                ('%.2f' % r['dE00']) if 'dE00' in r else '-',
                ('%.2f' % r['contribution']) if 'contribution' in r else '-',
                r.get('target_src') or '-'))
    else:
        lines += ['| # | surface | share % | mean | luma p50 | sat | spread |', '|---|---|---|---|---|---|---|']
        for i, r in enumerate(rows):
            lines.append('| %d | %s | %.2f | %s | %.3f | %.3f | %.3f |' % (
                i + 1, r['surface'], r['share'], r['mean_hex'], r['luma_p50'], r['sat'], r['spread']))
    lines.append('')
    lines.append('%d surfaces, 100%% of the frame' % len(rows))
    with open(os.path.join(outdir, 'palette_attrib.md'), 'w') as f:
        f.write('\n'.join(lines) + '\n')
    try:
        import matplotlib
        matplotlib.use('Agg')
        import matplotlib.pyplot as plt
        top = rows[:16][::-1]
        fig, ax = plt.subplots(figsize=(8, max(2.2, 0.42 * len(top) + 1.2)))
        val = [r.get('contribution', r['share']) for r in top]
        ax.barh([r['surface'] for r in top], val, color='#7d8b76')
        ax.set_xlabel('contribution (share x dE00)' if has_targets else 'pixel share %')
        ax.set_title('palette attribution - where the colour error lives')
        ax.grid(axis='x', alpha=.3)
        fig.tight_layout()
        fig.savefig(os.path.join(outdir, 'palette_attrib.png'), dpi=110)
        plt.close(fig)
    except Exception as e:      # matplotlib is optional
        print('chart skipped:', e, file=sys.stderr)
    return os.path.join(outdir, 'palette_attrib.md')


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--render'); ap.add_argument('--matid'); ap.add_argument('--legend')
    ap.add_argument('--target', default=''); ap.add_argument('--out', default='')
    ap.add_argument('--reference', default='', help='the real photo (same framing) - the target colour\n'
                                            'of every surface is sampled from it over the mask')
    ap.add_argument('--selftest', action='store_true')
    x = ap.parse_args()
    if x.selftest:
        return selftest()
    if not (x.render and x.matid and x.legend):
        ap.error('--render, --matid and --legend are required')
    legend = json.load(open(x.legend))
    if isinstance(legend, dict) and 'legend' in legend:
        legend = legend['legend']
    targets = json.load(open(x.target)) if x.target and os.path.exists(x.target) else None
    reference = None
    if x.reference:
        ref_im = Image.open(x.reference).convert('RGB')
        ren_im = Image.open(x.render).convert('RGB')
        if ref_im.size != ren_im.size:
            ref_im = ref_im.resize(ren_im.size, Image.LANCZOS)
        reference = np.asarray(ref_im, np.float64) / 255.0
    rows = analyse(load_rgb(x.render), load_ids(x.matid), legend, targets, reference)
    md = write_report(rows, x.out or '.', bool(targets) or reference is not None)
    for r in rows[:12]:
        print('%-16s share %6.2f%%  mean %s  target %-9s %s%s' % (
            r['surface'], r['share'], r['mean_hex'], str(r.get('target') or '-')[:9],
            r.get('target_src') or '-',
            ('  dE00 %.2f  contrib %.2f' % (r['dE00'], r['contribution'])) if 'dE00' in r else ''))
    print('report: %s' % md)
    return 0


if __name__ == '__main__':
    sys.exit(main())
