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
- The exact geometry audit confirms B05534 (5,227.44 m²) is fully covered by OSM way/255803272 “南风广场” (intersection 5,227.44 m²; 100.00% of the building footprint; 4.7391% of the OSM polygon). Both geometries are valid polygons. This is a severe geometry conflict, not proof that the building is part of the square. The landuse audit's no-overlap result is not contradictory: it evaluates a different subset of landuse/amenity categories.
- Amap lists South Wind Square at 35.027005, 111.003221 (人民北路147号), but that coordinate is GCJ-02 while the project center above is WGS84. A direct distance comparison between them is invalid until the coordinate datum is normalized. Public descriptions place the square around 河东街、人民路 and 禹都大道 and describe an area of about 200 mu.
- Sources:
  - https://www.amap.com/place/B01670025Y
  - https://you.ctrip.com/sight/yuncheng397/135141.html
- Decision: retain current class as unverified. The OSM polygon intersection is a real same-dataset geometric warning, but it is not enough to conclude the square is misaligned. Inspect OSM way/255803272 boundary geometry and B05534 footprint together; normalize all external map coordinates to one datum before any distance comparison.

## B06475 — computer-city / residential overlap; weak evidence only

- Model center: x=-878.34 m, z=-113.55 m; converted WGS84: 110.981356, 35.016314.
- Landuse audit: building area 3,683.68 m²; overlap with commercial polygon “电脑城” is 393.58 m² (10.68% of the building footprint); review_flag=weak_overlap. No automatic class change.
- Exact geometry audit: the valid “电脑城” polygon overlaps 393.58 m² (10.6843% of B06475; 2.9945% of the OSM polygon). The valid “公园道壹号” residential polygon overlaps 1,775.21 m² (48.1914% of B06475; 4.7399% of that OSM polygon). Both intersections are real in the current coordinate dataset. The simultaneous overlap with commercial and residential parcels is a stronger geometry/data-alignment conflict, not a basis to choose either identity.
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
2. Resolve the B05534 and B06475 conflicts against orthophoto/street-level imagery and authoritative parcel/site plans; the exact audit has already exported areas, bounds, validity and intersection ratios. Inspect whether OSM parcel boundaries are stale, generalized or misaligned with the building footprints.
3. Only promote a building to a real-world identity when its own footprint, address, imagery or site plan provides direct matching evidence. Do not infer identity from nearby POIs or a polygon overlap alone. Keep all three current classifications unchanged pending that evidence.


## Project-status constraint — Salt Dream Corridor (east section)

- The Yuncheng Municipal Government's 2026 key-project adjustment notice (Yun Zheng Ban Han [2026] No. 32; document dated 2026-09-24 and published on the municipal portal) explicitly changes the Salt Dream Corridor (east section) infrastructure project from an annual construction project to a preliminary-stage project.
- This is a critical temporal constraint for reconstruction: concept-plan renderings and early project descriptions must not be treated as proof that all proposed infrastructure, public-space works or landscape elements were built. Model the independently evidenced surviving/reused plant features separately from proposed future works, and label uncertain interventions as planned/proposed rather than existing.
- The government-hosted report reproduced by Datong Municipal Government says the concept plan defines four themes — Hedong Memory, Southern Shanxi Farm, City Balcony and Creative Space — and reports factory-building reinforcement/removal and platform works as progressing at the time of that report. The later municipal project-status adjustment takes precedence for the infrastructure project's subsequent stage; it does not invalidate independently confirmed on-site adaptive-reuse features.
- Sources:
  - https://www.yuncheng.gov.cn/doc/2026/11/02/642980.shtml
  - https://www.dt.gov.cn/dtszf/sxyw/202605/b0ff30000328483db373d0bb497e289b.shtml
- Decision: maintain separate evidence states in the asset ledger: existing/retained, documented adaptive reuse, under-construction at dated observation, concept-plan only, and unknown. Do not bake concept-plan assets into the present-day base scene without dated photographic or completion evidence.

## Dated visual evidence — former Salt Chemical No. 4 Plant, 2026-08

- Yuncheng Daily's 2026-08-22 photo report documents the former plant's industrial-heritage event setting. The published photographs visibly show a cluster of retained industrial structures: a tall cylindrical tower with a lit sign, elevated steel process/conveyor structures, multi-level process equipment, long low workshop buildings and the event platform in front of them.
- The article text independently states that the desulfurization tower and old production equipment were retained; the freight platform and old workshops were reinforced/repaired; low-efficiency idle buildings were being removed; and the 52.7-mu core plant parcel plus a 30-mu railway-siding corridor were being remediated. The event ran from 2026-07-17 to 2026-08-17. This is dated evidence for the site condition and reuse at that observation period, not a complete as-built plan.
- Photo sources (Yuncheng Daily, 2026-08-22):
  - https://www.yunchengdaily.cn/pic/2026-08/22/99ff3d6e-7439-4996-aade-4bd916f88177_wm.jpg
  - https://www.yunchengdaily.cn/pic/2026-08/22/b2643637-b349-4779-9106-d5828cd7466e_wm.png
  - Article: https://www.yunchengdaily.cn/content/2026-08/22/content_27114944.html
- This strengthens the industrial-site context for B02293, but the photos do not publish georeferenced camera positions, a building-number schedule or a parcel/footprint overlay. They therefore cannot identify B02293 as the tower, workshop, process building or freight platform.
- Temporal rule: represent only the specifically documented retained/reused structures as existing at the 2026-08 observation date. Do not reconstruct removed low-efficiency buildings or assume every structure shown in a concept plan survived. The later 2026-09-24 municipal notice still constrains the broader east-section infrastructure project to preliminary-stage status.
- Decision: upgrade the evidence quality for the former plant's surviving industrial features at site level; keep B02293 at “industrial-heritage site candidate / exact building identity unknown”.

## Official South Wind Square condition evidence — 2026-11

- Yuncheng Municipal Government / City Management Bureau published a dated report on 2026-11-09 describing the South Wind Square upgrade. It states that work began on 2026-07-31; the east side gained four table-tennis tables and badminton courts; the fitness-area surface was replaced with colored asphalt; the public restroom was renovated; and the overall infrastructure upgrade was still progressing at the report date. The scope also included paving, public-building repairs, sports facilities, landscaping and public amenities.
- Official source: https://www.yuncheng.gov.cn/doc/2026/11/09/644296.shtml
- This provides a reliable, dated description of current square facilities and confirms the square is an actively maintained public-space asset. It does not publish a cadastral boundary, surveyed coordinate plan or a map locating each upgraded feature relative to B05534.
- Therefore, the 100% footprint overlap with OSM way/255803272 remains a geometry conflict to resolve, not evidence that B05534 is itself a plaza building or part of the plaza. The official report does not justify changing B05534's class or footprint.
- Additional public-source limitation: the municipal portal's public “竣工施工信息” and “重大设计变更信息” indexes currently expose no South Wind Square as-built drawing or survey plan. The municipal “招标投标信息” index is the next route for obtaining the underlying project procurement documents; no plan attachment has yet been verified.
- Decision: keep B05534 unverified. Use the 2026-11 report only to model independently visible/confirmed square facilities when their locations can be georeferenced; do not place these assets from text descriptions alone.

## Evidence acquisition status and next actions

- Former Salt Chemical No. 4 Plant: site-level industrial-heritage context is now supported by dated 2026-08 visual reporting and reuse descriptions, but no georeferenced plant plan or footprint-to-structure schedule has been located. B02293 remains exact-identity unknown.
- South Wind Square: official 2026-11 public-space upgrade description located; no surveyed boundary or georeferenced asset plan located. B05534 remains unresolved.
- B06475: current OSM parcel intersections remain a data-quality conflict. Shop listings at 448 Hongqi West Street locate the computer-city commercial cluster but do not prove the target footprint's use. A parcel plan, dated aerial image or street-level image matched to the exact footprint is still required.
- OSM historical API endpoints for ways 255803272, 376498939 and 473467133 could not be retrieved through the current public web retrieval channel. Do not infer edit history or dates from current geometry alone; obtain the version history from an Overpass/OSM API-capable data retrieval environment before making a historical-boundary claim.

