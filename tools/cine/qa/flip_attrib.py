#!/usr/bin/env python3
"""flip_attrib.py — split a shot's FLIP error per surface and rank what to fix next.

Why: FLIP is the north-star metric (every gate shot has to reach <= 0.30 against the real
photo), but it arrives as one number per shot. palette_attrib.py answers "which surface is the
wrong colour"; this one answers the stronger question: "which surface is costing us FLIP, and
what would this shot's FLIP be if that surface were perfect?".

Method
  FLIP (vendored NVlabs/flip, qa/third_party/flip) returns a per-pixel error map, and the
  metric is the MEAN of that map. A mean decomposes exactly over a partition of the pixels:

      mean(FLIP) = sum_i  share_i * mean_error_i          (share_i = fraction of pixels of i)

  so "surface i made perfect" predicts  mean(FLIP) - share_i * mean_error_i, and the worklist
  is ranked by contribution_i = share_i * mean_error_i - how much of the shot's total FLIP
  that surface is responsible for. It is an upper bound (a surface can never be worse than
  the reference itself), and it is the number to plan against.

Input
  --reference REF.png   the real photo (local corpus, never committed) - the FLIP reference
  --render   R.png      our render of the same shot
  --matid    M.png      the id mask of the render (R byte = surface id, ?matid=1)
  --legend   L.json     {"<id>": "<surface>"} from window.__yhMatIdCapture()
  --ppd      67.0       pixels per degree (FLIP default observer)
  --out      DIR        report dir (json + md + chart + error map)

  The render is resized to the reference's size first (same convention as still_metrics.py);
  the mask is resized with NEAREST so the labels stay intact. The reference and the render
  must be the same framing - that is the existing "same-camera reference frame" contract.

Output
  per surface: pixel share, mean/p50/p95 FLIP error, contribution (share x mean error),
  error_share (what fraction of the shot's FLIP lives in that surface) and flip_if_fixed
  (the shot's FLIP if that surface were perfect), plus a cumulative plan for the top-k.

  python3 tools/cine/qa/flip_attrib.py --reference ref.png --render r.png --matid m.png \
      --legend l.json --out out/
  python3 tools/cine/qa/flip_attrib.py --selftest
"""
import argparse, json, os, sys
from collections import OrderedDict

import numpy as np
from PIL import Image

import _common as C

sys.path.insert(0, os.path.join(C.HERE, 'third_party', 'flip'))
import flip_api as FLIP  # noqa: E402


def load_rgb(p):
    return np.asarray(Image.open(p).convert('RGB'), np.float32) / 255.0


def load_ids(p, size=None):
    """The id mask is a label map: the R byte IS the surface id (not a colour)."""
    im = Image.open(p).convert('RGB')
    if size is not None and im.size != size:
        im = im.resize(size, Image.NEAREST)
    return np.asarray(im)[:, :, 0].astype(np.int32)


def error_map(ref, ren, ppd):
    """Per-pixel FLIP error (H, W) between the reference and the render."""
    rf = np.transpose(ref, (2, 0, 1)).astype(np.float32)
    tf = np.transpose(ren, (2, 0, 1)).astype(np.float32)
    return FLIP.compute_ldrflip(rf, tf, ppd)[0]


