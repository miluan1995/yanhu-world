// Default on since bake-8 (2026-12-06; was opt-in ?bake=1 since bake-2, 2026-12-05; ?bake=0 = all bakes off, ?lm=0 = these lightmaps off): Blender/Cycles UV2 lightmaps for the salt-lake structures and the 钟楼 (tools/bake/lm/,
// baked on GPU3 RTX 3070 with Blender 4.2.3 + OptiX; own geometry only). Own code, MIT like the repo.
// Salt lake (applyLightmaps): per group one RGB map, R = sun visibility (fixed sun 07-15 12:30 北京), G = ambient occlusion,
// B = coverage. UV2 comes from data/saltlake/bake/lm/lm_uv2.bin (Uint16, glTF convention), one uv per triangle corner in the
// app's own draw order (indexed → index order, InstancedMesh → instance-major). Targets are found by signature
// `name|instances|tris|colour` + rank among equal signatures + their first corner's world position; any mismatch skips that
// target only (fails safe to today's look). InstancedMeshes (balustrade) are replaced by one merged Mesh (same draw count).
//  - AO scales the INDIRECT light (?lma= k, 1; ?lmaf=a,b fade-in metres, default always on);
//  - sun visibility scales the DIRECT light only beyond the CSM range (?lmsf=a,b, 330,420 like bake.js) and only while the
//    live sun is near the baked one (it fades out by sun-direction match);
//  - the ground bake (bake.js) skips these materials, so the two maps never stack.
//  - double-sided targets (堤路挡墙 cw_wall_parapet): only front faces (the baked side) are lightmapped (bake-4: the sunlit back face read
import { appendShaderKey } from './core/shader_key.js';
//    the shaded front face's sun visibility → eye_noon −.13 on the wall)
// 钟楼 (applyZhonglouLm): the shipped TEXCOORD_1 aoMap of every lightmapped material is swapped for the new AO (R = AO), so
// aoMap semantics and aging.js grime (reads aoMap.r) keep working unchanged.
// Knobs: ?lmg=arch,platform (groups), ?lms= sun k (1), ?lmzl=0 (keep the shipped 钟楼 AO). window.__yhLm for the shot harness.
export async function applyLightmaps(root, { THREE, base, Q }) {
  const dir = base + 'bake/lm/';
  const [meta, uvBuf] = await Promise.all([fetch(dir + 'lm.json').then(r => r.json()), fetch(dir + 'lm_uv2.bin').then(r => r.arrayBuffer())]);
  const UV = new Uint16Array(uvBuf);
  const only = Q.get('lmg') ? new Set(Q.get('lmg').split(',')) : null;
  const sig = (o) => { const m = Array.isArray(o.material) ? o.material[0] : o.material, g = o.geometry;
    return `${o.name || '-'}|${o.isInstancedMesh ? o.count : 0}|${(g.index ? g.index.count : g.attributes.position.count) / 3}|${m && m.color ? m.color.getHexString() : ''}`; };
  const meshes = []; root.traverse(o => { if (o.isMesh) meshes.push(o); });
  const sigs = meshes.map(sig);
  const v = new THREE.Vector3(), MI = new THREE.Matrix4(), MW = new THREE.Matrix4();
  const firstCorner = (o) => { const g = o.geometry, i0 = g.index ? g.index.getX(0) : 0; v.fromBufferAttribute(g.attributes.position, i0);
    if (o.isInstancedMesh) { o.getMatrixAt(0, MI); v.applyMatrix4(MI); } return v.applyMatrix4(o.matrixWorld); };
  root.updateMatrixWorld(true);
  const found = [], skipped = [];
  for (const t of meta.targets) {
    if (only && !only.has(t.group)) continue;
    let j = -1, c = -1; for (let i = 0; i < sigs.length; i++) if (sigs[i] === t.sig && ++c === t.rank) { j = i; break; }
    if (j < 0) { skipped.push(t.key); console.warn('lightmap: ' + t.key + ' not found, rebake'); continue; }
    const p = firstCorner(meshes[j]);
    if (Math.hypot(p.x - t.p0[0], p.y - t.p0[1], p.z - t.p0[2]) > 0.02) { skipped.push(t.key); console.warn('lightmap: ' + t.key + ' moved, rebake'); continue; }
    found.push([t, meshes[j]]);
  }
  // material use: clone when a material is also drawn by a non-target mesh or by targets of another group
  const use = new Map(); for (const o of meshes) { const m = o.material; if (!use.has(m)) use.set(m, new Set()); }
  const tgt = new Map(found.map(([t, o]) => [o, t]));
  for (const o of meshes) use.get(o.material).add(tgt.has(o) ? tgt.get(o).group : '');
  const loader = new THREE.TextureLoader(), tex = {};
  const groups = [...new Set(found.map(([t]) => t.group))];
  await Promise.all(groups.map(async g => { const t = await loader.loadAsync(dir + meta.groups[g].file);
    t.colorSpace = THREE.NoColorSpace; t.flipY = false; t.anisotropy = 4; t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
    t.minFilter = THREE.LinearMipmapLinearFilter; t.needsUpdate = true; tex[g] = t; }));
  const fade = (k, d) => { const a = (Q.get(k) || d).split(',').map(Number); return new THREE.Vector2(a[0], a[1]); };
  const K = new THREE.Vector2(+(Q.get('lms') ?? 1), +(Q.get('lma') ?? 1)), SF = fade('lmsf', '330,420'), AF = fade('lmaf', '0,0');
  const SUN = new THREE.Vector3(...meta.sun).normalize();
  const hooked = new Map();   // `${material.uuid}:${group}` → material
  const hook = (m0, g) => {
    const key = m0.uuid + ':' + g; if (hooked.has(key)) return hooked.get(key);
    const m = use.get(m0).size > 1 || [...use.get(m0)][0] !== g ? m0.clone() : m0;
    const U = { uLm: { value: tex[g] }, uLmK: { value: K }, uLmSF: { value: SF }, uLmAF: { value: AF }, uLmSun: { value: SUN } };
    const prev = m.onBeforeCompile;
    m.onBeforeCompile = (sh, r) => {
      prev.call(m, sh, r);
      Object.assign(sh.uniforms, U);
      sh.vertexShader = 'attribute vec2 lmuv; varying vec2 vLmUv;\n' + sh.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\n vLmUv = lmuv;');
      sh.fragmentShader = 'varying vec2 vLmUv; uniform sampler2D uLm; uniform vec2 uLmK, uLmSF, uLmAF; uniform vec3 uLmSun;\n' +
        sh.fragmentShader.replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
        { vec3 lm = texture2D( uLm, vLmUv ).rgb;
          if ( lm.b > 0.5 && ( gl_FrontFacing || ${m.side === THREE.DoubleSide ? 'false' : 'true'} ) ) {   // bake-4: a double-sided target's back face reads its front face's texel (one UV2 layer) → back faces keep today's look
            float sunMatch = 0.0;
          #if NUM_DIR_LIGHTS > 0
            sunMatch = smoothstep( 0.94, 0.995, dot( normalize( ( viewMatrix * vec4( uLmSun, 0.0 ) ).xyz ), directionalLights[ 0 ].direction ) );
          #endif
            float dz = vViewPosition.z;
            float sv = mix( 1.0, pow( lm.r, max( uLmK.x, 1e-3 ) ), sunMatch * smoothstep( uLmSF.x, uLmSF.y, dz ) );
            float ao = mix( 1.0, pow( lm.g, max( uLmK.y, 1e-3 ) ), smoothstep( uLmAF.x, uLmAF.y + 1e-3, dz ) );
            reflectedLight.directDiffuse *= sv; reflectedLight.directSpecular *= sv;
            reflectedLight.indirectDiffuse *= ao; reflectedLight.indirectSpecular *= ao; } }`);
    };
    m.userData = { ...m.userData, hooks: [...(m.userData.hooks || []), 'lm'] };
    appendShaderKey(m, 'lm:' + g, THREE.Material); m.needsUpdate = true;
    hooked.set(key, m); return m;
  };
  let tris = 0, applied = 0;
  for (const [t, o] of found) {
    const n3 = t.ntri * 3, uv = new Float32Array(n3 * 2);
    for (let i = 0; i < n3 * 2; i++) uv[i] = UV[t.uv + i] / 65535;
    let g;
    if (o.isInstancedMesh) {   // instance i's non-indexed copy · instanceMatrix_i, concatenated in instance order
      const src = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone(), parts = [];
      for (let i = 0; i < o.count; i++) { o.getMatrixAt(i, MI); parts.push(src.clone().applyMatrix4(MI)); }
      g = mergeNonIndexed(THREE, parts);
    } else g = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone();
    if (g.attributes.position.count !== n3) { skipped.push(t.key); console.warn('lightmap: ' + t.key + ' corner count', g.attributes.position.count, n3); continue; }
    g.setAttribute('lmuv', new THREE.BufferAttribute(uv, 2));
    const m = hook(o.material, t.group);
    if (o.isInstancedMesh) {
      const mm = new THREE.Mesh(g, m); mm.name = 'sl-lm-' + t.key; mm.castShadow = o.castShadow; mm.receiveShadow = o.receiveShadow;
      mm.renderOrder = o.renderOrder; mm.frustumCulled = o.frustumCulled; MW.copy(o.matrix); mm.applyMatrix4(MW);
      const par = o.parent, k = par.children.indexOf(o); par.children[k] = mm; mm.parent = par; o.parent = null;
    } else { o.geometry = g; o.material = m; }
    tris += t.ntri; applied++;
  }
  window.__yhLm = { groups, targets: applied, skipped, tris,
    bytes: groups.reduce((s, g) => s + (meta.groups[g].bytes || 0), 0) + uvBuf.byteLength };
  console.log('lightmap', JSON.stringify(window.__yhLm));
  return window.__yhLm;
}
function mergeNonIndexed(THREE, parts) {
  const out = new THREE.BufferGeometry();
  for (const name of Object.keys(parts[0].attributes)) {
    const a0 = parts[0].attributes[name], n = parts.reduce((s, p) => s + p.attributes[name].count, 0);
    const arr = new a0.array.constructor(n * a0.itemSize); let k = 0;
    for (const p of parts) { const a = p.attributes[name]; for (let i = 0; i < a.count; i++) for (let c = 0; c < a0.itemSize; c++) arr[k++] = a.getComponent(i, c); }
    out.setAttribute(name, new THREE.BufferAttribute(arr, a0.itemSize, a0.normalized));
  }
  out.computeBoundingBox(); out.computeBoundingSphere(); return out;
}

// 钟楼 GLBs: swap each lightmapped material's TEXCOORD_1 aoMap for the new AO (R channel); tri count check per material.
export async function applyZhonglouLm(root, file, THREE, base) {
  const meta = await fetch(base + 'zhonglou_lm.json').then(r => r.json());
  const F = meta.files[file]; if (!F) return null;
  const tris = new Map(); root.traverse(o => { if (!o.isMesh) return; const g = o.geometry, n = (g.index ? g.index.count : g.attributes.position.count) / 3;
    tris.set(o.material, (tris.get(o.material) || 0) + n * (o.isInstancedMesh ? o.count : 1)); });
  const loader = new THREE.TextureLoader(), tex = {}, out = { swapped: [], kept: [] };
  for (const [m, n] of tris) {
    const want = F.materials[m.name]; if (!want) continue;
    if (!m.aoMap || m.aoMap.channel !== 1 || want.tris !== n) { out.kept.push(m.name); console.warn('zhonglou lm: keep shipped AO for', m.name, n, want.tris); continue; }
    const g = want.group;
    if (!tex[g]) { tex[g] = loader.loadAsync(base + meta.groups[g].file).then(t => { t.colorSpace = THREE.NoColorSpace; t.flipY = false; t.channel = 1;
      t.anisotropy = 4; t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.needsUpdate = true; return t; }); }
    const t = await tex[g]; m.aoMap = t; m.needsUpdate = true; out.swapped.push(m.name);
  }
  window.__yhLmZl = { ...(window.__yhLmZl || {}), [file]: out };
  return out;
}
