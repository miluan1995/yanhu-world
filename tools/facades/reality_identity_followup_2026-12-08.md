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

## 2026-12-08 title-certificate and transfer-chain cross-check — Salt Chemical No. 4 Plant

- The 2019 transaction/property disclosure identifies house ownership certificate 运城市房权证市辖区字第11216556号, located at 银湖东街中段南端（元明粉分公司四厂）, with a registered building area of 13,714.84 m² and Nanfeng Chemical Group Co., Ltd. as the disclosed holder at the 2019-09-30 valuation baseline.
  - Source: https://static.cninfo.com.cn/finalpage/2019-12-07/1207144099.PDF and the related transaction/property-rights disclosure dated 2019-12-07.
- The same 2019 property schedule lists 21 building-property items and states that all except item 1 were mortgaged to Shanghai Pudong Development Bank, Yuncheng Branch. Certificate 11216556 is item 2; therefore it was within the disclosed mortgage scope at that baseline. This is historical status only; it does not establish whether or when the mortgage was discharged.
- The 2019 land appraisal identifies certificates 运政国用(2009)第00375号 (No.4 Plant north block, 123,970.82 m²) and 运政国用(2009)第00376号 (No.4 Plant south block, 76,777.66 m²). The appraisal's rights-status note states that all assessed land parcels except entries 33 and 34 were mortgaged to Shanghai Pudong Development Bank, Yuncheng Branch; these two certificates therefore fell within the disclosed mortgage scope at the appraisal baseline.
  - Source: https://static.cninfo.com.cn/finalpage/2019-12-24/1207187904.PDF
- The 2021-04-16 exchange-inquiry response states that transfer registration remained incomplete for 12 land certificates and 21 house certificates relating to the Yuanmingfen Branch disposal, with a reported book value of RMB 92.63 million. The response does not enumerate the certificate numbers; it cannot establish that 00375, 00376, or 11216556 were among the pending certificates.
  - Source: https://static.cninfo.com.cn/finalpage/2021-04-16/1209699926.PDF
- The 2021-11-12 asset-delivery confirmation transferred the disposed assets' rights, obligations, liabilities and risks to Zhongtiaoshan Group from the delivery date, while requiring continued cooperation on outstanding delivery/registration formalities. The 2022 continuing-supervision opinion still stated that transfer procedures for disposed assets were being processed. This establishes contractual/economic delivery, not completion of every land/house registration.
  - Source: https://static.cninfo.com.cn/finalpage/2022-04-21/1213001199.PDF
- The 2024 annual report (published 2025-04-25) states that, as of the report date, some land/house title-certificate change procedures among the disposed assets remained incomplete. It does not identify the specific certificate numbers, so it cannot be attributed to 00375, 00376, or 11216556 individually.
  - Source: https://disc.static.szse.cn/disc/disk03/finalpage/2025-04-25/a58f36ff-1899-4cf2-9c8d-4fcb655b2d9d.pdf
- The 2025 annual report review did not locate a certificate-number-level update for these three certificates. Absence of a specific update is not evidence that registration or mortgage release has been completed.
- Spatial limitation: the published schedules provide certificate identifiers, registered areas, locations and historical rights-status notes, but no cadastral polygon, boundary coordinates, building subdivision plan, or certificate-to-individual-model-building crosswalk. The 13,714.84 m² certificate area is not a single-building footprint and must not be substituted for B02293's 4,220.23 m² footprint.
- Decision unchanged: B02293 remains a former Salt Chemical No. 4 Plant industrial-heritage site candidate; exact structure identity and parcel membership remain unverified. No class, footprint, facade, or GLB changes.

## Final CI verification — commit 7281185e

- Commit: https://github.com/miluan1995/yanhu-world/commit/7281185e6fc045bef69bc94ad11add61c237ce20
- P0 loader tests run 47980649856: completed successfully.
- Repo rules run 47980649773: completed successfully.
- Render gate run 47980649770: build, real GPU render, and baseline comparison all completed successfully.
- Downloaded and inspected report artifact gate-report-47980649770 (artifact 16134936945). It reports 12/12 shots status ok, 0/12 failed, and no missing shots. All per-shot dFLIP deltas are <= 0.015; luma p50 deltas are <= 2.0; saturation deltas are <= 0.01.
- Downloaded render artifact gate-renders-47980649770 (artifact 16134731723) and visually inspected the 12 rendered views. The artifact contains the expected aerial, causeway, junction, platform, street, temple, eye-level and citywide shots. This is a completed visual-gate result, not a substitute for B02293/B05534 identity evidence.
- Branch remains fix/special-building-classification-evidence. Evidence-only update; no code, model classification, footprint, facade, or GLB changes. No main-branch operation, merge, or PR.

## 2026-12-08 cadastral-document acquisition route — access and eligibility

- A targeted search of Yuncheng municipal public-government pages did not locate a publicly downloadable cadastral map, subdivision plan, house floor plan, or survey drawing for certificates 11216556, 00375, or 00376. This is a search result, not proof that the archive records do not exist.
- Under the national Interim Measures for Inquiry into Real Estate Registration Materials, rights holders and legally qualified interested parties may apply to inspect/copy registration materials; interested-party applications require identity and evidence establishing the relevant legal interest. Registration materials are not generally obtainable by treating a private modeling/research project as an unrestricted public-information request.
  - Sources: https://www.moj.gov.cn/pub/sfbgw/flfggzbmgz/202101/t20210105_146368.html ; https://ghhzy.yq.gov.cn/yqgtbdc/zcfg/202405/t20240524_1897457.html
- The Yuncheng municipal portal publishes the government service hotline 0359-12345. This is a verified general contact route, not a verified direct number for the Yuncheng real-estate registration archive.
  - Source: https://www.yuncheng.gov.cn/doc/2019/11/04/25222.shtml
- Practical acquisition path:
  1. Ask the Yuncheng 12345 hotline for the current responsible real-estate registration service hall/archive and the exact application procedure for historical registration materials.
  2. If an authorized rights holder or legally qualified interested party can apply, request copies/search of the historical registration file by certificate number: house certificate 运城市房权证市辖区字第11216556号; land certificates 运政国用(2009)第00375号 and 运政国用(2009)第00376号.
  3. Specify the needed records: cadastral/parcel map, house floor plan or subdivision plan, cadastral survey/house survey成果表, registration application attachments, and historical mortgage/transfer registration entries. Ask for digital copies or certified copies where legally available.
  4. If the applicant has no qualifying legal interest, do not misrepresent one. Continue through public corporate disclosures, planning/project procurement attachments, public archives, and voluntary authorization from the current rights holder.
- Decision unchanged: this procedural finding does not identify B02293 or establish its parcel membership. No model classification, footprint, facade, or GLB changes.

## 2026-12-08 historical site-design image review — former No. 4 Plant / Salt Lake Industrial Heritage Site

- Opened the 2022-09-27 Sohu photo report and inspected its embedded “盐化工业遗址设计图” image directly:
  - Article: https://www.sohu.com/a/588476126_121123732
  - Design image: https://p5.itc.cn/q_70/images03/20220927/d52f268fdda948de8facb2eaae346a56.jpeg
- The design rendering visibly depicts a large roofed industrial shed/building behind the water-salt stockpile landscape, a colorful sloped embankment, a water body, roadside frontage labelled 滨湖路, a group of cylindrical tanks at the left, and a tall vertical stack/tower near the roofline. This is a useful visual inventory of the industrial-heritage landscape and its relative arrangement.
- The same article text says the water-salt stockpile was east of the dissolution workshop, approximately 160 m × 120 m × 28 m, and that the 2020 environmental remediation transformed it into the present landscape water feature. It identifies the former Yuanmingfen Branch as the former No. 4 Plant and dates the industrial lineage to 1971.
- A separate embedded site photograph shows the multicolored slope and a cylindrical stack/tower behind it:
  - https://p2.itc.cn/q_70/images03/20220927/7d4a2ef057d24d4b8c7d337fee9ac52b.jpeg
- Evidence grade and limitation: the “design drawing” is an oblique conceptual rendering, not a surveyed site plan, orthophoto, or georeferenced as-built. Perspective, illustrative landscaping, and unlabelled building footprints prevent reliable coordinate registration. The tower and roof mass are candidate visual anchors only; no direct match to B02293's 4,220.23 m² polygon is established.
- Public project-status cross-check: Yuncheng Government's official notice (document number 运政办函〔2026〕32号, dated 2026-09-24) says the Salt Dream Corridor east-section infrastructure project was changed from an annual construction project to a preliminary-stage project. Therefore this wider corridor project must not be used as evidence that its full design has been built.
  - Source: https://www.yuncheng.gov.cn/doc/2026/11/02/642980.shtml
- The Yuncheng government procurement page currently lists general municipal procurement notices but no No.4 Plant-specific design/施工图 package in the visible first page. This does not prove no such package exists elsewhere in the procurement or public-resource-trading systems.
  - Source: https://www.yuncheng.gov.cn/zwgk_1/zdly/zdxmjs/zbtbxx/index.shtml
- Decision unchanged: use the design image only as a visual reference for future manual matching against dated aerial imagery; do not change B02293 class, footprint, facade, or GLB.

## 2026-12-08 No.4 Plant operational-to-heritage transformation chronology

### Dated public evidence

