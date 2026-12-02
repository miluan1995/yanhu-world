#!/usr/bin/env python3
"""flash_gate.py: WCAG 2.3.1 general-flash gate. Fails when any 1 s window holds more than 3 flashes.

usage: python3 tools/cine/qa/flash_gate.py <video> [--json out.json]

A flash is a pair of opposing changes of mean relative luminance by >= 10% of the maximum where the darker state is
under 0.80 (WCAG "general flash"). Every frame is measured at 320 px wide on the video's own frame clock.
flash_transitions() / max_in_window() are taken from scenario-labs/skills
scenario-kinetic-music-video/scripts/dynamism_check.py (MIT, © 2026 Scenario Inc.); that script resamples to 60 fps,
we keep the native rate, so the window is counted in seconds.
Limits: whole-frame mean only (WCAG's 341x256 px area rule and the red-flash rule are not modelled).
"""
import argparse, json, sys
import _common as C

FLASH_DELTA, FLASH_DARK, FLASH_MAX = 0.10, 0.80, 3


def flash_transitions(lum):
    out, trend = [], 0
    hi = lo = start = float(lum[0])
    for i, v in enumerate(float(x) for x in lum):
        if trend >= 0:
            hi = max(hi, v)
        if trend <= 0:
            lo = min(lo, v)
        if trend <= 0 and v - lo >= FLASH_DELTA and lo < FLASH_DARK:
            if out:
                out[-1][2] = start - lo
            out.append([i, 1, 0.0]); start, trend, hi = lo, 1, v
        elif trend >= 0 and hi - v >= FLASH_DELTA and v < FLASH_DARK:
            if out:
                out[-1][2] = hi - start
            out.append([i, -1, 0.0]); start, trend, lo = hi, -1, v
    if out:
        out[-1][2] = abs((hi if trend == 1 else lo) - start)
    return out


def max_in_window(times, width=1.0):
    times = sorted(times)
    best, at, a = 0, None, 0
    for b, t in enumerate(times):
        while t - times[a] >= width - 1e-9:
            a += 1
        if b - a + 1 > best:
            best, at = b - a + 1, times[a]
    return best, at


def main():
    ap = argparse.ArgumentParser(); ap.add_argument('video'); ap.add_argument('--json'); a = ap.parse_args()
    s = C.probe(a.video)
    w = 320; h = max(2, round(s['height'] * w / s['width'] / 2) * 2)
    lum = [C.rel_luminance(f) for f in C.frames(a.video, w, h)]
    if not lum:
        sys.exit('no frames decoded')
    tr = flash_transitions(lum)
    n, at = max_in_window([f / s['fps'] for f, _, _ in tr])
    flashes = n / 2
    res = {'frames': len(lum), 'fps': s['fps'], 'lum_min': min(lum), 'lum_max': max(lum),
           'max_frame_step': max([abs(lum[i] - lum[i - 1]) for i in range(1, len(lum))] or [0]),
           'transitions': tr, 'max_flashes_per_s': flashes, 'at_s': at, 'limit': FLASH_MAX, 'pass': flashes <= FLASH_MAX}
    print(f"frames {len(lum)}; rel. luminance {res['lum_min']:.3f}–{res['lum_max']:.3f}; biggest frame step {res['max_frame_step']:.3f}; "
          f"transitions {len(tr)}; max {flashes:g} flashes in 1 s" + (f' at {at:.2f}s' if at is not None else ''))
    print(('PASS' if res['pass'] else 'FAIL') + f' flash gate (≤{FLASH_MAX}/s)')
    if a.json:
        json.dump(res, open(a.json, 'w'), indent=1)
    sys.exit(0 if res['pass'] else 1)


if __name__ == '__main__':
    main()
