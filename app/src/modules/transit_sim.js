// Pure simulation logic for intersection signal coordination, bus route following, and interactive taxi driving.
// Zero Three.js or DOM dependencies so Node tests execute directly.

export const SIGNAL_CYCLE = 48;
export const SIGNAL_GREEN_END = 18;
export const SIGNAL_YELLOW_END = 21;
export const SIGNAL_HALF_CYCLE = 24;

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

function normAngle(a) {
  let x = a;
  while (x > Math.PI) x -= Math.PI * 2;
  while (x < -Math.PI) x += Math.PI * 2;
  return x;
}

function lerpAngle(a, b, t) {
  return normAngle(a + normAngle(b - a) * clamp(t, 0, 1));
}

function yawFromDir(tx, tz) {
  // glTF/Blender vehicles face local -Z, so rotation.y maps -Z -> (-sin yaw, -cos yaw).
  return Math.atan2(-tx, -tz);
}

function dirFromYaw(yaw) {
  return [-Math.sin(yaw), -Math.cos(yaw)];
}

/**
 * Cluster traffic signal poles within `radius` metres into orthogonal signalized intersections.
 */
export function clusterSignalIntersections(signals, radius = 48) {
  const clusters = [];
  for (const sig of signals || []) {
    if (!sig || !Number.isFinite(sig.x) || !Number.isFinite(sig.z)) continue;
    let best = null;
    let bestD = radius;
    for (const cl of clusters) {
      const d = Math.hypot(sig.x - cl.cx, sig.z - cl.cz);
      if (d <= bestD) {
        bestD = d;
        best = cl;
      }
    }
    if (!best) {
      best = { idx: clusters.length, sumX: 0, sumZ: 0, cx: sig.x, cz: sig.z, items: [] };
      clusters.push(best);
    }
    best.items.push(sig);
    best.sumX += sig.x;
    best.sumZ += sig.z;
    best.cx = best.sumX / best.items.length;
    best.cz = best.sumZ / best.items.length;
  }

  const out = new Map();
  for (const cl of clusters) {
    const junctionId = `j-${cl.idx}`;
    const junctionOffset = Math.abs(Math.round(cl.cx * 3.1 + cl.cz * 1.7)) % SIGNAL_CYCLE;
    for (const sig of cl.items) {
      const axis = Math.abs(Math.sin(sig.yaw || 0)) >= Math.abs(Math.cos(sig.yaw || 0)) ? 0 : 1;
      out.set(sig.key, {
        junctionId,
        cx: cl.cx,
        cz: cl.cz,
        junctionOffset,
        axis,
      });
    }
  }
  return out;
}

/**
 * Evaluate synchronized vehicular + pedestrian signal heads for an intersection pole.
 * Orthogonal axes (0 vs 1) are offset by half cycle (24s) with 3s yellow + 3s all-red clearance.
 */
export function evalSignalState(elapsed, junctionOffset = 0, axis = 0) {
  const t = (((elapsed + junctionOffset) % SIGNAL_CYCLE) + SIGNAL_CYCLE) % SIGNAL_CYCLE;
  const localT = axis === 0 ? t : (t + SIGNAL_HALF_CYCLE) % SIGNAL_CYCLE;
  const vehColor = localT < SIGNAL_GREEN_END ? 'green' : localT < SIGNAL_YELLOW_END ? 'yellow' : 'red';
  const pedColor = localT < SIGNAL_GREEN_END ? 'green' : 'red';
  const blinkOnWindow = localT >= 15 && localT < SIGNAL_GREEN_END && (Math.floor(localT * 2) % 2 === 1);
  const vehRemain = localT < SIGNAL_GREEN_END
    ? Math.ceil(SIGNAL_GREEN_END - localT)
    : localT < SIGNAL_YELLOW_END
      ? Math.ceil(SIGNAL_YELLOW_END - localT)
      : Math.ceil(SIGNAL_CYCLE - localT);
  const pedRemain = localT < SIGNAL_GREEN_END
    ? Math.ceil(SIGNAL_GREEN_END - localT)
    : Math.ceil(SIGNAL_CYCLE - localT);

  return {
    localT,
    vehColor,
    vehBlink: blinkOnWindow,
    pedColor,
    pedBlink: blinkOnWindow,
    vehRemain,
    pedRemain,
  };
}

