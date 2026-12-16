// modkit-withdraw-1 (2026-12-13, user-approved): the 17 withdrawn assets stay out of the app.
// Their files must be gone and nothing under app/src, app/index.html or app/public may name them again.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const APP = path.resolve(import.meta.dirname, '..');

const IDS = [
  'bm.w3_biblioteca', 'bm.w3_bombeiros', 'bm.w3_escola', 'bm.w3_hospital', 'bm.w3_loja_esquina',
  'bm.w3_mercado', 'bm.w3_posto_saude', 'bm.w3_prefeitura', 'bm.w3_shopping', 'bm.w3_universidade',
  'fu.charge_station', 'fu.bus_stop_cc0', 'fu.w2_bench_painted', 'fu.w2_hydrant',
  've.shrub_cc0', 've.tree_cc0', 'tex.s3_trim',
];
const FILES = [
  'models/m4/buildings/biblioteca_opt.glb', 'models/m4/buildings/bombeiros_opt.glb', 'models/m4/buildings/escola_opt.glb',
  'models/m4/buildings/hospital_opt.glb', 'models/m4/buildings/loja_esquina_opt.glb', 'models/m4/buildings/mercado_opt.glb',
  'models/m4/buildings/posto_saude_opt.glb', 'models/m4/buildings/prefeitura_opt.glb', 'models/m4/buildings/shopping_opt.glb',
  'models/m4/buildings/universidade_opt.glb', 'models/m4/posto_recarga_opt.glb', 'models/m4/ponto_onibus_opt.glb',
  'models/m4/bench-painted.glb', 'models/m4/hydrant.lite.glb', 'models/m4/arbustos_opt.glb', 'models/m4/araucaria_opt.glb',
  'tex/s3/s3_trim_c.webp', 'tex/s3/s3_trim_n.webp', 'tex/s3/s3_trim_mr.webp',
];
const NEEDLES = [...IDS, ...FILES.map((f) => path.basename(f)), 's3_trim', 'civicbuildings'];

function walk(dir, out = []) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p, out);
    else out.push(p);
  }
  return out;
}

test('withdrawn asset files are gone from app/public', () => {
  for (const f of FILES) assert.equal(fs.existsSync(path.join(APP, 'public', f)), false, `withdrawn file still present: ${f}`);
});

test('nothing under app/src, app/index.html or app/public names a withdrawn asset', () => {
  const files = [...walk(path.join(APP, 'src')), path.join(APP, 'index.html'), ...walk(path.join(APP, 'public'))];
  const hits = [];
  for (const f of files) {
    const buf = fs.readFileSync(f);
    const txt = buf.toString('latin1');
    for (const n of NEEDLES) {
      // the main.js note that records the withdrawal may name the removed module
      if (n === 'civicbuildings' && f.endsWith(path.join('src', 'main.js'))) continue;
      if (txt.includes(n)) hits.push(`${path.relative(APP, f)}: ${n}`);
    }
  }
  assert.deepEqual(hits, []);
});
