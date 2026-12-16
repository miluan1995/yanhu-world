#!/usr/bin/env python3
"""yanhu-asset/1 registry check + generator.

  python3 tools/assets/registry_check.py            # validate + report missing files/commits
  python3 tools/assets/registry_check.py --write    # also regenerate assets/registry/README.md + <id>.md cards
  --unregistered     also fail on binary assets under app/public/{models,tex,data} that no registry entry names
                     (sources[].path or textures[].file; stab-1, 2026-12-13)
  --ws DIR   project workspace root for 'ws:' paths (default $YW_WS, else skipped)
Exit 1 on schema errors or missing commits/files.
withdrawn (modkit-withdraw-1, 2026-12-13): assets the user withdrew leave `assets` for the top-level `withdrawn` list.
Each keeps its record plus `withdrawn: {date, by, reason}` and a final history entry; its card is still generated
(with a withdrawal banner) and README lists it under 已撤出. Its files are not checked (they were deleted).
dims rule (rules-checks-2): an entry whose `dims` holds any number must say where the numbers come from:
a `dims_source` field, a 【估】/【待确认】/【推断】 tag in dims or spec, or a spec line citing a source
(standard code, URL, file, report, named document). Grandfathered ids: tools/assets/dims-allow.txt (<id> <reason>).
"""
import json, os, re, subprocess, sys
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
REG = os.path.join(ROOT, 'assets', 'registry')
REQ = ['id', 'zh', 'category', 'version', 'status', 'branch', 'commit', 'flag', 'sources', 'tris', 'draws', 'textures',
       'lod_m', 'lookdev', 'research', 'report', 'spec', 'gaps', 'history', 'next']
STAT = {'live_main', 'live_flag', 'branch_only', 'research', 'gap'}
ZH = {'live_main': 'main 已上线', 'live_flag': 'main 上 flag 后（默认关）', 'branch_only': '仅分支', 'research': '研究/未过', 'gap': '缺口',
      'withdrawn': '已撤出'}   # withdrawn: only in the top-level `withdrawn` list, never in `assets`

def git(*a):
    return subprocess.run(['git', '-C', ROOT, *a], capture_output=True, text=True)

def ref_of(c):
    c = (c or '').split()[0].split('+')[-1].split('→')[-1]
    return c if re.fullmatch(r'[0-9a-f]{7,40}', c) else None

TAG = re.compile(r'【(估|待确认|推断)')
SOURCE = re.compile(r'(\b(GB|CJJ|JTG|JGJ|JT/T|DB\d*|SJG|ISO|EN)\b[\s/T]*\d|https?://|\b\S+\.(js|py|md|json|mjs|glb)\b|\bws:|\bwork/|'
                    r'ccgp|公告|专利|CN\d{6,}|政府令|豆包|measured|实测|\bOSM\b|CC0|Base Mesh|archetypes|\bskill\b|官网|百科|晚报|学报|采购|规划|导则)', re.I)

def _nums(v):
    if isinstance(v, bool): return False
    if isinstance(v, (int, float)): return True
    if isinstance(v, dict): return any(_nums(x) for x in v.values())
    if isinstance(v, list): return any(_nums(x) for x in v)
    return False

def dims_allow(root=ROOT):
    p, out = os.path.join(root, 'tools', 'assets', 'dims-allow.txt'), {}
    if os.path.exists(p):
        for line in open(p, encoding='utf-8'):
            line = line.strip()
            if line and not line.startswith('#'):
                i, _, why = line.partition(' '); out[i] = why.strip()
    return out

def dims_errors(a, allow):
    """[] if the asset's numeric dims carry a source or an estimate tag (or are grandfathered with a reason)."""
    i = a.get('id', '?')
    if not _nums(a.get('dims')): return []
    if i in allow: return [] if allow[i] else [f'{i}: dims-allow.txt line without a reason']
    if a.get('dims_source'): return []
    blob = json.dumps(a.get('dims'), ensure_ascii=False) + ' ' + ' '.join(map(str, a.get('spec') or []))
    if TAG.search(blob) or any(SOURCE.search(str(s)) for s in a.get('spec') or []): return []
    return [f'{i}: numeric dims without a source: add dims_source, cite it in spec, or tag the numbers 【估】/【待确认】']

