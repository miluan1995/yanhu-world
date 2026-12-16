#!/usr/bin/env python3
"""ref_photo_fetch.py - collect candidate reference photos for the review shots and the named
streets from the open web, into a LOCAL cache (never the repo).

Why
---
The colour gate compares our render against a photograph of the real scene
(tools/cine/qa/palette_attrib.py --reference).  Until now the only source of those photographs
was the author's own camera, which blocks the whole FLIP/dE attribution table.  This script does
the part that does not need the camera: it finds *candidate* photographs of the same places on
the open web, so the author can confirm a shortlist instead of shooting everything again.

What it does NOT do
-------------------
* It does not decide admissibility.  A web photo of the right place can still be the wrong lens,
  the wrong season, a daytime shot against a dusk gate, or have a tourist in front of the lens.
  The output is a shortlist; the "像不像" call stays human.
* It does not put anything in the repo.  Photos, manifests and caches go to --dir (default
  $REFPHOTO_DIR, else ~/.cache/yanhu/refphotos).  The repo keeps the tool and the numbers, never
  the images (repo rule no-reference).

Providers (no API key, no account)
----------------------------------
so360      image.so.com/j          Chinese web: news, gov, portals, blogs.  Its Chinese matching
            is token-based and weak - a spaced phrase can return 2 hits where a short
            space-free query returns 45.  It also throttles a datacenter IP, so every call
            retries with a backoff and the provider is dropped when it keeps failing.
toutiao    so.toutiao.com/search   The result page carries the source list as JSON.
commons    commons.wikimedia.org    CC-licensed; 403 "Too Many Reqs" from a shared IP -> dropped.
openverse  api.openverse.org        CC aggregator (Flickr and others).

Baidu image search is NOT used: it answers "Forbid spider access" (antiFlag) from a datacenter IP.

Usage
-----
  python3 tools/city/ref_photo_fetch.py --list-shots
  python3 tools/city/ref_photo_fetch.py --shots --dir /workspace/refphotos
  python3 tools/city/ref_photo_fetch.py --streets --limit-streets 40 --dir /workspace/refphotos
  python3 tools/city/ref_photo_fetch.py --selftest
"""
import argparse
import csv
import hashlib
import html as _html
import json
import math
import os
import re
import sys
import time
from concurrent.futures import ThreadPoolExecutor, as_completed
from urllib.parse import quote, urlparse

try:
    import requests
except ImportError:                                            # pragma: no cover
    print('requests is required', file=sys.stderr)
    raise SystemExit(2)
try:
    from PIL import Image
except ImportError:                                            # pragma: no cover
    print('Pillow is required', file=sys.stderr)
    raise SystemExit(2)

ROOT = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..'))
UA = ('Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) '
      'Chrome/120.0 Safari/537.36 YanhuWorldResearch/1.0')

# ---------------------------------------------------------------- world -> lon/lat
# app/src/map/mapmath.js ORIGIN (运城钟楼) + the same ll2xz the pipeline uses.
ORIGIN = {'lon': 110.99099, 'lat': 35.01529}
_D2R = math.pi / 180.0
MX = math.cos(ORIGIN['lat'] * _D2R) * 111320.0
MY = 110574.0 + (111694.0 - 110574.0) * math.sin(ORIGIN['lat'] * _D2R) ** 2


def world_to_lonlat(x, z):
    return ORIGIN['lon'] + x / MX, ORIGIN['lat'] - z / MY


# ---------------------------------------------------------------- the review shots
# The 12 gate shots of tools/shots/shots.json -> the baseline png name in tools/cine/baselines.
GATE_SHOTS = [
    ('causeway', 'noon'), ('causeway', 'dusk'),
    ('platform', 'noon'), ('platform_haze', 'noon'),
    ('aerial', 'noon'), ('aerial_haze', 'noon'),
    ('junction', 'noon'), ('junction_haze', 'noon'),
    ('eye', 'noon'), ('street', 'noon'), ('temple', 'noon'), ('citywide', 'noon'),
]

