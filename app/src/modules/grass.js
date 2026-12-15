// grass-1 · near lawn blades + salt-lake ground cover + coverage-preserving alpha mips (?gr2=1). Own code, MIT like the repo.
// Methods (no code copied): Ghost of Tsushima GDC 2021 (procedural Voronoi clumps drive height / facing / lean / colour row;
// quadratic-Bézier blade; short blades folded into a tuft; normal → up with distance = spec AA), Outerra 2012 + kitchenbeats
// WindSweptGrass (MIT; method only: grid placed in the VERTEX shader around the camera and snapped to world cells, per-instance
// hash discard against a distance keep so the layer thins out instead of ending in a ring, survivors shrink + widen), Horizon
// Zero Dawn GDC 2018 (alpha-tested cards keep their mip0 coverage in every mip: alpha × 0.5/P per level). Real-world numbers:
// research/nature-refs/VEG.md §5 (运城 lawns 早熟禾:高羊茅:黑麦草 7:2:1, cut 4–7 cm; 盐湖 shore 1–2 halophytes per m², 20–80 %
// cover over bare crust, 碱蓬/盐角草 4–21 cm, green inland / red on brine-wet high-salt soil).
//
// Layers (all share the ground's colour source and the scene's one wind, wind.js uWind):
//  · G0 ground = the belt / bed / dyke materials as they are (veg-grade turf albedo + 1.2 m clump field) — the colour source.
//  · G1 blades (grassField): ≤ ~9 m from the camera, only where a ground material is under them. A 256² top-down mask of the
//    ground meshes (world height + palette index), re-rendered when the camera has moved a few metres, tells each blade
//    whether it stands on lawn and at what height; colour = the same material colour × the same veg-grade (chroma push, red
//    pull, group gain, the SAME Voronoi clump cells as veggrade.js vgClump) so blades and ground meet without a seam. Only drawn
//    while the camera is low (eye level); never in the mirror / AO / shadow passes (receive only).
//  · G2 cards (tufts, salt-lake halophytes): coverage-preserving mips (coverageTexture) + hash thinning at the far fade (cardFade thin).
import * as THREE from 'three';
import { WIND } from '../wind.js';
import { vflag } from './vegflags.js';
import { G3LIB, G3BOUNCE, g3Mat, gr4On } from './veggrade.js';   // grass-2 (?gr3=1): shared eye-level ground-cover look (noise, dry field, chroma targets)

const Q = typeof location !== 'undefined' ? new URLSearchParams(location.search) : new URLSearchParams('');
const num = (k, d) => (Q.get(k) !== null && Q.get(k) !== '' ? +Q.get(k) : d);
export const GR2 = Q.get('gr2') !== '0';
export const GR3 = GR2 && (Q.get('gr3') === '1' || gr4On(Q));
export const GR4 = GR2 && gr4On(Q);   // det-grass-1 (default ON since defaults-on-1; implies gr3; &gr4b=0 / ?gr4=0 = off): R0 belt brightness (veggrade.js P.g4)
export const GR4B = GR4 && Q.get('gr4b') !== '0';   // det-grass-1 R1b (default ON since defaults-on-1; ?gr4=1&gr4b=0 = R0 only): 7-vert/5-tri curved blades bunched into clumped tufts
// veg-kit-4 (?gr5=1, default OFF; flag off = the code paths below are skipped, blade shader / palette / mask unchanged): lawn mid ring
// 8–30 m (low-poly widened tufts on a second, coarser ground mask; colour = the same ground palette + veg-grade, converging to the
// ground with distance) + city 小区 turf (city.js registers LOD0 ground tiles that carry the g4 weight map; turf = its green channel).
// work/veg-kit-4/RESEARCH.md (运城 lawn 早熟禾:高羊茅:黑麦草 7:2:1, cut 4–7 cm; city g4 turf = plan RES/PARK/GRN 【估】).
export const GR5 = GR2 && vflag('gr5');   // veg-integrate: default on with ?veg2 (?gr5=0 off)
// mid-ring knobs 【估, tuned in groundlab】: level-0 / level-1 tuft spacing m, level split m, outer fade m, mask (512², extent m), widen near→far
export const GRP5 = { s0: num('gr5s0', 0.3), s1: num('gr5s1', 0.6), sp0: num('gr5sp0', 13.5), sp1: num('gr5sp1', 15.5), o0: num('gr5o0', 25), o1: num('gr5o1', 30.5),
  ext: num('gr5e', 96), wn: num('gr5wn', 2.2), wf: num('gr5wf', 4.0), nb: 3 };
// ground pull 【估, tuned on sl lookdev_g5m/g30m】: strength, value ×, target albedo r/g, fade in m (g0 → g1), fade out m (g2 → g3); gr5gp=0 = off
export const GRP5G = { p: num('gr5gp', 0.6), v: num('gr5gv', 0.7), rg: num('gr5gr', 0.5), g0: num('gr5g0', 6), g1: num('gr5g1', 9), g2: num('gr5g2', 24), g3: num('gr5g3', 32) };
// R1b knobs (work/det-grass-1/RESEARCH.md; values marked 【估】 are estimates): tuft cell .24 m 【估】(Pesce tuft mottle .22 m), root pull .55 【估】,
// blade root ×gr4br .38 → tip 1.05 (≥ 2.5×, skill F3) + root AO .62 to t .26 (field-grass), blades take √(belt lift) not the full lift (R1 read pale).
const R1B = { ts: num('gr4ts', 0.24), pull: num('gr4tp', 0.55), root: num('gr4br', 0.38), tip: num('gr4bt', 1.05), bl: num('gr4bl', 0.5) };
const glf = (v) => { const t = String(+v); return /[.e]/.test(t) ? t : t + '.0'; };   // grass-2: off by default while gated (work/ref-grass-2/GRASS2.md)   // grass-1: default on after GPU gate 12/12 (?gr2=0 = off = pre-grass-1 look)
const MOB = typeof navigator !== 'undefined' && /Mobi|Android|iPhone|iPad/i.test(navigator.userAgent || '');   // phone tier: half the instances, ring 7.5 m
export const GRP = {
  s: num('gr2s', MOB ? 0.13 : 0.11),      // tuft spacing m (4 blades per tuft → ≈ 330 blades / m² before thinning; loop 1 had 3 @ 13 cm: sparse dark ticks)
  n: num('gr2n', MOB ? 101 : (GR4B ? 138 : 141)),   // R1: 138 keeps 5-tri blades ≤ 300 k tris (ring 7.59 m)       // grid side (cells); ring radius ≈ n·s/2 ≈ 7.8 m (phone 6.6 m)
  f0: num('gr2f0', MOB ? 3.8 : 4.6), f1: num('gr2f1', MOB ? 6.4 : 7.6),   // 3D-distance fade (hash thinning + shrink/widen) m
  w: num('gr2w', 0.014),     // blade width m (fescue 4–10 mm, bluegrass 2–4 mm; a bit wider because the lawn is sparser than real)
  hk: num('gr2h', 1),        // height scale on the per-material cut height
  cov: num('gr2c', 1),       // governor: fraction of the ring's instances drawn (outer ring trimmed first)
  hide: num('gr2y', 16),     // blades only while the camera is < WL + this (m) — drone / review shots above it skip the layer
  ext: num('gr2e', 28),      // mask extent m (256²)
  lift: num('gr2l', 1.3),    // blade albedo × (grazing-lit ground reads brighter than its albedo; blades at 1.0 read as dark ticks, loop 1)
};
// linear mean of data/saltlake/tex/grass_col.jpg (Poly Haven leafy_grass, CC0), measured offline (numpy, sRGB→linear)
const GRASS_TEX_MEAN = [0.316, 0.233, 0.104];
// per ground material: cut / canopy height m 【估 from VEG.md §5: mowed lawn 4–7 cm (+1–2 summer), beds 8–10, unmown verge 10–20】
const HEIGHT = { grass: 0.06, bed: 0.09, dyke: 0.07 };
const HEX_H = { '4f5e34': 0.14 };   // 七彩 dyke-road outer verge: unmown
const GAIN = { grass: 0.52, bed: 0.5, dyke: 0.45 };   // = veggrade.js GROUND (turf albedo Y ≈ .06)