## B06475 — independent residential-site listing evidence (2026-12)

- A 58.com Yuncheng property listing for “公园道一号” identifies it as residential property in Yanhu District, gives its address area as 盐湖—南风广场 / 河东西街, describes the buildings as small high-rise residential buildings, and lists a 2015 completion year and 70-year land-use term. Source: https://mfang.58.com/yuncheng/xinfang/xq102078480/huxingtu/ (retrieved 2026-12-08).
- This is an independent commercial property-listing source supporting the real-world residential identity of the named 公园道一号 development. It is consistent with the current OSM residential polygon (way/473467133), but it does not provide a cadastral polygon, building-number schedule, or georeferenced image that identifies B06475 itself.
- The 48.1914% footprint intersection with the residential polygon therefore remains a meaningful residential-context clue, but cannot establish that B06475 is one of the development's residential buildings. The simultaneous 10.6843% intersection with the “电脑城” polygon remains unresolved; neither overlap is sufficient to reclassify the target.
- Decision: retain B06475 as industrial/unverified in the project dataset pending footprint-level visual or authoritative parcel evidence. Add the residential listing as site-level corroboration only; do not change the building class, footprint, or GLB.

## B06475 — coordinate-frame comparison of footprint and residential reference point (2026-12-08)

- Reprojecting the existing project-local footprint bounds with the project's documented local tangent approximation (origin 110.99099E, 35.01529N; MX=91170.9631 m/degree; MY=110942.7496 m/degree) gives an approximate WGS84 bounding box: west 110.980504E, east 110.982062E, south 35.015774N, north 35.017015N. This is a derived coordinate envelope, not a new survey.
- Mapcarta's reference coordinate for OSM way/473467133 “公园道壹号” is 110.98104E, 35.01747N. The B06475 footprint centroid (110.981356E, 35.016314N) is approximately 131.7 m from that reference point. The reference point is not the residential polygon boundary or a surveyed entrance, so this distance cannot establish parcel membership.
- The derived B06475 footprint envelope extends from about 50 m south of the Mapcarta reference latitude to about 50 m north of it; the residential polygon's actual boundary must be inspected before concluding whether the footprint lies inside, outside, or straddles the parcel. Existing exact overlay results (48.1914% intersection with residential polygon; 10.6843% with computer-city polygon) remain the controlling geometry evidence pending independent validation.
- Decision: no classification, footprint, or GLB changes. The coordinate check narrows the issue to a boundary-level comparison and reinforces that centroid-to-centroid distance is not a valid parcel-membership test.


## B06475 — address-level cross-check for computer-city POIs (2026-12-08)

- Multiple independent commercial/service listings place the Yuncheng “西郊电脑城 / 红旗西街电脑城” cluster at 红旗西街448号. Examples include ZOL's Lenovo dealer listings, City8's mapped listing for the Lenovo commercial store, and a Dell China service-location PDF listing a repair point inside “电脑城C区西一楼2-3号”. Sources:
  - https://www.zol.com/shop/yuncheng_s57.html
  - https://ditu.city8.com/yuncheng/shopping/82lbj67d0g7hb91cdb
  - https://i.dell.com/sites/doccontent/app-merchandizing/esupport/flatcontent/consumer/zh/Documents/China_Dell_CIS_FY16_20150203_1.pdf#page=41
- Amap's POI listing for an ASUS store at the computer-city entrance gives 35.014554N, 110.987941E and the address “红旗西街电脑城门口1-2号”: https://www.amap.com/place/B0JGS7G7O2. This is a shop/entrance POI, not the computer-city parcel centroid or footprint. Its coordinate reference is not documented in the listing; do not directly compare it with the project's WGS84-derived B06475 coordinates without datum normalization.
- The above address-level records corroborate that a computer-city commercial cluster exists at 红旗西街448号, but they do not establish that OSM way/376498939 is correctly located, nor that B06475 is part of that complex. The POI coordinate is also not a substitute for the polygon boundary.
- The property listing for 公园道一号 still provides site-level residential evidence (small high-rise residential buildings, 河东西街 area, 2015 completion), but no exact building number or parcel geometry.
- Decision: keep both OSM overlap conflicts open. Do not classify B06475 as computer-city or residential based on address strings, POI proximity, or current OSM polygons alone. Next evidence required: datum-normalized geocoded entrances plus dated aerial/street-level imagery or a cadastral/building-number plan that visibly matches the target footprint.


## B06475 — historical imagery acquisition route verified (2026-12-08)

- Esri's World Imagery Wayback archive is a technically suitable public source for time-series comparison. Esri describes Wayback as archived releases of World Imagery published as tile layers, useful for examining development/change over time: https://www.esri.com/arcgis-blog/products/arcgis-living-atlas/mapping/use-world-imagery-wayback
- The Esri `wayback-core` project documents the archive catalog fields needed to resolve a dated release: item ID, tile URL template, metadata-layer URL, release identifier and release date. It also exposes local-change filtering by longitude/latitude: https://github.com/Esri/wayback-core
- Important date rule: a Wayback release label is the publication date of a mosaic version, not necessarily the capture date of the imagery at B06475. The imagery acquisition date must be read from the corresponding imagery metadata layer at the target location. Do not describe a release date as a photo date.
- A public third-party Wayback viewer describes an archive timeline from 2014-02-20 to 2026-08-05, but its page could not be opened through the current retrieval channel; treat this as a discovery lead, not as verified local coverage: https://gisdata.cn/hist-imagery
- Current retrieval limitation: this research pass verified the archive architecture and metadata workflow, but did not retrieve an actual B06475 image tile, local-change response, or capture-date metadata. No visual claim about B06475's roof, footprint, or development history is made.
- Required acquisition procedure before identity adjudication:
  1. Query the Wayback catalog for releases and local tile changes around the WGS84 target center (110.981356E, 35.016314N), at a zoom level that resolves individual roofs.
  2. Keep only releases where the local tile changes; obtain the matching tile image for each candidate release.
  3. Query that release's metadata layer at the target point and record source capture date, provider, sensor/source, native resolution and positional accuracy where available.
  4. Compare at least one pre-2015/earliest available image, a post-2015 image, and the latest useful high-resolution image. The 2015 completion year of 公园道一号 is a contextual checkpoint, not a guaranteed imagery date.
  5. Georeference/align the image to stable road intersections, then overlay the B06475 project footprint and both OSM polygons. Record residual alignment error; do not interpret sub-error boundary slivers as real overlap.
  6. Save original tiles, metadata JSON, release catalog snapshot, coordinate transform, overlay output and a contact sheet under a dedicated evidence artifact directory before changing any building class.
- Decision: Wayback is the selected next imagery source, but B06475 remains industrial/unverified until actual image tiles and per-location capture metadata are obtained and inspected.


## Wayback acquisition implementation (2026-12-08)

- Added `tools/facades/fetch_wayback_evidence.py` as a network-enabled, evidence-only acquisition utility. It reads the live Esri Wayback catalog, parses release dates from catalog labels (never sorts by release number), derives tile service base URLs from each `itemURL`, calculates XYZ tile coordinates, checks the local tilemap resource, downloads valid center tiles and keeps releases with distinct SHA-256 content hashes, retrieves the matching metadata `identify` response, and writes original JPEG tiles plus catalog/metadata JSON and a manifest.
- Default target is B06475 WGS84 center 110.981356E, 35.016314N at zoom 18. Run from repository root:
  `python tools/facades/fetch_wayback_evidence.py --out artifacts/wayback/B06475`
