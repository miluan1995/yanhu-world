# AMap POI evidence ingestion and candidate review

The collector is supplementary identity evidence only. It preserves AMap POI coordinates as GCJ-02 and does not modify project WGS84 geometry.

## Candidate matching (read-only)

After collecting a local snapshot, run:

    python tools/facades/match_amap_poi_candidates.py \
      --buildings tools/facades/special_buildings_69.csv \
      --pois /path/to/local-amap-poi.json \
      --out /tmp/amap-poi-candidates.csv

Matching requires a verified building name or address field (when available) to overlap the POI name/address. Category compatibility alone is explicitly rejected because it creates false cross-building associations. The current 69-row register has no verified POI name/address fields, so the expected result is zero candidates until independently sourced names/addresses are added. No GCJ-02/WGS84 spatial join is performed.

## Guardrails

- Read Web Service key only from AMAP_KEY environment variable.
- Never commit fetched POI snapshots by default.
- AMap coordinates remain GCJ-02; never feed them into project WGS84 map transforms or geometry.
- A POI candidate cannot confirm building identity, ownership, height, floor count, facade, or GLB correctness.
- Confirm a match only after independent evidence such as official address/building register, cadastral mapping, georeferenced street imagery, or survey control.
