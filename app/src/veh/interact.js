// det-veh-1 I1 · 上下小蓝 (get on / off a parked shared e-bike), loaded only with ?veh=1 (dynamic import from main.js).
// Parked bikes are world objects: one InstancedMesh (1 draw in the main pass, + its shadow-cascade draws) of a placeholder
// box/cylinder 小蓝 (veh.ebike v1, vertex-coloured blue + white, ~1.75 m, < 3k tris). The bike the player rides is the same
// instance following the player; on dismount it stays where it was left (world state lives in `bikes`).
// Movement while riding still uses main.js's old ebike mode, capped to BIKE.vMax (riding physics = I2).
// Method credits: interaction numbers from loop-scoot config (MIT, values only); walk-to-seat lerp idea from Sketchbook (MIT). No code copied.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { BIKE, INTERACT as I, SPOTS, RIDER } from './presets.js';
import { pickTarget, canMount, canDismount, ease, lerpAng, sidePoint, seatPoint } from './pick.js';

const BLUE = 0x1d6fd8, WHITE = 0xeef2f5, DARK = 0x1b1d21, GREY = 0x8a9099;

// placeholder 小蓝 geometry, +z forward, origin on the ground at mid-wheelbase
export function bikeGeometry() {
  const parts = [], col = new THREE.Color();
  const add = (g, hex, x, y, z, rx = 0, ry = 0, rz = 0) => { g = g.index ? g.toNonIndexed() : g; g.rotateX(rx); g.rotateY(ry); g.rotateZ(rz); g.translate(x, y, z);
    col.setHex(hex); const n = g.attributes.position.count, c = new Float32Array(n * 3); for (let i = 0; i < n; i++) col.toArray(c, i * 3);
    g.setAttribute('color', new THREE.BufferAttribute(c, 3)); g.deleteAttribute('uv'); parts.push(g); };
  const R = BIKE.wheelR, h = BIKE.wb / 2;
  for (const z of [h, -h]) {
    add(new THREE.TorusGeometry(R - 0.04, 0.045, 6, 18), DARK, 0, R, z, 0, Math.PI / 2, 0);            // tyre
    add(new THREE.CylinderGeometry(0.11, 0.11, 0.07, 10), GREY, 0, R, z, 0, 0, Math.PI / 2); }       // hub / drum
  add(new THREE.BoxGeometry(0.30, 0.12, 0.78), BLUE, 0, 0.36, -0.05);                                 // floor / deck
  add(new THREE.BoxGeometry(0.26, 0.30, 0.60), BLUE, 0, 0.55, -0.34);                                 // rear body (battery)
  add(new THREE.BoxGeometry(0.30, 0.10, 0.62), WHITE, 0, 0.72, -0.36);                                // white rear cover
  add(new THREE.BoxGeometry(0.24, 0.07, 0.42), DARK, 0, BIKE.seatH - 0.035, -0.18);                   // seat
  add(new THREE.BoxGeometry(0.16, 0.10, 0.25), WHITE, 0, 0.55, -0.75);                                // rear fender + plate
  add(new THREE.BoxGeometry(0.10, 0.62, 0.10), BLUE, 0, 0.62, 0.38, -0.32, 0, 0);                     // head tube
  add(new THREE.BoxGeometry(0.30, 0.40, 0.08), WHITE, 0, 0.62, 0.42, -0.32, 0, 0);                    // front shield
  add(new THREE.CylinderGeometry(0.02, 0.02, 0.48, 6), GREY, 0, 0.50, h - 0.02, -0.32, 0, 0);         // fork
  add(new THREE.CylinderGeometry(0.018, 0.018, BIKE.width, 6), DARK, 0, 1.00, 0.54, 0, 0, Math.PI / 2);   // handlebar
  add(new THREE.BoxGeometry(0.34, 0.20, 0.26), DARK, 0, 0.86, 0.66);                                  // phone / helmet basket
  add(new THREE.BoxGeometry(0.12, 0.06, 0.05), WHITE, 0, 0.98, 0.50);                                 // display / lock
  const g = mergeGeometries(parts); g.computeVertexNormals(); g.computeBoundingSphere(); return g;
}