- 2022-09-27 Sohu field-visit report, with the site's introductory panel transcribed in the article:
  - The site is the former Yuanmingfen Branch / former Salt Chemical No.4 Plant; the No.4 Plant was established in 1971, and the water-salt stockpile began in 1968.
  - The dissolution workshop is described as occupying about 65 mu; the water-salt stockpile lay east of that workshop and measured about 160 m east-west × 120 m north-south × 28 m high, with more than 500,000 tonnes of stored material at its peak.
  - The article states that the Yuanmingfen production line stopped in September 2020 and the stored water-salt material was removed; the water-salt yard then underwent ecological remediation in August 2022 by 运城市住建投资建设有限公司.
  - By the September 2022 site visit, the former stockpile had become a landscape pond of roughly the same 160 m × 120 m dimensions, with a multi-sided timber boardwalk, pavilions, landscaped slope and lookout area.
  - Source: https://www.sohu.com/a/588476126_121123732 (third-party local-media field report; useful for dated visual/site description, not a cadastral or as-built record).
- A separate 2026 republished industry article describes the No.4 Plant transition since 2020:
  - About 52.7 mu core site plus the railway spur area underwent waste removal and landscape maintenance.
  - The desulfurization tower and operating platforms were retained after internal hazardous-media removal and structural/corrosion inspection; the freight platform and some factory buildings were reinforced/repaired.
  - The tower and loading platform were adapted into the “盬畔·星空” outdoor cultural space; the old stockpile was converted to a clear-water pond; old factory buildings were repurposed for cultural-tourism uses.
  - Source: https://www.hexinggc.com/zaishengdongtai/595.html (secondary republished industry content; use as a lead, not as a substitute for owner-issued completion records).
- The same 2026 report gives a useful asset-retention lead: tower, operating platforms, freight platform and some old factory buildings are specifically named as retained/adapted elements. It does not provide building IDs, coordinates, footprints, or a structure-by-structure retention schedule.

### Modeling consequences

- Split the site timeline into at least three states: (1) operational industrial plant / pre-September 2020; (2) post-stockpile clearance and August 2022 landscape remediation; (3) subsequent heritage activation and adaptive reuse.
- The 160 m × 120 m pond is a transformed water-salt stockpile footprint, not an original industrial building footprint. Do not classify a current pond/boardwalk/slope as an original factory building.
- The 52.7-mu core site and railway-spur area are broad project extents, not parcel boundaries and not a coordinate crosswalk to any of the 69 model building IDs.
- Retained desulfurization tower / freight platform / workshops are candidate identity anchors for later dated-aerial matching, but there is no evidence yet linking any one of them to B02293 or another audited polygon.
- Next evidence needed: owner-issued or government-issued site plan, demolition/retention schedule, construction or completion drawings, and georeferenced dated aerial imagery spanning 2019–2026.
- Decision unchanged: do not alter B02293, B05534, B06475 or any other building's class, footprint, facade, or GLB based on these broad site-level sources alone.

## 2026-12-08 2026 No.4 Plant activation: project-operator and site-scope clarification

- Yuncheng Daily's 2026-08-22 report identifies the current site operator/asset activation lead as 运城发展投资集团有限公司, with the event delivery undertaken jointly with the municipal culture and tourism bureau. It states that following the orderly transfer of Shanxi Coking Coal / Yuncheng Salt Chemical Group assets, the group carried out:
  - environmental cleanup, waste removal and greening on the 52.7-mu core site and 30-mu railway-spur corridor;
  - orderly demolition of low-efficiency idle buildings;
  - reinforcement/repair of freight platforms and old factory buildings;
  - supporting misting landscape and security-monitoring facilities on the core activity platform.
  - Source: https://www.yunchengdaily.cn/content/2026-08/22/content_27114944.html (local newspaper report; useful for operator and current site works, not a cadastral/as-built drawing).
- Yuncheng Daily's 2026-07-17 report independently confirms the former No.4 Plant / 河东记忆片区 as the venue and says old factory steel frames, idle workshops and equipment were used as the stage setting:
  - Source: https://www.yunchengdaily.cn/content/2026-07/17/content_27110505.html
- Distinguish two different work packages / time layers:
  1. August 2022 water-salt stockpile ecological remediation: publicly attributed to 运城市住建投资建设有限公司; scope described specifically as the former water-salt stockpile converted into a pond, boardwalk, pavilions and slope lookout. Source: https://www.sohu.com/a/588476126_121123732 (local media field report).
  2. Later No.4 Plant heritage activation / 2026 operations: attributed in Yuncheng Daily to 运城发展投资集团有限公司 after orderly asset transfer; scope described as the 52.7-mu core site and 30-mu railway-spur corridor, with low-efficiency building removal and selected freight platforms / old factory buildings retained and repaired.
- A 2022 mid-year major-information disclosure confirms 运城市住建投资建设有限公司 is a wholly state-owned company whose shareholder is the Yuncheng SASAC; its stated business includes municipal infrastructure and urban renewal. It does not identify the water-salt yard contract, designer, contractor or completion package:
  - Source: https://gxj.yuncheng.gov.cn/uploadfiles/202209/06/2022090609510920229475.pdf
- Search of Yuncheng municipal government construction-completion information and exact-name procurement queries did not locate a publicly indexed contract award, design drawing set, as-built plan or completion acceptance package specifically for the August 2022 water-salt yard remediation. This is a bounded search finding, not proof that records do not exist.
- Updated evidence strategy:
  - For the 2022 pond, pursue the project owner / company archives of 运城市住建投资建设有限公司; request project name, approval/filing code, design institute, contractor, completion acceptance and site plan.
  - For the later heritage activation, pursue 运城发展投资集团有限公司 and the municipal culture/tourism bureau for the 52.7-mu + 30-mu site boundary, demolition/retention schedule, platform repair drawings and event-platform as-built plan.
  - Do not conflate the two companies or treat their scopes as one continuous construction contract.
- Geometry consequence: 52.7 mu and 30 mu are reported project areas, not cadastral polygons; the 160 m × 120 m pond is a transformed former stockpile, not an industrial-building footprint. No audited building ID can yet be matched to a named retained structure.
- Decision unchanged: no building-class, footprint, facade, or GLB changes for B02293, B05534, B06475, or other audited buildings.

## 2026-12-08 retained-asset hierarchy and future-use caution

- The 2026-08-22 Yuncheng Daily report provides a stronger retention statement than earlier secondary summaries: 运城发展投资集团 states that the desulfurization tower and old production equipment were completely retained as industrial-heritage elements. The same report says low-efficiency idle buildings were orderly demolished, while freight platforms and old factory buildings were reinforced/repaired. These are distinct treatment classes and should not be collapsed into a single “retained buildings” category.
  - Source: https://www.yunchengdaily.cn/content/2026-08/22/content_27114944.html
- The 2026-08-07 industry article provides more detailed intervention descriptions: internal media were harmlessly removed; tower/operating platforms underwent steel-structure load-bearing and corrosion checks; freight platform and some factory buildings received reinforcement/repair; the tower and loading platform were adapted as an outdoor cultural venue. Treat this as secondary technical narrative pending owner-issued drawings or acceptance records.
  - Source: https://www.hexinggc.com/zaishengdongtai/595.html
- Asset treatment categories for future GIS/model audit:
  1. Explicitly retained heritage equipment: desulfurization tower and old production equipment (site-level statement; individual equipment inventory/coordinates absent).
  2. Repaired/adapted industrial structures: freight/loading platform, operating platforms, some old workshops/factory buildings (specific structure IDs and geometry absent).
  3. Removed structures: low-efficiency idle buildings, with no public demolition schedule or parcel/building IDs found.
  4. Landscape conversion: former water-salt stockpile changed into pond, boardwalk, pavilions and lookout slope; not an original building footprint.
  5. Planned future transport: the 2026 report says a sightseeing train on the Salt Chemical railway spur is a future plan to connect cultural-tourism nodes. Do not model this as an operating train service or completed track adaptation without later evidence.
- The same report mentions future 真人CS and themed dining uses as forthcoming, not completed facts. Keep these as planned/announced use only.
- No public building-by-building retention schedule, georeferenced site plan, equipment inventory, or completion/as-built drawing was located in this search. The current evidence supports site-level treatment classes only.
- B02293 remains unmatched to any named tower, platform, workshop, or stockpile structure. B05534 remains a separate South Wind Square geometry conflict. B06475 remains unresolved industrial/residential edge overlap. Do not alter classifications, footprints, facades or GLBs.

## 2026-12-08 2019 pre-remediation photographic anchors — No.4 Plant

- Opened the 2022-09-27 Sohu field report and followed its embedded photographs explicitly captioned as taken in early 2019. This is a stronger pre-remediation visual source than the later conceptual rendering because it shows actual site conditions before the August 2022 water-salt-yard landscape conversion.
  - Article and image index: https://www.sohu.com/a/588235054_238096
  - 2019 photograph A (yard access / buildings / stockpile / pipe or conveyor bridge): https://p1.itc.cn/q_70/images03/20220927/ad138c8075d34e78a816940fe6bb927f.jpeg
  - 2019 photograph B (stockpile, conveyor and brick service building): https://p3.itc.cn/q_70/images03/20220927/9626c5d1e00d4e0390573b8c3c5ec2fa.jpeg
  - 2019 photograph C (elevated wide view of stockpile, long conveyor/loading structures, small workshops, distant salt-lake edge): https://p9.itc.cn/q_70/images03/20220927/6bf33c4086154e7cae5df63c87d8fbd9.jpeg
  - 2019 photograph D (closer elevated view of stockpile and conveyor/transfer equipment): https://p2.itc.cn/q_70/images03/20220927/123ad607c1424880a46f68d5c446cb0d.jpeg
  - 2019 photograph E (small flat-roofed utility building, road and edge of stockpile enclosure): https://p5.itc.cn/q_70/images03/20220927/91d14e1a9e62423eb3555ff0ec703d53.jpeg
  - 2019 photograph F (long low industrial shed, sloped concrete channel/road, larger process building and vertical stack): https://p0.itc.cn/q_70/images03/20220927/54bb52c8df6a43e1b9c21eb8268a73b7.jpeg
