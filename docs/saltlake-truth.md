# The salt-lake strip against the satellite: the cameras are right, the section is not

Measured 2026-12-10, against Esri World Imagery z19 (0.244 m/px at 35 N). Imagery is a local
reference only; no pixels enter the repo.

## 1. The camera numbers in tools/shots/shots.json are NOT world metres

app/src/main.js:407 says so, and it matters:

    // photo / review camera: ?cam=lx,ly,lz,tx,ty,tz,vfov in 钟楼-local metres
    // (x  perpendicular to 盬街, z = south along 盬街, y up)

and main.js:415 applies the landmark rotation:

    const L = landmarks.find(l => l.kind === 'zhonglou'), c = Math.cos(L.rot), s = Math.sin(L.rot);
    const w = (x, y, z) => new THREE.Vector3(L.x + x*c + z*s, L.y + y, L.z - x*s + z*c);

with L = the 钟楼 landmark from app/public/data/landmarks.json: x 0, y 0, z 0, **rot 0.3366 rad
(19.29 deg)**. So

    worldX = x*0.94385 + z*0.33031
    worldZ = -x*0.33031 + z*0.94385

Treating the `cam=` numbers as world metres puts the cameras up to 1.5 km from where they
actually are - which is how an earlier version of this note concluded that the strip was in the
wrong place. It is not. The corrected table:

| shot | local (x,y,z) | world (x,y,z) | lon | lat | bearing | vfov | height over the deck |
|---|---|---|---|---|---|---|---|
| causeway_noon / _dusk | 868.0, 45.8, 2179.2 | 1539.0, 45.8, 1770.2 | 111.00787 | 34.99933 | 148.4° | 46.0° | 87 m |
| platform_noon / _haze | 1012.7, -12.9, 3176.4 | 2005.0, -12.9, 2663.7 | 111.01298 | 34.99128 | 355.1° | 41.7° | 28 m |
| aerial_noon / _haze | 768.1, 132.3, 3397.4 | 1847.1, 132.3, 2953.1 | 111.01125 | 34.98867 | 19.9° | 35.3° | 173 m |
| junction_noon / _haze | 1144.6, 50.2, 3202.0 | 2137.9, 50.2, 2644.3 | 111.01444 | 34.99146 | 310.6° | 46.0° | 91 m |
| eye_noon | 1190.4, -39.5, 3631.7 | 2323.1, -39.5, 3034.7 | 111.01647 | 34.98794 | 328.8° | 20.4° | 2 m |
| street_noon | 600.0, 9.0, -583.0 | 373.8, 9.0, -748.5 | 110.99509 | 35.02204 | 47.9° | 60.0° | (city) |
| temple_noon | 507.4, 14.0, 1078.1 | 835.0, 14.0, 850.0 | 111.00015 | 35.00763 | 319.0° | 50.0° | (city) |
| citywide_noon | 1100.0, 700.0, -7500.0 | -1438.8, 700.0, -7442.4 | 110.97521 | 35.08237 | 160.7° | 50.0° | (city) |

`tools/city/saltlake_truth.py` does this transform and the satellite measurement; it is the
tool to use from now on, not a hand conversion.

## 2. The strip IS on the real cross-lake causeway

With the corrected position, the Esri z19 crop at the causeway camera (111.00787, 34.99933)
shows a real causeway running NNW-SSE, and **the camera marker sits exactly on its double
yellow centre line**. The modelled centreline, the modelled camera and the real road agree.

