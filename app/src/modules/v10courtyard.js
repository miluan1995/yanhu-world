// V10 community courtyard renderer (?v10yard=0 off, runs alongside v10estates.js).
// Pure MIT runtime module (no legacy JSM addons, no legacy Clock, zero repo asset bloat):
//  - Reuses veg2.js cityPool7() merged far+near pools for Yuncheng native trees (0 leaked rAF loops)
//  - Reuses veg2.js ballGroup() for clipped shrubs (cleanly released via veg2Release)
//  - Reuses lightpool.js addLampPool() so courtyard warm ground pools share the single city draw call
//  - Builds terrain-conforming stone-paver central plaza + mirror pool + coping + walkways with buried curbs
//    (polygonOffset -1 so lightpool.js -2 always wins depth at night)
import * as THREE from 'three';
import { cityPool7, ballGroup } from './veg2.js';
import { addLampPool } from './lightpool.js';

const SHRUB_KINDS = ['hongye_shinan', 'daye_huangyang', 'jinye_nvzhen'];
const TREE_TARGET_H = { 0: 9.2, 1: 10.4, 2: 8.6, 3: 6.8, 4: 9.0, 5: 8.2, 6: 9.5 };
const YARD_OFF = typeof location !== 'undefined' && new URLSearchParams(location.search).get('v10yard') === '0';

function detYaw(seed) {
  const s = Math.sin(seed * 127.1 + 311.7) * 43758.5453;
  return (s - Math.floor(s)) * Math.PI * 2;
}

