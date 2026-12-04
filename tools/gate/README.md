# tools/gate — automated per-street verification gate (gate-1)

Own code, MIT like the repo. Reference photos (豆包, `assets/reference/user-photos/doubao-*`) stay on the local
machine: they are never committed, never uploaded to Actions, never in an artifact.

| step | where | what |
|---|---|---|
| 1 `cams.py` | local | photo list (`doubao-F/F_coords.csv` + each folder's `清单.txt`) + `work/street-pipeline/rows.json` → `cams.json` (ids, `?cam=` strings, flags; no pixels) |
| 2 `.github/workflows/gate.yml` | Actions | renders every `cams.json` camera + `spawn`, on the commit under test (**head**) and on `main` (**base**) in the same run with the same cameras → artifacts `gate-N-head`, `gate-N-base` (frames + `timing.json`) |
| 3 `score.py --run N` | local | downloads both artifacts, LDR-FLIP + luma/sat vs the local photo → `gate.csv` + per-street PASS/FAIL |
| `revert_rate.sh` | local | revert commits / all non-merge commits on main → `notes/dashboard.json` `metrics.revert_rate` |

## Cameras
- Eye level only (机位 航拍/俯瞰/仰拍/夜 skipped), numeric heading required (朝向角, ° from north clockwise).
- **strict**: photo has its own coordinates (GCJ-02 → WGS-84 iterative inverse; WGS-84 kept). **provisional**
  (`--provisional`): no photo coordinates → street OSM centroid from rows.json, flagged `provisional`.
- Position = rendered terrain (`terrain.bin`, same triangle split as `main.js heightAt`) + 1.6 m; target 100 m ahead,
  level; vfov 60. Converted into the 钟楼-local `?cam=` frame (`landmarks.json` zhonglou `rot`).
- As of 2026-12-04 the F list has **0 strict** cameras (F24 has GCJ-02 coords but no heading; F1/F3/F9 have
  inferred headings but no coords) and 2 provisional ones (F3/02, F9/01). Absolute FLIP against a web photo from an
  unknown pose means little; the gate uses only the **head − base** difference at the same pose.

## Rule (per street, all its cameras)
- `dflip = flip(head) − flip(base) ≤ +0.002` (noise band)
- spawn draws (head) `< 450`; first-load city MB at each gate camera (head) `≤ 5.0`
- PASS → block may merge; FAIL → reason in `gate.csv`; NOBASE → base frame missing, re-run, do not merge.

## gate.csv
`street, cam, flip, luma, sat, draws, MB, base_flip, dflip, spawn_draws, flags, verdict` — `luma`/`sat` are
frame − photo mean differences (0–1); `draws`/`MB` at that camera from `timing.json`.

```
python3 tools/gate/cams.py --provisional          # from the repo root; --ref / --rows point at local files
git push origin <branch>                          # gate-* / streets-* run gate.yml (or dispatch it)
python3 tools/gate/score.py --run <RUN_ID> --dir ../work/gate
bash tools/gate/revert_rate.sh origin/main ../notes/dashboard.json
```
