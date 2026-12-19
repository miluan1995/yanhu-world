// Strada-powered open-world driving physics, procedural WebAudio engine/road synth,
// SVG tachometer HUD, 4-mode driving cameras, and mobile touch deck.
// Toggleable via ?strada=0 (legacy kinematic loop) and ?driveaudio=0.
import * as THREE from 'three';
import { dial, outlinedSpeed, startAngle, sweep } from '../third_party/strada/instruments.js';
import { createDriveBank, buildDriveWorkletSource } from '../third_party/strada/drive-dsp.js';
import { TouchDeck, touchLayout } from '../third_party/strada/touch.js';

export const CAM_VIEWS = ['chase', 'wide', 'hood', 'cabin'];
export const CAM_LABELS = {
  chase: '追尾',
  wide: '广角',
  hood: '引擎盖',
  cabin: '驾驶舱',
};

const GEAR_RATIOS = [0, 3.15, 2.02, 1.44, 1.09, 0.86, 0.69];
const REDLINE_RPM = 6800;
const IDLE_RPM = 840;

const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
export const damp = (a, b, lambda, dt) => a + (b - a) * (1 - Math.exp(-lambda * dt));
const lerpAngle = (a, b, t) => a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * t;

export function createVehicleState(kind = 'car') {
  return {
    kind,
    vel: 0,           // signed forward speed (m/s)
    latVel: 0,        // lateral slip speed (m/s)
    yawRate: 0,       // rad/s
    heading: Math.PI,
    steer: 0,         // [-1, 1]
    throttle: 0,      // [0, 1]
    brake: 0,         // [0, 1]
    hand: 0,          // [0, 1]
    gear: 1,          // -1 = R, 1..6 = forward
    rpm: IDLE_RPM,
    shiftTimer: 0,
    downshift: false,
    pitch: 0,         // suspension pitch (rad, >0 = nose down)
    roll: 0,          // suspension roll (rad, >0 = left up)
    slip: 0,
    ax: 0,
    ay: 0,
  };
}

/**
 * Pure 120 Hz fixed-substep open-world vehicle solver adapted from Leonxlnx/Strada (MIT).
 * Keeps deterministic stability under arbitrary variable frame deltas.
 */
