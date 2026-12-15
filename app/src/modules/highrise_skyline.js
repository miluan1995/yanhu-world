// 10F Yuncheng 12-Zone Calibrated Highrise Skyline Streamer (default ON, ?hr10f=0 off)
import * as THREE from 'three';

const STREAM_IN = 3500;
const STREAM_OUT = 4500;

export function isHighrise10fEnabled(search = typeof location !== 'undefined' ? location.search : '') {
  return new URLSearchParams(search).get('hr10f') !== '0';
}

function makeTowerTextures() {
  const mk = (isEmis) => {
    const cv = document.createElement('canvas');
    cv.width = 256;
    cv.height = 256;
    const g = cv.getContext('2d');
    g.fillStyle = isEmis ? '#000000' : '#d8d6d0';
    g.fillRect(0, 0, 256, 256);

    const cols = 8;
    const rows = 8;
    const cw = 256 / cols;
    const ch = 256 / rows;
    let seed = 733;
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        seed = (seed * 16807) % 2147483647;
        const x0 = c * cw + 4;
        const y0 = r * ch + 5;
        const w = cw - 8;
        const h = ch - 11;
        if (isEmis) {
          const lit = (seed % 100) < 52;
          if (lit) {
            const warm = (seed % 5) !== 0;
            g.fillStyle = warm ? '#ffcf87' : '#d6e6ff';
            g.fillRect(x0, y0, w, h);
          }
        } else {
          const tone = 56 + (seed % 28);
          g.fillStyle = `rgb(${tone},${tone + 6},${tone + 14})`;
          g.fillRect(x0, y0, w, h);
        }
      }
    }
    const tex = new THREE.CanvasTexture(cv);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.anisotropy = 4;
    return tex;
  };
  return { map: mk(false), emissiveMap: mk(true) };
}

export async function initHighriseSkyline({
  scene,
  base = './data/',
  camera,
  lighting,
  terrainOracle,
} = {}) {
  if (!isHighrise10fEnabled()) return null;

  let towers = [];
  try {
    const resp = await fetch(`${base}highrise_skyline_10f.json`);
    if (resp.ok) {
      const json = await resp.json();
      towers = Array.isArray(json?.towers) ? json.towers : [];
    }
  } catch (e) {
    console.warn('highrise_skyline: pack load failed', e);
    return null;
  }
  if (!towers.length) return null;

  const root = new THREE.Group();
  root.name = 'HighriseSkylineRoot';
  scene.add(root);

  const BOX = new THREE.BoxGeometry(1, 1, 1);
  const { map: winMap, emissiveMap: winEmis } = makeTowerTextures();
  const matCache = new Map();
  const active = new Map();

  function getBodyMat(hex, floors) {
    const repY = Math.max(1, Math.round(floors / 4));
    const k = `${hex}|${repY}`;
    if (matCache.has(k)) return matCache.get(k);
    const m = winMap.clone();
    m.repeat.set(2, repY);
    m.needsUpdate = true;
    const em = winEmis.clone();
    em.repeat.set(2, repY);
    em.needsUpdate = true;
    const mat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(hex || '#CFCAC0'),
      map: m,
      emissive: new THREE.Color(0xffffff),
      emissiveMap: em,
      emissiveIntensity: 0,
      roughness: 0.72,
      metalness: 0.14,
    });
    matCache.set(k, mat);
    return mat;
  }

  function getTrimMat(hex) {
    const k = `trim|${hex}`;
    if (matCache.has(k)) return matCache.get(k);
    const mat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(hex || '#5B6773'),
      roughness: 0.58,
      metalness: 0.28,
    });
    matCache.set(k, mat);
    return mat;
  }

  function sampleY(x, z) {
    const y = terrainOracle?.sampleBase ? terrainOracle.sampleBase(x, z) : 0;
    return Number.isFinite(y) ? y : 0;
  }

  function buildTower(t) {
    const grp = new THREE.Group();
    grp.name = `hr10f-${t.id}`;
    const gy = sampleY(t.x, t.z);
    grp.position.set(t.x, gy, t.z);

    const trimMat = getTrimMat(t.secondary_hex);
    const bodyMat = getBodyMat(t.primary_hex, t.floors);

    const sink = 0.8;
    if (t.podium_h > 0) {
      const ph = t.podium_h + sink;
      const pod = new THREE.Mesh(BOX, trimMat);
      pod.scale.set(t.w * 1.18, ph, t.d * 1.18);
      pod.position.y = ph * 0.5 - sink;
      pod.castShadow = true;
      pod.receiveShadow = true;
      grp.add(pod);
    }

    const bodyBaseY = t.podium_h > 0 ? t.podium_h : -sink;
    const bodyH = Math.max(8, t.h - Math.max(0, t.podium_h) + (t.podium_h > 0 ? 0 : sink));
    const shaft = new THREE.Mesh(BOX, bodyMat);
    shaft.scale.set(t.w, bodyH, t.d);
    shaft.position.y = bodyBaseY + bodyH * 0.5;
    shaft.castShadow = true;
    shaft.receiveShadow = true;
    grp.add(shaft);

    const crownH = 1.4;
    const crown = new THREE.Mesh(BOX, trimMat);
    crown.scale.set(t.w * 0.94, crownH, t.d * 0.94);
    crown.position.y = t.h + crownH * 0.4;
    crown.castShadow = false;
    crown.receiveShadow = true;
    grp.add(crown);

    lighting?.register?.(grp);
    return grp;
  }

  function syncGroundY() {
    for (const rec of active.values()) {
      rec.grp.position.y = sampleY(rec.t.x, rec.t.z);
    }
  }
  terrainOracle?.registerSync?.('highrise10f', syncGroundY);

  let lastCheckAt = -1e9;
  const _camPos = new THREE.Vector3();

  function update(cam, night = 0) {
    const emI = Math.max(0, Math.min(1.15, (night || 0) * 0.85));
    for (const m of matCache.values()) {
      if (m.emissiveMap) m.emissiveIntensity = emI;
    }

    const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
    if (now - lastCheckAt < 500) return;
    lastCheckAt = now;

    const p = cam ? cam.getWorldPosition(_camPos) : _camPos.set(0, 0, 0);
    for (const t of towers) {
      const d = Math.hypot(p.x - t.x, p.z - t.z);
      const cur = active.get(t.id);
      if (d <= STREAM_IN && !cur) {
        const grp = buildTower(t);
        root.add(grp);
        active.set(t.id, { t, grp });
      } else if (d > STREAM_OUT && cur) {
        root.remove(cur.grp);
        active.delete(t.id);
      } else if (cur) {
        cur.grp.traverse((o) => {
          if (o.isMesh && o.geometry === BOX) o.castShadow = d <= 1200;
        });
      }
    }
    window.__highrise10fStats = { total: towers.length, active: active.size };
  }

  update(camera, 0);
  return { root, update, sync: syncGroundY };
}
