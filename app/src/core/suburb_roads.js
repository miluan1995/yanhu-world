// core/suburb_roads.js — Shared road ribbon + embankment skirt geometry builder
// for outer districts (district.js), village rings (ring.js), and Xiezhou town (xiezhou.js).
// Pure MIT procedural geometry: 0 external assets, adds UV=(uAcross01, sMeters) and
// aRoadMeta=(roadWidthMeters, roadKind) where roadKind:
//   0 = arterial / major asphalt road
//   1 = minor / village / lane road
//   2 = rail track
//   3 = embankment shoulder skirt (skips road markings in shader)
import * as THREE from 'three';

const MINOR_CLASSES = new Set(['unclassified', 'residential', 'living_street', 'tertiary_link', 'service', 'track', 'path', 'footway']);

function hexColor(hex) {
  return new THREE.Color(hex);
}

const COL_MAJOR = hexColor('#565759');
const COL_MINOR = hexColor('#6d6b66');
const COL_RAIL = hexColor('#4a4540');
const COL_SKIRT = hexColor('#5e5b54');

function extractPoints(raw, { originX = 0, originZ = 0, pointStride = 0, defaultY = null, heightAt = null } = {}) {
  if (!Array.isArray(raw) || !raw.length) return [];
  const out = [];
  // Nested format: [[x, z], ...] or [[x, y, z], ...]
  if (Array.isArray(raw[0])) {
    for (let i = 0; i < raw.length; i++) {
      const p = raw[i];
      if (!Array.isArray(p) || p.length < 2) continue;
      if (p.length >= 3) {
        const x = p[0] + originX, z = p[2] + originZ;
        const y = heightAt ? heightAt(x, z) : (Number.isFinite(p[1]) ? p[1] : (defaultY ?? 0));
        out.push([x, y, z]);
      } else {
        const x = p[0] + originX, z = p[1] + originZ;
        const y = heightAt ? heightAt(x, z) : (defaultY ?? 0);
        out.push([x, y, z]);
      }
    }
    return out;
  }
  // Flat format: stride 3 ([x, y, z, ...]) or stride 2 ([x, z, ...])
  const stride = pointStride === 3 ? 3 : 2;
  for (let i = 0; i + stride - 1 < raw.length; i += stride) {
    const x = raw[i] + originX;
    const z = (stride === 3 ? raw[i + 2] : raw[i + 1]) + originZ;
    const y = heightAt
      ? heightAt(x, z)
      : (stride === 3 && Number.isFinite(raw[i + 1]) ? raw[i + 1] : (defaultY ?? 0));
    if (Number.isFinite(x) && Number.isFinite(y) && Number.isFinite(z)) {
      out.push([x, y, z]);
    }
  }
  return out;
}

export function buildSuburbRoadGeometry(roads, {
  heightAt = null,
  lift = 0.6,
  skirtDepth = 1.6,
  originX = 0,
  originZ = 0,
  pointStride = 2,
  defaultY = null,
} = {}) {
  const pos = [];
  const col = [];
  const uvs = [];
  const meta = [];

  const pushV = (x, y, z, c, u, v, w, kind) => {
    pos.push(x, y, z);
    col.push(c.r, c.g, c.b);
    uvs.push(u, v);
    meta.push(w, kind);
  };

  const pushQuad = (a, b, c, d, colour, ua, va, ub, vb, uc, vc, ud, vd, w, kind) => {
    pushV(a[0], a[1], a[2], colour, ua, va, w, kind);
    pushV(b[0], b[1], b[2], colour, ub, vb, w, kind);
    pushV(c[0], c[1], c[2], colour, uc, vc, w, kind);

    pushV(a[0], a[1], a[2], colour, ua, va, w, kind);
    pushV(c[0], c[1], c[2], colour, uc, vc, w, kind);
    pushV(d[0], d[1], d[2], colour, ud, vd, w, kind);
  };

  let segments = 0;
  let skirtQuads = 0;
  let railSegs = 0;

  for (const r of roads || []) {
    if (!r || !Array.isArray(r.p) || !r.p.length) continue;
    const pts = extractPoints(r.p, { originX, originZ, pointStride, defaultY, heightAt });
    if (pts.length < 2) continue;
    const w = Math.max(1.5, Number(r.w) || 8);
    const hw = w * 0.5;
    const isRail = r.c === 'rail';
    const isMinor = !isRail && MINOR_CLASSES.has(r.c);
    const kind = isRail ? 2 : (isMinor ? 1 : 0);
    const roadCol = isRail ? COL_RAIL : (isMinor ? COL_MINOR : COL_MAJOR);
    const segLift = isRail ? lift + 0.08 : (isMinor ? lift - 0.04 : lift);
    const sd = Math.max(0.2, Number(skirtDepth) || 1.6);

    let sAcc = 0;
    for (let k = 0; k + 1 < pts.length; k++) {
      const a = pts[k], b = pts[k + 1];
      const dx = b[0] - a[0], dz = b[2] - a[2];
      const L = Math.hypot(dx, dz);
      if (L < 0.35) continue;
      const nx = -(dz / L) * hw;
      const nz = (dx / L) * hw;
      const ya = a[1] + segLift;
      const yb = b[1] + segLift;
      const s0 = sAcc;
      const s1 = sAcc + L;
      sAcc = s1;

      const al = [a[0] + nx, ya, a[2] + nz];
      const ar = [a[0] - nx, ya, a[2] - nz];
      const bl = [b[0] + nx, yb, b[2] + nz];
      const br = [b[0] - nx, yb, b[2] - nz];

      // Top road deck quad (CCW from above)
      pushQuad(al, bl, br, ar, roadCol, 0, s0, 0, s1, 1, s1, 1, s0, w, kind);
      segments++;
      if (isRail) railSegs++;

      // Left & right embankment skirts reaching down below grade
      if (sd > 0) {
        const sExt = Math.min(0.65, hw * 0.14);
        const nxOut = -(dz / L) * (hw + sExt);
        const nzOut = (dx / L) * (hw + sExt);
        const alB = [a[0] + nxOut, ya - sd, a[2] + nzOut];
        const blB = [b[0] + nxOut, yb - sd, b[2] + nzOut];
        const arB = [a[0] - nxOut, ya - sd, a[2] - nzOut];
        const brB = [b[0] - nxOut, yb - sd, b[2] - nzOut];

        pushQuad(al, alB, blB, bl, COL_SKIRT, 0, s0, 1, s0, 1, s1, 0, s1, w, 3);
        pushQuad(ar, br, brB, arB, COL_SKIRT, 0, s0, 0, s1, 1, s1, 1, s0, w, 3);
        skirtQuads += 2;
      }
    }
  }

  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  g.setAttribute('aRoadMeta', new THREE.Float32BufferAttribute(meta, 2));
  g.computeVertexNormals();
  g.computeBoundingSphere();
  g.userData.roadStats = { segments, skirtQuads, railSegs };
  return g;
}
