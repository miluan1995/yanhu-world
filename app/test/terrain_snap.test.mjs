import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as THREE from 'three';
import { clampN0PairWidths } from '../../tools/city/road_pair_clamp.mjs';
import {
  blendN0Boundary,
  sampleFootprintMinY,
  computeSlopePose,
  computeSegmentSlope,
} from '../src/modules/terrain_snap.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const APP_ROOT = path.resolve(__dirname, '..');

test('blendN0Boundary smoothly interpolates 36m edge strip without discontinuity', () => {
  const extent = { x0: -800, x1: 2400, z0: -2200, z1: 1700 };
  assert.equal(blendN0Boundary(-805, 0, extent, 12, 4), 4);
  assert.equal(blendN0Boundary(-800, 0, extent, 12, 4), 4);
  assert.equal(blendN0Boundary(-782, 0, extent, 12, 4), 8); // Hermite midpoint s=0.5
  assert.equal(blendN0Boundary(-764, 0, extent, 12, 4), 12);
  assert.equal(blendN0Boundary(0, 0, extent, 12, 4), 12);
  assert.equal(blendN0Boundary(-782, 0, extent, 12, null), 12); // Null city tile fallback
});

test('sampleFootprintMinY picks minimum elevation across 5 footprint corners', () => {
  const tiltedGround = (x, z) => 10 + 0.1 * x - 0.05 * z;
  const minY = sampleFootprintMinY(tiltedGround, 0, 0, 0, 4.0, 2.0);
  // Corner (+4, +2) -> 10 + 0.4 - 0.1 = 10.3; (-4, +2) -> 10 - 0.4 - 0.1 = 9.5
  assert.ok(Math.abs(minY - 9.5) < 1e-6);
});

test('computeSlopePose matches Three.js YXZ Euler vehicle wheels to inclined road', () => {
  // Upward slope toward -Z: ground rises as z decreases
  const ground = (_x, z) => -0.1 * z;
  const yaw = 0; // glTF -Z points toward world -Z (uphill!)
  const pose = computeSlopePose(ground, 0, 0, yaw, 2.0, 1.0);
  assert.ok(pose.pitch > 0, `expected nose UP (+pitch) when uphill at -Z, got ${pose.pitch}`);
  assert.ok(Math.abs(pose.roll) < 1e-6);

  // Verify actual 3D rotated front wheel vertex lands on ground height
  const eu = new THREE.Euler(pose.pitch, yaw, pose.roll, 'YXZ');
  const frontWheel = new THREE.Vector3(0, 0, -2.0).applyEuler(eu);
  const rearWheel = new THREE.Vector3(0, 0, 2.0).applyEuler(eu);
  assert.ok(Math.abs((pose.y + frontWheel.y) - ground(frontWheel.x, frontWheel.z)) < 0.02);
  assert.ok(Math.abs((pose.y + rearWheel.y) - ground(rearWheel.x, rearWheel.z)) < 0.02);
});

test('computeSegmentSlope aligns +Z segment A->B onto 3D sloped ground', () => {
  const ground = (x, z) => 0.15 * x + 0.08 * z;
  const s = computeSegmentSlope(ground, 10, 20, 14, 23);
  assert.ok(s !== null);
  const eu = new THREE.Euler(s.pitch, s.yaw, 0, 'YXZ');
  const endVec = new THREE.Vector3(0, 0, s.slopeLen).applyEuler(eu);
  assert.ok(Math.abs(endVec.x - 4) < 1e-3);
  assert.ok(Math.abs(endVec.z - 3) < 1e-3);
  assert.ok(Math.abs((s.ya + endVec.y) - s.yb) < 1e-3);
});

test('master_plan_pack.json v2 has zero Zhonglou core clutter and includes gantries/bays', () => {
  const packPath = path.join(APP_ROOT, 'public', 'data', 'master_plan_pack.json');
  const pack = JSON.parse(fs.readFileSync(packPath, 'utf8'));
  assert.equal(pack.v, 2);
  assert.ok(Array.isArray(pack.road_names) && pack.road_names.length > 10);

  let gantries = 0;
  let busBays = 0;
  let taxiStands = 0;
  for (const c of Object.values(pack.cells || {})) {
    const checkZeroZhonglou = (arr, stride) => {
      if (!arr) return;
      for (let i = 0; i + stride - 1 < arr.length; i += stride) {
        const x = arr[i] * 0.1;
        const z = arr[i + 1] * 0.1;
        assert.ok(Math.hypot(x, z) >= 34.9, `unexpected item inside Zhonglou [0,0,35] at (${x}, ${z})`);
      }
    };
    checkZeroZhonglou(c.g, 6);
    checkZeroZhonglou(c.s, 3);
    checkZeroZhonglou(c.bs, 3);
    checkZeroZhonglou(c.b, 3);
    checkZeroZhonglou(c.lg, 3);
    checkZeroZhonglou(c.vb, 5);
    checkZeroZhonglou(c.vt, 5);
    if (c.g) gantries += c.g.length / 6;
    if (c.vb) busBays += c.vb.length / 5;
    if (c.vt) taxiStands += c.vt.length / 5;
  }
  assert.ok(gantries > 50, `expected >50 real arterial gantries, got ${gantries}`);
  assert.ok(busBays > 0, `expected >=1 real bus bay, got ${busBays}`);
  assert.ok(taxiStands > 10, `expected >10 real taxi stands, got ${taxiStands}`);
});

