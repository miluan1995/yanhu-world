// modules/outerfurniture.js — 外围 P1–P10 扩展片区流式国标街具模块（单挑路灯 + 110mm 人行护栏 + 阻车桩）
// 自研 MIT 代码：按相机位置以 500 m 分块按需构建，严格避让 N0 既有区、盐湖南岸、并排车道、路口与城建楼体；
// 并在 city.js LOD0 瓦片就绪后自动升级贴合 2.5 m 精度人行道顶面。
import * as THREE from 'three';
import { FurnKit, polyFrame } from './furniture.js';
import { registerSigns, signF, createDynamicGuideTex } from './signs.js';
import { isOuterCorridorOwned } from './outer_corridors.js';

const CELL = 500;
const ROAD_CELL = 64;
const ACTIVE_R = 2;      // 相机周围 ±2 格（约 1 km）
const EVICT_DIST = 1450; // 超出 1.45 km 淘汰 LRU 缓存
const MAX_CACHED = 12;
const BUILDS_PER_TICK = 2;

function segDist2(x, z, ax, az, bx, bz) {
  const ex = bx - ax, ez = bz - az, L2 = ex * ex + ez * ez || 1;
  const t = Math.max(0, Math.min(1, ((x - ax) * ex + (z - az) * ez) / L2));
  const dx = x - (ax + ex * t), dz = z - (az + ez * t);
  return dx * dx + dz * dz;
}

function resampleSub(pts, step = 2) {
  const out = [pts[0]];
  for (let i = 1; i < pts.length; i++) {
    const [ax, az] = pts[i - 1], [bx, bz] = pts[i];
    const L = Math.hypot(bx - ax, bz - az);
    const n = Math.max(1, Math.floor(L / step));
    for (let k = 1; k <= n; k++) out.push([ax + (bx - ax) * k / n, az + (bz - az) * k / n]);
  }
  return out;
}

function clipSubPolylines(pts, x0, x1, z0, z1, pad = 22) {
  const bx0 = x0 - pad, bx1 = x1 + pad, bz0 = z0 - pad, bz1 = z1 + pad;
  const subs = [];
  let cur = null;
  for (let i = 0; i + 1 < pts.length; i++) {
    const a = pts[i], b = pts[i + 1];
    const minX = Math.min(a[0], b[0]), maxX = Math.max(a[0], b[0]);
    const minZ = Math.min(a[1], b[1]), maxZ = Math.max(a[1], b[1]);
    const hit = maxX >= bx0 && minX <= bx1 && maxZ >= bz0 && minZ <= bz1;
    if (hit) {
      if (!cur) cur = [a, b];
      else cur.push(b);
    } else if (cur) {
      subs.push(cur);
      cur = null;
    }
  }
  if (cur) subs.push(cur);
  return subs;
}

function disposeGroup(grp) {
  const mats = new Set();
  grp.traverse((o) => {
    if (o.geometry) o.geometry.dispose();
    if (o.material) {
      if (Array.isArray(o.material)) o.material.forEach(m => mats.add(m));
      else mats.add(o.material);
    }
  });
  for (const m of mats) m.dispose?.();
}