- Added `tools/facades/test_fetch_wayback_evidence.py` for XYZ coordinate math, polar clamping/validation, catalog date parsing, chronological sorting independent of release number, and tile/tilemap URL construction.
- Local-change filtering was hardened on 2026-12-08: the script now checks tilemap validity, downloads each valid center tile and compares SHA-256 content hashes. This retains unique imagery even when two different tiles have the same byte size, and removes duplicate releases even when size metadata differs. Changed tile bytes are reused for output rather than downloaded twice. This is more complete than Esri's optional size-only optimization, at the cost of downloading the center tile for every valid archive release.
- Metadata is saved verbatim. Adjudication must extract the actual source acquisition date from `SRC_DATE`/`SRC_DATE2` and record provider/sensor/resolution fields; the Wayback release date is not a substitute.
- Network acquisition has not yet been executed in this environment: the Esri S3 catalog and tile endpoints were not reachable through the available retrieval channel. The script is committed for execution in the repository's normal Python/network environment; no image or capture date is claimed as acquired.
- No classification, footprint, or GLB changes were made.


## Latest automated evidence refresh — P0 run 47872183468 (2026-12-07)

- The full `special-building-landuse-audit` job completed successfully on HEAD `2416906471acb6da825a5adf778598891974e36f`. It refreshed the Yuncheng OSM landuse extract, fetched nearby industrial identity evidence, ran the selected building/OSM geometry conflict audit, audited all 69 special buildings and uploaded the resulting artifact.
- Artifact: `special-building-landuse-audit` (Actions artifact ID `16083386289`; generated 2026-12-07 16:55 UTC). It contains `special_buildings_69_landuse_audit.csv`, `building_osm_geometry_conflicts.json`, `industrial_identity_evidence.json` and the OSM extract.
- 69-building landuse review flags: 41 `strong_overlap`, 27 `no_landuse_overlap`, 1 `weak_overlap`. These are spatial-review flags, not verified building identity or automatic class changes. The audit's output columns are intentionally empty where no qualifying landuse polygon overlaps the footprint.
- Target rows reconfirm:
  - B02293: no qualifying landuse overlap; the separate industrial-identity evidence still finds OSM node/13476366218 “四厂” (railway yard) 8.5 m away, without footprint intersection.
  - B05534: no qualifying landuse overlap in the landuse-category audit; the separate broad OSM geometry audit still finds 100% footprint intersection with leisure=park way/255803272 “南风广场”. This distinction is expected because the two audits evaluate different tag subsets.
  - B06475: weak overlap with commercial polygon “电脑城”, 393.58 m² / 10.68% of footprint; the separate geometry audit still finds 48.19% overlap with residential way/473467133 “公园道壹号”. Both are review clues only.
- Industrial identity fetch returned 46 OSM elements and 32 matched evidence records across 24 target buildings. For B06475, both “电脑城” and “公园道壹号” polygons intersect the footprint; for B05534, “南风广场” intersects it. These remain geometry conflicts and do not establish real-world building identity.
- CI state at review: P0 loader tests passed, including data-loader tests, all app tests, production build, classification regression tests, and special-building geometry audit tests. Repo rules passed. Render gate's build job passed; its separate render job was still queued, so the complete render gate was not yet green at this checkpoint.
- Decision: no classification, footprint, or GLB changes. Preserve the three identity disputes as unresolved until direct imagery/site-plan evidence can adjudicate them.

## B06475 — address-level commercial cluster corroboration (2026-12-08)

- City8's map entry for 联想商用专卖店(红旗西街电脑城店) explicitly places the shop at 红旗西街448号 and describes the site as having satellite, 3D and street-view map modes: https://ditu.city8.com/yuncheng/shopping/82lbj67d0g7hb91cdb
- Dell's published authorized-retailer list independently places 运城戴尔旗舰店 at 红旗西街448号电脑城内中厅一楼南排78号, and another entry at 电脑城西楼前排2-3号: https://www.delltechnologies.com/asset/zh-cn/solutions/business-solutions/briefs-summaries/retail-store-list-for-dell-com-q2.pdf
- Dell's older China service-center list records a Yuncheng service point at 红旗西街448号电脑城C区西一楼2-3号: https://i.dell.com/sites/doccontent/app-merchandizing/esupport/flatcontent/consumer/zh/Documents/China_Dell_CIS_v20160712.pdf
- These sources strengthen the existence and internal subdivision of the computer-city commercial cluster. They do not provide a georeferenced footprint, establish the target building number, or resolve the 10.68% overlap with the computer-city polygon. They therefore do not justify changing B06475's industrial class.
- Mapcarta's OSM-derived entry places 公园道壹号 at 110.98104E, 35.01747N and identifies it as landuse=residential, but this is a reference point rather than a surveyed parcel boundary: https://mapcarta.com/W473467133
- Decision unchanged: B06475 remains industrial/unverified. The next decisive evidence remains actual dated aerial imagery with acquisition metadata, a georeferenced site plan, or a building-number/entrance plan tied to the footprint.

## Render Gate refresh — run 47915350526 (2026-12-08)

- Build, GPU render and compare jobs all completed successfully.
- The render artifact contains all 12 expected views: aerial_noon, aerial_haze_noon, causeway_noon, causeway_dusk, citywide_noon, junction_noon, junction_haze_noon, eye_noon, platform_noon, platform_haze_noon, street_noon and temple_noon.
- Comparison report: 12/12 PASS, 0 failed, 0 missing. Every per-view dFLIP delta is within the configured 0.015 band; luma and saturation deltas are also within their configured bands.
- Artifacts: gate-renders-47915350526 (ID 16103618181), gate-report-47915350526 (ID 16102827777), dist-gate-47915350526 (ID 16102556600).
- Visual review of the contact sheet confirms the expected viewpoints are present. It is a regression/render consistency gate, not a real-world facade-accuracy certification. The simplified street facade treatment and stylized clouds remain visible and should be addressed in their respective quality workstreams.


## Evidence refresh — B05534 and B02293 public records (2026-12-08)

### B05534 / 南风广场

- A 2026-05 government procurement-intention index records the project “运城市南风广场基础设施维修改造项目”, unified investment code 2509-140800-89-01-616866, project type municipal building works, construction procurement, estimated total investment RMB 19.429 million: https://www.bidcenter.com.cn/zhaobiao/agencies_1194_140800_2/
- A 2026-07-29 contract-result index lists separate first- and second-section contracts for the project, with 运城市城市管理局 as purchaser: https://www.bidcenter.com.cn/zhaobiao/agencies_1158_140802_0/
- The earlier official city-management article (2026-11-09) documents actual upgrade activities: sports courts, fitness-area surfacing, public restroom renovation, paving, public-building repairs, landscaping and amenities. It does not include a survey plan or identify the B05534 footprint as a specific building.
- These procurement records establish that the square underwent a substantial, multi-section public-space improvement project. They do not prove that the entire OSM leisure=park polygon is a surveyed cadastral boundary, nor do they prove the B05534 footprint is a building within the square.
- Decision unchanged: keep B05534's class and footprint untouched. Preserve the 100% overlap with OSM way/255803272 as a severe geometry conflict pending a georeferenced construction drawing, as-built plan, or dated high-resolution image with stable control points.

### B02293 / 原盐化四厂片区

- The 2026-04-20 indexed text of 运政办函〔2026〕4号, “关于完善‘退盐还湖’后续工作实施方案的通知”, lists the salt-chemical assets to be transferred. The 运发投集团 transfer scope includes the 盐梦长廊-related factory compounds: 盐化四厂、五厂厂部、七工段、九工段、十工段、八工段家属院, plus the salt-chemical railway. The notice distinguishes these from other plants/workshops transferred to 运城水投: https://m12333.cn/policy/spede.html
- This materially strengthens the administrative/site-level link between the former 盐化四厂 complex and the 盐梦长廊 program. It still does not provide a parcel map, individual building numbers, or a surveyed overlay for B02293.
- The 2026-09-24 official adjustment notice moved 盐梦长廊（东段）基础设施项目 from an annual construction project to a preliminary-stage project: https://www.yuncheng.gov.cn/doc/2026/11/02/643002.shtml
- The 2026-08-22 Yuncheng Daily report documents retention/repair of old workshops and freight platforms, removal of low-efficiency idle structures, and site improvements over a 52.7-mu core area plus a 30-mu railway corridor. These are site-level facts, not proof that B02293 is one of the retained structures: https://www.yunchengdaily.cn/content/2026-08/22/content_27114944.html
- Decision unchanged: describe B02293 as an industrial-heritage-site candidate with exact building identity unresolved. Do not label it as a workshop, tower, loading platform, or retained structure without a building-number/site-plan match.

