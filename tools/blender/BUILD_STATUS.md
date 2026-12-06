# Blender building kit v1 · M1 verification report

Date: 2026-12-07
Environment: Blender 5.3.0
Branch: `feat/blender-reusable-building-kit-v1`

## Scope

- Nine assets: B03533 plus eight synthetic archetype samples.
- Real B03533 dimensions/footprint/floor/style fields were loaded from the existing public JSON sources.
- B03533 footprint metadata: 6 vertices, area 616.14 m², minimum edge 4.25 m; source coordinates converted to Blender XY ground plane.
- Synthetic dimensions are test fixtures and are marked `synthetic=true`, `estimated=true`.
- Facade details remain procedural estimates; B03533 is not photo-verified.

## Blender generation and validator results

All nine generated assets passed `validate_asset()`.

| Asset | Archetype | LOD0 tris | LOD1 tris | Mesh objects | Materials |
|---|---|---:|---:|---:|---:|
| B03533 | residential_retail | 3,736 | 20 | 60 | 9 |
| TEST_RESIDENTIAL_MIDRISE | residential_midrise | 4,680 | 12 | 76 | 7 |
| TEST_RESIDENTIAL_RETAIL | residential_retail | 6,516 | 12 | 106 | 9 |
| TEST_DETACHED_RETAIL | detached_retail | 396 | 12 | 17 | 8 |
| TEST_OFFICE | office | 9,284 | 12 | 165 | 6 |
| TEST_SCHOOL | school | 2,916 | 12 | 59 | 6 |
| TEST_CLINIC | clinic | 4,152 | 12 | 80 | 6 |
| TEST_WAREHOUSE | warehouse_industrial | 788 | 12 | 21 | 5 |
| TEST_CIVIC | civic_public | 2,312 | 20 | 52 | 6 |

All samples satisfy the configured LOD0 (60,000), LOD1 (4,000), mesh object (400), material (20), collision mesh (4), and entrance trigger (8) budgets.

## Destructive validation

Five destructive tests on the repaired B03533 asset failed validation as expected:

1. Remove LOD1.
2. Remove all entrance triggers.
3. Set `photo_verified` to a string.
4. Add enough unique materials to exceed the 20-material budget.
5. Lower the LOD0 triangle budget to 100.

After rollback, the unmodified B03533 asset passed validation again.

## GLB round-trip

Nine GLBs were exported and re-imported into Blender. Every imported asset contained mesh objects only; re-imported mesh count matched exported mesh count.

| Asset | GLB bytes | Exported meshes | Re-imported meshes |
|---|---:|---:|---:|
| B03533 | 257,272 | 60 | 60 |
| TEST_RESIDENTIAL_MIDRISE | 322,380 | 76 | 76 |
| TEST_RESIDENTIAL_RETAIL | 443,392 | 106 | 106 |
| TEST_DETACHED_RETAIL | 41,684 | 17 | 17 |
| TEST_OFFICE | 642,116 | 165 | 165 |
| TEST_SCHOOL | 213,328 | 59 | 59 |
| TEST_CLINIC | 297,168 | 80 | 80 |
| TEST_WAREHOUSE | 68,964 | 21 | 21 |
| TEST_CIVIC | 176,672 | 52 | 52 |

All are below the 3 MB GLB budget. Binary outputs are local workspace artifacts and are not committed to Git.

## Lookdev status

- Nine fixed front-view renders were executed in the active Blender 5.3.0 session.
- The contact-sheet image was assembled in Blender memory, but its workspace file path was not confirmed retrievable; it is not counted as a delivered artifact.

## Remaining gates

- Named facade/door/shop/roof/public-building component entry points have been added; several are still simplified procedural proxies rather than fully differentiated geometry.
- Produce fixed front/corner/street review renders and verify a persistent contact-sheet file; the nine front renders ran, but the image delivery path remains unverified.
- Run `tools/assets/registry_check.py --write`, `tools/lint/repo_rules.py`, and `git diff --check` in a repository working tree.
- Review visual accuracy against real facade evidence before treating any facade detail as measured.
- Only then open a Draft PR. No merge, main modification, or deployment is authorized.
