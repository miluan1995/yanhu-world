#!/usr/bin/env python3
"""place_colour.py - compare a photo of the place with our render, region by region.

Why
---
The colour gate needs the real colour of every surface.  The exact way to get it is a photo
from the *same camera position* (palette_attrib.py --reference samples the photo under each
surface's own mask).  Such a photo does not exist on the open web for the gate shots - see
docs/reference-photo-sourcing.md.

What this tool does instead: it takes a photo of the **same place, another spot** and compares
it with our render over normalised rectangles.  For each rectangle it reports

  * the photo's median colour there (the real colour of whatever is in that part of the scene),
  * the surfaces our render puts in the same rectangle, with their rendered median colours,
  * the dE00 between the photo and each of those surfaces, sorted, with the closest one first.

That answers the question the attribution table needs - "how far is our sky / water / road from
the real one" - without pretending the framing is the same.  It is a coarse, 5-8 region read,
not a per-pixel metric: FLIP still needs the same-position frame.

Usage
-----
  python3 tools/cine/qa/place_colour.py --render R.png --matid M.png --legend L.json \
      --reference photo.jpg --region "sky=0,0,1,0.2" --region "water=0,0.4,1,0.9" --out out/
  python3 tools/cine/qa/place_colour.py --selftest
"""
import argparse
import json
import os
import sys

import numpy as np
from PIL import Image

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from palette_attrib import srgb_to_lab, deltaE_ciede2000, load_rgb, load_ids   # noqa: E402


def hex_of(rgb):
    return '#%02x%02x%02x' % tuple(int(round(float(v) * 255)) for v in rgb)


def _box(v):
    x0, y0, x1, y1 = v
    if x1 < x0:
        x0, x1 = x1, x0
    if y1 < y0:
        y0, y1 = y1, y0
    return (max(0.0, x0), max(0.0, y0), min(1.0, x1), min(1.0, y1))


def parse_region(s):
    """'label=x0,y0,x1,y1' (normalised 0..1), or 'label=photo_box|render_box' when the photo
    and the render frame the same thing at different places - which is the normal case for a
    photo of the same place taken from another spot."""
    if '=' not in s:
        raise ValueError('region needs label=x0,y0,x1,y1, got %r' % s)
    label, _, box = s.partition('=')
    if '|' in box:
        pb, _, rb = box.partition('|')
        v1 = [float(x) for x in pb.split(',')]
        v2 = [float(x) for x in rb.split(',')]
        if len(v1) != 4 or len(v2) != 4:
            raise ValueError('both boxes need 4 numbers, got %r' % s)
        return label.strip(), _box(v1), _box(v2)
    v = [float(x) for x in box.split(',')]
    if len(v) != 4:
        raise ValueError('region box needs 4 numbers, got %r' % s)
    return label.strip(), _box(v), _box(v)


def region_stats(render, ids, legend, photo, label, pbox, rbox=None):
    rbox = rbox or pbox
    h, w = (ids.shape if ids is not None else render.shape[:2])
    x0, y0, x1, y1 = pbox
    px0, px1 = int(round(x0 * (w - 1))), int(round(x1 * (w - 1)))
    py0, py1 = int(round(y0 * (h - 1))), int(round(y1 * (h - 1)))
    px0, py0 = max(0, px0), max(0, py0)
    px1, py1 = min(w - 1, px1), min(h - 1, py1)
    if px1 <= px0 or py1 <= py0:
        return None
    rx0, ry0, rx1, ry1 = rbox
    qx0, qx1 = max(0, int(round(rx0 * (w - 1)))), min(w - 1, int(round(rx1 * (w - 1))))
    qy0, qy1 = max(0, int(round(ry0 * (h - 1)))), min(h - 1, int(round(ry1 * (h - 1))))
    if qx1 <= qx0 or qy1 <= qy0:
        return None
    sub_render = render[qy0:qy1 + 1, qx0:qx1 + 1]
    sub_ids = ids[qy0:qy1 + 1, qx0:qx1 + 1] if ids is not None else None
    ph, pw = photo.shape[:2]
    sx0, sx1 = int(round(x0 * (pw - 1))), int(round(x1 * (pw - 1)))
    sy0, sy1 = int(round(y0 * (ph - 1))), int(round(y1 * (ph - 1)))
    sx0, sx1 = max(0, sx0), min(pw - 1, sx1)
    sy0, sy1 = max(0, sy0), min(ph - 1, sy1)
    sub_photo = photo[sy0:sy1 + 1, sx0:sx1 + 1]
    if sub_photo.size == 0:
        return None

    pmed = np.median(sub_photo.reshape(-1, 3), axis=0)
    plab = srgb_to_lab(pmed)
    total = float(sub_ids.size) if sub_ids is not None else 1.0

    surf = []
    for u in (np.unique(sub_ids) if sub_ids is not None else []):
        m = sub_ids == u
        name = legend.get(str(int(u))) or ('id:%d' % int(u))
        rmed = np.median(sub_render[m], axis=0)
        rlab = srgb_to_lab(rmed)
        surf.append(dict(surface=name, id=int(u),
                         share=round(100.0 * float(m.sum()) / total, 2),
                         render_hex=hex_of(rmed),
                         render_lab=[round(float(x), 2) for x in rlab],
                         dE00=round(float(deltaE_ciede2000(plab, rlab)), 2)))
    surf.sort(key=lambda d: d['dE00'])
    # our render as a whole in that region
    rmed_all = np.median(sub_render.reshape(-1, 3), axis=0)
    return dict(region=label, photo_box=[round(v, 4) for v in pbox],
                render_box=[round(v, 4) for v in rbox],
                photo_hex=hex_of(pmed), photo_lab=[round(float(x), 2) for x in plab],
                photo_px=int(sub_photo.shape[0] * sub_photo.shape[1]),
                render_region_hex=hex_of(rmed_all),
                render_region_dE00=round(float(deltaE_ciede2000(plab, srgb_to_lab(rmed_all))), 2),
                closest=surf[0]['surface'] if surf else None,
                closest_dE00=surf[0]['dE00'] if surf else None,
                surfaces=surf)


