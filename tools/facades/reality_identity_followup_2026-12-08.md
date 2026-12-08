# Special-building identity follow-up — 2026-12-08

Branch: `fix/special-building-classification-evidence`
Base evidence artifact: workflow run `47968982408`, commit `ec54efdc4c3fe775aeb3083eff63c1ce1a252f96`.
Scope: B02293 and B05534. Evidence-only review; no classification, footprint, facade, or GLB changes.

## CI and render gate

- P0 loader/audit workflow for `ec54efdc`: passed, including data-loader tests, all app tests, production build, classification regression tests, exact OSM geometry tests, 69-building landuse audit, and repo rules.
- Render gate run `47968982471`: build, real-GPU render (`SHOT_GPU=1`), and baseline comparison all completed successfully.
- Audit artifact `special-building-landuse-audit`, ID `16126858876`, was downloaded and inspected. It contains the 69-building landuse CSV, industrial identity evidence JSON, and exact building/OSM geometry-conflict JSON.

## B02293 — former Salt Chemical No. 4 Plant site candidate; exact structure unknown

- Project model center: local X/Z `(1634.51, 18.32)` m; derived WGS84 approximately `111.008918E, 35.015125N`. Footprint area 4,220.23 m²; model height 10.4 m.
- OSM industrial-context evidence: `node/13476366218`, named `四厂`, tagged `railway=yard`, is 8.5 m from the target footprint and does not intersect it. This is a close site-context clue, not a footprint identity match.
- Public reporting identifies the former Yuncheng Salt Chemical Yuanmingfen Branch as Salt Chemical No. 4 Plant, established in the 1960s and historically producing sodium sulfate. Reporting describes the former plant parcel and railway siding, plus retained/reused industrial structures. The 2026 municipal asset-transfer notice separately names 盐化四厂 and 盐化铁路 among assets transferred for subsequent development.
- Sources:
  - https://www.xinhuanet.com/politics/2023-05/19/c_1129628257.htm
  - https://www.yunchengdaily.cn/content/2026-08/22/content_27114944.html
  - https://m12333.cn/policy/spede.html (运政办函〔2026〕4号; indexed 2026-04-20)
- Important limitation: none of these public reports supplies a georeferenced building-number plan that matches the 4,220.23 m² target polygon to a particular tower, workshop, warehouse, freight platform, or process structure.
- Decision: retain B02293 as a former Salt Chemical No. 4 Plant industrial-heritage site candidate. Exact building identity remains unknown. Do not promote to a specific retained structure without a georeferenced site plan, orthophoto match, or directly matching dated imagery.

## B05534 — exact full-footprint intersection with OSM South Wind Square polygon

- Project model center: local X/Z `(582.37, -1456.67)` m; derived WGS84 approximately `110.997378E, 35.028420N`. Footprint area 5,227.44 m²; model height 11.0 m.
- Exact geometry audit: target footprint is fully covered by OSM `way/255803272`, named `南风广场`, tagged `leisure=park`. Intersection area 5,227.44 m²; 100.00% of the building footprint, but only 4.7391% of the OSM polygon. Both polygons are valid.
- The separate 69-building landuse audit reports no qualifying selected landuse/amenity overlap for B05534. This is not contradictory: that audit evaluates a narrower set of landuse/amenity categories, while the geometry-conflict audit includes the general OSM square polygon.
- Public descriptions place South Wind Square around 河东街、人民路 and 禹都大道, and identify the square as a large public-space asset. Amap's published POI coordinate is in a different map datum (GCJ-02) from the project's derived WGS84 coordinate; do not compare them directly without datum normalization.
- Sources:
  - https://www.amap.com/place/B01670025Y
  - https://you.ctrip.com/sight/yuncheng397/135141.html
- Interpretation: this is a severe same-dataset geometry conflict requiring boundary/position validation, not proof that B05534 is a plaza building or should be classified as park/public space. The target occupies only a small fraction of the large OSM square polygon; stale, generalized, or misaligned geometry remains possible.
- Decision: keep B05534 unverified. Do not change its classification, footprint, facade, or GLB. Next decisive evidence is a surveyed square boundary/as-built plan or dated orthophoto registered to the exact target footprint.

## Next actions

1. Obtain a georeferenced former Salt Chemical No. 4 Plant plan or orthophoto and match B02293's full polygon to the retained industrial structures.
2. Resolve B05534's 100% footprint / 4.7391% parcel-area intersection against a surveyed South Wind Square boundary or dated orthophoto.
3. Preserve current model classes until direct footprint-level evidence supports a change.

## 2026-12-08 supplementary source check

- A local Yuncheng Daily report dated 2026-08-22 describes the Salt Chemical No. 4 Plant heritage activation area as a 52.7-mu core parcel plus a 30-mu railway spur corridor. It specifically mentions retained/repaired freight platforms and old factory buildings, alongside removal of low-efficiency idle structures. This strengthens the site-level industrial-heritage context for B02293, but the report provides no georeferenced building schedule or polygon-to-structure crosswalk; it does not resolve the target's exact structure identity.
  - Source: https://www.yunchengdaily.cn/content/2026-08/22/content_27114944.html
