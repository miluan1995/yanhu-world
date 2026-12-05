// Own code (MIT like the repo). Runs app/src/saltlake.js under node without WebGL (same mocks as the r4 smoke test):
// DOM/fetch/TextureLoader stubs, data read from app/public/data. Used by the bake exporter.
import fs from 'node:fs';
import path from 'node:path';
export async function boot(appDir, extra = '') {
  const APP = path.resolve(appDir);
  globalThis.window = globalThis; globalThis.location = { search: '?sl=1&gi=0&lm=0' + extra };   // bake-8: &lm=0 — lightmaps are default on, the exporter/matcher need the un-lightmapped geometry
  globalThis.requestAnimationFrame = () => 0; globalThis.addEventListener = () => {};
  const img = (w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(Math.max(1, w * h * 4)) });
  const base2d = { createImageData: (w, h) => img(w, h), getImageData: (x, y, w, h) => img(w, h), createLinearGradient: () => ({ addColorStop() {} }),
    createRadialGradient: () => ({ addColorStop() {} }), createPattern: () => ({}), measureText: () => ({ width: 0 }) };
  const ctx2d = new Proxy(base2d, { get: (t, k) => (k in t ? t[k] : () => {}), set: (t, k, v) => { t[k] = v; return true; } });
  globalThis.document = { createElement: () => ({ width: 0, height: 0, getContext: () => ctx2d, style: {} }), createElementNS: () => ({ style: {} }) };
  globalThis.fetch = async (u) => { const p = APP + '/public/data/' + String(u).replace(/^.*data\//, ''); const b = fs.readFileSync(p);
    return { ok: true, json: async () => JSON.parse(b), arrayBuffer: async () => b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) }; };
  const THREE = await import(APP + '/node_modules/three/build/three.module.js');
  THREE.TextureLoader.prototype.load = function () { return new THREE.Texture(); };
  THREE.TextureLoader.prototype.loadAsync = async function () { return new THREE.Texture(); };
  // vite's import.meta.env does not exist in node: copy src with BASE_URL replaced
  const tmp = fs.mkdtempSync('/tmp/yhsrc-'); fs.cpSync(APP + '/src', tmp + '/src', { recursive: true });
  for (const f of fs.readdirSync(tmp + '/src')) if (f.endsWith('.js')) { const p = tmp + '/src/' + f; fs.writeFileSync(p, fs.readFileSync(p, 'utf8').replace(/import\.meta\.env\.BASE_URL/g, "'/'")); }
  fs.symlinkSync(APP + '/node_modules', tmp + '/node_modules');
  const errs = []; const ce = console.error; console.error = (...a) => { errs.push(a.map(String).join(' ')); ce(...a); };
  const sl = await import(tmp + '/src/saltlake.js');
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera();
  const renderer = { getDrawingBufferSize: (v) => v.set(1024, 576) };
  const root = await sl.init(scene, { renderer, camera, base: '/data/', world: { extent: { x1: 0, z1: 0 } }, heightAt: () => -40 });
  if (!root) throw new Error('saltlake build failed: ' + errs.join(' | '));
  scene.updateMatrixWorld(true);
  return { THREE, root, scene, errs };
}
