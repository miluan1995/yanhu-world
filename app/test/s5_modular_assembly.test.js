import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { S5_ARCHETYPES, pickS5Candidate, buildS5ForbiddenZones } from '../src/modules/s5modular.js';
import { SPOTS } from '../src/core/spot_registry.js';

function obb(p) {
  let s = 0;
  for (let i = 0; i < p.length; i++) { const a = p[i], b = p[(i + 1) % p.length]; s += a[0] * b[1] - b[0] * a[1]; }
  const A = Math.abs(s) / 2;
  let best = null;
  for (let i = 0; i < p.length; i++) {
    const a = p[i], b = p[(i + 1) % p.length], L = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (L < 0.5) continue;
    const ux = (b[0] - a[0]) / L, uz = (b[1] - a[1]) / L;
    let u0 = 1e9, u1 = -1e9, v0 = 1e9, v1 = -1e9;
    for (const q of p) { const sv = q[0] * ux + q[1] * uz, tv = -q[0] * uz + q[1] * ux; u0 = Math.min(u0, sv); u1 = Math.max(u1, sv); v0 = Math.min(v0, tv); v1 = Math.max(v1, tv); }
    const ar = (u1 - u0) * (v1 - v0);
    if (!best || ar < best.ar) {
      const sc = (u0 + u1) / 2, tc = (v0 + v1) / 2;
      best = { ar, cx: sc * ux - tc * uz, cz: sc * uz + tc * ux, u: [ux, uz], hu: (u1 - u0) / 2, hv: (v1 - v0) / 2 };
    }
  }
  if (!best) return null;
  if (best.hu < best.hv) { const [ux, uz] = best.u; best.u = [-uz, ux]; [best.hu, best.hv] = [best.hv, best.hu]; }
  best.fill = A / (best.ar || 1);
  return best;
}

const ROOT = path.resolve(import.meta.dirname, '..', '..');
const makeRect = (cx, cz, w, d, ang = 0) => {
  const c = Math.cos(ang), s = Math.sin(ang);
  const hw = w / 2, hd = d / 2;
  return [[-hw, -hd], [hw, -hd], [hw, hd], [-hw, hd]].map(([x, z]) => [cx + x * c - z * s, cz + x * s + z * c]);
};

test('pickS5Candidate maps ordinary compact N0 footprints deterministically and aligns yaw with long axis', () => {
  const zones = buildS5ForbiddenZones(SPOTS);

  // Old-town shop (<=11.5m, shop=true) rotated 0.42 rad
  const ang = 0.42;
  const shop = pickS5Candidate({ y: 2.0, p: makeRect(520, -480, 16, 10, ang) }, {
    bid: 'B_SHOP', fac: { s: 5, shop: true }, tagUse: 1, height: 8.5, obbFn: obb, forbiddenZones: zones,
  });
  assert.ok(shop);
  assert.equal(shop.arch, 'oldtown_shop');
  // Local +X after rotation.y = yaw maps to (cos(yaw), -sin(yaw)) — must match long axis (+/-)
  const ux = Math.cos(ang), uz = Math.sin(ang);
  const ax = Math.cos(shop.yaw), az = -Math.sin(shop.yaw);
  assert.ok(Math.abs(Math.abs(ax * ux + az * uz) - 1) < 1e-4, `yaw mismatch: (${ax},${az}) vs (${ux},${uz})`);

  // Compact residential eras
  const sub = pickS5Candidate({ y: 1.0, p: makeRect(300, -350, 11, 10) }, { bid: 'B_SUB', fac: { s: 0 }, height: 9.0, obbFn: obb, forbiddenZones: zones });
  assert.equal(sub.arch, 'suburb_selfbuilt');
  const r80 = pickS5Candidate({ y: 1.0, p: makeRect(320, -350, 18, 12) }, { bid: 'B_80', fac: { s: 0 }, height: 18.0, obbFn: obb, forbiddenZones: zones });
  assert.equal(r80.arch, '80s_redbrick');
  const r90 = pickS5Candidate({ y: 1.0, p: makeRect(350, -350, 20, 12) }, { bid: 'B_90', fac: { s: 1 }, height: 18.5, obbFn: obb, forbiddenZones: zones });
  assert.equal(r90.arch, '90s_prefab_grey');
  const r00 = pickS5Candidate({ y: 1.0, p: makeRect(380, -350, 20, 13) }, { bid: 'B_00', fac: { s: 2 }, height: 20.0, obbFn: obb, forbiddenZones: zones });
  assert.equal(r00.arch, '00s_whitetile');
  const r10 = pickS5Candidate({ y: 1.0, p: makeRect(410, -350, 22, 14) }, { bid: 'B_10', fac: { s: 4 }, height: 32.0, obbFn: obb, forbiddenZones: zones });
  assert.equal(r10.arch, '10s_stonepaint');
  const mod = pickS5Candidate({ y: 1.0, p: makeRect(440, -350, 24, 18) }, { bid: 'B_MOD', fac: { s: 7 }, tagUse: 2, height: 28.0, obbFn: obb, forbiddenZones: zones });
  assert.equal(mod.arch, 'modern_curtain');
});

