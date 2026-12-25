// modules/suburb_streetscape.js — Lightweight instanced suburban/township streetscape kit
// (0 B external asset downloads; <= 6 draws per region; ?mapfix=0 skips cleanly).
// Adds: galvanized single-arm township street lamps (with optional warm night pools),
// Jinnan grey-brick courtyard walls with tile coping, procedural township shop signs,
// and area/township entry portal gantries.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { uSuburbNight } from '../core/suburb_materials.js';
import { addLampPool } from './lightpool.js';

const SHOP_LABELS = [
  ['运城面馆', '#9c2c24', '#fff4da'],
  ['便民超市', '#1d4f8a', '#ffffff'],
  ['五金建材', '#2d5a42', '#f3f7e8'],
  ['农资经销', '#3b6a2c', '#fff7d6'],
  ['盐湖特产', '#8a3e1f', '#ffefd1'],
  ['汽车修理', '#243c5a', '#e8f1fb'],
  ['平价药房', '#1b6d5c', '#effff8'],
  ['早点包子', '#b05a1a', '#fff5dc'],
];

let _signAtlasTex = null;
function getSignAtlasTexture() {
  if (_signAtlasTex || typeof document === 'undefined') return _signAtlasTex;
  const cols = 4, rows = 2, cw = 256, ch = 96;
  const c = document.createElement('canvas');
  c.width = cols * cw;
  c.height = rows * ch;
  const ctx = c.getContext('2d');
  SHOP_LABELS.forEach(([txt, bg, fg], idx) => {
    const col = idx % cols, row = Math.floor(idx / cols);
    const x = col * cw, y = row * ch;
    ctx.fillStyle = bg;
    ctx.fillRect(x, y, cw, ch);
    ctx.strokeStyle = 'rgba(255,255,255,0.45)';
    ctx.lineWidth = 4;
    ctx.strokeRect(x + 6, y + 6, cw - 12, ch - 12);
    ctx.fillStyle = fg;
    ctx.font = 'bold 42px "Microsoft YaHei", "SimHei", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(txt, x + cw * 0.5, y + ch * 0.53, cw - 24);
  });
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  _signAtlasTex = tex;
  return tex;
}

const _portalTexCache = new Map();
function makePortalBannerTex(label, style = 'blue') {
  const key = `${style}|${label}`;
  if (_portalTexCache.has(key)) return _portalTexCache.get(key);
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 128;
  const ctx = c.getContext('2d');
  const isHeritage = style === 'heritage';
  ctx.fillStyle = isHeritage ? '#6d1e18' : '#16457e';
  ctx.fillRect(0, 0, c.width, c.height);
  ctx.strokeStyle = isHeritage ? '#dfb85c' : '#e6eef8';
  ctx.lineWidth = 6;
  ctx.strokeRect(8, 8, c.width - 16, c.height - 16);
  ctx.fillStyle = isHeritage ? '#ffe8a8' : '#ffffff';
  ctx.font = 'bold 46px "Microsoft YaHei", "KaiTi", "SimHei", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, c.width * 0.5, c.height * 0.52, c.width - 48);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  _portalTexCache.set(key, tex);
  return tex;
}

let _sharedLampHeadMat = null;
let _sharedSignMat = null;
let _nightTimerOn = false;
const _portalMats = [];

function ensureNightTick() {
  if (_nightTimerOn || typeof window === 'undefined' || typeof setInterval === 'undefined') return;
  _nightTimerOn = true;
  const sync = () => {
    const raw = window.__yhNight;
    const n = Number.isFinite(raw) ? Math.max(0, Math.min(1, raw)) : uSuburbNight.value;
    if (_sharedLampHeadMat) _sharedLampHeadMat.emissiveIntensity = n * 1.9;
    if (_sharedSignMat) _sharedSignMat.emissiveIntensity = n * 0.55;
    for (const pm of _portalMats) pm.emissiveIntensity = n * 0.65;
  };
  sync();
  setInterval(sync, 250);
}

function prepNonIdx(geo) {
  const g = geo.index ? geo.toNonIndexed() : geo;
  if (!g.attributes.normal) g.computeVertexNormals();
  g.deleteAttribute('uv');
  return g;
}

function buildLampGeos() {
  const pole = new THREE.CylinderGeometry(0.06, 0.10, 7.2, 6);
  pole.translate(0, 3.6, 0);
  const base = new THREE.BoxGeometry(0.32, 0.45, 0.32);
  base.translate(0, 0.225, 0);
  const arm = new THREE.BoxGeometry(1.55, 0.08, 0.08);
  arm.translate(0.72, 7.05, 0);
  const poleGeo = mergeGeometries([prepNonIdx(pole), prepNonIdx(base), prepNonIdx(arm)]);
  pole.dispose(); base.dispose(); arm.dispose();

  const headGeo = new THREE.BoxGeometry(0.55, 0.14, 0.26);
  headGeo.translate(1.42, 6.96, 0);
  return { poleGeo, headGeo };
}

