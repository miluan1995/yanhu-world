import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { createTerrainOracle } from '../src/core/terrain_oracle.js';
import { SPOTS, pointInPad, getAllClearZones, clearGenericBoxes } from '../src/core/spot_registry.js';
import * as THREE from 'three';
import { classifyNightMaterial, attachNightFacade, syncNightFacade } from '../src/core/night_facade.js';
import { cloneBakedGeometry, promoteQuantizedAttributes } from '../src/core/geometry_utils.js';
import { createOuterStreamController } from '../src/modules/wave1_hero_buildings.js';
import { CITY_LANDMARKS, clearBuildingsByCentroid } from '../src/modules/citylandmarks.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const APP_ROOT = path.resolve(__dirname, '..');
const DATA_DIR = path.join(APP_ROOT, 'public', 'data');
const LM_DIR = path.join(APP_ROOT, 'public', 'models', 'landmarks');

function readJson(relPath) {
  return JSON.parse(fs.readFileSync(path.join(DATA_DIR, relPath), 'utf8'));
}

function readGlbJson(filePath) {
  const buf = fs.readFileSync(filePath);
  assert.equal(buf.toString('utf8', 0, 4), 'glTF', `invalid GLB header: ${filePath}`);
  const chunkLen = buf.readUInt32LE(12);
  const chunkType = buf.toString('utf8', 16, 20);
  assert.equal(chunkType, 'JSON', `first GLB chunk must be JSON: ${filePath}`);
  return JSON.parse(buf.toString('utf8', 20, 20 + chunkLen));
}

function sampleN0Height(world, hGrid, x, z) {
  const T = world.terrain;
  const fj = (x - T.x0) / T.step;
  const fi = (z - T.z0) / T.step;
  const j0 = Math.min(Math.max(Math.floor(fj), 0), T.nx - 2);
  const i0 = Math.min(Math.max(Math.floor(fi), 0), T.nz - 2);
  const tx = Math.min(Math.max(fj - j0, 0), 1);
  const tz = Math.min(Math.max(fi - i0, 0), 1);
  const a = hGrid[i0 * T.nx + j0];
  const b = hGrid[i0 * T.nx + j0 + 1];
  const c = hGrid[(i0 + 1) * T.nx + j0];
  const d = hGrid[(i0 + 1) * T.nx + j0 + 1];
  return tx + tz <= 1
    ? a + (b - a) * tx + (c - a) * tz
    : d + (c - d) * (1 - tx) + (b - d) * (1 - tz);
}

function sampleFarHeight(farMeta, farGrid, x, z) {
  const { x0, z0, step, nx, nz } = farMeta;
  const fj = Math.min(Math.max((x - x0) / step, 0), nx - 1.001);
  const fi = Math.min(Math.max((z - z0) / step, 0), nz - 1.001);
  const j0 = Math.min(Math.max(Math.floor(fj), 0), nx - 2);
  const i0 = Math.min(Math.max(Math.floor(fi), 0), nz - 2);
  const tx = Math.min(Math.max(fj - j0, 0), 1);
  const tz = Math.min(Math.max(fi - i0, 0), 1);
  const a = farGrid[i0 * nx + j0];
  const b = farGrid[i0 * nx + j0 + 1];
  const c = farGrid[(i0 + 1) * nx + j0];
  const d = farGrid[(i0 + 1) * nx + j0 + 1];
  return (a * (1 - tx) + b * tx) * (1 - tz) + (c * (1 - tx) + d * tx) * tz;
}

