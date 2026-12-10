// Shared N0 antiparallel one-way pair width clamp matching app/src/roads.js ST1 pair layout:
// Two antiparallel same-name one-way ways separated by less than hw_a + hw_b + walk clamp rendered asphalt half-width to (sep / 2 - 0.3).
const PAIR_CLASSES = new Set(['trunk', 'primary', 'secondary', 'tertiary']);

function resampleSimple(p, step = 8) {
  const out = [p[0]];
  for (let i = 1; i < p.length; i++) {
    const [ax, az] = p[i - 1], [bx, bz] = p[i];
    const L = Math.hypot(bx - ax, bz - az);
    const n = Math.max(1, Math.ceil(L / step));
    for (let k = 1; k <= n; k++) out.push([ax + (bx - ax) * (k / n), az + (bz - az) * (k / n)]);
  }
  return out;
}

export function clampN0PairWidths(roads) {
  if (!Array.isArray(roads)) return [];
  const ow = roads.filter((r) => r && r.oneway && r.n && PAIR_CLASSES.has(r.c) && Array.isArray(r.p) && r.p.length >= 2);
  const clampedW = new Map();

  for (const a of ow) {
    const pa = resampleSimple(a.p, 8);
    const wa = Number(a.w || 10);
    let bestSep = Infinity;
    for (const b of ow) {
      if (b === a || b.n !== a.n) continue;
      const wb = Number(b.w || 10);
      const maxGap = (wa + wb) * 0.5 + 8;
      const seps = [];
      let dirDot = 0;
      for (let i = 1; i < pa.length; i++) {
        const [x, z] = pa[i];
        const tx0 = pa[i][0] - pa[i - 1][0], tz0 = pa[i][1] - pa[i - 1][1];
        const tl = Math.hypot(tx0, tz0) || 1;
        const tx = tx0 / tl, tz = tz0 / tl;
        let best = 1e9, bd = null;
        for (let k = 1; k < b.p.length; k++) {
          const [ax, az] = b.p[k - 1], [bx, bz] = b.p[k];
          const dx = bx - ax, dz = bz - az, L2 = dx * dx + dz * dz || 1;
          const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / L2));
          const px = ax + t * dx, pz = az + t * dz;
          const d = Math.hypot(px - x, pz - z);
          if (d < best) { best = d; bd = [dx, dz]; }
        }
        if (best > 1 && best < maxGap && bd) {
          seps.push(best);
          dirDot += (bd[0] * tx + bd[1] * tz) / (Math.hypot(bd[0], bd[1]) || 1);
        }
      }
      if (seps.length >= Math.max(3, pa.length * 0.4) && dirDot < 0) {
        seps.sort((u, v) => u - v);
        const sep = seps[seps.length >> 1];
        if (sep < bestSep) bestSep = sep;
      }
    }
    if (Number.isFinite(bestSep)) {
      const maxHw = Math.max(3.5, bestSep * 0.5 - 0.3);
      if (wa * 0.5 > maxHw) clampedW.set(a, Number((maxHw * 2).toFixed(3)));
    }
  }

  return roads.map((r) => (clampedW.has(r) ? { ...r, w: clampedW.get(r) } : r));
}
