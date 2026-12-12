#!/usr/bin/env node
/**
 * Generate N0 downtown G4 ground material weight map: app/public/data/n0_g4.png
 *
 * Output is a 1024x1024 8-bit RGB PNG in N0 ground UV space (row 0 = G.z0 north,
 * row 1023 = G.z1 south; col 0 = G.x0 west, col 1023 = G.x1 east):
 *   R = paving_grey (OLD, COM, CIV, plus 6m paving halo around footprints in RES/OPEN/VIL)
 *   G = ve.turf     (PARK, GRN, and RES outside the 6m paving halo)
 *   B = bare_soil   (OPEN, VIL outside built-up footprints)
 * Whatever is unclaimed (or cut out by vehicular carriageways / water) is (0,0,0),
 * preserving the legacy raster underneath in app/src/modules/ground4.js.
 */
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const DATA_DIR = path.join(ROOT, 'app', 'public', 'data');
const OUT_PNG = path.join(DATA_DIR, 'n0_g4.png');

const W = 1024;
const H = 1024;
const BAND_M = 6.0;
const URBAN_BAND_M = 24.0;
const SOFT_ROADS = new Set(['gujie', 'footway', 'path', 'steps', 'pedestrian', 'cycleway', 'track', 'bridleway']);
const LU_CH = { OLD: 0, COM: 0, CIV: 0, PARK: 1, GRN: 1, OPEN: 2, RES: 1, VIL: 2 };

// Coordinate transform matching tools/city/plan_lib.py & data/plan/rules.json
const LON0 = 110.99099;
const LAT0 = 35.01529;
const RAD = Math.PI / 180;
const MX = Math.cos(LAT0 * RAD) * 111320.0;
const MY = 110574.0 + (111694.0 - 110574.0) * (Math.sin(LAT0 * RAD) ** 2);
const xzFromLL = ([lon, lat]) => [(lon - LON0) * MX, -(lat - LAT0) * MY];

const world = JSON.parse(fs.readFileSync(path.join(DATA_DIR, 'world.json'), 'utf8'));
const G = world.ground;
const xSpan = G.x1 - G.x0;
const zSpan = G.z1 - G.z0;
const kx = W / xSpan;
const kz = H / zSpan;

const toPxX = (x) => (x - G.x0) * kx;
const toPxY = (z) => (z - G.z0) * kz;

function bboxOfRings(rings) {
  let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
  for (const ring of rings) {
    for (const [x, z] of ring) {
      if (x < x0) x0 = x;
      if (x > x1) x1 = x;
      if (z < z0) z0 = z;
      if (z > z1) z1 = z;
    }
  }
  return [x0, z0, x1, z1];
}

function pointInRing(x, y, ring) {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const xi = ring[i][0], yi = ring[i][1];
    const xj = ring[j][0], yj = ring[j][1];
    if (((yi > y) !== (yj > y)) && (x < ((xj - xi) * (y - yi)) / (yj - yi) + xi)) {
      inside = !inside;
    }
  }
  return inside;
}

/** Rasterize a polygon (array of rings: [exterior, ...holes]) into a Uint8Array mask in world coords. */
function fillPolyWorld(buf, rings, val = 255) {
  if (!rings.length || rings[0].length < 3) return;
  const [x0, z0, x1, z1] = bboxOfRings(rings);
  if (x1 < G.x0 || x0 > G.x1 || z1 < G.z0 || z0 > G.z1) return;

  const pxRings = rings.map((r) => r.map(([x, z]) => [toPxX(x), toPxY(z)]));
  const c0 = Math.max(0, Math.floor(toPxX(x0)));
  const c1 = Math.min(W - 1, Math.ceil(toPxX(x1)));
  const r0 = Math.max(0, Math.floor(toPxY(z0)));
  const r1 = Math.min(H - 1, Math.ceil(toPxY(z1)));

  for (let py = r0; py <= r1; py++) {
    const yc = py + 0.5;
    // Scanline intersections across all rings (even-odd handles exterior + interior holes naturally)
    const xs = [];
    for (const ring of pxRings) {
      for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
        const ax = ring[j][0], ay = ring[j][1];
        const bx = ring[i][0], by = ring[i][1];
        if ((ay <= yc && by > yc) || (by <= yc && ay > yc)) {
          xs.push(ax + ((yc - ay) / (by - ay)) * (bx - ax));
        }
      }
    }
    if (xs.length < 2) continue;
    xs.sort((a, b) => a - b);
    const rowOff = py * W;
    for (let k = 0; k + 1 < xs.length; k += 2) {
      const a = Math.max(c0, Math.ceil(xs[k] - 0.5));
      const b = Math.min(c1, Math.floor(xs[k + 1] - 0.5));
      for (let px = a; px <= b; px++) buf[rowOff + px] = val;
    }
  }
}

