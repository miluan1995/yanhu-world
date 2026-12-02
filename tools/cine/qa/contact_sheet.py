#!/usr/bin/env python3
"""contact_sheet.py: the motion review sheets. Stills lie; a one-frame-per-shot spot check missed a defect at 11.0 s
that 10.5 s did not show (scenario-labs/skills lesson), so we scan at 2 fps and look at every cut frame by frame.

usage: python3 tools/cine/qa/contact_sheet.py <video> --out DIR [--rate 2] [--cuts 6,12,17] [--offset T0] [--cols 6]

Writes DIR/<stem>_scan_<rate>fps.jpg (every 1/rate s, labelled with time and frame) and DIR/<stem>_cut_<t>.jpg
(frames -1/0/+1 around each cut). Cuts default to the render's .meta.json `cuts_s` (sequence time) minus its `t0`
(--offset overrides); cuts outside the clip are skipped. Needs Pillow.
"""
import argparse, os
import _common as C


def label(im, text):
    from PIL import ImageDraw
    d = ImageDraw.Draw(im)
    d.rectangle([0, 0, 8 * len(text) + 8, 16], fill=(0, 0, 0))
    d.text((4, 2), text, fill=(255, 255, 0))
    return im


def sheet(tiles, cols, path):
    from PIL import Image
    w, h = tiles[0].size
    rows = (len(tiles) + cols - 1) // cols
    S = Image.new('RGB', (cols * w, rows * h), (20, 20, 20))
    for i, t in enumerate(tiles):
        S.paste(t, ((i % cols) * w, (i // cols) * h))
    S.save(path, quality=90)
    return path


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('video'); ap.add_argument('--out', required=True); ap.add_argument('--rate', type=float, default=2.0)
    ap.add_argument('--cuts'); ap.add_argument('--offset', type=float); ap.add_argument('--cols', type=int, default=6)
    ap.add_argument('--tile', type=int, default=320)
    a = ap.parse_args()
    from PIL import Image
    os.makedirs(a.out, exist_ok=True)
    s = C.probe(a.video); fps = s['fps']
    tw = a.tile; th = round(s['height'] * tw / s['width'])
    stem = os.path.splitext(os.path.basename(a.video))[0]
    meta = C.load_meta(a.video)
    t0 = a.offset if a.offset is not None else meta.get('t0', 0.0)
    cuts = [float(x) for x in a.cuts.split(',')] if a.cuts else meta.get('cuts_s', [])
    all_frames = [Image.fromarray(f) for f in C.frames(a.video, tw, th)]
    n = len(all_frames)
    step = max(1, round(fps / a.rate))
    scan = [label(all_frames[k].copy(), f'{k / fps:6.2f}s f{k}') for k in range(0, n, step)]
    if (n - 1) % step:
        scan.append(label(all_frames[n - 1].copy(), f'{(n - 1) / fps:6.2f}s f{n - 1} last'))
    out = [sheet(scan, a.cols, os.path.join(a.out, f'{stem}_scan_{a.rate:g}fps.jpg'))]
    done_cuts = []
    for c in cuts:
        k = round((c - t0) * fps)
        if not 1 <= k < n - 1:
            continue
        tiles = [label(all_frames[j].copy(), f'cut {c:g}s f{j} ({j - k:+d})') for j in (k - 1, k, k + 1)]
        out.append(sheet(tiles, 3, os.path.join(a.out, f'{stem}_cut_{c:g}.jpg'))); done_cuts.append(c)
    print(f'{n} frames @ {fps:g} fps; scan sheet {len(scan)} tiles every {step} frames; cuts in clip: {done_cuts or "none"}'
          + (f' (sequence cuts {cuts}, clip starts at t0={t0:g}s)' if cuts else ''))
    for p in out:
        print('wrote', p)


if __name__ == '__main__':
    main()
