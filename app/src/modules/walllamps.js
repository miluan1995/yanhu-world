// look-2 · wall lamps (墙灯) on lane / courtyard walls (work/look-2/RESEARCH.md B1 design §1). Own code, MIT like the repo.
// The lanes between 小区 blocks are not OSM roads, so no street lamp ever lands there and they stayed black at night
// (street_night). Real 运城 residential blocks light them from the walls: a small lamp over each 单元门 / every few bays.
// look-3: denser (street_night: the 30–60 m yards behind 红旗东街 stayed mostly black with 2–3 pools) — a station every 12 m (was 16),
// facing-wall dedupe 6 m (was 10: lanes 6–10 m wide now get both walls), PC cap 12000 (was 8000; phones keep 4000); each lamp
// also washes its own wall (lightpool.js).
// Rule: on every building wall ≥ 6 m long, a station every 12 m 【估】 where
//   - walking straight out from the wall, another building comes within 60 m (= the wall faces a lane or a 小区 courtyard; 板楼
//     rows stand 30–60 m apart) before any trunk / primary / secondary / tertiary road does within 25 m (street fronts are lit
//     by the street lamps; a back wall a few metres from the road still faces its own yard and gets lamps),
//   - the building is ≥ 4 m tall (not a shed / kiosk).
// Each station: furniture.js wallLamp at 3 m (one instanced part, cobra-head material: glows on the street lamps' night curve) +
// a ground light pool (lightpool.js, the same single instanced draw). No real-time lights. Budget: the stations nearest the city
// centre first, one per ~12 m of lane (a station within 6 m of a placed one is skipped), ≤ 12000 on PC / 4000 on phones; each
// ≤ 24 tris near, 12 past 60 m, hidden past 500 m (a 0.2 m box is sub-pixel there; its pool, 2 tris, carries the light on).
import { FurnKit } from './furniture.js';

const SP = 12, MINLEN = 6, FACE = 60, MAJOR_CLEAR = 25, MIN_H = 4;
const MAJOR = new Set(['trunk', 'primary', 'secondary', 'tertiary', 'trunk_link', 'primary_link', 'secondary_link', 'tertiary_link']);

const inPoly = (p, x, z) => { let c = false; for (let i = 0, j = p.length - 1; i < p.length; j = i++) {
  const [xi, zi] = p[i], [xj, zj] = p[j]; if ((zi > z) !== (zj > z) && x < (xj - xi) * (z - zi) / (zj - zi) + xi) c = !c; } return c; };

export function wallLamps(root, { colGrid, CG = 50, heightAt, roads, lighting, mobile = false } = {}) {
  if (!colGrid || !heightAt) return null;
  const recs = new Set(); for (const L of colGrid.values()) for (const r of L) if (r && Array.isArray(r.p) && r.p.length >= 3) recs.add(r);
  // major-road samples every 4 m in 32 m cells
  const RC = 32, rg = new Map();
  for (const r of roads || []) { if (!MAJOR.has(r.c) || !r.p) continue;
    for (let i = 1; i < r.p.length; i++) { const [ax, az] = r.p[i - 1], [bx, bz] = r.p[i], n = Math.max(1, Math.ceil(Math.hypot(bx - ax, bz - az) / 4));
      for (let k = 0; k <= n; k++) { const x = ax + (bx - ax) * k / n, z = az + (bz - az) * k / n, key = Math.floor(x / RC) + ',' + Math.floor(z / RC);
        (rg.get(key) || rg.set(key, []).get(key)).push(x, z); } } }
  const nearMajor = (x, z) => { const gx = Math.floor(x / RC), gz = Math.floor(z / RC), r2 = 8 * 8;   // within 8 m of a major road's centre line
    for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) { const b = rg.get((gx + dx) + ',' + (gz + dz)); if (!b) continue;
      for (let i = 0; i < b.length; i += 2) if ((b[i] - x) ** 2 + (b[i + 1] - z) ** 2 < r2) return true; } return false; };
  const bldgAt = (x, z, self) => { const L = colGrid.get(Math.floor(x / CG) + ',' + Math.floor(z / CG)); if (!L) return false;
    for (const r of L) if (r !== self && r.p && x >= r.minx && x <= r.maxx && z >= r.minz && z <= r.maxz && inPoly(r.p, x, z)) return true; return false; };

  const cand = [];
  for (const rec of recs) {
    const p = rec.p; let cx = 0, cz = 0; for (const [x, z] of p) { cx += x; cz += z; } cx /= p.length; cz /= p.length;
    if (rec.statue || !(rec.top - heightAt(cx, cz) >= MIN_H)) continue;   // no wall lamps on archway pillars
    for (let i = 0; i < p.length; i++) {
      const [ax, az] = p[i], [bx, bz] = p[(i + 1) % p.length], L = Math.hypot(bx - ax, bz - az); if (L < MINLEN) continue;
      const tx = (bx - ax) / L, tz = (bz - az) / L; let nx = tz, nz = -tx;
      const mx0 = (ax + bx) / 2, mz0 = (az + bz) / 2; if (nx * (mx0 - cx) + nz * (mz0 - cz) < 0) { nx = -nx; nz = -nz; }   // outward
      const n = Math.max(1, Math.round(L / SP));
      for (let k = 0; k < n; k++) {
        const s = (k + 0.5) * L / n, x = ax + tx * s, z = az + tz * s;
        let faces = false, road = false; for (let t = 3; t <= FACE && !faces && !road; t += 3) {   // walk out from the wall: a building first = lane / courtyard
          faces = bldgAt(x + nx * t, z + nz * t, rec); road = !faces && t <= MAJOR_CLEAR && nearMajor(x + nx * t, z + nz * t); }   // a major road first = street front
        if (!faces || bldgAt(x + nx * 0.6, z + nz * 0.6, rec)) continue;   // the lamp's own side must be open ground
        cand.push([x, z, nx, nz, x * x + z * z]);
      }
    }
  }
  cand.sort((a, b) => a[4] - b[4]);
  const cap = mobile ? 4000 : 12000, kit = new FurnKit({ name: 'walllamp', chunk: 600, shadows: false }), id = kit.item('wallLamp');
  // one lamp per ~12 m of lane: a station within 6 m of one already placed (the facing wall's in a narrow lane) is skipped
  const DG = 6, taken = new Map(), near = (x, z) => { const gx = Math.floor(x / DG), gz = Math.floor(z / DG);
    for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) for (const [qx, qz] of taken.get((gx + dx) + ',' + (gz + dz)) || []) if ((qx - x) ** 2 + (qz - z) ** 2 < DG * DG) return true; return false; };
  let n = 0; for (const [x, z, nx, nz] of cand) { if (n >= cap) break; if (near(x, z)) continue;
    const key = Math.floor(x / DG) + ',' + Math.floor(z / DG); (taken.get(key) || taken.set(key, []).get(key)).push([x, z]);
    kit.add(id, x + nx * 0.02, heightAt(x + nx * 1.5, z + nz * 1.5), z + nz * 0.02, Math.atan2(nz, -nx)); n++; }
  const st = kit.build(root);
  window.__wallLamps = { candidates: cand.length, placed: n, ...st };
  const tick = () => { kit.night(lighting?.su?.sunPosition?.value); requestAnimationFrame(tick); };
  tick();
  return kit;
}
