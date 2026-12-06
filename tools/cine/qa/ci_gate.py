#!/usr/bin/env python3
"""ci_gate.py — repo-internal render-to-render gate (T1).

Compares a candidate render set against a committed baseline render set, shot by shot,
and fails when any shot moves beyond the measured noise band. Unlike the reference-photo
gate (still_metrics.py, which needs the local photo corpus), this compares renders of the
repo's own code, so it can run in CI without any reference imagery in the repository.

Numbers:
  flip_delta   LDR-FLIP between baseline and candidate (NVlabs/flip, vendored under
               qa/third_party/flip) — the same metric the reference gate uses
  luma_delta   |p50(luma) candidate - baseline| in 0..255
  sat_delta    |mean saturation candidate - baseline|

Pass band: default dFLIP 0.015 (ci-gate-on, 2026-12-07) - wide enough for the moving content of the
dusk/temple shots on SwiftShader; static noon shots re-render at ~0.0015, so per-shot bands in
bands.json ({shot: band}, written later by measure_bands.py) can tighten it. Keys starting with '_'
in bands.json are ignored.
--stats-report-only: luma/sat deltas are reported but do not fail the gate (the CI default).

usage: python3 tools/cine/qa/ci_gate.py --baseline DIR --candidate DIR
          [--shots a,b] [--band 0.015] [--luma-band 2.0] [--sat-band 0.01] [--ppd 67]
          [--bands bands.json] [--stats-report-only]
          [--summary out.md] [--allow-new] [--json out.json]

Prints one JSON line per shot plus a summary line; exit code 1 if the gate fails.
"""
import argparse, glob, json, os, sys
import _common  # noqa: F401  (sets the library path)
import numpy as np
from PIL import Image

sys.path.insert(0, os.path.join(_common.HERE, "third_party", "flip"))
import flip_api as FLIP  # noqa: E402

Y = np.array([0.2126, 0.7152, 0.0722], np.float32)


def load(path, size=None):
    """HWC uint8 -> CxHxW float32 in 0..1, the layout FLIP expects (still_metrics.py)."""
    im = Image.open(path).convert("RGB")
    if size and im.size != size:
        im = im.resize(size, Image.LANCZOS)
    a8 = np.asarray(im)
    return (a8.astype(np.float32) / 255.0).transpose(2, 0, 1)


def load_raw(path, size=None):
    im = Image.open(path).convert("RGB")
    if size and im.size != size:
        im = im.resize(size, Image.LANCZOS)
    return np.asarray(im)


def stats(a8):
    a = a8.astype(np.float64) / 255.0
    luma = a @ Y
    mx, mn = a.max(axis=2), a.min(axis=2)
    sat = np.where(mx > 0, (mx - mn) / np.maximum(mx, 1e-6), 0)
    # luma in 0..255 (same units as still_metrics.py region_stats), saturation in 0..1
    return {"p1": float(np.percentile(luma, 1)) * 255, "p50": float(np.percentile(luma, 50)) * 255,
            "p99": float(np.percentile(luma, 99)) * 255, "sat": float(sat.mean())}


