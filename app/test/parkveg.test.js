import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import * as THREE from 'three';
import {
  PARK_VEG_SLOTS,
  SLOT_GRADE,
  encodeCrownAttributes,
  createParkFoliageMaterial,
  isValidSaltlakeWetlandPoint,
} from '../src/modules/parkveg.js';
import { clearBuildingsByCentroid } from '../src/modules/citylandmarks.js';
import { orientTowardNearestRoad } from '../src/modules/bgrade_interact.js';

const ROOT = path.resolve(import.meta.dirname, '..', '..');

test('encodeCrownAttributes writes aCrownAttr in [0,1] without touching color', () => {
  const geo = new THREE.BoxGeometry(2, 4, 2);
  geo.translate(0, 2, 0);
  encodeCrownAttributes(geo, 2.5, 2.0, 0.82);

  assert.equal(geo.attributes.color, undefined, 'must not overwrite vertex color attribute');
  const attr = geo.attributes.aCrownAttr;
  assert.ok(attr, 'aCrownAttr attribute must exist');
  assert.equal(attr.itemSize, 3);
  const nrm = geo.attributes.normal;
  for (let i = 0; i < attr.count; i++) {
    const r = attr.getX(i), g = attr.getY(i), b = attr.getZ(i);
    assert.ok(r >= 0 && r <= 1, `bend out of range: ${r}`);
    assert.ok(g >= 0 && g <= 1, `flutter out of range: ${g}`);
    assert.ok(b >= 0.3 && b <= 1, `ao out of range: ${b}`);
    const len = Math.hypot(nrm.getX(i), nrm.getY(i), nrm.getZ(i));
    assert.ok(Math.abs(len - 1) < 1e-4, `normal not normalized: ${len}`);
  }
});

test('clearBuildingsByCentroid never slices corner-grazing buildings diagonally', () => {
  // Building 0: centroid at x=10, z=0 (safe), one corner at x=-1 (inside road x < 0)
  // Building 1: centroid at x=-5, z=0 (inside road x < 0)
  const positions = new Float32Array([
    // bldg 0 (4 vertices: 2 wall triangles)
    -1, 0, 0,
     10, 0, 0,
    -1, 15, 0,
     21, 15, 0,
    // bldg 1 (3 vertices: centroid inside road)
    -8, 0, 0,
    -4, 0, 0,
    -3, 12, 0,
  ]);
  const posAttr = new THREE.BufferAttribute(positions, 3);
  const start = new Int32Array([0, 4]);
  const eye = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
  const cleared = clearBuildingsByCentroid(posAttr, start, eye, (wx) => wx < 0);

  assert.equal(cleared, 1, 'only building 1 with centroid in road should clear');
  for (let i = 0; i < 4; i++) {
    assert.ok(posAttr.getY(i) >= 0, `building 0 vertex ${i} must stay intact`);
  }
  for (let i = 4; i < 7; i++) {
    assert.equal(posAttr.getY(i), -250, `building 1 vertex ${i} must sink together`);
  }
});

test('12 repacked 8C GLBs and shared bark WebPs exist within 1.5 MB budget', () => {
  assert.equal(PARK_VEG_SLOTS.length, 12);
  let total = 0;
  for (const s of PARK_VEG_SLOTS) {
    const p = path.join(ROOT, 'app', 'public', 'models', 'veg', s.file);
    assert.ok(fs.existsSync(p), `missing GLB: ${s.file}`);
    const sz = fs.statSync(p).size;
    assert.ok(sz > 1000 && sz < 220 * 1024, `${s.file} unexpected size: ${sz}`);
    total += sz;
  }
  for (const t of ['bark_pbr_c.webp', 'bark_pbr_n.webp']) {
    const p = path.join(ROOT, 'app', 'public', 'tex', 'veg', t);
    assert.ok(fs.existsSync(p), `missing bark texture: ${t}`);
    total += fs.statSync(p).size;
  }
  const metaP = path.join(ROOT, 'app', 'public', 'data', 'park_veg_v2_meta.json');
  assert.ok(fs.existsSync(metaP), 'missing park_veg_v2_meta.json');
  total += fs.statSync(metaP).size;
  assert.ok(total <= 1.5 * 1024 * 1024, `park veg bundle ${total} exceeds 1.5 MB`);
});

test('orientTowardNearestRoad faces bus shelter (+Z) directly toward road carriageway', () => {
  const roads = JSON.parse(fs.readFileSync(path.join(ROOT, 'app', 'public', 'data', 'roads.json'), 'utf8'));
  // Hongqi West St bus shelter: raw_yaw = 0.400, nearest road centerline vector is (-2.75, -6.47)
  const bx = -157.7, bz = -248.2;
  const yaw = orientTowardNearestRoad(bx, bz, 0.40, roads);
  const fx = Math.sin(yaw), fz = Math.cos(yaw);
  const vx = -2.75, vz = -6.47, vl = Math.hypot(vx, vz);
  const dot = fx * (vx / vl) + fz * (vz / vl);
  assert.ok(dot > 0.95, `bus shelter +Z should face road (dot=${dot.toFixed(3)})`);
});