### Cross-target decision

- No new source in this refresh supplies a georeferenced building footprint plan for any of the three disputed targets.
- No class, footprint geometry, material, facade, or GLB was changed.
- B06475 remains industrial/unverified; B05534 remains class-unverified with a severe OSM geometry conflict; B02293 remains a site-level industrial-heritage candidate with unresolved building-level identity.
- Next evidence priority: obtain original project tender attachments/as-built drawings for 南风广场; obtain the original 盐化资产移交 annex/site inventory and georeferenced 盐梦长廊 site plan; continue the Wayback tile acquisition attempt without treating release dates as image capture dates.


## B05534 — South Wind Square contract attachments located, scope still inaccessible (2026-12-08)

- The procurement index links two separate contract-result notices dated 2026-07-29:
  - First section: https://www.bidcenter.com.cn/news-433237567-4.html
  - Second section: https://www.bidcenter.com.cn/news-433237572-4.html
- The first-section notice reports a contract amount displayed as approximately RMB 13.7 million and links a 12.57 MB PDF contract announcement. Its document preview exposes only two pages and the downloadable file is gated by the mirror site. The notice text confirms the purchaser is 运城市城市管理局, procurement method is open tender, and contract signing/announcement date is 2026-07-29. The second-section notice reports approximately RMB 1.47 million and links its contract PDF; its preview/download is likewise gated.
- The two displayed award amounts total approximately RMB 15.17 million. This is not the same as the earlier RMB 19.429 million procurement-intention estimate; the estimate and contract awards are different procurement stages/amount types and should not be conflated.
- The contract-result pages do not expose the technical scope, bill of quantities, construction drawings, site division map, or as-built survey. The attachment names and file sizes establish that contract documents exist, but their inaccessible contents cannot be treated as evidence of the exact work area.
- Additional discovery: the public procurement record lists a 2026-06-26 supervision procurement notice and a 2026-06-14 clarification/addendum for the main project. A 2026-07-11 historical tender index lists a “南风广场基础设施维修改造项目招标控制价文件”. These are promising document leads, but no downloadable drawing or georeferenced scope plan has yet been retrieved:
  - https://www.bidcenter.com.cn/zhaobiao/agencies_1158_140109_1/
  - https://www.czhaobiao.com/history_2026-06-14_3_14_1.html
  - https://www.czhaobiao.com/history_2026-07-11_1_14_1.html
- Decision: this is a stronger procurement trail, not a building-identity resolution. Do not use the contract split or amounts to infer which section contains B05534. Keep its class and footprint unchanged until a scope plan, bill of quantities with location references, dated orthophoto, or as-built drawing can be matched to the target footprint.


## B02293 — additional public reporting on Salt Chemical No. 4 Plant adaptive reuse (2026-12-08)

- A Shanxi People's Daily report dated 2025-05-17 describes the former Salt Chemical No. 4 Plant chimney as having been transformed into a “Salt Dream Corridor” cultural landmark, and old factory buildings as being converted into the Hedong Memory creative/cultural park: https://sx.people.com.cn/n2/2025/0517/c189130-41230249.html
- A 2026 report on the Salt Dream Corridor describes the Hedong Memory theme area as based on the former Salt Chemical No. 4 Plant industrial site and outlines four planned components: “鹾风市集”, “盐韵拾光” (reuse of the old salt-chemical railway platform), “那年运城” and “河东CYBER”. It reports a 426-mu planning area and projected investment/visitor targets. These are planning/program statements, not a surveyed as-built asset inventory: https://m.jiemian.com/article/13661049.html
- This adds a dated public statement that at least one chimney at the former plant had been repurposed as a cultural landmark by the 2025 report date. It still does not establish that the chimney is the structure represented by B02293: the article provides no building ID, georeferenced camera position, surveyed chimney coordinates, or footprint overlay.
- Temporal/evidence distinction: the 2025 report is a site-level adaptive-reuse statement; the 2026 program description is a plan/program source; the 2026-08 photo report is dated visual evidence of multiple retained industrial structures; the 2026-09-24 project-stage adjustment remains the controlling later status for the east-section infrastructure project. Do not treat all planned theme-area components as built.
- Decision unchanged: B02293 remains a former Salt Chemical No. 4 Plant industrial-heritage-site candidate with exact building identity unknown. No classification, footprint, facade, material, or GLB change is authorized by these sources.


## B05534 — tender clarification and adjacent north-side drainage project leads (2026-12-08)

- Opened the 2026-06-14 procurement-calendar entry for “运城市南风广场基础设施维修改造项目澄清答疑”. The calendar confirms that a formal clarification/addendum existed, but its link redirects to an inaccessible upkeep/login route; no clarification text or attachment was retrieved. Source index: https://www.czhaobiao.com/history_2026-06-14_3_14_1.html
- Opened both 2026-07-29 contract-result pages:
  - First section: https://www.bidcenter.com.cn/news-433237567-4.html. The page exposes a 1.37-thousand-wan award band, a 12.57 MB contract-announcement PDF link and a separate “合同主要页.pdf” attachment. Its public text redacts the exact contract amount and supplier identity; the preview is gated.
  - Second section: https://www.bidcenter.com.cn/news-433237572-4.html. The page exposes a 1.47-million-yuan award band and a PDF attachment named 20260727224414585(1).pdf; public text redacts exact amount and supplier identity; preview/download is gated.
- Therefore the previously recorded approximate award amounts (about RMB 13.7m and RMB 1.47m) remain index-level display bands, not verified exact contract sums. Do not add them as exact accounting values.
- New adjacent project lead: the Yuncheng City Management Bureau's procurement index lists “运城市南风广场北侧雨水调蓄工程社会稳定风险评估项目” on 2026-08-13 and a separate “运城市南风广场北侧雨水调蓄工程可行性研究报告编制” notice on 2026-07-30. These are distinct from the square's infrastructure-maintenance contract and may describe a drainage project immediately north of the square. Sources:
  - https://www.bidcenter.com.cn/zhaobiao/agencies_1158_140802_0/
  - https://www.ixbang.com/hot/recommend/140802-1002458/
- This adjacent north-side drainage project is potentially relevant to the spatial discrepancy around B05534, but its existence alone does not show that B05534 belongs to that project or that the building footprint is mislocated. No georeferenced engineering extent has been found.
- The 2026-07-11 procurement calendar also indexes a “运城市南风广场基础设施维修改造项目招标控制价” notice, but the calendar page only exposes the title, not the attachment or its contents: https://www.czhaobiao.com/history_2026-07-11_1_14_1.html
- Decision: B05534 remains unresolved. The next high-value task is to obtain original procurement attachments from the official Shanxi procurement / Yuncheng public-resource portal or project owner, especially the clarification, control-price bill and plan drawings. Keep class, footprint and GLB unchanged.


## B05534 — primary procurement notices for north-side rainwater storage project retrieved (2026-12-08)

- Retrieved the actual procurement notice pages, not just search-index snippets:
  - “运城市南风广场北侧雨水调蓄工程社会稳定风险评估项目询比采购公告”, published 2026-08-13: https://www.bidcenter.com.cn/news-436037660-1.html
  - “运城市南风广场北侧雨水调蓄工程可行性研究报告编制询比采购公告”, published 2026-07-30: https://www.bidcenter.com.cn/news-433598178-1.html
