// r10 · volumetric-looking cumulus (own code, MIT like the repo). Replaces the r6–r9 flat billboard sprites.
// Method: one InstancedMesh of boxes (1 draw per camera, same as the sprites); each box is ray-marched in its fragment
// shader through a tileable 3D noise texture (Perlin-Worley shape + Worley detail, generated once on the CPU).
//  - box-proxy ray march (entry/exit by slab test, jittered start): structure of three.js examples/webgl_volume_cloud.html (MIT)
//  - lighting: a few steps of optical depth toward the sun, Oz-style multiple-scattering octaves with a dual-lobe
//    Henyey-Greenstein phase, sky ambient rising with height in the cloud, energy-conserving integration of each step
//    (Frostbite 2016 §5.6.3) — the same recipe as takram-design-engineering/three-geospatial packages/clouds (MIT),
//    re-implemented small here (no post pass, no temporal buffers: the clouds cover a few % of the frame).
// Because the clouds are scene geometry, the planar mirror camera sees them too (bright reflected cumulus in the basins).
// Quality tiers ?cuq= : 1 mobile/low (10 view steps, 2 sun steps, 32³ noise, no detail erosion) · 2 desktop default (16, 3, 48³) · 3 (28, 4, 48³).
// ?cuq=0 keeps the r9 billboard sprites (handled by the caller). Knobs: ?cusun= (.42, run d2: causeway p99 226 → 223), ?cuamb=, ?cusig=, ?cucov=, ?cudet=, ?cums=.
import * as THREE from 'three';
import { WIND, CU_P } from './wind.js';
// cloud-1 · motion: every box drifts with the live wind at cloud height (WIND.drift, metres) and is wrapped into a
// CU_P = 72 km tile centred on the camera (x/z, so the planar-mirror camera wraps identically); the outer 3 km of the tile fade
// to nothing so a cloud never pops where it re-enters. The initial field (≤ 28 km from the 盐湖 centre) is untouched at
// drift 0 while the camera is within 8 km of it → frozen review shots (ct = 0) render exactly main's sky. Shape evolves over
// minutes: the shape-noise lookup scrolls ~0.1 of its period per 3 min (uWind.w = sim time), the detail noise as before.

export function noise3D(N, seed = 7) {
  let s = seed; const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  // tileable Worley: one feature point per cell, period f cells over the texture
  const worley = (f) => { const pts = new Float32Array(f * f * f * 3); for (let i = 0; i < pts.length; i++) pts[i] = rnd();
    return (x, y, z) => { const px = x * f, py = y * f, pz = z * f, cx = Math.floor(px), cy = Math.floor(py), cz = Math.floor(pz); let m = 9;
      for (let k = -1; k <= 1; k++) for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
        const ix = cx + i, iy = cy + j, iz = cz + k, w = ((((iz % f) + f) % f * f + (((iy % f) + f) % f)) * f + (((ix % f) + f) % f)) * 3;
        const dx = ix + pts[w] - px, dy = iy + pts[w + 1] - py, dz = iz + pts[w + 2] - pz, d = dx * dx + dy * dy + dz * dz; if (d < m) m = d; }
      return Math.min(1, Math.sqrt(m)); }; };
  // tileable value noise (smooth), period f
  const value = (f) => { const g = new Float32Array(f * f * f); for (let i = 0; i < g.length; i++) g[i] = rnd();
    const G = (i, j, k) => g[(((k % f) + f) % f * f + (((j % f) + f) % f)) * f + (((i % f) + f) % f)], sm = (t) => t * t * (3 - 2 * t);
    return (x, y, z) => { const px = x * f, py = y * f, pz = z * f, x0 = Math.floor(px), y0 = Math.floor(py), z0 = Math.floor(pz), tx = sm(px - x0), ty = sm(py - y0), tz = sm(pz - z0);
      const l = (a, b, t) => a + (b - a) * t;
      return l(l(l(G(x0, y0, z0), G(x0 + 1, y0, z0), tx), l(G(x0, y0 + 1, z0), G(x0 + 1, y0 + 1, z0), tx), ty),
               l(l(G(x0, y0, z0 + 1), G(x0 + 1, y0, z0 + 1), tx), l(G(x0, y0 + 1, z0 + 1), G(x0 + 1, y0 + 1, z0 + 1), tx), ty), tz); }; };
  const w4 = worley(4), w8 = worley(8), w16 = worley(16), v4 = value(4), v8 = value(8), v16 = value(16), d8 = worley(8), d16 = worley(16), d32 = worley(N >= 48 ? 24 : 16);
  const data = new Uint8Array(N * N * N * 2);
  for (let z = 0, o = 0; z < N; z++) for (let y = 0; y < N; y++) for (let x = 0; x < N; x++, o += 2) {
    const u = (x + 0.5) / N, v = (y + 0.5) / N, w = (z + 0.5) / N;
    const wf = (1 - w4(u, v, w)) * 0.625 + (1 - w8(u, v, w)) * 0.25 + (1 - w16(u, v, w)) * 0.125;   // billows
    const pf = v4(u, v, w) * 0.55 + v8(u, v, w) * 0.3 + v16(u, v, w) * 0.15;
    const pw = Math.min(1, Math.max(0, (pf - (wf - 1)) / (1 - (wf - 1)) ));   // Perlin-Worley remap (Schneider 2015)
    const det = (1 - d8(u, v, w)) * 0.625 + (1 - d16(u, v, w)) * 0.25 + (1 - d32(u, v, w)) * 0.125;
    data[o] = Math.round(Math.min(1, Math.max(0, (pw - 0.5) / 0.35)) * 255); data[o + 1] = Math.round(det * 255); }
  const t = new THREE.Data3DTexture(data, N, N, N); t.format = THREE.RGFormat; t.type = THREE.UnsignedByteType;
  t.minFilter = THREE.LinearFilter; t.magFilter = THREE.LinearFilter; t.wrapS = t.wrapT = t.wrapR = THREE.RepeatWrapping; t.unpackAlignment = 1; t.needsUpdate = true;
  return t;
}

