// 盬街雕塑 【估】: 南入口 "忠义春秋" 关公像 + 街心八组群雕. Subjects follow the official description of the street
// (yuncheng.gov.cn 2021: 关帝塑像 near the entrance; 大禹治水 / 后稷稼穑 / 舜耕历山 / 嫘祖养蚕 / 五步产盐法 /
// 千里走单骑 / 水淹七军 / 夜读春秋 in the middle of the street). Shapes and positions are our own interpretation:
// no photo of the real sculptures was used. Front of every piece = local +Z.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { along, lineLength } from './gujie.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
export const GROUPS = ['大禹治水', '后稷稼穑', '舜耕历山', '嫘祖养蚕', '五步产盐法', '千里走单骑', '水淹七军', '夜读春秋'];
const HERO = '忠义春秋';

// ---------- where they stand (pure, tested in node) ----------
export function statueSpots(layout, roads) {
  const { line } = layout;
  if (!line.length) return [];
  const L = lineLength(line);
  const crossing = roads.filter((r) => r.c !== 'gujie' && r.n !== '盬街' && !['footway', 'path', 'steps', 'pedestrian'].includes(r.c));
  const nearRoad = (x, z) => crossing.some((r) => r.p.slice(1).some((b, i) => {
    const a = r.p[i], dx = b[0] - a[0], dz = b[1] - a[1];
    const t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz || 1)));
    return Math.hypot(x - a[0] - t * dx, z - a[1] - t * dz) < (r.w || 6) / 2 + 3;
  }));
  const taken = [];
  const free = (s) => {
    const p = along(line, s);
    return s > 4 && s < L - 4 && Math.hypot(p.x, p.z) > 56 && !nearRoad(p.x, p.z) && taken.every((t) => Math.abs(t - s) > 24);
  };
  const spot = (name, target) => {
    for (let d = 0; d <= 80; d += 2) for (const s of [target - d, target + d]) {
      if (!free(s)) continue;
      taken.push(s);
      const p = along(line, s), north = p.z < 0;          // face the visitor coming in from the nearer end
      return { name, s, x: p.x, z: p.z, rot: Math.atan2(north ? -p.ux : p.ux, north ? -p.uz : p.uz), w: name === HERO ? 3.4 : 3.6, d: name === HERO ? 3.4 : 2.0 };
    }
    return null;
  };
  // walking in from the south: 关公 first, then the groups northwards; the last three stand north of 钟楼
  const targets = [[HERO, L - 22], ...[0, 1, 2, 3, 4].map((i) => [GROUPS[i], L - 82 - i * 62]), ...[5, 6, 7].map((i) => [GROUPS[i], 215 - (i - 5) * 75])];
  return targets.map(([name, s]) => spot(name, s)).filter(Boolean);
}

// ---------- shape kit ----------
function tube(points, radii, radial = 8) {
  const curve = new THREE.CatmullRomCurve3(points.map((p) => V(...p)));
  const n = Math.max(4, (points.length - 1) * 6), fr = curve.computeFrenetFrames(n, false);
  const rad = (t) => { const k = t * (radii.length - 1), i = Math.min(radii.length - 2, Math.floor(k)); return radii[i] + (radii[i + 1] - radii[i]) * (k - i); };
  const pos = [], uv = [], idx = [];
  for (let j = 0; j <= n; j++) {
    const t = j / n, P = curve.getPointAt(t), r = rad(t);
    for (let i = 0; i <= radial; i++) {
      const v = i / radial * Math.PI * 2, s = Math.sin(v), c = -Math.cos(v), N = fr.normals[j], B = fr.binormals[j];
      pos.push(P.x + r * (c * N.x + s * B.x), P.y + r * (c * N.y + s * B.y), P.z + r * (c * N.z + s * B.z));
      uv.push(t, i / radial);
    }
  }
  const R = radial + 1;
  for (let j = 1; j <= n; j++) for (let i = 1; i <= radial; i++) {
    const a = R * (j - 1) + i - 1, b = R * j + i - 1, c = R * j + i, d = R * (j - 1) + i;
    idx.push(a, b, d, b, c, d);
  }
  for (const [j, sign] of [[0, -1], [n, 1]]) {                       // end caps
    const P = curve.getPointAt(j / n), T = curve.getTangentAt(j / n).multiplyScalar(sign), centre = pos.length / 3;
    pos.push(P.x, P.y, P.z); uv.push(j / n, 0.5);
    const first = pos.length / 3;
    for (let i = 0; i <= radial; i++) { const o = (R * j + i) * 3; pos.push(pos[o], pos[o + 1], pos[o + 2]); uv.push(j / n, i / radial); }
    const at = (k) => V(pos[k * 3], pos[k * 3 + 1], pos[k * 3 + 2]);
    const flip = at(first).sub(P).cross(at(first + 1).sub(P)).dot(T) < 0;
    for (let i = 0; i < radial; i++) idx.push(centre, first + i + (flip ? 1 : 0), first + i + (flip ? 0 : 1));
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx); g.computeVertexNormals();
  return g;
}

const ball = (rx, ry = rx, rz = rx, w = 14, h = 10) => { const g = new THREE.SphereGeometry(1, w, h); g.scale(rx, ry, rz); return g; };
const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
const cyl = (r0, r1, h, n = 10) => new THREE.CylinderGeometry(r0, r1, h, n);

// cloth: a turned profile [[radius, y], …] with vertical folds that deepen towards the hem
function drape(profile, depth = 0.78, folds = 9, amp = 0.09) {
  const g = new THREE.LatheGeometry(profile.map(([r, y]) => new THREE.Vector2(r, y)), 36), p = g.attributes.position;
  const y0 = profile[0][1], y1 = profile[profile.length - 1][1];
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i), a = Math.atan2(x, z), k = 1 - (y - y0) / (y1 - y0 || 1);
    const f = 1 + amp * k * (Math.sin(a * folds) + 0.4 * Math.sin(a * folds * 2.3 + 1.7));
    p.setXYZ(i, x * f, y, z * f * depth);
  }
  g.computeVertexNormals();
  return g;
}