- The corresponding municipal implementation notice lists Salt Chemical No. 4 Plant and Salt Chemical Railway among assets transferred for the Salt Dream Corridor development. This confirms the asset/site context, not the identity of any individual modeled building.
  - Source: https://m12333.cn/policy/spede.html
- A search for public South Wind Square aerial footage found a 2022 drone-video listing, but no georeferenced orthophoto, surveyed park boundary, or dated plan that can be registered to B05534's exact 5,227.44 m² footprint. The footage listing is not suitable as footprint-level classification evidence.
  - Source: https://www.vjshi.com/watch/7554404.html
- Decision unchanged: B02293 remains an industrial-heritage site candidate with unknown exact structure identity; B05534 remains an unresolved OSM park-boundary conflict. No class, footprint, facade, or GLB changes are justified by these sources.

## 2026-12-08 South Wind Square public-works cross-check

- A 2026 municipal procurement notice lists the South Wind Square infrastructure maintenance/renovation project (investment code `2509-140800-89-01-616866`) with a reported total investment of RMB 19.429 million and construction procurement. Two awarded construction lots were published on 2026-07-29; the first lot's reported award amount is about RMB 13.7 million and the second about RMB 1.47 million. These are project/contract facts, not parcel-survey evidence.
  - Project listing: https://www.bidcenter.com.cn/zhaobiao/agencies_1194_140800_2/
  - Lot 1 contract notice: https://www.bidcenter.com.cn/news-433237567-4.html
  - Lot 2 contract notice: https://www.bidcenter.com.cn/news-433237572-4.html
- A 2024-12-06 municipal-media report describes previous South Wind Square works including ground-surface improvement, Phoenix sculpture restoration, and landscape-pool renovation. This confirms the site contains designed public-space infrastructure, but it does not establish whether the 5,227.44 m² B05534 footprint is a pavilion, service building, plaza structure, or a displaced/generalized OSM polygon.
  - Source: https://m.thepaper.cn/baijiahao_29572127
- The publicly indexed contract notices expose contract summaries and PDF previews, but the accessible text does not provide a georeferenced as-built plan, boundary coordinates, or a structure schedule. No coordinate-level linkage to B05534 can be made from these records.
- Updated decision: keep the B05534 conflict open. Do not reclassify the target as park or plaza, and do not alter its footprint. The decisive next source is the full technical tender/施工图 or a georeferenced as-built/orthophoto for the 2026 maintenance project.


## 2026-12-08 historical visual-source review — Salt Chemical No. 4 Plant

- The 2022-09-27 photo report “运城新打卡地！盐化工业遗址一览” explicitly identifies the location as the former Yuncheng Salt Chemical Yuanmingfen Branch / Salt Chemical No. 4 Plant. Its text states that the illustrated “before” photographs were taken in early 2019; the page includes several ground-level and elevated oblique views of the old brine/sodium-sulfate stockpile area, conveyor/pipeline structures, small brick utility buildings, and nearby workshop fabric.
  - Source: https://www.sohu.com/a/588235054_238096
  - Direct image examples: https://p1.itc.cn/q_70/images03/20220927/ad138c8075d34e78a816940fe6bb927f.jpeg ; https://p3.itc.cn/q_70/images03/20220927/9626c5d1e00d4e0390573b8c3c5ec2fa.jpeg ; https://p9.itc.cn/q_70/images03/20220927/6bf33c4086154e7cae5df63c87d8fbd9.jpeg ; https://p0.itc.cn/q_70/images03/20220927/54bb52c8df6a43e1b9c21eb8268a73b7.jpeg
- A separate stock-footage listing describes a 2022-09 aerial video of the “山西运城盐工业文化博览园” / Salt Chemical No. 4 Plant, with listed resolution 5472×3078 at 29.97 fps. The listing confirms that a potentially useful aerial source exists, but the public page exposes only a low-resolution puzzle/preview image; the full video requires licensing and was not obtained or inspected.
  - Source: https://www.vjshi.com/watch/9113859.html
- The 2026-05-17 Shanxi government news repost confirms the Salt Dream Corridor east-section concept plan and says the former No. 4 Plant's old workshops are being preserved/renovated, with factory strengthening/removal and platform/station improvements underway. It does not publish the concept-plan drawing or a building-level schedule.
  - Source: https://www.dt.gov.cn/dtszf/sxyw/202605/b0ff30000328483db373d0bb497e289b.shtml
- Evidence assessment: these are useful site-level visual and chronology references, but the accessible 2019 images are oblique ground photography, not georeferenced orthophotos; the 2022 aerial video has not been acquired. None can currently be registered against B02293's 4,220.23 m² polygon. No direct identity match is established.
- Decision unchanged: B02293 remains a former Salt Chemical No. 4 Plant industrial-heritage site candidate with unknown exact structure identity. No classification, footprint, facade, or GLB changes.


## 2026-12-08 documentary asset-inventory cross-check — Salt Chemical No. 4 Plant