def check(d, ws):
    errs, miss = [], []
    allow = dims_allow()
    if d.get('schema') != 'yanhu-asset/1': errs.append('schema != yanhu-asset/1')
    ids = set()
    for a in d['assets']:
        i = a.get('id', '?')
        for k in REQ:
            if k not in a: errs.append(f'{i}: missing field {k}')
        if i in ids: errs.append(f'{i}: duplicate id')
        ids.add(i)
        if a.get('status') not in STAT: errs.append(f'{i}: bad status {a.get("status")}')
        errs += dims_errors(a, allow)
        h = a.get('history') or []
        if not h or h[-1].get('v') != a.get('version'): errs.append(f'{i}: history last v != version {a.get("version")}')
        if a.get('status') == 'gap': continue
        c = ref_of(a.get('commit'))
        if a.get('commit') and a['commit'] != '—':
            if not c: errs.append(f'{i}: commit not a hash: {a["commit"]}')
            elif git('cat-file', '-e', c + '^{commit}').returncode:
                miss.append(f'{i}: commit {c} not in repo (git fetch origin {a.get("branch")}?)'); c = None
        for s in a.get('sources', []):
            p = s['path']
            if not re.match(r'^(app|tools|pipeline)/\S+$', p) or not c: continue
            if git('cat-file', '-e', f'{c}:{p}').returncode: miss.append(f'{i}: {p} not at {c}')
        if ws:
            for k in ('report', 'research'):
                v = a.get(k) or ''
                if v.startswith('ws:'):
                    p = v[3:].split()[0]
                    if not os.path.exists(os.path.join(ws, p)): miss.append(f'{i}: {k} {p} missing in workspace')
    for k in allow:
        if k not in ids: errs.append(f'dims-allow.txt: {k} is not an asset id (delete the line)')
    wids = set()
    for a in d.get('withdrawn', []):
        i = a.get('id', '?')
        for k in REQ + ['withdrawn']:
            if k not in a: errs.append(f'withdrawn {i}: missing field {k}')
        if a.get('status') != 'withdrawn': errs.append(f'withdrawn {i}: status must be withdrawn')
        w = a.get('withdrawn') or {}
        for k in ('date', 'by', 'reason'):
            if not w.get(k): errs.append(f'withdrawn {i}: withdrawn.{k} missing')
        h = a.get('history') or []
        if not h or h[-1].get('v') != a.get('version'): errs.append(f'withdrawn {i}: history last v != version {a.get("version")}')
        if i in ids: errs.append(f'withdrawn {i}: also listed in assets')
        if i in wids: errs.append(f'withdrawn {i}: duplicate id')
        wids.add(i)
    return errs, miss

BIN = re.compile(r'\.(glb|gltf|ktx2|png|jpe?g|webp)$', re.I)
UNREG_SCOPE = ('app/public/models/', 'app/public/tex/')
UNREG_DATA = re.compile(r'^app/public/data/[^/]+\.(png|jpe?g|webp)$', re.I)   # top-level data images only (ground.jpg etc. predate the registry)

def unregistered(d):
    """Tracked binaries in scope that no asset entry names. Baseline of pre-registry files: tools/assets/unreg-allow.txt."""
    named, bases = set(), set()
    for a in d['assets']:
        for s in a.get('sources') or []: named.add(s['path']); bases.add(os.path.basename(s['path'].split()[0]))
        for t in a.get('textures') or []:
            for x in re.split(r'[\s,;+]+', t.get('file') or ''): bases.add(os.path.basename(x))
    allow = set()
    ap = os.path.join(ROOT, 'tools', 'assets', 'unreg-allow.txt')
    if os.path.exists(ap): allow = {l.split()[0] for l in open(ap, encoding='utf-8') if l.strip() and not l.startswith('#')}
    files = git('ls-files', 'app/public').stdout.split()
    return [f for f in files if BIN.search(f) and (f.startswith(UNREG_SCOPE) or UNREG_DATA.match(f))
            and f not in named and os.path.basename(f) not in bases and f not in allow]