// list: [x, yBase, z, width, cell, dist]; returns the InstancedMesh (caller adds it, ticks colours via .userData.tick(L))
export function volumetricCumulus(list, { tier = 2, Q }) {
  const N = tier <= 1 ? 32 : 48, STEPS = tier <= 1 ? 10 : tier >= 3 ? 28 : 16, LSTEPS = tier <= 1 ? 2 : tier >= 3 ? 4 : 3;
  // r11: start-jitter amplitude (?cujit=; 1 = r10 full step). Without temporal accumulation the full-step IGN jitter shows
  // as edge grain at 10 steps; a smaller amplitude trades it for faint banding.
  // r11 runs j1/j5/j25 (sky, tier 1): cloud high-frequency std 13.5 / 10.8 / 7.9 for 1 / .5 / .25 → tier 1 default .25.
  const JIT = (+(Q && Q.get ? (Q.get('cujit') ?? (tier <= 1 ? 0.25 : 1)) : (tier <= 1 ? 0.25 : 1))).toFixed(3);
  const tex = noise3D(N);
  const HX = 0.5, HY = 0.3, HZ = 0.42;   // box = width × 0.6 w × 0.84 w, base on the instance origin
  const g = new THREE.BoxGeometry(2 * HX, 2 * HY, 2 * HZ); g.translate(0, HY, 0);
  const seed = new Float32Array(list.length * 4);
  const mat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, depthWrite: false, fog: true, side: THREE.FrontSide });
  const U = { uNoise: { value: tex }, uSun: { value: new THREE.Vector3(0, 1, 0) }, uSunC: { value: new THREE.Color(1, 1, 1) }, uAmbC: { value: new THREE.Color(0.7, 0.76, 0.86) },
    uSig: { value: +(Q.get('cusig') || 0.018) }, uCov: { value: +(Q.get('cucov') || 0.5) }, uDet: { value: +(Q.get('cudet') || 0.35) },
    uMs: { value: +(Q.get('cums') || 1) }, uWind: WIND.uWind, uCuD: { value: WIND.drift } };
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, U);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>
      attribute vec4 aSeed; varying vec3 vCW; varying vec3 vWP; varying vec4 vSeed; varying float vSc; varying float vEdge; uniform vec2 uCuD;`)
      .replace('#include <project_vertex>', `
        vec3 ctr = ( modelMatrix * instanceMatrix * vec4( 0.0, 0.0, 0.0, 1.0 ) ).xyz; float sc = length( ( modelMatrix * instanceMatrix )[ 0 ].xyz );
        vec4 wp = modelMatrix * instanceMatrix * vec4( transformed, 1.0 );
        { vec2 rel = ctr.xz + uCuD - cameraPosition.xz; rel = mod( rel + ${(CU_P/2).toFixed(1)}, ${CU_P.toFixed(1)} ) - ${(CU_P/2).toFixed(1)};   // cloud-1 drift + wrap
          vec2 sh = rel + cameraPosition.xz - ctr.xz; ctr.xz += sh; wp.xz += sh;
          vEdge = 1.0 - smoothstep( ${(CU_P/2-3000).toFixed(1)}, ${(CU_P/2).toFixed(1)}, max( abs( rel.x ), abs( rel.y ) ) ); }
        vCW = ctr; vWP = wp.xyz; vSeed = aSeed; vSc = sc;
        vec4 mvPosition = viewMatrix * wp; gl_Position = projectionMatrix * mvPosition;`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
      precision highp sampler3D;
      #define CU_DETAIL ${tier <= 1 ? 0 : 1}   // r10c: tier 1 skips the detail erosion (with 10 steps it only aliased into grain)
      uniform sampler3D uNoise; uniform vec3 uSun; uniform vec3 uSunC; uniform vec3 uAmbC; uniform float uSig, uCov, uDet, uMs; uniform vec4 uWind;
      varying vec3 vCW; varying vec3 vWP; varying vec4 vSeed; varying float vSc; varying float vEdge;
      const vec3 HB = vec3( ${HX.toFixed(3)}, ${HY.toFixed(3)}, ${HZ.toFixed(3)} );
      // density at q = local position / width, q.y in [0, 2 HB.y] (base at 0)
      float cuDens( vec3 q ) {
        float h = clamp( q.y / ( 2.0 * HB.y ), 0.0, 1.0 );
        vec2 r2 = q.xz / HB.xz; float r = length( r2 );
        // cumulus envelope: wide flat base, narrowing rounded towers; vSeed.w sets how tall/towering
        // r10b: dome profile (flattened hemisphere → taller cone with vSeed.w), flat dense base (r10a read as thin pillars)
        float R = 0.97 * sqrt( max( 1.0 - pow( h, 1.6 - 0.7 * vSeed.w ), 0.0 ) ) * smoothstep( 0.0, 0.03, h );
        float env = clamp( 1.0 - r / max( R, 1e-3 ), 0.0, 1.0 );
        if ( env <= 0.0 ) return 0.0;   // outside the envelope: no texture fetch (most of each box is empty)
        vec4 n = texture( uNoise, q * vec3( 1.15, 1.6, 1.15 ) + vSeed.xyz + vec3( 0.33, 0.55, 0.17 ) * ( uWind.w * 5.5e-4 ) );   // cloud-1: slow evolution
        float d = clamp( ( n.r - ( 1.0 - env ) * mix( 0.6, 1.1, h ) - ( 1.0 - uCov ) * 0.4 + 0.2 ) / 0.25, 0.0, 1.0 ) * smoothstep( 0.0, 0.12, env );
        if ( d <= 0.0 ) return 0.0;
#if CU_DETAIL
        float dn = texture( uNoise, q * 4.3 + vSeed.zxy + vec3( uWind.w * 0.002, 0.0, 0.0 ) ).g;
        d = clamp( d - ( 1.0 - dn ) * uDet * ( 1.0 - d ) * mix( 1.0, 0.6, h ), 0.0, 1.0 );   // erode the edges only
#endif
        return d * mix( 0.75, 1.0, h );
      }
      float cuHG( float c, float g ) { float g2 = g * g; return ( 1.0 - g2 ) / pow( 1.0 + g2 - 2.0 * g * c, 1.5 ); }   // ×4π`)
      .replace('#include <map_fragment>', `{
        vec3 ro = ( cameraPosition - vCW ) / vSc, rd = normalize( vWP - cameraPosition );
        vec3 bmin = vec3( -HB.x, 0.0, -HB.z ), bmax = vec3( HB.x, 2.0 * HB.y, HB.z ), inv = 1.0 / rd;
        vec3 t0 = ( bmin - ro ) * inv, t1 = ( bmax - ro ) * inv, tn = min( t0, t1 ), tf = max( t0, t1 );
        float ta = max( max( max( tn.x, tn.y ), tn.z ), 0.0 ), tb = min( min( tf.x, tf.y ), tf.z );
        if ( tb <= ta ) discard;
        const int NS = ${STEPS}; const int NL = ${LSTEPS};
        float dt = ( tb - ta ) / float( NS );
        float jit = 0.5 + ${JIT} * ( fract( 52.9829189 * fract( dot( gl_FragCoord.xy, vec2( 0.06711056, 0.00583715 ) ) ) ) - 0.5 );   // IGN (Jimenez 2014), amplitude ?cujit
        float c = dot( rd, uSun ), T = 1.0; vec3 L = vec3( 0.0 );
        float pA = cuHG( c, 0.65 ) * 0.5 + cuHG( c, -0.15 ) * 0.5;
        for ( int i = 0; i < NS; i++ ) {
          vec3 q = ro + rd * ( ta + ( float( i ) + jit ) * dt );
          float d = cuDens( q );
          if ( d > 0.004 ) {
            float od = 0.0, ls = 0.035;
            for ( int j = 0; j < NL; j++ ) { od += cuDens( q + uSun * ls * ( float( j ) + 0.5 ) ) * ls; ls *= 2.0; }
            od *= uSig * vSc;
            // multiple-scattering octaves (Wrenninge et al. 'Oz' 2013): a, b, c halved per octave
            float ms = exp( -od ) * pA + 0.5 * exp( -od * 0.5 ) * ( cuHG( c, 0.325 ) * 0.5 + cuHG( c, -0.075 ) * 0.5 ) * uMs + 0.15 * exp( -od * 0.25 ) * uMs;
            float h = clamp( q.y / ( 2.0 * HB.y ), 0.0, 1.0 );
            vec3 S = uSunC * ms + uAmbC * ( 0.3 + 0.7 * h );
            float sg = max( d * uSig * vSc, 1e-6 ), tr = exp( -sg * dt );
            L += T * ( S - S * tr );   // (S − S·tr)/σ · σ: radiance already per unit scattering (albedo ≈ 1)
            T *= tr; if ( T < 0.02 ) break;
          }
        }
        float a = ( 1.0 - T ) * vEdge; if ( a < 0.003 ) discard;
        diffuseColor = vec4( L / a, a * opacity );
      }`);
  };
  mat.customProgramCacheKey = () => 'vcu' + tier + JIT + 'w';
  const im = new THREE.InstancedMesh(g, mat, list.length), M = new THREE.Matrix4(), q = new THREE.Quaternion();
  let sd = 131; const r = () => ((sd = (sd * 16807) % 2147483647) / 2147483647);
  list.forEach(([x, y, z, w], i) => { M.compose(new THREE.Vector3(x, y, z), q, new THREE.Vector3(w, w, w)); im.setMatrixAt(i, M);
    seed[i * 4] = r() * 7; seed[i * 4 + 1] = r() * 7; seed[i * 4 + 2] = r() * 7; seed[i * 4 + 3] = r(); });
  g.setAttribute('aSeed', new THREE.InstancedBufferAttribute(seed, 4));
  im.frustumCulled = false; im.castShadow = false; im.receiveShadow = false; im.name = 'sl-cumulus'; im.renderOrder = -1;
  const SK = +(Q.get('cusun') || 0.42), AK = +(Q.get('cuamb') || 0.2), sky = new THREE.Color(0.78, 0.85, 1.0);
  im.userData.tick = (L, sunDir) => { if (sunDir) U.uSun.value.copy(sunDir).normalize();
    U.uSunC.value.copy(L.sunCol || U.uSunC.value).multiplyScalar(SK * L.sunI + 0.02); U.uAmbC.value.copy(sky).multiplyScalar(AK * L.sunI + 0.02);
  };
  im.userData.info = { tier, N, STEPS, LSTEPS };
  return im;
}