function segDistSq(px, pz, ax, az, bx, bz) {
  const dx = bx - ax, dz = bz - az;
  const lenSq = dx * dx + dz * dz;
  if (lenSq <= 1e-9) return (px - ax) * (px - ax) + (pz - az) * (pz - az);
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (pz - az) * dz) / lenSq));
  const qx = ax + dx * t, qz = az + dz * t;
  return (px - qx) * (px - qx) + (pz - qz) * (pz - qz);
}

function ptInPoly(px, pz, poly) {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const xi = poly[i][0], zi = poly[i][1];
    const xj = poly[j][0], zj = poly[j][1];
    if (((zi > pz) !== (zj > pz)) && (px < ((xj - xi) * (pz - zi)) / (zj - zi) + xi)) inside = !inside;
  }
  return inside;
}

test('n0_bldg_tags.json road_hide_idx clears all road-encroaching N0 buildings', () => {
  const tags = JSON.parse(fs.readFileSync(path.join(APP_ROOT, 'public', 'data', 'n0_bldg_tags.json'), 'utf8'));
  assert.ok(Array.isArray(tags.road_hide_idx) && tags.road_hide_idx.length > 0 && tags.road_hide_idx.length <= 500,
    `unexpected road_hide_idx length: ${tags.road_hide_idx?.length}`);
  const hideSet = new Set(tags.road_hide_idx);
  for (let i = 0; i < tags.items.length; i += tags.stride) {
    assert.ok(!hideSet.has(tags.items[i]), `hidden building ${tags.items[i]} leaked into tagItems`);
  }

  const bldgs = JSON.parse(fs.readFileSync(path.join(APP_ROOT, 'public', 'data', 'buildings.json'), 'utf8')).b || [];
  const rawRoads = JSON.parse(fs.readFileSync(path.join(APP_ROOT, 'public', 'data', 'roads.json'), 'utf8'));
  const footways = new Set(['footway', 'path', 'steps']);
  const roads = [];
  for (const r of clampN0PairWidths(rawRoads)) {
    if (!r || footways.has(r.c) || !Array.isArray(r.p) || r.p.length < 2) continue;
    const w = r.pw != null ? Math.min(r.pw, r.w ?? r.pw) : (r.w || 6);
    const thresh = Math.max(1.8, w * 0.5) - 0.35;
    if (thresh <= 0) continue;
    const segs = [], samples = [];
    let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
    for (let i = 0; i < r.p.length; i++) {
      const [px, pz] = r.p[i];
      minX = Math.min(minX, px); maxX = Math.max(maxX, px);
      minZ = Math.min(minZ, pz); maxZ = Math.max(maxZ, pz);
      if (i + 1 < r.p.length) {
        const [qx, qz] = r.p[i + 1];
        segs.push([px, pz, qx, qz]);
        const steps = Math.max(1, Math.ceil(Math.hypot(qx - px, qz - pz) / 4));
        for (let s = 0; s < steps; s++) samples.push([px + (qx - px) * (s / steps), pz + (qz - pz) * (s / steps)]);
      } else samples.push([px, pz]);
    }
    roads.push({ threshSq: thresh * thresh, minX: minX - thresh, maxX: maxX + thresh, minZ: minZ - thresh, maxZ: maxZ + thresh, segs, samples });
  }

  const offenders = [];
  for (let bi = 0; bi < bldgs.length; bi++) {
    if (hideSet.has(bi)) continue;
    const b = bldgs[bi];
    if (!b || !Array.isArray(b.p) || b.p.length < 3 || b.f === 'zl13') continue;
    let sx = 0, sz = 0, bMinX = Infinity, bMaxX = -Infinity, bMinZ = Infinity, bMaxZ = -Infinity;
    const pts = [];
    for (let i = 0; i < b.p.length; i++) {
      const [vx, vz] = b.p[i], [nx, nz] = b.p[(i + 1) % b.p.length];
      sx += vx; sz += vz;
      bMinX = Math.min(bMinX, vx); bMaxX = Math.max(bMaxX, vx);
      bMinZ = Math.min(bMinZ, vz); bMaxZ = Math.max(bMaxZ, vz);
      pts.push([vx, vz], [(vx + nx) * 0.5, (vz + nz) * 0.5]);
    }
    const cx = sx / b.p.length, cz = sz / b.p.length;
    if (Math.hypot(cx, cz) < 65) continue;
    pts.push([cx, cz]);
    let hit = false;
    for (let ri = 0; ri < roads.length && !hit; ri++) {
      const rd = roads[ri];
      if (bMaxX < rd.minX || bMinX > rd.maxX || bMaxZ < rd.minZ || bMinZ > rd.maxZ) continue;
      for (const [px, pz] of pts) {
        if (rd.segs.some(([ax, az, bx, bz]) => segDistSq(px, pz, ax, az, bx, bz) < rd.threshSq)) { hit = true; break; }
      }
      if (!hit && rd.samples.some(([rx, rz]) => rx >= bMinX && rx <= bMaxX && rz >= bMinZ && rz <= bMaxZ && ptInPoly(rx, rz, b.p))) {
        hit = true;
      }
    }
    if (hit) offenders.push(bi);
  }
  assert.equal(offenders.length, 0, `remaining N0 road-encroaching buildings: ${offenders.slice(0, 10).join(',')}`);
});

