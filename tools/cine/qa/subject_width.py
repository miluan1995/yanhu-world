#!/usr/bin/env python3
"""subject_width.py: the subject must stay readable: its projected bbox width, scaled to a 1920 px wide frame, must be
>= the shot's subject.min_width_px_1080p (article: hero >= 170 px at 1080p).

usage: python3 tools/cine/qa/subject_width.py <video> [--shots tools/cine/shots.json] [--until T] [--json out.json]

Reads the render's .frames.jsonl. Source of the bbox, in order:
  1. subject_rect_css from window.__subjectRect() (renderAt builds; INTEGRATION.md step 7) — the real projected bbox;
  2. otherwise SKIP with a note. We do not guess a width from the camera alone: the subject's mesh (e-bike, car,
     钟楼) and occluders decide what is visible. A camera-only estimate is printed for reference, marked 【估】.
--until: gate only frames with t < T (e.g. cg05_aerial shrinks the rider on purpose after ~25 s).
Exit 0 pass/skip, 1 fail.
"""
import argparse, json, math, os, sys
import _common as C

SUBJECT_SIZE_M = {'ebike': (0.7, 1.8), 'car': (1.8, 4.5), 'zhonglou': (20.8, 20.8)}  # (frontal width, length) 【估】


def est_px(frame, size, W):
    """camera-only 【估】: projected width = w*|cos a| + l*|sin a| (a = view ray vs subject heading) over the frame width
    at that distance. Ignores occlusion, perspective of the bbox, and the rider's height."""
    cam, p, hd = frame['cam'], frame.get('subject_track'), frame.get('subject_heading')
    if not p:
        return None
    d = math.dist(cam['pos'], p)
    fw = d * 36.0 / cam['focal_mm']
    w, l = size
    a = math.atan2(p[0] - cam['pos'][0], p[2] - cam['pos'][2]) - (hd or 0.0)
    return round(W * (w * abs(math.cos(a)) + l * abs(math.sin(a))) / fw, 1) if fw else None


def main():
    ap = argparse.ArgumentParser(); ap.add_argument('video'); ap.add_argument('--shots', default=os.path.join(C.CINE, 'shots.json'))
    ap.add_argument('--until', type=float); ap.add_argument('--json'); a = ap.parse_args()
    meta, fr = C.load_meta(a.video), C.load_frames_jsonl(a.video)
    doc = json.load(open(a.shots)); shot = next((s for s in doc['shots'] if s['id'] == meta.get('shot')), None)
    if not shot or not shot.get('subject'):
        print('SKIP subject width: shot has no subject'); return
    sub = shot['subject']; need = sub.get('min_width_px_1080p', 170)
    W = meta.get('size', [1920, 1080])[0]; scale = 1920.0 / W; dsf = meta.get('dsf', 1)
    rects = [(f['t'], f['subject_rect_css']) for f in fr if f.get('subject_rect_css') and (a.until is None or f['t'] < a.until)]
    res = {'shot': shot['id'], 'subject': sub.get('id'), 'min_px_1080p': need}
    est = [est_px(f, SUBJECT_SIZE_M.get(sub.get('id'), (1, 1)), 1920) for f in fr]
    est = [e for e in est if e is not None]
    if est:
        res['camera_only_estimate_px_1080p'] = [min(est), max(est)]
    if not rects:
        res['status'] = 'skip'
        res['why'] = 'no window.__subjectRect() data in .frames.jsonl (renderAt integration not in the build yet)'
        print(f"SKIP subject width ({sub.get('id')}, min {need} px @1080p): {res['why']}"
              + (f"; camera-only 【估】 {min(est)}–{max(est)} px" if est else ''))
    else:
        ws = [(t, r['w'] * dsf * scale) for t, r in rects]
        worst = min(ws, key=lambda x: x[1])
        res.update(status='pass' if worst[1] >= need else 'fail', min_px=round(worst[1], 1), at_t=worst[0], frames=len(ws),
                   below=[round(t, 3) for t, w in ws if w < need][:50])
        print(f"{'PASS' if res['status'] == 'pass' else 'FAIL'} subject width: min {worst[1]:.1f} px @1080p at t={worst[0]:.3f}s (need {need}); "
              f"{len(res['below'])} of {len(ws)} frames below")
    if a.json:
        json.dump(res, open(a.json, 'w'), indent=1)
    sys.exit(1 if res.get('status') == 'fail' else 0)


if __name__ == '__main__':
    main()