# Queries per shot: what must be visible in the photo.  Space-free on purpose (see so360).
SHOT_QUERIES = {
    'causeway': ['zh:运城盐湖栈道', 'zh:盐湖木栈道', 'zh:盐湖006号灯杆', 'zh:运城盐湖',
                 'en:Yuncheng salt lake', 'en:salt lake causeway China'],
    'causeway_dusk': ['zh:运城盐湖落日', 'zh:盐湖栈道落日', 'zh:运城盐湖黄昏',
                      'en:Yuncheng salt lake sunset', 'en:salt lake sunset China'],
    'platform': ['zh:盐湖观景台', 'zh:运城盐湖观景台', 'zh:盐湖观景平台',
                 'en:Yuncheng salt lake platform', 'en:salt lake observation tower China'],
    'platform_haze': ['zh:盐湖观景台', 'zh:运城盐湖观景台',
                      'en:Yuncheng salt lake platform', 'en:salt lake observation tower China'],
    'aerial': ['zh:运城盐湖航拍', 'zh:盐湖航拍', 'zh:运城盐湖空中',
               'en:Yuncheng salt lake aerial', 'en:salt lake aerial China'],
    'aerial_haze': ['zh:运城盐湖航拍', 'zh:盐湖航拍',
                    'en:Yuncheng salt lake aerial', 'en:salt lake aerial China'],
    'junction': ['zh:盐湖路口', 'zh:跨湖大道运城', 'zh:运城盐湖十字路口',
                 'en:Yuncheng cross lake road', 'en:salt lake road China'],
    'junction_haze': ['zh:盐湖路口', 'zh:跨湖大道运城',
                      'en:Yuncheng cross lake road', 'en:salt lake road China'],
    'eye': ['zh:盐湖堤坝', 'zh:运城盐湖湖堤', 'zh:盐湖步道',
            'en:Yuncheng salt lake embankment', 'en:salt lake dyke China'],
    'street': ['zh:运城解放南路', 'zh:运城钟楼街景', 'zh:运城南风街', 'zh:运城街道',
               'en:Yuncheng street', 'en:Yuncheng city street'],
    'temple': ['zh:运城关帝庙', 'zh:解州关帝庙', 'zh:关帝庙运城',
               'en:Guandi Temple Yuncheng', 'en:Jiezhou Guandi Temple'],
    'citywide': ['zh:运城城市全景', 'zh:运城全景', 'zh:运城航拍城市',
                 'en:Yuncheng city panorama', 'en:Yuncheng skyline'],
}


# ---------------------------------------------------------------- http


def _get(url, timeout=25):
    r = requests.get(url, headers={'User-Agent': UA, 'Accept-Language': 'zh-CN,zh;q=0.9'},
                     timeout=timeout)
    r.raise_for_status()
    return r.text


def _get_retry(url, tries=3, pause=4.0):
    for attempt in range(tries):
        try:
            return _get(url)
        except Exception as e:                                   # noqa: BLE001
            sys.stderr.write('  retry %d: %s\n' % (attempt + 1, e))
            time.sleep(pause * (attempt + 1))
    return None


# ---------------------------------------------------------------- providers


def so360(query, page=0):
    """360 image search.  Two pages of 30 per query."""
    url = ('https://image.so.com/j?src=360chrome&pn=%d&ps=30&sn=0&q=' % (page * 30)) + quote(query)
    data = _get_retry(url, tries=2, pause=3.0)
    if data is None:
        return
    try:
        payload = json.loads(data)
    except ValueError:
        return
    for it in payload.get('list') or []:
        img = it.get('https') if str(it.get('https', '')).startswith('http') else it.get('img')
        if not img:
            img = it.get('thumb')
        if not img:
            continue
        try:
            w, h = int(it.get('width') or 0), int(it.get('height') or 0)
        except (TypeError, ValueError):
            w = h = 0
        yield dict(provider='so360', title=(it.get('title') or '').strip(), img_url=img,
                   page_url=it.get('link') or '', host=it.get('site') or urlparse(img).netloc,
                   license='', w=w, h=h)


