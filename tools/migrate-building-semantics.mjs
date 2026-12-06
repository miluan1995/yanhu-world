#!/usr/bin/env node

import fs from 'node:fs';
import path from 'node:path';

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

function clamp(value, minimum, maximum) {
  return Math.max(minimum, Math.min(maximum, value));
}

function generatedAt() {
  const sourceDateEpoch = process.env.SOURCE_DATE_EPOCH;

  if (sourceDateEpoch !== undefined) {
    const seconds = Number(sourceDateEpoch);

    if (!Number.isFinite(seconds) || seconds < 0) {
      throw new Error('SOURCE_DATE_EPOCH must be a non-negative finite number');
    }

    return new Date(seconds * 1000).toISOString();
  }

  return new Date().toISOString();
}

function normalizeStyleName(name) {
  if (typeof name !== 'string' || !name.trim()) {
    return 'unknown';
  }

  return (
    name
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9\u4e00-\u9fa5]+/g, '_')
      .replace(/^_+|_+$/g, '') || 'unknown'
  );
}

function normalizePoint(point, buildingId, pointIndex) {
  if (!Array.isArray(point) || point.length < 2) {
    throw new Error(
      `${buildingId}: footprint point ${pointIndex} is not a coordinate pair`
    );
  }

  const x = Number(point[0]);
  const y = Number(point[1]);

  if (!Number.isFinite(x) || !Number.isFinite(y)) {
    throw new Error(
      `${buildingId}: footprint point ${pointIndex} contains a non-finite coordinate`
    );
  }

  return [x, y];
}

function normalizeFootprint(points, buildingId) {
  if (!Array.isArray(points) || points.length < 3) {
    throw new Error(`${buildingId}: footprint must contain at least three points`);
  }

  const normalized = points.map((point, index) =>
    normalizePoint(point, buildingId, index)
  );

  const first = normalized[0];
  const last = normalized[normalized.length - 1];

  if (
    normalized.length > 3 &&
    first[0] === last[0] &&
    first[1] === last[1]
  ) {
    normalized.pop();
  }

  if (normalized.length < 3) {
    throw new Error(
      `${buildingId}: footprint has fewer than three distinct edge positions`
    );
  }

  return normalized;
}

function polygonArea(points) {
  let signedDoubleArea = 0;

  for (let index = 0; index < points.length; index += 1) {
    const current = points[index];
    const next = points[(index + 1) % points.length];

    signedDoubleArea +=
      current[0] * next[1] -
      next[0] * current[1];
  }

  return Math.abs(signedDoubleArea) / 2;
}

function edgeLength(first, second) {
  return Math.hypot(
    second[0] - first[0],
    second[1] - first[1]
  );
}

function longestEdgeIndex(points) {
  let selectedIndex = 0;
  let selectedLength = -Infinity;

  for (let index = 0; index < points.length; index += 1) {
    const length = edgeLength(
      points[index],
      points[(index + 1) % points.length]
    );

    if (length > selectedLength) {
      selectedLength = length;
      selectedIndex = index;
    }
  }

  if (!Number.isFinite(selectedLength) || selectedLength <= 0) {
    throw new Error('footprint has no usable edge');
  }

  return selectedIndex;
}

function buildingId(building, sourceIndex, usedIds) {
  if (
    typeof building.id === 'string' &&
    /^B[0-9A-Za-z_-]+$/.test(building.id.trim())
  ) {
    return building.id.trim();
  }

  // 544 source buildings carry G##### ids and 22 carry id:null, so the plain
  // index-derived number can already belong to another building (18 collisions
  // in the current dataset). Advance to the next free B##### slot to keep ids
  // unique, as the contract requires.
  let index = sourceIndex;
  let candidate = `B${String(index).padStart(5, '0')}`;

  while (usedIds.has(candidate)) {
    index += 1;
    candidate = `B${String(index).padStart(5, '0')}`;
  }

  return candidate;
}

function seedFromId(id, sourceIndex) {
  const match = String(id).match(/(\d+)$/);

  if (!match) {
    return sourceIndex;
  }

  const value = Number.parseInt(match[1], 10);

  return Number.isFinite(value) ? value : sourceIndex;
}

function facadeMetadata(facades, sourceIndex) {
  const city = facades?.city ?? {};
  const styles = facades?.styles ?? {};
  let styleId = 0;

  if (Array.isArray(city.s)) {
    styleId = Number(city.s[sourceIndex] ?? 0);
  } else if (typeof city.s === 'string') {
    const encodedStyle = city.s[sourceIndex];

    styleId = encodedStyle
      ? Number.parseInt(encodedStyle, 36)
      : 0;
  }

  if (!Number.isFinite(styleId)) {
    styleId = 0;
  }

  return styles[String(styleId)] ?? {};
}

function inferUse(floors, areaSquareMetres) {
  if (floors >= 4) {
    return {
      primaryUse: 'mixed_use_residential',
      groundFloorUse: [
        'retail',
        'residential_lobby'
      ],
      upperFloorUse: [
        'residential'
      ]
    };
  }

  if (areaSquareMetres < 600) {
    return {
      primaryUse: 'retail',
      groundFloorUse: [
        'retail'
      ],
      upperFloorUse: []
    };
  }

  return {
    primaryUse: 'warehouse_or_public',
    groundFloorUse: [
      'service'
    ],
    upperFloorUse: []
  };
}

