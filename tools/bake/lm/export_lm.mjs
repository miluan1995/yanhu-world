// bake-1 (own code, MIT like the repo): export the lightmap-bake input packs from current main geometry.
//   node tools/bake/lm/export_lm.mjs [APP=app] [OUT=pack] → OUT/saltlake/{geo.bin,geo.json}  OUT/zhonglou/{geo.bin,geo.json}
// (traversal indices re-picked for main 6bd1f20 (= 6403038): +40 platform/arch; the signature check fails loudly if main moves again)
// sl-vcards (grass/hedge vertical cards) are skipped: alpha-cut foliage cards must not occlude in the bake (bake-6).
// Every object is a triangle soup (float32 xyz, three.js frame: x east, y up, z south), triangles in the exact order
// the app draws them: indexed → index order, non-indexed → vertex order, InstancedMesh → instance-major. That order is
// the contract with the app loader (src/lightmap.js): uv2 per corner in this order maps 1:1 onto
// geometry.toNonIndexed() of the runtime mesh (instances merged in instance order).
// Targets get a lightmap; 'occ' objects only cast/occlude in the bake.
import fs from 'node:fs';
import { boot } from '../nodeenv.mjs';

const APP = process.argv[2] || 'app', OUTD = process.argv[3] || 'pack';
const { THREE, root } = await boot(APP);
const meshes = []; root.traverse(o => { if (o.isMesh) meshes.push(o); });

// ---- target picking: traversal index + a signature check so a changed main fails loudly instead of baking the wrong mesh
const sig = (o) => { const m = Array.isArray(o.material) ? o.material[0] : o.material, g = o.geometry;
  return `${o.name || '-'}|${o.isInstancedMesh ? o.count : 0}|${(g.index ? g.index.count : g.attributes.position.count) / 3}|${m && m.color ? m.color.getHexString() : ''}`; };
const T = {   // group → [ [idx, expected signature, key] ]
  arch: [[138, 'sl-arch|0|1072|f3f3f0', 'arch_ribs'], [139, '-|0|12|b8574a', 'arch_plinth_a'], [140, '-|0|12|b8574a', 'arch_plinth_b']],
  platform: [[112, '-|0|47|d4d2cc', 'plat_top'], [113, '-|0|98|bdb7ac', 'plat_wall'], [114, '-|92|12|9a9890', 'plat_posts'],
    [115, '-|460|24|9a9890', 'plat_balusters'], [116, '-|46|12|9a9890', 'plat_rail'], [117, '-|46|12|9a9890', 'plat_lowrail'],
    [118, '-|46|12|6f6e69', 'plat_kerb'], [119, '-|0|96|4f6a2a', 'plat_beds'], [120, '-|0|204|b4b1a8', 'plat_bedkerb'],
    [121, '-|0|12|d8d2c6', 'stele'], [122, '-|0|12|ffffff', 'yizhan_body'], [123, '-|0|12|3f6e9e', 'yizhan_roof']],
  cwrail: [[59, 'sl-cw|0|1866|e6e4de', 'cw_wall_parapet']],
};
const SKIP = /^(sl-far|sl-far-mirror|sl-far-xz|sl-face|sl-water|sl-mist|sl-tao|sl-cars|sl-people|sl-cumulus|sl-chip|sl-cloud|sl-villages|sl-wind|sl-vcards)/;
const v = new THREE.Vector3(), M = new THREE.Matrix4(), MI = new THREE.Matrix4();
const proxy = new THREE.IcosahedronGeometry(1, 1);

