# World foundation rebuild — gated migration

Baseline: main `a083b52d3a5ed5cf6bdcb1d1d54ebf862ac28390` (2026-12-28).
This branch is experimental; no production merge or deployment is requested.

## North star
A recognisable, geographically faithful, explorable Yuncheng in the browser.
Coverage, rendering correctness, and evidence-backed real-world fidelity are
independent measurements. Unverified facts remain unknown.

## Stage 1: shared request policy and stream recovery
Use the existing bounded data loader for startup JSON and terrain and city and
street GLB requests. Cache successful JSON only; optional failure cannot poison
a mandatory caller. Keep streamed binary data uncached to preserve eviction.
Each city tile/LOD and street block/LOD has an independent capped cooldown;
street LOD1 retries after a completely failed batch. Existing resident LODs
are unchanged on failure. Terrain size is checked before interpreting it.
No scene geometry, input data, or render quality settings are changed.

### Local verification
- Clean locked npm install; baseline 312 pass / 2 skip / 0 fail.
- Candidate 315 pass / 2 skip / 0 fail; Vite production build passed.
- Repo rules 11/11 with pre-existing warnings (registry required fetching the
  existing terrain-2 branch); git diff --check passed.
- Actual F1 generated in Blender 4.3.2 (local dry-run version, not CI 5.3):
  seven segments, 130 buildings, 14 compressed GLBs.
- Browser integration test: actual F1_d street runtime and its generated GLBs,
  both LOD1 and LOD0 injected with 3 consecutive HTTP 503 responses. Each
  recovered on request 4, 632 -> 9241 triangles, no uncaught JS error.
  This is a bounded fixture, not the entire production game or a GPU visual
  acceptance test.

Run:
```sh
cd app && npm ci && npm test && npm run build
# from repository root, generate real F1 street assets
bash tools/streets/build.sh "$PWD/app/public/data/streets" F1
# start Vite (app/) then run from root with puppeteer installed
node tools/rebuild/stream_recovery.mjs http://127.0.0.1:5173
```

### Remaining gates
Full generated-data and default-browser startup, region failure/recovery,
fixed camera screenshot evidence, device/network performance, and the
atomic per-object fallback ownership contract (e.g. permanent missing LOD1).
Do not claim these are passed on the basis of the fixture.

## Next
Compile one actual F1 slice with unique building ownership and per-field
provenance, retaining the existing model output as a comparison. Require
field-level evidence before any verified identity/height/facade override.
Expand to F1, salt lake, and Gujie only after measured A/B results.

## Stage 2: experimental world-slice compiler and preview
The first adapter is intentionally small: existing F1 inputs and the output
of the established street pipeline become a deterministic, separate world
manifest. It uses the world origin and plan scales to compute WGS84 coordinates,
validates unique per-segment ownership, LOD0 glTF node IDs, LOD1 segment metadata,
byte sizes and sha256. It records a collision polygon candidate from the same
source footprint. It does NOT validate actual collision or photo fidelity.
Raw source values, Muse candidate values, legacy rendered values and verified
values remain distinct. Even a source URL is only a lead, not proof.

On the pinned baseline:
- 47 buildings in F1_d (the 378 m centreline station span), 47 estimates,
  5 source URL hints, zero verified identities.
- Full F1: 130 IDs, seven segments, 129 estimates and 1 unresolved conflict,
  6 URL hints, zero verified identities. 22 other N0 source rows have no ID;
  they are quarantined by source index instead of silently inventing IDs.
- Six contract tests, including real assets, duplicate ownership and corrupt
  GLB rejection, passed locally.
- All six source packs downloaded and SHA-256 matched; both city tile
  pipelines, ring/district/ridge/Xiezhou and F1 generated locally. Current
  generated-data validation: 290 passed checks; full Vite build passed.

```sh
# after generating F1
python3 -m unittest discover -s tools/rebuild -p 'test_*.py' -v
python3 tools/rebuild/compile_f1.py --segment F1_d --out app/public/data/rebuild/F1_d
python3 tools/rebuild/compile_f1.py --out /tmp/f1-world-slice
# local Vite dev, open /rebuild-preview/world-slice-preview.html
```

The preview imports the manifest and SHA-256 checks the actual GLB, verifies
the expected node IDs, and links selection to the building's evidence record.
It is an inspection fixture, not a photorealistic scene or production UI.
The CI workflow uploads the manifest and evidence collection CSV for both the
pilot and full F1 (no generated GLBs or reference imagery committed).
Browser inspection fixture was exercised with real F1_d assets: SHA-256
matched, all 47 IDs loaded, and selecting B03398 displayed source/estimate
information without claiming a verified identity. No uncaught JS error.

### Follow-up: source conflicts and full-game startup
- The full local production build loaded the normal browser entry in a software
  WebGL environment. Injected one HTTP 503 for terrain and one for city_p
  manifest; both recovered, first rendered frame reached in ~9.9 s, hydration
  true, 37 frames recorded, no uncaught JS error and only the two injected
  HTTP errors. City detailed tiles had not settled by the 90 s wait
  (cityBusy=8), so full-scene/performance acceptance is still open.
- CI found that the browser preview JS was accidentally auto-discovered by
  Node 22 as a unit test under app/test. Moved the two preview files outside
  the test-discovery directory; open /rebuild-preview/world-slice-preview.html
  in Vite dev instead.
- Added six independent public-source observations, including exact OSM node
  6114389539 (4.54 m from B03367 footprint, ODbL) and the official 运城宾馆
  site address. These remain evidence candidates, not verified identities.
- Unresolved B03535 identity/coordinate claim now quarantines ALL Muse
  overrides (not only floors). Source footprint and height are retained;
  test injects conflicting 999 m height, facade, shop and roof. Rebuilt all
  F1 GLBs and seven Python tests pass. Subject to actual visual regression
  review, no production merge requested.
