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
  -- rules-checks-2 (2026-12-07), from the ablation-pilot failure modes --
  win-node        tools/bake/** and node scripts marked `// agent: windows`: dynamic import()/require() of a computed
                  absolute path not wrapped in pathToFileURL / file:// (breaks on Windows: ERR_UNSUPPORTED_ESM_URL_SCHEME),
                  hard-coded /tmp, fs.symlinkSync without 'junction'. Warning; FAIL only for a literal absolute path in import()
  flag-off        a module under app/src added since the base ref (origin/main) that main.js reaches on the default path (static
                  imports, plus dynamic imports not guarded by an opt-in `=== '1'` on the same line)
                  while every registry entry naming it is research/branch_only/gap: warning (load it via a flag-gated
                  dynamic import). Runtime half (default-URL shot == baseline) belongs to the render gate.
  default-on      app/src + app/index.html: no feature default chosen by "is this a review camera?" (stab-1, 2026-12-13).
                  FAIL when a shot-detector (a variable built from get('cam'|'shot'|'lookdev'), or that test inline) is
                  negated or used as a ternary condition: `!_IS_SHOT && f !== '0'`, `_IS_SHOT ? f === '1' : f !== '0'`,
                  `_IS_SHOT ? 'slice' : 'all'`, `return !(Q.get('cam') || ...)`. Such code is off in every gate shot and on
                  for players, so the gate cannot see it (rule 1: new features default off, `?flag=1` opts in).
                  Grandfathered lines (map/veh, already player-default at 7af3c03): tools/lint/default-on-allow.txt
  credits-dirs    a CREDITS.md table row naming a whole directory or a glob that covers app/public (it would admit future
                  files to the provenance rule unseen): warning, unless listed in tools/lint/credits-dir-allow.txt
  registry dims   (inside registry_check.py) numeric dims need dims_source / a source in spec / a 【估】【待确认】 tag
  Dispatch drafts to external agents: tools/lint/draft_check.py (run by Hark before sending, not in CI); see tools/lint/README.md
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
    u = subprocess.run([sys.executable, chk, '--unregistered'], capture_output=True, text=True, cwd=root)   # stab-1
    for line in u.stdout.splitlines():
        if line.startswith('UNREGISTERED '): warn.append('registry: ' + line[13:] + ' is not named by any registry entry (register it)')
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


NODE_EXT = re.compile(r'\.(mjs|cjs|js)$')
WIN_MARK = re.compile(r'agent:\s*windows', re.I)
DYN = re.compile(r'(?<![\w.$])(import|require)\s*\(\s*([^()]*(?:\([^()]*\)[^()]*)*)\)')
SAFE_SPEC = re.compile(r"^\s*(['\"`])(\.{1,2}/|node:|[@a-zA-Z][\w@./-]*\1)")
ABS_LIT = re.compile(r"^\s*(['\"`])(/|[A-Za-z]:[\\/])")
TMP_LIT = re.compile(r"['\"`]/tmp\b")


def _win_scripts(root, files):
    out = []
    for f in files:
        if not NODE_EXT.search(f) or f.startswith('app/') or 'node_modules/' in f:
            continue
        if f.startswith('tools/bake/'):
            out.append(f)
            continue
        p = os.path.join(root, f)
        if os.path.isfile(p):
            with open(p, encoding='utf-8', errors='replace') as fh:
                if WIN_MARK.search(fh.read(400)):
                    out.append(f)
    return out


def r_win_node(root, files, warn):
    bad = []
    for f in _win_scripts(root, files):
        for n, line in enumerate(open(os.path.join(root, f), encoding='utf-8', errors='replace'), 1):
            code = '' if line.lstrip().startswith('//') else re.sub(r'\s//\s.*$', '', line)
            for m in DYN.finditer(code):
                arg = m.group(2)
                if ABS_LIT.search(arg):
                    bad.append(f'{f}:{n}: {m.group(1)}() of a literal absolute path; use a relative specifier or pathToFileURL()')
                elif not arg.strip() or SAFE_SPEC.search(arg) or 'pathToFileURL' in arg or 'file://' in arg:
                    continue
                else:
                    warn.append(f'win-node: {f}:{n}: {m.group(1)}({arg.strip()[:50]}) is a computed path not wrapped in '
                                f'pathToFileURL(...).href; fails on Windows (ERR_UNSUPPORTED_ESM_URL_SCHEME)')
            if TMP_LIT.search(code):
                warn.append(f'win-node: {f}:{n}: hard-coded /tmp; use os.tmpdir()')
            if 'symlinkSync(' in code and 'junction' not in code:
                warn.append(f"win-node: {f}:{n}: fs.symlinkSync without 'junction' needs admin/dev-mode on Windows")
    return bad


STATIC_IMP = re.compile(r"^\s*(?:import\s+(?:[^'\"()]*?\s+from\s+)?|export\s+[^'\"()]*?\s+from\s+)['\"](\.{1,2}/[^'\"]+)['\"]", re.M)


DYN_REL = re.compile(r"\bimport\s*\(\s*['\"](\.{1,2}/[^'\"]+)['\"]\s*\)")
OPT_IN = re.compile(r"===\s*['\"](1|true|on)['\"]|\.has\(")


def _static_graph(root, entry='app/src/main.js'):
    seen, todo = set(), [entry]
    while todo:
        f = todo.pop()
        if f in seen or not os.path.isfile(os.path.join(root, f)):
            continue
        seen.add(f)
        src = open(os.path.join(root, f), encoding='utf-8', errors='replace').read()
        specs = STATIC_IMP.findall(src)
        for line in src.splitlines():      # dynamic imports that run by default (no opt-in === '1' guard on the line)
            if OPT_IN.search(line):
                continue
            specs += DYN_REL.findall(line)
        for spec in specs:
            todo.append(os.path.normpath(os.path.join(os.path.dirname(f), spec)).replace(os.sep, '/'))
    return seen


def _base_ref(root):
    for ref in (os.environ.get('REPO_RULES_BASE'), 'origin/main'):
        if ref and not subprocess.run(['git', '-C', root, 'rev-parse', '-q', '--verify', ref + '^{commit}'],
                                      capture_output=True).returncode:
            return ref
    return None


def r_flag_off(root, files, warn):
    import json
    reg = os.path.join(root, 'assets', 'registry', 'registry.json')
    if not os.path.exists(reg) or 'app/src/main.js' not in files:
        return []
    base = _base_ref(root)
    if not base:
        warn.append('flag-off: no base ref (origin/main or $REPO_RULES_BASE) to tell new modules from old; skipped')
        return []
    status = {}
    for a in json.load(open(reg, encoding='utf-8')).get('assets', []):
        for s in a.get('sources') or []:
            status.setdefault(s.get('path'), set()).add(a.get('status'))
    for f in sorted(_static_graph(root) - {'app/src/main.js'}):
        st = status.get(f)
        if not st or 'live_main' in st:
            continue
        if subprocess.run(['git', '-C', root, 'cat-file', '-e', f'{base}:{f}'], capture_output=True).returncode == 0:
            continue    # existed on the base: not a new module
        warn.append(f'flag-off: {f} is new since {base}, registry status {"/".join(sorted(st))}, yet main.js reaches it '
                    f'on the default path (static import or an unguarded dynamic import); gate it: if (flag) await import(...)')
    return []


def _credits_allow(root):
    p = os.path.join(root, 'tools', 'lint', 'credits-dir-allow.txt')
    out = {}
    if os.path.exists(p):
        for line in open(p, encoding='utf-8'):
            line = line.strip()
            if line and not line.startswith('#'):
                t, _, why = line.partition(' ')
                out[t] = why.strip()
    return out


# a path token ending in '/' (directory) or containing * (glob)
CRED_TOKEN = re.compile(r'(?<![\w/.:?=&-])((?:[\w.-]+/)+(?:[\w.-]*\*[\w.*-]*)?|(?:[\w.-]+/)*[\w.-]*\*[\w.*-]*)(?![\w/])')


SHOT_TEST = re.compile(r'''get\(\s*['"](cam|shot|lookdev)['"]\s*\)''')

def _default_on_allow(root):
    p, out = os.path.join(root, 'tools', 'lint', 'default-on-allow.txt'), []
    if os.path.exists(p):
        for line in open(p, encoding='utf-8'):
            line = line.strip()
            if line and not line.startswith('#'):
                parts = line.split(None, 2)
                if len(parts) >= 2: out.append((parts[0], parts[1]))
    return out

def r_default_on(root, files, warn):
    bad, allow = [], _default_on_allow(root)
    for f in files:
        if not ((f.startswith('app/src/') and re.search(r'\.(m?js|ts)$', f)) or f == 'app/index.html'):
            continue
        lines = open(os.path.join(root, f), encoding='utf-8', errors='replace').read().split('\n')
        names = set()
        for line in lines:   # const _IS_SHOT = !!(Q.get('cam') || ...)  /  let isShot = ..., also inside a destructured line
            for m in re.finditer(r'(?:const|let|var|,)\s*([A-Za-z_$][\w$]*)\s*=\s*(?:!!|Boolean)\s*\(+[^;]*?' + SHOT_TEST.pattern, line):
                names.add(m.group(1))
        pats = [re.compile(r'(?<![!\w$])!\s*\(\s*\w+\.get\(\s*[\'"](?:cam|shot|lookdev)[\'"]\s*\)')]   # return !(Q.get('cam') || ...)
        for nm in names:
            e = re.escape(nm)
            pats.append(re.compile(r'(?<![\w$!])!\s*' + e + r'(?![\w$])'))                  # !_IS_SHOT
            pats.append(re.compile(r'(?<![\w$])' + e + r'(?![\w$])\s*\?(?!\?|\.)'))       # _IS_SHOT ? a : b
            pats.append(re.compile(r'\(\s*' + e + r'\s*\|\|'))                              # (_IS_SHOT || ...) as a default
        for n, line in enumerate(lines, 1):
            code = line.split('//')[0] if not line.lstrip().startswith('<') else line
            if any(a_f == f and a_s in code for a_f, a_s in allow):
                continue
            if any(pt.search(code) for pt in pats):
                bad.append(f'{f}:{n}: feature default decided by the review-camera test (on for players, off in every gate shot); '
                           f"use `get('flag') === '1'` (rule 1) or list the line in tools/lint/default-on-allow.txt with the user's approval")
    return bad


def r_credits_dirs(root, files, warn):
    cp = os.path.join(root, 'CREDITS.md')
    if not os.path.exists(cp):
        return []
    pub = [f[len('app/public/'):] for f in files if f.startswith('app/public/')]
    pub_dirs = set()
    for f in pub:
        parts = f.split('/')[:-1]
        for i in range(len(parts)):
            for j in range(i + 1, len(parts) + 1):
                pub_dirs.add('/'.join(parts[i:j]) + '/')      # any ancestor run, as provenance matches it
    allow = _credits_allow(root)
    bad, used = [], set()
    for n, line in enumerate(open(cp, encoding='utf-8'), 1):
        if not line.lstrip().startswith('|'):
            continue
        for m in CRED_TOKEN.finditer(re.sub(r'https?://\S+', ' ', line)):
            t = m.group(1)
            glob = '*' in t
            rel = t[len('app/public/'):] if t.startswith('app/public/') else t
            if not (glob or rel in pub_dirs or t == 'app/public/'):
                continue
            if t in allow:
                used.add(t)
                if not allow[t]:
                    bad.append(f'credits-dir-allow.txt: {t} without a reason')
                continue
            warn.append(f'credits-dirs: CREDITS.md:{n}: `{t}` names a whole {"glob" if glob else "directory"}; any future file '
                        f'under it passes provenance unseen. Name the files, or allow it in tools/lint/credits-dir-allow.txt')
    for t in allow:
        if t not in used:
            warn.append(f'credits-dirs: allow-list entry {t} no longer appears in a CREDITS row (delete the line)')
    return bad


RULES = {'size': r_size, 'no-reference': r_no_reference, 'provenance': r_provenance, 'third-party': r_third_party,
         'no-mailboxes': r_no_mailboxes, 'three-api': r_three_api, 'registry': r_registry,
         'win-node': r_win_node, 'flag-off': r_flag_off, 'credits-dirs': r_credits_dirs,
         'default-on': r_default_on}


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
