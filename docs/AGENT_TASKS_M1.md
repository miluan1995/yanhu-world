# AGENT TASKS M1: BuildingSemantic v1 + P0 Semantic Gate

## Goal

Implement the first semantic layer for Yanhu World buildings without changing the production application or enabling a new CI gate.

Current project state:

- `app/public/data/buildings.json` contains generated building footprints and heights.
- `app/public/data/facades.json` contains facade class or style data.
- The project contains approximately 8,900 buildings.
- Current buildings are primarily renderable geometry rather than functional buildings.

This task adds a deterministic semantic output file:

`app/public/data/building-semantics.json`

Each building receives:

- Stable building ID
- Estimated floor count
- Primary building use
- Ground-floor and upper-floor uses
- Functional depth level
- Generated entrances
- Facade and roof classifications
- Provenance for inferred fields
- Confidence values
- Deterministic generation seed
- Manual override object

This task does not claim photo-level or survey-level accuracy.

Every inferred value must be marked as `rule_generated`, `derived`, or another truthful provenance value. Low-confidence inferences must not be presented as measured facts.

## Branch and Safety Requirements

Work only on:

`feat/building-semantics-m1`

Do not:

- Merge the branch into `main`.
- change production application behaviour;
- change the existing renderer;
- modify existing generated data files;
- enable `STRICT_SEMANTICS` in CI;
- commit generated `building-semantics.json` in the first PR;
- commit GLB or other binary assets;
- delete or rename existing files;
- modify unrelated pull requests.

Create or update a Draft PR only.

## Deliverables

Create these files:

1. `pipeline/schema/building_semantic_v1.schema.json`
2. `tools/migrate-building-semantics.mjs`
3. `tools/validate-building-semantics.mjs`

Include this task document:

4. `docs/AGENT_TASKS_M1.md`

Do not modify `tools/validate-data.mjs` in the first commit.

Integration with the existing validator must be submitted as a separate commit after the standalone migration and validation commands pass.

## Expected Output Format

The migration tool writes:

`app/public/data/building-semantics.json`

Root structure:

{
  "schema": "building_semantic_v1",
  "generated_at": "2026-12-07T00:00:00.000Z",
  "source": {
    "buildings": "app/public/data/buildings.json",
    "facades": "app/public/data/facades.json"
  },
  "items": []
}

Example item:

{
  "id": "B03533",
  "schema_version": 1,
  "source_index": 3533,
  "height_m": 18.4,
  "base_y_m": 0,
  "floors": 6,
  "floor_height_m": 3,
  "primary_use": "mixed_use_residential",
  "ground_floor_use": [
    "retail",
    "residential_lobby"
  ],
  "upper_floor_use": [
    "residential"
  ],
  "functional_level": "F1",
  "entrances": [
    {
      "kind": "residential",
      "edge": 0,
      "offset_ratio": 0.35,
      "width_m": 1.8,
      "provenance": "rule_generated",
      "confidence": 0.2
    },
    {
      "kind": "retail",
      "edge": 0,
      "offset_ratio": 0.65,
      "width_m": 2.4,
      "provenance": "rule_generated",
      "confidence": 0.2
    }
  ],
  "facade_system": "unknown",
  "roof_type": "flat",
  "construction_period": "unknown",
  "provenance": {
    "footprint": "public_data",
    "height": "rule_generated",
    "use": "rule_generated",
    "entrance": "rule_generated",
    "floors": "derived"
  },
  "confidence": {
    "footprint": 0.8,
    "height": 0.55,
    "use": 0.35,
    "entrance": 0.2,
    "floors": 0.55
  },
  "seed": 3533,
  "overrides": {}
}

## Generation Rules

### Stable Building ID

Use the existing building ID when it is a non-empty string beginning with `B`.

If no compatible ID exists, generate:

`B` + zero-padded source index with five digits.

Examples:

- Index 0 becomes `B00000`.
- Index 9 becomes `B00009`.
- Index 3533 becomes `B03533`.

IDs must be unique in the output file.

### Floor Estimation

Default floor height:

`3.0 m`

If facade metadata provides a finite floor-height value, use it.

Clamp floor height to:

`2.5–6.0 m`

Calculate floors as:

`round(height_m / floor_height_m)`

Clamp the result to:

`1–80 floors`

The floor count must use provenance `derived`.

### Primary-Use Heuristic

These rules are temporary v1 inferences. They must not be presented as confirmed building uses.

#### Four floors or more

Set:

- `primary_use`: `mixed_use_residential`
- `ground_floor_use`: `["retail", "residential_lobby"]`
- `upper_floor_use`: `["residential"]`
- `functional_level`: `F1`

#### Fewer than four floors and footprint area below 600 m²

Set:

- `primary_use`: `retail`
- `ground_floor_use`: `["retail"]`
- `upper_floor_use`: `[]`
- `functional_level`: `F1`

#### Fewer than four floors and footprint area at least 600 m²

Set:

- `primary_use`: `warehouse_or_public`
- `ground_floor_use`: `["service"]`
- `upper_floor_use`: `[]`
- `functional_level`: `F1`

For all three heuristics:

- `provenance.use` must be `rule_generated`.
- `confidence.use` must not exceed `0.4`.

### Entrance Generation

Generate at least one entrance for every building.

Calculate every footprint edge length and select the longest edge as the primary entrance edge.

An entrance location is represented by:

- the zero-based footprint edge index;
- an offset ratio from 0 to 1 along that edge;
- entrance width in metres.

#### Mixed-use residential

Generate:

1. Residential entrance:
   - `offset_ratio`: `0.35`
   - `width_m`: `1.8`

