// city-7 (v0.20) · 解州 patch: 解州关帝庙 (main axis, procedural, 【估】 where the sources give no number) + 解州镇 on a
// 3.2 × 3.2 km Copernicus GLO-30 patch (25 m) with the 3D-GloBFP footprints of the town, OSM roads / water.
// Data: data/xiezhou/{meta.json, terrain.bin, buildings.json} (pipeline/xiezhou/prep_xz.py). The patch is exactly the
// salt-lake far-backdrop chunk saltlake.js keeps apart (window.__slFarXZ); it is loaded when the camera comes within
// ?xzr= m (default 7 km) of the patch centre and then hides that chunk. ?xz=0 off.
//
// 关帝庙 sources (public, read 2026-12-04; reference stays local, nothing copied):
//   bays / roof types: 雉门 3×2 bays 单檐歇山; 午门 7×5 bays 庑殿 (official guandimiao.com.cn; other guides say 5×3);
//   御书楼 2 storeys 3 eaves 歇山, front 抱厦 1 bay, rear 抱厦 3 bays; 崇宁殿 7×6 bays 重檐歇山, total height 20.32 m
//   (official site); 春秋楼 7×6 bays, 2 storeys 3 eaves 歇山, 23.41 m (city-8: custodian site show-142; guides say 33 m);
//   午门 kept 7×5 = the custodian's count (twice, 七架梁); the provincial archive series (sx.xuexi.cn, 张兵 2022) says 5×3 bays — read as
//   the 5×3 hall inside its 周围廊 (stone-railed gallery), i.e. the same 7×5 column grid / roof envelope modelled here; 刀楼/印楼 3×3 bays
//   2 storeys 3 eaves 十字歇山; 端门 brick gate, centre opening higher; front court ~70 m wide (E–W); orientation and the
//   precinct from the OSM wall (way 520809995). Everything else — bay widths, depths, the axis spacing, gate/tower heights,
//   colours (green glaze + yellow ridges, vermilion columns/walls, grey brick) — is 【估】.
import * as THREE from 'three';
import { fetchJSON, fetchArrayBuffer } from './data-loader.js';
import { obb } from './roofs.js';
import { softNormals } from './ring.js';   // city-8: same DSM-noise normal softening as the ring patches
import { SPOTS } from './core/spot_registry.js';

const Q = new URLSearchParams(location.search);
const xiezhouInitByScene = new WeakMap();
const lin = (h) => new THREE.Color(h);
// colours (sRGB numbers, all 【估】)
// city-12 (v0.24): glaze + timber red re-read from the 豆包 H-group photos of 御书楼 / 春秋楼 (local reference only): weathered
// olive-grey 琉璃 (春秋楼 lit eave #7a7a60, toned to albedo) instead of the v0.20 saturated green, column red #ad5058 lit → #9a3a36
const C = { glaze: lin('#6b7457'), ridge: lin('#b58a32'), red: lin('#9a3a36'), redWall: lin('#93463a'), brick: lin('#8a8580'),
  stone: lin('#b9b3a7'), pave: lin('#a8a296'), cap: lin('#55595a'), dark: lin('#2e2a28'), wood: lin('#6e3a26'), cypress: lin('#3c4a34'),
  glazeB: lin('#46664a') };

class Acc {   // vertex-colour triangles, non-indexed → computeVertexNormals gives face normals
  constructor() { this.p = []; this.c = []; }
  tri(a, b, c, col) { for (const q of [a, b, c]) { this.p.push(q[0], q[1], q[2]); this.c.push(col.r, col.g, col.b); } }
  quad(a, b, c, d, col) { this.tri(a, b, c, col); this.tri(a, c, d, col); }
  geo() { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3)); g.computeVertexNormals(); g.computeBoundingSphere(); return g; }   // 7g: real (per-triangle) normals — the GTAO normal pass read the normal-less flat geometry as fully occluded (black walls < 500 m); DoubleSide flips back faces
}

