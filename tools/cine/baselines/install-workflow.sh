#!/usr/bin/env bash
# install-workflow.sh: install the render-gate workflow into .github/workflows/.
#
# The workflow source lives here (tools/cine/baselines/ci-gate.yml) because writing
# .github/workflows/* needs the separate "workflows" scope on the GitHub App; a plain
# contents-write token can create the files in the repo but not the workflow entry itself.
#   bash tools/cine/baselines/install-workflow.sh && git add .github/workflows/ci-gate.yml
set -eu
ROOT=$(cd "$(dirname "$0")/../../.." && pwd)
SRC="$ROOT/tools/cine/baselines/ci-gate.yml"
DST="$ROOT/.github/workflows/ci-gate.yml"
[ -f "$SRC" ] || { echo "missing $SRC"; exit 1; }
if [ -e "$DST" ]; then
  echo "$DST already exists - refusing to overwrite; diff it first"
  exit 1
fi
mkdir -p "$(dirname "$DST")"
cp "$SRC" "$DST"
echo "installed $DST"
echo "next: git add .github/workflows/ci-gate.yml && commit"