test('TerrainOracle: priority order, excludeBounds, deck max, pad override, and Render Gate isolation', () => {
  const n0Bounds = { x0: -820, x1: 2463, z0: -2298, z1: 1697 };

  const playOracle = createTerrainOracle({ isShot: false });
  playOracle.registerSource('n0', { priority: 10, heightAt: () => 5.0 });
  playOracle.registerSource('city', { priority: 50, excludeBounds: n0Bounds, heightAt: () => 14.0 });
  playOracle.registerSource('saltlake_deck', { priority: 120, heightAt: (x) => (x > 1900 ? 18.0 : null) });
  playOracle.registerPad('test_pad', (x, z) => (x === 3480 && z === -2220 ? 15.5 : null));
  playOracle.registerSurfaceSampler((x) => (x === 100 ? 6.2 : x === 200 ? 999 : null));

  // Inside N0: city excluded, n0 wins
  assert.equal(playOracle.sampleBase(0, 0), 5.0);
  // Outside N0 and outside deck (x <= 1900): city (priority 50) beats n0 (priority 10)
  assert.equal(playOracle.sampleBase(-3000, -3000), 14.0);
  // Deck (priority >= 100) takes max over base
  assert.equal(playOracle.sampleBase(2000, 0), 18.0);
  // Pad overrides base in gameplay
  assert.equal(playOracle.sample(3480, -2220), 15.5);
  // Surface raycast takes max when within 30m sanity window, rejects spikes (>180m)
  assert.equal(playOracle.sample(100, 0), 6.2);
  assert.equal(playOracle.sample(200, 0), 5.0);

  // Render Gate (isShot: true) must ignore pads & surface raycast completely
  const shotOracle = createTerrainOracle({ isShot: true });
  shotOracle.registerSource('n0', { priority: 10, heightAt: () => 5.0 });
  shotOracle.registerPad('test_pad', () => 99.0);
  shotOracle.registerSurfaceSampler(() => 12.0);
  assert.equal(shotOracle.sample(0, 0), 5.0);
  assert.equal(shotOracle.sampleSurface(0, 0), null);

  // notifyRegionReady fans out deterministically and blocks re-entrancy
  let calls = 0;
  playOracle.registerSync('a', (o) => {
    calls++;
    o.notifyRegionReady('reentrant');
  });
  playOracle.registerSync('b', () => { calls++; });
  playOracle.notifyRegionReady('district');
  assert.equal(calls, 2);
});