// local frame of one building: centre (x, z), axis u (unit, "length" direction), v = perpendicular; P(a, b, y) → world
function frame(x, z, u) { const vx = -u[1], vz = u[0]; return (a, b, y) => [x + u[0] * a + vx * b, y, z + u[1] * a + vz * b]; }
function box(acc, P, L, W, y0, y1, col, top = col) {   // axis-aligned in the local frame, L along a, W along b
  const c = [[-L / 2, -W / 2], [L / 2, -W / 2], [L / 2, W / 2], [-L / 2, W / 2]];
  for (let k = 0; k < 4; k++) { const [a0, b0] = c[k], [a1, b1] = c[(k + 1) % 4]; acc.quad(P(a0, b0, y0), P(a1, b1, y0), P(a1, b1, y1), P(a0, b0, y1), col); }
  acc.quad(P(-L / 2, -W / 2, y1), P(L / 2, -W / 2, y1), P(L / 2, W / 2, y1), P(-L / 2, W / 2, y1), top);
}
// 歇山 (g < 1: gable line at fraction g up the slope) or 庑殿 (g = 1) roof over an L × W eave rectangle at y = e, ridge at H
function roof(acc, P, L, W, e, H, g, col, ridgeCol) {
  const hw = W / 2, a = g >= 1 ? Math.max(0.5, L / 2 - hw) : L / 2 - hw * g * 0.9, yg = e + (H - e) * g, wg = hw * (1 - g);
  for (const s of [-1, 1]) {   // long slopes (planar pentagon/trapezoid)
    acc.quad(P(-L / 2, s * hw, e), P(L / 2, s * hw, e), P(a, s * wg, yg), P(-a, s * wg, yg), col);
    if (g < 1) acc.quad(P(-a, s * wg, yg), P(a, s * wg, yg), P(a, 0, H), P(-a, 0, H), col);
  }
  for (const s of [-1, 1]) {   // ends: hip skirt + vertical gable (歇山) or hip triangle (庑殿)
    if (g >= 1) acc.tri(P(s * L / 2, -hw, e), P(s * L / 2, hw, e), P(s * a, 0, H), col);
    else { acc.quad(P(s * L / 2, -hw, e), P(s * L / 2, hw, e), P(s * a, wg, yg), P(s * a, -wg, yg), col); acc.tri(P(s * a, -wg, yg), P(s * a, wg, yg), P(s * a, 0, H), ridgeCol); }
  }
  box(acc, P, 2 * a + 0.6, 0.7, H - 0.2, H + 0.9, ridgeCol);   // 正脊
  for (const s of [-1, 1]) box(acc, (aa, bb, y) => P(s * (a + 0.1) + aa, bb, y), 1.0, 1.0, H - 0.2, H + 1.9, ridgeCol);   // 鸱吻 (blocks)
}
// pent eave (腰檐 / lower eave of 重檐) around an L × W body at height y, out d m, drop dh
function pent(acc, P, L, W, y, d, dh, col) {
  const c = [[-L / 2, -W / 2], [L / 2, -W / 2], [L / 2, W / 2], [-L / 2, W / 2]], o = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
  for (let k = 0; k < 4; k++) { const k1 = (k + 1) % 4;
    acc.quad(P(c[k][0], c[k][1], y), P(c[k1][0], c[k1][1], y), P(c[k1][0] + o[k1][0] * d, c[k1][1] + o[k1][1] * d, y - dh), P(c[k][0] + o[k][0] * d, c[k][1] + o[k][1] * d, y - dh), col); }
}
// hall: podium (pH) + body (L × W, wall height bH) + optional lower eave (重檐) + roof; storeys > 1 → 楼 with 腰檐 per storey
function hall(acc, P, o) {
  const { L, W, pH = 1.2, H, g = 0.45, storeys = 1, eaves = 1, body = C.red, base = 0 } = o, ov = o.ov ?? 1.6;
  box(acc, P, L + 3, W + 3, base - 2, base + pH, C.stone);
  const y0 = base + pH, roofH = Math.min(W * 0.42, (H - pH) * 0.38), e = base + H - roofH;   // top roof takes ~38 % of the height 【估】
  const lower = eaves - storeys;   // extra eaves beyond one per storey = 重檐 skirts on the top storey
  let yb = y0;
  for (let s = 0; s < storeys; s++) {
    const top = s === storeys - 1 ? e : y0 + (e - y0) * (s + 1) / storeys, shrink = s * 1.2;
    box(acc, P, L - shrink * 2, W - shrink * 2, yb, top, body, C.dark);
    if (s < storeys - 1) { pent(acc, P, L - shrink * 2, W - shrink * 2, top - 0.4, ov + 0.6, 1.6, C.glaze); box(acc, P, L - shrink * 2 + 0.4, W - shrink * 2 + 0.4, top - 0.6, top, C.wood); }   // 腰檐 + 平座
    yb = top;
  }
  if (lower > 0) pent(acc, P, L - (storeys - 1) * 2.4, W - (storeys - 1) * 2.4, e - (e - y0) / storeys * 0.45, ov + 0.8, 1.8, C.glaze);
  const Ls = L - (storeys - 1) * 2.4, Ws = W - (storeys - 1) * 2.4;
  roof(acc, P, Ls + 2 * ov, Ws + 2 * ov, e, base + H - 1.0, g, C.glaze, C.ridge);
  if (o.cross) { const P2 = (a, b, y) => P(b, a, y); roof(acc, P2, Ws + 2 * ov, Ls + 2 * ov, e + 0.2, base + H - 1.0, g, C.glaze, C.ridge); }
}
function paifang(acc, P, w, h, base) {   // 牌坊: 4 posts + 3 lintels + small roofs 【估】
  for (const a of [-w / 2, -w / 6, w / 6, w / 2]) box(acc, (aa, bb, y) => P(a + aa, bb, y), 0.8, 0.8, base, base + h, C.red);
  box(acc, P, w + 1, 1.0, base + h - 2.2, base + h - 1.2, C.wood);
  roof(acc, P, w / 3 + 2, 2.6, base + h - 0.4, base + h + 1.2, 1, C.glaze, C.ridge);
  for (const s of [-1, 1]) roof(acc, (aa, bb, y) => P(s * w / 3 + aa, bb, y), w / 3, 2.2, base + h - 1.4, base + h - 0.2, 1, C.glaze, C.ridge);
}
function cypress(acc, x, y, z, h, r) {   // cone crown on a short trunk 【估】
  const n = 6, top = [x, y + h, z];
  for (let k = 0; k < n; k++) { const a0 = k / n * Math.PI * 2, a1 = (k + 1) / n * Math.PI * 2;
    acc.tri([x + Math.cos(a0) * r, y + h * 0.25, z + Math.sin(a0) * r], top, [x + Math.cos(a1) * r, y + h * 0.25, z + Math.sin(a1) * r], C.cypress); }
}

