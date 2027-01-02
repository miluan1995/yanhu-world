// look-1 · street-lamp light pools on the ground at night (work/look-1/RESEARCH.md §B); look-2 (work/look-2/RESEARCH.md §B):
// pools hug kerb steps (view bias) and spill behind the pole onto the walk, and wall / garden lamps register here too.
// look-3 (work/look-3/RESEARCH.md B): physical falloff, LED white on the street lamps, wall washes, lamp light on props.
// Before look-1: the lamp heads glowed (emissive) but nothing lit the ground — streets read near-black at night. Real-time lights
// per lamp are out (three.js is forward: every light costs in every lit pixel, and changing the light count recompiles every
// material; Android/Arm guidance: no dynamic lights on mobile). Studios fake city-scale lamp light as material (UE "City Lights":
// 3278 lamps, no light actors; Feature Library "many lamps, few lights": pools on the ground in one instanced draw). So: every lamp a
// FurnKit places registers the ground point under its head here, and all pools are ONE InstancedMesh: a quad per lamp, additive, no
// depth write, attenuated by the scene fog's own transmittance (an additive pool must not pick up the fog colour) and faded out
// 1.5 → 3 km. Hidden by day (no draw, no tris); at night +1 draw, +2 tris per pool, no textures.
// View bias (Unity URP decal "Mesh Bias: View Bias", look-2 RESEARCH B4): each vertex moves toward the camera by 0.45 m / sin(view
// elevation) (≤ 3 m) — same pixel, nearer depth — so a kerb or paving step ≤ 0.45 m no longer cuts the pool.
// look-3 · falloff: look-2's pools were flat, beige and overlapped into one bright sheet (f1eye_night). The ground under a lamp
// at height h gets E(d) = I·cos³θ / h² = E0 · (1 + (d/h)²)^−3/2 (inverse square × Lambert cosine; Frostbite "Moving to PBR" §4.4),
// windowed to 0 at the quad edge with Karis' smooth window (1 − (d/R)⁴)² (same notes) — between two lamps 30 m apart at 10.7 m
// the ground falls to ~10 % of the peak, so each lamp reads as its own pool with darker gaps. Along the road the cut-off
// luminaire throws further than across (ρ scaled 1/1.25 along, 1/0.9 across 【估】). Peak 0.12 (was 0.2).
// look-3 · colour: 运城's main streets were re-lamped from high-pressure sodium to LED (运城晚报 2024-08-12, 2万+ lamps; 学苑路
// 500 LED heads 2025-04); CJJ 45-2015 §4.1.3: LED CCT ≤ 5000 K, mid/low preferred → the cobra street lamps are a neutral LED white
// 【估 ≈ 4000 K seen by a night-adapted eye/camera】; 宫灯 lanterns (金黄色仿古灯), garden and wall lamps stay warm (≈ 3000 K 【估】).
// look-3 · wall washes: a wall lamp also lights its own wall (street_night: pools floated on black ground beside black walls): a
// second, vertical quad on the wall under the lamp, same falloff.
// look-3 · props: vertical street furniture (bollards, rails, bins, poles, trees …) never caught the pool (bollard_night: black
// silhouettes). Every instanced mesh in the scene gets two per-instance attributes once (CPU, at load and when tiles stream in):
// the lamp light reaching its base, E0 · h² / D² summed over the lamps within reach, and the mean direction to them (small static
// meshes — street-kit chunks, walls — get it per vertex, vertical faces only); lighting.js
// adds albedo × that × (0.25 + 0.75 N·L) at night (Unity light probes in spirit: one sample per object, no per-pixel lamp loop).
// look-4: pools blend with MAX (overlaps never sum), a tighter street / lantern beam (BEAM), wall-lamp pools reach 3 h from the
// wall, and props that share a geometry get their own geometry object so their lamp light is their own (bollard_night).
// ?lpool=0 off
import * as THREE from 'three';

