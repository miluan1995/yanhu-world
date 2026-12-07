# Street pipeline · stage 2 (modelling) — `?streets=1`

豆包 street photos → Muse per-building JSON → **Blender blocks (here)** → WorkBuddy shots/FLIP/perf → Mac phone tier → merge.

- `<BLOCK>.json` — footprint ids (buildings.json) + OSM (ODbL) centreline of the street, world metres (钟楼 origin, x east, z south).
- `gen_block.py` — pure-Python geometry per building (walls / roof parts / LOD1 prisms), segments ≤ 400 m of centreline.
  `python3 tools/streets/gen_block.py F1` = dry run (tri counts).
- `blender_build.py` — Blender 5.3.0 headless (CI; local arm64 dry runs on 4.3.2): meshes, `city_wall` / `city_roof` materials, UV/colour streams, node extras
  {footprint_id, floors, height_m, flags}, glTF export, EL4CTEO qa_check gate (env `EL4_QA`).
- `build.sh OUT BLOCK…` — Blender + gltfpack (meshopt) → `OUT/blocks/*.glb`, `OUT/blocks/<BLOCK>.json`, `OUT/streets.json`.
- `muse_<BLOCK>.json` (optional, stage-1 contract) — Muse's floors / height_m / colour_hex override the 【估】 values; its
  flags ride in the node extras; `【待确认】` floors are ignored (DSM height kept); roof 坡顶 / flat hints and facade
  material (面砖 / 涂料 → CC0 facade detail id in wall uv3.x), facade.shop_ground → 一层底商 on/off. F1 = the 130 "F1 红旗街" rows of the merged Muse任务4 file (work/street-pipeline/muse/muse_F_merged.json, identical to the 2026-12-04 F1 reply); B03535 stays 83.2 m 【待确认】 (19F hotel vs 28F tower).
- streets-2 kit: `gen_block.kit_roads()` (roads.json ways along the centreline → manifest `kit`), AC placements per segment
  (`ac`, ≤ 14 per segment); streets-4 `L` = kit_layout(): 红旗西街 / 红旗东街 are two oneway carriageways ~10.5 m apart in OSM — both are kit roads now (partner = same name, ≤ 25 m), the side facing the partner gets a kerbed half median instead of a walk, the outer kerb is pulled in so the carriageway never runs into the buildings (≥ 3.5 m, straight over ±60 m), walks only on the outer sides, forecourt paving walk → frontage when ≤ 12 m 【估】; main.js skips the roads.js ribbons of kit roads (`?fc=0` = streets-2 symmetric layout over roads.js); `kit_assets.py` builds the committed CC0 atlases / prop glb in `app/public/tex/streets/`
  (run locally from assets/cc0-street; sources in CREDITS.md streets-2); `app/src/streetkit.js` draws them.

- streets-4 `weather_vc.py` — baked vertex-colour weathering (our code): dust on up-facing faces, 0–0.6 m damp band at wall bases
  (walls bisected at +0.6 m), ray-occlusion crevice darkening, drip shadow under overhangs → COLOR_0 **alpha** (1 = neutral;
  rgb stays the paint colour). streets.js `vcwPatch` applies it on the street wall / roof materials (`?vcw=0` off); `STREETS_VCW=0` skips the bake.

- `prototypes.py` — street archetypes from the data (class/width/name + the frontage buildings) and the
  block definitions that follow: `python3 tools/streets/prototypes.py` (table + coverage), `--json`,
  `--emit-blocks DIR` (writes a `<BLOCK>.json` per street: ids + centreline, the same contract gen_block.py
  reads), `--check F1` (overlap with the hand-written block). The archetype table and the measured numbers
  are in docs/street-prototypes.md.

Built in Actions only (`.github/workflows/streets.yml` artifact; `.github/actions/streets` for shots / pages); generated
files and reference photos are never committed. Every estimated value is flagged 【估】 in the node extras and block JSON.

- streets-arch-1 (prototype, not wired in): `archetypes.py` — 8 street archetypes = CJJ 37 断面形式 × 道路等级 mapped from OSM
  (China tagging guide grades; dual carriageway = paired same-name oneway ways), parameter ranges from CJJ 37/193/45/75 + GB 5768.3
  (sources inline), street = archetype ⊕ evidence diff (OSM lanes, measured pair spacing / frontage gap). `block()` emits this
  F1.json schema + an `arch` key (gen_block ignores it). Research + F1 diff: work/streets-arch-1/ (outside the repo).
