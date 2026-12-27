// Data-driven building sanitisation and civic backdrop overrides for N0.
// Pure module (zero DOM / Three.js imports) so unit tests run directly under node --test.

export const SLIVER_FIX_ON = (() => {
  try {
    return typeof location !== 'undefined' ? new URLSearchParams(location.search).get('sliverfix') !== '0' : true;
  } catch {
    return true;
  }
})();

export const CIVIC_FIX_ON = (() => {
  try {
    return typeof location !== 'undefined' ? new URLSearchParams(location.search).get('civicfix') !== '0' : true;
  } catch {
    return true;
  }
})();

/** Compute shoelace polygon area and minimum oriented bounding-box width over edge normals. */
export function polyAreaAndMinWidth(pts) {
  if (!Array.isArray(pts) || pts.length < 3) return { area: 0, minW: 0, maxL: 0 };
  const n = pts.length;
  let area2 = 0;
  for (let i = 0; i < n; i++) {
    const a = pts[i];
    const b = pts[(i + 1) % n];
    area2 += a[0] * b[1] - b[0] * a[1];
  }
  const area = Math.abs(area2) * 0.5;
  let minW = Infinity;
  let maxL = 0;
  for (let i = 0; i < n; i++) {
    const a = pts[i];
    const b = pts[(i + 1) % n];
    const dx = b[0] - a[0];
    const dz = b[1] - a[1];
    const len = Math.hypot(dx, dz);
    if (len < 1e-4) continue;
    const ux = dx / len;
    const uz = dz / len;
    const vx = -uz;
    const vz = ux;
    let u0 = Infinity;
    let u1 = -Infinity;
    let v0 = Infinity;
    let v1 = -Infinity;
    for (let j = 0; j < n; j++) {
      const p = pts[j];
      const s = p[0] * ux + p[1] * uz;
      const t = p[0] * vx + p[1] * vz;
      if (s < u0) u0 = s;
      if (s > u1) u1 = s;
      if (t < v0) v0 = t;
      if (t > v1) v1 = t;
    }
    const w1 = u1 - u0;
    const w2 = v1 - v0;
    const mn = w1 < w2 ? w1 : w2;
    const mx = w1 < w2 ? w2 : w1;
    if (mn < minW) {
      minW = mn;
      maxL = mx;
    }
  }
  if (!Number.isFinite(minW)) minW = 0;
  return { area, minW, maxL };
}

/**
 * Filter impossible tall skinny Overture/GloBFP slivers while keeping legitimate
 * low guardhouses/kiosks (h < 10 m) and normal buildings untouched.
 */
export function evaluateBuildingSliver(poly, h) {
  if (!Array.isArray(poly) || poly.length < 3 || !Number.isFinite(h)) {
    return { action: 'keep', h, area: 0, minW: 0 };
  }
  const { area, minW } = polyAreaAndMinWidth(poly);
  if ((minW < 2.6 && h >= 10) || (area < 24 && minW < 3.1 && h >= 11) || (area < 26 && h >= 13.5)) {
    return { action: 'hide', h: 0, area, minW };
  }
  if (minW < 3.4 && area < 45 && h > 10) {
    const capped = Math.min(h, Math.max(6.5, +(minW * 3.0).toFixed(2)));
    if (capped < h) return { action: 'cap', h: capped, area, minW };
  }
  if (minW < 5.8 && area < 62 && h > 11.5) {
    const capped = Math.min(h, Math.max(7.2, +(minW * 1.9).toFixed(2)));
    if (capped < h) return { action: 'cap', h: capped, area, minW };
  }
  return { action: 'keep', h, area, minW };
}

/**
 * Sanitise outer-district / village-ring / Xiezhou 3D-GloBFP footprints:
 * hides sharp triangular fragments (area < 240 m^2) and razor-thin slivers,
 * and caps overly tall narrow strips while keeping normal buildings intact.
 */
export function evaluateSuburbBuilding(poly, h) {
  if (!Array.isArray(poly) || poly.length < 3 || !Number.isFinite(h)) {
    return { action: 'keep', h, area: 0, minW: 0 };
  }
  const base = evaluateBuildingSliver(poly, h);
  if (base.action === 'hide') return base;
  const { area, minW } = base;
  if (poly.length === 3 && area < 240) {
    return { action: 'hide', h: 0, area, minW };
  }
  if (minW < 3.0 && h >= 7.5) {
    return { action: 'hide', h: 0, area, minW };
  }
  if (minW < 4.2 && area < 65 && h > 9) {
    const capped = Math.min(h, Math.max(6.0, +(minW * 2.4).toFixed(2)));
    if (capped < h) return { action: 'cap', h: capped, area, minW };
  }
  return base;
}

