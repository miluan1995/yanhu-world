// Amap real Yuncheng N0 storefront 3D signboards & junction posts (optimized streaming)
import * as THREE from 'three';

const PALETTES = {
  food: { bg: '#9e1c20', border: '#e8c26a', fg: '#fff8e7' },
  med:  { bg: '#157347', border: '#c7f0d8', fg: '#ffffff' },
  blue: { bg: '#1d4f8c', border: '#bcd7f7', fg: '#ffffff' },
  shop: { bg: '#c2410c', border: '#fde68a', fg: '#fffbeb' },
  dark: { bg: '#262930', border: '#d4af37', fg: '#f8e7b5' },
};

const texCache = new Map();

function makeSignTexture(name, styleKey) {
  const key = `${styleKey}|${name}`;
  if (texCache.has(key)) return texCache.get(key);
  const pal = PALETTES[styleKey] || PALETTES.dark;
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 64;
  const g = c.getContext('2d');
  g.fillStyle = pal.bg;
  g.fillRect(0, 0, c.width, c.height);
  g.strokeStyle = pal.border;
  g.lineWidth = 3;
  g.strokeRect(3, 3, c.width - 6, c.height - 6);

  const label = (name || '').slice(0, 14);
  const fs = label.length <= 5 ? 30 : label.length <= 8 ? 24 : label.length <= 11 ? 19 : 16;
  g.font = `700 ${fs}px "PingFang SC","Microsoft YaHei","Noto Sans SC",sans-serif`;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillStyle = 'rgba(0,0,0,0.35)';
  g.fillText(label, c.width / 2 + 1, c.height / 2 + 2);
  g.fillStyle = pal.fg;
  g.fillText(label, c.width / 2, c.height / 2);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 2;
  texCache.set(key, tex);
  return tex;
}

function makeJunctionTexture(rawName) {
  const key = 'junc|' + rawName;
  if (texCache.has(key)) return texCache.get(key);
  const clean = (rawName || '').replace(/交叉口$/, '').replace(/路口$/, '');
  const parts = clean.split('与').map((t) => t.trim()).filter(Boolean);
  const line1 = (parts[0] || clean).slice(0, 9);
  const line2 = (parts[1] || '运城盐湖').slice(0, 9);

  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 128;
  const g = c.getContext('2d');
  g.fillStyle = '#0055a5';
  g.fillRect(0, 0, c.width, c.height);
  g.strokeStyle = '#ffffff';
  g.lineWidth = 4;
  g.strokeRect(5, 5, c.width - 10, c.height - 10);
  g.fillStyle = 'rgba(255,255,255,0.75)';
  g.fillRect(14, 63, c.width - 28, 2);

  g.fillStyle = '#ffffff';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.font = '700 24px "PingFang SC","Microsoft YaHei","Noto Sans SC",sans-serif';
  g.fillText(`←  ${line1}`, c.width / 2, 36);
  g.font = '700 22px "PingFang SC","Microsoft YaHei","Noto Sans SC",sans-serif';
  g.fillText(`${line2}  →`, c.width / 2, 94);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 2;
  texCache.set(key, tex);
  return tex;
}

