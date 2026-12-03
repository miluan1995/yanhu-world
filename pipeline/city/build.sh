#!/bin/bash
# 网上运城 city tiles: pipeline/build_city.py in parallel row groups → manifest merge → gltfpack (meshopt) in place.
#   pipeline/city/build.sh SRC_DIR     (SRC_DIR = city source pack, see prep_city_src.py; JOBS=4 row groups)
# Output app/public/data/city/ (git-ignored; built in the Pages / shots workflows, cached by input hash).
set -euo pipefail
SRC=$(cd "$1" && pwd); ROOT=$(cd "$(dirname "$0")/../.." && pwd); OUT=${CITY_OUT:-$ROOT/app/public/data/city}
GROUPS_=${CITY_GROUPS:-"0,1,2 3,4,5 6,7 8,9"}
rm -rf "$OUT"; mkdir -p "$OUT"; cd "$ROOT"
pids=()
for g in $GROUPS_; do CITY_OUT="$OUT" ROWS="$g" python3 pipeline/build_city.py "$SRC" > "$OUT/build_r$g.txt" 2>&1 & pids+=($!); done
st=0; for p in "${pids[@]}"; do wait "$p" || st=1; done
for f in "$OUT"/build_r*.txt; do tail -3 "$f"; done
[ $st = 0 ] || { cat "$OUT"/build_r*.txt; exit 1; }
python3 - "$OUT" <<'PY'
import json, glob, os, sys, collections
out = sys.argv[1]; M = None; fs = collections.Counter()
for f in sorted(glob.glob(os.path.join(out, 'manifest_r*.json'))):
    m = json.load(open(f)); os.remove(f)
    if M is None: M = dict(m, tiles=[], lod2=[])
    M['tiles'] += m['tiles']; M['lod2'] += m.get('lod2', []); fs.update(m.get('facade_stats', {}))
M['tiles'].sort(key=lambda t: (t['r'], t['c'])); M['facade_stats'] = dict(fs)
json.dump(M, open(os.path.join(out, 'manifest.json'), 'w'), ensure_ascii=False, separators=(',', ':'))
print('manifest', len(M['tiles']), 'tiles', sum(t['nb'] for t in M['tiles']), 'buildings', M['lod2'])
PY
rm -f "$OUT"/build_r*.txt
# city-3: install gltfpack once into a private prefix — four parallel `npx -y` installs raced on a cold npx cache
# (EJSONPARSE on an empty package.json, run 47118406929)
if [ -z "${GLTFPACK:-}" ]; then GPD=$(mktemp -d); npm install --prefix "$GPD" --no-audit --no-fund --silent gltfpack@1.3.0 >/dev/null; GLTFPACK="$GPD/node_modules/.bin/gltfpack"; fi
GP=$GLTFPACK
ls "$OUT"/*.glb | xargs -P 4 -I{} sh -c "$GP -i {} -o {}.p.glb -cc -kn -km -kv -vtf > /dev/null && mv {}.p.glb {}"
python3 - "$OUT" <<'PY'
import json, os, sys
out = sys.argv[1]; M = json.load(open(os.path.join(out, 'manifest.json')))
for t in M['tiles']: t['bytes'] = [os.path.getsize(os.path.join(out, f)) for f in t['files']]
M['lod2_bytes'] = sum(os.path.getsize(os.path.join(out, f)) for f in M['lod2'])
json.dump(M, open(os.path.join(out, 'manifest.json'), 'w'), ensure_ascii=False, separators=(',', ':'))
mb = lambda v: round(v / 1e6, 2)
print('LOD2 MB', mb(M['lod2_bytes']), 'LOD1 MB', mb(sum(t['bytes'][1] for t in M['tiles'])), 'LOD0 MB', mb(sum(t['bytes'][0] for t in M['tiles'])), 'band MB', mb(sum(sum(t['bytes'][2:]) for t in M['tiles'])))
PY