// ---------- HZD-style coverage-preserving mip chain for an alpha-tested card texture ----------
// src: canvas (RGBA, blades on transparent). Returns a DataTexture with explicit mips; every level's post-alphaTest coverage
// equals mip0's (binary search on an alpha scale per level). Colour is alpha-weighted when averaging (no dark fringes).
export function coverageTexture(cv, test = 0.5) {
  const W = cv.width, H = cv.height, src = cv.getContext('2d').getImageData(0, 0, W, H).data;
  let lv = new Float32Array(W * H * 4);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {   // flip rows: DataTexture row 0 = v 0 = bottom of the card
    const i = (y * W + x) * 4, o = ((H - 1 - y) * W + x) * 4, a = src[i + 3] / 255;
    lv[o] = src[i] / 255 * a; lv[o + 1] = src[i + 1] / 255 * a; lv[o + 2] = src[i + 2] / 255 * a; lv[o + 3] = a; }   // premultiplied while filtering
  const cover = (d, k) => { let c = 0; for (let i = 3; i < d.length; i += 4) if (Math.min(1, d[i] * k) > test) c++; return c / (d.length / 4); };
  const c0 = cover(lv, 1), mips = []; let w = W, h = H;
  const pack = (d, w2, h2, k) => { const u = new Uint8Array(w2 * h2 * 4);
    for (let i = 0; i < w2 * h2; i++) { const a = d[i * 4 + 3], a2 = Math.min(1, a * k);
      for (let c = 0; c < 3; c++) u[i * 4 + c] = a > 1e-4 ? Math.round(Math.min(1, d[i * 4 + c] / a) * 255) : 0;
      u[i * 4 + 3] = Math.round(a2 * 255); }
    return { data: u, width: w2, height: h2 }; };
  mips.push(pack(lv, w, h, 1));
  while (w > 1 || h > 1) {
    const w2 = Math.max(1, w >> 1), h2 = Math.max(1, h >> 1), nx = new Float32Array(w2 * h2 * 4);
    for (let y = 0; y < h2; y++) for (let x = 0; x < w2; x++) for (let c = 0; c < 4; c++) {
      let s = 0, n = 0; for (let dy = 0; dy < 2; dy++) for (let dx = 0; dx < 2; dx++) { const xx = Math.min(w - 1, x * 2 + dx), yy = Math.min(h - 1, y * 2 + dy); s += lv[(yy * w + xx) * 4 + c]; n++; }
      nx[(y * w2 + x) * 4 + c] = s / n; }
    lv = nx; w = w2; h = h2;
    let lo = 0.25, hi = 8; for (let it = 0; it < 18; it++) { const m = (lo + hi) / 2; if (cover(lv, m) < c0) lo = m; else hi = m; }
    const k = Math.abs(cover(lv, lo) - c0) < Math.abs(cover(lv, hi) - c0) ? lo : hi;   // the closer side of the (discrete) coverage step
    mips.push(pack(lv, w, h, w * h <= 4 ? 1 : k));   // 2×2 / 1×1: plain average (coverage is meaningless there)
  }
  const t = new THREE.DataTexture(mips[0].data, W, H, THREE.RGBAFormat, THREE.UnsignedByteType);
  t.mipmaps = mips; t.generateMipmaps = false; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter;
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; t.flipY = false; t.needsUpdate = true; t.userData.coverage = +c0.toFixed(3); return t;
}

// ---------- salt-lake halophyte clump card (碱蓬 / 盐角草): fleshy short stems in a low dome, luminance only ----------
export function salineCanvas(size = 128, seed = 23) {
  const cv = document.createElement('canvas'); cv.width = cv.height = size; const g = cv.getContext('2d'); let sd = seed; const r = () => ((sd = (sd * 16807) % 2147483647) / 2147483647);
  g.clearRect(0, 0, size, size); g.lineCap = 'round';
  for (let i = 0; i < 16; i++) {   // branching stems from a common root zone, dome outline (taller in the middle)
    const x0 = size * (0.3 + 0.4 * r()), cx = (x0 / size - 0.5), h = size * (0.35 + 0.35 * r()) * (1 - 1.2 * cx * cx), lean = (cx * 1.4 + (r() - 0.5) * 0.6) * size * 0.45;
    const L = 95 + r() * 70; g.strokeStyle = `rgb(${L * 0.5 | 0},${L * 0.5 | 0},${L * 0.42 | 0})`; g.lineWidth = 1.6 + r();
    g.beginPath(); g.moveTo(x0, size); g.quadraticCurveTo(x0 + lean * 0.3, size - h * 0.6, x0 + lean, size - h); g.stroke();
    for (let k = 0; k < 9; k++) {   // fleshy terete leaves: short thick strokes along the stem, brighter toward the top
      const t = 0.25 + 0.75 * r(), px = x0 + lean * t * t, py = size - h * t, a = (r() - 0.5) * 2.2 - Math.PI / 2, ll = size * (0.04 + 0.04 * r()), LL = L * (0.75 + 0.5 * t);
      g.strokeStyle = `rgb(${Math.min(255, LL) | 0},${Math.min(255, LL * 1.04) | 0},${Math.min(255, LL * 0.8) | 0})`; g.lineWidth = 2.6 + 1.6 * r();
      g.beginPath(); g.moveTo(px, py); g.lineTo(px + Math.cos(a) * ll, py + Math.sin(a) * ll); g.stroke(); }
  }
  return cv;
}

