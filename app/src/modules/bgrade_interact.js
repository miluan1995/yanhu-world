// City-wide B-grade & Task6 PBR interactive asset streamer (?sl=1)
// Reads master_plan_pack.json v2 strictly (0 hardcoded coords; solved by 5-zone / 5-pass offline master plan)
// Streams high-detail GLBs around the player while keeping terrain slope/elevation alignment accurate:
//   - cell.g  : fu_sign_gantry_rig.glb (arterial gantries, both feet grounded outside carriageway via sampleFootprintMinY)
//   - cell.s  : fu_signal_ped_rig.glb (43s live red/green/countdown pedestrian signals)
//   - cell.bs : fu_bus_stop_yuncheng_pbr.glb (bus shelters grounded across footprint)
//   - cell.b  : fu_bin_yuncheng_pbr_clean.glb (curbside classification bins)
//   - cell.lg : fu_lamp_garden_yuncheng_pbr_clean.glb (PED / commercial garden lamps)
//   - cell.vb : veh_bus_dayun_b_grade.glb (enterable & static slope-tilted fleet)
//   - cell.vt : veh_taxi_qinev_b_grade.glb (enterable & static slope-tilted fleet)
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { fetchJSONCached, loadGLBCached } from '../core/json_cache.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { sampleFootprintMinY, computeSlopePose } from './terrain_snap.js';
import { clusterSignalIntersections, evalSignalState, buildBusRoute, stepBusVehicle, stepTaxiVehicle } from './transit_sim.js';
import { mergeGroupByMaterial } from '../core/mesh_batch.js';

export const BGRADE_DYNAMIC_KEEP = /^(SignBoard_[LR]|SignFace_(Left|Right)|Lamp_(Countdown|Red|Green)|Lens_(Top28|MidRed|BotGrn))$/;

export function isOutsideN0Bounds(x, z) {
  return !(x >= -836 && x <= 2479 && z >= -2314 && z <= 1713);
}

export function resolveClampRoads(x, z, coreRoads, outerRoads) {
  return isOutsideN0Bounds(x, z) && Array.isArray(outerRoads) && outerRoads.length ? outerRoads : coreRoads;
}

export function batchFurnitureProto(relPath, sceneRoot, { enabled = true } = {}) {
  if (!enabled || !sceneRoot || !String(relPath || '').startsWith('models/furniture/')) {
    return { skipped: true, beforeMeshes: 0, afterMeshes: 0, mergedGroups: 0 };
  }
  const stats = mergeGroupByMaterial(sceneRoot, { THREE, keepNames: BGRADE_DYNAMIC_KEEP });
  return { skipped: false, ...stats };
}

const CELL = 500;

// Shared lightweight geometry for vehicular 3-lens cantilever signal heads attached atop fu_signal_ped_rig
const _mastG = new THREE.BoxGeometry(0.11, 1.45, 0.11); _mastG.translate(0, 2.52, 0);
const _armG = new THREE.BoxGeometry(0.10, 0.10, 1.35); _armG.translate(0, 3.16, 0.62);
const VEH_SIG_GEO = {
  poleMerged: mergeGeometries([_mastG, _armG]),
  housing: new THREE.BoxGeometry(0.26, 0.72, 0.20),
  lens: new THREE.CylinderGeometry(0.085, 0.085, 0.23, 14).rotateX(Math.PI * 0.5),
};
const _SHARED_SIG_POLE_MAT = new THREE.MeshStandardMaterial({ color: 0x3b424c, roughness: 0.45, metalness: 0.65 });
const _SHARED_SIG_BOX_MAT = new THREE.MeshStandardMaterial({ color: 0x1a1e24, roughness: 0.5, metalness: 0.4 });
const _UP_AXIS = new THREE.Vector3(0, 1, 0);
const _roadGridCache = new WeakMap();

function getRoadGrid(roads) {
  let entry = _roadGridCache.get(roads);
  if (entry) return entry;
  const CELL = 80;
  const grid = new Map();
  const segs = [];
  for (const r of roads) {
    const rw = (r.pw ?? r.w) || 0;
    if (!r?.p || r.p.length < 2 || rw < 6) continue;
    for (let i = 0; i + 1 < r.p.length; i++) {
      const [ax, az] = r.p[i], [bx, bz] = r.p[i + 1];
      const dx = bx - ax, dz = bz - az, l2 = dx * dx + dz * dz;
      if (l2 < 0.25) continue;
      const si = segs.length;
      segs.push([ax, az, dx, dz, l2, rw * 0.5]);
      const minX = Math.floor(Math.min(ax, bx) / CELL) - 1;
      const maxX = Math.floor(Math.max(ax, bx) / CELL) + 1;
      const minZ = Math.floor(Math.min(az, bz) / CELL) - 1;
      const maxZ = Math.floor(Math.max(az, bz) / CELL) + 1;
      for (let gx = minX; gx <= maxX; gx++) {
        for (let gz = minZ; gz <= maxZ; gz++) {
          const k = gx + ',' + gz;
          let arr = grid.get(k);
          if (!arr) { arr = []; grid.set(k, arr); }
          arr.push(si);
        }
      }
    }
  }
  entry = { CELL, grid, segs };
  _roadGridCache.set(roads, entry);
  return entry;
}

/**
 * Resolve bus shelter / bin orientation so GLB front (+Z) strictly faces the nearest carriageway.
 * master_plan_pack stores rawYaw away from road; old -PI/2 rotated fixtures sideways along sidewalk.
 */
export function orientTowardNearestRoad(x, z, rawYaw, roads) {
  let yaw = rawYaw + Math.PI;
  if (!Array.isArray(roads) || !roads.length) return yaw;
  const { CELL, grid, segs } = getRoadGrid(roads);
  const cx = Math.floor(x / CELL), cz = Math.floor(z / CELL);
  let bestD2 = 28 * 28;
  let vx = 0, vz = 0;
  for (let dx = -1; dx <= 1; dx++) {
    for (let dz = -1; dz <= 1; dz++) {
      const arr = grid.get((cx + dx) + ',' + (cz + dz));
      if (!arr) continue;
      for (let i = 0; i < arr.length; i++) {
        const s = segs[arr[i]];
        const t = Math.max(0, Math.min(1, ((x - s[0]) * s[2] + (z - s[1]) * s[3]) / s[4]));
        const rx = s[0] + s[2] * t - x;
        const rz = s[1] + s[3] * t - z;
        const d2 = rx * rx + rz * rz;
        if (d2 > 0.01 && d2 < bestD2) {
          bestD2 = d2;
          vx = rx;
          vz = rz;
        }
      }
    }
  }
  if (vx !== 0 || vz !== 0) {
    const dot = Math.sin(yaw) * vx + Math.cos(yaw) * vz;
    if (dot < 0) yaw += Math.PI;
  }
  return yaw;
}

/**
 * Keep static slope-aligned vehicles cleanly inside the rendered carriageway half-width (r.pw ?? r.w) / 2,
 * preventing kerb straddling or bus-shelter clipping where plan_n0.json narrowed r.pw relative to r.w.
 */