/** Rasterize a thick polyline in world meters into a Uint8Array mask. */
function strokePolylineWorld(buf, pts, widthM, val = 255) {
  if (!pts || pts.length < 2) return;
  const half = Math.max(1.0, widthM * 0.5);
  const halfSq = half * half;
  const pxSpanX = 1 / kx, pxSpanZ = 1 / kz;
  for (let i = 0; i + 1 < pts.length; i++) {
    const ax = pts[i][0], az = pts[i][1];
    const bx = pts[i + 1][0], bz = pts[i + 1][1];
    const ex = bx - ax, ez = bz - az;
    const lenSq = ex * ex + ez * ez || 1e-9;
    const x0 = Math.min(ax, bx) - half, x1 = Math.max(ax, bx) + half;
    const z0 = Math.min(az, bz) - half, z1 = Math.max(az, bz) + half;
    if (x1 < G.x0 || x0 > G.x1 || z1 < G.z0 || z0 > G.z1) continue;
    const c0 = Math.max(0, Math.floor(toPxX(x0)));
    const c1 = Math.min(W - 1, Math.ceil(toPxX(x1)));
    const r0 = Math.max(0, Math.floor(toPxY(z0)));
    const r1 = Math.min(H - 1, Math.ceil(toPxY(z1)));
    for (let py = r0; py <= r1; py++) {
      const wz = G.z0 + (py + 0.5) * pxSpanZ;
      const rowOff = py * W;
      for (let px = c0; px <= c1; px++) {
        if (buf[rowOff + px] === val) continue;
        const wx = G.x0 + (px + 0.5) * pxSpanX;
        const t = Math.max(0, Math.min(1, ((wx - ax) * ex + (wz - az) * ez) / lenSq));
        const dx = wx - (ax + ex * t), dz = wz - (az + ez * t);
        if (dx * dx + dz * dz <= halfSq) buf[rowOff + px] = val;
      }
    }
  }
}

/** Rasterize a polygon plus an outward margin `bandM` in world meters. */
function fillPolyWithBandWorld(buf, ring, bandM, val = 255) {
  if (!ring || ring.length < 3) return;
  let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
  for (const [x, z] of ring) {
    if (x < x0) x0 = x; if (x > x1) x1 = x;
    if (z < z0) z0 = z; if (z > z1) z1 = z;
  }
  if (x1 + bandM < G.x0 || x0 - bandM > G.x1 || z1 + bandM < G.z0 || z0 - bandM > G.z1) return;

  fillPolyWorld(buf, [ring], val);
  const bandSq = bandM * bandM;
  const pxSpanX = 1 / kx, pxSpanZ = 1 / kz;
  for (let i = 0; i < ring.length; i++) {
    const a = ring[i], b = ring[(i + 1) % ring.length];
    const ex = b[0] - a[0], ez = b[1] - a[1];
    const lenSq = ex * ex + ez * ez || 1e-9;
    const sx0 = Math.min(a[0], b[0]) - bandM, sx1 = Math.max(a[0], b[0]) + bandM;
    const sz0 = Math.min(a[1], b[1]) - bandM, sz1 = Math.max(a[1], b[1]) + bandM;
    const c0 = Math.max(0, Math.floor(toPxX(sx0)));
    const c1 = Math.min(W - 1, Math.ceil(toPxX(sx1)));
    const r0 = Math.max(0, Math.floor(toPxY(sz0)));
    const r1 = Math.min(H - 1, Math.ceil(toPxY(sz1)));
    for (let py = r0; py <= r1; py++) {
      const wz = G.z0 + (py + 0.5) * pxSpanZ;
      const rowOff = py * W;
      for (let px = c0; px <= c1; px++) {
        if (buf[rowOff + px] === val) continue;
        const wx = G.x0 + (px + 0.5) * pxSpanX;
        const t = Math.max(0, Math.min(1, ((wx - a[0]) * ex + (wz - a[1]) * ez) / lenSq));
        const dx = wx - (a[0] + ex * t), dz = wz - (a[1] + ez * t);
        if (dx * dx + dz * dz <= bandSq) buf[rowOff + px] = val;
      }
    }
  }
}