- Both pages identify distinct service procurements for the same named engineering project: one commissions social-stability risk assessment, the other commissions feasibility-study report preparation. Both say the detailed procurement content is in an attachment; clicking the attachment redirects to a registration wall. No engineering design, project boundary, reservoir/tank location, dimensions, depth, pipe alignment or coordinates were exposed in the public page body.
- The risk-assessment notice is marked closed at retrieval. This indicates the service procurement stage had passed by the time of retrieval, not that the rainwater storage works themselves had been approved, designed or constructed.
- The city-management bureau procurement index independently lists both notices (2026-08-13 and 2026-07-30) as separate entries. This supports that the two notices are not a single duplicated search result: https://www.bidcenter.com.cn/zhaobiao/agencies_1158_140802_0/
- The procurement pages' “budget” field is either “see details” or a generic “2026元” display and must not be treated as a verified project construction budget. The actual project investment is not disclosed in the accessible text.
- Spatial implication: the project title explicitly says “north side of South Wind Square”, which is a genuine nearby drainage-infrastructure lead. However, without the feasibility-study attachment or a plan drawing, “north side” cannot be converted into a polygon or buffer and cannot be overlaid against B05534. It does not establish that B05534 is part of the drainage project.
- The 2026-07-11 tender-calendar entry for the square's own maintenance project's “招标控制价” is present in the index but no detail page or attachment is available through the calendar page. The official municipal government procurement directory has not surfaced the relevant file in its public index. Current third-party procurement pages gate the actual PDFs behind account registration.
- Decision: upgrade the north-side rainwater project from an index-only lead to a verified pair of procurement notices, but keep the spatial relationship unresolved. Next decisive source is the commissioned feasibility-study report or its plan attachment; request it from 运城市城市管理局 or obtain it from the original procurement platform. No class, footprint or GLB changes.


## B05534 — additional contract-result trail and attachment audit (2026-12-08)

- Found the social-stability risk-assessment procurement result notice, dated 2026-08-18: https://www.bidcenter.com.cn/news-436902438-4.html. This closes the service procurement trail: 2026-08-13 solicitation followed by 2026-08-18 result notice. The accessible result page still says “详见内容” for amount, masks the substantive body as “详情见附件”, and gates the attachment. It does not expose the successful bidder, risk assessment conclusion, project boundary or public-opinion scope.
- Re-opened the two square-maintenance contract result notices:
  - First section, 2026-07-29: https://www.bidcenter.com.cn/news-433237567-4.html. Public listing displays 1.37 thousand wan (approx. RMB 13.7m). Supplier name is partially redacted as “山西(略)”; contract value is masked. A 12.57 MB PDF contract notice and a separate “合同主要页.pdf” are listed; preview/download is paywalled/registration-gated.
  - Second section, 2026-07-29: https://www.bidcenter.com.cn/news-433237572-4.html. Public listing displays 1.47 million yuan. Supplier is partially redacted as “山西腾(略)”; contract amount is masked. The listed PDF “20260727224414585(1).pdf” and a separate contract-major-pages PDF are gated.
- The two displayed section amounts sum to an indicative ~RMB 15.17m, but this is not a verified contract total because the source pages round/display amounts at different precision and mask the actual signed values. Do not reconcile this with the RMB 19.429m procurement-intention estimate as though the difference were a confirmed saving or scope change.
- Retrieved the document landing page for the first-section 12.57 MB PDF: https://www.bidcenter.com.cn/document/eb1d5ef71b04b8c6494d9e416581c4b0.html. It confirms a two-page online preview shell and the document's size/owner/date, but the page states that further content requires downloading; no drawing or bill of quantities is visible in the accessible preview.
- The feasibility-study and risk-assessment announcement attachment links both redirect to registration pages. The risk-assessment result announcement attachment is likewise inaccessible. This is a source-access limitation, not evidence that attachments do not exist.
- New state: B05534 has a confirmed adjacent drainage-project feasibility-study procurement, a completed risk-assessment service procurement, and a separate two-section public-square maintenance contract. None of the accessible materials reveals the surveyed works boundary or coordinates. No basis to attribute B05534 to either project or to change its current classification/geometry. Continue to freeze model edits pending the original feasibility report / construction drawings / georeferenced plan.


## B05534 — procurement-advisor and bidder-side cross-check (2026-12-08)

- The risk-assessment procurement result is now cross-indexed on the project-management/advisor's company page: “运城市南风广场北侧雨水调蓄工程社会稳定风险评估项目成交结果公告”, dated 2026-08-18. The company page is for 山西鑫信盛工程项目管理有限公司 and lists this notice among its projects. This supports the advisor/agent association, but it does not prove that the company was the winning risk-assessment consultant; the page categorizes notices published by/associated with the company and the notice itself is attachment-only. Do not treat it as the contractor or report author without the result attachment.
- The 2026-07-30 feasibility-study procurement page is accessible in full as a page shell: https://www.bidcenter.com.cn/news-433598178-1.html. It confirms the project title, publication date, “已截止” status, and attachment named “运城市南风广场北侧雨水调蓄工程可行性研究报告编制询比采购公告”. Its displayed “2026元” budget is a site placeholder, not a valid budget. The procurement qualifications require filing on the national online investment-project approval/monitoring platform with consulting discipline including municipal public works (cross-index excerpt); this characterizes the consultancy procurement but gives no spatial scope.
- One contractor database page for 山西凯西亚建筑工程有限公司 lists a bid-opening record titled “运城市南风广场基础设施维修改造项目第一标段” on 2026-07-02 with an amount displayed as 1.367003824 (unit/field semantics are not clear on the page). This is a candidate bidder-side clue only. It does not match the third-party contract-result page's display of RMB 13.7m in a way that can be safely reconciled, and it does not establish award/contractor identity. Do not promote it to a confirmed supplier or use the number as a contract value.
- The procurement owner remains 运城市城市管理局, address shown in contract page as 运城市铺安街989号金城大厦12楼. A third-party buyer analytics page lists 山西鑫信盛工程项目管理有限公司 as the risk-assessment notice-associated firm, while separate general buyer analytics mention other contractors on unrelated city projects; no reliable supplier attribution for the north-side drainage feasibility or construction works has been found.
- New research conclusion: the evidence trail is now stronger on procurement actors and process chronology, but still not on geometry. The only route to spatial resolution remains the feasibility report attachment / risk assessment report / construction drawings or an authoritative disclosure from the owner. No change to B05534 class, footprint or GLB.


## B02293 — site-level industrial heritage evidence strengthened (2026-12-08)

- A new local-news report dated 2026-08-22 gives concrete site-level facts for the former Salt Chemical No.4 Plant / 河东记忆片区: the plant was founded in the 1960s; the redevelopment covers a 52.7-mu core parcel and a 30-mu railway-spur corridor; low-efficiency idle buildings are being removed; the freight platform and old workshops are being structurally reinforced/repaired; the activity platform receives misting landscape and security-monitoring facilities. Source: https://www.yunchengdaily.cn/content/2026-08/22/content_27114944.html
- A separate local-news event notice dated 2026-07-17 explicitly places the “盬畔·星空” event in 运城盐湖·河东记忆片区（原盐化四厂） and says old workshop steel frames, discarded production workshops and old industrial equipment were used as stage scenery. Source: https://www.yunchengdaily.cn/content/2026-07/17/content_27110505.html
- The 2026-05 government-news report independently says the old factory buildings were being reused, with the “河东记忆” theme prioritized and workshop reinforcement/demolition and platform improvement under way. Source: https://www.dt.gov.cn/dtszf/sxyw/202605/b0ff30000328483db373d0bb497e289b.shtml
- The 2026-11-02 Yuncheng government notice adjusts the “盐梦长廊（东段）基础设施项目” from a 2026 annual construction project to a preliminary-stage project. This is important schedule context: the site-level reuse and event works are evidenced, but the larger east-section infrastructure project was not then treated as a current annual construction project. Source: https://www.yuncheng.gov.cn/doc/2026/11/02/642980.shtml
- These sources strengthen the identification of the broader former No.4 Plant industrial-heritage site and its active reuse, but none supplies a georeferenced parcel plan, building inventory, or a coordinate linking B02293's footprint to a particular workshop, tower, loading platform or rail structure. The 52.7-mu core parcel and 30-mu rail corridor are area figures, not geospatial polygons.
- Decision for B02293 remains: industrial-heritage-site candidate; exact footprint identity unresolved. Do not assign a specific facility identity or alter class/geometry/GLB until an authoritative site plan, parcel boundary or georeferenced photo/orthophoto match is obtained.


