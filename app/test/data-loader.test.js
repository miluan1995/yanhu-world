import test, { afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { fetchArrayBuffer, fetchJSON, fetchText, singleFlight, createRetryGate } from '../src/data-loader.js';

const originalFetch = globalThis.fetch;
afterEach(() => { globalThis.fetch = originalFetch; });

test('fetchJSON decodes a successful response once', async () => {
  let calls = 0;
  globalThis.fetch = async () => { calls++; return new Response('{"ok":true}', { status: 200 }); };
  assert.deepEqual(await fetchJSON('/ok.json'), { ok: true });
  assert.equal(calls, 1);
});

test('fetchJSON retries a transient 503 and then succeeds', async () => {
  let calls = 0;
  globalThis.fetch = async () => {
    calls++;
    return calls === 1 ? new Response('busy', { status: 503 }) : new Response('{"ok":true}', { status: 200 });
  };
  assert.deepEqual(await fetchJSON('/retry.json', { attempts: 2 }), { ok: true });
  assert.equal(calls, 2);
});

test('permanent 404 fails fast without retry', async () => {
  let calls = 0;
  globalThis.fetch = async () => { calls++; return new Response('missing', { status: 404 }); };
  await assert.rejects(fetchJSON('/missing.json', { attempts: 3 }), error => error.status === 404 && error.retryable === false);
  assert.equal(calls, 1);
});

test('malformed JSON fails fast without retry', async () => {
  let calls = 0;
  globalThis.fetch = async () => { calls++; return new Response('{broken', { status: 200 }); };
  await assert.rejects(fetchJSON('/bad.json', { attempts: 3 }));
  assert.equal(calls, 1);
});

test('ArrayBuffer and text decoders return the requested payload', async () => {
  globalThis.fetch = async url => new Response(String(url).endsWith('.bin') ? new Uint8Array([1, 2, 3]) : 'hello', { status: 200 });
  assert.deepEqual([...new Uint8Array(await fetchArrayBuffer('/terrain.bin'))], [1, 2, 3]);
  assert.equal(await fetchText('/message.txt'), 'hello');
});

test('singleFlight shares one pending operation between concurrent callers', async () => {
  let calls = 0, release;
  const run = singleFlight(() => { calls++; return new Promise(resolve => { release = resolve; }); });
  const a = run(), b = run();
  await Promise.resolve();
  assert.equal(calls, 1);
  release('shared');
  assert.equal(await a, 'shared');
  assert.equal(await b, 'shared');
});

test('singleFlight clears a rejected operation so a later retry can run', async () => {
  let calls = 0;
  const run = singleFlight(async () => { calls++; if (calls === 1) throw new Error('transient'); return 'recovered'; });
  await assert.rejects(run(), /transient/);
  assert.equal(await run(), 'recovered');
  assert.equal(calls, 2);
});

test('external abort stops the request and does not retry', async () => {
  let calls = 0;
  globalThis.fetch = async (_url, { signal }) => {
    calls++;
    return new Promise((resolve, reject) => signal.addEventListener('abort', () => reject(Object.assign(new Error('aborted'), { name: 'AbortError' })), { once: true }));
  };
  const controller = new AbortController();
  const pending = fetchJSON('/abort.json', { signal: controller.signal, attempts: 3 });
  controller.abort();
  await assert.rejects(pending, error => error.name === 'AbortError');
  assert.equal(calls, 1);
});

test('fetchJSON retries a rate-limited 429 response', async () => {
  let calls = 0;
  globalThis.fetch = async () => {
    calls++;
    return calls === 1 ? new Response('slow down', { status: 429 }) : new Response('{"ok":true}', { status: 200 });
  };
  assert.deepEqual(await fetchJSON('/rate-limited.json', { attempts: 2 }), { ok: true });
  assert.equal(calls, 2);
});

test('fetchJSON retries a transient network rejection and reports exhaustion', async () => {
  let calls = 0;
  globalThis.fetch = async () => { calls++; throw new TypeError('network unavailable'); };
  await assert.rejects(fetchJSON('/offline.json', { attempts: 2 }), error => error.retryable === true && error.attempts === 2);
  assert.equal(calls, 2);
});

test('stream failure cooldown is per resource, bounded and reset on success', () => {
  let clock = 0;
  const gate = createRetryGate({ now: () => clock, baseMs: 1000, maxMs: 4000 });
  assert.ok(gate.ready('lod1'));
  gate.fail('lod1');
  assert.ok(!gate.ready('lod1'));
  assert.ok(gate.ready('lod0'));
  clock = 999; assert.ok(!gate.ready('lod1'));
  clock = 1000; assert.ok(gate.ready('lod1'));
  gate.fail('lod1');
  clock = 2999; assert.ok(!gate.ready('lod1'));
  clock = 3000; assert.ok(gate.ready('lod1'));
  gate.fail('lod1');
  clock = 7000; assert.ok(gate.ready('lod1'));
  gate.fail('lod1');
  clock = 11000; assert.ok(gate.ready('lod1')); // capped at 4000
  gate.success('lod1');
  gate.fail('lod1');
  clock = 12000; assert.ok(gate.ready('lod1')); // reset to 1000
});

test('binary 503 recovers; permanent 404 is not parsed or retried', async () => {
  let calls = 0;
  globalThis.fetch = async () => ++calls === 1 ? new Response('busy', { status: 503 }) : new Response(new Uint8Array([4, 5, 6]));
  assert.deepEqual([...new Uint8Array(await fetchArrayBuffer('/tile.glb'))], [4, 5, 6]);
  assert.equal(calls, 2);
  calls = 0;
  globalThis.fetch = async () => { calls++; return new Response('not found', { status: 404 }); };
  await assert.rejects(fetchArrayBuffer('/tile.glb'), error => error.status === 404 && error.retryable === false);
  assert.equal(calls, 1);
});

test('cached optional request does not poison later required caller; concurrent transient requests share one retry batch', async () => {
  const { fetchJSONCached, clearJSONCache } = await import('../src/core/json_cache.js');
  clearJSONCache();
  let calls = 0;
  globalThis.fetch = async () => {
    calls++;
    if (calls === 1) return new Response('missing', { status: 404 });
    if (calls === 2) return new Response('busy', { status: 503 });
    return new Response('{"ok":true}');
  };
  assert.equal(await fetchJSONCached('/manifest.json', { allowNull: true }), null);
  const [a, b] = await Promise.all([fetchJSONCached('/manifest.json'), fetchJSONCached('/manifest.json')]);
  assert.deepEqual(a, { ok: true });
  assert.deepEqual(b, a);
  assert.equal(calls, 3);
  clearJSONCache();
});
