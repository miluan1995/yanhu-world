import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const app = new URL('../', import.meta.url);
const glbJson = (rel) => {
  const b = fs.readFileSync(new URL(rel, app));
  return JSON.parse(b.subarray(20, 20 + b.readUInt32LE(12)).toString('utf8'));
};

// The animaJS library rejects a part that carries a node scale or rotation. Quantizing the packs
// (gltfpack without -noq) adds one to every part, and then no bird loads at all.
test('wildlife packs keep unscaled parts', () => {
  for (const name of ['streets', 'riverside', 'waterbirds', 'twilight']) {
    const j = glbJson(`public/models/wildlife/animals-${name}-far.glb`);
    assert.ok(!(j.extensionsUsed || []).includes('KHR_mesh_quantization'), `${name}: quantized`);
    for (const n of j.nodes) if (n.mesh !== undefined) assert.ok((n.scale || [1, 1, 1]).every((v) => Math.abs(v - 1) < 1e-6), `${name}: ${n.name} is scaled`);
  }
});

test('saltlake.js takes lighting from its context', () => {
  const src = fs.readFileSync(new URL('src/saltlake.js', app), 'utf8');
  assert.doesNotMatch(src, /(?<![.\w])lighting\?\./, 'bare `lighting` is not defined inside build(scene, ctx)');
});
