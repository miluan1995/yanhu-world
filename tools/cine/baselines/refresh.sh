#!/usr/bin/env bash
# refresh.sh: re-render the gate + regression shots and overwrite the committed baselines.
#
# Run it on main, then commit the changed PNGs as a normal, reviewable commit
# ("baselines: refresh <why>"). A baseline change IS a picture change - review it like one.
#
#   bash tools/cine/baselines/refresh.sh [shot,ids]
#
# The renderer matters: baselines and candidates must come from the SAME renderer
# (SwiftShader on ubuntu-latest vs the RTX 2070S self-hosted runner are different
# pictures). Render the baselines on the same runner the gate uses.
set -eu
ROOT=$(cd "$(dirname "$0")/../../.." && pwd)
SHOTS="$ROOT/tools/shots"
GATE="causeway_noon,platform_noon,aerial_noon,junction_noon,eye_noon,platform_haze_noon,aerial_haze_noon,junction_haze_noon,causeway_dusk,temple_noon,street_noon,citywide_noon"
ONLY="${1:-$GATE}"
OUT="${TMPDIR:-/tmp}/yanhu-baselines"
PORT=4332
# same still-render extra as the gate (cars ignore the frozen review clock otherwise)
EXTRA="&carsmove=0"
rm -rf "$OUT"; mkdir -p "$OUT"

(cd "$ROOT/app" && npm ci --no-audit --no-fund && npx vite build)
(cd "$ROOT/app/dist" && python3 -m http.server "$PORT" --bind 127.0.0.1 >/dev/null 2>&1 & echo $! > "$OUT/server.pid")
sleep 2
trap 'kill "$(cat "$OUT/server.pid")" 2>/dev/null || true' EXIT

(cd "$SHOTS" && [ -d node_modules ] || npm install --no-audit --no-fund)
(cd "$SHOTS" && ONLY="$ONLY" node shots.mjs "http://127.0.0.1:$PORT/" "$OUT/shots" 1024 576 "$EXTRA")

for f in "$OUT"/shots/*.png; do
  [ -e "$f" ] || continue
  n=$(basename "$f")
  cp "$f" "$ROOT/tools/cine/baselines/$n"
  echo "baseline <- $n"
done
echo "done: $(ls "$ROOT/tools/cine/baselines"/*.png 2>/dev/null | wc -l) baselines"
