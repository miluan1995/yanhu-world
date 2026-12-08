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
