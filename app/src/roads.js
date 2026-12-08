// OSM road centrelines → draped ribbon meshes: carriageway (asphalt), kerb + raised sidewalk (pavers),
// markings (黄双实线 on two-way main roads, 白虚线 lane line on one-way). 盬街 = 青石板, pedestrian.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { pbr, markingTexture } from './materials.js';
import { ageMasonry } from './aging.js';

const SIDEWALK = { trunk: 4, primary: 4, secondary: 3.5, tertiary: 3, residential: 2, unclassified: 2, living_street: 1.5 };
const LIFT = { gujie: 0.09, footway: 0.06, path: 0.06, steps: 0.06, pedestrian: 0.07, service: 0.05 };

// resample a polyline every `step` metres so the ribbon follows the terrain
function resample(p, step) {
  const out = [p[0]];
  for (let i = 1; i < p.length; i++) {
    const [ax, az] = p[i - 1], [bx, bz] = p[i], L = Math.hypot(bx - ax, bz - az), n = Math.max(1, Math.ceil(L / step));
    for (let k = 1; k <= n; k++) out.push([ax + (bx - ax) * k / n, az + (bz - az) * k / n]);
  }
  return out;
}
// ribbon between lateral offsets o0..o1 (metres from centreline, + = left), at height lift (+ optional curb)
function ribbon(pts, o0, o1, lift, heightAt, uvAcross) {
  const n = pts.length, pos = [], uv = [], idx = [];
  let along = 0;
  for (let i = 0; i < n; i++) {
    const a = pts[Math.max(0, i - 1)], b = pts[Math.min(n - 1, i + 1)];
    let tx = b[0] - a[0], tz = b[1] - a[1]; const L = Math.hypot(tx, tz) || 1; tx /= L; tz /= L;
    const nx = -tz, nz = tx; // lateral normal (x,z frame)
    if (i > 0) along += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
    for (const o of [o0, o1]) {
      const x = pts[i][0] + nx * o, z = pts[i][1] + nz * o;
      pos.push(x, heightAt(x, z) + lift, z);
      uv.push(uvAcross ? (o - o0) : x, uvAcross ? along : z);
    }
    if (i < n - 1) { const k = i * 2; idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx); g.computeVertexNormals();
  return g;
}
// vertical kerb face at offset o from y=lift0 to lift1
function kerb(pts, o, lift0, lift1, heightAt) {
  const n = pts.length, pos = [], uv = [], idx = []; let along = 0;
  for (let i = 0; i < n; i++) {
    const a = pts[Math.max(0, i - 1)], b = pts[Math.min(n - 1, i + 1)];
    let tx = b[0] - a[0], tz = b[1] - a[1]; const L = Math.hypot(tx, tz) || 1; tx /= L; tz /= L;
    const x = pts[i][0] - tz * o, z = pts[i][1] + tx * o, h = heightAt(x, z);
    if (i > 0) along += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
    pos.push(x, h + lift0, z, x, h + lift1, z); uv.push(along, 0, along, lift1 - lift0);
    if (i < n - 1) { const k = i * 2; idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx); g.computeVertexNormals(); return g;
}

// street-merge-1 (option c): per-point lateral layout for the paired oneway carriageways of the street kit (红旗西街 / 红旗东街:
// two OSM ways ~10.5 m apart, w 20 / 10 each in roads.json, so hw + walk on both sides put the inner walk on the partner and the
// outer asphalt into the shopfronts). lay = Map(id → kit entry of streets/streets.json, gen_block.kit_layout L: per 2 m resample
// vertex (= resample(p, 2) here) and side [+, −], carriageway edge e and paving edge p in dm, RLE; p > 0 = kerb + walk e … p,
// p < 0 = kerbed half median e … |p|). main.js passes it with streets off too (?fc=0 = old symmetric hw + sw layout).
const unrle = (v, n) => { const o = new Float32Array(n); let i = 0; for (const [x, c] of v) for (let k = 0; k < c && i < n; k++) o[i++] = x / 10; while (i > 0 && i < n) { o[i] = o[i - 1]; i++; } return o; };
// ribbon with per-point offsets o0[i]..o1[i]; mask[i] false breaks the strip (no quad touches that point)
function ribbonV(pts, o0, o1, lift, heightAt, mask) {
  const n = pts.length, pos = [], uv = [], idx = []; let prev = -1, along = 0;
  for (let i = 0; i < n; i++) {
    if (i > 0) along += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
    if (mask && !mask[i]) { prev = -1; continue; }
    const a = pts[Math.max(0, i - 1)], b = pts[Math.min(n - 1, i + 1)];
    let tx = b[0] - a[0], tz = b[1] - a[1]; const L = Math.hypot(tx, tz) || 1; tx /= L; tz /= L;
    const k = pos.length / 3;
    for (const o of [o0[i], o1[i]]) { const x = pts[i][0] - tz * o, z = pts[i][1] + tx * o; pos.push(x, heightAt(x, z) + lift, z); uv.push(x, z); }
    if (prev >= 0) idx.push(prev, prev + 1, k, prev + 1, k + 1, k);
    prev = k;
  }
  if (!idx.length) return null;
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx); g.computeVertexNormals(); return g;
}
function kerbV(pts, o, lift0, lift1, heightAt) {
  const n = pts.length, pos = [], uv = [], idx = []; let along = 0;
  for (let i = 0; i < n; i++) {
    const a = pts[Math.max(0, i - 1)], b = pts[Math.min(n - 1, i + 1)];
    let tx = b[0] - a[0], tz = b[1] - a[1]; const L = Math.hypot(tx, tz) || 1; tx /= L; tz /= L;
    const x = pts[i][0] - tz * o[i], z = pts[i][1] + tx * o[i], h = heightAt(x, z);
    if (i > 0) along += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
    pos.push(x, h + lift0, z, x, h + lift1, z); uv.push(along, 0, along, lift1 - lift0);
    if (i < n - 1) { const k = i * 2; idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx); g.computeVertexNormals(); return g;
}

export function buildRoads(scene, roads, heightAt, lay = null) {
  const asphalt = [], walk = [], stone = [], kerbs = [], dash = [], dbl = [], median = [];
  for (const r of roads) {
    // city-plan-m1 (?plan=1, main.js): r.pw / r.sw / r.ws = plan carriageway, walk width, walk side (2 both, ±1 one side, 0 none);
    // absent (default) = roads.json w + the SIDEWALK table below, exactly as before
    const pts = resample(r.p, 2), hw = (r.pw ?? r.w) / 2, K = lay && lay.get(r.id);
    if (K && K.L && SIDEWALK[r.c]) {   // street-merge-1: kit layout (paired carriageway: median side + frontage-clear outer side)
      const n = pts.length, lift = 0.04 + (r.w / 1000), eP = unrle(K.L.e[0], n), eM = unrle(K.L.e[1], n);
      const g = ribbonV(pts, eM.map(v => -v), eP, lift, heightAt); if (g) asphalt.push(g);
      for (const [sd, e, p] of [[1, eP, unrle(K.L.p[0], n)], [-1, eM, unrle(K.L.p[1], n)]]) {
        kerbs.push(kerbV(pts, e.map(v => sd * v), lift, lift + 0.15, heightAt));
        const a = e.map(v => sd * v), b = p.map(v => sd * Math.abs(v)), lo = a.map((v, i) => Math.min(v, b[i])), hi = a.map((v, i) => Math.max(v, b[i]));
        const w = ribbonV(pts, lo, hi, lift + 0.15, heightAt, Array.from(p, v => v > 0)); if (w) walk.push(w);
        const m = ribbonV(pts, lo, hi, lift + 0.15, heightAt, Array.from(p, v => v < 0)); if (m) median.push(m);
      }
      if (['primary', 'secondary', 'trunk', 'tertiary'].includes(r.c)) {
        if (r.oneway) dash.push(ribbon(pts, -0.08, 0.08, lift + 0.012, heightAt, true)); else dbl.push(ribbon(pts, -0.2, 0.2, lift + 0.012, heightAt, true));
      }
      continue;
    }
    if (r.c === 'gujie') { stone.push(ribbon(pts, -hw, hw, LIFT.gujie, heightAt)); continue; }
    if (['footway', 'path', 'steps', 'pedestrian', 'cycleway', 'track'].includes(r.c)) { walk.push(ribbon(pts, -hw, hw, LIFT[r.c] ?? 0.06, heightAt)); continue; }
    const lift = 0.04 + (r.w / 1000);
    asphalt.push(ribbon(pts, -hw, hw, lift, heightAt));
    const sw = r.sw ?? SIDEWALK[r.c];
    if (sw) for (const s of [1, -1]) {
      if (r.ws !== undefined && r.ws !== 2 && r.ws !== s) continue;
      walk.push(ribbon(pts, s > 0 ? hw : -hw - sw, s > 0 ? hw + sw : -hw, lift + 0.15, heightAt));
      kerbs.push(kerb(pts, s * hw, lift, lift + 0.15, heightAt));
    }
    if (['primary', 'secondary', 'trunk', 'tertiary'].includes(r.c)) {
      if (r.oneway) dash.push(ribbon(pts, -0.08, 0.08, lift + 0.012, heightAt, true));
      else dbl.push(ribbon(pts, -0.2, 0.2, lift + 0.012, heightAt, true));
    }
  }
  const add = (list, mat, order) => { if (!list.length) return; const m = new THREE.Mesh(mergeGeometries(list), mat); m.receiveShadow = true; m.renderOrder = order; scene.add(m); };
  const po = (m, f) => { m.polygonOffset = true; m.polygonOffsetFactor = f; m.polygonOffsetUnits = f; return m; };
  add(asphalt, po(pbr('asphalt_02', 4, { color: 0xd0d0d0 }), -1), 1);
  add(walk, ageMasonry(po(pbr('pavement_04', 2.5), -2), { kind: 'paving' }), 2);
  // pass 2: 盬街 stone read brown (albedo view #666055 vs photo paving 正南 #7f838a / 北 #d1cfc9) → cool, lighter tint
  const stoneM = pbr('large_grey_tiles', 2); stoneM.color.setRGB(0.74, 0.86, 1.07);
  add(stone, ageMasonry(po(stoneM, -2), { kind: 'paving' }), 2);
  const kerbM = ageMasonry(new THREE.MeshStandardMaterial({ color: 0xa9a7a0, roughness: 0.9, side: THREE.DoubleSide }), { kind: 'kerb' });
  add(kerbs.concat(median), kerbM, 2);   // street-merge-1: the kerbed median top shares the kerb material (one mesh, no extra draw)
  const mk = (k) => { const t = markingTexture(k); t.repeat.set(1, k === 'dash' ? 1 / 6 : 1 / 4); return po(new THREE.MeshStandardMaterial({ map: t, transparent: true, roughness: 0.6, depthWrite: false }), -4); };
  for (const g of dash) { const u = g.attributes.uv; for (let i = 0; i < u.count; i++) u.setX(i, u.getX(i) / 0.16); }
  for (const g of dbl) { const u = g.attributes.uv; for (let i = 0; i < u.count; i++) u.setX(i, u.getX(i) / 0.4); }
  const fixU = (m) => { m.map.repeat.x = 1; return m; };
  add(dash, fixU(mk('dash')), 3); add(dbl, fixU(mk('double')), 3);
}
