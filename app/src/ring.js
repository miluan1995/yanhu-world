// city-8 (v0.21) · village ring ≤ 8 km round the core + the G521 运潼线 corridor core → 解州 (pipeline/ring/build_ring.py,
// built in the workflows from the ring source pack). One patch = one 3.2 km chunk of the salt-lake far grid:
//   3D-GloBFP footprints extruded (height = GloBFP, base = min GLO-30 under the footprint; LOD2-like, 1 draw), OSM roads
//   (1 draw), and for 'far' patches their own 25 m GLO-30 ground (1 draw) coloured from the backdrop it replaces.
// A patch loads when the camera comes within its R (index.json: 2000 m from the chunk edge; 600 m for the six chunks south
// of 盐池 that the causeway review shots look at) and then punches its holes in the backdrop (saltlake.js window.__slHoles:
// far ground under 'far' patches, WorldCover village houses under every patch). Nothing unloads (≤ 24 patches incl. the 7 globfp-1 fill chunks, ≤ 240 KB
// each). ?ring=0 off, ?ringr= scales every R.
import * as THREE from 'three';
import { fetchJSON, fetchArrayBuffer, fetchText } from './data-loader.js';
import { createClusteredTreeGroup } from './modules/vegetation.js';
import { createSuburbRoadMaterial, attachSuburbBuildingShader } from './core/suburb_materials.js';
import { buildSuburbRoadGeometry } from './core/suburb_roads.js';
import { evaluateSuburbBuilding } from './core/bldg_sanitise.js';
import { buildSuburbStreetscape } from './modules/suburb_streetscape.js';
import { buildSuburbTraffic } from './modules/suburb_traffic.js';

const Q = new URLSearchParams(location.search);
const MAP_FIX = Q.get('mapfix') !== '0';
const ringInitByScene = new WeakMap();
class Acc {   // vertex-colour triangles, non-indexed → computeVertexNormals gives face normals (GTAO needs real normals, city-7g)
  constructor() { this.p = []; this.c = []; }
  tri(a, b, c, col) { for (const q of [a, b, c]) { this.p.push(q[0], q[1], q[2]); this.c.push(col.r, col.g, col.b); } }
  quad(a, b, c, d, col) { this.tri(a, b, c, col); this.tri(a, c, d, col); }
  geo() { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3)); g.computeVertexNormals(); g.computeBoundingSphere(); return g; }
}
const lin = (h) => new THREE.Color(h);
let bldMat = null;
function buildingMat() {   // walls with the city LOD1 world-space window grid + night windows (suburb_materials.js)
  if (bldMat) return bldMat;
  const mat = bldMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, side: THREE.DoubleSide });
  attachSuburbBuildingShader(mat, { hookKey: 'ring-bld-c8', bayW: 3.4, floorH: 3.0, roofScale: 18.0 });
  mat.userData.hookKey = 'ring-bld-c8';
  return mat;
}

export function init(scene, context) {
  if (Q.get('ring') === '0') return null;
  const existing = ringInitByScene.get(scene);
  if (existing) return existing;
  const task = initOnce(scene, context);
  ringInitByScene.set(scene, task);
  task.catch(() => ringInitByScene.delete(scene));
  return task;
}

