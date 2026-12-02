// 网上盐湖 · 盐湖 south strip, round 1 (lon 110.982–111.027, lat 34.988–35.000). Loaded only with ?sl=1.
// Data: public/data/saltlake/ (pipeline/build_saltlake.py). Same local frame as the north world (x east, z south).
// - Terrain grid continues the north terrain.bin (row 0 == its last row).
// - Brine: one merged mesh, per-pond colour (April-2024 palette), procedural tileable ripple normals, planar
//   reflection (oblique-clip mirror camera, method after three.js Reflector.js, MIT) mixed by Fresnel, sun glint from
//   the standard BRDF; scene.environment reflection is switched off on the water so the sky is not counted twice.
// - White salt crust rings, wet-mud dykes, causeway (asphalt + markings + kerbs + green belts + walks + riprap/wall),
//   instanced lamps and trees, 观景台, 驿站, 碑, 彩虹门, 七彩 dyke road + island, Overture/GloBFP buildings.
// Estimates are marked 【估】 in pipeline/build_saltlake.py and data/saltlake/meta.json.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { pbr } from './materials.js';

const Q = new URLSearchParams(location.search);

// ---------- small geometry helpers ----------
function triPoly(rings, y) {        // rings: {p:[[x,z]..], h:[[..]]} → flat geometry at height y (normal up)
  const toV = (r) => r.map(([x, z]) => new THREE.Vector2(x, -z));
  let outer = toV(rings.p); if (THREE.ShapeUtils.isClockWise(outer)) outer.reverse();
  const holes = (rings.h || []).map(toV).map(h => (THREE.ShapeUtils.isClockWise(h) ? h : h.reverse()));
  const tris = THREE.ShapeUtils.triangulateShape(outer, holes);
  const all = outer.concat(...holes);
  const pos = new Float32Array(all.length * 3);
  all.forEach((v, i) => { pos[i * 3] = v.x; pos[i * 3 + 1] = y; pos[i * 3 + 2] = -v.y; });
  const idx = []; for (const t of tris) idx.push(t[0], t[1], t[2]);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setIndex(idx);
  // triangulateShape returns CCW in (x,-z) → faces +y after the flip? check winding against +y and fix
  const n = new THREE.Vector3(), a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
  if (idx.length) { a.fromArray(pos, idx[0] * 3); b.fromArray(pos, idx[1] * 3); c.fromArray(pos, idx[2] * 3); n.subVectors(c, b).cross(a.clone().sub(b)); if (n.y < 0) { for (let i = 0; i < idx.length; i += 3) { const t = idx[i]; idx[i] = idx[i + 1]; idx[i + 1] = t; } g.setIndex(idx); } }
  const nn = new Float32Array(all.length * 3); for (let i = 0; i < all.length; i++) nn[i * 3 + 1] = 1;
  g.setAttribute('normal', new THREE.BufferAttribute(nn, 3));
  const uv = new Float32Array(all.length * 2); all.forEach((v, i) => { uv[i * 2] = v.x; uv[i * 2 + 1] = v.y; });
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  return g;
}
function walls(ring, y0, y1, closed = true, batter = 0) {   // vertical (or battered) skirt around a ring; uv: metres
  const v = [], n = [], u = []; let acc = 0; const N = ring.length;
  // orientation: outward normal assumes CCW in x/z-up-view; compute signed area to pick side
  let A = 0; for (let i = 0; i < N; i++) { const [x1, z1] = ring[i], [x2, z2] = ring[(i + 1) % N]; A += x1 * z2 - x2 * z1; }
  const s = A > 0 ? 1 : -1;
  for (let i = 0; i < (closed ? N : N - 1); i++) {
    const [ax, az] = ring[i], [bx, bz] = ring[(i + 1) % N], L = Math.hypot(bx - ax, bz - az) || 1;
    const nx = s * (bz - az) / L * -1, nz = s * -(bx - ax) / L * -1;
    const ox = nx * batter, oz = nz * batter;
    v.push(ax, y1, az, ax + ox, y0, az + oz, bx + ox, y0, bz + oz, ax, y1, az, bx + ox, y0, bz + oz, bx, y1, bz);
    for (let q = 0; q < 6; q++) n.push(nx, batter ? 0.3 : 0, nz);
    u.push(acc, y1, acc, y0, acc + L, y0, acc, y1, acc + L, y0, acc + L, y1); acc += L;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(u, 2)); g.computeVertexNormals();
  return g;
}
function ribbon(pts, ys, offs, opts = {}) {
  // pts [[x,z]], ys per point (or number), offs: list of [o0, dy0, o1, dy1] cross-section strips → geometry
  // o > 0 = right of travel direction. uv: u across (metres or 0..1 if opts.unit), v along (metres)
  const out = [];
  const N = pts.length, tang = [], acc = [0];
  for (let i = 0; i < N; i++) {
    const a = pts[Math.max(i - 1, 0)], b = pts[Math.min(i + 1, N - 1)], L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    tang.push([(b[0] - a[0]) / L, (b[1] - a[1]) / L]);
    if (i) acc.push(acc[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
  }
  for (const [o0, d0, o1, d1] of offs) {
    const v = [], uv = [], idx = [];
    for (let i = 0; i < N; i++) {
      const [tx, tz] = tang[i], rx = -tz, rz = tx, y = typeof ys === 'number' ? ys : ys[i];
      v.push(pts[i][0] + rx * o0, y + d0, pts[i][1] + rz * o0, pts[i][0] + rx * o1, y + d1, pts[i][1] + rz * o1);
      const w = Math.hypot(o1 - o0, d1 - d0);
      uv.push(opts.unit ? 0 : 0, acc[i] / (opts.vScale || 1), opts.unit ? 1 : w, acc[i] / (opts.vScale || 1));
      if (i) { const k = (i - 1) * 2; idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); }
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
    // make faces point up/outward: flip if the first normal points down
    if (g.attributes.normal.getY(0) < -0.01 || (Math.abs(g.attributes.normal.getY(0)) < 0.01 && opts.flipWalls)) {
      for (let i = 0; i < idx.length; i += 3) { const t = idx[i]; idx[i] = idx[i + 1]; idx[i + 1] = t; } g.setIndex(idx); g.computeVertexNormals();
    }
    out.push(g);
  }
  return out;
}
const lin = (hex) => new THREE.Color(hex);   // THREE.Color(hex) converts sRGB hex → linear working space

// ---------- procedural tileable ripple normal map (sum of integer-frequency waves → tiles exactly) ----------
function rippleNormals(size = 256, seed = 5) {
  let s = seed; const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  const waves = []; for (let i = 0; i < 28; i++) { const k = 2 + Math.floor(rnd() * 14), a = rnd() * Math.PI * 2;
    const fx = Math.round(Math.cos(a) * k), fy = Math.round(Math.sin(a) * k); if (!fx && !fy) continue;
    waves.push([fx, fy, rnd() * Math.PI * 2, 1 / Math.pow(Math.hypot(fx, fy), 1.3)]); }
  const h = new Float32Array(size * size);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) { let v = 0;
    for (const [fx, fy, p, am] of waves) v += am * Math.sin(2 * Math.PI * (fx * x + fy * y) / size + p); h[y * size + x] = v; }
  const d = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const hx = h[y * size + (x + 1) % size] - h[y * size + (x - 1 + size) % size], hy = h[((y + 1) % size) * size + x] - h[((y - 1 + size) % size) * size + x];
    const nx = -hx * 2.5, ny = -hy * 2.5, L = Math.hypot(nx, ny, 1), i = (y * size + x) * 4;
    d[i] = (nx / L * 0.5 + 0.5) * 255; d[i + 1] = (ny / L * 0.5 + 0.5) * 255; d[i + 2] = (1 / L * 0.5 + 0.5) * 255; d[i + 3] = 255; }
  const t = new THREE.DataTexture(d, size, size); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.generateMipmaps = true;
  t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.needsUpdate = true; return t;
}

