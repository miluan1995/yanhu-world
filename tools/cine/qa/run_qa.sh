#!/usr/bin/env bash
# run_qa.sh <video.mp4> <out_dir> [--strict]  — every video gate in one go, numbers into <out_dir>/qa_summary.json.
# Seek check needs a browser and is run separately (qa/seek_check.mjs); still metrics too (qa/still_metrics.py).
set -u
V=$1; O=$2; shift 2
HERE="$(cd "$(dirname "$0")" && pwd)"
PY=${PYTHON:-python3}
export PYTHONPATH="${CINE_PYLIB:-/workspace/tools/cine-pylib}${PYTHONPATH:+:$PYTHONPATH}"
mkdir -p "$O"
stem=$(basename "${V%.*}")
frames=$(python3 -c "import json,sys;print(json.load(open('${V%.*}.meta.json'))['frames'])" 2>/dev/null || echo "")
echo "== delivery";       $PY "$HERE/delivery_check.py" "$V" --no-audio ${frames:+--frames $frames}; d=$?
echo "== freeze";         $PY "$HERE/freeze.py" "$V" "$@" --json "$O/${stem}_freeze.json"; f=$?
echo "== flash";          $PY "$HERE/flash_gate.py" "$V" --json "$O/${stem}_flash.json"; l=$?
echo "== audit";          $PY "$HERE/audit.py" "$V"; a=$?
echo "== subject width";  $PY "$HERE/subject_width.py" "$V" --json "$O/${stem}_subject.json"; s=$?
echo "== contact sheets"; $PY "$HERE/contact_sheet.py" "$V" --out "$O"; c=$?
$PY - "$O/${stem}_qa_summary.json" <<EOF
import json,sys
json.dump({'video': '$V', 'delivery_exit': $d, 'freeze_exit': $f, 'flash_exit': $l, 'audit_exit': $a, 'subject_exit': $s, 'sheet_exit': $c}, open(sys.argv[1],'w'), indent=1)
EOF
echo "exit codes: delivery $d freeze $f flash $l audit $a subject $s sheets $c  (0 = pass/skip)"
[ $d -eq 0 ] && [ $f -eq 0 ] && [ $l -eq 0 ] && [ $s -eq 0 ]
