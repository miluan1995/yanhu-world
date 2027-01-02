// M2 vegetation module (module kit, user 12-05 13:21): reusable street-tree / hedge / grass-card builders with one
// parameter set (M2) — salt-lake causeway, 观景台 beds and 七彩 median use it now; city streets (悬铃木/国槐 rows) can pass
// their own params. Own code, MIT like the repo. Lookdev: ?lookdev=veg (fixed close-up camera, review shot lookdev_veg_noon).
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { WIND, TREESWAY } from '../wind.js';   // cloud-1: shared live wind (windSway at the end)
import { appendShaderKey } from '../core/shader_key.js';

// Defaults = detail-2 r2 盐湖大道 street tree (young deciduous, 2.75 m clear stem) 【估 sizes】; tuft colour from the 屿境
// target veg stats (h .30–.35, s .27–.30, v .20–.34 over 6 stills). HSL ranges are three.js linear-space setHSL values.
// detail-3 · colour pass (crown tint/brightness, tuft hue, hedge-card colour) toward the eye-level 盐湖大道 summer photos (sampled
// locally, never committed: crown veg pixels sRGB-HSV h .19–.29 / median .22, v .09–.49; render h .30–.34 = too blue-green).
// ?veg3=0 → detail-2 output; lookdev overrides ?vtint=r,g,b ?vbri= ?vth= (tuft hue) ?vhc=rrggbb (hedge card colour).
const VQ = typeof location !== 'undefined' ? new URLSearchParams(location.search) : new URLSearchParams('');
export const VEG3 = VQ.get('veg3') !== '0';
const vnum = (k, d) => (VQ.get(k) !== null && VQ.get(k) !== '' ? +VQ.get(k) : d);
export const M2 = {
  trunk: { seed: 5, height: 2.75, radial: 7, rings: 6, r0: 0.145, taper: 0.42, flare: 0.06, bow: 0.035, lean: 0.025,
           limbs: 4, limbEl: 0.75, forkH: 2.15, limbLen: 1.1, limbR: 0.06, limbSides: 5, twigs: 3, twigSides: 3 },
  crown: { cards: 76, cy: 3.9, rx: 1.9, ry: 2.1, seed: 19, tint: [1, 1, 1], bright: 1, spread: 0.62, size: [0.9, 0.5] },
  bark: { color: 0x6f665a, furrowLo: 0.48, furrowHi: 1.15, bump: 0.02 },
  tuft: { h: [0.29, 0.05], s: [0.52, 0.15], l: [0.058, 0.035], w: 0.6, ht: 0.42, lift: 0.19, density: 2.2, near: 55, far: 95 },
  hedgeCard: { color: 0x4a6632, l: [0.72, 0.26], near: 70, far: 120 },
};
if (VEG3) {   // detail-3 defaults (per-channel crown tint multiplies the per-instance HSL colour set in saltlake.js)
  M2.crown.tint = (VQ.get('vtint') || '1.8,1.25,0.35').split(',').map(Number); M2.crown.bright = vnum('vbri', 1);
  // denser crowns: the photo's tree rows read as an almost closed canopy (veg 94–99 % of the crown band) where L1's crowns
  // covered 35–50 % (sky through every crown) → more, larger cards spread wider around the branch tips
  // L3: 96 larger cards (1.25–1.75 m: &vcards=96&vspread=0.85&vcs=1.25&vrx=2.3) cover as much as 116 small ones (crown-band veg
  // .24 → .39, crown veg palette ΔE inside the photo band) at +3 % tris, but cost eye_noon +.007 FLIP (its reference is a drone
  // still showing sky where our walk trees stand) → defaults keep the detail-2 density; knobs stay for lookdev.
  // Tint blue .35: the crown's blue channel barely follows the diffuse tint (AgX crosstalk + haze in-scatter, outside this
  // module) → yellowness b* tops out ≈14 here vs ≈19 in the photo; the rest is a grade item.
  M2.crown.cards = vnum('vcards', 76); M2.crown.spread = vnum('vspread', 0.62); M2.crown.size = [vnum('vcs', 0.9), 0.5]; M2.crown.rx = vnum('vrx', 1.9);
  M2.tuft.h = [vnum('vth', 0.21), 0.05]; M2.tuft.l = [0.07, 0.04];
  M2.hedgeCard.color = parseInt(VQ.get('vhc') || '667a30', 16);
}
// one tuft instance colour from a [0,1) random source (keeps the caller's RNG sequence: 3 draws)
export function tuftColor(c, rnd, T = M2.tuft) { return c.setHSL(T.h[0] + rnd() * T.h[1], T.s[0] + rnd() * T.s[1], T.l[0] + rnd() * T.l[1]); }

