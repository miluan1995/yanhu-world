# Render gate v2 (`.github/workflows/ci-gate-v2.yml`)

Same-card A/B gate. Runs next to the old `ci-gate.yml` (unchanged); which one gates merges is the user's decision.

## What it does

One run = one candidate vs one base, both **built** on GitHub-hosted runners and **rendered in the same job on the same
GPU** (self-hosted RTX 3070, labels `self-hosted,gpu3070`). No committed baseline images: nothing to refresh, no lock to
one renderer, and a real improvement is never red just because it differs from an old picture.

| layer | what | verdict |
|---|---|---|
| a1 | flags off: FLIP(base, candidate) per shot ≤ band (`tools/cine/baselines/bands.json`, default .015) | hard (red = red) |
| a2 | candidate renders (flags off and on): HTTP ≥ 400 (404), uncaught JS errors, WebGL errors | hard for errors the base render of the same shot does not have; inherited ones are listed as warnings |
| a3 | draw calls / triangles / texture bytes, candidate vs base, per shot | always reported; red when over the branch's `budget` (flags off) or `budget_on` (flags on) |
| b | flags on vs flags off, same shots: contact sheet `sheet_b_flag_off_on.jpg` (off · on · \|on−off\|×4) | not judged |
| c | job summary marks layer b **待人眼** | merging still needs the user to look at the sheet |

Texture bytes are an estimate measured in the page (tools/shots/shots.mjs `SHOT_METRICS=1`: WebGL texImage/texStorage/
compressedTexImage per texture and level, ×4/3 after generateMipmap, minus deleteTexture, render targets included), so it
works on any branch without app code. Draw calls / triangles come from the app's `window.__yhDraw` (whole last frame).

## Declaring a feature: `gate.json` (candidate branch, repo root)

```json
{
  "flags": "&hedge3=1",
  "shots": ["lookdev_hedge_2m_noon", "lookdev_hedge_15m_noon", "causeway_noon"],
  "budget":    { "calls": "+0%", "tris": "+1%", "tex_bytes": "+0.5MB" },
  "budget_on": { "calls": "+12", "tris": "+15%", "tex_bytes": "+4MB" }
}
```

* `flags` - query string appended for the flags-on renders (`&` optional).
* `shots` - shot ids (`<name>_<t>` from `tools/shots/shots.json`, the candidate's own new shots included) rendered with
  the flags on; they are also rendered flags-off on base and candidate (layer a).
* `budget` - allowed increase, flags off vs base (normally ~0: a default-off feature must not cost anything when off).
* `budget_on` - allowed increase, flags on vs base.
* Budget values: `"+5%"` (relative), `"+20"` (absolute count), `"+2MB"` / `"+500KB"` (bytes). A missing key = report only.

A branch without `gate.json` gets layer a only. A dispatch can pass `flags` (and `flag_shots`) instead of a gate.json,
e.g. to test a branch that must not be edited.

## Triggers

* `workflow_dispatch`: `base` (default `stab-1`), `candidate` (default: the ref the workflow runs on), `shots` (layer a,
  default = the 12 gate shots), `flags`, `flag_shots`, `runner` (runs-on JSON, default `["self-hosted","gpu3070"]`).
* `push` to `stab-*` (base = that branch's previous tip) and `merge-train-*` (base = `stab-1`). The workflow must exist on
  the pushed branch for a push to trigger it. Ordinary development branches are not rendered on push. (`gate-v2` is in
  the push list only so GitHub registers the workflow while it is not on the default branch; a push there skips every job.)

## Slow link on the 3070 PC

The 3070 PC reads GitHub artifact storage at ~37 KB/s (2026-12-06: a 66 MB dist took 30 min). The render job therefore
never downloads a whole site:

* job `pack` stores both dists content-addressed (`b/<sha256>`, ~99 % shared) in one artifact zip and puts the manifests,
  the merged shots.json and the harness in a small `gatev2-harness-*` artifact;
* `tools/gate/gate_render.mjs` keeps a persistent cache on the runner (`$RUNNER_TOOL_CACHE/yw-gatev2/cas`), seeds it from
  any dist an earlier job left in the workspace, prefetches the hot list (paths the last runs requested) + `assets/` for at
  most 4 min, and serves both sites from the cache - a blob still missing is pulled on first request by one HTTP Range
  read of the pack zip. Only the files the shots actually load ever cross the slow link, once.
* every download-type step has `timeout-minutes: 5`; the render job is capped at 60 min.

## Artifacts of a run

* `gatev2-sheets-<run>`: `sheet_a_base_vs_cand.jpg` (base · candidate · FLIP×4), `sheet_b_flag_off_on.jpg`, `gate.md`, `gate.json`
* `gatev2-renders-<run>`: all PNGs + `timing.json` per set, `config.json`, `render_meta.json` (cache / download stats)
