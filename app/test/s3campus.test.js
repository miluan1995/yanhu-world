import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { S3_MODEL_FILES, S3_SIGN_SLOTS } from '../src/modules/s3campus.js';
import { matchGantrySign, matchBusRoute } from '../src/modules/bgrade_interact.js';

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
    if ((zi > z) !== (zj > z) && x < ((xj - xi) * (z - zi)) / ((zj - zi) || 1e-12) + xi) inside = !inside;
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

test('S3 binary assets & packs exist within <= 0.7 MB total footprint', () => {
  const files = [
    'tex/s3/s3_trim_c.webp',
    'tex/s3/s3_trim_n.webp',
    'tex/s3/s3_trim_mr.webp',
    ...Object.values(S3_MODEL_FILES),
    'data/s3_campus_pack.json',
    'data/s3_transit_signs.json',
  ];
  let total = 0;
  for (const rel of files) {
    const p = path.join(PUB, rel);
    assert.ok(fs.existsSync(p), `Missing S3 file: ${rel}`);
    total += fs.statSync(p).size;
  }
  assert.ok(total <= 0.7 * 1024 * 1024, `S3 total size ${total} > 0.7 MB`);
  assert.equal(typeof S3_SIGN_SLOTS.estate_gate.w, 'number');
  assert.equal(typeof S3_SIGN_SLOTS.school_gate_court.w, 'number');
});

test('S3 JSON packs contain zero PII, emails, keys, or AMap POI/AOI IDs', () => {
  for (const rel of ['data/s3_campus_pack.json', 'data/s3_transit_signs.json']) {
    const txt = fs.readFileSync(path.join(PUB, rel), 'utf-8');
    assert.equal(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/.test(txt), false, `Email leak in ${rel}`);
    assert.equal(/"(poi_id|aoi_id|lon|lat|amap_key|api_key)"/i.test(txt), false, `Sensitive field in ${rel}`);
    assert.equal(txt.includes('5dbc9f909833'), false, `Key leak in ${rel}`);
  }
});

test('s3_campus_pack keeps zero road encroachment, zero building overlap, and zero keepout entry', () => {
  const pack = readJson('data/s3_campus_pack.json');
  const roads = readJson('data/roads.json');
  const blds = readJson('data/buildings.json').b;
  assert.ok(pack.items.length >= 100);

  const schools = pack.items.filter((i) => i.kind === 'school_gate_court');
  const estates = pack.items.filter((i) => i.kind === 'estate_gate');
  const parks = pack.items.filter((i) => i.kind === 'park_pavilion_set');
  assert.ok(schools.length >= 8, `Expected >= 8 schools, got ${schools.length}`);
  assert.ok(estates.length >= 15, `Expected >= 15 estates, got ${estates.length}`);
  assert.ok(parks.length >= 8, `Expected >= 8 parks, got ${parks.length}`);

  const keepouts = [
    [643.6, -1437.9, 125.0],
    [0.0, 0.0, 95.0],
    [790.0, 822.0, 180.0],
  ];

  for (const it of pack.items) {
    assert.ok(it.z <= 1550, `Item enters saltlake shot zone: ${it.id}`);
    const [hw, hd] = pack.half[it.kind];
    const r = Math.hypot(hw, hd);
    for (const [kx, kz, kr] of keepouts) {
      assert.ok(Math.hypot(it.x - kx, it.z - kz) >= kr + r - 0.1, `Keepout overlap: ${it.id}`);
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

test('matchGantrySign and matchBusRoute match real Yuncheng routes & junctions cleanly', () => {
  const transit = readJson('data/s3_transit_signs.json');
  assert.equal(transit.routes.length, 6);
  assert.equal(transit.gantries.length, 24);
  assert.equal(transit.gantries.some((g) => g.id === 'GANTRY_YH_02'), false);

  const m1 = matchGantrySign(879.5, -700.3, '红旗东街', '人民南路', transit.gantries);
  assert.equal(m1?.id, 'GANTRY_HQ_03');

  const m2 = matchGantrySign(88.8, -395.7, '红旗西街', '解放南路', transit.gantries);
  assert.equal(m2?.id, 'GANTRY_HQ_02');

  const r1 = matchBusRoute('红旗东街', 900, -750, transit.routes);
  assert.equal(r1?.name, '运城1路');

  const r6 = matchBusRoute('滨湖大道', 800, 760, transit.routes);
  assert.equal(r6?.name, '运城6路');

  const rNone = matchBusRoute('完全不存在的街道名', 0, 0, transit.routes);
  assert.equal(rNone, null);
});

test('main.js enforces S3 render-gate isolation and keeps S3CampusRoot out of static merge', () => {
  const mainSrc = fs.readFileSync(path.join(ROOT, 'app', 'src', 'main.js'), 'utf-8');
  assert.match(mainSrc, /const _WANT_S3 = _QPLAY\.get\('s3'\) === '1' \|\| \(!_IS_SHOT && _QPLAY\.get\('s3'\) !== '0'\);/);
  assert.match(mainSrc, /s3Transit:\s*_WANT_S3/);
  assert.match(mainSrc, /dynRoots = \[[^\]]*S3CampusRoot/);
});