test('SpotRegistry: all 18 Yuncheng spots have valid metadata, DEM elevations, and pad/hero invariants', () => {
  const spotKeys = Object.keys(SPOTS);
  assert.equal(spotKeys.length, 18, 'expected 18 canonical Yuncheng teleport spots');

  const world = readJson('world.json');
  const n0Buf = fs.readFileSync(path.join(DATA_DIR, world.terrain.file));
  const n0Grid = new Float32Array(n0Buf.buffer, n0Buf.byteOffset, n0Buf.byteLength / 4);

  const farMeta = readJson('saltlake/far.json');
  const farBuf = fs.readFileSync(path.join(DATA_DIR, 'saltlake', farMeta.file));
  const farGrid = new Float32Array(farBuf.buffer, farBuf.byteOffset, farBuf.byteLength / 4);

  const E = world.extent;
  const inN0 = (x, z) => x > E.x0 && x < E.x1 && z > E.z0 && z < E.z1;

  for (const [id, sp] of Object.entries(SPOTS)) {
    assert.ok(sp.name && sp.name.length >= 2, `${id} missing name`);
    assert.ok(sp.desc && sp.desc.length >= 4, `${id} missing desc`);
    const hasCoords = Boolean(sp.spawn || (Number.isFinite(sp.wx) && Number.isFinite(sp.wz)) || (Number.isFinite(sp.lx) && Number.isFinite(sp.lz)));
    assert.ok(hasCoords, `${id} missing valid coordinates`);

    const wx = sp.spawn ? world.spawn.x : sp.wx;
    const wz = sp.spawn ? world.spawn.z : sp.wz;
    if (Number.isFinite(wx) && Number.isFinite(wz)) {
      const y = inN0(wx, wz) ? sampleN0Height(world, n0Grid, wx, wz) : sampleFarHeight(farMeta, farGrid, wx, wz);
      assert.ok(Number.isFinite(y), `${id} DEM elevation is not finite at (${wx}, ${wz})`);
      assert.ok(y > -60 && y < 120, `${id} DEM elevation ${y} out of Yuncheng physical range`);
    }

    if (sp.heroTarget && Number.isFinite(wx) && Number.isFinite(wz)) {
      const dist = Math.hypot(wx - sp.heroTarget.x, wz - sp.heroTarget.z);
      assert.ok(dist >= 10 && dist <= sp.heroTarget.maxDist, `${id} spawn-to-hero distance ${dist.toFixed(1)}m outside [10, ${sp.heroTarget.maxDist}]`);
    }
  }

  // Hospital W4_02 hero placement matches SPOTS.hospital and sits inside hospital_forecourt_pad
  const w4 = readJson('wave4_hero_placements.json');
  const hospPlacement = (w4.placements || []).find((p) => p.arch === 'W4_02');
  assert.ok(hospPlacement, 'W4_02 hospital hero placement must exist in wave4_hero_placements.json');
  assert.ok(pointInPad(SPOTS.hospital.padSpec, hospPlacement.x, hospPlacement.z), 'W4_02 building must sit inside hospital pad');
  assert.ok(pointInPad(SPOTS.hospital.padSpec, SPOTS.hospital.wx, SPOTS.hospital.wz), 'hospital spawn must sit inside hospital pad');

  // College spawn and hero anchor both sit inside college_campus_pad
  assert.ok(pointInPad(SPOTS.college.padSpec, SPOTS.college.wx, SPOTS.college.wz), 'college spawn must sit inside college pad');
  assert.ok(pointInPad(SPOTS.college.padSpec, SPOTS.college.heroTarget.x, SPOTS.college.heroTarget.z), 'college hero must sit inside college pad');

  // Outer landmark & civic pads contain both spawn and heroTarget
  for (const spotId of ['museum', 'wanda', 'northstation', 'airport', 'peoplespark', 'busterminal']) {
    const sp = SPOTS[spotId];
    assert.ok(sp.padSpec, `${spotId} must define padSpec`);
    assert.ok(pointInPad(sp.padSpec, sp.wx, sp.wz), `${spotId} spawn must sit inside ${sp.padSpec.id}`);
    assert.ok(pointInPad(sp.padSpec, sp.heroTarget.x, sp.heroTarget.z), `${spotId} heroTarget must sit inside ${sp.padSpec.id}`);
  }

  // Nanfeng pavilion (W4_04_02) must clear central Phoenix sculpture (>= 35m)
  const nanfengPav = (w4.placements || []).find((p) => p.slot_id === 'W4_04_02');
  assert.ok(nanfengPav, 'W4_04_02 nanfeng pavilion must exist');
  assert.ok(
    Math.hypot(nanfengPav.x - SPOTS.nanfeng.heroTarget.x, nanfengPav.z - SPOTS.nanfeng.heroTarget.z) >= 35,
    'W4_04_02 pavilion must clear Nanfeng main sculpture center by >= 35m'
  );

  // Peoplespark spawn must sit outside W4_04_01 pavilion (>= 12m)
  const parkPav = (w4.placements || []).find((p) => p.slot_id === 'W4_04_01');
  assert.ok(parkPav, 'W4_04_01 peoplespark pavilion must exist');
  assert.ok(
    Math.hypot(SPOTS.peoplespark.wx - parkPav.x, SPOTS.peoplespark.wz - parkPav.z) >= 12,
    'peoplespark spawn must sit outside W4_04_01 pavilion by >= 12m'
  );

  // Rainbow arch spawn must stand back >= 15m from arch center (2050.51, 2504.23)
  assert.ok(
    Math.hypot(SPOTS.rainbow.wx - 2050.51, SPOTS.rainbow.wz - 2504.23) >= 15,
    'rainbow spawn must stand back >= 15m from arch center'
  );

  // Guandi Temple sightline invariant: spawn at courtAxisD sits in open courtyard between 崇宁殿 (-77.2) and 气肃千秋坊 (-50)
  const d = SPOTS.guandi.courtAxisD;
  assert.ok(d > -77.2 + 10 && d < -50 - 10, `guandi courtAxisD=${d} must have >10m sightline clearance from Chongning Hall & Paifang`);
});

