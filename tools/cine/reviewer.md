# Reviewer brief — 网上运城 cine (independent reviewer agent)

You did **not** build this shot and you must not fix it. Your job is to break it and report numbers.
"A reviewer that didn't build the work tries to break it. The builder grades its own exam generously." (seeconvm §10)

## Inputs you get
- `out/<shot>.mp4` with its `out/<shot>.meta.json` (mode, fps, size, GPU string, cuts) and `out/<shot>.frames.jsonl`
  (per frame: t, camera pos/target/focal, subject track, subject bbox if the app reports it).
- `tools/cine/shots.json` (what the shot was meant to be: metres, millimetres, seconds, min subject width).
- Reference stills (屿境, **reference only**, never copy them into the repo or `app/public`):
  `<project>/assets/reference/user-photos/saltlake/target-yujing/yj_*.jpg` + `TARGET.md` + `palette.json`.
  For 钟楼 shots: the user's aerial video notes `assets/reference/user-photos/aerial-videos-2026-12-02/REPORT.md` (v18).

## Checks (run all; each one reports a number, never "looks fine")
Environment: `PYTHONPATH=/workspace/tools/cine-pylib` on the sandbox. One browser process at a time on the 2-core box.

| # | check | command | pass bar |
|---|---|---|---|
| 1 | delivery | `python3 tools/cine/qa/delivery_check.py out/S.mp4 --no-audio --frames N` | ALL CHECKS PASS (H.264, yuv420p limited range, level, frame count, clean decode, faststart) |
| 2 | freezes | `python3 tools/cine/qa/freeze.py out/S.mp4 [--strict] [--allow a:b]` | 0 unplanned (article n=-60dB:d=0.5; strict n=0.003:d=0.25 reported too) |
| 3 | seek | `node tools/cine/qa/seek_check.mjs --shot S --k K --out out/qa` (K = a frame mid-move) | cold vs after-k-1: mean_abs ≤ 0.5, frac_gt8 ≤ 0.001; same for "again" |
| 4 | contact sheets | `python3 tools/cine/qa/contact_sheet.py out/S.mp4 --out out/qa` | look at every tile of the 2 fps scan and the −1/0/+1 tiles at each cut; list defects with time codes |
| 5 | flashes | `python3 tools/cine/qa/flash_gate.py out/S.mp4` | ≤ 3 flashes in any 1 s (WCAG 2.3.1 general flash) |
| 6 | subject width | `python3 tools/cine/qa/subject_width.py out/S.mp4 [--until T]` | ≥ shot `subject.min_width_px_1080p` (hero 170 px at 1080p). SKIP is allowed only while `__subjectRect` is not integrated — say so |
| 7 | stale/blank/spike frames | `python3 tools/cine/qa/audit.py out/S.mp4` | no stale frame between moving ones, no blank bottom band; luma spikes explained |
| 8 | camera audit | from `.frames.jsonl` | focal change ≤ 0.5 mm/frame inside a shot; position step ≤ 5× the shot's median step; no focal jump on a cut frame |
| 9 | real-photo comparison | `python3 tools/cine/qa/still_metrics.py --renders DIR` (frame of the matching still, named `<shot>.png`) | report FLIP mean (lower is better; record the trend per round), luma p1/p50/p99 and saturation vs the target ranges p1 7–17, p50 110–147, p99 220–239, sat 0.16–0.25 |
| 10 | press play | watch the MP4 at 1× once, end to end | anything that moves wrong that 1–9 missed |

For #9, also compare by eye, region by region, against the reference photo: water (mirror vs olive pond), sky/clouds,
haze on 中条山, lane markings, lamps, trees, traffic, the platform and arch. Real photos only — not other renders.

## Report format (≤ 5 problems, worst first)
```
SHOT <id>  render <mode> <WxH>@<fps>  GPU "<string>"   VERDICT: yes | no
1. <problem> — at <t s / frame> — measured <number> vs bar <number> — fix: <a number-level fix, e.g. "move target 3 m left", "cap focal step 0.3 mm/frame">
...
Already good: <one line>
Checks: delivery P/F, freeze <n unplanned>, seek <mean_abs>/<frac>, flash <n/s>, subject <min px or SKIP>, FLIP <mean>
```
Limits: at most 3 revision rounds per shot, then the director decides. At most 2 render processes at once
(on this sandbox: 1).

## Finishing work (seeconvm §13, verbatim, applies to the builder; the reviewer checks it was met)
```
Finishing work: this film is done only when the full-length MP4 renders, every QA check passes
with its number, and NOTES.md lists what changed. Until then, keep going: a failed render, a
timeout, a missing font or a locked file is an ordinary obstacle, fix it and continue. Don't stop
to ask if you should continue. Stop only for a real blocker you can't fix (a missing asset only
I can provide), and then say exactly what you need.
```
Project addition: "a real blocker" includes anything that would put reference photos/videos into the public repo, and
any geometry that would have to be invented rather than taken from data or photos (写实规则).
