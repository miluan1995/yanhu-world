# Reference photos: where they can come from, and what they can prove

The colour gate compares a render against a **photograph of the real scene**. Until now the only
source of those photographs was the author's own camera, which blocks the whole FLIP/ΔE
attribution table. This note records what the open web actually gives us, measured on
2026-12-09, and what it can and cannot prove.

Nothing here enters the repository as an image: reference pixels stay local (repo rule
`no-reference`). The repo keeps the tools and the numbers.

## 1. The two questions are different

| what the photo shows | what it can prove | what it cannot prove |
|---|---|---|
| the **same place**, a different spot | the real surface colours (ΔE per surface, palette targets), the real street cross-section, lamp/signage heights | FLIP - FLIP needs pixel alignment, so a different camera position makes the metric meaningless |
| the **same camera position** | FLIP against the real frame, and everything above | - |

So a web photo that is *of the right place* already unblocks the **ΔE / colour attribution**
table (the cheapest and highest-information step): the surface names come from the mask, the
colours come from the photo. The **FLIP ≤ 0.30** verification still needs the author's own
same-position frames - and the author has to confirm that, not the tool.

## 2. Sources, measured

| source | key? | result on 2026-12-09 |
|---|---|---|
| **Toutiao** `so.toutiao.com/search` | no | works; the source list sits in the page as JSON (`detail_image_list`, `img_url`). Answers a repeated query with an empty set for a while, then answers it again - one retry after a pause is enough |
| **360 image search** `image.so.com/j` | no | works, but its Chinese matching is token-based and weak: `运城盐湖` → 45 hits, `盐湖观景台` → 2, `盐湖木栈道` → 1. It throttles a datacenter IP (TLS handshake timeouts, empty bodies) |
| **Openverse** `api.openverse.org` | no | works, no throttling seen. Its Chinese index is empty, its English one is not: `yuncheng` alone → 240 hits, `Yuncheng salt lake` → few. Needs **English** queries |
| **Wikimedia Commons** `commons.wikimedia.org/w/api.php` | no | works **only with a descriptive User-Agent** - the default `Python-urllib` UA gets `403 Too Many Reqs`, and so does a shared IP that hammered it. CC-licensed. Its `geosearch` returns **0 files within 10 km of the salt lake**, i.e. no geotagged Commons coverage of the strip |
| **Flickr public feed** | no | works, tag-based, tiny yield |
| Baidu image search | no | `{"antiFlag":1,"message":"Forbid spider access"}` - unusable |
| Sogou images | no | `{"status":1,"info":"forbid"}` - unusable |
| Baidu Baike | no | 403 |
| Bing images | no | the page is served, but the result payload (`murl`) is not in the HTML (JS-rendered) - unusable without a browser |
| Mapillary graph API | yes | HTTP 500 without a token |
| Google Street View | yes | needs a key + billing |

Satellite imagery is a different tool: Esri/Google z19 is the free ceiling (0.244 m/px) and gives
**overhead geometry only** - never a street-level view. See `docs/cross-section-measurement.md`.

**The second channel.** When the image engines throttle, the web search still works. The pages of
the news/government articles about the place (运城市政府, 新华网, 人民网, 光明网, 山西晚报) carry
the photographs, and those pages are not rate-limited. Walking them is what actually produced the
candidates below.

## 3. The camera positions, in real coordinates

`tools/shots/shots.json` stores the gate cameras in world metres; `app/src/map/mapmath.js` has the
world origin (运城钟楼, 110.99099 E / 35.01529 N) and the `ll2xz` transform.
`tools/city/ref_photo_fetch.py --list-shots` prints the table below, and every candidate in the
manifest carries the position it was shot for.

**The lon/lat values below were WRONG and have been corrected - see docs/saltlake-truth.md.**
The `cam=` numbers in tools/shots/shots.json are 钟楼-LOCAL metres with a rotation of 0.3366
rad about the 钟楼 landmark (app/src/main.js:407-415), not world metres. Read as world metres they
put every salt-lake camera up to 1.5 km from where it actually is.

