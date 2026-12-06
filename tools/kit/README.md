# tools/kit — 运城 modular kit manifest (kit-1)

`kit.json` is the one record of reusable pieces — street cross-section (`xs.*`), street furniture (`fu.*`), building modules (`bm.*`),
vegetation (`ve.*`) — with dimensions, variants, texture slot, LOD, triangle/draw cost, the module that implements it today (`impl`)
or `gap`, and the source of every number (`src`; 【估】 = our estimate). `archetypes` says which pieces each street archetype of
`tools/streets/archetypes.py` uses; `xsec_map` maps the archetype cross-section slices (`lane`, `walk`, `median`, …) to pieces.

- `python3 tools/kit/kit.py` — validate against `archetypes.py` (refs, atlas slots, 3M building grid GB/T 50002, budgets) and print
  per-archetype pieces / gaps / triangles per 100 m / draws per 500 m chunk. `--json` for machine output.
- `python3 -m unittest tools/kit/test_kit.py -v` — unit tests.

Data only: nothing in `app/` reads `kit.json` yet (kit-2 exports it to `app/public/data/kit.json` and reads it behind a URL flag).
Grid: buildings snap to 0.3 m (3M) horizontally, 0.1 m vertically; streets place on 2 m stations (= streetkit resample step).
Research, inventory, kit spec and build plan: `work/kit-1/` (outside the repo).
