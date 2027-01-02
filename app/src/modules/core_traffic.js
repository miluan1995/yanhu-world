// modules/core_traffic.js — Realistic signalized core-city traffic (MIT, self-authored).
// Reuses existing shipped GLBs (veh_sedan_family, veh_taxi_qinev_b_grade, veh_bus_dayun_b_grade)
// with zero new binary assets. Vehicles accelerate, follow leading traffic, yield to the player,
// and obey synchronized intersection signals from master_plan_pack.json.
import { clusterSignalIntersections, evalSignalState } from './transit_sim.js';
import { computeOnewayPairs } from './road_pairs.js';
import { resolveCorridorSampleY } from './street_corridors.js';

const PRIORITY_RE = /(红旗|解放|河东|禹都|槐东|中银|滨湖|凤凰|潞村|工农|圣惠|人民|条山|学苑)/;
const NON_VEH_CLS = new Set(['gujie', 'pedestrian', 'footway', 'path', 'cycleway', 'steps']);

export function selectCoreTrafficTracks(roads, { maxTracks = 36 } = {}) {
  if (!Array.isArray(roads) || !roads.length) return [];
  const pairs = computeOnewayPairs(roads);
  const candidates = [];
  for (const r of roads) {
    if (!r || NON_VEH_CLS.has(r.c) || !Array.isArray(r.p) || r.p.length < 2) continue;
    const w = Number(r.pw ?? r.w ?? 0);
    if (w < 11) continue;
    const segs = [];
    let total = 0;
    for (let i = 0; i + 1 < r.p.length; i++) {
      const [ax, az] = r.p[i];
      const [bx, bz] = r.p[i + 1];
      const len = Math.hypot(bx - ax, bz - az);
      if (len < 1.5) continue;
      segs.push({ ax, az, bx, bz, len, s0: total, ux: (bx - ax) / len, uz: (bz - az) / len });
      total += len;
    }
    if (total < 180 || !segs.length) continue;
    const isPriority = PRIORITY_RE.test(String(r.n || ''));
    candidates.push({ id: r.id, name: r.n || '', w, total, segs, oneway: !!r.oneway, score: total + (isPriority ? 1200 : 0) });
  }
  candidates.sort((a, b) => b.score - a.score);

  const tracks = [];
  for (const c of candidates) {
    if (tracks.length >= maxTracks) break;
    const pair = pairs.get(c.id);
    const effHw = pair ? Math.min(c.w * 0.5, pair.sep * 0.5 - 0.3) : c.w * 0.5;
    const laneOff = c.oneway
      ? Math.max(0.6, Math.min(effHw - 1.65, effHw * 0.42))
      : Math.max(1.8, Math.min(4.8, effHw - 1.65, effHw * 0.48));
    for (const dir of (c.oneway ? [1] : [1, -1])) {
      if (tracks.length >= maxTracks) break;
      const dSegs = [];
      let sAcc = 0;
      const ordered = dir === 1 ? c.segs : [...c.segs].reverse();
      for (const sg of ordered) {
        const ax = dir === 1 ? sg.ax : sg.bx;
        const az = dir === 1 ? sg.az : sg.bz;
        const bx = dir === 1 ? sg.bx : sg.ax;
        const bz = dir === 1 ? sg.bz : sg.az;
        const ux = dir === 1 ? sg.ux : -sg.ux;
        const uz = dir === 1 ? sg.uz : -sg.uz;
        // Right-hand side offset relative to heading (ux, uz) in (X, Z) with +Y up: right = (-uz, ux)
        const rx = -uz * laneOff;
        const rz = ux * laneOff;
        dSegs.push({
          ax: ax + rx,
          az: az + rz,
          bx: bx + rx,
          bz: bz + rz,
          len: sg.len,
          s0: sAcc,
          ux,
          uz,
        });
        sAcc += sg.len;
      }
      tracks.push({ id: `${c.id}:${dir}`, name: c.name, w: c.w, effHw, laneOff, len: sAcc, segs: dSegs, dir });
    }
  }
  return tracks;
}