export function init(scene, { atlas, camera, lighting, placement, worldExtent, busStops = null } = {}) {
  if (!scene || !atlas?.roads?.length || !camera) return null;

  const n0x0 = (worldExtent?.x0 ?? -820) - 16;
  const n0x1 = (worldExtent?.x1 ?? 2463) + 16;
  const n0z0 = (worldExtent?.z0 ?? -2298) - 16;
  const n0z1 = (worldExtent?.z1 ?? 1697) + 16;

  // 1) 构建全路网防串道、匝道展宽与动态交叉口索引（64 m 格），同步总规划防喇叭口偏位规则
  const roadGrid = new Map();
  const rampGrid = new Map();
  const juncGrid = new Map();
  const topoDeg = new Map();
  const cellRoads = new Map();
  const outerRoads = [];

  const pushSegTo = (grid, rec, ax, az, bx, bz, pad = 0) => {
    const gx0 = Math.floor((Math.min(ax, bx) - pad) / ROAD_CELL);
    const gx1 = Math.floor((Math.max(ax, bx) + pad) / ROAD_CELL);
    const gz0 = Math.floor((Math.min(az, bz) - pad) / ROAD_CELL);
    const gz1 = Math.floor((Math.max(az, bz) + pad) / ROAD_CELL);
    for (let gx = gx0; gx <= gx1; gx++) {
      for (let gz = gz0; gz <= gz1; gz++) {
        const k = gx + ',' + gz;
        let arr = grid.get(k);
        if (!arr) { arr = []; grid.set(k, arr); }
        arr.push(rec);
      }
    }
  };
  const pushJunc = (x, z, rad) => {
    const r = Math.min(42, rad);
    const rec = [x, z, r];
    const gx0 = Math.floor((x - r) / ROAD_CELL), gx1 = Math.floor((x + r) / ROAD_CELL);
    const gz0 = Math.floor((z - r) / ROAD_CELL), gz1 = Math.floor((z + r) / ROAD_CELL);
    for (let gx = gx0; gx <= gx1; gx++) for (let gz = gz0; gz <= gz1; gz++) {
      const k = gx + ',' + gz;
      let arr = juncGrid.get(k);
      if (!arr) { arr = []; juncGrid.set(k, arr); }
      arr.push(rec);
    }
  };

  const VALID_NET = new Set([
    'motorway', 'motorway_link', 'trunk', 'trunk_link',
    'primary', 'primary_link', 'secondary', 'secondary_link',
    'tertiary', 'tertiary_link',
  ]);

  let maxOuterHw = 16;
  for (let i = 0; i < atlas.roads.length; i++) {
    const r = atlas.roads[i];
    if (!VALID_NET.has(r.c)) continue;
    if (!Array.isArray(r.p) || r.p.length < 2) continue;
    const rawW = Number(r.w || 10);
    const hw = Math.max(3.5, rawW * 0.5);
    if (hw > maxOuterHw) maxOuterHw = hw;
    const isLink = /_link$/.test(r.c);
    const dynRad = isLink ? 28 : Math.max(24, rawW * 1.45);
    for (let k = 0; k + 1 < r.p.length; k++) {
      const [ax, az] = r.p[k], [bx, bz] = r.p[k + 1];
      pushSegTo(roadGrid, [ax, az, bx, bz, hw, i], ax, az, bx, bz, hw + 2);
      if (isLink) pushSegTo(rampGrid, [ax, az, bx, bz, 18], ax, az, bx, bz, 20);
    }
    if (isLink) {
      const p0 = r.p[0], p1 = r.p[r.p.length - 1];
      pushJunc(p0[0], p0[1], 28);
      pushJunc(p1[0], p1[1], 28);
    }
    for (const pt of r.p) {
      const dk = Math.round(pt[0] / 4) + ',' + Math.round(pt[1] / 4);
      let entry = topoDeg.get(dk);
      if (!entry) { entry = { c: 0, x: pt[0], z: pt[1], r: dynRad }; topoDeg.set(dk, entry); }
      entry.c++;
      if (dynRad > entry.r) entry.r = dynRad;
    }

    if (!['trunk', 'primary', 'secondary'].includes(r.c) || /高速/.test(r.n || '')) continue;
    let allInsideN0 = true;
    let allSouthLake = true;
    for (const [px, pz] of r.p) {
      if (!(px >= n0x0 && px <= n0x1 && pz >= n0z0 && pz <= n0z1)) allInsideN0 = false;
      if (pz <= 1350) allSouthLake = false;
    }
    if (allInsideN0 || allSouthLake) continue;

    const entry = { r, rIdx: i, hw, rawW, isMain: r.c === 'trunk' || r.c === 'primary' };
    outerRoads.push(entry);

    const seenCells = new Set();
    for (let k = 0; k + 1 < r.p.length; k++) {
      const [ax, az] = r.p[k], [bx, bz] = r.p[k + 1];
      const cx0 = Math.floor((Math.min(ax, bx) - 20) / CELL);
      const cx1 = Math.floor((Math.max(ax, bx) + 20) / CELL);
      const cz0 = Math.floor((Math.min(az, bz) - 20) / CELL);
      const cz1 = Math.floor((Math.max(az, bz) + 20) / CELL);
      for (let gx = cx0; gx <= cx1; gx++) {
        for (let gz = cz0; gz <= cz1; gz++) {
          const ck = gx + ',' + gz;
          if (seenCells.has(ck)) continue;
          seenCells.add(ck);
          let list = cellRoads.get(ck);
          if (!list) { list = []; cellRoads.set(ck, list); }
          list.push(entry);
        }
      }
    }
  }
  for (const e of topoDeg.values()) {
    if (e.c >= 3) pushJunc(e.x, e.z, e.r);
  }

  const root = new THREE.Group();
  root.name = 'outer-city-furniture';
  scene.add(root);

  const inN0OrSouth = (x, z) => (x >= n0x0 && x <= n0x1 && z >= n0z0 && z <= n0z1) || z > 1350;
  const BAD_ZONES = new Set(['WATER', 'SALT', 'AIR']);
  const badZoneOrArea = (x, z) => {
    if (Math.hypot(x - 4145.9, z + 11347.4) < 150 || Math.hypot(x + 1222.9, z + 9386.6) < 120) return true;
    if (!placement) return false;
    if (placement.areaAt?.(x, z) === 'L0') return true;
    const lu = placement.zoneAt?.(x, z);
    return !!(lu && BAD_ZONES.has(lu));
  };

  const inOtherRoad = (x, z, skipIdx, margin) => {
    const qPad = Math.max(16, maxOuterHw + margin + 1);
    const gx0 = Math.floor((x - qPad) / ROAD_CELL), gx1 = Math.floor((x + qPad) / ROAD_CELL);
    const gz0 = Math.floor((z - qPad) / ROAD_CELL), gz1 = Math.floor((z + qPad) / ROAD_CELL);
    for (let gx = gx0; gx <= gx1; gx++) {
      for (let gz = gz0; gz <= gz1; gz++) {
        const list = roadGrid.get(gx + ',' + gz);
        if (!list) continue;
        for (let i = 0; i < list.length; i++) {
          const s = list[i];
          if (s[5] === skipIdx) continue;
          const lim = s[4] + margin;
          if (segDist2(x, z, s[0], s[1], s[2], s[3]) < lim * lim) return true;
        }
      }
    }
    return false;
  };
  const inOuterJuncOrRamp = (x, z) => {
    const k = Math.floor(x / ROAD_CELL) + ',' + Math.floor(z / ROAD_CELL);
    const jList = juncGrid.get(k);
    if (jList) {
      for (let i = 0; i < jList.length; i++) {
        const j = jList[i];
        if ((x - j[0]) * (x - j[0]) + (z - j[1]) * (z - j[1]) < j[2] * j[2]) return true;
      }
    }
    const gx0 = Math.floor((x - 20) / ROAD_CELL), gx1 = Math.floor((x + 20) / ROAD_CELL);
    const gz0 = Math.floor((z - 20) / ROAD_CELL), gz1 = Math.floor((z + 20) / ROAD_CELL);
    for (let gx = gx0; gx <= gx1; gx++) for (let gz = gz0; gz <= gz1; gz++) {
      const rList = rampGrid.get(gx + ',' + gz);
      if (!rList) continue;
      for (let i = 0; i < rList.length; i++) {
        const s = rList[i];
        if (segDist2(x, z, s[0], s[1], s[2], s[3]) < s[4] * s[4]) return true;
      }
    }
    return false;
  };

  const sampleOuterY = (x, z) => {
    const cy = window.__city?.heightAt?.(x, z);
    if (Number.isFinite(cy)) return cy;
    if (z < -6500) {
      const dy = window.__lmDistrictH?.(x, z);
      if (Number.isFinite(dy)) return dy;
    }
    return null;
  };

  const _probe = new THREE.Vector3();
  const hitsCityBuilding = (x, z, y, r = 0.85) => {
    const push = window.__city?.pushOut;
    if (!push) return false;
    _probe.set(x, 0, z);
    push(_probe, r, y);
    return Math.hypot(_probe.x - x, _probe.z - z) > 0.05;
  };

  const built = new Map();
  const stats = { cells: 0, outerRoads: outerRoads.length, lamps: 0, railBays: 0, bollards: 0, signals: 0, guideSigns: 0 };
  let clockTick = 0;

  const updateGlobalStats = () => {
    let lamps = 0, railBays = 0, bollards = 0, signals = 0, guideSigns = 0, visibleCells = 0;
    for (const e of built.values()) {
      if (e.grp.visible) visibleCells++;
      lamps += e.lamps;
      railBays += e.railBays;
      bollards += e.bollards;
      signals += e.signals || 0;
      guideSigns += e.guideSigns || 0;
    }
    stats.cells = built.size;
    stats.visibleCells = visibleCells;
    stats.lamps = lamps;
    stats.railBays = railBays;
    stats.bollards = bollards;
    stats.signals = signals;
    stats.guideSigns = guideSigns;
    window.__outerM3Stats = { ...stats };
  };

  const buildCell = (gx, gz, alreadyLod0 = false) => {
    const key = gx + ',' + gz;
    const list = cellRoads.get(key);
    if (!list?.length) return null;

    const x0 = gx * CELL, x1 = x0 + CELL, z0 = gz * CELL, z1 = z0 + CELL;
    const lampKit = registerSigns(new FurnKit({ name: 'outer-m3-' + key, chunk: CELL, shadows: false }));
    const railKit = new FurnKit({ name: 'outer-m3r-' + key, chunk: CELL, shadows: false });
    const lamp10 = lampKit.item('cobra', { h: 10 });
    const bol = lampKit.item('bollard');
    const rail = railKit.item('rail');
    const sigItem = lampKit.item('signal', { h: 6.8, arm: 7.5 });
    const placedOuterJuncs = [];

    const localLamps = [];
    const nearLocalLamp = (x, z) => {
      for (let i = 0; i < localLamps.length; i++) {
        const dx = localLamps[i][0] - x, dz = localLamps[i][1] - z;
        if (dx * dx + dz * dz < 64) return true; // 8 m 内不重复堆灯
      }
      return false;
    };

    let lamps = 0, railBays = 0, bollards = 0, signals = 0, guideSigns = 0;
    let probe = null;
    let sawValidHeight = false;

    for (const { r, rIdx, hw, isMain } of list) {
      const subs = clipSubPolylines(r.p, x0, x1, z0, z1, 22);
      for (const sub of subs) {
        const pts = resampleSub(sub, 2);
        if (pts.length < 2) continue;
        const F = polyFrame(pts, 0);
        if (F.len < 24) continue;

        const lampSp = isMain ? 30 : 34;
        const lampOff = hw + 0.65;
        const railOff = hw + 0.30;
        const bolOff = hw + 0.55;

        const juncClearR = Math.max(24, hw * 2.9);
        for (const sd of [1, -1]) {
          const ph = (!isMain && sd < 0) ? lampSp * 0.5 : 0;
          for (let s = 16 + ph; s <= F.len - 16; s += lampSp) {
            const [x, , z, tx, tz] = F.at(s), rx = -tz * sd, rz = tx * sd;
            const lx = x + rx * lampOff, lz = z + rz * lampOff;
            if (Math.floor(lx / CELL) !== gx || Math.floor(lz / CELL) !== gz) continue;
            if (inN0OrSouth(lx, lz) || badZoneOrArea(lx, lz) || isOuterCorridorOwned(r.n, lx, lz)) continue;
            if (inOuterJuncOrRamp(lx, lz)) continue;
            if (placement && (placement.nearJunction(lx, lz, juncClearR) || placement.inKeepout(lx, lz, 2.0) || placement.inBuilding(lx, lz, 0.85))) continue;
            if (inOtherRoad(lx, lz, rIdx, 0.65) || nearLocalLamp(lx, lz)) continue;
            if (busStops?.near?.(lx, lz, 7)) continue;
            const y = sampleOuterY(lx, lz);
            if (y === null) continue;
            sawValidHeight = true;
            if (hitsCityBuilding(lx, lz, y, 0.85)) continue;
            lampKit.add(lamp10, lx, y, lz, Math.atan2(-rz, rx));
            localLamps.push([lx, lz]);
            if (!probe) probe = [lx, lz, y];
            lamps++;
          }

          if (isMain) {
            for (let s = 16; s + 2 <= F.len - 16; s += 2) {
              const rel = (s - 16) % 30;
              if (rel < 18) {
                const [x0_, , z0_, tx0, tz0] = F.at(s), [x1_, , z1_, tx1, tz1] = F.at(s + 2);
                const ax = x0_ + (-tz0 * sd) * railOff, az = z0_ + (tx0 * sd) * railOff;
                const bx = x1_ + (-tz1 * sd) * railOff, bz = z1_ + (tx1 * sd) * railOff;
                const mx = (ax + bx) * 0.5, mz = (az + bz) * 0.5;
                if (Math.floor(mx / CELL) !== gx || Math.floor(mz / CELL) !== gz) continue;
                const segLen = Math.hypot(bx - ax, bz - az);
                if (segLen < 0.5 || segLen > 3.5) continue;
                if (inN0OrSouth(mx, mz) || badZoneOrArea(mx, mz) || isOuterCorridorOwned(r.n, mx, mz)) continue;
                if (inOuterJuncOrRamp(ax, az) || inOuterJuncOrRamp(bx, bz) || inOuterJuncOrRamp(mx, mz)) continue;
                if (placement && (placement.nearJunction(mx, mz, juncClearR) || placement.inKeepout(mx, mz, 2.0) || placement.inBuilding(mx, mz, 0.7))) continue;
                if (inOtherRoad(ax, az, rIdx, 0.55) || inOtherRoad(bx, bz, rIdx, 0.55) || inOtherRoad(mx, mz, rIdx, 0.55)) continue;
                if (busStops?.near?.(mx, mz, 12)) continue;
                const ya = sampleOuterY(ax, az), yb = sampleOuterY(bx, bz);
                if (ya === null || yb === null) continue;
                sawValidHeight = true;
                if (hitsCityBuilding(mx, mz, ya, 0.7)) continue;
                railKit.add(rail, ax, ya, az, Math.atan2(bx - ax, bz - az), segLen);
                if (!probe) probe = [ax, az, ya];
                railBays++;
              } else if (rel === 18 || rel === 28) {
                const [x0_, , z0_, tx0, tz0] = F.at(s);
                const bx = x0_ + (-tz0 * sd) * bolOff, bz = z0_ + (tx0 * sd) * bolOff;
                if (Math.floor(bx / CELL) !== gx || Math.floor(bz / CELL) !== gz) continue;
                if (inN0OrSouth(bx, bz) || badZoneOrArea(bx, bz) || isOuterCorridorOwned(r.n, bx, bz)) continue;
                if (inOuterJuncOrRamp(bx, bz)) continue;
                if (placement && (placement.nearJunction(bx, bz, juncClearR) || placement.inKeepout(bx, bz, 2.0) || placement.inBuilding(bx, bz, 0.6))) continue;
                if (inOtherRoad(bx, bz, rIdx, 0.6)) continue;
                if (busStops?.near?.(bx, bz, 10)) continue;
                const yb = sampleOuterY(bx, bz);
                if (yb === null) continue;
                sawValidHeight = true;
                if (hitsCityBuilding(bx, bz, yb, 0.6)) continue;
                lampKit.add(bol, bx, yb, bz, 0);
                if (!probe) probe = [bx, bz, yb];
                bollards++;
              }
            }
          } else {
            for (let s = 20; s <= F.len - 20; s += 60) {
              const [x0_, , z0_, tx0, tz0] = F.at(s);
              const bx = x0_ + (-tz0 * sd) * bolOff, bz = z0_ + (tx0 * sd) * bolOff;
              if (Math.floor(bx / CELL) !== gx || Math.floor(bz / CELL) !== gz) continue;
              if (inN0OrSouth(bx, bz) || badZoneOrArea(bx, bz) || isOuterCorridorOwned(r.n, bx, bz)) continue;
              if (inOuterJuncOrRamp(bx, bz)) continue;
              if (placement && (placement.nearJunction(bx, bz, juncClearR) || placement.inKeepout(bx, bz, 2.0) || placement.inBuilding(bx, bz, 0.6))) continue;
              if (inOtherRoad(bx, bz, rIdx, 0.6)) continue;
              if (busStops?.near?.(bx, bz, 10)) continue;
              const yb = sampleOuterY(bx, bz);
              if (yb === null) continue;
              sawValidHeight = true;
              if (hitsCityBuilding(bx, bz, yb, 0.6)) continue;
              lampKit.add(bol, bx, yb, bz, 0);
              if (!probe) probe = [bx, bz, yb];
              bollards++;
            }
          }
        }
      }
    }

    // 外围主干道十字路口补齐悬臂信号灯与面向来车的中文蓝牌（每 500 m 格最多 4 处，间距 >= 90 m）
    if (sawValidHeight && list.length) {
      const seenJ = [];
      for (const { r, hw, isMain } of list) {
        if (!isMain || !r.p || r.p.length < 2) continue;
        const F = polyFrame(r.p, 0);
        if (F.len < 60) continue;
        for (const s of [22, F.len - 22]) {
          if (placedOuterJuncs.length >= 4) break;
          const [jx, , jz, tx, tz] = F.at(s);
          if (Math.floor(jx / CELL) !== gx || Math.floor(jz / CELL) !== gz) continue;
          if (inN0OrSouth(jx, jz) || badZoneOrArea(jx, jz)) continue;
          if (!inOuterJuncOrRamp(jx, jz)) continue;
          if (seenJ.some(([ox, oz]) => Math.hypot(jx - ox, jz - oz) < 90)) continue;
          const rx = -tz, rz = tx;
          const sx = jx + rx * (hw + 0.75), sz = jz + rz * (hw + 0.75);
          const sy = sampleOuterY(sx, sz);
          if (sy === null || hitsCityBuilding(sx, sz, sy, 1.0)) continue;
          const rotY = Math.atan2(-rz, rx);
          lampKit.add(sigItem, sx, sy, sz, rotY);
          signals++;
          if (guideSigns < 2) {
            const gxP = jx - tx * 16 + rx * (hw + 0.85);
            const gzP = jz - tz * 16 + rz * (hw + 0.85);
            const gyP = sampleOuterY(gxP, gzP);
            if (gyP !== null && !hitsCityBuilding(gxP, gzP, gyP, 1.2)) {
              const rName = r.n || '运城主干道';
              const gKey = `dyn_guide_outer_${key}_${guideSigns}`;
              const tex = createDynamicGuideTex({ straight: rName, left: '城区方向', right: '环线方向' });
              if (tex) {
                lampKit.mats['sign_' + gKey] = new THREE.MeshStandardMaterial({ color: 0xffffff, map: tex, roughness: 0.35, metalness: 0.0, side: THREE.FrontSide });
                lampKit.geo.set(gKey, signF(gKey, { arm: 6.0, clr: 5.5, faceTraffic: true }));
                lampKit.add(gKey, gxP, gyP, gzP, rotY);
                guideSigns++;
              }
            }
          }
          seenJ.push([jx, jz]);
          placedOuterJuncs.push([jx, jz]);
        }
      }
    }

    if (!sawValidHeight) return null; // 瓦片地形尚未就绪，下个 tick 再补建

    const grp = new THREE.Group();
    grp.name = 'outer-m3-cell-' + key;
    if (lamps > 0 || bollards > 0 || signals > 0 || guideSigns > 0) lampKit.build(grp);
    if (railBays > 0) railKit.build(grp);
    root.add(grp);
    if (grp.children.length) lighting?.register?.(grp);

    const entry = {
      gx, gz,
      cx: x0 + CELL * 0.5, cz: z0 + CELL * 0.5,
      grp, lampKit, railKit,
      probeX: probe ? probe[0] : (x0 + CELL * 0.5),
      probeZ: probe ? probe[1] : (z0 + CELL * 0.5),
      probeY: probe ? probe[2] : 0,
      hasProbe: !!probe,
      rebuilt: alreadyLod0,
      lastUsed: ++clockTick,
      lamps, railBays, bollards, signals, guideSigns,
    };
    built.set(key, entry);
    return entry;
  };

  const evictFarIfNeeded = (cx, cz) => {
    if (built.size <= MAX_CACHED) return;
    const candidates = [];
    for (const [k, e] of built) {
      const d = Math.hypot(e.cx - cx, e.cz - cz);
      if (d > EVICT_DIST) candidates.push([e.lastUsed, k, e]);
    }
    candidates.sort((a, b) => a[0] - b[0]);
    for (let i = 0; i < candidates.length && built.size > MAX_CACHED; i++) {
      const [, k, e] = candidates[i];
      root.remove(e.grp);
      disposeGroup(e.grp);
      built.delete(k);
    }
  };

  const tick = () => {
    clockTick++;
    const cx = camera.position.x, cz = camera.position.z;
    const cgx = Math.floor(cx / CELL), cgz = Math.floor(cz / CELL);

    const wanted = [];
    for (let dx = -ACTIVE_R; dx <= ACTIVE_R; dx++) {
      for (let dz = -ACTIVE_R; dz <= ACTIVE_R; dz++) {
        const gx = cgx + dx, gz = cgz + dz;
        const key = gx + ',' + gz;
        if (!cellRoads.has(key)) continue;
        const dist2 = dx * dx + dz * dz;
        if (dist2 > 5) continue;
        wanted.push([dist2, gx, gz, key]);
      }
    }
    wanted.sort((a, b) => a[0] - b[0]);

    let work = 0;
    for (const [, gx, gz, key] of wanted) {
      const cur = built.get(key);
      if (cur) {
        cur.lastUsed = clockTick;
        if (cur.hasProbe && work < BUILDS_PER_TICK) {
          const ny = sampleOuterY(cur.probeX, cur.probeZ);
          if (ny !== null && Math.abs(ny - cur.probeY) > 0.16) {
            root.remove(cur.grp);
            disposeGroup(cur.grp);
            built.delete(key);
            buildCell(gx, gz, true);
            work++;
          }
        }
      } else if (work < BUILDS_PER_TICK) {
        if (buildCell(gx, gz, false)) work++;
      }
    }

    evictFarIfNeeded(cx, cz);
    for (const e of built.values()) e.grp.visible = Math.hypot(e.cx - cx, e.cz - cz) <= 1050;

    const sunDir = lighting?.su?.sunPosition?.value;
    if (sunDir) {
      for (const e of built.values()) if (e.grp.visible) e.lampKit.night(sunDir);
    }
    updateGlobalStats();
  };

  window.__syncOuterFurniture = tick;
  updateGlobalStats();
  tick();
  setInterval(tick, 750);
  return { root, tick, stats };
}