def tris(a):
    t = a.get('tris') or {}
    if t.get('hi') is None and t.get('lo') is None:
        o = t.get('other')
        return ', '.join(f'{k} {v}' for k, v in o.items()) if o else '—'
    return f'{t.get("hi") if t.get("hi") is not None else "?"} / {t.get("lo") if t.get("lo") is not None else "?"}'

def card(a):
    w = a.get('withdrawn') if a.get('status') == 'withdrawn' else None
    L = [f'# {a["zh"]} · `{a["id"]}`', '', '> 本卡由 `tools/assets/registry_check.py --write` 从 registry.json 生成；改 JSON，不要手改此卡。', '',
         *([f'> **已撤出** · {w["date"]} · 批准人 {w["by"]} · 原因：{w["reason"]}', ''] if w else []),
         '| 字段 | 值 |', '|---|---|',
         f'| 类别 | {a["category"]} |', f'| 最新版本 | **{a["version"]}** |', f'| 状态 | {ZH[a["status"]]} (`{a["status"]}`) |',
         f'| main 上版本 | {a.get("live_version") or "—"} |', f'| 分支 / 提交 | {a.get("branch") or "—"} / {a.get("commit") or "—"} |',
         f'| 开关 | {a.get("flag") or "默认"} |', f'| 面数 hi / lo | {tris(a)} |', f'| draws | {a.get("draws") if a.get("draws") is not None else "—"} |',
         f'| LOD 距离 (m) | {a.get("lod_m") if a.get("lod_m") is not None else "—"} |',
         f'| 尺寸 | {json.dumps(a.get("dims"), ensure_ascii=False) if a.get("dims") else "—"} |',
         *([f'| 尺寸来源 | {a["dims_source"]} |'] if a.get('dims_source') else []),
         f'| 变体 | {", ".join(a.get("variants") or []) or "—"} |',
         f'| 研究 | {a.get("research") or "—"} |', f'| 报告 | {a.get("report") or "—"} |', f'| 下一步 | {a.get("next")} |', '',
         '## 源文件', *([f'- `{s["path"]}` {("— " + ", ".join(s["functions"])) if s["functions"] else ""}' for s in a['sources']] or ['- —']), '',
         '## 纹理', *([f'- {t.get("file") or "—"} · slot {t.get("slot")} · {t.get("size") or "—"} · {t.get("bytes") if t.get("bytes") is not None else "?"} B · 许可 {t.get("licence")}' for t in a['textures']] or ['- 无']), '',
         '## Lookdev', f'- 镜头: {", ".join(a["lookdev"].get("shots") or []) or "—"}', f'- 最新运行: {a["lookdev"].get("latest_run") or "—"}', f'- 图: {a["lookdev"].get("image") or "—"}', '',
         '## 真实规格/参照', *([f'- {s}' for s in a['spec']] or ['- 【待确认】']), '',
         '## 已知缺口', *([f'- {g}' for g in a['gaps']] or ['- —']), '',
         '## 历史', '| 版本 | 日期 | 提交 | 变化 |', '|---|---|---|---|',
         *[f'| {h["v"]} | {h["date"]} | {h["commit"]} | {h["what"]} |' for h in a['history']], '']
    return '\n'.join(L)