- Visual observations (not yet georeferenced):
  1. The water-salt stockpile was enclosed/covered in green netting and was adjacent to an extensive conveyor/transfer system.
  2. Several low-rise utility/process buildings and at least one long low shed sat around the stockpile edge.
  3. A cylindrical vertical stack is visible behind the stockpile/low-rise sheds in multiple frames; this is a possible visual anchor but cannot be equated to the later-described desulfurization tower without a direct match.
  4. A separate larger process building with rooftop equipment is visible in the wide view; its identity is not stated.
  5. The distant salt-lake shoreline appears in elevated photographs, providing a broad orientation cue, but camera locations, bearings, focal lengths and control points are unknown.
- The article text identifies the dissolution workshop as about 65 mu and the stockpile east of it as roughly 160 m × 120 m × 28 m. These are site-level dimensions; they are not building footprint measurements.
- These 2019 photos predate the 2020 shutdown/stockpile clearance and 2022 remediation, but the article does not provide exact camera coordinates or capture dates beyond “early 2019”. Do not use them as georeferenced survey imagery.
- Candidate-matching protocol: use the stockpile boundary and conveyor alignment as a historical scene signature; search dated orthophotos/Wayback tiles around 2018–2020 for the same configuration; then compare the long shed, small brick service building, larger process building and stack positions. Require at least two independent spatial anchors before assigning a model ID.
- Current status: these photos strengthen the historical visual inventory, but do not establish a match to B02293 or any other audited building. No class, footprint, facade or GLB change authorized.

## 2026-12-08 historical organizational structure and project-record search

- The 2019 asset appraisal report provides a more precise corporate/site history:
  - The former 运城盐化局第四厂 was established in 1971.
  - In September 1999 it merged with former No.3, No.7 and No.8 plants to form the Yuanmingfen Branch.
  - In September 2013 the Yuanmingfen Branch merged with the former raw-materials branch to form the reorganized Yuanmingfen Branch.
  - The 2019 report lists three refined-salt workshops, water/steam workshop, dissolution workshop, electrical/instrument workshop and finished-products workshop (seven workshops in total).
  - The report identifies the branch's business as production/sale of Yuanmingfen, water-salt, raw salt, magnesium sulfate and magnesium chloride.
  - Source: https://static.cninfo.com.cn/finalpage/2019-12-07/1207144099.PDF
- The 2022-09-27 site report independently says the dissolution workshop occupies about 65 mu and the former water-salt stockpile was east of it. The 2019 corporate report's seven-workshop list is an organizational inventory, not a georeferenced list of seven separate building footprints. Do not infer seven model building IDs from seven workshop names.
  - Source: https://www.sohu.com/a/588235054_238096
- Targeted public-web searches for exact phrases “水硝料场 生态环境整治”, “盐化工业遗址 运城建投 招标”, “盐化四厂 货运月台 加固 修缮”, and “盬畔·星空 设计 施工 中标” surfaced the two site-report sources but no primary procurement notice, award, design contract, contractor announcement, completion acceptance or georeferenced drawings for the 2022 pond works or later freight-platform repair.
- This is a search-bounded negative result, not proof that project records are absent. Likely next route is direct public-information inquiry to the relevant state-owned asset operators / competent archive holders, asking for project title, approval number, design unit, construction unit, completion date and as-built plan.
- Identity implication: former No.4 Plant and later Yuanmingfen Branch are related but not identical organizational labels. The 1999/2013 consolidations mean an old building's original workshop name may not map one-to-one to the 2019 branch organizational chart.
- No new spatial control point, surveyed coordinate, cadastral polygon or building-ID crosswalk was found in this round. The 2019 photos remain oblique visual evidence only.
- Decision unchanged: no classification, footprint, facade, or GLB changes.


## 2026-12-08 potential archive-custodian lead — Yuncheng Salt Chemical Design Institute

- The official National Enterprise Bankruptcy and Restructuring Case Information Network publishes a Yuncheng Salt Chemical Design Institute Co., Ltd. liquidation notice. Yuncheng Yanhu District People's Court case (2026) Jin 0802 Po No.1 accepted the bankruptcy-liquidation application on 2026-02-25 and appointed Shanxi Yinghang Law Firm as administrator. The administrator's creditor-claim notice was published 2026-06-22; it lists the administrator's office address and contact for case-related matters.
  - Official case notice: https://pccz.court.gov.cn/pcajxxw/pcgg/ggxq?id=6cbdbc7ca1154ebc923d3784e4ad3f62
- Targeted exact-name searches did not establish that this design institute designed the former Salt Chemical No.4 Plant, held its original design drawings, or retained its historical project archives. The company's name and chemical-engineering business profile alone are not proof of a project relationship. Treat this only as a possible archive-custodian lead, not as evidence about any building.
- The public notice is a creditor-claim announcement, not a public archive-access invitation. Do not present the administrator's contact as permission to obtain non-public files. Any inquiry should be narrowly framed as asking whether the debtor's inventory includes No.4 Plant / Yuanmingfen Branch drawings or project files, and what lawful access route exists; provide no false creditor or stakeholder status.
- If relevant archives are confirmed in the debtor's asset/inventory records, request only materials that can lawfully be disclosed or accessed with authorization: general site plan, workshop/equipment layout, process-flow drawings, building schedules, drawing registers, and project dates. Record file title, drawing number, revision/date, scale, coordinate basis and any confidentiality/access restriction before using them.
- A separate general court-facing procedure document describes the kinds of corporate asset inventories and records a bankruptcy debtor may be required to provide, but it is not a case-specific inventory for this design institute and cannot prove that drawings are held. Do not infer possession from generic bankruptcy procedure.
- Research decision: this lead improves the route for asking who may hold historical engineering records, but it yields no new geospatial control point, structure identity, or model crosswalk. B02293 remains unmatched; B05534 and B06475 decisions remain unchanged. No classification, footprint, facade, or GLB changes.


## 2026-12-08 bankruptcy-publication follow-up — archive inventory not yet public

- Rechecked the official National Enterprise Bankruptcy and Restructuring Case Information Network using the exact debtor name and case number (2026) Jin 0802 Po No.1. The publicly indexed case-specific notice located remains the 2026-06-22 creditor-claim announcement, published by the administrator. It confirms court acceptance on 2026-02-25, administrator appointment, the creditor-claim process and the first creditors' meeting scheduled for 2026-06-30.
  - Official notice: https://pccz.court.gov.cn/pcajxxw/pcgg/ggxq?id=6cbdbc7ca1154ebc923d3784e4ad3f62
- Exact-name searches for case-specific asset inventory, property list, archive catalogue, asset disposal, project register and supplementary administrator announcements did not surface a public inventory or a document naming the former Salt Chemical No.4 Plant / Yuanmingfen Branch. This is limited to indexed public results; it does not establish that the administrator has no such records or that no later non-indexed filing exists.
- The notice's direction that debtors or property holders deliver property to the administrator does not itself prove that engineering archives have been identified, preserved, or included in the estate. A separate generic court notice describing document handover duties is not case-specific evidence and is not used to infer that this debtor holds No.4 Plant drawings.
- Recommended next contact is a narrow records-location inquiry to the administrator, not a request for unrestricted access: ask whether the debtor's asset inventory, custody register, drawing register, or project archive catalogue contains entries for “运城盐化局第四厂”, “盐化四厂”, “元明粉分公司”, “元明粉分公司四部”, or the former No.4 Plant site at 银湖东街. Ask what authorization or lawful public-disclosure process would apply before requesting copies. Do not claim creditor status or any legal interest that is not held.
- If the administrator confirms relevant records exist, prioritize a drawing index and metadata first (title, drawing number, date/revision, scale, coordinate/grid basis, project owner and designer); then request only lawfully accessible general site plans, workshop layouts, process/equipment layouts, or building schedules. A drawing without coordinate basis or a known site control point may still be useful for relative layout but cannot alone georeference B02293.
- Evidence result: no new plant project name, designer assignment, drawing number, geospatial control point, or building-ID match found. B02293 remains unmatched; B05534 and B06475 remain unchanged. No classification, footprint, facade, or GLB changes.


## 2026-12-08 “退盐还湖” asset-recipient chain — No.4 Plant and Salt Chemical Railway

