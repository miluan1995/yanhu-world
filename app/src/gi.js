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

// r5: progressive bake. The r4 one-shot bake blocked the main thread (~40 s on an M1, ~130 s on a 2060S), so the page was
// not interactive until it finished. Now the grids are created hidden (a hidden LightProbeGrid is skipped by
// WebGLRenderer.projectObject, so frames render exactly as with ?gi=0), and every frame step() bakes a small range of
// probes (r187 bake({ start, count }) publishes a range) inside the bake state, then restores the live state before
// the frame is drawn. Per probe the cube camera only draws objects whose bounds come within its 120 m far plane
// (the salt-lake strip, far terrain, clouds and the mirror water are kilometres away and were drawn 6× per probe).
// When the last range is done all grids are shown together (one program switch). Time budget per frame: ?gibudget=ms.
const FAR = 120;
export function createProbeBaker(renderer, scene, L, lighting, { only = null, budgetMs = 6, startAfterFrames = 30, camera = null } = {}) {
  patchProbeChunks();
  const c = Math.cos(L.rot || 0), s = Math.sin(L.rot || 0);
  const W = (x, z) => [L.x + x * c + z * s, L.z - x * s + z * c];
  const jobs = [];
  for (const g of GRIDS) {
    if (only && !only.includes(g.name)) continue;
    const pts = [[g.x[0], g.z[0]], [g.x[1], g.z[0]], [g.x[1], g.z[1]], [g.x[0], g.z[1]]].map(([x, z]) => W(x, z));
    const xs = pts.map(p => p[0]), zs = pts.map(p => p[1]);
    const x0 = Math.min(...xs), x1 = Math.max(...xs), z0 = Math.min(...zs), z1 = Math.max(...zs);
    const nx = Math.max(2, Math.round((x1 - x0) / g.step)), nz = Math.max(2, Math.round((z1 - z0) / g.step)), ny = Math.max(2, Math.round((g.y[1] - g.y[0]) / g.ystep));
    const grid = new LightProbeGridWebGL(x1 - x0, g.y[1] - g.y[0], z1 - z0, nx, ny, nz);
    grid.position.set((x0 + x1) / 2, L.y + (g.y[0] + g.y[1]) / 2, (z0 + z1) / 2);
    grid.visible = false; grid.name = 'gi-' + g.name; scene.add(grid); grid.updateMatrixWorld(true);
    const box = new THREE.Box3(new THREE.Vector3(x0, L.y + g.y[0], z0), new THREE.Vector3(x1, L.y + g.y[1], z1)).expandByScalar(FAR);
    jobs.push({ name: g.name, n: nx * ny * nz, grid, box, next: 0 });
  }
  const state = { total: jobs.reduce((a, j) => a + j.n, 0), done: 0, frames: 0, ms: 0, finished: jobs.length === 0, shown: false };
  let pm = null, wEnv = null, wait = startAfterFrames, perProbe = 20;
  const sph = new THREE.Sphere();
  function enter(job) {
    const saved = { bg: scene.background, env: scene.environment, envI: scene.environmentIntensity, fog: scene.fog ? scene.fog.density : 0, lights: [], hid: [] };
    scene.traverse(o => { if (o.isLight && !o.isLightProbeGrid) { saved.lights.push([o, o.intensity]); o.intensity = 0; } });
    // cull whole subtrees that cannot reach any probe of this grid (bounds farther than the cube camera's far plane)
    const cull = (o) => { for (const ch of o.children) { if (!ch.visible || ch.isLight || ch.isCamera) continue;
      if (ch.isMesh || ch.isLine || ch.isPoints) { const g = ch.geometry; if (!g.boundingSphere) g.computeBoundingSphere();
        sph.copy(g.boundingSphere).applyMatrix4(ch.matrixWorld); if (ch.isInstancedMesh) { if (!ch.boundingSphere) ch.computeBoundingSphere(); sph.copy(ch.boundingSphere).applyMatrix4(ch.matrixWorld); }
        if (!job.box.intersectsSphere(sph)) { ch.visible = false; saved.hid.push(ch); continue; } }
      else if (ch.name === 'saltlake') { ch.visible = false; saved.hid.push(ch); continue; }
      cull(ch); } };
    cull(scene);
    if (lighting.sky) lighting.sky.visible = false;
    scene.background = WHITE; scene.environment = wEnv.texture; scene.environmentIntensity = 1;
    if (scene.fog) scene.fog.density = 0;
    return saved;
  }
  function leave(saved) {
    for (const [o, i] of saved.lights) o.intensity = i;
    for (const o of saved.hid) o.visible = true;
    if (lighting.sky) lighting.sky.visible = true;
    scene.background = saved.bg; scene.environment = saved.env; scene.environmentIntensity = saved.envI;
    if (scene.fog) scene.fog.density = saved.fog;
  }
  const WHITE = new THREE.Color(1, 1, 1);
  function step() {
    if (state.finished) return state;
    if (wait-- > 0) return state;
    if (!wEnv) { pm = new THREE.PMREMGenerator(renderer); const white = new THREE.Scene(); white.background = WHITE; wEnv = pm.fromScene(white, 0); }
    // shader warm-up: the first bake range used to compile every material's probe-grid variant synchronously (a
    // multi-second stall). compileAsync (KHR_parallel_shader_compile where available) builds those programs off the
    // frame; the bake starts once they are ready. Same again for the final all-grids variant before the grids show.
    if (state.phase === 'compiling' || state.phase === 'final-compiling') return state;
    if (!state.phase) {
      state.phase = 'compiling'; const tc = performance.now(), saved = enter(jobs[0]); jobs[0].grid.visible = true;
      let p; try { p = renderer.compileAsync(scene, camera || new THREE.PerspectiveCamera()); } finally { jobs[0].grid.visible = false; leave(saved); }
      state.ms += performance.now() - tc;
      p.then(() => { state.phase = 'bake'; state.compiled = true; }, () => { state.phase = 'bake'; });
      return state;
    }
    const t0 = performance.now(); state.frames++;
    const job = jobs.find(j => j.next < j.n);
    const saved = enter(job);
    try {
      // probes this frame: fit the CPU budget from the running per-probe cost (at least one)
      const k = Math.max(1, Math.min(job.n - job.next, Math.floor(budgetMs / Math.max(0.5, perProbe))));
      const tb = performance.now();
      job.grid.bake(renderer, scene, { cubemapSize: 16, near: 0.2, far: FAR, start: job.next, count: k });
      job.grid.visible = false;                                    // bake() restores it, but be explicit: stay hidden until all are done
      perProbe = 0.7 * perProbe + 0.3 * (performance.now() - tb) / k;
      job.next += k; state.done += k;
    } catch (e) { console.warn('gi bake step failed', e); state.finished = true; }
    finally { leave(saved); }
    state.ms += performance.now() - t0;
    if (jobs.every(j => j.next >= j.n)) {
      wEnv.dispose(); pm.dispose();
      if (state.done === state.total) {
        state.phase = 'final-compiling'; const tc = performance.now(); for (const j of jobs) j.grid.visible = true;
        let p; try { p = renderer.compileAsync(scene, camera || new THREE.PerspectiveCamera()); } finally { for (const j of jobs) j.grid.visible = false; }
        state.ms += performance.now() - tc;
        const show = () => { for (const j of jobs) j.grid.visible = true; state.shown = true; state.finished = true; state.phase = 'done'; };
        p.then(show, show);
      } else state.finished = true;
      console.log('gi: baked', jobs.map(j => j.name + ' ' + j.n).join(', '), 'probes over', state.frames, 'frames,', state.ms.toFixed(0), 'ms main-thread');
    }
    return state;
  }
  return { step, state, grids: jobs };
}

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