RULE = """## 更新规则（每轮必做）
任何改动可复用资产的构建轮次，在汇报之前必须：
1. 在 `registry.json` 中把该资产 `version` 加一（v# → v#+1），更新 `status / branch / commit / flag / tris / draws / textures / lod_m`；
2. 在 `history` 末尾追加 `{v, date, commit, what}`（`history` 最后一条的 v 必须等于 `version`）；
3. 更新 `lookdev`（镜头 id、最新 run id、图片路径）和 `gaps / next`；
4. 运行 `python3 tools/assets/registry_check.py --write`（校验 + 重新生成本 README 和每张资产卡），0 错误才能汇报；
5. 新资产：新增一条记录（id 用 kit 前缀：xs. fu. bm. ve. env. mat. lm. tex.），同样跑一遍。
合并进 main 时把 `status` 改为 `live_main`、`live_version` 设为该版本。未知写【待确认】，估计写【估】，推断写【推断】。
"""

def readme(d):
    A = d['assets']
    from collections import Counter
    cc = Counter(a['category'] for a in A); sc = Counter(a['status'] for a in A)
    L = ['# 网上运城 · 可复用资产档案 (yanhu-asset/1)', '', f'更新: {d.get("updated")} · 共 {len(A)} 个资产 · main {d["refs"]["main"]}', '',
         '按类别: ' + ' · '.join(f'{k} {v}' for k, v in cc.most_common()), '',
         '按状态: ' + ' · '.join(f'{ZH[k]} {v}' for k, v in sc.most_common()), '', RULE, '## 索引', '',
         '| 资产 | 类别 | 最新版本 | 状态 | 分支 / flag | 面数 hi/lo | 下一步 |', '|---|---|---|---|---|---|---|']
    order = {'branch_only': 0, 'research': 1, 'live_flag': 2, 'live_main': 3, 'gap': 4}
    for a in sorted(A, key=lambda a: (order[a['status']], a['category'], a['id'])):
        L.append(f'| [{a["zh"]}]({a["id"]}.md) `{a["id"]}` | {a["category"]} | {a["version"]} | {ZH[a["status"]]} | {a.get("branch") or "—"} / {a.get("flag") or "默认"} | {tris(a)} | {a.get("next")} |')
    W = d.get('withdrawn', [])
    if W:
        L += ['', f'## 已撤出（{len(W)}）', '', '| 资产 | 类别 | 版本 | 日期 | 批准人 | 原因 |', '|---|---|---|---|---|---|']
        for a in sorted(W, key=lambda a: (a['category'], a['id'])):
            w = a['withdrawn']
            L.append(f'| [{a["zh"]}]({a["id"]}.md) `{a["id"]}` | {a["category"]} | {a["version"]} | {w["date"]} | {w["by"]} | {w["reason"]} |')
    return '\n'.join(L) + '\n'

def main():
    ws = None
    if '--ws' in sys.argv: ws = sys.argv[sys.argv.index('--ws') + 1]
    else: ws = os.environ.get('YW_WS')
    d = json.load(open(os.path.join(REG, 'registry.json'), encoding='utf-8'))
    errs, miss = check(d, ws)
    for e in errs: print('ERROR', e)
    for m in miss: print('MISSING', m)
    un = unregistered(d) if '--unregistered' in sys.argv else []
    for u in un: print('UNREGISTERED', u)
    print(f'{len(d["assets"])} assets' + (f' (+{len(d["withdrawn"])} withdrawn)' if d.get('withdrawn') else '') + f' · {len(errs)} errors · {len(miss)} missing' + (f' · {len(un)} unregistered' if '--unregistered' in sys.argv else ''))
    if '--write' in sys.argv and not errs:
        open(os.path.join(REG, 'README.md'), 'w', encoding='utf-8').write(readme(d))
        for a in d['assets'] + d.get('withdrawn', []): open(os.path.join(REG, a['id'] + '.md'), 'w', encoding='utf-8').write(card(a))
        print('wrote README.md +', len(d['assets']) + len(d.get('withdrawn', [])), 'cards')
    sys.exit(1 if errs or miss or un else 0)

if __name__ == '__main__': main()
