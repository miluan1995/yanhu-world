// wp-1 (?wp=1, default off): night window lit share by building use and hour. Pure (no three import) so node tests run.
// Shares follow the Fable review's window table (research/fable-review/IDEAS.md: residential .60, hospital .90, civic fades
// 18–22, mall off 22); the hour knots are our own. Per-building use is not in the vertex data yet, so the shaders apply the
// residential curve and vary it per wall with an occupancy hash (mean 1) as a use proxy. The driver touches uniforms only.

// [hour, lit share] knots, Beijing time, piecewise linear, wraps at 24
export const WIN_CURVES = {
  residential: [[0, 0.25], [1, 0.14], [2, 0.08], [4, 0.08], [5, 0.1], [6, 0.2], [7, 0.15], [8, 0.1], [16, 0.1], [17, 0.25],
    [18, 0.4], [19, 0.55], [20, 0.62], [21, 0.62], [22, 0.55], [23, 0.4], [24, 0.25]],
  hospital: [[0, 0.9], [24, 0.9]],
  civic: [[0, 0.05], [17, 0.05], [18, 0.7], [22, 0.1], [23, 0.05], [24, 0.05]],
  mall: [[0, 0], [9, 0], [10, 0.85], [21.5, 0.85], [22, 0], [24, 0]],
};

export function winLitShare(hour, use = 'residential') {
  const k = WIN_CURVES[use] || WIN_CURVES.residential;
  const h = ((hour % 24) + 24) % 24;
  for (let i = 1; i < k.length; i++) {
    if (h <= k[i][0]) { const [h0, v0] = k[i - 1], [h1, v1] = k[i]; return h1 === h0 ? v1 : v0 + (v1 - v0) * (h - h0) / (h1 - h0); }
  }
  return k[k.length - 1][1];
}

// hour (fractional) from the sim date; main.js keeps Beijing wall time in the UTC fields (beijingNow)
export const simHour = (d) => d.getUTCHours() + d.getUTCMinutes() / 60;