def toutiao(query):
    """Toutiao image search.  The result page carries the source list as JSON."""
    url = 'https://so.toutiao.com/search?dvpf=pc&source=input&keyword=' + quote(query)
    # Toutiao serves an empty result set for a repeated query for a while; one retry after a
    # pause is enough to get the same query answered.
    for attempt in range(3):
        page = _get_retry(url, tries=1, pause=1.0)
        if page is None:
            time.sleep(5.0 * (attempt + 1))
            continue
        un = _html.unescape(page)
        seen = set()
        found = 0
        for pat in (r'"detail_image_list":\[\{"url":"(https?://[^"]+)"', r'"img_url":"(https?://[^"]+)"'):
            for m in re.finditer(pat, un):
                u = m.group(1)
                if u in seen:
                    continue
                seen.add(u)
                found += 1
                yield dict(provider='toutiao', title='', img_url=u, page_url='',
                           host=urlparse(u).netloc, license='', w=0, h=0)
        if found:
            return
        time.sleep(6.0 * (attempt + 1))


def commons(query):
    """Wikimedia Commons.  403 "Too Many Reqs" from a shared IP -> the caller drops it."""
    url = ('https://commons.wikimedia.org/w/api.php?action=query&generator=search&gsrsearch='
           + quote(query + ' filetype:bitmap') + '&gsrnamespace=6&gsrlimit=30&prop=imageinfo'
           '&iiprop=url|size|extmetadata&iiurlwidth=1600&format=json')
    page = _get_retry(url, tries=1, pause=1.0)
    if page is None:
        return
    try:
        data = json.loads(page)
    except ValueError:
        return
    for p in (data.get('query') or {}).get('pages', {}).values():
        ii = (p.get('imageinfo') or [{}])[0]
        em = ii.get('extmetadata') or {}
        img = ii.get('thumburl') or ii.get('url')
        if not img:
            continue
        yield dict(provider='commons', title=(p.get('title') or '').strip(), img_url=img,
                   page_url=ii.get('descriptionurl') or '', host='commons.wikimedia.org',
                   license=(em.get('LicenseShortName') or {}).get('value', ''),
                   artist=(em.get('Artist') or {}).get('value', '')[:120],
                   w=ii.get('width') or 0, h=ii.get('height') or 0)


def openverse(query):
    """Openverse: a CC aggregator (Flickr, Wikimedia, museums).  Reliable, no key.
    Its Chinese index is thin but the English one is not: "yuncheng" alone returns 240 hits."""
    for page in (1, 2):
        url = ('https://api.openverse.org/v1/images/?page_size=20&page=%d&q=' % page) + quote(query)
        page_html = _get_retry(url, tries=2, pause=3.0)
        if page_html is None:
            return
        try:
            data = json.loads(page_html)
        except ValueError:
            return
        for it in data.get('results') or []:
            img = it.get('url')
            if not img:
                continue
            yield dict(provider='openverse', title=(it.get('title') or '').strip(), img_url=img,
                       page_url=it.get('foreign_landing_url') or '', host=urlparse(img).netloc,
                       license=(it.get('license') or ''), artist=(it.get('creator') or '')[:120],
                       w=it.get('width') or 0, h=it.get('height') or 0)
        time.sleep(0.6)


def flickr_feed(query):
    """The Flickr public tag feed - no key, small yield, but it is another net."""
    url = ('https://www.flickr.com/services/feeds/photos_public.gne?tags=' + quote(query)
           + '&format=json&nojsoncallback=1')
    page = _get_retry(url, tries=2, pause=3.0)
    if page is None:
        return
    try:
        data = json.loads(page)
    except ValueError:
        return
    for it in data.get('items') or []:
        img = (it.get('media') or {}).get('m')
        if not img:
            continue
        yield dict(provider='flickr', title=(it.get('title') or '').strip(), img_url=img,
                   page_url=it.get('link') or '', host=urlparse(img).netloc, license='',
                   artist=(it.get('author') or '')[:80], w=0, h=0)


PROVIDERS = [('so360', so360), ('toutiao', toutiao), ('commons', commons),
            ('openverse', openverse), ('flickr', flickr_feed)]