- The published text of Yuncheng Municipal Government Office notice 运政办函〔2026〕4号 (“关于完善‘退盐还湖’后续工作实施方案的通知”) distinguishes fixed-asset recipients. It lists the No.4 Plant, No.5 Plant headquarters, sections 7/9/10, the No.8 Plant residential compound, and the Salt Chemical Railway as seven asset groups to be received by 运城发展投资集团; a separate group of 10 operating sections, 14 plant sites and other assets is listed for 运城水投.
  - Indexed public text: https://m12333.cn/policy/spede.html (the page attributes the notice to Yuncheng Municipal Government Office and identifies the document as 运政办函〔2026〕4号; this is a reproduced/indexed text, not the official government-hosted original).
  - Independent site-activation reporting: https://www.yunchengdaily.cn/content/2026-08/22/content_27114944.html says that after orderly transfer of Shanxi Coking Coal / Yuncheng Salt Chemical Group assets, 运城发展投资集团 carried out work on the No.4 Plant's 52.7-mu core site and 30-mu railway-spur corridor. This corroborates the receiving/activation chain at site level.
- This materially improves the records-request route: for current asset boundary, handover inventory, retention/demolition schedule, railway corridor and any transferred engineering files, prioritize 运城发展投资集团有限公司 as the receiving/activation entity. For historical ownership and source drawings, also retain 山西焦煤运城盐化集团 / former Yuanmingfen Branch as the originating asset holder; do not assume all design archives transferred with the fixed assets.
- The notice's asset-group list is not a cadastral schedule: it gives no certificate numbers, parcel polygons, building IDs, coordinates, floor plans or drawing-register references. The “seven asset groups” wording is not seven buildings and must not be crosswalked to the 69 modeled building IDs.
- The notice does not identify 运城盐化设计院有限公司 as designer or archive custodian. The design institute bankruptcy lead remains unverified and separate from the asset-recipient chain.
- Recommended next evidence request to 运发投: (1) No.4 Plant handover asset inventory and boundary/site plan; (2) building-by-building retention, repair and demolition schedule; (3) railway-spur boundary and handover drawing; (4) 2026 activation project's design-unit/contractor list and as-built drawings; (5) any transferred historic site plans, workshop layouts or drawing registers. Ask first for public document titles/metadata and the lawful disclosure route; do not assume access to non-public records.
- Geometry/model implication: this establishes a stronger institutional route to obtain the exact No.4 Plant site documents, but still supplies no spatial control point or B02293 structure match. B02293 remains a No.4 Plant industrial-heritage site candidate with exact structure unknown; B05534 and B06475 decisions remain unchanged. No class, footprint, facade or GLB changes.


## 2026-12-08 adjacent-asset photogrammetry lead — distinguish Water Investment from No.4 Plant

- The official website of 运城市水务投资建设开发有限公司 lists an 2026-08-14 “无人机倾斜摄影公司遴选公告”. Its stated purpose is to record the original spatial form of “盐湖工段、厂房遗址”, create a high-precision measurable digital archive, and provide survey data for subsequent activation and planning. The same official site lists an August 2026 selection-result announcement, stating that evaluation took place on 2026-08-19.
  - Official company site / notice index: https://www.ycsstgs.com/ (homepage notice list; article-level URLs were not exposed in the indexed page)
  - Search-indexed official-site text: https://ycsstgs.com/ (same company site)
- This is a significant lead for measurable aerial/oblique-photogrammetry data, but it must be separated from the No.4 Plant evidence chain. Under the published “退盐还湖” asset-transfer plan, 运发投集团 receives the No.4 Plant and Salt Chemical Railway, while 运城水投 receives a different list of 10 operating sections and 14 plant sites. The drone survey notice's phrase “盐湖工段、厂房遗址” does not identify the No.4 Plant and must not be presumed to include it.
  - Asset recipient schedule: https://m12333.cn/policy/spede.html (reproduced/indexed text of 运政办函〔2026〕4号)
- The Water Investment company website identifies its own water-sector survey/design subsidiaries and surveying capability, but that corporate profile does not establish that any subsidiary performed this specific photogrammetry contract. The selected vendor name and deliverables have not yet been extracted from the result notice.
- Research action: treat the survey as a separate archive lead for the Water Investment recipient assets. Seek the notice attachment/result PDF, selected vendor, survey boundary, acquisition date, coordinate reference system, GSD/accuracy, point cloud/mesh/orthophoto deliverables and data custodian. Do not apply it to B02293 or the No.4 Plant until the survey boundary explicitly demonstrates coverage.
- Model implication: no new geospatial control point or building-ID crosswalk for B02293/B05534/B06475. Keep all current classifications and geometry unchanged.



## 2026-12-08 Water Investment photogrammetry procurement — scope and ranked bidders extracted

- The 2026-08-14 procurement notice is more specific than the homepage summary. Its stated service is UAV fine oblique-photography 3D modelling for the Water Investment-held salt-chemical assets, including:
  - 10 operating sections: 一工段、三工段、四工段、五工段、六工段、十二工段、十三工段、十四工段、十五工段、十六工段;
  - 14 plant sites: 盐化一厂、二厂、三厂、五厂、六厂、七厂、八厂、十厂、十一厂、十二厂、劳服一厂、劳服二厂、底张化工厂、联碱旧址;
  - assets of the 钡盐分公司 (the indexed notice text obscures part of this phrase, so the exact asset descriptor still needs the original notice/attachment).
- The notice says the service period runs from contract signing until delivery of the electronic 3D model and follow-up services. It does not expose in the indexed copy a survey polygon, coordinate reference system, accuracy/GSD, point-cloud or orthophoto delivery list, or a named model file format.
  - Notice text mirror: https://www.bidcenter.com.cn/news-436245018-1.html
  - Official Water Investment notice index: https://www.ycsstgs.com/
- The result notice says evaluation was held on 2026-08-19 and lists ranked bidders:
  1. 山西如虹如达智能科技有限公司
  2. 运城市盐湖区悟空电子科技有限公司
  3. 疆域科技山西有限公司
  - Search-indexed result text: https://www.bidcenter.com.cn/enterprise/ycsswtzjskfyxgs/
  - Official company site also indexes the result announcement: https://www.ycsstgs.com/
- Wording caution: the accessible result text says “经评审的投标人排序” and gives the ranking. It does not show an explicit “成交人/中选单位” sentence or contract award amount in the retrieved text. Therefore record 山西如虹如达智能科技有限公司 as first-ranked bidder, not as a confirmed signed contractor until the complete result notice/contract verifies the award.
- This procurement scope aligns with the Water Investment asset group (10 sections + 14 plant sites + additional barium-salt assets), not the separately transferred No.4 Plant asset group. The 14 listed plant sites do not include 盐化四厂. The survey cannot be treated as coverage of B02293 or the No.4 Plant unless a later boundary drawing explicitly demonstrates otherwise.
- Next acquisition priority: obtain the full original notice and result attachments, then contract/technical proposal or acceptance package. Request the survey boundary, flight/acquisition date, coordinate system and geodetic datum, control-point report, GSD/accuracy, deliverable inventory (oblique images, DOM/orthophoto, DSM/DEM, dense point cloud, textured mesh/LOD model), metadata and custodian. First-ranked bidder's technical proposal may identify deliverables, but do not assume those items were contractually required.
- Model decision: this is now a strong lead to a measurable 3D archive for the Water Investment assets, but still no survey polygon, georeferenced control point or B02293 crosswalk. B02293 remains unmatched; B05534 and B06475 remain unchanged. No classification, footprint, facade or GLB changes.



## 2026-12-08 UAV procurement notice — qualification and service-period details

- Opened the article-level procurement notice (published 2026-08-14). It explicitly says the service period begins on contract signing and ends after delivery of the electronic 3D model and completion of follow-up services. The indexed notice does not state a fixed calendar completion date.
- Bidder eligibility requirements include an independent legal-person entity, a civil unmanned-aircraft operation certificate, CAAC pilot licences for UAV operators, business licence, tax/social-security compliance, and the equipment/personnel needed to perform the work.
- Submission package requested: corporate/legal representative documents, business licence and bank-account information, compliance-record screenshots, three years of oblique-photogrammetry service experience, quotation, company profile/qualifications, and a complete feasibility/service proposal.
- This narrows the best technical-document retrieval path: seek the selected bidder's submitted feasibility/service proposal and the signed contract/technical annex, rather than expecting the public notice itself to disclose GSD, coordinate system or model format. The service proposal is specifically a required submission item, and may contain proposed flight plan, control network, processing workflow, accuracy targets and deliverable list; these remain unknown until obtained.
- The result notice is dated 2026-08-20 and states the public-objection period as 2026-08-20 to 2026-08-22. Its accessible text only gives “经评审的投标人排序”; it does not explicitly state “成交人” or confirm a signed contract. Keep first-ranked 山西如虹如达智能科技有限公司 as first-ranked bidder only, not confirmed contractor.
  - Procurement notice: https://www.bidcenter.com.cn/news-436245018-1.html
  - Result notice: https://www.bidcenter.com.cn/news-437301868-4.html
- Scope and model cautions unchanged: the notice covers the Water Investment asset group (10 named operating sections, 14 named plant sites and the barium-salt branch assets); it does not list 盐化四厂. No survey boundary, acquisition date, CRS/datum, control-point report or actual deliverables have been obtained. Do not use this procurement as evidence for B02293 or the No.4 Plant without a boundary drawing proving overlap.
- No building identity or geometry change follows from the procurement notice.


## 2026-12-08 official Water Investment site and No.4 Plant survey-scope exclusion

- Rechecked the Water Investment company's own official website search index. It lists both “无人机倾斜摄影公司遴选公告” (2026-08-14) and “无人机倾斜摄影公司遴选结果公示” (result announcement indexed in August 2026), confirming these notices were published on the asset-holder's own site rather than only mirrored by procurement aggregators.
  - Official site: https://www.ycsstgs.com/
  - Official-site indexed notice/result listing: https://www.ycsstgs.com/ (search-indexed company homepage/news listing; direct page navigation was not available in this retrieval session).
