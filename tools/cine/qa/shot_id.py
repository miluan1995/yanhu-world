#!/usr/bin/env python3
"""shot_id.py - decide which gate shot a real photograph belongs to, and how far it is.

Why
---
The colour gate compares a render against a photograph of the real scene.  A photograph from
another spot can still be *of the same place*, and that is enough for the palette work, but only
a photograph from the same viewpoint can carry a FLIP number.  The previous screener
(viewpoint_match.py) ranked candidates against one baseline at a time; this one answers the
question we actually have to answer for a candidate: **which of the 12 gate shots is this photo
of, and how far is it from that shot's render?**

Method (offline, no network, no deep model)
---------------------------------------------
1. SIFT keypoints + BFMatcher (L2, ratio 0.75) between the candidate and every baseline.
2. The transform is restricted to a **similarity** (scale + rotation + translation): that is what
   a photo of the same viewpoint may differ by.  A full projective homography is only reported as
   a secondary number, because a road receding to a vanishing point yields dozens of consistent
   matches under *any* projective warp - that is exactly how a drone shot of a motorway scored
   60 "inliers" against a ground-level gate shot and turned out to be a false positive.
3. **Coverage check**: the surviving matches must spread over the frame, not cluster in one
   spot (a vanishing point, a single pole).
4. Mirroring is detected by matching the flipped candidate as well.
5. The candidate is warped into the baseline frame and compared with the vendored NVIDIA FLIP
   metric (tools/cine/qa/third_party/flip), masked to the overlap.  That is the number: how far
   the real photo is from our render, in the gate's own metric.
6. Silhouette checks that survive a viewpoint change: sky fraction, column energy profile, 16x16
   joint grey histogram.

Every component is reported separately next to the verdict, so a borderline case can be read
rather than trusted.  The admissibility call stays human.

Usage
-----
  python3 tools/cine/qa/shot_id.py --photo P.jpg
  python3 tools/cine/qa/shot_id.py --video clip.mp4 --fps 1 --max-frames 40
  python3 tools/cine/qa/shot_id.py --dir /workspace/refphotos/shots/photos --manifest .../manifest.csv
  python3 tools/cine/qa/shot_id.py --selftest
"""
import argparse
import csv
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
sys.path.insert(0, os.path.join(ROOT, 'tools', 'cine', 'qa'))
sys.path.insert(0, os.path.join(ROOT, 'tools', 'cine', 'qa', 'third_party', 'flip'))

import flip_api as FLIP                                        # noqa: E402

SIFT = None
BASELINE_FEATS = {}
MAX_SIDE = 640
SAME_VIEWPOINT_INLIERS = 12      # the threshold PR #29 used
POSSIBLE_INLIERS = 8
MIN_COVERAGE = 0.15              # fraction of the frame the inliers must span


# ----------------------------------------------------------------------------- image helpers
def load_bgr(path, max_side=MAX_SIDE):
    im = cv2.imread(path, cv2.IMREAD_COLOR)
    if im is None:
        return None
    h, w = im.shape[:2]
    if max(h, w) > max_side:
        s = max_side / float(max(h, w))
        im = cv2.resize(im, (max(32, int(w * s)), max(32, int(h * s))), interpolation=cv2.INTER_AREA)
    return im


def to_gray(bgr):
    return cv2.cvtColor(bgr, cv2.COLOR_BGR2GRAY)


def feats(gray):
    global SIFT
    if SIFT is None:
        SIFT = cv2.SIFT_create(nfeatures=1500)
    return SIFT.detectAndCompute(gray, None)


def match(des_a, des_b, ratio=0.75):
    if des_a is None or des_b is None or len(des_a) < 4 or len(des_b) < 4:
        return []
    bf = cv2.BFMatcher(cv2.NORM_L2)
    good = []
    for m in bf.knnMatch(des_a, des_b, k=2):
        if len(m) < 2:
            continue
        a, b = m
        if a.distance < ratio * b.distance:
            good.append(a)
    return good


