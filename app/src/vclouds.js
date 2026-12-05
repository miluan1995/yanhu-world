// cloud-vol-1 · ray-marched 2.5D cloud LAYER (?vcl=1; own code, MIT like the repo).
// Replaces, when on, the three cloud sources that read as fake (cloud-vol-1 REPORT §1): the flat alpha deck at 1.8 km (seen at
// grazing angles its fbm smears into parallel 'brush strokes'), the 80 ray-marched box cumulus (each one an isolated,
// same-sized, uniformly white dome on clear sky = 'stickers'), and three's Sky.js procedural clouds (cloudCoverage → 0).
// Method (no code copied; references are MIT or papers):
//  · one weather map (2D, tileable, CU_P = 72 km, R = coverage, G = cloud type) drives a slab base…top; density =
//    Perlin-Worley shape noise remapped by coverage and a height gradient (Schneider 2015 'Real-time volumetric cloudscapes of
//    Horizon Zero Dawn'; cloud-type gradient + coverage remap), detail Worley erodes the edges only;
//  · lighting: optical depth toward the sun (4 exp-spaced steps), Beer + powder (Schneider), Oz multiple-scattering octaves
//    (Wrenninge 2013) with a dual-lobe Henyey-Greenstein phase (silver lining), sky ambient rising with height in the cloud
//    (grey flat bases, lit tops) + a weak warm ground bounce, energy-conserving step integration (Hillaire 2016, Frostbite) —
//    the same recipe as takram-design-engineering/three-geospatial packages/clouds (MIT), which itself needs pmndrs
//    'postprocessing' + its atmosphere package, so it is not dropped in here;
//  · aerial perspective: transmittance-weighted mean depth (Hillaire 2016) fades the cloud colour into the scene fog colour
//    (= metered sky horizon) with the deck's clear-air factor (?vclfog), plus a 0→3° horizon fade → clouds sink into the haze band.
// Geometry: a camera-centred sphere at 0.9 × camera.far, depthWrite off, drawn first among transparents: opaque scene parts
// (中条山, buildings) occlude it by depth; the planar-mirror camera renders it from the mirrored eye (y → 2·WL − y), which is
// exactly the reflected view of a horizontal layer. Wind: the shared WIND.uWind / WIND.drift (cloud-1) moves the weather map
// and evolves the shape noise; the cloud-shadow map (wind.js CUSH) is rebuilt from the SAME weather array → shadows on the ground
// sit under the clouds. Tiers ?vclq= 1 phone (24 steps, 2 sun steps, no detail) · 2 desktop (56, 4) · 3 (96, 5).
import * as THREE from 'three';
import { WIND, CU_P } from './wind.js';
import { noise3D } from './vcloud.js';

const Q = new URLSearchParams(typeof location !== 'undefined' ? location.search : '');
// on/off: ?vcl=1 forces on, ?vcl=0 off; default VCL_DEFAULT (desktop only; phones keep the box cumulus unless ?vcl=1)
export const VCL_DEFAULT = false;
export function vclOn(mobile) { const v = Q.get('vcl'); return v === '1' ? true : v === '0' ? false : (VCL_DEFAULT && !mobile); }

