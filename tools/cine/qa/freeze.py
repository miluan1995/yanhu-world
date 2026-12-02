#!/usr/bin/env python3
"""freeze.py: ffmpeg freezedetect wrapper. Every unplanned frozen stretch is a bug (a stale capture, a loop that
stopped, a camera that did not move).

usage: python3 tools/cine/qa/freeze.py <video> [--strict] [--allow START:END ...] [--json out.json]

Two settings, both reported:
  article  freezedetect=n=-60dB:d=0.5   (seeconvm, "Motion Design with Fable 5.2", §10)
  strict   freezedetect=n=0.003:d=0.25  (scenario-labs/skills kinetic engines, MIT)
--allow marks planned holds (seconds, video time). Exit 1 if an unplanned freeze is found by the gate setting
(article by default, strict with --strict).
"""
import argparse, json, re, subprocess, sys

SETTINGS = {'article': 'n=-60dB:d=0.5', 'strict': 'n=0.003:d=0.25'}


def detect(video, opts):
    p = subprocess.run(['ffmpeg', '-nostdin', '-hide_banner', '-i', video, '-vf', f'freezedetect={opts}', '-map', '0:v:0',
                        '-f', 'null', '-'], capture_output=True, text=True)
    out, cur = [], {}
    for line in p.stderr.splitlines():
        m = re.search(r'freeze_(start|duration|end): ([\d.]+)', line)
        if not m:
            continue
        cur[m.group(1)] = float(m.group(2))
        if m.group(1) == 'end':
            out.append(cur); cur = {}
    if 'start' in cur:                       # frozen until the last frame
        cur['end'] = None; cur['duration'] = None; cur['open'] = True; out.append(cur)
    return out


def main():
    ap = argparse.ArgumentParser(description=__doc__.split('\n\n')[0])
    ap.add_argument('video'); ap.add_argument('--strict', action='store_true')
    ap.add_argument('--allow', nargs='*', default=[]); ap.add_argument('--json')
    a = ap.parse_args()
    allow = [tuple(map(float, x.split(':'))) for x in a.allow]
    res = {}
    for name, opts in SETTINGS.items():
        fr = detect(a.video, opts)
        for f in fr:
            f['planned'] = any(s <= f['start'] and (f.get('end') or 1e9) <= e + 1e-3 for s, e in allow)
        res[name] = {'filter': f'freezedetect={opts}', 'freezes': fr, 'unplanned': sum(1 for f in fr if not f['planned'])}
        print(f"{name:7s} {res[name]['filter']}: {len(fr)} freeze(s), unplanned {res[name]['unplanned']}"
              + ''.join(f"\n   {f['start']:.3f}s → {f['end'] if f.get('end') is not None else 'END'} ({f.get('duration') or 'open'} s){' planned' if f['planned'] else ''}" for f in fr))
    gate = 'strict' if a.strict else 'article'
    res['gate'] = gate; res['pass'] = res[gate]['unplanned'] == 0
    print(('PASS' if res['pass'] else 'FAIL') + f' freeze gate ({gate})')
    if a.json:
        json.dump(res, open(a.json, 'w'), indent=1)
    sys.exit(0 if res['pass'] else 1)


if __name__ == '__main__':
    main()