export async function init(scene, { base = './data/', heightAt, camera, lighting } = {}) {
  let items = [];
  try {
    const resp = await fetch(`${base}amap_storefronts.json`);
    if (resp.ok) {
      const json = await resp.json();
      items = (json.items || []).filter((it) => it.bldg_id);
    }
  } catch (e) {
    console.warn('storefronts: amap_storefronts.json load failed', e);
    return null;
  }
  if (!items.length) return null;

  const root = new THREE.Group();
  root.name = 'amap_storefronts';
  scene.add(root);

  // Shared unit geometries — zero per-sign geometry allocation/disposal, zero 6-material arrays
  const SHARED_BOX = new THREE.BoxGeometry(1, 1, 1);
  const SHARED_PLANE = new THREE.PlaneGeometry(1, 1);
  const SHARED_POLE = new THREE.CylinderGeometry(0.045, 0.045, 3.3, 8);
  const frameMat = new THREE.MeshStandardMaterial({ color: 0x2a2d34, roughness: 0.65, metalness: 0.35 });
  const poleMat = new THREE.MeshStandardMaterial({ color: 0x9aa3ad, roughness: 0.45, metalness: 0.65 });

  const active = new Map();
  const RADIUS = 160;
  const R2 = RADIUS * RADIUS;
  let lastX = 1e9, lastZ = 1e9;

  function makeBoard(it) {
    const w = Math.max(2.4, Math.min(6.0, it.w || 4.0));
    const h = 1.05;
    const d = 0.16;
    const grp = new THREE.Group();
    const groundY = typeof it.y === 'number' ? it.y : (typeof heightAt === 'function' ? heightAt(it.x, it.z) : 0);
    grp.position.set(it.x, groundY + 3.45, it.z);
    grp.rotation.y = Math.PI - ((it.face_deg || 0) * Math.PI) / 180;

    const back = new THREE.Mesh(SHARED_BOX, frameMat);
    back.scale.set(w, h, d);
    back.castShadow = false;
    back.receiveShadow = true;
    grp.add(back);

    const tex = makeSignTexture(it.name, it.style);
    const faceMat = new THREE.MeshStandardMaterial({
      map: tex,
      emissiveMap: tex,
      emissive: new THREE.Color(0xffffff),
      emissiveIntensity: 0.12,
      roughness: 0.42,
      metalness: 0.05,
    });
    const face = new THREE.Mesh(SHARED_PLANE, faceMat);
    face.scale.set(w, h, 1);
    face.position.z = d * 0.5 + 0.01;
    grp.add(face);
    grp.userData.faceMat = faceMat;
    return grp;
  }

  function update(px, pz) {
    if ((px - lastX) ** 2 + (pz - lastZ) ** 2 < 400) return;
    lastX = px; lastZ = pz;
    const keep = new Set();
    for (const it of items) {
      const d2 = (it.x - px) ** 2 + (it.z - pz) ** 2;
      if (d2 <= R2) {
        keep.add(it.id);
        if (!active.has(it.id)) {
          const m = makeBoard(it);
          root.add(m);
          active.set(it.id, m);
        }
      }
    }
    for (const [id, grp] of active) {
      if (!keep.has(id)) {
        root.remove(grp);
        grp.userData.faceMat?.dispose();
        active.delete(id);
      }
    }
  }

  const cx = camera?.position?.x || 0;
  const cz = camera?.position?.z || 0;
  update(cx, cz);

  if (lighting?.onUpdate) {
    lighting.onUpdate((st) => {
      const em = st?.sunElev < 0.08 ? 0.55 : 0.10;
      for (const m of active.values()) {
        if (m.userData.faceMat) m.userData.faceMat.emissiveIntensity = em;
      }
    });
  }

  let junctions = [];
  try {
    const rj = await fetch(`${base}amap_roads_infra.json`);
    if (rj.ok) {
      const jd = await rj.json();
      junctions = (jd.junctions || []).filter((j) => j.name && j.name.includes('与'));
    }
  } catch {}

  const jActive = new Map();
  let jLastX = 1e9, jLastZ = 1e9;
  const JR2 = 150 * 150;

  function makeJunctionPost(j) {
    const grp = new THREE.Group();
    const gy = typeof heightAt === 'function' ? heightAt(j.x, j.z) : 0;
    grp.position.set(j.x + 6.5, gy, j.z - 6.5);
    const pole = new THREE.Mesh(SHARED_POLE, poleMat);
    pole.position.y = 1.65;
    grp.add(pole);

    const tex = makeJunctionTexture(j.name);
    const faceMat = new THREE.MeshStandardMaterial({
      map: tex,
      emissiveMap: tex,
      emissive: new THREE.Color(0xdbeafe),
      emissiveIntensity: 0.08,
      roughness: 0.35,
      metalness: 0.05,
      side: THREE.DoubleSide,
    });
    const panel = new THREE.Mesh(SHARED_PLANE, faceMat);
    panel.scale.set(1.45, 0.72, 1);
    panel.position.y = 2.85;
    grp.add(panel);
    grp.userData.faceMat = faceMat;
    return grp;
  }

  function updateAll(px, pz) {
    update(px, pz);
    if (!junctions.length || (px - jLastX) ** 2 + (pz - jLastZ) ** 2 < 400) return;
    jLastX = px; jLastZ = pz;
    const keep = new Set();
    for (const j of junctions) {
      if ((j.x - px) ** 2 + (j.z - pz) ** 2 <= JR2) {
        keep.add(j.id);
        if (!jActive.has(j.id)) {
          const g = makeJunctionPost(j);
          root.add(g);
          jActive.set(j.id, g);
        }
      }
    }
    for (const [id, grp] of jActive) {
      if (!keep.has(id)) {
        root.remove(grp);
        grp.userData.faceMat?.dispose();
        jActive.delete(id);
      }
    }
  }
  updateAll(cx, cz);

  return { root, count: items.length, junctionCount: junctions.length, update: updateAll };
}
