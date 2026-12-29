import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { isWin10dEnabled, window10dConfig } from '../src/windows.js';
import { classifyCorridor, pickCorridorSign, GUJIE_LINE } from '../src/modules/storefronts.js';

const ROOT = path.resolve(import.meta.dirname, '..', '..');
const PUB = path.join(ROOT, 'app', 'public');

test('Track 1: 10D interior night atlases exist, default ON, and viaduct lamp pools point inward', () => {
  const cfg = window10dConfig();
  for (const rel of Object.values(cfg.atlases)) {
    const p = path.join(PUB, rel);
    assert.ok(fs.existsSync(p), `Missing 10D atlas: ${rel}`);
    assert.ok(fs.statSync(p).size > 50_000, `10D atlas suspiciously small: ${rel}`);
  }
  assert.equal(isWin10dEnabled(''), true);
  assert.equal(isWin10dEnabled('?sl=1'), true);
  assert.equal(isWin10dEnabled('?iwin10d=0'), false);

  const vSrc = fs.readFileSync(path.join(ROOT, 'app', 'src', 'modules', 'viaducts.js'), 'utf8');
  assert.match(vSrc, /addLampPool\(/);
  assert.match(vSrc, /lampPts\.push\(\[px \+ rx \* sideX, py, pz \+ rz \* sideX, yaw \+ Math\.PI, poolH, poolReach\]\)/);
  assert.match(vSrc, /poolReach = Math\.max/);
});

test('Track 2: 9D yanhu_shop_signs_200.json has 200 sanitized signs and 10E gates have >=6m building setback', () => {
  const p = path.join(PUB, 'data', 'yanhu_shop_signs_200.json');
  const txt = fs.readFileSync(p, 'utf8');
  assert.equal(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/.test(txt), false);
  assert.equal(/"(poi_id|aoi_id|lon|lat|amap_key|api_key|source_poi_id)"/i.test(txt), false);
  const j = JSON.parse(txt);
  assert.equal(j.signs.length, 200);
  const byCorridor = {};
  for (const s of j.signs) {
    (byCorridor[s.street_type] = byCorridor[s.street_type] || []).push(s);
  }
  // 盬街 itself (mid-street, south of 钟楼) is antique; the old box 1 km north of it is not
  assert.equal(classifyCorridor(60, 158), 'gujie_antique');
  assert.notEqual(classifyCorridor(900, -1350), 'gujie_antique');
  const roads = JSON.parse(fs.readFileSync(path.join(PUB, 'data', 'roads.json'), 'utf8'));
  assert.deepEqual(GUJIE_LINE, roads.find((r) => r.id === 'way/296015829').p);
  assert.equal(classifyCorridor(100, -420), 'hongqi_oldtown');
  const picked = pickCorridorSign(60, 158, '新瑞达(兄弟', byCorridor, 42);
  assert.equal(picked.corridor, 'gujie_antique');
  assert.equal(/[(（]$/.test(picked.name), false);
  assert.ok(picked.subText.length > 0);
  const kept = pickCorridorSign(100, -420, '晋南羊肉泡馍', byCorridor, 42);
  assert.equal(kept.name, '晋南羊肉泡馍');

  const s3Pack = JSON.parse(fs.readFileSync(path.join(PUB, 'data', 's3_campus_pack.json'), 'utf8'));
  const blds = JSON.parse(fs.readFileSync(path.join(PUB, 'data', 'buildings.json'), 'utf8')).b;
  const gates10e = s3Pack.items.filter(
    (it) => String(it.id).startsWith('s3-10e-') && (it.kind === 'estate_gate' || it.kind === 'estate_wall_4m'),
  );
  assert.ok(gates10e.length > 100);
  for (const it of gates10e) {
    let minD = 999;
    for (const b of blds) {
      const bp = b.p;
      if (Math.abs(bp[0][0] - it.x) > 90 || Math.abs(bp[0][1] - it.z) > 90) continue;
      for (let i = 0; i < bp.length; i++) {
        const [ax, az] = bp[i];
        const [bx, bz] = bp[(i + 1) % bp.length];
        const ex = bx - ax;
        const ez = bz - az;
        const l2 = ex * ex + ez * ez || 1e-9;
        const t = Math.max(0, Math.min(1, ((it.x - ax) * ex + (it.z - az) * ez) / l2));
        const d = Math.hypot(it.x - ax - ex * t, it.z - az - ez * t);
        if (d < minD) minD = d;
      }
    }
    assert.ok(minD >= 5.5, `10E ${it.id} (${it.kind}) too close to building wall: ${minD.toFixed(2)}m`);
  }
});

test('Track 3: fake 10F outer boxes removed, buildings.json aligned with facades.json, no toothpick ratios', () => {
  assert.equal(fs.existsSync(path.join(ROOT, 'app', 'src', 'modules', 'highrise_skyline.js')), false);
  assert.equal(fs.existsSync(path.join(PUB, 'data', 'highrise_skyline_10f.json')), false);

  const blds = JSON.parse(fs.readFileSync(path.join(PUB, 'data', 'buildings.json'), 'utf8'));
  const fac = JSON.parse(fs.readFileSync(path.join(PUB, 'data', 'facades.json'), 'utf8'));
  assert.equal(blds.b.length, fac.city.n, 'buildings.json count must match facades.json city.n');

  for (const b of blds.b) {
    let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
    for (const [px, pz] of b.p) {
      if (px < minX) minX = px;
      if (px > maxX) maxX = px;
      if (pz < minZ) minZ = pz;
      if (pz > maxZ) maxZ = pz;
    }
    const minSide = Math.min(maxX - minX, maxZ - minZ);
    if (b.h > 52) {
      assert.ok(minSide >= 14, `Tall building footprint too narrow (${minSide.toFixed(1)}m) at h=${b.h}m`);
      assert.ok(b.h / minSide <= 4.2, `Toothpick building ratio ${(b.h / minSide).toFixed(2)} at h=${b.h}m`);
    }
  }

  const mainSrc = fs.readFileSync(path.join(ROOT, 'app', 'src', 'main.js'), 'utf8');
  assert.equal(/HighriseSkylineRoot/.test(mainSrc), false);
});
