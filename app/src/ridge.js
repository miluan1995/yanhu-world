// city-10 (v0.22) · 中条山 north face west of the GLO-30 face box (far grid cols 0–7 × rows 8–11: the range south / south-west
// of 解州) on a 30 m Copernicus GLO-30 grid (pipeline/ring/build_ridge.py, built in the workflows from the ridge source pack)
// instead of the 100 m terrarium backdrop, so the skyline seen from the district (解州, the G521 corridor, the west ring) is
// the real ridge line. Loaded once after the first frames (0.9 MB int16), one merged draw; LOD per 3.2 km chunk by relief
// (30 m > 300 m relief, 60 m > 100 m, 120 m on the plain), 40 m skirts. Colours = the far backdrop's palette (saltlake.js
// window.__slPal: elevation bands, rock on steep slopes, ridge/gully curvature over 100/200 m, baked SW hillshade) with the
// S2 ground colour on the plain (window.__slGround). The backdrop discards its own fragments inside the block rect
// (saltlake.js uRidge, non-instanced meshes). ?ridge=0 off.
// city-11 (v0.23): + east.bin — 中条山 NE of the face box (far cols 17–21 × rows 0–7, toward 夏县), second hole rect (uRidge[1]).
import * as THREE from 'three';
const Q = new URLSearchParams(location.search);

