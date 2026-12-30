# baselines — committed renders of the gate + regression shots

These PNGs are **renders of this repo's own code**, not reference photography: the salt-lake
strip and the city, rendered by `tools/shots/shots.mjs` at 1024x576. They exist so the CI gate
(`.github/workflows/ci-gate.yml` -> `tools/cine/qa/ci_gate.py`) can compare a change against
the previous state **without any reference imagery in the repository**.

The reference-photo gate (`tools/cine/qa/still_metrics.py`, FLIP <= .30 / lookscore dE band /
blind test) needs the local photo corpus and stays outside the repo. This one only answers a
narrower question: *did this change move the picture?*

## Rules

- **Same renderer.** Baselines and candidates must be rendered by the same backend
  The gate renders on the self-hosted RTX 2060 runner **wb-2060s** (`SHOT_GPU=1`, ANGLE/D3D11);
  the committed baselines are RTX 2060 renders, and the gate's compare job fails if a candidate's
  `timing.json` renderer is not the 2060 (`vars.GATE_RENDERER_RE`, default `RTX 2060`). Never compare
  2060 vs SwiftShader vs 3070 images; a renderer swap is a baseline refresh, not a gate result.
- **Band.** default `dFLIP <= 0.015` (ci-gate-on 12-07; static noon shots re-render at ~.0015, the dusk shot at ~.012), per-shot overrides `{shot: band}` in `bands.json` (to be measured by measure_bands.py),
  plus `dluma_p50 <= 2.0` and `dsat <= 0.01` as report-only secondary checks (`--stats-report-only` in CI).
- **Refresh = a picture change.** `bash tools/cine/baselines/refresh.sh` re-renders and
  overwrites. Commit the PNGs with a message that says why the picture moved, and review the
  diff like any other visual change.
- **Shot list.** The 8 salt-lake gate shots + 4 regression shots (temple / causeway_dusk /
  street / citywide) - the same set the push review list uses as shard 0.

## When the gate runs (and the merge rule)

- Triggers: **push to any branch except `main`**, and `workflow_dispatch`. There is no
  `pull_request` trigger: this is a public repo and the render job runs on a self-hosted PC, which
  must never execute code from a pull_request event. A PR is judged by the push run on its head sha.
- Jobs: `build` (hosted: city-tiles / ring-data / streets + vite build -> `dist-gate-<run>`),
  `render` (`vars.GATE_RUNNER` or `["self-hosted","windows","gpu2060"]`, 12 shots at 1024x576),
  `compare` (hosted: renderer check + `ci_gate.py`). One run per ref; a newer push cancels the older.
- A push whose diff vs `origin/main` touches no render path (`app/`, `tools/shots/`, `tools/cine/`,
  `pipeline/`, `.github/`) is green without rendering.
- **Merge rule:** `main` is only fast-forward pushed, and only to a sha whose push gate run is
  green (plus Repo rules where that workflow exists). Pages deploys from `main`.

## Refreshing the baselines (on wb-2060s)

`refresh.sh` is the local recipe, but its build skips the city-tiles / ring-data / streets
composite actions the gate's build job runs. To render baselines on exactly the gate's build +
renderer, dispatch the shots workflow on main and copy its PNGs:

    shots.yml  ref=main  only=<the 12 GATE_SHOTS>  runner=["self-hosted","windows","gpu2060"]  gpu=1  extra=''
    -> artifact shots-<run_number>-0: <shot>.png (1024x576) + timing.json -> tools/cine/baselines/<shot>.png

Check `timing.json`: every shot `ok`, renderer = the RTX 2060 (ANGLE/D3D11).

**Still renders.** `?cam=` freezes the review clock (wind.js FROZEN): trees, water, clouds and, since
car-freeze-1 (2026-12-07), the traffic on 盐湖大道 (`tickCars`, saltlake.js: cars sit at spawn + v·ct, ct=0 by
default). The gate therefore renders with no extra (`GATE_EXTRA: ''`); the old `&carsmove=0` still works but is
not needed. Before that fix two renders of one sha differed by dFLIP up to .067 (eye_noon) on the 2060.

The current baselines (2026-12-29, main 7022857c = PR #137, re-baselined in PR #138) are the
`shots-1537-0` artifact of Review shots run 52448350429 (push/dispatch main 7022857c, wb-2060s,
`ANGLE (NVIDIA, NVIDIA GeForce RTX 2060 SUPER ... Direct3D11 ...)`, GATE_EXTRA '', all 12 shots ok, 0 errors),
with `eye_noon.png` refreshed in PR #140 from `gate-renders-52657217148` (wb-2060s steady-state render,
`luma_p50=134.74` matching PR #138 `134.93`, resolving the 11/12→12/12 baseline drift after `shots.mjs` waited for `__yhPending`).

Previous set (2026-12-15, main 95b82c8 = A1 one-view + A1b defaults, user-approved picture change): the
`gate-renders-49478032600` artifact of Render gate run 49478032600 (push a1b-defaults 95b82c8, wb-2060s,
`ANGLE (NVIDIA, NVIDIA GeForce RTX 2060 SUPER ... Direct3D11 ...)`, GATE_EXTRA '', all 12 shots ok); that run's compare
failed only because the picture changed on purpose (dFLIP .013-.213 vs the 12-07 set).

Previous set: the baselines of ci-gate-enable-4 (2026-12-07) came from shots run 47687547259 on main 84d74c8
with `extra=&carsmove=0` (wb-2060s, `ANGLE (NVIDIA, NVIDIA GeForce RTX 2060 SUPER ... Direct3D11 ...)`,
dist of run 47673075414); they replace the moving-car set from run 47683690249.
They still hold after car-freeze-1: no-extra renders of the fixed app (shots 47695229325 / 47695558928, branch
car-freeze-1 7c07b73) match them within dFLIP .0131 (cars freeze at the same spawn positions), so they were not re-rendered.
## Installing the workflow

The workflow source is `tools/cine/baselines/ci-gate.yml` (it lives here because writing
`.github/workflows/*` needs the separate `workflows` scope, which a plain contents-write
token does not have):

    bash tools/cine/baselines/install-workflow.sh   # -> .github/workflows/ci-gate.yml
    git add .github/workflows/ci-gate.yml && git commit -m "ci-gate: install the render gate workflow"

Until the baselines exist the workflow stays inactive (green + a note). Edit the source here and
copy it over the installed file (the script refuses to overwrite); keep the two identical.
