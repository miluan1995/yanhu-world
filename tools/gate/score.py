#!/usr/bin/env python3
"""tools/gate/score.py — offline scoring of a Street-gate run (own code, MIT like the repo). Runs LOCALLY only.

  python3 tools/gate/score.py --run RUN_ID [--dir work/gate] [--ref ../assets/reference/user-photos] [--out gate.csv]
  python3 tools/gate/score.py --head DIR --base DIR ...      (already-downloaded artifacts)

Downloads the run's artifacts gate-*-head / gate-*-base (our frames + timing.json, GitHub REST API; GITHUB_TOKEN
header if set), then for every camera in tools/gate/cams.json compares OUR frame with the LOCAL 豆包 photo:
  flip  LDR-FLIP mean (NVlabs, BSD-3, vendored tools/cine/qa/third_party/flip), photo resized to the frame, ppd as work/city-12
  luma  mean Rec.709 luma (0–1) frame − photo          sat  mean HSV saturation (0–1) frame − photo
  draws draw calls at that camera (timing.json draw.calls)   MB  first-load city bytes at that camera (city.bytes / 1e6)
Photos never leave this machine; nothing here is uploaded. Memory: one 1024×576 pair at a time (~150 MB peak).

Rule (per street; every camera of the street must hold):
  dflip = flip(head) − flip(base) ≤ +0.002   (noise band; base = main rendered in the same run with the same cameras)
  spawn draws(head) < 450   ·   MB(head) ≤ 5.0 at every gate camera
  → PASS (merge allowed) / FAIL (reason) / NOBASE (base frame missing: cannot judge, do not merge)
Exit code 0 = all streets PASS, 1 = any FAIL/NOBASE.
"""
import argparse, csv, io, json, os, subprocess, sys, zipfile
import numpy as np
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, '/workspace/tools/cine-pylib'); sys.path.insert(0, os.path.join(HERE, '../cine/qa/third_party/flip'))
from PIL import Image
import flip_api as FLIP

NOISE, DRAWS_MAX, MB_MAX = 0.002, 450, 5.0
REPO = 'miluan1995/yanhu-world'
PPD = (0.7 * 3840 / 0.7) * np.pi / 180

def api(path, raw=False):
    h = ['-H', f"Authorization: Bearer {os.environ['GITHUB_TOKEN']}"] if os.environ.get('GITHUB_TOKEN') else []
    out = subprocess.run(['curl', '-sfL', '-m', '180', *h, f'https://api.github.com/repos/{REPO}/{path}'], capture_output=True, check=True).stdout
    return out if raw else json.loads(out)

def fetch(run, d):
    arts = api(f'actions/runs/{run}/artifacts')['artifacts']; got = {}
    for a in arts:
        side = a['name'].rsplit('-', 1)[-1]
        if side not in ('head', 'base') or a['expired']: continue
        dst = os.path.join(d, side); os.makedirs(dst, exist_ok=True)
        zipfile.ZipFile(io.BytesIO(api(f"actions/artifacts/{a['id']}/zip", raw=True))).extractall(dst); got[side] = dst
    return got.get('head'), got.get('base')

def timing(d):
    try: return {r['id']: r for r in json.load(open(os.path.join(d, 'timing.json')))}
    except Exception: return {}

def a01(im): return np.asarray(im, dtype=np.float32) / 255.0
def stats(rgb):   # rgb HxWx3 0–1
    luma = float((rgb @ np.array([0.2126, 0.7152, 0.0722], np.float32)).mean())
    mx, mn = rgb.max(2), rgb.min(2); sat = float(np.where(mx > 1e-6, (mx - mn) / np.maximum(mx, 1e-6), 0).mean())
    return luma, sat