function makePaverTexture() {
  if (typeof document === 'undefined') return null;
  const sz = 256;
  const cv = document.createElement('canvas');
  cv.width = sz;
  cv.height = sz;
  const ctx = cv.getContext('2d');
  ctx.fillStyle = '#9E9B93';
  ctx.fillRect(0, 0, sz, sz);
  const rows = 8;
  const cols = 4;
  const rh = sz / rows;
  const cw = sz / cols;
  for (let r = 0; r < rows; r++) {
    const off = (r % 2) * (cw * 0.5);
    for (let c = -1; c <= cols; c++) {
      const h = Math.sin((r * 31 + c * 17) * 12.9898) * 43758.5453;
      const v = Math.floor(((h - Math.floor(h)) - 0.5) * 20);
      const R = Math.min(255, Math.max(0, 168 + v));
      const G = Math.min(255, Math.max(0, 164 + v));
      const B = Math.min(255, Math.max(0, 154 + v));
      ctx.fillStyle = `rgb(${R},${G},${B})`;
      ctx.fillRect(c * cw + off + 1.5, r * rh + 1.5, cw - 3, rh - 3);
    }
  }
  const tex = new THREE.CanvasTexture(cv);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

function makeWalkwayTexture() {
  if (typeof document === 'undefined') return null;
  const sz = 256;
  const cv = document.createElement('canvas');
  cv.width = sz;
  cv.height = sz;
  const ctx = cv.getContext('2d');
  ctx.fillStyle = '#787A7E';
  ctx.fillRect(0, 0, sz, sz);
  for (let i = 0; i < 1600; i++) {
    const x = (Math.sin(i * 19.1) * 0.5 + 0.5) * sz;
    const y = (Math.sin(i * 73.7) * 0.5 + 0.5) * sz;
    const v = 104 + (i % 34);
    ctx.fillStyle = `rgba(${v},${v},${v - 2},0.38)`;
    ctx.fillRect(x, y, 2, 2);
  }
  // Subtle paving cross-joints
  ctx.strokeStyle = 'rgba(72,74,78,0.45)';
  ctx.lineWidth = 2;
  for (let y = 0; y < sz; y += 64) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(sz, y);
    ctx.stroke();
  }
  // Warm stone border stripes along edges
  ctx.fillStyle = '#9F9B92';
  ctx.fillRect(0, 0, 14, sz);
  ctx.fillRect(sz - 14, 0, 14, sz);
  const tex = new THREE.CanvasTexture(cv);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

function buildPlazaGeometry(comm, plaza, sampleGround, yLift = 0.09, skirtDrop = 0.55) {
  const { cx, cz, hx, hz } = plaza;
  const cell = 4.0;
  const nx = Math.max(2, Math.ceil((hx * 2) / cell));
  const nz = Math.max(2, Math.ceil((hz * 2) / cell));
  const pos = [];
  const uvs = [];
  const idx = [];

  for (let iz = 0; iz <= nz; iz++) {
    const fz = iz / nz;
    const lz = -hz + fz * (hz * 2);
    for (let ix = 0; ix <= nx; ix++) {
      const fx = ix / nx;
      const lx = -hx + fx * (hx * 2);
      const wx = comm.cx + cx + lx;
      const wz = comm.cz + cz + lz;
      const gy = sampleGround(wx, wz);
      pos.push(cx + lx, gy + yLift, cz + lz);
      uvs.push((lx + hx) / 6.0, (lz + hz) / 6.0);
    }
  }
  const stride = nx + 1;
  for (let iz = 0; iz < nz; iz++) {
    for (let ix = 0; ix < nx; ix++) {
      const a = iz * stride + ix;
      const b = a + 1;
      const c = a + stride;
      const d = c + 1;
      idx.push(a, c, b, b, c, d);
    }
  }

  // Perimeter curb skirt so sloped ground never shows gaps under the plaza edge
  const addSkirtEdge = (vIds) => {
    for (let i = 0; i < vIds.length - 1; i++) {
      const a = vIds[i];
      const b = vIds[i + 1];
      const ax = pos[a * 3], ay = pos[a * 3 + 1], az = pos[a * 3 + 2];
      const bx = pos[b * 3], by = pos[b * 3 + 1], bz = pos[b * 3 + 2];
      const base = pos.length / 3;
      pos.push(ax, ay, az, bx, by, bz, ax, ay - skirtDrop, az, bx, by - skirtDrop, bz);
      uvs.push(0, 0, 1, 0, 0, 1, 1, 1);
      idx.push(base, base + 2, base + 1, base + 1, base + 2, base + 3);
    }
  };
  const topRow = [];
  const botRow = [];
  const leftCol = [];
  const rightCol = [];
  for (let ix = 0; ix <= nx; ix++) topRow.push(ix);
  for (let ix = nx; ix >= 0; ix--) botRow.push(nz * stride + ix);
  for (let iz = nz; iz >= 0; iz--) leftCol.push(iz * stride);
  for (let iz = 0; iz <= nz; iz++) rightCol.push(iz * stride + nx);
  addSkirtEdge(topRow);
  addSkirtEdge(rightCol);
  addSkirtEdge(botRow);
  addSkirtEdge(leftCol);

  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

function buildWaterAndCoping(comm, water, sampleGround) {
  const [wx0, wz0, whx, whz] = water;
  const cxW = comm.cx + wx0;
  const czW = comm.cz + wz0;
  const baseY = sampleGround(cxW, czW);
  // Use max corner height so water doesn't sink into a mild slope
  let topG = baseY;
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    const gy = sampleGround(cxW + sx * whx, czW + sz * whz);
    if (Number.isFinite(gy) && gy > topG) topG = gy;
  }
  const waterY = topG + 0.16;
  const wg = new THREE.PlaneGeometry(whx * 2, whz * 2);
  wg.rotateX(-Math.PI / 2);
  wg.translate(wx0, waterY, wz0);

  // Coping rim around pool (4 raised stone bars dropping to -0.5m)
  const cw = 0.72;
  const ch = 0.78;
  const cy = waterY + 0.11 - ch * 0.5;
  const bars = [
    [wx0, cy, wz0 - whz - cw * 0.5, whx * 2 + cw * 2, ch, cw],
    [wx0, cy, wz0 + whz + cw * 0.5, whx * 2 + cw * 2, ch, cw],
    [wx0 - whx - cw * 0.5, cy, wz0, cw, ch, whz * 2],
    [wx0 + whx + cw * 0.5, cy, wz0, cw, ch, whz * 2],
  ];
  const cPos = [];
  const cNrm = [];
  const cIdx = [];
  for (const [bx, by, bz, sx, sy, sz] of bars) {
    const bg = new THREE.BoxGeometry(sx, sy, sz);
    bg.translate(bx, by, bz);
    const bp = bg.attributes.position.array;
    const bn = bg.attributes.normal.array;
    const bi = bg.index.array;
    const off = cPos.length / 3;
    for (let i = 0; i < bp.length; i++) cPos.push(bp[i]);
    for (let i = 0; i < bn.length; i++) cNrm.push(bn[i]);
    for (let i = 0; i < bi.length; i++) cIdx.push(bi[i] + off);
    bg.dispose();
  }
  const cg = new THREE.BufferGeometry();
  cg.setAttribute('position', new THREE.Float32BufferAttribute(cPos, 3));
  cg.setAttribute('normal', new THREE.Float32BufferAttribute(cNrm, 3));
  cg.setIndex(cIdx);
  return { wg, cg };
}

function buildWalkwaysGeometry(comm, paths, sampleGround, yLift = 0.065, curbDrop = 0.35) {
  const pos = [];
  const uvs = [];
  const idx = [];
  const stepMax = 4.0;

  for (const p of paths || []) {
    const pts = p.pts;
    if (!pts || pts.length < 2) continue;
    const hw = (p.w || 3.4) * 0.5;
    let dist = 0;

    // Resample polyline into smooth <= 4m steps
    const dense = [];
    for (let i = 0; i < pts.length - 1; i++) {
      const [ax, az] = pts[i];
      const [bx, bz] = pts[i + 1];
      const segL = Math.hypot(bx - ax, bz - az);
      if (segL < 0.1) continue;
      const nSub = Math.max(1, Math.ceil(segL / stepMax));
      for (let s = 0; s < nSub; s++) {
        const t = s / nSub;
        dense.push([ax + (bx - ax) * t, az + (bz - az) * t]);
      }
    }
    dense.push(pts[pts.length - 1]);
    if (dense.length < 2) continue;

    // Compute per-station left/right mitered normals
    const baseV = pos.length / 3;
    for (let i = 0; i < dense.length; i++) {
      const [cx, cz] = dense[i];
      const prev = dense[Math.max(0, i - 1)];
      const next = dense[Math.min(dense.length - 1, i + 1)];
      let tx = next[0] - prev[0];
      let tz = next[1] - prev[1];
      const tl = Math.hypot(tx, tz) || 1;
      tx /= tl;
      tz /= tl;
      const nx = -tz;
      const nz = tx;
      if (i > 0) dist += Math.hypot(cx - dense[i - 1][0], cz - dense[i - 1][1]);

      const lx = cx + nx * hw, lz = cz + nz * hw;
      const rx = cx - nx * hw, rz = cz - nz * hw;
      const ly = sampleGround(comm.cx + lx, comm.cz + lz) + yLift;
      const ry = sampleGround(comm.cx + rx, comm.cz + rz) + yLift;
      const cy = Math.max(ly, ry);
      const vCoord = dist / 5.0;

      // 4 verts per station: [0=leftCurbBot, 1=leftTop, 2=rightTop, 3=rightCurbBot]
      pos.push(
        lx, cy - curbDrop, lz,
        lx, cy, lz,
        rx, cy, rz,
        rx, cy - curbDrop, rz
      );
      uvs.push(0.0, vCoord, 0.0, vCoord, 1.0, vCoord, 1.0, vCoord);
    }

    for (let i = 0; i < dense.length - 1; i++) {
      const a = baseV + i * 4;
      const b = a + 4;
      // Top surface (facing +Y)
      idx.push(a + 1, a + 2, b + 1, b + 1, a + 2, b + 2);
      // Left curb skirt
      idx.push(a + 0, a + 1, b + 0, b + 0, a + 1, b + 1);
      // Right curb skirt
      idx.push(a + 2, a + 3, b + 2, b + 2, a + 3, b + 3);
    }
  }

  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

export function initV10Courtyards({ scene, parent, camera = null, renderer = null, base = './' }) {
  const enabled = !YARD_OFF;
  const assetBase = base.replace(/\/data\/?$/, '/').replace(/\/?$/, '/');
  const dataBase = assetBase + 'data/';
  const root = new THREE.Group();
  root.name = 'V10CourtyardsGroup';
  parent.add(root);

  const byId = new Map();
  const mounted = new Map(); // comm.id -> record
  const registeredLampComms = new Set();
  let packLoaded = false;
  let disposed = false;
  let lastNight = 0;

  // Shared lightweight procedural materials (0 B repo files)
  const plazaTex = makePaverTexture();
  const walkTex = makeWalkwayTexture();
  const plazaMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: plazaTex || undefined,
    roughness: 0.88,
    metalness: 0.02,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
    side: THREE.DoubleSide,
  });
  const walkMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: walkTex || undefined,
    roughness: 0.86,
    metalness: 0.02,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
    side: THREE.DoubleSide,
  });
  const copingMat = new THREE.MeshStandardMaterial({
    color: 0xbab4a8,
    roughness: 0.72,
    metalness: 0.04,
  });
  const waterMat = new THREE.MeshStandardMaterial({
    color: 0x1a3848,
    roughness: 0.12,
    metalness: 0.25,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  const bollardBodyGeo = new THREE.CylinderGeometry(0.11, 0.13, 1.05, 8);
  bollardBodyGeo.translate(0, 0.525, 0);
  bollardBodyGeo.userData.shared = true;
  const bollardHeadGeo = new THREE.CylinderGeometry(0.10, 0.10, 0.24, 8);
  bollardHeadGeo.translate(0, 1.08, 0);
  bollardHeadGeo.userData.shared = true;
  const bollardBodyMat = new THREE.MeshStandardMaterial({
    color: 0x2c3036,
    roughness: 0.45,
    metalness: 0.65,
  });
  const bollardHeadMat = new THREE.MeshStandardMaterial({
    color: 0xffe4b8,
    roughness: 0.25,
    metalness: 0.0,
    emissive: new THREE.Color(0xffb85c),
    emissiveIntensity: 0.0,
  });

  function publishStats() {
    let trees = 0, shrubs = 0, lamps = 0, paths = 0;
    for (const r of mounted.values()) {
      trees += r.data.trees?.length || 0;
      shrubs += r.data.shrubs?.length || 0;
      lamps += r.data.lamps?.length || 0;
      paths += r.data.paths?.length || 0;
    }
    if (typeof window !== 'undefined') {
      window.__v10YardStats = {
        enabled,
        loaded: packLoaded,
        active: mounted.size,
        trees,
        shrubs,
        lamps,
        paths,
      };
    }
  }

  const packPromise = enabled
    ? fetch(dataBase + 'v10_courtyards_pack.json')
        .then((r) => (r.ok ? r.json() : null))
        .then((j) => {
          if (disposed || !j || !Array.isArray(j.communities)) return;
          for (const c of j.communities) byId.set(c.id, c);
          packLoaded = true;
          publishStats();
        })
        .catch((e) => console.warn('[v10courtyard] pack fetch', e))
    : Promise.resolve();

  function populateTrees(rec, sampleGround) {
    for (const ref of rec.treeRefs) {
      ref.userData?.veg2Release?.();
    }
    rec.treeRefs = [];
    if (!camera || !renderer || !rec.data.trees?.length) return;
    const bySp = new Map();
    for (let i = 0; i < rec.data.trees.length; i++) {
      const [dx, dz, sp, sc] = rec.data.trees[i];
      if (!bySp.has(sp)) bySp.set(sp, []);
      const wx = rec.comm.cx + dx;
      const wz = rec.comm.cz + dz;
      const gy = sampleGround(wx, wz);
      bySp.get(sp).push([wx, gy, wz, detYaw(i + 17 + dx * 0.13 + dz * 0.07), sc]);
    }
    for (const [spIdx, pts] of bySp.entries()) {
      const tH = TREE_TARGET_H[spIdx] || 9.0;
      try {
        const entry = cityPool7(spIdx, { renderer, camera, scene, targetH: tH });
        if (!entry) continue;
        const ref = entry.pool.cell(`v10y_${rec.comm.id}_${spIdx}`, pts, entry.scaleMul);
        rec.treeRefs.push(ref);
      } catch (e) {
        console.warn('[v10courtyard] tree pool', spIdx, e);
      }
    }
  }

  async function populateShrubs(rec, sampleGround) {
    for (const sg of rec.shrubGroups) {
      sg.userData?.veg2Release?.();
      rec.group.remove(sg);
    }
    rec.shrubGroups = [];
    if (!camera || !rec.data.shrubs?.length) return;
    const byKind = new Map();
    for (let i = 0; i < rec.data.shrubs.length; i++) {
      const [dx, dz, kd, sc] = rec.data.shrubs[i];
      if (!byKind.has(kd)) byKind.set(kd, []);
      const wx = rec.comm.cx + dx;
      const wz = rec.comm.cz + dz;
      const gy = sampleGround(wx, wz);
      byKind.get(kd).push([wx, gy, wz, detYaw(i * 3.1 + dx * 0.2), sc]);
    }
    for (const [kd, pts] of byKind.entries()) {
      const kind = SHRUB_KINDS[kd] || 'daye_huangyang';
      try {
        const sg = await ballGroup(kind, pts, camera, { mul: 0.92, maxNear: 40 });
        if (disposed || !mounted.has(rec.comm.id)) {
          sg.userData?.veg2Release?.();
          continue;
        }
        // ballGroup places in world coordinates; counteract rec.group.position
        sg.position.set(-rec.comm.cx, 0, -rec.comm.cz);
        rec.group.add(sg);
        rec.shrubGroups.push(sg);
      } catch (e) {
        console.warn('[v10courtyard] shrub group', kind, e);
      }
    }
  }

  function rebuildStaticMeshes(rec, sampleGround) {
    if (rec.staticGrp) {
      rec.staticGrp.traverse((o) => {
        if (o.isMesh && o.geometry && !o.geometry.userData?.shared) o.geometry.dispose();
      });
      rec.group.remove(rec.staticGrp);
    }
    const sg = new THREE.Group();
    sg.name = `V10YardStatic_${rec.comm.id}`;
    rec.staticGrp = sg;
    rec.group.add(sg);

    // 1) Central plaza + optional mirror pool + coping
    if (rec.data.plaza) {
      const pg = buildPlazaGeometry(rec.comm, rec.data.plaza, sampleGround);
      const pm = new THREE.Mesh(pg, plazaMat);
      pm.receiveShadow = true;
      pm.castShadow = false;
      pm.name = `v10_plaza_${rec.comm.id}`;
      sg.add(pm);

      if (rec.data.plaza.water) {
        const { wg, cg } = buildWaterAndCoping(rec.comm, rec.data.plaza.water, sampleGround);
        const wm = new THREE.Mesh(wg, waterMat);
        wm.receiveShadow = true;
        wm.name = `v10_water_${rec.comm.id}`;
        const cm = new THREE.Mesh(cg, copingMat);
        cm.receiveShadow = true;
        cm.castShadow = true;
        cm.name = `v10_coping_${rec.comm.id}`;
        sg.add(wm, cm);
      }
    }

    // 2) Walkways ribbon
    if (rec.data.paths?.length) {
      const wg = buildWalkwaysGeometry(rec.comm, rec.data.paths, sampleGround);
      if (wg.attributes.position.count > 0) {
        const wm = new THREE.Mesh(wg, walkMat);
        wm.receiveShadow = true;
        wm.castShadow = false;
        wm.name = `v10_walkways_${rec.comm.id}`;
        sg.add(wm);
      } else {
        wg.dispose();
      }
    }

    // 3) Bollard night lamps (instanced body + warm emissive head) + lightpool.js registration (once)
    const lamps = rec.data.lamps || [];
    if (lamps.length) {
      const imBody = new THREE.InstancedMesh(bollardBodyGeo, bollardBodyMat, lamps.length);
      const imHead = new THREE.InstancedMesh(bollardHeadGeo, bollardHeadMat, lamps.length);
      imBody.castShadow = true;
      imBody.receiveShadow = true;
      imHead.castShadow = false;
      imHead.receiveShadow = false;
      const mat4 = new THREE.Matrix4();
      const registerNow = !registeredLampComms.has(rec.comm.id);
      for (let i = 0; i < lamps.length; i++) {
        const [dx, dz, yaw] = lamps[i];
        const wx = rec.comm.cx + dx;
        const wz = rec.comm.cz + dz;
        const gy = sampleGround(wx, wz);
        mat4.makeTranslation(dx, gy, dz);
        imBody.setMatrixAt(i, mat4);
        imHead.setMatrixAt(i, mat4);
        if (registerNow) {
          addLampPool(wx, gy, wz, yaw || 0, { reach: 0, h: 3.4, k: 1.05, warm: true });
        }
      }
      if (registerNow) registeredLampComms.add(rec.comm.id);
      imBody.instanceMatrix.needsUpdate = true;
      imHead.instanceMatrix.needsUpdate = true;
      imBody.name = `v10_bollards_${rec.comm.id}`;
      imHead.name = `v10_bollard_heads_${rec.comm.id}`;
      sg.add(imBody, imHead);
    }
  }

  function groundSig(comm, data, fn) {
    let s = fn(comm.cx, comm.cz);
    if (data.plaza) s += fn(comm.cx + data.plaza.cx, comm.cz + data.plaza.cz);
    const ts = data.trees || [];
    if (ts.length) {
      const t0 = ts[0], t1 = ts[Math.floor(ts.length / 2)], t2 = ts[ts.length - 1];
      s += fn(comm.cx + t0[0], comm.cz + t0[1]) + fn(comm.cx + t1[0], comm.cz + t1[1]) + fn(comm.cx + t2[0], comm.cz + t2[1]);
    }
    return s;
  }

  async function mount(comm, sampleGround) {
    if (!enabled || disposed) return;
    await packPromise;
    if (disposed || mounted.has(comm.id)) return;
    const data = byId.get(comm.id);
    if (!data) return;

    const grp = new THREE.Group();
    grp.name = `V10Yard_${comm.id}`;
    grp.position.set(comm.cx, 0, comm.cz);
    root.add(grp);

    const rec = { comm, data, group: grp, staticGrp: null, treeRefs: [], shrubGroups: [], lastSig: groundSig(comm, data, sampleGround) };
    mounted.set(comm.id, rec);

    rebuildStaticMeshes(rec, sampleGround);
    populateTrees(rec, sampleGround);
    await populateShrubs(rec, sampleGround);
    publishStats();
  }

  function unmount(commId) {
    const rec = mounted.get(commId);
    if (!rec) return;
    for (const ref of rec.treeRefs) ref.userData?.veg2Release?.();
    rec.treeRefs = [];
    for (const sg of rec.shrubGroups) {
      sg.userData?.veg2Release?.();
      rec.group.remove(sg);
    }
    rec.shrubGroups = [];
    if (rec.staticGrp) {
      rec.staticGrp.traverse((o) => {
        if (o.isMesh && o.geometry && !o.geometry.userData?.shared) o.geometry.dispose();
      });
    }
    root.remove(rec.group);
    mounted.delete(commId);
    publishStats();
  }

  function syncHeights(sampleGround) {
    if (!enabled || disposed) return;
    for (const rec of mounted.values()) {
      const sig = groundSig(rec.comm, rec.data, sampleGround);
      if (Math.abs(sig - rec.lastSig) <= 0.25) continue;
      rec.lastSig = sig;
      rebuildStaticMeshes(rec, sampleGround);
      populateTrees(rec, sampleGround);
      populateShrubs(rec, sampleGround);
    }
  }

  function update(night = 0) {
    if (!enabled || disposed) return;
    const n = Math.max(0, Math.min(1, Number.isFinite(night) ? night : 0));
    if (Math.abs(n - lastNight) > 0.005) {
      lastNight = n;
      bollardHeadMat.emissiveIntensity = n > 0.01 ? Math.pow(n, 0.7) * 3.0 : 0.0;
    }
  }

  function dispose() {
    if (disposed) return;
    disposed = true;
    for (const id of [...mounted.keys()]) unmount(id);
    parent.remove(root);
    plazaTex?.dispose?.();
    walkTex?.dispose?.();
    plazaMat.dispose();
    walkMat.dispose();
    copingMat.dispose();
    waterMat.dispose();
    bollardBodyGeo.dispose();
    bollardHeadGeo.dispose();
    bollardBodyMat.dispose();
    bollardHeadMat.dispose();
  }

  publishStats();
  return { ready: packPromise, mount, unmount, syncHeights, update, dispose, enabled };
}