// ---------- G1 near lawn blades ----------
// root: salt-lake group (ground meshes already built, materials tagged userData.veg); V = veggrade params (vgrParams), LK = LK4
// uniform; WL = water level. Returns { mesh, update } or null (no WebGL2 renderer / no ground meshes, e.g. the node bake exporter).
export function grassField({ root, renderer, camera, V, LK, WL, mirror }) {
  if (!renderer || typeof renderer.render !== 'function' || !renderer.capabilities || !renderer.capabilities.isWebGL2) return null;
  root.updateMatrixWorld(true);
  const mats = new Map(), ground = [];
  root.traverse(o => { if (!o.isMesh || o.isInstancedMesh) return; const m = o.material; if (!m || Array.isArray(m) || !(m.userData.veg in HEIGHT)) return;
    if (!mats.has(m)) mats.set(m, mats.size + 1); ground.push(o); });
  if (!ground.length || mats.size > 15) return null;
  const pal = new Float32Array(64), pal2 = new Float32Array(64), pal3 = new Float32Array(64), G3 = GR3 && V && V.P.g3;
  for (const [m, i] of mats) { const g = m.userData.veg, c = m.color, mm = m.map ? GRASS_TEX_MEAN : [1, 1, 1];
    pal.set([c.r * mm[0], c.g * mm[1], c.b * mm[2], (G3 && m.userData.g3k === 'verge' ? 0.14 : HEX_H[c.getHexString()]) ?? HEIGHT[g]], i * 4);   // grass-2: the dyke verge colour is ÷ texture mean under gr2dt, so its hex no longer matches HEX_H (grass-1 drew it at the lawn's 7 cm)
    const G = G3 ? g3Mat(m, V) : { T: [1, 1, 1], t: 2, tip: 0, tipb: 0.2 };
    pal2.set([V && V.on && V.P.g ? GAIN[g] : 1, ...G.T], i * 4); pal3.set([G.t, G.tip, G.tipb, G3 && GR4 ? (G.lb ?? 1) : 0], i * 4); }
  let cityCode = 0;   // veg-kit-4 (?gr5=1): one palette slot for the city g4 turf (ground4.js ve.turf mean #5a601c = the belt lawn as graded)
  if (GR5 && mats.size < 15) { cityCode = mats.size + 1; const c = new THREE.Color(0x5a601c), cy = c.r * 0.2126 + c.g * 0.7152 + c.b * 0.0722;
    pal.set([c.r, c.g, c.b, HEIGHT.grass], cityCode * 4); pal2.set([1, c.r / cy, c.g / cy, c.b / cy], cityCode * 4); pal3.set([0.5 + Math.log(0.88 / 0.12) / 1.702 / 4 * 1.03, 0.25, 0.18, 1], cityCode * 4); }
  // mask: proxies of the ground meshes (shared geometry) drawn top-down into a half-float target: r = world y − ref, g = palette index, b = 1
  const RES = 256, E = GRP.ext, maskScene = new THREE.Scene();
  const rt = new THREE.WebGLRenderTarget(RES, RES, { type: THREE.HalfFloatType, format: THREE.RGBAFormat, depthBuffer: true, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, generateMipmaps: false });
  const oc = new THREE.OrthographicCamera(-E / 2, E / 2, E / 2, -E / 2, 1, 1000); oc.up.set(0, 0, -1);
  const mref = { value: 0 }, mmats = new Map();
  for (const o of ground) { const i = mats.get(o.material);
    if (!mmats.has(i)) mmats.set(i, new THREE.ShaderMaterial({ uniforms: { uRef: mref, uCode: { value: i } }, side: THREE.DoubleSide,
      vertexShader: 'varying float vY; void main() { vec4 w = modelMatrix * vec4(position, 1.0); vY = w.y; gl_Position = projectionMatrix * viewMatrix * w; }',
      fragmentShader: 'uniform float uRef; uniform float uCode; varying float vY; void main() { gl_FragColor = vec4(vY - uRef, uCode, 1.0, 1.0); }' }));
    const p = new THREE.Mesh(o.geometry, mmats.get(i)); p.matrixAutoUpdate = false; p.matrix.copy(o.matrixWorld); p.frustumCulled = false; maskScene.add(p); }
  maskScene.updateMatrixWorld(true);
  // instanced tuft: 3 blades × (2 base + 2 mid + 1 tip) verts; position = (blade index, t along, side)
  const P = [], I = [], NB = 4;
  const BV = GR4B ? 7 : 5;   // det-grass-1 R1: (2 base + 2 @ .4 + 2 @ .75 + tip) → 5 tris, two bends (field-grass / false-earth near LOD); else 5 verts / 3 tris
  for (let b = 0; b < NB; b++) { const o = b * BV;
    if (GR4B) { for (const [t, s] of [[0, -1], [0, 1], [0.4, -1], [0.4, 1], [0.75, -1], [0.75, 1], [1, 0]]) P.push(b, t, s); I.push(o, o + 1, o + 2, o + 1, o + 3, o + 2, o + 2, o + 3, o + 4, o + 3, o + 5, o + 4, o + 4, o + 5, o + 6); }
    else { for (const [t, s] of [[0, -1], [0, 1], [0.5, -1], [0.5, 1], [1, 0]]) P.push(b, t, s); I.push(o, o + 1, o + 2, o + 1, o + 3, o + 2, o + 2, o + 3, o + 4); } }
  const N = GRP.n | 0, R = N / 2, cells = [];
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const x = i - (N - 1) / 2, z = j - (N - 1) / 2; if (x * x + z * z <= R * R) cells.push([x, z, x * x + z * z]); }
  cells.sort((a, b) => a[2] - b[2]);
  const ac = new Float32Array(cells.length * 2); cells.forEach(([x, z], k) => { ac[k * 2] = Math.round(x - 0.5 + (N % 2) * 0.5); ac[k * 2 + 1] = Math.round(z - 0.5 + (N % 2) * 0.5); });
  const geo = new THREE.InstancedBufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); geo.setAttribute('normal', new THREE.Float32BufferAttribute(new Array(P.length).fill(0).map((_, k) => (k % 3 === 1 ? 1 : 0)), 3));
  geo.setIndex(I); geo.setAttribute('aCell', new THREE.InstancedBufferAttribute(ac, 2));
  const NI = Math.max(1, Math.round(cells.length * Math.min(1, Math.max(0, GRP.cov)))); geo.instanceCount = 0;   // 0 until the mask exists / while the camera is high (the mirror pass re-shows hidden meshes, so count is the switch)
  geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e7);
  const U = { uGrMask: { value: rt.texture }, uGrM: { value: new THREE.Vector4(0, 0, E, 0) }, uGrP: { value: new THREE.Vector4(GRP.s, N, GRP.f0, GRP.f1) },
    uGrB: { value: new THREE.Vector4(GRP.w, GRP.hk, 0, V ? V.P.cs : 1.2) }, uGrB2: { value: new THREE.Vector4(GRP.lift, WL || 0, 0, 0) }, uGrPal: { value: pal }, uGrPal2: { value: pal2 }, uGrPal3: { value: pal3 }, uGrCam: { value: new THREE.Vector3() },
    uGrV: { value: new THREE.Vector4(V ? V.P.s : 1, V ? V.P.r : 1, V ? V.P.c : 0, 0) }, uGrLk: V && V.on ? LK : { value: 0 }, uWind: WIND.uWind,
    uVg3: V ? V.U.uVg3 : { value: new Float32Array(4) }, uVg3b: V ? V.U.uVg3b : { value: new Float32Array(4) }, uVg3c: V ? V.U.uVg3c : { value: new Float32Array(4) } };
  const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.9, metalness: 0, side: THREE.DoubleSide });
  mat.name = 'sl-grass2'; mat.userData.hooks = ['gr2'];
  mat.onBeforeCompile = (sh) => { Object.assign(sh.uniforms, U);
    sh.vertexShader = `uniform sampler2D uGrMask; uniform vec4 uGrM; uniform vec4 uGrP; uniform vec4 uGrB; uniform vec4 uGrB2; uniform vec4 uGrPal[16]; uniform vec4 uGrPal2[16]; uniform vec4 uGrPal3[16]; uniform vec4 uVg3; uniform vec4 uVg3b; uniform vec4 uVg3c;
      uniform vec3 uGrCam; uniform vec4 uGrV; uniform float uGrLk; uniform vec4 uWind; attribute vec2 aCell; varying vec3 vGrCol;
      float grH( vec2 p ) { return fract( sin( dot( p, vec2( 127.1, 311.7 ) ) ) * 43758.5453 ); }
      vec2 grH2( vec2 p ) { p = vec2( dot( p, vec2( 127.1, 311.7 ) ), dot( p, vec2( 269.5, 183.3 ) ) ); return fract( sin( p ) * 43758.5453 ); }
      // = veggrade.js vgClump (same hash, same cells) + the vector to the clump point
      vec3 grClump( vec2 x ) { vec2 c = floor( x ), f = fract( x ); float d = 9.0, h = 0.0; vec2 v = vec2( 0.0 );
        for ( int j = -1; j <= 1; j++ ) for ( int i = -1; i <= 1; i++ ) { vec2 g = vec2( float( i ), float( j ) ), o = grH2( c + g ); vec2 r = g + o - f; float e = length( r );
          if ( e < d ) { d = e; h = fract( o.x * 7.31 + o.y * 3.17 ); v = r; } }
        return vec3( h, v ); }
      float grClumpS( vec2 x ) { vec2 c = floor( x ), f = fract( x ); float ws = 0.0, hs = 0.0;
        for ( int j = -1; j <= 1; j++ ) for ( int i = -1; i <= 1; i++ ) { vec2 g = vec2( float( i ), float( j ) ), o = grH2( c + g ); vec2 r = g + o - f; float w = exp( -6.0 * dot( r, r ) ); hs += w * fract( o.x * 7.31 + o.y * 3.17 ); ws += w; }
        return clamp( 0.5 + ( hs / ws - 0.5 ) * 1.8, 0.0, 1.0 ); }
      ${G3 ? G3LIB : ''}
      ` + sh.vertexShader.replace('#include <beginnormal_vertex>', `vec3 grPos; vec3 objectNormal; {
        float S = uGrP.x; vec2 cell = floor( uGrCam.xz / S ) + aCell;
        vec2 bp = ( cell + grH2( cell * 0.7 + 13.1 ) ) * S;
        vec2 muv = vec2( bp.x - uGrM.x, uGrM.y - bp.y ) / uGrM.z + 0.5;
        vec4 mk = texture2D( uGrMask, muv );
        float ok = step( 0.5, mk.b ) * step( 0.0, muv.x ) * step( muv.x, 1.0 ) * step( 0.0, muv.y ) * step( muv.y, 1.0 ) * uGrB.z;
        float gy = mk.r + uGrM.w; int code = int( clamp( mk.g + 0.5, 0.0, 15.0 ) );
        vec4 pal = uGrPal[ code ]; float gain = uGrPal2[ code ].x;
        float dist = length( vec3( bp.x - uGrCam.x, gy - uGrCam.y, bp.y - uGrCam.z ) );
        float keep = 1.0 - smoothstep( uGrP.z, uGrP.w, dist ), hs = grH( cell + 0.37 );
        ok *= step( hs, keep ) * step( 0.3, dist );
        vec3 cl = grClump( bp / uGrB.w );${GR4B ? `
        // R1b tufts: nearest jittered tuft point (${glf(R1B.ts)} m cells); roots pulled toward it, cells far from it thinned → bunches with gaps
        vec3 tf = grClump( bp / ${glf(R1B.ts)} ); vec2 tc = bp + tf.yz * ${glf(R1B.ts)}; float td = length( tf.yz );
        float th = tf.x, th2 = fract( th * 13.7 + 0.31 ), th3 = fract( th * 29.1 + 0.73 );
        ok *= step( grH( cell * 2.3 + 0.19 ), 1.0 - smoothstep( 0.32 + 0.2 * th2, 0.62 + 0.2 * th2, td ) );   // gaps between tufts
        ok *= step( grH( cell + position.x * 4.9 + 0.63 ), 0.5 + 0.5 * th3 + 0.25 * ( 1.0 - td ) );   // 2–4 blades per cell, fuller at the tuft centre` : ''}
        float bi = position.x, t = position.y, sd = position.z;
        float hb = grH( cell + bi * 1.37 + 0.11 ), hb2 = grH( cell * 1.3 + bi * 2.11 + 0.5 );
        float H = pal.w * uGrB.y * ( 0.78 + 0.44 * cl.x ) * ${GR4B ? '( 0.85 + 0.3 * hb ) * ( 0.85 + 0.55 * th ) * ( 1.12 - 0.3 * td )   /* R1b: tuft height ×.85–1.4 【估】, centre blades taller */' : '( 0.8 + 0.4 * hb )'} * mix( 0.55, 1.0, keep );
        float W = uGrB.x * ${GR4B ? '( 0.82 + 0.42 * hb2 ) * ( 0.85 + 0.35 * th2 )' : '( 0.75 + 0.5 * hb2 )'} * mix( 1.8, 1.0, keep );
        float ang = cl.x * 3.77 + hb * 3.0 + bi * 2.1; vec2 fd = vec2( cos( ang ), sin( ang ) );
        float ra = bi * 1.571 + hs * 6.2832; vec2 b0 = ${GR4B ? `mix( bp, tc, ${glf(R1B.pull)} ) + vec2( cos( ra ), sin( ra ) ) * ( 0.008 + 0.012 * hb2 )` : 'bp + vec2( cos( ra ), sin( ra ) ) * ( 0.01 + 0.012 * hb2 )'};
        vec2 aw = -cl.yz; float al = length( aw ); aw = al > 1e-3 ? aw / al : fd;
        vec2 lean = ${GR4B ? 'normalize( ( b0 - tc ) / max( length( b0 - tc ), 1e-3 ) * 0.7 + vec2( cos( ra ), sin( ra ) ) * 0.2 + fd * 0.1 + 1e-4 ) * ( 0.18 + 0.35 * th3 ) * ( 0.6 + 0.9 * min( td, 0.7 ) ) * ( 0.85 + 0.3 * hb2 )   /* R1b: fan out from the tuft point; curvature per tuft */' : 'normalize( mix( fd, aw, 0.5 ) + 1e-4 ) * ( 0.25 + 0.35 * hb2 )'};   // tip offset / height ≈ 14–31° (grass leaves are erectophile, ~67° mean inclination)
        // one wind (wind.js uWind) + the same down-wind gust train as windSway → the lawn ripples with the trees / hedge cards
        vec2 D = uWind.xy; float v = uWind.z, tt = uWind.w, sw = dot( bp, D ) - v * tt;
        float gG = 0.55 + 0.8 * ( 0.5 + 0.5 * sin( 0.105 * sw ) ) * ( 0.5 + 0.5 * sin( 0.042 * sw + 1.3 ) );
        float damp = 1.0 - 0.5 * smoothstep( 3.0, uGrP.w, dist );
        float wb = min( 0.035 * v * gG, 0.6 ) * damp, bob = 0.012 * min( v, 6.0 ) * sin( 2.6 * tt + hs * 6.2832 + 3.0 * cl.x + t ) * damp;
        vec2 tip = lean + D * ( wb + bob ); float bd = min( dot( tip, tip ), 1.0 ), Hc = H * ( 1.0 - 0.2 * bd );
        vec3 p0 = vec3( b0.x, gy, b0.y ), p2 = p0 + vec3( tip.x * H, Hc, tip.y * H ), p1 = p0 + vec3( tip.x * H * 0.18, Hc * 0.56, tip.y * H * 0.18 );
        ${GR4B ? 'vec3 lo = vec3( tip.x * H, 0.0, tip.y * H ); float tl = pow( t, 1.75 ); vec3 B = p0 + lo * tl + vec3( 0.0, Hc * t, 0.0 ), dB = lo * 1.75 * pow( max( t, 1e-4 ), 0.75 ) + vec3( 0.0, Hc, 0.0 );   // R1: outward lean ∝ t^1.75 (field-grass)' : 'vec3 B = mix( mix( p0, p1, t ), mix( p1, p2, t ), t ), dB = 2.0 * ( ( 1.0 - t ) * ( p1 - p0 ) + t * ( p2 - p1 ) );'}
        ${GR4B ? 'float yw = ( hb - 0.5 ) * 1.1; vec2 ld = normalize( lean ); ld = vec2( ld.x * cos( yw ) - ld.y * sin( yw ), ld.x * sin( yw ) + ld.y * cos( yw ) ); vec3 sv = vec3( -ld.y, 0.0, ld.x );   // R1: blade faces its lean (± .55 rad yaw, field-grass)' : 'vec3 sv = vec3( -fd.y, 0.0, fd.x );'}
        grPos = mix( p0, B + sv * sd * W * ${GR4B ? 'sqrt( max( 1.0 - 0.94 * t * t, 0.0 ) ) * ( 1.0 - 0.18 * t )' : '( 1.0 - 0.85 * t )'} * 0.5, ok );
        vec3 n = normalize( cross( dB + vec3( 0.0, 1e-5, 0.0 ), sv ) ); n *= sign( n.y + 1e-4 );
        n = normalize( n + sv * sd * 0.35 );   // rounded across the width (GoT)
        objectNormal = normalize( mix( n, vec3( 0.0, 1.0, 0.0 ), ${G3 ? 'mix( 0.25, 0.65, smoothstep( 3.0, uGrP.w, dist ) )   /* grass-2 F3: less up-bent near → blades light as blades */' : '0.65 + 0.3 * smoothstep( 2.0, uGrP.w, dist )'} ) );   // → up with distance: blades shade like the ground they hand off to
        // colour = the ground material × the same veg-grade as veggrade.js (chroma push, red pull, group gain, clump value ±, straw cells) × LK
        vec3 c = pal.rgb; float y0 = dot( c, vec3( 0.2126, 0.7152, 0.0722 ) );
        vec3 g = max( vec3( y0 ) + ( c - y0 ) * uGrV.x, 0.0 ); g.r *= uGrV.y; g *= gain;
        float cv = grClumpS( bp / uGrB.w );   // = vgClumpS: the ground's soft clump value at the root
        float y2 = dot( g, vec3( 0.2126, 0.7152, 0.0722 ) ); g *= 1.0 + uGrV.z * ( cv * 2.0 - 1.0 );
        g = mix( g, y2 * vec3( 1.35, 1.15, 0.55 ), 0.5 * smoothstep( 0.8, 0.94, cv ) );
        ${G3 ? `// grass-2: chroma target × the ground's mottle/macro at the root (F2/F4); dry TUFTS picked by the soft dry field + dry tips (F1, GoT/grass-lab)
        { vec3 gB = max( vec3( y0 ) + ( pal.rgb - y0 ) * uGrV.x, 0.0 ); gB.r *= uGrV.y; gB = dot( gB, vec3( 0.2126, 0.7152, 0.0722 ) ) * gain * uGrPal2[ code ].yzw * g3vary( bp, 0.0, uVg3c.y );   // material colour is its mean → chroma = target
          vec4 p3 = uGrPal3[ code ]; float s3 = smoothstep( p3.x - 0.5 * uVg3b.z, p3.x + 0.5 * uVg3b.z, g3dry( bp, uVg3b.y ) );
          float dryT = step( grH( cell * 1.7 + 0.71 ), s3 * 0.9 );
          gB = mix( gB, dot( gB, vec3( 0.2126, 0.7152, 0.0722 ) ) * 1.15 * G3STRAW, 0.85 * dryT );
          g = mix( g, gB, 1.0 - smoothstep( uVg3.w, uVg3b.x, abs( uGrCam.y - uGrB2.y ) ) ); }` : ''}
        c = mix( c, g, clamp( uGrLk, 0.0, 1.0 ) );
        ${G3 ? `{ c *= uGrB2.x * ( 0.92 + 0.16 * grH( cell + bi * 3.7 + 0.9 ) ) * ${GR4B ? `pow( max( uGrPal3[ code ].w, 1e-3 ), ${glf(R1B.bl)} ) * ( 0.86 + 0.3 * th ) * vec3( 1.0 + 0.06 * ( th2 - 0.5 ), 1.0, 1.0 - 0.12 * ( th2 - 0.5 ) ) * mix( ${glf(R1B.root)}, ${glf(R1B.tip)}, pow( t, 0.8 ) ) * mix( 0.62, 1.0, smoothstep( 0.0, 0.26, t ) )   /* R1b: per-tuft value .86–1.16 + hue drift (field-grass), dark base → tip, root AO */` : `mix( ${GR4 ? glf(V.P.g4p.root) : '0.55'}, 1.35, t )`};${GR4 && !GR4B ? ' c *= uGrPal3[ code ].w;   // det-grass-1 R0: root ×gr4root, belt lift' : ''}   // grass-2 F3: root ×.55 → tip ×1.35 (≥ 2.5×; was .82 → 1.15)
          vec4 p3 = uGrPal3[ code ]; float yc = dot( c, vec3( 0.2126, 0.7152, 0.0722 ) );
          c = mix( c, yc * G3TIP, ${GR4B ? '0.35' : '0.5'} * t * t );   // yellower tip: r/g .9, b/g .22
          float dtip = step( grH( cell + bi * 5.3 + 0.27 ), p3.y ) * smoothstep( 1.0 - p3.z, 1.0, t );
          vGrCol = mix( c, yc * 1.1 * G3STRAW, 0.8 * dtip ); }` : `c *= uGrB2.x * ( 0.92 + 0.16 * grH( cell + bi * 3.7 + 0.9 ) ) * mix( 0.82, 1.15, t );   // lift (loop 1 read darker than the grazing-lit ground) · root shade (not near-black) → lighter tip
        vGrCol = mix( c, c * vec3( 1.06, 1.02, 0.82 ), 0.5 * t );`}
      }`).replace('#include <begin_vertex>', 'vec3 transformed = grPos;');
    sh.fragmentShader = 'varying vec3 vGrCol;\n' + sh.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb = vGrCol;')
      .replace('#include <normal_fragment_begin>', THREE.ShaderChunk.normal_fragment_begin.replace('normal *= faceDirection;', ''));
    if (G3) {   // grass-2 F4: same lighting as the ground cover (spec cut, canopy bounce); blades only exist at eye level → full weight
      sh.fragmentShader = 'uniform vec4 uVg3;\n' + sh.fragmentShader.replace('#include <lights_physical_pars_fragment>', '#include <lights_physical_pars_fragment>\n' + G3BOUNCE)
        .replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\nmaterial.specularColor *= uVg3.x; material.specularColorBlended *= uVg3.x; material.specularF90 *= uVg3.x;')
        .replace('#include <lights_fragment_end>', 'irradiance += g3bounce( material.diffuseColor, irradiance + iblIrradiance, uVg3.y, uVg3.z, normalize( ( viewMatrix * vec4( 0.0, 1.0, 0.0, 0.0 ) ).xyz ) );\n#include <lights_fragment_end>');
    }
  };
  mat.customProgramCacheKey = () => 'gr2' + (G3 ? 'g3' : '') + (G3 && GR4 ? 'g4' : '') + (GR4B ? 'b' : '');
  const mesh = new THREE.Mesh(geo, mat); mesh.name = 'sl-cw';   // 'sl-cw' → bake.js gives the blades the same baked sun-vis / AO as the belt under them
  mesh.frustumCulled = false; mesh.castShadow = false; mesh.receiveShadow = true; mesh.userData.noAO = true; mesh.matrixAutoUpdate = false;
  root.add(mesh); if (mirror) mirror.hide.push(mesh);
  mesh.onBeforeRender = (r, s, cam) => { U.uGrCam.value.copy(cam.position); };
  // mask refresh (own rAF; never inside another render): when the camera leaves the inner part of the mask square
  const mc = new THREE.Vector2(1e9, 1e9), cc = new THREE.Color(); let maskOK = false, nMask = 0;
  const update = () => {
    const c = camera.position, low = c.y < WL + GRP.hide || (GR5 && MID && MID.cityLow(c)); geo.instanceCount = low && maskOK ? NI : 0; U.uGrB.value.z = low && maskOK ? 1 : 0;
    if (MID && MID.tick(low)) maskOK = false;   // veg-kit-4: a city tile came / went → re-render the near mask too
    if (!low) return;
    const lim = E / 2 - (N * GRP.s) / 2 - 0.5;
    if (maskOK && Math.abs(c.x - mc.x) < lim && Math.abs(c.z - mc.y) < lim) return;
    const tx = E / RES; mc.set(Math.round(c.x / tx) * tx, Math.round(c.z / tx) * tx); mref.value = Math.round(c.y);
    oc.position.set(mc.x, c.y + 400, mc.y); oc.lookAt(mc.x, c.y - 1, mc.y); oc.updateMatrixWorld(true);
    const prt = renderer.getRenderTarget(), pa = renderer.getClearAlpha(); renderer.getClearColor(cc); const pac = renderer.autoClear;
    renderer.setRenderTarget(rt); renderer.setClearColor(0x000000, 0); renderer.autoClear = true; renderer.clear(true, true, false);
    renderer.render(maskScene, oc);
    renderer.setRenderTarget(prt); renderer.setClearColor(cc, pa); renderer.autoClear = pac;
    U.uGrM.value.set(mc.x, mc.y, E, mref.value); maskOK = true; nMask++; U.uGrB.value.z = 1; geo.instanceCount = NI;
    if (typeof window !== 'undefined') window.__gr2 = { gr3: !!G3, gr4: !!(G3 && GR4), instances: NI, ring_m: +(N * GRP.s / 2).toFixed(2), tris: NI * (GR4B ? 15 : 9) * NB / 3, mats: mats.size, masks: nMask, centre: [+mc.x.toFixed(1), +mc.y.toFixed(1)] };
  };
  if (GR5 && GRP5G.p > 0) for (const m of mats.keys()) groundPull(m);   // veg-kit-4: lawn ground 6–30 m → blade colour
  const MID = GR5 ? midRing({ root, renderer, camera, ground, mats, pal, pal2, pal3, U, V, LK, WL, G3, mirror, maskScene, mref, cityCode }) : null;
  const tick = () => { try { update(); } catch (e) { console.error('gr2 update', e); } requestAnimationFrame(tick); };
  requestAnimationFrame(tick);
  if (typeof window !== 'undefined') window.__gr2 = { instances: NI, mats: mats.size, masks: 0 };
  return { mesh, update, U, mid: MID };
}

// ---------- veg-kit-4 (?gr5=1) · city lawn sources + lawn mid ring ----------
// city.js registers each LOD0 city ground mesh that carries a g4 weight map (ground4.js: r paving, g ve.turf, b soil in the
// mesh's own uv, sampled at 1 − v); the masks draw it with discard where turf < .5, so blades / tufts grow on 小区 / park turf only.
export const LAWN_SRC = new Map();   // mesh → g4 texture
let lawnGen = 0;
export function lawnSource(mesh, tex, on = true) { if (!GR5) return; if (on && tex) LAWN_SRC.set(mesh, tex); else LAWN_SRC.delete(mesh); lawnGen++; }
const maskVS = 'varying float vY; varying vec2 vUv; void main() { vec4 w = modelMatrix * vec4(position, 1.0); vY = w.y; vUv = uv; gl_Position = projectionMatrix * viewMatrix * w; }';
const maskFS = 'uniform float uRef; uniform float uCode; uniform sampler2D uG4; varying float vY; varying vec2 vUv; void main() { if (texture2D(uG4, vec2(vUv.x, 1.0 - vUv.y)).g < 0.5) discard; gl_FragColor = vec4(vY - uRef, uCode, 1.0, 1.0); }';
// keeps one proxy per registered source in a mask scene (shared geometry, the source's world matrix copied at each refresh)
function srcSync(scene, ref, code, list) {
  for (const [m, p] of list) if (!LAWN_SRC.has(m)) { scene.remove(p); p.material.dispose(); list.delete(m); }
  for (const [m, t] of LAWN_SRC) if (!list.has(m)) { const p = new THREE.Mesh(m.geometry, new THREE.ShaderMaterial({ uniforms: { uRef: ref, uCode: { value: code }, uG4: { value: t } }, side: THREE.DoubleSide, vertexShader: maskVS, fragmentShader: maskFS }));
    p.matrixAutoUpdate = false; p.frustumCulled = false; scene.add(p); list.set(m, p); }
  for (const [m, p] of list) { m.updateMatrixWorld(); p.matrix.copy(m.matrixWorld); p.matrixWorld.copy(m.matrixWorld); }
}

// veg-kit-4 (?gr5=1) ground pull: on the belt / verge lawn ground (userData.veg 'grass' = the lawn mask's grass material; beds and
// dyke ground untouched) the albedo moves toward the near blades' colour between GRP5G.g0 and g3 m (view distance), so the
// 8–30 m band, where the blades are gone and the mid-ring tufts are sparse, reads as lawn instead of the dry khaki sward.
// Target = the grass-2 green lamina the blades are coloured from (veggrade.js v3: chroma target × mottle × belt lift, BEFORE the
// straw dry-patch mix), its red/green set to GRP5G.rg and its luminance × GRP5G.v. Measured on sl lookdev_g5m_noon (gr5=1): rendered
// blades linear r/g .61, Y ≈ .07 vs ground r/g 1.04, Y ≈ .26 (blades see less sun, more sky + canopy bounce), so on the sun-lit floor
// the lamina's own albedo chroma (belt r/g .80) barely moves it (first pass: ≤ 1/255 change); the floor needs an albedo r/g ≈ .80 × .61
// / 1.04 ≈ .47 to render as the blades do. A full match would paint a dark band, so the pull is partial (GRP5G.p). Weighted by LK (veg-grade's salt-lake-band × daylight)
// and grass-2's eye-level weight, so drone / city / dusk shots and flag off are untouched. Wraps veggrade.js vegGrade's shader.
function groundPull(mat) {
  if (mat.userData.veg !== 'grass' || mat.userData.g5pull) return; mat.userData.g5pull = true;
  const prev = mat.onBeforeCompile, pk = mat.customProgramCacheKey.bind(mat), straw = 'v3 = mix(v3, dot(v3, vec3(0.2126, 0.7152, 0.0722)) * 1.15 * G3STRAW, wd);',
    end = 'diffuseColor.rgb = mix(vc, vg, clamp(uVgrW, 0.0, 1.0)); }';
  mat.onBeforeCompile = (sh, r) => { prev && prev.call(mat, sh, r);
    const fs = sh.fragmentShader; if (!fs.includes(straw) || !fs.includes(end)) { console.warn('gr5 ground pull: anchor missing', mat.name || mat.type); return; }
    sh.uniforms.uG5g = { value: new THREE.Vector4(GRP5G.p, GRP5G.v, GRP5G.g0, GRP5G.g1) }; sh.uniforms.uG5g2 = { value: new THREE.Vector3(GRP5G.g2, GRP5G.g3, GRP5G.rg) };
    sh.fragmentShader = 'uniform vec4 uG5g; uniform vec3 uG5g2; vec3 g5T = vec3( 0.0 ); float g5w = 0.0;\n' + fs
      .replace(straw, 'g5T = v3; g5w = vg3w;   // veg-kit-4: green lamina before the straw mix\n        ' + straw)
      .replace(end, `diffuseColor.rgb = mix(vc, vg, clamp(uVgrW, 0.0, 1.0));
      { float d5 = length(vViewPosition), w5 = uG5g.x * g5w * clamp(uVgrW, 0.0, 1.0) * smoothstep(uG5g.z, uG5g.w, d5) * (1.0 - smoothstep(uG5g2.x, uG5g2.y, d5));
        vec3 t5 = g5T; float y5 = dot(t5, vec3(0.2126, 0.7152, 0.0722)); t5.r = t5.g * uG5g2.z; t5 *= y5 * uG5g.y / max(dot(t5, vec3(0.2126, 0.7152, 0.0722)), 1e-5);
        diffuseColor.rgb = mix(diffuseColor.rgb, t5, w5); } }   // veg-kit-4 (?gr5=1): lawn ground 6–30 m pulled toward the blade colour`);
  };
  mat.customProgramCacheKey = () => pk() + ':g5p'; mat.needsUpdate = true;
}