function pointSegDist(px, pz, ax, az, bx, bz) {
  const dx = bx - ax;
  const dz = bz - az;
  const l2 = dx * dx + dz * dz;
  if (l2 < 1e-9) return { dist: Math.hypot(px - ax, pz - az), t: 0, x: ax, z: az };
  const t = clamp(((px - ax) * dx + (pz - az) * dz) / l2, 0, 1);
  const x = ax + dx * t;
  const z = az + dz * t;
  return { dist: Math.hypot(px - x, pz - z), t, x, z };
}

function nearestWayIndex(ways, startX, startZ, fx, fz) {
  let bestIdx = -1;
  let bestScore = Infinity;
  for (let i = 0; i < ways.length; i++) {
    const pts = ways[i].p || [];
    for (let k = 0; k + 1 < pts.length; k++) {
      const [ax, az] = pts[k];
      const [bx, bz] = pts[k + 1];
      const hit = pointSegDist(startX, startZ, ax, az, bx, bz);
      const segLen = Math.hypot(bx - ax, bz - az) || 1;
      const align = Math.abs(((bx - ax) / segLen) * fx + ((bz - az) / segLen) * fz);
      const score = hit.dist - align * 6;
      if (score < bestScore) {
        bestScore = score;
        bestIdx = i;
      }
    }
  }
  return bestIdx;
}

function chainConnectedPolyline(ways, seedIdx, fx, fz, maxLen = 1600) {
  const used = new Set([seedIdx]);
  let chain = [...(ways[seedIdx].p || [])];
  if (chain.length < 2) return chain;

  const polylineLen = (pts) => {
    let total = 0;
    for (let i = 0; i + 1 < pts.length; i++) {
      total += Math.hypot(pts[i + 1][0] - pts[i][0], pts[i + 1][1] - pts[i][1]);
    }
    return total;
  };

  while (polylineLen(chain) < maxLen) {
    let added = false;
    const head = chain[0];
    const tail = chain[chain.length - 1];
    let bestTail = null;
    let bestHead = null;

    for (let i = 0; i < ways.length; i++) {
      if (used.has(i)) continue;
      const pts = ways[i].p || [];
      if (pts.length < 2) continue;
      const p0 = pts[0];
      const p1 = pts[pts.length - 1];

      const dT0 = Math.hypot(tail[0] - p0[0], tail[1] - p0[1]);
      const dT1 = Math.hypot(tail[0] - p1[0], tail[1] - p1[1]);
      if (dT0 < 35 && (!bestTail || dT0 < bestTail.d)) bestTail = { idx: i, rev: false, d: dT0 };
      if (dT1 < 35 && (!bestTail || dT1 < bestTail.d)) bestTail = { idx: i, rev: true, d: dT1 };

      const dH0 = Math.hypot(head[0] - p0[0], head[1] - p0[1]);
      const dH1 = Math.hypot(head[0] - p1[0], head[1] - p1[1]);
      if (dH1 < 35 && (!bestHead || dH1 < bestHead.d)) bestHead = { idx: i, rev: false, d: dH1 };
      if (dH0 < 35 && (!bestHead || dH0 < bestHead.d)) bestHead = { idx: i, rev: true, d: dH0 };
    }

    if (bestTail) {
      used.add(bestTail.idx);
      const seg = bestTail.rev ? [...ways[bestTail.idx].p].reverse() : ways[bestTail.idx].p;
      chain = chain.concat(seg.slice(1));
      added = true;
    }
    if (bestHead && !used.has(bestHead.idx)) {
      used.add(bestHead.idx);
      const seg = bestHead.rev ? [...ways[bestHead.idx].p].reverse() : ways[bestHead.idx].p;
      chain = seg.slice(0, -1).concat(chain);
      added = true;
    }
    if (!added) break;
  }

  // Orient chain to agree with bus travel heading near start
  let nearSeg = 0;
  let nearDot = 1;
  if (chain.length >= 2) {
    const segLen = Math.hypot(chain[1][0] - chain[0][0], chain[1][1] - chain[0][1]) || 1;
    nearDot = ((chain[1][0] - chain[0][0]) / segLen) * fx + ((chain[1][1] - chain[0][1]) / segLen) * fz;
    // Use middle-most point nearest start rather than index 0 if longer
    let bestD = Infinity;
    for (let k = 0; k + 1 < chain.length; k++) {
      const [ax, az] = chain[k];
      const [bx, bz] = chain[k + 1];
      const mx = (ax + bx) * 0.5;
      const mz = (az + bz) * 0.5;
      const l = Math.hypot(bx - ax, bz - az) || 1;
      const dd = Math.hypot(mx - chain[nearSeg][0], mz - chain[nearSeg][1]);
      if (k === 0 || dd < bestD) {
        bestD = dd;
        nearDot = ((bx - ax) / l) * fx + ((bz - az) / l) * fz;
      }
    }
  }
  if (nearDot < 0) chain.reverse();
  return chain;
}

