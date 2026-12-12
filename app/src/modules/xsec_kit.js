// Road cross-section gap pieces for streetkit.js (kit-2 follow-up):
//   - xs.median_green : CJJ 75 §4.2 (<1.5 m hedge_only, >=1.5 m hedge_trees) + Yuncheng 红叶石楠/金森女贞 hedge
//   - xs.side_sep     : CJJ 37 表5.3.5 + CJJ 193 §5.2.4 (2.0-4.0 m motor/bike green separator)
//   - xs.bike         : CJJ 37 §5.3.3 + CJJ 193 §5.3.2 (2.5-4.5 m marked asphalt bike lane)
//   - xs.paving_ped   : PED archetype full-width paving (granite_slab | brick_herringbone, 6.0-15.0 m)
// All pieces emit ribbons into streetkit's single merged Acc geometry (0 extra draw calls).

export const XSEC_SPEC = {
  median_green: { minW: 1.5, maxW: 6.0, hedgeH: 0.55, hedgeW: 0.65, turfCol: [0.42, 0.54, 0.34], hedgeCol: [0.34, 0.44, 0.24], photiniaCol: [0.54, 0.26, 0.22] },
  side_sep:     { minW: 2.0, maxW: 4.0, defaultW: 2.0 },
  bike:         { minW: 2.5, maxW: 4.5, defaultW: 2.5, tint: [0.84, 0.92, 0.88] },
  paving_ped:   { minW: 6.0, maxW: 15.0, graniteCol: [0.90, 0.90, 0.88], brickCol: [0.92, 0.80, 0.72] },
};

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

/**
 * Resolve which road cross-section pieces apply to a kit carriageway r.
 * @param {object} r - road manifest item ({ w, sw, arch, ped, pedVariant, bikeW, sepW, greenMedian })
 * @param {string|null} arch - resolved archetype code (e.g. 'ART1', 'ART2', 'COL1', 'PED')
 * @returns {{
 *   isPed: boolean,
 *   pedVariant: 'granite_slab'|'brick_herringbone',
 *   useGreenMedian: boolean,
 *   medianVariant: 'hedge_only'|'hedge_trees',
 *   hasSideSep: boolean,
 *   sepW: number,
 *   hasBike: boolean,
 *   bikeW: number
 * }}
 */
export function resolveCrossSection(r, arch = null) {
  const a = r?.arch || arch || '';
  const isPed = a === 'PED' || !!r?.ped;
  const pedVariant = r?.pedVariant === 'brick_herringbone' || /盬街|鼓楼|老城/.test(r?.n || '')
    ? 'brick_herringbone'
    : 'granite_slab';

  // Arterial/collector roads with wide enough sidewalk/forecourt get side_sep + bike lane
  const isArterial = a === 'ART1' || a === 'ART2' || a === 'COL1';
  const sw = Number(r?.sw) || 0;
  const wantBike = !isPed && (!!r?.bikeW || (isArterial && sw >= 6.5));
  const wantSep = !isPed && wantBike && (!!r?.sepW || (isArterial && sw >= 8.5));

  const bikeW = wantBike ? clamp(Number(r?.bikeW) || XSEC_SPEC.bike.defaultW, XSEC_SPEC.bike.minW, XSEC_SPEC.bike.maxW) : 0;
  const sepW = wantSep ? clamp(Number(r?.sepW) || XSEC_SPEC.side_sep.defaultW, XSEC_SPEC.side_sep.minW, XSEC_SPEC.side_sep.maxW) : 0;

  // Median green belt: active unless explicitly disabled; variant decided per-point by width (<1.5m hedge_only, >=1.5m hedge_trees)
  const useGreenMedian = !isPed && r?.greenMedian !== false;
  const medianVariant = Number(r?.medW) >= XSEC_SPEC.median_green.minW ? 'hedge_trees' : 'hedge_only';

  return {
    isPed,
    pedVariant,
    useGreenMedian,
    medianVariant,
    hasSideSep: wantSep,
    sepW,
    hasBike: wantBike,
    bikeW,
  };
}

/**
 * Decide median green variant per CJJ 75 §4.2 from actual full median width (m).
 * @param {number} fullMedianWidth
 * @returns {'none'|'hedge_only'|'hedge_trees'}
 */
export function medianGreenVariant(fullMedianWidth) {
  if (fullMedianWidth < 0.6) return 'none';
  if (fullMedianWidth < XSEC_SPEC.median_green.minW) return 'hedge_only';
  return 'hedge_trees';
}
