#!/usr/bin/env node

import fs from 'node:fs';

function parseArgs(argv) {
  const result = {};

  for (let index = 2; index < argv.length; index += 1) {
    const argument = argv[index];

    if (!argument.startsWith('--')) {
      continue;
    }

    const key = argument.slice(2);
    const next = argv[index + 1];

    if (next && !next.startsWith('--')) {
      result[key] = next;
      index += 1;
    } else {
      result[key] = true;
    }
  }

  return result;
}

function readJson(filePath) {
  return JSON.parse(fs.readFileSync(filePath, 'utf8'));
}

function isFiniteNumber(value) {
  return typeof value === 'number' && Number.isFinite(value);
}

const allowedPrimaryUses = new Set([
  'residential',
  'mixed_use_residential',
  'retail',
  'office',
  'school',
  'clinic_or_hospital',
  'warehouse_or_public',
  'industrial',
  'civic',
  'unknown'
]);

const allowedGroundFloorUses = new Set([
  'residential_lobby',
  'retail',
  'office',
  'service',
  'education',
  'medical',
  'storage',
  'civic',
  'unknown'
]);

const allowedUpperFloorUses = new Set([
  'residential',
  'office',
  'education',
  'medical',
  'storage',
  'civic',
  'unknown'
]);

const allowedFunctionalLevels = new Set([
  'F0',
  'F1',
  'F2',
  'F3',
  'F4'
]);

const allowedProvenanceValues = new Set([
  'measured',
  'official_doc',
  'public_data',
  'image_inferred',
  'rule_generated',
  'derived'
]);

const allowedEntranceKinds = new Set([
  'residential',
  'retail',
  'service',
  'main',
  'emergency',
  'unknown'
]);

const allowedRoofTypes = new Set([
  'flat',
  'pitched',
  'mixed',
  'unknown'
]);

const requiredItemFields = [
  'id',
  'schema_version',
  'source_index',
  'height_m',
  'base_y_m',
  'floors',
  'floor_height_m',
  'primary_use',
  'ground_floor_use',
  'upper_floor_use',
  'functional_level',
  'entrances',
  'facade_system',
  'roof_type',
  'construction_period',
  'provenance',
  'confidence',
  'seed',
  'overrides'
];

function validateUseArray(
  errors,
  value,
  allowedValues,
  label
) {
  if (!Array.isArray(value)) {
    errors.push(`${label} must be an array`);
    return;
  }

  const seen = new Set();

  value.forEach((item, index) => {
    if (!allowedValues.has(item)) {
      errors.push(`${label}[${index}] has invalid value`);
    }

    if (seen.has(item)) {
      errors.push(`${label} contains duplicate value ${item}`);
    }

    seen.add(item);
  });
}

function validateProvenance(errors, value, label) {
  if (
    !value ||
    typeof value !== 'object' ||
    Array.isArray(value)
  ) {
    errors.push(`${label} must be an object`);
    return;
  }

  for (const field of [
    'footprint',
    'height',
    'use',
    'entrance',
    'floors'
  ]) {
    if (!allowedProvenanceValues.has(value[field])) {
      errors.push(`${label}.${field} has invalid value`);
    }
  }
}

function validateConfidence(errors, value, label) {
  if (
    !value ||
    typeof value !== 'object' ||
    Array.isArray(value)
  ) {
    errors.push(`${label} must be an object`);
    return;
  }

  for (const field of [
    'footprint',
    'height',
    'use',
    'entrance',
    'floors'
  ]) {
    const confidence = value[field];

    if (
      !isFiniteNumber(confidence) ||
      confidence < 0 ||
      confidence > 1
    ) {
      errors.push(`${label}.${field} must be between 0 and 1`);
    }
  }
}

function validateEntrance(
  errors,
  entrance,
  label,
  footprintEdgeCount
) {
  if (
    !entrance ||
    typeof entrance !== 'object' ||
    Array.isArray(entrance)
  ) {
    errors.push(`${label} must be an object`);
    return;
  }

  if (!allowedEntranceKinds.has(entrance.kind)) {
    errors.push(`${label}.kind has invalid value`);
  }

  if (
    !Number.isInteger(entrance.edge) ||
    entrance.edge < 0
  ) {
    errors.push(
      `${label}.edge must be a non-negative integer`
    );
  } else if (
    Number.isInteger(footprintEdgeCount) &&
    entrance.edge >= footprintEdgeCount
  ) {
    errors.push(
      `${label}.edge ${entrance.edge} is outside footprint edge count ${footprintEdgeCount}`
    );
  }

  if (
    !isFiniteNumber(entrance.offset_ratio) ||
    entrance.offset_ratio < 0 ||
    entrance.offset_ratio > 1
  ) {
    errors.push(
      `${label}.offset_ratio must be between 0 and 1`
    );
  }

  if (
    !isFiniteNumber(entrance.width_m) ||
    entrance.width_m <= 0
  ) {
    errors.push(
      `${label}.width_m must be greater than zero`
    );
  }

  if (
    !allowedProvenanceValues.has(entrance.provenance)
  ) {
    errors.push(`${label}.provenance has invalid value`);
  }

  if (
    !isFiniteNumber(entrance.confidence) ||
    entrance.confidence < 0 ||
    entrance.confidence > 1
  ) {
    errors.push(
      `${label}.confidence must be between 0 and 1`
    );
  }
}

