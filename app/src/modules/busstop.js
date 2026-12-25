// modules/busstop.js — 运城现代公交候车亭模块（几何合批 + 280m 距离流式加载）
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const ORIGIN_LON = 110.99099;
const ORIGIN_LAT = 35.01529;
const MX = 91170.963117546;
const MY = 110942.74960622833;

const wgsToWorld = (lon, lat) => [
  (lon - ORIGIN_LON) * MX,
  -(lat - ORIGIN_LAT) * MY,
];

function remapUvBand(geo, u0, u1, v0, v1) {
  const uv = geo.attributes.uv;
  if (!uv) return geo;
  for (let i = 0; i < uv.count; i++) {
    uv.setXY(i, u0 + uv.getX(i) * (u1 - u0), v0 + uv.getY(i) * (v1 - v0));
  }
  uv.needsUpdate = true;
  return geo;
}

function makePositionedGeo(geo, x, y, z) {
  const g = geo.index ? geo.toNonIndexed() : geo;
  g.translate(x, y, z);
  return g;
}

function buildShelterTemplates() {
  const cache = new Map();
  const getTemplate = (variant, totem) => {
    const key = `${variant}|${totem ? 1 : 0}`;
    if (cache.has(key)) return cache.get(key);

    const isLong = variant === 'shelter_12';
    const len = isLong ? 12.0 : 6.0;
    const depth = 1.8;
    const roofH = 2.65;
    const colW = 0.14;
    const halfL = len * 0.5;
    const backZ = -depth * 0.42;
    const frontZ = depth * 0.36;

    const metalGeos = [];
    const darkGeos = [];
    const trimMetalGeos = [];
    const trimStoneGeos = [];
    const glassGeos = [];
    const totemHeadGeos = [];

    const colXs = isLong ? [-halfL + 0.3, -1.8, 1.8, halfL - 0.3] : [-halfL + 0.3, 0, halfL - 0.3];
    for (const cx of colXs) {
      metalGeos.push(makePositionedGeo(new THREE.BoxGeometry(colW, roofH, colW), cx, roofH * 0.5, backZ));
      metalGeos.push(makePositionedGeo(new THREE.BoxGeometry(colW * 0.85, 0.11, depth + 0.2), cx, roofH - 0.08, 0.04));
    }

    const roofGeo = remapUvBand(new THREE.BoxGeometry(len + 0.4, 0.12, depth + 0.35), 0.05, 0.95, 0.78, 0.96);
    trimMetalGeos.push(makePositionedGeo(roofGeo, 0, roofH + 0.06, 0.08));

    const glassW = isLong ? len - 2.9 : len - 2.3;
    const glassX = isLong ? -1.1 : -0.85;
    glassGeos.push(makePositionedGeo(new THREE.BoxGeometry(glassW, 1.92, 0.03), glassX, 1.32, backZ + 0.06));

    const lbW = 1.65;
    const lbH = 2.08;
    const lbX = halfL - 1.15;
    darkGeos.push(makePositionedGeo(new THREE.BoxGeometry(lbW + 0.14, lbH + 0.14, 0.22), lbX, 1.24, backZ + 0.08));

    const benchW = isLong ? 4.4 : 2.6;
    const benchGeo = remapUvBand(new THREE.BoxGeometry(benchW, 0.06, 0.42), 0.08, 0.92, 0.13, 0.27);
    trimMetalGeos.push(makePositionedGeo(benchGeo, glassX, 0.46, backZ + 0.34));
    for (const lx of [-benchW * 0.4, 0, benchW * 0.4]) {
      darkGeos.push(makePositionedGeo(new THREE.BoxGeometry(0.06, 0.44, 0.34), glassX + lx, 0.22, backZ + 0.34));
    }

    const kerbGeo = remapUvBand(new THREE.BoxGeometry(len + 0.3, 0.14, depth + 0.2), 0.05, 0.95, 0.02, 0.11);
    trimStoneGeos.push(makePositionedGeo(kerbGeo, 0, 0.07, 0.02));

    if (totem) {
      const tx = -halfL - 0.65;
      metalGeos.push(makePositionedGeo(new THREE.CylinderGeometry(0.055, 0.065, 2.4, 8), tx, 1.2, frontZ * 0.6));
      darkGeos.push(makePositionedGeo(new THREE.BoxGeometry(0.62, 0.92, 0.08), tx, 1.85, frontZ * 0.6));
      totemHeadGeos.push(makePositionedGeo(new THREE.BoxGeometry(0.66, 0.22, 0.1), tx, 2.38, frontZ * 0.6));
    }

    const faceF = makePositionedGeo(new THREE.PlaneGeometry(lbW, lbH), lbX, 1.24, backZ + 0.195);
    const faceBGeo = new THREE.PlaneGeometry(lbW, lbH);
    faceBGeo.rotateY(Math.PI);
    const faceB = makePositionedGeo(faceBGeo, lbX, 1.24, backZ - 0.035);

    const tpl = {
      metal: mergeGeometries(metalGeos),
      darkFrame: mergeGeometries(darkGeos),
      trimMetal: mergeGeometries(trimMetalGeos),
      trimStone: mergeGeometries(trimStoneGeos),
      glass: mergeGeometries(glassGeos),
      totemHead: totemHeadGeos.length ? mergeGeometries(totemHeadGeos) : null,
      lbFaces: mergeGeometries([faceF, faceB]),
    };
    for (const arr of [metalGeos, darkGeos, trimMetalGeos, trimStoneGeos, glassGeos, totemHeadGeos]) {
      arr.forEach((g) => g.dispose());
    }
    faceF.dispose();
    faceB.dispose();
    cache.set(key, tpl);
    return tpl;
  };
  return getTemplate;
}

