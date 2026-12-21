// core/terrain_oracle.js — Single Source of Truth for world ground elevation & region-ready resync
// Replaces scattered window.__*Height / window.__sync* globals with one deterministic priority oracle.

export function createTerrainOracle({ isShot = false } = {}) {
  const sources = new Map();   // id -> { priority, heightAt, bounds }
  let orderedSources = [];
  const pads = new Map();      // id -> { heightAt }
  const decks = new Map();     // id -> (x, z, refY, groundY) => number | null
  const syncers = new Map();   // id -> (oracle) => void
  let surfaceSampler = null;
  let syncing = false;

  const inBounds = (b, x, z) => !b || (x > b.x0 && x < b.x1 && z > b.z0 && z < b.z1);

  const registerSource = (id, { priority = 0, heightAt, bounds = null, excludeBounds = null } = {}) => {
    if (typeof heightAt !== 'function') return;
    sources.set(id, { priority, heightAt, bounds, excludeBounds });
    orderedSources = [...sources.values()].sort((a, b) => b.priority - a.priority);
  };

  const registerPad = (id, heightAt) => {
    if (typeof heightAt !== 'function') return;
    pads.set(id, { heightAt });
  };

  const registerDeck = (id, fn) => {
    if (typeof fn === 'function') decks.set(id, fn);
  };

  const registerSurfaceSampler = (fn) => {
    surfaceSampler = typeof fn === 'function' ? fn : null;
  };

  const registerSync = (id, fn) => {
    if (typeof fn === 'function') syncers.set(id, fn);
  };

  // Sample deterministic DEM/analytic ground without pads or surface raycast
  const sampleBase = (x, z) => {
    let baseH = null;
    let deckMax = null;
    for (let i = 0; i < orderedSources.length; i++) {
      const s = orderedSources[i];
      if (!inBounds(s.bounds, x, z)) continue;
      if (s.excludeBounds && inBounds(s.excludeBounds, x, z)) continue;
      const h = s.heightAt(x, z);
      if (!Number.isFinite(h)) continue;
      if (s.priority >= 100) {
        deckMax = deckMax === null ? h : Math.max(deckMax, h);
      } else if (baseH === null) {
        baseH = h;
      }
    }
    if (baseH === null) baseH = 0;
    return deckMax !== null ? Math.max(baseH, deckMax) : baseH;
  };

  const sampleSurface = (x, z) => {
    if (isShot || !surfaceSampler) return null;
    const h = surfaceSampler(x, z);
    return Number.isFinite(h) ? h : null;
  };

  const sampleGround = (x, z) => {
    if (!isShot) {
      for (const p of pads.values()) {
        const ph = p.heightAt(x, z);
        if (Number.isFinite(ph)) return ph;
      }
    }
    return sampleBase(x, z);
  };

  const sample = (x, z, refY = null) => {
    let groundY = null;
    if (!isShot) {
      for (const p of pads.values()) {
        const ph = p.heightAt(x, z);
        if (Number.isFinite(ph)) { groundY = ph; break; }
      }
    }
    if (groundY === null) {
      const baseH = sampleBase(x, z);
      groundY = baseH;
      if (!isShot) {
        const surfH = sampleSurface(x, z);
        if (surfH !== null && surfH >= -80 && surfH <= 180 && Math.abs(surfH - baseH) <= 30) {
          groundY = Math.max(baseH, surfH);
        }
      }
    }
    if (Number.isFinite(refY) && decks.size) {
      let bestDeck = null;
      for (const fn of decks.values()) {
        const dy = fn(x, z, refY, groundY);
        if (Number.isFinite(dy) && dy > groundY && dy <= refY + 2.2) {
          if (bestDeck === null || dy > bestDeck) bestDeck = dy;
        }
      }
      if (bestDeck !== null) return bestDeck;
    }
    return groundY;
  };

  const notifyRegionReady = (region = 'unknown', filterIds = null) => {
    if (syncing) return;
    syncing = true;
    try {
      for (const [id, fn] of syncers.entries()) {
        if (filterIds && !filterIds.has(id)) continue;
        try { fn(api, region); } catch (e) { console.warn('[TerrainOracle] sync error', region, e); }
      }
    } finally {
      syncing = false;
    }
  };

  const api = {
    isShot,
    registerSource,
    registerPad,
    registerDeck,
    registerSurfaceSampler,
    registerSync,
    sampleBase,
    sampleGround,
    sampleSurface,
    sample,
    notifyRegionReady,
  };
  return api;
}