export function stepVehiclePhysics(st, input, dtFrame, opts = {}) {
  const kind = opts.kind || st.kind || 'car';
  st.kind = kind;
  const isCar = kind === 'car';
  const maxFwd = opts.maxSpeed ?? (isCar ? (input.run ? 32.8 : 24.5) : (input.run ? 11.2 : 7.4));
  const maxRev = isCar ? 9.5 : 3.2;
  const wetness = clamp(opts.wetness ?? 0, 0, 1);
  const grip = (isCar ? 1.0 : 0.92) * (1.0 - 0.22 * wetness);

  const subStep = 1 / 120;
  const totalDt = clamp(dtFrame || 0, 0, 0.08);
  const steps = Math.max(1, Math.min(10, Math.ceil(totalDt / subStep)));
  const dt = totalDt > 0 ? totalDt / steps : 0;

  let accelRaw = 0;
  let ayRaw = 0;

  for (let i = 0; i < steps; i++) {
    if (dt <= 0) break;
    const rawFwd = clamp(input.fwd || 0, -1, 1);
    const rawSide = clamp(input.side || 0, -1, 1); // +1 right (D), -1 left (A)
    const handTarget = input.hand ? 1 : 0;

    let gasTarget = 0;
    let brakeTarget = 0;
    let reverseDrive = false;
    if (st.vel > 0.6) {
      gasTarget = Math.max(0, rawFwd);
      brakeTarget = Math.max(0, -rawFwd);
    } else if (st.vel < -0.6) {
      reverseDrive = true;
      gasTarget = Math.max(0, -rawFwd);
      brakeTarget = Math.max(0, rawFwd);
    } else if (rawFwd < -0.15) {
      reverseDrive = true;
      gasTarget = -rawFwd;
    } else {
      gasTarget = Math.max(0, rawFwd);
    }

    st.throttle = damp(st.throttle, gasTarget, gasTarget > st.throttle ? 16 : 26, dt);
    st.brake = damp(st.brake, brakeTarget, 24, dt);
    st.hand = damp(st.hand, handTarget, handTarget > st.hand ? 14 : 9, dt);

    const speed = Math.abs(st.vel);
    const steerGain = isCar ? 1 / (1 + speed * 0.042) : 1 / (1 + speed * 0.032);
    const steerRate = rawSide === 0 ? 12.5 : rawSide * st.steer < 0 ? 11.5 : 8.2;
    st.steer = damp(st.steer, rawSide * steerGain, steerRate, dt);

    // Gear & RPM model
    if (isCar) {
      if (reverseDrive || (st.vel < -0.25 && gasTarget > 0.05)) {
        st.gear = -1;
      } else if (st.gear < 1) {
        st.gear = 1;
      }
      if (st.shiftTimer > 0) st.shiftTimer = Math.max(0, st.shiftTimer - dt);
      const speedKmh = speed * 3.6;
      if (st.gear >= 1) {
        const upKmh = [0, 26, 48, 74, 98, 126, 999][st.gear];
        const downKmh = [0, 0, 18, 37, 60, 82, 108][st.gear];
        if (speedKmh > upKmh && st.gear < 6 && st.throttle > 0.1) {
          st.gear++;
          st.shiftTimer = 0.17;
          st.downshift = false;
        } else if (speedKmh < downKmh && st.gear > 1) {
          st.gear--;
          st.shiftTimer = 0.14;
          st.downshift = true;
        }
      }
      const ratio = st.gear < 0 ? 3.2 : (GEAR_RATIOS[st.gear] || 1.0);
      const wheelRpm = (speed / (0.33 * 2 * Math.PI)) * 60 * ratio * 3.45;
      const clutchFloor = IDLE_RPM + st.throttle * (1550 + st.hand * 1400);
      const shiftFlare = st.shiftTimer > 0 && !st.downshift ? -380 : st.downshift ? 420 : 0;
      const tgtRpm = clamp(Math.max(clutchFloor, wheelRpm) + shiftFlare, IDLE_RPM, REDLINE_RPM + 120);
      st.rpm = damp(st.rpm, tgtRpm, st.shiftTimer > 0 ? 22 : 14, dt);
    } else {
      st.gear = st.vel < -0.2 ? -1 : 1;
      st.rpm = damp(st.rpm, IDLE_RPM + (speed / Math.max(1, maxFwd)) * 4200, 12, dt);
    }

    // Longitudinal forces
    const cutFactor = st.shiftTimer > 0 ? 0.25 : 1.0;
    const driveAccel = (isCar ? 9.6 : 6.8) * (input.run ? 1.18 : 1.0) * grip * cutFactor;
    const brakeDecel = (isCar ? 19.5 : 13.0) * grip;
    const drag = (isCar ? 0.011 : 0.022) * speed * speed + (isCar ? 0.22 : 0.35) * speed;
    const engineBrake = (1 - st.throttle) * (isCar ? 0.72 : 0.55);

    let ax = 0;
    if (!reverseDrive) {
      ax += st.throttle * driveAccel;
      ax -= Math.min(speed > 0.05 ? 1 : 0, 1) * (st.brake * brakeDecel + st.hand * 11.5 * grip + drag + engineBrake);
      if (st.vel > maxFwd) ax -= (st.vel - maxFwd) * 3.8;
    } else {
      ax -= st.throttle * (isCar ? 6.2 : 4.2) * grip;
      ax += Math.sign(-st.vel) * (st.brake * brakeDecel + drag + 0.4);
      if (st.vel < -maxRev) ax += (-maxRev - st.vel) * 3.8;
    }

    const prevVel = st.vel;
    st.vel += ax * dt;
    if (Math.abs(st.vel) < 0.04 && gasTarget < 0.05 && brakeTarget < 0.05) {
      st.vel = 0;
    }
    accelRaw = (st.vel - prevVel) / dt;

    // Lateral bicycle dynamics & steering yaw
    const wheelbase = isCar ? 2.68 : 1.24;
    const maxSteerAngle = isCar ? 0.52 : 0.58;
    const delta = -st.steer * maxSteerAngle; // +yaw is left turn in right-handed +Z forward
    const kinYawRate = (st.vel / wheelbase) * Math.tan(delta);
    const driftFactor = isCar ? 1 + st.hand * 0.48 : 1;
    const targetYawRate = kinYawRate * driftFactor * grip;
    st.yawRate = damp(st.yawRate, targetYawRate, isCar ? 11.5 : 14.0, dt);
    st.heading += st.yawRate * dt;

    // Lateral slip (sideslip on tight high-speed turns or handbrake)
    const centrip = st.vel * st.yawRate;
    ayRaw = centrip;
    const slipBuild = st.hand > 0.15 ? centrip * 0.24 : centrip * 0.05 * (1 - grip * 0.65);
    st.latVel = damp(st.latVel, clamp(slipBuild, -5.5, 5.5), isCar ? 6.5 : 10.0, dt);
    st.slip = clamp(Math.abs(st.latVel) / 4.2 + st.hand * (speed > 2 ? 0.42 : 0), 0, 1);

    // Body suspension pitch (dive under braking, squat on acceleration) & cornering roll
    const targetPitch = isCar
      ? clamp(-accelRaw * 0.0042, -0.055, 0.068)
      : clamp(-accelRaw * 0.0055, -0.048, 0.058);
    const targetRoll = isCar
      ? clamp(centrip * 0.0072, -0.075, 0.075)      // car leans out (+roll on left turn +yawRate)
      : clamp(-centrip * 0.036, -0.26, 0.26);       // e-bike leans into turn (-roll on left turn)
    st.pitch = damp(st.pitch, targetPitch, 9.5, dt);
    st.roll = damp(st.roll, targetRoll, 8.8, dt);
    st.ax = damp(st.ax, accelRaw, 12, dt);
    st.ay = damp(st.ay, ayRaw, 12, dt);
  }

  return {
    dx: (Math.sin(st.heading) * st.vel - Math.cos(st.heading) * st.latVel) * totalDt,
    dz: (Math.cos(st.heading) * st.vel + Math.sin(st.heading) * st.latVel) * totalDt,
    speed: Math.abs(st.vel),
    kmh: Math.abs(st.vel) * 3.6,
  };
}

