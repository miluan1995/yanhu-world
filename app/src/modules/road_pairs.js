// Shared antiparallel same-name one-way pair separation helper (matching app/src/roads.js ST1 pair layout)
const PAIR_CLASSES = new Set(['trunk', 'primary', 'secondary', 'tertiary']);

function resamplePairs(p, step = 8) {
  const out = [p[0]];
  for (let i = 1; i < p.length; i++) {
    const [ax, az] = p[i - 1], [bx, bz] = p[i];
    const L = Math.hypot(bx - ax, bz - az);
    const n = Math.max(1, Math.ceil(L / step));
    for (let k = 1; k <= n; k++) out.push([ax + (bx - ax) * (k / n), az + (bz - az) * (k / n)]);
  }
  return out;
}

export function computeOnewayPairs(roads) {
  const out = new Map();
  if (!Array.isArray(roads)) return out;
  const ow = roads.filter((r) => r && r.oneway && r.n && PAIR_CLASSES.has(r.c) && Array.isArray(r.p) && r.p.length >= 2);
  for (const a of ow) {
    const pa = resamplePairs(a.p, 8);
    const wa = Number((a.pw ?? a.w) || 10);
    for (const b of ow) {
      if (b === a || b.n !== a.n) continue;
      const wb = Number((b.pw ?? b.w) || 10);
      const maxGap = (wa + wb) * 0.5 + 8;
      const seps = [];
      let dirDot = 0, sideSum = 0;
      for (let i = 1; i < pa.length; i++) {
        const [x, z] = pa[i];
        const tx0 = pa[i][0] - pa[i - 1][0], tz0 = pa[i][1] - pa[i - 1][1];
        const tl = Math.hypot(tx0, tz0) || 1, tx = tx0 / tl, tz = tz0 / tl;
        let best = 1e9, bd = null, bp = null;
        for (let k = 1; k < b.p.length; k++) {
          const [ax, az] = b.p[k - 1], [bx, bz] = b.p[k];
          const dx = bx - ax, dz = bz - az, L2 = dx * dx + dz * dz || 1;
          const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / L2));
          const px = ax + t * dx, pz = az + t * dz, d = Math.hypot(px - x, pz - z);
          if (d < best) { best = d; bd = [dx, dz]; bp = [px, pz]; }
        }
        if (best > 1 && best < maxGap && bd) {
          seps.push(best);
          dirDot += (bd[0] * tx + bd[1] * tz) / (Math.hypot(bd[0], bd[1]) || 1);
          sideSum += Math.sign(-tz * (bp[0] - x) + tx * (bp[1] - z));
        }
      }
      if (seps.length >= Math.max(3, pa.length * 0.4) && dirDot < 0) {
        seps.sort((u, v) => u - v);
        const sep = seps[seps.length >> 1];
        if (!out.has(a.id) || out.get(a.id).sep > sep) out.set(a.id, { side: sideSum >= 0 ? 1 : -1, sep });
      }
    }
  }
  return out;
}
