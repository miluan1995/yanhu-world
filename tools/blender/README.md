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

## Actual Blender Bridge execution (2026-12-06 UTC)

The first live Blender execution has now completed on Blender 5.3.0 through the connected Blender Bridge.

- Generated an isolated `F1_SAMPLE_GENERATED` collection for `B03533`.
- Geometry report: 8 objects created (5 meshes, 2 area lights and 1 presentation camera); 5,358 vertices and 3,982 faces; estimated 3 storeys; footprint area 616.14 m²; world bounds `[[228.32, 2.68, -425.83], [290.06, 12.68, -388.88]]`.
- Removed the untouched startup `Cube` before final export; no generated sample objects were removed.
- Saved editable scene copy `B03533_sample_v2.blend`.
- Exported `Exports/B03533_sample_v2.glb`: 434,484 bytes, 5 mesh objects, metre units, Y-up axes, no exporter warnings.
- Rendered `Renders/B03533_sample_review.png` at 1600×1000; a camera viewport capture was also obtained.
- Structural scene checks inspected 10 objects. One informational surface-intersection finding remains between the shell and floor bands; collision-mesh-budget checks were skipped. This is not an artistic-quality or real-world accuracy validation.

**Delivery limitation:** Blender Bridge's project-file retrieval currently returns `file_delivery_unauthorized`. The `.blend`, `.glb` and render were created in the receiving Desktop workspace, but could not yet be retrieved into this repository branch. The first GLB export accidentally included Blender's untouched startup cube; that export was superseded by `B03533_sample_v2.glb`, whose export log confirms only the five generated building meshes. No runtime integration into the web scene or external glTF-validator run has been completed.

The live result remains a procedural geometry sample, not a verified real facade. The existing source/evidence gates above still apply before integrating it into the public city scene.

## Follow-up geometry and runtime audit (2026-12-06 UTC)

- Inspected the live shell and floor-band meshes. The floor bands are 12 independent 4-vertex quads at inferred storey heights; their original 0.04 m outward offset was too small for a robust clearance margin.
- Updated the reproducible generator so the band normal offset is 0.12 m (3× the previous 0.04 m), without changing floor elevations or topology. This source change is committed on the feature branch.
- A live Blender preview operation additionally moved the 12 existing band quads outward by 0.08 m. The Bridge structural checker still reports its informational `surface_intersection`; therefore the fix is **not yet accepted**. Its checker may be using coarse bounds, and a face-distance/intersection test plus visual review is still required.
- The Bridge operation declared v4 output names but `list_project_files` did not show those files, and direct retrieval returned `ENOENT`. Do not treat those declared outputs as saved deliverables. The retrievable model remains `B03533_sample_v3.glb` (434,484 bytes).
- Repository runtime inspection confirms `app/src/main.js` loads `buildings.json` and builds the city buildings into spatial chunks, with footprint coordinates used directly in Three.js x/z and vertical elevation on y. The B03533 sample shares that coordinate convention. The runtime has not yet been modified: the building loop creates merged chunk geometries and handles collision, facade, roof and door metadata, so a safe replacement needs an ID-aware per-building path rather than adding a duplicate GLB on top of the merged building.
- Khronos glTF Validator, actual browser import, same-camera comparison, and real-world facade evidence review remain outstanding.

## B03533 GLB validation and ID-level replacement test (2026-12-07)

### Khronos validation

- Added `tools/blender/validate_glb.mjs`, which checks the GLB magic, version 2 header, declared byte length, and then runs the Khronos `gltf-validator` package.
- CI runs this validator when `app/public/models/f1/B03533_sample_v5.glb` exists. Until the local agent uploads the actual binary, CI emits an explicit notice rather than claiming validation passed.
- The Blender Bridge export report (434,484 bytes, five mesh objects, metre units, Y-up, no exporter warnings) is not a substitute for Khronos validation.

### Runtime replacement design

- Default behavior is unchanged. The replacement is enabled only with `?f1glb=1` and is hard-scoped to `B03533`.
- The GLB is loaded before the building loop. If loading fails or bounds are invalid, the original merged building remains visible.
- When loading succeeds, only B03533's render geometry is omitted from the merged city chunk. Its source footprint collision record and `BLDG_DOOR` entrance metadata are still produced by the original data loop.
- GLB meshes receive `userData.bldgId = 'B03533'`; `window.__bldgAt` resolves that ID for raycast hits on the replacement meshes.
- No changes are made to `main` or default public behavior. The model remains a procedural sample; this is a technical substitution test, not real-facade acceptance.

### Remaining runtime acceptance

- Upload the exact v5 binary to `app/public/models/f1/B03533_sample_v5.glb` on this branch and require a clean Khronos report (zero errors; review warnings).
- Run the app with and without `?f1glb=1`; compare object counts / screenshot at the same camera.
- Verify exactly one visible B03533 render representation, collision push-out remains active, `BLDG_DOOR` remains populated, and raycast identity returns B03533.
- Check GLB bounds against the source footprint and elevation before public rollout. The GLB was authored in world coordinates; this still needs a measured runtime bounds comparison.
- Check shadows, material colour space, mobile performance, and chunk draw-call delta.
