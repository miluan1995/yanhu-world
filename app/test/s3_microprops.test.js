import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { S3_MODEL_FILES, S3_MICROPROP_FILES } from '../src/modules/s3campus.js';

const ROOT = path.resolve(import.meta.dirname, '..', '..');
const PUB = path.join(ROOT, 'app', 'public');
const SOFT_ROADS = new Set(['gujie', 'footway', 'path', 'steps', 'pedestrian', 'cycleway', 'track', 'bridleway']);

function readJson(rel) {
  return JSON.parse(fs.readFileSync(path.join(PUB, rel), 'utf-8'));
}

function paethPredictor(a, b, c) {
  const p = a + b - c;
  const pa = Math.abs(p - a);
  const pb = Math.abs(p - b);
  const pc = Math.abs(p - c);
  if (pa <= pb && pa <= pc) return a;
  if (pb <= pc) return b;
  return c;
}

function decodePngRgb(filePath) {
  const buf = fs.readFileSync(filePath);
  let off = 8;
  let width = 0, height = 0, colorType = 0;
  const idat = [];
  while (off < buf.length) {
    const len = buf.readUInt32BE(off);
    const type = buf.toString('ascii', off + 4, off + 8);
    const data = buf.subarray(off + 8, off + 8 + len);
    if (type === 'IHDR') {
      width = data.readUInt32BE(0);
      height = data.readUInt32BE(4);
      colorType = data[9];
    } else if (type === 'IDAT') idat.push(data);
    else if (type === 'IEND') break;
    off += 12 + len;
  }
  const bpp = colorType === 6 ? 4 : 3;
  const stride = width * bpp;
  const raw = zlib.inflateSync(Buffer.concat(idat));
  const out = new Uint8Array(width * height * 3);
  const prevRow = new Uint8Array(stride);
  const curRow = new Uint8Array(stride);
  for (let y = 0; y < height; y++) {
    const rowStart = y * (stride + 1);
    const filter = raw[rowStart];
    for (let i = 0; i < stride; i++) {
      const x = raw[rowStart + 1 + i];
      const a = i >= bpp ? curRow[i - bpp] : 0;
      const b = prevRow[i];
      const c = i >= bpp ? prevRow[i - bpp] : 0;
      let v = x;
      if (filter === 1) v = (x + a) & 255;
      else if (filter === 2) v = (x + b) & 255;
      else if (filter === 3) v = (x + ((a + b) >> 1)) & 255;
      else if (filter === 4) v = (x + paethPredictor(a, b, c)) & 255;
      curRow[i] = v;
    }
    const dst = y * width * 3;
    for (let x = 0; x < width; x++) {
      out[dst + x * 3] = curRow[x * bpp];
      out[dst + x * 3 + 1] = curRow[x * bpp + 1];
      out[dst + x * 3 + 2] = curRow[x * bpp + 2];
    }
    prevRow.set(curRow);
  }
  return { width, height, data: out };
}

function pip(x, z, p) {
  let inside = false;
  for (let i = 0, j = p.length - 1; i < p.length; j = i++) {
    const [xi, zi] = p[i];
    const [xj, zj] = p[j];
    if ((zi > z) !== (zj > z) && x < ((xj - xi) * (z - zi)) / (zj - zi || 1e-12) + xi) inside = !inside;
  }
  return inside;
}

function segClosest(x, z, ax, az, bx, bz) {
  const ex = bx - ax;
  const ez = bz - az;
  const l2 = ex * ex + ez * ez || 1e-9;
  const t = Math.max(0, Math.min(1, ((x - ax) * ex + (z - az) * ez) / l2));
  const qx = ax + ex * t;
  const qz = az + ez * t;
  return { d: Math.hypot(x - qx, z - qz), qx, qz };
}

