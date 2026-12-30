// city-10 (v0.22) · 盐湖区 north of the salt-lake far grid (pipeline/ring/build_district.py, built in the workflows from the
// district + ring source packs): the district reaches lat 35.37 (OSM relation 3224226), the far grid stopped at lat 35.12,
// so everything north of the city was sky. Band level: GLO-30 (2″, 60 m grid) terrain with the S2 ground colour, OSM
// motorway–secondary + rail ribbons — loaded once after the first frames (0.66 + 0.27 MB), 2 draws. Near only (lmR, 3 km
// from the camera): 3D-GloBFP footprints of the block's south strip, 运城关公机场 aeroways (OSM, runway 08/26 3200 × 45 m)
// and the 舜帝陵 axis (sourced sizes in lm.json, the rest 【估】). ?district=0 off.
// city-11 (v0.23): + OSM minor roads (unclassified / residential) north of lat 35.13 in the ribbon draw, + 3D-GloBFP footprints
// north of lat 35.13 per far chunk, near only (bn/).
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { fetchJSONCached, loadGLBCached } from './core/json_cache.js';
import { createClusteredTreeGroup } from './modules/vegetation.js';
import { createSuburbRoadMaterial, attachSuburbBuildingShader, uSuburbNight } from './core/suburb_materials.js';
import { buildSuburbRoadGeometry } from './core/suburb_roads.js';
import { evaluateSuburbBuilding } from './core/bldg_sanitise.js';
import { ageMasonry } from './aging.js';
import { buildSuburbStreetscape } from './modules/suburb_streetscape.js';
import { buildSuburbTraffic } from './modules/suburb_traffic.js';
import { addLampPool } from './modules/lightpool.js';
const Q = new URLSearchParams(location.search);
const MAP_FIX = Q.get('mapfix') !== '0';
const SDL_GLB = Q.get('sdlglb') !== '0' && MAP_FIX;
const lin = (h) => new THREE.Color(h);
class Acc {
  constructor() { this.p = []; this.c = []; }
  tri(a, b, c, col) { for (const q of [a, b, c]) { this.p.push(q[0], q[1], q[2]); this.c.push(col.r, col.g, col.b); } }
  quad(a, b, c, d, col) { this.tri(a, b, c, col); this.tri(a, c, d, col); }
  box(cx, y0, cz, w, d, h, col, roof) {   // axis-aligned box (w along x, d along z) + optional hip-ish roof prism
    const x0 = cx - w / 2, x1 = cx + w / 2, z0 = cz - d / 2, z1 = cz + d / 2, y1 = y0 + h;
    this.quad([x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], col); this.quad([x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0], col);
    this.quad([x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], col); this.quad([x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1], col);
    if (!roof) { this.quad([x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0], col); return; }
    const o = roof.o ?? 1.2, rh = roof.h, rx0 = x0 - o, rx1 = x1 + o, rz0 = z0 - o, rz1 = z1 + o, ri = Math.min(w, d) / 2 + o, ry = y1 + rh, c = roof.c;
    const a = [rx0 + ri, ry, (rz0 + rz1) / 2], b = [rx1 - ri, ry, (rz0 + rz1) / 2];   // ridge along x (hip roof, 庑殿/歇山 envelope 【估】)
    this.quad([rx0, y1, rz1], [rx1, y1, rz1], b, a, c); this.quad([rx1, y1, rz0], [rx0, y1, rz0], a, b, c);
    this.tri([rx0, y1, rz0], [rx0, y1, rz1], a, c); this.tri([rx1, y1, rz1], [rx1, y1, rz0], b, c); }
  geo() { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3)); g.computeVertexNormals(); g.computeBoundingSphere(); return g; }
}