// ---------- planar reflection (Reflector.js method, MIT) ----------
class PlanarMirror {
  constructor(renderer, scene, camera, y, scale = 0.5) {
    Object.assign(this, { renderer, scene, camera, y });
    const sz = renderer.getDrawingBufferSize(new THREE.Vector2());
    this.rt = new THREE.WebGLRenderTarget(Math.max(2, sz.x * scale | 0), Math.max(2, sz.y * scale | 0), { type: THREE.HalfFloatType });
    this.rt.texture.generateMipmaps = false;
    this.vcam = new THREE.PerspectiveCamera(); this.texM = new THREE.Matrix4(); this.done = false; this.hide = []; this.show = [];
    const tick = () => { this.done = false; requestAnimationFrame(tick); }; requestAnimationFrame(tick);
  }
  update() {
    if (this.done) return; this.done = true;
    const cam = this.camera, N = new THREE.Vector3(0, 1, 0), P = new THREE.Vector3(0, this.y, 0);
    const cw = new THREE.Vector3().setFromMatrixPosition(cam.matrixWorld);
    if (cw.y <= this.y + 0.05) return;
    const rot = new THREE.Matrix4().extractRotation(cam.matrixWorld);
    const view = new THREE.Vector3(cw.x, 2 * this.y - cw.y, cw.z);
    const look = new THREE.Vector3(0, 0, -1).applyMatrix4(rot).add(cw); look.y = 2 * this.y - look.y;
    const vc = this.vcam; vc.position.copy(view); vc.up.set(0, 1, 0).applyMatrix4(rot); vc.up.y *= -1; vc.lookAt(look);
    vc.far = cam.far; vc.near = cam.near; vc.updateMatrixWorld(); vc.projectionMatrix.copy(cam.projectionMatrix);
    this.texM.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1).multiply(vc.projectionMatrix).multiply(vc.matrixWorldInverse);
    // oblique near plane = water plane (Lengyel), as in Reflector.js
    const plane = new THREE.Plane().setFromNormalAndCoplanarPoint(N, P).applyMatrix4(vc.matrixWorldInverse);
    const clip = new THREE.Vector4(plane.normal.x, plane.normal.y, plane.normal.z, plane.constant), pm = vc.projectionMatrix.elements;
    const q = new THREE.Vector4((Math.sign(clip.x) + pm[8]) / pm[0], (Math.sign(clip.y) + pm[9]) / pm[5], -1, (1 + pm[10]) / pm[14]);
    clip.multiplyScalar(2 / clip.dot(q)); pm[2] = clip.x; pm[6] = clip.y; pm[10] = clip.z + 1 - 0.003; pm[14] = clip.w;
    vc.projectionMatrixInverse.copy(vc.projectionMatrix).invert();
    const r = this.renderer, prevRT = r.getRenderTarget(), prevAuto = r.shadowMap.autoUpdate, prevXR = r.xr.enabled;
    for (const o of this.hide) o.visible = false; for (const o of this.show) o.visible = true;
    r.xr.enabled = false; r.shadowMap.autoUpdate = false;
    r.setRenderTarget(this.rt); r.state.buffers.depth.setMask(true); if (r.autoClear === false) r.clear();
    r.render(this.scene, vc);
    r.xr.enabled = prevXR; r.shadowMap.autoUpdate = prevAuto; r.setRenderTarget(prevRT);
    for (const o of this.hide) o.visible = true; for (const o of this.show) o.visible = false;
  }
  resize(w, h, scale = 0.5) { this.rt.setSize(Math.max(2, w * scale | 0), Math.max(2, h * scale | 0)); }
}

// never let the opt-in strip block the main world: any failure is logged and the city still loads
export async function init(scene, ctx) {
  try { return await build(scene, ctx); } catch (e) { console.error('saltlake init failed', e); return null; }
}

