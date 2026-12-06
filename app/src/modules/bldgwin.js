// building-1 · window contract shared by the day facade kit (bldgkit.js), the night interior windows (windows.js) and the
// LOD1 city walls (city.js vcwMat). Research: work/ref-building-1/BUILDINGS.md §2 A6 / A4 / A1 / A2, skill
// realistic-buildings-webgl.
//   A6 wallRuns(): window count snapped to the wall run between sharp corners — port of StrandedKitty/streets-gl
//      WallsBuilder.getEdgeSmoothness / getWalls (MIT, © 2020-2023 StrandedKitty; notice in CREDITS.md): a vertex whose turn is
//      under 30° is smooth and does not restart the run; per run n = round(L / bay), actual bay = L / n; u keeps counting across
//      runs (windowsProgress) so every wall of a building gets its own cells; a run with n = 0 gets no windows (u constant →
//      plain wall). The same rule runs in pipeline/build_city.py for the city tiles (LOD0 walls and the LOD1 city_vcw walls).
//   A4 WINHASH_GLSL: one public per-window seed contract (three-fenestra makes its hash seeds public API, MIT © 2026 Edgar
//      Perez): winHash(ci, cj, buildingSeed, k) = the kit's uint hash. Keys: 13 day tone / curtain, 21 lit, 22 lamp colour,
//      23 brightness (+ windows.js dressing/room keys 30+). Night lit share ramps with the day factor (litRatio), not the
//      emissive intensity (fenestra asia-building demo).
// URL: ?bwr=0 → per-edge bays (old u), ?bwh=0 → old night window seed (wall plane), ?bd1=1 → A1 room box + A2 glass gloss.
const Q = new URLSearchParams(location.search);
export const BWR = Q.get('bwr') !== '0';
export const BWH = Q.get('bwh') !== '0';
export const BD1_DEFAULT = false;   // building-1: A1 + A2 opt-in until the GPU gate passes
export const BD1 = Q.has('bd1') ? Q.get('bd1') === '1' : BD1_DEFAULT;
export const WIN_LIT_MAX = 0.6;     // night lit share (was a constant 0.6 at an emissive intensity that faded with the day factor)

// P: footprint ring [[x, z], …] in wall order (edge k = P[k] → P[k+1]); bay in metres. Returns per edge [u0, u1, hasWindows].
export function wallRuns(P, bay, thrDeg = 30) {
  const n = P.length, len = new Array(n), smooth = new Array(n), out = new Array(n), c = Math.cos(thrDeg * Math.PI / 180);
  for (let k = 0; k < n; k++) { const a = P[k], b = P[(k + 1) % n]; len[k] = Math.hypot(b[0] - a[0], b[1] - a[1]); }
  if (!BWR) { for (let k = 0; k < n; k++) out[k] = [0, Math.max(1, Math.round(len[k] / bay)), 1]; return out; }
  for (let k = 0; k < n; k++) {   // vertex k joins edge k-1 and edge k
    const a = P[(k - 1 + n) % n], v = P[k], b = P[(k + 1) % n], e1x = v[0] - a[0], e1z = v[1] - a[1], e2x = b[0] - v[0], e2z = b[1] - v[1];
    const l1 = Math.hypot(e1x, e1z), l2 = Math.hypot(e2x, e2z);
    smooth[k] = l1 > 1e-6 && l2 > 1e-6 && (e1x * e2x + e1z * e2z) / (l1 * l2) > c;
  }
  let s = smooth.indexOf(false); if (s < 0) s = 0;   // start at a sharp corner (all smooth → one run)
  let prog = 0, k = 0;
  while (k < n) {
    const run = []; let L = 0;
    do { const e = (s + k) % n; run.push([e, L, L + len[e]]); L += len[e]; k++; } while (k < n && smooth[(s + k) % n]);
    const cnt = bay > 0 ? Math.round(L / bay) : 0, w = cnt > 0 ? L / cnt : 1;
    for (const [e, a, b] of run) out[e] = cnt > 0 ? [prog + a / w, prog + b / w, 1] : [prog, prog, 0];
    prog += cnt;
  }
  return out;
}

export const WINHASH_GLSL = /* glsl */`
#ifndef YH_WINHASH
#define YH_WINHASH
uint kH(uint x) { x ^= x >> 16u; x *= 0x7feb352du; x ^= x >> 15u; x *= 0x846ca68bu; x ^= x >> 16u; return x; }
int kI(float x) { return int(floor(x + 0.5)); }   // r2: round — the per-building seed is an interpolated varying
float kR(float i, float j, float s, float k) {
  uint a = uint(kI(i) + 4096) * 747796405u + uint(kI(j) + 4096) * 2891336453u + uint(kI(s)) * 277803737u + uint(kI(k)) * 1664525u;
  return float(kH(a) >> 8u) / 16777216.0; }
float winHash(float ci, float cj, float seed, float k) { return kR(ci, cj, seed, k); }
#endif
`;
