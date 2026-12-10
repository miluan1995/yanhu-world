import test from 'node:test';
import assert from 'node:assert/strict';
import { createPlacement } from '../src/modules/placement.js';

function makeColGrid(boxes) {
  const map = new Map();
  for (const b of boxes) {
    const gx = Math.floor(((b.minx + b.maxx) * 0.5) / 50);
    const gz = Math.floor(((b.minz + b.maxz) * 0.5) / 50);
    const k = gx + ',' + gz;
    if (!map.has(k)) map.set(k, []);
    map.get(k).push(b);
  }
  return map;
}

test('rejects wall_mount without a valid oriented wall anchor', () => {
  const p = createPlacement();
  assert.equal(p.claim({ x: 500, z: 500, tag: 'wall_mount' }).reason, 'no_wall_anchor');
  assert.equal(p.claim({ x: 500, z: 500, tag: 'wall_mount', wallAnchor: { x: 500, z: 500, nx: 0, nz: 0 } }).reason, 'no_wall_anchor');
  assert.equal(p.claim({ x: 500, z: 500, tag: 'wall_mount', wallAnchor: { x: 500, z: 500, nx: 1, nz: 0 } }).ok, true);
});

test('rejects vehicles and props inside topological or signalized junctions', () => {
  const roads = [
    { p: [[400, 0], [500, 0]] },
    { p: [[500, -100], [500, 0], [500, 100]] },
    { p: [[500, 0], [600, 0]] },
  ];
  const atlas = { nodes: [[800, 800]] };
  const p = createPlacement({ roads, atlas });
  assert.equal(p.claim({ x: 505, z: 5, r: 2, tag: 'vehicle' }).reason, 'junction');
  assert.equal(p.claim({ x: 806, z: 796, r: 1, tag: 'prop' }).reason, 'junction');
  assert.equal(p.claim({ x: 550, z: 5, r: 2, tag: 'vehicle' }).ok, true);
});

test('rejects trees and benches placed inside building footprints', () => {
  const colGrid = makeColGrid([{ minx: 410, maxx: 430, minz: 410, maxz: 430 }]);
  const p = createPlacement({ colGrid });
  assert.equal(p.claim({ x: 420, z: 420, r: 1.5, tag: 'tree' }).reason, 'building');
  assert.equal(p.claim({ x: 450, z: 450, r: 1.5, tag: 'tree' }).ok, true);
});

test('rejects placements inside bridge keepout boxes and landmark clearance zones', () => {
  const atlas = { keepouts: [{ bb: [900, 900, 940, 940] }] };
  const landmarks = [{ name: '博物馆', x: 1200, z: 1200, base: 60 }];
  const p = createPlacement({ atlas, landmarks });
  assert.equal(p.claim({ x: 920, z: 920, r: 1.5, tag: 'prop' }).reason, 'keepout');
  assert.equal(p.claim({ x: 1210, z: 1210, r: 1.5, tag: 'prop' }).reason, 'landmark');
  assert.equal(p.claim({ x: 1300, z: 1300, r: 1.5, tag: 'prop' }).ok, true);
});

test('protects zhonglou core and clutter zone from duplicate prop stacking', () => {
  const p = createPlacement({ coreRadius: 185, clutterRadius: 265 });
  assert.equal(p.claim({ x: 50, z: 50, r: 1.5, tag: 'vehicle' }).reason, 'core_zone');
  assert.equal(p.claim({ x: 220, z: 0, r: 0.5, tag: 'wall_mount', allowCore: true, allowClutterZone: false, wallAnchor: { x: 220, z: 0, nx: 1, nz: 0 } }).reason, 'clutter_zone');
  assert.equal(p.claim({ x: 350, z: 0, r: 0.5, tag: 'wall_mount', allowClutterZone: false, wallAnchor: { x: 350, z: 0, nx: 1, nz: 0 } }).ok, true);
});

test('enforces busstop spacing and clears nearby vehicles and trees', () => {
  const p = createPlacement();
  assert.equal(p.reserve(700, 700, 4, 'busstop', 'busstop.js'), true);
  assert.equal(p.claim({ x: 704, z: 700, r: 2, tag: 'vehicle' }).reason, 'overlap');
  assert.equal(p.claim({ x: 730, z: 700, r: 4, tag: 'busstop' }).reason, 'overlap');
  assert.equal(p.claim({ x: 765, z: 700, r: 4, tag: 'busstop' }).ok, true);
});

test('tracks reservation and rejection counters accurately', () => {
  const p = createPlacement();
  p.reserve(500, 500, 3, 'landmark', 'lm');
  p.claim({ x: 600, z: 600, r: 1.5, tag: 'prop' });
  p.claim({ x: 600, z: 600, r: 1.5, tag: 'prop' });
  const st = p.stats();
  assert.equal(st.reserved, 1);
  assert.equal(st.accepted, 1);
  assert.equal(st.rejected, 1);
  assert.equal(st.byReason.overlap, 1);
});