test('isValidSaltlakeWetlandPoint excludes viewing platform, 50m causeway, and dykeroad, while allowing east bank shoreline toe', () => {
  const feats = JSON.parse(fs.readFileSync(path.join(ROOT, 'app', 'public', 'data', 'saltlake', 'features.json'), 'utf8'));
  const cw = JSON.parse(fs.readFileSync(path.join(ROOT, 'app', 'public', 'data', 'saltlake', 'causeway.json'), 'utf8'));
  const opts = { cwDeckHalf: 25.8, platPad: 8, dykeRoadPad: 35 };
  assert.equal(isValidSaltlakeWetlandPoint(1953.2, 2561.2, feats.platform, cw.cl, feats.dykeroad.p, opts), false, 'inside 58m platform');
  assert.equal(isValidSaltlakeWetlandPoint(1918.0, 2387.2, feats.platform, cw.cl, feats.dykeroad.p, opts), false, 'on causeway carriageway');
  assert.equal(isValidSaltlakeWetlandPoint(2050.5, 2504.2, feats.platform, cw.cl, feats.dykeroad.p, opts), false, 'on rainbow arch dykeroad junction');
  assert.equal(isValidSaltlakeWetlandPoint(1943.9, 2371.3, feats.platform, cw.cl, feats.dykeroad.p, opts), true, 'east embankment shoreline toe (30.3m east)');
});

test('encodeCrownAttributes biases lower-half normals upward and enforces AO floor >= 0.55', () => {
  const geo = new THREE.BoxGeometry(4, 6, 4);
  geo.translate(0, 4, 0);
  encodeCrownAttributes(geo, 4.0, 3.5, 0.84, { isHerb: false });

  const pos = geo.attributes.position;
  const nrm = geo.attributes.normal;
  const attr = geo.attributes.aCrownAttr;
  let lowCount = 0;
  let lowNySum = 0;
  for (let i = 0; i < pos.count; i++) {
    assert.ok(attr.getZ(i) >= 0.55, `AO floor below 0.55: ${attr.getZ(i)}`);
    if (pos.getY(i) < 4.0) {
      lowCount++;
      lowNySum += nrm.getY(i);
    }
  }
  assert.ok(lowCount > 0);
  assert.ok(lowNySum / lowCount > 0.05, `lower-half normals must bias upward, got mean ny=${lowNySum / lowCount}`);
});

test('createParkFoliageMaterial compiles linear-space AO/translucency and no-flip normals without post-tonemap darkening', () => {
  const mat = createParkFoliageMaterial({ albedoTint: [1.5, 1.2, 0.8] });
  assert.ok(mat.roughness >= 0.8, 'foliage must be matte to avoid plastic specular');
  assert.equal(mat.alphaToCoverage, true);

  const mockShader = {
    uniforms: {},
    vertexShader: '#include <common>\n#include <begin_vertex>',
    fragmentShader: '#include <common>\n#include <color_fragment>\n#include <normal_fragment_begin>\n#include <lights_fragment_maps>\n#include <lights_fragment_end>\n#include <dithering_fragment>',
  };
  mat.onBeforeCompile(mockShader, {});

  assert.equal(mockShader.fragmentShader.includes('gl_FragColor.rgb *= mix'), false, 'must NOT darken gl_FragColor in dithering_fragment after tonemap');
  assert.ok(mockShader.fragmentShader.includes('uAlbedoTint * mix(uAoFloor, 1.0, vCanopyAO)'), 'must apply albedoTint & AO in linear color_fragment');
  assert.equal(mockShader.fragmentShader.includes('normal *= faceDirection;'), false, 'must strip faceDirection flip on double-sided leaf cards');
  assert.ok(mockShader.fragmentShader.includes('uZenithFill'), 'must add zenith IBL fill');
  assert.ok(mockShader.fragmentShader.includes('uTranslucencyScale') && mockShader.fragmentShader.includes('reflectedLight.directSpecular *= 0.15;'));
});

test('SLOT_GRADE covers all 12 PARK_VEG_SLOTS with valid parameters', () => {
  for (const s of PARK_VEG_SLOTS) {
    const g = SLOT_GRADE[s.slot];
    assert.ok(g, `missing SLOT_GRADE for ${s.slot}`);
    assert.equal(g.tint.length, 3);
    assert.equal(g.trans.length, 3);
    assert.ok(g.fill > 0.5 && g.fill <= 1.2);
  }
});
