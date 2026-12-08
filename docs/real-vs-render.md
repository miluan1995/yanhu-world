# Real photos vs our render: the first measured comparison

The gate shots need a photograph of the real scene. A same-position frame does not exist on the
open web (see `docs/reference-photo-sourcing.md`), but **same-place photos do**, and they are
enough to answer the question the colour gate cares about: how far is our colour from the real
colour, region by region.

This note records the first such comparison (2026-12-09), the numbers, and what the photos say
about the geometry we are getting wrong.

## Method

`tools/cine/qa/place_colour.py` compares a photo of the place with our render over normalised
rectangles. The photo box and the render box can be different (the photo is from another spot),
and the mask is optional:

- **band comparison** (this note): three horizontal bands - top / middle / bottom - in both
  images. It is a tone profile, not a semantic region, so it is comparable across shots but does
  not name a surface.
- **region comparison**: named rectangles, each with its own photo box and render box, so the
  same scene element is compared on both sides. With `--matid --legend` the tool also lists the
  surfaces our render puts in that rectangle and the dE00 of each against the photo.

Our render is the committed baseline (`tools/cine/baselines/<shot>.png`); the photos are the
harvested candidates (local only, never in the repo).

## The numbers

| shot | band | real photo | our render | dE00 | subject ok? | photo |
|---|---|---|---|---|---|---|
| causeway_noon | top | #92dcf5 | #9fb9cf | 12.1 | yes | 运城新闻网 栈道 |
| causeway_noon | mid | #adbcce | #8f9eac | 8.9 | yes | ” |
| causeway_noon | bottom | #b5a598 | #667b89 | 24.3 | yes | ” |
| platform_noon | top | #d5dbe8 | #a9becd | 9.7 | partly | 盐池航拍 |
| platform_noon | mid | #aba08c | #9da7b0 | 15.4 | partly | ” |
| platform_noon | bottom | #966742 | #848a8d | 24.5 | partly | ” |
| aerial_noon | top | #9c9784 | #91a0a9 | 15.0 | yes | 新华网 盐池 |
| aerial_noon | mid | #877261 | #7a8b90 | 19.8 | yes | ” |
| aerial_noon | bottom | #85845a | #314149 | **32.9** | yes | ” |
| junction_noon | top | #eef3fd | #a1acb8 | 17.6 | yes | 运城市政府 跨湖大道 |
| junction_noon | mid | #778b5f | #697375 | 19.6 | yes | ” |
| junction_noon | bottom | #657940 | #6f7b66 | 10.5 | yes | ” |
| eye_noon | top | #6a96c2 | #9ab2c8 | 11.0 | yes | 盐湖景区 |
| eye_noon | mid | #9cb3c4 | #899799 | 10.6 | yes | ” |
| eye_noon | bottom | #a2946d | #75797c | 20.2 | yes | ” |
| street_noon | top | #364319 | #475257 | 21.4 | partly | 沿湖路（同类街道） |
| street_noon | mid | #3c4c56 | #4d4f53 | 6.4 | partly | ” |
| street_noon | bottom | #605b5d | #a99e8e | **27.5** | partly | ” |
| temple_noon | top | #7fb2dd | #7ca4c5 | 10.5 | yes | Wikimedia 州城钟鼓楼 |
| temple_noon | mid | #6d573d | #6f7170 | 16.6 | yes | ” |
| temple_noon | bottom | #82735e | #a89d8d | 14.9 | yes | ” |
| citywide_noon | top | #cfdae4 | #5b95be | **23.8** | yes | 凤凰网 城市 |
| citywide_noon | mid | #abbbc4 | #838f95 | 13.2 | yes | ” |
| citywide_noon | bottom | #d1d0d2 | #998f7a | 21.1 | yes | ” |
| causeway_dusk | top | #1c344b | #967766 | **36.5** | **no** | 另一个盐湖（弃用） |
| causeway_dusk | mid | #42362f | #a7927a | 35.5 | **no** | ” |
| causeway_dusk | bottom | #0e1c21 | #303a40 | 9.9 | **no** | ” |