/**
 * Build a smooth continuous bus route along a real OSM corridor near (startX, startZ).
 */
export function buildBusRoute(roads, busStops, startX, startZ, startYaw = 0, roadName = '') {
  const [fx, fz] = dirFromYaw(startYaw);
  const allRoads = Array.isArray(roads) ? roads : [];
  const cleanName = roadName && !['市区公交站', '市区道路'].includes(roadName) ? roadName : '';

  let candidates = cleanName
    ? allRoads.filter((r) => r && r.n && (r.n === cleanName || r.n.includes(cleanName) || cleanName.includes(r.n)))
    : [];

  if (candidates.length === 0) {
    candidates = allRoads.filter((r) => {
      if (!r || !Array.isArray(r.p) || r.p.length < 2) return false;
      if (!['trunk', 'primary', 'secondary', 'tertiary'].includes(r.c)) return false;
      for (let k = 0; k + 1 < r.p.length; k++) {
        if (pointSegDist(startX, startZ, r.p[k][0], r.p[k][1], r.p[k + 1][0], r.p[k + 1][1]).dist < 48) return true;
      }
      return false;
    });
  }

  let rawPts = null;
  let roadW = 12;
  if (candidates.length > 0) {
    const seedIdx = nearestWayIndex(candidates, startX, startZ, fx, fz);
    if (seedIdx >= 0) {
      roadW = Number(candidates[seedIdx].w) || 12;
      const chained = chainConnectedPolyline(candidates, seedIdx, fx, fz, 1600);
      if (chained.length >= 2) {
        // Re-verify orientation specifically at closest segment to startX, startZ
        let bestK = 0;
        let bestD = Infinity;
        for (let k = 0; k + 1 < chained.length; k++) {
          const hit = pointSegDist(startX, startZ, chained[k][0], chained[k][1], chained[k + 1][0], chained[k + 1][1]);
          if (hit.dist < bestD) {
            bestD = hit.dist;
            bestK = k;
          }
        }
        const [ax, az] = chained[bestK];
        const [bx, bz] = chained[bestK + 1];
        const l = Math.hypot(bx - ax, bz - az) || 1;
        if (((bx - ax) / l) * fx + ((bz - az) / l) * fz < 0) chained.reverse();
        if (bestD < 75) rawPts = chained;
      }
    }
  }

  // Build cumulative arc length & measure signed right-hand offset from spawn
  let laneOff = 1.8;
  let fallback = false;
  if (!rawPts) {
    fallback = true;
    rawPts = [
      [startX - fx * 180, startZ - fz * 180],
      [startX, startZ],
      [startX + fx * 180, startZ + fz * 180],
    ];
    laneOff = 0;
  } else {
    let bestD = Infinity;
    let bestSigned = 1.8;
    for (let k = 0; k + 1 < rawPts.length; k++) {
      const [ax, az] = rawPts[k];
      const [bx, bz] = rawPts[k + 1];
      const hit = pointSegDist(startX, startZ, ax, az, bx, bz);
      if (hit.dist < bestD) {
        bestD = hit.dist;
        const segLen = Math.hypot(bx - ax, bz - az) || 1;
        const tx = (bx - ax) / segLen;
        const tz = (bz - az) / segLen;
        // Right vector when travelling +tangent (tx, tz) is (-tz, tx)
        const rx = -tz;
        const rz = tx;
        bestSigned = (startX - hit.x) * rx + (startZ - hit.z) * rz;
      }
    }
    const maxSafe = Math.max(2.2, roadW * 0.5 - 2.0);
    laneOff = bestSigned >= 0.4 ? clamp(bestSigned, 1.4, maxSafe) : 1.8;
  }

  // Densify to ~10m samples along shifted right-hand lane
  const shifted = [];
  for (let k = 0; k < rawPts.length; k++) {
    const prev = rawPts[Math.max(0, k - 1)];
    const next = rawPts[Math.min(rawPts.length - 1, k + 1)];
    const tx = next[0] - prev[0];
    const tz = next[1] - prev[1];
    const l = Math.hypot(tx, tz) || 1;
    const rx = -(tz / l);
    const rz = tx / l;
    shifted.push([rawPts[k][0] + rx * laneOff, rawPts[k][1] + rz * laneOff]);
  }

  // Trim oversized routes to ~1500m centered around spawn
  const rawS = [0];
  for (let k = 0; k + 1 < shifted.length; k++) {
    rawS.push(rawS[k] + Math.hypot(shifted[k + 1][0] - shifted[k][0], shifted[k + 1][1] - shifted[k][1]));
  }
  let nearIdx = 0;
  let nearDist = Infinity;
  for (let k = 0; k < shifted.length; k++) {
    const d = Math.hypot(shifted[k][0] - startX, shifted[k][1] - startZ);
    if (d < nearDist) {
      nearDist = d;
      nearIdx = k;
    }
  }
  let trimmed = shifted;
  if (rawS[rawS.length - 1] > 1600) {
    const centerS = rawS[nearIdx];
    const sub = [];
    for (let k = 0; k < shifted.length; k++) {
      if (rawS[k] >= centerS - 750 && rawS[k] <= centerS + 750) sub.push(shifted[k]);
    }
    if (sub.length >= 2) trimmed = sub;
  }

  const pts = [];
  let accumS = 0;
  for (let k = 0; k + 1 < trimmed.length; k++) {
    const [ax, az] = trimmed[k];
    const [bx, bz] = trimmed[k + 1];
    const segLen = Math.hypot(bx - ax, bz - az);
    if (segLen < 0.2) continue;
    const yaw = yawFromDir((bx - ax) / segLen, (bz - az) / segLen);
    const steps = Math.max(1, Math.ceil(segLen / 12));
    for (let j = 0; j < steps; j++) {
      const u = j / steps;
      pts.push({
        x: ax + (bx - ax) * u,
        z: az + (bz - az) * u,
        s: accumS + segLen * u,
        yaw,
      });
    }
    accumS += segLen;
  }
  if (trimmed.length >= 2 && pts.length > 0) {
    const last = trimmed[trimmed.length - 1];
    pts.push({ x: last[0], z: last[1], s: accumS, yaw: pts[pts.length - 1].yaw });
  }

  const totalLen = pts.length > 0 ? pts[pts.length - 1].s : 0;
  if (totalLen < 120) {
    return buildBusRoute([], busStops, startX, startZ, startYaw, '');
  }

  // Snap spawn position startS
  let startS = 0;
  let bestStartD = Infinity;
  for (let k = 0; k + 1 < pts.length; k++) {
    const hit = pointSegDist(startX, startZ, pts[k].x, pts[k].z, pts[k + 1].x, pts[k + 1].z);
    if (hit.dist < bestStartD) {
      bestStartD = hit.dist;
      startS = pts[k].s + (pts[k + 1].s - pts[k].s) * hit.t;
    }
  }

  // Project nearby real bus stops onto route arc length
  const rawStops = [{ s: startS, x: startX, z: startZ, name: `${cleanName || '首末站'} · 乘车点` }];
  for (const bs of busStops || []) {
    if (!bs || !Number.isFinite(bs.x) || !Number.isFinite(bs.z)) continue;
    let bestD = 26;
    let stopS = -1;
    for (let k = 0; k + 1 < pts.length; k++) {
      const hit = pointSegDist(bs.x, bs.z, pts[k].x, pts[k].z, pts[k + 1].x, pts[k + 1].z);
      if (hit.dist < bestD) {
        bestD = hit.dist;
        stopS = pts[k].s + (pts[k + 1].s - pts[k].s) * hit.t;
      }
    }
    if (stopS >= 0) {
      rawStops.push({ s: stopS, x: bs.x, z: bs.z, name: bs.name || `${cleanName || '公交'}站` });
    }
  }
  rawStops.sort((a, b) => a.s - b.s);
  const stops = [];
  for (const st of rawStops) {
    if (!stops.length || Math.abs(st.s - stops[stops.length - 1].s) >= 90) {
      stops.push(st);
    }
  }
  if (stops.length < 2) {
    const endS = startS < totalLen * 0.5 ? totalLen - 25 : 25;
    const endPt = sampleRouteAt({ pts, totalLen }, endS, 1);
    stops.push({ s: endS, x: endPt.x, z: endPt.z, name: `${cleanName || '线路'}终点站` });
    stops.sort((a, b) => a.s - b.s);
  }

  return { pts, totalLen, stops, roadName: cleanName || roadName || '运城公交线', startS, laneOff, fallback };
}