test('zoneAt prioritizes fine parcels over coarse zones and areaAt resolves area id', () => {
  const atlas = {
    areas: [
      { id: 'P5', p: [[2500, -4500], [6000, -4500], [6000, -1300], [2500, -1300]] },
    ],
    zones: [
      { lu: 'RES', p: [[2900, -3200], [3300, -3200], [3300, -2800], [2900, -2800]] },
    ],
    parcels: [
      { lu: 'PARK', p: [[3000, -3100], [3100, -3100], [3100, -3000], [3000, -3000]] },
    ],
  };
  const p = createPlacement({ atlas });
  assert.equal(p.areaAt(3050, -3050), 'P5');
  assert.equal(p.areaAt(100, 100), null);
  assert.equal(p.zoneAt(3050, -3050), 'PARK');
  assert.equal(p.zoneAt(2950, -3150), 'RES');
  assert.equal(p.zoneAt(100, 100), null);
});

test('deniedZones rejects props falling inside water, salt lake, or park zones', () => {
  const atlas = {
    zones: [
      { lu: 'WATER', p: [[400, 400], [500, 400], [500, 500], [400, 500]] },
      { lu: 'SALT', p: [[600, 400], [700, 400], [700, 500], [600, 500]] },
    ],
  };
  const p = createPlacement({ atlas });
  assert.equal(p.claim({ x: 450, z: 450, tag: 'vehicle', deniedZones: ['WATER', 'SALT', 'AIR'] }).reason, 'zone_mismatch');
  assert.equal(p.claim({ x: 650, z: 450, tag: 'prop', deniedZones: ['WATER', 'SALT', 'AIR'] }).reason, 'zone_mismatch');
  assert.equal(p.claim({ x: 850, z: 450, tag: 'prop', deniedZones: ['WATER', 'SALT', 'AIR'] }).ok, true);
});

test('allowedZones permits wall_mount in COM/CIV and blocks PARK wall_mount', () => {
  const atlas = {
    zones: [
      { lu: 'COM', p: [[1000, 1000], [1200, 1000], [1200, 1200], [1000, 1200]] },
      { lu: 'PARK', p: [[1300, 1000], [1500, 1000], [1500, 1200], [1300, 1200]] },
    ],
  };
  const p = createPlacement({ atlas });
  assert.equal(p.claim({
    x: 1100, z: 1100, tag: 'wall_mount',
    wallAnchor: { x: 1100, z: 1100, nx: 1, nz: 0 },
    allowedZones: ['COM', 'CIV', 'IND', 'OLD'],
    deniedZones: ['PARK', 'GRN', 'WATER', 'SALT'],
  }).ok, true);
  assert.equal(p.claim({
    x: 1400, z: 1100, tag: 'wall_mount',
    wallAnchor: { x: 1400, z: 1100, nx: 1, nz: 0 },
    allowedZones: ['COM', 'CIV', 'IND', 'OLD'],
    deniedZones: ['PARK', 'GRN', 'WATER', 'SALT'],
  }).reason, 'zone_mismatch');
});

test('civic_bldg enforces CIV/COM land-use constraints and blocks PARK/WATER', () => {
  const atlas = {
    parcels: [
      { lu: 'CIV', p: [[3400, -2300], [3600, -2300], [3600, -2100], [3400, -2100]] },
      { lu: 'PARK', p: [[3700, -2300], [3900, -2300], [3900, -2100], [3700, -2100]] },
    ],
  };
  const p = createPlacement({ atlas });
  assert.equal(p.claim({
    x: 3500, z: -2200, r: 15, tag: 'civic_bldg',
    allowedZones: ['CIV'], deniedZones: ['WATER', 'SALT', 'AIR', 'PARK', 'GRN'],
  }).ok, true);
  assert.equal(p.claim({
    x: 3800, z: -2200, r: 15, tag: 'civic_bldg',
    allowedZones: ['CIV'], deniedZones: ['WATER', 'SALT', 'AIR', 'PARK', 'GRN'],
  }).reason, 'zone_mismatch');
});

test('placed civic_bldg footprint prevents vehicles and trees from overlapping inside', () => {
  const p = createPlacement();
  assert.equal(p.claim({ x: 2850, z: -3150, r: 15.5, tag: 'civic_bldg' }).ok, true);
  assert.equal(p.claim({ x: 2856, z: -3150, r: 2.5, tag: 'vehicle' }).reason, 'overlap');
  assert.equal(p.claim({ x: 2864, z: -3150, r: 2.6, tag: 'tree' }).reason, 'overlap');
  assert.equal(p.claim({ x: 2875, z: -3150, r: 2.5, tag: 'vehicle' }).ok, true);
});

