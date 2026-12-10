// B-grade interactive Yuncheng assets (?sl=1):
// 1. Dynamic street-name gantry (fu_sign_gantry_rig.glb -> CanvasTexture on SignBoard_L / SignBoard_R)
// 2. Live pedestrian traffic signal (fu_signal_ped_rig.glb -> Lamp_Countdown / Lamp_Red / Lamp_Green cycle)
// 3. Enterable Dayun electric bus (veh_bus_dayun_b_grade.glb) & BYD Qin EV taxi (veh_taxi_qinev_b_grade.glb)
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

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

export function makeRoadSignTexture(zh, en, arrowDir = 'UP', arrowSide = 'left') {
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
  return tex;
}

function makeCountdownTexture(sec, colorHex) {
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
  return tex;
}

const GANTRY_SPECS = [
  {
    id: 'gantry-jiefang-hongqi',
    x: -14.0,
    z: -25.0,
    rotY: 0.0,
    scale: 4.8,
    left: { zh: '解放中路', en: 'JIEFANG ZHONGLU', dir: 'UP', side: 'left' },
    right: { zh: '红旗东街', en: 'HONGQI DONGJIE', dir: 'RIGHT', side: 'right' },
  },
  {
    id: 'gantry-hedong-xueyuan',
    x: 92.0,
    z: -48.0,
    rotY: Math.PI * 0.5,
    scale: 4.8,
    left: { zh: '河东东街', en: 'HEDONG DONGJIE', dir: 'UP', side: 'left' },
    right: { zh: '学苑北路', en: 'XUEYUAN BEILU', dir: 'LEFT', side: 'right' },
  },
];

const SIGNAL_SPECS = [
  { id: 'sig-zhonglou-e', x: -6.2, z: -29.5, rotY: 0.0, phase: 0 },
  { id: 'sig-zhonglou-w', x: -22.2, z: -29.5, rotY: Math.PI, phase: 22 },
];

const VEHICLE_SPECS = [
  {
    id: 'bus-dayun-1',
    kind: 'bus',
    label: '运城 1 路大运纯电公交',
    file: 'models/vehicles/veh_bus_dayun_b_grade.glb',
    x: -25.5,
    z: -33.5,
    rotY: Math.PI * 0.5,
    doorNames: ['Door_Front_L', 'Door_Front_R', 'Door_Mid_L', 'Door_Mid_R'],
    seatName: 'Seat_Pass_01',
    exitOffset: new THREE.Vector3(2.1, 0, 3.8),
  },
  {
    id: 'taxi-qinev-1',
    kind: 'taxi',
    label: '运城比亚迪秦 EV 出租车',
    file: 'models/vehicles/veh_taxi_qinev_b_grade.glb',
    x: -17.5,
    z: -33.5,
    rotY: Math.PI * 0.5,
    doorNames: ['Door_FL', 'Door_FR', 'Door_RL', 'Door_RR'],
    seatName: 'Seat_Pass_FR',
    exitOffset: new THREE.Vector3(1.6, 0, 0.2),
  },
];