/**
 * Sample route position and heading along bidirectional corridor (smooth U-turn transition near ends).
 */
export function sampleRouteAt(route, s, dir = 1) {
  const pts = route?.pts || [];
  const total = route?.totalLen || 0;
  if (pts.length === 0) return { x: 0, z: 0, yaw: 0 };
  if (pts.length === 1 || total <= 0) return { x: pts[0].x, z: pts[0].z, yaw: pts[0].yaw };

  const sc = clamp(s, 0, total);
  let lo = 0;
  let hi = pts.length - 1;
  while (lo + 1 < hi) {
    const mid = (lo + hi) >> 1;
    if (pts[mid].s <= sc) lo = mid;
    else hi = mid;
  }
  const a = pts[lo];
  const b = pts[hi];
  const span = Math.max(1e-6, b.s - a.s);
  const u = clamp((sc - a.s) / span, 0, 1);
  const x = a.x + (b.x - a.x) * u;
  const z = a.z + (b.z - a.z) * u;
  const baseYaw = lerpAngle(a.yaw, b.yaw, u);
  let yaw = dir >= 0 ? baseYaw : normAngle(baseYaw + Math.PI);

  // Smooth turnaround easing over 8m at endpoints
  const turnDist = dir >= 0 ? sc : total - sc;
  if (turnDist < 8 && total > 30) {
    const opp = normAngle(yaw + Math.PI);
    yaw = lerpAngle(opp, yaw, 0.5 + 0.5 * (turnDist / 8));
  }
  return { x, z, yaw };
}