async function initOnce(scene, { camera, base }) {
  const B = base + 'ring/';
  const idx = await fetchJSON(B + 'index.json');
  if (!Array.isArray(idx?.patches)) { const error = new Error('Invalid ring index: patches must be an array'); error.retryable = false; throw error; }
  for (const [i, p] of idx.patches.entries()) {
    const E = p?.extent;
    const validExtent = E && ['x0', 'z0', 'x1', 'z1'].every(k => Number.isFinite(E[k])) && E.x1 > E.x0 && E.z1 > E.z0;
    const validPatch = typeof p.file === 'string' && p.file.length > 0 && Number.isFinite(p.R) && p.R > 0 &&
      (p.kind === 'far' || p.kind === 'face') && validExtent;
    const validTerrain = p.kind !== 'far' || (typeof p.terrain?.file === 'string' && Number.isInteger(p.terrain?.n) && p.terrain.n > 1 &&
      Number.isFinite(p.terrain?.step) && p.terrain.step > 0);
    if (!validPatch || !validTerrain) { const error = new Error('Invalid ring index patch at position ' + i); error.retryable = false; throw error; }
  }
  const K = +(Q.get('ringr') || 1), st = idx.patches.map(p => ({ p, s: 0, attempts: 0, retryAt: 0 }));
  const stats = window.__ringStats = { loaded: [], bytes: 0, buildings: 0 };
  let nF = 0, nV = 0;
  const hole = (list, k, E) => { const H = window.__slHoles?.[list]; if (H && k < H.value.length) H.value[k].set(E.x0, E.z0, E.x1, E.z1); };
  const tick = () => { const c = camera.position;
    for (const e of st) {
      if (e.s === 1 || e.s === 3 || e.s === 4) continue;
      if (e.s === 2 && Date.now() < e.retryAt) continue;
      if (e.s === 2) e.s = 0;
      const E = e.p.extent;
      if (Math.hypot(Math.max(E.x0 - c.x, 0, c.x - E.x1), Math.max(E.z0 - c.z, 0, c.z - E.z1)) > e.p.R * K) continue;
      e.s = 1; window.__cityBusy = (window.__cityBusy || 0) + 1;
      load(e.p).then((n) => { e.s = 3; e.attempts = 0; e.retryAt = 0; stats.loaded.push(e.p.file); stats.bytes += n.bytes; stats.buildings += n.nb;
          if (e.p.kind === 'far') hole('far', nF++, E); hole('vill', nV++, E); })
        .catch(err => {
          if (err?.retryable === false || err instanceof SyntaxError || /Invalid ring/.test(err?.message || '')) {
            e.s = 4;
            console.error('ring: permanent data failure', e.p.file, err);
          } else {
            e.attempts++;
            e.s = 2;
            e.retryAt = Date.now() + Math.min(30000, 1000 * (2 ** Math.min(e.attempts - 1, 5)));
            console.warn('ring: retry scheduled', e.p.file, e.attempts, err);
          }
        }).finally(() => { window.__cityBusy = Math.max(0, (window.__cityBusy || 1) - 1); }); } };
  tick(); setInterval(tick, 300);

  async function load(p) {
    const txt = await fetchText(B + p.file); const d = JSON.parse(txt); let bytes = new TextEncoder().encode(txt).byteLength;
    if (!Array.isArray(d?.b) || !Array.isArray(d?.roads)) { const error = new Error('Invalid ring patch payload: ' + p.file); error.retryable = false; throw error; }
    const E = p.extent, root = new THREE.Group(); root.name = 'ring-' + p.i + '-' + p.j;
    let hAt = null;
    if (p.kind === 'far') {
      const ab = await fetchArrayBuffer(B + p.terrain.file); bytes += ab.byteLength;
      if (ab.byteLength !== p.terrain.n * p.terrain.n * Float32Array.BYTES_PER_ELEMENT) { const error = new Error('Invalid ring terrain byte length: ' + p.terrain.file); error.retryable = false; throw error; }
      const H = new Float32Array(ab), n = p.terrain.n, s = p.terrain.step;
      hAt = (x, z) => { const j = Math.min(Math.max((x - E.x0) / s, 0), n - 1.001), i = Math.min(Math.max((z - E.z0) / s, 0), n - 1.001), j0 = j | 0, i0 = i | 0, a = j - j0, b = i - i0;
        return (H[i0 * n + j0] * (1 - a) + H[i0 * n + j0 + 1] * a) * (1 - b) + (H[(i0 + 1) * n + j0] * (1 - a) + H[(i0 + 1) * n + j0 + 1] * a) * b; };
      root.add(ground(d, H, n, s, E));
    }
    // roads: ribbons with markings + embankment skirts on the stored GLO-30 heights
    { const lift = p.kind === 'far' ? 0.38 : 1.0;
      const roadGeo = MAP_FIX
        ? buildSuburbRoadGeometry(d.roads, { heightAt: hAt, lift, skirtDepth: 1.8, originX: E.x0, originZ: E.z0, pointStride: 3 })
        : (() => {
            const acc = new Acc(), road = lin('#5c5c5d'), rail = lin('#4a4540');
            for (const rd of d.roads) { const w = rd.w / 2, col = rd.c === 'rail' ? rail : road, q = rd.p;
              for (let k = 0; k + 5 < q.length; k += 3) { const ax = q[k] + E.x0, az = q[k + 2] + E.z0, bx = q[k + 3] + E.x0, bz = q[k + 5] + E.z0, L = Math.hypot(bx - ax, bz - az); if (L < 0.3) continue;
                const nx = -(bz - az) / L * w, nz = (bx - ax) / L * w, ya = (hAt ? hAt(ax, az) : q[k + 1]) + lift, yb = (hAt ? hAt(bx, bz) : q[k + 4]) + lift;
                acc.quad([ax + nx, ya, az + nz], [bx + nx, yb, bz + nz], [bx - nx, yb, bz - nz], [ax - nx, ya, az - nz], col); } }
            return acc.geo();
          })();
      if (roadGeo.attributes.position.count > 0) { const m = new THREE.Mesh(roadGeo, MAP_FIX ? createSuburbRoadMaterial({ cacheKey: 'suburb-road-ring-v2' }) : new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 }));
        m.name = 'ring-roads'; root.add(m); } }
    // buildings: extruded 3D-GloBFP footprints, plaster / brick palette + grey or tile roofs 【估 colours】
    { const acc = new Acc(), pal = ['#cfc8bb', '#d9d3c7', '#bdb6aa', '#c7bfb0', '#d4cdbd', '#b9a993'].map(lin), roofC = lin('#8f8a84'), tileC = lin('#5d6163'), skirt = p.kind === 'far' ? 2 : 4;
      d.b.forEach(([h, y, f], k) => { const pts = []; for (let i = 0; i < f.length; i += 2) pts.push([f[i] + E.x0, f[i + 1] + E.z0]);
        let effH = h;
        if (MAP_FIX) {
          const san = evaluateSuburbBuilding(pts, h);
          const sSt = window.__suburbSanitiseStats || (window.__suburbSanitiseStats = { hidden: 0, capped: 0 });
          if (san.action === 'hide') { sSt.hidden++; return; }
          if (san.action === 'cap') { sSt.capped++; effH = san.h; }
        }
        const y0 = y - skirt, y1 = y + effH, col = pal[(k * 7) % pal.length];
        let A2 = 0; for (let i = 0; i < pts.length; i++) { const a = pts[i], c = pts[(i + 1) % pts.length]; A2 += a[0] * c[1] - c[0] * a[1]; }
        for (let i = 0; i < pts.length; i++) { const a = pts[i], c = pts[(i + 1) % pts.length];
          if (A2 > 0) acc.quad([a[0], y0, a[1]], [a[0], y1, a[1]], [c[0], y1, c[1]], [c[0], y0, c[1]], col); else acc.quad([a[0], y0, a[1]], [c[0], y0, c[1]], [c[0], y1, c[1]], [a[0], y1, a[1]], col); }
        const tr = THREE.ShapeUtils.triangulateShape(pts.map(q => new THREE.Vector2(q[0], -q[1])), []), rc = h < 4.5 ? tileC : roofC;
        for (const [i0, i1, i2] of tr) acc.tri([pts[i0][0], y1, pts[i0][1]], [pts[i1][0], y1, pts[i1][1]], [pts[i2][0], y1, pts[i2][1]], rc); });
      if (acc.p.length) { const m = new THREE.Mesh(acc.geo(), buildingMat()); m.castShadow = m.receiveShadow = false; m.name = 'ring-bld'; if (MAP_FIX) m.userData.noAO = true; root.add(m); } }
    if (MAP_FIX && d.roads?.length) {
      addRingVillageTrees(root, d, hAt, E);
      const liftR = p.kind === 'far' ? 0.4 : 1.2;
      const normRingRoads = d.roads
        .filter((rd) => rd.c !== 'rail' && Array.isArray(rd.p) && rd.p.length >= 6)
        .map((rd) => {
          const pts = [];
          for (let k = 0; k + 2 < rd.p.length; k += 3) pts.push([rd.p[k] + E.x0, rd.p[k + 2] + E.z0]);
          return { c: rd.c || 'secondary', w: rd.w || 7, p: pts };
        });
      const ringSS = hAt ? buildSuburbStreetscape({
        roads: normRingRoads,
        heightAt: (wx, wz) => hAt(wx, wz) + liftR,
        name: 'ring-streetscape',
        maxLamps: 36,
        maxWalls: 28,
        maxSigns: 18,
        lampPools: false,
        seed: Math.abs(Math.round(E.x0 + E.z0 * 3)) + 8533,
      }) : null;
      if (ringSS) root.add(ringSS);
      if (p.kind === 'far' && hAt) {
        const tracks = [];
        for (const r of normRingRoads) {
          const segs = [];
          let len = 0;
          for (let k = 0; k + 1 < r.p.length; k++) {
            const [ax, az] = r.p[k], [bx, bz] = r.p[k + 1];
            const L = Math.hypot(bx - ax, bz - az);
            if (L < 2) continue;
            segs.push([ax, az, bx, bz, L, len]);
            len += L;
          }
          if (len > 380 && segs.length && tracks.length < 8) tracks.push({ segs, len, w: r.w || 8 });
        }
        if (tracks.length) {
          const cxR = (E.x0 + E.x1) * 0.5, czR = (E.z0 + E.z1) * 0.5;
          const rt = buildSuburbTraffic({
            tracks,
            count: 10,
            heightAt: hAt,
            lift: 0.44,
            name: 'ring-traffic',
            seed: Math.abs(Math.round(E.x0 + E.z0 * 5)) + 8733,
          });
          if (rt) {
            root.add(rt.group);
            if (typeof setInterval !== 'undefined') {
              setInterval(() => {
                if (camera?.position && Math.hypot(camera.position.x - cxR, camera.position.z - czR) < 3200) rt.update(0.05);
              }, 50);
            }
          }
        }
      }
    }
    root.traverse(o => { if (o.isMesh) { o.castShadow = false; o.receiveShadow = false; } });
    scene.add(root); window.__yhRegister?.(root);
    console.log('ring:', p.file, p.kind, 'buildings', d.b.length, 'roads', d.roads.length);
    return { bytes, nb: d.b.length };
  }
}

