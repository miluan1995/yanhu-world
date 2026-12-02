// 网上盐湖 · probe-grid sky occlusion + one bounce for 钟楼广场 / 盬街 (realism pass 2).
// three r187 LightProbeGridWebGL (MIT, WebGLRenderer). Placement per scottstts lighting-and-gi / wolffe
// indirect-lighting (MIT, method): open plaza 3–8 m spacing, street canyon 4–6 m.
//
// We have a live day/night cycle, so the grid is baked ONCE as a time-independent "sky visibility" field: the
// bake sees a uniform white sky (radiance 1), all lights at 0, surfaces lit only by that white sky (so the
// field also carries one bounce of their albedo/colour). In the shader the probe irradiance is divided by
// what an open field would give for the same normal, and that ratio multiplies the environment (IBL) diffuse
// term only — direct sun and lamps are untouched, the sky still comes from scene.environment, so it follows
// the time of day. Inside the grid nothing is added twice.
import * as THREE from 'three';
import { LightProbeGridWebGL } from 'three/addons/lighting/LightProbeGridWebGL.js';

// --- shader hooks (global chunks). CSM (addons/csm) REPLACES ShaderChunk.lights_fragment_begin with its own copy
// when it is constructed, and that copy is stale in r187 (old USE_LIGHT_PROBES_GRID block, never defined), so a patch
// applied only at import time is lost and probe grids are ignored under CSM. patchProbeChunks() is idempotent and
// is called again from bakeProbes() (after Lighting/CSM exist, before the grids are added → every material recompiles
// with NUM_LIGHT_PROBE_GRIDS > 0 and picks up the patched chunk).
const C = THREE.ShaderChunk;
const R187 = C.lights_fragment_begin;                    // pristine r187 chunk, captured before CSM can swap it
const probeBlock = (() => {                              // the r187 "#if NUM_LIGHT_PROBE_GRIDS > 0 … #endif" block
  const a = R187.indexOf('#if NUM_LIGHT_PROBE_GRIDS > 0'), b = R187.indexOf('#endif', R187.indexOf('#pragma unroll_loop_end', R187.indexOf('getLightProbeGridIrradiance', a)));
  return a < 0 || b < 0 ? null : R187.slice(a, b + 6);
})();
const yhBlock = probeBlock && probeBlock
  .replace('#if NUM_LIGHT_PROBE_GRIDS > 0', '#if NUM_LIGHT_PROBE_GRIDS > 0\n\t\tvec3 yhProbeOcc = vec3( 1.0 ); float yhProbeIn = 0.0;')
  .replace('if ( probeGrid == UNROLLED_LOOP_INDEX ) irradiance += getLightProbeGridIrradiance( probesSH[ i ], probesMin[ i ], probesMax[ i ], probesResolution[ i ], probeWorldPos, probeWorldNormal );',
  `if ( probeGrid == UNROLLED_LOOP_INDEX ) {
        vec3 pIrr = getLightProbeGridIrradiance( probesSH[ i ], probesMin[ i ], probesMax[ i ], probesResolution[ i ], probeWorldPos, probeWorldNormal );
        float openF = PI * ( 0.5 * ( 1.0 + probeWorldNormal.y ) + 0.22 * 0.5 * ( 1.0 - probeWorldNormal.y ) );   // open field, ground albedo 0.22
        yhProbeOcc = pIrr / openF; yhProbeIn = 1.0;
      }`);
export function patchProbeChunks() {
  if (!yhBlock) { console.warn('gi.js: r187 probe block not found (three version?)'); return false; }
  let s = C.lights_fragment_begin;
  if (s.includes('yhProbeOcc')) return true;
  if (s.includes(probeBlock)) s = s.replace(probeBlock, yhBlock);
  else {                                                   // CSM copy: swap its stale block for the r187 one
    const a = s.indexOf('#ifdef USE_LIGHT_PROBES_GRID'); if (a < 0) { console.warn('gi.js: no probe block in lights_fragment_begin'); return false; }
    const b = s.indexOf('#endif', a); s = s.slice(0, a) + yhBlock + s.slice(b + 6);
  }
  C.lights_fragment_begin = s;
  if (!C.lights_fragment_maps.includes('yhProbeOcc')) C.lights_fragment_maps = C.lights_fragment_maps.replace(
    'iblIrradiance += getIBLIrradiance( geometryNormal );',
    'iblIrradiance += getIBLIrradiance( geometryNormal );\n\t\t\t#if NUM_LIGHT_PROBE_GRIDS > 0\n\t\t\tiblIrradiance *= mix( vec3( 1.0 ), clamp( yhProbeOcc, vec3( 0.2 ), vec3( 1.15 ) ), yhProbeIn );\n\t\t\t#endif');
  return C.lights_fragment_maps.includes('yhProbeOcc');
}
patchProbeChunks();