## B06475 — commercial-cluster corroboration and historical-imagery access path (2026-12-08)

- New government procurement contracts published in November/December 2026 independently continue to use the address “红旗西街448号电脑城” with internal shop positions:
  - 2026-11-12 procurement contract for 芮城县疾病预防控制中心 multifunction printer: supplier 山西万硕恒久电子科技有限公司, address 红旗西街448号电脑城门面房东7-8号. Source: https://www.yfbzb.com/winbid/detail/20261112_647047003.html
  - 2026-12-04 procurement contract for 运城市园林绿化服务中心 display: supplier 山西众佳宏电子科技有限公司, address 红旗西街448号电脑城中厅西排5号. Source: https://www.yfbzb.com/winbid/detail/20261204_653980712.html
  - 2026-11-26 procurement contract for 运城学院附属中学 interactive display: supplier 山西霈泽网络科技有限公司, address 盐湖区红旗西街448号电脑城B1外楼11-12号. Source: https://shanxi.jianyu360.cn/jybx/20261126_261125107938556.html
- Lenovo's own service-network search page lists 运城市睿海电子科技有限公司 at 红旗西街448号电脑城东一楼1-2号: https://www.lenovoimage.com/index.php/services/services_search?province=%E5%B1%B1%E8%A5%BF%E7%9C%81. This is stronger than an unverified directory listing for the presence of a branded service location at the same address.
- These dated 2026 records strengthen the conclusion that 红旗西街448号电脑城 is an active multi-tenant commercial computer-market cluster with named internal subdivisions (东楼/中厅/B1外楼 and shop-row numbers). They still do not identify which physical footprint in the 3D dataset corresponds to the entire market, nor prove that B06475 is the market building rather than an adjacent structure.
- Historical imagery access: Esri's official Wayback documentation confirms the archive provides historical World Imagery releases and explicitly warns that a release publication date is not necessarily the imagery capture date: https://www.esri.com/arcgis-blog/products/arcgis-living-atlas/mapping/use-world-imagery-wayback. A third-party viewer now exposes coordinate search and a timeline of 196 Esri Wayback releases (2014-02 to 2026-08), but its map requires JavaScript/WebGL and the actual B06475 imagery timeline has not been inspected or downloaded in this run: https://planetgis.cn/en/maps/hist-imagery. Therefore no capture date, imagery appearance or construction change is asserted here.
- Existing coordinate envelope remains approximate, derived from the project local coordinate conversion (not a surveyed cadastral boundary): 110.9805036569–110.9820623769E, 35.0157737630–35.0170151240N. The Mapcarta reference point for the 公园道壹号 OSM residential polygon is not a surveyed boundary and is not sufficient to decide the 48.19% overlap conflict.
- Decision: upgrade confidence in the surrounding computer-city commercial cluster, but keep B06475 exact identity and the 48.19% 公园道壹号 polygon overlap unresolved. Do not change class, footprint or GLB. Next decisive step is a date-stamped historical image tile/capture metadata or an official planning/building plan tied to the target footprint.


## B06475 — longer time-series confirmation of computer-city internal blocks (2026-12-08)

- Added an older institutional procurement result from 2022-09-13/20: 运城护理职业学院附属医院新院区数据中心建设项目成交供应商 山西云华网络科技有限公司 is listed at 运城市盐湖区红旗西街448号电脑城北楼22、23号. This provides a dated 2022 record for a “北楼” and numbered internal units, earlier than the 2026 procurement records. Source: https://www.bidcenter.com.cn/enterprise/ychlzyxyfsyy/4
- Dell's 2016-11-30 China service-center directory lists an authorized service point at 山西省运城市盐湖区红旗西街448号电脑城C区西一楼2-3号 (PDF page 41). Source: https://i.dell.com/sites/doccontent/app-merchandizing/esupport/flatcontent/consumer/zh/Documents/China_Dell_CIS_v20161130.pdf
- A 2025/2026 Shanxi framework procurement results index lists suppliers at 红旗西街448号电脑城东外楼6号 and C1东6号, adding additional named sub-blocks and numbered shops. Sources: https://m.bidcenter.com.cn/news-4-447642276.html and https://www.ixbang.com/bid/detail/7948B68B7619369CC2E8DA122B0151D4.html. These are third-party indexed copies; the source text masks supplier names and is used only to corroborate address/subdivision continuity, not supplier identity.
- A Baidu map search result independently returns “电脑城 山西省运城市盐湖区红旗西街448号”; a City8 map page places the Lenovo commercial store at the same address. Sources: https://map.baidu.com/mobile/webapp/addr/list/qt%3Dbse%26ptx%3D12324693.45%26pty%3D4220790.22%26wd%3D%E7%94%B5%E8%84%91%26name%3D%E8%8B%B9%E6%9E%9C%E4%BA%8C%E6%89%8B%E6%89%8B%E6%9C%BA%E4%B8%93%E5%8D%96%26c%3D328%26sc%3D328%26ec%3D328%26isSingle%3Dtrue%26bsetp%3D1%26sn%3D1%24%24a03f7be589c0f439441a32a9%24%2412324693.45%2C4220790.22%24%24%E8%8B%B9%E6%9E%9C%E4%BA%8C%E6%89%8B%E6%89%8B%E6%9C%BA%E4%B8%93%E5%8D%96%24%24%26wm%3D1/ and https://ditu.city8.com/yuncheng/shopping/82lbj67d0g7hb91cdb
- Evidence now spans 2016 (Dell C区西一楼), 2022 (电脑城北楼22/23), and 2026 (东楼/中厅/B1外楼 internal shop numbers). This strongly supports a long-lived, multi-block commercial computer-city cluster at 448 Hongqi West Street. It still does not prove that the model footprint B06475 is one of those named blocks; the address-level sources do not provide coordinates or a parcel plan.
- Decision unchanged: surrounding computer-city commercial cluster confidence increased; B06475 exact identity and the 48.19% overlap with OSM 公园道壹号 residential polygon remain unresolved. No class, footprint or GLB change. Need historical tile with capture metadata or planning/as-built parcel map tied to B06475.


## B06475 — Wayback evidence collector upgraded from center tile to footprint extent (2026-12-08)

- Extended `tools/facades/fetch_wayback_evidence.py` with WGS84 bbox-to-XYZ enumeration (`tiles_for_bbox`), XYZ tile-center inverse conversion (`lonlat_for_tile_center`), per-tile SHA-256 change detection (`changed_releases_for_tiles`), and an extent acquisition pipeline (`acquire_extent`). Each changed tile/release is saved separately with tile coordinates, SHA-256, byte count, metadata identify response, zoom-filtered metadata summary and a manifest. The old single-coordinate `acquire()` API remains as a backward-compatible wrapper.
- Default B06475 approximate envelope is wired into CLI arguments: west 110.9805036569, east 110.9820623769, south 35.0157737630, north 35.0170151240, zoom 18. The coordinate math yields a 2-by-2 grid (4 tiles) at z18 for this envelope. This is only a derived approximate footprint envelope, not a cadastral survey.
- Added unit tests for 4-tile bbox enumeration, invalid bounds and tile-count guard, tile-center round trip, and independent per-tile content hashing across releases. Existing single-tile and metadata tests remain.
- Important execution status: code and tests have been committed, but no GitHub Actions run was associated with these commits and the live Esri config endpoint was not accessed in this run. Therefore no imagery tiles, capture dates or historical building changes have yet been acquired or confirmed. Run from repo root in an environment with Esri endpoint access: `python tools/facades/fetch_wayback_evidence.py --out artifacts/wayback/B06475`; inspect `manifest.json`, `*.metadata_summary.json`, and saved JPEG tiles. Default CLI now scans the full four-tile envelope.
- No classification, footprint, facade, material or GLB change. B06475 remains identity-unresolved pending actual tile/metadata inspection.


