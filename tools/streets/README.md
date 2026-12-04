# Street pipeline · stage 2 (modelling) — `?streets=1`

豆包 street photos → Muse per-building JSON → **Blender blocks (here)** → WorkBuddy shots/FLIP/perf → Mac phone tier → merge.

- `<BLOCK>.json` — footprint ids (buildings.json) + OSM (ODbL) centreline of the street, world metres (钟楼 origin, x east, z south).
- `gen_block.py` — pure-Python geometry per building (walls / roof parts / LOD1 prisms), segments ≤ 400 m of centreline.
  `python3 tools/streets/gen_block.py F1` = dry run (tri counts).
- `blender_build.py` — Blender 4.3 headless: meshes, `city_wall` / `city_roof` materials, UV/colour streams, node extras
  {footprint_id, floors, height_m, flags}, glTF export, EL4CTEO qa_check gate (env `EL4_QA`).
- `build.sh OUT BLOCK…` — Blender + gltfpack (meshopt) → `OUT/blocks/*.glb`, `OUT/blocks/<BLOCK>.json`, `OUT/streets.json`.
- `muse_<BLOCK>.json` (optional, stage-1 contract) — Muse's floors / height_m / colour_hex override the 【估】 values.

Built in Actions only (`.github/workflows/streets.yml` artifact; `.github/actions/streets` for shots / pages); generated
files and reference photos are never committed. Every estimated value is flagged 【估】 in the node extras and block JSON.