function rock(r, seed, sy = 0.6) {
  const g = new THREE.IcosahedronGeometry(r, 1), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i), n = Math.sin(x * 12.9 + y * 78.2 + z * 37.7 + seed) * 43758.5453, f = 0.78 + (n - Math.floor(n)) * 0.42;
    p.setXYZ(i, x * f, y * f * sy, z * f);
  }
  g.computeVertexNormals();
  return g;
}

function builder() {
  const bins = new Map();
  let M = new THREE.Matrix4();
  const add = (mat, geo, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) => {
    const local = new THREE.Matrix4().compose(V(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), V(1, 1, 1));
    const g = geo.index ? geo.toNonIndexed() : geo;
    g.applyMatrix4(new THREE.Matrix4().multiplyMatrices(M, local));
    (bins.get(mat) || bins.set(mat, []).get(mat)).push(g);
  };
  const at = ({ x = 0, y = 0, z = 0, ry = 0, rx = 0, s = 1 }, fn) => {
    const prev = M;
    M = new THREE.Matrix4().multiplyMatrices(prev, new THREE.Matrix4().compose(V(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, 0, 'YXZ')), V(s, s, s)));
    fn();
    M = prev;
  };
  return { bins, add, at };
}

// ---------- people ----------
// upper body from the waist (y = 0.98) up; arms are [elbow, hand] in the same frame
function upper(B, { m = 'stone', d = 'shade', head = 'bun', beard = 0, armL, armR, sleeve = 0.13, armour = false }) {
  const { add } = B;
  add(m, drape([[0.17, 0.96], [0.19, 1.13], [0.235, 1.34], [0.235, 1.43], [0.17, 1.5], [0.07, 1.55]], 0.68, 7, 0.02));
  add(d, new THREE.TorusGeometry(0.18, 0.035, 6, 24).scale(1, 0.72, 1), 0, 1.02, 0, Math.PI / 2);
  for (const s of [-1, 1]) add(d, tube([[s * 0.11, 1.5, 0.1], [s * 0.06, 1.36, 0.165], [-s * 0.03, 1.1, 0.14]], [0.018, 0.018, 0.014], 5));
  if (armour) {
    for (const s of [-1, 1]) add(d, ball(0.14, 0.09, 0.13), s * 0.25, 1.45, 0, 0, 0, -s * 0.35);
    add(d, ball(0.14, 0.12, 0.07), 0, 1.3, 0.12);
    add(d, ball(0.06, 0.06, 0.04), 0, 1.04, 0.15);
  }
  add(m, cyl(0.06, 0.07, 0.12), 0, 1.57, 0);
  add(m, ball(0.108, 0.138, 0.116), 0, 1.71, 0);
  add(m, new THREE.ConeGeometry(0.026, 0.07, 7), 0, 1.695, 0.12, Math.PI / 2);
  for (const s of [-1, 1]) {
    add(d, ball(0.014, 0.009, 0.008), s * 0.04, 1.73, 0.108);
    add(d, box(0.05, 0.012, 0.016), s * 0.043, 1.755, 0.108, 0, 0, s * 0.18);
    add(m, ball(0.018, 0.034, 0.022), s * 0.11, 1.71, 0);
  }
  add(d, box(0.05, 0.01, 0.012), 0, 1.645, 0.11);
  add(d, ball(0.118, 0.12, 0.118), 0, 1.745, -0.022);                 // hair
  if (beard === 1) add(d, tube([[0, 1.625, 0.095], [0, 1.54, 0.13], [0, 1.47, 0.13]], [0.035, 0.024, 0.004], 6));
  if (beard === 2) {
    for (const [dx, len] of [[0, 1.12], [-0.045, 1.24], [0.045, 1.24]]) add(d, tube([[dx * 0.6, 1.64, 0.105], [dx, 1.45, 0.2], [dx * 1.4, len, 0.19]], [0.038, 0.042, 0.004], 7));
    for (const s of [-1, 1]) add(d, tube([[0, 1.668, 0.118], [s * 0.07, 1.64, 0.11], [s * 0.115, 1.5, 0.11]], [0.014, 0.014, 0.003], 5));
  }
  if (head === 'bun') { add(d, ball(0.06), 0, 1.88, -0.02); add(m, cyl(0.008, 0.008, 0.22, 6), 0, 1.875, -0.02, 0, 0, Math.PI / 2); }
  if (head === 'hat') { add(d, new THREE.ConeGeometry(0.29, 0.14, 22), 0, 1.885, -0.01, -0.08); add(m, ball(0.035), 0, 1.96, -0.015); }
  if (head === 'scarf') { add(d, ball(0.128, 0.09, 0.128), 0, 1.805, -0.012); for (const s of [-1, 1]) add(d, tube([[s * 0.03, 1.8, -0.12], [s * 0.09, 1.66, -0.19], [s * 0.1, 1.5, -0.18]], [0.025, 0.018, 0.006], 5)); }
  if (head === 'guan') {
    add(d, ball(0.128, 0.105, 0.128), 0, 1.815, -0.008); add(d, ball(0.072, 0.075, 0.07), 0, 1.915, -0.03);
    add(m, box(0.2, 0.025, 0.02), 0, 1.79, 0.117); add(m, ball(0.02), 0, 1.82, 0.128);
    for (const s of [-1, 1]) add(d, tube([[s * 0.11, 1.8, -0.02], [s * 0.17, 1.62, -0.04], [s * 0.19, 1.42, 0.02]], [0.03, 0.022, 0.006], 5));
  }
  if (head === 'crown') {
    add(d, cyl(0.085, 0.1, 0.1, 14), 0, 1.875, -0.01); add(d, box(0.19, 0.02, 0.34), 0, 1.94, 0);
    for (let i = -3; i <= 3; i++) for (let j = 0; j < 3; j++) add(m, ball(0.008), i * 0.027, 1.915 - j * 0.025, 0.168);
  }
  if (head === 'lady') {
    for (const s of [-1, 1]) add(d, ball(0.06, 0.075, 0.05), s * 0.075, 1.87, -0.02, 0, 0, -s * 0.4);
    add(d, ball(0.07, 0.085, 0.06), 0, 1.89, -0.04);
    add(m, ball(0.022), 0, 1.87, 0.07); for (const s of [-1, 1]) add(m, ball(0.012, 0.03, 0.012), s * 0.115, 1.655, 0.02);
  }
  for (const [s, arm] of [[1, armL], [-1, armR]]) {                    // +x is the figure's left
    const [elbow, hand] = arm || [[s * 0.31, 1.16, 0.0], [s * 0.3, 0.9, 0.07]], sh = [s * 0.21, 1.43, 0];
    add(m, tube([sh, elbow, hand], [0.082, 0.062, 0.036], 9));
    if (sleeve) {
      const mid = elbow.map((v, i) => v + (hand[i] - v) * 0.72);
      add(m, tube([sh.map((v, i) => v + (elbow[i] - v) * 0.55), elbow, mid], [0.082, 0.088, sleeve * 0.82], 10));
    }
    add(m, ball(0.04, 0.05, 0.035), hand[0], hand[1], hand[2]);
  }
}