function sourceFootprintEdgeCount(
  buildings,
  sourceIndex,
  errors,
  label
) {
  if (!buildings) {
    return null;
  }

  const sourceBuilding = buildings[sourceIndex];

  if (!sourceBuilding) {
    errors.push(
      `${label}.source_index does not reference a source building`
    );
    return null;
  }

  if (
    !Array.isArray(sourceBuilding.p) ||
    sourceBuilding.p.length < 3
  ) {
    errors.push(
      `${label} references a source building with an invalid footprint`
    );
    return null;
  }

  let edgeCount = sourceBuilding.p.length;

  if (edgeCount > 3) {
    const first = sourceBuilding.p[0];
    const last = sourceBuilding.p[edgeCount - 1];

    if (
      Array.isArray(first) &&
      Array.isArray(last) &&
      Number(first[0]) === Number(last[0]) &&
      Number(first[1]) === Number(last[1])
    ) {
      edgeCount -= 1;
    }
  }

  return edgeCount;
}

function main() {
  const argumentsMap = parseArgs(process.argv);

  const semanticsPath =
    argumentsMap.semantics ??
    'app/public/data/building-semantics.json';

  const buildingsPath =
    argumentsMap.buildings ??
    null;

  if (!fs.existsSync(semanticsPath)) {
    throw new Error(`missing ${semanticsPath}`);
  }

  const semantics = readJson(semanticsPath);
  const errors = [];

  if (
    !semantics ||
    typeof semantics !== 'object' ||
    Array.isArray(semantics)
  ) {
    throw new Error('semantic root must be an object');
  }

  if (semantics.schema !== 'building_semantic_v1') {
    errors.push(
      'root.schema must be building_semantic_v1'
    );
  }

  if (
    typeof semantics.generated_at !== 'string' ||
    !semantics.generated_at
  ) {
    errors.push(
      'root.generated_at must be a non-empty string'
    );
  } else if (
    Number.isNaN(Date.parse(semantics.generated_at))
  ) {
    errors.push(
      'root.generated_at must be a valid date-time'
    );
  }

  if (
    !semantics.source ||
    typeof semantics.source !== 'object' ||
    Array.isArray(semantics.source)
  ) {
    errors.push('root.source must be an object');
  } else {
    if (
      typeof semantics.source.buildings !== 'string' ||
      !semantics.source.buildings
    ) {
      errors.push(
        'root.source.buildings must be a non-empty string'
      );
    }

    if (
      typeof semantics.source.facades !== 'string' ||
      !semantics.source.facades
    ) {
      errors.push(
        'root.source.facades must be a non-empty string'
      );
    }
  }

  if (
    !Array.isArray(semantics.items) ||
    semantics.items.length === 0
  ) {
    errors.push('root.items must be a non-empty array');
  }

  let buildings = null;

  if (buildingsPath) {
    if (!fs.existsSync(buildingsPath)) {
      errors.push(`missing buildings file ${buildingsPath}`);
    } else {
      const buildingData = readJson(buildingsPath);

      if (!Array.isArray(buildingData.b)) {
        errors.push(
          'supplied buildings file must contain a b array'
        );
      } else {
        buildings = buildingData.b;

        if (
          Array.isArray(semantics.items) &&
          semantics.items.length !== buildings.length
        ) {
          errors.push(
            `semantic item count ${semantics.items.length} does not match building count ${buildings.length}`
          );
        }
      }
    }
  }

  const uniqueIds = new Set();

  if (Array.isArray(semantics.items)) {
    semantics.items.forEach((item, itemIndex) => {
      const label = `items[${itemIndex}]`;

      if (
        !item ||
        typeof item !== 'object' ||
        Array.isArray(item)
      ) {
        errors.push(`${label} must be an object`);
        return;
      }

      for (const field of requiredItemFields) {
        if (!(field in item)) {
          errors.push(`${label} is missing ${field}`);
        }
      }

      if (
        typeof item.id !== 'string' ||
        !/^B[0-9A-Za-z_-]+$/.test(item.id)
      ) {
        errors.push(
          `${label}.id must match ^B[0-9A-Za-z_-]+$`
        );
      } else if (uniqueIds.has(item.id)) {
        errors.push(
          `${label}.id duplicates ${item.id}`
        );
      } else {
        uniqueIds.add(item.id);
      }

      if (item.schema_version !== 1) {
        errors.push(
          `${label}.schema_version must be 1`
        );
      }

      if (
        !Number.isInteger(item.source_index) ||
        item.source_index < 0
      ) {
        errors.push(
          `${label}.source_index must be a non-negative integer`
        );
      }

      if (
        !isFiniteNumber(item.height_m) ||
        item.height_m <= 0
      ) {
        errors.push(
          `${label}.height_m must be greater than zero`
        );
      }

      if (!isFiniteNumber(item.base_y_m)) {
        errors.push(
          `${label}.base_y_m must be finite`
        );
      }

      if (
        !Number.isInteger(item.floors) ||
        item.floors < 1 ||
        item.floors > 80
      ) {
        errors.push(
          `${label}.floors must be an integer from 1 to 80`
        );
      }

      if (
        !isFiniteNumber(item.floor_height_m) ||
        item.floor_height_m < 2.5 ||
        item.floor_height_m > 6
      ) {
        errors.push(
          `${label}.floor_height_m must be between 2.5 and 6`
        );
      }

      if (!allowedPrimaryUses.has(item.primary_use)) {
        errors.push(
          `${label}.primary_use has invalid value`
        );
      }

      validateUseArray(
        errors,
        item.ground_floor_use,
        allowedGroundFloorUses,
        `${label}.ground_floor_use`
      );

      validateUseArray(
        errors,
        item.upper_floor_use,
        allowedUpperFloorUses,
        `${label}.upper_floor_use`
      );

      if (
        !allowedFunctionalLevels.has(
          item.functional_level
        )
      ) {
        errors.push(
          `${label}.functional_level has invalid value`
        );
      }

      const edgeCount = Number.isInteger(
        item.source_index
      )
        ? sourceFootprintEdgeCount(
            buildings,
            item.source_index,
            errors,
            label
          )
        : null;

      if (
        !Array.isArray(item.entrances) ||
        item.entrances.length === 0
      ) {
        errors.push(
          `${label}.entrances must be a non-empty array`
        );
      } else {
        item.entrances.forEach(
          (entrance, entranceIndex) => {
            validateEntrance(
              errors,
              entrance,
              `${label}.entrances[${entranceIndex}]`,
              edgeCount
            );
          }
        );
      }

      if (
        typeof item.facade_system !== 'string' ||
        !item.facade_system
      ) {
        errors.push(
          `${label}.facade_system must be a non-empty string`
        );
      }

      if (!allowedRoofTypes.has(item.roof_type)) {
        errors.push(
          `${label}.roof_type has invalid value`
        );
      }

      if (
        typeof item.construction_period !== 'string' ||
        !item.construction_period
      ) {
        errors.push(
          `${label}.construction_period must be a non-empty string`
        );
      }

      validateProvenance(
        errors,
        item.provenance,
        `${label}.provenance`
      );

      validateConfidence(
        errors,
        item.confidence,
        `${label}.confidence`
      );

      if (!Number.isInteger(item.seed)) {
        errors.push(
          `${label}.seed must be an integer`
        );
      }

      if (
        !item.overrides ||
        typeof item.overrides !== 'object' ||
        Array.isArray(item.overrides)
      ) {
        errors.push(
          `${label}.overrides must be an object`
        );
      }
    });
  }

  if (errors.length > 0) {
    console.error(
      `BUILDING SEMANTICS VALIDATION FAILED (${errors.length} errors)`
    );

    for (const error of errors.slice(0, 200)) {
      console.error(` - ${error}`);
    }

    if (errors.length > 200) {
      console.error(
        ` - ... ${errors.length - 200} additional errors omitted`
      );
    }

    process.exit(1);
  }

  console.log(
    'BUILDING SEMANTICS VALIDATION PASSED'
  );
  console.log(
    ` - items: ${semantics.items.length}`
  );
  console.log(
    ` - unique ids: ${uniqueIds.size}`
  );
}

try {
  main();
} catch (error) {
  console.error(
    `BUILDING SEMANTICS VALIDATION FAILED: ${error.message}`
  );
  process.exit(1);
}
