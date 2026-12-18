// veg-integrate · build input for tools/city/veg2_species_map.py: where the city tiles really draw water.
// The plan's WATER zones are coarse (Z0264 alone is 2.6 km² and holds ~17k tile tree points on land), so the 垂柳 water edge is
// taken from the rendered `city_water` meshes of the LOD0 tiles instead. Rasterises them on a 5 m grid and writes
// tools/city/veg2_water_mask.json (x0, z0, cs, nx, nz, zlib+base64 uint8 1 = water). Needs the built tile set app/public/data/city_p
// (pipeline/build_city.py, CITY_PLAN=1). usage: node tools/city/veg2_water_mask.mjs
import fs from 'fs';
import zlib from 'zlib';
import path from 'path';
import { fileURLToPath, pathToFileURL } from 'url';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..'), APP = path.join(ROOT, 'app');
const imp = (p) => import(pathToFileURL(path.join(APP, 'node_modules', p)).href);
const THREE = await imp('three/build/three.module.js');
const { GLTFLoader } = await imp('three/examples/jsm/loaders/GLTFLoader.js');
const { MeshoptDecoder } = await imp('three/examples/jsm/libs/meshopt_decoder.module.js');
const DIR = path.join(APP, 'public', 'data', 'city_p');
const x0 = -5040, z0 = -11640, cs = 5, nx = Math.ceil((7800 - x0) / cs), nz = Math.ceil((4400 - z0) / cs), M = new Uint8Array(nx * nz);
// the tiles carry textures; node has no image decoder → drop them from the glTF JSON (geometry only)
const stripTex = (b) => { const jl = b.readUInt32LE(12); const j = JSON.parse(b.subarray(20, 20 + jl).toString()); delete j.textures; delete j.images; delete j.samplers;
  for (const m of j.materials || []) { const p = m.pbrMetallicRoughness || {}; delete p.baseColorTexture; delete p.metallicRoughnessTexture; delete m.normalTexture; delete m.occlusionTexture; delete m.emissiveTexture; }
  let js = Buffer.from(JSON.stringify(j)); js = Buffer.concat([js, Buffer.alloc((4 - js.length % 4) % 4, 0x20)]); const rest = b.subarray(20 + jl);
  const h = Buffer.alloc(20); h.writeUInt32LE(0x46546C67, 0); h.writeUInt32LE(2, 4); h.writeUInt32LE(20 + js.length + rest.length, 8); h.writeUInt32LE(js.length, 12); h.writeUInt32LE(0x4E4F534A, 16);
  return Buffer.concat([h, js, rest]); };
await MeshoptDecoder.ready; const L = new GLTFLoader(); L.setMeshoptDecoder(MeshoptDecoder);
let tris = 0, tiles = 0; const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
const inTri = (px, pz) => { const d1 = (px - b.x) * (a.z - b.z) - (a.x - b.x) * (pz - b.z), d2 = (px - c.x) * (b.z - c.z) - (b.x - c.x) * (pz - c.z), d3 = (px - a.x) * (c.z - a.z) - (c.x - a.x) * (pz - a.z);
  return !((d1 < 0 || d2 < 0 || d3 < 0) && (d1 > 0 || d2 > 0 || d3 > 0)); };
for (const f of fs.readdirSync(DIR).filter(f => /_l0\.glb$/.test(f))) {
  const buf = stripTex(fs.readFileSync(path.join(DIR, f)));
  const g = await new Promise((res, rej) => L.parse(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength), '', res, rej)); g.scene.updateMatrixWorld(true); tiles++;
  g.scene.traverse(o => { if (!o.isMesh || o.material?.name !== 'city_water') return; const P = o.geometry.attributes.position, I = o.geometry.index, n = I ? I.count : P.count;
    for (let t = 0; t < n; t += 3) { const ia = I ? I.getX(t) : t, ib = I ? I.getX(t + 1) : t + 1, ic = I ? I.getX(t + 2) : t + 2;
      a.fromBufferAttribute(P, ia).applyMatrix4(o.matrixWorld); b.fromBufferAttribute(P, ib).applyMatrix4(o.matrixWorld); c.fromBufferAttribute(P, ic).applyMatrix4(o.matrixWorld); tris++;
      const j0 = Math.max(0, Math.floor((Math.min(a.x, b.x, c.x) - x0) / cs)), j1 = Math.min(nx - 1, Math.floor((Math.max(a.x, b.x, c.x) - x0) / cs));
      const i0 = Math.max(0, Math.floor((Math.min(a.z, b.z, c.z) - z0) / cs)), i1 = Math.min(nz - 1, Math.floor((Math.max(a.z, b.z, c.z) - z0) / cs));
      for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) if (!M[i * nx + j] && inTri(x0 + (j + 0.5) * cs, z0 + (i + 0.5) * cs)) M[i * nx + j] = 1; } });
}
let wet = 0; for (const v of M) wet += v;
const out = { src: 'city_p LOD0 city_water meshes (tools/city/veg2_water_mask.mjs)', tiles, tris, x0, z0, cs, nx, nz, water_m2: wet * cs * cs, enc: 'zlib+base64 uint8 row-major', data: zlib.deflateSync(Buffer.from(M), { level: 9 }).toString('base64') };
fs.writeFileSync(path.join(ROOT, 'tools', 'city', 'veg2_water_mask.json'), JSON.stringify(out));
console.log({ tiles, tris, water_m2: out.water_m2, bytes: out.data.length });
