# data/plan — the city master plan (single source for the city build)

Versioned build input (not shipped to the browser). schema `yanhu-plan/1`, version `m0-2026-12-08` (city-plan-m1 M0).

| file | what |
|---|---|
| `plan.geojson` | WGS-84 lon/lat (RFC 7946). Layers: extent, area (P1…P10 / N0 / L0), zone, block (lu zone class, ic / underdeck / apr_edge_m), parcel (lu + OSM `sub`), road (hw, arch, cls, xs, lanes_n, w_cw, w_walk, walk_side, oneway / pair, grade / osm_layer / zprof / zmax / zmin / ic), ic (74 structures incl. 19 平交渠化 CH), keepout (underdeck 桥下空间 / approach_wall 挡墙 U 槽), node (signals), landmark |
| `rules.json` | zone classes, road archetypes (cross-section pieces, lamps, trees, furniture), grade rules, props placement, exclusion |
| `interchanges.geojson` | interchange detail (deck / ramp / underpass / crossed / approach / pier / abutment) for M3g |

- Frame = pipeline/build_city.py (origin 110.99099E 35.01529N, x east m, z south m).
- Who reads it: `pipeline/build_city.py` under `CITY_PLAN=1` (via `tools/city/plan_lib.py`) → tile set `app/public/data/city_p` (app `?plan=1`);
  the north world N0 via `app/public/data/plan_n0.json` (compiled by the freeze, `?plan=1`). Default off = main.
- Open roads: only 运城绕城高速 S5902 (motorway / motorway_link) is EXP; every other road is open (walks, frontage) — enforced by the validator.
- Heights (`zprof`, `zmax`, `zmin`, `grade`) are carried, not used yet (M3g). All cross-section numbers and heights are 【估】.
- Cross-section measurement: `tools/city/measure_xsec.py` reads the road width from satellite imagery
  (z19, reference only - never in the repo), fits the classifier on the hand-read `xsec_calib` sites and reports
  the residual table; `--triage` ranks the roads whose plan width disagrees with the imagery. The honest result:
  open sections land within 0.15-0.8 m, dense urban sections within 0.244 m/px do not (4-11 m) - the width truth has
  to come from street photos. See docs/cross-section-measurement.md.
- Rebuild: `python3 tools/city/plan_freeze.py DRAFT_DIR OSM_CITY_JSON` (draft from `tools/city/plan_gen/`, inputs outside the repo);
  check: `python3 tools/city/plan_validate.py` (Repo rules CI). Sources / licences: CREDITS.md §city-plan-m1.
