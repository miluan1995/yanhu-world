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

# Ridge binary dimensions are declared in the index and must match the payload.
ridge = read_json("ridge/index.json")
blocks = ridge.get("blocks")
if not isinstance(blocks, list) or not blocks:
    raise SystemExit("[data:validate] ridge/index.json has no blocks")
for block in blocks:
    rel = block.get("file")
    nx, nz = block.get("nx"), block.get("nz")
    binary = need_file(os.path.join("ridge", rel or ""))
    if not isinstance(nx, int) or not isinstance(nz, int) or nx < 2 or nz < 2:
        raise SystemExit(f"[data:validate] invalid ridge dimensions: {rel}")
    if os.path.getsize(binary) != nx * nz * 2:
        raise SystemExit(f"[data:validate] ridge binary size mismatch: {rel}")

# District terrain is int16 decimetres; also validate all JSON payloads and
# every north-footprint chunk listed by the district index.
district = read_json("district/index.json")
nx, nz, rel = district.get("nx"), district.get("nz"), district.get("file")
binary = need_file(os.path.join("district", rel or ""))
if not isinstance(nx, int) or not isinstance(nz, int) or nx < 2 or nz < 2:
    raise SystemExit("[data:validate] invalid district terrain dimensions")
if os.path.getsize(binary) != nx * nz * 2:
    raise SystemExit("[data:validate] district north terrain size mismatch")
roads = read_json("district/roads.json")
district_buildings = read_json("district/bld.json")
landmarks = read_json("district/lm.json")
if not isinstance(roads.get("roads"), list) or not isinstance(district_buildings.get("b"), list) or not isinstance(landmarks.get("sdl"), dict):
    raise SystemExit("[data:validate] malformed district roads/buildings/landmarks")
bn_chunks = district.get("bn", [])
if not isinstance(bn_chunks, list):
    raise SystemExit("[data:validate] district index bn must be a list")
seen_bn = set()
for entry in bn_chunks:
    # build_district.py writes [column, row, building_count] for each chunk.
    if not isinstance(entry, list) or len(entry) != 3:
        raise SystemExit(f"[data:validate] malformed district building chunk entry: {entry!r}")
    j, i, count = entry
    if not all(isinstance(v, int) for v in (j, i, count)) or count < 1:
        raise SystemExit(f"[data:validate] invalid district building chunk metadata: {entry!r}")
    if (j, i) in seen_bn:
        raise SystemExit(f"[data:validate] duplicate district building chunk: {j}_{i}")
    seen_bn.add((j, i))
    need_file(f"district/bn/{j}_{i}.bin")

print(f"[data:validate] OK: {len(tiles)} city tiles, {len(patches)} ring patches, "
      f"{len(buildings['b'])} Xiezhou buildings, {len(blocks)} ridge blocks, "
      f"{len(district.get('bn', []))} district building chunks")