const Q = new URLSearchParams(typeof location !== 'undefined' ? location.search : '');
export const LPOOL_ON = Q.get('lpool') !== '0';
export const LPOOL_BOOST = Q.get('lpool_boost') !== '0';
const LP_OPT = Q.get('lpopt') !== '0';
export function lampPoolStrength(boost = LPOOL_BOOST) {
  return boost ? 0.13 : 0.12;
}
export function lampPoolBeam(h, boost = LPOOL_BOOST) {
  return boost && h >= 7.5 ? 1.65 : 2.2;
}
// asymmetric street luminaire (cut-off cobra head): the ground pool peaks ahead of the head, over the lanes, not under it
export function lampPoolThrow(h, boost = LPOOL_BOOST) {
  return boost && h >= 7.5 ? +(0.35 * h).toFixed(2) : 0;
}
export function shouldRunLightProps({ lampN, lampsLen, now, lastAdd, hasTimer, lpOpt = true } = {}) {
  if (!lampsLen || hasTimer) return false;
  if (now - lastAdd < 1500) return false;
  if (lpOpt && !(lampN > 1e-4)) return false;
  return true;
}
// look-4: wall-lamp pool reach (× mount height, total quad size) and the street / lantern beam: ρ = d / (h / BEAM), so the pool
// falls to half its peak at 0.35 h (was 0.77 h) — f1eye_night stood inside one 30 m pool that filled the whole walk as an even
// grey sheet; with the tighter beam each lamp reads as its own pool with dark ground between (Colab sweep 1 / 1.6 / 2.2, kept 2.2)
const WALLP = 6, BEAM = 2.2;
// night-fill: lamp light on props × PROPK — once main's night floor was cut the lamp-lit tree canopies and bollards stood out as
// bright yellow-green / white (Colab sweep 1 vs 0.6); ground pools use lampPoolStrength() while props stay on PROP_STRENGTH
const PROPK = 0.55;
const PROP_STRENGTH = 0.12, RHO_G = 0.2;   // prop-lighting peak (unchanged); ground albedo it stands for 【估】
export const LAMP_LED = new THREE.Color(1.0, 0.95, 0.88), LAMP_WARM = new THREE.Color(1.0, 0.74, 0.45);   // linear
// night × exposure factor for the prop term (lighting.js reads it); 0 by day
export const LAMPN = { value: 0 };