export async function init(scene, { camera, base }) {
  if (Q.get('district') === '0' || !window.__slFarOBC) return null;
  while ((window.__frames || 0) < 2) await new Promise(r => setTimeout(r, 200));
  const B = base + 'district/';
  window.__cityBusy = (window.__cityBusy || 0) + 1;
  let ix, H, nx, nz, S;
  const farMat = () => {
    const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1 }), obc = window.__slFarOBC;
    mat.onBeforeCompile = (sh, r) => {
      obc(sh, r);
      sh.uniforms.uRidge = { value: [new THREE.Vector4(), new THREE.Vector4()] };
      if (MAP_FIX) {
        sh.fragmentShader = sh.fragmentShader.replace(
          '#include <color_fragment>',
          `#include <color_fragment>
{
  vec2 dp = vHoleXZ;
  float fw = max(fwidth(dp.x), fwidth(dp.y));
  float fClose = 1.0 - smoothstep(0.6, 5.2, fw);
  float fMid = 1.0 - smoothstep(0.3, 2.2, fw);
  // 120 m Jin-nan patchwork farmland fields + dark ridge borders
  vec2 fId = floor(dp / 120.0);
  float fh = fract(sin(dot(fId, vec2(127.1, 311.7))) * 43758.5453);
  vec2 ff = abs(fract(dp / 120.0) - 0.5);
  float ridge = smoothstep(0.47, 0.50, max(ff.x, ff.y)) * fMid;
  vec3 fieldCol = fh < 0.33
    ? vec3(0.84, 0.90, 0.72)   // wheat / olive green
    : fh < 0.66
      ? vec3(0.95, 0.94, 0.80) // pale meadow
      : vec3(1.04, 0.96, 0.84); // warm loam
  // 18 m shrub/grass dapple + 2.5 m micro turf/gravel detail
  float nMed = 0.5 + 0.5 * sin(dp.x * 0.089 + sin(dp.y * 0.073) * 1.2) * cos(dp.y * 0.097 - dp.x * 0.061);
  float nFine = 0.5 + 0.5 * sin(dp.x * 0.43 + dp.y * 0.31) * cos(dp.x * 0.29 - dp.y * 0.51);
  vec3 dapple = mix(vec3(0.86, 0.90, 0.80), vec3(1.06, 1.03, 0.94), nMed);
  vec3 texMul = mix(vec3(1.0), fieldCol * dapple * (0.92 + 0.16 * nFine), fClose * 0.86);
  texMul *= 1.0 - ridge * 0.18;
  diffuseColor.rgb *= texMul;
}`
        );
      }
    };
    mat.userData.hooks = ['sldist'];
    if (MAP_FIX) mat.customProgramCacheKey = () => 'sldist-mf1';
    return mat;
  };
  const hAt = (x, z) => { const fj = Math.min(Math.max((x - ix.x0) / S, 0), nx - 1.001), fi = Math.min(Math.max((z - ix.z0) / S, 0), nz - 1.001), j = fj | 0, i = fi | 0, a = fj - j, b = fi - i;
    return (H[i * nx + j] * (1 - a) + H[i * nx + j + 1] * a) * (1 - b) + (H[(i + 1) * nx + j] * (1 - a) + H[(i + 1) * nx + j + 1] * a) * b; };
  try {
    ix = await fetchJSONCached(B + 'index.json');
    const H16 = new Int16Array(await (await fetch(B + ix.file)).arrayBuffer()); nx = ix.nx; nz = ix.nz; S = ix.step;
    H = new Float32Array(H16.length); for (let k = 0; k < H.length; k++) H[k] = H16[k] * ix.scale;
    window.__districtHeightAt = (x, z) => {
      if (x < ix.x0 || x > ix.x0 + (nx - 1) * S || z < ix.z0 || z > ix.z0 + (nz - 1) * S) return null;
      return hAt(x, z);
    };
    window.__yhTerrain?.notifyRegionReady?.('district:dem');
    const Hc = (i, j) => H[Math.min(Math.max(i, 0), nz - 1) * nx + Math.min(Math.max(j, 0), nx - 1)];
    const G = window.__slGround, P = window.__slPal, sc = [0, 0, 0], cc = new THREE.Color();
    // landmark chunks keep the full 60 m grid
    const lm = await fetchJSONCached(B + 'lm.json'); const hot = [[lm.sdl.x, lm.sdl.z]];
    for (const w of lm.airport) for (const q of w.p) hot.push([q[0], q[2]]);
    const col = new Float32Array(nx * nz * 3), nrm = new Float32Array(nx * nz * 3);
    for (let i = 0; i < nz; i++) for (let j = 0; j < nx; j++) { const k = i * nx + j, x = ix.x0 + j * S, z = ix.z0 + i * S, h = H[k];
      const gx = (Hc(i, j + 1) - Hc(i, j - 1)) / (2 * S), gz = (Hc(i + 1, j) - Hc(i - 1, j)) / (2 * S), L = Math.hypot(gx, 1, gz); nrm[k * 3] = -gx / L; nrm[k * 3 + 1] = 1 / L; nrm[k * 3 + 2] = -gz / L;
      cc.copy(P ? P.cFarm : lin('#4a5838')); if (G) { G.at(x, z, sc); cc.setRGB(sc[0], sc[1], sc[2]); }
      if (MAP_FIX) {
        const px = Math.floor(x / 220), pz = Math.floor(z / 220);
        const q1 = (Math.sin(px * 1.9 + pz * 2.7) * 0.5 + 0.5) - 0.5;
        const q2 = (Math.sin(x * 0.014 + z * 0.011) * Math.cos(x * 0.009 - z * 0.017));
        const tint = 1.0 + q1 * 0.11 + q2 * 0.07;
        cc.multiplyScalar(tint);
        if (q1 > 0.12) cc.lerp(lin('#556542'), 0.16);
      }
      cc.multiplyScalar(1 - Math.min(0.12, Math.hypot(gx, gz) * 0.3)); col[k * 3] = cc.r; col[k * 3 + 1] = cc.g; col[k * 3 + 2] = cc.b; }
    const Pp = [], C = [], N = [], I = []; let nv = 0;
    const vert = (i, j, dy) => { const k = i * nx + j; Pp.push(ix.x0 + j * S, H[k] + dy, ix.z0 + i * S); C.push(col[k * 3], col[k * 3 + 1], col[k * 3 + 2]); N.push(nrm[k * 3], nrm[k * 3 + 1], nrm[k * 3 + 2]); return nv++; };
    const CN = ix.chunk;
    for (let i0 = 0; i0 < nz - 1; i0 += CN) for (let j0 = 0; j0 < nx - 1; j0 += CN) {
      const i1 = Math.min(i0 + CN, nz - 1), j1 = Math.min(j0 + CN, nx - 1); let lo = 1e9, hi = -1e9;
      for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) { const h = H[i * nx + j]; if (h < lo) lo = h; if (h > hi) hi = h; }
      const cx0 = ix.x0 + j0 * S, cz0 = ix.z0 + i0 * S, cx1 = ix.x0 + j1 * S, cz1 = ix.z0 + i1 * S, isHot = hot.some(([x, z]) => x >= cx0 - 200 && x <= cx1 + 200 && z >= cz0 - 200 && z <= cz1 + 200);
      const st = isHot || hi - lo > 100 ? 1 : hi - lo > 30 ? 2 : 4, Ii = [], Jj = [];
      for (let i = i0; i < i1; i += st) Ii.push(i); Ii.push(i1); for (let j = j0; j < j1; j += st) Jj.push(j); Jj.push(j1);
      const W = Jj.length, b0 = nv; for (const i of Ii) for (const j of Jj) vert(i, j, 0);
      for (let a = 0; a < Ii.length - 1; a++) for (let c = 0; c < W - 1; c++) { const p = b0 + a * W + c, q = p + 1, r = p + W, t = r + 1; I.push(p, r, q, q, r, t); }
      const skirt = (list) => { for (let m = 0; m < list.length - 1; m++) { const [i, j] = list[m], [i2, j2] = list[m + 1]; const a0 = vert(i, j, 0), c0 = vert(i2, j2, 0), a1 = vert(i, j, -40), c1 = vert(i2, j2, -40); I.push(a0, a1, c0, c0, a1, c1, a0, c0, a1, c0, c1, a1); } };
      skirt(Jj.map(j => [Ii[0], j])); skirt(Jj.map(j => [Ii[Ii.length - 1], j])); skirt(Ii.map(i => [i, Jj[0]])); skirt(Ii.map(i => [i, Jj[W - 1]])); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(Pp, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setIndex(I); g.computeBoundingSphere();
    const tm = new THREE.Mesh(g, farMat()); tm.name = 'dist-ground'; tm.castShadow = tm.receiveShadow = false; tm.layers.enable(6); if (MAP_FIX) tm.userData.noAO = true; scene.add(tm); window.__yhRegister?.(tm);
    // roads / rail: ribbons with markings + embankment skirts over the block heights
    { const rd = await fetchJSONCached(B + 'roads.json');
      const roadGeo = MAP_FIX
        ? buildSuburbRoadGeometry(rd.roads, { heightAt: hAt, lift: 0.55, skirtDepth: 1.8, pointStride: 2 })
        : (() => {
            const acc = new Acc(), road = lin('#5c5c5d'), rail = lin('#4a4540'), minor = lin('#77746e');
            for (const r of rd.roads) { const q = r.p, w = r.w / 2, c = r.c === 'rail' ? rail : ['unclassified', 'residential', 'living_street', 'tertiary_link'].includes(r.c) ? minor : road;
              for (let k = 0; k + 3 < q.length; k += 2) { const ax = q[k], az = q[k + 1], bx = q[k + 2], bz = q[k + 3], L = Math.hypot(bx - ax, bz - az); if (L < 0.5) continue;
                const nx_ = -(bz - az) / L * w, nz_ = (bx - ax) / L * w, ya = hAt(ax, az) + 0.8, yb = hAt(bx, bz) + 0.8;
                acc.quad([ax + nx_, ya, az + nz_], [bx + nx_, yb, bz + nz_], [bx - nx_, yb, bz - nz_], [ax - nx_, ya, az - nz_], c); } }
            return acc.geo();
          })();
      const m = new THREE.Mesh(roadGeo, MAP_FIX ? createSuburbRoadMaterial({ cacheKey: 'suburb-road-dist-v2' }) : new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 }));
      m.name = 'dist-roads'; m.castShadow = m.receiveShadow = false; scene.add(m); window.__yhRegister?.(m);
      if (MAP_FIX) {
        const focusPts = [[-6167.9, -12155.7, 135], [-1219.0, -9369.0, 95], [4148.0, -11333.0, 98]];
        const inFocus = (x, z) => focusPts.some(([fx, fz]) => Math.hypot(x - fx, z - fz) < 4200);
        const inExcl = (x, z) => focusPts.some(([fx, fz, fr]) => Math.hypot(x - fx, z - fz) < fr);
        const tPts = [], tracks = [];
        let ds = 7717;
        const drnd = () => ((ds = (ds * 16807) % 2147483647) / 2147483647);
        for (const r of rd.roads) {
          if (!['motorway', 'trunk', 'primary', 'secondary', 'tertiary'].includes(r.c)) continue;
          const q = r.p;
          if (!q || q.length < 4) continue;
          let rLen = 0;
          const segs = [];
          for (let k = 0; k + 3 < q.length; k += 2) {
            const ax = q[k], az = q[k + 1], bx = q[k + 2], bz = q[k + 3], L = Math.hypot(bx - ax, bz - az);
            if (L < 2) continue;
            segs.push([ax, az, bx, bz, L, rLen]);
            rLen += L;
          }
          if (['primary', 'secondary', 'motorway', 'trunk'].includes(r.c) && rLen > 420 && q[1] > -16000 && tracks.length < 24) {
            tracks.push({ segs, len: rLen, w: r.w || 12 });
          }
          if (tPts.length >= 280) continue;
          const off = (r.w || 10) * 0.5 + 5.5;
          for (const [ax, az, bx, bz, L] of segs) {
            if (!inFocus((ax + bx) * 0.5, (az + bz) * 0.5)) continue;
            const nx_ = -(bz - az) / L, nz_ = (bx - ax) / L;
            for (let d = 18; d < L && tPts.length < 280; d += 36 + drnd() * 18) {
              const s = drnd() < 0.5 ? -1 : 1;
              const wx = ax + ((bx - ax) * d) / L + nx_ * s * off;
              const wz = az + ((bz - az) * d) / L + nz_ * s * off;
              if (inExcl(wx, wz)) continue;
              tPts.push([wx, hAt(wx, wz), wz, 0.85 + drnd() * 0.65]);
            }
          }
        }
        if (tPts.length) {
          const tGrp = createClusteredTreeGroup(
            tPts.map(([wx, wy, wz, sc]) => [wx, wy - 0.15, wz, sc * 1.35]),
            { name: 'dist-road-trees', seed: 7717, noAO: true, receiveShadow: false }
          );
          if (tGrp) { scene.add(tGrp); window.__yhRegister?.(tGrp); }
        }
        const normDistRoads = rd.roads
          .filter((r) => ['trunk', 'primary', 'secondary', 'tertiary'].includes(r.c) && Array.isArray(r.p) && r.p.length >= 4)
          .map((r) => {
            const p = [];
            for (let k = 0; k + 1 < r.p.length; k += 2) p.push([r.p[k], r.p[k + 1]]);
            return { c: r.c, w: r.w || 10, p };
          })
          .filter((r) => r.p.some(([px, pz]) => inFocus(px, pz)));
        const snapPortal = (tx0, tz0, label, style = 'blue', minR = 160, maxR = 620) => {
          let best = null, bd = 1e9;
          for (const r of normDistRoads) {
            for (let k = 0; k + 1 < r.p.length; k++) {
              const [ax, az] = r.p[k], [bx, bz] = r.p[k + 1];
              const L = Math.hypot(bx - ax, bz - az);
              if (L < 30) continue;
              const mx = (ax + bx) * 0.5, mz = (az + bz) * 0.5;
              const d = Math.hypot(mx - tx0, mz - tz0);
              if (d < minR || d > maxR || inExcl(mx, mz)) continue;
              if (d < bd) {
                bd = d;
                best = { label, style, x: mx, z: mz, yaw: Math.atan2(bx - ax, bz - az), span: Math.max(12, (r.w || 10) + 4.2) };
              }
            }
          }
          return best;
        };
        const distPortals = [
          snapPortal(-6167.9, -12155.7, '运城学院 · 大学城', 'blue', 165, 900),
          snapPortal(-1219.0, -9369.0, '运城北站片区', 'blue', 120, 900),
          snapPortal(4148.0, -11333.0, '运城空港新区', 'blue', 140, 950),
          snapPortal(lm.sdl.x, lm.sdl.z + 520, '舜帝陵景区', 'heritage', 80, 1200),
        ].filter(Boolean);
        const distSS = buildSuburbStreetscape({
          roads: normDistRoads,
          heightAt: (wx, wz) => hAt(wx, wz) + 0.8,
          excludeFn: inExcl,
          name: 'dist-streetscape',
          maxLamps: 120,
          maxWalls: 96,
          maxSigns: 64,
          portals: distPortals,
          lampPools: true,
          seed: 8511,
        });
        if (distSS) { scene.add(distSS); window.__yhRegister?.(distSS); }
        if (tracks.length) {
          const dt = buildSuburbTraffic({ tracks, count: 72, heightAt: hAt, lift: 0.82, name: 'dist-traffic', seed: 8711 });
          if (dt) {
            scene.add(dt.group);
            window.__yhRegister?.(dt.group);
            setInterval(() => { if (camera.position.z < -3000) dt.update(0.05); }, 50);
          }
        }
      } }
    console.log('district: north block', nx + '×' + nz, 'verts', nv, 'tris', I.length / 3);
    // near-only: footprints + landmarks, when the camera comes within lmR of the block's south strip / a landmark
    const near = { b: 0, a: 0, s: 0 }, R = ix.lmR || 3000;
    const tick = async () => { const c = camera.position;
      if (!near.b && c.z < ix.z0 + (nz - 1) * S + R && c.z > ix.z0 + (nz - 1) * S - 2000 - R && c.x > ix.x0 - R && c.x < ix.x0 + (nx - 1) * S + R) { near.b = 1; loadB(); }
      if (!near.s && Math.hypot(c.x - lm.sdl.x, c.z - lm.sdl.z) < R) { near.s = 1; sdl(lm.sdl); }
      if (!near.a) { const p = lm.airport.find(w => w.k === 'runway')?.p; if (p && Math.hypot(c.x - (p[0][0] + p[p.length - 1][0]) / 2, c.z - (p[0][2] + p[p.length - 1][2]) / 2) < R + 1600) { near.a = 1; airport(lm.airport); } } };
    window.__yhEnsureShundi = () => { if (!near.s) { near.s = 1; sdl(lm.sdl); } };
    // city-11 (v0.23): 3D-GloBFP north of lat 35.13 (182 k footprints in 117 far-chunk files, 4.8 MB in all), near only: a chunk
    // loads when the camera is within lmR of its 3.2 km rect and is dropped beyond lmR + 2 km (one draw per loaded chunk,
    // walls + fan roofs, no shadows). The south strip (lat < 35.13) stays bld.json from the ring pack.
    const BN = new Map(), CHB = ix.bnChunk || 3200, Rn = R, Rd = R + 2000, pal = ['#cfc8bb', '#d9d3c7', '#bdb6aa', '#c7bfb0', '#d4cdbd', '#b9a993'].map(lin), roofC = lin('#8f8a84'), tileC = lin('#5d6163');
    const clearZones = MAP_FIX ? [
      [-6167.9, -12155.7, 135], // college campus
      [-1219.0, -9369.0, 95],   // northstation
      [4148.0, -11333.0, 98],   // airport
    ] : [];
    const inShundiAxis = (cx, cz) => MAP_FIX && lm?.sdl
      && Math.abs(cx - lm.sdl.x) <= 78
      && cz >= lm.sdl.z - 205
      && cz <= lm.sdl.z + 240;
    const inClearZone = (cx, cz) => inShundiAxis(cx, cz) || clearZones.some(([zx, zz, zr]) => Math.hypot(cx - zx, cz - zz) < zr);
    if (MAP_FIX && lm?.sdl) {
      window.__yhTerrain?.registerPad?.('shundi_axis', (px, pz) => {
        if (Math.abs(px - lm.sdl.x) <= 8 && pz >= lm.sdl.z + 82 && pz <= lm.sdl.z + 1000) return hAt(px, pz) + 0.56;
        return null;
      });
      window.__yhTerrain?.notifyRegionReady?.('shundi_axis');
    }
    let distBldMat = null;
    if (MAP_FIX) {
      distBldMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.88, side: THREE.DoubleSide });
      attachSuburbBuildingShader(distBldMat, { hookKey: 'dist-bld-mf1', bayW: 3.6, floorH: 3.1, roofScale: 18.0 });
      distBldMat.userData.hookKey = 'dist-bld-mf1';
    }
    const rectD = (c, j, i) => { const x0 = ix.x0 + j * CHB, z0 = ix.z0 + i * CHB; return Math.hypot(Math.max(x0 - c.x, 0, c.x - x0 - CHB), Math.max(z0 - c.z, 0, c.z - z0 - CHB)); };
    async function loadN(j, i, key, ent) { window.__cityBusy++; try {
      const resp = await fetch(B + 'bn/' + key + '.bin');
      if (!resp.ok) return;
      const ab = await resp.arrayBuffer();
      if (!ab || ab.byteLength < 6 || (ab.byteLength % 2) !== 0) return;
      const a = new Int16Array(ab), ox = ix.x0 + (j + 0.5) * CHB, oz = ix.z0 + (i + 0.5) * CHB, acc = new Acc(), bnTreePts = []; let k = 0, nb = 0;
      while (k + 3 <= a.length) {
        const n = a[k];
        if (n < 3 || n > 500 || k + 3 + 2 * n > a.length) break;
        const h = a[k + 1] * 0.1, y = a[k + 2] * 0.1, pts = []; k += 3; for (let q = 0; q < n; q++, k += 2) pts.push([ox + a[k] * 0.1, oz + a[k + 1] * 0.1]);
        let sx = 0, sz = 0; for (let q = 0; q < n; q++) { sx += pts[q][0]; sz += pts[q][1]; }
        const bCx = sx / n, bCz = sz / n;
        if (clearZones.length && inClearZone(bCx, bCz)) continue;
        let A2 = 0;
        for (let q = 0; q < n; q++) { const p0 = pts[q], p1 = pts[(q + 1) % n]; A2 += p0[0] * p1[1] - p1[0] * p0[1]; }
        let effH = h;
        if (MAP_FIX) {
          const san = evaluateSuburbBuilding(pts, h);
          const sSt = window.__suburbSanitiseStats || (window.__suburbSanitiseStats = { hidden: 0, capped: 0 });
          if (san.action === 'hide') { sSt.hidden++; continue; }
          if (san.action === 'cap') { sSt.capped++; effH = san.h; }
        }
        if (MAP_FIX && bnTreePts.length < 36 && nb % 24 === 0) {
          const ang = (nb * 2.399) % (Math.PI * 2), dist = 9.0 + (nb % 4);
          const tx = bCx + Math.cos(ang) * dist, tz = bCz + Math.sin(ang) * dist;
          if (!inClearZone(tx, tz)) bnTreePts.push([tx, hAt(tx, tz) - 0.15, tz, 0.9 + (nb % 3) * 0.18]);
        }
        const y0 = y - 3, y1 = y + Math.max(effH, 2.5), cl = pal[(nb++ * 7) % pal.length];
        for (let q = 0; q < n; q++) { const p0 = pts[q], p1 = pts[(q + 1) % n]; if (A2 > 0) acc.quad([p0[0], y0, p0[1]], [p0[0], y1, p0[1]], [p1[0], y1, p1[1]], [p1[0], y0, p1[1]], cl); else acc.quad([p0[0], y0, p0[1]], [p1[0], y0, p1[1]], [p1[0], y1, p1[1]], [p0[0], y1, p0[1]], cl); }
        const rc = h < 4.5 ? tileC : roofC; for (let q = 1; q + 1 < n; q++) acc.tri([pts[0][0], y1, pts[0][1]], [pts[q][0], y1, pts[q][1]], [pts[q + 1][0], y1, pts[q + 1][1]], rc); }
      const e = ent; if (e.gone || BN.get(key) !== e || !acc.p.length) return;
      const m = new THREE.Mesh(acc.geo(), distBldMat || new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, side: THREE.DoubleSide })); m.name = 'dist-bn'; m.castShadow = m.receiveShadow = false; if (MAP_FIX) m.userData.noAO = true; scene.add(m); window.__yhRegister?.(m); e.m = m;
      if (MAP_FIX && bnTreePts.length) {
        const bt = createClusteredTreeGroup(bnTreePts, { name: 'dist-bn-trees', seed: (j * 73 + i * 31) & 65535, noAO: true, receiveShadow: false });
        if (bt) { scene.add(bt); window.__yhRegister?.(bt); e.trees = bt; }
      }
      console.log('district: north footprints', key, nb); } catch (err) { console.warn('district bn', key, err); } finally { window.__cityBusy--; } }
    const tickN = () => {
      const c = camera.position;
      let started = 0;
      const maxPerTick = Q.get('mapfix') === '0' ? Infinity : 1;
      for (const [j, i] of ix.bn || []) {
        const key = j + '_' + i, d = rectD(c, j, i), e = BN.get(key);
        if (!e && d < Rn) {
          if (started >= maxPerTick) continue;
          started++;
          const ent = {}; BN.set(key, ent); loadN(j, i, key, ent);
        } else if (e && d > Rd) {
          e.gone = 1;
          if (e.m) { scene.remove(e.m); e.m.geometry.dispose(); if (e.m.material && e.m.material !== distBldMat) e.m.material.dispose(); }
          if (e.trees) { scene.remove(e.trees); }
          BN.delete(key);
        }
      }
      window.__districtStats && (window.__districtStats.bn = [...BN.values()].filter(e => e.m).length);
    };
    tick(); tickN(); setInterval(() => { tick(); tickN(); }, 400);
    async function loadB() { window.__cityBusy++; try { const d = await fetchJSONCached(B + 'bld.json'), acc = new Acc(), pal = ['#cfc8bb', '#d9d3c7', '#bdb6aa', '#c7bfb0', '#d4cdbd', '#b9a993'].map(lin), roofC = lin('#8f8a84'), tileC = lin('#5d6163');
      d.b.forEach(([h, y, f], k) => { const pts = []; for (let i = 0; i < f.length; i += 2) pts.push([f[i], f[i + 1]]);
        if (clearZones.length && pts.length) {
          let sx = 0, sz = 0; for (let i = 0; i < pts.length; i++) { sx += pts[i][0]; sz += pts[i][1]; }
          if (inClearZone(sx / pts.length, sz / pts.length)) return;
        }
        let effH = h;
        if (MAP_FIX) {
          const san = evaluateSuburbBuilding(pts, h);
          const sSt = window.__suburbSanitiseStats || (window.__suburbSanitiseStats = { hidden: 0, capped: 0 });
          if (san.action === 'hide') { sSt.hidden++; return; }
          if (san.action === 'cap') { sSt.capped++; effH = san.h; }
        }
        const y0 = y - 3, y1 = y + effH, cl = pal[(k * 7) % pal.length];
        let A2 = 0; for (let i = 0; i < pts.length; i++) { const a = pts[i], c = pts[(i + 1) % pts.length]; A2 += a[0] * c[1] - c[0] * a[1]; }
        for (let i = 0; i < pts.length; i++) { const a = pts[i], c = pts[(i + 1) % pts.length]; if (A2 > 0) acc.quad([a[0], y0, a[1]], [a[0], y1, a[1]], [c[0], y1, c[1]], [c[0], y0, c[1]], cl); else acc.quad([a[0], y0, a[1]], [c[0], y0, c[1]], [c[0], y1, c[1]], [a[0], y1, a[1]], cl); }
        const tr = THREE.ShapeUtils.triangulateShape(pts.map(q => new THREE.Vector2(q[0], -q[1])), []), rc = h < 4.5 ? tileC : roofC;
        for (const [i0, i1, i2] of tr) acc.tri([pts[i0][0], y1, pts[i0][1]], [pts[i1][0], y1, pts[i1][1]], [pts[i2][0], y1, pts[i2][1]], rc); });
      if (acc.p.length) { const m = new THREE.Mesh(acc.geo(), distBldMat || new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, side: THREE.DoubleSide })); m.name = 'dist-bld'; m.castShadow = m.receiveShadow = false; if (MAP_FIX) m.userData.noAO = true; scene.add(m); window.__yhRegister?.(m); }
      console.log('district: footprints', d.b.length); } catch (e) { console.warn('district bld', e); } finally { window.__cityBusy--; } }
    // 运城关公机场: runway / taxiway ribbons and the apron on the OSM ways (heights = GLO-30 + bias, +0.9 m; the city tiles' ground
    // under the south half is the same DEM) 【估 taxiway 23 m, apron lift】; terminals are 3D-GloBFP buildings in the city tiles
    function airport(ws) { const acc = new Acc(), conc = lin('#9d9b96'), asph = lin('#56575a'), mark = lin('#e8e6df');
      for (const w of ws) { const p = w.p; if (w.k === 'runway' || w.k === 'taxiway') { const hw = (w.w || (w.k === 'runway' ? 45 : 23)) / 2, c = w.k === 'runway' ? conc : asph, lift = w.k === 'runway' ? 1.0 : 0.95;
          for (let k = 0; k + 1 < p.length; k++) { const [ax, ay, az] = p[k], [bx, by, bz] = p[k + 1], L = Math.hypot(bx - ax, bz - az); if (L < 0.5) continue; const ux = (bx - ax) / L, uz = (bz - az) / L, nx_ = -uz * hw, nz_ = ux * hw;
            acc.quad([ax + nx_, ay + lift, az + nz_], [bx + nx_, by + lift, bz + nz_], [bx - nx_, by + lift, bz - nz_], [ax - nx_, ay + lift, az - nz_], c);
            if (w.k === 'runway') { const cw = 0.45; for (let s = 0; s < L; s += 50) { const e = Math.min(s + 30, L); acc.quad([ax + ux * s - uz * cw, ay + lift + 0.05, az + uz * s + ux * cw], [ax + ux * e - uz * cw, ay + lift + 0.05, az + uz * e + ux * cw], [ax + ux * e + uz * cw, ay + lift + 0.05, az + uz * e - ux * cw], [ax + ux * s + uz * cw, ay + lift + 0.05, az + uz * s - ux * cw], mark); } } } }
        else if (w.k === 'apron' && p.length > 3) { const pts = p.slice(0, -1), tr = THREE.ShapeUtils.triangulateShape(pts.map(q => new THREE.Vector2(q[0], -q[2])), []);
          for (const [i0, i1, i2] of tr) acc.tri([pts[i0][0], pts[i0][1] + 0.9, pts[i0][2]], [pts[i1][0], pts[i1][1] + 0.9, pts[i1][2]], [pts[i2][0], pts[i2][1] + 0.9, pts[i2][2]], conc); } }
      const m = new THREE.Mesh(acc.geo(), MAP_FIX ? createSuburbRoadMaterial({ roughness: 0.85, polygonOffsetFactor: -3, polygonOffsetUnits: -6, cacheKey: 'suburb-road-airport-v1' }) : new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -6 }));
      m.name = 'dist-airport'; m.castShadow = false; m.receiveShadow = true; scene.add(m); window.__yhRegister?.(m); console.log('district: airport ways', ws.length); }
    // 舜帝陵 axis, south → north (坐北朝南). Sourced: 陵冢 13.3 m square × 2.9 m; 皇城 49 × 112 m, walls 6.9 m, ~30 m north of the
    // 陵; 正殿 five bays, double-eave hip-and-gable. 【估】: every other size / spacing, 神道 width, 山门 two storeys, platform heights.
    function sdl(L) { const acc = new Acc(), brick = lin('#8a8277'), wall = lin('#93463a'), grey = lin('#6b6a66'), glaze = lin('#4f5d55'), stone = lin('#b9b3a7'), mound = lin('#5f6a4a'), pave = lin('#a8a296');
      const x = L.x, z0 = L.z, y = (zz) => hAt(x, zz);
      acc.box(x, y(z0) - 0.5, z0, 13.3, 13.3, 3.4, brick);                                     // 陵冢 13.3 m square, 2.9 m above grade
      acc.box(x, y(z0) + 2.9, z0, 12.6, 12.6, 0.6, mound);                                     // planted top
      if (!SDL_GLB) {
        acc.box(x, y(z0 - 20) - 0.3, z0 + 20, 12, 8, 6.5, wall, { h: 3.2, c: grey });            // 享厅 three bays 【估 12 × 8 m】 (south of the 陵)
        acc.box(x, y(z0 + 45) - 0.3, z0 + 45, 20, 10, 7.5, wall, { h: 3.8, c: grey });           // 过殿 five bays 【估】
      }
      if (!SDL_GLB) acc.box(x, y(z0 + 75) - 0.5, z0 + 75, 22, 11, 10, wall, { h: 4.5, c: glaze });           // 山门 two storeys 【估】
      if (!SDL_GLB) {
        acc.box(x - 28, y(z0) - 0.3, z0 + 2, 9, 7, 5.5, wall, { h: 2.8, c: grey }); acc.box(x + 28, y(z0) - 0.3, z0 + 2, 9, 7, 5.5, wall, { h: 2.8, c: grey });   // 关公祠 / 敤首祠 【估】
      }
      const zc = z0 - 6.65 - 30 - 56, yc = y(zc);                                                // 皇城: south wall ~30 m north of the 陵, 112 m N–S
      acc.box(x, yc - 1, zc + 55.75, 49, 0.8, 7.9, wall); acc.box(x, yc - 1, zc - 55.75, 49, 0.8, 7.9, wall);   // walls 6.9 m (+1 m footing)
      acc.box(x - 24.1, yc - 1, zc, 0.8, 112, 7.9, wall); acc.box(x + 24.1, yc - 1, zc, 0.8, 112, 7.9, wall);
      acc.box(x, yc + 6.9, zc + 55.75, 14, 4.2, 2.0, wall, { h: 2.4, c: glaze, o: 0.7 });        // gate-tower cap over the three south arches 【估】
      if (!SDL_GLB) {
        acc.box(x, yc - 0.3, zc + 38, 10, 8, 5, wall, { h: 3, c: grey });                         // 戏台 【估】
        acc.box(x, yc - 0.3, zc + 22, 14, 8, 5.5, wall, { h: 2.5, c: grey });                     // 卷棚 【估】
      }
      if (!SDL_GLB) acc.box(x, yc + 0.3, zc + 8, 16, 10, 6.5, wall, { h: 3.5, c: glaze });                    // 献殿 【估】
      if (!SDL_GLB) {
        acc.box(x, yc + 1.0, zc - 14, 26, 18, 1.2, stone);                                       // 正殿 platform 【估】
        acc.box(x, yc + 2.2, zc - 14, 21, 15, 7.5, wall, { h: 2.2, c: glaze, o: 2.4 });          // 正殿 lower eave (五间, 重檐歇山) 【估 21 × 15 m】
        acc.box(x, yc + 11.9, zc - 14, 17, 11, 2.2, wall, { h: 4.6, c: glaze });                  // upper eave
      }
      if (!SDL_GLB) acc.box(x, yc - 0.3, zc - 42, 13, 8, 6, wall, { h: 3, c: grey });                         // 寝宫 三楹 【估】
      if (!SDL_GLB) {
        acc.box(x - 17, yc - 0.3, zc + 30, 5.5, 5.5, 8, wall, { h: 2.6, c: grey }); acc.box(x + 17, yc - 0.3, zc + 30, 5.5, 5.5, 8, wall, { h: 2.6, c: grey });   // 钟 / 鼓楼 【估】
      }
      if (!SDL_GLB) {
        for (const sx of [-1, 1]) acc.box(x + sx * 19, yc - 0.3, zc - 2, 6, 60, 4.5, wall, { h: 2, c: grey });   // 东西廊房 【估】
      }
      const zs = z0 + 1000; for (let zz = z0 + 85; zz < zs; zz += 40) acc.box(x, y(zz + 20) + 0.15, zz + 20, 10, 40.5, 0.4, pave);   // 神道 ~1000 m 【估 10 m wide】
      if (MAP_FIX) {
        // Ceremonial stone plaza between imperial south gate and burial mound + symmetric green beds
        const pMidZ = (z0 - 10 + (zc + 56)) * 0.5;
        const pLen = Math.max(12, Math.abs(z0 - 10 - (zc + 56)) + 16);
        acc.box(x, y(pMidZ) - 0.35, pMidZ, 38, pLen, 0.65, pave);
        for (const sd of [-1, 1]) {
          acc.box(x + sd * 14.5, y(pMidZ) + 0.25, pMidZ, 5.2, Math.max(10, pLen - 8), 0.35, brick);
          acc.box(x + sd * 14.5, y(pMidZ) + 0.52, pMidZ, 4.4, Math.max(9, pLen - 9), 0.20, mound);
        }
      }
      const sdlMat = MAP_FIX ? ageMasonry(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85 }), { kind: 'stone' }) : new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85 });
      const m = new THREE.Mesh(acc.geo(), sdlMat); m.name = 'dist-sdl'; m.castShadow = true; m.receiveShadow = true; scene.add(m); window.__yhRegister?.(m);
      if (MAP_FIX) {
        const sdlPts = [];
        for (let zz = z0 + 95; zz <= z0 + 545; zz += 28) {
          sdlPts.push([x - 8.5, y(zz) - 0.15, zz, 1.25]);
          sdlPts.push([x + 8.5, y(zz) - 0.15, zz, 1.25]);
        }
        // Millennium cypress & pine groves surrounding east, west, and north sides of imperial courtyard
        let ts = 3109;
        const trnd = () => ((ts = (ts * 16807) % 2147483647) / 2147483647);
        for (const sd of [-1, 1]) {
          for (let row = 0; row < 4; row++) {
            const tx0 = x + sd * (32 + row * 12.5);
            for (let zz = zc - 66; zz <= z0 + 96; zz += 12) {
              const jx = tx0 + (trnd() - 0.5) * 4.8;
              const jz = zz + (trnd() - 0.5) * 4.8;
              if (Math.abs(jx - (x + sd * 28)) < 8.5 && Math.abs(jz - (z0 + 2)) < 7.5) continue;
              sdlPts.push([jx, hAt(jx, jz) - 0.15, jz, 1.45 + trnd() * 0.65]);
            }
          }
        }
        // North backing shelterbelt behind imperial courtyard
        for (let row = 0; row < 3; row++) {
          const rz = zc - 66 - row * 13;
          for (let tx = x - 76; tx <= x + 76; tx += 12) {
            const jx = tx + (trnd() - 0.5) * 4.2;
            const jz = rz + (trnd() - 0.5) * 4.2;
            sdlPts.push([jx, hAt(jx, jz) - 0.15, jz, 1.50 + trnd() * 0.65]);
          }
        }
        // Ceremonial ancient cypresses framing burial mound & south gate plaza
        for (const sd of [-1, 1]) {
          for (const zz of [z0 - 12, z0 + 14, z0 + 34, zc + 64]) {
            const jx = x + sd * 21;
            sdlPts.push([jx, hAt(jx, zz) - 0.15, zz, 1.65 + trnd() * 0.25]);
          }
        }
        // Farmland windbreak belt east of arterial corridor
        for (const wx0 of [x + 126, x + 142]) {
          for (let zz = zc - 50; zz <= z0 + 380; zz += 22) {
            const wx = wx0 + (trnd() - 0.5) * 5.0;
            const wz = zz + (trnd() - 0.5) * 5.0;
            sdlPts.push([wx, hAt(wx, wz) - 0.15, wz, 1.25 + trnd() * 0.42]);
          }
        }
        window.__shundiGardenTrees = sdlPts.length;
        const sdlTrees = createClusteredTreeGroup(sdlPts, { name: 'dist-sdl-trees', seed: 8733, noAO: true, receiveShadow: false });
        if (sdlTrees) { scene.add(sdlTrees); window.__yhRegister?.(sdlTrees); }

        const shundiRoot = new THREE.Group();
        shundiRoot.name = 'dist-sdl-root';
        scene.add(shundiRoot);
        const detail = new THREE.Group();
        detail.name = 'dist-sdl-detail';
        const marbleMat = new THREE.MeshStandardMaterial({ color: 0xd8d3c8, roughness: 0.78 });
        const pillarMat = new THREE.MeshStandardMaterial({ color: 0x8e241c, roughness: 0.56 });
        const doorMat = new THREE.MeshStandardMaterial({ color: 0x2b1d18, roughness: 0.65 });
        const sandMat = new THREE.MeshStandardMaterial({ color: 0xc2b8a3, roughness: 0.85 });
        const bronzeMat = new THREE.MeshStandardMaterial({ color: 0x4b5246, roughness: 0.55, metalness: 0.42 });
        const emberMat = new THREE.MeshStandardMaterial({ color: 0x702814, emissive: new THREE.Color(0xff6b1e), emissiveIntensity: 0.85, roughness: 0.4 });

        const addStair = (cz2, baseY, width, depth, h, imperial = false) => {
          const steps = 6;
          for (let s = 0; s < steps; s++) {
            const sh = h * ((steps - s) / steps);
            const sm = new THREE.Mesh(new THREE.BoxGeometry(width, sh, depth / steps + 0.04), marbleMat);
            sm.position.set(x, baseY + sh * 0.5, cz2 + (s + 0.5) * (depth / steps));
            sm.receiveShadow = true; detail.add(sm);
          }
          for (const sd of [-1, 1]) {
            const bal = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.9, depth + 0.2), marbleMat);
            bal.position.set(x + sd * (width * 0.5 + 0.16), baseY + h * 0.5 + 0.25, cz2 + depth * 0.5);
            detail.add(bal);
          }
          if (imperial) {
            const ramp = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.28, Math.hypot(depth, h)), marbleMat);
            ramp.position.set(x, baseY + h * 0.5 + 0.06, cz2 + depth * 0.5);
            ramp.rotation.x = Math.atan2(h, depth);
            detail.add(ramp);
          }
        };
        if (!SDL_GLB) addStair(z0 + 75 + 5.5, y(z0 + 82) - 0.1, 8.2, 4.0, 0.95, false);
        if (!SDL_GLB) addStair(zc + 8 + 5.0, yc, 7.6, 3.6, 0.9, false);
        if (!SDL_GLB) addStair(zc - 14 + 8.9, yc + 1.0, 11.4, 5.2, 1.35, true);

        const pilCoords = [];
        if (!SDL_GLB) for (const px of [-8.0, -4.8, -1.6, 1.6, 4.8, 8.0]) pilCoords.push([x + px, y(z0 + 75) - 0.2, z0 + 75 + 5.65, 9.6]);
        if (!SDL_GLB) for (const px of [-6.0, -2.0, 2.0, 6.0]) pilCoords.push([x + px, y(z0 + 45) - 0.2, z0 + 45 + 5.15, 7.3]);
        if (!SDL_GLB) for (const px of [-5.2, -1.8, 1.8, 5.2]) pilCoords.push([x + px, yc + 0.3, zc + 8 + 5.15, 6.4]);
        if (!SDL_GLB) {
          for (const px of [-8.5, -5.1, -1.7, 1.7, 5.1, 8.5]) pilCoords.push([x + px, yc + 2.2, zc - 14 + 7.65, 7.5]);
          for (const px of [-6.6, -2.2, 2.2, 6.6]) pilCoords.push([x + px, yc + 11.9, zc - 14 + 5.65, 2.2]);
        }
        const pilGeo = new THREE.CylinderGeometry(0.30, 0.34, 1, 10);
        const pilIm = new THREE.InstancedMesh(pilGeo, pillarMat, pilCoords.length);
        const M4 = new THREE.Matrix4(), Q0 = new THREE.Quaternion(), Vp = new THREE.Vector3(), Vs = new THREE.Vector3();
        pilCoords.forEach(([px, py, pz, ph], idx) => {
          M4.compose(Vp.set(px, py + ph * 0.5, pz), Q0, Vs.set(1, ph, 1));
          pilIm.setMatrixAt(idx, M4);
        });
        pilIm.castShadow = pilIm.receiveShadow = true;
        detail.add(pilIm);

        const doorSpecs = SDL_GLB
          ? []
          : [
              [z0 + 75 + 5.55, y(z0 + 75) + 0.1, 3.4, 4.4],
              [zc + 8 + 5.05, yc + 0.4, 3.2, 3.8],
              [zc - 14 + 7.55, yc + 2.3, 4.2, 4.8],
            ];
        for (const [dz, dy0, dw, dh] of doorSpecs) {
          const dm = new THREE.Mesh(new THREE.BoxGeometry(dw, dh, 0.18), doorMat);
          dm.position.set(x, dy0 + dh * 0.5, dz);
          detail.add(dm);
        }

        const plaqueMats = [];
        const heroNightMats = [];
        const makePlaque = (title, pw, ph, px, py, pz) => {
          const cv = document.createElement('canvas'); cv.width = 512; cv.height = 192;
          const g2 = cv.getContext('2d');
          g2.fillStyle = '#0e1d33'; g2.fillRect(0, 0, 512, 192);
          g2.strokeStyle = '#d4af37'; g2.lineWidth = 10; g2.strokeRect(10, 10, 492, 172);
          g2.strokeStyle = '#f2d974'; g2.lineWidth = 3; g2.strokeRect(22, 22, 468, 148);
          g2.fillStyle = '#f5d26a'; g2.font = 'bold 88px "Songti SC","SimSun","STSong",serif';
          g2.textAlign = 'center'; g2.textBaseline = 'middle';
          g2.fillText(title, 256, 98);
          const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
          const fMat = new THREE.MeshStandardMaterial({ map: tex, emissiveMap: tex, emissive: new THREE.Color(0xffdfa0), emissiveIntensity: 0.1, roughness: 0.35, metalness: 0.25 });
          plaqueMats.push(fMat);
          const mesh = new THREE.Mesh(new THREE.BoxGeometry(pw, ph, 0.22), [bronzeMat, bronzeMat, bronzeMat, bronzeMat, fMat, bronzeMat]);
          mesh.position.set(px, py, pz);
          detail.add(mesh);
        };
        if (!SDL_GLB) {
          makePlaque('舜帝陵', 4.8, 1.6, x, y(z0 + 75) + 8.2, z0 + 75 + 5.75);
          makePlaque('德孝千秋', 4.4, 1.45, x, yc + 9.6, zc - 14 + 7.8);
        } else {
          mountShundiHeroHalls(shundiRoot, base, x, z0, zc, yc, y, heroNightMats);
        }
        const syncSdlNight = () => {
          const n = Math.max(0, Math.min(1, uSuburbNight.value));
          const ni = n * 1.4;
          for (const pm of plaqueMats) pm.emissiveIntensity = Math.max(0.08, ni);
          const emScale = n > 0.005 ? Math.pow(n, 0.65) : 0;
          for (const e of heroNightMats) e.mat.emissiveIntensity = emScale * e.maxI;
          if (camera?.position) shundiRoot.visible = Math.hypot(camera.position.x - x, camera.position.z - zc) < 2200;
        };
        syncSdlNight();
        setInterval(syncSdlNight, 500);

        const censerGrp = new THREE.Group();
        censerGrp.name = 'dist-sdl-censer';
        const cy = y(z0 + 11);
        const altar = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.55, 3.4), marbleMat);
        altar.position.set(x, cy + 0.275, z0 + 11);
        const bowl = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 0.72, 1.15, 12), bronzeMat);
        bowl.position.set(x, cy + 1.1, z0 + 11);
        const ember = new THREE.Mesh(new THREE.CylinderGeometry(0.76, 0.76, 0.08, 12), emberMat);
        ember.position.set(x, cy + 1.68, z0 + 11);
        for (const [lx, lz] of [[-0.55, -0.55], [0.55, -0.55], [0, 0.65]]) {
          const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.10, 0.08, 0.55, 8), bronzeMat);
          leg.position.set(x + lx, cy + 0.68, z0 + 11 + lz);
          censerGrp.add(leg);
        }
        censerGrp.add(altar, bowl, ember);
        detail.add(censerGrp);

        for (let zz = z0 + 110; zz <= z0 + 360; zz += 50) {
          for (const sd of [-1, 1]) {
            const wy = y(zz);
            const ped = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.7, 1.1), sandMat);
            ped.position.set(x + sd * 6.2, wy + 0.35, zz);
            const col = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.34, 4.4, 10), sandMat);
            col.position.set(x + sd * 6.2, wy + 2.9, zz);
            const cap = new THREE.Mesh(new THREE.SphereGeometry(0.38, 10, 8), sandMat);
            cap.position.set(x + sd * 6.2, wy + 5.25, zz);
            detail.add(ped, col, cap);
          }
        }

        // 8 carved stone palace lanterns flanking the Shundi sacred avenue (神道)
        const aveLanterns = new THREE.Group();
        aveLanterns.name = 'shundi-avenue-lanterns';
        const lanternChamberMat = new THREE.MeshStandardMaterial({
          color: 0xffd99c,
          emissive: new THREE.Color(0xffb347),
          emissiveIntensity: 0,
          roughness: 0.32,
        });
        heroNightMats.push({ mat: lanternChamberMat, maxI: 1.85 });
        const stoneDarkMat = new THREE.MeshStandardMaterial({ color: 0x6f695f, roughness: 0.88 });
        const lPlinthGeo = new THREE.BoxGeometry(0.92, 0.62, 0.92);
        const lShaftGeo = new THREE.CylinderGeometry(0.18, 0.24, 1.55, 8);
        const lCollarGeo = new THREE.CylinderGeometry(0.46, 0.30, 0.26, 8);
        const lCoreGeo = new THREE.BoxGeometry(0.48, 0.56, 0.48);
        const lRoofGeo = new THREE.ConeGeometry(0.68, 0.44, 4);
        const lFinialGeo = new THREE.SphereGeometry(0.12, 8, 6);
        for (const pz of [z0 + 96, z0 + 116, z0 + 136, z0 + 156]) {
          for (const sd of [-1, 1]) {
            const sx = sd * 6.8;
            const px = x + sx;
            const wy = y(pz);
            const gL = new THREE.Group();
            const pl = new THREE.Mesh(lPlinthGeo, sandMat); pl.position.set(px, wy + 0.21, pz);
            const sh = new THREE.Mesh(lShaftGeo, sandMat); sh.position.set(px, wy + 1.28, pz);
            const cl = new THREE.Mesh(lCollarGeo, stoneDarkMat); cl.position.set(px, wy + 2.18, pz);
            const cr = new THREE.Mesh(lCoreGeo, lanternChamberMat); cr.position.set(px, wy + 2.58, pz);
            const rf = new THREE.Mesh(lRoofGeo, stoneDarkMat); rf.position.set(px, wy + 3.08, pz); rf.rotation.y = Math.PI * 0.25;
            const fn = new THREE.Mesh(lFinialGeo, sandMat); fn.position.set(px, wy + 3.36, pz);
            pl.castShadow = sh.castShadow = rf.castShadow = true;
            gL.add(pl, sh, cl, cr, rf, fn);
            aveLanterns.add(gL);
            addLampPool(px, wy + 0.56, pz, 0, { reach: 0, h: 6.0, k: 1.55, warm: true });
          }
        }
        detail.add(aveLanterns);
        syncSdlNight();

        addLampPool(x, y(z0 + 82), z0 + 82, 0, { reach: 0, h: 6.0, k: 1.5, warm: true });
        addLampPool(x, cy, z0 + 11, 0, { reach: 0, h: 4.5, k: 1.4, warm: true });
        addLampPool(x, yc + 1.0, zc - 4, 0, { reach: 0, h: 6.0, k: 1.5, warm: true });

        shundiRoot.add(detail);
        window.__yhRegister?.(detail);
      }
      console.log('district: 舜帝陵 axis at', x.toFixed(0), z0.toFixed(0)); }
    window.__districtStats = { verts: nv };
    return tm;
  } catch (e) { console.warn('district', e); return null; }
  finally { window.__cityBusy--; }
}

