# F1 Blender sample-building pipeline

## Scope

This branch adds a reproducible first-pass Blender generator for one real footprint in the existing city dataset. It is deliberately a **geometry sample**, not a claim of photogrammetric or facade-accurate reconstruction.

Default candidate: `B03533` (record index 3533 in `app/public/data/buildings.json`). At the current main snapshot its generated footprint has 6 vertices, height 10.0 m and base elevation 2.68 m. The corresponding `facades.json` entry is style 5 (`oldshop`) with a per-building wall colour. Its centroid is about 22.2 m from the nearest Red Flag Street OSM centreline. These are data-derived facts only; they do **not** establish a verified business/building identity or prove that the facade resembles the real building.

The previous archive audit identified unresolved identity/floor conflicts around B03535 and duplicate IDs elsewhere. This sample intentionally avoids B03535. Do not promote the generated facade to evidence grade A/B until a rights-cleared, geolocated photo set and independent floor/roof evidence are bound to the exact footprint.

## Run

From repository root with Blender 4.2+ installed:

```bash
blender --background --python tools/blender/f1_sample_building.py -- \
  --buildings app/public/data/buildings.json \
  --facades app/public/data/facades.json \
  --building-id B03533 \
  --out-dir build/blender-f1
```

Audit inputs without Blender:

```bash
python tools/blender/f1_sample_building.py -- \
  --buildings app/public/data/buildings.json \
  --facades app/public/data/facades.json \
  --building-id B03533 --audit-only
```

Outputs:
- `B03533.blend`: editable Blender project
- `B03533.glb`: GLB export
- `B03533_evidence.json`: source/uncertainty sidecar

The script creates an isolated `F1_SAMPLE_GENERATED` collection and only replaces that named collection on rerun. It does not modify the rest of the scene.

## Evidence and modelling rules

| Element | Input / method | Current confidence |
|---|---|---|
| Footprint | `buildings.json:b[].p` | Dataset-derived; verify against full OSM way geometry |
| Base elevation | `buildings.json:b[].y` | Dataset-derived |
| Height | `buildings.json:b[].h` | Dataset-derived; not a survey |
| Facade style / wall tint | index-matched `facades.json:city.s/c` | Dataset classification; not per-pixel truth |
| Storey count | rounded height / style floor height | Estimate only |
| Windows / floor bands | deterministic procedural placement | Estimate only |
| Roof form / material | neutral flat cap | Unverified placeholder |

The index join is rejected unless `facades.city.n` exactly equals the number of building records. This avoids silently assigning the wrong facade class when the two generated files drift.

## Acceptance gates before integrating the GLB

1. Run `--audit-only`; verify footprint vertex count, area, edge lengths, height and base elevation against the source record.
2. In Blender, inspect normals, non-manifold edges, roof triangulation, window overlap and object scale.
3. Compare footprint and height against the original 3D city building at the same coordinates.
4. Obtain at least two independently geolocated facade views (front + oblique) with documented usage rights; bind photo IDs, capture times, camera bearings and evidence to the building ID.
5. Verify floors, ground-floor use and roof from an authoritative source or field survey. Do not infer them from facade class alone.
6. Export GLB and run glTF validation; import it into the project's Three.js scene and check origin, scale, material colour space, normals and Z-fighting.
7. Only replace the in-scene building after a same-camera screenshot comparison and a no-regression performance check.

## Current execution limitation

The Blender Bridge account currently reports `subscription_required`, and no receiving Blender computer is available to this chat. Therefore this branch can provide the script and reproducible audit path, but it must not be described as having generated or visually verified the `.blend` / `.glb` outputs. Run it on an authorized Blender 4.2+ workstation, then attach the render and validation logs before marking the modelling task complete.