def similarity(kp_a, kp_b, good, ransac_px=3.0):
    """Partial affine (scale + rotation + translation)."""
    if len(good) < 4:
        return None, None
    src = np.float32([kp_b[m.queryIdx].pt for m in good]).reshape(-1, 1, 2)
    dst = np.float32([kp_a[m.trainIdx].pt for m in good]).reshape(-1, 1, 2)
    M, mask = cv2.estimateAffinePartial2D(src, dst, method=cv2.RANSAC,
                                          ransacReprojThreshold=ransac_px,
                                          maxIters=5000, confidence=0.995)
    return M, mask


def homography(kp_a, kp_b, good, ransac_px=4.0):
    if len(good) < 4:
        return None, None
    src = np.float32([kp_b[m.queryIdx].pt for m in good]).reshape(-1, 1, 2)
    dst = np.float32([kp_a[m.trainIdx].pt for m in good]).reshape(-1, 1, 2)
    H, mask = cv2.findHomography(src, dst, cv2.RANSAC, ransac_px)
    return H, mask


def coverage(kp_b, good, mask, shape):
    """Fraction of the frame area the inlier matches span."""
    if mask is None or len(good) == 0:
        return 0.0, 0
    keep = np.asarray(mask).ravel().astype(bool)
    if keep.sum() < 4:
        return 0.0, 0
    pts = np.float32([kp_b[m.queryIdx].pt for m in good]).reshape(-1, 2)[keep]
    x, y = pts[:, 0], pts[:, 1]
    h, w = shape
    area = (x.max() - x.min()) * (y.max() - y.min())
    return float(area) / float(max(1, h * w)), int(keep.sum())


def sky_fraction(bgr):
    hsv = cv2.cvtColor(bgr, cv2.COLOR_BGR2HSV)
    h, s, v = hsv[:, :, 0].astype(np.int32), hsv[:, :, 1], hsv[:, :, 2]
    return float(((h >= 95) & (h <= 135) & (s > 40) & (v > 90)).mean())


def col_energy(gray):
    g = gray.astype(np.float32)
    gx = cv2.Sobel(g, cv2.CV_32F, 1, 0, ksize=3)
    return np.abs(gx).mean(axis=0)


def ncc_shift(a, b, max_shift=10):
    n = min(len(a), len(b))
    if n < 16:
        return 0.0
    a = a[:n].astype(np.float32) - a[:n].astype(np.float32).mean()
    best = 0.0
    for s in range(-max_shift, max_shift + 1):
        if s >= 0:
            x, y = a[:n - s], b[s:n]
        else:
            x, y = a[-s:], b[:n + s]
        if len(x) < 16:
            continue
        sd = x.std() * y.std()
        if sd <= 1e-6:
            continue
        best = max(best, float((x * y).mean() / sd))
    return best


def _joint_hist(g, bins=16):
    h, w = g.shape
    x = np.repeat(np.arange(w, dtype=np.float32), h) // max(1, w // bins)
    y = g.ravel().astype(np.float32)
    hist, _, _ = np.histogram2d(x, y, bins=[bins, bins], range=[[0, bins], [0, 256]])
    return hist / max(1.0, hist.sum())


def hist_corr(a, b, bins=16):
    h1, h2 = _joint_hist(a, bins), _joint_hist(b, bins)
    return float((h1 * h2).sum())


# ----------------------------------------------------------------------------- baseline cache
def baseline_features(path):
    if path in BASELINE_FEATS:
        return BASELINE_FEATS[path]
    bgr = load_bgr(path)
    if bgr is None:
        BASELINE_FEATS[path] = None
        return None
    gray = to_gray(bgr)
    kp, des = feats(gray)
    BASELINE_FEATS[path] = dict(bgr=bgr, gray=gray, kp=kp, des=des,
                                sky=sky_fraction(bgr), col=col_energy(gray))
    return BASELINE_FEATS[path]