const pending = [];   // [x, y, z, ax, ay, az (quad "along" axis), nx, ny, nz (quad normal), lenAlong, lenAcross, r, g, b]
const lamps = [];     // heads: [x, y, z, h, r, g, b] (r g b = colour × k)
let scene = null, mesh = null, timer = 0, lastAdd = 0;
const heads = new Set();
const mat = new THREE.ShaderMaterial({
  uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { uI: { value: 0 } }]),
  vertexShader: `
    varying vec2 vP, vR; varying vec3 vK; varying float vIsWall;
    #include <fog_pars_vertex>
    void main() {
      vP = uv * 2.0 - 1.0;
      float col1Len = max( length( instanceMatrix[ 1 ].xyz ), 1e-4 );
      vIsWall = step( abs( instanceMatrix[ 1 ].y ), 0.1 * col1Len );
      // look-4: ρ = distance / mount height from the instance's own axes: |col0| = across size, |col2| = along size, |col1| = h
      // (the quad is flat, so the normal column's length moves nothing); the cut-off luminaire throws ÷0.9 across, ÷1.25 along
      vR = vP * 0.5 * vec2( length( instanceMatrix[ 0 ].xyz ), length( instanceMatrix[ 2 ].xyz ) ) / ( col1Len * vec2( 0.9, 1.25 ) );
      #ifdef USE_INSTANCING_COLOR
        vK = instanceColor;
      #else
        vK = vec3(1.0);
      #endif
      vec4 wp = modelMatrix * instanceMatrix * vec4( position, 1.0 );
      vec3 toC = cameraPosition - wp.xyz; float dC = max( length( toC ), 1e-3 );
      wp.xyz += toC / dC * min( 0.08 / max( abs( toC.y ) / dC, 0.25 ), min( 0.35, dC * 0.15 ) );   // view bias: hug kerb steps without slicing across player/walls
      vec4 mvPosition = viewMatrix * wp;
      gl_Position = projectionMatrix * mvPosition;
      #include <fog_vertex>
    }`,
  fragmentShader: `
    uniform float uI; varying vec2 vP, vR; varying vec3 vK; varying float vIsWall;
    #include <fog_pars_fragment>
    void main() {
      float r2 = dot( vP, vP );
      if ( r2 >= 1.0 ) discard;
      vec2 rho = vR;
      float w = 1.0 - r2 * r2, f = pow( 1.0 + dot( rho, rho ), -1.5 ) * w * w;
      if ( vIsWall > 0.5 ) {
        float ew = max( 1.0 - r2, 0.0 );
        f = 0.42 * pow( 1.0 + dot( rho * vec2( 1.4, 2.2 ), rho * vec2( 1.4, 2.2 ) ), -1.2 ) * ew * ew;
      } else {
        f *= 0.45;
      }
      float T = 1.0;
      #ifdef USE_FOG
        #ifdef YH_HFOG
          T = exp( - fogDensity * max( vFogDepth, 0.0 ) * yhFogF( cameraPosition.y, vFogY ) );
        #else
          T = exp( - fogDensity * max( vFogDepth, 0.0 ) );
        #endif
        T *= 1.0 - smoothstep( 1500.0, 3000.0, vFogDepth );
      #endif
      gl_FragColor = vec4( vK * ( uI * f * T ), 1.0 );
    }`,
  fog: true, transparent: true, depthWrite: false, depthTest: true, side: THREE.DoubleSide,
  polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
  // look-4: MAX instead of additive — where pools overlap the ground takes the brighter one, never their sum (the summed
  // overlaps were what turned a row of lanterns into one sheet); the night ground under them is ~0, so max ≈ add elsewhere
  blending: THREE.CustomBlending, blendEquation: THREE.MaxEquation, blendEquationAlpha: THREE.MaxEquation,
});
mat.toneMapped = true;

function rebuild() {
  timer = 0; if (!scene || !pending.length) return;
  if (mesh) { scene.remove(mesh); mesh.geometry.dispose(); mesh.dispose?.(); }
  const g = new THREE.PlaneGeometry(1, 1); g.rotateX(-Math.PI / 2);   // local x = across, local z = along, local y = quad normal
  mesh = new THREE.InstancedMesh(g, mat, pending.length);
  const M = new THREE.Matrix4(), c = new THREE.Color();
  pending.forEach(([x, y, z, ax, ay, az, nx, ny, nz, la, lc, r, gg, b, h], i) => {
    const cx = ny * az - nz * ay, cy = nz * ax - nx * az, cz = nx * ay - ny * ax;   // across = normal × along (right-handed: the quad's front faces its normal)
    M.set(cx * lc, nx * h, ax * la, x, cy * lc, ny * h, ay * la, y, cz * lc, nz * h, az * la, z, 0, 0, 0, 1);   // |normal column| = h (look-4)
    mesh.setMatrixAt(i, M); mesh.setColorAt(i, c.setRGB(r, gg, b));
  });
  mesh.instanceMatrix.needsUpdate = true; if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  mesh.name = 'lamp-pools'; mesh.frustumCulled = false; mesh.castShadow = mesh.receiveShadow = false; mesh.renderOrder = 1;
  mesh.visible = mat.uniforms.uI.value > 1e-4;
  scene.add(mesh);
  grid = null;
  window.__yhLampPools = { n: pending.length, lamps: lamps.length, tris: pending.length * 2, props: propStats };
}
const schedule = () => { if (!timer) timer = setTimeout(rebuild, 400); };