test('master_plan_pack.json keeps all trees/props outside real wide-road carriageways', () => {
  const pack = JSON.parse(fs.readFileSync(path.join(APP_ROOT, 'public', 'data', 'master_plan_pack.json'), 'utf8'));
  const roadsN0 = clampN0PairWidths(JSON.parse(fs.readFileSync(path.join(APP_ROOT, 'public', 'data', 'roads.json'), 'utf8')));
  const atlas = JSON.parse(fs.readFileSync(path.join(APP_ROOT, 'public', 'data', 'city_atlas.json'), 'utf8'));
  const footClasses = new Set(['footway', 'path', 'steps', 'cycleway', 'track']);

  const props = [];
  const trees = [];
  for (const c of Object.values(pack.cells || {})) {
    if (c.t) for (let i = 0; i + 2 < c.t.length; i += 3) {
      const o = { cat: 't', x: c.t[i] * 0.1, z: c.t[i + 1] * 0.1 };
      trees.push(o);
      props.push(o);
    }
    for (const [k, st] of [['bs', 3], ['s', 3], ['b', 3], ['lg', 3], ['p', 4]]) {
      if (c[k]) for (let i = 0; i + st - 1 < c[k].length; i += st) props.push({ cat: k, x: c[k][i] * 0.1, z: c[k][i + 1] * 0.1 });
    }
    for (const [k, st] of [['f', 4], ['h', 4]]) {
      if (c[k]) for (let i = 0; i + st - 1 < c[k].length; i += st) {
        props.push({ cat: k, x: (c[k][i] + c[k][i + 2]) * 0.05, z: (c[k][i + 1] + c[k][i + 3]) * 0.05 });
      }
    }
  }

  let carriagewayHits = 0;
  for (const r of [...roadsN0, ...(atlas.roads || [])]) {
    if (!r || footClasses.has(r.c) || !Array.isArray(r.p) || r.p.length < 2) continue;
    const hw = Math.max(2.5, Number(r.w || 10) * 0.5);
    const thresh = hw - 0.1;
    const threshSq = thresh * thresh;
    let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
    for (const [px, pz] of r.p) {
      x0 = Math.min(x0, px); x1 = Math.max(x1, px);
      z0 = Math.min(z0, pz); z1 = Math.max(z1, pz);
    }
    for (const o of props) {
      if (o.x < x0 - hw || o.x > x1 + hw || o.z < z0 - hw || o.z > z1 + hw) continue;
      for (let i = 0; i + 1 < r.p.length; i++) {
        if (segDistSq(o.x, o.z, r.p[i][0], r.p[i][1], r.p[i + 1][0], r.p[i + 1][1]) < threshSq) {
          carriagewayHits++;
          break;
        }
      }
    }
  }
  assert.equal(carriagewayHits, 0, `expected 0 pack props inside real carriageways, got ${carriagewayHits}`);

  // Specifically verify 人民南路 (way/1179993477, w=30 -> hw=15m) has trees on its sidewalk (15..18.5m)
  const renminSouth = roadsN0.find((r) => r.id === 'way/1179993477');
  assert.ok(renminSouth, 'expected 人民南路 way/1179993477 in roads.json');
  let onWalk = 0;
  for (const t of trees) {
    let mdSq = Infinity;
    for (let i = 0; i + 1 < renminSouth.p.length; i++) {
      mdSq = Math.min(mdSq, segDistSq(t.x, t.z, renminSouth.p[i][0], renminSouth.p[i][1], renminSouth.p[i + 1][0], renminSouth.p[i + 1][1]));
    }
    if (mdSq >= 15 * 15 && mdSq <= 18.5 * 18.5) onWalk++;
  }
  assert.ok(onWalk > 50, `expected >50 trees cleanly on 人民南路 sidewalk (15..18.5m), got ${onWalk}`);
});