function buildWallGeo() {
  const wall = new THREE.BoxGeometry(9.5, 2.1, 0.36);
  wall.translate(0, 1.05, 0);
  const cap = new THREE.BoxGeometry(9.75, 0.20, 0.54);
  cap.translate(0, 2.18, 0);
  const pillar = new THREE.BoxGeometry(0.54, 2.38, 0.54);
  pillar.translate(-4.75, 1.19, 0);
  const g = mergeGeometries([prepNonIdx(wall), prepNonIdx(cap), prepNonIdx(pillar)]);
  wall.dispose(); cap.dispose(); pillar.dispose();
  return g;
}

function buildSignGeo(slotIdx) {
  const g = new THREE.PlaneGeometry(3.2, 1.05);
  const col = slotIdx % 4, row = Math.floor(slotIdx / 4);
  const u0 = col / 4, u1 = (col + 1) / 4;
  const v0 = 1 - (row + 1) / 2, v1 = 1 - row / 2;
  const uv = g.attributes.uv;
  for (let i = 0; i < uv.count; i++) {
    uv.setXY(i, u0 + uv.getX(i) * (u1 - u0), v0 + uv.getY(i) * (v1 - v0));
  }
  return g;
}

const VALID_ROAD_CLASSES = new Set(['trunk', 'primary', 'secondary', 'tertiary', 'unclassified', 'residential']);