export function init(scene, context) {
  if (Q.get('xz') === '0') return null;
  const existing = xiezhouInitByScene.get(scene);
  if (existing) return existing;
  const task = initOnce(scene, context);
  xiezhouInitByScene.set(scene, task);
  task.catch(() => xiezhouInitByScene.delete(scene));
  return task;
}

function courtSurfaceY(d, b, Y) {
  const ab = Math.abs(b);
  let h = Y + 0.12;
  if (Math.abs(d + 88) <= 12.5 && ab <= 17.5) h = Math.max(h, Y + 2.0);
  else if (Math.abs(d + 107) <= 9.2 && ab <= 15.2) h = Math.max(h, Y + 1.6);
  else if (Math.abs(d) <= 13.2 && ab <= 17.2) h = Math.max(h, Y + 1.8);
  else if (Math.abs(d + 165) <= 11.2 && ab <= 16.4) h = Math.max(h, Y + 1.4);
  else if (Math.abs(d + 130) <= 9.2 && ab <= 10.2) h = Math.max(h, Y + 1.2);
  else if (Math.abs(d + 140.5) <= 4.7 && ab <= 4.2) h = Math.max(h, Y + 1.2);
  else if (Math.abs(d + 119.5) <= 4.7 && ab <= 8.2) h = Math.max(h, Y + 1.2);
  else if (Math.abs(d + 205) <= 5.9 && ab <= 8.6) h = Math.max(h, Y + 1.2);
  else if (Math.abs(d + 32) <= 6.7 && Math.abs(ab - 26) <= 6.7) h = Math.max(h, Y + 1.2);
  return h;
}

