#!/usr/bin/env bash
# tools/gate/revert_rate.sh [REF] [DASHBOARD_JSON] — share of revert commits on REF (default origin/main), own code, MIT.
# A revert = a commit whose subject starts with "Revert " (git revert) or carries "revert"/"回滚"/"撤回" as a word in the
# subject (manual reverts in this repo are written that way). Merge commits are not counted in either number.
# Prints "reverts/total pct"; with DASHBOARD_JSON also writes metrics.revert_rate there (other keys untouched).
set -euo pipefail
ref=${1:-origin/main}; dash=${2:-}
total=$(git rev-list --no-merges --count "$ref")
reverts=$(git log --no-merges --format=%s "$ref" | grep -Eic '^revert |(^|[^a-z])revert(s|ed)?([^a-z]|$)|回滚|撤回' || true)
pct=$(python3 -c "print(f'{100*$reverts/max($total,1):.1f}')")
echo "$reverts/$total ${pct}%"
if [ -n "$dash" ]; then
  REV=$reverts TOT=$total PCT=$pct REF=$ref SHA=$(git rev-parse --short "$ref") python3 - "$dash" <<'PY'
import json, os, sys, datetime
p = sys.argv[1]; d = json.load(open(p, encoding='utf-8'))
now = datetime.datetime.now(datetime.timezone(datetime.timedelta(hours=8))).strftime('%Y-%m-%d %H:%M CST')
d.setdefault('metrics', {})['revert_rate'] = f"{os.environ['REV']} / {os.environ['TOT']} 次提交 ≈ {os.environ['PCT']}%（{os.environ['REF']} {os.environ['SHA']}，tools/gate/revert_rate.sh，{now}；上升就先补检查再加速）"
json.dump(d, open(p, 'w', encoding='utf-8'), ensure_ascii=False, indent=1); print('dashboard', p, '←', d['metrics']['revert_rate'])
PY
fi
