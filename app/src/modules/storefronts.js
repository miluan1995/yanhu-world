// Amap real Yuncheng N0 storefront 3D signboards & junction posts + 9D Yuncheng 200 local shop sign styles
import * as THREE from 'three';
import { fetchJSONCached } from '../core/json_cache.js';

const PALETTES = {
  food: { bg: '#9e1c20', border: '#e8c26a', fg: '#fff8e7' },
  med:  { bg: '#157347', border: '#c7f0d8', fg: '#ffffff' },
  blue: { bg: '#1d4f8c', border: '#bcd7f7', fg: '#ffffff' },
  shop: { bg: '#c2410c', border: '#fde68a', fg: '#fffbeb' },
  dark: { bg: '#262930', border: '#d4af37', fg: '#f8e7b5' },
};

const texCache = new Map();

// 盬街 centreline = OSM way/296015829 as baked in data/roads.json (a test keeps the two in step).
export const GUJIE_LINE = [[-98.9, -280.8], [0.7, 3.8], [10.0, 30.3], [167.8, 432.4]];
const GUJIE_HALF_WIDTH = 40;   // shop POIs within this distance of the centreline front the street 【估】

function distToLine(x, z, line) {
  let best = Infinity;
  for (let i = 0; i + 1 < line.length; i++) {
    const [ax, az] = line[i], [bx, bz] = line[i + 1];
    const dx = bx - ax, dz = bz - az;
    const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz)));
    best = Math.min(best, Math.hypot(x - ax - t * dx, z - az - t * dz));
  }
  return best;
}

export function classifyCorridor(x, z) {
  if (distToLine(x, z, GUJIE_LINE) <= GUJIE_HALF_WIDTH) return 'gujie_antique';
  if (Math.hypot(x - 1050, z - 450) < 420 || Math.hypot(x - 1500, z + 1600) < 420 || z > 350) return 'school_street';
  if (Math.abs(z + 420) < 260) return 'hongqi_oldtown';
  if (Math.abs(x + 60) < 220) return 'jiefang_commercial';
  return 'community_ground';
}

function hashStr(s) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function pickCorridorSign(x, z, rawName, byCorridor, seed = 0) {
  const corridor = classifyCorridor(x, z);
  const pool = (byCorridor && byCorridor[corridor]) || [];
  const trimmed = String(rawName || '').trim();
  const h = hashStr(`${seed}|${trimmed}|${Math.round(x)}|${Math.round(z)}`);
  const chosen = pool.length ? pool[h % pool.length] : null;
  const needsReplace = !trimmed || trimmed.length < 3 || /[（(][^）)]*$/.test(trimmed) || /^(商铺|便利店|餐饮|店铺|门店)$/.test(trimmed);
  return {
    corridor,
    name: needsReplace && chosen ? chosen.main_text : trimmed || (chosen ? chosen.main_text : '运城老字号'),
    subText: chosen ? chosen.sub_text : '',
    bgHex: chosen ? chosen.bg_hex : null,
    fgHex: chosen ? chosen.text_hex : null,
  };
}

function makeSignTexture(name, styleKey, spec = null, wide = false) {
  const bg = spec?.bgHex || (PALETTES[styleKey] || PALETTES.dark).bg;
  const fg = spec?.fgHex || (PALETTES[styleKey] || PALETTES.dark).fg;
  const border = spec?.bgHex ? spec.fgHex || '#e8c26a' : (PALETTES[styleKey] || PALETTES.dark).border;
  const sub = wide && spec?.subText ? String(spec.subText).slice(0, 16) : '';
  const key = `${bg}|${fg}|${name}|${sub}`;
  if (texCache.has(key)) return texCache.get(key);

  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 64;
  const g = c.getContext('2d');
  g.fillStyle = bg;
  g.fillRect(0, 0, c.width, c.height);
  g.strokeStyle = border;
  g.lineWidth = 2.5;
  g.strokeRect(3, 3, c.width - 6, c.height - 6);

  const label = (name || '').slice(0, 13);
  const fs = label.length <= 5 ? 26 : label.length <= 8 ? 22 : label.length <= 11 ? 18 : 15;
  g.font = `700 ${fs}px "PingFang SC","Microsoft YaHei","Noto Sans SC",sans-serif`;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  const mainY = sub ? 22 : 32;
  g.fillStyle = 'rgba(0,0,0,0.35)';
  g.fillText(label, c.width / 2 + 1, mainY + 2);
  g.fillStyle = fg;
  g.fillText(label, c.width / 2, mainY);

  if (sub) {
    g.font = '500 11px "PingFang SC","Microsoft YaHei","Noto Sans SC",sans-serif';
    g.globalAlpha = 0.88;
    g.fillText(sub, c.width / 2, 47, c.width - 20);
    g.globalAlpha = 1;
  }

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

export function dedupeJunctions(rawJunctions, minDist = 60) {
  const kept = [];
  const seenNames = new Set();
  const minD2 = minDist * minDist;
  for (const j of rawJunctions || []) {
    if (!j || !j.name || !j.name.includes('与') || !Number.isFinite(j.x) || !Number.isFinite(j.z)) continue;
    const norm = j.name.replace(/交叉口$/, '').replace(/路口$/, '').trim();
    if (seenNames.has(norm)) continue;
    if (kept.some((k) => (k.x - j.x) ** 2 + (k.z - j.z) ** 2 < minD2)) continue;
    seenNames.add(norm);
    kept.push(j);
  }
  return kept;
}

export async function init(scene, { base = './data/', heightAt, camera, lighting, skip } = {}) {
  let items = [];
  try {
    const resp = await fetch(`${base}amap_storefronts.json`);
    if (resp.ok) {
      const json = await resp.json();
      items = (json.items || []).filter((it) => it.bldg_id && !skip?.(it));
    }
  } catch (e) {
    console.warn('storefronts: amap_storefronts.json load failed', e);
    return null;
  }
  if (!items.length) return null;

  const byCorridor = {};
  try {
    const sj = await fetchJSONCached(`${base}yanhu_shop_signs_200.json`, { allowNull: true });
    if (sj) {
      for (const s of sj.signs || []) {
        if (!byCorridor[s.street_type]) byCorridor[s.street_type] = [];
        byCorridor[s.street_type].push(s);
      }
    }
  } catch {}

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

    const spec = pickCorridorSign(it.x, it.z, it.name, byCorridor, it.id || 0);
    const tex = makeSignTexture(spec.name, it.style, spec, w >= 3.2);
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
      junctions = dedupeJunctions(jd.junctions || [], 60);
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
    const nVal = typeof window !== 'undefined' ? (window.__yhNight || 0) : 0;
    const em = nVal > 0.12 ? 0.52 : 0.10;
    for (const m of active.values()) {
      if (m.userData.faceMat) m.userData.faceMat.emissiveIntensity = em;
    }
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
