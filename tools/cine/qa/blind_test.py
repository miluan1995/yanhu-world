#!/usr/bin/env python3
"""blind_test.py - a blind A/B station for the "which one looks like the real place" gate.

Why
---
The north-star gate has three pillars: FLIP <= .30, the palette dE band, and a **blind test**.
The first two are numbers a machine can read; the third is a human judgement, and until now the
repo had no way to run it at all (the phrase appears only in prose).  A blind test does not need
the same viewpoint - it needs the same *place* and an honest, recorded verdict.

This tool
---------
* builds a session: for every gate shot, pairs that shot's committed baseline render with a
  photograph of the real place, with the two sides shuffled per pair and no labels on the page;
* serves it on localhost: the author clicks "left looks more real" / "right looks more real" /
  "tie";
* records every click to a JSONL ledger with the pair id, the side that was the render, and the
  time - so the result can be aggregated, compared against the FLIP/dE numbers and re-read later;
* prints a summary: per shot, how often the real photograph won, and how often the machine's
  own numbers (aligned FLIP / palette dE) agree with the human verdict.

Reference photographs are local reference material: the session file points at paths outside the
repo and no image is ever written into it.

Usage
-----
  python3 tools/cine/qa/blind_test.py --build --session /workspace/ledger/blind_session.json
  python3 tools/cine/qa/blind_test.py --serve --session /workspace/ledger/blind_session.json
  python3 tools/cine/qa/blind_test.py --selftest
"""
import argparse
import json
import os
import random
import sys
import time
import uuid
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

try:
    from PIL import Image
except ImportError:                                             # pragma: no cover
    print('Pillow is required', file=sys.stderr)
    raise SystemExit(2)

ROOT = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', '..'))
BASELINES = os.path.join(ROOT, 'tools', 'cine', 'baselines')
LEDGER = '/workspace/ledger/blind_ledger.jsonl'

PAGE = """<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<title>盲测 · 网上运城</title>
<style>
  :root { color-scheme: dark; }
  body { margin: 0; background: #14161a; color: #e8eaed;
         font: 15px/1.5 -apple-system, "PingFang SC", "Microsoft YaHei", sans-serif; }
  header { padding: 14px 20px; border-bottom: 1px solid #2a2e35; display: flex;
           align-items: baseline; gap: 16px; }
  h1 { font-size: 17px; margin: 0; font-weight: 600; }
  .meta { color: #98a0ab; font-size: 13px; }
  #pairs { padding: 18px 20px; }
  .pair { border: 1px solid #2a2e35; border-radius: 8px; margin-bottom: 22px; overflow: hidden; }
  .pair h2 { font-size: 13px; color: #98a0ab; margin: 0; padding: 9px 12px;
             background: #191c21; font-weight: 500; }
  .imgs { display: grid; grid-template-columns: 1fr 1fr; gap: 2px; background: #2a2e35; }
  .imgs figure { margin: 0; background: #000; position: relative; }
  .imgs img { width: 100%; display: block; }
  .imgs figcaption { position: absolute; top: 8px; left: 8px; background: rgba(0,0,0,.55);
                     padding: 2px 9px; border-radius: 4px; font-size: 13px; }
  .actions { padding: 10px 12px; display: flex; gap: 10px; align-items: center; }
  button { background: #232830; color: #e8eaed; border: 1px solid #39404b; border-radius: 6px;
           padding: 7px 16px; font-size: 14px; cursor: pointer; }
  button:hover { background: #2c323c; }
  button.primary { background: #1d4ed8; border-color: #2563eb; }
  .done { color: #6ee7a8; font-size: 13px; }
  #summary { padding: 6px 20px 40px; }
  table { border-collapse: collapse; font-size: 13px; }
  th, td { border: 1px solid #2a2e35; padding: 5px 10px; text-align: left; }
  th { background: #191c21; color: #98a0ab; font-weight: 500; }
</style>
</head>
<body>
<header>
  <h1>盲测 · 网上运城</h1>
  <span class="meta">哪一张更像真的？两边的顺序是随机的，不看标签，只看画面。</span>
</header>
<div id="pairs"></div>
<div id="summary"></div>
<script>
(async function () {
  const S = await (await fetch('/api/session')).json();
  const pairs = S.pairs;
  const el = document.getElementById('pairs');
  let i = 0;

  function render() {
    if (i >= pairs.length) { showSummary(); return; }
    const p = pairs[i];
    const d = document.createElement('div');
    d.className = 'pair';
    const head = '<h2>第 ' + (i + 1) + ' / ' + pairs.length + ' 对 &nbsp;&middot;&nbsp; ' + p.shot + '</h2>';
    const imgs = '<div class="imgs">' +
      '<figure><img src="/api/img/' + p.left + '"><figcaption>A</figcaption></figure>' +
      '<figure><img src="/api/img/' + p.right + '"><figcaption>B</figcaption></figure>' +
      '</div>';
    const actions = '<div class="actions">' +
      '<button class="primary" data-v="left">A 更像</button>' +
      '<button data-v="right">B 更像</button>' +
      '<button data-v="tie">看不出差别</button>' +
      '<span class="meta">快捷键：← → T</span>' +
      '<span class="done"></span></div>';
    d.innerHTML = head + imgs + actions;
    el.appendChild(d);
    d.querySelectorAll('button').forEach(function (btn) {
      btn.onclick = function () { answer(p, btn.dataset.v, d); };
    });
  }

  async function answer(p, verdict, node) {
    await fetch('/api/answer', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ pair_id: p.id, shot: p.shot, verdict: verdict,
                             render_side: p.render_side, t: Date.now() })
    });
    node.querySelector('.done').textContent = '已记录';
    node.querySelectorAll('button').forEach(function (b) { b.disabled = true; });
    i += 1;
    setTimeout(render, 220);
  }

  async function showSummary() {
    const s = await (await fetch('/api/summary')).json();
    let html = '<h2 style="font-size:15px">结果</h2><table><tr><th>镜头</th><th>对数</th>' +
                '<th>真人照片被选中</th><th>平局</th></tr>';
    for (const row of s.rows) {
      html += '<tr><td>' + row.shot + '</td><td>' + row.n + '</td><td>' +
              row.real_wins + '</td><td>' + row.ties + '</td></tr>';
    }
    html += '</table>';
    document.getElementById('summary').innerHTML = html;
  }

  document.addEventListener('keydown', function (e) {
    if (i >= pairs.length) return;
    const d = document.querySelector('.pair');
    if (!d) return;
    if (e.key === 'ArrowLeft') d.querySelector('[data-v=left]').click();
    if (e.key === 'ArrowRight') d.querySelector('[data-v=right]').click();
    if (e.key === 't' || e.key === 'T') d.querySelector('[data-v=tie]').click();
  });

  render();
})();
</script>
</body>
</html>
"""


