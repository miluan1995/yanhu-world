// city-8 (v0.21) · village ring ≤ 8 km round the core + the G521 运潼线 corridor core → 解州 (pipeline/ring/build_ring.py,
// built in the workflows from the ring source pack). One patch = one 3.2 km chunk of the salt-lake far grid:
//   3D-GloBFP footprints extruded (height = GloBFP, base = min GLO-30 under the footprint; LOD2-like, 1 draw), OSM roads
//   (1 draw), and for 'far' patches their own 25 m GLO-30 ground (1 draw) coloured from the backdrop it replaces.
// A patch loads when the camera comes within its R (index.json: 2000 m from the chunk edge; 600 m for the six chunks south
// of 盐池 that the causeway review shots look at) and then punches its holes in the backdrop (saltlake.js window.__slHoles:
// far ground under 'far' patches, WorldCover village houses under every patch). Patches unload beyond a 1.35×
// hysteresis radius and release their GPU resources. ?ring=0 off, ?ringr= scales every R.
import * as THREE from 'three';
import { fetchJSON, fetchArrayBuffer, fetchText } from './data-loader.js';

const Q = new URLSearchParams(location.search);
const ringInitByScene = new WeakMap();
class Acc {   // vertex-colour triangles, non-indexed → computeVertexNormals gives face normals (GTAO needs real normals, city-7g)
  constructor() { this.p = []; this.c = []; }
  tri(a, b, c, col) { for (const q of [a, b, c]) { this.p.push(q[0], q[1], q[2]); this.c.push(col.r, col.g, col.b); } }
  quad(a, b, c, d, col) { this.tri(a, b, c, col); this.tri(a, c, d, col); }
  geo() { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3)); g.computeVertexNormals(); g.computeBoundingSphere(); return g; }
}
const lin = (h) => new THREE.Color(h);
let bldMat = null;
function buildingMat() {   // walls with the city LOD1 world-space window grid (same as xiezhou.js / city_vcw)
  if (bldMat) return bldMat;
  const mat = bldMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, side: THREE.DoubleSide });
  mat.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vRgP;').replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvRgP = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vRgP;').replace('#include <color_fragment>', `#include <color_fragment>
      { vec3 nW = normalize(cross(dFdx(vRgP), dFdy(vRgP))); vec2 t = normalize(vec2(-nW.z, nW.x) + 1e-5); vec2 g = vec2(dot(vRgP.xz, t) / 3.4, vRgP.y / 3.0);
        vec2 f = fract(g), w = fwidth(g); float fade = clamp(1.6 - max(w.x, w.y) * 2.5, 0.0, 1.0) * step(abs(nW.y), 0.5);
        float win = step(0.22, f.x) * step(f.x, 0.78) * step(0.30, f.y) * step(f.y, 0.80);
        diffuseColor.rgb *= mix(1.0, mix(1.214, 0.45, win), fade); }`); };
  mat.customProgramCacheKey = () => 'ring-bld-c8';
  return mat;
}

function dataError(message) {
  const error = new Error(message);
  error.retryable = false;
  return error;
}

function abortError() {
  const error = new Error('Request aborted');
  error.name = 'AbortError';
  error.retryable = false;
  return error;
}

function disposeRoot(root) {
  const geometries = new Set(), materials = new Set();
  root.traverse(object => {
    if (object.geometry) geometries.add(object.geometry);
    for (const material of (Array.isArray(object.material) ? object.material : [object.material])) {
      if (material && material !== bldMat) materials.add(material);
    }
  });
  geometries.forEach(geometry => geometry.dispose());
  materials.forEach(material => material.dispose());
}