// Reclassify industrial blue-roof warehouse & unmatched west-edge boxes beside Nanfeng Plaza
// into cohesive warm limestone civic/cultural architecture with flat parapet roofs.
export const NANFENG_CIVIC_OVERRIDES = Object.freeze({
  B05534: Object.freeze({ s: 12, shop: 0, color: '#dfd8cb', bay: 3.9, floor: 3.6, rf: 'f' }),
  B05532: Object.freeze({ s: 12, shop: 0, color: '#e2dcd0', bay: 3.9, floor: 3.6, rf: 'f' }),
  B05540: Object.freeze({ s: 12, shop: 0, color: '#e2dcd0', bay: 3.9, floor: 3.6, rf: 'f' }),
  B05549: Object.freeze({ s: 12, shop: 0, color: '#e4ded2', bay: 4.2, floor: 3.8, rf: 'f' }),
});

// Mis-extruded Overture/GloBFP footprints inside Nanfeng Plaza's real circular plaza (way 295324745)
export const NANFENG_PLAZA_PHANTOM_IDS = new Set(['B05532', 'B05533', 'B05534', 'B05540']);
// Low-rise N0 boxes grazing Chishenmiao's east/west/rear terrace edges outside centroid box & B03897 blocking Zhongjinmen
export const CHISHEN_N0_HIDE_IDS = new Set(['B02662', 'B03897', 'B07593', 'B07594', 'B07595', 'B07596', 'B07638']);

export function isLandmarkClearHidden(bid, enabled = CIVIC_FIX_ON) {
  return !!(enabled && bid && (NANFENG_PLAZA_PHANTOM_IDS.has(bid) || CHISHEN_N0_HIDE_IDS.has(bid)));
}

/** True when a building is reclassified as a civic hall (no shop signs / awnings / AC / cages). */
export function isCivicOverridden(bid, enabled = CIVIC_FIX_ON) {
  return !!(enabled && bid && NANFENG_CIVIC_OVERRIDES[bid]);
}

// Upgrade blank concrete towers at core intersections into crisp curtain-wall / limestone commercial CBD towers
export const CORE_COMMERCIAL_TOWERS = Object.freeze({
  B03535: Object.freeze({ s: 7, shop: 1, color: '#d6dbe0', bay: 3.6, floor: 3.4, rf: 'f' }),
  B03469: Object.freeze({ s: 12, shop: 1, color: '#dfd9ce', bay: 3.9, floor: 3.6, rf: 'f' }),
  B03467: Object.freeze({ s: 7, shop: 1, color: '#d9d5ce', bay: 3.6, floor: 3.4, rf: 'f' }),
  B03483: Object.freeze({ s: 12, shop: 1, color: '#e2ddd4', bay: 3.9, floor: 3.6, rf: 'f' }),
  B03546: Object.freeze({ s: 7, shop: 1, color: '#d8dbe0', bay: 3.6, floor: 3.4, rf: 'f' }),
  B04908: Object.freeze({ s: 12, shop: 1, color: '#e0dbd2', bay: 3.9, floor: 3.6, rf: 'f' }),
});

/** Pure evaluator promoting downtown core landmark towers & street-facing buildings to active shopfronts. */
export function applyCoreCommercialUpgrade(fac, { bid = '', cx = 0, cz = 0, height = 0, nearCoreRoad = false, enabled = CIVIC_FIX_ON } = {}) {
  if (!enabled || !fac) return fac;
  const towerOv = bid && CORE_COMMERCIAL_TOWERS[bid];
  if (towerOv) return { ...fac, ...towerOv };
  if (nearCoreRoad && height >= 5.0 && fac.s <= 7 && cx >= -180 && cx <= 620 && cz >= -600 && cz <= 140) {
    if (!fac.shop) return { ...fac, shop: 1 };
  }
  return fac;
}

/** Apply civic backdrop override when enabled (?civicfix=0 rolls back cleanly). */
export function applyCivicOverride(bid, fac, rf, enabled = CIVIC_FIX_ON) {
  if (!enabled || !bid) return { fac, rf };
  const ov = NANFENG_CIVIC_OVERRIDES[bid];
  if (!ov) return { fac, rf };
  return {
    fac: { s: ov.s, shop: ov.shop, color: ov.color, bay: ov.bay, floor: ov.floor },
    rf: ov.rf,
  };
}
