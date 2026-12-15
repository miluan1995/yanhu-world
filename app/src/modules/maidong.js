// veg-kit-4 · 麦冬 (Ophiopogon japonicus, 细叶麦冬 as bought by 运城市园林绿化服务中心 2024) ground cover — own code, MIT like the repo.
// Procedural only: no texture files, no photo pixels (the existing ve_maidong.glb leaf card is NOT used).
// Real numbers (work/veg-kit-4/RESEARCH.md): leaves basal, tufted, 10–50 cm × 1.5–3.5 mm (FOC / 中国植物志), arching clump 20–30 cm
// (MBG / NParks), planted 49–81 丛/m² with 3–5 芽/丛 (tender lists) → clump grid .13 m (≈ 59 丛/m²), 14 leaves drawn per clump
// 【估, budget】, leaf 18–32 cm × 3 mm, mound top ≈ 15–22 cm 【估】. Used in 运城 渠化岛 / 道路绿地 to cover bare soil; here in
// concrete tree pits (树池) and along planter / bed edges (花坛边缘, 濮阳 use list) 【推断 placement】.
// Methods (no code copied): GoT GDC 2021 (per-blade procedural curve in the vertex shader, clump-driven variation), HZD GDC 2018
// (last LOD = shrink, no animation), FC5 GDC 2018 (last LOD hands off to a ground colour that matches the cover).
// Draws: 2 — full clumps ≤ MD.lod m (24 leaves × 3 segments, leaves 7–24 shrink away toward MD.lod) and a light LOD beyond (6 leaves ×
// 2 segments, wider) whose leaves shrink away 30 → 40 m while the ground quad under each clump grows into the canopy-mean patch;
// beyond 40 m only every 3rd clump is kept, as a quad ×1.8. A dark under-canopy quad sits under every clump (soil shows only
// in the gaps). CPU partitions the clump list when the camera moved > 2 m (sorted by distance).
import * as THREE from 'three';
import { WIND } from '../wind.js';

export const MD = { grid: 0.13, leaves: 24, segs: 3, lod: 14, fleaves: 6, len: [0.16, 0.28], width: 0.003, near: 40, fade0: 30, far: 150, wk: 1.8,
  // colours (linear albedo) 【估: deep green strap leaves, darker base, slightly yellower tip; no photo pixels】
  base: [0.018, 0.032, 0.012], mid: [0.034, 0.062, 0.020], tip: [0.060, 0.090, 0.030] };

let SEED = 1;
const rnd = () => ((SEED = (SEED * 16807) % 2147483647) / 2147483647);

// ---------- placement ----------
/** Concrete tree pit: jittered .13 m grid inside a square (size m, inner edge), trunk hole radius r. y = soil top. */
export function pitClumps(cx, y, cz, size = 1.5, hole = 0.18, seed = 7, rot = 0) {
  SEED = seed * 7919 + 13; const out = [], g = MD.grid, h = size / 2 - 0.05, cr = Math.cos(rot), sr = Math.sin(rot);
  for (let a = -h; a <= h + 1e-6; a += g) for (let b = -h; b <= h + 1e-6; b += g) {
    const u = Math.max(-h, Math.min(h, a + (rnd() - 0.5) * g * 0.7)), v = Math.max(-h, Math.min(h, b + (rnd() - 0.5) * g * 0.7));
    if (Math.hypot(u, v) < hole + 0.04) continue;
    out.push([cx + u * cr - v * sr, y, cz + u * sr + v * cr, rnd(), 0.85 + 0.3 * rnd()]); }
  return out;
}
/** Band along a closed or open polyline (pts [[x, y, z], …]) on its LEFT side (walking a→b), from inset to inset + band m; inside=true orients a closed one inward. */
export function edgeClumps(pts, band = 0.32, inset = 0.06, seed = 11, closed = true, inside = false) {
  if (inside && closed) { let A = 0; for (let k = 0; k < pts.length; k++) { const a = pts[k], b = pts[(k + 1) % pts.length]; A += a[0] * b[2] - b[0] * a[2]; }
    if (A < 0) pts = pts.slice().reverse(); }   // inside: orient so the left side is the polygon's interior (positive x·z area)
  SEED = seed * 104729 + 7; const out = [], g = MD.grid, n = pts.length;
  for (let k = 0; k < (closed ? n : n - 1); k++) {
    const a = pts[k], b = pts[(k + 1) % n], dx = b[0] - a[0], dz = b[2] - a[2], L = Math.hypot(dx, dz); if (L < 1e-3) continue;
    const tx = dx / L, tz = dz / L, nx = -tz, nz = tx;   // left normal (x → z): (−tz, tx)
    for (let s = g * 0.5; s < L; s += g) for (let w = inset + g * 0.5; w < inset + band; w += g) {
      const ss = s + (rnd() - 0.5) * g * 0.7, ww = w + (rnd() - 0.5) * g * 0.5, f = ss / L;
      out.push([a[0] + tx * ss + nx * ww, a[1] + (b[1] - a[1]) * f, a[2] + tz * ss + nz * ww, rnd(), 0.8 + 0.35 * rnd()]); } }
  return out;
}