test('SpotRegistry: clearGenericBoxes is idempotent and never modifies ground or road meshes', () => {
  const makeTriMesh = (name, cx, cz, userData = {}) => {
    const arr = new Float32Array([
      cx - 2, 10, cz - 2,
      cx + 2, 10, cz - 2,
      cx,     10, cz + 2,
    ]);
    return {
      isMesh: true,
      isInstancedMesh: false,
      name,
      userData,
      matrixWorld: { elements: [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1] },
      updateMatrixWorld() {},
      geometry: {
        attributes: {
          position: {
            count: 3,
            needsUpdate: false,
            getX: (i) => arr[i * 3],
            getY: (i) => arr[i * 3 + 1],
            getZ: (i) => arr[i * 3 + 2],
            setY: (i, v) => { arr[i * 3 + 1] = v; },
          },
        },
        computeBoundingSphere() {},
      },
      _arr: arr,
    };
  };

  const hospWhiteBox = makeTriMesh('city-l0', 3474, -2248);
  const hospGround = makeTriMesh('city-l0', 3474, -2248, { cityGround: true });
  const collegeWhiteBox = makeTriMesh('dist-bn', -6167.9, -12155.7);
  const fakeScene = {
    traverse(fn) {
      fn(hospWhiteBox);
      fn(hospGround);
      fn(collegeWhiteBox);
    },
  };

  const zones = getAllClearZones();
  assert.ok(zones.length >= 2);
  const firstCleared = clearGenericBoxes(fakeScene, zones);
  assert.equal(firstCleared, 2, 'should sink both overlapping hospital & college generic white-box triangles');
  assert.equal(hospWhiteBox._arr[1], -250);
  assert.equal(collegeWhiteBox._arr[1], -250);
  assert.equal(hospGround._arr[1], 10, 'ground mesh must never be modified');

  const secondCleared = clearGenericBoxes(fakeScene, zones);
  assert.equal(secondCleared, 0, 'second pass must be idempotent (0 triangles re-processed)');
});

test('NightFacade: real Wanda & landmark GLBs classify night materials cleanly and isolate Render Gate', () => {
  const wandaPath = path.join(LM_DIR, 'yuncheng_wanda.glb');
  const wandaGltf = readGlbJson(wandaPath);
  const matNames = (wandaGltf.materials || []).map((m) => m.name || '');

  const expectedWandaUpper = [
    'WandaWhiteAlum',
    'WandaBoldYellow',
    'MallCurtainGlass',
    'DarkCharcoal',
    'ChampagneMetal',
    'MallSteel',
  ];
  for (const name of expectedWandaUpper) {
    assert.ok(matNames.includes(name), `yuncheng_wanda.glb missing expected material ${name}`);
    const spec = classifyNightMaterial(name, { hasEmissiveMap: false, hasBaseEmissive: false });
    assert.ok(spec && spec.maxI > 0, `material ${name} must receive night facade illumination`);
  }

  // Materials with existing emissiveMap or emissiveFactor are left untouched
  assert.equal(classifyNightMaterial('MallCurtainGlass', { hasEmissiveMap: true }), null);
  assert.equal(classifyNightMaterial('WandaBoldYellow', { hasBaseEmissive: true }), null);

  // Verify attachNightFacade + syncNightFacade behavior across gameplay vs Render Gate
  const makeMat = (name, hasEmissiveMap = false) => ({
    name,
    emissiveMap: hasEmissiveMap ? {} : null,
    emissive: { r: 0, g: 0, b: 0, hex: 0, setHex(h) { this.hex = h; } },
    emissiveIntensity: 0,
  });
  const mGlass = makeMat('MallCurtainGlass');
  const mEmissive = makeMat('SignageEmissive', true);
  const children = [];
  const fakeGrp = {
    traverse(fn) {
      fn({ isMesh: true, material: [mGlass, mEmissive] });
    },
    add(obj) { children.push(obj); },
  };
  class FakePointLight {
    constructor(color, intensity) {
      this.color = color;
      this.intensity = intensity;
      this.position = { set(x, y, z) { this.x = x; this.y = y; this.z = z; } };
    }
  }

  // Render Gate must return null and add 0 lights
  const shotHandle = attachNightFacade(fakeGrp, {
    isShot: true,
    PointLightCtor: FakePointLight,
    uplights: [{ x: 0, y: 12, z: 30 }],
  });
  assert.equal(shotHandle, null);
  assert.equal(children.length, 0);

  // Gameplay attaches classified materials + uplights, respects nightFactor
  const playHandle = attachNightFacade(fakeGrp, {
    isShot: false,
    PointLightCtor: FakePointLight,
    uplights: [{ x: -22, y: 12, z: 34 }],
  });
  assert.ok(playHandle);
  assert.equal(playHandle.mats.length, 1);
  assert.equal(playHandle.lights.length, 1);

  syncNightFacade(playHandle, 1);
  assert.ok(mGlass.emissiveIntensity > 0.25 && mGlass.emissiveIntensity <= 0.36);
  assert.equal(mEmissive.emissiveIntensity, 0, 'pre-existing emissiveMap material must not be overwritten');
  assert.equal(playHandle.lights[0].light.intensity, 65);

  syncNightFacade(playHandle, 0);
  assert.equal(mGlass.emissiveIntensity, 0);
  assert.equal(playHandle.lights[0].light.intensity, 0);
});

