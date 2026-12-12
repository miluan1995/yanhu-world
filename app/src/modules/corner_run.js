// bm.corner_run — Building wall-segment corner alignment & whole-bay UV rule (realistic-buildings-webgl A6 / streets-gl WallsBuilder).
// Guarantees:
//   1. Consecutive near-collinear OSM footprint edges (< ~5 deg bend) are grouped into one continuous wall run
//      so micro-vertices never reset UVs or create squished fake windows.
//   2. Each wall run snaps to an integer bay count n = max(1, round(L / bayWidth)), so windows never slice at corners.
//   3. LOD0 and LOD1 share the exact same horizontal parameterization (effBay = L / n, u in [0..n]) with 0 extra draws.

const DEFAULT_COS_THRESH = 0.996;   // ~5.1 deg collinearity tolerance

/**
 * Group contour edges into continuous wall runs between true corners and assign exact whole-bay UV spans.
 * @param {Array<{x:number, y:number}>} contour - 2D footprint vertices (CCW in x/-z plane)
 * @param {number} bayWidth - target bay width in metres (e.g. 3.4)
 * @param {number} [cosThresh=0.996] - dot-product threshold for merging collinear consecutive edges
 * @returns {Array<{edgeIndex:number, runIndex:number, len:number, runLen:number, bays:number, effBay:number, u0:number, u1:number, isCornerStart:boolean, isCornerEnd:boolean}>}
 */
export function computeCornerRun(contour, bayWidth = 3.4, cosThresh = DEFAULT_COS_THRESH) {
  const n = contour.length;
  if (n < 2) return [];
  const safeBay = Math.max(0.5, Number(bayWidth) || 3.4);

  // Precompute edge lengths and unit tangents
  const edges = new Array(n);
  for (let i = 0; i < n; i++) {
    const a = contour[i], b = contour[(i + 1) % n];
    const dx = b.x - a.x, dy = b.y - a.y;
    const len = Math.hypot(dx, dy);
    const inv = len > 1e-6 ? 1 / len : 0;
    edges[i] = { dx: dx * inv, dy: dy * inv, len };
  }

  // Mark true corners where direction changes more than ~5 deg
  const isCorner = new Array(n).fill(false);
  for (let i = 0; i < n; i++) {
    const prev = edges[(i - 1 + n) % n];
    const curr = edges[i];
    if (prev.len < 1e-5 || curr.len < 1e-5) { isCorner[i] = true; continue; }
    const dot = prev.dx * curr.dx + prev.dy * curr.dy;
    if (dot < cosThresh) isCorner[i] = true;
  }

  // Find first corner to start grouping cleanly (fallback to 0 for degenerate circles)
  let startCorner = isCorner.indexOf(true);
  if (startCorner < 0) { startCorner = 0; isCorner[0] = true; }

  // Partition edges into continuous runs
  const runs = [];
  let curRun = [];
  for (let step = 0; step < n; step++) {
    const idx = (startCorner + step) % n;
    if (step > 0 && isCorner[idx]) {
      runs.push(curRun);
      curRun = [];
    }
    curRun.push(idx);
  }
  if (curRun.length) runs.push(curRun);

  // Assign whole-bay counts and continuous [u0, u1] across each run
  const out = new Array(n);
  for (let rIdx = 0; rIdx < runs.length; rIdx++) {
    const run = runs[rIdx];
    let runLen = 0;
    for (const eIdx of run) runLen += edges[eIdx].len;
    const bays = Math.max(1, Math.round(runLen / safeBay));
    const effBay = runLen > 1e-5 ? runLen / bays : safeBay;
    let accum = 0;
    for (let j = 0; j < run.length; j++) {
      const eIdx = run[j];
      const eLen = edges[eIdx].len;
      const u0 = runLen > 1e-5 ? (accum / runLen) * bays : 0;
      accum += eLen;
      const u1 = j === run.length - 1 ? bays : (runLen > 1e-5 ? (accum / runLen) * bays : bays);
      out[eIdx] = {
        edgeIndex: eIdx,
        runIndex: rIdx,
        len: eLen,
        runLen,
        bays,
        effBay,
        u0,
        u1,
        isCornerStart: j === 0,
        isCornerEnd: j === run.length - 1,
      };
    }
  }
  return out;
}