// I1-rework: seated rider rig (bike-local metres, +z forward, ground = 0). Joint positions come from RIDER (presets.js):
// hips on the saddle, feet on the footboard (knee by 2-bone IK in the side plane), hands on the grips (elbow by 2-bone IK).
const _Y = new THREE.Vector3(0, 1, 0);
function limb(mat, r, a, b) {   // capsule from point a to point b
  const d = new THREE.Vector3().subVectors(b, a), L = d.length();
  const m = new THREE.Mesh(new THREE.CapsuleGeometry(r, Math.max(0.01, L), 3, 8), mat);
  m.position.copy(a).addScaledVector(d, 0.5); m.quaternion.setFromUnitVectors(_Y, d.normalize()); m.castShadow = true; return m; }
// 2-bone IK: joint between root a and end c with bone lengths l1, l2, bent towards `pole` (unit vector)
export function ik2(a, c, l1, l2, pole) {
  const d = new THREE.Vector3().subVectors(c, a); let L = d.length(); const u = d.clone().normalize();
  L = Math.min(L, l1 + l2 - 1e-4); const x = (l1 * l1 - l2 * l2 + L * L) / (2 * L), h = Math.sqrt(Math.max(0, l1 * l1 - x * x));
  const pv = pole.clone().addScaledVector(u, -pole.dot(u)).normalize();
  return a.clone().addScaledVector(u, x).addScaledVector(pv, h); }
export function riderPose(R = RIDER) {   // returns the joints (bike-local) so tools can check them
  const V3 = (x, y, z) => new THREE.Vector3(x, y, z), j = {};
  j.hip = V3(0, R.hipY, R.hipZ); const lean = R.lean;
  j.neck = V3(0, R.hipY + Math.cos(lean) * R.torso, R.hipZ + Math.sin(lean) * R.torso);
  j.head = j.neck.clone().add(V3(0, R.headUp, R.headFwd));
  for (const s of [-1, 1]) { const k = s < 0 ? 'L' : 'R';
    const hip = V3(s * R.hipW, R.hipY, R.hipZ), ank = V3(s * R.footX, R.footY, R.footZ);
    j['hip' + k] = hip; j['ank' + k] = ank; j['knee' + k] = ik2(hip, ank, R.thigh, R.shin, V3(0, 0.6, 0.8));
    const sh = j.neck.clone().add(V3(s * R.shW, -R.shDown, 0)), gr = V3(s * R.gripX, R.gripY, R.gripZ);
    j['sh' + k] = sh; j['grip' + k] = gr; j['elb' + k] = ik2(sh, gr, R.upperArm, R.foreArm, V3(s * 0.5, -0.6, -0.3).normalize()); }
  return j; }
function buildRider(avatar) {
  const ms = avatar.children.filter(c => c.isMesh), cloth = ms[0].material, skin = ms[1].material, pants = ms[2].material;
  const j = riderPose(), g = new THREE.Group(); g.name = 'veh-rider';
  const torsoMid = j.hip.clone().lerp(j.neck, 0.5); const torso = limb(cloth, 0.19, j.hip.clone().lerp(j.neck, 0.12), j.neck.clone().lerp(j.hip, 0.08)); torso.scale.set(1.15, 1, 0.8); g.add(torso);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.115, 16, 12), skin); head.position.copy(j.head); head.castShadow = true; g.add(head);
  for (const k of ['L', 'R']) {
    g.add(limb(pants, 0.075, j['hip' + k], j['knee' + k]), limb(pants, 0.06, j['knee' + k], j['ank' + k]));
    const foot = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.06, 0.24), pants); foot.position.copy(j['ank' + k]).add(new THREE.Vector3(0, -0.02, 0.07)); foot.castShadow = true; g.add(foot);
    g.add(limb(cloth, 0.05, j['sh' + k], j['elb' + k]), limb(skin, 0.04, j['elb' + k], j['grip' + k])); }
  g.userData.torsoMid = torsoMid; g.visible = false; return g; }

