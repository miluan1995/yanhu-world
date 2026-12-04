// Same-origin data loader: reject HTTP errors before parsing and retry transient failures.
// Permanent 4xx responses fail immediately; network errors, 408/429 and 5xx use bounded backoff.
const sleep = (ms) => new Promise(resolve => setTimeout(resolve, ms));

export async function fetchResponse(url, init = {}, { attempts = 3, baseDelay = 300 } = {}) {
  for (let attempt = 0; attempt < attempts; attempt++) {
    let response;
    try {
      response = await fetch(url, init);
    } catch (error) {
      if (init.signal?.aborted || error.name === 'AbortError') throw error;
      error.retryable = true;
      if (attempt === attempts - 1) throw error;
      await sleep(baseDelay * (2 ** attempt));
      continue;
    }
    if (response.ok) return response;
    const error = new Error(`HTTP ${response.status} while loading ${url}`);
    error.status = response.status;
    error.retryable = response.status === 408 || response.status === 429 || response.status >= 500;
    if (!error.retryable || attempt === attempts - 1) throw error;
    await sleep(baseDelay * (2 ** attempt));
  }
  throw new Error(`Failed to load ${url}`);
}

export async function fetchText(url, init, options) {
  return (await fetchResponse(url, init, options)).text();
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