// grid boxes in 钟楼-local metres (x ⟂ 盬街, z = south along 盬街); converted to a world AABB (the grid is axis-aligned)
const GRIDS = [
  { name: 'plaza', x: [-72, 74], z: [-62, 88], y: [0, 21], step: 8, ystep: 7 },
  { name: 'guijie_n', x: [-14, 14], z: [-170, -62], y: [0, 15], step: 5, ystep: 5 },
  { name: 'guijie_s', x: [-14, 14], z: [88, 200], y: [0, 15], step: 5, ystep: 5 },
];

export function bakeProbes(renderer, scene, L, lighting, { only = null } = {}) {
  patchProbeChunks();
  const t0 = performance.now(), c = Math.cos(L.rot || 0), s = Math.sin(L.rot || 0);
  const W = (x, z) => [L.x + x * c + z * s, L.z - x * s + z * c];
  // --- bake state: white sky, no lights, no fog, no sky dome
  const saved = { bg: scene.background, env: scene.environment, envI: scene.environmentIntensity, fog: scene.fog ? scene.fog.density : 0, lights: [] };
  scene.traverse(o => { if (o.isLight && !o.isLightProbeGrid) { saved.lights.push([o, o.intensity]); o.intensity = 0; } });
  if (lighting.sky) lighting.sky.visible = false;
  const white = new THREE.Scene(); white.background = new THREE.Color(1, 1, 1);
  const pm = new THREE.PMREMGenerator(renderer), wEnv = pm.fromScene(white, 0);
  scene.background = new THREE.Color(1, 1, 1); scene.environment = wEnv.texture; scene.environmentIntensity = 1;
  if (scene.fog) scene.fog.density = 0;
  const grids = [];
  try {
    for (const g of GRIDS) {
      if (only && !only.includes(g.name)) continue;
      const pts = [[g.x[0], g.z[0]], [g.x[1], g.z[0]], [g.x[1], g.z[1]], [g.x[0], g.z[1]]].map(([x, z]) => W(x, z));
      const xs = pts.map(p => p[0]), zs = pts.map(p => p[1]);
      const x0 = Math.min(...xs), x1 = Math.max(...xs), z0 = Math.min(...zs), z1 = Math.max(...zs);
      const nx = Math.max(2, Math.round((x1 - x0) / g.step)), nz = Math.max(2, Math.round((z1 - z0) / g.step)), ny = Math.max(2, Math.round((g.y[1] - g.y[0]) / g.ystep));
      const grid = new LightProbeGridWebGL(x1 - x0, g.y[1] - g.y[0], z1 - z0, nx, ny, nz);
      grid.position.set((x0 + x1) / 2, L.y + (g.y[0] + g.y[1]) / 2, (z0 + z1) / 2);
      scene.add(grid); grid.updateMatrixWorld(true);
      grid.bake(renderer, scene, { cubemapSize: 16, near: 0.2, far: 120 });
      grids.push({ name: g.name, n: nx * ny * nz, grid });
    }
  } finally {
    for (const [o, i] of saved.lights) o.intensity = i;
    if (lighting.sky) lighting.sky.visible = true;
    scene.background = saved.bg; scene.environment = saved.env; scene.environmentIntensity = saved.envI;
    if (scene.fog) scene.fog.density = saved.fog;
    wEnv.dispose(); pm.dispose();
  }
  const ms = performance.now() - t0;
  console.log('gi: baked', grids.map(g => g.name + ' ' + g.n).join(', '), 'probes in', ms.toFixed(0), 'ms');
  return { grids, ms };
}