function injectStyles() {
  if (document.getElementById('stradaStyle')) return;
  const st = document.createElement('style');
  st.id = 'stradaStyle';
  st.textContent = `
#stradaHud{position:fixed;right:calc(16px + env(safe-area-inset-right,0px));bottom:calc(38px + env(safe-area-inset-bottom,0px));display:none;flex-direction:column;align-items:flex-end;gap:7px;z-index:7;pointer-events:none;font-family:-apple-system,"PingFang SC","Microsoft YaHei",sans-serif}
#stradaHud.on{display:flex}
.sdGauge{position:relative;width:154px;height:154px;border-radius:50%;background:radial-gradient(circle at 50% 45%,rgba(22,30,42,.82),rgba(10,15,24,.9));border:1px solid rgba(255,255,255,.18);box-shadow:0 8px 24px rgba(0,0,0,.45);backdrop-filter:blur(8px);-webkit-backdrop-filter:blur(8px)}
.sdGauge svg.rpm{width:100%;height:100%;display:block}
.sdGauge #needle{transform-origin:132px 132px;transition:transform .04s linear}
.sdCenter{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;padding-top:16px;color:#f8fafc;text-shadow:0 1px 3px rgba(0,0,0,.7)}
.sdSpeedSvg{width:76px;height:30px;stroke:#f8fafc;stroke-width:3.6;fill:none;stroke-linecap:round;stroke-linejoin:round}
.sdMetaRow{display:flex;align-items:center;gap:6px;margin-top:2px;font-size:11px;letter-spacing:.04em;opacity:.88}
.sdGear{display:inline-flex;align-items:center;justify-content:center;min-width:20px;height:18px;padding:0 5px;border-radius:4px;background:#d8c39a;color:#181c22;font-weight:700;font-size:11px}
.sdPills{display:flex;gap:6px;pointer-events:auto}
.sdPill{background:rgba(15,22,32,.78);color:#f8fafc;border:1px solid rgba(255,255,255,.22);border-radius:999px;padding:4px 10px;font-size:12px;cursor:pointer;backdrop-filter:blur(6px);-webkit-backdrop-filter:blur(6px);transition:background .15s}
.sdPill:hover{background:rgba(216,195,154,.92);color:#151920;border-color:#d8c39a}
#stradaTouch{position:fixed;inset:0;pointer-events:none;z-index:8;display:none}
#stradaTouch.on{display:block}
#stradaTouch .touchSteer{position:fixed;left:calc(16px + env(safe-area-inset-left,0px));bottom:calc(30px + env(safe-area-inset-bottom,0px));display:flex;align-items:center;gap:8px;pointer-events:auto}
#stradaTouch .handSlide{position:relative;width:154px;height:58px;border-radius:29px;border:1px solid rgba(255,255,255,.32);background:rgba(15,22,32,.72);color:#f8fafc;display:flex;align-items:center;justify-content:space-between;padding:0 12px;touch-action:none;backdrop-filter:blur(8px);-webkit-backdrop-filter:blur(8px)}
#stradaTouch .handSlide .slideGrip{position:absolute;left:50%;top:50%;transform:translate(calc(-50% + var(--shift,0px)),-50%) rotate(var(--twist,0deg));width:44px;height:44px;border-radius:50%;background:rgba(216,195,154,.92);color:#161b22;display:flex;align-items:center;justify-content:center;box-shadow:0 2px 8px rgba(0,0,0,.4)}
#stradaTouch .steerBtn{display:none;width:54px;height:54px;border-radius:50%;border:1px solid rgba(255,255,255,.28);background:rgba(15,22,32,.74);color:#f8fafc}
#stradaTouch .touchDrive{position:fixed;right:calc(16px + env(safe-area-inset-right,0px));bottom:calc(30px + env(safe-area-inset-bottom,0px));display:flex;align-items:flex-end;gap:9px;pointer-events:auto}
#stradaTouch .pedal,#stradaTouch .handBtn{border-radius:14px;border:1px solid rgba(255,255,255,.3);background:rgba(15,22,32,.74);color:#f8fafc;display:flex;align-items:center;justify-content:center;touch-action:none;backdrop-filter:blur(8px);-webkit-backdrop-filter:blur(8px)}
#stradaTouch .handBtn{width:46px;height:54px}
#stradaTouch .pedal[data-hold="brake"]{width:62px;height:56px;color:#fda4af}
#stradaTouch .pedal[data-hold="throttle"]{width:54px;height:80px;color:#fde68a}
#stradaTouch .pressed{background:rgba(216,195,154,.92)!important;color:#161b22!important;transform:scale(.96)}
body.photo #stradaHud,body.photo #stradaTouch,body.shot #stradaHud,body.shot #stradaTouch{display:none!important}
@media (pointer:coarse),(max-width:920px),(max-height:500px){
  #stradaHud{left:calc(12px + env(safe-area-inset-left,0px));right:auto;top:calc(82px + env(safe-area-inset-top,0px));bottom:auto;align-items:flex-start;transform:scale(.68);transform-origin:top left}
}
`;
  document.head.appendChild(st);
}

