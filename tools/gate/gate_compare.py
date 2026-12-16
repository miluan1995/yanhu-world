#!/usr/bin/env python3
"""gate_compare.py - gate-v2 (ci-gate-v2.yml) judge. Own code, MIT like the repo.

Reads the render job's output (OUT/{base,cand,cand_on}/<shot>.png + timing.json, OUT/config.json, OUT/render_meta.json),
all rendered in ONE job on ONE GPU, and writes the verdict:

Layer a - hard, red is red (exit 1):
  a1  flags off: FLIP(base, cand) <= band per shot (tools/cine/baselines/bands.json, default --band .015)
  a2  errors in the candidate renders (flags off AND flags on): HTTP 404 (any >= 400), uncaught JS errors, WebGL errors.
      An error that the base render of the same shot shows too is listed as inherited (warning) - the candidate did not
      introduce it; anything new is red.
  a3  draw calls / triangles / texture bytes of cand (flags off) vs base, per shot: always reported; red when over the
      branch's declared budget (gate.json "budget"). Flags on vs base: reported; red when over "budget_on".
Layer b - flags on vs flags off on the flag shots: side-by-side contact sheet (off | on | |on-off| x4). Not judged.
Layer c - the summary marks layer b "待人眼" (waiting for a human); merging still needs the user to look at the sheet.

usage: gate_compare.py --out OUT [--bands bands.json] [--band 0.015] --summary gate.md --json gate.json --sheets DIR
"""
import argparse, json, os, re, sys

HERE = os.path.dirname(os.path.abspath(__file__))
QA = os.path.join(HERE, '..', 'cine', 'qa')
sys.path.insert(0, QA)
sys.path.insert(0, os.path.join(QA, 'third_party', 'flip'))
import _common  # noqa: F401,E402  (library path on the Hark box)
import numpy as np  # noqa: E402
from PIL import Image, ImageDraw  # noqa: E402
import flip_api as FLIP  # noqa: E402

UNITS = {'kb': 1e3, 'mb': 1e6, 'gb': 1e9, 'k': 1e3, 'm': 1e6}


def parse_budget(v):
    """'+5%' -> ('pct', 5); '+2MB' -> ('abs', 2e6); '+20' / 20 -> ('abs', 20)."""
    if v is None:
        return None
    if isinstance(v, (int, float)):
        return ('abs', float(v))
    s = str(v).strip().lower().lstrip('+')
    if s.endswith('%'):
        return ('pct', float(s[:-1]))
    m = re.match(r'^([0-9.]+)\s*([a-z]*)$', s)
    if not m:
        raise ValueError('bad budget value %r' % v)
    return ('abs', float(m.group(1)) * UNITS.get(m.group(2), 1.0))


def over(budget, base, cand):
    if budget is None or base is None or cand is None:
        return False
    kind, lim = budget
    d = cand - base
    return (d > lim) if kind == 'abs' else (base > 0 and d / base * 100 > lim) or (base == 0 and d > 0)


def timing(d):
    try:
        return {f"{x['id']}": x for x in json.load(open(os.path.join(d, 'timing.json')))}
    except Exception:
        return {}


def metrics(t):
    if not t:
        return {}
    dr, tx = t.get('draw') or {}, t.get('tex') or {}
    return {'calls': dr.get('calls'), 'tris': dr.get('tris'), 'tex_bytes': tx.get('bytes') if isinstance(tx, dict) else None,
            'programs': dr.get('programs')}


def errors(t):
    e = (t or {}).get('errors') or {}
    return {'http': e.get('http', []), 'js': e.get('js', []), 'gl': e.get('gl', 0), 'gl_sample': e.get('glSample', []),
            'console_err': e.get('consoleErr', 0), 'req_failed': e.get('reqFailed', [])}


def load(p):
    return np.asarray(Image.open(p).convert('RGB'))


def flip(a8, b8):
    A = (a8.astype(np.float32) / 255.0).transpose(2, 0, 1)
    B = (b8.astype(np.float32) / 255.0).transpose(2, 0, 1)
    err = FLIP.compute_ldrflip(A, B, 67.0)[0]
    return float(err.mean()), err