// long: robe to the ground; short: tunic to the knee over legs
function person(B, o = {}) {
  const { add } = B, m = o.m || 'stone', d = o.d || 'shade';
  if (o.short) {
    for (const s of [-1, 1]) {
      const fz = s * (o.stride || 0);
      add(m, tube([[s * 0.09, 0.94, 0], [s * 0.14, 0.52, fz * 0.6 + 0.04], [s * 0.17, 0.06, fz]], [0.105, 0.07, 0.048], 9));
      add(d, box(0.1, 0.07, 0.22), s * 0.17, 0.035, fz + 0.05);
    }
    add(m, drape([[0.27, 0.56], [0.23, 0.72], [0.175, 0.99]], 0.74, 8, 0.07));
  } else {
    add(m, drape([[0.36, 0.0], [0.31, 0.14], [0.245, 0.45], [0.2, 0.75], [0.175, 0.99]], 0.76, 9, 0.11));
    for (const s of [-1, 1]) add(d, ball(0.06, 0.04, 0.09), s * 0.1, 0.04, 0.25);
  }
  const lean = o.lean || 0;
  B.at({ y: 0.98, z: 0 }, () => B.at({ rx: lean }, () => B.at({ y: -0.98 }, () => upper(B, o))));
}

function cape(B, mat = 'shade') {
  const g = new THREE.CylinderGeometry(0.25, 0.52, 1.36, 24, 8, true, Math.PI - 1.05, 2.1), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const y = p.getY(i), k = 0.5 - y / 1.36, a = Math.atan2(p.getX(i), p.getZ(i)), f = 1 + 0.1 * k * Math.sin(a * 11);
    p.setXYZ(i, p.getX(i) * f, y, p.getZ(i) * f * 0.82 - k * 0.12);
  }
  g.computeVertexNormals();
  B.add(mat + ':2', g, 0, 0.78, -0.04);
}

// 青龙偃月刀 standing along +Y, butt at y0
function guandao(B, x, y0, z, len = 2.45, mat = 'shade', blade = 'light') {
  const { add } = B;
  add(mat, cyl(0.024, 0.028, len, 8), x, y0 + len / 2, z);
  add(mat, new THREE.ConeGeometry(0.04, 0.14, 8), x, y0 - 0.06, z, Math.PI);
  add(mat, ball(0.055, 0.075, 0.055), x, y0 + len, z);
  const s = new THREE.Shape();
  s.moveTo(-0.03, 0); s.quadraticCurveTo(0.3, 0.1, 0.27, 0.42); s.quadraticCurveTo(0.24, 0.66, -0.02, 0.82);
  s.quadraticCurveTo(0.07, 0.58, -0.03, 0.46); s.lineTo(-0.17, 0.52); s.quadraticCurveTo(-0.1, 0.36, -0.05, 0.3); s.closePath();
  add(blade, new THREE.ExtrudeGeometry(s, { depth: 0.035, bevelEnabled: true, bevelSize: 0.008, bevelThickness: 0.008, bevelSegments: 1 }), x, y0 + len + 0.03, z - 0.017);
}

// ---------- animals (standing on y = 0, heading +Z) ----------
function horse(B, { m = 'stone', d = 'shade' } = {}) {
  const { add } = B;
  add(m, tube([[0, 1.1, -0.66], [0, 1.08, -0.4], [0, 0.99, 0], [0, 1.08, 0.36], [0, 1.13, 0.6]], [0.17, 0.33, 0.29, 0.32, 0.19], 14));
  add(m, tube([[0, 1.14, 0.45], [0, 1.45, 0.7], [0, 1.73, 0.8]], [0.22, 0.15, 0.11], 12));
  add(m, tube([[0, 1.8, 0.77], [0, 1.72, 0.98], [0, 1.52, 1.16]], [0.12, 0.105, 0.062], 10));
  for (const s of [-1, 1]) { add(m, new THREE.ConeGeometry(0.035, 0.15, 6), s * 0.065, 1.93, 0.76, -0.1, 0, -s * 0.2); add(d, ball(0.022), s * 0.095, 1.76, 0.92); }
  add(d, tube([[0, 1.91, 0.8], [0, 1.82, 0.64], [0, 1.55, 0.52], [0, 1.34, 0.32]], [0.03, 0.075, 0.07, 0.02], 6));
  add(d, tube([[0, 1.18, -0.68], [0, 1.12, -0.95], [0, 0.82, -1.08], [0, 0.42, -0.98]], [0.07, 0.12, 0.1, 0.02], 8));
  const legs = [[[0.17, 1.0, 0.4], [0.18, 0.55, 0.44], [0.18, 0.08, 0.4]], [[-0.17, 1.02, 0.44], [-0.19, 0.74, 0.82], [-0.19, 0.4, 0.74]],
    [[0.18, 1.04, -0.46], [0.2, 0.6, -0.66], [0.19, 0.08, -0.56]], [[-0.18, 1.04, -0.44], [-0.2, 0.58, -0.52], [-0.19, 0.08, -0.32]]];
  for (const l of legs) { add(m, tube(l, [0.13, 0.062, 0.045], 8)); add(d, cyl(0.05, 0.068, 0.09, 8), l[2][0], l[2][1] - 0.035, l[2][2]); }
  add(d, box(0.48, 0.07, 0.52), 0, 1.33, -0.02);                        // 鞍鞯
  for (const s of [-1, 1]) add(d, ball(0.035, 0.23, 0.27), s * 0.31, 1.14, -0.04, 0, 0, s * 0.1);
}

