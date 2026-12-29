import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { shouldDeferSaltlake, shouldLoadSaltlakeForPos } from '../src/core/coldstart_policy.js';
import { fetchArrayBufferCached, fetchJSONCached, loadGLBCached, clearJSONCache } from '../src/core/json_cache.js';

const ROOT = path.resolve(import.meta.dirname, '..', '..');

test('shouldDeferSaltlake defers on default downtown spawn and loads eagerly for temple/Salt Lake/aerial', () => {
  assert.equal(shouldDeferSaltlake({ initSpotKey: null, initSpotObj: null, initZ: null, coldOpt: true, slLazy: true }), true);
  assert.equal(shouldDeferSaltlake({ initSpotKey: 'zhonglou', initSpotObj: { needSl: false }, initZ: 0, coldOpt: true, slLazy: true }), true);
  assert.equal(shouldDeferSaltlake({ initSpotKey: 'temple', initSpotObj: { needSl: false }, initZ: null, coldOpt: true, slLazy: true }), false);
  assert.equal(shouldDeferSaltlake({ initSpotKey: 'platform', initSpotObj: { needSl: true }, initZ: null, coldOpt: true, slLazy: true }), false);
  assert.equal(shouldDeferSaltlake({ initSpotKey: 'guandi', initSpotObj: { needSl: true }, initZ: null, coldOpt: true, slLazy: true }), false);
  assert.equal(shouldDeferSaltlake({ initSpotKey: null, initSpotObj: null, initZ: 700, coldOpt: true, slLazy: true }), false);
  assert.equal(shouldDeferSaltlake({ initSpotKey: null, initSpotObj: null, initZ: null, coldOpt: false, slLazy: true }), false);
  assert.equal(shouldDeferSaltlake({ initSpotKey: null, initSpotObj: null, initZ: null, coldOpt: true, slLazy: false }), false);

  assert.equal(shouldLoadSaltlakeForPos({ x: 0, y: 3, z: 0 }, { x: 0, y: 0, z: 0 }), false);
  assert.equal(shouldLoadSaltlakeForPos({ x: 0, y: 3, z: 399 }, { x: 0, y: 0, z: 0 }), false);
  assert.equal(shouldLoadSaltlakeForPos({ x: 0, y: 3, z: 400 }, { x: 0, y: 0, z: 0 }), true);
  assert.equal(shouldLoadSaltlakeForPos({ x: 0, y: 60, z: 0 }, { x: 0, y: 0, z: 0 }), true);
  assert.equal(shouldLoadSaltlakeForPos({ x: 0, y: 3, z: 0 }, { x: 0, y: 0, z: 420 }), true);
});

test('fetchJSONCached coalesces optional SPA HTML fallback when allowNull=true, and loadGLBCached dedupes GLB requests', async () => {
  clearJSONCache();
  const origFetch = globalThis.fetch;
  let jsonCalls = 0;
  let glbCalls = 0;
  globalThis.fetch = async (u) => {
    if (String(u).includes('streets.json')) {
      jsonCalls++;
      return {
        ok: true,
        headers: { get: () => 'text/html; charset=utf-8' },
        json: async () => { throw new SyntaxError('Unexpected token <'); },
      };
    }
    glbCalls++;
    const buf = new Uint8Array([1, 2, 3, 4]).buffer;
    return { ok: true, arrayBuffer: async () => buf };
  };
  try {
    const [j1, j2] = await Promise.all([
      fetchJSONCached('http://127.0.0.1/data/streets/streets.json', { coldOpt: true, allowNull: true }),
      fetchJSONCached('http://127.0.0.1/data/streets/streets.json', { coldOpt: true, allowNull: true }),
    ]);
    assert.equal(j1, null);
    assert.equal(j2, null);
    assert.equal(jsonCalls, 1);

    const parsed = [];
    const fakeLoader = {
      parse(buf, rp, onOk) { parsed.push({ len: buf.byteLength, rp }); onOk({ scene: {} }); },
    };
    await Promise.all([
      loadGLBCached(fakeLoader, 'http://127.0.0.1/models/s3/s3_ebike_shed.glb', { coldOpt: true }),
      loadGLBCached(fakeLoader, 'http://127.0.0.1/models/s3/s3_ebike_shed.glb', { coldOpt: true }),
      fetchArrayBufferCached('http://127.0.0.1/models/s3/s3_ebike_shed.glb', { coldOpt: true }),
    ]);
    assert.equal(glbCalls, 1);
    assert.equal(parsed.length, 2);
  } finally {
    globalThis.fetch = origFetch;
    clearJSONCache();
  }
});

test('saltlake.js chains prevSlHeightAt and main.js wires ?sllazy=0 cleanly without shot-detector negation', () => {
  const slSrc = fs.readFileSync(path.join(ROOT, 'app/src/saltlake.js'), 'utf8');
  assert.match(slSrc, /const prevSlHeightAt = typeof window !== 'undefined' \? window\.__slHeightAt : null;/);
  assert.match(slSrc, /prevSlHeightAt\(x,\s*z\)/);

  const mainSrc = fs.readFileSync(path.join(ROOT, 'app/src/main.js'), 'utf8');
  assert.match(mainSrc, /_SL_LAZY\s*=\s*_COLD_OPT\s*&&\s*_Q0\.get\('sllazy'\)\s*!==\s*'0'/);
  assert.match(mainSrc, /window\.__yhEnsureSaltlake\s*=\s*ensureSaltlake/);
  assert.match(mainSrc, /window\.__yhSlLoaded/);
});