function validIndex(index) {
  if (!Array.isArray(index?.patches)) return false;
  return index.patches.every(p => p && typeof p.file === 'string' && p.file.length > 0 &&
    p.extent && [p.extent.x0, p.extent.x1, p.extent.z0, p.extent.z1].every(Number.isFinite) &&
    p.extent.x1 > p.extent.x0 && p.extent.z1 > p.extent.z0 &&
    Number.isFinite(p.R) && p.R > 0 &&
    (p.kind !== 'far' || (p.terrain && typeof p.terrain.file === 'string' &&
      Number.isInteger(p.terrain.n) && p.terrain.n > 1 && Number.isFinite(p.terrain.step) && p.terrain.step > 0)));
}

export function init(scene, context) {
  if (Q.get('ring') === '0') return null;
  window.__ringInitCalls = (window.__ringInitCalls || 0) + 1;
  const existing = ringInitByScene.get(scene);
  if (existing) { window.__ringInitDedupes = (window.__ringInitDedupes || 0) + 1; return existing; }
  window.__ringInitInstances = (window.__ringInitInstances || 0) + 1;
  const task = initOnce(scene, context);
  ringInitByScene.set(scene, task);
  return task;
}

async function initOnce(scene, { camera, base }) {
  const B = base + 'ring/', K = +(Q.get('ringr') || 1);
  const holes = window.__slHoles;
  const states = [];
  let index = null, indexStatus = 'idle', indexAttempts = 0, indexRetryAt = 0, ticking = false;
  const stats = window.__ringStats = { loaded: [], failed: [], bytes: 0, buildings: 0, initCalls: window.__ringInitCalls || 1, initInstances: window.__ringInitInstances || 1, indexStatus: 'idle', indexRequests: 0 };
  const hole = (kind, slot, E) => {
    const uniform = holes?.[kind];
    if (!uniform || slot < 0 || slot >= uniform.value.length) return;
    if (E) uniform.value[slot].set(E.x0, E.z0, E.x1, E.z1);
    else uniform.value[slot].set(0, 0, 0, 0);
  };
  const distanceTo = (E, c) => Math.hypot(
    Math.max(E.x0 - c.x, 0, c.x - E.x1),
    Math.max(E.z0 - c.z, 0, c.z - E.z1)
  );
  const backoff = attempts => Math.min(30000, 750 * (2 ** Math.min(attempts - 1, 5)));

  async function loadIndex() {
    if (indexStatus === 'loading' || indexStatus === 'loaded' || indexStatus === 'failed') return;
    indexStatus = stats.indexStatus = 'loading';
    stats.indexRequests = (stats.indexRequests || 0) + 1;
    try {
      const next = await fetchJSON(B + 'index.json');
      if (!validIndex(next)) throw dataError('Invalid village-ring index.json structure');
      let farSlot = 0, villSlot = 0;
      for (const p of next.patches) {
        const e = {
          p, status: 'idle', attempts: 0, retryAt: 0, controller: null,
          root: null, bytes: 0, nb: 0,
          farSlot: p.kind === 'far' ? farSlot++ : -1,
          villSlot: villSlot++
        };
        if (e.villSlot >= (holes?.vill?.value?.length || 0) ||
          (e.farSlot >= 0 && e.farSlot >= (holes?.far?.value?.length || 0))) {
          throw dataError('Village-ring patch count exceeds available backdrop hole slots');
        }
        states.push(e);
      }
      index = next;
      indexStatus = stats.indexStatus = 'loaded';
      stats.total = states.length;
      if (!states.length) clearInterval(timer);
    } catch (error) {
      if (error?.retryable === false) {
        indexStatus = stats.indexStatus = 'failed';
        stats.indexError = error.message;
        clearInterval(timer);
      } else {
        indexAttempts++;
        stats.indexAttempts = indexAttempts;
        indexStatus = 'retry_wait';
        indexRetryAt = Date.now() + backoff(indexAttempts);
        stats.indexError = error?.message || String(error);
      }
      console.error('ring: index', error);
    }
  }

  function unload(e) {
    hole('far', e.farSlot, null);
    hole('vill', e.villSlot, null);
    if (e.root) {
      scene.remove(e.root);
      disposeRoot(e.root);
    }
    stats.loaded = stats.loaded.filter(file => file !== e.p.file);
    stats.bytes = Math.max(0, stats.bytes - e.bytes);
    stats.buildings = Math.max(0, stats.buildings - e.nb);
    e.root = null; e.bytes = 0; e.nb = 0;
    e.status = 'idle'; e.attempts = 0; e.retryAt = 0; e.controller = null;
  }

  async function startLoad(e) {
    e.status = 'loading';
    e.controller = new AbortController();
    const signal = e.controller.signal;
    window.__cityBusy = (window.__cityBusy || 0) + 1;
    try {
      const result = await load(scene, B, e.p, signal);
      if (signal.aborted) { scene.remove(result.root); disposeRoot(result.root); e.status = 'idle'; e.attempts = 0; e.retryAt = 0; return; }
      e.root = result.root; e.bytes = result.bytes; e.nb = result.nb;
      e.status = 'loaded'; e.attempts = 0; e.retryAt = 0;
      if (e.farSlot >= 0) hole('far', e.farSlot, e.p.extent);
      hole('vill', e.villSlot, e.p.extent);
      stats.loaded.push(e.p.file); stats.bytes += e.bytes; stats.buildings += e.nb;
      stats.failed = stats.failed.filter(file => file !== e.p.file);
    } catch (error) {
      if (signal.aborted || error?.name === 'AbortError') {
        e.status = 'idle'; e.attempts = 0; e.retryAt = 0;
      } else if (error?.retryable === false) {
        e.status = 'failed';
        stats.failed.push(e.p.file);
        console.error('ring: permanent failure', e.p.file, error);
      } else {
        e.attempts++;
        e.status = 'retry_wait';
        e.retryAt = Date.now() + backoff(e.attempts);
        console.warn('ring: retry scheduled', e.p.file, e.attempts, error);
      }
    } finally {
      window.__cityBusy = Math.max(0, (window.__cityBusy || 1) - 1);
      e.controller = null;
    }
  }

  const tick = async () => {
    if (ticking) return;
    ticking = true;
    try {
      if (!index && indexStatus !== 'failed' && Date.now() >= indexRetryAt) await loadIndex();
      if (!index) return;
      const c = camera.position;
      for (const e of states) {
        const d = distanceTo(e.p.extent, c), loadRadius = e.p.R * K, unloadRadius = loadRadius * 1.35;
        if (e.status === 'loaded' && d > unloadRadius) { unload(e); continue; }
        if (e.status === 'loading' && d > unloadRadius) { e.controller?.abort(); continue; }
        if ((e.status === 'retry_wait' || e.status === 'failed') && d > unloadRadius) {
          e.status = 'idle'; e.attempts = 0; e.retryAt = 0;
          stats.failed = stats.failed.filter(file => file !== e.p.file);
        }
        if ((e.status === 'idle' || e.status === 'retry_wait') && d <= loadRadius && Date.now() >= e.retryAt) {
          void startLoad(e);
        }
      }
    } finally {
      ticking = false;
    }
  };

  const timer = setInterval(() => { void tick(); }, 300);
  void tick();
}