function ox(B, { m = 'stone', d = 'shade' } = {}) {
  const { add } = B;
  add(m, tube([[0, 0.86, -0.62], [0, 0.82, -0.3], [0, 0.78, 0.1], [0, 0.92, 0.42], [0, 0.86, 0.58]], [0.2, 0.34, 0.36, 0.34, 0.2], 14));
  add(m, tube([[0, 0.9, 0.5], [0, 0.8, 0.75], [0, 0.74, 0.88]], [0.22, 0.16, 0.14], 12));
  add(m, tube([[0, 0.82, 0.85], [0, 0.68, 1.02], [0, 0.52, 1.1]], [0.15, 0.12, 0.085], 10));
  for (const s of [-1, 1]) {
    add(d, tube([[s * 0.08, 0.93, 0.84], [s * 0.3, 0.98, 0.86], [s * 0.36, 1.15, 0.92]], [0.045, 0.032, 0.006], 7));
    add(m, ball(0.09, 0.035, 0.045), s * 0.19, 0.83, 0.85, 0, 0, -s * 0.3);
    add(d, ball(0.02), s * 0.11, 0.76, 0.99);
    for (const [z, k] of [[0.36, 1], [-0.44, -1]]) {
      const zz = z + s * k * 0.07;
      add(m, tube([[s * 0.2, 0.8, z], [s * 0.22, 0.42, zz + 0.02], [s * 0.22, 0.07, zz]], [0.14, 0.07, 0.055], 8));
      add(d, cyl(0.062, 0.075, 0.09, 8), s * 0.22, 0.045, zz);
    }
  }
  add(d, tube([[0, 0.98, -0.65], [0, 0.8, -0.82], [0, 0.4, -0.8]], [0.04, 0.025, 0.04], 6));
}

// a breaking wave in profile (crest rolls towards +x; dir = -1 turns it round)
function wave(B, x, y, z, r, dir = 1, mat = 'light') {
  const s = new THREE.Shape();
  s.moveTo(-1.5, 0);
  s.bezierCurveTo(-0.7, 0.1, -0.8, 1.5, 0.15, 1.6);
  s.bezierCurveTo(0.85, 1.65, 1.2, 1.05, 0.92, 0.66);
  s.quadraticCurveTo(0.8, 1.02, 0.46, 1.02);
  s.quadraticCurveTo(0.0, 0.95, 0.14, 0.52);
  s.quadraticCurveTo(0.34, 0.12, 1.2, 0);
  s.closePath();
  const g = new THREE.ExtrudeGeometry(s, { depth: 0.24, bevelEnabled: true, bevelSize: 0.08, bevelThickness: 0.09, bevelSegments: 2, curveSegments: 8 });
  g.translate(0, 0, -0.12); g.scale(r, r, r);
  B.add(mat, g, x, y, z, 0, dir > 0 ? 0 : Math.PI, 0);
}

// rippled water covering the plinth top
function water(B, w, d) {
  const g = new THREE.PlaneGeometry(w, d, 48, 28); g.rotateX(-Math.PI / 2);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), z = p.getZ(i), edge = Math.max(0, Math.min(1, Math.min(w / 2 - Math.abs(x), d / 2 - Math.abs(z)) / 0.18));
    p.setY(i, 0.004 + edge * (0.08 + 0.045 * Math.sin(x * 9 + z * 4) + 0.035 * Math.sin(x * 3.3 - z * 11 + 1.3)));
  }
  g.computeVertexNormals();
  B.add('stone', g);
}

// craggy peak with flat facets
function peak(B, x, z, r, h, seed) {
  let g = new THREE.ConeGeometry(r, h, 15, 7);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const px = p.getX(i), py = p.getY(i), pz = p.getZ(i), n = Math.sin(Math.round(px * 500) * 12.9 + Math.round(py * 500) * 7.82 + Math.round(pz * 500) * 3.77 + seed) * 43758.5453, f = 0.72 + (n - Math.floor(n)) * 0.56;
    p.setXYZ(i, px * f, py, pz * f);
  }
  g = g.toNonIndexed(); g.computeVertexNormals();
  B.add('shade', g, x, h / 2, z);
}

function sheaf(B, x, y, z, h = 0.8) {
  for (let i = 0; i < 16; i++) {
    const a = i * 2.4, k = 0.04 + (i % 4) * 0.03, top = [x + Math.cos(a) * k * 3.4, y + h - (i % 3) * 0.07, z + Math.sin(a) * k * 3.4];
    B.add('stone', tube([[x + Math.cos(a) * k * 1.8, y, z + Math.sin(a) * k * 1.8], [x + Math.cos(a) * k * 0.6, y + h * 0.45, z + Math.sin(a) * k * 0.6], top], [0.018, 0.016, 0.012], 5));
    B.add('light', ball(0.035, 0.1, 0.035, 8, 6), top[0], top[1] + 0.05, top[2], Math.sin(a) * 0.45, 0, -Math.cos(a) * 0.45);
  }
  B.add('shade', new THREE.TorusGeometry(0.09, 0.028, 6, 18), x, y + h * 0.45, z, Math.PI / 2);
}

const stick = (B, a, b, r = 0.022, mat = 'shade') => B.add(mat, tube([a, a.map((v, i) => (v + b[i]) / 2), b], [r, r, r], 6));