2. Retail entrance:
   - `offset_ratio`: `0.65`
   - `width_m`: `2.4`

#### Retail

Generate one retail entrance:

- `offset_ratio`: `0.5`
- `width_m`: `2.4`

#### Warehouse or public

Generate one service entrance:

- `offset_ratio`: `0.5`
- `width_m`: `2.0`

Every generated entrance must have:

- `provenance`: `rule_generated`
- `confidence`: `0.2`

The longest-edge rule does not prove that the entrance faces a road. Road-facing entrance selection must be implemented later in the topology phase.

### Facade System

If facade metadata contains a style name:

- trim whitespace;
- convert Latin characters to lowercase;
- replace unsupported separators with underscores;
- remove leading and trailing underscores.

If no usable name exists, use:

`unknown`

### Roof Type

For v1, set:

`roof_type = "flat"`

This is a generated default rather than a verified roof classification.

### Construction Period

For v1, set:

`construction_period = "unknown"`

Do not infer construction period from facade style without a separate documented rule.

### Seed

Use the numeric suffix of the building ID when available.

Examples:

- `B03533` gives seed `3533`.
- `BUILDING_192` gives seed `192`.

If no numeric suffix exists, use `source_index`.

### Provenance Values

Allowed provenance values:

- `measured`
- `official_doc`
- `public_data`
- `image_inferred`
- `rule_generated`
- `derived`

Never mark a rule-generated value as measured or official.

### Confidence Values

All confidence values must be finite numbers from `0` to `1`.

Default v1 confidence values:

- Footprint: `0.8`
- Height: `0.55`
- Use: `0.35`
- Entrance: `0.2`
- Floors: `0.55`

These values describe data confidence, not visual quality.

## Determinism Requirements

The semantic content must be deterministic for identical inputs.

The `generated_at` field is expected to change unless the caller supplies a fixed timestamp. Therefore, whole-file byte identity is not required when generation time changes.

The following content must remain identical for the same input:

- Item order
- IDs
- Source indexes
- Floor estimates
- Use classifications
- Entrances
- Facade names
- Provenance values
- Confidence values
- Seeds
- Overrides

For deterministic test runs, the migration tool must accept:

`SOURCE_DATE_EPOCH`

When set, `generated_at` must be derived from that Unix timestamp.

Example:

`SOURCE_DATE_EPOCH=1796601600 node tools/migrate-building-semantics.mjs ...`

## Migration Command

Run:

node tools/migrate-building-semantics.mjs \
  --buildings app/public/data/buildings.json \
  --facades app/public/data/facades.json \
  --out app/public/data/building-semantics.json

The migration tool must print:

BUILDING SEMANTICS GENERATED
 - items: N
 - F1: N
 - mixed_use_residential: N
 - retail: N
 - warehouse_or_public: N
 - output: app/public/data/building-semantics.json

## Validation Command

Run:

node tools/validate-building-semantics.mjs \
  --semantics app/public/data/building-semantics.json \
  --buildings app/public/data/buildings.json

## Validator Requirements

The validator must exit with status code 1 when any of these conditions occurs:

- Semantic file does not exist.
- Root value is not an object.
- Root schema is not `building_semantic_v1`.
- `items` is missing or empty.
- Two items have the same ID.
- An item is missing a required field.
- A source index is not a non-negative integer.
- `height_m` is not finite or is not greater than zero.
- `floors` is outside `1–80`.
- `floor_height_m` is outside `2.5–6.0`.
- `primary_use` is not allowed.
- `functional_level` is not `F0`, `F1`, `F2`, `F3`, or `F4`.
- A building has no entrances.
- An entrance references a footprint edge that does not exist.
- An entrance offset ratio is outside `0–1`.
- An entrance width is not greater than zero.
- A provenance value is not allowed.
- A confidence value is outside `0–1`.
- Semantic item count does not match `buildings.b` when a buildings file is supplied.

Allowed primary-use values:

- `residential`
- `mixed_use_residential`
- `retail`
- `office`
- `school`
- `clinic_or_hospital`
- `warehouse_or_public`
- `industrial`
- `civic`
- `unknown`

## Audit Output

A successful validation must print:

BUILDING SEMANTICS VALIDATION PASSED
 - items: N
 - unique ids: N

A failed validation must print:

- Total error count
- Up to the first 200 errors
- Number of omitted errors when more than 200 are found

## Definition of Done

The task is complete only when all conditions below are true:

1. The migration command exits with status code 0.
2. The migration produces one semantic item for every source building.
3. The standalone validator exits with status code 0 on generated output.
4. Deliberately duplicated IDs make the validator fail.
5. An invalid entrance edge makes the validator fail.
6. A confidence value above 1 makes the validator fail.
7. A floor count above 80 makes the validator fail.
8. Running twice with the same input and `SOURCE_DATE_EPOCH` produces identical files.
9. No application source files are modified.
10. No existing data files are modified.
11. No binary or GLB files are committed.
12. The work remains in a Draft PR based on `feat/building-semantics-m1`.

## Draft PR Description

Use this description:

### What

Adds the standalone BuildingSemantic v1 foundation for M1.

- JSON Schema defining the semantic data contract
- Deterministic migration from existing building and facade data
- Standalone P0 semantic validator
- Agent implementation and acceptance specification

### Safety

This Draft PR does not:

- modify production application code;
- modify existing generated datasets;
- enable a new CI requirement;
- merge into main;
- add binary assets.

### Local verification

Run the migration and validation commands included in `docs/AGENT_TASKS_M1.md`.

### Follow-up

P0 geometry and topology validation, residential grammar, and integration with the existing data validator will be separate reviewed commits.
