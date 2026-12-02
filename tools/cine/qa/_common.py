"""Shared helpers for tools/cine/qa. Pure Python + numpy (+ Pillow/OpenCV where noted); ffmpeg/ffprobe on PATH.

On the ARM sandbox the libraries live outside the repo: PYTHONPATH=/workspace/tools/cine-pylib (numpy, Pillow,
opencv-python-headless). On Windows: `py -m pip install numpy pillow opencv-python-headless`.
"""
import json, os, subprocess, sys

HERE = os.path.dirname(os.path.abspath(__file__))
CINE = os.path.dirname(HERE)
REPO = os.path.dirname(os.path.dirname(CINE))
PROJECT = os.path.dirname(REPO)
for p in (os.environ.get('CINE_PYLIB', ''), '/workspace/tools/cine-pylib'):
    if p and os.path.isdir(p) and p not in sys.path:
        sys.path.insert(0, p)


def probe(video):
    p = subprocess.run(['ffprobe', '-v', 'error', '-select_streams', 'v:0', '-count_packets', '-show_entries',
                        'stream=width,height,avg_frame_rate,nb_read_packets,codec_name,pix_fmt', '-of', 'json', video],
                       capture_output=True, text=True, check=True)
    s = json.loads(p.stdout)['streams'][0]
    n, _, d = s['avg_frame_rate'].partition('/')
    s['fps'] = float(n) / float(d or 1)
    s['frames'] = int(s.get('nb_read_packets', 0))
    return s


def frames(video, w=None, h=None, pix='rgb24'):
    """Yield decoded frames as uint8 numpy arrays (H, W, 3), optionally scaled."""
    import numpy as np
    s = probe(video)
    W, H = w or s['width'], h or s['height']
    vf = ['-vf', f'scale={W}:{H}:flags=area'] if (W, H) != (s['width'], s['height']) else []
    p = subprocess.Popen(['ffmpeg', '-nostdin', '-v', 'error', '-i', video, *vf, '-f', 'rawvideo', '-pix_fmt', pix, '-'],
                         stdout=subprocess.PIPE)
    n = W * H * 3
    try:
        while True:
            b = p.stdout.read(n)
            if len(b) < n:
                break
            yield np.frombuffer(b, np.uint8).reshape(H, W, 3)
    finally:
        p.kill(); p.wait(); p.stdout.close()


def sidecar(video, suffix):
    stem = os.path.splitext(video)[0]
    f = stem + suffix
    return f if os.path.exists(f) else None


def load_meta(video):
    f = sidecar(video, '.meta.json')
    return json.load(open(f)) if f else {}


def load_frames_jsonl(video):
    f = sidecar(video, '.frames.jsonl')
    return [json.loads(l) for l in open(f) if l.strip()] if f else []


def srgb_to_linear(u8):
    import numpy as np
    c = u8.astype(np.float32) / 255.0
    return np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)


def rel_luminance(u8):
    """Mean WCAG relative luminance (0–1) of an sRGB uint8 frame."""
    import numpy as np
    lin = srgb_to_linear(u8)
    return float((lin @ np.array([0.2126, 0.7152, 0.0722], np.float32)).mean())