// detail-2 · tree trunk with taper + root flare + slight bow, and primary/secondary branches reaching into the crown
// (one merged geometry → still one instanced draw). Returns { geo, tips } — tips are branch ends (crown lobe centres).
export function treeTrunk(P = M2.trunk) {
  let s = P.seed; const r = () => ((s = (s * 16807) % 2147483647) / 2147483647); const parts = [], tips = [];
  const H = P.height, NR = P.radial, NS = P.rings, V = [], I = [];   // r2: 7 × 6 (r1 9 × 10: +3.9 M tris on cwroad over ~3 k trees × 3 passes)
  for (let k = 0; k <= NS; k++) { const h = H * k / NS, rad = P.r0 * (1 - P.taper * h / H) + P.flare * Math.exp(-h * 7), cx = P.bow * Math.sin(h * 1.4), cz = P.lean * h * h / 7;
    for (let j = 0; j <= NR; j++) { const a = j / NR * Math.PI * 2, w = 1 + 0.06 * Math.sin(a * 3 + h * 2) ; V.push(cx + Math.cos(a) * rad * w, h, cz + Math.sin(a) * rad * w); } }
  for (let k = 0; k < NS; k++) for (let j = 0; j < NR; j++) { const a = k * (NR + 1) + j, b = a + NR + 1; I.push(a, b, a + 1, a + 1, b, b + 1); }
  const stem = new THREE.BufferGeometry(); stem.setAttribute('position', new THREE.Float32BufferAttribute(V, 3)); stem.setIndex(I); stem.computeVertexNormals(); parts.push(stem);
  const up = new THREE.Vector3(0, 1, 0), q = new THREE.Quaternion();
  const limb = (o, dir, len, r0, r1, rs = 5) => { const g = new THREE.CylinderGeometry(r1, r0, len, rs, 1, true); g.translate(0, len / 2, 0); g.applyQuaternion(q.setFromUnitVectors(up, dir)); g.translate(o.x, o.y, o.z); parts.push(g); return o.clone().addScaledVector(dir, len); };
  for (let b = 0; b < P.limbs; b++) { const yaw = b * 6.2832 / P.limbs + (r() - 0.5) * 0.9, el = P.limbEl + r() * 0.35, h0 = P.forkH + r() * 0.5;
    const dir = new THREE.Vector3(Math.cos(yaw) * Math.cos(el), Math.sin(el), Math.sin(yaw) * Math.cos(el)).normalize();
    const o = new THREE.Vector3(P.bow * Math.sin(h0 * 1.4), h0, P.lean * h0 * h0 / 7), len = P.limbLen + r() * 0.5, e = limb(o, dir, len, P.limbR, P.limbR * 0.5, P.limbSides);
    for (let t = 0; t < P.twigs - 1; t++) { const y2 = yaw + (t ? 1 : -1) * (0.5 + r() * 0.4), el2 = el + (r() - 0.3) * 0.5;
      const d2 = new THREE.Vector3(Math.cos(y2) * Math.cos(el2), Math.sin(el2), Math.sin(y2) * Math.cos(el2)).normalize();
      tips.push(limb(e, d2, 0.6 + r() * 0.5, 0.028, 0.012, P.twigSides)); }
    tips.push(limb(e, dir.clone().add(new THREE.Vector3(0, 0.4, 0)).normalize(), 0.5 + r() * 0.3, 0.028, 0.012, P.twigSides)); }
  const geo = mergeGeometries(parts.map(g => { const n = g.index ? g.toNonIndexed() : g; n.deleteAttribute('uv'); return n; })); geo.computeBoundingSphere(); return { geo, tips };
}
// detail-2 · crown cards clustered on the branch tips (lobes) + a thinner shell → broken, lumpy silhouette with sky gaps
// instead of one ellipsoid; same per-card occlusion/tint scheme as leafCrown.
export function leafCrownLobed(tips, n = M2.crown.cards, cy = M2.crown.cy, rx = M2.crown.rx, ry = M2.crown.ry, seed = M2.crown.seed, tint = M2.crown.tint, bright = M2.crown.bright, spread = M2.crown.spread, csz = M2.crown.size) {
  const tr = tint[0] * bright, tg = tint[1] * bright, tb = tint[2] * bright;
  let s = seed; const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  const P = [], N = [], UV = [], I = [], CC = [], c = new THREE.Vector3(0, cy, 0), v = new THREE.Vector3(), a = new THREE.Vector3(), b = new THREE.Vector3(), q = new THREE.Quaternion();
  for (let k = 0; k < n; k++) { let o;
    if (k % 4 !== 3) { const t = tips[k % tips.length], g = () => (r() + r() + r() - 1.5) * spread; o = new THREE.Vector3(t.x + g(), t.y + 0.25 + g() * 0.8, t.z + g()); }
    else { const u = r() * 2 - 1, th = r() * 6.283, rr = 0.55 + 0.45 * r(), sq = Math.sqrt(1 - u * u); o = new THREE.Vector3(sq * Math.cos(th) * rx * rr * 0.8, u * ry * rr * 0.7, sq * Math.sin(th) * rx * rr * 0.8).add(c); }
    q.setFromEuler(new THREE.Euler(r() * 6.283, r() * 6.283, r() * 6.283)); const sz = csz[0] + r() * csz[1];
    a.set(sz / 2, 0, 0).applyQuaternion(q); b.set(0, sz / 2, 0).applyQuaternion(q); const base = P.length / 3;
    const rel = o.clone().sub(c), rr = Math.min(1, Math.hypot(rel.x / rx, rel.y / ry, rel.z / rx)), uu0 = rel.y / ry;
    const ao = 0.45 + 0.55 * Math.min(1, rr * 0.8 + 0.2 + 0.25 * uu0), jit = 0.92 + r() * 0.16, warm = (r() - 0.5) * 0.12;
    for (const [i, j, uu, vv] of [[-1, -1, 0, 0], [1, -1, 1, 0], [1, 1, 1, 1], [-1, 1, 0, 1]]) {
      v.copy(o).addScaledVector(a, i).addScaledVector(b, j); P.push(v.x, v.y, v.z);
      const nn = v.clone().sub(c); nn.y *= 0.8; nn.y += 0.35 * ry; nn.normalize(); N.push(nn.x, nn.y, nn.z); UV.push(uu, vv);
      CC.push(ao * jit * (1 + warm) * tr, ao * jit * tg, ao * jit * (1 - warm) * tb); }
    I.push(base, base + 1, base + 2, base, base + 2, base + 3); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(UV, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(CC, 3)); g.setIndex(I); g.computeBoundingSphere(); return g;
}
// detail-2 · bark: object-space vertical furrows (stretched value noise) → albedo (dark furrows, lighter grey plates, faint
// lichen) and a derivative bump on the normal; both faded by the filter width (skill rule 9) so far trunks stay smooth.
export function barkDetail(mat, B = M2.bark) {
  const prev = mat.onBeforeCompile;
  mat.onBeforeCompile = (sh, rr) => { prev && prev.call(mat, sh, rr);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vBkP;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvBkP = position;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
      varying vec3 vBkP; float bkH; float bkF;
      float bkh( vec3 p ) { p = fract( p * 0.3183099 + 0.1 ); p *= 17.0; return fract( p.x * p.y * p.z * ( p.x + p.y + p.z ) ); }
      float bkn( vec3 x ) { vec3 i = floor( x ), f = fract( x ); f = f * f * ( 3.0 - 2.0 * f );
        return mix( mix( mix( bkh( i ), bkh( i + vec3( 1, 0, 0 ) ), f.x ), mix( bkh( i + vec3( 0, 1, 0 ) ), bkh( i + vec3( 1, 1, 0 ) ), f.x ), f.y ),
                    mix( mix( bkh( i + vec3( 0, 0, 1 ) ), bkh( i + vec3( 1, 0, 1 ) ), f.x ), mix( bkh( i + vec3( 0, 1, 1 ) ), bkh( i + vec3( 1, 1, 1 ) ), f.x ), f.y ), f.z ); }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
      { float fw = length( fwidth( vBkP ) ); bkF = 1.0 - smoothstep( 0.02, 0.09, fw );
        float f1 = bkn( vBkP * vec3( 26.0, 2.6, 26.0 ) ), f2 = bkn( vBkP * vec3( 60.0, 7.0, 60.0 ) + 4.0 ), pl = bkn( vBkP * vec3( 9.0, 1.4, 9.0 ) + 9.0 );
        bkH = mix( 0.5, smoothstep( 0.25, 0.8, f1 * 0.7 + f2 * 0.3 ), bkF );
        diffuseColor.rgb *= mix( ${B.furrowLo.toFixed(3)}, ${B.furrowHi.toFixed(3)}, bkH ) * ( 0.88 + 0.24 * pl );
        diffuseColor.rgb = mix( diffuseColor.rgb, diffuseColor.rgb * vec3( 0.95, 1.08, 0.86 ), smoothstep( 0.62, 0.85, pl ) * 0.6 * step( vBkP.y, 1.8 ) ); }`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
      { vec3 sx = dFdx( -vViewPosition ), sy = dFdy( -vViewPosition ); float dhx = dFdx( bkH ) * ${B.bump.toFixed(4)}, dhy = dFdy( bkH ) * ${B.bump.toFixed(4)};
        vec3 r1 = cross( sy, normal ), r2 = cross( normal, sx ); float dt = dot( sx, r1 );
        vec3 gr = sign( dt ) * ( dhx * r1 + dhy * r2 ); normal = normalize( abs( dt ) * normal - gr * bkF ); }`);
  };
  mat.customProgramCacheKey = () => 'bark2' + B.furrowLo + B.furrowHi + B.bump; mat.needsUpdate = true; return mat;
}
// detail-1 · grass tuft alpha card texture (own code): ~46 tapered blades rising from the bottom edge, darker at the base,
// lighter / yellower at the tips; luminance only (instance colour sets the hue), alpha = blade coverage.
export function tuftTexture(size = 128, seed = 61, canvasOnly = false) {   // grass-1: canvasOnly → the canvas (coverage-preserving mips in grass.js)
  const cv = document.createElement('canvas'); cv.width = cv.height = size; const g = cv.getContext('2d'); let sd = seed; const r = () => ((sd = (sd * 16807) % 2147483647) / 2147483647);
  g.clearRect(0, 0, size, size); g.lineCap = 'round';
  for (let i = 0; i < 46; i++) {
    const x0 = size * (0.12 + 0.76 * r()), h = size * (0.45 + 0.52 * r()), lean = (r() - 0.5) * size * 0.5, w = 1.2 + r() * 2.2, L = 120 + r() * 110;
    const grd = g.createLinearGradient(0, size, 0, size - h); grd.addColorStop(0, `rgb(${L * 0.42 | 0},${L * 0.45 | 0},${L * 0.4 | 0})`); grd.addColorStop(1, `rgb(${L | 0},${L * 1.02 | 0},${L * 0.82 | 0})`);
    g.strokeStyle = grd; g.lineWidth = w; g.beginPath(); g.moveTo(x0, size); g.quadraticCurveTo(x0 + lean * 0.2, size - h * 0.6, x0 + lean, size - h); g.stroke();
  }
  if (canvasOnly) return cv;
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; return t;
}
// detail-1 · alpha cards that shrink to nothing past a camera distance (vertex stage, so far cards cost no fragments) and
// shade with a fixed normal (ground-like, no dark back faces). near/far in metres.
// grass-1 (thin = true): instead of every card shrinking uniformly, a per-instance hash drops cards against the keep value
// (stochastic thinning, kitchenbeats/GoT) and the survivors only shrink to 60 % → the band thins out with no scale-down ring
export function cardFade(mat, near, far, upN = true, thin = false) {
  const prev = mat.onBeforeCompile;
  mat.onBeforeCompile = (sh, r) => { prev && prev.call(mat, sh, r);
    sh.vertexShader = sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      { vec3 ip = vec3(0.0);
        #ifdef USE_INSTANCING
        ip = instanceMatrix[3].xyz;
        #endif
        float cd = distance((modelMatrix * vec4(ip, 1.0)).xyz, cameraPosition);
        ${thin ? `{ float kp = 1.0 - smoothstep(${near.toFixed(1)}, ${far.toFixed(1)}, cd), hh = fract(sin(dot((modelMatrix * vec4(ip, 1.0)).xz, vec2(41.31, 289.17))) * 43758.5453);
          transformed *= step(hh, kp) * mix(0.6, 1.0, kp); }` : `transformed *= 1.0 - smoothstep(${near.toFixed(1)}, ${far.toFixed(1)}, cd);`} }`);
    if (upN) { sh.vertexShader = sh.vertexShader.replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\nobjectNormal = vec3(0.0, 1.0, 0.0);');
      sh.fragmentShader = sh.fragmentShader.replace('#include <normal_fragment_begin>', THREE.ShaderChunk.normal_fragment_begin.replace('normal *= faceDirection;', '')); }
  };
  mat.customProgramCacheKey = () => 'cardfade' + near + far + upN + (thin ? 'thin' : ''); return mat;
}
// cloud-1 · wind sway (user 12-05 19:22 「还有树」): vertex-stage bend of every tree / crown / hedge card / grass tuft with the
// shared live wind (wind.js WIND.uWind: toward-x/z, speed m/s, sim time). Own code.
//  · bend: anchored at the trunk base, ∝ (h / 6 m)², amplitude A = 0.0032·v² m at the top (3 m/s ≈ 3 cm 'barely', 8 m/s ≈ 20 cm
//    'clear' 【估】), mean lean + a 0.38 Hz sway (phase per instance) + a small cross-wind component;
//  · gusts: two sine trains travelling down-wind at the wind speed (60 m / 150 m), 0.55…1.35 × A;
//  · flutter (crowns, cards): per-vertex 6–9 Hz jitter ∝ v (8 m/s ≈ 4 cm), leaves only.
// Displacement is built in world metres and taken back into the instance's object space (uniform-scale rotation assumed;
// the city trees' 0.85–1.15 y stretch only scales y, which the bend never moves). Shadow / AO prepass depth stays unswayed (≤ 20 cm).
// kind: 'tree' (trunk/branches), 'crown' (bend + flutter), 'card' (hedge leaf cards / tufts: flutter + a little bend), 'city' (low-poly tree)
export function windSway(mat, kind = 'tree') {
  if (!TREESWAY || !mat || mat.userData.windSway) return mat; mat.userData.windSway = kind;
  const prev = mat.onBeforeCompile;
  const BEND = kind === 'card' ? 0.25 : 1, FL = kind === 'crown' ? 1 : kind === 'card' ? 0.6 : 0, HREF = kind === 'card' ? '0.7' : '6.0';
  mat.onBeforeCompile = (sh, r) => { prev && prev.call(mat, sh, r); sh.uniforms.uWind = WIND.uWind;
    sh.vertexShader = 'uniform vec4 uWind;\n' + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      { vec3 yhIp = vec3( 0.0 ); mat3 yhM = mat3( modelMatrix );
        #ifdef USE_INSTANCING
        yhIp = instanceMatrix[ 3 ].xyz; yhM = yhM * mat3( instanceMatrix );
        #endif
        vec3 yhW = ( modelMatrix * vec4( yhIp, 1.0 ) ).xyz; vec2 yhD = uWind.xy; float yhV = uWind.z, yhT = uWind.w;
        float yhPh = fract( sin( dot( yhW.xz, vec2( 12.9898, 78.233 ) ) ) * 43758.5453 ) * 6.2832;
        float yhS = dot( yhW.xz, yhD ) - yhV * yhT;
        float yhG = 0.55 + 0.8 * ( 0.5 + 0.5 * sin( 0.105 * yhS ) ) * ( 0.5 + 0.5 * sin( 0.042 * yhS + 1.3 ) );
        float yhA = 0.0032 * yhV * yhV * yhG * ${BEND.toFixed(2)};
        float yhH = clamp( transformed.y / ${HREF}, 0.0, 1.6 ); yhH *= yhH;
        vec3 yhDisp = ( vec3( yhD.x, 0.0, yhD.y ) * ( 0.55 + 0.45 * sin( 2.4 * yhT + yhPh ) ) + vec3( - yhD.y, 0.0, yhD.x ) * 0.25 * sin( 1.9 * yhT + yhPh * 1.7 ) ) * yhA * yhH;
        ${FL ? `yhDisp += vec3( sin( yhT * 7.3 + dot( transformed, vec3( 3.1, 2.7, 1.9 ) ) + yhPh ), 0.6 * sin( yhT * 8.9 + dot( transformed, vec3( 2.3, 3.7, 1.3 ) ) ), cos( yhT * 6.1 + dot( transformed, vec3( 1.7, 2.9, 3.3 ) ) ) ) * ( 0.005 * yhV * yhG * ${FL.toFixed(2)} * clamp( transformed.y / 2.0, 0.3, 1.0 ) );` : ''}
        transformed += transpose( yhM ) * yhDisp / max( dot( yhM[ 0 ], yhM[ 0 ] ), 1e-6 ); }`); };
  appendShaderKey(mat, 'sw:' + kind, THREE.Material); mat.needsUpdate = true; return mat;
}