# ---------------------------------------------------------------- shot table


def shot_table():
    """[(key, name, t, lon, lat, brg, fov, h)] for the 12 gate shots."""
    path = os.path.join(ROOT, 'tools', 'shots', 'shots.json')
    shots = json.load(open(path, encoding='utf-8'))
    by = {(s['name'], s.get('t')): s for s in shots if s.get('cam')}
    out = []
    for name, t in GATE_SHOTS:
        s = by.get((name, t))
        if not s:
            sys.stderr.write('no shot %s/%s\n' % (name, t))
            continue
        px, py, pz, tx, ty, tz, fov = [float(v) for v in s['cam'].split(',')]
        lon, lat = world_to_lonlat(px, pz)
        brg = math.degrees(math.atan2(tx - px, -(tz - pz))) % 360.0
        out.append(dict(key='%s_%s' % (name, t), name=name, t=t, lon=lon, lat=lat,
                        brg=brg, fov=fov, h=py))
    return out


def named_streets():
    """Unique street names from the committed road data (app/public/data/roads.json)."""
    path = os.path.join(ROOT, 'app', 'public', 'data', 'roads.json')
    ways = json.load(open(path, encoding='utf-8'))
    names = []
    for w in ways if isinstance(ways, list) else ways.values():
        n = (w.get('name') or w.get('n') or '').strip()
        if n and n not in names:
            names.append(n)
    return names


# ---------------------------------------------------------------- download


def download(url, dest_dir, referer='https://image.so.com/', max_bytes=12 * 1024 * 1024):
    try:
        r = requests.get(url, headers={'User-Agent': UA, 'Referer': referer},
                         timeout=25, stream=True)
        if r.status_code != 200:
            return None, 'http %d' % r.status_code
        buf = bytearray()
        for chunk in r.iter_content(65536):
            buf += chunk
            if len(buf) > max_bytes:
                return None, 'too big'
        data = bytes(buf)
    except Exception as e:                                       # noqa: BLE001
        return None, type(e).__name__
    if len(data) < 4096:
        return None, 'tiny'
    sha = hashlib.sha256(data).hexdigest()
    ext = '.png' if data[:8] == b'\x89PNG\r\n\x1a\n' else '.jpg'
    path = os.path.join(dest_dir, sha[:16] + ext)
    if not os.path.exists(path):
        with open(path, 'wb') as f:
            f.write(data)
    try:
        im = Image.open(path)
        im.verify()
        im = Image.open(path)
        w, h = im.size
    except Exception as e:                                       # noqa: BLE001
        try:
            os.remove(path)
        except OSError:
            pass
        return None, 'not an image (%s)' % type(e).__name__
    return dict(sha256=sha, path=path, bytes=len(data), w=w, h=h), None


# ---------------------------------------------------------------- run


def _referer(hit):
    if hit.get('page_url'):
        return hit['page_url']
    return {'so360': 'https://image.so.com/',
            'toutiao': 'https://so.toutiao.com/',
            'commons': 'https://commons.wikimedia.org/',
            'openverse': 'https://openverse.org/'}.get(hit.get('provider'), '')


