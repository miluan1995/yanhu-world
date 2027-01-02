// Shared bounded loader for generated world data. Retry ownership lives here so
// region schedulers can apply a later cooldown without nesting immediate retries.
const DEFAULT_ATTEMPTS = 3;
// Raised from 15s -> 45s so cold WebGL shader-compile stalls on real GPU runners do not abort boot fetches.
export const DEFAULT_TIMEOUT_MS = 45000;
const BASE_DELAY_MS = 300;

function abortError() {
  const error = new Error('Request aborted');
  error.name = 'AbortError';
  error.retryable = false;
  return error;
}

function delay(ms, signal) {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) return reject(abortError());
    const timer = setTimeout(done, ms);
    function done() {
      signal?.removeEventListener('abort', cancel);
      resolve();
    }
    function cancel() {
      clearTimeout(timer);
      signal?.removeEventListener('abort', cancel);
      reject(abortError());
    }
    signal?.addEventListener('abort', cancel, { once: true });
  });
}

async function request(url, decode, options = {}) {
  const attempts = Math.max(1, options.attempts ?? DEFAULT_ATTEMPTS);
  const timeoutMs = Math.max(1000, options.timeoutMs ?? DEFAULT_TIMEOUT_MS);
  const signal = options.signal;
  let lastError;

  for (let attempt = 0; attempt < attempts; attempt++) {
    if (signal?.aborted) throw abortError();
    const controller = new AbortController();
    let timedOut = false;
    const onAbort = () => controller.abort();
    signal?.addEventListener('abort', onAbort, { once: true });
    const timeout = setTimeout(() => {
      timedOut = true;
      controller.abort();
    }, timeoutMs);

    try {
      const response = await fetch(url, { signal: controller.signal, cache: options.cache });
      if (!response.ok) {
        const retryable = response.status === 408 || response.status === 429 || response.status >= 500;
        const error = new Error(`HTTP ${response.status} while loading ${url}`);
        error.status = response.status;
        error.url = url;
        error.retryable = retryable;
        if (!retryable || attempt === attempts - 1) {
          error.attempts = attempt + 1;
          throw error;
        }
        lastError = error;
      } else {
        try {
          return await decode(response);
        } catch (error) {
          error.url ||= url;
          error.retryable = false; // malformed JSON / invalid payload is not a network retry
          throw error;
        }
      }
    } catch (error) {
      if (signal?.aborted) throw abortError();
      if (error.status && error.retryable === false) throw error;
      if (error.retryable === false && !timedOut) throw error;
      error.url ||= url;
      error.retryable = true; // fetch rejection or timeout
      if (attempt === attempts - 1) {
        error.attempts = attempt + 1;
        throw error;
      }
      lastError = error;
    } finally {
      clearTimeout(timeout);
      signal?.removeEventListener('abort', onAbort);
    }

    await delay(BASE_DELAY_MS * (2 ** attempt), signal);
  }

  lastError ||= new Error(`Failed to load ${url}`);
  lastError.retryable = true;
  throw lastError;
}

export function fetchJSON(url, options = {}) {
  return request(url, response => response.json(), options);
}

export function fetchArrayBuffer(url, options = {}) {
  return request(url, response => response.arrayBuffer(), options);
}

export function fetchText(url, options = {}) {
  return request(url, response => response.text(), options);
}


// Share an in-flight request across concurrent callers; a rejected request clears the lock so retry remains possible.
export function singleFlight(fn) {
  let pending = null;
  return (...args) => {
    if (pending) return pending;
    pending = Promise.resolve().then(() => fn(...args)).finally(() => { pending = null; });
    return pending;
  };
}

// A stream tick must not start a fresh retry batch every frame. Each resource
// has its own cooldown so a missing near LOD cannot block its coarser fallback.
export function createRetryGate({ now = () => performance.now(), baseMs = 1000, maxMs = 30000 } = {}) {
  const failures = new Map();
  return {
    ready(key) { return now() >= (failures.get(key)?.nextAt ?? 0); },
    fail(key) {
      const count = (failures.get(key)?.count ?? 0) + 1;
      const delayMs = Math.min(maxMs, baseMs * 2 ** (count - 1));
      failures.set(key, { count, nextAt: now() + delayMs });
    },
    success(key) { failures.delete(key); },
  };
}