def analyse(err, ids, legend):
    flat = ids.reshape(-1)
    uniq, counts = np.unique(flat, return_counts=True)
    total = flat.size
    eflat = err.reshape(-1)
    gmean = float(err.mean())
    rows = []
    for u, c in zip(uniq, counts):
        name = legend.get(str(int(u)))
        if name is None:
            name = 'id:%d' % int(u)
        m = flat == u
        e = eflat[m]
        share = 100.0 * c / total
        mean = float(e.mean())
        contrib = share / 100.0 * mean
        rows.append(OrderedDict(
            surface=name, id=int(u), pixels=int(c), share=round(share, 3),
            flip_mean=round(mean, 5),
            flip_p50=round(float(np.percentile(e, 50)), 5),
            flip_p95=round(float(np.percentile(e, 95)), 5),
            contribution=round(contrib, 5),
            error_share=round(100.0 * contrib / gmean, 2) if gmean > 0 else 0.0,
            flip_if_fixed=round(gmean - contrib, 5),
        ))
    rows.sort(key=lambda r: (-r['contribution'], -r['share']))
    for i, r in enumerate(rows):
        r['rank'] = i + 1
    # cumulative plan: perfect the top-k surfaces, one after the other
    plan, acc = [], 0.0
    for r in rows:
        acc += r['contribution']
        plan.append(OrderedDict(k=len(plan) + 1, surface=r['surface'],
                                flip_after=round(gmean - acc, 5),
                                gain=round(acc, 5)))
    return rows, gmean, plan


def write_report(rows, gmean, plan, outdir, meta):
    os.makedirs(outdir, exist_ok=True)
    total = OrderedDict(
        flip_mean=round(gmean, 5),
        flip_median=round(float(meta['median']), 5),
        flip_p95=round(float(meta['p95']), 5),
        surfaces=len(rows),
        top1_error_share=rows[0]['error_share'] if rows else 0.0,
        flip_if_top1_fixed=rows[0]['flip_if_fixed'] if rows else round(gmean, 5),
    )
    with open(os.path.join(outdir, 'flip_attrib.json'), 'w') as f:
        json.dump({'total': total, 'surfaces': rows, 'plan': plan, 'meta': meta['meta']},
                  f, indent=1, ensure_ascii=False)
    lines = ['| # | surface | share % | flip mean | contribution | error share % | flip if fixed |',
             '|---|---|---|---|---|---|---|']
    for r in rows:
        lines.append('| %d | %s | %.2f | %.5f | %.5f | %.1f | %.5f |' % (
            r['rank'], r['surface'], r['share'], r['flip_mean'], r['contribution'],
            r['error_share'], r['flip_if_fixed']))
    lines.append('')
    lines.append('shot FLIP %.5f  (median %.5f, p95 %.5f) over %d surfaces' % (
        gmean, total['flip_median'], total['flip_p95'], len(rows)))
    lines.append('')
    lines.append('| k | surface | flip after perfecting top-k | gain |')
    lines.append('|---|---|---|---|')
    for p in plan[:10]:
        lines.append('| %d | %s | %.5f | %.5f |' % (p['k'], p['surface'], p['flip_after'], p['gain']))
    with open(os.path.join(outdir, 'flip_attrib.md'), 'w') as f:
        f.write('\n'.join(lines) + '\n')
    try:
        import matplotlib
        matplotlib.use('Agg')
        import matplotlib.pyplot as plt
        top = rows[:16][::-1]
        fig, ax = plt.subplots(figsize=(8, max(2.2, 0.42 * len(top) + 1.2)))
        ax.barh([r['surface'] for r in top], [r['contribution'] for r in top], color='#8a6f5a')
        ax.set_xlabel('contribution to shot FLIP (share x mean error)')
        ax.set_title('FLIP attribution - where the error lives')
        ax.grid(axis='x', alpha=.3)
        fig.tight_layout()
        fig.savefig(os.path.join(outdir, 'flip_attrib.png'), dpi=110)
        plt.close(fig)
    except Exception as e:      # matplotlib is optional
        print('chart skipped:', e, file=sys.stderr)
    return os.path.join(outdir, 'flip_attrib.md')