function makeLightboxTexture(name = '运城公交', lines = null) {
  const cv = document.createElement('canvas');
  cv.width = 256;
  cv.height = 128;
  const g = cv.getContext('2d');
  g.fillStyle = '#d1dde8';
  g.fillRect(0, 0, 256, 128);
  g.fillStyle = '#1d4f8c';
  g.fillRect(0, 0, 256, 28);
  g.fillStyle = '#ffffff';
  g.font = 'bold 13px sans-serif';
  g.fillText(`运城公交 · ${(name || '').slice(0, 10)}`, 10, 19);
  g.fillStyle = '#2d3748';
  g.font = '10px sans-serif';
  const lineStr = Array.isArray(lines) && lines.length
    ? ('途经：' + lines.slice(0, 5).join(' · ') + (lines.length > 5 ? ' 等' : ''))
    : '环盐湖公交专线 | 06:30-21:00';
  g.fillText(lineStr, 10, 48);
  g.strokeStyle = '#2b6cb0';
  g.lineWidth = 2;
  g.beginPath();
  g.moveTo(18, 80);
  g.lineTo(238, 80);
  g.stroke();
  for (let i = 0; i < 6; i++) {
    const sx = 28 + i * 40;
    g.fillStyle = i === 2 ? '#d97706' : '#ffffff';
    g.beginPath();
    g.arc(sx, 80, 4, 0, Math.PI * 2);
    g.fill();
    g.stroke();
  }
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 2;
  return tex;
}