// tileable value-noise fbm + Worley on a periodic grid, all on the CPU once (512² ≈ 60 ms)
function weatherMap(S, seed = 29) {
  let s = seed; const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  const sm = (t) => t * t * (3 - 2 * t);
  const value = (f) => { const g = new Float32Array(f * f); for (let i = 0; i < g.length; i++) g[i] = rnd();
    return (u, v) => { const x = u * f, y = v * f, x0 = Math.floor(x), y0 = Math.floor(y), tx = sm(x - x0), ty = sm(y - y0);
      const G = (i, j) => g[(((j % f) + f) % f) * f + (((i % f) + f) % f)];
      return (G(x0, y0) * (1 - tx) + G(x0 + 1, y0) * tx) * (1 - ty) + (G(x0, y0 + 1) * (1 - tx) + G(x0 + 1, y0 + 1) * tx) * ty; }; };
  const worley = (f) => { const p = new Float32Array(f * f * 2); for (let i = 0; i < p.length; i++) p[i] = rnd();
    return (u, v) => { const x = u * f, y = v * f, cx = Math.floor(x), cy = Math.floor(y); let m = 9;
      for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) { const ix = cx + i, iy = cy + j, w = ((((iy % f) + f) % f) * f + (((ix % f) + f) % f)) * 2;
        const dx = ix + p[w] - x, dy = iy + p[w + 1] - y, d = dx * dx + dy * dy; if (d < m) m = d; }
      return Math.min(1, Math.sqrt(m)); }; };
  // 72 km tile: 8 → 9 km systems, 24 → 3 km cumulus cells, 48/96 → 1.5/0.75 km sub-cells; type field 3 → 24 km regions
  const v8 = value(8), v16 = value(16), v32 = value(32), w24 = worley(24), w48 = worley(48), t3 = value(3), t6 = value(6);
  const R = new Float32Array(S * S), G = new Float32Array(S * S);
  for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) { const u = (i + 0.5) / S, v = (j + 0.5) / S, k = j * S + i;
    const big = v8(u, v) * 0.6 + v16(u, v) * 0.28 + v32(u, v) * 0.12;            // where clouds cluster (systems / streets)
    const cell = (1 - w24(u, v)) * 0.7 + (1 - w48(u, v)) * 0.3;                    // individual cumulus heads
    R[k] = Math.min(1, Math.max(0, big * 0.62 + cell * 0.55 - 0.18));
    G[k] = Math.min(1, Math.max(0, (t3(u, v) * 0.7 + t6(u, v) * 0.3 - 0.3) * 1.9)); }   // 0 = flat stratocumulus … 1 = cumulus
  // V1b: rank-normalise R to a uniform 0…1 → ?vclcov = the fraction of the map under cloud (V1 raw R spanned .27–.70 only:
  // coverage .42 left 1 % of the sky cloudy)
  const ord = Array.from(R.keys()).sort((a, b) => R[a] - R[b]); for (let i = 0; i < ord.length; i++) R[ord[i]] = i / (ord.length - 1);
  return { R, G, S };
}