export function clampVehicleToCarriageway(x, z, halfVehW, roads) {
  if (!Array.isArray(roads) || !roads.length) return { x, z, clamped: false };
  const { CELL, grid, segs } = getRoadGrid(roads);
  const cx = Math.floor(x / CELL), cz = Math.floor(z / CELL);
  let bestD2 = 24 * 24;
  let px = x, pz = z, hw = 0;
  for (let dx = -1; dx <= 1; dx++) {
    for (let dz = -1; dz <= 1; dz++) {
      const arr = grid.get((cx + dx) + ',' + (cz + dz));
      if (!arr) continue;
      for (let i = 0; i < arr.length; i++) {
        const s = segs[arr[i]];
        const t = Math.max(0, Math.min(1, ((x - s[0]) * s[2] + (z - s[1]) * s[3]) / s[4]));
        const qx = s[0] + s[2] * t, qz = s[1] + s[3] * t;
        const d2 = (x - qx) * (x - qx) + (z - qz) * (z - qz);
        if (d2 < bestD2) { bestD2 = d2; px = qx; pz = qz; hw = s[5]; }
      }
    }
  }
  if (!hw) return { x, z, clamped: false };
  const dist = Math.sqrt(bestD2);
  const maxLat = Math.max(0.5, hw - halfVehW - 0.55);
  if (dist <= maxLat || dist < 1e-4) return { x, z, clamped: false };
  const k = maxLat / dist;
  return { x: px + (x - px) * k, z: pz + (z - pz) * k, clamped: true };
}

function lerpAngle(a, b, t) {
  let d = (b - a) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  if (d < -Math.PI) d += Math.PI * 2;
  return a + d * t;
}

function drawArrow(ctx, dir, cx, cy, s) {
  ctx.beginPath();
  if (dir === 'UP') {
    ctx.moveTo(cx, cy - s);
    ctx.lineTo(cx + s * 0.58, cy - s * 0.12);
    ctx.lineTo(cx + s * 0.24, cy - s * 0.12);
    ctx.lineTo(cx + s * 0.24, cy + s * 0.92);
    ctx.lineTo(cx - s * 0.24, cy + s * 0.92);
    ctx.lineTo(cx - s * 0.24, cy - s * 0.12);
    ctx.lineTo(cx - s * 0.58, cy - s * 0.12);
  } else if (dir === 'RIGHT') {
    ctx.moveTo(cx + s * 0.95, cy);
    ctx.lineTo(cx + s * 0.10, cy - s * 0.58);
    ctx.lineTo(cx + s * 0.10, cy - s * 0.24);
    ctx.lineTo(cx - s * 0.92, cy - s * 0.24);
    ctx.lineTo(cx - s * 0.92, cy + s * 0.24);
    ctx.lineTo(cx + s * 0.10, cy + s * 0.24);
    ctx.lineTo(cx + s * 0.10, cy + s * 0.58);
  } else {
    ctx.moveTo(cx - s * 0.95, cy);
    ctx.lineTo(cx - s * 0.10, cy - s * 0.58);
    ctx.lineTo(cx - s * 0.10, cy - s * 0.24);
    ctx.lineTo(cx + s * 0.92, cy - s * 0.24);
    ctx.lineTo(cx + s * 0.92, cy + s * 0.24);
    ctx.lineTo(cx - s * 0.10, cy + s * 0.24);
    ctx.lineTo(cx - s * 0.10, cy + s * 0.58);
  }
  ctx.closePath();
  ctx.fill();
}

const signTexCache = new Map();
function cleanRoadTitle(s) {
  return String(s || '').replace(/[（(][^）)]*[）)]/g, '').trim();
}

function normCorridor(s) {
  return cleanRoadTitle(s).replace(/辅路$/, '').trim();
}

function roadStemMatches(a, b) {
  const na = normCorridor(a);
  const nb = normCorridor(b);
  if (!na || !nb) return false;
  if (na === nb || na.includes(nb) || nb.includes(na)) return true;
  if (na === '解放路' && /^解放[南北]路$/.test(nb)) return true;
  if (nb === '解放路' && /^解放[南北]路$/.test(na)) return true;
  return false;
}

export function matchGantrySign(x, z, road, cross, s3Gantries) {
  if (!Array.isArray(s3Gantries) || !s3Gantries.length) return null;
  let best = null;
  let bestScore = Infinity;
  for (const s of s3Gantries) {
    if (!s || !Number.isFinite(s.x) || !Number.isFinite(s.z)) continue;
    const d = Math.hypot(s.x - x, s.z - z);
    if (d <= 145) {
      let score = d;
      if (road && roadStemMatches(road, s.current_road)) score -= 45;
      if (cross && roadStemMatches(cross, s.cross_road)) score -= 35;
      if (score < bestScore) {
        bestScore = score;
        best = s;
      }
    }
  }
  if (best) return best;
  if (road && road !== '市区主干道') {
    for (const s of s3Gantries) {
      if (!s || !Number.isFinite(s.x) || !Number.isFinite(s.z)) continue;
      if (!roadStemMatches(road, s.current_road)) continue;
      const d = Math.hypot(s.x - x, s.z - z);
      if (d <= 800 && d < bestScore) {
        bestScore = d;
        best = s;
      }
    }
  }
  return best;
}

export function matchBusRoute(road, x, z, s3Routes) {
  if (!Array.isArray(s3Routes) || !s3Routes.length) return null;
  const nr = normCorridor(road);
  if (!nr) return null;
  const matched = s3Routes.filter((r) => {
    const cors = r?.corridors || [];
    if (cors.some((c) => roadStemMatches(nr, c))) return true;
    if (nr === '滨湖大道' && cors.some((c) => c.includes('环池南路') || c.includes('滨湖'))) return true;
    return false;
  });
  if (!matched.length) return null;
  const idx = Math.abs(Math.round((Number(x) || 0) * 13 + (Number(z) || 0) * 7)) % matched.length;
  return matched[idx];
}

export function makeRoadSignTexture(zh, subLabel = 'YUNCHENG ARTERIAL', arrowDir = 'UP', arrowSide = 'left') {
  const key = `${zh}|${subLabel}|${arrowDir}|${arrowSide}`;
  if (signTexCache.has(key)) return signTexCache.get(key);
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 256;
  const ctx = c.getContext('2d');
  const g = ctx.createLinearGradient(0, 0, 0, 256);
  g.addColorStop(0, '#0657a6');
  g.addColorStop(0.5, '#0964bd');
  g.addColorStop(1, '#044a90');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 512, 256);

  ctx.strokeStyle = '#f5f8fc';
  ctx.lineWidth = 6;
  ctx.strokeRect(10, 10, 492, 236);
  ctx.strokeStyle = 'rgba(190,220,250,0.65)';
  ctx.lineWidth = 2;
  ctx.strokeRect(20, 20, 472, 216);

  ctx.fillStyle = '#ffffff';
  const arrowX = arrowSide === 'left' ? 84 : 428;
  const textX = arrowSide === 'left' ? 304 : 206;
  drawArrow(ctx, arrowDir, arrowX, 128, 52);

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = 'bold 54px "Microsoft YaHei", "PingFang SC", sans-serif';
  ctx.fillText(zh || '市区主干道', textX, 98, 286);
  ctx.fillStyle = '#e1f0ff';
  ctx.font = 'bold 24px "Microsoft YaHei", "PingFang SC", Arial, sans-serif';
  ctx.fillText(subLabel, textX, 174, 286);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.flipY = false;
  signTexCache.set(key, tex);
  return tex;
}

const countdownTexCache = new Map();
function makeCountdownTexture(sec, colorHex) {
  const key = `${sec}|${colorHex}`;
  if (countdownTexCache.has(key)) return countdownTexCache.get(key);
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#0e1014';
  ctx.fillRect(0, 0, 256, 256);
  ctx.strokeStyle = '#2d3238';
  ctx.lineWidth = 6;
  ctx.strokeRect(12, 12, 232, 232);
  ctx.fillStyle = colorHex;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = 'bold 138px "Microsoft YaHei", monospace';
  ctx.fillText(String(sec).padStart(2, '0'), 128, 134);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.flipY = false;
  countdownTexCache.set(key, tex);
  return tex;
}

