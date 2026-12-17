// look-3 · heightfield horizon maps for the 中条山 face (work/look-3/RESEARCH.md A). Own code, MIT like the repo.
// Horizon mapping (Max 1988; Sloan & Cohen, "Interactive Horizon Mapping", EGWR 2000): for every DEM cell, the elevation angle
// of the terrain horizon in 8 compass directions (N, NE, E, … every 45°), packed 4 per RGBA8 texture like Sloan & Cohen's two
// maps. In the shader the horizon toward the sun is the linear blend of the two neighbouring directions; the sun's direct light
// is cut where its elevation is below it (self-shadowing at mountain scale: no cascade reaches 8–20 km, HZD / MSFS use height-field
// shadows there). The same 8 angles give the sky-view factor (HORAYZON tilted-surface form, as in realistic-terrain-webgl §1.3),
// which multiplies only the sky / ambient light (GoT sky visibility), and the per-pixel world normal (central differences over
// ±1 cell, as the vertex normals): normals live in a texture so the 60 / 120 m LOD chunks shade with the 30 m DEM's normals.
// Each direction is one linear pass with a convex-hull stack (Timonen & Westerholm 2010): every cell is visited once per
// direction, O(N) — 8 × 0.72 M cells ≈ 0.1 s on a laptop core, once at load; the sun can move freely afterwards (no rebuild).
// Earth curvature is ignored (≤ 30 m over the 28 km box, < 0.1° of horizon).
// |error| < 0.0015 rad (8-bit packing step is 0.006 rad); the 5.8 M Math.atan calls were most of the load-time cost
const atanF = (t) => { const a = t < 0 ? -t : t, inv = a > 1, x = inv ? 1 / a : a, x2 = x * x;
  let r = x * (0.99997726 + x2 * (-0.33262347 + x2 * (0.19354346 + x2 * (-0.11643287 + x2 * (0.05265332 - 0.0117212 * x2)))));
  if (inv) r = 1.5707963267948966 - r; return t < 0 ? -r : r; };
export const HZ_DIRS = [[1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1], [0, -1], [1, -1]];   // (dx = +x east, dz = +z south) at k·45°

// H: Float32Array heights (row i = z, column j = x), nx × nz cells of `step` metres.
// returns { hz: Float32Array(8·N) horizon elevation angles (rad, may be < 0 downhill), nrm: Float32Array(3·N), svf: Float32Array(N) }
export function horizonMaps(H, nx, nz, step) {
  const N = nx * nz, hz = new Float32Array(8 * N), stU = new Float64Array(Math.max(nx, nz) + 2), stH = new Float64Array(Math.max(nx, nz) + 2);
  for (let k = 0; k < 8; k++) {
    const [dj, di] = HZ_DIRS[k], L = step * Math.hypot(dj, di), o = k * N;
    for (let i = 0; i < nz; i++) for (let j = 0; j < nx; j++) {
      const ih = i + di, jh = j + dj; if (ih >= 0 && ih < nz && jh >= 0 && jh < nx) continue;   // (i, j) is the far end of its line
      // walk back against the direction: everything already on the stack lies ahead of the current cell (toward the light)
      let top = -1;
      for (let a = i, b = j, u = 0; a >= 0 && a < nz && b >= 0 && b < nx; a -= di, b -= dj, u -= L) {
        const h = H[a * nx + b];
        while (top >= 1 && (stH[top - 1] - h) / (stU[top - 1] - u) >= (stH[top] - h) / (stU[top] - u)) top--;
        hz[o + a * nx + b] = top >= 0 ? atanF((stH[top] - h) / (stU[top] - u)) : -Math.PI / 2;
        stU[++top] = u; stH[top] = h;
      }
    }
  }
  const nrm = new Float32Array(3 * N), svf = new Float32Array(N), Hc = (i, j) => H[Math.min(Math.max(i, 0), nz - 1) * nx + Math.min(Math.max(j, 0), nx - 1)];
  for (let i = 0; i < nz; i++) for (let j = 0; j < nx; j++) {
    const c = i * nx + j, gx = (Hc(i, j + 1) - Hc(i, j - 1)) / (2 * step), gz = (Hc(i + 1, j) - Hc(i - 1, j)) / (2 * step), l = Math.hypot(gx, 1, gz);
    const n0 = -gx / l, n1 = 1 / l, n2 = -gz / l; nrm[3 * c] = n0; nrm[3 * c + 1] = n1; nrm[3 * c + 2] = n2;
    // sky-view factor of a tilted surface from its horizon angles (Δφ/2π Σ [(n·a)(π/2 − h − sin2h/2) + n_y cos²h]); an open
    // edge (no terrain ahead, h = −90°) contributes the plane's own limit (h = the surface's own dip toward that azimuth)
    let s = 0;
    for (let k = 0; k < 8; k++) { const [dx, dz] = HZ_DIRS[k], al = Math.hypot(dx, dz), ax = dx / al, az = dz / al, na = n0 * ax + n2 * az;
      let h = hz[k * N + c]; const hp = Math.atan2(-na, n1); if (h < hp) h = hp;   // the surface itself hides everything below its own plane
      const c2 = Math.cos(h) ** 2; s += na * (Math.PI / 2 - h - Math.sin(h) * Math.cos(h)) + n1 * c2; }
    svf[c] = Math.min(Math.max(s / 8, 0), 1);
  }
  return { hz, nrm, svf };
}

