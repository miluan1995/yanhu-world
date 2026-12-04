#!/bin/bash
# tools/streets/build.sh OUT BLOCK... — Blender headless → raw glb per segment → gltfpack (meshopt + quantize, keep
# names / materials / extras / float uvs, like pipeline/city/build.sh) → OUT/streets.json manifest for app/src/streets.js
set -euo pipefail
OUT=$1; shift; ROOT=$(cd "$(dirname "$0")/../.." && pwd); B=${BLENDER:-blender}
mkdir -p "$OUT/raw"
for blk in "$@"; do
  "$B" -b --factory-startup -noaudio -P "$ROOT/tools/streets/blender_build.py" -- "$blk" "$OUT/raw" 2>&1 | grep -E 'SEG|VCW|DONE|Error|Traceback|error' | tee -a "$OUT/blender_$blk.log"
  grep -q DONE "$OUT/blender_$blk.log"
done
if [ -z "${GLTFPACK:-}" ]; then GPD=$(mktemp -d); npm install --prefix "$GPD" --no-audit --no-fund --silent gltfpack@1.3.0 >/dev/null; GLTFPACK="$GPD/node_modules/.bin/gltfpack"; fi
mkdir -p "$OUT/blocks"
for f in "$OUT"/raw/blocks/*.glb; do "$GLTFPACK" -i "$f" -o "$OUT/blocks/$(basename "$f")" -cc -kn -km -kv -ke -vtf > /dev/null; done
python3 - "$OUT" "$@" <<'PY'
import json, os, sys
out, blocks = sys.argv[1], sys.argv[2:]; M = dict(v=1, blocks=[])
for blk in blocks:
    S = json.load(open(os.path.join(out, 'raw', 'blocks', blk + '.json')))
    M.setdefault('kit', []).extend(S.get('kit', []))
    for s in S['segments']:
        s['bytes'] = os.path.getsize(os.path.join(out, 'blocks', s['file'])); s['bytes_lod1'] = os.path.getsize(os.path.join(out, 'blocks', s['lod1']))
        s['block'] = blk; M['blocks'].append(s)
    S['segments'] = [s for s in M['blocks'] if s['block'] == blk]
    json.dump(S, open(os.path.join(out, 'blocks', blk + '.json'), 'w'), ensure_ascii=False, indent=1)
    for s in S['segments']: print(s['id'], s['n'], 'bld', 'tris', s['tris_lod0'], '/', s['tris_lod1'], 'KB', round(s['bytes'] / 1024, 1), '/', round(s['bytes_lod1'] / 1024, 1))
json.dump(M, open(os.path.join(out, 'streets.json'), 'w'), ensure_ascii=False, separators=(',', ':'))
PY
rm -rf "$OUT/raw/blocks"/*.glb
