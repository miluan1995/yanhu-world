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
  (SwiftShader on `ubuntu-latest`, or the RTX 2070S self-hosted runner). A renderer swap is a
  baseline refresh, not a gate failure - but never mix them in one comparison.
- **Band.** default `dFLIP <= 0.015` (ci-gate-on 12-07; static noon shots re-render at ~.0015, the dusk shot at ~.012), per-shot overrides `{shot: band}` in `bands.json` (to be measured by measure_bands.py),
  plus `dluma_p50 <= 2.0` and `dsat <= 0.01` as report-only secondary checks (`--stats-report-only` in CI).
- **Refresh = a picture change.** `bash tools/cine/baselines/refresh.sh` re-renders and
  overwrites. Commit the PNGs with a message that says why the picture moved, and review the
  diff like any other visual change.
- **Shot list.** The 8 salt-lake gate shots + 4 regression shots (temple / causeway_dusk /
  street / citywide) - the same set the push review list uses as shard 0.

## Refreshing on the gate runner (hosted ubuntu-latest)

`refresh.sh` is the local recipe, but its build skips the city-tiles / ring-data / streets
composite actions the gate's build job runs. To render baselines on exactly the gate's build +
renderer, dispatch the shots workflow on main and copy its PNGs:

    shots.yml  ref=main  only=<the 12 GATE_SHOTS>  runner="ubuntu-latest"  gpu=0  extra=''
    -> artifact shots-<run_number>-0: <shot>.png (1024x576) -> tools/cine/baselines/<shot>.png

The first baselines (ci-gate-on, 2026-12-07) came from shots run 47673075414 on main 84d74c8.

## Installing the workflow

The workflow source is `tools/cine/baselines/ci-gate.yml` (it lives here because writing
`.github/workflows/*` needs the separate `workflows` scope, which a plain contents-write
token does not have):

    bash tools/cine/baselines/install-workflow.sh   # -> .github/workflows/ci-gate.yml
    git add .github/workflows/ci-gate.yml && git commit -m "ci-gate: install the render gate workflow"

Until the baselines exist the workflow stays inactive (green + a note), so it costs no runner
minutes and never blocks a PR for the wrong reason.