function soup(o, geoOverride) {
  const geo = geoOverride || o.geometry, p = geo.attributes.position, ix = geo.index, n = ix ? ix.count : p.count, mats = [];
  if (o.isInstancedMesh) for (let i = 0; i < o.count; i++) { o.getMatrixAt(i, MI); mats.push(M.clone().multiplyMatrices(o.matrixWorld, MI)); }
  else mats.push(o.matrixWorld.clone());
  const f = new Float32Array(mats.length * n * 3); let k = 0;
  for (const m of mats) for (let i = 0; i < n; i++) { v.fromBufferAttribute(p, ix ? ix.getX(i) : i).applyMatrix4(m); f[k++] = v.x; f[k++] = v.y; f[k++] = v.z; }
  return f;
}
function uvSoup(o, attr) {   // per-corner uv of a target (instances repeat) – used for zhonglou's existing TEXCOORD_1
  const geo = o.geometry, a = geo.attributes[attr], ix = geo.index, n = ix ? ix.count : a.count, reps = o.isInstancedMesh ? o.count : 1;
  const f = new Float32Array(reps * n * 2); let k = 0;
  for (let r = 0; r < reps; r++) for (let i = 0; i < n; i++) { const j = ix ? ix.getX(i) : i; f[k++] = a.getX(j); f[k++] = a.getY(j); }
  return f;
}
function writePack(dir, objs, extra) {
  fs.mkdirSync(dir, { recursive: true });
  let off = 0; const chunks = [], uvchunks = []; let uoff = 0;
  for (const ob of objs) { ob.offset = off; ob.ntri = ob.f.length / 9; off += ob.f.length; chunks.push(ob.f);
    if (ob.uv) { ob.uv_offset = uoff; uoff += ob.uv.length; uvchunks.push(ob.uv); } delete ob.f; delete ob.uv; }
  const all = new Float32Array(off); let k = 0; for (const c of chunks) { all.set(c, k); k += c.length; }
  fs.writeFileSync(dir + '/geo.bin', Buffer.from(all.buffer));
  if (uvchunks.length) { const u = new Float32Array(uoff); k = 0; for (const c of uvchunks) { u.set(c, k); k += c.length; } fs.writeFileSync(dir + '/uv_in.bin', Buffer.from(u.buffer)); }
  fs.writeFileSync(dir + '/geo.json', JSON.stringify({ ...extra, objects: objs }, null, 1));
  const tg = objs.filter(o => o.role === 'target');
  console.log(dir, 'objects', objs.length, 'targets', tg.length, 'target tris', tg.reduce((a, o) => a + o.ntri, 0), 'all tris', off / 9, 'MB', (all.byteLength / 1e6).toFixed(2));
}

// ================= salt lake =================
{
  const objs = [], used = new Set(); const bb = new THREE.Box3();
  for (const [group, list] of Object.entries(T)) for (const [idx, want, key] of list) {
    const o = meshes[idx], s = sig(o); if (s !== want) throw new Error(`target ${key}: mesh #${idx} is "${s}", expected "${want}" — main changed, re-pick`);
    used.add(idx); const f = soup(o); for (let i = 0; i < f.length; i += 3) bb.expandByPoint(v.set(f[i], f[i + 1], f[i + 2]));
    const m = Array.isArray(o.material) ? o.material[0] : o.material;
    objs.push({ key, group, role: 'target', idx, sig: s, inst: o.isInstancedMesh ? o.count : 0, color: '#' + m.color.getHexString(), double: m.side === THREE.DoubleSide, f });
  }
  const pad = 120, lo = bb.min.clone().subScalar(pad), hi = bb.max.clone().addScalar(pad); lo.y = -1e9; hi.y = 1e9;
  meshes.forEach((o, idx) => {
    if (used.has(idx) || !o.visible || SKIP.test(o.name || '')) return;
    const m = Array.isArray(o.material) ? o.material[0] : o.material;
    if (m && (m.isMeshBasicMaterial || m.transparent)) return;
    let geo = null, key = (o.name || 'unnamed') + '#' + idx;
    if (m && m.alphaTest > 0) { o.geometry.computeBoundingBox(); const b = o.geometry.boundingBox, c = b.getCenter(new THREE.Vector3()), s = b.getSize(new THREE.Vector3()).multiplyScalar(0.4);
      geo = proxy.clone().scale(s.x, s.y, s.z).translate(c.x, c.y, c.z); key += ':crown'; }
    let f = soup(o, geo);
    // crop to the bake region (triangle kept if any corner is inside the padded target box) – terrain/dykes are km long
    const keep = []; for (let t = 0; t < f.length; t += 9) { let inside = false;
      for (let c = 0; c < 9; c += 3) if (f[t + c] > lo.x && f[t + c] < hi.x && f[t + c + 2] > lo.z && f[t + c + 2] < hi.z) inside = true;
      if (inside) keep.push(t); }
    if (!keep.length) return;
    const g = new Float32Array(keep.length * 9); keep.forEach((t, i) => g.set(f.subarray(t, t + 9), i * 9)); f = g;
    let ymin = 1e9; for (let i = 1; i < f.length; i += 3) ymin = Math.min(ymin, f[i]); if (ymin > 1500) return;
    objs.push({ key, group: null, role: o.name === 'sl-terrain' ? 'ground' : 'occ', idx, sig: sig(o), f });
  });
  writePack(OUTD + '/saltlake', objs, { frame: 'three world (x east, y up, z south), metres; app ?sl=1 strip', region_min: lo.toArray(), region_max: hi.toArray(), source: 'main saltlake.js via nodeenv' });
}

