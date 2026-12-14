import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';
import { g4On } from '../src/modules/ground4.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const N0_G4_PNG = path.join(ROOT, 'app', 'public', 'data', 'n0_g4.png');

test('g4On: on by default (main player path), ?g4=0 off, review cameras change nothing, needs manifest.g4', () => {
  // a1-one-view: one default for players and review cameras
  assert.equal(g4On(new URLSearchParams('sl=1'), { g4: true }), true);
  assert.equal(g4On(new URLSearchParams('sl=1&g4=1'), { g4: true }), true);
  assert.equal(g4On(new URLSearchParams('g4=0&sl=1'), { g4: true }), false);
  assert.equal(g4On(new URLSearchParams('sl=1&cam=1,2,3'), { g4: true }), true);
  assert.equal(g4On(new URLSearchParams('sl=1&cam=1,2,3&g4=1'), { g4: true }), true);
  assert.equal(g4On(new URLSearchParams(''), { g4: false }), false);
  assert.equal(g4On(new URLSearchParams(''), {}), false);
});

test('app/public/data/n0_g4.png is a valid 1024x1024 RGB weight map < 300 KB with valid cutouts', () => {
  const buf = fs.readFileSync(N0_G4_PNG);
  assert.ok(buf.length > 1000 && buf.length < 300 * 1024, `unexpected n0_g4.png size ${buf.length}`);
  assert.deepEqual([...buf.subarray(0, 8)], [137, 80, 78, 71, 13, 10, 26, 10]);

  let off = 8;
  let w = 0, h = 0, depth = 0, colorType = 0;
  const idatChunks = [];
  while (off < buf.length) {
    const len = buf.readUInt32BE(off);
    const type = buf.toString('ascii', off + 4, off + 8);
    const data = buf.subarray(off + 8, off + 8 + len);
    if (type === 'IHDR') {
      w = data.readUInt32BE(0);
      h = data.readUInt32BE(4);
      depth = data[8];
      colorType = data[9];
    } else if (type === 'IDAT') {
      idatChunks.push(data);
    } else if (type === 'IEND') {
      break;
    }
    off += 12 + len;
  }

  assert.equal(w, 1024);
  assert.equal(h, 1024);
  assert.equal(depth, 8);
  assert.equal(colorType, 2); // RGB

  const raw = zlib.inflateSync(Buffer.concat(idatChunks));
  const rowBytes = w * 3;
  assert.equal(raw.length, h * (rowBytes + 1));

  // Unfilter rows (supports None=0 and Sub=1 used by gen_n0_g4.mjs)
  const rgb = new Uint8Array(w * h * 3);
  for (let y = 0; y < h; y++) {
    const filter = raw[y * (rowBytes + 1)];
    const srcStart = y * (rowBytes + 1) + 1;
    const dstStart = y * rowBytes;
    assert.ok(filter === 0 || filter === 1, `unexpected PNG filter ${filter} at row ${y}`);
    for (let i = 0; i < rowBytes; i++) {
      const left = filter === 1 && i >= 3 ? rgb[dstStart + i - 3] : 0;
      rgb[dstStart + i] = (raw[srcStart + i] + left) & 0xff;
    }
  }

  let rCount = 0, gCount = 0, bCount = 0;
  for (let i = 0; i < w * h; i++) {
    const r = rgb[i * 3], g = rgb[i * 3 + 1], b = rgb[i * 3 + 2];
    if (r >= 128) rCount++;
    if (g >= 128) gCount++;
    if (b >= 128) bCount++;
  }
  assert.ok(rCount > 100000, `expected >100k paving pixels, got ${rCount}`);
  assert.ok(gCount > 10000, `expected >10k turf pixels, got ${gCount}`);
  assert.ok(bCount > 50000, `expected >50k soil pixels, got ${bCount}`);

  // Southern salt-lake pan (world x=1500, z=1660 inside P008/salt pan) stays (0,0,0) legacy raster
  const world = JSON.parse(fs.readFileSync(path.join(ROOT, 'app', 'public', 'data', 'world.json'), 'utf8')).ground;
  const sx = Math.floor(((1500 - world.x0) / (world.x1 - world.x0)) * w);
  const sy = Math.floor(((1660 - world.z0) / (world.z1 - world.z0)) * h);
  const idx = (sy * w + sx) * 3;
  assert.deepEqual([rgb[idx], rgb[idx + 1], rgb[idx + 2]], [0, 0, 0]);
});