// ---------- the eight groups (on a 3.6 × 2.0 plinth, top at y = 0 here) ----------
const SCENES = {
  大禹治水(B) {
    B.add('shade', rock(0.5, 3, 0.55), 0, 0.12, -0.1);
    B.at({ y: 0.3, z: -0.1, s: 1.12 }, () => {
      person(B, { short: true, stride: 0.16, head: 'hat', beard: 1, armL: [[0.36, 1.36, 0.14], [0.34, 1.62, 0.22]], armR: [[-0.3, 1.18, 0.2], [-0.05, 1.1, 0.34]] });
    });
    stick(B, [-0.28, 0.3, 0.4], [0.42, 2.34, 0.14], 0.028);                  // 耒耜
    for (const s of [-1, 1]) B.add('shade', box(0.035, 0.26, 0.07), -0.3 + s * 0.06, 0.24, 0.42, 0, 0, 0.33);
    B.at({ x: -1.15, z: 0.15, ry: 0.5, s: 0.95 }, () => person(B, { short: true, stride: 0.22, head: 'scarf', lean: 0.55, armL: [[0.2, 1.12, 0.26], [0.05, 0.92, 0.45]], armR: [[-0.3, 1.14, 0.18], [-0.16, 1.02, 0.4]] }));
    stick(B, [-1.22, 1.06, 0.42], [-0.66, 0.02, 0.72], 0.022); B.add('shade', box(0.2, 0.25, 0.03), -0.66, 0.1, 0.73, -0.3, 0.5, 0.4);
    B.at({ x: 1.15, z: -0.05, ry: -0.5, s: 0.95 }, () => person(B, { short: true, stride: 0.12, head: 'bun', armL: [[0.34, 1.3, 0.05], [0.26, 1.58, 0.02]], armR: [[-0.2, 1.2, 0.24], [0.04, 1.3, 0.3]] }));
    B.add('shade', drape([[0.12, 0], [0.2, 0.12], [0.24, 0.26]], 0.9, 18, 0.04), 1.36, 1.44, -0.05);
    for (let i = 0; i < 6; i++) B.add('shade', rock(0.09, i, 0.8), 1.36 + Math.cos(i * 2.1) * 0.11, 1.72 + (i % 2) * 0.05, -0.05 + Math.sin(i * 2.1) * 0.11);
    water(B, 3.5, 1.9);
    for (const [x, z, r, d] of [[-1.35, 0.68, 0.24, 1], [-0.55, 0.74, 0.17, 1], [-0.9, -0.66, 0.34, 1], [0.55, 0.72, 0.2, -1], [1.3, 0.6, 0.27, -1], [0.75, -0.68, 0.3, -1]]) wave(B, x, 0, z, r, d);
  },

  后稷稼穑(B) {
    B.at({ x: -0.15, z: -0.15, s: 1.15 }, () => person(B, { head: 'bun', beard: 1, armL: [[0.36, 1.42, 0.14], [0.36, 1.72, 0.26]], armR: [[-0.28, 1.14, 0.2], [-0.06, 1.2, 0.3]] }));
    sheaf(B, 0.27, 1.88, 0.16, 0.55);
    B.at({ x: -1.15, z: 0.2, ry: 0.65, s: 0.96 }, () => person(B, { short: true, stride: 0.2, head: 'scarf', lean: 0.85, armL: [[0.22, 1.08, 0.24], [0.1, 0.8, 0.4]], armR: [[-0.26, 1.08, 0.22], [-0.14, 0.82, 0.42]] }));
    B.add('shade', new THREE.TorusGeometry(0.14, 0.016, 6, 16, Math.PI * 1.2), -0.62, 0.62, 0.66, 0, 0.6, 0.4);   // 镰
    sheaf(B, -0.62, 0, 0.62, 0.7);
    sheaf(B, 1.0, 0, -0.35, 1.05); sheaf(B, 1.4, 0, 0.2, 0.9); sheaf(B, 0.85, 0, 0.4, 0.72);
  },

  舜耕历山(B) {
    peak(B, 1.22, -0.45, 0.55, 1.7, 11); peak(B, 0.66, -0.6, 0.38, 1.1, 5); peak(B, 1.52, -0.12, 0.28, 0.75, 23);   // 历山
    B.at({ x: 0.4, z: 0.2, ry: -Math.PI / 2, s: 0.9 }, () => ox(B));
    B.at({ x: -1.15, z: 0.2, ry: Math.PI / 2, s: 0.98 }, () => person(B, { short: true, stride: 0.24, head: 'scarf', beard: 1, lean: 0.3, armL: [[0.28, 1.14, 0.24], [0.14, 1.04, 0.45]], armR: [[-0.28, 1.14, 0.24], [-0.14, 1.04, 0.45]] }));
    stick(B, [-0.72, 0.98, 0.2], [-0.42, 0.05, 0.2], 0.035);                 // 犁
    stick(B, [-0.58, 0.55, 0.2], [0.2, 0.86, 0.2], 0.03);
    B.add('shade', new THREE.ConeGeometry(0.09, 0.36, 4), -0.3, 0.07, 0.2, 0, 0, -1.9);
    for (let i = 0; i < 5; i++) B.add('stone', rock(0.12, i + 20, 0.5), -1.55 + i * 0.3, 0.03, 0.66);
  },

  嫘祖养蚕(B) {
    B.at({ x: -0.2, z: -0.05, s: 1.14 }, () => person(B, { head: 'lady', sleeve: 0.17, armL: [[0.3, 1.2, 0.18], [0.12, 1.24, 0.36]], armR: [[-0.34, 1.34, 0.18], [-0.34, 1.58, 0.3]] }));
    for (let i = 0; i < 5; i++) B.add('light', tube([[-0.59, 1.8, 0.29], [-0.3, 1.45 - i * 0.04, 0.46], [-0.06 + i * 0.015, 1.41, 0.36]], [0.005, 0.005, 0.005], 4));
    B.at({ x: 0.72, z: 0.35, ry: -0.55, s: 0.88 }, () => person(B, { head: 'lady', lean: 0.18, armL: [[0.22, 1.14, 0.24], [0.14, 1.0, 0.42]], armR: [[-0.22, 1.14, 0.24], [-0.14, 1.0, 0.42]] }));
    const basket = (x, y, z) => {
      B.add('shade', drape([[0.14, 0], [0.24, 0.08], [0.29, 0.17]], 1, 24, 0.035), x, y, z);
      for (let i = 0; i < 16; i++) B.add('light', ball(0.045, 0.035, 0.065, 8, 6), x + Math.cos(i * 2.4) * 0.028 * (i % 8), y + 0.16 + (i % 3) * 0.02, z + Math.sin(i * 2.4) * 0.028 * (i % 8), 0, i);
    };
    basket(0.47, 0.75, 0.68); basket(-1.0, 0, 0.55);
    B.add('shade', tube([[1.3, 0, -0.45], [1.2, 0.9, -0.5], [1.3, 1.5, -0.45]], [0.14, 0.09, 0.06], 8));        // 桑树
    for (const [ex, ey, ez] of [[0.75, 1.95, -0.5], [1.6, 2.05, -0.35], [1.2, 2.3, -0.55], [1.05, 1.6, -0.2]]) {
      B.add('shade', tube([[1.25, 1.2, -0.48], [(1.25 + ex) / 2, (1.2 + ey) / 2 + 0.15, ez], [ex, ey, ez]], [0.05, 0.035, 0.015], 6));
      for (let i = 0; i < 40; i++) B.add(i % 3 ? 'stone' : 'shade', ball(0.075, 0.01, 0.036, 8, 5), ex + Math.cos(i * 2.4) * 0.06 * (i % 5), ey + ((i * 7) % 11 - 5) * 0.035, ez + Math.sin(i * 2.4) * 0.06 * (i % 5), ((i % 3) - 1) * 0.6, i * 2.4, ((i % 5) - 2) * 0.25);
    }
  },

  五步产盐法(B) {
    for (const [w, d, x, z] of [[2.5, 0.08, 0, 0.78], [2.5, 0.08, 0, -0.42], [0.08, 1.28, 1.25, 0.18], [0.08, 1.28, -1.25, 0.18], [0.06, 1.2, -0.42, 0.18], [0.06, 1.2, 0.42, 0.18]]) B.add('shade', box(w, 0.16, d), x, 0.08, z);
    B.add('brine', box(2.46, 0.02, 1.18), 0, 0.07, 0.18);
    for (const [x, z, k] of [[-0.95, 0.45, 1], [-0.68, 0.02, 0.75], [0.05, 0.3, 0.55], [0.9, -0.05, 0.9], [0.68, 0.48, 0.65]]) B.add('salt', new THREE.ConeGeometry(0.24 * k, 0.34 * k, 14), x, 0.08 + 0.17 * k, z);
    const raker = (x, z, ry) => B.at({ x, z, ry, s: 0.95 }, () => {
      person(B, { short: true, stride: 0.2, head: 'scarf', lean: 0.45, armL: [[0.26, 1.12, 0.26], [0.1, 1.0, 0.48]], armR: [[-0.28, 1.16, 0.2], [-0.12, 1.1, 0.36]] });
      stick(B, [-0.18, 1.2, 0.2], [0.24, 0.12, 1.02], 0.02); B.add('shade', box(0.46, 0.09, 0.05), 0.24, 0.11, 1.03);
    });
    raker(-1.25, -0.35, 0.55); raker(1.3, -0.3, -0.65);
    B.at({ x: 0, z: -0.68, s: 1.02 }, () => person(B, { head: 'bun', beard: 2, armL: [[0.34, 1.2, 0.1], [0.3, 1.02, 0.3]], armR: [[-0.3, 1.16, 0.22], [-0.08, 1.14, 0.34]] }));
    B.add('shade', drape([[0.08, 0], [0.19, 0.1], [0.16, 0.24], [0.09, 0.28]], 1, 16, 0.02), 0, 0.02, -0.32);    // 卤罐
  },

  千里走单骑(B) {
    B.add('shade', rock(0.85, 8, 0.22), 0.1, 0.04, 0);
    B.at({ y: 0.1, ry: Math.PI / 2 - 0.32, s: 1.02 }, () => {
      horse(B);
      for (const s of [-1, 1]) {
        B.add('stone', tube([[s * 0.1, 1.42, -0.06], [s * 0.36, 1.28, 0.16], [s * 0.37, 0.84, 0.12]], [0.13, 0.085, 0.055], 9));
        B.add('shade', box(0.11, 0.09, 0.24), s * 0.37, 0.82, 0.17);
      }
      B.at({ y: 0.46, z: -0.06 }, () => {
        upper(B, { head: 'guan', beard: 2, armour: true, armL: [[0.42, 1.24, 0.08], [0.48, 1.2, 0.34]], armR: [[-0.34, 1.16, 0.16], [-0.06, 1.34, 0.3]] });
        cape(B);
      });
      guandao(B, 0.5, 0.95, 0.3, 1.9);                                   // 刀在远侧, 不挡人
    });
  },

  水淹七军(B) {
    const hull = new THREE.Shape();
    hull.moveTo(-1.45, 0.55); hull.quadraticCurveTo(-1.15, 0.02, -0.7, 0.02); hull.lineTo(0.85, 0.02); hull.quadraticCurveTo(1.45, 0.14, 1.7, 0.7);
    hull.lineTo(1.2, 0.46); hull.lineTo(-1.05, 0.44); hull.closePath();
    B.add('shade', new THREE.ExtrudeGeometry(hull, { depth: 0.74, bevelEnabled: true, bevelSize: 0.04, bevelThickness: 0.04, bevelSegments: 1 }), 0, 0.08, -0.45);
    B.at({ x: 0.05, y: 0.5, z: -0.08, s: 1.1 }, () => {
      person(B, { head: 'guan', beard: 2, armour: true, armL: [[0.36, 1.3, 0.14], [0.56, 1.32, 0.3]], armR: [[-0.4, 1.22, 0.08], [-0.46, 1.16, 0.26]] });
      cape(B);
      guandao(B, -0.47, 0.04, 0.27, 2.0);
    });
    B.at({ x: 1.02, y: 0.5, z: -0.06, ry: 0.35, s: 0.9 }, () => person(B, { short: true, stride: 0.1, head: 'scarf', armL: [[0.3, 1.2, 0.12], [0.22, 0.98, 0.3]], armR: [[-0.34, 1.34, 0.1], [-0.3, 1.66, 0.14]] }));
    water(B, 3.5, 1.9);
    for (const [x, z, r, d] of [[-1.3, 0.55, 0.4, 1], [-0.45, 0.68, 0.24, 1], [0.35, 0.7, 0.2, -1], [1.25, 0.56, 0.34, -1], [-1.1, -0.66, 0.46, 1], [0.15, -0.72, 0.36, 1], [1.2, -0.66, 0.42, -1]]) wave(B, x, 0, z, r, d);
  },

  夜读春秋(B) {
    B.add('shade', box(0.66, 0.5, 0.5), -0.15, 0.25, -0.2); B.add('shade', box(0.74, 0.9, 0.1), -0.15, 0.95, -0.47);
    for (const s of [-1, 1]) {
      B.add('stone', tube([[-0.15 + s * 0.11, 0.62, -0.16], [-0.15 + s * 0.2, 0.62, 0.3], [-0.15 + s * 0.22, 0.06, 0.38]], [0.14, 0.11, 0.075], 10));
      B.add('shade', box(0.13, 0.09, 0.26), -0.15 + s * 0.22, 0.045, 0.43);
    }
    B.add('stone', drape([[0.4, 0.04], [0.32, 0.36], [0.27, 0.6]], 0.55, 8, 0.12), -0.15, 0, 0.18);
    B.at({ x: -0.15, y: -0.34, z: -0.16, s: 1.04 }, () => upper(B, { head: 'guan', beard: 2, armour: true, sleeve: 0.16, armL: [[0.36, 1.16, 0.14], [0.24, 1.18, 0.4]], armR: [[-0.32, 1.12, 0.14], [-0.3, 1.26, 0.3]] }));
    for (const s of [-1, 1]) B.add('light', box(0.19, 0.27, 0.025), 0.1 + s * 0.09, 0.95, 0.29, -0.5, s * 0.3, 0);   // 《春秋》
    B.add('shade', box(0.6, 0.07, 0.46), 0.72, 0.72, 0.28); for (const [x, z] of [[0.48, 0.1], [0.96, 0.1], [0.48, 0.46], [0.96, 0.46]]) B.add('shade', box(0.06, 0.7, 0.06), x, 0.35, z);
    B.add('shade', cyl(0.03, 0.07, 0.22, 10), 0.82, 0.86, 0.3); B.add('salt', cyl(0.02, 0.02, 0.2, 8), 0.82, 1.06, 0.3); B.add('flame', ball(0.028, 0.06, 0.028), 0.82, 1.22, 0.3);
    B.at({ x: -1.12, z: -0.2, ry: 0.3, s: 1.08 }, () => {                  // 周仓持刀
      person(B, { short: true, stride: 0.08, head: 'scarf', beard: 1, armour: true, armL: [[0.34, 1.18, 0.12], [0.42, 1.24, 0.32]] });
      guandao(B, 0.43, 0.04, 0.33, 2.0);
    });
    B.at({ x: 1.35, z: -0.4, ry: -0.3, s: 1.0 }, () => person(B, { head: 'bun', beard: 1, armL: [[0.2, 1.18, 0.2], [0.02, 1.24, 0.3]], armR: [[-0.2, 1.18, 0.2], [-0.02, 1.24, 0.3]] }));   // 关平捧印
    B.at({ x: 1.35, z: -0.4, ry: -0.3 }, () => B.add('shade', box(0.16, 0.13, 0.13), 0, 1.27, 0.34));
  },
};