function generatedEntrances(primaryUse, edge) {
  if (primaryUse === 'mixed_use_residential') {
    return [
      {
        kind: 'residential',
        edge,
        offset_ratio: 0.35,
        width_m: 1.8,
        provenance: 'rule_generated',
        confidence: 0.2
      },
      {
        kind: 'retail',
        edge,
        offset_ratio: 0.65,
        width_m: 2.4,
        provenance: 'rule_generated',
        confidence: 0.2
      }
    ];
  }

  if (primaryUse === 'retail') {
    return [
      {
        kind: 'retail',
        edge,
        offset_ratio: 0.5,
        width_m: 2.4,
        provenance: 'rule_generated',
        confidence: 0.2
      }
    ];
  }

  return [
    {
      kind: 'service',
      edge,
      offset_ratio: 0.5,
      width_m: 2,
      provenance: 'rule_generated',
      confidence: 0.2
    }
  ];
}

function semanticItem(building, sourceIndex, facades, usedIds) {
  const id = buildingId(building, sourceIndex, usedIds);
  const footprint = normalizeFootprint(building.p, id);

  const height = Number(building.h);
  const baseY = Number(building.y ?? 0);

  if (!isFiniteNumber(height) || height <= 0) {
    throw new Error(`${id}: height must be a finite number greater than zero`);
  }

  if (!isFiniteNumber(baseY)) {
    throw new Error(`${id}: base y must be a finite number`);
  }

  const metadata = facadeMetadata(facades, sourceIndex);

  let floorHeight = Number(metadata.floor ?? 3);

  if (!isFiniteNumber(floorHeight)) {
    floorHeight = 3;
  }

  floorHeight = clamp(floorHeight, 2.5, 6);

  const floors = clamp(
    Math.max(1, Math.round(height / floorHeight)),
    1,
    80
  );

  const area = polygonArea(footprint);

  if (!Number.isFinite(area) || area <= 0) {
    throw new Error(`${id}: footprint area must be greater than zero`);
  }

  const use = inferUse(floors, area);
  const entranceEdge = longestEdgeIndex(footprint);

  return {
    id,
    schema_version: 1,
    source_index: sourceIndex,
    height_m: Number(height.toFixed(3)),
    base_y_m: Number(baseY.toFixed(3)),
    floors,
    floor_height_m: Number(floorHeight.toFixed(3)),
    primary_use: use.primaryUse,
    ground_floor_use: use.groundFloorUse,
    upper_floor_use: use.upperFloorUse,
    functional_level: 'F1',
    entrances: generatedEntrances(
      use.primaryUse,
      entranceEdge
    ),
    facade_system: normalizeStyleName(metadata.name),
    roof_type: 'flat',
    construction_period: 'unknown',
    provenance: {
      footprint: 'public_data',
      height: 'rule_generated',
      use: 'rule_generated',
      entrance: 'rule_generated',
      floors: 'derived'
    },
    confidence: {
      footprint: 0.8,
      height: 0.55,
      use: 0.35,
      entrance: 0.2,
      floors: 0.55
    },
    seed: seedFromId(id, sourceIndex),
    overrides: {}
  };
}

function main() {
  const argumentsMap = parseArgs(process.argv);

  const buildingsPath =
    argumentsMap.buildings ??
    'app/public/data/buildings.json';

  const facadesPath =
    argumentsMap.facades ??
    'app/public/data/facades.json';

  const outputPath =
    argumentsMap.out ??
    'app/public/data/building-semantics.json';

  if (!fs.existsSync(buildingsPath)) {
    throw new Error(`missing buildings file: ${buildingsPath}`);
  }

  const buildingData = readJson(buildingsPath);

  const facadeData = fs.existsSync(facadesPath)
    ? readJson(facadesPath)
    : {};

  const buildings = buildingData.b;

  if (!Array.isArray(buildings) || buildings.length === 0) {
    throw new Error(
      'buildings file must contain a non-empty b array'
    );
  }

  // Seed the id pool with the ids that will be kept verbatim, so generated ids
  // cannot collide with them.
  const usedIds = new Set();

  for (const building of buildings) {
    if (
      typeof building.id === 'string' &&
      /^B[0-9A-Za-z_-]+$/.test(building.id.trim())
    ) {
      usedIds.add(building.id.trim());
    }
  }

  const items = buildings.map((building, sourceIndex) => {
    const item = semanticItem(
      building,
      sourceIndex,
      facadeData,
      usedIds
    );

    usedIds.add(item.id);

    return item;
  });

  const result = {
    schema: 'building_semantic_v1',
    generated_at: generatedAt(),
    source: {
      buildings: buildingsPath,
      facades: facadesPath
    },
    items
  };

  fs.mkdirSync(path.dirname(outputPath), {
    recursive: true
  });

  fs.writeFileSync(
    outputPath,
    `${JSON.stringify(result, null, 2)}\n`,
    'utf8'
  );

  const counts = {};

  for (const item of items) {
    counts[item.primary_use] =
      (counts[item.primary_use] ?? 0) + 1;
  }

  console.log('BUILDING SEMANTICS GENERATED');
  console.log(` - items: ${items.length}`);
  console.log(
    ` - F1: ${
      items.filter(
        item => item.functional_level === 'F1'
      ).length
    }`
  );

  for (const key of Object.keys(counts).sort()) {
    console.log(` - ${key}: ${counts[key]}`);
  }

  console.log(` - output: ${outputPath}`);
}

try {
  main();
} catch (error) {
  console.error(
    `BUILDING SEMANTICS GENERATION FAILED: ${error.message}`
  );
  process.exit(1);
}
