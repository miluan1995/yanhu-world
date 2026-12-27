// modules/street_corridors.js — Street-by-street real-photo fidelity module (0 new binary assets, 0 dynamic lights).
// S01 (PR #121): 人民南路全段 (红旗东街 — 河东东街 — 南风广场 — 禹都东街)
//   - 南段香槟金中央护栏（对照运城实景照片）
//   - 中北段花岗岩立缘石 + 修剪立体绿篱中央隔离带 + 路口引导护栏
//   - 深炭灰 Y 字形双臂现代 LED 路灯（每 34 m，夜间发光）
//   - 4 处砖红防滑公交港湾停靠带 + 白色边线 + 黄色折线标线
//   - 双侧高大成熟法桐林荫大道（调用 createClusteredTreeGroup 600 m 分块 LOD，noAO: true）
//   - 南风广场西侧规整花池绿篱 + 银灰圆柱形金属阻车桩
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { createClusteredTreeGroup } from './vegetation.js';
import { pointInPoly2D } from '../core/v10_hull.js';

export const RENMIN_CORRIDOR_SPEC = {
  id: 'S01_renmin_south_rd',
  name: '人民南路',
  southFenceSegs: [
    [1268, -162, 1030, -704],
  ],
  medianGreenSegs: [
    [990, -792, 834, -1164],
    [801, -1240, 725, -1434],
    [694, -1506, 628, -1680],
    [600, -1754, 442, -2162],
  ],
  junctionCuts: [
    { x: 1014, z: -740, r: 30 },   // 红旗东街口
    { x: 817, z: -1201, r: 28 },   // 河东东街口
    { x: 710, z: -1469, r: 24 },   // 南风广场横道
    { x: 615, z: -1716, r: 28 },   // 禹都东街口
  ],
  busBays: [
    { x: 1126, z: -480, dirX: -0.39, dirZ: -0.92, side: 1 },   // 红旗南东侧北行港湾
    { x: 922, z: -965, dirX: -0.38, dirZ: -0.925, side: 1 },   // 红旗-河东东侧
    { x: 762, z: -1355, dirX: -0.37, dirZ: -0.93, side: 1 },   // 南风广场东侧
    { x: 525, z: -1940, dirX: -0.36, dirZ: -0.933, side: -1 }, // 禹都北西侧南行港湾
  ],
  nanfengHedgeSegs: [
    [790, -1268, 730, -1418],
    [692, -1512, 650, -1622],
  ],
  treeSpine: [
    { ax: 1272, az: -155, bx: 1022, bz: -710, off: 19.5 },
    { ax: 992, az: -788, bx: 834, bz: -1162, off: 20.5 },
    { ax: 800, az: -1242, bx: 632, bz: -1675, off: 20.5 },
    { ax: 598, az: -1755, bx: 440, bz: -2160, off: 20.5 },
  ],
};

function addOrientedBox(bucket, w, h, d, wx, wy, wz, yaw, rotX = 0) {
  const g = new THREE.BoxGeometry(w, h, d);
  const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(rotX, yaw, 0, 'YXZ'));
  const m = new THREE.Matrix4().compose(new THREE.Vector3(wx, wy, wz), q, new THREE.Vector3(1, 1, 1));
  g.applyMatrix4(m);
  bucket.push(g);
}

function addOrientedCyl(bucket, rt, rb, h, segs, wx, wy, wz, yaw, rotZ = 0) {
  const g = new THREE.CylinderGeometry(rt, rb, h, segs);
  const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, yaw, rotZ, 'YXZ'));
  const m = new THREE.Matrix4().compose(new THREE.Vector3(wx, wy, wz), q, new THREE.Vector3(1, 1, 1));
  g.applyMatrix4(m);
  bucket.push(g);
}

function hitJunction(x, z, cuts, pad = 0) {
  for (const c of cuts) {
    if (Math.hypot(x - c.x, z - c.z) < c.r + pad) return true;
  }
  return false;
}