async function load(scene, B, p, signal) {
  const url = B + p.file;
  const txt = await fetchText(url, { signal });
  let d;
  try { d = JSON.parse(txt); } catch { throw dataError(`Invalid JSON in ring patch ${p.file}`); }
  if (!Array.isArray(d?.b) || !Array.isArray(d?.roads)) throw dataError(`Invalid ring patch structure: ${p.file}`);
  let bytes = txt.length;
  const E = p.extent, root = new THREE.Group(); root.name = 'ring-' + p.i + '-' + p.j;
  let hAt = null;
  try {
    if (p.kind === 'far') {
      const ab = await fetchArrayBuffer(B + p.terrain.file, { signal });
      const n = p.terrain.n, s = p.terrain.step;
      if (ab.byteLength !== n * n * Float32Array.BYTES_PER_ELEMENT) throw dataError(`Invalid ring terrain size: ${p.terrain.file}`);
      bytes += ab.byteLength;
      const H = new Float32Array(ab);
      hAt = (x, z) => { const j = Math.min(Math.max((x - E.x0) / s, 0), n - 1.001), i = Math.min(Math.max((z - E.z0) / s, 0), n - 1.001), j0 = j | 0, i0 = i | 0, a = j - j0, b = i - i0;
        return (H[i0 * n + j0] * (1 - a) + H[i0 * n + j0 + 1] * a) * (1 - b) + (H[(i0 + 1) * n + j0] * (1 - a) + H[(i0 + 1) * n + j0 + 1] * a) * b; };
      root.add(ground(d, H, n, s, E));
    }
    // roads: ribbons on the stored GLO-30 heights (+0.4 m on the own ground, +1.2 m over the coarser face mesh)
    { const acc = new Acc(), road = lin('#5c5c5d'), rail = lin('#4a4540'), lift = p.kind === 'far' ? 0.4 : 1.2;
      for (const rd of d.roads) { const w = rd.w / 2, col = rd.c === 'rail' ? rail : road, q = rd.p;
        if (!Array.isArray(q) || q.length < 6 || q.length % 3 !== 0 || !q.every(Number.isFinite) || !Number.isFinite(rd.w) || rd.w <= 0) throw dataError(`Invalid road geometry in ring patch ${p.file}`);
        for (let k = 0; k + 5 < q.length; k += 3) { const ax = q[k] + E.x0, az = q[k + 2] + E.z0, bx = q[k + 3] + E.x0, bz = q[k + 5] + E.z0, L = Math.hypot(bx - ax, bz - az); if (L < 0.3) continue;
          const nx = -(bz - az) / L * w, nz = (bx - ax) / L * w, ya = (hAt ? hAt(ax, az) : q[k + 1]) + lift, yb = (hAt ? hAt(bx, bz) : q[k + 4]) + lift;
          acc.quad([ax + nx, ya, az + nz], [bx + nx, yb, bz + nz], [bx - nx, yb, bz - nz], [ax - nx, ya, az - nz], col); } }
      if (acc.p.length) { const m = new THREE.Mesh(acc.geo(), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 }));
        m.name = 'ring-roads'; root.add(m); } }
    // buildings: extruded 3D-GloBFP footprints, plaster / brick palette + grey or tile roofs 【估 colours】
    { const acc = new Acc(), pal = ['#cfc8bb', '#d9d3c7', '#bdb6aa', '#c7bfb0', '#d4cdbd', '#b9a993'].map(lin), roofC = lin('#8f8a84'), tileC = lin('#5d6163'), skirt = p.kind === 'far' ? 2 : 4;
      d.b.forEach((building, k) => {
        if (!Array.isArray(building) || building.length !== 3) throw dataError(`Invalid building record in ring patch ${p.file}`);
        const [h, y, f] = building;
        if (!Number.isFinite(h) || !Number.isFinite(y) || !Array.isArray(f) || f.length < 6 || f.length % 2) throw dataError(`Invalid building footprint in ring patch ${p.file}`);
        const pts = []; for (let i = 0; i < f.length; i += 2) pts.push([f[i] + E.x0, f[i + 1] + E.z0]);
        const y0 = y - skirt, y1 = y + h, col = pal[(k * 7) % pal.length];
        let A2 = 0; for (let i = 0; i < pts.length; i++) { const a = pts[i], c = pts[(i + 1) % pts.length]; A2 += a[0] * c[1] - c[0] * a[1]; }
        for (let i = 0; i < pts.length; i++) { const a = pts[i], c = pts[(i + 1) % pts.length];
          if (A2 > 0) acc.quad([a[0], y0, a[1]], [a[0], y1, a[1]], [c[0], y1, c[1]], [c[0], y0, c[1]], col); else acc.quad([a[0], y0, a[1]], [c[0], y0, c[1]], [c[0], y1, c[1]], [a[0], y1, a[1]], col); }
        const tr = THREE.ShapeUtils.triangulateShape(pts.map(q => new THREE.Vector2(q[0], -q[1])), []), rc = h < 4.5 ? tileC : roofC;
        for (const [i0, i1, i2] of tr) acc.tri([pts[i0][0], y1, pts[i0][1]], [pts[i1][0], y1, pts[i1][1]], [pts[i2][0], y1, pts[i2][1]], rc);
      });
      if (acc.p.length) { const m = new THREE.Mesh(acc.geo(), buildingMat()); m.castShadow = m.receiveShadow = false; m.name = 'ring-bld'; root.add(m); } }
    root.traverse(o => { if (o.isMesh) { o.castShadow = false; o.receiveShadow = false; } });
    if (signal?.aborted) throw abortError();
    scene.add(root); window.__yhRegister?.(root);
    console.log('ring:', p.file, p.kind, 'buildings', d.b.length, 'roads', d.roads.length);
    return { root, bytes, nb: d.b.length };
  } catch (error) {
    disposeRoot(root);
    throw error;
  }
}

