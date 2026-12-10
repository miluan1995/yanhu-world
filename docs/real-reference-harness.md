# The real-reference harness: which shot is this photo, and a blind test station

Two tools, added because the north-star gate has three pillars and the repo could only read one of
them: FLIP <= .30 needs a frame from the *same* viewpoint, the palette dE band needs the same
*place*, and a **blind test** needs a human - and none of the three had a tool.

## 1. `tools/cine/qa/shot_id.py` - a photo tells you which shot it is

The old screener (`viewpoint_match.py`) ranked candidates against one baseline at a time.  This
one answers the question you actually have: **which of the 12 gate shots is this photo of, and
how far is it from that shot's render?**

* SIFT + BFMatcher (ratio 0.75) against every committed baseline;
* the transform is restricted to a **similarity** (scale + rotation + translation) - what a photo of
  the same viewpoint may differ by;
* **coverage check**: the inliers must span the frame, not cluster in one spot;
* mirroring is detected by matching the flipped image too;
* the photo is warped into the baseline and compared with the vendored NVIDIA FLIP metric
  (`tools/cine/qa/third_party/flip`), masked to the overlap - a number in the gate's own metric;
* silhouette checks that survive a viewpoint change: sky fraction, column energy, 16x16 joint grey
  histogram.

### The false positive this tool had to learn

The first version allowed a full projective homography and scored the Douyin clip's drone frames
**60 "inliers"** against `causeway_dusk`.  The overlay showed why: a road that recedes to a
vanishing point matches under *any* projective warp, and the warp it found was a radial fan - the
drone shot is not the ground-level gate shot.  With the similarity model the same frames drop to
14 inliers with a coverage of 0.03 (they cluster in the vanishing point) and the verdict falls
back to "same place, other spot".  Both numbers are reported per candidate, so the projective
count stays visible as the false-positive check.

`--selftest` covers it: a synthetic pair of road grids with different vanishing points is
projectively related but not similar, and must not be scored as the same viewpoint.

## 2. `tools/cine/qa/blind_test.py` - the missing third pillar

A blind test does not need the same viewpoint; it needs the same place and an honest verdict.
The station:

* pairs each shot's committed baseline with a photograph of the real place, **shuffled per pair**,
  with no labels on the page;
* serves it on localhost; the author clicks A / B / tie (keyboard: left / right / T);
* writes every click to a JSONL ledger with the pair id, the side that held the render and the
  time;
* prints a summary per shot: how often the real photograph won.

The result is the only part of the gate that no metric can fake, and it is the part that tells us
whether the numbers are lying.

## 3. How they are used together

    # 1. harvest candidates (photos, video frames)
    python3 tools/city/ref_photo_fetch.py --shots all
    python3 tools/cine/qa/shot_id.py --video clip.mp4 --fps 1 --out frames.json
    python3 tools/cine/qa/shot_id.py --dir /workspace/refphotos/shots/photos \
        --manifest /workspace/refphotos/shots/manifest.csv --out photos.json

    # 2. hand the best pairs to the author, blind
    python3 tools/cine/qa/blind_test.py --build --session /workspace/ledger/blind_session.json
    python3 tools/cine/qa/blind_test.py --serve --session /workspace/ledger/blind_session.json

    # 3. read the verdict
    #    /workspace/ledger/blind_ledger.jsonl  -> per shot: real_wins / ties

Reference photographs and video frames stay local: the session file holds paths, never pixels.

## 4. What the sources actually gave (2026-12-11)

* **YouTube** answers the search (393 video ids for 运城盐湖) but refuses the download from a
  datacenter IP ("Sign in to confirm you're not a bot") - it needs cookies.
* **Douyin** works through a real browser session (load the page in Chromium, read
  `<video>.currentSrc`, fetch the mp4 with the session's cookies + Referer); topic pages carry
  many related video ids in their markup, the search page is JS-only and yields none.
* **Openverse** answers with English queries only; **Wikimedia Commons** has no geotagged coverage
  within 10 km of the salt lake and throttles shared IPs; **Baidu image** returns an empty
  antiFlag stub; **Bing images/videos** return markup this machine cannot parse into media URLs.
* The 12 gate shots still have **no same-viewpoint frame** from the open web.  The two Douyin
  clips in hand are same-place evidence (the 跨湖大道 from the air, the 湖心岛 plaza), which is
  what the geometry and the palette need - and they are exactly what `shot_id.py` now measures
  instead of guessing.