- A publicly disclosed 2019 asset appraisal report for the proposed acquisition of Nanfeng Chemical's Yuanmingfen Branch provides a contemporaneous (2019-09-30 valuation baseline) inventory of production and auxiliary building types. It names, among others, evaporation workshops, packaging-bag warehouse, recovery/exhaust-gas/water-supply pump houses, centrifuge workshop, fluidized-bed workshop, boiler house and control room, softened-water workshop, wastewater-recovery pump house, canopies/railway freight-shed structures, office and staff housing; it also lists process structures and equipment including tanks, channels, a desulfurization steel tower, boilers, evaporators and a turbine-generator set.
  - Source: https://static.cninfo.com.cn/finalpage/2019-12-07/1207144099.PDF (asset appraisal report, 中企华评报字（2019）第4507号; see printed pages 7–10 and the asset/land inventory)
- The report identifies the assessed entity as Nanfeng Chemical Yuanmingfen Branch, predecessor to the 1971 Yuncheng Salt Chemical Bureau No. 4 Plant, and gives its operating address as 银湖东路33号. It lists 39 land-use parcels and areas, but the publicly extracted schedule does not include parcel boundary coordinates or a map that crosswalks individual building footprints to those parcels. It also describes multiple production workshops and auxiliary buildings, but does not give the 4,220.23 m² B02293 polygon a unique asset name or matching measured area.
- This report is a stronger primary documentary inventory than general media descriptions and supplies candidate industrial building types for future visual matching. It is not a building-level geospatial identity match; do not infer that B02293 is an evaporation workshop, warehouse, or other named asset based on area/context alone.
- A Yuncheng municipal notice published 2026-11-02 states that the “盐梦长廊（东段）基础设施项目” was adjusted from an annual construction project to a preliminary-stage project. This is a schedule/status clarification for the wider east-section project; it does not negate separate site activation work already reported at the former No. 4 Plant, but cautions against treating the wider infrastructure plan as an already-built as-built source.
  - Source: https://www.yuncheng.gov.cn/doc/2026/11/02/642980.shtml
- Decision unchanged: B02293 remains a former Salt Chemical No. 4 Plant industrial-heritage site candidate with unknown exact structure identity. No classification, footprint, facade, or GLB changes.


## 2026-12-08 land-appraisal and parcel-register cross-check — Salt Chemical No. 4 Plant

- A separate public disclosure, the 2019-12-24 reply to the Shenzhen Stock Exchange inquiry letter, reproduces the land appraisal results schedule prepared by Shanxi Guoshengyuan Land Valuation Co., report 晋国昇元地评字（2019）061号, valuation date 2019-09-30. It explicitly identifies:
  - Parcel 37: 元明粉分公司四部北区, certificate 运政国用(2009)第00375号, 123,970.82 m², industrial use, actual/assessed plot ratio 0.10, unit valuation RMB 284/m².
  - Parcel 38: 元明粉分公司四部南区, certificate 运政国用(2009)第00376号, 76,777.66 m², industrial use, actual/assessed plot ratio 0.01, unit valuation RMB 284/m².
  - Both are located at 银湖东街中段南侧. The land appraisal table calls these parcels 37 and 38; the separate asset-appraisal report's land list numbers the same two land-use rights as entries 35 and 36. These are different schedule numbering systems, not contradictory parcel identities.
  - Source: https://static.cninfo.com.cn/finalpage/2019-12-24/1207187904.PDF (reply dated 2019-12-24; land appraisal result schedule)
- The same disclosure states the 39 assessed land parcels total 1,038,022.37 m² and RMB 252.0945 million. It explains that the land appraisal used market-comparison and benchmark-land-price coefficient methods, with the final value based on equal weighting. The document provides valuation/use/area data but no cadastral boundary coordinates or parcel map in the accessible disclosure.
- The 2019-12-07 asset appraisal report independently lists the same land-use rights as entries 35 and 36, with the same certificate numbers, names, locations and areas:
  - Source: https://static.cninfo.com.cn/finalpage/2019-12-07/1207144099.PDF
- This cross-check strengthens the documentary identification of the former No. 4 Plant's north/south land blocks and confirms industrial-use status at the 2019 valuation date. It still does not establish that B02293 lies inside either parcel: no georeferenced parcel boundary is supplied, and the two parcels' combined area is not a substitute for boundary geometry.
- B02293 decision remains unchanged: former Salt Chemical No. 4 Plant industrial-heritage site candidate; exact structure and parcel membership unverified. Do not alter class, footprint, facade, or GLB without a registered cadastral map, surveyed site plan, or directly matching orthophoto.

## CI verification — commit 674ea5f1

- Repo rules run 47978306499: success.
- P0 loader tests run 47978306527: success.
- Render gate run 47978306506: success, including build, real GPU rendering (SHOT_GPU=1), and baseline comparison.
- Downloaded and inspected report artifact gate-report-47978306506 (artifact 16132177858). Report contains 12/12 shots with status ok; 0/12 failed; no missing shots. All per-shot dFLIP deltas are within 0.015; luma p50 delta is within 2.0 and saturation delta within 0.01 for every shot.
- Artifact report: gate.md and gate.json in workflow artifact gate-report-47978306506. This is the first fully confirmed successful real-GPU gate for the current evidence-only HEAD 674ea5f1.