## B06475 — newly identified Red Flag Street urban-renewal design package (2026-12-08)

- Identified a separate project highly relevant to the surrounding corridor: “运城市红旗街历史街区城市有机更新项目”, unified investment code 2605-140800-89-05-367829, owner 运城市城市管理局. The 2026-05-26 approval index gives total investment RMB 24.9428m and project location as Yuncheng Yanhu District, Hongqi Street, west start at the Hongqi West Street / Shenghui South intersection (the indexed text is truncated after “圣惠南…”). The indexed scope includes street-store signage and facade renewal; a separate indexed project description quantifies shop-sign renewal 5,337.81 m², exterior insulation/decorative integrated panels 4,610.29 m², and real-stone paint 41,825.12 m². Sources: https://www.bidcenter.com.cn/zhaobiao/agencies_1158_140000_17/ and https://www.ixbang.com/hot/bidding/140800-1002472-17.html
- The project has a design-service procurement/result trail: the procuring-agent index lists a “设计服务重新成交结果公告” on 2026-07-29, and a separate cost-consulting result on 2026-08-11. The indexed display reports a design-service award of RMB 487,500 and cost-consulting award of RMB 72,500; exact design deliverables and design firm are not exposed in the accessible listing. Source: https://m.bidcenter.com.cn/dailigonggaolist-370221627.html
- Current construction procurement status is not a simple completed award: the first tender notice (2026-11-30) was withdrawn on 2026-12-01 because project process and construction content needed minor adjustment; a renewed single-section tender was published 2026-12-02, planned opening 2026-12-22. A 2026-12-04 clarification says the bill of quantities was revised and bidders must download the amended BOQ. Sources: https://shanxi.jianyu360.cn/jybx/20261202_261201109846626.html and https://www.yfbzb.com/inviteBid/detail/20261204_654121523.html
- Spatial relevance to B06475 is plausible but unproven: the project is explicitly a Hongqi Street corridor renewal and its western start is described at the Hongqi West Street / Shenghui South intersection; B06475 lies in the broader Hongqi West Street 448 computer-city vicinity. However, no chainage, parcel list, facade-building schedule, project GIS boundary or georeferenced drawing was available in the public snippets. Do not infer that B06475 is included or that its facade is scheduled for alteration solely from the project title/corridor description.
- Important false-friend exclusion: the 2020 Yuncheng state-owned-enterprise reform document refers to 运城市五交化总公司 at “河东西街448号”, 58 mu, 178 tenants and a home-appliance market. This is not the same address as “红旗西街448号电脑城” and must not be merged into the B06475 identity chain without separate geographic evidence. Source: https://gxj.yuncheng.gov.cn/uploadfiles/202006/10/2020061015140867703221.pdf
- Decision: new urban-renewal design package is a potentially decisive route to obtain facade elevations and building lists for the corridor, more promising than repeated address-level merchant records. Next action: obtain the 2026-12-04 amended bill of quantities and the July design-service deliverable/award attachment, then search for a facade-building schedule or drawing sheet covering the computer-city segment. Keep B06475 class/footprint/GLB unchanged until a georeferenced match.

## B06475 Wayback acquisition execution gate (2026-12-08)

- The Wayback collector's unit tests are included in the `special-building-classification` CI command and passed in the workflow associated with commit `804236f`.
- Added an opt-in GitHub Actions job, `wayback-b06475-capture`, to acquire the four-tile footprint extent and upload the raw tiles, identify responses, summaries, and manifest as a 14-day artifact.
- The capture job runs only on a push whose commit message contains `wayback-evidence-capture`; ordinary pushes do not repeatedly download historical imagery.
- GitHub connector-created commits did not produce a workflow run in the observed run lookup, so no capture has been executed from this chat. To trigger it, push an empty commit from a normal Git client on this branch with message `wayback-evidence-capture`.
- This note does not assert that any imagery has been acquired. The capture job result and artifact must be inspected before using imagery as identity evidence.

## Capture trigger commit (2026-12-08)

- Trigger requested through the repository integration using the explicit commit-message token `wayback-evidence-capture`.
- Expected job: `wayback-b06475-capture`; expected artifact: `wayback-b06475-evidence`.
- Evidence status remains pending until the workflow completes and its artifact is inspected.

## Red Flag Street urban-renewal lead for B06475 (2026-12-08)

### Newly verified public records

- A project-approval listing dated 2026-05-26 identifies **红旗街历史街区城市有机更新项目**, project code `2605-140800-89-05-367829`, owner 运城市城市管理局, total investment RMB 24.9428m, planned period 2026-08 to 2027-03.
- The published scope description states a 12.7 km Red Flag Street segment, west starting at the 红旗西街与圣惠南路 intersection and extending east to the 运三高速东口收费站. Listed works include shop-signage renewal, facade finish systems/coatings, roof renewal, facade lighting, limited building demolition, steps, exposed-pipe treatment, electrical cabinets, landscape objects, benches, map signs, and fitness equipment. The public summary is partially redacted and is not a parcel/building schedule.
- A 2026-12-02 re-tender notice names 运城市城市管理局 as owner and sets a 2026-12-22 bid opening. A 2026-12-04 clarification says the bill of quantities was replaced and bidders must download the revised tender documents. The public attachment link redirects to a membership login; no BOQ rows, drawings, building IDs, or coordinates were obtained.
- A 2026-12-01 withdrawal notice for the prior tender says the process and construction contents were adjusted slightly. This means the revised BOQ is the controlling document to seek; the withdrawn version should not be used as final scope.

### Relevance and limits for B06475

- This is a high-value lead because its scope explicitly includes facade/roof/building-level work, unlike general street-renewal announcements.
- The stated project corridor begins at the 红旗西街与圣惠南路 intersection and runs east. B06475's derived WGS84 footprint center is approximately 110.981356E, 35.016314N. No authoritative coordinate for the project start/intersection or georeferenced project boundary has yet been tied to this point. Therefore inclusion/exclusion of B06475 remains **unresolved**.
- The 12.7 km corridor description is not proof that every building along the road is in scope; nor does the presence of facade-renewal quantities prove B06475 itself is one of the treated buildings.
- Next decisive records: revised 2026-12-04 BOQ, tender drawings/site plan, building/facade schedule, and the July 2026 design-service deliverable. Compare each listed chainage/building number to the B06475 footprint before changing its class or facade model.
- Sources:
  - Project approval summary (2026-05-26): https://www.ixbang.com/bid/detail/0127EF5BE419F7C3087DC617434DA217.html
  - Re-tender notice (2026-12-02): https://www.yfbzb.com/inviteBid/detail/20261202_653095137.html
  - Revised BOQ clarification (2026-12-04): https://www.yfbzb.com/inviteBid/detail/20261204_654121523.html
  - Prior tender withdrawal (2026-12-01): https://shanxi.jianyu360.cn/jybx/20261202_261201109846626.html
  - Official city-management field visit (2026-12-02), separately documents the completed rainwater culvert project at the 红旗西街/河东西街 intersection; this is adjacent infrastructure context, not proof of B06475 inclusion: https://www.yuncheng.gov.cn/doc/2026/12/02/648306.shtml

### Decision

- Add this project to the B06475 evidence queue, not to the confirmed identity list.
- Keep B06475 classification, footprint, and GLB unchanged pending a georeferenced boundary or explicit building/chainage entry.

## B06475 — Wayback timeout regression fixed; render gate passed (2026-12-08)

