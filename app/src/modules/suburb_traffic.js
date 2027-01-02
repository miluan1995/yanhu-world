// modules/suburb_traffic.js — Multi-class instanced traffic with night headlights & taillights
// (3 draw calls total per region: bodies + cabs + lamps; lamps hidden during daytime).
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { uSuburbNight } from '../core/suburb_materials.js';

function paintGeo(geo, r, g, b) {
  const ng = geo.index ? geo.toNonIndexed() : geo;
  if (!ng.attributes.normal) ng.computeVertexNormals();
  ng.deleteAttribute('uv');
  const n = ng.attributes.position.count;
  const arr = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    arr[i * 3] = r;
    arr[i * 3 + 1] = g;
    arr[i * 3 + 2] = b;
  }
  ng.setAttribute('color', new THREE.BufferAttribute(arr, 3));
  return ng;
}

function buildLampsGeo() {
  const fl = new THREE.BoxGeometry(0.32, 0.14, 0.08); fl.translate(-0.62, 0.44, 2.18);
  const fr = new THREE.BoxGeometry(0.32, 0.14, 0.08); fr.translate(0.62, 0.44, 2.18);
  const rl = new THREE.BoxGeometry(0.34, 0.13, 0.08); rl.translate(-0.62, 0.48, -2.18);
  const rr = new THREE.BoxGeometry(0.34, 0.13, 0.08); rr.translate(0.62, 0.48, -2.18);
  const merged = mergeGeometries([
    paintGeo(fl, 1.0, 0.91, 0.72),
    paintGeo(fr, 1.0, 0.91, 0.72),
    paintGeo(rl, 1.0, 0.16, 0.10),
    paintGeo(rr, 1.0, 0.16, 0.10),
  ]);
  fl.dispose(); fr.dispose(); rl.dispose(); rr.dispose();
  return merged;
}

const SEDAN_COLS = [0xe2e4e0, 0x2d3238, 0x9aa0a6, 0x762b26, 0x2b4b70, 0xcabfaa, 0x1e8c78];
const SUV_COLS = [0xd8dad6, 0x23282e, 0x62676c, 0x4b5349, 0x7a7267];
const BUS_COLS = [0xf0f2ee, 0x2c6eb0, 0x3b8c57];

export function buildSuburbTraffic({
  tracks = [],
  count = 48,
  heightAt = () => 0,
  lift = 0.35,
  name = 'suburb-traffic',
  seed = 901,
} = {}) {
  if (!Array.isArray(tracks) || !tracks.length || count <= 0) return null;
  let sd = (seed >>> 0) || 901;
  const rnd = () => ((sd = (sd * 16807) % 2147483647) / 2147483647);

  const cars = [];
  for (let i = 0; i < count; i++) {
    const tr = tracks[i % tracks.length];
    const roll = rnd();
    // ~64% sedan/taxi, ~22% SUV, ~14% bus/box-van
    let kind = 'sedan';
    let sx = 1.0, sy = 1.0, sz = 1.0;
    let col = SEDAN_COLS[i % SEDAN_COLS.length];
    let v = 10 + rnd() * 8;
    if (roll >= 0.86) {
      kind = 'bus';
      sx = 1.32; sy = 2.25; sz = 1.88;
      col = BUS_COLS[i % BUS_COLS.length];
      v = 7 + rnd() * 4.5;
    } else if (roll >= 0.64) {
      kind = 'suv';
      sx = 1.08; sy = 1.24; sz = 1.08;
      col = SUV_COLS[i % SUV_COLS.length];
      v = 9.5 + rnd() * 7;
    }
    cars.push({ tr, dir: i % 2 === 0 ? 1 : -1, s: rnd() * tr.len, v, kind, sx, sy, sz, col });
  }

  const group = new THREE.Group();
  group.name = name;

  const bodyG = new THREE.BoxGeometry(1.9, 0.85, 4.3); bodyG.translate(0, 0.425, 0);
  const cabG = new THREE.BoxGeometry(1.65, 0.62, 2.1); cabG.translate(0, 1.08, -0.2);
  const lampG = buildLampsGeo();

  const bodyMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.44, metalness: 0.34 });
  const cabMat = new THREE.MeshStandardMaterial({ color: 0x262e36, roughness: 0.25, metalness: 0.65 });
  const lampMat = new THREE.MeshBasicMaterial({ vertexColors: true });

  const bodies = new THREE.InstancedMesh(bodyG, bodyMat, cars.length);
  const cabs = new THREE.InstancedMesh(cabG, cabMat, cars.length);
  const lamps = new THREE.InstancedMesh(lampG, lampMat, cars.length);

  for (const im of [bodies, cabs, lamps]) {
    im.frustumCulled = false;
    im.userData.noAO = true;
    im.castShadow = false;
    im.receiveShadow = false;
  }
  bodies.name = `${name}-bodies`;
  cabs.name = `${name}-cabs`;
  lamps.name = `${name}-lamps`;

  const M4 = new THREE.Matrix4();
  const Q4 = new THREE.Quaternion();
  const P3 = new THREE.Vector3();
  const S3 = new THREE.Vector3();
  const C3 = new THREE.Color();
  const YAX = new THREE.Vector3(0, 1, 0);

  const isNight = () => {
    const raw = (typeof window !== 'undefined' && Number.isFinite(window.__yhNight))
      ? window.__yhNight
      : uSuburbNight.value;
    return raw > 0.04;
  };

  const update = (dt = 0) => {
    lamps.visible = isNight();
    for (let i = 0; i < cars.length; i++) {
      const car = cars[i];
      car.s = (car.s + car.dir * car.v * dt + car.tr.len) % car.tr.len;
      const segs = car.tr.segs;
      let sg = segs[segs.length - 1];
      for (let j = 0; j < segs.length; j++) {
        if (car.s <= segs[j][5] + segs[j][4]) { sg = segs[j]; break; }
      }
      const t = Math.max(0, Math.min(1, (car.s - sg[5]) / sg[4]));
      const dx = sg[2] - sg[0], dz = sg[3] - sg[1];
      const nx_ = -dz / sg[4], nz_ = dx / sg[4];
      const laneOff = car.dir * Math.min(3.4, car.tr.w * 0.22, Math.max(1.2, car.tr.w * 0.5 - 1.45));
      const wx = sg[0] + dx * t + nx_ * laneOff;
      const wz = sg[1] + dz * t + nz_ * laneOff;
      const yaw = Math.atan2(dx * car.dir, dz * car.dir);
      const gy = heightAt(wx, wz);
      P3.set(wx, gy + lift, wz);
      Q4.setFromAxisAngle(YAX, yaw);
      S3.set(car.sx, car.sy, car.sz);
      M4.compose(P3, Q4, S3);
      bodies.setMatrixAt(i, M4);
      cabs.setMatrixAt(i, M4);
      lamps.setMatrixAt(i, M4);
      if (dt === 0) bodies.setColorAt(i, C3.setHex(car.col));
    }
    bodies.instanceMatrix.needsUpdate = true;
    cabs.instanceMatrix.needsUpdate = true;
    lamps.instanceMatrix.needsUpdate = true;
    if (dt === 0 && bodies.instanceColor) bodies.instanceColor.needsUpdate = true;
  };

  update(0);
  group.add(bodies, cabs, lamps);
  return { group, update };
}