def selftest():
    ok = True
    # a render with two surfaces: sky (blue) top, ground (grey) bottom; the photo shows the same
    render = np.zeros((100, 100, 3), np.float64)
    render[:50] = [0.2, 0.4, 0.8]
    render[50:] = [0.5, 0.5, 0.5]
    ids = np.zeros((100, 100), np.int32)
    ids[:50] = 1
    ids[50:] = 2
    legend = {'1': 'SkyShader', '2': 'ground'}
    photo = render.copy()
    out = region_stats(render, ids, legend, photo, 'sky', (0.0, 0.0, 1.0, 0.4))
    if out is None or out['closest'] != 'SkyShader' or out['closest_dE00'] > 1.0:
        print('FAIL same-colour region', out)
        ok = False
    if out and abs(out['photo_hex'] != '#3366cc') and out['photo_hex'] != '#3366cc':
        print('note median hex', out['photo_hex'])
    # a photo that does not match must show a big dE
    photo2 = np.zeros_like(render)
    photo2[:50] = [0.9, 0.2, 0.1]
    photo2[50:] = [0.5, 0.5, 0.5]
    out2 = region_stats(render, ids, legend, photo2, 'sky', (0.0, 0.0, 1.0, 0.4))
    if out2 is None or out2['closest_dE00'] < 10.0:
        print('FAIL wrong-colour region', out2)
        ok = False
    # the ground region must pick the other surface
    out3 = region_stats(render, ids, legend, photo, 'ground', (0.0, 0.6, 1.0, 1.0))
    if out3 is None or out3['closest'] != 'ground':
        print('FAIL ground region', out3)
        ok = False
    print('place_colour selftest: %s' % ('PASS' if ok else 'FAIL'))
    return 0 if ok else 1


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--render'); ap.add_argument('--matid'); ap.add_argument('--legend')
    ap.add_argument('--reference', help='a photo of the same place (not necessarily the same spot)')
    ap.add_argument('--region', action='append', default=[], help='label=x0,y0,x1,y1 (normalised)')
    ap.add_argument('--out', default='')
    ap.add_argument('--selftest', action='store_true')
    a = ap.parse_args()

    if a.selftest:
        return selftest()
    if not (a.render and a.reference and a.region):
        ap.print_help()
        return 2
    if bool(a.matid) != bool(a.legend):
        print('--matid and --legend go together', file=sys.stderr)
        return 2

    render = load_rgb(a.render)
    legend = {}
    if a.matid and a.legend:
        ids = load_ids(a.matid)
        legend = json.load(open(a.legend, encoding='utf-8'))
        if isinstance(legend, dict) and 'legend' in legend:
            legend = legend['legend']
        if render.shape[:2] != ids.shape[:2]:
            h, w = ids.shape[:2]
            render = np.asarray(Image.fromarray((render * 255).astype(np.uint8)).resize((w, h), Image.LANCZOS)) / 255.0
    else:
        # no mask: the comparison is region-level only (our render there vs the real photo there)
        ids = None
    pim = Image.open(a.reference).convert('RGB')
    photo = np.asarray(pim, np.float64) / 255.0

    rows = []
    for s in a.region:
        label, pbox, rbox = parse_region(s)
        st = region_stats(render, ids, legend, photo, label, pbox, rbox)
        if st:
            rows.append(st)
    payload = dict(render=a.render, reference=a.reference, regions=rows)
    outdir = a.out or '.'
    os.makedirs(outdir, exist_ok=True)
    with open(os.path.join(outdir, 'place_colour.json'), 'w', encoding='utf-8') as f:
        json.dump(payload, f, ensure_ascii=False, indent=1)
    lines = ['| region | photo median | photo Lab | our render there | dE00 (region) | closest surface | dE00 |',
             '|---|---|---|---|---|---|---|']
    for r in rows:
        lines.append('| %s | %s | %s | %s | %s | %s | %s |' % (
            r['region'], r['photo_hex'], r['photo_lab'], r['render_region_hex'],
            ('%.1f' % r['render_region_dE00']) if r['render_region_dE00'] is not None else '-',
            r['closest'] or '-',
            ('%.1f' % r['closest_dE00']) if r.get('closest_dE00') is not None else '-'))
    lines.append('')
    lines.append('per-surface detail')
    for r in rows:
        lines.append('')
        lines.append('**%s** (photo %s)' % (r['region'], r['photo_hex']))
        lines.append('')
        lines.append('| our surface | share % | our colour | dE00 vs photo |')
        lines.append('|---|---|---|---|')
        for s in r['surfaces'][:8]:
            lines.append('| %s | %.1f | %s | %.1f |' % (s['surface'], s['share'], s['render_hex'], s['dE00']))
    with open(os.path.join(outdir, 'place_colour.md'), 'w', encoding='utf-8') as f:
        f.write('\n'.join(lines) + '\n')
    for r in rows:
        print('%-14s photo %s  our region %s  dE %s   closest: %s (dE %s)' % (
            r['region'], r['photo_hex'], r['render_region_hex'],
            ('%.1f' % r['render_region_dE00']) if r['render_region_dE00'] is not None else '-',
            r['closest'] or '-',
            ('%.1f' % r['closest_dE00']) if r.get('closest_dE00') is not None else '-'))
    print('wrote', os.path.join(outdir, 'place_colour.md'))
    return 0


if __name__ == '__main__':
    raise SystemExit(main())