// lamp: base (x, y, z), yaw (FurnKit convention: local −x → world (−cos yaw, 0, sin yaw) = the arm over the road), reach (m from
// the pole to the head), h (mount height), k (relative strength), warm (3000 K instead of LED white). double = a second head on
// the opposite arm. wall: a wall lamp (−x = away from the wall): adds a wash quad on the wall itself.
export function computeLampPoolBasis(yaw, slope = 0) {
  const dx = -Math.cos(yaw), dz = Math.sin(yaw); // toward the road (the arm) / out from the wall
  const ax0 = dz, az0 = -dx;                     // horizontal along-road axis
  const sl = Number.isFinite(slope) ? Math.max(-0.25, Math.min(0.25, slope)) : 0;
  if (Math.abs(sl) <= 1e-4) {
    return { dx, dz, ax: ax0, ay: 0, az: az0, nx: 0, ny: 1, nz: 0 };
  }
  const invL = 1 / Math.hypot(1, sl);
  return {
    dx, dz,
    ax: ax0 * invL, ay: sl * invL, az: az0 * invL,
    nx: -ax0 * sl * invL, ny: invL, nz: -az0 * sl * invL,
  };
}

export function addLampPool(x, y, z, yaw, { reach = 2.45, h = 10.7, k = 1, double = false, warm = false, wall = false, slope = 0 } = {}) {
  if (!LPOOL_ON) return null;
  const { dx, dz, ax, ay, az, nx, ny, nz } = computeLampPoolBasis(yaw, wall ? 0 : slope);
  const col = warm ? LAMP_WARM : LAMP_LED, r = col.r * k, g = col.g * k, b = col.b * k;
  const pIdxs = [], lIdxs = [];
  for (const s of double ? [1, -1] : [1]) {
    const px = x + s * dx * reach, pz = z + s * dz * reach;
    // look-3: the same lamp registered twice (street kit + city lamp layers on one pole) doubled its pool → skip a head within 3 m of one already here
    const hk = Math.round(px / 3) + ',' + Math.round(pz / 3); if (heads.has(hk)) continue; heads.add(hk);
    // look-4: a wall lamp's pool reaches 3 h out from its wall (was 1.15 h — street_night yards stayed black past 4 m); the half
    // behind the head lies under the building and never shows. Street / garden lamps keep 3.2 h × 2.3 h.
    if (wall) { pIdxs.push(pending.length); pending.push([px, y + 0.03, pz, ax, 0, az, 0, 1, 0, WALLP * h, WALLP * h, r, g, b, h]); }
    else { const tw = lampPoolThrow(h); pIdxs.push(pending.length); pending.push([px + s * dx * tw, y + 0.03, pz + s * dz * tw, ax, ay, az, nx, ny, nz, 3.2 * h, 2.3 * h, r, g, b, h / lampPoolBeam(h)]); }
    lIdxs.push(lamps.length);
    lamps.push([px, y + h, pz, h, r, g, b]);
  }
  // wash on the wall: vertical quad 0.05 m out, centred 1 m under the head, 1.2 h wide × 1.3 h tall (softened in fragment via vIsWall)
  lastAdd = Date.now();
  if (wall) { pIdxs.push(pending.length); pending.push([x + dx * 0.05, y + h - 0.85, z + dz * 0.05, 0, 1, 0, dx, 0, dz, 1.2 * h, 1.3 * h, r * 0.34, g * 0.34, b * 0.34, h]); }
  schedule();
  return { pIdxs, lIdxs, h };
}

export function updateLampPoolY(handle, y) {
  if (!LPOOL_ON || !handle || !Number.isFinite(y)) return;
  let changed = false;
  if (Array.isArray(handle.pIdxs)) {
    for (const pi of handle.pIdxs) {
      if (pending[pi] && Math.abs(pending[pi][1] - (y + 0.03)) > 1e-3) {
        pending[pi][1] = y + 0.03;
        changed = true;
      }
    }
  }
  if (Array.isArray(handle.lIdxs)) {
    for (const li of handle.lIdxs) {
      if (lamps[li] && Math.abs(lamps[li][1] - (y + handle.h)) > 1e-3) {
        lamps[li][1] = y + handle.h;
        changed = true;
      }
    }
  }
  if (changed) {
    lastAdd = Date.now();
    schedule();
  }
}