export function initVeh(o) {
  // o: { scene, pos, player, avatar, riderBike, ground(x,z), setMode(m), getMode(), getHeading(), setHeading(h), ctl, isMobile }
  const geo = bikeGeometry(), tris = geo.attributes.position.count / 3;
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55, metalness: 0.1 });
  const bikes = SPOTS.map(s => ({ ...s, y: o.ground(s.x, s.z), rider: false }));
  const im = new THREE.InstancedMesh(geo, mat, bikes.length); im.name = 'veh-ebike'; im.castShadow = true; im.receiveShadow = true;
  im.frustumCulled = false;   // instances are 330 m apart; a single bounding sphere would be wrong
  o.scene.add(im);
  const rider = buildRider(o.avatar); rider.position.z = -I.seatZ; o.player.add(rider);   // player origin = seat marker; rig is bike-local
  const M4 = new THREE.Matrix4(), Q = new THREE.Quaternion(), Y = new THREE.Vector3(0, 1, 0), V = new THREE.Vector3(), S1 = new THREE.Vector3(1, 1, 1);
  let parkedClones = null;
  const place = (i) => { const b = bikes[i]; M4.compose(V.set(b.x, b.y, b.z), Q.setFromAxisAngle(Y, b.yaw), S1); im.setMatrixAt(i, M4); im.instanceMatrix.needsUpdate = true; if (parkedClones && parkedClones[i]) { parkedClones[i].position.set(b.x, b.y, b.z); parkedClones[i].rotation.y = b.yaw; } };
  bikes.forEach((_, i) => place(i));

  // DOM: one context button #act (≥48 px), label 骑车 / 下车, key hint F on pointer:fine; toast for refusals
  const st = document.createElement('style');
  st.textContent = '#act{position:fixed;right:24px;bottom:130px;min-width:96px;min-height:52px;padding:0 18px;border-radius:26px;border:1px solid #fff6;background:#1d6fd8e6;color:#fff;font-size:17px;font-weight:600;z-index:8;display:none;align-items:center;justify-content:center;gap:8px;box-shadow:0 2px 8px #0006;touch-action:manipulation}'
    + '#act kbd{font:600 12px/1 monospace;background:#fff;color:#1d6fd8;border-radius:4px;padding:3px 6px}@media (pointer:coarse){#act kbd{display:none}#act{right:20px;bottom:128px}}'
    + '#vehtoast{position:fixed;left:50%;bottom:200px;transform:translateX(-50%);background:#000b;color:#fff;padding:8px 14px;border-radius:8px;font-size:14px;z-index:8;display:none;pointer-events:none}';
  document.head.appendChild(st);
  const act = document.createElement('button'); act.id = 'act'; act.innerHTML = '<kbd>F</kbd><span>骑车</span>'; document.body.appendChild(act);
  const toastEl = document.createElement('div'); toastEl.id = 'vehtoast'; document.body.appendChild(toastEl);
  let toastT = 0; const toast = (s) => { toastEl.textContent = s; toastEl.style.display = 'block'; toastT = 1.6; };
  // 保留控制面板“电动车”切换按钮并统一底部快捷键提示
  const help = document.getElementById('help'); if (help) help.textContent = help.textContent.replace('1/2/3 步行/电动车/汽车', '1/2/3 步行/电动车/汽车 · F/E 上下小蓝');

  let target = -1, riding = -1, trans = null, speed = 0, last = null, camK = 0, ryT = 0, switches = 0, mounts = 0, dismounts = 0, refused = 0;
  const lp = o.pos.clone();

  function startMount(i, instant = false) {
    const b = bikes[i]; b.rider = true; riding = i; target = -1; mounts++;
    const to = seatPoint(b); o.setMode('ebike'); o.riderBike.visible = false;
    trans = { kind: 'on', t: instant ? 1 : 0, t0: performance.now() - (instant ? I.transMs : 0), fx: o.pos.x, fz: o.pos.z, fh: o.getHeading(), tx: to.x, tz: to.z, th: b.yaw };
    o.avatar.position.y = 0; }
  function startDismount() {
    const b = bikes[riding]; b.x = o.pos.x; b.z = o.pos.z; b.yaw = o.getHeading(); b.y = o.ground(b.x, b.z);   // bike stays here
    // seatPoint offset: the player stands on the seat marker, so the bike centre is behind it by seatZ
    b.x -= Math.sin(b.yaw) * I.seatZ; b.z -= Math.cos(b.yaw) * I.seatZ; place(riding);
    const to = sidePoint(b); dismounts++;
    trans = { kind: 'off', t: 0, t0: performance.now(), fx: o.pos.x, fz: o.pos.z, fh: b.yaw, tx: to.x, tz: to.z, th: b.yaw + (I.mountSide === -1 ? 0.6 : -0.6) }; }
  function press() {
    if (trans) return;
    if (riding >= 0) { if (!canDismount(speed)) { refused++; return toast('请先减速再下车'); } return startDismount(); }
    target = pickTarget(o.pos.x, o.pos.z, bikes, target);   // fresh, not last frame's
    if (target >= 0) { if (!canMount(speed)) { refused++; return toast('请先停下再上车'); } startMount(target); }
  }
  act.addEventListener('click', (e) => { e.stopPropagation(); press(); });
  act.addEventListener('pointerdown', (e) => e.stopPropagation());

  const api = {
    get busy() { return !!trans; }, get mounted() { return riding >= 0 && !trans; }, get riding() { return riding >= 0; },
    vMax: BIKE.vMax, bikes, im, tris, rider,
    key(k) { if (k === 'f' || k === 'F' || k === 'e' || k === 'E') press(); },
    modeKey(m) {   // 1 / 3 while on a bike: get off in place first (bike stays), then switch
      if (riding >= 0) { const b = bikes[riding]; b.x = o.pos.x; b.z = o.pos.z; b.yaw = o.getHeading(); b.y = o.ground(b.x, b.z); b.rider = false; place(riding); riding = -1; trans = null; o.avatar.position.y = 0; }
      o.setMode(m); },
    camMul() { return trans || riding >= 0 ? 1 + (I.camMul - 1) * camK : null; },
    pre(dt) {   // before main.js movement: run the transition (main skips input while busy)
      if (!trans) return; trans.t = Math.min(1, Math.max(trans.t, (performance.now() - trans.t0) / I.transMs));
      const e = ease(trans.t);   // wall clock: same 350 ms at 60 fps or 0.06 fps
      o.pos.x = trans.fx + (trans.tx - trans.fx) * e; o.pos.z = trans.fz + (trans.tz - trans.fz) * e;
      o.setHeading(lerpAng(trans.fh, trans.th, e));
      o.avatar.position.y = BIKE.riderLift * (trans.kind === 'on' ? e : 1 - e);
      camK = trans.kind === 'on' ? e : 1 - e;
      if (trans.t >= 1) { if (trans.kind === 'off') { bikes[riding].rider = false; riding = -1; o.setMode('walk'); o.avatar.position.y = 0; camK = 0; }
        trans = null; } },
    post(dt) {   // after main.js movement: speed estimate, ridden bike follows the player, prompt
      const d = Math.hypot(o.pos.x - lp.x, o.pos.z - lp.z); lp.copy(o.pos); const v = dt > 0 ? d / dt : 0;
      speed = trans ? 0 : speed + (v - speed) * Math.min(1, dt * 12);
      if (riding >= 0 && (!trans || trans.kind === 'on')) { const b = bikes[riding], h = trans ? b.yaw : o.getHeading();
        if (!trans) { b.yaw = h; b.x = o.pos.x - Math.sin(h) * I.seatZ; b.z = o.pos.z - Math.cos(h) * I.seatZ; b.y = o.pos.y; place(riding); } }
      if (riding < 0 && !trans) { const t2 = pickTarget(o.pos.x, o.pos.z, bikes, target); if (t2 !== target && target >= 0 && t2 >= 0) switches++; target = t2; }
      const seated = riding >= 0 && (!trans || (trans.kind === 'on' ? trans.t >= 0.5 : trans.t < 0.5));
      if (api.customRider) {
        rider.visible = false;
        api.customRider.visible = seated;
        if (api.customEbike) api.customEbike.visible = seated || o.getMode() === 'ebike';
      } else {
        rider.visible = seated;
      }
      if (seated || (o.getMode() === 'ebike' && o.riderBike?.getObjectByName?.('player-ebike-rider-10b'))) o.avatar.visible = false; else if (o.getMode() !== 'car') o.avatar.visible = true;
      const show = !trans && (riding >= 0 || target >= 0);
      act.style.display = show ? 'flex' : 'none'; if (show) act.lastChild.textContent = riding >= 0 ? '下车' : '骑车';
      if (toastT > 0) { toastT -= dt; if (toastT <= 0) toastEl.style.display = 'none'; }
      const vehCullOn = typeof location === 'undefined' || new URLSearchParams(location.search).get('vehcull') !== '0';
      const refPos = o.camera?.position || o.pos;
      let anyNearBike = !vehCullOn;
      if (vehCullOn && parkedClones && api.parkedGroup && refPos) {
        for (let i = 0; i < bikes.length; i++) {
          const b = bikes[i], c = parkedClones[i];
          if (!c) continue;
          const d = Math.hypot(b.x - refPos.x, b.z - refPos.z);
          const vis = riding === i || d <= 220;
          if (c.visible !== vis) c.visible = vis;
          if (vis) {
            anyNearBike = true;
            const sh = riding === i || d <= 80;
            if (c.userData.__vehSh !== sh) {
              c.userData.__vehSh = sh;
              c.traverse((m) => { if (m.isMesh) m.castShadow = sh; });
            }
          }
        }
        api.parkedGroup.visible = anyNearBike;
      }
      if ((ryT += dt) > 1) {
        ryT = 0;
        if (!vehCullOn || anyNearBike) {
          bikes.forEach((b, i) => {
            if (b.rider) return;
            if (vehCullOn && refPos && Math.hypot(b.x - refPos.x, b.z - refPos.z) > 220) return;
            const g = o.ground(b.x, b.z);
            if (Math.abs(g - b.y) > 0.01) { b.y = g; place(i); }
          });
        }
      } },
    // review helpers (shots): stand beside bike i on its mount side facing it / mount instantly
    standBy(i = 0, dist = 1.2) { const b = bikes[i], p = sidePoint(b, dist); o.pos.set(p.x, o.ground(p.x, p.z), p.z); lp.copy(o.pos);
      const h = Math.atan2(b.x - p.x, b.z - p.z); o.setHeading(h); o.ctl.yaw = h + Math.PI + 0.55; o.ctl.pitch = 0.32; window.__snapCam = true; },
    mountNow(i = 0) { api.standBy(i, I.sideOff); startMount(i, true); api.pre(0); camK = 1; const b = bikes[i]; o.ctl.yaw = b.yaw + Math.PI + 0.5; window.__snapCam = true; },
    useRealisticKit(mob) {
      if (!mob) return;
      if (mob.hasBikeModel && !api.customRider && mob.cloneSeatedRider) {
        const cr = mob.cloneSeatedRider();
        if (cr) {
          cr.position.z -= I.seatZ;
          cr.visible = false;
          o.player.add(cr);
          api.customRider = cr;
        }
      }
      if (!parkedClones && mob.cloneParkedBike) {
        const first = mob.cloneParkedBike();
        if (first) {
          const grp = new THREE.Group();
          grp.name = 'veh-parked-v2';
          o.scene.add(grp);
          api.parkedGroup = grp;
          parkedClones = bikes.map((b, idx) => {
            const c = idx === 0 ? first : mob.cloneParkedBike();
            c.position.set(b.x, b.y, b.z);
            c.rotation.y = b.yaw;
            grp.add(c);
            return c;
          });
          api.parkedClones = parkedClones;
          im.visible = false;
        }
      }
    },
    syncParked() {
      if (!parkedClones) return;
      bikes.forEach((b, i) => {
        const c = parkedClones[i];
        if (c) { c.position.set(b.x, b.y, b.z); c.rotation.y = b.yaw; }
      });
    },
    state() { return { target, riding, busy: !!trans, mode: o.getMode(), speed: +speed.toFixed(3), switches, mounts, dismounts, refused,
      act: act.style.display !== 'none' ? act.lastChild.textContent : null, actRect: (() => { const r = act.getBoundingClientRect(); return [Math.round(r.width), Math.round(r.height)]; })(),
      tris, instances: bikes.length, frame: window.__frames, seated: rider.visible || !!api.customRider?.visible, bikes: bikes.map(b => ({ id: b.id, x: +b.x.toFixed(2), z: +b.z.toFixed(2), yaw: +b.yaw.toFixed(3), rider: b.rider })) }; },
  };
  window.__veh = api; console.log('veh I1 ready', bikes.length, 'bikes', tris, 'tris/bike');
  return api;
}
