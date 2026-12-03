# Own code (MIT like the repo). Packs the Blender bake PNGs into the app's lossless WebP maps + a small preview.
# usage: python3 tools/bake/pack.py IN_DIR OUT_DIR   (IN_DIR = bake_blender.py output)
import json, os, sys
import numpy as np
from PIL import Image
src, dst = sys.argv[1], sys.argv[2]; os.makedirs(dst, exist_ok=True)
meta = json.load(open(os.path.join(src, 'bake.json'))); total = 0
for name, r in meta['regions'].items():
    a = np.asarray(Image.open(os.path.join(src, name + '.png')).convert('RGB'))
    # R = sun visibility, G = sky occlusion; B unused by the app → constant (compresses away)
    a = a.copy(); a[..., 2] = 255
    p = os.path.join(dst, f'bake_{name}.webp'); Image.fromarray(a).save(p, 'WEBP', lossless=True, quality=100, method=6)
    r['file'] = os.path.basename(p); r['bytes'] = os.path.getsize(p); total += r['bytes']
    pv = Image.fromarray(np.stack([a[..., 0], a[..., 1], a[..., 1]], -1)); pv.thumbnail((1600, 1600)); pv.save(os.path.join(dst, f'preview_{name}.jpg'), quality=85)
meta['total_bytes'] = total
json.dump(meta, open(os.path.join(dst, 'bake.json'), 'w'), indent=1)
print(json.dumps({k: (v['w'], v['h'], v['bytes']) for k, v in meta['regions'].items()}), 'total', total)