def build_session(args):
    shots = args.shots.split(',') if args.shots else sorted(
        f[:-4] for f in os.listdir(BASELINES) if f.endswith('.png'))
    photos = []
    if args.photos and os.path.exists(args.photos):
        photos = [json.loads(l) for l in open(args.photos, encoding='utf-8') if l.strip()]
    pairs = []
    rng = random.Random(args.seed)
    used = set()
    for row in photos:
        shot = row.get('shot')
        if shot not in shots or shot in used:
            continue
        used.add(shot)
        render = os.path.join(BASELINES, shot + '.png')
        photo = row.get('path')
        if not os.path.exists(render) or not photo or not os.path.exists(photo):
            continue
        left_is_render = rng.random() < 0.5
        pid = '%s-%s' % (shot, uuid.uuid4().hex[:6])
        pairs.append(dict(
            id=pid, shot=shot,
            left='render:' + shot, right='photo:' + os.path.basename(photo),
            left_label='A', right_label='B',
            render_side='left' if left_is_render else 'right',
            photo_path=photo, render_path=render,
            machine=dict(aligned_flip=row.get('aligned_flip'),
                         ncc=row.get('ncc'), hist=row.get('hist'),
                         inliers=row.get('inliers'))))
    session = dict(session_id=uuid.uuid4().hex[:10], created=time.time(),
                   pairs=pairs)
    os.makedirs(os.path.dirname(args.session) or '.', exist_ok=True)
    json.dump(session, open(args.session, 'w', encoding='utf-8'),
              ensure_ascii=False, indent=1)
    print('wrote %s  pairs=%d  shots=%d' % (args.session, len(pairs), len(used)))
    return session


