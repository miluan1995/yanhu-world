// bake-2 (own code, MIT like the repo): pin each baked salt-lake target to the current app build for src/lightmap.js.
//   node tools/bake/lm/match_lm.mjs PACK_DIR(saltlake) OUT.json [APP=app]
// For every target of the pack, finds the mesh with the same signature `name|instances|tris|colour` whose world-space
// triangle soup equals the pack's (max |Δ| < 1 mm), and records its rank among equal signatures (traversal order) and its
// first corner's world position — what the runtime loader matches on. Fails (exit 1) if any target has no exact match:
// the geometry changed since the bake → rebake.
import fs from 'node:fs';
import { boot } from '../nodeenv.mjs';
const [PACK, OUT, APP = 'app'] = process.argv.slice(2);
const G = JSON.parse(fs.readFileSync(PACK + '/geo.json')), BIN = new Float32Array(fs.readFileSync(PACK + '/geo.bin').buffer.slice(0));
const { THREE, root } = await boot(APP);
const meshes = []; root.traverse(o => { if (o.isMesh) meshes.push(o); });
const sig = (o) => { const m = Array.isArray(o.material) ? o.material[0] : o.material, g = o.geometry;
  return `${o.name || '-'}|${o.isInstancedMesh ? o.count : 0}|${(g.index ? g.index.count : g.attributes.position.count) / 3}|${m && m.color ? m.color.getHexString() : ''}`; };
const v = new THREE.Vector3(), M = new THREE.Matrix4(), MI = new THREE.Matrix4();
function soup(o) { const geo = o.geometry, p = geo.attributes.position, ix = geo.index, n = ix ? ix.count : p.count, mats = [];
  if (o.isInstancedMesh) for (let i = 0; i < o.count; i++) { o.getMatrixAt(i, MI); mats.push(M.clone().multiplyMatrices(o.matrixWorld, MI)); } else mats.push(o.matrixWorld.clone());
  const f = new Float32Array(mats.length * n * 3); let k = 0;
  for (const m of mats) for (let i = 0; i < n; i++) { v.fromBufferAttribute(p, ix ? ix.getX(i) : i).applyMatrix4(m); f[k++] = v.x; f[k++] = v.y; f[k++] = v.z; } return f; }
const sigs = meshes.map(sig), out = [];
let bad = 0;
for (const t of G.objects.filter(o => o.role === 'target')) {
  const ref = BIN.subarray(t.offset, t.offset + t.ntri * 9); let hit = null, rank = -1;
  for (let i = 0; i < meshes.length; i++) { if (sigs[i] !== t.sig) continue; rank++;
    const f = soup(meshes[i]); if (f.length !== ref.length) continue; let md = 0; for (let k = 0; k < f.length; k++) md = Math.max(md, Math.abs(f[k] - ref[k]));
    if (md < 1e-3) { hit = { idx: i, rank, maxdiff: md }; break; } }
  if (!hit) { bad++; console.error('NO MATCH', t.key, t.sig); continue; }
  out.push({ key: t.key, group: t.group, sig: t.sig, rank: hit.rank, idx_now: hit.idx, idx_pack: t.idx, ntri: t.ntri, uv2_offset: t.uv2_offset,
    p0: [ref[0], ref[1], ref[2]].map(x => +x.toFixed(4)), double: t.double });
  console.log(t.key, 'idx', t.idx, '→', hit.idx, 'rank', hit.rank, 'maxdiff', hit.maxdiff);
}
fs.writeFileSync(OUT, JSON.stringify({ app_meshes: meshes.length, targets: out }, null, 1));
if (bad) { console.error(bad, 'targets unmatched'); process.exit(1); }