test('GeometryUtils: cloneBakedGeometry promotes quantized Uint16/Int8 GLB attributes before applyMatrix4 (prevents 65535 slab wrap-around)', () => {
  const srcGeo = new THREE.BufferGeometry();
  // Simulate KHR_mesh_quantization + EXT_meshopt_compression: Uint16 position + normalized Int8 normal
  const qPos = new Uint16Array([
    0, 0, 0,
    1000, 0, 0,
    1000, 500, 1000,
    0, 500, 1000,
  ]);
  const qNorm = new Int8Array([
    0, 127, 0,
    0, 127, 0,
    0, 127, 0,
    0, 127, 0,
  ]);
  srcGeo.setAttribute('position', new THREE.BufferAttribute(qPos, 3, false));
  srcGeo.setAttribute('normal', new THREE.BufferAttribute(qNorm, 3, true));

  // Node matrixWorld that translates & scales quantized coords into negative world-local space (like universidade_opt.glb)
  const mat = new THREE.Matrix4().compose(
    new THREE.Vector3(-3.0, -0.5, -2.5),
    new THREE.Quaternion(),
    new THREE.Vector3(0.006, 0.006, 0.005)
  );

  // Confirm the raw Three.js bug exists without promotion (negative float wraps in Uint16Array to 65533+)
  const rawBuggy = srcGeo.clone();
  rawBuggy.applyMatrix4(mat);
  rawBuggy.computeBoundingBox();
  assert.ok(
    rawBuggy.boundingBox.max.x > 60000,
    'control check: unpromoted Uint16Array applyMatrix4 should underflow to ~65535'
  );

  // Now bake via cloneBakedGeometry
  const baked = cloneBakedGeometry(srcGeo, mat, {
    yOffset: 0.5,
    BufferAttributeCtor: THREE.BufferAttribute,
  });
  const posAttr = baked.getAttribute('position');
  const normAttr = baked.getAttribute('normal');

  assert.ok(posAttr.array instanceof Float32Array, 'baked position must be Float32Array');
  assert.ok(normAttr.array instanceof Float32Array, 'baked normal must be Float32Array');
  assert.equal(normAttr.normalized, false, 'baked normal must be denormalized float32');
  assert.ok(srcGeo.getAttribute('position').array instanceof Uint16Array, 'source geometry must not be mutated');

  // Bounds must stay realistic (~6m x 3m x 5m), negative coordinates preserved, yOffset applied
  const spanX = baked.boundingBox.max.x - baked.boundingBox.min.x;
  const spanY = baked.boundingBox.max.y - baked.boundingBox.min.y;
  const spanZ = baked.boundingBox.max.z - baked.boundingBox.min.z;
  assert.ok(Math.abs(baked.boundingBox.min.x - (-3.0)) < 1e-4, `expected min.x=-3.0, got ${baked.boundingBox.min.x}`);
  assert.ok(Math.abs(baked.boundingBox.min.y - 0.0) < 1e-4, `expected min.y=0.0 after yOffset, got ${baked.boundingBox.min.y}`);
  assert.ok(Math.abs(spanX - 6.0) < 1e-4 && spanX < 50, `expected spanX=6.0, got ${spanX}`);
  assert.ok(Math.abs(spanY - 3.0) < 1e-4, `expected spanY=3.0, got ${spanY}`);
  assert.ok(Math.abs(spanZ - 5.0) < 1e-4, `expected spanZ=5.0, got ${spanZ}`);
  assert.ok(Math.abs(normAttr.getY(0) - 1.0) < 1e-3, `expected unit Y normal, got ${normAttr.getY(0)}`);

  // promoteQuantizedAttributes is idempotent on already-Float32 geometry
  const prevArr = posAttr.array;
  promoteQuantizedAttributes(baked, THREE.BufferAttribute);
  assert.equal(baked.getAttribute('position').array, prevArr, 'already-Float32 attributes should not be reallocated');
});