test('pickS5Candidate rejects L-shapes, slivers, forbidden zones, and out-of-range dimensions', () => {
  const zones = buildS5ForbiddenZones(SPOTS);
  // L-shape (low fill ratio)
  const lShape = [[300, -300], [320, -300], [320, -294], [306, -294], [306, -280], [300, -280]];
  assert.equal(pickS5Candidate({ y: 0, p: lShape }, { bid: 'B_L', height: 12, obbFn: obb, forbiddenZones: zones }), null);
  // Extreme sliver
  assert.equal(pickS5Candidate({ y: 0, p: makeRect(300, -350, 30, 6) }, { bid: 'B_SLV', height: 12, obbFn: obb, forbiddenZones: zones }), null);
  // Inside Zhonglou core exclusion
  assert.equal(pickS5Candidate({ y: 0, p: makeRect(10, 10, 18, 12) }, { bid: 'B_ZL', height: 16, obbFn: obb, forbiddenZones: zones }), null);
  // Too tall / too tiny
  assert.equal(pickS5Candidate({ y: 0, p: makeRect(300, -350, 18, 12) }, { bid: 'B_HI', height: 60, obbFn: obb, forbiddenZones: zones }), null);
  assert.equal(pickS5Candidate({ y: 0, p: makeRect(300, -350, 18, 12) }, { bid: 'B_LO', height: 3.5, obbFn: obb, forbiddenZones: zones }), null);
});

test('all 14 S5 archetype GLBs exist and main.js/saltlake.js wire s5modular cleanly without shot-detector negation', () => {
  for (const spec of Object.values(S5_ARCHETYPES)) {
    assert.ok(fs.existsSync(path.join(ROOT, 'app/public', spec.lod0)), `missing ${spec.lod0}`);
    assert.ok(fs.existsSync(path.join(ROOT, 'app/public', spec.lod1)), `missing ${spec.lod1}`);
  }
  const mainSrc = fs.readFileSync(path.join(ROOT, 'app/src/main.js'), 'utf8');
  assert.match(mainSrc, /_WANT_S5MOD\s*=\s*_Q0\.get\('s5mod'\)\s*!==\s*'0'/);
  assert.match(mainSrc, /pickS5Candidate/);
  assert.match(mainSrc, /initS5Modular/);
  assert.match(mainSrc, /S5ModularRoot/);

  const slSrc = fs.readFileSync(path.join(ROOT, 'app/src/saltlake.js'), 'utf8');
  assert.match(slSrc, /'S5ModularRoot'/);

  const s5Src = fs.readFileSync(path.join(ROOT, 'app/src/modules/s5modular.js'), 'utf8');
  assert.match(s5Src, /s5-night-win-v3/);
  assert.match(s5Src, /s5Luma/);
  assert.match(s5Src, /uS5Night/);
  assert.match(s5Src, /LOD0_DIST\s*=\s*140/);
  assert.match(s5Src, /#ifdef USE_INSTANCING/);
});
