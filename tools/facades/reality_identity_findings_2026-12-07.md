# Building identity review — 2026-12-07

Scope: B02293, B05534, B06475. This is an evidence ledger, not an authorization to alter building classes. No classification changes are made.

## B02293 — likely within the former Yuncheng Salt Chemical No. 4 Plant industrial-heritage site

- Model center (project local X/Z): x=1634.51 m, z=18.32 m; converted WGS84: 111.008918, 35.015125.
- OSM evidence: node/13476366218 named “四厂”, 8.5 m from the building footprint. It does not intersect the footprint. This is a strong site-context clue, not a building-identity match.
- Public reporting identifies the former Yuncheng Salt Chemical Yuanmingfen Branch (commonly called Salt Chemical No. 4 Plant) as an industrial site established in the 1960s, with sodium sulfate as its main product. The 52.7-mu former plant and railway siding were subject to remediation and adaptive reuse. Reported retained features include a desulfurization tower, operating platform, freight platform and some factory buildings; old workshops were reused for cultural/tourism functions.
- Sources:
  - https://www.hexinggc.com/zaishengdongtai/595.html
  - https://www.yunchengdaily.cn/content/2026-07/17/content_27110505.html
  - https://www.xinhuanet.com/politics/2023-05/19/c_1129628257.htm
- Decision: promote B02293 to “former Salt Chemical No. 4 Plant industrial-heritage site candidate”; do not label it as a specific workshop, warehouse, platform or tower until a site plan / orthophoto / matching facade evidence identifies the exact footprint.

## B05534 — South Wind Square polygon conflict; do not infer square identity

- Model center: x=582.37 m, z=-1456.67 m; converted WGS84: 110.997378, 35.028420.
- The 69-building landuse audit reports no qualifying landuse/amenity overlap for B05534 (building area 5,227.44 m²; review_flag=no_landuse_overlap).
- A separate nearby-feature audit reports an intersection with OSM way/255803272 named “南风广场”. This is not the same dataset or test as the landuse audit: it is a general OSM feature geometry intersection, not proof that the building is part of the square.
- Amap lists South Wind Square at 35.027005, 111.003221 (人民北路147号), but that coordinate is GCJ-02 while the project center above is WGS84. A direct distance comparison between them is invalid until the coordinate datum is normalized. Public descriptions place the square around 河东街、人民路 and 禹都大道 and describe an area of about 200 mu.
- Sources:
  - https://www.amap.com/place/B01670025Y
  - https://you.ctrip.com/sight/yuncheng397/135141.html
- Decision: retain current class as unverified. The OSM polygon intersection is a real same-dataset geometric warning, but it is not enough to conclude the square is misaligned. Inspect OSM way/255803272 boundary geometry and B05534 footprint together; normalize all external map coordinates to one datum before any distance comparison.

## B06475 — computer-city / residential overlap; weak evidence only

- Model center: x=-878.34 m, z=-113.55 m; converted WGS84: 110.981356, 35.016314.
- Landuse audit: building area 3,683.68 m²; overlap with commercial polygon “电脑城” is 393.58 m² (10.68% of the building footprint); review_flag=weak_overlap. No automatic class change.
- General OSM feature audit reports intersections with both “电脑城” (way/376498939) and “公园道壹号” (way/473467133). The presence of both polygons makes the current overlap ambiguous; neither polygon intersection proves the building's own identity.
- Public listings locate computer-city shops at 红旗西街448号, including individual shops inside the computer city. These establish the commercial site in the wider area, not that B06475 itself is the computer-city building.
- Sources:
  - https://www.zol.com/shop/yuncheng_s57.html
  - https://ditu.city8.com/yuncheng/shopping/82lbj67d0g7hb91cdb
  - https://www.amap.com/
- Decision: keep industrial classification unchanged pending a footprint-level match to street imagery, address, parcel plan or building facade. Investigate why the commercial and residential OSM polygons both intersect the same footprint.

## Data-quality distinction

The landuse audit intentionally maps only selected landuse/amenity categories (industrial, commercial/retail, school/university/college, hospital). The industrial-identity evidence audit measures proximity/intersection against a broader set of OSM ways and nodes. Therefore, “no landuse overlap” for B05534 does not contradict an intersection with the general OSM square feature; these are different source subsets and semantic tests.

## Next verification tasks

1. Obtain an orthophoto or reliable site plan for the former Salt Chemical No. 4 Plant and locate B02293 within its retained industrial structures.
2. Export the exact geometries for B05534, way/255803272, B06475, way/376498939 and way/473467133 into a compact GeoJSON comparison, including bounds, validity, area and intersection ratios.
3. Only promote a building to a real-world identity when its own footprint, address, imagery or site plan provides direct matching evidence. Do not infer identity from nearby POIs or a polygon overlap alone.