test('OuterStreamController: concurrent ensureLoaded queues instead of dropping hospital W4_02_01 and retries transient failures', async () => {
  const coreOuter = { slot_id: 'W4_01_01', file: 'wave4/core_outer.glb', x: 500, z: -500 };
  const hospital = { slot_id: 'W4_02_01', file: 'wave4/W4_02_civic_hospital_6f_hero.glb', x: 3474.0, z: -2248.0 };
  const loadedFiles = new Set();
  const mountedIds = [];
  let releaseFirstFetch = null;
  let hospitalAttempts = 0;

  const ctrl = createOuterStreamController([coreOuter, hospital], {
    streamRadius: 2400,
    maxRetries: 2,
    fetchBatch: async (due) => {
      for (const p of due) {
        if (p.slot_id === 'W4_01_01') {
          await new Promise((resolve) => { releaseFirstFetch = resolve; });
          loadedFiles.add(p.file);
        } else if (p.slot_id === 'W4_02_01') {
          hospitalAttempts++;
          if (hospitalAttempts >= 2) loadedFiles.add(p.file);
        }
      }
    },
    hasLoaded: (p) => loadedFiles.has(p.file),
    mountBatch: (batch) => {
      for (const p of batch) mountedIds.push(p.slot_id);
    },
  });

  // Start passive stream at (0, 0) while hospital is 4138m away
  const p0 = ctrl.streamNear(0, 0);
  // While (0, 0) fetch is in-flight, teleport to hospital and call ensureLoaded
  const pHosp1 = ctrl.ensureLoaded(SPOTS.hospital.wx, SPOTS.hospital.wz);
  releaseFirstFetch();
  await Promise.all([p0, pHosp1]);

  assert.deepEqual(mountedIds, ['W4_01_01'], 'first hospital attempt simulated transient failure');
  assert.equal(ctrl.pendingOuter.length, 1, 'failed hospital placement must stay in pendingOuter for retry');

  // Second ensureLoaded succeeds and mounts W4_02_01
  await ctrl.ensureLoaded(SPOTS.hospital.wx, SPOTS.hospital.wz);
  assert.deepEqual(mountedIds, ['W4_01_01', 'W4_02_01']);
  assert.equal(ctrl.pendingOuter.length, 0);
});

test('SpotRegistry: platform spawn and default chase camera clear the salt-lake stele and all 3 raised flower beds', () => {
  const feats = readJson('saltlake/features.json');
  const p = feats.platform;
  const stele = feats.stele;
  const [ex, ez] = p.edge;
  const [tx, tz] = p.t;
  const [wxv, wzv] = p.w;
  const r = p.r;

  const pip = (x, z, poly) => {
    let inside = false;
    for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
      const xi = poly[i][0], zi = poly[i][1], xj = poly[j][0], zj = poly[j][1];
      if (((zi > z) !== (zj > z)) && (x < (xj - xi) * (z - zi) / (zj - zi) + xi)) inside = !inside;
    }
    return inside;
  };
  const toPolar = (x, z) => {
    const dx = x - ex, dz = z - ez;
    const u = dx * tx + dz * tz;
    const v = dx * wxv + dz * wzv;
    return { a: Math.atan2(v, u), rr: Math.hypot(u, v) / r };
  };

  const sp = SPOTS.platform;
  const dist = 6, pitch = 0.2;
  const cx = sp.wx + Math.sin(sp.yaw) * Math.cos(pitch) * dist;
  const cz = sp.wz + Math.cos(sp.yaw) * Math.cos(pitch) * dist;

  assert.ok(pip(sp.wx, sp.wz, p.p), 'platform player spawn must sit inside platform polygon');
  assert.ok(pip(cx, cz, p.p), 'platform chase camera must sit inside platform polygon');
  assert.ok(Math.hypot(sp.wx - stele.x, sp.wz - stele.z) >= 10, 'platform player must clear stele by >= 10m');
  assert.ok(Math.hypot(cx - stele.x, cz - stele.z) >= 6, 'platform chase camera must clear stele by >= 6m');

  const beds = [
    [0.25, 0.95, 0.66, 0.76],
    [2.2, 2.9, 0.66, 0.76],
    [1.25, 1.9, 0.30, 0.38],
  ];
  for (const pt of [toPolar(sp.wx, sp.wz), toPolar(cx, cz)]) {
    for (const [a0, a1, r0, r1] of beds) {
      const inBed = pt.a >= a0 - 0.05 && pt.a <= a1 + 0.05 && pt.rr >= r0 - 0.03 && pt.rr <= r1 + 0.03;
      assert.equal(inBed, false, `platform point (a=${pt.a.toFixed(2)}, rr=${pt.rr.toFixed(2)}) overlaps flower bed`);
    }
  }
});

