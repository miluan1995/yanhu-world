# Yanhu World reusable Blender building kit v1

This package creates data-constrained, procedural F1 building assets. It is not a photo reconstruction unless a preset explicitly carries independently verified evidence.

## Coordinate and evidence rules

- Source coordinates: Three.js X east, Y up, Z south.
- Blender coordinates: X east, Y north, Z up.
- Conversion: `blender_x=three_x; blender_y=-three_z; blender_z=three_y`.
- `photo_verified` defaults to false. Rule-generated facade components remain low-confidence estimates.
- Synthetic samples must be marked `synthetic=true` and `estimated=true`.
- No external raster textures or invented tenant/institution names are used.

## API

```python
from yanhu_building_kit.data_loader import load_building_record
from yanhu_building_kit.archetypes import build_archetype
from yanhu_building_kit.validator import validate_asset
from yanhu_building_kit.exporter import export_glb
record = load_building_record("B03533", "app/public/data/buildings.json",
    "app/public/data/facades.json", "app/public/data/bldg_floors.json",
    "tools/blender/yanhu_building_kit/presets/B03533.json")
result = build_archetype(record)
check = validate_asset(result)
if not check.passed:
    raise RuntimeError(check.errors)
export_glb(result, "out/buildings/B03533/B03533.glb")
```

## CLI

Single real building:

```bash
blender --background --factory-startup --python tools/blender/generate_building_asset.py -- \
  --building-id B03533 --preset tools/blender/yanhu_building_kit/presets/B03533.json \
  --out-dir out/buildings/B03533 --export-glb
```

Nine-asset M1 batch:

```bash
blender --background --factory-startup --python tools/blender/generate_building_batch.py -- \
  --config tools/blender/yanhu_building_kit/presets/m1_samples.json \
  --out-dir out/m1-building-assets --continue-on-error
```

## Budgets

LOD0 <= 60,000 triangles; LOD1 <= 4,000; mesh objects <= 400; materials <= 20; entrance triggers <= 8; collision meshes <= 4; GLB <= 3 MB.

Generated .blend, .glb and review PNG files belong in local output folders and must not be committed.