export function buildSuburbStreetscape({
  roads = [],
  heightAt = () => 0,
  excludeFn = null,
  name = 'suburb-streetscape',
  maxLamps = 90,
  maxWalls = 70,
  maxSigns = 48,
  portals = [],
  lampPools = false,
  seed = 101,
} = {}) {
  const grp = new THREE.Group();
  grp.name = name;

  let s = (seed >>> 0) || 101;
  const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);

  const lampPts = [];
  const wallPts = [];
  const signBuckets = Array.from({ length: SHOP_LABELS.length }, () => []);

  // Prioritize roads nearest portals so street furniture visibly lines entry corridors first
  const orderedRoads = (Array.isArray(portals) && portals.length)
    ? [...roads].sort((ra, rb) => {
        const distToPortal = (r) => {
          const q = r?.p?.[0];
          if (!q) return 1e9;
          let best = 1e9;
          for (const pt of portals) {
            const d = Math.hypot(q[0] - pt.x, q[1] - pt.z);
            if (d < best) best = d;
          }
          return best;
        };
        return distToPortal(ra) - distToPortal(rb);
      })
    : roads;

  for (const r of orderedRoads) {
    if (!r || r.c === 'rail' || !Array.isArray(r.p) || r.p.length < 2) continue;
    if (r.c && !VALID_ROAD_CLASSES.has(r.c)) continue;
    const hw = Math.max(3.5, (r.w || 8) * 0.5);
    const isMajor = ['trunk', 'primary', 'secondary', 'tertiary'].includes(r.c || 'secondary');
    let lampAcc = 18 + rnd() * 20;
    let wallAcc = 10 + rnd() * 14;
    let sideFlip = rnd() < 0.5 ? 1 : -1;

    for (let k = 0; k + 1 < r.p.length; k++) {
      const [ax, az] = r.p[k];
      const [bx, bz] = r.p[k + 1];
      const dx = bx - ax, dz = bz - az;
      const L = Math.hypot(dx, dz);
      if (L < 6) continue;
      const tx = dx / L, tz = dz / L;
      const nx = -tz, nz = tx;

      // Single-arm lamps every 48-62 m alternating sides
      if (isMajor && lampPts.length < maxLamps) {
        const step = 48 + rnd() * 14;
        for (let d = lampAcc; d < L && lampPts.length < maxLamps; d += step) {
          sideFlip = -sideFlip;
          const ox = ax + tx * d + nx * sideFlip * (hw + 2.2);
          const oz = az + tz * d + nz * sideFlip * (hw + 2.2);
          if (excludeFn && excludeFn(ox, oz)) continue;
          const oy = heightAt(ox, oz);
          if (!Number.isFinite(oy)) continue;
          // Arm faces inward toward road centre: local +X points toward -normal*sideFlip
          const yaw = Math.atan2(nz * sideFlip, -nx * sideFlip);
          lampPts.push([ox, oy, oz, yaw]);
        }
        lampAcc = Math.max(12, step - (L % step));
      }

      // Courtyard brick wall segments & occasional shop signs along road edge
      if (wallPts.length < maxWalls) {
        const step = 28 + rnd() * 22;
        for (let d = wallAcc; d < L && wallPts.length < maxWalls; d += step) {
          const sd = rnd() < 0.5 ? -1 : 1;
          const wx = ax + tx * d + nx * sd * (hw + 6.8);
          const wz = az + tz * d + nz * sd * (hw + 6.8);
          if (excludeFn && excludeFn(wx, wz)) continue;
          const wy = heightAt(wx, wz);
          if (!Number.isFinite(wy)) continue;
          const yaw = Math.atan2(-tz, tx);
          wallPts.push([wx, wy - 0.15, wz, yaw, rnd()]);
          if (rnd() < 0.58) {
            const totalSigns = signBuckets.reduce((a, b) => a + b.length, 0);
            if (totalSigns < maxSigns) {
              const sIdx = Math.floor(rnd() * SHOP_LABELS.length);
              // Mount sign facing road centre just outside the wall face
              const sx = wx - nx * sd * 0.24;
              const sz = wz - nz * sd * 0.24;
              const sYaw = Math.atan2(-nx * sd, -nz * sd);
              signBuckets[sIdx].push([sx, wy + 2.45, sz, sYaw]);
            }
          }
        }
        wallAcc = Math.max(10, step - (L % step));
      }
    }
  }

  const M4 = new THREE.Matrix4();
  const Q4 = new THREE.Quaternion();
  const P3 = new THREE.Vector3();
  const S3 = new THREE.Vector3(1, 1, 1);
  const C3 = new THREE.Color();
  const YAX = new THREE.Vector3(0, 1, 0);

  // 1) Township street lamps (2 draws)
  if (lampPts.length) {
    const { poleGeo, headGeo } = buildLampGeos();
    const poleMat = new THREE.MeshStandardMaterial({ color: 0x767e86, roughness: 0.48, metalness: 0.55 });
    if (!_sharedLampHeadMat) {
      _sharedLampHeadMat = new THREE.MeshStandardMaterial({
        color: 0xe6dac2,
        emissive: new THREE.Color(0xffb95a),
        emissiveIntensity: uSuburbNight.value * 1.9,
        roughness: 0.35,
      });
    }
    const poles = new THREE.InstancedMesh(poleGeo, poleMat, lampPts.length);
    const heads = new THREE.InstancedMesh(headGeo, _sharedLampHeadMat, lampPts.length);
    poles.name = 'suburb-lamps-pole';
    heads.name = 'suburb-lamps-head';
    poles.castShadow = heads.castShadow = false;
    poles.receiveShadow = heads.receiveShadow = true;
    poles.userData.noAO = heads.userData.noAO = true;
    lampPts.forEach(([x, y, z, yaw], i) => {
      P3.set(x, y - 0.1, z);
      Q4.setFromAxisAngle(YAX, yaw);
      S3.set(1, 1, 1);
      M4.compose(P3, Q4, S3);
      poles.setMatrixAt(i, M4);
      heads.setMatrixAt(i, M4);
      if (lampPools && i < 24 && (i % Math.max(1, Math.floor(lampPts.length / 20)) === 0)) {
        addLampPool(x, y + 0.1, z, 0, { reach: 0, h: 6.2, k: 1.35, warm: true });
      }
    });
    poles.instanceMatrix.needsUpdate = true;
    heads.instanceMatrix.needsUpdate = true;
    poles.computeBoundingSphere();
    heads.computeBoundingSphere();
    grp.add(poles, heads);
  }

  // 2) Grey-brick courtyard walls (1 draw)
  if (wallPts.length) {
    const wallGeo = buildWallGeo();
    const wallMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.9, metalness: 0.0 });
    const walls = new THREE.InstancedMesh(wallGeo, wallMat, wallPts.length);
    walls.name = 'suburb-walls';
    walls.castShadow = false;
    walls.receiveShadow = true;
    walls.userData.noAO = true;
    const wallTones = [0x908b82, 0x9c968b, 0x827d75, 0xa8a196, 0x928379];
    wallPts.forEach(([x, y, z, yaw, h], i) => {
      P3.set(x, y, z);
      Q4.setFromAxisAngle(YAX, yaw);
      S3.set(0.85 + h * 0.35, 0.92 + h * 0.16, 1);
      M4.compose(P3, Q4, S3);
      walls.setMatrixAt(i, M4);
      walls.setColorAt(i, C3.setHex(wallTones[i % wallTones.length]));
    });
    walls.instanceMatrix.needsUpdate = true;
    if (walls.instanceColor) walls.instanceColor.needsUpdate = true;
    walls.computeBoundingSphere();
    grp.add(walls);
  }

  // 3) Procedural township shop signs (merged atlas, 1 draw)
  const signGeos = [];
  const signMats = [];
  const allSignPts = [];
  signBuckets.forEach((pts, sIdx) => {
    if (!pts.length) return;
    allSignPts.push({ sIdx, pts });
  });
  if (allSignPts.length) {
    const tex = getSignAtlasTexture();
    if (!_sharedSignMat) {
      _sharedSignMat = new THREE.MeshStandardMaterial({
        map: tex || undefined,
        emissiveMap: tex || undefined,
        emissive: new THREE.Color(0xffe7c2),
        emissiveIntensity: uSuburbNight.value * 0.55,
        roughness: 0.55,
        side: THREE.DoubleSide,
      });
    }
    const perGeo = [];
    const total = allSignPts.reduce((a, b) => a + b.pts.length, 0);
    // Keep 1 InstancedMesh per used label only when >0, batched into 1 merged group container
    const sGrp = new THREE.Group();
    sGrp.name = 'suburb-signs';
    for (const { sIdx, pts } of allSignPts) {
      const sg = buildSignGeo(sIdx);
      const im = new THREE.InstancedMesh(sg, _sharedSignMat, pts.length);
      im.castShadow = false;
      im.receiveShadow = false;
      im.userData.noAO = true;
      pts.forEach(([x, y, z, yaw], i) => {
        P3.set(x, y, z);
        Q4.setFromAxisAngle(YAX, yaw);
        S3.set(1, 1, 1);
        M4.compose(P3, Q4, S3);
        im.setMatrixAt(i, M4);
      });
      im.instanceMatrix.needsUpdate = true;
      im.computeBoundingSphere();
      sGrp.add(im);
      perGeo.push(sg);
    }
    void signGeos; void signMats; void total;
    grp.add(sGrp);
  }

  // 4) Entry portal gantries (suburb-portals)
  if (Array.isArray(portals) && portals.length) {
    const pGrp = new THREE.Group();
    pGrp.name = 'suburb-portals';
    const steelMat = new THREE.MeshStandardMaterial({ color: 0x6f7780, roughness: 0.45, metalness: 0.62 });
    for (const pt of portals) {
      const span = Math.max(10, pt.span || 15);
      const hClear = pt.height || 6.4;
      const py = Number.isFinite(pt.y) ? pt.y : heightAt(pt.x, pt.z);
      if (!Number.isFinite(py)) continue;
      const holder = new THREE.Group();
      holder.position.set(pt.x, py, pt.z);
      holder.rotation.y = pt.yaw || 0;
      const legGeo = new THREE.CylinderGeometry(0.16, 0.20, hClear + 1.4, 8);
      for (const sd of [-1, 1]) {
        const leg = new THREE.Mesh(legGeo, steelMat);
        leg.position.set(sd * span * 0.5, (hClear + 1.4) * 0.5 - 0.3, 0);
        leg.userData.noAO = true;
        holder.add(leg);
      }
      const beam = new THREE.Mesh(new THREE.BoxGeometry(span + 0.6, 0.24, 0.24), steelMat);
      beam.position.set(0, hClear + 1.56, 0);
      beam.userData.noAO = true;
      holder.add(beam);
      const lowBeam = new THREE.Mesh(new THREE.BoxGeometry(span + 0.6, 0.16, 0.18), steelMat);
      lowBeam.position.set(0, hClear - 0.36, 0);
      lowBeam.userData.noAO = true;
      holder.add(lowBeam);

      const tex = makePortalBannerTex(pt.label, pt.style || 'blue');
      const bMat = new THREE.MeshStandardMaterial({
        map: tex || undefined,
        emissiveMap: tex || undefined,
        emissive: new THREE.Color(0xffeacc),
        emissiveIntensity: uSuburbNight.value * 0.65,
        roughness: 0.42,
        side: THREE.DoubleSide,
      });
      _portalMats.push(bMat);
      const boardW = Math.min(span - 2.2, 8.8);
      const board = new THREE.Mesh(new THREE.BoxGeometry(boardW, 1.85, 0.14), bMat);
      board.position.set(0, hClear + 0.6, 0);
      board.userData.noAO = true;
      holder.add(board);
      pGrp.add(holder);
    }
    grp.add(pGrp);
  }

  ensureNightTick();
  return grp.children.length ? grp : null;
}
