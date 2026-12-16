#!/usr/bin/env python3
"""pack.py - gate-v2 (ci-gate-v2.yml) build-side packer. Own code, MIT like the repo.

Turns the two built sites (base + candidate dist) into
  PACK/b/<sha256>        one file per distinct content (content-addressed; the two dists share ~99 % of their bytes)
  HARNESS/manifest.json  {"base": {path: [sha256, size]}, "cand": {...}}
  HARNESS/config.json    the resolved gate config (refs, shots, flags, budgets) - written by the workflow, copied here
  HARNESS/shots/...      the shot harness (tools/shots of the gate ref) with a merged shots.json
  HARNESS/gate/...       gate_render.mjs

The GPU runner (gpu3070) has a slow link to GitHub's artifact storage (~37 KB/s measured 2026-12-06), so it never
downloads a whole dist: gate_render.mjs keeps a persistent content-addressed cache on the runner and pulls only the
blobs it is missing, one HTTP Range request per run of neighbouring zip entries, from the PACK artifact zip.

Shot list merge: base shots.json, then the gate ref's, then the candidate's - a later entry with the same (name, t)
replaces an earlier one, so a candidate's new shots (e.g. lookdev_hedge_*) exist for both sides with the same camera.

usage: pack.py --base DIST --cand DIST --pack OUT --harness OUT --gate-root GATE_CHECKOUT
               [--base-shots shots.json] [--cand-shots shots.json] --config config.json
"""
import argparse, hashlib, json, os, shutil


def manifest(root):
    m = {}
    for d, _, fs in os.walk(root):
        for f in fs:
            p = os.path.join(d, f)
            rel = os.path.relpath(p, root).replace(os.sep, '/')
            h = hashlib.sha256()
            with open(p, 'rb') as fh:
                for chunk in iter(lambda: fh.read(1 << 20), b''):
                    h.update(chunk)
            m[rel] = [h.hexdigest(), os.path.getsize(p)]
    return m


def load_shots(p):
    try:
        with open(p) as f:
            return json.load(f)
    except Exception:
        return []


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--base', required=True)
    ap.add_argument('--cand', required=True)
    ap.add_argument('--pack', required=True)
    ap.add_argument('--harness', required=True)
    ap.add_argument('--gate-root', required=True)
    ap.add_argument('--base-shots', default='')
    ap.add_argument('--cand-shots', default='')
    ap.add_argument('--config', required=True)
    x = ap.parse_args()

    man = {'base': manifest(x.base), 'cand': manifest(x.cand)}
    os.makedirs(os.path.join(x.pack, 'b'), exist_ok=True)
    seen, nbytes = set(), 0
    for side, root in (('base', x.base), ('cand', x.cand)):
        for rel, (sha, size) in man[side].items():
            if sha in seen:
                continue
            seen.add(sha)
            nbytes += size
            shutil.copyfile(os.path.join(root, rel), os.path.join(x.pack, 'b', sha))
    shared = len(set(v[0] for v in man['base'].values()) & set(v[0] for v in man['cand'].values()))

    h = x.harness
    os.makedirs(os.path.join(h, 'shots'), exist_ok=True)
    os.makedirs(os.path.join(h, 'gate'), exist_ok=True)
    g = x.gate_root
    for f in ('shots.mjs', 'package.json'):
        shutil.copyfile(os.path.join(g, 'tools', 'shots', f), os.path.join(h, 'shots', f))
    shutil.copyfile(os.path.join(g, 'tools', 'gate', 'gate_render.mjs'), os.path.join(h, 'gate', 'gate_render.mjs'))
    merged, order = {}, []
    for src in (x.base_shots, os.path.join(g, 'tools', 'shots', 'shots.json'), x.cand_shots):
        for s in load_shots(src) if src else []:
            k = (s.get('name'), s.get('t'))
            if k not in merged:
                order.append(k)
            merged[k] = s
    with open(os.path.join(h, 'shots', 'shots.json'), 'w') as f:
        json.dump([merged[k] for k in order], f, indent=0)
    with open(os.path.join(h, 'manifest.json'), 'w') as f:
        json.dump(man, f, separators=(',', ':'))
    cfg = json.load(open(x.config))
    cfg['pack'] = {'blobs': len(seen), 'bytes': nbytes, 'base_files': len(man['base']), 'cand_files': len(man['cand']),
                   'shared_blobs': shared}
    with open(os.path.join(h, 'config.json'), 'w') as f:
        json.dump(cfg, f, indent=1)
    print(json.dumps(cfg['pack']))


if __name__ == '__main__':
    main()
