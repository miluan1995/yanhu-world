#!/usr/bin/env python3
"""Fail-fast structural validation for generated browser data."""
import json
import os
import sys

ROOT = os.path.abspath(sys.argv[1] if len(sys.argv) > 1 else "app/public/data")

def need_file(rel):
    path = os.path.join(ROOT, rel)
    if not os.path.isfile(path) or os.path.getsize(path) == 0:
        raise SystemExit(f"[data:validate] missing or empty file: {rel}")
    return path

def read_json(rel):
    with open(need_file(rel), encoding="utf-8") as f:
        try:
            return json.load(f)
        except Exception as exc:
            raise SystemExit(f"[data:validate] invalid JSON {rel}: {exc}") from exc

# City manifest and every referenced tile/LOD file.
manifest = read_json("city/manifest.json")
tiles = manifest.get("tiles")
if not isinstance(tiles, list) or not tiles:
    raise SystemExit("[data:validate] city/manifest.json has no tiles")
for i, tile in enumerate(tiles):
    files = tile.get("files")
    if not isinstance(files, list) or not files:
        raise SystemExit(f"[data:validate] city tile {i} has no files list")
    for rel in files:
        need_file(os.path.join("city", rel))
for rel in manifest.get("lod2", []):
    need_file(os.path.join("city", rel))

# Xiezhou metadata, building payload and exact binary terrain dimensions.
meta = read_json("xiezhou/meta.json")
buildings = read_json("xiezhou/buildings.json")
if not isinstance(meta.get("extent"), dict) or not isinstance(buildings.get("b"), list):
    raise SystemExit("[data:validate] malformed Xiezhou metadata/buildings")
terrain = meta.get("terrain", {})
terrain_file = need_file(os.path.join("xiezhou", terrain.get("file", "")))
n = terrain.get("n")
if not isinstance(n, int) or n < 2 or os.path.getsize(terrain_file) != n * n * 4:
    raise SystemExit("[data:validate] Xiezhou terrain size does not match metadata")

# Ring index, patch JSON and far-patch terrain payloads.
index = read_json("ring/index.json")
patches = index.get("patches")
if not isinstance(patches, list) or not patches:
    raise SystemExit("[data:validate] ring/index.json has no patches")
for patch in patches:
    rel = patch.get("file")
    if not rel:
        raise SystemExit("[data:validate] ring patch has no file")
    payload = read_json(os.path.join("ring", rel))
    if not isinstance(payload.get("b"), list) or not isinstance(payload.get("roads"), list):
        raise SystemExit(f"[data:validate] malformed ring patch: {rel}")
    if patch.get("kind") == "far":
        tr = payload.get("terrain", {})
        binary = need_file(os.path.join("ring", tr.get("file", "")))
        tn = tr.get("n")
        if not isinstance(tn, int) or tn < 2 or os.path.getsize(binary) != tn * tn * 4:
            raise SystemExit(f"[data:validate] ring terrain size mismatch: {rel}")

# Ridge and district formats evolve independently; require non-empty output and
# parse every JSON document so truncated/corrupt generated files fail the build.
for folder in ("ridge", "district"):
    directory = os.path.join(ROOT, folder)
    if not os.path.isdir(directory):
        raise SystemExit(f"[data:validate] missing output directory: {folder}")
    entries = [os.path.join(directory, f) for f in os.listdir(directory)]
    if not entries or not any(os.path.isfile(p) and os.path.getsize(p) for p in entries):
        raise SystemExit(f"[data:validate] empty output directory: {folder}")
    for current, _, names in os.walk(directory):
        for name in names:
            if name.endswith(".json"):
                rel = os.path.relpath(os.path.join(current, name), ROOT)
                read_json(rel)

print(f"[data:validate] OK: {len(tiles)} city tiles, {len(patches)} ring patches, "
      f"{len(buildings['b'])} Xiezhou buildings; ridge and district outputs present")