function buildFallbackTemple(scene) {
  const cx = -13522.34, cz = 11464.51;
  const Y = (typeof window !== 'undefined' && window.__slFarHeightAt?.(cx, cz)) ?? -17.64;
  const u = [0, -1];
  const T = frame(cx, cz - 140, u);
  const at = (d, b = 0) => { const p = T(d, b, 0); return [p[0], p[2]]; };
  const F = (d, b = 0) => { const [x, z] = at(d, b); return frame(x, z, u); };
  const Fx = (d, b = 0) => { const [x, z] = at(d, b); return frame(x, z, [-u[1], u[0]]); };
  const root = new THREE.Group(); root.name = 'xiezhou';
  const acc = new Acc();
  box(acc, F(-120), 420, 420, Y - 1.5, Y - 0.04, C.stone);
  const len = 265, w = 104, mid = -107.5, P = F(mid);
  for (const s of [-1, 1]) {
    box(acc, (a, b, y) => P(a, s * w / 2 + b, y), len, 1.6, Y - 1, Y + 6, C.redWall, C.cap);
    roof(acc, (a, b, y) => P(a, s * (w / 2 - 3.2) + b, y), len - 8, 6.0, Y + 3.6, Y + 5.2, 1, C.glazeB, C.ridge);
  }
  for (const [e, gap] of [[-1, 13], [1, 6]]) for (const s of [-1, 1]) box(acc, (a, b, y) => P(e * len / 2 + a, s * (gap + (w / 2 - gap) / 2) + b, y), 1.6, w / 2 - gap + 0.8, Y - 1, Y + 6, C.redWall, C.cap);
  box(acc, F(-116.5), 283, 102.4, Y - 0.6, Y + 0.12, C.pave);
  box(acc, Fx(-252), 26, 1.6, Y - 1, Y + 6.2, C.glazeB, C.ridge); roof(acc, Fx(-252), 27.5, 2.6, Y + 6.2, Y + 7.4, 1, C.glaze, C.ridge);
  hall(acc, Fx(-205), { L: 13.8, W: 8.4, H: 10, base: Y, g: 0.45 });
  hall(acc, Fx(-165), { L: 29.4, W: 19, H: 12, base: Y, g: 1, pH: 1.4 });
  paifang(acc, Fx(-148), 14, 8, Y);
  hall(acc, Fx(-130), { L: 17, W: 15, H: 17.04, base: Y, storeys: 2, eaves: 3, g: 0.45 });
  box(acc, F(-88 - 19), 18, 30, Y - 1, Y + 1.6, C.stone);
  hall(acc, Fx(-88), { L: 31.5, W: 21.6, H: 20.32, base: Y, eaves: 2, g: 0.45, pH: 2.0, ov: 2.0 });
  paifang(acc, Fx(-50), 16, 10, Y);
  for (const s of [-1, 1]) hall(acc, Fx(-32, s * 26), { L: 10, W: 10, H: 17, base: Y, storeys: 2, eaves: 3, g: 0.45, cross: true });
  hall(acc, Fx(0), { L: 31, W: 23, H: 23.41, base: Y, storeys: 2, eaves: 3, g: 0.45, pH: 1.8, ov: 2.0 });
  for (let d = -228; d <= 10; d += 14) for (const s of [-1, 1]) { if (Math.abs(d + 88) < 20 || Math.abs(d + 165) < 14) continue; const [x, z] = at(d, s * (40 + ((d * 7) % 5))); cypress(acc, x, Y, z, 13 + ((d * 13) % 5), 2.6); }
  const m = new THREE.Mesh(acc.geo(), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.75, side: THREE.DoubleSide }));
  m.castShadow = m.receiveShadow = false; m.name = 'xz-guandimiao-fallback'; root.add(m);
  scene.add(root); window.__yhRegister?.(root);
  if (typeof window !== 'undefined' && window.__slFarXZ) window.__slFarXZ.layers.set(7);
  const sp = at(SPOTS.guandi.courtAxisD, 0);
  window.__xzHeightAt = (x, z) => (Math.abs(x - cx) < 210 && Math.abs(z - (cz - 20)) < 210 ? courtSurfaceY((cz - 140) - z, x - cx, Y) : null);
  window.__xz = { y0: Y, axis: u, fallback: true, spawn: { x: sp[0], z: sp[1], yaw: Math.atan2(-u[0], -u[1]) } };
  window.__yhTerrain?.notifyRegionReady?.('xiezhou');
  console.log('xiezhou: procedural fallback temple built at y', Y.toFixed(1));
}

async function initOnce(scene, { camera, base, renderer }) {
  const B = base + 'xiezhou/';
  const metaPromise = fetchJSON(B + 'meta.json').catch(() => null);
  let meta = null;
  let metaLoaded = false;
  let hasMeta = false;
  let cx = -13522.34;
  let cz = 11464.51;
  const ensureMeta = async () => {
    if (metaLoaded) return;
    meta = await metaPromise;
    hasMeta = !!(meta?.extent && meta?.terrain?.file && Number.isInteger(meta.terrain.n) && Number.isFinite(meta.terrain.step));
    if (hasMeta) {
      cx = (meta.extent.x0 + meta.extent.x1) / 2;
      cz = (meta.extent.z0 + meta.extent.z1) / 2;
    }
    metaLoaded = true;
  };
  const R = +(Q.get('xzr') || 7000);
  let done = false, attempts = 0, retryAt = 0, inFlight = null, forceRequested = false;
  const tick = (force = false) => {
    if (done) return Promise.resolve();
    if (force) forceRequested = true;
    if (inFlight) return inFlight;
    if (!force && !forceRequested && Date.now() < retryAt) return Promise.resolve();
    inFlight = (async () => {
      await ensureMeta();
      if (done) return;
      const shouldForce = force || forceRequested;
      const p = camera.position;
      if (!shouldForce && Math.hypot(Math.max(Math.abs(p.x - cx) - 1600, 0), Math.max(Math.abs(p.z - cz) - 1600, 0)) > R) return;
      window.__cityBusy = (window.__cityBusy || 0) + 1;
      try {
        if (hasMeta) await build(scene, meta, B, renderer);
        else buildFallbackTemple(scene);
        done = true;
      } catch (e) {
        if (e?.retryable === true && attempts < 5) {
          attempts++;
          retryAt = Date.now() + Math.min(30000, 1000 * (2 ** (attempts - 1)));
          console.warn('xiezhou: retry scheduled', attempts, e);
        } else {
          buildFallbackTemple(scene);
          done = true;
          console.warn('xiezhou: using fallback temple', e);
        }
      } finally {
        window.__cityBusy = Math.max(0, (window.__cityBusy || 1) - 1);
      }
    })().finally(() => { inFlight = null; });
    return inFlight;
  };
  if (typeof window !== 'undefined') window.__xzEnsure = (force = false) => tick(force);
  const iv = setInterval(() => { if (done) clearInterval(iv); else tick(); }, 300);
  await ensureMeta();
  return { meta };
}