// 南入口主像: 青铜立像, 右手持刀, 左手捋髯
function heroStatue(B) {
  const o = { m: 'bronze', d: 'bronzeDark', head: 'guan', beard: 2, armour: true, sleeve: 0.17, armL: [[0.36, 1.2, 0.18], [0.1, 1.38, 0.29]], armR: [[-0.42, 1.2, 0.1], [-0.52, 1.14, 0.3]] };
  person(B, o);
  cape(B, 'bronzeDark');
  guandao(B, -0.53, 0.04, 0.31, 2.1, 'bronzeDark', 'gilt');
}

// ---------- pedestal + assembly ----------
// 夜间投光 【估】 baked per vertex into uv1.y: light from the front, below; fading with height (no real lights: see lightpool.js)
function bakeUplight(g) {
  const p = g.attributes.position, n = g.attributes.normal, uv1 = new Float32Array(p.count * 2);
  for (let i = 0; i < p.count; i++) {
    const facing = Math.max(0, -0.45 * n.getY(i) + 0.89 * n.getZ(i)), fall = 1 - 0.4 * Math.min(1, Math.max(0, p.getY(i) - 1) / 5);
    uv1[i * 2] = 0.5; uv1[i * 2 + 1] = (0.22 + 0.78 * facing) * fall;
  }
  g.setAttribute('uv1', new THREE.BufferAttribute(uv1, 2));
}

