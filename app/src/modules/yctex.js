// modules/yctex.js — 运城地面贴花、盐湖原生植被与夜间路灯光晕挂载（日常游玩默认开，?yctex=0 关闭）
// 精简说明：仅保留贴地贴花（干道铸铁井盖 + 回纹井盖/沥青龟裂/秋季落叶/路缘排水箅子）、盐湖芦苇与碱蓬（sl=1）、夜间暖黄路灯光晕；
// 已移除 2D 墙面立面贴纸、2D 夜景窗户贴纸、2D 纸片行道树及路边灌木，避免与 3D 视差窗/建筑模块/行道树重复穿帮。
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

export async function init(scene, { roads, heightAt, placement, camera = null, skipWetlandVeg = false, wetlandVeg = null } = {}) {   // veg-integrate: wetlandVeg(reedPts, suaedaPts) takes the points instead of the AI cards
  const Q = new URLSearchParams(location.search);
  const B = (import.meta.env?.BASE_URL || './') + 'tex/city/';
  const root = new THREE.Group();
  root.name = 'yctex-details';
  scene.add(root);

  const stats = { manholes: 0, reeds: 0, suaeda: 0, groundDecals: 0, nightHalos: 0 };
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
    const cg = new THREE.CircleGeometry(0.38, 20);
    const uv = cg.attributes.uv;
    for (let i = 0; i < uv.count; i++) {
      uv.setXY(i, 0.625 + uv.getX(i) * 0.245, 0.565 + uv.getY(i) * 0.305);
    }
    cg.rotateX(-Math.PI * 0.5);
    const mhMat = new THREE.MeshStandardMaterial({
      roughness: 0.62,
      metalness: 0.52,
      polygonOffset: true,
      polygonOffsetFactor: -3,
      polygonOffsetUnits: -3,
    });
    const mhIm = addInstanced(root, cg, mhMat, mhPts, { castShadow: false, receiveShadow: true });
    let mhLoaded = false;
    const ensureManholeTex = () => {
      if (mhLoaded) return;
      mhLoaded = true;
      const mhTex = loader.load(B + 'yuncheng_asphalt_road_markings_manhole_1024_ai.webp', () => {
        mhMat.needsUpdate = true;
        if (mhIm) mhIm.visible = true;
      });
      mhTex.colorSpace = THREE.SRGBColorSpace;
      mhTex.anisotropy = 8;
      mhMat.map = mhTex;
      mhMat.needsUpdate = true;
    };
    const coldOpt = Q.get('coldopt') !== '0';
    const initDist = camera?.position ? Math.hypot(camera.position.x, camera.position.z) : 999;
    if (!coldOpt || initDist >= 85) {
      ensureManholeTex();
    } else {
      if (mhIm) mhIm.visible = false;
      const iv = setInterval(() => {
        if (mhLoaded) { clearInterval(iv); return; }
        if (camera?.position && Math.hypot(camera.position.x, camera.position.z) >= 85) {
          clearInterval(iv);
          ensureManholeTex();
        }
      }, 500);
    }
    stats.manholes = mhPts.length;
  }

  // 2) 盐湖芦苇 / 碱蓬（v2 原生 RGBA，仅盐湖场景开启；接入 8C 3D 植物时跳过防重影）
  if (Q.get('sl') !== '0' && !skipWetlandVeg && wetlandVeg) {   // veg-integrate (?veg2): same points → saltmarsh.js
    let seed = 42;
    const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    const reedPts = [], suaedaPts = [];
    for (let k = 0; k < 64; k++) { const ang = rnd() * Math.PI * 2, dist = 42 + rnd() * 26; reedPts.push([1953.2 + Math.cos(ang) * dist, -43.9, 2561.2 + Math.sin(ang) * dist, rnd() * 6.28, 0.75 + rnd() * 0.65]); }
    for (let k = 0; k < 48; k++) { const ang = rnd() * Math.PI * 2, dist = 30 + rnd() * 20; suaedaPts.push([1953.2 + Math.cos(ang) * dist, -43.95, 2561.2 + Math.sin(ang) * dist, rnd() * 6.28, 0.7 + rnd() * 0.5]); }
    wetlandVeg(reedPts, suaedaPts); stats.reeds = reedPts.length; stats.suaeda = suaedaPts.length;
  } else if (Q.get('sl') !== '0' && !skipWetlandVeg) {
    const vegTex = loader.load(B + 'zhongtiao_shrub_yanhu_reed_alpha_1024_ai.webp');
    vegTex.colorSpace = THREE.SRGBColorSpace;
    vegTex.anisotropy = 4;
    const vegMat = new THREE.MeshStandardMaterial({
      map: vegTex,
      alphaTest: 0.5,
      side: THREE.DoubleSide,
      roughness: 0.86,
      metalness: 0.0,
    });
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

  // 3) 运城街区与主干道 2x2 原生 RGBA 地面贴花（回纹井盖 / 路面龟裂 / 秋季落叶 / 路缘排水箅子）
  const gDecMat = new THREE.MeshStandardMaterial({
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
  const gDecMeshes = [
    addInstanced(root, makeGroundQuadUV(0.02, 0.52, 0.48, 0.98, 0.95, 0.95), gDecMat, gManholePts, { receiveShadow: true, renderOrder: 3 }),
    addInstanced(root, makeGroundQuadUV(0.52, 0.52, 0.98, 0.98, 2.6, 2.6), gDecMat, crackPts, { receiveShadow: true, renderOrder: 3 }),
    addInstanced(root, makeGroundQuadUV(0.02, 0.02, 0.48, 0.48, 2.4, 2.4), gDecMat, leafPts, { receiveShadow: true, renderOrder: 4 }),
    addInstanced(root, makeGroundQuadUV(0.52, 0.02, 0.98, 0.48, 1.15, 0.78), gDecMat, gratePts, { receiveShadow: true, renderOrder: 3 }),
  ].filter(Boolean);
  stats.groundDecals = gManholePts.length + crackPts.length + leafPts.length + gratePts.length;
  let gDecLoaded = false;
  const ensureGroundDecals = () => {
    if (gDecLoaded) return;
    gDecLoaded = true;
    const gDecTex = loader.load(B + 'yuncheng_ground_decals_alpha_1024_ai.webp', () => {
      gDecMat.needsUpdate = true;
      for (const im of gDecMeshes) im.visible = true;
    });
    gDecTex.colorSpace = THREE.SRGBColorSpace;
    gDecTex.anisotropy = 8;
    gDecMat.map = gDecTex;
    gDecMat.needsUpdate = true;
  };
  const coldOptDec = Q.get('coldopt') !== '0';
  const initDistDec = camera?.position ? Math.hypot(camera.position.x, camera.position.z) : 999;
  if (!coldOptDec || initDistDec >= 65) {
    ensureGroundDecals();
  } else {
    for (const im of gDecMeshes) im.visible = false;
    const ivDec = setInterval(() => {
      if (gDecLoaded) { clearInterval(ivDec); return; }
      if (camera?.position && Math.hypot(camera.position.x, camera.position.z) >= 65) {
        clearInterval(ivDec);
        ensureGroundDecals();
      }
    }, 500);
  }

  // 4) 夜间暖黄路灯光晕（仅夜间显现，白天零额外绘制；已剔除 2D 夜景窗户贴纸）
  const nightGroup = new THREE.Group();
  nightGroup.name = 'yctex-night-vfx';
  nightGroup.visible = false;
  root.add(nightGroup);
  stats.nightHalos = 0;

function makeWarmHaloTex() {
  if (typeof document === 'undefined') return null;
  const sz = 64;
  const cv = document.createElement('canvas');
  cv.width = sz;
  cv.height = sz;
  const g = cv.getContext('2d');
  const grad = g.createRadialGradient(sz * 0.5, sz * 0.5, 0, sz * 0.5, sz * 0.5, sz * 0.5);
  grad.addColorStop(0.0, 'rgba(255, 220, 145, 1.0)');
  grad.addColorStop(0.38, 'rgba(255, 190, 90, 0.45)');
  grad.addColorStop(1.0, 'rgba(255, 160, 60, 0.0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, sz, sz);
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  t.needsUpdate = true;
  return t;
}

  if (Array.isArray(roads)) {
    let vfxLoaded = false;
    const haloMat = new THREE.MeshBasicMaterial({
      transparent: true,
      opacity: 0.72,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const ensureVfxTex = () => {
      if (vfxLoaded) return;
      vfxLoaded = true;
      const vfxTex = makeWarmHaloTex();
      if (vfxTex) {
        haloMat.map = vfxTex;
        haloMat.needsUpdate = true;
      }
    };
    const haloPts = [];
    // PR #128: detached 3.2 m mid-air halo orbs floated over roads without poles; gate behind ?ychalo=1
    const allowYctexHalo = typeof location !== 'undefined' && new URLSearchParams(location.search).get('ychalo') === '1';
    let hIdx = 0;
    if (allowYctexHalo) for (const r of roads) {
      if (!r.p || r.p.length < 2 || !['primary', 'secondary'].includes(r.c)) continue;
      const off = ((r.pw ?? r.w) || 12) * 0.5 + 0.8;
      let acc = 0, nextS = 32;
      for (let i = 1; i < r.p.length && haloPts.length < 140; i++) {
        const [ax, az] = r.p[i - 1], [bx, bz] = r.p[i];
        const L = Math.hypot(bx - ax, bz - az) || 1;
        const tx = (bx - ax) / L, tz = (bz - az) / L;
        const rx = -tz, rz = tx;
        while (nextS <= acc + L && haloPts.length < 140) {
          const u = nextS - acc, side = (hIdx++ % 2 === 0 ? 1 : -1);
          const hx = ax + tx * u + rx * off * side;
          const hz = az + tz * u + rz * off * side;
          if (!badSpot(hx, hz, 0.8, false)) {
            haloPts.push([hx, sampleY(hx, hz) + 6.2, hz, (hIdx * 0.9) % 6.28, 1]);
          }
          nextS += 64;
        }
        acc += L;
      }
    }
    if (haloPts.length) {
      addInstanced(nightGroup, makeCrossedCard(0, 0, 1, 1, 3.2, 3.2), haloMat, haloPts, { renderOrder: 7 });
      stats.nightHalos = haloPts.length;
    }
    nightGroup.userData.ensureVfxTex = ensureVfxTex;
  }

  const updateNight = () => {
    const k = window.__yhNight || 0;
    nightGroup.visible = k > 0.02;
    if (nightGroup.visible) {
      nightGroup.userData.ensureVfxTex?.();
      nightGroup.traverse(o => { if (o.material) o.material.opacity = Math.min(0.92, k * 0.95); });
    }
  };
  window.__ycNightTick = updateNight;
  setInterval(updateNight, 500);

  window.__ycTexStats = stats;
  return { root, stats };
}
