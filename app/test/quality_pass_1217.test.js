import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(import.meta.dirname, '..', '..');
const APP = path.join(ROOT, 'app');
const PUB = path.join(APP, 'public');

test('campus_atlas PBR WebPs exist, have valid RIFF/WEBP headers, and total <= 320 KB', () => {
  let total = 0;
  for (const suffix of ['c', 'n', 'mr']) {
    const p = path.join(PUB, 'tex', `campus_atlas_${suffix}.webp`);
    assert.ok(fs.existsSync(p), `Missing texture: ${p}`);
    const buf = fs.readFileSync(p);
    assert.equal(buf.subarray(0, 4).toString('ascii'), 'RIFF');
    assert.equal(buf.subarray(8, 12).toString('ascii'), 'WEBP');
    total += buf.length;
  }
  assert.ok(total <= 320 * 1024, `campus_atlas WebPs too large: ${total} bytes`);
});

test('s3campus.js wires campus_atlas with flipY=false and supports ?s3tex=0 fallback', () => {
  const src = fs.readFileSync(path.join(APP, 'src', 'modules', 's3campus.js'), 'utf8');
  assert.match(src, /campus_atlas_c\.webp/);
  assert.match(src, /campus_atlas_n\.webp/);
  assert.match(src, /campus_atlas_mr\.webp/);
  assert.match(src, /flipY\s*=\s*false/);
  assert.match(src, /s3tex/);
});

test('wave1_hero_buildings.js registers OBB clear zones for outer W4/W5/W7 heroes with ?outerclear=0 flag', () => {
  const src = fs.readFileSync(path.join(APP, 'src', 'modules', 'wave1_hero_buildings.js'), 'utf8');
  assert.match(src, /OUTER_HERO_BBOX/);
  assert.match(src, /\^\(W4\|W5\|W7\)_/);
  assert.match(src, /outerclear/);
});

test('LM10A_06_08 Salt Lake East Gate clears all saltlake/buildings.json vertices by >= 22 m', () => {
  const lm = JSON.parse(fs.readFileSync(path.join(PUB, 'data', 'lm10a_landmarks_placements.json'), 'utf8'));
  const slBlds = JSON.parse(fs.readFileSync(path.join(PUB, 'data', 'saltlake', 'buildings.json'), 'utf8')).b || [];
  const gate = lm.placements.find((p) => p.slot_id === 'LM10A_06_08');
  assert.ok(gate, 'Missing LM10A_06_08');
  let minD = 1e9;
  for (const b of slBlds) {
    for (const [bx, bz] of b.p || []) {
      const d = Math.hypot(gate.x - bx, gate.z - bz);
      if (d < minD) minD = d;
    }
  }
  assert.ok(minD >= 22.0, `Salt Lake East Gate too close to existing building: ${minD.toFixed(1)} m`);
});
