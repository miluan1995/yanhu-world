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
//  · aerial perspective: transmittance-weighted mean depth (Hillaire 2016) fades the cloud colour into the EXISTING scene fog
//    (ATMO fog colour + forward-scatter lobe, FogExp2 × the deck's ?cloudfog) — no new haze term; 0→3° horizon alpha fade.
// Geometry: a camera-centred sphere at 0.9 × camera.far, depthWrite off, drawn first among transparents: opaque scene parts
// (中条山, buildings) occlude it by depth; the planar-mirror camera renders it from the mirrored eye (y → 2·WL − y), which is
// exactly the reflected view of a horizontal layer. Wind: the shared WIND.uWind / WIND.drift (cloud-1) moves the weather map
// and evolves the shape noise; the cloud-shadow map (wind.js CUSH) is rebuilt from the SAME weather array → shadows on the ground
// sit under the clouds. Tiers ?vclq= 1 phone (24 steps, 2 sun steps, no detail) · 2 desktop (56, 4) · 3 (96, 5).
import * as THREE from 'three';
import { WIND, CU_P } from './wind.js';
import { noise3D } from './vcloud.js';
import { SKY2, S2_GLSL, s2Uniforms } from './skylut.js';   // sky-1: the LUT atmosphere's in-scatter veils the layer (IMPOSSIBLE #42)

