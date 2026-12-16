#!/usr/bin/env python3
"""viewpoint_match.py - score a candidate photograph against a shot baseline: is it the same
viewpoint?

Why
---
The colour gate needs a photograph of the real scene from the *same* camera position, otherwise
FLIP/ΔE compares two different places.  Photos found on the web are usually of the right place
but the wrong spot, the wrong lens or the wrong hour.  This script ranks candidates so the author
only has to look at the plausible ones; the admissibility call stays human.

Method (no deep model, no network)
----------------------------------
1. ORB keypoints + BFMatcher + RANSAC homography between the candidate and the baseline.
   Real inliers mean the same geometry is in both frames (same railing, same lamp posts, same
   ridge line).  A different viewpoint gives few or no consistent inliers.
2. Column energy profile (vertical Sobel energy per column): the rhythm of vertical structures.
   Normalised cross-correlation over a small horizontal shift.
3. Row energy profile: where the horizon and the roof lines sit.
4. 16x16 grey histogram correlation: the tonal split (sky / land / water).
5. Sky fraction difference: a blue-hour photo against a noon gate is disqualified here.

Every component is reported separately next to the combined score, so a borderline case can be
read rather than trusted.

Usage
-----
  python3 tools/cine/qa/viewpoint_match.py --baseline tools/cine/baselines/causeway_noon.png \
      --manifest /workspace/refphotos/manifest.json --dir /workspace/refphotos --top 15
  python3 tools/cine/qa/viewpoint_match.py --baseline B.png --photo P.jpg
  python3 tools/cine/qa/viewpoint_match.py --selftest
"""
import argparse
import json
import os
import sys

import numpy as np

try:
    import cv2
except ImportError:                                             # pragma: no cover
    print('opencv-python is required', file=sys.stderr)
    raise SystemExit(2)
try:
    from PIL import Image
except ImportError:                                             # pragma: no cover
    print('Pillow is required', file=sys.stderr)
    raise SystemExit(2)

ROOT = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', '..'))


def load_gray(path, height=384):
    im = Image.open(path).convert('L')
    w = max(32, int(round(im.width * height / float(im.height))))
    im = im.resize((w, height), Image.BILINEAR)
    return np.asarray(im, dtype=np.uint8)


def load_bgr(path, height=384):
    im = Image.open(path).convert('RGB')
    w = max(32, int(round(im.width * height / float(im.height))))
    im = im.resize((w, height), Image.BILINEAR)
    return np.asarray(im)[:, :, ::-1].copy()


def profiles(gray):
    g = gray.astype(np.float32)
    gx = cv2.Sobel(g, cv2.CV_32F, 1, 0, ksize=3)
    gy = cv2.Sobel(g, cv2.CV_32F, 0, 1, ksize=3)
    mag = np.sqrt(gx * gx + gy * gy)
    return mag.mean(axis=0), mag.mean(axis=1)


def resample(v, n):
    if len(v) == 0:
        return np.zeros(n, dtype=np.float32)
    idx = np.linspace(0, len(v) - 1, n)
    return np.interp(idx, np.arange(len(v)), v).astype(np.float32)


def ncc_shift(a, b, max_shift=8):
    n = min(len(a), len(b))
    a, b = a[:n].astype(np.float32), b[:n].astype(np.float32)
    a = a - a.mean()
    best = 0.0
    for s in range(-max_shift, max_shift + 1):
        if s >= 0:
            x, y = a[:n - s], b[s:]
        else:
            x, y = a[-s:], b[:n + s]
        if len(x) < 24:
            continue
        x = x - x.mean()
        y = y - y.mean()
        d = float(np.linalg.norm(x) * np.linalg.norm(y))
        if d <= 1e-9:
            continue
        best = max(best, float((x * y).sum() / d))
    return best