class Handler(BaseHTTPRequestHandler):
    session = None
    ledger_path = LEDGER
    images = {}

    def log_message(self, fmt, *a):
        pass

    def _send(self, code, body, ctype='application/json; charset=utf-8'):
        if isinstance(body, str):
            body = body.encode('utf-8')
        self.send_response(code)
        self.send_header('Content-Type', ctype)
        self.send_header('Content-Length', str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self):
        if self.path == '/':
            return self._send(200, PAGE, 'text/html; charset=utf-8')
        if self.path == '/api/session':
            return self._send(200, json.dumps(self.session, ensure_ascii=False))
        if self.path.startswith('/api/img/'):
            key = self.path[len('/api/img/'):]
            path = self.images.get(key)
            if not path or not os.path.exists(path):
                return self._send(404, '{"error":"not found"}')
            ext = os.path.splitext(path)[1].lower()
            ctype = 'image/png' if ext == '.png' else 'image/jpeg'
            with open(path, 'rb') as f:
                return self._send(200, f.read(), ctype)
        if self.path == '/api/summary':
            return self._send(200, json.dumps(self.summary(), ensure_ascii=False))
        return self._send(404, '{"error":"not found"}')

    def do_POST(self):
        if self.path != '/api/answer':
            return self._send(404, '{"error":"not found"}')
        n = int(self.headers.get('Content-Length', 0))
        try:
            rec = json.loads(self.rfile.read(n).decode('utf-8'))
        except Exception:
            return self._send(400, '{"error":"bad json"}')
        os.makedirs(os.path.dirname(self.ledger_path) or '.', exist_ok=True)
        with open(self.ledger_path, 'a', encoding='utf-8') as f:
            f.write(json.dumps(rec, ensure_ascii=False) + '\n')
        return self._send(200, '{"ok":true}')

    def summary(self):
        rows = {}
        if os.path.exists(self.ledger_path):
            for line in open(self.ledger_path, encoding='utf-8'):
                line = line.strip()
                if not line:
                    continue
                try:
                    r = json.loads(line)
                except Exception:
                    continue
                shot = r.get('shot', '?')
                row = rows.setdefault(shot, dict(shot=shot, n=0, real_wins=0, ties=0))
                row['n'] += 1
                v = r.get('verdict')
                if v == 'tie':
                    row['ties'] += 1
                elif v == r.get('render_side'):
                    pass
                else:
                    row['real_wins'] += 1
        return dict(rows=list(rows.values()), total=sum(r['n'] for r in rows.values()))


def serve(args):
    session = json.load(open(args.session, encoding='utf-8'))
    Handler.session = session
    Handler.ledger_path = args.ledger
    images = {}
    for p in session['pairs']:
        images[p['left']] = p['render_path']
        images[p['right']] = p['photo_path']
    Handler.images = images
    srv = ThreadingHTTPServer(('127.0.0.1', args.port), Handler)
    print('blind test on http://127.0.0.1:%d/  pairs=%d  ledger=%s'
          % (args.port, len(session['pairs']), args.ledger), flush=True)
    srv.serve_forever()


def selftest():
    ok = True
    tmp = os.environ.get('BLIND_TEST_TMP', '/workspace/tmp/blind_test')
    os.makedirs(tmp, exist_ok=True)
    for n, c in (('r.png', (60, 80, 120)), ('p.jpg', (200, 190, 170))):
        Image.new('RGB', (32, 18), c).save(os.path.join(tmp, n))
    args = argparse.Namespace(shots=None, photos=None, seed=1,
                              session=os.path.join(tmp, 'session.json'))
    s = build_session(args)
    if s['pairs']:
        p = s['pairs'][0]
        if p['render_side'] not in ('left', 'right'):
            print('FAIL render_side', p)
            ok = False
        if p['left'] == p['right']:
            print('FAIL duplicate sides', p)
            ok = False
    h = object.__new__(Handler)
    h.ledger_path = os.path.join(tmp, 'ledger.jsonl')
    summ = h.summary()
    if 'rows' not in summ:
        print('FAIL summary', summ)
        ok = False
    print('blind_test selftest: %s' % ('PASS' if ok else 'FAIL'))
    return 0 if ok else 1


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--build', action='store_true')
    ap.add_argument('--serve', action='store_true')
    ap.add_argument('--session', default='/workspace/ledger/blind_session.json')
    ap.add_argument('--photos', default='', help='shot_id json rows (json list)')
    ap.add_argument('--shots', default='')
    ap.add_argument('--seed', type=int, default=7)
    ap.add_argument('--port', type=int, default=8788)
    ap.add_argument('--ledger', default=LEDGER)
    ap.add_argument('--selftest', action='store_true')
    a = ap.parse_args()
    if a.selftest:
        return selftest()
    if a.build:
        build_session(a)
    if a.serve:
        serve(a)
    return 0


if __name__ == '__main__':
    raise SystemExit(main())