export function initBGradeInteract({
  scene, pos, player, camera = null, heightAt, groundAt, roads = [], pushOut = null, getBounds = null, canInteract = null, base = './', s3Transit = false,
}) {
  const _bgCullOn = typeof location === 'undefined' || new URLSearchParams(location.search).get('bgcull') !== '0';
  const _bgOptOn = typeof location === 'undefined' || new URLSearchParams(location.search).get('bgopt') !== '0';
  const protoBatchStats = {};
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  const root = new THREE.Group();
  root.name = 'BGradeInteractRoot';
  scene.add(root);

  const modelBase = base.replace(/\/data\/?$/, '/').replace(/\/?$/, '/');
  const dataBase = modelBase + 'data/';

  // Single DEM elevation entry + raised Zhonglou Plaza slab (+0.18m)
  function sampleGround(x, z) {
    const baseY = typeof groundAt === 'function' ? groundAt(x, z) : heightAt(x, z);
    const inZhonglouPlaza = Math.abs(x) < 42 && z > -55 && z < 35;
    return inZhonglouPlaza ? baseY + 0.18 : baseY;
  }

  const protoCache = new Map();
  const protoPending = new Map();
  function loadProto(relPath) {
    if (protoCache.has(relPath)) return Promise.resolve(protoCache.get(relPath));
    if (protoPending.has(relPath)) return protoPending.get(relPath);
    const p = loadGLBCached(loader, modelBase + relPath, { cache: /models\/veh(icles)?\//.test(relPath), retries: 2 })
      .then((gltf) => {
        gltf.scene.updateMatrixWorld(true);
        const batchRes = batchFurnitureProto(relPath, gltf.scene, { enabled: _bgOptOn });
        if (!batchRes.skipped) {
          protoBatchStats[relPath] = batchRes;
          if (typeof window !== 'undefined') window.__bgradeBatchStats = { ...protoBatchStats };
        }
        gltf.scene.updateMatrixWorld(true);
        const box = new THREE.Box3().setFromObject(gltf.scene);
        const minY = Number.isFinite(box.min.y) ? box.min.y : 0;
        const sz = new THREE.Vector3();
        box.getSize(sz);
        const entry = {
          scene: gltf.scene,
          minY,
          sizeX: Number.isFinite(sz.x) && sz.x > 0 ? sz.x : 1,
          sizeY: Number.isFinite(sz.y) && sz.y > 0 ? sz.y : 1,
          sizeZ: Number.isFinite(sz.z) && sz.z > 0 ? sz.z : 1,
        };
        protoCache.set(relPath, entry);
        protoPending.delete(relPath);
        return entry;
      })
      .catch((err) => {
        console.warn('bgrade proto failed', relPath, err);
        protoPending.delete(relPath);
        return null;
      });
    protoPending.set(relPath, p);
    return p;
  }

  const activeGantries = new Map();
  const activeSignals = new Map();
  const activeBusStops = new Map();
  const activeBins = new Map();
  const activeLamps = new Map();
  const activeStaticVehs = new Map();
  const enterableVehicles = new Map();

  let pack = null;
  let outerAtlasRoads = null;
  let s3TransitData = null;
  let signalMetaMap = new Map();
  let allPackBusStops = [];
  let mountedVeh = null;
  let nearVeh = null;
  let elapsed = 0;
  let streamTimer = 0.85;
  let cullTimer = 0.25;
  let lastCityLoads = typeof window !== 'undefined' ? (window.__cityStats?.loads || 0) : 0;
  let disposed = false;

  const mpPromise = fetchJSONCached(dataBase + 'master_plan_pack.json', { allowNull: true });
  const atlasPromise = fetchJSONCached(dataBase + 'city_atlas.json', { allowNull: true });
  const s3Promise = s3Transit
    ? fetch(dataBase + 's3_transit_signs.json')
      .then((r) => (r.ok ? r.json() : null))
      .catch(() => null)
    : Promise.resolve(null);

  Promise.all([mpPromise, s3Promise, atlasPromise]).then(([j, s3j, atlasj]) => {
    if (disposed) return;
    if (atlasj && Array.isArray(atlasj.roads)) {
      outerAtlasRoads = atlasj.roads;
    }
    if (s3j && (Array.isArray(s3j.routes) || Array.isArray(s3j.gantries))) {
      s3TransitData = s3j;
    }
    if (j && j.cells) {
      pack = j;
      const sigs = [];
      const stops = [];
      for (const cell of Object.values(j.cells)) {
        if (cell.s) {
          for (let i = 0; i + 2 < cell.s.length; i += 3) {
            const x = cell.s[i] * 0.1;
            const z = cell.s[i + 1] * 0.1;
            const yaw = cell.s[i + 2] * 0.01;
            sigs.push({ key: `sig-${x.toFixed(0)}-${z.toFixed(0)}`, x, z, yaw });
          }
        }
        if (cell.bs) {
          for (let i = 0; i + 2 < cell.bs.length; i += 3) {
            stops.push({ x: cell.bs[i] * 0.1, z: cell.bs[i + 1] * 0.1, yaw: cell.bs[i + 2] * 0.01 });
          }
        }
      }
      signalMetaMap = clusterSignalIntersections(sigs, 48);
      allPackBusStops = stops;
      updateCityStreaming();
    }
  });

  const btn = document.createElement('button');
  btn.id = 'bgrade-veh-prompt';
  btn.type = 'button';
  Object.assign(btn.style, {
    position: 'fixed',
    left: '50%',
    bottom: '84px',
    transform: 'translateX(-50%)',
    padding: '8px 16px',
    borderRadius: '999px',
    border: '1px solid rgba(255,255,255,0.28)',
    background: 'rgba(14, 24, 38, 0.86)',
    color: '#f2f7ff',
    fontSize: '14px',
    fontWeight: '600',
    cursor: 'pointer',
    zIndex: '40',
    display: 'none',
    backdropFilter: 'blur(6px)',
  });
  document.body.appendChild(btn);

  function toggleBoard() {
    if (mountedVeh) {
      const v = mountedVeh;
      if (v.kind === 'bus' && v.speed > 0.6) {
        v.alightRequested = !v.alightRequested;
        return;
      }
      mountedVeh = null;
      v.alightRequested = false;
      v.doorTarget = 0;
      const worldExit = v.exitOffset.clone().applyAxisAngle(_UP_AXIS, v.rotY).add(v.group.position);
      pos.set(worldExit.x, sampleGround(worldExit.x, worldExit.z), worldExit.z);
      if (player) player.visible = true;
      return;
    }
    if (nearVeh) {
      mountedVeh = nearVeh;
      mountedVeh.alightRequested = false;
      mountedVeh.doorTarget = 1;
      if (player) player.visible = false;
      const seatPos = new THREE.Vector3();
      if (mountedVeh.seatNode) {
        mountedVeh.seatNode.getWorldPosition(seatPos);
      } else {
        seatPos.copy(mountedVeh.group.position).add(new THREE.Vector3(0, 0.9, 0));
      }
      pos.copy(seatPos);
    }
  }

  btn.addEventListener('click', toggleBoard);
  // Note: E-key is arbitrated centrally in main.js ctl.onKey so bgrade and veh/interact never double-toggle

  function splitSignText(raw, fallbackMain, fallbackSub) {
    if (!raw) return [fallbackMain, fallbackSub];
    const parts = String(raw).split(/\s*\/\s*/).map((p) => cleanRoadTitle(p)).filter(Boolean);
    if (parts.length >= 2) return [parts[0], parts.slice(1).join('·')];
    return [parts[0] || fallbackMain, fallbackSub];
  }

  function spawnGantry(key, x, z, rotY, span, roadName, crossName, signSpec = null) {
    if (activeGantries.has(key)) return;
    activeGantries.set(key, { pending: true });
    loadProto('models/furniture/fu_sign_gantry_rig.glb').then((proto) => {
      if (disposed || !proto || !activeGantries.has(key)) return;
      const g = proto.scene.clone(true);
      g.name = key;
      const isMetricV2 = proto.sizeY > 3.0;
      const sx = isMetricV2 ? Math.max(1.0, span / Math.max(1.0, proto.sizeX)) : Math.max(3.6, span / 1.85);
      const sy = isMetricV2 ? Math.min(2.0, Math.max(1.75, sx * 0.85)) : sx;
      const sz = isMetricV2 ? Math.min(1.8, Math.max(1.2, sy * 0.8)) : sx;
      g.scale.set(sx, sy, sz);
      const footY = sampleFootprintMinY(sampleGround, x, z, rotY, span * 0.48, 0.8);
      const yOff = -proto.minY * sy;
      g.position.set(x, (Number.isFinite(footY) ? footY : sampleGround(x, z)) + yOff, z);
      g.rotation.y = rotY + Math.PI;
      const matched = s3Transit ? (signSpec || matchGantrySign(x, z, roadName, crossName, s3TransitData?.gantries)) : null;
      let texL;
      let texR;
      if (matched) {
        const [lMain, lSub] = splitSignText(matched.straight, cleanRoadTitle(roadName) || '市区主干道', '直行 · 前方路口');
        const [rMain, rSub] = splitSignText(matched.right_turn || matched.left_turn, cleanRoadTitle(crossName) || '前方路口', '转向通行');
        texL = makeRoadSignTexture(lMain, `${lSub}方向`, 'UP', 'left');
        texR = makeRoadSignTexture(rMain, rSub, matched.right_turn ? 'RIGHT' : 'LEFT', 'right');
      } else if (s3Transit) {
        texL = makeRoadSignTexture(cleanRoadTitle(roadName) || '市区主干道', '直行 · 主干道', 'UP', 'left');
        texR = makeRoadSignTexture(cleanRoadTitle(crossName) || '前方路口', '右转 · 交叉路口', 'RIGHT', 'right');
      } else {
        texL = makeRoadSignTexture(roadName || '市区主干道', 'STRAIGHT AHEAD', 'UP', 'left');
        texR = makeRoadSignTexture(crossName || '前方路口', 'CROSS STREET', 'RIGHT', 'right');
      }
      const clonedMats = [];
      g.traverse((o) => {
        if (!o.isMesh) return;
        const isLeft = o.name === 'SignBoard_L' || o.name === 'SignFace_Left';
        const isRight = o.name === 'SignBoard_R' || o.name === 'SignFace_Right';
        if (isLeft || isRight) {
          const tex = isLeft ? texL : texR;
          o.material = o.material.clone();
          o.material.color.setHex(0xffffff);
          o.material.map = tex;
          o.material.emissiveMap = tex;
          o.material.emissive = new THREE.Color(0xffffff);
          o.material.emissiveIntensity = 0.25;
          o.material.needsUpdate = true;
          clonedMats.push(o.material);
        }
      });
      root.add(g);
      activeGantries.set(key, { group: g, x, z, clonedMats, signId: matched?.id || null });
    });
  }

  function spawnSignal(key, x, z, rotY, meta) {
    if (activeSignals.has(key)) return;
    activeSignals.set(key, { pending: true });
    loadProto('models/furniture/fu_signal_ped_rig.glb').then((proto) => {
      if (disposed || !proto || !activeSignals.has(key)) return;
      const wrap = new THREE.Group();
      wrap.name = key;
      wrap.position.set(x, sampleGround(x, z), z);
      wrap.rotation.y = rotY;
      const g = proto.scene.clone(true);
      const scale = 3.0 / Math.max(0.5, proto.sizeY);
      g.scale.setScalar(scale);
      g.position.y = -proto.minY * scale;
      wrap.add(g);
      const rec = {
        group: wrap, x, z, yaw: rotY,
        junctionId: meta?.junctionId || 'j-solo',
        junctionOffset: meta?.junctionOffset ?? 0,
        axis: meta?.axis ?? 0,
        lastPedSec: -1, lastHalf: -1,
        vehColor: 'red', pedColor: 'red', vehRemain: 0, pedRemain: 0,
        matCnt: null, matRed: null, matGrn: null,
        matVehRed: null, matVehYel: null, matVehGrn: null,
        clonedMats: [],
      };
      g.traverse((o) => {
        if (!o.isMesh) return;
        o.castShadow = false;
        if (o.name === 'Lamp_Countdown' || o.name === 'Lens_Top28') {
          o.material = o.material.clone();
          o.material.color.setHex(0xffffff);
          rec.matCnt = o.material;
          rec.clonedMats.push(o.material);
        } else if (o.name === 'Lamp_Red' || o.name === 'Lens_MidRed') {
          o.material = o.material.clone();
          if (!o.material.emissiveMap) o.material.emissive = new THREE.Color(0xff2b20);
          rec.matRed = o.material;
          rec.clonedMats.push(o.material);
        } else if (o.name === 'Lamp_Green' || o.name === 'Lens_BotGrn') {
          o.material = o.material.clone();
          if (!o.material.emissiveMap) o.material.emissive = new THREE.Color(0x1ee870);
          rec.matGrn = o.material;
          rec.clonedMats.push(o.material);
        }
      });

      // Attach vehicular 3-lens cantilever head atop fu_signal_ped_rig (kept at constant 1.63x scale)
      const vehHead = new THREE.Group();
      vehHead.scale.setScalar(1.63);
      const matVehRed = new THREE.MeshStandardMaterial({ color: 0x260c0c, emissive: 0xff2f28, emissiveIntensity: 0, roughness: 0.25 });
      const matVehYel = new THREE.MeshStandardMaterial({ color: 0x281e06, emissive: 0xffb81c, emissiveIntensity: 0, roughness: 0.25 });
      const matVehGrn = new THREE.MeshStandardMaterial({ color: 0x082210, emissive: 0x1ee870, emissiveIntensity: 0, roughness: 0.25 });
      rec.clonedMats.push(matVehRed, matVehYel, matVehGrn);
      rec.matVehRed = matVehRed;
      rec.matVehYel = matVehYel;
      rec.matVehGrn = matVehGrn;

      const pole = new THREE.Mesh(VEH_SIG_GEO.poleMerged, _SHARED_SIG_POLE_MAT);
      const housing = new THREE.Mesh(VEH_SIG_GEO.housing, _SHARED_SIG_BOX_MAT);
      housing.position.set(0, 2.86, 1.22);
      const lRed = new THREE.Mesh(VEH_SIG_GEO.lens, matVehRed);
      lRed.name = 'VehLamp_Red';
      lRed.position.set(0, 3.06, 1.22);
      const lYel = new THREE.Mesh(VEH_SIG_GEO.lens, matVehYel);
      lYel.name = 'VehLamp_Yellow';
      lYel.position.set(0, 2.86, 1.22);
      const lGrn = new THREE.Mesh(VEH_SIG_GEO.lens, matVehGrn);
      lGrn.name = 'VehLamp_Green';
      lGrn.position.set(0, 2.66, 1.22);
      vehHead.add(pole, housing, lRed, lYel, lGrn);
      wrap.add(vehHead);

      root.add(wrap);
      activeSignals.set(key, rec);
    });
  }

  function spawnStaticProp(map, key, relPath, x, z, rotY, targetH, useFootprint = false) {
    if (map.has(key)) return;
    map.set(key, { pending: true });
    loadProto(relPath).then((proto) => {
      if (disposed || !proto || !map.has(key)) return;
      const g = proto.scene.clone(true);
      g.name = key;
      const scale = targetH / Math.max(0.2, proto.sizeY);
      g.scale.setScalar(scale);
      const fpX = Math.max(1.15, proto.sizeX * scale * 0.42);
      const fpZ = Math.max(0.55, proto.sizeZ * scale * 0.42);
      const y = useFootprint
        ? sampleFootprintMinY(sampleGround, x, z, rotY, fpX, fpZ)
        : sampleGround(x, z);
      const yOff = -proto.minY * scale;
      g.position.set(x, (Number.isFinite(y) ? y : sampleGround(x, z)) + yOff, z);
      g.rotation.y = rotY;
      if (!useFootprint) {
        g.traverse((o) => { if (o.isMesh) o.castShadow = false; });
      }
      root.add(g);
      map.set(key, { group: g, x, z, rotY, scale, protoMinY: proto.minY, useFootprint, fpX, fpZ });
    });
  }

  function spawnSlopeVehicle(key, relPath, x, z, rotY, scale, halfWb, halfTr) {
    if (activeStaticVehs.has(key)) return;
    activeStaticVehs.set(key, { pending: true });
    loadProto(relPath).then((proto) => {
      if (disposed || !proto || !activeStaticVehs.has(key)) return;
      const g = proto.scene.clone(true);
      g.name = key;
      g.scale.setScalar(scale);
      const halfVehW = halfWb > 2 ? 1.5 : 0.95;
      const clampRoads = resolveClampRoads(x, z, roads, outerAtlasRoads);
      const pt = clampVehicleToCarriageway(x, z, halfVehW, clampRoads);
      const pose = computeSlopePose(sampleGround, pt.x, pt.z, rotY, halfWb, halfTr);
      g.position.set(pt.x, pose.y - proto.minY * scale, pt.z);
      g.rotation.order = 'YXZ';
      g.rotation.set(pose.pitch, rotY, pose.roll);
      root.add(g);
      activeStaticVehs.set(key, { group: g, x: pt.x, z: pt.z, rotY, scale, halfWb, halfTr, protoMinY: proto.minY });
    });
  }

  function spawnEnterableVehicle(id, kind, label, relPath, x, z, rotY, doorNames, seatName, exitOffset, halfWb, halfTr, roadName = '') {
    if (enterableVehicles.has(id)) return;
    enterableVehicles.set(id, { pending: true });
    loadProto(relPath).then((proto) => {
      if (disposed || !proto || !enterableVehicles.has(id)) return;
      const g = proto.scene.clone(true);
      g.name = id;
      let startX = x;
      let startZ = z;
      if (isOutsideN0Bounds(x, z)) {
        const halfVehW = halfWb > 2 ? 1.5 : 0.95;
        const pt = clampVehicleToCarriageway(x, z, halfVehW, resolveClampRoads(x, z, roads, outerAtlasRoads));
        startX = pt.x;
        startZ = pt.z;
      }
      let startYaw = rotY;
      let route = null;
      let resolvedLabel = label;
      if (kind === 'bus') {
        route = buildBusRoute(roads, allPackBusStops, startX, startZ, rotY, roadName);
        const s3Route = s3Transit ? matchBusRoute(roadName, x, z, s3TransitData?.routes) : null;
        if (s3Route) {
          resolvedLabel = s3Route.termini?.length >= 2
            ? `${s3Route.name}（${s3Route.termini[0]}↔${s3Route.termini[1]}）`
            : `${s3Route.name} · ${roadName}`;
          if (route?.stops?.length && s3Route.stops?.length) {
            const rs = s3Route.stops;
            const n = route.stops.length;
            const startIdx = rs.length > n ? Math.floor((rs.length - n) * 0.4) : 0;
            for (let si = 0; si < n; si++) {
              route.stops[si].name = rs[(startIdx + si) % rs.length];
            }
          }
        }
      }
      const pose = computeSlopePose(sampleGround, startX, startZ, startYaw, halfWb, halfTr);
      g.position.set(startX, pose.y - proto.minY, startZ);
      g.rotation.order = 'YXZ';
      g.rotation.set(pose.pitch, startYaw, pose.roll);
      const doors = [];
      let seatNode = null;
      g.traverse((o) => {
        if (doorNames.includes(o.name)) {
          doors.push({
            node: o,
            baseRotY: o.rotation.y,
            sign: o.name.endsWith('_L') || o.name.endsWith('FL') || o.name.endsWith('RL') ? -1 : 1,
          });
        }
        if (o.name === seatName) seatNode = o;
      });
      root.add(g);
      enterableVehicles.set(id, {
        id,
        kind,
        label: resolvedLabel,
        roadName,
        group: g,
        x: startX,
        z: startZ,
        rotY: startYaw,
        halfWb,
        halfTr,
        protoMinY: proto.minY,
        doors,
        seatNode,
        exitOffset,
        doorOpen: 0,
        doorTarget: 0,
        doorsOpen: false,
        alightRequested: false,
        speed: 0,
        steer: 0,
        route,
        s: route ? route.startS : 0,
        dir: 1,
        state: kind === 'bus' ? 'boarding' : 'parked',
        dwell: kind === 'bus' ? 2.5 : 0,
        lastStopS: route ? route.startS : 0,
        stopLabel: route?.stops?.[0]?.name || roadName,
      });
    });
  }

  function evictFar(map, maxDist, protectFn = null) {
    for (const [k, rec] of map.entries()) {
      if (rec.pending) continue;
      if (protectFn && protectFn(k, rec)) continue;
      if (Math.hypot(pos.x - rec.x, pos.z - rec.z) > maxDist) {
        if (rec.clonedMats) {
          for (const m of rec.clonedMats) m?.dispose?.();
        }
        if (rec.group) root.remove(rec.group);
        map.delete(k);
      }
    }
  }

  function resnapOuterPropsToGround() {
    if (disposed) return;
    for (const rec of activeStaticVehs.values()) {
      if (rec.pending || !rec.group || !isOutsideN0Bounds(rec.x, rec.z)) continue;
      const pose = computeSlopePose(sampleGround, rec.x, rec.z, rec.rotY || 0, rec.halfWb || 1.5, rec.halfTr || 0.8);
      rec.group.position.set(rec.x, pose.y - (rec.protoMinY || 0) * (rec.scale || 1), rec.z);
      rec.group.rotation.order = 'YXZ';
      rec.group.rotation.set(pose.pitch, rec.rotY || 0, pose.roll);
    }
    for (const rec of enterableVehicles.values()) {
      if (rec.pending || !rec.group || rec === mountedVeh || rec.route || !isOutsideN0Bounds(rec.x, rec.z)) continue;
      const pose = computeSlopePose(sampleGround, rec.x, rec.z, rec.rotY || 0, rec.halfWb || 1.5, rec.halfTr || 0.8);
      rec.group.position.set(rec.x, pose.y - (rec.protoMinY || 0), rec.z);
      rec.group.rotation.order = 'YXZ';
      rec.group.rotation.set(pose.pitch, rec.rotY || 0, pose.roll);
    }
    for (const map of [activeBusStops, activeBins, activeLamps]) {
      for (const rec of map.values()) {
        if (rec.pending || !rec.group || !isOutsideN0Bounds(rec.x, rec.z)) continue;
        const y = rec.useFootprint
          ? sampleFootprintMinY(sampleGround, rec.x, rec.z, rec.rotY || 0, rec.fpX || 1.15, rec.fpZ || 0.55)
          : sampleGround(rec.x, rec.z);
        const yOff = -(rec.protoMinY || 0) * (rec.scale || 1);
        rec.group.position.y = (Number.isFinite(y) ? y : sampleGround(rec.x, rec.z)) + yOff;
      }
    }
    for (const rec of activeSignals.values()) {
      if (rec.pending || !rec.group || !isOutsideN0Bounds(rec.x, rec.z)) continue;
      const y = sampleGround(rec.x, rec.z);
      if (Number.isFinite(y)) rec.group.position.y = y;
    }
  }

  function updateCityStreaming() {
    if (!pack || !pack.cells) return;
    const cityLoads = typeof window !== 'undefined' ? (window.__cityStats?.loads || 0) : lastCityLoads;
    if (cityLoads !== lastCityLoads) {
      lastCityLoads = cityLoads;
      resnapOuterPropsToGround();
    }
    const roadNames = pack.road_names || [];
    const cgx = Math.floor(pos.x / CELL);
    const cgz = Math.floor(pos.z / CELL);

    const candSig = [];
    const candGan = [];
    const candStop = [];
    const candBin = [];
    const candLamp = [];
    const candBusBay = [];
    const candTaxi = [];

    for (let dx = -1; dx <= 1; dx++) {
      for (let dz = -1; dz <= 1; dz++) {
        const cell = pack.cells[`${cgx + dx},${cgz + dz}`];
        if (!cell) continue;

        if (cell.g) {
          for (let i = 0; i + 5 < cell.g.length; i += 6) {
            const x = cell.g[i] * 0.1;
            const z = cell.g[i + 1] * 0.1;
            const d = Math.hypot(pos.x - x, pos.z - z);
            if (d < 240) {
              candGan.push({
                key: `gan-${x.toFixed(0)}-${z.toFixed(0)}`,
                x,
                z,
                yaw: cell.g[i + 2] * 0.01,
                span: cell.g[i + 3] * 0.1,
                road: roadNames[cell.g[i + 4]] || '市区主干道',
                cross: roadNames[cell.g[i + 5]] || '前方路口',
                d,
              });
            }
          }
        }

        if (cell.s) {
          for (let i = 0; i + 2 < cell.s.length; i += 3) {
            const x = cell.s[i] * 0.1;
            const z = cell.s[i + 1] * 0.1;
            const yaw = cell.s[i + 2] * 0.01;
            const d = Math.hypot(pos.x - x, pos.z - z);
            if (d < 160) {
              const key = `sig-${x.toFixed(0)}-${z.toFixed(0)}`;
              const meta = signalMetaMap.get(key) || {
                junctionId: 'j-solo',
                junctionOffset: (i * 7) % 48,
                axis: Math.abs(Math.sin(yaw)) >= Math.abs(Math.cos(yaw)) ? 0 : 1,
              };
              candSig.push({ key, x, z, yaw, d, meta });
            }
          }
        }

        if (cell.bs) {
          for (let i = 0; i + 2 < cell.bs.length; i += 3) {
            const x = cell.bs[i] * 0.1;
            const z = cell.bs[i + 1] * 0.1;
            const yaw = orientTowardNearestRoad(x, z, cell.bs[i + 2] * 0.01, resolveClampRoads(x, z, roads, outerAtlasRoads));
            const d = Math.hypot(pos.x - x, pos.z - z);
            if (d < 180) candStop.push({ key: `bs-${x.toFixed(0)}-${z.toFixed(0)}`, x, z, yaw, d });
          }
        }

        if (cell.b) {
          for (let i = 0; i + 2 < cell.b.length; i += 3) {
            const x = cell.b[i] * 0.1;
            const z = cell.b[i + 1] * 0.1;
            const yaw = orientTowardNearestRoad(x, z, cell.b[i + 2] * 0.01, resolveClampRoads(x, z, roads, outerAtlasRoads));
            const d = Math.hypot(pos.x - x, pos.z - z);
            if (d < 120) candBin.push({ key: `bin-${x.toFixed(0)}-${z.toFixed(0)}`, x, z, yaw, d });
          }
        }

        if (cell.lg) {
          for (let i = 0; i + 2 < cell.lg.length; i += 3) {
            const x = cell.lg[i] * 0.1;
            const z = cell.lg[i + 1] * 0.1;
            const yaw = cell.lg[i + 2] * 0.01;
            const d = Math.hypot(pos.x - x, pos.z - z);
            if (d < 150) candLamp.push({ key: `lg-${x.toFixed(0)}-${z.toFixed(0)}`, x, z, yaw, d });
          }
        }

        if (cell.vb) {
          for (let i = 0; i + 4 < cell.vb.length; i += 5) {
            const x = cell.vb[i] * 0.1;
            const z = cell.vb[i + 1] * 0.1;
            const yaw = cell.vb[i + 2] * 0.01;
            const enterable = cell.vb[i + 3] === 1;
            const road = roadNames[cell.vb[i + 4]] || '市区公交站';
            const d = Math.hypot(pos.x - x, pos.z - z);
            if (d < (enterable ? 280 : 220)) {
              candBusBay.push({ key: `vb-${x.toFixed(0)}-${z.toFixed(0)}`, x, z, yaw, enterable, road, d });
            }
          }
        }

        if (cell.vt) {
          for (let i = 0; i + 4 < cell.vt.length; i += 5) {
            const x = cell.vt[i] * 0.1;
            const z = cell.vt[i + 1] * 0.1;
            const yaw = cell.vt[i + 2] * 0.01;
            const enterable = cell.vt[i + 3] === 1;
            const road = roadNames[cell.vt[i + 4]] || '市区道路';
            const d = Math.hypot(pos.x - x, pos.z - z);
            if (d < (enterable ? 280 : 220)) {
              candTaxi.push({ key: `vt-${x.toFixed(0)}-${z.toFixed(0)}`, x, z, yaw, enterable, road, d });
            }
          }
        }
      }
    }

    if (s3Transit && Array.isArray(s3TransitData?.gantries)) {
      for (const g of s3TransitData.gantries) {
        if (!Array.isArray(g.gantry) || g.gantry.length < 4) continue;
        const [gx, gz, gyaw, gspan] = g.gantry;
        const d = Math.hypot(pos.x - gx, pos.z - gz);
        if (d >= 260) continue;
        if (candGan.some((c) => Math.hypot(c.x - gx, c.z - gz) < 65)) continue;
        candGan.push({
          key: `gan-s3-${g.id}`,
          x: gx,
          z: gz,
          yaw: gyaw,
          span: gspan,
          road: g.road || cleanRoadTitle(g.current_road),
          cross: cleanRoadTitle(g.cross_road),
          signSpec: g,
          d,
        });
      }
    }

    candGan.sort((a, b) => a.d - b.d);
    for (const c of candGan.slice(0, s3Transit ? 6 : 4)) {
      spawnGantry(c.key, c.x, c.z, c.yaw, c.span, c.road, c.cross, c.signSpec || null);
    }

    candSig.sort((a, b) => a.d - b.d);
    for (const c of candSig.slice(0, 12)) spawnSignal(c.key, c.x, c.z, c.yaw, c.meta);

    candStop.sort((a, b) => a.d - b.d);
    for (const c of candStop.slice(0, 8)) {
      spawnStaticProp(activeBusStops, c.key, 'models/furniture/fu_bus_stop_yuncheng_pbr.glb', c.x, c.z, c.yaw, 2.75, true);
    }

    candBin.sort((a, b) => a.d - b.d);
    for (const c of candBin.slice(0, 12)) {
      spawnStaticProp(activeBins, c.key, 'models/furniture/fu_bin_yuncheng_pbr_clean.glb', c.x, c.z, c.yaw, 1.05);
    }

    candLamp.sort((a, b) => a.d - b.d);
    for (const c of candLamp.slice(0, 14)) {
      spawnStaticProp(activeLamps, c.key, 'models/furniture/fu_lamp_garden_yuncheng_pbr_clean.glb', c.x, c.z, c.yaw, 3.50);
    }

    const wantStaticVeh = typeof location === 'undefined' || new URLSearchParams(location.search).get('vehstatic') !== '0';

    candBusBay.sort((a, b) => a.d - b.d);
    for (const c of candBusBay.slice(0, 6)) {
      if (c.enterable) {
        spawnEnterableVehicle(
          c.key,
          'bus',
          `${c.road} · 运城大运纯电公交`,
          'models/vehicles/veh_bus_dayun_b_grade.glb',
          c.x,
          c.z,
          c.yaw,
          ['Door_Front_L', 'Door_Front_R', 'Door_Mid_L', 'Door_Mid_R'],
          'Seat_Pass_01',
          new THREE.Vector3(2.1, 0, 3.8),
          2.6,
          1.0,
          c.road
        );
      } else if (wantStaticVeh) {
        spawnSlopeVehicle(c.key, 'models/vehicles/veh_bus_dayun_b_grade.glb', c.x, c.z, c.yaw, 1.0, 2.6, 1.0);
      }
    }

    candTaxi.sort((a, b) => a.d - b.d);
    for (const c of candTaxi.slice(0, 6)) {
      if (c.enterable) {
        spawnEnterableVehicle(
          c.key,
          'taxi',
          `${c.road} · 运城比亚迪秦EV出租车`,
          'models/vehicles/veh_taxi_qinev_b_grade.glb',
          c.x,
          c.z,
          c.yaw,
          ['Door_FL', 'Door_FR', 'Door_RL', 'Door_RR'],
          'Seat_Pass_FR',
          new THREE.Vector3(1.6, 0, 0.2),
          1.35,
          0.78,
          c.road
        );
      } else if (wantStaticVeh) {
        spawnSlopeVehicle(c.key, 'models/vehicles/veh_taxi_qinev_b_grade.glb', c.x, c.z, c.yaw, 1.0, 1.35, 0.78);
      }
    }

    evictFar(activeGantries, 280);
    evictFar(activeSignals, 220);
    evictFar(activeBusStops, 220);
    evictFar(activeBins, 150);
    evictFar(activeLamps, 180);
    evictFar(activeStaticVehs, 260);
    evictFar(enterableVehicles, 420, (_, rec) => rec === mountedVeh);

    window.__bgradeStats = {
      packVersion: pack.v || 1,
      packCells: Object.keys(pack.cells).length,
      s3TransitLoaded: !!s3TransitData,
      gantries: activeGantries.size,
      signals: activeSignals.size,
      busStops: activeBusStops.size,
      bins: activeBins.size,
      lamps: activeLamps.size,
      enterableVehicles: enterableVehicles.size,
      staticFleet: activeStaticVehs.size,
      batchedProtos: Object.keys(protoBatchStats).length,
    };
  }

  function updateSignals() {
    for (const s of activeSignals.values()) {
      if (s.pending) continue;
      const halfStep = Math.floor(elapsed * 2);
      if (halfStep === s.lastHalf) continue;
      s.lastHalf = halfStep;
      const st = evalSignalState(elapsed, s.junctionOffset, s.axis);
      s.vehColor = st.vehColor;
      s.pedColor = st.pedColor;
      s.vehRemain = st.vehRemain;
      s.pedRemain = st.pedRemain;

      if (st.pedRemain !== s.lastPedSec || st.pedColor !== s.lastPedColor) {
        s.lastPedSec = st.pedRemain;
        s.lastPedColor = st.pedColor;
        const pedGreen = st.pedColor === 'green';
        const hex = pedGreen ? '#24f57a' : '#ff3b30';
        if (s.matCnt) {
          const tex = makeCountdownTexture(st.pedRemain, hex);
          s.matCnt.map = tex;
          s.matCnt.emissiveMap = tex;
          s.matCnt.emissive = new THREE.Color(0xffffff);
          s.matCnt.emissiveIntensity = 2.0;
          s.matCnt.needsUpdate = true;
        }
        if (s.matRed) {
          s.matRed.emissiveIntensity = pedGreen ? 0.0 : 2.2;
          s.matRed.color.setHex(pedGreen ? 0x1a0808 : 0xffffff);
        }
      }
      if (s.matGrn) {
        const on = st.pedColor === 'green' && !st.pedBlink;
        s.matGrn.emissiveIntensity = on ? 1.8 : 0.0;
        s.matGrn.color.setHex(on ? 0xffffff : 0x081a0c);
      }

      const vRed = st.vehColor === 'red';
      const vYel = st.vehColor === 'yellow';
      const vGrn = st.vehColor === 'green' && !st.vehBlink;
      if (s.matVehRed) {
        s.matVehRed.emissiveIntensity = vRed ? 2.6 : 0.0;
        s.matVehRed.color.setHex(vRed ? 0xffffff : 0x260c0c);
      }
      if (s.matVehYel) {
        s.matVehYel.emissiveIntensity = vYel ? 2.6 : 0.0;
        s.matVehYel.color.setHex(vYel ? 0xffffff : 0x281e06);
      }
      if (s.matVehGrn) {
        s.matVehGrn.emissiveIntensity = vGrn ? 2.6 : (st.vehColor === 'green' ? 0.25 : 0.0);
        s.matVehGrn.color.setHex(vGrn ? 0xffffff : 0x082210);
      }
    }
  }

  function applyVehicleSlopePose(v) {
    const pose = computeSlopePose(sampleGround, v.x, v.z, v.rotY, v.halfWb || 1.5, v.halfTr || 0.8);
    v.group.position.set(v.x, pose.y - (v.protoMinY || 0), v.z);
    v.group.rotation.order = 'YXZ';
    v.group.rotation.set(pose.pitch, v.rotY, pose.roll);
  }

  const _probeVec = new THREE.Vector3();
  function pushOutXZ(nx, nz, r) {
    if (typeof pushOut !== 'function') return { x: nx, z: nz };
    _probeVec.set(nx, sampleGround(nx, nz), nz);
    pushOut(_probeVec, r, _probeVec.y);
    return { x: _probeVec.x, z: _probeVec.z };
  }

  function clampBoundsXZ(nx, nz) {
    const b = typeof getBounds === 'function' ? getBounds() : null;
    if (!b) return { x: nx, z: nz };
    return {
      x: Math.min(Math.max(nx, b.x0 + 6), b.x1 - 6),
      z: Math.min(Math.max(nz, b.z0 + 6), b.z1 - 6),
    };
  }

  function applyDistanceCull() {
    if (!_bgCullOn) return;
    const ref = camera?.position || pos;
    if (!ref) return;
    const rx = ref.x, rz = ref.z;
    const cullMap = (map, maxD) => {
      const d2Max = maxD * maxD;
      for (const rec of map.values()) {
        if (!rec.group) continue;
        const dx = rec.x - rx, dz = rec.z - rz;
        rec.group.visible = (dx * dx + dz * dz) <= d2Max;
      }
    };
    cullMap(activeBins, 100);
    cullMap(activeLamps, 150);
    cullMap(activeSignals, 150);
    cullMap(activeBusStops, 220);
    cullMap(activeGantries, 220);
    cullMap(activeStaticVehs, 220);
  }

  function update(dt, input = null) {
    if (disposed) return;
    const cityLoads = typeof window !== 'undefined' ? (window.__cityStats?.loads || 0) : lastCityLoads;
    if (cityLoads !== lastCityLoads) {
      lastCityLoads = cityLoads;
      resnapOuterPropsToGround();
    }
    elapsed += dt;
    streamTimer += dt;
    if (streamTimer >= 0.9) {
      streamTimer = 0;
      updateCityStreaming();
    }
    cullTimer += dt;
    if (cullTimer >= 0.25) {
      cullTimer = 0;
      applyDistanceCull();
    }
    updateSignals();

    const sigSnapshot = [];
    for (const s of activeSignals.values()) {
      if (!s.pending) sigSnapshot.push({ x: s.x, z: s.z, yaw: s.yaw, vehColor: s.vehColor });
    }

    nearVeh = null;
    let bestD = 6.2;
    for (const v of enterableVehicles.values()) {
      if (v.pending) continue;
      const d = Math.hypot(pos.x - v.x, pos.z - v.z);
      if (d < bestD) {
        bestD = d;
        nearVeh = v;
      }
    }

    for (const v of enterableVehicles.values()) {
      if (v.pending) continue;
      if (v.kind === 'bus' && v.route) {
        const res = stepBusVehicle(v, dt, {
          signals: sigSnapshot,
          elapsed,
          wantsBoard: !mountedVeh && nearVeh === v,
          wantsAlight: mountedVeh === v && v.alightRequested,
        });
        applyVehicleSlopePose(v);
        if (mountedVeh === v && v.alightRequested && res.speed <= 0.25) {
          mountedVeh = null;
          v.alightRequested = false;
          const worldExit = v.exitOffset.clone().applyAxisAngle(_UP_AXIS, v.rotY).add(v.group.position);
          pos.set(worldExit.x, sampleGround(worldExit.x, worldExit.z), worldExit.z);
          if (player) player.visible = true;
        }
      } else if (v.kind === 'taxi' && mountedVeh === v && input) {
        stepTaxiVehicle(v, dt, input, { pushOut: pushOutXZ, clampBounds: clampBoundsXZ });
        applyVehicleSlopePose(v);
      }

      const dNow = Math.hypot(pos.x - v.x, pos.z - v.z);
      const want = v.kind === 'bus'
        ? (v.doorsOpen ? 1 : (mountedVeh !== v && dNow < 4.5 ? 0.9 : 0))
        : (mountedVeh === v ? 0 : dNow < 4.5 ? 0.9 : 0);
      v.doorTarget = want;
      v.doorOpen += (v.doorTarget - v.doorOpen) * Math.min(1, dt * 6);
      const maxAng = v.kind === 'bus' ? 1.38 : 0.95;
      for (const dr of v.doors) {
        dr.node.rotation.y = dr.baseRotY + dr.sign * maxAng * v.doorOpen;
      }
    }

    if (mountedVeh) {
      const seatPos = new THREE.Vector3();
      mountedVeh.group.updateMatrixWorld(true);
      if (mountedVeh.seatNode) {
        mountedVeh.seatNode.getWorldPosition(seatPos);
      } else {
        seatPos.copy(mountedVeh.group.position).add(new THREE.Vector3(0, 0.9, 0));
      }
      pos.copy(seatPos);
      const kmh = Math.round(Math.abs(mountedVeh.speed || 0) * 3.6);
      if (mountedVeh.kind === 'bus') {
        const stZh = mountedVeh.state === 'waiting_signal'
          ? '等红灯'
          : mountedVeh.state === 'boarding'
            ? `停靠·${mountedVeh.stopLabel || '站点'}`
            : mountedVeh.state === 'stopping'
              ? '进站减速'
              : '行驶中';
        btn.textContent = `🚌 ${mountedVeh.label} · ${stZh} · ${kmh} km/h · 按 E ${mountedVeh.alightRequested ? '即将靠边下车' : '下车'}`;
      } else {
        btn.textContent = `🚕 ${mountedVeh.label} · ${kmh} km/h · WASD 驾驶 · 按 E 下车`;
      }
      btn.style.display = 'block';
    } else if (nearVeh && (typeof canInteract !== 'function' || canInteract())) {
      btn.textContent = `按 E 开门上车 · ${nearVeh.label}`;
      btn.style.display = 'block';
    } else {
      btn.style.display = 'none';
    }
  }

  function dispose() {
    if (disposed) return;
    disposed = true;
    btn.removeEventListener('click', toggleBoard);
    btn.remove();
    for (const m of [activeGantries, activeSignals, activeBusStops, activeBins, activeLamps, activeStaticVehs, enterableVehicles]) {
      for (const rec of m.values()) {
        if (rec.clonedMats) for (const mat of rec.clonedMats) mat?.dispose?.();
      }
      m.clear();
    }
    scene.remove(root);
  }

  function boardById(id) {
    const v = enterableVehicles.get(id);
    if (!v || v.pending) return false;
    mountedVeh = v;
    v.alightRequested = false;
    if (player) player.visible = false;
    v.group.updateMatrixWorld(true);
    const seatPos = new THREE.Vector3();
    if (v.seatNode) v.seatNode.getWorldPosition(seatPos);
    else seatPos.copy(v.group.position).add(new THREE.Vector3(0, 0.9, 0));
    pos.copy(seatPos);
    return true;
  }

  const api = {
    update,
    refresh: updateCityStreaming,
    toggleBoard,
    dispose,
    get mounted() { return !!mountedVeh; },
    isMounted() { return !!mountedVeh; },
    hasTarget() { return !!nearVeh; },
    mountedYaw() { return mountedVeh ? mountedVeh.rotY : 0; },
    mountedSpeed() { return mountedVeh ? (mountedVeh.speed || 0) : 0; },
    camDistMul() { return !mountedVeh ? null : (mountedVeh.kind === 'bus' ? 2.5 : 1.9); },
    lerpAngle,
    getSignalStates() {
      const out = [];
      for (const [key, s] of activeSignals) {
        if (!s.pending) out.push({
          key, x: +s.x.toFixed(1), z: +s.z.toFixed(1), yaw: +s.yaw.toFixed(2),
          junctionId: s.junctionId, junctionOffset: s.junctionOffset, axis: s.axis,
          vehColor: s.vehColor, pedColor: s.pedColor, vehRemain: s.vehRemain, pedRemain: s.pedRemain,
        });
      }
      return out;
    },
    getVehicleStates() {
      const out = [];
      for (const [id, v] of enterableVehicles) {
        if (!v.pending) out.push({
          id, kind: v.kind, label: v.label,
          x: +v.x.toFixed(2), z: +v.z.toFixed(2), rotY: +v.rotY.toFixed(3),
          speed: +(v.speed || 0).toFixed(2), state: v.state, doorsOpen: !!v.doorsOpen,
          mounted: mountedVeh === v, stopLabel: v.stopLabel || '',
        });
      }
      return out;
    },
    boardById,
    activeGantries,
    activeSignals,
    enterableVehicles,
  };
  window.__bgradeInteract = api;
  window.__syncBGrade = () => {
    updateCityStreaming();
    resnapOuterPropsToGround();
  };
  return api;
}
