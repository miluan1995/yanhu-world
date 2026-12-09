// modules/yctex.js — 运城高清正交贴图与三套原生 RGBA 透明图集挂载（日常游玩默认开，?yctex=0 关闭）
// 1. 干道铸铁井盖贴花（InstancedMesh）
// 2. 盐湖芦苇 / 碱蓬 / 中条山灌木（v2 原生 RGBA，免 Canvas 去白边）
// 3. 运城常见行道树枝叶卡（国槐 / 法桐 / 银杏 / 垂柳，2x2 原生 RGBA）
// 4. 运城街区墙面与底商贴花（空调外机 / 防盗窗 / 卷帘门 / 墙脚雨渍风化，2x2 原生 RGBA）
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

function makeQuadUV(u0, v0, u1, v1, w, h, yCenter = false) {
  const g = new THREE.PlaneGeometry(w, h);
  if (!yCenter) g.translate(0, h * 0.48, 0);
  const uv = g.attributes.uv;
  for (let i = 0; i < uv.count; i++) {
    uv.setXY(i, u0 + uv.getX(i) * (u1 - u0), v0 + uv.getY(i) * (v1 - v0));
  }
  return g.index ? g.toNonIndexed() : g;
}

function makeCrossedCard(u0, v0, u1, v1, w = 1.1, h = 1.2) {
  const planes = [];
  for (let k = 0; k < 2; k++) {
    const g = makeQuadUV(u0, v0, u1, v1, w, h, false);
    g.rotateY(k * Math.PI * 0.5);
    planes.push(g);
  }
  const merged = mergeGeometries(planes);
  merged.computeVertexNormals();
  return merged;
}

function addInstanced(root, geo, mat, pts, { castShadow = false, receiveShadow = true, renderOrder = 0 } = {}) {
  if (!pts.length) return null;
  const im = new THREE.InstancedMesh(geo, mat, pts.length);
  const M = new THREE.Matrix4(), q = new THREE.Quaternion(), Y = new THREE.Vector3(0, 1, 0), p = new THREE.Vector3(), s = new THREE.Vector3();
  pts.forEach(([x, y, z, yaw, sc], i) => {
    q.setFromAxisAngle(Y, yaw || 0);
    const k = sc || 1;
    M.compose(p.set(x, y, z), q, s.set(k, k, k));
    im.setMatrixAt(i, M);
  });
  im.castShadow = castShadow;
  im.receiveShadow = receiveShadow;
  if (renderOrder) im.renderOrder = renderOrder;
  im.instanceMatrix.needsUpdate = true;
  root.add(im);
  return im;
}

