// look-1 · street-lamp light pools on the ground at night (work/look-1/RESEARCH.md §B); look-2 (work/look-2/RESEARCH.md §B):
// pools hug kerb steps (view bias) and spill behind the pole onto the walk, and wall / garden lamps register here too.
// Before: the lamp heads glowed (emissive) but nothing lit the ground — streets read near-black at night (street_night,
// f1eye_night, bollard_night). Real-time lights per lamp are out (three.js is forward: every light costs in every lit pixel,
// and changing the light count recompiles every material; Android/Arm guidance: no dynamic lights on mobile). Studios fake
// city-scale lamp light as material (UE "City Lights": 3278 lamps, no light actors; Feature Library "many lamps, few lights":
// pools on the ground in one instanced draw). So: every lamp a FurnKit places (city m3 cobra lamps, kitv street-kit lamps,
// 盐湖大道 宫灯, look-2 支路 / 庭院 / wall lamps) registers the ground point under its head here, and all pools are ONE InstancedMesh:
// a flat quad per lamp, elliptical falloff, additive, no depth write, 3 cm above the lamp's base, attenuated by the scene fog's
// own transmittance (an additive pool must not pick up the fog colour) and faded out 1.5 → 3 km. Hidden by day (no draw, no
// tris); at night +1 draw, +2 tris per lamp, no textures.
// look-2 · size: 3.2 h along × 2.3 h across, centred at reach − 0.15 h from the pole (the pool now spills ~1.1 h behind the pole
// onto the walk: 红旗东街 way 357208501, f1eye_night). View bias (Unity URP decal "Mesh Bias: View Bias", RESEARCH.md B4): each
// vertex moves toward the camera by 0.45 m / sin(view elevation) (≤ 3 m) — the screen position is unchanged, only depth comes
// nearer, so a kerb or a paving step up to 0.45 m higher no longer cuts the pool with a hard line (bollard_night).
// Intensity follows the lamp heads' own night curve (FurnKit.night: sun +2° → −4°) × lighting.lampK (exposure-compensated).
// ?lpool=0 off · ?lpool=<strength> (0.2)
import * as THREE from 'three';

const Q = new URLSearchParams(typeof location !== 'undefined' ? location.search : '');
const LP = Q.get('lpool');
export const LPOOL_ON = LP !== '0';
const STRENGTH = LP && LP !== '1' && LP !== '0' && Number.isFinite(+LP) ? +LP : 0.2;

const pending = [];   // [x, y, z, along_x, along_z, lenAlong, lenAcross, k]
let scene = null, mesh = null, timer = 0;
const mat = new THREE.ShaderMaterial({
  uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { uI: { value: 0 }, uCol: { value: new THREE.Color(1.0, 0.78, 0.5) } }]),
  vertexShader: `
    varying vec2 vP; varying float vK;
    #include <fog_pars_vertex>
    void main() {
      vP = uv * 2.0 - 1.0;
      #ifdef USE_INSTANCING_COLOR
        vK = instanceColor.r;
      #else
        vK = 1.0;
      #endif
      vec4 wp = modelMatrix * instanceMatrix * vec4( position, 1.0 );
      vec3 toC = cameraPosition - wp.xyz; float dC = max( length( toC ), 1e-3 );
      wp.xyz += toC / dC * min( 0.45 / max( abs( toC.y ) / dC, 0.15 ), min( 3.0, dC * 0.5 ) );   // view bias: same pixel, nearer depth
      vec4 mvPosition = viewMatrix * wp;
      gl_Position = projectionMatrix * mvPosition;
      #include <fog_vertex>
    }`,
  fragmentShader: `
    uniform float uI; uniform vec3 uCol; varying vec2 vP; varying float vK;
    #include <fog_pars_fragment>
    void main() {
      float r2 = dot( vP, vP );
      if ( r2 >= 1.0 ) discard;
      float f = ( 1.0 - r2 ); f *= f; f *= 0.4 + 0.6 * exp( - r2 * 6.0 );   // soft pool with a brighter core under the head
      float T = 1.0;
      #ifdef USE_FOG
        #ifdef YH_HFOG
          T = exp( - fogDensity * vFogDepth * yhFogF( cameraPosition.y, vFogY ) );
        #else
          T = exp( - fogDensity * vFogDepth );
        #endif
        T *= 1.0 - smoothstep( 1500.0, 3000.0, vFogDepth );
      #endif
      gl_FragColor = vec4( uCol * ( uI * vK * f * T ), 1.0 );
    }`,
  fog: true, transparent: true, depthWrite: false, depthTest: true,
  polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
  blending: THREE.AdditiveBlending,
});
mat.toneMapped = true;