// DSM noise (trees, roofs, field edges in GLO-30) lit at full strength read as pale sun-facing blobs at 25 m: the shading
// normals keep 40 % of their tilt (the far backdrop it joins is a 100–400 m grid, i.e. smooth) 【估 0.4】
export function softNormals(g, k = 0.4) { const N = g.attributes.normal; for (let i = 0; i < N.count; i++) { const x = N.getX(i) * k, z = N.getZ(i) * k, y = Math.abs(N.getY(i)); const l = Math.hypot(x, y, z) || 1; N.setXYZ(i, x / l, y / l, z / l); } N.needsUpdate = true; }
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
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { const x = E.x0 + j * s, z = E.z0 + i * s, h = H[i * n + j]; P.push(x, h, z);
    const f = near(x, z); col.setRGB(f[0], f[1], f[2]);
    if (SG) { const ww = SG.w(x, z, h); if (ww > 0) { SG.at(x, z, sc); col.r += (sc[0] - col.r) * ww; col.g += (sc[1] - col.g) * ww; col.b += (sc[2] - col.b) * ww; } }   // city-10: S2 ground at 50 m
    const mt = Math.sin(x * 0.013 + z * 0.021) * 0.5 + 0.5; col.multiplyScalar(0.96 + 0.08 * mt);
    const hx = (H[i * n + Math.min(j + 1, n - 1)] - H[i * n + Math.max(j - 1, 0)]) / (2 * s), hz = (H[Math.min(i + 1, n - 1) * n + j] - H[Math.max(i - 1, 0) * n + j]) / (2 * s);
    col.multiplyScalar(1 - Math.min(0.10, Math.hypot(hx, hz) * 0.25)); Cc.push(col.r, col.g, col.b); }
  for (let i = 0; i < n - 1; i++) for (let j = 0; j < n - 1; j++) { const a = i * n + j, b = a + 1, c = a + n, dd = c + 1; I.push(a, c, b, b, c, dd); }
  const edge = (list) => { for (let k = 0; k < list.length - 1; k++) { const a = list[k], b = list[k + 1], va = P.length / 3; P.push(P[a * 3], P[a * 3 + 1] - 40, P[a * 3 + 2], P[b * 3], P[b * 3 + 1] - 40, P[b * 3 + 2]);
    Cc.push(Cc[a * 3], Cc[a * 3 + 1], Cc[a * 3 + 2], Cc[b * 3], Cc[b * 3 + 1], Cc[b * 3 + 2]); I.push(a, va, b, b, va, va + 1, a, b, va, b, va + 1, va); } };
  const R0 = [...Array(n).keys()]; edge(R0); edge(R0.map(j => (n - 1) * n + j)); edge(R0.map(i => i * n)); edge(R0.map(i => i * n + n - 1));
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(Cc, 3)); g.setIndex(I); g.computeVertexNormals(); softNormals(g); g.computeBoundingSphere();
  const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.97, side: THREE.DoubleSide })); m.name = 'ring-ground'; return m;
}
