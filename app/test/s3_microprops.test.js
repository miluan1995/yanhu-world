import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { S3_MODEL_FILES, S3_MICROPROP_FILES } from '../src/modules/s3campus.js';

const ROOT = path.resolve(import.meta.dirname, '..', '..');
const PUB = path.join(ROOT, 'app', 'public');

function readJson(rel) {
  return JSON.parse(fs.readFileSync(path.join(PUB, rel), 'utf-8'));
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

function segDist(x, z, ax, az, bx, bz) {
  const ex = bx - ax;
  const ez = bz - az;
  const l2 = ex * ex + ez * ez || 1e-9;
  const t = Math.max(0, Math.min(1, ((x - ax) * ex + (z - az) * ez) / l2));
  return Math.hypot(x - ax - ex * t, z - az - ez * t);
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

test('s3_microprops_pack.json contains all 8 kinds, zero PII, zero road encroachment, and zero building overlap', () => {
  const txt = fs.readFileSync(path.join(PUB, 'data/s3_microprops_pack.json'), 'utf-8');
  assert.equal(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/.test(txt), false);
  assert.equal(/"(poi_id|aoi_id|lon|lat|amap_key|api_key)"/i.test(txt), false);

  const pack = JSON.parse(txt);
  const roads = readJson('data/roads.json');
  const blds = readJson('data/buildings.json').b;
  assert.ok(pack.items.length >= 150, `Expected >= 150 placements, got ${pack.items.length}`);

  for (const k of Object.keys(S3_MICROPROP_FILES)) {
    const n = pack.items.filter((it) => it.kind === k).length;
    assert.ok(n >= 10, `Expected >= 10 placements for ${k}, got ${n}`);
  }

  const keepouts = [
    [643.6, -1437.9, 125.0],
    [0.0, 0.0, 95.0],
    [790.0, 822.0, 180.0],
  ];

  for (const it of pack.items) {
    assert.ok(it.z <= 1550, `Microprop enters saltlake zone: ${it.id}`);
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

    for (const [px, pz] of pts) {
      for (const rd of roads) {
        const half = (rd.pw || rd.w || 6) / 2;
        for (let i = 0; i + 1 < rd.p.length; i++) {
          const [ax, az] = rd.p[i];
          const [bx, bz] = rd.p[i + 1];
          if (Math.max(ax, bx) + half + 5 < px || Math.min(ax, bx) - half - 5 > px) continue;
          if (Math.max(az, bz) + half + 5 < pz || Math.min(az, bz) - half - 5 > pz) continue;
          const margin = segDist(px, pz, ax, az, bx, bz) - half;
          assert.ok(margin >= 1.9, `Road encroachment (${margin.toFixed(2)}m) for ${it.id}`);
        }
      }
      for (const b of blds) {
        const bp = b.p;
        if (Math.abs(bp[0][0] - px) > 90 || Math.abs(bp[0][1] - pz) > 90) continue;
        assert.equal(pip(px, pz, bp), false, `Building overlap for ${it.id}`);
      }
    }
  }
});

test('s3campus.js wires ?s3mp=0 toggle and keeps S3_MODEL_FILES contract clean', () => {
  const src = fs.readFileSync(path.join(ROOT, 'app', 'src', 'modules', 's3campus.js'), 'utf-8');
  assert.match(src, /new URLSearchParams\(location\.search\)\.get\('s3mp'\) === '0'/);
  assert.match(src, /s3_microprops_pack\.json/);
  assert.match(src, /s3_microprops_c\.webp/);
});