/** Separable 1-2-1 blur (~0.8 px sigma) for crisp anti-aliased weight transitions. */
function blurLight(src) {
  const tmp = new Uint8Array(W * H);
  const out = new Uint8Array(W * H);
  for (let y = 0; y < H; y++) {
    const off = y * W;
    for (let x = 0; x < W; x++) {
      const l = x > 0 ? src[off + x - 1] : src[off + x];
      const c = src[off + x];
      const r = x + 1 < W ? src[off + x + 1] : src[off + x];
      tmp[off + x] = (l + c + c + r + 2) >> 2;
    }
  }
  for (let y = 0; y < H; y++) {
    const ym = y > 0 ? (y - 1) * W : y * W;
    const yc = y * W;
    const yp = y + 1 < H ? (y + 1) * W : y * W;
    for (let x = 0; x < W; x++) {
      out[yc + x] = (tmp[ym + x] + tmp[yc + x] + tmp[yc + x] + tmp[yp + x] + 2) >> 2;
    }
  }
  return out;
}

function encodeRgbPng(width, height, rBuf, gBuf, bBuf) {
  const rowBytes = width * 3;
  const raw = Buffer.alloc((rowBytes + 1) * height);
  for (let y = 0; y < height; y++) {
    const rStart = y * (rowBytes + 1);
    raw[rStart] = 1; // PNG Sub filter keeps horizontal runs very compact
    const srcOff = y * width;
    for (let x = 0; x < width; x++) {
      const r = rBuf[srcOff + x], g = gBuf[srcOff + x], b = bBuf[srcOff + x];
      const lr = x > 0 ? rBuf[srcOff + x - 1] : 0;
      const lg = x > 0 ? gBuf[srcOff + x - 1] : 0;
      const lb = x > 0 ? bBuf[srcOff + x - 1] : 0;
      const p = rStart + 1 + x * 3;
      raw[p] = (r - lr) & 0xff;
      raw[p + 1] = (g - lg) & 0xff;
      raw[p + 2] = (b - lb) & 0xff;
    }
  }

  const crcTable = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
    crcTable[n] = c >>> 0;
  }
  const crc32 = (buf) => {
    let c = 0xffffffff;
    for (let i = 0; i < buf.length; i++) c = crcTable[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
    return (c ^ 0xffffffff) >>> 0;
  };
  const chunk = (type, data) => {
    const len = Buffer.alloc(4);
    len.writeUInt32BE(data.length, 0);
    const body = Buffer.concat([Buffer.from(type, 'ascii'), data]);
    const crc = Buffer.alloc(4);
    crc.writeUInt32BE(crc32(body), 0);
    return Buffer.concat([len, body, crc]);
  };

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 2; // RGB
  const idat = zlib.deflateSync(raw, { level: 9 });
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk('IHDR', ihdr),
    chunk('IDAT', idat),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

const ch0 = new Uint8Array(W * H); // R: paving_grey
const ch1 = new Uint8Array(W * H); // G: ve.turf
const ch2 = new Uint8Array(W * H); // B: bare_soil
const res = new Uint8Array(W * H);
const soilZones = new Uint8Array(W * H);
const cut = new Uint8Array(W * H);

const plan = JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'plan', 'plan.geojson'), 'utf8'));
let usedBlocks = 0;
for (const feat of plan.features) {
  if (feat.properties.layer !== 'block') continue;
  const lu = feat.properties.lu;
  const polys = feat.geometry.type === 'Polygon' ? [feat.geometry.coordinates] : feat.geometry.coordinates;
  if (lu === 'WATER' || lu === 'SALT') {
    for (const poly of polys) fillPolyWorld(cut, poly.map((ring) => ring.map(xzFromLL)), 255);
    continue;
  }
  const chIdx = LU_CH[lu];
  if (chIdx === undefined) continue;
  usedBlocks++;
  for (const poly of polys) {
    const worldRings = poly.map((ring) => ring.map(xzFromLL));
    if (lu === 'RES') {
      fillPolyWorld(res, worldRings, 255);
    } else if (lu === 'OPEN' || lu === 'VIL') {
      fillPolyWorld(ch2, worldRings, 255);
      fillPolyWorld(soilZones, worldRings, 255);
    } else if (chIdx === 0) {
      fillPolyWorld(ch0, worldRings, 255);
    } else if (chIdx === 1) {
      fillPolyWorld(ch1, worldRings, 255);
    }
  }
}