export function initStradaDrive({
  pos,
  player,
  avatar = null,
  car,
  ebike,
  groundAt,
  baseGroundAt,
  pushOut,
  CITY,
  world,
  camera,
  ctl,
  isMobile = false,
  getMode,
  setMode = null,
  getHeading,
  setHeading,
  getTiltCarrier = null,
}) {
  injectStyles();

  const q = typeof location !== 'undefined' ? new URLSearchParams(location.search) : new URLSearchParams();
  const audioDisabled = q.get('driveaudio') === '0';
  const forceTouchHud = q.get('touchhud') === '1';

  const st = createVehicleState('car');
  let camView = 'chase';
  let lastDragAt = -10;
  let lastCamYaw = ctl?.yaw || 0;
  let audioMuted = audioDisabled;
  let audioCtx = null;
  let workletNode = null;
  let audioBooting = false;
  let audioFailed = false;
  let demoOverride = null;
  let externalDrive = null;
  const audioVec = new Float32Array(112);

  // Build Strada SVG gauge HUD
  const hudEl = document.createElement('div');
  hudEl.id = 'stradaHud';
  hudEl.innerHTML = `
    <div class="sdGauge">
      ${dial(7000)}
      <div class="sdCenter">
        <svg class="sdSpeedSvg" viewBox="-70 -36 140 72" aria-hidden="true"><g id="sdSpeedDigits">${outlinedSpeed(0)}</g></svg>
        <div class="sdMetaRow">
          <span class="sdGear" id="sdGear">N</span>
          <span>km/h</span>
          <span id="sdVehLabel">轿车</span>
        </div>
      </div>
    </div>
    <div class="sdPills">
      <button type="button" class="sdPill" id="sdCamBtn">视角: 追尾 (C)</button>
      <button type="button" class="sdPill" id="sdAudioBtn" aria-label="引擎声开关">${audioMuted ? '🔇' : '🔊'}</button>
    </div>
  `;
  document.body.appendChild(hudEl);

  const needleEl = hudEl.querySelector('#needle');
  const rpmPathEl = hudEl.querySelector('#rpmPath');
  const speedDigitsEl = hudEl.querySelector('#sdSpeedDigits');
  const gearEl = hudEl.querySelector('#sdGear');
  const vehLabelEl = hudEl.querySelector('#sdVehLabel');
  const camBtnEl = hudEl.querySelector('#sdCamBtn');
  const audioBtnEl = hudEl.querySelector('#sdAudioBtn');

  // Touch driving deck for mobile or ?touchhud=1
  const touchWrap = document.createElement('div');
  touchWrap.innerHTML = touchLayout();
  const touchEl = touchWrap.firstElementChild;
  document.body.appendChild(touchEl);
  const touchDeck = new TouchDeck({ reach: 1 });
  const touchSupported = isMobile || forceTouchHud || (typeof matchMedia === 'function' && matchMedia('(pointer:coarse)').matches);

  touchEl.addEventListener('pointerdown', (e) => {
    const btn = e.target.closest('[data-hold]');
    if (!btn) return;
    e.stopPropagation();
    e.preventDefault();
    unlockAudio();
    touchDeck.begin(e, btn);
  });
  touchEl.addEventListener('pointermove', (e) => touchDeck.move(e));
  touchEl.addEventListener('pointerup', (e) => touchDeck.end(e.pointerId));
  touchEl.addEventListener('pointercancel', (e) => touchDeck.end(e.pointerId));

  function updateCamButton() {
    camBtnEl.textContent = `视角: ${CAM_LABELS[camView] || '追尾'} (C)`;
  }

  function cycleCamView() {
    const idx = CAM_VIEWS.indexOf(camView);
    camView = CAM_VIEWS[(idx + 1) % CAM_VIEWS.length];
    updateCamButton();
    return camView;
  }

  camBtnEl.addEventListener('click', (e) => {
    e.stopPropagation();
    cycleCamView();
  });

  audioBtnEl.addEventListener('click', (e) => {
    e.stopPropagation();
    audioMuted = !audioMuted;
    audioBtnEl.textContent = audioMuted ? '🔇' : '🔊';
    if (!audioMuted) unlockAudio();
    if (workletNode) workletNode.port.postMessage(audioMuted ? 0 : 1);
  });

  async function unlockAudio() {
    if (audioMuted || audioFailed || audioCtx || audioBooting) {
      if (audioCtx && audioCtx.state === 'suspended') {
        audioCtx.resume().catch(() => {});
      }
      return;
    }
    if (typeof AudioContext === 'undefined' || typeof AudioWorkletNode === 'undefined') {
      audioFailed = true;
      return;
    }
    audioBooting = true;
    try {
      const Ctor = window.AudioContext || window.webkitAudioContext;
      const ctx = new Ctor({ latencyHint: 'interactive' });
      const src = buildDriveWorkletSource();
      const blob = new Blob([src], { type: 'application/javascript' });
      const url = URL.createObjectURL(blob);
      await ctx.audioWorklet.addModule(url);
      URL.revokeObjectURL(url);
      const bank = createDriveBank(ctx.sampleRate);
      const node = new AudioWorkletNode(ctx, 'yanhu-drive-processor', {
        numberOfInputs: 0,
        numberOfOutputs: 1,
        outputChannelCount: [2],
        processorOptions: { bank },
      });
      node.connect(ctx.destination);
      node.port.postMessage(audioMuted ? 0 : 1);
      audioCtx = ctx;
      workletNode = node;
      if (ctx.state === 'suspended') await ctx.resume().catch(() => {});
    } catch (err) {
      audioFailed = true;
      console.warn('strada drive audio disabled', err);
    } finally {
      audioBooting = false;
    }
  }

  let lastKmhStr = '';
  let lastGearStr = '';
  let lastVehStr = '';

  function renderHud(kmh, rpm, gear, label, drivingNow) {
    const show = drivingNow && !document.body.classList.contains('photo') && !document.body.classList.contains('shot');
    hudEl.classList.toggle('on', show);
    const showTouch = show && touchSupported;
    touchEl.classList.toggle('on', showTouch);
    const joyEl = document.getElementById('joy');
    const jumpEl = document.getElementById('jump');
    if (joyEl) joyEl.style.display = showTouch ? 'none' : '';
    if (jumpEl) jumpEl.style.display = showTouch ? 'none' : '';
    if (!show) return;

    const rFrac = clamp(rpm / 7000, 0, 1);
    const angleDeg = startAngle + rFrac * sweep;
    if (needleEl) needleEl.style.transform = `rotate(${angleDeg.toFixed(1)}deg)`;
    if (rpmPathEl) rpmPathEl.setAttribute('stroke-dasharray', `${(rFrac * 100).toFixed(1)} 100`);

    const kStr = String(Math.round(clamp(kmh, 0, 999)));
    if (kStr !== lastKmhStr) {
      lastKmhStr = kStr;
      if (speedDigitsEl) speedDigitsEl.innerHTML = outlinedSpeed(kStr);
    }
    const gStr = kmh < 1 && Math.abs(st.throttle) < 0.05 ? 'N' : gear < 0 ? 'R' : gear === 0 ? 'E' : String(gear);
    if (gStr !== lastGearStr) {
      lastGearStr = gStr;
      if (gearEl) gearEl.textContent = gStr;
    }
    if (label !== lastVehStr) {
      lastVehStr = label;
      if (vehLabelEl) vehLabelEl.textContent = label;
    }
  }

  function sampleTerrainSlope(x, z, heading) {
    if (typeof baseGroundAt !== 'function') return { slopePitch: 0, slopeRoll: 0 };
    const fx = Math.sin(heading);
    const fz = Math.cos(heading);
    const lx = Math.cos(heading);
    const lz = -Math.sin(heading);
    const gF = baseGroundAt(x + fx * 1.4, z + fz * 1.4);
    const gB = baseGroundAt(x - fx * 1.4, z - fz * 1.4);
    const gL = baseGroundAt(x + lx * 0.9, z + lz * 0.9);
    const gR = baseGroundAt(x - lx * 0.9, z - lz * 0.9);
    const slopePitch = Number.isFinite(gF) && Number.isFinite(gB) ? clamp(-Math.atan2(gF - gB, 2.8), -0.22, 0.22) : 0;
    const slopeRoll = Number.isFinite(gL) && Number.isFinite(gR) ? clamp(Math.atan2(gL - gR, 1.8), -0.22, 0.22) : 0;
    return { slopePitch, slopeRoll };
  }

  function resetBodyPose() {
    if (car) { car.rotation.x = 0; car.rotation.z = 0; }
    if (ebike) { ebike.rotation.x = 0; ebike.rotation.z = 0; }
    if (typeof getTiltCarrier === 'function') {
      const c = getTiltCarrier();
      if (c) { c.rotation.x = 0; c.rotation.z = 0; }
    }
  }

  function applyBodyTilt(mode, totalPitch, totalRoll, steerAngle) {
    if (mode === 'car' && car) {
      car.rotation.x = totalPitch;
      car.rotation.z = totalRoll;
      car.traverse((o) => {
        if (o.name === 'wheel_fl' || o.name === 'wheel_fr') {
          if (o.rotation.order !== 'YXZ') o.rotation.order = 'YXZ';
          o.rotation.y = steerAngle;
        }
      });
    } else if (mode === 'ebike') {
      if (ebike) {
        ebike.rotation.x = totalPitch;
        ebike.rotation.z = totalRoll;
      }
      if (typeof getTiltCarrier === 'function') {
        const rider = getTiltCarrier();
        if (rider) {
          rider.rotation.x = totalPitch;
          rider.rotation.z = totalRoll;
        }
      }
    }
  }

  function pushAudioFrame(kind, active, wetness, speedMps) {
    if (!workletNode || audioMuted || !active) {
      if (workletNode && (!active || audioMuted)) workletNode.port.postMessage(0);
      return;
    }
    workletNode.port.postMessage(1);
    const cab = camView === 'cabin' ? 1 : 0;
    const hood = camView === 'hood' ? 1 : 0;
    const isEv = kind === 'ebike' || kind === 'taxi';
    const v = audioVec;
    v.fill(0);
    v[0] = clamp(st.rpm, 650, 7400);
    v[1] = st.throttle;
    v[2] = clamp(0.15 + st.throttle * 0.85, 0, 1);
    v[3] = clamp(speedMps / 82, 0, 1);
    v[4] = st.slip;
    v[5] = wetness;
    v[9] = st.shiftTimer > 0 ? 1 : 0;
    v[10] = 1;
    v[13] = st.gear < 0 ? 1 : 0;
    v[14] = cab;
    v[16] = 0.55;
    v[19] = hood ? 0.96 : cab ? 0.9 : 0.82;
    v[20] = wetness * clamp(speedMps / 24, 0, 1);
    v[29] = kind === 'bus' ? 2 : 0;
    v[31] = clamp(st.roll * 4.5, -0.65, 0.65);
    v[34] = hood ? 0.85 : cab ? 0.45 : 0;
    v[82] = st.gear;
    v[83] = st.shiftTimer > 0 ? 0.5 : 0;
    v[84] = st.downshift ? 1 : 0;
    v[85] = st.brake;
    v[86] = st.hand;
    v[87] = st.slip * 0.8;
    v[88] = st.slip;
    v[98] = st.slip * 0.7;
    v[107] = speedMps / (0.33 * 2 * Math.PI);
    v[108] = speedMps / (0.33 * 2 * Math.PI);
    v[111] = isEv ? 1 : 0;
    workletNode.port.postMessage(v);
  }

  let latestFrameSpeed = 0;

  function step({ dt, input, mapOpen, veh, bgrade, n0Bounds }) {
    externalDrive = null;
    const mode = demoOverride?.mode || getMode();
    const bgradeMounted = !!(bgrade && bgrade.mounted);
    const awx = typeof window !== 'undefined' ? window.__yhAwx : null;
    const wetness = awx ? clamp((awx.rain || 0) * 0.85 + (awx.snow || 0) * 0.4, 0, 1) : 0;

    if (demoOverride) {
      st.kind = demoOverride.mode === 'ebike' ? 'ebike' : 'car';
      if (avatar && st.kind === 'ebike' && ebike?.getObjectByName?.('player-ebike-rider-10b')) {
        avatar.visible = false;
      }
      st.vel = (demoOverride.kmh ?? 55) / 3.6;
      st.rpm = demoOverride.rpm ?? 3800;
      st.gear = demoOverride.gear ?? 4;
      st.roll = demoOverride.roll ?? 0;
      st.pitch = demoOverride.pitch ?? 0;
      st.steer = demoOverride.steer ?? 0;
      st.slip = demoOverride.slip ?? 0;
      st.throttle = 0.72;
      if (demoOverride.camView) {
        camView = demoOverride.camView;
        updateCamButton();
      }
      if (Number.isFinite(demoOverride.x) && Number.isFinite(demoOverride.z)) {
        pos.x = demoOverride.x;
        pos.z = demoOverride.z;
        pos.y = groundAt(pos.x, pos.z, pos.y);
      }
      if (Number.isFinite(demoOverride.heading)) {
        setHeading(demoOverride.heading);
        st.heading = demoOverride.heading;
      }
      const { slopePitch, slopeRoll } = sampleTerrainSlope(pos.x, pos.z, getHeading());
      applyBodyTilt(st.kind, st.pitch + slopePitch, st.roll + slopeRoll, -st.steer * 0.44);
      latestFrameSpeed = Math.abs(st.vel);
      renderHud(latestFrameSpeed * 3.6, st.rpm, st.gear, st.kind === 'ebike' ? '电动车' : '轿车', true);
      return latestFrameSpeed;
    }

    if (bgradeMounted) {
      resetBodyPose();
      const bs = Math.abs(bgrade.mountedSpeed?.() || 0);
      const kmh = bs * 3.6;
      const vehStates = bgrade.getVehicleStates?.() || [];
      const mv = vehStates.find((v) => v.mounted) || null;
      const kind = mv?.kind === 'bus' ? 'bus' : 'taxi';
      st.kind = kind;
      st.vel = bs;
      st.rpm = kind === 'bus' ? IDLE_RPM + (kmh / 60) * 2400 : IDLE_RPM + (kmh / 95) * 4400;
      st.gear = kind === 'bus' ? clamp(Math.ceil(kmh / 14), 1, 5) : 0;
      st.throttle = Math.abs(input.fwd || 0);
      externalDrive = { kind, yaw: bgrade.mountedYaw?.() ?? getHeading(), speed: bs };
      latestFrameSpeed = bs;
      renderHud(kmh, st.rpm, st.gear, kind === 'bus' ? '公交' : '出租车', true);
      pushAudioFrame(kind, true, wetness, bs);
      return latestFrameSpeed;
    }

    const activeSelfDrive = (mode === 'car' || mode === 'ebike') && !(veh && veh.busy);
    if (!activeSelfDrive) {
      if (avatar && mode === 'walk') avatar.visible = true;
      st.vel = 0;
      st.rpm = IDLE_RPM;
      st.pitch = damp(st.pitch, 0, 12, dt);
      st.roll = damp(st.roll, 0, 12, dt);
      resetBodyPose();
      latestFrameSpeed = 0;
      renderHud(0, IDLE_RPM, 1, '', false);
      pushAudioFrame('car', false, wetness, 0);
      return 0;
    }

    // Merge keyboard + Strada touch deck
    if (avatar && mode === 'ebike' && ebike?.getObjectByName?.('player-ebike-rider-10b')) {
      avatar.visible = false;
    }
    const merged = { fwd: 0, side: 0, run: false, hand: false };
    if (!mapOpen) {
      merged.fwd = input.fwd || 0;
      merged.side = input.side || 0;
      merged.run = !!input.run;
      merged.hand = !!input.jump;
      if (touchSupported) {
        const tv = { turn: 0, throttle: 0, brake: 0, hand: 0 };
        touchDeck.read(tv);
        if (tv.throttle > 0.02 || tv.brake > 0.02) merged.fwd = tv.throttle - tv.brake;
        if (Math.abs(tv.turn) > 0.01) merged.side = tv.turn;
        if (tv.hand > 0.2) merged.hand = true;
      }
      if (Math.abs(merged.fwd) > 0.05 || Math.abs(merged.side) > 0.05 || merged.hand) {
        unlockAudio();
      }
    }

    st.heading = getHeading();
    const maxSpeed = mode === 'ebike' && veh?.riding
      ? veh.vMax
      : mode === 'car'
        ? (merged.run ? 32.8 : 24.5)
        : (merged.run ? 11.2 : 7.4);

    const stepRes = stepVehiclePhysics(st, merged, dt, {
      kind: mode,
      maxSpeed,
      wetness,
    });

    pos.x += stepRes.dx;
    pos.z += stepRes.dz;
    const g = groundAt(pos.x, pos.z, pos.y);
    pos.y = g;
    setHeading(st.heading);

    const rCol = mode === 'car' ? 1.3 : 0.6;
    const inN = pos.x > n0Bounds.x0 && pos.x < n0Bounds.x1 && pos.z > n0Bounds.z0 && pos.z < n0Bounds.z1;
    pushOut(pos, rCol, pos.y);
    if (CITY && !inN) CITY.pushOut(pos, rCol, pos.y);
    const EX = (typeof window !== 'undefined' && window.__lmExtendBounds ? window.__lmExtendBounds() : null) || (CITY ? CITY.extent : world.extent);
    pos.x = Math.min(Math.max(pos.x, EX.x0 + 5), EX.x1 - 5);
    pos.z = Math.min(Math.max(pos.z, EX.z0 + 5), EX.z1 - 5);

    const { slopePitch, slopeRoll } = sampleTerrainSlope(pos.x, pos.z, st.heading);
    applyBodyTilt(mode, st.pitch + slopePitch, st.roll + slopeRoll, -st.steer * 0.44);

    latestFrameSpeed = stepRes.speed;
    renderHud(stepRes.kmh, st.rpm, mode === 'ebike' ? 0 : st.gear, mode === 'ebike' ? '电动车' : '轿车', true);
    pushAudioFrame(mode, true, wetness, stepRes.speed);
    return latestFrameSpeed;
  }

  function applyCamera(dt, cameraCollide) {
    const mode = demoOverride?.mode || getMode();
    const active = mode === 'car' || mode === 'ebike' || !!externalDrive;
    if (!active) {
      if (Math.abs(camera.fov - 60) > 0.1) {
        camera.fov = damp(camera.fov, 60, 8, dt);
        camera.updateProjectionMatrix();
      }
      return false;
    }

    const h = externalDrive ? externalDrive.yaw : getHeading();
    const fx = Math.sin(h);
    const fz = Math.cos(h);
    const lx = Math.cos(h);
    const lz = -Math.sin(h);
    const kind = externalDrive ? externalDrive.kind : mode;
    const speedNorm = clamp(latestFrameSpeed / (kind === 'ebike' ? 12 : 30), 0, 1);

    if (Math.abs((ctl.yaw || 0) - lastCamYaw) > 0.002) {
      lastDragAt = performance.now() / 1000;
    }

    if (camView === 'hood' || camView === 'cabin') {
      const mount = camView === 'hood'
        ? (kind === 'bus' ? { f: 3.9, u: 2.58, x: 0, lookU: 2.15, fov: 64 }
          : kind === 'ebike' ? { f: 0.25, u: 1.32, x: 0, lookU: 1.05, fov: 66 }
          : { f: 0.36, u: 1.38, x: 0, lookU: 1.12, fov: 64 })
        : (kind === 'bus' ? { f: 3.3, u: 2.45, x: 0.55, lookU: 2.15, fov: 68 }
          : kind === 'ebike' ? { f: -0.05, u: 1.48, x: 0, lookU: 1.26, fov: 68 }
          : { f: 0.38, u: 1.56, x: 0.30, lookU: 1.26, fov: 68 });

      const cp = new THREE.Vector3(
        pos.x + fx * mount.f + lx * mount.x,
        pos.y + mount.u,
        pos.z + fz * mount.f + lz * mount.x
      );
      const tgt = new THREE.Vector3(
        pos.x + fx * (mount.f + 22) + lx * (mount.x * 0.4),
        pos.y + mount.lookU - Math.sin(st.pitch) * 6.0,
        pos.z + fz * (mount.f + 22) + lz * (mount.x * 0.4)
      );
      cp.y = Math.max(cp.y, groundAt(cp.x, cp.z) + 0.35);
      camera.position.copy(cp);
      if (Math.abs(camera.fov - mount.fov) > 0.1) {
        camera.fov = mount.fov;
        camera.updateProjectionMatrix();
      }
      camera.lookAt(tgt);
      lastCamYaw = ctl.yaw;
      return true;
    }

    // chase or wide behind-vehicle camera
    const targetBackYaw = h + Math.PI;
    const nowS = performance.now() / 1000;
    if (demoOverride || (latestFrameSpeed > 1.2 && nowS - lastDragAt > 1.6)) {
      ctl.yaw = lerpAngle(ctl.yaw, targetBackYaw, Math.min(1, dt * (demoOverride ? 20 : 2.6)));
    }
    lastCamYaw = ctl.yaw;

    const baseDist = ctl.dist * (kind === 'bus' ? 2.5 : kind === 'car' || kind === 'taxi' ? 1.85 : 1.35);
    const camDist = camView === 'wide'
      ? baseDist * (1.42 + speedNorm * 0.16)
      : baseDist * (0.95 + speedNorm * 0.22);
    const camPitch = camView === 'wide' ? Math.max(ctl.pitch, 0.34) : ctl.pitch;
    const wantFov = (camView === 'wide' ? 66 : 60) + speedNorm * 5;
    if (Math.abs(camera.fov - wantFov) > 0.15) {
      camera.fov = damp(camera.fov, wantFov, 7, dt);
      camera.updateProjectionMatrix();
    }

    const tgt = new THREE.Vector3(pos.x, pos.y + (kind === 'bus' ? 2.2 : kind === 'car' || kind === 'taxi' ? 1.55 : 1.35), pos.z);
    const cp = new THREE.Vector3(
      Math.sin(ctl.yaw) * Math.cos(camPitch),
      Math.sin(camPitch),
      Math.cos(ctl.yaw) * Math.cos(camPitch)
    ).multiplyScalar(camDist).add(tgt);
    cp.y = Math.max(cp.y, groundAt(cp.x, cp.z) + 0.5);
    cameraCollide(tgt, cp);
    if (window.__snapCam || demoOverride) {
      camera.position.copy(cp);
      window.__snapCam = false;
    } else {
      camera.position.lerp(cp, 1 - Math.pow(0.0001, dt));
    }
    camera.lookAt(tgt);
    return true;
  }

  const telemetry = {
    enabled: true,
    get mode() { return demoOverride?.mode || getMode(); },
    get camView() { return camView; },
    get kmh() { return +(latestFrameSpeed * 3.6).toFixed(1); },
    get rpm() { return Math.round(st.rpm); },
    get gear() { return st.gear; },
    get pitch() { return +st.pitch.toFixed(4); },
    get roll() { return +st.roll.toFixed(4); },
    get steer() { return +st.steer.toFixed(3); },
    get slip() { return +st.slip.toFixed(3); },
    get audioReady() { return !!workletNode; },
    get audioMuted() { return audioMuted; },
    cycleCamView,
    setCamView(v) {
      if (!CAM_VIEWS.includes(v)) return camView;
      camView = v;
      updateCamButton();
      window.__snapCam = true;
      return camView;
    },
    setDemoState(cfg) {
      demoOverride = cfg ? { ...cfg } : null;
      if (cfg?.mode && typeof setMode === 'function') setMode(cfg.mode);
      window.__snapCam = true;
      return !!demoOverride;
    },
    clearDemoState() {
      demoOverride = null;
      resetBodyPose();
      window.__snapCam = true;
    },
    unlockAudio,
  };
  if (typeof window !== 'undefined') window.__yhDrive = telemetry;

  return {
    step,
    applyCamera,
    cycleCamView,
    setCamView: telemetry.setCamView,
    isActiveDriving: () => {
      if (demoOverride) return true;
      const m = getMode();
      return m === 'car' || m === 'ebike';
    },
    getSpeed: () => latestFrameSpeed,
    getState: () => telemetry,
    dispose() {
      hudEl.remove();
      touchEl.remove();
      if (audioCtx) audioCtx.close().catch(() => {});
    },
  };
}
