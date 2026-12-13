// City-wide B-grade & Task6 PBR interactive asset planner + streamer (?sl=1)
// Reads data/master_plan_pack.json (881 cells: 119 intersections, 477 bus stops, 3000 bins)
// and streams high-detail GLBs around the player while keeping FPS smooth:
//   - fu_sign_gantry_rig.glb: dynamic CanvasTexture street names at major intersections
//   - fu_signal_ped_rig.glb: live 43s red/green/countdown pedestrian signals at intersections
//   - fu_bus_stop_yuncheng_pbr.glb: Yuncheng modern bus shelters at 477 bus stops
//   - fu_bin_yuncheng_pbr_clean.glb: Yuncheng classification trash bins at 3000 curbside spots
//   - fu_lamp_garden_yuncheng_pbr_clean.glb: pedestrian plaza & commercial street garden lamps
//   - veh_bus_dayun_b_grade.glb / veh_taxi_qinev_b_grade.glb: enterable B-grade vehicles at 8 hubs
//   - veh_bus_dayun_yuncheng_pbr_clean.glb / veh_taxi_qinev_yuncheng_pbr_clean.glb: parked static fleet
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';

const CELL = 500;

const YUNCHENG_STREET_PAIRS = [
  { left: { zh: '解放中路', en: 'JIEFANG ZHONGLU', dir: 'UP', side: 'left' }, right: { zh: '红旗东街', en: 'HONGQI DONGJIE', dir: 'RIGHT', side: 'right' } },
  { left: { zh: '河东东街', en: 'HEDONG DONGJIE', dir: 'UP', side: 'left' }, right: { zh: '学苑北路', en: 'XUEYUAN BEILU', dir: 'LEFT', side: 'right' } },
  { left: { zh: '禹都大道', en: 'YUDU DADAO', dir: 'UP', side: 'left' }, right: { zh: '人民北路', en: 'RENMIN BEILU', dir: 'RIGHT', side: 'right' } },
  { left: { zh: '工农东街', en: 'GONGNONG DONGJIE', dir: 'UP', side: 'left' }, right: { zh: '槐东南路', en: 'HUAIDONG NANLU', dir: 'LEFT', side: 'right' } },
  { left: { zh: '圣惠南路', en: 'SHENGHUI NANLU', dir: 'UP', side: 'left' }, right: { zh: '条山街', en: 'TIAOSHAN JIE', dir: 'RIGHT', side: 'right' } },
  { left: { zh: '中银大道', en: 'ZHONGYIN DADAO', dir: 'UP', side: 'left' }, right: { zh: '铺安街', en: 'PUAN JIE', dir: 'LEFT', side: 'right' } },
  { left: { zh: '机场大道', en: 'JICHANG DADAO', dir: 'UP', side: 'left' }, right: { zh: '陶朱公街', en: 'TAOZHUGONG JIE', dir: 'RIGHT', side: 'right' } },
  { left: { zh: '魏风街', en: 'WEIFENG JIE', dir: 'UP', side: 'left' }, right: { zh: '库东路', en: 'KUDONG LU', dir: 'LEFT', side: 'right' } },
];

// 8 core Yuncheng hubs with enterable B-grade Dayun Bus + BYD Qin EV Taxi
const HUB_VEHICLES = [
  { id: 'hub-zhonglou', name: '钟楼广场', bx: -25.5, bz: -33.5, byaw: Math.PI * 0.5, tx: -17.5, tz: -33.5, tyaw: Math.PI * 0.5 },
  { id: 'hub-gulou', name: '运城鼓楼', bx: 304.0, bz: -58.0, byaw: 0.0, tx: 308.0, tz: -66.0, tyaw: 0.0 },
  { id: 'hub-nanfeng', name: '南风广场', bx: 626.0, bz: -1412.0, byaw: Math.PI * 0.5, tx: 636.0, tz: -1412.0, tyaw: Math.PI * 0.5 },
  { id: 'hub-station', name: '运城站', bx: -532.0, bz: -1248.0, byaw: Math.PI * 0.5, tx: -522.0, tz: -1248.0, tyaw: Math.PI * 0.5 },
  { id: 'hub-wanda', name: '运城万达', bx: 2956.0, bz: -3078.0, byaw: 0.25, tx: 2968.0, tz: -3075.0, tyaw: 0.25 },
  { id: 'hub-museum', name: '运城博物馆', bx: 3224.0, bz: -2602.0, byaw: 0.32, tx: 3236.0, tz: -2598.0, tyaw: 0.32 },
  { id: 'hub-northstation', name: '运城北站', bx: -1208.0, bz: -9332.0, byaw: Math.PI * 0.5, tx: -1198.0, tz: -9332.0, tyaw: Math.PI * 0.5 },
  { id: 'hub-airport', name: '运城机场', bx: 4130.0, bz: -11298.0, byaw: Math.PI * 0.5, tx: 4142.0, tz: -11298.0, tyaw: Math.PI * 0.5 },
];

