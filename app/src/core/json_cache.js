// core/json_cache.js — Shared in-memory JSON fetch deduplication across startup modules.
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

function normalizeKey(url) {
  try {
    const base = typeof location !== 'undefined' && location.href ? location.href : 'http://local/';
    return new URL(String(url), base).pathname;
  } catch {
    return String(url);
  }
}

export function fetchJSONCached(url, { coldOpt = COLD_OPT, allowNull = false } = {}) {
  const runFetch = () => fetch(url).then((r) => {
    if (!r.ok) {
      if (allowNull) return null;
      throw new Error(`HTTP ${r.status} for ${url}`);
    }
    return r.json();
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

export function clearJSONCache() {
  _cache.clear();
}