export function extractSignalJunctions(masterPlanPack) {
  if (!masterPlanPack?.cells) return [];
  const sigs = [];
  let idx = 0;
  for (const cell of Object.values(masterPlanPack.cells)) {
    const arr = cell?.s;
    if (!Array.isArray(arr)) continue;
    for (let i = 0; i + 2 < arr.length; i += 3) {
      sigs.push({
        key: `cs-${idx++}`,
        x: arr[i] * 0.1,
        z: arr[i + 1] * 0.1,
        yaw: (arr[i + 2] || 0) * 0.01,
      });
    }
  }
  if (!sigs.length) return [];
  const map = clusterSignalIntersections(sigs, 48);
  const byId = new Map();
  for (const info of map.values()) {
    if (!byId.has(info.junctionId)) {
      byId.set(info.junctionId, {
        id: info.junctionId,
        cx: info.cx,
        cz: info.cz,
        junctionOffset: info.junctionOffset,
      });
    }
  }
  return [...byId.values()];
}

export function sampleTrackAt(track, dist) {
  const len = track?.len || 1;
  let d = dist % len;
  if (d < 0) d += len;
  const segs = track.segs;
  for (let i = 0; i < segs.length; i++) {
    const sg = segs[i];
    if (d <= sg.s0 + sg.len || i === segs.length - 1) {
      const t = sg.len > 1e-6 ? Math.max(0, Math.min(1, (d - sg.s0) / sg.len)) : 0;
      return {
        x: sg.ax + (sg.bx - sg.ax) * t,
        z: sg.az + (sg.bz - sg.az) * t,
        dirX: sg.ux,
        dirZ: sg.uz,
        yaw: Math.atan2(sg.ux, sg.uz),
      };
    }
  }
  const s0 = segs[0];
  return { x: s0.ax, z: s0.az, dirX: s0.ux, dirZ: s0.uz, yaw: Math.atan2(s0.ux, s0.uz) };
}

export function computeSignalBrakeFactor({ x, z, dirX, dirZ, elapsed = 0, junctions = [] } = {}) {
  if (!junctions?.length) return 1;
  const axis = Math.abs(dirX) >= Math.abs(dirZ) ? 0 : 1;
  for (let i = 0; i < junctions.length; i++) {
    const j = junctions[i];
    const dx = j.cx - x;
    const dz = j.cz - z;
    const fwd = dx * dirX + dz * dirZ;
    if (fwd < 4 || fwd > 18) continue;
    const lat = Math.abs(-dx * dirZ + dz * dirX);
    if (lat > 12) continue;
    const st = evalSignalState(elapsed, j.junctionOffset, axis);
    if (st.vehColor === 'red' || st.vehColor === 'yellow') return 0;
  }
  return 1;
}

export function findRecycleSlot(tracks, agents, camX, camZ, {
  minDist = 75,
  maxDist = 240,
  minClear = 18,
  junctions = [],
  seed = 0,
} = {}) {
  if (!Array.isArray(tracks) || !tracks.length) return null;
  const nTracks = tracks.length;
  for (let tOff = 0; tOff < nTracks; tOff++) {
    const ti = (Math.abs(seed) + tOff) % nTracks;
    const track = tracks[ti];
    if (!track || track.len < 20) continue;
    const startS = ((Math.abs(seed) * 13 + tOff * 7) % 18);
    for (let s = startS; s < track.len; s += 18) {
      const st = sampleTrackAt(track, s);
      const d = Math.hypot(st.x - camX, st.z - camZ);
      if (d < minDist || d > maxDist) continue;
      if (junctions?.length && junctions.some((j) => Math.hypot(st.x - j.cx, st.z - j.cz) < 22)) continue;
      let blocked = false;
      for (let i = 0; i < (agents?.length || 0); i++) {
        const other = agents[i];
        if (!other || other.trackIdx !== ti) continue;
        if (Math.hypot(other.x - st.x, other.z - st.z) < minClear) { blocked = true; break; }
      }
      if (!blocked) {
        return { trackIdx: ti, s, x: st.x, z: st.z, dirX: st.dirX, dirZ: st.dirZ, yaw: st.yaw };
      }
    }
  }
  return null;
}

export function stepTrafficAgent(agent, dt, { track, aheadGap = Infinity, signalFactor = 1, playerDist = Infinity } = {}) {
  const stepDt = Math.max(0, Math.min(dt || 0.016, 0.05));
  const minGap = agent.minGap ?? 9.5;
  const mustStop = signalFactor <= 0.01 || aheadGap < minGap || playerDist < 7.5;
  const targetSpeed = mustStop ? 0 : agent.maxSpeed;
  if (agent.speed < targetSpeed) {
    agent.speed = Math.min(targetSpeed, agent.speed + 3.2 * stepDt);
    agent.braking = false;
  } else if (agent.speed > targetSpeed) {
    agent.speed = Math.max(targetSpeed, agent.speed - 6.5 * stepDt);
    agent.braking = true;
  } else {
    agent.braking = mustStop && agent.speed <= 0.05;
  }
  const len = track?.len || 1;
  agent.s = (agent.s + agent.speed * stepDt) % len;
  if (agent.s < 0) agent.s += len;
  return agent;
}