// ================= 钟楼 (shipped GLBs, existing TEXCOORD_1 = UV2) =================
{
  const APP_NM = (await import('node:path')).resolve(APP, 'node_modules');
  const { GLTFLoader } = await import(APP_NM + '/three/examples/jsm/loaders/GLTFLoader.js');
  const { MeshoptDecoder } = await import(APP_NM + '/three/examples/jsm/libs/meshopt_decoder.module.js');
  await MeshoptDecoder.ready;
  const strip = (buf) => {   // drop textures (KTX2 needs a GL renderer) — geometry and uv only
    const b = Buffer.from(buf), n = b.readUInt32LE(12), j = JSON.parse(b.subarray(20, 20 + n).toString());
    delete j.images; delete j.textures; delete j.samplers;
    for (const m of j.materials || []) { for (const k of Object.keys(m)) if (/Texture$/.test(k)) delete m[k];
      if (m.pbrMetallicRoughness) for (const k of Object.keys(m.pbrMetallicRoughness)) if (/Texture$/.test(k)) delete m.pbrMetallicRoughness[k]; }
    j.extensionsUsed = (j.extensionsUsed || []).filter(e => e !== 'KHR_texture_basisu' && e !== 'KHR_texture_transform');
    j.extensionsRequired = (j.extensionsRequired || []).filter(e => e !== 'KHR_texture_basisu' && e !== 'KHR_texture_transform');
    let js = Buffer.from(JSON.stringify(j)); const padn = (4 - js.length % 4) % 4; js = Buffer.concat([js, Buffer.alloc(padn, 0x20)]);
    const rest = b.subarray(20 + n), out = Buffer.alloc(12 + 8 + js.length + rest.length);
    b.copy(out, 0, 0, 12); out.writeUInt32LE(out.length, 8); out.writeUInt32LE(js.length, 12); out.write('JSON', 16); js.copy(out, 20); rest.copy(out, 20 + js.length);
    return out.buffer.slice(out.byteOffset, out.byteOffset + out.byteLength);
  };
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  const parse = (f) => new Promise((res, rej) => loader.parse(strip(fs.readFileSync(APP + '/public/models/' + f)), '', res, rej));
  const objs = []; const RES = { zl_base: 1024, zl_tower: 2048, zl_ground: 2048, zl_blocks: 2048 };
  for (const file of ['zhonglou.glb', 'zhonglou_plaza.glb']) {
    const g = await parse(file); g.scene.updateMatrixWorld(true); let i = 0;
    g.scene.traverse(o => { if (!o.isMesh) return; const nm = o.name || o.parent?.name || ('mesh' + i);
      const tgt = !o.isInstancedMesh && RES[nm.split('_').slice(0, 2).join('_')] !== undefined && !!o.geometry.attributes.uv1;   // primitives without TEXCOORD_1 (unbaked glass etc.) only occlude
      const ob = { key: nm, file, order: i++, role: tgt ? 'target' : 'occ', group: tgt ? nm.split('_').slice(0, 2).join('_') : null,
        inst: o.isInstancedMesh ? o.count : 0, mat: [].concat(o.material).map(m => m.name).join(','), double: [].concat(o.material)[0].side === THREE.DoubleSide, f: soup(o) };
      if (tgt) { if (!o.geometry.attributes.uv1) throw new Error(nm + ' has no TEXCOORD_1'); ob.uv = uvSoup(o, 'uv1'); ob.res = RES[ob.group]; }
      objs.push(ob); });
  }
  writePack(OUTD + '/zhonglou', objs, { frame: 'tower-local three frame (x, y up, z south along 盬街), metres; app rotates by landmarks rot 0.3366 rad about +y',
    rot_y: 0.3366, uv2: 'existing TEXCOORD_1 of the shipped GLBs (do not re-unwrap)', source: 'main app/public/models/zhonglou*.glb' });
}
