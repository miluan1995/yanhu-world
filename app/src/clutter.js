// 网上盐湖 · facade clutter on the extruded city blocks near 钟楼广场 (realism pass 2, weathering scope).
// What the 2025–26 street photos show on almost every older block (北券门全景, 正南, 盬街 night frames): split AC
// outdoor units hung beside windows, grey downpipes at wall ends, a shop sign board over every ground-floor bay,
// a few awnings, and low sagging cables along the shopfronts. Drawn as blank colour panels / boxes (no text,
// no photo pixels), all InstancedMesh or one LineSegments. Counts, sizes, colours and probabilities 【估】.
import * as THREE from 'three';

function rng(seed) { return () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; }; }
const SIGNS = [0xb0302c, 0x2c56a0, 0xd2a52a, 0x2f7a48, 0xe8e4da, 0x8a2a6a, 0xc4502a];

// walls: [{ id, ax, az, bx, bz, nx, nz, g (ground y), h (height), zl }]
export function buildClutter(scene, walls, center, R = 260, mobile = false, hiddenIds = null) {
  const hidden = hiddenIds || (typeof window !== 'undefined' ? window.__hiddenBldgIds : null);
  const r = rng(29), M = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0);
  const ac = [], pipes = [], signs = [], awn = [], wire = [];
  for (const w of walls) {
    if (w.id && hidden?.has(w.id)) continue;
    const mx = (w.ax + w.bx) / 2, mz = (w.az + w.bz) / 2;
    if (Math.hypot(mx - center.x, mz - center.z) > R) continue;
    const len = Math.hypot(w.bx - w.ax, w.bz - w.az); if (len < 3) continue;
    const tx = (w.bx - w.ax) / len, tz = (w.bz - w.az) / len, yaw = Math.atan2(w.nx, w.nz);
    const bays = Math.max(1, Math.round(len / 3.4)), bw = len / bays, floors = Math.max(1, Math.floor(w.h / 3));
    const at = (u, y, out) => new THREE.Vector3(w.ax + tx * u + w.nx * out, y, w.az + tz * u + w.nz * out);
    for (let i = 0; i < bays; i++) {
      // AC units: right of the window, on ~30 % of (bay, floor) — fewer on 钟楼小区; skip floor 1 on shopfront buildings so signs stay clean
      for (let f = (w.shop ? 2 : 1); f < floors; f++) if (r() < (w.zl ? 0.12 : 0.3)) ac.push({ p: at((i + 0.88) * bw, w.g + f * 3 + 0.35 + r() * 0.3, 0.16), yaw });
      if (len > 5) {
        if (r() < 0.75) signs.push({ p: at((i + 0.5) * bw, w.g + 3.35, 0.07), yaw, sx: bw * (0.82 + r() * 0.14), c: SIGNS[Math.floor(r() * SIGNS.length)] });
        if (r() < 0.22) awn.push({ p: at((i + 0.5) * bw, w.g + 2.7, 0.45), yaw, sx: bw * 0.9, c: [0x3a6aa0, 0x9a3a34, 0x6a7a3a, 0xcfcac0][Math.floor(r() * 4)] });
      }
    }
    if (r() < 0.55) pipes.push({ p: at(0.18, w.g, 0.12), yaw, sy: w.h });
    if (r() < 0.25 && len > 8) pipes.push({ p: at(len - 0.18, w.g, 0.12), yaw, sy: w.h });
    // cables along the shopfront: 4.3 m, sagging 0.25 m between brackets every ~7 m (1-px lines)
    if (len > 6 && r() < 0.6) {
      const n = Math.max(1, Math.round(len / 7)), y0 = w.g + 4.3 + r() * 0.5, off = 0.25;
      for (let k = 0; k < n; k++) for (let s = 0; s < 8; s++) {
        const u0 = (k + s / 8) / n * len, u1 = (k + (s + 1) / 8) / n * len;
        const sag = (t) => -0.25 * 4 * t * (1 - t);
        const a = at(u0, y0 + sag(s / 8), off), b = at(u1, y0 + sag((s + 1) / 8), off);
        wire.push(a.x, a.y, a.z, b.x, b.y, b.z);
      }
    }
  }
  const grp = new THREE.Group(); scene.add(grp);
  const inst = (geo, mat, list, f) => {
    if (!list.length) return null;
    const m = new THREE.InstancedMesh(geo, mat, list.length);
    list.forEach((t, i) => { q.setFromAxisAngle(up, t.yaw); M.compose(t.p, q, new THREE.Vector3(t.sx || 1, t.sy || 1, 1)); m.setMatrixAt(i, M); if (t.c !== undefined) m.setColorAt(i, new THREE.Color(t.c)); });
    m.receiveShadow = true; m.castShadow = false; grp.add(m); return m;
  };
  // AC outdoor unit 0.8 × 0.55 × 0.28 m, off-white casing, dark fan face toward the street, small bracket
  const acG = new THREE.BoxGeometry(0.8, 0.55, 0.28); acG.translate(0, 0.275, 0);
  const acMat = new THREE.MeshStandardMaterial({ color: 0xd8d6cf, roughness: 0.7 });
  acMat.userData.hookKey = 'clutter-ac-v1';
  acMat.customProgramCacheKey = () => 'clutter-ac-v1';
  acMat.onBeforeCompile = (sh) => { sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vAcP;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvAcP = position;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vAcP;').replace('#include <map_fragment>', `#include <map_fragment>
      { float face = step(0.135, vAcP.z); float fan = 1.0 - smoothstep(0.17, 0.19, length(vAcP.xy - vec2(-0.12, 0.28)));
        float grill = step(0.5, fract(vAcP.x * 40.0)) * 0.3 + 0.7;
        diffuseColor.rgb *= mix(1.0, mix(1.0, 0.25 * grill, fan), face);
        diffuseColor.rgb *= 1.0 - 0.25 * smoothstep(0.2, 0.0, vAcP.y); }`); };   // grime on the bottom edge
  inst(acG, acMat, ac);
  const pipeG = new THREE.CylinderGeometry(0.05, 0.05, 1, 6); pipeG.translate(0, 0.5, 0);
  inst(pipeG, new THREE.MeshStandardMaterial({ color: 0x8f918e, roughness: 0.6 }), pipes);
  const signG = new THREE.BoxGeometry(1, 0.9, 0.12);
  inst(signG, new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.55 }), signs);
  const awnG = new THREE.BoxGeometry(1, 0.05, 0.9); awnG.rotateX(0.32);
  inst(awnG, new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.8, side: THREE.DoubleSide }), awn);
  if (wire.length && !mobile) {
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(wire, 3));
    grp.add(new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: 0x1c1c1c })));
  }
  console.log('clutter:', { ac: ac.length, pipes: pipes.length, signs: signs.length, awnings: awn.length, wireSegs: wire.length / 6 });
  return grp;
}