// Reusable realistic M2 clustered-leaf tree group (2 InstancedMesh draws total, shared cached assets)
let _clusterTreeAssets = null;
function makeClusterLeafTexture(size = 256, seed = 37) {
  if (typeof document === 'undefined') return null;
  const cv = document.createElement('canvas'); cv.width = cv.height = size;
  const g = cv.getContext('2d');
  if (!g) return null;
  let s = seed; const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  g.clearRect(0, 0, size, size);
  const tw = []; for (let t = 0; t < 7; t++) tw.push([r() * 6.283, 0.24 + r() * 0.19]);
  for (let k = 0; k < 540; k++) {
    const [ta, tl] = tw[k % tw.length];
    const u = Math.pow(r(), 0.7), ang = ta + (r() - 0.5) * 0.55 * (1 - u * 0.5);
    const rad = u * tl * size + (r() - 0.5) * size * 0.05;
    const x = size * 0.5 + Math.cos(ang) * rad, y = size * 0.5 + Math.sin(ang) * rad;
    const L = 135 + r() * 115 - (rad / size) * 40, len = size * (0.032 + r() * 0.026), rot = r() * 6.283;
    g.save(); g.translate(x, y); g.rotate(rot);
    g.fillStyle = `rgb(${(L * 0.92) | 0},${L | 0},${(L * 0.78) | 0})`;
    g.beginPath(); g.ellipse(0, 0, len, len * 0.56, 0, 0, 6.283); g.fill();
    g.restore();
  }
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}
function getClusterTreeAssets() {
  if (_clusterTreeAssets) return _clusterTreeAssets;
  const tk = treeTrunk(M2.trunk);
  const crownGeo = leafCrownLobed(tk.tips, 72, 3.9, 2.0, 2.0, 29, [1, 1, 1], 1.0, 0.65, [1.15, 0.55]);
  const leafTex = makeClusterLeafTexture();
  const trunkMat = new THREE.MeshStandardMaterial({ color: M2.bark.color, roughness: 0.92 });
  windSway(trunkMat, 'tree');
  const crownMat = new THREE.MeshStandardMaterial({
    map: leafTex,
    color: 0xffffff,
    vertexColors: true,
    alphaTest: 0.36,
    alphaToCoverage: true,
    side: THREE.DoubleSide,
    roughness: 0.86,
  });
  windSway(crownMat, 'crown');
  _clusterTreeAssets = { trunkGeo: tk.geo, crownGeo, trunkMat, crownMat };
  return _clusterTreeAssets;
}
export function createClusteredTreeGroup(pts, {
  name = 'clustered-trees',
  scaleMul = 1.0,
  tones = [0x4c623d, 0x5c7246, 0x435737, 0x67794d],
  seed = 101,
  noAO = true,
  castShadow = false,
  receiveShadow = true,
  chunkSize = 600,
  skipRoadClear = false,
  trunkName = '',
  foliageName = '',
} = {}) {
  if (!pts?.length) return null;
  const fo = skipRoadClear ? null : globalThis.__yhOuterRoadTreeClear;
  if (fo) pts = pts.filter((pt) => !fo(pt[0], pt[2]));
  if (!pts.length) return null;
  const { trunkGeo, crownGeo, trunkMat, crownMat } = getClusterTreeAssets();
  const grp = new THREE.Group();
  grp.name = name;
  let s = seed; const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  const M = new THREE.Matrix4(), Q4 = new THREE.Quaternion(), S3 = new THREE.Vector3(), P3 = new THREE.Vector3(), C3 = new THREE.Color(), YAX = new THREE.Vector3(0, 1, 0);

  if (pts.length <= 250) {
    const trk = new THREE.InstancedMesh(trunkGeo, trunkMat, pts.length);
    const crw = new THREE.InstancedMesh(crownGeo, crownMat, pts.length);
    pts.forEach((pt, i) => {
      const [x, y, z, sc = 1.0, yawArg] = pt;
      const yaw = Number.isFinite(yawArg) ? yawArg : rnd() * Math.PI * 2;
      const bs = sc * scaleMul;
      Q4.setFromAxisAngle(YAX, yaw);
      S3.set(bs, bs * (0.88 + rnd() * 0.30), bs);
      P3.set(x, y, z);
      M.compose(P3, Q4, S3);
      trk.setMatrixAt(i, M);
      crw.setMatrixAt(i, M);
      crw.setColorAt(i, C3.setHex(tones[i % tones.length]));
    });
    trk.instanceMatrix.needsUpdate = true;
    crw.instanceMatrix.needsUpdate = true;
    if (crw.instanceColor) crw.instanceColor.needsUpdate = true;
    trk.castShadow = crw.castShadow = castShadow;
    trk.receiveShadow = crw.receiveShadow = receiveShadow;
    trk.userData.noAO = crw.userData.noAO = noAO;
    if (trunkName) trk.name = trunkName;
    if (foliageName) crw.name = foliageName;
    grp.add(trk, crw);
    return grp;
  }

  // Large tree sets (> 250): spatial chunking + 3-level LOD so frustum culling & far trunk drop work per 600 m cell
  const cells = new Map();
  pts.forEach((pt, i) => {
    const [x, y, z, sc = 1.0, yawArg] = pt;
    const yaw = Number.isFinite(yawArg) ? yawArg : rnd() * Math.PI * 2;
    const bs = sc * scaleMul;
    const sy = bs * (0.88 + rnd() * 0.30);
    const key = Math.floor(x / chunkSize) + ',' + Math.floor(z / chunkSize);
    let list = cells.get(key);
    if (!list) { list = []; cells.set(key, list); }
    list.push([x, y, z, bs, sy, yaw, tones[i % tones.length]]);
  });

  for (const list of cells.values()) {
    const n = list.length;
    let sx = 0, sy = 0, sz = 0;
    for (let i = 0; i < n; i++) { sx += list[i][0]; sy += list[i][1]; sz += list[i][2]; }
    const cx = sx / n, cy = sy / n, cz = sz / n;
    let rad = 0;
    for (let i = 0; i < n; i++) {
      const d = Math.hypot(list[i][0] - cx, list[i][2] - cz);
      if (d > rad) rad = d;
    }
    rad += 8;

    const lod = new THREE.LOD();
    lod.position.set(cx, cy, cz);
    lod.name = name + '-cell';

    const trk = new THREE.InstancedMesh(trunkGeo, trunkMat, n);
    const crw = new THREE.InstancedMesh(crownGeo, crownMat, n);
    const crwFar = new THREE.InstancedMesh(crownGeo, crownMat, n);
    for (let i = 0; i < n; i++) {
      const [x, y, z, bs, scaleY, yaw, hex] = list[i];
      Q4.setFromAxisAngle(YAX, yaw);
      S3.set(bs, scaleY, bs);
      P3.set(x - cx, y - cy, z - cz);
      M.compose(P3, Q4, S3);
      trk.setMatrixAt(i, M);
      crw.setMatrixAt(i, M);
      crwFar.setMatrixAt(i, M);
      C3.setHex(hex);
      crw.setColorAt(i, C3);
      crwFar.setColorAt(i, C3);
    }
    trk.instanceMatrix.needsUpdate = true;
    crw.instanceMatrix.needsUpdate = true;
    crwFar.instanceMatrix.needsUpdate = true;
    if (crw.instanceColor) crw.instanceColor.needsUpdate = true;
    if (crwFar.instanceColor) crwFar.instanceColor.needsUpdate = true;
    trk.castShadow = crw.castShadow = crwFar.castShadow = castShadow;
    trk.receiveShadow = crw.receiveShadow = crwFar.receiveShadow = receiveShadow;
    trk.userData.noAO = crw.userData.noAO = crwFar.userData.noAO = noAO;
    trk.computeBoundingSphere();
    crw.computeBoundingSphere();
    crwFar.computeBoundingSphere();
    if (trunkName) trk.name = trunkName;
    if (foliageName) {
      crw.name = foliageName;
      crwFar.name = foliageName + '_far';
    }

    const lvl0 = new THREE.Group();
    lvl0.add(trk, crw);
    lod.addLevel(lvl0, 0);
    lod.addLevel(crwFar, 420 + rad);
    lod.addLevel(new THREE.Object3D(), 1150 + rad);
    grp.add(lod);
  }
  return grp;
}