- The official-site indexed result summary and the 2026-08-20 procurement result mirror both show evaluation on 2026-08-19 and a ranked list: 山西如虹如达智能科技有限公司 first, 运城市盐湖区悟空电子科技有限公司 second, 疆域科技山西有限公司 third. The accessible text says “经评审的投标人排序”; it does not explicitly identify a final selected contractor or show a signed contract. Preserve first-ranked status only.
  - Result mirror: https://www.bidcenter.com.cn/enterprise/ycsswtzjskfyxgs/
- The 2026-08-14 notice's detailed service scope lists ten named Water Investment sections, fourteen named plant sites and barium-salt branch assets. Cross-checking against 运政办函〔2026〕4号 shows these are the Water Investment asset group, while 盐化四厂 is separately assigned to 运发投集团. Salt Chemical No.4 Plant is not among the named fourteen plant sites.
  - Procurement notice: https://www.bidcenter.com.cn/news-436245018-1.html
  - Asset-recipient schedule: https://m12333.cn/policy/spede.html
- Therefore, even if the Water Investment UAV model has since been completed, it is not evidence coverage for B02293. Do not infer No.4 Plant coverage from the generic phrase “盐湖工段、厂房遗址”; the enumerated scope controls unless a signed contract or survey boundary explicitly expands it.
- New search of public procurement indexes for 运发投 + 盐化四厂 + asset appraisal / UAV / as-built drawings did not surface a No.4 Plant-specific survey contract, asset appraisal package or completion drawing. This remains a bounded public-index search result, not proof that no internal or non-indexed records exist.
- Best next route remains a direct records request to 运发投 for the No.4 Plant handover inventory, georeferenced site boundary, 2026 heritage-activation design/contractor and as-built package. Separately, request from Water Investment only the survey deliverable metadata if useful for comparing adjacent Water Investment sites; do not treat it as a substitute for No.4 Plant data.
- No new spatial control point or building identity match. B02293, B05534 and B06475 decisions unchanged; no class, footprint, facade or GLB changes.


## 2026-12-08 follow-up: No.4 Plant activation evidence and UAV result status

- Rechecked the current public record for the former Salt Chemical No.4 Plant / 河东记忆片区.
- The 2026-08-22 Yuncheng Daily report describes the 52.7-mu core site and 30-mu railway-spur corridor as undergoing environmental cleanup, waste removal and greening; low-efficiency idle buildings were being removed in an orderly manner; freight platforms and some old factory buildings were reinforced/repaired; misting and security facilities were added to the core activity platform. This is site-level treatment evidence, not a building-ID schedule or georeferenced plan.
  - Source: https://www.yunchengdaily.cn/content/2026-08/22/content_27114944.html
- The 2026-07-17 report independently documents the “盬畔·星空” event at the original No.4 Plant and says old factory steel frames, idle production workshops and factory equipment were used as stage scenery. The event was initially announced for 2026-07-17 through 2026-08-03; a later 2026-08-22 report states the activity ran through 2026-08-17. Treat the later report as the retrospective duration record.
  - Sources: https://www.yunchengdaily.cn/content/2026-07/17/content_27110505.html ; https://www.yunchengdaily.cn/content/2026-08/22/content_27114944.html
- A May 2026 government-news reproduction reports that the 《盐梦长廊（东段）项目概念规划》 had been completed, with four thematic areas including 河东记忆; the No.4 Plant heritage was the carrier for the 河东记忆 area, while the 2026 priority was this area and factory reinforcement/demolition plus platform renovation were underway. This is concept-planning context, not detailed design/as-built evidence.
  - Source: https://www.dt.gov.cn/dtszf/sxyw/202605/b0ff30000328483db373d0bb497e289b.shtml
- A secondary industry report describes a desulfurization tower and operating platforms being retained after structural/corrosion checks, freight/loading platform and some workshops being reinforced, and the former stockpile converted into a clear-water pond. Treat the detailed structure-specific descriptions as secondary-source leads only; they still lack coordinates and model-ID crosswalk.
  - Source: https://www.hexinggc.com/zaishengdongtai/595.html
- These sources strengthen the asset-treatment categories (retained equipment / repaired platforms and workshops / demolished low-efficiency idle buildings / former stockpile landscape conversion) but do not identify which mapped polygon is the tower, platform, workshop or demolished structure. B02293 remains an industrial-heritage-site candidate only; no geometry or class change is justified.
- Rechecked the Water Investment official homepage: it itself lists the 2026-08-14 UAV oblique-photography selection notice and the August 2026 result notice. The accessible result still gives only the ranked bidder list, with 山西如虹如达智能科技有限公司 first; it does not name a signed contractor or publish a contract, service proposal, boundary, or deliverable metadata.
  - Official homepage: https://www.ycsstgs.com/
  - Result index: https://www.bidcenter.com.cn/enterprise/ycsswtzjskfyxgs/
- No new contract/technical annex or No.4 Plant georeferenced archive was found in this search pass. Keep the Water Investment survey scope separate from No.4 Plant; the latter is under the 运发投 asset-transfer path. Next high-value evidence remains the completed 《盐梦长廊（东段）项目概念规划》, No.4 Plant handover inventory/boundary, building-by-building retention/demolition schedule, and activation design/as-built drawings.
- No building classification, footprint, facade, or GLB changes.


## 2026-12-08 follow-up: No.4 Plant structural-strengthening inspection procurement lead

- Found a project-specific procurement notice dated 2026-02-24: “盐梦长廊(东段)·河东记忆（盐化四厂）项目房屋加固结构检测询比采购公告”. This is direct evidence that structural-strengthening inspection for buildings at the No.4 Plant heritage project entered a procurement process; it is materially stronger than general news descriptions of reinforcement.
  - Accessible notice mirror: https://www.ezjw.com/notice-detail-325669824.html
  - Listing: https://www.ezjw.com/zhaobiao/zb-2038-0-6-1.html
- The accessible mirror redacts the purchaser, project funding, project overview, detailed scope, service period, construction location and quality requirements. It states one successful supplier/award share, no consortium, response deadline on 2026-03-02 at 09:00 (some hour/minute fields are redacted), and that procurement documents were obtainable only through the “招标公告” section of 运城发展投资集团有限公司 official site (www.sxycft.com), after registration/payment and email submission. The official site was not directly accessible in this search session.
- This provides a precise archive-retrieval target: locate the original procurement package, clarification/variation notices, bid evaluation/award notice, signed inspection contract and final structural-inspection report. The final report may list building-by-building IDs, structural systems, damage, load-bearing tests and strengthening recommendations; none of these details are currently available in the public mirror.
- Important boundary: the notice title proves a No.4 Plant project-wide house-strengthening inspection procurement, but the redacted scope prevents assigning the inspection to any specific model footprint. It does not identify B02293 or any other building ID.
  - Source: https://www.ezjw.com/notice-detail-325669824.html
- Planning context: the May 2026 government-news report says the completed concept plan 《盐梦长廊（东段）项目概念规划》 defines four thematic areas (河东记忆、晋南农庄、城市阳台、创意空间), with 河东记忆 based on the No.4 Plant heritage and factory reinforcement/demolition plus platform renovation prioritized. This remains concept-level information, not a detailed design/as-built plan.
  - Source: https://www.dt.gov.cn/dtszf/sxyw/202605/b0ff30000328483db373d0bb497e289b.shtml
- A later project overview describes 河东记忆 as approximately 426 mu and lists four proposed sub-areas: 鹾风市集, 盐韵拾光 (old railway platform reuse), 那年运城 (18 immersive scenes), and 河东CYBER. These are planning/programming descriptors, not surveyed parcel boundaries or building-footprint crosswalks.
  - Source: https://m.jiemian.com/article/13661049.html
- No classification, footprint, facade, or GLB changes. B02293 remains an industrial-heritage-site candidate with unknown exact structure. Do not equate a building being included in the project-wide inspection with any particular mapped model ID without the inspection schedule or site plan.


## 2026-12-08 follow-up: structural-inspection notice detail and result-search boundary

- Opened the full accessible notice mirror for “盐梦长廊(东段)·河东记忆（盐化四厂）项目房屋加固结构检测询比采购公告” (published 2026-02-24). Confirmed lines 24-25 say the structural-inspection procurement was ready and suppliers were invited; lines 38-40 state one successful supplier/share; lines 42-50 show that procurement scope, service period, site and quality requirements are all redacted in the mirror; lines 75-79 state the official 运发投 website (www.sxycft.com), “招标公告” module, was the only route to obtain the procurement file; lines 93-100 show response deadline date 2026-03-02 at 09:00 with minute/location details partly redacted.
  - Full notice: https://www.ezjw.com/notice-detail-325669824.html
