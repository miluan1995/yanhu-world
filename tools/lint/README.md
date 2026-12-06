# tools/lint: repo rules and pre-send checks

| tool | when | what |
|---|---|---|
| `repo_rules.py` | CI (Repo rules workflow), pre-push on main | prose rules as checks; rule list in its docstring. `python3 tools/lint/repo_rules.py` |
| `test_repo_rules.py` | CI | every rule fails on a synthetic violation; real tree passes. `python3 -m unittest tools/lint/test_repo_rules.py -v` |
| `draft_check.py` | **Hark, before sending any dispatch e-mail to an external agent** (not CI) | every commit sha / branch named in the draft exists on origin |

## Dispatch procedure (external agents: WorkBuddy, GPU3, todayai, Muse, G)
Mailbox addresses are kept out of this public repo (no-mailboxes rule); they live in Hark's private notes.
1. Push the branch the agent should use. Never point an agent at a local-only commit (pilot T5: 4 of 6 drafts did).
2. Save the draft as `.eml` or `.md` and run `python3 tools/lint/draft_check.py DRAFT.eml` from a checkout of this repo.
   Exit 1 lists each sha/branch missing on origin: push it or fix the draft, then re-run. A content hash or id that is not
   a commit can be exempted by putting `draft-check: ignore` on its line.
3. If the task runs node scripts on a Windows PC, `repo_rules.py` must show no `win-node` warning for the scripts involved
   (raw `import(APP + …)` needs `pathToFileURL(...).href`, no `/tmp`, symlinks as `'junction'`). Mark scripts outside
   tools/bake with `// agent: windows` in their first lines to put them under that rule.
4. Send. Draft linting is a precondition, not a substitute for reading the draft.

## Allow lists (one line `<key> <reason>`, reason required, stale lines reported)
- `provenance-allow.txt`: rasters under app/public not yet named in CREDITS.md.
- `credits-dir-allow.txt`: CREDITS directory tokens that may legitimately cover everything under them (own bake output).
- `../assets/dims-allow.txt`: registry assets whose numeric dims predate the dims-source rule.