function rampTexture() {
  const data = new Uint8Array(64 * 4);
  for (let i = 0; i < 64; i++) { const v = Math.round(i / 63 * 255); data.set([v, v, v, 255], i * 4); }
  const t = new THREE.DataTexture(data, 1, 64); t.channel = 1; t.magFilter = t.minFilter = THREE.LinearFilter; t.needsUpdate = true;
  return t;
}

function inscriptionTexture(names) {
  const c = document.createElement('canvas'); c.width = 512; c.height = 128 * names.length;
  const g = c.getContext('2d');
  g.textAlign = 'center'; g.textBaseline = 'middle';
  names.forEach((n, i) => {
    g.fillStyle = '#2e2825'; g.fillRect(0, i * 128, 512, 128);
    g.strokeStyle = '#a8843f'; g.lineWidth = 6; g.strokeRect(10, i * 128 + 10, 492, 108);
    g.fillStyle = '#e8c46e'; g.font = '700 72px "STKaiti","KaiTi","Noto Serif CJK SC","Songti SC",serif';
    g.fillText(n, 256, i * 128 + 68);
  });
  return c;
}

function plinth(B, spot, idx, count, top) {
  const { w, d } = spot;
  B.add('granite', box(w + 0.3, 0.55, d + 0.3), 0, -top + 0.0, 0);
  B.add('granite', box(w - 0.2, top, d - 0.2), 0, -top / 2, 0);
  B.add('graniteLight', box(w, 0.14, d), 0, -0.07, 0);
  const pw = Math.min(2.0, w - 0.9), ph = pw / 4, v1 = 1 - idx / count, v0 = 1 - (idx + 1) / count;
  for (const s of [1, -1]) {
    const g = new THREE.PlaneGeometry(pw, ph), uv = g.attributes.uv;
    for (let i = 0; i < 4; i++) uv.setY(i, uv.getY(i) > 0.5 ? v1 : v0);
    B.add('text', g, 0, -top / 2 + 0.07, s * ((d - 0.2) / 2 + 0.012), 0, s > 0 ? 0 : Math.PI, 0);
  }
}

