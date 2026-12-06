#!/usr/bin/env python3
"""Repo rules that used to live only as prose (project notes / skills). rules-audit-1, 2026-12-07.

  python3 tools/lint/repo_rules.py [--root DIR] [--only rule,rule] [--skip rule,rule]

Each rule replaces a sentence an agent previously had to remember:
  size            no tracked file >= 100 MB (GitHub hard limit); warn >= 20 MB          ("files < 100 MB")
  no-reference    no research/ dirs, no reference/user-photo/social dumps tracked        ("no research/ folders", "素材仅本地参考")
  provenance      every raster under app/public is accounted for in CREDITS.md (basename,
                  stem or an ancestor dir written as `dir/`) or in tools/lint/provenance-allow.txt
                                                                                         ("no photo pixels in repo", licences credited)
  third-party     every */third_party/<pkg>/ dir has a LICENSE*/COPYING* file              ("MIT/BSD ok with notice")
  no-mailboxes    no e-mail addresses in tracked text (public repo)                     ("docs/STATUS.md 公开版 不含邮箱")
  three-api       app/src: no THREE.Clock / new Clock(, no three/examples/jsm imports   (threejs-realism-webgl rule 11)
  registry        tools/assets/registry_check.py passes AND its --write output equals the
                  committed cards (assets/registry/*.md are generated, never hand-edited)
Exit 1 if any rule fails. Warnings never fail.
"""
import argparse, os, re, subprocess, sys, tempfile, shutil

MB = 1024 * 1024
LIMITS = {'fail_bytes': 100 * MB, 'warn_bytes': 20 * MB}
RASTER = re.compile(r'\.(jpe?g|png|webp|ktx2|avif|gif|bmp|tiff?)$', re.I)
BANNED_DIR = re.compile(r'(^|/)(research|user-photos|social|reference|references)(/|$)', re.I)
EMAIL = re.compile(r'[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(\.[A-Za-z0-9-]+)*\.(com|cn|net|org|io|ai|dev|me)\b')
EMAIL_OK = re.compile(r'(noreply|no-reply|example\.(com|org)|users\.noreply\.github\.com)', re.I)
TEXT_EXT = re.compile(r'\.(md|txt|js|mjs|cjs|ts|py|json|yml|yaml|html|css|glsl|sh|env|csv|toml)$', re.I)
SKIP_TEXT = {'app/package-lock.json'}


def _read(p):
    with open(p, 'rb') as fh:
        return fh.read()


def ls_files(root):
    out = subprocess.run(['git', '-C', root, 'ls-files', '-z'], capture_output=True, check=True).stdout
    return [p for p in out.decode('utf-8', 'replace').split('\0') if p]


def r_size(root, files, warn):
    bad = []
    for f in files:
        p = os.path.join(root, f)
        if not os.path.isfile(p):
            continue
        s = os.path.getsize(p)
        if s >= LIMITS['fail_bytes']:
            bad.append(f'{f}: {s / MB:.1f} MB >= {LIMITS["fail_bytes"] / MB:.0f} MB')
        elif s >= LIMITS['warn_bytes']:
            warn.append(f'size: {f} is {s / MB:.1f} MB (>= {LIMITS["warn_bytes"] / MB:.0f} MB; consider a source pack / release asset)')
    return bad


def r_no_reference(root, files, warn):
    return [f'{f}: research/reference material must stay local (workspace), not in the public repo'
            for f in files if BANNED_DIR.search(os.path.dirname(f) + '/')]


def _allow(root):
    p = os.path.join(root, 'tools', 'lint', 'provenance-allow.txt')
    out = {}
    if os.path.exists(p):
        for line in open(p, encoding='utf-8'):
            line = line.strip()
            if line and not line.startswith('#'):
                path, _, why = line.partition(' ')
                out[path] = why.strip()
    return out


def r_provenance(root, files, warn):
    cp = os.path.join(root, 'CREDITS.md')
    credits = open(cp, encoding='utf-8').read() if os.path.exists(cp) else ''
    allow = _allow(root)
    bad = []
    for f in files:
        if not (f.startswith('app/public/') and RASTER.search(f)):
            continue
        if f in allow:
            if not allow[f]:
                bad.append(f'{f}: listed in provenance-allow.txt without a reason')
            continue
        base = os.path.basename(f)
        stem = os.path.splitext(base)[0]
        sub = f[len('app/public/'):]
        rel = os.path.dirname(sub).split('/') if '/' in sub else []
        # any ancestor directory, written as a path token ending in '/', e.g. `models/` or `data/saltlake/tex/`;
        # 'tools/bake/' does NOT cover data/saltlake/bake/ (token must not be preceded by a path char)
        parents = ['/'.join(rel[i:j]) + '/' for i in range(len(rel)) for j in range(i + 1, len(rel) + 1)]
        parents += ['app/public/' + '/'.join(rel) + '/'] if rel else ['app/public/']
        if re.search(r'(?<![\w.-])' + re.escape(base) + r'(?![\w])', credits) \
                or re.search(r'(?<![\w/.-])' + re.escape(stem) + r'(?![\w.])', credits) \
                or any(re.search(r'(?<![\w/.-])' + re.escape(p) + r'(?![\w/])', credits) for p in parents):
            continue
        bad.append(f'{f}: no provenance in CREDITS.md (add a row naming the file or its dir/, '
                   f'or a line "{f} <reason>" in tools/lint/provenance-allow.txt)')
    for f in allow:
        if f not in files:
            warn.append(f'provenance: allow-list entry {f} no longer exists (delete the line)')
    return bad