def collect(targets, out_dir, per_query=12, providers=None, pause=0.8, workers=8, extra=None):
    """targets: [(key, label, [queries])] -> manifest rows.

    Searches run one query at a time (the engines throttle bursts); the image downloads of one
    query run in parallel, because a serial download of a few hundred files dominates the run."""
    photos = os.path.join(out_dir, 'photos')
    os.makedirs(photos, exist_ok=True)
    rows = []
    seen_img = set()
    seen_sha = set()
    providers = list(providers or [p for p, _ in PROVIDERS])
    fails = dict.fromkeys(providers, 0)
    for key, label, queries in targets:
        for q in queries:
            picked = []
            per_prov = {}
            want = providers
            if q.startswith('en:'):
                q = q[3:]
                want = [p for p in providers if p in ('openverse', 'flickr')]
            elif q.startswith('zh:'):
                q = q[3:]
                want = [p for p in providers if p in ('so360', 'toutiao', 'commons')]
            for pname, pfn in PROVIDERS:
                if pname not in want:
                    continue
                pages = (0, 1) if pname == 'so360' else (0,)
                hits = []
                for page in pages:
                    try:
                        hits.extend(pfn(q, page) if pname == 'so360' else pfn(q))
                    except Exception as e:                       # noqa: BLE001
                        sys.stderr.write('%s %r: %s\n' % (pname, q, e))
                        break
                    time.sleep(1.0 if pname == 'so360' else 0.4)
                if not hits:
                    fails[pname] = fails.get(pname, 0) + 1
                    if pname in ('so360', 'commons') and fails[pname] >= 2:
                        sys.stderr.write('%s dropped after %d empty rounds\n' % (pname, fails[pname]))
                        providers = [p for p in providers if p != pname]
                    write_manifest(rows, out_dir, extra)
                    continue
                for hit in hits:
                    u = hit['img_url']
                    if u in seen_img:
                        continue
                    if per_prov.get(pname, 0) >= per_query:
                        continue
                    seen_img.add(u)
                    per_prov[pname] = per_prov.get(pname, 0) + 1
                    picked.append(hit)
            if not picked:
                time.sleep(pause)
                continue
            with ThreadPoolExecutor(max_workers=workers) as ex:
                futs = {}
                for hit in picked:
                    futs[ex.submit(download, hit['img_url'], photos,
                                   referer=_referer(hit))] = hit
                for fut in as_completed(futs):
                    hit = futs[fut]
                    try:
                        dl, err = fut.result()
                    except Exception as e:                       # noqa: BLE001
                        dl, err = None, type(e).__name__
                    row = dict(key=key, label=label, query=q, provider=hit['provider'],
                               title=hit.get('title', ''), page_url=hit.get('page_url', ''),
                               img_url=hit['img_url'], host=hit.get('host', ''),
                               license=hit.get('license', ''))
                    if dl is None:
                        row['status'] = 'fail: ' + str(err)
                    elif dl['sha256'] in seen_sha:
                        row.update(status='dup', file=os.path.basename(dl['path']),
                                   sha256=dl['sha256'])
                    else:
                        seen_sha.add(dl['sha256'])
                        row.update(status='ok', file=os.path.basename(dl['path']),
                                   sha256=dl['sha256'], bytes=dl['bytes'],
                                   w=dl['w'], h=dl['h'])
                    rows.append(row)
            write_manifest(rows, out_dir, extra)
            time.sleep(pause)
    return rows


