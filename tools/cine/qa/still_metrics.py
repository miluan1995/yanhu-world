#!/usr/bin/env python3
"""still_metrics.py: per shot, our render vs the 屿境 target still → metrics.csv + target | render | FLIP triptych.

usage: python3 tools/cine/qa/still_metrics.py --renders DIR [--shots tools/cine/shots.json] [--targets DIR]
                                             [--out DIR] [--ppd 67.0] [--only yj02,yj14]
  --renders  folder holding one image per shot: <shot_id>.png|.jpg (e.g. frames from render.mjs --keep, or stills)
  --targets  default <project>/assets/reference/user-photos/saltlake/target-yujing  (REFERENCE ONLY: never copied into
             app/public, never committed. Triptychs and metrics go to --out, default <project>/work/cine/metrics,
             which is outside the repo.)

Metrics per shot (render resized to the target's size first, like measure.py):
  flip_mean / flip_median / flip_p95   LDR-FLIP (NVlabs/flip, BSD-3-Clause, vendored compute_ldrflip in
                                       qa/third_party/flip; the pip `flip-evaluator` wheel needs a C++ compiler and
                                       has no aarch64 wheel, so on this ARM box it does not install). ppd 67 = the
                                       FLIP default observer (0.7 m wide 4K monitor at 0.7 m).
  luma p1/p50/p99, sat, local, clipped  from /workspace/tools/threejs-realism/measure.py region_stats (MIT, Scott Sun)
                                       for the reference and the render.
  in_palette                           render luma p1 7–17, p50 110–147, p99 220–239, sat 0.16–0.25 (TARGET.md numbers).
"""
import argparse, csv, glob, json, os, sys
import _common as C
import numpy as np
from PIL import Image

sys.path.insert(0, os.environ.get('MEASURE_DIR', '/workspace/tools/threejs-realism'))
try:
    import measure as M                      # region_stats(a, classes)
except Exception:                           # pragma: no cover - Windows without the tool checkout
    M = None
sys.path.insert(0, os.path.join(C.HERE, 'third_party', 'flip'))
import flip_api as FLIP                      # noqa: E402

PALETTE = {'p1': (7, 17), 'p50': (110, 147), 'p99': (220, 239), 'sat': (0.16, 0.25)}


def stats(a):
    if M:
        return M.region_stats(a, None)
    L = a @ np.array([0.2126, 0.7152, 0.0722])
    mx, mn = a.max(2) / 255, a.min(2) / 255
    s = np.where(mx > 1e-6, (mx - mn) / np.maximum(mx, 1e-6), 0)
    return {'pct': {f'p{p}': round(float(np.percentile(L, p)), 1) for p in (1, 50, 99)}, 'sat': round(float(s.mean()), 3),
            'local': None, 'clipped': round(float((a.max(axis=2) >= 250).mean()), 4)}


def find_render(d, sid):
    for ext in ('png', 'jpg', 'jpeg'):
        p = os.path.join(d, f'{sid}.{ext}')
        if os.path.exists(p):
            return p
    return None


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--renders', required=True)
    ap.add_argument('--shots', default=os.path.join(C.CINE, 'shots.json'))
    ap.add_argument('--targets', default=os.path.join(C.PROJECT, 'assets', 'reference', 'user-photos', 'saltlake', 'target-yujing'))
    ap.add_argument('--out', default=os.path.join(C.PROJECT, 'work', 'cine', 'metrics'))
    ap.add_argument('--ppd', type=float, default=(0.7 * 3840 / 0.7) * np.pi / 180)
    ap.add_argument('--only')
    a = ap.parse_args()
    if os.path.realpath(a.out).startswith(os.path.realpath(C.REPO) + os.sep):
        sys.exit('refusing --out inside the repo: triptychs contain reference pixels')
    os.makedirs(a.out, exist_ok=True)
    doc = json.load(open(a.shots))
    only = set(a.only.split(',')) if a.only else None
    rows = []
    for s in doc['shots']:
        if only and s['id'] not in only:
            continue
        ref = s.get('reference')
        ren = find_render(a.renders, s['id'])
        row = {'shot': s['id'], 'reference': ref or '', 'render': ren or '', 'status': ''}
        if not ref:
            row['status'] = 'no reference still for this shot'; rows.append(row); continue
        rp = os.path.join(a.targets, ref)
        if not os.path.exists(rp):
            row['status'] = f'reference missing: {rp}'; rows.append(row); continue
        if not ren:
            row['status'] = 'no render'; rows.append(row); continue
        R = Image.open(rp).convert('RGB'); T = Image.open(ren).convert('RGB')
        if T.size != R.size:
            T = T.resize(R.size, Image.LANCZOS)
        r8, t8 = np.asarray(R), np.asarray(T)
        rf = (r8.astype(np.float32) / 255).transpose(2, 0, 1); tf = (t8.astype(np.float32) / 255).transpose(2, 0, 1)
        e = FLIP.compute_ldrflip(rf, tf, a.ppd)[0]
        sr, st = stats(r8.astype(np.float64)), stats(t8.astype(np.float64))
        row.update(status='ok', flip_mean=round(float(e.mean()), 4), flip_median=round(float(np.median(e)), 4),
                   flip_p95=round(float(np.percentile(e, 95)), 4),
                   ref_p1=sr['pct']['p1'], ref_p50=sr['pct']['p50'], ref_p99=sr['pct']['p99'], ref_sat=sr['sat'],
                   p1=st['pct']['p1'], p50=st['pct']['p50'], p99=st['pct']['p99'], sat=st['sat'], local=st.get('local'), clipped=st['clipped'])
        hits = [k for k, (lo, hi) in PALETTE.items() if lo <= (st['sat'] if k == 'sat' else st['pct'][k]) <= hi]
        row['in_palette'] = f'{len(hits)}/4 ' + ','.join(hits)
        import cv2
        heat = cv2.applyColorMap(np.clip(e * 255, 0, 255).astype(np.uint8), cv2.COLORMAP_MAGMA)[..., ::-1]
        trip = np.concatenate([r8, t8, heat], 1)
        Image.fromarray(trip).save(os.path.join(a.out, f'{s["id"]}_triptych.jpg'), quality=88)
        rows.append(row)
        print(f"{s['id']:10s} FLIP {row['flip_mean']:.4f}  luma p1/p50/p99 {st['pct']['p1']:.0f}/{st['pct']['p50']:.0f}/{st['pct']['p99']:.0f} "
              f"(ref {sr['pct']['p1']:.0f}/{sr['pct']['p50']:.0f}/{sr['pct']['p99']:.0f})  sat {st['sat']:.3f} (ref {sr['sat']:.3f})  palette {row['in_palette']}")
    keys = ['shot', 'reference', 'render', 'status', 'flip_mean', 'flip_median', 'flip_p95', 'p1', 'p50', 'p99', 'sat', 'local',
            'clipped', 'ref_p1', 'ref_p50', 'ref_p99', 'ref_sat', 'in_palette']
    out = os.path.join(a.out, 'metrics.csv')
    with open(out, 'w', newline='') as f:
        w = csv.DictWriter(f, keys); w.writeheader(); [w.writerow({k: r.get(k, '') for k in keys}) for r in rows]
    for r in rows:
        if r['status'] != 'ok':
            print(f"{r['shot']:10s} {r['status']}")
    print('wrote', out)


if __name__ == '__main__':
    main()