// ---------- mesh ----------
// instance: aP (x, y, z) + aS (seed, scale). Leaf vertex: position = (leaf index, t along, side); leaves arch under a constant
// curvature (angle φ(s) = α − κ·s, closed form) from 50–80° at the base to −10…−40° at the tip; outer leaves start lower.
function leafGeometry(nl, segs, quad) {
  const P = [], I = [];
  for (let l = 0; l < nl; l++) { const o = P.length / 3;
    for (let k = 0; k < segs; k++) { const t = k / segs; P.push(l, t, -1, l, t, 1); }
    P.push(l, 1, 0);
    for (let k = 0; k < segs - 1; k++) { const a = o + k * 2; I.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    const a = o + (segs - 1) * 2; I.push(a, a + 1, a + 2); }
  if (quad) { const o = P.length / 3; P.push(-1, 0, 0, -1, 1, 0, -1, 2, 0, -1, 3, 0); I.push(o, o + 2, o + 1, o, o + 3, o + 2); }   // ground quad corners (leaf = −1)
  const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(P.map((_, k) => (k % 3 === 1 ? 1 : 0)), 3)); g.setIndex(I); g.instanceCount = 0;
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e7); return g;
}
const glf = (v) => { const t = String(+v); return /[.e]/.test(t) ? t : t + '.0'; };
function mdMaterial(U, far) {
  const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.62, metalness: 0, side: THREE.DoubleSide });
  m.name = far ? 've-maidong-far' : 've-maidong'; m.userData.hooks = ['maidong'];
  m.onBeforeCompile = (sh) => { Object.assign(sh.uniforms, U);
    sh.vertexShader = `uniform vec3 uMdCam; uniform vec4 uMdP; uniform vec4 uWind; uniform vec3 uMdC0; uniform vec3 uMdC1; uniform vec3 uMdC2; attribute vec3 aP; attribute vec2 aS; varying vec3 vMdCol;
      float mdH( float x ) { return fract( sin( x * 127.1 + 311.7 ) * 43758.5453 ); }
      ` + sh.vertexShader.replace('#include <beginnormal_vertex>', `vec3 mdPos; vec3 objectNormal; {
        float li = position.x, t = position.y, sd = position.z, sdd = aS.x * 97.0, d = length( aP - uMdCam );
        float grow = smoothstep( uMdP.y * 0.3, uMdP.y, d );   // ground quad: 0 near (soil shows between clumps) → full by the fade
        float shrink = 1.0 - smoothstep( uMdP.y, uMdP.x, d );   // leaves shrink away fade0 → near
        ${far ? '' : `shrink *= 1.0 - step( ${glf(MD.fleaves - 0.5)}, position.x ) * smoothstep( ${glf(MD.lod * 0.6)}, ${glf(MD.lod)}, d );   // leaves 7–24 go before the light LOD takes over`}
        vec3 mean = mix( uMdC1, uMdC2, 0.35 ) * 0.62;   // canopy mean incl. self-shadow 【估】
        if ( li < -0.5 ) {   // ground quad (corner index in t), half a grid cell, a little lift above the soil
          float qa = t * 1.5708 + aS.x * 6.2832, r = ${glf(MD.grid)} * mix( mix( 0.58, 0.8, grow ), 1.45, step( uMdP.x, d ) );
          mdPos = aP + vec3( cos( qa ) * r, 0.012 + 0.03 * grow, sin( qa ) * r ); objectNormal = vec3( 0.0, 1.0, 0.0 );
          vMdCol = mix( mix( uMdC0, uMdC1, 0.6 ) * 0.9, mean, grow ) * ( 0.85 + 0.3 * aS.x );   // dark under-canopy (old leaf bases / litter) → canopy mean
        } else {
          float h1 = mdH( sdd + li * 1.731 ), h2 = mdH( sdd + li * 2.917 + 0.3 ), h3 = mdH( sdd + li * 4.13 + 0.7 );
          float ring = fract( li * 0.618 + aS.x );   // 0 = inner (upright) … 1 = outer (low, drooping)
          float yaw = li * 2.39996 + aS.x * 6.2832 + ( h1 - 0.5 ) * 0.6;
          vec2 dir = vec2( cos( yaw ), sin( yaw ) );
          float L = mix( ${glf(MD.len[0])}, ${glf(MD.len[1])}, h2 ) * aS.y * mix( 1.0, 0.85, ring ) * shrink;
          float al = mix( 1.25, 0.8, ring ) + ( h3 - 0.5 ) * 0.25;   // base elevation rad (72° inner → 46° outer)
          float ka = mix( 0.5, 1.2, ring ) + 0.3 * h1;                 // total bend over the leaf: tip ≈ 35° up (inner) … −30° (outer, arching over)
          // wind: the tip of a long leaf sways most (one wind, wind.js uWind)
          vec2 D = uWind.xy; float v = uWind.z, tt = uWind.w; float sw = 0.02 * min( v, 8.0 ) * sin( 2.1 * tt + sdd + li ) * t * t;
          float s = t, phi = al - ka * s, kk = max( ka, 1e-3 );
          float x = ( sin( al ) - sin( phi ) ) / kk, y = ( cos( phi ) - cos( al ) ) / kk;   // ∫cos φ, ∫sin φ
          vec2 r0 = dir * 0.012 * ( 0.4 + ring );
          vec3 sp = vec3( r0.x + dir.x * x * L, y * L, r0.y + dir.y * x * L ) + vec3( D.x, 0.0, D.y ) * sw * L * 4.0;
          vec3 side = vec3( -dir.y, 0.0, dir.x );
          float twist = ( h2 - 0.5 ) * 1.2 * t; vec3 tg = normalize( vec3( dir.x * cos( phi ), sin( phi ), dir.y * cos( phi ) ) );
          vec3 sideT = normalize( side * cos( twist ) + cross( tg, side ) * sin( twist ) );
          float wpx = d * uMdP.z;   // metres per pixel at this distance → keep ≥ ~.8 px wide (sub-pixel straps flicker)
          float W = max( ${glf(MD.width * MD.wk)} * ( 0.85 + 0.3 * h3 ) * ${far ? '1.5' : '1.0'}, 0.8 * wpx ) * ( 1.0 - 0.75 * pow( t, 3.0 ) );
          mdPos = aP + sp + sideT * sd * W * 0.5;
          vec3 n = normalize( cross( tg, sideT ) ); n *= sign( n.y + 1e-3 );   // face up-ish; double-sided lighting flips it per face
          objectNormal = normalize( mix( n, vec3( 0.0, 1.0, 0.0 ), 0.25 + 0.5 * smoothstep( 8.0, uMdP.y, d ) ) );
          float ao = mix( 0.45, 1.0, smoothstep( 0.0, 0.45, t ) ) * mix( 0.8, 1.0, ring );   // dense base in the clump's own shade
          vec3 c = t < 0.5 ? mix( uMdC0, uMdC1, t * 2.0 ) : mix( uMdC1, uMdC2, ( t - 0.5 ) * 2.0 );
          c *= ( 0.85 + 0.3 * h1 ) * ( 0.9 + 0.2 * aS.x ) * ao;
          vMdCol = mix( c, mean, smoothstep( uMdP.y * 0.6, uMdP.x, d ) );
        }
      }`).replace('#include <begin_vertex>', 'vec3 transformed = mdPos;');
    sh.fragmentShader = 'varying vec3 vMdCol;\n' + sh.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb = vMdCol;');
  };
  m.customProgramCacheKey = () => 'maidong' + (far ? 'f' : 'n');
  return m;
}

/** clumps: [[x, y, z, seed01, scale], …]. Returns { group, update(), stats }. Call update() each frame (cheap unless the camera moved). */
export function makeMaidong({ clumps, camera, renderer, mirror }) {
  const N = clumps.length, U = { uMdCam: { value: new THREE.Vector3() }, uMdP: { value: new THREE.Vector4(MD.near, MD.fade0, 0.001, 0) }, uWind: WIND.uWind,
    uMdC0: { value: new THREE.Vector3(...MD.base) }, uMdC1: { value: new THREE.Vector3(...MD.mid) }, uMdC2: { value: new THREE.Vector3(...MD.tip) } };
  const gN = leafGeometry(MD.leaves, MD.segs, true), gF = leafGeometry(MD.fleaves, 2, true);
  const mk = (g, n) => { const aP = new THREE.InstancedBufferAttribute(new Float32Array(Math.max(1, n) * 3), 3), aS = new THREE.InstancedBufferAttribute(new Float32Array(Math.max(1, n) * 2), 2);
    aP.setUsage(THREE.DynamicDrawUsage); aS.setUsage(THREE.DynamicDrawUsage); g.setAttribute('aP', aP); g.setAttribute('aS', aS); return [aP, aS]; };
  const [nP, nS] = mk(gN, N), [fP, fS] = mk(gF, N);
  const mN = new THREE.Mesh(gN, mdMaterial(U, false)), mF = new THREE.Mesh(gF, mdMaterial(U, true));
  const group = new THREE.Group(); group.name = 've-maidong';
  for (const m of [mN, mF]) { m.frustumCulled = false; m.castShadow = false; m.receiveShadow = true; m.matrixAutoUpdate = false; m.userData.noAO = true; group.add(m); if (mirror) mirror.hide.push(m); }
  mN.onBeforeRender = mF.onBeforeRender = (r, s, cam) => { U.uMdCam.value.copy(cam.position);
    const h = (r.getDrawingBufferSize ? r.getDrawingBufferSize(new THREE.Vector2()).y : 720) || 720; U.uMdP.value.z = 2 * Math.tan(THREE.MathUtils.degToRad((cam.fov || 50) / 2)) / h; };
  const last = new THREE.Vector3(1e9, 0, 0), d2 = new Float32Array(N), idx = new Uint32Array(N).map((_, i) => i);
  const stats = { clumps: N, near: 0, far: 0, tris: 0 };
  const update = () => { const c = camera.position; if (c.distanceToSquared(last) < 4) return; last.copy(c);
    for (let i = 0; i < N; i++) { const p = clumps[i]; d2[i] = (p[0] - c.x) ** 2 + (p[1] - c.y) ** 2 + (p[2] - c.z) ** 2; }
    idx.sort((a, b) => d2[a] - d2[b]);
    let n = 0, f = 0; const nr = MD.lod * MD.lod, fr = MD.far * MD.far, qr = MD.near * MD.near;
    for (const i of idx) { const p = clumps[i]; if (d2[i] > fr) break; if (d2[i] > qr && p[3] > 0.34) continue;
      if (d2[i] <= nr) { nP.array.set([p[0], p[1], p[2]], n * 3); nS.array.set([p[3], p[4]], n * 2); n++; } else { fP.array.set([p[0], p[1], p[2]], f * 3); fS.array.set([p[3], p[4]], f * 2); f++; } }
    for (const a of [nP, nS, fP, fS]) a.needsUpdate = true;
    gN.instanceCount = n; gF.instanceCount = f; mN.visible = n > 0; mF.visible = f > 0;
    const tn = (MD.leaves * (MD.segs * 2 - 1) + 2), tf = MD.fleaves * 3 + 2; Object.assign(stats, { near: n, far: f, tris: n * tn + f * tf });
    if (typeof window !== 'undefined') window.__maidong = { ...stats }; };
  update();
  return { group, update, stats, U };
}