| shot | mean dE00 (3 bands) | worst band |
|---|---|---|
| eye_noon | 13.9 | 20.2 |
| causeway_noon | 15.1 | 24.3 |
| junction_noon | 15.9 | 19.6 |
| platform_noon | 16.5 | 24.5 |
| temple_noon | 16.6 | 18.4 |
| street_noon | 18.5 | 27.5 |
| citywide_noon | 19.4 | 23.8 |
| aerial_noon | 22.6 | 32.9 |
| causeway_dusk | 27.3 | 36.5 (photo is the wrong lake - the row is dropped) |

The **semantic** version, on the causeway (photo = the 观光木栈道 with the round pavilion,
daylight; render = `tools/cine/baselines/causeway_noon.png` + its material-id pass):

| region | photo median | our render there | dE00 | closest surface of ours | dE00 |
|---|---|---|---|---|---|
| sky | #94bef4 | #a3bacf | 8.1 | mat:SkyShader | 7.7 |
| water | #b3bec8 | #6b8191 | **20.0** | sl-mist | 20.0 |
| structure | #869490 | #626564 | 18.3 | sl-terrain | 8.2 |
| far shore | #6e7f91 | #587579 | 10.8 | mat:SkyShader | 8.2 |

The sky is the one thing we get close (7.7-8.1). **The water is 20 dE away**: the real shallow
lake is a light grey-green with salt crust, ours is a dark blue mirror.

## What the photos say about the geometry

These are not colour nits; they are form errors that FLIP punishes harder:

1. **运城盐湖 is a salt works, not a lake.** The aerials (新华网, 运城新闻网) show a grid of
   evaporation ponds: white crust, olive, brick red, orange, dark maroon, teal. Our `aerial_noon`
   renders one smooth blue-white sheet of water with a road across it - the bottom band is 32.9 dE
   away because there is no pond grid at all.
2. **The 跨湖大道 has a yellow central barrier, two rows of mature trees and brown timber lamp
   posts with the 盐湖景区 banner drums.** Our causeway render has a bare carriageway and a green
   median strip.
3. **The 观景台 is a wooden boardwalk ending in a round thatched-roof pavilion on a circular
   deck.** Ours is a circular white platform. (Photo: 运城新闻网, 盐湖木栈道.)
4. **运城钟楼 is a whitewashed brick drum-tower base with an arched passage through it, a white
   stone balustrade, and a red-painted multi-eave timber tower with grey tiles** - flanked by old
   mud-brick shop houses with tile eaves and red lanterns (盬街). Ours is a grey wall with a
   green-glazed gate tower and modern blocks around it. (Photo: Wikimedia Commons, 州城钟鼓楼,
   CC-licensed, 4608x3456.)
5. **The lakeside street paving is a coloured mosaic** (blue/green/yellow/red tile bands) with
   granite tree pits, stone benches and a kerb-separated cycle lane. Our street paving is flat
   grey; the bottom band is 27.5 dE away.

## What to change first (ordered by expected FLIP impact)

1. the salt works geometry + pond colours for the aerial shots - it is both the largest dE and
   the largest shape error;
2. the water material for the lake shots (opaque teal/green shallow water with salt crust, not a
   mirror) - 20 dE on the causeway;
3. the 钟楼 / 鼓楼 model: brick base with an arch, red timber tower, grey tiles;
4. the 跨湖大道 street section: yellow median barrier, tree rows, timber lamp posts;
5. the 沿湖路 paving mosaic and street furniture.

## Caveats

- The photos are of the **same place, not the same spot**. The band comparison is a tone profile;
  only the named-region comparison names a surface, and even there the boxes are chosen by eye.
- FLIP itself still needs a same-position frame from the author's camera.
- `causeway_dusk` and the old `temple_noon` harvest are dropped: the first is a different salt
  lake at sunset, the second was 解州关帝庙 - a different building. The temple shot frames 钟楼,
  and the Commons file is the right subject.