def r_third_party(root, files, warn):
    pk = {}
    for f in files:
        m = re.match(r'(.*?/third_party/[^/]+)/(.*)$', f)
        if m:
            pk.setdefault(m.group(1), []).append(m.group(2))
    return [f'{d}/: vendored code without LICENSE*/COPYING*' for d, fs in sorted(pk.items())
            if not any(re.match(r'(LICEN[CS]E|COPYING|NOTICE)', os.path.basename(x), re.I) for x in fs)]


def r_no_mailboxes(root, files, warn):
    bad = []
    for f in files:
        if f in SKIP_TEXT or not TEXT_EXT.search(f) or 'node_modules/' in f:
            continue
        p = os.path.join(root, f)
        if not os.path.isfile(p) or os.path.getsize(p) > 5 * MB:
            continue
        for n, line in enumerate(open(p, encoding='utf-8', errors='replace'), 1):
            for m in EMAIL.finditer(line):
                if not EMAIL_OK.search(m.group(0)):
                    bad.append(f'{f}:{n}: e-mail address in public repo ({m.group(0)[:3]}…)')
    return bad


def r_three_api(root, files, warn):
    bad = []
    for f in files:
        if not (f.startswith('app/src/') and re.search(r'\.(m?js|ts)$', f)):
            continue
        for n, line in enumerate(open(os.path.join(root, f), encoding='utf-8', errors='replace'), 1):
            if re.search(r'\bTHREE\.Clock\b|\bnew Clock\s*\(', line):
                bad.append(f'{f}:{n}: THREE.Clock is deprecated in r183+, use THREE.Timer')
            if re.search(r'''['"]three/examples/jsm/''', line):
                bad.append(f'{f}:{n}: import from three/addons/, not three/examples/jsm/')
    return bad


def r_registry(root, files, warn):
    chk = os.path.join(root, 'tools', 'assets', 'registry_check.py')
    reg = os.path.join(root, 'assets', 'registry')
    if not os.path.exists(chk) or not os.path.isdir(reg):
        warn.append('registry: tools/assets/registry_check.py or assets/registry/ missing; skipped')
        return []
    bad = []
    r = subprocess.run([sys.executable, chk], capture_output=True, text=True, cwd=root)
    if r.returncode:
        bad.append('registry_check.py failed:\n    ' + (r.stdout + r.stderr).strip().replace('\n', '\n    '))
    snap = tempfile.mkdtemp()
    try:
        shutil.copytree(reg, os.path.join(snap, 'r'))
        subprocess.run([sys.executable, chk, '--write'], capture_output=True, text=True, cwd=root)
        for dp, _, fs in os.walk(reg):
            for x in fs:
                if not x.endswith('.md'):
                    continue
                cur = os.path.join(dp, x)
                old = os.path.join(snap, 'r', os.path.relpath(cur, reg))
                if not os.path.exists(old) or _read(cur) != _read(old):
                    bad.append(f'{os.path.relpath(cur, root)}: differs from registry_check.py --write output '
                               f'(cards are generated: edit registry.json, then run --write)')
    finally:
        shutil.rmtree(reg)
        shutil.copytree(os.path.join(snap, 'r'), reg)   # leave the tree exactly as found
        shutil.rmtree(snap)
    return bad


RULES = {'size': r_size, 'no-reference': r_no_reference, 'provenance': r_provenance, 'third-party': r_third_party,
         'no-mailboxes': r_no_mailboxes, 'three-api': r_three_api, 'registry': r_registry}


def run(root, only=None, skip=()):
    files = ls_files(root)
    warn, fails = [], {}
    for name, fn in RULES.items():
        if (only and name not in only) or name in skip:
            continue
        b = fn(root, files, warn)
        if b:
            fails[name] = b
    return fails, warn


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--root', default=os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..')))
    ap.add_argument('--only', default='')
    ap.add_argument('--skip', default='')
    a = ap.parse_args()
    only = set(filter(None, a.only.split(',')))
    fails, warn = run(a.root, only, set(filter(None, a.skip.split(','))))
    for w in warn:
        print('WARN', w)
    for name, b in fails.items():
        for x in b:
            print(f'FAIL [{name}] {x}')
    ran = [n for n in RULES if (not only or n in only)]
    print(f'repo_rules: {len(ran) - len(fails)}/{len(ran)} rules pass, {len(warn)} warnings')
    return 1 if fails else 0


if __name__ == '__main__':
    sys.exit(main())