export async function init(scene, { roads, heightAt } = {}) {
  const Q = new URLSearchParams(location.search);
  const B = (import.meta.env?.BASE_URL || './') + 'tex/city/';
  const root = new THREE.Group();
  root.name = 'yctex-details';
  scene.add(root);

  const stats = { manholes: 0, reeds: 0, suaeda: 0, shrubs: 0, trees: 0, decals: 0, stains: 0 };
  const loader = new THREE.TextureLoader();

  // 1) 铸铁井盖 InstancedMesh
  const mhPts = [];
  if (Array.isArray(roads)) {
    for (const r of roads) {
      if (!['primary', 'secondary', 'tertiary'].includes(r.c) || !r.p || r.p.length < 2) continue;
      let acc = 0;
      let nextS = 18;
      const off = Math.max(1.5, ((r.pw ?? r.w) || 10) * 0.5 - 1.1);
      for (let i = 1; i < r.p.length && mhPts.length < 220; i++) {
        const [ax, az] = r.p[i - 1], [bx, bz] = r.p[i];
        const L = Math.hypot(bx - ax, bz - az) || 1;
        const tx = (bx - ax) / L, tz = (bz - az) / L;
        const rx = -tz, rz = tx;
        while (nextS <= acc + L && mhPts.length < 220) {
          const u = nextS - acc;
          const x = ax + tx * u + rx * off;
          const z = az + tz * u + rz * off;
          const y = typeof heightAt === 'function' ? heightAt(x, z) : 0;
          mhPts.push([x, y + 0.068, z, Math.atan2(tx, tz), 1]);
          nextS += 42;
        }
        acc += L;
      }
    }
  }
  if (mhPts.length) {
    const mhTex = loader.load(B + 'yuncheng_asphalt_road_markings_manhole_1024_ai.png');
    mhTex.colorSpace = THREE.SRGBColorSpace;
    mhTex.anisotropy = 8;
    const cg = new THREE.CircleGeometry(0.38, 20);
    const uv = cg.attributes.uv;
    for (let i = 0; i < uv.count; i++) {
      uv.setXY(i, 0.625 + uv.getX(i) * 0.245, 0.565 + uv.getY(i) * 0.305);
    }
    cg.rotateX(-Math.PI * 0.5);
    const mhMat = new THREE.MeshStandardMaterial({
      map: mhTex,
      roughness: 0.62,
      metalness: 0.52,
      polygonOffset: true,
      polygonOffsetFactor: -3,
      polygonOffsetUnits: -3,
    });
    addInstanced(root, cg, mhMat, mhPts, { castShadow: false, receiveShadow: true });
    stats.manholes = mhPts.length;
  }

  // 采样主次干道外侧点位与避让交叉口
  const roadEnds = [];
  if (Array.isArray(roads)) {
    for (const r of roads) {
      if (!r.p || r.p.length < 2) continue;
      roadEnds.push(r.p[0], r.p[r.p.length - 1]);
    }
  }
  const nearJunction = (qx, qz) => roadEnds.some(([ex, ez]) => (ex - qx) ** 2 + (ez - qz) ** 2 < 20 * 20);

  const shrubPts = [];
  const treeQuadrantPts = [[], [], [], []];
  if (Array.isArray(roads)) {
    let idxS = 0;
    for (const r of roads) {
      if (!['primary', 'secondary'].includes(r.c) || !r.p || r.p.length < 2) continue;
      let acc = 0, nextS = 24;
      const off = Math.max(4.5, ((r.pw ?? r.w) || 12) * 0.5 + (r.sw || 3.2) + 0.6);
      const isMainAv = /红旗|解放|河东|禹都|学苑/.test(r.n || '');
      for (let i = 1; i < r.p.length; i++) {
        const [ax, az] = r.p[i - 1], [bx, bz] = r.p[i];
        const L = Math.hypot(bx - ax, bz - az) || 1;
        const tx = (bx - ax) / L, tz = (bz - az) / L;
        const rx = -tz, rz = tx;
        while (nextS <= acc + L) {
          const u = nextS - acc, side = (idxS % 2 === 0 ? 1 : -1);
          const sx = ax + tx * u + rx * off * side;
          const sz = az + tz * u + rz * off * side;
          if (!nearJunction(sx, sz)) {
            const sy = typeof heightAt === 'function' ? heightAt(sx, sz) : 0;
            if (shrubPts.length < 110) {
              shrubPts.push([sx, sy, sz, (idxS * 1.7) % 6.28, 0.8 + (idxS % 4) * 0.14]);
            }
            // 在红旗街等重点大街外侧行道与空地区域补植国槐/法桐/银杏/垂柳枝叶丛（填补黄土感）
            if ((isMainAv || idxS % 2 === 0) && stats.trees < 140) {
              const txp = ax + tx * u + rx * (off + 1.4) * side;
              const tzp = az + tz * u + rz * (off + 1.4) * side;
              const typ = typeof heightAt === 'function' ? heightAt(txp, tzp) : 0;
              const qid = idxS % 4;
              treeQuadrantPts[qid].push([txp, typ + 1.2, tzp, (idxS * 1.3) % 6.28, 1.0 + (idxS % 3) * 0.18]);
              stats.trees++;
            }
          }
          idxS++;
          nextS += isMainAv ? 34 : 52;
        }
        acc += L;
      }
    }
  }

  // 2) 中条山灌木 / 盐湖芦苇 / 碱蓬（v2 原生 RGBA，直接采样，无需 Canvas 扣白边）
  const vegTex = loader.load(B + 'zhongtiao_shrub_yanhu_reed_alpha_1024_ai.png');
  vegTex.colorSpace = THREE.SRGBColorSpace;
  vegTex.anisotropy = 4;
  const vegMat = new THREE.MeshStandardMaterial({
    map: vegTex,
    alphaTest: 0.35,
    side: THREE.DoubleSide,
    roughness: 0.86,
    metalness: 0.0,
  });

  if (Q.get('sl') === '1') {
    const reedPts = [], suaedaPts = [];
    let seed = 42;
    const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    for (let k = 0; k < 64; k++) {
      const ang = rnd() * Math.PI * 2, dist = 42 + rnd() * 26;
      reedPts.push([1953.2 + Math.cos(ang) * dist, -43.9, 2561.2 + Math.sin(ang) * dist, rnd() * 6.28, 0.75 + rnd() * 0.65]);
    }
    for (let k = 0; k < 48; k++) {
      const ang = rnd() * Math.PI * 2, dist = 30 + rnd() * 20;
      suaedaPts.push([1953.2 + Math.cos(ang) * dist, -43.95, 2561.2 + Math.sin(ang) * dist, rnd() * 6.28, 0.7 + rnd() * 0.5]);
    }
    addInstanced(root, makeCrossedCard(0.02, 0.02, 0.48, 0.48, 1.15, 1.45), vegMat, reedPts, { castShadow: true });
    addInstanced(root, makeCrossedCard(0.52, 0.02, 0.98, 0.48, 1.05, 0.95), vegMat, suaedaPts, { castShadow: true });
    stats.reeds = reedPts.length;
    stats.suaeda = suaedaPts.length;
  }

  if (shrubPts.length) {
    addInstanced(root, makeCrossedCard(0.02, 0.52, 0.48, 0.98, 1.35, 1.15), vegMat, shrubPts, { castShadow: true });
    stats.shrubs = shrubPts.length;
  }

  // 3) 运城常见行道树枝叶卡（国槐 / 法桐 / 银杏 / 垂柳，2x2 原生 RGBA）
  const treeTex = loader.load(B + 'yuncheng_street_trees_alpha_1024_ai.png');
  treeTex.colorSpace = THREE.SRGBColorSpace;
  treeTex.anisotropy = 4;
  const treeMat = new THREE.MeshStandardMaterial({
    map: treeTex,
    alphaTest: 0.35,
    side: THREE.DoubleSide,
    roughness: 0.84,
    metalness: 0.0,
  });
  const treeUVs = [
    [0.02, 0.52, 0.48, 0.98], // 国槐
    [0.52, 0.52, 0.98, 0.98], // 法桐
    [0.02, 0.02, 0.48, 0.48], // 银杏
    [0.52, 0.02, 0.98, 0.48], // 垂柳
  ];
  for (let i = 0; i < 4; i++) {
    if (treeQuadrantPts[i].length) {
      const [u0, v0, u1, v1] = treeUVs[i];
      addInstanced(root, makeCrossedCard(u0, v0, u1, v1, 2.7, 2.5), treeMat, treeQuadrantPts[i], { castShadow: true });
    }
  }

  // 4) 街区墙面与底商 2x2 原生 RGBA 贴花（空调外机 / 防盗窗 / 卷帘门 / 墙脚雨渍风化）
  const doors = window.__bldgDoor;
  if (doors && doors.size) {
    const decTex = loader.load(B + 'yuncheng_facade_decals_alpha_1024_ai.png');
    decTex.colorSpace = THREE.SRGBColorSpace;
    decTex.anisotropy = 4;
    const decMaskMat = new THREE.MeshStandardMaterial({
      map: decTex,
      alphaTest: 0.42,
      roughness: 0.78,
      metalness: 0.15,
      polygonOffset: true,
      polygonOffsetFactor: -3,
      polygonOffsetUnits: -3,
    });
    const stainMat = new THREE.MeshStandardMaterial({
      map: decTex,
      transparent: true,
      depthWrite: false,
      roughness: 0.94,
      metalness: 0.0,
      polygonOffset: true,
      polygonOffsetFactor: -4,
      polygonOffsetUnits: -4,
    });
    const acPts = [], winPts = [], rollPts = [], stainPts = [];
    let dIdx = 0;
    for (const d of doors.values()) {
      if (!Number.isFinite(d.x) || !Number.isFinite(d.z) || !Number.isFinite(d.nx)) continue;
      const yaw = Math.atan2(d.nx, d.nz);
      const off = 0.06;
      const wx = d.x + d.nx * off, wz = d.z + d.nz * off;
      const by = Number.isFinite(d.y) ? d.y : (typeof heightAt === 'function' ? heightAt(wx, wz) : 0);
      if (dIdx % 3 === 0 && rollPts.length < 180) rollPts.push([wx, by + 1.48, wz, yaw, 1]);
      else if (dIdx % 3 === 1 && winPts.length < 180) winPts.push([wx, by + 4.4, wz, yaw, 1]);
      else if (acPts.length < 160) acPts.push([wx + d.nz * 1.4, by + 3.6, wz - d.nx * 1.4, yaw, 1]);
      if (dIdx % 2 === 0 && stainPts.length < 200) stainPts.push([wx - d.nz * 1.8, by + 1.35, wz + d.nx * 1.8, yaw, 1]);
      dIdx++;
    }
    addInstanced(root, makeQuadUV(0.02, 0.52, 0.48, 0.98, 1.15, 0.85, true), decMaskMat, acPts, { receiveShadow: true });
    addInstanced(root, makeQuadUV(0.52, 0.52, 0.98, 0.98, 1.9, 1.55, true), decMaskMat, winPts, { receiveShadow: true });
    addInstanced(root, makeQuadUV(0.02, 0.02, 0.48, 0.48, 3.1, 2.85, true), decMaskMat, rollPts, { receiveShadow: true });
    addInstanced(root, makeQuadUV(0.52, 0.02, 0.98, 0.48, 2.8, 2.6, true), stainMat, stainPts, { receiveShadow: true, renderOrder: 4 });
    stats.decals = acPts.length + winPts.length + rollPts.length;
    stats.stains = stainPts.length;
  }

  window.__ycTexStats = stats;
  return { root, stats };
}
