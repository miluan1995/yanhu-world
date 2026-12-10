// City-wide B-grade & Task6 PBR interactive asset streamer (?sl=1)
// Reads master_plan_pack.json v2 strictly (0 hardcoded coords; solved by 5-zone / 5-pass offline master plan)
// Streams high-detail GLBs around the player while keeping terrain slope/elevation alignment accurate:
//   - cell.g  : fu_sign_gantry_rig.glb (arterial gantries, both feet grounded outside carriageway via sampleFootprintMinY)
//   - cell.s  : fu_signal_ped_rig.glb (43s live red/green/countdown pedestrian signals)
//   - cell.bs : fu_bus_stop_yuncheng_pbr.glb (bus shelters grounded across footprint)
//   - cell.b  : fu_bin_yuncheng_pbr_clean.glb (curbside classification bins)
//   - cell.lg : fu_lamp_garden_yuncheng_pbr_clean.glb (PED / commercial garden lamps)
//   - cell.vb : veh_bus_dayun_b_grade.glb (enterable) or veh_bus_dayun_yuncheng_pbr_clean.glb (slope-tilted to road grade)
//   - cell.vt : veh_taxi_qinev_b_grade.glb (enterable) or veh_taxi_qinev_yuncheng_pbr_clean.glb (slope-tilted to road grade)
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { sampleFootprintMinY, computeSlopePose } from './terrain_snap.js';

const CELL = 500;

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
  ctx.font = 'bold 58px "Microsoft YaHei", "PingFang SC", sans-serif';
  ctx.fillText(zh || '市区主干道', textX, 102, 276);
  ctx.fillStyle = '#e1f0ff';
  ctx.font = 'bold 21px Arial, sans-serif';
  ctx.fillText(subLabel, textX, 174, 276);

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