def srgb_f32(bgr):
    rgb = cv2.cvtColor(bgr, cv2.COLOR_BGR2RGB).astype(np.float32) / 255.0
    return np.transpose(rgb, (2, 0, 1))


# ----------------------------------------------------------------------------- core
def identify(bgr, baselines_dir, ppd=None, do_flip=True):
    if bgr is None:
        return []
    gray = to_gray(bgr)
    kp_p, des_p = feats(gray)
    rows = []
    for name in sorted(os.listdir(baselines_dir)):
        if not name.lower().endswith('.png'):
            continue
        shot = name[:-4]
        bf = baseline_features(os.path.join(baselines_dir, name))
        if bf is None:
            continue
        good = match(des_p, bf['des'])
        M, mS = similarity(bf['kp'], kp_p, good)
        inl_s = int(mS.sum()) if mS is not None else 0
        H, mH = homography(bf['kp'], kp_p, good)
        inl_h = int(mH.sum()) if mH is not None else 0
        cov, _ = coverage(kp_p, good, mS, gray.shape) if mS is not None else (0.0, 0)
        # mirrored variant
        flip = cv2.flip(bgr, 1)
        kp_pf, des_pf = feats(to_gray(flip))
        goodf = match(des_pf, bf['des'])
        Mf, mSf = similarity(bf['kp'], kp_pf, goodf)
        inl_sf = int(mSf.sum()) if mSf is not None else 0
        mirrored = bool(inl_sf > inl_s + 3 and inl_sf >= inl_s * 1.4)
        if mirrored:
            M, mS, inl_s = Mf, mSf, inl_sf
            good = goodf
            kp_use = kp_pf
            cov, _ = coverage(kp_use, good, mS, gray.shape) if mS is not None else (0.0, 0)
        else:
            kp_use = kp_p
        degenerate = bool(inl_h > 2.5 * max(1, inl_s))
        col = col_energy(gray)
        ncc = ncc_shift(bf['col'], col)
        hc = hist_corr(bf['gray'], gray)
        sky_d = abs(sky_fraction(bgr) - bf['sky'])
        aligned = None
        if do_flip and M is not None and inl_s >= 6:
            warped = cv2.warpAffine(bgr, M, (bf['bgr'].shape[1], bf['bgr'].shape[0]))
            mask = cv2.warpAffine(np.ones_like(gray, dtype=np.float32), M,
                                  (bf['gray'].shape[1], bf['gray'].shape[0]))
            m = mask > 0.5
            if m.sum() > 0.05 * m.size:
                err = FLIP.compute_ldrflip(srgb_f32(bf['bgr']), srgb_f32(warped), ppd)[0]
                aligned = float(err[m].mean())
        rows.append(dict(shot=shot, inliers=inl_s, projective_inliers=inl_h,
                         coverage=round(cov, 3), degenerate_projective=degenerate,
                         mirrored=mirrored, ncc=round(ncc, 3), hist=round(hc, 3),
                         sky_delta=round(sky_d, 3), aligned_flip=aligned))
    rows.sort(key=lambda r: (-(r['inliers'] or 0),
                              -(r['coverage'] or 0),
                              r['aligned_flip'] if r['aligned_flip'] is not None else 9))
    for r in rows:
        if r['inliers'] >= SAME_VIEWPOINT_INLIERS and r['coverage'] >= MIN_COVERAGE:
            r['verdict'] = 'same_viewpoint_likely'
        elif r['inliers'] >= POSSIBLE_INLIERS:
            r['verdict'] = 'possible_same_viewpoint'
        elif r['inliers'] >= 3 or (r['ncc'] > 0.55 and r['hist'] > 0.55):
            r['verdict'] = 'same_place_other_spot'
        else:
            r['verdict'] = 'unlikely'
    return rows


