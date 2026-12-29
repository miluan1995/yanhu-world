import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { classifyNightMaterial } from '../src/core/night_facade.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const APP_DIR = path.resolve(__dirname, '..');
const REPO_ROOT = path.resolve(APP_DIR, '..');
const BASELINES_DIR = path.join(REPO_ROOT, 'tools', 'cine', 'baselines');

const GATE_SHOTS = [
  'causeway_noon.png',
  'platform_noon.png',
  'aerial_noon.png',
  'junction_noon.png',
  'eye_noon.png',
  'platform_haze_noon.png',
  'aerial_haze_noon.png',
  'junction_haze_noon.png',
  'causeway_dusk.png',
  'temple_noon.png',
  'street_noon.png',
  'citywide_noon.png',
];

const PNG_MAGIC = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

test('all 12 Render Gate baseline PNGs exist with valid PNG headers and expected dimensions', () => {
  for (const name of GATE_SHOTS) {
    const file = path.join(BASELINES_DIR, name);
    assert.ok(fs.existsSync(file), `missing baseline PNG: ${name}`);
    const buf = fs.readFileSync(file);
    assert.ok(buf.length > 50_000, `baseline PNG too small (${buf.length} bytes): ${name}`);
    assert.ok(buf.subarray(0, 8).equals(PNG_MAGIC), `invalid PNG header: ${name}`);
    const width = buf.readUInt32BE(16);
    const height = buf.readUInt32BE(20);
    assert.equal(width, 1024, `${name} width must be 1024`);
    assert.equal(height, 576, `${name} height must be 576`);
  }
  const readme = fs.readFileSync(path.join(BASELINES_DIR, 'README.md'), 'utf8');
  assert.match(readme, /7022857c/);
  assert.match(readme, /52448350429/);
  assert.match(readme, /shots-1537-0/);
});

test('night facade glass glow is softened to avoid blown-out flat cream rectangles', () => {
  const glassSpec = classifyNightMaterial('MallCurtainGlass', { hasEmissiveMap: false, hasBaseEmissive: false });
  assert.ok(glassSpec && glassSpec.role === 'glass');
  assert.ok(glassSpec.maxI > 0.20 && glassSpec.maxI <= 0.36, `glass maxI out of softened range: ${glassSpec.maxI}`);
});

test('hero night windows and lobby bands use mullioned glass texture and softened radiance', () => {
  const src = fs.readFileSync(path.join(APP_DIR, 'src', 'modules', 'wave1_hero_buildings.js'), 'utf8');
  assert.match(src, /function makeLobbyGlassTex\(/);
  assert.match(src, /hookKey\s*=\s*'hero-night-win-v1'/);
  assert.match(src, /customProgramCacheKey\s*=\s*\(\)\s*=>\s*'hero-night-win-v1'/);
  assert.match(src, /hnMull/);
  assert.match(src, /makeLobbyGlassTex\(4\)/);
  assert.match(src, /makeLobbyGlassTex\(6\)/);
});

test('Wanda night plaza adds warm foreground pools and softens ShopInteriorWarm panels', () => {
  const src = fs.readFileSync(path.join(APP_DIR, 'src', 'modules', 'citylandmarks.js'), 'utf8');
  assert.match(src, /ShopInteriorWarm/);
  assert.match(src, /cRW\s*=\s*Math\.cos\(lm\.rot \|\| 0\)/);
  assert.match(src, /emissiveIntensity\s*=\s*0\.34/);
});

test('Shundi Mausoleum sacred avenue places 8 stone palace lanterns with warm light pools', () => {
  const src = fs.readFileSync(path.join(APP_DIR, 'src', 'district.js'), 'utf8');
  assert.match(src, /aveLanterns\.name\s*=\s*'shundi-avenue-lanterns'/);
  assert.match(src, /z0 \+ 96, z0 \+ 116, z0 \+ 136, z0 \+ 156/);
  assert.match(src, /addLampPool\(px, wy \+ 0\.56, pz/);
  assert.match(src, /heroNightMats\.push\(\{ mat: lanternChamberMat, maxI: 1\.85 \}\)/);
});
