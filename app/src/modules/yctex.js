// modules/yctex.js — 运城高清正交贴图与四套原生 RGBA 透明图集挂载（日常游玩默认开，?yctex=0 关闭）
// 全部布点经 modules/placement.js 审批：
//   - 行道树枝叶卡配实体圆柱树干精确落地（y=0），杜绝半空悬浮绿团
//   - 墙面贴花避让钟楼 clutter.js 265 m 核心区且强依赖墙体法线锚点，杜绝重影
//   - 地面贴花避让路口/建筑与盬街既有 decals.js 井盖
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

function makeGroundQuadUV(u0, v0, u1, v1, w, h) {
  const g = makeQuadUV(u0, v0, u1, v1, w, h, true);
  g.rotateX(-Math.PI * 0.5);
  return g;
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

export async function init(scene, { roads, heightAt, placement } = {}) {
  const Q = new URLSearchParams(location.search);
  const B = (import.meta.env?.BASE_URL || './') + 'tex/city/';
  const root = new THREE.Group();
  root.name = 'yctex-details';
  scene.add(root);

  const stats = { manholes: 0, reeds: 0, suaeda: 0, shrubs: 0, trees: 0, decals: 0, stains: 0, groundDecals: 0 };
  const loader = new THREE.TextureLoader();
  const sampleY = (x, z) => (window.__city?.heightAt?.(x, z) ?? (typeof heightAt === 'function' ? heightAt(x, z) : 0));

  const badSpot = (x, z, r = 0.8, allowCore = true) => {
    if (!placement) return false;
    if (!allowCore && Math.hypot(x, z) < 185) return true;
    const lu = placement.zoneAt?.(x, z);
    if (lu === 'WATER' || lu === 'SALT') return true;
    return placement.nearJunction(x, z, 18) || !!placement.inKeepout(x, z, 1.5) || placement.inBuilding(x, z, r);
  };

  // 1) 干道铸铁井盖（避让钟楼 185 m 核心区，与 decals.js 盬街井盖不重影）
  const mhPts = [];
  if (Array.isArray(roads)) {
    for (const r of roads) {
      if (!['primary', 'secondary', 'tertiary'].includes(r.c) || !r.p || r.p.length < 2) continue;
      let acc = 0, nextS = 18;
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
          if (!badSpot(x, z, 0.5, false)) {
            mhPts.push([x, sampleY(x, z) + 0.068, z, Math.atan2(tx, tz), 1]);
          }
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

  // 采样主次干道外侧灌木与行道树（接入 placement.claim 严格避让路口、建筑与候车亭）
  const shrubPts = [];
  const treeQuadrantPts = [[], [], [], []];
  const trunkPts = [];
  if (Array.isArray(roads)) {
    let idxS = 0;
    for (const r of roads) {
      if (!['primary', 'secondary'].includes(r.c) || !r.p || r.p.length < 2) continue;
      let acc = 0, nextS = 26;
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
          const okShrub = placement
            ? placement.claim({ x: sx, z: sz, r: 1.1, tag: 'prop', owner: 'yctex.js', allowCore: false, junctionClear: 22 }).ok
            : true;
          if (okShrub && shrubPts.length < 110) {
            shrubPts.push([sx, sampleY(sx, sz), sz, (idxS * 1.7) % 6.28, 0.8 + (idxS % 4) * 0.14]);
          }
          if ((isMainAv || idxS % 2 === 0) && stats.trees < 140) {
            const txp = ax + tx * u + rx * (off + 1.5) * side;
            const tzp = az + tz * u + rz * (off + 1.5) * side;
            const okTree = placement
              ? placement.claim({ x: txp, z: tzp, r: 2.6, tag: 'tree', owner: 'yctex.js', allowCore: false, junctionClear: 24 }).ok
              : true;
            if (okTree) {
              const typ = sampleY(txp, tzp);
              const qid = idxS % 4;
              const yaw = (idxS * 1.3) % 6.28;
              const sc = 1.0 + (idxS % 3) * 0.18;
              // 实体树干精确落地（y=0），枝叶交叉卡底座落于 y + 1.65*sc 紧抱树干上段
              trunkPts.push([txp, typ, tzp, yaw, sc]);
              treeQuadrantPts[qid].push([txp, typ + 1.65 * sc, tzp, yaw, sc]);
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

  // 2) 中条山灌木 / 盐湖芦苇 / 碱蓬（v2 原生 RGBA）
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

  // 3) 运城常见行道树实体树干 + 枝叶卡（国槐 / 法桐 / 银杏 / 垂柳）
  if (trunkPts.length) {
    const trunkGeo = new THREE.CylinderGeometry(0.11, 0.16, 2.4, 7);
    trunkGeo.translate(0, 1.2, 0);
    const trunkMat = new THREE.MeshStandardMaterial({ color: 0x625042, roughness: 0.92, metalness: 0.0 });
    addInstanced(root, trunkGeo, trunkMat, trunkPts, { castShadow: true });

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
        addInstanced(root, makeCrossedCard(u0, v0, u1, v1, 2.8, 2.6), treeMat, treeQuadrantPts[i], { castShadow: true });
      }
    }
  }

  // 4) 街区墙面与底商贴花（强依托 __bldgDoor 锚点并避让钟楼 clutter.js 265 m 核心区）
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
      if (placement) {
        const okWall = placement.claim({
          x: d.x,
          z: d.z,
          r: 1.0,
          tag: 'wall_mount',
          owner: 'yctex.js',
          allowCore: false,
          allowClutterZone: false,
          wallAnchor: d,
          deniedZones: ['PARK', 'GRN', 'WATER', 'SALT'],
        }).ok;
        if (!okWall) continue;
      } else if (Math.hypot(d.x, d.z) < 265) {
        continue;
      }
      const yaw = Math.atan2(d.nx, d.nz);
      const wx = d.x + d.nx * 0.06, wz = d.z + d.nz * 0.06;
      const by = Number.isFinite(d.y) ? d.y : sampleY(wx, wz);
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

  // 5) 运城街区与主干道 2x2 原生 RGBA 地面贴花（回纹井盖 / 路面龟裂 / 秋季落叶 / 路缘排水箅子）
  const gDecTex = loader.load(B + 'yuncheng_ground_decals_alpha_1024_ai.png');
  gDecTex.colorSpace = THREE.SRGBColorSpace;
  gDecTex.anisotropy = 8;
  const gDecMat = new THREE.MeshStandardMaterial({
    map: gDecTex,
    transparent: true,
    depthWrite: false,
    alphaTest: 0.03,
    roughness: 0.88,
    metalness: 0.12,
    polygonOffset: true,
    polygonOffsetFactor: -4,
    polygonOffsetUnits: -4,
  });
  const gManholePts = [], crackPts = [], leafPts = [], gratePts = [];
  if (Array.isArray(roads)) {
    let gIdx = 0;
    for (const r of roads) {
      if (!r.p || r.p.length < 2 || !['primary', 'secondary', 'tertiary', 'residential'].includes(r.c)) continue;
      const rw = (r.pw ?? r.w) || 9;
      const sw = r.sw || 3.0;
      const isKeySt = /红旗|解放|河东|盬街|禹都|学苑/.test(r.n || '');
      let acc = 0, nextS = 14;
      for (let i = 1; i < r.p.length; i++) {
        const [ax, az] = r.p[i - 1], [bx, bz] = r.p[i];
        const L = Math.hypot(bx - ax, bz - az) || 1;
        const tx = (bx - ax) / L, tz = (bz - az) / L;
        const rx = -tz, rz = tx;
        const yaw = Math.atan2(tx, tz);
        while (nextS <= acc + L) {
          const u = nextS - acc;
          const cx = ax + tx * u, cz = az + tz * u;
          if (!badSpot(cx, cz, 0.5, true)) {
            const side = gIdx % 2 === 0 ? 1 : -1;
            if (rw >= 9 && gratePts.length < 180) {
              const gx = cx + rx * (rw * 0.5 - 0.65) * side;
              const gz = cz + rz * (rw * 0.5 - 0.65) * side;
              if (!badSpot(gx, gz, 0.5, false)) gratePts.push([gx, sampleY(gx, gz) + 0.068, gz, yaw, 1]);
            }
            if (rw >= 10 && gIdx % 2 === 0 && crackPts.length < 160) {
              const kx = cx + rx * Math.max(1.8, rw * 0.22) * -side;
              const kz = cz + rz * Math.max(1.8, rw * 0.22) * -side;
              crackPts.push([kx, sampleY(kx, kz) + 0.066, kz, (gIdx * 1.9) % 6.28, 0.9 + (gIdx % 3) * 0.15]);
            }
            if (gManholePts.length < 140 && gIdx % 3 === 1) {
              const mx = cx + rx * (rw * 0.5 + 1.05) * side;
              const mz = cz + rz * (rw * 0.5 + 1.05) * side;
              if (!badSpot(mx, mz, 0.5, false)) gManholePts.push([mx, sampleY(mx, mz) + 0.070, mz, yaw, 1]);
            }
            if ((isKeySt || gIdx % 2 === 1) && leafPts.length < 180) {
              const lx = cx + rx * (rw * 0.5 + sw * 0.72) * side;
              const lz = cz + rz * (rw * 0.5 + sw * 0.72) * side;
              if (!badSpot(lx, lz, 0.8, true)) leafPts.push([lx, sampleY(lx, lz) + 0.065, lz, (gIdx * 2.3) % 6.28, 0.85 + (gIdx % 4) * 0.14]);
            }
          }
          gIdx++;
          nextS += isKeySt ? 26 : 44;
        }
        acc += L;
      }
    }
  }
  for (let k = 0; k < 20; k++) {
    const a = (k / 20) * Math.PI * 2;
    const d = 14 + (k % 3) * 6;
    const lx = -668.9 + Math.cos(a) * d, lz = -309.0 + Math.sin(a) * d;
    if (!badSpot(lx, lz, 0.8, true)) leafPts.push([lx, sampleY(lx, lz) + 0.065, lz, (k * 1.4) % 6.28, 1.0 + (k % 3) * 0.18]);
  }
  addInstanced(root, makeGroundQuadUV(0.02, 0.52, 0.48, 0.98, 0.95, 0.95), gDecMat, gManholePts, { receiveShadow: true, renderOrder: 3 });
  addInstanced(root, makeGroundQuadUV(0.52, 0.52, 0.98, 0.98, 2.6, 2.6), gDecMat, crackPts, { receiveShadow: true, renderOrder: 3 });
  addInstanced(root, makeGroundQuadUV(0.02, 0.02, 0.48, 0.48, 2.4, 2.4), gDecMat, leafPts, { receiveShadow: true, renderOrder: 4 });
  addInstanced(root, makeGroundQuadUV(0.52, 0.02, 0.98, 0.48, 1.15, 0.78), gDecMat, gratePts, { receiveShadow: true, renderOrder: 3 });
  stats.groundDecals = gManholePts.length + crackPts.length + leafPts.length + gratePts.length;

  window.__ycTexStats = stats;
  return { root, stats };
}
