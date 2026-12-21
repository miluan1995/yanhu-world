import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(import.meta.dirname, '..', '..');
const SALTLAKE = path.join(ROOT, 'app/src/saltlake.js');
const STUDIO = path.join(ROOT, 'app/src/modules/studio.js');
const VEG2 = path.join(ROOT, 'app/src/modules/veg2.js');
const CREDITS = path.join(ROOT, 'CREDITS.md');

test('saltlake.js exposes fetchFloat32 and guards all 4 binary fetches against 503/unaligned bytes', () => {
  const src = fs.readFileSync(SALTLAKE, 'utf8');
  assert.match(src, /export async function fetchFloat32\(/, 'fetchFloat32 exported');
  assert.match(src, /byteLength\s*%\s*4/, 'checks 4-byte alignment');
  assert.ok(!/new Float32Array\(\s*await\s*\(\s*await fetch\(/.test(src), 'no unguarded Float32Array(await fetch(...)) left');
});

test('fetchFloat32 runtime contract: retries transient 503 and safely returns null on persistent unaligned body', async () => {
  const src = fs.readFileSync(SALTLAKE, 'utf8');
  const m = src.match(/export async function fetchFloat32[\s\S]*?\n\}/);
  assert.ok(m, 'extract fetchFloat32 body');
  const fn = new Function('return ' + m[0].replace(/^export\s+/, ''))();

  // Case 1: first call returns 503 with odd-length HTML body, second succeeds with valid 8-byte Float32
  let calls = 0;
  const okBuf = new Float32Array([1.5, -2.25]).buffer;
  const res1 = await fn('https://example.test/far.bin', {
    retries: 2,
    delayMs: 1,
    fetchFn: async () => {
      calls++;
      if (calls === 1) return { status: 503, ok: false, arrayBuffer: async () => new Uint8Array([1, 2, 3]).buffer };
      return { status: 200, ok: true, arrayBuffer: async () => okBuf };
    },
  });
  assert.equal(calls, 2);
  assert.ok(res1 instanceof Float32Array);
  assert.equal(res1.length, 2);
  assert.equal(res1[0], 1.5);

  // Case 2: persistent odd-length 200 response returns null instead of throwing RangeError
  const res2 = await fn('https://example.test/bad.bin', {
    retries: 1,
    delayMs: 1,
    fetchFn: async () => ({ status: 200, ok: true, arrayBuffer: async () => new Uint8Array([1, 2, 3]).buffer }),
  });
  assert.equal(res2, null);

  // Case 3: 404 returns null immediately without retrying
  let c404 = 0;
  const res3 = await fn('https://example.test/missing.bin', {
    retries: 2,
    delayMs: 1,
    fetchFn: async () => { c404++; return { status: 404, ok: false }; },
  });
  assert.equal(c404, 1);
  assert.equal(res3, null);
});

test('studio.js defaults HUD to collapsed with ?studiohud=1 override and H hotkey', () => {
  const src = fs.readFileSync(STUDIO, 'utf8');
  assert.match(src, /studiohud/, '?studiohud=1 override supported');
  assert.match(src, /data-st-collapse/, 'collapse toggle button present');
  assert.match(src, /ev\.key === 'h' \|\| ev\.key === 'H'/, 'H hotkey toggles HUD');
  assert.match(src, /hudCollapsed/, 'window.__yhStudio exposes hudCollapsed');
  assert.match(src, /let collapsed = !openParam;/, 'defaults collapsed when ?studiohud=1 absent');
  assert.match(src, /yhStudioHideStyle/, 'studio mode manages minimap hide style');
  assert.match(src, /hideStyle\?\.remove\?\.\(\)/, 'studio dispose removes hide style');
  assert.match(src, /'#yhMini,#yhMap,#stradaHud,#stradaTouch\{display:none!important\}'/, 'interactive studio hides minimap');
});

test('veg2.js tightens chuiliu far impostor threshold and keeps skipFill', () => {
  const src = fs.readFileSync(VEG2, 'utf8');
  const m = src.match(/chuiliu:\s*\{[^}]+\}/);
  assert.ok(m, 'chuiliu entry in PTT_IMP_CFG');
  assert.match(m[0], /skipFill:\s*true/);
  const fm = m[0].match(/farAt:\s*([0-9.]+)/);
  assert.ok(fm && +fm[1] >= 0.55, `chuiliu farAt must be >= 0.55, got ${fm?.[1]}`);
});

test('CREDITS.md explicitly documents all 23 upstream s5 webp textures', () => {
  const credits = fs.readFileSync(CREDITS, 'utf8');
  const s5Files = [
    ...fs.readdirSync(path.join(ROOT, 'app/public/tex/s5')).filter((f) => f.endsWith('.webp')),
    'comm_interior_day.webp',
    'res_interior_day.webp',
  ];
  assert.equal(s5Files.length, 23);
  for (const f of s5Files) {
    assert.ok(credits.includes(f), `CREDITS.md missing ${f}`);
  }
});
