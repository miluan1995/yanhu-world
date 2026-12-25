// city-10 (v0.22) · 盐湖区 north of the salt-lake far grid (pipeline/ring/build_district.py, built in the workflows from the
// district + ring source packs): the district reaches lat 35.37 (OSM relation 3224226), the far grid stopped at lat 35.12,
// so everything north of the city was sky. Band level: GLO-30 (2″, 60 m grid) terrain with the S2 ground colour, OSM
// motorway–secondary + rail ribbons — loaded once after the first frames (0.66 + 0.27 MB), 2 draws. Near only (lmR, 3 km
// from the camera): 3D-GloBFP footprints of the block's south strip, 运城关公机场 aeroways (OSM, runway 08/26 3200 × 45 m)
// and the 舜帝陵 axis (sourced sizes in lm.json, the rest 【估】). ?district=0 off.
// city-11 (v0.23): + OSM minor roads (unclassified / residential) north of lat 35.13 in the ribbon draw, + 3D-GloBFP footprints
// north of lat 35.13 per far chunk, near only (bn/).
import * as THREE from 'three';
import { fetchJSONCached } from './core/json_cache.js';
const Q = new URLSearchParams(location.search);
const MAP_FIX = Q.get('mapfix') !== '0';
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
  const farMat = () => { const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1 }), obc = window.__slFarOBC;
    mat.onBeforeCompile = (sh, r) => { obc(sh, r); sh.uniforms.uRidge = { value: [new THREE.Vector4(), new THREE.Vector4()] }; }; mat.userData.hooks = ['sldist']; return mat; };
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
    // roads / rail: ribbons 0.8 m over the block heights
    { const rd = await fetchJSONCached(B + 'roads.json'), acc = new Acc(), road = lin('#5c5c5d'), rail = lin('#4a4540'), minor = lin('#77746e');
      for (const r of rd.roads) { const q = r.p, w = r.w / 2, c = r.c === 'rail' ? rail : ['unclassified', 'residential', 'living_street', 'tertiary_link'].includes(r.c) ? minor : road;
        for (let k = 0; k + 3 < q.length; k += 2) { const ax = q[k], az = q[k + 1], bx = q[k + 2], bz = q[k + 3], L = Math.hypot(bx - ax, bz - az); if (L < 0.5) continue;
          const nx_ = -(bz - az) / L * w, nz_ = (bx - ax) / L * w, ya = hAt(ax, az) + 0.8, yb = hAt(bx, bz) + 0.8;
          acc.quad([ax + nx_, ya, az + nz_], [bx + nx_, yb, bz + nz_], [bx - nx_, yb, bz - nz_], [ax - nx_, ya, az - nz_], c); } }
      const m = new THREE.Mesh(acc.geo(), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 }));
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
          const tGrp = new THREE.Group(); tGrp.name = 'dist-road-trees';
          const trkG = new THREE.CylinderGeometry(0.24, 0.34, 3.8, 5); trkG.translate(0, 1.9, 0);
          const crwG = new THREE.DodecahedronGeometry(3.4, 0); crwG.scale(1.05, 0.82, 1.05); crwG.translate(0, 5.2, 0);
          const trkM = new THREE.InstancedMesh(trkG, new THREE.MeshStandardMaterial({ color: 0x5c4c3b, roughness: 0.94 }), tPts.length);
          const crwM = new THREE.InstancedMesh(crwG, new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.92 }), tPts.length);
          const M4 = new THREE.Matrix4(), Q4 = new THREE.Quaternion(), S3 = new THREE.Vector3(), P3 = new THREE.Vector3(), C3 = new THREE.Color(), YAX = new THREE.Vector3(0, 1, 0);
          const tones = [0x4c5f3f, 0x5a6b45, 0x45583a, 0x64724b];
          tPts.forEach(([wx, wy, wz, sc], i) => {
            Q4.setFromAxisAngle(YAX, drnd() * Math.PI * 2);
            S3.set(sc, sc * (0.9 + drnd() * 0.25), sc);
            P3.set(wx, wy - 0.15, wz);
            M4.compose(P3, Q4, S3);
            trkM.setMatrixAt(i, M4); crwM.setMatrixAt(i, M4);
            crwM.setColorAt(i, C3.setHex(tones[i % tones.length]));
          });
          trkM.instanceMatrix.needsUpdate = true; crwM.instanceMatrix.needsUpdate = true;
          if (crwM.instanceColor) crwM.instanceColor.needsUpdate = true;
          trkM.userData.noAO = crwM.userData.noAO = true;
          trkM.castShadow = crwM.castShadow = false;
          tGrp.add(trkM, crwM); scene.add(tGrp); window.__yhRegister?.(tGrp);
        }
        if (tracks.length) {
          const cars = [];
          for (let i = 0; i < 48; i++) {
            const tr = tracks[i % tracks.length];
            const dir = i % 2 === 0 ? 1 : -1;
            cars.push({ tr, dir, s: drnd() * tr.len, v: 11 + drnd() * 8 });
          }
          const cGrp = new THREE.Group(); cGrp.name = 'dist-traffic';
          const bodyG = new THREE.BoxGeometry(1.9, 0.85, 4.3); bodyG.translate(0, 0.65, 0);
          const cabG = new THREE.BoxGeometry(1.65, 0.62, 2.1); cabG.translate(0, 1.32, -0.2);
          const bodies = new THREE.InstancedMesh(bodyG, new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.45, metalness: 0.35 }), cars.length);
          const cabs = new THREE.InstancedMesh(cabG, new THREE.MeshStandardMaterial({ color: 0x262e36, roughness: 0.25, metalness: 0.65 }), cars.length);
          const carCols = [0xd8dad6, 0x2d3238, 0x8e9296, 0x6e2824, 0x2c4868, 0xc8c0ae];
          const M4 = new THREE.Matrix4(), Q4 = new THREE.Quaternion(), S3 = new THREE.Vector3(1, 1, 1), P3 = new THREE.Vector3(), C3 = new THREE.Color(), YAX = new THREE.Vector3(0, 1, 0);
          const updateCars = (dt) => {
            for (let i = 0; i < cars.length; i++) {
              const car = cars[i];
              car.s = (car.s + car.dir * car.v * dt + car.tr.len) % car.tr.len;
              const segs = car.tr.segs;
              let sg = segs[segs.length - 1];
              for (let j = 0; j < segs.length; j++) { if (car.s <= segs[j][5] + segs[j][4]) { sg = segs[j]; break; } }
              const t = Math.max(0, Math.min(1, (car.s - sg[5]) / sg[4]));
              const dx = sg[2] - sg[0], dz = sg[3] - sg[1], nx_ = -dz / sg[4], nz_ = dx / sg[4];
              const laneOff = car.dir * Math.min(3.5, car.tr.w * 0.22);
              const wx = sg[0] + dx * t + nx_ * laneOff, wz = sg[1] + dz * t + nz_ * laneOff;
              const yaw = Math.atan2(dx * car.dir, dz * car.dir);
              P3.set(wx, hAt(wx, wz) + 0.82, wz);
              Q4.setFromAxisAngle(YAX, yaw);
              M4.compose(P3, Q4, S3);
              bodies.setMatrixAt(i, M4); cabs.setMatrixAt(i, M4);
              if (dt === 0) bodies.setColorAt(i, C3.setHex(carCols[i % carCols.length]));
            }
            bodies.instanceMatrix.needsUpdate = true; cabs.instanceMatrix.needsUpdate = true;
            if (dt === 0 && bodies.instanceColor) bodies.instanceColor.needsUpdate = true;
          };
          updateCars(0);
          bodies.frustumCulled = cabs.frustumCulled = false;
          bodies.userData.noAO = cabs.userData.noAO = true;
          bodies.castShadow = cabs.castShadow = false;
          cGrp.add(bodies, cabs); scene.add(cGrp); window.__yhRegister?.(cGrp);
          setInterval(() => { if (camera.position.z < -3000) updateCars(0.05); }, 50);
        }
      } }
    console.log('district: north block', nx + '×' + nz, 'verts', nv, 'tris', I.length / 3);
    // near-only: footprints + landmarks, when the camera comes within lmR of the block's south strip / a landmark
    const near = { b: 0, a: 0, s: 0 }, R = ix.lmR || 3000;
    const tick = async () => { const c = camera.position;
      if (!near.b && c.z < ix.z0 + (nz - 1) * S + R && c.z > ix.z0 + (nz - 1) * S - 2000 - R && c.x > ix.x0 - R && c.x < ix.x0 + (nx - 1) * S + R) { near.b = 1; loadB(); }
      if (!near.s && Math.hypot(c.x - lm.sdl.x, c.z - lm.sdl.z) < R) { near.s = 1; sdl(lm.sdl); }
      if (!near.a) { const p = lm.airport.find(w => w.k === 'runway')?.p; if (p && Math.hypot(c.x - (p[0][0] + p[p.length - 1][0]) / 2, c.z - (p[0][2] + p[p.length - 1][2]) / 2) < R + 1600) { near.a = 1; airport(lm.airport); } } };
    // city-11 (v0.23): 3D-GloBFP north of lat 35.13 (182 k footprints in 117 far-chunk files, 4.8 MB in all), near only: a chunk
    // loads when the camera is within lmR of its 3.2 km rect and is dropped beyond lmR + 2 km (one draw per loaded chunk,
    // walls + fan roofs, no shadows). The south strip (lat < 35.13) stays bld.json from the ring pack.
    const BN = new Map(), CHB = ix.bnChunk || 3200, Rn = R, Rd = R + 2000, pal = ['#cfc8bb', '#d9d3c7', '#bdb6aa', '#c7bfb0', '#d4cdbd', '#b9a993'].map(lin), roofC = lin('#8f8a84'), tileC = lin('#5d6163');
    const clearZones = MAP_FIX ? [
      [-6167.9, -12155.7, 135], // college campus
      [-1219.0, -9369.0, 95],   // northstation
      [4148.0, -11333.0, 98],   // airport
    ] : [];
    const inClearZone = (cx, cz) => clearZones.some(([zx, zz, zr]) => Math.hypot(cx - zx, cz - zz) < zr);
    let distBldMat = null;
    if (MAP_FIX) {
      distBldMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.88, side: THREE.DoubleSide });
      distBldMat.onBeforeCompile = (sh) => {
        sh.vertexShader = sh.vertexShader
          .replace('#include <common>', '#include <common>\nvarying vec3 vDbP;')
          .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvDbP = (modelMatrix * vec4(transformed, 1.0)).xyz;');
        sh.fragmentShader = sh.fragmentShader
          .replace('#include <common>', '#include <common>\nvarying vec3 vDbP;')
          .replace('#include <color_fragment>', `#include <color_fragment>
          {
            vec3 nRaw = cross(dFdx(vDbP), dFdy(vDbP));
            float nLen = length(nRaw);
            vec3 nW = nLen > 1e-6 ? (nRaw / nLen) : vec3(0.0, 1.0, 0.0);
            float isWall = step(abs(nW.y), 0.55);
            vec2 tRaw = vec2(-nW.z, nW.x);
            float tLen = length(tRaw);
            vec2 t = tLen > 1e-5 ? (tRaw / tLen) : vec2(1.0, 0.0);
            vec2 g = vec2(dot(vDbP.xz, t) / 3.6, vDbP.y / 3.1);
            vec2 f = fract(g), fw = fwidth(g);
            float fade = clamp(1.4 - max(fw.x, fw.y) * 2.2, 0.0, 1.0) * isWall;
            float win = step(0.24, f.x) * step(f.x, 0.76) * step(0.32, f.y) * step(f.y, 0.78);
            float roofVar = (1.0 - isWall) * (0.90 + 0.14 * sin(floor(vDbP.x / 18.0) * 1.7 + floor(vDbP.z / 18.0) * 2.3));
            diffuseColor.rgb *= mix(roofVar + isWall, mix(1.12, 0.48, win), fade);
          }`);
      };
      distBldMat.customProgramCacheKey = () => 'dist-bld-mf1';
      distBldMat.userData.hookKey = 'dist-bld-mf1';
    }
    const rectD = (c, j, i) => { const x0 = ix.x0 + j * CHB, z0 = ix.z0 + i * CHB; return Math.hypot(Math.max(x0 - c.x, 0, c.x - x0 - CHB), Math.max(z0 - c.z, 0, c.z - z0 - CHB)); };
    async function loadN(j, i, key, ent) { window.__cityBusy++; try {
      const resp = await fetch(B + 'bn/' + key + '.bin');
      if (!resp.ok) return;
      const ab = await resp.arrayBuffer();
      if (!ab || ab.byteLength < 6 || (ab.byteLength % 2) !== 0) return;
      const a = new Int16Array(ab), ox = ix.x0 + (j + 0.5) * CHB, oz = ix.z0 + (i + 0.5) * CHB, acc = new Acc(); let k = 0, nb = 0;
      while (k + 3 <= a.length) {
        const n = a[k];
        if (n < 3 || n > 500 || k + 3 + 2 * n > a.length) break;
        const h = a[k + 1] * 0.1, y = a[k + 2] * 0.1, pts = []; k += 3; for (let q = 0; q < n; q++, k += 2) pts.push([ox + a[k] * 0.1, oz + a[k + 1] * 0.1]);
        if (clearZones.length) {
          let sx = 0, sz = 0; for (let q = 0; q < n; q++) { sx += pts[q][0]; sz += pts[q][1]; }
          if (inClearZone(sx / n, sz / n)) continue;
        }
        const y0 = y - 3, y1 = y + Math.max(h, 2.5), cl = pal[(nb++ * 7) % pal.length]; let A2 = 0;
        for (let q = 0; q < n; q++) { const p0 = pts[q], p1 = pts[(q + 1) % n]; A2 += p0[0] * p1[1] - p1[0] * p0[1]; }
        for (let q = 0; q < n; q++) { const p0 = pts[q], p1 = pts[(q + 1) % n]; if (A2 > 0) acc.quad([p0[0], y0, p0[1]], [p0[0], y1, p0[1]], [p1[0], y1, p1[1]], [p1[0], y0, p1[1]], cl); else acc.quad([p0[0], y0, p0[1]], [p1[0], y0, p1[1]], [p1[0], y1, p1[1]], [p0[0], y1, p0[1]], cl); }
        const rc = h < 4.5 ? tileC : roofC; for (let q = 1; q + 1 < n; q++) acc.tri([pts[0][0], y1, pts[0][1]], [pts[q][0], y1, pts[q][1]], [pts[q + 1][0], y1, pts[q + 1][1]], rc); }
      const e = ent; if (e.gone || BN.get(key) !== e || !acc.p.length) return;
      const m = new THREE.Mesh(acc.geo(), distBldMat || new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, side: THREE.DoubleSide })); m.name = 'dist-bn'; m.castShadow = m.receiveShadow = false; if (MAP_FIX) m.userData.noAO = true; scene.add(m); window.__yhRegister?.(m); e.m = m;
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
          e.gone = 1; if (e.m) { scene.remove(e.m); e.m.geometry.dispose(); if (e.m.material && e.m.material !== distBldMat) e.m.material.dispose(); } BN.delete(key);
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
        const y0 = y - 3, y1 = y + h, cl = pal[(k * 7) % pal.length];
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
      const m = new THREE.Mesh(acc.geo(), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -6 }));
      m.name = 'dist-airport'; m.castShadow = false; m.receiveShadow = true; scene.add(m); window.__yhRegister?.(m); console.log('district: airport ways', ws.length); }
    // 舜帝陵 axis, south → north (坐北朝南). Sourced: 陵冢 13.3 m square × 2.9 m; 皇城 49 × 112 m, walls 6.9 m, ~30 m north of the
    // 陵; 正殿 five bays, double-eave hip-and-gable. 【估】: every other size / spacing, 神道 width, 山门 two storeys, platform heights.
    function sdl(L) { const acc = new Acc(), brick = lin('#8a8277'), wall = lin('#93463a'), grey = lin('#6b6a66'), glaze = lin('#4f5d55'), stone = lin('#b9b3a7'), mound = lin('#5f6a4a'), pave = lin('#a8a296');
      const x = L.x, z0 = L.z, y = (zz) => hAt(x, zz);
      acc.box(x, y(z0) - 0.5, z0, 13.3, 13.3, 3.4, brick);                                     // 陵冢 13.3 m square, 2.9 m above grade
      acc.box(x, y(z0) + 2.9, z0, 12.6, 12.6, 0.6, mound);                                     // planted top
      acc.box(x, y(z0 - 20) - 0.3, z0 + 20, 12, 8, 6.5, wall, { h: 3.2, c: grey });            // 享厅 three bays 【估 12 × 8 m】 (south of the 陵)
      acc.box(x, y(z0 + 45) - 0.3, z0 + 45, 20, 10, 7.5, wall, { h: 3.8, c: grey });           // 过殿 five bays 【估】
      acc.box(x, y(z0 + 75) - 0.5, z0 + 75, 22, 11, 10, wall, { h: 4.5, c: glaze });           // 山门 two storeys 【估】
      acc.box(x - 28, y(z0) - 0.3, z0 + 2, 9, 7, 5.5, wall, { h: 2.8, c: grey }); acc.box(x + 28, y(z0) - 0.3, z0 + 2, 9, 7, 5.5, wall, { h: 2.8, c: grey });   // 关公祠 / 敤首祠 【估】
      const zc = z0 - 6.65 - 30 - 56, yc = y(zc);                                                // 皇城: south wall ~30 m north of the 陵, 112 m N–S
      acc.box(x, yc - 1, zc + 55.75, 49, 0.8, 7.9, wall); acc.box(x, yc - 1, zc - 55.75, 49, 0.8, 7.9, wall);   // walls 6.9 m (+1 m footing)
      acc.box(x - 24.1, yc - 1, zc, 0.8, 112, 7.9, wall); acc.box(x + 24.1, yc - 1, zc, 0.8, 112, 7.9, wall);
      acc.box(x, yc + 6.9, zc + 55.75, 14, 4, 2.5, grey);                                       // gate-tower cap over the three south arches 【估】
      acc.box(x, yc - 0.3, zc + 38, 10, 8, 5, wall, { h: 3, c: grey });                         // 戏台 【估】
      acc.box(x, yc - 0.3, zc + 22, 14, 8, 5.5, wall, { h: 2.5, c: grey });                     // 卷棚 【估】
      acc.box(x, yc + 0.3, zc + 8, 16, 10, 6.5, wall, { h: 3.5, c: glaze });                    // 献殿 【估】
      acc.box(x, yc + 1.0, zc - 14, 26, 18, 1.2, stone);                                       // 正殿 platform 【估】
      acc.box(x, yc + 2.2, zc - 14, 21, 15, 7.5, wall, { h: 2.2, c: glaze, o: 2.4 });          // 正殿 lower eave (五间, 重檐歇山) 【估 21 × 15 m】
      acc.box(x, yc + 11.9, zc - 14, 17, 11, 2.2, wall, { h: 4.6, c: glaze });                  // upper eave
      acc.box(x, yc - 0.3, zc - 42, 13, 8, 6, wall, { h: 3, c: grey });                         // 寝宫 三楹 【估】
      acc.box(x - 17, yc - 0.3, zc + 30, 5.5, 5.5, 8, wall, { h: 2.6, c: grey }); acc.box(x + 17, yc - 0.3, zc + 30, 5.5, 5.5, 8, wall, { h: 2.6, c: grey });   // 钟 / 鼓楼 【估】
      for (const sx of [-1, 1]) acc.box(x + sx * 19, yc - 0.3, zc - 2, 6, 60, 4.5, wall, { h: 2, c: grey });   // 东西廊房 【估】
      const zs = z0 + 1000; for (let zz = z0 + 85; zz < zs; zz += 40) acc.box(x, y(zz + 20) + 0.15, zz + 20, 10, 40.5, 0.4, pave);   // 神道 ~1000 m 【估 10 m wide】
      const m = new THREE.Mesh(acc.geo(), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85 })); m.name = 'dist-sdl'; m.castShadow = true; m.receiveShadow = true; scene.add(m); window.__yhRegister?.(m);
      console.log('district: 舜帝陵 axis at', x.toFixed(0), z0.toFixed(0)); }
    window.__districtStats = { verts: nv };
    return tm;
  } catch (e) { console.warn('district', e); return null; }
  finally { window.__cityBusy--; }
}
