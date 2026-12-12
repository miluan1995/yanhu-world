# AMap POI evidence ingestion and candidate review

The collector is supplementary identity evidence only. It preserves AMap POI coordinates as GCJ-02 and does not modify project WGS84 geometry.

## Candidate matching (read-only)

After collecting a local snapshot, run:

    python tools/facades/match_amap_poi_candidates.py \
      --buildings tools/facades/special_buildings_69.csv \
      --pois /path/to/local-amap-poi.json \
      --out /tmp/amap-poi-candidates.csv

Current matching is intentionally conservative: it emits category-keyword candidates for manual review only. The 69-row register has no verified POI name/address field, so proximity or identity must not be inferred. No GCJ-02/WGS84 spatial join is performed.

## Guardrails

- Read Web Service key only from AMAP_KEY environment variable.
- Never commit fetched POI snapshots by default.
- AMap coordinates remain GCJ-02; never feed them into project WGS84 map transforms or geometry.
- A POI candidate cannot confirm building identity, ownership, height, floor count, facade, or GLB correctness.
- Confirm a match only after independent evidence such as official address/building register, cadastral mapping, georeferenced street imagery, or survey control.