def _joint_hist(g, bins=16):
    """16x16 spatial histogram weighted by intensity (the 'XY' histogram OpenCV wants, done
    in numpy because calcHist's 2-D form needs a coordinate-pair image)."""
    g = g.astype(np.float64)
    h, w = g.shape
    ys = (np.arange(h) * bins // max(1, h))[:, None]
    xs = (np.arange(w) * bins // max(1, w))[None, :]
    bi = (ys * bins + xs).ravel()
    vals = np.bincount(bi, weights=g.ravel(), minlength=bins * bins)
    return vals


def hist_corr(a, b):
    ha = _joint_hist(a)
    hb = _joint_hist(b)
    ha = ha / (np.linalg.norm(ha) + 1e-9)
    hb = hb / (np.linalg.norm(hb) + 1e-9)
    return float((ha * hb).sum())


def sky_fraction(bgr):
    b, g, r = [bgr[:, :, i].astype(np.int16) for i in range(3)]
    v = bgr.max(axis=2).astype(np.int16)
    mask = (b > r + 8) & (v > 110)
    return float(mask.mean())


def orb_inliers(a, b, max_inliers=80):
    orb = cv2.ORB_create(nfeatures=2500, fastThreshold=6)
    ka, da = orb.detectAndCompute(a, None)
    kb, db = orb.detectAndCompute(b, None)
    if da is None or db is None or len(ka) < 8 or len(kb) < 8:
        return 0, 0
    bf = cv2.BFMatcher(cv2.NORM_HAMMING)
    pairs = bf.knnMatch(da, db, k=2)
    good = [m for m, n in pairs if m.distance < 0.75 * n.distance]
    if len(good) < 6:
        return len(good), 0
    src = np.float32([ka[m.queryIdx].pt for m in good]).reshape(-1, 1, 2)
    dst = np.float32([kb[m.trainIdx].pt for m in good]).reshape(-1, 1, 2)
    H, mask = cv2.findHomography(src, dst, cv2.RANSAC, 4.0)
    inl = int(mask.sum()) if mask is not None else 0
    return len(good), min(inl, max_inliers)


def looks_graphic(path):
    """Reject logos, QR codes, banners and ad cards - they are photographs of nothing.
    A real photo has many distinct colours and no single flat background."""
    im = Image.open(path).convert('RGB')
    im.thumbnail((160, 160), Image.BILINEAR)
    a = np.asarray(im).reshape(-1, 3)
    q = (a // 24).astype(np.int32)
    uniq = len(np.unique(q[:, 0] * 1024 + q[:, 1] * 32 + q[:, 2]))
    if uniq < 24:
        return True
    # a flat background: >80 % of the pixels within 8 of the modal colour
    vals, counts = np.unique((a // 8).astype(np.int32).sum(axis=1), return_counts=True)
    if counts.max() / float(len(a)) > 0.80:
        return True
    return False


def score_pair(baseline_path, photo_path):
    bg = load_gray(baseline_path)
    pg = load_gray(photo_path)
    bb = load_bgr(baseline_path)
    pb = load_bgr(photo_path)

    ca, ra = profiles(bg)
    cb, rb = profiles(pg)
    col = ncc_shift(resample(ca, 256), resample(cb, 256))
    row = ncc_shift(resample(ra, 128), resample(rb, 128))
    hist = hist_corr(bg, pg)
    sky = abs(sky_fraction(bb) - sky_fraction(pb))
    good, inl = orb_inliers(bg, pg)

    s_orb = min(1.0, inl / 40.0)
    s_col = max(0.0, col)
    s_row = max(0.0, row)
    s_hist = max(0.0, hist)
    s_sky = max(0.0, 1.0 - 2.0 * sky)
    score = 0.40 * s_orb + 0.25 * s_col + 0.15 * s_row + 0.10 * s_hist + 0.10 * s_sky
    # A tone-only match is NOT a viewpoint match: a sunset photo of a different lake scores
    # well on the histogram and the sky fraction.  Without ORB inliers the verdict stays
    # "same place, different position" - which is enough for the colour evidence, not for FLIP.
    if inl >= 12:
        verdict = 'likely_same_viewpoint'
    elif inl >= 6 and col >= 0.35 and row >= 0.20:
        verdict = 'possible_same_viewpoint'
    elif score >= 0.30:
        verdict = 'same_place_other_spot'
    else:
        verdict = 'unlikely'
    return dict(score=round(score, 4), orb_good=good, orb_inliers=inl,
                col_ncc=round(col, 4), row_ncc=round(row, 4), hist_corr=round(hist, 4),
                sky_diff=round(sky, 4), verdict=verdict)


def selftest():
    ok = True
    tmp = os.path.join(os.environ.get('TMPDIR', '/tmp'), 'vpm_selftest')
    os.makedirs(tmp, exist_ok=True)
    rng = np.random.default_rng(7)
    base = (rng.random((384, 640, 3)) * 60 + 120).astype(np.uint8)
    # a few bright rectangles = "structures"
    for x in (120, 300, 480):
        base[200:320, x:x + 40] = 235
    p = os.path.join(tmp, 'a.png')
    Image.fromarray(base).save(p)
    same = score_pair(p, p)
    if same['orb_inliers'] < 30 or same['score'] < 0.95:
        print('FAIL self-match', same)
        ok = False
    flip = cv2.flip(base, 1)
    q = os.path.join(tmp, 'b.png')
    Image.fromarray(flip).save(q)
    f = score_pair(p, q)
    if f['score'] >= same['score']:
        print('FAIL flip not penalised', f, same)
        ok = False
    noise = (rng.random((384, 640, 3)) * 255).astype(np.uint8)
    r = os.path.join(tmp, 'c.png')
    Image.fromarray(noise).save(r)
    n = score_pair(p, r)
    if n['score'] >= same['score'] * 0.6:
        print('FAIL noise not penalised', n)
        ok = False
    print('viewpoint_match selftest: %s (self %.3f, flip %.3f, noise %.3f)'
          % ('PASS' if ok else 'FAIL', same['score'], f['score'], n['score']))
    return 0 if ok else 1


def score_all(a):
    """Score every baseline in the baselines dir against the candidates in the manifest."""
    man = json.load(open(a.manifest, encoding='utf-8'))
    rows = man.get('rows', [])
    base_dir = a.baselines if os.path.isabs(a.baselines) else os.path.join(ROOT, a.baselines)
    out = []
    for fn in sorted(os.listdir(base_dir)):
        if not fn.endswith('.png'):
            continue
        key = os.path.splitext(fn)[0]
        base = os.path.join(base_dir, fn)
        cands = [r for r in rows if r.get('status') == 'ok' and r.get('key') == key]
        scored = []
        for r in cands:
            p = os.path.join(a.dir, 'photos', r.get('file') or '')
            if not os.path.isfile(p):
                continue
            try:
                if looks_graphic(p):
                    s = dict(error='graphic', score=0.0, verdict='not_a_photo')
                else:
                    s = score_pair(base, p)
            except Exception as e:                               # noqa: BLE001
                s = dict(error='%s' % type(e).__name__, score=0.0, verdict='error')
            s.update(key=key, file=r.get('file'), title=r.get('title'), provider=r.get('provider'),
                     host=r.get('host'), page_url=r.get('page_url'), license=r.get('license'),
                     query=r.get('query'), _path=p)
            scored.append(s)
        scored.sort(key=lambda d: -d.get('score', 0))
        best = scored[0] if scored else None
        out.append(dict(key=key, candidates=len(scored),
                        likely_same=sum(1 for s in scored if s.get('verdict') == 'likely_same_viewpoint'),
                        best=best, scored=scored))
        if a.sheet_dir:
            os.makedirs(a.sheet_dir, exist_ok=True)
            sp = os.path.join(a.sheet_dir, key + '.png')
            contact_sheet(base, scored, sp)
            out[-1]['sheet'] = sp
        print('%-18s %3d candidates  likely_same=%d  best=%.3f  %s'
              % (key, len(scored), out[-1]['likely_same'], (best or {}).get('score', 0),
                 ((best or {}).get('title') or (best or {}).get('host') or '')[:44]))
    payload = dict(manifest=a.manifest, baselines=base_dir, results=out)
    if a.out:
        json.dump(payload, open(a.out, 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
        print('wrote', a.out)
    if a.md:
        with open(a.md, 'w', encoding='utf-8') as f:
            f.write('| shot | candidates | likely_same | best score | best candidate | source |\n')
            f.write('|---|---|---|---|---|---|\n')
            for r in out:
                b = r['best'] or {}
                f.write('| %s | %d | %d | %.3f | %s | %s |\n'
                        % (r['key'], r['candidates'], r['likely_same'], b.get('score', 0),
                           (b.get('title') or b.get('file') or '-')[:60], b.get('host') or '-'))
        print('wrote', a.md)
    return 0


def contact_sheet(baseline_path, scored, out_path, cols=4, cell=(320, 180), limit=12):
    """A grid the author can actually check: baseline first, then the ranked candidates."""
    from PIL import ImageDraw
    picked = scored[:limit]
    n = len(picked) + 1
    rows = (n + cols - 1) // cols
    sheet = Image.new('RGB', (cols * cell[0], rows * (cell[1] + 18)), (18, 18, 20))
    draw = ImageDraw.Draw(sheet)

    def put(img, i, label):
        im = Image.open(img).convert('RGB')
        im.thumbnail(cell, Image.LANCZOS)
        x = (i % cols) * cell[0] + (cell[0] - im.width) // 2
        y = (i // cols) * (cell[1] + 18) + (cell[1] - im.height) // 2
        sheet.paste(im, (x, y))
        draw.text(((i % cols) * cell[0] + 4, (i // cols) * (cell[1] + 18) + cell[1] + 3),
                  label, fill=(230, 230, 230))

    put(baseline_path, 0, 'BASELINE (our render)')
    for i, s in enumerate(picked, 1):
        p = s.get('_path')
        if p and os.path.isfile(p):
            put(p, i, '#%d %.3f orb=%d' % (i, s.get('score', 0), s.get('orb_inliers', 0)))
    sheet.save(out_path)
    return out_path


def main():
    ap = argparse.ArgumentParser(description=__doc__.split('\n')[1])
    ap.add_argument('--baseline', help='baseline render png (tools/cine/baselines/<shot>.png)')
    ap.add_argument('--photo', help='single photo to score against the baseline')
    ap.add_argument('--manifest', help='manifest.json from ref_photo_fetch.py')
    ap.add_argument('--dir', default=os.environ.get('REFPHOTO_DIR',
                    os.path.expanduser('~/.cache/yanhu/refphotos')))
    ap.add_argument('--key', default=None, help='only rows whose key matches (default: the baseline stem)')
    ap.add_argument('--all', action='store_true',
                    help='score every baseline in --baselines against the manifest, and write a table')
    ap.add_argument('--baselines', default='tools/cine/baselines')
    ap.add_argument('--top', type=int, default=15)
    ap.add_argument('--out', help='write the ranking as json')
    ap.add_argument('--md', help='write the ranking table as markdown')
    ap.add_argument('--sheet', help='write a contact sheet png of the baseline + the top candidates')
    ap.add_argument('--sheet-dir', default=None, help='write one contact sheet per shot here')
    ap.add_argument('--selftest', action='store_true')
    a = ap.parse_args()

    if a.selftest:
        return selftest()
    if a.all:
        return score_all(a)
    if not a.baseline:
        ap.print_help()
        return 2

    base = a.baseline
    if not os.path.isabs(base):
        base = os.path.join(ROOT, base)
    key = a.key or os.path.splitext(os.path.basename(base))[0]

    if a.photo:
        s = score_pair(base, a.photo)
        print(json.dumps(s, ensure_ascii=False))
        return 0

    if not a.manifest:
        ap.print_help()
        return 2
    man = json.load(open(a.manifest, encoding='utf-8'))
    rows = [r for r in man.get('rows', []) if r.get('status') == 'ok' and r.get('key') == key]
    scored = []
    for r in rows:
        p = os.path.join(a.dir, 'photos', r.get('file') or '')
        if not os.path.isfile(p):
            continue
        try:
            s = score_pair(base, p)
        except Exception as e:                                   # noqa: BLE001
            s = dict(error='%s' % type(e).__name__)
        s.update(key=key, file=r.get('file'), title=r.get('title'), provider=r.get('provider'),
                 host=r.get('host'), page_url=r.get('page_url'), license=r.get('license'),
                 query=r.get('query'))
        scored.append(s)
    scored.sort(key=lambda d: -d.get('score', 0))
    top = scored[:a.top]
    print('viewpoint_match %s: %d candidates, %d likely_same_viewpoint'
          % (key, len(scored), sum(1 for s in scored if s.get('verdict') == 'likely_same_viewpoint')))
    for i, s in enumerate(top, 1):
        print('%2d. %.3f  %-11s orb=%2d/%3d col=%.2f row=%.2f hist=%.2f sky=%.2f  %s  [%s]'
              % (i, s.get('score', 0), s.get('verdict', ''), s.get('orb_good', 0),
                 s.get('orb_inliers', 0), s.get('col_ncc', 0), s.get('row_ncc', 0),
                 s.get('hist_corr', 0), s.get('sky_diff', 0), (s.get('title') or '')[:40],
                 s.get('host') or ''))
    if a.out:
        json.dump(dict(key=key, baseline=base, scored=scored), open(a.out, 'w', encoding='utf-8'),
                  ensure_ascii=False, indent=1)
        print('wrote', a.out)
    return 0


if __name__ == '__main__':
    raise SystemExit(main())