function rebuild() {
  timer = 0; if (!scene || !pending.length) return;
  if (mesh) { scene.remove(mesh); mesh.geometry.dispose(); mesh.dispose?.(); }
  const g = new THREE.PlaneGeometry(1, 1); g.rotateX(-Math.PI / 2);   // local x = across the road, local z = along it
  mesh = new THREE.InstancedMesh(g, mat, pending.length);
  const M = new THREE.Matrix4(), c = new THREE.Color();
  pending.forEach(([x, y, z, ax, az, la, lc, k], i) => {
    // basis: x̂ = across (az, −ax), ŷ = up, ẑ = along (ax, az); scaled (lc, 1, la)
    M.set(az * lc, 0, ax * la, x, 0, 1, 0, y, -ax * lc, 0, az * la, z, 0, 0, 0, 1);
    mesh.setMatrixAt(i, M); mesh.setColorAt(i, c.setRGB(k, k, k));
  });
  mesh.instanceMatrix.needsUpdate = true; if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  mesh.name = 'lamp-pools'; mesh.frustumCulled = false; mesh.castShadow = mesh.receiveShadow = false; mesh.renderOrder = 1;
  mesh.visible = mat.uniforms.uI.value > 1e-4;
  scene.add(mesh);
  window.__yhLampPools = { n: pending.length, tris: pending.length * 2 };
}
const schedule = () => { if (!timer) timer = setTimeout(rebuild, 400); };

// lamp: base (x, y, z), yaw (FurnKit convention: local −x → world (−cos yaw, 0, sin yaw) = the arm over the road), reach (m from
// the pole to the head), h (mount height), k (relative strength). double = a second head on the opposite arm.
export function addLampPool(x, y, z, yaw, { reach = 2.45, h = 10.7, k = 1, double = false } = {}) {
  if (!LPOOL_ON) return;
  const dx = -Math.cos(yaw), dz = Math.sin(yaw);                    // toward the road (the arm)
  const ax = dz, az = -dx;                                          // along the road (perpendicular to the arm)
  const la = 3.2 * h, lc = 2.3 * h, off = reach - 0.15 * h;         // look-2: 32 × 23 m at 10 m mounting, ~10 m of it behind the pole (walk) 【估】
  for (const s of double ? [1, -1] : [1]) pending.push([x + s * dx * off, y + 0.03, z + s * dz * off, ax, az, la, lc, k]);
  schedule();
}

export function initLightPool(sc, lighting) {
  if (!LPOOL_ON) return;
  scene = sc; schedule();
  const tick = () => {
    const L = lighting || window.__yhLighting, sd = L?.su?.sunPosition?.value;
    if (sd) {
      const el = Math.asin(Math.max(-1, Math.min(1, sd.y / (Math.hypot(sd.x, sd.y, sd.z) || 1))));
      const n = THREE.MathUtils.smoothstep(-el, -0.035, 0.07);       // same curve as the lamp heads (furniture.js FurnKit.night)
      mat.uniforms.uI.value = n * STRENGTH * (L.lampK ?? 1);   // display-referred like the heads
      if (mesh) mesh.visible = n > 1e-3;
    }
    requestAnimationFrame(tick);
  };
  tick();
}
