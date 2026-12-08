// modules/yctex.js — 运城高清正交贴图景物挂载 (?yctex=1 启用，默认关)
// 1. 干道铸铁井盖贴花 (InstancedMesh, 1 draw call)
// 2. 盐湖芦苇穗 / 碱蓬 & 城区道路灌木 3D 交叉插片 (RGBA 去白边图集)
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

function loadImage(url) {
  return new Promise((res) => {
    const im = new Image();
    im.onload = () => res(im);
    im.onerror = () => res(null);
    im.src = url;
  });
}

function makeCrossedCard(u0, v0, u1, v1, w = 1.1, h = 1.2) {
  const planes = [];
  for (let k = 0; k < 2; k++) {
    const g = new THREE.PlaneGeometry(w, h);
    g.translate(0, h * 0.48, 0);
    g.rotateY(k * Math.PI * 0.5);
    const uv = g.attributes.uv;
    for (let i = 0; i < uv.count; i++) {
      uv.setXY(i, u0 + uv.getX(i) * (u1 - u0), v0 + uv.getY(i) * (v1 - v0));
    }
    planes.push(g.toNonIndexed());
  }
  const merged = mergeGeometries(planes);
  merged.computeVertexNormals();
  return merged;
}

export async function init(scene, { roads, heightAt } = {}) {
  const Q = new URLSearchParams(location.search);
  const B = (import.meta.env?.BASE_URL || './') + 'tex/city/';
  const root = new THREE.Group();
  root.name = 'yctex-details';
  scene.add(root);

  const stats = { manholes: 0, reeds: 0, shrubs: 0 };

  // 1. 铸铁井盖 InstancedMesh (主干/次干/支路右侧内缘 1.1 m，每 42 m 一枚) 【估】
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
          mhPts.push([x, y + 0.068, z, Math.atan2(tx, tz)]);
          nextS += 42;
        }
        acc += L;
      }
    }
  }

  if (mhPts.length) {
    const mhTex = new THREE.TextureLoader().load(B + 'yuncheng_asphalt_road_markings_manhole_1024_ai.png');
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
    const im = new THREE.InstancedMesh(cg, mhMat, mhPts.length);
    const M = new THREE.Matrix4(), q = new THREE.Quaternion(), Y = new THREE.Vector3(0, 1, 0), p = new THREE.Vector3(), s = new THREE.Vector3(1, 1, 1);
    mhPts.forEach(([x, y, z, yaw], i) => {
      q.setFromAxisAngle(Y, yaw);
      M.compose(p.set(x, y, z), q, s);
      im.setMatrixAt(i, M);
    });
    im.receiveShadow = true;
    root.add(im);
    stats.manholes = mhPts.length;
  }

  // 2. 中条山灌木 / 盐湖芦苇穗 / 碱蓬 3D 交叉插片 (RGBA 去白边)
  const vegIm = await loadImage(B + 'zhongtiao_shrub_yanhu_reed_alpha_1024_ai.png');
  if (vegIm) {
    const cv = document.createElement('canvas');
    cv.width = 1024; cv.height = 1024;
    const ctx = cv.getContext('2d', { willReadFrequently: true });
    ctx.drawImage(vegIm, 0, 0, 1024, 1024);
    const id = ctx.getImageData(0, 0, 1024, 1024);
    const d = id.data;
    for (let i = 0; i < d.length; i += 4) {
      if (d[i] > 234 && d[i + 1] > 234 && d[i + 2] > 234) {
        d[i + 3] = 0;
      } else if (d[i] > 210 && d[i + 1] > 210 && d[i + 2] > 210) {
        d[i + 3] = Math.min(d[i + 3], 120);
      }
    }
    ctx.putImageData(id, 0, 0);
    const vegTex = new THREE.CanvasTexture(cv);
    vegTex.colorSpace = THREE.SRGBColorSpace;
    vegTex.anisotropy = 4;

    const vegMat = new THREE.MeshStandardMaterial({
      map: vegTex,
      alphaTest: 0.42,
      side: THREE.DoubleSide,
      roughness: 0.88,
      metalness: 0.0,
    });

    // 盐湖芦苇穗与碱蓬 (仅 ?sl=1 时，在盐湖堤岸边散布) 【估】
    if (Q.get('sl') === '1') {
      const reedPts = [];
      let seed = 42;
      const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
      for (let k = 0; k < 64; k++) {
        const ang = rnd() * Math.PI * 2;
        const dist = 42 + rnd() * 24;
        const rx = 1953.2 + Math.cos(ang) * dist;
        const rz = 2561.2 + Math.sin(ang) * dist;
        reedPts.push([rx, -43.9, rz, rnd() * 6.28, 0.75 + rnd() * 0.65]);
      }
      const reedGeo = makeCrossedCard(0.02, 0.02, 0.48, 0.48, 1.15, 1.45);
      const rim = new THREE.InstancedMesh(reedGeo, vegMat, reedPts.length);
      const M = new THREE.Matrix4(), q = new THREE.Quaternion(), Y = new THREE.Vector3(0, 1, 0), p = new THREE.Vector3(), s = new THREE.Vector3();
      reedPts.forEach(([x, y, z, yaw, sc], i) => {
        q.setFromAxisAngle(Y, yaw);
        M.compose(p.set(x, y, z), q, s.set(sc, sc, sc));
        rim.setMatrixAt(i, M);
      });
      rim.castShadow = true;
      rim.receiveShadow = true;
      root.add(rim);
      stats.reeds = reedPts.length;
    }

    // 城区主干道外侧绿化灌木插片（避开道路交叉口 18 m 范围） 【估】
    const shrubPts = [];
    if (Array.isArray(roads)) {
      const roadEnds = [];
      for (const r of roads) {
        if (!r.p || r.p.length < 2) continue;
        roadEnds.push(r.p[0], r.p[r.p.length - 1]);
      }
      const nearJunction = (qx, qz) => roadEnds.some(([ex, ez]) => (ex - qx) ** 2 + (ez - qz) ** 2 < 18 * 18);
      let idxS = 0;
      for (const r of roads) {
        if (!['primary', 'secondary'].includes(r.c) || !r.p || r.p.length < 2) continue;
        let acc = 0, nextS = 25;
        const off = Math.max(4.5, ((r.pw ?? r.w) || 12) * 0.5 + (r.sw || 3.2) + 0.6);
        for (let i = 1; i < r.p.length && shrubPts.length < 96; i++) {
          const [ax, az] = r.p[i - 1], [bx, bz] = r.p[i];
          const L = Math.hypot(bx - ax, bz - az) || 1;
          const tx = (bx - ax) / L, tz = (bz - az) / L;
          const rx = -tz, rz = tx;
          while (nextS <= acc + L && shrubPts.length < 96) {
            const u = nextS - acc, side = (idxS++ % 2 === 0 ? 1 : -1);
            const sx = ax + tx * u + rx * off * side;
            const sz = az + tz * u + rz * off * side;
            if (!nearJunction(sx, sz)) {
              const sy = typeof heightAt === 'function' ? heightAt(sx, sz) : 0;
              shrubPts.push([sx, sy, sz, (idxS * 1.7) % 6.28, 0.8 + (idxS % 4) * 0.14]);
            }
            nextS += 55;
          }
          acc += L;
        }
      }
    }
    if (shrubPts.length) {
      const shGeo = makeCrossedCard(0.02, 0.52, 0.48, 0.98, 1.35, 1.1);
      const sim = new THREE.InstancedMesh(shGeo, vegMat, shrubPts.length);
      const M = new THREE.Matrix4(), q = new THREE.Quaternion(), Y = new THREE.Vector3(0, 1, 0), p = new THREE.Vector3(), s = new THREE.Vector3();
      shrubPts.forEach(([x, y, z, yaw, sc], i) => {
        q.setFromAxisAngle(Y, yaw);
        M.compose(p.set(x, y, z), q, s.set(sc, sc, sc));
        sim.setMatrixAt(i, M);
      });
      sim.castShadow = true;
      sim.receiveShadow = true;
      root.add(sim);
      stats.shrubs = shrubPts.length;
    }
  }

  window.__ycTexStats = stats;
  return { root, stats };
}