def label(im, text):
    d = ImageDraw.Draw(im)
    d.rectangle([0, 0, 7 * len(text) + 10, 16], fill=(0, 0, 0))
    d.text((5, 2), text, fill=(255, 255, 0))
    return im


def sheet(rows, path, w=512):
    if not rows:
        return None
    h = int(w * 576 / 1024)
    cols = max(len(r) for r in rows)
    S = Image.new('RGB', (cols * w, len(rows) * h), (20, 20, 20))
    for i, r in enumerate(rows):
        for j, (im, txt) in enumerate(r):
            S.paste(label(im.resize((w, h), Image.LANCZOS), txt), (j * w, i * h))
    S.save(path, quality=90)
    return path


def fmt(n):
    if n is None:
        return '-'
    if abs(n) >= 1e6:
        return '%.2fM' % (n / 1e6)
    if abs(n) >= 1e4:
        return '%.1fk' % (n / 1e3)
    return '%d' % n


def delta(b, c):
    if b is None or c is None:
        return '-'
    d = c - b
    pct = (' (%+.1f%%)' % (d / b * 100)) if b else ''
    return '%s%s' % (('+' if d >= 0 else '') + fmt(d), pct)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--out', required=True)
    ap.add_argument('--bands', default='')
    ap.add_argument('--band', type=float, default=0.015)
    ap.add_argument('--summary', required=True)
    ap.add_argument('--json', required=True)
    ap.add_argument('--sheets', required=True)
    x = ap.parse_args()
    O = x.out
    cfg = json.load(open(os.path.join(O, 'config.json')))
    try:
        meta = json.load(open(os.path.join(O, 'render_meta.json')))
    except Exception:
        meta = {}
    bands = {}
    if x.bands and os.path.exists(x.bands):
        bands = {k: float(v) for k, v in json.load(open(x.bands)).items() if not k.startswith('_')}
    bud, bud_on = cfg.get('budget') or {}, cfg.get('budget_on') or {}
    B = {k: parse_budget(v) for k, v in bud.items()}
    BO = {k: parse_budget(v) for k, v in bud_on.items()}
    flags, fshots = cfg.get('flags') or '', cfg.get('flag_shots') or []
    shots = list(dict.fromkeys((cfg.get('shots') or []) + (fshots if flags else [])))
    T = {s: timing(os.path.join(O, s)) for s in ('base', 'cand', 'cand_on')}
    os.makedirs(x.sheets, exist_ok=True)
    rows, fails, warns, sheet_a, sheet_b = [], [], [], [], []

    for s in shots:
        bp, cp = os.path.join(O, 'base', s + '.png'), os.path.join(O, 'cand', s + '.png')
        tb, tc = T['base'].get(s), T['cand'].get(s)
        row = {'shot': s}
        if not (os.path.exists(bp) and os.path.exists(cp)):
            row['status'] = 'missing'
            row['missing'] = [n for n, p in (('base', bp), ('cand', cp)) if not os.path.exists(p)]
            row['error'] = {'base': (tb or {}).get('error'), 'cand': (tc or {}).get('error')}
            fails.append('%s: render missing (%s)' % (s, ', '.join(row['missing'])))
            rows.append(row)
            continue
        a8, c8 = load(bp), load(cp)
        fd, err = flip(a8, c8)
        band = bands.get(s, x.band)
        row.update(status='ok', flip=round(fd, 5), band=band, flip_ok=fd <= band,
                   renderer_base=(tb or {}).get('renderer'), renderer_cand=(tc or {}).get('renderer'))
        if not row['flip_ok']:
            fails.append('%s: FLIP %.4f > band %.3f (flags off vs base)' % (s, fd, band))
        mb, mc = metrics(tb), metrics(tc)
        row['metrics'] = {'base': mb, 'cand': mc}
        row['budget_over'] = [k for k in ('calls', 'tris', 'tex_bytes') if over(B.get(k), mb.get(k), mc.get(k))]
        for k in row['budget_over']:
            fails.append('%s: %s %s -> %s over budget %s (flags off vs base)' % (s, k, fmt(mb.get(k)), fmt(mc.get(k)), bud[k]))
        eb, ec = errors(tb), errors(tc)
        row['errors'] = {'base': eb, 'cand': ec}
        for kind in ('http', 'js'):
            new = [e for e in ec[kind] if e not in eb[kind]]
            inh = [e for e in ec[kind] if e in eb[kind]]
            for e in new:
                fails.append('%s: new %s error (flags off): %s' % (s, kind, e))
            for e in inh:
                warns.append('%s: inherited %s error (base has it too): %s' % (s, kind, e))
        if ec['gl'] > eb['gl']:
            fails.append('%s: WebGL errors %d (base %d) (flags off): %s' % (s, ec['gl'], eb['gl'], '; '.join(ec['gl_sample'][:2])))
        elif ec['gl']:
            warns.append('%s: WebGL errors %d, base has %d too' % (s, ec['gl'], eb['gl']))
        heat = Image.fromarray((np.clip(err * 4, 0, 1) * 255).astype(np.uint8)).convert('RGB')
        sheet_a.append([(Image.fromarray(a8), '%s base' % s), (Image.fromarray(c8), 'cand (flags off)'),
                        (heat, 'FLIP x4  %.4f / %.3f' % (fd, band))])
        # layer b
        op = os.path.join(O, 'cand_on', s + '.png')
        if flags and s in fshots:
            to = T['cand_on'].get(s)
            if os.path.exists(op):
                o8 = load(op)
                fo, _ = flip(c8, o8)
                mo = metrics(to)
                eo = errors(to)
                row['on'] = {'flip_off_on': round(fo, 5), 'metrics': mo, 'errors': eo,
                             'budget_over': [k for k in ('calls', 'tris', 'tex_bytes') if over(BO.get(k), mb.get(k), mo.get(k))]}
                for k in row['on']['budget_over']:
                    fails.append('%s: %s %s -> %s over budget_on %s (flags on vs base)' % (s, k, fmt(mb.get(k)), fmt(mo.get(k)), bud_on[k]))
                for kind in ('http', 'js'):
                    for e in eo[kind]:
                        (warns if e in eb[kind] else fails).append('%s: %s %s error (flags on): %s' % (
                            s, 'inherited' if e in eb[kind] else 'new', kind, e))
                if eo['gl'] > eb['gl']:
                    fails.append('%s: WebGL errors %d with flags on (base %d): %s' % (s, eo['gl'], eb['gl'], '; '.join(eo['gl_sample'][:2])))
                d = np.abs(o8.astype(np.int16) - c8.astype(np.int16)).sum(axis=2)
                dimg = Image.fromarray(np.clip(d * 4, 0, 255).astype(np.uint8)).convert('RGB')
                sheet_b.append([(Image.fromarray(c8), '%s  flags OFF' % s), (Image.fromarray(o8), 'flags ON %s' % flags),
                                (dimg, '|on-off| x4  FLIP %.4f' % fo)])
            else:
                row['on'] = {'missing': True, 'error': (to or {}).get('error')}
                fails.append('%s: flags-on render missing' % s)
        rows.append(row)

    sa = sheet(sheet_a, os.path.join(x.sheets, 'sheet_a_base_vs_cand.jpg'), 384)
    sb = sheet(sheet_b, os.path.join(x.sheets, 'sheet_b_flag_off_on.jpg'), 512)
    ok = not fails
    rid = os.environ.get('GITHUB_RUN_ID', 'local')
    L = ['## render gate v2 - %s vs %s' % (cfg.get('candidate'), cfg.get('base')), '',
         '- base `%s` @ %s, candidate `%s` @ %s, runner %s (%s)' % (cfg.get('base'), (cfg.get('base_sha') or '')[:7], cfg.get('candidate'),
                                                                (cfg.get('cand_sha') or '')[:7], meta.get('runner', '?'),
                                                                next((r.get('renderer_cand') for r in rows if r.get('renderer_cand')), '?')),
         '- flags: `%s` (%s)%s' % (flags or '(none)', cfg.get('flags_src', '-'), ('; flag shots: ' + ', '.join(fshots)) if flags else ''),
         '- budget (flags off vs base): `%s`; budget_on: `%s`' % (json.dumps(bud) if bud else 'none declared', json.dumps(bud_on) if bud_on else 'none'),
         '', '### layer a (hard): **%s**' % ('PASS' if ok else 'FAIL'), '',
         '| shot | FLIP / band | calls base→cand | tris base→cand | tex bytes base→cand | 404/JS/GL cand (base) | verdict |',
         '|---|---|---|---|---|---|---|']
    for r in rows:
        if r['status'] != 'ok':
            L.append('| %s | - | - | - | - | - | **MISSING** %s |' % (r['shot'], ','.join(r.get('missing', []))))
            continue
        mb, mc = r['metrics']['base'], r['metrics']['cand']
        eb, ec = r['errors']['base'], r['errors']['cand']
        bad = (not r['flip_ok']) or r['budget_over'] or any(f.startswith(r['shot'] + ':') for f in fails)
        L.append('| %s | %.4f / %.3f | %s→%s %s | %s→%s %s | %s→%s %s | %d/%d/%d (%d/%d/%d) | %s |' % (
            r['shot'], r['flip'], r['band'], fmt(mb.get('calls')), fmt(mc.get('calls')), delta(mb.get('calls'), mc.get('calls')),
            fmt(mb.get('tris')), fmt(mc.get('tris')), delta(mb.get('tris'), mc.get('tris')),
            fmt(mb.get('tex_bytes')), fmt(mc.get('tex_bytes')), delta(mb.get('tex_bytes'), mc.get('tex_bytes')),
            len(ec['http']), len(ec['js']), ec['gl'], len(eb['http']), len(eb['js']), eb['gl'], '**FAIL**' if bad else 'PASS'))
    if fails:
        L += ['', 'failures:'] + ['- ' + f for f in fails[:60]]
    if warns:
        L += ['', 'warnings (not failing):'] + ['- ' + w for w in warns[:40]]
    if flags:
        L += ['', '### layer b (flags on vs off): 待人眼 - not judged by the gate', '',
              '| shot | FLIP off↔on | calls off→on | tris off→on | tex bytes off→on | vs base budget_on |', '|---|---|---|---|---|---|']
        for r in rows:
            o = r.get('on')
            if not o:
                continue
            if o.get('missing'):
                L.append('| %s | MISSING | - | - | - | - |' % r['shot'])
                continue
            mc, mo = r['metrics']['cand'], o['metrics']
            L.append('| %s | %.4f | %s→%s %s | %s→%s %s | %s→%s %s | %s |' % (
                r['shot'], o['flip_off_on'], fmt(mc.get('calls')), fmt(mo.get('calls')), delta(mc.get('calls'), mo.get('calls')),
                fmt(mc.get('tris')), fmt(mo.get('tris')), delta(mc.get('tris'), mo.get('tris')),
                fmt(mc.get('tex_bytes')), fmt(mo.get('tex_bytes')), delta(mc.get('tex_bytes'), mo.get('tex_bytes')),
                ('over: ' + ','.join(o['budget_over'])) if o['budget_over'] else ('ok' if BO else 'no budget')))
    L += ['', '### layer c: 待人眼', '',
          'The gate does not decide whether the change looks better. Contact sheets are in artifact `gatev2-sheets-%s`%s; '
          'merging still needs the user to look at them.' % (rid, ' (`sheet_b_flag_off_on.jpg` = flags off | on | diff)' if sb else ''), '']
    lz = meta.get('lazy') or {}
    pf = meta.get('prefetch') or {}
    L.append('runner cache: seeded %s blobs from workspace, prefetched %s (%.1f MB), lazily fetched %s (%.1f MB in %.0f s); render %.0f s' % (
        pf.get('seeded', '-'), pf.get('prefetched', '-'), (pf.get('prefetched_bytes') or 0) / 1e6, lz.get('blobs', '-'), lz.get('mb') or 0,
        lz.get('s') or 0, meta.get('render_s') or 0))
    open(x.summary, 'w').write('\n'.join(L) + '\n')
    json.dump({'pass': ok, 'fails': fails, 'warns': warns, 'rows': rows, 'config': cfg, 'meta': meta,
               'sheets': [p for p in (sa, sb) if p]}, open(x.json, 'w'), indent=1, default=str)
    print('\n'.join(L))
    return 0 if ok else 1


if __name__ == '__main__':
    sys.exit(main())