/** Adds the sculptures to `parent`. Returns { colliders, update(night, eye) }. */
export function buildStatues(parent, { spots, heightAt }) {
  const noise = document.createElement('canvas'); noise.width = noise.height = 128;
  const ng = noise.getContext('2d'), img = ng.createImageData(128, 128);
  for (let i = 0, s = 12345; i < 128 * 128; i++) { s = (s * 16807) % 2147483647; const v = 222 + (s % 34); img.data.set([v, v, v, 255], i * 4); }
  ng.putImageData(img, 0, 0);
  const grain = new THREE.CanvasTexture(noise); grain.wrapS = grain.wrapT = THREE.RepeatWrapping; grain.repeat.set(3, 3); grain.colorSpace = THREE.SRGBColorSpace;
  const text = new THREE.CanvasTexture(inscriptionTexture(spots.map((s) => s.name))); text.colorSpace = THREE.SRGBColorSpace; text.anisotropy = 4;
  const std = (o) => new THREE.MeshStandardMaterial({ roughness: 0.82, metalness: 0, ...o });
  const mats = {
    stone: std({ color: 0xc9c1b0, map: grain }), shade: std({ color: 0x8f8677, map: grain }), light: std({ color: 0xe2dccd, map: grain }),
    bronze: std({ color: 0xa07f4e, map: grain, metalness: 0.32, roughness: 0.48 }), bronzeDark: std({ color: 0x655844, map: grain, metalness: 0.32, roughness: 0.5 }),
    gilt: std({ color: 0xc9a052, metalness: 0.6, roughness: 0.35 }),
    granite: std({ color: 0x6a625d, map: grain, roughness: 0.7 }), graniteLight: std({ color: 0xaaa298, map: grain, roughness: 0.7 }),
    brine: std({ color: 0x9fb6b4, roughness: 0.15, metalness: 0.2 }), salt: std({ color: 0xf1efe8, map: grain, roughness: 0.6 }),
    flame: std({ color: 0xffb347, emissive: 0xff8a1f, emissiveIntensity: 1.2 }),
    text: std({ map: text, roughness: 0.55, emissive: 0xffffff, emissiveMap: text, emissiveIntensity: 0 }),
  };
  const ramp = rampTexture(), lit = [];
  for (const [name, mat] of Object.entries(mats)) {
    if (name === 'flame' || name === 'text') continue;
    mat.emissive.copy(mat.color).multiply(new THREE.Color(1, 0.8, 0.56)); mat.emissiveMap = ramp; mat.emissiveIntensity = 0;
    lit.push(mat);
  }

  const colliders = [], pieces = [];
  spots.forEach((spot, i) => {
    const hero = spot.name === HERO, top = hero ? 1.75 : 0.9, y = heightAt(spot.x, spot.z) + 0.2;
    const B = builder();
    B.at({ y: top }, () => {
      plinth(B, spot, i, spots.length, top);
      if (hero) {
        B.add('graniteLight', box(2.3, 0.3, 2.3), 0, 0.15, 0);
        B.at({ y: 0.3, s: 2.05 }, () => heroStatue(B));
      } else SCENES[spot.name](B);
    });
    const group = new THREE.Group(); group.name = 'gujie_statue_' + spot.name;
    group.position.set(spot.x, y, spot.z); group.rotation.y = spot.rot;
    for (const [key, list] of B.bins) {
      const [name, two] = key.split(':');
      let mat = mats[name];
      if (two) mat = mats[key] || lit[lit.push(mats[key] = Object.assign(mats[name].clone(), { side: THREE.DoubleSide })) - 1];
      const geo = mergeGeometries(list); bakeUplight(geo);
      const mesh = new THREE.Mesh(geo, mat);
      mesh.castShadow = name !== 'text'; mesh.receiveShadow = true;
      group.add(mesh); list.forEach((g) => g.dispose());
    }
    parent.add(group); pieces.push(group);

    const c = Math.cos(spot.rot), s = Math.sin(spot.rot), hw = (spot.w + 0.3) / 2, hd = (spot.d + 0.3) / 2;
    const p = [[-hw, hd], [hw, hd], [hw, -hd], [-hw, -hd]].map(([lx, lz]) => [spot.x + lx * c + lz * s, spot.z - lx * s + lz * c]);
    const xs = p.map((q) => q[0]), zs = p.map((q) => q[1]);
    colliders.push({ statue: true, p, top: y + (hero ? 6 : 3.4), minx: Math.min(...xs), maxx: Math.max(...xs), minz: Math.min(...zs), maxz: Math.max(...zs) });
  });

  const update = (night, eye) => {
    for (const mat of lit) mat.emissiveIntensity = night * 0.5;
    mats.text.emissiveIntensity = night * 0.45;
    for (const g of pieces) g.visible = Math.hypot(eye.x - g.position.x, eye.z - g.position.z) < 230;
  };
  return { colliders, update };
}