// Reusable realistic conifer (cedar / cypress / pine) group using feathered needle-frond alpha cards
let _coniferTreeAssets = null;
function makeConiferFrondTexture(size = 256, seed = 83) {
  if (typeof document === 'undefined') return null;
  const cv = document.createElement('canvas'); cv.width = cv.height = size;
  const g = cv.getContext('2d');
  if (!g) return null;
  let s = seed; const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  g.clearRect(0, 0, size, size);
  // Central drooping stem + feathered pine/cedar branchlets & needle sprays
  g.lineCap = 'round';
  g.strokeStyle = 'rgb(74, 82, 58)';
  g.lineWidth = 4.5;
  g.beginPath();
  g.moveTo(size * 0.5, size * 0.92);
  g.quadraticCurveTo(size * 0.5 + (r() - 0.5) * 14, size * 0.52, size * 0.5, size * 0.08);
  g.stroke();

  const pairs = 11;
  for (let i = 0; i < pairs; i++) {
    const t = i / (pairs - 1);
    const sy = size * (0.86 - t * 0.72);
    const span = size * (0.42 * (1 - t * 0.68) + 0.08);
    for (const side of [-1, 1]) {
      const len = span * (0.82 + r() * 0.28);
      const ex = size * 0.5 + side * len;
      const ey = sy - size * (0.04 + r() * 0.07) * (1 - t * 0.35);
      const lum = Math.round(138 + r() * 68 + t * 24);
      g.strokeStyle = `rgb(${Math.round(lum * 0.78)},${lum},${Math.round(lum * 0.74)})`;
      g.lineWidth = 2.6 + (1 - t) * 1.4;
      g.beginPath();
      g.moveTo(size * 0.5, sy);
      g.quadraticCurveTo(size * 0.5 + side * len * 0.55, sy - size * 0.015, ex, ey);
      g.stroke();

      // Needle sprays fanning off each branchlet
      const sprays = Math.max(8, Math.round(18 * (1 - t * 0.5)));
      for (let k = 0; k < sprays; k++) {
        const u = k / sprays;
        const bx = size * 0.5 + side * len * u;
        const by = sy + (ey - sy) * u;
        const nLen = size * (0.055 + r() * 0.045) * (1 - u * 0.35);
        const ang = (side > 0 ? 0 : Math.PI) + side * (-0.55 + r() * 1.15);
        const nl = Math.round(125 + r() * 92 + t * 20);
        g.strokeStyle = `rgb(${Math.round(nl * 0.76)},${nl},${Math.round(nl * 0.72)})`;
        g.lineWidth = 1.9 + r() * 1.4;
        g.beginPath();
        g.moveTo(bx, by);
        g.lineTo(bx + Math.cos(ang) * nLen, by + Math.sin(ang) * nLen);
        g.stroke();
      }
    }
  }
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

function buildConiferTrunk() {
  const parts = [];
  const H = 6.6;
  const stem = new THREE.CylinderGeometry(0.04, 0.20, H, 6, 1, false);
  stem.translate(0, H * 0.5, 0);
  parts.push(stem);
  const up = new THREE.Vector3(0, 1, 0), q = new THREE.Quaternion();
  let s = 313; const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  for (let w = 0; w < 5; w++) {
    const t = w / 4;
    const wy = 1.9 + t * 3.7;
    const bLen = (1.15 * (1 - t * 0.62));
    const nBr = w < 3 ? 4 : 3;
    for (let k = 0; k < nBr; k++) {
      const yaw = (k / nBr) * Math.PI * 2 + w * 0.72 + (r() - 0.5) * 0.3;
      const dir = new THREE.Vector3(Math.cos(yaw), -0.18 + t * 0.14, Math.sin(yaw)).normalize();
      const b = new THREE.CylinderGeometry(0.015, 0.042 * (1 - t * 0.45), bLen, 4, 1, true);
      b.translate(0, bLen * 0.5, 0);
      b.applyQuaternion(q.setFromUnitVectors(up, dir));
      b.translate(0, wy, 0);
      parts.push(b);
    }
  }
  const geo = mergeGeometries(parts.map((g) => { const n = g.index ? g.toNonIndexed() : g; n.deleteAttribute('uv'); return n; }));
  geo.computeBoundingSphere();
  return geo;
}

function buildConiferCrown(seed = 149) {
  let s = seed; const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  const P = [], N = [], UV = [], I = [], CC = [];
  const v = new THREE.Vector3(), a = new THREE.Vector3(), b = new THREE.Vector3(), q = new THREE.Quaternion(), euler = new THREE.Euler();
  const addCard = (ox, oy, oz, yaw, pitch, roll, cw, ch, ao, warm) => {
    euler.set(pitch, yaw, roll, 'YXZ');
    q.setFromEuler(euler);
    a.set(cw * 0.5, 0, 0).applyQuaternion(q);
    b.set(0, ch * 0.5, 0).applyQuaternion(q);
    const base = P.length / 3;
    const jit = 0.90 + r() * 0.20;
    for (const [i, j, uu, vv] of [[-1, -1, 0, 0], [1, -1, 1, 0], [1, 1, 1, 1], [-1, 1, 0, 1]]) {
      v.set(ox, oy, oz).addScaledVector(a, i).addScaledVector(b, j);
      P.push(v.x, v.y, v.z);
      const nn = new THREE.Vector3(v.x, Math.max(0.35, v.y * 0.25 + 0.9), v.z).normalize();
      N.push(nn.x, nn.y, nn.z);
      UV.push(uu, vv);
      CC.push(ao * jit * (1 + warm), ao * jit, ao * jit * (1 - warm));
    }
    I.push(base, base + 1, base + 2, base, base + 2, base + 3);
  };

  // 7 pyramidal whorls from y=1.6 m (r≈1.95 m) up to spire apex y=7.5 m (~88 feathered frond cards)
  const whorls = [
    { y: 1.75, rad: 1.78, n: 15, cw: 1.65, ch: 1.75, pitch: 0.98 },
    { y: 2.60, rad: 1.54, n: 14, cw: 1.52, ch: 1.62, pitch: 0.92 },
    { y: 3.45, rad: 1.30, n: 13, cw: 1.38, ch: 1.50, pitch: 0.85 },
    { y: 4.30, rad: 1.04, n: 12, cw: 1.24, ch: 1.38, pitch: 0.78 },
    { y: 5.15, rad: 0.78, n: 11, cw: 1.08, ch: 1.24, pitch: 0.70 },
    { y: 5.95, rad: 0.50, n: 10, cw: 0.92, ch: 1.12, pitch: 0.58 },
    { y: 6.72, rad: 0.24, n: 8,  cw: 0.72, ch: 1.05, pitch: 0.42 },
  ];
  for (let wi = 0; wi < whorls.length; wi++) {
    const W = whorls[wi];
    const t = wi / (whorls.length - 1);
    for (let k = 0; k < W.n; k++) {
      const yaw = (k / W.n) * Math.PI * 2 + wi * 0.48 + (r() - 0.5) * 0.28;
      const rad = W.rad * (0.62 + r() * 0.42);
      const oy = W.y + (r() - 0.5) * 0.34;
      const ox = Math.sin(yaw) * rad;
      const oz = Math.cos(yaw) * rad;
      const pitch = W.pitch + (r() - 0.5) * 0.24;
      const roll = (r() - 0.5) * 0.42;
      const ao = 0.44 + 0.56 * Math.min(1, 0.28 + t * 0.52 + (rad / Math.max(W.rad, 0.25)) * 0.32);
      const warm = (r() - 0.5) * 0.14;
      addCard(ox, oy, oz, yaw, pitch, roll, W.cw * (0.86 + r() * 0.28), W.ch * (0.86 + r() * 0.28), ao, warm);
    }
  }
  // Organic spire apex (5 crossed upright needle sprays reaching y≈7.5 m)
  for (let k = 0; k < 5; k++) {
    const yaw = (k / 5) * Math.PI * 2 + r() * 0.25;
    addCard(Math.sin(yaw) * 0.08, 7.15 + (r() - 0.5) * 0.18, Math.cos(yaw) * 0.08, yaw, 0.14 + r() * 0.16, (r() - 0.5) * 0.18, 0.62, 1.05, 0.94, (r() - 0.5) * 0.08);
  }

  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(UV, 2));
  g.setAttribute('color', new THREE.Float32BufferAttribute(CC, 3));
  g.setIndex(I);
  g.computeBoundingSphere();
  return g;
}