That is the good news, and it was worth checking: the strip was traced from Esri imagery
(app/public/data/saltlake/meta.json: "pond/dyke outlines: own trace (vectors only) on Esri
World Imagery 2024-04-09 reference"), and the causeway sits on it.

## 3. The cross-section does not agree

| | model (causeway.json) | reality (z19 + the 2024 drone clip) |
|---|---|---|
| lanes | **6 + 6 = 12** ("6+6 lanes, no median") | **4 (2+2)**, double yellow centre line, white edge lines |
| carriageway | 24.0 m | ~14-17 m |
| median | none | none in the imagery; a **wide planted median** in the 2024 clip - the median was added after the satellite date |
| green belts | 2 x 6 m, each with 2 tree rows | a grass belt on each side, ~4-6 m, with trees |
| walks | 2 x 4 m | a **separated pale path** on the west side with a railing, ~4 m |
| total width | **50.0 m** | ~30 m of built band (asphalt + path + belts) |
| west edge | riprap slope 1:1.5 | a white concrete/riprap edge into the water |
| east edge | vertical wall | grass belt, then a second dike, then water |

So the modelled road is **about 1.7x too wide and carries three times the lanes**. The extra
width is why our render reads as a motorway crossing the lake rather than the 运城 跨湖大道.

## 4. The water is dark green at noon, a mirror only at a low sun

The satellite at the same crop is **dark green water**, not blue. The "天空之镜" mirror (the
Douyin clip) is a **late-afternoon drone** shot - a grazing sun angle turns the lake into a sky
mirror. Our noon renders paint the mirror state all day, which is the water colour error
measured in docs/real-vs-render.md (20-23 dE00 on the lake shots).

## 5. What this changes in the plan

1. **the camera solve is done for the causeway** - the marker lands on the real centre line, so
   the framing (87 m over the deck, looking SSE along the road) is defensible. The remaining FLIP
   error on that shot is material and section, not camera.
2. **fix the section first**: 12 lanes -> 4 lanes, 24 m carriageway -> ~15 m, drop the second
   green belt, keep one separated path on the west, total ~50 m -> ~30 m. That is a data change
   in app/public/data/saltlake/causeway.json (width, section, walk/belt), not a code change.
3. **fix the water material for noon**: dark green shallow water with a salt crust, and keep the
   sky mirror for the low-sun shots only (causeway_dusk).
4. the median question (none in the imagery, planted median in the 2024 clip) needs the clip
   date confirmed against the imagery date before it is written into the section.

## 6. Corrections to earlier notes

- docs/reference-photo-sourcing.md carries a camera table computed with the `cam=` numbers
  treated as world metres. **Those lon/lat values are wrong** (up to 1.5 km off) and are fixed by
  the table above.
- docs/real-vs-render.md 4c concluded from the wrong camera positions that the strip was
  "placed where there is nothing". The strip is on the real causeway; the wrong part was the
  coordinate conversion. Section 7 below re-measures all five salt-lake cameras.

## 7. The other four gate cameras, re-measured at the corrected positions

Same method: Esri z19, 250 m crop, camera marked, view cone drawn. The crops are local reference
material (they are not committed).

| shot | lon, lat | what the camera is actually on | radial profile along the view (class runs) |
|---|---|---|---|
| causeway_noon | 111.00787, 34.99933 | the double-yellow centre line of the real causeway | grey (paved) from 0 m to 300 m, broken by tree-shadow stripes |
| eye_noon | 111.01647, 34.98794 | a dike with salt-pan crust on one side, dark green lake on the other | grey 0-200 m (the dike), green beyond 205 m |
| junction_noon | 111.01444, 34.99146 | the dike/road junction, with a built node (turnaround, parking, monument) at the north end; the view looks over the salt pans | grey 0-60 m (the road), then salt-pan crust and pale margins |
| platform_noon | 111.01298, 34.99128 | the dike edge with a car park and a curved access road on the west side; the view looks north over open water | green 0-70 m (the salt pans on the left), then grey 75-205 m (the dike road) |
| aerial_noon | 111.01125, 34.98867 | the salt-pan crust itself - mottled white-green, no pond grid, no road | green/mottled the whole way |

Three things this changes:

1. **the cameras are on real features.** The causeway camera lands on the road's centre line; the
   eye and platform cameras land on the dike itself; the junction camera lands on a real junction
   with a real built node at its north end. The scene layout is not invented.
2. **the surface at the aerial camera is salt-pan crust**, so the "the aerial must become a grid of
   evaporation ponds" reading is wrong in detail - it is a mottled crust, not a tidy multi-coloured
   grid (that grid belongs to the north works near the city) - but "the aerial must not be a smooth
   mirror sheet" is right.
3. **the platform is not alone.** There is a car park and a curved access road at the west side of
   the platform node, and the junction node has a turnaround, parking and a monument. Our scene has
   none of that, and it is the kind of thing that shows up as a shape error, not a colour error.

## 8. The real content, from official sources (2026-12-11)

The satellite gives the ground plan; the *content* of what stands on it comes from the city's own
documents and reporting.  These are the numbers to build against, and each one contradicts
something in the model today.

### 8.1 The 跨湖大道 cross-section, from the construction approval

《关于跨湖大道复铺工程初步设计的批复》(运城市住建局, 2022, cited on the city government portal):

* length **5800 m**, from 池神庙盐化铁路 (north) to 凤凰谷景区大门 (south);
* 池神庙盐化铁路 → 运城南高速口: **5200 m long, 45 m wide**;
* 运城南高速口 → 凤凰谷景区大门: **600 m long, 24-30 m wide**;
* scope: 路基路面、排水、交通.

And the maintenance responsibility scheme for the lake reserve (市城市管理局) names what the road
carries: 道路及**东西两侧人行道**、**绿化隔离带**、**西侧绿化带至水面的边坡**、沿线**盐湖观景平台**.

So the real cross-section is: carriageway + walkway on each side + a planted isolation belt on
each side + a slope down to the water on the west, with viewing platforms along it.  **45 m is the
official width of most of it, 24-30 m the width of the southern 600 m.**  Our model says 50 m
everywhere with 12 lanes; the satellite at the gate camera reads a ~30 m built band with 4 lanes.

### 8.2 The 观景台 is not a white disc - it is 006号灯杆

The city's own reporting on the 盐湖006号灯杆 viewing platform (upgrade 2026-05-09 to 05-20,
主体完成 05-21):