export function initBGradeInteract({ scene, pos, player, heightAt, base = './' }) {
  const loader = new GLTFLoader();
  const root = new THREE.Group();
  root.name = 'BGradeInteractRoot';
  scene.add(root);

  // main.js passes BASE ending in '/data/'; static models live at '<BASE_URL>/models/...'
  const cleanBase = base.replace(/\/data\/?$/, '/').replace(/\/?$/, '/');
  const signals = [];
  const vehicles = [];
  let mountedVeh = null;
  let nearVeh = null;
  let elapsed = 0;

  // Compact interactive prompt pill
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
      pos.set(worldExit.x, heightAt(worldExit.x, worldExit.z), worldExit.z);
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
    }
  }

  btn.addEventListener('click', toggleBoard);
  const onKeyDown = (e) => {
    if (e.key === 'e' || e.key === 'E') {
      if (mountedVeh || nearVeh) toggleBoard();
    }
  };
  window.addEventListener('keydown', onKeyDown);

  // 1. Load dynamic road-sign gantries
  loader.load(
    cleanBase + 'models/furniture/fu_sign_gantry_rig.glb',
    (gltf) => {
      for (const spec of GANTRY_SPECS) {
        const g = gltf.scene.clone(true);
        g.name = spec.id;
        g.scale.setScalar(spec.scale);
        g.position.set(spec.x, heightAt(spec.x, spec.z), spec.z);
        g.rotation.y = spec.rotY;

        const texL = makeRoadSignTexture(spec.left.zh, spec.left.en, spec.left.dir, spec.left.side);
        const texR = makeRoadSignTexture(spec.right.zh, spec.right.en, spec.right.dir, spec.right.side);
        g.traverse((o) => {
          if (!o.isMesh) return;
          if (o.name === 'SignBoard_L') {
            o.material = o.material.clone();
            o.material.map = texL;
            o.material.emissiveMap = texL;
            o.material.emissive = new THREE.Color(0xffffff);
            o.material.emissiveIntensity = 0.22;
            o.material.needsUpdate = true;
          } else if (o.name === 'SignBoard_R') {
            o.material = o.material.clone();
            o.material.map = texR;
            o.material.emissiveMap = texR;
            o.material.emissive = new THREE.Color(0xffffff);
            o.material.emissiveIntensity = 0.22;
            o.material.needsUpdate = true;
          }
        });
        root.add(g);
      }
    },
    undefined,
    (err) => console.warn('bgrade gantry load failed', err)
  );

  // 2. Load controllable pedestrian traffic signals
  loader.load(
    cleanBase + 'models/furniture/fu_signal_ped_rig.glb',
    (gltf) => {
      for (const spec of SIGNAL_SPECS) {
        const g = gltf.scene.clone(true);
        g.name = spec.id;
        g.scale.setScalar(1.63);
        g.position.set(spec.x, heightAt(spec.x, spec.z), spec.z);
        g.rotation.y = spec.rotY;

        const rec = { group: g, phase: spec.phase, lastSec: -1, matCnt: null, matRed: null, matGrn: null };
        g.traverse((o) => {
          if (!o.isMesh) return;
          if (o.name === 'Lamp_Countdown') {
            o.material = o.material.clone();
            rec.matCnt = o.material;
          } else if (o.name === 'Lamp_Red') {
            o.material = o.material.clone();
            rec.matRed = o.material;
          } else if (o.name === 'Lamp_Green') {
            o.material = o.material.clone();
            rec.matGrn = o.material;
          }
        });
        root.add(g);
        signals.push(rec);
      }
    },
    undefined,
    (err) => console.warn('bgrade signal load failed', err)
  );

  // 3. Load enterable Dayun Bus & BYD Qin EV Taxi
  for (const spec of VEHICLE_SPECS) {
    loader.load(
      cleanBase + spec.file,
      (gltf) => {
        const g = gltf.scene;
        g.name = spec.id;
        g.position.set(spec.x, heightAt(spec.x, spec.z), spec.z);
        g.rotation.y = spec.rotY;
        const doors = [];
        let seatNode = null;
        g.traverse((o) => {
          if (spec.doorNames.includes(o.name)) {
            doors.push({ node: o, baseRotY: o.rotation.y, sign: o.name.endsWith('_L') || o.name.endsWith('FL') || o.name.endsWith('RL') ? -1 : 1 });
          }
          if (o.name === spec.seatName) seatNode = o;
        });
        root.add(g);
        vehicles.push({
          ...spec,
          group: g,
          doors,
          seatNode,
          doorOpen: 0,
          doorTarget: 0,
        });
      },
      undefined,
      (err) => console.warn('bgrade vehicle load failed', spec.id, err)
    );
  }

  function updateSignals() {
    const cycle = 43; // 20s green + 3s green blink + 20s red
    for (const s of signals) {
      const t = Math.floor(elapsed + s.phase) % cycle;
      if (t === s.lastSec) continue;
      s.lastSec = t;
      const isGreen = t < 23;
      const blinkOff = t >= 20 && t < 23 && Math.floor(elapsed * 2) % 2 === 1;
      const remain = isGreen ? 23 - t : cycle - t;
      const hex = isGreen ? '#24f57a' : '#ff3b30';
      if (s.matCnt) {
        const tex = makeCountdownTexture(remain, hex);
        if (s.matCnt.map) s.matCnt.map.dispose();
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
      if (s.matGrn) {
        const on = isGreen && !blinkOff;
        s.matGrn.emissiveIntensity = on ? 1.8 : 0.0;
        s.matGrn.color.setHex(on ? 0xffffff : 0x081a0c);
      }
    }
  }

  function update(dt) {
    elapsed += dt;
    updateSignals();

    nearVeh = null;
    let bestD = 5.2;
    for (const v of vehicles) {
      const dx = pos.x - v.group.position.x;
      const dz = pos.z - v.group.position.z;
      const d = Math.hypot(dx, dz);
      if (d < bestD) {
        bestD = d;
        nearVeh = v;
      }
      // Auto-open doors slightly when player walks close, or stay open when mounted
      const want = mountedVeh === v ? 1 : d < 4.5 ? 0.9 : 0;
      v.doorTarget = want;
      v.doorOpen += (v.doorTarget - v.doorOpen) * Math.min(1, dt * 6);
      const maxAng = v.kind === 'bus' ? 1.38 : 0.95;
      for (const dr of v.doors) {
        dr.node.rotation.y = dr.baseRotY + dr.sign * maxAng * v.doorOpen;
      }
    }

    if (mountedVeh && mountedVeh.seatNode) {
      const seatPos = new THREE.Vector3();
      mountedVeh.seatNode.getWorldPosition(seatPos);
      pos.copy(seatPos);
      btn.textContent = `按 E 下车 · ${mountedVeh.label}`;
      btn.style.display = 'block';
    } else if (nearVeh) {
      btn.textContent = `按 E 开门上车 · ${nearVeh.label}`;
      btn.style.display = 'block';
    } else {
      btn.style.display = 'none';
    }
  }

  const api = { update, vehicles, signals, toggleBoard };
  window.__bgradeInteract = api;
  return api;
}