function mountShundiHeroHalls(scene, base, x, z0, zc, yc, yFn, heroNightMats) {
  if (typeof window !== 'undefined') window.__shundiHeroHalls = { shanmen: false, xiandian: false, zhengdian: false, zhonggulou: false, courtyardFull: false };
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  const specs = [
    { key: 'shanmen', file: 'models/landmarks/shundi_shanmen.glb', px: x, py: yFn(z0 + 75), pz: z0 + 75 },
    { key: 'xiandian', file: 'models/landmarks/shundi_xiandian.glb', px: x, py: yc, pz: zc + 8 },
    { key: 'zhengdian', file: 'models/landmarks/shundi_zhengdian.glb', px: x, py: yc, pz: zc - 14 },
  ];
  const mBase = base ? base.replace(/data\/?$/, '') : (import.meta.env.BASE_URL || '/');
  const wireShundiMat = (rootObj) => {
    rootObj.traverse((o) => {
      if (!o.isMesh || !o.material) return;
      o.castShadow = true;
      o.receiveShadow = true;
      const m = o.material;
      if (m.map) m.map.anisotropy = 8;
      const mn = m.name || '';
      if (/^sd_lattice/i.test(mn)) {
        if (m.map) m.emissiveMap = m.map;
        m.emissive = new THREE.Color(0xffbe6b);
        m.emissiveIntensity = 0;
        heroNightMats.push({ mat: m, maxI: 0.85 });
      } else if (/^sd_plaque_/i.test(mn)) {
        if (m.map) m.emissiveMap = m.map;
        m.emissive = new THREE.Color(0xffdfa0);
        m.emissiveIntensity = 0;
        heroNightMats.push({ mat: m, maxI: 1.25 });
      } else if (/^sd_lantern/i.test(mn)) {
        m.emissive = new THREE.Color(0xe63b14);
        m.emissiveIntensity = 0;
        heroNightMats.push({ mat: m, maxI: 0.95 });
      } else if (/^sd_dougong/i.test(mn)) {
        if (m.map) m.emissiveMap = m.map;
        m.emissive = new THREE.Color(0xffbe68);
        m.emissiveIntensity = 0;
        heroNightMats.push({ mat: m, maxI: 0.42 });
      } else if (/^sd_vermilion/i.test(mn)) {
        if (m.map) m.emissiveMap = m.map;
        m.emissive = new THREE.Color(0xd95838);
        m.emissiveIntensity = 0;
        heroNightMats.push({ mat: m, maxI: 0.22 });
      }
    });
  };
  for (const s of specs) {
    if (typeof window !== 'undefined') window.__yhPending = (window.__yhPending || 0) + 1;
    loadGLBCached(loader, mBase + s.file, { cache: true, retries: 2 })
      .then((g) => {
        const glbRoot = g.scene;
        glbRoot.name = `shundi-${s.key}-glb`;
        glbRoot.position.set(s.px, s.py, s.pz);
        glbRoot.rotation.y = 0;
        wireShundiMat(glbRoot);
        scene.add(glbRoot);
        window.__yhRegister?.(glbRoot);
        if (typeof window !== 'undefined') window.__shundiHeroHalls[s.key] = true;
      })
      .catch((e) => console.warn(`shundi ${s.key} GLB load failed:`, e?.message || e))
      .finally(() => { if (typeof window !== 'undefined') window.__yhPending = Math.max(0, (window.__yhPending || 1) - 1); });
  }
  if (typeof window !== 'undefined') window.__yhPending = (window.__yhPending || 0) + 1;
  loadGLBCached(loader, mBase + 'models/landmarks/shundi_zhonggulou.glb', { cache: true, retries: 2 })
    .then((g) => {
      const proto = g.scene;
      wireShundiMat(proto);
      for (const [side, label] of [[-17, 'gulou'], [17, 'zhonglou']]) {
        const inst = side < 0 ? proto : proto.clone(true);
        inst.name = `shundi-${label}-glb`;
        inst.position.set(x + side, yc, zc + 30);
        inst.rotation.y = 0;
        scene.add(inst);
        window.__yhRegister?.(inst);
      }
      if (typeof window !== 'undefined') window.__shundiHeroHalls.zhonggulou = true;
    })
    .catch((e) => console.warn('shundi zhonggulou GLB load failed:', e?.message || e))
    .finally(() => { if (typeof window !== 'undefined') window.__yhPending = Math.max(0, (window.__yhPending || 1) - 1); });
  let fullCount = 0;
  const markFull = () => { if (++fullCount >= 2 && typeof window !== 'undefined') window.__shundiHeroHalls.courtyardFull = true; };
  if (typeof window !== 'undefined') window.__yhPending = (window.__yhPending || 0) + 1;
  loadGLBCached(loader, mBase + 'models/landmarks/shundi_sidehall.glb', { cache: true, retries: 2 })
    .then((g) => {
      const proto = g.scene;
      wireShundiMat(proto);
      const placements = [
        ['guodian', x, yFn(z0 + 45), z0 + 45, 1.32, 1.05, 1.05, 0],
        ['xiangting', x, yFn(z0 + 20), z0 + 20, 0.86, 0.90, 0.86, 0],
        ['xitai', x, yc, zc + 38, 0.76, 0.84, 0.85, Math.PI],
        ['juanpeng', x, yc, zc + 22, 0.98, 0.88, 0.86, 0],
        ['qingong', x, yc, zc - 42, 0.92, 0.92, 0.86, 0],
        ['guangongci', x - 28, yFn(z0 + 2), z0 + 2, 0.56, 0.72, 0.72, Math.PI * 0.5],
        ['keshousi', x + 28, yFn(z0 + 2), z0 + 2, 0.56, 0.72, 0.72, -Math.PI * 0.5],
      ];
      placements.forEach(([nm, px, py, pz, sx, sy, sz, rot], idx) => {
        const inst = idx === 0 ? proto : proto.clone(true);
        inst.name = `shundi-${nm}-glb`;
        inst.position.set(px, py, pz);
        inst.scale.set(sx, sy, sz);
        inst.rotation.y = rot;
        scene.add(inst);
        window.__yhRegister?.(inst);
      });
      markFull();
    })
    .catch((e) => console.warn('shundi sidehall GLB load failed:', e?.message || e))
    .finally(() => { if (typeof window !== 'undefined') window.__yhPending = Math.max(0, (window.__yhPending || 1) - 1); });
  if (typeof window !== 'undefined') window.__yhPending = (window.__yhPending || 0) + 1;
  loadGLBCached(loader, mBase + 'models/landmarks/shundi_corridor.glb', { cache: true, retries: 2 })
    .then((g) => {
      const proto = g.scene;
      wireShundiMat(proto);
      for (const [nm, dx, rot] of [['corridor-west', -19, 0], ['corridor-east', 19, Math.PI]]) {
        const inst = dx < 0 ? proto : proto.clone(true);
        inst.name = `shundi-${nm}-glb`;
        inst.position.set(x + dx, yc, zc - 2);
        inst.rotation.y = rot;
        scene.add(inst);
        window.__yhRegister?.(inst);
      }
      markFull();
    })
    .catch((e) => console.warn('shundi corridor GLB load failed:', e?.message || e))
    .finally(() => { if (typeof window !== 'undefined') window.__yhPending = Math.max(0, (window.__yhPending || 1) - 1); });
}
