import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve(process.argv[2] || 'dist/data');
const errors = [];
const required = (rel) => {
  const p = path.resolve(root, rel);
  if (!p.startsWith(root + path.sep) || !fs.existsSync(p) || !fs.statSync(p).isFile() || fs.statSync(p).size === 0) {
    errors.push(`missing/empty required asset: ${rel}`);
    return null;
  }
  return p;
};
const json = (rel) => {
  const p = required(rel);
  if (!p) return null;
  try { return JSON.parse(fs.readFileSync(p, 'utf8')); }
  catch (e) { errors.push(`invalid JSON ${rel}: ${e.message}`); return null; }
};
const asset = (rel, from = '') => {
  if (typeof rel !== 'string' || !rel || rel.startsWith('/') || rel.includes('..')) {
    errors.push(`unsafe or missing asset path referenced by ${from}: ${String(rel)}`);
    return;
  }
  required(path.posix.join(from, rel));
};

const world = json('world.json');
for (const rel of ['buildings.json', 'facades.json', 'roads.json', 'landmarks.json', 'bldg_floors.json', 'ground.jpg']) required(rel);
if (world) {
  const t = world.terrain, g = world.ground;
  if (!t || !Number.isInteger(t.nx) || !Number.isInteger(t.nz) || t.nx < 2 || t.nz < 2 || !Number.isFinite(t.step) || t.step <= 0) {
    errors.push('world.json has invalid terrain grid metadata');
  } else {
    asset(t.file, '');
    const tp = path.resolve(root, t.file || '');
    if (fs.existsSync(tp) && fs.statSync(tp).size !== t.nx * t.nz * 4) errors.push('terrain.bin byte size does not match world.json nx*nz Float32 grid');
  }
  if (!g || !Number.isFinite(g.x0) || !Number.isFinite(g.x1) || !Number.isFinite(g.z0) || !Number.isFinite(g.z1) || !g.file) {
    errors.push('world.json has invalid ground metadata');
  } else asset(g.file, '');
}

const city = json('city/manifest.json');
if (city) {
  if (!Array.isArray(city.tiles) || !Array.isArray(city.lod2)) errors.push('city/manifest.json must contain tiles[] and lod2[]');
  else {
    for (const tile of city.tiles) {
      if (!Array.isArray(tile.files) || tile.files.length < 2) errors.push('city manifest tile is missing LOD files');
      else tile.files.forEach(f => asset(f, 'city'));
    }
    city.lod2.forEach(f => asset(f, 'city'));
  }
}

const ring = json('ring/index.json');
if (ring) {
  if (!Array.isArray(ring.patches)) errors.push('ring/index.json is missing patches[]');
  else for (const p of ring.patches) {
    if (!p || !p.extent || ![p.extent.x0,p.extent.x1,p.extent.z0,p.extent.z1].every(Number.isFinite) ||
      !(p.extent.x1 > p.extent.x0 && p.extent.z1 > p.extent.z0) || !Number.isFinite(p.R) || p.R <= 0) {
      errors.push('ring/index.json contains an invalid patch extent/radius');
      continue;
    }
    asset(p.file, 'ring');
    if (p.kind === 'far') {
      if (!p.terrain || !Number.isInteger(p.terrain.n) || p.terrain.n < 2 || !Number.isFinite(p.terrain.step) || p.terrain.step <= 0) errors.push('ring patch has invalid terrain metadata');
      else asset(p.terrain.file, 'ring');
    }
  }
}
const ground = json('ring/ground.json');
if (ground) {
  if (!ground.file || ![ground.x0,ground.x1,ground.z0,ground.z1,ground.nx,ground.nz,ground.step].every(Number.isFinite) ||
    !Number.isInteger(ground.nx) || !Number.isInteger(ground.nz) || ground.nx < 2 || ground.nz < 2 || ground.step <= 0) {
    errors.push('ring/ground.json has invalid extent/grid metadata');
  } else asset(ground.file, 'ring');
}

const xz = json('xiezhou/meta.json');
if (xz) {
  const e=xz.extent, t=xz.terrain;
  if (!e || ![e.x0,e.x1,e.z0,e.z1].every(Number.isFinite) || !(e.x1>e.x0 && e.z1>e.z0) ||
    !t || !Number.isInteger(t.n) || t.n<2 || !Number.isFinite(t.step) || t.step<=0 || !t.file) {
    errors.push('xiezhou/meta.json has invalid extent/terrain metadata');
  } else {
    asset(t.file, 'xiezhou');
    const tp=path.resolve(root,'xiezhou',t.file);
    if(fs.existsSync(tp) && fs.statSync(tp).size!==t.n*t.n*4) errors.push('xiezhou terrain byte size does not match meta.json');
  }
  required('xiezhou/buildings.json');
}

const streets = json('streets/streets.json');
if (streets) {
  if (!Array.isArray(streets.blocks)) errors.push('streets/streets.json is missing blocks[]');
  else for (const s of streets.blocks) {
    if (!s || !s.file || !s.lod1) errors.push('street segment is missing LOD0/LOD1 filename');
    else { asset(path.posix.join('blocks',s.file),'streets'); asset(path.posix.join('blocks',s.lod1),'streets'); }
  }
}

if (errors.length) {
  console.error('DATA VALIDATION FAILED');
  for (const e of errors) console.error(' - ' + e);
  process.exitCode = 1;
} else {
  console.log('DATA VALIDATION PASSED: core, city, ring, Xiezhou and street assets are present and internally consistent.');
}