// Mid ring 8–30 m (FC5 last grass LOD = simple quads matching terrain height / colour; Unity-Grass normal → ground + colour → ground
// with distance, no root AO far; Outerra / kitchenbeats vertex-shader grid snapped to world cells with hash thinning). Two levels
// of camera-snapped cells (GRP5.s0 out to ~15.5 m, GRP5.s1 out to ~31 m) cross-faded by hash; a tuft = GRP5.nb single-triangle
// blades (3 tris), widened ×GRP5.wn → ×GRP5.wf with distance (blades < 1 px otherwise). Fades in where the near blades fade out
// (GRP.f0 → f1, complementary), out at GRP5.o0 → o1. Placement reads its own 512² mask (extent GRP5.ext m, ≈ .19 m texels).
function midRing({ root, renderer, camera, ground, mats, pal, pal2, pal3, U, V, LK, WL, G3, mirror, maskScene, mref, cityCode }) {
  const RES = 512, E = GRP5.ext, ms2 = new THREE.Scene(), ref2 = { value: 0 }, src1 = new Map(), src2 = new Map();
  const rt = new THREE.WebGLRenderTarget(RES, RES, { type: THREE.HalfFloatType, format: THREE.RGBAFormat, depthBuffer: true, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, generateMipmaps: false });
  const oc = new THREE.OrthographicCamera(-E / 2, E / 2, E / 2, -E / 2, 1, 2000); oc.up.set(0, 0, -1);
  const mm = new Map();
  for (const o of ground) { const i = mats.get(o.material);
    if (!mm.has(i)) mm.set(i, new THREE.ShaderMaterial({ uniforms: { uRef: ref2, uCode: { value: i } }, side: THREE.DoubleSide,
      vertexShader: 'varying float vY; void main() { vec4 w = modelMatrix * vec4(position, 1.0); vY = w.y; gl_Position = projectionMatrix * viewMatrix * w; }',
      fragmentShader: 'uniform float uRef; uniform float uCode; varying float vY; void main() { gl_FragColor = vec4(vY - uRef, uCode, 1.0, 1.0); }' }));
    const p = new THREE.Mesh(o.geometry, mm.get(i)); p.matrixAutoUpdate = false; p.matrix.copy(o.matrixWorld); p.frustumCulled = false; ms2.add(p); }
  ms2.updateMatrixWorld(true);
  // tuft: nb triangles, position = (blade, t, side)
  const P = [], I = [], NB = GRP5.nb;
  for (let b = 0; b < NB; b++) { P.push(b, 0, -1, b, 0, 1, b, 1, 0); I.push(b * 3, b * 3 + 1, b * 3 + 2); }
  const cells = [];
  const ring = (S, r0, r1, lv) => { const R = Math.ceil(r1 / S) + 1; for (let j = -R; j <= R; j++) for (let i = -R; i <= R; i++) { const d = Math.hypot(i, j) * S; if (d >= r0 - 1.5 * S && d <= r1 + 1.5 * S) cells.push([i, j, lv, d]); } };
  ring(GRP5.s0, GRP.f0, GRP5.sp1, 0); ring(GRP5.s1, GRP5.sp0, GRP5.o1, 1);
  cells.sort((a, b) => a[3] - b[3]);
  const ac = new Float32Array(cells.length * 3); cells.forEach(([i, j, lv], k) => ac.set([i, j, lv], k * 3));
  const geo = new THREE.InstancedBufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); geo.setAttribute('normal', new THREE.Float32BufferAttribute(P.map((_, k) => (k % 3 === 1 ? 1 : 0)), 3));
  geo.setIndex(I); geo.setAttribute('aCell', new THREE.InstancedBufferAttribute(ac, 3)); geo.instanceCount = 0; geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e7);
  const NI = cells.length;
  const U5 = { ...U, uGrMask: { value: rt.texture }, uGrM: { value: new THREE.Vector4(0, 0, E, 0) },
    uG5: { value: new THREE.Vector4(GRP5.s0, GRP5.s1, GRP5.sp0, GRP5.sp1) }, uG5b: { value: new THREE.Vector4(GRP5.o0, GRP5.o1, GRP5.wn, GRP5.wf) }, uG5on: { value: 0 } };
  const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.9, metalness: 0, side: THREE.DoubleSide });
  mat.name = 'sl-grass5'; mat.userData.hooks = ['gr5'];
  mat.onBeforeCompile = (sh) => { Object.assign(sh.uniforms, U5);
    sh.vertexShader = `uniform sampler2D uGrMask; uniform vec4 uGrM; uniform vec4 uGrP; uniform vec4 uGrB; uniform vec4 uGrB2; uniform vec4 uGrPal[16]; uniform vec4 uGrPal2[16]; uniform vec4 uGrPal3[16]; uniform vec4 uVg3; uniform vec4 uVg3b; uniform vec4 uVg3c;
      uniform vec3 uGrCam; uniform vec4 uGrV; uniform float uGrLk; uniform vec4 uWind; uniform vec4 uG5; uniform vec4 uG5b; uniform float uG5on; attribute vec3 aCell; varying vec3 vGrCol;
      float grH( vec2 p ) { return fract( sin( dot( p, vec2( 127.1, 311.7 ) ) ) * 43758.5453 ); }
      vec2 grH2( vec2 p ) { p = vec2( dot( p, vec2( 127.1, 311.7 ) ), dot( p, vec2( 269.5, 183.3 ) ) ); return fract( sin( p ) * 43758.5453 ); }
      vec3 grClump( vec2 x ) { vec2 c = floor( x ), f = fract( x ); float d = 9.0, h = 0.0; vec2 v = vec2( 0.0 );
        for ( int j = -1; j <= 1; j++ ) for ( int i = -1; i <= 1; i++ ) { vec2 g = vec2( float( i ), float( j ) ), o = grH2( c + g ); vec2 r = g + o - f; float e = length( r );
          if ( e < d ) { d = e; h = fract( o.x * 7.31 + o.y * 3.17 ); v = r; } }
        return vec3( h, v ); }
      float grClumpS( vec2 x ) { vec2 c = floor( x ), f = fract( x ); float ws = 0.0, hs = 0.0;
        for ( int j = -1; j <= 1; j++ ) for ( int i = -1; i <= 1; i++ ) { vec2 g = vec2( float( i ), float( j ) ), o = grH2( c + g ); vec2 r = g + o - f; float w = exp( -6.0 * dot( r, r ) ); hs += w * fract( o.x * 7.31 + o.y * 3.17 ); ws += w; }
        return clamp( 0.5 + ( hs / ws - 0.5 ) * 1.8, 0.0, 1.0 ); }
      ${G3 ? G3LIB : ''}
      ` + sh.vertexShader.replace('#include <beginnormal_vertex>', `vec3 grPos; vec3 objectNormal; {
        float lv = aCell.z, S = lv < 0.5 ? uG5.x : uG5.y; vec2 cell = floor( uGrCam.xz / S ) + aCell.xy;
        vec2 bp = ( cell + grH2( cell * 0.7 + 13.1 + lv * 5.3 ) ) * S;
        vec2 muv = vec2( bp.x - uGrM.x, uGrM.y - bp.y ) / uGrM.z + 0.5;
        vec4 mk = texture2D( uGrMask, muv );
        float ok = step( 0.5, mk.b ) * step( 0.0, muv.x ) * step( muv.x, 1.0 ) * step( 0.0, muv.y ) * step( muv.y, 1.0 ) * uG5on;
        float gy = mk.r + uGrM.w; int code = int( clamp( mk.g + 0.5, 0.0, 15.0 ) );
        vec4 pal = uGrPal[ code ]; float gain = uGrPal2[ code ].x;
        float dist = length( vec3( bp.x - uGrCam.x, gy - uGrCam.y, bp.y - uGrCam.z ) );
        // density: in where the near blades go out (complementary hash), level 0 → level 1 cross-fade, out at the far edge
        float kin = smoothstep( uGrP.z, uGrP.w, dist ), ksp = smoothstep( uG5.z, uG5.w, dist ), kout = 1.0 - smoothstep( uG5b.x, uG5b.y, dist );
        float keep = kin * kout * ( lv < 0.5 ? 1.0 - ksp : ksp ), hs = grH( cell + 0.37 + lv * 1.91 );
        ok *= step( hs, keep );
        float far = smoothstep( uGrP.w, uG5b.y, dist );   // 0 at the near ring's edge → 1 at the outer edge
        vec3 cl = grClump( bp / uGrB.w );
        float bi = position.x, t = position.y, sd = position.z;
        float hb = grH( cell + bi * 1.37 + 0.11 + lv ), hb2 = grH( cell * 1.3 + bi * 2.11 + 0.5 + lv );
        float edge = 1.0 - keep;   // survivors near a fade shrink + widen (same trick as the near ring)
        float H = pal.w * uGrB.y * ( 0.78 + 0.44 * cl.x ) * ( 0.75 + 0.5 * hb ) * mix( 0.85, 0.6, far ) * mix( 1.0, 0.6, edge );
        float W = uGrB.x * ( 0.75 + 0.5 * hb2 ) * mix( uG5b.z, uG5b.w, far ) * mix( 1.0, 1.6, edge );
        float ang = cl.x * 3.77 + hb * 3.0 + bi * 2.1; vec2 fd = vec2( cos( ang ), sin( ang ) );
        float ra = bi * 2.094 + hs * 6.2832; vec2 b0 = bp + vec2( cos( ra ), sin( ra ) ) * S * 0.28 * ( 0.4 + 0.6 * hb2 );
        vec2 tc = normalize( bp - uGrCam.xz + 1e-4 );   // HZD: blades lean away from the camera, a little more seen from above
        float down = clamp( ( uGrCam.y - gy ) / max( dist, 1.0 ), 0.0, 1.0 );
        vec2 lean = normalize( fd + 1e-4 ) * ( 0.2 + 0.3 * hb2 ) + tc * 0.35 * down;
        vec2 D = uWind.xy; float v = uWind.z, tt = uWind.w, sw = dot( bp, D ) - v * tt;
        float gG = 0.55 + 0.8 * ( 0.5 + 0.5 * sin( 0.105 * sw ) ) * ( 0.5 + 0.5 * sin( 0.042 * sw + 1.3 ) );
        vec2 tip = lean + D * min( 0.02 * v * gG, 0.35 ) * ( 1.0 - 0.6 * far );
        vec3 p0 = vec3( b0.x, gy, b0.y );
        vec3 sv = vec3( -fd.y, 0.0, fd.x ); vec3 dB = vec3( tip.x * H, H, tip.y * H );
        grPos = mix( p0, p0 + dB * t + sv * sd * W * 0.5 * ( 1.0 - t ), ok );
        vec3 n = normalize( cross( dB + vec3( 0.0, 1e-5, 0.0 ), sv ) ); n *= sign( n.y + 1e-4 );
        objectNormal = normalize( mix( n, vec3( 0.0, 1.0, 0.0 ), mix( 0.7, 1.0, far ) ) );   // → ground normal with distance
        // colour: the near ring's chain (material colour × veg-grade × LK), then a blade gradient whose area mean is the near
        // blades' (.67, measured) would sit at the inner edge; raised to .84 → 1 (√far) after sl lookdev_g30m read the sparse tufts as a dark speckle (ground albedo = 1, lift 1, no root AO)
        vec3 c = pal.rgb; float y0 = dot( c, vec3( 0.2126, 0.7152, 0.0722 ) );
        vec3 g = max( vec3( y0 ) + ( c - y0 ) * uGrV.x, 0.0 ); g.r *= uGrV.y; g *= gain;
        float cv = grClumpS( bp / uGrB.w );
        float y2 = dot( g, vec3( 0.2126, 0.7152, 0.0722 ) ); g *= 1.0 + uGrV.z * ( cv * 2.0 - 1.0 );
        g = mix( g, y2 * vec3( 1.35, 1.15, 0.55 ), 0.5 * smoothstep( 0.8, 0.94, cv ) );
        ${G3 ? `{ vec3 gB = max( vec3( y0 ) + ( pal.rgb - y0 ) * uGrV.x, 0.0 ); gB.r *= uGrV.y; gB = dot( gB, vec3( 0.2126, 0.7152, 0.0722 ) ) * gain * uGrPal2[ code ].yzw * g3vary( bp, 0.0, uVg3c.y );
          vec4 p3 = uGrPal3[ code ]; float s3 = smoothstep( p3.x - 0.5 * uVg3b.z, p3.x + 0.5 * uVg3b.z, g3dry( bp, uVg3b.y ) );
          float dryT = step( grH( cell * 1.7 + 0.71 + lv ), s3 * 0.9 );
          gB = mix( gB, dot( gB, vec3( 0.2126, 0.7152, 0.0722 ) ) * 1.15 * G3STRAW, 0.85 * dryT );
          g = mix( g, gB, 1.0 - smoothstep( uVg3.w, uVg3b.x, abs( uGrCam.y - uGrB2.y ) ) ); }` : ''}
        c = mix( c, g, clamp( uGrLk, 0.0, 1.0 ) );
        float M = mix( ${G3 ? '0.84' : '0.98'}, 1.0, sqrt( far ) ), tipv = mix( 1.05, 1.0, far ), rootv = 1.5 * M - 0.5 * tipv;   // area mean of a triangle: root + (tip − root) / 3
        c *= mix( uGrB2.x, 1.0, sqrt( far ) ) * ( 0.92 + 0.16 * grH( cell + bi * 3.7 + 0.9 ) ) * mix( rootv, tipv, t )${G3 && GR4B ? ` * pow( max( uGrPal3[ code ].w, 1e-3 ), ${glf(R1B.bl)} )` : (G3 && GR4 ? ' * uGrPal3[ code ].w' : '')};
        ${G3 ? `{ float yc = dot( c, vec3( 0.2126, 0.7152, 0.0722 ) ); c = mix( c, yc * G3TIP, 0.35 * t * t * ( 1.0 - far ) ); }` : ''}
        vGrCol = c;
      }`).replace('#include <begin_vertex>', 'vec3 transformed = grPos;');
    sh.fragmentShader = 'varying vec3 vGrCol;\n' + sh.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb = vGrCol;')
      .replace('#include <normal_fragment_begin>', THREE.ShaderChunk.normal_fragment_begin.replace('normal *= faceDirection;', ''));
    if (G3) {
      sh.fragmentShader = 'uniform vec4 uVg3;\n' + sh.fragmentShader.replace('#include <lights_physical_pars_fragment>', '#include <lights_physical_pars_fragment>\n' + G3BOUNCE)
        .replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\nmaterial.specularColor *= uVg3.x; material.specularColorBlended *= uVg3.x; material.specularF90 *= uVg3.x;')
        .replace('#include <lights_fragment_end>', 'irradiance += g3bounce( material.diffuseColor, irradiance + iblIrradiance, uVg3.y, uVg3.z, normalize( ( viewMatrix * vec4( 0.0, 1.0, 0.0, 0.0 ) ).xyz ) );\n#include <lights_fragment_end>');
    }
  };
  mat.customProgramCacheKey = () => 'gr5' + (G3 ? 'g3' : '') + (G3 && GR4 ? 'g4' : '') + (GR4B ? 'b' : '');
  const mesh = new THREE.Mesh(geo, mat); mesh.name = 'sl-cw';   // same baked sun-vis / AO as the ground under it (bake.js RECV)
  mesh.frustumCulled = false; mesh.castShadow = false; mesh.receiveShadow = true; mesh.userData.noAO = true; mesh.matrixAutoUpdate = false;
  root.add(mesh); if (mirror) mirror.hide.push(mesh);
  mesh.onBeforeRender = (r, s, cam) => { U.uGrCam.value.copy(cam.position); };
  const mc = new THREE.Vector2(1e9, 1e9), cc = new THREE.Color(); let ok = false, nMask = 0, gen = -1;
  const city = () => (typeof window !== 'undefined' && window.__city) || null;
  return { mesh, U: U5, rt,
    cityLow(c) { if (!LAWN_SRC.size) return false; const h = city() && city().heightAt(c.x, c.z); return h != null && c.y < h + GRP.hide; },
    tick(low) {   // returns true when the city sources changed (the near mask must be re-drawn too)
      const c = camera.position; let changed = false;
      if (gen !== lawnGen) { gen = lawnGen; changed = true; if (cityCode) { srcSync(maskScene, mref, cityCode, src1); srcSync(ms2, ref2, cityCode, src2); } ok = false; }
      else if (LAWN_SRC.size && cityCode) { srcSync(maskScene, mref, cityCode, src1); }
      geo.instanceCount = low && ok ? NI : 0; U5.uG5on.value = low && ok ? 1 : 0;
      if (!low) return changed;
      const lim = E / 2 - GRP5.o1 - 1;
      if (ok && Math.abs(c.x - mc.x) < lim && Math.abs(c.z - mc.y) < lim) return changed;
      if (cityCode && LAWN_SRC.size) srcSync(ms2, ref2, cityCode, src2);
      const tx = E / RES; mc.set(Math.round(c.x / tx) * tx, Math.round(c.z / tx) * tx); ref2.value = Math.round(c.y);
      oc.position.set(mc.x, c.y + 600, mc.y); oc.lookAt(mc.x, c.y - 1, mc.y); oc.updateMatrixWorld(true);
      const prt = renderer.getRenderTarget(), pa = renderer.getClearAlpha(); renderer.getClearColor(cc); const pac = renderer.autoClear;
      renderer.setRenderTarget(rt); renderer.setClearColor(0x000000, 0); renderer.autoClear = true; renderer.clear(true, true, false);
      renderer.render(ms2, oc);
      renderer.setRenderTarget(prt); renderer.setClearColor(cc, pa); renderer.autoClear = pac;
      U5.uGrM.value.set(mc.x, mc.y, E, ref2.value); ok = true; nMask++; geo.instanceCount = NI; U5.uG5on.value = 1;
      if (typeof window !== 'undefined') window.__gr5 = { instances: NI, tris: NI * NB, masks: nMask, city_src: LAWN_SRC.size, cityCode, ring_m: [GRP.f0, GRP5.o1] };
      return changed; } };
}

// ?grbench=N: main-pass GPU time with / without the grass-1 layers (readPixels sync like ?cubench), for the shot harness (timing.json grbench)
export function grassBench({ renderer, scene, camera, objs, N = 20 }) {
  const gl = renderer.getContext(), px = new Uint8Array(4), sync = () => gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
  const prt = renderer.getRenderTarget(); renderer.setRenderTarget(null);
  const time = () => { renderer.render(scene, camera); sync(); let t = 0; for (let i = 0; i < N; i++) { const t0 = performance.now(); renderer.render(scene, camera); sync(); t += performance.now() - t0; } return t / N; };
  const vis = objs.map(o => o.visible), on = time(); objs.forEach(o => { o.visible = false; }); const off = time(); objs.forEach((o, i) => { o.visible = vis[i]; }); const on2 = time();
  renderer.setRenderTarget(prt);
  const draw = renderer.info.render; return { n: N, with_ms: +((on + on2) / 2).toFixed(3), without_ms: +off.toFixed(3), delta_ms: +((on + on2) / 2 - off).toFixed(3), visible: vis, last_tris: draw.triangles, gr2: (typeof window !== 'undefined' && window.__gr2) || null };
}