function findAheadStop(route, s, dir, lastStopS) {
  let best = null;
  let bestDist = Infinity;
  for (const st of route.stops || []) {
    if (Math.abs(st.s - lastStopS) < 25) continue;
    const dist = dir >= 0 ? st.s - s : s - st.s;
    if (dist > 0 && dist <= 35 && dist < bestDist) {
      bestDist = dist;
      best = { stop: st, dist };
    }
  }
  return best;
}

function findRedSignalAhead(bus, signals) {
  if (!signals || signals.length === 0) return null;
  const [fx, fz] = dirFromYaw(bus.rotY || 0);
  const rx = -fz;
  const rz = fx;
  let best = null;
  for (const sig of signals) {
    if (!sig || sig.vehColor === 'green') continue;
    const dx = sig.x - bus.x;
    const dz = sig.z - bus.z;
    const fwdDist = dx * fx + dz * fz;
    if (fwdDist < 3 || fwdDist > 28) continue;
    const latDist = Math.abs(dx * rx + dz * rz);
    if (latDist > 14) continue;
    if (sig.yaw !== undefined) {
      const [sx, sz] = dirFromYaw(sig.yaw);
      const dot = Math.abs(sx * fx + sz * fz);
      if (dot < 0.35 && fwdDist > 18) continue;
    }
    if (!best || fwdDist < best.dist) best = { sig, dist: fwdDist };
  }
  return best;
}

