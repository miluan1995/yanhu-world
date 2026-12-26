// modules/street_life.js — Lightweight procedural street life for Yuncheng N0 core (?streetlife=0 off).
// Pure MIT runtime module: 0 external binary downloads, 0 dynamic lights, <= 5 draw calls total.
// Adds:
//   - Curbside parked cars (with white parking bay lines)
//   - Neat rows of shared bicycles (blue/yellow frame + white parking box)
//   - Dual-compartment municipal sorting bins
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { computeOnewayPairs } from './road_pairs.js';

const CAR_COLORS = [0xf0f2f5, 0x9aa2ab, 0x25282c, 0x20426e, 0xb8ad9a, 0x8b2626];
const EXCLUDE_ZONES = [
  [0, 0, 125],         // Zhonglou
  [320, -68, 65],      // Gulou
  [568.3, -1432.5, 110], // Nanfeng Plaza
  [-545, -1260, 110],  // Yuncheng Station
];

function detHash(n) {
  let h = (n | 0) * 374761393;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

function inExcl(x, z) {
  for (let i = 0; i < EXCLUDE_ZONES.length; i++) {
    const [ex, ez, er] = EXCLUDE_ZONES[i];
    if (Math.hypot(x - ex, z - ez) < er) return true;
  }
  return false;
}

/** Pure slot selector exported for Node unit tests. */
export function selectStreetLifeSlots({
  roads = [],
  placement = null,
  heightAt = () => 0,
  maxCars = 110,
  maxBikeRacks = 36,
  maxBins = 90,
} = {}) {
  const cars = [];
  const bikeRacks = [];
  const bins = [];
  const VALID = new Set(['primary', 'secondary', 'tertiary']);
  const PAIR = computeOnewayPairs(roads);

  let seed = 105;
  for (const r of roads || []) {
    if (!r || !VALID.has(r.c) || !Array.isArray(r.p) || r.p.length < 2) continue;
    const rawW = Number((r.pw ?? r.w) || 0);
    if (rawW < 9) continue;
    const pair = PAIR.get(r.id);
    const hw = pair ? Math.min(rawW * 0.5, pair.sep * 0.5 - 0.3) : rawW * 0.5;
    // On antiparallel paired one-way roads, ONLY place street life on the outer sidewalk (-pair.side)
    const allowedSide = pair ? -pair.side : 0;
    const roadLift = 0.04 + rawW / 1000;
    const walkLift = roadLift + 0.15;

    let acc = 0;
    let nextCarS = 32;
    let nextBikeS = 44;
    let nextBinS = 26;

    for (let i = 1; i < r.p.length; i++) {
      const [ax, az] = r.p[i - 1];
      const [bx, bz] = r.p[i];
      const dx = bx - ax, dz = bz - az;
      const L = Math.hypot(dx, dz);
      if (L < 4) { acc += L; continue; }
      const tx = dx / L, tz = dz / L;
      const rx = -tz, rz = tx;
      const yaw = Math.atan2(tx, tz); // +Z forward along road

      // Curbside parked cars (clusters of 2–3, 6.2 m spacing, outer kerb inside carriageway)
      while (nextCarS <= acc + L - 18 && cars.length < maxCars) {
        const u = nextCarS - acc;
        const side = allowedSide !== 0 ? allowedSide : ((seed % 2 === 0) ? 1 : -1);
        const cluster = 2 + (seed % 2);
        for (let c = 0; c < cluster && cars.length < maxCars; c++) {
          const cu = u + c * 6.2;
          if (cu < 0 || cu > L) continue;
          const cx = ax + tx * cu + rx * side * (hw - 1.15);
          const cz = az + tz * cu + rz * side * (hw - 1.15);
          if (inExcl(cx, cz)) continue;
          if (placement && (placement.nearJunction(cx, cz, 26) || placement.inBuilding(cx, cz, 1.4) || placement.inKeepout(cx, cz, 1.5))) continue;
          const cy = heightAt(cx, cz) + roadLift;
          if (!Number.isFinite(cy)) continue;
          cars.push({
            x: cx, y: cy, z: cz,
            yaw: side > 0 ? yaw : yaw + Math.PI,
            colorHex: CAR_COLORS[Math.floor(detHash(seed * 31 + c * 7) * CAR_COLORS.length)],
          });
        }
        seed++;
        nextCarS += 48 + Math.floor(detHash(seed * 19) * 24);
      }

      // Shared bike racks (5 bikes per row on outer sidewalk edge)
      while (nextBikeS <= acc + L - 16 && bikeRacks.length < maxBikeRacks) {
        const u = nextBikeS - acc;
        const side = allowedSide !== 0 ? allowedSide : ((seed % 3 === 0) ? -1 : 1);
        const bxPos = ax + tx * u + rx * side * (hw + 0.95);
        const bzPos = az + tz * u + rz * side * (hw + 0.95);
        if (!inExcl(bxPos, bzPos) && !(placement && (placement.nearJunction(bxPos, bzPos, 24) || placement.inBuilding(bxPos, bzPos, 1.5) || placement.inKeepout(bxPos, bzPos, 1.5)))) {
          const by = heightAt(bxPos, bzPos) + walkLift;
          if (Number.isFinite(by)) {
            bikeRacks.push({
              x: bxPos, y: by, z: bzPos,
              yaw,
              brand: (bikeRacks.length % 2 === 0) ? 0x2088d8 : 0xeab308, // blue/yellow shared bikes
              count: 5,
            });
          }
        }
        seed++;
        nextBikeS += 88 + Math.floor(detHash(seed * 13) * 32);
      }

      // Dual-compartment sorting bins on outer sidewalks
      while (nextBinS <= acc + L - 10 && bins.length < maxBins) {
        const u = nextBinS - acc;
        const side = allowedSide !== 0 ? allowedSide : ((bins.length % 2 === 0) ? 1 : -1);
        const px = ax + tx * u + rx * side * (hw + 1.05);
        const pz = az + tz * u + rz * side * (hw + 1.05);
        if (!inExcl(px, pz) && !(placement && (placement.nearJunction(px, pz, 22) || placement.inBuilding(px, pz, 1.0) || placement.inKeepout(px, pz, 1.2)))) {
          const py = heightAt(px, pz) + walkLift;
          if (Number.isFinite(py)) bins.push({ x: px, y: py, z: pz, yaw });
        }
        nextBinS += 55;
      }

      acc += L;
    }
  }
  return { cars, bikeRacks, bins };
}

function prepNonIdx(g, hex = null) {
  const out = g.index ? g.toNonIndexed() : g;
  out.deleteAttribute('uv');
  if (!out.attributes.normal) out.computeVertexNormals();
  if (hex !== null) {
    const c = new THREE.Color(hex);
    const n = out.attributes.position.count;
    const arr = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { arr[i * 3] = c.r; arr[i * 3 + 1] = c.g; arr[i * 3 + 2] = c.b; }
    out.setAttribute('color', new THREE.BufferAttribute(arr, 3));
  }
  return out;
}

function makeSedanGeos() {
  const lower = new THREE.BoxGeometry(1.78, 0.56, 4.25); lower.translate(0, 0.56, 0);
  const cabin = new THREE.BoxGeometry(1.54, 0.48, 2.15); cabin.translate(0, 1.05, -0.22);
  const body = mergeGeometries([prepNonIdx(lower), prepNonIdx(cabin)]);
  lower.dispose(); cabin.dispose();

  const glass = new THREE.BoxGeometry(1.58, 0.36, 1.98); glass.translate(0, 1.03, -0.22);
  const parts = [prepNonIdx(glass, 0x26313c)];
  glass.dispose();
  for (const wx of [-0.84, 0.84]) for (const wz of [-1.28, 1.28]) {
    const wheel = new THREE.CylinderGeometry(0.31, 0.31, 0.22, 10);
    wheel.rotateZ(Math.PI * 0.5);
    wheel.translate(wx, 0.31, wz);
    parts.push(prepNonIdx(wheel, 0x1c1e22));
    wheel.dispose();
  }
  const trim = mergeGeometries(parts);
  parts.forEach(p => p.dispose());
  return { body, trim };
}

function makeBikeGeo() {
  const parts = [];
  for (const wz of [-0.52, 0.52]) {
    const w = new THREE.TorusGeometry(0.30, 0.035, 6, 10);
    w.rotateY(Math.PI * 0.5);
    w.translate(0, 0.32, wz);
    parts.push(prepNonIdx(w));
    w.dispose();
  }
  const bar = new THREE.BoxGeometry(0.06, 0.06, 1.02); bar.translate(0, 0.62, 0);
  const seat = new THREE.BoxGeometry(0.14, 0.06, 0.22); seat.translate(0, 0.84, -0.22);
  const stem = new THREE.BoxGeometry(0.05, 0.44, 0.05); stem.translate(0, 0.84, 0.42);
  const hbar = new THREE.BoxGeometry(0.46, 0.04, 0.05); hbar.translate(0, 1.04, 0.42);
  const basket = new THREE.BoxGeometry(0.28, 0.18, 0.22); basket.translate(0, 0.88, 0.56);
  parts.push(prepNonIdx(bar), prepNonIdx(seat), prepNonIdx(stem), prepNonIdx(hbar), prepNonIdx(basket));
  const merged = mergeGeometries(parts);
  [bar, seat, stem, hbar, basket].forEach(p => p.dispose());
  parts.forEach(p => p.dispose());
  return merged;
}

function makeBinGeo() {
  const g1 = new THREE.BoxGeometry(0.36, 0.82, 0.36); g1.translate(-0.20, 0.44, 0);
  const g2 = new THREE.BoxGeometry(0.36, 0.82, 0.36); g2.translate(0.20, 0.44, 0);
  const cap = new THREE.BoxGeometry(0.84, 0.08, 0.44); cap.translate(0, 0.90, 0);
  const base = new THREE.BoxGeometry(0.86, 0.06, 0.44); base.translate(0, 0.03, 0);
  const out = mergeGeometries([prepNonIdx(g1, 0x2d6e44), prepNonIdx(g2, 0x5c6266), prepNonIdx(cap, 0x35393e), prepNonIdx(base, 0x35393e)]);
  [g1, g2, cap, base].forEach(g => g.dispose());
  return out;
}

export function initStreetLife(scene, { roads = [], heightAt = () => 0, groundAt = null, placement = null, lighting = null } = {}) {
  if (typeof location !== 'undefined' && new URLSearchParams(location.search).get('streetlife') === '0') {
    return null;
  }
  const hFn = typeof groundAt === 'function' ? (x, z) => (window.__city?.heightAt?.(x, z) ?? groundAt(x, z)) : heightAt;
  const { cars, bikeRacks, bins } = selectStreetLifeSlots({ roads, placement, heightAt: hFn });
  if (!cars.length && !bikeRacks.length && !bins.length) return null;

  const root = new THREE.Group();
  root.name = 'street-life-pr105';
  const M4 = new THREE.Matrix4();
  const Q = new THREE.Quaternion();
  const Y_AX = new THREE.Vector3(0, 1, 0);
  const P = new THREE.Vector3();
  const S = new THREE.Vector3(1, 1, 1);

  // 1) Parked cars + white bay outline boxes (3 draw calls total)
  if (cars.length) {
    const { body, trim } = makeSedanGeos();
    const bodyMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.34, metalness: 0.42 });
    const trimMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.58, metalness: 0.16 });
    const bodyIm = new THREE.InstancedMesh(body, bodyMat, cars.length);
    const trimIm = new THREE.InstancedMesh(trim, trimMat, cars.length);
    bodyIm.name = 'streetlife-cars-body';
    trimIm.name = 'streetlife-cars-trim';
    bodyIm.castShadow = true; bodyIm.receiveShadow = true;
    trimIm.castShadow = false; trimIm.receiveShadow = true;

    const bayLines = [];
    const col = new THREE.Color();
    cars.forEach((c, i) => {
      Q.setFromAxisAngle(Y_AX, c.yaw);
      M4.compose(P.set(c.x, c.y, c.z), Q, S);
      bodyIm.setMatrixAt(i, M4);
      trimIm.setMatrixAt(i, M4);
      bodyIm.setColorAt(i, col.setHex(c.colorHex));
      // White parking bay edge lines
      for (const [lx, lz, w, d] of [[0, -2.55, 2.2, 0.10], [0, 2.55, 2.2, 0.10], [-1.05, 0, 0.10, 5.2]]) {
        const bg = new THREE.BoxGeometry(w, 0.015, d);
        bg.translate(lx, 0.016, lz);
        bg.applyMatrix4(M4);
        bayLines.push(prepNonIdx(bg));
        bg.dispose();
      }
    });
    if (bodyIm.instanceColor) bodyIm.instanceColor.needsUpdate = true;
    bodyIm.instanceMatrix.needsUpdate = true;
    trimIm.instanceMatrix.needsUpdate = true;
    root.add(bodyIm, trimIm);

    if (bayLines.length) {
      const bayGeo = mergeGeometries(bayLines);
      bayLines.forEach(g => g.dispose());
      const bayMesh = new THREE.Mesh(bayGeo, new THREE.MeshStandardMaterial({ color: 0xd8d8d2, roughness: 0.65, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
      bayMesh.name = 'streetlife-parking-lines';
      root.add(bayMesh);
    }
  }

  // 2) Shared bicycle racks (1 draw call)
  let totalBikes = 0;
  if (bikeRacks.length) {
    const bikeGeo = makeBikeGeo();
    const bikeMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.42, metalness: 0.35 });
    const countTotal = bikeRacks.reduce((s, rk) => s + rk.count, 0);
    const bikeIm = new THREE.InstancedMesh(bikeGeo, bikeMat, countTotal);
    bikeIm.name = 'streetlife-shared-bikes';
    bikeIm.castShadow = false; bikeIm.receiveShadow = true;
    const col = new THREE.Color();
    let idx = 0;
    for (const rk of bikeRacks) {
      const tx = Math.sin(rk.yaw), tz = Math.cos(rk.yaw);
      const rx = -tz, rz = tx;
      for (let b = 0; b < rk.count; b++) {
        const sOff = (b - (rk.count - 1) * 0.5) * 0.62;
        Q.setFromAxisAngle(Y_AX, rk.yaw + Math.PI * 0.5);
        M4.compose(P.set(rk.x + tx * sOff + rx * 0.08, rk.y, rk.z + tz * sOff + rz * 0.08), Q, S);
        bikeIm.setMatrixAt(idx, M4);
        bikeIm.setColorAt(idx, col.setHex(rk.brand));
        idx++;
      }
      totalBikes += rk.count;
    }
    if (bikeIm.instanceColor) bikeIm.instanceColor.needsUpdate = true;
    bikeIm.instanceMatrix.needsUpdate = true;
    root.add(bikeIm);
  }

  // 3) Dual-compartment municipal sorting bins (1 draw call)
  if (bins.length) {
    const binGeo = makeBinGeo();
    const binMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.62, metalness: 0.18 });
    const binIm = new THREE.InstancedMesh(binGeo, binMat, bins.length);
    binIm.name = 'streetlife-bins';
    binIm.castShadow = false; binIm.receiveShadow = true;
    bins.forEach((b, i) => {
      Q.setFromAxisAngle(Y_AX, b.yaw);
      M4.compose(P.set(b.x, b.y, b.z), Q, S);
      binIm.setMatrixAt(i, M4);
    });
    binIm.instanceMatrix.needsUpdate = true;
    root.add(binIm);
  }

  scene.add(root);
  lighting?.register?.(root);
  const stats = { parkedCars: cars.length, bikeRacks: bikeRacks.length, bikes: totalBikes, bins: bins.length };
  if (typeof window !== 'undefined') window.__streetLife = stats;
  return stats;
}