// Built-up 6m paving halo around N0 buildings inside RES, and 24m built-up compound halo inside OPEN/VIL
const bdata = JSON.parse(fs.readFileSync(path.join(DATA_DIR, 'buildings.json'), 'utf8'));
const near = new Uint8Array(W * H);
const nearUrban = new Uint8Array(W * H);
for (const b of bdata.b) {
  if (b.p && b.p.length >= 3) {
    fillPolyWithBandWorld(near, b.p, BAND_M, 255);
    fillPolyWithBandWorld(nearUrban, b.p, URBAN_BAND_M, 255);
  }
}

for (let i = 0; i < W * H; i++) {
  if ((near[i] && res[i]) || (nearUrban[i] && soilZones[i])) ch0[i] = 255;
  if (res[i]) ch1[i] = 255;
}

// Cut out strictly vehicular carriageways (stay inside asphalt ~0.55*r.w so sidewalk margins never bleed beige seams)
const roads = JSON.parse(fs.readFileSync(path.join(DATA_DIR, 'roads.json'), 'utf8'));
let cutRoads = 0;
for (const r of roads) {
  if (SOFT_ROADS.has(r.c)) continue;
  cutRoads++;
  strokePolylineWorld(cut, r.p, Math.max(2.0, (r.w || 7.0) * 0.55), 255);
}

const saltWaterPath = path.join(DATA_DIR, 'saltlake', 'water.json');
let cutPonds = 0;
if (fs.existsSync(saltWaterPath)) {
  const water = JSON.parse(fs.readFileSync(saltWaterPath, 'utf8'));
  for (const pond of water.ponds || []) {
    if (!pond.p || pond.p.length < 3) continue;
    cutPonds++;
    fillPolyWorld(cut, [pond.p, ...(pond.h || [])], 255);
  }
}

// Priority & mutual exclusivity before feathering: paving (R) > turf (G) > soil (B)
for (let i = 0; i < W * H; i++) {
  if (ch0[i]) { ch1[i] = 0; ch2[i] = 0; }
  else if (ch1[i]) { ch2[i] = 0; }
}

const rOut = blurLight(ch0);
const gOut = blurLight(ch1);
const bOut = blurLight(ch2);
const cutFeather = blurLight(cut);

let nR = 0, nG = 0, nB = 0;
for (let i = 0; i < W * H; i++) {
  const allow = 255 - cutFeather[i];
  const r = Math.min(allow, rOut[i]);
  const g = Math.min(allow, gOut[i]);
  const b = Math.min(allow, bOut[i]);
  rOut[i] = r;
  gOut[i] = g;
  bOut[i] = b;
  if (r >= 128) nR++;
  if (g >= 128) nG++;
  if (b >= 128) nB++;
}

const png = encodeRgbPng(W, H, rOut, gOut, bOut);
fs.writeFileSync(OUT_PNG, png);
const total = W * H;
console.log(
  `n0_g4.png written (${png.length} bytes, blocks=${usedBlocks}, bldgs=${bdata.b.length}, roads=${cutRoads}, ponds=${cutPonds})` +
  ` | R paving=${((nR / total) * 100).toFixed(1)}%, G turf=${((nG / total) * 100).toFixed(1)}%, B soil=${((nB / total) * 100).toFixed(1)}%`
);
