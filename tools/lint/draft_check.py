#!/usr/bin/env python3
"""Dispatch-draft linter (rules-checks-2, 2026-12-07). Run by Hark BEFORE sending a task e-mail to an external
agent (WorkBuddy / GPU3 / todayai / Muse / G); not part of CI.

  python3 tools/lint/draft_check.py DRAFT.eml|DRAFT.md [...] [--repo DIR] [--remote origin] [--no-fetch]

Every commit sha (7-40 hex, at least one digit and one letter) and every branch the draft names must exist on the
remote: a sha must be contained in some remote branch (`git branch -r --contains`), a branch must be listed by
`git ls-remote --heads` (falls back to refs/remotes after `git fetch` when the remote is unreachable).
Exit 1 listing what is missing; 0 when everything resolves.

Branch mentions recognised: `origin/<b>`, `branch <b>` / `branch: <b>` / `分支 <b>`, `git checkout|switch|fetch origin
<b>`, `--branch <b>`, `/tree/<b>` and `/commits/<b>` URLs. Names after `-b`/`-B`/`--orphan` or `push` are new
branches the agent creates and are not checked. Not checked as shas: 0x… addresses, #rrggbbaa colours, hex
labelled sha1/sha256/md5 or following a file name like geo.bin (content hashes),
Gmail message/thread ids, and any line containing `draft-check: ignore`.
"""
import argparse, email, email.policy, os, re, subprocess, sys

SHA = re.compile(r'(?<![0-9A-Za-z#_/=.-])(?<!0x)([0-9a-f]{7,40})(?![0-9A-Za-z_])')
CONTENT_HASH = re.compile(r'(sha-?1|sha-?256|md5|blake\d*|crc32?)\W{0,3}$', re.I)
MSG_ID = re.compile(r'(gmail|thread|message|msg|mail)(\s*id)?\W{0,3}$', re.I)
FILE_BEFORE = re.compile(r'\.(bin|json|glb|gltf|webp|png|jpe?g|exr|hdr|zip|tar|gz|blend|ktx2|wasm)\b', re.I)
BR = r'([A-Za-z0-9][A-Za-z0-9._/-]*[A-Za-z0-9_])'
BRANCH_PATTERNS = [
    re.compile(r'(?<![\w/])origin/' + BR),
    re.compile(r'(?i)\bbranch(?:es)?\b\s*[:=]?\s*`?' + BR),
    re.compile(r'分支\s*[:：]?\s*`?' + BR),
    re.compile(r'\bgit\s+(?:checkout|switch)\s+(?!-)`?' + BR),
    re.compile(r'\bgit\s+fetch\s+\S+\s+(?!-)`?' + BR),
    re.compile(r'--branch[ =]`?' + BR),
    re.compile(r'github\.com/[\w.-]+/[\w.-]+/(?:tree|commits)/' + BR),
]
NEW_BRANCH = re.compile(r'(?:\s-b|\s-B|--orphan|\bpush\s+\S+)\s+`?' + BR)
STOP = {'main', 'HEAD', 'name', 'names', 'is', 'the', 'and', 'or', 'to', 'of', 'from', 'on', 'only', 'per', 'protection'}


def text_of(path):
    raw = open(path, 'rb').read()
    if path.lower().endswith('.eml'):
        msg = email.message_from_bytes(raw, policy=email.policy.default)
        parts = [str(msg.get('subject', ''))]
        for p in (msg.walk() if msg.is_multipart() else [msg]):
            if p.get_content_maintype() == 'text':
                try:
                    parts.append(p.get_content())
                except Exception:
                    parts.append((p.get_payload(decode=True) or b'').decode('utf-8', 'replace'))
        return '\n'.join(parts)
    return raw.decode('utf-8', 'replace')


def extract(text):
    shas, branches = set(), set()
    for line in text.splitlines():
        if 'draft-check: ignore' in line:
            continue
        line = re.sub(r'<[^>]{0,200}>', ' ', line) if '</' in line or '<br' in line else line   # html parts
        for m in SHA.finditer(line):
            h = m.group(1)
            if not (re.search(r'\d', h) and re.search(r'[a-f]', h)):
                continue
            before = line[max(0, m.start() - 40):m.start()]
            if MSG_ID.search(before[-24:]):
                continue   # Gmail message / thread id
            if CONTENT_HASH.search(before[-12:]) or (FILE_BEFORE.search(before) and 'commit' not in before.lower()):
                continue   # content hash of a file, not a commit
            shas.add(h)
        new = {m.group(1) for m in NEW_BRANCH.finditer(' ' + line)}
        for pat in BRANCH_PATTERNS:
            for m in pat.finditer(line):
                b = m.group(1).rstrip('.')
                if b in new or b.lower() in STOP or SHA.fullmatch(b) or len(b) < 2:
                    continue
                if pat is BRANCH_PATTERNS[1] and not re.search(r'[-_/\d]', b):
                    continue   # "branch protection", "branch is" … prose words, not names
                branches.add(b)
    return shas, branches


def git(repo, *a, check=False):
    return subprocess.run(['git', '-C', repo, *a], capture_output=True, text=True, check=check)


def remote_heads(repo, remote):
    r = git(repo, 'ls-remote', '--heads', remote)
    if r.returncode == 0:
        return {l.split('refs/heads/', 1)[1] for l in r.stdout.splitlines() if 'refs/heads/' in l}, 'ls-remote'
    r = git(repo, 'for-each-ref', '--format=%(refname)', f'refs/remotes/{remote}/')
    return {x[len(f'refs/remotes/{remote}/'):] for x in r.stdout.split()}, 'refs/remotes (ls-remote failed)'


def sha_on_remote(repo, remote, sha):
    if git(repo, 'rev-parse', '-q', '--verify', sha + '^{commit}').returncode:
        return False
    r = git(repo, 'branch', '-r', '--contains', sha)
    return any(l.strip().startswith(remote + '/') for l in r.stdout.splitlines())


def check(paths, repo, remote='origin', fetch=True):
    if fetch:
        git(repo, 'fetch', '-q', remote)
    heads, how = remote_heads(repo, remote)
    missing = []
    for p in paths:
        shas, branches = extract(text_of(p))
        for s in sorted(shas):
            if not sha_on_remote(repo, remote, s):
                missing.append(f'{p}: commit {s} is not on any {remote} branch (push it, or fix the sha)')
        for b in sorted(branches):
            if b not in heads:
                missing.append(f'{p}: branch {b} does not exist on {remote} (push it, or fix the name)')
    return missing, how


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('drafts', nargs='+')
    ap.add_argument('--repo', default=os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..')))
    ap.add_argument('--remote', default='origin')
    ap.add_argument('--no-fetch', action='store_true')
    a = ap.parse_args()
    missing, how = check(a.drafts, a.repo, a.remote, not a.no_fetch)
    for m in missing:
        print('MISSING', m)
    print(f'draft_check: {len(missing)} missing ({how})')
    return 1 if missing else 0


if __name__ == '__main__':
    sys.exit(main())
