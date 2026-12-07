import test from 'node:test';
import assert from 'node:assert/strict';
import { lonLatToWorld, worldToLonLat, headingToBearing, dirToBearing, viewMatrix, worldToScreen, screenToWorld, zoomAt, panBy, tilesFor, pickLevel, TILE_M } from '../src/map/mapmath.js';

const near = (a, b, e = 1e-6, m = '') => assert.ok(Math.abs(a - b) <= e, `${m} ${a} vs ${b}`);

test('lon/lat ↔ world matches pipeline ll2xz (origin, axes, round trip)', () => {
  const o = lonLatToWorld(110.99099, 35.01529); near(o.x, 0); near(o.z, 0);
  const ne = lonLatToWorld(111.0, 35.02); assert.ok(ne.x > 0 && ne.z < 0, 'east → +x, north → −z');
  near(ne.x, (111.0 - 110.99099) * Math.cos(35.01529 * Math.PI / 180) * 111320, 1e-6);
  // world.json extent ≈ ll2xz(bbox): x0 −819.63 (lon 110.982), z0 −2297.62 (lat 35.036)
  near(lonLatToWorld(110.982, 35.036).x, -819.63, 0.05); near(lonLatToWorld(110.982, 35.036).z, -2297.62, 0.05);
  const b = worldToLonLat(1234.5, -678.9), w = lonLatToWorld(b.lon, b.lat); near(w.x, 1234.5, 1e-6); near(w.z, -678.9, 1e-6);
});

test('heading → bearing: main.js forward (sin h, cos h) in x-east/z-south', () => {
  near(headingToBearing(Math.PI), 0, 1e-9, 'h=π moves −z = north');
  near(headingToBearing(Math.PI / 2), Math.PI / 2, 1e-9, 'h=π/2 moves +x = east');
  near(Math.abs(headingToBearing(0)), Math.PI, 1e-9, 'h=0 moves +z = south');
  for (const h of [0.3, 1.7, -2.2]) near(headingToBearing(h), dirToBearing(Math.sin(h), Math.cos(h)), 1e-9);
});

test('north-up view: east right, south down, centre fixed, scale', () => {
  const v = { cx: 100, cz: 200, s: 2, b: 0, sx: 50, sy: 60 };
  const c = worldToScreen(v, 100, 200); near(c.u, 50); near(c.v, 60);
  const e = worldToScreen(v, 110, 200); near(e.u, 70); near(e.v, 60);
  const s = worldToScreen(v, 100, 210); near(s.u, 50); near(s.v, 80);
});

test('heading-up view: the bearing direction points up the screen', () => {
  for (const b of [0, 0.7, Math.PI / 2, -2.5, Math.PI]) {
    const v = { cx: -30, cz: 40, s: 0.3, b, sx: 90, sy: 90 };
    const p = worldToScreen(v, -30 + Math.sin(b) * 100, 40 - Math.cos(b) * 100);   // 100 m along bearing b
    near(p.u, 90, 1e-9, 'u'); near(p.v, 90 - 30, 1e-9, 'v');
    const r = worldToScreen(v, -30 + Math.cos(b) * 100, 40 + Math.sin(b) * 100);   // 100 m to the right (bearing b+90°)
    near(r.u, 90 + 30, 1e-9); near(r.v, 90, 1e-9);
  }
});

test('screenToWorld inverts worldToScreen and matches the canvas matrix', () => {
  const v = { cx: 512.3, cz: -811.2, s: 1.37, b: 2.1, sx: 640, sy: 360 };
  for (const [x, z] of [[0, 0], [600, -900], [-800, 1700], [3000, 2900]]) {
    const p = worldToScreen(v, x, z), q = screenToWorld(v, p.u, p.v); near(q.x, x, 1e-7); near(q.z, z, 1e-7);
    const m = viewMatrix(v); near(m[0] * x + m[2] * z + m[4], p.u, 1e-9); near(m[1] * x + m[3] * z + m[5], p.v, 1e-9);
  }
});

test('zoomAt keeps the point under the cursor; panBy moves with the drag', () => {
  const v = { cx: 0, cz: 0, s: 1, b: 0, sx: 400, sy: 300 };
  const before = screenToWorld(v, 600, 100), z = zoomAt(v, 2, 600, 100), after = screenToWorld(z, 600, 100);
  near(z.s, 2); near(after.x, before.x, 1e-9); near(after.z, before.z, 1e-9);
  const p = panBy(z, 40, -20), w0 = screenToWorld(z, 100, 100), w1 = screenToWorld(p, 140, 80);
  near(w0.x, w1.x, 1e-9); near(w0.z, w1.z, 1e-9);
  assert.equal(zoomAt(v, 1e6, 0, 0).s, 16, 'clamped');
});

test('tile pyramid: level pick and coverage', () => {
  assert.equal(pickLevel(0.1), 0); assert.equal(pickLevel(0.6), 1); assert.equal(pickLevel(3), 2); assert.equal(pickLevel(50), 2);
  const v = { cx: 10, cz: 10, s: 0.3, b: 0.8, sx: 90, sy: 90 };
  const t = tilesFor(v, 180, 180, 1);
  for (const [u, w] of [[0, 0], [180, 0], [0, 180], [180, 180], [90, 90]]) {
    const p = screenToWorld(v, u, w);
    assert.ok(t.some(k => p.x >= k.x0 && p.x < k.x0 + TILE_M[1] && p.z >= k.z0 && p.z < k.z0 + TILE_M[1]), `corner ${u},${w} covered`);
  }
});

test('minimap placement avoids HUD buttons (desktop, portrait + landscape touch, shot mode)', async () => {
  const { placeMinimap, MIN_MINI } = await import('../src/map/mapmath.js');
  const ok = (r, H, side) => { assert.ok(r, 'placed'); if (side) assert.equal(r.side, side);
    assert.ok(r.size >= MIN_MINI);
    if (r.side === 'right') assert.ok(r.top + r.size <= H - 182, 'clear of #act (bottom 130 + 52) and #jump');
    else assert.ok(r.top + r.size <= H - 164, 'clear of #joy (bottom 34 + 130)'); };
  // desktop 1280×720, panel 3 rows → bottom ≈ 112
  let r = placeMinimap({ W: 1280, H: 720, coarse: false, want: 180, panelBottom: 112, hudBottom: 96 }); ok(r, 720, 'right'); assert.equal(r.size, 180); assert.equal(r.top, 122);
  // portrait phone 390×844, panel wraps to 5 rows (≈ 190)
  r = placeMinimap({ W: 390, H: 844, coarse: true, want: 116, panelBottom: 190, hudBottom: 96 }); ok(r, 844, 'right'); assert.equal(r.size, 116);
  // landscape phone 844×390: no room under the panel → left column under #hud, shrunk above #joy
  r = placeMinimap({ W: 844, H: 390, coarse: true, want: 116, panelBottom: 150, hudBottom: 96 }); ok(r, 390, 'left'); assert.ok(r.size < 116);
  // tiny window: nothing fits → hidden
  assert.equal(placeMinimap({ W: 300, H: 260, coarse: true, want: 116, panelBottom: 200, hudBottom: 120 }), null);
  // shot mode: HUD hidden (rects 0) → top-right at 10 px
  r = placeMinimap({ W: 1024, H: 576, coarse: false, want: 180 }); assert.deepEqual(r, { side: 'right', top: 10, size: 180 });
});