export function initBGradeInteract({ scene, pos, player, heightAt, groundAt, canInteract = null, base = './' }) {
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
    const p = new Promise((resolve) => {
      loader.load(
        modelBase + relPath,
        (gltf) => {
          gltf.scene.updateMatrixWorld(true);
          const box = new THREE.Box3().setFromObject(gltf.scene);
          const minY = Number.isFinite(box.min.y) ? box.min.y : 0;
          const entry = { scene: gltf.scene, minY };
          protoCache.set(relPath, entry);
          protoPending.delete(relPath);
          resolve(entry);
        },
        undefined,
        (err) => {
          console.warn('bgrade proto failed', relPath, err);
          protoPending.delete(relPath);
          resolve(null);
        }
      );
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
  let mountedVeh = null;
  let nearVeh = null;
  let elapsed = 0;
  let streamTimer = 0.85;
  let disposed = false;

  fetch(dataBase + 'master_plan_pack.json')
    .then((r) => (r.ok ? r.json() : null))
    .then((j) => {
      if (!disposed && j && j.cells) pack = j;
    })
    .catch((e) => console.warn('bgrade master_plan_pack fetch', e));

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
      mountedVeh = null;
      v.doorTarget = 0;
      const worldExit = v.exitOffset.clone().applyAxisAngle(new THREE.Vector3(0, 1, 0), v.rotY).add(v.group.position);
      pos.set(worldExit.x, sampleGround(worldExit.x, worldExit.z), worldExit.z);
      if (player) player.visible = true;
      return;
    }
    if (nearVeh) {
      mountedVeh = nearVeh;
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

  const onKeyDown = (e) => {
    if (e.key !== 'e' && e.key !== 'E') return;
    if (!mountedVeh && typeof canInteract === 'function' && !canInteract()) return;
    if (mountedVeh || nearVeh) toggleBoard();
  };
  btn.addEventListener('click', toggleBoard);
  window.addEventListener('keydown', onKeyDown);

  function spawnGantry(key, x, z, rotY, span, roadName, crossName) {
    if (activeGantries.has(key)) return;
    activeGantries.set(key, { pending: true });
    loadProto('models/furniture/fu_sign_gantry_rig.glb').then((proto) => {
      if (disposed || !proto || !activeGantries.has(key)) return;
      const g = proto.scene.clone(true);
      g.name = key;
      const scale = Math.max(3.6, span / 1.85);
      g.scale.setScalar(scale);
      const footY = sampleFootprintMinY(sampleGround, x, z, rotY, span * 0.48, 0.8);
      const yOff = -proto.minY * scale;
      g.position.set(x, (Number.isFinite(footY) ? footY : sampleGround(x, z)) + yOff, z);
      g.rotation.y = rotY + Math.PI;
      const texL = makeRoadSignTexture(roadName || '市区主干道', 'STRAIGHT AHEAD', 'UP', 'left');
      const texR = makeRoadSignTexture(crossName || '前方路口', 'CROSS STREET', 'RIGHT', 'right');
      const clonedMats = [];
      g.traverse((o) => {
        if (!o.isMesh) return;
        if (o.name === 'SignBoard_L' || o.name === 'SignBoard_R') {
          const tex = o.name === 'SignBoard_L' ? texL : texR;
          o.material = o.material.clone();
          o.material.map = tex;
          o.material.emissiveMap = tex;
          o.material.emissive = new THREE.Color(0xffffff);
          o.material.emissiveIntensity = 0.25;
          o.material.needsUpdate = true;
          clonedMats.push(o.material);
        }
      });
      root.add(g);
      activeGantries.set(key, { group: g, x, z, clonedMats });
    });
  }

  function spawnSignal(key, x, z, rotY, phase) {
    if (activeSignals.has(key)) return;
    activeSignals.set(key, { pending: true });
    loadProto('models/furniture/fu_signal_ped_rig.glb').then((proto) => {
      if (disposed || !proto || !activeSignals.has(key)) return;
      const g = proto.scene.clone(true);
      g.name = key;
      const scale = 1.63;
      g.scale.setScalar(scale);
      g.position.set(x, sampleGround(x, z) - proto.minY * scale, z);
      g.rotation.y = rotY;
      const rec = { group: g, x, z, phase, lastSec: -1, lastHalf: -1, matCnt: null, matRed: null, matGrn: null, clonedMats: [] };
      g.traverse((o) => {
        if (!o.isMesh) return;
        if (o.name === 'Lamp_Countdown') {
          o.material = o.material.clone();
          rec.matCnt = o.material;
          rec.clonedMats.push(o.material);
        } else if (o.name === 'Lamp_Red') {
          o.material = o.material.clone();
          rec.matRed = o.material;
          rec.clonedMats.push(o.material);
        } else if (o.name === 'Lamp_Green') {
          o.material = o.material.clone();
          rec.matGrn = o.material;
          rec.clonedMats.push(o.material);
        }
      });
      root.add(g);
      activeSignals.set(key, rec);
    });
  }

  function spawnStaticProp(map, key, relPath, x, z, rotY, scale, footprint = null) {
    if (map.has(key)) return;
    map.set(key, { pending: true });
    loadProto(relPath).then((proto) => {
      if (disposed || !proto || !map.has(key)) return;
      const g = proto.scene.clone(true);
      g.name = key;
      g.scale.setScalar(scale);
      const y = footprint
        ? sampleFootprintMinY(sampleGround, x, z, rotY, footprint[0], footprint[1])
        : sampleGround(x, z);
      const yOff = -proto.minY * scale;
      g.position.set(x, (Number.isFinite(y) ? y : sampleGround(x, z)) + yOff, z);
      g.rotation.y = rotY;
      root.add(g);
      map.set(key, { group: g, x, z });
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
      const pose = computeSlopePose(sampleGround, x, z, rotY, halfWb, halfTr);
      g.position.set(x, pose.y - proto.minY * scale, z);
      g.rotation.order = 'YXZ';
      g.rotation.set(-pose.pitch, rotY + Math.PI, -pose.roll);
      root.add(g);
      activeStaticVehs.set(key, { group: g, x, z });
    });
  }

  function spawnEnterableVehicle(id, kind, label, relPath, x, z, rotY, doorNames, seatName, exitOffset, halfWb, halfTr) {
    if (enterableVehicles.has(id)) return;
    enterableVehicles.set(id, { pending: true });
    loadProto(relPath).then((proto) => {
      if (disposed || !proto || !enterableVehicles.has(id)) return;
      const g = proto.scene.clone(true);
      g.name = id;
      const pose = computeSlopePose(sampleGround, x, z, rotY, halfWb, halfTr);
      g.position.set(x, pose.y - proto.minY, z);
      g.rotation.order = 'YXZ';
      g.rotation.set(pose.pitch, rotY, pose.roll);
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
        label,
        group: g,
        x,
        z,
        rotY,
        doors,
        seatNode,
        exitOffset,
        doorOpen: 0,
        doorTarget: 0,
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

  function updateCityStreaming() {
    if (!pack || !pack.cells) return;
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
            if (d < 160) candSig.push({ key: `sig-${x.toFixed(0)}-${z.toFixed(0)}`, x, z, yaw, d, phase: (i * 7) % 43 });
          }
        }

        if (cell.bs) {
          for (let i = 0; i + 2 < cell.bs.length; i += 3) {
            const x = cell.bs[i] * 0.1;
            const z = cell.bs[i + 1] * 0.1;
            const yaw = cell.bs[i + 2] * 0.01 - Math.PI * 0.5;
            const d = Math.hypot(pos.x - x, pos.z - z);
            if (d < 180) candStop.push({ key: `bs-${x.toFixed(0)}-${z.toFixed(0)}`, x, z, yaw, d });
          }
        }

        if (cell.b) {
          for (let i = 0; i + 2 < cell.b.length; i += 3) {
            const x = cell.b[i] * 0.1;
            const z = cell.b[i + 1] * 0.1;
            const yaw = cell.b[i + 2] * 0.01 - Math.PI * 0.5;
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

    candGan.sort((a, b) => a.d - b.d);
    for (const c of candGan.slice(0, 4)) spawnGantry(c.key, c.x, c.z, c.yaw, c.span, c.road, c.cross);

    candSig.sort((a, b) => a.d - b.d);
    for (const c of candSig.slice(0, 8)) spawnSignal(c.key, c.x, c.z, c.yaw, c.phase);

    candStop.sort((a, b) => a.d - b.d);
    for (const c of candStop.slice(0, 8)) {
      spawnStaticProp(activeBusStops, c.key, 'models/furniture/fu_bus_stop_yuncheng_pbr.glb', c.x, c.z, c.yaw, 1.95, [1.15, 0.55]);
    }

    candBin.sort((a, b) => a.d - b.d);
    for (const c of candBin.slice(0, 12)) {
      spawnStaticProp(activeBins, c.key, 'models/furniture/fu_bin_yuncheng_pbr_clean.glb', c.x, c.z, c.yaw, 0.95);
    }

    candLamp.sort((a, b) => a.d - b.d);
    for (const c of candLamp.slice(0, 14)) {
      spawnStaticProp(activeLamps, c.key, 'models/furniture/fu_lamp_garden_yuncheng_pbr_clean.glb', c.x, c.z, c.yaw, 1.85);
    }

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
          1.0
        );
      } else {
        spawnSlopeVehicle(c.key, 'models/vehicles/veh_bus_dayun_yuncheng_pbr_clean.glb', c.x, c.z, c.yaw, 5.2, 2.6, 1.0);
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
          0.78
        );
      } else {
        spawnSlopeVehicle(c.key, 'models/vehicles/veh_taxi_qinev_yuncheng_pbr_clean.glb', c.x, c.z, c.yaw, 2.35, 1.35, 0.78);
      }
    }

    evictFar(activeGantries, 280);
    evictFar(activeSignals, 220);
    evictFar(activeBusStops, 220);
    evictFar(activeBins, 150);
    evictFar(activeLamps, 180);
    evictFar(activeStaticVehs, 260);
    evictFar(enterableVehicles, 340, (_, rec) => rec === mountedVeh);

    window.__bgradeStats = {
      packVersion: pack.v || 1,
      packCells: Object.keys(pack.cells).length,
      gantries: activeGantries.size,
      signals: activeSignals.size,
      busStops: activeBusStops.size,
      bins: activeBins.size,
      lamps: activeLamps.size,
      enterableVehicles: enterableVehicles.size,
      staticFleet: activeStaticVehs.size,
    };
  }

  function updateSignals() {
    const cycle = 43;
    for (const s of activeSignals.values()) {
      if (s.pending) continue;
      const halfStep = Math.floor((elapsed + s.phase) * 2) % (cycle * 2);
      if (halfStep === s.lastHalf) continue;
      s.lastHalf = halfStep;
      const t = Math.floor(halfStep / 2);
      const isGreen = t < 23;
      const blinkOff = t >= 20 && t < 23 && (halfStep % 2 === 1);
      if (t !== s.lastSec) {
        s.lastSec = t;
        const remain = isGreen ? 23 - t : cycle - t;
        const hex = isGreen ? '#24f57a' : '#ff3b30';
        if (s.matCnt) {
          const tex = makeCountdownTexture(remain, hex);
          s.matCnt.map = tex;
          s.matCnt.emissiveMap = tex;
          s.matCnt.emissive = new THREE.Color(0xffffff);
          s.matCnt.emissiveIntensity = 2.0;
          s.matCnt.needsUpdate = true;
        }
        if (s.matRed) {
          s.matRed.emissiveIntensity = isGreen ? 0.0 : 2.2;
          s.matRed.color.setHex(isGreen ? 0x1a0808 : 0xffffff);
        }
      }
      if (s.matGrn) {
        const on = isGreen && !blinkOff;
        s.matGrn.emissiveIntensity = on ? 1.8 : 0.0;
        s.matGrn.color.setHex(on ? 0xffffff : 0x081a0c);
      }
    }
  }

  function update(dt) {
    if (disposed) return;
    elapsed += dt;
    streamTimer += dt;
    if (streamTimer >= 0.9) {
      streamTimer = 0;
      updateCityStreaming();
    }
    updateSignals();

    nearVeh = null;
    let bestD = 5.2;
    for (const v of enterableVehicles.values()) {
      if (v.pending) continue;
      const d = Math.hypot(pos.x - v.group.position.x, pos.z - v.group.position.z);
      if (d < bestD) {
        bestD = d;
        nearVeh = v;
      }
      const want = mountedVeh === v ? 1 : d < 4.5 ? 0.9 : 0;
      v.doorTarget = want;
      v.doorOpen += (v.doorTarget - v.doorOpen) * Math.min(1, dt * 6);
      const maxAng = v.kind === 'bus' ? 1.38 : 0.95;
      for (const dr of v.doors) {
        dr.node.rotation.y = dr.baseRotY + dr.sign * maxAng * v.doorOpen;
      }
    }

    if (mountedVeh) {
      const seatPos = new THREE.Vector3();
      if (mountedVeh.seatNode) {
        mountedVeh.seatNode.getWorldPosition(seatPos);
      } else {
        seatPos.copy(mountedVeh.group.position).add(new THREE.Vector3(0, 0.9, 0));
      }
      pos.copy(seatPos);
      btn.textContent = `按 E 下车 · ${mountedVeh.label}`;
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
    window.removeEventListener('keydown', onKeyDown);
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

  const api = { update, toggleBoard, dispose, get mounted() { return !!mountedVeh; }, activeGantries, activeSignals, enterableVehicles };
  window.__bgradeInteract = api;
  return api;
}
