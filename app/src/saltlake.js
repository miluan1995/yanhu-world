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
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { pbr, facadeTexture } from './materials.js';
import { applyFacadeAtlas, facadeFor } from './facades.js';
import { volumetricCumulus } from './vcloud.js';
import { ATMO } from './lighting.js';   // atmo-grade-1: shared atmosphere uniforms
import { SKY2, S2, S2K, S2_PRE, S2_POST } from './skylut.js';   // sky-1: LUT aerial perspective replaces the backdrop veil / deck fog / mist under its weight
import { WIND, CUSH, CU_P, FROZEN, TREESWAY, CUSHADOW, simTime } from './wind.js';   // cloud-1: live wind, frozen review clock, cloud drift + shadows
import { vflag } from './modules/vegflags.js';   // veg-integrate: ?veg2 master switch (default on)
import { FT_NEAR, bakeImpostor, ditherNear, ditherFar, attachPool, ungate } from './modules/fartree.js';   // veg-kit-1: ?slimp=1 near pool + baked impostor (default off)
import { M2, treeTrunk, leafCrownLobed, barkDetail, tuftTexture, cardFade, tuftColor, windSway, createClusteredTreeGroup } from './modules/vegetation.js';   // module kit M2
import { M1, kerbJointGLSL, marksGLSL, marksPlaceGLSL, RD2, rd2Material, rd2DetailGLSL, rd2AggGLSL, rd2HeadGLSL, rd2NormalGLSL, RD3, RD3U, rd3Wetness, rd3HeadGLSL, rd3SurfaceGLSL, rd3MarksGLSL, rd3RoughGLSL, rd3NormalGLSL } from './modules/road.js';   // road-1: ?rd2=1 asphalt   // module kit M1
import { RD5 as RD5Q, makeRd5Tile, rd5HeadGLSL, rd5SurfaceGLSL, rd5RoughGLSL } from './modules/roadtile.js';   // det-road-1b: ?rd5=1 asphalt tile (default off)
import { FurnKit, polyFrame, wallProfile } from './modules/furniture.js';
import { horizonMaps, packHorizon, flowAccum } from './modules/horizon.js';   // look-3: 中条山 horizon maps (sun shadow, sky-view, per-pixel normals)
import { vgrParams, vegGrade } from './modules/veggrade.js';   // veg-grade-1: ?vgr foliage grade
import { GR2, GR5, grassField, grassBench, coverageTexture, salineCanvas } from './modules/grass.js';   // grass-1: ?gr2=1 near lawn blades, halophyte cards, coverage mips
import { hedgeStrip } from './modules/hedge3.js';   // det-hedge-3: ?hedge3=1 new clipped hedge (default off)
import { registerSigns } from './modules/signs.js';   // module kit M3 r3: guardrails + GB 5768 signs   // module kit M3 (module-m3): street furniture
import { addLampPool } from './modules/lightpool.js';
import { appendShaderKey } from './core/shader_key.js';
import { fetchJSONCached, loadGLBCached } from './core/json_cache.js';

export function shouldSkipPlanarMirror(camPos, slOutside, mirSkip = true) {
  if (!mirSkip || !slOutside || !camPos) return false;
  return camPos.z < 1100 && camPos.y < 80;
}

export function shouldHideNearSaltlake(camPos, coldOpt = true) {
  return Boolean(coldOpt && camPos && camPos.z < 650 && camPos.y < 80);
}

export async function fetchFloat32(url, { retries = 2, fetchFn = fetch, delayMs = 250 } = {}) {
  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      const res = await fetchFn(url);
      if (res.status === 404) return null;
      if (!res.ok) {
        if ([429, 502, 503, 504].includes(res.status) && attempt < retries) {
          await new Promise((r) => setTimeout(r, delayMs * (attempt + 1)));
          continue;
        }
        console.warn('saltlake binary fetch failed:', res.status, url);
        return null;
      }
      const ab = await res.arrayBuffer();
      if (!ab || ab.byteLength === 0 || (ab.byteLength % 4) !== 0) {
        if (attempt < retries) {
          await new Promise((r) => setTimeout(r, delayMs * (attempt + 1)));
          continue;
        }
        console.warn('saltlake binary unaligned byteLength:', ab?.byteLength, url);
        return null;
      }
      return new Float32Array(ab);
    } catch (err) {
      if (attempt < retries) {
        await new Promise((r) => setTimeout(r, delayMs * (attempt + 1)));
        continue;
      }
      console.warn('saltlake binary fetch error:', url, err);
      return null;
    }
  }
  return null;
}

const Q = new URLSearchParams(location.search);
const SLV1 = Q.get('slv1') === '1';
const DET = Q.get('det') !== '0';
// look-4 C2: the 中条山 teal look (veil .3, teal tint 1, albedo ×.45 → #2f7486) is a noon salt-lake look — the C2 gate saw dusk lose
// its warm haze (causeway_dusk .118) and the city view change (citywide .029). Like AtmoGrade it follows the camera into the salt-lake
// band (z 1300 → 2000 m) and the sun (3° → 20°); ?lk4= forces the weight (0 = main's backdrop, 1 = full look-4)
const LK4 = { value: 1 }, LK4_FIX = Q.get('lk4');
const MD_BEDS = [];   // veg-kit-4 (?gr5=1): bed outlines for the 麦冬 edge band
// veg-grade-1: foliage grade, default on (?vgr=0 off) (modules/veggrade.js); knobs ?vgrk= far gain ?vgrn= near gain ?vgrd0= ?vgrd1= (m) ?vgrs= chroma ?vgrr= red
// ?vgrx= groups left out (crown,hedge,card,bank,grass,bed,dyke); ?vgrg= ground base gain ?vgrc= ?vgrcs= clump colour ?vgrh0= ?vgrh1= camera-height ramp
const VGR = vgrParams(Q);
// look-5 (#37): the planar mirror pass marks far land (中条山 + plain, same 2.5→5 km / 5→15 m-above-brine test as the AtmoGrade
// far exemption) in the mirror RT's alpha (1 − mark; sky/near = 1). The brine then keeps the reflected range's colour: ?mfsat=
// lifts look-1's daylight mirror desaturation (mirsat .3) there, ?mfag= extends AtmoGrade's far exemption (lighting.js) to it.
// Both × LK4 / AtmoGrade amt (salt-lake band × daylight). Old (468a3c0): ?mfsat=0&mfag=0
const MIRP = { value: 0 }, MFSAT = +(Q.get('mfsat') ?? 1), MFAG = +(Q.get('mfag') ?? 1), MFDK = +(Q.get('mfdk') ?? 1); window.__slMfag = MFAG;   // ?mfdk=: reflected far land × (linear; 1 = off)
const FARFOG_Q = Q.get('farfog'), FARTINT_Q = Q.get('fartint');
const M3 = Q.get('m3') !== '0';   // module-m3: street furniture from the kit (宫灯 masts, junction signals; ?m3=0 = detail-1 lamps, ?m3lamp=cobra = detail-1 lamp through the kit)
const DET2 = DET && Q.get('det2') !== '0';
// det-water-1 R1 (default ON since defaults-on-1 2026-12-07; ?wat2=0 = old look): shoreline zones (U4 SIGGRAPH16 wetness A–D, Lagarde porosity, 运城 硝花 line) on the
// faces that meet the brine: dyke sides (mud), causeway wall (concrete), riprap (rock). Off → this block adds nothing.
const WAT2 = Q.get('wat2') !== '0';
const MAP_FIX = Q.get('mapfix') !== '0';

// Suppress WorldCover village boxes encroaching onto the Salt Lake Ave north approach (z <= 1650,
// strictly north of the z > 2000 Render Gate corridor and > 700 m east of temple_noon).
export function isVillageOnSaltlakeApproach(vx, vz, vw = 0, vd = 0) {
  if (!Number.isFinite(vx) || !Number.isFinite(vz)) return false;
  if (vz < 1220 || vz > 1650) return false;
  const ax = 1204, az = 1242, bx = 1461, bz = 1642;
  const dx = bx - ax, dz = bz - az;
  const l2 = dx * dx + dz * dz;
  const t = Math.max(0, Math.min(1, ((vx - ax) * dx + (vz - az) * dz) / l2));
  const d = Math.hypot(vx - (ax + t * dx), vz - (az + t * dz));
  return d < 52 + Math.max(vw || 0, vd || 0) * 0.5;
}
function shoreWet(mat, wl, poro, salt) {
  const prev = mat.onBeforeCompile;
  mat.onBeforeCompile = (sh, r) => { prev && prev.call(mat, sh, r); sh.uniforms.uSwWL = { value: wl };
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vSwP;')
      .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\n{ vec4 sw_ = modelMatrix * vec4( transformed, 1.0 ); vSwP = sw_.xyz; }');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
      varying vec3 vSwP; uniform float uSwWL; float swWet, swFilm, swSalt;
      float swH( vec2 p ) { p = fract( p * vec2( 0.3183, 0.3679 ) + 0.1 ); p *= 17.0; return fract( p.x * p.y * ( p.x + p.y ) ); }
      float swN( vec2 x ) { vec2 i = floor( x ), f = fract( x ); f = f * f * ( 3.0 - 2.0 * f );
        return mix( mix( swH( i ), swH( i + vec2( 1, 0 ) ), f.x ), mix( swH( i + vec2( 0, 1 ) ), swH( i + vec2( 1, 1 ) ), f.x ), f.y ); }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
      { vec2 q = vSwP.xz + vec2( vSwP.y * 0.37 );                       // along-shore coordinate (works on any wall orientation)
        float n1 = swN( q * 0.33 ), n2 = swN( q * 1.7 ), n3 = swN( q * 6.1 ), n4 = swN( q * 2.3 + 7.0 );
        float h = vSwP.y - uSwWL, fw = max( fwidth( vSwP.y ), 1e-4 );
        // C wet band: top 0.18–0.62 m above the line, ragged (capillary rise + wash), soft 8–14 cm fade (no straight cut)
        float top = 0.18 + 0.32 * n1 + 0.12 * n2 + 0.05 * ( n3 - 0.5 );
        swWet = 1.0 - smoothstep( top - 0.1 - 0.04 * n2, top + fw, h );
        // B meniscus / film: 2–6 cm glossy skin at the contact line
        swFilm = 1.0 - smoothstep( 0.02 + 0.04 * n2, 0.06 + 0.04 * n2 + fw, abs( h ) );
        // salt / 硝花 line 3–9 cm up: broken white crust (coverage ${salt.toFixed(2)}), box-filtered by footprint so it never aliases far out
        float c0 = 0.05 + 0.03 * ( n1 - 0.5 ) * 2.0 + 0.015 * ( n3 - 0.5 ), wdt = 0.012 + 0.012 * n2;
        float band = 1.0 - smoothstep( wdt, wdt + fw, abs( h - c0 ) );
        float cov = smoothstep( ${(1 - salt).toFixed(3)}, ${(1 - salt + 0.18).toFixed(3)}, n4 * 0.7 + n3 * 0.3 );
        float far_ = ${salt.toFixed(3)} * 0.55 * min( 1.0, 2.0 * wdt / fw );
        swSalt = mix( band * cov, far_ * ( 1.0 - smoothstep( 0.0, 3.0 * fw, abs( h - c0 ) - wdt ) ), smoothstep( 0.01, 0.04, fw ) );
        swWet *= step( -0.6, h );                                          // below the sheet: leave the material as it was
        diffuseColor.rgb *= mix( 1.0, ${(1 - 0.8 * poro).toFixed(3)}, swWet );                      // Lagarde: albedo × lerp(1, .2, porosity)
        diffuseColor.rgb = mix( diffuseColor.rgb, vec3( 0.86, 0.85, 0.81 ), swSalt * 0.85 ); }`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
      roughnessFactor = mix( roughnessFactor, roughnessFactor * 0.45, swWet ); roughnessFactor = mix( roughnessFactor, 0.06, swFilm * step( -0.6, vSwP.y - uSwWL ) );
      roughnessFactor = mix( roughnessFactor, 0.85, swSalt );`);
  };
  const k0 = mat.customProgramCacheKey.bind(mat);
  mat.customProgramCacheKey = () => k0() + '-sw' + poro + salt; mat.needsUpdate = true; return mat;
}   // detail-2: trunks/bark/branch crowns, greener tufts, kerb joints along the kerb, larger near-causeway ripple (?det2=0 = detail-1)   // detail-1: eye-level road / lamp / vegetation-card / near-causeway water detail (?det=0 = before)

// ---------- small geometry helpers ----------
function inPoly(px, pz, poly) {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, zi] = poly[i], [xj, zj] = poly[j];
    if ((zi > pz) !== (zj > pz) && px < (xj - xi) * (pz - zi) / ((zj - zi) || 1e-9) + xi) inside = !inside;
  }
  return inside;
}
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

// ---------- r6: foliage cards + leaf texture + cumulus sprites (own code, MIT like the repo) ----------
function leafCrown(rx, ry, n, cy, seed = 17) {   // n quads in an ellipsoid (rx, ry) centred at height cy; spherical normals
  let s = seed; const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  const P = [], N = [], UV = [], I = [], CC = [], c = new THREE.Vector3(0, cy, 0), v = new THREE.Vector3(), a = new THREE.Vector3(), b = new THREE.Vector3(), q = new THREE.Quaternion();
  for (let k = 0; k < n; k++) {
    // centre: denser toward the shell (light, open crowns), random orientation, size 1.5–2.3 m
    const u = r() * 2 - 1, th = r() * 6.283, rr = Math.pow(r(), 0.45), sq = Math.sqrt(1 - u * u);
    const o = new THREE.Vector3(sq * Math.cos(th) * rx * rr * 0.8, u * ry * rr * 0.75, sq * Math.sin(th) * rx * rr * 0.8).add(c);
    q.setFromEuler(new THREE.Euler(r() * 6.283, r() * 6.283, r() * 6.283)); const sz = 1.0 + r() * 0.5;
    a.set(sz / 2, 0, 0).applyQuaternion(q); b.set(0, sz / 2, 0).applyQuaternion(q); const base = P.length / 3;
    // r7: per-card occlusion + tint — cards deep in the crown and low on it get less sky (0.45–1), ±8 % hue/lum jitter
    const ao = 0.45 + 0.55 * Math.min(1, rr * 0.8 + 0.2 + 0.25 * u), jit = 0.92 + r() * 0.16, warm = (r() - 0.5) * 0.12;
    for (const [i, j, uu, vv] of [[-1, -1, 0, 0], [1, -1, 1, 0], [1, 1, 1, 1], [-1, 1, 0, 1]]) {
      v.copy(o).addScaledVector(a, i).addScaledVector(b, j); P.push(v.x, v.y, v.z);
      const nn = v.clone().sub(c); nn.y *= 0.8; nn.y += 0.35 * ry; nn.normalize(); N.push(nn.x, nn.y, nn.z); UV.push(uu, vv);
      CC.push(ao * jit * (1 + warm), ao * jit, ao * jit * (1 - warm)); }
    I.push(base, base + 1, base + 2, base, base + 2, base + 3);
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(UV, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(CC, 3)); g.setIndex(I); g.computeBoundingSphere(); return g;
}
function leafTexture(size = 256, seed = 23) {   // leaf cluster: ~700 small leaves, luminance 0.55–1 with a faint green cast
  const cv = document.createElement('canvas'); cv.width = cv.height = size; const g = cv.getContext('2d');
  let s = seed; const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  g.clearRect(0, 0, size, size);
  // r6 pass 2: a few twigs, leaves along them, lacy silhouette well inside the card (pass 1's dense disc showed square card edges)
  // r7: a matching tangent-space normal map — every leaf tilted its own way (random nx, ny) and domed along its midrib,
  // so a card is lit leaf by leaf instead of as one flat sheet; leaves darken toward their base (inner shadow)
  const cn = document.createElement('canvas'); cn.width = cn.height = size; const gn = cn.getContext('2d'); gn.fillStyle = 'rgb(128,128,255)'; gn.fillRect(0, 0, size, size);
  const tw = []; for (let t = 0; t < 7; t++) { const a = r() * 6.283; tw.push([a, 0.25 + r() * 0.18]); }
  for (let k = 0; k < 420; k++) {
    const [ta, tl] = tw[k % tw.length], u = Math.pow(r(), 0.7), ang = ta + (r() - 0.5) * 0.5 * (1 - u * 0.5), rad = u * tl * size + (r() - 0.5) * size * 0.05;
    const x = size / 2 + Math.cos(ang) * rad, y = size / 2 + Math.sin(ang) * rad;
    const L = 140 + r() * 115 - (rad / size) * 40, len = size * (0.022 + r() * 0.02), rot = r() * 6.283;
    g.save(); g.translate(x, y); g.rotate(rot);
    const gr = g.createLinearGradient && g.createLinearGradient(-len, 0, len, 0), top = `rgb(${(L * 0.95) | 0},${L | 0},${(L * 0.8) | 0})`;
    if (gr && gr.addColorStop) { gr.addColorStop(0, `rgb(${(L * 0.62) | 0},${(L * 0.7) | 0},${(L * 0.5) | 0})`); gr.addColorStop(1, top); }
    g.fillStyle = gr && gr.addColorStop ? gr : top; g.beginPath(); g.ellipse(0, 0, len, len * 0.42, 0, 0, 6.283); g.fill(); g.restore();
    const tx = (r() - 0.5) * 1.2, ty = (r() - 0.5) * 1.2;
    for (const [side, d] of [[-1, 0.35], [1, -0.35]]) {   // two halves either side of the midrib, tilted apart
      const nx = tx + Math.cos(rot + 1.5708) * d, ny = ty + Math.sin(rot + 1.5708) * d, nl = Math.hypot(nx, ny, 1);
      gn.save(); gn.translate(x, y); gn.rotate(rot); gn.fillStyle = `rgb(${((nx / nl * 0.5 + 0.5) * 255) | 0},${((-ny / nl * 0.5 + 0.5) * 255) | 0},${((1 / nl * 0.5 + 0.5) * 255) | 0})`;
      gn.beginPath(); gn.ellipse(0, side * len * 0.21, len, len * 0.21, 0, 0, 6.283); gn.fill(); gn.restore(); }
  }
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  t.userData.normal = new THREE.CanvasTexture(cn); t.userData.normal.anisotropy = 4; return t;
}
// r9 · eye-level material detail without new textures (?eyer=0 off): world-space value noise modulates the albedo in the
// fragment shader. 'hedge' = clipped-privet leaf clumps (dark gaps, lighter sunlit tips, lighter top face); 'wall' =
// weathered concrete (mottling, faint 3 m panel joints, darker wet band toward the waterline at wl). Own code.
// r10: hedge mean gain — r9's 0.62 base darkened the hedge ~16 % on average (eye p50 108 → 97); ?eyehg= (0.62 = r9)
const EYEHG = (+(new URLSearchParams(location.search).get('eyehg') ?? 0.74)).toFixed(3);
const HEDGEAA = new URLSearchParams(location.search).get('hedgeaa') !== '0';
const KERBJ = DET2 && new URLSearchParams(location.search).get('kerbj') !== '0';
function worldDetail(mat, kind, wl = 0) {
  const prev = mat.onBeforeCompile;
  mat.onBeforeCompile = (sh, r) => { prev && prev.call(mat, sh, r); sh.uniforms.uWL = { value: wl };
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWdP; varying vec3 vWdN; varying float vWdA;').replace('#include <uv_vertex>', '#include <uv_vertex>\nvWdA = uv.y;')
      .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\n{ vec4 wp_ = modelMatrix * vec4( transformed, 1.0 );\n#ifdef USE_INSTANCING\n wp_ = modelMatrix * instanceMatrix * vec4( transformed, 1.0 );\n#endif\n vWdP = wp_.xyz; vWdN = normalize( mat3( modelMatrix ) * objectNormal ); }');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
      varying vec3 vWdP; varying vec3 vWdN; varying float vWdA; uniform float uWL;
      float wdH( vec3 p ) { p = fract( p * 0.3183099 + 0.1 ); p *= 17.0; return fract( p.x * p.y * p.z * ( p.x + p.y + p.z ) ); }
      float wdN( vec3 x ) { vec3 i = floor( x ), f = fract( x ); f = f * f * ( 3.0 - 2.0 * f );
        return mix( mix( mix( wdH( i ), wdH( i + vec3( 1, 0, 0 ) ), f.x ), mix( wdH( i + vec3( 0, 1, 0 ) ), wdH( i + vec3( 1, 1, 0 ) ), f.x ), f.y ),
                    mix( mix( wdH( i + vec3( 0, 0, 1 ) ), wdH( i + vec3( 1, 0, 1 ) ), f.x ), mix( wdH( i + vec3( 0, 1, 1 ) ), wdH( i + vec3( 1, 1, 1 ) ), f.x ), f.y ), f.z ); }`)
      .replace('#include <color_fragment>', '#include <color_fragment>\n' + (kind === 'stone' ? `{
        float fw = length( fwidth( vWdP ) ), m1 = wdN( vWdP * 1.3 ), m2 = mix( 0.5, wdN( vWdP * 23.0 ), 1.0 - smoothstep( 0.015, 0.06, fw ) );
        float jx = ${KERBJ ? kerbJointGLSL('vWdA') : 'abs( fract( ( vWdP.x + vWdP.z ) / 1.0 ) - 0.5 )'};   // detail-2: 1 m joints along the kerb (station), was world x+z
        float joint = ( 1.0 - smoothstep( 0.0, 0.008 + fw * 0.5, 0.5 - jx ) ) * ( 1.0 - smoothstep( 0.05, 0.2, fw ) );
        diffuseColor.rgb *= ( 0.9 + 0.14 * m1 ) * ( 0.9 + 0.2 * m2 ) * ( 1.0 - ${M1.kerb.jointDark.toFixed(3)} * joint );
        diffuseColor.rgb *= mix( 1.0, 0.82, smoothstep( 0.55, 0.85, wdN( vWdP * vec3( 0.4, 3.0, 0.4 ) ) ) * ( 1.0 - smoothstep( 0.1, 0.25, vWdN.y ) ) ); }` : kind === 'hedge' ? `{
        // r11: filter-width fade (skill rule 9) — the 19/m leaf noise aliased into pixel blocks beyond ~5 m (?hedgeaa=0 = r10)
        float fw = ${HEDGEAA ? 'min( length( dFdx( vWdP ) ), length( dFdy( vWdP ) ) )' : '0.0'};   // r11e: minor axis, so the grazing top face keeps its leaves
        // r11b: the square 'pixel blocks' were the axis-aligned value-noise lattice itself → two rotated lattices per octave
        float a1 = 1.0 - smoothstep( 0.12, 0.45, fw ), a2 = 1.0 - smoothstep( 0.03, 0.12, fw );
        ${HEDGEAA ? `const mat3 wdR = mat3( 0.00, 0.80, 0.60, -0.80, 0.36, -0.48, -0.60, -0.48, 0.64 );
        vec3 q1 = wdR * vWdP, q2 = wdR * q1 + 3.1;
        float n1 = mix( 0.5, clamp( ( wdN( q1 * 6.0 ) + wdN( q2 * 8.3 ) - 1.0 ) * 1.4 + 0.5, 0.0, 1.0 ), a1 );
        float n2 = mix( 0.5, clamp( ( wdN( q1 * 19.0 ) + wdN( q2 * 26.0 ) - 1.0 ) * 1.4 + 0.5, 0.0, 1.0 ), a2 ), n3 = wdN( vWdP * 0.7 );` :
        `float n1 = wdN( vWdP * 6.0 ), n2 = wdN( vWdP * 19.0 ), n3 = wdN( vWdP * 0.7 );`}
        float leaf = smoothstep( 0.25, 0.75, n1 * 0.6 + n2 * 0.4 );
        float gap = smoothstep( 0.62, 0.9, 1.0 - n2 ) * 0.55;
        diffuseColor.rgb *= ( ${EYEHG} + 0.62 * leaf ) * ( 1.0 - gap ) * ( 0.85 + 0.3 * n3 ) * ( 1.0 + 0.22 * smoothstep( 0.5, 0.95, vWdN.y ) );
        diffuseColor.rgb = mix( diffuseColor.rgb, diffuseColor.rgb * vec3( 1.12, 1.05, 0.8 ), smoothstep( 0.6, 0.9, n1 ) * 0.5 ); }` : `{
        float m1 = wdN( vWdP * 0.9 ), m2 = wdN( vWdP * 7.0 ), m3 = wdN( vWdP * vec3( 0.15, 2.5, 0.15 ) );
        float jx = abs( fract( ( vWdP.x + vWdP.z ) / 3.0 ) - 0.5 );
        diffuseColor.rgb *= ( 0.86 + 0.14 * m1 ) * ( 0.95 + 0.07 * m2 ) * ( 0.94 + 0.06 * m3 ) * ( 1.0 - 0.18 * ( 1.0 - smoothstep( 0.0, 0.012, 0.5 - jx ) ) );
        float wet = 1.0 - smoothstep( uWL + 0.2, uWL + 1.6 + 0.6 * m1, vWdP.y );
        diffuseColor.rgb *= mix( 1.0, ${WAT2 ? '0.8' : '0.55'}, wet ) * mix( 1.0, 0.9, smoothstep( 0.55, 0.8, m3 ) ); }`));
  };
  mat.customProgramCacheKey = () => 'wd-' + kind + EYEHG + HEDGEAA + KERBJ + (WAT2 ? 'w2' : ''); mat.needsUpdate = true; return mat;
}
// detail-4 · belt hedge body (?hb=0 = detail-3 box): knobs ?hbc= albedo hex, ?hbt= top-face lift, ?hby= top-face yellowing,
// ?hbb= foot darkness (interior shade at aH 0), ?hbn= leaf-clump normal strength. Values 【估】, scored on the hedge crops of
// lookdev_vegrow vs the eye-level 盐湖大道 photo (local only): defaults = detail-4 H2a (hedge veg palette ΔE 11.47 → 8.04, mean 9.68 → 6.21,
// a* −10.3 → −8.3 vs photo −8.0; b* 4.4 → 7.8 — yellowness floor ≈8 from AgX/sky, IMPOSSIBLE #35).
// Top face: ?hbs=1 (default) replaces the lit/yellowed top with grey-green ?hbtc (4c5e38) — the drone gate views (platform, junction)
// see mostly the top, where the reference hedge is neutral grey-green; H2a's yellow top cost +.003–.004 FLIP there (?hbs=0 = H2a).
// Final look = detail-4 V1: hedge veg palette ΔE 11.47 → 8.72, mean 9.68 → 7.04. Own code.
const HEDGEB = () => { const q = new URLSearchParams(location.search); if (q.get('hb') === '0') return null;
  const n = (k, d) => +(q.get(k) ?? d);
  return { col: parseInt(q.get('hbc') || '646e10', 16), top: n('hbt', 0.45), yel: n('hby', 0.8), foot: n('hbb', 0.55), nrm: n('hbn', 0.6),
    tc: new THREE.Color(parseInt(q.get('hbtc') || '4c5e38', 16)), ts: n('hbs', 1) }; };
function hedgeBody(mat, HB) {
  const prev = mat.onBeforeCompile, f = (x) => (+x).toFixed(3);
  mat.onBeforeCompile = (sh, r) => { prev && prev.call(mat, sh, r);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float aH; varying float vHbH;').replace('#include <uv_vertex>', '#include <uv_vertex>\nvHbH = aH;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vHbH;')
      .replace('#include <color_fragment>', `#include <color_fragment>
      { float tp = smoothstep( 0.5, 0.95, vWdN.y ), cl = wdN( vWdP * 2.3 );
        diffuseColor.rgb *= mix( ${f(1 - HB.foot)}, 1.0, smoothstep( 0.0, 0.85, vHbH ) * ( 0.75 + 0.25 * cl ) + tp );   // foot / interior shade
        diffuseColor.rgb *= 1.0 + ${f(HB.top)} * tp;
        diffuseColor.rgb = mix( diffuseColor.rgb, diffuseColor.rgb * vec3( 1.15, 1.08, 0.6 ), ${f(HB.yel)} * ( tp * 0.7 + 0.3 * smoothstep( 0.4, 0.8, cl ) ) * ( 1.0 - ${f(HB.ts)} ) );
        diffuseColor.rgb = mix( diffuseColor.rgb, vec3( ${f(HB.tc.r)}, ${f(HB.tc.g)}, ${f(HB.tc.b)} ) * ( 0.85 + 0.3 * cl ), ${f(HB.ts)} * tp ); }   // ?hbs: grey-green top (drone views)
      `)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
      { float fwN = min( length( dFdx( vWdP ) ), length( dFdy( vWdP ) ) ), e = 0.08, k = ${f(HB.nrm)} * ( 1.0 - smoothstep( 0.05, 0.25, fwN ) );
        vec3 p = vWdP * 2.3; float c0 = wdN( p );
        vec3 g = vec3( wdN( p + vec3( e, 0, 0 ) ) - c0, wdN( p + vec3( 0, e, 0 ) ) - c0, wdN( p + vec3( 0, 0, e ) ) - c0 ) / e;   // leaf-clump bumps (2.3 /m)
        normal = normalize( normal - k * 0.35 * mat3( viewMatrix ) * g ); }`); };
  const pk = mat.customProgramCacheKey; mat.customProgramCacheKey = () => pk.call(mat) + '-hb' + JSON.stringify(HB); mat.needsUpdate = true; return mat;
}
// r11 · walk pavers (?walkp=0 → r8 Poly Haven pavement_04, dark brown brick). The 盐湖大道 walks read as neutral mid-grey
// concrete pavers in the reference stills (sampled ≈ #717273 in the graded drone frames, plaza #848b8c) → own canvas:
// 0.6 × 0.3 m running bond along the walk, per-stone tone ±6 %, aggregate speckle, a few darker worn/stained stones,
// joints as grooves in a matching normal map. 512 px = 2.4 m. Own code, no photo pixels.
// r11 runs a3/a4/a5 (eye): walkt 150/115/95 → FLIP .703/.679/.663, walk renders luma 178/146/127 → default 95.
function paverTexture(base = 95, seed = 31) {
  const S = 512, PX = S / 2.4, cv = document.createElement('canvas'), cn = document.createElement('canvas'); cv.width = cv.height = cn.width = cn.height = S;
  const g = cv.getContext('2d'), h = new Float32Array(S * S); let ps = seed; const r = () => ((ps = (ps * 16807) % 2147483647) / 2147483647);
  const col = new Float32Array(S * S).fill(base * 0.62);                   // joints (sand-filled, darker)
  const sw = Math.round(0.3 * PX), sl = Math.round(0.6 * PX), J = 3;      // u across = 0.3 m, v along = 0.6 m
  for (let cx = 0; cx < S / sw; cx++) for (let cy = -1; cy < S / sl + 1; cy++) {
    const y0 = cy * sl + (cx % 2) * sl / 2, v = base * (1 + (r() - 0.5) * 0.12) * (r() < 0.06 ? 0.86 : 1), tw = r() * 0.04;
    for (let y = Math.max(0, Math.round(y0) + J); y < Math.min(S, Math.round(y0 + sl) - J); y++) for (let x = cx * sw + J; x < (cx + 1) * sw - J; x++) {
      const e = Math.min(x - cx * sw - J, (cx + 1) * sw - J - 1 - x, y - y0 - J, y0 + sl - J - 1 - y);   // px from stone edge
      col[y * S + x] = v * (1 + tw * ((x + y) % 7) / 7) * (e < 2 ? 0.94 : 1); h[y * S + x] = Math.min(1, 0.4 + e * 0.2); } }
  const img = g.createImageData(S, S);
  for (let i = 0; i < S * S; i++) { const n = (r() - 0.5) * 26 * (h[i] > 0 ? 1 : 0.4) + (r() < 0.02 ? 30 : 0), c = Math.max(0, Math.min(255, col[i] + n));
    img.data[i * 4] = c; img.data[i * 4 + 1] = Math.min(255, c * 1.005 + 0.5); img.data[i * 4 + 2] = Math.min(255, c * 1.02 + 1); img.data[i * 4 + 3] = 255; }
  g.putImageData(img, 0, 0);
  const gn = cn.getContext('2d'), nimg = gn.createImageData(S, S), H = (x, y) => h[((y + S) % S) * S + ((x + S) % S)];
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { const dx = (H(x + 1, y) - H(x - 1, y)) * 1.2, dy = (H(x, y + 1) - H(x, y - 1)) * 1.2, l = Math.hypot(dx, dy, 1), i = (y * S + x) * 4;
    nimg.data[i] = (-dx / l * 0.5 + 0.5) * 255; nimg.data[i + 1] = (dy / l * 0.5 + 0.5) * 255; nimg.data[i + 2] = (1 / l * 0.5 + 0.5) * 255; nimg.data[i + 3] = 255; }
  gn.putImageData(nimg, 0, 0);
  const mk = (c, srgb) => { const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(1 / 2.4, 1 / 2.4); t.anisotropy = 8; if (srgb) t.colorSpace = THREE.SRGBColorSpace; return t; };
  return { map: mk(cv, true), normalMap: mk(cn, false) };
}
function cumulusAtlas(W = 512, H = 256, seed = 41) {   // 2×2 atlas of cumulus: gaussian puffs on a flat base, fbm-eroded,
  // lit by the transmittance toward a high sun (density summed upward) → bright cauliflower tops, grey-blue flat bases
  const CUS = +(new URLSearchParams(location.search).get('cusoft') ?? 1);   // r9 a2: FLIP neutral, local 8.4 → 7.4, visibly softer → default 1   // r9 softness (see shading below)
  const img = { data: new Uint8Array(W * 2 * H * 2 * 4) };   // DataTexture rows bottom-up: row index flipped below
  let s = seed; const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  for (let cell = 0; cell < 4; cell++) {
    // r6 pass 2: 2–4 towers per cloud, many small puffs (cauliflower), flat shared base (pass 1 read as single round domes)
    const puffs = [], nt = 2 + (r() * 3 | 0);
    for (let t = 0; t < nt; t++) { const tx = (r() - 0.5) * 0.62, th = (0.35 + r() * 0.5) * (1 - Math.abs(tx) * 0.9), tw = 0.1 + r() * 0.08;
      for (let k = 0; k < 26; k++) { const v = r(), x = tx + (r() - 0.5) * 2 * tw * (1.15 - v * 0.6), y = v * th;
        puffs.push([x * W + W / 2, H * 0.9 - (0.06 + y * 0.92) * H, (0.035 + r() * 0.05) * W * (1.25 - v * 0.5)]); } }
    for (let k = 0; k < 18; k++) puffs.push([(r() - 0.5) * 0.8 * W + W / 2, H * (0.82 + r() * 0.06), (0.03 + r() * 0.03) * W]);   // skirt along the base
    const D = new Float32Array(W * H), D0 = new Float32Array(W * H);   // D0: puffs only (shading), D: + edge noise (alpha)
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { let d = 0;
      for (const [px, py, pr] of puffs) { const dx = x - px, dy = y - py, q = (dx * dx + dy * dy) / (pr * pr); if (q < 4) d += Math.exp(-q * 2.2); }
      const n = 0.5 * Math.sin(x * 0.11 + y * 0.07 + cell) * Math.sin(y * 0.13 - x * 0.05) + 0.25 * Math.sin(x * 0.31 + y * 0.23) * Math.sin(y * 0.29 - x * 0.17 + cell * 2);
      d = (d + n * 0.18) * Math.min(1, Math.max(0, (H * 0.93 - y) / (H * 0.04)));   // flat base
      d *= Math.min(1, x / (W * 0.06), (W - 1 - x) / (W * 0.06), y / (H * 0.05));   // stay inside the atlas cell
      D[y * W + x] = d; D0[y * W + x] = d - n * 0.18 * Math.min(1, Math.max(0, (H * 0.93 - y) / (H * 0.04))); }
    const ox = (cell & 1) * W, oy = (cell >> 1) * H;
    // shading: transmittance toward the sun (summed density above) × a puff term from the density gradient (each puff's
    // sun-facing upper edge bright, its underside grey) × a darker flat base
    for (let x = 0; x < W; x++) { let acc = 0;
      for (let y = 0; y < H; y++) { const d = D[y * W + x]; acc += Math.max(d, 0) * 0.035; const T = Math.exp(-acc * 1.2);
        const gx = (D0[y * W + Math.min(x + 3, W - 1)] - D0[y * W + Math.max(x - 3, 0)]), gy = (D0[Math.min(y + 3, H - 1) * W + x] - D0[Math.max(y - 3, 0) * W + x]);
        const gl = Math.hypot(gx, gy) + 1e-6, lam = (-gx / gl) * 0.35 + (-gy / gl) * -0.94, pf = Math.min(1, gl * 4);
        const sh = 0.8 + 0.26 * lam * pf, base = 0.84 + 0.16 * Math.min(1, (H * 0.9 - y) / (H * 0.22));
        // r9 ?cusoft (0 = r8): wider alpha ramp with a smooth toe (wispy, not cut-out edges), flatter puff relief and more
        // self-shadowing from the summed density (grey-blue cores/bases → reads volumetric, less cartoon cauliflower)
        const a = CUS > 0 ? Math.pow(Math.min(1, Math.max(0, (d - 0.22 + 0.14 * CUS) / (0.25 + 0.45 * CUS))), 1 + 0.6 * CUS) : Math.min(1, Math.max(0, (d - 0.22) / 0.25)),
          L = Math.min(1.05, (1 + (sh - 1) * (1 - 0.6 * CUS)) * (0.8 + 0.2 * T - 0.18 * CUS * (1 - T)) * base), i = ((2 * H - 1 - (oy + y)) * W * 2 + ox + x) * 4;
        img.data[i] = 255 * Math.min(1, L * 0.97); img.data[i + 1] = 255 * Math.min(1, L * 0.985); img.data[i + 2] = 255 * Math.min(1, L * 1.0 + (1 - T) * 0.04); img.data[i + 3] = 255 * a; } }
  }
  const t = new THREE.DataTexture(img.data, W * 2, H * 2); t.colorSpace = THREE.SRGBColorSpace; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter;
  t.magFilter = THREE.LinearFilter; t.anisotropy = 4; t.needsUpdate = true; return t;
}

// ---------- planar reflection (Reflector.js method, MIT) ----------
const MIRCLIP = new URLSearchParams(location.search).get('mirclip') === '1';   // r6: opt-in (did not remove the stair-step, runs h0 vs g1)
const MIR_FAST = new URLSearchParams(location.search).get('mirfast') !== '0';
const MIRROR_SKIP_NAMES = new Set([
  'n0-ground', 'nmerge', 'BGradeInteractRoot', 'S3CampusRoot', 'S4HighrisesRoot',
  'V10EstatesRoot', 'S5ModularRoot', 'outer-city-furniture', 'city-assembler-m4', 'parkveg-biome',
  'veg2-city-pools', 'amap_storefronts', 'bus-stops', 'city-m3-cobra', 'm4_glbkit',
  'ViaductsRoot', 'MobilityNpcRoot', 'Wave1_AAA_Hero_Buildings', 'veh-parked-v2',
  'WildlifeRoot', 'sl-villages', 'sl-villages-shadow', 'sl-cars',
]);
class PlanarMirror {
  constructor(renderer, scene, camera, y, scale = 0.5) {
    Object.assign(this, { renderer, scene, camera, y });
    const sz = renderer.getDrawingBufferSize(new THREE.Vector2());
    // r7: the reflected 中条山 'staircase' (r5–r6, five hypotheses) is plain edge aliasing of the mirror RT: three's RTs carry
    // no AA (the main pass gets MSAA + SMAA), and at half resolution every aliased ridge/facet edge is magnified ×2 on the
    // brine (r6 c2 full-res crop: the steps shrink to 1 px but stay). MSAA on the mirror RT (?mirms=, 0 = r6) — the fix
    // three.js forum / PR #31542 give for the Reflector (discourse.threejs.org/t/poor-resolution-in-reflector/26595).
    this.scale = scale; const ms = +(new URLSearchParams(location.search).get('mirms') ?? 4);
    this.rt = new THREE.WebGLRenderTarget(Math.max(2, sz.x * scale | 0), Math.max(2, sz.y * scale | 0), { type: THREE.HalfFloatType, samples: ms });
    this.rt.texture.generateMipmaps = false;
    this.vcam = new THREE.PerspectiveCamera(); this.vcam.name = 'mirror'; this.texM = new THREE.Matrix4(); this.done = false; this.hide = []; this.show = [];
    this._skipCache = []; this._faceCache = []; this._cacheTick = 0; this._cacheChildren = -1; this.updatedMatrixThisFrame = false;
    const tick = () => { this.done = false; this.updatedMatrixThisFrame = false; requestAnimationFrame(tick); }; requestAnimationFrame(tick);
  }
  _refreshFastCaches() {
    if (this.scene.children.length !== this._cacheChildren || (this._cacheTick++ % 60) === 0) {
      const skips = [], faces = [];
      for (const top of this.scene.children) {
        if (MIRROR_SKIP_NAMES.has(top.name || '')) {
          skips.push(top);
          continue;
        }
        if (top.name === 'saltlake') {
          for (const ch of top.children) {
            const nm = ch.name || '';
            if (MIRROR_SKIP_NAMES.has(nm)) skips.push(ch);
            else if (nm === 'sl-face' && ch.isMesh && ch.userData?.aoGeo) faces.push(ch);
          }
        }
      }
      this._skipCache = skips;
      this._faceCache = faces;
      this._cacheChildren = this.scene.children.length;
      this._cacheTick = 1;
    }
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
    vc.far = cam.far; vc.near = cam.near; vc.fov = cam.fov; vc.updateMatrixWorld(); vc.projectionMatrix.copy(cam.projectionMatrix);
    this.texM.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1).multiply(vc.projectionMatrix).multiply(vc.matrixWorldInverse);
    // oblique near plane = water plane (Lengyel), as in Reflector.js
    // r6: the oblique near plane skews the far plane and spends the depth range on it: at 8–20 km (中条山, its foothills and the
    // villages) the mirror's depth test stair-stepped the reflected ridge (same with ripples off and with a full-res RT, runs
    // c1/c2/f1). Default now = a user clip plane at the water (renderer.clippingPlanes) with the normal projection;
    // ?mirclip=0 → r1–r5 oblique matrix.
    if (!MIRCLIP) {
    const plane = new THREE.Plane().setFromNormalAndCoplanarPoint(N, P).applyMatrix4(vc.matrixWorldInverse);
    const clip = new THREE.Vector4(plane.normal.x, plane.normal.y, plane.normal.z, plane.constant), pm = vc.projectionMatrix.elements;
    const q = new THREE.Vector4((Math.sign(clip.x) + pm[8]) / pm[0], (Math.sign(clip.y) + pm[9]) / pm[5], -1, (1 + pm[10]) / pm[14]);
    clip.multiplyScalar(2 / clip.dot(q)); pm[2] = clip.x; pm[6] = clip.y; pm[10] = clip.z + 1 - 0.003; pm[14] = clip.w;
    vc.projectionMatrixInverse.copy(vc.projectionMatrix).invert(); }
    const r = this.renderer, prevRT = r.getRenderTarget(), prevAuto = r.shadowMap.autoUpdate, prevXR = r.xr.enabled;
    for (const o of this.hide) o.visible = false; for (const o of this.show) o.visible = true;
    r.xr.enabled = false; r.shadowMap.autoUpdate = false;
    const prevCA = r.getClearAlpha(); r.setClearAlpha(1); MIRP.value = 1;   // look-5: alpha = far-land mark (1 = none)
    r.setRenderTarget(this.rt); r.state.buffers.depth.setMask(true); if (r.autoClear === false) r.clear();
    const C = window.__yhCull; if (C) C.apply(vc, 2);                 // r5: contribution culling for the mirror camera
    const prevClip = r.clippingPlanes; if (MIRCLIP) { this.cp = this.cp || [new THREE.Plane(new THREE.Vector3(0, 1, 0), -(this.y - 0.05))]; r.clippingPlanes = this.cp; }
    const far = !!window.__slOutside; if (far) vc.layers.set(6);   // city-4: camera outside the strip → mirror draws layer 6 only (merge.js distanceRules)
    const tempHidden = [];
    const tempFaceGeos = [];
    if (MIR_FAST && !far) {
      this._refreshFastCaches();
      for (let i = 0; i < this._skipCache.length; i++) {
        const o = this._skipCache[i];
        if (o.visible) { o.visible = false; tempHidden.push(o); }
      }
      for (let i = 0; i < this._faceCache.length; i++) {
        const m = this._faceCache[i];
        if (m.visible && m.userData.aoGeo) {
          tempFaceGeos.push([m, m.geometry]);
          m.geometry = m.userData.aoGeo;
        }
      }
    }
    const prevMw = this.scene.matrixWorldAutoUpdate;
    if (MIR_FAST && !MIRCLIP) this.scene.matrixWorldAutoUpdate = false;
    try {
      r.render(this.scene, vc);
      this.updatedMatrixThisFrame = true;
    } finally {
      this.scene.matrixWorldAutoUpdate = prevMw;
      for (let i = 0; i < tempFaceGeos.length; i++) tempFaceGeos[i][0].geometry = tempFaceGeos[i][1];
      for (let i = 0; i < tempHidden.length; i++) tempHidden[i].visible = true;
    }
    if (far) vc.layers.set(0);
    r.clippingPlanes = prevClip; MIRP.value = 0; r.setClearAlpha(prevCA);
    if (C) C.apply(this.camera);
    r.xr.enabled = prevXR; r.shadowMap.autoUpdate = prevAuto; r.setRenderTarget(prevRT);
    for (const o of this.hide) o.visible = true; for (const o of this.show) o.visible = false;
  }
  resize(w, h, scale = this.scale) { this.rt.setSize(Math.max(2, w * scale | 0), Math.max(2, h * scale | 0)); }
}

// never let the opt-in strip block the main world: any failure is logged and the city still loads
export async function init(scene, ctx) {
  try { return await build(scene, ctx); } catch (e) { console.error('saltlake init failed', e); return null; }
}

async function build(scene, ctx) {
  const { renderer, camera, base } = ctx;
  const PERF_SPIKE_FIX = Q.get('perfspike') !== '0';
  const B = base + 'saltlake/', TEXB = B + 'tex/';
  const fj = (f) => fetchJSONCached(B + f, { allowNull: true });
  const [meta, water, dykes, cw, feats, blds, far, face] = await Promise.all(['meta.json', 'water.json', 'dykes.json', 'causeway.json', 'features.json', 'buildings.json', 'far.json',
    (Q.get('face50') === '1' ? 'face50.json' : 'face.json')].map(f => fj(f).catch(() => null)));   // r14: face 30 m (?face50=1 → r13 50 m grid + bake)
  // backdrop (中条山 ~10–20 km south) needs a longer far plane than the city's 6 km
  camera.far = Math.max(camera.far, 45000); camera.updateProjectionMatrix();
  const root = new THREE.Group(); root.name = 'saltlake'; scene.add(root);
  const loader = new THREE.TextureLoader();
  const tx = (f, srgb, size) => { const t = loader.load(TEXB + f); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(1 / size, 1 / size); t.anisotropy = 8; if (srgb) t.colorSpace = THREE.SRGBColorSpace; return t; };
  const WL = meta.water_level, T = meta.terrain;
  // city-2: the streamed city tiles (city.js, on by default with ?sl=1, ?city=0 off) replace the far chunks / face chunks /
  // generic village boxes under them; their manifest lists which (far_hole, face_hole, tiles)
  const CITY = Q.get('city') !== '0' ? await fetch(base + 'city/manifest.json').then(r => r.ok ? r.json() : null).catch(() => null) : null;
  const cityTiles = new Set(CITY ? CITY.tiles.map(t => t.r + ',' + t.c) : []);
  const inCityXZ = (x, z) => CITY && cityTiles.has(Math.floor((z - CITY.z0) / CITY.tile) + ',' + Math.floor((x - CITY.x0) / CITY.tile));

  // extend the walkable extent so the player / shot focus can sit over the strip (player height still uses the
  // north grid; walking the strip is round 2)
  if (ctx.world && ctx.world.extent) { const E = ctx.world.extent; E.x1 = Math.max(E.x1, meta.extent.x1); E.z1 = Math.max(E.z1, meta.extent.z1); }

  // ---------- terrain ----------
  const Hs = await fetchFloat32(B + T.file);
  if (!Hs) throw new Error('saltlake terrain unavailable: ' + T.file);
  // r9: with the near-causeway dykes submerged (?dsub), the 30 m DEM still pokes 1–4 m above WL in their footprints (brown
  // flats in the causeway shot where the summer still shows open water) → clamp terrain inside a submerged dyke's bbox (+20 m)
  // to WL − 1 m, except within 45 m of the causeway centreline (its own embankment)
  { const DS = (Q.get('season') || 'summer') === 'summer' ? +(Q.get('dsub') ?? 600) : 0;
    if (DS > 0 && Q.get('dsubt') !== '0') { const cl_ = cw.cl, nc = (x, z) => { let d = 1e9; for (let i = 1; i < cl_.length; i++) { const [ax, az] = cl_[i - 1], [bx, bz] = cl_[i], vx = bx - ax, vz = bz - az, t = Math.max(0, Math.min(1, ((x - ax) * vx + (z - az) * vz) / (vx * vx + vz * vz))); d = Math.min(d, Math.hypot(x - ax - vx * t, z - az - vz * t)); } return d; };
      for (const d of dykes.d) { if (!d.p.some(([x, z]) => nc(x, z) < DS)) continue;
        let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; for (const [x, z] of d.p) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); }
        const j0 = Math.max(0, Math.floor((x0 - 20 - T.x0) / T.step)), j1 = Math.min(T.nx - 1, Math.ceil((x1 + 20 - T.x0) / T.step)), i0 = Math.max(0, Math.floor((z0 - 20 - T.z0) / T.step)), i1 = Math.min(T.nz - 1, Math.ceil((z1 + 20 - T.z0) / T.step));
        for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) { const k = i * T.nx + j; if (Hs[k] > WL - 1 && nc(T.x0 + j * T.step, T.z0 + i * T.step) > 45) Hs[k] = WL - 1; } } } }
  if (MAP_FIX && feats?.island?.p?.length > 3 && Number.isFinite(feats.island.y)) {
    const ip = feats.island.p, capY = feats.island.y - 0.15;
    let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9;
    for (const [x, z] of ip) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (z < z0) z0 = z; if (z > z1) z1 = z; }
    const j0 = Math.max(0, Math.floor((x0 - T.x0) / T.step)), j1 = Math.min(T.nx - 1, Math.ceil((x1 - T.x0) / T.step));
    const i0 = Math.max(0, Math.floor((z0 - T.z0) / T.step)), i1 = Math.min(T.nz - 1, Math.ceil((z1 - T.z0) / T.step));
    for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) {
      const gx = T.x0 + j * T.step, gz = T.z0 + i * T.step;
      const k = i * T.nx + j;
      if (Hs[k] > capY && inPoly(gx, gz, ip)) Hs[k] = capY;
    }
  }
  window.__slStripHeightAt = (x, z) => {
    const fj = (x - T.x0) / T.step, fi = (z - T.z0) / T.step;
    if (fj < 0 || fj > T.nx - 1 || fi < 0 || fi > T.nz - 1) return null;
    const j0 = Math.min(Math.floor(fj), T.nx - 2), i0 = Math.min(Math.floor(fi), T.nz - 2);
    const tx = fj - j0, tz = fi - i0;
    const a = Hs[i0 * T.nx + j0], b = Hs[i0 * T.nx + j0 + 1];
    const c = Hs[(i0 + 1) * T.nx + j0], d = Hs[(i0 + 1) * T.nx + j0 + 1];
    const h = (a * (1 - tx) + b * tx) * (1 - tz) + (c * (1 - tx) + d * tx) * tz;
    return Number.isFinite(h) && h > WL - 0.5 ? h : null;
  };
  window.__yhTerrain?.registerSource?.('saltlake_strip', {
    priority: 55,
    heightAt: (x, z) => (window.__slStripHeightAt ? window.__slStripHeightAt(x, z) : null),
  });
  window.__yhTerrain?.notifyRegionReady?.('saltlake_strip', new Set(['hero_buildings', 'active_player']));
  {
    const G = meta.ground, nx = T.nx, nz = T.nz, pos = new Float32Array(nx * nz * 3), uv = new Float32Array(nx * nz * 2);
    for (let i = 0; i < nz; i++) for (let j = 0; j < nx; j++) { const k = i * nx + j, x = T.x0 + j * T.step, z = T.z0 + i * T.step;
      pos[k * 3] = x; pos[k * 3 + 1] = Hs[k]; pos[k * 3 + 2] = z; uv[k * 2] = (x - G.x0) / (G.x1 - G.x0); uv[k * 2 + 1] = 1 - (z - G.z0) / (G.z1 - G.z0); }
    const idx = new Uint32Array((nx - 1) * (nz - 1) * 6); let n = 0;
    for (let i = 0; i < nz - 1; i++) for (let j = 0; j < nx - 1; j++) { const a = i * nx + j, b = a + 1, c = a + nx, d = c + 1; idx[n++] = a; idx[n++] = c; idx[n++] = b; idx[n++] = b; idx[n++] = c; idx[n++] = d; }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setIndex(new THREE.BufferAttribute(idx, 1)); g.computeVertexNormals();
    const tex = await loader.loadAsync(B + G.file); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
    const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ map: tex, roughness: 0.95 })); m.receiveShadow = true; m.name = 'sl-terrain'; root.add(m);
  }

  // city-10 (v0.22): one ground colour for the plain — the ESA WorldCover S2 true-colour composite (pipeline/ring/build_ground.py,
  // 50 m, gain-matched to the city tiles' WorldCover palette) replaces the summer palette on the far backdrop's plain, the
  // face bake's plain north/west of the lake and the ring ground (ring.js), so far, ring and city meet in one tan instead
  // of the v0.20–v0.21 green-vs-tan diagonal seam (ringw). Weight: elevation fade 150–350 m above the brine (中条山 keeps
  // its palette) × lake mask: inside the GLO-30 face box, between the lake's west and east ends, only north of the lake's
  // north shore (the farmland belt between lake and range keeps the palette the review stills were matched to). ?s2g=0 off.
  let faceGap = null;   // city-11: face-grid lake cells no water polygon covers (filled in the water section)
  let S2G = null;
  if (Q.get('s2g') !== '0') try {
    const gj = await (await fetch(base + 'ring/ground.json')).json();
    const bm = await createImageBitmap(await (await fetch(base + 'ring/' + gj.file)).blob());
    const cv = document.createElement('canvas'); cv.width = bm.width; cv.height = bm.height; const c2 = cv.getContext('2d', { willReadFrequently: true }); c2.drawImage(bm, 0, 0);
    const gp = c2.getImageData(0, 0, bm.width, bm.height).data, gnx = bm.width, gnz = bm.height, gs = (gj.x1 - gj.x0) / (gnx - 1);
    const LUT = new Float32Array(256); for (let i = 0; i < 256; i++) { const c = i / 255; LUT[i] = c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4); }
    const at = (x, z, o = [0, 0, 0]) => { const fj = Math.min(Math.max((x - gj.x0) / gs, 0), gnx - 1.001), fi = Math.min(Math.max((z - gj.z0) / gs, 0), gnz - 1.001), j0 = fj | 0, i0 = fi | 0, a = fj - j0, b = fi - i0;
      for (let c = 0; c < 3; c++) { const k = (i0 * gnx + j0) * 4 + c; o[c] = (LUT[gp[k]] * (1 - a) + LUT[gp[k + 4]] * a) * (1 - b) + (LUT[gp[k + gnx * 4]] * (1 - a) + LUT[gp[k + gnx * 4 + 4]] * a) * b; } return o; };
    // the salt lake = the far water polygon round the strip; north shore z per 50 m column
    const lake = (far.water || []).map(w => w.p).find(p => p.some(([x, z]) => Math.abs(x - 1000) < 3000 && Math.abs(z - 2500) < 3000));
    let lx0 = 1e9, lx1 = -1e9; const zN = new Map();
    if (lake) { for (const [x] of lake) { lx0 = Math.min(lx0, x); lx1 = Math.max(lx1, x); }
      for (let x = Math.floor(lx0 / 50) * 50; x <= lx1; x += 50) { let m = 1e9; for (let i = 0, j = lake.length - 1; i < lake.length; j = i++) { const [ax, az] = lake[i], [bx, bz] = lake[j]; if ((ax > x) !== (bx > x)) m = Math.min(m, az + (x - ax) / (bx - ax) * (bz - az)); } zN.set(x, m); } }
    const FB = face ? [face.x0, face.z0, face.x1, face.z1] : null, ssf = (t) => { t = Math.min(Math.max(t, 0), 1); return t * t * (3 - 2 * t); };
    const w = (x, z, y) => { let k = 1 - ssf((y - WL - 150) / 200);
      if (k > 0 && FB && lake && x > FB[0] && x < FB[2] && z > FB[1] && z < FB[3] && x > lx0 && x < lx1) { const n = zN.get(Math.round(x / 50) * 50) ?? 1e9; k *= ssf((n + 100 - z) / 300); }
      return k; };
    S2G = window.__slGround = { at, w };
  } catch (e) { console.warn('s2 ground', e); }
  let farLOD = null;
  // ---------- far backdrop: 中条山 + lake shores (AWS terrarium z12, 100 m grid, chunked LOD) ----------
  const FH = await fetchFloat32(B + far.file);
  if (!FH) {
    console.warn('saltlake far backdrop skipped (fetchFloat32 returned null):', far.file);
  } else {
    const nx = far.nx, nz = far.nz;
    // colour + normal per grid vertex (full-res normals from central differences)
    const col = new Float32Array(nx * nz * 3), nrm = new Float32Array(nx * nz * 3), st = far.step;
    const Hf = (i, j) => FH[Math.min(Math.max(i, 0), nz - 1) * nx + Math.min(Math.max(j, 0), nx - 1)];
    window.__slFarHeightAt = (x, z) => {
      const fj = (x - far.x0) / st, fi = (z - far.z0) / st;
      if (fj < 0 || fj > nx - 1 || fi < 0 || fi > nz - 1) return null;
      const j0 = Math.min(Math.floor(fj), nx - 2), i0 = Math.min(Math.floor(fi), nz - 2);
      const a = fj - j0, b = fi - i0;
      return (Hf(i0, j0) * (1 - a) + Hf(i0, j0 + 1) * a) * (1 - b) + (Hf(i0 + 1, j0) * (1 - a) + Hf(i0 + 1, j0 + 1) * a) * b;
    };
    for (let i = 0; i < nz; i++) for (let j = 0; j < nx; j++) { const k = i * nx + j, gx = (Hf(i, j + 1) - Hf(i, j - 1)) / (2 * st), gz = (Hf(i + 1, j) - Hf(i - 1, j)) / (2 * st), L = Math.hypot(gx, 1, gz);
      nrm[k * 3] = -gx / L; nrm[k * 3 + 1] = 1 / L; nrm[k * 3 + 2] = -gz / L; }
    // round 1b: summer 中条山 palette from the 屿境 causeway stills (yj_02_6/03_4): olive farmland belt, teal-green
    // forested slopes, pale grey-green bare rock on steep spurs / gully walls 【估】. Slope from the z12 normals.
    const cc = new THREE.Color();
    const HILL = +(Q.get('hill') ?? 0.8), HL = new THREE.Vector3(-0.5, 0.707, 0.5).normalize().toArray();   // light from the SW (x east, z south)
    const CURV = +(Q.get('curv') ?? 1), cRidge = lin('#a9b3a2'), cGully = lin('#1f3c3a');
    const cFarm = lin('#4a5838'), cFoot = lin('#4f6449'), cSlope = lin('#3f5c4e'), cRock = lin('#8a978c'), cTop = lin('#55695d');
    const s2c = [0, 0, 0];
    window.__slPal = { cFarm, cFoot, cSlope, cRock, cTop, cRidge, cGully, HILL, HL, CURV, WL };   // city-10: ridge.js colours the 30 m west face with the same palette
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
      if (S2G) { const i = (k / nx) | 0, x = far.x0 + (k - i * nx) * st, z = far.z0 + i * st, ww = S2G.w(x, z, FH[k]); if (ww > 0) { S2G.at(x, z, s2c); cc.r += (s2c[0] - cc.r) * ww; cc.g += (s2c[1] - cc.g) * ww; cc.b += (s2c[2] - cc.b) * ww; } }   // city-10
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
    // r5 perf: the 314 far + 216 face chunks were one draw call each (530 draws in the main pass alone, the platform view's
    // CPU cost on a 2060S). Chunks keep their own LOD but are merged into FMG×FMG super-tiles (1.6 km far / 1.6 km face),
    // which still frustum-cull as tiles (?farmerge=1 → r4 per-chunk meshes)
    const FMG = Math.max(1, +(Q.get('farmerge') || 4));
    const mergeTiles = (geos) => { const by = new Map(); for (const g of geos) { const k = g.userData.tile; (by.get(k) || by.set(k, []).get(k)).push(g); }
      return [...by.values()].map(list => { if (list.length === 1) return list[0]; const m = mergeGeometries(list); list.forEach(g => g.dispose()); m.computeBoundingSphere(); return m; }); };
    // r4: chunks covered by the GLO-30 face grid (face.json far_rows/far_cols) are drawn from it instead (?face=0 off)
    const FACE = face && Q.get('face') !== '0';
    const inFace = (i0, j0) => FACE && i0 >= face.far_rows[0] && i0 < face.far_rows[1] && j0 >= face.far_cols[0] && j0 < face.far_cols[1];
    // city-1 (?city=1): far chunks rows 0–3 × cols 9–12 (3.2 km) are drawn by the streamed city tiles instead (city/manifest.json far_hole)
    const inCity = (i0, j0) => CITY && i0 / CH >= CITY.far_hole.rows[0] && i0 / CH < CITY.far_hole.rows[1] && j0 / CH >= CITY.far_hole.cols[0] && j0 / CH < CITY.far_hole.cols[1];
    // city-7: the far chunk holding 解州 (rows 224–256, cols 192–224 = app/public/data/xiezhou) is its own mesh, hidden by
    // xiezhou.js once the GLO-30 patch + 关帝庙 are in (window.__slFarXZ; ?xz=0 → merged as before)
    const XZC = (i0, j0) => Q.get('xz') !== '0' && i0 === 224 && j0 === 192; let xzFar = null;
    for (let i0 = 0; i0 < nz - 1; i0 += CH) for (let j0 = 0; j0 < nx - 1; j0 += CH) {
      if (inFace(i0, j0) || inCity(i0, j0)) continue;
      if (XZC(i0, j0)) { xzFar = chunk(i0, j0, CH, 2); continue; }
      let lo = 1e9, hi = -1e9; for (let i = i0; i <= Math.min(i0 + CH, nz - 1); i++) for (let j = j0; j <= Math.min(j0 + CH, nx - 1); j++) { const h = FH[i * nx + j]; if (h < lo) lo = h; if (h > hi) hi = h; }
      if (hi < WL - 1) continue;                                   // fully under the far water sheet
      const rel = hi - Math.max(lo, WL), g = chunk(i0, j0, CH, rel > 400 ? fineS : rel > 120 ? Math.max(fineS, 2) : 4); g.userData.tile = ((i0 / CH / FMG) | 0) + ',' + ((j0 / CH / FMG) | 0); farGeos.push(g); }   // 100 m on the 中条山 face, 200 m foothills, 400 m plain
    // r5: the mirror copy used to be the whole 400 m grid, including the 中条山 face → the ridge's reflection was a 400 m
    // staircase right above the horizon. Now the mirror draws the 50 m GLO-30 face tiles themselves and a 400 m copy of the
    // far grid only outside the face box (?mirface=0 → r4 whole-grid copy)
    const MIRFACE = Q.get('mirface') !== '0';
    let gMir;
    if (MIRFACE && FACE) { const mg = []; for (let i0 = 0; i0 < nz - 1; i0 += CH) for (let j0 = 0; j0 < nx - 1; j0 += CH) { if (inFace(i0, j0) || inCity(i0, j0)) continue; mg.push(chunk(i0, j0, CH, 4)); }
      gMir = mergeGeometries(mg); mg.forEach(g => g.dispose()); gMir.computeBoundingSphere(); }
    else gMir = chunk(0, 0, Math.max(nx, nz), 4);
    const fm = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1 });
    // backdrop aerial perspective: the scene fog uses the day's visibility (15 km clear default), which would erase a
    // ridge 12–20 km away; the target film shows it clearly through haze → this mesh fogs at 0.3× the density 【估】
    // r3: the veil over 中条山 in the target is teal-blue, not the horizon grey → fog colour pulled toward teal (?fartint=)
    // r6: with the shared height-dependent haze (lighting.js, ?hfog=) the backdrop uses the scene's own extinction (×1); the
    // 0.14 fudge stays only for ?hfog=0
    const HFOGON = Q.get('hfog') !== '0';
    // look-4 C (Loop 1 F5: causeway −.0081, eye −.0071, far ΔE 15.0→6.8): 中条山 teal-green — backdrop veil 1 → .3, teal veil tint .6 → 1,
    // far-land albedo ×.45 toward #2f7486 (+ AtmoGrade far exemption in lighting.js). Old look: ?farfog=1&fartint=0.6&falb=1&ftint=&agfar=0
    const tealFog = lin('#5f8f93');
    // look-4 C2: veil density / teal tint blend main → look-4 by LK4 (per frame in the mirror tick) unless ?farfog= / ?fartint= fix them
    const FFOG = { value: FARFOG_Q ? +FARFOG_Q : (HFOGON ? (SLV1 ? 0.42 : 0.3) : 0.14) }, FTNT = { value: FARTINT_Q !== null ? +FARTINT_Q : 1 };
    FFOG.lk = !FARFOG_Q && HFOGON; FTNT.lk = FARTINT_Q === null; window.__slFarLk = { FFOG, FTNT };
    const FTH = Q.get('ftint') ?? '', FALB = +(Q.get('falb') ?? 0.45), FSAT = +(Q.get('fsat') ?? (SLV1 ? 0.84 : 1)), FTINT = FTH ? (() => { const c = lin('#' + FTH), l = 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b; return new THREE.Vector3(c.r / l, c.g / l, c.b / l); })() : null;
    // look-1 (user 12-15: 中条山 too cyan / hard-textured vs v04_003; work/look-1/RESEARCH.md A1–A8): the far land keeps its own palette
    // (?ftint= off, was the look-4 teal 2f7486) and the veil takes the sky's horizon colour (lighting.js afarmix 1). look-3: look-1's
    // distance normal flattening (?fnrm=) is deleted — the stripes it fought were the face bake's baked two-sided hillshade (removed in
    // pipeline/build_saltlake_face.py); the face now shades with per-pixel DEM normals, horizon-map sun shadow and sky-view (below).
    // look-2 → look-3 (user 12-16 「山的颜色不对」, chose 深蓝绿: the photo's saturated dark blue-green range with pale ridges).
    // Far terrain = a low-frequency macro colour + distance-faded detail (Far Cry 5 / Battlefield 3 / UE distance blending,
    // work/look-2/RESEARCH.md A1–A6). M = the face bake at a high mip (bias 5 ≈ 400 m texels; vertex-coloured far grid / 30 m ridge:
    // a fixed reference luma); r = luma(pixel) / luma(M): > 1 spur / pale grass face, < 1 gully / forest. Height bands above the
    // brine (BF3 colour-map role): plain < 60–160 m keeps its satellite colour; foot (≤ 250 m) → FOOT with bright spurs pushed to pale
    // limestone LIME and gullies to GUL; mid (250 → 450 m) → MID; upper (520 → 760 m) → UP. Detail exponent 1 → 0.2 at 16 km.
    // look-3: the band colours are fitted so the RENDERED causeway_noon range (after haze, grade, tone map) matches the photo's bands
    // (v04_003 / 屿境 stills, work/look-3/bands.py: upper 13/98/120, mid 16/91/112, foot 81/127/137, ridge 144/168/172, gully
    // 6/70/94 sRGB) — fitted on Colab L4 renders (work/look-3/REPORT.md), not picked as shader inputs.
    // look-4: refit on Colab T4 renders (work/look-4/REPORT.md): predict4.py start (up 004158, mid 001e2f, gul 00235c) rendered
    // upper 17/74/92 (too dark), mid 47/100/115, gully 12/59/75 → up ×2, mid ×0.85, gully ×1.6 in linear
    const MZC = { up: '005b7a', mid: '001b2b', foot: '45737a', lime: 'b6b3ae', gul: '002e73' };
    const MZH = (hx) => { const c = lin('#' + hx); return new THREE.Vector3(c.r, c.g, c.b); };
    const MZ = { b: 5, det: 0.2, u: new THREE.Vector4(250, 450, 520, 760), ref: 0.05,
      up: MZH(MZC.up), mid: MZH(MZC.mid), foot: MZH(MZC.foot), lime: MZH(MZC.lime), gul: MZH(MZC.gul) };
    // city-8 (v0.21): ring / corridor patches (ring.js) punch holes once loaded — uHoleF: far-backdrop ground replaced by a
    // patch's own GLO-30 ground (non-instanced meshes: far / face / mirror copy); uHoleV: WorldCover village houses replaced by
    // the patch's 3D-GloBFP footprints (instanced meshes: villages, turbines). Rect x0 z0 x1 z1; all-zero = unused. globfp-1: 16 far / 32 village slots (ring 15 far + 24 patches).
    const HOLES = window.__slHoles = { far: { value: Array.from({ length: 16 }, () => new THREE.Vector4()) }, vill: { value: Array.from({ length: 32 }, () => new THREE.Vector4()) }, ridge: { value: [new THREE.Vector4(), new THREE.Vector4()] } };   // city-10: ridge = the 30 m west face rect (ridge.js), non-instanced only; city-11: [west, east]
    fm.onBeforeCompile = (sh) => { sh.uniforms.uFarFog = FFOG; sh.uniforms.uTeal = ATMO.on ? ATMO.farTint : { value: tealFog }; sh.uniforms.uTint = FTNT; sh.uniforms.uLk = LK4;
      sh.uniforms.uHoleF = HOLES.far; sh.uniforms.uHoleV = HOLES.vill; sh.uniforms.uRidge = HOLES.ridge; sh.uniforms.uMirP = MIRP;
      // look-5: far-land mark in the mirror pass only (vFogDepth/vFogY = distance from the mirrored camera / world height)
      sh.fragmentShader = 'uniform float uMirP;\n' + sh.fragmentShader.replace('#include <premultiplied_alpha_fragment>', '#if defined( USE_FOG ) && defined( YH_HFOG )\n gl_FragColor.a *= 1.0 - uMirP * smoothstep( 2500.0, 5000.0, vFogDepth ) * smoothstep( ' + (WL + 5).toFixed(2) + ', ' + (WL + 15).toFixed(2) + ', vFogY );\n#endif\n#include <premultiplied_alpha_fragment>');
      // look-4: far-land albedo (中条山 / plain backdrop, face bake, 30 m ridge; not the instanced villages/turbines): ?falb= value ×,
      // ?fsat= saturation ×, ?ftint= hue (hex, luminance-normalised). Defaults 1/1/none = c956db9
      { sh.uniforms.uFalb = { value: FALB }; sh.uniforms.uFsat = { value: FSAT }; sh.uniforms.uFtint = { value: FTINT || new THREE.Vector3(1, 1, 1) };
        sh.uniforms.uMzB = { value: MZ.b }; sh.uniforms.uMzDet = { value: MZ.det }; sh.uniforms.uMzU = { value: MZ.u }; sh.uniforms.uMzRef = { value: MZ.ref };
        sh.uniforms.uMzUp = { value: MZ.up }; sh.uniforms.uMzMid = { value: MZ.mid }; sh.uniforms.uMzFoot = { value: MZ.foot }; sh.uniforms.uMzLime = { value: MZ.lime }; sh.uniforms.uMzGul = { value: MZ.gul };
        sh.fragmentShader = 'uniform float uFalb, uFsat, uLk, uMzB, uMzDet, uMzRef; uniform vec4 uMzU; uniform vec3 uFtint, uMzUp, uMzMid, uMzFoot, uMzLime, uMzGul;\n' + sh.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\n#ifndef USE_INSTANCING\n{ float fl = dot(diffuseColor.rgb, vec3(0.2126, 0.7152, 0.0722)); diffuseColor.rgb = max(mix(vec3(fl), diffuseColor.rgb, mix(1.0, uFsat, uLk)), 0.0) * mix(vec3(1.0), uFtint, uLk) * mix(1.0, uFalb, uLk);\n#ifdef YH_HFOG\n { float e = vFogY - (' + WL.toFixed(2) + '), dV = length(vViewPosition), lM = uMzRef;\n#ifdef USE_MAP\n { vec3 t = texture2D(map, vMapUv, uMzB).rgb; float tl = dot(t, vec3(0.2126, 0.7152, 0.0722)); lM = dot(max(mix(vec3(tl), t, mix(1.0, uFsat, uLk)), 0.0) * mix(vec3(1.0), uFtint, uLk), vec3(0.2126, 0.7152, 0.0722)) * mix(1.0, uFalb, uLk); }\n#endif\n float r = clamp(dot(diffuseColor.rgb, vec3(0.2126, 0.7152, 0.0722)) / max(lM, 1e-4), 0.15, 6.0), md = smoothstep(uMzU.x, uMzU.y, e), up = smoothstep(uMzU.z, uMzU.w, e), kd = mix(1.0, uMzDet, smoothstep(4000.0, 16000.0, dV)), rk = pow(r, kd);\n vec3 col = mix(mix(uMzFoot, uMzMid, md), uMzUp, up) * sqrt(clamp(lM / uMzRef, 0.4, 2.0)) * rk;\n col = mix(col, uMzLime, smoothstep(1.4, 2.6, r) * (1.0 - md) * (0.35 + 0.65 * kd));\n col = mix(col, uMzGul * rk * 1.6, smoothstep(0.75, 0.3, r) * (1.0 - up) * 0.5);\n diffuseColor.rgb = mix(diffuseColor.rgb, col, smoothstep(60.0, 160.0, e)); }\n#endif\n' + (SLV1 ? '\nif (vHoleY > ' + (WL + 16).toFixed(2) + ') { vec2 p95 = vHoleXZ / 95.0, p22 = vHoleXZ / 22.0; float n95 = fract(sin(dot(floor(p95), vec2(127.1, 311.7))) * 43758.5453); float n22 = fract(sin(dot(floor(p22), vec2(269.5, 183.3))) * 43758.5453); float br = (n95 - 0.5) * 0.28 + (n22 - 0.5) * 0.36; float foot = 1.0 - smoothstep(' + (WL + 16).toFixed(2) + ', ' + (WL + 76).toFixed(2) + ', vHoleY); diffuseColor.rgb = mix(diffuseColor.rgb * (1.0 + br * 0.55), vec3(0.42, 0.50, 0.51), foot * 0.14); }' : '') + ' }\n#endif'); }
      sh.vertexShader = 'varying vec2 vHoleXZ;' + (SLV1 ? ' varying float vHoleY;' : '') + '\n' + sh.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\n{ vec4 hw = vec4( transformed, 1.0 );\n#ifdef USE_INSTANCING\n hw = instanceMatrix * hw;\n#endif\n vec4 hwW = modelMatrix * hw; vHoleXZ = hwW.xz;' + (SLV1 ? ' vHoleY = hwW.y;' : '') + ' }');
      sh.fragmentShader = sh.fragmentShader.replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\n#ifdef USE_INSTANCING\n for ( int k = 0; k < 32; k++ ) { vec4 r = uHoleV[k]; if ( vHoleXZ.x > r.x && vHoleXZ.x < r.z && vHoleXZ.y > r.y && vHoleXZ.y < r.w ) discard; }\n#else\n for ( int k = 0; k < 2; k++ ) { vec4 r = uRidge[k]; if ( vHoleXZ.x > r.x && vHoleXZ.x < r.z && vHoleXZ.y > r.y && vHoleXZ.y < r.w ) discard; }\n#endif\n for ( int k = 0; k < 16; k++ ) { vec4 r = uHoleF[k]; if ( vHoleXZ.x > r.x && vHoleXZ.x < r.z && vHoleXZ.y > r.y && vHoleXZ.y < r.w ) discard; }');
      sh.fragmentShader = 'uniform float uFarFog, uTint; uniform vec3 uTeal; uniform vec4 uHoleF[16]; uniform vec4 uHoleV[32]; uniform vec4 uRidge[2]; varying vec2 vHoleXZ;' + (SLV1 ? ' varying float vHoleY;' : '') + '\n' + sh.fragmentShader.replace('#include <fog_fragment>', '#ifdef USE_FOG\n' + S2_PRE + '#ifdef YH_HFOG\n float fogFactor = 1.0 - exp( - fogDensity * uFarFog * max( vFogDepth, 0.0 ) * yhFogF( cameraPosition.y, vFogY ) );\n#else\n float fogFactor = 1.0 - exp( - fogDensity * uFarFog * max( vFogDepth, 0.0 ) );\n#endif\n float dayW = clamp( ( fogColor.b - fogColor.r ) / max( fogColor.b, 1e-4 ) * 4.0, 0.0, 1.0 );\n vec3 fc = mix( fogColor, uTeal * dot( fogColor, vec3( 0.2126, 0.7152, 0.0722 ) ) / 0.24, uTint * dayW );\n gl_FragColor.rgb = mix( gl_FragColor.rgb, fc, fogFactor );\n' + S2_POST + '#endif'); };
    fm.userData.hooks = ['slfar'];
    if (SLV1) fm.customProgramCacheKey = () => 'slfar-r2';
    window.__slFarMat = fm; window.__slFarOBC = fm.onBeforeCompile;   // city-10: ridge.js draws the 30 m west face with the backdrop material (fog, teal veil)
    const farMeshes = mergeTiles(farGeos).map(g => { const m = new THREE.Mesh(g, fm); m.receiveShadow = false; m.name = 'sl-far'; m.userData.aoKeep = true; root.add(m); return m; });
    if (xzFar) { const m = new THREE.Mesh(xzFar, fm); m.receiveShadow = false; m.name = 'sl-far-xz'; root.add(m); farMeshes.push(m); window.__slFarXZ = m; }
    window.__slFarMeshes = farMeshes.slice();   // city-8: ring.js samples the backdrop colours under a 'far' patch (seamless ground)
    // ---- r4: 中条山 face from Copernicus GLO-30 (pipeline/build_saltlake_face.py): 50 m grid, 32-cell chunks (50 m where the
    // chunk relief > 300 m, 100 m for 100–300 m, 200 m below), draped with a 25 m baked colour (summer palette + broad
    // spur/valley curvature + two-sided hillshade, derived from the DEM only). Same fog/teal veil as the far mesh.
    if (FACE) {
      const GH = await fetchFloat32(B + face.file);
      if (!GH) console.warn('saltlake face skipped (fetchFloat32 returned null):', face.file);
      else {
      const gnx = face.nx, gnz = face.nz, gs = face.step;
      const ftex = await loader.loadAsync(B + face.tex); ftex.colorSpace = THREE.SRGBColorSpace; ftex.anisotropy = 8;
      // city-10: the bake's plain north / west of the lake takes the S2 ground colour (same weight as the far backdrop)
      if (S2G) { const im = ftex.image, tw = im.width, th = im.height, cv = document.createElement('canvas'); cv.width = tw; cv.height = th;
        const c2 = cv.getContext('2d', { willReadFrequently: true }); c2.drawImage(im, 0, 0); const id = c2.getImageData(0, 0, tw, th), d = id.data, o = [0, 0, 0];
        const Hg0 = (x, z) => GH[Math.min(Math.max(Math.round((z - face.z0) / gs), 0), gnz - 1) * gnx + Math.min(Math.max(Math.round((x - face.x0) / gs), 0), gnx - 1)];
        const enc = (v) => 255 * (v <= 0.0031308 ? v * 12.92 : 1.055 * Math.pow(v, 1 / 2.4) - 0.055);
        let nb = 0;
        for (let i = 0; i < th; i++) for (let j = 0; j < tw; j++) { const x = face.x0 + (j + 0.5) / tw * (face.x1 - face.x0), z = face.z0 + (i + 0.5) / th * (face.z1 - face.z0), ww = S2G.w(x, z, Hg0(x, z));
          if (ww <= 0) continue; S2G.at(x, z, o); const k = (i * tw + j) * 4; for (let c = 0; c < 3; c++) d[k + c] = d[k + c] + (enc(o[c]) - d[k + c]) * ww; nb++; }
        if (nb) { c2.putImageData(id, 0, 0); ftex.image = cv; ftex.needsUpdate = true; } console.log('s2 ground: face bake px', nb, 'of', tw * th); }
      const Hg = (i, j) => GH[Math.min(Math.max(i, 0), gnz - 1) * gnx + Math.min(Math.max(j, 0), gnx - 1)];
      // city-10 (xzair): the face grid's outer 300 m blends to the far grid, which reads the 硝池 ponds ~2–4 m above the brine →
      // a 250 m strip of the face bake (pond imagery) stood above the far water sheet along the face box's west edge, a
      // hard-edged teal 'water' sheet at x = face.x0. Cells within 300 m of the face edges (2 km at the west end) that lie inside a far lake polygon
      // dive under the sheet like the rest of the lake bed (WL − 2 m). ?facelake=0 off
      if (Q.get('facelake') !== '0') { const polys = (far.water || []).map(w => w.p), E = 300 / gs; let nfix = 0;
        const inP = (x, z) => { for (const p of polys) { let ins = false; for (let a = 0, b = p.length - 1; a < p.length; b = a++) { const [ax, az] = p[a], [bx, bz] = p[b]; if ((az > z) !== (bz > z) && x < (bx - ax) * (z - az) / (bz - az) + ax) ins = !ins; } if (ins) return true; } return false; };
        const EW = 2000 / gs;   // 10d: the whole west end (2 km: the 硝池 flats there sit 0–3 m above the sheet, not only the blend band; out of every fixed shot's view)
        for (let i = 0; i < gnz; i++) for (let j = 0; j < gnx; j++) { if (Math.min(i, gnz - 1 - i, gnx - 1 - j) > E && j > EW) continue; const k = i * gnx + j;
          if (GH[k] > WL - 2 && inP(face.x0 + j * gs, face.z0 + i * gs)) { GH[k] = WL - 2; nfix++; } }
        console.log('face edge lake cells', nfix); }
      // city-11 (xzair, v0.23): the face grid already holds the Sentinel-2 water cells at WL − 2 (r14), but at its west end a pocket of
      // them (x −8220…−7900, z 8200–9100: the 硝池 west ponds) lies outside every pond and far lake polygon → no sheet over it, so
      // the dark-teal pond imagery of the face bake showed as a hard-edged 'water' patch against the far sheet at x = face.x0.
      // Those cells within 2 km of the west edge get a water fill at the far sheet's level (row runs, merged into the water
      // draw: no extra draw). ?facegap=0 off
      if (Q.get('facegap') !== '0') { const polys = (far.water || []).map(w => w.p), EW = Math.round(2000 / gs), runs = [];
        const inP = (x, z) => { for (const p of polys) { let ins = false; for (let a = 0, b = p.length - 1; a < p.length; b = a++) { const [ax, az] = p[a], [bx, bz] = p[b]; if ((az > z) !== (bz > z) && x < (bx - ax) * (z - az) / (bz - az) + ax) ins = !ins; } if (ins) return true; } return false; };
        // 11f: face.bin's outer 300 m (10 cells) ramps up to the far grid's heights; where the cell just inside the ramp is S2
        // water, the ramp cells outside the lake polygons join the pocket (they carried the same pond imagery 0–2 m above the sheet)
        const BW = Math.round(300 / gs); let nramp = 0;
        for (let i = 0; i < gnz; i++) if (GH[i * gnx + BW] <= WL - 1.9) for (let j = 0; j < BW; j++) { const k = i * gnx + j; if (GH[k] > WL - 2 && !inP(face.x0 + j * gs, face.z0 + i * gs)) { GH[k] = WL - 2; nramp++; } }
        for (let i = 0; i < gnz; i++) { let j0 = -1; for (let j = 0; j <= Math.min(EW, gnx - 1) + 1; j++) { const k = i * gnx + j, x = face.x0 + j * gs, z = face.z0 + i * gs;
          const on = j <= Math.min(EW, gnx - 1) && GH[k] <= WL - 1.9 && !inP(x, z);
          if (on && j0 < 0) j0 = j; else if (!on && j0 >= 0) { runs.push([face.x0 + (j0 - 0.5) * gs, z - gs / 2, face.x0 + (j - 0.5) * gs, z + gs / 2]); j0 = -1; } } }
        faceGap = runs; console.log('face gap water runs', runs.length, 'ramp cells', nramp); }
      // look-3 (work/look-3/RESEARCH.md A): horizon maps of the final face heights (modules/horizon.js) → three RGBA8 textures on
      // the face grid: 8 horizon angles (sun shadow), world normal x/z + sky-view factor. ~0.3–0.6 s once at load; 0 network bytes;
      // 3 × 961 × 748 × 4 B ≈ 8.6 MB of texture memory.
      const HZ = (() => { const N = gnx * gnz, pk = packHorizon(horizonMaps(GH, gnx, gnz, gs), N, flowAccum(GH, gnx, gnz)), mk = (d) => { const t = new THREE.DataTexture(d, gnx, gnz, THREE.RGBAFormat, THREE.UnsignedByteType);
        t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearFilter; t.generateMipmaps = false; t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; t.needsUpdate = true; return t; };
        return { A: mk(pk.A), B: mk(pk.B), C: mk(pk.C), g: new THREE.Vector4(face.x0 - gs / 2, face.z0 - gs / 2, 1 / (gnx * gs), 1 / (gnz * gs)) }; })();
      const fchunk = (i0, j0, n, S, nj = n) => {
        const i1 = Math.min(i0 + n, gnz - 1), j1 = Math.min(j0 + nj, gnx - 1), I = [], J = [];
        for (let i = i0; i < i1; i += S) I.push(i); I.push(i1); for (let j = j0; j < j1; j += S) J.push(j); J.push(j1);
        const P = [], N = [], UV = [], idx = [];
        const vert = (i, j, dy) => { const x = face.x0 + j * gs, z = face.z0 + i * gs, h = Hg(i, j);
          const gx = (Hg(i, j + 1) - Hg(i, j - 1)) / (2 * gs), gz = (Hg(i + 1, j) - Hg(i - 1, j)) / (2 * gs), L = Math.hypot(gx, 1, gz);
          P.push(x, h + dy, z); N.push(-gx / L, 1 / L, -gz / L); UV.push((x - face.x0) / (face.x1 - face.x0), 1 - (z - face.z0) / (face.z1 - face.z0)); return P.length / 3 - 1; };
        const W = J.length; for (const i of I) for (const j of J) vert(i, j, 0);
        for (let a = 0; a < I.length - 1; a++) for (let b = 0; b < W - 1; b++) { const p = a * W + b, q = p + 1, r = p + W, t = r + 1; idx.push(p, r, q, q, r, t); }
        const skirt = (list) => { for (let m = 0; m < list.length - 1; m++) { const [i, j] = list[m], [i2, j2] = list[m + 1];
          const a0 = vert(i, j, 0), b0 = vert(i2, j2, 0), a1 = vert(i, j, -40), b1 = vert(i2, j2, -40); idx.push(a0, a1, b0, b0, a1, b1, a0, b0, a1, b0, b1, a1); } };
        skirt(J.map(j => [I[0], j])); skirt(J.map(j => [I[I.length - 1], j])); skirt(I.map(i => [i, J[0]])); skirt(I.map(i => [i, J[W - 1]]));
        const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3));
        g.setAttribute('uv', new THREE.Float32BufferAttribute(UV, 2)); g.setIndex(idx); g.computeBoundingSphere(); return g; };
      // look-4 erosion detail (wavelength m, slope amplitude; 2π·a/λ with a ≈ 3.5 / 1.6 m, RMS ≤ 3 m: realistic-terrain-webgl §1.8),
      // albedo swing of the gully pattern (ridge +, gully −) and the gully-floor darkening by flow (photo gully 6/70/94 vs mid 16/91/112) 【估】
      // spec: forest-covered range — look-4 round 1 showed a neutral floor that does not follow albedo (red 40 → 38 sRGB at albedo ×0.5,
      // photo 13): the default 4 % specular of a roughness-1 surface under the noon sun and sky is as bright as the dark canopy's
      // diffuse; a canopy hides most of its leaves' specular in its own shadows → ×SPEC on the face's specular 【估】. Checked on
      // Colab: spec 1 → upper band red 41 sRGB, spec 0.25 → 17 (photo 13)
      const ER = { w0: 90, w1: 45, s0: 0.25, s1: 0.22, alb: 0.16, flow: 0.7, spec: 0.25 };
      const facm = new THREE.MeshStandardMaterial({ map: ftex, roughness: 1 });
      const fmOBC = fm.onBeforeCompile;   // captured now: the yhProbe guard below wraps fm later (calling it here prepended the guard twice)
      // look-2: the macro/detail zones (fm block above) replace r8's facek luminance expansion. look-3: per-pixel shading from the
      // horizon maps — world normal from the texture (the 60 / 120 m LOD chunks shade with 30 m normals); direct sun × horizon test
      // toward the sun (linear blend of the two neighbouring 45° directions, Sloan & Cohen 2000; soft over ~1.5° for the sun disc and
      // the 8-bit / 30 m sampling); sky / ambient × sky-view factor (indirect only — the sun term never sees it).
      const hzUp = new THREE.Vector3(0, 1, 0), hzSun = { get value() { return (ctx.lighting || window.__yhLighting)?.su?.sunPosition?.value || hzUp; } };
      facm.onBeforeCompile = (sh) => { fmOBC(sh);
        Object.assign(sh.uniforms, { uHzA: { value: HZ.A }, uHzB: { value: HZ.B }, uHzC: { value: HZ.C }, uHzG: { value: HZ.g }, uHzSun: hzSun });
        sh.fragmentShader = 'uniform sampler2D uHzA, uHzB, uHzC; uniform vec4 uHzG; uniform vec3 uHzSun;\n' + sh.fragmentShader
          .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nvec2 hzUv = (vHoleXZ - uHzG.xy) * uHzG.zw; vec4 hzC = texture2D(uHzC, hzUv);\n'
            + '{ vec2 nxz = hzC.xy * 2.0 - 1.0; vec3 nW = vec3(nxz.x, sqrt(max(1.0 - dot(nxz, nxz), 0.0)), nxz.y);\n'
            // look-4: sub-DEM erosion detail (RESEARCH.md A3, runevision 2026 method, own code): two octaves of gully stripes along
            // the slope, slope added to the 30 m normal only (never the silhouette), faded where the slope → 0 (peaks, valley floors)
            // and when an octave's wavelength drops under ~6 px (no shimmer); flow map (C.a, A4) darkens gully floors.
            + ' vec2 g = -nW.xz / max(nW.y, 0.2), gs = g; float fp = max(length(fwidth(vHoleXZ)), 1e-3), e = 0.0;\n'
            + ' for (int o = 0; o < 2; o++) { float wl = o == 0 ? ' + ER.w0.toFixed(1) + ' : ' + ER.w1.toFixed(1) + ', S = o == 0 ? ' + ER.s0.toFixed(3) + ' : ' + ER.s1.toFixed(3) + ';\n'
            + '  float sl = length(gs), m = 1.0 - (1.0 - min(sl / 0.35, 1.0)) * (1.0 - min(sl / 0.35, 1.0)), k = clamp(wl / fp / 3.0 - 1.0, 0.0, 1.0) * m; if (k <= 0.0) continue;\n'
            + '  vec2 dir = gs / max(sl, 1e-4), pr = vec2(-dir.y, dir.x), q = vHoleXZ / wl, c = floor(q), f = q - c, sc = vec2(0.0); float ws = 0.0;\n'
            + '  for (int a = -1; a <= 1; a++) for (int b = -1; b <= 1; b++) { vec2 ob = vec2(float(a), float(b)), hp = fract(sin(vec2(dot(c + ob, vec2(127.1, 311.7)), dot(c + ob, vec2(269.5, 183.3)))) * 43758.5453), d = f - ob - hp;\n'
            + '   float w = exp(-2.0 * dot(d, d)), ph = dot(d, pr) * 6.2831853; sc += w * vec2(cos(ph), sin(ph)); ws += w; }\n'
            + '  sc /= ws; float sll = length(sc); sc *= min(2.0 * sll, 1.0) / max(sll, 1e-4);\n'
            + '  g -= sc.y * S * k * pr; gs -= sign(sc.y) * S * k * pr; e += sc.x * k * (o == 0 ? 0.6 : 0.4); }\n'
            + ' nW = normalize(vec3(-g.x, 1.0, -g.y)); normal = normalize((viewMatrix * vec4(nW, 0.0)).xyz);\n'
            + ' diffuseColor.rgb *= (1.0 + ' + ER.alb.toFixed(3) + ' * e) * mix(1.0, ' + ER.flow.toFixed(3) + ', smoothstep(0.35, 0.7, hzC.a)); }')
          .replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\n{ vec3 sd = normalize(uHzSun); float f = mod(atan(sd.z, sd.x) / 0.78539816, 8.0); vec4 hA = texture2D(uHzA, hzUv), hB = texture2D(uHzB, hzUv);\n'
            + ' vec4 dA = abs(mod(vec4(f) - vec4(0.0, 1.0, 2.0, 3.0) + 4.0, 8.0) - 4.0), dB = abs(mod(vec4(f) - vec4(4.0, 5.0, 6.0, 7.0) + 4.0, 8.0) - 4.0);\n'
            + ' float hz = (dot(hA, max(1.0 - dA, 0.0)) + dot(hB, max(1.0 - dB, 0.0))) * 1.5707963, el = asin(clamp(sd.y, -1.0, 1.0)), lit = smoothstep(hz - 0.012, hz + 0.014, el);\n'
            + ' reflectedLight.directDiffuse *= lit; reflectedLight.directSpecular *= lit * ' + ER.spec.toFixed(2) + '; reflectedLight.indirectDiffuse *= hzC.z; reflectedLight.indirectSpecular *= hzC.z * ' + ER.spec.toFixed(2) + '; }'); };
      facm.userData.hooks = ['slface'];
      // r14: 30 m grid → chunks of ~1.6 km (53 cells) so the super-tiles (draws) stay as at 50 m. LOD: full 30 m where the
      // chunk relief > 300 m on the front range (≤ 11 km south of the face box edge, the part seen from the lake), 60 m
      // behind it; chunks that cross the lake level (the 盐池 shore) get full resolution too, so the shoreline is the
      // 30 m DEM's (was 200 m steps on the flat basin floor); 60 / 120 m elsewhere (?face50=1 → r13)
      // chunk edges sit on the 1.6 km far/city tile lines (cells floor/ceil → ≤ 1 cell overlap, never a gap; exact at 50 m)
      const FCS = 1600 / gs, faceGeos = [], aoGeos = [], F30 = gs < 45, nI = Math.ceil((gnz - 1) / FCS - 1e-6), nJ = Math.ceil((gnx - 1) / FCS - 1e-6);
      for (let ki = 0; ki < nI; ki++) for (let kj = 0; kj < nJ; kj++) {
        const i0 = Math.floor(ki * FCS + 1e-6), j0 = Math.floor(kj * FCS + 1e-6), i1 = Math.min(Math.ceil((ki + 1) * FCS - 1e-6), gnz - 1), j1 = Math.min(Math.ceil((kj + 1) * FCS - 1e-6), gnx - 1);
        let lo = 1e9, hi = -1e9; for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) { const h = GH[i * gnx + j]; if (h < lo) lo = h; if (h > hi) hi = h; }
        if (hi < WL - 1) continue;
        if (CITY && inCityXZ(face.x0 + (j0 + j1) / 2 * gs, face.z0 + (i0 + i1) / 2 * gs)) continue;   // city-2: drawn by a city tile (chunk centre test, grid-agnostic)
        const rel = hi - Math.max(lo, WL), front = i0 * gs < 11000, shore = lo < WL - 1 && hi > WL + 0.5;
        const S = F30 ? (rel > 300 ? (front ? 1 : 2) : shore ? 1 : rel > 100 ? 2 : 4) : (rel > 300 ? 1 : rel > 100 ? 2 : 4);
        const g = fchunk(i0, j0, i1 - i0, S, j1 - j0); g.userData.tile = ((ki / FMG) | 0) + ',' + ((kj / FMG) | 0); faceGeos.push(g);
        const ga = fchunk(i0, j0, i1 - i0, Math.min(S * 2, 8), j1 - j0); ga.userData.tile = g.userData.tile; aoGeos.push(ga); }   // look-4: prepass copy
      const aoM = mergeTiles(aoGeos);
      mergeTiles(faceGeos).forEach((g, k) => { const m = new THREE.Mesh(g, facm); m.name = 'sl-face'; m.userData.aoKeep = true; m.userData.aoGeo = aoM[k]; root.add(m); farMeshes.push(m); });   // look-3 aoKeep / look-4 aoGeo: merge.js gtaoDistance
      }
    }
    const mirFar = new THREE.Mesh(gMir, fm); mirFar.visible = false; mirFar.name = 'sl-far-mirror'; root.add(mirFar);
    farLOD = { fine: MIRFACE && FACE ? farMeshes.filter(m => m.name !== 'sl-face') : farMeshes, mir: mirFar };
    // ---- r6: villages / towns of the plain band (pipeline/build_saltlake_face.py: one house per 30 m cell of ESA WorldCover
    // built-up, visible side of the range only; sizes 【估】) and the crest wind farm (OpenStreetMap turbine nodes, ODbL;
    // hub 80 m / rotor 41 m 【估】). One instanced draw each, fogged like the backdrop. ?vill=0 / ?wind=0 off.
    try {
      if (Q.get('vill') !== '0') {
        const V0 = await fetchFloat32(B + 'villages.bin');
        const keepV = [];
        if (V0) {
          const wPolys = [];
          if (MAP_FIX) {
            for (const src of [water?.ponds || [], far?.water || []]) {
              for (const w of src) {
                const p = w?.p;
                if (!p || p.length < 3) continue;
                let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
                for (const [qx, qz] of p) {
                  if (qx < x0) x0 = qx; if (qx > x1) x1 = qx;
                  if (qz < z0) z0 = qz; if (qz > z1) z1 = qz;
                }
                wPolys.push({ p, x0, x1, z0, z1 });
              }
            }
          }
          const inWaterPoly = (px, pz) => {
            for (let k = 0; k < wPolys.length; k++) {
              const wp = wPolys[k];
              if (px < wp.x0 || px > wp.x1 || pz < wp.z0 || pz > wp.z1) continue;
              if (inPoly(px, pz, wp.p)) return true;
            }
            return false;
          };
          for (let i = 0; i < V0.length / 7; i++) {
            const vx = V0[i * 7], vy = V0[i * 7 + 1], vz = V0[i * 7 + 2];
            if (inCityXZ(vx, vz)) continue;   // city-2: real footprints there
            if (MAP_FIX && (vy < WL + 1.0 || inWaterPoly(vx, vz) || (vy < WL + 2.8 && vx > -1000 && vx < 4200 && vz > 1050 && vz < 3200))) continue;
            keepV.push(i);
          }
        }
        const V = new Float32Array(keepV.length * 7); keepV.forEach((k, i) => V.set(V0.subarray(k * 7, k * 7 + 7), i * 7)); const n = keepV.length;
        if (n) {
          const bg = new THREE.BoxGeometry(1, 1, 1); bg.translate(0, 0.5, 0);
          const vm = new THREE.MeshStandardMaterial({ roughness: 0.85 }); vm.onBeforeCompile = fm.onBeforeCompile; vm.userData.hooks = ['slvill'];
          const im = new THREE.InstancedMesh(bg, vm, n), M = new THREE.Matrix4(), q = new THREE.Quaternion(), Y = new THREE.Vector3(0, 1, 0), c = new THREE.Color();
          const PAL = [['#f4f2ec', 0.58], ['#d6d4cd', 0.2], ['#b49a80', 0.1], ['#9a9994', 0.07], ['#7c97b3', 0.05]];
          let sd = 5; const r = () => ((sd = (sd * 16807) % 2147483647) / 2147483647);
          for (let i = 0; i < n; i++) { const o = i * 7;
            let x = r(), hx = PAL[0][0]; for (const [h, w] of PAL) { if ((x -= w) <= 0) { hx = h; break; } }
            if (MAP_FIX && isVillageOnSaltlakeApproach(V[o], V[o + 2], V[o + 3], V[o + 4])) {
              M.makeScale(0, 0, 0);
            } else {
              M.compose(new THREE.Vector3(V[o], V[o + 1], V[o + 2]), q.setFromAxisAngle(Y, V[o + 6]), new THREE.Vector3(V[o + 3], V[o + 5], V[o + 4]));
            }
            im.setMatrixAt(i, M); im.setColorAt(i, c.set(hx)); }
          im.castShadow = false; im.receiveShadow = false; im.name = 'sl-villages'; im.computeBoundingSphere(); root.add(im);
          // r9 (?vshad= opacity, 0 = off): villages sit far beyond the 420 m shadow cascades, so they read as pale floating
          // boxes in the aerial view where the target has dark cast shadows / dark lanes between houses. One instanced draw of
          // dark ground quads: the footprint grown by 1.5 m and pushed away from the (summer-noon, south) sun by 0.3 × height
          // 【估 sun alt ~70°】; the part under the house is hidden by the house.
          const VSH = +(Q.get('vshad') ?? 0);
          if (VSH > 0) { const sg = new THREE.PlaneGeometry(1, 1); sg.rotateX(-Math.PI / 2);
            const sm = new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: VSH, depthWrite: false, fog: true });
            const si = new THREE.InstancedMesh(sg, sm, n), off = new THREE.Vector3();
            for (let i = 0; i < n; i++) { const o = i * 7, h = V[o + 5];
              if (MAP_FIX && isVillageOnSaltlakeApproach(V[o], V[o + 2], V[o + 3], V[o + 4])) {
                M.makeScale(0, 0, 0);
              } else {
                q.setFromAxisAngle(Y, V[o + 6]); off.set(0, 0, -0.3 * h);
                M.compose(new THREE.Vector3(V[o], V[o + 1] + 0.4, V[o + 2]).add(off), q, new THREE.Vector3(V[o + 3] + 3, 1, V[o + 4] + 3));
              }
              si.setMatrixAt(i, M); }
            si.castShadow = si.receiveShadow = false; si.name = 'sl-villages-shadow'; si.renderOrder = 1; si.computeBoundingSphere(); root.add(si); }
        }
      }
      const TJ = Q.get('wind') !== '0' ? await fetch(B + 'turbines.json').then(r => r.json()).catch(() => null) : null;
      if (TJ && TJ.t.length) {
        const hub = TJ.hub, R = TJ.rotor, parts = [];
        const tw = new THREE.CylinderGeometry(1.3, 2.2, hub, 8); tw.translate(0, hub / 2, 0); parts.push(tw);
        const na = new THREE.BoxGeometry(3.4, 3.4, 10); na.translate(0, hub + 1, 1.5); parts.push(na);
        for (let k = 0; k < 3; k++) { const bl = new THREE.BoxGeometry(2.2, R, 0.5); bl.translate(0, R / 2 + 1.5, 0); bl.rotateZ(k * Math.PI * 2 / 3 + 0.4); bl.translate(0, hub + 1, -3.6); parts.push(bl); }
        const tg = mergeGeometries(parts.map(g => (g.index ? g.toNonIndexed() : g)));
        const tm = new THREE.MeshStandardMaterial({ color: 0xf2f2ef, roughness: 0.5 }); tm.onBeforeCompile = fm.onBeforeCompile; tm.userData.hooks = ['slwind'];
        const im = new THREE.InstancedMesh(tg, tm, TJ.t.length), M = new THREE.Matrix4(), q = new THREE.Quaternion(), Y = new THREE.Vector3(0, 1, 0), one = new THREE.Vector3(1, 1, 1);
        TJ.t.forEach(([x, y, z], i) => { M.compose(new THREE.Vector3(x, y - 1, z), q.setFromAxisAngle(Y, (i % 7) * 0.05 - 0.15), one); im.setMatrixAt(i, M); });
        im.castShadow = false; im.name = 'sl-wind'; im.computeBoundingSphere(); root.add(im);
      }
    } catch (e) { console.error('saltlake r6 villages/wind failed', e); }
  }

  // ---------- brine ----------
  const normTex = rippleNormals();
  // r7: 0.75 scale + MSAA 4 (runs e1/e2 vs a1/a2, cmp/stair_mirms0_ms4_slr75_slr1.png): the ridge-reflection staircase is gone at
  // 0.75, full res is only marginally crisper; 0.5 + MSAA still showed the ×2 steps
  const mirror = new PlanarMirror(renderer, scene, camera, WL, Q.get('slr') ? +Q.get('slr') : 0.75);
  // Seasons (user 2026-12-02 21:22: hero/default = 屿境 summer look — olive-green ponds, blue-grey mirror lake;
  // everything else only via ?season=). Colours: measured offline from reference stills (not in repo).
  //   summer (default): grid ponds olive/sage (Apr-2024 swatches, per pond), 七彩 pond olive #5e6a4e, open lake body
  //                     dark blue-grey #3f525a with full mirror; ponds keep a weaker mirror (opaque algae brine)
  //   spring: per-pond nearest Apr-2024 ortho swatch (as traced) · qicai: Jul–Aug red/rose/violet (v19) · winter: 硝花 white
  const season = ({ pink: 'qicai', violet: 'qicai' })[Q.get('season')] || Q.get('season') || 'summer';   // ?season=pink|qicai|spring|winter; default summer
  // r5: open-lake / basin body colour (?wbody=hex). r3 #33525a; offline reference W lake #276674 (lit) / #1e3d40 (shade)
  // r7: same luminance, more cyan (dissolved-salt brine absorbs red strongest; the target's near lake is cyan-teal): #27606c → #1d6577
  const OPEN_BODY = '#' + (Q.get('wbody') || '1d6577');   // r5 default 27606c: b2 run (causeway sat .19 → .26)
  const SUMMER = ['#64725d', '#5c6859', '#717965', '#525d50', '#687265', '#5f6b55'];
  const QICAI = ['#cc2a25', '#b6406b', '#c95779', '#ba5ba7', '#907bc6', '#cd234a', '#6b753e'];
  const hash = (id) => { let h = 7; for (const ch of id) h = (h * 31 + ch.charCodeAt(0)) >>> 0; return h; };
  // r3: the large basins either side of the causeway's north half (P002/P005/P006/P008: > 7 ha, < 700 m from the causeway)
  // are sky mirrors in the summer stills, like the open lake; the small grid ponds and the 七彩 pond stay olive
  const cwl = cw.cl, nearCw = (x, z) => { let d = 1e9; for (let i = 1; i < cwl.length; i++) { const [ax, az] = cwl[i - 1], [bx, bz] = cwl[i], vx = bx - ax, vz = bz - az, t = Math.max(0, Math.min(1, ((x - ax) * vx + (z - az) * vz) / (vx * vx + vz * vz))); d = Math.min(d, Math.hypot(x - ax - vx * t, z - az - vz * t)); } return d; };
  const bigBasin = (p) => { const r = p.p; let A = 0, cx = 0, cz = 0; for (let i = 0; i < r.length; i++) { const [x1, z1] = r[i], [x2, z2] = r[(i + 1) % r.length]; A += x1 * z2 - x2 * z1; cx += x1; cz += z1; }
    const area = Math.abs(A) / 2; if (area > 7e4 && nearCw(cx / r.length, cz / r.length) < 700) return true;
    // r5 (P008 ghost): the 2 ha ponds P024/P026 touch the causeway on the basin side (≤ 35 m) but missed the area rule, so an
    // olive, half-mirror, fully rippled pond sat inside the bright basin mirror — the "ghost". Ponds > 1.5 ha whose rim
    // comes within 60 m of the causeway are basins too (reference: one continuous mirror on that side).
    return area > 1.5e4 && r.some(([x, z]) => nearCw(x, z) < 60); };
  const pondLook = (p) => {   // → [colour, mirror weight 0..1]
    if (season === 'spring') return [p.c, p.k === 'open' ? 1 : 0.75];
    if (season === 'winter') return [p.k === 'open' ? '#8f948f' : '#e2e2de', p.k === 'open' ? 1 : 0.25];
    if (season === 'qicai') return p.k === 'open' ? ['#3f525a', 1] : [QICAI[hash(p.id) % QICAI.length], 0.45];
    if (p.k === 'open' || p.k === 'far') return [OPEN_BODY, 1];   // r3: a touch more teal (offline reference: W lake #276674/#1e3d40 under blue sky)
    // look-1: the 七彩 pond is opaque olive seen steeply (junction still: #657357 mean, s .26, almost no sky) but a bright sky
    // mirror seen at grazing angles (aerial still: (138,157,159)). Body #4c5b30 (old #5e6a4e) and its own mirror tier (tag .45,
    // shader: weight ?qps= steep → ?qpg= grazing, like the open lake's floor). Runs: VA/VA2 (flat weight .15/.05) junction
    // −.013/−.016 but L1 (flat .08) aerial +.015/+.019 → the angle matters. ?qpc= ?qpt=0 (flat weight .45 = old)
    // look-1 R3: NOT on by default — L2 (tier .06 → .75) fixed nothing at the junction (camera sees the pond at 1 − cosθ ≈ .45–.6,
    // inside the ramp) and mirrored white clouds into the aerial view (+.015); the aerial still shows it uniform grey-blue. Old look
    // (#5e6a4e, flat .45) is the default; ?qpt=1&qpc=4c5b30 = L2 for the next round (ramp should start ≈ .62)
    if (p.k === 'qicai') return ['#' + (Q.get('qpc') || '5e6a4e'), 0.45];
    // r5: sheltered basins beside the causeway keep the full sky mirror at every angle (reference: bright cloud mirror right
    // up to the causeway on the basin side), the open lake (long fetch, faint wind ripple) shows its teal body when seen
    // steeply → basins are tagged 0.99, the mirror tier (uTier) acts only on weight 1 (open / far sheets)
    if (p.k === 'pond' && Q.get('basins') !== '0' && bigBasin(p)) return [OPEN_BODY, 0.99];
    // r14: per-pond summer colour sampled from Sentinel-2 L2A 2024-08-12 (pond interior median, scaled to this palette's
    // mean; water.json cs) instead of the id hash (?pondc=0 → hash palette)
    if (p.cs && Q.get('pondc') !== '0') return [p.cs, 0.6];
    return [SUMMER[hash(p.id) % SUMMER.length], 0.6];
  };
  const wg = [];
  const pushW = (g, look) => { const n = g.attributes.position.count, col = new Float32Array(n * 3), mir = new Float32Array(n), c = lin(look[0]);
    for (let i = 0; i < n; i++) { col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b; mir[i] = look[1]; }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.setAttribute('aMir', new THREE.BufferAttribute(mir, 1)); wg.push(g); };
  // r4: the open-lake polygons underlap the basins and the far sheet underlaps both; with the 45 km far plane the r3 2 cm
  // steps z-fought (depth step ≈ 0.05 m at 500 m, 0.2 m at 1 km) → the ghosted streaks / light rectangle beside the
  // causeway on basin P008. Steps now 0.3 m (open) and 0.6 m (far), below the mirror plane (?wstep=, metres).
  const WS = +(Q.get('wstep') ?? 0.3);
  // r5: basins and grid ponds were both drawn at WL; where their traced polygons overlap (slivers ≤ 2.4 k m², r4 shapely check)
  // the two classes z-fought at identical depth (the curved sliver beside the causeway in ?wdbg=1). Non-basin ponds now sit
  // WS/2 lower than the basins (still above the open sheet), so the basin always wins an overlap.
  for (const p of water.ponds) { const look = pondLook(p); pushW(triPoly(p, p.k === 'open' ? WL - WS : look[1] >= 0.95 ? WL : WL - WS / 2), look); }
  // r9: dykes submerged by the summer high water (?dsub, see dykes below) become open-lake water (their footprint has no pond
  // polygon under it, so without this the lake bed showed through as brown strips)
  const DSUBW = season === 'summer' ? +(Q.get('dsub') ?? 600) : 0;
  if (DSUBW > 0) for (const d of dykes.d) if (d.p.some(([x, z]) => nearCw(x, z) < DSUBW)) {   // bbox + 20 m (covers the clamped DEM too)
    let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; for (const [x, z] of d.p) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); }
    // r10: ?wdbg=2 showed the dark-blue bands inside the bright basin mirror are exactly these fills where no basin covers
    // them (the dyke footprint between two basins): open-lake class (weight 1) → steep-angle tier + darker open body. The fill
    // now takes the basin look (0.99) and sits 1.5 steps down, so real open-lake polygons (−1 step) and basins (WL) win any
    // overlap and the fill only shows in the gaps (?dsubl=0 = r9 open-lake fill at −1 step)
    const DL = Q.get('dsubl') !== '0';
    pushW(triPoly({ p: [[x0 - 20, z0 - 20], [x1 + 20, z0 - 20], [x1 + 20, z1 + 20], [x0 - 20, z1 + 20]], h: [] }, DL ? WL - 1.5 * WS : WL - WS), DL ? [OPEN_BODY, 0.99] : pondLook({ k: 'open', id: 'dsub' })); }
  for (const p of far.water) pushW(triPoly(p, WL - 2 * WS), pondLook({ k: 'far', id: 'far' }));   // rest of the lake beyond the strip
  if (faceGap && faceGap.length) for (const [x0, z0, x1, z1] of faceGap) pushW(triPoly({ p: [[Math.max(x0, face.x0), z0], [x1, z0], [x1, z1], [Math.max(x0, face.x0), z1]] }, WL - 2 * WS), pondLook({ k: 'far', id: 'far' }));   // city-11: face-grid lake pocket fill (xzair)
  window.__slFarWater = { polys: far.water, y: WL - 2 * WS };   // city-8: ring.js sinks its own ground under these (the lake west of the strip stays water)
  // detail-1 · near-causeway water normals (?wnear=0 off, ?wnear= strength): the summer stills show a band of short chop and
  // shore-parallel wavelets along the embankment (reflection off the wall / riprap) where the open sheet farther out is glassy.
  // Distance field to the causeway centre line (3 m cells, ±90 m, R8) → extra high-frequency ripple + crests parallel to
  // the shore, fading 26 → 70 m from the centre line. Normals only (reflectance / body colour are untouched).
  const WNEAR = DET ? +(Q.get('wnear') ?? 1) : 0;
  const WNSC = DET2 ? +(Q.get('wnsc') ?? 1) : 0;   // detail-2: ripple scale/contrast (0 = detail-1)
  let cwDF = null;
  if (WNEAR > 0) {
    const R = 90, C = 3; let x0 = 1e9, z0 = 1e9, x1 = -1e9, z1 = -1e9; for (const [x, z] of cwl) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); }
    x0 -= R; z0 -= R; x1 += R; z1 += R; const nx = Math.ceil((x1 - x0) / C), nz = Math.ceil((z1 - z0) / C), D = new Float32Array(nx * nz).fill(R);
    for (let i = 1; i < cwl.length; i++) { const [ax, az] = cwl[i - 1], [bx, bz] = cwl[i], vx = bx - ax, vz = bz - az, L2 = vx * vx + vz * vz || 1;
      const j0 = Math.max(0, Math.floor((Math.min(ax, bx) - R - x0) / C)), j1 = Math.min(nx - 1, Math.ceil((Math.max(ax, bx) + R - x0) / C));
      const k0 = Math.max(0, Math.floor((Math.min(az, bz) - R - z0) / C)), k1 = Math.min(nz - 1, Math.ceil((Math.max(az, bz) + R - z0) / C));
      for (let k = k0; k <= k1; k++) for (let j = j0; j <= j1; j++) { const px = x0 + (j + 0.5) * C - ax, pz = z0 + (k + 0.5) * C - az, t = Math.max(0, Math.min(1, (px * vx + pz * vz) / L2));
        const dd = Math.hypot(px - vx * t, pz - vz * t), id = k * nx + j; if (dd < D[id]) D[id] = dd; } }
    const u8 = new Uint8Array(nx * nz); for (let i = 0; i < u8.length; i++) u8[i] = Math.round(Math.min(D[i], R) / R * 255);
    const t = new THREE.DataTexture(u8, nx, nz, THREE.RedFormat, THREE.UnsignedByteType); t.magFilter = t.minFilter = THREE.LinearFilter; t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; t.needsUpdate = true;
    cwDF = { t, o: new THREE.Vector2(x0, z0), sz: new THREE.Vector2(nx * C, nz * C), texel: new THREE.Vector2(1 / nx, 1 / nz), R };
  }
  // look-4 · (a) open lake (tag ≥ .995) gets its own daylight mirror saturation (?mirsato=; look-1's .3 greyed the saturated cyan
  // open lake left of the causeway in the hero still along with the grey basin mirrors on the right). (b) 七彩 pond olive by
  // camera height (?qph=1): look-2/3 P4 (body #4c5b30) fixed the junction (94 m) −.017…−.021 but cost the aerial (177 m) +.011;
  // the darker body now applies below ?qph0= m above the brine and fades out by ?qph1= m (summer only; ?qphc= colour).
  // look-4 C: on by default (Loop 1 Q1: junction −.0212, pond ΔE 12.6→4.4; aerial/platform unchanged); ?qph=0 = c956db9
  const MSO_DEF = 0.3, QPH = season === 'summer' ? +(Q.get('qph') ?? 1) : 0;
  const qpK = (() => { const a = lin('#' + (Q.get('qphc') || '4c5b30')), b = lin('#' + (Q.get('qpc') || '5e6a4e')); return new THREE.Vector3(a.r / b.r, a.g / b.g, a.b / b.b); })();
  const wmat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.07, metalness: 0, envMapIntensity: 0 });
  const U = { tRefl: { value: mirror.rt.texture }, texM: { value: mirror.texM }, tN: { value: normTex }, uTime: { value: 0 },
    uRip: { value: +(Q.get('rip') || 0.22) }, uBody: { value: +(Q.get('body') || 1.0) }, uMir: { value: 1 }, uMirF: { value: +(Q.get('mirf') || 0.78) }, uMirSat: { value: +(Q.get('mirsat') ?? 0.3) }, uMirSatO: { value: +(Q.get('mirsato') ?? MSO_DEF) }, uQH: { value: QPH }, uQH0: { value: +(Q.get('qph0') ?? 130) }, uQH1: { value: +(Q.get('qph1') ?? 160) }, uQK: { value: qpK }, uQT: { value: +(Q.get('qpt') ?? 0) }, uQS: { value: +(Q.get('qps') ?? 0.06) }, uQG: { value: +(Q.get('qpg') ?? 0.75) }, uGlint: { value: +(Q.get('glint') ?? 0.35) }, uTier: { value: +(Q.get('mirtier') ?? 1) }, uOB: { value: +(Q.get('obody') ?? 0.3) }, uTlo: { value: +(Q.get('tlo') ?? 0.5) }, uObD: { value: +(Q.get('obdes') ?? 0.3) }, uDbg: { value: +(Q.get('wdbg') || 0) }, uMfs: { value: MFSAT }, uMfd: { value: MFDK }, uLk: LK4 };
  wmat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, U);
    if (cwDF) Object.assign(sh.uniforms, { tCwD: { value: cwDF.t }, uCwO: { value: cwDF.o }, uCwS: { value: cwDF.sz }, uCwT: { value: cwDF.texel }, uCwN: { value: WNEAR * (WNSC > 0 ? 0.12 + 0.1 * WNSC : 0.12) }, uCwSc: { value: WNSC } });
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWP; attribute float aMir; varying float vMir;')
      .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvWP = (modelMatrix * vec4(transformed, 1.0)).xyz; vMir = aMir;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
      varying vec3 vWP; varying float vMir; uniform sampler2D tRefl, tN;${cwDF ? ' uniform sampler2D tCwD; uniform vec2 uCwO, uCwS, uCwT; uniform float uCwN, uCwSc;' : ''} uniform mat4 texM; uniform vec3 uQK; uniform float uMirSatO, uQH, uQH0, uQH1; uniform float uMfs, uMfd, uLk; uniform float uTime, uRip, uBody, uMir, uMirF, uMirSat, uGlint, uTier, uDbg, uOB, uTlo, uObD, uQT, uQS, uQG; vec3 wN;`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
      {
        vec2 p = vWP.xz;
        vec3 n1 = texture2D(tN, p / 37.0 + vec2(uTime * 0.004, uTime * 0.0023)).xyz * 2.0 - 1.0;
        vec3 n2 = texture2D(tN, p / 11.0 - vec2(uTime * 0.007, -uTime * 0.005)).xyz * 2.0 - 1.0;
        vec3 n3 = texture2D(tN, p / 3.1 + vec2(uTime * 0.013, uTime * 0.011)).xyz * 2.0 - 1.0;
        float open = step(0.95, vMir);
        vec2 d = (n1.xy * 0.5 + n2.xy * 0.35 + n3.xy * 0.15) * uRip * mix(1.0, 0.45, open);
        ${cwDF ? `{ vec2 tuv = (p - uCwO) / uCwS;
          float dc = texture2D(tCwD, tuv).r * ${cwDF.R.toFixed(1)};
          vec2 gd = vec2(texture2D(tCwD, tuv + vec2(uCwT.x, 0.0)).r - texture2D(tCwD, tuv - vec2(uCwT.x, 0.0)).r,
                         texture2D(tCwD, tuv + vec2(0.0, uCwT.y)).r - texture2D(tCwD, tuv - vec2(0.0, uCwT.y)).r);
          gd = gd / max(length(gd), 1e-4);
          float nr = 1.0 - smoothstep(26.0, 70.0, dc);
          vec3 n4 = texture2D(tN, p / mix(1.3, 3.6, uCwSc) + vec2(uTime * 0.03, -uTime * 0.021)).xyz * 2.0 - 1.0;
          vec3 n5 = texture2D(tN, p / mix(6.0, 9.0, uCwSc) + vec2(-uTime * 0.011, uTime * 0.017)).xyz * 2.0 - 1.0;
          ${SLV1 ? `vec3 n6 = texture2D(tN, vec2(p.x * 0.7 - p.y * 0.7, p.x * 0.7 + p.y * 0.7) / 7.3 + vec2(uTime * 0.013, -uTime * 0.009)).xyz * 2.0 - 1.0;
          float ph = dc * mix(2.8, 1.45, uCwSc) - uTime * mix(2.2, 1.4, uCwSc) + n5.x * 5.2 + n6.y * 2.6;
          float cr = sin(ph) * 0.65 + sin(dc * 0.87 + n6.x * 4.1) * 0.35;
          d += (gd * cr * (0.45 + 0.35 * n5.y) * 0.42 + (n4.xy * 0.55 + n6.xy * 0.45) * 0.65) * uCwN * nr;` : `float ph = dc * mix(3.93, 1.75, uCwSc) - uTime * mix(2.2, 1.4, uCwSc) + n5.x * 2.5;   // detail-1 ≈ 1.6 m wavelets → detail-2 ≈ 3.6 m (resolved from the 87 m causeway camera)
          float cr = sin(ph); cr = mix(cr, sign(cr) * pow(abs(cr), 0.6), uCwSc);   // detail-2: sharper crests = more normal contrast
          d += (gd * cr * (0.55 + 0.45 * n5.y) * 0.7 + n4.xy * 0.6) * uCwN * nr;`} }` : ''}
        ${SLV1 ? `float isQcN = step(0.4, vMir) * step(vMir, 0.5);
        vec2 qN1 = texture2D(tN, p / 19.0 + vec2(uTime * 0.003, -uTime * 0.002)).xy * 2.0 - 1.0;
        vec2 qN2 = texture2D(tN, p / 5.7 - vec2(uTime * 0.006, uTime * 0.004)).xy * 2.0 - 1.0;
        d += isQcN * (qN1 * 0.6 + qN2 * 0.4) * 0.055;` : ''}
        wN = normalize(vec3(d.x, 1.0, d.y));
        normal = normalize((viewMatrix * vec4(wN, 0.0)).xyz);
      }`)
      .replace('#include <opaque_fragment>', `
      {
        // r4: the target's sun sits behind thin cloud — no hard sun glint on the brine; the r3 glint blew the causeway
        // frame's p99 out (240 vs 221) → keep uGlint of the direct sun specular (?glint=, 1 = r3)
        outgoingLight -= reflectedLight.directSpecular * (1.0 - uGlint);
        vec3 V = normalize(cameraPosition - vWP);
        float cosT = clamp(dot(V, wN), 0.0, 1.0);
        float F0 = 0.02 + 0.98 * pow(1.0 - cosT, 5.0);
        // 屿境 'sky mirror': the dense, dead-still brine of the open lake reads almost as bright as the sky even at
        // −20…−40° pitch (TARGET.md §1) — far stronger than clean-water Schlick. Artistic floor 【估】, ?mirf= to tune.
        // r5 (?mirtier=1): the floor fades in with grazing angle instead of applying at every angle — looking steeply down
        // (near the camera) the brine shows its teal body, toward the horizon it is the full sky mirror (offline reference:
        // deep teal lake beside the causeway, bright cloud mirror farther out). 1 − cosθ: 0.36 at 40° down, 0.9 at 6°.
        // r5 pass 2: uTier 0.5 (steep floor ≈ 0.39): at 1 the junction/aerial views (looking steeply down at the open lake) went dark
        // teal (junction p50 148 → 107, sat .15 → .31) where the reference still shows a bright cloud mirror
        // r6: uTier back to 1 — the r5 junction 'regression' was a mirrored review camera (fixed in shots.json); open water seen
        // steeply is dark like the aerial/causeway stills (Fresnel), sheltered basins (0.99) keep the floor at every angle
        // r8 (?tlo=, r6–r7 0.25): the open lake seen steeply (aerial: 25–40° down) still kept 20–35 % of the floor → bright sky-blue
        // near water where the aerial still is near-black teal (34–43). The floor now starts at 1 − cosθ = .4 (≈ 53° incidence)
        float floorF = uMirF * mix(1.0, smoothstep(uTlo, 0.85, 1.0 - cosT), uTier * step(0.995, vMir));
        float F = mix(F0, floorF + (1.0 - floorF) * F0, step(0.95, vMir)) * vMir;
        // look-1: 七彩 pond (tag .45): weight uQS seen steeply → uQG at grazing (1 − cosθ .4 → .85), Schlick on top
        float isQ = step(0.4, vMir) * step(vMir, 0.5) * uQT;
        float qW = mix(uQS, uQG, smoothstep(0.4, 0.85, 1.0 - cosT));
        F = mix(F, qW + (1.0 - qW) * F0, isQ);
        vec4 rp = texM * vec4(vWP + vec3(wN.x, 0.0, wN.z) * 2.5, 1.0);
        vec4 R4 = texture2D(tRefl, rp.xy / rp.w); vec3 R = R4.rgb;
        float mfW = uMfs * uLk * clamp(1.0 - R4.a, 0.0, 1.0);   // look-5: reflected far land keeps its saturation (?mfsat=)
        // r3: brine haze greys the mirrored sky (blue-grey in the stills, not the deep blue of the sky itself) (?mirsat=)
        // look-1: 1 → .3 (region FLIP: water is ~1/3 of the error; junction mirror s .22 vs target .08, causeway too blue). Runs VB
        // (.55): causeway −.009, aerial −.005, junction −.004, platform −.002; VB2 (.3): aerial −.007, junction −.007
        R = mix(vec3(dot(R, vec3(0.2126, 0.7152, 0.0722))), R, mix(mix(uMirSat, uMirSatO, step(0.995, vMir)), 1.0, mfW));
        R *= mix(1.0, uMfd, uLk * clamp(1.0 - R4.a, 0.0, 1.0));   // look-5 ?mfdk=
        // body colour: diffuse lighting already in outgoingLight; brine is dense and shallow, keep uBody of it
        // r8 (?obody=, r7 1): the open lake is deep brine; it was lit as a diffuse sheet of albedo #1d6577 (≈ .13 linear) → mid
        // teal. Light that enters deep water is mostly absorbed: its up-welling body radiance is a few % of the sky's 【估 .5×】.
        // Sheltered basins (0.99) and ponds keep r7.
        // r8 b4: obody .3 / tlo .5 (aerial FLIP .583 → .503, causeway .550 → .541). ?obdes= greys the open-lake body (aerial
        // near water sat .7–.8 vs target .25–.47: deep brine reads slate, not cyan). d1 .6: aerial .503 → .505 sat .389 → .327 but causeway
        // .541 → .547 (its open lake IS cyan, sat .47) → .3 compromise
        float ob = mix(1.0, uOB, step(0.995, vMir));
        vec3 bodyL = outgoingLight; bodyL = mix(bodyL, vec3(dot(bodyL, vec3(0.2126, 0.7152, 0.0722))), uObD * step(0.995, vMir));
        bodyL *= mix(vec3(1.0), uQK, uQH * step(0.4, vMir) * step(vMir, 0.5) * (1.0 - smoothstep(uQH0, uQH1, cameraPosition.y - (${WL.toFixed(3)}))));
        ${SLV1 ? `{ float isQcC = step(0.4, vMir) * step(vMir, 0.5);
          if (isQcC > 0.5) {
            float m75 = texture2D(tN, vWP.xz / 75.0).r, m20 = texture2D(tN, vWP.xz / 20.0 + vec2(0.37, 0.61)).g;
            float wStr = texture2D(tN, vWP.xz / 35.0 + vec2(uTime * 0.002, -uTime * 0.001)).b;
            float blotch = (m75 * 0.65 + m20 * 0.35 - 0.5) * 0.36;
            vec3 qcTone = mix(vec3(0.95, 1.02, 0.90), vec3(1.12, 1.06, 0.82), smoothstep(0.42, 0.78, m20));
            qcTone = mix(qcTone, vec3(0.98, 1.06, 1.02), smoothstep(0.55, 0.85, m75) * 0.45);
            bodyL *= qcTone * (1.0 + blotch);
            F = max(F, 0.03 + 0.09 * smoothstep(0.35, 0.78, wStr) + 0.18 * pow(1.0 - cosT, 4.0));
          }
        }` : ''}
        outgoingLight = mix(outgoingLight, bodyL * uBody * ob * (1.0 - F) + R * F, uMir);
        // r5 debug ?wdbg=1: water class (red = mirror 1 open/basin, green = 0.6 pond, blue = qicai 0.45) at a fixed
        // display level; ?wdbg=2: depth of this water sheet below WL (open −0.3 / far −0.6 / ponds 0) in the green channel
        if (uDbg > 1.5) outgoingLight = vec3(0.3, clamp(-(vWP.y - ${WL.toFixed(3)}) * 1.5, 0.0, 1.0), 0.3);
        else if (uDbg > 0.5) outgoingLight = vec3(step(0.95, vMir), step(0.5, vMir) * step(vMir, 0.7), step(vMir, 0.5)) * 0.6;
      }
      #include <opaque_fragment>`);
  };
  wmat.userData.hooks = ['slwater'];
  if (SLV1) wmat.customProgramCacheKey = () => 'slwater-v1';
  const wmesh = new THREE.Mesh(mergeGeometries(wg), wmat); wmesh.receiveShadow = true; wmesh.name = 'sl-water';
  // r6: with the clip-plane mirror the update must not run nested inside the main render (three's global clipping state is set
  // per render() call, a nested render leaves its plane active for the rest of the outer pass) → run it just before the first
  // top-level render of the main camera each frame
  const MIR_SKIP = Q.get('mirskip') !== '0';
  if (Q.get('slm') === '0') U.uMir.value = 0;
  else if (!MIRCLIP) wmesh.onBeforeRender = () => { if (!window.__yhGtaoPrepass && !shouldSkipPlanarMirror(camera.position, !!window.__slOutside, MIR_SKIP)) mirror.update(); };
  else if (renderer.render) { const _rr = renderer.render.bind(renderer); let depth = 0;
    renderer.render = (s, c) => { if (depth === 0 && !window.__yhGtaoPrepass && c === camera && wmesh.visible && !shouldSkipPlanarMirror(camera.position, !!window.__slOutside, MIR_SKIP)) { depth++; try { mirror.update(); } finally { depth--; } }
      depth++; try { _rr(s, c); } finally { depth--; } }; }
  if (Q.get('slw') === '0') wmesh.visible = false;
  mirror.hide.push(wmesh); if (farLOD) { mirror.hide.push(...farLOD.fine); mirror.show.push(farLOD.mir); }
  root.add(wmesh);
  // atmo-grade-1: ground mist over the brine — two thin sheets (the merged water footprint, +1.6 m / +4.5 m) in the shared
  // horizon colour (ATMO.horizon, read in the shader so it follows the sky every frame), alpha from a soft value noise ×
  // ?amist=, faded in over 700–2600 m from the camera so it reads as haze lying on the water at distance, never as a card
  // (run w1_aerial: a 90–420 m fade lifted the near brine +8–10 levels where the still is near-black teal; aerial FLIP +.005–.009).
  // One merged mesh = 1 draw (+1 in the mirror pass is skipped: hidden from the mirror). ?atmo=0 or ?amist=0 → none.
  if (ATMO.on && ATMO.mist > 0) try {
    const base = mergeGeometries(wg.map(g => { const n = g.clone(); for (const k of Object.keys(n.attributes)) if (k !== 'position') n.deleteAttribute(k); return n; }));
    const mg = mergeGeometries([base, base.clone()]), mp = mg.attributes.position, nh = mp.count / 2;
    for (let i = 0; i < mp.count; i++) mp.setY(i, WL + (i < nh ? 1.6 : 4.5)); mg.computeBoundingSphere();
    const mm = new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, fog: false });
    mm.onBeforeCompile = (sh) => { sh.uniforms.uHz = ATMO.horizon; sh.uniforms.uMist = SKY2 ? { get value() { return ATMO.mist * S2.mistK.value; } } : { value: ATMO.mist };   // sky-1: mist fades out under the sky2 weight (?s2mist=1 keeps it)
      sh.vertexShader = 'varying vec3 vMW;\n' + sh.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\nvMW = ( modelMatrix * vec4( transformed, 1.0 ) ).xyz;');
      sh.fragmentShader = 'uniform vec3 uHz; uniform float uMist; varying vec3 vMW;\nfloat yhH(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }\nfloat yhN(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);\n return mix(mix(yhH(i), yhH(i + vec2(1, 0)), f.x), mix(yhH(i + vec2(0, 1)), yhH(i + vec2(1, 1)), f.x), f.y); }\n'
        + sh.fragmentShader.replace('#include <opaque_fragment>', `float n = 0.55 * yhN(vMW.xz / 260.0) + 0.3 * yhN(vMW.xz / 90.0 + 7.3) + 0.15 * yhN(vMW.xz / 31.0 - 3.1);
        float d = distance(vMW, cameraPosition), a = uMist * smoothstep(0.3, 0.8, n) * smoothstep(700.0, 2600.0, d) * 0.5;
        gl_FragColor = vec4(uHz, a);`); };
    mm.customProgramCacheKey = () => 'yh-mist';
    const mist = new THREE.Mesh(mg, mm); mist.name = 'sl-mist'; mist.renderOrder = 2; mist.castShadow = mist.receiveShadow = false; mist.frustumCulled = false; mist.userData.noAO = true;
    mirror.hide.push(mist); root.add(mist);
  } catch (e) { console.error('atmo mist failed', e); }

  // white salt crust rings at the pond rims (matte)
  const cg = []; for (const p of water.ponds) for (const r of p.crust) cg.push(triPoly(r, WL + 0.02));
  const crustMat = new THREE.MeshStandardMaterial({ map: tx('crust_col.jpg', true, 3), normalMap: tx('crust_nor.jpg', false, 3), color: 0xe9e6de, roughness: 0.85 });
  // summer hero look: no white rims in the target stills; rims show in spring / qicai (v19) / winter
  if (cg.length && season !== 'summer') { const m = new THREE.Mesh(mergeGeometries(cg), crustMat); m.receiveShadow = true; root.add(m); }
  else if (SLV1 && season === 'summer') {
    const qcCrust = []; for (const p of water.ponds) if (p.k === 'qicai') for (const r of p.crust) qcCrust.push(triPoly(r, WL + 0.02));
    if (qcCrust.length) {
      const qcMat = new THREE.MeshStandardMaterial({ map: tx('crust_col.jpg', true, 3), normalMap: tx('crust_nor.jpg', false, 3), color: 0xd8d2c5, roughness: 0.88 });
      const qcm = new THREE.Mesh(mergeGeometries(qcCrust), qcMat); qcm.receiveShadow = true; root.add(qcm);
    }
  }

  // ---------- dykes ----------
  {
    const tops = [], sides = [];
    // r9 (?dsub= m, 0 = off): summer high water. The 2024 trace has long low dykes running out from the causeway into the
    // open lake / basins (e.g. two ~16 m wide spits 50–560 m out); the summer 屿境 stills show uninterrupted water there, so
    // in summer dykes that come within dsub m of the causeway centreline are treated as submerged (not drawn).
    const DSUB = season === 'summer' ? +(Q.get('dsub') ?? 600) : 0;   // r9 run a1: causeway FLIP .547 → .537
    const subm = (d) => DSUB > 0 && d.p.some(([x, z]) => nearCw(x, z) < DSUB);
    for (const d of dykes.d) { if (subm(d)) continue; tops.push(triPoly(d, dykes.top)); sides.push(walls(d.p, dykes.bed, dykes.top, true, 0.9)); for (const h of d.h) sides.push(walls(h, dykes.bed, dykes.top, true, -0.9)); }
    // summer (屿境 stills): dyke crowns read pale grey-beige, not the brown of the CC0 soil albedo → drop the albedo map
    // in summer, keep its normal map; other seasons keep the soil texture
    const topMat = season === 'summer' ? new THREE.MeshStandardMaterial({ normalMap: tx('dyke_nor.jpg', false, 4), color: MAP_FIX ? 0x8c877a : 0xa9a69b, roughness: 0.95 })
      : new THREE.MeshStandardMaterial({ map: tx('dyke_col.jpg', true, 4), normalMap: tx('dyke_nor.jpg', false, 4), color: 0xcfcdc4, roughness: 0.95 });
    if (MAP_FIX) {
      topMat.onBeforeCompile = (sh) => {
        sh.vertexShader = sh.vertexShader
          .replace('#include <common>', '#include <common>\nvarying vec3 vDtP;')
          .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvDtP = (modelMatrix * vec4(transformed, 1.0)).xyz;');
        sh.fragmentShader = sh.fragmentShader
          .replace('#include <common>', '#include <common>\nvarying vec3 vDtP;\nfloat dtH(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }\nfloat dtN(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.0-2.0*f); return mix(mix(dtH(i),dtH(i+vec2(1.,0.)),f.x),mix(dtH(i+vec2(0.,1.)),dtH(i+vec2(1.,1.)),f.x),f.y); }')
          .replace('#include <color_fragment>', `#include <color_fragment>
          {
            float n55 = dtN(vDtP.xz / 55.0);
            float n16 = dtN(vDtP.xz / 16.0 + 5.7);
            float n4 = dtN(vDtP.xz / 4.0 + 13.3);
            vec3 dampMud = vec3(0.095, 0.088, 0.068);
            vec3 crustVein = vec3(0.245, 0.230, 0.190);
            vec3 sage = vec3(0.062, 0.082, 0.040);
            float wMud = smoothstep(0.28, 0.72, n55 * 0.6 + n16 * 0.4);
            float wCrust = smoothstep(0.66, 0.88, n16 * 0.55 + n4 * 0.45);
            float wSage = smoothstep(0.66, 0.88, n55 * 0.55 + (1.0 - n4) * 0.45);
            diffuseColor.rgb = mix(diffuseColor.rgb, dampMud, wMud * 0.52);
            diffuseColor.rgb = mix(diffuseColor.rgb, crustVein, wCrust * 0.24);
            diffuseColor.rgb = mix(diffuseColor.rgb, sage, wSage * 0.36);
          }`);
      };
      topMat.customProgramCacheKey = () => 'sl-dyke-top-mf1';
    }
    const defaultMud = MAP_FIX && season === 'summer' ? '6c685e' : '5c5a52';
    const sideMat = new THREE.MeshStandardMaterial({ map: tx('mud_col.jpg', true, 2.5), normalMap: tx('mud_nor.jpg', false, 2.5), color: +('0x' + (Q.get('mudc') || defaultMud)), roughness: 0.4, side: THREE.DoubleSide });   // wet mud at the waterline (r8 darker, wetter: r7 8b8a80 / .55, ?mudc=)
    if (WAT2) shoreWet(sideMat, WL, 0.7, season === 'summer' ? 0.2 : 0.7);   // det-water-1 R1: basins sit at WL
    const mt = new THREE.Mesh(mergeGeometries(tops), topMat), ms = new THREE.Mesh(mergeGeometries(sides), sideMat);
    mt.receiveShadow = ms.receiveShadow = true; mt.castShadow = true; mt.name = ms.name = 'sl-dyke'; root.add(mt, ms);
  }

  // ---------- causeway ----------
  const cl = cw.cl, cy = cw.y, half = cw.width / 2; let treeKit = null; const walkPts = [];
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
    const RD5 = RD5Q && RD2 && DET ? RD5Q : null;   // det-road-1b: needs the detail road shader + road-1 albedo
    rd2Material(asph, { detail: DET && !RD5 });   // road-1 (?rd2=1): albedo ≈ .09 linear, photo colour kept at 40 % contrast (loop 2), roughness map dropped, normal ×.4
    asph.onBeforeCompile = (sh) => {
      sh.uniforms.tMk = { value: mk };
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 uvm; varying vec2 vUvm;').replace('#include <uv_vertex>', '#include <uv_vertex>\nvUvm = uvm;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D tMk; varying vec2 vUvm;')
        .replace('#include <map_fragment>', '#include <map_fragment>\n{ vec4 mkc = texture2D(tMk, vUvm); diffuseColor.rgb = mix(diffuseColor.rgb, mkc.rgb, mkc.a * 0.92); }');
    };
    // detail-1 (?det=0 → the canvas markings above): markings drawn analytically in the road shader from (station s, offset o)
    // — box-filtered by the pixel footprint (fwidth), so they stay crisp at eye level and fade to the right coverage far out
    // instead of a 9 cm/px canvas. Worn paint (world noise, more wear in the wheel paths), tyre-polish bands and macro
    // patching on the asphalt, a fine aggregate bump (faded by footprint). Ortho (Esri z18 0.5 m, vectors only, geo-reg-3
    // trace): 7 transverse white lines on the E half at st 1062/1077/1096/1116/1140/1168/1198 (centre → E lane edge) and the
    // junction zebras at st ≈1011 / ≈1056 (traced band centre lines; W ends under the tree canopy → drawn across the whole
    // carriageway 【估】, depth 5 m 【估】, bars 0.45 / gap 0.6 m per GB 5768). Line widths 【估】 GB 5768 (edge 0.2, lane 0.15,
    // double yellow 2 × 0.15, transverse 0.45).
    if (DET) {
      const TL = [1062.1, 1077.3, 1095.8, 1116.2, 1139.7, 1168.2, 1198.2];
      const ZB = [[1009.87, 7.59, 1012.64, -16.52], [1054.77, 9.07, 1056.95, -16.5]];
      // M1 r1 (module-m3b): GB 5768.3 lane arrows + crosswalk-ahead diamonds on the northbound (east) approach to the 观景台 junction,
      // where the 2025 屿境 junction still (yj_00_5) shows them: a set of arrows 3 m past the stop line (st 1062, GB: first set 3–5 m),
      // a set just past the transverse line at st 1096, three diamonds just past st 1116, a set just past st 1140; inner lane
      // straight-or-left, the other two straight (the near set's inner arrow is visibly hooked). Stations read off the still against
      // the traced transverse lines 【估 ±2 m】. The west half's text legends in the still are not modelled. ?m1mk=0 off.
      const MK = Q.get('m1mk') === '0' ? [] : [[1065.0, 'a1'], [1099.0, 'a2'], [1120.0, 'd3'], [1142.5, 'a4']].flatMap(([st, g]) =>
        [-2, -6, -10].map((o, k) => g[0] === 'd' ? { id: `m1-yh-nb-${g}-${k}`, kind: 'D', s: st, o }
          : { id: `m1-yh-nb-${g}-${k}`, kind: k === 0 ? 'SL' : 'S', s: st, o, dir: -1 }));
      const f3 = (v) => (+v).toFixed(3);
      const R5T = RD5 ? makeRd5Tile() : null;   // det-road-1b: packed 256² tile (CPU, no readback)
      if (RD5) asph.normalMap = null;           // rd5: the photo normal (5 m tile, cracks) is replaced by the tile height slope
      asph.onBeforeCompile = (sh) => {
        sh.uniforms.uDetW = { value: +(Q.get('detwear') ?? 1) };
        if (RD5) sh.uniforms.tRd5 = { value: R5T.tex };
        if (RD3) Object.assign(sh.uniforms, RD3U);   // road-2: wetness uniform (shared, set per frame)
        sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 uvm; varying vec2 vUvm; varying vec3 vRdW;')
          .replace('#include <uv_vertex>', '#include <uv_vertex>\nvUvm = uvm;')
          .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvRdW = (modelMatrix * vec4(transformed, 1.0)).xyz;');
        sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
          varying vec2 vUvm; varying vec3 vRdW; uniform float uDetW;
          float rdH(vec2 p) { p = fract(p * vec2(0.3183, 0.3679) + 0.1); p *= 17.0; return fract(p.x * p.y * (p.x + p.y)); }
          float rdN(vec2 x) { vec2 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
            return mix(mix(rdH(i), rdH(i + vec2(1, 0)), f.x), mix(rdH(i + vec2(0, 1)), rdH(i + vec2(1, 1)), f.x), f.y); }
          // coverage of the box [c − hw, c + hw] under a pixel box of width w centred at x
          float rdBox(float x, float c, float hw, float w) { w = max(w, 1e-4); return clamp((min(x - c + hw, 0.5 * w) - max(x - c - hw, -0.5 * w)) / w, 0.0, 1.0); }
          // periodic dash: on for [0, on) of every period p (coverage, box-filtered by w)
          float rdDash(float s, float on, float p, float w) { float a = mod(s, p); return max(rdBox(a, on * 0.5, on * 0.5, w), rdBox(a - p, on * 0.5, on * 0.5, w)); }
          ${MK.length ? marksGLSL() : ''}${RD5 ? rd5HeadGLSL(cH) : ''}`)
          .replace('#include <map_fragment>', `#include <map_fragment>
          {
            float o = -${f3(cH)} + vUvm.x * ${f3(S.carriage)}, s = vUvm.y * 15.0;
            float wo = length(vec2(dFdx(o), dFdy(o))), ws = length(vec2(dFdx(s), dFdy(s)));
            vec2 P = vRdW.xz;
            // asphalt: macro patching (repairs / binder tone), tyre-polished wheel paths (lane centres ±2/±6/±10, paths ±0.85 m)
            float mac = rdN(P / 23.0) * 0.6 + rdN(P / 7.0 + 3.1) * 0.4;
            float lc = mod(abs(o), 4.0) - 2.0, wp = rdBox(abs(lc), 0.85, 0.32, max(wo, 0.05)) * step(abs(o), ${f3(cH - 0.6)});
            ${RD2 ? `// road-1 rd2: low-contrast terms on the flat albedo (+ photo colour at reduced contrast, loop 2)${rd2DetailGLSL(asph)}${RD5 ? '' : `
            diffuseColor.rgb *= 1.0 + ${f3(RD2.macro)} * (2.0 * mac - 1.0);`}
            diffuseColor.rgb *= 1.0 - 0.05 * wp * (0.6 + 0.4 * rdN(P / 3.0));
            diffuseColor.rgb *= 1.0 - 0.035 * rdBox(lc, 0.0, 0.35, max(wo, 0.05)) * rdN(vec2(s / 2.0, o));
            vRdWp = wp;${RD5 ? rd5SurfaceGLSL(R5T.info) : rd2AggGLSL('P', 'max(wo, ws)')}` : `diffuseColor.rgb *= 0.93 + 0.14 * mac;
            diffuseColor.rgb *= 1.0 - 0.07 * wp * (0.6 + 0.4 * rdN(P / 3.0));
            diffuseColor.rgb *= 1.0 - 0.05 * rdBox(lc, 0.0, 0.35, max(wo, 0.05)) * rdN(vec2(s / 2.0, o));   // oil drip strip mid-lane
            // aggregate speckle, faded once a 4 cm grain is sub-pixel
            float fa = 1.0 - smoothstep(0.02, 0.08, max(wo, ws));
            diffuseColor.rgb *= mix(1.0, 0.86 + 0.28 * rdH(floor(P * 25.0)), fa * 0.6);`}${RD3 ? rd3SurfaceGLSL(cH) + rd3MarksGLSL({ cH, TL, ZB, MK }) : `
            // markings (white / yellow coverage)
            float wht = 0.0, yel = 0.0;
            wht = max(wht, rdBox(o, ${f3(cH - 0.4)}, 0.10, wo));
            wht = max(wht, rdBox(o, -${f3(cH - 0.4)}, 0.10, wo));
            float dsh = rdDash(s, 6.0, 15.0, ws);
            for (int k = 0; k < 4; k++) { float c = k == 0 ? -8.0 : k == 1 ? -4.0 : k == 2 ? 4.0 : 8.0; wht = max(wht, rdBox(o, c, 0.075, wo) * dsh); }
            yel = max(rdBox(o, -0.15, 0.075, wo), rdBox(o, 0.15, 0.075, wo));
            // transverse lines (E half, o < 0)
            float eh = rdBox(o, -${f3((cH - 0.6 + 0.4) / 2)}, ${f3((cH - 0.6 - 0.4) / 2)}, wo);
            ${TL.map(t => `wht = max(wht, rdBox(s, ${f3(t)}, 0.225, ws) * eh);`).join('\n            ')}
            // zebras: band centre s(o) from the traced endpoints, bars along the road
            float cw_ = rdBox(o, 0.0, ${f3(cH - 0.6)}, wo);
            ${ZB.map(([sw, ow, se, oe]) => `{ float sc = ${f3(sw)} + (o - ${f3(ow)}) * ${f3((se - sw) / (oe - ow))}; float bar = rdDash(o + 50.0, 0.45, 1.05, wo);
              float band = rdBox(s, sc, 2.5, ws); wht = max(wht * (1.0 - band), band * bar * cw_); yel *= 1.0 - band; }`).join('\n            ')}
            // M1 pictogram marks (arrows, diamonds)
            ${MK.length ? `{ float wm = max(wo, ws);
            ${marksPlaceGLSL(MK)} }` : ''}
            // wear: blotchy loss of paint, stronger in the wheel paths and on the old centre line; fades to mean coverage far out
            float wn = rdN(P * 2.7) * 0.55 + rdN(P * 9.0 + 5.3) * 0.3 + rdN(P * 31.0) * 0.15;
            float wearF = 1.0 - smoothstep(0.04, 0.25, max(wo, ws));
            float keepW = mix(0.82, smoothstep(0.18 + 0.25 * wp, 0.5 + 0.25 * wp, wn), wearF);
            float keepY = mix(0.74, smoothstep(0.3, 0.62, wn), wearF);
            keepW = mix(1.0, keepW, uDetW); keepY = mix(1.0, keepY, uDetW);
            diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.80, 0.80, 0.77), wht * keepW * 0.92);
            diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.70, 0.52, 0.16), yel * keepY * 0.9);
            vRdPaint = max(wht * keepW, yel * keepY);`}
          }`)
          .replace('#include <common>', '#include <common>\nfloat vRdPaint = 0.0;' + (RD2 ? '\nfloat vRdWp = 0.0; ' + rd2HeadGLSL : '') + (RD3 ? '\n' + rd3HeadGLSL : ''))
          .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n' + (RD2
            ? `roughnessFactor = sqrt(roughnessFactor * roughnessFactor + vRdVar) - ${f3(RD2.polish)} * vRdWp;   // road-1: faded aggregate slope variance → roughness; polished wheel paths\n` : '')
            + (RD5 ? rd5RoughGLSL : '') + (RD3 ? rd3RoughGLSL() : 'roughnessFactor = mix(roughnessFactor, 0.62, vRdPaint);'))
          .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>' + (RD2 ? '\n' + rd2NormalGLSL : '') + (RD3 ? '\n' + rd3NormalGLSL : ''));
      };
      asph.customProgramCacheKey = () => 'sl-road-det' + (MK.length ? '-mk' : '') + (RD2 ? '-rd2' : '') + (RD3 ? '-rd3' : '') + (RD5 ? '-rd5' + RD5.tier : '');
    }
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
    if (RD3 && DET) rm.onBeforeRender = () => { RD3U.uRdWet.value = rd3Wetness(); };   // road-2: wet only under rain
    const b0 = cH, b1 = cH + S.belt, w1 = b1 + S.walk, c1 = half;   // 12, 18, 22, 25
    const kerbMat = new THREE.MeshStandardMaterial({ color: M1.kerb.color, roughness: M1.kerb.roughness });   // M1 kerb
    if (Q.get('kerbd') !== '0') worldDetail(kerbMat, 'stone');   // r11: granite kerb speckle + 1 m joints (?kerbd=0 off)
    // r8: Poly Haven leafy_grass (CC0) on the belts and verge, tinted to the r7 olive (?grasst=0 → r7 flat colour)
    const grassMat = Q.get('grasst') === '0' ? new THREE.MeshStandardMaterial({ color: 0x55652f, roughness: 0.95 })
      : new THREE.MeshStandardMaterial({ map: tx('grass_col.jpg', true, 1.6), normalMap: tx('grass_nor.jpg', false, 1.6), color: 0x92c58e, roughness: 0.95 });
    grassMat.userData.veg = 'grass';   // veg-grade-1: ?vgr foliage grade
    const walkMat = Q.get('walkp') === '0' ? pbr('pavement_04', 3, { color: 0xd8d3ca })
      : (() => { const P = paverTexture(+(Q.get('walkt') || 95)); const m = new THREE.MeshStandardMaterial({ ...P, color: 0xffffff, roughness: 0.88 }); m.normalScale.set(0.7, 0.7); return m; })();
    const crestMat = new THREE.MeshStandardMaterial({ color: 0xd9d6cf, roughness: 0.85 });
    const ripMat = new THREE.MeshStandardMaterial({ map: tx('rip_col.jpg', true, 3), normalMap: tx('rip_nor.jpg', false, 3), color: 0xb0a89c, roughness: 0.95, side: THREE.DoubleSide });
    const wallMat = SLV1
      ? new THREE.MeshStandardMaterial({ color: 0xb6b2a8, roughness: 0.92, side: THREE.DoubleSide })
      : new THREE.MeshStandardMaterial({ color: 0xe6e4de, roughness: 0.7, side: THREE.DoubleSide });
    const EYER = Q.get('eyer') !== '0'; if (EYER) { worldDetail(wallMat, 'wall', meta.water_level); worldDetail(crestMat, 'wall', meta.water_level); }   // r9 eye-level detail
    const SWL = meta.water_level - +(Q.get('wstep') ?? 0.3) + +(Q.get('swl') ?? 0);   // det-water-1 R1: open lake beside the causeway at WL − WS 【估】, ?swl= offset
    if (WAT2) { shoreWet(wallMat, SWL, 0.35, season === 'summer' ? 0.2 : 0.7); shoreWet(ripMat, SWL, 0.5, season === 'summer' ? 0.1 : 0.4); }
    if (SLV1) {
      const prevCW = wallMat.onBeforeCompile, prevKeyCW = wallMat.customProgramCacheKey?.bind(wallMat);
      wallMat.onBeforeCompile = (sh, r) => {
        prevCW && prevCW.call(wallMat, sh, r);
        sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vCwWlP;')
          .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvCwWlP = (modelMatrix * vec4(transformed, 1.0)).xyz;');
        sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vCwWlP;')
          .replace('#include <color_fragment>', `#include <color_fragment>
          {
            float cwH = vCwWlP.y - (${WL.toFixed(3)});
            float cwWet = 1.0 - smoothstep(0.35, 1.10, cwH);
            float cwDamp = mix(1.0, 0.68, cwWet * step(-0.5, cwH));
            float cwFw = max(length(fwidth(vCwWlP.xz)), 1e-4);
            float cwJ = abs(fract((vCwWlP.x + vCwWlP.z) / 2.0) - 0.5);
            float cwSeam = 1.0 - 0.22 * (1.0 - smoothstep(0.0, 0.009 + cwFw * 0.5, 0.5 - cwJ)) * (1.0 - smoothstep(0.06, 0.22, cwFw));
            diffuseColor.rgb *= cwDamp * cwSeam;
          }`);
      };
      wallMat.customProgramCacheKey = () => (prevKeyCW ? prevKeyCW() : 'cw') + '-slv1r2';
    }
    const add = (geos, mat, cast = false) => { const m = new THREE.Mesh(mergeGeometries(geos), mat); m.receiveShadow = true; m.castShadow = cast; m.name = 'sl-cw'; root.add(m); return m; };
    // kerbs (0.2 m up) and belts / walks on both sides (o>0 = west)
    const KH = 0.2, BH = 0.25;
    add(ribbon(cl, cy, [[b0, 0, b0, KH], [-b0, KH, -b0, 0], [b0, KH, b0 + 0.3, KH], [-b0 - 0.3, KH, -b0, KH], [w1, KH, w1, BH + 0.1], [-w1, BH + 0.1, -w1, KH]]), kerbMat);
    add(ribbon(cl, cy, [[b0 + 0.3, KH, b1, BH], [-b1, BH, -b0 - 0.3, KH]]), grassMat);
    add(ribbon(cl, cy, [[b1, KH, w1, KH], [-w1, KH, -b1, KH]], { vScale: 1 }), walkMat);
    // r6: sides swapped to match the reference stills (junction still looks NW: the 观景台 side = west has the pale walk and
    // a white wall at the water, the east side a dark rock revetment with a green verge and trees) — r1–r5 had them mirrored
    add(ribbon(cl, cy, [[w1, BH + 0.1, c1, BH + 0.1]]), crestMat);
    add(ribbon(cl, cy, [[-c1, BH + 0.1, -w1, BH + 0.1]]), grassMat);
    const drop = meta.water_level - 1.2;
    // east: dark rock riprap 1:1.5 down to the bed 【估】; west: vertical white retaining wall + 0.9 m parapet, open where the
    // 观景台 joins the walk
    ripMat.color.set(+('0x' + (Q.get('ripc') || '33302b')));   // r11 darker wet rock (runs r1/r2: causeway p1 49.5 → 44.5, FLIP =; r8 4a453f, r7 6f675c, ?ripc=)
    const rip = ribbon(cl, cy.map(y => y), [[-c1 - 1.5 * 5, BH + 0.1 - 5, -c1, BH + 0.1]]);
    add(rip, ripMat);
    // city-4 (?bank=0 off): east bank land cover from Sentinel-2 (data/saltlake/bank.json, per centre-line station: NDVI and
    // linear albedo 26–38 m east of the centre line, 2024-05 / 2024-08 median). 96 % of the stations are vegetated (NDVI 0.32–0.61)
    // where we drew bare riprap: a lumpy shrub canopy 0.5–1.5 m over the slope from the crest down to the water line, vertex
    // colour = the S2 albedo, darkened in the hollows between clumps (self-shade); stations with NDVI < 0.25 keep the bare rock.
    if (Q.get('bank') !== '0') {
      const BK = await fetchJSONCached(B + 'bank.json', { allowNull: true });
      if (BK && BK.ndvi.length === cl.length) {
        const NJ = 7, v = [], col = [], idx = [], N = cl.length, hash = (a, b) => { const x = Math.sin(a * 12.9898 + b * 78.233) * 43758.5453; return x - Math.floor(x); };
        const gain = +(Q.get('bankg') || 0.55), top = BH + 0.1;   // canopy gain: S2 10 m albedo is the sunlit-top mean; inside a shrub canopy most of the visible leaf area is self-shaded 【估】 (bank1 run at 1.0 read light grey-green, p1 43 → 54)
        for (let i = 0; i < N; i++) {
          const a = cl[Math.max(i - 1, 0)], b = cl[Math.min(i + 1, N - 1)], L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, rx = -(b[1] - a[1]) / L, rz = (b[0] - a[0]) / L;
          const hgt = Math.max(0.5, cy[i] + top - meta.water_level - 0.15), cov = THREE.MathUtils.smoothstep(BK.ndvi[i], 0.22, 0.32), al = BK.alb[i];
          for (let j = 0; j <= NJ; j++) {
            const t = j / NJ, o = -c1 + 0.4 - t * 1.5 * hgt, ys = cy[i] + top - (0.4 / 1.5) - t * hgt;   // slope surface (1:1.5)
            const bump = (j === 0 || j === NJ) ? 0.15 : 0.5 + 1.0 * hash(i * 0.37 | 0, j) * (0.6 + 0.4 * hash(i, j + 9));
            const y = ys + (cov > 0 ? bump * cov : -0.3);
            v.push(cl[i][0] + rx * o, y, cl[i][1] + rz * o);
            const sh = 0.3 + 0.7 * Math.min(1, bump / 1.3);   // hollows darker
            col.push(al[0] * sh * gain, al[1] * sh * gain, al[2] * sh * gain);
          }
          if (i) for (let j = 0; j < NJ; j++) { const k0 = (i - 1) * (NJ + 1) + j, k1 = i * (NJ + 1) + j;
            if (BK.ndvi[i] < 0.22 && BK.ndvi[i - 1] < 0.22) continue; idx.push(k0, k1, k0 + 1, k0 + 1, k1, k1 + 1); }
        }
        const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
        g.setIndex(idx); g.computeVertexNormals(); if (g.attributes.normal.getY(0) < 0) { for (let k = 0; k < idx.length; k += 3) { const t = idx[k + 1]; idx[k + 1] = idx[k + 2]; idx[k + 2] = t; } g.setIndex(idx); g.computeVertexNormals(); }
        const bankMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, side: THREE.DoubleSide }); bankMat.userData.veg = 'bank';
        if (EYER) worldDetail(bankMat, 'hedge');
        const bm = new THREE.Mesh(g, bankMat); bm.castShadow = bm.receiveShadow = true; bm.name = 'sl-cw'; root.add(bm);
      }
    }
    // r14 (darks as content, ?shrub=1 on, default off): the causeway still's darkest 3 % (sRGB ≈ 21/40/34, p1 33) sit on the east bank —
    // dense low shrubs over the upper revetment, in self-shade; ours was lit grey rock (51/54/52, p1 44). A 0.5–0.6 m shrub
    // mat on the upper 2.4 m of the 1:1.5 riprap slope, privet leaf-clump shading with dark gaps (worldDetail 'hedge'),
    // casting onto the rock below. Colour 【估】 from the reference's dark-bank tone (colour only, no pixels).
    if (Q.get('shrub') === '1') {   // r14 runs c1/c3: raised p1 (44 → 51–54; our darkest 1 % are the carriageway/kerb shadows, not the bank) → off by default
      const shrubMat = new THREE.MeshStandardMaterial({ color: +('0x' + (Q.get('shrubc') || '3b5a34')), roughness: 0.95, side: THREE.DoubleSide }); shrubMat.userData.veg = 'bank';
      if (EYER) worldDetail(shrubMat, 'hedge');
      add(ribbon(cl, cy, [[-c1 - 1.5 * 2.4, BH + 0.1 - 2.4 + 0.5, -c1 - 1.5 * 1.2, BH + 0.1 - 1.2 + 0.75], [-c1 - 1.5 * 1.2, BH + 0.1 - 1.2 + 0.75, -c1, BH + 0.1 + 0.6]]), shrubMat, true); }
    { const P0 = feats.platform.edge, runs = []; let cur = null;
      cl.forEach((p, i) => { const far_ = Math.hypot(p[0] - P0[0], p[1] - P0[1]) > feats.platform.r + 4;
        if (far_) { if (!cur) runs.push(cur = { p: [], y: [] }); cur.p.push(p); cur.y.push(cy[i]); } else cur = null; });
      const geos = []; for (const r of runs) if (r.p.length > 1)
        geos.push(...ribbon(r.p, r.y, wallProfile({ o: c1, base: drop - cy[0], top: BH + 0.1, t: 0.25, h: 0.9 })));   // module-m3: kit wall profile (= r6 white wall + 0.9 m parapet)
      if (geos.length) add(geos, wallMat); }
    // lamps (both carriageway edges, ≈36 m 【估】) — instanced pole + arm + head
    const st = cw.lamps, N = st.length * 2;
    const at = (s) => { let acc = 0; for (let i = 1; i < cl.length; i++) { const L = Math.hypot(cl[i][0] - cl[i - 1][0], cl[i][1] - cl[i - 1][1]);
      if (acc + L >= s) { const t = (s - acc) / L; return [cl[i - 1][0] + (cl[i][0] - cl[i - 1][0]) * t, cy[i - 1] + (cy[i] - cy[i - 1]) * t, cl[i - 1][1] + (cl[i][1] - cl[i - 1][1]) * t, (cl[i][0] - cl[i - 1][0]) / L, (cl[i][1] - cl[i - 1][1]) / L]; } acc += L; }
      const k = cl.length - 1; return [cl[k][0], cy[k], cl[k][1], 0, 1]; };
    const M = new THREE.Matrix4(), q = new THREE.Quaternion(), sc = new THREE.Vector3(1, 1, 1);
    if (M3) {   // module-m3: 宫灯 masts from the furniture kit (photos: dark square mast, long upper arm over the carriageway with a
      // drum lantern, lower arm to the walk with a second one; both belts, same stations / offset as before). ?m3lamp=cobra =
      // detail-1's cobra-head light through the same kit. Junction signal poles where OSM has traffic_signals (3 nodes at
      // st 1019–1039 on the 观景台 / 七彩 junction): northbound stop line (east kerb, st 1058), southbound (west kerb, st 1009),
      // westbound 七彩 road (north kerb, 8 m east of its start). Pole positions / arm lengths 【估】.
      const kit = registerSigns(new FurnKit({ name: 'sl-m3' })), F = polyFrame(cl, cy), lamp = kit.item(Q.get('m3lamp') === 'cobra' ? 'cobra' : 'lantern');
      // r4: champagne median railing on the double yellow line (?m3med=0 off). Evidence: 豆包 盐湖大道/06 + D2_road/06–08 (winter, eye level:
      // gold picket railing between the carriageways), 屿境 junction still 2025 (gold band ending at the stop lines) and the 2026-08 drone
      // still (a ≈ 1 m gold band with a periodic texture where a painted double yellow would be 0.45 m = the railing seen from 44 m).
      // Broken across the 观景台 junction (stop lines ≈ 5 m outside the zebras at st ≈ 1011 / 1056 【估】). Same item as the city median.
      if (Q.get('m3med') !== '0') kit.run(kit.item('median'), F, { o: 0, dy: 0.0, s0: 2, s1: F.len - 2, sp: 2.5, skip: [[1004, 1063]] });
      for (const s of st) for (const side of [1, -1]) { const [x, y, z, tx_, tz_] = F.at(s), rx = -tz_, rz = tx_, o = side * (b0 + 0.9);
        kit.add(lamp, x + rx * o, y + KH, z + rz * o, Math.atan2(rz * side, -rx * side)); }
      if (Q.get('m3sig') !== '0') { const sig = kit.item('signal');
        for (const [s, side, arm] of [[1058, -1, 1], [1009, 1, 1]]) { const [x, y, z, tx_, tz_] = F.at(s), rx = -tz_, rz = tx_, o = side * (b0 + 0.6);
          kit.add(sig, x + rx * o, y + KH, z + rz * o, Math.atan2(rz * side, -rx * side) + 0 * arm); }
        const D = feats.dykeroad, a0 = D.p[0], a1 = D.p[1], L = Math.hypot(a1[0] - a0[0], a1[1] - a0[1]), tx_ = (a1[0] - a0[0]) / L, tz_ = (a1[1] - a0[1]) / L;
        const nx = tz_, nz = -tx_, x = a0[0] + tx_ * 8 + nx * 25, z = a0[1] + tz_ * 8 + nz * 25;   // north kerb of the westbound carriageway (sec 14.5–24.5 m north)
        kit.add(sig, x, D.y + 0.15, z, Math.atan2(-nz, nx)); }   // arm (−x) points south over the lanes
      if (Q.get('m3board') === '1' || Q.get('lookdev') === 'furnkit') {   // lookdev board (opt-in, NOT placed in the world): the kit items with no
        // photo evidence on the causeway, in a row on the west walk (st 1250–1300) for the close-up lookdev_furnkit camera — city median
        // railing, W-beam guardrail, GB 5768 signs (warning / speed / mandatory / prohibitory / small guide on single posts, F-type guide),
        // railing bay, 小区 fence, bollards, cobra light
        const wo = b1 + 3.2, tN = (s) => { const [, , , tx_, tz_] = F.at(s); return Math.atan2(tz_, -tx_); };   // face (−x) toward +station (the camera)
        kit.run(kit.item('median'), F, { o: wo, dy: KH, s0: 1290, s1: 1297.5, sp: 2.5 }); kit.run(kit.item('wbeam'), F, { o: wo, dy: KH, s0: 1280, s1: 1288, sp: 4 });
        kit.run(kit.item('rail'), F, { o: wo, dy: KH, s0: 1236, s1: 1242, sp: 2 }); kit.run(kit.item('fence'), F, { o: wo, dy: KH, s0: 1226, s1: 1235, sp: 3 });
        for (const [it, s, o] of [[['signpost', { kind: 'warn' }], 1277], [['signpost', { kind: 'speed' }], 1274], [['signpost', { kind: 'mand' }], 1271], [['signpost', { kind: 'prohib' }], 1268],
          [['signpost', { kind: 'guide' }], 1264], [['bollard'], 1246], [['bollard'], 1244.5], [['cobra'], 1222]]) { const [x, y, z, tx_, tz_] = F.at(s), rx = -tz_, rz = tx_;
          kit.add(kit.item(...it, ...[]), x + rx * wo, y + KH, z + rz * wo, tN(s)); }
        { const s = 1255, [x, y, z, tx_, tz_] = F.at(s), rx = -tz_, rz = tx_; kit.add(kit.item('signF', { kind: 'guideG' }), x + rx * (b1 + 3.6), y + KH, z + rz * (b1 + 3.6), Math.atan2(-tx_, -tz_)); } }
      const ks = kit.build(root); root.userData.m3 = ks; window.__m3Stats = ks;
      const tickN = () => { const L = ctx.lighting; kit.night(L?.su?.sunPosition?.value); requestAnimationFrame(tickN); }; tickN();
    } else {
    let poleG = new THREE.CylinderGeometry(0.09, 0.14, 11, 8); poleG.translate(0, 5.5, 0);
    let armG = new THREE.BoxGeometry(2.4, 0.08, 0.08); armG.translate(-1.2, 10.8, 0);
    let headG = new THREE.BoxGeometry(0.8, 0.14, 0.35); headG.translate(-2.3, 10.72, 0);
    if (DET) {   // detail-1: octagonal tapered pole on a base flange + anchor-bolt plinth, swept arm rising to the head, cobra-head
      // luminaire (domed shell, flat lens). Same 3 instanced draws. Dimensions 【估】 (generic CN 11 m single-arm road light).
      const pole = new THREE.LatheGeometry([[0, 0], [0.30, 0], [0.30, 0.03], [0.17, 0.05], [0.155, 0.35], [0.14, 0.4], [0.075, 10.65], [0, 10.7]].map(([r, y]) => new THREE.Vector2(r, y)), 8);
      const plinth = new THREE.CylinderGeometry(0.42, 0.45, 0.12, 12); plinth.translate(0, -0.04, 0);
      const doorG = new THREE.BoxGeometry(0.02, 0.4, 0.12); doorG.translate(0.155, 1.0, 0);   // service hatch
      poleG = mergeGeometries([pole, plinth, doorG].map(g => g.index ? g.toNonIndexed() : g)); poleG.computeVertexNormals();
      const cur = new THREE.CubicBezierCurve3(new THREE.Vector3(0, 10.1, 0), new THREE.Vector3(0, 10.75, 0), new THREE.Vector3(-0.7, 10.95, 0), new THREE.Vector3(-2.15, 11.0, 0));
      armG = new THREE.TubeGeometry(cur, 16, 0.045, 6, false);
      const shell = new THREE.SphereGeometry(1, 14, 6, 0, Math.PI * 2, 0, Math.PI / 2); shell.scale(0.42, 0.13, 0.19);
      const lens = new THREE.CircleGeometry(1, 14); lens.rotateX(Math.PI / 2); lens.scale(0.38, 1, 0.16); lens.translate(0, 0.005, 0);
      headG = mergeGeometries([shell, lens].map(g => g.index ? g.toNonIndexed() : g)); headG.rotateZ(0.05); headG.translate(-2.45, 10.96, 0);
    }
    const poleMat = new THREE.MeshStandardMaterial({ color: 0xb9bcbf, roughness: 0.45, metalness: 0.6 });
    const headMat = new THREE.MeshStandardMaterial({ color: 0x8e9296, roughness: 0.4, metalness: 0.5, emissive: 0xffe2b0, emissiveIntensity: 0 });
    const im = [new THREE.InstancedMesh(poleG, poleMat, N), new THREE.InstancedMesh(armG, poleMat, N), new THREE.InstancedMesh(headG, headMat, N)];
    let k = 0;
    for (const s of st) for (const side of [1, -1]) {
      const [x, y, z, tx_, tz_] = at(s), rx = -tz_, rz = tx_, o = side * (b0 + 0.9);
      const ang = Math.atan2(-rz * side, -rx * side);   // arm points toward the road
      q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.atan2(rz * side, -rx * side) );
      M.compose(new THREE.Vector3(x + rx * o, y + KH, z + rz * o), q, sc);
      for (const m of im) m.setMatrixAt(k, M); k++; void ang;
    }
    for (const m of im) { m.castShadow = true; m.receiveShadow = true; m.name = 'sl-lamps'; root.add(m); }
    }
    // trees: 4 rows (2 per green belt) every 7 m 【估】, two species-ish shapes
    const rows = [b0 + 1.6, b1 - 1.6, -b0 - 1.6, -b1 + 1.6], trees = [];
    let rs = 9; const rnd = () => ((rs = (rs * 16807) % 2147483647) / 2147483647);
    // r4: denser rows (offline reference: an almost closed canopy along the road) → 5 m (?treesp=, r3 7 m)
    const TSP = +(Q.get('treesp') || 5);
    for (const o of rows) for (let s = 4 + (o > 0 ? 0 : TSP / 2); s < cw.length - 3; s += TSP) trees.push([o, s + (rnd() - 0.5) * 1.2, 0.8 + rnd() * 0.45]);
    let trunkG = new THREE.CylinderGeometry(0.09, 0.15, 2.6, 7); trunkG.translate(0, 1.3, 0);   // r7: slimmer, tapered (r6 0.12/0.18 read as posts)
    const TK = DET2 ? treeTrunk(M2.trunk) : null; if (TK) trunkG = TK.geo;   // detail-2: tapered, flared, bowed stem + 4 limbs × 3 twigs
    // r6: foliage cards instead of the faceted icosahedron crown (read as low-poly at every distance): ~26 alpha-tested
    // quads scattered through the crown ellipsoid with spherical normals (soft canopy shading, light through the gaps), one
    // procedural leaf-cluster texture (own code; luminance only, the per-instance colour sets the hue). ?leaf=0 → r5 crowns.
    const LEAF = Q.get('leaf') !== '0';
    let crownG, leafTex = null;
    if (LEAF) {
      crownG = TK ? leafCrownLobed(TK.tips) : leafCrown(1.9, 2.1, 64, 3.9); leafTex = leafTexture();   // detail-2: cards on the branch tips
    } else {
      crownG = new THREE.IcosahedronGeometry(1.9, 2); crownG.scale(1, 1.1, 1); crownG.translate(0, 3.9, 0);
      { const p = crownG.attributes.position; for (let i = 0; i < p.count; i++) { const f = 1 + 0.16 * Math.sin(p.getX(i) * 3.1 + p.getZ(i) * 2.3) * Math.cos(p.getY(i) * 2.7) + 0.09 * Math.sin(p.getX(i) * 7.3 - p.getY(i) * 6.1 + p.getZ(i) * 5.7); p.setXYZ(i, p.getX(i) * f, p.getY(i), p.getZ(i) * f); } crownG.computeVertexNormals(); }
    }
    const trunkMat = new THREE.MeshStandardMaterial({ color: DET2 ? M2.bark.color : 0x5b4a3b, roughness: 0.9 });   // detail-2: grey-brown bark (summer street trees), was dark brown
    if (DET2) barkDetail(trunkMat, M2.bark);
    // r7 (?leaf=1 → r6 cards): per-leaf normal map, per-card occlusion/tint (vertex colour × instance colour), alpha-to-coverage
    // on the MSAA main target (soft leaf edges instead of pixel stairs), wind sway, sun transmission through back-lit leaves
    const LEAF7 = LEAF && Q.get('leaf') !== '1';
    const _isShotSL = !!Q.get('shot');
    const crownMat = LEAF ? new THREE.MeshStandardMaterial({ map: leafTex, alphaTest: _isShotSL ? 0.5 : 0.58, side: THREE.DoubleSide, roughness: 0.85,
        ...(LEAF7 ? { normalMap: leafTex.userData.normal, normalScale: new THREE.Vector2(0.9, 0.9), vertexColors: true, alphaToCoverage: _isShotSL } : {}) })
      : new THREE.MeshStandardMaterial({ color: 0x4f6a2e, roughness: 0.9 });   // r1b: smooth lumpy crowns (flat-shaded d1 read as low-poly at eye level)
    // r3: leaf canopies scatter sky light through: add a fraction of the zenith irradiance to every crown normal, so the
    // undersides seen from below are dim green, not black (?crownfill=, 0 = r2)
    crownMat.onBeforeCompile = (sh) => { sh.uniforms.uFill = { value: +(Q.get('crownfill') ?? 1.0) };
      if (LEAF7) { sh.uniforms.uTime = U.uTime; sh.uniforms.uTrans = { value: +(Q.get('leaftr') ?? 0.35) };
        sh.vertexShader = 'uniform float uTime;\n' + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
        { vec2 ph = vec2(0.0);
          #ifdef USE_INSTANCING
          ph = instanceMatrix[3].xz;
          #endif
          float hgt = max(transformed.y - 2.4, 0.0);
          transformed.xz += vec2(sin(uTime * 1.7 + ph.x * 0.31 + transformed.y), cos(uTime * 1.3 + ph.y * 0.27 + transformed.x)) * ${TREESWAY ? '0.0' : '0.035'} * hgt; }`);   // cloud-1: wall-clock flutter → windSway (?treesway=0 = before)
        sh.fragmentShader = 'uniform float uTrans;\n' + sh.fragmentShader.replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
        #if NUM_DIR_LIGHTS > 0
        { vec3 Vv = normalize(vViewPosition); float bk = pow(max(dot(Vv, -directionalLights[0].direction), 0.0), 3.0) * 0.7 + 0.3 * max(dot(-normal, directionalLights[0].direction), 0.0);
          reflectedLight.directDiffuse += uTrans * bk * directionalLights[0].color * diffuseColor.rgb * vec3(0.9, 1.05, 0.55); }
        #endif
        // the spherical crown normal faces away from the eye on far-side cards → dotNV 0 → Fresnel 1: blue-grey sky 'shards'
        // over the walk (r6 eye shot) — leaves are a matte, diffuse-dominated surface, keep 15 % of the specular
        reflectedLight.directSpecular *= 0.15; reflectedLight.indirectSpecular *= 0.15;`); }
      // r6 leaf cards: keep the crown's spherical normal on both card faces (no back-face flip → no dark cards)
      if (LEAF) sh.fragmentShader = sh.fragmentShader.replace('#include <normal_fragment_begin>', THREE.ShaderChunk.normal_fragment_begin.replace('normal *= faceDirection;', ''));
      sh.fragmentShader = 'uniform float uFill;\n' + sh.fragmentShader.replace('#include <lights_fragment_maps>', '#include <lights_fragment_maps>\n#if defined( USE_ENVMAP ) && defined( STANDARD )\n iblIrradiance += uFill * getIBLIrradiance( normalize( ( viewMatrix * vec4( 0.0, 1.0, 0.0, 0.0 ) ).xyz ) );\n#endif'); };
    crownMat.userData.hooks = ['slcrown']; crownMat.userData.veg = 'crown';
    const ti = new THREE.InstancedMesh(trunkG, trunkMat, trees.length), ci = new THREE.InstancedMesh(crownG, crownMat, trees.length);
    const col = new THREE.Color();
    trees.forEach(([o, s, f], i) => { const [x, y, z, tx_, tz_] = at(Math.max(0, s)); const rx = -tz_, rz = tx_;
      q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), rnd() * 6.28); M.compose(new THREE.Vector3(x + rx * o, y + BH, z + rz * o), q, new THREE.Vector3(f, f, f));
      ti.setMatrixAt(i, M); ci.setMatrixAt(i, M); ci.setColorAt(i, LEAF7 ? col.setHSL(0.24 + rnd() * 0.07, 0.42 + rnd() * 0.2, 0.15 + rnd() * 0.07) : col.setHSL(0.2 + rnd() * 0.06, 0.38 + rnd() * 0.15, 0.2 + rnd() * 0.07)); });
    for (const m of [ti, ci]) { m.castShadow = true; m.receiveShadow = true; m.name = 'sl-trees'; root.add(m); }
    if (vflag('slimp')) {   // veg-integrate: default on with ?veg2 (?slimp=0 off)   // veg-kit-1: trees beyond FT_NEAR m become a 6-tri impostor baked from this very tree; near ones stay real
      const allM = ti.instanceMatrix.array.slice(), allC = ci.instanceColor ? ci.instanceColor.array.slice() : null;
      ditherNear(trunkMat, 'slt'); ditherNear(crownMat, 'slc');
      crownG.computeBoundingBox(); trunkG.computeBoundingBox(); const box = crownG.boundingBox.clone().union(trunkG.boundingBox);
      const I = bakeImpostor({ trunk: trunkG, crown: crownG, crownMap: leafTex, barkColor: trunkMat.color, tint: null, box, crownCentre: crownG.boundingBox.getCenter(new THREE.Vector3()) });
      const fm = ditherFar(I.mat.clone(), 'slf'); fm.map = I.tex;
      const fi = new THREE.InstancedMesh(I.geo, fm, trees.length); fi.instanceMatrix.array.set(allM); if (allC) { fi.instanceColor = new THREE.InstancedBufferAttribute(allC.slice(), 3); }
      fi.castShadow = true; fi.receiveShadow = true; fi.name = 'sl-trees-far'; fi.userData.noAO = true; fi.computeBoundingSphere(); root.add(fi);
      attachPool([ti, ci], allM, allC, ctx.camera); root.userData.slimp = { trees: trees.length, atlasBytes: I.bytes, near: FT_NEAR };
    }
    treeKit = { trunkG, crownG, trunkMat, crownMat };
    // r8 · walkers on both causeway walks (target stills: a few strollers / cyclists along the walk; the r7 eye shot had an
    // empty 1.6 km walk). Same instanced figures as the 观景台 visitors (no extra draws), ≈1 per 40 m per side 【估】 (?walkers=)
    { const NW = +(Q.get('walkers') ?? 80); let ws = 5; const wr = () => ((ws = (ws * 16807) % 2147483647) / 2147483647);
      for (let i = 0; i < NW; i++) { const side = wr() < 0.5 ? 1 : -1, o = side * (b1 + 0.6 + wr() * (S.walk - 1.2)), s2 = 10 + wr() * (cw.length - 20);
        const [x, y, z, tx_, tz_] = at(s2); walkPts.push([x - tz_ * o, z + tx_ * o, y + KH]); } }
    // r8 · canopy sky occlusion: a soft dark disc under every crown (a ~4 m canopy hides most of the sky dome from the grass
    // and walk under it; the CSM sun shadow alone leaves that ground lit by the full sky ambient → pale shade). One instanced
    // draw, radial alpha, ?tao= opacity (0 off) 【估 .5】
    const TAO = +(Q.get('tao') ?? 0.5);
    if (TAO > 0) {
      const ad = new Uint8Array(64 * 64 * 4); for (let y = 0; y < 64; y++) for (let x = 0; x < 64; x++) { const r = Math.hypot(x - 31.5, y - 31.5) / 32, v = r >= 1 ? 0 : Math.pow(1 - r * r, 1.5), i = (y * 64 + x) * 4; ad[i] = ad[i + 1] = ad[i + 2] = Math.round(v * 255); ad[i + 3] = 255; }
      const at3 = new THREE.DataTexture(ad, 64, 64); at3.magFilter = THREE.LinearFilter; at3.minFilter = THREE.LinearMipmapLinearFilter; at3.generateMipmaps = true; at3.needsUpdate = true;
      const dg = new THREE.PlaneGeometry(1, 1); dg.rotateX(-Math.PI / 2);
      const dm = new THREE.MeshBasicMaterial({ color: 0x000000, alphaMap: at3, transparent: true, opacity: TAO, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
      const di = new THREE.InstancedMesh(dg, dm, trees.length);
      trees.forEach(([o, s, f], i) => { const [x, y, z, tx_, tz_] = at(Math.max(0, s)); const rx = -tz_, rz = tx_, d = 5.2 * f;
        M.compose(new THREE.Vector3(x + rx * o, y + BH + 0.03, z + rz * o), q.identity(), new THREE.Vector3(d, 1, d)); di.setMatrixAt(i, M); });
      di.castShadow = di.receiveShadow = false; di.name = 'sl-tao'; di.renderOrder = 1; root.add(di); mirror.hide.push(di);
    }
    // r8 · GTAO prepass: three's GTAOPass draws the scene with one MeshNormalMaterial override, which ignores the leaf
    // alpha → every leaf card is a full opaque quad in the AO depth/normal buffer and the AO composite darkened the sky
    // behind the canopy (the dark translucent 'shards' around the crowns in r6/r7 eye shots). Crowns now draw an alpha-tested
    // normal material of their own in that pass (Material.allowOverride, three r187). ?leafao=0 → r7.
    if (LEAF && Q.get('leafao') !== '0') {
      const nm = new THREE.ShaderMaterial({ uniforms: { map: { value: leafTex } }, side: THREE.DoubleSide,
        vertexShader: `#include <common>
          varying vec2 vUv2; varying vec3 vN;
          void main() { vUv2 = uv;
            #include <beginnormal_vertex>
            #include <defaultnormal_vertex>
            vN = normalize(transformedNormal);
            #include <begin_vertex>
            #include <project_vertex>
          }`,
        fragmentShader: `#include <packing>
          uniform sampler2D map; varying vec2 vUv2; varying vec3 vN;
          void main() { if (texture2D(map, vUv2).a < 0.5) discard; gl_FragColor = vec4(packNormalToRGB(normalize(vN)), 1.0); }` });
      nm.allowOverride = false; crownMat.allowOverride = false;
      const hook = () => { const ao = ctx.lighting && ctx.lighting.gtao; if (!ao) { requestAnimationFrame(hook); return; }
        if (ao.userData_leaf) return; ao.userData_leaf = true; const r0 = ao.render.bind(ao);
        ao.render = (...a) => { const L = []; root.traverse(o => { if (o.material === crownMat) { L.push(o); o.material = nm; } });
          try { r0(...a); } finally { for (const o of L) o.material = crownMat; } }; };
      requestAnimationFrame(hook);
    }

    try {
    // r4 · hedges: a clipped 0.9 m hedge down the middle of each green belt (offline reference) 【估 size】
    // detail-4 (?hb=0 = detail-3): the belt hedge body was a near-black blue-green box (eye-level 盐湖大道 photo: hedge L 25 a* −8 b* +12.8,
    // render L 21–23 a* −10 b* +4) → yellower albedo, sunlit lighter/yellower top face, darker base (interior shade), leaf-clump normals
    const H3 = vflag('hedge3');   // veg-integrate: default on with ?veg2 (?hedge3=0 off)   // det-hedge-3 (default off): leaf-sprig hedge from modules/hedge3.js; the box below becomes its woody core
    const HB = H3 ? null : HEDGEB(), hedgeMat = new THREE.MeshStandardMaterial({ color: HB ? HB.col : 0x3a5224, roughness: 0.95 }); hedgeMat.userData.veg = 'hedge';
    if (EYER && !H3) worldDetail(hedgeMat, 'hedge');
    if (HB && EYER) hedgeBody(hedgeMat, HB);   // needs worldDetail's vWdP / vWdN / wdN
    const hm = (b0 + b1) / 2, HW = H3 ? 0.49 : 0.55, HH = H3 ? 0.85 : 0.9;
    let h3 = null; const H3W = +(Q.get('h3w') || 48);   // veg-integrate: card window ± m (det-hedge-3: 48; ?h3w=30 = planner budget option)
    if (H3) { h3 = hedgeStrip({ height: 0.9, width: 1.1, seg: 6, maxSegs: Math.ceil(H3W / 6) * 2 * 2 + 4 });
      // core: dark wood inside the cards up close, the cards' mean colour past the card window (36–48 m fade)
      hedgeMat.color.copy(h3.userData.coreColor); const fc = h3.userData.farColor;
      hedgeMat.onBeforeCompile = (sh) => { sh.fragmentShader = sh.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(${fc.r.toFixed(4)}, ${fc.g.toFixed(4)}, ${fc.b.toFixed(4)}), smoothstep(${(H3W - 14).toFixed(1)}, ${H3W.toFixed(1)}, length(vViewPosition)));`); };
      hedgeMat.customProgramCacheKey = () => 'hedge3core' + (H3W === 48 ? '' : H3W); }
    const hOffs = [[hm - HW, BH + HH, hm + HW, BH + HH], [-hm - HW, BH + HH, -hm + HW, BH + HH], [hm - HW, BH, hm - HW, BH + HH], [hm + HW, BH + HH, hm + HW, BH],
      [-hm - HW, BH, -hm - HW, BH + HH], [-hm + HW, BH + HH, -hm + HW, BH]], hGeos = ribbon(cl, cy, hOffs, { flipWalls: false });
    if (HB) hGeos.forEach((g, k) => { const [, d0, , d1] = hOffs[k], n = g.attributes.position.count, a = new Float32Array(n);   // aH: 0 at the hedge foot, 1 at the top
      for (let i = 0; i < n; i++) a[i] = ((i % 2 ? d1 : d0) - BH) / HH; g.setAttribute('aH', new THREE.BufferAttribute(a, 1)); });
    add(hGeos, hedgeMat, true).material.side = THREE.DoubleSide;
    if (H3) {   // sliding 6 m-segment window (±48 m of arc around the camera, both belts), rebuilt when the camera moves > 3 m along the arc
      if (Q.get('v2at')) h3.material.alphaTest = +Q.get('v2at');   // veg-integrate: leaf-card alpha test trial (?v2at=0.56–0.58), default unchanged
      cardFade(h3.material, H3W - 12, H3W, false); h3.material.userData.veg = 'card'; h3.castShadow = true; h3.receiveShadow = true; h3.name = 'sl-hedge3'; h3.userData.noAO = true;
      const samp = []; for (let s2 = 0; s2 <= cw.length; s2 += 2) samp.push([s2, at(s2)]);
      const v = new THREE.Vector3(); let lastS = -1e9;
      h3.onBeforeRender = (rnd, sc, cam) => { if (!cam.isPerspectiveCamera) return; v.setFromMatrixPosition(cam.matrixWorld); root.worldToLocal(v);
        let best = 0, bd = 1e18; for (const [s2, p] of samp) { const d = (p[0] - v.x) ** 2 + (p[2] - v.z) ** 2; if (d < bd) { bd = d; best = s2; } }
        if (Math.sqrt(bd) > 140 || Math.abs(best - lastS) < 3) return; lastS = best;
        const segs = [], s0 = Math.max(0, Math.floor((best - H3W) / 6) * 6);
        for (let s2 = s0; s2 < Math.min(cw.length - 6, best + H3W); s2 += 6) { const [x, y, z, tx, tz] = at(s2 + 3), yaw = Math.atan2(-tz, tx);
          for (const o of [hm, -hm]) segs.push([x - tz * o, y + BH, z + tx * o, yaw]); }
        h3.userData.place(segs); };
      root.add(h3); mirror.hide.push(h3);
    }
    // detail-1 · roadside vegetation as alpha cards (插片): grass tufts on both green belts and the east verge, leaf cards
    // breaking the clipped hedges' box outline. Instanced (2 draws), shrunk to nothing past 70–120 m (vertex stage), kept
    // out of the mirror and AO passes. Density / sizes 【估】. ?vcard=0 off.
    if (DET && Q.get('vcard') !== '0') {
      let vs = 77; const vr = () => ((vs = (vs * 16807) % 2147483647) / 2147483647);
      const tq = []; for (let k = 0; k < 3; k++) { const p = new THREE.PlaneGeometry(M2.tuft.w, M2.tuft.ht); p.translate(0, M2.tuft.lift, 0); p.rotateY(k * Math.PI / 3); tq.push(p); }
      const tuftG = mergeGeometries(tq);
      // grass-1 (?gr2=1): coverage-preserving mips (HZD; far tufts no longer thin out in the mips before the fade) + hash thinning over the same 55→95 m fade
      const tuftMap = GR2 && Q.get('gr2mip') !== '0' ? (() => { try { return coverageTexture(tuftTexture(128, 61, true)); } catch (e) { return tuftTexture(); } })() : tuftTexture();
      const tuftMat = cardFade(new THREE.MeshStandardMaterial({ map: tuftMap, alphaTest: 0.5, alphaToCoverage: true, side: THREE.DoubleSide, roughness: 0.95, color: 0xffffff }), M2.tuft.near, M2.tuft.far, true, GR2 && Q.get('gr2thin') !== '0');
      const bands = [[b0 + 0.45, hm - HW - 0.1], [hm + HW + 0.1, b1 - 0.1], [-hm + HW + 0.1, -b0 - 0.45], [-b1 + 0.1, -hm - HW - 0.1], [-c1 + 0.2, -w1 - 0.1]];
      const TD = +(Q.get('tuftd') ?? M2.tuft.density), tufts = [];
      // grass-1: on a mowed lawn the 0.3–0.6 m card tufts read as weed clumps once blades carry the near lawn → lower, narrower edge tufts (?gr2ty= ?gr2txz=)
      const TY = GR2 ? +(Q.get('gr2ty') ?? 0.45) : 1, TXZ = GR2 ? +(Q.get('gr2txz') ?? 0.8) : 1;
      for (const [o0, o1] of bands) { const n = Math.round((o1 - o0) * cw.length * TD); for (let i = 0; i < n; i++) tufts.push([o0 + vr() * (o1 - o0), vr() * cw.length, 0.7 + vr() * 0.7]); }
      const tim = new THREE.InstancedMesh(tuftG, tuftMat, tufts.length), cc3 = new THREE.Color();
      tufts.forEach(([o, s2, f], i) => { const [x, y, z, tx_, tz_] = at(s2), rx = -tz_, rz = tx_, top = Math.abs(o) > c1 - 0.5 ? BH + 0.1 : (BH + KH) / 2;
        q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), vr() * 6.28); M.compose(new THREE.Vector3(x + rx * o, y + top, z + rz * o), q, new THREE.Vector3(f * TXZ, f * (0.8 + vr() * 0.5) * TY, f * TXZ));
        tim.setMatrixAt(i, M); tim.setColorAt(i, DET2 ? tuftColor(cc3, vr, M2.tuft) : cc3.setHSL(0.2 + vr() * 0.06, 0.45 + vr() * 0.15, 0.085 + vr() * 0.05)); });   // r2: L .2–.28 (linear) read pale grey-green over the belt
      // hedge leaf cards: sides (outward-facing, slight tilt) and top (facing up), ≈ 3 per 0.35 m of hedge
      const lt = leafTex || leafTexture(); const hq = new THREE.PlaneGeometry(0.42, 0.42);
      const hedgeCardMat = cardFade(new THREE.MeshStandardMaterial({ map: lt, alphaTest: 0.5, alphaToCoverage: true, side: THREE.DoubleSide, roughness: 0.9, color: DET2 ? M2.hedgeCard.color : 0x3c5426 }), M2.hedgeCard.near, M2.hedgeCard.far, false);   // detail-2: lighter (r2 cards read as near-black clumps)
      tuftMat.userData.veg = 'card'; hedgeCardMat.userData.veg = 'card';
      const hc = []; if (!H3) for (const c of [hm, -hm]) for (let s2 = 0.2; s2 < cw.length; s2 += 0.35) {
        hc.push([c - HW, s2 + vr() * 0.3, 0.1 + vr() * (HH - 0.1), -1]); hc.push([c + HW, s2 + vr() * 0.3, 0.1 + vr() * (HH - 0.1), 1]);
        hc.push([c + (vr() - 0.5) * 2 * HW, s2 + vr() * 0.3, HH, 0]); hc.push([c + (vr() - 0.5) * 2 * HW, s2 + vr() * 0.3, HH, 0]); }
      const him = new THREE.InstancedMesh(hq, hedgeCardMat, hc.length), eu = new THREE.Euler(), Yv = new THREE.Vector3(0, 1, 0);
      hc.forEach(([o, s2, h, side], i) => { const [x, y, z, tx_, tz_] = at(s2), rx = -tz_, rz = tx_, yaw = Math.atan2(rx, rz);
        // r2: cards stand at random angles centred on the face (half pokes out) — r1's flush / flat cards kept the box outline
        eu.set((vr() - 0.5) * 2.4, yaw + (side > 0 ? 0 : side < 0 ? Math.PI : vr() * 6.28) + (vr() - 0.5) * 1.6, vr() * 6.28, 'YXZ');
        q.setFromEuler(eu); const sc2 = 0.75 + vr() * 0.5; M.compose(new THREE.Vector3(x + rx * (o + side * 0.03), y + BH + h, z + rz * (o + side * 0.03)), q, new THREE.Vector3(sc2, sc2, sc2));
        him.setMatrixAt(i, M); him.setColorAt(i, cc3.setHSL(0.24 + vr() * 0.06, 0.3 + vr() * 0.2, DET2 ? M2.hedgeCard.l[0] + vr() * M2.hedgeCard.l[1] : 0.62 + vr() * 0.3)); void Yv; });
      for (const m of [tim, him]) { m.castShadow = false; m.receiveShadow = true; m.frustumCulled = false; m.userData.noAO = true; m.name = 'sl-vcards'; root.add(m); mirror.hide.push(m); }
    }
    // r4 · utility poles: grey concrete poles with two cross-arms in the east belt, ≈50 m apart 【估 spacing】
    // Hidden by default under MAP_FIX so the scenic Salt Lake boulevard keeps its palace lanterns clean (?slpoles=1 restores)
    if (!MAP_FIX || Q.get('slpoles') === '1') { const pg = new THREE.CylinderGeometry(0.13, 0.2, 12, 8); pg.translate(0, 6, 0);
      const a1 = new THREE.BoxGeometry(0.12, 0.12, 2.6); a1.translate(0, 11.4, 0); const a2 = a1.clone(); a2.translate(0, -1.3, 0);
      const insG = new THREE.CylinderGeometry(0.06, 0.06, 0.25, 6); const ins = []; for (const dz of [-1.1, -0.4, 0.4, 1.1]) { const g = insG.clone(); g.translate(0, 11.6, dz); ins.push(g); }
      const poleGeo = mergeGeometries([pg, a1, a2, ...ins]);
      const pMat = new THREE.MeshStandardMaterial({ color: 0x9c9b96, roughness: 0.8 });
      const list = []; for (let s = 20; s < cw.length - 10; s += 50) list.push(s);
      const pim = new THREE.InstancedMesh(poleGeo, pMat, list.length);
      list.forEach((s, i) => { const [x, y, z, tx_, tz_] = at(s), rx = -tz_, rz = tx_, o = -(hm + 1.6);
        q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.atan2(-tz_, tx_)); M.compose(new THREE.Vector3(x + rx * o, y + BH, z + rz * o), q, sc); pim.setMatrixAt(i, M); });
      pim.castShadow = pim.receiveShadow = true; root.add(pim); }
    // r4 · traffic on 盐湖大道: simple instanced low-poly cars, 3 lanes each way, plausible colour mix, moving along the
    // lanes (right-hand traffic); denser within 400 m of the 观景台 junction 【估 density】 (?cars=0 off, ?cars=N density ×)
    const CARS = Q.get('cars') === null ? 1 : +Q.get('cars');
    if (CARS > 0) {
      // r7 (?carv=1 → r4 boxes): sedan side profile extruded with a bevel (hood / windscreen / roof / boot slopes), a tapered
      // glass house, four wheels in the dark under-part — still 3 instanced draws, ~0.9 k tris per car 【估 generic sedan】
      let body, cab, under;
      if (Q.get('carv') !== '1') {
        const ext = (pts, depth, bev) => { const sh = new THREE.Shape(pts.map(([x, y]) => new THREE.Vector2(x, y)));
          const g = new THREE.ExtrudeGeometry(sh, { depth, bevelEnabled: true, bevelSize: bev, bevelThickness: bev, bevelSegments: 2, curveSegments: 4 }); g.translate(0, 0, -depth / 2); return g; };
        body = ext([[-2.2, 0.36], [2.2, 0.36], [2.22, 0.7], [1.95, 0.84], [0.95, 0.95], [-1.55, 0.97], [-2.15, 0.88], [-2.22, 0.62]], 1.68, 0.06);
        cab = ext([[0.92, 0.95], [0.18, 1.38], [-1.05, 1.4], [-1.6, 0.97]], 1.5, 0.05);
        const parts = [new THREE.BoxGeometry(4.0, 0.22, 1.6).translate(0, 0.3, 0)];
        for (const [wx_, wz_] of [[1.38, 0.8], [1.38, -0.8], [-1.32, 0.8], [-1.32, -0.8]]) parts.push(new THREE.CylinderGeometry(0.33, 0.33, 0.22, 12).rotateX(Math.PI / 2).translate(wx_, 0.33, wz_));
        under = mergeGeometries(parts.map(g => g.index ? g.toNonIndexed() : g));
      } else {
        body = new THREE.BoxGeometry(4.5, 0.72, 1.82); body.translate(0, 0.32 + 0.36, 0);
        cab = new THREE.BoxGeometry(2.4, 0.58, 1.62); cab.translate(-0.25, 1.04 + 0.29, 0);
        under = new THREE.BoxGeometry(4.1, 0.34, 1.7); under.translate(0, 0.17 + 0.03, 0); }
      const PAL = [[0xd6d4cc, 0.20], [0x4a4f56, 0.18], [0x22252a, 0.16], [0x9aa0a6, 0.14], [0x8c2824, 0.12], [0x28436e, 0.10], [0x7a6e5e, 0.10]];
      const pick = () => { let r = rnd(); for (const [c, w] of PAL) { if ((r -= w) <= 0) return c; } return PAL[0][0]; };
      const P0 = feats.platform.edge; let sJ = 0, dJ = 1e9; for (let s = 0; s < cw.length; s += 5) { const [x, , z] = at(s), d = Math.hypot(x - P0[0], z - P0[1]); if (d < dJ) { dJ = d; sJ = s; } }
      const cars = [];
      for (const o of [1.9, 5.6, 9.4, -1.9, -5.6, -9.4]) {
        const laneSpd = (o > 0 ? 1 : -1) * (Math.abs(o) > 8 ? 9.5 : Math.abs(o) > 4 ? 12.5 : 15.5);
        for (let s = rnd() * 30; s < cw.length - 42; ) {
          const nearJ = Math.abs(s - sJ) < 400;
          const minGap = nearJ ? 55 : 42;
          if (!(Math.abs(o) > 8 && Math.abs(s - sJ) < 36)) {
            cars.push({ o, s, v: laneSpd, c: pick() });
          }
          s += minGap + (rnd() * 38) / Math.max(0.25, CARS);
        }
      }
      const bodyMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.30, metalness: 0.52 });
      const glassMat = new THREE.MeshStandardMaterial({ color: 0x1d2328, roughness: 0.1, metalness: 0.6 });
      const darkMat = new THREE.MeshStandardMaterial({ color: 0x141414, roughness: 0.9 });
      const ims = [new THREE.InstancedMesh(body, bodyMat, cars.length), new THREE.InstancedMesh(cab, glassMat, cars.length), new THREE.InstancedMesh(under, darkMat, cars.length)];
      const cc2 = new THREE.Color(); cars.forEach((c, i) => ims[0].setColorAt(i, cc2.set(c.c)));
      if (ims[0].instanceColor) ims[0].instanceColor.needsUpdate = true;
      const Yv = new THREE.Vector3(0, 1, 0), pos = new THREE.Vector3();
      const place = () => { cars.forEach((c, i) => { const [x, y, z, tx_, tz_] = at(c.s), rx = -tz_, rz = tx_;
        q.setFromAxisAngle(Yv, Math.atan2(-tz_, tx_) + (c.v < 0 ? Math.PI : 0)); M.compose(pos.set(x + rx * c.o, y, z + rz * c.o), q, sc); for (const m of ims) m.setMatrixAt(i, M); });
        for (const m of ims) m.instanceMatrix.needsUpdate = true; };
      place(); for (const m of ims) { m.castShadow = true; m.receiveShadow = true; m.frustumCulled = false; m.name = 'sl-cars'; root.add(m); }
      let tl = performance.now(); const L = cw.length;
      const tickCars = () => { const t = performance.now(), dt = Math.min((t - tl) / 1000, 0.25); tl = t;
        if (!PERF_SPIKE_FIX || ims[0].visible) {
          for (const c of cars) { c.s += c.v * dt; if (c.s > L) c.s -= L; if (c.s < 0) c.s += L; }
          place();
        }
        requestAnimationFrame(tickCars); };
      // car-freeze-1: review cameras (wind.js FROZEN) freeze traffic on the same clock as trees/water/clouds — cars sit at
      // s0 + v·ct (default ct=0 = the spawn positions, same as ?carsmove=0), so gate shots need no &carsmove=0. Live play unchanged.
      if (Q.get('carsmove') !== '0') { if (!FROZEN) requestAnimationFrame(tickCars);
        else if (simTime()) { const ct = simTime(); for (const c of cars) c.s = ((c.s + c.v * ct) % L + L) % L; place(); } }
    }
    } catch (e) { console.error('saltlake r4 causeway props failed', e); }
  }

  // ---------- platform (观景台), 驿站, 碑 ----------
  const SL_NIGHT = Q.get('slnight') !== '0';
  const platformNightMats = [];
  let lastSlNight = -1;
  const platformTrees = []; let platformInfo = null;
  {
    const P = feats.platform, y = P.y;
    const top = triPoly({ p: P.p, h: [] }, y + 0.25 + 0.1);
    // r4: grey granite paving (offline reference: mid-grey stone in 0.6 × 1.2 m running bond with darker joints and a
    // few lighter bands) — procedural canvas, metres in world x/z (triPoly uv), tone per stone 【估】 (?pave=0 → r3 tiles)
    let pave;
    if (Q.get('pave') !== '0') {
      const cv = document.createElement('canvas'); cv.width = cv.height = 512; const g = cv.getContext('2d');
      let ps = 21; const pr = () => ((ps = (ps * 16807) % 2147483647) / 2147483647);
      g.fillStyle = '#5d5d5a'; g.fillRect(0, 0, 512, 512);                     // joints
      const SW = 512 / 10, SH = 512 / 20;                                    // 12 m tile: 10 × 1.2 m by 20 × 0.6 m
      for (let r = 0; r < 20; r++) for (let c = -1; c < 10; c++) { const x0 = c * SW + (r % 2) * SW / 2, v = 128 + (pr() - 0.5) * 34 + (r % 10 === 0 ? 22 : 0);
        g.fillStyle = `rgb(${v | 0},${(v + 1) | 0},${(v - 2) | 0})`; g.fillRect(x0 + 1.2, r * SH + 1.2, SW - 2.4, SH - 2.4);
        for (let k = 0; k < 14; k++) { const w = 128 + (pr() - 0.5) * 60; g.fillStyle = `rgba(${w | 0},${w | 0},${w | 0},0.25)`; g.fillRect(x0 + 2 + pr() * (SW - 6), r * SH + 2 + pr() * (SH - 5), 2, 2); } }
      const pt = new THREE.CanvasTexture(cv); pt.wrapS = pt.wrapT = THREE.RepeatWrapping; pt.repeat.set(1 / 12, 1 / 12); pt.colorSpace = THREE.SRGBColorSpace; pt.anisotropy = 8;
      pave = new THREE.MeshStandardMaterial({ map: pt, color: 0xd4d2cc, roughness: 0.85 });
    } else pave = pbr('large_grey_tiles', 1.2, { color: 0xc9c5bd });
    pave.userData.wetKind = 'paving';
    const m = new THREE.Mesh(top, pave); m.receiveShadow = true; root.add(m);
    const wlMat = SLV1
      ? new THREE.MeshStandardMaterial({ color: 0xa8a296, roughness: 0.92, side: THREE.DoubleSide })
      : new THREE.MeshStandardMaterial({ color: 0xbdb7ac, roughness: 0.85, side: THREE.DoubleSide });
    if (SLV1) {
      wlMat.onBeforeCompile = (sh) => {
        sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWlP;')
          .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvWlP = (modelMatrix * vec4(transformed, 1.0)).xyz;');
        sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vWlP;')
          .replace('#include <color_fragment>', `#include <color_fragment>
          {
            float hw = vWlP.y - (${WL.toFixed(3)});
            float damp = 1.0 - 0.24 * (1.0 - smoothstep(0.0, 1.25, hw));
            float saltLine = exp(-pow((hw - 0.14) / 0.11, 2.0)) * 0.14;
            float seam = 1.0 - 0.16 * smoothstep(0.94, 1.0, abs(cos((vWlP.x + vWlP.z) * 1.5708)));
            diffuseColor.rgb = diffuseColor.rgb * damp * seam + vec3(saltLine);
          }`);
      };
      wlMat.customProgramCacheKey = () => 'sl-plat-wl-v1';
    }
    const wl = new THREE.Mesh(walls(P.p, meta.water_level - 1.2, y + 0.35), wlMat);
    wl.receiveShadow = true; root.add(wl);
    // r4: low grey stone balustrade along the arc (offline reference: square posts ≈2.2 m apart, thin balusters, a heavy top
    // rail, ≈1.1 m high, on a dark stone kerb) — replaces the r1 metal posts + tube
    const arc = P.p.slice(1, -1); const posts = [], bal = [], segs = [];
    for (let i = 1; i < arc.length; i++) { const [ax, az] = arc[i - 1], [bx, bz] = arc[i], L = Math.hypot(bx - ax, bz - az), ang = Math.atan2(-(bz - az), bx - ax);
      segs.push([(ax + bx) / 2, (az + bz) / 2, L, ang]);
      for (let s2 = 0; s2 < L; s2 += 2.2) posts.push([ax + (bx - ax) * s2 / L, az + (bz - az) * s2 / L, ang]);
      for (let s2 = 0.35; s2 < L; s2 += 0.36) bal.push([ax + (bx - ax) * s2 / L, az + (bz - az) * s2 / L, ang]); }
    const stone = new THREE.MeshStandardMaterial({ color: 0x9a9890, roughness: 0.8 });
    const dark = new THREE.MeshStandardMaterial({ color: 0x6f6e69, roughness: 0.85 });
    const M = new THREE.Matrix4(), qq = new THREE.Quaternion(), Yax = new THREE.Vector3(0, 1, 0), one = new THREE.Vector3(1, 1, 1);
    const inst = (geo, mat, list, f) => { const im = new THREE.InstancedMesh(geo, mat, list.length); list.forEach((e, i) => { f(e, M); im.setMatrixAt(i, M); }); im.castShadow = im.receiveShadow = true; root.add(im); return im; };
    const y0 = y + 0.35;
    const postG = new THREE.BoxGeometry(0.26, 1.15, 0.26); postG.translate(0, 0.575 + 0.2, 0);
    const balG = new THREE.CylinderGeometry(0.05, 0.07, 0.72, 6); balG.translate(0, 0.2 + 0.12 + 0.36, 0);
    inst(postG, stone, posts, ([x, z, a], M) => M.compose(new THREE.Vector3(x, y0, z), qq.setFromAxisAngle(Yax, a), one));
    inst(balG, stone, bal, ([x, z, a], M) => M.compose(new THREE.Vector3(x, y0, z), qq.setFromAxisAngle(Yax, a), one));
    const railG = new THREE.BoxGeometry(1, 0.16, 0.24); railG.translate(0, 1.1 + 0.2, 0);
    const lowG = new THREE.BoxGeometry(1, 0.12, 0.2); lowG.translate(0, 0.2 + 0.12, 0);
    const kerbG = new THREE.BoxGeometry(1, 0.2, 0.45); kerbG.translate(0, 0.1, 0);
    for (const [g, mat] of [[railG, stone], [lowG, stone], [kerbG, dark]]) inst(g, mat, segs, ([x, z, L, a], M) => M.compose(new THREE.Vector3(x, y0, z), qq.setFromAxisAngle(Yax, a), new THREE.Vector3(L + 0.02, 1, 1)));
    // r4: raised grass beds with a stone kerb and small trees (offline reference: two curved beds following the arc on the
    // south half, two straight beds at the back, 3–5 young trees each) 【估 positions】
    const [ex, ez] = P.edge, [tx_, tz_] = P.t, [wx, wz] = P.w;
    const bedMat = new THREE.MeshStandardMaterial({ color: 0x4f6a2a, roughness: 0.95 }); bedMat.userData.veg = 'bed';
    const at2 = (a, rr) => [ex + tx_ * Math.cos(a) * P.r * rr + wx * Math.sin(a) * P.r * rr, ez + tz_ * Math.cos(a) * P.r * rr + wz * Math.sin(a) * P.r * rr];
    const bedGeos = [], kerbGeos = [], bedTrees = [];
    const bedArc = (a0, a1, r0, r1) => { const pts = []; for (let k = 0; k <= 16; k++) pts.push(at2(a0 + (a1 - a0) * k / 16, r1)); for (let k = 16; k >= 0; k--) pts.push(at2(a0 + (a1 - a0) * k / 16, r0));
      bedGeos.push(triPoly({ p: pts, h: [] }, y0 + 0.45)); kerbGeos.push(walls(pts, y0, y0 + 0.45));
      if (GR5) MD_BEDS.push({ pts, y: y0 + 0.45 });   // veg-kit-4: 麦冬 edge band inside the bed kerb
      for (let k = 0; k < 4; k++) bedTrees.push(at2(a0 + (a1 - a0) * (k + 0.5) / 4, (r0 + r1) / 2)); };
    bedArc(0.25, 0.95, 0.66, 0.76); bedArc(2.2, 2.9, 0.66, 0.76); bedArc(1.25, 1.9, 0.30, 0.38);
    if (bedGeos.length) { const bm = new THREE.Mesh(mergeGeometries(bedGeos), bedMat); bm.receiveShadow = true; root.add(bm);
      const km = new THREE.Mesh(mergeGeometries(kerbGeos), new THREE.MeshStandardMaterial({ color: 0xb4b1a8, roughness: 0.8, side: THREE.DoubleSide })); km.castShadow = km.receiveShadow = true; root.add(km); }
    platformTrees.push(...bedTrees.map(([x, z]) => [x, y0 + 0.45, z]));
    platformInfo = { P, y0 };
    if (SL_NIGHT && posts.length) {
      const lPosts = [];
      for (let i = 0; i < posts.length; i += 5) lPosts.push(posts[i]);
      const collarG = mergeGeometries([
        new THREE.BoxGeometry(0.28, 0.14, 0.28).translate(0, 1.38, 0),
        new THREE.BoxGeometry(0.30, 0.06, 0.30).translate(0, 1.68, 0),
      ]);
      const glassG = new THREE.CylinderGeometry(0.10, 0.10, 0.24, 8);
      glassG.translate(0, 1.54, 0);
      const capMat = new THREE.MeshStandardMaterial({ color: 0x3b352d, roughness: 0.45, metalness: 0.65 });
      const slPlatLanternMat = new THREE.MeshStandardMaterial({
        color: 0xffe8c2,
        emissive: new THREE.Color(0xffc978),
        emissiveIntensity: 0,
        roughness: 0.25,
      });
      platformNightMats.push({ mat: slPlatLanternMat, maxI: 1.45 });
      const capsIm = inst(collarG, capMat, lPosts, ([x, z, a], M) => M.compose(new THREE.Vector3(x, y0, z), qq.setFromAxisAngle(Yax, a), one));
      capsIm.name = 'sl-plat-lantern-caps';
      const glassIm = inst(glassG, slPlatLanternMat, lPosts, ([x, z, a], M) => M.compose(new THREE.Vector3(x, y0, z), qq.setFromAxisAngle(Yax, a), one));
      glassIm.name = 'sl-plat-lanterns';
      glassIm.castShadow = false;
      for (const [lx, lz] of lPosts) {
        addLampPool(lx, y0, lz, 0, { reach: 0, h: 4.6, k: 1.4, warm: true });
      }
      for (const a of [0.45, 1.15, 1.98, 2.68]) {
        const [wx2, wz2] = at2(a, 0.48);
        addLampPool(wx2, y0, wz2, 0, { reach: 0, h: 5.0, k: 1.3, warm: true });
      }
    }
    const S = feats.stele;
    const steleMat = new THREE.MeshStandardMaterial({ color: 0xd8d2c6, roughness: 0.6 });
    if (!Q.get('shot')) {
      const scv = document.createElement('canvas'); scv.width = 512; scv.height = 256; const sg = scv.getContext('2d');
      sg.fillStyle = '#cfc9bc'; sg.fillRect(0, 0, 512, 256);
      sg.strokeStyle = '#9b9589'; sg.lineWidth = 10; sg.strokeRect(14, 14, 484, 228);
      sg.fillStyle = '#8b261d'; sg.font = 'bold 124px "Songti SC","SimSun","STSong",serif'; sg.textAlign = 'center'; sg.textBaseline = 'middle';
      sg.fillText('盐  湖', 256, 122);
      sg.fillStyle = '#5a5449'; sg.font = '600 24px "Songti SC","SimSun",sans-serif';
      sg.fillText('运城盐湖 · 中国死海', 256, 206);
      const stex = new THREE.CanvasTexture(scv); stex.colorSpace = THREE.SRGBColorSpace; stex.anisotropy = 4;
      steleMat.map = stex; steleMat.color.set(0xffffff);
    }
    if (SL_NIGHT) {
      if (steleMat.map) {
        steleMat.emissiveMap = steleMat.map;
        steleMat.emissive = new THREE.Color(0xffe6bb);
        steleMat.emissiveIntensity = 0;
        platformNightMats.push({ mat: steleMat, maxI: 0.45 });
      }
      addLampPool(S.x, y0, S.z, 0, { reach: 0, h: 4.4, k: 1.45, warm: true });
    }
    const steleSideMat = new THREE.MeshStandardMaterial({ color: 0xcfc9bc, roughness: 0.72 });
    const steleLift = MAP_FIX ? 0.42 : 0;
    if (MAP_FIX) {
      const plinthGrp = new THREE.Group();
      plinthGrp.name = 'sl-stele-plinth';
      const pMat = new THREE.MeshStandardMaterial({ color: 0xb5afa3, roughness: 0.82 });
      const p1 = new THREE.Mesh(new THREE.BoxGeometry(S.w + 1.2, 0.24, S.d + 1.0), pMat);
      p1.position.set(S.x, y + 0.35 + 0.12, S.z);
      p1.rotation.y = Math.atan2(tx_, tz_);
      p1.castShadow = p1.receiveShadow = true;
      const p2 = new THREE.Mesh(new THREE.BoxGeometry(S.w + 0.6, 0.18, S.d + 0.5), steleSideMat);
      p2.position.set(S.x, y + 0.35 + 0.33, S.z);
      p2.rotation.y = Math.atan2(tx_, tz_);
      p2.castShadow = p2.receiveShadow = true;
      plinthGrp.add(p1, p2);
      root.add(plinthGrp);
    }
    const st = new THREE.Mesh(
      new THREE.BoxGeometry(S.w, S.h, S.d),
      MAP_FIX ? [steleSideMat, steleSideMat, steleSideMat, steleSideMat, steleMat, steleMat] : steleMat
    );
    st.position.set(S.x, y + 0.35 + steleLift + S.h / 2, S.z); st.rotation.y = Math.atan2(tx_, tz_); st.castShadow = true; root.add(st);
    const Yz = feats.yizhan; const yz = new THREE.Group();
    const bodyMat = new THREE.MeshStandardMaterial({ color: 0xefeeea, roughness: 0.7 });
    if (Q.get('yzf') !== '0') {   // r11: shopfront — glazed bays between white piers, dark aluminium frames, blue sign fascia 【估 layout】
      const cv = document.createElement('canvas'); cv.width = 512; cv.height = 256; const g = cv.getContext('2d'), H = 256, py = (m) => H - m / Yz.h * H;
      const emCv = SL_NIGHT ? document.createElement('canvas') : null;
      const eg = emCv ? emCv.getContext('2d') : null;
      if (emCv) { emCv.width = 512; emCv.height = 256; eg.fillStyle = '#000000'; eg.fillRect(0, 0, 512, 256); }
      g.fillStyle = '#ecebe6'; g.fillRect(0, 0, 512, H);
      g.fillStyle = '#35629a'; g.fillRect(0, 0, 512, py(Yz.h - 0.62));                                   // fascia
      if (MAP_FIX) {
        g.fillStyle = 'rgba(255,255,255,0.65)';
        g.fillRect(0, py(Yz.h - 0.62) - 4, 512, 4);
      } else {
        g.fillStyle = 'rgba(255,255,255,0.85)';
        if (eg) eg.fillStyle = '#dceeff';
        for (let k = 0; k < 4; k++) {
          const fx = 170 + k * 46, fy = py(Yz.h - 0.15), fw = 30, fh = py(Yz.h - 0.45) - fy;
          g.fillRect(fx, fy, fw, fh);
          if (eg) eg.fillRect(fx, fy, fw, fh);
        }
      }
      const nb = 4, bw = 512 / nb;
      for (let b = 0; b < nb; b++) { const x = b * bw + 14, w = bw - 28, y0 = py(Math.min(2.6, Yz.h - 0.75)), y1 = py(0.15);
        g.fillStyle = '#4a4f55'; g.fillRect(x - 4, y0 - 4, w + 8, y1 - y0 + 8);
        const gr = g.createLinearGradient(0, y0, 0, y1); gr.addColorStop(0, '#7f93a3'); gr.addColorStop(0.45, '#46525d'); gr.addColorStop(1, '#2c3238');
        g.fillStyle = gr; g.fillRect(x, y0, w, y1 - y0);
        if (eg) {
          const egr = eg.createLinearGradient(0, y0, 0, y1);
          egr.addColorStop(0, '#ffcf85'); egr.addColorStop(1, '#d89648');
          eg.fillStyle = egr; eg.fillRect(x, y0, w, y1 - y0);
        }
        g.fillStyle = '#4a4f55'; g.fillRect(x + w / 2 - 2, y0, 4, y1 - y0); g.fillRect(x, py(2.1), w, 3);
        if (eg) { eg.fillStyle = '#000000'; eg.fillRect(x + w / 2 - 2, y0, 4, y1 - y0); eg.fillRect(x, py(2.1), w, 3); }
        g.fillStyle = 'rgba(255,255,255,0.10)'; g.beginPath(); g.moveTo(x, y1); g.lineTo(x + w * 0.4, y0); g.lineTo(x + w * 0.6, y0); g.lineTo(x + w * 0.2, y1); g.fill(); }
      const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; bodyMat.map = t; bodyMat.color.set(0xffffff);
      if (emCv) {
        const emTex = new THREE.CanvasTexture(emCv);
        emTex.colorSpace = THREE.SRGBColorSpace;
        emTex.anisotropy = 4;
        bodyMat.emissiveMap = emTex;
        bodyMat.emissive = new THREE.Color(0xffffff);
        bodyMat.emissiveIntensity = 0;
        platformNightMats.push({ mat: bodyMat, maxI: 1.45 });
      }
    }
    const body = new THREE.Mesh(new THREE.BoxGeometry(Yz.w, Yz.h, Yz.d), bodyMat); body.position.y = Yz.h / 2;
    const roof = new THREE.Mesh(new THREE.BoxGeometry(Yz.w + 0.8, 0.35, Yz.d + 0.8), new THREE.MeshStandardMaterial({ color: 0x3f6e9e, roughness: 0.5 })); roof.position.y = Yz.h + 0.17;
    yz.add(body, roof);
    if (MAP_FIX) {
      const sCv = document.createElement('canvas'); sCv.width = 1024; sCv.height = 160;
      const sg2 = sCv.getContext('2d');
      sg2.fillStyle = '#1e4678'; sg2.fillRect(0, 0, 1024, 160);
      sg2.strokeStyle = '#e4c98b'; sg2.lineWidth = 8; sg2.strokeRect(8, 8, 1008, 144);
      sg2.fillStyle = '#ffffff'; sg2.font = 'bold 92px "Songti SC","PingFang SC","Microsoft YaHei",sans-serif';
      sg2.textAlign = 'center'; sg2.textBaseline = 'middle';
      sg2.fillText('运城盐湖驿站', 512, 82);
      const sTex = new THREE.CanvasTexture(sCv); sTex.colorSpace = THREE.SRGBColorSpace; sTex.anisotropy = 8;
      const signFace = new THREE.MeshStandardMaterial({ map: sTex, roughness: 0.32, metalness: 0.08 });
      if (SL_NIGHT) {
        signFace.emissiveMap = sTex;
        signFace.emissive = new THREE.Color(0xeef6ff);
        signFace.emissiveIntensity = 0;
        platformNightMats.push({ mat: signFace, maxI: 1.45 });
      }
      const frameMat = new THREE.MeshStandardMaterial({ color: 0x2a313a, roughness: 0.42, metalness: 0.65 });
      const signMesh = new THREE.Mesh(
        new THREE.BoxGeometry(7.2, 1.02, 0.14),
        [frameMat, frameMat, frameMat, frameMat, signFace, frameMat]
      );
      signMesh.name = 'sl-yizhan-sign';
      signMesh.position.set(0, Yz.h - 0.54, Yz.d / 2 + 0.10);
      yz.add(signMesh);
    }
    if (SL_NIGHT) {
      const yzEaveMat = new THREE.MeshStandardMaterial({
        color: 0xffe4b5,
        emissive: new THREE.Color(0xffd796),
        emissiveIntensity: 0,
        roughness: 0.35,
      });
      const yzEave = new THREE.Mesh(new THREE.BoxGeometry(Yz.w + 0.5, 0.08, Yz.d + 0.5), yzEaveMat);
      yzEave.position.y = Yz.h - 0.02;
      yz.add(yzEave);
      platformNightMats.push({ mat: yzEaveMat, maxI: 1.55 });
      for (const o of [-8, 0, 8]) {
        addLampPool(Yz.x + tx_ * o + wx * 5.0, y0, Yz.z + tz_ * o + wz * 5.0, 0, { reach: 0, h: 5.0, k: 1.45, warm: true });
      }
    }
    yz.position.set(Yz.x, y + 0.35, Yz.z); yz.rotation.y = Math.atan2(tx_, tz_); yz.traverse(o => { o.castShadow = o.receiveShadow = true; }); root.add(yz);
    const SL_GLB = Q.get('slglb') !== '0' && MAP_FIX;
    if (typeof window !== 'undefined') window.__slLandmarksGLB = window.__slLandmarksGLB || { yizhan: false, arch: false };
    if (SL_GLB) {
      window.__yhPending = (window.__yhPending || 0) + 1;
      const slLoader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
      loadGLBCached(slLoader, import.meta.env.BASE_URL + 'models/landmarks/sl_yizhan.glb', { cache: true, retries: 2 })
        .then((g) => {
          const glbRoot = g.scene;
          glbRoot.name = 'sl-yizhan-glb';
          glbRoot.position.set(Yz.x, y + 0.35, Yz.z);
          glbRoot.rotation.y = Math.atan2(tx_, tz_);
          glbRoot.traverse((o) => {
            if (!o.isMesh || !o.material) return;
            o.castShadow = true;
            o.receiveShadow = true;
            if (o.material.map) o.material.map.anisotropy = 8;
            const n = o.material.name || '';
            if (SL_NIGHT && /sl_yz_glass/i.test(n)) {
              o.material.emissive = new THREE.Color(0xffc97a);
              o.material.emissiveIntensity = 0;
              platformNightMats.push({ mat: o.material, maxI: 0.65 });
            } else if (SL_NIGHT && /sl_yz_clerestory_glass/i.test(n)) {
              o.material.emissive = new THREE.Color(0xffd796);
              o.material.emissiveIntensity = 0;
              platformNightMats.push({ mat: o.material, maxI: 0.90 });
            } else if (SL_NIGHT && /sl_yz_sign_/i.test(n)) {
              if (o.material.map) o.material.emissiveMap = o.material.map;
              o.material.emissive = new THREE.Color(0xeef6ff);
              o.material.emissiveIntensity = 0;
              platformNightMats.push({ mat: o.material, maxI: 1.35 });
            } else if (SL_NIGHT && /sl_yz_eave_led/i.test(n)) {
              o.material.emissive = new THREE.Color(0xffd89c);
              o.material.emissiveIntensity = 0;
              platformNightMats.push({ mat: o.material, maxI: 1.75 });
            }
          });
          root.remove(yz);
          root.add(glbRoot);
          ctx.lighting?.register?.(glbRoot);
          if (typeof window !== 'undefined') window.__slLandmarksGLB.yizhan = true;
          lastSlNight = -1;
        })
        .catch((e) => console.warn('sl_yizhan.glb load failed, keeping procedural fallback:', e?.message || e))
        .finally(() => { window.__yhPending = Math.max(0, (window.__yhPending || 1) - 1); });
    }
    if (MAP_FIX) {
      // Viewing platform lakeside benches facing outward toward the salt lake
      const benchAngles = [0.22, 0.58, 0.94, 1.30, 1.84, 2.20, 2.56, 2.92];
      const legGeo = mergeGeometries([
        new THREE.BoxGeometry(0.10, 0.42, 0.48).translate(-0.78, 0.21, 0),
        new THREE.BoxGeometry(0.10, 0.42, 0.48).translate(0.78, 0.21, 0),
        new THREE.BoxGeometry(0.06, 0.42, 0.06).translate(-0.78, 0.62, -0.22),
        new THREE.BoxGeometry(0.06, 0.42, 0.06).translate(0.78, 0.62, -0.22),
      ]);
      const woodGeo = mergeGeometries([
        new THREE.BoxGeometry(1.82, 0.06, 0.14).translate(0, 0.45, -0.14),
        new THREE.BoxGeometry(1.82, 0.06, 0.14).translate(0, 0.45, 0.02),
        new THREE.BoxGeometry(1.82, 0.06, 0.14).translate(0, 0.45, 0.18),
        new THREE.BoxGeometry(1.82, 0.11, 0.05).translate(0, 0.62, -0.23),
        new THREE.BoxGeometry(1.82, 0.11, 0.05).translate(0, 0.76, -0.23),
      ]);
      const legMat = new THREE.MeshStandardMaterial({ color: 0x3b3e42, roughness: 0.65, metalness: 0.45 });
      const woodMat = new THREE.MeshStandardMaterial({ color: 0x7c4e2e, roughness: 0.78 });
      const benchGrp = new THREE.Group();
      benchGrp.name = 'sl-plat-benches';
      const legIm = new THREE.InstancedMesh(legGeo, legMat, benchAngles.length);
      const woodIm = new THREE.InstancedMesh(woodGeo, woodMat, benchAngles.length);
      benchAngles.forEach((a, idx) => {
        const [bx, bz] = at2(a, 0.86);
        const outX = tx_ * Math.cos(a) + wx * Math.sin(a);
        const outZ = tz_ * Math.cos(a) + wz * Math.sin(a);
        const yaw = Math.atan2(outX, outZ);
        M.compose(new THREE.Vector3(bx, y0, bz), qq.setFromAxisAngle(Yax, yaw), one);
        legIm.setMatrixAt(idx, M);
        woodIm.setMatrixAt(idx, M);
      });
      legIm.castShadow = legIm.receiveShadow = true;
      woodIm.castShadow = woodIm.receiveShadow = true;
      benchGrp.add(legIm, woodIm);
      root.add(benchGrp);

      // Scenic photo-spot interpretation signposts
      const signsGrp = new THREE.Group();
      signsGrp.name = 'sl-scenic-signs';
      const postMat = new THREE.MeshStandardMaterial({ color: 0x3a322b, roughness: 0.48, metalness: 0.62 });
      const signConfigs = [
        { a: 1.12, rr: 0.89, title: '七彩盐湖 · 最佳打卡点', sub: '盐湖观景台 · 望中条山与天空之镜' },
        { a: 2.02, rr: 0.89, title: '彩虹门 · 跨湖大道 →', sub: '步行/骑行可达 · 盐池湿岸生态带' },
      ];
      for (const sc of signConfigs) {
        const [sx, sz] = at2(sc.a, sc.rr);
        const outX = tx_ * Math.cos(sc.a) + wx * Math.sin(sc.a);
        const outZ = tz_ * Math.cos(sc.a) + wz * Math.sin(sc.a);
        const sg = new THREE.Group();
        sg.position.set(sx, y0, sz);
        sg.rotation.y = Math.atan2(-outX, -outZ);
        for (const ox of [-0.38, 0.38]) {
          const pm = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.035, 1.15, 8), postMat);
          pm.position.set(ox, 0.575, 0);
          pm.castShadow = pm.receiveShadow = true;
          sg.add(pm);
        }
        const cv2 = document.createElement('canvas'); cv2.width = 512; cv2.height = 256;
        const g2 = cv2.getContext('2d');
        g2.fillStyle = '#1b314b'; g2.fillRect(0, 0, 512, 256);
        g2.strokeStyle = '#d8bc82'; g2.lineWidth = 10; g2.strokeRect(14, 14, 484, 228);
        g2.fillStyle = '#fff8e6'; g2.font = 'bold 38px "Songti SC","PingFang SC","Microsoft YaHei",sans-serif';
        g2.textAlign = 'center'; g2.textBaseline = 'middle';
        g2.fillText(sc.title, 256, 102);
        g2.fillStyle = '#d8e6f4'; g2.font = '600 22px "PingFang SC","Microsoft YaHei",sans-serif';
        g2.fillText(sc.sub, 256, 174);
        const tex2 = new THREE.CanvasTexture(cv2); tex2.colorSpace = THREE.SRGBColorSpace; tex2.anisotropy = 4;
        const faceMat = new THREE.MeshStandardMaterial({ map: tex2, roughness: 0.42, metalness: 0.08 });
        const board = new THREE.Mesh(
          new THREE.BoxGeometry(1.18, 0.62, 0.055),
          [postMat, postMat, postMat, postMat, faceMat, postMat]
        );
        board.position.set(0, 1.16, 0.04);
        board.rotation.x = -0.46;
        board.castShadow = board.receiveShadow = true;
        sg.add(board);
        signsGrp.add(sg);
      }
      root.add(signsGrp);

      // 4 brass scenic viewing telescopes along the lakeside rail facing Zhongtiao Mountain
      const telStandG = [], telTubeG = [];
      for (const a of [0.65, 1.35, 1.85, 2.45]) {
        const [bx, bz] = at2(a, 0.90);
        const outX = tx_ * Math.cos(a) + wx * Math.sin(a);
        const outZ = tz_ * Math.cos(a) + wz * Math.sin(a);
        const yaw = Math.atan2(outX, outZ);
        const base = new THREE.CylinderGeometry(0.18, 0.24, 0.14, 10);
        base.translate(bx, y0 + 0.07, bz);
        telStandG.push(base.index ? base.toNonIndexed() : base);
        const pole = new THREE.CylinderGeometry(0.055, 0.075, 1.28, 8);
        pole.translate(bx, y0 + 0.72, bz);
        telStandG.push(pole.index ? pole.toNonIndexed() : pole);
        const yoke = new THREE.BoxGeometry(0.24, 0.16, 0.10);
        yoke.rotateY(yaw);
        yoke.translate(bx, y0 + 1.38, bz);
        telStandG.push(yoke.index ? yoke.toNonIndexed() : yoke);
        const tube = new THREE.CylinderGeometry(0.058, 0.088, 0.56, 10);
        tube.rotateX(Math.PI * 0.46);
        tube.rotateY(yaw);
        tube.translate(bx + outX * 0.08, y0 + 1.48, bz + outZ * 0.08);
        telTubeG.push(tube.index ? tube.toNonIndexed() : tube);
        const hood = new THREE.CylinderGeometry(0.072, 0.072, 0.08, 10);
        hood.rotateX(Math.PI * 0.46);
        hood.rotateY(yaw);
        hood.translate(bx + outX * 0.36, y0 + 1.50, bz + outZ * 0.36);
        telTubeG.push(hood.index ? hood.toNonIndexed() : hood);
      }
      const telGrp = new THREE.Group();
      telGrp.name = 'sl-plat-telescopes';
      telGrp.add(
        new THREE.Mesh(mergeGeometries(telStandG), postMat),
        new THREE.Mesh(mergeGeometries(telTubeG), new THREE.MeshStandardMaterial({ color: 0xb8964e, roughness: 0.32, metalness: 0.82 })),
      );
      telStandG.forEach((g) => g.dispose()); telTubeG.forEach((g) => g.dispose());
      telGrp.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
      root.add(telGrp);
    }
  }

  // ---------- r4: platform trees + visitors ----------
  try {
  // layout-1: two tree rows in the 七彩 road's 9 m median (z18 ortho: dark canopy n 5.5–14.5 m), every 8 m from 40 m past the junction 【估 spacing】
  { const D = feats.dykeroad, md = D.sec && Q.get('dsec') !== '0' && D.sec.find(r => r[2] === 'median');
    if (md) { const P = D.p; let acc = 0, next = 40;
      for (let i = 1; i < P.length; i++) { const [ax, az] = P[i - 1], [bx, bz] = P[i], L = Math.hypot(bx - ax, bz - az), tx_ = (bx - ax) / L, tz_ = (bz - az) / L;
        while (next <= acc + L && next < acc + L + 1) { const u = next - acc, x = ax + tx_ * u, z = az + tz_ * u;
          for (const n of [md[0] + 2, md[1] - 2]) platformTrees.push([x + tz_ * n, D.y + 0.05, z - tx_ * n]);
          next += 8; }
        acc += L; } } }
  if (treeKit && platformTrees.length) {
    const { trunkG, crownG, trunkMat, crownMat } = treeKit, n = platformTrees.length, M = new THREE.Matrix4(), q = new THREE.Quaternion();
    const ti = new THREE.InstancedMesh(trunkG, trunkMat, n), ci = new THREE.InstancedMesh(crownG, crownMat, n), col = new THREE.Color();
    let rs = 31; const rnd = () => ((rs = (rs * 16807) % 2147483647) / 2147483647);
    platformTrees.forEach(([x, y, z], i) => { const f = 0.55 + rnd() * 0.2; q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), rnd() * 6.28);
      M.compose(new THREE.Vector3(x, y, z), q, new THREE.Vector3(f, f * 1.1, f)); ti.setMatrixAt(i, M); ci.setMatrixAt(i, M); ci.setColorAt(i, col.setHSL(0.21 + rnd() * 0.05, 0.4, 0.2 + rnd() * 0.06)); });
    for (const m of [ti, ci]) { m.castShadow = m.receiveShadow = true; root.add(m); ungate(m); }   // veg-kit-1: no-op unless ?slimp=1
  }
  // visitors on the 观景台: simple instanced figures (legs, torso, head), varied summer clothing 【估 count】 (?people=0 off)
  // Under MAP_FIX without explicit ?people=N, suppress legacy cylinder figures so Rocketbox skeletal NPCs stand alone.
  if (platformInfo && Q.get('people') !== '0') {
    const { P, y0 } = platformInfo, [ex, ez] = P.edge, [tx_, tz_] = P.t, [wx, wz] = P.w;
    let rs = 77; const rnd = () => ((rs = (rs * 16807) % 2147483647) / 2147483647);
    const pts = []; let guard = 0;
    const wantLegacyPlat = !MAP_FIX || Q.get('people') !== null;
    if (wantLegacyPlat) {
      while (pts.length < (+Q.get('people') || 46) && guard++ < 2000) { const a = 0.08 + rnd() * (Math.PI - 0.16), rr = Math.sqrt(rnd()) * 0.92;
        if ((rr > 0.62 && rr < 0.8 && ((a > 0.2 && a < 1.0) || (a > 2.15 && a < 2.95))) || (rr > 0.26 && rr < 0.42 && a > 1.2 && a < 1.95)) continue;   // beds
        pts.push([ex + (tx_ * Math.cos(a) + wx * Math.sin(a)) * P.r * rr, ez + (tz_ * Math.cos(a) + wz * Math.sin(a)) * P.r * rr, y0]); }
    }
    if (wantLegacyPlat) pts.push(...walkPts);
    if (pts.length) {
    // r7 (?peoplev=1 → r4 figures): two legs, shoulders wider than the waist, arms hanging in the shirt colour, neck + head
    let legs, torso, head;
    if (Q.get('peoplev') !== '1') {
      const ni = (g) => g.index ? g.toNonIndexed() : g;
      // r9 (?walk2=0 → r7 pose): mid-stride legs (±0.24 rad about the hip), counter-swinging arms, slight forward lean, and a
      // two-tone head (dark hair cap / back of head, skin face) via vertex colours — same 3 instanced draws
      const W2 = Q.get('walk2') !== '0', st = W2 ? 0.24 : 0, hip = 0.84;
      legs = mergeGeometries([-0.085, 0.085].map((o, k) => ni(new THREE.CylinderGeometry(0.075, 0.06, 0.84, 6).translate(0, -0.42, 0).rotateX((k ? 1 : -1) * st).translate(o, hip, 0))));
      const tg = new THREE.CylinderGeometry(0.21, 0.16, 0.6, 8); tg.scale(1, 1, 0.62); tg.translate(0, 0.84 + 0.3, 0);
      const arms = [-1, 1].map(sd => ni(new THREE.CylinderGeometry(0.052, 0.042, 0.62, 5).translate(0, -0.29, 0).rotateX(sd * st * 0.8).rotateZ(sd * 0.09).translate(sd * 0.245, 1.41, 0)));
      torso = mergeGeometries([ni(tg), ...arms]); if (W2) torso.rotateX(0.05);
      head = mergeGeometries([ni(new THREE.SphereGeometry(0.105, 10, 8).scale(0.92, 1.1, 1).translate(0, 1.6, 0)), ni(new THREE.CylinderGeometry(0.05, 0.055, 0.1, 6).translate(0, 1.47, 0))]);
      if (W2) { const hp = head.attributes.position, hc = new Float32Array(hp.count * 3), cs = new THREE.Color(0xc79a7c).convertSRGBToLinear(), chr = new THREE.Color(0x15110e).convertSRGBToLinear();
        for (let i = 0; i < hp.count; i++) { const y = hp.getY(i), z = hp.getZ(i), hair = y > 1.64 || (y > 1.52 && z < 0.02); const cc = hair ? chr : cs; hc[i * 3] = cc.r; hc[i * 3 + 1] = cc.g; hc[i * 3 + 2] = cc.b; }
        head.setAttribute('color', new THREE.BufferAttribute(hc, 3)); }
    } else {
      legs = new THREE.CylinderGeometry(0.16, 0.13, 0.82, 6); legs.translate(0, 0.41, 0);
      torso = new THREE.CylinderGeometry(0.2, 0.17, 0.62, 7); torso.translate(0, 0.82 + 0.31, 0);
      head = new THREE.SphereGeometry(0.115, 8, 6); head.translate(0, 1.58, 0); }
    const shirt = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.85 }), pants = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.9 }), skin = head.attributes.color ? new THREE.MeshStandardMaterial({ color: 0xffffff, vertexColors: true, roughness: 0.75 }) : new THREE.MeshStandardMaterial({ color: 0x3b2a22, roughness: 0.8 });
    const n = pts.length, ims = [new THREE.InstancedMesh(legs, pants, n), new THREE.InstancedMesh(torso, shirt, n), new THREE.InstancedMesh(head, skin, n)];
    const _isShotPeo = !!Q.get('shot');
    const SH = _isShotPeo ? [0xf2f2ee, 0xe9e6dc, 0x222326, 0xc23a33, 0x3d63a8, 0xe3c34a, 0x7fa7c9, 0xd78aa0, 0x5c6b4a] : [0x3d63a8, 0xc23a33, 0x5c6b4a, 0xd78aa0, 0x2c3e50, 0x7fa7c9, 0xc89b3c, 0x4a5568, 0x8c564b];
    const PA = _isShotPeo ? [0x23262b, 0x3a4150, 0x6e6658, 0xd9d6cc, 0x1b1b1d] : [0x23262b, 0x3a4150, 0x524c42, 0x2f3b4c, 0x1b1b1d];
    const M = new THREE.Matrix4(), q = new THREE.Quaternion(), c = new THREE.Color();
    pts.forEach(([x, z, py], i) => { const f = 0.92 + rnd() * 0.14; M.compose(new THREE.Vector3(x, py, z), q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), rnd() * 6.28), new THREE.Vector3(1, f, 1));
      for (const m of ims) m.setMatrixAt(i, M); ims[0].setColorAt(i, c.set(PA[(rnd() * PA.length) | 0])); ims[1].setColorAt(i, c.set(SH[(rnd() * SH.length) | 0])); });
    if (ims[0].instanceColor) ims[0].instanceColor.needsUpdate = true;
    if (ims[1].instanceColor) ims[1].instanceColor.needsUpdate = true;
    for (const m of ims) { m.castShadow = m.receiveShadow = true; m.name = 'sl-people'; root.add(m); }
    }
  }
  } catch (e) { console.error('saltlake r4 platform props failed', e); }

  // ---------- 七彩 dyke road, 彩虹门, island, ring road ----------
  {
    const D = feats.dykeroad, y = D.y, hw = D.w / 2;
    const roadMat = pbr('asphalt_02', 5, { color: 0x7d7c79 });
    rd2Material(roadMat);   // road-1 (?rd2=1): same flat low-contrast asphalt on the 七彩 dyke road + ring road (no cracks)
    const bankMat = SLV1
      ? new THREE.MeshStandardMaterial({ map: tx('dyke_col.jpg', true, 4), color: 0x8e826e, roughness: 0.96, side: THREE.DoubleSide })
      : new THREE.MeshStandardMaterial({ map: tx('dyke_col.jpg', true, 4), color: 0xcbbfa8, roughness: 0.95, side: THREE.DoubleSide });
    if (SLV1) {
      bankMat.onBeforeCompile = (sh) => {
        sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vBkP;')
          .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvBkP = (modelMatrix * vec4(transformed, 1.0)).xyz;');
        sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vBkP;')
          .replace('#include <color_fragment>', `#include <color_fragment>
          {
            float nBk = fract(sin(dot(floor(vBkP.xz / 1.5), vec2(127.1, 311.7))) * 43758.5453);
            vec3 vegCol = vec3(0.155, 0.155, 0.075);
            diffuseColor.rgb = mix(diffuseColor.rgb, vegCol, smoothstep(0.35, 0.85, nBk) * 0.45);
          }`);
      };
      bankMat.customProgramCacheKey = () => 'sl-dyke-bank-r2';
    }
    if (MAP_FIX && WAT2) {
      if (!bankMat.customProgramCacheKey) bankMat.customProgramCacheKey = () => 'sl-dyke-bank-base';
      shoreWet(bankMat, meta.water_level - +(Q.get('wstep') ?? 0.3), 0.45, 0.50);
    }
    const trackMat = new THREE.MeshStandardMaterial({ color: SLV1 ? 0x4f6840 : 0x2f7a46, roughness: SLV1 ? 0.95 : 0.8 }); trackMat.userData.veg = 'dyke';   // green strip seen in the target stills
    const add = (geos, mat) => { const m = new THREE.Mesh(mergeGeometries(geos), mat); m.receiveShadow = true; root.add(m); };
    if (MAP_FIX && D.sec && Q.get('dsec') !== '0' && D.p?.length >= 2) {
      // Sample polyline along D.p with exact ribbon() lateral convention: n = (tz, -tx)
      const segLen = [];
      let totalL = 0;
      for (let i = 1; i < D.p.length; i++) {
        const L = Math.hypot(D.p[i][0] - D.p[i - 1][0], D.p[i][1] - D.p[i - 1][1]);
        segLen.push([totalL, L, D.p[i - 1], D.p[i]]);
        totalL += L;
      }
      const sampleDyke = (s) => {
        for (const [s0, L, a, b] of segLen) {
          if (s <= s0 + L || s >= totalL) {
            const u = Math.max(0, Math.min(L, s - s0));
            const tx_ = (b[0] - a[0]) / (L || 1), tz_ = (b[1] - a[1]) / (L || 1);
            return { x: a[0] + tx_ * u, z: a[1] + tz_ * u, tx: tx_, tz: tz_, nx: tz_, nz: -tx_, yaw: Math.atan2(tx_, tz_) };
          }
        }
        const [s0, L, a, b] = segLen[segLen.length - 1];
        const tx_ = (b[0] - a[0]) / (L || 1), tz_ = (b[1] - a[1]) / (L || 1);
        return { x: b[0], z: b[1], tx: tx_, tz: tz_, nx: tz_, nz: -tx_, yaw: Math.atan2(tx_, tz_) };
      };
      const pushBoxDyke = (arr, st, nOff, w, h, d, dy) => {
        const g = new THREE.BoxGeometry(w, h, d);
        g.rotateY(st.yaw);
        g.translate(st.x + st.nx * nOff, y + dy, st.z + st.nz * nOff);
        arr.push(g.index ? g.toNonIndexed() : g);
      };
      const archDist = (wx, wz) => Math.hypot(wx - feats.arch.x, wz - feats.arch.z);

      // 1) 花岗岩彩虹门入口观景坪（位于 SPOTS.rainbow 2024.6,2514.7 脚下，告别踩草皮出生）
      const entryGrp = new THREE.Group();
      entryGrp.name = 'sl-rainbow-entry-plaza';
      const epGranite = new THREE.MeshStandardMaterial({ color: 0xc8c2b6, roughness: 0.86, metalness: 0.03, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 });
      const epDark = new THREE.MeshStandardMaterial({ color: 0x6f6c66, roughness: 0.86, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 });
      epGranite.userData.wetKind = 'paving';
      epDark.userData.wetKind = 'paving';
      const ep0 = sampleDyke(0);
      const epSlab = new THREE.Mesh(new THREE.BoxGeometry(9.2, 0.24, 24.0), epGranite);
      epSlab.position.set(ep0.x + ep0.nx * 10.0 + ep0.tx * 2.0, y + 0.02, ep0.z + ep0.nz * 10.0 + ep0.tz * 2.0);
      epSlab.rotation.y = ep0.yaw;
      epSlab.receiveShadow = true;
      entryGrp.add(epSlab);
      const epCurbG = [], epFlwR = [], epFlwY = [];
      for (const sSide of [5.55, 14.45]) {
        const g = new THREE.BoxGeometry(0.32, 0.28, 24.0);
        g.rotateY(ep0.yaw);
        g.translate(ep0.x + ep0.nx * sSide + ep0.tx * 2.0, y + 0.06, ep0.z + ep0.nz * sSide + ep0.tz * 2.0);
        epCurbG.push(g.index ? g.toNonIndexed() : g);
        for (let k = -2; k <= 2; k++) {
          const sx = ep0.x + ep0.nx * (sSide + (sSide < 10 ? 1.1 : -1.1)) + ep0.tx * (2.0 + k * 2.2);
          const sz = ep0.z + ep0.nz * (sSide + (sSide < 10 ? 1.1 : -1.1)) + ep0.tz * (2.0 + k * 2.2);
          const fb = new THREE.SphereGeometry(0.46, 6, 5);
          fb.scale(1.15, 0.55, 1.0);
          fb.translate(sx, y + 0.28, sz);
          ((k + (sSide < 10 ? 0 : 1)) % 2 === 0 ? epFlwR : epFlwY).push(fb.index ? fb.toNonIndexed() : fb);
        }
      }
      entryGrp.add(
        new THREE.Mesh(mergeGeometries(epCurbG), epDark),
        new THREE.Mesh(mergeGeometries(epFlwR), new THREE.MeshStandardMaterial({ color: 0xd14660, roughness: 0.85 })),
        new THREE.Mesh(mergeGeometries(epFlwY), new THREE.MeshStandardMaterial({ color: 0xe3a830, roughness: 0.85 })),
      );
      [epCurbG, epFlwR, epFlwY].forEach((a) => a.forEach((g) => g.dispose()));
      root.add(entryGrp);
      for (const sSide of [6.8, 13.2]) {
        addLampPool(
          ep0.x + ep0.nx * sSide + ep0.tx * 2.0,
          y + 0.14,
          ep0.z + ep0.nz * sSide + ep0.tz * 2.0,
          ep0.yaw,
          { reach: 0, h: 6.5, k: 1.45, warm: true }
        );
      }

      // 2) 七彩路清晰白色实线/虚线标线 + 中央隔离带花岗岩缘石
      const maxS = Math.min(totalL - 10, 1100);
      const mkG = [], curbG = [];
      for (let s = 4; s < maxS; s += 16) {
        const len = Math.min(16, maxS - s);
        const st = sampleDyke(s + len * 0.5);
        for (const nEdge of [-7.75, 5.25, 14.75, 24.25]) {
          pushBoxDyke(mkG, st, nEdge, 0.16, 0.03, len, 0.035);
        }
        for (const nCurb of [5.55, 14.45]) {
          pushBoxDyke(curbG, st, nCurb, 0.26, 0.20, len, 0.10);
        }
      }
      for (let s = 6; s < maxS; s += 15) {
        const st = sampleDyke(s + 3);
        pushBoxDyke(mkG, st, -1.25, 0.15, 0.03, 6.0, 0.035);
        pushBoxDyke(mkG, st, 19.50, 0.15, 0.03, 6.0, 0.035);
      }
      const mkMat = new THREE.MeshStandardMaterial({ color: 0xf2f0e8, roughness: 0.72, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
      const mkGrp = new THREE.Group();
      mkGrp.name = 'sl-dykeroad-markings';
      mkGrp.add(
        new THREE.Mesh(mergeGeometries(mkG), mkMat),
        new THREE.Mesh(mergeGeometries(curbG), epDark),
      );
      mkG.forEach((g) => g.dispose()); curbG.forEach((g) => g.dispose());
      root.add(mkGrp);

      // 3) 七彩花带 + 24 根双臂仿古宫灯（addLampPool 零动态光源） + 临湖观景护栏
      const flwBuckets = [[], [], [], []];
      const poleG = [], lanG = [], railG = [];
      for (let s = 22; s < maxS; s += 18) {
        const st = sampleDyke(s);
        if (archDist(st.x + st.nx * 10.0, st.z + st.nz * 10.0) < 10) continue;
        for (let k = -2; k <= 2; k++) {
          const fl = new THREE.SphereGeometry(0.62 + (Math.abs(k) % 2) * 0.16, 6, 5);
          fl.scale(1.4, 0.52, 1.8);
          fl.translate(st.x + st.nx * (10.0 + k * 0.9) + st.tx * (k * 0.5), y + 0.24, st.z + st.nz * (10.0 + k * 0.9) + st.tz * (k * 0.5));
          flwBuckets[(Math.floor(s / 18) + k + 4) % 4].push(fl.index ? fl.toNonIndexed() : fl);
        }
      }
      let lampCount = 0;
      for (let s = 38; s < maxS && lampCount < 24; s += 44) {
        const st = sampleDyke(s);
        if (archDist(st.x + st.nx * 10.0, st.z + st.nz * 10.0) < 12) continue;
        const lx = st.x + st.nx * 10.0, lz = st.z + st.nz * 10.0;
        const mast = new THREE.CylinderGeometry(0.11, 0.16, 7.0, 8);
        mast.translate(lx, y + 3.55, lz);
        poleG.push(mast.index ? mast.toNonIndexed() : mast);
        pushBoxDyke(poleG, st, 10.0, 3.2, 0.12, 0.12, 6.75);
        for (const dn of [-1.45, 1.45]) {
          const gx = st.x + st.nx * (10.0 + dn), gz = st.z + st.nz * (10.0 + dn);
          const lg = new THREE.CylinderGeometry(0.20, 0.18, 0.56, 8);
          lg.translate(gx, y + 6.38, gz);
          lanG.push(lg.index ? lg.toNonIndexed() : lg);
          pushBoxDyke(poleG, st, 10.0 + dn, 0.54, 0.08, 0.54, 6.68);
        }
        addLampPool(lx, y + 0.05, lz, st.yaw, { reach: 0, h: 9.0, k: 1.75, warm: true });
        lampCount++;
      }
      for (let s = 6; s < maxS; s += 6) {
        const st = sampleDyke(s + 3);
        for (const nR of [-15.8, 28.0]) {
          if (archDist(st.x + st.nx * nR, st.z + st.nz * nR) < 8) continue;
          pushBoxDyke(railG, st, nR, 0.08, 0.92, 0.08, 0.48);
          pushBoxDyke(railG, st, nR, 0.06, 0.06, 6.0, 0.88);
          pushBoxDyke(railG, st, nR, 0.05, 0.05, 6.0, 0.48);
        }
      }
      const dykeLanMat = new THREE.MeshStandardMaterial({ color: 0xffe4ad, emissive: 0xffc668, emissiveIntensity: 0.12, roughness: 0.35 });
      if (SL_NIGHT) platformNightMats.push({ mat: dykeLanMat, maxI: 1.95 });
      const scenicGrp = new THREE.Group();
      scenicGrp.name = 'sl-dykeroad-scenic';
      const flwColors = [0xd14660, 0xe3a830, 0x8f5cb8, 0xb82f3c];
      flwBuckets.forEach((b, i) => {
        if (!b.length) return;
        scenicGrp.add(new THREE.Mesh(mergeGeometries(b), new THREE.MeshStandardMaterial({ color: flwColors[i], roughness: 0.86 })));
        b.forEach((g) => g.dispose());
      });
      if (poleG.length) {
        scenicGrp.add(new THREE.Mesh(mergeGeometries(poleG), new THREE.MeshStandardMaterial({ color: 0x2f3134, roughness: 0.48, metalness: 0.62 })));
        poleG.forEach((g) => g.dispose());
      }
      if (lanG.length) {
        scenicGrp.add(new THREE.Mesh(mergeGeometries(lanG), dykeLanMat));
        lanG.forEach((g) => g.dispose());
      }
      if (railG.length) {
        scenicGrp.add(new THREE.Mesh(mergeGeometries(railG), new THREE.MeshStandardMaterial({ color: 0x3b4046, roughness: 0.52, metalness: 0.55 })));
        railG.forEach((g) => g.dispose());
      }
      root.add(scenicGrp);
    }
    if (D.sec && Q.get('dsec') !== '0') {   // layout-1 (?dsec=0 → v0.24 14 m road): cross-section from the z18 ortho, [n0, n1, kind], n north + of D.p (o = −n)
      const mats = { road: roadMat, lawn: trackMat, median: new THREE.MeshStandardMaterial({ color: SLV1 ? 0x4f6840 : 0x55652f, roughness: 0.95 }),
        track: new THREE.MeshStandardMaterial({ color: SLV1 ? 0x9e5248 : 0x9a4a3c, roughness: SLV1 ? 0.86 : 0.85 }), verge: new THREE.MeshStandardMaterial({ color: SLV1 ? 0x4f6840 : 0x4f5e34, roughness: 0.95 }) };
      mats.median.userData.veg = 'dyke'; mats.verge.userData.veg = 'dyke';
      mats.median.userData.g3k = 'median'; mats.verge.userData.g3k = 'verge';   // grass-2 (?gr3=1): per-kind chroma target / dry fraction (modules/veggrade.js G3K)
      // grass-1 (?gr2=1, ?gr2dt=0 off): the 七彩 dyke-road lawn / median / verge were flat colours (eye level: a flat green sheet) → the
      // belts' leafy_grass maps, colour divided by the texture's linear mean (.316/.233/.104) so the average albedo (and every far view) stays put
      if (GR2 && Q.get('gr2dt') !== '0') for (const k of ['lawn', 'median', 'verge']) { const m = mats[k], TM = [0.316, 0.233, 0.104];
        m.map = tx('grass_col.jpg', true, 1.6); m.normalMap = tx('grass_nor.jpg', false, 1.6); m.color.setRGB(Math.min(1, m.color.r / TM[0]), Math.min(1, m.color.g / TM[1]), Math.min(1, m.color.b / TM[2])); m.roughness = 0.95; m.userData.gr2tex = 1; }
      const by = {}; for (const [n0, n1, k] of D.sec) (by[k] = by[k] || []).push([-n1, k === 'road' ? 0 : 0.05, -n0, k === 'road' ? 0 : 0.05]);
      for (const k in by) add(ribbon(D.p, y, by[k]), mats[k] || roadMat);
      const oS = -Math.min(...D.sec.map(r => r[0])), oN = -Math.max(...D.sec.map(r => r[1]));
      add(ribbon(D.p, y, [[oS, 0.05, oS + 3, meta.water_level - 1.2 - y], [oN - 3, meta.water_level - 1.2 - y, oN, 0.05]]), bankMat);
      // grass-1 (?gr2=1, ?gr2sal=0 off): salt-lake ground cover on the two earth banks of the 七彩 dyke road, above the brine line —
      // NOT a lawn: patchy halophyte clumps (碱蓬 / 盐角草, 4–21 cm; 1–2 species per m², 20–80 % cover over bare crust; 2003 survey,
      // research/nature-refs/VEG.md §5) gated by a 3 m Voronoi-like patch field; olive-green, ~1/3 of the clumps nearest the brine
      // red (betacyanin above ~1 % soil salt). Crossed alpha cards (coverage-preserving mips), 30→70 m hash-thinned fade, out of mirror/AO.
      if (GR2 && Q.get('gr2sal') !== '0' && typeof document !== 'undefined') try {
        let ss = 911; const sr = () => ((ss = (ss * 16807) % 2147483647) / 2147483647);
        const ph = (a, b) => { const x = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return x - Math.floor(x); };
        const patch = (x, z) => { const cx = Math.floor(x / 3), cz = Math.floor(z / 3); let d = 9, h = 0;
          for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) { const ox = ph(cx + i, cz + j), oz = ph(cz + j + 17.3, cx + i + 5.1), e = Math.hypot(cx + i + ox - x / 3, cz + j + oz - z / 3); if (e < d) { d = e; h = ph(cx + i + 3.7, cz + j + 9.1); } }
          return { h, d }; };
        const COV = +(Q.get('gr2salc') ?? 0.5), DEN = +(Q.get('gr2sald') ?? 5), drop = y + 0.05 - (meta.water_level - 1.2), fw = Math.min(1, (y + 0.05 - meta.water_level - 0.08) / drop);
        const segs = []; let acc = 0; for (let i = 1; i < D.p.length; i++) { const L = Math.hypot(D.p[i][0] - D.p[i - 1][0], D.p[i][1] - D.p[i - 1][1]); segs.push([acc, L, i]); acc += L; }
        const items = [];
        // zones [o start, direction, width m, slope?]: the two banks above the brine, plus the flat salt-tolerant edges that a person on the
        // dyke actually sees (loop 1: the bank drops away behind the lawn edge, invisible from the lawn): outer 1.4 m of the S lawn and outer 3 m of the N verge
        const Z = [[oS, 1, 3 * fw, 1], [oN, -1, 3 * fw, 1], [oS, -1, 1.4, 0], [oN, 1, 3, 0]];
        for (const [o0, sgn, wd, slope] of Z) {
          const n = Math.round(acc * wd * DEN);
          for (let k = 0; k < n; k++) { const sv = sr() * acc, t = sr() * (slope ? fw : 1), sg = segs.find(g => sv <= g[0] + g[1]) || segs[segs.length - 1], f = (sv - sg[0]) / sg[1], a0 = D.p[sg[2] - 1], b0 = D.p[sg[2]];
            const tx_ = (b0[0] - a0[0]) / sg[1], tz_ = (b0[1] - a0[1]) / sg[1], o = o0 + sgn * (slope ? 3 : wd) * t, x = a0[0] + (b0[0] - a0[0]) * f - tz_ * o, z = a0[1] + (b0[1] - a0[1]) * f + tx_ * o;
            const pt = patch(x, z); if (pt.h > COV || pt.d > 0.62 + 0.3 * sr()) { sr(); sr(); continue; }
            items.push([x, y + 0.05 - (slope ? drop * t : 0), z, slope ? t : 0.3 * t, 0.45 + sr() * 0.95, sr()]); } }
        const cq = []; for (let k = 0; k < 3; k++) { const pq = new THREE.PlaneGeometry(0.34, 0.24); pq.translate(0, 0.1, 0); pq.rotateY(k * Math.PI / 3); cq.push(pq); }
        const smat = cardFade(new THREE.MeshStandardMaterial({ map: coverageTexture(salineCanvas()), alphaTest: 0.5, alphaToCoverage: true, side: THREE.DoubleSide, roughness: 0.9, color: 0xffffff }),
          +(Q.get('gr2saln') ?? 30), +(Q.get('gr2salf') ?? 70), true, true);
        smat.userData.veg = 'card';   // same canopy grade as the tufts / hedge cards
        const sim = new THREE.InstancedMesh(mergeGeometries(cq), smat, Math.max(1, items.length)), M5 = new THREE.Matrix4(), q5 = new THREE.Quaternion(), c5 = new THREE.Color(), Y5 = new THREE.Vector3(0, 1, 0);
        items.forEach(([x, yy, z, t, sc, hr], i) => { q5.setFromAxisAngle(Y5, hr * 6.283); M5.compose(new THREE.Vector3(x, yy, z), q5, new THREE.Vector3(sc, sc * (0.7 + 0.6 * ((hr * 7.3) % 1)), sc)); sim.setMatrixAt(i, M5);
          const red = t > 0.55 && ((hr * 13.7) % 1) < 0.45; sim.setColorAt(i, red ? c5.setHSL(0.985 + ((hr * 3.1) % 1) * 0.04, 0.42, 0.045 + ((hr * 5.3) % 1) * 0.02) : c5.setHSL(0.17 + ((hr * 3.1) % 1) * 0.07, 0.36 + ((hr * 2.3) % 1) * 0.14, 0.05 + ((hr * 5.3) % 1) * 0.035)); });
        sim.count = items.length; sim.castShadow = false; sim.receiveShadow = true; sim.frustumCulled = false; sim.userData.noAO = true; sim.name = 'sl-vcards'; root.add(sim); mirror.hide.push(sim);
        window.__gr2sal = { clumps: items.length, cov: COV, den: DEN, fw: +fw.toFixed(2), coverage0: smat.map.userData.coverage };
      } catch (e) { console.error('gr2 saline failed', e); }
    } else {
    add(ribbon(D.p, y, [[-hw + 3, 0, hw - 3, 0]], {}), roadMat);
    add(ribbon(D.p, y, [[hw - 3, 0.05, hw, 0.05]]), trackMat);
    add(ribbon(D.p, y, [[-hw, 0.05, -hw + 3, 0.05]]), new THREE.MeshStandardMaterial({ color: 0xcfc8bb, roughness: 0.85 }));
    add(ribbon(D.p, y, [[hw, 0.05, hw + 3, meta.water_level - 1.2 - y], [-hw - 3, meta.water_level - 1.2 - y, -hw, 0.05]]), bankMat); }
    const I = feats.island;
    const islandMat = new THREE.MeshStandardMaterial({ map: tx('dyke_col.jpg', true, 5), color: MAP_FIX ? 0x7a7465 : 0xb9b59d, roughness: 0.95 });
    if (MAP_FIX) {
      islandMat.onBeforeCompile = (sh) => {
        sh.vertexShader = sh.vertexShader
          .replace('#include <common>', '#include <common>\nvarying vec3 vIsP;')
          .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvIsP = (modelMatrix * vec4(transformed, 1.0)).xyz;');
        sh.fragmentShader = sh.fragmentShader
          .replace('#include <common>', '#include <common>\nvarying vec3 vIsP; float isWetSilt;\nfloat isH(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7)))*43758.5453); }\nfloat isN(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.0-2.0*f); return mix(mix(isH(i),isH(i+vec2(1.,0.)),f.x),mix(isH(i+vec2(0.,1.)),isH(i+vec2(1.,1.)),f.x),f.y); }')
          .replace('#include <color_fragment>', `#include <color_fragment>
          {
            float n42 = isN(vIsP.xz / 42.0);
            float n11 = isN(vIsP.xz / 11.0 + 7.3);
            float n3 = isN(vIsP.xz / 3.0 + 19.1);
            vec3 dampMud = vec3(0.085, 0.078, 0.058);
            vec3 drySilt = vec3(0.145, 0.132, 0.098);
            vec3 crustVein = vec3(0.240, 0.222, 0.180);
            vec3 halophyte = vec3(0.055, 0.076, 0.036);
            float wMud = smoothstep(0.24, 0.68, n42 * 0.65 + n11 * 0.35);
            float wSilt = smoothstep(0.35, 0.78, (1.0 - n42) * 0.55 + n11 * 0.45);
            float wCrust = smoothstep(0.70, 0.90, n11 * 0.55 + n3 * 0.45);
            float wSage = smoothstep(0.58, 0.85, n42 * 0.5 + (1.0 - n3) * 0.5);
            isWetSilt = wMud;
            diffuseColor.rgb = mix(diffuseColor.rgb, drySilt, wSilt * 0.45);
            diffuseColor.rgb = mix(diffuseColor.rgb, dampMud, wMud * 0.58);
            diffuseColor.rgb = mix(diffuseColor.rgb, crustVein, wCrust * 0.25);
            diffuseColor.rgb = mix(diffuseColor.rgb, halophyte, wSage * 0.45);
          }`)
          .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
            roughnessFactor = mix(roughnessFactor, 0.50, isWetSilt * 0.65);`);
      };
      islandMat.customProgramCacheKey = () => 'sl-island-mf1';
    }
    const it = new THREE.Mesh(triPoly(I, I.y), islandMat);
    it.name = 'sl-island';
    it.receiveShadow = true; root.add(it);
    const iw = new THREE.Mesh(walls(I.p, meta.water_level - 1.2, I.y), bankMat); root.add(iw);
    add(ribbon(feats.ringroad.p, I.y + 0.04, [[-3.5, 0, 3.5, 0]]), roadMat);
    if (MAP_FIX && I?.p?.length > 3) {
      const iVegPts = [];
      let ivSeed = 9311;
      const ivRnd = () => ((ivSeed = (ivSeed * 16807) % 2147483647) / 2147483647);
      const rp = feats.ringroad?.p || [];
      for (let k = 0; k < rp.length - 1 && iVegPts.length < 40; k++) {
        const [ax, az] = rp[k], [bx, bz] = rp[k + 1];
        const L = Math.hypot(bx - ax, bz - az);
        if (L < 3) continue;
        const nx = -(bz - az) / L, nz = (bx - ax) / L;
        const step = Math.max(12, L / 3);
        for (let d = 6; d < L && iVegPts.length < 40; d += step) {
          const px = ax + ((bx - ax) * d) / L + nx * (10 + ivRnd() * 14) * (ivRnd() < 0.5 ? 1 : -1);
          const pz = az + ((bz - az) * d) / L + nz * (10 + ivRnd() * 14) * (ivRnd() < 0.5 ? 1 : -1);
          if (inPoly(px, pz, I.p)) iVegPts.push([px, I.y, pz, 0.85 + ivRnd() * 0.75]);
        }
      }
      let ix0 = Infinity, ix1 = -Infinity, iz0 = Infinity, iz1 = -Infinity;
      for (const [px, pz] of I.p) { if (px < ix0) ix0 = px; if (px > ix1) ix1 = px; if (pz < iz0) iz0 = pz; if (pz > iz1) iz1 = pz; }
      for (let gx = ix0 + 18; gx < ix1 - 18 && iVegPts.length < 95; gx += 28) {
        for (let gz = iz0 + 18; gz < iz1 - 18 && iVegPts.length < 95; gz += 28) {
          const px = gx + (ivRnd() - 0.5) * 20;
          const pz = gz + (ivRnd() - 0.5) * 20;
          if (!inPoly(px, pz, I.p)) continue;
          if (ivRnd() < 0.58) continue;
          iVegPts.push([px, I.y, pz, 0.85 + ivRnd() * 0.80]);
        }
      }
      if (iVegPts.length) {
        const iVeg = createClusteredTreeGroup(
          iVegPts.map(([x, yy, z, sc]) => [x, yy - 0.1, z, sc * 0.95]),
          { name: 'sl-island-veg', seed: 9311, tones: [0x4b5f3d, 0x5d6e47, 0x425437, 0x67724c], noAO: true, receiveShadow: true }
        );
        if (iVeg) root.add(iVeg);
      }
    }
    if (MAP_FIX) {
      const rockPts = [], reedPts = [];
      let es = 5507;
      const ernd = () => ((es = (es * 16807) % 2147483647) / 2147483647);
      const sampleRing = (poly, step, outOff, pushRock, pushReed) => {
        if (!poly || poly.length < 3) return;
        for (let k = 0; k < poly.length; k++) {
          const [ax, az] = poly[k], [bx, bz] = poly[(k + 1) % poly.length];
          const L = Math.hypot(bx - ax, bz - az);
          if (L < 2) continue;
          const nx = -(bz - az) / L, nz = (bx - ax) / L;
          for (let d = 0; d < L; d += step) {
            const px = ax + ((bx - ax) * d) / L + nx * outOff;
            const pz = az + ((bz - az) * d) / L + nz * outOff;
            if (pushRock && rockPts.length < 150 && ernd() < 0.72) {
              rockPts.push([px + (ernd() - 0.5) * 3.0, WL + 0.04 + ernd() * 0.22, pz + (ernd() - 0.5) * 3.0, 0.75 + ernd() * 1.15]);
            }
            if (pushReed && reedPts.length < 320 && ernd() < 0.85) {
              reedPts.push([px + (ernd() - 0.5) * 3.5, WL + 0.03 + ernd() * 0.24, pz + (ernd() - 0.5) * 3.5, 0.8 + ernd() * 0.75]);
            }
          }
        }
      };
      sampleRing(I?.p, 22, 0.8, true, true);
      sampleRing(feats.platform?.p, 14, 1.4, true, true);
      if (feats.ringroad?.p?.length >= 2) {
        const rp = feats.ringroad.p;
        for (let k = 0; k < rp.length - 1; k++) {
          const [ax, az] = rp[k], [bx, bz] = rp[k + 1];
          const L = Math.hypot(bx - ax, bz - az);
          if (L < 3) continue;
          const nx = -(bz - az) / L, nz = (bx - ax) / L;
          for (let d = 6; d < L && reedPts.length < 460; d += 16) {
            for (const s of [-1, 1]) {
              const px = ax + ((bx - ax) * d) / L + nx * s * (5.0 + ernd() * 4.5);
              const pz = az + ((bz - az) * d) / L + nz * s * (5.0 + ernd() * 4.5);
              if (inPoly(px, pz, I.p) && reedPts.length < 460) reedPts.push([px, I.y + 0.02, pz, 0.8 + ernd() * 0.7]);
            }
          }
        }
      }
      if (D?.p?.length >= 2) {
        const halfD = (D.sec ? Math.max(...D.sec.map(r => Math.abs(r[1]))) : hw) + 1.8;
        for (let k = 0; k + 1 < D.p.length; k++) {
          const [ax, az] = D.p[k], [bx, bz] = D.p[k + 1];
          const L = Math.hypot(bx - ax, bz - az);
          if (L < 4) continue;
          const nx = -(bz - az) / L, nz = (bx - ax) / L;
          for (let d = 12; d < L; d += 26) {
            for (const s of [-1, 1]) {
              const px = ax + ((bx - ax) * d) / L + nx * s * halfD;
              const pz = az + ((bz - az) * d) / L + nz * s * halfD;
              if (rockPts.length < 150 && ernd() < 0.55) rockPts.push([px, WL + 0.05 + ernd() * 0.20, pz, 0.65 + ernd() * 0.85]);
              if (reedPts.length < 460 && ernd() < 0.78) reedPts.push([px + (ernd() - 0.5) * 2.5, WL + 0.03 + ernd() * 0.20, pz + (ernd() - 0.5) * 2.5, 0.75 + ernd() * 0.7]);
            }
          }
        }
      }
      if (rockPts.length) {
        const rGeo = new THREE.DodecahedronGeometry(0.65, 1);
        const rp = rGeo.attributes.position;
        for (let i = 0; i < rp.count; i++) {
          const vx = rp.getX(i), vy = rp.getY(i), vz = rp.getZ(i);
          const n = 0.86 + 0.26 * Math.sin(vx * 4.3 + vz * 3.7) * Math.cos(vy * 5.1);
          rp.setXYZ(i, vx * n, vy * n, vz * n);
        }
        rGeo.computeVertexNormals();
        const rMesh = new THREE.InstancedMesh(rGeo, new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.90 }), rockPts.length);
        rMesh.name = 'sl-shore-boulders';
        const rTones = [0x6f6c64, 0x5c5a54, 0x7a7467, 0x52514d];
        const M4 = new THREE.Matrix4(), Q4 = new THREE.Quaternion(), S3 = new THREE.Vector3(), P3 = new THREE.Vector3(), C3 = new THREE.Color(), YAX = new THREE.Vector3(0, 1, 0);
        rockPts.forEach(([x, yy, z, sc], idx) => {
          Q4.setFromAxisAngle(YAX, ernd() * Math.PI * 2);
          S3.set(sc * (0.9 + ernd() * 0.5), sc * (0.55 + ernd() * 0.30), sc * (0.9 + ernd() * 0.5));
          P3.set(x, yy, z);
          M4.compose(P3, Q4, S3);
          rMesh.setMatrixAt(idx, M4);
          rMesh.setColorAt(idx, C3.setHex(rTones[idx % rTones.length]));
        });
        rMesh.instanceMatrix.needsUpdate = true;
        if (rMesh.instanceColor) rMesh.instanceColor.needsUpdate = true;
        rMesh.castShadow = false; rMesh.receiveShadow = true; rMesh.userData.noAO = true;
        root.add(rMesh);
      }
      if (reedPts.length) {
        const planes = [];
        for (let k = 0; k < 3; k++) {
          const pg = new THREE.PlaneGeometry(1.15, 1.15);
          pg.translate(0, 0.54, 0);
          pg.rotateY((k * Math.PI) / 3);
          planes.push(pg);
        }
        const reedGeo = mergeGeometries(planes);
        const reedMat = new THREE.MeshStandardMaterial({
          map: tuftTexture(128, 73),
          color: 0xffffff,
          alphaTest: 0.38,
          alphaToCoverage: true,
          side: THREE.DoubleSide,
          roughness: 0.90,
        });
        windSway(reedMat, 'card');
        const reedMesh = new THREE.InstancedMesh(reedGeo, reedMat, reedPts.length);
        reedMesh.name = 'sl-shore-reeds';
        const reedTones = [0x767c46, 0x8c844c, 0x5d6d3b, 0x7a3832, 0x6b4536];
        const M4 = new THREE.Matrix4(), Q4 = new THREE.Quaternion(), S3 = new THREE.Vector3(), P3 = new THREE.Vector3(), C3 = new THREE.Color(), YAX = new THREE.Vector3(0, 1, 0);
        reedPts.forEach(([x, yy, z, sc], idx) => {
          Q4.setFromAxisAngle(YAX, ernd() * Math.PI * 2);
          S3.set(sc, sc * (0.85 + ernd() * 0.45), sc);
          P3.set(x, yy, z);
          M4.compose(P3, Q4, S3);
          reedMesh.setMatrixAt(idx, M4);
          reedMesh.setColorAt(idx, C3.setHex(reedTones[idx % reedTones.length]));
        });
        reedMesh.instanceMatrix.needsUpdate = true;
        if (reedMesh.instanceColor) reedMesh.instanceColor.needsUpdate = true;
        reedMesh.castShadow = false; reedMesh.receiveShadow = true; reedMesh.userData.noAO = true;
        root.add(reedMesh);
      }
      // Near-shore salt crystal crust clusters along causeway and central mud island waterlines
      const crystPts = [];
      for (let i = 0; i < rockPts.length && crystPts.length < 420; i++) {
        const [rx, , rz] = rockPts[i];
        crystPts.push([rx + (ernd() - 0.5) * 4.4, WL + 0.015 + ernd() * 0.085, rz + (ernd() - 0.5) * 4.4, 1.0 + ernd() * 1.1]);
        if (crystPts.length < 420 && ernd() < 0.72) {
          crystPts.push([rx + (ernd() - 0.5) * 6.0, WL + 0.015 + ernd() * 0.075, rz + (ernd() - 0.5) * 6.0, 0.85 + ernd() * 1.05]);
        }
      }
      if (feats.island?.p?.length >= 3) {
        const ip = feats.island.p;
        for (let k = 0; k < ip.length - 1 && crystPts.length < 420; k++) {
          const [ax, az] = ip[k], [bx, bz] = ip[k + 1];
          const L = Math.hypot(bx - ax, bz - az);
          for (let d = 6; d < L && crystPts.length < 420; d += 10 + ernd() * 8) {
            const cx = ax + ((bx - ax) * d) / L + (ernd() - 0.5) * 3.0;
            const cz = az + ((bz - az) * d) / L + (ernd() - 0.5) * 3.0;
            crystPts.push([cx, WL + 0.015 + ernd() * 0.085, cz, 1.05 + ernd() * 1.25]);
          }
        }
      }
      if (crystPts.length) {
        const cGeo = new THREE.OctahedronGeometry(0.58, 1);
        const cp = cGeo.attributes.position;
        for (let i = 0; i < cp.count; i++) {
          const vx = cp.getX(i), vy = cp.getY(i), vz = cp.getZ(i);
          const n = 0.80 + 0.34 * Math.sin(vx * 5.7 + vz * 4.9) * Math.cos(vy * 3.1);
          cp.setXYZ(i, vx * n, vy * 0.18 * n, vz * n);
        }
        cGeo.computeVertexNormals();
        const cMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.28, metalness: 0.08 });
        const crystMesh = new THREE.InstancedMesh(cGeo, cMat, crystPts.length);
        crystMesh.name = 'sl-salt-crystals';
        const cTones = [0xf7f5ef, 0xeee9df, 0xf8ece5, 0xe6e2d8];
        const M4 = new THREE.Matrix4(), Q4 = new THREE.Quaternion(), S3 = new THREE.Vector3(), P3 = new THREE.Vector3(), C3 = new THREE.Color(), YAX = new THREE.Vector3(0, 1, 0);
        crystPts.forEach(([x, yy, z, sc], idx) => {
          Q4.setFromAxisAngle(YAX, ernd() * Math.PI * 2);
          S3.set(sc * (1.1 + ernd() * 0.9), sc * (0.75 + ernd() * 0.5), sc * (1.05 + ernd() * 0.85));
          P3.set(x, yy, z);
          M4.compose(P3, Q4, S3);
          crystMesh.setMatrixAt(idx, M4);
          crystMesh.setColorAt(idx, C3.setHex(cTones[idx % cTones.length]));
        });
        crystMesh.instanceMatrix.needsUpdate = true;
        if (crystMesh.instanceColor) crystMesh.instanceColor.needsUpdate = true;
        crystMesh.castShadow = false; crystMesh.receiveShadow = true; crystMesh.userData.noAO = true;
        root.add(crystMesh);
      }
      if (feats.ringroad?.p?.length >= 2) {
        const railGeos = [];
        const rp = feats.ringroad.p;
        for (let k = 0; k < rp.length - 1; k++) {
          const [ax, az] = rp[k], [bx, bz] = rp[k + 1];
          const L = Math.hypot(bx - ax, bz - az);
          if (L < 3) continue;
          const nx = -(bz - az) / L, nz = (bx - ax) / L;
          const ang = -Math.atan2(bz - az, bx - ax);
          const ox = nx * 4.2, oz = nz * 4.2;
          const bar = new THREE.BoxGeometry(L, 0.07, 0.07);
          bar.rotateY(ang);
          bar.translate((ax + bx) * 0.5 + ox, I.y + 0.84, (az + bz) * 0.5 + oz);
          railGeos.push(bar.toNonIndexed());
          for (let d = 0; d <= L; d += 8) {
            const post = new THREE.BoxGeometry(0.08, 0.86, 0.08);
            post.translate(ax + ((bx - ax) * d) / L + ox, I.y + 0.43, az + ((bz - az) * d) / L + oz);
            railGeos.push(post.toNonIndexed());
          }
        }
        if (railGeos.length) {
          const rlm = new THREE.Mesh(mergeGeometries(railGeos), new THREE.MeshStandardMaterial({ color: 0x4b5158, roughness: 0.62, metalness: 0.35 }));
          rlm.name = 'sl-island-rail';
          rlm.castShadow = false; rlm.receiveShadow = true; rlm.userData.noAO = true;
          root.add(rlm);
        }
      }
    }
    // 彩虹门 r4: white double-rib arch (offline reference): two flat rectangular-section ribs (≈2.2 m wide, 0.9 m deep) on a
    // near-elliptical line, the inner rib lower and 5 m behind, tied by vertical plates near both feet, on low red plinths.
    // Span/rise 【估】 as r1 (?arch=r3 → round tubes).
    const A = feats.arch; const p0 = D.p[0], p1 = D.p[Math.min(3, D.p.length - 1)];
    const dx = p1[0] - p0[0], dz = p1[1] - p0[1], L = Math.hypot(dx, dz), ax = -dz / L, az = dx / L, ux = dx / L, uz = dz / L;
    const archFallback = new THREE.Group();
    archFallback.name = 'sl-arch-fallback';
    root.add(archFallback);
    const archMat = new THREE.MeshStandardMaterial({ color: 0xf3f3f0, roughness: 0.35, metalness: 0.1 });
    if (Q.get('arch') === 'r3') {
      for (const [span, rise, off, r] of [[A.span, A.rise, 0, 0.9], [A.span * 0.62, A.rise * 0.72, 4.5, 0.6]]) {
        const pts = []; for (let i = 0; i <= 40; i++) { const t = i / 40, s = (t - 0.5) * span; pts.push(new THREE.Vector3(A.x + ax * s + dx / L * off, y + rise * (1 - Math.pow(2 * t - 1, 2)), A.z + az * s + dz / L * off)); }
        const m = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 80, r, 10, false), archMat); m.castShadow = true; archFallback.add(m); }
    } else try {
      const rib = (span, rise, off, W, Tk) => {   // swept rectangle: W across (along the road axis u), Tk in the arch plane
        const N = 64, v = [], idx = [], P = [];
        for (let i = 0; i <= N; i++) { const th = Math.PI * i / N, s2 = -Math.cos(th) * span / 2, h = Math.pow(Math.sin(th), 0.82) * rise; P.push([s2, h]); }
        for (let i = 0; i <= N; i++) { const [s2, h] = P[i], [sa, ha] = P[Math.max(i - 1, 0)], [sb, hb] = P[Math.min(i + 1, N)];
          let nx_ = -(hb - ha), ny_ = sb - sa; const l = Math.hypot(nx_, ny_) || 1; nx_ /= l; ny_ /= l;   // in-plane normal (outward)
          for (const [o, d] of [[-W / 2, -Tk / 2], [W / 2, -Tk / 2], [W / 2, Tk / 2], [-W / 2, Tk / 2]]) { const ss = s2 + nx_ * d, hh = h + ny_ * d;
            v.push(A.x + ax * ss + ux * (off + o), y + Math.max(hh, 0), A.z + az * ss + uz * (off + o)); } }
        for (let i = 0; i < N; i++) for (let f = 0; f < 4; f++) { const a = i * 4 + f, b = i * 4 + (f + 1) % 4, c = a + 4, d = b + 4; idx.push(a, b, d, a, d, c); }
        const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); g.setIndex(idx); const ng = g.toNonIndexed(); ng.computeVertexNormals(); return ng; };
      const geos = [rib(A.span, A.rise, 0, 2.2, 0.9), rib(A.span * 0.86, A.rise * 0.84, 5.0, 1.6, 0.7)];
      // tie struts near both feet (slender twin vertical tubes + cross-beams under MAP_FIX) and plinths
      for (const sd of [-1, 1]) for (const [fr, hh] of [[0.40, 7], [0.33, 4.5]]) {
        const s2 = sd * A.span * fr;
        if (MAP_FIX) {
          const yaw = -Math.atan2(uz, ux);
          for (const offT of [0.5, 4.5]) {
            const st = new THREE.CylinderGeometry(0.18, 0.22, hh, 10);
            st.translate(A.x + ax * s2 + ux * offT, y + hh / 2 + 0.35, A.z + az * s2 + uz * offT);
            const sn = st.toNonIndexed(); sn.deleteAttribute('uv'); geos.push(sn);
          }
          for (const yf of [0.45, 0.88]) {
            const cb = new THREE.BoxGeometry(4.0, 0.24, 0.26);
            cb.rotateY(yaw);
            cb.translate(A.x + ax * s2 + ux * 2.5, y + hh * yf + 0.35, A.z + az * s2 + uz * 2.5);
            const cn = cb.toNonIndexed(); cn.deleteAttribute('uv'); geos.push(cn);
          }
        } else {
          const b = new THREE.BoxGeometry(0.5, hh, 5.0);
          b.rotateY(-Math.atan2(uz, ux));
          b.translate(A.x + ax * s2 + ux * 2.5, y + hh / 2 + 1.0, A.z + az * s2 + uz * 2.5);
          const bn = b.toNonIndexed(); bn.deleteAttribute('uv'); geos.push(bn);
        }
      }
      const am = new THREE.Mesh(mergeGeometries(geos), archMat); am.castShadow = am.receiveShadow = true; am.name = 'sl-arch'; archFallback.add(am);
      const plMat = new THREE.MeshStandardMaterial({ color: 0xb8574a, roughness: 0.8 });
      for (const sd of [-1, 1]) {
        const b = new THREE.Mesh(MAP_FIX ? new THREE.BoxGeometry(7.2, 0.45, 4.6) : new THREE.BoxGeometry(5, 0.4, 9), plMat);
        b.rotation.y = -Math.atan2(uz, ux);
        b.position.set(A.x + ax * sd * A.span / 2 + ux * 2.5, y + (MAP_FIX ? 0.225 : 0.2), A.z + az * sd * A.span / 2 + uz * 2.5);
        b.receiveShadow = true; archFallback.add(b);
      }
    } catch (e) { console.error('saltlake r4 arch failed', e); }
    const SL_ARCH_GLB = Q.get('slglb') !== '0' && MAP_FIX;
    if (typeof window !== 'undefined') window.__slLandmarksGLB = window.__slLandmarksGLB || { yizhan: false, arch: false };
    if (SL_ARCH_GLB) {
      window.__yhPending = (window.__yhPending || 0) + 1;
      const archLoader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
      loadGLBCached(archLoader, import.meta.env.BASE_URL + 'models/landmarks/sl_rainbow_arch.glb', { cache: true, retries: 2 })
        .then((g) => {
          const glbRoot = g.scene;
          glbRoot.name = 'sl-rainbow-arch-glb';
          glbRoot.position.set(A.x, y, A.z);
          glbRoot.rotation.y = Math.atan2(ux, uz);
          glbRoot.traverse((o) => {
            if (!o.isMesh || !o.material) return;
            o.castShadow = true;
            o.receiveShadow = true;
            if (o.material.map) o.material.map.anisotropy = 8;
            const n = o.material.name || '';
            if (SL_NIGHT && /sl_arch_rainbow_led/i.test(n)) {
              if (o.material.map) o.material.emissiveMap = o.material.map;
              o.material.emissive = new THREE.Color(0xffffff);
              o.material.emissiveIntensity = 0;
              platformNightMats.push({ mat: o.material, maxI: 1.85 });
            } else if (SL_NIGHT && /sl_arch_crown_sign/i.test(n)) {
              if (o.material.map) o.material.emissiveMap = o.material.map;
              o.material.emissive = new THREE.Color(0xeef6ff);
              o.material.emissiveIntensity = 0;
              platformNightMats.push({ mat: o.material, maxI: 1.45 });
            } else if (SL_NIGHT && /sl_arch_steel/i.test(n)) {
              o.material.emissive = new THREE.Color(0xd6e4ff);
              o.material.emissiveIntensity = 0;
              platformNightMats.push({ mat: o.material, maxI: 0.16 });
            }
          });
          root.remove(archFallback);
          root.add(glbRoot);
          ctx.lighting?.register?.(glbRoot);
          if (typeof window !== 'undefined') window.__slLandmarksGLB.arch = true;
          lastSlNight = -1;
        })
        .catch((e) => console.warn('sl_rainbow_arch.glb load failed, keeping procedural fallback:', e?.message || e))
        .finally(() => { window.__yhPending = Math.max(0, (window.__yhPending || 1) - 1); });
    }
  }

  // ---------- buildings (Overture footprints + GloBFP heights; white walls, grey flat roofs) ----------
  {
    const wallsG = [], roofs = [];
    // r12: per-building facade style (facades.json 'strip' block, ?fac=0 → r11 shared bay): uv → (bays, floors) of the style,
    // aFac + wall colour as attributes, material = the city atlas (facades.js)
    const FAC = Q.get('fac') !== '0' && Q.get('slfac') !== '0' ? await fj('../facades.json').catch(() => null) : null;
    blds.b.forEach((b, i) => { const y0 = b.y - 1, y1 = b.y + b.h, g = walls(b.p, y0, y1); roofs.push(triPoly({ p: b.p, h: [] }, y1));
      const f = FAC && facadeFor(FAC, 'strip', i, blds.b.length);
      if (f) { const fl = f.floor || Math.max(2.5, b.h), uv = g.attributes.uv, n = uv.count, af = new Float32Array(n * 2), col = new Float32Array(n * 3), cc = new THREE.Color(f.color);
        for (let q = 0; q < n; q++) { uv.setXY(q, uv.getX(q) / f.bay, (uv.getY(q) - b.y) / fl); af[q * 2] = f.s; af[q * 2 + 1] = f.shop; col[q * 3] = cc.r; col[q * 3 + 1] = cc.g; col[q * 3 + 2] = cc.b; }
        g.setAttribute('aFac', new THREE.BufferAttribute(af, 2)); g.setAttribute('color', new THREE.BufferAttribute(col, 3)); }
      wallsG.push(g); });
    if (wallsG.length && FAC && wallsG.every(g => g.attributes.aFac)) {
      const fm = applyFacadeAtlas(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.82, side: THREE.DoubleSide, vertexColors: true }));
      const wm = new THREE.Mesh(mergeGeometries(wallsG), fm);
      const rm = new THREE.Mesh(mergeGeometries(roofs), new THREE.MeshStandardMaterial({ color: 0x9fa3a6, roughness: 0.7 }));
      for (const m of [wm, rm]) { m.castShadow = m.receiveShadow = true; root.add(m); }
    } else if (wallsG.length) {
      // r11: facades — the shared residential bay (materials.js facadeTexture: 3.4 m bay × 3 m floor, window + sill) on the
      // walls() uv (metres along × world y), so storeys line up across neighbours (?slfac=0 → r10 plain white walls)
      const fm = new THREE.MeshStandardMaterial({ color: 0xe8e5de, roughness: 0.8, side: THREE.DoubleSide });
      if (Q.get('slfac') !== '0') { const ft = facadeTexture(); ft.repeat.set(1 / 3.4, 1 / 3); fm.map = ft; fm.color.set(0xf4f1ea); }
      const wm = new THREE.Mesh(mergeGeometries(wallsG), fm);
      const rm = new THREE.Mesh(mergeGeometries(roofs), new THREE.MeshStandardMaterial({ color: 0x9fa3a6, roughness: 0.7 }));
      for (const m of [wm, rm]) { m.castShadow = m.receiveShadow = true; root.add(m); }
    }
  }

  // ---------- 池神庙 + 中禁门 silhouettes (north shore; round 1b) ----------
  // Positions: 三大殿 110.99943E 35.00831N, 中禁门 110.99764E 35.00864N (assets/saltlake/REPORT.md). Massing only, from
  // public photos/aerials: high brick terrace on the 卧云岗 lake bank, three single-eave hip-gable halls side by side facing
  // the lake (south), dark grey tile roofs, red-brown walls. All dimensions 【估】; detail model is a later round.
  if (Q.get('slt') !== '0' && !ctx.hideChishenMiao) {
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
      if (Q.get('sdd') === '0') for (const [dx, w, d, hw, hr] of [[-36, 24, 16, 7.0, 7.5], [0, 27, 17, 7.8, 8.4], [36, 24, 16, 7.0, 7.5]]) {
        box(w + 4, 1.0, d + 4, brick, x + dx, ty, z);                                   // 台基
        box(w, hw, d, wallR, x + dx, ty + 1.0, z);                                      // walls / colonnade mass
        const r = new THREE.Mesh(hip(w, d, hr, 2.6), tile); r.position.set(x + dx, ty + 1.0 + hw, z); r.castShadow = true; temple.add(r);
      } else {
        // r13: 三大殿 from the official description (盐湖区文物保护中心 via 山西新闻网 2024-11-15; 百度百科 池神庙及盐池禁墙):
        // three halls in one east–west row on a common 月台, near-square plans — 中殿 21.43 × 21.20 m, 东/西殿 18.26 × 17.74 m
        // (台明) — 面阔三间 with 周围廊, 重檐歇山 roofs (筒板布瓦, 黄绿蓝琉璃剪边), eaves of neighbours interlocking (勾心斗角).
        // Heights / eave depths / colours (sRGB numbers) are 【估】 from public photos (red columns + walls, grey tile, green/
        // yellow glazed borders). ?sdd=0 → the r1b massing.
        const glazeG = new THREE.MeshStandardMaterial({ color: 0x3f7a5c, roughness: 0.35 }), glazeY = new THREE.MeshStandardMaterial({ color: 0xc49a3a, roughness: 0.35 });
        const xieshan = (w, d, h, ov) => {   // 歇山: hip skirt to h1, vertical 山花 gables at ±W1, ridge along x; base y = 0
          const W = w / 2 + ov, D = d / 2 + ov, h1 = h * 0.45, D1 = D * (1 - h1 / h), W1 = W - (D - D1) * 0.9;
          const v = [], q = (a, b, c, e) => v.push(...a, ...b, ...c, ...a, ...c, ...e);
          q([-W, 0, D], [W, 0, D], [W1, h1, D1], [-W1, h1, D1]);
          q([W, 0, -D], [-W, 0, -D], [-W1, h1, -D1], [W1, h1, -D1]);
          q([W, 0, D], [W, 0, -D], [W1, h1, -D1], [W1, h1, D1]); q([-W, 0, -D], [-W, 0, D], [-W1, h1, D1], [-W1, h1, -D1]);
          q([-W1, h1, D1], [W1, h1, D1], [W1, h, 0], [-W1, h, 0]); q([W1, h1, -D1], [-W1, h1, -D1], [-W1, h, 0], [W1, h, 0]);
          v.push(W1, h1, -D1, W1, h1, D1, W1, h, 0, -W1, h1, D1, -W1, h1, -D1, -W1, h, 0);   // 山花
          const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); g.computeVertexNormals(); return g; };
        const skirt = (w, d, ov, rise) => {   // 下檐: sloped ring from the body wall out to the eave line
          const W = w / 2, D = d / 2, Wo = W + ov, Do = D + ov, v = [], q = (a, b, c, e) => v.push(...a, ...b, ...c, ...a, ...c, ...e);
          q([-Wo, 0, Do], [Wo, 0, Do], [W, rise, D], [-W, rise, D]); q([Wo, 0, -Do], [-Wo, 0, -Do], [-W, rise, -D], [W, rise, -D]);
          q([Wo, 0, Do], [Wo, 0, -Do], [W, rise, -D], [W, rise, D]); q([-Wo, 0, -Do], [-Wo, 0, Do], [-W, rise, D], [-W, rise, -D]);
          const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); g.computeVertexNormals(); return g; };
        const add = (g, mat, px, py, pz) => { const m = new THREE.Mesh(g, mat); m.position.set(px, py, pz); m.castShadow = m.receiveShadow = true; temple.add(m); };
        box(21.43 + 18.26 * 2 + 8, 0.6, 26, brick, x, ty, z + 2);                      // 月台 (common platform) 【估】
        for (const [dx, w, d, k] of [[-20.6, 18.26, 17.74, 0.9], [0, 21.43, 21.20, 1], [20.6, 18.26, 17.74, 0.9]]) {
          const X = x + dx, y0 = ty + 0.6, bw = w - 3.2, bd = d - 3.2;                  // 台明 → body inside the 周围廊 (廊深 1.6 m 【估】)
          box(w, 1.2 * k, d, brick, X, y0, z);                                         // 台明
          box(bw, 4.6 * k, bd, wallR, X, y0 + 1.2 * k, z);                             // 下层 (walls + columns)
          for (const sx of [-1, 1]) for (const sz of [-1, 1]) box(0.5, 4.6 * k, 0.5, wallR, X + sx * (w / 2 - 0.6), y0 + 1.2 * k, z + sz * (d / 2 - 0.6));   // 廊柱 at the corners
          const ye = y0 + (1.2 + 4.6) * k;
          add(skirt(bw * 0.78, bd * 0.78, (w - bw * 0.78) / 2 + 1.4, 1.5 * k), tile, X, ye, z);   // 下檐
          box(w + 2.8, 0.25, 0.7, glazeG, X, ye - 0.1, z + d / 2 + 1.05); box(w + 2.8, 0.25, 0.7, glazeG, X, ye - 0.1, z - d / 2 - 1.05);   // 剪边 (eave borders)
          box(bw * 0.78, 2.4 * k, bd * 0.78, wallR, X, ye + 1.2 * k, z);              // 上层 body (斗栱 band)
          add(xieshan(bw * 0.78, bd * 0.78, 6.2 * k, 2.4), tile, X, ye + 3.6 * k, z);  // 上檐 歇山
          box(bw * 0.78 * 0.62, 0.55, 0.45, glazeY, X, ye + 3.6 * k + 6.2 * k - 0.15, z);   // 正脊 (glazed ridge)
        }
      }
    }
    { const [x, z] = ll(110.99764, 35.00864), g0 = hAt(x, z);
      box(16, 1.0, 9, brick, x, g0, z); box(14, 6.0, 7, wallR, x, g0 + 1.0, z);
      const r = new THREE.Mesh(hip(14, 7, 4.6, 1.8), tile); r.position.set(x, g0 + 7.0, z); r.castShadow = true; temple.add(r); }
    // r6 perf: 14 boxes/roofs → one mesh per material (3 draws), seen only from 1–2.5 km
    if (Q.get('templemerge') !== '0') { temple.updateMatrixWorld(true); const by = new Map();
      for (const m of temple.children) { const g = m.geometry.index ? m.geometry.toNonIndexed() : m.geometry.clone(); g.applyMatrix4(m.matrix); for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal') g.deleteAttribute(k);
        (by.get(m.material) || by.set(m.material, []).get(m.material)).push(g); }
      temple.clear(); for (const [mat, gs] of by) { const mm = new THREE.Mesh(mergeGeometries(gs), mat); mm.castShadow = mm.receiveShadow = true; temple.add(mm); } }
    root.add(temple);
  }
  // PR #101: Mount Blender 5.3 PBR 中禁门 (independent of ctx.hideChishenMiao which only hides the old 三大殿 block)
  if (Q.get('slt') !== '0' && Q.get('csglb') !== '0' && MAP_FIX) {
    const O2 = meta.origin, LAT2 = O2.lat, MX2 = Math.cos(LAT2 * Math.PI / 180) * 111320, MY2 = 110574 + (111694 - 110574) * Math.sin(LAT2 * Math.PI / 180) ** 2;
    const zx = (110.99764 - O2.lon) * MX2, zz = -(35.00864 - LAT2) * MY2, zy = (ctx.heightAt || (() => 0))(zx, zz);
    const zjmLoader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
    window.__yhPending = (window.__yhPending || 0) + 1;
    loadGLBCached(zjmLoader, import.meta.env.BASE_URL + 'models/landmarks/chishen_zhongjinmen.glb', { cache: true, retries: 2 })
      .then((g) => {
        const glbRoot = g.scene;
        glbRoot.name = 'chishen-zhongjinmen-glb';
        glbRoot.position.set(zx, zy, zz);
        glbRoot.rotation.y = 0;
        glbRoot.traverse((o) => {
          if (!o.isMesh || !o.material) return;
          o.castShadow = true; o.receiveShadow = true;
          const m = o.material;
          if (m.map) m.map.anisotropy = 8;
          const mn = m.name || '';
          if (SL_NIGHT && /^cs_lattice/i.test(mn)) {
            if (m.map) m.emissiveMap = m.map; m.emissive = new THREE.Color(0xffbe6b); m.emissiveIntensity = 0;
            platformNightMats.push({ mat: m, maxI: 0.85 });
          } else if (SL_NIGHT && /^cs_plaque_zhongjinmen/i.test(mn)) {
            if (m.map) m.emissiveMap = m.map; m.emissive = new THREE.Color(0xffdfa0); m.emissiveIntensity = 0;
            platformNightMats.push({ mat: m, maxI: 1.25 });
          } else if (SL_NIGHT && /^cs_lantern/i.test(mn)) {
            m.emissive = new THREE.Color(0xe63b14); m.emissiveIntensity = 0;
            platformNightMats.push({ mat: m, maxI: 0.95 });
          } else if (SL_NIGHT && /^cs_dougong/i.test(mn)) {
            if (m.map) m.emissiveMap = m.map; m.emissive = new THREE.Color(0xffbe68); m.emissiveIntensity = 0;
            platformNightMats.push({ mat: m, maxI: 0.40 });
          } else if (SL_NIGHT && /^cs_vermilion/i.test(mn)) {
            if (m.map) m.emissiveMap = m.map; m.emissive = new THREE.Color(0xd95838); m.emissiveIntensity = 0;
            platformNightMats.push({ mat: m, maxI: 0.22 });
          }
        });
        root.add(glbRoot);
        ctx.lighting?.register?.(glbRoot);
        if (typeof window !== 'undefined') window.__zhongjinmenLoaded = true;
        lastSlNight = -1;
      })
      .catch((e) => console.warn('chishen_zhongjinmen.glb load failed:', e?.message || e))
      .finally(() => { window.__yhPending = Math.max(0, (window.__yhPending || 1) - 1); });
  }

  // ---------- cumulus deck (round-1 "worst gap" fix: the mirror had no clouds to reflect) ----------
  // A lit, alpha-mapped plane at ~1.8 km: shows in the sky AND in the planar reflection, so the brine gets the bright
  // cloud highlights + local contrast of the target film. Tileable fbm (integer-frequency value noise), 9 km tile.
  // Opt-out ?slc=0. Cover 0.45 【估, from target stills】. Scene-level look (sky) belongs to lighting.js; this is
  // only active with ?sl=1 and is a proposal to move there.
  let cuDeck = null;
  if (Q.get('slc') !== '0') {
    const S = 256, a = new Uint8Array(S * S * 4); let sd = 3; const rnd = () => ((sd = (sd * 16807) % 2147483647) / 2147483647);
    const oct = [[4, 0.5], [8, 0.25], [16, 0.14], [32, 0.07], [64, 0.04]].map(([f, w]) => { const g = new Float32Array(f * f); for (let i = 0; i < g.length; i++) g[i] = rnd(); return [f, w, g]; });
    const sm = (t) => t * t * (3 - 2 * t), cover = +(Q.get('cloud') || 0.55), CSOFT = +(Q.get('cloudsoft') || 0.3);   // r8 c1: .45/.18 → .55/.3 (FLIP neutral, more cloud in the basin mirror like the target)   // r8: ?cloudsoft= edge width of the deck mask
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { let v = 0;
      for (const [f, w, g] of oct) { const fx = x / S * f, fy = y / S * f, x0 = Math.floor(fx), y0 = Math.floor(fy), tx = sm(fx - x0), ty = sm(fy - y0);
        const G = (i, j) => g[((j % f) + f) % f * f + ((i % f) + f) % f];
        v += w * ((G(x0, y0) * (1 - tx) + G(x0 + 1, y0) * tx) * (1 - ty) + (G(x0, y0 + 1) * (1 - tx) + G(x0 + 1, y0 + 1) * tx) * ty); }
      const d = Math.min(Math.max((v - (1 - cover) * 0.5 - 0.2) / CSOFT, 0), 1), i = (y * S + x) * 4;
      a[i] = a[i + 1] = a[i + 2] = Math.round(d * 255); a[i + 3] = 255; }
    const t = new THREE.DataTexture(a, S, S); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true;
    const SZ = 60000; t.repeat.set(SZ / 9000, SZ / 9000);
    cuDeck = { a, S };   // cloud-1: the deck's coverage also feeds the cloud-shadow map
    const cm = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, alphaMap: t, transparent: true, depthWrite: false, side: THREE.DoubleSide, emissive: 0xdfe6ee, emissiveIntensity: 0, fog: true });
    // r3: real cumulus sits in clearer air than the ground haze: with the scene fog (15 km visibility) the deck was
    // fog-grey beyond ~5 km, so the low sky band and its reflection in the west/east lake had no clouds (?cloudfog=)
    cm.onBeforeCompile = (sh) => { sh.uniforms.uCF = { value: +(Q.get('cloudfog') ?? 0.15) };
      sh.vertexShader = 'varying vec2 vCuLoc;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvCuLoc = position.xy / ' + (SZ * 0.5).toFixed(1) + ';');
      sh.fragmentShader = 'varying vec2 vCuLoc;\n' + sh.fragmentShader.replace('#include <alphamap_fragment>', '#include <alphamap_fragment>\ndiffuseColor.a *= 1.0 - smoothstep(0.45, 0.96, length(vCuLoc));');
      sh.fragmentShader = 'uniform float uCF;\n' + sh.fragmentShader.replace('#include <fog_fragment>', '#ifdef USE_FOG\n' + S2_PRE + ' float fogFactor = 1.0 - exp( - fogDensity * uCF * max( vFogDepth, 0.0 ) );\n gl_FragColor.rgb = mix( gl_FragColor.rgb, fogColor, fogFactor );\n' + S2_POST + '#endif'); };
    cm.userData.hooks = ['slcloud'];
    const cloud = new THREE.Mesh(new THREE.PlaneGeometry(SZ, SZ), cm); cloud.rotation.x = -Math.PI / 2; cloud.position.set(1800, 1800, 2400); cloud.renderOrder = -1;
    cloud.castShadow = false; cloud.receiveShadow = false; root.add(cloud);
    // underside brightness: tie the emissive to the sun so the deck reads white at noon and warm-dim at dusk
    const tickC = () => { const L = ctx.lighting; t.offset.set(-WIND.drift.x / 9000, WIND.drift.y / 9000);   // cloud-1: deck drifts with the wind
      const wZ = THREE.MathUtils.smoothstep(camera.position.z, 900, 1800);
      cm.opacity = wZ;
      cloud.visible = wZ > 0.01;
      if (L && L.sunI !== undefined) {
        cm.emissive.copy(L.sunCol || cm.emissive);
        cm.emissiveIntensity = (L.sunI < 0.05) ? 0 : (+(Q.get('cloudE') || 0.4)) * L.sunI + 0.02;
      }
      requestAnimationFrame(tickC); };
    requestAnimationFrame(tickC);
  }

  // ---------- r6: cumulus towers low over the horizon (reference: big puffy cumulus above 中条山 and in the mirror) ----------
  // Instanced cylindrical billboards (yaw toward the camera only, so the planar-mirror camera — same x/z — sees the same
  // cloud flipped, as a real reflection), 2×2 procedural atlas, 36 clouds on a 7–28 km ring, bases 1.4–2.1 km above the lake
  // 【估 cover/sizes】; fogged by the shared height haze (clear air at cloud height). ?cu=0 off, ?cun= count, ?cubk= brightness.
  // a1b-defaults (= cloud-deck-1 7ae9043; user 12-07 22:50「体积云看着突兀」): cumulus towers (volumetric vcloud.js AND the r9 sprites) OFF
  // by default. ?cuq=1|2|3 volumetric tier, ?cuq=0 sprites, ?cu=1 old default tier. Off → no cumulus mesh, cloud-shadow strength 0
  // with a 1×1 black map bound (YH_CUSH never null). Flat deck (?slc) unchanged.
  const CU_ON = Q.get('cu') !== '0' && (Q.get('cuq') !== null || Q.get('cu') === '1');
  if (!CU_ON) { const z = new THREE.DataTexture(new Uint8Array(1), 1, 1, THREE.RedFormat, THREE.UnsignedByteType); z.needsUpdate = true; CUSH.map.value = z; CUSH.sh.value.x = 0; }
  if (CU_ON) try {
    const n = +(Q.get('cun') || 80), CUW = +(Q.get('cuw') || 0.55),   // r8 c3: 36 × 1 → 80 × .55 (target: many small cumulus over the ridge; FLIP neutral)
      atlasF = () => cumulusAtlas();   // r8: ?cuw= cloud size ×   // r10: built only for the sprite path
    const pg = new THREE.PlaneGeometry(1, 0.5); pg.translate(0, 0.25, 0);
    const cell = new Float32Array(n); const list = [];
    let sd = 97; const r = () => ((sd = (sd * 16807) % 2147483647) / 2147483647);
    const C0 = new THREE.Vector3(1800, 0, 2400);
    for (let i = 0; i < n; i++) { const a = r() * 6.283, d = 7000 + Math.pow(r(), 0.8) * 21000, w = (1800 + r() * 2800) * CUW;
      list.push([C0.x + Math.cos(a) * d, WL + 1400 + r() * 700, C0.z + Math.sin(a) * d, w, (r() * 4) | 0, d]); }
    list.sort((p, q) => q[5] - p[5]);   // far first (one transparent object: instance order = draw order)
    // r10: volumetric (ray-marched box) cumulus by default — vcloud.js; ?cuq=0 = r9 billboard sprites
    const CUQ = Q.get('cuq') !== null ? +Q.get('cuq') : (ctx.lighting?.mobile || new URLSearchParams(location.search).get('q') === 'low' ? 1 : 2);
    if (CUQ > 0) {
      const vim = volumetricCumulus(list, { tier: CUQ, Q }); root.add(vim); window.__slcu = vim.userData.info;
      vim.userData.noAO = true;   // look-4: out of the GTAO prepass so its depth = land only (AtmoGrade far-land weight; AO fades out by 500 m anyway)
      // cloud-1 · cloud-shadow coverage map (wind.js chunk): the cumulus footprints (+ the deck × ?cudeck=, opt-in) top-down over
      // the 72 km tile; strength ?cushs= on the direct sun term, faded in with the sun 5° → 15° (dusk keeps main's look).
      // cloud-1c: deck term default 0 — the thin deck covers the whole basin, so its footprint is a near-uniform ~1–2/255 dimming
      // of all sunlit ground (temple reg .0349, street .0244 vs main) that the exposure/sky already carry; the cumulus patches
      // are the moving shadows people see. ?cudeck=.5 = cloud-1 G1c look.
      const CSH = CUSHADOW ? +(Q.get('cushs') ?? 0.15) : 0, CDW = +(Q.get('cudeck') ?? 0);
      if (CSH > 0) { const N = 1024, m = new Uint8Array(N * N), px = CU_P / N, ex = C0.x - CU_P / 2, ez = C0.z - CU_P / 2;
        if (cuDeck && CDW > 0) { const { a, S } = cuDeck;
          for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const x = ex + (i + 0.5) * px, z = ez + (j + 0.5) * px;
            const u = ((((x - (1800 - 30000)) / 9000) % 1) + 1) % 1, v = ((((30000 - (z - 2400)) / 9000) % 1) + 1) % 1;
            m[j * N + i] = Math.round(a[(((v * S) | 0) * S + ((u * S) | 0)) * 4] * CDW); } }
        for (const [x, , z, w] of list) { const rx = 0.485 * w, rz = 0.407 * w;
          for (let j = Math.floor((z - rz - ez) / px); j <= Math.ceil((z + rz - ez) / px); j++) for (let i = Math.floor((x - rx - ex) / px); i <= Math.ceil((x + rx - ex) / px); i++) {
            const r = Math.hypot((ex + (i + 0.5) * px - x) / rx, (ez + (j + 0.5) * px - z) / rz); if (r >= 1) continue;
            const c = 0.85 * THREE.MathUtils.smoothstep(1 - r, 0, 0.45), k = ((j % N) + N) % N * N + ((i % N) + N) % N; m[k] = Math.max(m[k], Math.round(c * 255)); } }
        const mt = new THREE.DataTexture(m, N, N, THREE.RedFormat, THREE.UnsignedByteType); mt.wrapS = mt.wrapT = THREE.RepeatWrapping;
        mt.magFilter = THREE.LinearFilter; mt.minFilter = THREE.LinearMipmapLinearFilter; mt.generateMipmaps = true; mt.unpackAlignment = 1; mt.needsUpdate = true;
        CUSH.map.value = mt; CUSH.sh.value.y = +(Q.get('cush') ?? 1850); CUSH.geo.value.set(0, 0, C0.x, C0.z); }
      const tickV = () => { const L = ctx.lighting; if (L && L.sunI !== undefined) vim.userData.tick(L, L.su?.sunPosition?.value);
        if (CSH > 0) { const sp = L?.su?.sunPosition?.value; if (sp) CUSH.sun.value.copy(sp).normalize();
          CUSH.sh.value.x = CSH * THREE.MathUtils.smoothstep(L?.sunEl ?? 45, 5, 15); CUSH.geo.value.x = WIND.drift.x; CUSH.geo.value.y = WIND.drift.y; }
        requestAnimationFrame(tickV); };
      requestAnimationFrame(tickV);
    } else {
    const cmat = new THREE.MeshBasicMaterial({ map: atlasF(), transparent: true, depthWrite: false, fog: true, color: 0xffffff });
    cmat.onBeforeCompile = (sh) => {
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float aCell;')
        .replace('#include <uv_vertex>', '#include <uv_vertex>\n#ifdef USE_MAP\n vMapUv = vMapUv * 0.5 + vec2( mod( aCell, 2.0 ), 1.0 - floor( aCell / 2.0 ) ) * 0.5;\n#endif')
        .replace('#include <project_vertex>', `
          vec3 ctr = ( modelMatrix * instanceMatrix * vec4( 0.0, 0.0, 0.0, 1.0 ) ).xyz; float sc = length( instanceMatrix[ 0 ].xyz );
          vec3 toC = cameraPosition - ctr; toC.y = 0.0; toC = normalize( toC + vec3( 1e-5, 0.0, 0.0 ) );
          vec3 rgt = normalize( cross( vec3( 0.0, 1.0, 0.0 ), toC ) );
          vec4 mvPosition = viewMatrix * vec4( ctr + rgt * position.x * sc + vec3( 0.0, position.y * sc, 0.0 ), 1.0 );
          gl_Position = projectionMatrix * mvPosition;`);
    };
    cmat.userData.hooks = ['slcu'];
    const im = new THREE.InstancedMesh(pg, cmat, n), M = new THREE.Matrix4(), q = new THREE.Quaternion();
    list.forEach(([x, y, z, w, c], i) => { M.compose(new THREE.Vector3(x, y, z), q, new THREE.Vector3(w, w, w)); im.setMatrixAt(i, M); cell[i] = c; });
    pg.setAttribute('aCell', new THREE.InstancedBufferAttribute(cell, 1));
    im.frustumCulled = false; im.castShadow = false; im.receiveShadow = false; im.name = 'sl-cumulus'; im.renderOrder = -1; root.add(im);
    const CBK = +(Q.get('cubk') || 0.55), cw0 = new THREE.Color();
    const tickU = () => { const L = ctx.lighting; if (L && L.sunI !== undefined) { cw0.copy(L.sunCol || cw0.set(1, 1, 1)); cmat.color.copy(cw0).multiplyScalar(CBK * L.sunI + 0.03); } requestAnimationFrame(tickU); };
    requestAnimationFrame(tickU);
    }
  } catch (e) { console.error('saltlake r6 cumulus failed', e); }

  // r10 debug ?cubench=1: time the cumulus mesh alone (moved into an empty scene, same camera, gl.finish) against the
  // scene without post, ×N each — a relative cost; on the CI runner this is SwiftShader (CPU), on a real GPU run it there.
  if (Q.get('cubench')) window.__cubench = () => { const cu = root.getObjectByName('sl-cumulus'); if (!cu) return { none: true };
    const gl = renderer.getContext(), N = +(Q.get('cubench')) > 1 ? +(Q.get('cubench')) : 5, bs = new THREE.Scene(), par = cu.parent;
    const px = new Uint8Array(4), sync = () => gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);   // readPixels blocks until the GPU is done (finish alone did not)
    renderer.setRenderTarget(null);
    const time = (sc) => { renderer.render(sc, camera); sync(); let t = 0; for (let i = 0; i < N; i++) { const t0 = performance.now(); renderer.render(sc, camera); sync(); t += performance.now() - t0; } return t / N; };
    const empty = time(bs); bs.add(cu); const cloud = time(bs); par.add(cu); const full = time(scene); par.remove(cu); const noCu = time(scene); par.add(cu);
    return { n: N, empty_ms: +empty.toFixed(2), cloud_only_ms: +cloud.toFixed(2), scene_ms: +full.toFixed(2), scene_without_cu_ms: +noCu.toFixed(2), info: window.__slcu || 'sprites' }; };
  // r4 debug: ?mirhide=sl-cw,sl-trees,... hides meshes (by name prefix) from the planar reflection only; 'sl-far-mirror' drops
  // the 400 m backdrop copy from it
  if (Q.get('mirhide')) { const L = Q.get('mirhide').split(',');
    root.traverse(o => { if (o.isMesh && o.name && L.some(p => o.name.startsWith(p))) { if (o.name === 'sl-far-mirror') mirror.show = mirror.show.filter(x => x !== o); else mirror.hide.push(o); } }); }
  // bake-2: Blender UV2 lightmaps of the structures (src/lightmap.js, tools/bake/lm/); before the ground bake, which then skips
  // the lightmapped materials. bake-8: default on (GPU gate vs main 6403038); ?bake=0 = all bakes off, ?lm=0 = lightmaps off only (pre-bake-8 default)
  if (Q.get('bake') !== '0' && Q.get('lm') !== '0') try { await (await import('./lightmap.js')).applyLightmaps(root, { THREE, base: B, Q }); } catch (e) { console.error('lightmaps failed', e); }
  // veg-grade-1 (IMPOSSIBLE #35, default on, ?vgr=0 off): grade the strip's foliage materials (crowns, belts/verge grass, hedges, bank
  // shrubs, 观景台 beds, dyke-road lawn/median/verge, tufts, hedge cards) before lighting — distance-weighted darkening +
  // green-chroma push × LK4 (salt-lake band × daylight), so far vegetation lands near the stills' dark olive canopy without
  // touching the brine mirror (mfsat) or city / dusk shots
  if (VGR.on) { const vs = new Set(); root.traverse((o) => { const m = o.material; if (!o.isMesh || !m || Array.isArray(m) || vs.has(m) || !m.userData.veg || VGR.x.includes(m.userData.veg)) return; vs.add(m); vegGrade(m, VGR, LK4, meta.water_level); });
    window.__vgr = { n: vs.size, ...VGR.P }; }
  // grass-1 (?gr2=1): near lawn blades on every ground-cover material (belts/verge, beds, 七彩 dyke lawn/median/verge) within ~9 m
  // of a low camera (modules/grass.js); colour = the same veg-grade as the ground under them. ?grbench=N → window.__grbench (GPU ms with/without)
  let GRF = null; if (GR2 && Q.get('gr2blade') !== '0') try { GRF = grassField({ root, renderer, camera, V: VGR, LK: LK4, WL: meta.water_level, mirror }); } catch (e) { console.error('gr2 blades failed', e); }
  // veg-kit-4 (?gr5=1): 麦冬 (modules/maidong.js, procedural, 2 draws) along the inside of the 观景台 bed kerbs (花坛边缘)
  if (GR5 && MD_BEDS.length) try { const { makeMaidong, edgeClumps } = await import('./modules/maidong.js'); const cl = [];
    MD_BEDS.forEach((b, k) => cl.push(...edgeClumps(b.pts.map(([x, z]) => [x, b.y, z]), 0.3, 0.04, k + 1, true, true)));
    const MDG = makeMaidong({ clumps: cl, camera, renderer, mirror }); root.add(MDG.group);
    const mdt = () => {
      if (!PERF_SPIKE_FIX || Math.hypot(camera.position.x - 1955, camera.position.z - 2545) <= 450) MDG.update();
      requestAnimationFrame(mdt);
    }; requestAnimationFrame(mdt); } catch (e) { console.error('maidong failed', e); }
  if (Q.get('grbench')) window.__grbench = () => { const objs = []; if (GRF) objs.push(GRF.mesh); root.traverse(o => { if (o.name === 'sl-vcards') objs.push(o); });
    const r = grassBench({ renderer, scene, camera, objs, N: +Q.get('grbench') > 1 ? +Q.get('grbench') : 20 });
    if (GRF) { const o2 = [GRF.mesh]; r.blades = grassBench({ renderer, scene, camera, objs: o2, N: r.n }); } return r; };
  // cloud-1 · wind sway on the strip's trees (trunks + crowns, causeway and 观景台) and every alpha card (hedge leaf cards, tufts)
  if (TREESWAY) { const sw = new Set(); root.traverse((o) => { const m = o.material; if (!o.isMesh || !m || Array.isArray(m) || sw.has(m)) return; sw.add(m);
    if (treeKit && m === treeKit.trunkMat) windSway(m, 'tree'); else if (treeKit && m === treeKit.crownMat) windSway(m, 'crown');
    else if (String(m.customProgramCacheKey()).includes('cardfade')) windSway(m, 'card'); }); }
  // Blender-baked sun visibility + sky occlusion (src/bake.js, tools/bake/); default on since bake b2 (?bake=0 = off)
  if (Q.get('bake') !== '0') try { await (await import('./bake.js')).applyBake(root, { THREE, base: B, Q }); } catch (e) { console.error('bake maps failed', e); }
  (window.__yhRegister || ctx.lighting?.register?.bind(ctx.lighting))?.(root);
  // Guard (2026-12-02): gi.js patches ShaderChunk.lights_fragment_begin to declare yhProbeOcc/yhProbeIn, but CSM's
  // setupMaterial swaps that chunk for its own copy, so CSM materials fail to compile ("yhProbeOcc undeclared").
  // Our materials get harmless globals (a local declaration, if present, shadows them). Not touching lighting/gi.
  const seen = new Set();
  root.traverse((o) => { if (!o.material || seen.has(o.material)) return; const m = o.material; seen.add(m); const prev = m.onBeforeCompile;
    m.onBeforeCompile = (sh, r) => { prev.call(m, sh, r); sh.fragmentShader = 'vec3 yhProbeOcc = vec3( 1.0 ); float yhProbeIn = 0.0;\n' + sh.fragmentShader; };
    appendShaderKey(m, 'slfix', THREE.Material); m.needsUpdate = true; });
  const COLD_OPT_SL = Q.get('coldopt') !== '0';
  const nearStripChildren = [];
  const trackedStrip = new WeakSet();
  let lastRootCount = -1;
  const trackStripChildren = () => {
    for (const ch of root.children) {
      if (trackedStrip.has(ch)) continue;
      trackedStrip.add(ch);
      if (!/far|face|cloud|cumulus|chip/i.test(ch.name || '')) {
        ch.userData._origVisSl = ch.visible;
        nearStripChildren.push(ch);
      }
    }
    lastRootCount = root.children.length;
  };
  trackStripChildren();
  let lastHideNear = null;
  const syncNearSaltlakeVis = () => {
    const hide = shouldHideNearSaltlake(camera?.position, COLD_OPT_SL);
    const added = root.children.length !== lastRootCount;
    if (added) trackStripChildren();
    if (hide === lastHideNear && !added) return;
    lastHideNear = hide;
    for (let i = 0; i < nearStripChildren.length; i++) {
      const ch = nearStripChildren[i];
      if (ch.userData._origVisSl === false) continue;
      ch.visible = !hide;
    }
  };
  syncNearSaltlakeVis();
  addEventListener('resize', () => { const s = renderer.getDrawingBufferSize(new THREE.Vector2()); mirror.resize(s.x, s.y); });
  const t0 = performance.now();
  // look-1 R4: the greyer brine mirror (mirsat .3) is a daylight look — at dusk it drained the orange sky out of the lake
  // (R3 causeway_dusk vs main FLIP .079 > .015). Like AtmoGrade, it follows the sun 3° → 20°: 1 (full colour) at dusk → .3 at day
  const MS_DAY = +(Q.get('mirsat') ?? 0.3), MS_FIX = Q.get('mirsat') !== null;
  // look-4: the open lake's mirror saturation follows daylight like uMirSat; ?mirsato= fixes it, ?mirsat= alone fixes both (old behaviour)
  const MSO_DAY = +(Q.get('mirsato') ?? MSO_DEF), MSO_FIX = Q.get('mirsato') !== null;
  if (MSO_FIX) U.uMirSatO.value = MSO_DAY; else if (MS_FIX) U.uMirSatO.value = MS_DAY;
  const tick = () => { U.uTime.value = FROZEN ? simTime() : (performance.now() - t0) / 1000;   // cloud-1: review cameras freeze the clock (?ct=)
    syncNearSaltlakeVis();
    if (!MS_FIX) { const el = ctx.lighting?.sunEl; U.uMirSat.value = el === undefined ? MS_DAY : 1 + (MS_DAY - 1) * THREE.MathUtils.smoothstep(el, 3, 20); }
    if (!MSO_FIX && !MS_FIX) { const el = ctx.lighting?.sunEl, d = MSO_DAY; U.uMirSatO.value = el === undefined ? d : 1 + (d - 1) * THREE.MathUtils.smoothstep(el, 3, 20); }
    if (SKY2 && S2K.mir > 0) { const k = S2.amt.value * S2K.mir, b1 = MS_FIX ? MS_DAY : U.uMirSat.value, b2 = MSO_FIX ? MSO_DAY : (MS_FIX ? MS_DAY : U.uMirSatO.value);
      U.uMirSat.value = b1 + (1 - b1) * k; U.uMirSatO.value = b2 + (1 - b2) * k; }   // sky-1 ?s2mir: mirror desaturation lifted under the sky2 weight
    { const el = ctx.lighting?.sunEl, cz = ctx.lighting?.camera?.position.z, F = window.__slFarLk;   // look-4 C2: salt-lake noon weight
      LK4.value = LK4_FIX !== null ? +LK4_FIX : (el === undefined ? 1 : THREE.MathUtils.smoothstep(el, 3, 20)) * (cz === undefined ? 1 : THREE.MathUtils.smoothstep(cz, 1300, 2000));
      if (F) { if (F.FFOG.lk) F.FFOG.value = 1 + (0.15 - 1) * LK4.value; if (F.FTNT.lk) F.FTNT.value = 0.6 + (1 - 0.6) * LK4.value; } }
    if (platformNightMats.length) {
      const rawN = typeof window !== 'undefined' ? window.__yhNight : 0;
      const nn = Math.max(0, Math.min(1, Number.isFinite(rawN) ? rawN : 0));
      if (Math.abs(nn - lastSlNight) > 0.004) {
        lastSlNight = nn;
        for (let i = 0; i < platformNightMats.length; i++) {
          platformNightMats[i].mat.emissiveIntensity = nn * platformNightMats[i].maxI;
        }
      }
    }
    requestAnimationFrame(tick); }; requestAnimationFrame(tick);
  // r7 debug ?chips=1: black/white test chips pinned in front of the camera at 20 m / 400 m / 4 km (top row of the frame,
  // NDC y 0.86), per distance: unlit black (fog on), lit black albedo 0.03, lit white 0.9, unlit black with fog off.
  // Reading them in the shot separates the display toe + grade lift (near unlit black) from haze (far unlit black) from
  // ambient/sky light (lit black vs unlit black) — diagnosis of the lifted p1 in the aerial/causeway frames.
  if (Q.get('chips')) {
    const D = [20, 400, 4000], kinds = [new THREE.MeshBasicMaterial({ color: 0x000000 }), new THREE.MeshStandardMaterial({ color: new THREE.Color(0.03, 0.03, 0.03), roughness: 1 }),
      new THREE.MeshStandardMaterial({ color: new THREE.Color(0.9, 0.9, 0.9), roughness: 1 }), new THREE.MeshBasicMaterial({ color: 0x000000, fog: false })];
    const chips = []; D.forEach((d, a) => kinds.forEach((m, b) => { const c = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), m); c.frustumCulled = false; c.renderOrder = 9;
      c.userData.ndc = [-0.92 + (a * 4 + b) * 0.07, 0.86]; c.userData.d = d; c.name = 'sl-chip'; scene.add(c); chips.push(c); }));
    const v = new THREE.Vector3(), cp = new THREE.Vector3();
    const tickC = () => { camera.updateMatrixWorld(); cp.setFromMatrixPosition(camera.matrixWorld);
      for (const c of chips) { v.set(c.userData.ndc[0], c.userData.ndc[1], 0.5).unproject(camera).sub(cp).normalize();
        c.position.copy(cp).addScaledVector(v, c.userData.d); c.quaternion.copy(camera.quaternion);
        c.scale.setScalar(c.userData.d * 0.05); }
      requestAnimationFrame(tickC); };
    requestAnimationFrame(tickC);
    mirror.hide.push(...chips);
    window.__chips = chips.map(c => ({ ndc: c.userData.ndc, d: c.userData.d, kind: c.material.type + (c.material.fog ? '' : ':nofog') }));
  }
  const nearLineY = (px, pz, pts, ys, maxD) => { let bd2 = maxD * maxD, out = null; for (let i = 0; i < pts.length - 1; i++) { const [ax, az] = pts[i], [bx, bz] = pts[i + 1], ex = bx - ax, ez = bz - az, l2 = ex * ex + ez * ez || 1; const t = Math.max(0, Math.min(1, ((px - ax) * ex + (pz - az) * ez) / l2)); const dx = px - (ax + ex * t), dz = pz - (az + ez * t), d2 = dx * dx + dz * dz; if (d2 <= bd2) { bd2 = d2; out = typeof ys === 'number' ? ys : ys[i] + (ys[i + 1] - ys[i]) * t; } } return out; };
  const prevSlHeightAt = typeof window !== 'undefined' ? window.__slHeightAt : null;
  window.__slHeightAt = (x, z) => {
    let h = typeof prevSlHeightAt === 'function' ? prevSlHeightAt(x, z) : null;
    if (feats.platform?.p && inPoly(x, z, feats.platform.p)) h = Math.max(h ?? -1e9, feats.platform.y + 0.35);
    if (feats.island?.p && inPoly(x, z, feats.island.p)) h = Math.max(h ?? -1e9, feats.island.y);
    if (feats.dykeroad?.p) {
      const dh = nearLineY(x, z, feats.dykeroad.p, feats.dykeroad.y, 26);
      if (dh !== null) {
        const entryBoost = (MAP_FIX && Math.hypot(x - 2027.0, z - 2512.0) < 16) ? 0.14 : 0.05;
        h = Math.max(h ?? -1e9, dh + entryBoost);
      }
    }
    if (cl?.length) { const ch = nearLineY(x, z, cl, cy, (cw.width || 40) * 0.5 + 2); if (ch !== null) h = Math.max(h ?? -1e9, ch); }
    return h;
  };
  window.__sl = { root, mirror, meta, U };
  return root;
}