// DSM noise (trees, roofs, field edges in GLO-30) lit at full strength read as pale sun-facing blobs at 25 m: the shading
// normals keep 40 % of their tilt (the far backdrop it joins is a 100–400 m grid, i.e. smooth) 【估 0.4】
export function softNormals(g, k = 0.4) {
  const N = g.attributes.normal;
  for (let i = 0; i < N.count; i++) {
    const x = N.getX(i) * k, z = N.getZ(i) * k, y = Math.abs(N.getY(i));
    const l = Math.hypot(x, y, z);
    if (l > 1e-6) N.setXYZ(i, x / l, y / l, z / l);
    else N.setXYZ(i, 0, 1, 0);
  }
  N.needsUpdate = true;
}
// 'far' patch ground: 25 m GLO-30 grid, colour = the far-backdrop vertex colour nearest each vertex (the chunk it replaces,
// so the edges meet the neighbours) → city-10: the S2 ground colour (saltlake.js window.__slGround) where the backdrop uses it, ± a field mottle, a light town tint round the footprints, gentle slope shade, 40 m skirts
function ground(d, H, n, s, E) {
  const cells = new Map(), M = 450;
  for (const m of window.__slFarMeshes || []) { const P = m.geometry.attributes.position, Cc = m.geometry.attributes.color; if (!P || !Cc) continue;
    for (let i = 0; i < P.count; i++) { const x = P.getX(i), z = P.getZ(i); if (x < E.x0 - M || x > E.x1 + M || z < E.z0 - M || z > E.z1 + M) continue;
      cells.set(Math.round(x / 100) + ',' + Math.round(z / 100), [Cc.getX(i), Cc.getY(i), Cc.getZ(i)]); } }
  const fallback = [0.49, 0.54, 0.37], near = (x, z) => { const cx = Math.round(x / 100), cz = Math.round(z / 100);
    for (let r = 0; r <= 4; r++) { let best = null, bd = 1e9; for (let a = -r; a <= r; a++) for (let b = -r; b <= r; b++) { if (Math.max(Math.abs(a), Math.abs(b)) !== r) continue; const c = cells.get((cx + a) + ',' + (cz + b)); if (c) { const dd = a * a + b * b; if (dd < bd) { bd = dd; best = c; } } } if (best) return best; }
    return fallback; };
  // the far lake polygons (saltlake.js, drawn at WL − 2 steps): ground inside them sinks 3 m under that sheet — GLO-30 reads the
  // shallow ponds / dry crust west of the strip ~20 m higher than the far backdrop's water, which hid the lake (xzair, 8a)
  const FW = window.__slFarWater, wp = (FW?.polys || []).map(w => w.p).filter(p => { let a = 1e9, b = -1e9, c = 1e9, e = -1e9; for (const [x, z] of p) { a = Math.min(a, x); b = Math.max(b, x); c = Math.min(c, z); e = Math.max(e, z); } return b > E.x0 && a < E.x1 && e > E.z0 && c < E.z1; });
  const inW = (x, z) => { for (const p of wp) { let ins = false; for (let i = 0, j = p.length - 1; i < p.length; j = i++) { const [ax, az] = p[i], [bx, bz] = p[j]; if ((az > z) !== (bz > z) && x < (bx - ax) * (z - az) / (bz - az) + ax) ins = !ins; } if (ins) return true; } return false; };
  if (wp.length) for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) if (inW(E.x0 + j * s, E.z0 + i * s)) H[i * n + j] = Math.min(H[i * n + j], FW.y - 3);
  const P = [], Cc = [], I = [], col = new THREE.Color(), SG = window.__slGround, sc = [0, 0, 0];
  const ssf = (t) => { t = Math.min(Math.max(t, 0), 1); return t * t * (3 - 2 * t); };
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { const x = E.x0 + j * s, z = E.z0 + i * s, h = H[i * n + j]; P.push(x, h, z);
    const f = near(x, z); col.setRGB(f[0], f[1], f[2]);
    if (SG) { const ww = SG.w(x, z, h); if (ww > 0) { SG.at(x, z, sc); col.r += (sc[0] - col.r) * ww; col.g += (sc[1] - col.g) * ww; col.b += (sc[2] - col.b) * ww; } }   // city-10: S2 ground at 50 m
    if (MAP_FIX) {
      const ed = Math.min(x - E.x0, E.x1 - x, z - E.z0, E.z1 - z);
      const iw = ssf(ed / 240);
      const quilt = (Math.sin(Math.floor(x / 180) * 1.7 + Math.floor(z / 180) * 2.3) * 0.5 + 0.5) * 0.10 - 0.05;
      const mt = Math.sin(x * 0.013 + z * 0.021) * 0.5 + 0.5;
      col.multiplyScalar(1 + (quilt + (mt - 0.5) * 0.07) * iw);
    } else {
      const mt = Math.sin(x * 0.013 + z * 0.021) * 0.5 + 0.5; col.multiplyScalar(0.96 + 0.08 * mt);
    }
    const hx = (H[i * n + Math.min(j + 1, n - 1)] - H[i * n + Math.max(j - 1, 0)]) / (2 * s), hz = (H[Math.min(i + 1, n - 1) * n + j] - H[Math.max(i - 1, 0) * n + j]) / (2 * s);
    col.multiplyScalar(1 - Math.min(0.10, Math.hypot(hx, hz) * 0.25)); Cc.push(col.r, col.g, col.b); }
  for (let i = 0; i < n - 1; i++) for (let j = 0; j < n - 1; j++) { const a = i * n + j, b = a + 1, c = a + n, dd = c + 1; I.push(a, c, b, b, c, dd); }
  const edge = (list) => { for (let k = 0; k < list.length - 1; k++) { const a = list[k], b = list[k + 1], va = P.length / 3; P.push(P[a * 3], P[a * 3 + 1] - 40, P[a * 3 + 2], P[b * 3], P[b * 3 + 1] - 40, P[b * 3 + 2]);
    Cc.push(Cc[a * 3], Cc[a * 3 + 1], Cc[a * 3 + 2], Cc[b * 3], Cc[b * 3 + 1], Cc[b * 3 + 2]); I.push(a, va, b, b, va, va + 1); } };
  const R0 = [...Array(n).keys()]; edge(R0); edge(R0.map(j => (n - 1) * n + j)); edge(R0.map(i => i * n)); edge(R0.map(i => i * n + n - 1));
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(Cc, 3)); g.setIndex(I); g.computeVertexNormals(); softNormals(g); g.computeBoundingSphere();
  const gMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.97, side: THREE.DoubleSide });
  if (MAP_FIX && window.__slFarOBC) {
    const obc = window.__slFarOBC;
    gMat.onBeforeCompile = (sh, r) => {
      obc(sh, r);
      sh.uniforms.uRidge = { value: [new THREE.Vector4(), new THREE.Vector4()] };
      sh.uniforms.uHoleF = { value: Array.from({ length: 16 }, () => new THREE.Vector4()) };
    };
    gMat.userData.hooks = ['slring'];
    gMat.customProgramCacheKey = () => 'ring-ground-far-mf1';
  }
  const m = new THREE.Mesh(g, gMat); m.name = 'ring-ground'; if (MAP_FIX) m.userData.noAO = true; return m;
}