/**
 * Step autonomous corridor bus along its real street route, obeying red/yellow signals & bus stops.
 */
export function stepBusVehicle(bus, dt, ctx = {}) {
  const stepDt = Math.min(Math.max(dt || 0, 0), 0.2);
  const route = bus.route;
  if (!route) return { x: bus.x, z: bus.z, rotY: bus.rotY, speed: 0, state: 'boarding', doorsOpen: true, stopLabel: '' };

  const maxSpeed = 8.5;
  const accel = 2.6;
  const decel = 4.2;

  if (bus.state === undefined) bus.state = 'boarding';
  if (bus.dwell === undefined) bus.dwell = 3.0;
  if (bus.speed === undefined) bus.speed = 0;
  if (bus.dir === undefined) bus.dir = 1;
  if (bus.s === undefined) bus.s = route.startS || 0;
  if (bus.lastStopS === undefined) bus.lastStopS = bus.s;
  if (!bus.stopLabel) bus.stopLabel = route.stops?.[0]?.name || route.roadName;

  let doorsOpen = false;

  if (bus.state === 'boarding') {
    bus.speed = 0;
    doorsOpen = true;
    bus.dwell -= stepDt;
    if (bus.dwell <= 0) {
      bus.state = 'cruising';
      bus.lastStopS = bus.s;
      doorsOpen = false;
    }
  } else {
    const redAhead = findRedSignalAhead(bus, ctx.signals);
    const upcoming = findAheadStop(route, bus.s, bus.dir, bus.lastStopS);
    const needAlight = !!ctx.wantsAlight;
    const needPickup = !!ctx.wantsBoard && Math.abs(bus.s - bus.lastStopS) > 25;

    if (redAhead) {
      const stopMargin = Math.max(0, redAhead.dist - 7.0);
      const cap = stopMargin <= 1.2 ? 0 : Math.sqrt(2 * 2.4 * stopMargin);
      if (bus.speed > cap) bus.speed = Math.max(cap, bus.speed - decel * stepDt);
      else bus.speed = Math.min(cap, bus.speed + accel * 0.5 * stepDt);
      if (stopMargin <= 1.2 && bus.speed < 0.2) bus.speed = 0;
      bus.state = bus.speed < 0.2 ? 'waiting_signal' : 'stopping';
    } else if (needAlight || needPickup || upcoming) {
      bus.state = 'stopping';
      if (needAlight || needPickup || !upcoming) {
        bus.speed = Math.max(0, bus.speed - decel * stepDt);
      } else {
        const cap = upcoming.dist <= 2.2 ? 0 : Math.max(1.8, Math.sqrt(2 * 2.0 * Math.max(0, upcoming.dist - 1.0)));
        if (bus.speed > cap) bus.speed = Math.max(cap, bus.speed - decel * stepDt);
        else bus.speed = Math.min(maxSpeed, Math.min(cap, bus.speed + accel * 0.6 * stepDt));
      }
      const stopHit = upcoming && (upcoming.dist <= 2.2 || (bus.speed <= 0.2 && upcoming.dist <= 6));
      if (stopHit || ((needAlight || needPickup) && bus.speed <= 0.15)) {
        bus.state = 'boarding';
        bus.speed = 0;
        bus.dwell = 6.0;
        doorsOpen = true;
        bus.stopLabel = upcoming ? upcoming.stop.name : (needAlight ? '靠边下客' : '临时上客');
        bus.lastStopS = upcoming ? upcoming.stop.s : bus.s;
      }
    } else {
      bus.state = 'cruising';
      bus.speed = Math.min(maxSpeed, bus.speed + accel * stepDt);
    }
  }

  if (bus.speed > 0 && stepDt > 0) {
    bus.s += bus.dir * bus.speed * stepDt;
    if (bus.s >= route.totalLen) {
      bus.s = route.totalLen;
      bus.dir = -1;
      bus.speed = 0;
      bus.state = 'boarding';
      bus.dwell = 4.0;
      bus.lastStopS = route.totalLen;
      doorsOpen = true;
      bus.stopLabel = route.stops?.[route.stops.length - 1]?.name || '终点折返';
    } else if (bus.s <= 0) {
      bus.s = 0;
      bus.dir = 1;
      bus.speed = 0;
      bus.state = 'boarding';
      bus.dwell = 4.0;
      bus.lastStopS = 0;
      doorsOpen = true;
      bus.stopLabel = route.stops?.[0]?.name || '始发折返';
    }
  }

  const pose = sampleRouteAt(route, bus.s, bus.dir);
  bus.x = pose.x;
  bus.z = pose.z;
  bus.rotY = pose.yaw;
  bus.doorsOpen = doorsOpen;
  return {
    x: bus.x,
    z: bus.z,
    rotY: bus.rotY,
    speed: bus.speed,
    state: bus.state,
    doorsOpen,
    stopLabel: bus.stopLabel,
  };
}