def score(frame_png, photo):
    r = Image.open(frame_png).convert('RGB'); p = Image.open(photo).convert('RGB').resize(r.size, Image.LANCZOS)
    R, P = a01(r), a01(p)
    flip = float(FLIP.compute_ldrflip(P.transpose(2, 0, 1), R.transpose(2, 0, 1), PPD)[0].mean())
    (lr, sr), (lp, sp) = stats(R), stats(P)
    return flip, lr - lp, sr - sp

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--run'); ap.add_argument('--head'); ap.add_argument('--base')
    ap.add_argument('--dir', default='work/gate'); ap.add_argument('--ref', default='../assets/reference/user-photos')
    ap.add_argument('--cams', default=os.path.join(HERE, 'cams.json')); ap.add_argument('--out', default=None)
    a = ap.parse_args()
    head, base = a.head, a.base
    if a.run:
        d = os.path.join(a.dir, str(a.run)); head, base = fetch(a.run, d)
    out = a.out or os.path.join(os.path.dirname(head or a.dir), 'gate.csv')
    cams = json.load(open(a.cams)); th, tb = timing(head) if head else {}, timing(base) if base else {}
    sp = (th.get('spawn_noon') or {}).get('draw') or {}; spawn_draws = sp.get('calls')
    rows, by_street = [], {}
    for c in cams:
        cid = f"{c['name']}_{c['t']}"; photo = os.path.join(a.ref, c['ref'])
        fh = os.path.join(head, cid + '.png') if head else None; fb = os.path.join(base, cid + '.png') if base else None
        rec = {'street': c['street'], 'cam': c['name'], 'flip': '', 'luma': '', 'sat': '', 'draws': '', 'MB': '',
               'base_flip': '', 'dflip': '', 'spawn_draws': spawn_draws if spawn_draws is not None else '', 'flags': '+'.join(c['flags']), 'verdict': ''}
        why = []
        if not os.path.exists(photo): why.append('photo missing locally')
        if not (fh and os.path.exists(fh)): why.append('head frame missing')
        if not why:
            f, l, s = score(fh, photo); rec.update(flip=f'{f:.4f}', luma=f'{l:+.4f}', sat=f'{s:+.4f}')
            t = th.get(cid, {}); rec['draws'] = (t.get('draw') or {}).get('calls', '')
            mb = (t.get('city') or {}).get('bytes'); rec['MB'] = f'{mb / 1e6:.2f}' if mb is not None else ''
            if fb and os.path.exists(fb):
                bf = score(fb, photo)[0]; rec['base_flip'] = f'{bf:.4f}'; rec['dflip'] = f'{f - bf:+.4f}'
                if f - bf > NOISE: why.append(f'FLIP worse by {f - bf:+.4f} (> {NOISE})')
            else: why.append('NOBASE')
            if rec['MB'] == '' or float(rec['MB']) > MB_MAX: why.append(f"first load {rec['MB'] or '?'} MB (> {MB_MAX})")
        if spawn_draws is None or spawn_draws >= DRAWS_MAX: why.append(f'spawn draws {spawn_draws} (≥ {DRAWS_MAX} or missing)')
        rec['verdict'] = 'PASS' if not why else ('NOBASE' if why == ['NOBASE'] else 'FAIL: ' + '; '.join(why))
        rows.append(rec); by_street.setdefault(c['street'], []).append(rec['verdict'])
    with open(out, 'w', newline='') as f:
        w = csv.DictWriter(f, fieldnames=list(rows[0].keys()) if rows else ['street']); w.writeheader(); w.writerows(rows)
    print(f'gate.csv → {out}  (spawn draws {spawn_draws})')
    for r in rows: print(f"  {r['street']:4s} {r['cam']:14s} flip {r['flip'] or '-':7s} base {r['base_flip'] or '-':7s} d {r['dflip'] or '-':8s} luma {r['luma'] or '-':8s} sat {r['sat'] or '-':8s} draws {r['draws']} MB {r['MB']}  {r['verdict']}")
    ok = True
    for s, v in by_street.items():
        st = 'PASS' if all(x == 'PASS' for x in v) else ('NOBASE' if all(x in ('PASS', 'NOBASE') for x in v) else 'FAIL')
        ok &= st == 'PASS'; print(f'street {s}: {st}')
    sys.exit(0 if ok else 1)

if __name__ == '__main__': main()