// look-4 (work/look-4/RESEARCH.md A4, Ghost Recon Wildlands GDC 2017: material rules from slope, height, curvature and a water
// flow map) · D8 flow accumulation: every cell passes its own area plus everything it received to its steepest downhill
// neighbour (cells visited highest first). Returns the number of cells draining through each cell (1 = a crest / divide, large =
// a gully floor). Flats and pits keep what they got. O(N log N) for the sort, once at load.
export function flowAccum(H, nx, nz) {
  const N = nx * nz, ord = new Uint32Array(N), acc = new Float32Array(N).fill(1);
  for (let c = 0; c < N; c++) ord[c] = c;
  ord.sort((a, b) => H[b] - H[a]);
  for (let q = 0; q < N; q++) { const c = ord[q], i = (c / nx) | 0, j = c - i * nx, h = H[c]; let best = -1, bs = 0;
    for (let k = 0; k < 8; k++) { const [dj, di] = HZ_DIRS[k], a = i + di, b = j + dj; if (a < 0 || a >= nz || b < 0 || b >= nx) continue;
      const s = (h - H[a * nx + b]) / (k & 1 ? Math.SQRT2 : 1); if (s > bs) { bs = s; best = a * nx + b; } }
    if (best >= 0) acc[best] += acc[c]; }
  return acc;
}

// packs into three RGBA8 arrays: A = horizon k 0–3, B = k 4–7 (angle 0…90° → 0…255, below-horizontal → 0), C = normal x/z, svf,
// flow (look-4: log2 of the D8 accumulation / 16, so 1 cell → 0, 65 k cells → 255; 255 when no flow map is given)
export function packHorizon({ hz, nrm, svf }, N, flow = null) {
  const A = new Uint8Array(4 * N), B = new Uint8Array(4 * N), C = new Uint8Array(4 * N), q = (h) => Math.round(Math.min(Math.max(h / (Math.PI / 2), 0), 1) * 255);
  for (let c = 0; c < N; c++) {
    for (let k = 0; k < 4; k++) { A[4 * c + k] = q(hz[k * N + c]); B[4 * c + k] = q(hz[(k + 4) * N + c]); }
    C[4 * c] = Math.round((nrm[3 * c] * 0.5 + 0.5) * 255); C[4 * c + 1] = Math.round((nrm[3 * c + 2] * 0.5 + 0.5) * 255); C[4 * c + 2] = Math.round(svf[c] * 255); C[4 * c + 3] = flow ? Math.round(Math.min(Math.log2(flow[c]) / 16, 1) * 255) : 255;
  }
  return { A, B, C };
}