- This confirms a crucial distinction: the public mirror is a procurement invitation, not a completion report or evidence that the inspection was performed. It does not disclose the successful supplier, actual inspected buildings, methods, report contents or any model-ID mapping.
- Searched exact project title and variants with “成交/中标/结果公示/结构检测” and searched the official domain sxycft.com for the project title. This pass returned the original notice/listing but no independently verifiable award notice, signed contract, inspection report, drawings or building schedule. This is a search-bounded negative result only; the official site may have non-indexed pages or registration-gated attachments.
- Updated retrieval priority: (1) original official procurement package and any addenda; (2) award/result notice and successful supplier; (3) final structural inspection report and appendices; (4) the project concept plan and any detailed design/as-built drawing register. Ask for report appendices specifically: building number/name, location/site plan, structural system, test points, damage/assessment, strengthening recommendations and photo records.
- Until the site plan/report schedule is obtained, the procurement remains project-wide evidence only. No assignment to B02293, B05534 or B06475 and no class/geometry/facade/GLB changes.


## 2026-12-08 follow-up: primary-source retention evidence and project delivery chain

- The 2026-08-22 Yuncheng Daily report provides a primary local-media statement from 运发投集团党委书记、董事长卢晓波: the No.4 Plant core site (52.7 mu) and railway spur corridor (30 mu) received cleanup, waste removal and greening; low-efficiency idle buildings were orderly demolished; freight platforms and old workshops were reinforced; and the **desulfurization tower and old production equipment were explicitly retained in full**. This is stronger than the earlier secondary-industry account for the retention decision, but it still gives no coordinates, dimensions or building-ID crosswalk.
  - Source: https://www.yunchengdaily.cn/content/2026-08/22/content_27114944.html
- The same report says future activities such as真人CS and themed dining were planned, and an observation train was planned along the salt railway to connect cultural-tourism nodes. These are announced future uses, not proof of completion or current operation.
- A 2025-08-14 report says a chimney at the former No.4 Plant had been adapted as a “盐梦长廊” cultural landmark. The 2026-08-22 report separately uses the term “脱硫塔” for the retained structure. Do not assume the chimney and desulfurization tower are the same object until historic photos/site plan or coordinates establish identity.
  - Source: https://finance.sina.com.cn/roll/2025-08-14/doc-infkxcef7160886.shtml
- The detailed June 26, 2026 project briefing reproduced by Jiemian (bylined to Yuncheng Daily) identifies 运发投集团 as the project lead, says 运发投 established 运城市好运之城发展投资有限公司 as its first-level project company for Salt Dream Corridor financing/construction, and says 运发投 recommended 华影文旅集团 as the planning unit. The article describes this as a recommendation (“建议市政府…作为策划单位”), not a verified design contract or proof that 华影 produced the final detailed design. Treat all three roles distinctly: project lead/asset platform = 运发投; project company = 好运之城; proposed planning unit = 华影文旅集团.
  - Source: https://m.jiemian.com/article/13661049.html
- The same briefing defines the overall Salt Dream Corridor as about 10 km long, while 河东记忆 is a 426-mu theme area around the No.4 Plant. It describes four program components: 鹾风市集, 盐韵拾光 (old salt railway platform reuse), 那年运城 (18 immersive scenes), and 河东CYBER. These are planning extents/program descriptions, not cadastral boundaries or model-footprint assignments.
- A 2026-10-30 procurement/news index lists a 运发投集团 + 市商务局 special catering招商推介会 for 盐梦长廊·河东记忆, confirming ongoing commercial activation activity in the project area. This is an招商 event, not a construction contract or proof that the named businesses are already operating.
  - Search-indexed listing: https://www.bidcenter.com.cn/zhaobiao/zbkeyw-7806-140800.html
- Evidence implications: we can now label the desulfurization tower and old production equipment as reported retained industrial heritage at site level; freight platforms and some old workshops as reported reinforced; low-efficiency idle buildings as reported removed. However, none can yet be mapped to B02293/B05534/B06475 or the 69-building inventory. B02293 remains a site-candidate only. No classification, footprint, facade, or GLB change.
- Next best document request should be addressed to 运发投/好运之城: (a) No.4 Plant handover inventory and site plan; (b) retained heritage asset list with tower/chimney IDs and coordinates; (c) demolition/repair building schedule; (d) structural-inspection final report and appendices; (e) design and as-built drawings for freight platform, railway station platform and retained tower.


## 2026-12-08 follow-up: photo-level separation of the No.4 Plant desulfurization tower and adjacent stack

- Opened the full 2026-08-22 Yuncheng Daily photo report. Its text explicitly says the “正好运城” light sign was lit at the top of the No.4 Plant desulfurization tower (article lines 41-44), and separately states that the desulfurization tower and old production equipment were fully retained (lines 82-83).
  - Article: https://www.yunchengdaily.cn/content/2026-08/22/content_27114944.html
  - Main wide-angle photograph: https://www.yunchengdaily.cn/pic/2026-08/22/99ff3d6e-7439-4996-aade-4bd916f88177_wm.jpg
  - Alternate stage/industrial background photograph: https://www.yunchengdaily.cn/pic/2026-08/22/b2643637-b349-4779-9106-d5828cd7466e_wm.png
- Visual reading of the wide-angle photograph: the cylindrical vertical structure on the right carries the illuminated “正好运城” signage and is the strongest visual candidate for the article's named desulfurization tower; a separate, slimmer vertical industrial structure with a top platform/stack-like profile is visible to its left. The photograph therefore supports keeping these as two distinct visual objects rather than merging the previously reported “盐梦长廊” chimney and the 2026 desulfurization tower into one asset. This is a photo-based distinction, not a formal asset-register identity; exact engineering names for the left-hand structure remain unverified.
- The same report provides useful operational asset anchors: it says the original loading/unloading platform was reused for a “龙卷风吧台” (line 67), and an old factory building was converted into “老厂茶部” (line 67). This demonstrates reuse of at least one freight/loading platform and one old factory building, but gives no coordinates, dimensions, building IDs or crosswalk to the 69-building model inventory.
- These photographs are oblique/event photographs with no camera calibration, surveyed control points or georeferenced plan. They cannot independently assign the tower, adjacent stack, loading platform or tea-room building to B02293/B05534/B06475. Do not update any building class, footprint, facade or GLB from this evidence alone.
- Retrieval priority now includes the asset register's separate line items for (a) desulfurization tower, (b) chimney/stack(s), (c) freight/loading platform reused as the Tornado bar, and (d) old factory building reused as 老厂茶部. Request coordinates or a marked-up site plan for each item.


## 2026-12-08 follow-up: official project-stage adjustment and Salt Dream Corridor operational activity

- The Yuncheng Municipal Government Office's 2026-09-24 mid-year adjustment notice (运政办函〔2026〕32号) explicitly changed “盐梦长廊（东段）基础设施项目” from an annual construction project to a preliminary-stage project. This is a material schedule/status correction for the corridor-wide infrastructure package. It does not by itself mean every 河东记忆 subproject or existing adaptive-reuse activity stopped; keep the infrastructure package distinct from independently progressing site operations and activation.
  - Official notice: https://www.yuncheng.gov.cn/doc/2026/11/02/642980.shtml (published 2026-09-24; lines 81-96)
- A 2026-12-05 Yuncheng Municipal Government article reports that the Yuncheng micro-short-drama industry base, which had integrated 200+ filming locations and 16 companies and produced 200+ short dramas, “is currently moving to a new site at Salt Dream Corridor.” This is evidence of an announced/current relocation into the broader Salt Dream Corridor area, but the article does not name the exact parcel, building, tenant premises, completion date or address. Do not assign the base to the No.4 Plant core site, the old factory building used as 老厂茶部, or any model ID without a site address or plan.
  - Official report: https://www.yuncheng.gov.cn/doc/2026/12/05/648878.shtml (lines 97-104)
- A 2026-05-17 Shanxi provincial-government report had earlier said the No.4 Plant old workshops were being repaired in an old-for-old style, the 河东记忆 section was prioritized, and workshop strengthening/demolition plus platform renovation were advancing. It also said the concept plan for the east section was complete. Read together with the September project-stage adjustment, the correct timeline is: May reporting of active work at the 河东记忆/site level; September corridor-wide infrastructure package reclassified to preliminary stage; December reporting of the micro-drama base relocating to an unspecified Salt Dream Corridor new site. These statements concern different scopes and do not necessarily contradict one another.
  - Provincial-government report: https://www.dt.gov.cn/dtszf/sxyw/202605/b0ff30000328483db373d0bb497e289b.shtml (lines 180-182)
- No georeferenced general plan, building schedule, or asset inventory was disclosed by these three public reports. No new model-ID assignment follows. Keep B02293 as a No.4 Plant industrial-heritage-site candidate only; no class, footprint, facade or GLB changes.
- Research implication: future requests should separate (1) No.4 Plant / 河东记忆 core-site adaptive-reuse and retained-asset drawings from (2) corridor-wide east-section infrastructure preliminary design and (3) the micro-short-drama base's specific relocation address/lease or fit-out documents. The latter may reveal a concrete building only if an address, floor plan or fit-out procurement is published.



## 2026-12-08 follow-up: micro-short-drama base relocation chain — former and new sites must remain distinct

- A 2025-11-10 Shanxi Evening News report says the Yuncheng Micro-short-drama Industry Base was officially unveiled at “晋创谷·运城” at the end of October 2025. It describes the base as located in Jinchuanggu and records its first production activity; the filming locations used for that production included 天海泵业 and 盐化二厂, which are shooting locations rather than proof that either was the base's premises.
  - Source: https://app-new.sxwbs.com/pages/2025/11/10/b487a2f67b8749819db7aaea0f0a5528.html