def selftest():
    """Two flat bands, one perturbed: the decomposition must add up and must rank it first."""
    h, w = 160, 240
    ref = np.zeros((h, w, 3), np.float32)
    ref[:80] = (0.45, 0.48, 0.42)
    ref[80:] = (0.55, 0.55, 0.56)
    ren = ref.copy()
    ren[80:] = (0.78, 0.70, 0.55)              # band-b drifts warm and light
    ids = np.zeros((h, w), np.int32)
    ids[80:] = 1
    legend = {'0': 'band-a', '1': 'band-b'}
    err = error_map(ref, ren, 67.0)
    rows, gmean, plan = analyse(err, ids, legend)
    sum_c = sum(r['contribution'] for r in rows)
    ok_add = abs(sum_c - gmean) < 1e-5
    ok_rank = rows[0]['surface'] == 'band-b'
    ok_dom = rows[0]['error_share'] > 80.0
    ok_fix = abs(rows[0]['flip_if_fixed'] - (gmean - rows[0]['contribution'])) < 2e-5   # 5-dp rounding
    for r in rows:
        print('   %-8s share %6.2f%%  flip_mean %.5f  contribution %.5f  error_share %5.1f%%  '
              'flip_if_fixed %.5f' % (r['surface'], r['share'], r['flip_mean'], r['contribution'],
                                     r['error_share'], r['flip_if_fixed']))
    print('shot FLIP %.5f   sum(contributions) %.5f  (add up: %s)' % (
        gmean, sum_c, 'OK' if ok_add else 'FAIL'))
    print('top surface = %s (%s), holds %.1f%% of the error (%s)' % (
        rows[0]['surface'], 'OK' if ok_rank else 'FAIL', rows[0]['error_share'],
        'OK' if ok_dom else 'FAIL'))
    print('flip_if_fixed consistent: %s' % ('OK' if ok_fix else 'FAIL'))
    bad = [ok_add, ok_rank, ok_dom, ok_fix].count(False)
    print('selftest: %s' % ('PASS' if bad == 0 else 'FAIL (%d)' % bad))
    return 0 if bad == 0 else 1


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--reference'); ap.add_argument('--render'); ap.add_argument('--matid')
    ap.add_argument('--legend'); ap.add_argument('--ppd', type=float, default=67.0)
    ap.add_argument('--out', default=''); ap.add_argument('--selftest', action='store_true')
    x = ap.parse_args()
    if x.selftest:
        return selftest()
    if not (x.reference and x.render and x.matid and x.legend):
        ap.error('--reference, --render, --matid and --legend are required')
    ref_im = Image.open(x.reference).convert('RGB')
    ren_im = Image.open(x.render).convert('RGB')
    if ren_im.size != ref_im.size:
        ren_im = ren_im.resize(ref_im.size, Image.LANCZOS)      # same convention as still_metrics.py
    ref = np.asarray(ref_im, np.float32) / 255.0
    ren = np.asarray(ren_im, np.float32) / 255.0
    ids = load_ids(x.matid, ref_im.size)
    legend = json.load(open(x.legend))
    if isinstance(legend, dict) and 'legend' in legend:
        legend = legend['legend']
    err = error_map(ref, ren, x.ppd)
    rows, gmean, plan = analyse(err, ids, legend)
    meta = {'median': float(np.median(err)), 'p95': float(np.percentile(err, 95)),
            'meta': {'reference': os.path.basename(x.reference), 'render': os.path.basename(x.render),
                     'ppd': x.ppd, 'size': list(ref_im.size)}}
    outdir = x.out or '.'
    md = write_report(rows, gmean, plan, outdir, meta)
    Image.fromarray((np.clip(err, 0, 1) * 255).astype(np.uint8)).save(
        os.path.join(outdir, 'flip_error_map.png'))
    for r in rows[:12]:
        print('%-16s share %6.2f%%  flip_mean %.5f  contrib %.5f  error_share %5.1f%%  '
              'flip_if_fixed %.5f' % (r['surface'], r['share'], r['flip_mean'], r['contribution'],
                                      r['error_share'], r['flip_if_fixed']))
    print('shot FLIP %.5f  ->  perfecting the top surface predicts %.5f' % (
        gmean, rows[0]['flip_if_fixed'] if rows else gmean))
    print('report: %s' % md)
    return 0


if __name__ == '__main__':
    sys.exit(main())