async function build(scene, ctx) {
  const { renderer, camera, base } = ctx;
  const B = base + 'saltlake/', TEXB = B + 'tex/';
  const fj = (f) => fetch(B + f).then(r => r.json());
  const [meta, water, dykes, cw, feats, blds, far] = await Promise.all(['meta.json', 'water.json', 'dykes.json', 'causeway.json', 'features.json', 'buildings.json', 'far.json'].map(fj));
  // backdrop (中条山 ~10–20 km south) needs a longer far plane than the city's 6 km
  camera.far = Math.max(camera.far, 45000); camera.updateProjectionMatrix();
  const root = new THREE.Group(); root.name = 'saltlake'; scene.add(root);
  const loader = new THREE.TextureLoader();
  const tx = (f, srgb, size) => { const t = loader.load(TEXB + f); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(1 / size, 1 / size); t.anisotropy = 8; if (srgb) t.colorSpace = THREE.SRGBColorSpace; return t; };
  const WL = meta.water_level, T = meta.terrain;

  // extend the walkable extent so the player / shot focus can sit over the strip (player height still uses the
  // north grid; walking the strip is round 2)
  if (ctx.world && ctx.world.extent) { const E = ctx.world.extent; E.x1 = Math.max(E.x1, meta.extent.x1); E.z1 = Math.max(E.z1, meta.extent.z1); }

  // ---------- terrain ----------
  const Hs = new Float32Array(await (await fetch(B + T.file)).arrayBuffer());
  {
    const G = meta.ground, nx = T.nx, nz = T.nz, pos = new Float32Array(nx * nz * 3), uv = new Float32Array(nx * nz * 2);
    for (let i = 0; i < nz; i++) for (let j = 0; j < nx; j++) { const k = i * nx + j, x = T.x0 + j * T.step, z = T.z0 + i * T.step;
      pos[k * 3] = x; pos[k * 3 + 1] = Hs[k]; pos[k * 3 + 2] = z; uv[k * 2] = (x - G.x0) / (G.x1 - G.x0); uv[k * 2 + 1] = 1 - (z - G.z0) / (G.z1 - G.z0); }
    const idx = new Uint32Array((nx - 1) * (nz - 1) * 6); let n = 0;
    for (let i = 0; i < nz - 1; i++) for (let j = 0; j < nx - 1; j++) { const a = i * nx + j, b = a + 1, c = a + nx, d = c + 1; idx[n++] = a; idx[n++] = c; idx[n++] = b; idx[n++] = b; idx[n++] = c; idx[n++] = d; }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setIndex(new THREE.BufferAttribute(idx, 1)); g.computeVertexNormals();
    const tex = await loader.loadAsync(B + G.file); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
    const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ map: tex, roughness: 0.95 })); m.receiveShadow = true; root.add(m);
  }

  let farLOD = null;
  // ---------- far backdrop: 中条山 + lake shores (AWS terrarium z12, 100 m grid, chunked LOD) ----------
  {
    const FH = new Float32Array(await (await fetch(B + far.file)).arrayBuffer()), nx = far.nx, nz = far.nz;
    // colour + normal per grid vertex (full-res normals from central differences)
    const col = new Float32Array(nx * nz * 3), nrm = new Float32Array(nx * nz * 3), st = far.step;
    const Hf = (i, j) => FH[Math.min(Math.max(i, 0), nz - 1) * nx + Math.min(Math.max(j, 0), nx - 1)];
    for (let i = 0; i < nz; i++) for (let j = 0; j < nx; j++) { const k = i * nx + j, gx = (Hf(i, j + 1) - Hf(i, j - 1)) / (2 * st), gz = (Hf(i + 1, j) - Hf(i - 1, j)) / (2 * st), L = Math.hypot(gx, 1, gz);
      nrm[k * 3] = -gx / L; nrm[k * 3 + 1] = 1 / L; nrm[k * 3 + 2] = -gz / L; }
    // round 1b: summer 中条山 palette from the 屿境 causeway stills (yj_02_6/03_4): olive farmland belt, teal-green
    // forested slopes, pale grey-green bare rock on steep spurs / gully walls 【估】. Slope from the z12 normals.
    const cc = new THREE.Color();
    const HILL = +(Q.get('hill') ?? 0.8), HL = new THREE.Vector3(-0.5, 0.707, 0.5).normalize().toArray();   // light from the SW (x east, z south)
    const CURV = +(Q.get('curv') ?? 1), cRidge = lin('#a9b3a2'), cGully = lin('#1f3c3a');
    const cFarm = lin('#4a5838'), cFoot = lin('#4f6449'), cSlope = lin('#3f5c4e'), cRock = lin('#8a978c'), cTop = lin('#55695d');
    let sd = 11; const rnd = () => ((sd = (sd * 16807) % 2147483647) / 2147483647);
    for (let k = 0; k < nx * nz; k++) { const e = FH[k] - WL, sl = 1 - nrm[k * 3 + 1];
      if (e < 40) cc.copy(cFarm).lerp(cFoot, rnd() * 0.5);
      else if (e < 220) cc.copy(cFarm).lerp(cFoot, (e - 40) / 180);
      else cc.copy(cFoot).lerp(cSlope, Math.min((e - 220) / 250, 1)).lerp(cTop, Math.max(0, Math.min((e - 800) / 400, 1)));
      if (e > 150) cc.lerp(cRock, Math.min(Math.max((sl - 0.16) / 0.22, 0), 0.85));
      // r3: ridge/gully read from DEM curvature (height above the mean of the 1- and 2-cell rings, metres): the summer
      // stills show pale lit spurs and dark teal gullies on the 中条山 face; smooth vertex colours read as rolling hills.
      if (e > 120 && CURV) { const i = (k / nx) | 0, j = k - i * nx, h = FH[k];
        const r1 = (Hf(i, j + 1) + Hf(i, j - 1) + Hf(i + 1, j) + Hf(i - 1, j)) / 4, r2 = (Hf(i, j + 2) + Hf(i, j - 2) + Hf(i + 2, j) + Hf(i - 2, j) + Hf(i + 2, j + 2) + Hf(i - 2, j - 2) + Hf(i + 2, j - 2) + Hf(i - 2, j + 2)) / 8;
        const cv = (h - r1) * 0.6 + (h - r2) * 0.4, w = Math.min((e - 120) / 200, 1) * CURV;
        if (cv > 0) cc.lerp(cRidge, Math.min(cv / 12, 1) * 0.85 * w);
        else { cc.lerp(cGully, Math.min(-cv / 12, 1) * 0.8 * w); cc.multiplyScalar(1 - Math.min(-cv / 18, 1) * 0.5 * w); }
        // baked hillshade (DEM normals, key from the SW, 45° up): the camera sees the N face, which the real sun leaves in
        // flat shade; the summer stills read the spurs by their W-lit facets 【估】 (?hill=, 0 off)
        const hs = Math.max(0, nrm[k * 3] * HL[0] + nrm[k * 3 + 1] * HL[1] + nrm[k * 3 + 2] * HL[2]);
        cc.multiplyScalar(1 + HILL * w * (hs * 1.5 - 0.95)); }
      col[k * 3] = cc.r; col[k * 3 + 1] = cc.g; col[k * 3 + 2] = cc.b; }
    // chunked LOD (perf on 2-core / SwiftShader): 32-cell chunks, 100 m where a chunk's relief is > 400 m (中条山 face),
    // 200 m for 120–400 m, 400 m on the plain; 40 m skirts hide the T-junction cracks; each chunk is frustum-culled on its own. The planar
    // mirror renders a separate 400 m whole-grid copy (the reflection of a 12–20 km ridge needs no more).
    const chunk = (i0, j0, n, S) => {
      const i1 = Math.min(i0 + n, nz - 1), j1 = Math.min(j0 + n, nx - 1), I = [], J = [];
      for (let i = i0; i < i1; i += S) I.push(i); I.push(i1); for (let j = j0; j < j1; j += S) J.push(j); J.push(j1);
      const P = [], C = [], N = [], idx = [];
      const vert = (i, j, dy) => { const k = i * nx + j; P.push(far.x0 + j * st, FH[k] + dy, far.z0 + i * st); C.push(col[k * 3], col[k * 3 + 1], col[k * 3 + 2]); N.push(nrm[k * 3], nrm[k * 3 + 1], nrm[k * 3 + 2]); return P.length / 3 - 1; };
      const W = J.length; for (const i of I) for (const j of J) vert(i, j, 0);
      for (let a = 0; a < I.length - 1; a++) for (let b = 0; b < W - 1; b++) { const p = a * W + b, q = p + 1, r = p + W, t = r + 1; idx.push(p, r, q, q, r, t); }
      const skirt = (list) => { for (let m = 0; m < list.length - 1; m++) { const [i, j] = list[m], [i2, j2] = list[m + 1];
        const a0 = vert(i, j, 0), b0 = vert(i2, j2, 0), a1 = vert(i, j, -40), b1 = vert(i2, j2, -40); idx.push(a0, a1, b0, b0, a1, b1, a0, b0, a1, b0, b1, a1); } };
      skirt(J.map(j => [I[0], j])); skirt(J.map(j => [I[I.length - 1], j])); skirt(I.map(i => [i, J[0]])); skirt(I.map(i => [i, J[W - 1]]));
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3));
      g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setIndex(idx); g.computeBoundingSphere(); return g; };
    const fineS = +(Q.get('farlod') || 1), CH = 32, farGeos = [];
    for (let i0 = 0; i0 < nz - 1; i0 += CH) for (let j0 = 0; j0 < nx - 1; j0 += CH) {
      let lo = 1e9, hi = -1e9; for (let i = i0; i <= Math.min(i0 + CH, nz - 1); i++) for (let j = j0; j <= Math.min(j0 + CH, nx - 1); j++) { const h = FH[i * nx + j]; if (h < lo) lo = h; if (h > hi) hi = h; }
      if (hi < WL - 1) continue;                                   // fully under the far water sheet
      const rel = hi - Math.max(lo, WL); farGeos.push(chunk(i0, j0, CH, rel > 400 ? fineS : rel > 120 ? Math.max(fineS, 2) : 4)); }   // 100 m on the 中条山 face, 200 m foothills, 400 m plain
    const gMir = chunk(0, 0, Math.max(nx, nz), 4);
    const fm = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1 });
    // backdrop aerial perspective: the scene fog uses the day's visibility (15 km clear default), which would erase a
    // ridge 12–20 km away; the target film shows it clearly through haze → this mesh fogs at 0.3× the density 【估】
    // r3: the veil over 中条山 in the target is teal-blue, not the horizon grey → fog colour pulled toward teal (?fartint=)
    const tealFog = lin('#5f8f93');
    fm.onBeforeCompile = (sh) => { sh.uniforms.uFarFog = { value: +(Q.get('farfog') || 0.14) }; sh.uniforms.uTeal = { value: tealFog }; sh.uniforms.uTint = { value: +(Q.get('fartint') ?? 0.6) };
      sh.fragmentShader = 'uniform float uFarFog, uTint; uniform vec3 uTeal;\n' + sh.fragmentShader.replace('#include <fog_fragment>', '#ifdef USE_FOG\n float fogFactor = 1.0 - exp( - fogDensity * uFarFog * vFogDepth );\n float dayW = clamp( ( fogColor.b - fogColor.r ) / max( fogColor.b, 1e-4 ) * 4.0, 0.0, 1.0 );\n vec3 fc = mix( fogColor, uTeal * dot( fogColor, vec3( 0.2126, 0.7152, 0.0722 ) ) / 0.24, uTint * dayW );\n gl_FragColor.rgb = mix( gl_FragColor.rgb, fc, fogFactor );\n#endif'); };
    fm.userData.hooks = ['slfar'];
    const farMeshes = farGeos.map(g => { const m = new THREE.Mesh(g, fm); m.receiveShadow = false; m.name = 'sl-far'; root.add(m); return m; });
    const mirFar = new THREE.Mesh(gMir, fm); mirFar.visible = false; mirFar.name = 'sl-far-mirror'; root.add(mirFar);
    farLOD = { fine: farMeshes, mir: mirFar };
  }

  // ---------- brine ----------
  const normTex = rippleNormals();
  const mirror = new PlanarMirror(renderer, scene, camera, WL, Q.get('slr') ? +Q.get('slr') : 0.5);
  // Seasons (user 2026-12-02 21:22: hero/default = 屿境 summer look — olive-green ponds, blue-grey mirror lake;
  // everything else only via ?season=). Colours: measured offline from reference stills (not in repo).
  //   summer (default): grid ponds olive/sage (Apr-2024 swatches, per pond), 七彩 pond olive #5e6a4e, open lake body
  //                     dark blue-grey #3f525a with full mirror; ponds keep a weaker mirror (opaque algae brine)
  //   spring: per-pond nearest Apr-2024 ortho swatch (as traced) · qicai: Jul–Aug red/rose/violet (v19) · winter: 硝花 white
  const season = ({ pink: 'qicai', violet: 'qicai' })[Q.get('season')] || Q.get('season') || 'summer';   // ?season=pink|qicai|spring|winter; default summer
  const SUMMER = ['#64725d', '#5c6859', '#717965', '#525d50', '#687265', '#5f6b55'];
  const QICAI = ['#cc2a25', '#b6406b', '#c95779', '#ba5ba7', '#907bc6', '#cd234a', '#6b753e'];
  const hash = (id) => { let h = 7; for (const ch of id) h = (h * 31 + ch.charCodeAt(0)) >>> 0; return h; };
  // r3: the large basins either side of the causeway's north half (P002/P005/P006/P008: > 7 ha, < 700 m from the causeway)
  // are sky mirrors in the summer stills, like the open lake; the small grid ponds and the 七彩 pond stay olive
  const cwl = cw.cl, nearCw = (x, z) => { let d = 1e9; for (let i = 1; i < cwl.length; i++) { const [ax, az] = cwl[i - 1], [bx, bz] = cwl[i], vx = bx - ax, vz = bz - az, t = Math.max(0, Math.min(1, ((x - ax) * vx + (z - az) * vz) / (vx * vx + vz * vz))); d = Math.min(d, Math.hypot(x - ax - vx * t, z - az - vz * t)); } return d; };
  const bigBasin = (p) => { const r = p.p; let A = 0, cx = 0, cz = 0; for (let i = 0; i < r.length; i++) { const [x1, z1] = r[i], [x2, z2] = r[(i + 1) % r.length]; A += x1 * z2 - x2 * z1; cx += x1; cz += z1; }
    return Math.abs(A) / 2 > 7e4 && nearCw(cx / r.length, cz / r.length) < 700; };
  const pondLook = (p) => {   // → [colour, mirror weight 0..1]
    if (season === 'spring') return [p.c, p.k === 'open' ? 1 : 0.75];
    if (season === 'winter') return [p.k === 'open' ? '#8f948f' : '#e2e2de', p.k === 'open' ? 1 : 0.25];
    if (season === 'qicai') return p.k === 'open' ? ['#3f525a', 1] : [QICAI[hash(p.id) % QICAI.length], 0.45];
    if (p.k === 'open' || p.k === 'far') return ['#33525a', 1];   // r3: a touch more teal (offline reference: W lake #276674/#1e3d40 under blue sky)
    if (p.k === 'qicai') return ['#5e6a4e', 0.45];
    if (p.k === 'pond' && Q.get('basins') !== '0' && bigBasin(p)) return ['#33525a', 1];
    return [SUMMER[hash(p.id) % SUMMER.length], 0.6];
  };
  const wg = [];
  const pushW = (g, look) => { const n = g.attributes.position.count, col = new Float32Array(n * 3), mir = new Float32Array(n), c = lin(look[0]);
    for (let i = 0; i < n; i++) { col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b; mir[i] = look[1]; }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.setAttribute('aMir', new THREE.BufferAttribute(mir, 1)); wg.push(g); };
  for (const p of water.ponds) pushW(triPoly(p, WL), pondLook(p));
  for (const p of far.water) pushW(triPoly(p, WL - 0.02), pondLook({ k: 'far', id: 'far' }));   // rest of the lake beyond the strip
  const wmat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.07, metalness: 0, envMapIntensity: 0 });
  const U = { tRefl: { value: mirror.rt.texture }, texM: { value: mirror.texM }, tN: { value: normTex }, uTime: { value: 0 },
    uRip: { value: +(Q.get('rip') || 0.22) }, uBody: { value: +(Q.get('body') || 1.0) }, uMir: { value: 1 }, uMirF: { value: +(Q.get('mirf') || 0.78) }, uMirSat: { value: +(Q.get('mirsat') ?? 0.75) } };
  wmat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, U);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWP; attribute float aMir; varying float vMir;')
      .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvWP = (modelMatrix * vec4(transformed, 1.0)).xyz; vMir = aMir;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
      varying vec3 vWP; varying float vMir; uniform sampler2D tRefl, tN; uniform mat4 texM; uniform float uTime, uRip, uBody, uMir, uMirF, uMirSat; vec3 wN;`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
      {
        vec2 p = vWP.xz;
        vec3 n1 = texture2D(tN, p / 37.0 + vec2(uTime * 0.004, uTime * 0.0023)).xyz * 2.0 - 1.0;
        vec3 n2 = texture2D(tN, p / 11.0 - vec2(uTime * 0.007, -uTime * 0.005)).xyz * 2.0 - 1.0;
        vec3 n3 = texture2D(tN, p / 3.1 + vec2(uTime * 0.013, uTime * 0.011)).xyz * 2.0 - 1.0;
        float open = step(0.95, vMir);
        vec2 d = (n1.xy * 0.5 + n2.xy * 0.35 + n3.xy * 0.15) * uRip * mix(1.0, 0.45, open);
        wN = normalize(vec3(d.x, 1.0, d.y));
        normal = normalize((viewMatrix * vec4(wN, 0.0)).xyz);
      }`)
      .replace('#include <opaque_fragment>', `
      {
        vec3 V = normalize(cameraPosition - vWP);
        float cosT = clamp(dot(V, wN), 0.0, 1.0);
        float F0 = 0.02 + 0.98 * pow(1.0 - cosT, 5.0);
        // 屿境 'sky mirror': the dense, dead-still brine of the open lake reads almost as bright as the sky even at
        // −20…−40° pitch (TARGET.md §1) — far stronger than clean-water Schlick. Artistic floor 【估】, ?mirf= to tune.
        float F = mix(F0, uMirF + (1.0 - uMirF) * F0, step(0.95, vMir)) * vMir;
        vec4 rp = texM * vec4(vWP + vec3(wN.x, 0.0, wN.z) * 2.5, 1.0);
        vec3 R = texture2D(tRefl, rp.xy / rp.w).rgb;
        // r3: brine haze greys the mirrored sky (blue-grey in the stills, not the deep blue of the sky itself) (?mirsat=)
        R = mix(vec3(dot(R, vec3(0.2126, 0.7152, 0.0722))), R, uMirSat);
        // body colour: diffuse lighting already in outgoingLight; brine is dense and shallow, keep uBody of it
        outgoingLight = mix(outgoingLight, outgoingLight * uBody * (1.0 - F) + R * F, uMir);
      }
      #include <opaque_fragment>`);
  };
  wmat.userData.hooks = ['slwater'];
  const wmesh = new THREE.Mesh(mergeGeometries(wg), wmat); wmesh.receiveShadow = true; wmesh.name = 'sl-water';
  if (Q.get('slm') !== '0') wmesh.onBeforeRender = () => mirror.update(); else U.uMir.value = 0;
  if (Q.get('slw') === '0') wmesh.visible = false;
  mirror.hide.push(wmesh); if (farLOD) { mirror.hide.push(...farLOD.fine); mirror.show.push(farLOD.mir); }
  root.add(wmesh);

  // white salt crust rings at the pond rims (matte)
  const cg = []; for (const p of water.ponds) for (const r of p.crust) cg.push(triPoly(r, WL + 0.02));
  const crustMat = new THREE.MeshStandardMaterial({ map: tx('crust_col.jpg', true, 3), normalMap: tx('crust_nor.jpg', false, 3), color: 0xe9e6de, roughness: 0.85 });
  // summer hero look: no white rims in the target stills; rims show in spring / qicai (v19) / winter
  if (cg.length && season !== 'summer') { const m = new THREE.Mesh(mergeGeometries(cg), crustMat); m.receiveShadow = true; root.add(m); }

  // ---------- dykes ----------
  {
    const tops = [], sides = [];
    for (const d of dykes.d) { tops.push(triPoly(d, dykes.top)); sides.push(walls(d.p, dykes.bed, dykes.top, true, 0.9)); for (const h of d.h) sides.push(walls(h, dykes.bed, dykes.top, true, -0.9)); }
    // summer (屿境 stills): dyke crowns read pale grey-beige, not the brown of the CC0 soil albedo → drop the albedo map
    // in summer, keep its normal map; other seasons keep the soil texture
    const topMat = season === 'summer' ? new THREE.MeshStandardMaterial({ normalMap: tx('dyke_nor.jpg', false, 4), color: 0xa9a69b, roughness: 0.95 })
      : new THREE.MeshStandardMaterial({ map: tx('dyke_col.jpg', true, 4), normalMap: tx('dyke_nor.jpg', false, 4), color: 0xcfcdc4, roughness: 0.95 });
    const sideMat = new THREE.MeshStandardMaterial({ map: tx('mud_col.jpg', true, 2.5), normalMap: tx('mud_nor.jpg', false, 2.5), color: 0x8b8a80, roughness: 0.55, side: THREE.DoubleSide });   // wet mud at the waterline
    const mt = new THREE.Mesh(mergeGeometries(tops), topMat), ms = new THREE.Mesh(mergeGeometries(sides), sideMat);
    mt.receiveShadow = ms.receiveShadow = true; mt.castShadow = true; root.add(mt, ms);
  }

  // ---------- causeway ----------
  const cl = cw.cl, cy = cw.y, half = cw.width / 2;
  {
    const S = cw.section, cH = S.carriage / 2;              // ±12 carriageway
    // markings texture: one 15 m repeat across the 24 m carriageway
    const cv = document.createElement('canvas'); cv.width = 256; cv.height = 256; const g2 = cv.getContext('2d');
    g2.clearRect(0, 0, 256, 256);
    const X = (o) => (o + cH) / S.carriage * 256;
    g2.fillStyle = 'rgba(235,235,228,0.95)';
    for (const o of [-cH + 0.4, cH - 0.4]) g2.fillRect(X(o) - 1.6, 0, 3.2, 256);                     // edge lines
    for (const o of [-8, -4, 4, 8]) g2.fillRect(X(o) - 1.4, 0, 2.8, 256 * 6 / 15);                    // dashed lane lines 6/9 m
    g2.fillStyle = 'rgba(226,182,60,0.95)'; g2.fillRect(X(-0.18) - 1.2, 0, 2.4, 256); g2.fillRect(X(0.18) - 1.2, 0, 2.4, 256);  // double yellow
    const mk = new THREE.CanvasTexture(cv); mk.wrapS = THREE.ClampToEdgeWrapping; mk.wrapT = THREE.RepeatWrapping; mk.colorSpace = THREE.SRGBColorSpace; mk.anisotropy = 8;
    const asph = pbr('asphalt_02', 5, { color: 0x8a8a88 });
    asph.onBeforeCompile = (sh) => {
      sh.uniforms.tMk = { value: mk };
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 uvm; varying vec2 vUvm;').replace('#include <uv_vertex>', '#include <uv_vertex>\nvUvm = uvm;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D tMk; varying vec2 vUvm;')
        .replace('#include <map_fragment>', '#include <map_fragment>\n{ vec4 mkc = texture2D(tMk, vUvm); diffuseColor.rgb = mix(diffuseColor.rgb, mkc.rgb, mkc.a * 0.92); }');
    };
    asph.userData.hooks = ['slroad'];
    const [road] = ribbon(cl, cy, [[-cH, 0, cH, 0]]);
    { // uvm: u 0..1 across, v = along / 15 m;  uv: metres for the asphalt tiling
      const n = road.attributes.position.count, uvm = new Float32Array(n * 2), uv = road.attributes.uv.array; let acc = 0;
      for (let i = 0; i < n / 2; i++) { if (i) acc += Math.hypot(cl[i][0] - cl[i - 1][0], cl[i][1] - cl[i - 1][1]);
        uvm[i * 4] = 0; uvm[i * 4 + 1] = acc / 15; uvm[i * 4 + 2] = 1; uvm[i * 4 + 3] = acc / 15;
        uv[i * 4] = 0; uv[i * 4 + 1] = acc; uv[i * 4 + 2] = S.carriage; uv[i * 4 + 3] = acc; }
      road.setAttribute('uvm', new THREE.BufferAttribute(uvm, 2));
    }
    const rm = new THREE.Mesh(road, asph); rm.receiveShadow = true; root.add(rm);
    const b0 = cH, b1 = cH + S.belt, w1 = b1 + S.walk, c1 = half;   // 12, 18, 22, 25
    const kerbMat = new THREE.MeshStandardMaterial({ color: 0xc9c6bf, roughness: 0.8 });
    const grassMat = new THREE.MeshStandardMaterial({ color: 0x55652f, roughness: 0.95 });
    const walkMat = pbr('pavement_04', 3, { color: 0xd8d3ca });
    const crestMat = new THREE.MeshStandardMaterial({ color: 0xd9d6cf, roughness: 0.85 });
    const ripMat = new THREE.MeshStandardMaterial({ map: tx('rip_col.jpg', true, 3), normalMap: tx('rip_nor.jpg', false, 3), color: 0xb0a89c, roughness: 0.95, side: THREE.DoubleSide });
    const wallMat = new THREE.MeshStandardMaterial({ color: 0xe6e4de, roughness: 0.7, side: THREE.DoubleSide });
    const add = (geos, mat, cast = false) => { const m = new THREE.Mesh(mergeGeometries(geos), mat); m.receiveShadow = true; m.castShadow = cast; root.add(m); return m; };
    // kerbs (0.2 m up) and belts / walks on both sides (o>0 = west)
    const KH = 0.2, BH = 0.25;
    add(ribbon(cl, cy, [[b0, 0, b0, KH], [-b0, KH, -b0, 0], [b0, KH, b0 + 0.3, KH], [-b0 - 0.3, KH, -b0, KH], [w1, KH, w1, BH + 0.1], [-w1, BH + 0.1, -w1, KH]]), kerbMat);
    add(ribbon(cl, cy, [[b0 + 0.3, KH, b1, BH], [-b1, BH, -b0 - 0.3, KH]]), grassMat);
    add(ribbon(cl, cy, [[b1, KH, w1, KH], [-w1, KH, -b1, KH]], { vScale: 1 }), walkMat);
    add(ribbon(cl, cy, [[w1, BH + 0.1, c1, BH + 0.1], [-c1, BH + 0.1, -w1, BH + 0.1]]), crestMat);
    const drop = meta.water_level - 1.2;
    // west: riprap slope 1:1.5 down to the bed 【估】; east: vertical white retaining wall + 0.9 m parapet (target stills)
    const rip = ribbon(cl, cy.map(y => y), [[c1, BH + 0.1, c1 + 1.5 * 5, BH + 0.1 - 5]]);
    add(rip, ripMat);
    const wallE = ribbon(cl, cy, [[-c1, BH + 0.1 + 0.9, -c1, drop - cy[0]], [-c1 + 0.25, BH + 0.1, -c1 + 0.25, BH + 1.0], [-c1, BH + 1.0, -c1 + 0.25, BH + 1.0]]);
    add(wallE, wallMat);
    // lamps (both carriageway edges, ≈36 m 【估】) — instanced pole + arm + head
    const st = cw.lamps, N = st.length * 2;
    const poleG = new THREE.CylinderGeometry(0.09, 0.14, 11, 8); poleG.translate(0, 5.5, 0);
    const armG = new THREE.BoxGeometry(2.4, 0.08, 0.08); armG.translate(-1.2, 10.8, 0);
    const headG = new THREE.BoxGeometry(0.8, 0.14, 0.35); headG.translate(-2.3, 10.72, 0);
    const poleMat = new THREE.MeshStandardMaterial({ color: 0xb9bcbf, roughness: 0.45, metalness: 0.6 });
    const headMat = new THREE.MeshStandardMaterial({ color: 0x8e9296, roughness: 0.4, metalness: 0.5, emissive: 0xffe2b0, emissiveIntensity: 0 });
    const im = [new THREE.InstancedMesh(poleG, poleMat, N), new THREE.InstancedMesh(armG, poleMat, N), new THREE.InstancedMesh(headG, headMat, N)];
    const at = (s) => { let acc = 0; for (let i = 1; i < cl.length; i++) { const L = Math.hypot(cl[i][0] - cl[i - 1][0], cl[i][1] - cl[i - 1][1]);
      if (acc + L >= s) { const t = (s - acc) / L; return [cl[i - 1][0] + (cl[i][0] - cl[i - 1][0]) * t, cy[i - 1] + (cy[i] - cy[i - 1]) * t, cl[i - 1][1] + (cl[i][1] - cl[i - 1][1]) * t, (cl[i][0] - cl[i - 1][0]) / L, (cl[i][1] - cl[i - 1][1]) / L]; } acc += L; }
      const k = cl.length - 1; return [cl[k][0], cy[k], cl[k][1], 0, 1]; };
    const M = new THREE.Matrix4(), q = new THREE.Quaternion(), sc = new THREE.Vector3(1, 1, 1); let k = 0;
    for (const s of st) for (const side of [1, -1]) {
      const [x, y, z, tx_, tz_] = at(s), rx = -tz_, rz = tx_, o = side * (b0 + 0.9);
      const ang = Math.atan2(-rz * side, -rx * side);   // arm points toward the road
      q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.atan2(rz * side, -rx * side) );
      M.compose(new THREE.Vector3(x + rx * o, y + KH, z + rz * o), q, sc);
      for (const m of im) m.setMatrixAt(k, M); k++; void ang;
    }
    for (const m of im) { m.castShadow = true; m.receiveShadow = true; root.add(m); }
    // trees: 4 rows (2 per green belt) every 7 m 【估】, two species-ish shapes
    const rows = [b0 + 1.6, b1 - 1.6, -b0 - 1.6, -b1 + 1.6], trees = [];
    let rs = 9; const rnd = () => ((rs = (rs * 16807) % 2147483647) / 2147483647);
    for (const o of rows) for (let s = 4 + (o > 0 ? 0 : 3.5); s < cw.length - 3; s += cw.tree_spacing) trees.push([o, s + (rnd() - 0.5) * 1.2, 0.8 + rnd() * 0.45]);
    const trunkG = new THREE.CylinderGeometry(0.12, 0.18, 2.6, 6); trunkG.translate(0, 1.3, 0);
    const crownG = new THREE.IcosahedronGeometry(1.9, 2); crownG.scale(1, 1.1, 1); crownG.translate(0, 3.9, 0);
    { const p = crownG.attributes.position; for (let i = 0; i < p.count; i++) { const f = 1 + 0.16 * Math.sin(p.getX(i) * 3.1 + p.getZ(i) * 2.3) * Math.cos(p.getY(i) * 2.7) + 0.09 * Math.sin(p.getX(i) * 7.3 - p.getY(i) * 6.1 + p.getZ(i) * 5.7); p.setXYZ(i, p.getX(i) * f, p.getY(i), p.getZ(i) * f); } crownG.computeVertexNormals(); }
    const trunkMat = new THREE.MeshStandardMaterial({ color: 0x5b4a3b, roughness: 0.9 });
    const crownMat = new THREE.MeshStandardMaterial({ color: 0x4f6a2e, roughness: 0.9 });   // r1b: smooth lumpy crowns (flat-shaded d1 read as low-poly at eye level)
    // r3: leaf canopies scatter sky light through: add a fraction of the zenith irradiance to every crown normal, so the
    // undersides seen from below are dim green, not black (?crownfill=, 0 = r2)
    crownMat.onBeforeCompile = (sh) => { sh.uniforms.uFill = { value: +(Q.get('crownfill') ?? 1.0) };
      sh.fragmentShader = 'uniform float uFill;\n' + sh.fragmentShader.replace('#include <lights_fragment_maps>', '#include <lights_fragment_maps>\n#if defined( USE_ENVMAP ) && defined( STANDARD )\n iblIrradiance += uFill * getIBLIrradiance( normalize( ( viewMatrix * vec4( 0.0, 1.0, 0.0, 0.0 ) ).xyz ) );\n#endif'); };
    crownMat.userData.hooks = ['slcrown'];
    const ti = new THREE.InstancedMesh(trunkG, trunkMat, trees.length), ci = new THREE.InstancedMesh(crownG, crownMat, trees.length);
    const col = new THREE.Color();
    trees.forEach(([o, s, f], i) => { const [x, y, z, tx_, tz_] = at(Math.max(0, s)); const rx = -tz_, rz = tx_;
      q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), rnd() * 6.28); M.compose(new THREE.Vector3(x + rx * o, y + BH, z + rz * o), q, new THREE.Vector3(f, f, f));
      ti.setMatrixAt(i, M); ci.setMatrixAt(i, M); ci.setColorAt(i, col.setHSL(0.2 + rnd() * 0.06, 0.38 + rnd() * 0.15, 0.2 + rnd() * 0.07)); });
    for (const m of [ti, ci]) { m.castShadow = true; m.receiveShadow = true; root.add(m); }
  }

  // ---------- platform (观景台), 驿站, 碑 ----------
  {
    const P = feats.platform, y = P.y;
    const top = triPoly({ p: P.p, h: [] }, y + 0.25 + 0.1);
    const pave = pbr('large_grey_tiles', 1.2, { color: 0xc9c5bd });
    const m = new THREE.Mesh(top, pave); m.receiveShadow = true; root.add(m);
    const wl = new THREE.Mesh(walls(P.p, meta.water_level - 1.2, y + 0.35), new THREE.MeshStandardMaterial({ color: 0xbdb7ac, roughness: 0.85, side: THREE.DoubleSide }));
    wl.receiveShadow = true; root.add(wl);
    // railing along the arc: posts every 2 m + top rail
    const arc = P.p.slice(1, -1); const posts = [];
    for (let i = 1; i < arc.length; i++) { const [ax, az] = arc[i - 1], [bx, bz] = arc[i], L = Math.hypot(bx - ax, bz - az);
      for (let s = 0; s < L; s += 2) posts.push([ax + (bx - ax) * s / L, az + (bz - az) * s / L]); }
    const pg = new THREE.BoxGeometry(0.12, 1.1, 0.12); pg.translate(0, 0.55, 0);
    const railMat = new THREE.MeshStandardMaterial({ color: 0x7c8086, roughness: 0.4, metalness: 0.7 });
    const pi = new THREE.InstancedMesh(pg, railMat, posts.length); const M = new THREE.Matrix4();
    posts.forEach(([x, z], i) => { M.makeTranslation(x, y + 0.35, z); pi.setMatrixAt(i, M); }); pi.castShadow = true; root.add(pi);
    const curve = new THREE.CatmullRomCurve3(arc.map(([x, z]) => new THREE.Vector3(x, y + 0.35 + 1.1, z)));
    root.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 200, 0.05, 5, false), railMat));
    // grass beds with trees 【估 from target stills】: three rounded rectangles on a ring at 0.55 R
    const [ex, ez] = P.edge, [tx_, tz_] = P.t, [wx, wz] = P.w;
    const bedMat = new THREE.MeshStandardMaterial({ color: 0x4f6a2a, roughness: 0.95 });
    for (const a of [0.55, 1.57, 2.6]) {
      const cx = ex + tx_ * Math.cos(a) * P.r * 0.55 + wx * Math.sin(a) * P.r * 0.55, cz = ez + tz_ * Math.cos(a) * P.r * 0.55 + wz * Math.sin(a) * P.r * 0.55;
      const bed = new THREE.Mesh(new THREE.BoxGeometry(14, 0.45, 5), bedMat); bed.position.set(cx, y + 0.35 + 0.22, cz);
      bed.rotation.y = Math.atan2(-(tz_ * -Math.sin(a) + wz * Math.cos(a)), (tx_ * -Math.sin(a) + wx * Math.cos(a))); bed.receiveShadow = bed.castShadow = true; root.add(bed);
    }
    const S = feats.stele; const st = new THREE.Mesh(new THREE.BoxGeometry(S.w, S.h, S.d), new THREE.MeshStandardMaterial({ color: 0xd8d2c6, roughness: 0.6 }));
    st.position.set(S.x, y + 0.35 + S.h / 2, S.z); st.rotation.y = Math.atan2(tx_, tz_); st.castShadow = true; root.add(st);
    const Yz = feats.yizhan; const yz = new THREE.Group();
    const body = new THREE.Mesh(new THREE.BoxGeometry(Yz.w, Yz.h, Yz.d), new THREE.MeshStandardMaterial({ color: 0xefeeea, roughness: 0.7 })); body.position.y = Yz.h / 2;
    const roof = new THREE.Mesh(new THREE.BoxGeometry(Yz.w + 0.8, 0.35, Yz.d + 0.8), new THREE.MeshStandardMaterial({ color: 0x3f6e9e, roughness: 0.5 })); roof.position.y = Yz.h + 0.17;
    yz.add(body, roof); yz.position.set(Yz.x, y + 0.35, Yz.z); yz.rotation.y = Math.atan2(tx_, tz_); yz.traverse(o => { o.castShadow = o.receiveShadow = true; }); root.add(yz);
  }

  // ---------- 七彩 dyke road, 彩虹门, island, ring road ----------
  {
    const D = feats.dykeroad, y = D.y, hw = D.w / 2;
    const roadMat = pbr('asphalt_02', 5, { color: 0x7d7c79 });
    const bankMat = new THREE.MeshStandardMaterial({ map: tx('dyke_col.jpg', true, 4), color: 0xcbbfa8, roughness: 0.95, side: THREE.DoubleSide });
    const trackMat = new THREE.MeshStandardMaterial({ color: 0x2f7a46, roughness: 0.8 });   // green strip seen in the target stills
    const add = (geos, mat) => { const m = new THREE.Mesh(mergeGeometries(geos), mat); m.receiveShadow = true; root.add(m); };
    add(ribbon(D.p, y, [[-hw + 3, 0, hw - 3, 0]], {}), roadMat);
    add(ribbon(D.p, y, [[hw - 3, 0.05, hw, 0.05]]), trackMat);
    add(ribbon(D.p, y, [[-hw, 0.05, -hw + 3, 0.05]]), new THREE.MeshStandardMaterial({ color: 0xcfc8bb, roughness: 0.85 }));
    add(ribbon(D.p, y, [[hw, 0.05, hw + 3, meta.water_level - 1.2 - y], [-hw - 3, meta.water_level - 1.2 - y, -hw, 0.05]]), bankMat);
    const I = feats.island;
    const it = new THREE.Mesh(triPoly(I, I.y), new THREE.MeshStandardMaterial({ map: tx('dyke_col.jpg', true, 5), color: 0xb9b59d, roughness: 0.95 }));
    it.receiveShadow = true; root.add(it);
    const iw = new THREE.Mesh(walls(I.p, meta.water_level - 1.2, I.y), bankMat); root.add(iw);
    add(ribbon(feats.ringroad.p, I.y + 0.04, [[-3.5, 0, 3.5, 0]]), roadMat);
    // 彩虹门: two white arches across the road (span ~55 m, rise 24 m 【估】)
    const A = feats.arch; const p0 = D.p[0], p1 = D.p[Math.min(3, D.p.length - 1)];
    const dx = p1[0] - p0[0], dz = p1[1] - p0[1], L = Math.hypot(dx, dz), ax = -dz / L, az = dx / L;
    const archMat = new THREE.MeshStandardMaterial({ color: 0xf3f3f0, roughness: 0.35, metalness: 0.1 });
    for (const [span, rise, off, r] of [[A.span, A.rise, 0, 0.9], [A.span * 0.62, A.rise * 0.72, 4.5, 0.6]]) {
      const pts = []; for (let i = 0; i <= 40; i++) { const t = i / 40, s = (t - 0.5) * span; pts.push(new THREE.Vector3(A.x + ax * s + dx / L * off, y + rise * (1 - Math.pow(2 * t - 1, 2)), A.z + az * s + dz / L * off)); }
      const m = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 80, r, 10, false), archMat); m.castShadow = true; root.add(m);
    }
  }

  // ---------- buildings (Overture footprints + GloBFP heights; white walls, grey flat roofs) ----------
  {
    const wallsG = [], roofs = [];
    for (const b of blds.b) { const y0 = b.y - 1, y1 = b.y + b.h; wallsG.push(walls(b.p, y0, y1)); roofs.push(triPoly({ p: b.p, h: [] }, y1)); }
    if (wallsG.length) {
      const wm = new THREE.Mesh(mergeGeometries(wallsG), new THREE.MeshStandardMaterial({ color: 0xe8e5de, roughness: 0.8, side: THREE.DoubleSide }));
      const rm = new THREE.Mesh(mergeGeometries(roofs), new THREE.MeshStandardMaterial({ color: 0x9fa3a6, roughness: 0.7 }));
      for (const m of [wm, rm]) { m.castShadow = m.receiveShadow = true; root.add(m); }
    }
  }

  // ---------- 池神庙 + 中禁门 silhouettes (north shore; round 1b) ----------
  // Positions: 三大殿 110.99943E 35.00831N, 中禁门 110.99764E 35.00864N (assets/saltlake/REPORT.md). Massing only, from
  // public photos/aerials: high brick terrace on the 卧云岗 lake bank, three single-eave hip-gable halls side by side facing
  // the lake (south), dark grey tile roofs, red-brown walls. All dimensions 【估】; detail model is a later round.
  if (Q.get('slt') !== '0') {
    const O = meta.origin, LAT0 = O.lat, MXd = Math.cos(LAT0 * Math.PI / 180) * 111320, MYd = 110574 + (111694 - 110574) * Math.sin(LAT0 * Math.PI / 180) ** 2;
    const ll = (lon, lat) => [(lon - O.lon) * MXd, -(lat - LAT0) * MYd];
    const hAt = ctx.heightAt || (() => 0);
    const hip = (w, d, h, ov) => {   // hipped roof over a w×d (x×z) footprint, eaves overhang ov, apex h; base at y=0
      const W = w / 2 + ov, D = d / 2 + ov, r = Math.max(W - D, 0.5) ;
      const v = [-W, 0, -D, W, 0, -D, W, 0, D, -W, 0, D, -r, h, 0, r, h, 0];
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3));
      g.setIndex([0, 4, 5, 0, 5, 1, 1, 5, 2, 2, 5, 4, 2, 4, 3, 3, 4, 0]); const ng = g.toNonIndexed(); ng.computeVertexNormals(); return ng; };
    const brick = new THREE.MeshStandardMaterial({ color: 0x8d8a84, roughness: 0.9 });
    const wallR = new THREE.MeshStandardMaterial({ color: 0x7b3a2c, roughness: 0.8 });
    const tile = new THREE.MeshStandardMaterial({ color: 0x40464a, roughness: 0.6, side: THREE.DoubleSide });
    const temple = new THREE.Group(); temple.name = 'chishen-miao';
    const box = (w, h, d, mat, x, y, z) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat); m.position.set(x, y + h / 2, z); m.castShadow = m.receiveShadow = true; temple.add(m); return m; };
    { const [x, z] = ll(110.99943, 35.00831), g0 = Math.min(hAt(x - 50, z), hAt(x + 50, z), hAt(x, z - 30), hAt(x, z + 30)), TH = 5.5, ty = g0 + TH;
      box(118, TH + 2, 64, brick, x, g0 - 2, z);                                        // terrace (rammed earth + brick face)
      box(30, 2.2, 10, brick, x, g0 - 1, z + 36);                                        // front stair block
      for (const [dx, w, d, hw, hr] of [[-36, 24, 16, 7.0, 7.5], [0, 27, 17, 7.8, 8.4], [36, 24, 16, 7.0, 7.5]]) {
        box(w + 4, 1.0, d + 4, brick, x + dx, ty, z);                                   // 台基
        box(w, hw, d, wallR, x + dx, ty + 1.0, z);                                      // walls / colonnade mass
        const r = new THREE.Mesh(hip(w, d, hr, 2.6), tile); r.position.set(x + dx, ty + 1.0 + hw, z); r.castShadow = true; temple.add(r);
      }
    }
    { const [x, z] = ll(110.99764, 35.00864), g0 = hAt(x, z);
      box(16, 1.0, 9, brick, x, g0, z); box(14, 6.0, 7, wallR, x, g0 + 1.0, z);
      const r = new THREE.Mesh(hip(14, 7, 4.6, 1.8), tile); r.position.set(x, g0 + 7.0, z); r.castShadow = true; temple.add(r); }
    root.add(temple);
  }

  // ---------- cumulus deck (round-1 "worst gap" fix: the mirror had no clouds to reflect) ----------
  // A lit, alpha-mapped plane at ~1.8 km: shows in the sky AND in the planar reflection, so the brine gets the bright
  // cloud highlights + local contrast of the target film. Tileable fbm (integer-frequency value noise), 9 km tile.
  // Opt-out ?slc=0. Cover 0.45 【估, from target stills】. Scene-level look (sky) belongs to lighting.js; this is
  // only active with ?sl=1 and is a proposal to move there.
  if (Q.get('slc') !== '0') {
    const S = 256, a = new Uint8Array(S * S * 4); let sd = 3; const rnd = () => ((sd = (sd * 16807) % 2147483647) / 2147483647);
    const oct = [[4, 0.5], [8, 0.25], [16, 0.14], [32, 0.07], [64, 0.04]].map(([f, w]) => { const g = new Float32Array(f * f); for (let i = 0; i < g.length; i++) g[i] = rnd(); return [f, w, g]; });
    const sm = (t) => t * t * (3 - 2 * t), cover = +(Q.get('cloud') || 0.45);
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { let v = 0;
      for (const [f, w, g] of oct) { const fx = x / S * f, fy = y / S * f, x0 = Math.floor(fx), y0 = Math.floor(fy), tx = sm(fx - x0), ty = sm(fy - y0);
        const G = (i, j) => g[((j % f) + f) % f * f + ((i % f) + f) % f];
        v += w * ((G(x0, y0) * (1 - tx) + G(x0 + 1, y0) * tx) * (1 - ty) + (G(x0, y0 + 1) * (1 - tx) + G(x0 + 1, y0 + 1) * tx) * ty); }
      const d = Math.min(Math.max((v - (1 - cover) * 0.5 - 0.2) / 0.18, 0), 1), i = (y * S + x) * 4;
      a[i] = a[i + 1] = a[i + 2] = Math.round(d * 255); a[i + 3] = 255; }
    const t = new THREE.DataTexture(a, S, S); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true;
    const SZ = 60000; t.repeat.set(SZ / 9000, SZ / 9000);
    const cm = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, alphaMap: t, transparent: true, depthWrite: false, side: THREE.DoubleSide, emissive: 0xdfe6ee, emissiveIntensity: 0, fog: true });
    // r3: real cumulus sits in clearer air than the ground haze: with the scene fog (15 km visibility) the deck was
    // fog-grey beyond ~5 km, so the low sky band and its reflection in the west/east lake had no clouds (?cloudfog=)
    cm.onBeforeCompile = (sh) => { sh.uniforms.uCF = { value: +(Q.get('cloudfog') ?? 0.15) };
      sh.fragmentShader = 'uniform float uCF;\n' + sh.fragmentShader.replace('#include <fog_fragment>', '#ifdef USE_FOG\n float fogFactor = 1.0 - exp( - fogDensity * uCF * vFogDepth );\n gl_FragColor.rgb = mix( gl_FragColor.rgb, fogColor, fogFactor );\n#endif'); };
    cm.userData.hooks = ['slcloud'];
    const cloud = new THREE.Mesh(new THREE.PlaneGeometry(SZ, SZ), cm); cloud.rotation.x = -Math.PI / 2; cloud.position.set(1800, 1800, 2400); cloud.renderOrder = -1;
    cloud.castShadow = false; cloud.receiveShadow = false; root.add(cloud);
    // underside brightness: tie the emissive to the sun so the deck reads white at noon and warm-dim at dusk
    const tickC = () => { const L = ctx.lighting; if (L && L.sunI !== undefined) { cm.emissive.copy(L.sunCol || cm.emissive); cm.emissiveIntensity = (+(Q.get('cloudE') || 0.4)) * L.sunI + 0.02; } requestAnimationFrame(tickC); };
    requestAnimationFrame(tickC);
  }

  (window.__yhRegister || ctx.lighting?.register?.bind(ctx.lighting))?.(root);
  // Guard (2026-12-02): gi.js patches ShaderChunk.lights_fragment_begin to declare yhProbeOcc/yhProbeIn, but CSM's
  // setupMaterial swaps that chunk for its own copy, so CSM materials fail to compile ("yhProbeOcc undeclared").
  // Our materials get harmless globals (a local declaration, if present, shadows them). Not touching lighting/gi.
  const seen = new Set();
  root.traverse((o) => { if (!o.material || seen.has(o.material)) return; const m = o.material; seen.add(m); const prev = m.onBeforeCompile;
    m.onBeforeCompile = (sh, r) => { prev.call(m, sh, r); sh.fragmentShader = 'vec3 yhProbeOcc = vec3( 1.0 ); float yhProbeIn = 0.0;\n' + sh.fragmentShader; };
    const pk = m.customProgramCacheKey.bind(m); m.customProgramCacheKey = () => pk() + ':slfix'; m.needsUpdate = true; });
  addEventListener('resize', () => { const s = renderer.getDrawingBufferSize(new THREE.Vector2()); mirror.resize(s.x, s.y); });
  const t0 = performance.now();
  const tick = () => { U.uTime.value = (performance.now() - t0) / 1000; requestAnimationFrame(tick); }; requestAnimationFrame(tick);
  window.__sl = { root, mirror, meta, U };
  return root;
}