- A 2026-12-05 Yuncheng Municipal Government report says the base is “currently moving to a new site at Salt Dream Corridor.” This establishes a reported relocation from the previously identified Jinchuanggu base to an unspecified new site in the broader Salt Dream Corridor. It does not publish a street address, parcel, building name/number, lease, fit-out contract, or move-completion date.
  - Source: https://www.yuncheng.gov.cn/doc/2026/12/05/648878.shtml
- Do not confuse the old Jinchuanggu premises, the industrial locations used by earlier productions, and the as-yet-unidentified Salt Dream Corridor destination. Nor does “new site at Salt Dream Corridor” establish that the base is inside the No.4 Plant / 河东记忆 core parcel. No B02293/B05534/B06475 assignment follows.
- The reported base floor-area figures vary across media descriptions (approximately 6,000 m² in one 2025 report and approximately 7,000 m² in another). Treat these as media-level scale descriptions, not cadastral area or a building footprint; do not use them to match a model polygon.
- Best next evidence: the base operator's relocation announcement with a street address; the destination landlord/asset owner and lease; fit-out/fire-safety/decoration procurement; or a government coordination notice naming the receiving building. Only after obtaining a location or plan should the destination be compared against the Salt Dream Corridor and No.4 Plant model inventory.
- No building identity, classification, footprint, facade, or GLB change.



## 2026-12-08 follow-up: micro-short-drama base intermediate operating-location evidence

- A 2026-03-16 Shanxi Economic Daily report (reproduced by Sohu) states that, on 2026-03-12, staff of the Yuncheng Micro-short-drama Industry Base were preparing actor auditions on the 8th floor of Building A in the Yuncheng Transformation and Comprehensive Reform Demonstration Zone (运城转型综改示范区A座8楼). The same report describes the base as a 7,000+ m² integrated facility with studios, offices and living support, but does not state that the entire 7,000+ m² base was contained on that single floor or provide a street address / parcel for Building A.
  - Source: https://www.sohu.com/a/997064432_120157034 (source attribution: Shanxi Economic Daily; published 2026-03-16)
- Read together with the 2025-10-30 unveiling at 晋创谷 and the 2026-12-05 report that the base is currently moving to Salt Dream Corridor, the public trail now has three stages: (1) launch/unveiling at 晋创谷 in October 2025; (2) March 2026 operational activity reported at Building A, 8th floor, in 运城转型综改示范区; (3) December 2026 relocation underway to an unnamed Salt Dream Corridor destination. The sources do not establish whether stages (1) and (2) are separate premises, a move within the same development zone, or different descriptions of the operating/administrative site. Keep that relationship unresolved.
  - 2025 launch report: https://app-new.sxwbs.com/pages/2025/11/10/b487a2f67b8749819db7aaea0f0a5528.html
  - 2026 relocation report: https://www.yuncheng.gov.cn/doc/2026/12/05/648878.shtml
- The March report's “A座8楼” is a useful lead for identifying the operator's then-current working premises, but it is not the December destination and cannot be assigned to any Salt Dream Corridor model building. Do not infer a building footprint from the reported 7,000+ m² facility scale.
- The 2026-02-24 No.4 Plant structural-inspection procurement search was repeated using the exact project title plus “成交结果 / 中标候选人 / 供应商 / 检测报告” and the sxycft.com domain. This pass again surfaced the original procurement invitation but no verifiable award/result, signed contract, final report, or building schedule. The invitation remains evidence that a project-specific procurement was opened, not evidence of completed inspections or a selected supplier. Search absence is bounded to accessible public indexes.
  - Procurement notice/index: https://www.ezjw.com/zhaobiao/zb-2038-0-6-1.html
- Next retrieval targets: (a) full street address and property operator for the Building A / 8th-floor premises, to distinguish the March operating location from the 晋创谷 unveiling; (b) a dated operator announcement or receiving-asset record for the Salt Dream Corridor destination; (c) original procurement documents, result notice and final appendices from 运发投 for the No.4 Plant structural inspection.
- No building identity, classification, footprint, facade, or GLB change.


## 2026-12-08 follow-up: secondary repost adds structural-test and reuse detail for No.4 Plant

- A page on Kaiyun Technology's recycling-industry website carries the article “不去景区去厂区！旧化工厂变城市‘秀场’” (page shows only “08-07”, with no year, original byline, or original publication outlet). It states that since the No.4 Plant closure/transition began in 2020, professional organizations were commissioned to clean and green the 52.7-mu core site and railway-spur area; internal process media were rendered harmless; the desulfurization tower and operating platforms underwent steel-structure load-bearing and corrosion-condition inspections; after the facilities were confirmed to meet safety requirements, freight platforms and some factory buildings were strengthened/repaired. It also describes the desulfurization tower and loading/unloading platform being adapted for the “盬畔·星空” outdoor cultural space, the former water-salt stockpile east of the workshop (about 160 m × 120 m × 28 m) converted to a clear-water pond, and old factory buildings reused for 鹾风市集 / 盐韵拾光.
  - Repost: https://www.hexinggc.com/zaishengdongtai/595.html
- Source-quality caution: this is not an official owner/municipal page, the publication year and original source are not stated, and the page contains unrelated scraped news items below the article. Treat it as a secondary lead, not a substitute for inspection certificates, reports, construction records or owner confirmation. The 2026-08-22 Yuncheng Daily report independently corroborates the current site-level retention of the desulfurization tower and old production equipment, and strengthening/repair of freight platforms and old workshops, but does not independently confirm the detailed test methods/results in this repost.
  - Corroborating report: https://www.yunchengdaily.cn/content/2026-08/22/content_27114944.html
- This material sharpens the distinction between two separate evidence tracks: (1) the reported earlier condition/safety testing of the desulfurization tower and operating platforms associated with the “盬畔·星空” activation; (2) the 2026-02-24 project-wide “房屋加固结构检测” procurement, whose public mirror redacts scope and whose award/final report remain unlocated. Do not assume these are the same contract, same inspection campaign, or same inspected assets.
- Geometry implication: 52.7 mu, 30-mu railway corridor, 160 m × 120 m × 28 m stockpile dimensions and reuse descriptions remain site/feature-level clues. They do not supply georeferenced boundaries, tower coordinates, building numbers or a crosswalk to B02293/B05534/B06475. The former stockpile is an outdoor storage footprint converted to a pond, not a building footprint. No building identity assignment or class/footprint/facade/GLB change is justified.
- Next retrieval target: ask 运发投 / 运城盐化 for the earlier tower/platform inspection commission, inspection organization, steel-structure load-bearing/corrosion inspection report, and the freight-platform / workshop reinforcement schedule with a marked site plan. Keep this separate from the February 2026 house-strengthening procurement package.


## 2026-12-08 follow-up: 2019 appraisal separates the desulfurization steel tower from building assets

- Re-opened the full 2019 asset appraisal report (中企华评报字（2019）第4507号), not only its search snippet. The report's printed page 8 separates three asset groups:
  - “房屋建筑物”: named production/auxiliary buildings such as evaporation workshops, packaging-bag warehouse, recovery/exhaust-gas/water-supply pump houses, centrifuge and fluidized-bed workshops, boiler house/control room, softened-water and wastewater-recovery workshops, offices and staff housing;
  - “构筑物”: sheds/canopies including the north freight-platform shed, roads, railway crossing, retaining walls, drainage channels, process tanks/channels, wells and pools;
  - “设备类资产”: machinery including high-voltage cabinets, turbine-generator set, boilers, fluidized bed, evaporators and the specifically named “脱硫钢塔”.
  - Primary source: https://static.cninfo.com.cn/finalpage/2019-12-07/1207144099.PDF (printed page 8; web-extracted lines 275-287 at https://static.cninfo.com.cn/finalpage/2019-12-07/1207144099.PDF)
- This is an important asset-taxonomy distinction: in the 2019 appraisal, the desulfurization steel tower is recorded under machinery/equipment, not in the enumerated building or civil-structure asset groups. It does not prove that the 2026-retained “脱硫塔” is definitively the same accounting item, but it warns against treating the tower as an ordinary building footprint or assuming a tower-shaped model polygon corresponds to a separately registered building.
- The report also confirms the assessed entity's predecessor relationship to the 1971 No.4 Plant and identifies the operating address as 银湖东路33号 (printed page 5). It names seven organizational workshops on page 5; these organizational units are not a seven-building schedule.
- Geometry implication: keep tower, chimney/stack, freight-platform shed/platform, workshops and ancillary buildings as distinct asset classes pending a georeferenced asset register or marked site plan. The report's category labels alone cannot map any item to B02293/B05534/B06475.
- No building identity assignment or classification, footprint, facade, or GLB change.

## 2026-12-08 follow-up: what the 2019 appraisal can and cannot spatially establish

- The companion 2019 “资产评估说明” (中企华评报字（2019）第4507号) adds useful audit-method detail:
  - The assessment team carried out on-site inventory/checks from 2019-11-06 through 2019-11-15; it reviewed the enterprise's asset declaration schedules, performed field inspections with company staff, checked building names, counts, construction dates, areas, structure and condition, and reviewed title records for buildings and land.
  - The report says the assessed building stock was generally in normal use and maintained as of the 2019-09-30 valuation baseline. This is a historical baseline only; it says nothing about post-2019 demolition, retention, renovation or current use.
  - It gives one detailed example, “精滤工房” (schedule reference 表4-6-1房屋建筑物第449项), a 2016 one-storey light-steel building of 234.8 m² and 6 m height. The example is not spatially located in the public report and must not be assigned to any target footprint.
  - The report's type-level inventory names production buildings (including 精一新蒸发工房、尾气回收工房、离心机工房、硫化床工房、锅炉房、精二蒸发工房), auxiliary buildings (office, dormitory, canteen, activity center), civil structures (including 北站台货棚, railway crossing, retaining walls, process tanks/channels, wells and pools), and separately lists 脱硫钢塔 under machinery/equipment.
  - Source: https://static.cninfo.com.cn/finalpage/2019-12-07/1207144100.PDF (printed pages 8, 15-19; searchable PDF: https://static.cninfo.com.cn/finalpage/2019-12-07/1207144100.PDF)
