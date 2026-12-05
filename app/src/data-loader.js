// Same-origin data loader: reject HTTP errors before parsing and retry transient failures.
// Permanent 4xx responses fail immediately; network errors, 408/429 and 5xx use bounded backoff.
const sleep = (ms) => new Promise(resolve => setTimeout(resolve, ms));

export async function fetchResponse(url, init = {}, { attempts = 3, baseDelay = 300 } = {}) {
  let lastError;
  for (let attempt = 0; attempt < attempts; attempt++) {
    try {
      const response = await fetch(url, init);
      if (response.ok) return response;
      const retryable = response.status === 408 || response.status === 429 || response.status >= 500;
      const error = new Error(`HTTP ${response.status} while loading ${url}`);
      if (!retryable || attempt === attempts - 1) throw error;
      lastError = error;
    } catch (error) {
      if (init.signal?.aborted) throw error;
      if (error.message?.startsWith('HTTP ') && !/HTTP (408|429|5\d\d) /.test(error.message)) throw error;
      lastError = error;
      if (attempt === attempts - 1) throw error;
    }
    await sleep(baseDelay * (2 ** attempt));
  }
  throw lastError || new Error(`Failed to load ${url}`);
}

export async function fetchJSON(url, init, options) {
  return (await fetchResponse(url, init, options)).json();
}
export async function fetchArrayBuffer(url, init, options) {
  return (await fetchResponse(url, init, options)).arrayBuffer();
}
export async function fetchBlob(url, init, options) {
  return (await fetchResponse(url, init, options)).blob();
}