export function cloudLayer({ WL, C0, tier = 2, mobile = false }) {
  const q = (k, d) => (Q.get(k) !== null ? +Q.get(k) : d);
  const T = q('vclq', mobile ? 1 : tier);
  const NS = T <= 1 ? 24 : T >= 3 ? 96 : 56, NL = T <= 1 ? 2 : T >= 3 ? 5 : 4;
  const BASE = WL + q('vclb', 1700), THICK = q('vclh', 1100);   // base 1.7 km above the brine 【估 运城 summer LCL 1.5–2.5 km】
  const S = 512, W = weatherMap(S);
  const COV = q('vclcov', 0.5), CMAX = q('vclcmax', 0.8).toFixed(3);
  const wdata = new Uint8Array(S * S * 4);
  for (let k = 0; k < S * S; k++) { wdata[k * 4] = Math.round(W.R[k] * 255); wdata[k * 4 + 1] = Math.round(W.G[k] * 255); wdata[k * 4 + 3] = 255; }
  const wtex = new THREE.DataTexture(wdata, S, S); wtex.wrapS = wtex.wrapT = THREE.RepeatWrapping; wtex.magFilter = THREE.LinearFilter;
  wtex.minFilter = THREE.LinearFilter; wtex.needsUpdate = true;
  const ntex = noise3D(T <= 1 ? 32 : 48, 11);
  // shadow coverage (wind.js CUSH map, same mapping as the shader's weather lookup): column density proxy at 30 % height
  const shadowMap = () => { const m = new Uint8Array(S * S), lo = 1 - COV;
    for (let k = 0; k < S * S; k++) { const c = W.R[k]; m[k] = Math.round(Math.min(1, Math.max(0, (c - lo) / 0.3)) * 0.85 * 255); }
    const t = new THREE.DataTexture(m, S, S, THREE.RedFormat, THREE.UnsignedByteType); t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.unpackAlignment = 1; t.needsUpdate = true; return t; };

  const U = {
    uWx: { value: wtex }, uNoise: { value: ntex }, uWind: WIND.uWind, uDrift: { value: WIND.drift }, uC0: { value: new THREE.Vector2(C0.x, C0.z) },
    uSun: { value: new THREE.Vector3(0, 1, 0) }, uSunC: { value: new THREE.Color(1, 1, 1) }, uAmbC: { value: new THREE.Color(0.7, 0.76, 0.86) },
    uGndC: { value: new THREE.Color(0.35, 0.33, 0.3) }, uFogC: { value: new THREE.Color(0.73, 0.78, 0.82) }, uFogD: { value: 2.6e-4 },
    uLay: { value: new THREE.Vector4(BASE, THICK, COV, q('vcld', 1)) },       // base, thickness, coverage, density ×
    uK: { value: new THREE.Vector4(q('vclsig', 0.02), q('vcldet', 0.32), q('vclfog', 0.15), q('vclms', 1)) },   // σ per m at d = 1, detail erosion, clear-air fog factor, multi-scatter
    uScale: { value: new THREE.Vector2(1 / q('vclss', 2600), 1 / q('vclds', 900)) },   // shape / detail noise periods (m)
    uD: { value: 20000 },
  };
  const mat = new THREE.ShaderMaterial({
    uniforms: U, transparent: true, depthWrite: false, depthTest: true, fog: false, side: THREE.BackSide,
    vertexShader: /* glsl */`
      uniform float uD; varying vec3 vDir;
      void main() { vDir = position; vec3 wp = cameraPosition + position * uD;
        gl_Position = projectionMatrix * viewMatrix * vec4( wp, 1.0 ); }`,
    fragmentShader: /* glsl */`
      precision highp float; precision highp sampler3D;
      #define NS ${NS}
      #define NL ${NL}
      #define DETAIL ${T <= 1 ? 0 : 1}
      uniform sampler2D uWx; uniform sampler3D uNoise; uniform vec4 uWind; uniform vec2 uDrift, uC0;
      uniform vec3 uSun, uSunC, uAmbC, uGndC, uFogC; uniform float uFogD; uniform vec4 uLay, uK; uniform vec2 uScale;
      varying vec3 vDir;
      float hg( float c, float g ) { float g2 = g * g; return ( 1.0 - g2 ) / pow( 1.0 + g2 - 2.0 * g * c, 1.5 ); }   // ×4π
      float rmp( float v, float a, float b, float c, float d ) { return c + ( v - a ) / ( b - a ) * ( d - c ); }
      vec2 wx( vec3 p ) { return texture2D( uWx, ( p.xz - uDrift - uC0 ) / ${CU_P.toFixed(1)} + 0.5 ).rg; }
      // density at p (world, metres); 0 outside. lod 0 = full (shape + detail), 1 = shape only (sun rays)
      float dens( vec3 p, int lod ) {
        float h = ( p.y - uLay.x ) / uLay.y; if ( h < 0.0 || h > 1.0 ) return 0.0;
        vec2 w = wx( p ); float typ = w.g;
        // height gradient by cloud type: stratocumulus 0–35 % of the slab, cumulus 0–100 %; flat dense base, rounded top
        float top = mix( 0.32, 1.0, typ );
        float grad = smoothstep( 0.0, 0.06, h ) * ( 1.0 - smoothstep( top * 0.45, top, h ) );
        // coverage shrinks with height → domes narrow upward (Schneider shape-altering)
        float cov = clamp( ( w.r - ( 1.0 - uLay.z ) ) / 0.3 - h * mix( 0.1, 0.45, typ ), 0.0, 1.0 );   // local coverage 0…1 over the outer 30 % of the cloudy fraction
        if ( cov * grad <= 0.0 ) return 0.0;
        vec3 sp = p * uScale.x + vec3( 0.33, 0.12, 0.17 ) * ( uWind.w * 4e-4 );
        float n = texture( uNoise, sp ).r;
        float k = uLay.z > 0.0 ? ${CMAX} * cov : 0.0;   // V1b: noise carves the cores too (cumulus turrets), gradient multiplies → flat base
        float d = clamp( rmp( n, 1.0 - k, 1.0, 0.0, 1.0 ), 0.0, 1.0 ) * grad * min( cov * 1.5, 1.0 );
#if DETAIL
        if ( lod == 0 && d > 0.0 ) {
          float dn = texture( uNoise, p * uScale.y + vec3( uWind.w * 1.5e-3, 0.0, 0.0 ) ).g;
          d = clamp( rmp( d, dn * uK.y * mix( 1.0, 0.5, h ), 1.0, 0.0, 1.0 ), 0.0, 1.0 );   // erode the edges, wispier low
        }
#endif
        return d * uLay.w;
      }
      void main() {
        vec3 rd = normalize( vDir ), ro = cameraPosition;
        if ( rd.y < 0.002 ) discard;
        float t0 = ( uLay.x - ro.y ) / rd.y, t1 = ( uLay.x + uLay.y - ro.y ) / rd.y;
        t0 = max( t0, 0.0 ); if ( t0 > 60000.0 ) discard;
        t1 = min( t1, t0 + 26000.0 );
        float dt = ( t1 - t0 ) / float( NS );
        float jit = fract( 52.9829189 * fract( dot( gl_FragCoord.xy, vec2( 0.06711056, 0.00583715 ) ) ) );   // IGN (Jimenez 2014)
        float c = dot( rd, uSun );
        float sig = uK.x;
        float Tr = 1.0, tw = 0.0, ws = 0.0; vec3 L = vec3( 0.0 );
        for ( int i = 0; i < NS; i++ ) {
          float t = t0 + ( float( i ) + jit ) * dt; vec3 p = ro + rd * t;
          float d = dens( p, 0 );
          if ( d > 0.003 ) {
            float od = 0.0, ls = 60.0;   // sun ray: 60, 120, 240, 480, 960 m
            for ( int j = 0; j < NL; j++ ) { od += dens( p + uSun * ls, 1 ) * ls; ls *= 2.0; }
            od *= sig;
            float ext = d * sig;
            float powder = 1.0 - 0.75 * exp( - ext * 160.0 );                       // dark crisp edges facing away from the sun
            float ms = 0.0, a = 1.0, b = 1.0, g = 1.0;
            for ( int o = 0; o < 4; o++ ) { ms += a * exp( - od * b ) * ( hg( c, 0.7 * g ) * 0.55 + hg( c, -0.2 * g ) * 0.45 ); a *= 0.5 * uK.w; b *= 0.5; g *= 0.5; }
            float h = clamp( ( p.y - uLay.x ) / uLay.y, 0.0, 1.0 );
            vec3 S = uSunC * ms * powder + uAmbC * mix( 0.38, 1.0, sqrt( h ) ) + uGndC * ( 1.0 - h ) * 0.12;
            float tr = exp( - ext * dt );
            L += Tr * ( S - S * tr );
            tw += Tr * ( 1.0 - tr ) * t; ws += Tr * ( 1.0 - tr );
            Tr *= tr; if ( Tr < 0.01 ) break;
          }
        }
        float a = 1.0 - Tr; if ( a < 0.003 ) discard;
        float dm = tw / max( ws, 1e-5 );
        float f = exp( - uFogD * uK.z * dm );                                       // clear air above the haze (deck uCF)
        vec3 col = L / a;
        col = mix( uFogC, col, f );
        a *= smoothstep( 0.002, 0.05, rd.y );                                        // sink into the horizon band
        gl_FragColor = vec4( col, a );
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const g = new THREE.SphereGeometry(1, 48, 24);
  const mesh = new THREE.Mesh(g, mat); mesh.frustumCulled = false; mesh.castShadow = mesh.receiveShadow = false;
  mesh.renderOrder = -2; mesh.name = 'sl-vcl'; mesh.userData.noAO = true;
  mesh.onBeforeRender = (r, sc, cam) => { U.uD.value = 0.9 * cam.far; };
  const SK = q('vclsun', 0.42), AK = q('vclamb', 0.24), sky = new THREE.Color(0.74, 0.82, 1.0), gnd = new THREE.Color(0.42, 0.38, 0.32);
  const tick = (L, sunDir, scene) => {
    if (sunDir) U.uSun.value.copy(sunDir).normalize();
    if (L && L.sunI !== undefined) { U.uSunC.value.copy(L.sunCol || U.uSunC.value).multiplyScalar(SK * L.sunI + 0.02);
      U.uAmbC.value.copy(sky).multiplyScalar(AK * L.sunI + 0.02); U.uGndC.value.copy(gnd).multiplyScalar(AK * L.sunI + 0.01); }
    if (scene && scene.fog) { U.uFogC.value.copy(scene.fog.color); U.uFogD.value = scene.fog.density ?? 2.6e-4; }
  };
  return { mesh, tick, shadowMap, base: BASE, thick: THICK, info: { tier: T, NS, NL, base: BASE, thick: THICK, cov: COV } };
}
