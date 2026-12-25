// core/json_cache.js — Shared in-memory JSON & binary GLB fetch deduplication across startup modules.
// Normalizes relative paths (e.g. data/saltlake/../facades.json === data/facades.json)
// so concurrent or repeated requests share a single HTTP transfer. Opt-out via ?coldopt=0.

export const COLD_OPT = (() => {
  try {
    return typeof location !== 'undefined' ? new URLSearchParams(location.search).get('coldopt') !== '0' : true;
  } catch {
    return true;
  }
})();

const _cache = new Map();
const _bufCache = new Map();

function normalizeKey(url) {
  try {
    const base = typeof location !== 'undefined' && location.href ? location.href : 'http://local/';
    return new URL(String(url), base).pathname;
  } catch {
    return String(url);
  }
}

export function fetchJSONCached(url, { coldOpt = COLD_OPT, allowNull = false } = {}) {
  const runFetch = () => fetch(url).then(async (r) => {
    if (!r.ok) {
      if (allowNull) return null;
      throw new Error(`HTTP ${r.status} for ${url}`);
    }
    const ct = r.headers?.get?.('content-type') || '';
    if (allowNull && ct && /text\/html/i.test(ct)) return null;
    try {
      return await r.json();
    } catch (err) {
      if (allowNull && err instanceof SyntaxError) return null;
      throw err;
    }
  });

  if (!coldOpt) {
    return allowNull ? runFetch().catch(() => null) : runFetch();
  }

  const key = normalizeKey(url);
  let p = _cache.get(key);
  if (!p) {
    p = runFetch().catch((err) => {
      _cache.delete(key);
      throw err;
    });
    _cache.set(key, p);
  }
  return allowNull ? p.catch(() => null) : p;
}

const RETRY_STATUS = new Set([429, 500, 502, 503, 504]);

async function fetchArrayBufferWithRetry(url, retries = 2) {
  let lastErr = null;
  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      const r = await fetch(url);
      if (!r.ok) {
        const err = new Error(`HTTP ${r.status} for ${url}`);
        err.status = r.status;
        if (!RETRY_STATUS.has(r.status) || attempt >= retries) throw err;
        lastErr = err;
      } else {
        return await r.arrayBuffer();
      }
    } catch (err) {
      if (err?.status && !RETRY_STATUS.has(err.status)) throw err;
      lastErr = err;
      if (attempt >= retries) throw err;
    }
    await new Promise((res) => setTimeout(res, 350 * (attempt + 1)));
  }
  throw lastErr || new Error(`Fetch failed for ${url}`);
}

export function fetchArrayBufferCached(url, { coldOpt = COLD_OPT, cache = true, retries = 2 } = {}) {
  const runFetch = () => fetchArrayBufferWithRetry(url, retries);
  if (!coldOpt || !cache) return runFetch();
  const key = normalizeKey(url);
  let p = _bufCache.get(key);
  if (!p) {
    p = runFetch().catch((err) => {
      _bufCache.delete(key);
      throw err;
    });
    _bufCache.set(key, p);
  }
  return p.then((ab) => ab.slice(0));
}

export function loadGLBCached(loader, url, { coldOpt = COLD_OPT, cache = true, retries = 2 } = {}) {
  if (typeof fetch !== 'function') {
    return new Promise((resolve, reject) => loader.load(url, resolve, undefined, reject));
  }
  const resourcePath = String(url).slice(0, String(url).lastIndexOf('/') + 1);
  return fetchArrayBufferCached(url, { coldOpt: true, cache: coldOpt && cache, retries })
    .then((buf) => new Promise((resolve, reject) => {
      loader.parse(buf, resourcePath, resolve, reject);
    }));
}

export function clearJSONCache() {
  _cache.clear();
  _bufCache.clear();
}