test('S3 10C 8 micro-prop GLBs and shared PBR WebP atlas meet size and glTF contracts', () => {
  assert.equal(Object.keys(S3_MODEL_FILES).length, 6);
  const kinds = Object.keys(S3_MICROPROP_FILES);
  assert.equal(kinds.length, 8);
  for (const k of kinds) {
    const rel = S3_MICROPROP_FILES[k];
    const p = path.join(PUB, rel);
    assert.ok(fs.existsSync(p), `Missing GLB: ${rel}`);
    const buf = fs.readFileSync(p);
    assert.ok(buf.byteLength > 100 && buf.byteLength <= 80 * 1024, `${rel} size ${buf.byteLength} out of (0, 80KB]`);
    assert.equal(buf.toString('ascii', 0, 4), 'glTF', `Invalid glTF header in ${rel}`);
  }
  let texTotal = 0;
  for (const tf of ['tex/s3_microprops_c.webp', 'tex/s3_microprops_n.webp', 'tex/s3_microprops_mr.webp']) {
    const p = path.join(PUB, tf);
    assert.ok(fs.existsSync(p), `Missing atlas texture: ${tf}`);
    texTotal += fs.statSync(p).size;
  }
  assert.ok(texTotal <= 250 * 1024, `Microprops atlas total ${texTotal} > 250 KB`);
});

