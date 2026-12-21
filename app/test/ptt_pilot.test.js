import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(import.meta.dirname, '..', '..');
const VEG2 = path.join(ROOT, 'app/src/modules/veg2.js');
const MAIN = path.join(ROOT, 'app/src/main.js');
const CREDITS = path.join(ROOT, 'CREDITS.md');

const FILES = [
  { name: 'ptt_chuiliu.glb', maxBytes: 460800 },
  { name: 'ptt_yinxing.glb', maxBytes: 460800 },
  { name: 'ptt_guohuai.glb', maxBytes: 460800 },
  { name: 'ptt_fatong.glb', maxBytes: 460800 },
  { name: 'ptt_xuesong.glb', maxBytes: 460800 },
  { name: 'ptt_baila.glb', maxBytes: 460800 },
  { name: 'ptt_nvzhen.glb', maxBytes: 460800 },
];

test('ProcThreeTree pilot GLBs exist, valid glTF header, and fit size budget', () => {
  for (const f of FILES) {
    const p = path.join(ROOT, 'app/public/models/veg_ptt', f.name);
    assert.ok(fs.existsSync(p), `Missing ${p}`);
    const buf = fs.readFileSync(p);
    assert.equal(buf.subarray(0, 4).toString('ascii'), 'glTF', `${f.name} invalid magic`);
    assert.ok(buf.length <= f.maxBytes, `${f.name} too large: ${buf.length}`);
    const jlen = buf.readUInt32LE(12);
    const gltf = JSON.parse(buf.subarray(20, 20 + jlen).toString('utf8'));
    assert.ok(gltf.materials.some((m) => m.alphaMode === 'MASK'), `${f.name} needs alpha MASK leaf mat`);
    assert.ok(gltf.nodes.some((n) => n.name === 'trunk'), `${f.name} needs trunk node`);
    assert.ok(gltf.nodes.some((n) => n.name === 'crown'), `${f.name} needs crown node`);
    assert.ok(!(gltf.extensionsUsed || []).includes('KHR_mesh_quantization'), `${f.name} must use clean Float32 verts (-noq)`);
    assert.ok(!(gltf.extensionsUsed || []).includes('KHR_texture_transform'), `${f.name} must keep identity UVs for bakeImpostor`);
  }
});

test('veg2.js wires ProcThreeTree pilot cleanly with ?ptt=0 rollback and runtime hygiene', () => {
  const src = fs.readFileSync(VEG2, 'utf8');
  assert.match(src, /export const PTT_ON =/, 'PTT_ON exported');
  assert.match(src, /export function preloadPttSpecies/, 'preloadPttSpecies exported');
  assert.match(src, /export function pttGlbKit/, 'pttGlbKit exported');
  assert.match(src, /get\('ptt'\)\s*!==\s*'0'/, '?ptt=0 rollback supported');
  assert.match(src, /PTT_IMP_CFG/, 'species-specific impostor sharpness config present');
  assert.match(src, /skipFill:\s*true/, 'chuiliu far impostor skips puffball fill bloat');
  assert.match(src, /_pttAssets\.has\('guohuai'\)/, 'guohuai wired in parkSlotBuilders and cityPool7');
  assert.match(src, /baila:\s*'models\/veg_ptt\/ptt_baila\.glb'/, 'baila wired in PTT_SPECIES');
  assert.match(src, /nvzhen:\s*'models\/veg_ptt\/ptt_nvzhen\.glb'/, 'nvzhen wired in PTT_SPECIES');
  assert.match(src, /xuesong:\s*\{[^}]*skipFill:\s*true/, 'xuesong conical impostor skips puffball fill bloat');
  assert.match(src, /BIG_NEAR_CITY/, 'guohuai city pool uses BIG_NEAR_CITY');
  assert.ok(!src.includes('three/examples/jsm/'), 'no legacy JSM import in veg2.js');
  assert.ok(!src.includes('THREE.Clock'), 'no legacy Clock in veg2.js');
  const mainSrc = fs.readFileSync(MAIN, 'utf8');
  assert.match(mainSrc, /preloadPttSpecies\(import\.meta\.env\.BASE_URL\)/, 'main.js must pass BASE_URL (not data/ BASE) to preloadPttSpecies');
});

test('CREDITS.md attributes both pilot GLBs to ProcThreeTree MIT', () => {
  const credits = fs.readFileSync(CREDITS, 'utf8');
  for (const f of FILES) {
    assert.ok(credits.includes(f.name), `CREDITS.md missing ${f.name}`);
  }
  assert.match(credits, /SamG-Coder\/ProcThreeTree/);
  assert.match(credits, /MIT License/);
});