export async function init(scene, { heightAt, lighting, roads, base = '/data/', placement } = {}) {
  const Q = new URLSearchParams(location.search);
  const root = new THREE.Group();
  root.name = 'bus-stops';
  scene.add(root);

  const texUrl = `${import.meta.env.BASE_URL}tex/city/yuncheng_bus_shelter_trim_1024_ai.webp`;
  const trimTex = new THREE.TextureLoader().load(texUrl, undefined, undefined, () => {
    console.warn('busstop: trim texture failed, fallback to base PBR colors');
  });
  trimTex.colorSpace = THREE.SRGBColorSpace;
  trimTex.wrapS = trimTex.wrapT = THREE.RepeatWrapping;
  trimTex.anisotropy = 4;

  const mats = {
    metal: new THREE.MeshStandardMaterial({ color: 0x3b4046, roughness: 0.38, metalness: 0.55 }),
    darkFrame: new THREE.MeshStandardMaterial({ color: 0x2a2e33, roughness: 0.45, metalness: 0.42 }),
    trimMetal: new THREE.MeshStandardMaterial({ map: trimTex, color: 0xd8dde2, roughness: 0.4, metalness: 0.48 }),
    trimStone: new THREE.MeshStandardMaterial({ map: trimTex, color: 0xc8c6c0, roughness: 0.9, metalness: 0.0 }),
    glass: new THREE.MeshStandardMaterial({ color: 0xb6ccd6, roughness: 0.12, metalness: 0.1, transparent: true, opacity: 0.32 }),
    totemHead: new THREE.MeshStandardMaterial({ color: 0x1d4f8c, roughness: 0.45, metalness: 0.15 }),
  };

  const getTemplate = buildShelterTemplates();
  const placed = [];

  const registerStop = (rec) => {
    let [x, z] = rec.lon !== undefined ? wgsToWorld(rec.lon, rec.lat) : [rec.x, rec.z];
    if (rec.kerb_offset_m && rec.kerb_bearing_deg !== undefined) {
      const br = (rec.kerb_bearing_deg * Math.PI) / 180;
      x += rec.kerb_offset_m * Math.sin(br);
      z -= rec.kerb_offset_m * Math.cos(br);
    }
    const y = typeof heightAt === 'function' ? heightAt(x, z) : 0;
    placement?.reserve?.(x, z, 6.0, 'busstop', 'busstop.js');
    placed.push({
      uid: rec.id,
      name: rec.name || rec.id,
      lines: rec.lines || null,
      x: +x.toFixed(2),
      y: +y.toFixed(2),
      z: +z.toFixed(2),
      face_deg: rec.face_deg || 0,
      variant: rec.variant || 'shelter_6',
      totem: !!rec.totem,
    });
  };

  try {
    const resp = await fetch(`${base}bus_stops_hand.json`);
    if (resp.ok) {
      const json = await resp.json();
      for (const s of (json.stops || [])) registerStop(s);
    }
  } catch (e) {
    console.warn('busstop: bus_stops_hand.json load failed', e);
  }

  if (Q.get('busamap') !== '0') {
    try {
      const respA = await fetch(`${base}bus_stops_amap.json`);
      if (respA.ok) {
        const jsonA = await respA.json();
        const loadAll = Q.get('busamap') === 'all';
        const minGap2 = 45 * 45;
        for (const st of (jsonA.stops || [])) {
          if (!loadAll && (!st.snapped || st.x < -2600 || st.x > 4200 || st.z < -3400 || st.z > 1900)) continue;
          if (placed.some((p) => (p.x - st.x) ** 2 + (p.z - st.z) ** 2 < minGap2)) continue;
          registerStop(st);
        }
      }
    } catch (e) {
      console.warn('busstop: bus_stops_amap.json load failed', e);
    }
  }

  if (Q.get('busauto') === '1' && Array.isArray(roads)) {
    let autoIdx = 0;
    const minDist2 = 120 * 120;
    const roadEnds = [];
    for (const r of roads) {
      if (!r.p || r.p.length < 2) continue;
      roadEnds.push(r.p[0], r.p[r.p.length - 1]);
    }
    const nearJunction = (qx, qz) => roadEnds.some(([ex, ez]) => (ex - qx) ** 2 + (ez - qz) ** 2 < 28 * 28);
    const tooClose = (ax, az) => placed.some((p) => (p.x - ax) ** 2 + (p.z - az) ** 2 < minDist2);
    for (const r of roads) {
      if (placed.length >= 85) break;
      const pts = r.p;
      if (!pts || pts.length < 2) continue;
      let totalL = 0;
      for (let i = 1; i < pts.length; i++) totalL += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
      if ((r.w || 0) < 10 && totalL < 350) continue;
      let acc = 0;
      let nextS = 225;
      for (let i = 1; i < pts.length && nextS < totalL - 80; i++) {
        const [ax, az] = pts[i - 1];
        const [bx, bz] = pts[i];
        const L = Math.hypot(bx - ax, bz - az) || 1;
        while (nextS <= acc + L && placed.length < 85) {
          const t = (nextS - acc) / L;
          const tx = (bx - ax) / L;
          const tz = (bz - az) / L;
          const rx = -tz;
          const rz = tx;
          const off = (r.w || 12) * 0.5 + 1.8;
          const sx = ax + tx * (nextS - acc) + rx * off;
          const sz = az + tz * (nextS - acc) + rz * off;
          if (!tooClose(sx, sz) && !nearJunction(sx, sz) && (!placement || placement.claim({ x: sx, z: sz, r: 4.5, tag: 'busstop', owner: 'busstop.js', allowCore: false, junctionClear: 28 }).ok)) {
            const faceDeg = ((Math.atan2(-rx, rz) * 180) / Math.PI + 360) % 360;
            registerStop({
              id: `bs-auto-${++autoIdx}`,
              name: r.name || '干道沿线站',
              x: sx,
              z: sz,
              face_deg: faceDeg,
              variant: 'shelter_6',
              totem: autoIdx % 2 === 0,
            });
          }
          nextS += 450;
        }
        acc += L;
      }
    }
  }

  window.__busStops = placed;

  // Stream shelters within 280m of player (typically 3-8 active instead of 135!)
  const STREAM_R2 = 280 * 280;
  const active = new Map();
  let lastX = 1e9, lastZ = 1e9, lastEm = -1;

  function mountStop(rec, em) {
    const tpl = getTemplate(rec.variant, rec.totem);
    const grp = new THREE.Group();
    grp.position.set(rec.x, rec.y, rec.z);
    grp.rotation.y = Math.PI - ((rec.face_deg || 0) * Math.PI) / 180;
    grp.userData.busStopId = rec.uid;

    const mMetal = new THREE.Mesh(tpl.metal, mats.metal);
    const mDark = new THREE.Mesh(tpl.darkFrame, mats.darkFrame);
    const mTrim = new THREE.Mesh(tpl.trimMetal, mats.trimMetal);
    mTrim.castShadow = true;
    mTrim.receiveShadow = true;
    const mStone = new THREE.Mesh(tpl.trimStone, mats.trimStone);
    mStone.receiveShadow = true;
    const mGlass = new THREE.Mesh(tpl.glass, mats.glass);
    grp.add(mMetal, mDark, mTrim, mStone, mGlass);
    if (tpl.totemHead) grp.add(new THREE.Mesh(tpl.totemHead, mats.totemHead));

    const tex = makeLightboxTexture(rec.name, rec.lines);
    const lbMat = new THREE.MeshStandardMaterial({
      map: tex,
      emissiveMap: tex,
      emissive: new THREE.Color(0xdbeafe),
      emissiveIntensity: em,
      roughness: 0.3,
    });
    const mLb = new THREE.Mesh(tpl.lbFaces, lbMat);
    grp.add(mLb);
    grp.userData.lbMat = lbMat;
    grp.userData.lbTex = tex;
    return grp;
  }

  function update(px, pz, nightW = 0) {
    const em = 0.12 + 1.25 * Math.max(0, Math.min(1, nightW));
    const moved = (px - lastX) ** 2 + (pz - lastZ) ** 2 >= 400;
    if (moved) {
      lastX = px;
      lastZ = pz;
      const keep = new Set();
      for (const rec of placed) {
        const d2 = (rec.x - px) ** 2 + (rec.z - pz) ** 2;
        if (d2 <= STREAM_R2) {
          keep.add(rec.uid);
          if (!active.has(rec.uid)) {
            const g = mountStop(rec, em);
            root.add(g);
            active.set(rec.uid, g);
          }
        }
      }
      for (const [uid, grp] of active) {
        if (!keep.has(uid)) {
          root.remove(grp);
          grp.userData.lbMat?.dispose();
          grp.userData.lbTex?.dispose();
          active.delete(uid);
        }
      }
    }
    if (Math.abs(em - lastEm) > 0.03) {
      lastEm = em;
      for (const grp of active.values()) {
        if (grp.userData.lbMat) grp.userData.lbMat.emissiveIntensity = em;
      }
    }
  }

  // Initial mount near origin
  update(0, 0, window.__yhNight || 0);

  return { root, count: placed.length, update };
}