/**
 * Step player-driven Ackermann taxi physics with collision pushOut and world bounds clamping.
 */
export function stepTaxiVehicle(taxi, dt, input = {}, ctx = {}) {
  const stepDt = Math.min(Math.max(dt || 0, 0), 0.1);
  const wheelBase = 2.7;
  const maxSpeed = input.run ? 18.0 : 14.0;
  const maxRev = -4.5;
  const accel = 7.5;
  const brake = 12.0;
  const drag = 1.8;
  const maxSteer = 0.52;

  if (taxi.speed === undefined) taxi.speed = 0;
  if (taxi.steer === undefined) taxi.steer = 0;

  const fwd = clamp(Number(input.fwd) || 0, -1, 1);
  const side = clamp(Number(input.side) || 0, -1, 1);

  if (fwd > 0) {
    const rate = taxi.speed < 0 ? brake : accel;
    taxi.speed = Math.min(maxSpeed, taxi.speed + fwd * rate * stepDt);
  } else if (fwd < 0) {
    const rate = taxi.speed > 0 ? brake : accel * 0.7;
    taxi.speed = Math.max(maxRev, taxi.speed + fwd * rate * stepDt);
  } else {
    const drop = drag * stepDt;
    if (Math.abs(taxi.speed) <= drop) taxi.speed = 0;
    else taxi.speed -= Math.sign(taxi.speed) * drop;
  }

  // Positive `side` (KeyD) turns RIGHT -> decreases Three.js rotation.y when moving forward;
  // speed-sensitive damping keeps high-speed steering smooth and predictable.
  const effMaxSteer = maxSteer / (1 + Math.abs(taxi.speed) * 0.14);
  const targetSteer = -side * effMaxSteer;
  taxi.steer += (targetSteer - taxi.steer) * Math.min(1, stepDt * 10);

  if (Math.abs(taxi.speed) > 0.02 && stepDt > 0) {
    const omega = (taxi.speed / wheelBase) * Math.tan(taxi.steer);
    taxi.rotY = normAngle((taxi.rotY || 0) + omega * stepDt);
  }

  const [fx, fz] = dirFromYaw(taxi.rotY || 0);
  let nx = taxi.x + fx * taxi.speed * stepDt;
  let nz = taxi.z + fz * taxi.speed * stepDt;

  if (typeof ctx.pushOut === 'function') {
    const pushed = ctx.pushOut(nx, nz, 1.35);
    if (pushed && Number.isFinite(pushed.x) && Number.isFinite(pushed.z)) {
      const disp = Math.hypot(pushed.x - nx, pushed.z - nz);
      nx = pushed.x;
      nz = pushed.z;
      if (disp > 0.02) taxi.speed *= 0.25;
    }
  }
  if (typeof ctx.clampBounds === 'function') {
    const cl = ctx.clampBounds(nx, nz);
    if (cl && Number.isFinite(cl.x) && Number.isFinite(cl.z)) {
      nx = cl.x;
      nz = cl.z;
    }
  }

  taxi.x = nx;
  taxi.z = nz;
  return {
    x: taxi.x,
    z: taxi.z,
    rotY: taxi.rotY,
    speed: taxi.speed,
    steer: taxi.steer,
  };
}
