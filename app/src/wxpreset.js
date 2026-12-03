// r9 (2026-12-03) · per-shot weather presets for the salt-lake strip. Own code, MIT like the repo.
// ?wx=haze fills in defaults for existing URL knobs BEFORE any other module reads location.search (imported first in
// main.js; ES modules evaluate in import order). Explicit query params always win, so every preset value can still be
// A/B'd one knob at a time. Default (no ?wx) = the clear 屿境 summer hero day (causeway still) — unchanged.
// haze = the grey overcast-haze summer day of the platform / junction / aerial stills: milky grey-white sky, no cumulus
// towers, a soft stratocumulus deck, lower saturation, the basins mirror grey-white cloud instead of blue. Values 【估】,
// tuned on review-shot FLIP (r9).
const PRESETS = {
  haze: { skycy: '0', aod: '0.7', oc: '0.35', skyhz: '0.45', skyhzn: '0.45', vis: '14000', cu: '0', cloud: '0.75', cloudsoft: '0.5',
    gsat: '1.15', gvib: '0.35', skyview: '7', mirsat: '0.6', obdes: '0.7' },   // r9 runs a3 → j2/j4 → k2; r10: skyview 5.5 → 7 (run k3: platform FLIP .501 → .486, junction .510 → .503, aerial =)
};
const q = new URLSearchParams(location.search), P = PRESETS[q.get('wx')];
if (P) { let ch = false; for (const [k, v] of Object.entries(P)) if (q.get(k) === null) { q.set(k, v); ch = true; }
  if (ch) history.replaceState(history.state, '', location.pathname + '?' + q.toString() + location.hash); }
export const WX = q.get('wx') || 'clear';