- Crucial limitation: the publicly accessible appraisal narrative references the underlying detailed asset declaration schedules (including 表4-6-1) but does not expose a georeferenced site plan or a public crosswalk from schedule item numbers to parcel numbers / coordinates / the B02293, B05534 or B06475 polygons. The 449th item is a schedule row reference, not a building ID in the 3D project.
- The appraisal covers the entire Yuanmingfen Branch, not only the No.4 Plant north/south parcels. Its type-level list therefore cannot be assumed to describe only the No.4 Plant site. The 39-parcel table separately identifies No.4 Plant North Area (00375, 123,970.82 m²) and South Area (00376, 76,777.66 m²), but provides no parcel geometry or building-to-parcel linkage.
- Next evidence target: obtain the original appendices / 表4-6-1 detailed declaration schedule and the field survey sheets, then pair them with parcel cadastral maps or a georeferenced historical site plan. Without those, retain all three building identities as unresolved and make no model changes.

## 2026-12-08 follow-up: 2020 municipal relocation / clearance target is a plan, not proof of completed demolition

- Located the Yuncheng section of the official “山西省运城市2020-2021年秋冬季大气污染综合治理攻坚行动方案”, reproduced in the Ministry of Ecology and Environment's public PDF archive. In the “建成区重污染企业搬迁” row, the stated deadline is 2020-12; the measure says to complete the No.4 Plant relocation and “积极稳妥做好厂区拆迁和覆绿工作”.
  - Source: https://www.mee.gov.cn/xxgk2018/xxgk/xxgk03/202011/W020230209407392328880.pdf (Yuncheng section, printed page 102; searchable lines 4856-4861)
- Evidentiary meaning: this is an official policy/action-plan target for relocation, demolition and greening, not a completion/acceptance record. It does not establish which individual buildings were actually demolished, retained or greened by the deadline, and it provides no site plan, building schedule or coordinates.
- Read alongside later evidence: the 2026-08-22 Yuncheng Daily report describes the later asset handover and current adaptive reuse, including orderly demolition of low-efficiency idle buildings, reinforcement of freight platforms and old workshops, and complete retention of the desulfurization tower and old production equipment. This later evidence shows that the eventual site condition includes both demolition and retention; it does not identify the specific 2020/2026 building-by-building sequence.
  - Later site-level source: https://www.yunchengdaily.cn/content/2026-08/22/content_27114944.html
- Audit implication: do not treat the 2020 plan as proof that all structures were removed, nor infer that every structure visible in later imagery survived continuously from 2019. For each target building, the missing bridge remains a dated, georeferenced demolition/retention or construction record.
- No building identity assignment or classification, footprint, facade, or GLB change.

## 2026-12-08 follow-up: distinguish production shutdown from the later site-relocation target

- A 2019-12-09 listed-company response to the Shenzhen Stock Exchange states that the Yuanmingfen Branch had, at the Yuncheng municipal government's request, completely stopped production from 2019-10-31, that grid power for production had been disconnected, and that it would not resume production. The response is an issuer disclosure, not a building-by-building No.4 Plant demolition or handover record.
  - Primary disclosure: https://static.cninfo.com.cn/finalpage/2019-12-24/1207187904.PDF (printed page 2; lines 16-17 in the web text)
- A separate Yuncheng municipal action-plan notice, dated 2020-10-09 and publicly reproduced on 2020-11-02, set the No.4 Plant relocation / site demolition-and-greening task for completion by the end of December 2020. The wording is a target, not proof of completion. The reproduced notice attributes the implementation task to the municipal Industry and Information Technology Bureau.
  - Reproduced notice with issuer/date and task wording: https://www.chndaqi.com/news/316447.html
  - Public archived action-plan PDF: https://www.mee.gov.cn/xxgk2018/xxgk/xxgk03/202011/W020230209407392328880.pdf
- Timeline distinction: production cessation (2019-10-31) predates the 2020 relocation / demolition-and-greening target. Do not collapse these into one event, and do not infer that all buildings were demolished when production stopped. Later adaptive reuse evidence confirms that some industrial structures/equipment remained.
- Spatial limitation: neither the issuer response nor the action plan supplies a No.4 Plant building schedule, site plan, parcel overlay or coordinates. They do not resolve B02293, B05534 or B06475.
- No building identity assignment or classification, footprint, facade, or GLB change.

## 2026-12-08 follow-up: the 2019 shutdown notice and asset-transfer chronology are now more precisely documented

- The 2019 appraisal report (中企华评报字（2019）第4507号), in its printed page 26, cites Yuncheng Government Notice 运政函〔2019〕38号: the No.4 Plant (identified there as the Yuanmingfen Branch) was required to complete “退城搬迁” by the end of 2019; the relocation/reconstruction plan and compensation arrangements had not yet been determined, so the appraisal text said completion of relocation by year-end was unlikely; the government required complete production shutdown on 2019-10-31.
  - Primary appraisal report: https://static.cninfo.com.cn/finalpage/2019-12-07/1207144099.PDF (printed page 26; searchable result https://static.cninfo.com.cn/finalpage/2019-12-07/1207144099.PDF)
- The listed-company's 2021-04-16 Shenzhen Stock Exchange inquiry response gives the subsequent asset-transfer sequence: a 2020-02-24 asset acquisition agreement; a 2020-03-30 asset handover confirmation; and, as of the 2021 response, 12 land certificates and 21 house certificates (book value RMB 92.63 million) still not transferred. The stated reason was the “退盐还湖” arrangement; the specific plan had been settled in January 2021 and the company said transfer procedures were being resumed, with an April 2021 target. This is evidence of an asset handover and unresolved title-registration process, not a building-by-building physical handover schedule.
  - Primary issuer response: https://static.cninfo.com.cn/finalpage/2021-04-16/1209699926.PDF (searchable excerpt / response section)
- Combined chronology now has four distinct milestones: (1) 2019-10-31 production shutdown; (2) end-2019 relocation deadline in the cited government notice, with plan/compensation then unresolved; (3) 2020-02-24 / 2020-03-30 asset acquisition and handover; (4) 2020-12 municipal action-plan target for relocation, demolition and greening. These records concern the enterprise/site at different administrative stages; they do not prove which individual structure was removed, retained, strengthened or repurposed.
- Important scope caution: the 2019 appraisal and 2021 issuer response cover the Yuanmingfen Branch asset transaction, not an individually georeferenced schedule for every building in the No.4 Plant north/south parcels. The 12/21 certificate counts cannot be mapped to B02293, B05534 or B06475.
- Next evidence target: the annex to the 2020-03-30 handover confirmation, the detailed land/house certificate list and asset inventory schedule, plus the site plan / parcel crosswalk attached to the 退盐还湖 transfer scheme. Those are the most promising documents for linking asset IDs to physical locations.
- No building identity assignment or classification, footprint, facade, or GLB change.


## 2026-12-08 follow-up — a later asset-transfer legal-opinion procurement exposes a potentially important inventory attachment

- A 2026-11-20 procurement notice by Shanxi Coking Coal Yuncheng Salt Chemical Group is titled “山焦盐化退盐还湖资产转让移交项目法律意见书项目” (project no. XECG202611200005001; response deadline 2026-11-24). The notice lists an attachment named “资产情况表.doc” alongside the procurement PDF. This is a new lead for the asset-transfer scope and may contain an asset inventory, but the attachment's contents have not been inspected and no assumption is made about whether it contains building names, parcel identifiers, coordinates, or plans.
  - Public notice mirror: https://www.yfbzb.com/inviteBid/detail/20261120_649584426.html (attachment listing visible in page text; attachment click redirects to enterprise-member login)
  - Cross-check mirror: https://www.arrbid.com/biddetail/2026-05D171E8295842DAB51E20410751A157.html (project number, purchaser, and deadline)
- The accessible notice text redacts the project-concept/scope fields and does not expose the DOC attachment. The attachment link is gated by the mirror's enterprise membership login; it was not downloaded. The notice is a secondary-source mirror, not a substitute for the original Shanxi Coking Coal e-procurement platform record.
- This procurement concerns the wider “退盐还湖资产转让移交” legal-opinion task; it is not established that the attached inventory is specifically the 2020 Yuanmingfen Branch / No.4 Plant handover schedule. It may concern a later, broader transfer stage. Do not conflate it with the 2020-03-30 Yuanmingfen asset handover confirmation.
- Priority next step: obtain the “资产情况表.doc” through the original Shanxi Coking Coal e-procurement platform or an authorized copy, then inspect whether it lists No.4 Plant / 元明粉分公司 assets and whether it includes certificate numbers, asset IDs, addresses, parcel maps, or building schedules. If it contains only high-level asset categories, it will not resolve any model building identity.
- No building identity assignment or classification, footprint, facade, or GLB change.