// ---- lamp light on props (per instance, CPU) ----
let grid = null, propStats = { meshes: 0, lit: 0 };
const GC = 32;
function lampGrid() {
  grid = new Map();
  lamps.forEach((L, i) => { const k = Math.floor(L[0] / GC) + ',' + Math.floor(L[2] / GC); (grid.get(k) || grid.set(k, []).get(k)).push(i); });
}
const _m = new THREE.Matrix4(), _p = new THREE.Vector3();
const _n = new THREE.Vector3(), _nm = new THREE.Matrix3();
// instanced: one sample per instance (its base + 0.5 m); plain mesh (street-kit chunks, walls ≤ 800 m across): one per vertex, 0 on
// surfaces facing up (the ground already gets the pool quad: no double light)
// look-4 · bollard_night: FurnKit chunks share one geometry per part, so every chunk's per-instance aLampL overwrote the same
// geometry (the last chunk won, every other bollard read another chunk's light → black). A mesh that shares its geometry gets
// its own geometry object over the same vertex buffers (no copy) before its lamp attributes are set.
const geoOwner = new WeakMap();
function ownGeometry(o) {
  const s = o.geometry, own = geoOwner.get(s);
  if (!own) { geoOwner.set(s, o); return s; }
  if (own === o) return s;
  const g = new THREE.BufferGeometry(); g.setIndex(s.index);
  for (const k in s.attributes) if (k !== 'aLampL' && k !== 'aLampD') g.setAttribute(k, s.attributes[k]);
  g.groups = s.groups.slice(); g.drawRange = { ...s.drawRange }; g.boundingBox = s.boundingBox; g.boundingSphere = s.boundingSphere; g.userData = s.userData;
  o.geometry = g; geoOwner.set(g, o); return g;
}
function lightMesh(im) {
  ownGeometry(im);
  const inst = !!im.isInstancedMesh, pos = im.geometry.attributes.position, nrm = im.geometry.attributes.normal, n = inst ? im.count : pos.count;
  const A = new Float32Array(4 * n), D = new Float32Array(3 * n); let any = 0;
  im.updateWorldMatrix(true, false); if (!inst) _nm.getNormalMatrix(im.matrixWorld);
  for (let i = 0; i < n; i++) {
    if (inst) { im.getMatrixAt(i, _m); _p.setFromMatrixPosition(_m).applyMatrix4(im.matrixWorld); _p.y += 0.5; }
    else { _p.fromBufferAttribute(pos, i).applyMatrix4(im.matrixWorld); if (nrm && _n.fromBufferAttribute(nrm, i).applyMatrix3(_nm).normalize().y > 0.7) continue; }
    const px = _p.x, py = _p.y, pz = _p.z, gx = Math.floor(px / GC), gz = Math.floor(pz / GC);
    let er = 0, eg = 0, eb = 0, lx = 0, ly = 0, lz = 0;
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (const j of grid.get((gx + a) + ',' + (gz + b)) || []) {
      const [x, y, z, h, r, g, bl] = lamps[j], dx = x - px, dy = y - py, dz = z - pz, dh2 = dx * dx + dz * dz, R = 2.6 * h;
      if (dh2 >= R * R) continue;
      const D2 = dh2 + dy * dy, q = dh2 / (R * R), w = (1 - q * q) ** 2, e = (PROP_STRENGTH / RHO_G) * h * h / Math.max(D2, 1) * w, inv = 1 / Math.sqrt(Math.max(D2, 1e-6));
      er += r * e; eg += g * e; eb += bl * e; lx += dx * inv * e; ly += dy * inv * e; lz += dz * inv * e;
    }
    if (er + eg + eb > 1e-4) any++;
    A[4 * i] = er; A[4 * i + 1] = eg; A[4 * i + 2] = eb; A[4 * i + 3] = 1; D[3 * i] = lx; D[3 * i + 1] = ly; D[3 * i + 2] = lz;
  }
  if (!any) { im.geometry.deleteAttribute('aLampL'); im.geometry.deleteAttribute('aLampD'); return; }   // nothing within reach: no attribute (the shader reads 0)
  im.geometry.setAttribute('aLampL', inst ? new THREE.InstancedBufferAttribute(A, 4) : new THREE.BufferAttribute(A, 4));
  im.geometry.setAttribute('aLampD', inst ? new THREE.InstancedBufferAttribute(D, 3) : new THREE.BufferAttribute(D, 3));
  propStats.meshes++; propStats.lit += any;
}
// every lit mesh in the scene not done yet for the current lamp set (tiles stream in: re-run every 2 s once no lamp was added for
// 1.5 s, cheap when nothing is new). Plain meshes only when ≤ 800 m across and ≤ 300 k vertices (props, kit chunks, not terrain).
function lightProps() {
  if (!scene || !shouldRunLightProps({ lampN: LAMPN.value, lampsLen: lamps.length, now: Date.now(), lastAdd, hasTimer: !!timer, lpOpt: LP_OPT })) return;
  if (!grid) lampGrid();
  const t0 = typeof performance !== 'undefined' ? performance.now() : Date.now();
  const _now = () => (typeof performance !== 'undefined' ? performance.now() : Date.now());
  const pending = [];
  scene.traverse((o) => {
    if (!o.isMesh || o === mesh || o.userData.lampLit === lamps.length) return;
    const m = Array.isArray(o.material) ? o.material[0] : o.material;
    if (!m || !(m.isMeshStandardMaterial || m.isMeshLambertMaterial || m.isMeshPhongMaterial) || !o.geometry?.attributes?.position) return;
    if (o.isInstancedMesh ? !o.count : (o.geometry.attributes.position.count > 300000 || (o.geometry.boundingSphere || (o.geometry.computeBoundingSphere(), o.geometry.boundingSphere)).radius > 400)) return;
    if (LP_OPT && o.userData.lampLit > 0 && o.userData.lampLit < lamps.length) {
      const sp = o.isInstancedMesh ? (o.boundingSphere || (o.computeBoundingSphere(), o.boundingSphere)) : o.geometry.boundingSphere;
      if (sp) {
        _p.copy(sp.center).applyMatrix4(o.matrixWorld);
        let nearNew = false;
        const maxR = (sp.radius || 0) + 120;
        const maxR2 = maxR * maxR;
        for (let j = o.userData.lampLit; j < lamps.length; j++) {
          const lm = lamps[j], dx = lm[0] - _p.x, dz = lm[2] - _p.z;
          if (dx * dx + dz * dz <= maxR2) { nearNew = true; break; }
        }
        if (!nearNew) { o.userData.lampLit = lamps.length; return; }
      }
    }
    pending.push(o);
  });
  for (let i = 0; i < pending.length; i++) {
    if (LP_OPT && i > 0 && _now() - t0 > 4) break;
    const o = pending[i];
    o.userData.lampLit = lamps.length;
    lightMesh(o);
  }
  if (window.__yhLampPools) window.__yhLampPools.props = propStats;
}

export function initLightPool(sc, lighting) {
  if (!LPOOL_ON) return;
  scene = sc; schedule();
  setInterval(lightProps, 2000);
  const tick = () => {
    const L = lighting || window.__yhLighting, sd = L?.su?.sunPosition?.value;
    if (sd) {
      const el = Math.asin(Math.max(-1, Math.min(1, sd.y / (Math.hypot(sd.x, sd.y, sd.z) || 1))));
      const n = THREE.MathUtils.smoothstep(-el, -0.035, 0.07);       // same curve as the lamp heads (furniture.js FurnKit.night)
      mat.uniforms.uI.value = n * lampPoolStrength() * (L.lampK ?? 1);   // display-referred like the heads
      LAMPN.value = n * (L.lampK ?? 1) * PROPK;
      if (mesh) mesh.visible = n > 1e-3;
    }
    requestAnimationFrame(tick);
  };
  tick();
}