async function build(scene, meta, B, renderer) {
  const [Hb, bj] = await Promise.all([fetchArrayBuffer(B + meta.terrain.file), fetchJSON(B + 'buildings.json')]);
  const n = meta.terrain.n, st = meta.terrain.step, E = meta.extent;
  if (Hb.byteLength !== n * n * Float32Array.BYTES_PER_ELEMENT || !Array.isArray(bj?.b)) throw new Error('Invalid Xiezhou terrain/building payload');
  const H = new Float32Array(Hb);
  const root = new THREE.Group(); root.name = 'xiezhou';
  // ---- temple frame: OBB of the OSM wall, u = long axis pointing north (−z) ----
  const wall = meta.temple.wall, o = obb(wall);
  let u = o.u; if (u[1] > 0) u = [-u[0], -u[1]];
  const aN = o.hu;   // north end of the precinct along u
  const C0 = (d) => aN - 130 + d;   // 春秋楼 at 130 m inside the north wall 【估】; d = offset along the axis (+ north)
  const T = frame(o.cx, o.cz, u);   // a along the axis (north +), b across
  // flatten the 正庙 court (d −245 … +25, |b| ≤ 50) to its mean terrain level 【估: the precinct is level】
  const hAt = (x, z) => { const j = Math.min(Math.max((x - E.x0) / st, 0), n - 1.001), i = Math.min(Math.max((z - E.z0) / st, 0), n - 1.001), j0 = j | 0, i0 = i | 0, a = j - j0, b = i - i0;
    return (H[i0 * n + j0] * (1 - a) + H[i0 * n + j0 + 1] * a) * (1 - b) + (H[(i0 + 1) * n + j0] * (1 - a) + H[(i0 + 1) * n + j0 + 1] * a) * b; };
  const local = (x, z) => { const dx = x - o.cx, dz = z - o.cz; return [dx * u[0] + dz * u[1], -dx * u[1] + dz * u[0]]; };
  const inCourt = (x, z, m = 0) => { const [a, b] = local(x, z), d = a - C0(0); return d > -260 - m && d < 30 + m && Math.abs(b) < 52 + m; };
  // city-8: court level = 20th percentile of the DSM inside (the mean took the old halls' roofs and the cypresses → the levelled
  // court stood proud of its surroundings and its 30 m ramps lit up as pale halos)
  const hv = []; for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) if (inCourt(E.x0 + j * st, E.z0 + i * st)) hv.push(H[i * n + j]); hv.sort((a, b) => a - b);
  const y0 = hv.length ? hv[Math.floor(hv.length * 0.2)] : hAt(o.cx, o.cz);
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { const x = E.x0 + j * st, z = E.z0 + i * st;
    // city-8d: level one more 25 m cell round the court before the 30 m ramp — the ramp started at the slab edge, so the 25 m ground
    // triangles cut through the paved forecourt (d −258 … −240) and left a spiky pale outline in front of 影壁/端门
    if (inCourt(x, z, 55)) { const [a, b] = local(x, z), d = a - C0(0), m = Math.max(0, Math.max(-285 - d, d - 55, Math.abs(b) - 77)) / 30; H[i * n + j] = y0 * (1 - m) + H[i * n + j] * m; } }
  // ---- terrain (vertex colour: loess farmland / town ground, 【估】 tones; slope darkens) ----
  // ground base = the mean colour of the far chunk it replaces (same palette as the neighbouring backdrop), ± a field mottle
  let fA = lin('#7d8a5e'); { const fc = window.__slFarXZ?.geometry?.attributes?.color; if (fc) { let r = 0, g = 0, b = 0; for (let i = 0; i < fc.count; i++) { r += fc.getX(i); g += fc.getY(i); b += fc.getZ(i); } fA = new THREE.Color(r / fc.count, g / fc.count, b / fc.count); } }
  const fB = fA.clone().lerp(lin('#a39a78'), 0.35);
  { const P = [], Cc = [], I = [], col = new THREE.Color(), town = fA.clone().lerp(lin('#9e978a'), 0.6);
    const near = new Uint8Array(n * n); for (const b of bj.b) { const q = b.p[0], j = Math.round((q[0] - E.x0) / st), i = Math.round((q[1] - E.z0) / st); for (let di = -1; di <= 1; di++) for (let dj = -1; dj <= 1; dj++) { const ii = i + di, jj = j + dj; if (ii >= 0 && jj >= 0 && ii < n && jj < n) near[ii * n + jj] = 1; } }
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { const x = E.x0 + j * st, z = E.z0 + i * st, h = H[i * n + j]; P.push(x, h, z);
      const hx = (H[i * n + Math.min(j + 1, n - 1)] - H[i * n + Math.max(j - 1, 0)]) / (2 * st), hz = (H[Math.min(i + 1, n - 1) * n + j] - H[Math.max(i - 1, 0) * n + j]) / (2 * st);
      const nz = Math.sin(x * 0.013 + z * 0.021) * 0.5 + 0.5; col.copy(fA).lerp(fB, nz * 0.5); { const SG = window.__slGround; if (SG) { const ww = SG.w(x, z, h); if (ww > 0) { const sc = SG.at(x, z); col.r += (sc[0] * (0.96 + 0.08 * nz) - col.r) * ww; col.g += (sc[1] * (0.96 + 0.08 * nz) - col.g) * ww; col.b += (sc[2] * (0.96 + 0.08 * nz) - col.b) * ww; } } }   /* city-10: S2 ground */ if (near[i * n + j]) col.lerp(town, 0.1); if (inCourt(x, z, -st)) col.copy(fA).lerp(C.pave, 0.5);   // city-8: was full pave on every vertex of the court test → the 25 m grid bled the pale paving ~25 m past the walls (halos); the paving is now its own crisp quad
      col.multiplyScalar(1 - Math.min(0.10, Math.hypot(hx, hz) * 0.25)); Cc.push(col.r, col.g, col.b); }   // gentle slope shade: the DSM noise made smooth (levelled) areas read as pale halos
    for (let i = 0; i < n - 1; i++) for (let j = 0; j < n - 1; j++) { const a = i * n + j, b = a + 1, c = a + n, d = c + 1; I.push(a, c, b, b, c, d); }
    // 40 m skirts on the four edges (the neighbouring far chunks are a coarser 100–400 m grid) 【same as saltlake.js far chunks】
    const edge = (list) => { for (let k = 0; k < list.length - 1; k++) { const a = list[k], b = list[k + 1], va = P.length / 3; P.push(P[a * 3], P[a * 3 + 1] - 40, P[a * 3 + 2], P[b * 3], P[b * 3 + 1] - 40, P[b * 3 + 2]);
      Cc.push(Cc[a * 3], Cc[a * 3 + 1], Cc[a * 3 + 2], Cc[b * 3], Cc[b * 3 + 1], Cc[b * 3 + 2]); I.push(a, va, b, b, va, va + 1, a, b, va, b, va + 1, va); } };
    const R0 = [...Array(n).keys()]; edge(R0); edge(R0.map(j => (n - 1) * n + j)); edge(R0.map(i => i * n)); edge(R0.map(i => i * n + n - 1));
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(Cc, 3)); g.setIndex(I); g.computeVertexNormals(); softNormals(g); g.computeBoundingSphere();
    const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.97, side: THREE.DoubleSide })); m.receiveShadow = false; m.name = 'xz-ground'; root.add(m); }
  // ---- roads / rail (ribbons 0.3 m over the ground) ----
  { const acc = new Acc(), road = lin('#59595a'), rail = lin('#4a4540');
    for (const r of meta.roads) { const w = r.w / 2, col = r.c === 'rail' ? rail : road;
      for (let k = 0; k < r.p.length - 1; k++) { const [ax, az] = r.p[k], [bx, bz] = r.p[k + 1], L = Math.hypot(bx - ax, bz - az); if (L < 0.5) continue;
        const nx = -(bz - az) / L * w, nz = (bx - ax) / L * w, ya = hAt(ax, az) + 0.3, yb = hAt(bx, bz) + 0.3;
        acc.quad([ax + nx, ya, az + nz], [bx + nx, yb, bz + nz], [bx - nx, yb, bz - nz], [ax - nx, ya, az - nz], col); } }
    const m = new THREE.Mesh(acc.geo(), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2 })); m.name = 'xz-roads'; root.add(m); }
  // ---- 解州镇 buildings (3D-GloBFP): extruded footprints, walls with the city LOD1 window grid ----
  { const acc = new Acc(), pal = ['#cfc8bb', '#d9d3c7', '#bdb6aa', '#c7bfb0', '#d4cdbd'].map(lin), roofC = lin('#8f8a84'), tileC = lin('#5d6163');
    bj.b.forEach((b, k) => { const p = b.p, y0b = b.y - 2, y1 = b.y + b.h, col = pal[k % pal.length];
      let A2 = 0; for (let i = 0; i < p.length; i++) { const a = p[i], c = p[(i + 1) % p.length]; A2 += a[0] * c[1] - c[0] * a[1]; }
      for (let i = 0; i < p.length; i++) { const a = p[i], c = p[(i + 1) % p.length]; if (A2 > 0) acc.quad([a[0], y0b, a[1]], [a[0], y1, a[1]], [c[0], y1, c[1]], [c[0], y0b, c[1]], col); else acc.quad([a[0], y0b, a[1]], [c[0], y0b, c[1]], [c[0], y1, c[1]], [a[0], y1, a[1]], col); }
      const ct = p.map(q => new THREE.Vector2(q[0], -q[1])); const tr = THREE.ShapeUtils.triangulateShape(ct, []);
      const rc = b.h < 4.5 ? tileC : roofC; for (const [i0, i1, i2] of tr) acc.tri([p[i0][0], y1, p[i0][1]], [p[i1][0], y1, p[i1][1]], [p[i2][0], y1, p[i2][1]], rc); });
    const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, side: THREE.DoubleSide });
    mat.onBeforeCompile = (sh) => {
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vXzP;').replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvXzP = (modelMatrix * vec4(transformed, 1.0)).xyz;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vXzP;').replace('#include <color_fragment>', `#include <color_fragment>
      { vec3 nW = normalize(cross(dFdx(vXzP), dFdy(vXzP))); vec2 t = normalize(vec2(-nW.z, nW.x) + 1e-5); vec2 g = vec2(dot(vXzP.xz, t) / 3.4, vXzP.y / 3.0);
        vec2 f = fract(g), w = fwidth(g); float fade = clamp(1.6 - max(w.x, w.y) * 2.5, 0.0, 1.0) * step(abs(nW.y), 0.5);
        float win = step(0.22, f.x) * step(f.x, 0.78) * step(0.30, f.y) * step(f.y, 0.80);
        diffuseColor.rgb *= mix(1.0, mix(1.214, 0.45, win), fade); }`); };
    mat.customProgramCacheKey = () => 'xz-bld-c7';
    const m = new THREE.Mesh(acc.geo(), mat); m.castShadow = m.receiveShadow = false; m.name = 'xz-town'; root.add(m); }   // no CSM: double-sided flat geometry self-shadowed to black (guandi2, 7e)
  // ---- 关帝庙 main axis ----
  const acc = new Acc(), at = (d, b = 0) => { const p = T(C0(d), b, 0); return [p[0], p[2]]; };
  const F = (d, b = 0) => { const [x, z] = at(d, b); return frame(x, z, u); };   // building frame: a = along the axis
  const Fx = (d, b = 0) => { const [x, z] = at(d, b); return frame(x, z, [-u[1], u[0]]); };   // a = across (facade width)
  const Y = y0;
  // 正庙 enclosure: 宫墙 6 m 【估】 with grey coping; 回廊 suggested by a low colonnade roof along the sides
  { const len = 265, w = 104, mid = -107.5, P = F(mid);   // d −240 … +25
    for (const s of [-1, 1]) { box(acc, (a, b, y) => P(a, s * w / 2 + b, y), len, 1.6, Y - 1, Y + 6, C.redWall, C.cap);
      roof(acc, (a, b, y) => P(a, s * (w / 2 - 3.2) + b, y), len - 8, 6.0, Y + 3.6, Y + 5.2, 1, C.glazeB, C.ridge); }
    for (const [e, gap] of [[-1, 13], [1, 6]]) for (const s of [-1, 1]) box(acc, (a, b, y) => P(e * len / 2 + a, s * (gap + (w / 2 - gap) / 2) + b, y), 1.6, w / 2 - gap + 0.8, Y - 1, Y + 6, C.redWall, C.cap);
  }
  // city-8: paving of the levelled court as one crisp slab (d −258 … +25, wall to wall) instead of vertex colour on the 25 m ground
  box(acc, F(-116.5), 283, 102.4, Y - 0.6, Y + 0.12, C.pave);
  // 琉璃影壁 (d −252): 26 × 1.6 × 7 m 【估】
  box(acc, Fx(-252), 26, 1.6, Y - 1, Y + 6.2, C.glazeB, C.ridge); roof(acc, Fx(-252), 27.5, 2.6, Y + 6.2, Y + 7.4, 1, C.glaze, C.ridge);
  // 端门 (d −238): brick gate, centre bay higher, 3 dark openings 【估 24 × 8 m, 10 m】
  { const P = Fx(-238); box(acc, P, 10, 8, Y - 1, Y + 8, C.brick); for (const s of [-1, 1]) box(acc, (a, b, y) => P(s * 8.5 + a, b, y), 7, 7, Y - 1, Y + 6.5, C.brick);
    for (const [a, h] of [[0, 4.6], [-8.5, 3.6], [8.5, 3.6]]) box(acc, (aa, b, y) => P(a + aa, b, y), 3.2, 8.2, Y, Y + h, C.dark);
    roof(acc, P, 12, 10, Y + 8, Y + 11, 0.45, C.glaze, C.ridge); for (const s of [-1, 1]) roof(acc, (a, b, y) => P(s * 8.5 + a, b, y), 8, 9, Y + 6.5, Y + 8.6, 1, C.glaze, C.ridge); }
  // 钟楼 / 鼓楼 (d −222, ±38): brick base 6 m + timber upper, 重檐歇山 【估 9 × 9 m, 16 m】
  for (const s of [-1, 1]) { const P = Fx(-222, s * 38); box(acc, P, 10, 10, Y - 1, Y + 6, C.brick); hall(acc, P, { L: 7, W: 7, pH: 0.2, H: 10, base: Y + 6, eaves: 2, g: 0.45, ov: 1.2 }); }
  // 雉门 (d −205): 3 × 2 bays, 单檐歇山 【估 bays 4.6 / 4.2 m, 10 m】 + 文经门 / 武纬门
  hall(acc, Fx(-205), { L: 13.8, W: 8.4, H: 10, base: Y, g: 0.45 });
  for (const s of [-1, 1]) hall(acc, Fx(-205, s * 18), { L: 7, W: 6, H: 7.5, base: Y, g: 0.45, pH: 0.8 });
  // 午门 (d −165): 7 × 5 bays, 庑殿 【估 bays 4.2 / 3.8 m, 12 m】
  hall(acc, Fx(-165), { L: 29.4, W: 19, H: 12, base: Y, g: 1, pH: 1.4 });
  paifang(acc, Fx(-148), 14, 8, Y);   // 山海钟灵坊 【估】
  // 御书楼 (d −130): 2 storeys, 3 eaves 歇山, front 抱厦 1 bay 庑殿, rear 抱厦 3 bays; city-12: height 17.04 m (official figure via the
  // 豆包 H-group list, was 【估 19 m】) 【估 17 × 15 m plan】
  hall(acc, Fx(-130), { L: 17, W: 15, H: 17.04, base: Y, storeys: 2, eaves: 3, g: 0.45 });
  hall(acc, F(-130 - 10.5), { L: 6, W: 5, H: 8, base: Y, g: 1, pH: 1.2 });
  hall(acc, F(-130 + 10.5), { L: 6, W: 13, H: 7.5, base: Y, g: 0.3, pH: 1.2 });
  // 钟亭 / 碑亭 (d −112, ±28): small 重檐 pavilions 【估 6 × 6 m, 9 m】
  for (const s of [-1, 1]) hall(acc, Fx(-112, s * 28), { L: 6, W: 6, H: 9, base: Y, eaves: 2, g: 1, pH: 0.8, ov: 1.0 });
  // 崇宁殿 (d −88): 7 × 6 bays, 重檐歇山, 20.32 m (official) on a stone platform + 月台 【估 bays 4.5 / 3.6 m】
  box(acc, F(-88 - 19), 18, 30, Y - 1, Y + 1.6, C.stone);   // 月台
  hall(acc, Fx(-88), { L: 31.5, W: 21.6, H: 20.32, base: Y, eaves: 2, g: 0.45, pH: 2.0, ov: 2.0 });
  paifang(acc, Fx(-50), 16, 10, Y);   // 气肃千秋坊 (the tallest wooden 牌坊 on the axis) 【估】
  // 刀楼 / 印楼 (d −32, ±26): 3 × 3 bays, 2 storeys, 3 eaves, 十字歇山 【估 10 × 10 m, 17 m】
  for (const s of [-1, 1]) hall(acc, Fx(-32, s * 26), { L: 10, W: 10, H: 17, base: Y, storeys: 2, eaves: 3, g: 0.45, cross: true });
  // 春秋楼 (d 0): 7 × 6 bays, 2 storeys, 3 eaves 歇山, total height 23.41 m — city-8: the custodian's own figure (运城市解州关帝庙文物保护所,
  // guandimiao.com.cn/ybgm/show-142.html, same page as 崇宁殿 20.32 m); the round '33 m' of travel guides / '约30米' (Xinhua) dropped 【估 bays 4.4 / 3.8 m incl. the 回廊】
  hall(acc, Fx(0), { L: 31, W: 23, H: 23.41, base: Y, storeys: 2, eaves: 3, g: 0.45, pH: 1.8, ov: 2.0 });
  // 松柏 along the courts 【估 positions】
  for (let d = -228; d <= 10; d += 14) for (const s of [-1, 1]) { if (Math.abs(d + 88) < 20 || Math.abs(d + 165) < 14) continue; const [x, z] = at(d, s * (40 + ((d * 7) % 5))); cypress(acc, x, Y, z, 13 + ((d * 13) % 5), 2.6); }
  { const g = acc.geo(), m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.75, side: THREE.DoubleSide }));
    m.castShadow = m.receiveShadow = false; m.name = 'xz-guandimiao'; root.add(m); }
  scene.add(root); window.__yhRegister?.(root);
  if (window.__slFarXZ) window.__slFarXZ.layers.set(7);   // hide the 100 m far chunk this patch replaces
  const sp = at(SPOTS.guandi.courtAxisD, 0);
  window.__xzHeightAt = (x, z) => {
    if (x < E.x0 || x > E.x1 || z < E.z0 || z > E.z1) return null;
    if (inCourt(x, z, 0)) { const [a, b] = local(x, z); return courtSurfaceY(a - C0(0), b, Y); }
    return hAt(x, z);
  };
  window.__xz = { y0: Y, axis: u, C0: C0(0), obb: o, spawn: { x: sp[0], z: sp[1], yaw: Math.atan2(-u[0], -u[1]) } };
  window.__yhTerrain?.notifyRegionReady?.('xiezhou');
  console.log('xiezhou: buildings', bj.b.length, 'temple court y', Y.toFixed(1));
}
