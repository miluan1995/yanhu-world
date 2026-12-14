// core/terrain_oracle.js — Single Source of Truth for world ground elevation & region-ready resync
// Replaces scattered window.__*Height / window.__sync* globals with one deterministic priority oracle.

export function createTerrainOracle({ isShot = false } = {}) {
  const sources = new Map();   // id -> { priority, heightAt, bounds }
  const pads = new Map();      // id -> { heightAt }
  const syncers = new Map();   // id -> (oracle) => void
  let surfaceSampler = null;
  let syncing = false;

  const inBounds = (b, x, z) => !b || (x > b.x0 && x < b.x1 && z > b.z0 && z < b.z1);

  const registerSource = (id, { priority = 0, heightAt, bounds = null, excludeBounds = null } = {}) => {
    if (typeof heightAt !== 'function') return;
    sources.set(id, { priority, heightAt, bounds, excludeBounds });
  };

  const registerPad = (id, heightAt) => {
    if (typeof heightAt !== 'function') return;
    pads.set(id, { heightAt });
  };

  const registerSurfaceSampler = (fn) => {
    surfaceSampler = typeof fn === 'function' ? fn : null;
  };

  const registerSync = (id, fn) => {
    if (typeof fn === 'function') syncers.set(id, fn);
  };

  // Sample deterministic DEM/analytic ground without pads or surface raycast
  const sampleBase = (x, z) => {
    const ordered = [...sources.values()].sort((a, b) => b.priority - a.priority);
    let baseH = null;
    let deckMax = null;
    for (const s of ordered) {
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

  const sample = (x, z) => {
    if (!isShot) {
      for (const p of pads.values()) {
        const ph = p.heightAt(x, z);
        if (Number.isFinite(ph)) return ph;
      }
    }
    const baseH = sampleBase(x, z);
    if (!isShot) {
      const surfH = sampleSurface(x, z);
      if (surfH !== null && surfH >= -80 && surfH <= 180 && Math.abs(surfH - baseH) <= 30) {
        return Math.max(baseH, surfH);
      }
    }
    return baseH;
  };

  const notifyRegionReady = (region = 'unknown') => {
    if (syncing) return;
    syncing = true;
    try {
      for (const fn of syncers.values()) {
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
    registerSurfaceSampler,
    registerSync,
    sampleBase,
    sampleSurface,
    sample,
    notifyRegionReady,
  };
  return api;
}