def candidates_from_dir(args):
    out = []
    if args.photo:
        out.append((os.path.basename(args.photo), args.photo))
    if args.video:
        import subprocess
        tmp = os.environ.get('SHOT_ID_TMP', '/workspace/tmp/shot_id_frames')
        os.makedirs(tmp, exist_ok=True)
        subprocess.run(['ffmpeg', '-y', '-v', 'error', '-i', args.video,
                        '-vf', 'fps=%s' % args.fps, '-frames:v', str(args.max_frames),
                        os.path.join(tmp, 'f_%04d.jpg')], check=True)
        for f in sorted(os.listdir(tmp)):
            out.append((f, os.path.join(tmp, f)))
    if args.dir:
        names = {}
        if args.manifest and os.path.exists(args.manifest):
            if args.manifest.endswith('.csv'):
                for r in csv.DictReader(open(args.manifest, encoding='utf-8')):
                    if r.get('file'):
                        names[r['file']] = r.get('key', '')
            else:
                j = json.load(open(args.manifest, encoding='utf-8'))
                for r in (j if isinstance(j, list) else j.get('rows', [])):
                    if r.get('file'):
                        names[r['file']] = r.get('key', '')
        for f in sorted(os.listdir(args.dir)):
            p = os.path.join(args.dir, f)
            if os.path.isfile(p) and f.lower().endswith(('.jpg', '.jpeg', '.png', '.webp')):
                out.append((names.get(f, f), p))
    return out


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--photo')
    ap.add_argument('--video')
    ap.add_argument('--fps', default='1')
    ap.add_argument('--max-frames', type=int, default=40)
    ap.add_argument('--dir')
    ap.add_argument('--manifest')
    ap.add_argument('--baselines', default=os.path.join(ROOT, 'tools', 'cine', 'baselines'))
    ap.add_argument('--ppd', type=float, default=60.0)
    ap.add_argument('--no-flip', action='store_true')
    ap.add_argument('--out')
    ap.add_argument('--md')
    ap.add_argument('--selftest', action='store_true')
    a = ap.parse_args()

    if a.selftest:
        return selftest()

    rows = []
    for label, path in candidates_from_dir(a):
        bgr = load_bgr(path)
        if bgr is None:
            continue
        res = identify(bgr, a.baselines, ppd=a.ppd, do_flip=not a.no_flip)
        if not res:
            continue
        best = res[0]
        rows.append(dict(candidate=label, path=path, shot=best['shot'],
                         verdict=best['verdict'], inliers=best['inliers'],
                         coverage=best['coverage'],
                         projective_inliers=best['projective_inliers'],
                         degenerate_projective=best['degenerate_projective'],
                         mirrored=best['mirrored'], aligned_flip=best['aligned_flip'],
                         ncc=best['ncc'], hist=best['hist'],
                         per_shot=[{'shot': r['shot'], 'inliers': r['inliers'],
                                    'cov': r['coverage'],
                                    'flip': r['aligned_flip']} for r in res]))
        print('%-28s -> %-22s %-24s inl=%-3d cov=%.2f proj=%-3d flip=%s' % (
            label[:28], best['shot'], best['verdict'], best['inliers'],
            best['coverage'], best['projective_inliers'],
            ('%.3f' % best['aligned_flip']) if best['aligned_flip'] is not None else '-'), flush=True)

    if a.out:
        json.dump(rows, open(a.out, 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
        print('wrote', a.out)
    if a.md:
        md = ['# candidate -> shot', '',
              '| candidate | shot | verdict | inliers | coverage | projective (false-positive check) | aligned FLIP | mirrored |',
              '|---|---|---|---|---|---|---|---|']
        for r in rows:
            md.append('| %s | %s | %s | %d | %.2f | %d%s | %s | %s |' % (
                r['candidate'], r['shot'], r['verdict'], r['inliers'], r['coverage'],
                r['projective_inliers'],
                ' DEGENERATE' if r['degenerate_projective'] else '',
                ('%.3f' % r['aligned_flip']) if r['aligned_flip'] is not None else '-',
                'yes' if r['mirrored'] else 'no'))
        open(a.md, 'w', encoding='utf-8').write('\n'.join(md) + '\n')
        print('wrote', a.md)
    return 0


def _perspective_grid(h, w, vx, vy, colour):
    """A road-like pattern converging to a vanishing point - the classic false-positive bait."""
    im = np.full((h, w, 3), colour, dtype=np.uint8)
    for i in range(-6, 7):
        x0 = int(vx + i * 9)
        cv2.line(im, (x0, h - 1), (int(vx + i * 60), int(vy)), (30, 30, 30), 2)
    for k in range(6):
        y = int(vy + (h - vy) * (k / 5.0) ** 2.2)
        cv2.line(im, (0, y), (w, y), (60, 60, 60), 2)
    return im


def selftest():
    ok = True
    rng = np.random.default_rng(7)
    tmp = os.environ.get('SHOT_ID_TMP', '/workspace/tmp/shot_id_selftest')
    os.makedirs(tmp, exist_ok=True)
    bdir = os.path.join(tmp, 'baselines')
    os.makedirs(bdir, exist_ok=True)

    base = (rng.random((360, 640, 3)) * 60).astype(np.uint8)
    cv2.rectangle(base, (80, 200), (560, 260), (200, 200, 190), -1)
    for x in range(100, 560, 40):
        cv2.rectangle(base, (x, 120), (x + 14, 200), (30, 30, 30), -1)
    cv2.imwrite(os.path.join(bdir, 'x_noon.png'), base)

    rows = identify(base, bdir, do_flip=False)
    if not rows or rows[0]['shot'] != 'x_noon':
        print('FAIL identification', rows[:1])
        ok = False
    elif rows[0]['inliers'] < 8:
        print('FAIL self inliers too low', rows[0]['inliers'])
        ok = False
    else:
        print('self match: shot=%s inliers=%d cov=%.2f verdict=%s' % (
            rows[0]['shot'], rows[0]['inliers'], rows[0]['coverage'], rows[0]['verdict']))

    other = (rng.random((360, 640, 3)) * 255).astype(np.uint8)
    rows2 = identify(other, bdir, do_flip=False)
    if rows2 and rows2[0]['inliers'] >= SAME_VIEWPOINT_INLIERS:
        print('FAIL noise matched', rows2[0])
        ok = False
    else:
        print('noise match: inliers=%d verdict=%s' % (rows2[0]['inliers'], rows2[0]['verdict']))

    mir = cv2.flip(base, 1)
    rows3 = identify(mir, bdir, do_flip=False)
    if not rows3 or not rows3[0]['mirrored']:
        print('FAIL mirror not detected', rows3[:1])
        ok = False
    else:
        print('mirror detected, inliers=%d' % rows3[0]['inliers'])

    # false-positive guard: two road grids with *different* vanishing points are projectively
    # related but not similar - a projective matcher calls this a match, a similarity must not.
    g1 = _perspective_grid(360, 640, 320, 150, (120, 120, 120))
    g2 = _perspective_grid(360, 640, 150, 90, (120, 120, 120))
    cv2.imwrite(os.path.join(bdir, 'y_noon.png'), g1)
    r4 = identify(g2, bdir, do_flip=False)
    top = [r for r in r4 if r['shot'] == 'y_noon']
    if top:
        t = top[0]
        if t['verdict'] == 'same_viewpoint_likely':
            print('FAIL vanishing-point false positive accepted', t)
            ok = False
        else:
            print('vanishing-point guard: inl=%d proj=%d cov=%.2f verdict=%s' % (
                t['inliers'], t['projective_inliers'], t['coverage'], t['verdict']))
    print('shot_id selftest: %s' % ('PASS' if ok else 'FAIL'))
    return 0 if ok else 1


if __name__ == '__main__':
    raise SystemExit(main())
