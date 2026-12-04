#!/usr/bin/env bash
# One reproducible data-build entry point for local development and CI.
# Run from repo root or via: npm --prefix app run data:build
set -euo pipefail
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
DATA="${DATA_OUT:-$ROOT/app/public/data}"
WORK="$(mktemp -d "${TMPDIR:-/tmp}/yanhu-data.XXXXXX")"
trap 'rm -rf "$WORK"' EXIT
mkdir -p "$DATA"

fetch_pack() {
  local dest="$1" file="$2" url="$3" sha="$4"
  mkdir -p "$dest"
  curl --fail --location --silent --show-error --retry 3 --retry-all-errors \
    "$url" -o "$dest/$file"
  python3 - "$dest/$file" "$sha" <<'PY'
import hashlib, sys
path, expected = sys.argv[1:]
digest = hashlib.sha256()
with open(path, "rb") as stream:
    for chunk in iter(lambda: stream.read(1024 * 1024), b""):
        digest.update(chunk)
actual = digest.hexdigest()
if actual.lower() != expected.lower():
    raise SystemExit(f"ERROR: SHA256 mismatch for {path}: expected {expected}, got {actual}")
PY
  tar -xzf "$dest/$file" -C "$dest"
  printf '%s\n' "$dest"
}

echo "[data] installing pinned-source build dependencies"
python3 -m pip install --disable-pip-version-check -q numpy pillow shapely mapbox-earcut

echo "[data] fetching and verifying pinned source packs"
source "$ROOT/pipeline/city/source.env"
CITY_SRC="$(fetch_pack "$WORK/city" "$CITY_SRC_FILE" "$CITY_SRC_URL" "$CITY_SRC_SHA256")"

source "$ROOT/pipeline/ring/source.env"
RING_SRC="$(fetch_pack "$WORK/ring" "$RING_SRC_FILE" "$RING_SRC_URL" "$RING_SRC_SHA256")"
GROUND_SRC="$(fetch_pack "$WORK/ground" "$GROUND_SRC_FILE" "$GROUND_SRC_URL" "$GROUND_SRC_SHA256")"
RIDGE_SRC="$(fetch_pack "$WORK/ridge" "$RIDGE_SRC_FILE" "$RIDGE_SRC_URL" "$RIDGE_SRC_SHA256")"
DISTRICT_SRC="$(fetch_pack "$WORK/district" "$DISTRICT_SRC_FILE" "$DISTRICT_SRC_URL" "$DISTRICT_SRC_SHA256")"
DISTRICT2_SRC="$(fetch_pack "$WORK/district2" "$DISTRICT2_SRC_FILE" "$DISTRICT2_SRC_URL" "$DISTRICT2_SRC_SHA256")"

echo "[data] building city tiles"
CITY_OUT="$DATA/city" bash "$ROOT/pipeline/city/build.sh" "$CITY_SRC"

echo "[data] building Xiezhou, village ring, terrain, ridge and district data"
python3 "$ROOT/pipeline/xiezhou/prep_xz.py" "$RING_SRC" "$DATA/xiezhou"
python3 "$ROOT/pipeline/ring/build_ring.py" "$RING_SRC" "$DATA/ring"
python3 "$ROOT/pipeline/ring/build_ground.py" "$GROUND_SRC" "$DATA/ring"
python3 "$ROOT/pipeline/ring/build_ridge.py" "$RIDGE_SRC" "$DATA/ridge" "$DISTRICT2_SRC/east"
python3 "$ROOT/pipeline/ring/build_district.py" "$DISTRICT_SRC" "$RING_SRC" "$DATA/district" "$DISTRICT2_SRC"

echo "[data] validating generated output"
python3 "$ROOT/pipeline/validate_data.py" "$DATA"
echo "[data] build and validation complete"