test('CityLandmarks: Yuncheng Station front plaza provides a continuous walkable ramp from 0.62m down to ground', () => {
  const station = CITY_LANDMARKS.find((l) => l.spot === 'station');
  assert.ok(station, 'station landmark must exist');
  assert.equal(station.walkY(0, 37.0), 0.62);
  const yMid = station.walkY(0, 38.8);
  assert.ok(Math.abs(yMid - 0.31) < 1e-6, `expected midpoint ramp height 0.31, got ${yMid}`);
  assert.ok(station.walkY(0, 37.5) > yMid && yMid > station.walkY(0, 40.0));
  assert.equal(station.walkY(0, 40.6), 0);
  assert.equal(station.walkY(0, 41.0), null);
  assert.equal(station.walkY(20, 38.8), null);
});

test('AuditRegression: Guandi courtyard spawn, no 404 gulou GLB, hiddenSet AC sync, and busterminal/college hero buildings', () => {
  // P0: Guandi spawn uses exact open courtyard world coordinates between Chongning Hall and Paifang
  assert.ok(Number.isFinite(SPOTS.guandi.wx) && Number.isFinite(SPOTS.guandi.wz), 'SPOTS.guandi must define direct courtyard wx/wz');
  assert.equal(SPOTS.guandi.wx, -13522.34);
  assert.equal(SPOTS.guandi.wz, 11388.51);
  assert.equal(SPOTS.guandi.yaw, 0);

  // P1-1: withdrawn lm_gulou_yuncheng_pbr.glb must not appear in CITY_LANDMARKS or landmarks_master_placements.json
  assert.equal(CITY_LANDMARKS.some((l) => l.file === 'lm_gulou_yuncheng_pbr.glb' || l.id === 'LM02'), false);
  const lmMaster = readJson('landmarks_master_placements.json');
  assert.equal((lmMaster.landmarks || []).some((l) => l.file === 'landmarks/lm_gulou_yuncheng_pbr.glb' || l.id === 'LM02'), false);
  assert.equal(lmMaster.total, (lmMaster.landmarks || []).length);

  // P1-2: clearBuildingsByCentroid records cleared building IDs into hiddenSet so 3D AC units do not float
  const arr = new Float32Array([
    0, 10, 0,  2, 10, 0,  1, 10, 2,
    100, 10, 100,  102, 10, 100,  101, 10, 102,
  ]);
  const posAttr = {
    count: 6,
    getX: (i) => arr[i * 3],
    getY: (i) => arr[i * 3 + 1],
    getZ: (i) => arr[i * 3 + 2],
    setY: (i, v) => { arr[i * 3 + 1] = v; },
  };
  const hiddenSet = new Set();
  const eye = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
  const cleared = clearBuildingsByCentroid(posAttr, [0, 3], eye, (x, z) => x < 10 && z < 10, ['B_HIT', 'B_KEEP'], hiddenSet);
  assert.equal(cleared, 1);
  assert.equal(hiddenSet.has('B_HIT'), true);
  assert.equal(hiddenSet.has('B_KEEP'), false);

  // P1-3: busterminal & college hero buildings exist in wave4_hero_placements.json, sit inside their pads, and have GLB files on disk
  const w4 = readJson('wave4_hero_placements.json');
  assert.equal(w4.total, (w4.placements || []).length);
  const busMain = (w4.placements || []).find((p) => p.slot_id === 'W4_BUS_01');
  assert.ok(busMain, 'W4_BUS_01 busterminal main building must exist');
  assert.ok(pointInPad(SPOTS.busterminal.padSpec, busMain.x, busMain.z), 'W4_BUS_01 must sit inside busterminal_plaza_pad');
  assert.ok(fs.existsSync(path.join(APP_ROOT, 'public', 'models', busMain.file)), `missing GLB ${busMain.file}`);

  const eduSlots = ['W4_EDU_01', 'W4_EDU_02', 'W4_EDU_03'];
  for (const sid of eduSlots) {
    const edu = (w4.placements || []).find((p) => p.slot_id === sid);
    assert.ok(edu, `${sid} college building must exist`);
    assert.ok(pointInPad(SPOTS.college.padSpec, edu.x, edu.z), `${sid} must sit inside college_campus_pad`);
    assert.ok(fs.existsSync(path.join(APP_ROOT, 'public', 'models', edu.file)), `missing GLB ${edu.file}`);
  }
});