const SEDAN_TINTS = [0xf2f4f7, 0x26292e, 0x8f969e, 0x24426b, 0x8d2626];

export async function initCoreTraffic(scene, {
  roads = [],
  masterPlanPack = null,
  heightAt,
  groundAt,
  lighting,
  camera,
  baseUrl = './',
} = {}) {
  if (typeof location !== 'undefined' && new URLSearchParams(location.search).get('ctraffic') === '0') {
    return null;
  }
  const tracks = selectCoreTrafficTracks(roads, { maxTracks: 36 });
  if (!tracks.length) return null;

  const THREE = await import('three');
  const { GLTFLoader } = await import('three/addons/loaders/GLTFLoader.js');
  const { MeshoptDecoder } = await import('three/addons/libs/meshopt_decoder.module.js');
  const { mergeGeometries } = await import('three/addons/utils/BufferGeometryUtils.js');
  const { loadGLBCached } = await import('../core/json_cache.js');
  const { mergeGroupByMaterial } = await import('../core/mesh_batch.js');

  const cleanBase = baseUrl.endsWith('/') ? baseUrl : baseUrl + '/';
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  const [sedanGltf, taxiGltf, busGltf] = await Promise.all([
    loadGLBCached(loader, cleanBase + 'models/veh/veh_sedan_family.glb', { cache: true, retries: 2 }).catch(() => null),
    loadGLBCached(loader, cleanBase + 'models/vehicles/veh_taxi_qinev_b_grade.glb', { cache: true, retries: 2 }).catch(() => null),
    loadGLBCached(loader, cleanBase + 'models/vehicles/veh_bus_dayun_b_grade.glb', { cache: true, retries: 2 }).catch(() => null),
  ]);

  const junctions = extractSignalJunctions(masterPlanPack);
  const root = new THREE.Group();
  root.name = 'CoreSignalTrafficRoot';
  scene.add(root);

  const normalizeProto = (gltf, flipY = false, targetLen = 4.6) => {
    if (!gltf?.scene) return null;
    const holder = new THREE.Group();
    const inner = gltf.scene.clone(true);
    if (flipY) inner.rotation.y = Math.PI;
    inner.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(inner);
    const size = box.getSize(new THREE.Vector3());
    const curLen = Math.max(0.5, size.z);
    const sc = targetLen / curLen;
    inner.scale.setScalar(sc);
    inner.updateMatrixWorld(true);
    const fit = new THREE.Box3().setFromObject(inner);
    const cx = (fit.min.x + fit.max.x) * 0.5;
    const cz = (fit.min.z + fit.max.z) * 0.5;
    inner.position.set(-cx, -fit.min.y, -cz);
    const dropInterior = [];
    inner.traverse((o) => {
      if (o.isMesh) {
        const mn = String(o.material?.name || o.name || '');
        if (/Carpet|SeatLeather|SeatTeal|DashUI|Rotor|Bus_Floor|SeatBlue|SeatShell|PoleYellow|Scanner|CeilLED|Bus_Disc|CarInterior/i.test(mn)) {
          dropInterior.push(o);
          return;
        }
        o.castShadow = false;
        o.receiveShadow = true;
        if (o.material?.map) o.material.map.anisotropy = 4;
      }
    });
    for (const o of dropInterior) o.parent?.remove(o);
    mergeGroupByMaterial(inner, { THREE });
    holder.add(inner);
    return { proto: holder, size: fit.getSize(new THREE.Vector3()) };
  };

  const pSedan = normalizeProto(sedanGltf, false, 4.5);
  const pTaxi = normalizeProto(taxiGltf, true, 4.7);
  const pBus = normalizeProto(busGltf, true, 10.4);
  if (!pSedan && !pTaxi && !pBus) return null;

  const headMat = new THREE.MeshBasicMaterial({ color: 0xfff3cf });
  const tailMat = new THREE.MeshBasicMaterial({ color: 0xff2218 });
  const brakeMat = new THREE.MeshBasicMaterial({ color: 0xff4028 });

  const fleetSpecs = [
    ...(pBus ? Array.from({ length: 8 }, () => ({ kind: 'bus', p: pBus, speed: 7.5, minGap: 16.0 })) : []),
    ...(pTaxi ? Array.from({ length: 14 }, () => ({ kind: 'taxi', p: pTaxi, speed: 10.2, minGap: 10.0 })) : []),
    ...(pSedan ? Array.from({ length: 26 }, (_, i) => ({ kind: 'sedan', p: pSedan, speed: 10.8 + (i % 3) * 0.7, minGap: 9.8, tint: SEDAN_TINTS[i % SEDAN_TINTS.length] })) : []),
  ];

  const agents = [];
  const sampleY = (x, z) => resolveCorridorSampleY(x, z, { heightAt, groundAt });

  fleetSpecs.forEach((spec, idx) => {
    const trackIdx = idx % tracks.length;
    const track = tracks[trackIdx];
    const obj = spec.p.proto.clone(true);
    obj.name = `ctraffic-${spec.kind}-${idx}`;
    if (spec.tint !== undefined) {
      let tinted = false;
      obj.traverse((o) => {
        if (!tinted && o.isMesh && o.material && /body|paint|car/i.test(o.material.name || '')) {
          o.material = o.material.clone();
          o.material.color.setHex(spec.tint);
          tinted = true;
        }
      });
    }
    const hz = spec.p.size.z * 0.5 + 0.03;
    const hx = spec.p.size.x * 0.34;
    const hy = Math.min(0.88, spec.p.size.y * 0.42);
    const hlL = new THREE.BoxGeometry(0.28, 0.12, 0.05); hlL.translate(-hx, hy, hz);
    const hlR = new THREE.BoxGeometry(0.28, 0.12, 0.05); hlR.translate(hx, hy, hz);
    const headGeo = mergeGeometries([hlL.index ? hlL.toNonIndexed() : hlL, hlR.index ? hlR.toNonIndexed() : hlR]);
    hlL.dispose(); hlR.dispose();
    const tlL = new THREE.BoxGeometry(0.32, 0.12, 0.05); tlL.translate(-hx, hy, -hz);
    const tlR = new THREE.BoxGeometry(0.32, 0.12, 0.05); tlR.translate(hx, hy, -hz);
    const tailGeo = mergeGeometries([tlL.index ? tlL.toNonIndexed() : tlL, tlR.index ? tlR.toNonIndexed() : tlR]);
    tlL.dispose(); tlR.dispose();
    const headMesh = new THREE.Mesh(headGeo, headMat);
    const tailMesh = new THREE.Mesh(tailGeo, tailMat);
    const lampGrp = new THREE.Group();
    lampGrp.add(headMesh, tailMesh);
    obj.add(lampGrp);
    root.add(obj);

    const startS = ((idx * 53.7) % Math.max(20, track.len));
    const st = sampleTrackAt(track, startS);
    obj.position.set(st.x, sampleY(st.x, st.z) + 0.03, st.z);
    obj.rotation.y = st.yaw;
    agents.push({
      kind: spec.kind,
      obj,
      lampGrp,
      tailMesh,
      trackIdx,
      s: startS,
      speed: spec.speed * 0.7,
      maxSpeed: spec.speed,
      minGap: spec.minGap,
      braking: false,
      x: st.x,
      z: st.z,
      dirX: st.dirX,
      dirZ: st.dirZ,
    });
  });

  lighting?.register?.(root);

  const byTrack = tracks.map(() => []);
  agents.forEach((a) => byTrack[a.trackIdx].push(a));

  const counts = {
    buses: agents.filter((a) => a.kind === 'bus').length,
    taxis: agents.filter((a) => a.kind === 'taxi').length,
    sedans: agents.filter((a) => a.kind === 'sedan').length,
  };
  let elapsed = 0;
  let recycleTimer = 0;
  let recycleSeed = 0;
  let lastCamX = NaN;
  let lastCamZ = NaN;
  let recycled = 0;
  const stats = {
    ready: true,
    total: agents.length,
    active: agents.length,
    stopped: 0,
    recycled: 0,
    ...counts,
    tracks: tracks.length,
    junctions: junctions.length,
  };
  if (typeof window !== 'undefined') window.__coreTrafficStats = stats;

  return {
    stats,
    update(dt, { pos = null, night = 0 } = {}) {
      elapsed += Math.min(dt || 0.016, 0.05);
      const ref = camera?.position || pos;
      if (ref && ref.y > 105) {
        root.visible = false;
        stats.active = 0;
        return;
      }
      if (!root.visible) root.visible = true;
      const isNight = night > 0.15;
      const liveClk = typeof window !== 'undefined' ? window.__yhSignalClock : null;
      const simElapsed = liveClk?.t0 ? (Date.now() - liveClk.t0) * 0.001 : elapsed;
      const mergedJunctions = liveClk?.junctions?.length
        ? [
          ...liveClk.junctions,
          ...junctions.filter((mj) => !liveClk.junctions.some((lj) => Math.hypot(mj.cx - lj.cx, mj.cz - lj.cz) < 32)),
        ]
        : junctions;
      stats.junctions = mergedJunctions.length;
      if (ref) {
        const jumped = !Number.isFinite(lastCamX) || Math.hypot(ref.x - lastCamX, ref.z - lastCamZ) > 160;
        if (jumped || recycleTimer <= 0) {
          recycleTimer = 0.40;
          if (jumped) { lastCamX = ref.x; lastCamZ = ref.z; }
          let budget = jumped ? 14 : 4;
          const minDist = jumped ? 32 : 85;
          let nearCount = 0;
          for (let i = 0; i < agents.length; i++) {
            if (Math.hypot(agents[i].x - ref.x, agents[i].z - ref.z) <= 260) nearCount++;
          }
          for (let i = 0; i < agents.length && budget > 0 && nearCount < 18; i++) {
            const a = agents[i];
            if (Math.hypot(a.x - ref.x, a.z - ref.z) <= 310) continue;
            const slot = findRecycleSlot(tracks, agents, ref.x, ref.z, {
              minDist,
              maxDist: 245,
              minClear: 18,
              junctions: mergedJunctions,
              seed: recycleSeed++,
            });
            if (!slot) continue;
            const oldList = byTrack[a.trackIdx];
            const oi = oldList.indexOf(a);
            if (oi >= 0) oldList.splice(oi, 1);
            a.trackIdx = slot.trackIdx;
            a.s = slot.s;
            a.x = slot.x;
            a.z = slot.z;
            a.dirX = slot.dirX;
            a.dirZ = slot.dirZ;
            a.speed = a.maxSpeed * 0.75;
            a.braking = false;
            byTrack[slot.trackIdx].push(a);
            a.obj.position.set(slot.x, sampleY(slot.x, slot.z) + 0.03, slot.z);
            a.obj.rotation.y = slot.yaw;
            recycled++;
            nearCount++;
            budget--;
          }
          stats.recycled = recycled;
        }
        recycleTimer -= Math.min(dt || 0.016, 0.05);
      }
      let active = 0;
      let stopped = 0;

      for (let ti = 0; ti < byTrack.length; ti++) {
        const list = byTrack[ti];
        if (!list.length) continue;
        const track = tracks[ti];
        const sorted = list.length > 1 ? [...list].sort((a, b) => a.s - b.s) : list;
        for (let i = 0; i < sorted.length; i++) {
          const a = sorted[i];
          const camD = ref ? Math.hypot(a.x - ref.x, a.z - ref.z) : 0;
          if (camD > 340) {
            a.obj.visible = false;
            continue;
          }
          a.obj.visible = camD <= 220;
          active++;

          let aheadGap = Infinity;
          if (sorted.length > 1) {
            const next = sorted[(i + 1) % sorted.length];
            aheadGap = next.s >= a.s ? (next.s - a.s) : (track.len - a.s + next.s);
          }

          let playerDist = Infinity;
          if (pos) {
            const pdx = pos.x - a.x;
            const pdz = pos.z - a.z;
            const fwd = pdx * a.dirX + pdz * a.dirZ;
            const lat = Math.abs(-pdx * a.dirZ + pdz * a.dirX);
            if (fwd > 0 && fwd < 14 && lat < 2.8) playerDist = fwd;
          }

          const signalFactor = computeSignalBrakeFactor({
            x: a.x,
            z: a.z,
            dirX: a.dirX,
            dirZ: a.dirZ,
            elapsed: simElapsed,
            junctions: mergedJunctions,
          });
          stepTrafficAgent(a, dt, { track, aheadGap, signalFactor, playerDist });
          if (a.speed < 0.2) stopped++;

          const st = sampleTrackAt(track, a.s);
          a.x = st.x;
          a.z = st.z;
          a.dirX = st.dirX;
          a.dirZ = st.dirZ;
          a.obj.position.set(st.x, sampleY(st.x, st.z) + 0.03, st.z);
          a.obj.rotation.y = st.yaw;
          a.lampGrp.visible = isNight || a.braking;
          if (a.tailMesh) a.tailMesh.material = a.braking ? brakeMat : tailMat;
        }
      }
      stats.active = active;
      stats.stopped = stopped;
    },
  };
}