* the old flower planters were rebuilt into a **5-step viewing platform, about 30 m long and 2.7 m
  wide**;
* **7 colours of antique-style brick** (仿古砖) on both sides of the platform, symbolising the
  seven colours of the salt pan, laid as **wavy coloured decking** (波纹的彩色台面);
* 砂基/沙棘透水砖 - permeable brick, so it does not get wet in rain or freeze in snow;
* built **along the slope** (依坡势修建了五个观景平台), and the portal itself tells visitors
  "去盐池，一定要记得6号灯杆拍照机位最佳" - the lamp pole *is* the photo spot.

Our `platform_noon` renders a circular white platform on open water.  The real thing is a 30 m
long, five-tier, seven-colour walkway with a lamp pole beside it, on a slope, at the end of a
road that carries walkways and green belts on both sides.

### 8.3 The lake island and the park

* 22号堤埝 carries the **亲水观光木栈道** (the waterfront boardwalk) - the timber deck with a
  balustrade that the Douyin clip shows from the air;
* the 盐湖景区 landmarks that visitors photograph: the **盐精灵雕塑** (white salt sculpture, the
  first thing at the entrance), the **彩虹石堆** (a pile of coloured stones), the **特色盐雕**
  (salt carvings, "白如玉，亮如晶"), the 盐精灵观光小火车, boats and a balloon over the pans;
* the summer colours come from the algae and brine in the pans, which is why the pans read as a
  colour grid in summer and as mottled crust from the air.

### 8.4 What this changes in the change list

| model today | real | kind of fix |
|---|---|---|
| 12 lanes, 50 m total | 4 lanes on the 24-30 m segment, 45 m further north (official) | data (`causeway.json`) |
| green median strip, no walkways | walkway + planted isolation belt each side, west slope to the water | data + shader |
| circular white platform | 30 m x 2.7 m five-tier platform, seven-colour wavy decking, lamp pole, on a slope | data + asset |
| round lake island | crescent stone plaza with balustrade, lawn insets, salt sculptures, rainbow stones | asset |
| noon = mirror water | dark green shallow water at noon; mirror only at a grazing sun | material |
