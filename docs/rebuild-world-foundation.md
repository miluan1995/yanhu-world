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
