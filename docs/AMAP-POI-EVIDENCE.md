# AMap POI evidence ingestion

Supplementary identity evidence only. This is not a replacement for OSM, cadastral records, survey control, or street-level photos.

## Run locally

Set a freshly rotated Web Service key in the process environment. Never put it in source, command-line arguments, committed environment files, screenshots, or logs.

    export AMAP_KEY='...'
    python tools/facades/fetch_amap_poi_evidence.py --keywords "学校" --region "运城市盐湖区" --out /tmp/yuncheng-schools-amap.json

Run focused keywords separately (学校、医院、工业园、工厂、政府机构、文化设施). One keyword/region run is capped at 200 deduplicated records. Review API quota and terms before repeated or production use.

## Coordinate and evidence rules

- AMap Web Service POI coordinates are GCJ-02. The tool preserves the original coordinate string and labels parsed values longitude_gcj02 / latitude_gcj02.
- Never pass these values to app/src/map/mapmath.js: the project map frame uses WGS84 longitude/latitude. Never overwrite building footprints, centres, or GLB placement.
- Names, categories and addresses are identity clues only. A POI match does not prove which footprint is the named facility, ownership, floors, height, or facade.
- Any future GCJ-02 to WGS84 approximation must be separately reviewed, explicitly approximate, and used only for shortlist matching—not survey control or geometry edits.
- Do not commit fetched snapshots by default. Keep them local and record query, retrieval time, coordinate system, and review decision.

## Offline tests

    python -m unittest tools.facades.test_fetch_amap_poi_evidence -v
    python tools/facades/fetch_amap_poi_evidence.py --keywords selftest --out /tmp/unused.json --selftest
