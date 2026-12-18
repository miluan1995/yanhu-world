import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

const ROOT = path.resolve(import.meta.dirname, '..', '..');

function readGlbMagicAndSize(relPath) {
  const full = path.join(ROOT, relPath);
  assert.equal(fs.existsSync(full), true, `missing asset: ${relPath}`);
  const buf = fs.readFileSync(full);
  const magic = buf.subarray(0, 4).toString('ascii');
  return { magic, bytes: buf.length };
}

test('Batch 2 self-authored Gulou GLB and archived B-grade vehicle scripts/GLBs pass structural contracts', () => {
  const gulou = readGlbMagicAndSize('app/public/models/landmarks/gulou.glb');
  assert.equal(gulou.magic, 'glTF');
  assert.ok(gulou.bytes <= 950 * 1024, `gulou.glb too large: ${gulou.bytes}`);

  const bus = readGlbMagicAndSize('app/public/models/vehicles/veh_bus_dayun_b_grade.glb');
  assert.equal(bus.magic, 'glTF');
  assert.ok(bus.bytes <= 400 * 1024, `veh_bus_dayun_b_grade.glb too large: ${bus.bytes}`);

  const taxi = readGlbMagicAndSize('app/public/models/vehicles/veh_taxi_qinev_b_grade.glb');
  assert.equal(taxi.magic, 'glTF');
  assert.ok(taxi.bytes <= 400 * 1024, `veh_taxi_qinev_b_grade.glb too large: ${taxi.bytes}`);

  for (const script of [
    'tools/assets/build_gulou_textures.py',
    'tools/assets/build_gulou_blender.py',
    'tools/assets/build_bus_b_grade.py',
    'tools/assets/build_taxi_b_grade.py',
    'tools/assets/make_bgrade_textures.py',
  ]) {
    assert.equal(fs.existsSync(path.join(ROOT, script)), true, `missing generator script: ${script}`);
  }
});

test('landmarks.js mounts landmarks/gulou.glb with ?gulouglb=0 fallback and guards applyZhonglouLm', () => {
  const src = fs.readFileSync(path.join(ROOT, 'app/src/landmarks.js'), 'utf8');
  assert.match(src, /file === 'zhonglou\.glb'/);
  assert.match(src, /gulouglb/);
  assert.match(src, /function gulouNight\(/);
  assert.match(src, /L\.setNight\s*=\s*gulouNight\(root\)/);
  assert.match(src, /placeGLB\(scene,\s*L,\s*'landmarks\/gulou\.glb'/);
});

test('bgrade_interact.js reuses B-grade vehicle GLBs for static slope slots at 1:1 scale with ?vehstatic=0 toggle', () => {
  const src = fs.readFileSync(path.join(ROOT, 'app/src/modules/bgrade_interact.js'), 'utf8');
  assert.match(src, /vehstatic/);
  assert.match(src, /g\.rotation\.set\(pose\.pitch,\s*rotY,\s*pose\.roll\)/);
  assert.match(src, /spawnSlopeVehicle\(c\.key,\s*'models\/vehicles\/veh_bus_dayun_b_grade\.glb',\s*c\.x,\s*c\.z,\s*c\.yaw,\s*1\.0,\s*2\.6,\s*1\.0\)/);
  assert.match(src, /spawnSlopeVehicle\(c\.key,\s*'models\/vehicles\/veh_taxi_qinev_b_grade\.glb',\s*c\.x,\s*c\.z,\s*c\.yaw,\s*1\.0,\s*1\.35,\s*0\.78\)/);
});

test('clampVehicleToCarriageway pulls out-of-kerb bus slots onto rendered r.pw lanes without disturbing valid lanes', async () => {
  const { clampVehicleToCarriageway } = await import('../src/modules/bgrade_interact.js');
  const roads = [
    { id: 'way/1179993477', w: 30.0, pw: 17.0, p: [[1080, -600], [1083.2, -550]] },
    { id: 'way/483894486', w: 12.5, pw: 11.0, p: [[130, -974], [150, -966]] },
  ];
  const busPt = clampVehicleToCarriageway(1094.0, -578.0, 1.5, roads);
  assert.equal(busPt.clamped, true);
  // 8.5 - 1.5 - 0.55 = 6.45 m from centerline; stays inside 8.5 m kerb
  const distBus = Math.hypot(busPt.x - 1081.408, busPt.z - (-578.0));
  assert.ok(distBus <= 6.55 && distBus >= 6.35, `unexpected clamped offset: ${distBus}`);

  const taxiPt = clampVehicleToCarriageway(136.4, -973.9, 0.95, roads);
  assert.equal(taxiPt.clamped, false);
  assert.equal(taxiPt.x, 136.4);
  assert.equal(taxiPt.z, -973.9);

  const farPt = clampVehicleToCarriageway(5000, -5000, 1.5, roads);
  assert.equal(farPt.clamped, false);
});
