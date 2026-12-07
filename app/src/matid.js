// matid.js — material-id mask pass (?matid=1): attribute every pixel of a frame to the surface it
// belongs to, so a shot's palette error can be split per surface instead of judged as one number.
//
// The key of a pixel is the nearest named ancestor of the mesh (the same rule window.__yhHist uses
// in main.js), so the mask speaks the app's own vocabulary: sl-water, sl-dyke, sl-cw (盐湖大道路面),
// sl-terrain, sl-trees, sl-lamps, kit-ac (楼宇模块), city-l0, decals, SkyShader (天空). Those are
// exactly the surfaces the look-dev loop reports palette dE for.
//
// The pass renders into its own render target: the main framebuffer, the gate shots, the draw-call
// accounting and the post chain are untouched. Off by default; nothing runs per frame.
//
//   window.__yhMatIdCapture() -> { png: dataURL, legend: { "<id>": "<surface>" }, size: [w, h] }
//
// Usage (offline, tools/cine/qa/palette_attrib.py):
//   1. render the shot            -> shot.png
//   2. window.__yhMatIdCapture()  -> shot_matid.png + legend
//   3. palette_attrib.py --render shot.png --matid shot_matid.png --legend legend.json
//
// The id is written as a raw byte (R = id, G = B = 255) into a NoColorSpace target, so the PNG is a
// lossless label map, not a picture.
import * as THREE from 'three';

const MAX_IDS = 256;

// surface key: nearest named ancestor, else the material's own name, else its type
function surfaceKey(o) {
  let p = o;
  while (p) { if (p.name) return p.name; p = p.parent; }
  const mn = o.material && o.material.name;
  if (mn) return 'mat:' + mn;
  // no name anywhere: fall back to the material type + its albedo, so an unnamed surface is still
  // identifiable in the attribution report (e.g. type:MeshStandardMaterial:#8a8a88)
  const m = o.material;
  if (!m) return 'type:' + o.type;
  const hex = m.color && m.color.getHexString ? '#' + m.color.getHexString() : '';
  return 'type:' + m.type + (hex ? ':' + hex : '');
}

export function installMatId(renderer, scene, camera) {
  const Q = new URLSearchParams(location.search);
  const on = Q.get('matid') === '1';
  // transparent overlays (mist, glass, water sheets) must not occlude in the id pass: they would
  // swallow the surface behind them and the palette error would be attributed to the haze instead
  // of the material under it. Default: skip them. ?matidT=1 includes them (then the overlay IS the
  // surface you see - use it when the overlay itself is what you want to tune).
  const includeTransparent = Q.get('matidT') === '1';

  const build = () => {
    const keys = [], seen = new Map();
    const targets = [];
    const transparent = [];
    scene.traverse(o => {
      if (!(o.isMesh || o.isInstancedMesh || o.isPoints || o.isLine)) return;
      const m = o.material;
      const isT = !!(m && (m.transparent || (m.opacity !== undefined && m.opacity < 1)));
      if (isT && !includeTransparent) { const k = surfaceKey(o); if (!transparent.includes(k)) transparent.push(k); return; }
      const k = surfaceKey(o);
      let id = seen.get(k);
      if (id === undefined) { id = keys.length; seen.set(k, id); keys.push(k); }
      targets.push([o, id]);
    });
    return { keys, targets, transparent };
  };

  const idMat = (id) => new THREE.ShaderMaterial({
    uniforms: { uId: { value: new THREE.Vector3((id & 255) / 255, 1, 1) } },
    vertexShader: 'void main(){ gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: 'uniform vec3 uId; void main(){ gl_FragColor = vec4(uId, 1.0); }',
    fog: false, toneMapped: false, depthTest: true, depthWrite: true, side: THREE.DoubleSide,
  });

  const capture = () => {
    if (!on) return null;
    const { keys, targets, transparent } = build();
    if (!targets.length) return null;
    const w = Math.min(1024, renderer.domElement.width) || 1024;
    const h = Math.round(w * (renderer.domElement.height / renderer.domElement.width)) || 576;

    const rt = new THREE.WebGLRenderTarget(w, h, {
      minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter,
      format: THREE.RGBAFormat, type: THREE.UnsignedByteType, depthBuffer: true,
    });
    rt.texture.colorSpace = THREE.NoColorSpace;

    const mats = new Map();                       // id -> ShaderMaterial
    const saved = [];
    for (const [o, id] of targets) {
      if (!o.visible) continue;
      if (!mats.has(id)) mats.set(id, idMat(id));
      saved.push([o, o.material]);
      o.material = mats.get(id);
    }
    const fog = scene.fog, bg = scene.background;
    scene.fog = null; scene.background = null;
    const prevTarget = renderer.getRenderTarget();
    window.__yhMatIdPass = true;            // keep main.js's draw accounting out of the id pass
    renderer.setRenderTarget(rt);
    renderer.clear();
    renderer.render(scene, camera);
    window.__yhMatIdPass = false;
    const buf = new Uint8Array(w * h * 4);
    renderer.readRenderTargetPixels(rt, 0, 0, w, h, buf);
    renderer.setRenderTarget(prevTarget);
    scene.fog = fog; scene.background = bg;
    for (const [o, m] of saved) o.material = m;
    for (const m of mats.values()) m.dispose();
    rt.dispose();

    // flip vertically (GL origin is bottom-left) and build the PNG
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    const ctx = c.getContext('2d');
    const img = ctx.createImageData(w, h);
    for (let y = 0; y < h; y++) {
      const src = (h - 1 - y) * w * 4, dst = y * w * 4;
      for (let x = 0; x < w * 4; x++) img.data[dst + x] = buf[src + x];
    }
    ctx.putImageData(img, 0, 0);
    const legend = {};
    keys.forEach((k, i) => { if (i < MAX_IDS) legend[String(i)] = k; });
    return { png: c.toDataURL('image/png'), legend, size: [w, h], surfaces: keys.length,
             transparent_surfaces: transparent, include_transparent: includeTransparent };
  };

  window.__yhMatIdCapture = capture;
  window.__yhMatIdOn = on;
  return { on, capture };
}
