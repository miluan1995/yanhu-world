// Own code (MIT like the repo). Exports the ?sl=1 strip's static geometry, world space, for the Blender bake
// (tools/bake/bake_blender.py). Built by the app's own saltlake.js under node (nodeenv.mjs), so the bake sees exactly
// the meshes the app draws: instances expanded, alpha-tested leaf crowns replaced by a solid ellipsoid proxy (0.8 × the
// crown bbox — real canopies let some light through 【估】).
// usage: node tools/bake/export_geo.mjs app OUT_DIR   → OUT_DIR/geo.bin (float32 xyz triangle soup) + geo.json (groups)
// roles: dem = big terrain surfaces (receive, cast only on others' bake pass A), recv = receivers that also cast,
//        occ = casters only (hidden from the bake camera).
import fs from 'node:fs';
import { boot } from './nodeenv.mjs';
const [app = 'app', out = 'bake_in'] = process.argv.slice(2);
const { THREE, root } = await boot(app);
const SKIP = /^(sl-far-mirror|sl-water|sl-tao|sl-cars|sl-people|sl-cumulus|sl-chip|sl-cloud)/;
const roleOf = (o) => /^(sl-terrain|sl-far|sl-face)$/.test(o.name) ? 'dem' : /^(sl-cw|sl-dyke)$/.test(o.name) || (!o.isInstancedMesh && !o.name) ? 'recv' : 'occ';
const groups = [], chunks = []; let off = 0;
const proxy = new THREE.IcosahedronGeometry(1, 1);
const M = new THREE.Matrix4(), MI = new THREE.Matrix4(), v = new THREE.Vector3();
function soup(geo, mats, outArr) {   // geo → triangle soup through each matrix in mats
  const p = geo.attributes.position, ix = geo.index; const n = ix ? ix.count : p.count;
  for (const m of mats) for (let i = 0; i < n; i++) { v.fromBufferAttribute(p, ix ? ix.getX(i) : i).applyMatrix4(m); outArr.push(v.x, v.y, v.z); }
}
root.traverse((o) => {
  if (!o.isMesh || !o.visible || SKIP.test(o.name || '')) return;
  const mat = Array.isArray(o.material) ? o.material[0] : o.material;
  if (mat && (mat.isMeshBasicMaterial || mat.transparent)) return;   // sky-ish layers (cloud deck etc.)
  let geo = o.geometry; const mats = [];
  if (o.isInstancedMesh) for (let i = 0; i < o.count; i++) { o.getMatrixAt(i, MI); mats.push(M.multiplyMatrices(o.matrixWorld, MI).clone()); }
  else mats.push(o.matrixWorld.clone());
  let role = roleOf(o), name = o.name || 'unnamed';
  if (mat && mat.alphaTest > 0) {   // leaf cards → ellipsoid proxy
    geo.computeBoundingBox(); const b = geo.boundingBox, c = b.getCenter(new THREE.Vector3()), s = b.getSize(new THREE.Vector3()).multiplyScalar(0.4);
    geo = proxy.clone().scale(s.x, s.y, s.z).translate(c.x, c.y, c.z); name += ':crown'; role = 'occ';
  }
  const arr = []; soup(geo, mats, arr); const f = new Float32Array(arr);
  let ymin = 1e9; for (let i = 1; i < f.length; i += 3) ymin = Math.min(ymin, f[i]);
  if (ymin > 1500) { console.log('  skip (sky level, y >', Math.round(ymin), ')', name, f.length / 9, 'tris'); return; }   // r1 bug: a 60 km cloud plane at y 1800 hid the whole scene from the bake camera
  groups.push({ name, role, inst: o.isInstancedMesh ? o.count : 0, offset: off, ntri: f.length / 9 }); chunks.push(f); off += f.length;
});
fs.mkdirSync(out, { recursive: true });
const all = new Float32Array(off); let k = 0; for (const c of chunks) { all.set(c, k); k += c.length; }
fs.writeFileSync(out + '/geo.bin', Buffer.from(all.buffer));
const meta = JSON.parse(fs.readFileSync(app + '/public/data/saltlake/meta.json'));
fs.writeFileSync(out + '/geo.json', JSON.stringify({ groups, extent: meta.extent, water_level: meta.water_level }, null, 1));
const sum = {}; for (const g of groups) sum[g.role] = (sum[g.role] || 0) + g.ntri;
console.log('groups', groups.length, 'tris', JSON.stringify(sum), 'MB', (all.byteLength / 1e6).toFixed(1));
for (const g of groups) console.log(' ', g.role, g.name, g.inst, g.ntri);