function getConiferTreeAssets() {
  if (_coniferTreeAssets) return _coniferTreeAssets;
  const trunkGeo = buildConiferTrunk();
  const crownGeo = buildConiferCrown();
  const frondTex = makeConiferFrondTexture();
  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x544032, roughness: 0.94 });
  windSway(trunkMat, 'tree');
  const crownMat = new THREE.MeshStandardMaterial({
    map: frondTex,
    color: 0xffffff,
    vertexColors: true,
    alphaTest: 0.34,
    alphaToCoverage: true,
    side: THREE.DoubleSide,
    roughness: 0.88,
  });
  windSway(crownMat, 'crown');
  _coniferTreeAssets = { trunkGeo, crownGeo, trunkMat, crownMat };
  return _coniferTreeAssets;
}

export function createConiferTreeGroup(pts, {
  name = 'conifer-trees',
  scaleMul = 1.0,
  tones = [0x2c4b30, 0x355838, 0x243f28, 0x3d613e],
  seed = 211,
  noAO = true,
  castShadow = false,
  receiveShadow = true,
  chunkSize = 600,
  skipRoadClear = false,
  trunkName = '',
  foliageName = '',
} = {}) {
  if (!pts?.length) return null;
  const fo = skipRoadClear ? null : globalThis.__yhOuterRoadTreeClear;
  if (fo) pts = pts.filter((pt) => !fo(pt[0], pt[2]));
  if (!pts.length) return null;
  const { trunkGeo, crownGeo, trunkMat, crownMat } = getConiferTreeAssets();
  const grp = new THREE.Group();
  grp.name = name;
  let s = seed; const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  const M = new THREE.Matrix4(), Q4 = new THREE.Quaternion(), S3 = new THREE.Vector3(), P3 = new THREE.Vector3(), C3 = new THREE.Color(), YAX = new THREE.Vector3(0, 1, 0);

  if (pts.length <= 250) {
    const trk = new THREE.InstancedMesh(trunkGeo, trunkMat, pts.length);
    const crw = new THREE.InstancedMesh(crownGeo, crownMat, pts.length);
    pts.forEach((pt, i) => {
      const [x, y, z, sXZ = 1.0, sY, yawArg] = pt;
      const yaw = Number.isFinite(yawArg) ? yawArg : rnd() * Math.PI * 2;
      const bx = sXZ * scaleMul;
      const by = (Number.isFinite(sY) ? sY : sXZ * (0.90 + rnd() * 0.22)) * scaleMul;
      Q4.setFromAxisAngle(YAX, yaw);
      S3.set(bx, by, bx);
      P3.set(x, y, z);
      M.compose(P3, Q4, S3);
      trk.setMatrixAt(i, M);
      crw.setMatrixAt(i, M);
      crw.setColorAt(i, C3.setHex(tones[i % tones.length]));
    });
    trk.instanceMatrix.needsUpdate = true;
    crw.instanceMatrix.needsUpdate = true;
    if (crw.instanceColor) crw.instanceColor.needsUpdate = true;
    trk.castShadow = crw.castShadow = castShadow;
    trk.receiveShadow = crw.receiveShadow = receiveShadow;
    trk.userData.noAO = crw.userData.noAO = noAO;
    if (trunkName) trk.name = trunkName;
    if (foliageName) crw.name = foliageName;
    grp.add(trk, crw);
    return grp;
  }

  const cells = new Map();
  pts.forEach((pt, i) => {
    const [x, y, z, sXZ = 1.0, sY, yawArg] = pt;
    const yaw = Number.isFinite(yawArg) ? yawArg : rnd() * Math.PI * 2;
    const bx = sXZ * scaleMul;
    const by = (Number.isFinite(sY) ? sY : sXZ * (0.90 + rnd() * 0.22)) * scaleMul;
    const key = Math.floor(x / chunkSize) + ',' + Math.floor(z / chunkSize);
    let list = cells.get(key);
    if (!list) { list = []; cells.set(key, list); }
    list.push([x, y, z, bx, by, yaw, tones[i % tones.length]]);
  });

  for (const list of cells.values()) {
    const n = list.length;
    let sx = 0, sy = 0, sz = 0;
    for (let i = 0; i < n; i++) { sx += list[i][0]; sy += list[i][1]; sz += list[i][2]; }
    const cx = sx / n, cy = sy / n, cz = sz / n;
    let rad = 0;
    for (let i = 0; i < n; i++) {
      const d = Math.hypot(list[i][0] - cx, list[i][2] - cz);
      if (d > rad) rad = d;
    }
    rad += 8;

    const lod = new THREE.LOD();
    lod.position.set(cx, cy, cz);
    lod.name = name + '-cell';

    const trk = new THREE.InstancedMesh(trunkGeo, trunkMat, n);
    const crw = new THREE.InstancedMesh(crownGeo, crownMat, n);
    const crwFar = new THREE.InstancedMesh(crownGeo, crownMat, n);
    for (let i = 0; i < n; i++) {
      const [x, y, z, bx, by, yaw, hex] = list[i];
      Q4.setFromAxisAngle(YAX, yaw);
      S3.set(bx, by, bx);
      P3.set(x - cx, y - cy, z - cz);
      M.compose(P3, Q4, S3);
      trk.setMatrixAt(i, M);
      crw.setMatrixAt(i, M);
      crwFar.setMatrixAt(i, M);
      C3.setHex(hex);
      crw.setColorAt(i, C3);
      crwFar.setColorAt(i, C3);
    }
    trk.instanceMatrix.needsUpdate = true;
    crw.instanceMatrix.needsUpdate = true;
    crwFar.instanceMatrix.needsUpdate = true;
    if (crw.instanceColor) crw.instanceColor.needsUpdate = true;
    if (crwFar.instanceColor) crwFar.instanceColor.needsUpdate = true;
    trk.castShadow = crw.castShadow = crwFar.castShadow = castShadow;
    trk.receiveShadow = crw.receiveShadow = crwFar.receiveShadow = receiveShadow;
    trk.userData.noAO = crw.userData.noAO = crwFar.userData.noAO = noAO;
    trk.computeBoundingSphere();
    crw.computeBoundingSphere();
    crwFar.computeBoundingSphere();
    if (trunkName) trk.name = trunkName;
    if (foliageName) {
      crw.name = foliageName;
      crwFar.name = foliageName + '_far';
    }

    const lvl0 = new THREE.Group();
    lvl0.add(trk, crw);
    lod.addLevel(lvl0, 0);
    lod.addLevel(crwFar, 420 + rad);
    lod.addLevel(new THREE.Object3D(), 1150 + rad);
    grp.add(lod);
  }
  return grp;
}