- The Wayback metadata identify request previously raised a read timeout after the imagery tile had been downloaded. The collector now treats identify metadata as supplemental: a metadata request failure is recorded in the per-tile manifest and metadata summary, while the already-downloaded tile is retained and the extent acquisition continues. The failed metadata state is explicit (`metadata_status=failed`, `selection_status=request_failed`, capture date unavailable); it is not silently treated as valid metadata.
- Regression test `test_metadata_timeout_keeps_tile_and_writes_manifest` now passes. It verifies that a simulated identify timeout does not discard the tile and that the manifest records the metadata failure. The fixture was corrected to return a valid metadata-layer endpoint before simulating the identify timeout.
- P0 loader workflow for commit `876fe1ea1fb40dec6c1c40aed044ae46f71bca85` completed successfully: special-building landuse audit, classification regression tests, geometry/Wayback collector tests, data-loader tests, all app tests and production build passed. Repo rules also passed.
- Render gate run `47958562381` is now fully complete: build job, real-GPU render job and baseline comparison job all completed with success. This confirms the render gate for this commit; it does not by itself establish any new B06475 identity evidence.
- Historical imagery capture has not yet been executed for this commit. No new B06475 tile or capture-date metadata is claimed here. The next action is to trigger the opt-in `wayback-b06475-capture` job using the required commit-message token and inspect its uploaded artifact before making any visual or classification decision.
- Decision unchanged: B06475 remains industrial/unverified in the project data. No classification, footprint, facade or GLB changes.


## B06475 — footprint-wide Wayback imagery acquired and inspected (2026-12-08)

- GitHub Actions P0 run `47961118392` completed successfully. The `wayback-b06475-capture` job completed acquisition and artifact upload. Artifact `wayback-b06475-evidence` (artifact ID `16123734036`, SHA-256 `6583dc83ba86ef0aadb601da818275cd2f61cc4f64c61ccdc379b078f1b77f48`) was downloaded and inspected.
- The manifest covers the full derived B06475 envelope at z18 with all four expected XYZ tiles per release: (211885,103819), (211886,103819), (211885,103820), and (211886,103820). It contains 28 tile records across seven Wayback releases: 2018-03-28, 2019-06-05, 2020-03-23, 2021-02-24, 2022-11-02, 2023-08-10 and 2024-08-15. All 28 JPEGs are present and have recorded byte counts and SHA-256 hashes. The catalog snapshot reports 199 catalog entries and 28 changed tile/release records for this extent.
- Metadata identify succeeded for 12/28 tile records and timed out for 16/28. Every failure is explicit in the manifest and summary (`metadata_status=failed`, `selection_status=request_failed`, capture date unavailable); imagery bytes remain present. Per-release metadata successes: 2018-03-28 3/4; 2019-06-05 1/4; 2020-03-23 0/4; 2021-02-24 0/4; 2022-11-02 1/4; 2023-08-10 3/4; 2024-08-15 4/4.
- The latest complete metadata set is Wayback release 2024-08-15. All four tiles select the 30cm Resolution Metadata layer; actual source imagery date is 2024-04-09, source WV02 / Maxar (Vivid Advanced), with reported source resolution 0.5 m and sampled resolution 0.3 m. Do not call 2024-08-15 the acquisition date. Other confirmed source dates include 2016-12-02 for matched 2018-release tiles, 2018-02-12 for one matched 2019-release tile, 2022-07-28 for one matched 2022-release tile, and 2023-04-29 for matched 2023-release tiles.
- First-pass visual inspection of the four-tile mosaics shows substantial neighborhood/building-form changes across the time series, especially between the 2020, 2021/2022 and 2023/2024 releases. An overlay of the derived WGS84 bounding rectangle (not the actual building polygon) is only a locator aid: the envelope covers multiple adjacent structures and open/road areas. The current artifact does not include the exact B06475 footprint polygon geometry needed to isolate its roof unambiguously from neighboring buildings. Therefore the visual changes cannot yet be attributed to B06475 itself.
- The imagery is adequate to establish a dated neighborhood-level change sequence and to support a next-step footprint overlay, but not yet a direct identity match. The OSM computer-city and residential polygon overlaps remain unresolved; neither the tile imagery nor the bounding-box overlay justifies a class change.
- Decision: preserve B06475's current industrial class as unverified; do not alter footprint, facade, or GLB. Next step is to retrieve the exact B06475 polygon/mesh footprint from the project's source geometry, transform it into the same WGS84/XYZ frame, overlay that polygon (not its envelope) on each dated mosaic, and then compare roof edges and parcel boundaries. Retry failed metadata separately only if needed; do not reacquire or discard already-saved imagery.
- Related CI: in the same P0 run, classification/geometry tests, data-loader tests, all app tests, production build, and the 69-building landuse audit all completed successfully. Repo rules run `47961118311` also passed.


## B06475 — exact source-footprint overlay on seven Wayback releases (2026-12-08)

- Retrieved the target's actual polygon from `app/public/data/buildings.json`, record `B06475` (height 10.8 m; local polygon has 34 vertices). This is the source geometry used by the project building dataset, not the approximate WGS84 envelope used for tile enumeration.
- Converted every polygon vertex using the project's documented local tangent transform (origin 110.99099E, 35.01529N; MX=91170.9631 m/degree; MY=110942.7496 m/degree) and overlaid the polygon in the same Web Mercator z18 pixel frame as the four-tile mosaics. The resulting footprint bounds reproduce the previously derived envelope: 110.9805036569–110.9820623769E, 35.0157737630–35.0170151240N. The polygon overlay is saved as `b06475_exact_footprint_timeseries.jpg` (seven releases, all four tiles each).
- Visual result: the 34-vertex outline consistently traces a long, narrow, irregular multi-wing building footprint along the southern/eastern edge of the large curved residential-block cluster. It is not the curved apartment-block ring itself; those neighboring buildings sit outside the target outline. The outline aligns with a roof/building strip visible in the 2018, 2019 and 2020 mosaics and remains spatially consistent through the 2021/2022/2023/2024 mosaics, although image sharpness and shadows vary. This is a much stronger footprint-level visual registration than the prior bounding-box locator.
- The imagery alone still does not reveal the target's legal name or use. The footprint is elongated and subdivided, and nearby commercial computer-city records at 红旗西街448号 have no georeferenced internal building schedule. The 48.19% overlap with the 公园道壹号 OSM residential polygon is not independently resolved by this overlay; the imagery shows a residential complex immediately north of the target footprint but does not establish cadastral membership. Likewise, the image sequence cannot by itself prove that the target is part of the computer city.
- Important temporal limit: 2024-08-15 is a Wayback publication release; the four matched metadata records identify the actual source imagery date as 2024-04-09. Metadata capture dates remain incomplete for 16/28 tiles. The visual series can support continuity/shape comparison, but not a fully dated construction chronology for every year.
- Decision: exact polygon-to-image registration is now achieved, and the target is visually separable from the neighboring curved residential blocks. Identity and functional class remain unresolved between the competing surrounding land-use clues. Keep current industrial class marked unverified; do not change class, polygon, facade or GLB. Next decisive evidence should be an authoritative parcel/building schedule or georeferenced facade plan for 红旗西街448号 / 公园道壹号, matched to this exact elongated footprint.


## B06475 — computer-city OSM polygon edge-position check (2026-12-08)

- Overlaid OSM way/376498939 (`电脑城`) on the 2024-08-15 Wayback release mosaic together with the exact 34-vertex B06475 building polygon. The commercial polygon boundary (green) intersects only a limited southern portion/edge of the target footprint (red); most of the elongated target footprint lies north/outside the current commercial polygon. This visual position is consistent with the exact area statistic of 393.58 m² / 10.6843% of the building footprint, and explains why the landuse audit labels the match `weak_overlap`.
- This does not prove the OSM commercial boundary is wrong: the target could be an adjacent building, an extension, or a building partly crossing a generalized/stale mapped land-use boundary. The overlay also does not establish whether the residential polygon boundary is current or cadastral.
- Decision: downgrade the computer-city polygon from a broad identity candidate to a weak edge-overlap/context clue. Do not assign B06475 to the computer-city polygon based on this intersection. Keep the residential overlap unresolved and retain current class as unverified pending authoritative parcel/building schedule evidence.
- Visual cross-check saved as `b06475_footprint_commercial_boundary.jpg`; red is the exact project footprint, green is OSM way/376498939, background is the 2024-04-09 source imagery published in the 2024-08-15 Wayback release.