| shot | lon | lat | bearing | vfov | height over the deck |
|---|---|---|---|---|---|
| causeway_noon / causeway_dusk | 111.00787 | 34.99933 | 148.4° | 46.0° | 87 m |
| platform_noon / platform_haze_noon | 111.01298 | 34.99128 | 355.1° | 41.7° | 28 m |
| aerial_noon / aerial_haze_noon | 111.01125 | 34.98867 | 19.9° | 35.3° | 173 m |
| junction_noon / junction_haze_noon | 111.01444 | 34.99146 | 310.6° | 46.0° | 91 m |
| eye_noon | 111.01647 | 34.98794 | 328.8° | 20.4° | 2 m |
| street_noon | 110.99509 | 35.02204 | 47.9° | 60.0° | (city) |
| temple_noon | 111.00015 | 35.00763 | 319.0° | 50.0° | (city) |
| citywide_noon | 110.97521 | 35.08237 | 160.7° | 50.0° | (city) |

`tools/city/saltlake_truth.py` prints this table and does the transform; use it instead of a
hand conversion.

## 4. The screener

`tools/cine/qa/viewpoint_match.py` scores a candidate photo against the shot's baseline render
(`tools/cine/baselines/<shot>.png`) and reports the components separately, so a borderline case
can be read instead of trusted:

* **ORB + BFMatcher + RANSAC** inliers - the strongest cue: the same railing, lamp posts and ridge
  line in both frames;
* **column energy profile** NCC - the rhythm of vertical structures;
* **row energy profile** NCC - where the horizon and roof lines sit;
* **16×16 spatial histogram** correlation - the tonal split (sky / land / water);
* **sky fraction** difference - a blue-hour photo against a noon gate is disqualified here.

The verdict is a shortlist, not a verdict: `likely_same_viewpoint` needs ≥ 12 RANSAC inliers.
Candidates that are not photographs at all (QR codes, ad banners, logos) are dropped first.

## 4b. What the first harvest actually returned (2026-12-09)

| what | number |
|---|---|
| shots manifest rows | 111 (97 photos scored) |
| shots with candidates | aerial 21, causeway_dusk 24, eye 16, platform 14, street 8, temple 8, junction 6, citywide 8 |
| shots with **no** candidate | causeway_noon, platform_haze_noon, aerial_haze_noon, junction_haze_noon - the haze twins share the camera of their noon twin, so the same photos serve both |
| named streets so far | 28 photos over 4 names (红旗西街 10, 解放路 10, 人民南路 5, 中银南路 3) |
| **likely_same_viewpoint** | **0 of 97** (threshold 12 ORB+RANSAC inliers; the best candidate had 7) |
| score range | 0.29 - 0.48, all of them in the "same place, other spot" class |

**The screener's ranking is not a viewpoint test, and this harvest proved it.** The top-ranked
causeway_dusk candidate (0.359) is a photograph of a *different* salt lake at sunset - it wins on
the histogram and the sky fraction. The photograph that really is the 盐湖栈道 at dusk ranked #3.
Tone dominates the score whenever ORB finds no geometry, which is why the verdict now separates
"same_place_other_spot" from "possible_same_viewpoint", and why the contact sheet (the author's
real instrument) is produced next to the score.

What the harvest *did* find, and it is worth having:

* real aerial photographs of 运城盐湖 - the red/white evaporation ponds (盐池) of the actual salt
  works, which our aerial_noon render does not look like at all;
* the new 盐湖观景台 - a wooden deck over the water, against our circular white platform;
* the 观光木栈道 at dusk, with the causeway running into the sun.

Those are colour and form evidence for the same place, which is exactly what the ΔE / palette
attribution needs. They are not FLIP references.

## 5. How to use it

```
python3 tools/city/ref_photo_fetch.py --shots --dir /workspace/refphotos      # candidates + manifest
python3 tools/city/ref_photo_fetch.py --streets --limit-streets 45 --dir /workspace/refphotos
python3 tools/cine/qa/viewpoint_match.py --all --manifest /workspace/refphotos/shots/manifest.json \
    --dir /workspace/refphotos/shots --out /workspace/vp.json --md /workspace/vp.md \
    --sheet-dir /workspace/refphotos/sheets
```

Then the author looks at the contact sheets and says yes or no. Only the yes-list may be used
as a FLIP reference; the rest may be used as *same-place* colour evidence.

## 6. What still needs the author

* the **same-position frames** for the FLIP number itself (8 gate shots);
* the sign-off on which web photos are admissible (the tool ranks, the author decides);
* the street-level corpus for the facades that no web photo covers: shopfronts, signage, window
  grids - those are what the AI textures stand in for now.