// Curated pedestrian plaza garden lamps along Zhonglou / 盬街 corridor
const PLAZA_LAMPS = [
  [-9.5, -38.0], [-20.5, -38.0],
  [-9.5, -28.0], [-20.5, -28.0],
  [-9.5, -18.0], [-20.5, -18.0],
  [635.0, -1425.0], [652.0, -1425.0],
];

// Hero Zhonglou entrance gantry (rotated Math.PI so text faces south toward spawn!) + pedestrian signals
const HERO_GANTRIES = [
  {
    id: 'hero-gantry-zhonglou',
    x: -14.0,
    z: -25.0,
    rotY: Math.PI,
    scale: 4.8,
    pairIdx: 0,
  },
];

const HERO_SIGNALS = [
  { id: 'hero-sig-zhonglou-e', x: -6.2, z: -29.5, rotY: Math.PI, phase: 0 },
  { id: 'hero-sig-zhonglou-w', x: -22.2, z: -29.5, rotY: Math.PI, phase: 22 },
];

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
export function makeRoadSignTexture(zh, en, arrowDir = 'UP', arrowSide = 'left') {
  const key = `${zh}|${en}|${arrowDir}|${arrowSide}`;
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
  ctx.font = 'bold 60px "Microsoft YaHei", "PingFang SC", sans-serif';
  ctx.fillText(zh, textX, 102);
  ctx.fillStyle = '#e1f0ff';
  ctx.font = 'bold 21px Arial, sans-serif';
  ctx.fillText(en, textX, 174);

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

export function initBGradeInteract({ scene, pos, player, heightAt, groundAt, base = './' }) {
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  const root = new THREE.Group();
  root.name = 'BGradeInteractRoot';
  scene.add(root);

  // main.js passes BASE ending in '/data/'; static models live at '<BASE_URL>/models/...'
  const modelBase = base.replace(/\/data\/?$/, '/').replace(/\/?$/, '/');
  const dataBase = modelBase + 'data/';

  // Accurate ground height including raised Zhonglou Plaza stone slab (+0.18m)
  function sampleGround(x, z) {
    const baseY = typeof groundAt === 'function' ? groundAt(x, z) : heightAt(x, z);
    const inZhonglouPlaza = Math.abs(x) < 42 && z > -55 && z < 35;
    return inZhonglouPlaza ? baseY + 0.18 : baseY;
  }

  // Prototype GLB cache (each GLB fetched at most once!)
  const protoCache = new Map();
  const protoPending = new Map();
  function loadProto(relPath) {
    if (protoCache.has(relPath)) return Promise.resolve(protoCache.get(relPath));
    if (protoPending.has(relPath)) return protoPending.get(relPath);
    const p = new Promise((resolve) => {
      loader.load(
        modelBase + relPath,
        (gltf) => {
          protoCache.set(relPath, gltf.scene);
          protoPending.delete(relPath);
          resolve(gltf.scene);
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

  // Active streamed instance maps (key -> record)
  const activeGantries = new Map();
  const activeSignals = new Map();
  const activeBusStops = new Map();
  const activeBins = new Map();
  const activeLamps = new Map();
  const activeStaticVehs = new Map();
  const enterableVehicles = new Map(); // id -> vehicle rec

  let pack = null;
  let mountedVeh = null;
  let nearVeh = null;
  let elapsed = 0;
  let streamTimer = 0.85; // trigger immediately on first frames

  // Fetch city-wide 881-cell master plan (cached by browser alongside cityassembler.js)
  fetch(dataBase + 'master_plan_pack.json')
    .then((r) => (r.ok ? r.json() : null))
    .then((j) => {
      if (j && j.cells) pack = j;
    })
    .catch((e) => console.warn('bgrade master_plan_pack fetch', e));

  // Compact interactive boarding prompt pill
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

  // Reusable object pool for static high-frequency GLB props (shared BufferGeometry & Material)
  const propPool = new Map();
  const acquireProp = (relPath, proto) => {
    const list = propPool.get(relPath);
    if (list && list.length) {
      const g = list.pop();
      g.visible = true;
      return g;
    }
    return proto.clone(true);
  };
  const releaseProp = (relPath, g) => {
    if (!relPath || !g) return;
    g.visible = false;
    let list = propPool.get(relPath);
    if (!list) { list = []; propPool.set(relPath, list); }
    if (list.length < 24) list.push(g);
  };

  let nearVehDist = Infinity;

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
      const seatPos = new THREE.Vector3();
      if (mountedVeh.seatNode) {
        mountedVeh.seatNode.getWorldPosition(seatPos);
      } else {
        seatPos.copy(mountedVeh.group.position).add(new THREE.Vector3(0, 0.9, 0));
      }
      pos.copy(seatPos);
      if (player) player.visible = false;
    }
  }

  btn.addEventListener('click', toggleBoard);
  // Note: E-key is arbitrated centrally in main.js ctl.onKey so bgrade and veh/interact never fight over E

  function spawnGantry(key, x, z, rotY, scale, pairIdx) {
    if (activeGantries.has(key)) return;
    activeGantries.set(key, { pending: true });
    loadProto('models/furniture/fu_sign_gantry_rig.glb').then((proto) => {
      if (!proto || !activeGantries.has(key)) return;
      const g = proto.clone(true);
      g.name = key;
      g.scale.setScalar(scale);
      g.position.set(x, sampleGround(x, z), z);
      g.rotation.y = rotY;
      const pair = YUNCHENG_STREET_PAIRS[Math.abs(pairIdx) % YUNCHENG_STREET_PAIRS.length];
      const texL = makeRoadSignTexture(pair.left.zh, pair.left.en, pair.left.dir, pair.left.side);
      const texR = makeRoadSignTexture(pair.right.zh, pair.right.en, pair.right.dir, pair.right.side);
      const clonedMats = [];
      g.traverse((o) => {
        if (!o.isMesh) return;
        if (o.name === 'SignBoard_L') {
          o.material = o.material.clone();
          o.material.map = texL;
          o.material.emissiveMap = texL;
          o.material.emissive = new THREE.Color(0xffffff);
          o.material.emissiveIntensity = 0.25;
          o.material.needsUpdate = true;
          clonedMats.push(o.material);
        } else if (o.name === 'SignBoard_R') {
          o.material = o.material.clone();
          o.material.map = texR;
          o.material.emissiveMap = texR;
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
      if (!proto || !activeSignals.has(key)) return;
      const g = proto.clone(true);
      g.name = key;
      g.scale.setScalar(1.63);
      g.position.set(x, sampleGround(x, z), z);
      g.rotation.y = rotY;
      const clonedMats = [];
      const rec = { group: g, x, z, phase, lastSec: -1, lastHalfStep: -1, matCnt: null, matRed: null, matGrn: null, clonedMats };
      g.traverse((o) => {
        if (!o.isMesh) return;
        if (o.name === 'Lamp_Countdown') {
          o.material = o.material.clone();
          rec.matCnt = o.material;
          clonedMats.push(o.material);
        } else if (o.name === 'Lamp_Red') {
          o.material = o.material.clone();
          rec.matRed = o.material;
          clonedMats.push(o.material);
        } else if (o.name === 'Lamp_Green') {
          o.material = o.material.clone();
          rec.matGrn = o.material;
          clonedMats.push(o.material);
        }
      });
      root.add(g);
      activeSignals.set(key, rec);
    });
  }

  function spawnStaticProp(map, key, relPath, x, z, rotY, scale) {
    if (map.has(key)) return;
    map.set(key, { pending: true });
    loadProto(relPath).then((proto) => {
      if (!proto || !map.has(key)) return;
      const g = acquireProp(relPath, proto);
      g.name = key;
      g.scale.setScalar(scale);
      g.position.set(x, sampleGround(x, z), z);
      g.rotation.y = rotY;
      root.add(g);
      map.set(key, { group: g, x, z, poolKey: relPath });
    });
  }

  function spawnEnterableVehicle(id, kind, label, relPath, x, z, rotY, doorNames, seatName, exitOffset) {
    if (enterableVehicles.has(id)) return;
    enterableVehicles.set(id, { pending: true });
    loadProto(relPath).then((proto) => {
      if (!proto || !enterableVehicles.has(id)) return;
      const g = proto.clone(true);
      g.name = id;
      g.position.set(x, sampleGround(x, z), z);
      g.rotation.y = rotY;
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
        if (rec.group) root.remove(rec.group);
        if (rec.clonedMats) {
          for (const m of rec.clonedMats) m.dispose();
        }
        if (rec.poolKey && rec.group) {
          releaseProp(rec.poolKey, rec.group);
        }
        map.delete(k);
      }
    }
  }

  function updateCityStreaming() {
    // 1. Hero Zhonglou entrance gantry + signals (always within 260m of Zhonglou)
    for (const h of HERO_GANTRIES) {
      if (Math.hypot(pos.x - h.x, pos.z - h.z) < 260) {
        spawnGantry(h.id, h.x, h.z, h.rotY, h.scale, h.pairIdx);
      }
    }
    for (const hs of HERO_SIGNALS) {
      if (Math.hypot(pos.x - hs.x, pos.z - hs.z) < 200) {
        spawnSignal(hs.id, hs.x, hs.z, hs.rotY, hs.phase);
      }
    }

    // 2. Pedestrian plaza garden lamps
    PLAZA_LAMPS.forEach(([lx, lz], idx) => {
      if (Math.hypot(pos.x - lx, pos.z - lz) < 150) {
        spawnStaticProp(activeLamps, `lamp-${idx}`, 'models/furniture/fu_lamp_garden_yuncheng_pbr_clean.glb', lx, lz, 0, 1.85);
      }
    });

    // 3. 8 Core Yuncheng Hubs -> Enterable B-grade Bus & Taxi
    for (const hub of HUB_VEHICLES) {
      if (Math.hypot(pos.x - hub.bx, pos.z - hub.bz) < 280) {
        spawnEnterableVehicle(
          `${hub.id}-bus`,
          'bus',
          `${hub.name} · 运城大运纯电公交`,
          'models/vehicles/veh_bus_dayun_b_grade.glb',
          hub.bx,
          hub.bz,
          hub.byaw,
          ['Door_Front_L', 'Door_Front_R', 'Door_Mid_L', 'Door_Mid_R'],
          'Seat_Pass_01',
          new THREE.Vector3(2.1, 0, 3.8)
        );
        spawnEnterableVehicle(
          `${hub.id}-taxi`,
          'taxi',
          `${hub.name} · 运城比亚迪秦EV出租车`,
          'models/vehicles/veh_taxi_qinev_b_grade.glb',
          hub.tx,
          hub.tz,
          hub.tyaw,
          ['Door_FL', 'Door_FR', 'Door_RL', 'Door_RR'],
          'Seat_Pass_FR',
          new THREE.Vector3(1.6, 0, 0.2)
        );
      }
    }

    // 4. City-wide 881-cell master plan streaming (intersections, bus stops, bins, static fleet)
    if (pack && pack.cells) {
      const cgx = Math.floor(pos.x / CELL);
      const cgz = Math.floor(pos.z / CELL);
      const candSig = [];
      const candGan = [];
      const candStop = [];
      const candBin = [];
      const candFleet = [];

      for (let dx = -1; dx <= 1; dx++) {
        for (let dz = -1; dz <= 1; dz++) {
          const cell = pack.cells[`${cgx + dx},${cgz + dz}`];
          if (!cell) continue;

          // Intersections (s): signals + arterial gantries
          if (cell.s) {
            for (let i = 0; i + 2 < cell.s.length; i += 3) {
              const x = cell.s[i] * 0.1;
              const z = cell.s[i + 1] * 0.1;
              const yaw = cell.s[i + 2] * 0.01;
              const d = Math.hypot(pos.x - x, pos.z - z);
              if (d < 160) candSig.push({ key: `sig-${x.toFixed(0)}-${z.toFixed(0)}`, x, z, yaw, d, phase: (i * 7) % 43 });
              if (d < 220 && d > 28 && (i / 3) % 2 === 0) {
                candGan.push({ key: `gan-${x.toFixed(0)}-${z.toFixed(0)}`, x, z, yaw, d, pairIdx: Math.abs(Math.round(x + z)) });
              }
            }
          }

          // Bus stops (bs): PBR bus shelters (12 m exclusion around busstop.js manual stops) + static v1 PBR fleet
          const manualStops = window.__busStops || [];
          if (cell.bs) {
            for (let i = 0; i + 2 < cell.bs.length; i += 3) {
              const x = cell.bs[i] * 0.1;
              const z = cell.bs[i + 1] * 0.1;
              const yaw = cell.bs[i + 2] * 0.01 - Math.PI * 0.5;
              const d = Math.hypot(pos.x - x, pos.z - z);
              const nearManual = manualStops.some((ms) => (ms.x - x) * (ms.x - x) + (ms.z - z) * (ms.z - z) < 144);
              if (d < 180 && !nearManual) candStop.push({ key: `bs-${x.toFixed(0)}-${z.toFixed(0)}`, x, z, yaw, d });
              if (d > 42 && d < 220) {
                candFleet.push({ key: `flt-${x.toFixed(0)}-${z.toFixed(0)}`, x, z, yaw, d, isBus: (i / 3) % 2 === 0 });
              }
            }
          }

          // Roadside bins (b): PBR classification trash bins, offset 0.85 m off tactile strip toward kerb edge
          if (cell.b) {
            for (let i = 0; i + 2 < cell.b.length; i += 3) {
              const yaw = cell.b[i + 2] * 0.01 - Math.PI * 0.5;
              const x = cell.b[i] * 0.1 - Math.sin(yaw) * 0.85;
              const z = cell.b[i + 1] * 0.1 - Math.cos(yaw) * 0.85;
              const d = Math.hypot(pos.x - x, pos.z - z);
              if (d < 120) candBin.push({ key: `bin-${x.toFixed(0)}-${z.toFixed(0)}`, x, z, yaw, d });
            }
          }
        }
      }

      candSig.sort((a, b) => a.d - b.d);
      for (const c of candSig.slice(0, 6)) spawnSignal(c.key, c.x, c.z, c.yaw, c.phase);

      candGan.sort((a, b) => a.d - b.d);
      for (const c of candGan.filter(g => Math.hypot(g.x - 4145.9, g.z + 11347.4) > 180 && Math.hypot(g.x + 1222.9, g.z + 9386.6) > 140).slice(0, 3)) {
        spawnGantry(c.key, c.x, c.z, c.yaw, 4.8, c.pairIdx);
      }

      candStop.sort((a, b) => a.d - b.d);
      for (const c of candStop.slice(0, 8)) {
        spawnStaticProp(activeBusStops, c.key, 'models/furniture/fu_bus_stop_yuncheng_pbr.glb', c.x, c.z, c.yaw, 2.5);
      }

      candBin.sort((a, b) => a.d - b.d);
      const pickedBins = [];
      for (const c of candBin) {
        if (pickedBins.length >= 10) break;
        if (pickedBins.some(p => Math.hypot(p.x - c.x, p.z - c.z) < 18)) continue;
        pickedBins.push(c);
        spawnStaticProp(activeBins, c.key, 'models/furniture/fu_bin_yuncheng_pbr_clean.glb', c.x, c.z, c.yaw, 0.95);
      }

      candFleet.sort((a, b) => a.d - b.d);
      const pickedFleet = [];
      for (const c of candFleet) {
        if (pickedFleet.length >= 6) break;
        const ox = c.x + Math.cos(c.yaw) * 3.4;
        const oz = c.z - Math.sin(c.yaw) * 3.4;
        if (pickedFleet.some(p => Math.hypot(p.ox - ox, p.oz - oz) < 18)) continue;
        if (HUB_VEHICLES.some(h => Math.hypot(h.bx - ox, h.bz - oz) < 24 || Math.hypot(h.tx - ox, h.tz - oz) < 24)) continue;
        pickedFleet.push({ ox, oz });
        const rel = c.isBus
          ? 'models/vehicles/veh_bus_dayun_yuncheng_pbr_clean.glb'
          : 'models/vehicles/veh_taxi_qinev_yuncheng_pbr_clean.glb';
        const scale = c.isBus ? 5.2 : 2.35;
        spawnStaticProp(activeStaticVehs, c.key, rel, ox, oz, c.yaw, scale);
      }
    }

    // Evict far objects cleanly
    evictFar(activeGantries, 280);
    evictFar(activeSignals, 220);
    evictFar(activeBusStops, 220);
    evictFar(activeBins, 150);
    evictFar(activeLamps, 180);
    evictFar(activeStaticVehs, 260);
    evictFar(enterableVehicles, 340, (_, rec) => rec === mountedVeh);

    resyncHeights();
    window.__bgradeStats = {
      packCells: pack ? Object.keys(pack.cells).length : 0,
      gantries: activeGantries.size,
      signals: activeSignals.size,
      busStops: activeBusStops.size,
      bins: activeBins.size,
      lamps: activeLamps.size,
      enterableVehicles: enterableVehicles.size,
      staticFleet: activeStaticVehs.size,
    };
  }

  function resyncHeights() {
    const maps = [activeGantries, activeSignals, activeBusStops, activeBins, activeLamps, activeStaticVehs, enterableVehicles];
    for (const m of maps) {
      for (const rec of m.values()) {
        if (!rec || rec.pending || !rec.group) continue;
        const ny = sampleGround(rec.x, rec.z);
        if (Number.isFinite(ny) && Math.abs(ny - rec.group.position.y) > 0.12 && Math.abs(ny - rec.group.position.y) < 120) {
          rec.group.position.y = ny;
        }
      }
    }
  }
  window.__syncBGradeHeights = resyncHeights;

  function updateSignals() {
    const cycle = 43;
    for (const s of activeSignals.values()) {
      if (s.pending) continue;
      const halfStep = Math.floor((elapsed + s.phase) * 2) % (cycle * 2);
      if (halfStep === s.lastHalfStep) continue;
      s.lastHalfStep = halfStep;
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
      }
      if (s.matRed) {
        s.matRed.emissiveIntensity = isGreen ? 0.0 : 2.2;
        s.matRed.color.setHex(isGreen ? 0x1a0808 : 0xffffff);
      }
      if (s.matGrn) {
        const on = isGreen && !blinkOff;
        s.matGrn.emissiveIntensity = on ? 1.8 : 0.0;
        s.matGrn.color.setHex(on ? 0xffffff : 0x081a0c);
      }
    }
  }

  function update(dt) {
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
    nearVehDist = nearVeh ? bestD : Infinity;

    if (mountedVeh) {
      const seatPos = new THREE.Vector3();
      if (mountedVeh.seatNode) {
        mountedVeh.seatNode.getWorldPosition(seatPos);
      } else {
        seatPos.copy(mountedVeh.group.position).add(new THREE.Vector3(0, 0.9, 0));
      }
      pos.copy(seatPos);
      if (player) player.visible = false;
      btn.textContent = `按 E 下车 · ${mountedVeh.label}`;
      btn.style.display = 'block';
    } else if (nearVeh) {
      btn.textContent = `按 E 开门上车 · ${nearVeh.label}`;
      btn.style.display = 'block';
    } else {
      btn.style.display = 'none';
    }
  }

  const api = {
    update,
    toggleBoard,
    isMounted: () => !!mountedVeh,
    hasTarget: () => !!(mountedVeh || nearVeh),
    getTargetDist: () => nearVehDist,
    activeGantries,
    activeSignals,
    enterableVehicles,
  };
  window.__bgradeInteract = api;
  return api;
}