def find(d, shot):
    for ext in ("png", "jpg", "jpeg"):
        p = os.path.join(d, shot + "." + ext)
        if os.path.exists(p):
            return p
    return None


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--baseline", required=True)
    ap.add_argument("--candidate", required=True)
    ap.add_argument("--shots", default="")
    ap.add_argument("--band", type=float, default=0.015)
    ap.add_argument("--luma-band", type=float, default=2.0)
    ap.add_argument("--sat-band", type=float, default=0.01)
    ap.add_argument("--ppd", type=float, default=67.0)
    ap.add_argument("--summary", default="")
    ap.add_argument("--json", default="")
    ap.add_argument("--allow-new", action="store_true")
    ap.add_argument("--bands", default="", help="JSON {shot: flip_band} - per-shot noise bands")
    ap.add_argument("--require-baseline", action="store_true",
                    help="fail instead of staying inactive when no baselines exist")
    ap.add_argument("--stats-report-only", action="store_true",
                    help="luma/sat deltas are reported but do not fail a shot (only dFLIP gates)")
    x = ap.parse_args()

    # no baselines yet (fresh checkout / before the first refresh): the gate is inactive, not red
    have = glob.glob(os.path.join(x.baseline, "*.png")) + glob.glob(os.path.join(x.baseline, "*.jpg"))
    if not have and not x.require_baseline:
        print(json.dumps({"status": "no-baseline", "pass": True,
                          "note": "no baseline renders in %s - gate inactive (run tools/cine/baselines/refresh.sh)" % x.baseline}))
        return 0
    bands = {}
    if x.bands and os.path.exists(x.bands):
        bands = {k: float(v) for k, v in json.load(open(x.bands)).items() if not k.startswith("_")}
    shots = [s for s in x.shots.split(",") if s] or sorted(
        os.path.splitext(os.path.basename(p))[0] for p in glob.glob(os.path.join(x.baseline, "*.png")))
    rows, failed, missing = [], 0, []
    for s in shots:
        bp, cp = find(x.baseline, s), find(x.candidate, s)
        if not bp or not cp:
            missing.append(s)
            rows.append({"shot": s, "status": "missing", "baseline": bool(bp), "candidate": bool(cp),
                          "pass": x.allow_new})
            if not x.allow_new:
                failed += 1
            print(json.dumps(rows[-1]), flush=True)
            continue
        A8, B8 = load_raw(bp), load_raw(cp)
        if A8.shape != B8.shape:
            rows.append({"shot": s, "status": "size-mismatch", "baseline": list(A8.shape),
                          "candidate": list(B8.shape), "pass": False})
            failed += 1
            print(json.dumps(rows[-1]), flush=True)
            continue
        A = (A8.astype(np.float32) / 255.0).transpose(2, 0, 1)
        B = (B8.astype(np.float32) / 255.0).transpose(2, 0, 1)
        err = FLIP.compute_ldrflip(A, B, x.ppd)[0]
        sa, sb = stats(A8), stats(B8)
        fd = float(err.mean())
        ld = abs(sb["p50"] - sa["p50"])
        sd = abs(sb["sat"] - sa["sat"])
        band = float(bands.get(s, x.band))   # per-shot noise band (cars/people/night lights are not deterministic)
        flip_ok, luma_ok, sat_ok = fd <= band, ld <= x.luma_band, sd <= x.sat_band
        ok = flip_ok and (x.stats_report_only or (luma_ok and sat_ok))
        if not ok:
            failed += 1
        row = {"shot": s, "status": "ok", "flip_delta": round(fd, 5),
               "flip_median": round(float(np.median(err)), 5),
               "flip_p95": round(float(np.percentile(err, 95)), 5),
               "luma_p50_base": round(sa["p50"], 2), "luma_p50_cand": round(sb["p50"], 2),
               "luma_delta": round(ld, 3),
               "sat_base": round(sa["sat"], 4), "sat_cand": round(sb["sat"], 4),
               "sat_delta": round(sd, 4),
               "band": band, "flip_ok": flip_ok, "luma_ok": luma_ok, "sat_ok": sat_ok, "pass": ok}
        rows.append(row)
        print(json.dumps(row), flush=True)

    summary = {"shots": len(shots), "failed": failed, "missing": missing, "band": x.band, "bands": bands,
               "luma_band": x.luma_band, "sat_band": x.sat_band, "stats_report_only": x.stats_report_only,
               "flip_deltas": {r["shot"]: r.get("flip_delta") for r in rows if "flip_delta" in r},
               "pass": failed == 0}
    print(json.dumps({"summary": summary}), flush=True)
    if x.json:
        with open(x.json, "w") as f:
            json.dump({"rows": rows, "summary": summary}, f, indent=1)
    if x.summary:
        lines = ["| shot | dFLIP / band | dluma p50 | dsat | verdict |", "|---|---|---|---|---|"]
        for r in rows:
            if r.get("status") != "ok":
                lines.append("| %s | - | - | - | %s |" % (r["shot"], r["status"].upper()))
            else:
                lines.append("| %s | %.5f / %.3f | %.2f%s | %.4f%s | %s |" %
                             (r["shot"], r["flip_delta"], r["band"], r["luma_delta"], "" if r["luma_ok"] else " (!)",
                              r["sat_delta"], "" if r["sat_ok"] else " (!)",
                              "PASS" if r["pass"] else "**FAIL**"))
        lines.append("")
        lines.append("band: dFLIP <= %s (per-shot overrides in bands.json), dluma p50 <= %s, dsat <= %s%s - %d/%d shots failed" %
                     (x.band, x.luma_band, x.sat_band, " (luma/sat report-only, (!) = over)" if x.stats_report_only else "",
                      failed, len(shots)))
        with open(x.summary, "w") as f:
            f.write(chr(10).join(lines) + chr(10))
    return 0 if failed == 0 else 1

if __name__ == "__main__":
    sys.exit(main())