function addRingVillageTrees(root, d, hAt, E) {
  const pts = [];
  let seed = Math.abs(Math.round(E.x0 * 3 + E.z0 * 7)) + 131;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (const rd of d.roads || []) {
    if (rd.c === 'rail' || pts.length >= 90) continue;
    const off = (rd.w || 6) * 0.5 + 5.5;
    const q = rd.p;
    for (let k = 0; k + 5 < q.length && pts.length < 90; k += 3) {
      const ax = q[k] + E.x0, az = q[k + 2] + E.z0, bx = q[k + 3] + E.x0, bz = q[k + 5] + E.z0;
      const L = Math.hypot(bx - ax, bz - az);
      if (L < 8) continue;
      const nx = -(bz - az) / L, nz = (bx - ax) / L;
      for (let dist = 10; dist < L && pts.length < 90; dist += 42 + rnd() * 20) {
        const s = rnd() < 0.5 ? -1 : 1;
        const wx = ax + ((bx - ax) * dist) / L + nx * s * off;
        const wz = az + ((bz - az) * dist) / L + nz * s * off;
        const wy = hAt ? hAt(wx, wz) : q[k + 1];
        pts.push([wx, wy, wz, 0.85 + rnd() * 0.65]);
      }
    }
  }
  if (!pts.length) return;
  const grp = createClusteredTreeGroup(
    pts.map(([x, y, z, sc]) => [x, y - 0.15, z, sc * 1.35]),
    { name: 'ring-trees', seed: 317, noAO: true, receiveShadow: false }
  );
  if (grp) root.add(grp);
}
