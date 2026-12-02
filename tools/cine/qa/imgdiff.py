#!/usr/bin/env python3
"""imgdiff.py: pixel difference between two renders of the same frame (seek check, repeatability).

usage: python3 tools/cine/qa/imgdiff.py A.jpg B.jpg [--heat out.jpg] [--max-mean 0.5] [--max-frac 0.001] [--thr 8]

Prints JSON: identical (sha256 of decoded pixels), mean/max abs diff (0–255, RGB), fraction of pixels whose largest
channel diff > thr, PSNR. PASS when mean <= max-mean and frac <= max-frac. JPEG capture noise alone is ~0 for two
identical framebuffers (same encoder, same input), so a deterministic frame should read identical or nearly so.
"""
import argparse, hashlib, json, sys
import _common  # noqa: F401  (sets the library path)
import numpy as np
from PIL import Image


def main():
    ap = argparse.ArgumentParser(); ap.add_argument('a'); ap.add_argument('b'); ap.add_argument('--heat')
    ap.add_argument('--max-mean', type=float, default=0.5); ap.add_argument('--max-frac', type=float, default=0.001)
    ap.add_argument('--thr', type=int, default=8); ap.add_argument('--label', default='')
    x = ap.parse_args()
    A = np.asarray(Image.open(x.a).convert('RGB'), np.int16); B = np.asarray(Image.open(x.b).convert('RGB'), np.int16)
    if A.shape != B.shape:
        print(json.dumps({'label': x.label, 'error': f'size {A.shape} vs {B.shape}', 'pass': False})); sys.exit(1)
    d = np.abs(A - B); dm = d.max(axis=2)
    mse = float((d.astype(np.float64) ** 2).mean())
    r = {'label': x.label, 'identical': hashlib.sha256(A.tobytes()).hexdigest() == hashlib.sha256(B.tobytes()).hexdigest(),
         'mean_abs': round(float(d.mean()), 4), 'max_abs': int(d.max()), f'frac_gt{x.thr}': round(float((dm > x.thr).mean()), 6),
         'psnr_db': round(10 * np.log10(255 ** 2 / mse), 2) if mse > 0 else float('inf')}
    r['pass'] = r['mean_abs'] <= x.max_mean and r[f'frac_gt{x.thr}'] <= x.max_frac
    if x.heat:
        h = np.clip(dm.astype(np.float32) * 8, 0, 255).astype(np.uint8)
        Image.fromarray(np.stack([h, h // 3, 255 - h], -1)).save(x.heat, quality=90)
    print(json.dumps(r))
    sys.exit(0 if r['pass'] else 1)


if __name__ == '__main__':
    main()