export async function init(scene, { base }) {
  if (Q.get('ridge') === '0' || !window.__slPal || !window.__slFarOBC) return null;
  while ((window.__frames || 0) < 2) await new Promise(r => setTimeout(r, 200));   // after the first frames (first load unchanged)
  window.__cityBusy = (window.__cityBusy || 0) + 1;
  try {
    const idx = await (await fetch(base + 'ridge/index.json')).json(), roots = [];
    for (const b of idx.blocks) {
      const H16 = new Int16Array(await (await fetch(base + 'ridge/' + b.file)).arrayBuffer()), nx = b.nx, nz = b.nz, S = b.step;
      const H = new Float32Array(H16.length); for (let k = 0; k < H.length; k++) H[k] = H16[k] * b.scale;
      const Hc = (i, j) => H[Math.min(Math.max(i, 0), nz - 1) * nx + Math.min(Math.max(j, 0), nx - 1)];
      const P = window.__slPal, G = window.__slGround, WL = P.WL, cc = new THREE.Color(), sc = [0, 0, 0];
      const k1 = Math.round(100 / S), k2 = Math.round(200 / S);
      const col = new Float32Array(nx * nz * 3), nrm = new Float32Array(nx * nz * 3);
      for (let i = 0; i < nz; i++) for (let j = 0; j < nx; j++) { const k = i * nx + j, h = H[k], e = h - WL, x = b.x0 + j * S, z = b.z0 + i * S;
        { const gx = (Hc(i, j + 1) - Hc(i, j - 1)) / (2 * S), gz = (Hc(i + 1, j) - Hc(i - 1, j)) / (2 * S), L = Math.hypot(gx, 1, gz); nrm[k * 3] = -gx / L; nrm[k * 3 + 1] = 1 / L; nrm[k * 3 + 2] = -gz / L; }
        // palette from 100 m normals (the far grid's scale; 30 m normals would read every DSM bump as rock)
        const gx = (Hc(i, j + k1) - Hc(i, j - k1)) / (2 * k1 * S), gz = (Hc(i + k1, j) - Hc(i - k1, j)) / (2 * k1 * S), L = Math.hypot(gx, 1, gz), n0 = -gx / L, n1 = 1 / L, n2 = -gz / L, sl = 1 - n1;
        if (e < 40) cc.copy(P.cFarm).lerp(P.cFoot, 0.25);
        else if (e < 220) cc.copy(P.cFarm).lerp(P.cFoot, (e - 40) / 180);
        else cc.copy(P.cFoot).lerp(P.cSlope, Math.min((e - 220) / 250, 1)).lerp(P.cTop, Math.max(0, Math.min((e - 800) / 400, 1)));
        if (e > 150) cc.lerp(P.cRock, Math.min(Math.max((sl - 0.16) / 0.22, 0), 0.85));
        if (e > 120 && P.CURV) { const r1 = (Hc(i, j + k1) + Hc(i, j - k1) + Hc(i + k1, j) + Hc(i - k1, j)) / 4,
            r2 = (Hc(i, j + k2) + Hc(i, j - k2) + Hc(i + k2, j) + Hc(i - k2, j) + Hc(i + k2, j + k2) + Hc(i - k2, j - k2) + Hc(i + k2, j - k2) + Hc(i - k2, j + k2)) / 8;
          const cv = (h - r1) * 0.6 + (h - r2) * 0.4, w = Math.min((e - 120) / 200, 1) * P.CURV;
          if (cv > 0) cc.lerp(P.cRidge, Math.min(cv / 12, 1) * 0.85 * w);
          else { const gk = P.GK ?? 1; cc.lerp(P.cGully, Math.min(-cv / 12, 1) * 0.8 * w * gk); cc.multiplyScalar(1 - Math.min(-cv / 18, 1) * 0.5 * w * gk); }
          const hs0 = Math.max(0, n0 * P.HL[0] + n1 * P.HL[1] + n2 * P.HL[2]), hs = P.HSM == null ? hs0 : P.HSM + (P.HK || 0) * (hs0 - P.HSM); /* terrain-1: baked light removed (mean kept) when saltlake.js set P.HSM */ cc.multiplyScalar(1 + P.HILL * w * (hs * 1.5 - 0.95)); }
        if (G) { const ww = G.w(x, z, h); if (ww > 0) { G.at(x, z, sc); cc.r += (sc[0] - cc.r) * ww; cc.g += (sc[1] - cc.g) * ww; cc.b += (sc[2] - cc.b) * ww; } }
        col[k * 3] = cc.r; col[k * 3 + 1] = cc.g; col[k * 3 + 2] = cc.b; }
      // chunks (b.chunk cells), LOD by relief, 40 m skirts, all merged
      const Pp = [], C = [], N = [], I = []; let nv = 0;
      const vert = (i, j, dy) => { const k = i * nx + j; Pp.push(b.x0 + j * S, H[k] + dy, b.z0 + i * S); C.push(col[k * 3], col[k * 3 + 1], col[k * 3 + 2]); N.push(nrm[k * 3], nrm[k * 3 + 1], nrm[k * 3 + 2]); return nv++; };
      const CN = b.chunk;
      for (let i0 = 0; i0 < nz - 1; i0 += CN) for (let j0 = 0; j0 < nx - 1; j0 += CN) {
        const i1 = Math.min(i0 + CN, nz - 1), j1 = Math.min(j0 + CN, nx - 1); let lo = 1e9, hi = -1e9;
        for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) { const h = H[i * nx + j]; if (h < lo) lo = h; if (h > hi) hi = h; }
        const st = hi - Math.max(lo, WL) > 300 ? 1 : hi - Math.max(lo, WL) > 100 ? 2 : 4, Ii = [], Jj = [];
        for (let i = i0; i < i1; i += st) Ii.push(i); Ii.push(i1); for (let j = j0; j < j1; j += st) Jj.push(j); Jj.push(j1);
        const W = Jj.length, base0 = nv; for (const i of Ii) for (const j of Jj) vert(i, j, 0);
        for (let a = 0; a < Ii.length - 1; a++) for (let c = 0; c < W - 1; c++) { const p = base0 + a * W + c, q = p + 1, r = p + W, t = r + 1; I.push(p, r, q, q, r, t); }
        const skirt = (list) => { for (let m = 0; m < list.length - 1; m++) { const [i, j] = list[m], [i2, j2] = list[m + 1];
          const a0 = vert(i, j, 0), b0 = vert(i2, j2, 0), a1 = vert(i, j, -40), b1 = vert(i2, j2, -40); I.push(a0, a1, b0, b0, a1, b1, a0, b0, a1, b0, b1, a1); } };
        skirt(Jj.map(j => [Ii[0], j])); skirt(Jj.map(j => [Ii[Ii.length - 1], j])); skirt(Ii.map(i => [i, Jj[0]])); skirt(Ii.map(i => [i, Jj[W - 1]])); }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(Pp, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3));
      g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setIndex(I); g.computeBoundingSphere();
      const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1 }), obc = window.__slFarOBC;
      mat.onBeforeCompile = (sh, r) => { obc(sh, r); sh.uniforms.uRidge = { value: [new THREE.Vector4(), new THREE.Vector4()] }; sh.uniforms.uTnK = { value: 0 }; };   // the backdrop shader without its own ridge hole; terrain-1: own 30 m vertex normals, no far normal map (shadows kept)
      mat.userData.hooks = ['slridge'];
      const m = new THREE.Mesh(g, mat); m.name = 'sl-ridge'; m.castShadow = m.receiveShadow = false; m.layers.enable(6);   // layer 6: the mirror draws it when the camera is outside the strip
      scene.add(m); window.__yhRegister?.(m); roots.push(m);
      const RH = window.__slHoles?.ridge, hk = roots.length - 1; if (RH && RH.value[hk]) RH.value[hk].set(b.x0, b.z0, b.x0 + (nx - 1) * S, b.z0 + (nz - 1) * S);
      console.log('ridge:', b.file, nx + '×' + nz, 'verts', nv, 'tris', I.length / 3);
    }
    window.__ridgeStats = { blocks: roots.length };
    return roots;
  } catch (e) { console.warn('ridge', e); return null; }
  finally { window.__cityBusy--; }
}