const Q = new URLSearchParams(typeof location !== 'undefined' ? location.search : '');
// on/off: ?vcl=1 forces on, ?vcl=0 off; default VCL_DEFAULT (desktop only; phones keep the box cumulus unless ?vcl=1)
export const VCL_DEFAULT = true;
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
  const COV = q('vclcov', 0.45), SKEW = q('vclskew', 500).toFixed(1), BIAS = q('vclbias', 0.35).toFixed(3), CFW = q('vclcfw', 0.6).toFixed(3);
  const wdata = new Uint8Array(S * S * 4);
  for (let k = 0; k < S * S; k++) { wdata[k * 4] = Math.round(W.R[k] * 255); wdata[k * 4 + 1] = Math.round(W.G[k] * 255); wdata[k * 4 + 3] = 255; }
  const wtex = new THREE.DataTexture(wdata, S, S); wtex.wrapS = wtex.wrapT = THREE.RepeatWrapping; wtex.magFilter = THREE.LinearFilter;
  wtex.minFilter = THREE.LinearFilter; wtex.needsUpdate = true;
  const ntex = noise3D(T <= 1 ? 32 : 48, 11);
  // shadow coverage (wind.js CUSH map, same mapping as the shader's weather lookup): column density proxy at 30 % height
  const shadowMap = () => { const m = new Uint8Array(S * S), cfw = +CFW, b = +BIAS;
    // cloud-vol-1c: same weather-density formula as the shader at 30 % of the cloud's own height, × .5 mean shape erosion
    for (let k = 0; k < S * S; k++) { const hT = Math.min(0.3 / (0.38 + 0.62 * W.G[k]), 0.99), x = Math.min(Math.max(Math.pow(hT, b) * 2 - 1, -1), 1);
      const f = 1 - COV * (1 - x * x), d = Math.min(Math.max((W.R[k] + (1 - W.R[k]) * cfw - f) / cfw, 0), 1);
      m[k] = Math.round(Math.min(1, d * 1.6) * 0.85 * 255); }
    const t = new THREE.DataTexture(m, S, S, THREE.RedFormat, THREE.UnsignedByteType); t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.unpackAlignment = 1; t.needsUpdate = true; return t; };

  const U = {
    uWx: { value: wtex }, uNoise: { value: ntex }, uWind: WIND.uWind, uDrift: { value: WIND.drift }, uC0: { value: new THREE.Vector2(C0.x, C0.z) },
    uSun: { value: new THREE.Vector3(0, 1, 0) }, uSunC: { value: new THREE.Color(1, 1, 1) }, uAmbC: { value: new THREE.Color(0.7, 0.76, 0.86) },
    uGndC: { value: new THREE.Color(0.35, 0.33, 0.3) }, uFogC: { value: new THREE.Color(0.73, 0.78, 0.82) }, uFogD: { value: 2.6e-4 },
    uLay: { value: new THREE.Vector4(BASE, THICK, COV, q('vcld', 1)) },       // base, thickness, coverage, density ×
    uK: { value: new THREE.Vector4(q('vclsig', 0.035), q('vcldet', 1), q('cloudfog', 0.15), q('vclms', 1)) },   // σ per m at d = 1, detail erosion, clear-air fog factor, multi-scatter
    uScale: { value: new THREE.Vector2(1 / q('vclss', 2600), 1 / q('vclds', 900)) },   // shape / detail noise periods (m)
    uD: { value: 20000 },
    uMir: { value: 0 },
    uOv: { value: 0 },
    uHz: { value: 0 },   // 1j: AOD veil weight = lighting.js skyHaze increment 0.7·(AOD − .25)   // weather-fix-1 coupling: 0 = 晴 (as tuned) … 1 = 阴/雨/雪 (flat overcast deck, no towers)   // 1f: 1 while the planar-mirror camera renders the layer
    uSoft: { value: new THREE.Vector4(q('vclcon', 0.7), q('vclmcon', 0.55), q('vclma', 0.8), q('vclme', 0.15)) },   // 1f: contrast main / mirror, mirror alpha ×, mirror edge widening (each side)
    // the shared ATMO uniforms (lighting.js; window.__yhAtmo avoids a circular import) — zeros when ATMO is off = plain fog colour
    uAtmoSunDir: (typeof window !== 'undefined' && window.__yhAtmo?.on) ? window.__yhAtmo.sunDir : { value: new THREE.Vector3(0, 1, 0) },
    uAtmoScat: (typeof window !== 'undefined' && window.__yhAtmo?.on) ? window.__yhAtmo.sunScat : { value: new THREE.Color(0, 0, 0) },
    uAtmoG: (typeof window !== 'undefined' && window.__yhAtmo?.on) ? window.__yhAtmo.scatG : { value: 1 },
  };
  if (SKY2) s2Uniforms({ uniforms: U });   // sky-1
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
      uniform vec3 uSun, uSunC, uAmbC, uGndC, uFogC; uniform float uFogD; uniform vec3 uAtmoSunDir, uAtmoScat; uniform float uAtmoG; uniform vec4 uLay, uK; uniform vec2 uScale; uniform float uMir; uniform vec4 uSoft; uniform float uOv; uniform float uHz;
      varying vec3 vDir;
      ${SKY2 ? '#define YH_SKY2V 1\n' + S2_GLSL : ''}
      float hg( float c, float g ) { float g2 = g * g; return ( 1.0 - g2 ) / pow( 1.0 + g2 - 2.0 * g * c, 1.5 ); }   // ×4π
      float rmp( float v, float a, float b, float c, float d ) { return c + ( v - a ) / ( b - a ) * ( d - c ); }
      vec2 wx( vec3 p ) { return texture2D( uWx, ( p.xz - uDrift - uC0 ) / ${CU_P.toFixed(1)} + 0.5 ).rg; }
      // ---- density (cloud-vol-1c, after reading the sources; see research/nature-refs/CLOUDS.md) ----
      // takram three-clouds sampleWeather/sampleMedia (MIT) = Schneider/Nubis density model:
      //  · weather density = remapClamped( mix( w, 1, cfw ), f, f + cfw ), f = 1 − coverage · shapeAltering(h) (Skybolt/takram)
      //  · shapeAltering(h) = 1 − ( 2 h^bias − 1 )² — semicircle: clouds round off toward the top, flat at the base
      //  · shape erosion = remapClamped( d, (1 − shapeNoise) · shapeAmount, 1 )  (Nubis 'remap keeps the core')
      //  · detail: modifier = mix( detail⁶, 1 − detail, remap(h, .2, .4) ) — whispy low, billowy high (Nubis slide 40)
      //    d = remapClamped( 2 d, modifier · .5, 1 )
      //  · density profile .75 h + .25 (denser toward the top, Schneider 'density increases with altitude')
      // wind skew of the tops: p += h · wind · 500 m (Nubis slide 38); evolution scrolls the shape noise (uWind.w)
      float rc( float v, float a, float b ) { return clamp( ( v - a ) / max( b - a, 1e-4 ), 0.0, 1.0 ); }   // guarded: a = b (shape noise 0) would be 0/0
      float dens( vec3 p, int lod, out float hOut ) {
        float h = ( p.y - uLay.x ) / uLay.y; hOut = h; if ( h < 0.0 || h > 1.0 ) return 0.0;
        vec3 q = p + vec3( uWind.x, 0.0, uWind.y ) * ( h * ${SKEW} );
        vec2 w = wx( q ); float typ = w.g * ( 1.0 - uOv );   // overcast: stratiform only (no cumulus towers)
        float hT = h / mix( 0.38, 1.0, typ );                     // cloud type: stratocumulus fill the lower 38 %, cumulus all of it
        if ( hT >= 1.0 ) return 0.0;
        float sa = 1.0 - pow( clamp( pow( hT, ${BIAS} ) * 2.0 - 1.0, -1.0, 1.0 ), 2.0 );
        float f = 1.0 - uLay.z * sa;
        // 1g: mirror = wider coverage edge about the SAME midpoint (1f widened cfw itself, which raised every density → BG3 mirror ≈ overcast)
        // (Bruneton 2010: unresolved ripple slopes blur the reflection; blur keeps the mean)
        float x = mix( w.r, 1.0, ${CFW} ), e = uSoft.w * uMir;
        float d = rc( x, f - e, f + ${CFW} + e );
        if ( d <= 0.0 ) return 0.0;                                 // cheap reject (2D only), Nubis 'cheap sample'
        vec3 sp = q * uScale.x + vec3( 0.33, 0.12, 0.17 ) * ( uWind.w * 4e-4 );
        float sh = texture( uNoise, sp ).r;
        d = rc( d, 1.0 - sh, 1.0 );
#if DETAIL
        if ( lod == 0 && d > 0.0 && uMir < 0.5 ) {   // 1f: no detail erosion in the mirror (its footprint is wider than the detail)
          float dn = texture( uNoise, q * uScale.y + vec3( uWind.w * 1.5e-3, 0.0, 0.0 ) ).g;
          float mo = mix( pow( dn, 6.0 ), 1.0 - dn, rc( hT, 0.2, 0.4 ) ) * uK.y;
          d = rc( d * 2.0, mo * 0.5, 1.0 );
        }
#endif
        return clamp( d * ( 0.75 * hT + 0.25 ), 0.0, 1.0 ) * uLay.w;
      }
      void main() {
        vec3 rd = normalize( vDir ), ro = cameraPosition;
        // 1f: no early discard — the 2×2 quad blur below takes derivatives, which need every pixel of the quad alive
        bool live = rd.y >= 0.002;
        float ry = max( rd.y, 0.002 );
        float t0 = ( uLay.x - ro.y ) / ry, t1 = ( uLay.x + uLay.y - ro.y ) / ry;
        t0 = max( t0, 0.0 ); live = live && t0 <= 60000.0;
        t1 = min( t1, t0 + 26000.0 );
        float dt = ( t1 - t0 ) / float( NS );
        // 1f: the V2h dot pattern = one IGN offset per pixel at 56 steps. Now the 4 pixels of each 2×2 quad take 4 stratified
        // offsets (k/4 + IGN of the quad / 4) and the result is box-averaged over the quad through derivatives (below) →
        // ≈ 4× the step count's banding resolution at the same cost, no visible dither (stills are frozen: no temporal AA).
        vec2 qp = mod( floor( gl_FragCoord.xy ), 2.0 ); float qk = qp.x + 2.0 * qp.y;
        float ign = fract( 52.9829189 * fract( dot( floor( gl_FragCoord.xy * 0.5 ), vec2( 0.06711056, 0.00583715 ) ) ) );   // IGN (Jimenez 2014) per quad
        float jit = fract( ( qk + ign ) * 0.25 + ign * 0.618034 );
        float c = dot( rd, uSun );
        float sig = uK.x;
        float Tr = 1.0, tw = 0.0, ws = 0.0; vec3 L = vec3( 0.0 );
        // primary march: NS jittered steps across the slab (Nubis: 54–96 steps up→horizon; here fixed NS, slab capped 26 km)
        for ( int i = 0; i < NS; i++ ) { if ( !live ) break;
          float t = t0 + ( float( i ) + jit ) * dt; vec3 p = ro + rd * t;
          float h; float d = dens( p, 0, h );
          if ( d > 0.002 ) {
            // sun optical depth: NL exp-spaced steps (Hillaire 5.5.2; takram 100 m × 2ⁿ) + one far sample for
            // shadows of distant clouds (Schneider 2015 'long distance cone sample')
            float od = 0.0, ls = 70.0, hj;
            for ( int j = 0; j < NL; j++ ) { od += dens( p + uSun * ls * ( 0.75 + 0.5 * jit ), 1, hj ) * ls; ls *= 2.0; }
            od += dens( p + uSun * 2400.0, 1, hj ) * 800.0;
            od *= sig;
            float ext = d * sig;
            // multiple scattering: Oz octaves a = b = c = ½ (Wrenninge 2013 via Hillaire 5.8 / takram, 8 octaves)
            float ms = 0.0, a = 1.0, b = 1.0, g = 1.0;
            for ( int o = 0; o < 8; o++ ) { ms += a * exp( - od * b ) * ( hg( c, 0.7 * g ) * 0.5 + hg( c, -0.2 * g ) * 0.5 ); a *= 0.5 * uK.w; b *= 0.5; g *= 0.5; }
            // in-scatter probability (Nubis 2017 slide 68/70): dark edges + darker cloud bases; directional powder (HZD)
            float vprob = pow( rc( h, 0.0, 0.35 ) * 0.85 + 0.15, 0.8 );   // 1e: wider than Nubis .07–.14 (our slab is shallow; V2h bases read white)
            float powder = 1.0 - 0.8 * exp( - ext * 150.0 );                                       // takram powderScale .8, exponent 150
            vec3 S = uSunC * ms * mix( 1.0, powder, 0.5 + 0.25 * ( 1.0 - c ) ) * vprob
                   + uAmbC * ( 0.3 + 0.7 * h )                                                      // sky ambient gradient [a, 1] (Hillaire 5.5.1 / takram h·.5+.5)
                   + uGndC * ( 1.0 - h ) * 0.15 * exp( - d * 2.0 );                                 // weak warm ground bounce at the base
            float tr = exp( - ext * dt );
            L += Tr * ( S - S * tr );                                                                 // Hillaire eq. 17 (σs = σt, albedo 1)
            tw += Tr * ( 1.0 - tr ) * t; ws += Tr * ( 1.0 - tr );
            Tr *= tr; if ( Tr < 0.01 ) break;
          }
        }
        float a = 1.0 - Tr;
        float dm = tw / max( ws, 1e-5 );
        // cloud-vol-1d: NO new haze term — the clouds fade into the scene's existing fog exactly as the old deck did
        // (lighting.js ATMO chain: fogColor = metered sky horizon + the shared forward-scatter lobe yhFc; FogExp2 density ×
        // the deck's clear-air factor ?cloudfog .15, saltlake.js uCF), evaluated at the transmittance-weighted mean depth
        // (Hillaire 5.9.1) instead of the fragment depth. ENV.md: one atmosphere, one veil.
        float fogFactor = 1.0 - exp( - uFogD * uK.z * dm );
        vec3 yhFc = uFogC + uAtmoScat * pow( max( dot( rd, uAtmoSunDir ), 0.0 ), max( uAtmoG, 1.0 ) );
        vec3 col = L / max( a, 1e-4 );
        // 1f: cloud contrast toward the target sky (V2h sky std 29 vs target 16.9, flat white cut-outs): compress the cloud
        // luminance about its lit-side mean (sun + ambient at mid height), more in the mirror (reflection blur, Bruneton 2010 σ²)
        float lm = dot( uSunC * 0.55 + uAmbC * 0.65, vec3( 0.2126, 0.7152, 0.0722 ) ), lc = dot( col, vec3( 0.2126, 0.7152, 0.0722 ) );
        col *= mix( lm, lc, mix( uSoft.x, uSoft.y, uMir ) ) / max( lc, 1e-4 );
        vec3 colL = col;
        col = mix( col, yhFc, fogFactor );
        col = mix( col, yhFc, uHz );
#ifdef YH_SKY2V
        // sky-1: the air between the eye and the layer (mean depth) from the LUT atmosphere — colour·T + the sky's in-scatter in
        // proportion to the transmittance already spent (the haze veil composited IN FRONT of the clouds); replaces fog + uHz
        if ( uS2Amt > 0.0 ) { bool s2m; float s2r = s2Eye( s2m ); vec3 Tc = s2TrSeg( s2r, rd, dm * 0.001 ), Ti = s2TrInf( s2r, rd );
          vec3 w = clamp( ( vec3( 1.0 ) - Tc ) / max( vec3( 1.0 ) - Ti, vec3( 1e-4 ) ), 0.0, 1.0 );
          col = mix( col, colL * Tc + w * s2Sky( s2r, rd ) * uS2E, uS2Amt ); }
#endif   // 1j: the sky's AOD milky veil, same weight, toward the same fog colour (no new haze term)
        a *= smoothstep( 0.002, 0.05, rd.y ) * mix( 1.0, uSoft.z, uMir );          // sink into the horizon band; mirror alpha ×
        if ( !live ) a = 0.0;
        // 1f: 2×2 quad box blur through derivatives (premultiplied): mean = v ∓ ½ dFdx ∓ ½ dFdy by the pixel's quad parity
        vec4 pm = vec4( col * a, a ), sx = vec4( 1.0 - 2.0 * qp.x ) * 0.5, sy = vec4( 1.0 - 2.0 * qp.y ) * 0.5;
        pm = pm + sx * dFdx( pm ); pm = pm + sy * dFdy( pm );
        if ( pm.a < 0.003 ) discard;
        gl_FragColor = vec4( pm.rgb / pm.a, pm.a );
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const g = new THREE.SphereGeometry(1, 48, 24);
  const mesh = new THREE.Mesh(g, mat); mesh.frustumCulled = false; mesh.castShadow = mesh.receiveShadow = false;
  mesh.renderOrder = -2; mesh.name = 'sl-vcl'; mesh.userData.noAO = true;
  mesh.onBeforeRender = (r, sc, cam) => { U.uD.value = 0.9 * cam.far; U.uMir.value = cam.name === 'mirror' ? 1 : 0; };
  const SK = q('vclsun', 0.34), AK = q('vclamb', 0.24), sky = new THREE.Color(0.74, 0.82, 1.0), gnd = new THREE.Color(0.42, 0.38, 0.32);
  // weather-fix-1: window.__yhWx.state.overcast (eased; clear ≤ .5, 阴 .75–.9, 雨/雪 .9). Ramp .5 → .9 so every 晴 reading — and the
  // review cameras (frozen 晴) — keep the tuned layer: coverage → ?vclcovo .95, cloud type → stratocumulus, direct sun in the cloud
  // × .25 (thick deck), ambient × .8 (grey bases). Review cams never read live weather (weather.js), so the gate is unaffected.
  const COVO = q('vclcovo', 0.95), HZK = q('vclhz', 1);
  const tick = (L, sunDir, scene) => {
    { const oc = (typeof window !== 'undefined' && window.__yhWx?.state?.overcast) || 0, w = THREE.MathUtils.smoothstep(oc, 0.5, 0.9);
      U.uOv.value = w; U.uLay.value.z = COV + (COVO - COV) * w;
      const aod = (typeof window !== 'undefined' && window.__yhWx?.state?.aod); U.uHz.value = HZK * THREE.MathUtils.clamp(0.7 * ((aod ?? 0.25) - 0.25), 0, 1); }
    if (sunDir) U.uSun.value.copy(sunDir).normalize();
    if (L && L.sunI !== undefined) { U.uSunC.value.copy(L.sunCol || U.uSunC.value).multiplyScalar((SK * L.sunI + 0.02) * (1 - 0.75 * U.uOv.value));
      U.uAmbC.value.copy(sky).multiplyScalar((AK * L.sunI + 0.02) * (1 - 0.2 * U.uOv.value)); U.uGndC.value.copy(gnd).multiplyScalar(AK * L.sunI + 0.01); }
    if (scene && scene.fog) { U.uFogC.value.copy(scene.fog.color); U.uFogD.value = scene.fog.density ?? 2.6e-4; }
  };
  return { mesh, tick, shadowMap, base: BASE, thick: THICK, info: { tier: T, NS, NL, base: BASE, thick: THICK, cov: COV } };
}