def write_manifest(rows, out_dir, extra=None):
    """Merge into the existing manifest: a run that dies half way must not lose what it got.
    Rows are unique per (key, provider, img_url)."""
    man = os.path.join(out_dir, 'manifest.json')
    old = []
    if os.path.exists(man):
        try:
            old = json.load(open(man, encoding='utf-8')).get('rows', [])
        except (ValueError, OSError):
            old = []
    seen = set((r.get('key'), r.get('provider'), r.get('img_url')) for r in old)
    merged = list(old)
    for r in rows:
        k = (r.get('key'), r.get('provider'), r.get('img_url'))
        if k in seen:
            continue
        seen.add(k)
        merged.append(r)
    json.dump(dict(generated=time.strftime('%Y-%m-%dT%H:%M:%S'), extra=extra or {}, rows=merged),
              open(man, 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
    rows = merged
    cols = ['key', 'label', 'query', 'provider', 'status', 'title', 'host', 'license', 'w', 'h',
            'file', 'sha256', 'page_url', 'img_url']
    with open(os.path.join(out_dir, 'manifest.csv'), 'w', newline='', encoding='utf-8') as f:
        w = csv.DictWriter(f, fieldnames=cols, extrasaction='ignore')
        w.writeheader()
        for r in rows:
            w.writerow(r)
    return man


# ---------------------------------------------------------------- selftest


def selftest():
    ok = True
    lon, lat = world_to_lonlat(0.0, 0.0)
    if abs(lon - ORIGIN['lon']) > 1e-9 or abs(lat - ORIGIN['lat']) > 1e-9:
        print('FAIL origin', lon, lat)
        ok = False
    lon, lat = world_to_lonlat(1000.0, -1000.0)
    if abs((lon - ORIGIN['lon']) - 1000.0 / MX) > 1e-12 or abs((lat - ORIGIN['lat']) - 1000.0 / MY) > 1e-12:
        print('FAIL offset')
        ok = False
    shots = {s['key']: s for s in shot_table()}
    if 'causeway_noon' not in shots:
        print('FAIL shot table')
        ok = False
    else:
        s = shots['causeway_noon']
        if not (34.98 < s['lat'] < 35.00 and 110.99 < s['lon'] < 111.02):
            print('FAIL causeway position', s['lat'], s['lon'])
            ok = False
    if len(shot_table()) != 12:
        print('FAIL shot count')
        ok = False
    ns = named_streets()
    if not ns or len(ns) != len(set(ns)):
        print('FAIL named streets', len(ns))
        ok = False
    print('ref_photo_fetch selftest: %s' % ('PASS' if ok else 'FAIL'))
    return 0 if ok else 1


def main():
    ap = argparse.ArgumentParser(description='collect candidate reference photos (local cache only)')
    ap.add_argument('--dir', default=os.environ.get('REFPHOTO_DIR',
                    os.path.expanduser('~/.cache/yanhu/refphotos')), help='cache dir (outside the repo)')
    ap.add_argument('--shots', action='store_true', help='collect for the 12 gate shots')
    ap.add_argument('--streets', action='store_true', help='collect for the named streets')
    ap.add_argument('--list-shots', action='store_true')
    ap.add_argument('--limit-streets', type=int, default=0)
    ap.add_argument('--per-query', type=int, default=12)
    ap.add_argument('--providers', default='so360,toutiao,commons,openverse')
    ap.add_argument('--only', default='', help='comma-separated keys to take (substring match)')
    ap.add_argument('--street-start', type=int, default=0, help='skip the first N named streets')
    ap.add_argument('--pause', type=float, default=0.8, help='seconds between queries')
    ap.add_argument('--selftest', action='store_true')
    a = ap.parse_args()

    if a.selftest:
        return selftest()
    if a.list_shots:
        for s in shot_table():
            print('%-16s lon=%.5f lat=%.5f brg=%6.1f fov=%5.1f h=%7.1f'
                  % (s['key'], s['lon'], s['lat'], s['brg'], s['fov'], s['h']))
        return 0
    if not (a.shots or a.streets):
        ap.print_help()
        return 2

    targets = []
    extra = {'shots': shot_table()}
    if a.shots:
        for s in shot_table():
            targets.append((s['key'], '%s @ %.5f,%.5f' % (s['name'], s['lat'], s['lon']),
                            SHOT_QUERIES.get(s['key'], [])))
    if a.streets:
        names = named_streets()
        if a.street_start:
            names = names[a.street_start:]
        if a.limit_streets:
            names = names[:a.limit_streets]
        extra['streets'] = names
        for n in names:
            targets.append(('street:' + n, n, ['zh:运城' + n, 'zh:' + n + '运城']))
    if a.only:
        keep = [k.strip() for k in a.only.split(',') if k.strip()]
        targets = [t for t in targets if any(k in t[0] for k in keep)]
        if not targets:
            print('no target matches --only %r' % a.only)
            return 2
    rows = collect(targets, a.dir, per_query=a.per_query,
                   providers=[p for p in a.providers.split(',') if p], extra=extra,
                   pause=a.pause)
    man = write_manifest(rows, a.dir, extra)
    good = sum(1 for r in rows if r['status'] == 'ok')
    print('ref_photo_fetch: %d candidates (%d ok, %d dup, %d fail) -> %s'
          % (len(rows), good, sum(1 for r in rows if r['status'] == 'dup'),
             sum(1 for r in rows if r['status'].startswith('fail')), man))
    return 0


if __name__ == '__main__':
    raise SystemExit(main())