function ptToPolyDist(px, pz, poly) {
  let best = Infinity;
  for (let i = 0; i < poly.length; i++) {
    const [ax, az] = poly[(i + poly.length - 1) % poly.length];
    const [bx, bz] = poly[i];
    const dx = bx - ax, dz = bz - az;
    const l2 = dx * dx + dz * dz;
    const t = l2 < 1e-6 ? 0 : Math.max(0, Math.min(1, ((px - ax) * dx + (pz - az) * dz) / l2));
    const d = Math.hypot(ax + t * dx - px, az + t * dz - pz);
    if (d < best) best = d;
  }
  return best;
}

export function initStreetCorridors(scene, { buildings = [], roads = [], heightAt, groundAt, lighting } = {}) {
  if (typeof location !== 'undefined') {
    const qp = new URLSearchParams(location.search);
    if (qp.get('scorridor') === '0' || qp.get('mapfix') === '0') return null;
  }
  const sampleY = (x, z) => {
    const g = typeof groundAt === 'function' ? groundAt(x, z) : NaN;
    if (Number.isFinite(g)) return g;
    const h = typeof heightAt === 'function' ? heightAt(x, z) : NaN;
    return Number.isFinite(h) ? h : 0;
  };

  // Spatial filter for buildings near Renmin South Rd corridor (for safe tree placement)
  const localBldgs = [];
  for (const b of buildings || []) {
    const p = b?.p;
    if (!p || p.length < 3) continue;
    let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
    for (const [qx, qz] of p) {
      if (qx < x0) x0 = qx; if (qx > x1) x1 = qx;
      if (qz < z0) z0 = qz; if (qz > z1) z1 = qz;
    }
    if (x1 < 380 || x0 > 1340 || z1 < -2240 || z0 > -80) continue;
    localBldgs.push({ p, x0: x0 - 4, x1: x1 + 4, z0: z0 - 4, z1: z1 + 4 });
  }
  const hitsBldg = (x, z) => {
    for (let i = 0; i < localBldgs.length; i++) {
      const b = localBldgs[i];
      if (x < b.x0 || x > b.x1 || z < b.z0 || z > b.z1) continue;
      if (pointInPoly2D(x, z, b.p) || ptToPolyDist(x, z, b.p) < 3.6) return true;
    }
    return false;
  };
  void roads;

  const goldG = [], curbG = [], hedgeG = [], hedgeTopG = [], poleG = [], glowG = [], bollardG = [];
  const busRedG = [], busWhiteG = [], busYelG = [];
  const spec = RENMIN_CORRIDOR_SPEC;
  const lifts = { fence: 0.24, median: 0.24, bay: 0.28 };

  const addGoldGuardrailSpan = (ax, az, bx, bz, spacing = 2.6) => {
    const L = Math.hypot(bx - ax, bz - az);
    if (L < 3) return;
    const ux = (bx - ax) / L, uz = (bz - az) / L;
    const yaw = Math.atan2(ux, uz);
    const n = Math.max(1, Math.floor(L / spacing));
    for (let i = 0; i < n; i++) {
      const d = (i + 0.5) * (L / n);
      const cx = ax + ux * d, cz = az + uz * d;
      if (hitJunction(cx, cz, spec.junctionCuts)) continue;
      const cy = sampleY(cx, cz) + lifts.fence;
      const span = L / n;
      addOrientedBox(goldG, 0.08, 0.07, span * 0.96, cx, cy + 0.92, cz, yaw);
      addOrientedBox(goldG, 0.09, 0.06, span * 0.96, cx, cy + 0.30, cz, yaw);
      addOrientedBox(goldG, 0.11, 0.94, 0.11, cx - ux * span * 0.48, cy + 0.47, cz - uz * span * 0.48, yaw);
      // 3 intermediate pickets per span
      for (const frac of [-0.24, 0, 0.24]) {
        addOrientedBox(goldG, 0.035, 0.62, 0.035, cx + ux * span * frac, cy + 0.61, cz + uz * span * frac, yaw);
      }
    }
  };

  // 1) 南段香槟金中央护栏
  for (const [ax, az, bx, bz] of spec.southFenceSegs) addGoldGuardrailSpan(ax, az, bx, bz, 2.8);

  // 2) 中北段花岗岩立缘石 + 修剪立体绿篱 + 路口香槟金引导栏 + 深炭灰 Y 字形双臂 LED 路灯
  let yLamps = 0;
  for (const [ax, az, bx, bz] of spec.medianGreenSegs) {
    const L = Math.hypot(bx - ax, bz - az);
    const ux = (bx - ax) / L, uz = (bz - az) / L;
    const rx = -uz, rz = ux;
    const yaw = Math.atan2(ux, uz);
    const segStep = 14.0;
    const nSeg = Math.max(1, Math.round(L / segStep));
    for (let i = 0; i < nSeg; i++) {
      const d = (i + 0.5) * (L / nSeg);
      const cx = ax + ux * d, cz = az + uz * d;
      if (hitJunction(cx, cz, spec.junctionCuts)) continue;
      const cy = sampleY(cx, cz) + lifts.median;
      const sl = L / nSeg;
      // Left & right granite kerbs flanking the planted median
      addOrientedBox(curbG, 0.22, 0.34, sl, cx + rx * 0.88, cy + 0.06, cz + rz * 0.88, yaw);
      addOrientedBox(curbG, 0.22, 0.34, sl, cx - rx * 0.88, cy + 0.06, cz - rz * 0.88, yaw);
      // Clipped dark olive boxwood hedge body + slightly lighter top plane
      addOrientedBox(hedgeG, 1.38, 0.68, sl * 0.96, cx, cy + 0.42, cz, yaw);
      addOrientedBox(hedgeTopG, 1.32, 0.08, sl * 0.95, cx, cy + 0.78, cz, yaw);
    }
    // Champagne gold lead-in guardrails near both ends of each median block
    const gLen = Math.min(24, L * 0.14);
    addGoldGuardrailSpan(ax, az, ax + ux * gLen, az + uz * gLen, 2.8);
    addGoldGuardrailSpan(bx - ux * gLen, bz - uz * gLen, bx, bz, 2.8);

    // Charcoal-grey Y-shaped twin-arm modern LED street lamps along median spine (every 34 m)
    for (let d = 18; d < L - 16; d += 34) {
      const px = ax + ux * d, pz = az + uz * d;
      if (hitJunction(px, pz, spec.junctionCuts, 4)) continue;
      const py = sampleY(px, pz) + lifts.median;
      addOrientedCyl(poleG, 0.11, 0.16, 7.6, 8, px, py + 3.8, pz, yaw);
      addOrientedCyl(poleG, 0.22, 0.24, 0.45, 8, px, py + 0.22, pz, yaw);
      // Y-shaped twin diagonal arms fanning across the two carriageways (+x/-x local)
      for (const s of [-1, 1]) {
        const axPos = px + rx * s * 0.82;
        const azPos = pz + rz * s * 0.82;
        addOrientedBox(poleG, 1.75, 0.13, 0.16, axPos, py + 8.02, azPos, yaw, 0);
        // Sloped diagonal brace
        const bxPos = px + rx * s * 0.48;
        const bzPos = pz + rz * s * 0.48;
        addOrientedCyl(poleG, 0.06, 0.07, 1.15, 6, bxPos, py + 7.56, bzPos, yaw, s * -0.78);
        // Flat LED luminaire head
        const lx = px + rx * s * 1.62, lz = pz + rz * s * 1.62;
        addOrientedBox(poleG, 0.72, 0.10, 0.30, lx, py + 8.06, lz, yaw);
        addOrientedBox(glowG, 0.62, 0.04, 0.24, lx, py + 7.99, lz, yaw);
      }
      yLamps++;
    }
  }

  // 3) 4 处砖红防滑公交港湾停靠带 + 白色边线 + 黄色折线标线
  for (const bay of spec.busBays) {
    const yaw = Math.atan2(bay.dirX, bay.dirZ);
    const rx = -bay.dirZ, rz = bay.dirX;
    const lat = bay.side * 12.6;
    const bx = bay.x + rx * lat, bz = bay.z + rz * lat;
    const by = sampleY(bx, bz) + lifts.bay;
    addOrientedBox(busRedG, 3.0, 0.05, 26.0, bx, by, bz, yaw);
    addOrientedBox(busWhiteG, 0.16, 0.06, 26.4, bx - rx * bay.side * 1.5, by + 0.006, bz - rz * bay.side * 1.5, yaw);
    addOrientedBox(busWhiteG, 0.16, 0.06, 26.4, bx + rx * bay.side * 1.5, by + 0.006, bz + rz * bay.side * 1.5, yaw);
    // Yellow zigzag bus-bay marking inside the red pad
    for (let k = -2; k <= 2; k++) {
      const zOff = k * 4.4;
      const sx = bx + bay.dirX * zOff, sz = bz + bay.dirZ * zOff;
      addOrientedBox(busYelG, 0.20, 0.065, 4.6, sx, by + 0.01, sz, yaw + (k % 2 === 0 ? 0.42 : -0.42));
    }
  }

  // 4) 南风广场西侧规整花池绿篱与银灰金属阻车桩（对照 step_55 / step_30）
  for (const [ax, az, bx, bz] of spec.nanfengHedgeSegs) {
    const L = Math.hypot(bx - ax, bz - az);
    const ux = (bx - ax) / L, uz = (bz - az) / L;
    const rx = -uz, rz = ux;
    const yaw = Math.atan2(ux, uz);
    const nSeg = Math.max(1, Math.round(L / 10));
    for (let i = 0; i < nSeg; i++) {
      const d = (i + 0.5) * (L / nSeg);
      const cx = ax + ux * d - rx * 17.5, cz = az + uz * d - rz * 17.5;
      if (hitsBldg(cx, cz)) continue;
      const cy = sampleY(cx, cz) + 0.18;
      const sl = L / nSeg;
      addOrientedBox(curbG, 2.2, 0.40, sl, cx, cy + 0.08, cz, yaw);
      addOrientedBox(hedgeG, 1.7, 0.82, sl * 0.94, cx, cy + 0.52, cz, yaw);
      addOrientedBox(hedgeTopG, 1.62, 0.08, sl * 0.92, cx, cy + 0.95, cz, yaw);
    }
    // Silver-grey stainless bollards along the kerb edge (every 4.5 m)
    for (let d = 2; d < L - 2; d += 4.5) {
      const px = ax + ux * d - rx * 15.2, pz = az + uz * d - rz * 15.2;
      if (hitsBldg(px, pz)) continue;
      const py = sampleY(px, pz) + 0.24;
      addOrientedCyl(bollardG, 0.065, 0.07, 0.88, 8, px, py + 0.44, pz, yaw);
    }
  }
  // Silver-grey bollards along south commercial kerb (RM01)
  for (const [ax, az, bx, bz] of spec.southFenceSegs) {
    const L = Math.hypot(bx - ax, bz - az);
    const ux = (bx - ax) / L, uz = (bz - az) / L;
    const rx = -uz, rz = ux;
    const yaw = Math.atan2(ux, uz);
    for (let d = 8; d < L - 8; d += 6.5) {
      for (const s of [-1, 1]) {
        const px = ax + ux * d + rx * s * 15.8, pz = az + uz * d + rz * s * 15.8;
        if (hitJunction(px, pz, spec.junctionCuts, 4) || hitsBldg(px, pz)) continue;
        const py = sampleY(px, pz) + 0.24;
        addOrientedCyl(bollardG, 0.065, 0.07, 0.86, 8, px, py + 0.43, pz, yaw);
      }
    }
  }

  // 5) 双侧高大成熟法桐林荫道（伦敦悬铃木尺度：10–13 m 冠高）
  const treePts = [];
  let sd = 12101;
  const rnd = () => ((sd = (sd * 16807) % 2147483647) / 2147483647);
  for (const seg of spec.treeSpine) {
    const L = Math.hypot(seg.bx - seg.ax, seg.bz - seg.az);
    const ux = (seg.bx - seg.ax) / L, uz = (seg.bz - seg.az) / L;
    const rx = -uz, rz = ux;
    for (let d = 6; d <= L - 6; d += 18) {
      for (const s of [-1, 1]) {
        const wx = seg.ax + ux * d + rx * s * (seg.off + (rnd() - 0.5) * 1.2);
        const wz = seg.az + uz * d + rz * s * (seg.off + (rnd() - 0.5) * 1.2);
        if (hitJunction(wx, wz, spec.junctionCuts, 6) || hitsBldg(wx, wz)) continue;
        const wy = sampleY(wx, wz);
        treePts.push([wx, wy - 0.08, wz, 1.48 + rnd() * 0.36]);
      }
    }
  }

  const root = new THREE.Group();
  root.name = 'street_corridors_s01';

  const po = (m, f) => { m.polygonOffset = true; m.polygonOffsetFactor = f; m.polygonOffsetUnits = f; return m; };
  const addM = (list, mat, cast, order, name) => {
    if (!list.length) return;
    const g = mergeGeometries(list, false);
    list.forEach((x) => x.dispose());
    const m = new THREE.Mesh(g, mat);
    m.name = name;
    m.castShadow = cast;
    m.receiveShadow = true;
    m.renderOrder = order;
    root.add(m);
  };

  addM(goldG, new THREE.MeshStandardMaterial({ color: 0xc9a66b, roughness: 0.42, metalness: 0.68 }), false, 2, 'renmin_gold_guardrails');
  addM(curbG, new THREE.MeshStandardMaterial({ color: 0xb4afa4, roughness: 0.88, metalness: 0.0 }), false, 1, 'renmin_median_kerbs');
  addM(hedgeG, new THREE.MeshStandardMaterial({ color: 0x455b32, roughness: 0.96, metalness: 0.0 }), false, 2, 'renmin_median_hedges');
  addM(hedgeTopG, new THREE.MeshStandardMaterial({ color: 0x576f3d, roughness: 0.94, metalness: 0.0 }), false, 2, 'renmin_median_hedges_top');
  addM(poleG, new THREE.MeshStandardMaterial({ color: 0x464b52, roughness: 0.46, metalness: 0.62 }), false, 2, 'renmin_y_lamps');
  addM(glowG, new THREE.MeshStandardMaterial({ color: 0xfff3d8, emissive: 0xffd590, emissiveIntensity: 0.55, roughness: 0.3 }), false, 2, 'renmin_y_lamps_glow');
  addM(bollardG, new THREE.MeshStandardMaterial({ color: 0xaab0b6, roughness: 0.34, metalness: 0.78 }), false, 2, 'renmin_bollards');
  addM(busRedG, po(new THREE.MeshStandardMaterial({ color: 0x8c2d30, roughness: 0.86, metalness: 0.0 }), -3), false, 3, 'renmin_bus_bay_red');
  addM(busWhiteG, po(new THREE.MeshStandardMaterial({ color: 0xe6e6e2, roughness: 0.65, metalness: 0.0 }), -4), false, 4, 'renmin_bus_bay_white');
  addM(busYelG, po(new THREE.MeshStandardMaterial({ color: 0xdca428, roughness: 0.68, metalness: 0.0 }), -4), false, 4, 'renmin_bus_bay_yellow');

  if (treePts.length) {
    const tGrp = createClusteredTreeGroup(treePts, {
      name: 'renmin_plane_trees',
      seed: 1217,
      tones: [0x4c6838, 0x5c7742, 0x435d33, 0x67804a],
      noAO: true,
      receiveShadow: true,
    });
    if (tGrp) root.add(tGrp);
  }

  scene.add(root);
  lighting?.register?.(root);
  const stats = { id: spec.id, yLamps, busBays: spec.busBays.length, planeTrees: treePts.length };
  if (typeof window !== 'undefined') window.__streetCorridors = stats;
  return stats;
}