test('s3_microprops_pack.json enforces all 7 urban planning rules, zero bare soil, zero encroachment, and zero PII', () => {
  const txt = fs.readFileSync(path.join(PUB, 'data/s3_microprops_pack.json'), 'utf-8');
  assert.equal(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/.test(txt), false);
  assert.equal(/"(poi_id|aoi_id|lon|lat|amap_key|api_key)"/i.test(txt), false);

  const pack = JSON.parse(txt);
  const world = readJson('data/world.json');
  const G = world.ground;
  const g4 = decodePngRgb(path.join(PUB, 'data/n0_g4.png'));
  const roads = readJson('data/roads.json');
  const blds = readJson('data/buildings.json').b;
  const campus = readJson('data/s3_campus_pack.json');
  const masterPlan = readJson('data/master_plan_pack.json');

  const sampleG4 = (x, z) => {
    if (x < G.x0 || x > G.x1 || z < G.z0 || z > G.z1) return null;
    const cx = Math.max(0, Math.min(g4.width - 1, Math.floor(((x - G.x0) / (G.x1 - G.x0)) * g4.width)));
    const cy = Math.max(0, Math.min(g4.height - 1, Math.floor(((z - G.z0) / (G.z1 - G.z0)) * g4.height)));
    const idx = (cy * g4.width + cx) * 3;
    return { r: g4.data[idx], g: g4.data[idx + 1], b: g4.data[idx + 2] };
  };

  assert.ok(pack.items.length >= 120, `Expected >= 120 placements, got ${pack.items.length}`);
  for (const k of Object.keys(S3_MICROPROP_FILES)) {
    const n = pack.items.filter((it) => it.kind === k).length;
    assert.ok(n >= 10, `Expected >= 10 placements for ${k}, got ${n}`);
  }

  const gujieSegs = [];
  const vehRoads = [];
  for (const rd of roads) {
    const half = (rd.pw ?? rd.w ?? 6) / 2;
    const soft = SOFT_ROADS.has(rd.c);
    for (let i = 0; i + 1 < rd.p.length; i++) {
      const [ax, az] = rd.p[i];
      const [bx, bz] = rd.p[i + 1];
      if (rd.c === 'gujie') gujieSegs.push([ax, az, bx, bz]);
      if (!soft) vehRoads.push([ax, az, bx, bz, half]);
    }
  }

  const busStops = [];
  for (const cell of Object.values(masterPlan.cells || {})) {
    const arr = cell.bs || [];
    for (let i = 0; i + 2 < arr.length; i += 3) {
      busStops.push({ x: arr[i] * 0.1, z: arr[i + 1] * 0.1 });
    }
  }

  const walls = campus.items.filter((it) => it.kind === 'estate_wall_4m');
  const gates = campus.items.filter((it) => it.kind === 'estate_gate' || it.kind === 'school_gate_court');
  const pavilions = campus.items.filter((it) => it.kind === 'park_pavilion_set');
  const corrals = pack.items.filter((it) => it.kind === 'ebike_corral');
  const hydrants = pack.items.filter((it) => it.kind === 'fire_hydrant');
  const etransits = pack.items.filter((it) => it.kind === 'etransit_restroom');

  const keepouts = [
    [643.6, -1437.9, 125.0],
    [0.0, 0.0, 95.0],
    [790.0, 822.0, 180.0],
  ];

  const nearestVeh = (px, pz) => {
    let best = null;
    for (const [ax, az, bx, bz, half] of vehRoads) {
      if (Math.max(ax, bx) + half + 15 < px || Math.min(ax, bx) - half - 15 > px) continue;
      if (Math.max(az, bz) + half + 15 < pz || Math.min(az, bz) - half - 15 > pz) continue;
      const cl = segClosest(px, pz, ax, az, bx, bz);
      const margin = cl.d - half;
      if (!best || margin < best.margin) best = { margin, qx: cl.qx, qz: cl.qz };
    }
    return best;
  };

  for (const it of pack.items) {
    assert.ok(it.x >= -780 && it.x <= 2400 && it.z >= -2200 && it.z <= 1520, `Out of N0 bounds: ${it.id}`);
    const [hw, hd] = pack.half[it.kind];
    const r = Math.hypot(hw, hd);
    for (const [kx, kz, kr] of keepouts) {
      assert.ok(Math.hypot(it.x - kx, it.z - kz) >= kr + r - 0.1, `Keepout violation: ${it.id}`);
    }

    const c = Math.cos(it.yaw);
    const s = Math.sin(it.yaw);
    const pts = [
      [-hw, -hd], [hw, -hd], [hw, hd], [-hw, hd], [0, 0],
    ].map(([lx, lz]) => [it.x + lx * c + lz * s, it.z - lx * s + lz * c]);

    const minRoadM = it.kind === 'fire_hydrant' ? 0.45 : it.kind === 'ebike_corral' ? 1.10 : 1.75;
    let closestCornerM = Infinity;
    for (const [px, pz] of pts) {
      const rgb = sampleG4(px, pz);
      assert.ok(rgb && rgb.b <= 32, `Bare soil violation (${JSON.stringify(rgb)}) for ${it.id} (${it.kind})`);
      const nr = nearestVeh(px, pz);
      if (nr) {
        assert.ok(nr.margin >= minRoadM, `Vehicular road encroachment (${nr.margin.toFixed(2)}m < ${minRoadM}) for ${it.id} (${it.kind})`);
        if (nr.margin < closestCornerM) closestCornerM = nr.margin;
      }
      for (const b of blds) {
        const bp = b.p;
        if (Math.abs(bp[0][0] - px) > 90 || Math.abs(bp[0][1] - pz) > 90) continue;
        assert.equal(pip(px, pz, bp), false, `Building overlap for ${it.id}`);
      }
    }

    // Rule 1: umbrella_stall ONLY along gujie edges facing inward
    if (it.kind === 'umbrella_stall') {
      let best = null;
      for (const [ax, az, bx, bz] of gujieSegs) {
        const cl = segClosest(it.x, it.z, ax, az, bx, bz);
        if (!best || cl.d < best.d) best = cl;
      }
      assert.ok(best && best.d >= 4.2 && best.d <= 6.2, `umbrella_stall not on gujie edge (${best?.d.toFixed(2)}m): ${it.id}`);
      const vx = (best.qx - it.x) / best.d;
      const vz = (best.qz - it.z) / best.d;
      assert.ok(Math.sin(it.yaw) * vx + Math.cos(it.yaw) * vz > 0.85, `umbrella_stall not facing inward: ${it.id}`);
    }

    // Rule 2: etransit_restroom ONLY beside real bus stop facing road
    if (it.kind === 'etransit_restroom') {
      const dBs = Math.min(...busStops.map((b) => Math.hypot(it.x - b.x, it.z - b.z)));
      assert.ok(dBs >= 4.3 && dBs <= 9.2, `etransit_restroom not beside bus stop (${dBs.toFixed(2)}m): ${it.id}`);
      const nr = nearestVeh(it.x, it.z);
      if (nr) {
        const d = Math.hypot(nr.qx - it.x, nr.qz - it.z) || 1;
        const dot = (Math.sin(it.yaw) * (nr.qx - it.x) + Math.cos(it.yaw) * (nr.qz - it.z)) / d;
        assert.ok(dot > 0.60, `etransit_restroom facing away from road (${dot.toFixed(2)}): ${it.id}`);
      }
    }

    // Rule 3: parcel_locker & notice_board flush & parallel to real estate_wall_4m
    if (it.kind === 'parcel_locker' || it.kind === 'notice_board') {
      let bestW = null, bestD = Infinity;
      for (const w of walls) {
        const d = Math.hypot(it.x - w.x, it.z - w.z);
        if (d < bestD) { bestD = d; bestW = w; }
      }
      assert.ok(bestW && bestD <= 1.35, `${it.kind} not flush to estate_wall_4m (${bestD.toFixed(2)}m): ${it.id}`);
      assert.ok(Math.abs(Math.sin(it.yaw - bestW.yaw)) < 0.08, `${it.kind} not parallel to wall: ${it.id}`);
    }

    // Rule 4: box_substation >= 15 m from ALL estate/school gates
    if (it.kind === 'box_substation') {
      const dGate = Math.min(...gates.map((g) => Math.hypot(it.x - g.x, it.z - g.z)));
      assert.ok(dGate >= 14.9, `box_substation too close to gate (${dGate.toFixed(2)}m): ${it.id}`);
    }

    // Rule 5: ebike_corral parallel to road, clear of gates/bus/hydrants
    if (it.kind === 'ebike_corral') {
      assert.ok(closestCornerM >= 1.10 && closestCornerM <= 2.65, `ebike_corral curb setback out of range (${closestCornerM.toFixed(2)}m): ${it.id}`);
      const dGate = Math.min(...gates.map((g) => Math.hypot(it.x - g.x, it.z - g.z)));
      assert.ok(dGate >= 5.9, `ebike_corral too close to gate (${dGate.toFixed(2)}m): ${it.id}`);
      const dBs = Math.min(...busStops.map((b) => Math.hypot(it.x - b.x, it.z - b.z)));
      assert.ok(dBs >= 7.9, `ebike_corral too close to bus stop (${dBs.toFixed(2)}m): ${it.id}`);
      for (const h of hydrants) {
        assert.ok(Math.hypot(it.x - h.x, it.z - h.z) >= 4.45, `ebike_corral blocked by hydrant: ${it.id}`);
      }
    }

    // Rule 6: fire_hydrant on curb utility strip, clear of corrals/gates/bus/etransit
    if (it.kind === 'fire_hydrant') {
      const nr = nearestVeh(it.x, it.z);
      assert.ok(nr && nr.margin >= 0.80 && nr.margin <= 1.30, `fire_hydrant off curb strip (${nr?.margin.toFixed(2)}m): ${it.id}`);
      const dGate = Math.min(...gates.map((g) => Math.hypot(it.x - g.x, it.z - g.z)));
      assert.ok(dGate >= 5.9, `fire_hydrant too close to gate (${dGate.toFixed(2)}m): ${it.id}`);
      const dBs = Math.min(...busStops.map((b) => Math.hypot(it.x - b.x, it.z - b.z)));
      assert.ok(dBs >= 5.9, `fire_hydrant too close to bus stop (${dBs.toFixed(2)}m): ${it.id}`);
      for (const c of corrals) {
        assert.ok(Math.hypot(it.x - c.x, it.z - c.z) >= 4.45, `fire_hydrant blocking corral: ${it.id}`);
      }
      for (const e of etransits) {
        assert.ok(Math.hypot(it.x - e.x, it.z - e.z) >= 4.45, `fire_hydrant blocking etransit: ${it.id}`);
      }
    }

    // Rule 7: stone_table_set strictly inside crisp paved park_pavilion_set plaza
    if (it.kind === 'stone_table_set') {
      const dPav = Math.min(...pavilions.map((p) => Math.hypot(it.x - p.x, it.z - p.z)));
      assert.ok(dPav >= 4.5 && dPav <= 6.0, `stone_table_set outside pavilion plaza (${dPav.toFixed(2)}m): ${it.id}`);
      const cRgb = sampleG4(it.x, it.z);
      assert.ok(cRgb && cRgb.r >= 220 && cRgb.g === 0 && cRgb.b === 0, `stone_table_set not on solid paving (${JSON.stringify(cRgb)}): ${it.id}`);
    }
  }
});

test('s3campus.js wires ?s3mp=0 toggle and keeps S3_MODEL_FILES contract clean', () => {
  const src = fs.readFileSync(path.join(ROOT, 'app', 'src', 'modules', 's3campus.js'), 'utf-8');
  assert.match(src, /new URLSearchParams\(location\.search\)\.get\('s3mp'\) === '0'/);
  assert.match(src, /s3_microprops_pack\.json/);
  assert.match(src, /s3_microprops_c\.webp/);
});
